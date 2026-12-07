import math
import os
import subprocess
import wave
import numpy as np

SR = 44100
DUR = 120.50  # 3615 frames @ 30fps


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


def synth_editorial_business_groove(dur: float, seed: int = 2026) -> np.ndarray:
    """Sleek driving 114 BPM modern editorial bass pulse + warm refined chords (Monocle/Vox business energy)."""
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng(seed)

    bpm = 114.0
    beat_s = 60.0 / bpm
    step = beat_s / 2.0  # eighth-note groove
    left = np.zeros(n, dtype=np.float32)
    right = np.zeros(n, dtype=np.float32)

    # Sophisticated modern editorial minor-9 progression: F minor -> Db maj7 -> Eb -> C minor
    root_seq = [43.65, 43.65, 34.65, 38.89, 43.65, 43.65, 32.70, 38.89]
    k = 0
    while k * step < dur:
        t0 = k * step
        s0 = int(t0 * SR)
        ln = min(n - s0, int(0.42 * SR))
        if ln <= 0:
            break
        tb = np.arange(ln, dtype=np.float32) / SR
        bar = int(t0 / (beat_s * 4.0)) % len(root_seq)
        f0 = root_seq[bar]

        # Dynamic energy shaping across narrative arcs (brief breath right before "5 ошибок" & before "Автоматизация")
        energy = 1.0
        if 32.4 <= t0 <= 33.4:
            energy = 0.28
        elif 94.6 <= t0 <= 95.6:
            energy = 0.30
        elif 95.6 <= t0 <= 112.0:
            energy = 1.18  # Confident automation momentum!
        elif 112.0 <= t0 <= 120.5:
            energy = 0.92  # Warm confident CTA closer

        accent = 1.0 if (k % 2 == 0) else 0.54
        env = np.exp(-tb * (9.5 if k % 2 == 0 else 15.0)) * np.clip(tb / 0.006, 0, 1)
        bass = (
            np.sin(2 * math.pi * f0 * tb)
            + 0.32 * np.sin(2 * math.pi * f0 * 2.0 * tb)
            + 0.10 * np.sin(2 * math.pi * f0 * 3.0 * tb)
        ) * env * accent * 0.21 * energy

        sig_l = bass.copy()
        sig_r = bass.copy()

        # Crisp tight sub-kick on beat 1 & 3 (editorial forward drive)
        if k % 4 == 0:
            kick = np.sin(2 * math.pi * (96 * np.exp(-tb * 32) + 42) * tb) * np.exp(-tb * 15) * 0.24 * energy
            sig_l += kick
            sig_r += kick

        # Subtle crisp brushed shaker/hat on off-beats (refined modern rhythm, never harsh)
        if k % 2 == 1:
            hl = min(ln, int(0.055 * SR))
            th = np.arange(hl, dtype=np.float32) / SR
            noise = rng.normal(0, 1, hl).astype(np.float32)
            hat = (one_pole_lp(noise, 7200.0) - one_pole_lp(noise, 3400.0)) * np.exp(-th * 62) * 0.045 * energy
            pan = 0.65 if (k % 4 == 1) else 0.35
            sig_l[:hl] += hat * (1.0 - pan * 0.3)
            sig_r[:hl] += hat * (0.7 + pan * 0.3)

        left[s0:s0 + ln] += sig_l
        right[s0:s0 + ln] += sig_r
        k += 1

    # Warm refined architectural Rhodes/synth pad (F3, Ab3, C4, Eb4) gently breathing
    swell = 0.68 + 0.32 * np.sin(2 * math.pi * t / 14.0)
    pad_l = (
        0.075 * np.sin(2 * math.pi * 174.61 * t)
        + 0.060 * np.sin(2 * math.pi * 207.65 * t)
        + 0.048 * np.sin(2 * math.pi * 261.63 * t)
        + 0.032 * np.sin(2 * math.pi * 311.13 * t)
    ) * swell
    pad_r = (
        0.075 * np.sin(2 * math.pi * 174.92 * t)
        + 0.060 * np.sin(2 * math.pi * 207.38 * t)
        + 0.048 * np.sin(2 * math.pi * 261.95 * t)
        + 0.032 * np.sin(2 * math.pi * 310.80 * t)
    ) * swell
    left += pad_l
    right += pad_r

    # Gentle warm studio room air floor
    room = one_pole_lp(rng.normal(0, 0.0024, n).astype(np.float32), 680.0)
    left += room
    right += room * 0.96
    return np.stack([left, right], axis=-1)


