// Where people lived: the houses of the villages, the cabin, the brick block and the plank house on piles.
import type { RNG } from '../../core/noise';
import { Floor, inner, PI, Q } from '../big-buildings';
import { door, gap, late, win, type Blueprint, type MatKey } from './types';

/**
 * The village house of one floor (redrawn 2026-12-27, the owner: "buildings can and should be redone they not look
 * realistic enough": it was two rooms with a table adrift in each). As such a house is laid out: a cold entry behind the
 * front door with the bench for boots; the kitchen behind it, its table under the window, the masonry stove against the
 * wall it shares with the bedroom, a door to the yard; the sitting room on the street, and the bedroom behind that with
 * its closet. The front door, the cooker and the cupboard stand where they stood (what players left in them is known by
 * where they stand), and its places for things are as many and in the same order.
 */
export function houseSmallPlan(ext: MatKey, rng: RNG): Blueprint {
  const M = 0.4, HALL = 1.2, BED = -0.3, g = new Floor();
  g.top('electric_stove', -3.4, -2.68, 0, 0.88).top('painted_wooden_cabinet', -3.45, -1.7, Q, 1.2).top('WoodenTable_01', -3.4, 0.05, Q, 0.57, 2).put('painted_wooden_chair_01', -2.75, 0.4, -Q).put('painted_wooden_chair_01', -2.72, -0.5, -Q - 0.35)
    .put('scandinavian_masonry_heater', -0.2, -0.45, -Q).put('med_sink', -2.5, -2.68, 0);
  g.bed(3.25, -2.0).put('painted_wooden_nightstand', 2.48, -2.78, 0);
  g.case('wooden_bookshelf_worn', 3.48, 2.2, -Q, [0.56, 1.02]).case('Shelf_01', 1.0, 2.9, PI, [0.44, 1.24]).put('sofa_02', 2.72, 0.28, 0).put('painted_wooden_nightstand', 2.05, 2.76, PI).put('Television_01', 2.05, 2.74, PI, 0.62);
  g.put('painted_wooden_bench', -3.5, 2.3, Q).put('painted_wooden_stool', -0.15, 2.78, 0.3);
  g.floor([-2.7, 1.7], [2.0, 1.5]);
  return {
    w: 8, d: 6.5, h: 2.8, ext, int: 'int_painted', floor: rng.chance(0.5) ? 'floor_wood' : 'floor_lino',
    roof: rng.chance(0.6) ? 'roof_tiles' : 'roof_iron', roofType: 'gable', threw: 9,
    walls: [
      { side: 'front', ext, int: 'int_painted', openings: [door(-2.1, -1.1), win(1.5, 2.6)] },
      { side: 'back', ext, int: 'int_painted', openings: [win(-2.9, -2.1), late(-1.5, -0.6), win(1.6, 2.7)] },
      { side: 'left', ext, int: 'int_painted', openings: [win(-0.5, 0.6), win(1.9, 2.6)] },
      { side: 'right', ext, int: 'int_painted', openings: [win(0.1, 1.2)] },
      inner([M, -3.05], [M, 3.05], [door(1.5, 2.4)], 'int_plaster'),
      // a closet in the corner of the bedroom, a door on it: room for one to stand in with the door shut
      { ...inner([1.4, -3.05], [1.4, -1.95], [door(-2.9, -2.1)], 'int_plaster'), still: true },
      inner([0.5, -1.85], [1.5, -1.85], [], 'int_plaster'),
      inner([-3.8, HALL], [M - 0.1, HALL], [late(-0.8, 0.1)], 'int_plaster'),
      inner([M + 0.1, BED], [3.8, BED], [late(0.7, 1.6)], 'int_plaster'),
    ],
    furniture: g.furniture, loot: g.loot,
    usage: ['Village', 'Town'],
  };
}

/**
 * The brick house (redrawn 2026-12-27: three bare rooms side by side). A hall; on its left the sitting room and behind
 * that the bedroom with its closet, on its right the wash room, where the shelves of jars are; behind it the room they
 * ate in, the masonry stove at its back to the hall, open to the kitchen and the kitchen's door to the yard.
 */
