import math
import os
import subprocess
import wave
import numpy as np

SR = 44100
DUR = 117.5


def write_wav(path: str, stereo: np.ndarray):
    stereo = np.clip(stereo, -0.98, 0.98)
    pcm = (stereo * 32767.0).astype(np.int16)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())


def one_pole_lp(x: np.ndarray, cutoff_hz: float) -> np.ndarray:
    n = len(x)
    freqs = np.fft.rfftfreq(n, d=1.0 / SR)
    H = 1.0 / np.sqrt(1.0 + (freqs / cutoff_hz) ** 2)
    return np.fft.irfft(np.fft.rfft(x) * H, n=n).astype(np.float32)


def synth_ep2_score(dur: float, seed: int = 1982) -> np.ndarray:
    """Driving 112 BPM investigative pulse evolving into warm hopeful major-lift finale after 90s!"""
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng(seed)

    bpm = 112.0
    beat_s = 60.0 / bpm
    step = beat_s / 2.0
    left = np.zeros(n, dtype=np.float32)
    right = np.zeros(n, dtype=np.float32)

    root_dark = [58.27, 58.27, 51.91, 55.0]
    root_hope = [65.41, 73.42, 55.0, 58.27]  # Warmer resolved cadence for Larisa's recovery & finale!

    k = 0
    while k * step < dur:
        t0 = k * step
        s0 = int(t0 * SR)
        ln = min(n - s0, int(0.45 * SR))
        if ln <= 0:
            break
        tb = np.arange(ln, dtype=np.float32) / SR
        seq = root_hope if t0 >= 88.0 else root_dark
        bar = int(t0 / (beat_s * 4.0)) % len(seq)
        f0 = seq[bar]

        # Respectful quiet breath during "Её муж погиб" (30.8s..33.6s) & gentle pulse during recovery
        energy = 1.0
        if 30.6 <= t0 <= 33.8:
            energy = 0.22
        elif t0 >= 88.0:
            energy = 0.78

        accent = 1.0 if (k % 2 == 0) else 0.56
        env = np.exp(-tb * (8.5 if k % 2 == 0 else 13.0)) * np.clip(tb / 0.008, 0, 1)
        sig = (np.sin(2 * math.pi * f0 * tb) + 0.32 * np.sin(2 * math.pi * f0 * 2 * tb)) * env * accent * 0.22 * energy
        if k % 4 == 0:
            kick = np.sin(2 * math.pi * (92 * np.exp(-tb * 28) + 38) * tb) * np.exp(-tb * 14) * 0.25 * energy
            sig += kick
        left[s0:s0 + ln] += sig
        right[s0:s0 + ln] += sig
        k += 1

    # Emotional strings transitioning smoothly from dark minor into warm bittersweet major lift at 88s
    hope_blend = np.clip((t - 86.0) / 8.0, 0.0, 1.0)
    swell = 0.74 + 0.26 * np.sin(2 * math.pi * t / 19.0)
    dark_l = 0.095 * np.sin(2 * math.pi * 116.54 * t) + 0.075 * np.sin(2 * math.pi * 138.59 * t) + 0.055 * np.sin(2 * math.pi * 174.61 * t)
    dark_r = 0.095 * np.sin(2 * math.pi * 116.78 * t) + 0.075 * np.sin(2 * math.pi * 138.85 * t) + 0.055 * np.sin(2 * math.pi * 174.35 * t)
    warm_l = 0.105 * np.sin(2 * math.pi * 130.81 * t) + 0.080 * np.sin(2 * math.pi * 164.81 * t) + 0.060 * np.sin(2 * math.pi * 196.00 * t)
    warm_r = 0.105 * np.sin(2 * math.pi * 131.05 * t) + 0.080 * np.sin(2 * math.pi * 164.55 * t) + 0.060 * np.sin(2 * math.pi * 196.32 * t)
    left += (dark_l * (1.0 - hope_blend) + warm_l * hope_blend) * swell
    right += (dark_r * (1.0 - hope_blend) + warm_r * hope_blend) * swell

    room = one_pole_lp(rng.normal(0, 0.0032, n).astype(np.float32), 750.0)
    left += room
    right += room * 0.96
    return np.stack([left, right], axis=-1)


