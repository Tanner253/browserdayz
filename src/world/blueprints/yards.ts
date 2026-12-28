// What stands in a yard: barn, shed, garage.
import type { RNG } from '../../core/noise';
import { door, gap, win, type Blueprint, type Fitting } from './types';

/** a barn's frame, and its stalls: boards on a rail, as high as a beast's back */
const BARN: Fitting[] = [-1, 1].flatMap((s): Fitting[] => {
  const x = s * 2.9, z = s < 0 ? 0.35 : 2.4, a = Math.min(s * 2.99, s * 5.9), b = Math.max(s * 2.99, s * 5.9);
  return [
    ...[z - 3.1, z].map((q): Fitting => ({ key: 'planks_brown', x0: x - 0.09, x1: x + 0.09, y0: 0, y1: 3.4, z0: q - 0.09, z1: q + 0.09 })),
    { key: 'planks_brown', x0: x - 0.08, x1: x + 0.08, y0: 3.4, y1: 3.6, z0: -3.86, z1: 3.86 },
    { key: 'planks', x0: a, x1: b, y0: 0.12, y1: 1.22, z0: z - 0.03, z1: z + 0.03 },
    { key: 'planks_brown', x0: a, x1: b, y0: 1.22, y1: 1.3, z0: z - 0.05, z1: z + 0.05 },
  ];
});

export function barnPlan(rng: RNG): Blueprint {
  return {
    w: 12, d: 8, h: 4, ext: 'planks_ext', int: 'planks', floor: 'floor_concrete', roof: 'roof_iron', roofType: 'gable',
    walls: [
      { side: 'front', ext: 'planks_ext', int: 'planks', openings: [gap(-1.7, 1.7, 3.3)] },
      { side: 'back', ext: 'planks_ext', int: 'planks', openings: [win(-3, -2, 2.5, 3.3), win(2, 3, 2.5, 3.3)] },
      { side: 'left', ext: 'planks_ext', int: 'planks', openings: [win(-0.5, 0.5, 2.5, 3.3)] },
      { side: 'right', ext: 'planks_ext', int: 'planks', openings: [door(-2.6, -1.6)] },
    ],
    furniture: [
      { id: 'steel_frame_shelves_01', x: -4.2, z: -3.5, rot: 0, scale: 0.1 },
      { id: 'steel_frame_shelves_01', x: 4.2, z: -3.5, rot: 0, scale: 0.1 },
      { id: 'wooden_crate_01', x: -5.0, z: 2.6, rot: 0.3 },
      { id: 'wooden_crate_01', x: -4.4, z: 1.5, rot: -0.2 },
      { id: 'Barrel_01', x: 5.1, z: 3.1, rot: 0 },
      { id: 'barrel_03', x: 4.3, z: 3.2, rot: 1.2 },
      { id: 'old_tyre', x: 5.0, z: -0.6, rot: 0, y: 0.08 },
      ...(rng.chance(0.45) ? [{ id: 'covered_car', x: 0.2, z: 0.4, rot: 0.04 }] : []),
      // (2026-10-13: a long rack against the back wall, under the high windows, with what was stored on it)
      { id: 'rack_wide', x: -1.6, z: -3.47, rot: 0, on: [1] },
    ],
    loot: [
      [-4.2, 0.14, -3.5], [-4.2, 0.74, -3.5], [-4.2, 1.34, -3.5], [4.2, 0.14, -3.5], [4.2, 0.74, -3.5], [4.2, 1.34, -3.5],
      [-5.0, 0.37, 2.6], [-4.4, 0.37, 1.5], [-2.5, 0.02, -1.0], [2.8, 0.02, 1.8],
    ],
    // (what makes a barn of it: posts under two tie beams, and the stalls boarded off between them)
    fittings: [{ level: 0, list: BARN }],
    usage: ['Farm', 'Industrial'],
  };
}

