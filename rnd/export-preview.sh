#!/usr/bin/env bash
set -eu
ffmpeg -v error -y -framerate 60 -i "$1/%04d.jpg" -i "$2" -vf "eq=contrast=1.08:saturation=1.22,unsharp=5:5:0.42:3:3:0" -t 8 -pix_fmt yuv420p -c:v libx264 -preset fast -crf 15 -c:a copy -movflags faststart "$3"
