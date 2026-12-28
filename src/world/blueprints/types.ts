// What a plan of a building is made of: the openings in its walls, the walls, the floors over the ground one, stairs,
// what stands in it (`Blueprint`), and the makers of openings. buildings.ts builds what these say (`planBuilding`).
import type { Surface } from '../../core/physics';
import type { RoofLadder } from '../../sim/ladders';

/** (`Gas` is not a kind of building: it is whatever stands under the gas, whatever else it is. See src/sim/gas.ts.) */
// (2026-10-13: "a specific type of loot is in specific types of buildings". A building that is FOR something is of
// that kind and no other: a clinic is not also a house, nor a shop, nor a shed a part of the village. They were,
// and a clinic's shelves held hats and tins, the shop's held hatchets and Kamenka's hospital held rifles. And a
// hospital is a kind of its own beside a clinic: "the small medical buildings should lean heavy on bandages and
// stims and less medkits and the hospital should be medkit abundant and lots of stims".)
export type Usage = 'Village' | 'Town' | 'Farm' | 'Industrial' | 'Military' | 'Hunting' | 'Medic' | 'Hospital' | 'Police' | 'Shop' | 'Gas' | 'Bunker' | 'First' | 'Lab' | 'Vault' | 'East';

export type MatKey =
  | 'plaster_ext' | 'brick_ext' | 'planks_ext' | 'planks' | 'int_plaster' | 'int_painted'
  | 'floor_wood' | 'floor_lino' | 'floor_concrete' | 'roof_iron' | 'roof_tiles' | 'concrete' | 'trim' | 'glass'
  | 'ceiling' | 'ward_wall' | 'office_wall' | 'tile_wall' | 'steel' | 'bitumen' | 'cell_wall'
  | 'hosp_ext' | 'ochre_ext' | 'trim_white' | 'limewash' | 'int_whole' | 'cell_paint' | 'wall_concrete' | 'floor_earth' | 'plinth' | 'cold_steel' | 'ward_dado' | 'office_dado' | 'tile_dado' | 'cell_dado' | 'lamp'
  | 'brick_red' | 'brick_white' | 'brick_rough' | 'plaster_grey' | 'plaster_yellow' | 'plaster_green' | 'planks_green' | 'planks_blue' | 'planks_brown'
  | 'roof_iron_clean' | 'roof_iron_green' | 'roof_iron_red' | 'roof_slate' | 'slab' | 'paving' | 'floor_garage' | 'floor_litter' | 'home_things'
  | 'paper_ochre' | 'paper_green' | 'paper_blue' | 'paper_bare' | 'paint_rose' | 'paint_green'
  | 'frame_white' | 'frame_blue' | 'frame_green'
  | 'brick_bared' | 'log_end' | 'shell_floor' | 'floor_terrazzo' | 'floor_quarry'
  | 'boards_blue' | 'boards_green' | 'boards_pale' | 'lime_brick' | 'roof_green_paint' | 'church_ochre' | 'stone_ext' | 'boards_red'
  | 'roof_tar' | 'roof_tin' | 'roof_sage' | 'roof_shifer'
  | 'kam_fallen' | 'kam_rose' | 'kam_blue' | 'kam_cream' | 'kam_dust' | 'kam_ash';

export interface Opening {
  a: number; // start along wall (building-local coordinate on the wall axis)
  b: number;
  bottom: number;
  top: number;
  /** (`grille`: bars from `bottom` to `top`, as a cell has: a body does not pass, the eye and a shot do) */
  kind: 'door' | 'window' | 'gap' | 'grille';
  /** a window boarded up from outside: planks nailed across it, and no glass left in it */
  boards?: boolean;
  /** a window with bars over it outside */
  bars?: boolean;
  /** it leads into another part of the same building (see Blueprint.joined), not out of doors: no step before it */
  join?: boolean;
  /** a door put into the plan after the map's doors were numbered (2026-12-27): it is numbered after every other on the map */
  added?: boolean;
}

/**
 * What the outside of a building has on it beside its walls: everything that makes a wall a face. All of it stands
 * a hair proud of the wall it is on, and no face of any of it lies in a face of anything else.
 */
export interface Dress {
  /** the foot of the wall: how high, and of what */
  plinth?: { h: number; key: MatKey };
  /** a band round the building at every floor, and one under the wall round the roof */
  bands?: MatKey;
  /** the coping on the wall round its roof, where it is not of concrete */
  cope?: MatKey;
  /** a lintel over every window and a sill under it */
  trim?: MatKey;
  /** flat piers up the face, from the plinth to the top: where along each side (the building's own x, or z for its ends), how wide */
  piers?: { front?: number[]; back?: number[]; left?: number[]; right?: number[]; w: number; key: MatKey };
  /** inside: which paint has which oil paint under it, to the height of a shoulder */
  dado?: Partial<Record<MatKey, MatKey>>;
}

