# Daily 1 min+ script queue (Codex writes every script)

One JSON file per video, taken in file-name order (e.g. `001-gym-membership.json`). Phase 1: `"layout": "barbell-elimination"` only.

Fields = the Car fixture in `scripts/status_trap.py` (`CAR`) plus `layout`:
`id` (the delivered file name, unique, lowercase-dashes) · `layout` · `racers` (4 lanes: one `surge`, one `steady` with
`"winner": true`, two `loser`; each non-winner has `out` + a 2–3 word `callout`) · `inserts` (`plate` / `rep` / `stall` /
`short`) · `counter` (`from` / `to` / `unit` "$") · `header` · `end_prompt` · `palette` · `narration` (`[start, end, line]`,
first word 0.20–0.30 s, ≤ 3.2 words/s, ends ≥ 0.2 s before `prompt_at`) · `meta` (`seo_title`, `hook`, `cta`, `tags`,
`pinned_comment`). Optional: `seconds` (60–120, default 66.0), `finish` (60.0), `prompt_at` (65.1).

Add the label `long-voice` to the PR: the lines are voiced once (ElevenLabs, paid plan), the takes are committed to the PR,
and a review cut of every script goes to Codex QA. After the owner merges, each 4-hour run uses the next ready script.
