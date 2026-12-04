"""Synthesizes all royalty-free sound assets (deterministic, safe to run on every cloud build).
  public/sfx/soft-pop.mp3       warm muted tactile pop (140 Hz sine drop, 80 ms) — captions / bullets
  public/sfx/air-whoosh.mp3     smooth low-passed noise sweep (250 ms) — scene transitions
  public/sfx/deep-hit.mp3       cinematic 55 Hz sub pulse + soft chime (1.2 s) — final payoff line
  public/sfx/chime.mp3          soft bass-drop + glass chime — key realization line (if not the last scene)
  public/sfx/whoosh.mp3         same whoosh under the short name used by the artwork pipeline
  public/sfx/sub-drop.mp3       deep sub-bass drop (no chime) — final psychological reveal (artwork template)
  public/audio/default-ambient.mp3  dark slow pad, Dm9 -> Bbmaj7 — used when a video has no "audio"
  public/audio/cinematic-rise.mp3   rising tense pulse for the viral archetypes, 30 s: the build peaks at 20.0 s (lined up
                                     with the Day 100 payoff in Remotion), then the bed carries on at a steady level — no
                                     hard cut — and Remotion fades it out over the last 0.5 s of the video
  public/sfx/day100-drop.mp3     heavy cinematic bass drop + impact for the payoff line
  public/sfx/tap.mp3, scribble.mp3, tick.mp3   small work sounds (hammer/brick tap, marker scribble, clock tick)
Run: python scripts/generate-audio-assets.py   (numpy, scipy, ffmpeg or `npx remotion ffmpeg`)
"""
import os, shutil, subprocess
import numpy as np
from scipy import signal

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SR = 44100
rng = np.random.default_rng(42)  # deterministic output

def t_(d): return np.arange(int(d * SR)) / SR
def lp(x, f, o=2): b, a = signal.butter(o, f / (SR / 2), "low"); return signal.lfilter(b, a, x)
def hp(x, f, o=2): b, a = signal.butter(o, f / (SR / 2), "high"); return signal.lfilter(b, a, x)
def bp_(x, lo, hi): b, a = signal.butter(2, [lo / (SR / 2), hi / (SR / 2)], "band"); return signal.lfilter(b, a, x)
def reverb(x, sec=2.5, mix=0.3, bright=6000):
    ir = rng.standard_normal(int(sec * SR)) * np.exp(-np.arange(int(sec * SR)) / SR * (6.9 / sec))
    ir = lp(ir, bright); w = signal.fftconvolve(x, ir)[: len(x)]
    w /= np.abs(w).max() + 1e-9; return x * (1 - mix) + w * mix * (np.abs(x).max() + 1e-9)
def fade(x, a=0.002, r=0.02):
    x = x.copy(); na, nr = int(a * SR), int(r * SR)
    if na: x[:na] *= np.linspace(0, 1, na)
    if nr: x[-nr:] *= np.linspace(1, 0, nr)
    return x
def norm(x, peak=0.89): return x / (np.abs(x).max() + 1e-9) * peak

def ffmpeg_cmd():
    if shutil.which("ffmpeg"): return ["ffmpeg"]
    return ["npx", "remotion", "ffmpeg"]
def save(x, rel, stereo_ms=8):
    path = os.path.join(ROOT, rel); os.makedirs(os.path.dirname(path), exist_ok=True)
    st = np.stack([x, np.roll(x, int(stereo_ms / 1000 * SR))], 1) if stereo_ms else np.stack([x, x], 1)
    raw = (np.clip(st, -1, 1) * 32767).astype(np.int16).tobytes()
    subprocess.run(ffmpeg_cmd() + ["-loglevel", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "2", "-i", "-",
                                   "-c:a", "libmp3lame", "-b:a", "192k", path], input=raw, check=True, cwd=ROOT)
    print("wrote", rel)

def soft_pop():
    t = t_(0.08); f = 140 + 220 * np.exp(-t * 60)  # quick pitch drop to 140 Hz
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 45)
    click = lp(rng.standard_normal(len(t)), 2500) * np.exp(-t * 400) * 0.25
    x = lp(x + click, 3000)
    return norm(fade(np.concatenate([x, np.zeros(int(0.05 * SR))]), 0.001, 0.01), 0.8)

