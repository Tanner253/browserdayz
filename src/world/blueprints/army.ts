// The army's: the long hut, the tent, the barracks, the strong room, the guard post.
import { door, late, win, type Blueprint } from './types';

export function tentPlan(): Blueprint {
  // The army's tent (a download: `tent_military`), all of it the model's: canvas on a frame, one room, six
  // windows, and its doorway in the end that is this building's front. It has no floor but the ground. Cots
  // down one side, a table and the cases down the other. (Its walls lean in: nothing stands within half a
  // metre of them.)
  return {
    w: 6.3, d: 8.5, h: 2.2, ext: 'planks_ext', int: 'planks', floor: 'floor_wood', roof: 'roof_iron', roofType: 'flat',
    whole: { model: 'tent_military', lift: 0, surface: 'cloth', floors: [], doors: [] },
    walls: [],
    furniture: [
      { id: 'old_bed_frame', x: -1.55, z: -2.9, rot: 0 },
      { id: 'old_bed_frame', x: -1.55, z: -0.5, rot: 0 },
      { id: 'old_bed_frame', x: 1.55, z: -2.9, rot: 0 },
      { id: 'WoodenTable_01', x: 1.75, z: 0.3, rot: Math.PI / 2 },
      { id: 'weapons_case', x: 1.5, z: 2.2, rot: 0.25 },
    ],
    loot: [
      [-1.55, 0.5, -2.9], [-1.55, 0.5, -0.5], [1.55, 0.5, -2.9], [1.75, 0.57, 0.0], [1.75, 0.57, 0.6],
      [0, 0.02, -3.3], [-1.5, 0.02, 1.6], [0.1, 0.02, 0.4],
    ],
    usage: ['Military'],
  };
}

export function hutPlan(): Blueprint {
  // The long hut: a room of beds, and at the end the door is in, a lobby with a store room off it under the
  // one small high window. The openings are the model's own, to the millimetre (see `old_barrack` in
  // scripts/assets.config.mjs): where its picture of a window was there is a window, and a door where its door was.
  const four = [win(-5.549, -4.371, 0.833, 2.178), win(-3.1, -1.922, 0.833, 2.178), win(-0.651, 0.527, 0.833, 2.178), win(1.798, 2.977, 0.833, 2.178)];
  return {
    w: 13.52, d: 4.96, h: 2.3, ext: 'plaster_ext', int: 'int_plaster', floor: 'floor_wood', roof: 'roof_iron', roofType: 'gable',
    // (its outside was that model until 2026-12-27: one picture of 13 metres of wall, a smear at arm's length, and the
    // same stains on all eighteen of them. Its measures stay, as the server's walls are laid by them.)
    shell: { lift: 0.23, ridge: 3.33, eave: 2.22, out: 3.4 },
    walls: [
      { side: 'front', ext: 'plaster_ext', int: 'int_plaster', openings: [...four, win(4.248, 5.426, 1.711, 2.178)] },
      { side: 'back', ext: 'plaster_ext', int: 'int_plaster', openings: [...four, win(4.248, 5.426, 0.833, 2.178)] },
      { side: 'left', ext: 'plaster_ext', int: 'int_plaster', openings: [] },
      { side: 'right', ext: 'plaster_ext', int: 'int_plaster', openings: [door(-1.79, -0.913, 2.003)] },
      { side: 'inner', from: [3.6, -2.28], to: [3.6, 2.28], ext: 'int_plaster', int: 'int_plaster', openings: [door(-0.9, 0.0)] },
      { side: 'inner', from: [3.7, 0.9], to: [6.56, 0.9], ext: 'int_plaster', int: 'int_plaster', openings: [door(4.0, 4.9)] },
    ],
    furniture: [
      { id: 'old_bed_frame', x: -5.95, z: -1.25, rot: 0 },
      { id: 'old_bed_frame', x: -4.35, z: -1.25, rot: 0 },
      { id: 'old_bed_frame', x: -2.75, z: -1.25, rot: 0 },
      { id: 'old_bed_frame', x: -1.15, z: -1.25, rot: 0 },
      { id: 'old_bed_frame', x: 0.45, z: -1.25, rot: 0 },
      { id: 'old_bed_frame', x: 2.05, z: -1.25, rot: 0 },
      { id: 'painted_wooden_cabinet', x: -6.26, z: 1.2, rot: Math.PI / 2 },
      { id: 'Shelf_01', x: -3.73, z: 2.14, rot: Math.PI },
      { id: 'WoodenTable_01', x: -0.9, z: 1.5, rot: 0 },
      { id: 'painted_wooden_chair_01', x: -1.3, z: 1.97, rot: Math.PI },
      { id: 'painted_wooden_chair_01', x: -0.5, z: 0.9, rot: 0 },
      { id: 'weapons_case', x: 2.8, z: 1.9, rot: 0 },
      // the lobby
      { id: 'Shelf_01', x: 6.0, z: 0.66, rot: Math.PI },
      // the store room
      { id: 'steel_frame_shelves_01', x: 6.29, z: 1.64, rot: -Math.PI / 2, scale: 0.1 },
      { id: 'wooden_crate_01', x: 5.3, z: 1.95, rot: 0 },
      // (2026-10-13: a locker, on the pier between the third window and the fourth)
      { id: 'steel_locker', x: 1.16, z: 1.98, rot: Math.PI },
      // (a stool-high cupboard between each two beds, and the stove that kept them from freezing)
      ...[-5.15, -3.55, -1.95, -0.35, 1.25].map((x) => ({ id: 'painted_wooden_nightstand', x, z: -2.0, rot: 0 })),
      { id: 'wood_stove', x: 3.2, z: 0.75, rot: -Math.PI / 2 },
    ],
    loot: [
      [-5.95, 0.48, -0.85], [-4.35, 0.48, -0.85], [-2.75, 0.48, -0.85], [-1.15, 0.48, -0.85], [0.45, 0.48, -0.85], [2.05, 0.48, -0.85],
      [-6.26, 1.2, 1.2], [-3.73, 0.44, 2.09], [-3.73, 1.24, 2.09], [-1.2, 0.57, 1.5], [-0.6, 0.57, 1.5],
      [6.0, 0.44, 0.61], [6.0, 1.24, 0.61],
      [6.29, 0.14, 1.64], [6.29, 0.74, 1.64], [6.29, 1.34, 1.64],
      [-2.0, 0.02, 0.3], [1.0, 0.02, 0.9], [-5.0, 0.02, 1.0], [4.6, 0.02, -0.6],
    ],
    usage: ['Military', 'Hunting'],
  };
}