export function houseBrickPlan(): Blueprint {
  const L = -1.6, R = 2.0, g = new Floor(), white = 'int_plaster' as const;
  g.bed(-4.5, -2.45).put('painted_wooden_nightstand', -3.72, -3.26, 0).put('painted_wooden_chair_01', -4.6, -0.5, PI - 0.2);
  g.top('painted_wooden_cabinet', -2.45, 3.2, PI, 1.2).case('wooden_bookshelf_worn', -4.76, 2.05, Q, [0.56, 1.02]).put('sofa_02', -3.0, 0.58, 0).put('painted_wooden_nightstand', -3.75, 3.24, PI).put('Television_01', -3.75, 3.2, PI, 0.62);
  g.top('WoodenTable_01', 0.3, -1.75, 0, 0.57, 2).put('painted_wooden_chair_01', 0.65, -1.07, PI).put('painted_wooden_chair_01', 0.0, -2.43, 0).case('Shelf_01', 1.3, -3.4, 0, [0.44, 1.24]).put('scandinavian_masonry_heater', -1.0, 0.7, PI);
  g.top('electric_stove', 4.65, -3.18, 0, 0.88).put('painted_wooden_table', 4.44, -0.6, Q).put('painted_wooden_shelves', 2.12, -2.7, Q).put('painted_wooden_stool', 3.5, -1.1, 0.5);
  g.shelves(4.77, 2.5, -Q).put('med_sink', 2.75, 1.5, 0).put('mop_bucket', 4.5, 1.5, 0.3).put('painted_wooden_stool', 2.5, 3.2, 0.2);
  g.put('painted_wooden_bench', 1.25, 3.2, PI);
  g.floor([-3.2, 1.8], [3.0, 0.3]);
  return {
    w: 10.5, d: 7.5, h: 2.9, ext: 'brick_ext', int: white, floor: 'floor_lino', roof: 'roof_iron', roofType: 'gable', threw: 14,
    walls: [
      { side: 'front', ext: 'brick_ext', int: white, openings: [win(-4.5, -3.3), door(-0.4, 0.6), win(3.0, 4.2)] },
      { side: 'back', ext: 'brick_ext', int: white, openings: [win(-3.7, -2.8), win(-0.6, 0.6), door(3.0, 4.0)] },
      { side: 'left', ext: 'brick_ext', int: white, openings: [win(-1.3, -0.2), win(0.3, 1.2)] },
      { side: 'right', ext: 'brick_ext', int: white, openings: [win(-1.2, 0.0)] },
      inner([L, -3.55], [L, 3.55], [door(1.75, 2.65), late(-1.9, -1.0)], white, white),
      inner([R, -3.55], [R, 3.55], [door(1.9, 2.8), gap(-1.6, -0.3)], white, white),
      // a closet in the corner of the bedroom, a door on it: room for one to stand in with the door shut
      { ...inner([-2.6, -3.55], [-2.6, -2.45], [door(-3.4, -2.6)], white, white), still: true },
      inner([-2.7, -2.35], [L - 0.1, -2.35], [], white, white),
      inner([-5.05, 0], [L - 0.1, 0], [], white, white),
      inner([L + 0.1, 1.3], [R - 0.1, 1.3], [late(0.75, 1.65)], white, white),
      inner([R + 0.1, 1.0], [5.05, 1.0], [], white, white),
    ],
    furniture: g.furniture, loot: g.loot,
    usage: ['Village', 'Town'],
  };
}

