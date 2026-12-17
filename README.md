# Stories
Original vertical 3D stories at 1080 × 1920, 60 fps and 62–75 seconds.
Run npm ci, npm run typecheck, npx tsc -p rnd/tooling-benchmark, node --test rnd/tooling-benchmark/stickman/*.test.mjs, python -m unittest discover -s tests and python scripts/stories.py --check --simulate 30.
Use Node 24, Python 3 with mutagen and numpy, and FFmpeg.
The unbranded rig comes from 649b102. Each episode uses a reviewed silent H.264 render and stereo lossless mix under approved/, both locked by SHA-256.
The merge workflow selects new approved fixture pins, checks history and artifacts under a serial lock and renders the release pair.
The optional Apps Script bridge reads GITHUB_TOKEN from script properties. Use useFastDelivery to install the trigger after configuration. Verify each pair in Stories Incoming by size and hash.
