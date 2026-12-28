// What everybody came to: the shop, the clinic, the police post.
import { door, grille, late, win, type Blueprint, type MatKey } from './types';

export function policePlan(): Blueprint {
  // lobby with the duty desk and a back door behind it, a holding cell on the left that the desk looks into through
  // bars, the armoury behind a door on the right
  return {
    w: 14, d: 9, h: 3.0, ext: 'brick_ext', int: 'int_painted', floor: 'floor_lino', roof: 'concrete', roofType: 'flat',
    walls: [
      { side: 'front', ext: 'brick_ext', int: 'int_painted', openings: [win(-6.0, -4.6), door(-0.6, 0.6), { ...win(4.4, 5.8, 1.5, 2.1), bars: true }] },
      { side: 'back', ext: 'brick_ext', int: 'int_painted', openings: [late(0.1, 1.0), win(-1.4, -0.2, 1.5, 2.1), { ...win(4.4, 5.6, 1.5, 2.1), boards: true }] },
      { side: 'left', ext: 'brick_ext', int: 'int_painted', openings: [{ ...win(-0.6, 0.6, 1.5, 2.1), bars: true }] },
      { side: 'right', ext: 'brick_ext', int: 'int_painted', openings: [] },
      { side: 'inner', from: [3.0, -4.3], to: [3.0, 4.3], ext: 'int_plaster', int: 'int_plaster', openings: [door(-1.9, -0.9)] },
      { side: 'inner', from: [-3.2, -4.3], to: [-3.2, 4.3], ext: 'int_plaster', int: 'int_plaster', openings: [door(1.2, 2.2), grille(-2.4, 0.4)] },
    ],
    furniture: [
      // lobby
      { id: 'metal_office_desk', x: -0.2, z: -1.0, rot: 0 },
      { id: 'SchoolChair_01', x: 0.0, z: -1.9, rot: 0 },
      { id: 'Shelf_01', x: 1.7, z: -4.17, rot: 0 },
      { id: 'painted_wooden_cabinet', x: -1.9, z: -3.98, rot: 0 },
      { id: 'SchoolChair_01', x: -2.6, z: 3.4, rot: Math.PI / 2 },
      // armoury
      { id: 'steel_frame_shelves_01', x: 6.5, z: 0.6, rot: Math.PI / 2, scale: 0.1 },
      { id: 'steel_frame_shelves_01', x: 5.0, z: -4.02, rot: 0, scale: 0.1 },
      { id: 'weapons_case', x: 4.1, z: 3.75, rot: 0 },
      { id: 'weapons_case', x: 5.7, z: 3.75, rot: 0.05 },
      { id: 'metal_office_desk', x: 4.3, z: 0.9, rot: Math.PI / 2 },
      // holding cell
      { id: 'old_bed_frame', x: -6.25, z: -3.2, rot: 0 },
      { id: 'painted_wooden_chair_01', x: -4.0, z: 3.2, rot: 2.4 },
      // (2026-10-13: the men's lockers, in the hall against the armoury's wall)
      { id: 'steel_locker', x: 2.6, z: 1.6, rot: -Math.PI / 2 },
      { id: 'steel_locker', x: 2.6, z: 2.75, rot: -Math.PI / 2 },
    ],
    loot: [
      [-0.7, 0.81, -1.0], [0.3, 0.81, -1.0],
      [1.7, 0.44, -4.2], [1.7, 1.24, -4.2], [-1.9, 1.2, -3.98],
      [6.5, 0.14, 0.2], [6.5, 0.14, 1.0], [6.5, 0.74, 0.2], [6.5, 0.74, 1.0], [6.5, 1.34, 0.2], [6.5, 1.34, 1.0],
      [4.6, 0.14, -4.02], [5.4, 0.14, -4.02], [4.6, 0.74, -4.02], [5.4, 0.74, -4.02], [4.6, 1.34, -4.02], [5.4, 1.34, -4.02],
      [4.3, 0.81, 0.5], [4.3, 0.81, 1.3],
      [5.2, 0.02, -1.6], [5.4, 0.02, 2.2], [4.0, 0.02, -2.9],
      [0.8, 0.02, 2.4], [-1.6, 0.02, 0.8], [-5.2, 0.02, 1.2], [-6.25, 0.48, -3.0],
    ],
    usage: ['Police'],
  };
}

