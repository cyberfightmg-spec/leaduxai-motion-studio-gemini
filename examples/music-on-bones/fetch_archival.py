import json
import os
import urllib.parse
import urllib.request
from PIL import Image, ImageDraw

OUT_DIR = "deliverables/music-on-bones/archival_raw"
os.makedirs(OUT_DIR, exist_ok=True)
UA = "LeadUXDocumentaryBot/1.0 (https://example.org; contact@example.org)"


def api_search(query, limit=6):
    params = urllib.parse.urlencode({
        "action": "query",
        "generator": "search",
        "gsrsearch": query,
        "gsrnamespace": "6",
        "gsrlimit": str(limit),
        "prop": "imageinfo",
        "iiprop": "url|size|mime",
        "iiurlwidth": "1200",
        "format": "json",
    })
    url = f"https://commons.wikimedia.org/w/api.php?{params}"
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as r:
        data = json.loads(r.read().decode("utf-8"))
    pages = list((data.get("query") or {}).get("pages", {}).values())
    out = []
    for p in pages:
        ii = (p.get("imageinfo") or [{}])[0]
        mime = ii.get("mime", "")
        if not mime.startswith("image/") or "svg" in mime or "tiff" in mime:
            continue
        thumb = ii.get("thumburl") or ii.get("url")
        if thumb:
            out.append({
                "title": p.get("title", ""),
                "url": thumb,
                "w": ii.get("thumbwidth") or ii.get("width") or 0,
                "h": ii.get("thumbheight") or ii.get("height") or 0,
            })
    return out


queries = {
    "bone_disc": "Roentgenizdat OR \"bone music\" OR \"x-ray record\" OR \"музыка на костях\"",
    "chest_xray": "normal chest x-ray radiograph PA",
    "skull_xray": "skull x-ray radiograph lateral",
    "ussr_1950s": "Moscow OR Leningrad 1955 OR 1956 OR 1957 street",
    "jazz_1950s": "jazz saxophone OR trumpet 1950s monochrome",
    "gramophone_ussr": "Soviet patefon OR gramophone OR turntable USSR",
}

manifest = {}
thumbs = []

for key, q in queries.items():
    print(f"Searching Wikimedia: {key} -> {q}")
    try:
        items = api_search(q, limit=5)
    except Exception as e:
        print("  Search failed:", e)
        continue
    saved = []
    for idx, it in enumerate(items[:3]):
        fn = f"{key}_{idx+1}.jpg"
        dst = os.path.join(OUT_DIR, fn)
        try:
            req = urllib.request.Request(it["url"], headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                raw = r.read()
            tmp = dst + ".tmp"
            with open(tmp, "wb") as f:
                f.write(raw)
            im = Image.open(tmp).convert("RGB")
            im.save(dst, quality=92)
            os.remove(tmp)
            saved.append({"file": fn, "title": it["title"], "size": im.size, "url": it["url"]})
            thumbs.append((fn, it["title"][:42], im))
            print(f"  Saved {fn} {im.size}: {it['title'][:60]}")
        except Exception as e:
            print(f"  Skip {it['title'][:40]}: {e}")
    manifest[key] = saved

with open("deliverables/music-on-bones/archival_manifest.json", "w", encoding="utf-8") as f:
    json.dump(manifest, f, ensure_ascii=False, indent=2)

# Build visual contact sheet so we audit every single Wikimedia candidate!
if thumbs:
    cols = 4
    rows = (len(thumbs) + cols - 1) // cols
    tw, th = 360, 290
    sheet = Image.new("RGB", (cols * tw, rows * th), (16, 18, 22))
    dr = ImageDraw.Draw(sheet)
    for i, (fn, title, im) in enumerate(thumbs):
        r, c = divmod(i, cols)
        im_copy = im.copy()
        im_copy.thumbnail((tw - 16, th - 44))
        x = c * tw + (tw - im_copy.width) // 2
        y = r * th + 8
        sheet.paste(im_copy, (x, y))
        dr.text((c * tw + 10, r * th + th - 30), f"{fn}: {title}", fill=(235, 225, 200))
    sheet.save("deliverables/music-on-bones/archival_sheet.jpg", quality=88)
    print(f"Saved archival_sheet.jpg ({len(thumbs)} candidates)")
