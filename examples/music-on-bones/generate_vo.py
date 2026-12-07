import json
import urllib.request

key = None
with open(".env", encoding="utf-8") as f:
    for line in f:
        if line.startswith("FISH_AUDIO_API_KEY="):
            key = line.strip().split("=", 1)[1].strip()

if not key:
    raise SystemExit("FISH_AUDIO_API_KEY missing")

# Calm, deep adult Russian documentary narrator (exact Savitskaya 1981 voice!)
VOICE_ID = os.environ.get("FISH_AUDIO_NARRATOR_VOICE_ID", "YOUR_NARRATOR_VOICE_ID")

with open("deliverables/music-on-bones/script_tts.txt", encoding="utf-8") as f:
    text = f.read().strip()

out_raw = "deliverables/music-on-bones/vo_raw.mp3"
payload = {
    "text": text,
    "format": "mp3",
    "reference_id": VOICE_ID,
    "temperature": 0.35,
    "top_p": 0.72,
    "prosody": {
        "speed": 1.00,
        "volume": 0,
        "normalize_loudness": True,
    },
    "chunk_length": 240,
    "normalize": True,
    "repetition_penalty": 1.15,
}
req = urllib.request.Request(
    "https://api.fish.audio/v1/tts",
    data=json.dumps(payload).encode("utf-8"),
    headers={
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
        "model": "s2.1-pro-free",
        "User-Agent": "Mozilla/5.0",
    },
)
print("Synthesizing Music on Bones documentary VO via Fish Audio...")
with urllib.request.urlopen(req, timeout=180) as resp:
    data = resp.read()
    with open(out_raw, "wb") as f:
        f.write(data)
print(f"Saved {out_raw} ({len(data)} bytes)")
