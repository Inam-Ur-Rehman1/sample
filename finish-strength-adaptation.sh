#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ -z "${CHROMIUM_PATH:-}" ]]; then
  if [[ -x /tmp/chromium ]]; then export CHROMIUM_PATH=/tmp/chromium
  elif [[ -x /usr/lib/chromium/chromium ]]; then export CHROMIUM_PATH=/usr/bin/chromium
  else
    dest=/tmp/sample-render-browser
    mkdir -p "$dest"
    npm_config_cache="$dest/cache" npm install --prefix "$dest" @sparticuz/chromium
    CHROMIUM_PATH="$(cd "$dest" && node -e "const c=require('@sparticuz/chromium');(c.default||c).executablePath().then(console.log)")"
    export CHROMIUM_PATH
  fi
fi
if [[ ! -e node_modules/three/build/three.module.js ]]; then
  npm_config_cache=/tmp/sample-npm-cache npm ci --no-audit --no-fund
fi
for i in {1..30}; do
  test -s public/audio/score-strength-adaptation.mp3 && break
  git fetch --depth 12 origin codex/stories-strength-adaptation
  git reset --keep FETCH_HEAD
  test -s public/audio/score-strength-adaptation.mp3 && break
  sleep 10
done
test -s public/audio/score-strength-adaptation.mp3
mkdir -p episode-input
python prepare-strength-adaptation.py
python assemble-strength-adaptation.py
python qa-strength-adaptation.py

