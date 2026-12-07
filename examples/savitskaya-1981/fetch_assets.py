import json
import os
import subprocess
import time
import urllib.parse
import urllib.request

RAW = "deliverables/savitskaya-1981/photos_raw"
os.makedirs(RAW, exist_ok=True)
UA = "LeadUXDocumentaryBot/1.0 (https://github.com/leadux; educational historical video)"


def download(url: str, dst: str) -> bool:
    try:
        subprocess.run(
            ["curl", "-fsSL", "--max-time", "30", "--retry", "3", "--retry-delay", "1", "-A", UA, "-o", dst, url],
            check=True,
        )
        sz = os.path.getsize(dst)
        if sz < 4000:
            os.remove(dst)
            print(f"Too small ({sz}B), skipped {dst}")
            return False
        print(f"Downloaded {dst} ({sz} bytes)")
        return True
    except Exception as e:
        print(f"Failed {dst}: {e}")
        return False


def fetch_commons_file(filename: str, width: int = 1600) -> str | None:
    q = urllib.parse.urlencode({
        "action": "query",
        "titles": f"File:{filename}",
        "prop": "imageinfo",
        "iiprop": "url",
        "iiurlwidth": width,
        "format": "json",
    })
    url = f"https://commons.wikimedia.org/w/api.php?{q}"
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=25) as r:
        data = json.loads(r.read().decode("utf-8"))
    for p in data.get("query", {}).get("pages", {}).values():
        ii = p.get("imageinfo", [])
        if ii:
            return ii[0].get("thumburl") or ii[0].get("url")
    return None


def search_commons(query: str, limit: int = 6) -> list[tuple[str, str]]:
    q = urllib.parse.urlencode({
        "action": "query",
        "generator": "search",
        "gsrsearch": query,
        "gsrnamespace": 6,
        "gsrlimit": limit,
        "prop": "imageinfo",
        "iiprop": "url|size|mime",
        "iiurlwidth": 1600,
        "format": "json",
    })
    url = f"https://commons.wikimedia.org/w/api.php?{q}"
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=25) as r:
        data = json.loads(r.read().decode("utf-8"))
    results = []
    for p in data.get("query", {}).get("pages", {}).values():
        ii = p.get("imageinfo", [])
        if not ii:
            continue
        info = ii[0]
        if info.get("mime") not in ("image/jpeg", "image/png"):
            continue
        if info.get("width", 0) < 600:
            continue
        results.append((p.get("title", ""), info.get("thumburl") or info.get("url")))
    return results


def fetch_wiki_page_images(lang: str, title: str) -> list[str]:
    q = urllib.parse.urlencode({
        "action": "query",
        "titles": title,
        "prop": "pageimages|images",
        "pithumbsize": 1400,
        "imlimit": 20,
        "format": "json",
        "redirects": 1,
    })
    url = f"https://{lang}.wikipedia.org/w/api.php?{q}"
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=25) as r:
        data = json.loads(r.read().decode("utf-8"))
    out = []
    for p in data.get("query", {}).get("pages", {}).values():
        thumb = p.get("thumbnail", {}).get("source")
        if thumb:
            out.append(("LEAD", thumb))
        for im in p.get("images", []):
            t = im.get("title", "")
            if any(t.lower().endswith(ext) for ext in (".jpg", ".jpeg", ".png")):
                out.append((t, ""))
    return out


manifest = {}