def air_whoosh():
    d = 0.25; n = rng.standard_normal(int(d * SR)); out = np.zeros_like(n); blk = 256
    for i in range(0, len(n), blk):  # rising then falling low-pass cutoff
        u = i / len(n); fc = 300 + 2600 * np.sin(np.pi * u) ** 1.5
        seg = n[max(0, i - 2048): i + blk]; out[i: i + blk] = lp(seg, fc)[-len(n[i: i + blk]):]
    env = np.sin(np.pi * np.linspace(0, 1, len(n))) ** 2
    x = hp(out * env, 120)
    return norm(fade(np.concatenate([x, np.zeros(int(0.1 * SR))]), 0.005, 0.03), 0.75)

def deep_hit():
    t = t_(1.2)
    sub = np.sin(2 * np.pi * np.cumsum(55 + 40 * np.exp(-t * 9)) / SR) * np.exp(-t * 2.6)
    harm = np.sin(2 * np.pi * 110 * t) * np.exp(-t * 4) * 0.25
    chime = sum(np.sin(2 * np.pi * 659.25 * r * t) * a * np.exp(-t * k) for r, a, k in [(1, 1, 2.2), (2.76, 0.35, 3.5), (4.1, 0.15, 5)])
    chime *= np.minimum(1, t / 0.006) * 0.22
    return norm(fade(reverb(sub + harm + chime, 1.6, 0.22), 0.002, 0.25))

def key_chime():
    t = t_(2.6)
    bass = np.sin(2 * np.pi * np.cumsum(45 + 45 * np.exp(-t * 6)) / SR) * np.exp(-t * 2.2) * 0.9
    bell = sum(np.sin(2 * np.pi * 880 * r * t) * a * np.exp(-t * k) for r, a, k in [(1, 1, 1.4), (2.76, 0.45, 2.2), (5.4, 0.2, 3.5), (1.5, 0.3, 1.8)])
    bell *= np.minimum(1, t / 0.004) * 0.35
    return norm(fade(reverb(bass + bell, 2.5, 0.3), 0.002, 0.4), 0.85)

def sub_drop():
    t = t_(1.8)
    sub = np.sin(2 * np.pi * np.cumsum(32 + 70 * np.exp(-t * 5)) / SR) * np.exp(-t * 1.9)
    body = np.tanh(2.2 * sub) * 0.8 + lp(rng.standard_normal(len(t)), 180) * np.exp(-t * 8) * 0.3
    return norm(fade(reverb(body, 1.2, 0.15, 900), 0.003, 0.3))

