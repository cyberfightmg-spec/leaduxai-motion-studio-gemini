"""AI Director: semantic scene planning balancing Motion (60%), Avatar/Hybrid (25%), and Sticker (15%)."""

from __future__ import annotations

import re
from typing import Any, Dict, List, Optional

from .avatar_profile import AvatarProfile
from .schema import VALID_FORMATS, normalize_scene_frames, validate_storyboard
from .templates import TemplateConfig, get_template

# Semantic keyword detectors for Russian editorial scripts
DATA_KEYWORDS = re.compile(
    r"(\d+%|\d+\s*(час|мин|сек|раз|тыс|млн|шаг|этап)|схем|пайплайн|процесс|таблиц|crm|api|бот|агент|метрик|график)",
    re.I,
)
EMOTION_KEYWORDS = re.compile(
    r"(ошибк|боль|теря|уста|рутин|выгора|шок|парадокс|главн|секрет|лома|проблем|хаос|останов)",
    re.I,
)
CTA_KEYWORDS = re.compile(
    r"(подписыв|leadux|лидукс|внедрени|вывод|итог|начни|попробуй|системност)",
    re.I,
)


def _score_beat(text: str, idx: int, total: int) -> Dict[str, Any]:
    """Analyze a script beat for purpose, emotional intensity, and data complexity."""
    has_data = bool(DATA_KEYWORDS.search(text))
    has_emotion = bool(EMOTION_KEYWORDS.search(text))
    is_cta = idx == total - 1 or bool(CTA_KEYWORDS.search(text))

    if idx == 0:
        purpose = "hook"
    elif is_cta and idx == total - 1:
        purpose = "cta"
    elif idx == 1 and has_emotion:
        purpose = "problem-explanation"
    elif has_data:
        purpose = "visual-explanation"
    elif has_emotion:
        purpose = "emotional-accent"
    else:
        purpose = "example"

    return {
        "purpose": purpose,
        "has_data": has_data,
        "has_emotion": has_emotion,
        "is_cta": is_cta,
        "word_count": len(re.findall(r"[\w\d]+", text)),
    }


def _extract_headline(text: str, max_words: int = 5) -> str:
    clean = re.sub(r"[«»\"()]", "", text).strip()
    first_clause = re.split(r"[.!?—:]", clean)[0].strip()
    words = first_clause.split()
    return " ".join(words[:max_words]).upper()


def _extract_kicker(purpose: str, template_id: str) -> str:
    mapping = {
        "hook": "ХУК // ФАКТ",
        "problem-explanation": "ПРОБЛЕМА",
        "visual-explanation": "МЕХАНИЗМ",
        "emotional-accent": "КЛЮЧЕВОЙ ИНСАЙТ",
        "example": "ПРАКТИКА",
        "cta": "LEADUXAI • СИСТЕМЫ",
    }
    return mapping.get(purpose, template_id.upper())


