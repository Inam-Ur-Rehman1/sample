"""Shared voiceover audio helpers.
- Word timing for audio that comes without timestamps (e.g. ElevenLabs via the connector): finds speech pauses and anchors
  them to the script's punctuation, then spreads the words in each phrase by character length.
- Studio-mic finish for every narration clip: a fixed pre-gain to a reference speech level, a gentle 80 Hz high-pass,
  +2 dB of low-mid warmth at 180 Hz and light compression (≈3–4 dB less loud-vs-soft spread), then a −1 dBFS safety limiter.
- Only leading / trailing dead air longer than 150 ms is cut; breaths and pauses inside a line are kept."""
import re, shutil, subprocess, sys
import numpy as np

SR = 16000
DEAD_AIR = 0.15
SPEECH_REF_DB = -20.0  # speech RMS the compressor is tuned for (ElevenLabs clips arrive around −23…−26 dBFS)
STUDIO = ("highpass=f=80,equalizer=f=180:t=q:w=1:g=2,"
          "acompressor=threshold=-20dB:ratio=2:attack=12:release=150:knee=6:makeup=2dB,"
          "alimiter=limit=0.89:level=disabled")
STUDIO_VERSION = "studio-v1"  # part of the voiceover cache key: changing the chain re-processes the clips
NEEDED_FILTERS = ("highpass", "equalizer", "acompressor", "alimiter", "afade", "volume")
_checked = []


def ffmpeg(): return ["ffmpeg"] if shutil.which("ffmpeg") else ["npx", "remotion", "ffmpeg"]


def require_studio_filters():
    """Remotion's bundled ffmpeg has no audio filters — the studio finish needs a full ffmpeg (apt-get install ffmpeg)."""
    if _checked:
        return
    out = subprocess.run(ffmpeg() + ["-hide_banner", "-filters"], capture_output=True, text=True).stdout
    names = {ln.split()[1] for ln in out.splitlines() if len(ln.split()) > 2}
    missing = [f for f in NEEDED_FILTERS if f not in names]
    if missing:
        sys.exit(f"✗ VOICEOVER STOPPED: this ffmpeg has no {', '.join(missing)} filter(s) for the studio-mic finish. "
                 "Install a full ffmpeg (sudo apt-get install -y ffmpeg).")
    _checked.append(True)


def studio_chain(gain_db):
    return f"volume={gain_db:.2f}dB,{STUDIO},afade=t=in:d=0.01"


def speech_gain(path, t0=None, t1=None):
    """dB of gain that brings the speech part of the clip to SPEECH_REF_DB (clamped to ±12 dB)."""
    a = decode(path)
    if t0 is not None:
        a = a[int(max(0.0, t0) * SR): int(t1 * SR) if t1 else None]
    m, hop = speech_mask(a) if len(a) > SR // 10 else (None, None)
    n = int(0.01 * SR)
    if m is None or not m.any():
        return 0.0
    frames = a[: len(m) * n].reshape(len(m), n)[m]
    rms_db = 20 * np.log10(np.sqrt((frames ** 2).mean()) + 1e-9)
    return float(np.clip(SPEECH_REF_DB - rms_db, -12.0, 12.0))

def decode(path):
    raw = subprocess.run(ffmpeg() + ["-loglevel", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "s16le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768

def speech_mask(a, hop=0.01):
    n = int(hop * SR); frames = len(a) // n
    rms = np.sqrt((a[: frames * n].reshape(frames, n) ** 2).mean(1)) + 1e-9
    db = 20 * np.log10(rms)
    thr = max(db.max() - 38, np.percentile(db, 10) + 9)
    m = db > thr
    # close tiny gaps (< 50 ms) inside words
    gap = 0
    for i in range(len(m)):
        if m[i]:
            if 0 < gap <= 5: m[i - gap:i] = True
            gap = 0
        else: gap += 1
    return m, hop

def analyze(path, text, min_pause=0.12):
    a = decode(path); m, hop = speech_mask(a)
    idx = np.where(m)[0]
    if not len(idx): return 0.0, len(a) / SR, [0.0] * len(text.split())
    s0, s1 = idx[0] * hop, (idx[-1] + 1) * hop
    gaps, i = [], idx[0]
    while i <= idx[-1]:
        if not m[i]:
            j = i
            while j <= idx[-1] and not m[j]: j += 1
            if (j - i) * hop >= min_pause: gaps.append((i * hop, j * hop))
            i = j
        else: i += 1
    words = text.split()
    w = np.array([max(1, len(re.sub(r"[^A-Za-z0-9']", "", x))) for x in words], float)
    strength = [2 if re.search(r"(\.\.\.|…|[.?!])[\"”’']*$", x) else 1 if re.search(r"[,;:—–][\"”’']*$", x) else 0 for x in words]
    cum = np.cumsum(w) / w.sum()
    expected = s0 + cum * (s1 - s0)                     # rough time each word ends
    anchors, last = [], -1                              # (boundary word index, gap)
    for g0, g1 in gaps:
        mid = (g0 + g1) / 2; best, bscore = None, 1e9
        for k in range(last + 1, len(words) - 1):
            if strength[k] == 0 and (g1 - g0) < 0.25: continue
            score = abs(expected[k] - mid) - 0.25 * strength[k] * (s1 - s0) / len(words)
            if score < bscore: best, bscore = k, score
        if best is not None and bscore < 0.6 * (s1 - s0): anchors.append((best, g0, g1)); last = best
    starts, seg_start_t, seg_first = [0.0] * len(words), s0, 0
    for k, g0, g1 in anchors + [(len(words) - 1, s1, s1)]:
        seg = list(range(seg_first, k + 1)); span = g0 - seg_start_t; tot = w[seg].sum(); acc = 0.0
        for q in seg:
            starts[q] = seg_start_t + span * acc / tot; acc += w[q]
        seg_start_t, seg_first = g1, k + 1
    return s0, s1, starts

def trim_and_time(src, dst, text, pad_in=DEAD_AIR, pad_out=DEAD_AIR, studio=True):
    """Writes the trimmed (and studio-finished) mp3 to dst; returns (duration, word_starts relative to the trimmed audio).
    Only leading / trailing dead air longer than 150 ms is cut — breaths and pauses inside the line are kept."""
    s0, s1, starts = analyze(src, text)
    total = len(decode(src)) / SR
    a = max(0.0, s0 - pad_in); b = min(total, s1 + pad_out)
    if studio:
        require_studio_filters()
    af = studio_chain(speech_gain(src, s0, s1)) if studio else "afade=t=in:d=0.01"
    subprocess.run(ffmpeg() + ["-loglevel", "error", "-y", "-i", src, "-ss", f"{a:.3f}", "-to", f"{b:.3f}", "-af", af,
                               "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "160k", dst], check=True)
    return round(b - a, 3), [round(max(0.0, t - a), 3) for t in starts]
