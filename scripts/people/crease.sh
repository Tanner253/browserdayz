# bash crease.sh <garment> <top|legs> [fine 60] [looseness .05] [bend .3] [frames 30] [quick]
cd "$(dirname "${BASH_SOURCE[0]}")/../.."; M=assets-src/incoming/makehuman; export BLENDER_USER_RESOURCES="$(cygpath -w "$PWD/$M/blender")"
timeout 580 "${LOCALAPPDATA//\\//}/Programs/Blender Foundation/blender-5.2.6-windows-x64/blender.exe" -b "$M/work/p0.blend" --python scripts/people/crease.py -- "$M/work/p0" "$(find $M/x -name "$1.mhclo" | head -1)" $2 ${3:-60} ${4:-.05} ${5:-.3} ${6:-30} $7 2>&1 | grep -vE "mpfb.init|^$|Saved|Fra:" | cut -c1-240 | tail -25