def cinematic_rise(dur=30.0, peak=20.0, sustain=0.7, settle=0.35):
    """Rising tense pulse for the viral archetypes. The build peaks at `peak` s — Remotion lines that moment up with the
    payoff frame — and then the same bed carries on, settling smoothly (`settle` s) to a steady `sustain` level: no hard
    cut, so it runs under the payoff and the COACHFLOW sting, and Remotion fades it out over the last 0.5 s of the video.
    `dur` covers any video up to 25 s (user, 2026-12-02). The shared random draws happen in the same order as the old
    hard-cut version, so every other asset this script writes stays byte-identical."""
    t = t_(dur); x = np.zeros_like(t); n = len(t); n_peak = int(peak * SR)
    hz = lambda m: 440 * 2 ** ((m - 69) / 12)
    bpm = 108; beat = 60 / bpm; u = np.minimum(t / peak, 1.0)                          # 0..1 build, then holds at the peak
    # sub drone + slowly rising low strings
    x += np.sin(2 * np.pi * hz(26) * t) * (0.25 + 0.35 * u)
    for m, a in [(50, .5), (53, .35), (57, .3)]:
        f = hz(m) * 2 ** (np.minimum(np.floor(u * 4), 3) / 12)                         # a semitone up every quarter, then holds
        for det in (-0.12, 0.0, 0.1):
            x += signal.sawtooth(2 * np.pi * f * (1 + det / 100) * t) * a * 0.05 * (0.3 + 0.7 * u)
    # staccato pulse on eighths, filter opening as it builds (fully open from the peak on)
    pulse = np.zeros(n); step = beat / 2; k = 0
    while k * step < dur:
        s0 = int(k * step * SR); L = int(0.11 * SR); seg = np.arange(min(L, n - s0)) / SR
        m = 38 if (k % 8) not in (3, 7) else 41
        pulse[s0:s0 + len(seg)] += signal.sawtooth(2 * np.pi * hz(m) * seg) * np.exp(-seg * 26) * (0.35 + 0.65 * min(k * step / peak, 1))
        k += 1
    blocks = []
    for i in range(0, n, 2205):
        fc = 300 + 3200 * min(i / n_peak, 1) ** 1.6
        blocks.append(lp(pulse[max(0, i - 2000): i + 2205], fc)[-len(pulse[i:i + 2205]):])
    x += np.concatenate(blocks) * 0.5
    # ticking clock that gets denser into the peak: quarters → eighths → sixteenths
    for i in range(int(peak / (beat / 4))):
        tt = i * beat / 4; dens = 4 if tt < peak * 0.4 else 2 if tt < peak * 0.75 else 1
        if i % dens: continue
        s0 = int(tt * SR); L = int(0.03 * SR); seg = np.arange(L) / SR
        x[s0:s0 + L] += hp(rng.standard_normal(L), 3500) * np.exp(-seg * 300) * (0.12 + 0.2 * tt / peak)
    # noise riser into the peak, then it falls away over 0.8 s instead of stopping dead
    r0, r1 = int((peak - 3.0) * SR), min(n, n_peak + int(0.8 * SR))
    x[r0:n_peak] += hp(rng.standard_normal(n_peak - r0), 1500) * np.linspace(0, 1, n_peak - r0) ** 2.2 * 0.22
    tail = np.random.default_rng(20261202).standard_normal(r1 - n_peak)                # own seed: shared draws unchanged
    x[n_peak:r1] += hp(tail, 1500) * np.linspace(1, 0, r1 - n_peak) ** 2 * 0.22
    x = reverb(x, 1.8, 0.2, 5000)
    # after the peak the bed eases down to a steady level that carries the payoff line and the COACHFLOW sting
    g = np.ones(n); ns = int(settle * SR)
    g[n_peak:n_peak + ns] = sustain + (1 - sustain) * 0.5 * (1 + np.cos(np.linspace(0, np.pi, ns)))
    g[n_peak + ns:] = sustain
    return norm(fade(x * g, 0, 0.5))                                                    # 0.5 s safety fade at the file's end

def day100_drop():
    t = t_(3.2)
    sub = np.sin(2 * np.pi * np.cumsum(28 + 90 * np.exp(-t * 7)) / SR) * np.exp(-t * 1.3)
    impact = lp(rng.standard_normal(len(t)), 1400) * np.exp(-t * 14) * 0.6
    boom = np.tanh(2.5 * sub) * 0.9 + impact
    return norm(fade(reverb(boom, 2.2, 0.25, 2500), 0.001, 0.5))

def tap():
    t = t_(0.12); x = np.sin(2 * np.pi * np.cumsum(220 + 400 * np.exp(-t * 80)) / SR) * np.exp(-t * 60)
    x += bp_(rng.standard_normal(len(t)), 1800, 5000) * np.exp(-t * 120) * 0.5
    return norm(fade(np.concatenate([x, np.zeros(int(0.05 * SR))]), 0.0005, 0.01), 0.8)

def scribble():
    t = t_(0.45); n = bp_(rng.standard_normal(len(t)), 2500, 7000)
    am = 0.4 + 0.6 * np.abs(np.sin(2 * np.pi * 9 * t)); x = n * am * np.sin(np.pi * t / 0.45) ** 0.7
    return norm(fade(x, 0.005, 0.03), 0.5)

def tick():
    t = t_(0.06); x = hp(rng.standard_normal(len(t)), 3000) * np.exp(-t * 260) + np.sin(2 * np.pi * 2600 * t) * np.exp(-t * 200) * 0.4
    return norm(fade(np.concatenate([x, np.zeros(int(0.04 * SR))]), 0.0005, 0.005), 0.7)