def add_sfx(buf: np.ndarray, frame: int, kind: str, amp: float = 0.35, seed: int = 1):
    s0 = int((frame / 30.0) * SR)
    if s0 < 0 or s0 >= len(buf):
        return
    rng = np.random.default_rng(seed + frame * 23)

    if kind == "paper_whip":
        ln = int(0.36 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        env = np.sin(math.pi * t / 0.36) ** 1.35
        n_raw = rng.normal(0, 1, ln).astype(np.float32)
        sig = (one_pole_lp(n_raw, 2600.0) - one_pole_lp(n_raw, 420.0)) * env * amp * 0.85
    elif kind == "whip_pan":
        ln = int(0.34 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        env = np.sin(math.pi * t / 0.34) ** 1.6
        n_raw = rng.normal(0, 1, ln).astype(np.float32)
        air = (one_pole_lp(n_raw, 1900.0) - one_pole_lp(n_raw, 220.0)) * env
        sub = np.sin(2 * math.pi * (82 * np.exp(-t * 9) + 36) * t) * env * 0.65
        sig = (air * 0.8 + sub) * amp
    elif kind == "bass_hit":
        ln = int(0.68 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        sub = np.sin(2 * math.pi * (98 * np.exp(-t * 11) + 38) * t) * np.exp(-t * 5.2)
        slap = one_pole_lp(rng.normal(0, 1, ln).astype(np.float32), 1600.0) * np.exp(-t * 32) * 0.42
        sig = (sub * 0.92 + slap) * amp
    elif kind == "stamp":
        ln = int(0.26 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        thud = np.sin(2 * math.pi * (122 * np.exp(-t * 18) + 44) * t) * np.exp(-t * 20)
        slap = one_pole_lp(rng.normal(0, 1, ln).astype(np.float32), 1800.0) * np.exp(-t * 34) * 0.52
        sig = (thud + slap) * amp
    elif kind == "shutter_tick":
        ln = int(0.08 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        sig = one_pole_lp(rng.normal(0, 1, ln).astype(np.float32) * np.exp(-t * 105), 4400.0) * amp * 0.95
    elif kind == "marker_swish":
        ln = int(0.22 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        env = np.sin(math.pi * t / 0.22) ** 1.1
        n_raw = rng.normal(0, 1, ln).astype(np.float32)
        sig = (one_pole_lp(n_raw, 3400.0) - one_pole_lp(n_raw, 1100.0)) * env * amp * 0.65
    elif kind == "mech_tick":
        ln = int(0.11 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        click = np.sin(2 * math.pi * 1680 * t) * np.exp(-t * 48) * 0.48
        body = one_pole_lp(rng.normal(0, 1, ln).astype(np.float32), 3200.0) * np.exp(-t * 75) * 0.65
        sig = (click + body) * amp
    else:
        return

    s1 = min(len(buf), s0 + len(sig))
    buf[s0:s1, 0] += sig[:s1 - s0]
    buf[s0:s1, 1] += sig[:s1 - s0]


if __name__ == "__main__":
    bed = synth_editorial_business_groove(DUR, seed=2026)

    # Frame-exact physical SFX tied to every visual action & transition!
    events = [
        (4, "bass_hit", 0.36),
        (280, "paper_whip", 0.36),
        (322, "marker_swish", 0.34),
        (450, "bass_hit", 0.36),
        (515, "stamp", 0.42),
        # 6-frame editorial magazine strobe (608..650)
        (608, "shutter_tick", 0.34),
        (615, "shutter_tick", 0.34),
        (622, "shutter_tick", 0.34),
        (629, "shutter_tick", 0.34),
        (636, "shutter_tick", 0.34),
        (643, "shutter_tick", 0.34),
        (650, "bass_hit", 0.38),
        (785, "paper_whip", 0.30),
        (868, "bass_hit", 0.36),
        # Whip-pan -> 5 Mistakes pivot
        (994, "whip_pan", 0.40),
        (1010, "bass_hit", 0.42),
        # Mistake 1
        (1132, "stamp", 0.42),
        (1260, "marker_swish", 0.34),
        (1280, "bass_hit", 0.38),
        # Mistake 2 (torn-paper wipe + 3 amber highlights + stamp)
        (1427, "paper_whip", 0.38),
        (1525, "marker_swish", 0.34),
        (1598, "marker_swish", 0.30),
        (1625, "marker_swish", 0.30),
        (1652, "marker_swish", 0.30),
        (1705, "stamp", 0.44),
        # Mistake 3 (laptop website)
        (1798, "bass_hit", 0.40),
        (1950, "marker_swish", 0.34),
        (2065, "bass_hit", 0.38),
        # Mistake 4 (whip-pan + 10 chaotic photo slaps + stamp)
        (2193, "whip_pan", 0.40),
        (2208, "stamp", 0.40),
        (2365, "shutter_tick", 0.30),
        (2370, "shutter_tick", 0.30),
        (2375, "shutter_tick", 0.30),
        (2380, "shutter_tick", 0.30),
        (2385, "shutter_tick", 0.30),
        (2390, "shutter_tick", 0.30),
        (2395, "shutter_tick", 0.30),
        (2400, "shutter_tick", 0.30),
        (2428, "stamp", 0.44),
        # Mistake 5 (compounding trajectory)
        (2493, "bass_hit", 0.40),
        (2585, "marker_swish", 0.34),
        (2610, "bass_hit", 0.38),
        # Automation Beat 10 (precision brass machine + mechanical checklist relays)
        (2865, "bass_hit", 0.44),
        (2975, "mech_tick", 0.36),
        (3075, "mech_tick", 0.36),
        (3135, "mech_tick", 0.36),
        (3215, "stamp", 0.42),
        # Finale Whip-Pan + Author CTA
        (3304, "whip_pan", 0.40),
        (3322, "bass_hit", 0.40),
        (3495, "mech_tick", 0.34),
    ]
    for idx, (f, kind, amp) in enumerate(events):
        add_sfx(bed, f, kind, amp=amp, seed=2026 + idx * 17)

    tmp_bed = "deliverables/pinterest-business-2026/bed_tmp.wav"
    write_wav(tmp_bed, bed)

    out_with_vo = "remotion/public/audio/pinterest_business_with_vo.mp3"
    out_no_vo = "remotion/public/audio/pinterest_business_no_vo.mp3"
    os.makedirs(os.path.dirname(out_with_vo), exist_ok=True)

    # Clean no_vo stem (-16.8 LUFS)
    subprocess.run([
        "ffmpeg", "-v", "error", "-y", "-i", tmp_bed,
        "-t", f"{DUR:.2f}",
        "-af", f"afade=t=out:st={DUR - 1.35:.2f}:d=1.35,loudnorm=I=-16.8:TP=-1.5:LRA=11",
        "-ar", "48000", "-ac", "2", "-c:a", "libmp3lame", "-b:a", "192k", out_no_vo,
    ], check=True)

    # Master with_vo (atempo=1.08 crisp pacing + OBSION Broadcast Voice EQ + 2.4:1 comp + fast sidechain ducking -> -16.8 LUFS!)
    subprocess.run([
        "ffmpeg", "-v", "error", "-y",
        "-i", "deliverables/pinterest-business-2026/vo_raw.mp3",
        "-t", f"{DUR:.2f}", "-i", tmp_bed,
        "-filter_complex",
        "[0:a]atrim=start=0:end=127.88,asetpts=PTS-STARTPTS,"
        "atempo=1.08,afade=t=out:st=118.18:d=0.18,"
        "highpass=f=95,equalizer=f=280:t=q:w=1.2:g=-2.0,"
        "equalizer=f=3400:t=q:w=1.4:g=2.8,equalizer=f=9500:t=q:w=1.5:g=1.6,"
        "acompressor=threshold=-18dB:ratio=2.4:attack=12:release=110:makeup=1.5,"
        f"apad=whole_dur={DUR:.2f},asplit=2[vo_mix][vo_sc];"
        f"[1:a]volume=0.84,afade=t=out:st={DUR - 1.35:.2f}:d=1.35[bed_in];"
        "[bed_in][vo_sc]sidechaincompress=threshold=0.025:ratio=3.6:attack=14:release=110:makeup=1.0[bed_duck];"
        "[vo_mix][bed_duck]amix=inputs=2:duration=shortest:dropout_transition=0:normalize=0,"
        "loudnorm=I=-16.8:TP=-1.5:LRA=11[out]",
        "-map", "[out]", "-ar", "48000", "-ac", "2", "-c:a", "libmp3lame", "-b:a", "192k",
        out_with_vo,
    ], check=True)
    os.remove(tmp_bed)
    print(f"Built Pinterest Business audio mixes (with_vo & no_vo, {DUR:.2f}s, -16.8 LUFS)!")
