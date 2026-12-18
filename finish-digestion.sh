#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export CHROMIUM_PATH=/usr/bin/chromium
for i in {1..30}; do
  test -s public/audio/score-digestion.mp3 && break
  git fetch --depth 12 origin codex/stories-digestion
  git reset --keep FETCH_HEAD
  test -s public/audio/score-digestion.mp3 && break
  sleep 10
done
test -s public/audio/score-digestion.mp3
python prepare-digestion.py
python assemble-digestion.py
python qa-digestion.py
