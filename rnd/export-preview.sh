#!/usr/bin/env bash
set -eu
ffmpeg -v error -y -framerate 60 -i "$1/%04d.jpg" -i "$2" -vf "scale=out_color_matrix=bt709,unsharp=5:5:0.42:3:3:0" -t 8 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -pix_fmt yuv420p -c:v libx264 -preset fast -crf 15 -c:a copy -movflags faststart "$3"