export function barracksPlan(): Blueprint {
  // One long room of beds with a table to eat at, and at the end of it, behind a door, the
  // room where the arms were kept.
  return {
    w: 13, d: 6.5, h: 2.8, ext: 'brick_ext', int: 'int_plaster', floor: 'floor_concrete', roof: 'roof_iron', roofType: 'gable',
    walls: [
      { side: 'front', ext: 'brick_ext', int: 'int_plaster', openings: [win(-5.4, -4.2), win(-2.7, -1.5), door(-0.5, 0.5), win(1.5, 2.7), win(4.4, 5.6, 1.4, 2.1)] },
      { side: 'back', ext: 'brick_ext', int: 'int_plaster', openings: [win(-4.9, -3.9, 1.45, 2.1), win(-1.7, -0.7, 1.45, 2.1), win(4.4, 5.4, 1.5, 2.1)] },
      // (a door in its end wall: thirteen metres of beds had one way out, and it was the way everybody came in)
      { side: 'left', ext: 'brick_ext', int: 'int_plaster', openings: [late(-0.75, 0.25)] },
      { side: 'right', ext: 'brick_ext', int: 'int_plaster', openings: [] },
      { side: 'inner', from: [3.6, -3.05], to: [3.6, 3.05], ext: 'int_plaster', int: 'int_plaster', openings: [door(0.6, 1.6)] },
    ],
    furniture: [
      { id: 'old_bed_frame', x: -5.6, z: -2.0, rot: 0 },
      { id: 'old_bed_frame', x: -4.0, z: -2.0, rot: 0 },
      { id: 'old_bed_frame', x: -2.4, z: -2.0, rot: 0 },
      { id: 'old_bed_frame', x: -0.8, z: -2.0, rot: 0 },
      { id: 'old_bed_frame', x: 0.8, z: -2.0, rot: 0 },
      { id: 'painted_wooden_cabinet', x: 2.5, z: -2.75, rot: 0 },
      { id: 'Shelf_01', x: -3.45, z: 2.91, rot: Math.PI },
      { id: 'WoodenTable_01', x: -2.6, z: 1.4, rot: 0 },
      { id: 'painted_wooden_chair_01', x: -2.9, z: 2.15, rot: Math.PI },
      { id: 'painted_wooden_chair_01', x: -2.2, z: 0.7, rot: 0 },
      { id: 'weapons_case', x: -5.95, z: 1.6, rot: Math.PI / 2 },
      // the arms room
      { id: 'steel_frame_shelves_01', x: 6.03, z: -2.0, rot: -Math.PI / 2, scale: 0.1 },
      { id: 'steel_frame_shelves_01', x: 6.03, z: -0.7, rot: -Math.PI / 2, scale: 0.1 },
      { id: 'metal_office_desk', x: 5.0, z: 2.35, rot: 0 },
      { id: 'SchoolChair_01', x: 5.32, z: 1.6, rot: 0 },
      { id: 'weapons_case', x: 4.7, z: -2.75, rot: 0 },
      { id: 'weapons_case', x: 4.0, z: -1.1, rot: Math.PI / 2 },
      // (2026-10-13: the men's lockers, at the end of the room of beds, against the wall of the arms room)
      { id: 'steel_locker', x: 3.2, z: -0.6, rot: -Math.PI / 2 },
      { id: 'steel_locker', x: 3.2, z: -1.75, rot: -Math.PI / 2 },
      // (and the arms room's gun rack, on its end wall between the shelves and the desk: "more of the new weapon
      // lockers ... in military locations", the owner, 2026-10-18. Its back a finger off the plaster, at 6.3: stood
      // by eye at 6.09, it was 9 cm into the wall in every barracks, "the weapon rack in zstava and pretty much all
      // location slips into the wall", 2026-10-19)
      { id: 'gun_rack', x: 5.98, z: 0.97, rot: -Math.PI / 2 },
      // (a cupboard between each two beds, the stove at the end of the room, a bench under the window to pull boots on)
      ...[-4.8, -3.2, -1.6, 0].map((x) => ({ id: 'painted_wooden_nightstand', x, z: -2.76, rot: 0 })),
      { id: 'wood_stove', x: -5.98, z: 2.66, rot: Math.PI / 2 },
      { id: 'painted_wooden_bench', x: 1.75, z: 2.76, rot: Math.PI },
    ],
    loot: [
      [5.0, 0.02, 0.3], [4.9, 0.02, -1.6],
      [-5.6, 0.48, -1.6], [-4.0, 0.48, -1.6], [-2.4, 0.48, -1.6], [-0.8, 0.48, -1.6], [0.8, 0.48, -1.6],
      [2.5, 1.2, -2.75], [-3.45, 0.44, 2.86], [-3.45, 1.24, 2.86], [-2.9, 0.57, 1.4], [-2.3, 0.57, 1.4],
      [6.03, 0.14, -2.0], [6.03, 0.74, -2.0], [6.03, 1.34, -2.0], [6.03, 0.14, -0.7], [6.03, 0.74, -0.7], [6.03, 1.34, -0.7],
      [4.5, 0.81, 2.35], [5.5, 0.81, 2.35],
      [-0.4, 0.02, 1.6], [2.2, 0.02, 0.6], [-4.8, 0.02, 0.2],
    ],
    usage: ['Military'], threw: 12,
  };
}

