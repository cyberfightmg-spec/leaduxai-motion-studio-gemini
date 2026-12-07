"""Command-line interface for LeadUX Motion Avatar Engine."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from .avatar_profile import load_avatar_profile
from .avatar_provider import LocalInfiniteTalkProvider
from .cache_budget import estimate_storyboard_cost
from .pipeline import (
    PROJECTS_AVATAR_DIR,
    generate_avatar_scenes,
    init_avatar_project,
    render_project,
)
from .quality_control import run_quality_control, write_qa_report
from .schema import load_storyboard, validate_storyboard
from .studio_server import run_studio_server
from .templates import list_templates


def main() -> None:
    parser = argparse.ArgumentParser(
        prog="leadux-avatar-engine",
        description="LeadUX Motion Avatar Engine — Unified Motion Graphics + Talking Avatar Pipeline",
    )
    sub = parser.add_subparsers(dest="cmd", required=True)

    sub.add_parser("check-env", help="Verify hardware, Avatar Profile assets, and InfiniteTalk preflight")
    sub.add_parser("templates", help="List all 10 available video templates")

    p_init = sub.add_parser("init", help="Create storyboard + master voiceover from script JSON")
    p_init.add_argument("--id", required=True, help="Project ID")
    p_init.add_argument("--script", required=True, help="Path to JSON file with {topic, beats: [{text, ...}]}")
    p_init.add_argument("--template", default="educational")
    p_init.add_argument("--format", default="9:16", choices=["9:16", "16:9", "1:1"])
    p_init.add_argument("--provider", default="local_talking_cutout")
    p_init.add_argument("--resolution", default="480p", choices=["480p", "720p", "1080p"])
    p_init.add_argument("--avatar-ratio", type=float, default=None)
    p_init.add_argument("--no-avatar", action="store_true")
    p_init.add_argument("--no-stickers", action="store_true")
    p_init.add_argument("--max-budget", type=float, default=2.0)
    p_init.add_argument("--existing-audio", default=None)

    p_est = sub.add_parser("estimate", help="Show itemized avatar generation cost estimate")
    p_est.add_argument("project_id")

    p_gen = sub.add_parser("generate-avatars", help="Generate (or resume) avatar scenes with matting")
    p_gen.add_argument("project_id")
    p_gen.add_argument("--scene", default=None, help="Regenerate only one scene ID (e.g. scene_002)")
    p_gen.add_argument("--force", action="store_true")
    p_gen.add_argument("--matting", default="auto")
    p_gen.add_argument("--no-resume", action="store_true")

    p_rend = sub.add_parser("render", help="Render preview or final MP4 via Remotion + finish.mjs")
    p_rend.add_argument("project_id")
    p_rend.add_argument("--preview", action="store_true")
    p_rend.add_argument("--out", default=None)

    p_qa = sub.add_parser("qa", help="Run automated quality control on project & rendered MP4")
    p_qa.add_argument("project_id")
    p_qa.add_argument("--mp4", default=None)

    p_ui = sub.add_parser("studio", help="Start local interactive storyboard & avatar settings Studio Web UI")
    p_ui.add_argument("--port", type=int, default=8765)

    args = parser.parse_args()

    if args.cmd == "check-env":
        profile = load_avatar_profile()
        out = {
            "hardware": LocalInfiniteTalkProvider.check_hardware(),
            "profile": profile.profile_id,
            "profile_assets": profile.validate_assets(),
        }
        print(json.dumps(out, indent=2, ensure_ascii=False))
        return

    if args.cmd == "templates":
        print(json.dumps(list_templates(), indent=2, ensure_ascii=False))
        return

    if args.cmd == "init":
        spec = json.loads(Path(args.script).read_text(encoding="utf-8"))
        res = init_avatar_project(
            project_id=args.id,
            topic=spec["topic"],
            beats=spec["beats"],
            template_id=args.template,
            video_format=args.format,
            enable_avatar=not args.no_avatar,
            enable_stickers=not args.no_stickers,
            avatar_ratio=args.avatar_ratio,
            avatar_provider="disabled" if args.no_avatar else args.provider,
            avatar_resolution=args.resolution,
            max_budget_usd=args.max_budget,
            existing_master_audio=Path(args.existing_audio) if args.existing_audio else None,
        )
        print(json.dumps({
            "project_dir": res["project_dir"],
            "storyboard_path": res["storyboard_path"],
            "duration": res["storyboard"]["duration"],
            "scenes": len(res["storyboard"]["scenes"]),
            "costEstimate": res["storyboard"]["costEstimate"],
            "validation": res["storyboard"]["validation"],
        }, indent=2, ensure_ascii=False))
        return

    if args.cmd == "estimate":
        sb = load_storyboard(PROJECTS_AVATAR_DIR / args.project_id / "storyboard.json")
        print(json.dumps(estimate_storyboard_cost(sb), indent=2, ensure_ascii=False))
        return

    if args.cmd == "generate-avatars":
        res = generate_avatar_scenes(
            args.project_id,
            only_scene_id=args.scene,
            force_regenerate=args.force,
            matting_backend=args.matting,
            resume=not args.no_resume,
        )
        print(json.dumps(res, indent=2, ensure_ascii=False))
        return

    if args.cmd == "render":
        res = render_project(
            args.project_id,
            preview=args.preview,
            output_mp4=Path(args.out) if args.out else None,
        )
        print(json.dumps(res, indent=2, ensure_ascii=False))
        return

    if args.cmd == "qa":
        pdir = PROJECTS_AVATAR_DIR / args.project_id
        sb = load_storyboard(pdir / "storyboard.json")
        rep = run_quality_control(sb, rendered_mp4=Path(args.mp4) if args.mp4 else None, spent_usd=float(sb.get("spentUsd", 0.0)))
        write_qa_report(rep, pdir / "qa")
        print(json.dumps(rep, indent=2, ensure_ascii=False))
        sys.exit(0 if rep["automated_status"] == "PASS" else 1)

    if args.cmd == "studio":
        run_studio_server(port=args.port)


if __name__ == "__main__":
    main()
