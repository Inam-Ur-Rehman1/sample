"""Upload-metadata sidecars: output/<video-id>.json must pair with output/<video-id>.mp4 for the Apps Script uploader and
carry the Shorts / TikTok SEO format (keyword + curiosity title, 3-line description, 5 tags, pinned comment).
Run: python3 -m unittest discover -s tests -v
"""
import importlib.util
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import upload_meta  # noqa: E402

spec = importlib.util.spec_from_file_location("gen", ROOT / "scripts" / "auto-generate-daily.py")
gen = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gen)
POOL = json.loads((ROOT / "config" / "viral-topics.json").read_text(encoding="utf-8"))["topics"]


class UploadMetaTests(unittest.TestCase):
    def test_every_daily_video_gets_seo_metadata(self):
        for t in POOL:
            v = gen.build_video(t, "2026-12-02", "warm-amber", "push-in")
            m = v["upload_meta"]
            self.assertEqual(upload_meta.validate(m, keyword=t["keyword"]), [], t["key"])
            # title: contrast or Why / How question with the keyword, under 62 characters + " #shorts"
            self.assertTrue(m["title"].endswith(" #shorts"))
            self.assertLessEqual(len(m["title"]) - len(" #shorts"), 61, m["title"])
            self.assertTrue(upload_meta._stem_hit(m["title"], t["keyword"]), f"{t['key']}: keyword missing from {m['title']}")
            self.assertRegex(m["title"], gen.TITLE_SHAPE)
            # description: SEO sentence with the keyword / Try this / the stickman-mindset hashtag set
            line1, line2, line3 = m["description"].split("\n")
            self.assertEqual(line1, t["seo_line"])
            self.assertIn(t["keyword"].lower(), line1.lower())
            self.assertTrue(line2.startswith("Try this: "))
            dark = t["pillar"] == "covert-manipulation-defense"
            style_tag, style_hash = ("dark psychology", "#darkpsychology") if dark else ("stickman", "#stickman")
            self.assertEqual(line3, f"#discipline #motivation #mindset {style_hash} #shorts")
            # 5 tags: discipline, motivation, mindset, stickman / dark psychology, exact topic keyword
            self.assertEqual(m["tags"], ["discipline", "motivation", "mindset", style_tag, t["keyword"]])
            self.assertEqual(v["hashtags"], line3.split())
            # pinned comment: one short debate / reflection question
            self.assertEqual(m["pinned_comment"], t["pinned_comment"])
            self.assertTrue(m["pinned_comment"].endswith("?"))
            self.assertNotIn("\n", m["pinned_comment"])

    def test_manipulation_videos_swap_stickman_for_darkpsychology(self):
        dark = [t for t in POOL if t["pillar"] == "covert-manipulation-defense"]
        light = [t for t in POOL if t["pillar"] != "covert-manipulation-defense"]
        self.assertTrue(dark and light)
        for t in dark:
            m = gen.build_video(t, "2026-12-02", "crimson", "rise")["upload_meta"]
            self.assertIn("#darkpsychology", m["description"])
            self.assertNotIn("#stickman", m["description"])
            self.assertEqual(m["tags"][3], "dark psychology")
        for t in light:
            m = gen.build_video(t, "2026-12-02", "emerald", "rise")["upload_meta"]
            self.assertIn("#stickman", m["description"])
            self.assertEqual(m["tags"][3], "stickman")
        # older batch videos without a pillar: dark-psych template → dark psychology
        self.assertEqual(upload_meta.style_of({"template": "dark-psych-breakdown"}), "dark")
        self.assertEqual(upload_meta.style_of({"template": "day-1-to-100"}), "stickman")

    def test_apps_script_fields_are_unchanged(self):
        """The owner's Apps Script reads meta.title, meta.description and meta.tags (array) — keep them top-level."""
        m = gen.build_video(POOL[0], "2026-12-02", "warm-amber", "push-in")["upload_meta"]
        self.assertIsInstance(m["title"], str)
        self.assertIsInstance(m["description"], str)
        self.assertIsInstance(m["tags"], list)
        self.assertLessEqual(len(m["title"]), 100)  # the script cuts titles at 100 characters

    def test_sidecar_name_matches_the_mp4_exactly(self):
        v = gen.build_video(POOL[0], "2026-12-02", "warm-amber", "push-in")
        with tempfile.TemporaryDirectory() as tmp:
            mp4 = Path(tmp) / f"{v['id']}.mp4"  # what render-all.mjs writes
            mp4.write_bytes(b"")
            path = upload_meta.write(v, tmp)
            self.assertEqual(path.stem, mp4.stem)
            self.assertEqual(path.suffix, ".json")
            data = json.loads(path.read_text(encoding="utf-8"))
            self.assertEqual(set(data), {"title", "description", "tags", "pinned_comment"})

    def test_cli_writes_one_sidecar_per_video_including_older_batches(self):
        videos = json.loads((ROOT / "scripts.json").read_text(encoding="utf-8"))["videos"]
        with tempfile.TemporaryDirectory() as tmp:
            r = subprocess.run([sys.executable, str(ROOT / "scripts" / "write-upload-meta.py"), "--out", tmp], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            names = sorted(p.name for p in Path(tmp).glob("*.json"))
            self.assertEqual(names, sorted(f"{v['id']}.json" for v in videos))
            for p in Path(tmp).glob("*.json"):
                meta = json.loads(p.read_text(encoding="utf-8"))
                self.assertEqual(upload_meta.validate(meta), [], p.name)
                self.assertEqual(len(meta["tags"]), 5)
                self.assertEqual(meta["tags"][:3], ["discipline", "motivation", "mindset"])
                self.assertTrue(meta["pinned_comment"].endswith("?"))

    def test_validation_catches_broken_metadata(self):
        bad = {"title": "A title that is far too long for a YouTube Short and has no hashtag at the end at all", "description": "one line only",
               "tags": ["psychology"], "pinned_comment": "Follow me"}
        problems = " | ".join(upload_meta.validate(bad, keyword="overthinking"))
        self.assertIn("#shorts", problems)
        self.assertIn("under 70", problems)
        self.assertIn("3 lines", problems)
        self.assertIn("tags", problems)
        self.assertIn("pinned_comment", problems)
        self.assertIn("keys must be exactly", " | ".join(upload_meta.validate({"title": "x", "description": "y", "tags": []})))
        meta = gen.build_video(POOL[0], "2026-12-02", "warm-amber", "push-in")["upload_meta"]
        self.assertIn("keyword", " | ".join(upload_meta.validate(meta, keyword="silent treatment")))


if __name__ == "__main__":
    unittest.main()
