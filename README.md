# Stories
Original vertical 3D stories at 1080 × 1920, 60 fps and 62–75 seconds.
Run npm ci, npm run typecheck, npx tsc -p rnd/tooling-benchmark, node --test rnd/tooling-benchmark/stickman/*.test.mjs, python -m unittest discover -s tests and python scripts/stories.py --check --simulate 30.
Use Node 24, Python 3 with mutagen and numpy, and FFmpeg.
The unbranded rig comes from 649b102. Each episode uses a reviewed silent H.264 render and stereo lossless mix under approved/, both locked by SHA-256.
The merge workflow selects new approved fixture pins, checks history and artifacts under a serial lock and renders the release pair.
The optional Apps Script bridge reads GITHUB_TOKEN from script properties. Use useFastDelivery to install the trigger after configuration. Verify each pair in Stories Incoming by size and hash.

## Blackout on Floor 30

The 3D composition is Blackout in src/Story.tsx. Render with Node 24 and Remotion using the options in .github/workflows/blackout-review.yml. Each 480-frame section starts on the absolute episode timeline. Join the sections in numerical order with FFmpeg concat and stream copy. The approved review picture is silent to avoid a second lossy audio encode.

The score manifest and the fixture identify the licensed instrumental, voice IDs, models and timed source words. Run scripts/timing.py before rendering changed dialogue. The local mix and review tools need FFmpeg, NumPy, SciPy and Pillow. Run from the repository root.

```sh
python scripts/mix.py
python scripts/stories.py --check --simulate 30
python scripts/review.py output/blackout-floor-30.mp4 --sheet output/review.jpg
```

Keep the review image out of the delivery artifact. The bridge delivers the metadata first and then the video. Confirm both digests in Incoming and check Uploaded before any retry. A history match or matching artifact suppresses another production render.
