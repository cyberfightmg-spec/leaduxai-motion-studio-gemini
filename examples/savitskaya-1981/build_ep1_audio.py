import math
import os
import subprocess
import wave
import numpy as np

SR = 44100
DUR = 114.0


def write_wav(path: str, stereo: np.ndarray):
    stereo = np.clip(stereo, -0.98, 0.98)
    pcm = (stereo * 32767.0).astype(np.int16)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())


def one_pole_lp(x: np.ndarray, cutoff_hz: float) -> np.ndarray:
    rc = 1.0 / (2.0 * math.pi * cutoff_hz)
    dt = 1.0 / SR
    a = dt / (rc + dt)
    # Vectorized chunked approximation? No, use scipy-free exact filter via ffmpeg or fast num loop?
    # Wait: for 114s * 44100 = 5M samples, pure Python loop takes ~12s! Let's use fast FFT low-pass (0.15s!)
    n = len(x)
    freqs = np.fft.rfftfreq(n, d=1.0 / SR)
    H = 1.0 / np.sqrt(1.0 + (freqs / cutoff_hz) ** 2)
    return np.fft.irfft(np.fft.rfft(x) * H, n=n).astype(np.float32)


def synth_investigative_score(dur: float, seed: int = 1981) -> np.ndarray:
    """Driving 112 BPM cinematic investigative pulse + haunting minor strings (zero sleepy ambient!)."""
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng(seed)

    bpm = 112.0
    beat_s = 60.0 / bpm
    step = beat_s / 2.0
    left = np.zeros(n, dtype=np.float32)
    right = np.zeros(n, dtype=np.float32)

    # Dark suspense progression: D minor -> Bb -> C -> A minor (haunting Soviet aviation thriller!)
    root_seq = [58.27, 58.27, 51.91, 55.0, 58.27, 58.27, 48.99, 55.0]
    k = 0
    while k * step < dur:
        t0 = k * step
        s0 = int(t0 * SR)
        ln = min(n - s0, int(0.45 * SR))
        if ln <= 0:
            break
        tb = np.arange(ln, dtype=np.float32) / SR
        bar = int(t0 / (beat_s * 4.0)) % len(root_seq)
        f0 = root_seq[bar]
        # Brief stillness-before-climax breath right before collision (48.0s..49.2s) & right after crash impact (84.2s..86.0s)!
        energy = 1.0
        if 47.6 <= t0 <= 49.0:
            energy = 0.25
        elif 84.0 <= t0 <= 86.2:
            energy = 0.28
        elif 49.2 <= t0 <= 66.0:
            energy = 1.25  # High-intensity collision & freefall!

        accent = 1.0 if (k % 2 == 0) else 0.56
        env = np.exp(-tb * (8.5 if k % 2 == 0 else 13.0)) * np.clip(tb / 0.008, 0, 1)
        sig = (np.sin(2 * math.pi * f0 * tb) + 0.34 * np.sin(2 * math.pi * f0 * 2 * tb)) * env * accent * 0.22 * energy
        if k % 4 == 0:
            kick = np.sin(2 * math.pi * (92 * np.exp(-tb * 28) + 38) * tb) * np.exp(-tb * 14) * 0.26 * energy
            sig += kick
        left[s0:s0 + ln] += sig
        right[s0:s0 + ln] += sig
        k += 1

    # Emotional minor cinema pad slowly swelling & breathing
    swell = 0.72 + 0.28 * np.sin(2 * math.pi * t / 18.0)
    pad_l = (
        0.095 * np.sin(2 * math.pi * 116.54 * t)
        + 0.075 * np.sin(2 * math.pi * 138.59 * t)
        + 0.055 * np.sin(2 * math.pi * 174.61 * t)
    ) * swell
    pad_r = (
        0.095 * np.sin(2 * math.pi * 116.78 * t)
        + 0.075 * np.sin(2 * math.pi * 138.85 * t)
        + 0.055 * np.sin(2 * math.pi * 174.35 * t)
    ) * swell
    left += pad_l
    right += pad_r

    # Subtle 35mm analog room floor
    room = one_pole_lp(rng.normal(0, 0.0032, n).astype(np.float32), 750.0)
    left += room
    right += room * 0.96
    return np.stack([left, right], axis=-1)