export function townhousePlan(): Blueprint {
  // The brick block of two floors (a download: `house_interior` in scripts/assets.config.mjs), all of it the
  // model's: a stair that turns on itself, a balcony over the front door, and one bare room a floor in the shape of a
  // cross. The rooms are ours since 2026-12-27: the hall, a kitchen, a wash room, a bedroom and the living room; above,
  // three bedrooms and a wash room off a landing, and the stair walled in, which was an open hole in the floor. Measured from its file: floors at 0.18 and 3.474 over its own ground, doorways where the leaves hang.
  const P = 'int_whole' as const;
  return {
    w: 11.32, d: 14.6, h: 3.114, ext: 'brick_ext', int: 'int_plaster', floor: 'floor_wood', roof: 'roof_iron', roofType: 'flat',
    whole: {
      model: 'house_interior', lift: 0.18, surface: 'concrete', floors: [3.294, 3.302], top: 6.5,
      rooms: [{ y: 3.294, h: 3.117, walls: [
        inner([-3.83, -2.65], [5.4, -2.65], [late(-1.6, -0.7), late(1.4, 2.3)], P, P), inner([0.2, -7.04], [0.2, -2.75], [], P, P),
        inner([-1.95, -2.55], [-1.95, 0.57], [late(-1.9, -1.1)], P, 'tile_wall'),
        // (the front bedroom, and the stair shut off from it)
        inner([-2.3, 0.65], [2.6, 0.65], [late(-0.6, 0.3)], P, P), inner([1.29, 0.75], [1.29, 4.25], [], P, P), inner([1.39, 4.15], [3.82, 4.15], [], P, P),
      ] }],
      doors: [
        // (the front doorway is as wide as a pair of doors: a leaf hung on each jamb)
        { x: -3.88, y: 0, z: -3.346, rot: -Math.PI / 2, w: 0.915, h: 2.17 },
        { x: -3.88, y: 0, z: -1.504, rot: Math.PI / 2, w: 0.915, h: 2.17 },
        // the side door, and the one out onto the balcony
        { x: 3.873, y: 0, z: 4.956, rot: -Math.PI / 2, w: 1.05, h: 2.17 },
        { x: -3.88, y: 3.294, z: -4.508, rot: -Math.PI / 2, w: 1.05, h: 2.14 },
      ],
      sashes: [
        ['right', 5.56, -4.88, -4.16, 0.96, 2.2], ['right', 5.56, -2.78, -2.06, 0.96, 2.2], ['right', 5.56, -0.68, 0.02, 0.96, 2.2],
        ['right', 5.56, -4.62, -3.38, 4.22, 5.46], ['right', 5.56, -1.48, -0.22, 4.22, 5.46], ['right', 3.99, 1.4, 2.18, 4.22, 5.46],
        ['right', 3.99, 3.54, 4.32, 4.22, 5.46], ['right', 3.99, 5.68, 6.46, 4.22, 5.46], ['left', 3.99, -5.16, -3.92, 0.96, 2.2],
        ['left', 3.99, -0.92, 0.32, 0.96, 2.2], ['front', 7.22, -0.94, 0.94, 0.96, 2.2], ['front', 7.22, -1.42, -0.18, 4.22, 5.46],
        ['front', 7.22, 1.74, 2.98, 4.22, 5.46], ['back', 7.22, -1.72, 0.14, 0.96, 2.2], ['back', 7.22, 1.42, 3.3, 0.96, 2.2],
        ['back', 7.22, -1.68, -0.96, 4.22, 5.46], ['back', 7.22, 0.42, 1.14, 4.22, 5.46], ['back', 7.22, 2.52, 3.24, 4.22, 5.46],
        ['left', 3.99, -2.52, -0.64, 4.36, 5.46],
        // (and the wall set back beside the balcony, passed over at first: five bare holes)
        ['left', 2.42, 1.18, 2.42, 0.96, 2.2], ['left', 2.42, 3.32, 4.56, 0.96, 2.2], ['left', 2.42, 5.46, 6.7, 0.96, 2.2],
        ['left', 2.42, 1.4, 2.64, 4.22, 5.46], ['left', 2.42, 4.62, 5.86, 4.22, 5.46],
      ],
    },
    walls: [
      // (the wall between hall and kitchen, the wash room by the front door, a bedroom at the east end, the living room to the front)
      inner([-3.83, -3.55], [5.4, -3.55], [late(-3.2, -2.45), late(0.2, 1.1)], P, P), inner([-2.3, -5.46], [-2.3, -3.65], [], P, 'tile_wall'),
      inner([3.0, -3.45], [3.0, 0.57], [late(-1.5, -0.6)], P, P), inner([-2.3, 0.65], [1.21, 0.65], [late(-1.0, 0.1)], P, P),
    ],
    furniture: [
      { id: 'WoodenTable_01', x: 0.6, z: -5.6, rot: 0 },
      { id: 'painted_wooden_chair_01', x: 0.2, z: -4.95, rot: Math.PI },
      { id: 'painted_wooden_chair_01', x: 1.0, z: -6.25, rot: 0 },
      // ("the white shelves clip through the walls on the 2 store red birck buildings of kamenka", 2026-10-12.
      // Two things were wrong, both found by rays through the model's own file (assets-src/_wf/me/ray-at.mjs).
      // A thing is stood by its middle, so a shelf a quarter of a metre deep with its middle at 7.02 had its
      // back half in a wall whose inner face is at 7.038. And the walls at the two ends are mostly window: the
      // cabinet stood across one, and the shelf upstairs filled the metre between two, frame to frame. Each is
      // now against a stretch of wall with nothing in it: the shelf beside the front window, the cabinet on
      // the side wall of the back room, the shelf upstairs on the other side wall of the room over it.)
      { id: 'painted_wooden_cabinet', x: -1.9, z: -6.1, rot: Math.PI / 2 },
      { id: 'Shelf_01', x: -1.68, z: 6.9, rot: Math.PI },
      // upstairs
      { id: 'old_bed_frame', x: -1.6, z: -5.95, rot: 0, y: 3.294 },
      { id: 'old_bed_frame', x: 4.65, z: -4.3, rot: 0, y: 3.294 },
      { id: 'painted_wooden_cabinet', x: 0.78, z: 6.72, rot: Math.PI, y: 3.294 },
      { id: 'Shelf_01', x: 3.68, z: -6.2, rot: -Math.PI / 2, y: 3.294 },
      // (and what makes rooms of them, since 2026-12-27. None of this is searched, so no box or place anybody knows is
      // renumbered.) The kitchen, the wash room, the hall
      { id: 'med_sink', x: 3.46, z: -6.2, rot: -Math.PI / 2 },
      { id: 'scandinavian_masonry_heater', x: 2.5, z: -4.34, rot: Math.PI },
      { id: 'painted_wooden_bench', x: 5.12, z: -4.5, rot: -Math.PI / 2 },
      { id: 'med_sink', x: -3.46, z: -4.55, rot: Math.PI / 2 },
      { id: 'mop_bucket', x: -2.86, z: -5.18, rot: 0 },
      { id: 'painted_wooden_bench', x: -1.2, z: -3.18, rot: 0 },
      { id: 'painted_wooden_shelves', x: 2.3, z: -3.24, rot: 0 },
      // the bedroom below, the living room
      { id: 'old_bed_frame', x: 4.9, z: -2.4, rot: 0 },
      { id: 'painted_wooden_nightstand', x: 4.15, z: -3.17, rot: 0 },
      { id: 'painted_wooden_chair_01', x: 4.9, z: 0.1, rot: Math.PI - 0.3 },
      { id: 'sofa_02', x: -1.82, z: 3.1, rot: Math.PI / 2 },
      { id: 'GreenChair_01', x: 0.72, z: 1.5, rot: -Math.PI / 2 - 0.3 },
      { id: 'wooden_bookshelf_worn', x: 0.9, z: 3.1, rot: -Math.PI / 2 },
      { id: 'painted_wooden_table', x: 0.5, z: 5.6, rot: 0 },
      { id: 'painted_wooden_chair_01', x: 0.0, z: 4.8, rot: 0.1 },
      { id: 'painted_wooden_chair_01', x: 0.9, z: 6.4, rot: Math.PI },
      // above: the two back bedrooms
      { id: 'painted_wooden_nightstand', x: -0.85, z: -6.72, rot: 0, y: 3.294 },
      { id: 'wooden_bookshelf_worn', x: -0.2, z: -4.4, rot: -Math.PI / 2, y: 3.294 },
      { id: 'painted_wooden_chair_01', x: -2.6, z: -3.1, rot: Math.PI + 0.4, y: 3.294 },
      { id: 'painted_wooden_nightstand', x: 3.92, z: -5.1, rot: 0, y: 3.294 },
      { id: 'WoodenTable_01', x: 1.4, z: -6.65, rot: 0, y: 3.294 },
      { id: 'painted_wooden_chair_01', x: 1.4, z: -5.95, rot: Math.PI - 0.2, y: 3.294 },
      // the wash room, the landing
      { id: 'med_sink', x: -3.46, z: -1.6, rot: Math.PI / 2, y: 3.294 },
      { id: 'mop_bucket', x: -2.5, z: 0.25, rot: 0, y: 3.294 },
      { id: 'sofa_02', x: 4.97, z: -1.1, rot: -Math.PI / 2, y: 3.294 },
      { id: 'painted_wooden_bench', x: 0.3, z: -2.28, rot: 0, y: 3.294 },
      // the front bedroom
      { id: 'old_bed_frame', x: -1.75, z: 1.85, rot: 0, y: 3.294 },
      { id: 'wooden_bookshelf_worn', x: -1.95, z: 3.65, rot: Math.PI / 2, y: 3.294 },
      { id: 'GreenChair_01', x: 0.68, z: 3.5, rot: -Math.PI / 2 - 0.3, y: 3.294 },
      { id: 'WoodenTable_01', x: 3.45, z: 5.5, rot: Math.PI / 2, y: 3.294 },
      { id: 'painted_wooden_chair_01', x: 2.8, z: 5.4, rot: Math.PI / 2, y: 3.294 },
    ],
    loot: [
      [0.3, 0.57, -5.6], [0.9, 0.57, -5.6], [-1.9, 1.2, -6.1], [-1.68, 0.44, 6.9], [-1.68, 1.24, 6.9],
      [2.6, 0.02, -6.3], [-1.4, 0.02, 1.7], [3.1, 0.02, 6.4],
      [-1.6, 3.774, -5.55], [4.65, 3.774, -3.9], [0.78, 4.494, 6.72], [3.68, 3.734, -6.2], [3.68, 4.534, -6.2],
      [-3.0, 3.314, -4.8], [0.3, 3.314, 3.1], [3.0, 3.314, 6.3],
    ],
    usage: ['Town', 'Village'],
  };
}

