"""No unneeded runs: batch renders never start by themselves, and the daily workflow makes ONE video a day.
Run: python3 -m unittest discover -s tests -v
"""
import os
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GEN = ROOT / "scripts" / "auto-generate-daily.py"
read = lambda p: (ROOT / p).read_text(encoding="utf-8")


def gate(date, force=None):
    """Runs the workflow's check step and returns its go= output."""
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp) / "out"
        env = {k: v for k, v in os.environ.items() if k not in ("FORCE", "GITHUB_STEP_SUMMARY")}
        env["GITHUB_OUTPUT"] = str(out)
        if force is not None:
            env["FORCE"] = force
        r = subprocess.run([sys.executable, str(GEN), "--made-today-check", "--date", date], env=env, capture_output=True, text=True)
        assert r.returncode == 0, r.stdout + r.stderr
        return out.read_text(encoding="utf-8").strip()


class WorkflowGuardTests(unittest.TestCase):
    def test_batch_render_is_manual_only(self):
        wf = read(".github/workflows/render-videos.yml")
        on = wf.split("\non:", 1)[1].split("\nconcurrency:", 1)[0]
        self.assertIn("workflow_dispatch", on)
        self.assertNotRegex(on, r"\bpush\b|\bschedule\b|\bpull_request\b")

    def test_daily_workflow_runs_the_one_per_slot_check_first(self):
        wf = read(".github/workflows/daily-forever-render.yml")
        self.assertIn("--made-slot-check", wf)  # one video per 4-hour slot (6 a day, user 2026-12-03)
        self.assertIn("needs: check", wf)
        self.assertIn("if: needs.check.outputs.go == 'true'", wf)
        self.assertRegex(wf, r"force:\s*\n\s*description: .+\n\s*type: boolean\n\s*default: false")

    def test_gate_skips_a_day_that_already_has_its_video(self):
        # the finance repo starts with an empty history (2026-12-04), so the "already made" case uses a synthetic entry
        import contextlib, importlib.util, io
        spec = importlib.util.spec_from_file_location("gen_gate", GEN)
        gen = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(gen)
        hist = {"used": [{"key": "k", "video_id": "rope-x", "date": "2026-12-04", "source": "daily"}]}

        def go(date, force=None):
            with tempfile.TemporaryDirectory() as tmp:
                out = Path(tmp) / "out"
                keep = {k: os.environ.get(k) for k in ("FORCE", "GITHUB_OUTPUT", "GITHUB_STEP_SUMMARY")}
                os.environ.pop("GITHUB_STEP_SUMMARY", None)
                os.environ["GITHUB_OUTPUT"] = str(out)
                os.environ.pop("FORCE", None) if force is None else os.environ.__setitem__("FORCE", force)
                try:
                    with contextlib.redirect_stdout(io.StringIO()):
                        gen.cmd_made_today(hist, date)
                finally:
                    for k, v in keep.items():
                        os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
                return out.read_text(encoding="utf-8").strip()
        self.assertEqual(go("2026-12-04"), "go=false")
        self.assertEqual(go("2026-12-04", force="true"), "go=true")   # manual run with 'force' ticked
        self.assertEqual(go("2026-12-04", force="false"), "go=false")
        self.assertEqual(gate("2099-01-01"), "go=true")               # a new day always gets its video (real history file)


class RemakeTests(unittest.TestCase):
    """'remake' re-renders today's video after a fix: same topic, palette, camera move and file name, no new history entry."""

    @classmethod
    def setUpClass(cls):
        import importlib.util
        import json
        spec = importlib.util.spec_from_file_location("gen", GEN)
        cls.gen = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.gen)
        cls.cfg = json.loads(read("config/viral-topics.json"))

    def remake(self, hist, date):
        import contextlib
        import io
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = self.gen.cmd_remake(self.cfg, hist, date, dry=True)
        return code, out.getvalue()

    def test_workflow_has_a_remake_switch(self):
        wf = read(".github/workflows/daily-forever-render.yml")
        self.assertRegex(wf, r"remake:\s*\n\s*description: .+\n\s*type: boolean\n\s*default: false")
        self.assertIn("FORCE: ${{ (inputs.force || inputs.remake) && 'true' || 'false' }}", wf)
        self.assertIn("python scripts/auto-generate-daily.py ${{ inputs.remake && '--remake-today' || '' }}", wf)

    def test_remake_keeps_the_topic_look_and_file_name(self):
        t = next(x for x in self.cfg["topics"] if x["key"] == "automaticity-seed")
        first = self.gen.build_video(t, "2030-05-05", "emerald", "rise")
        hist = {"used": [self.gen.history_entry(t, first, "2030-05-05")]}
        code, out = self.remake(hist, "2030-05-05")
        self.assertEqual(code, 0, out)
        self.assertIn(f"remake: {first['id']}  [timeline-evolution / seed-growth · emerald · rise]", out)
        self.assertIn("→ PASSED", out)
        self.assertEqual(len(hist["used"]), 1)  # no new history entry

    def test_remake_needs_a_video_made_that_day(self):
        code, out = self.remake({"used": []}, "2030-05-05")
        self.assertEqual(code, 1)
        self.assertIn("nothing to remake", out)


if __name__ == "__main__":
    unittest.main()


