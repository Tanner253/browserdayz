// Where people lived: the houses of the villages, the cabin, the brick block and the plank house on piles.
import type { RNG } from '../../core/noise';
import { door, win, type Blueprint, type MatKey } from './types';

export function houseSmallPlan(ext: MatKey, rng: RNG): Blueprint {
  return {
    w: 8, d: 6.5, h: 2.8, ext, int: 'int_painted', floor: rng.chance(0.5) ? 'floor_wood' : 'floor_lino',
    roof: rng.chance(0.6) ? 'roof_tiles' : 'roof_iron', roofType: 'gable',
    walls: [
      { side: 'front', ext, int: 'int_painted', openings: [door(-2.1, -1.1), win(1.5, 2.6)] },
      { side: 'back', ext, int: 'int_painted', openings: [win(-2.6, -1.5), win(1.6, 2.7)] },
      { side: 'left', ext, int: 'int_painted', openings: [win(-0.6, 0.5)] },
      { side: 'right', ext, int: 'int_painted', openings: [win(-0.3, 0.8)] },
      { side: 'inner', from: [0.4, -3.05], to: [0.4, 3.05], ext: 'int_plaster', int: 'int_painted', openings: [door(-0.25, 0.7)] },
      // a closet in the corner of the bedroom, a door on it: room for one to stand in with the door shut
      { side: 'inner', from: [1.4, -3.05], to: [1.4, -1.95], ext: 'int_plaster', int: 'int_painted', openings: [door(-2.9, -2.1)], still: true },
      { side: 'inner', from: [0.5, -1.85], to: [1.5, -1.85], ext: 'int_plaster', int: 'int_painted', openings: [] },
    ],
    furniture: [
      { id: 'electric_stove', x: -3.4, z: -2.68, rot: 0 },
      { id: 'painted_wooden_cabinet', x: -3.45, z: -1.7, rot: Math.PI / 2 },
      { id: 'WoodenTable_01', x: -1.7, z: -0.5, rot: 0 },
      { id: 'painted_wooden_chair_01', x: -1.5, z: 0.15, rot: Math.PI },
      { id: 'painted_wooden_chair_01', x: -2.3, z: -1.2, rot: 0.2 },
      { id: 'scandinavian_masonry_heater', x: -3.15, z: 2.3, rot: Math.PI / 2 },
      { id: 'old_bed_frame', x: 3.25, z: -2.0, rot: 0 },
      { id: 'wooden_bookshelf_worn', x: 3.48, z: 2.2, rot: -Math.PI / 2 },
      { id: 'Shelf_01', x: 1.0, z: 2.9, rot: Math.PI },
    ],
    loot: [
      [-3.4, 0.88, -2.68], [-3.45, 1.2, -1.7], [-1.9, 0.57, -0.5], [-1.3, 0.57, -0.5],
      [3.25, 0.48, -1.6], [3.45, 0.56, 2.2], [3.45, 1.02, 2.2], [1.0, 0.44, 2.92], [1.0, 1.24, 2.92],
      [-0.4, 0.02, 2.2], [2.0, 0.02, 0.5],
    ],
    usage: ['Village', 'Town'],
  };
}