export function shantyPlan(): Blueprint {
  // The plank house on piles (a download: `shanty_mansion`), all of it the model's: two rooms off the ground
  // with a way under between them, a floor over the whole, and decks on the roof. Its floors are 0.65, 3.35 and
  // 6.49 m over its own ground; it stands 0.3 m into the pad, so that the feet of its ramps are on the ground.
  return {
    w: 9.82, d: 15.8, h: 2.7, ext: 'planks_ext', int: 'planks', floor: 'floor_wood', roof: 'roof_iron', roofType: 'flat',
    whole: {
      model: 'shanty_mansion', lift: 0.3, surface: 'wood', floors: [0.351, 3.052, 2.962, 6.19, 6.08], top: 5.9, doors: [],
      // (the two rooms' undersides, 0.25 m over the feet of its legs and ramps: progress/kamenka-textures/underside.mjs)
      off: { y: 0.25, rooms: [[-2.88, 4.76, -7.64, -4.08], [-2.88, 4.75, 1.58, 7.9]] },
    },
    walls: [],
    // (somebody lived here, since 2026-12-27: its two rooms were bare boards. None of it is searched)
    furniture: [
      { id: 'old_bed_frame', x: 0.4, z: -6.8, rot: Math.PI / 2, y: 0.351 },
      { id: 'wood_stove', x: 3.9, z: -6.95, rot: -Math.PI / 2, y: 0.351 },
      { id: 'WoodenTable_01', x: -1.2, z: -4.72, rot: 0, y: 0.351 },
      { id: 'painted_wooden_chair_01', x: -1.1, z: -5.4, rot: 0.2, y: 0.351 },
      { id: 'Shelf_01', x: 1.0, z: 2.02, rot: 0, y: 0.351 },
      { id: 'painted_wooden_bench', x: -2.45, z: 3.3, rot: Math.PI / 2, y: 0.351 },
      { id: 'sofa_02', x: -1.1, z: 4.5, rot: Math.PI, y: 0.351 },
    ],
    loot: [
      [-1.9, 0.371, -6.4], [3.6, 0.371, -5.9], [-1.4, 0.371, 3.1], [3.6, 0.371, 4.1],
      // (measured in the game, a ray down from each: its first floor is boards at two heights nine centimetres apart)
      [-0.9, 3.072, -6.4], [3.6, 2.982, -3.4], [-1.4, 2.982, -0.4], [3.1, 2.982, -0.9], [2.1, 3.072, 3.6], [3.6, 3.012, 6.6],
      // (These two lay on the decks on the roof, which nothing leads up to: "spawns loot on the roof but theres
      // no way to get to the roof", 2026-10-12. They are on the first floor now, where the model's own file says
      // there is floor at that height and a roof over it: assets-src/_wf/me/floor-at.mjs. Two places still, and
      // in the same turn, so that every place after them keeps its number.)
      [3.35, 2.982, -2.15], [-1.4, 2.982, 1.5],
    ],
    usage: ['Hunting', 'Industrial'],
  };
}

