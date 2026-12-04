"""Compliance-gate tests: every YouTube rule must reject a deliberately bad script.
Run: python3 -m unittest discover -s tests -v
"""
import copy
import importlib.util
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("gen", ROOT / "scripts" / "auto-generate-daily.py")
gen = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gen)
POOL = json.loads((ROOT / "config" / "viral-topics.json").read_text(encoding="utf-8"))["topics"]
EMPTY = {"used": []}


def base(key="planning-fallacy-tunnel"):
    return copy.deepcopy(next(t for t in POOL if t["key"] == key))


def failures(t, hist=EMPTY, plan=None):
    return {k: v for k, v in gen.validate(t, hist, plan=plan).items() if v}


class GateTests(unittest.TestCase):
    def test_every_pool_topic_passes(self):
        for t in POOL:
            self.assertEqual(failures(t), {}, t["key"])

    # 1 · inauthentic / repetitious content
    def test_rejects_repeated_topic_hook_and_payoff(self):
        t = base()
        hist = {"used": [{"key": t["key"], "video_id": "old", "hook": t["beats"][0][0], "punchline": " ".join(t["punchline"])}]}
        f = failures(t, hist)["inauthentic_content"]
        self.assertTrue(any("already used" in x for x in f))
        self.assertTrue(any("hook duplicates" in x for x in f))
        self.assertTrue(any("payoff phrasing" in x for x in f))

    def test_rejects_same_archetype_and_recent_metaphor(self):
        t = base()
        hist = {"used": [{"key": "x", "video_id": "x", "archetype": t["archetype"], "metaphor": t["metaphor"]}]}
        f = failures(t, hist, plan=True)["inauthentic_content"]
        self.assertTrue(any("repeats the previous video" in x for x in f))
        self.assertTrue(any("last 7 videos" in x for x in f))

    def test_rejects_old_template_hook(self):
        t = base()
        t["beats"][0][0] = "Same stone. One hundred days. Watch this."
        self.assertIn("inauthentic_content", failures(t))

    # 2 · original educational value
    def test_rejects_filler_unknown_principle_and_vague_insight(self):
        t = base()
        t["beats"][1][0] = "Never give up and believe in yourself, because the grind is what separates winners from everyone else today."
        t["principle"] = "winner mindset"
        t["insight"] = "Stay strong."
        f = " | ".join(failures(t)["educational_value"])
        self.assertIn("filler", f)
        self.assertIn("curated list", f)
        self.assertIn("concrete action", f)

    def test_rejects_shock_bait(self):
        t = base()
        t["beats"][0][0] = "You won't believe what your brain does to plans."
        self.assertIn("educational_value", failures(t))

    # 3 · advertiser-friendly & safety
    def test_rejects_unsafe_language(self):
        for bad in ("This plan is total shit.", "It cures anxiety in a week.", "Get rich with this habit.", "Some people want to die.",
                    "Only an idiot plans like this.", "Every narcissist does this."):
            t = base()
            t["beats"][0][0] = bad
            self.assertIn("advertiser_friendly", failures(t), bad)

    # 4 · honest metadata
    def test_rejects_clickbait_title_and_tag_stuffing(self):
        t = base()
        t["youtube_title"] = "YOU WON'T BELIEVE THIS!!!"
        f = " | ".join(failures(t)["honest_metadata"])
        self.assertIn("about this video", f)
        self.assertIn("ALL-CAPS", f)
        self.assertIn("exclamation", f)
        self.assertNotIn("hashtags", base())  # hashtags are a fixed set (upload_meta), never per topic — no tag stuffing possible

    # 5 · safe-zone text fit
    def test_rejects_caption_that_needs_three_lines_and_mismatched_payoff(self):
        t = base()
        t["beats"][0][1] = "This caption is far too long to ever fit inside two lines of the safe text column on a phone"
        t["beats"][2][0] = "Something completely different."
        f = " | ".join(failures(t)["safe_zone_text_fit"])
        self.assertIn("> 2 lines", f)
        self.assertIn("exactly the words", f)


