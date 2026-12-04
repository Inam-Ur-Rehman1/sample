// Stickman Finance (user, 2026-12-04): live dollar & time counters. Pure helpers, shared by the layouts and the tests.

// "$1,000" (full) or "$12K" / "$1.2M" (compact, for head pills and scoreboard cells)
export const cash = (n: number, compact = true) => {
  const v = Math.max(0, Math.round(n));
  if (!compact || v < 10_000) return `$${v.toLocaleString("en-US")}`;
  if (v < 1_000_000) return `$${Math.floor(v / 1000)}K`;
  const m = v / 1_000_000;
  return `$${m >= 10 ? Math.floor(m) : Math.floor(m * 10) / 10}M`;
};
// the "$1,000 → $1,000,000" climb: progress 0..1 up the rope / mountain / tunnel, compounding (each step multiplies), so the
// leader's pill races through $10K, $100K and lands on $1M at the top
export const START_CASH = 1_000, TOP_CASH = 1_000_000;
export const netWorth = (p: number) => START_CASH * Math.pow(TOP_CASH / START_CASH, Math.min(1, Math.max(0, p)));
// the rope finish (user, 2026-12-04): the winner pulls the DAY 1 racer up, but that racer keeps the net worth it earned
// itself — `own`, its value as the pull starts — plus a small RESCUE_BUMP (+25 %) eased in over the pull (k 0 → 1), so only
// the winner's pill ever reaches TOP_CASH
export const RESCUE_BUMP = 1.25;
export const rescuedWorth = (own: number, k: number) => own * (1 + (RESCUE_BUMP - 1) * Math.min(1, Math.max(0, k)));
// a dollar value rounded to the counter's pop step: $10 under $1K, $100 under $10K, $1K under $100K, $10K above
export const stepped = (v: number) => {
  const s = v < 1_000 ? 10 : v < 10_000 ? 100 : v < 100_000 ? 1_000 : 10_000;
  return Math.floor(v / s) * s;
};
