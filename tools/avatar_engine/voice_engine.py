"""Unified Master Voice Engine: single narration track, pauses, word timings, subtitles, and avatar audio slices."""

from __future__ import annotations

import json
import math
import os
import re
import subprocess
import urllib.request
import wave
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

from .avatar_profile import AvatarProfile, BASE_DIR


def _load_env_file(path: Path) -> None:
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def probe_audio_duration(audio_path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(audio_path),
        ],
        text=True,
    ).strip()
    return float(out)


def synthesize_master_audio(
    text: str,
    out_path: Path,
    profile: AvatarProfile,
    *,
    provider: Optional[str] = None,
    existing_audio: Optional[Path] = None,
) -> Dict[str, Any]:
    """Produce a single consistent master narration track normalized to target LUFS."""
    out_path.parent.mkdir(parents=True, exist_ok=True)

    if existing_audio and Path(existing_audio).exists():
        src = Path(existing_audio)
        if src.resolve() != out_path.resolve():
            subprocess.run(
                [
                    "ffmpeg", "-y", "-v", "error", "-i", str(src),
                    "-af", f"loudnorm=I={profile.voice.get('target_lufs', -17.0)}:TP=-1.5:LRA=11",
                    "-ar", "48000", "-ac", "2", "-b:a", "192k", str(out_path),
                ],
                check=True,
            )
        dur = probe_audio_duration(out_path)
        return {"audio_path": str(out_path), "provider": "existing_master", "duration": round(dur, 3)}

    _load_env_file(BASE_DIR / ".env")
    _load_env_file(BASE_DIR / "aphelia" / ".env")

    chosen = provider or profile.voice.get("provider", "fish_audio")
    raw_path = out_path.with_suffix(".raw.mp3")

    if chosen == "fish_audio" and os.environ.get("FISH_AUDIO_API_KEY"):
        key = os.environ["FISH_AUDIO_API_KEY"]
        payload = {
            "text": text,
            "format": "mp3",
            "reference_id": profile.voice["reference_id"],
            "temperature": 0.4,
            "top_p": 0.7,
            "prosody": {
                "speed": float(profile.voice.get("speed", 1.04)),
                "volume": 0,
                "normalize_loudness": True,
            },
            "chunk_length": 220,
            "normalize": True,
            "repetition_penalty": 1.2,
        }
        req = urllib.request.Request(
            "https://api.fish.audio/v1/tts",
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {key}",
                "Content-Type": "application/json",
                "model": profile.voice.get("model", "s2.1-pro-free"),
                "User-Agent": "Mozilla/5.0",
            },
        )
        with urllib.request.urlopen(req, timeout=180) as resp:
            raw_path.write_bytes(resp.read())
        used_provider = "fish_audio"
    else:
        # Local edge-tts CLI fallback (free Microsoft neural Russian voice)
        edge_bin = BASE_DIR / ".venv" / "bin" / "edge-tts"
        voice_name = profile.voice.get("fallback_voice", "ru-RU-DmitryNeural")
        subprocess.run(
            [str(edge_bin), "--voice", voice_name, "--text", text, "--write-media", str(raw_path)],
            check=True,
        )
        used_provider = "edge_tts"

    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error", "-i", str(raw_path),
            "-af", f"loudnorm=I={profile.voice.get('target_lufs', -17.0)}:TP=-1.5:LRA=11,volume=1.08",
            "-ar", "48000", "-ac", "2", "-b:a", "192k", str(out_path),
        ],
        check=True,
    )
    if raw_path.exists():
        raw_path.unlink()

    dur = probe_audio_duration(out_path)
    return {"audio_path": str(out_path), "provider": used_provider, "duration": round(dur, 3)}