export function clinicPlan(): Blueprint {
  // A feldsher's post. The waiting room and its desk inside the door; a ward of three beds
  // through the door on the left; the dispensary, which is where what a wound wants is
  // kept, behind the desk on the right. (A door out of the ward since 2026-12-27, wide enough for a stretcher.)
  return {
    w: 11, d: 7.5, h: 2.9, ext: 'plaster_ext', int: 'int_painted', floor: 'floor_lino', roof: 'roof_iron', roofType: 'gable',
    walls: [
      { side: 'front', ext: 'plaster_ext', int: 'int_painted', openings: [win(-4.5, -3.3), door(1.4, 2.4), win(3.6, 4.8)] },
      { side: 'back', ext: 'plaster_ext', int: 'int_painted', openings: [win(-4.2, -3.2, 1.45, 2.1), win(-0.9, 0.1)] },
      { side: 'left', ext: 'plaster_ext', int: 'int_painted', openings: [late(-0.95, 0.15)] },
      { side: 'right', ext: 'plaster_ext', int: 'int_painted', openings: [win(0.9, 2.1)] },
      { side: 'inner', from: [-1.2, -3.55], to: [-1.2, 3.55], ext: 'int_plaster', int: 'int_painted', openings: [door(0.4, 1.4)] },
      { side: 'inner', from: [1.6, -3.55], to: [1.6, -0.8], ext: 'int_plaster', int: 'int_painted', openings: [] },
      { side: 'inner', from: [1.7, -0.9], to: [5.3, -0.9], ext: 'int_plaster', int: 'int_painted', openings: [door(1.9, 2.9)] },
    ],
    furniture: [
      // ward
      { id: 'old_bed_frame', x: -4.8, z: -2.5, rot: 0 },
      { id: 'old_bed_frame', x: -4.8, z: 1.7, rot: 0 },
      { id: 'old_bed_frame', x: -2.6, z: -2.5, rot: 0 },
      { id: 'painted_wooden_cabinet', x: -3.7, z: -3.2, rot: 0 },
      { id: 'Shelf_01', x: -2.2, z: 3.41, rot: Math.PI },
      { id: 'painted_wooden_chair_01', x: -3.5, z: 0.2, rot: 1.3 },
      { id: 'med_sink', x: -1.66, z: 2.3, rot: -Math.PI / 2 },
      { id: 'painted_wooden_nightstand', x: -4.8, z: 0.42, rot: 0 },
      // waiting room
      { id: 'metal_office_desk', x: 3.9, z: 1.4, rot: 0 },
      { id: 'SchoolChair_01', x: 3.9, z: 0.4, rot: 0 },
      { id: 'SchoolChair_01', x: -0.72, z: 2.2, rot: Math.PI / 2 },
      { id: 'SchoolChair_01', x: -0.72, z: 2.95, rot: Math.PI / 2 },
      { id: 'wooden_bookshelf_worn', x: 4.98, z: -0.1, rot: -Math.PI / 2 },
      { id: 'painted_wooden_cabinet', x: 0.85, z: -3.2, rot: 0 },
      // dispensary
      { id: 'steel_frame_shelves_01', x: 2.6, z: -3.28, rot: 0, scale: 0.1 },
      { id: 'steel_frame_shelves_01', x: 3.9, z: -3.28, rot: 0, scale: 0.1 },
      { id: 'steel_frame_shelves_01', x: 5.03, z: -2.2, rot: -Math.PI / 2, scale: 0.1 },
    ],
    loot: [
      [-4.8, 0.48, -2.1], [-4.8, 0.48, 2.1], [-2.6, 0.48, -2.1], [-3.7, 1.2, -3.2],
      [-2.2, 0.44, 3.36], [-2.2, 1.24, 3.36],
      [3.4, 0.81, 1.4], [4.4, 0.81, 1.4], [4.98, 0.56, -0.1], [4.98, 1.02, -0.1], [0.85, 1.2, -3.2],
      [2.6, 0.14, -3.28], [2.6, 0.74, -3.28], [2.6, 1.34, -3.28], [3.9, 0.14, -3.28], [3.9, 0.74, -3.28], [3.9, 1.34, -3.28],
      [5.03, 0.14, -2.2], [5.03, 0.74, -2.2], [5.03, 1.34, -2.2],
      [3.2, 0.02, -2.0], [-3.4, 0.02, 1.2], [0.3, 0.02, 1.8], [0.2, 0.02, -1.8],
    ],
    usage: ['Medic'], threw: 12,
  };
}