def default_ambient(dur=24.0):
    t = t_(dur)
    def hz(m): return 440 * 2 ** ((m - 69) / 12)
    chords = [[38, 45, 53, 57, 60, 64], [34, 41, 50, 53, 57, 62]]  # Dm9, Bbmaj7 (MIDI)
    seg = dur / 4; x = np.zeros_like(t)
    for k in range(4):
        notes = chords[k % 2]; s0 = int(k * seg * SR); s1 = min(len(t), int((k + 1) * seg * SR + 2.0 * SR))
        tt = t[: s1 - s0]; env = np.minimum(1, tt / 2.0) * np.minimum(1, np.maximum(0, (s1 - s0) / SR - tt) / 2.0)
        part = np.zeros_like(tt)
        for i, m in enumerate(notes):
            for det in (-0.1, 0.0, 0.09):
                part += np.sin(2 * np.pi * hz(m) * (1 + det / 100) * tt + i * 1.3) * (0.5 if m < 48 else 0.22)
        x[s0:s1] += part * env
    x = lp(x, 1400) * (0.75 + 0.25 * np.sin(2 * np.pi * 0.04 * t))
    x += lp(rng.standard_normal(len(t)), 700) * 0.03
    x = reverb(x, 4.0, 0.45, 4000)
    return norm(fade(x, 1.5, 2.0), 0.8)

# ── race studio (user, 2026-12-03): zero-voice race videos ─────────────────────────────────────────────────────────────
# New sounds use their own seeded generators, so every asset above stays byte-identical.
def rep_tick():
    g = np.random.default_rng(101); t = t_(0.07)
    click = hp(g.standard_normal(len(t)), 2500) * np.exp(-t * 320) * 0.7 + np.sin(2 * np.pi * 1800 * t) * np.exp(-t * 140) * 0.5
    return norm(fade(np.concatenate([click, np.zeros(int(0.03 * SR))]), 0.0004, 0.005), 0.75)

def crash_thud():
    g = np.random.default_rng(102); t = t_(1.0)
    body = np.sin(2 * np.pi * np.cumsum(70 + 80 * np.exp(-t * 18)) / SR) * np.exp(-t * 7)
    dirt = lp(g.standard_normal(len(t)), 900) * np.exp(-t * 9) * 0.8
    return norm(fade(np.tanh(1.8 * (body + dirt)), 0.001, 0.2), 0.9)

def clank():
    g = np.random.default_rng(103); t = t_(1.2); x = np.zeros_like(t)
    for f0, a, d in [(523, 0.6, 5), (1170, 0.4, 7), (1860, 0.3, 9), (2730, 0.2, 12), (3390, 0.15, 14)]:
        x += np.sin(2 * np.pi * f0 * t + g.uniform(0, 6)) * a * np.exp(-t * d)
    x += hp(g.standard_normal(len(t)), 2000) * np.exp(-t * 60) * 0.5
    return norm(fade(x, 0.0005, 0.25), 0.8)

def thunder():
    g = np.random.default_rng(104); t = t_(3.2)
    rum = lp(g.standard_normal(len(t)), 220) * (np.minimum(1, t / 0.08)) * np.exp(-t * 1.1)
    crack = hp(g.standard_normal(len(t)), 1200) * np.exp(-t * 18) * 0.5
    return norm(fade(rum * 3 + crack, 0.002, 0.6), 0.85)

NOTE = lambda m: 440 * 2 ** ((m - 69) / 12)
PROGRESSIONS = [[(0, "m"), (8, "M"), (3, "M"), (10, "M")], [(0, "m"), (10, "M"), (8, "M"), (10, "M")],
                [(0, "m"), (8, "M"), (10, "M"), (0, "m")], [(8, "M"), (10, "M"), (0, "m"), (0, "m")]]

JUMP_GAP = 0.3  # seconds of silence before each time jump (user, 2026-12-04)
LOOP_RISE = 1.0  # seconds: the track rises into its last frame, so the loop cut lands on the 0.00 s hit

