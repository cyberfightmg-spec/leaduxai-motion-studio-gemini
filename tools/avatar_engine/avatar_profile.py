"""Centralized Avatar Profile loader & identity consistency validator."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional

BASE_DIR = Path(__file__).resolve().parent.parent.parent
DEFAULT_PROFILE_PATH = BASE_DIR / "config" / "avatar_profile.json"
EXAMPLE_PROFILE_PATH = BASE_DIR / "config" / "avatar_profile.example.json"


@dataclass
class AvatarProfile:
    profile_id: str
    display_name: str
    identity: Dict[str, Any]
    references: Dict[str, Any]
    voice: Dict[str, Any]
    consistency_rules: Dict[str, Any]
    source_path: Path = field(default=DEFAULT_PROFILE_PATH)

    def resolve_path(self, rel_or_abs: str) -> Path:
        p = Path(rel_or_abs)
        return p if p.is_absolute() else (BASE_DIR / p)

    @property
    def primary_photo(self) -> Path:
        return self.resolve_path(self.references["primary_photo"])

    @property
    def local_author_video(self) -> Optional[Path]:
        raw = self.references.get("local_author_video")
        return self.resolve_path(raw) if raw else None

    def sticker_path(self, mood: str) -> Path:
        stickers = self.references.get("realistic_stickers", {})
        if mood in stickers:
            return self.resolve_path(stickers[mood])
        return self.resolve_path(stickers.get("architect", self.references["primary_photo"]))

    def locked_pair(self, mood: str) -> Dict[str, Path]:
        pairs = self.references.get("locked_talking_pairs", {})
        selected = pairs.get(mood) or pairs.get("explain")
        if not selected:
            raise FileNotFoundError(f"No locked talking pair found for mood '{mood}'")
        return {
            "closed": self.resolve_path(selected["closed"]),
            "open": self.resolve_path(selected["open"]),
        }

    def build_avatar_prompt(self, scene_purpose: str, emotion: str = "confident", style: str = "editorial") -> str:
        """Build a consistent prompt preserving face, beard, hair, wardrobe, lighting, and restrained motion."""
        ident = self.identity
        wardrobe = ident.get("wardrobe", {}).get("primary", "dark navy suit, white shirt, burgundy tie")
        motion = ident.get("preferred_motion", "calm natural hand gestures and subtle head nods")
        lighting = ident.get("lighting", "soft neutral studio key light")
        return (
            f"Photorealistic waist-up talking portrait of the exact reference man "
            f"({ident.get('beard', 'neat dark beard')}, {ident.get('hair', 'short dark hair')}), "
            f"wearing {wardrobe}. Expression: {emotion} for {scene_purpose}. "
            f"Motion: {motion}. Lighting: {lighting}. "
            f"Visual style: {style}, clean uniform studio backdrop suitable for video matting, "
            f"preserve exact facial likeness, stable beard and hands, no abrupt camera jumps."
        )

    def validate_assets(self) -> Dict[str, Any]:
        missing: List[str] = []
        checked: List[str] = []

        for key, path in [
            ("primary_photo", self.primary_photo),
            ("local_author_video", self.local_author_video),
        ]:
            if path is None:
                continue
            checked.append(f"{key}:{path}")
            if not path.exists():
                missing.append(f"{key} -> {path}")

        for mood, rel in self.references.get("realistic_stickers", {}).items():
            p = self.resolve_path(rel)
            checked.append(f"sticker:{mood}")
            if not p.exists():
                missing.append(f"sticker:{mood} -> {p}")

        for mood, pair in self.references.get("locked_talking_pairs", {}).items():
            for state in ("closed", "open"):
                p = self.resolve_path(pair[state])
                checked.append(f"locked:{mood}:{state}")
                if not p.exists():
                    missing.append(f"locked:{mood}:{state} -> {p}")

        return {
            "valid": len(missing) == 0,
            "checked_count": len(checked),
            "missing": missing,
        }


def load_avatar_profile(path: Optional[Path] = None) -> AvatarProfile:
    target = Path(path) if path else DEFAULT_PROFILE_PATH
    if not target.exists() and path is None and EXAMPLE_PROFILE_PATH.exists():
        target = EXAMPLE_PROFILE_PATH
    if not target.exists():
        raise FileNotFoundError(f"Avatar profile not found: {target}")
    data = json.loads(target.read_text(encoding="utf-8"))
    return AvatarProfile(
        profile_id=data["profile_id"],
        display_name=data["display_name"],
        identity=data["identity"],
        references=data["references"],
        voice=data["voice"],
        consistency_rules=data.get("consistency_rules", {}),
        source_path=target,
    )
