#!/bin/bash
# Build the River Park demo from nothing:  bash scripts/make-riverpark.sh <template.aquapkg> <out.aquapkg> <work dir>
# The sculpture is written as FBX by Blender and brought in through AquaFlow's model importer, like a model
# from any other program; that step needs the render dev server (port 3021) and Edge (see import-model.mjs).
set -e; TPL=$1; OUT=$2; W=$3; BL="${BLENDER:-/c/Program Files/Blender Foundation/Blender 4.2/blender.exe}"; mkdir -p "$W"
node scripts/riverpark-plan.mjs --write "$W/plan.json"
"$BL" -b --factory-startup --python-exit-code 1 --python scripts/riverpark-model.py -- "$W/plan.json" "$W/site.glb" | grep "model ->"
"$BL" -b --factory-startup --python-exit-code 1 --python scripts/riverpark-sculpture.py -- "$W/plan.json" "$W/sculpture" | grep "sculpture ->"
node scripts/import-model.mjs "$W/sculpture.glb" "$W/sculpture/tiered_bowls.fbx" "$W/sculpture/sculpture_travertine.png" "$W/sculpture/sculpture_travertine_normal.png"
npx vite-node --root . scripts/build-riverpark.mjs "$TPL" "$W/site.glb" "$W/sculpture.glb" "$OUT"
