import json
import shutil
import subprocess
import time
from pathlib import Path
from typing import Dict, Any, Optional
from .config import INPUT_DIR, PROJECTS_DIR, TARGET_WIDTH, TARGET_HEIGHT, TARGET_FPS

def probe_file(file_path: Path) -> Dict[str, Any]:
    file_path = Path(file_path)
    cmd = [
        "ffprobe",
        "-v", "quiet",
        "-print_format", "json",
        "-show_format",
        "-show_streams",
        str(file_path)
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    data = json.loads(res.stdout)
    
    video_stream = next((s for s in data.get("streams", []) if s.get("codec_type") == "video"), None)
    audio_stream = next((s for s in data.get("streams", []) if s.get("codec_type") == "audio"), None)
    format_info = data.get("format", {})
    
    width = int(video_stream.get("width", 0)) if video_stream else 0
    height = int(video_stream.get("height", 0)) if video_stream else 0
    duration = float(format_info.get("duration", 0.0))
    
    fps = 30.0
    if video_stream and "r_frame_rate" in video_stream:
        r_fps = video_stream["r_frame_rate"]
        if "/" in r_fps:
            num, den = map(float, r_fps.split("/"))
            fps = round(num / den, 2) if den > 0 else 30.0
        else:
            fps = float(r_fps)
            
    is_vertical = (height > width) and (abs((width / height) - (9 / 16)) < 0.1)

    return {
        "file_name": file_path.name,
        "width": width,
        "height": height,
        "duration": duration,
        "fps": fps,
        "video_codec": video_stream.get("codec_name") if video_stream else None,
        "audio_codec": audio_stream.get("codec_name") if audio_stream else None,
        "is_vertical": is_vertical,
        "aspect_ratio": f"{width}:{height}" if height > 0 else "unknown"
    }

def import_media(file_path_str: str, project_id: Optional[str] = None) -> Dict[str, Any]:
    src_path = Path(file_path_str)
    if not src_path.exists():
        candidate = INPUT_DIR / file_path_str
        if candidate.exists():
            src_path = candidate
        else:
            raise FileNotFoundError(f"Source file not found: {file_path_str}")

    ext = src_path.suffix.lower()
    if ext not in [".mp4", ".mov", ".m4v", ".webm", ".mkv"]:
        raise ValueError(f"Unsupported video format: {ext}. Expected .mp4, .mov, .m4v")

    media_info = probe_file(src_path)

    if not project_id:
        slug = src_path.stem.replace(" ", "_").lower()
        project_id = f"{slug}_{int(time.time())}"

    project_dir = PROJECTS_DIR / project_id
    project_dir.mkdir(parents=True, exist_ok=True)

    dest_file = project_dir / f"source{ext}"
    shutil.copy2(src_path, dest_file)

    project_meta = {
        "project_id": project_id,
        "created_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "original_file": str(src_path),
        "source_file": str(dest_file),
        "media_info": media_info,
        "status": "imported",
        "current_video": str(dest_file),
        "current_duration": media_info["duration"]
    }

    with open(project_dir / "project.json", "w", encoding="utf-8") as f:
        json.dump(project_meta, f, indent=2, ensure_ascii=False)

    initial_timeline = {
        "version": "1.0.0",
        "project_id": project_id,
        "meta": {
            "target_resolution": [TARGET_WIDTH, TARGET_HEIGHT],
            "fps": TARGET_FPS,
            "duration": media_info["duration"],
            "total_frames": int(media_info["duration"] * TARGET_FPS)
        },
        "source": {
            "path": str(dest_file),
            "original_width": media_info["width"],
            "original_height": media_info["height"],
            "fps": media_info["fps"]
        },
        "cuts": [
            {
                "id": "clip_01",
                "source_start": 0.0,
                "source_end": media_info["duration"],
                "target_start": 0.0,
                "target_end": media_info["duration"]
            }
        ],
        "captions": [],
        "overlays": [],
        "audio": {
            "target_lufs": -14.0,
            "normalize": True
        },
        "history": [
            {
                "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
                "action": "import",
                "details": f"Imported {src_path.name}"
            }
        ]
    }

    with open(project_dir / "timeline.json", "w", encoding="utf-8") as f:
        json.dump(initial_timeline, f, indent=2, ensure_ascii=False)

    return project_meta
