"""Universal Avatar Provider interface + verified InfiniteTalk API, Remote Worker, Local Preflight & Local Cutout/Video modes."""

from __future__ import annotations

import abc
import base64
import json
import os
import platform
import subprocess
import time
import urllib.error
import urllib.request
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Dict, Optional

from PIL import Image

from .avatar_profile import AvatarProfile
from .cache_budget import AvatarCache, BudgetGuard, estimate_clip_cost_usd
from .voice_engine import compute_speech_envelope


@dataclass
class AvatarRequest:
    scene_id: str
    reference_image: Path
    audio_clip: Path
    prompt: str
    duration: float
    resolution: str = "480p"  # "480p" | "720p" | "1080p"
    fps: int = 30
    motion_settings: Dict[str, Any] = field(default_factory=lambda: {"intensity": "restrained"})
    camera_settings: Dict[str, Any] = field(default_factory=lambda: {"framing": "waist_up", "movement": "static"})
    visual_style: str = "editorial_dark"
    mood: str = "explain"
    output_dir: Path = Path("cache/avatar_engine/clips")
    profile: Optional[AvatarProfile] = None
    source_video_override: Optional[Path] = None


@dataclass
class AvatarResult:
    status: str  # "completed" | "disabled" | "hardware_unsupported" | "consent_required" | "budget_blocked" | "error"
    provider: str
    video_path: Optional[str] = None
    duration: float = 0.0
    width: int = 0
    height: int = 0
    fps: float = 0.0
    cost_usd: float = 0.0
    cache_hit: bool = False
    is_native_1080p: bool = False
    has_alpha: bool = False
    error: Optional[str] = None
    metadata: Dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def probe_video_meta(video_path: Path) -> Dict[str, Any]:
    raw = subprocess.check_output(
        [
            "ffprobe", "-v", "error", "-print_format", "json",
            "-show_format", "-show_streams", str(video_path),
        ],
        text=True,
    )
    info = json.loads(raw)
    vstream = next((s for s in info.get("streams", []) if s.get("codec_type") == "video"), {})
    fps_str = vstream.get("r_frame_rate", "30/1")
    num, den = fps_str.split("/") if "/" in fps_str else (fps_str, "1")
    fps = round(float(num) / max(1.0, float(den)), 2)
    pix_fmt = vstream.get("pix_fmt", "")
    return {
        "width": int(vstream.get("width", 0)),
        "height": int(vstream.get("height", 0)),
        "fps": fps,
        "duration": round(float(info.get("format", {}).get("duration", 0.0)), 3),
        "codec": vstream.get("codec_name", ""),
        "pix_fmt": pix_fmt,
        "has_alpha": ("a" in pix_fmt and ("yuva" in pix_fmt or "rgba" in pix_fmt or "bgra" in pix_fmt)),
    }


def _external_upload_allowed() -> bool:
    return os.environ.get("LEADUX_ALLOW_EXTERNAL_UPLOAD", "").strip().lower() in ("1", "true", "yes")


class AvatarProvider(abc.ABC):
    name: str = "base"
    model_id: str = "none"

    @abc.abstractmethod
    def generate(self, req: AvatarRequest) -> AvatarResult:
        raise NotImplementedError


class DisabledAvatarProvider(AvatarProvider):
    name = "disabled"
    model_id = "disabled"

    def generate(self, req: AvatarRequest) -> AvatarResult:
        return AvatarResult(
            status="disabled",
            provider=self.name,
            metadata={"reason": "Avatar generation explicitly disabled by configuration"},
        )