export interface WallDef {
  side: 'front' | 'back' | 'left' | 'right' | 'inner';
  from?: [number, number];
  to?: [number, number];
  ext: MatKey;
  int: MatKey;
  openings: Opening[];
  /** added after the map's dice were cast: its doors are hung shut and throw none (a door's two throws moved every yard after them) */
  still?: boolean;
  /**
   * Stretches of an outside wall that another part of the same building stands against on this floor (the
   * building's own measure along the wall): the wall is there, and nothing of its face is put on them.
   */
  covered?: [number, number][];
}

export type Side = 'front' | 'back' | 'left' | 'right';

export interface Furn {
  id: string;
  x: number;
  z: number;
  rot: number;
  scale?: number;
  y?: number;
  /** knocked over: turned nose down and over to its side (radians) after it is turned about, and laid on the floor as it then lies */
  tip?: [number, number];
  /** a rack (see RACKS): the boards of it that a thing is kept on, counted from the lowest (0) */
  on?: number[];
}

/** A floor above the ground one: its own walls, what stands in it and what is found there (heights from its own floor). */
export interface Upper {
  h: number;
  int: MatKey;
  floor: MatKey;
  walls: WallDef[];
  furniture: Furn[];
  loot: [number, number, number][];
}

/** A straight flight of stairs along z: x0 to x1 wide, its foot at z = foot on the floor, its head at z = top on the floor above. */
export interface Stairs {
  x0: number;
  x1: number;
  foot: number;
  top: number;
}

/** A floor above the ground one, in a building of several (see Blueprint.levels). */
export interface Level extends Upper {
  /** what is kept on this floor, where that is not what the building at large is for */
  usage?: Usage[];
}

/**
 * A stairwell, the same on every floor: out from the floor along z to a landing half way up, and back beside
 * the way out to the floor above. `x0`..`x1` is how wide it is (each half flight a little under half of that);
 * `land` is the z at which the flights leave a floor and come to the next, `far` the z of the well's far end,
 * where the landing is. It goes from the ground to the roof, or only as far as the floor numbered `upTo` (1 is
 * the first above the ground).
 */
export interface Well {
  x0: number;
  x1: number;
  land: number;
  far: number;
  upTo?: number;
}

/** A flat roof that is walked on: a wall round its edge, and a room over the head of each stair. */
export interface Deck {
  /** how high the wall round the edge stands over the roof */
  parapet: number;
  /** how high the rooms on it are, and their walls (side 'inner': the roof has no sides of its own) */
  h: number;
  walls: WallDef[];
  /** the roof of each of those rooms */
  roofs: { x0: number; x1: number; z0: number; z1: number }[];
  /** plain shapes that stand on it (a vent, a tank, a mast): heights from the roof */
  boxes: { key: MatKey; x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; soft?: boolean }[];
  furniture: Furn[];
  loot: [number, number, number][];
  usage?: Usage[];
  /** places on it that always hold a thing: which thing, and which of `loot` (by its x and z) */
  keeps?: { id: string; x: number; z: number }[];
  /** where the wall round its edge is left out: the way onto another roof beside it, or onto stairs outside */
  open?: { side: Side; a: number; b: number }[];
}

/**
 * Stairs of steel outside a wall, for getting out by: a landing at the door of every floor above the ground, and
 * between one landing and the next two half flights that turn on a landing of their own, the lower under the
 * upper. `at`: where along the wall the doors are (the building's own measure); `dir`: which way along the wall
 * the flights run from the doors (1: the way the measure grows); `floors`: how many floors above the ground have
 * a door onto it; `roof`: it goes on up to the roof (whose wall is left open there: see Deck.open).
 */
export interface Escape {
  side: Side;
  at: number;
  dir: 1 | -1;
  floors: number;
  roof?: boolean;
}

/** Shapes inside a floor that are not walls: bars, a counter, a plinth. Heights from that floor. */
export interface Fitting { key: MatKey; x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; soft?: boolean; glass?: boolean; /** what stops a body and a shot, and nothing drawn: a round column's, which is drawn apart */ bare?: boolean }