def synthwave(seconds, seed, bpm=None, root=None, events=(), jumps=()):
    """Driving minor-key synthwave for one race video (122–131 BPM): four-on-the-floor kick, claps on 2 & 4, offbeat hats
    (16ths from the second event or the last third, energy lifting one step per event), side-chained 8th-note bass, detuned pads, a 16th-note arpeggio, a riser into every event (eliminations,
    time jumps, the finish). Exactly `seconds` long.
    Creative Director (user, 2026-12-04): a full synth hit at 0.00 s (kick + chord stab + noise burst, no fade-in); the music
    drops out for JUMP_GAP s before every time jump (`jumps`) and slams back in on it with a sub-bass drop and a higher-energy
    layer (an octave saw stab on every 8th + open hats) that grows with each jump; the last LOOP_RISE s rise into the loop point
    and only a 15 ms de-click ends the file, so the cut back to frame 0 lands on the opening hit."""
    g = np.random.default_rng(seed)
    bpm = bpm or int(g.integers(122, 132)); root = root or int(g.choice([45, 48, 50, 52]))  # higher-energy drive (user, 2026-12-03)
    evs = sorted(e for e in events if 0 < e < seconds)
    stage = lambda at: sum(1 for e in evs if e <= at)  # every fail / time jump lifts the energy one step
    prog = PROGRESSIONS[int(g.integers(len(PROGRESSIONS)))]
    n = int(round(seconds * SR)); beat = 60 / bpm; bar = 4 * beat; x = np.zeros(n + SR)
    def add(sig, at):
        i = int(at * SR)
        if 0 <= i < len(x): x[i:i + len(sig)] += sig[: len(x) - i]
    t = t_(0.42); kick = np.sin(2 * np.pi * np.cumsum(46 + 70 * np.exp(-t * 32)) / SR) * np.exp(-t * 7.5); kick[:60] += np.linspace(0.6, 0, 60)
    tc = t_(0.25); clap = bp_(g.standard_normal(len(tc)), 900, 4200) * np.exp(-tc * 16) * 0.9 + np.sin(2 * np.pi * 210 * tc) * np.exp(-tc * 30) * 0.3
    th = t_(0.05); hat = hp(g.standard_normal(len(th)), 7000) * np.exp(-th * 120)
    duck = np.ones(n + SR)
    nb = int(seconds / beat) + 2
    for b in range(nb):
        at = b * beat
        add(kick * 0.95, at)
        i = int(at * SR); L = int(0.22 * SR)
        if i < len(duck): duck[i:i + L] = np.minimum(duck[i:i + L], np.linspace(0.3, 1, L)[: len(duck[i:i + L])])
        if b % 4 in (1, 3): add(clap * 0.55, at)
        st = stage(at)
        add(hat * min(0.42, 0.3 + 0.04 * st), at + beat / 2)
        if st >= 2 or at > seconds * 0.66: add(hat * 0.13, at + beat / 4); add(hat * 0.13, at + 3 * beat / 4)
        if st >= 3 and b % 2: add(clap * 0.18, at + 3 * beat / 4)  # a ghost clap pushes the last stretch
    bass = np.zeros(n + SR); pad = np.zeros(n + SR); arp = np.zeros(n + SR)
    def saw(freq, dur, det=0.0):
        tt = t_(dur); return signal.sawtooth(2 * np.pi * freq * (1 + det) * tt)
    for k in range(int(seconds / bar) + 2):
        off, kind = prog[k % len(prog)]
        r0 = root + off; triad = [0, 3, 7] if kind == "m" else [0, 4, 7]
        b0 = k * bar
        for e in range(8):  # 8th-note bass pulses on the root
            tt = t_(beat / 2 * 0.9); env = np.exp(-tt * 6)
            sig = lp(saw(NOTE(r0 - 12), beat / 2 * 0.9) * env, 420 + 280 * (e % 2), 2) * 0.55
            i = int((b0 + e * beat / 2) * SR); bass[i:i + len(sig)] += sig[: len(bass) - i] if i < len(bass) else 0
        chord = sum(saw(NOTE(r0 + 12 + iv), bar, d) for iv in triad for d in (-0.004, 0.004)) / 6
        env = np.minimum(1, t_(bar) / 0.25) * np.minimum(1, (bar - t_(bar)) / 0.1 + 0.001)
        sig = lp(chord * env, 1500, 2) * 0.32; i = int(b0 * SR)
        if i < len(pad): pad[i:i + len(sig)] += sig[: len(pad) - i]
        if b0 >= 2 * bar or seconds < 4 * bar:  # the arpeggio drives in after two bars
            notes = [r0 + 24 + iv for iv in triad] + [r0 + 36]
            for s16 in range(16):
                tt = t_(beat / 4 * 1.6); m = notes[(s16 + k) % len(notes)] if s16 % 4 != 3 else notes[(s16 * 3) % len(notes)]
                sig = lp(np.sign(np.sin(2 * np.pi * NOTE(m) * tt)) * np.exp(-tt * 14), 2600, 2) * 0.16
                i = int((b0 + s16 * beat / 4) * SR)
                if i < len(arp): arp[i:i + len(sig)] += sig[: len(arp) - i]
    lift = np.ones(n + SR)
    for e in evs:  # +10 % bass / arp drive after each event (eased in over 0.15 s), up to +40 %
        i = int(e * SR); L = int(0.15 * SR)
        if i < len(lift): ramp = np.concatenate([np.linspace(0, 0.1, L), np.full(max(0, len(lift) - i - L), 0.1)])[: len(lift) - i]; lift[i:] += ramp
    lift = np.minimum(lift, 1.4)
    x += bass * duck * lift + pad * (0.55 + 0.45 * duck) + arp * (0.7 + 0.3 * duck) * lift
    for ev in events:  # a riser into every elimination / time jump / finish
        L = int(min(1.2, ev) * SR); i0 = int(ev * SR) - L
        if L > 0 and i0 >= 0:
            tt = np.arange(L) / SR; ramp = (tt / (L / SR)) ** 2
            x[i0:i0 + L] += (hp(g.standard_normal(L), 3000) * 0.35 + np.sin(2 * np.pi * np.cumsum(300 + 1500 * ramp) / SR) * 0.08) * ramp
    # the opening hit (0.00 s): a chord stab over the first kick + a bright noise burst
    stab_t = t_(0.6); r0 = root + prog[0][0]; triad0 = [0, 3, 7] if prog[0][1] == "m" else [0, 4, 7]
    stab = sum(saw(NOTE(r0 + 12 + iv), 0.6, d) for iv in triad0 for d in (-0.006, 0.006)) / 6 * np.exp(-stab_t * 4.5)
    burst = hp(g.standard_normal(len(stab_t)), 2500) * np.exp(-stab_t * 9) * 0.35
    add(lp(stab, 3200, 2) * 0.9 + burst, 0.0)
    # the energy layer: from the first time jump on, an octave saw stab on every 8th + open hats, louder after each jump
    jumps = sorted(j for j in jumps if JUMP_GAP < j < seconds)
    if jumps:
        energy = np.zeros(n + SR)
        for b in range(nb * 2):
            at = b * beat / 2
            k = sum(1 for j in jumps if j <= at)
            if not k:
                continue
            bar_i = int(at / bar); off, kind = prog[bar_i % len(prog)]; rr = root + off
            tt = t_(beat / 2 * 0.8); sig = lp(saw(NOTE(rr + 24), beat / 2 * 0.8, 0.003) * np.exp(-tt * 9), 3800, 2) * (0.09 + 0.05 * min(k, 3))
            oh = hp(g.standard_normal(int(0.12 * SR)), 6000) * np.exp(-t_(0.12) * 22) * 0.14 * min(k, 3) if b % 2 else 0
            i = int(at * SR)
            if i < len(energy):
                energy[i:i + len(sig)] += sig[: len(energy) - i]
                if b % 2: energy[i:i + len(oh)] += oh[: len(energy) - i]
        x += energy
    # the riser into the loop point
    L = int(min(LOOP_RISE, seconds / 4) * SR); i0 = n - L
    tt = np.arange(L) / SR; ramp = (tt / (L / SR)) ** 2
    x[i0:n] += (hp(g.standard_normal(L), 2500) * 0.3 + np.sin(2 * np.pi * np.cumsum(260 + 1300 * ramp) / SR) * 0.07) * ramp
    x = x[:n]
    # the time-jump drops: silence for JUMP_GAP s (12 ms edges), then the slam — a sub drop + a hit on the jump itself
    gate = np.ones(n)
    for j in jumps:
        a, b = int((j - JUMP_GAP) * SR), int(j * SR); e = int(0.012 * SR)
        gate[a:b] = 0; gate[a:a + e] = np.linspace(1, 0, e)[: len(gate[a:a + e])]
        e2 = int(0.003 * SR); gate[b:b + e2] = np.minimum(gate[b:b + e2], np.linspace(0, 1, e2)[: len(gate[b:b + e2])])  # slam back in
    x *= gate
    for j in jumps:
        tt = t_(0.9); boom = np.sin(2 * np.pi * np.cumsum(38 + 90 * np.exp(-tt * 9)) / SR) * np.exp(-tt * 3.2) * 1.1
        crash = hp(g.standard_normal(len(tt)), 3000) * np.exp(-tt * 6) * 0.3
        i = int(j * SR)
        if i < n: x[i:i + len(tt)] += (boom + crash)[: n - i]
    x = np.tanh(1.25 * x) / np.tanh(1.25)
    return norm(fade(x, 0.0, 0.015), 0.89)

