// The ruined walled town in the desert: a palace-fort at its point, the best stretch of its wall with three
// towers, the bent gate over a causeway, a quarter of dug-out houses, the footings of the north wall with four
// small towers, and the wall that ran out to the river for water. It is built from the measurements of a real one
// (Calatrava la Vieja, in La Mancha) and from nothing else of it: every stone here is laid by rule, in this file,
// as plain numbers.
//
// It comes in PIECES, each in its own measure, each to be set down and turned by itself: the ground of the map is
// the map's to shape, and the pieces stand on whatever it is given. `ruinsPlan` says where each stood in the real
// town, for whoever wants that; nothing here depends on it.
//
// What is the real town's: the plan and sizes of each piece, the heights, which wall is whole and which is a
// footing, the great arch, the church with its round end, the courts stepping down, the cisterns. What is ours,
// because a ruin has no insides and a place that is fought over needs them: every floor, stair and platform in the
// towers, the walks along the walls, the way the gate's passage is overlooked, the rooms of the courts, the ways
// out of the cisterns, and where the walls are breached.
//
// Rules and layout only: no drawing here. The game builds each piece from `ruinParts` (src/world/ruins.ts); the
// server wants `ruinLoot`, `ruinProps` and `ruinHomes`. In a piece's own measure `x` and `z` lie on the ground and
// `y` is metres above the town's top, which is the height a `Place` gives.

import type { Place } from './bunker';

export { PIECE_NAMES, ruinAt, ruinLocal, hash, rough, inside, outside, along } from './ruins/shapes';
export type { V2, V3, Piece, Paint, Body, Opening, Wall, Floor, Slab, Flight, Heap, Lump, Beam, Rail, Part } from './ruins/shapes';
export { wallTop, wallLength, wallLengths } from './ruins/walls';
export type { Length } from './ruins/walls';
export { build, ALCAZAR, rampY, CURTAIN, GATE, rampYGate, HONEYCOMB, SPUR, NORTH, ruinParts } from './ruins/pieces';
export { ruinFoot, CUT_IN, ruinGround, ruinFloor, ruinBase, OUTLINE, LAND, PATHS, TRACK, RIVER, GENTLE, ruinsLayout, ruinsPlan, ruinsGround } from './ruins/ground';
export type { Hold, GroundKind, Ground, Stood } from './ruins/ground';
export { RUIN_TIER, ruinLoot, ruinProps, ruinFires, ruinHomes } from './ruins/found';
export type { RuinUsage, RuinLoot, GroundAt } from './ruins/found';

export type { Place };