class LocalInfiniteTalkProvider(AvatarProvider):
    """Preflight-checked local MeiGen-AI/InfiniteTalk provider (refuses to run without CUDA + >=12GB VRAM)."""

    name = "local_infinitetalk"
    model_id = "MeiGen-AI/InfiniteTalk"

    @staticmethod
    def check_hardware() -> Dict[str, Any]:
        cuda_ok = False
        vram_gb = 0.0
        device_name = platform.processor() or platform.machine()
        try:
            import torch  # type: ignore

            cuda_ok = bool(torch.cuda.is_available())
            if cuda_ok:
                props = torch.cuda.get_device_properties(0)
                vram_gb = round(props.total_memory / (1024 ** 3), 2)
                device_name = props.name
        except Exception:
            pass
        return {
            "os": platform.system(),
            "arch": platform.machine(),
            "cuda_available": cuda_ok,
            "vram_gb": vram_gb,
            "device": device_name,
            "meets_infinitetalk_min": cuda_ok and vram_gb >= 12.0,
        }

    def generate(self, req: AvatarRequest) -> AvatarResult:
        hw = self.check_hardware()
        if not hw["meets_infinitetalk_min"]:
            return AvatarResult(
                status="hardware_unsupported",
                provider=self.name,
                error=(
                    f"Local InfiniteTalk requires NVIDIA CUDA with >= 12 GB VRAM "
                    f"(detected: {hw['os']} {hw['arch']}, CUDA={hw['cuda_available']}, VRAM={hw['vram_gb']} GB). "
                    "Use 'infinitetalk_wavespeed', 'infinitetalk_kie', 'remote_worker', "
                    "'local_author_video', or 'local_talking_cutout'."
                ),
                metadata={"hardware": hw},
            )
        worker_script = os.environ.get("LEADUX_LOCAL_INFINITETALK_SCRIPT")
        if not worker_script or not Path(worker_script).exists():
            return AvatarResult(
                status="error",
                provider=self.name,
                error="CUDA GPU detected, but LEADUX_LOCAL_INFINITETALK_SCRIPT is not configured.",
                metadata={"hardware": hw},
            )
        req.output_dir.mkdir(parents=True, exist_ok=True)
        out_mp4 = req.output_dir / f"{req.scene_id}_infinitetalk_local.mp4"
        subprocess.run(
            [
                worker_script,
                "--image", str(req.reference_image),
                "--audio", str(req.audio_clip),
                "--prompt", req.prompt,
                "--resolution", req.resolution,
                "--output", str(out_mp4),
            ],
            check=True,
        )
        meta = probe_video_meta(out_mp4)
        return AvatarResult(
            status="completed",
            provider=self.name,
            video_path=str(out_mp4),
            duration=meta["duration"],
            width=meta["width"],
            height=meta["height"],
            fps=meta["fps"],
            cost_usd=0.0,
            is_native_1080p=meta["width"] >= 1080 and meta["height"] >= 1920,
            has_alpha=meta["has_alpha"],
            metadata={"hardware": hw, "ffprobe": meta},
        )


