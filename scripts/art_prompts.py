"""Shared prompt building for artwork (used by generate-art.py and import-art.py so cache hashes always match)."""
import hashlib

STYLE = ("Minimalist New Yorker-style editorial ink illustration on a pure solid #0A0A0C matte black background, "
         "crisp white and silver-gray fine ink line art, dramatic single overhead spotlight, expressive psychological "
         "human silhouette, deep shadows, high contrast, zero text, zero letters, zero watermarks.")

DIPTYCH = ("Vertical 9:16 editorial ink illustration made of two stacked panels of equal height — a TOP panel and a BOTTOM "
           "panel — separated by a thin plain black horizontal gap exactly at the vertical center. Minimalist New Yorker-style "
           "ink drawing: crisp white and silver-gray fine ink lines on a pure solid #0A0A0C matte black background, one dramatic "
           "overhead spotlight in each panel, deep shadows, high contrast, expressive human figures drawn in the same hand in both panels.")
DIPTYCH_RULES = "Constraints: no text, no letters, no numbers, no labels, no captions, no speech bubbles, no borders or frames, no watermark."

def scene_prompt(video, scene):
    """Returns the exact prompt for a scene's artwork (None if the scene has no art)."""
    theme = video.get("series_theme")
    if video.get("template") == "split-contrast":
        top, bottom = scene.get("top") or {}, scene.get("bottom") or {}
        if not top.get("prompt") or not bottom.get("prompt"): return None
        motif = f" Recurring characters and motif (keep identical in every scene): {theme}." if theme else ""
        return (f"{DIPTYCH}{motif}\nTOP PANEL (tense and chaotic): {top['prompt']}\n"
                f"BOTTOM PANEL (calm and composed): {bottom['prompt']}\n{DIPTYCH_RULES}")
    if not scene.get("art_prompt"): return None
    motif = f"\n\nRecurring series motif and characters (keep identical in every episode): {theme}" if theme else ""
    return f"{STYLE}{motif}\n\nScene: {scene['art_prompt']}"

def prompt_hash(prompt):
    return hashlib.sha1(prompt.encode()).hexdigest()[:12]

def find_seam(img):
    """For a top/bottom diptych: the darkest horizontal band between 38 % and 62 % of the height → split fraction."""
    import numpy as np
    g = np.asarray(img.convert("L"), dtype=float)
    h = g.shape[0]; rows = g.mean(1)
    k = max(3, h // 120); sm = np.convolve(rows, np.ones(k) / k, mode="same")
    lo, hi = int(h * 0.38), int(h * 0.62)
    return round(float((lo + int(np.argmin(sm[lo:hi]))) / h), 4)
