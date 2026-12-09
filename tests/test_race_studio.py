"""Race & elimination studio (user, 2026-12-03): zero-voice multi-competitor race videos, one per 4-hour slot.
Run: python3 -m unittest discover -s tests -v
"""
import datetime as dt
import importlib.util
import json
import os
import re
import subprocess
import sys
import tempfile
import unittest
from unittest import mock
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import race_studio as rs  # noqa: E402
import upload_meta  # noqa: E402

spec = importlib.util.spec_from_file_location("gen", ROOT / "scripts" / "auto-generate-daily.py")
gen = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gen)
read = lambda p: (ROOT / p).read_text(encoding="utf-8")
RACE_DIR = "src/templates/race"


def sample(layout, k=0, used=None):
    got = gen.race_video(used or [], f"20990101-{k % 6 * 4:02d}", [layout], extra=k)
    assert got, f"{layout} sample {k} failed"
    return got


def camera(race, times, pos, wide=(540, 905)):
    """Evaluates the real TypeScript camera (src/templates/race/spec.ts) with Node's type stripping."""
    js = (f"import('{(ROOT / RACE_DIR / 'spec.ts').as_uri()}').then((m) => {{ const r = {json.dumps(race)}; const P = {json.dumps(pos)};"
          f" const out = {json.dumps(times)}.map((t) => m.cameraAt(r, Math.round(t * 30), (i) => ({{ x: P[i][0], y: P[i][1] }}),"
          f" () => ({{ x: {wide[0]}, y: {wide[1]} }}))); console.log(JSON.stringify(out)); }});")
    r = subprocess.run(["node", "--experimental-strip-types", "--no-warnings", "-e", js], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout.strip().splitlines()[-1])


class RaceVideoTests(unittest.TestCase):
    def test_every_layout_builds_checked_videos(self):
        counts = {"barbell-elimination": (4, 4), "pullup-bar-endurance": (3, 3), "rope-climb-race": (4, 5), "mountain-climb-race": (3, 4), "escape-chase": (4, 4)}
        for layout in rs.LAYOUTS:
            for k in range(12):
                video, res, entry = sample(layout, k)
                r = video["race"]
                self.assertTrue(gen.passed(res), (layout, k, res))
                self.assertTrue(18 <= r["seconds"] <= 23, r["seconds"])  # retention data (user, 2026-12-04): 18–23 s
                self.assertLessEqual(r["seconds"] - r["prompt_at"], 1.0 + 1e-9)  # the prompt holds ≤ 1.0 s
                lo, hi = counts[layout]
                self.assertTrue(lo <= len(r["racers"]) <= hi)
                self.assertEqual(sum(1 for x in r["racers"] if x.get("winner")), 1)
                outs = sorted(x["out"] for x in r["racers"] if "out" in x)
                self.assertTrue(all(b - a >= 4.0 for a, b in zip(outs, outs[1:])), outs)  # each close-up lands cleanly
                self.assertEqual(video["voice"], "none")  # zero voiceover
                self.assertTrue(all(len(x.get("callout", "a b").split()) <= 3 for x in r["racers"]))
                self.assertTrue(all(len(b["text"].split()) <= 3 for x in r["racers"] for b in x.get("bubbles", [])))

    def test_pullup_has_the_time_jumps_and_the_burnout_story(self):
        video, _, _ = sample("pullup-bar-endurance")
        r = video["race"]
        self.assertEqual([e["card"] for e in r["events"]], ["5 YEARS LATER", "10 YEARS LATER", "30 YEARS LATER"])  # finance: YEAR 1 → 30
        self.assertEqual([e["year"] for e in r["events"]], [5, 10, 30])
        win = next(x for x in r["racers"] if x.get("winner"))
        self.assertIn("COMPOUNDING", [b["text"] for b in win.get("bubbles", [])])
        self.assertEqual({x["role"] for x in r["racers"]}, {"quitter", "burnout", "steady"})
        self.assertTrue({e["weather"] for e in r["events"]} & {"rain", "snow"})
        self.assertEqual(next(x for x in r["racers"] if x.get("winner"))["role"], "steady")

    def test_barbell_ends_on_the_mystery_holder(self):
        video, _, _ = sample("barbell-elimination")
        r = video["race"]
        w = next(x for x in r["racers"] if x.get("winner"))
        self.assertEqual((w["name"], w.get("mystery")), ("???", True))
        self.assertEqual(sum(1 for x in r["racers"] if "out" in x), 3)
        self.assertIn(r["end_prompt"], ["WHICH ONE ARE YOU?", "SPEND, SAVE, OR INVEST?"])  # finance comment trigger
        self.assertEqual(r["counter"]["unit"], "$")  # the bills pile, in dollars

    def test_rope_and_mountain_stories(self):
        rope, _, _ = sample("rope-climb-race")
        roles = [x["role"] for x in rope["race"]["racers"]]
        self.assertEqual(roles.count("surge"), 2)
        self.assertIn("rookie", roles)  # the winner pulls DAY 1 up
        mtn, _, _ = sample("mountain-climb-race")
        self.assertIn("false_peak", mtn["race"])
        self.assertEqual(mtn["race"]["racers"][-1]["role"], "falsepeak")  # right-hand route crosses the false peak
        self.assertEqual(next(x for x in mtn["race"]["racers"] if x.get("winner"))["role"], "comeback")


class RetentionStudyRuleTests(unittest.TestCase):
    """CLAUDE.md "Retention & creative study rules" (user, 2026-12-03)."""

    def test_a_plot_twist_at_least_every_6_seconds(self):
        for layout in rs.LAYOUTS:
            for k in range(12):
                r = sample(layout, k)[0]["race"]
                twists = sorted([x["out"] for x in r["racers"] if "out" in x] + [e["at"] for e in r.get("events", [])]
                                + [r["finish"], r["prompt_at"]] + ([r["false_peak"]] if r.get("false_peak") else []))
                gaps = [b - a for a, b in zip([0.0] + twists, twists)]
                self.assertLessEqual(max(gaps), 6.0 + 1e-9, (layout, k, twists))

    def test_every_race_has_a_fake_out(self):
        for layout in rs.LAYOUTS:
            r = sample(layout)[0]["race"]
            fake = any(x.get("role") in ("surge", "burnout", "falsepeak") for x in r["racers"]) or any(x.get("mystery") and x.get("winner") for x in r["racers"])
            self.assertTrue(fake, layout)

    def test_the_gate_rejects_a_slow_or_smooth_race(self):
        video = sample("rope-climb-race")[0]
        slow = json.loads(json.dumps(video))
        for x in slow["race"]["racers"]:
            if "out" in x:
                x["out"] += 2.5  # first crash at ~8 s: too long a quiet stretch
        res = rs.check(slow, [], gen.safety_failures)
        self.assertTrue(any("without a twist" in m for m in res["structure"]), res["structure"])
        smooth = json.loads(json.dumps(video))
        for x in smooth["race"]["racers"]:
            if x.get("role") in ("surge", "burnout"):
                x["role"] = "loser"
        self.assertTrue(any("fake-out" in m for m in rs.check(smooth, [], gen.safety_failures)["structure"]))

    def test_the_debate_prompt_is_one_clean_line(self):
        for prompts in rs.PROMPTS.values():
            for p in prompts:
                self.assertTrue(rs.card_lines(p, rs.PROMPT_MIN, lines=1), p)  # one line at the renderer's 56 px floor
        fx = read(f"{RACE_DIR}/fx.tsx")
        self.assertIn('whiteSpace: "nowrap"', fx[fx.index("export const EndPrompt"):fx.index("export const shakeAt")])


class CameraTests(unittest.TestCase):
    def test_camera_zooms_onto_every_fail_and_back_out_for_the_winner(self):
        video, _, _ = sample("barbell-elimination")
        r = video["race"]
        pos = [[250 + 180 * i, 1170] for i in range(4)]
        outs = sorted((x["out"], i) for i, x in enumerate(r["racers"]) if "out" in x)
        times = [0.0] + [t for t, _ in outs] + [r["finish"] + 0.15, r["seconds"] - 0.05]
        cams = camera(r, times, pos)
        self.assertAlmostEqual(cams[0]["z"], 1.0, places=2)  # frame 0: wide on all competitors
        for (t, i), c in zip(outs, cams[1:-2]):
            self.assertGreater(c["z"], 1.7, f"no close-up at the fail {t} s")
            self.assertLess(abs(c["x"] - max(540 / c["z"], min(1080 - 540 / c["z"], pos[i][0]))), 2)  # on the failing racer
        w = next(i for i, x in enumerate(r["racers"]) if x.get("winner"))
        self.assertGreater(cams[-2]["z"], 1.4)  # the finale: close on the winner
        self.assertLess(abs(cams[-2]["x"] - max(540 / cams[-2]["z"], min(1080 - 540 / cams[-2]["z"], pos[w][0]))), 2)
        self.assertLess(cams[-1]["z"], 1.05)  # … then back out wide for the debate prompt


class RotationAndSlotTests(unittest.TestCase):
    def test_slot_keys_are_4_hour_blocks(self):
        at = lambda h, m: dt.datetime(2026, 12, 3, h, m, tzinfo=dt.timezone.utc)
        self.assertEqual(rs.slot_key(at(0, 0)), "20261203-00")
        self.assertEqual(rs.slot_key(at(13, 59)), "20261203-12")
        self.assertEqual(rs.slot_key(at(23, 59)), "20261203-20")
        self.assertEqual({rs.slot_key(at(h, 7)) for h in range(24)}, {f"20261203-{h:02d}" for h in range(0, 24, 4)})

    def test_slot_gate_lets_each_slot_render_once(self):
        hist = {"used": [{"format": "race", "slot": "20261203-12", "video_id": "barbell-x-20261203-12", "source": "daily"}]}
        def go(slot, force=None):
            with tempfile.TemporaryDirectory() as tmp:
                out = Path(tmp) / "o"
                env_old = {k: os.environ.get(k) for k in ("GITHUB_OUTPUT", "FORCE", "GITHUB_STEP_SUMMARY")}
                os.environ["GITHUB_OUTPUT"] = str(out)
                os.environ.pop("GITHUB_STEP_SUMMARY", None)
                os.environ.pop("FORCE", None) if force is None else os.environ.__setitem__("FORCE", force)
                try:
                    import contextlib, io
                    with contextlib.redirect_stdout(io.StringIO()):
                        gen.cmd_made_slot(hist, slot)
                finally:
                    for k, v in env_old.items():
                        os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
                return out.read_text().strip()
        self.assertEqual(go("20261203-12"), "go=false")          # this slot is done
        self.assertEqual(go("20261203-16"), "go=true")           # the next slot renders
        self.assertEqual(go("20261203-12", "true"), "go=true")   # manual run with 'force'

    def test_30_slots_rotate_layouts_without_repeats(self):
        sim, last = [], None
        t0 = dt.datetime(2099, 1, 1, tzinfo=dt.timezone.utc)
        for k in range(30):
            slot = rs.slot_key(t0 + dt.timedelta(hours=4 * k))
            video, res, entry = gen.race_video(sim, slot)
            self.assertNotEqual(entry["layout"], last)  # never the same layout twice in a row
            self.assertNotIn(entry["key"], [h["key"] for h in sim])  # a cast never repeats
            if entry["winner"] != "???":
                self.assertNotIn(entry["winner"], [h["winner"] for h in sim[-rs.WINNER_WINDOW:]])  # 7-video cooldown
            self.assertTrue(video["id"].endswith(slot))  # one file name per slot
            sim.append(entry)
            last = entry["layout"]
        self.assertEqual({h["layout"] for h in sim}, set(rs.LAYOUTS))


class RaceMetadataTests(unittest.TestCase):
    def test_bet_titles_two_line_description_five_tags_and_pick_question(self):
        for layout in rs.LAYOUTS:
            for k in range(8):
                video, _, _ = sample(layout, k)
                m = video["upload_meta"]
                self.assertEqual(upload_meta.validate_race(m), [], m)
                self.assertTrue(m["title"].endswith(" #shorts") and len(m["title"]) < 65, m["title"])
                self.assertNotRegex(m["title"], r"!|\b(?:explained|problem|bias|theory)\b")
                lines = m["description"].split("\n")
                self.assertEqual(len(lines), 2)
                self.assertEqual(m["tags"][:3], ["shorts", "finance", "stickman"])  # 3 core + 2 scenario tags (audit, 2026-12-08)
                self.assertEqual(len(set(m["tags"])), 5)
                self.assertTrue(lines[1].endswith(" ".join("#" + t for t in m["tags"])))  # the hashtags = the tags, in order
                self.assertTrue(m["pinned_comment"].endswith("?"))
                self.assertRegex(m["pinned_comment"].lower(), r"spend|save|invest|money|paycheck|\$1,000")  # a money debate
                self.assertFalse(gen.race_safety_failures(" ".join([m["title"], m["description"], m["pinned_comment"]])), m)

    def test_licence_line_passes_the_drive_delivery(self):
        video, res, entry = sample("barbell-elimination")
        with tempfile.TemporaryDirectory() as tmp:
            old = (gen.REPORT, gen.LICENCE, gen.ROOT)
            env = {k: os.environ.pop(k, None) for k in ("GITHUB_OUTPUT", "GITHUB_STEP_SUMMARY")}  # never touch a real run page
            gen.REPORT, gen.LICENCE = Path(tmp) / "compliance.json", Path(tmp) / "voice-licence.txt"
            try:
                import contextlib, io
                gen.ROOT = Path(tmp)
                (Path(tmp) / "output").mkdir()
                with contextlib.redirect_stdout(io.StringIO()):
                    gen.write_race(video, gen.race_report(video, res, entry))
                lic = gen.LICENCE.read_text()
                sidecar = json.loads((Path(tmp) / "output" / f"{video['id']}.json").read_text())
            finally:
                gen.REPORT, gen.LICENCE, gen.ROOT = old
                for k, v in env.items():
                    if v is not None:
                        os.environ[k] = v
        # same check as apps-script/coachflow-drive-delivery.gs: ^<id> commercial:
        self.assertRegex(lic, rf"(?m)^{re.escape(video['id'])} commercial:no-voice$")
        self.assertIn("' commercial:'", read("apps-script/coachflow-drive-delivery.gs"))
        self.assertEqual(set(sidecar), {"title", "description", "tags", "pinned_comment"})