class RetentionAndSeoTests(unittest.TestCase):
    """Proven-format rules (2026-12-02): 4 pillars, frame-0 hook, 35–50 words in 15–22 s, loop ending, Shorts / TikTok SEO."""

    def test_hook_must_be_seven_words_or_fewer(self):
        t = base()
        t["beats"][0][0] = "Your brain almost always underestimates how long the road is."
        self.assertIn("frame-0 hook", " | ".join(failures(t)["safe_zone_text_fit"]))

    def test_word_budget_and_runtime(self):
        t = base()
        t["beats"][1][0] = "It's called the planning fallacy. You picture the best case... so the map fails."
        self.assertIn("spoken words", " | ".join(failures(t)["safe_zone_text_fit"]))
        t = base()
        t["beats"][1][0] = ("It's called the planning fallacy. You picture the best case... so the perfect map keeps failing you. "
                            "One swing a day ignores the forecast. And it still breaks through the rock, slowly, every single day.")
        f = " | ".join(failures(t)["safe_zone_text_fit"])
        self.assertIn("estimated runtime", f)
        for t in POOL:  # the whole pool fits the 15–22 s sweet spot at the narrator's pace
            self.assertTrue(15 <= gen.est_runtime(t) <= 22, t["key"])
            self.assertTrue(35 <= gen.total_words(t) <= 50, t["key"])

    def test_only_the_four_proven_pillars(self):
        self.assertEqual(sorted(gen.PILLAR), ["consistency-vs-perfectionism", "covert-manipulation-defense", "overthinking-vs-action",
                                              "social-power-focus"])
        t = base()
        t["pillar"] = "study-tips"
        self.assertIn("pillar must be one of", " | ".join(failures(t)["topic_pillar"]))
        t = base()
        t["principle"] = "spacing effect"
        self.assertIn("dry academic", " | ".join(failures(t)["topic_pillar"]))
        t = base()
        t["keyword"] = "study hacks"
        self.assertIn("search keywords", " | ".join(failures(t)["topic_pillar"]))
        for t in POOL:
            self.assertIn(t["principle"], gen.PILLAR[t["pillar"]]["principles"], t["key"])

    def test_title_is_a_contrast_or_question_without_jargon(self):
        t = base()
        t["youtube_title"] = "The Planning Fallacy"
        f = " | ".join(failures(t)["honest_metadata"])
        self.assertIn("contrast", f)
        self.assertIn("academic jargon", f)
        self.assertIn("dry label", f)
        for bad in ("Self Discipline Problem? Why Now Beats Later", "Overplanning Explained: Why Plans Run Late",
                    "Why Present Bias Beats Your Plans", "Overplanning Signs You Should Know"):
            t = base()
            t["youtube_title"] = bad
            self.assertTrue(failures(t).get("honest_metadata"), bad)
        for good in ("Overplanning vs Digging: Why Plans Always Run Late", "Why Overplanning Makes Every Plan Run Late"):
            t = base()
            t["youtube_title"] = good
            self.assertEqual(failures(t), {}, good)
        for t in POOL:  # the whole pool: contrast or Why / How question, no jargon / clinical framing
            self.assertRegex(t["youtube_title"], gen.TITLE_SHAPE, t["key"])
            self.assertIsNone(gen.TITLE_JARGON.search(t["youtube_title"]), t["key"])
            self.assertIsNone(gen.TITLE_CLINICAL.search(t["youtube_title"]), t["key"])

    def test_seo_title_needs_the_keyword(self):
        t = base()
        t["youtube_title"] = "Why Every Single Road Always Takes So Much Longer Than You Expect It To"
        self.assertGreater(len(t["youtube_title"]), 61)
        f = " | ".join(failures(t)["honest_metadata"])
        self.assertIn("search keyword", f)
        self.assertIn("≤ 61", f)

    def test_seo_line_and_pinned_comment(self):
        t = base()
        t["seo_line"] = "Plans run late. Swings dig anyway."
        t["pinned_comment"] = "Tell me your plan."
        f = " | ".join(failures(t)["honest_metadata"])
        self.assertIn("exact keyword", f)
        self.assertIn("ONE natural sentence", f)
        self.assertIn("pinned_comment", f)

    def test_payoff_loops_back_into_the_hook(self):
        t = base()
        t["beats"][2][0], t["punchline"] = "Rocks break slowly.", ["ROCKS BREAK", "SLOWLY."]
        self.assertIn("call back to the hook", " | ".join(failures(t)["seamless_loop"]))
        t = base()
        t["beats"][2][0], t["punchline"] = "Plans guess. Follow for more.", ["PLANS GUESS.", "FOLLOW FOR MORE."]
        self.assertIn("signs off", " | ".join(failures(t)["seamless_loop"]))
        t = base()
        t["beats"][0][0] = "Today we talk about your plan."
        self.assertIn("intro", " | ".join(failures(t)["seamless_loop"]))

    def test_daily_video_ends_on_the_coachflow_sting(self):
        v = gen.build_video(base(), "2026-12-03", "emerald", "rise")
        self.assertEqual(v["end_card"], "COACHFLOW")
        self.assertEqual(gen.BRAND, "COACHFLOW")
        self.assertEqual(v["scenes"][-1]["hold"], gen.PAYOFF_HOLD)
        self.assertNotIn("@", json.dumps(v))
        self.assertNotIn("FOLLOW", json.dumps(v).upper().replace("FOLLOWS", ""))


