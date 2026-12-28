# bash scripts/people/make.sh <name> [nopic]   -> assets-src/incoming/makehuman/work/<name>.blend, <name>_0..2.png
cd "$(dirname "${BASH_SOURCE[0]}")/../.."; H=assets-src/incoming/makehuman; export BLENDER_USER_RESOURCES="$(cygpath -m "$PWD/$H/blender")"
timeout 100 "${LOCALAPPDATA//\\//}/Programs/Blender Foundation/blender-5.2.6-windows-x64/blender.exe" -b --python scripts/people/make.py -- scripts/people/$1.json $H/work/$1.glb $([ -z "$2" ] && echo $H/work/$1.png) 2>&1 | grep -v "^Fra\|^Saved\|^$\|INFO\|WARN\|Read blend" | tail -${L:-24} | cut -c1-600