export function blockhousePlan(): Blueprint {
  // (a strong room with no business being looked into: poured walls, firing slits under the roof, and the one door. As many places for things as a guard post, which it replaced)
  return {
    w: 6.4, d: 4.4, h: 3, ext: 'concrete', int: 'concrete', floor: 'floor_concrete', roof: 'concrete', roofType: 'flat',
    walls: [
      { side: 'front', ext: 'concrete', int: 'concrete', openings: [win(-2.7, -1.5, 2.2, 2.45), door(-0.5, 0.5), win(1.5, 2.7, 2.2, 2.45)] },
      { side: 'back', ext: 'concrete', int: 'concrete', openings: [win(-0.7, 0.7, 2.2, 2.45)] },
      { side: 'left', ext: 'concrete', int: 'concrete', openings: [win(-0.7, 0.7, 2.2, 2.45)] },
      { side: 'right', ext: 'concrete', int: 'concrete', openings: [win(-0.7, 0.7, 2.2, 2.45)] },
    ],
    furniture: [
      { id: 'metal_office_desk', x: -1.6, z: -1.6, rot: 0 },
      { id: 'SchoolChair_01', x: -1.4, z: -0.7, rot: Math.PI },
      { id: 'weapons_case', x: 2.3, z: 1.25, rot: Math.PI / 2 },
      { id: 'Shelf_01', x: -2.85, z: 0.6, rot: Math.PI / 2 },
    ],
    loot: [[-2.1, 0.81, -1.6], [-1.1, 0.81, -1.6], [2.3, 0.48, 1.25], [-2.88, 0.44, 0.6], [-2.88, 1.24, 0.6], [0.6, 0.02, -1.2]],
    usage: ['Military'],
  };
}

export function guardpostPlan(): Blueprint {
  return {
    w: 4.4, d: 4.4, h: 2.6, ext: 'concrete', int: 'concrete', floor: 'floor_concrete', roof: 'concrete', roofType: 'flat',
    walls: [
      { side: 'front', ext: 'concrete', int: 'concrete', openings: [win(-2.0, -0.8, 1.1, 1.65), door(-0.5, 0.5), win(0.8, 2.0, 1.1, 1.65)] },
      { side: 'back', ext: 'concrete', int: 'concrete', openings: [win(-1.2, 1.2, 1.1, 1.65)] },
      { side: 'left', ext: 'concrete', int: 'concrete', openings: [win(-1.4, 0.0, 1.1, 1.65)] },
      { side: 'right', ext: 'concrete', int: 'concrete', openings: [win(-1.2, 1.2, 1.1, 1.65)] },
    ],
    furniture: [
      { id: 'metal_office_desk', x: 0, z: -1.6, rot: 0 },
      { id: 'SchoolChair_01', x: 0.2, z: -0.7, rot: Math.PI },
      { id: 'weapons_case', x: 1.35, z: 1.25, rot: Math.PI / 2 },
      { id: 'Shelf_01', x: -1.85, z: 0.6, rot: Math.PI / 2 },
    ],
    loot: [[-0.5, 0.81, -1.6], [0.5, 0.81, -1.6], [1.35, 0.48, 1.25], [-1.88, 0.44, 0.6], [-1.88, 1.24, 0.6], [-0.6, 0.02, 1.2]],
    usage: ['Military'],
  };
}
