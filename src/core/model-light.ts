// How light a model's own paint is, put right (2026-12-27, the owner: "we want everything ti look hyper realistic and
// consistent across the entire game"). The models come from many hands, and scripts/look-audit.mjs measured what each
// gives back of the light that falls on it: some gave back four parts in a thousand, where soot gives forty. Under one
// sun such a thing is a hole in the picture. Each is multiplied up to what the stuff it is made of gives back in life
// (soot and rubber 0.03 to 0.04, dark paint and leather 0.05, dead wood 0.09), its picture and its grain its own.
// The guns are not here: src/game/gun-look.ts.
import type { Material, MeshStandardMaterial, Object3D } from 'three';

const LIGHT: Record<string, number> = {
  trashbag: 6, heli_wreck: 7, balaclava: 5, wood_stove: 5.5, wood_stove_door: 5.5, sofa_02: 6.5, charcoal_lumps: 4.5, old_tyre: 2.8,
  fur_pelt: 2.6, bunker_house: 2, GreenChair_01: 1.9, helmet_k63: 1.8, combat_helmet: 1.6, ground_stab_vest: 1.7, beanie: 1.5,
  dead_tree_trunk: 2.4, covered_car: 2.6, rock_moss_set_01: 1.8, wooden_military_crate: 1.9, gun_rack: 1.7, painted_wooden_shelves: 1.7,
  painted_wooden_bench: 1.4, large_castle_door: 1.6, bb_garage: 1.6, mine_portal: 1.7, buffer_stop: 1.5, ore_cart: 1.6, gondola_wagon: 1.6,
  tractor_wreck: 1.5, junk_heap: 1.5, scrap_pile: 1.5, metal_jerrycan_green: 1.5, binoculars: 1.7, plate_carrier: 1.4, seadogs_compass: 1.4,
  // (white things are 0.8 at the very most, fresh snow; washed cotton and old paint less)
  folded_blanket: 0.7, ceiling_arm: 0.8, computer_cart: 0.8, saline_bag: 0.85, fence_white: 0.8,
};
const done = new WeakSet<Material>();

/** by the address it came from: its own copies for further off are the same thing */
export function modelLight(url: string, root: Object3D) {
  const by = LIGHT[url.split('/').pop()!.replace(/(_lod\d+|_far\d*|_hi|_lean|_map)*\.glb.*$/, '')];
  if (!by) return;
  root.traverse((o) => {
    const m = (o as unknown as { material?: Material | Material[] }).material;
    for (const one of m ? (Array.isArray(m) ? m : [m]) : []) {
      const std = one as MeshStandardMaterial;
      if (!std.isMeshStandardMaterial || !std.map || done.has(one)) continue;
      done.add(one);
      std.color.multiplyScalar(by);
    }
  });
}