export interface Blueprint {
  w: number;
  d: number;
  h: number;
  upper?: Upper;
  stairs?: Stairs;
  /**
   * The floors above the ground one, where there are more than one of them (or a roof that is walked on): then
   * `upper` and `stairs` are not used. With `wells` for the stairs between them and `deck` for the roof.
   */
  levels?: Level[];
  wells?: Well[];
  deck?: Deck;
  /** bars, counters and the like: by floor (0 is the ground) */
  fittings?: { level: number; list: Fitting[] }[];
  /** what its outside is called over its door: where the board hangs, and what it says */
  /** (`out`: how far before the wall, when it stands on something built out from it; `size`: how many times the usual board) */
  sign?: { x: number; y: number; text: string; sub: string; board?: string; ink?: string; out?: number; size?: number };
  /** what its outside has on it beside its walls (see Dress) */
  dress?: Dress;
  /**
   * The sides it has no wall on, because it is one part of a building of several and another part's wall is there
   * (2026-10-12: "i dont like the rigid box style we have, can we not come up with more creative layouts?"). A
   * building that is not one box is several of these stood against one another, their floors at one height: a
   * wing has no wall where it meets the block it is a wing of, its floors run on to that block's wall, and the way
   * between the two is a door in that wall (an Opening with `join`).
   */
  joined?: Side[];
  /** stairs of steel outside it (see Escape) */
  escapes?: Escape[];
  /** and ladders up its walls to the roof (src/sim/ladders.ts); where one comes up, the wall round the roof is left out (Deck.open) */
  ladders?: RoofLadder[];
  ext: MatKey;
  int: MatKey;
  floor: MatKey;
  roof: MatKey;
  roofType: 'gable' | 'shed' | 'flat';
  /**
   * Its outside is a model (walls, plinth, roof): none of that is made here, only what a model that is a
   * shell has not got. The inside faces of its walls, its floor and ceiling, glass, doors, and what stops a body.
   * `lift`: how far the model's own ground is under the floor. `ridge`, `eave`: how high over the floor the top of
   * its roof is, in the middle and at its edge, and `out`: how far from the middle that edge is.
   */
  shell?: { /** none: its outside is laid as any other building's, in the measures the model had */ model?: string; lift: number; ridge: number; eave: number; out: number };
  /**
   * It is ALL a model's, inside and out: rooms, floors, stairs. Nothing of it is made here but the ground under
   * it, doors hung in its doorways, and its places for things; what stops a body and a shot is the model's own
   * triangles (made when it is built). `lift`: how far the model's own ground is under its ground floor.
   * `floors`: how high each floor is over the ground one (a place for a thing at one of those heights lies on that
   * floor). `doors`: a leaf hung at [x, y, z] (its hinge, on the sill), turned `rot`, `w` wide and `h` high.
   */
  whole?: {
    model: string; lift: number; surface: Surface; floors: number[]; doors: { x: number; y: number; z: number; rot: number; w: number; h: number }[];
    /** the walls between rooms the model has not got, floor by floor over the ground one (that one's are `walls`): how high over it, how tall */
    rooms?: { y: number; h: number; walls: WallDef[] }[];
    /** rooms that stand off the model's own feet (a house on piles): how high, and each one's plan [x0, x1, z0, z1] (see `seatDrop`) */
    off?: { y: number; rooms: [number, number, number, number][] };
    /** how high over its floor its uppermost room's ceiling is: under it is indoors (else its ground floor's rooms alone) */
    top?: number;
    /** the holes in its walls where a window was (scripts/model-holes.mjs finds them): which wall, how far out its face is, from and to along it, foot and top over the floor */
    sashes?: ['front' | 'back' | 'left' | 'right', number, number, number, number, number][];
  };
  /**
   * How many throws of the map's dice its windows (one each) and doors (two) took before it was redrawn (2026-12-27).
   * They now throw dice of their own and that many are passed over, so that its yard, and every place for a thing
   * numbered after it, is as it was whatever windows and doors the new plan has.
   */
  threw?: number;
  walls: WallDef[];
  furniture: Furn[];
  loot: [number, number, number][];
  usage: Usage[];
}

export const T = 0.2; // wall thickness
/** a door's `leaf` when it is steel, where a container's is 0 or 1 */
export const PLATED = 2;
/** how thick the floor between two storeys is */
export const SLAB = 0.2;

export const win = (a: number, b: number, bottom = 0.9, top = 2.05): Opening => ({ a, b, bottom, top, kind: 'window' });
export const door = (a: number, b: number, top = 2.1): Opening => ({ a, b, bottom: 0, top, kind: 'door' });
/** bars from a hand over the floor to over a head: seen and shot through, and nobody's way through */
export const grille = (a: number, b: number, bottom = 0.2, top = 2.2): Opening => ({ a, b, bottom, top, kind: 'grille' });
export const gap = (a: number, b: number, top = 2.1): Opening => ({ a, b, bottom: 0, top, kind: 'gap' });
/** a door the plan was given since the map's were numbered (see Opening.added) */
export const late = (a: number, b: number, top = 2.1): Opening => ({ ...door(a, b, top), added: true });
