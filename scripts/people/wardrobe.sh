#!/bin/bash
# Every garment bound to the bodies again, from what was cut: bash scripts/people/wardrobe.sh [tops|legs|shoes|vests|library] (all unsaid)
cd "$(dirname "${BASH_SOURCE[0]}")/../.."; C=assets-src/incoming/photo-clothes; L=public/assets/characters/wear; W=${1:-all}; p() { node scripts/people/photowear.mjs "$@" 2>&1 | grep -E "MB|rror|pressed| at " | cut -c1-170; }
if [ $W = all ] || [ $W = tops ]; then (p $C/army $L m65; p $C/flannel4 $L flannel; p $C/parka $L parka) & (p $C/softshell $L tactical_jacket; p $C/quilt $L telogreika; p $C/hoodie $L hoodie) & (p $C/smock $L smock; p $C/tactshirt $L combat_shirt; p $C/track $L tracksuit_jacket) & wait; fi
if [ $W = all ] || [ $W = library ]; then node scripts/people/mhwear.mjs $L tshirt leather_jacket ghillie_suit stab_vest 2>&1 | grep -E "MB|rror|pressed| at " | cut -c1-170; fi
if [ $W = all ] || [ $W = vests ]; then p assets-src/incoming/vest-cut $L chest_rig armor_vest heavy_armor plate_carrier; fi
if [ $W = all ] || [ $W = legs ]; then (p $C/army $L field_pants:legs; p $C/flannel4 $L cargo_pants:legs) & (p $C/softshell $L tracksuit_pants:legs; p $C/quilt $L jeans:legs) & (p $C/hoodie $L work_pants:legs; p $C/parka $L smock_pants:legs) & wait; fi