# 1. Try downloading the exact verified user-linked historical photos of Larisa Savitskaya & An-24!
user_urls = {
    "larisa_young_1.jpg": "https://images.openai.com/static-rsc-4/6K7fewpRcjsWGeqoJt6CpKKTEDmlyMYA6uUedXqlHG86Z6XJosFdN6HBBX-q__UJdWt1sWvIqTc0Vq46gUYqhqnl5NlIbwUJ_hzIEMNdOUhjs-UsR_9O8j-m6FFj0Fi6E3VqxhvWeSHoSwEMovAaKpQEoSkPvf0yEHH7GxMfFWk?purpose=inline",
    "larisa_gazeta_2.jpg": "https://images.openai.com/static-rsc-4/f_xA0slg5jPajlNz9Nd4H2NvuLofEJa17Y9jiMiAHTP9fsAYs_dHlQWXpqy_mpe4Ll04tYU01yAte6yUSFKh7-zHVHLeBVr-T75dZs2eyTxA9rt_8gJrwy4F6DVw-eU40REHNwN8DY8k_TXIYPR228LSUTTYyawHB3hY-wzgbrA?purpose=inline",
    "larisa_son_3.jpg": "https://images.openai.com/static-rsc-4/atV5Gtg2eVXFIc5RH3TRH5T1yD7COfU3177c5Vrg_FzjvVjE1kMkAzWEl4VACSCAHXXEVOSwCTWQyTNlJ7wS57I3f9VzeC98yEOd1exw_-chOOc9AqfaJcp0o_5FCRMVnY2q2eSgCabYSdHJBeGW94Kv8yQgRdLdkN_0PkqRm3Y?purpose=inline",
    "an24_user_ref.jpg": "https://images.openai.com/static-rsc-4/e7CeaJEATXSU-Ue1x7qH7i1wuoUSVfHUuMI9n5hPtXHufpGI6FEZFHevNmBMdwGwUBoO2nuBBGdfXNnRtIYUXatEM-HREZU0PEZZy-d579MtlNdkjnHJm0sfLylVHT7N-eZOq0llnpxFgGVOl0gjFIVl6O3EnxFDLFdKh6b7HvI?purpose=inline",
}
for fname, u in user_urls.items():
    dst = os.path.join(RAW, fname)
    if download(u, dst):
        manifest[fname] = {"source": "user_provided_ref", "url": u}

# 2. Query Wikipedia/Wikimedia for authentic USSR Aeroflot An-24, Soviet Tu-16 bomber, 1961 25-ruble note, Amur birch taiga, Mi-8 rescue heli, Amur map
queries = {
    "an24_aeroflot.jpg": "Aeroflot Antonov An-24 USSR CCCP",
    "tu16_bomber.jpg": "Tupolev Tu-16 Badger Soviet Air Force",
    "ruble_25_1961.jpg": "USSR 25 rubles 1961 banknote obverse",
    "birch_taiga.jpg": "Birch forest mist Russia Amur taiga",
    "mi8_rescue.jpg": "Mil Mi-8 helicopter Aeroflot USSR",
    "amur_river_taiga.jpg": "Amur River taiga aerial Russia",
    "soviet_plane_cabin.jpg": "Antonov An-24 cabin interior seats",
}

for fname, q in queries.items():
    hits = search_commons(q, limit=5)
    print(f"\nQuery [{fname}] '{q}': {len(hits)} hits")
    for title, url in hits:
        print("  -", title)
    if hits:
        dst = os.path.join(RAW, fname)
        # Prefer photographic jpg over icons
        for title, url in hits:
            if any(bad in title.lower() for bad in ("flag", "coat", "logo", "diagram", "svg", "icon", "map")):
                continue
            if download(url, dst):
                manifest[fname] = {"source": "wikimedia_commons", "title": title, "url": url}
                break
        time.sleep(0.5)

# Also fetch lead image of Aeroflot Flight 811 & Antonov An-24 & Tupolev Tu-16 directly from EN/RU Wikipedia!
for lang, title, fname in [
    ("en", "Aeroflot Flight 811", "flight811_wiki.jpg"),
    ("en", "Tupolev Tu-16", "tu16_wiki.jpg"),
    ("en", "Antonov An-24", "an24_wiki.jpg"),
    ("ru", "Столкновение над Завитинском", "zavitinsk_wiki.jpg"),
]:
    ims = fetch_wiki_page_images(lang, title)
    print(f"\nWiki [{lang}:{title}]:", [x[0] for x in ims[:6]])
    for tag, u in ims:
        if tag == "LEAD" and u:
            dst = os.path.join(RAW, fname)
            if download(u, dst):
                manifest[fname] = {"source": f"{lang}.wikipedia.org:{title}", "url": u}
            break
    time.sleep(0.4)

with open("deliverables/savitskaya-1981/assets_manifest.json", "w", encoding="utf-8") as f:
    json.dump(manifest, f, indent=2, ensure_ascii=False)
print("\nSaved manifest with", len(manifest), "assets.")