def add_sfx(buf: np.ndarray, frame: int, kind: str, amp: float = 0.35, seed: int = 1):
    s0 = int((frame / 30.0) * SR)
    if s0 < 0 or s0 >= len(buf):
        return
    rng = np.random.default_rng(seed + frame * 19)

    if kind == "paper_whip":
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
    elif kind == "stamp":
        ln = int(0.28 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        thud = np.sin(2 * math.pi * (118 * np.exp(-t * 16) + 40) * t) * np.exp(-t * 18)
        slap = one_pole_lp(rng.normal(0, 1, ln).astype(np.float32), 1600.0) * np.exp(-t * 30) * 0.5
        sig = (thud + slap) * amp
    elif kind == "shutter_tick":
        ln = int(0.09 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        sig = one_pole_lp(rng.normal(0, 1, ln).astype(np.float32) * np.exp(-t * 95), 4200.0) * amp * 1.05
    elif kind == "radar_ping":
        ln = int(1.1 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        sig = (np.sin(2 * math.pi * 1240 * t) + 0.22 * np.sin(2 * math.pi * 2480 * t)) * np.exp(-t * 4.0) * np.clip(t / 0.01, 0, 1) * amp * 0.44
    elif kind == "rain_gust":
        ln = int(4.2 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        env = np.sin(math.pi * t / 4.2) ** 0.7
        n_raw = rng.normal(0, 1, ln).astype(np.float32)
        sig = (one_pole_lp(n_raw, 4800.0) - one_pole_lp(n_raw, 1100.0)) * env * amp * 0.36
    elif kind == "heli_rotor":
        ln = int(3.0 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        env = np.sin(math.pi * t / 3.0) ** 0.85
        thump = (0.5 + 0.5 * np.sin(2 * math.pi * 14.5 * t)) ** 2.0
        n_raw = one_pole_lp(rng.normal(0, 1, ln).astype(np.float32), 420.0)
        sig = (n_raw * thump * 1.6 + np.sin(2 * math.pi * 56 * t) * thump * 0.25) * env * amp
    elif kind == "radio_static":
        ln = int(0.55 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        env = np.clip(t / 0.02, 0, 1) * np.clip((0.55 - t) / 0.06, 0, 1)
        n_raw = rng.normal(0, 1, ln).astype(np.float32)
        band = one_pole_lp(n_raw, 3100.0) - one_pole_lp(n_raw, 900.0)
        beep = np.sin(2 * math.pi * 1020 * t) * np.exp(-t * 24) * 0.45
        sig = (band * 0.52 + beep) * env * amp
    elif kind == "projector_click":
        ln = int(0.85 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        sig = np.zeros(ln, dtype=np.float32)
        for c in range(7):
            p = int(c * 0.095 * SR)
            cl = min(ln - p, int(0.03 * SR))
            tc = np.arange(cl, dtype=np.float32) / SR
            sig[p:p + cl] += one_pole_lp(rng.normal(0, 1, cl).astype(np.float32) * np.exp(-tc * 110), 3200.0) * 0.75
        sig *= amp
    else:
        return

    s1 = min(len(buf), s0 + len(sig))
    buf[s0:s1, 0] += sig[:s1 - s0]
    buf[s0:s1, 1] += sig[:s1 - s0]


if __name__ == "__main__":
    bed = synth_ep2_score(DUR, seed=1982)
    events = [
        (4, "bass_hit", 0.44),
        (155, "paper_whip", 0.36),
        (235, "stamp", 0.44),
        (296, "bass_hit", 0.38),
        (456, "shutter_tick", 0.34),
        (463, "shutter_tick", 0.34),
        (470, "shutter_tick", 0.34),
        (477, "shutter_tick", 0.34),
        (484, "shutter_tick", 0.34),
        (608, "bass_hit", 0.44),
        (805, "paper_whip", 0.30),
        (995, "paper_whip", 0.32),
        (1208, "rain_gust", 0.42),
        (1436, "heli_rotor", 0.40),
        (1582, "radio_static", 0.38),
        (1776, "bass_hit", 0.44),
        (1810, "radar_ping", 0.34),
        (1910, "radar_ping", 0.32),
        (2038, "paper_whip", 0.36),
        (2096, "stamp", 0.44),
        (2166, "bass_hit", 0.40),
        (2394, "paper_whip", 0.36),
        (2490, "stamp", 0.44),
        (2568, "bass_hit", 0.34),
        (2718, "bass_hit", 0.38),
        (2906, "projector_click", 0.32),
        (3092, "paper_whip", 0.30),
        (3336, "bass_hit", 0.42),
    ]
    for idx, (f, kind, amp) in enumerate(events):
        add_sfx(bed, f, kind, amp=amp, seed=2981 + idx * 17)

    tmp_bed = "deliverables/savitskaya-1981/ep2_bed_tmp.wav"
    write_wav(tmp_bed, bed)

    out_with_vo = "remotion/public/audio/savitskaya_ep2_with_vo.mp3"
    out_no_vo = "remotion/public/audio/savitskaya_ep2_no_vo.mp3"
    os.makedirs(os.path.dirname(out_with_vo), exist_ok=True)

    # No-VO clean stem (-16.8 LUFS)
    subprocess.run([
        "ffmpeg", "-v", "error", "-y", "-i", tmp_bed,
        "-t", "117.0", "-af", "afade=t=out:st=115.6:d=1.4,loudnorm=I=-16.8:TP=-1.5:LRA=11",
        "-ar", "48000", "-ac", "2", "-c:a", "libmp3lame", "-b:a", "192k", out_no_vo,
    ], check=True)

    # With-VO master (Broadcast Voice EQ + 2.4:1 comp + fast sidechain ducking -> -16.8 LUFS!)
    subprocess.run([
        "ffmpeg", "-v", "error", "-y",
        "-i", "deliverables/savitskaya-1981/ep2_vo.mp3",
        "-t", "117.0", "-i", tmp_bed,
        "-filter_complex",
        "[0:a]highpass=f=95,equalizer=f=280:t=q:w=1.2:g=-2.0,"
        "equalizer=f=3400:t=q:w=1.4:g=2.8,equalizer=f=9500:t=q:w=1.5:g=1.6,"
        "acompressor=threshold=-18dB:ratio=2.4:attack=12:release=110:makeup=1.5,"
        "apad=whole_dur=117.0,asplit=2[vo_mix][vo_sc];"
        "[1:a]volume=0.86,afade=t=out:st=115.6:d=1.4[bed_in];"
        "[bed_in][vo_sc]sidechaincompress=threshold=0.025:ratio=3.5:attack=16:release=110:makeup=1.0[bed_duck];"
        "[vo_mix][bed_duck]amix=inputs=2:duration=shortest:dropout_transition=0:normalize=0,"
        "loudnorm=I=-16.8:TP=-1.5:LRA=11[out]",
        "-map", "[out]", "-ar", "48000", "-ac", "2", "-c:a", "libmp3lame", "-b:a", "192k",
        out_with_vo,
    ], check=True)
    os.remove(tmp_bed)
    print("Built Savitskaya Ep 2 audio mixes (with_vo & no_vo, -16.8 LUFS)!")