def plan_storyboard(
    project_name: str,
    topic: str,
    beats: List[Dict[str, Any]],
    *,
    profile: AvatarProfile,
    template_id: str = "educational",
    video_format: str = "9:16",
    fps: int = 30,
    master_audio: str = "",
    enable_avatar: bool = True,
    enable_stickers: bool = True,
    avatar_ratio: Optional[float] = None,
    avatar_provider: str = "local_talking_cutout",
    avatar_resolution: str = "480p",
    remove_background: bool = True,
    target_audience: str = "предприниматели и руководители малого бизнеса",
) -> Dict[str, Any]:
    """Create a semantically directed, validated storyboard JSON covering 0..duration with zero gaps.

    Each item in `beats` must provide: `text`, `start` (sec), `duration` (sec),
    and optional `headline`, `subtext`, `purpose`, `force_type`, `placement`, `sticker_mood`, `visual_items`.
    """
    tmpl: TemplateConfig = get_template(template_id)
    width, height = VALID_FORMATS.get(video_format, (1080, 1920))

    total_duration = round(sum(float(b["duration"]) for b in beats), 3)
    target_avatar_share = tmpl.ratios["avatar_hybrid"] if avatar_ratio is None else max(0.0, min(0.85, float(avatar_ratio)))
    if not enable_avatar:
        target_avatar_share = 0.0

    # Score every beat semantically
    scored = [_score_beat(b["text"], i, len(beats)) for i, b in enumerate(beats)]

    # Decide scene types semantically while honoring Motion-first ratio (~60/25/15)
    avatar_budget_sec = total_duration * target_avatar_share
    used_avatar_sec = 0.0
    used_sticker_count = 0
    max_sticker_scenes = max(1, round(len(beats) * tmpl.ratios["sticker"])) if enable_stickers else 0

    # Candidate ordering for avatar/hybrid: problem-explanation, example, cta, emotional-accent
    # Never place avatar back-to-back unless ratio > 0.45
    scenes: List[Dict[str, Any]] = []
    placement_cycle = list(tmpl.preferred_placements)
    placement_idx = 0

    for i, beat in enumerate(beats):
        meta = scored[i]
        purpose = beat.get("purpose") or meta["purpose"]
        start = round(float(beat["start"]), 3)
        dur = round(float(beat["duration"]), 3)
        end = round(start + dur, 3)

        prev_was_avatar = len(scenes) > 0 and scenes[-1]["type"] in ("avatar", "hybrid")
        forced = beat.get("force_type")

        if forced:
            scene_type = forced
            if scene_type in ("avatar", "hybrid") and not enable_avatar:
                scene_type = "sticker" if enable_stickers else "motion"
            if scene_type == "sticker" and not enable_stickers:
                scene_type = "motion"
        else:
            # Semantic assignment
            can_place_avatar = (
                enable_avatar
                and (used_avatar_sec + dur <= avatar_budget_sec + 2.5)
                and (not prev_was_avatar or target_avatar_share >= 0.45)
                and dur <= 12.0
            )
            if i == 0:
                # Hook stays punchy Motion (or Hybrid if podcast)
                scene_type = "hybrid" if (template_id == "video_podcast" and can_place_avatar) else "motion"
            elif can_place_avatar and purpose in ("problem-explanation", "example", "cta"):
                scene_type = "hybrid" if (meta["has_data"] or purpose in ("example", "cta")) else "avatar"
            elif enable_stickers and used_sticker_count < max_sticker_scenes and (meta["has_emotion"] or purpose == "emotional-accent"):
                scene_type = "sticker"
            elif can_place_avatar and used_avatar_sec < avatar_budget_sec * 0.65:
                scene_type = "hybrid"
            else:
                scene_type = "motion"

        if scene_type in ("avatar", "hybrid"):
            used_avatar_sec += dur
        elif scene_type == "sticker":
            used_sticker_count += 1

        # Determine visual style and layout
        headline = beat.get("headline") or _extract_headline(beat["text"])
        subtext = beat.get("subtext") or beat["text"]
        kicker = beat.get("kicker") or _extract_kicker(purpose, template_id)
        visual_style = beat.get("visual_style") or (
            "kinetic-typography" if purpose in ("hook", "cta")
            else "animated-infographic" if meta["has_data"]
            else "editorial-accent"
        )

        scene: Dict[str, Any] = {
            "id": f"scene_{i + 1:03d}",
            "type": scene_type,
            "start": start,
            "duration": dur,
            "purpose": purpose,
            "narration": beat["text"],
            "visual": {
                "style": visual_style,
                "theme": tmpl.visual_theme,
                "kicker": kicker,
                "headline": headline,
                "headlinePosition": beat.get("headline_position", "top"),
                "subtext": subtext,
                "accentWord": beat.get("accent_word", ""),
                "metric": beat.get("metric", ""),
                "items": beat.get("visual_items", []),
                "transition": beat.get("transition") or tmpl.default_transition,
            },
        }

        if scene_type == "sticker":
            mood = beat.get("sticker_mood") or ("shock" if meta["has_emotion"] else "architect")
            scene["sticker"] = {
                "mood": mood,
                "asset": str(profile.sticker_path(mood)),
                "position": beat.get("sticker_position", "bottom-right"),
                "scale": float(beat.get("sticker_scale", 0.85)),
                "label": beat.get("sticker_label", ""),
            }

        if scene_type in ("avatar", "hybrid"):
            placement = beat.get("placement")
            if not placement:
                if scene_type == "avatar":
                    placement = "fullscreen" if purpose == "problem-explanation" else "layered"
                else:
                    placement = placement_cycle[placement_idx % len(placement_cycle)]
                    placement_idx += 1

            rm_bg = remove_background if placement in ("cutout", "layered", "dynamic") else bool(beat.get("remove_background", False))
            mood = beat.get("avatar_mood") or (
                "cta" if purpose == "cta"
                else "tense" if purpose == "problem-explanation"
                else "confident" if purpose == "example"
                else "explain"
            )
            scene["avatar"] = {
                "provider": avatar_provider,
                "placement": placement,
                "position": beat.get("avatar_position", "bottom-right" if placement in ("cutout", "pip") else "center"),
                "scale": float(beat.get("avatar_scale", 0.52 if placement == "cutout" else 0.42 if placement == "pip" else 1.0)),
                "removeBackground": rm_bg,
                "reference": profile.profile_id,
                "mood": mood,
                "audioStart": start,
                "audioEnd": end,
                "resolution": avatar_resolution,
                "prompt": profile.build_avatar_prompt(purpose, emotion=mood, style=tmpl.visual_theme),
                "videoSrc": None,
                "alphaVideoSrc": None,
                "matteVideoSrc": None,
                "status": "pending",
            }

        if scene_type == "media":
            scene["media"] = {
                "src": beat.get("media_src", ""),
                "kind": beat.get("media_kind", "image"),
                "caption": beat.get("media_caption", ""),
                "fullBleed": bool(beat.get("media_full_bleed", False)),
                "objectPosition": beat.get("media_object_position", "center center"),
            }

        scenes.append(scene)

    # Guarantee at least one sticker beat in multi-scene videos when stickers are enabled
    if enable_stickers and max_sticker_scenes >= 1 and used_sticker_count == 0 and len(scenes) >= 4:
        for cand in scenes[1:-1]:
            if cand["type"] == "motion":
                cand["type"] = "sticker"
                cand["sticker"] = {
                    "mood": "architect",
                    "asset": str(profile.sticker_path("architect")),
                    "position": "bottom-right",
                    "scale": 0.85,
                    "label": "",
                }
                break

    storyboard: Dict[str, Any] = {
        "project": project_name,
        "topic": topic,
        "targetAudience": target_audience,
        "template": template_id,
        "visualTheme": tmpl.visual_theme,
        "palette": tmpl.palette,
        "format": video_format,
        "width": width,
        "height": height,
        "fps": fps,
        "duration": total_duration,
        "masterAudio": master_audio,
        "avatarProfile": profile.profile_id,
        "settings": {
            "enableAvatar": enable_avatar,
            "enableStickers": enable_stickers,
            "autoDirector": True,
            "avatarRatioTarget": round(target_avatar_share, 2),
            "avatarProvider": avatar_provider,
            "avatarResolution": avatar_resolution,
            "removeBackground": remove_background,
            "maxBudgetUsd": 2.0,
        },
        "subtitles": [],
        "scenes": scenes,
    }

    storyboard = normalize_scene_frames(storyboard)
    ok, errs, warns = validate_storyboard(storyboard)
    storyboard["validation"] = {"valid": ok, "errors": errs, "warnings": warns}
    return storyboard