def race_jumps(race):
    return sorted(e["at"] for e in race.get("events", []))

def race_events(race):
    ev = [r["out"] for r in race.get("racers", []) if r.get("out") is not None] + [e["at"] for e in race.get("events", [])]
    ev += [race["finish"]] + ([race["false_peak"]] if race.get("false_peak") is not None else [])
    return sorted(ev)

def race_music(path_json="scripts.json"):
    """Music for each race video in scripts.json. A video that rotates onto a cached ElevenLabs track (public/audio/
    race-track-N.mp3, made on demand by scripts/generate-elevenlabs-music.py) needs nothing — no API call here, ever. If
    that file is missing, or the video has no track, one synthwave track is synthesized: public/audio/race/<id>.mp3,
    exactly race.seconds long, and the video is pointed at it (scripts.json is rewritten)."""
    import json, zlib
    with open(os.path.join(ROOT, path_json), encoding="utf-8") as fh:
        doc = json.load(fh)
    changed = False
    for v in doc["videos"]:
        race = v.get("race")
        if v.get("template") != "race" or not race:
            continue
        m = race.get("music", {})
        track = m.get("track")
        if track and os.path.exists(os.path.join(ROOT, "public", "audio", track)):
            print(f"{v['id']}: cached ElevenLabs track {track} (0 credits)")
            continue
        if track:
            print(f"⚠ {v['id']}: {track} is missing — procedural synth fallback")
            m.pop("track"); v["audio"] = f"race/{v['id']}.mp3"; changed = True
        for name in list(race.get("sfx_pack", {}).values()):
            if not os.path.exists(os.path.join(ROOT, "public", "sfx", f"{name}.mp3")):
                race.pop("sfx_pack", None); changed = True
                break
        seed = int(m.get("seed", zlib.crc32(v["id"].encode())))
        save(synthwave(float(race["seconds"]), seed, m.get("bpm"), m.get("root"), race_events(race), race_jumps(race)), f"public/audio/race/{v['id']}.mp3", 6)
    if changed:
        with open(os.path.join(ROOT, path_json), "w", encoding="utf-8") as fh:
            fh.write(json.dumps(doc, indent=2, ensure_ascii=False) + "\n")

