"""COACHFLOW brand sting + zero-delay hook guards (Remotion source + generated videos). The render itself is checked with
python3 scripts/audit-safe-zones.py and stills; these tests stop the settings from silently drifting.
Run: python3 -m unittest discover -s tests -v
"""
import importlib.util
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
read = lambda p: (ROOT / p).read_text(encoding="utf-8")


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, ROOT / path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class BrandStingTests(unittest.TestCase):
    def test_end_card_is_a_27_frame_coachflow_sting(self):
        self.assertRegex(read("src/timing.ts"), r"END_CARD_FRAMES = 27;")
        stage = read("src/templates/viral/stage.tsx")
        self.assertIn('export const BRAND = "COACHFLOW"', stage)
        self.assertRegex(stage, r"spring\(\{ frame: t, fps, config: \{ damping: 16, stiffness: 180 \} \}\)")
        self.assertIn("STING_TRACK = [0.34, 0.2]", stage)          # letter-spacing tightens 0.34em → 0.20em
        self.assertIn("0.94 + 0.06 * s", stage)                     # scale settles 0.94 → 1.0
        self.assertIn("STING_LINE = 140", stage)                     # hairlines grow 0 → 140 px
        self.assertIn("drop-shadow(0 0 18px rgba(255,255,255,0.35))", stage)
        self.assertIn("fontWeight: 700", stage)
        self.assertIn("radial-gradient(circle at 540px ${SAFE.mid}px", stage)
        self.assertIn("text = BRAND", stage)
        self.assertIn("video.end_card || BRAND", read("src/templates/viral/ViralContrast.tsx"))

    def test_no_follow_card_handles_or_watermarks(self):
        for path in ["scripts.json", "scripts/auto-generate-daily.py", "src/templates/viral/stage.tsx",
                     "src/templates/viral/ViralContrast.tsx", "src/timing.ts", "src/types.ts"]:
            txt = read(path)
            self.assertNotIn("FOLLOW\\nFOR MORE", txt, path)
            self.assertNotIn("@yourhandle", txt.lower(), path)
        videos = json.loads(read("scripts.json"))["videos"]
        self.assertTrue(videos)
        for v in videos:
            self.assertEqual(v.get("end_card"), "COACHFLOW", v["id"])
            self.assertNotIn("@", v.get("end_card", ""))

    def test_generator_and_voice_step_use_the_short_sting(self):
        gen = load("gen", "scripts/auto-generate-daily.py")
        voice = load("voice", "scripts/generate-voice.py")
        self.assertEqual(gen.BRAND, "COACHFLOW")
        self.assertEqual(gen.END_CARD_SECONDS, 0.9)
        self.assertEqual(voice.END_CARD_SECONDS, 0.9)
        self.assertEqual(voice.VIRAL_TARGET, (15.0, 22.0))
        self.assertEqual(voice.BREATH, gen.BREATH)
        manifest = json.loads(read("public/voiceovers/manifest.json"))
        self.assertEqual(manifest["_meta"]["breath"], gen.BREATH)


class ZeroDelayHookTests(unittest.TestCase):
    def test_hook_caption_and_first_row_are_on_screen_at_frame_0(self):
        vc = read("src/templates/viral/ViralContrast.tsx")
        self.assertIn("at: i === 0 ? 0 : b.starts[i] + 2", vc)
        self.assertIn("instant: i === 0", vc)
        self.assertEqual(vc.count("instant={c.instant}"), 2)          # split + header layouts
        self.assertIn("const s = instant ? 1 : spring(", read("src/templates/viral/stage.tsx"))
        self.assertIn("k === 0 ? 1 : interpolate(", read("src/templates/viral/TimelineEvolution.tsx"))

    def test_spotlights_move_from_frame_0(self):
        stage = read("src/templates/viral/stage.tsx")
        self.assertIn("const snap = Math.max(0, 1 - f / 12);", stage)
        self.assertRegex(stage, r"const sway = 16 \* Math\.sin\(f / 5\)")
        self.assertNotRegex(stage, r"interpolate\(f, \[0, \d+\], \[0, 1\]")  # no fade-in from black at the start


class BarTextTests(unittest.TestCase):
    """Dark-psych videos: the puppet strings / tension line pass behind the centre-bar words and the bottom label, never
    through the letters (user, 2026-12-02)."""

    def test_lines_pass_behind_the_centre_bar_words(self):
        stage = read("src/templates/viral/stage.tsx")
        self.assertIn("plate?: boolean", stage)
        self.assertRegex(stage, r"\{plate && <rect [^>]*fill=\{BLACK\} />\}\s*\n\s*<text ")  # the plate sits under the text
        dp = read("src/templates/viral/DarkPsychBreakdown.tsx")
        title = 'text={video.title ?? "THE TACTIC"}'
        for label in (title, "text={steps[step]}", 'text={video.bottom_label ?? "CALM RESPONSE"}'):
            self.assertIn(" plate", next(line for line in dp.splitlines() if label in line), label)
        # the strings and the tension line are drawn before the bar labels, so the plates cover them
        self.assertLess(dp.index("puppet && snapT < 1"), dp.index(title))
        self.assertLess(dp.index("!puppet && tension > 0.01"), dp.index(title))


if __name__ == "__main__":
    unittest.main()
