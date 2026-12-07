"""End-to-end orchestrator: single master audio -> AI Director -> cached/budgeted Avatar+Matting -> Remotion render -> QA.

Supports single-scene regeneration, preview low-res render, bounded concurrency, and resumable job state.
"""

from __future__ import annotations

import json
import shutil
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any, Dict, List, Optional

from .avatar_profile import AvatarProfile, BASE_DIR, load_avatar_profile
from .avatar_provider import AvatarRequest, generate_avatar_clip
from .cache_budget import AvatarCache, BudgetGuard, estimate_storyboard_cost
from .director import plan_storyboard
from .matting_engine import remove_video_background
from .quality_control import run_quality_control, write_qa_report
from .schema import load_storyboard, normalize_scene_frames, save_storyboard, validate_storyboard
from .voice_engine import (
    align_beats_to_audio,
    align_words_faster_whisper,
    build_subtitles,
    extract_audio_slice,
    synthesize_master_audio,
)

REMOTION_DIR = BASE_DIR / "remotion"
REMOTION_PUBLIC_RUNS = REMOTION_DIR / "public" / "avatar_runs"
PROJECTS_AVATAR_DIR = BASE_DIR / "projects" / "avatar_runs"


class JobState:
    """Persists per-scene generation state so interrupted runs resume cleanly."""

    def __init__(self, project_dir: Path):
        self.path = project_dir / "job_state.json"
        if self.path.exists():
            self.data = json.loads(self.path.read_text(encoding="utf-8"))
        else:
            self.data = {
                "created_at": time.strftime("%Y-%m-%d %H:%M:%S"),
                "stage": "init",
                "completed_scenes": [],
                "failed_scenes": {},
                "spent_usd": 0.0,
            }

    def save(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.data["updated_at"] = time.strftime("%Y-%m-%d %H:%M:%S")
        self.path.write_text(json.dumps(self.data, indent=2, ensure_ascii=False), encoding="utf-8")

    def mark_stage(self, stage: str) -> None:
        self.data["stage"] = stage
        self.save()

    def mark_scene_done(self, scene_id: str) -> None:
        if scene_id not in self.data["completed_scenes"]:
            self.data["completed_scenes"].append(scene_id)
        self.data["failed_scenes"].pop(scene_id, None)
        self.save()

    def mark_scene_failed(self, scene_id: str, error: str) -> None:
        self.data["failed_scenes"][scene_id] = error
        self.save()


def init_avatar_project(
    project_id: str,
    topic: str,
    beats: List[Dict[str, Any]],
    *,
    template_id: str = "educational",
    video_format: str = "9:16",
    fps: int = 30,
    enable_avatar: bool = True,
    enable_stickers: bool = True,
    avatar_ratio: Optional[float] = None,
    avatar_provider: str = "local_talking_cutout",
    avatar_resolution: str = "480p",
    remove_background: bool = True,
    max_budget_usd: float = 2.0,
    voice_provider: Optional[str] = None,
    existing_master_audio: Optional[Path] = None,
    whisper_model: str = "base",
) -> Dict[str, Any]:
    """Step 1: Synthesize single master audio, align timings & subtitles, run AI Director, save storyboard."""
    profile = load_avatar_profile()
    project_dir = PROJECTS_AVATAR_DIR / project_id
    project_dir.mkdir(parents=True, exist_ok=True)
    state = JobState(project_dir)

    full_text = " ".join(b["text"].strip() for b in beats)
    master_audio_path = project_dir / "audio" / "master.mp3"

    vo_info = synthesize_master_audio(
        full_text,
        master_audio_path,
        profile,
        provider=voice_provider,
        existing_audio=existing_master_audio,
    )
    state.mark_stage("audio_ready")

    # Align beats strictly to real master audio pauses (zero naive timers)
    aligned = align_beats_to_audio([b["text"] for b in beats], master_audio_path)
    merged_beats = []
    for orig, timing in zip(beats, aligned):
        merged = dict(orig)
        merged["start"] = timing["start"]
        merged["duration"] = timing["duration"]
        merged_beats.append(merged)

    words, aligner = align_words_faster_whisper(master_audio_path, full_text, model_size=whisper_model)
    subtitles = build_subtitles(words, max_words_per_phrase=5)

    storyboard = plan_storyboard(
        project_name=project_id,
        topic=topic,
        beats=merged_beats,
        profile=profile,
        template_id=template_id,
        video_format=video_format,
        fps=fps,
        master_audio=str(master_audio_path),
        enable_avatar=enable_avatar,
        enable_stickers=enable_stickers,
        avatar_ratio=avatar_ratio,
        avatar_provider=avatar_provider,
        avatar_resolution=avatar_resolution,
        remove_background=remove_background,
    )
    storyboard["settings"]["maxBudgetUsd"] = float(max_budget_usd)
    storyboard["audioMeta"] = {**vo_info, "word_aligner": aligner, "word_count": len(words)}
    storyboard["subtitles"] = subtitles
    storyboard["costEstimate"] = estimate_storyboard_cost(storyboard)

    # Generate subtle royalty-free background music matching duration
    music_path = project_dir / "audio" / "bgm.wav"
    if not music_path.exists():
        mood = "retro" if storyboard.get("visualTheme") == "tactile_desk" else "calm"
        subprocess.run(
            ["node", str(BASE_DIR / "tools" / "reel" / "music.mjs"), mood, str(int(round(vo_info["duration"])) + 2), str(music_path)],
            check=True,
        )
    storyboard["backgroundMusic"] = str(music_path)

    sb_path = save_storyboard(storyboard, project_dir / "storyboard.json")
    state.mark_stage("storyboard_ready")
    return {"project_dir": str(project_dir), "storyboard_path": str(sb_path), "storyboard": storyboard}


def _process_single_avatar_scene(
    scene: Dict[str, Any],
    project_dir: Path,
    master_audio: Path,
    profile: AvatarProfile,
    cache: AvatarCache,
    budget: BudgetGuard,
    *,
    matting_backend: str = "auto",
    fps: int = 30,
    force_regenerate: bool = False,
) -> Dict[str, Any]:
    av = scene["avatar"]
    sid = scene["id"]
    provider_name = av.get("provider", "disabled")

    audio_slice = project_dir / "audio" / "slices" / f"{sid}.wav"
    extract_audio_slice(master_audio, float(av["audioStart"]), float(av["audioEnd"]), audio_slice)

    req = AvatarRequest(
        scene_id=sid,
        reference_image=profile.primary_photo,
        audio_clip=audio_slice,
        prompt=av.get("prompt") or profile.build_avatar_prompt(scene.get("purpose", "explanation")),
        duration=float(scene["duration"]),
        resolution=av.get("resolution", "480p"),
        fps=fps,
        visual_style=(scene.get("visual") or {}).get("theme", "editorial_dark"),
        mood=av.get("mood", "explain"),
        output_dir=project_dir / "avatar_raw",
        profile=profile,
    )

    res = generate_avatar_clip(
        provider_name,
        req,
        cache=cache,
        budget=budget,
        max_retries=2,
        force_regenerate=force_regenerate,
    )
    av["status"] = res.status
    av["costUsd"] = res.cost_usd
    av["cacheHit"] = res.cache_hit
    av["error"] = res.error
    av["isNative1080p"] = res.is_native_1080p
    av["sourceWidth"] = res.width
    av["sourceHeight"] = res.height
    av["metadata"] = res.metadata

    if res.status != "completed" or not res.video_path:
        return {"scene_id": sid, "status": res.status, "error": res.error, "cost_usd": res.cost_usd}

    av["videoSrc"] = res.video_path

    # Run Video Matting if background removal is requested
    if av.get("removeBackground", False):
        mat = remove_video_background(
            Path(res.video_path),
            project_dir / "avatar_matted",
            backend=matting_backend,
            generate_matte_mp4=True,
        )
        av["mattingStatus"] = mat.status
        av["mattingBackend"] = mat.backend
        if mat.status == "completed":
            av["alphaVideoSrc"] = mat.alpha_webm_path
            av["matteVideoSrc"] = mat.matte_mp4_path
        else:
            av["mattingError"] = mat.error

    return {"scene_id": sid, "status": "completed", "video": av.get("alphaVideoSrc") or av.get("videoSrc"), "cost_usd": res.cost_usd}


def generate_avatar_scenes(
    project_id: str,
    *,
    only_scene_id: Optional[str] = None,
    force_regenerate: bool = False,
    matting_backend: str = "auto",
    max_workers: int = 2,
    resume: bool = True,
) -> Dict[str, Any]:
    """Generate avatar clips (all or a single scene) with caching, budget guard, bounded parallelism, and resume."""
    project_dir = PROJECTS_AVATAR_DIR / project_id
    sb_path = project_dir / "storyboard.json"
    storyboard = load_storyboard(sb_path)
    profile = load_avatar_profile()
    state = JobState(project_dir)
    cache = AvatarCache()
    budget = BudgetGuard(
        max_budget_usd=float((storyboard.get("settings") or {}).get("maxBudgetUsd", 2.0)),
        ledger_path=project_dir / "cost_ledger.json",
    )
    budget.spent_usd = float(state.data.get("spent_usd", 0.0))

    master_audio = Path(storyboard["masterAudio"])
    fps = int(storyboard.get("fps", 30))

    targets = [
        s for s in storyboard["scenes"]
        if s.get("type") in ("avatar", "hybrid")
        and (only_scene_id is None or s["id"] == only_scene_id)
    ]

    results = []
    to_run = []
    for s in targets:
        if resume and not force_regenerate and only_scene_id is None and s["id"] in state.data.get("completed_scenes", []):
            av = s.get("avatar") or {}
            existing_src = av.get("alphaVideoSrc") or av.get("videoSrc")
            if existing_src and Path(existing_src).exists():
                results.append({"scene_id": s["id"], "status": "resumed_cached", "video": existing_src, "cost_usd": 0.0})
                continue
        to_run.append(s)

    if to_run:
        workers = max(1, min(max_workers, len(to_run)))
        with ThreadPoolExecutor(max_workers=workers) as pool:
            futs = {
                pool.submit(
                    _process_single_avatar_scene,
                    s, project_dir, master_audio, profile, cache, budget,
                    matting_backend=matting_backend, fps=fps, force_regenerate=force_regenerate,
                ): s
                for s in to_run
            }
            for fut in as_completed(futs):
                s = futs[fut]
                r = fut.result()
                results.append(r)
                if r["status"] == "completed":
                    state.mark_scene_done(s["id"])
                elif r["status"] != "disabled":
                    state.mark_scene_failed(s["id"], str(r.get("error")))

    state.data["spent_usd"] = budget.spent_usd
    state.mark_stage("avatars_ready")
    storyboard["spentUsd"] = budget.spent_usd
    save_storyboard(storyboard, sb_path)
    return {"project_id": project_id, "results": results, "spent_usd": budget.spent_usd}


def sync_project_to_remotion_public(project_id: str) -> Path:
    """Copy project assets into Remotion public/avatar_runs/<project_id>/ and write remotion_props.json."""
    project_dir = PROJECTS_AVATAR_DIR / project_id
    storyboard = load_storyboard(project_dir / "storyboard.json")
    storyboard = normalize_scene_frames(storyboard)

    pub_dir = REMOTION_PUBLIC_RUNS / project_id
    pub_dir.mkdir(parents=True, exist_ok=True)

    def copy_to_pub(src_str: Optional[str], sub: str) -> Optional[str]:
        if not src_str:
            return None
        src = Path(src_str)
        if not src.exists():
            return None
        dst = pub_dir / sub / src.name
        dst.parent.mkdir(parents=True, exist_ok=True)
        if not dst.exists() or dst.stat().st_mtime < src.stat().st_mtime:
            shutil.copy2(src, dst)
        return f"avatar_runs/{project_id}/{sub}/{src.name}"

    props = json.loads(json.dumps(storyboard))
    props["masterAudioPublic"] = copy_to_pub(props.get("masterAudio"), "audio")
    props["backgroundMusicPublic"] = copy_to_pub(props.get("backgroundMusic"), "audio")

    for s in props["scenes"]:
        if s.get("type") == "sticker" and s.get("sticker"):
            s["sticker"]["publicSrc"] = copy_to_pub(s["sticker"].get("asset"), "stickers")
        if s.get("type") in ("avatar", "hybrid") and s.get("avatar"):
            av = s["avatar"]
            chosen_vid = av.get("alphaVideoSrc") if av.get("removeBackground") and av.get("alphaVideoSrc") else av.get("videoSrc")
            av["publicVideoSrc"] = copy_to_pub(chosen_vid, "avatars")
            av["publicMatteSrc"] = copy_to_pub(av.get("matteVideoSrc"), "avatars")
        if s.get("type") == "media" and s.get("media"):
            s["media"]["publicSrc"] = copy_to_pub(s["media"].get("src"), "media")

    props_path = project_dir / "remotion_props.json"
    props_path.write_text(json.dumps(props, indent=2, ensure_ascii=False), encoding="utf-8")
    return props_path


def render_project(
    project_id: str,
    *,
    preview: bool = False,
    output_mp4: Optional[Path] = None,
    run_finish: bool = True,
) -> Dict[str, Any]:
    """Render full or low-res preview MP4 through Remotion + optional finish.mjs broadcast normalization + QC."""
    project_dir = PROJECTS_AVATAR_DIR / project_id
    state = JobState(project_dir)
    props_path = sync_project_to_remotion_public(project_id)
    storyboard = load_storyboard(project_dir / "storyboard.json")

    ok, errs, _ = validate_storyboard(storyboard)
    if not ok:
        raise ValueError(f"Storyboard validation failed: {errs}")

    raw_out = project_dir / ("preview_raw.mp4" if preview else "render_raw.mp4")
    final_out = Path(output_mp4) if output_mp4 else (
        BASE_DIR / "dist" / f"{project_id}{'_preview' if preview else ''}.mp4"
    )
    final_out.parent.mkdir(parents=True, exist_ok=True)

    cmd = [
        "npx", "remotion", "render",
        "LeaduxMotionAvatar",
        str(raw_out),
        f"--props={props_path}",
        "--gl=angle",
    ]
    if preview:
        cmd.extend(["--scale=0.5", "--crf=26"])

    subprocess.run(cmd, cwd=str(REMOTION_DIR), check=True)

    if run_finish and not preview:
        subprocess.run(
            ["node", str(BASE_DIR / "tools" / "reel" / "finish.mjs"), str(raw_out), str(final_out)],
            check=True,
        )
    else:
        shutil.copy2(raw_out, final_out)

    state.mark_stage("preview_rendered" if preview else "final_rendered")

    qa = run_quality_control(storyboard, rendered_mp4=final_out, spent_usd=float(storyboard.get("spentUsd", 0.0)))
    qa_json, qa_md = write_qa_report(qa, project_dir / "qa")
    return {
        "project_id": project_id,
        "output_mp4": str(final_out),
        "qa_status": qa["automated_status"],
        "qa_json": str(qa_json),
        "qa_md": str(qa_md),
    }
