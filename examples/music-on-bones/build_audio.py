import math
import os
import subprocess
import wave
import numpy as np

SR = 44100
DUR = 115.50  # 3465 frames @ 30fps (clean 2.84s closing poetic Reading Hold)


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


def synth_noir_vinyl_jazz_bed(dur: float, seed: int = 1954) -> np.ndarray:
    """1950s Leningrad underground noir jazz-documentary bed: walking muted upright bass (108 BPM),
    brushed snare whisper, dark minor smoky Rhodes/horn pad, and authentic warm 78-RPM vinyl crackle."""
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng(seed)

    bpm = 108.0
    beat_s = 60.0 / bpm
    step = beat_s / 2.0
    left = np.zeros(n, dtype=np.float32)
    right = np.zeros(n, dtype=np.float32)

    # Smoky noir jazz minor walking bass line (C minor -> Ab7 -> G7 -> Cm -> Fm -> G7)
    walk_notes = [
        65.41, 77.78, 87.31, 98.00,  # Cm walk
        51.91, 61.74, 65.41, 73.42,  # Ab -> G approach
        49.00, 58.27, 61.74, 65.41,  # G7 -> Cm
        65.41, 73.42, 77.78, 87.31,  # Cm -> Fm
    ]
    k = 0
    while k * step < dur:
        t0 = k * step
        s0 = int(t0 * SR)
        ln = min(n - s0, int(0.55 * SR))
        if ln <= 0:
            break
        tb = np.arange(ln, dtype=np.float32) / SR

        # Narrative dynamics: eerie quiet right before Beat 5 hospital & Beat 12 final needle drop!
        energy = 1.0
        if 29.4 <= t0 <= 30.5:
            energy = 0.25
        elif 102.6 <= t0 <= 104.2:
            energy = 0.24
        elif 40.8 <= t0 <= 60.0:
            energy = 1.15  # Underground workshop & genre energy!
        elif 104.2 <= t0 <= 115.5:
            energy = 0.85  # Haunting poetic finale

        sig_l = np.zeros(ln, dtype=np.float32)
        sig_r = np.zeros(ln, dtype=np.float32)

        # Plucked woody upright jazz bass on every quarter beat (k % 2 == 0)
        if k % 2 == 0:
            note_idx = (k // 2) % len(walk_notes)
            f0 = walk_notes[note_idx]
            env = np.exp(-tb * 4.8) * np.clip(tb / 0.010, 0, 1)
            wood = (
                np.sin(2 * math.pi * f0 * tb)
                + 0.42 * np.sin(2 * math.pi * f0 * 2.0 * tb) * np.exp(-tb * 7.0)
                + 0.14 * np.sin(2 * math.pi * f0 * 3.0 * tb) * np.exp(-tb * 12.0)
            ) * env * 0.22 * energy
            sig_l += wood
            sig_r += wood

        # Soft tight kick pulse on downbeat 1 & 3 (documentary forward drive)
        if k % 4 == 0:
            kick = np.sin(2 * math.pi * (88 * np.exp(-tb * 26) + 38) * tb) * np.exp(-tb * 14) * 0.21 * energy
            sig_l += kick
            sig_r += kick

        # Subtle jazz wire-brush swing tap on off-beats
        if k % 2 == 1:
            bl = min(ln, int(0.08 * SR))
            tb2 = np.arange(bl, dtype=np.float32) / SR
            bn = rng.normal(0, 1, bl).astype(np.float32)
            brush = (one_pole_lp(bn, 5200.0) - one_pole_lp(bn, 1900.0)) * np.exp(-tb2 * 38) * 0.038 * energy
            sig_l[:bl] += brush * 0.85
            sig_r[:bl] += brush * 1.15

        left[s0:s0 + ln] += sig_l
        right[s0:s0 + ln] += sig_r
        k += 1

    # Smoky noir minor-9 muted jazz horn / vintage tape pad (C3, Eb3, G3, Bb3, D4)
    swell = 0.66 + 0.34 * np.sin(2 * math.pi * t / 16.0)
    pad_l = (
        0.072 * np.sin(2 * math.pi * 130.81 * t)
        + 0.058 * np.sin(2 * math.pi * 155.56 * t)
        + 0.044 * np.sin(2 * math.pi * 196.00 * t)
        + 0.028 * np.sin(2 * math.pi * 233.08 * t)
    ) * swell
    pad_r = (
        0.072 * np.sin(2 * math.pi * 131.05 * t)
        + 0.058 * np.sin(2 * math.pi * 155.32 * t)
        + 0.044 * np.sin(2 * math.pi * 196.28 * t)
        + 0.028 * np.sin(2 * math.pi * 232.82 * t)
    ) * swell
    left += pad_l
    right += pad_r

    # Authentic delicate 78-RPM X-ray vinyl surface hiss + occasional sparse crackle pops!
    hiss = (one_pole_lp(rng.normal(0, 0.0055, n).astype(np.float32), 4200.0)
            - one_pole_lp(rng.normal(0, 0.0040, n).astype(np.float32), 850.0))
    crackle = np.zeros(n, dtype=np.float32)
    num_pops = int(dur * 6.5)
    pop_idx = rng.integers(0, n - 40, size=num_pops)
    for idx in pop_idx:
        pop_amp = float(rng.uniform(0.015, 0.055))
        crackle[idx:idx + 12] += np.exp(-np.arange(12) * 0.45).astype(np.float32) * pop_amp * (1 if rng.random() > 0.5 else -1)
    left += hiss * 0.9 + crackle
    right += hiss * 0.9 + crackle * 0.85

    return np.stack([left, right], axis=-1)


def add_sfx(buf: np.ndarray, frame: int, kind: str, amp: float = 0.36, seed: int = 1):
    s0 = int((frame / 30.0) * SR)
    if s0 < 0 or s0 >= len(buf):
        return
    rng = np.random.default_rng(seed + frame * 29)

    if kind == "needle_drop":
        ln = int(0.45 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        thump = np.sin(2 * math.pi * (140 * np.exp(-t * 24) + 46) * t) * np.exp(-t * 20) * 0.72
        scratch = (one_pole_lp(rng.normal(0, 1, ln).astype(np.float32), 5400.0)
                   - one_pole_lp(rng.normal(0, 1, ln).astype(np.float32), 1400.0)) * np.exp(-t * 9.5) * 0.65
        sig = (thump + scratch) * amp
    elif kind == "paper_whip":
        ln = int(0.36 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        env = np.sin(math.pi * t / 0.36) ** 1.35
        n_raw = rng.normal(0, 1, ln).astype(np.float32)
        sig = (one_pole_lp(n_raw, 2500.0) - one_pole_lp(n_raw, 420.0)) * env * amp * 0.85
    elif kind == "whip_pan":
        ln = int(0.34 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        env = np.sin(math.pi * t / 0.34) ** 1.55
        n_raw = rng.normal(0, 1, ln).astype(np.float32)
        air = (one_pole_lp(n_raw, 1900.0) - one_pole_lp(n_raw, 220.0)) * env
        sub = np.sin(2 * math.pi * (80 * np.exp(-t * 9) + 36) * t) * env * 0.62
        sig = (air * 0.82 + sub) * amp
    elif kind == "bass_hit":
        ln = int(0.75 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        sub = np.sin(2 * math.pi * (95 * np.exp(-t * 10) + 35) * t) * np.exp(-t * 4.8)
        slap = one_pole_lp(rng.normal(0, 1, ln).astype(np.float32), 1600.0) * np.exp(-t * 30) * 0.42
        sig = (sub * 0.94 + slap) * amp
    elif kind == "stamp":
        ln = int(0.28 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        thud = np.sin(2 * math.pi * (120 * np.exp(-t * 18) + 42) * t) * np.exp(-t * 19)
        slap = one_pole_lp(rng.normal(0, 1, ln).astype(np.float32), 1700.0) * np.exp(-t * 32) * 0.52
        sig = (thud + slap) * amp
    elif kind == "scissors_snip":
        ln = int(0.18 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        ring = np.sin(2 * math.pi * 2850 * t) * np.exp(-t * 34) * 0.32
        scrape = (one_pole_lp(rng.normal(0, 1, ln).astype(np.float32), 6200.0)
                  - one_pole_lp(rng.normal(0, 1, ln).astype(np.float32), 2100.0)) * np.exp(-t * 22) * 0.85
        sig = (ring + scrape) * amp
    elif kind == "cig_sizzle":
        ln = int(0.55 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        env = np.clip(t / 0.03, 0, 1) * np.exp(-t * 4.2)
        n_raw = rng.normal(0, 1, ln).astype(np.float32)
        sig = (one_pole_lp(n_raw, 7200.0) - one_pole_lp(n_raw, 2800.0)) * env * amp * 0.72
    elif kind == "shutter_tick":
        ln = int(0.08 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        sig = one_pole_lp(rng.normal(0, 1, ln).astype(np.float32) * np.exp(-t * 100), 4400.0) * amp * 0.95
    elif kind == "lightbox_buzz":
        ln = int(0.45 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        click = one_pole_lp(rng.normal(0, 1, ln).astype(np.float32) * np.exp(-t * 95), 3500.0) * 0.75
        hum = (np.sin(2 * math.pi * 100 * t) + 0.4 * np.sin(2 * math.pi * 200 * t)) * np.exp(-t * 5.0) * 0.25
        sig = (click + hum) * amp
    else:
        return

    s1 = min(len(buf), s0 + len(sig))
    buf[s0:s1, 0] += sig[:s1 - s0]
    buf[s0:s1, 1] += sig[:s1 - s0]


if __name__ == "__main__":
    bed = synth_noir_vinyl_jazz_bed(DUR, seed=1954)

    events = [
        (3, "needle_drop", 0.46),
        (210, "bass_hit", 0.42),
        (414, "paper_whip", 0.36),
        (684, "whip_pan", 0.40),
        (750, "stamp", 0.46),
        (910, "lightbox_buzz", 0.40),
        (1225, "bass_hit", 0.38),
        (1246, "scissors_snip", 0.38),
        (1312, "cig_sizzle", 0.38),
        (1375, "bass_hit", 0.38),
        (1495, "needle_drop", 0.36),
        # 81-frame VO-synced underground genre strobe (1665..1746)
        (1665, "shutter_tick", 0.34),
        (1674, "shutter_tick", 0.34),
        (1683, "shutter_tick", 0.34),
        (1692, "shutter_tick", 0.34),
        (1701, "shutter_tick", 0.34),
        (1710, "shutter_tick", 0.34),
        (1719, "shutter_tick", 0.34),
        (1728, "shutter_tick", 0.34),
        (1737, "shutter_tick", 0.34),
        (1746, "bass_hit", 0.40),
        (1798, "paper_whip", 0.36),
        (2045, "stamp", 0.44),
        (2104, "whip_pan", 0.40),
        (2525, "bass_hit", 0.38),
        (2720, "bass_hit", 0.40),
        (3109, "whip_pan", 0.40),
        # Iconic poetic final needle drop right on "с иглы проигрывателя"!
        (3260, "needle_drop", 0.48),
        (3325, "bass_hit", 0.36),
    ]
    for idx, (f, kind, amp) in enumerate(events):
        add_sfx(bed, f, kind, amp=amp, seed=1954 + idx * 17)

    tmp_bed = "deliverables/music-on-bones/bed_tmp.wav"
    write_wav(tmp_bed, bed)

    out_with_vo = "remotion/public/audio/music_on_bones_with_vo.mp3"
    out_no_vo = "remotion/public/audio/music_on_bones_no_vo.mp3"
    os.makedirs(os.path.dirname(out_with_vo), exist_ok=True)

    # Clean no_vo stem (-16.8 LUFS)
    subprocess.run([
        "ffmpeg", "-v", "error", "-y", "-i", tmp_bed,
        "-t", f"{DUR:.2f}",
        "-af", f"afade=t=out:st={DUR - 1.50:.2f}:d=1.50,loudnorm=I=-16.8:TP=-1.5:LRA=11",
        "-ar", "48000", "-ac", "2", "-c:a", "libmp3lame", "-b:a", "192k", out_no_vo,
    ], check=True)

    # Master with_vo (untouched calm adult narrator + Broadcast Voice EQ + fast sidechain ducking -> -16.8 LUFS!)
    subprocess.run([
        "ffmpeg", "-v", "error", "-y",
        "-i", "deliverables/music-on-bones/vo_raw.mp3",
        "-t", f"{DUR:.2f}", "-i", tmp_bed,
        "-filter_complex",
        "[0:a]atrim=start=0:end=112.95,asetpts=PTS-STARTPTS,"
        "afade=t=out:st=112.70:d=0.25,"
        "highpass=f=95,equalizer=f=280:t=q:w=1.2:g=-2.0,"
        "equalizer=f=3400:t=q:w=1.4:g=2.8,equalizer=f=9500:t=q:w=1.5:g=1.6,"
        "acompressor=threshold=-18dB:ratio=2.4:attack=12:release=110:makeup=1.5,"
        f"apad=whole_dur={DUR:.2f},asplit=2[vo_mix][vo_sc];"
        f"[1:a]volume=0.86,afade=t=out:st={DUR - 1.50:.2f}:d=1.50[bed_in];"
        "[bed_in][vo_sc]sidechaincompress=threshold=0.025:ratio=3.6:attack=14:release=110:makeup=1.0[bed_duck];"
        "[vo_mix][bed_duck]amix=inputs=2:duration=shortest:dropout_transition=0:normalize=0,"
        "loudnorm=I=-16.8:TP=-1.5:LRA=11[out]",
        "-map", "[out]", "-ar", "48000", "-ac", "2", "-c:a", "libmp3lame", "-b:a", "192k",
        out_with_vo,
    ], check=True)
    os.remove(tmp_bed)
    print(f"Built Music on Bones audio mixes (with_vo & no_vo, {DUR:.2f}s, -16.8 LUFS)!")
