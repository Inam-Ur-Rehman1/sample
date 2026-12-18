#!/usr/bin/env bash
# Supply the instrumental hydration score and output path.
set -eu
cues=$(mktemp --suffix=.wav)
trap 'unlink "$cues"' EXIT
python rnd/cues.py "$cues"
ffmpeg -v error -y -i public/voiceovers/doctor-0.mp3 -i public/voiceovers/doctor-1.mp3 -i "$1" -i "$cues" \
-filter_complex "[0:a]adelay=80:all=1[v];[1:a]adelay=4020:all=1[w];[2:a]atrim=end=8,volume=-6dB,afade=t=out:st=7.2:d=0.8[m];[v][w][m][3:a]amix=inputs=4:normalize=0,acompressor=threshold=0.16:ratio=2.5:attack=4:release=100,loudnorm=I=-14:TP=-2.6:LRA=7,aresample=48000,volume=0.8dB[a]" -map '[a]' -t 8 -ac 2 -c:a aac -b:a 224k "$2"
