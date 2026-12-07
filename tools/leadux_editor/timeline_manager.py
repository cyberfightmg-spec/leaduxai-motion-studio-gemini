import json
import time
from pathlib import Path
from typing import Dict, Any, List, Optional
from .config import PROJECTS_DIR

def load_timeline(project_id: str) -> Dict[str, Any]:
    project_dir = PROJECTS_DIR / project_id
    timeline_file = project_dir / "timeline.json"
    if not timeline_file.exists():
        raise FileNotFoundError(f"Timeline not found: {timeline_file}")
    with open(timeline_file, "r", encoding="utf-8") as f:
        return json.load(f)

def save_timeline(project_id: str, timeline: Dict[str, Any]):
    project_dir = PROJECTS_DIR / project_id
    timeline_file = project_dir / "timeline.json"
    with open(timeline_file, "w", encoding="utf-8") as f:
        json.dump(timeline, f, indent=2, ensure_ascii=False)

def log_timeline_event(timeline: Dict[str, Any], action: str, details: str):
    if "history" not in timeline:
        timeline["history"] = []
    timeline["history"].append({
        "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
        "action": action,
        "details": details
    })

def update_overlay_timing(project_id: str, overlay_id: str, new_start: float, new_end: float) -> Dict[str, Any]:
    timeline = load_timeline(project_id)
    overlays = timeline.get("overlays", [])
    target = next((o for o in overlays if o["id"] == overlay_id), None)
    if not target:
        raise ValueError(f"Overlay {overlay_id} not found in timeline")

    target["start_time"] = round(new_start, 2)
    target["end_time"] = round(new_end, 2)
    target["duration"] = round(new_end - new_start, 2)

    log_timeline_event(timeline, "shift_overlay", f"Shifted {overlay_id} to {new_start}s–{new_end}s")
    save_timeline(project_id, timeline)
    return target

def delete_overlay(project_id: str, overlay_id: str) -> bool:
    timeline = load_timeline(project_id)
    overlays = timeline.get("overlays", [])
    initial_len = len(overlays)
    timeline["overlays"] = [o for o in overlays if o["id"] != overlay_id]
    if len(timeline["overlays"]) < initial_len:
        log_timeline_event(timeline, "delete_overlay", f"Removed overlay {overlay_id}")
        save_timeline(project_id, timeline)
        return True
    return False

def get_timeline_markdown(project_id: str) -> str:
    timeline = load_timeline(project_id)
    meta = timeline.get("meta", {})
    overlays = timeline.get("overlays", [])
    captions = timeline.get("captions", [])
    history = timeline.get("history", [])

    md = [
        f"# Timeline Plan: {project_id}",
        f"**Длительность:** {meta.get('duration', 0):.2f}s | **Кадров:** {meta.get('total_frames', 0)} @ {meta.get('fps', 30)} FPS | **Разрешение:** {meta.get('target_resolution', [1080, 1920])}",
        "",
        "## Оверлеи и стикеры",
        "| ID | Тип | Интервал | Позиция | Анимация | Причина |",
        "|---|---|---|---|---|---|"
    ]
    if overlays:
        for o in overlays:
            pos = f"({o['position']['x']}, {o['position']['y']})"
            md.append(f"| `{o['id']}` | {o['type']} | {o['start_time']}s – {o['end_time']}s | {pos} | {o.get('animation')} | {o.get('semantic_reason')} |")
    else:
        md.append("| — | — | — | — | — | — |")

    md.extend([
        "",
        f"## Субтитры ({len(captions)} фраз)",
        "| ID | Таймкод | Текст |",
        "|---|---|---|"
    ])
    for c in captions[:8]:
        md.append(f"| `{c['id']}` | {c['start']}s – {c['end']}s | **{c['text']}** |")
    if len(captions) > 8:
        md.append(f"| ... | ... | *и ещё {len(captions) - 8} фраз* |")

    md.extend([
        "",
        "## История правок агента",
        "| Время | Действие | Детали |",
        "|---|---|---|"
    ])
    for h in history:
        md.append(f"| {h['timestamp']} | `{h['action']}` | {h['details']} |")

    return "\n".join(md)
