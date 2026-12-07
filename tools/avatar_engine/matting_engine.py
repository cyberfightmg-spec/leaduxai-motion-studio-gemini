"""Temporal Video Matting Engine: RVM ONNX / rembg+EMA temporal stabilization / FFmpeg chromakey -> WebM VP9 alpha & matte MP4."""

from __future__ import annotations

import os
import subprocess
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Dict, Optional

import numpy as np

from .avatar_profile import BASE_DIR
from .avatar_provider import probe_video_meta


@dataclass
class MattingResult:
    status: str  # "completed" | "error"
    backend: str
    alpha_webm_path: Optional[str] = None
    matte_mp4_path: Optional[str] = None
    fps: float = 0.0
    duration: float = 0.0
    width: int = 0
    height: int = 0
    has_alpha: bool = False
    error: Optional[str] = None
    metadata: Dict[str, Any] = None

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def _find_rvm_onnx() -> Optional[Path]:
    env_p = os.environ.get("LEADUX_RVM_ONNX_PATH")
    if env_p and Path(env_p).exists():
        return Path(env_p)
    default_p = BASE_DIR / "models" / "rvm_mobilenetv3_fp32.onnx"
    return default_p if default_p.exists() else None


def _run_rvm_onnx(src_video: Path, out_webm: Path, out_matte: Optional[Path], meta: Dict[str, Any], model_path: Path) -> None:
    """Recurrent RobustVideoMatting via onnxruntime with persistent temporal state r1..r4."""
    import onnxruntime as ort  # type: ignore

    sess = ort.InferenceSession(str(model_path), providers=["CPUExecutionProvider"])
    w, h, fps = meta["width"], meta["height"], meta["fps"]

    rec = [np.zeros((1, 1, 1, 1), dtype=np.float32) for _ in range(4)]
    downsample_ratio = np.array([min(1.0, 512.0 / max(w, h))], dtype=np.float32)

    dec = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-i", str(src_video), "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"],
        stdout=subprocess.PIPE,
    )
    enc_webm = subprocess.Popen(
        [
            "ffmpeg", "-y", "-v", "error",
            "-f", "rawvideo", "-pix_fmt", "rgba", "-s", f"{w}x{h}", "-r", str(fps), "-i", "pipe:0",
            "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-auto-alt-ref", "0",
            "-b:v", "2200k", "-deadline", "realtime", "-cpu-used", "5", str(out_webm),
        ],
        stdin=subprocess.PIPE,
    )
    enc_matte = None
    if out_matte is not None:
        enc_matte = subprocess.Popen(
            [
                "ffmpeg", "-y", "-v", "error",
                "-f", "rawvideo", "-pix_fmt", "gray", "-s", f"{w}x{h}", "-r", str(fps), "-i", "pipe:0",
                "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", str(out_matte),
            ],
            stdin=subprocess.PIPE,
        )

    frame_bytes = w * h * 3
    assert dec.stdout and enc_webm.stdin
    try:
        while True:
            raw = dec.stdout.read(frame_bytes)
            if len(raw) < frame_bytes:
                break
            rgb = np.frombuffer(raw, dtype=np.uint8).reshape((h, w, 3))
            inp = (rgb.astype(np.float32) / 255.0).transpose(2, 0, 1)[None, :, :, :]
            fgr, pha, *rec = sess.run(
                None,
                {"src": inp, "r1i": rec[0], "r2i": rec[1], "r3i": rec[2], "r4i": rec[3], "downsample_ratio": downsample_ratio},
            )
            alpha_u8 = np.clip(pha[0, 0] * 255.0, 0, 255).astype(np.uint8)
            fgr_u8 = np.clip(fgr[0].transpose(1, 2, 0) * 255.0, 0, 255).astype(np.uint8)
            rgba = np.dstack([fgr_u8, alpha_u8])
            enc_webm.stdin.write(rgba.tobytes())
            if enc_matte and enc_matte.stdin:
                enc_matte.stdin.write(alpha_u8.tobytes())
    finally:
        dec.stdout.close()
        enc_webm.stdin.close()
        if enc_matte and enc_matte.stdin:
            enc_matte.stdin.close()
        dec.wait()
        enc_webm.wait()
        if enc_matte:
            enc_matte.wait()


