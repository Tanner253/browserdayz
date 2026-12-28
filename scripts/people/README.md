# The survivors' bodies and what they wear

One person's body for all of them (the owner, 2026-12-28: "one clean body, clothes that fit on it, like DayZ"): the men share a body below the neck, the woman has her own, each has a head of their own, and every garment is cut against those two bodies, so nothing is stretched over a body it was not made for.

1. `make.sh p0` … `p3`: the four people out of MakeHuman (CC0) by `p0.json` … `p3.json` (needs Blender, and MakeHuman's packs in `assets-src/incoming/makehuman`). `export.sh p0 p1 p2 p3` writes them as numbers.
2. `node scripts/people/bind.mjs 0` … `3`: weighted to the game's skeleton, `public/assets/characters/body_*.glb`.
3. Clothes, two ways:
   - `outfit.sh <name> <model address> <garment> …`: a whole dressed figure from pictures (image to 3D), laid on our body (`fit3d.py`), cut apart by a recipe (`cutcloth.py`) and bound (`photowear.mjs`).
   - `mhwear.sh` + `mhwear.mjs`: a garment of MakeHuman's own library (T-shirt, leather jacket, stab vest).
   - Vests, hats, belts and packs are the raw models, hung as they are (`GEAR` in src/game/avatar/gear.ts); balaclavas, one to a head: `balaclava.mjs`.
4. `wardrobe.sh`: every garment bound again from what was cut, after a body or the skeleton has changed.

Then look: `node scripts/lean.mjs` for the small copies, and the sandbox's `?bodies=` for all four side by side, front, back and sides, still and walking. Judge a body in the game's light, with a gun in its hands, never in Blender.
