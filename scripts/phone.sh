# bash scripts/phone.sh <play script> <out dir> [play.mjs]: the game as a phone has it (?touch=1, a phone's own settings, a phone's screen on its side), its memory counted (window.__mem)
cd /c/Users/perci/source/repos/Zona
PLAY_GFX='{"scale":0.85,"msaa":2,"ao":"off","shadows":"low","foliage":"medium","fpsLimit":0,"volume":0,"draw":800,"grass":false}' PLAY_PRE=progress/up/phone-pre.js PLAY_LOCK=0 PLAY_PORT=9411 PLAY_LIMIT=${LIMIT:-300} timeout 420 node assets-src/_wf/me/${3:-play.mjs} "$1" "$2" 844 390 "${PAGE:-http://localhost:5173}/zona?quick&touch=1&server=http://127.0.0.1:9$Q" 2>&1
