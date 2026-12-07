import json
import subprocess
import time
from pathlib import Path
from typing import Dict, Any
from .config import PROJECTS_DIR, AUTO_EDITOR_BIN, DEFAULT_SILENCE_THRESHOLD, DEFAULT_CUT_MARGIN
from .importer import probe_file
from .whisper_transcriber import transcribe_project

def cut_silence(
    project_id: str,
    threshold: float = DEFAULT_SILENCE_THRESHOLD,
    margin: str = DEFAULT_CUT_MARGIN
) -> Dict[str, Any]:
    project_dir = PROJECTS_DIR / project_id
    if not project_dir.exists():
        raise FileNotFoundError(f"Project directory not found: {project_dir}")

    with open(project_dir / "project.json", "r", encoding="utf-8") as f:
        meta = json.load(f)

    input_video = Path(meta["current_video"])
    if not input_video.exists():
        raise FileNotFoundError(f"Video file not found: {input_video}")

    # Ensure Constant Frame Rate (CFR 30 fps) to prevent VFR desynchronization or black freeze frames
    cfr_video = project_dir / "normalized_cfr.mp4"
    if not cfr_video.exists():
        subprocess.run([
            "ffmpeg", "-v", "error", "-y",
            "-i", str(input_video),
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "18",
            "-r", "30",
            "-c:a", "aac", "-b:a", "192k",
            str(cfr_video)
        ], check=True)

    output_cut_video = project_dir / f"video_silence_cut_{int(time.time())}.mp4"

    # Execute Auto-Editor with configured threshold and protective margins
    # -m margin prevents clipping beginning/ending consonants of words
    cmd = [
        str(AUTO_EDITOR_BIN),
        str(cfr_video),
        "--edit", f"audio:threshold={threshold}",
        "-m", margin,
        "-o", str(output_cut_video)
    ]

    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"Auto-editor failed:\nSTDOUT: {res.stdout}\nSTDERR: {res.stderr}")

    probe_before = probe_file(input_video)
    probe_after = probe_file(output_cut_video)

    duration_before = probe_before["duration"]
    duration_after = probe_after["duration"]
    removed_sec = round(duration_before - duration_after, 2)
    saved_percent = round((removed_sec / duration_before) * 100, 1) if duration_before > 0 else 0.0

    report = {
        "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
        "input_file": str(input_video),
        "output_file": str(output_cut_video),
        "threshold": threshold,
        "margin": margin,
        "duration_before_sec": duration_before,
        "duration_after_sec": duration_after,
        "silence_removed_sec": removed_sec,
        "percent_shortened": saved_percent
    }

    with open(project_dir / "silence_cut_report.json", "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2, ensure_ascii=False)

    # Update project state
    meta["current_video"] = str(output_cut_video)
    meta["current_duration"] = duration_after
    meta["status"] = "silence_cut"
    with open(project_dir / "project.json", "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)

    # Re-transcribe the cut video for accurate word timestamps on cut media
    transcribe_project(project_id, language="ru")

    # Update timeline.json
    timeline_file = project_dir / "timeline.json"
    if timeline_file.exists():
        with open(timeline_file, "r", encoding="utf-8") as f:
            timeline = json.load(f)
        timeline["meta"]["duration"] = duration_after
        timeline["meta"]["total_frames"] = int(duration_after * timeline["meta"]["fps"])
        timeline["history"].append({
            "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
            "action": "cut_silence",
            "details": f"Removed {removed_sec}s of dead space ({saved_percent}%)"
        })
        with open(timeline_file, "w", encoding="utf-8") as f:
            json.dump(timeline, f, indent=2, ensure_ascii=False)

    return report
