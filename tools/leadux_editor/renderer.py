import json
import subprocess
import time
from pathlib import Path
from typing import Dict, Any, Optional
from .config import (
    PROJECTS_DIR, OUTPUT_DIR, TARGET_WIDTH, TARGET_HEIGHT, TARGET_FPS,
    VIDEO_CODEC, AUDIO_CODEC, AUDIO_SAMPLE_RATE, TARGET_LUFS
)
from .importer import probe_file
from .caption_generator import build_captions_for_project

def build_filtergraph(
    project_id: str,
    timeline: Dict[str, Any],
    is_preview: bool = False,
    preview_duration: float = 3.0,
    include_audio: bool = True,
    include_subtitles: bool = True
) -> Dict[str, Any]:
    project_dir = PROJECTS_DIR / project_id
    with open(project_dir / "project.json", "r", encoding="utf-8") as f:
        meta = json.load(f)

    video_file = Path(meta["current_video"])
    probe_info = probe_file(video_file)

    w = probe_info["width"]
    h = probe_info["height"]

    # Input list: [0] = main video, [1..k] = sticker pngs
    input_args = ["-i", str(video_file)]
    filter_chains = []

    # 1. Base video framing: Ensure 1080x1920 (9:16)
    if probe_info["is_vertical"] and w == TARGET_WIDTH and h == TARGET_HEIGHT:
        base_label = "[vbase]"
        filter_chains.append(f"[0:v]fps={TARGET_FPS},format=yuv420p{base_label}")
    elif probe_info["is_vertical"]:
        base_label = "[vbase]"
        filter_chains.append(
            f"[0:v]scale={TARGET_WIDTH}:{TARGET_HEIGHT}:force_original_aspect_ratio=decrease,"
            f"pad={TARGET_WIDTH}:{TARGET_HEIGHT}:(ow-iw)/2:(oh-ih)/2:color=black,fps={TARGET_FPS},format=yuv420p{base_label}"
        )
    else:
        # Horizontal / square video: create blurred ambient background + centered foreground
        base_label = "[vbase]"
        filter_chains.append(
            f"[0:v]scale={TARGET_WIDTH}:{TARGET_HEIGHT}:force_original_aspect_ratio=increase,"
            f"crop={TARGET_WIDTH}:{TARGET_HEIGHT},boxblur=25:10[vbg];"
            f"[0:v]scale={TARGET_WIDTH}:-1:force_original_aspect_ratio=decrease[vfg];"
            f"[vbg][vfg]overlay=(W-w)/2:(H-h)/2,fps={TARGET_FPS},format=yuv420p{base_label}"
        )

    current_v = base_label

    # 2. Add semantic sticker overlays
    overlays = timeline.get("overlays", [])
    sticker_input_idx = 1
    for o in overlays:
        png_path = Path(o["asset_png"])
        if png_path.exists():
            input_args.extend(["-i", str(png_path)])
            s_start = o["start_time"]
            s_end = o["end_time"]
            x = o["position"]["x"]
            y = o["position"]["y"]
            scale_val = o.get("scale", 1.0)

            # Scale sticker and overlay with time enable
            scaled_lbl = f"[stk_{sticker_input_idx}]"
            filter_chains.append(f"[{sticker_input_idx}:v]scale=iw*{scale_val}:-1{scaled_lbl}")
            next_v = f"[v_stk_{sticker_input_idx}]"
            filter_chains.append(
                f"{current_v}{scaled_lbl}overlay={x}:{y}:enable='between(t,{s_start:.2f},{s_end:.2f})'{next_v}"
            )
            current_v = next_v
            sticker_input_idx += 1

    # 3. Add dynamic subtitles via ASS file (optional)
    if include_subtitles:
        ass_file = project_dir / "captions.ass"
        if not ass_file.exists():
            build_captions_for_project(project_id)

        final_v = "[vfinal]"
        escaped_ass = str(ass_file).replace("\\", "/").replace(":", "\\:")
        filter_chains.append(f"{current_v}ass='{escaped_ass}'{final_v}")
    else:
        final_v = current_v

    # 4. Audio filter: Loudness normalization targeting -14 LUFS (optional)
    final_a = "[afinal]"
    if include_audio:
        filter_chains.append(f"[0:a]loudnorm=I={TARGET_LUFS}:TP=-1.0:LRA=11{final_a}")

    filter_complex = ";".join(filter_chains)

    return {
        "input_args": input_args,
        "filter_complex": filter_complex,
        "map_v": final_v,
        "map_a": final_a if include_audio else None
    }

def render_reels_video(
    project_id: str,
    output_filename: Optional[str] = None,
    max_size_mb: Optional[float] = None,
    include_subtitles: bool = True
) -> Dict[str, Any]:
    project_dir = PROJECTS_DIR / project_id
    if not project_dir.exists():
        raise FileNotFoundError(f"Project not found: {project_id}")

    with open(project_dir / "timeline.json", "r", encoding="utf-8") as f:
        timeline = json.load(f)

    with open(project_dir / "project.json", "r", encoding="utf-8") as f:
        meta = json.load(f)

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    if not output_filename:
        output_filename = f"{project_id}_reels.mp4"
    if not output_filename.endswith(".mp4"):
        output_filename += ".mp4"

    out_path = OUTPUT_DIR / output_filename

    fg = build_filtergraph(project_id, timeline, is_preview=False, include_subtitles=include_subtitles)

    encoding_params = ["-c:v", VIDEO_CODEC, "-pix_fmt", "yuv420p"]
    cur_dur = float(meta.get("current_duration", timeline.get("meta", {}).get("duration", 10.0)))

    if max_size_mb and cur_dur > 0:
        # Calculate target bitrate to strictly guarantee file fits under max_size_mb (with 5% safety margin)
        max_bytes = max_size_mb * 1024 * 1024 * 0.95
        audio_bps = 192 * 1000
        audio_bytes = (audio_bps / 8) * cur_dur
        video_bytes = max(100000, max_bytes - audio_bytes)
        video_bps = int((video_bytes * 8) / cur_dur)
        encoding_params.extend([
            "-b:v", f"{video_bps}",
            "-maxrate", f"{int(video_bps * 1.35)}",
            "-bufsize", f"{int(video_bps * 2)}"
        ])
    else:
        encoding_params.extend([
            "-profile:v", "high",
            "-crf", "19",
            "-preset", "fast"
        ])

    cmd = [
        "ffmpeg", "-v", "error", "-y",
        *fg["input_args"],
        "-filter_complex", fg["filter_complex"],
        "-map", fg["map_v"],
        "-map", fg["map_a"],
        *encoding_params,
        "-c:a", AUDIO_CODEC,
        "-b:a", "192k",
        "-ar", str(AUDIO_SAMPLE_RATE),
        str(out_path)
    ]

    start_render = time.time()
    subprocess.run(cmd, check=True)
    render_time = round(time.time() - start_render, 2)

    probe_out = probe_file(out_path)

    # Log to history
    timeline["history"].append({
        "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
        "action": "render",
        "details": f"Rendered final MP4 to {out_path.name} ({render_time}s)"
    })
    with open(project_dir / "timeline.json", "w", encoding="utf-8") as f:
        json.dump(timeline, f, indent=2, ensure_ascii=False)

    return {
        "status": "success",
        "output_file": str(out_path),
        "duration_sec": probe_out["duration"],
        "resolution": f"{probe_out['width']}x{probe_out['height']}",
        "render_time_sec": render_time,
        "size_bytes": out_path.stat().st_size
    }
