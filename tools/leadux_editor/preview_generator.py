import json
import subprocess
import time
from pathlib import Path
from typing import Dict, Any, Optional
from .config import PROJECTS_DIR, OUTPUT_DIR, TARGET_WIDTH, TARGET_HEIGHT
from .renderer import build_filtergraph
from .importer import probe_file

def generate_preview(
    project_id: str,
    duration_sec: float = 3.5,
    start_sec: float = 0.0,
    include_subtitles: bool = True
) -> Dict[str, Any]:
    project_dir = PROJECTS_DIR / project_id
    if not project_dir.exists():
        raise FileNotFoundError(f"Project not found: {project_id}")

    with open(project_dir / "timeline.json", "r", encoding="utf-8") as f:
        timeline = json.load(f)

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    preview_mp4 = OUTPUT_DIR / f"{project_id}_preview_{int(duration_sec)}s.mp4"
    contact_sheet = OUTPUT_DIR / f"{project_id}_contact_sheet.jpg"

    fg = build_filtergraph(
        project_id, timeline,
        is_preview=True,
        preview_duration=duration_sec,
        include_subtitles=include_subtitles
    )

    # 1. Render fast preview clip (3-5 seconds)
    cmd_preview = [
        "ffmpeg", "-v", "error", "-y",
        "-ss", str(start_sec),
        *fg["input_args"],
        "-t", str(duration_sec),
        "-filter_complex", fg["filter_complex"],
        "-map", fg["map_v"],
        "-map", fg["map_a"],
        "-c:v", "libx264",
        "-pix_fmt", "yuv420p",
        "-crf", "22",
        "-preset", "veryfast",
        "-c:a", "aac",
        str(preview_mp4)
    ]
    subprocess.run(cmd_preview, check=True)

    # 2. Render contact sheet grid (6 keyframes tiled 3x2)
    fg_sheet = build_filtergraph(
        project_id, timeline,
        is_preview=True,
        include_audio=False,
        include_subtitles=include_subtitles
    )
    with open(project_dir / "project.json", "r", encoding="utf-8") as f:
        meta = json.load(f)
    cur_dur = meta.get("current_duration", duration_sec)
    interval = max(0.5, cur_dur / 6.0)

    cmd_sheet = [
        "ffmpeg", "-v", "error", "-y",
        *fg_sheet["input_args"],
        "-filter_complex",
        f"{fg_sheet['filter_complex']}; {fg_sheet['map_v']}fps=1/{interval:.2f},scale=360:640,tile=3x2[sheet]",
        "-map", "[sheet]",
        "-frames:v", "1",
        "-q:v", "3",
        str(contact_sheet)
    ]
    subprocess.run(cmd_sheet, check=True)

    probe_prev = probe_file(preview_mp4)

    return {
        "status": "success",
        "preview_video": str(preview_mp4),
        "contact_sheet": str(contact_sheet),
        "duration_sec": probe_prev["duration"],
        "size_bytes": preview_mp4.stat().st_size
    }