export function houseBrickPlan(): Blueprint {
  return {
    w: 10.5, d: 7.5, h: 2.9, ext: 'brick_ext', int: 'int_plaster', floor: 'floor_lino',
    roof: 'roof_iron', roofType: 'gable',
    walls: [
      { side: 'front', ext: 'brick_ext', int: 'int_plaster', openings: [win(-4.2, -3.0), door(-0.4, 0.6), win(3.0, 4.2)] },
      { side: 'back', ext: 'brick_ext', int: 'int_plaster', openings: [win(-4.0, -2.8), win(-0.6, 0.6), door(3.0, 4.0)] },
      { side: 'left', ext: 'brick_ext', int: 'int_plaster', openings: [win(-0.6, 0.6)] },
      { side: 'right', ext: 'brick_ext', int: 'int_plaster', openings: [win(0.4, 1.6)] },
      { side: 'inner', from: [-1.6, -3.55], to: [-1.6, 3.55], ext: 'int_plaster', int: 'int_plaster', openings: [door(0.55, 1.5)] },
      { side: 'inner', from: [2.0, -3.55], to: [2.0, 3.55], ext: 'int_plaster', int: 'int_plaster', openings: [door(-1.5, -0.55)] },
      // a closet in the corner of the bedroom, a door on it: room for one to stand in with the door shut
      { side: 'inner', from: [-2.6, -3.55], to: [-2.6, -2.45], ext: 'int_plaster', int: 'int_plaster', openings: [door(-3.4, -2.6)], still: true },
      { side: 'inner', from: [-2.7, -2.35], to: [-1.7, -2.35], ext: 'int_plaster', int: 'int_plaster', openings: [] },
    ],
    furniture: [
      { id: 'old_bed_frame', x: -4.5, z: -2.45, rot: 0 },
      { id: 'painted_wooden_cabinet', x: -2.45, z: 3.2, rot: Math.PI },
      { id: 'wooden_bookshelf_worn', x: -4.76, z: 2.0, rot: Math.PI / 2 },
      { id: 'WoodenTable_01', x: 0.2, z: -0.9, rot: 0 },
      { id: 'painted_wooden_chair_01', x: 0.6, z: -0.25, rot: Math.PI },
      { id: 'painted_wooden_chair_01', x: -0.4, z: -1.6, rot: 0 },
      { id: 'Television_01', x: -1.2, z: 2.9, rot: Math.PI * 0.85 },
      { id: 'Shelf_01', x: 1.3, z: -3.4, rot: 0 },
      { id: 'electric_stove', x: 4.65, z: -3.18, rot: 0 },
      { id: 'steel_frame_shelves_01', x: 2.38, z: 2.5, rot: Math.PI / 2, scale: 0.1 },
      { id: 'scandinavian_masonry_heater', x: 4.35, z: 2.8, rot: -Math.PI / 2 },
    ],
    loot: [
      [-4.5, 0.48, -2.0], [-2.45, 1.2, 3.2], [-4.76, 0.56, 2.0], [-4.76, 1.02, 2.0],
      [0.0, 0.57, -0.9], [0.5, 0.57, -0.9], [1.3, 0.44, -3.45], [1.3, 1.24, -3.45],
      [4.65, 0.88, -3.18], [2.4, 0.14, 2.5], [2.4, 0.74, 2.5], [2.4, 1.34, 2.5],
      [-3.3, 0.02, 0.3], [3.4, 0.02, 0.6],
    ],
    usage: ['Village', 'Town'],
  };
}

export function townhousePlan(): Blueprint {
  // The brick block of two floors (a download: `house_interior` in scripts/assets.config.mjs), all of it the
  // model's: one room a floor in the shape of a cross, a stair that turns on itself, a balcony over the front
  // door. Measured from its file: floors at 0.18 and 3.474 over its own ground, doorways where the leaves hang.
  return {
    w: 11.32, d: 14.6, h: 3.1, ext: 'brick_ext', int: 'int_plaster', floor: 'floor_wood', roof: 'roof_iron', roofType: 'flat',
    whole: {
      model: 'house_interior', lift: 0.18, surface: 'concrete', floors: [3.294, 3.302],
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
      ],
    },
    walls: [],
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
      model: 'shanty_mansion', lift: 0.3, surface: 'wood', floors: [0.351, 3.052, 2.962, 6.19, 6.08], doors: [],
      // (the two rooms' undersides, 0.25 m over the feet of its legs and ramps: progress/kamenka-textures/underside.mjs)
      off: { y: 0.25, rooms: [[-2.88, 4.76, -7.64, -4.08], [-2.88, 4.75, 1.58, 7.9]] },
    },
    walls: [],
    furniture: [],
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

