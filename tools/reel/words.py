"""Word-level voiceover timings for Remotion, via the Whisper install in aphelia/.venv.

Usage (run with aphelia/.venv/bin/python):
  words.py voice.mp3 [--text script.txt] [--model small] [--fps 30] [--pause 0.18]

Writes next to the voice file:
  <name>.words.json    [{w, s, e, f}]  f = start frame, guess = true when the time is interpolated
  <name>.phrases.json  [{s, e, f, text}]  phrases split on pauses
  <name>.heard.json    raw Whisper result, reused on the next run (delete it to transcribe again)

With --text the on-screen spelling comes from the script and Whisper supplies only
the timing. It is not passed to Whisper as a prompt: a long prompt derails the
timestamps (first word landed 7 s late on a real voiceover). Script words Whisper heard differently (numbers, brand names) are spread
across the matching span by letter count and marked guess: check those by ear.
"""
import argparse
import difflib
import json
import re
import subprocess
from pathlib import Path


def norm(word):
    return re.sub(r"[^a-zа-яё0-9]", "", word.lower().replace("ё", "е"))


def transcribe(path, model_name):
    import whisper

    model = whisper.load_model(model_name)
    result = model.transcribe(str(path), word_timestamps=True, language="ru", fp16=False)
    return [
        {"w": w["word"].strip(), "s": float(w["start"]), "e": float(w["end"])}
        for seg in result["segments"]
        for w in seg.get("words", [])
        if w["word"].strip()
    ]


def snap_onsets(words, voice):
    """Whisper starts a phrase 5-10 frames early, so take phrase starts from the real end of each pause."""
    log = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", str(voice), "-af", "silencedetect=noise=-38dB:d=0.18", "-f", "null", "-"],
        capture_output=True, text=True,
    ).stderr
    onsets = [float(x) for x in re.findall(r"silence_end: ([0-9.]+)", log)]
    if "silence_start: 0" not in log:
        onsets.insert(0, 0.0)
    for onset in onsets:
        word = min(words, key=lambda w: abs(w["s"] - onset))
        if abs(word["s"] - onset) < 0.45 and onset < word["e"]:
            word["s"] = onset


def spread(words, start, end):
    """Place script words across [start, end] proportionally to their letter count."""
    lens = [max(1, len(norm(w))) for w in words]
    total = sum(lens)
    out, acc = [], 0
    for w, n in zip(words, lens):
        s = start + (end - start) * acc / total
        acc += n
        out.append({"w": w, "s": s, "e": start + (end - start) * acc / total, "guess": True})
    return out


def apply_script(heard, script):
    """Keep Whisper timing, take spelling from the script."""
    a = [norm(w["w"]) for w in heard]
    b = [norm(w) for w in script]
    out = []
    matcher = difflib.SequenceMatcher(a=a, b=b, autojunk=False)
    for op, i1, i2, j1, j2 in matcher.get_opcodes():
        if op == "equal":
            out += [{**heard[i], "w": script[j]} for i, j in zip(range(i1, i2), range(j1, j2))]
        elif j2 > j1:
            start = heard[i1]["s"] if i1 < len(heard) else heard[-1]["e"]
            end = heard[i2 - 1]["e"] if i2 > i1 else (heard[i2]["s"] if i2 < len(heard) else start + 0.25 * (j2 - j1))
            out += spread(script[j1:j2], start, end)
    return out


def phrases(words, pause, fps):
    out, cur = [], []
    for w in words:
        if cur and w["s"] - cur[-1]["e"] >= pause:
            out.append(cur)
            cur = []
        cur.append(w)
    if cur:
        out.append(cur)
    return [
        {"s": round(p[0]["s"], 3), "e": round(p[-1]["e"], 3), "f": round(p[0]["s"] * fps), "text": " ".join(w["w"] for w in p)}
        for p in out
    ]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("voice", type=Path)
    ap.add_argument("--text", type=Path)
    ap.add_argument("--model", default="small")
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--pause", type=float, default=0.18)
    args = ap.parse_args()

    script = args.text.read_text(encoding="utf-8").split() if args.text else None
    cache = Path(f"{args.voice.with_suffix('')}.heard.json")
    if cache.exists() and cache.stat().st_mtime > args.voice.stat().st_mtime:
        heard = json.loads(cache.read_text(encoding="utf-8"))
    else:
        heard = transcribe(args.voice, args.model)
        cache.write_text(json.dumps(heard, ensure_ascii=False), encoding="utf-8")
    words = apply_script(heard, script) if script else heard
    snap_onsets(words, args.voice)
    timed = [
        {"w": w["w"], "s": round(w["s"], 3), "e": round(w["e"], 3), "f": round(w["s"] * args.fps), **({"guess": True} if w.get("guess") else {})}
        for w in words
    ]
    base = args.voice.with_suffix("")
    Path(f"{base}.words.json").write_text(json.dumps(timed, ensure_ascii=False, indent=1), encoding="utf-8")
    Path(f"{base}.phrases.json").write_text(json.dumps(phrases(words, args.pause, args.fps), ensure_ascii=False, indent=1), encoding="utf-8")
    print(" ".join(f"{w['w']}({w['f']}{'?' if w.get('guess') else ''})" for w in timed))
    guessed = sum(1 for w in timed if w.get("guess"))
    print(f"{len(timed)} words, {guessed} guessed -> {base}.words.json")
    if guessed > len(timed) * 0.3:
        raise SystemExit("Too many guessed words: Whisper and the script disagree, do not use these timings.")


if __name__ == "__main__":
    main()