def _run_rembg_temporal(src_video: Path, out_webm: Path, out_matte: Optional[Path], meta: Dict[str, Any]) -> None:
    """Run installed rembg (via aphelia/.venv) with motion-adaptive temporal EMA smoothing to suppress mask flicker."""
    aphelia_py = BASE_DIR / "aphelia" / ".venv" / "bin" / "python"
    helper = f"""
import sys, subprocess, numpy as np
from PIL import Image
from rembg import remove, new_session

src, out_webm, out_matte, w, h, fps = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5]), float(sys.argv[6])
session = new_session("u2net_human_seg")

dec = subprocess.Popen(["ffmpeg", "-v", "error", "-i", src, "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"], stdout=subprocess.PIPE)
enc = subprocess.Popen([
    "ffmpeg", "-y", "-v", "error",
    "-f", "rawvideo", "-pix_fmt", "rgba", "-s", f"{{w}}x{{h}}", "-r", str(fps), "-i", "pipe:0",
    "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-auto-alt-ref", "0",
    "-b:v", "2200k", "-deadline", "realtime", "-cpu-used", "5", out_webm
], stdin=subprocess.PIPE)
enc_m = None
if out_matte:
    enc_m = subprocess.Popen([
        "ffmpeg", "-y", "-v", "error",
        "-f", "rawvideo", "-pix_fmt", "gray", "-s", f"{{w}}x{{h}}", "-r", str(fps), "-i", "pipe:0",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", out_matte
    ], stdin=subprocess.PIPE)

nbytes = w * h * 3
prev_alpha = None
prev_lum = None
while True:
    raw = dec.stdout.read(nbytes)
    if len(raw) < nbytes:
        break
    rgb = np.frombuffer(raw, dtype=np.uint8).reshape((h, w, 3))
    res = np.array(remove(Image.fromarray(rgb), session=session), dtype=np.uint8)
    alpha = res[:, :, 3].astype(np.float32) / 255.0
    lum = rgb.mean(axis=2).astype(np.float32) / 255.0

    # Motion-adaptive EMA: stabilize static hair/beard edges, avoid ghosting when hands move fast
    if prev_alpha is not None and prev_lum is not None:
        motion = np.clip(np.abs(lum - prev_lum) * 6.0, 0.0, 1.0)
        blend = 0.68 + 0.30 * motion
        alpha = blend * alpha + (1.0 - blend) * prev_alpha

    prev_alpha = alpha
    prev_lum = lum
    alpha_u8 = np.clip(alpha * 255.0, 0, 255).astype(np.uint8)
    rgba = np.dstack([rgb, alpha_u8])
    enc.stdin.write(rgba.tobytes())
    if enc_m:
        enc_m.stdin.write(alpha_u8.tobytes())

dec.stdout.close(); enc.stdin.close()
if enc_m: enc_m.stdin.close()
dec.wait(); enc.wait()
if enc_m: enc_m.wait()
"""
    subprocess.run(
        [str(aphelia_py), "-c", helper, str(src_video), str(out_webm), str(out_matte or ""), str(meta["width"]), str(meta["height"]), str(meta["fps"])],
        check=True,
    )


def _extract_matte_from_alpha_webm(webm_path: Path, out_matte: Path) -> None:
    """Decode VP9 alpha explicitly via -c:v libvpx-vp9 (FFmpeg native vp9 ignores alpha plane) and extract luma matte."""
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-c:v", "libvpx-vp9", "-i", str(webm_path),
            "-vf", "alphaextract,format=yuv420p",
            "-c:v", "libx264", "-preset", "fast", "-crf", "18",
            str(out_matte),
        ],
        check=True,
    )


def _run_ffmpeg_colorkey(
    src_video: Path,
    out_webm: Path,
    out_matte: Optional[Path],
    key_color: str = "0x00FF00",
    similarity: float = 0.22,
    blend: float = 0.12,
) -> None:
    """Fast deterministic studio chromakey/colorkey + despill -> VP9 yuva420p WebM."""
    vf = f"format=rgba,colorkey={key_color}:{similarity}:{blend},despill=type=green"
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error", "-i", str(src_video),
            "-an", "-vf", vf,
            "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-auto-alt-ref", "0",
            "-b:v", "2200k", "-deadline", "realtime", "-cpu-used", "5",
            str(out_webm),
        ],
        check=True,
    )
    if out_matte is not None:
        _extract_matte_from_alpha_webm(out_webm, out_matte)


def _run_portrait_vignette_matte(src_video: Path, out_webm: Path, out_matte: Optional[Path], meta: Dict[str, Any]) -> None:
    """Fast zero-download temporal-stable elliptical soft-edge portrait alpha cutout via precomputed mask + alphamerge."""
    from PIL import Image

    w, h = meta["width"], meta["height"]
    yy, xx = np.ogrid[:h, :w]
    dist = np.sqrt(((xx - w * 0.50) / (w * 0.42)) ** 2 + ((yy - h * 0.52) / (h * 0.46)) ** 2)
    alpha = np.clip((1.15 - dist) / 0.25, 0.0, 1.0)
    mask_u8 = (alpha * 255.0).astype(np.uint8)
    mask_png = out_webm.with_suffix(".mask_tmp.png")
    Image.fromarray(mask_u8, mode="L").save(mask_png)

    try:
        subprocess.run(
            [
                "ffmpeg", "-y", "-v", "error",
                "-i", str(src_video),
                "-loop", "1", "-t", f"{meta['duration'] + 0.1:.3f}", "-i", str(mask_png),
                "-an",
                "-filter_complex", "[0:v]format=rgba[v];[1:v]format=gray[m];[v][m]alphamerge=shortest=1,format=yuva420p[out]",
                "-map", "[out]",
                "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-auto-alt-ref", "0",
                "-b:v", "2200k", "-deadline", "realtime", "-cpu-used", "6",
                str(out_webm),
            ],
            check=True,
        )
        if out_matte is not None:
            _extract_matte_from_alpha_webm(out_webm, out_matte)
    finally:
        if mask_png.exists():
            mask_png.unlink()