export function cabinPlan(): Blueprint {
  return {
    w: 6, d: 5, h: 2.6, ext: 'planks_ext', int: 'planks', floor: 'floor_wood', roof: 'roof_tiles', roofType: 'gable',
    walls: [
      { side: 'front', ext: 'planks_ext', int: 'planks', openings: [door(-0.5, 0.5)] },
      { side: 'back', ext: 'planks_ext', int: 'planks', openings: [win(-1.6, -0.6)] },
      { side: 'left', ext: 'planks_ext', int: 'planks', openings: [win(-0.5, 0.5)] },
      { side: 'right', ext: 'planks_ext', int: 'planks', openings: [win(0.2, 1.0)] },
      // a closet in the back corner, boarded off, a door on it: room for one to stand in with the door shut
      { side: 'inner', from: [-1.9, -2.3], to: [-1.9, -1.2], ext: 'planks', int: 'planks', openings: [door(-2.15, -1.35)], still: true },
      { side: 'inner', from: [-2.8, -1.1], to: [-1.8, -1.1], ext: 'planks', int: 'planks', openings: [] },
    ],
    furniture: [
      { id: 'old_bed_frame', x: 2.3, z: -1.3, rot: 0 },
      { id: 'WoodenTable_01', x: -1.5, z: 1.0, rot: Math.PI / 2 },
      { id: 'painted_wooden_chair_01', x: -0.8, z: 1.0, rot: -Math.PI / 2 },
      { id: 'wooden_bookshelf_worn', x: 0.6, z: -2.0, rot: 0 },
    ],
    // (the last of them is on the closet's floor)
    loot: [[2.3, 0.48, -0.9], [-1.5, 0.57, 0.7], [-1.5, 0.57, 1.3], [0.6, 0.56, -2.0], [0.6, 1.02, -2.0], [-2.4, 0.02, -1.75]],
    usage: ['Hunting'],
  };
}