def add_sfx(buf: np.ndarray, frame: int, kind: str, amp: float = 0.35, seed: int = 1):
    s0 = int((frame / 30.0) * SR)
    if s0 < 0 or s0 >= len(buf):
        return
    rng = np.random.default_rng(seed + frame * 19)

    if kind == "projector_click":
        ln = int(0.85 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        sig = np.zeros(ln, dtype=np.float32)
        for c in range(7):
            p = int(c * 0.095 * SR)
            cl = min(ln - p, int(0.03 * SR))
            tc = np.arange(cl, dtype=np.float32) / SR
            sig[p:p + cl] += one_pole_lp(rng.normal(0, 1, cl).astype(np.float32) * np.exp(-tc * 110), 3200.0) * 0.75
        sig *= amp
    elif kind == "paper_whip":
        ln = int(0.38 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        env = np.sin(math.pi * t / 0.38) ** 1.4
        n_raw = rng.normal(0, 1, ln).astype(np.float32)
        sig = (one_pole_lp(n_raw, 2400.0) - one_pole_lp(n_raw, 420.0)) * env * amp * 0.85
    elif kind == "bass_hit":
        ln = int(0.80 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        sub = np.sin(2 * math.pi * (96 * np.exp(-t * 10) + 34) * t) * np.exp(-t * 4.6)
        slap = one_pole_lp(rng.normal(0, 1, ln).astype(np.float32), 1700.0) * np.exp(-t * 30) * 0.45
        sig = (sub * 0.95 + slap) * amp
    elif kind == "midair_crash":
        ln = int(1.65 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        sub = np.sin(2 * math.pi * (120 * np.exp(-t * 8) + 28) * t) * np.exp(-t * 2.6)
        metal = one_pole_lp(rng.normal(0, 1, ln).astype(np.float32), 3400.0) * np.exp(-t * 6.5) * 0.75
        ring = np.sin(2 * math.pi * 620 * t) * np.exp(-t * 4.2) * 0.18
        sig = (sub * 1.0 + metal + ring) * amp
    elif kind == "radar_ping":
        ln = int(1.1 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        sig = (np.sin(2 * math.pi * 1240 * t) + 0.22 * np.sin(2 * math.pi * 2480 * t)) * np.exp(-t * 4.0) * np.clip(t / 0.01, 0, 1) * amp * 0.44
    elif kind == "shutter_tick":
        ln = int(0.09 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        sig = one_pole_lp(rng.normal(0, 1, ln).astype(np.float32) * np.exp(-t * 95), 4200.0) * amp * 1.05
    elif kind == "stamp":
        ln = int(0.28 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        thud = np.sin(2 * math.pi * (118 * np.exp(-t * 16) + 40) * t) * np.exp(-t * 18)
        slap = one_pole_lp(rng.normal(0, 1, ln).astype(np.float32), 1600.0) * np.exp(-t * 30) * 0.5
        sig = (thud + slap) * amp
    elif kind == "wind_rush":
        ln = int(2.6 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        env = np.sin(math.pi * t / 2.6) ** 0.9
        n_raw = rng.normal(0, 1, ln).astype(np.float32)
        sig = (one_pole_lp(n_raw, 1100.0) - one_pole_lp(n_raw, 180.0)) * env * amp * 0.65
    elif kind == "radio_static":
        ln = int(0.55 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        env = np.clip(t / 0.02, 0, 1) * np.clip((0.55 - t) / 0.06, 0, 1)
        n_raw = rng.normal(0, 1, ln).astype(np.float32)
        band = one_pole_lp(n_raw, 3100.0) - one_pole_lp(n_raw, 900.0)
        beep = np.sin(2 * math.pi * 1020 * t) * np.exp(-t * 24) * 0.45
        sig = (band * 0.52 + beep) * env * amp
    else:
        return

    s1 = min(len(buf), s0 + len(sig))
    buf[s0:s1, 0] += sig[:s1 - s0]
    buf[s0:s1, 1] += sig[:s1 - s0]


if __name__ == "__main__":
    bed = synth_investigative_score(DUR, seed=1981)
    events = [
        (4, "projector_click", 0.34),
        (136, "bass_hit", 0.42),
        (244, "paper_whip", 0.34),
        (372, "shutter_tick", 0.34),
        (378, "shutter_tick", 0.34),
        (384, "shutter_tick", 0.34),
        (390, "shutter_tick", 0.34),
        (396, "shutter_tick", 0.34),
        (402, "shutter_tick", 0.34),
        (446, "bass_hit", 0.40),
        (482, "stamp", 0.42),
        (548, "bass_hit", 0.44),
        (834, "paper_whip", 0.36),
        (874, "stamp", 0.44),
        (1016, "bass_hit", 0.40),
        (1228, "paper_whip", 0.34),
        (1476, "midair_crash", 0.58),
        (1508, "radar_ping", 0.34),
        (1590, "radar_ping", 0.32),
        (1670, "bass_hit", 0.46),
        (1774, "wind_rush", 0.42),
        (1958, "projector_click", 0.32),
        (2178, "paper_whip", 0.34),
        (2404, "wind_rush", 0.44),
        (2506, "midair_crash", 0.56),
        (2596, "radio_static", 0.38),
        (2798, "radio_static", 0.36),
        (2810, "bass_hit", 0.46),
        (2888, "paper_whip", 0.30),
        (3044, "paper_whip", 0.36),
        (3118, "stamp", 0.44),
        (3208, "bass_hit", 0.46),
    ]
    for idx, (f, kind, amp) in enumerate(events):
        add_sfx(bed, f, kind, amp=amp, seed=1981 + idx * 17)

    tmp_bed = "deliverables/savitskaya-1981/ep1_bed_tmp.wav"
    write_wav(tmp_bed, bed)

    out_with_vo = "remotion/public/audio/savitskaya_ep1_with_vo.mp3"
    out_no_vo = "remotion/public/audio/savitskaya_ep1_no_vo.mp3"
    os.makedirs(os.path.dirname(out_with_vo), exist_ok=True)

    # No-VO clean stem (-16.8 LUFS)
    subprocess.run([
        "ffmpeg", "-v", "error", "-y", "-i", tmp_bed,
        "-t", "113.67", "-af", "afade=t=out:st=112.4:d=1.27,loudnorm=I=-16.8:TP=-1.5:LRA=11",
        "-ar", "48000", "-ac", "2", "-c:a", "libmp3lame", "-b:a", "192k", out_no_vo,
    ], check=True)

    # With-VO master (Broadcast Voice EQ + 2.4:1 comp + fast sidechain ducking -> -16.8 LUFS!)
    subprocess.run([
        "ffmpeg", "-v", "error", "-y",
        "-i", "deliverables/savitskaya-1981/ep1_vo.mp3",
        "-t", "113.67", "-i", tmp_bed,
        "-filter_complex",
        "[0:a]highpass=f=95,equalizer=f=280:t=q:w=1.2:g=-2.0,"
        "equalizer=f=3400:t=q:w=1.4:g=2.8,equalizer=f=9500:t=q:w=1.5:g=1.6,"
        "acompressor=threshold=-18dB:ratio=2.4:attack=12:release=110:makeup=1.5,"
        "apad=whole_dur=113.67,asplit=2[vo_mix][vo_sc];"
        "[1:a]volume=0.86,afade=t=out:st=112.4:d=1.27[bed_in];"
        "[bed_in][vo_sc]sidechaincompress=threshold=0.025:ratio=3.5:attack=16:release=110:makeup=1.0[bed_duck];"
        "[vo_mix][bed_duck]amix=inputs=2:duration=shortest:dropout_transition=0:normalize=0,"
        "loudnorm=I=-16.8:TP=-1.5:LRA=11[out]",
        "-map", "[out]", "-ar", "48000", "-ac", "2", "-c:a", "libmp3lame", "-b:a", "192k",
        out_with_vo,
    ], check=True)
    os.remove(tmp_bed)
    print("Built Savitskaya Ep 1 audio mixes (with_vo & no_vo, -16.8 LUFS)!")
