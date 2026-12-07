import json
import urllib.request

key = None
with open(".env", encoding="utf-8") as f:
    for line in f:
        if line.startswith("FISH_AUDIO_API_KEY="):
            key = line.strip().split("=", 1)[1].strip()

if not key:
    raise SystemExit("FISH_AUDIO_API_KEY missing")

# Signature LeadUX expert voice (Yuri Dud Fish Audio reference)
VOICE_ID = os.environ.get("FISH_AUDIO_VOICE_ID", "YOUR_FISH_AUDIO_VOICE_ID")

with open("deliverables/pinterest-business-2026/script_tts.txt", encoding="utf-8") as f:
    text = f.read().strip()

out_raw = "deliverables/pinterest-business-2026/vo_raw.mp3"
payload = {
    "text": text,
    "format": "mp3",
    "reference_id": VOICE_ID,
    "temperature": 0.35,
    "top_p": 0.72,
    "prosody": {
        "speed": 1.04,
        "volume": 0,
        "normalize_loudness": True,
    },
    "chunk_length": 220,
    "normalize": True,
    "repetition_penalty": 1.18,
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
print("Synthesizing Pinterest Business VO via Fish Audio (Dud voice)...")
with urllib.request.urlopen(req, timeout=180) as resp:
    data = resp.read()
    with open(out_raw, "wb") as f:
        f.write(data)
print(f"Saved {out_raw} ({len(data)} bytes)")