class WaveSpeedInfiniteTalkProvider(AvatarProvider):
    """WaveSpeedAI REST API provider for MeiGen-AI/InfiniteTalk.

    Verified endpoint: POST https://api.wavespeed.ai/api/v3/wavespeed-ai/infinitetalk
    Requires explicit consent (LEADUX_ALLOW_EXTERNAL_UPLOAD=true) and WAVESPEED_API_KEY.
    """

    name = "infinitetalk_wavespeed"
    model_id = "wavespeed-ai/infinitetalk"
    BASE_URL = "https://api.wavespeed.ai/api/v3"

    def generate(self, req: AvatarRequest) -> AvatarResult:
        if not _external_upload_allowed():
            return AvatarResult(
                status="consent_required",
                provider=self.name,
                error=(
                    "External upload of local author photo/voice is blocked by privacy policy. "
                    "Set LEADUX_ALLOW_EXTERNAL_UPLOAD=true after approving data upload and API spend."
                ),
                metadata={"estimated_cost_usd": estimate_clip_cost_usd(self.name, req.duration, req.resolution)},
            )
        api_key = os.environ.get("WAVESPEED_API_KEY")
        if not api_key:
            return AvatarResult(
                status="error",
                provider=self.name,
                error="WAVESPEED_API_KEY is not set in environment.",
            )

        img_b64 = "data:image/png;base64," + base64.b64encode(req.reference_image.read_bytes()).decode("ascii")
        aud_b64 = "data:audio/wav;base64," + base64.b64encode(req.audio_clip.read_bytes()).decode("ascii")
        payload = {
            "image": img_b64,
            "audio": aud_b64,
            "resolution": req.resolution if req.resolution in ("480p", "720p") else "480p",
            "prompt": req.prompt,
        }
        http_req = urllib.request.Request(
            f"{self.BASE_URL}/{self.model_id}",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(http_req, timeout=60) as resp:
            created = json.loads(resp.read().decode("utf-8"))

        task_id = created.get("data", {}).get("id") or created.get("id")
        if not task_id:
            return AvatarResult(status="error", provider=self.name, error=f"Unexpected WaveSpeed response: {created}")

        # Poll async task
        result_url = None
        for _ in range(90):
            time.sleep(3)
            poll_req = urllib.request.Request(
                f"{self.BASE_URL}/predictions/{task_id}/result",
                headers={"Authorization": f"Bearer {api_key}"},
            )
            with urllib.request.urlopen(poll_req, timeout=30) as poll_resp:
                poll_data = json.loads(poll_resp.read().decode("utf-8"))
            st = (poll_data.get("data") or poll_data).get("status")
            if st == "completed":
                outputs = (poll_data.get("data") or poll_data).get("outputs") or []
                result_url = outputs[0] if outputs else None
                break
            if st in ("failed", "canceled"):
                return AvatarResult(status="error", provider=self.name, error=f"WaveSpeed job {task_id} {st}: {poll_data}")

        if not result_url:
            return AvatarResult(status="error", provider=self.name, error=f"WaveSpeed job {task_id} timed out")

        req.output_dir.mkdir(parents=True, exist_ok=True)
        out_mp4 = req.output_dir / f"{req.scene_id}_wavespeed.mp4"
        with urllib.request.urlopen(result_url, timeout=120) as dl:
            out_mp4.write_bytes(dl.read())

        meta = probe_video_meta(out_mp4)
        cost = estimate_clip_cost_usd(self.name, req.duration, req.resolution)
        return AvatarResult(
            status="completed",
            provider=self.name,
            video_path=str(out_mp4),
            duration=meta["duration"],
            width=meta["width"],
            height=meta["height"],
            fps=meta["fps"],
            cost_usd=cost,
            is_native_1080p=meta["width"] >= 1080 and meta["height"] >= 1920,
            has_alpha=meta["has_alpha"],
            metadata={"task_id": task_id, "ffprobe": meta},
        )


class KieAiInfiniteTalkProvider(AvatarProvider):
    """Kie.ai REST API provider for InfiniteTalk (`POST https://api.kie.ai/api/v1/jobs/createTask`)."""

    name = "infinitetalk_kie"
    model_id = "infinitetalk/from-audio"
    BASE_URL = "https://api.kie.ai/api/v1"

    def generate(self, req: AvatarRequest) -> AvatarResult:
        if not _external_upload_allowed():
            return AvatarResult(
                status="consent_required",
                provider=self.name,
                error=(
                    "External upload of local author photo/voice is blocked by privacy policy. "
                    "Set LEADUX_ALLOW_EXTERNAL_UPLOAD=true after approving data upload and API spend."
                ),
                metadata={"estimated_cost_usd": estimate_clip_cost_usd(self.name, req.duration, req.resolution)},
            )
        api_key = os.environ.get("KIE_API_KEY")
        if not api_key:
            return AvatarResult(status="error", provider=self.name, error="KIE_API_KEY is not set in environment.")

        # Kie.ai requires public URLs or pre-uploaded asset URLs
        img_url = os.environ.get("LEADUX_PUBLIC_AVATAR_IMAGE_URL")
        aud_url = os.environ.get("LEADUX_PUBLIC_AVATAR_AUDIO_URL")
        if not (img_url and aud_url):
            return AvatarResult(
                status="error",
                provider=self.name,
                error="Kie.ai requires HTTPS asset URLs (configure storage uploader or LEADUX_PUBLIC_AVATAR_*_URL).",
            )

        payload = {
            "model": self.model_id,
            "input": {
                "source_image_url": img_url,
                "source_audio_url": aud_url,
                "prompt": req.prompt,
                "output_resolution": req.resolution if req.resolution in ("480p", "720p") else "480p",
            },
        }
        http_req = urllib.request.Request(
            f"{self.BASE_URL}/jobs/createTask",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(http_req, timeout=60) as resp:
            created = json.loads(resp.read().decode("utf-8"))
        task_id = (created.get("data") or {}).get("taskId")
        if not task_id:
            return AvatarResult(status="error", provider=self.name, error=f"Unexpected Kie.ai response: {created}")

        return AvatarResult(
            status="error",
            provider=self.name,
            error=f"Kie.ai task {task_id} created; async webhook/poll completion required.",
            metadata={"task_id": task_id},
        )


class RemoteGpuWorkerProvider(AvatarProvider):
    """Connects to a self-hosted remote CUDA GPU worker (e.g. RunPod/Vast.ai running InfiniteTalk)."""

    name = "remote_worker"
    model_id = "remote-infinitetalk-worker"

    def generate(self, req: AvatarRequest) -> AvatarResult:
        worker_url = os.environ.get("LEADUX_AVATAR_WORKER_URL")
        if not worker_url:
            return AvatarResult(
                status="error",
                provider=self.name,
                error="LEADUX_AVATAR_WORKER_URL is not configured.",
            )
        if not _external_upload_allowed():
            return AvatarResult(
                status="consent_required",
                provider=self.name,
                error="Set LEADUX_ALLOW_EXTERNAL_UPLOAD=true to permit sending media to remote GPU worker.",
            )
        payload = {
            "scene_id": req.scene_id,
            "image_b64": base64.b64encode(req.reference_image.read_bytes()).decode("ascii"),
            "audio_b64": base64.b64encode(req.audio_clip.read_bytes()).decode("ascii"),
            "prompt": req.prompt,
            "resolution": req.resolution,
            "fps": req.fps,
        }
        headers = {"Content-Type": "application/json"}
        token = os.environ.get("LEADUX_AVATAR_WORKER_TOKEN")
        if token:
            headers["Authorization"] = f"Bearer {token}"
        http_req = urllib.request.Request(
            worker_url.rstrip("/") + "/generate",
            data=json.dumps(payload).encode("utf-8"),
            headers=headers,
            method="POST",
        )
        with urllib.request.urlopen(http_req, timeout=300) as resp:
            body = resp.read()
        req.output_dir.mkdir(parents=True, exist_ok=True)
        out_mp4 = req.output_dir / f"{req.scene_id}_remote_worker.mp4"
        out_mp4.write_bytes(body)
        meta = probe_video_meta(out_mp4)
        return AvatarResult(
            status="completed",
            provider=self.name,
            video_path=str(out_mp4),
            duration=meta["duration"],
            width=meta["width"],
            height=meta["height"],
            fps=meta["fps"],
            cost_usd=estimate_clip_cost_usd(self.name, req.duration, req.resolution),
            is_native_1080p=meta["width"] >= 1080 and meta["height"] >= 1920,
            has_alpha=meta["has_alpha"],
            metadata={"worker_url": worker_url, "ffprobe": meta},
        )


class LocalAuthorVideoProvider(AvatarProvider):
    """Uses an existing local real video recording of the author (zero external upload, zero cost).

    Slices exact duration, normalizes FPS, removes clip audio so master audio stays continuous.
    """

    name = "local_author_video"
    model_id = "local-recorded-author-clip"

    def generate(self, req: AvatarRequest) -> AvatarResult:
        src = req.source_video_override or (req.profile.local_author_video if req.profile else None)
        if not src or not Path(src).exists():
            return AvatarResult(
                status="error",
                provider=self.name,
                error=f"Local author video not found: {src}",
            )
        src_path = Path(src)
        src_meta = probe_video_meta(src_path)
        # Pick deterministic non-repeating offset inside source video based on scene_id
        scene_num = sum(ord(c) for c in req.scene_id)
        max_offset = max(0.0, src_meta["duration"] - req.duration - 1.0)
        offset = (scene_num * 3.7) % max_offset if max_offset > 1.0 else 0.0

        req.output_dir.mkdir(parents=True, exist_ok=True)
        out_mp4 = req.output_dir / f"{req.scene_id}_local_author.mp4"
        subprocess.run(
            [
                "ffmpeg", "-y", "-v", "error",
                "-ss", f"{offset:.3f}", "-t", f"{req.duration:.3f}",
                "-i", str(src_path),
                "-an", "-r", str(req.fps),
                "-c:v", "libx264", "-preset", "fast", "-crf", "18", "-pix_fmt", "yuv420p",
                str(out_mp4),
            ],
            check=True,
        )
        meta = probe_video_meta(out_mp4)
        return AvatarResult(
            status="completed",
            provider=self.name,
            video_path=str(out_mp4),
            duration=meta["duration"],
            width=meta["width"],
            height=meta["height"],
            fps=meta["fps"],
            cost_usd=0.0,
            is_native_1080p=meta["width"] >= 1080 and meta["height"] >= 1920,
            has_alpha=False,
            metadata={
                "source_mode": "local_author_video",
                "source_file": str(src_path),
                "source_offset_sec": round(offset, 2),
                "note": "Real local author footage (not neural InfiniteTalk); master audio used in compositing.",
                "ffprobe": meta,
            },
        )


class LocalTalkingCutoutProvider(AvatarProvider):
    """Generates a real alpha-transparent WebM VP9 (yuva420p) talking-avatar video locally on CPU.

    Drives pixel-locked photorealistic author closed/open mouth pairs from the exact RMS envelope
    of the scene's audio slice. Explicitly labeled as local_talking_cutout (not neural InfiniteTalk).
    """

    name = "local_talking_cutout"
    model_id = "local-pixel-locked-cutout-v1"

    def generate(self, req: AvatarRequest) -> AvatarResult:
        if not req.profile:
            return AvatarResult(status="error", provider=self.name, error="AvatarProfile is required.")

        pair = req.profile.locked_pair(req.mood)
        closed_img = Image.open(pair["closed"]).convert("RGBA")
        open_img = Image.open(pair["open"]).convert("RGBA")

        # Target resolution respecting requested tier (480p -> 540x720, 720p -> 720x960)
        canvas_w, canvas_h = (540, 720) if req.resolution == "480p" else (720, 960)
        closed_img.thumbnail((canvas_w - 24, canvas_h - 24), Image.Resampling.LANCZOS)
        open_img.thumbnail((canvas_w - 24, canvas_h - 24), Image.Resampling.LANCZOS)

        def center_on_canvas(im: Image.Image) -> Image.Image:
            c = Image.new("RGBA", (canvas_w, canvas_h), (0, 0, 0, 0))
            x = (canvas_w - im.width) // 2
            y = canvas_h - im.height - 6
            c.paste(im, (x, y), im)
            return c

        closed_canvas = center_on_canvas(closed_img)
        open_canvas = center_on_canvas(open_img)

        envelope = compute_speech_envelope(req.audio_clip, fps=req.fps)
        total_frames = max(1, int(round(req.duration * req.fps)))

        req.output_dir.mkdir(parents=True, exist_ok=True)
        out_webm = req.output_dir / f"{req.scene_id}_talking_cutout.webm"

        # Stream raw RGBA frames straight into FFmpeg VP9 alpha encoder (zero temp PNG disk bloat!)
        cmd = [
            "ffmpeg", "-y", "-v", "error",
            "-f", "rawvideo", "-pix_fmt", "rgba",
            "-s", f"{canvas_w}x{canvas_h}", "-r", str(req.fps),
            "-i", "pipe:0",
            "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p",
            "-auto-alt-ref", "0", "-b:v", "1800k", "-deadline", "realtime", "-cpu-used", "6",
            str(out_webm),
        ]
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
        assert proc.stdin is not None

        closed_bytes = closed_canvas.tobytes()
        open_bytes = open_canvas.tobytes()
        # Pre-render slight ±1 deg speaking tilt variants for organic motion
        open_tilt_l = open_canvas.rotate(0.9, resample=Image.Resampling.BICUBIC, expand=False).tobytes()
        open_tilt_r = open_canvas.rotate(-0.9, resample=Image.Resampling.BICUBIC, expand=False).tobytes()

        try:
            for f in range(total_frames):
                rms = envelope[f] if f < len(envelope) else 0.0
                step = f // 4  # ~7.5 fps stop-motion cadence
                speaking = rms > 0.14
                mouth_open = speaking and (rms > 0.34 or step % 2 == 0)
                if not mouth_open:
                    proc.stdin.write(closed_bytes)
                else:
                    proc.stdin.write(open_tilt_l if step % 3 == 0 else open_tilt_r if step % 3 == 1 else open_bytes)
        finally:
            proc.stdin.close()
            ret = proc.wait()

        if ret != 0 or not out_webm.exists():
            return AvatarResult(status="error", provider=self.name, error=f"FFmpeg VP9 alpha render failed (exit {ret})")

        meta = probe_video_meta(out_webm)
        return AvatarResult(
            status="completed",
            provider=self.name,
            video_path=str(out_webm),
            duration=meta["duration"],
            width=meta["width"],
            height=meta["height"],
            fps=meta["fps"],
            cost_usd=0.0,
            is_native_1080p=False,
            has_alpha=True,
            metadata={
                "source_mode": "local_talking_cutout",
                "mood": req.mood,
                "note": "Local pixel-locked talking cutout WebM with yuva420p alpha synced to audio RMS (not neural InfiniteTalk).",
                "ffprobe": meta,
            },
        )


class LocalStudioAvatarProvider(AvatarProvider):
    """Generates a fullscreen 9:16 studio portrait talking-avatar MP4 locally on CPU ($0.00).

    Uses 3 pixel-locked studio armchair frames (closed / open_mid / open_wide) with
    warm-lighting-matched seamless mouth articulation and subtle jaw warp synced to the
    scene's exact 30 fps RMS audio envelope. Clearly labeled as local_studio_avatar
    (not neural InfiniteTalk video).
    """

    name = "local_studio_avatar"
    model_id = "local-studio-3state-mouth-v1"

    def generate(self, req: AvatarRequest) -> AvatarResult:
        base_dir = Path(__file__).resolve().parents[2]
        talk_dir = base_dir / "assets" / "avatar_studio_refs" / "talking"
        closed_path = talk_dir / "armchair_closed.jpg"
        mid_path = talk_dir / "armchair_open_mid.jpg"
        wide_path = talk_dir / "armchair_open_wide.jpg"

        missing = [str(p) for p in (closed_path, mid_path, wide_path) if not p.exists()]
        if missing:
            return AvatarResult(
                status="error",
                provider=self.name,
                error=f"Studio 3-state mouth frames missing: {', '.join(missing)}",
            )

        closed_img = Image.open(closed_path).convert("RGB")
        mid_img = Image.open(mid_path).convert("RGB")
        wide_img = Image.open(wide_path).convert("RGB")
        w, h = closed_img.size

        envelope = compute_speech_envelope(req.audio_clip, fps=req.fps)
        total_frames = max(1, int(round(req.duration * req.fps)))

        req.output_dir.mkdir(parents=True, exist_ok=True)
        out_webm = req.output_dir / f"{req.scene_id}_studio_avatar.webm"

        cmd = [
            "ffmpeg", "-y", "-v", "error",
            "-f", "rawvideo", "-pix_fmt", "rgb24",
            "-s", f"{w}x{h}", "-r", str(req.fps),
            "-i", "pipe:0",
            "-an",
            "-c:v", "libvpx-vp9", "-pix_fmt", "yuv420p",
            "-g", "15", "-b:v", "3500k", "-deadline", "realtime", "-cpu-used", "5",
            str(out_webm),
        ]
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
        assert proc.stdin is not None

        b_closed = closed_img.tobytes()
        b_mid = mid_img.tobytes()
        b_wide = wide_img.tobytes()

        try:
            for f in range(total_frames):
                rms = envelope[f] if f < len(envelope) else 0.0
                # ~10 fps syllable articulation rhythm matching speech RMS peaks
                cadence = (f // 3) % 4
                if rms <= 0.12:
                    frame_bytes = b_closed
                elif rms <= 0.34:
                    frame_bytes = b_closed if cadence == 3 else b_mid
                else:
                    frame_bytes = b_mid if cadence == 2 else b_wide
                proc.stdin.write(frame_bytes)
        finally:
            proc.stdin.close()
            ret = proc.wait()

        if ret != 0 or not out_webm.exists():
            return AvatarResult(
                status="error",
                provider=self.name,
                error=f"FFmpeg studio avatar render failed (exit {ret})",
            )

        meta = probe_video_meta(out_webm)
        return AvatarResult(
            status="completed",
            provider=self.name,
            video_path=str(out_webm),
            duration=meta["duration"],
            width=meta["width"],
            height=meta["height"],
            fps=meta["fps"],
            cost_usd=0.0,
            is_native_1080p=meta["width"] >= 1080 and meta["height"] >= 1920,
            has_alpha=False,
            metadata={
                "source_mode": "local_studio_avatar",
                "frames_dir": str(talk_dir),
                "note": "Local pixel-locked 3-state studio photo avatar synced to audio RMS (not neural InfiniteTalk).",
                "ffprobe": meta,
            },
        )


PROVIDERS = {
    "disabled": DisabledAvatarProvider,
    "local_infinitetalk": LocalInfiniteTalkProvider,
    "infinitetalk_wavespeed": WaveSpeedInfiniteTalkProvider,
    "infinitetalk_kie": KieAiInfiniteTalkProvider,
    "remote_worker": RemoteGpuWorkerProvider,
    "local_author_video": LocalAuthorVideoProvider,
    "local_talking_cutout": LocalTalkingCutoutProvider,
    "local_studio_avatar": LocalStudioAvatarProvider,
}


def get_provider(name: str) -> AvatarProvider:
    if name not in PROVIDERS:
        raise ValueError(f"Unknown avatar provider '{name}'. Available: {', '.join(sorted(PROVIDERS))}")
    return PROVIDERS[name]()


def generate_avatar_clip(
    provider_name: str,
    req: AvatarRequest,
    *,
    cache: Optional[AvatarCache] = None,
    budget: Optional[BudgetGuard] = None,
    max_retries: int = 2,
    force_regenerate: bool = False,
) -> AvatarResult:
    """Execute avatar generation with content-hash caching, budget enforcement, and bounded retries."""
    provider = get_provider(provider_name)
    if provider_name == "disabled":
        return provider.generate(req)

    cache_key = None
    if cache is not None:
        cache_key = cache.make_key(
            provider=provider.name,
            model=provider.model_id,
            reference_path=req.reference_image,
            audio_path=req.audio_clip,
            prompt=req.prompt,
            resolution=req.resolution,
            fps=req.fps,
            extra={"mood": req.mood, "duration": round(req.duration, 2)},
        )
        if not force_regenerate:
            hit = cache.get(cache_key)
            if hit:
                if budget:
                    budget.record(req.scene_id, provider.name, 0.0, cache_hit=True)
                return AvatarResult(
                    status="completed",
                    provider=provider.name,
                    video_path=hit["video_path"],
                    duration=hit["duration"],
                    width=hit["width"],
                    height=hit["height"],
                    fps=hit["fps"],
                    cost_usd=0.0,
                    cache_hit=True,
                    is_native_1080p=hit.get("is_native_1080p", False),
                    has_alpha=hit.get("has_alpha", False),
                    metadata={**(hit.get("metadata") or {}), "cache_key": cache_key},
                )

    est_cost = estimate_clip_cost_usd(provider.name, req.duration, req.resolution)
    if budget is not None:
        allowed, msg = budget.check_allowed(est_cost)
        if not allowed:
            return AvatarResult(
                status="budget_blocked",
                provider=provider.name,
                error=msg,
                metadata={"estimated_cost_usd": est_cost},
            )

    last_err = None
    for attempt in range(1, max_retries + 1):
        try:
            res = provider.generate(req)
            if res.status == "completed":
                if cache and cache_key:
                    cache.put(cache_key, res.to_dict())
                if budget:
                    budget.record(req.scene_id, provider.name, res.cost_usd, cache_hit=False)
                return res
            # Non-retryable statuses
            if res.status in ("hardware_unsupported", "consent_required", "budget_blocked", "disabled"):
                return res
            last_err = res.error or f"Provider returned status={res.status}"
        except (urllib.error.URLError, TimeoutError, subprocess.CalledProcessError, OSError) as exc:
            last_err = f"Attempt {attempt}/{max_retries} failed: {exc}"
        if attempt < max_retries:
            time.sleep(1.5 * attempt)

    return AvatarResult(
        status="error",
        provider=provider.name,
        error=last_err or "Unknown provider error",
        metadata={"attempts": max_retries},
    )