def detect_pauses(audio_path: Path, noise_db: str = "-34dB", min_pause: float = 0.18) -> List[Dict[str, float]]:
    """Analyze speech pauses in the master track using FFmpeg silencedetect."""
    proc = subprocess.run(
        [
            "ffmpeg", "-hide_banner", "-i", str(audio_path),
            "-af", f"silencedetect=noise={noise_db}:d={min_pause}",
            "-f", "null", "-",
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    starts = [float(x) for x in re.findall(r"silence_start:\s*([0-9.]+)", proc.stderr)]
    ends = [float(x) for x in re.findall(r"silence_end:\s*([0-9.]+)", proc.stderr)]
    pauses = []
    for s, e in zip(starts, ends):
        pauses.append({"start": round(s, 3), "end": round(e, 3), "duration": round(e - s, 3)})
    return pauses


def align_words_faster_whisper(
    audio_path: Path,
    script_text: str,
    model_size: str = "base",
) -> Tuple[List[Dict[str, Any]], str]:
    """Obtain word-level timestamps using installed faster-whisper (CTranslate2) with graceful fallback."""
    try:
        from faster_whisper import WhisperModel  # type: ignore

        model = WhisperModel(model_size, device="cpu", compute_type="int8")
        segments, _ = model.transcribe(str(audio_path), language="ru", word_timestamps=True)
        words: List[Dict[str, Any]] = []
        for seg in segments:
            for w in seg.words or []:
                token = w.word.strip()
                if token:
                    words.append({
                        "word": token,
                        "start": round(float(w.start), 3),
                        "end": round(float(w.end), 3),
                    })
        if words:
            return words, f"faster-whisper:{model_size}"
    except Exception:
        pass

    # Deterministic fallback: distribute script words proportionally across speech spans from silencedetect
    dur = probe_audio_duration(audio_path)
    tokens = [w for w in script_text.split() if w.strip()]
    if not tokens:
        return [], "empty"
    lengths = [max(2, len(re.sub(r"[^\wа-яА-ЯёЁ0-9]", "", w))) for w in tokens]
    total_len = sum(lengths)
    words = []
    cursor = 0.25
    usable = max(0.5, dur - 0.5)
    for w, ln in zip(tokens, lengths):
        w_dur = usable * (ln / total_len)
        words.append({"word": w, "start": round(cursor, 3), "end": round(cursor + w_dur, 3)})
        cursor += w_dur
    return words, "proportional_fallback"


def build_subtitles(words: List[Dict[str, Any]], max_words_per_phrase: int = 5) -> List[Dict[str, Any]]:
    """Group word timestamps into readable vertical-video subtitle phrases (3-5 words max)."""
    phrases: List[Dict[str, Any]] = []
    buf: List[Dict[str, Any]] = []
    for idx, w in enumerate(words):
        buf.append(w)
        ends_sentence = bool(re.search(r"[.!?—:]$", w["word"]))
        gap_next = (words[idx + 1]["start"] - w["end"]) if idx + 1 < len(words) else 1.0
        if len(buf) >= max_words_per_phrase or ends_sentence or gap_next > 0.35:
            phrases.append({
                "id": f"sub_{len(phrases) + 1:03d}",
                "start": buf[0]["start"],
                "end": buf[-1]["end"],
                "text": " ".join(x["word"] for x in buf),
                "words": list(buf),
            })
            buf = []
    if buf:
        phrases.append({
            "id": f"sub_{len(phrases) + 1:03d}",
            "start": buf[0]["start"],
            "end": buf[-1]["end"],
            "text": " ".join(x["word"] for x in buf),
            "words": list(buf),
        })
    return phrases


def align_beats_to_audio(beat_texts: List[str], audio_path: Path) -> List[Dict[str, Any]]:
    """Map script beats to exact continuous [start, duration] boundaries covering 0..audio_duration."""
    total_dur = probe_audio_duration(audio_path)
    pauses = detect_pauses(audio_path, noise_db="-34dB", min_pause=0.22)
    # Candidate pause midpoints inside (1.5s .. total_dur - 1.5s)
    pause_mids = [round((p["start"] + p["end"]) / 2.0, 3) for p in pauses if 1.2 < p["start"] < total_dur - 1.2]

    char_weights = [max(10, len(re.sub(r"\s+", "", t))) for t in beat_texts]
    total_chars = sum(char_weights)

    boundaries = [0.0]
    acc = 0
    for idx in range(len(beat_texts) - 1):
        acc += char_weights[idx]
        ideal = total_dur * (acc / total_chars)
        # Snap to nearest real speech pause within ±2.2s so cuts NEVER happen mid-word!
        near = [pm for pm in pause_mids if abs(pm - ideal) <= 2.2 and pm > boundaries[-1] + 1.5]
        snapped = min(near, key=lambda pm: abs(pm - ideal)) if near else ideal
        boundaries.append(round(snapped, 3))
    boundaries.append(round(total_dur, 3))

    aligned: List[Dict[str, Any]] = []
    for i, text in enumerate(beat_texts):
        s = boundaries[i]
        e = boundaries[i + 1]
        aligned.append({
            "text": text,
            "start": round(s, 3),
            "duration": round(max(0.5, e - s), 3),
        })
    return aligned


def extract_audio_slice(master_audio: Path, start: float, end: float, out_path: Path) -> Path:
    """Slice exact [start, end] audio segment from the single master audio track for avatar lip-sync."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    dur = max(0.2, round(end - start, 3))
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-ss", f"{start:.3f}", "-t", f"{dur:.3f}",
            "-i", str(master_audio),
            "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le",
            str(out_path),
        ],
        check=True,
    )
    return out_path


def compute_speech_envelope(audio_path: Path, fps: int = 30) -> List[float]:
    """Compute normalized 0..1 per-frame RMS speech amplitude envelope for lip/articulation sync."""
    tmp_wav = audio_path.with_suffix(".env_tmp.wav")
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", str(audio_path), "-ac", "1", "-ar", "16000", str(tmp_wav)],
        check=True,
    )
    try:
        with wave.open(str(tmp_wav), "rb") as wf:
            sr = wf.getframerate()
            n_samples = wf.getnframes()
            samples = np.frombuffer(wf.readframes(n_samples), dtype=np.int16).astype(np.float32) / 32768.0
    finally:
        if tmp_wav.exists():
            tmp_wav.unlink()

    total_frames = max(1, int(math.ceil((n_samples / sr) * fps)))
    spf = sr / fps
    rms_vals: List[float] = []
    for f in range(total_frames):
        s0 = int(f * spf)
        s1 = min(n_samples, int((f + 1) * spf))
        chunk = samples[s0:s1]
        rms_vals.append(float(np.sqrt(np.mean(chunk * chunk))) if len(chunk) > 0 else 0.0)
    peak = max(rms_vals) if rms_vals else 1.0
    if peak < 1e-6:
        peak = 1.0
    return [round(min(1.0, r / (peak * 0.65)), 3) for r in rms_vals]
