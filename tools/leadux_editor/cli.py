import argparse
import sys
import json
from pathlib import Path

from .importer import import_media
from .whisper_transcriber import transcribe_project
from .auto_cutter import cut_silence
from .disfluency_detector import detect_disfluencies, apply_disfluency_cuts
from .caption_generator import build_captions_for_project
from .stickers import add_semantic_sticker
from .timeline_manager import get_timeline_markdown, load_timeline
from .preview_generator import generate_preview
from .renderer import render_reels_video
from .config import AVAILABLE_STICKERS

def main():
    parser = argparse.ArgumentParser(
        prog="leadux-editor",
        description="LeadUX Local AI Video Editor - Vertical Reels Editing Pipeline"
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    # 1. import
    p_import = subparsers.add_parser("import", help="Import video into isolated project")
    p_import.add_argument("file", help="Path or filename in input/")
    p_import.add_argument("--id", dest="project_id", default=None, help="Custom project ID")

    # 2. transcribe
    p_trans = subparsers.add_parser("transcribe", help="Local Whisper Russian transcription with word timestamps")
    p_trans.add_argument("project_id", help="Project ID")
    p_trans.add_argument("--lang", default="ru", help="Language code (default: ru)")
    p_trans.add_argument("--model", default="base", help="Model size (base/tiny)")

    # 3. cut-silence
    p_cut = subparsers.add_parser("cut-silence", help="Auto-Editor silence removal with margins")
    p_cut.add_argument("project_id", help="Project ID")
    p_cut.add_argument("--threshold", type=float, default=0.04, help="Loudness threshold (default 0.04)")
    p_cut.add_argument("--margin", default="0.2s,0.2s", help="Pre/post margin (default '0.2s,0.2s')")

    # 4. detect-disfluencies
    p_disf = subparsers.add_parser("detect-disfluencies", help="Analyze transcript for repetitions and fillers")
    p_disf.add_argument("project_id", help="Project ID")

    # 5. apply-disfluencies
    p_app_disf = subparsers.add_parser("apply-disfluencies", help="Apply approved disfluency cuts")
    p_app_disf.add_argument("project_id", help="Project ID")
    p_app_disf.add_argument("--ids", required=True, help="Comma-separated candidate IDs (e.g. DISF_01,DISF_02)")

    # 6. captions
    p_caps = subparsers.add_parser("captions", help="Build dynamic captions and ASS subtitles")
    p_caps.add_argument("project_id", help="Project ID")

    # 7. add-sticker
    p_stk = subparsers.add_parser("add-sticker", help="Add semantic SVG sticker overlay")
    p_stk.add_argument("project_id", help="Project ID")
    p_stk.add_argument("--type", required=True, choices=list(AVAILABLE_STICKERS.keys()))
    p_stk.add_argument("--start", type=float, required=True, help="Start time in seconds")
    p_stk.add_argument("--end", type=float, required=True, help="End time in seconds")
    p_stk.add_argument("--x", type=int, default=620, help="X position (Safe Area)")
    p_stk.add_argument("--y", type=int, default=450, help="Y position (Safe Area)")
    p_stk.add_argument("--scale", type=float, default=0.9, help="Sticker scale")
    p_stk.add_argument("--reason", default="Semantic visual anchor", help="Editorial reason")

    # 8. timeline
    p_tl = subparsers.add_parser("timeline", help="Inspect project timeline plan and change history")
    p_tl.add_argument("project_id", help="Project ID")

    # 9. preview
    p_prev = subparsers.add_parser("preview", help="Render fast preview clip and contact sheet")
    p_prev.add_argument("project_id", help="Project ID")
    p_prev.add_argument("--duration", type=float, default=3.5, help="Preview duration in seconds")
    p_prev.add_argument("--no-subtitles", action="store_true", help="Omit burned-in subtitles")

    # 10. render
    p_rend = subparsers.add_parser("render", help="Render final 1080x1920 MP4 with audio and overlays")
    p_rend.add_argument("project_id", help="Project ID")
    p_rend.add_argument("--out", default=None, help="Output MP4 filename in output/")
    p_rend.add_argument("--max-mb", type=float, default=None, help="Strict target file size limit in MB (e.g. 20)")
    p_rend.add_argument("--no-subtitles", action="store_true", help="Omit burned-in subtitles")

    # 11. auto (complete pipeline)
    p_auto = subparsers.add_parser("auto", help="Run full pipeline: import -> silence cut -> whisper -> captions -> preview -> render")
    p_auto.add_argument("file", help="Input video file")
    p_auto.add_argument("--sticker", choices=list(AVAILABLE_STICKERS.keys()), default="step_1")
    p_auto.add_argument("--max-mb", type=float, default=None, help="Strict target file size limit in MB (e.g. 20)")
    p_auto.add_argument("--no-subtitles", action="store_true", help="Omit burned-in subtitles")

    args = parser.parse_args()

    try:
        if args.command == "import":
            res = import_media(args.file, args.project_id)
            print(f"Project created: {res['project_id']}")
            print(f"Original: {res['original_file']} -> {res['source_file']}")
            print(f"Resolution: {res['media_info']['width']}x{res['media_info']['height']}, {res['media_info']['duration']:.2f}s")

        elif args.command == "transcribe":
            res = transcribe_project(args.project_id, language=args.lang, model_size=args.model)
            print(f"Transcribed {res['total_words']} words across {len(res['segments'])} segments.")

        elif args.command == "cut-silence":
            res = cut_silence(args.project_id, threshold=args.threshold, margin=args.margin)
            print(f"Silence cut complete: {res['duration_before_sec']}s -> {res['duration_after_sec']}s (shortened by {res['silence_removed_sec']}s / {res['percent_shortened']}%)")

        elif args.command == "detect-disfluencies":
            res = detect_disfluencies(args.project_id)
            print(f"Found {res['candidates_count']} disfluency candidates. See disfluency_report.md for details.")
            for c in res["candidates"]:
                print(f"  [{c['id']}] {c['type']}: '{c['text']}' ({c['cut_start']:.2f}s - {c['cut_end']:.2f}s) - {c['reason']}")

        elif args.command == "apply-disfluencies":
            id_list = [i.strip() for i in args.ids.split(",") if i.strip()]
            res = apply_disfluency_cuts(args.project_id, id_list)
            print(f"Applied {res['cuts_applied']} cuts. New duration: {res.get('new_duration', 0):.2f}s")

        elif args.command == "captions":
            res = build_captions_for_project(args.project_id)
            print(f"Captions generated: {res['phrases_count']} phrases in ASS & JSON.")

        elif args.command == "add-sticker":
            res = add_semantic_sticker(
                args.project_id, args.type, args.start, args.end,
                x=args.x, y=args.y, scale=args.scale, reason=args.reason
            )
            print(f"Sticker {res['type']} added ({res['start_time']}s–{res['end_time']}s) at ({args.x},{args.y}).")

        elif args.command == "timeline":
            md = get_timeline_markdown(args.project_id)
            print(md)

        elif args.command == "preview":
            res = generate_preview(args.project_id, duration_sec=args.duration, include_subtitles=not args.no_subtitles)
            print(f"Preview video: {res['preview_video']}")
            print(f"Contact sheet: {res['contact_sheet']}")

        elif args.command == "render":
            res = render_reels_video(args.project_id, args.out, max_size_mb=args.max_mb, include_subtitles=not args.no_subtitles)
            print(f"Final render completed in {res['render_time_sec']}s!")
            print(f"Output: {res['output_file']}")
            print(f"Specs: {res['resolution']}, {res['duration_sec']:.2f}s, {res['size_bytes'] / (1024*1024):.2f} MB")

        elif args.command == "auto":
            print(f"=== [1/6] Importing {args.file} ===")
            meta = import_media(args.file)
            pid = meta["project_id"]

            print(f"=== [2/6] Cutting silence via Auto-Editor ===")
            cut_silence(pid)

            print(f"=== [3/6] Detecting disfluencies (for review) ===")
            detect_disfluencies(pid)

            if not args.no_subtitles:
                print(f"=== [4/6] Building dynamic captions ===")
                build_captions_for_project(pid)
            else:
                print(f"=== [4/6] Subtitles skipped (--no-subtitles) ===")

            print(f"=== [5/6] Adding semantic sticker '{args.sticker}' ===")
            # Add sticker in first 3 seconds
            add_semantic_sticker(pid, args.sticker, 0.5, 3.5, reason="Hook visual anchor")

            print(f"=== [6/6] Rendering preview & final Reel ===")
            generate_preview(pid, duration_sec=3.0, include_subtitles=not args.no_subtitles)
            final_res = render_reels_video(pid, max_size_mb=args.max_mb, include_subtitles=not args.no_subtitles)

            print(f"\nSUCCESS! Project '{pid}' edited.")
            print(f"Final Reel: {final_res['output_file']}")
            print(f"Duration: {final_res['duration_sec']:.2f}s | Specs: 1080x1920 H.264 / AAC -14 LUFS")

    except Exception as e:
        print(f"ERROR: {e}", file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    main()
