"""Scene data structure and strict storyboard validation for LeadUX Motion Avatar Engine."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Dict, List, Tuple

VALID_SCENE_TYPES = {"motion", "sticker", "avatar", "hybrid", "media"}
VALID_PLACEMENTS = {"fullscreen", "pip", "cutout", "split_screen", "layered", "dynamic"}
VALID_TRANSITIONS = {"cut", "fade", "slide", "zoom", "wipe"}
VALID_FORMATS = {
    "9:16": (1080, 1920),
    "16:9": (1920, 1080),
    "1:1": (1080, 1080),
}
SAFE_AREA = {"left": 72, "right": 72, "top": 150, "bottom": 220}


def validate_storyboard(data: Dict[str, Any], tolerance_sec: float = 0.08) -> Tuple[bool, List[str], List[str]]:
    """Validate storyboard JSON structure, timeline continuity, placements, and safe areas.

    Returns (is_valid, errors, warnings).
    """
    errors: List[str] = []
    warnings: List[str] = []

    for req in ("project", "format", "width", "height", "fps", "duration", "scenes"):
        if req not in data:
            errors.append(f"Missing required root field: '{req}'")

    if errors:
        return False, errors, warnings

    width = int(data["width"])
    height = int(data["height"])
    fps = int(data["fps"])
    duration = float(data["duration"])
    scenes = data["scenes"]

    if width <= 0 or height <= 0:
        errors.append(f"Invalid dimensions: {width}x{height}")
    if fps not in (24, 25, 30, 60):
        warnings.append(f"Unusual FPS {fps}; standard values are 25 or 30")
    if duration <= 0:
        errors.append(f"Invalid duration: {duration}")
    if not isinstance(scenes, list) or len(scenes) == 0:
        errors.append("Storyboard 'scenes' must be a non-empty list")
        return False, errors, warnings

    seen_ids = set()
    sorted_scenes = sorted(scenes, key=lambda s: float(s.get("start", 0)))

    first_start = float(sorted_scenes[0].get("start", 0))
    if abs(first_start) > tolerance_sec:
        errors.append(f"Timeline does not start at 0s (first scene starts at {first_start:.3f}s)")

    prev_end = 0.0
    avatar_time = 0.0
    motion_time = 0.0
    sticker_time = 0.0

    for idx, s in enumerate(sorted_scenes):
        sid = s.get("id", f"index_{idx}")
        if sid in seen_ids:
            errors.append(f"Duplicate scene id: '{sid}'")
        seen_ids.add(sid)

        stype = s.get("type")
        if stype not in VALID_SCENE_TYPES:
            errors.append(f"Scene '{sid}': invalid type '{stype}' (allowed: {sorted(VALID_SCENE_TYPES)})")

        start = float(s.get("start", -1))
        dur = float(s.get("duration", 0))
        if start < -tolerance_sec:
            errors.append(f"Scene '{sid}': negative start {start}")
        if dur <= 0:
            errors.append(f"Scene '{sid}': duration must be > 0 (got {dur})")

        end = start + dur

        # Gap / overlap check
        if idx > 0:
            delta = start - prev_end
            if delta > tolerance_sec:
                errors.append(f"Gap of {delta:.3f}s between previous scene end ({prev_end:.3f}s) and '{sid}' start ({start:.3f}s)")
            elif delta < -tolerance_sec:
                errors.append(f"Overlap of {-delta:.3f}s between previous scene end ({prev_end:.3f}s) and '{sid}' start ({start:.3f}s)")
        prev_end = end

        if stype in ("avatar", "hybrid"):
            avatar_time += dur
            av = s.get("avatar")
            if not isinstance(av, dict):
                errors.append(f"Scene '{sid}' ({stype}) is missing 'avatar' configuration object")
            else:
                placement = av.get("placement", "fullscreen")
                if placement not in VALID_PLACEMENTS:
                    errors.append(f"Scene '{sid}': invalid avatar placement '{placement}'")
                a_start = float(av.get("audioStart", start))
                a_end = float(av.get("audioEnd", end))
                if a_end <= a_start:
                    errors.append(f"Scene '{sid}': avatar audioEnd ({a_end}) must be > audioStart ({a_start})")
                if a_start < -tolerance_sec or a_end > duration + tolerance_sec:
                    errors.append(f"Scene '{sid}': avatar audio range [{a_start}, {a_end}] exceeds duration {duration}")
                if dur > 15.0:
                    warnings.append(f"Scene '{sid}': avatar clip duration {dur:.1f}s exceeds recommended 5-10s MVP segment")
                scale = float(av.get("scale", 1.0))
                if not (0.15 <= scale <= 1.5):
                    errors.append(f"Scene '{sid}': avatar scale {scale} out of valid bounds [0.15, 1.5]")
        elif stype == "motion":
            motion_time += dur
        elif stype == "sticker":
            sticker_time += dur

        # Transition check
        tr = (s.get("visual") or {}).get("transition", "cut")
        if tr not in VALID_TRANSITIONS:
            warnings.append(f"Scene '{sid}': non-standard transition '{tr}'")

    # Total timeline coverage check
    tail_diff = abs(prev_end - duration)
    if tail_diff > tolerance_sec:
        errors.append(f"Scenes end at {prev_end:.3f}s, which does not match project duration {duration:.3f}s")

    # Anti-monotony warning if avatar covers >70% of a multi-scene video
    if len(sorted_scenes) >= 4 and duration > 0 and (avatar_time / duration) > 0.70:
        warnings.append(
            f"Avatar/Hybrid covers {avatar_time / duration * 100:.0f}% of the video; "
            f"recommended default is ~25% so motion graphics remain primary."
        )

    return len(errors) == 0, errors, warnings


def normalize_scene_frames(data: Dict[str, Any]) -> Dict[str, Any]:
    """Attach exact frame boundaries (startFrame, durationInFrames) ensuring zero frame gaps."""
    fps = int(data["fps"])
    total_frames = max(1, int(round(float(data["duration"]) * fps)))
    scenes = sorted(data["scenes"], key=lambda s: float(s["start"]))

    cursor = 0
    for idx, s in enumerate(scenes):
        if idx == len(scenes) - 1:
            dur_frames = max(1, total_frames - cursor)
        else:
            next_start_frame = int(round(float(scenes[idx + 1]["start"]) * fps))
            dur_frames = max(1, next_start_frame - cursor)
        s["startFrame"] = cursor
        s["durationInFrames"] = dur_frames
        cursor += dur_frames

    data["totalFrames"] = total_frames
    data["scenes"] = scenes
    return data


def save_storyboard(data: Dict[str, Any], path: Path) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
    return path


def load_storyboard(path: Path) -> Dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))
