"""Content-addressed caching and cost/budget tracking for Avatar Engine."""

from __future__ import annotations

import hashlib
import json
import math
import time
from pathlib import Path
from typing import Any, Dict, Optional

from .avatar_profile import BASE_DIR

DEFAULT_CACHE_DIR = BASE_DIR / "cache" / "avatar_engine"

# Verified per-second reference rates (USD) from WaveSpeedAI & Kie.ai InfiniteTalk docs (Dec 2026)
PROVIDER_RATES_PER_SEC: Dict[str, Dict[str, float]] = {
    "infinitetalk_wavespeed": {"480p": 0.015, "720p": 0.030, "1080p": 0.050},
    "infinitetalk_kie": {"480p": 0.015, "720p": 0.030, "1080p": 0.050},
    "remote_worker": {"480p": 0.005, "720p": 0.010, "1080p": 0.015},
    "local_infinitetalk": {"480p": 0.0, "720p": 0.0, "1080p": 0.0},
    "local_author_video": {"480p": 0.0, "720p": 0.0, "1080p": 0.0},
    "local_talking_cutout": {"480p": 0.0, "720p": 0.0, "1080p": 0.0},
    "local_studio_avatar": {"480p": 0.0, "720p": 0.0, "1080p": 0.0},
    "disabled": {"480p": 0.0, "720p": 0.0, "1080p": 0.0},
}


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def estimate_clip_cost_usd(provider: str, duration_sec: float, resolution: str = "480p") -> float:
    """Estimate cost using documented billing rules (rounded up to whole sec, min 3s for paid APIs)."""
    rates = PROVIDER_RATES_PER_SEC.get(provider, {"480p": 0.03, "720p": 0.06})
    rate = rates.get(resolution, rates.get("480p", 0.0))
    if rate <= 0.0:
        return 0.0
    billed_sec = max(3, int(math.ceil(duration_sec)))
    return round(billed_sec * rate, 4)


def estimate_storyboard_cost(storyboard: Dict[str, Any]) -> Dict[str, Any]:
    """Calculate itemized cost estimate before expensive avatar generation."""
    items = []
    total_usd = 0.0
    total_avatar_sec = 0.0
    for s in storyboard.get("scenes", []):
        if s.get("type") not in ("avatar", "hybrid"):
            continue
        av = s.get("avatar") or {}
        provider = av.get("provider", "disabled")
        res = av.get("resolution", "480p")
        dur = float(s.get("duration", 0))
        cost = estimate_clip_cost_usd(provider, dur, res)
        total_usd += cost
        total_avatar_sec += dur
        items.append({
            "scene_id": s["id"],
            "provider": provider,
            "resolution": res,
            "duration_sec": round(dur, 2),
            "estimated_usd": cost,
        })
    max_budget = float((storyboard.get("settings") or {}).get("maxBudgetUsd", 2.0))
    return {
        "total_avatar_scenes": len(items),
        "total_avatar_sec": round(total_avatar_sec, 2),
        "estimated_total_usd": round(total_usd, 4),
        "max_budget_usd": max_budget,
        "within_budget": total_usd <= max_budget,
        "warning_near_budget": total_usd >= max_budget * 0.80 and total_usd <= max_budget,
        "items": items,
    }


class AvatarCache:
    """Deterministic cache keyed by (provider, model, ref_hash, audio_hash, prompt, params).

    Guarantees a talking avatar clip is NEVER reused for different spoken audio.
    """

    def __init__(self, cache_dir: Optional[Path] = None):
        self.cache_dir = Path(cache_dir) if cache_dir else DEFAULT_CACHE_DIR
        self.cache_dir.mkdir(parents=True, exist_ok=True)

    def make_key(
        self,
        *,
        provider: str,
        model: str,
        reference_path: Path,
        audio_path: Path,
        prompt: str,
        resolution: str,
        fps: int,
        extra: Optional[Dict[str, Any]] = None,
    ) -> str:
        payload = {
            "provider": provider,
            "model": model,
            "ref_sha256": sha256_file(reference_path) if reference_path.exists() else str(reference_path),
            "audio_sha256": sha256_file(audio_path) if audio_path.exists() else str(audio_path),
            "prompt": prompt,
            "resolution": resolution,
            "fps": fps,
            "extra": extra or {},
        }
        raw = json.dumps(payload, sort_keys=True, ensure_ascii=False).encode("utf-8")
        return hashlib.sha256(raw).hexdigest()[:24]

    def get(self, key: str) -> Optional[Dict[str, Any]]:
        meta_file = self.cache_dir / f"{key}.json"
        if not meta_file.exists():
            return None
        meta = json.loads(meta_file.read_text(encoding="utf-8"))
        vpath = meta.get("video_path")
        if vpath and Path(vpath).exists() and Path(vpath).stat().st_size > 0:
            return meta
        return None

    def put(self, key: str, meta: Dict[str, Any]) -> Path:
        meta_file = self.cache_dir / f"{key}.json"
        meta_file.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
        return meta_file


class BudgetGuard:
    """Tracks actual cumulative spend, emits warnings at 80%, and blocks requests exceeding budget."""

    def __init__(self, max_budget_usd: float = 2.0, ledger_path: Optional[Path] = None):
        self.max_budget_usd = float(max_budget_usd)
        self.ledger_path = ledger_path or (DEFAULT_CACHE_DIR / "cost_ledger.json")
        self.ledger_path.parent.mkdir(parents=True, exist_ok=True)
        self.spent_usd: float = 0.0
        self.entries: list[Dict[str, Any]] = []

    def check_allowed(self, estimated_cost: float) -> Tuple[bool, str]:
        projected = self.spent_usd + estimated_cost
        if projected > self.max_budget_usd + 1e-6:
            return (
                False,
                f"Budget exceeded: projected ${projected:.4f} > max ${self.max_budget_usd:.4f}. "
                "Increase maxBudgetUsd or switch to a local provider.",
            )
        if self.max_budget_usd > 0 and projected >= self.max_budget_usd * 0.80:
            return True, f"WARNING: projected spend ${projected:.4f} reaches >= 80% of budget ${self.max_budget_usd:.4f}."
        return True, "OK"

    def record(self, scene_id: str, provider: str, cost_usd: float, cache_hit: bool) -> None:
        actual = 0.0 if cache_hit else float(cost_usd)
        self.spent_usd = round(self.spent_usd + actual, 4)
        entry = {
            "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
            "scene_id": scene_id,
            "provider": provider,
            "cost_usd": actual,
            "cache_hit": cache_hit,
            "cumulative_usd": self.spent_usd,
        }
        self.entries.append(entry)
        self.ledger_path.write_text(
            json.dumps({"max_budget_usd": self.max_budget_usd, "spent_usd": self.spent_usd, "entries": self.entries}, indent=2),
            encoding="utf-8",
        )
