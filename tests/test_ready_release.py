"""Release planning and production safeguards with no live API calls or uploads."""
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import ready_release as release

SLOT = "20300101-04"
NEXT = "20300101-10"
PATH = "config/fixtures/climb.json"
PIN = {"fixture": PATH}


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        previous = os.getcwd()
        self.addCleanup(os.chdir, previous)
        os.chdir(tmp.name)
        for folder in ("config/fixtures", "history", "output"):
            Path(folder).mkdir(parents=True, exist_ok=True)
        Path(PATH).write_text('{"id":"climb"}')
        Path(release.PINS).write_text(json.dumps({SLOT: PIN}))
        Path(release.HISTORY).write_text('{"used":[]}')
        env = patch.dict(os.environ, GITHUB_OUTPUT="out", GITHUB_REPOSITORY="local/test", FORCE="false")
        env.start()
        self.addCleanup(env.stop)

    def test_new_pin_and_updated_fixture_only(self):
        self.assertEqual(release.plan({SLOT: PIN}, {}, [], SLOT)[0]["slot"], SLOT)
        self.assertEqual(len(release.plan({SLOT: PIN}, {SLOT: PIN}, [PATH], SLOT)), 1)
        for changed in ([], ["README.md"], ["tests/test.py"], ["config/fixtures/draft.json"]):
            self.assertEqual(release.plan({SLOT: dict(PIN, why="edit")}, {SLOT: PIN}, changed, SLOT), [])

    def test_holds_past_pins_and_removed_pins_never_queue(self):
        self.assertEqual(release.plan({SLOT: dict(PIN, hold=True)}, {}, [PATH], SLOT), [])
        self.assertEqual(release.plan({SLOT: PIN}, {}, [PATH], NEXT), [])
        self.assertEqual(release.plan({}, {SLOT: PIN}, [PATH], SLOT), [])
        self.assertEqual(len(release.plan({SLOT: PIN}, {SLOT: dict(PIN, hold=True)}, [], SLOT)), 1)

    def test_multi_pin_and_duplicate_id(self):
        self.assertEqual(len(release.plan({SLOT: PIN, NEXT: PIN}, {}, [], SLOT)), 1)
        other = "config/fixtures/run.json"
        Path(other).write_text('{"id":"run"}')
        pins = {NEXT: {"fixture": other}, SLOT: PIN}
        self.assertEqual([row["slot"] for row in release.plan(pins, {}, [], SLOT)], [SLOT, NEXT])
        self.assertEqual([row["slot"] for row in release.plan(pins, {}, [], SLOT, NEXT)], [NEXT])

    def test_invalid_catchup_fails_closed(self):
        for slot in (NEXT, "bogus", "20291231-22"):
            with self.assertRaises(ValueError):
                release.plan({SLOT: PIN}, {}, [], SLOT, slot)
        with self.assertRaises(ValueError):
            release.plan({SLOT: dict(PIN, hold=True)}, {}, [], SLOT, SLOT)
        Path(PATH).write_text('{"id":"other"}')
        with self.assertRaises(ValueError):
            release.plan({SLOT: PIN}, {}, [], SLOT, SLOT)

    def test_history_blocks_different_slot_and_different_fixture(self):
        for row in ({"video_id": "climb", "slot": NEXT}, {"video_id": "other", "slot": SLOT}):
            Path(release.HISTORY).write_text(json.dumps({"used": [row]}))
            with patch.object(release.subprocess, "check_output") as gh:
                release.check(SLOT, "")
                gh.assert_not_called()
            self.assertEqual(Path("out").read_text().splitlines()[-1], "go=false")

    def test_artifact_without_history_or_changed_pin_blocks_retry(self):
        with patch.object(release.subprocess, "check_output", return_value=b'{"total_count":1}'):
            with self.assertRaisesRegex(ValueError, "Artifact exists"):
                release.check(SLOT, "")
        with self.assertRaisesRegex(ValueError, "Pin changed"):
            release.check(SLOT, "stale")
        with patch.object(release.subprocess, "check_output", return_value=b'{"total_count":0}'):
            release.check(SLOT, "")
        self.assertIn("video=climb", Path("out").read_text())

    def test_final_rechecks_main_and_requires_pair_and_licence(self):
        digest = release.plan({SLOT: PIN}, {}, [], SLOT)[0]["digest"]
        Path("scripts.json").write_text('{"videos":[{"id":"climb"}]}')
        Path("output/climb.mp4").write_bytes(b"test")
        Path("output/climb.json").write_text('{"title":"Climb"}')
        licence = Path("output/voice-licence.txt")
        licence.write_text("other commercial:starter")
        with patch.object(release, "git", side_effect=lambda _, ref: Path(ref.split(":")[1]).read_bytes()):
            with self.assertRaisesRegex(ValueError, "licence"):
                release.check(SLOT, digest, final=True)
            licence.write_text("climb commercial:starter")
            release.check(SLOT, digest, final=True)
            Path(release.PINS).write_text("{}")
            with self.assertRaisesRegex(ValueError, "removed"):
                release.check(SLOT, digest, final=True)

    def test_main_only_and_shared_queue(self):
        wf = (ROOT / ".github/workflows/ready-on-merge.yml").read_text()
        self.assertIn("github.event.pull_request.merged == true", wf)
        self.assertIn("github.ref == 'refs/heads/main'", wf)
        self.assertIn("uses: ./.github/workflows/daily-forever-render.yml", wf)
        daily = (ROOT / ".github/workflows/daily-forever-render.yml").read_text()
        self.assertIn("queue: max", daily)
        self.assertLess(daily.index("ready_release.py final"), daily.index("uses: actions/upload-artifact"))
        self.assertIn('name: daily-video-${{ needs.check.outputs.video }}', daily)