/** The hunter's cabin: one room, as they are, with its iron stove, the table under the window, the bed out of the draught. */
export function cabinPlan(): Blueprint {
  const E = 'planks_ext' as const, B = 'planks' as const, g = new Floor();
  g.bed(2.3, -1.3).put('painted_wooden_nightstand', 1.55, -2.0, 0).put('wood_stove', 2.5, 1.75, -Q).put('painted_wooden_stool', 1.75, 1.3, 0.6);
  g.top('WoodenTable_01', -2.42, 0.6, Q, 0.57, 2).put('painted_wooden_chair_01', -1.78, 0.7, -Q).put('painted_wooden_bench', -1.65, 2.02, PI).case('wooden_bookshelf_worn', 0.45, -2.0, 0, [0.56, 1.02]);
  // (on the closet's floor)
  g.floor([-2.4, -1.75]);
  return {
    w: 6, d: 5, h: 2.6, ext: E, int: B, floor: 'floor_wood', roof: 'roof_tiles', roofType: 'gable', threw: 5,
    walls: [
      { side: 'front', ext: E, int: B, openings: [door(-0.5, 0.5), win(1.2, 2.1)] },
      { side: 'back', ext: E, int: B, openings: [win(-1.6, -0.6)] },
      { side: 'left', ext: E, int: B, openings: [win(-0.5, 0.5)] },
      { side: 'right', ext: E, int: B, openings: [win(0.1, 0.9)] },
      // a closet in the back corner, boarded off, a door on it: room for one to stand in with the door shut
      { ...inner([-1.9, -2.3], [-1.9, -1.2], [door(-2.15, -1.35)], B, B), still: true },
      inner([-2.8, -1.1], [-1.8, -1.1], [], B, B),
    ],
    furniture: g.furniture, loot: g.loot,
    usage: ['Hunting'],
  };
}