class TimelineRowTests(unittest.TestCase):
    """Timeline rows count up inside the header's DAY 1 → DAY 100 counter (user, 2026-12-02: no DAY 365 under DAY 100)."""

    def test_every_timeline_topic_counts_up_to_day_100(self):
        seen = 0
        for t in POOL:
            if t["archetype"] != "timeline-evolution" or "rows" not in t:
                continue
            seen += 1
            days = [gen.row_day(r) for r in t["rows"]]
            self.assertEqual((days[0], days[-1]), (1, 100), t["key"])
            self.assertEqual(days, sorted(set(days)), t["key"])
        self.assertGreater(seen, 0)

    def test_gate_rejects_rows_past_the_counter(self):
        cases = {("DAY 1", "DAY 21", "DAY 66", "DAY 365"): "outside the DAY 1 → DAY 100 counter",
                 ("TODAY", "IN A WEEK", "IN A MONTH", "IN A YEAR"): "outside the DAY 1 → DAY 100 counter",
                 ("DAY 1", "WEEK 3", "MONTH 6", "YEAR 2"): "outside the DAY 1 → DAY 100 counter",
                 ("DAY 1", "DAY 21", "DAY 66", "DAY 90"): "finish on DAY 100",
                 ("DAY 1", "DAY 60", "DAY 30", "DAY 100"): "count up",
                 ("DAY 1", "DAY 30", "DAY 100"): "exactly 4 rows"}
        for rows, msg in cases.items():
            t = base("automaticity-seed")
            t["rows"] = list(rows)
            self.assertIn(msg, " | ".join(failures(t).get("structure", [])), rows)

    def test_day_labels_and_try_counts_are_read_as_counter_days(self):
        self.assertEqual([gen.row_day(r) for r in ["DAY 1", "day 66", "FIRST TRY", "TENTH TRY", "50TH TRY", "100TH TRY"]],
                         [1, 66, 1, 10, 50, 100])
        for other in ("IN A YEAR", "MONTH 3", "WEEK 2", "TODAY"):
            self.assertIsNone(gen.row_day(other), other)

    def test_template_default_and_audit_rows_end_on_day_100(self):
        tsx = (ROOT / "src" / "templates" / "viral" / "TimelineEvolution.tsx").read_text(encoding="utf-8")
        self.assertIn("export const DEFAULT_ROWS = " + json.dumps(gen.DEFAULT_ROWS) + ";", tsx)
        self.assertIn("video.rows ?? DEFAULT_ROWS", tsx)
        self.assertEqual(gen.rule_rows(gen.DEFAULT_ROWS), [])
        audit = (ROOT / "scripts" / "audit-safe-zones.py").read_text(encoding="utf-8")
        self.assertNotIn('"DAY 365"', audit)
        self.assertNotRegex(tsx + audit, r'"(?:IN A YEAR|YEAR \d+|MONTH \d+|WEEK \d+)"')


class SpeechTests(unittest.TestCase):
    def test_rejects_term_first_openings(self):
        for opener in ("Reciprocity. Most of us feel a strong urge to repay what we get.",
                       "Scarcity makes things look more valuable... so a countdown rushes you.",
                       "The scarcity principle says limited things look better... so you rush."):
            t = base("scarcity-tension")
            t["beats"][1][0] = opener + " The counter-move? Wait a day before you buy."
            self.assertIn("textbook opening", " | ".join(failures(t).get("natural_speech", [])), opener)

    def test_requires_contractions_and_beat_pause(self):
        t = base()
        t["beats"][0][0] = "Your brain almost always underestimates the road."
        t["beats"][1][0] = "People picture the best case. So the perfect map keeps failing. One swing a day still breaks through for you."
        f = " | ".join(failures(t)["natural_speech"])
        self.assertIn("contractions", f)
        self.assertIn("beat pause", f)

    # 6 · natural documentary narration
    def test_rejects_textbook_colon_definition(self):
        t = base("social-comparison-scale")
        t["beats"][1][0] = "Social comparison theory: we judge ourselves against others, and upward scrolling often leaves us feeling behind."
        f = " | ".join(failures(t)["natural_speech"])
        self.assertIn("colons", f)
        self.assertIn("theory", f)

    def test_rejects_breathless_sentences_and_no_viewer(self):
        t = base()
        t["beats"][0][0] = "Most people underestimate how long things take."
        t["beats"][1][0] = ("People picture the best case for every project and every plan they ever make, so the plan keeps failing "
                            "and the map keeps changing over and over again.")
        f = " | ".join(failures(t)["natural_speech"])
        self.assertIn("words", f)
        self.assertIn("talk to the viewer", f)


if __name__ == "__main__":
    unittest.main()
