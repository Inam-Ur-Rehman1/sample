# Hydration opening design test

The new scene uses independent geometry and procedural shading. It does not load the original concept atlas. The camera moves around a bust, with respiratory expansion driven from the bronchial junction. The airways, glass shell and lung envelopes are illustrative models. The cortical surfaces are derived from FreeSurfer fsaverage5 via Nilearn 0.14.1 (Fischl et al., 1999). The model is for visual review only. Confirm the template redistribution terms before public release. The raw mesh buffers are generated locally.

Install the repository dependencies and Python packages nilearn==0.14.1, nibabel, numpy and playwright. Set CHROMIUM_PATH to the system Chromium binary if needed. Run from the repository root.

    python rnd/cortex.py
    python rnd/capture-hook.py
    bash rnd/mix-preview.sh /path/to/score-why-body-needs-water.mp3 output/review.m4a
    bash rnd/export-preview.sh output/anatomy output/review.m4a output/segment-1.mp4

The instrumental comes from the hydration branch. The two paid ElevenLabs clips are included. No new synthesis is required.

## Segment 1, fourth review

The narrator timing in doctor.json drives the edit. The two comparison highlights precede a cut at 3.93 seconds to the same pair of cortical meshes, independently rotated. The 01 marker identifies the first organ. The spoken value appears at 5.38 seconds. Both options are valid anatomical examples so no right/wrong overlay is used. The music bed is mixed with the original two licensed clips and generated transients from cues.py. Anton is distributed under the SIL Open Font License in anton-LICENSE.
