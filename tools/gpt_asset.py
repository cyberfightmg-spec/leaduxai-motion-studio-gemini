"""Turn an image generated in ChatGPT (web) into a Remotion-ready asset.

Modes:
  cutout   transparent background only (props, objects)
  sticker  transparent background + white die-cut outline (4-8 px by project rules)

Input may be a PNG with real alpha (kept as is) or an image on a plain white
background (removed by flood-filling white areas connected to the border, so
white details inside the object - shirts, highlights - stay intact).

Every run copies the raw source to assets_raw/gpt/ and appends a provenance
entry to public/assets/ASSET_LEDGER.json.

Example:
  .venv/bin/python tools/gpt_asset.py ~/Downloads/stamp.png --name stamp_red \
      --mode sticker --prompt "red rubber stamp, top view, white background"
"""

import argparse
import datetime
import hashlib
import json
import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy.ndimage import distance_transform_edt, label

PROJECT = Path(__file__).resolve().parent.parent
ASSETS = PROJECT / "remotion/public/assets"
OUT_DIR = ASSETS / "gpt"
RAW_DIR = PROJECT / "assets_raw/gpt"
LEDGER = ASSETS / "ASSET_LEDGER.json"


def remove_white_background(im: Image.Image, threshold: int, photo: bool = False) -> Image.Image:
    arr = np.array(im.convert("RGB"))
    is_white = np.all(arr > threshold, axis=2)
    if photo:
        # soft studio shadows are light neutral grey, so they count as background too
        spread = arr.max(axis=2).astype(int) - arr.min(axis=2).astype(int)
        is_white |= (arr.min(axis=2) > 165) & (spread < 14)
    labeled, _ = label(is_white)
    border_ids = set(np.concatenate([labeled[0], labeled[-1], labeled[:, 0], labeled[:, -1]]).tolist())
    border_ids.discard(0)
    background = np.isin(labeled, list(border_ids))
    if photo:
        # white holes inside the object (padlock shackle), then shadow crumbs left around it
        holes, count = label(np.all(arr > threshold, axis=2) & ~background)
        sizes = np.bincount(holes.ravel(), minlength=count + 1)
        big = np.flatnonzero(sizes >= arr.shape[0] * arr.shape[1] * 0.003)
        background |= np.isin(holes, big[big != 0])
        solid, count = label(~background)
        if count > 1:
            sizes = np.bincount(solid.ravel())
            sizes[0] = 0
            background |= solid != sizes.argmax()
    alpha = Image.fromarray(np.where(background, 0, 255).astype(np.uint8), mode="L")
    alpha = alpha.filter(ImageFilter.GaussianBlur(1.0))
    rgba = im.convert("RGBA")
    rgba.putalpha(alpha)
    return rgba


def has_real_alpha(im: Image.Image) -> bool:
    if im.mode not in ("RGBA", "LA"):
        return False
    alpha = np.array(im.getchannel("A"))
    return (alpha < 250).mean() > 0.02


def add_outline(im: Image.Image, width: int) -> Image.Image:
    pad = width + 6
    padded = Image.new("RGBA", (im.width + 2 * pad, im.height + 2 * pad), (0, 0, 0, 0))
    padded.paste(im, (pad, pad))
    solid = np.array(padded.getchannel("A")) > 40
    distance = distance_transform_edt(~solid)
    ring = np.clip(width + 1 - distance, 0, 1)
    outline = Image.new("RGBA", padded.size, (255, 255, 255, 0))
    outline.putalpha(Image.fromarray((ring * 255).astype(np.uint8), mode="L"))
    return Image.alpha_composite(outline, padded)


def fit(im: Image.Image, max_side: int) -> Image.Image:
    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)
    if max(im.size) > max_side:
        im.thumbnail((max_side, max_side), Image.LANCZOS)
    return im


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def append_ledger(entry: dict) -> None:
    ledger = json.loads(LEDGER.read_text(encoding="utf-8")) if LEDGER.exists() else []
    ledger = [e for e in ledger if e.get("file") != entry["file"]]
    ledger.append(entry)
    LEDGER.write_text(json.dumps(ledger, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("input", type=Path, help="image downloaded from Google Flow or ChatGPT web")
    p.add_argument("--name", required=True, help="output file name without extension (latin, snake_case)")
    p.add_argument("--mode", choices=["cutout", "sticker"], default="sticker")
    p.add_argument("--outline", type=int, default=8, help="white outline width in px for sticker mode")
    p.add_argument("--max-side", type=int, default=1200, help="longest side of the result")
    p.add_argument("--threshold", type=int, default=235, help="white background threshold 0-255")
    p.add_argument("--photo", action="store_true", help="photo on white: also remove soft shadows and enclosed white holes")
    p.add_argument("--prompt", default="", help="prompt used, for the ledger")
    p.add_argument("--source", default="chatgpt-web", help="where the image came from")
    p.add_argument("--author-likeness", action="store_true", help="image depicts the author")
    p.add_argument("--reference", type=Path, help="author photo used as reference (required with --author-likeness)")
    p.add_argument("--force", action="store_true", help="overwrite an existing asset with the same name")
    args = p.parse_args()

    if not args.input.exists():
        sys.exit(f"Input not found: {args.input}")
    if args.author_likeness and not (args.reference and args.reference.exists()):
        sys.exit("Author stickers need --reference with the real photo used in ChatGPT (project rule).")

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / f"{args.name}.png"
    if out_path.exists() and not args.force:
        sys.exit(f"{out_path.relative_to(PROJECT)} already exists; pass --force to replace it.")

    raw_copy = RAW_DIR / f"{args.name}{args.input.suffix.lower()}"
    shutil.copy2(args.input, raw_copy)

    im = Image.open(args.input)
    background = "alpha" if has_real_alpha(im) else "white-removed"
    im = im.convert("RGBA") if background == "alpha" else remove_white_background(im, args.threshold, args.photo)
    im = fit(im, args.max_side)
    if args.mode == "sticker":
        im = add_outline(im, args.outline)
    im.save(out_path, "PNG")

    entry = {
        "file": str(out_path.relative_to(ASSETS)),
        "static_file": f"assets/{out_path.relative_to(ASSETS)}",
        "mode": args.mode,
        "outline_px": args.outline if args.mode == "sticker" else 0,
        "size": list(im.size),
        "background": background,
        "source": args.source,
        "prompt": args.prompt,
        "author_likeness": args.author_likeness,
        "reference": str(args.reference) if args.reference else None,
        "raw": str(raw_copy.relative_to(PROJECT)),
        "raw_sha256": sha256(raw_copy),
        "sha256": sha256(out_path),
        "created_at": datetime.datetime.now().isoformat(timespec="seconds"),
    }
    append_ledger(entry)
    print(f"OK {entry['static_file']} {im.size[0]}x{im.size[1]} ({background}, {args.mode})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
