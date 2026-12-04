"""Music bed: no hard cut. The cinematic-rise bed peaks on the payoff, carries on to the last frame of any video up to
25 s and fades out smoothly over the final 0.5 s of the COACHFLOW sting (user, 2026-12-02).
Run: python3 -m unittest discover -s tests -v
"""
import importlib.util
import inspect
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
read = lambda p: (ROOT / p).read_text(encoding="utf-8")
FPS = 30
MIX = "src/templates/viral/ViralContrast.tsx"


def tsx_const(name):
    return int(re.search(rf"\b{name} = (\d+)", read(MIX)).group(1))


class MusicBedTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import numpy as np
        cls.np = np
        spec = importlib.util.spec_from_file_location("assets", ROOT / "scripts" / "generate-audio-assets.py")
        cls.assets = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.assets)
        cls.defaults = {k: p.default for k, p in inspect.signature(cls.assets.cinematic_rise).parameters.items()}
        cls.bed, cls.sr = cls.assets.cinematic_rise(), cls.assets.SR

    def rms_db(self, a, b):
        seg = self.bed[int(a * self.sr):int(b * self.sr)]
        return 20 * self.np.log10(self.np.sqrt((seg ** 2).mean()) + 1e-12)

    def test_bed_covers_any_video_up_to_25_seconds(self):
        self.assertGreaterEqual(len(self.bed) / self.sr, 30.0 - 1e-3)
        peak, length = tsx_const("MUSIC_PEAK"), tsx_const("MUSIC_LENGTH")
        self.assertEqual(peak, round(self.defaults["peak"] * FPS))  # Remotion lines the build's peak up with the payoff
        self.assertEqual(length, round(self.defaults["dur"] * FPS))
        # the file offset at frame 0 + the video's length must stay inside the file for every 15–25 s video whose payoff
        # tail (payoff line + breath + hold + 0.9 s sting) is up to 6 s
        for total in range(15 * FPS, 25 * FPS + 1):
            for tail in range(3 * FPS, 6 * FPS + 1):
                self.assertLessEqual(max(0, peak - (total - tail)) + total, length, (total, tail))

    def test_no_hard_cut_after_the_peak(self):
        p, dur = self.defaults["peak"], self.defaults["dur"]
        build = self.rms_db(p - 1.0, p)
        for i in range(int((dur - 0.5 - p) / 0.05)):  # every 50 ms from the peak to the file's own 0.5 s safety fade
            a = p + i * 0.05
            self.assertGreater(self.rms_db(a, a + 0.05), build - 12, f"the bed drops out at {a:.2f} s")

    def test_bed_keeps_playing_to_the_end_of_the_file(self):
        p, dur = self.defaults["peak"], self.defaults["dur"]
        self.assertGreater(self.rms_db(dur - 1.5, dur - 0.5), self.rms_db(p - 1.0, p) - 12)

    def test_mix_plays_to_the_last_frame_and_fades_out_over_half_a_second(self):
        vc = read(MIX)
        self.assertEqual(tsx_const("MUSIC_FADE_OUT"), FPS // 2)  # 15 frames = 0.5 s, ending on the very last frame
        self.assertIn("interpolate(f, [total - 1 - MUSIC_FADE_OUT, total - 1], [1, 0]", vc)
        self.assertIn("volume={(fr) => MUSIC * musicGain(fr, durationInFrames)}", vc)
        self.assertIn("startFrom={musicStart(b.payoffStart)}", vc)
        self.assertNotIn("MUSIC_CUT", vc)
        self.assertNotIn("musicDelay", vc)  # the bed always starts on frame 0, never late
        self.assertNotIn("HARD CUT", read("scripts/generate-audio-assets.py"))
        self.assertNotIn("# the hard cut", read("scripts/generate-audio-assets.py"))


if __name__ == "__main__":
    unittest.main()
