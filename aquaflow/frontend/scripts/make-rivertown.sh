#!/bin/bash
# Build "Fallowmere" (a river town at night: waterfalls, a river with boulders and weirs, old-town buildings, a bridge,
# a plaza fountain show) from nothing, run from aquaflow/frontend:
#   bash scripts/make-rivertown.sh <template.aquapkg> <out.aquapkg> <work dir> [<out.blend>]
# Downloads the ambientCG textures (CC0) into <work dir>/zips once, writes CREDITS.txt next to <out.aquapkg>.
set -eo pipefail; TPL=$1; OUT=$2; W=$3; BLEND=$4; BL="${BLENDER:-/c/Program Files/Blender Foundation/Blender 4.2/blender.exe}"
mkdir -p "$W/zips" "$W/tex"
TEX="Bricks094 Bricks113A Bricks076A Plaster003 RoofingTiles012A Planks037A:1024 PavingStones070 PavingStones128 Rock030 Rock051 Gravel023:1024 Grass005 Concrete034:1024 Metal027:1024"
for spec in $TEX; do id=${spec%%:*}; f="$W/zips/${id}_2K-JPG.zip"
  for k in 1 2 3 4 5 6; do
    python -I -c "import zipfile,sys; zipfile.ZipFile(sys.argv[1]).testzip()" "$f" 2>/dev/null && break
    curl -s -L -m 300 -o "$f" "https://ambientcg.com/get?file=${id}_2K-JPG.zip" || sleep 5
  done
done
python -I scripts/rivertown-textures.py "$W/zips" "$W/tex" $TEX
node scripts/rivertown-plan.mjs --write "$W/plan.json"
"$BL" -b --factory-startup --python-exit-code 1 --python scripts/rivertown-model.py -- "$W/plan.json" "$W/tex" "$W/site.glb" "$BLEND" 2>&1 | grep -E "model ->|Error|Traceback"
npx vite-node --root . scripts/build-rivertown.mjs "$TPL" "$W/site.glb" "$OUT"
cat > "$(dirname "$OUT")/CREDITS.txt" <<'TXT'
Fallowmere — river town at night (AquaFlow project)

Textures: ambientCG (https://ambientcg.com), all licensed CC0 1.0 Universal (public domain).
2K JPG sets; colour, OpenGL normal, roughness and ambient occlusion maps (metalness where the set has one).

  Bricks094          brick walls (upper floors of the brick houses, chimneys)
  Bricks113A         sandstone ashlar (ground floors, the arched bridge)
  Bricks076A         rough stone blocks (river quay walls, weir sills)
  Plaster003         plaster facades (tinted per house)
  RoofingTiles012A   clay roof tiles
  Planks037A         wood (doors, shutters, eaves, benches)
  PavingStones070    cobbled streets and promenades
  PavingStones128    stone slabs of the plaza
  Rock030            boulders in and along the river and the pool
  Rock051            the layered rock cliff of the waterfalls
  Gravel023          river and pool bed
  Grass005           grass on the hills and the cliff top
  Concrete034        stone trim (sills, cornices, coping, fountain rim, planters)
  Metal027           dark metal (railings, balconies, lamp posts)

Trees, people and the background buildings come from AquaFlow's own model library (see
aquaflow/frontend/public/models/venue/ASSET_SOURCES.md). The town, river, cliff, bridge and fountain
were modelled for this project by script (aquaflow/frontend/scripts/rivertown-*.py/mjs).
TXT
