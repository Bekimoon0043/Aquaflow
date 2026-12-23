#!/bin/bash
# Build "River Study" (a natural river landscape in daylight for judging realistic water: mossy chute, boulder rapids,
# a wide calm reach, a curtain fall into a pool, basalt steps, a wide shallow pebble reach) from nothing, run from aquaflow/frontend:
#   bash scripts/make-riverstudy.sh <template.aquapkg> <out.aquapkg> <work dir> [<out.blend>]
# Downloads the ambientCG textures (CC0) into <work dir>/zips once, writes CREDITS.txt next to <out.aquapkg>.
# The template is any AquaFlow package (only its project settings are kept), e.g. Fallowmere_River_Town.aquapkg.
set -eo pipefail; TPL=$1; OUT=$2; W=$3; BLEND=$4; BL="${BLENDER:-/c/Program Files/Blender Foundation/Blender 4.2/blender.exe}"
mkdir -p "$W/zips" "$W/tex" "$W/work"
TEX="Rock035 Rock031 Rock030 Rock022 Rock012:1K Rock041:1K Rocks022 Gravel022:1K Ground037 Ground085 Grass004 Moss002:1K Moss003:1K Bark012:1K Bark001:1K Leaf001"
for spec in $TEX; do id=${spec%%:*}; r=${spec#*:}; [ "$r" = "$spec" ] && r=2K; f="$W/zips/${id}_${r}-JPG.zip"
  for k in 1 2 3 4 5 6 7 8; do
    python -I -c "import zipfile,sys; zipfile.ZipFile(sys.argv[1]).testzip()" "$f" 2>/dev/null && break
    curl -s -L -C - -m 900 -A "Mozilla/5.0" -o "$f" "https://ambientcg.com/get?file=${id}_${r}-JPG.zip" || { [ $k -gt 3 ] && rm -f "$f"; sleep 5; }
  done
done
python -I scripts/riverstudy-textures.py "$W/zips" "$W/tex" $TEX
node scripts/riverstudy-plan.mjs --write "$W/work/plan.json"
"$BL" -b --factory-startup --python-exit-code 1 --python scripts/riverstudy-model.py -- "$W/work/plan.json" "$W/tex" "$W/work/site.glb" "$BLEND" 2>&1 | grep -E "^\[|Error|Traceback"
npx vite-node --root . scripts/build-riverstudy.mjs "$TPL" "$W/work/site.glb" "$OUT"
cat > "$(dirname "$OUT")/CREDITS.txt" <<'TXT'
River Study — a natural river landscape in daylight (AquaFlow project)

Textures: ambientCG (https://ambientcg.com), all licensed CC0 1.0 Universal (public domain).
JPG sets (2K unless noted 1K); colour, OpenGL normal, roughness and ambient occlusion maps.

  Rock035            wet dark rock: the curtain ledge face and its knuckles, the basalt channel, boulders at the foot of the fall
  Rock031            basalt ledges and the flat rock round the pool, basalt blocks
  Rock030            grey angular boulders of the rapids, rocky banks
  Rock022            the layered cliff, far mountain rock
  Rock012 (1K)       base of the mossy boulders
  Moss002 (1K)       moss baked onto the tops of the mossy boulders
  Moss003 (1K)       forest canopy seen from afar on the outer hills
  Rock041 (1K)       river-worn pebbles, cobbles and stones (four tints)
  Rocks022           pebble bed of the shallow reach and the dry gravel bar
  Gravel022 (1K)     gravel bed of the chute, the rapids, the upper reach and the pool
  Ground037          mossy forest ground
  Ground085          forest floor
  Grass004           meadow
  Bark012, Bark001 (1K)   tree bark
  Leaf001            the leaves of the trees and bushes (painted into leaf-spray atlases by riverstudy-textures.py)

Everything else (terrain, river beds, ledges, rocks, trees, bushes) was modelled for this project by script
(aquaflow/frontend/scripts/riverstudy-*.py/mjs/sh) in Blender 4.2.
TXT