export function storePlan(ext: MatKey): Blueprint {
  // The village shop: two wide windows and the door between them, the counter across the
  // floor with the shelves behind it, and the stock room at the back with its own door out.
  return {
    w: 10, d: 7, h: 3.0, ext, int: 'int_painted', floor: 'floor_lino', roof: 'concrete', roofType: 'flat',
    walls: [
      { side: 'front', ext, int: 'int_painted', openings: [win(-4.2, -1.9, 0.8, 2.3), door(-0.6, 0.6), win(1.9, 4.2, 0.8, 2.3)] },
      { side: 'back', ext, int: 'int_plaster', openings: [door(-3.9, -2.9), win(-1.8, -0.8, 1.5, 2.1)] },
      { side: 'left', ext, int: 'int_painted', openings: [win(0.6, 1.8)] },
      { side: 'right', ext, int: 'int_painted', openings: [] },
      { side: 'inner', from: [-4.8, -1.2], to: [4.8, -1.2], ext: 'int_painted', int: 'int_plaster', openings: [door(2.6, 3.6)] },
    ],
    furniture: [
      { id: 'metal_office_desk', x: -1.9, z: 0.3, rot: 0 },
      { id: 'metal_office_desk', x: 0.15, z: 0.3, rot: 0 },
      // (2026-10-14: "the white shelves sink into the walls, wherever we use them": a shelf is drawn by its middle, and these
      // and the shed's, the huts', the clinic's and the barracks' stood with their backs in the wall. Each now clear of it,
      // its places for things moved with it.)
      { id: 'Shelf_01', x: -2.4, z: -0.96, rot: 0 },
      { id: 'Shelf_01', x: -1.3, z: -0.96, rot: 0 },
      { id: 'Shelf_01', x: -0.2, z: -0.96, rot: 0 },
      { id: 'Shelf_01', x: 0.9, z: -0.96, rot: 0 },
      { id: 'steel_frame_shelves_01', x: -4.53, z: -0.4, rot: Math.PI / 2, scale: 0.1 },
      { id: 'steel_frame_shelves_01', x: 4.53, z: 0.0, rot: -Math.PI / 2, scale: 0.1 },
      { id: 'steel_frame_shelves_01', x: 4.53, z: 1.3, rot: -Math.PI / 2, scale: 0.1 },
      { id: 'wooden_bookshelf_worn', x: 2.3, z: 2.1, rot: Math.PI / 2 },
      { id: 'wooden_crate_01', x: -3.9, z: 2.7, rot: 0.2 },
      { id: 'cardboard_box_01', x: -2.95, z: 2.85, rot: 0.5 },
      // stock room
      { id: 'steel_frame_shelves_01', x: 1.0, z: -3.03, rot: 0, scale: 0.1 },
      { id: 'steel_frame_shelves_01', x: 2.3, z: -3.03, rot: 0, scale: 0.1 },
      { id: 'wooden_crate_01', x: 4.1, z: -2.95, rot: 0.1 },
      { id: 'wooden_crate_01', x: -1.3, z: -2.95, rot: -0.15 },
      { id: 'cardboard_box_01', x: -0.3, z: -2.9, rot: 0.2 },
      { id: 'cardboard_box_01', x: -4.4, z: -1.9, rot: 1.4 },
      // (2026-10-13: a rack in the shop, in the corner by the window, and a long one in the stock room against
      // the wall the shop's shelves are the other side of, each with goods on it)
      { id: 'rack_small', x: 4.47, z: 2.62, rot: -Math.PI / 2, on: [1, 2] },
      { id: 'rack_wide', x: -2.3, z: -1.63, rot: Math.PI, on: [1] },
    ],
    loot: [
      [-2.4, 0.81, 0.3], [-1.4, 0.81, 0.3], [-0.35, 0.81, 0.3], [0.65, 0.81, 0.3],
      [-2.4, 0.44, -0.9], [-2.4, 1.24, -0.9], [-1.3, 1.24, -0.9], [-0.2, 0.44, -0.9], [0.9, 0.44, -0.9], [0.9, 1.24, -0.9],
      [-4.53, 0.14, -0.4], [-4.53, 0.74, -0.4], [-4.53, 1.34, -0.4],
      [4.53, 0.74, 0.0], [4.53, 1.34, 0.0], [4.53, 0.14, 1.3], [4.53, 0.74, 1.3],
      [2.3, 0.56, 2.1], [2.3, 1.02, 2.1],
      [1.0, 0.14, -3.03], [1.0, 0.74, -3.03], [2.3, 0.74, -3.03], [2.3, 1.34, -3.03],
      [-3.0, 0.02, 1.8], [0.6, 0.02, 2.3], [3.5, 0.02, -2.2], [-3.0, 0.02, -2.3],
    ],
    // (a shop is its own kind of place as well: food, drink and dressings are kept here before anywhere)
    usage: ['Shop'],
  };
}
