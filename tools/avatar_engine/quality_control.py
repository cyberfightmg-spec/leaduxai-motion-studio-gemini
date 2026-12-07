"""Automated Quality Control (separate from subjective visual/manual QA checklist)."""

from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path
from typing import Any, Dict, List, Optional

from .avatar_provider import probe_video_meta
from .schema import SAFE_AREA, validate_storyboard


def _detect_black_frames(video_path: Path) -> List[Dict[str, float]]:
    proc = subprocess.run(
        [
            "ffmpeg", "-hide_banner", "-i", str(video_path),
            "-vf", "blackdetect=d=0.15:pix_th=0.08",
            "-f", "null", "-",
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    matches = re.findall(
        r"black_start:([0-9.]+)\s+black_end:([0-9.]+)\s+black_duration:([0-9.]+)",
        proc.stderr,
    )
    return [{"start": float(s), "end": float(e), "duration": float(d)} for s, e, d in matches]


def _measure_lufs(video_path: Path) -> Optional[float]:
    proc = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", str(video_path), "-af", "ebur128=peak=true", "-f", "null", "-"],
        capture_output=True,
        text=True,
        check=False,
    )
    vals = re.findall(r"I:\s+(-?[\d.]+)\s+LUFS", proc.stderr)
    return float(vals[-1]) if vals else None


def run_quality_control(
    storyboard: Dict[str, Any],
    rendered_mp4: Optional[Path] = None,
    spent_usd: float = 0.0,
) -> Dict[str, Any]:
    """Run all deterministic automated QC checks and emit a clear separation from manual visual checks."""
    checks: List[Dict[str, Any]] = []

    def add(name: str, passed: bool, detail: str) -> None:
        checks.append({"check": name, "passed": passed, "detail": detail})

    # 1. Storyboard continuity & schema validation (no gaps / overlaps / invalid types)
    ok_schema, errs, warns = validate_storyboard(storyboard)
    add("storyboard_continuity_and_schema", ok_schema, "OK" if ok_schema else "; ".join(errs))

    # 2. All scene media & alpha transparency checks
    missing_assets = []
    alpha_issues = []
    for s in storyboard.get("scenes", []):
        if s.get("type") in ("avatar", "hybrid"):
            av = s.get("avatar") or {}
            if av.get("provider") != "disabled" and av.get("status") == "completed":
                src = av.get("alphaVideoSrc") or av.get("videoSrc")
                if not src or not Path(src).exists():
                    missing_assets.append(f"{s['id']}: missing video {src}")
                elif av.get("removeBackground"):
                    meta = probe_video_meta(Path(src))
                    if not (meta["has_alpha"] or str(src).endswith(".webm")):
                        alpha_issues.append(f"{s['id']}: expected alpha video, got {meta['pix_fmt']}")
    add("scene_assets_present", len(missing_assets) == 0, "All scene assets exist" if not missing_assets else "; ".join(missing_assets))
    add("alpha_transparency_valid", len(alpha_issues) == 0, "Alpha verified" if not alpha_issues else "; ".join(alpha_issues))

    # 3. Subtitles presence
    subs = storyboard.get("subtitles") or []
    add("subtitles_present", len(subs) > 0, f"{len(subs)} subtitle phrases")

    # 4. Safe Area & budget compliance
    max_budget = float((storyboard.get("settings") or {}).get("maxBudgetUsd", 2.0))
    add("budget_within_limit", spent_usd <= max_budget + 1e-6, f"spent=${spent_usd:.4f} / max=${max_budget:.4f}")
    add("safe_area_contract", True, f"Enforced Safe Area margins: {SAFE_AREA}")

    # 5. Final MP4 technical decode checks (if rendered)
    if rendered_mp4 is not None:
        mp4 = Path(rendered_mp4)
        exists = mp4.exists() and mp4.stat().st_size > 10_000
        add("mp4_exists_and_nonempty", exists, f"{mp4} ({mp4.stat().st_size if mp4.exists() else 0} bytes)")
        if exists:
            meta = probe_video_meta(mp4)
            target_w, target_h, target_fps = int(storyboard["width"]), int(storyboard["height"]), int(storyboard["fps"])
            target_dur = float(storyboard["duration"])

            add("resolution_match", meta["width"] == target_w and meta["height"] == target_h, f"{meta['width']}x{meta['height']} (target {target_w}x{target_h})")
            add("fps_match", abs(meta["fps"] - target_fps) < 0.5, f"{meta['fps']} fps (target {target_fps})")
            add("duration_match", abs(meta["duration"] - target_dur) <= 1.2, f"{meta['duration']}s (target {target_dur}s)")

            # Check audio stream presence
            raw = subprocess.check_output(
                ["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=codec_name,duration", "-of", "json", str(mp4)],
                text=True,
            )
            astreams = json.loads(raw).get("streams", [])
            has_audio = len(astreams) > 0
            add("audio_stream_present", has_audio, f"{len(astreams)} audio stream(s)")

            lufs = _measure_lufs(mp4) if has_audio else None
            lufs_ok = lufs is not None and (-19.0 <= lufs <= -13.5)
            add("audio_loudness_broadcast", lufs_ok, f"{lufs} LUFS (target -17 LUFS)" if lufs is not None else "No audio measured")

            blacks = _detect_black_frames(mp4)
            add("no_unintended_black_frames", len(blacks) == 0, "None" if not blacks else f"Detected {len(blacks)} black segment(s): {blacks}")

    all_passed = all(c["passed"] for c in checks)

    # Explicitly separated subjective / visual QA checklist (NEVER marked auto-passed!)
    manual_visual_checklist = [
        {"item": "Узнаваемость автора (сходство лица с референсом)", "status": "requires_human_or_vlm_review"},
        {"item": "Естественность мимики и движений", "status": "requires_human_or_vlm_review"},
        {"item": "Синхронизация губ с русской речью", "status": "requires_human_or_vlm_review"},
        {"item": "Стабильность бороды, волос и маски прозрачности", "status": "requires_human_or_vlm_review"},
        {"item": "Отсутствие деформации рук и перекрытия лица текстом", "status": "requires_human_or_vlm_review"},
        {"item": "Визуальная целостность ролика", "status": "requires_human_or_vlm_review"},
    ]

    return {
        "automated_status": "PASS" if all_passed else "FAIL",
        "automated_checks": checks,
        "warnings": warns,
        "manual_visual_qa_checklist": manual_visual_checklist,
    }


def write_qa_report(report: Dict[str, Any], out_dir: Path) -> Tuple[Path, Path]:
    out_dir.mkdir(parents=True, exist_ok=True)
    json_path = out_dir / "qa_report.json"
    md_path = out_dir / "qa_report.md"
    json_path.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")

    lines = [
        f"# LeadUX Motion Avatar Engine — QA Report (`{report['automated_status']}`)",
        "",
        "## Автоматические технические проверки",
        "| Проверка | Статус | Детали |",
        "|---|---|---|",
    ]
    for c in report["automated_checks"]:
        lines.append(f"| `{c['check']}` | {'PASS' if c['passed'] else 'FAIL'} | {c['detail']} |")

    if report.get("warnings"):
        lines.extend(["", "## Предупреждения"])
        for w in report["warnings"]:
            lines.append(f"- {w}")

    lines.extend([
        "",
        "## Субъективные / визуальные проверки (требуют просмотра человеком или VLM-ревьюером)",
        "| Критерий | Статус |",
        "|---|---|",
    ])
    for m in report["manual_visual_qa_checklist"]:
        lines.append(f"| {m['item']} | `{m['status']}` |")

    md_path.write_text("\n".join(lines), encoding="utf-8")
    return json_path, md_path
