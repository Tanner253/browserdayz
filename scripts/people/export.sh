# bash export.sh p0 p1 ...: each person's mesh as numbers, in assets-src/incoming/makehuman/work
cd "$(dirname "${BASH_SOURCE[0]}")/../.."; M=assets-src/incoming/makehuman; export BLENDER_USER_RESOURCES="$(cygpath -w "$PWD/$M/blender")"
B="${LOCALAPPDATA//\\//}/Programs/Blender Foundation/blender-5.2.6-windows-x64/blender.exe"
for p in "$@"; do timeout 100 "$B" -b "$M/work/$p.blend" --python scripts/people/export.py -- "$M/work/$p" 2>&1 | grep -E "EXPORTED|Error|error|Traceback|line " & done; wait