class RaceAudioTests(unittest.TestCase):
    def test_synth_track_is_exactly_the_video_length_and_loops_tight(self):
        aspec = importlib.util.spec_from_file_location("assets", ROOT / "scripts" / "generate-audio-assets.py")
        assets = importlib.util.module_from_spec(aspec)
        aspec.loader.exec_module(assets)
        import numpy as np
        x = assets.synthwave(12.3, seed=7, events=[4.0, 8.0])
        self.assertEqual(len(x), round(12.3 * assets.SR))
        win = assets.SR // 10
        rms = [float(np.sqrt(np.mean(x[i:i + win] ** 2))) for i in range(0, len(x) - win, win)]
        self.assertGreater(min(rms), 0.02)  # no dropout, no fade-in, no 0.5 s fade-out
        head, tail, mid = (float(np.sqrt(np.mean(a ** 2))) for a in (x[: assets.SR // 20], x[-assets.SR // 20 - 700:-700], x[5 * assets.SR:6 * assets.SR]))
        self.assertGreater(head, 0.5 * mid)  # the 0.00 s hit
        self.assertGreater(tail, 0.5 * mid)  # full level into the loop cut (only a 15 ms de-click at the very end)
        self.assertLess(float(np.abs(x[-5:]).max()), 0.05)
        for name in ("rep", "crash", "clank", "thunder"):
            self.assertTrue(hasattr(assets, {"rep": "rep_tick", "crash": "crash_thud", "clank": "clank", "thunder": "thunder"}[name]))


class MicroDramaTests(unittest.TestCase):
    """Micro-drama upgrade (user, 2026-12-03): strain, fail effects, payoffs, atmosphere, camera punch, energy."""

    def test_strain_builds_before_each_fail_and_stops_after(self):
        r = sample("barbell-elimination")[0]["race"]
        i = next(k for k, x in enumerate(r["racers"]) if "out" in x)
        out = round(r["racers"][i]["out"] * 30)
        js = (f"import('{(ROOT / RACE_DIR / 'spec.ts').as_uri()}').then((m) => {{ const r = {json.dumps(r)};"
              f" console.log(JSON.stringify([{out - 90}, {out - 30}, {out - 1}, {out + 5}].map((f) => m.strainOf(r, {i}, f)))); }});")
        res = subprocess.run(["node", "--experimental-strip-types", "--no-warnings", "-e", js], capture_output=True, text=True)
        self.assertEqual(res.returncode, 0, res.stderr)
        before, mid, last, after = json.loads(res.stdout.strip().splitlines()[-1])
        self.assertEqual(before, 0)
        self.assertTrue(0 < mid < last <= 1)
        self.assertEqual(after, 0)

    def test_every_layout_shows_strain_impacts_and_a_golden_winner(self):
        fx = read(f"{RACE_DIR}/fx.tsx")
        for name in ("export const Impact", "export const GoldenSpot", "strain = 0"):
            self.assertIn(name, fx)
        for f in ("Barbell", "Pullup", "Rope", "Mountain", "Escape"):
            src = read(f"{RACE_DIR}/{f}.tsx")
            self.assertIn("strain={strainOf(r, i, f)}", src, f)
            self.assertIn("<Impact", src, f)
            self.assertIn("<GoldenSpot", src, f)
            self.assertIn("impacts:", src, f)

    def test_camera_shake_is_subtle(self):
        fx = read(f"{RACE_DIR}/fx.tsx")
        shake = fx[fx.index("export const SHAKE"):]
        x, y, decay = map(float, re.search(r"SHAKE = \{ x: ([0-9.]+), y: ([0-9.]+), decay: ([0-9.]+) \}", shake).groups())
        self.assertTrue(3 <= max(x, y) and (x * x + y * y) ** 0.5 <= 5 + 1e-9, (x, y))  # a 3–5 px impact shake (user, 2026-12-04)
        self.assertEqual(decay, 12)
        self.assertIn("* SHAKE.x * k", shake)
        self.assertIn("* SHAKE.y * k", shake)

    def test_payoff_reactions_and_the_atmosphere_progression(self):
        r = sample("barbell-elimination")[0]["race"]
        reacts = [b for x in r["racers"] if not x.get("winner") for b in x.get("bubbles", [])]
        self.assertTrue(any(b["text"] == "HOW?!" and b["at"] >= r["finish"] for b in reacts), reacts)
        r = sample("pullup-bar-endurance")[0]["race"]
        self.assertIn(tuple(e["weather"] for e in r["events"]), rs.WEATHER)  # one of the escalating arcs (2026-12-04)
        burn = next(x for x in r["racers"] if x["role"] == "burnout")
        self.assertIn("HOW?!", [b["text"] for b in burn["bubbles"]])
        r = sample("mountain-climb-race")[0]["race"]
        self.assertTrue(any(b["text"] == "HOW?!" for x in r["racers"] for b in x.get("bubbles", [])))
        rope = read(f"{RACE_DIR}/Rope.tsx")
        self.assertIn("the winner pulls DAY 1 up", rope)

    def test_music_drives_harder_after_each_event(self):
        aspec = importlib.util.spec_from_file_location("assets", ROOT / "scripts" / "generate-audio-assets.py")
        assets = importlib.util.module_from_spec(aspec)
        aspec.loader.exec_module(assets)
        import numpy as np
        self.assertIn("g.integers(122, 132)", read("scripts/generate-audio-assets.py"))
        x = assets.synthwave(24.0, seed=11, events=[5.0, 10.0, 15.0, 20.0])
        rms = lambda a, b: float(np.sqrt(np.mean(x[int(a * assets.SR):int(b * assets.SR)] ** 2)))
        self.assertGreater(rms(16, 20), rms(1, 5))  # the last stretch is louder / denser than the opening


def node(module, body):
    """Runs `body` (JS, with the TS module bound to m and an Inter-metrics text measure bound to measure) and returns its JSON."""
    metrics = (ROOT / "src" / "templates" / "viral" / "inter-metrics.json").as_posix()
    js = (f"import('{(ROOT / RACE_DIR / module).as_uri()}').then(async (m) => {{ const fs = await import('node:fs');"
          f" const M = JSON.parse(fs.readFileSync('{metrics}', 'utf8'));"
          f" const measure = (s, size, tr = 1) => {{ const c = Array.from(s); return c.reduce((a, ch) => a + (M.widths[ch] ?? M.fallback), 0) * size + tr * Math.max(0, c.length - 1); }};"
          f" const out = (() => {{ {body} }})(); console.log(JSON.stringify(out)); }});")
    r = subprocess.run(["node", "--experimental-strip-types", "--no-warnings", "-e", js], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout.strip().splitlines()[-1])


# the racers' x positions per layout, as each layout file sets them (checked against the sources below)
LANES = {"barbell-elimination": "lanes(4, 190)", "pullup-bar-endurance": "lanes(3, 250)",
         "rope-climb-race": "lanes(n, n >= 5 ? 170 : 200)", "mountain-climb-race": "[210, 410, 620, 820] / [210, 410, 820]"}


def tag_xs(layout, n):
    if layout == "mountain-climb-race":
        return [210, 410, 620, 820] if n == 4 else [210, 410, 820]
    gap = {"barbell-elimination": 190, "pullup-bar-endurance": 250}.get(layout, 170 if n >= 5 else 200)
    return [520 + (k - (n - 1) / 2) * gap for k in range(n)]


class NineSixteenZoneTests(unittest.TestCase):
    """CLAUDE.md "9:16 eye-tracking layout" (user, 2026-12-03): Zone A y 200–380, Zone B 420–1280, Zone C 1300–1520,
    everything inside x 120–920, ≥ 20 px between labels / pills / HUD boxes, 2–4 word cards with a 0.28 em word gap."""

    def inside(self, b, top, bottom, what):
        self.assertGreaterEqual(b["y"], top - 0.01, what)
        self.assertLessEqual(b["y"] + b["h"], bottom + 0.01, what)
        self.assertGreaterEqual(b["x"], 120 - 0.01, what)
        self.assertLessEqual(b["x"] + b["w"], 920 + 0.01, what)

    def test_layout_sources_match_the_tested_lanes(self):
        self.assertIn("XS = lanes(4, 190)", read(f"{RACE_DIR}/Barbell.tsx"))
        self.assertIn("XS = lanes(3, 250)", read(f"{RACE_DIR}/Pullup.tsx"))
        self.assertIn("lanes(n, n >= 5 ? 170 : 200)", read(f"{RACE_DIR}/Rope.tsx"))
        mtn = read(f"{RACE_DIR}/Mountain.tsx")
        self.assertIn("const X = (x: number) => x - 20", mtn)
        self.assertTrue(all(f"[[{x}, 14" in mtn for x in (230, 430, 640, 840)))  # route starts 230 / 430 / 640 / 840 → −20

    def test_hud_cards_sit_in_their_zones_with_a_20_px_gap(self):
        for layout in rs.LAYOUTS:
            for k in range(6):
                r = sample(layout, k)[0]["race"]
                c = r.get("counter") or {"from": 1000, "to": 30000, "unit": "$"}
                lives = {"barbell-elimination": [f"${v:,} BILLS" for v in range(c["from"], c["to"] + 1, 1000)],
                         "pullup-bar-endurance": ["YEAR 1", "YEAR 30"]}.get(layout)
                if lives is None:
                    done = "ESCAPES" if layout == "escape-chase" else "WINS"
                    lives = [f"{x['name']} LEADS" for x in r["racers"] if x.get("role") != "rookie"] + [f"{x['name']} {done}" for x in r["racers"] if x.get("winner")]
                cards = [x["callout"] for x in r["racers"] if x.get("callout")]
                got = node("zones.ts", f"const lives = {json.dumps(lives)}; return {{ headers: lives.map((l) => m.headerLayout(l, {json.dumps(r['header'])}, measure)),"
                                       f" prompt: m.promptLayout({json.dumps(r['end_prompt'])}, measure), callouts: {json.dumps(cards)}.map((c) => m.calloutLayout(c, measure)),"
                                       f" jumps: {json.dumps([e['card'] for e in r.get('events', [])])}.map((c) => m.jumpLayout(c, measure)), band: m.JUMP_BAND }};")
                for h in got["headers"]:
                    self.assertTrue(h["live"]["fits"] and h["bet"]["fits"], (layout, h))
                    self.assertEqual((len(h["live"]["lines"]), len(h["bet"]["lines"])), (1, 1))
                    for b in h["boxes"]:
                        self.inside(b, 200, 380, (layout, "header", b))
                    live, bet = h["boxes"]
                    self.assertGreaterEqual(bet["y"] - (live["y"] + live["h"]), 20 - 0.01)  # live line ↔ bet
                p = got["prompt"]
                self.assertTrue(p["fits"] and len(p["lines"]) == 1 and p["size"] >= 56, p)
                self.inside(p["box"], 200, 380, (layout, "prompt"))
                for c in got["callouts"]:
                    self.assertTrue(c["fits"] and len(c["lines"]) <= 2 and c["size"] >= 60, c)
                    self.inside(c["box"], 1300, 1520, (layout, "callout", c))
                for j in got["jumps"]:
                    self.assertTrue(j["fits"] and len(j["lines"]) == 1, j)
                    self.inside(j["box"], 1300, 1520, (layout, "jump card"))
                b = got["band"]
                self.assertTrue(1300 <= b["top"] and b["top"] + b["height"] <= 1520, b)

    def test_stationary_scoreboard_fits_zone_a(self):
        for layout in ("barbell-elimination", "pullup-bar-endurance"):
            for k in range(12):
                r = sample(layout, k)[0]["race"]
                names = [x["name"] for x in r["racers"]]
                b = node("zones.ts", f"return m.boardLayout({json.dumps(r['header'])}, {json.dumps(names)}, measure);")
                self.assertTrue(b["title"]["fits"] and len(b["title"]["lines"]) == 1 and b["title"]["size"] >= 30, (layout, b["title"]))
                self.inside(b["box"], 200, 380, (layout, "scoreboard"))
                self.inside(b["titleBox"], 200, 262, (layout, "title"))
                for c in [b["hub"]] + b["cells"]:
                    self.inside(c, 240, 360, (layout, "cell", c))  # the scoreboard band (user: y 240–360)
                for c in b["cells"]:
                    self.assertTrue(c["fits"] and c["size"] >= 16, (layout, names, c))
                xs = [b["hub"]] + b["cells"]
                self.assertTrue(all(q["x"] - (p["x"] + p["w"]) >= 12 - 0.01 for p, q in zip(xs, xs[1:])))
                self.assertLessEqual(b["cells"][-1]["x"] + b["cells"][-1]["w"], 920 - 8 + 0.01)

    def test_head_pills_never_touch(self):
        import random
        rnd = random.Random(5)
        names = [n for v in rs.TRAITS.values() for n in v]
        for _ in range(60):
            pills = [{"name": rnd.choice(names), "x": rnd.uniform(160, 880), "headTop": rnd.uniform(500, 1100), "prio": rnd.randint(0, 3)} for _ in range(rnd.randint(2, 5))]
            got = node("zones.ts", f"const P = {json.dumps(pills)}.map((p) => ({{ ...p, w: m.pillWidth(p.name, '100%', measure) }}));"
                                   " const lift = m.stackPills(P); return P.map((p, i) => ({ x: p.x - p.w / 2, y: p.headTop - m.PILL.above - m.PILL_H - lift[i], w: p.w, h: m.PILL_H, lift: lift[i], prio: p.prio }));")
            for a in range(len(got)):
                self.assertGreaterEqual(got[a]["lift"], 0)
                for c in range(a + 1, len(got)):
                    A, C = got[a], got[c]
                    apart = max(C["x"] - (A["x"] + A["w"]), A["x"] - (C["x"] + C["w"]), C["y"] - (A["y"] + A["h"]), A["y"] - (C["y"] + C["h"]))
                    self.assertGreaterEqual(apart, 20 - 0.01, (pills, got))
            top = max(range(len(got)), key=lambda i: (got[i]["prio"], -i))
            self.assertEqual(got[top]["lift"], 0)  # the focal racer's pill keeps its spot right above the head

    def test_eased_pill_lifts_are_settled_and_hidden_pills_take_no_room(self):
        # finance test render (2026-12-04): averaged (eased) lifts put FIRST JOB's pill on COMPOUND's slot, and an off-screen
        # racer's clamped pill pushed the visible ones up. stackPills(pills, from) starts at the eased lifts, only moves up
        # and settles every touching pair; hidden pills get lift 0 and push nothing.
        import random
        rnd = random.Random(11)
        names = [n for v in rs.TRAITS.values() for n in v]
        for _ in range(40):
            pills = [{"name": rnd.choice(names), "x": rnd.uniform(160, 880), "headTop": rnd.uniform(500, 1100), "prio": rnd.randint(0, 3),
                      "hidden": rnd.random() < 0.25} for _ in range(rnd.randint(2, 5))]
            start = [rnd.uniform(0, 160) for _ in pills]
            got = node("zones.ts", f"const P = {json.dumps(pills)}.map((p) => ({{ ...p, w: m.pillWidth(p.name, '$12K', measure) }}));"
                                   f" const lift = m.stackPills(P, {json.dumps(start)}); return P.map((p, i) => ({{ x: p.x - p.w / 2, y: p.headTop - m.PILL.above - m.PILL_H - lift[i], w: p.w, h: m.PILL_H, lift: lift[i], hidden: !!p.hidden }}));")
            for a, A in enumerate(got):
                if A["hidden"]:
                    self.assertEqual(A["lift"], 0)
                    continue
                self.assertGreaterEqual(A["lift"], start[a] - 0.01)  # keeps the easing: never below where it started
                for C in got[a + 1:]:
                    if C["hidden"]:
                        continue
                    apart = max(C["x"] - (A["x"] + A["w"]), A["x"] - (C["x"] + C["w"]), C["y"] - (A["y"] + A["h"]), A["y"] - (C["y"] + C["h"]))
                    self.assertGreaterEqual(apart, 20 - 0.01, (pills, start, got))
        fx = read(f"{RACE_DIR}/fx.tsx").split("export const pillLifts", 1)[1].split("\n};", 1)[0]
        self.assertIn("zoneFade(cam", fx)            # off-screen pills are marked hidden
        self.assertIn("return stackPills(cur, ", fx)  # the eased lifts are settled before they are drawn
        for f in ("Rope.tsx", "Mountain.tsx", "Escape.tsx"):
            self.assertIn("hidden:", read(f"{RACE_DIR}/{f}").split("const pillIn", 1)[1].split("\n};", 1)[0], f)

    def test_cards_are_2_to_4_words_with_the_word_gap(self):
        for layout, heads in rs.HEADERS.items():
            for h in heads:
                self.assertTrue(2 <= len(h.split()) <= 4 and rs.card_lines(h, 36, lines=1), h)
        for prompts in rs.PROMPTS.values():
            for p in prompts:
                self.assertTrue(2 <= len(p.split()) <= 4 and rs.card_lines(p, rs.PROMPT_MIN, lines=1), p)
        zones = read(f"{RACE_DIR}/zones.ts")
        self.assertIn("export const WORD_GAP = 0.28", zones)
        self.assertIn("export const PAD = 20", zones)
        fx = read(f"{RACE_DIR}/fx.tsx")
        self.assertIn('gap: `${WORD_GAP}em`', fx)  # explicit word spacing on every HUD card
        self.assertIn('WebkitTextStroke: "1.5px rgba(0,0,0,0.55)"', fx)  # subtle dark stroke + drop shadow
        for name in ("Header", "Callout", "JumpCard", "EndPrompt"):
            part = fx.split(f"export const {name}", 1)[1].split("\n};", 1)[0]
            self.assertIn("<Words", part, name)

    def test_scene_is_framed_on_zone_b(self):
        spec_ts = read(f"{RACE_DIR}/spec.ts")
        self.assertIn("STAGE_MID = 850", spec_ts)  # the camera centres its subject on Zone B
        for f in ("Barbell", "Pullup"):  # stationary challenges: the wide shot is scene = screen
            self.assertIn("wide: () => ({ x: 540, y: STAGE_MID })", read(f"{RACE_DIR}/{f}.tsx"), f)
        for f in ("Rope", "Mountain", "Escape"):  # moving races: the wide shot follows the race (eased)
            self.assertIn("wide: (r, f) => glide(", read(f"{RACE_DIR}/{f}.tsx"), f)
        self.assertIn("export const GROUND = 1176", read(f"{RACE_DIR}/zones.ts"))


class AttentionResetTests(unittest.TestCase):
    """Zero-gap pacing (user, 2026-12-03): frame 0 mid-motion, a pattern reset every 2–4 s and around 40 % / 80 %."""

    def test_a_reset_at_least_every_4_seconds_and_at_40_and_80_percent(self):
        for layout in rs.LAYOUTS:
            for k in range(12):
                r = sample(layout, k)[0]["race"]
                self.assertLessEqual(rs.attention_gap(r), rs.RESET_GAP + 1e-9, (layout, k, rs.attention_moments(r)))
                for mark in rs.MARKS:
                    self.assertTrue(any(abs(a - mark * r["seconds"]) <= rs.MARK_TOL for a in rs.attention_moments(r)), (layout, k, mark))
                self.assertLessEqual(r["resets"][0]["at"], 2.0)  # the opening tease push-in
                lead = r["racers"][r["resets"][0]["focus"]]
                self.assertTrue(lead.get("mystery") or lead.get("role") in ("surge", "burnout", "falsepeak"), (layout, lead))

    def test_the_gate_rejects_a_flat_stretch(self):
        video = sample("pullup-bar-endurance")[0]
        flat = json.loads(json.dumps(video))
        flat["race"]["resets"] = flat["race"]["resets"][:1]
        flat["race"]["events"] = []  # no time jumps …
        late = max((x for x in flat["race"]["racers"] if "out" in x), key=lambda x: x["out"])
        late["out"] = round(late["out"] + 2.0, 1)  # … and a late second fail: a stretch of > 4 s without a reset
        res = rs.check(flat, [], gen.safety_failures)
        self.assertTrue(any("attention reset" in m for m in res["structure"]), res["structure"])

    def test_the_camera_pushes_in_on_each_reset(self):
        for layout in rs.LAYOUTS:
            r = sample(layout, 1)[0]["race"]
            pos = [[tag_xs(layout, len(r["racers"]))[i], 900] for i in range(len(r["racers"]))]
            for st in r["resets"]:
                c = camera(r, [st["at"] + 0.9], pos, wide=(540, 850))[0]
                self.assertGreater(c["z"], 1.18 if layout in rs.MOVING else 1.25, (layout, st))
                self.assertLess(abs(c["x"] - max(540 / c["z"], min(1080 - 540 / c["z"], pos[st["focus"]][0]))), 2)

    def test_one_neon_focus_per_beat(self):
        for layout in rs.LAYOUTS:
            r = sample(layout, 2)[0]["race"]
            outs = sorted((x["out"], i) for i, x in enumerate(r["racers"]) if "out" in x)
            w = next(i for i, x in enumerate(r["racers"]) if x.get("winner"))
            got = node("spec.ts", f"const r = {json.dumps(r)}; return [30, ...{json.dumps([round(t * 30) - 20 for t, _ in outs])}, {round(r['finish'] * 30) + 10}].map((f) => m.focusAt(r, f));")
            self.assertEqual(got[0], {"i": r["resets"][0]["focus"], "accent": "cyan"})  # the opening tease
            for (t, i), g in zip(outs, got[1:-1]):
                self.assertEqual(g, {"i": i, "accent": "crimson"}, (layout, t))  # the racer about to fail
            self.assertEqual(got[-1], {"i": w, "accent": "gold"})  # the winner


class VisualMasteryTests(unittest.TestCase):
    """60 fps, single-focus colour, film grain, spring pops (user, 2026-12-03 — new videos only)."""

    def test_60_fps_h264_bt709_yuv420p(self):
        spec_ts = read(f"{RACE_DIR}/spec.ts")
        self.assertIn("export const FPS = 60;", spec_ts)
        self.assertIn("export const TICK = 30;", spec_ts)  # beats authored in 1/30 s ticks, sampled at 60 fps
        self.assertIn("export const videoFps", read("src/timing.ts"))
        root = read("src/Root.tsx")
        self.assertIn("fps={videoFps(v)}", root)
        self.assertIn("fps: videoFps(props.video)", root)
        render = read("scripts/render-all.mjs")
        for opt in ('codec: "h264"', 'colorSpace: "bt709"', 'pixelFormat: "yuv420p"'):
            self.assertIn(opt, render)
        self.assertIn("const f = (frame * TICK) / fps", read(f"{RACE_DIR}/RaceStudio.tsx"))

    def test_off_white_text_and_three_neon_accents(self):
        self.assertIn('export const OFF_WHITE = "#F4F4F6"', read(f"{RACE_DIR}/zones.ts"))
        spec_ts = read(f"{RACE_DIR}/spec.ts")
        for rgb in ('gold: "250, 204, 21"', 'cyan: "56, 189, 248"', 'crimson: "239, 68, 68"'):  # #FACC15 #38BDF8 #EF4444
            self.assertIn(rgb, spec_ts)
        fx = read(f"{RACE_DIR}/fx.tsx")
        # no faded grey labels: every text is crisp off-white (or dark on the white speech bubble); the only faint
        # white text left is the huge wall numeral (≥ 80 px at ≤ 10 % — background texture, not a label)
        for f in ("fx", "Barbell", "Pullup", "Rope", "Mountain", "Escape"):
            for tag in re.findall(r"<text\b[^>]*>", read(f"{RACE_DIR}/{f}.tsx"), re.S):
                fill = re.search(r"fill=(\{[^}]+\}|\"[^\"]+\")", tag).group(1)
                op = re.search(r"opacity=\{([0-9.]+)\}", tag)
                size = re.search(r"fontSize=\{([0-9.]+)\}", tag)
                faint_numeral = fill == '"#fff"' and op and float(op.group(1)) <= 0.1 and size and float(size.group(1)) >= 80
                self.assertTrue(fill in ("{OFF_WHITE}", '"#111"') or faint_numeral, (f, tag[:120]))
        for name in ("Tag", "Count", "Bubble"):
            part = fx.split(f"export const {name}", 1)[1].split("\n};", 1)[0]
            self.assertIn("OFF_WHITE", part, name)
        for f in ("Barbell", "Pullup", "Rope", "Mountain", "Escape"):
            self.assertIn("focusAt(r, f)", read(f"{RACE_DIR}/{f}.tsx"), f)

    def test_grain_rim_glow_and_spring_pops(self):
        fx = read(f"{RACE_DIR}/fx.tsx")
        grain = float(re.search(r"export const GRAIN = ([0-9.]+)", fx).group(1))
        self.assertTrue(0.03 <= grain <= 0.04, grain)  # subtle 3–4 % film grain
        self.assertIn("<Grain />", read(f"{RACE_DIR}/RaceStudio.tsx"))
        self.assertIn("drop-shadow(0 0 ${P(9 * j.s * glow)}px", fx)  # soft outer rim glow on every racer
        self.assertIn("spring({ frame: t, fps: TICK, config })", fx)  # snappy spring pops
        self.assertIn("livePop", fx.split("export const Header", 1)[1].split("\n};", 1)[0])
        self.assertIn("popAge", fx.split("export const Count", 1)[1].split("\n};", 1)[0])
        for f in ("Barbell", "Pullup", "Rope", "Mountain"):
            self.assertIn("milestone:", read(f"{RACE_DIR}/{f}.tsx"), f)


class RaceCompositionTests(unittest.TestCase):
    def test_no_brand_end_card_and_a_debate_prompt_to_the_last_frame(self):
        for f in Path(ROOT / RACE_DIR).glob("*.ts*"):
            txt = f.read_text(encoding="utf-8")
            self.assertNotIn("COACHFLOW", txt, f.name)
            self.assertNotRegex(txt.upper(), r"FOLLOW\s+FOR\s+MORE", f.name)
            self.assertNotIn("EndCard", txt, f.name)
        studio = read(f"{RACE_DIR}/RaceStudio.tsx")
        self.assertIn("<EndPrompt text={r.end_prompt} at={long ? promptAt - PROMPT_LEAD : promptAt} />", studio)  # daily: at prompt_at
        self.assertNotRegex(read(f"{RACE_DIR}/fx.tsx").split("export const EndPrompt", 1)[1].split("};", 1)[0], r"until|f >")

    def test_frame_0_shows_the_bet_competitors_and_live_counters(self):
        fx = read(f"{RACE_DIR}/fx.tsx")
        header = fx.split("export const Header", 1)[1].split("};", 1)[0]
        self.assertNotIn("spring", header)  # the bet header is fully on screen at frame 0 (hidden only by the end prompt)
        self.assertIn("opacity: 1 - hide", header)
        for name in ("Rope", "Mountain", "Escape"):  # moving: a live counter in every racer's head pill
            self.assertRegex(read(f"{RACE_DIR}/{name}.tsx"), r"<HeadPill [^>]*value=", name)
        for name in ("Barbell", "Pullup"):  # stationary: the live hub + a live counter per racer in the scoreboard
            self.assertIn("board: (r, f) =>", read(f"{RACE_DIR}/{name}.tsx"), name)
        self.assertIn("r.racers.map((x, i)", read(f"{RACE_DIR}/Barbell.tsx"))  # every lifter drawn from frame 0
        studio = read(f"{RACE_DIR}/RaceStudio.tsx")
        self.assertIn("MUSIC_FADE_IN = 0", studio)  # no fade-in: the synth hits at 0.00 s
        self.assertIn('OPEN_HIT = { name: "deep-hit", at: 0', studio)

    def test_workflow_every_4_hours_without_a_voice_key(self):
        wf = read(".github/workflows/daily-forever-render.yml")
        self.assertIn('cron: "0 */4 * * *"', wf)
        self.assertIn('cron: "41 */4 * * *"', wf)  # backup inside the same slot (late / dropped :00 runs)
        self.assertIn("everyMinutes(CHECK_EVERY_MINUTES)", read("apps-script/coachflow-drive-delivery.gs"))
        self.assertIn("--made-slot-check", wf)
        self.assertIn("if: steps.pick.outputs.voiced == 'true'", wf)  # no ElevenLabs for race videos
        self.assertIn("python scripts/generate-audio-assets.py --race", wf)
        self.assertEqual(wf.count("ref: ${{ github.ref_name }}"), 2)
        self.assertIn('git pull --rebase --autostash -q origin "$GITHUB_REF_NAME"', wf)


class CreativeDirectorTests(unittest.TestCase):
    """Creative Director upgrades (user, 2026-12-04 — new videos only): scoreboard / head labels, camera follow + 1.30–1.35×
    fail push-ins, signature props, the underdog twist, the escape-chase layout, a 0.00 s hit, 0.3 s music drops on time
    jumps, an ≤ 1.0 s end prompt and an 18–26 s tight loop."""

    def test_labels_ride_above_heads_or_sit_in_the_scoreboard_never_on_the_floor(self):
        for f in ("Barbell", "Pullup", "Rope", "Mountain", "Escape"):
            src = read(f"{RACE_DIR}/{f}.tsx")
            self.assertNotIn("<Tag ", src, f)  # no bottom-floor labels anywhere
            self.assertNotIn("tagPlan(", src, f)
            if f in ("Barbell", "Pullup"):
                self.assertIn("board: (r, f) =>", src, f)
            else:
                self.assertIn("<HeadPill", src, f)
                self.assertIn("pillLifts(", src, f)
        studio = read(f"{RACE_DIR}/RaceStudio.tsx")
        self.assertIn("{board ? <Scoreboard", studio)
        self.assertIn("rowTop: 262, rowBottom: 358", read(f"{RACE_DIR}/zones.ts"))

    def test_moving_races_follow_and_push_in_130_to_135_on_each_fail(self):
        style = node("spec.ts", "return m.CAM_STYLE;")
        for layout in rs.MOVING:
            self.assertTrue(1.30 <= style[layout]["close"] <= 1.35, (layout, style[layout]))
            self.assertLess(style[layout]["win"], style[layout]["close"])  # pulls back for the winner
        for layout in ("barbell-elimination", "pullup-bar-endurance"):
            self.assertEqual(style[layout]["close"], 1.85)
        for layout in rs.MOVING:
            r = sample(layout, 3)[0]["race"]
            n = len(r["racers"])
            pos = [[300 + 100 * i, 900] for i in range(n)]
            outs = sorted((x["out"], i) for i, x in enumerate(r["racers"]) if "out" in x)
            cams = camera(r, [t for t, _ in outs] + [r["finish"] + 0.4, r["seconds"] - 0.05], pos, wide=(540, 850))
            for (t, i), c in zip(outs, cams):
                self.assertTrue(1.30 <= c["z"] <= 1.36, (layout, t, c))
                self.assertLess(abs(c["x"] - max(540 / c["z"], min(1080 - 540 / c["z"], pos[i][0]))), 2)
            self.assertLess(cams[-2]["z"], 1.3)
            self.assertLess(cams[-1]["z"], 1.15)
        # the follow shot: the camera tracks a moving wide target (here a target that climbs 300 px)
        r = sample("rope-climb-race", 3)[0]["race"]
        js = (f"import('{(ROOT / RACE_DIR / 'spec.ts').as_uri()}').then((m) => {{ const r = {json.dumps(r)};"
              " const out = [15, 75].map((f) => m.cameraAt(r, f, () => ({ x: 540, y: 900 }), (t) => ({ x: 540, y: 1000 - t * 2 })).y);"
              " const g = [90, 100, 110].map((f) => m.glide((t) => ({ x: 0, y: t > 100 ? 500 : 0 }), f).y); console.log(JSON.stringify([out, g])); });")
        res = subprocess.run(["node", "--experimental-strip-types", "--no-warnings", "-e", js], capture_output=True, text=True)
        (y0, y1), g = json.loads(res.stdout.strip().splitlines()[-1])
        self.assertGreater(y0 - y1, 50)  # follows the target up (120 px of target travel, eased)
        self.assertTrue(0 < g[0] < g[1] < g[2] < 500, g)  # a target that jumps 500 px glides over ~1.6 s instead of cutting

    def test_signature_props(self):
        props = node("spec.ts", "return m.PROPS;")
        # Stickman Finance (2026-12-04): leaking red coins / debt chain / green-gold aura / crown + briefcase
        self.assertEqual(props["SPENDER"], "coins")
        self.assertEqual(props["DEBT"], "chain")
        self.assertEqual((props["INVESTOR"], props["COMPOUND"]), ("goldaura", "goldaura"))
        self.assertEqual(props["1%"], "tycoon")
        self.assertTrue(set(props) <= set(rs.COLORS), set(props) - set(rs.COLORS))  # only finance names carry props
        race = {"racers": [{"name": "SPENDER", "out": 10}, {"name": "INVESTOR", "out": 5}]}
        rage = node("spec.ts", f"const r = {json.dumps(race)}; return [0, 150, 240, 299, 301].map((f) => m.rageOf(r, 0, f)).concat([m.rageOf(r, 1, 100)]);")
        self.assertAlmostEqual(rage[0], 0.3)  # a faint signature aura from frame 0
        self.assertTrue(rage[1] < rage[2] < rage[3] <= 1, rage)  # building before the burnout
        self.assertEqual(rage[4], 0)  # gone after it
        self.assertEqual(rage[5], 0)  # only on the aura / coin-leak traits
        fx = read(f"{RACE_DIR}/fx.tsx")
        for part in ("export const Crown", "export const Headband", "const Sparks", 'prop === "crown"', 'prop === "headband"', "auraK > 0.02 && <Sparks",
                     "export const LeakCoins", "export const DebtChain", "export const GoldSparkle", "export const Briefcase",
                     'prop === "coins"', 'prop === "chain"', 'prop === "goldaura"', 'prop === "tycoon"'):
            self.assertIn(part, fx)
        self.assertIn('rage * rage * 0.8', fx)  # the aura also makes the limbs tremble
        for f in ("Barbell", "Pullup", "Rope", "Mountain", "Escape"):
            self.assertIn("prop={propOf(x.name)} rage={rageOf(r, i, f)}", read(f"{RACE_DIR}/{f}.tsx"), f)

    def test_underdog_twist(self):
        for layout in rs.UNDERDOG:
            for k in range(6):
                r = sample(layout, k)[0]["race"]
                self.assertEqual(r.get("twist"), "underdog")
                taunts = [b for x in r["racers"] if not x.get("winner") for b in x.get("bubbles", []) if b["text"] in rs.TAUNTS]
                self.assertTrue(taunts and min(b["at"] for b in taunts) <= 1.0, (layout, taunts))
        video = sample("rope-climb-race")[0]
        bad = json.loads(json.dumps(video))
        for x in bad["race"]["racers"]:
            x["bubbles"] = [b for b in x.get("bubbles", []) if b["text"] not in rs.TAUNTS]
        self.assertTrue(any("underdog" in m for m in rs.check(bad, [], gen.safety_failures)["structure"]))
        self.assertIn('if (x.winner && r.twist === "underdog") return 0.03', read(f"{RACE_DIR}/Rope.tsx"))  # last on the ropes
        self.assertIn("steady: 1.2", read(f"{RACE_DIR}/Pullup.tsx"))  # fewest reps at frame 0

    def test_escape_chase_layout(self):
        self.assertIn("escape-chase", rs.LAYOUTS)
        self.assertIn('"escape-chase"', read(f"{RACE_DIR}/spec.ts").split("RACE_LAYOUTS", 1)[1].split(";", 1)[0])
        self.assertIn('"escape-chase": escape', read(f"{RACE_DIR}/RaceStudio.tsx"))
        for k in range(8):
            video, res, _ = sample("escape-chase", k)
            r = video["race"]
            self.assertEqual(sorted(x["role"] for x in r["racers"]), ["burnout", "caught", "comeback", "surge"])
            self.assertIn(r["header"], (*rs.HEADERS["escape-chase"],
                                    *(h.replace("{H}", rs.HAZARDS[r["hazard"]]) for h in rs.HAZARD_HEADERS)))
            self.assertTrue(video["id"].startswith("escape-"))
        src = read(f"{RACE_DIR}/Escape.tsx")
        for part in ("const Wave", "EXIT", "engulfAt", "world: exitWorld", "ESCAPES"):
            self.assertIn(part, src)

    def test_music_drops_out_before_each_time_jump_and_slams_back(self):
        aspec = importlib.util.spec_from_file_location("assets", ROOT / "scripts" / "generate-audio-assets.py")
        assets = importlib.util.module_from_spec(aspec)
        aspec.loader.exec_module(assets)
        import numpy as np
        self.assertEqual(assets.JUMP_GAP, 0.3)
        jumps = [3.6, 9.0, 14.2]
        x = assets.synthwave(19.6, seed=3, events=[3.6, 6.0, 9.0, 11.6, 14.2, 16.8], jumps=jumps)
        rms = lambda a, b: float(np.sqrt(np.mean(x[int(a * assets.SR):int(b * assets.SR)] ** 2)))
        for j in jumps:
            self.assertLess(rms(j - 0.27, j - 0.02), 0.01, j)  # 0.3 s of silence …
            self.assertGreater(rms(j, j + 0.3), rms(j - 0.9, j - 0.35), j)  # … then it slams back in, harder
        self.assertGreater(rms(15, 17), rms(1, 3))  # the higher-energy layer after the jumps
        races = {"events": [{"at": 3.6}, {"at": 9.0}], "racers": [], "finish": 16}
        self.assertEqual(assets.race_jumps(races), [3.6, 9.0])
        self.assertIn('{ name: "sub-drop", at: fr(e.at)', read(f"{RACE_DIR}/Pullup.tsx"))

    def test_tight_loop_prompt_under_a_second(self):
        studio = read(f"{RACE_DIR}/RaceStudio.tsx")
        self.assertIn("END_FADE_S = 0.05", studio)
        self.assertEqual((rs.SECONDS, rs.PROMPT_HOLD), ((18.0, 23.0), 0.9))
        video = sample("barbell-elimination")[0]
        slow = json.loads(json.dumps(video))
        slow["race"]["seconds"] = round(slow["race"]["prompt_at"] + 1.5, 1)
        self.assertTrue(any("end prompt holds" in m for m in rs.check(slow, [], gen.safety_failures)["structure"]))


class ElevenLabsMusicRotationTests(unittest.TestCase):
    """On-demand ElevenLabs music (user, 2026-12-04): public/audio/race-track-1..4.mp3 are generated only by hand
    (scripts/generate-elevenlabs-music.py / the manual "ElevenLabs music tracks" workflow); the 4-hour runs rotate across
    them with 0 credits, a 0.5 s fade and the 0.3 s time-jump gaps, and fall back to the procedural synth when missing."""

    def cache(self, root, tracks, licence="commercial:starter", sfx=()):
        (root / "public" / "audio").mkdir(parents=True); (root / "public" / "sfx").mkdir(parents=True)
        for t in tracks:
            (root / "public" / "audio" / t).write_bytes(b"x")
        for n in sfx:
            (root / "public" / "sfx" / f"{n}.mp3").write_bytes(b"x")
        (root / "public" / "audio" / "race-tracks.json").write_text(json.dumps(
            {"tracks": [{"file": t, "licence": licence} for t in tracks], "sfx": [{"file": f"{n}.mp3", "licence": licence} for n in sfx]}))

    def test_only_licensed_files_that_exist_are_rotated(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            self.assertEqual(rs.cached_tracks(root), [])  # nothing cached → procedural
            self.cache(root, ["race-track-1.mp3", "race-track-3.mp3"], sfx=["eleven-impact"])
            self.assertEqual(rs.cached_tracks(root), ["race-track-1.mp3", "race-track-3.mp3"])
            self.assertEqual(rs.cached_sfx(root), {"impact": "eleven-impact"})
        with tempfile.TemporaryDirectory() as d:
            self.cache(Path(d), ["race-track-1.mp3"], licence="free")
            self.assertEqual(rs.cached_tracks(Path(d)), [])  # a track without a commercial licence is never used

    def test_rotation_is_least_recently_used_and_never_back_to_back(self):
        tracks = rs.MUSIC_TRACKS
        self.assertEqual(tracks, ["race-track-1.mp3", "race-track-2.mp3", "race-track-3.mp3", "race-track-4.mp3"])
        races, picked = [], []
        for _ in range(12):
            t = rs.pick_track(races, tracks)
            picked.append(t); races.append({"music": t})
        self.assertEqual(picked[:4], tracks)  # every track before any repeats
        self.assertTrue(all(a != b for a, b in zip(picked, picked[1:])))
        self.assertEqual(rs.pick_track([{"music": "race-track-1.mp3"}], ["race-track-1.mp3"]), "race-track-1.mp3")  # only one left
        self.assertIsNone(rs.pick_track(races, []))

    def test_the_daily_pick_uses_the_cache_or_the_synth(self):
        v, res, e = gen.race_video([], "20990102-00", ["pullup-bar-endurance"], tracks=["race-track-2.mp3"], sfx_pack={"impact": "eleven-impact"})
        self.assertEqual((v["audio"], v["race"]["music"]["track"], e["music"]), ("race-track-2.mp3",) * 3)
        self.assertEqual(v["race"]["sfx_pack"], {"impact": "eleven-impact"})
        v, res, e = gen.race_video([], "20990102-00", ["pullup-bar-endurance"], tracks=[], sfx_pack={})
        self.assertEqual(v["audio"], f"race/{v['id']}.mp3")
        self.assertNotIn("track", v["race"]["music"])
        self.assertNotIn("sfx_pack", v["race"])
        self.assertEqual(e["music"], "procedural")

    def test_a_missing_track_falls_back_to_the_synth_at_render_time(self):
        aspec = importlib.util.spec_from_file_location("assets_fb", ROOT / "scripts" / "generate-audio-assets.py")
        assets = importlib.util.module_from_spec(aspec)
        aspec.loader.exec_module(assets)
        v = gen.race_video([], "20990102-04", ["rope-climb-race"], tracks=["race-track-4.mp3"], sfx_pack={"impact": "no-such-sfx"})[0]
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            (root / "s.json").write_text(json.dumps({"videos": [v]}))
            saved = []
            assets.ROOT = str(root)
            assets.save = lambda x, path, *a: saved.append(path)
            assets.race_music("s.json")
            out = json.loads((root / "s.json").read_text())["videos"][0]
        self.assertEqual(out["audio"], f"race/{v['id']}.mp3")
        self.assertNotIn("track", out["race"]["music"])
        self.assertNotIn("sfx_pack", out["race"])
        self.assertEqual(saved, [f"public/audio/race/{v['id']}.mp3"])

    def test_scheduled_runs_never_call_elevenlabs(self):
        daily = read(".github/workflows/daily-forever-render.yml")
        self.assertNotIn("generate-elevenlabs-music", daily)
        steps = daily.split("      - name: ")
        with_key = [st for st in steps if "ELEVENLABS_API_KEY" in st]
        self.assertEqual(len(with_key), 1)  # only the voiced-format narrator step, skipped for race videos
        self.assertIn("if: steps.pick.outputs.voiced == 'true'", with_key[0])
        music = read(".github/workflows/elevenlabs-music.yml")
        on = music.split("\non:", 1)[1].split("\npermissions:", 1)[0]
        self.assertIn("workflow_dispatch:", on)
        for trigger in ("schedule", "push:", "pull_request", "workflow_run"):
            self.assertNotIn(trigger, on)  # on demand only
        self.assertIn("generate-elevenlabs-music.py", music)
        # without a key the script makes no request and exits cleanly
        env = {k: v for k, v in os.environ.items() if k != "ELEVENLABS_API_KEY"}
        res = subprocess.run([sys.executable, str(ROOT / "scripts" / "generate-elevenlabs-music.py")], capture_output=True, text=True, env=env)
        self.assertEqual(res.returncode, 0, res.stderr)
        self.assertIn("not set", res.stdout)

    def test_the_mix_fades_and_gaps_the_cached_track(self):
        studio = read(f"{RACE_DIR}/RaceStudio.tsx")
        self.assertIn("MUSIC_FADE_S = 0.5, JUMP_GAP_S = 0.3", studio)
        self.assertIn("musicVolume(r, t, durationInFrames, fps)", studio)
        self.assertIn("packSfx(r,", studio)
        render = read("scripts/render-all.mjs")
        self.assertIn("alimiter=limit=${limit.toFixed(3)}", render)  # AAC peaks stay ≤ -1 dBFS …
        self.assertIn("let set = { limit: 0.63, gain: 0 }", render)  # … from a -4 dBFS ceiling, re-mastered while loudness or peak is off
        self.assertIn("inSpec(m)", render)
        self.assertIn("atrim=start=${PAD_S}", render)  # the lookahead pad is trimmed off again
        script = read("scripts/generate-elevenlabs-music.py")
        for part in ('"force_instrumental": True', "music_length_ms", "check_licence", "TARGET_LUFS = -10.0", "race-track-4.mp3"):
            self.assertIn(part, script)


class MotionPriorityTests(unittest.TestCase):
    """48 h YouTube Studio data (user, 2026-12-04): motion races held 56–58 % vs the barbell's 44 % → ~75 % motion races,
    the barbell at most 1 in 6, a moving frame 0 on the barbell, 18–23 s runtime."""

    def run_slots(self, n, history=()):
        races = [dict(h) for h in history]
        for _ in range(n):
            races.append({"layout": rs.layout_order(races)[0]})
        return [h["layout"] for h in races[len(history):]]

    def test_three_in_four_slots_are_motion_races(self):
        for start in ([], [{"layout": "barbell-elimination"}], [{"layout": "rope-climb-race"}] * 3, [{"layout": l} for l in rs.LAYOUTS]):
            seq = self.run_slots(48, start)
            moving = sum(l in rs.MOVING for l in seq) / len(seq)
            self.assertGreaterEqual(moving, 0.74, (start, seq))
            self.assertTrue(all(a != b for a, b in zip(seq, seq[1:])))  # never the same layout twice in a row
            full = [h["layout"] for h in start] + seq
            for k in range(len(full) - 5):
                self.assertLessEqual(full[k:k + 6].count("barbell-elimination"), 1 if k >= len(start) else 2, full[k:k + 6])
            for k in range(len(seq) - 3):
                self.assertLessEqual(sum(l not in rs.MOVING for l in seq[k:k + 4]), 1)  # one stationary challenge per 4 at most
            self.assertTrue({"rope-climb-race", "mountain-climb-race", "escape-chase"} <= set(seq[:4]) | set(seq[4:8]))

    def test_quota_breakers_are_only_a_fallback(self):
        order = rs.layout_order([{"layout": "barbell-elimination"}])
        self.assertNotEqual(order[0], "barbell-elimination")
        self.assertNotIn("barbell-elimination", order)  # never back-to-back, not even as a fallback
        self.assertEqual(set(order[:3]), set(rs.MOVING))
        self.assertEqual(order[-1], "pullup-bar-endurance")

    def test_daily_pick_uses_the_priority_order(self):
        src = read("scripts/auto-generate-daily.py")
        self.assertIn("race_studio.layout_order(races)", src)
        self.assertEqual((rs.STATIONARY_GAP, rs.BARBELL_GAP), (3, 5))

    def test_barbell_frame_0_is_a_moving_bar_drop(self):
        src = read(f"{RACE_DIR}/Barbell.tsx")
        for part in ("export const openDip", "const dip = openDip(i, f)", "- 34 * dip", "+ 0.75 * dip", "openCatchTick(1)", 'name: "clank", at: openCatchTick(i)'):
            self.assertIn(part, src)
        # evaluate the dip curve (pure maths) with Node
        body = src[src.index("export const OPEN_REP"):src.index("export const openCatchTick")]
        js = ("const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)); const easeOut=(t)=>1-Math.pow(1-clamp(t),3); const TICK=30;"
              + body.replace("export const", "const").replace(" as const", "")
              + "; console.log(JSON.stringify([0,1,2,3].map((i)=>[0,3,6,9,15,24,45].map((f)=>openDip(i,f)))));")
        js = re.sub(r"\(i: number, f: number\)", "(i, f)", js)
        res = subprocess.run(["node", "-e", js], capture_output=True, text=True)
        dips = json.loads(res.stdout)
        for i, d in enumerate(dips):
            self.assertGreater(d[0], 0.02, (i, d))  # mid-drop on frame 0 — every lifter
            self.assertGreater(abs(d[1] - d[0]) + abs(d[2] - d[1]), 0.05, (i, d))  # visibly moving in the first 0.2 s
            self.assertLess(d[-1], 0.05, (i, d))  # back at lockout by 1.5 s
        self.assertNotEqual(dips[0][2], dips[3][2])  # staggered: the drop ripples across the lifters


class EndlessVarietyTests(unittest.TestCase):
    """User, 2026-12-04: the generator must never stop with "out of topics" at 6 videos a day. Race videos never read the
    static topic pool; they cast from trait libraries × a visible variant (weight ladder / weather arc / hazard), and when
    every fresh cast is used they fall back to casts not seen for REPEAT_WINDOW videos, then to any cast that passes."""

    def setUp(self):
        self.saved = {k: getattr(rs, k) for k in ("TRAITS", "COUNTERS", "WEATHER", "HAZARDS", "REPEAT_WINDOW")}

    def tearDown(self):
        for k, v in self.saved.items():
            setattr(rs, k, v)

    def _simulate(self, n, start="20990101-00"):
        sim, t = [], dt.datetime.strptime(start, "%Y%m%d-%H").replace(tzinfo=dt.timezone.utc)
        for k in range(n):
            got = gen.race_video(sim, rs.slot_key(t + dt.timedelta(hours=4 * k)), tracks=[], sfx_pack={})
            self.assertIsNotNone(got, f"the generator stopped at slot {k}")
            video, res, entry = got
            self.assertTrue(gen.passed(res), res)
            sim.append(entry)
        return sim

    def test_never_stops_when_every_cast_is_used(self):
        # a tiny library: 1 cast per layout (barbell 1, pull-up 1, rope 1, mountain 1, escape 1), one variant each
        rs.TRAITS = {"loser": ["DEBT", "POOR", "BROKE"], "surge": ["RICH", "FLEX"], "burnout": ["SPENDER"], "quitter": ["IMPULSE"],
                     "winner": ["INVESTOR"], "rookie": ["SAVER"]}
        rs.COUNTERS, rs.WEATHER, rs.HAZARDS, rs.REPEAT_WINDOW = [(1000, 24000)], [("clear", "rain", "snow")], {"fire": "INFLATION"}, 6
        sim = self._simulate(40)
        modes = [h["variety"] for h in sim]
        self.assertEqual(modes[0], "fresh")
        self.assertIn("rotate", modes)  # an old cast comes back once it is out of the last REPEAT_WINDOW videos
        self.assertTrue(all(a["layout"] != b["layout"] for a, b in zip(sim, sim[1:])))  # the layout still never repeats

    def test_fresh_casts_first_and_fresh_seeds_unchanged(self):
        sim = self._simulate(30)
        self.assertTrue(all(h["variety"] == "fresh" for h in sim))
        keys = [h["key"] for h in sim]
        self.assertEqual(len(keys), len(set(keys)))
        mode, layout, seed = next(gen._race_attempts("20990101-00", ["rope-climb-race"], 0))
        self.assertEqual((mode, seed), ("fresh", gen.zlib.crc32(b"20990101-00:rope-climb-race:0")))  # same video as before

    def test_variant_is_part_of_the_cast_key(self):
        esc = sample("escape-chase")[2]["key"]
        self.assertRegex(esc, r"^escape-chase:.+\|(fire|flood|toxic|sand)$")
        self.assertRegex(sample("barbell-elimination")[2]["key"], r"\|\d+-\d+usd$")
        self.assertRegex(sample("pullup-bar-endurance")[2]["key"], r"\|\w+-\w+-\w+$")
        self.assertNotIn("|", sample("rope-climb-race")[2]["key"])
        base = esc.split("|")[0]
        self.assertTrue(rs.cast_used(esc, {base}))  # history from before variants blocks every variant of that cast
        self.assertFalse(rs.cast_used(base + "|flood", {base + "|fire"}))

    def test_check_modes(self):
        video, _, entry = sample("escape-chase")
        old = dict(entry, layout="rope-climb-race", winner="?")  # same cast + hazard; winner cooldown not in play
        hist = [old] + [{"format": "race", "layout": "rope-climb-race", "key": f"x{i}", "winner": "?"} for i in range(3)]
        hist[-1]["layout"] = "mountain-climb-race"
        for h in hist:
            h["format"] = "race"
        bad = lambda mode: rs.check(video, hist, gen.safety_failures, mode)["inauthentic_content"]
        self.assertTrue(bad("fresh"))
        rs.REPEAT_WINDOW = 2
        self.assertFalse(bad("rotate"))  # used 4 videos ago, outside a window of 2
        rs.REPEAT_WINDOW = 10
        self.assertTrue(bad("rotate"))
        self.assertFalse(bad("reuse"))
        self.assertTrue(bad("nonsense"))

    def test_every_hazard_and_weather_arc_renders(self):
        esc = read(f"{RACE_DIR}/Escape.tsx")
        for hz, word in rs.HAZARDS.items():
            self.assertRegex(esc, rf"\b{hz}: \{{ stops")
            for h in rs.HAZARD_HEADERS:
                text = h.replace("{H}", word)
                self.assertTrue(2 <= len(text.split()) <= 4 and rs.card_lines(text, 36, lines=1), text)
            self.assertFalse(gen.race_safety_failures(f"Who Outruns {word.title()}? {word.lower()} swallows the slow ones"))
            self.assertIn(f'{hz}: "{word}"', esc)  # the same money word is written on the wave
        kinds = set(re.search(r'export type Weather = ([^;]+);', read(f"{RACE_DIR}/spec.ts")).group(1).replace('"', "").split(" | "))
        for arc in rs.WEATHER:
            self.assertEqual(len(arc), 3)
            self.assertLessEqual(set(arc), kinds)
        self.assertEqual(len(set(rs.WEATHER)), len(rs.WEATHER))

    def test_capacity_lasts_years(self):
        from itertools import combinations
        T = rs.TRAITS
        barbell = sum(1 for c in combinations(T["loser"], 3) if all(rs.board_fits(n, 4) for n in c)) * len(rs.COUNTERS)
        pullup = len({(q, b, w) for q in T["quitter"] for b in T["burnout"] for w in T["winner"] if len({q, b, w}) == 3}) * len(rs.WEATHER)
        escape = len({frozenset(x) for x in ((c, b, s, w) for c in T["loser"] for b in T["burnout"] for s in T["surge"] for w in T["winner"])
                      if len(x) == 4}) * len(rs.HAZARDS)
        per_year = 6 * 365
        self.assertGreater(pullup / (per_year / 8), 10)  # pull-up ≈ 1 in 8 videos → > 10 years of fresh casts
        self.assertGreater(barbell / (per_year / 8), 50)
        self.assertGreater(escape / (per_year / 4), 50)

    def test_head_pills_stack_after_the_column_clamp(self):
        # a pill pushed in from the frame edge (HeadPill's column clamp) is stacked where it is drawn, so it never covers a neighbour
        fx = read(f"{RACE_DIR}/fx.tsx")
        self.assertIn("const dx = pillShift(cam, x, w);", fx)
        self.assertIn("p.x + pillShift(cam, p.x, p.w)", fx)
        for f in ("Rope.tsx", "Mountain.tsx", "Escape.tsx"):
            self.assertRegex(read(f"{RACE_DIR}/{f}"), r"pillLifts\(.+, f, (useCam\(\)|cam)\)", f)

    def test_variants_do_not_repeat_back_to_back(self):
        sim = self._simulate(60)
        for lay in ("escape-chase", "pullup-bar-endurance", "barbell-elimination"):
            vs = [h["key"].split("|")[1] for h in sim if h["layout"] == lay]
            self.assertTrue(all(a != b for a, b in zip(vs, vs[1:])), (lay, vs))


class StickmanFinanceTests(unittest.TestCase):
    """High-RPM "Stickman Finance" conversion (user, 2026-12-04): finance cast, dollar / year counters, props, SEO, history."""

    def test_finance_cast_covers_the_requested_tiers(self):
        names = {n for v in rs.TRAITS.values() for n in v}
        for n in ("SPENDER", "DEBT", "IMPULSE", "SAVER", "HUSTLER", "INVESTOR", "COMPOUND", "POOR", "RICH", "1%"):
            self.assertIn(n, names)
        self.assertLessEqual({"INVESTOR", "COMPOUND", "1%"}, set(rs.TRAITS["winner"]))
        for old in ("FEAR", "EGO", "DISCIPLINE", "GRIT", "MOTIVATION", "DAY 1", "OBSESSION"):
            self.assertNotIn(old, rs.COLORS)
        self.assertTrue(all(len(n) <= 13 for n in rs.COLORS))

    def test_finance_callouts_and_counters(self):
        calls = {c for v in rs.CALLOUTS.values() for c in v}
        for c in ("BOUGHT A CAR", "INFLATION HIT", "BROKE AGAIN"):
            self.assertIn(c, calls)
        self.assertIn("COMPOUNDING", rs.BUBBLES["winner"])
        self.assertTrue(all(a % 1000 == 0 and b % 1000 == 0 and a < b for a, b in rs.COUNTERS))
        self.assertEqual(rs.YEARS, (5, 10, 30))
        money = node("money.ts", "return { c: [0, 1000, 9999, 12500, 250000, 1000000, 1250000, 12000000].map((v) => m.cash(v)),"
                                 " full: m.cash(24000, false), w: [0, 0.5, 1].map((p) => Math.round(m.netWorth(p))) };")
        self.assertEqual(money["c"], ["$0", "$1,000", "$9,999", "$12K", "$250K", "$1M", "$1.2M", "$12M"])
        self.assertEqual(money["full"], "$24,000")
        self.assertEqual(money["w"], [1000, 31623, 1000000])  # $1,000 → $1,000,000 up the climb

    def test_finance_taunts_and_rescue_bubbles(self):
        # user, 2026-12-04: no mindset leftovers — the early leader taunts with money ("EASY MONEY", "PAYDAY!", "CASH FLOW!")
        # and the rescued DAY 1 racer says "TEACH ME!" / "INVESTING NOW!" / "DEBT FREE!" as the rope winner pulls it up
        self.assertEqual(rs.TAUNTS, ("EASY MONEY", "PAYDAY!", "CASH FLOW!"))
        self.assertEqual(rs.BUBBLES["rookie"], ["TEACH ME!", "INVESTING NOW!", "DEBT FREE!"])
        lines = [*rs.TAUNTS, *(b for v in rs.BUBBLES.values() for b in v)]
        for old in ("TOO SLOW", "MENTOR"):
            self.assertFalse([b for b in lines if old in b.upper()], old)
        seen = set()
        for layout in rs.UNDERDOG:
            for k in range(8):
                video = sample(layout, k)[0]
                r = video["race"]
                taunts = [b for x in r["racers"] if not x.get("winner") for b in x.get("bubbles", []) if b["text"] in rs.TAUNTS]
                self.assertTrue(taunts and min(b["at"] for b in taunts) <= 1.0, (layout, k))
                self.assertEqual(len({b["text"] for b in taunts}), len(taunts), (layout, k))  # two taunters, two different lines
                seen |= {b["text"] for b in taunts}
                if layout == "rope-climb-race":
                    rookie = next(x for x in r["racers"] if x.get("role") == "rookie")
                    self.assertIn(rookie["bubbles"][0]["text"], rs.BUBBLES["rookie"])
                bad = {k2: v for k2, v in rs.check(video, [], gen.race_safety_failures).items() if v}
                self.assertFalse(bad, (layout, k, bad))  # every line fits its bubble and passes the finance safety gate
        self.assertEqual(seen, set(rs.TAUNTS))  # each taunt turns up across the casts

    def test_rescued_racer_keeps_its_own_net_worth(self):
        # user, 2026-12-04: when the rope winner pulls DAY 1 up, DAY 1's pill keeps its own earned value (+25 % over the pull)
        # instead of riding the rope to $1M — only the winner reaches $1M
        got = node("money.ts", "const own = m.netWorth(0.08 + 0.92 * 0.3);"
                               " return { own, k0: m.rescuedWorth(own, 0), k5: m.rescuedWorth(own, 0.5), k1: m.rescuedWorth(own, 1),"
                               " over: m.rescuedWorth(own, 3), bump: m.RESCUE_BUMP, top: m.TOP_CASH };")
        self.assertAlmostEqual(got["k0"], got["own"])
        self.assertAlmostEqual(got["k1"], got["own"] * got["bump"])
        self.assertAlmostEqual(got["over"], got["k1"])  # the pull progress is clamped
        self.assertTrue(got["own"] < got["k5"] < got["k1"] < got["top"] / 50, got)  # a small bump, nowhere near $1M
        rope = read(f"{RACE_DIR}/Rope.tsx")
        self.assertIn('if (r.racers[i].role !== "rookie") return netWorth(pctAt(r, i, f) / 100);', rope)  # the winner still hits $1M
        self.assertIn("rescuedWorth(netWorth(pctAt(r, i, Math.min(f, start)) / 100)", rope)  # frozen as the pull starts
        self.assertIn("cash(stepped(worthAt(r, i, f)))", rope)
        self.assertIn("popAgeOf((t) => popKey(r, i, t), f)", rope)  # no 25 % pops on the way up the rope

    def test_layouts_show_dollars_and_years(self):
        self.assertIn("isCash(r) ? `${shownLabel(r, f)} BILLS`", read(f"{RACE_DIR}/Barbell.tsx"))
        pull = read(f"{RACE_DIR}/Pullup.tsx")
        self.assertIn('isYears(r) ? "YEAR" : "DAY"', pull)
        self.assertIn("cash(worthAt(r, i, f))", pull)
        self.assertIn("worthOf(r, i, f)", read(f"{RACE_DIR}/Rope.tsx"))
        self.assertIn("cash(stepped(netWorth(", read(f"{RACE_DIR}/Mountain.tsx"))
        self.assertIn("WAVE_WORD[hazard]", read(f"{RACE_DIR}/Escape.tsx"))
        self.assertEqual(set(rs.HAZARDS.values()), {"INFLATION", "BILLS", "DEBT", "TAXES"})

    def test_every_video_ends_on_a_finance_question(self):
        for layout in rs.LAYOUTS:
            for k in range(4):
                r = sample(layout, k)[0]["race"]
                self.assertIn(r["end_prompt"], ("WHICH ONE ARE YOU?", "SPEND, SAVE, OR INVEST?"))
                self.assertAlmostEqual(r["seconds"] - r["prompt_at"], rs.PROMPT_HOLD)  # held 0.9 s, then the loop to frame 0
                self.assertTrue(rs.TARGET_SECONDS[0] <= r["seconds"] <= rs.TARGET_SECONDS[1], (layout, r["seconds"]))  # 19–20 s

    def test_titles_lead_with_dollar_stakes_and_the_3_way_contrast(self):
        # user, 2026-12-04: bias the titles toward concrete dollar stakes ("$1,000 vs $1M") next to the 3-way archetype
        # contrast, and only with amounts the video shows (honest metadata, no promised returns)
        both = {}
        for layout in rs.LAYOUTS:
            hits = 0
            for k in range(12):
                video = sample(layout, k)[0]
                t = video["upload_meta"]["title"]
                self.assertTrue(len(t) < 65 and t.endswith(" #shorts"), t)
                self.assertNotRegex(t.lower(), r"/ ?mo\b|per month|a month|a year|/ ?yr\b")  # no monthly / yearly amounts
                amounts = rs.AMOUNT.findall(t)
                self.assertTrue(set(amounts) <= rs.title_amounts(video["race"]), (t, rs.title_amounts(video["race"])))
                hits += bool(amounts) and t.count(" vs ") >= 2
            both[layout] = hits / 12
        for layout, share in both.items():  # escape keeps half its titles on the hazard ("Who Outruns Inflation?")
            self.assertGreaterEqual(share, 0.25 if layout == "escape-chase" else 0.75, both)
        self.assertGreaterEqual(sum(both.values()) / len(both), 0.7, both)

    def test_title_amounts_must_be_on_screen(self):
        video = sample("pullup-bar-endurance")[0]
        self.assertFalse(rs.check(video, [], gen.race_safety_failures)["honest_metadata"])
        for bad in ("Saver vs Spender vs Investor: $100/mo vs $1M", "Saver vs Spender vs Investor: $1 vs $1,000"):
            video["seo_title"] = bad  # amounts no pull-up shows
            self.assertTrue(rs.check(video, [], gen.race_safety_failures)["honest_metadata"], bad)
        self.assertEqual(rs.title_amounts({"layout": "barbell-elimination", "counter": {"from": 3000, "to": 24000}}), {"$3,000", "$24,000"})
        self.assertEqual(rs.title_amounts({"layout": "escape-chase"}), {"$0"})
        self.assertEqual(rs.AMOUNT.findall("A vs B: $1,000 vs $1M, $24,000 and $0"), ["$1,000", "$1M", "$24,000", "$0"])

    def test_descriptions_and_pins_only_name_amounts_the_video_shows(self):
        # the "$1,000 test" pin belongs to the $1,000 → $1M climbs, never to the bills pile (barbell) or the escape
        for layout in rs.LAYOUTS:
            pins = rs.pins_for(layout)
            self.assertEqual(any("$1,000" in p for p in pins), layout in rs.NET_WORTH, (layout, pins))
            self.assertTrue(set(pins) <= set(rs.PINS) and len(pins) >= 4, pins)
            for k in range(12):
                video = sample(layout, k)[0]
                shown = rs.title_amounts(video["race"])
                for text in (video["upload_meta"]["description"], video["upload_meta"]["pinned_comment"]):
                    self.assertTrue(set(rs.AMOUNT.findall(text)) <= shown, (layout, text, shown))
        video = next(v for v in (sample("barbell-elimination", k)[0] for k in range(12)) if v["race"]["counter"]["from"] != 1000)
        self.assertFalse(rs.check(video, [], gen.race_safety_failures)["honest_metadata"])
        video["pinned_comment"] = "Who did you pick to win the $1,000 test?"  # a barbell shows only its bills pile, not $1,000
        self.assertTrue(rs.check(video, [], gen.race_safety_failures)["honest_metadata"])

    def test_race_safety_allows_amounts_but_not_promises(self):
        self.assertFalse(gen.race_safety_failures("Poor vs Rich vs 1%: $1,000 Test"))
        for bad in ("Get rich quick", "guaranteed returns", "Passive income in 30 days", "buy crypto now", "earn $500 a day", "Become a millionaire"):
            self.assertTrue(gen.race_safety_failures(bad), bad)
        self.assertIsNot(gen.RACE_UNSAFE["financial-promise"], gen.UNSAFE["financial-promise"])  # the voiced format keeps its own rule

    def test_history_starts_fresh(self):
        # the finance history started empty on 2026-12-04 (the template's mindset entries were cleared); since then only the
        # daily runs add to it, so every entry is a finance race from 2026-12-04 on, cast only from the finance trait library
        used = json.loads(read("history/used-topics.json"))["used"]
        names = {n for v in rs.TRAITS.values() for n in v} | {"???"}
        for e in used:
            self.assertIn(e.get("layout"), rs.LAYOUTS, e)
            self.assertGreaterEqual(e.get("date", ""), "2026-12-04", e)
            self.assertLessEqual(set(e["key"].split(":", 1)[1].split("|", 1)[0].split("+")), names, e)

    def test_no_youtube_upload_in_actions(self):
        for wf in (ROOT / ".github" / "workflows").glob("*.yml"):
            self.assertNotRegex(wf.read_text(encoding="utf-8").lower(), r"youtube\.googleapis|upload-youtube|videos\.insert", wf.name)


# ── Stickman Finance audit fixes + the 66 s narrated Status Trap fixture (owner, 2026-12-08) ─────────────────────────
import status_trap as st  # noqa: E402


class FinanceAuditFixTests(unittest.TestCase):
    def test_alias_names_never_share_a_cast(self):
        # 2026-12-08 audit: HUSTLER + SIDE HUSTLE appeared together in one 3-way mountain cast
        for pair in (["HUSTLER", "SIDE HUSTLE"], ["BIG SALARY", "PAYCHECK"], ["hustler", " side   hustle "], ["RAISE", "PROMOTION"]):
            self.assertIsNotNone(rs.alias_clash(pair + ["COMPOUND"]), pair)
        for ok in (["HUSTLER", "BIG SALARY", "COMPOUND"], ["SAVER", "INVESTOR", "PAYCHECK"], ["NEW CAR", "USED CAR", "LEASE", "ONE PERCENT"]):
            self.assertIsNone(rs.alias_clash(ok), ok)
        for layout in rs.LAYOUTS:
            for k in range(25):
                video, _, _ = sample(layout, k)
                self.assertIsNone(rs.alias_clash([x["name"] for x in video["race"]["racers"]]), video["id"])
        video, _, _ = sample("mountain-climb-race")
        bad = json.loads(json.dumps(video))
        bad["race"]["racers"][0]["name"], bad["race"]["racers"][1]["name"] = "HUSTLER", "SIDE HUSTLE"
        self.assertTrue(rs.check(bad, [], gen.race_safety_failures)["inauthentic_content"])

    def test_title_cast_is_the_rendered_cast(self):
        for layout in rs.LAYOUTS:
            for k in range(8):
                video, _, _ = sample(layout, k)
                head = video["seo_title"].split(":")[0]
                names = {rs.title_case(x["name"]) for x in video["race"]["racers"]} | {"???"}
                if " vs " in head:
                    self.assertTrue(all(p.strip() in names for p in head.split(" vs ")), (head, names))
        video, _, _ = sample("rope-climb-race")
        bad = dict(video, seo_title="Lottery vs Windfall vs Compound: $1,000 vs $1M")
        if not {"LOTTERY", "WINDFALL", "COMPOUND"} <= {x["name"] for x in video["race"]["racers"]}:
            self.assertTrue(rs.check(bad, [], gen.race_safety_failures)["honest_metadata"])

    def test_escape_hook_verb_agrees_with_the_hazard(self):
        want = {"INFLATION": "inflation swallows", "BILLS": "bills swallow", "DEBT": "debt swallows", "TAXES": "taxes swallow"}
        for haz, phrase in want.items():
            _, hook, _, _ = rs.seo("escape-chase", {"S": "FLEX", "B": "OVERTIME", "W": "COMPOUND", "C": "BROKE", "HAZ": haz}, __import__("random").Random(1))
            self.assertIn(f"while {phrase} the slow ones", hook)
        self.assertNotIn("taxes swallows", " ".join(rs.HOOKS.values()))

    def test_scenario_tags_rotate_and_match_the_hashtags(self):
        flood = {"layout": "escape-chase", "hazard": "flood", "racers": [{"name": "A"}]}
        sand = {"layout": "escape-chase", "hazard": "sand", "racers": [{"name": "A"}]}
        self.assertEqual(rs.scenario_tags(flood), ["shorts", "finance", "stickman", "bills", "budgeting"])
        self.assertEqual(rs.scenario_tags(sand), ["shorts", "finance", "stickman", "taxes", "budgeting"])
        self.assertEqual(st.build(st.CAR)["upload_meta"]["tags"], ["shorts", "finance", "stickman", "carpayments", "carbudget"])
        seen = set()
        for layout in rs.LAYOUTS:
            for k in range(10):
                video, _, _ = sample(layout, k)
                m = video["upload_meta"]
                self.assertEqual(set(m), {"title", "description", "tags", "pinned_comment"})  # the 4-key sidecar schema
                self.assertEqual(m["tags"][:3], ["shorts", "finance", "stickman"])
                self.assertEqual(len(set(m["tags"])), 5)
                self.assertTrue(m["description"].split("\n")[1].endswith(" ".join("#" + t for t in m["tags"])))
                seen.add(tuple(m["tags"]))
        self.assertGreaterEqual(len(seen), 6)  # no more one tag set on every sidecar
        m = st.build(st.CAR)["upload_meta"]
        for bad in (dict(m, tags=["shorts", "finance", "personalfinance", "moneymindset", "stickman"]),
                    dict(m, tags=["shorts", "finance", "stickman", "carpayments", "carpayments"]),
                    dict(m, description=m["description"].replace("#carbudget", "#cars"))):
            self.assertTrue(upload_meta.validate_race(bad), bad)


class StatusTrapLongFormatTests(unittest.TestCase):
    def setUp(self):
        self.video = st.build(st.CAR)
        self.r = self.video["race"]

    def test_car_fixture_passes_its_own_long_format_gate(self):
        res = st.gate(self.video)
        self.assertFalse({k: v for k, v in res.items() if v}, res)
        r = self.r
        self.assertEqual((r["seconds"], r["finish"], r["prompt_at"], r["format"]), (66.0, 60.0, 65.1, "long"))
        self.assertEqual([x["name"] for x in r["racers"]], ["NEW CAR", "USED CAR", "LEASE", "ONE PERCENT"])
        self.assertEqual(r["racers"][1].get("winner"), True)
        self.assertEqual(sorted((x["out"], x["name"], x["callout"]) for x in r["racers"] if "out" in x),
                         [(15.0, "LEASE", "FEE STACKS"), (31.0, "ONE PERCENT", "PAYMENT PILES UP"), (47.0, "NEW CAR", "PAYMENT TOO HEAVY")])
        self.assertEqual(r["narration"][0]["at"], 0.25)  # the first word at 0.25 s
        self.assertEqual(r["narration"][-1]["end"], 64.9)  # the voice ends by 64.9 s: 65.1–66.0 stays clear for the prompt + loop
        self.assertLessEqual(rs.attention_gap(r), rs.RESET_GAP)  # a framing change at least every 4 s
        self.assertEqual(self.video["upload_meta"]["title"], "New Car vs Used Car vs Lease vs One Percent #shorts")
        for x in r["racers"]:  # every rendered name is in the title
            self.assertIn(rs.title_case(x["name"]), self.video["upload_meta"]["title"])
        self.assertEqual(self.video["voice"], "mock")
        self.assertEqual(json.dumps(st.build(st.CAR), sort_keys=True), json.dumps(self.video, sort_keys=True))  # deterministic

    def test_long_format_rules_are_isolated_from_the_daily_gate(self):
        self.assertEqual(rs.SECONDS, (18.0, 23.0))  # the daily gate is unchanged
        daily, res, _ = sample("barbell-elimination")
        self.assertTrue(gen.passed(res))
        self.assertNotIn("format", daily["race"])
        self.assertFalse(daily["race"].get("narration") or daily["race"].get("inserts"))
        self.assertEqual(daily["voice"], "none")
        # a daily-length video cannot borrow narration or inserts …
        talk = json.loads(json.dumps(daily))
        talk["race"]["narration"] = self.r["narration"][:1]
        self.assertTrue(any("no voiceover" in m for m in rs.check(talk, [], gen.race_safety_failures)["structure"]))
        ins = json.loads(json.dumps(daily))
        ins["race"]["inserts"] = [{"at": 3.0, "racer": 0, "kind": "plate"}]
        self.assertTrue(any("long-format" in m for m in rs.check(ins, [], gen.race_safety_failures)["structure"]))
        # … and a long video is held to 60–120 s, a real narration track and its own pacing
        short = json.loads(json.dumps(self.video))
        short["race"]["seconds"] = 22.0
        self.assertTrue(any("long format" in m for m in rs.check(short, [], gen.race_safety_failures)["structure"]))
        mute = json.loads(json.dumps(self.video))
        mute["voice"] = "none"
        self.assertTrue(any("narrated" in m for m in rs.check(mute, [], gen.race_safety_failures)["structure"]))
        late = json.loads(json.dumps(self.video))
        late["race"]["narration"][-1]["end"] = 65.5
        self.assertTrue(any("must end by" in m for m in rs.check(late, [], gen.race_safety_failures)["structure"]))
        fast = json.loads(json.dumps(self.video))
        fast["race"]["narration"][0]["end"] = 2.0
        self.assertTrue(any("words/s" in m for m in rs.check(fast, [], gen.race_safety_failures)["structure"]))
        flat = json.loads(json.dumps(self.video))
        flat["race"]["inserts"] = []
        self.assertTrue(any("without a twist" in m for m in rs.check(flat, [], gen.race_safety_failures)["structure"]))
        # plan_resets keeps its 4 gap-filling passes for the daily videos
        self.assertIn("def plan_resets(r, lead, seed=(), rounds=4):", (ROOT / "scripts" / "race_studio.py").read_text(encoding="utf-8"))

    def test_codex_qa_opening_lead_crosses_over_at_the_reversal(self):
        # Codex QA (2026-12-08): the opening line says the newest car leads — the board has to agree at 0.25 s and 6.75 s,
        # then cross over to USED CAR at the reversal (35.2–42 s), before NEW CAR racks at 47 s
        race = json.dumps(self.r)
        got = node("spec.ts", f"const r = {race}; const T = 30;"
                   " const grip = (i, s) => { const x = r.racers[i];"
                   "   if (x.out === undefined) return 90 - 52 * Math.pow(Math.min(1, s / r.finish), 1.2);"
                   "   const lead = m.isLongLead(r, i), g0 = lead ? m.LEAD_GRIP : [88, 82, 85, 79][i % 4];"
                   "   return s >= x.out ? 0 : g0 * (1 - Math.pow(Math.min(1, s / x.out), lead ? m.LEAD_POW : 1.6)); };"
                   " let cross = null; for (let s = 0; s < 47; s += 0.05) if (cross === null && grip(1, s) > grip(0, s)) cross = s;"
                   " return { a: [grip(0, 0.25), grip(1, 0.25)], b: [grip(0, 6.75), grip(1, 6.75)], cross,"
                   "   others: [0.25, 6.75].map((s) => Math.max(grip(2, s), grip(3, s))), lead: r.racers.map((_, i) => m.isLongLead(r, i)) };")
        self.assertEqual(got["lead"], [True, False, False, False])
        for new, used in (got["a"], got["b"]):
            self.assertGreaterEqual(new - used, 5)  # a readable lead (whole % on the board)
        self.assertTrue(all(o < 98 - 5 for o in got["others"]))
        self.assertTrue(35.2 <= got["cross"] <= 42.0, got["cross"])
        bb = read(f"{RACE_DIR}/Barbell.tsx")
        self.assertIn("lead ? LEAD_GRIP : [88, 82, 85, 79][i % 4]", bb)
        self.assertIn("lead ? LEAD_POW : 1.6", bb)
        daily, _, _ = sample("barbell-elimination")  # the daily board is unchanged
        self.assertFalse(node("spec.ts", f"const r = {json.dumps(daily['race'])}; return r.racers.some((_, i) => m.isLongLead(r, i));"))

    def test_codex_qa_caption_mask_and_clean_prompt_hold(self):
        race = json.dumps(self.r)
        got = node("spec.ts", f"const r = {race}; const T = 30, p = Math.round(r.prompt_at * T);"
                   " const mask = (s) => m.captionMask(r, s * T);"
                   " return { fails: [15, 31, 47].map((o) => [mask(o - 0.2), mask(o + 0.07), mask(o + 0.6), mask(o + 1.2)]),"
                   "   quiet: [mask(5), mask(24), mask(40), mask(58), mask(65.5)],"
                   "   hud: [m.hudHide(true, p - m.PROMPT_LEAD - m.HUD_FADE, p), m.hudHide(true, p - m.PROMPT_LEAD, p), m.hudHide(true, p, p)],"
                   "   daily: [m.hudHide(false, p, p), m.hudHide(false, p + 4, p), m.captionMask({ ...r, format: undefined }, 15.07 * T)],"
                   "   top: m.CAPTION_MASK_TOP, lead: m.PROMPT_LEAD };")
        for k in got["fails"]:  # solid from just before the callout's entrance through its hold
            self.assertTrue(all(v == 1 for v in k), k)
        self.assertEqual(got["quiet"], [0, 0, 0, 0, 0])  # no mask outside the fail beats
        self.assertEqual(got["top"], 1280)  # 20 px above the Zone C callout band (y 1300)
        self.assertEqual(got["hud"], [0, 1, 1])  # the HUD is gone before the prompt pops in …
        self.assertLessEqual(got["lead"], 6)  # … ≤ 0.2 s ahead of prompt_at, so the line reads alone from prompt_at to the end
        self.assertEqual(got["daily"], [0, 1, 0])  # daily videos keep their old ending and have no mask
        studio = read(f"{RACE_DIR}/RaceStudio.tsx")
        self.assertIn("at={long ? promptAt - PROMPT_LEAD : promptAt}", studio)
        self.assertIn("mask > 0 &&", studio)

    def test_codex_qa_used_car_keeps_its_stack_and_does_a_full_rep(self):
        # Codex QA of b26e6e3: the 49–54.7 s cue says USED CAR still lifts the stack it started with and does another rep —
        # in the long format a bar only gets heavier from the bill plates that land on it, and the rep insert is a full dip-and-press
        bb = read(f"{RACE_DIR}/Barbell.tsx")
        self.assertIn('const baseLoad = (r: RaceSpec, f: number) => (r.format === "long" ? plateAt(r, 0) : plateAt(r, f));', bb)
        self.assertIn("const plate = baseLoad(r, f),", bb)  # every bar on screen
        self.assertIn("floor = GROUND - baseLoad(r, out) - FEE_GROW * feesOf(r, i, out),", bb)  # a dropped bar rests on its own plates
        self.assertIn("export const REP_LEN = 30;", bb)
        self.assertIn("0.5 - 0.5 * Math.cos(2 * Math.PI * u)", bb)  # down to the chin and back up, ending on the insert tick
        self.assertIn("lerp(10 - 6 * win, 130, rep)", bb)  # the elbows bend, hands stay on the bar
        used = [x for x in self.r["inserts"] if x["racer"] == 1]
        # USED CAR gets no bill plate: one steady rep beside NEW CAR's short ones (43.6 s), then the payoff rep (53.5 s)
        self.assertEqual([(x["at"], x["kind"]) for x in used], [(43.6, "rep"), (53.5, "rep")])
        # the payoff rep's 1 s cycle (52.5–53.5 s) lies inside the cue that announces it and clear of every fail and the finish
        cue = next(c for c in self.r["narration"] if c["at"] <= 53.0 <= c["end"])
        self.assertIn("rep", cue["text"])
        self.assertTrue(all(abs(x.get("out", 99) - 53.0) > 4 for x in self.r["racers"]) and self.r["finish"] - 53.5 >= 4)

    def test_codex_qa_mid_video_beats_read_on_mute(self):
        # Codex QA of 97efcc4: ONE PERCENT stalls at shoulder height at 27 s; at 42–46 s NEW CAR's reps get visibly shorter
        # while USED CAR does one steady rep; the name at the start of a line stays clear over the impact under it
        ins = [(x["at"], x["racer"], x["kind"]) for x in self.r["inserts"]]
        self.assertIn((27.0, 3, "stall"), ins)
        shorts = [x["at"] for x in self.r["inserts"] if x["kind"] == "short"]
        self.assertEqual(shorts, [43.0, 44.95, 45.8])
        self.assertTrue(all(42.0 <= t <= 46.75 for t in shorts) and (44.0, 0, "plate") in ins and self.r["racers"][0]["out"] == 47.0)
        self.assertIn((43.6, 1, "rep"), ins)
        bb = read(f"{RACE_DIR}/Barbell.tsx")
        self.assertIn("SHORT_DEPTHS = [0.55, 0.38, 0.22]", bb)  # each later short attempt is shallower
        self.assertIn("STALL_ARM = 56, STALL_ELBOW = 136", bb)  # a fixed shoulder rack, held until the fail
        self.assertIn("lerp(lerp(158 - 16 * strain", bb)
        # no push-in onto the 42–46 s comparison: it has to read in the wide shot, without zoom
        self.assertFalse([x for x in self.r["resets"] if 40.0 <= x["at"] <= 46.0])
        got = node("spec.ts", "const r = { format: 'long', narration: [{ at: 14.7 }] };"
                               " return { lease: m.sfxClear(r, 15 * 30), later: m.sfxClear(r, 16 * 30), daily: m.sfxClear({ narration: [{ at: 14.7 }] }, 15 * 30), k: m.SFX_CLEAR };")
        self.assertEqual((got["lease"], got["later"], got["daily"]), (got["k"], 1, 1))
        self.assertIn("volume={s.volume * sfxClear(r, s.at) * (r.music_out", read(f"{RACE_DIR}/RaceStudio.tsx"))
        self.assertFalse(rs.check(self.video, [], st._gen().race_safety_failures)["structure"])

    def test_codex_qa_opening_lead_crosses_over_at_the_reversal(self):
        # Codex QA (2026-12-08): the opening line says the newest car leads — the board has to agree at 0.25 s and 6.75 s,
        # then cross over to USED CAR at the reversal (35.2–42 s), before NEW CAR racks at 47 s
        race = json.dumps(self.r)
        got = node("spec.ts", f"const r = {race}; const T = 30;"
                   " const grip = (i, s) => { const x = r.racers[i];"
                   "   if (x.out === undefined) return 90 - 52 * Math.pow(Math.min(1, s / r.finish), 1.2);"
                   "   const lead = m.isLongLead(r, i), g0 = lead ? m.LEAD_GRIP : [88, 82, 85, 79][i % 4];"
                   "   return s >= x.out ? 0 : g0 * (1 - Math.pow(Math.min(1, s / x.out), lead ? m.LEAD_POW : 1.6)); };"
                   " let cross = null; for (let s = 0; s < 47; s += 0.05) if (cross === null && grip(1, s) > grip(0, s)) cross = s;"
                   " return { a: [grip(0, 0.25), grip(1, 0.25)], b: [grip(0, 6.75), grip(1, 6.75)], cross,"
                   "   others: [0.25, 6.75].map((s) => Math.max(grip(2, s), grip(3, s))), lead: r.racers.map((_, i) => m.isLongLead(r, i)) };")
        self.assertEqual(got["lead"], [True, False, False, False])
        for new, used in (got["a"], got["b"]):
            self.assertGreaterEqual(new - used, 5)  # a readable lead (whole % on the board)
        self.assertTrue(all(o < 98 - 5 for o in got["others"]))
        self.assertTrue(35.2 <= got["cross"] <= 42.0, got["cross"])
        bb = read(f"{RACE_DIR}/Barbell.tsx")
        self.assertIn("lead ? LEAD_GRIP : [88, 82, 85, 79][i % 4]", bb)
        self.assertIn("lead ? LEAD_POW : 1.6", bb)
        daily, _, _ = sample("barbell-elimination")  # the daily board is unchanged
        self.assertFalse(node("spec.ts", f"const r = {json.dumps(daily['race'])}; return r.racers.some((_, i) => m.isLongLead(r, i));"))

    def test_codex_qa_caption_mask_and_clean_prompt_hold(self):
        race = json.dumps(self.r)
        got = node("spec.ts", f"const r = {race}; const T = 30, p = Math.round(r.prompt_at * T);"
                   " const mask = (s) => m.captionMask(r, s * T);"
                   " return { fails: [15, 31, 47].map((o) => [mask(o - 0.2), mask(o + 0.07), mask(o + 0.6), mask(o + 1.2)]),"
                   "   quiet: [mask(5), mask(24), mask(40), mask(58), mask(65.5)],"
                   "   hud: [m.hudHide(true, p - m.PROMPT_LEAD - m.HUD_FADE, p), m.hudHide(true, p - m.PROMPT_LEAD, p), m.hudHide(true, p, p)],"
                   "   daily: [m.hudHide(false, p, p), m.hudHide(false, p + 4, p), m.captionMask({ ...r, format: undefined }, 15.07 * T)],"
                   "   top: m.CAPTION_MASK_TOP, lead: m.PROMPT_LEAD };")
        for k in got["fails"]:  # solid from just before the callout's entrance through its hold
            self.assertTrue(all(v == 1 for v in k), k)
        self.assertEqual(got["quiet"], [0, 0, 0, 0, 0])  # no mask outside the fail beats
        self.assertEqual(got["top"], 1280)  # 20 px above the Zone C callout band (y 1300)
        self.assertEqual(got["hud"], [0, 1, 1])  # the HUD is gone before the prompt pops in …
        self.assertLessEqual(got["lead"], 6)  # … ≤ 0.2 s ahead of prompt_at, so the line reads alone from prompt_at to the end
        self.assertEqual(got["daily"], [0, 1, 0])  # daily videos keep their old ending and have no mask
        studio = read(f"{RACE_DIR}/RaceStudio.tsx")
        self.assertIn("at={long ? promptAt - PROMPT_LEAD : promptAt}", studio)
        self.assertIn("mask > 0 &&", studio)

    def test_music_ducks_under_every_spoken_line(self):
        got = node("spec.ts", "const c = [{ at: 1, end: 3 }]; const fps = 60;"
                                     " return { before: m.duckAt(c, 0, fps), ramp: m.duckAt(c, Math.round(0.94 * fps), fps), mid: m.duckAt(c, 2 * fps, fps),"
                                     " tail: m.duckAt(c, Math.round(3.15 * fps), fps), after: m.duckAt(c, 4 * fps, fps), none: m.duckAt(undefined, 100, fps), duck: m.DUCK };")
        self.assertEqual((got["before"], got["after"], got["none"]), (1, 1, 1))
        self.assertAlmostEqual(got["mid"], got["duck"])
        self.assertTrue(got["duck"] < got["ramp"] < 1 and got["duck"] < got["tail"] < 1)
        studio = read(f"{RACE_DIR}/RaceStudio.tsx")
        self.assertIn("* duckAt(r.narration, frame, fps)", studio)
        self.assertIn("<Audio src={staticFile(c.file)} volume={NARRATION} />", studio)

    def test_inserts_land_on_the_bars_and_the_key_flashes(self):
        bb = read(f"{RACE_DIR}/Barbell.tsx")
        self.assertIn("feesOf(r, i, f)", bb)  # a landed bill plate stays on that bar
        self.assertIn('d.kind === "rep"', bb)  # the clean-rep pulse
        self.assertIn('...(r.inserts ?? []).filter((d) => d.kind === "plate").map((d) => fr(d.at))', bb)  # a shake on each plate
        self.assertEqual(rs.COLORS["NEW CAR"], "255, 196, 70")
        self.assertIn('"NEW CAR": "carkey"', read(f"{RACE_DIR}/spec.ts"))
        self.assertIn('prop === "carkey"', read(f"{RACE_DIR}/fx.tsx"))
        self.assertNotIn("NEW CAR", sum(rs.TRAITS.values(), []))  # the fixture cast never enters the 4-hour casting

    def test_mock_voice_is_a_timed_placeholder_that_can_never_be_delivered(self):
        pcm = st.mock_clip(self.r["narration"][0]["text"], 6.5, 7)
        self.assertEqual(len(pcm), int(round(6.5 * st.SR)))
        self.assertGreater(abs(pcm[: int(5 * st.SR)]).max(), 1000)  # it speaks across the window …
        self.assertLess(abs(pcm[-int(0.05 * st.SR):]).max(), 2000)  # … and leaves air at the end
        src = (ROOT / "scripts" / "status_trap.py").read_text(encoding="utf-8")
        self.assertIn("'mock:placeholder' if voice == 'mock'", src)  # never commercial: → the Drive delivery refuses it
        self.assertIn("needs the owner's go-ahead", src)  # no ElevenLabs spend from this script
        wfs = {wf.name: wf.read_text(encoding="utf-8") for wf in (ROOT / ".github" / "workflows").glob("status-trap*.yml")}
        self.assertEqual(sorted(wfs), ["status-trap-fixture.yml", "status-trap-review.yml"])
        for name, text in wfs.items():
            names = re.findall(r"^\s+name: (\S+)$", text, re.M)
            self.assertFalse([n for n in names if n.startswith("daily-video")])  # never the artifact the Drive delivery collects
        self.assertIn("status-trap-fixture", re.findall(r"^\s+name: (\S+)$", wfs["status-trap-fixture.yml"], re.M))
        self.assertNotIn("ELEVENLABS_API_KEY", wfs["status-trap-fixture.yml"])  # the PR fixture stays mock-voiced

    def test_real_voice_review_spends_credits_only_on_the_owner_approval(self):
        text = read(".github/workflows/status-trap-review.yml")
        on = text.split(chr(10) + "on:", 1)[1].split(chr(10) + "permissions:", 1)[0]
        self.assertIn("types: [labeled]", on)
        self.assertNotIn("push", on)
        self.assertNotIn("schedule", on)
        self.assertIn("github.event.label.name == 'car-voice-review'", text)
        steps = text.split("      - name: ")
        with_key = [x for x in steps if "ELEVENLABS_API_KEY" in x]
        self.assertEqual(len(with_key), 1)
        self.assertIn("status_trap.py voice --eleven", with_key[0])
        self.assertIn("name: status-trap-review", text)
        self.assertIn("actions/cache/save@v4", text)  # paid takes are kept even when a later step fails
        self.assertTrue(st.approved("car", {st.APPROVAL_ENV: "car"}))
        self.assertFalse(st.approved("car", {}))
        self.assertFalse(st.approved("car", {st.APPROVAL_ENV: "phone"}))
        with mock.patch.dict(os.environ, {st.APPROVAL_ENV: ""}), mock.patch.object(st, "_voice_mod") as gv:
            with self.assertRaises(SystemExit) as e:
                st.voice_eleven(self.video, "car")
        gv.assert_not_called()  # no approval → no API module, no request
        self.assertIn("Nothing was voiced", str(e.exception.code))
        order = st.voice_order(self.r["narration"])
        rate = lambda k: len(self.r["narration"][k]["text"].split()) / (self.r["narration"][k]["end"] - self.r["narration"][k]["at"])
        self.assertEqual(rate(order[0]), max(rate(k) for k in order))  # the densest cue is voiced (and checked) first
        self.assertEqual(sorted(order), list(range(len(self.r["narration"]))))



def queued_script(sid="long-test-01"):
    """A queue file built from the Car scenario (the schema Codex writes)."""
    sc = json.loads(json.dumps(st.CAR))
    sc.update({"id": sid, "layout": "barbell-elimination"})
    return sc


class LongDailyQueueTests(unittest.TestCase):
    """Owner, 2026-12-08: 1 min+ narrated videos every 4 hours, Codex writes every script, phased (barbell first)."""

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        (self.tmp / "q").mkdir()

    def write_queue(self, *scripts):
        for k, sc in enumerate(scripts):
            (self.tmp / "q" / f"{k:03d}-{sc['id']}.json").write_text(json.dumps(sc), encoding="utf-8")
        return st.load_queue(self.tmp / "q")

    def clear_queue(self):
        for f in (self.tmp / "q").glob("*"):
            f.unlink()

    def voice(self, video, licence="commercial:starter", long_by=0.0):
        """Fake committed takes under <tmp>/public/voiceovers/long/<id>/ (no audio, no credits)."""
        clips = []
        for k, c in enumerate(video["race"]["narration"]):
            f = self.tmp / "public" / c["file"]
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_bytes(b"ID3")
            clips.append({"cue": k + 1, "file": c["file"], "at": c["at"], "end": c["end"], "text": c["text"], "licence": licence,
                          "seconds": round(c["end"] - c["at"] - 0.3 + (long_by if k == 3 else 0), 2), "first_word_s": c["at"] + 0.02})
        (f.parent / "manifest.json").write_text(json.dumps({"video": video["id"], "clips": clips}), encoding="utf-8")

    def test_queue_files_load_in_name_order_and_bad_ones_stop_the_run(self):
        q = self.write_queue(queued_script("long-b"), queued_script("long-a"))
        self.assertEqual(list(q), ["long-b", "long-a"])  # file-name order, not id order
        self.assertTrue(all(sc["queued"] for sc in q.values()))
        self.assertIsInstance(q["long-a"]["narration"][0], tuple)
        self.clear_queue()
        bad = queued_script("long-rope")
        bad["layout"] = "rope-climb-race"  # phase 1 = barbell only
        with self.assertRaises(ValueError):
            self.write_queue(bad)
        self.clear_queue()
        broken = queued_script("long-x")
        del broken["meta"]
        with self.assertRaises(ValueError):
            self.write_queue(broken)
        self.clear_queue()
        with self.assertRaises(ValueError):
            self.write_queue(queued_script("same"), queued_script("same"))

    def test_queued_takes_live_in_git_and_are_ready_only_when_licensed_exact_and_inside_their_windows(self):
        sc = self.write_queue(queued_script())["long-test-01"]
        video = st.build(sc, "eleven")
        self.assertTrue(all(c["file"].startswith("voiceovers/long/long-test-01/") for c in video["race"]["narration"]))
        self.assertNotIn("voiceovers/long", (ROOT / ".gitignore").read_text(encoding="utf-8"))  # committed with the script
        with mock.patch.object(st, "ROOT", self.tmp):
            self.assertEqual(st.ready(video), (False, "not voiced yet"))
            self.voice(video)
            self.assertEqual(st.ready(video), (True, ""))
            self.assertEqual(st.licence_of(video), "commercial:starter")
            self.voice(video, long_by=1.0)
            self.assertIn("longer than its window", st.ready(video)[1])  # never sped up — Codex trims the line
            self.voice(video, licence="mock:placeholder")
            self.assertIn("not commercially licensed", st.ready(video)[1])
            self.voice(video)
            changed = json.loads(json.dumps(video))
            changed["race"]["narration"][2]["text"] += " Again."
            self.assertIn("cue 3", st.ready(changed)[1])  # an edited line needs a new take

    def test_queue_approval_covers_queued_scripts_only(self):
        q = self.write_queue(queued_script())
        with mock.patch.dict(st.SCENARIOS, q):
            self.assertTrue(st.approved("long-test-01", {st.APPROVAL_ENV: "queue"}))
            self.assertFalse(st.approved("car", {st.APPROVAL_ENV: "queue"}))  # the fixture keeps its own approval
            self.assertFalse(st.approved("long-test-01", {}))

    def test_each_slot_takes_the_next_ready_unused_script_else_the_short_race(self):
        q = self.write_queue(queued_script("long-1"), queued_script("long-2"))
        with mock.patch.object(st, "ROOT", self.tmp), mock.patch.dict(st.SCENARIOS, q):
            self.assertIsNone(gen.long_pick([], st))  # nothing voiced → the short race
            for sid in q:
                self.voice(st.build(q[sid], "eleven"))
            video, res, sid = gen.long_pick([], st)
            self.assertEqual(sid, "long-1")
            self.assertFalse(any(res.values()), res)
            self.assertEqual(video["race"]["format"], "long")
            self.assertEqual(gen.long_pick([{"key": "long:long-1"}], st)[2], "long-2")
            self.assertIsNone(gen.long_pick([{"key": "long:long-1"}, {"key": "long:long-2"}], st))
            self.assertEqual(gen.long_pick([{"key": "long:long-1"}], st, only="long-1")[2], "long-1")  # a remake rebuilds it
            entry = gen.long_entry(video, sid, "20991231-04")
            self.assertEqual((entry["key"], entry["format"], entry["slot"], entry["source"], entry["winner"]),
                             ("long:long-1", "race-long", "20991231-04", "daily", "USED CAR"))

    def test_a_long_slot_writes_a_deliverable_pair_with_the_narration_licence(self):
        q = self.write_queue(queued_script("long-1"))
        out = self.tmp / "gh-output"
        with mock.patch.object(st, "ROOT", self.tmp), mock.patch.dict(st.SCENARIOS, q), \
                mock.patch.object(gen, "ROOT", self.tmp), mock.patch.object(gen, "REPORT", self.tmp / "output" / "compliance.json"), \
                mock.patch.object(gen, "LICENCE", self.tmp / "output" / "voice-licence.txt"), \
                mock.patch.dict(os.environ, {"GITHUB_OUTPUT": str(out), "GITHUB_STEP_SUMMARY": ""}):
            self.voice(st.build(q["long-1"], "eleven"))
            video, res, sid = gen.long_pick([], st)
            gen.write_long(video, res, gen.long_entry(video, sid, "20991231-04"), st)
        lic = (self.tmp / "output" / "voice-licence.txt").read_text(encoding="utf-8")
        self.assertRegex(lic, r"(?m)^long-1 commercial:starter$")  # the Drive delivery's ^<id> commercial: rule
        self.assertTrue((self.tmp / "output" / "long-1.json").exists())  # the sidecar, same base name as the MP4
        self.assertEqual(json.loads((self.tmp / "scripts.json").read_text(encoding="utf-8"))["videos"][0]["voice"], "eleven")
        self.assertIn("long=true", out.read_text(encoding="utf-8"))
        self.assertIn("voiced=false", out.read_text(encoding="utf-8"))  # the 4-hour run never calls ElevenLabs

    def test_local_qa_fixture_is_mock_voiced_outside_the_committed_takes(self):
        """Owner, 2026-12-09: Codex QAs a local build of each queued script before the final MP4 is made."""
        sc = self.write_queue(queued_script())["long-test-01"]
        mock_video = st.build(sc, "mock")
        files = [c["file"] for c in mock_video["race"]["narration"]]
        self.assertTrue(all(f.startswith("voiceovers/status-trap-mock-long-test-01/") for f in files))
        self.assertIn("public/voiceovers/status-trap-*/", (ROOT / ".gitignore").read_text(encoding="utf-8"))  # never committed
        self.assertTrue(all(c["file"].startswith("voiceovers/long/") for c in st.build(sc, "eleven")["race"]["narration"]))
        wf = read(".github/workflows/status-trap-fixture.yml")
        self.assertIn("status_trap.py review-queue --mock", wf)
        self.assertIn('"config/long-scripts/**"', wf)  # a script PR renders its fixture
        self.assertNotIn("ELEVENLABS_API_KEY", wf)  # no credits for the local build

    def test_insert_push_ins_never_collide_with_the_finale_or_double_up(self):
        """Two lanes' reps on one beat just before the finish (Codex's housing brief, 54.6 s) once seeded two push-ins that
        touched the finale run-in; they are dropped and the planner fills the gap instead."""
        sc = queued_script("long-reps")
        sc["inserts"] = sc["inserts"] + [{"at": 54.6, "racer": 1, "kind": "rep"}, {"at": 54.6, "racer": 2, "kind": "rep"}]
        res = st.gate(st.build(st.load_queue(self.write_queue(sc) and self.tmp / "q")["long-reps"], "mock"))
        self.assertFalse([x for x in res["structure"] if "collides" in x], res["structure"])

    def test_first_barbell_script_matches_the_approved_brief(self):
        """Gemini approved Codex's housing brief (sJ-Q0QBfRNo) for a local mock, 2026-12-09; win moved to 60.00 s."""
        sc = st.SCENARIOS["barbell-housing-costs"]
        v = st.build(sc, "mock")
        res = st.gate(v)
        self.assertFalse({k: x for k, x in res.items() if x}, res)
        r = v["race"]
        self.assertEqual((r["seconds"], r["finish"], r["prompt_at"], r["end_prompt"]), (66.0, 60.0, 65.1, "WHAT WOULD YOU LIFT?"))
        self.assertEqual([(c["at"], c["end"]) for c in r["narration"]],
                         [(0.25, 5.75), (6.2, 15.4), (16.1, 25.0), (26.15, 36.3), (38.3, 48.6), (50.25, 59.2), (60.3, 63.3)])
        self.assertEqual(sorted((x["out"], x["name"], x["callout"]) for x in r["racers"] if "out" in x),
                         [(39.6, "BIG HOUSE", "REPAIR SPIKE"), (47.2, "HIGH RENT", "RENT JUMP")])
        self.assertEqual(next(x["name"] for x in r["racers"] if x.get("winner")), "SIMPLE BUY")
        self.assertIn({"at": 59.4, "racer": 2, "kind": "setdown"}, r["inserts"])  # FLEX RENT racks safely, no fail
        self.assertEqual(r["counter"]["label"], "EXAMPLE COSTS")
        self.assertTrue(r["quiet_voice"])  # every SFX under a spoken word plays quiet
        self.assertEqual([c["text"] for c in r["captions"]], ["ROOM LEFT?", "MORE THAN PAYMENT", "SAME RULE", "ROOM TO MOVE", "CHECK THE GAP"])
        m = v["upload_meta"]
        self.assertEqual(m["title"], "Which Housing Cost Tips the Bar? #shorts")
        self.assertEqual(m["tags"], ["shorts", "finance", "stickman", "housingcosts", "budgeting"])
        self.assertEqual(len(m["description"].splitlines()), 2)
        self.assertTrue(m["pinned_comment"].endswith("?"))
        self.assertTrue(all(c["file"].startswith("voiceovers/status-trap-mock-barbell-housing-costs/") for c in r["narration"]))

    def test_long_captions_setdown_and_quiet_voice_are_gated_and_rendered(self):
        sc = st.SCENARIOS["barbell-housing-costs"]
        r = st.build(sc, "mock")["race"]
        bad = json.loads(json.dumps(st.build(sc, "mock")))
        bad["race"]["captions"][1]["text"] = "THE PAYMENT IS ONLY ONE PLATE"  # too many words for one line
        bad["race"]["captions"][2]["at"] = 10.0  # overlaps the previous caption
        bad["race"]["inserts"].append({"at": 30.0, "racer": 0, "kind": "setdown"})  # BIG HOUSE also fails
        res = st.gate(bad)
        self.assertTrue([x for x in res["safe_zone_text_fit"] if "caption" in x])
        self.assertTrue([x for x in res["structure"] if "captions overlap" in x])
        self.assertTrue([x for x in res["structure"] if "setdown" in x])
        daily = json.loads(json.dumps(st.build(st.CAR, "mock")))
        daily["race"]["format"] = "race"
        daily["race"]["captions"] = r["captions"]
        self.assertTrue([x for x in rs.check(daily, [], gen.race_safety_failures)["structure"] if "story captions" in x])
        spec_ts, fx = read(f"{RACE_DIR}/spec.ts"), read(f"{RACE_DIR}/fx.tsx")
        self.assertIn("r.quiet_voice && c.end !== undefined ? c.end + 0.1", spec_ts)  # the whole spoken window
        self.assertIn('"setdown"', spec_ts)
        self.assertIn("export const Caption", fx)
        self.assertIn("hide={Math.max(mask, hide)}", read(f"{RACE_DIR}/RaceStudio.tsx"))  # never under a callout or the prompt
        self.assertIn('d.kind === "setdown"', read(f"{RACE_DIR}/Barbell.tsx"))
        self.assertNotIn("quiet_voice", json.dumps(st.build(st.CAR, "mock")["race"]))  # the signed-off Car mix is unchanged

    def test_codex_local_qa_of_de2d04d_fixes(self):
        """Codex local QA of de2d04d (2026-12-09): cost labels, legible comparison lanes, the payoff order, the silent hold."""
        v = st.build(st.SCENARIOS["barbell-housing-costs"], "mock")
        r = v["race"]
        self.assertEqual([(d["at"], d["racer"], d.get("label")) for d in r["inserts"] if d["kind"] == "plate"],
                         [(8.0, 0, "REGULAR COST"), (14.0, 1, "UPKEEP"), (20.0, 3, "BASE RENT"), (27.0, 0, "REPAIR"), (32.0, 3, "RENT RENEWAL")])
        self.assertEqual({x["z"] for x in r["resets"]}, {st.QUEUE_Z})  # ×1.15: the 939 px window keeps all four lanes
        self.assertLessEqual(1080 / st.QUEUE_Z, 940)
        self.assertGreaterEqual(1080 / st.QUEUE_Z, 900)
        self.assertEqual(r["music_out"], r["narration"][-1]["end"])  # silent from 63.30 s
        self.assertEqual(r["music_out"], 63.3)
        self.assertNotIn("music_out", st.build(st.CAR)["race"])  # the signed-off Car keeps its bed
        bad = json.loads(json.dumps(v))
        bad["race"]["inserts"][0]["label"] = "A VERY LONG COST NAME"
        self.assertTrue([x for x in st.gate(bad)["safe_zone_text_fit"] if "insert label" in x])
        spec_ts, bb, studio = read(f"{RACE_DIR}/spec.ts"), read(f"{RACE_DIR}/Barbell.tsx"), read(f"{RACE_DIR}/RaceStudio.tsx")
        self.assertIn("Math.max(fr(r.finish) - KEY.finPre, ...sd.map((x) => fr(x.at) + 6))", spec_ts)  # gold waits for the set-down
        self.assertIn('setdownAt(r, i, f) >= 1 ? "RACKED"', bb)  # RACKED, never OUT
        self.assertIn("s.at / TICK >= r.music_out - 0.05 ? 0 : 1", studio)  # nothing starts in the silent hold
        self.assertIn("musicOut(r, frame, fps)", studio)

    def test_workflows_voice_only_in_the_labelled_pr_and_verify_long_daily_videos(self):
        text = read(".github/workflows/long-scripts-review.yml")
        on = text.split(chr(10) + "on:", 1)[1].split(chr(10) + "permissions:", 1)[0]
        self.assertIn("types: [labeled]", on)
        self.assertNotIn("push", on)
        self.assertNotIn("schedule", on)
        self.assertIn("github.event.label.name == 'long-voice'", text)
        steps = text.split("      - name: ")
        with_key = [x for x in steps if "ELEVENLABS_API_KEY" in x]
        self.assertEqual(len(with_key), 1)
        self.assertIn("status_trap.py voice-queue", with_key[0])
        self.assertIn("git add public/voiceovers/long", text)
        self.assertIn("name: long-scripts-review", text)
        self.assertFalse([n for n in re.findall(r"^\s+name: (\S+)$", text, re.M) if n.startswith("daily-video")])
        daily = read(".github/workflows/daily-forever-render.yml")
        self.assertIn("if: steps.pick.outputs.long == 'true'", daily)
        self.assertIn("status_trap.py verify", daily)
        pick = [x for x in daily.split("      - name: ") if "auto-generate-daily.py ${{" in x][0]
        self.assertNotIn("ELEVENLABS", pick)

if __name__ == "__main__":
    unittest.main()