if __name__ == "__main__":
    import sys
    if "--race" in sys.argv:  # per-video race music for the videos in scripts.json (or the JSON given after --race)
        i = sys.argv.index("--race")
        race_music(sys.argv[i + 1] if len(sys.argv) > i + 1 else "scripts.json")
        sys.exit(0)
    save(soft_pop(), "public/sfx/soft-pop.mp3", 0)
    w = air_whoosh(); save(w, "public/sfx/air-whoosh.mp3", 6); save(w, "public/sfx/whoosh.mp3", 6)
    save(sub_drop(), "public/sfx/sub-drop.mp3", 0)
    save(deep_hit(), "public/sfx/deep-hit.mp3", 9)
    save(key_chime(), "public/sfx/chime.mp3", 9)
    save(default_ambient(), "public/audio/default-ambient.mp3", 11)
    save(cinematic_rise(), "public/audio/cinematic-rise.mp3", 10)
    save(day100_drop(), "public/sfx/day100-drop.mp3", 0)
    save(tap(), "public/sfx/tap.mp3", 0)
    save(scribble(), "public/sfx/scribble.mp3", 4)
    save(tick(), "public/sfx/tick.mp3", 0)
    # race studio SFX (own seeds — the assets above stay byte-identical)
    save(rep_tick(), "public/sfx/rep.mp3", 0)
    save(crash_thud(), "public/sfx/crash.mp3", 0)
    save(clank(), "public/sfx/clank.mp3", 5)
    save(thunder(), "public/sfx/thunder.mp3", 12)
