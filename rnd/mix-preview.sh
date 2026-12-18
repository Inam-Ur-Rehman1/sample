#!/usr/bin/env bash
# Supply the instrumental hydration score and output path.
set -eu
ffmpeg -v error -y -i public/voiceovers/doctor-0.mp3 -i public/voiceovers/doctor-1.mp3 -i "$1" \
-filter_complex "[0:a]adelay=80:all=1[v];[1:a]adelay=4020:all=1[w];[2:a]atrim=end=8,volume=-6dB,afade=t=out:st=7.2:d=0.8[m];[v][w][m]amix=inputs=3:normalize=0,acompressor=threshold=0.16:ratio=2.5:attack=4:release=100,loudnorm=I=-14:TP=-2.6:LRA=7,aresample=48000,volume=0.7dB[a]" -map '[a]' -t 8 -ac 2 -c:a aac -b:a 224k "$2"