class DriveDeliveryScriptTests(unittest.TestCase):
    """apps-script/coachflow-drive-delivery.gs: the Apps Script that delivers the daily video to Drive on its own."""
    GS = ROOT / "apps-script" / "coachflow-drive-delivery.gs"

    def run_harness(self, scenario, files, artifacts):
        import json
        import shutil
        node = shutil.which("node")
        if not node:
            self.skipTest("node not installed")
        with tempfile.TemporaryDirectory() as tmp:
            unz = Path(tmp) / "unz"
            unz.mkdir()
            for name, data in files.items():
                (unz / name).write_text(data, encoding="utf-8")
            listing = Path(tmp) / "artifacts.json"
            listing.write_text(json.dumps({"artifacts": artifacts}), encoding="utf-8")
            r = subprocess.run([node, str(ROOT / "tests" / "gas_delivery_harness.js"), str(self.GS), str(listing), str(unz), scenario],
                               capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr)
            return json.loads(r.stdout)

    def artifact(self, id, name="daily-video-9", when="2026-12-03T13:45:00Z"):
        return {"id": id, "name": name, "created_at": when, "expired": False,
                "archive_download_url": f"https://api.github.com/repos/Inam-Ur-Rehman1/sample/actions/artifacts/{id}/zip"}

    def test_settings_match_the_pipeline(self):
        gs = self.GS.read_text(encoding="utf-8")
        self.assertIn("const FOLDER_ID = 'PASTE_FINANCE_DRIVE_FOLDER_ID'", gs)  # the owner sets the finance channel's folder
        self.assertNotIn("1iACF4NiKzG90tPS1Wwy7aJE0JYzt2tWH", gs)  # never the old channel's folder
        self.assertIn("const REPO = 'Inam-Ur-Rehman1/sample'", gs)
        self.assertLess(gs.index("files[jsonName].setName(jsonName)"), gs.index("files[mp4Name].setName(mp4Name)"))  # .json first
        self.assertNotRegex(gs, r"gh[po]_[A-Za-z0-9]{20,}|github_pat_")  # never a token in the file

    def test_new_day_is_delivered_once_json_first(self):
        files = {"vid-1.mp4": "mp4", "vid-1.json": "{}", "voice-licence.txt": "# header\nvid-1 commercial:starter\n"}
        out = self.run_harness("fresh-day", files, [self.artifact(1), self.artifact(2, "rendered-videos")])
        self.assertEqual(out["created"], [["vid-1.json", "application/json"], ["vid-1.mp4", "video/mp4"]])
        self.assertEqual(out["logs"][-1], "No new daily video.")  # second hourly run: nothing twice

    def test_unlicensed_or_incomplete_videos_are_never_delivered(self):
        out = self.run_harness("fresh-day", {"vid-1.mp4": "mp4", "vid-1.json": "{}", "voice-licence.txt": "vid-1 UNLICENSED\n"}, [self.artifact(1)])
        self.assertEqual(out["created"], [])
        self.assertIn("voice licence not verified", "\n".join(out["logs"]))
        out = self.run_harness("fresh-day", {"vid-1.mp4": "mp4", "voice-licence.txt": "vid-1 commercial:starter\n"}, [self.artifact(1)])
        self.assertEqual(out["created"], [])
        self.assertIn("no matching .json", "\n".join(out["logs"]))

    def test_setup_never_resends_what_already_exists(self):
        files = {"vid-1.mp4": "mp4", "vid-1.json": "{}", "voice-licence.txt": "vid-1 commercial:starter\n"}
        out = self.run_harness("setup", files, [self.artifact(1)])
        self.assertEqual(out["created"], [])
        self.assertEqual(out["triggers"], ["deliverDailyVideo every 15min"])

    def test_switch_to_15_minutes_keeps_pending_videos(self):
        """useFastDelivery only swaps the trigger: the render waiting right now is still delivered (setup would skip it)."""
        files = {"vid-1.mp4": "mp4", "vid-1.json": "{}", "voice-licence.txt": "vid-1 commercial:no-voice\n"}
        for when in ("2026-12-03T13:45:00Z", "2020-01-01T00:00:00Z"):  # the harness clock is pinned: any date gives the same run
            out = self.run_harness("fast", files, [self.artifact(1, when=when)])
            self.assertEqual(out["triggers"], ["deliverDailyVideo every 15min"])
            self.assertEqual(out["created"], [["vid-1.json", "application/json"], ["vid-1.mp4", "video/mp4"]], when)

    def test_a_slot_github_missed_is_started_once(self):
        """GitHub's cron never fired: the 15-minute check starts the slot's render itself — once, on main."""
        out = self.run_harness("missed-slot", {}, [])
        self.assertEqual(out["dispatched"], ["main"])
        self.assertIn("Started the render for slot 2026-12-03T08 UTC", "\n".join(out["logs"]))

    def test_a_slot_already_running_is_left_alone(self):
        out = self.run_harness("slot-started", {}, [])
        self.assertEqual(out["dispatched"], [])

    def test_read_only_token_still_delivers_and_says_how_to_fix(self):
        files = {"vid-1.mp4": "mp4", "vid-1.json": "{}", "voice-licence.txt": "vid-1 commercial:no-voice\n"}
        out = self.run_harness("read-only-token", files, [self.artifact(1, when="2026-12-03T08:10:00Z")])
        self.assertEqual(out["dispatched"], [])
        self.assertIn("Actions: Read and write", "\n".join(out["logs"]))
        self.assertEqual(out["created"], [["vid-1.json", "application/json"], ["vid-1.mp4", "video/mp4"]])
