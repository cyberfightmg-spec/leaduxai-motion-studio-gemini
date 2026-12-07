import json
import subprocess
import time
from pathlib import Path
from typing import Dict, Any, Optional
from .config import PROJECTS_DIR, AVAILABLE_STICKERS, SAFE_AREA, TARGET_WIDTH, TARGET_HEIGHT

def validate_sticker_position(x: int, y: int, width: int = 300, height: int = 300) -> bool:
    """Ensures sticker stays entirely within LeadUX vertical Safe Area."""
    min_x = SAFE_AREA["left"]
    max_x = TARGET_WIDTH - SAFE_AREA["right"]
    min_y = SAFE_AREA["top"]
    max_y = TARGET_HEIGHT - SAFE_AREA["bottom"]

    if x < min_x or (x + width) > max_x:
        return False
    if y < min_y or (y + height) > max_y:
        return False
    return True

def add_semantic_sticker(
    project_id: str,
    sticker_type: str,
    start_time: float,
    end_time: float,
    x: int = 600,
    y: int = 400,
    scale: float = 1.0,
    reason: str = "Semantic visual accent"
) -> Dict[str, Any]:
    project_dir = PROJECTS_DIR / project_id
    timeline_file = project_dir / "timeline.json"

    if sticker_type not in AVAILABLE_STICKERS:
        valid_types = ", ".join(AVAILABLE_STICKERS.keys())
        raise ValueError(f"Invalid sticker type '{sticker_type}'. LeadUX requires meaningful stickers only: {valid_types}")

    if start_time >= end_time:
        raise ValueError("start_time must be less than end_time")

    sticker_info = AVAILABLE_STICKERS[sticker_type]
    png_path = sticker_info["png"]
    svg_path = sticker_info["svg"]
    if not png_path.exists():
        raise FileNotFoundError(f"Sticker asset missing: {png_path}")

    with open(timeline_file, "r", encoding="utf-8") as f:
        timeline = json.load(f)

    overlay_entry = {
        "id": f"overlay_{sticker_type}_{len(timeline.get('overlays', [])) + 1:02d}",
        "type": sticker_type,
        "asset_svg": str(svg_path),
        "asset_png": str(png_path),
        "start_time": round(start_time, 2),
        "end_time": round(end_time, 2),
        "duration": round(end_time - start_time, 2),
        "position": {"x": x, "y": y},
        "scale": scale,
        "animation": "spring_pop_in",
        "semantic_reason": reason
    }

    if "overlays" not in timeline:
        timeline["overlays"] = []

    timeline["overlays"].append(overlay_entry)
    timeline["history"].append({
        "timestamp": time.strftime("%Y-%m-%d %H:%M:%S") if 'time' in globals() else "",
        "action": "add_sticker",
        "details": f"Added {sticker_type} sticker ({start_time}s–{end_time}s) at ({x},{y})"
    })

    with open(timeline_file, "w", encoding="utf-8") as f:
        json.dump(timeline, f, indent=2, ensure_ascii=False)

    return overlay_entry
