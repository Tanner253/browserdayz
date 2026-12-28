// The seats of every vehicle: where whoever sits in each is put, and how they sit there (src/game/avatar/seated.ts).
// Measured on the models themselves, by lines cast through them (2026-12-28, the owner: "need to make sure our new player
// models fit in vehicles now, and dont protrude from them"), in the vehicle's own frame: x to its right, y up from the
// middle of its body (RIDE_HEIGHT over the road), z back.

import type { SeatPose } from '../avatar/seated';

type At = [number, number, number];

/**
 * Where a body in each seat is said to be: what the door it gets in and out by is told from, and where its root is put.
 * (Where it is drawn is SIT_OF's: these are the places the server and the doors have always gone by.)
 * The driver on the left, then beside them, then the two behind.
 */
export const SEAT_AT: At[] = [
  [-0.41, -0.34, 0.06],
  [0.41, -0.34, 0.06],
  [-0.41, -0.34, 1.0],
  [0.41, -0.34, 1.0],
];
const SEAT_CAR: At[] = [
  [-0.4, -0.84, -0.32],
  [0.4, -0.84, -0.32],
  [-0.4, -0.74, 0.56],
  [0.4, -0.74, 0.56],
];
/** (the pilot on the left; the owner, 2026-10-14: "the fly/get in (copilot) interaction positions seem to be backwards to me") */
const SEAT_HELI: At[] = [
  [-0.36, -0.28, -0.75],
  [0.36, -0.28, -0.75],
];

/** the seats of each kind of car (the `k` of a VehicleInfo) */
export const SEATS_OF = [SEAT_AT, SEAT_CAR, SEAT_HELI];

const sat = (at: At[], how: (k: number) => Omit<SeatPose, 'from'>): SeatPose[] => at.map((from, k) => ({ from, ...how(k) }));
const side = (k: number) => (k % 2 ? 1 : -1);

/**
 * How big a body is drawn in the jeep and behind in the police car, whose cabins are made smaller than people are: from
 * the cushion to the roof they have 85 and 81 cm, and a survivor in a helmet sits 95 tall.
 */
const TIGHT = 0.95;

/** how each is sat in: the cushion, the back and the roof of it, and what the feet and the hands are on */
export const SIT_OF: SeatPose[][] = [
  // The jeep: a bench a hand over its floor under a roof 86 cm above that, so the knees are up, and the driver's either
  // side of the wheel.
  // (The driver off its back a little: against it, the wheel is further than arms are long.)
  sat(SEAT_AT, (k) =>
    k === 0
      ? { seat: [-0.41, 0.38, 0.2], size: TIGHT, lean: 0.2, roof: 1.23, feet: { apart: 0.13, y: 0.13, z: -0.3, up: 0.45 }, knees: 0.45, wheel: { at: [-0.412, 0.63, -0.333], r: 0.19, tilt: Math.PI / 4, hands: 1.45 } }
      : k === 1
      ? { seat: [0.41, 0.38, 0.29], size: TIGHT, lean: 0.27, roof: 1.23, feet: { apart: 0.13, y: 0.13, z: -0.28, up: 0.3 }, knees: 0.12 }
      : { seat: [0.41 * side(k), 0.38, 1.12], size: TIGHT, lean: 0.27, roof: 1.25, feet: { apart: 0.12, y: 0.13, z: 0.63, up: 0 }, knees: 0.2 },
  ),
  // The police car: legs out to the pedals in front. Behind, a cage a hand from the cushion and a roof lower than
  // anybody sat up is tall: the knees apart, the body laid back along the seat.
  sat(SEAT_CAR, (k) =>
    k < 2
      ? { seat: [0.4 * side(k), -0.35, 0.06], lean: 0.2, roof: 0.6, feet: { apart: 0.12, y: -0.56, z: -0.74, up: 0.55 }, knees: 0.15, ...(k ? {} : { wheel: { at: [-0.435, 0.109, -0.414] as At, r: 0.169, tilt: 0.33, hands: 1.15 } }) }
      : { seat: [0.4 * side(k), -0.22, 1.0], size: TIGHT, lean: 0.52, roof: 0.585, feet: { apart: 0.13, y: -0.56, z: 0.6, up: 0 }, knees: 0.5 },
  ),
  // The helicopter: feet on the pedals, the stick between the knees.
  sat(SEAT_HELI, (k) => ({ seat: [0.311 * side(k), 0.39, -0.63], lean: 0.16, roof: 1.335, feet: { apart: 0.115, y: 0.03, z: -1.22, up: 0.62 }, knees: 0.02, ...(k ? {} : { stick: [-0.314, 0.555, -1.04] as At }) })),
];