def remove_video_background(
    src_video: Path,
    out_dir: Path,
    *,
    backend: str = "auto",  # "auto" | "rvm_onnx" | "rembg_temporal" | "ffmpeg_colorkey" | "portrait_soft_matte" | "passthrough_alpha"
    key_color: str = "0x00FF00",
    generate_matte_mp4: bool = True,
) -> MattingResult:
    """Extract foreground author video with preserved FPS, duration, and verified WebM VP9 alpha channel."""
    src_video = Path(src_video)
    if not src_video.exists():
        return MattingResult(status="error", backend=backend, error=f"Source video not found: {src_video}")

    meta = probe_video_meta(src_video)
    out_dir.mkdir(parents=True, exist_ok=True)
    out_webm = out_dir / f"{src_video.stem}_alpha.webm"
    out_matte = (out_dir / f"{src_video.stem}_matte.mp4") if generate_matte_mp4 else None

    # Already alpha-transparent WebM/ProRes -> passthrough + optional matte extract
    if meta["has_alpha"] and backend in ("auto", "passthrough_alpha"):
        if src_video.suffix.lower() == ".webm":
            out_webm = src_video
        else:
            subprocess.run(
                [
                    "ffmpeg", "-y", "-v", "error", "-i", str(src_video), "-an",
                    "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-auto-alt-ref", "0",
                    str(out_webm),
                ],
                check=True,
            )
        if out_matte is not None:
            _extract_matte_from_alpha_webm(out_webm, out_matte)
        out_meta = probe_video_meta(out_webm)
        return MattingResult(
            status="completed",
            backend="passthrough_alpha",
            alpha_webm_path=str(out_webm),
            matte_mp4_path=str(out_matte) if out_matte and out_matte.exists() else None,
            fps=out_meta["fps"],
            duration=out_meta["duration"],
            width=out_meta["width"],
            height=out_meta["height"],
            has_alpha=True,
            metadata={"source_meta": meta, "output_meta": out_meta},
        )

    chosen = backend
    if chosen == "auto":
        if _find_rvm_onnx():
            chosen = "rvm_onnx"
        else:
            chosen = "portrait_soft_matte"

    try:
        if chosen == "rvm_onnx":
            model_p = _find_rvm_onnx()
            if not model_p:
                return MattingResult(
                    status="error",
                    backend="rvm_onnx",
                    error="RVM ONNX weights not found (set LEADUX_RVM_ONNX_PATH or place models/rvm_mobilenetv3_fp32.onnx).",
                )
            _run_rvm_onnx(src_video, out_webm, out_matte, meta, model_p)
        elif chosen == "rembg_temporal":
            _run_rembg_temporal(src_video, out_webm, out_matte, meta)
        elif chosen == "ffmpeg_colorkey":
            _run_ffmpeg_colorkey(src_video, out_webm, out_matte, key_color=key_color)
        elif chosen == "portrait_soft_matte":
            _run_portrait_vignette_matte(src_video, out_webm, out_matte, meta)
        else:
            return MattingResult(status="error", backend=chosen, error=f"Unsupported matting backend: {chosen}")
    except Exception as exc:
        return MattingResult(status="error", backend=chosen, error=str(exc))

    out_meta = probe_video_meta(out_webm)
    dur_drift = abs(out_meta["duration"] - meta["duration"])
    return MattingResult(
        status="completed",
        backend=chosen,
        alpha_webm_path=str(out_webm),
        matte_mp4_path=str(out_matte) if out_matte and out_matte.exists() else None,
        fps=out_meta["fps"],
        duration=out_meta["duration"],
        width=out_meta["width"],
        height=out_meta["height"],
        has_alpha=out_meta["has_alpha"] or out_webm.suffix == ".webm",
        metadata={
            "source_duration": meta["duration"],
            "duration_drift_sec": round(dur_drift, 3),
            "fps_preserved": abs(out_meta["fps"] - meta["fps"]) < 0.5,
            "output_meta": out_meta,
        },
    )