export function houseTwoPlan(ext: MatKey, rng: RNG): Blueprint {
  // Two floors: a kitchen and a hall below, the stairs up the right-hand wall from the
  // front of the hall to a landing at the back, and two rooms above.
  const floor: MatKey = rng.chance(0.5) ? 'floor_wood' : 'floor_lino';
  return {
    w: 9, d: 7, h: 2.8, ext, int: 'int_painted', floor, roof: rng.chance(0.6) ? 'roof_tiles' : 'roof_iron', roofType: 'gable',
    walls: [
      { side: 'front', ext, int: 'int_painted', openings: [win(-3.7, -2.6), door(-0.5, 0.5), win(1.4, 2.5)] },
      { side: 'back', ext, int: 'int_painted', openings: [win(-3.5, -2.4), win(-0.2, 0.9)] },
      { side: 'left', ext, int: 'int_painted', openings: [win(-0.6, 0.6)] },
      { side: 'right', ext, int: 'int_painted', openings: [] },
      { side: 'inner', from: [-0.9, -3.3], to: [-0.9, 3.3], ext: 'int_plaster', int: 'int_painted', openings: [door(0.9, 1.8)] },
      // The cupboard under the stairs: the corner under the landing, behind the boards the flight ends in, was a
      // nook open to the hall. A wall across the way into it, with a door: room for one to stand in with it shut.
      { side: 'inner', from: [3.2, -3.3], to: [3.2, -2.0], ext: 'int_plaster', int: 'int_painted', openings: [door(-3.15, -2.35)], still: true },
    ],
    stairs: { x0: 3.3, x1: 4.3, foot: 1.9, top: -2.1 },
    furniture: [
      { id: 'electric_stove', x: -3.9, z: -2.95, rot: 0 },
      { id: 'painted_wooden_cabinet', x: -3.95, z: -1.9, rot: Math.PI / 2 },
      { id: 'WoodenTable_01', x: -2.7, z: 0.6, rot: 0 },
      { id: 'painted_wooden_chair_01', x: -2.5, z: 1.25, rot: Math.PI },
      { id: 'painted_wooden_chair_01', x: -3.3, z: -0.1, rot: 0.2 },
      { id: 'scandinavian_masonry_heater', x: -1.6, z: -2.6, rot: 0 },
      { id: 'Shelf_01', x: -4.05, z: 2.4, rot: Math.PI / 2 },
      { id: 'wooden_bookshelf_worn', x: 1.4, z: -3.0, rot: 0 },
      { id: 'painted_wooden_cabinet', x: -0.42, z: -1.4, rot: -Math.PI / 2 },
    ],
    loot: [
      [-3.9, 0.88, -2.95], [-3.95, 1.2, -1.9], [-2.9, 0.57, 0.6], [-2.5, 0.57, 0.6], [-4.05, 0.94, 2.4], [-4.05, 1.51, 2.4],
      // (The one that lay on the hall floor is in the cupboard now. No place is added: what the server keeps
      // between restarts goes by a place's number, and one more here would renumber every place after it.)
      [1.4, 0.67, -3.0], [1.4, 1.28, -3.0], [-0.42, 1.2, -1.4], [3.8, 0.02, -2.7], [-2.0, 0.02, 2.6],
    ],
    upper: {
      h: 2.6, int: 'int_painted', floor: 'floor_wood',
      walls: [
        { side: 'front', ext, int: 'int_painted', openings: [win(-3.7, -2.6), win(-0.6, 0.5), win(1.5, 2.6)] },
        { side: 'back', ext, int: 'int_painted', openings: [win(-3.5, -2.4), win(1.3, 2.4)] },
        { side: 'left', ext, int: 'int_painted', openings: [win(-0.6, 0.6)] },
        { side: 'right', ext, int: 'int_painted', openings: [win(-0.5, 0.6)] },
        // (The wall between the two rooms stood at 0.2: in the middle of the window over the front door, which is
        // from -0.6 to 0.5, and in the back one's frame. It stands clear of both now, a hand's breadth past the
        // front window's jamb; the back window has moved along its wall, and the near room's things with the wall.)
        { side: 'inner', from: [0.8, -3.3], to: [0.8, 3.3], ext: 'int_plaster', int: 'int_painted', openings: [door(-3.05, -2.15)] },
      ],
      furniture: [
        // (the far room: a bed in the corner, books, a table to sit at; nothing across the way in from the door)
        { id: 'old_bed_frame', x: -3.8, z: -2.1, rot: 0 },
        { id: 'wooden_bookshelf_worn', x: -4.02, z: 1.5, rot: Math.PI / 2 },
        { id: 'painted_wooden_cabinet', x: -1.5, z: 3.0, rot: Math.PI },
        { id: 'WoodenTable_01', x: -1.3, z: -0.3, rot: Math.PI / 2 },
        { id: 'painted_wooden_chair_01', x: -1.95, z: -0.3, rot: Math.PI / 2 },
        // (the near one, beside the stair well: the bed along the wall, a desk under the window, and room to walk between the bed and the rail)
        { id: 'old_bed_frame', x: 1.4, z: 0.2, rot: 0 },
        { id: 'Shelf_01', x: 1.04, z: 1.9, rot: Math.PI / 2 },
        { id: 'metal_office_desk', x: 2.25, z: 2.8, rot: Math.PI },
        { id: 'SchoolChair_01', x: 2.25, z: 1.95, rot: 0 },
      ],
      loot: [
        [-3.8, 0.48, -1.7], [-4.02, 0.67, 1.5], [-4.02, 1.28, 1.5], [-1.5, 1.2, 3.0], [-1.3, 0.57, -0.3],
        [1.4, 0.48, 0.5], [1.04, 0.94, 1.9], [1.04, 1.51, 1.9], [1.85, 0.81, 2.8], [2.65, 0.81, 2.8], [-2.4, 0.02, 1.0], [2.3, 0.02, -0.4], [3.8, 0.02, 2.7],
      ],
    },
    usage: ['Village', 'Town'],
  };
}
