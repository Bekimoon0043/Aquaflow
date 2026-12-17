#!/bin/bash
# Build the Lagoon project from nothing:  bash scripts/make-lagoon.sh <film.mp4> <template.aquapkg> <out.aquapkg> <work dir>
set -e; FILM=$1; TPL=$2; OUT=$3; W=$4; BL="${BLENDER:-/c/Program Files/Blender Foundation/Blender 4.2/blender.exe}"; mkdir -p "$W"
node scripts/lagoon-plan.mjs --write "$W/plan.json"
"$BL" -b --factory-startup --python-exit-code 1 --python scripts/lagoon-model.py -- "$W/plan.json" "$W/lagoon.glb" | grep "model ->"
python scripts/lagoon-picture.py "$W/tree.png"
[ -f "$W/song.m4a" ] || ffmpeg -v error -y -ss 86.3863 -t 64.8 -i "$FILM" -vn -af "afade=t=out:st=63.2:d=1.5" -c:a aac -b:a 192k "$W/song.m4a"
npx vite-node --root . scripts/build-lagoon.mjs "$TPL" "$W/lagoon.glb" "$W/song.m4a" "$W/tree.png" "$OUT"
