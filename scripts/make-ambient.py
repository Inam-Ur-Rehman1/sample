"""Generates 5 original, copyright-free dark ambient loops into public/audio/.
Run: python3 scripts/make-ambient.py   (needs numpy, scipy, ffmpeg)"""
import numpy as np, subprocess, os
from scipy import signal
SR = 44100; DUR = 20.0; N = int(SR * DUR)
t = np.arange(N) / SR
rng = np.random.default_rng(0)

def lp(x, f): b, a = signal.butter(2, f / (SR / 2), 'low'); return signal.lfilter(b, a, x)
def hz(m): return 440 * 2 ** ((m - 69) / 12)
def reverb(x, sec=3.5, mix=0.45):
    ir = rng.standard_normal(int(sec * SR)) * np.exp(-np.arange(int(sec * SR)) / SR * (6.9 / sec))
    ir = lp(ir, 5000); w = signal.fftconvolve(x, ir)[:len(x)]
    w /= np.abs(w).max() + 1e-9; return x * (1 - mix) + w * mix * np.abs(x).max()
def drone(root, chord, lfo):
    out = np.zeros(N)
    for i, m in enumerate(chord):
        f = hz(root + m)
        for det in (-0.12, 0.0, 0.11):
            out += np.sin(2 * np.pi * f * (1 + det / 100) * t + i) * (0.5 if m < 12 else 0.25)
    sweep = 400 + 900 * (0.5 + 0.5 * np.sin(2 * np.pi * lfo * t))
    blocks = []; k = 4410
    for s in range(0, N, k):  # time-varying lowpass, block-wise
        blocks.append(lp(out[max(0, s - 2000):s + k], sweep[s])[-len(out[s:s + k]):])
    return np.concatenate(blocks)
def pluck(f, d=3.0):
    tt = np.arange(int(d * SR)) / SR
    return (np.sin(2 * np.pi * f * tt) + 0.35 * np.sin(4 * np.pi * f * tt) + 0.1 * np.sin(6 * np.pi * f * tt)) * np.exp(-tt * 1.6)
def track(root, chord, notes, lfo, seed):
    r = np.random.default_rng(seed)
    x = drone(root, chord, lfo) * 0.35
    air = lp(r.standard_normal(N), 900) * 0.04 * (0.6 + 0.4 * np.sin(2 * np.pi * 0.05 * t))
    mel = np.zeros(N)
    for i, n in enumerate(notes):
        st = int((1.5 + i * DUR / len(notes)) * SR) % N
        p = pluck(hz(root + 24 + n)) * 0.22; e = min(N, st + len(p)); mel[st:e] += p[:e - st]
    x = reverb(x + air + mel, 4.0, 0.5)
    fade = int(1.2 * SR); x[:fade] *= np.linspace(0, 1, fade); x[-fade:] *= np.linspace(1, 0, fade)
    return x / (np.abs(x).max() + 1e-9) * 0.8
os.makedirs('public/audio', exist_ok=True)
specs = [  # root midi, chord intervals, melody intervals, filter lfo Hz
    (38, [0, 7, 12, 15], [3, 7, 10, 7, 3], 0.06),   # D minor — melancholic
    (36, [0, 7, 12, 14], [2, 7, 9, 12], 0.05),      # C sus — suspended, open
    (41, [0, 3, 7, 12], [12, 10, 7, 3, 0], 0.08),   # F minor — heavy
    (43, [0, 7, 12, 16], [4, 7, 11, 12, 7], 0.04),  # G major-ish — hopeful
    (33, [0, 7, 10, 15], [10, 7, 3, 2], 0.07),      # A minor7 — night
]
for i, (root, ch, notes, lfo) in enumerate(specs, 1):
    x = track(root, ch, notes, lfo, i)
    st = np.stack([x, np.roll(x, int(0.011 * SR)) * 0.9], 1)
    raw = (st * 32767).astype(np.int16).tobytes()
    out = f'public/audio/ambient{i}.mp3'
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '192k', out], input=raw, check=True)
    print('wrote', out)
