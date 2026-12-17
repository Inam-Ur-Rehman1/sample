import importlib.util, shutil, subprocess, tempfile
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
TARGET_LUFS = -14
def lufs(path):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128=framelog=quiet", "-f", "null", "-"], capture_output=True, text=True)
    vals = [float(l.split("I:")[1].split("LUFS")[0]) for l in r.stderr.splitlines() if " I:" in l]
    return vals[-1] if vals else None


def normalize(data):
    """Loudness-normalize a track to TARGET_LUFS so every cached track mixes at the same level: a measured gain into a
    -1 dBFS brick-wall limiter, corrected over up to 3 passes, always rendered from the original audio (one re-encode).
    Returns (mp3 bytes, normalized?). Without ffmpeg the track is kept as delivered."""
    if not shutil.which("ffmpeg"):
        return data, False
    with tempfile.TemporaryDirectory() as d:
        src, out = Path(d) / "in.mp3", Path(d) / "out.mp3"
        src.write_bytes(data)
        level = lufs(src)
        if level is None:
            return data, False
        gain = TARGET_LUFS - level
        for _ in range(3):
            r = subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-af", f"volume={gain:.2f}dB,alimiter=limit=0.891:level=false:attack=2:release=80",
                                "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "192k", str(out)], capture_output=True)
            got = lufs(out) if r.returncode == 0 else None
            if got is None:
                return data, False
            if abs(got - TARGET_LUFS) <= 0.3:
                break
            gain += TARGET_LUFS - got
        return out.read_bytes(), True


def load_voice_module():
    spec = importlib.util.spec_from_file_location("gen_voice", ROOT / "scripts" / "generate-voice.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


