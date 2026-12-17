import json
import runpy
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
sys.path.insert(0, str(SCRIPTS))
import reference_music as music


class ScoreTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.folder = self.root / "public/audio"
        self.folder.mkdir(parents=True)
        self.manifest = self.folder / "race-tracks.json"
        self.manifest.write_text('{"tracks":[{"file":"phonk-heavy-1.mp3"}]}')
        self.api = Mock()
        self.api.check_licence.return_value = ("commercial:starter", "active")
        self.legacy = runpy.run_path(str(SCRIPTS / "generate-elevenlabs-music.py"))
        self.legacy["load_voice_module"]()

    def generate(self, episode="test"):
        music.generate("mock", episode, 4000, "120 BPM piano, drop at 2s", self.api,
                       self.legacy["normalize"], self.root)

    def test_preflight(self):
        with self.assertRaises(ValueError):
            self.generate("../other")
        self.api.check_licence.side_effect = RuntimeError("free")
        with self.assertRaises(RuntimeError):
            self.generate()
        self.api._request.assert_not_called()

    def test_failure_never_retries(self):
        self.api._request.return_value = (429, {})
        with self.assertRaises(RuntimeError):
            self.generate()
        self.api._request.assert_called_once()

    @unittest.skipUnless(shutil.which("ffmpeg"), "needs ffmpeg")
    def test_one_paid_call_and_validation(self):
        raw = subprocess.check_output(["ffmpeg", "-v", "error", "-f", "lavfi", "-i",
                                       "sine=duration=4", "-f", "mp3", "-"])
        self.api._request.return_value = (200, raw)
        self.generate()
        with self.assertRaises(ValueError):
            self.generate()
        self.api._request.assert_called_once()
        endpoint, _, body = self.api._request.call_args.args
        self.assertTrue(endpoint.startswith("/music?"))
        self.assertEqual((body["model_id"], body["music_length_ms"], body["force_instrumental"]),
                         ("music_v2", 4000, True))
        score = "score-test.mp3"
        video = dict(id="test", audio=score, race=dict(seconds=4, music=dict(track=score)))
        self.assertEqual(music.check(self.root), [])
        self.assertEqual(music.check(self.root, score, video), [])
        self.assertEqual(music.check(self.root), [])
        video["race"]["seconds"] = 5
        self.assertTrue(music.check(self.root, score, video))
        data = json.loads(self.manifest.read_text())
        self.assertEqual(data["tracks"][0], {"file": "phonk-heavy-1.mp3"})
        data["tracks"][1]["licence"] = "commercial:free"
        self.manifest.write_text(json.dumps(data))
        self.assertTrue(music.check(self.root))
        data["tracks"][1]["licence"] = "commercial:starter"
        self.manifest.write_text(json.dumps(data))
        (self.folder / score).write_bytes(b"changed")
        self.assertTrue(music.check(self.root))
