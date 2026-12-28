# outfit.sh <name> <tripo url> <garment[:legs|:shoe]> ...  one outfit from its 3D model to the clothes the new bodies wear:
# fetched, laid on our body, cut by the recipe (assets-src/incoming/photo-clothes/<name>/recipe.json), bound for men and women
set -e; cd "$(dirname "${BASH_SOURCE[0]}")/../.."; N=$1; U=$2; shift 2; D=assets-src/incoming/photo-clothes/$N; H=assets-src/incoming/higgsfield/$N; mkdir -p $D $H
[ -s $H/tripo.glb ] || curl -s -o $H/tripo.glb "$U"
export BLENDER_USER_RESOURCES="$(cygpath -w "$PWD/assets-src/incoming/makehuman/blender")"; BL="${LOCALAPPDATA//\\//}/Programs/Blender Foundation/blender-5.2.6-windows-x64/blender.exe"
[ -s $D/fit.json ] || timeout 200 "$BL" -b --factory-startup --python scripts/people/fit3d.py -- $H/tripo.glb +x $D/fit.json 2>&1 | grep -E "^(scale|chest|belly|hips|thigh|shin|sleeves|check)" | cut -c1-160
timeout 500 "$BL" -b --python scripts/people/cutcloth.py -- $H/tripo.glb $D/fit.json $D $D/recipe.json > $D/log.txt 2>&1 || true; grep -E "pieces 1|pieces [0-9]+ largest|light one|off the skin|done|Error|Traceback" $D/log.txt | cut -c1-160
node scripts/people/photowear.mjs $D public/assets/characters/wear "$@" 2>&1 | grep -E "_m.*MB|rror|taken" | cut -c1-120