/**
 * The house of two floors (redrawn 2026-12-27: a kitchen and a hall, two rooms over them). Below: a hall with the stair up
 * its right-hand wall, the wash room and the jars off it; behind it the sitting room, open to the kitchen, which backs on
 * the same masonry stove and has a door to the yard. Above: a landing of its own at the stair's head with a window, the
 * small bedroom over the hall, the big one and the room behind it. The cooker, the cupboards and the desk stand where they stood.
 */
export function houseTwoPlan(ext: MatKey, rng: RNG): Blueprint {
  const floor: MatKey = rng.chance(0.5) ? 'floor_wood' : 'floor_lino', plaster = 'int_plaster' as const;
  const g = new Floor(), u = new Floor();
  // the kitchen
  g.top('electric_stove', -3.9, -2.95, 0, 0.88).top('painted_wooden_cabinet', -3.95, -1.9, Q, 1.2).top('WoodenTable_01', -3.35, -0.08, 0, 0.57, 2).put('painted_wooden_chair_01', -3.0, -0.76, 0).put('painted_wooden_chair_01', -2.1, -0.05, -Q).put('scandinavian_masonry_heater', -1.6, -2.6, 0);
  // the wash room, and the shelves of jars
  g.case('Shelf_01', -4.05, 2.4, Q, [0.94, 1.51]).put('med_sink', -3.3, 0.88, 0).put('mop_bucket', -1.5, 0.85, 0.2).put('painted_wooden_stool', -1.4, 2.95, 0.4);
  // the sitting room: the sofa to the hall's wall, the television across from it (the cupboard faced the wall it stood at)
  g.case('wooden_bookshelf_worn', 1.75, -3.0, 0, [0.67, 1.28]).top('painted_wooden_cabinet', -0.42, -1.4, Q, 1.2).put('sofa_02', 0.95, 0.02, PI).put('painted_wooden_nightstand', 0.35, -3.02, 0).put('Television_01', 0.35, -3.0, 0, 0.62).put('GreenChair_01', 2.6, -1.6, -Q + 0.3);
  g.put('painted_wooden_bench', 1.45, 3.0, PI).put('painted_wooden_shelves', 1.2, 0.72, 0).put('painted_wooden_stool', 2.75, 3.0, 0.4);
  // (the one that lay on the hall floor is in the cupboard under the stairs)
  g.floor([3.8, -2.7], [-2.2, 2.0]);
  // above: the big bedroom, the room behind it on the street, the small bedroom
  u.bed(-3.8, -2.1).put('painted_wooden_nightstand', -3.05, -3.0, 0).case('wooden_bookshelf_worn', -4.02, 2.3, Q, [0.67, 1.28]).top('painted_wooden_cabinet', -1.5, 3.0, PI, 1.2).top('WoodenTable_01', 0.35, -1.05, Q, 0.57).put('painted_wooden_chair_01', -0.3, -1.05, Q);
  u.put('old_bed_frame', -2.0, 1.5, Q);
  u.bed(1.4, 0.2).case('Shelf_01', 1.04, 1.9, Q, [0.94, 1.51]).top('metal_office_desk', 2.25, 2.8, PI, 0.81, 2).put('SchoolChair_01', 2.02, 1.95, 0.15);
  // (the nook past the desk, before the stair well's end: what was put away and forgotten)
  u.put('painted_wooden_shelves', 3.75, 2.13, 0).put('painted_wooden_nightstand', 4.02, 2.75, -Q).put('painted_wooden_stool', 3.52, 2.95, 0.1);
  u.floor([-2.4, -0.4], [2.5, 0.6], [1.9, -2.2]);
  return {
    w: 9, d: 7, h: 2.8, ext, int: 'int_painted', floor, roof: rng.chance(0.6) ? 'roof_tiles' : 'roof_iron', roofType: 'gable', threw: 18,
    walls: [
      { side: 'front', ext, int: 'int_painted', openings: [win(-3.4, -2.6), door(-0.5, 0.5), win(1.0, 2.1)] },
      { side: 'back', ext, int: 'int_painted', openings: [late(-3.45, -2.55), win(-0.6, 0.0), win(2.5, 3.0)] },
      { side: 'left', ext, int: 'int_painted', openings: [win(-1.1, 0.0)] },
      { side: 'right', ext, int: 'int_painted', openings: [] },
      inner([-0.9, -3.3], [-0.9, 3.3], [door(1.6, 2.5), gap(-0.7, 0.25)], plaster),
      // The cupboard under the stairs: the corner under the landing, behind the boards the flight ends in, was a
      // nook open to the hall. A wall across the way into it, with a door: room for one to stand in with it shut.
      { ...inner([3.2, -3.3], [3.2, -2.0], [door(-3.15, -2.35)], plaster), still: true },
      inner([-4.3, 0.4], [-1.0, 0.4], [], plaster),
      inner([-0.8, 0.6], [3.3, 0.6], [late(2.0, 2.9)], plaster),
    ],
    stairs: { x0: 3.3, x1: 4.3, foot: 1.9, top: -2.1 },
    furniture: g.furniture, loot: g.loot,
    upper: {
      h: 2.6, int: 'int_painted', floor: 'floor_wood',
      walls: [
        { side: 'front', ext, int: 'int_painted', openings: [win(-3.4, -2.3), win(-0.6, 0.5), win(1.5, 2.6)] },
        { side: 'back', ext, int: 'int_painted', openings: [win(-2.5, -1.4), win(1.6, 2.7)] },
        { side: 'left', ext, int: 'int_painted', openings: [win(-0.8, 0.4)] },
        { side: 'right', ext, int: 'int_painted', openings: [win(-0.5, 0.6)] },
        // (clear of the window over the front door, which is from -0.6 to 0.5, and of the back ones)
        inner([0.8, -3.3], [0.8, 3.3], [door(-3.05, -2.15)], plaster),
        // the small bedroom, shut off from the landing and from the stair well (it was one room with them: a bed at the head of the stairs)
        inner([0.9, -1.0], [3.3, -1.0], [late(2.1, 3.0)], plaster),
        inner([3.2, -0.9], [3.2, 1.9], [], plaster),
        inner([3.1, 2.0], [4.3, 2.0], [], plaster),
        inner([-4.3, 0.9], [0.7, 0.9], [late(-0.4, 0.5)], plaster),
      ],
      furniture: u.furniture, loot: u.loot,
    },
    usage: ['Village', 'Town'],
  };
}