export function shedPlan(): Blueprint {
  return {
    w: 4, d: 3.2, h: 2.4, ext: 'planks_ext', int: 'planks', floor: 'floor_wood', roof: 'roof_iron', roofType: 'shed',
    walls: [
      { side: 'front', ext: 'planks_ext', int: 'planks', openings: [door(-0.5, 0.5)] },
      { side: 'back', ext: 'planks_ext', int: 'planks', openings: [] },
      { side: 'left', ext: 'planks_ext', int: 'planks', openings: [] },
      { side: 'right', ext: 'planks_ext', int: 'planks', openings: [win(-0.4, 0.4, 1.0, 1.8)] },
    ],
    furniture: [
      { id: 'Shelf_01', x: -0.9, z: -1.26, rot: 0 },
      { id: 'wooden_crate_01', x: 1.15, z: -1.0, rot: 0.25 },
      // (2026-10-13: a rack down the wall that has no window in it)
      { id: 'rack_small', x: -1.47, z: 0.35, rot: Math.PI / 2, on: [2] },
    ],
    loot: [[-0.9, 0.44, -1.3], [-0.9, 1.24, -1.3], [1.15, 0.37, -1.0], [0.6, 0.02, 0.6]],
    usage: ['Farm', 'Industrial'],
  };
}

export function garagePlan(rng: RNG): Blueprint {
  // A workshop: a bay a car is driven into, a bench and shelves down the other side
  return {
    w: 9, d: 7, h: 3.4, ext: 'concrete', int: 'concrete', floor: 'floor_concrete', roof: 'roof_iron', roofType: 'shed',
    walls: [
      { side: 'front', ext: 'concrete', int: 'concrete', openings: [gap(-3.7, -0.7, 2.8), door(1.7, 2.7)] },
      { side: 'back', ext: 'concrete', int: 'concrete', openings: [win(-2.9, -1.9, 1.7, 2.4), win(1.6, 2.6, 1.7, 2.4)] },
      { side: 'left', ext: 'concrete', int: 'concrete', openings: [win(-0.6, 0.6, 1.7, 2.4)] },
      { side: 'right', ext: 'concrete', int: 'concrete', openings: [win(1.4, 2.4, 1.7, 2.4)] },
    ],
    furniture: [
      ...(rng.chance(0.45) ? [{ id: 'covered_car', x: -2.2, z: 0.1, rot: 0.03 }] : []),
      { id: 'metal_office_desk', x: 3.2, z: -2.8, rot: 0 },
      { id: 'steel_frame_shelves_01', x: 4.03, z: -0.9, rot: -Math.PI / 2, scale: 0.1 },
      { id: 'steel_frame_shelves_01', x: 4.03, z: 0.35, rot: -Math.PI / 2, scale: 0.1 },
      { id: 'utility_box_01', x: 0.7, z: -3.05, rot: 0 },
      { id: 'barrel_03', x: 1.5, z: -2.9, rot: 0 },
      { id: 'Barrel_01', x: -4.0, z: 2.9, rot: 0 },
      // (two tyres, one on the other)
      { id: 'old_tyre', x: 3.85, z: 2.75, rot: 0.4, y: 0.08 },
      { id: 'old_tyre', x: 3.82, z: 2.78, rot: 1.5, y: 0.24 },
      { id: 'wooden_crate_01', x: 0.3, z: 2.6, rot: 0.2 },
      { id: 'wooden_ladder', x: -4.05, z: -2.2, rot: Math.PI / 2 },
      // (2026-10-13: a rack of parts at the back of the bay, between the window and the fuse box)
      { id: 'rack_small', x: -0.9, z: -2.97, rot: 0, on: [1, 2] },
    ],
    loot: [
      [2.7, 0.81, -2.8], [3.7, 0.81, -2.8],
      [4.03, 0.14, -0.9], [4.03, 0.74, -0.9], [4.03, 1.34, -0.9], [4.03, 0.14, 0.35], [4.03, 0.74, 0.35], [4.03, 1.34, 0.35],
      [-0.2, 0.02, -2.5], [1.4, 0.02, 0.8], [3.0, 0.02, 1.6], [-3.9, 0.02, -3.0],
    ],
    usage: ['Industrial'],
  };
}
