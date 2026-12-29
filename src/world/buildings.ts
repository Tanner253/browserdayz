// Procedural buildings: walls with door/window cut-outs (two material layers),
// floors, ceilings, gable / shed / flat roofs, window frames + glass, hinged doors,
// hand-authored interior layouts with Poly Haven furniture, yard props and loot
// spawn points. All static geometry is merged per material for the whole map.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type RAPIER from '@dimforge/rapier3d-compat';
import { assets } from '../core/assets';
import { extractParts } from '../core/gltf-utils';
import { physics, AJAR_GROUPS, BODY_QUERY, GLASS_GROUPS, WORLD_GROUPS, type Surface } from '../core/physics';
import { RNG } from '../core/noise';
import { SHADOW_FRUSTA, type Atmosphere, type ShaderPatch } from './atmosphere';
import { GAS, gasDepth, gasZone } from '../sim/gas';
import { PILLBOX, POST_ROOM, postAt, postFoot, postYaw } from '../sim/posts';
import type { Tier } from '../sim/tiers';
import { watchtowerTier } from '../sim/watchtowers';
import { BUILDING_FOOTPRINT, CELL, TOWN, WORLD_NX, WORLD_NZ, WORLD_X0, WORLD_Z0, bunkerPlace, westTier, heightAt, idx, type BuildingPlot, type Instance, type SiteKind, type World } from './worldgen';
import { bunkerAt, bunkerPlan, bunkerWings, LEVELS, levelY } from '../sim/bunker';
import { mineProps, minePlaces } from '../sim/mine';
import { shtolnyaThings, valleyPlaces } from '../sim/valley';
import { ARMY_ABOUT, campPlaces } from '../sim/camps';
import { wreckUnder } from '../sim/bridge';
import { LATER_TOWNS, NEWEST_TOWNS, TOWNS } from '../sim/towns';
import { castleLoot, castleProps } from '../sim/castle';
import { CRATE_KINDS, SEARCHED_KINDS, markInside } from '../sim/storage';
import { aditPlaces, benchAt, inPassages } from '../sim/rudnik-works';
import { frameToWorld, planBasements, type RoomKind } from '../sim/basements';
import { buildBasement, roomVolume, type Kit } from './basement-build';
import { ballOf, boxGeo } from './box-geo';
import { shadesJoined, WallLay } from './wall-lay';
import { beyond, buildingsBy, clearWaysOut, clearWells } from './ways-out';
import { cullBatch, letGoOnPhone, wallsFirst } from './batch-cull';
import { TOUCH } from '../core/device';
import { leant, roofLadder, type Rungs } from '../sim/ladders';
import { Laid } from './priozerny/mesher';
import { ladder as ironLadder } from './stack-gallery';
import { wearPiece, type WearFace, type WearHouse } from './wear-data';
import { layShell } from './shell-lay';
import { layShanty } from './shanty-lay';
import { SHANTY_HUNG, shantyParts } from './house/shanty';
import { HouseParts, type Hole, type HouseJob, type HousePart } from './house/parts';
import { dice } from './house/shape';
import { isLogs, outsideWalls } from './house/walls';
import { isCity } from '../sim/priozerny-sizes';
import { cityDress } from './priozerny/dress';
import { hang, hungThings } from './house/hung';
import { insides, roomLook, type RoomFace, type RoomLook } from './house/insides';
import { CHURCH, greatRooms } from './house/great-rooms';
import { flues } from './house/flues';
import { RISE, TREAD, alongWall, wayDown } from './house/door-steps';
import { litter } from './house/litter';
import { homeThings } from './homes';
import { Rooms } from './house/rooms';
import type { LitHouse } from './room-light';
import { HANDLE_IN, handleMetal, handles, leafLine, leafLook, leafOf } from './door-look';
import { hangBoards, type SignBoard } from './house/boards';
import { canopy, glazing, shutters, openSashes } from './house/openings';
import { roofing } from './house/roofs';
import { isKam } from '../sim/kamenka-sizes';
import { kamDress } from './kamenka/dress';
import { against as kamAgainst } from './kamenka/plans';
import { KAM_COUNTED } from '../sim/kamenka-things';
import { type Over, kamBlock, lengths, settle } from './kamenka/numbers';
import { weatherGlass, weatherShell, weatherWall } from './weathering';
import { blueprint } from './blueprints';
import { PLATED, SLAB, T, type Blueprint, type Furn, type MatKey, type Side, type Stairs, type Usage, type WallDef, type Well } from './blueprints/types';

/** where the valley begins, going east: x, metres (the green west's east edge, by the big map) */
const VALLEY_FROM = -700;


export interface LootPoint {
  x: number;
  y: number;
  z: number;
  usage: Usage[];
  building: string;
  /** on the floor (room for long items) rather than on furniture */
  floor: boolean;
  /** which step of the map it is on, 1 (the outskirts) to 5 (the bunker): see src/sim/tiers.ts. Said once every place has been made. */
  tier?: Tier;
  /**
   * kept stocked with something to fight with (see Economy), never left empty for long:
   * a firearm where firearms were kept (police, guard posts), any weapon elsewhere
   */
  arms?: 'guns' | 'any';
  /** this very thing is always here, put back a while after it is taken (the rifle on the hospital's roof, and its parts): see Economy */
  keeps?: string;
  /** the furniture surface this point sits on: world-space centre, yaw and usable half extents */
  surf?: { x: number; z: number; rot: number; hx: number; hz: number; /** free height above the surface */ clear: number };
  /** the part of that surface left to it where a home's own things stand on the rest (the page's: src/world/homes/) */
  spare?: LootPoint['surf'];
  /** in a piece of furniture, by its id: what the economy puts here is in it, not drawn (src/sim/storage.ts) */
  inside?: string;
}

/** what a basement's room keeps, by its kind (src/sim/basements.ts): a root cellar a village's, a vault the army's */
const CELLAR_USAGE: Record<RoomKind, Usage[]> = {
  stair: ['Village'], shaft: ['Village'], hall: ['Village'], root: ['Village', 'Farm'], closet: ['Village'], work: ['Industrial'],
  store: ['Farm', 'Village'], bunk: ['Military', 'Hunting'], vault: ['Military'],
};

// (what is searched is said in one place, src/sim/storage.ts; these two are there and said again here for what asks them of here)
export { CRATE_KINDS, SEARCHED_KINDS } from '../sim/storage';
/** the new towns' building ids (`<town>_<n>`): their plots are the last of the world's, and what they make comes after everything older (see `plan`) */
export const TOWN_PLOT = new RegExp(`^(${TOWNS.map((t) => t.name.toLowerCase()).join('|')})_\\d+$`);
/** the plots of the towns laid last of all (LATER_TOWNS): the last of the world's buildings */
const LATER_PLOT = new RegExp(`^(${LATER_TOWNS.map((t) => t.name.toLowerCase()).join('|')})_\\d+$`);
/** and the plots of the towns laid after those again (NEWEST_TOWNS) */
const NEWEST_PLOT = new RegExp(`^(${NEWEST_TOWNS.map((t) => t.name.toLowerCase()).join('|')})_\\d+$`);
/** how far from Kalat's middle the things set down in it lie (its pieces reach some 200 m) */
const KALAT_REACH = 260;

/**
 * Walls and doors are drawn before anything that grows or lies about (trees, grass and props
 * sit at -10 and up, see LodSet): whatever a wall hides is then thrown out by the depth test
 * before it is shaded. Drawn after them, as they were, a room in the woods paid for every
 * tree behind its walls: a fifth of the frame inside the outlying houses, more on a hot GPU.
 */
const WALLS_FIRST = -20;
/** walls hide what is behind them this far out (see wallsFirst), metres: further off a house is small, and hides little */
const WALLS_FIRST_TO = 260;

/** What lies between buildings (yards, fences, the village's things) is drawn and hidden by squares this wide, metres. */
const SQUARE = 48;

/** how far in from the model's edge items may sit: [along, deep] in metres; shelves have posts and a back panel */
const SURFACE_INSET: Record<string, [number, number]> = {
  Shelf_01: [0.07, 0.035],
  wooden_bookshelf_worn: [0.1, 0.07],
  steel_frame_shelves_01: [0.07, 0.05],
  old_bed_frame: [0.08, 0.1],
};
/** free height between one shelf board and the next */
const SHELF_CLEARANCE: Record<string, number> = { Shelf_01: 0.24, wooden_bookshelf_worn: 0.25, steel_frame_shelves_01: 0.46 };
/** top of each shelf board, measured from the models: hand-typed loot heights snap to the nearest one */
const SHELF_LEVELS: Record<string, number[]> = {
  Shelf_01: [0.14, 0.38, 0.66, 0.94, 1.22, 1.51, 1.79],
  wooden_bookshelf_worn: [0.11, 0.39, 0.67, 0.96, 1.28, 1.66],
  steel_frame_shelves_01: [0.13, 0.64, 1.15, 1.65],
};
/**
 * The two racks of angle iron and boards (2026-10-13, the owner's: "have we thoroughly gone through all the props
 * objects and made sure we used them to their fullest extent"), and where on each a thing can lie, measured on the
 * models by rays (assets-src/_wf/me/boards.mjs). `boards`: the top of each board over the rack's foot, lowest
 * first. `mid`, `half`: the middle of the part of a board that is clear, and how far that part reaches either way,
 * along the rack and into it (the narrow one is not stood about its frame's middle, a coil of rope lying at one
 * foot of it; and a brace crosses the back of both, so that the back third of a board is left alone). `clear`: the
 * room over a board before the next. `places`: how many things lie side by side on one board.
 *
 * A rack is stood in a building as anything is (Furn), and says which of its boards hold a thing (`on`). Those
 * places are not made where the building's others are: they come after every other place on the map (see
 * `racked`), since a place is known by its number and a new one anywhere else would renumber all that follow it.
 */
const RACKS: Record<string, { boards: number[]; mid: [number, number]; half: [number, number]; clear: number; places: number }> = {
  rack_small: { boards: [0.187, 0.724, 1.265, 1.824], mid: [0.08, 0.06], half: [0.42, 0.2], clear: 0.46, places: 1 },
  rack_wide: { boards: [0.183, 0.728, 1.256, 1.828], mid: [0, 0.06], half: [0.84, 0.2], clear: 0.46, places: 2 },
};
/**
 * What a building under the gas keeps over its kind's own (the owner, 2026-10-17: "we need more loot places"; the gas
 * was asked for 165 things on its 127 places, and what did not fit was never put down): racks along its free walls, on
 * every board, and a few places on a floor for a rifle. Stood clear by a hand's breadth of what is there (measured on
 * the models: a wide rack 1.81 m by 0.61, a small one 1.19 by 0.62, both 1.88 high), and of every door, and under no
 * window lower than they are tall (the garage's side window is at 1.7 m: its rack stands between that and the barrel).
 * Their places come after every other place on the map, as every rack's do (see RACKS).
 */
const UNDER_GAS: Partial<Record<BuildingPlot['type'], { furniture: Furn[]; floor?: [number, number][] }>> = {
  barn: {
    furniture: [
      { id: 'rack_wide', x: 1.3, z: -3.47, rot: 0, on: [0, 1, 2, 3] },
      { id: 'rack_wide', x: -5.47, z: -1.6, rot: Math.PI / 2, on: [0, 1, 2, 3] },
      { id: 'rack_wide', x: 5.47, z: 1.2, rot: -Math.PI / 2, on: [0, 1, 2, 3] },
    ],
    floor: [[-2.6, 2.8], [2.6, -2.4], [4.0, 1.0], [-3.0, -2.6]],
  },
  garage: { furniture: [{ id: 'rack_small', x: -3.97, z: 1.6, rot: Math.PI / 2, on: [0, 1, 2, 3] }] },
  // (A small rack in the room of beds, between the arms room's door and the front wall, and four places on its floor:
  // the eight places of the long rack that stood in the arms room until the gun rack was given that wall, the two one
  // inside the other, 2026-10-19. As many places, in the same order, so that none after them is renumbered.)
  barracks: { furniture: [{ id: 'rack_small', x: 3.17, z: 2.42, rot: -Math.PI / 2, on: [0, 1, 2, 3] }], floor: [[-4.6, 0.3], [-1.2, -0.3], [1.9, 0.9], [4.6, -0.2]] },
};
/** how high what is kept on a bed lies over its feet: on its bedding (src/world/beds.ts) */
const BED_TOP = 0.59;
/** how far under its rim the lid of a water barrel is */
const BARREL_LID = 0.032;
/** furniture whose loot sits on the very top of the model (height taken from the model, not hand-typed) */
const TOP_SURFACE = new Set(['WoodenTable_01', 'painted_wooden_table', 'electric_stove', 'painted_wooden_cabinet', 'metal_office_desk', 'lab_counter', 'steel_table', 'surgical_trolley']);


/** (`tile`: metres one picture covers. As big as the wall it was photographed on, by Poly Haven's own measure, since 2026-12-27: at twice that a brick was as long as a forearm. `gain` brings each to the share of light the real thing gives back, as scripts/look-audit.mjs measures it: old boards 0.1 to 0.16, rusted iron 0.13, brick 0.17, concrete 0.2 to 0.27. Before it the darkest were a fifth of that, and a roof in full sun was black.) */
const MATS: Record<Exclude<MatKey, 'glass'>, { tex: string; tile: number; color?: number; /** its picture lightened so many times (a colour can only darken one) */ gain?: number; surface: Surface }> = {
  plaster_ext: { tex: 'worn_mossy_plasterwall', tile: 2.2, surface: 'plaster' },
  brick_ext: { tex: 'red_brick_plaster_patch_02', tile: 1.5, gain: 1.3, surface: 'concrete' },
  planks_ext: { tex: 'weathered_brown_planks', tile: 1.9, gain: 1.5, surface: 'wood' },
  planks: { tex: 'weathered_planks', tile: 2, gain: 1.6, surface: 'wood' },
  int_plaster: { tex: 'damaged_plaster', tile: 2.0, surface: 'plaster' },
  int_painted: { tex: 'painted_plaster_wall', tile: 2.4, color: 0xbfb8a0, surface: 'plaster' },
  // (plaster that has held: its whitewash gone, damp and dirt in it)
  int_whole: { tex: 'grey_plaster_02', tile: 2.0, color: 0xf6ecdc, gain: 1.15, surface: 'plaster' },
  floor_wood: { tex: 'wood_floor_worn', tile: 2.2, surface: 'wood' },
  floor_lino: { tex: 'old_linoleum_flooring_01', tile: 1.6, color: 0xd6e2ee, gain: 0.95, surface: 'wood' },
  // (a public building's: grey terrazzo; a shop's and a police post's: red quarry tile. Every floor that was not of boards was the one lino)
  floor_terrazzo: { tex: 'terrazzo_tiles', tile: 2.4, color: 0xcfdfcb, gain: 0.82, surface: 'wood' },
  floor_quarry: { tex: 'dirty_tiles', tile: 2, color: 0xf0fbff, gain: 1.9, surface: 'wood' },
  // (the town house's own: src/world/shell-lay.ts)
  shell_floor: { tex: 'wood_floor_worn', tile: 2.2, surface: 'wood' },
  floor_concrete: { tex: 'garage_floor', tile: 3, color: 0xe9ecf0, gain: 0.92, surface: 'concrete' },
  // (a barn's: trodden earth with straw in it)
  floor_earth: { tex: 'forrest_sand_01', tile: 2.4, color: 0xf7e2bd, gain: 1.55, surface: 'dirt' },
  roof_iron: { tex: 'rusty_corrugated_iron', tile: 2, color: 0xc9e6ff, gain: 2.9, surface: 'metal' },
  roof_tiles: { tex: 'clay_roof_tiles_02', tile: 2.5, gain: 1.3, surface: 'concrete' },
  concrete: { tex: 'dirty_concrete', tile: 3, gain: 1.15, surface: 'concrete' },
  // (a cast wall. The one above has mould on it in blots, and on a wall and a ceiling they came round every metre)
  wall_concrete: { tex: 'concrete_floor_worn_001', tile: 3, color: 0xfff1dc, gain: 2.3, surface: 'concrete' },
  trim: { tex: 'weathered_planks', tile: 1.2, color: 0x9a8f7c, gain: 3, surface: 'wood' },
  // (what lies on a bed's springs: old ticking, the colour of it and no more)
  // (For the buildings of several floors, 2026-10-11. No new pictures: the ones there are, painted.)
  // a ceiling: whitewash gone grey
  ceiling: { tex: 'painted_plaster_wall', tile: 3.2, color: 0xcfcbbd, surface: 'plaster' },
  // a ward's walls: the pale green every such wall was painted
  ward_wall: { tex: 'painted_plaster_wall', tile: 2.4, color: 0xa9bba6, surface: 'plaster' },
  // an office's: cream
  office_wall: { tex: 'painted_plaster_wall', tile: 2.4, color: 0xcdc3a2, surface: 'plaster' },
  // where it is washed down (theatre, morgue, the cells' passage): cold and near white
  tile_wall: { tex: 'painted_plaster_wall', tile: 1.6, color: 0xc4cdcc, surface: 'plaster' },
  // a cell's: grey-blue to the height of a man
  cell_wall: { tex: 'damaged_plaster', tile: 2.0, color: 0x8f9aa3, gain: 2.1, surface: 'plaster' },
  // bars, vents, a tank, a mast
  // (painted steel: there is no picture of bare plate among the ones the game has)
  steel: { tex: 'painted_plaster_wall', tile: 1.2, color: 0x565d63, gain: 2.2, surface: 'metal' },
  // a flat roof's felt
  bitumen: { tex: 'bitumen', tile: 2.6, color: 0xb9b5ad, gain: 4, surface: 'concrete' },
  // (For the faces of the two big buildings, 2026-10-12: "the new buildings need more character ... everything is
  // too plain". What a public building of that country and those years was painted, on the plaster there is.)
  // a hospital's: pale yellow gone dull
  // (on the plain painted plaster: the mossy one is dark and green, and it came out the colour of a ditch; the
  // bare grey one is stained in great patches, and a wall of it painted yellow was spotted like a hide)
  hosp_ext: { tex: 'painted_plaster_wall', tile: 3.2, color: 0xfff0b4, surface: 'plaster' },
  // a police station's: ochre limewash, forty summers old
  ochre_ext: { tex: 'painted_plaster_wall', tile: 3.2, color: 0xf0d098, surface: 'plaster' },
  // what stands proud of such a wall, painted white once: bands, the surrounds of windows, pilasters
  trim_white: { tex: 'painted_plaster_wall', tile: 2.2, color: 0xe7e2d2, surface: 'plaster' },
  // the foot of the wall: rendered and painted grey
  plinth: { tex: 'grey_plaster_02', tile: 1.8, color: 0x9d9b93, gain: 2.6, surface: 'concrete' },
  // the lower part of an inside wall, in oil paint, to the height of a shoulder: what a ward, an office, a washed-down
  // room and a cell had
  ward_dado: { tex: 'painted_plaster_wall', tile: 2.4, color: 0x6e8f78, gain: 1.7, surface: 'plaster' },
  office_dado: { tex: 'painted_plaster_wall', tile: 2.4, color: 0x8b7a56, gain: 1.8, surface: 'plaster' },
  tile_dado: { tex: 'long_white_tiles', tile: 1.6, color: 0xb9bcae, surface: 'plaster' },
  cell_paint: { tex: 'painted_plaster_wall', tile: 2.4, color: 0x75848b, gain: 1.6, surface: 'plaster' },
  cell_dado: { tex: 'damaged_plaster', tile: 2.0, color: 0x596672, gain: 2.4, surface: 'plaster' },
  // the casing of the morgue's cold chambers: sheet steel, bare
  cold_steel: { tex: 'painted_plaster_wall', tile: 1.6, color: 0xc4c8ca, surface: 'metal' },
  // the box of a ceiling light, its tubes long dead
  lamp: { tex: 'painted_plaster_wall', tile: 1.2, color: 0xe8e8e0, surface: 'metal' },
  // (2026-10-12: "we need more texture variations for our hand made buildings so they dont all use the same
  // textures". Ten more pictures (scripts/assets.config.mjs), and what a house is faced and roofed with is its own:
  // see SKINS.)
  // brick: new and red, whitewashed, rendered and coming through
  brick_red: { tex: 'red_brick_03', tile: 1.05, gain: 1.6, surface: 'concrete' },
  // (what is behind fallen plaster, and what a window was closed with: see BARED in weathering.ts)
  // (a log house's corners near by: sawn ends, and the moss its seams are packed with. scripts/log-ends.mjs)
  log_end: { tex: 'log_ends', tile: 1, surface: 'wood' },
  brick_bared: { tex: 'red_brick_03', tile: 1.05, gain: 1.9, surface: 'concrete' },
  brick_white: { tex: 'white_bricks', tile: 1.7, surface: 'concrete' },
  brick_rough: { tex: 'rough_plaster_brick_02', tile: 1.7, surface: 'concrete' },
  // plaster: bare, and distempered yellow or green
  plaster_grey: { tex: 'grey_plaster_02', tile: 2.0, surface: 'plaster' },
  // (the two painted ones, an ochre plaster that has fallen in plates and an old blue limewash: 2026-12-27)
  plaster_yellow: { tex: 'rough_plaster_broken', tile: 2.2, gain: 1.15, surface: 'plaster' },
  // (the bands down a painted house's corners)
  limewash: { tex: 'grey_plaster_02', tile: 1.7, color: 0xfffaf0, gain: 1.5, surface: 'plaster' },
  // (limewash the sun has had: a grey that was blue once)
  plaster_green: { tex: 'blue_plaster_weathered', tile: 2.4, color: 0xece0d6, gain: 1.05, surface: 'plaster' },
  // boards: painted, as a village's houses are
  planks_green: { tex: 'weathered_brown_planks', tile: 1.9, color: 0x9fbf9a, gain: 3.2, surface: 'wood' },
  planks_blue: { tex: 'weathered_brown_planks', tile: 1.9, color: 0x93b4cc, gain: 3.2, surface: 'wood' },
  planks_brown: { tex: 'weathered_brown_planks', tile: 1.9, color: 0xd9b18c, gain: 2.8, surface: 'wood' },
  // (2026-10-16, the new towns' log houses: boards painted as these villages paint them, and a shed's pale ones)
  boards_blue: { tex: 'blue_painted_planks', tile: 1.2, surface: 'wood' },
  boards_green: { tex: 'green_rough_planks', tile: 1.1, surface: 'wood' },
  boards_pale: { tex: 'distressed_painted_planks', tile: 1.6, surface: 'wood' },
  // (the rooms of a home, 2026-12-27: damask papers, a wall whose paper has rotted off it, oil paint come away in plates)
  paper_ochre: { tex: 'floral_jacquard', tile: 0.8, color: 0xe6cf9e, gain: 6.5, surface: 'plaster' },
  paper_green: { tex: 'floral_jacquard', tile: 0.8, color: 0xaebd98, gain: 6.0, surface: 'plaster' },
  paper_blue: { tex: 'floral_jacquard', tile: 0.8, color: 0xc4cdbe, gain: 6.5, surface: 'plaster' },
  paper_bare: { tex: 'decrepit_wallpaper', tile: 2.2, gain: 1.7, surface: 'plaster' },
  paint_rose: { tex: 'peeling_painted_wall', tile: 2.6, color: 0xf2dcc8, gain: 1.25, surface: 'plaster' },
  paint_green: { tex: 'peeling_painted_wall', tile: 2.6, color: 0x86dccb, gain: 1.35, surface: 'plaster' },
  // (what a window, a door and a corner board are painted: old gloss gone to the wood here and there)
  frame_white: { tex: 'distressed_painted_planks', tile: 1.4, color: 0xfffaf0, gain: 1.25, surface: 'wood' },
  frame_blue: { tex: 'distressed_painted_planks', tile: 1.4, color: 0x7fa9c6, gain: 2.3, surface: 'wood' },
  frame_green: { tex: 'distressed_painted_planks', tile: 1.4, color: 0x84a588, gain: 2.3, surface: 'wood' },
  // (the monastery's: old limewash, the brick showing where it has fallen. It was white_bricks, which read as grey
  // rubble in the game's light; the owner, 2026-10-23: "its ugly its textures around the walls dont look good")
  lime_brick: { tex: 'damaged_plaster', tile: 2.2, gain: 1.3, surface: 'plaster' },
  // (rough stone laid as it came out of the canyon: Rudnogorsk's footings and its foremen's houses)
  stone_ext: { tex: 'rock_wall_10', tile: 2.6, color: 0xe6bd9c, gain: 2.2, surface: 'concrete' },
  // (boards in the red iron oxide a mine was painted with, gone brown where the weather had them)
  // (the mining town's roofs: tar paper, zinc, green paint, and the grey asbestos sheet half the country is roofed with.
  // It stands on a rim the wind sweeps: these keep their own colour where the desert's dust makes one brown of the rest)
  roof_tar: { tex: 'bitumen', tile: 2.6, color: 0x9a958e, gain: 2.4, surface: 'concrete' },
  roof_tin: { tex: 'worn_corrugated_iron', tile: 1.5, color: 0xe2ebf2, gain: 1.35, surface: 'metal' },
  roof_sage: { tex: 'worn_corrugated_iron', tile: 1.5, color: 0x7f9f86, gain: 1.9, surface: 'metal' },
  roof_shifer: { tex: 'dirty_concrete', tile: 2.2, color: 0xd9dcdc, gain: 1.5, surface: 'concrete' },
  boards_red: { tex: 'weathered_brown_planks', tile: 1.9, color: 0xc4705a, gain: 2.6, surface: 'wood' },
  // sheet iron not yet rusted through: bare, and painted
  roof_iron_clean: { tex: 'worn_corrugated_iron', tile: 1.5, surface: 'metal' },
  roof_iron_green: { tex: 'worn_corrugated_iron', tile: 1.5, color: 0x86b08a, gain: 2.1, surface: 'metal' },
  roof_iron_red: { tex: 'worn_corrugated_iron', tile: 1.5, color: 0xb0705c, gain: 2.3, surface: 'metal' },
  // (the cathedral's: ochre limewash, its piers, bands and window surrounds white, as these churches are painted)
  church_ochre: { tex: 'painted_plaster_wall', tile: 3.2, color: 0xeccc8a, surface: 'plaster' },
  // (Kamenka's, 2026-12-28: plaster come off its bricks in sheets, and three old limewashes no other town has)
  kam_fallen: { tex: 'wall_bricks_plaster', tile: 2.6, surface: 'plaster' },
  kam_rose: { tex: 'grey_plaster_02', tile: 2.3, color: 0xe0ab95, gain: 1.35, surface: 'plaster' },
  kam_blue: { tex: 'grey_plaster_02', tile: 2.5, color: 0x8fafc9, gain: 1.4, surface: 'plaster' },
  kam_cream: { tex: 'painted_plaster_wall', tile: 2.9, color: 0xf2e6c9, surface: 'plaster' },
  // (what its bands and lintels were limewashed with, gone dun, and gone grey)
  kam_dust: { tex: 'grey_plaster_02', tile: 2.1, color: 0xc9b996, gain: 1.15, surface: 'plaster' },
  kam_ash: { tex: 'grey_plaster_02', tile: 2.4, color: 0x9a9a92, gain: 1.05, surface: 'plaster' },
  // (the monastery's: sheet iron painted green, as these churches' roofs are; bare metal with the sky in it came out black)
  roof_green_paint: { tex: 'worn_corrugated_iron', tile: 1.5, color: 0x74ad88, gain: 2.1, surface: 'metal' },
  roof_slate: { tex: 'grey_roof_tiles_02', tile: 1.9, surface: 'concrete' },
  // the slabs of a wall round a yard; what is laid before a door; a garage's floor
  slab: { tex: 'concrete_panels', tile: 2.5, color: 0xb9b6ad, gain: 2.2, surface: 'concrete' },
  paving: { tex: 'concrete_tiles_02', tile: 1.6, gain: 1.75, surface: 'concrete' },
  floor_garage: { tex: 'garage_floor', tile: 3, surface: 'concrete' },
  // (what lies on them: one picture of its own, see `material` and src/world/house/litter.ts)
  floor_litter: { tex: 'garage_floor', tile: 1, surface: 'plaster' },
  // (and what hangs and lies in the homes: src/world/homes/, one picture of its own as well)
  home_things: { tex: 'garage_floor', tile: 1, surface: 'wood' },
};
/**
 * What a building is faced and roofed with is one of several, chosen by its own number (and by no dice that
 * anything else is thrown with): two brick houses side by side are not the same brick. Not a building whose
 * outside is a model's, nor one that has a face of its own (see Dress).
 */
const SKINS: Partial<Record<MatKey, MatKey[]>> = {
  brick_ext: ['brick_ext', 'brick_red', 'brick_red', 'brick_white', 'brick_rough'],
  plaster_ext: ['plaster_ext', 'plaster_grey', 'plaster_grey', 'plaster_yellow', 'plaster_green'],
  planks_ext: ['planks_ext', 'planks_ext', 'planks_green', 'planks_blue', 'planks_brown'],
  roof_iron: ['roof_iron', 'roof_iron', 'roof_iron_clean', 'roof_iron_green', 'roof_iron_red'],
  roof_tiles: ['roof_tiles', 'roof_tiles', 'roof_slate'],
};
function reskin(bp: Blueprint, seed: number): Blueprint {
  if (bp.shell?.model || bp.whole || bp.dress) return bp;
  const dice = new RNG(seed ^ 0x5c1a7), chosen = new Map<MatKey, MatKey>();
  const as = (key: MatKey): MatKey => {
    const list = SKINS[key];
    if (!list) return key;
    if (!chosen.has(key)) chosen.set(key, list[Math.floor(dice.next() * list.length) % list.length]);
    return chosen.get(key)!;
  };
  const outer = (walls: WallDef[]) => walls.map((wd) => (wd.side === 'inner' ? wd : { ...wd, ext: as(wd.ext) }));
  // (in this order always: the face, then the roof)
  const ext = as(bp.ext), walls = outer(bp.walls), upper = bp.upper ? { ...bp.upper, walls: outer(bp.upper.walls) } : undefined;
  return { ...bp, ext, walls, ...(upper ? { upper } : {}), roof: as(bp.roof) };
}
/** Cast walls are the plain concrete, and a house of boards with no floor laid stands on earth. */
const LAID: Record<string, MatKey> = {
  hospital: 'floor_terrazzo', hospital_wing: 'floor_terrazzo', hospital_lobby: 'floor_terrazzo', police_hq: 'floor_terrazzo', police_cells: 'floor_terrazzo', clinic: 'floor_terrazzo', works_office: 'floor_terrazzo',
  police: 'floor_quarry', store: 'floor_quarry',
};
function bared(bp: Blueprint, type: string): Blueprint {
  const cast = (key: MatKey): MatKey => (key === 'concrete' ? 'wall_concrete' : key), laid = (key: MatKey): MatKey => (key === 'floor_lino' ? LAID[type] ?? key : key);
  const floor: MatKey = bp.floor === 'floor_concrete' && /^planks/.test(bp.ext) ? 'floor_earth' : laid(bp.floor);
  return { ...bp, floor, ...(bp.levels ? { levels: bp.levels.map((l) => ({ ...l, floor: laid(l.floor) })) } : {}), ext: cast(bp.ext), int: cast(bp.int), walls: bp.walls.map((wd) => ({ ...wd, ext: cast(wd.ext), int: cast(wd.int) })) };
}
/** a paper's picture stood on its end: its flowers grow across it */
function onEnd(g: THREE.BufferGeometry) {
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
}
/** how a paint's picture lies on a piece: 1 along its length (`grain`), 2 on end (`onEnd`) */
const layOf = (key: MatKey): 0 | 1 | 2 => (key === 'trim' || key === 'planks' || key.startsWith('frame_') ? 1 : /^paper_[ogb][crl]/.test(key) ? 2 : 0);
/** how high the oil paint goes up an inside wall */
const DADO = 1.45;
/** no building has a point this far from its middle, metres squared: what is past it need not be looked at */
const FARTHEST = Math.max(...Object.values(BUILDING_FOOTPRINT).map(([w, d]) => Math.hypot(w / 2 + 1, d / 2 + 1) ** 2));
/** how far under its floor a door's step reaches down to the ground at most */
const STEP_DOWN = 0.6;
/** a slow change of tone by where in the world a thing is (see `material`) */
export const macroTone = (shader: { vertexShader: string; fragmentShader: string }) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vMacroW;')
    // (where in the world a point is: of a thing drawn as one line of a list, that is through its own line of it)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvMacroW = ( modelMatrix * instanceMatrix * vec4( position, 1.0 ) ).xyz;\n#else\nvMacroW = ( modelMatrix * vec4( position, 1.0 ) ).xyz;\n#endif');
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
varying vec3 vMacroW;
float macroHash( vec3 p ) { return fract( sin( dot( p, vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 ); }
float macroNoise( vec3 p ) {
  vec3 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix(
    mix( mix( macroHash( i ), macroHash( i + vec3( 1.0, 0.0, 0.0 ) ), f.x ), mix( macroHash( i + vec3( 0.0, 1.0, 0.0 ) ), macroHash( i + vec3( 1.0, 1.0, 0.0 ) ), f.x ), f.y ),
    mix( mix( macroHash( i + vec3( 0.0, 0.0, 1.0 ) ), macroHash( i + vec3( 1.0, 0.0, 1.0 ) ), f.x ), mix( macroHash( i + vec3( 0.0, 1.0, 1.0 ) ), macroHash( i + vec3( 1.0, 1.0, 1.0 ) ), f.x ), f.y ),
    f.z );
}`,
    )
    .replace(
      '#include <map_fragment>',
      `#include <map_fragment>
{
  float macroT = macroNoise( vMacroW * 0.19 ) * 0.62 + macroNoise( vMacroW * 0.61 + 11.0 ) * 0.38;
  diffuseColor.rgb *= 0.86 + 0.28 * macroT;
}`,
    );
};

// ------------------------------------------------------------------ geometry helpers

/** Box with UVs in metres (divided by tile), computed in the given frame so tiling is continuous. */

/** A piece of boards has its grain along its length, whichever way it lies: a sill's ran across it, as its post's ran up. */
function grain(g: THREE.BufferGeometry) {
  const uv = g.getAttribute('uv'), box = g.userData.box as [number, number, number] | undefined;
  if (!box || uv.count !== 24) return;
  const [width, height, depth] = box;
  // (its faces in three's order, four corners each: the sides, the top and foot, the front and back. The picture's boards stand.)
  const across = [depth > height, width > depth, width > height];
  for (let i = 0; i < 24; i++) if (across[i >> 3]) uv.setXY(i, uv.getY(i), uv.getX(i));
}

/**
 * @param paint where the wall's pattern is at the foot of it: `[along, at, up]`, the pattern running `along` (1 or -1)
 * times z from `at`, and starting `up` high. The gable carries on the courses of the wall it stands on.
 */
/** how high a model's origin is over the floor when it lies knocked over: `tip`, nose down and over to its side */
function lies(e: { min: number[]; max: number[] } | undefined, tip: [number, number]) {
  if (!e) return 0;
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tip[0], 0, tip[1])), v = new THREE.Vector3();
  let low = Infinity;
  for (let k = 0; k < 8; k++) low = Math.min(low, v.set(((k & 1 ? 1 : -1) * (e.max[0] - e.min[0])) / 2, k & 2 ? e.max[1] - e.min[1] : 0, ((k & 4 ? 1 : -1) * (e.max[2] - e.min[2])) / 2).applyQuaternion(q).y);
  return -low;
}

function prismGeo(halfBase: number, rise: number, thick: number, tile: number, frame: THREE.Matrix4, paint: [number, number, number] = [1, 0, 0]) {
  // triangle in the z/y plane, extruded along x
  const pts: [number, number][] = [[-halfBase, 0], [halfBase, 0], [0, rise]];
  const pos: number[] = [];
  const uvs: number[] = [];
  const x0 = -thick / 2, x1 = thick / 2;
  const tri = (a: number[], b: number[], c: number[]) => {
    pos.push(...a, ...b, ...c);
    for (const p of [a, b, c]) uvs.push((paint[0] * p[2] + paint[1]) / tile, (p[1] + paint[2]) / tile);
  };
  const P = (x: number, i: number) => [x, pts[i][1], pts[i][0]];
  // (each wound so that it faces out of the shape. They were wound the other way: the face seen from outside was the
  // far one, a wall's thickness back from the wall under it, and the edge of the ceiling lay in that face and flickered.)
  tri(P(x1, 0), P(x1, 2), P(x1, 1));
  tri(P(x0, 0), P(x0, 1), P(x0, 2));
  // sloped sides
  for (const [i, j] of [[1, 2], [2, 0]]) {
    tri(P(x0, i), P(x1, i), P(x1, j));
    tri(P(x0, i), P(x1, j), P(x0, j));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  g.applyMatrix4(frame);
  return g;
}

/**
 * Right-angled wedge that closes a side wall under a single-pitch roof: it runs from
 * z = 0 (no height) to z = len (full `rise`), `thick` wide along x.
 */
function wedgeGeo(len: number, rise: number, thick: number, tile: number, frame: THREE.Matrix4) {
  const pos: number[] = [];
  const uvs: number[] = [];
  const tri = (a: number[], b: number[], c: number[]) => {
    pos.push(...a, ...b, ...c);
    for (const p of [a, b, c]) uvs.push(p[2] / tile, p[1] / tile);
  };
  const x0 = -thick / 2, x1 = thick / 2;
  // outer faces (one each side), wound so both face outwards
  tri([x1, 0, 0], [x1, rise, len], [x1, 0, len]);
  tri([x0, 0, 0], [x0, 0, len], [x0, rise, len]);
  // the sloped top, in case the roof sheet ever sits proud of it
  tri([x0, 0, 0], [x0, rise, len], [x1, rise, len]);
  tri([x0, 0, 0], [x1, rise, len], [x1, 0, 0]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  g.applyMatrix4(frame);
  return g;
}

// ------------------------------------------------------------------ containers

/**
 * A shipping container that can be gone into: 2.4 m by 2.2 by 6, a leaf's width left open at each end and the other
 * leaf of the end shut for good. Its shell is drawn with the props; what stops a body is made here, and the two
 * leaves, which open and shut as doors do, are hung here: one piece of the same model (`leaf`, its hinge on x = 0:
 * scripts/yard-two.mjs). `@0` is the red one and `@1` the blue.
 */
export const CONTAINER = { id: 'container_shell', orange: 'container_shell@0', blue: 'container_shell@1', hx: 1.2, hz: 3, h: 2.2, leaf: 1.2 };

/** where a container stands, as it lies to the ground (the same as the props' pass draws it) */
export function containerMatrix(it: Instance) {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.rot);
  if (it.lean) q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(it.lean[0], 0, it.lean[1])));
  return new THREE.Matrix4().compose(new THREE.Vector3(it.x, it.lean ? it.lean[2] : it.y, it.z), q, new THREE.Vector3(1, 1, 1));
}

/** The picture it is painted from has it twice, red on the left and blue on the right: this moves a shape from the one to the other. */
export function paintBlue(g: THREE.BufferGeometry) {
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) + 0.5);
  uv.needsUpdate = true;
}
/** its shell's pieces and not its leaf's (for what draws the shell) */
export const containerShell = (name: string) => !/_leaf/.test(name);

// ------------------------------------------------------------------ doors

/** how far off a door's handle is still drawn, metres: it is a finger's length of steel */
const HANDLE_SEEN = 45;

/**
 * Every door leaf, and every door handle, drawn in one go (2026-10-12). Each leaf was a thing of its own to draw, a
 * box of twelve triangles, and its handle another: in Kamenka three hundred of the picture's nine hundred draws were
 * door leaves, and they were drawn again in each of the sun's shadow maps. The same boxes in the same places with the
 * same paint; a leaf is moved by writing where it is into its line of the one list.
 * (One list for every size from 2026-10-19: a box a metre each way, stretched to each leaf by its line, its picture
 * laid as before by `leafLook`, src/world/door-look.ts. A list for each size was some forty lists drawn in every pass, wherever their doors
 * were: 280 of the 1060 draws of a frame over the map in a helicopter.)
 */
export class DoorBatch {
  private leaves: THREE.InstancedMesh;
  private nLeaves = 0;
  private handles: THREE.InstancedMesh;
  private nHandles = 0;

  constructor(scene: THREE.Scene, doors: Door[], mat: THREE.Material, handleMat: THREE.Material) {
    const plain = doors.filter((d) => d.size);
    const mesh = new THREE.InstancedMesh(boxGeo(0, 1, 0, 1, -0.025, 0.025, 1.2, new THREE.Matrix4()), mat, Math.max(1, plain.length));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.renderOrder = WALLS_FIRST;
    // (they stand all over the map: there is no one place to ask whether it is in sight)
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.name = 'doors';
    scene.add(mesh);
    this.leaves = mesh;
    const looks = new Float32Array(Math.max(1, plain.length) * 4);
    plain.forEach((d, k) => leafLine(d.look, d.seed, looks, k * 4));
    mesh.geometry.setAttribute('aLeaf', new THREE.InstancedBufferAttribute(looks, 4));
    this.handles = new THREE.InstancedMesh(handles(), handleMat, Math.max(1, plain.length));
    this.handles.frustumCulled = false;
    this.handles.matrixAutoUpdate = false;
    this.handles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.handles.name = 'door handles';
    scene.add(this.handles);
    this.slot = new Int32Array(plain.length).fill(-1);
    if (plain.length) this.handles.setColorAt(0, handleMetal(0));
    this.handles.count = 0;
    for (const d of plain) d.hang(this, this.leaves, this.nLeaves++, this.nHandles++);
  }

  /** Which of the handles drawn is each door's (-1: none), and whose each drawn is. Only those shown are sent: all of the map's were, the far ones shrunk to nothing, 576,000 triangles in every frame (2026-12-28). */
  private slot: Int32Array;
  private whose: number[] = [];

  private static none = new THREE.Matrix4().makeScale(0, 0, 0);
  private static m = new THREE.Matrix4();

  /** a leaf is where its door's hinge now has it, stretched to its size; its handle on it, if the handle is near enough to be drawn */
  place(d: Door, leaf: THREE.InstancedMesh, at: number, handle: number) {
    d.pivot.updateMatrix();
    leaf.setMatrixAt(at, d.away ? DoorBatch.none : DoorBatch.m.makeScale(d.size![0] - 0.02, d.size![1] - 0.02, 1).premultiply(d.pivot.matrix));
    leaf.instanceMatrix.needsUpdate = true;
    const on = d.handleShown && !d.away, H = this.handles, C = H.instanceColor!;
    let k = this.slot[handle];
    if (!on && k < 0) return;
    if (!on) {
      // (the last one drawn takes its place)
      const last = this.whose.pop()!;
      if (last !== handle) {
        H.instanceMatrix.copyAt(k, H.instanceMatrix, this.whose.length);
        C.copyAt(k, C, this.whose.length);
        this.whose[k] = last;
        this.slot[last] = k;
      }
      this.slot[handle] = -1;
    } else {
      if (k < 0) {
        k = this.slot[handle] = this.whose.push(handle) - 1;
        H.setColorAt(k, handleMetal(d.seed));
      }
      H.setMatrixAt(k, DoorBatch.m.makeTranslation(d.size![0] - HANDLE_IN, 1.0, 0).premultiply(d.pivot.matrix));
    }
    H.count = this.whose.length;
    H.instanceMatrix.needsUpdate = C.needsUpdate = true;
  }
}

export class Door {
  pivot = new THREE.Group();
  /** how wide and high its leaf is, if it is a door of the game's own making (a leaf out of a model is whatever it is) */
  size: [number, number] | null = null;
  /** which leaf it is, and a number of its own from 0 to 1 for its paint (src/world/door-look.ts) */
  look = 0;
  seed = 0;
  /** whether its handles are near enough to be drawn (see HANDLE_SEEN) */
  handleShown = true;
  /** outside the ground a game is played on (Buildings.only): not drawn */
  away = false;
  private drawn: { batch: DoorBatch; leaf: THREE.InstancedMesh; at: number; handle: number } | null = null;

  /** which line of which list its leaf and its handle are drawn from (see DoorBatch) */
  hang(batch: DoorBatch, leaf: THREE.InstancedMesh, at: number, handle: number) {
    this.drawn = { batch, leaf, at, handle };
    this.place();
  }

  private place() {
    if (this.drawn) this.drawn.batch.place(this, this.drawn.leaf, this.drawn.at, this.drawn.handle);
  }

  /** outside the ground a game is played on, or not (Buildings.only) */
  setAway(on: boolean) {
    if (on === this.away) return;
    this.away = on;
    if (!this.drawn) this.pivot.visible = !on;
    this.place();
  }

  showHandle(on: boolean) {
    if (on === this.handleShown) return;
    this.handleShown = on;
    this.place();
  }

  body: RAPIER.RigidBody;
  open = false;
  angle = 0;
  private baseQuat = new THREE.Quaternion();
  private collider: RAPIER.Collider;
  private half: { x: number; y: number; z: number };
  /**
   * Whether it stops a body. Only a door that is shut and still does. One that is swinging
   * went through whoever was walking at it (the body is moved by hand and a moving door is
   * no obstacle to that until the two already overlap) and then held them fast for a second
   * or two; one standing open is a leaf sticking into the room to catch on. Shots, thrown
   * things and the eye are stopped by it at any angle.
   */
  private solid = true;

  /** a leaf that is hung outside what it shuts (a container's): it opens outward, whoever opens it and from where */
  private oneWay = false;

  constructor(world: THREE.Matrix4, width: number, height: number, _mat: THREE.Material, _handleMat: THREE.Material, public id: string, leaf?: { mesh: THREE.Object3D; surface: Surface }) {
    // pivot sits on the hinge edge; panel extends along +x
    world.decompose(this.pivot.position, this.baseQuat, new THREE.Vector3());
    this.pivot.quaternion.copy(this.baseQuat);
    if (leaf) {
      this.oneWay = true;
      this.swing = 1;
      this.pivot.add(leaf.mesh);
    } else {
      // (Its leaf and its handles are not things of their own: they are drawn with every other door's, see
      // DoorBatch. To the millimetre: a width worked out from a wall's two ends comes to 0.96 one time and
      // 0.9599999 the next, and those were two sizes of door.)
      this.size = [Math.round(width * 1000) / 1000, Math.round(height * 1000) / 1000];
    }
    // (Still but while it swings: its place in the world is made again only then (see `apply`). Five hundred hinges,
    // and what hangs on them, were each made again every frame, standing still: a third of all that was.)
    this.pivot.matrixAutoUpdate = false;
    this.pivot.updateMatrix();
    // (A door of the game's own making is drawn from DoorBatch, and its hinge holds nothing: it is not put in the
    // world (see `build`), where every frame's two walks over all there is went through four hundred of them. Its
    // place in the world is kept here; a bullet hole hung on it puts it in the world, see Effects.decal.)
    this.pivot.updateMatrixWorld();
    if (leaf) leaf.mesh.traverse((o) => {
      o.matrixAutoUpdate = false;
      o.updateMatrix();
    });
    const R = physics.R;
    this.body = physics.world.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased()
        .setTranslation(this.pivot.position.x, this.pivot.position.y, this.pivot.position.z)
        .setRotation(this.baseQuat),
    );
    this.half = { x: width / 2 - 0.02, y: height / 2, z: 0.03 };
    this.collider = physics.world.createCollider(
      R.ColliderDesc.cuboid(this.half.x, this.half.y, this.half.z).setTranslation(width / 2, height / 2, 0).setCollisionGroups(WORLD_GROUPS).setSolverGroups(WORLD_GROUPS),
      this.body,
    );
    // (a door of boards lets a round through: 2026-10-12, "wooden doors should be wall bangable". A leaf of steel does not.)
    physics.tag(this.collider, { surface: leaf?.surface ?? 'wood', owner: this, thin: !leaf, wall: !leaf });
  }

  /** shut, still, and nobody standing where the leaf is: then it is a wall. Otherwise bodies pass. */
  private settle() {
    const shut = !this.open && this.angle === 0 && this.vel === 0;
    let solid = shut;
    if (shut && !this.solid) {
      // it closed on somebody: they walk out of it before it holds anyone
      const R = physics.R;
      const at = this.collider.translation();
      const pad = new R.Cuboid(this.half.x + 0.02, this.half.y, this.half.z + 0.02);
      if (physics.world.intersectionWithShape(at, this.collider.rotation(), pad, undefined, BODY_QUERY) !== null) solid = false;
    }
    if (solid === this.solid) return;
    this.solid = solid;
    const g = solid ? WORLD_GROUPS : AJAR_GROUPS;
    this.collider.setCollisionGroups(g);
    this.collider.setSolverGroups(g);
  }

  /** +1 swings toward the door's local +z side, -1 toward -z */
  private swing = -1;
  private vel = 0;
  onMove: (opening: boolean) => void = () => {};

  /** DayZ-style: the door always swings away from whoever opens it. */
  toggle(from?: THREE.Vector3) {
    if (!this.open && from && !this.oneWay) {
      const inv = new THREE.Matrix4().compose(this.pivot.position, this.baseQuat, new THREE.Vector3(1, 1, 1)).invert();
      const local = from.clone().applyMatrix4(inv);
      this.swing = local.z > 0 ? -1 : 1;
    }
    this.open = !this.open;
    this.onMove(this.open);
  }

  /** another player moved the door: animate to that state */
  set(open: boolean, swing: number) {
    if (open && !this.open && !this.oneWay) this.swing = swing;
    this.open = open;
  }

  get swingDir() {
    return this.swing;
  }

  /** set state without animation (world load / restore) */
  setOpen(open: boolean, swing = -1) {
    this.open = open;
    if (!this.oneWay) this.swing = swing;
    this.angle = open ? this.target() : 0;
    this.vel = 0;
    this.apply(true);
    this.settle();
  }

  private target() {
    // rotation about +y by a positive angle moves the panel's free edge toward -z
    return this.open ? -this.swing * Math.PI * 0.55 : 0;
  }

  private apply(teleport = false) {
    const q = this.baseQuat.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.angle));
    this.pivot.quaternion.copy(q);
    this.pivot.updateMatrix();
    this.pivot.updateMatrixWorld();
    this.place();
    if (teleport) this.body.setRotation(q, true);
    else this.body.setNextKinematicRotation(q);
  }

  update(dt: number) {
    const target = this.target();
    const err = target - this.angle;
    if (Math.abs(err) < 1e-3 && Math.abs(this.vel) < 1e-3) {
      // at rest (a hair short of home counts as home)
      if (this.angle !== target || this.vel !== 0) {
        this.angle = target;
        this.vel = 0;
        this.apply();
      }
      if (!this.open && !this.solid) this.settle();
      return;
    }
    // damped spring: quick start, soft settle (no instant snap)
    this.vel += (err * 38 - this.vel * 10.5) * dt;
    this.vel = THREE.MathUtils.clamp(this.vel, -3.2, 3.2);
    this.angle += this.vel * dt;
    if (Math.abs(target - this.angle) < 0.002 && Math.abs(this.vel) < 0.05) {
      this.angle = target;
      this.vel = 0;
    }
    this.apply();
    this.settle();
  }
}

// ------------------------------------------------------------------ system

/** the stuffs seen from over the village, where the menu looks from: asked for at once (one left out of here is only asked for later, as it is drawn) */
const FROM_THE_AIR = new Set(['old_linoleum_flooring_01', 'painted_plaster_wall', 'red_brick_03', 'wood_floor_worn', 'grey_plaster_02', 'clay_roof_tiles_02', 'white_bricks', 'weathered_plank_siding', 'corrugated_iron', 'grey_roof_tiles_02', 'rough_plaster_brick_02', 'bitumen', 'concrete_panels']);

export class Buildings {
  lootPoints: LootPoint[] = [];
  /** the ladders up buildings to their roofs, for whoever climbs them (src/game/building/ladders.ts) */
  ladders: Rungs[] = [];
  /** the places on the boards of racks (see RACKS), kept by until every other place has been made: they go last */
  private racked: LootPoint[] = [];
  doors: Door[] = [];
  /** interior volumes (world space OBB as center, half extents, rotation) for indoor lighting */
  interiors: { x: number; z: number; hw: number; hd: number; rot: number; y0: number; y1: number }[] = [];
  /** each house and the windows its rooms are lit by (src/world/room-light.ts) */
  lit: LitHouse[] = [];
  /** every piece laid, by paint, and whose it is: its building's number in world.buildings, or -1 (see `owner`) */
  private parts = new HouseParts();
  private geoms = new Map<MatKey, { g: THREE.BufferGeometry; owner: number }[]>();
  /** the building whose pieces are being laid, or -1: what lies between buildings goes by the square it is in */
  private owner = -1;
  /** the browser draws a list of ranges in one go (WEBGL_multi_draw): each building is then hidden by itself (see build) */
  multiDraw = false;
  /** how far off buildings are drawn, metres: the player's own setting (Graphics.draw) */
  drawDistance = 800;
  /** what is drawn or not by its distance: a building's part in a batch, or a thing of its own; where it stands and how far it reaches */
  private far: { show: (on: boolean) => void; shown: boolean; x: number; z: number; r: number; cover?: false; /** drawn no further than this, whatever the setting */ within?: number }[] = [];
  private drawnFrom: { x: number; z: number } | null = null;

  constructor(private world: World, private atmo: Atmosphere) {}

  /** Generates layouts; pushes furniture / yard props into world.props so they get instanced. */
  plan() {
    if (this.multiDraw && physics.world && !this.pieces) this.lay = new WallLay(SQUARE);
    hungThings.length = 0;
    // The new places of the map three times over (the towns and Kalat, 2026-10-16) come after everything older, so
    // that no place for a thing, fire pit or drum before them is renumbered: what the towns' plots make (places,
    // racks' places, furniture) is taken out as it is made, and the things the west set down in the towns and Kalat
    // are taken out now; all of it goes back at the very end. (Their plots are the last of the world's buildings.)
    const firstTown = this.world.buildings.findIndex((b) => TOWN_PLOT.test(b.id)), firstLater = this.world.buildings.findIndex((b) => LATER_PLOT.test(b.id)), firstNewest = this.world.buildings.findIndex((b) => NEWEST_PLOT.test(b.id));
    const site = this.world.kalat, inPlace = (q: Instance) => !!q.later || (!!site && Math.hypot(q.x - site.x, q.z - site.z) < KALAT_REACH) || (this.world.towns ?? []).some(({ town: t }) => {
      const c = Math.cos(t.rot), s = Math.sin(t.rot), dx = q.x - t.x, dz = q.z - t.z;
      return Math.abs(dx * c - dz * s) < t.pad[0] + 10 && Math.abs(dx * s + dz * c) < t.pad[1] + 10;
    });
    const placed = this.world.props.filter(inPlace);
    if (placed.length) this.world.props = this.world.props.filter((q) => !inPlace(q));
    let cut = -1, rackCut = -1, propCut = -1, laterCut = -1, laterRack = -1, laterProp = -1, laterDoor = -1, newest: number[] | null = null;
    // (Kamenka's houses make as many places, doors and drums as the old town's did where those stood in the list, what is
    // over going to the very end: src/world/kamenka/numbers.ts)
    const kam = kamBlock(this.world.buildings), lists = { places: this.lootPoints, racked: this.racked, doors: this.doorSpecs, added: this.addedDoors, props: this.world.props };
    let kamWas = lengths(lists), kamOver: Over = { doors: [], added: [], props: [] };
    for (const i of this.world.buildings.keys()) {
      if (kam?.rest.includes(i)) continue;
      if (i === kam?.first) kamWas = lengths(lists);
      if (i === firstTown) [cut, rackCut, propCut] = [this.lootPoints.length, this.racked.length, this.world.props.length];
      if (i === firstLater) [laterCut, laterRack, laterProp, laterDoor] = [this.lootPoints.length, this.racked.length, this.world.props.length, this.doorSpecs.length];
      if (i === firstNewest) newest = [this.lootPoints.length, this.racked.length, this.world.props.length, this.doorSpecs.length];
      for (const k of i === kam?.last ? [i, ...kam.rest] : [i]) {
        const plot = this.world.buildings[k];
        // (for scripts/overlap-audit.ts: every piece of the first building of each kind, as it is laid)
        if (this.pieces && !this.piecesOf.has(plot.type)) {
          this.piecesOf.add(plot.type);
          this.noting = { type: plot.type, x: plot.x, y: plot.floorY, z: plot.z, rot: plot.rot };
        }
        this.owner = k;
        this.planBuilding(plot);
        this.owner = -1;
        this.house = this.face = null;
        this.noting = null;
      }
      if (i === kam?.last) kamOver = settle(lists, kamWas);
    }
    // (the newest towns' taken out before those: see NEWEST_TOWNS)
    const newestLoot = newest ? [...this.lootPoints.splice(newest[0]), ...this.racked.splice(newest[1])] : [], newestProps = newest ? this.world.props.splice(newest[2]) : [], newestDoors = newest ? this.doorSpecs.splice(newest[3]) : [];
    // (the later towns' places, furniture and doors taken out first: the last made, they go after every other, the
    // places after Kalat's and the caves' too. Their things the west laid are marked `later`.)
    this.laterLoot = laterCut < 0 ? [] : [...this.lootPoints.splice(laterCut), ...this.racked.splice(laterRack)];
    const laterProps = laterProp < 0 ? [] : this.world.props.splice(laterProp), laterDoors = laterDoor < 0 ? [] : this.doorSpecs.splice(laterDoor);
    laterProps.push(...placed.filter((q) => q.later));
    placed.splice(0, placed.length, ...placed.filter((q) => !q.later));
    const townLoot = cut < 0 ? [] : [...this.lootPoints.splice(cut), ...this.racked.splice(rackCut)], townProps = cut < 0 ? [] : this.world.props.splice(propCut);
    this.planVillageProps();
    this.planSiteProps();
    // (the new towns' containers, laid among the props with the rest of a town's things: stood after the sites', so
    // no door before them is renumbered. One whose foot is well over the ground is stacked on another, and stands level where it is put.)
    for (const it of [...this.world.props, ...townProps, ...placed, ...laterProps]) {
      if (!it.kind.startsWith(CONTAINER.id) || it.lean) continue;
      if (it.y > heightAt(this.world.heights, it.x, it.z) + 1) {
        it.lean = [0, 0, it.y];
        this.containers.push(it);
      } else this.standContainer(it);
    }
    // what is kept under the gas is marked so: there are things that lie nowhere else (see the economy)
    const gas = gasZone(this.world.pois, (x, z) => heightAt(this.world.heights, x, z));
    /** (said of the places every building has made, here; and of the racks' places, which come last of all, below) */
    const mark = (points: LootPoint[]) => {
      for (const p of points) if (gasDepth(gas, p.x, p.y, p.z) > GAS.breathe) p.usage = [...p.usage, 'Gas'];
      // and what is kept in Kamenka, the town in the east, is marked so too: it is stocked on its own (see `east` in the economy)
      for (const p of points) if (Math.hypot(p.x - TOWN.x, p.z - TOWN.z) < TOWN.stocked) p.usage = [...p.usage, 'East'];
      // And every place for a thing is told which step of the map it is on (src/sim/tiers.ts): the economy keeps each
      // sort of thing on the steps it belongs to. The village is the third step, as Kamenka is (the owner, 2026-10-17:
      // "the village should become a T3 loot area as well it is currently T2"); the second the checkpoints and the
      // army's and the trader's places; whatever is none of those, nor in Kamenka, nor under the gas, is the outskirts.
      const village = { x: this.world.pois[0].x, z: this.world.pois[0].z, r: 125 };
      const second = [
        ...this.world.pois.filter((q) => /checkpoint/i.test(q.name)).map((q) => ({ x: q.x, z: q.z, r: 70 })),
        ...this.world.sites.filter((st) => st.kind === 'depot' || st.kind === 'market' || st.kind === 'tents').map((st) => ({ x: st.x, z: st.z, r: 60 })),
      ];
      // (and the new places of the west, by their own: towns mid, the hamlet as a village, ruins and caves high: westTier)
      // (and the valley, east of the green west, a step up on the west: its outskirts the second step and its checkpoints
      // and camps the third, the first step being the desert's (src/sim/desert.ts). The owner, 2026-10-18: "balance it so
      // the loot progression from west to east is unnavoidable and unmistakable. if you make it far east, you will find
      // good loot", and "we will be adding plenty of tier 1 to the desert now so you can do as you need for t2 and above")
      const valley = (x: number) => x > VALLEY_FROM;
      // (Kamenka's army and police places the fourth step, and stocked apart (src/sim/apart.ts): the owner, 2026-10-18,
      // "kamenka tier 4". The fourth step is the gas's guns and little else: the rest of a town of seven hundred places
      // stays on the third, its food and its hospital's shelves)
      const KAMENKA_FOURTH = (p: { usage: Usage[] }) => p.usage.some((u) => u === 'Military' || u === 'Police');
      // (a watchtower's its own, by how far east it stands: src/sim/watchtowers.ts)
      for (const p of points) p.tier = watchtowerTier(p.building) ?? (p.usage.includes('Gas') ? 4 : p.usage.includes('East') ? (KAMENKA_FOURTH(p) ? 4 : 3) : westTier(p.x, p.z) ?? (Math.hypot(p.x - village.x, p.z - village.z) < village.r ? 3 : second.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < q.r) ? (valley(p.x) ? 3 : 2) : valley(p.x) ? 2 : 1));
    };
    mark(this.lootPoints);
    // The bunker: what stands in its rooms, and its places for things. After every other, so
    // that none of those is renumbered. Its places are of no kind of building: only what is
    // said to be kept in the bunker lies there.
    const at = bunkerPlace(this.world);
    if (at) {
      // (Level 2 and Level 3 are places apart, stocked over and above the first and sorted as such a place is, so each is of every kind the bunker keeps:
      // src/sim/apart.ts. Level 1's own mark is for what lies nowhere deeper: the blue pass, which is the way to the rest)
      const EVERY: Usage[] = ['Bunker', 'Lab', 'Military', 'Police', 'Medic', 'Hospital', 'Industrial', 'Hunting', 'Town', 'Village', 'Shop', 'Farm'];
      const MARKS: Record<number, Usage[]> = { 1: ['Bunker', 'First'], 2: EVERY, 3: [...EVERY, 'Vault'], 4: ['Bunker'] };
      // (the fourth pass is Level 1's wings: after everything else, so that nothing already here is renumbered)
      for (let level = 1; level <= LEVELS.last + 1; level++) {
      const wing = level > LEVELS.last, plan = wing ? bunkerWings() : bunkerPlan(level), Y = levelY(wing ? 1 : level);
      const point = (r: number, f: number, y: number, floor: boolean, surf?: LootPoint['surf']) => {
        const [x, wy, z] = bunkerAt(at, r, f, y);
        // (on the floor a thing lies a finger over it, as everywhere; on a table or a shelf it lies ON it: that
        // finger, and a mess table whose top was taken to be a metre up, had things hanging in the air over them)
        (level === 1 ? this.lootPoints : this.deepLoot).push({ x, y: wy + (floor ? 0.02 : 0.003), z, usage: MARKS[level], building: level === 1 ? 'bunker' : wing ? 'bunker_wing' : `bunker${level}`, floor, tier: 5, ...(surf ? { surf } : {}) });
      };
      for (const st of plan.stood) {
        const [x, y, z] = bunkerAt(at, st.r, st.f, Y + (st.y ?? 0));
        // (a container down here stands where it is told, not on the ground over it)
        this.world.props.push({ kind: st.id, x, y, z, rot: st.rot + at.rot, scale: st.scale ?? 1, far: 46, floor: wing ? 1 : level, ...(st.id.startsWith(CONTAINER.id) ? { lean: [0, 0, y] as [number, number, number] } : {}) });
        const e = assets.manifest.models[st.id];
        if (!st.on || !e || CRATE_KINDS.has(st.id)) continue;
        // where things are kept on it: on its top, or on each of its boards; two side by side where it is long enough
        const k = st.scale ?? 1;
        const [ix, iz] = SURFACE_INSET[st.id] ?? [0.05, 0.05];
        const hx = ((e.max[0] - e.min[0]) / 2) * k - ix, hz = ((e.max[2] - e.min[2]) / 2) * k - iz;
        const levels = SHELF_LEVELS[st.id];
        const c = Math.cos(st.rot), sn = Math.sin(st.rot);
        for (const h of st.on) {
          const ly = TOP_SURFACE.has(st.id) ? e.max[1] * k : levels ? levels.reduce((best, l) => (Math.abs(l - h) < Math.abs(best - h) ? l : best)) * k : h;
          const along = hx >= hz, n = (along ? hx : hz) > 0.62 ? 2 : 1, L = along ? hx : hz;
          for (let i = 0; i < n; i++) {
            const centre = -L + ((2 * i + 1) * L) / n;
            const ox = along ? centre : 0, oz = along ? 0 : centre;
            const r = st.r + ox * c + oz * sn, f = st.f - ox * sn + oz * c;
            const [sx, , sz] = bunkerAt(at, r, f);
            point(r, f, Y + (st.y ?? 0) + ly, false, { x: sx, z: sz, rot: st.rot + at.rot, hx: along ? L / n : hx, hz: along ? hz : L / n, clear: SHELF_CLEARANCE[st.id] ?? 10 });
          }
        }
      }
      for (const sp of plan.spots) point(sp.r, sp.f, sp.y, sp.floor);
      }
    }
    // (what stands in the Old Mine's drifts: src/sim/mine.ts)
    if (this.world.towns) for (const p of mineProps()) this.world.props.push({ ...p, scale: 1, far: 46 });
    // (and what lies in them, after everything else's places)
    if (this.world.towns) for (const q of minePlaces()) this.deepLoot.push({ x: q.x, y: q.y + 0.02, z: q.z, usage: ['Industrial', 'Military'], building: 'mine', floor: true, tier: 3 });
    // (and in the adit of the mine on the canyon: src/sim/rudnik-works.ts. Of that mine's share, and told as a house of it that is none)
    if (this.world.towns) for (const [x, y, z] of aditPlaces()) newestLoot.push({ x, y: y + 0.02, z, usage: ['Industrial', 'Military'], building: 'rudnik_99', floor: true, tier: 3 });
    // (and the empty valley's mine, and what lies out of doors at its places: src/sim/valley.ts)
    if (this.world.towns) for (const p of shtolnyaThings()) newestProps.push({ scale: 1, ...p, ...(p.z > 440 ? { far: 46 } : {}) });
    if (this.world.towns) for (const q of valleyPlaces()) newestLoot.push({ x: q.x, y: (q.y ?? heightAt(this.world.heights, q.x, q.z)) + 0.02, z: q.z, usage: q.usage, building: q.at, floor: true, tier: q.tier });
    // (and out of doors in the army's camp: src/sim/camps.ts)
    if (this.world.towns) for (const q of campPlaces()) newestLoot.push({ x: q.x, y: heightAt(this.world.heights, q.x, q.z) + 0.02, z: q.z, usage: q.usage, building: q.at, floor: true, tier: q.tier });
    // And the places on the boards of the racks (RACKS): after every other place on the map, the bunker's too, so
    // that not one of those is renumbered. Each is of the kind its building is, and on the step of the map that
    // building stands on, as that building's other places are.
    mark(this.racked);
    this.lootPoints.push(...this.racked);
    // (and the field posts' places, the last of the map's own: every place stocked apart comes after them)
    this.postPlaces();
    // The leaves of the containers, one at each end: after every other door, so that none of those is renumbered.
    // (Those of the newest towns' containers go with those towns' doors: here they had moved every later town's on.)
    const newestGround = (this.world.towns ?? []).filter((p) => NEWEST_TOWNS.some((t) => t.name === p.town.name)).map((p) => p.town);
    const inNewest = (q: Instance) => newestGround.some((t) => {
      const c = Math.cos(t.rot), s = Math.sin(t.rot), dx = q.x - t.x, dz = q.z - t.z;
      return Math.abs(dx * c - dz * s) < t.pad[0] + 10 && Math.abs(dx * s + dz * c) < t.pad[1] + 10;
    });
    const lot = new RNG(4471);
    this.containers.forEach((it, n) => {
      const m = containerMatrix(it);
      const { hx, hz, h, leaf } = CONTAINER;
      const ends = [new THREE.Matrix4().makeTranslation(-hx, 0, hz - 0.015), new THREE.Matrix4().makeTranslation(hx, 0, -hz + 0.015).multiply(new THREE.Matrix4().makeRotationY(Math.PI))];
      ends.forEach((e, k) => (inNewest(it) ? newestDoors : this.doorSpecs).push({ m: m.clone().multiply(e), w: leaf, h, id: `container${n}_${k}`, open: lot.chance(0.5), swing: 1, leaf: it.kind === CONTAINER.blue ? 1 : 0 }));
    });
    // and what stands in the grounds of the two big buildings: after every other thing, so that none is renumbered
    this.planGrounds();
    // (and the fences of the village's back yards: shapes only, after everything)
    this.planYards();
    // (and the new towns' walls of slabs: shapes and what stops a body, after everything)
    this.planSlabs();
    // And what lies about the jeep that went off the bridge (see `wreckUnder` in src/sim/bridge.ts): places for
    // things on the ground of the cleft, after every other place on the map, so that none of those is renumbered.
    // What an army's jeep carried, on the step of the map the town beside it is on.
    for (const b of this.world.bridges) for (const [x, z] of wreckUnder(b).spots) this.lootPoints.push({ x, y: heightAt(this.world.heights, x, z) + 0.02, z, usage: ['Military', 'Hunting'], building: 'wreck', floor: true, tier: 3 });
    // And about the helicopter that came down behind the fort (`World.wreck`: see MOUNTAIN.crest in the generator):
    // five places on the ground round it, each so far along it and so far to one side. What it was bringing the
    // garrison: an army's, of the fourth step, in the open under two of the fort's towers.
    const heli = this.world.wreck;
    if (heli) {
      for (const [along, across] of [[4.9, 2.7], [1.4, -3.2], [-2.6, 2.9], [-5.6, -1.9], [7.3, -1.1]]) {
        const x = heli.x + Math.sin(heli.rot) * along + Math.cos(heli.rot) * across, z = heli.z + Math.cos(heli.rot) * along - Math.sin(heli.rot) * across;
        this.lootPoints.push({ x, y: heightAt(this.world.heights, x, z) + 0.02, z, usage: ['Military', 'Hunting'], building: 'wreck', floor: true, tier: 4 });
      }
    }
    // And the fort on the mountain (src/sim/castle.ts): its places for things, on the steps of the map it says, and
    // what stands in it off the shelf. The last lot of all: nothing else on the map is renumbered for it.
    const fort = this.world.castle;
    if (fort) {
      // (the ground as it is seen: over the hatch's stairwell that is the height it had before it was let down)
      const ground = (x: number, z: number) => heightAt(this.world.surface, x, z);
      // (the fort on the fifth step, stocked thinner than the bunker and without the bunker's own: see OWN in src/sim/apart.ts)
      for (const q of castleLoot(fort, ground)) this.lootPoints.push(q.building === 'castle' ? { ...q, tier: 5 } : q);
      // (Two crates of its store stand one on the other. What is searched is told by where it stands over the ground
      // and not by how high: the upper of two such is set a hand's breadth askew, and is a box of its own.)
      const stood = new Set<string>();
      for (const q of castleProps(fort, ground)) {
        const searched = CRATE_KINDS.has(q.kind.split(/[#@]/)[0]) || SEARCHED_KINDS.has(q.kind.split(/[#@]/)[0]);
        while (searched && stood.has(`${Math.round(q.x * 10)}_${Math.round(q.z * 10)}`)) q.x += 0.11;
        stood.add(`${Math.round(q.x * 10)}_${Math.round(q.z * 10)}`);
        this.world.props.push(q);
      }
    }
    // And the basements under some of the houses and the storm cellars by some barns (src/sim/basements.ts): after
    // the fort, the last of all, so that not one place on the map is renumbered for them.
    this.planBasements(mark);
    // And the new towns' places (their buildings' and their racks'), after the basements': places apart, each its
    // town's (see APART in the economy). (Kalat's come after these: main.ts and server/world.ts add them.)
    mark(townLoot);
    this.lootPoints.push(...townLoot);
    mark(this.laterLoot);
    this.laterLoot.push(...this.laterCellars);
    // (and the bunker's levels under the first, after all of those: nothing on the live map is renumbered)
    this.laterLoot.push(...this.deepLoot);
    mark(newestLoot);
    this.laterLoot.push(...newestLoot, ...this.newestCellars);
    // (and the new places' things, the towns' buildings' furniture first. A crate stacked on another is set a hand's
    // breadth askew, as the fort's are: what is searched is told by where it stands)
    const searched = (q: Instance) => CRATE_KINDS.has(q.kind.split(/[#@]/)[0]) || SEARCHED_KINDS.has(q.kind.split(/[#@]/)[0]);
    const taken = new Set(this.world.props.filter(searched).map((q) => `${Math.round(q.x * 10)}_${Math.round(q.z * 10)}`));
    for (const q of [...townProps, ...placed]) {
      while (searched(q) && taken.has(`${Math.round(q.x * 10)}_${Math.round(q.z * 10)}`)) q.x += 0.11;
      if (searched(q)) taken.add(`${Math.round(q.x * 10)}_${Math.round(q.z * 10)}`);
      this.world.props.push(q);
    }
    // And what stands in the army's field posts by the western roads (src/sim/posts.ts): the rack and the case in each,
    // after every other thing, so that none is renumbered. (Their places come after the racks': see `postPlaces`.)
    for (const p of this.world.posts ?? []) {
      const foot = postFoot(p.y), yaw = postYaw(p);
      for (const q of [POST_ROOM.rack, POST_ROOM.case, POST_ROOM.gunRack]) {
        const [x, y, z] = postAt(p, foot, q.x, PILLBOX.floor, q.z);
        this.world.props.push({ kind: q.id, x, y, z, rot: yaw + q.rot, scale: 1, far: 46 });
      }
    }
    // (and the later towns' furniture and things, last of all)
    for (const q of [...laterProps, ...newestProps, ...kamOver.props]) {
      while (searched(q) && taken.has(`${Math.round(q.x * 10)}_${Math.round(q.z * 10)}`)) q.x += 0.11;
      if (searched(q)) taken.add(`${Math.round(q.x * 10)}_${Math.round(q.z * 10)}`);
      this.world.props.push(q);
    }
    // Nothing stands in a building's way out: what the yards, sites, village and towns set about the buildings is
    // slid clear of each door when all of it is laid (src/world/ways-out.ts). No dice: nothing else moves.
    const all = [...this.lootPoints, ...this.laterLoot];
    this.waysCleared = clearWaysOut(this.world, (plot) => blueprint(plot.type, new RNG(plot.seed)), assets.manifest.models, all);
    // (and from over the steps down to a basement, and their kerb: src/world/ways-out.ts)
    this.wellsCleared = clearWells(this.world, assets.manifest.models, all);
    // (and which places are inside the furniture they lie on: the same here and on the server, by the same props)
    markInside(all, this.world.props);
    // (and the later towns' doors after every other door)
    this.doorSpecs.push(...laterDoors);
    for (const d of this.addedDoors) this.doorSpecs.push({ ...d, id: d.id + this.doorSpecs.length });
    for (const d of newestDoors) this.doorSpecs.push(d.id.startsWith('container') ? d : { ...d, id: d.id.replace(/\d+$/, String(this.doorSpecs.length)) });
    // (and what Kamenka has over what stood there before)
    for (const d of [...kamOver.doors, ...kamOver.added]) this.doorSpecs.push({ ...d, id: d.id + this.doorSpecs.length });
  }
  /** the later towns' places for things (LATER_TOWNS), for whoever plans the map to add after every other (main.ts, server/world.ts) */
  laterLoot: LootPoint[] = [];
  deepLoot: LootPoint[] = [];
  /** how many things clearWaysOut slid out of a door's way, the last time the map was planned */
  waysCleared = 0;
  /** and how many clearWells slid off the way down to a basement */
  wellsCleared = 0;

  /**
   * The basements: what they are made of (src/world/basement-build.ts), what stands in them, and their places for
   * things, each of the kind its room is (a root cellar's is a village's, a vault's the army's), stocked apart from
   * the rest of the map (`cellar` in src/sim/economy.ts: as part of it, they stood empty), on the step of the
   * map its house is on, or one or two steps better down a hideaway, a vault or a second level. Kept on the world:
   * the ground is told where it is open, and the server who may be down there.
   */
  private planBasements(mark: (points: LootPoint[]) => void) {
    const list = planBasements(this.world);
    this.world.basements = list;
    const kit: Kit = {
      box: (M, key, x0, x1, y0, y1, z0, z1, solid = true) => {
        this.box(key, x0, x1, y0, y1, z0, z1, this.tile(key), M);
        if (solid) kit.solid(M, key, x0, x1, y0, y1, z0, z1);
      },
      solid: (M, key, x0, x1, y0, y1, z0, z1) => this.collider((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2, M.clone().multiply(new THREE.Matrix4().makeTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)), MATS[key].surface),
      flight: (M, plot, st, y0, y1, key) => void this.flight(M, plot, st, y0, y1, undefined, key),
    };
    const points: LootPoint[] = [], better: number[] = [];
    for (const b of list) {
      buildBasement(this.world, b, kit);
      for (const r of b.rooms) if (r.kind !== 'stair') this.interiors.push(roomVolume(b, r));
      for (const t of b.things) {
        const [x, z] = frameToWorld(b, t.x, t.z);
        this.world.props.push({ kind: t.id, x, y: t.y, z, rot: b.rot + t.rot, scale: 1, far: 40 });
      }
      for (const s of b.spots) {
        const [x, z] = frameToWorld(b, s.x, s.z);
        points.push({ x, y: s.y, z, usage: CELLAR_USAGE[b.rooms[s.room].kind], building: 'cellar', floor: s.floor });
        better.push(b.better[s.room]);
      }
    }
    mark(points);
    points.forEach((p, i) => (p.tier = Math.min(4, (p.tier ?? 1) + better[i]) as Tier));
    // (a cellar under a house of a town laid later (LATER_TOWNS) has its places after every other place, with that
    // town's: here they had renumbered every town's)
    const own: LootPoint[] = [], last: LootPoint[] = [], newest: LootPoint[] = [];
    let k = 0;
    for (const b of list) for (const _ of b.spots) (NEWEST_PLOT.test(b.plot) ? newest : LATER_PLOT.test(b.plot) ? last : own).push(points[k++]);
    this.lootPoints.push(...own);
    this.laterCellars = last;
    this.newestCellars = newest;
  }
  /** the later towns' cellars' places (see planBasements), added to laterLoot */
  private laterCellars: LootPoint[] = [];
  /** and the newest towns' (NEWEST_TOWNS), after those again */
  private newestCellars: LootPoint[] = [];

  /**
   * What stands in the grounds of the hospital and of the headquarters (2026-10-12: "the new buildings need more,
   * character to them. the surroundings are boring, the path to the hospital is boring, everything is too plain").
   * Round each a wall of concrete slabs with slabs gone; lamps; what was left lying when the place was given up.
   * The hospital's: a gateway on its drive with its name over it, the dead laid out in rows before its doors and
   * the cots they ran out of room for, the cars the wounded came in. (The ground itself, the drive and the trees
   * are the map's: see HOSPITAL_GROUNDS in worldgen.)
   *
   * Everything is given in the building's own measure: x along its front, z out from its middle the way it faces.
   * After every other thing that stands anywhere: nothing is renumbered. Nothing here is searched, burns or is lit
   * by hand.
   */
  private planGrounds() {
    const H = this.world.heights, UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1), Q = Math.PI / 2;
    for (const plot of this.world.buildings) {
      if (plot.type !== 'hospital' && plot.type !== 'police_hq') continue;
      const c = Math.cos(plot.rot), s = Math.sin(plot.rot);
      const out = (lx: number, lz: number): [number, number] => [plot.x + lx * c + lz * s, plot.z - lx * s + lz * c];
      const ground = (lx: number, lz: number) => heightAt(H, ...out(lx, lz));
      /** a frame stood at a spot: its x turned `turn` from the building's, its floor the ground there (or `y`) */
      const frame = (lx: number, lz: number, turn = 0, y?: number) => {
        const [x, z] = out(lx, lz);
        return new THREE.Matrix4().compose(new THREE.Vector3(x, y ?? heightAt(H, x, z), z), new THREE.Quaternion().setFromAxisAngle(UP, plot.rot + turn), ONE);
      };
      const box = (M: THREE.Matrix4, key: Exclude<MatKey, 'glass'>, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, solid = true) => {
        this.box(key, x0, x1, y0, y1, z0, z1, this.tile(key), M);
        if (solid) this.collider((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2, M.clone().multiply(new THREE.Matrix4().makeTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)), MATS[key].surface);
      };
      /** a thing off the shelf, stood on the ground (`far`: seen only from so near: what is small) */
      const stand = (kind: string, lx: number, lz: number, turn = 0, o: { far?: number; scale?: number; up?: number } = {}) => {
        const [x, z] = out(lx, lz);
        this.world.props.push({ kind, x, y: heightAt(H, x, z) + (o.up ?? 0), z, rot: plot.rot + turn, scale: o.scale ?? 1, ...(o.far ? { far: o.far } : {}) });
      };
      /**
       * A wall of concrete slabs from one spot to another: a slab every two and a half metres between posts, each
       * on two feet, each stood on the ground where it is. `gone`: the slabs that are not there (counted from the
       * first end); `down`: of those, the ones that lie on the ground by their places.
       */
      const wall = (ax: number, az: number, bx: number, bz: number, gone: number[] = [], down: number[] = []) => {
        const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 2.5)), w = len / n, dx = (bx - ax) / len, dz = (bz - az) / len;
        const turn = Math.atan2(-dz, dx);
        for (let k = 0; k < n; k++) {
          const mx = ax + dx * w * (k + 0.5), mz = az + dz * w * (k + 0.5);
          const y = Math.min(ground(mx, mz), ground(mx - dx * w * 0.5, mz - dz * w * 0.5), ground(mx + dx * w * 0.5, mz + dz * w * 0.5)) - 0.1;
          const M = frame(mx, mz, turn, y);
          // a post at its first end (and at the wall's last end): where a slab is gone its posts still stand
          box(M, 'concrete', -w / 2 - 0.1, -w / 2 + 0.1, 0, 2.5, -0.1, 0.1);
          if (k === n - 1) box(M, 'concrete', w / 2 - 0.1, w / 2 + 0.1, 0, 2.46, -0.1, 0.1);
          if (gone.includes(k)) {
            // (flat on the ground on the yard's side of its place, a corner on its neighbour's foot)
            if (down.includes(k)) {
              // (on the side of the wall the building is)
              const side = -dz * -mx + dx * -mz > 0 ? 1 : -1, fx = mx - dz * 1.5 * side, fz = mz + dx * 1.5 * side;
              this.box('slab', -w / 2 + 0.25, w / 2 - 0.05, 0, 0.1, -1.1, 1.1, this.tile('slab'), frame(fx, fz, turn + 0.14 * (k % 2 ? 1 : -1), ground(fx, fz) + 0.02));
            }
            continue;
          }
          for (const fx of [-w * 0.3, w * 0.3]) box(M, 'concrete', fx - 0.16, fx + 0.16, 0, 0.24, -0.17, 0.17, false);
          box(M, 'slab', -w / 2 + 0.03, w / 2 - 0.03, 0.2, 2.38, -0.045, 0.045);
        }
      };
      const dice = new RNG(plot.seed ^ 0x67d5);

      if (plot.type === 'hospital') {
        // ---- the wall round it: along the backs of the houses on the street either side of the drive, down both
        // ends, along the back
        wall(-33.2, 20.7, -14.2, 20.7, [3], [3]);
        wall(9.6, 20.7, 29.2, 20.7, [5]);
        wall(-33.2, 20.7, -33.2, -15.4, [2, 9, 10], [2]);
        // (round the wing: out behind it and back, a slab gone opposite the door at its far end)
        wall(-33.2, -15.4, -20.6, -15.4, [2], [2]);
        wall(-20.6, -15.4, -20.6, -26.3);
        wall(-20.6, -26.3, 1.4, -26.3, [3, 4]);
        wall(1.4, -26.3, 1.4, -15.4, [1]);
        wall(1.4, -15.4, 9.3, -15.4);
        wall(15.7, -15.4, 29.2, -15.4);
        wall(29.2, -15.4, 29.2, 20.7, [3, 4, 10], [10]);

        // ---- the gateway, where the drive leaves the street between the two houses: two brick piers, a beam
        // across them with the name of the place stood on it, and the two leaves of the gate swung back
        {
          const G = frame(0, 40.4);
          for (const sx of [-1, 1]) {
            box(G, 'brick_ext', sx * 2.85 - 0.3, sx * 2.85 + 0.3, -0.5, 3.3, -0.3, 0.3);
            box(G, 'concrete', sx * 2.85 - 0.37, sx * 2.85 + 0.37, 3.3, 3.4, -0.37, 0.37, false);
            // a leaf: uprights between three rails, open inward along the drive's edge and not quite square to it
            const L = frame(sx * 2.5, 40.06, sx * 0.13 + Math.PI / 2);
            for (let k = 0; k <= 13; k++) this.box('steel', 0.12 + k * 0.165 - 0.011, 0.12 + k * 0.165 + 0.011, 0.16, 1.92 - Math.abs(k - 6.5) * 0.012, -0.011, 0.011, this.tile('steel'), L);
            for (const y of [0.22, 1.02, 1.8]) this.box('steel', 0.06, 2.32, y - 0.02, y + 0.02, -0.018, 0.018, this.tile('steel'), L);
            this.collider(1.13, 0.9, 0.03, L.clone().multiply(new THREE.Matrix4().makeTranslation(1.19, 1.0, 0)), 'metal');
          }
          box(G, 'steel', -2.55, 2.55, 3.1, 3.22, -0.06, 0.06, false);
          this.signs.push({ m: G.clone().multiply(new THREE.Matrix4().makeTranslation(0, 3.22 + 0.51, 0)), text: 'ГОРБОЛЬНИЦА', sub: 'KAMENKA TOWN HOSPITAL', board: '#e4e0d4', ink: '#8c1f1f', size: 1.5 });
        }

        // ---- lamps: on the drive, round its bend, along the far edge of it before the front, at its end, and on
        // the bare ground before the doors
        for (const [lx, lz, turn] of [[2.85, 33.5, Q], [3.4, 19.4, 0.9], [-10.2, 18.0, 0], [-20.4, 18.0, 0], [-31.5, 5.6, Q], [12.6, 19.0, 0], [23.3, 12.4, Q]] as [number, number, number][]) stand('street_lamp_01', lx, lz, turn);

        // ---- the drive was shut: one block still across half of it, the other pushed off into the verge
        stand('concrete_road_barrier', -1.75, 36.6, 0.08);
        stand('concrete_road_barrier', 2.5, 29.6, 1.35);
        stand('surgical_trolley', 1.1, 26.2, 0.7, { far: 110 });
        stand('trashbag', -2.6, 24.6, 1.1, { far: 110 });

        // ---- before the doors, east of the drive: the dead in rows under their sheets, the row they did not
        // finish; the cots put out when the wards were full; a line of blocks to keep the town back; a car left
        for (const [k, lx] of [8.0, 9.25, 10.5, 11.75, 13.0, 14.25].entries()) stand('covered_body', lx, 10.3 + (k % 2) * 0.12, Q + dice.range(-0.07, 0.07), { far: 130 });
        for (const lx of [8.0, 9.25, 10.5]) stand('covered_body', lx, 12.9, Q + dice.range(-0.07, 0.07), { far: 130 });
        stand('covered_body', 12.5, 13.3, 0.5, { far: 130 });
        for (const [lx, lz, turn] of [[17.2, 10.0, 0.04], [18.8, 10.15, -0.05], [20.4, 9.9, 0.08], [19.3, 13.2, 1.3]] as [number, number, number][]) stand('old_bed_frame', lx, lz, turn, { far: 130 });
        stand('ward_curtain', 16.2, 10.0, Q, { far: 130 });
        stand('surgical_trolley', 21.3, 11.9, 0.5, { far: 110 });
        stand('cardboard_box_01', 16.6, 12.6, 0.3, { far: 110 });
        stand('cardboard_box_01', 17.1, 13.2, 1.2, { far: 110 });
        for (const [lx, lz, turn] of [[6.9, 18.5, 0.05], [10.3, 18.7, -0.06], [16.2, 18.5, 0.1], [19.5, 18.2, -0.2]] as [number, number, number][]) stand('concrete_road_barrier', lx, lz, turn);
        stand('covered_car', 21.2, 15.4, 1.25);
        stand('barrel_03', 5.3, 16.8, 0.4);
        stand('trashbag', 6.0, 17.4, 2.0, { far: 110 });
        stand('trashbag', 4.7, 17.6, 0.3, { far: 110 });
        stand('old_tyre', 22.4, 9.2, 0.8, { up: 0.08, far: 110 });
        // benches against the front, either side of the doors
        for (const lx of [-8.0, -17.6, 8.0]) stand('hospital_bench', lx, 8.43, 0);

        // ---- west of the doors, between the drive and the front: a bed for flowers inside a kerb, gone to fern
        {
          const B = frame(0, 0, 0, plot.floorY);
          const [x0, x1, z0, z1] = [-21.6, -8.8, 10.0, 11.8];
          box(B, 'concrete', x0, x1, -0.3, 0.05, z0 - 0.12, z0, false);
          box(B, 'concrete', x0, x1, -0.3, 0.05, z1, z1 + 0.12, false);
          box(B, 'concrete', x0 - 0.12, x0, -0.3, 0.043, z0 - 0.12, z1 + 0.12, false);
          box(B, 'concrete', x1, x1 + 0.12, -0.3, 0.043, z0 - 0.12, z1 + 0.12, false);
          for (let lx = x0 + 1.2; lx < x1 - 0.6; lx += 2.3) stand('fern_02', lx - 0.4, 10.9 + dice.range(-0.15, 0.15), dice.range(0, 6.28), { scale: dice.range(0.75, 1.05), far: 110 });
        }

        // ---- the west end: the car that brought the last of them, by the door under the stairs outside; a cot and a
        // trolley left beside it (clear of the foot of those stairs)
        stand('covered_car', -28.7, 1.6, 0.06);
        stand('old_bed_frame', -24.9, 2.4, Q, { far: 130 });
        stand('surgical_trolley', -25.5, 3.7, 0.2, { far: 110 });
        // ---- behind: drums and a tyre by the boiler's door
        stand('barrel_03', 9.8, -9.3, 0);
        stand('barrel_03', 10.5, -9.8, 1);
        stand('old_tyre', 2.6, -9.4, 0.5, { up: 0.08, far: 110 });
        stand('trashbag', 6.2, -9.1, 0.7, { far: 110 });
      } else {
        // ---- the headquarters stands in a cut in the hill: a wall at the foot of the bank down both sides of its
        // main block and across the back of it. (Clear of the stairs outside each end, and of where its car stands.)
        wall(-21, 4.4, -21, -11.4, [3], [3]);
        wall(-21, -11.4, 21, -11.4, [5, 11], [11]);
        wall(21, -11.4, 21, 4.4, [2]);
        // lamps at the mouth of the yard between its wings; blocks in the street before it, set so that whatever
        // drove up had to slow down and turn
        stand('street_lamp_01', -4.1, 19.5, Q);
        stand('street_lamp_01', 4.1, 19.5, Q);
        stand('concrete_road_barrier', -1.9, 23.6, 0.12);
        stand('concrete_road_barrier', 1.9, 27.2, -0.1);
        // what was driven: one left half out of the garage
        stand('covered_car', 12.3, 20.9, 0.05);
        stand('hospital_bench', 3.2, 6.93, 0);
        stand('barrel_03', 9.7, 19.15, 0.3);
        stand('old_tyre', 9.4, 22.6, 0.8, { up: 0.08, far: 110 });
        // behind: drums, tyres, what was thrown out of the back door
        stand('barrel_03', -16.6, -9.7, 0);
        stand('barrel_03', -15.8, -10.2, 1.3);
        stand('old_tyre', -18.4, -7.2, 0.4, { up: 0.08, far: 110 });
        stand('old_tyre', -18.1, -6.5, 2.0, { up: 0.08, far: 110 });
        stand('crate_big', -18.6, 2.6, 0.2);
        stand('trashbag', 1.7, -7.7, 0.3, { far: 110 });
        stand('trashbag', 2.4, -8.2, 1.8, { far: 110 });
        stand('metal_trash_can@1', -2.0, -7.3, 0);
      }
    }
  }

  /**
   * A yard behind each house of the village, with a fence round it (2026-10-12: "make some fences yard behind
   * them etc. we dont have vault yet so we need to make sure the player can jump over backyard fences"). A jump
   * lifts the feet 0.73 m: the fence is 0.62 m to the top of its top board, three boards on posts, and is jumped.
   * Down both sides of the yard from the house's back corners and across the back, a panel every two metres or so,
   * each stood on the ground where it is; a way through left in the back, and a panel gone here and there. No
   * panel where anything is: another building, a street, a tree, a thing lying about, another yard's fence, or
   * ground that falls away under it. Nothing is added to what stands in the world, so nothing is renumbered.
   */
  private planYards() {
    const H = this.world.heights, village = this.world.pois[0], UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);
    // (to the knee: a jump clears 0.73 m from level ground, and a yard's ground is seldom level. At 0.62 it was
    // not cleared from ground that fell away a hand's breadth before it.)
    const TOP = 0.5, tile = this.tile('planks');
    const roads = [this.world.road, ...this.world.roads];
    const offRoad = (x: number, z: number) => {
      let best = 1e9;
      for (const r of roads) {
        const p = r.points;
        for (let i = 0; i + 5 < p.length; i += 3) {
          const ax = p[i], az = p[i + 2], dx = p[i + 3] - ax, dz = p[i + 5] - az;
          if (Math.abs(ax - x) > 60 || Math.abs(az - z) > 60) continue;
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
          best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t) - r.width / 2);
        }
      }
      return best;
    };
    const near = buildingsBy(this.world.buildings), inBuilding = (x: number, z: number, but: BuildingPlot, margin: number) =>
      near(x, z).some((o) => {
        if (o === but) return false;
        const [w, d] = BUILDING_FOOTPRINT[o.type], dx = x - o.x, dz = z - o.z;
        if (beyond(dx, dz, w / 2 + margin, d / 2 + margin)) return false;
        const c = Math.cos(o.rot), s = Math.sin(o.rot);
        return Math.abs(dx * c - dz * s) < w / 2 + margin && Math.abs(dx * s + dz * c) < d / 2 + margin;
      });
    const allLying = this.world.props.filter((q) => !q.far);
    const laid = this.fences;
    /** the yards fenced so far: no later yard's fence is run through one of them */
    const yards: { plot: BuildingPlot; x0: number; x1: number; z0: number; z1: number }[] = [];
    const inYard = (x: number, z: number) =>
      yards.some((y) => {
        const dx = x - y.plot.x, dz = z - y.plot.z, c = Math.cos(y.plot.rot), s = Math.sin(y.plot.rot), lx = dx * c - dz * s, lz = dx * s + dz * c;
        return lx > y.x0 + 0.4 && lx < y.x1 - 0.4 && lz > y.z0 + 0.4 && lz < y.z1 - 0.4;
      });
    for (const plot of this.world.buildings) {
      // (and in the new towns, behind their houses: a log house's kitchen garden, the shops' back yards; see src/sim/towns.ts)
      const town = /^(lipki|pokrov|ozerki)_/.test(plot.id);
      if (!(town ? ['izba', 'izba_two', 'merchant', 'tavern'] : ['house_small', 'house_brick', 'house_two', 'flats']).includes(plot.type) || (!town && Math.hypot(plot.x - village.x, plot.z - village.z) > 175)) continue;
      const [w, d] = BUILDING_FOOTPRINT[plot.type], c = Math.cos(plot.rot), s = Math.sin(plot.rot), dice = new RNG(plot.seed ^ 0x9a2d);
      const out = (lx: number, lz: number): [number, number] => [plot.x + lx * c + lz * s, plot.z - lx * s + lz * c];
      const deep = plot.type === 'flats' ? 9 : 7 + Math.floor(dice.next() * 3), x0 = -w / 2 - 1.0, x1 = w / 2 + 1.0, zb = -d / 2 - deep;
      // (down one side, across the back, up the other)
      // (the map's trees and things are asked once for each yard, not once for each of its fence's panels: a quarter of the whole plan's time)
      const reach = Math.hypot(w / 2 + 1, d / 2 + deep) + 2, close = (q: { x: number; z: number }) => Math.abs(q.x - plot.x) < reach && Math.abs(q.z - plot.z) < reach;
      const trees = this.world.trees.filter(close), lying = allLying.filter(close);
      const runs: [number, number, number, number, boolean][] = [[x0, -d / 2 + 0.5, x0, zb, false], [x0, zb, x1, zb, true], [x1, zb, x1, -d / 2 + 0.5, false]];
      for (const [ax, az, bx, bz, back] of runs) {
        const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 2.1)), L = len / n, dx = (bx - ax) / len, dz = (bz - az) / len;
        const gate = back ? Math.floor(n / 2) : -1;
        for (let k = 0; k < n; k++) {
          // (its dice are thrown whether or not it is stood, so that one panel's fate is not another's)
          const gone = dice.next() < 0.08;
          if (k === gate || gone) continue;
          const [sx, sz] = out(ax + dx * L * k, az + dz * L * k), [ex, ez] = out(ax + dx * L * (k + 1), az + dz * L * (k + 1)), mx = (sx + ex) / 2, mz = (sz + ez) / 2;
          const ya = heightAt(H, sx, sz), yb = heightAt(H, ex, ez);
          if (Math.abs(ya - yb) > 0.45) continue;
          if ([[sx, sz], [mx, mz], [ex, ez]].some(([x, z]) => inBuilding(x, z, plot, 0.5) || offRoad(x, z) < 0.9)) continue;
          if (lying.some((q) => Math.hypot(q.x - mx, q.z - mz) < 0.95) || trees.some((q) => Math.hypot(q.x - mx, q.z - mz) < 1.2)) continue;
          if (laid.some(([x, z]) => Math.hypot(x - mx, z - mz) < 1.0) || inYard(mx, mz)) continue;
          laid.push([mx, mz]);
          // a frame at its first end: x along it, the ground under its lower end
          const turn = plot.rot + Math.atan2(-dz, dx);
          const F = new THREE.Matrix4().compose(new THREE.Vector3(sx, Math.min(ya, yb) - 0.04, sz), new THREE.Quaternion().setFromAxisAngle(UP, turn), ONE);
          for (const px of [0, L]) this.box('planks', px - 0.035, px + 0.035, 0, TOP + 0.1, -0.035, 0.035, tile, F);
          for (const [y0, y1] of [[0.1, 0.2], [0.26, 0.36], [0.42, TOP + 0.04]]) this.box('planks', 0.02, L - 0.02, y0, y1, 0.036, 0.058, tile, F);
          this.collider(L / 2, (TOP + 0.04) / 2, 0.045, F.clone().multiply(new THREE.Matrix4().makeTranslation(L / 2, (TOP + 0.04) / 2, 0.01)), 'wood');
        }
      }
      yards.push({ plot, x0, x1, z0: zb, z1: -d / 2 });
    }
  }

  /** buildings whose outsides are models: which, and where each stands */
  private shells: { model: string; m: THREE.Matrix4; /** it is solid as it is drawn: every triangle of it stops a body, and sounds like this */ solid?: Surface }[] = [];

  /** the middle of every panel of the yards' fences (the grass stands rank along them: src/world/sward.ts) */
  readonly fences: [number, number][] = [];

  /** the containers that stand about, in the order they were stood (their leaves are doors: see the end of `plan`) */
  containers: Instance[] = [];

  /**
   * A container is laid to the ground as a car is, but not let into it: it is gone into, and ground coming up
   * through its floor would be seen. It rests on the highest ground under it. And a crate is put in it, against
   * the wall at the plated half of one end, to be searched.
   */
  private standContainer(it: Instance) {
    const H = this.world.heights, c = Math.cos(it.rot), sn = Math.sin(it.rot);
    const at = (lx: number, lz: number) => heightAt(H, it.x + lx * c + lz * sn, it.z - lx * sn + lz * c);
    const { hx, hz } = CONTAINER;
    const f = at(0, hz), b = at(0, -hz), l = at(-hx, 0), r = at(hx, 0);
    const nose = -Math.atan2(f - b, 2 * hz), roll = Math.atan2(r - l, 2 * hx);
    const y = (f + b + l + r) / 4;
    let up = -Infinity;
    for (const lx of [-hx, 0, hx]) for (const lz of [-hz, -hz / 2, 0, hz / 2, hz]) up = Math.max(up, at(lx, lz) - (y + lx * Math.sin(roll) - lz * Math.sin(nose)));
    it.lean = [nose, roll, y + up];
    this.containers.push(it);
    // No grass in it, nor at the foot of its walls. (The map of where grass grows is coarse, a point every two
    // metres and the blades thinned between points: cleared any less far out, blades stood up through the floor.)
    const reach = Math.hypot(hx, hz) + 3;
    for (let ix = Math.floor((it.x - reach - WORLD_X0) / CELL); ix <= Math.ceil((it.x + reach - WORLD_X0) / CELL); ix++) {
      for (let iz = Math.floor((it.z - reach - WORLD_Z0) / CELL); iz <= Math.ceil((it.z + reach - WORLD_Z0) / CELL); iz++) {
        if (ix < 0 || iz < 0 || ix >= WORLD_NX || iz >= WORLD_NZ) continue;
        const dx = WORLD_X0 + ix * CELL - it.x, dz = WORLD_Z0 + iz * CELL - it.z;
        if (Math.abs(dx * c - dz * sn) < hx + 2.7 && Math.abs(dx * sn + dz * c) < hz + 2.7) this.world.grass[idx(ix, iz)] = 0;
      }
    }
    const e = assets.manifest.models.wooden_crate_01;
    const deep = e ? e.max[2] - e.min[2] : 0.41, long = e ? e.max[0] - e.min[0] : 0.83;
    const p = new THREE.Vector3(hx - 0.04 - deep / 2 - 0.05, 0.02, hz - 0.05 - long / 2 - 0.5).applyMatrix4(containerMatrix(it));
    this.world.props.push({ kind: 'wooden_crate_01', x: p.x, y: p.y, z: p.z, rot: it.rot + Math.PI / 2, scale: 1 });
  }

  /**
   * The walls of concrete slabs the new towns have laid (World.slabs), as the hospital's is made (see `wall` in
   * planGrounds): a slab every two and a half metres between posts, each on two feet, each stood on the ground where it is.
   */
  private planSlabs() {
    const H = this.world.heights, UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);
    const frame = (x: number, z: number, turn: number, y: number) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, turn), ONE);
    const box = (M: THREE.Matrix4, key: Exclude<MatKey, 'glass'>, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, solid = true) => {
      this.box(key, x0, x1, y0, y1, z0, z1, this.tile(key), M);
      if (solid) this.collider((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2, M.clone().multiply(new THREE.Matrix4().makeTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)), MATS[key].surface);
    };
    for (const { a: [ax, az], b: [bx, bz], gone = [], down = [] } of this.world.slabs ?? []) {
      const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 2.5)), w = len / n, dx = (bx - ax) / len, dz = (bz - az) / len;
      const turn = Math.atan2(-dz, dx);
      for (let k = 0; k < n; k++) {
        const mx = ax + dx * w * (k + 0.5), mz = az + dz * w * (k + 0.5);
        const y = Math.min(heightAt(H, mx, mz), heightAt(H, mx - dx * w * 0.5, mz - dz * w * 0.5), heightAt(H, mx + dx * w * 0.5, mz + dz * w * 0.5)) - 0.1;
        const M = frame(mx, mz, turn, y);
        box(M, 'concrete', -w / 2 - 0.1, -w / 2 + 0.1, 0, 2.5, -0.1, 0.1);
        if (k === n - 1) box(M, 'concrete', w / 2 - 0.1, w / 2 + 0.1, 0, 2.46, -0.1, 0.1);
        if (gone.includes(k)) {
          // (flat on the ground beside its place, on the left of the way the wall runs)
          if (down.includes(k)) {
            const fx = mx - dz * 1.5, fz = mz + dx * 1.5;
            this.box('slab', -w / 2 + 0.25, w / 2 - 0.05, 0, 0.1, -1.1, 1.1, this.tile('slab'), frame(fx, fz, turn + 0.14 * (k % 2 ? 1 : -1), heightAt(H, fx, fz) + 0.02));
          }
          continue;
        }
        for (const fx of [-w * 0.3, w * 0.3]) box(M, 'concrete', fx - 0.16, fx + 0.16, 0, 0.24, -0.17, 0.17, false);
        box(M, 'slab', -w / 2 + 0.03, w / 2 - 0.03, 0.2, 2.38, -0.045, 0.045);
      }
    }
  }

  /** What stands in the yard of each outlying place: crates to search, and what makes it look lived in. */
  private planSiteProps() {
    const rng = new RNG(9173);
    const inBuilding = (x: number, z: number, pad: number) =>
      this.world.buildings.some((b) => {
        const [w, d] = BUILDING_FOOTPRINT[b.type];
        const dx = x - b.x, dz = z - b.z;
        if (beyond(dx, dz, w / 2 + pad, d / 2 + pad)) return false;
        const c = Math.cos(b.rot), s = Math.sin(b.rot);
        return Math.abs(dx * c - dz * s) < w / 2 + pad && Math.abs(dx * s + dz * c) < d / 2 + pad;
      });
    // [kind, right, forward] in the site's own frame (forward = the way its doors face)
    // (a container is also told which way it lies: its length to the site's forward, turned so much)
    const DRESSING: Record<SiteKind, [string, number, number, number?][]> = {
      lodge: [['stone_fire_pit', -3.5, 7], ['wooden_crate_01', 4, 6.5], ['Barrel_01', 5.2, 5.8], ['dry_branches_medium_01', -6, 9]],
      farm: [['wooden_crate_01', 2, 6], ['wooden_crate_01', 3.2, 6.6], ['old_tyre', -1, 7.5], ['barrel_03', 15, 6], ['covered_car', -14, -8]],
      post: [['concrete_road_barrier', -4, 9], ['concrete_road_barrier', 0, 10], ['concrete_road_barrier', 4, 9], ['weapons_case', 5.5, 3], ['weapons_case', 6.6, 1.2], ['Barrel_01', -4.5, -6]],
      yard: [['wooden_crate_01', -4, 8], ['wooden_crate_01', -5.4, 8.6], ['wooden_crate_01', 5, 9], ['Barrel_01', 7, 8], ['barrel_03', 7.9, 8.9], ['old_tyre', 2, 11], ['dry_branches_medium_01', -9, 11], [CONTAINER.orange, -18, 12, 0.3]],
      dacha: [['covered_car', 9, -6], ['wooden_crate_01', -7, 5], ['metal_trash_can@0', -6.2, 3.4], ['trashbag', -8, 3]],
      hamlet: [['wooden_crate_01', -6.5, 6], ['wooden_crate_01', -7.6, 6.8], ['metal_trash_can@1', 6.5, 5.2], ['trashbag', 7.6, 5.6], ['old_tyre', 3, 8.5], ['covered_car', 8.5, 9.5], ['stone_fire_pit', -3, -8], ['Barrel_01', -11, -14]],
      // the trading post: what he has not yet got indoors, a car under its sheet, and the way in marked off
      // (no crate that can be searched, and no barrel with something left on its lid: nothing here is for the taking)
      market: [['cardboard_box_01', -5, 6], ['cardboard_box_01', -6.1, 6.8], ['Barrel_01', 6.5, 5.5], ['Barrel_01', 7.7, 6.3], ['covered_car', -12.5, -3], ['concrete_road_barrier', -4, 12], ['concrete_road_barrier', 4, 12.6], ['old_tyre', 9.5, 8.5], ['trashbag', 8.6, -4], [CONTAINER.orange, -15.5, 9, 0.12], [CONTAINER.blue, 17.5, 5, Math.PI / 2 - 0.1], ['crate_big', 9.2, 2.2], ['crate_big', 10.4, 2.6]],
      depot: [[CONTAINER.blue, -24, 9, 0.08], [CONTAINER.orange, 25, 23, Math.PI / 2 + 0.1], ['crate_big', 9, 8], ['concrete_road_barrier', -5, 11.5], ['concrete_road_barrier', 0, 12.5], ['concrete_road_barrier', 5, 11.5], ['weapons_case', 5.5, 3.6], ['weapons_case', 6.7, 2], ['Barrel_01', -8, 5.5], ['Barrel_01', -8.9, 6.3], ['old_tyre', -12.5, 7.5], ['covered_car', -4, 8]],
      // The works (forward is the way in, the track coming up the middle of the yard). Blocks
      // across the gate with a lorry's width left between them; drums wherever drums were
      // filled, most of them the blue sort and a few that burn; the army's cases in front of
      // the office, where they were being loaded when it was left; and what a yard has.
      works: [
        ['concrete_road_barrier', -6.5, 74], ['concrete_road_barrier', -10.5, 75], ['concrete_road_barrier', 7.5, 76], ['concrete_road_barrier', 11.5, 77],
        ['weapons_case', -5.5, -37.5], ['weapons_case', -6.9, -36.2], ['weapons_case', 6.2, -38], ['wooden_military_crate', 8.4, -36.6], ['old_military_crate@0', -9.5, -38.4], ['old_military_crate@1', 10.8, -38.2],
        ['barrel_03', -22, 3], ['barrel_03', -21, 4.4], ['Barrel_01', -23.3, 4.3], ['barrel_03', -22.4, 15], ['barrel_03', -21.2, 16.2],
        ['barrel_03', 21.5, 28], ['Barrel_01', 22.7, 29.1], ['barrel_03', 20.9, 30.3], ['barrel_03', 22.2, 41], ['Barrel_01', 21, 42.2],
        ['barrel_03', -43, -31], ['barrel_03', -41.7, -30.2], ['Barrel_01', -43.4, -29.4], ['barrel_03', 44, -37], ['barrel_03', 45.2, -36],
        ['wooden_crate_01', 22.5, 1], ['wooden_crate_01', 23.8, 2.2], ['wooden_crate_01', -22, 31], ['wooden_crate_01', -21, 44],
        ['covered_car', -11, 22], ['covered_car', 12.5, -6], ['covered_car', 14, 50],
        ['utility_box_01', -25, 24], ['utility_box_01', 25.5, 15], ['metal_trash_can@1', 24.5, -8], ['trashbag', 25.6, -9.2], ['old_tyre', -17, 33], ['old_tyre', 16, 20], ['old_tyre', -14, -26],
      ],
      bunker: [],
      // the army's camp: what lies about its fire, its fuel and its gate (src/sim/camps.ts)
      tents: ARMY_ABOUT,
      // (Kamenka's streets are laid by its own list, src/sim/kamenka-things.ts; of it only what is told by its number comes here)
      town: KAM_COUNTED,
      // the squat: a fire, drums, what was dragged there
      squat: [['stone_fire_pit', 7.5, 13], ['Barrel_01', -7.5, 10], ['barrel_03', -8.4, 11.2], ['wooden_crate_01', 8, 9], ['old_tyre', 9, 4], ['dry_branches_medium_01', -5, 15], ['covered_car', -11, -2]],
      // the camp: containers, crates, a fire between the huts
      camp: [[CONTAINER.orange, 20, -12, 0.2], [CONTAINER.blue, -24, -2, Math.PI / 2 + 0.2], ['stone_fire_pit', 1, 4], ['wooden_crate_01', -3, 8], ['wooden_crate_01', -4.2, 8.8], ['Barrel_01', 4, -12], ['crate_big', 18, 2], ['old_tyre', -8, 16], ['dry_branches_medium_01', 6, 16]],
    };
    for (const st of this.world.sites) {
      const c = Math.cos(st.rot), s = Math.sin(st.rot);
      for (const [kind, right, fwd, turned] of DRESSING[st.kind]) {
        const x = st.x + right * c + fwd * s, z = st.z - right * s + fwd * c;
        const box = kind.startsWith(CONTAINER.id);
        if (inBuilding(x, z, kind === 'covered_car' ? 2.6 : box ? 3.3 : 1.1)) continue;
        // nor on top of what already lies in the yard
        const room = kind === 'covered_car' ? 3.2 : box ? 3.4 : 1.15;
        if (this.world.props.some((q) => !q.far && Math.hypot(q.x - x, q.z - z) < (q.kind.startsWith('covered_car') ? 3.2 : room))) continue;
        const turn = kind === 'concrete_road_barrier' && turned === undefined ? st.rot + Math.atan2(right, 9) * 0.6 : kind === 'covered_car' ? st.rot + rng.range(-0.3, 0.3) : turned !== undefined ? st.rot + turned : rng.range(0, Math.PI * 2);
        const it: Instance = { kind, x, y: heightAt(this.world.heights, x, z) + (kind === 'old_tyre' ? 0.08 : 0), z, rot: turn, scale: 1 };
        this.world.props.push(it);
        if (box) this.standContainer(it);
      }
    }
  }

  /** set to an empty list before `plan()` to have every piece of one building of each kind noted in it (see scripts/overlap-audit.ts) */
  pieces: { type: string; x: number; y: number; z: number; rot: number; key: string; geo: THREE.BufferGeometry }[] | null = null;
  private piecesOf = new Set<string>();
  private noting: { type: string; x: number; y: number; z: number; rot: number } | null = null;

  /** the building being planned and the wall being laid, for what the weather goes by (src/world/wear-data.ts) */
  private house: WearHouse | null = null;
  private face: WearFace | null = null;

  /** the walls laid straight into what the card is given; null where the pieces are asked for by themselves (the dev tools), or drawn as before 2026-10-16 */
  private lay: WallLay<MatKey> | null = null;

  /** a box from corner to corner in `frame`, its picture `tile` metres to one */
  private box(key: MatKey, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, tile: number, frame: THREE.Matrix4) {
    if (this.lay) this.lay.box(key, this.owner, x0, x1, y0, y1, z0, z1, tile, frame, this.house, this.face, layOf(key));
    else this.push(key, boxGeo(x0, x1, y0, y1, z0, z1, tile, frame));
  }
  private push(key: MatKey, g: THREE.BufferGeometry) {
    const laid = (g: THREE.BufferGeometry) => { const way = layOf(key); if (way) (way === 1 ? grain : onEnd)(g); };
    if (this.lay) return this.lay.piece(key, this.owner, g, this.house, this.face, laid);
    // (on the server nothing is drawn)
    if (physics.world) wearPiece(g, this.house, this.face);
    laid(g);
    if (this.noting) this.pieces!.push({ ...this.noting, key, geo: g });
    if (!this.geoms.has(key)) this.geoms.set(key, []);
    this.geoms.get(key)!.push({ g, owner: this.owner });
  }

  private tile(key: MatKey) {
    return key === 'glass' ? 1 : MATS[key].tile;
  }

  /** told of every box that stops a body while a plan is made with no collision world, by its building's number (server/replan.ts) */
  solid?: (building: number, hx: number, hy: number, hz: number, m: THREE.Matrix4) => void;
  private collider(hx: number, hy: number, hz: number, m: THREE.Matrix4, surface: Surface, groups?: number) {
    if (!physics.world) return void (this.owner >= 0 && this.solid?.(this.owner, hx, hy, hz, m)); // planning only (server): no collision world
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    m.decompose(p, q, s);
    const c = physics.addStaticQuat(physics.R.ColliderDesc.cuboid(hx, hy, hz), surface, p, q, undefined, groups);
    // (a pace wide and a pace high at the least: a wall or a floor, and no rail, post or step)
    if (groups === undefined && Math.max(hx, hz) > 0.5 && Math.max(hy, Math.min(hx, hz)) > 0.5) physics.tagOf(c)!.wall = true;
  }

  /**
   * Outside a doorway the ground lies a hand's breadth under the floor. A body's round foot rode
   * that lip like a steep bank and lost most of its pace for a few steps at every doorway.
   * An unseen ramp carries it up instead, from the ground half a pace out to the floor's edge
   * in the middle of the wall. It stops feet and nothing else: loot, grenades and bullets go
   * through it to the ground and the wall behind.
   * @param F the wall's frame (x along it, z outward), a..b the opening along x
   */
  private doorstep(F: THREE.Matrix4, a: number, b: number) {
    const DROP = 0.11, LEN = 0.6, HALF = 0.03;
    const tilt = Math.atan2(DROP, LEN);
    const m = new THREE.Matrix4()
      .makeTranslation((a + b) / 2, -DROP / 2 - HALF * Math.cos(tilt), LEN / 2 - HALF * Math.sin(tilt))
      .multiply(new THREE.Matrix4().makeRotationX(tilt));
    this.collider((b - a) / 2 + 0.3, HALF, Math.hypot(DROP, LEN) / 2, F.clone().multiply(m), 'wood', GLASS_GROUPS);
  }

  /**
   * The places in the army's field posts by the western roads (src/sim/posts.ts): on the boards of the rack in each, as
   * a building's rack's are (see `stock`), and on its floor, the first kept with a gun as a guard post's is. A place of
   * the army's on the third step of the map.
   */
  private postPlaces() {
    for (const p of this.world.posts ?? []) {
      const foot = postFoot(p.y), yaw = postYaw(p), at = (lx: number, ly: number, lz: number) => postAt(p, foot, lx, ly, lz);
      const name = `post_${Math.round(p.x)}_${Math.round(p.z)}`, rack = POST_ROOM.rack;
      const R = RACKS[rack.id], c = Math.cos(rack.rot), sn = Math.sin(rack.rot), seg = R.half[0] / R.places;
      for (const b of rack.boards) for (let k = 0; k < R.places; k++) {
        const ox = R.mid[0] - R.half[0] + (2 * k + 1) * seg, oz = R.mid[1];
        const [x, y, z] = at(rack.x + ox * c + oz * sn, PILLBOX.floor + R.boards[b] + 0.003, rack.z - ox * sn + oz * c);
        this.lootPoints.push({ x, y, z, usage: ['Military'], building: name, floor: false, tier: 3, surf: { x, z, rot: yaw + rack.rot, hx: seg, hz: R.half[1], clear: R.clear } });
      }
      POST_ROOM.floor.forEach(([lx, lz], k) => {
        const [x, y, z] = at(lx, PILLBOX.floor + 0.02, lz);
        this.lootPoints.push({ x, y, z, usage: ['Military'], building: name, floor: true, tier: 3, ...(k === 0 ? { arms: 'guns' as const } : {}) });
      });
    }
  }

  /** does another house than this one stand at a spot */
  private within(x: number, z: number, but: BuildingPlot): boolean {
    return this.world.buildings.some((p) => {
      if (p === but || (p.x - x) ** 2 + (p.z - z) ** 2 > FARTHEST) return false;
      const [w, d] = BUILDING_FOOTPRINT[p.type], c = Math.cos(p.rot), s = Math.sin(p.rot), dx = x - p.x, dz = z - p.z;
      return Math.abs(dx * c - dz * s) < w / 2 && Math.abs(dx * s + dz * c) < d / 2;
    });
  }

  /** where the gas lies (see src/sim/gas.ts), once asked */
  private gasField?: ReturnType<typeof gasZone>;
  /** does a building stand under the gas (its floor, a man's height up, in air that cannot be breathed) */
  private gassed(plot: BuildingPlot): boolean {
    this.gasField ??= gasZone(this.world.pois, (x, z) => heightAt(this.world.heights, x, z));
    return gasDepth(this.gasField, plot.x, plot.floorY + 1.5, plot.z) > GAS.breathe;
  }

  /**
   * How far a model whose rooms stand off its own feet is let down onto the ground (the owner, 2026-10-23, of the plank
   * house in the desert: "the building is floating off the ground"). It is set by its floor, which the old map's towns
   * lay 8 cm over their ground and the desert's 30: its rooms were 3 cm over the grass there and 25 over the sand here.
   * Where they are clear of the ground by more than 5 cm they go 2 cm into it, and nothing else of the town moves.
   */
  private seatDrop(plot: BuildingPlot, whole: NonNullable<Blueprint['whole']>) {
    const c = Math.cos(plot.rot), s = Math.sin(plot.rot);
    let low = Infinity;
    for (const [x0, x1, z0, z1] of whole.off!.rooms)
      for (let k = 0; k <= 8; k++) {
        const lx = x0 + ((x1 - x0) * k) / 8, lz = z0 + ((z1 - z0) * k) / 8;
        for (const [x, z] of [[lx, z0], [lx, z1], [x0, lz], [x1, lz]]) low = Math.min(low, heightAt(this.world.heights, plot.x + x * c + z * s, plot.z - x * s + z * c));
      }
    const clear = plot.floorY - whole.lift + whole.off!.y - low;
    return clear > 0.05 ? Math.round((clear + 0.02) * 100) / 100 : 0;
  }

  private planBuilding(plot: BuildingPlot) {
    if (plot.type === 'tower') return this.planTower(plot);
    const rng = new RNG(plot.seed);
    const firstPoint = this.lootPoints.length;
    const bp = bared(reskin(blueprint(plot.type, rng), plot.seed), plot.type);
    // (a watchtower is the bell tower stood alone, the army's lookout: its store is a soldier's, see src/sim/watchtowers.ts)
    if (plot.id.startsWith('watchtower_')) bp.usage = ['Military', 'Hunting'];
    // (all of it let down together, model, floors and places for things: see seatDrop)
    const B = new THREE.Matrix4().compose(
      new THREE.Vector3(plot.x, plot.floorY - (bp.whole?.off ? this.seatDrop(plot, bp.whole) : 0), plot.z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), plot.rot),
      new THREE.Vector3(1, 1, 1),
    );
    const { w, d, h } = bp;
    const hw = w / 2, hd = d / 2;
    const joined = new Set<Side>(bp.joined ?? []);
    /** what is left of lo..hi when the stretches in `cut` are taken out of it */
    const spans = (lo: number, hi: number, cut: [number, number][]) => {
      const out: [number, number][] = [];
      let from = lo;
      for (const [a, b] of cut.map(([p, q]) => [Math.min(p, q), Math.max(p, q)]).sort((p, q) => p[0] - q[0])) {
        if (a > from) out.push([from, Math.min(a, hi)]);
        from = Math.max(from, b);
      }
      if (from < hi) out.push([from, hi]);
      return out.filter(([a, b]) => b - a > 0.02);
    };
    /** how high the walls stand in all: one floor, two with the floor between them, or however many there are */
    const H = bp.levels ? bp.levels.reduce((sum, l) => sum + SLAB + l.h, h) : bp.upper ? h + SLAB + bp.upper.h : h;
    this.interiors.push({ x: plot.x, z: plot.z, hw: hw - T, hd: hd - T, rot: plot.rot, y0: plot.floorY - 0.2, y1: plot.floorY + (bp.whole?.top ?? H) });
    const lit: LitHouse = { x: plot.x, y: plot.floorY, z: plot.z, rot: plot.rot, hw: hw - T + 0.03, hd: hd - T + 0.03, y0: -0.2, y1: (bp.whole?.top ?? H) + 0.06, windows: [], rooms: [], joins: [], joined: bp.joined ?? [] };
    this.lit.push(lit);
    this.house = { inv: B.clone().invert(), hw: hw - T + 0.02, hd: hd - T + 0.02, h: H, tone: ((plot.seed * 0.6180339887) % 1 + 1) % 1 };

    // (its outside is ours to dress, src/world/house: not a model's; and only where it is drawn, not on the server)
    const BI = B.clone().invert(), ours = !bp.whole && !bp.shell?.model && !!physics.world, holes: Hole[] = [], worn: HousePart[] = [], roll = dice(plot.seed ^ 0x3d1b);
    const homely = /^(house_|cabin|izba|tavern|merchant|kam_(?!works|police|gate|nave|belfry|burnt|hall))/.test(plot.type), painted: MatKey[] = homely ? ['frame_white', 'frame_white', 'frame_blue', 'trim', 'frame_green'] : bp.dress ? ['frame_white'] : ['trim', 'trim', 'frame_white', 'frame_green'];
    const logs = isLogs(plot.type, bp.ext, plot.seed);
    /** what its frames are painted: not what its boards are */
    const FR = ours ? painted.filter((k) => k.slice(6) !== bp.ext.slice(7))[Math.floor(roll() * 0.999 * painted.filter((k) => k.slice(6) !== bp.ext.slice(7)).length)] : 'trim';

    // foundation + floor + ceiling
    const surf = (k: MatKey): Surface => (k === 'glass' ? 'glass' : MATS[k].surface);
    const addBox = (key: MatKey, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, frame: THREE.Matrix4, collide = true, groups?: number) => {
      this.box(key, x0, x1, y0, y1, z0, z1, this.tile(key), frame);
      if (collide) {
        const c = new THREE.Matrix4().makeTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
        this.collider((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2, frame.clone().multiply(c), surf(key), groups);
      }
    };
    // (under a model, a finger inside its plinth: in the plane of that, the two flickered)
    const proud = bp.shell ? 0.06 : 0.08;
    if (bp.whole) {
      // (all of it is the model's: under it only a pad, for ground that falls away from its foot, as low as the model's own ground)
      addBox('concrete', -hw - 0.04, hw + 0.04, -(plot.under ?? 1.4), -bp.whole.lift - 0.03, -hd - 0.04, hd + 0.04, B);
      this.shells.push({ model: bp.whole.model, m: B.clone().multiply(new THREE.Matrix4().makeTranslation(0, -bp.whole.lift, 0)), solid: bp.whole.surface });
      if (plot.type === 'shanty' && physics.world) {
        this.parts.house(B, shantyParts(plot.seed, (key) => this.tile(key)));
        const p = new THREE.Vector3();
        for (const [kind, x, y, z, rot, scale, far] of SHANTY_HUNG) {
          p.set(x, y, z).applyMatrix4(B);
          hungThings.push({ kind, x: p.x, y: p.y, z: p.z, rot: rot + plot.rot, scale, far });
        }
      }
      if (bp.whole.sashes && physics.world) this.parts.house(B, openSashes(bp.whole.sashes, this.tile('frame_white'), plot.seed));
      bp.whole.doors.forEach((dr, k) => {
        const hinge = B.clone().multiply(new THREE.Matrix4().makeTranslation(dr.x, dr.y, dr.z)).multiply(new THREE.Matrix4().makeRotationY(dr.rot));
        this.doorSpecs.push({ m: hinge, w: dr.w, h: dr.h, id: `${plot.id}_door${k}`, open: rng.chance(0.4), swing: rng.chance(0.5) ? 1 : -1, look: leafOf(plot.type, homely, false, false) });
      });
    } else {
      /** a slab of it, round the well through it where it has one */
      const round = (key: MatKey, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
        const t = plot.trap;
        if (!t) return addBox(key, x0, x1, y0, y1, z0, z1, B);
        addBox(key, x0, t.x - t.half, y0, y1, z0, z1, B);
        addBox(key, t.x + t.half, x1, y0, y1, z0, z1, B);
        addBox(key, t.x - t.half, t.x + t.half, y0, y1, z0, t.z - t.half, B);
        addBox(key, t.x - t.half, t.x + t.half, y0, y1, t.z + t.half, z1, B);
      };
      round('concrete', -hw - proud, hw + proud, -(plot.under ?? 1.4), -0.1, -hd - proud, hd + proud);
      // (where it has no wall of its own, its floor runs on to the middle of the wall that is there)
      round(bp.floor, joined.has('left') ? -hw - T * 0.5 : -hw + T * 0.5, joined.has('right') ? hw + T * 0.5 : hw - T * 0.5, -0.12, 0, joined.has('back') ? -hd - T * 0.5 : -hd + T * 0.5, joined.has('front') ? hd + T * 0.5 : hd - T * 0.5);
    }
    /** a church's: boards to look at, and what it was to a shot */
    const boarded: typeof addBox = (key, x0, x1, y0, y1, z0, z1, frame) => {
      addBox('planks', x0, x1, y0, y1, z0, z1, frame, false);
      this.collider((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2, frame.clone().multiply(new THREE.Matrix4().makeTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)), surf(key));
    };
    // (The ceiling under a pitched roof: it stops a body. It was a picture of a ceiling and nothing else, and a jump in
    // a room went up through it into the roof: "ceilings in our buildings need collision so when you jump your camera
    // doesnt clip through the ceiling ... on all buildings and the ceilings of all floors", 2026-10-11.)
    // (and on a side with no wall of its own it runs on to the wall that is there: it stopped a wall's width short, and the
    // cathedral's arms and its east end were open to the roof all along the way into them. 2026-12-27, scripts/plan-check.ts)
    // (not over floors of a building of several: their topmost has a slab over it, and the two ceilings flickered)
    // (boards in a house of boards, else whitewash: no ceiling has bricks showing through its plaster)
    const lined = bp.upper?.int ?? bp.int;
    const overhead: MatKey = !ours ? lined : /^(planks|boards_)/.test(bp.ext) ? 'planks' : homely || /brick|paper|plaster/.test(lined) ? 'ceiling' : lined;
    const churchy = ours && CHURCH.test(plot.type);
    if (bp.roofType !== 'flat' && !bp.whole && !bp.levels) (churchy ? boarded : addBox)(overhead, joined.has('left') ? -hw - 0.01 : -hw + T, joined.has('right') ? hw + 0.01 : hw - T, H, H + 0.08, joined.has('back') ? -hd - 0.01 : -hd + T, joined.has('front') ? hd + 0.01 : hd - T, B);

    // walls: of one floor, whose foot is at y0 and which is h high
    // (the openings of a plan redrawn since the map's dice were cast throw dice of their own: see Blueprint.threw)
    const throws = bp.threw === undefined ? rng : new RNG(plot.seed ^ 0x2b7e1), walled = this.abuts(plot);
    const outside: { F: THREE.Matrix4; a: number; b: number; front: boolean }[] = [];
    const panes: { F: THREE.Matrix4; a: number; b: number; bottom: number; top: number; L: number }[] = [];
    /** @param under how high a wall between two rooms goes, when a floor is laid over it (the outside walls go on up past the floor's edge) */
    const wooden = /^(planks|boards_)/.test(bp.ext), faces: RoomFace[] = [], floors: { y: number; h: number; rooms: Rooms }[] = [], storeys: { y: number; h: number; stood: Furn[] }[] = [];
    const dadoOf = bp.dress?.dado;
    /** a big plain building's rooms are done as a public place's are, a church's as they were drawn */
    const roomy = ours && !/^(cathedral|chapel|belfry)/.test(plot.type);
    /** @param seen how high they are drawn, where that is less than they stand: over it is the gable, with their inside in its own */
    const raise = (walls: WallDef[], y0: number, tall: number, under = tall, seen = tall) => {
      const rooms = ours ? new Rooms(hw, hd, walls) : null, level = floors.length;
      if (rooms) floors.push({ y: y0, h: under, rooms });
      if (rooms) for (const r of rooms.list) lit.rooms!.push([...rooms.box(r), y0, y0 + under]);
      const looks = new Map<number, RoomLook>(), stood = walls === bp.walls ? bp.furniture : ([bp.upper, ...(bp.levels ?? [])].find((q) => q?.walls === walls)?.furniture ?? []);
      if (ours) storeys.push({ y: y0, h: under, stood });
      const lookOf = (room: number): RoomLook => {
        let look = looks.get(room);
        if (!look) {
          const d = dice(plot.seed * 31 + level * 7919 + room * 104729);
          looks.set(room, (look = roomLook(stood.filter((q) => rooms!.at(q.x, q.z) === room).map((q) => q.id), homely, wooden, [d(), d(), d()])));
        }
        return look;
      };
      let faceNo = 0;
      for (const wd of walls) {
        if (wd.side !== 'inner' && joined.has(wd.side)) continue;
        // (a wall between rooms stops under the floor above: carried up through it, its top lay in the same plane as the boards and the two flickered through each other)
        const h = wd.side === 'inner' ? under : tall;
        let a: THREE.Vector2, b: THREE.Vector2;
        switch (wd.side) {
          case 'front': a = new THREE.Vector2(-hw, hd - T / 2); b = new THREE.Vector2(hw, hd - T / 2); break;
          case 'back': a = new THREE.Vector2(hw, -hd + T / 2); b = new THREE.Vector2(-hw, -hd + T / 2); break;
          // (a side wall runs between the front wall and the back one: where one of those is not built, to the edge)
          case 'left': a = new THREE.Vector2(-hw + T / 2, joined.has('back') ? -hd : -hd + T); b = new THREE.Vector2(-hw + T / 2, joined.has('front') ? hd : hd - T); break;
          case 'right': a = new THREE.Vector2(hw - T / 2, joined.has('front') ? hd : hd - T); b = new THREE.Vector2(hw - T / 2, joined.has('back') ? -hd : -hd + T); break;
          default: a = new THREE.Vector2(...wd.from!); b = new THREE.Vector2(...wd.to!);
        }
        const dir = b.clone().sub(a);
        const L = dir.length();
        dir.normalize();
        // wall frame: x along wall, y up, z outward
        const W = new THREE.Matrix4().makeBasis(
          new THREE.Vector3(dir.x, 0, dir.y),
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(-dir.y, 0, dir.x),
        ).setPosition(a.x, y0, a.y);
        const F = B.clone().multiply(W);
        // openings are given in building-local coordinates on the wall's axis
        const axisCoord = (v: number) => {
          // project a building-local coordinate onto "distance from a"
          if (Math.abs(dir.x) > 0.5) return (v - a.x) * Math.sign(dir.x);
          return (v - a.y) * Math.sign(dir.y);
        };
        // (the weather's: how far under the eave a corner is, whatever floor its wall is of)
        const face: WearFace = { inv: F.clone().invert(), length: L, height: wd.side === 'inner' ? h : bp.roofType !== 'flat' && (wd.side === 'left' || wd.side === 'right') ? 30 : H - y0, outer: wd.side !== 'inner' };
        // (Kamenka's houses are of many heights: over a lower neighbour's roof there are windows)
        const blind = isKam(plot.type) ? (wd.side === 'left' || wd.side === 'right') && y0 + 0.8 < kamAgainst(plot.type, wd.side) : wd.side === 'left' ? walled[0] : wd.side === 'right' && walled[1];
        const ops = wd.openings
          .map((o) => {
            const p0 = axisCoord(o.a), p1 = axisCoord(o.b);
            return { ...o, a: Math.min(p0, p1), b: Math.max(p0, p1) };
          })
          .sort((x, y) => x.a - y.a)
          // (no window where the neighbour's gable stands against this one: Pokrov's lanes had rooms that looked onto
          // boards at arm's length. Its throw of the dice is made all the same, so nothing after it changes)
          .filter((o) => o.kind !== 'window' || !blind || (throws.next(), false));
        if (ours && wd.side !== 'inner') {
          const side = wd.side, storey = holes.reduce((n, q) => (q.bottom < y0 ? Math.max(n, q.storey + 1) : n), 0);
          for (const o of wd.openings) if (o.kind !== 'window' || !blind) holes.push({ side, a: Math.min(o.a, o.b), b: Math.max(o.a, o.b), bottom: y0 + o.bottom, top: y0 + o.top, kind: o.join ? 'join' : o.kind, storey });
          for (const [p, q] of wd.covered ?? []) holes.push({ side, a: Math.min(p, q), b: Math.max(p, q), bottom: y0, top: y0 + h, kind: 'join', storey });
        }
        if (wd.side !== 'inner') for (const o of ops) {
          // (what day comes in at it: a boarded window lets in slits, a door what goes round and under it)
          if (o.join) lit.joins!.push([a.x + dir.x * (o.a + o.b) / 2, a.y + dir.y * (o.a + o.b) / 2, o.b - o.a, y0]);
          const open = o.join || o.kind === 'grille' ? 0 : o.kind === 'door' ? 0.16 : o.boards ? 0.25 : 1, m = (o.a + o.b) / 2;
          if (!open) continue;
          const ix = dir.y, iz = -dir.x, px = a.x + dir.x * m, pz = a.y + dir.y * m, room = rooms?.list[rooms.at(px + ix * (T / 2 + 0.35), pz + iz * (T / 2 + 0.35))];
          const rect = room ? rooms!.box(room) : [-hw, -hd, hw, hd];
          lit.windows.push({
            x: px, y: y0 + (o.bottom + o.top) / 2, z: pz, way: Math.abs(ix) > 0.5 ? (ix > 0 ? 0 : 1) : iz > 0 ? 2 : 3, area: (o.b - o.a) * (o.top - o.bottom) * open,
            x0: rect[0], z0: rect[1], x1: rect[2], z1: rect[3], y0, y1: y0 + under,
          });
        }
        const cov = (wd.covered ?? []).map(([p, q]): [number, number] => [Math.min(axisCoord(p), axisCoord(q)), Math.max(axisCoord(p), axisCoord(q))]);
        const hidden = (at: number) => cov.some(([p, q]) => at > p && at < q);
        if (wd.side !== 'inner' && y0 === 0 && !bp.shell?.model) {
          // a skirt of concrete where the wall meets the ground, broken at the doors
          let from = 0;
          const pl = bp.dress?.plinth;
          const skirt = (to: number) => {
            this.face = face;
            for (const [p, q] of spans(from, to, cov)) {
              if (q - p <= 0.05) continue;
              if (pl) addBox(pl.key, p, q, -0.1, pl.h, T / 2 - 0.006, T / 2 + 0.055, F, false);
              else addBox('concrete', p, q, -0.1, 0.26, T / 2 - 0.006, T / 2 + 0.04, F, false);
            }
            this.face = null;
          };
          // (round the corners with it: a side wall stands between the front one and the back one, and its skirt stopped with
          // it, a hand short of theirs; and theirs come out as far as its own face does)
          const ends = wd.side === 'left' ? ['back', 'front'] : wd.side === 'right' ? ['front', 'back'] : wd.side === 'front' ? ['left', 'right'] : ['right', 'left'], beside = wd.side === 'left' || wd.side === 'right';
          const [e0, e1] = ends.map((q) => (joined.has(q as 'front') ? 0 : beside ? T : pl ? 0.055 : 0.04));
          from = -e0;
          for (const o of ops) {
            if (o.kind === 'window' || o.kind === 'grille' || o.bottom > 0) continue;
            skirt(o.a);
            from = o.b;
          }
          skirt(L + e1);
        }
        // (The end of a front wall is seen on the house's side: a strip a hand wide, half of it the room's plaster, its picture
        // begun anew. The side wall's own face is carried over it.)
        if (ours && (wd.side === 'left' || wd.side === 'right')) {
          this.face = face;
          for (const [x0, x1, q] of [[-T, 0, wd.side === 'left' ? 'back' : 'front'], [L, L + T, wd.side === 'left' ? 'front' : 'back']] as const) if (!joined.has(q)) {
            // (its outward face alone: a box's back, two fingers behind it, threw its shadow through onto it)
            const g = boxGeo(x0, x1, 0, h, T / 2 - 0.02, T / 2 + 0.007, this.tile(wd.ext), F);
            g.setIndex(new THREE.BufferAttribute(g.index!.array.slice(24, 30), 1));
            this.push(wd.ext, g);
          }
          this.face = null;
        }
        // (each face of it that looks into a room: its joinery is src/world/house/insides.ts, and in a home each room is
        // papered or painted by itself)
        const inward = new THREE.Matrix4().makeTranslation(L, 0, -T / 2).multiply(new THREE.Matrix4().makeRotationY(Math.PI));
        const nth = ++faceNo * 2;
        const done = (key: MatKey, z0: number) => (roomy && rooms && /^int_/.test(key) && !dadoOf?.[key] && (z0 < 0 || wd.side === 'inner') ? rooms.stretches(L, (u) => {
          const o = z0 < 0 ? -0.35 : 0.35;
          return [a.x + dir.x * u - dir.y * o, a.y + dir.y * u + dir.x * o];
        }).map((q) => {
          // (plain plaster has come off the bricks on a wall here and there, one in six of them all)
          const look: RoomLook = dadoOf ? { wall: key === 'int_plaster' ? 'int_whole' : key } : lookOf(q.room), fell = look.wall === 'int_whole' && dice(plot.seed * 17 + level * 911 + (nth + +(z0 < 0)) * 6151)() < 0.34;
          return { ...q, key: fell ? ('int_plaster' as MatKey) : look.wall, foot: look.foot };
        }) : null);
        const inner = done(wd.int, -T / 2), other = done(wd.ext, 0);
        /** where along a face the paint of its foot ends in a line (none is painted over tiles) */
        const lined = (own: typeof inner, key: MatKey): [number, number][] => (own ? own.filter((q) => q.foot && q.foot !== 'tile_dado').map((q) => [q.x0, q.x1]) : dadoOf?.[key] ? [[0, L]] : []);
        if (ours) {
          const cuts = ops.map((o) => ({ x0: o.a, x1: o.b, y0: o.bottom, y1: o.top, kind: o.join ? 'gap' : o.kind as string }));
          faces.push({ G: W.clone().multiply(inward), L, h: under, cuts: cuts.map((c) => ({ ...c, x0: L - c.x1, x1: L - c.x0 })), dado: lined(inner, wd.int).map(([p, q]) => [L - q, L - p]) });
          if (wd.side === 'inner') faces.push({ G: W.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, T / 2)), L, h: under, cuts, dado: lined(other, wd.ext) });
        } else {
          // a board along the foot of the wall indoors (on both faces of a wall between two rooms), broken at the doors
          let from = 0;
          const board = (to: number) => {
            if (to - from < 0.08) return;
            addBox('trim', from, to, -0.006, 0.085, -T / 2 - 0.014, -T / 2 + 0.008, F, false);
            if (wd.side === 'inner') addBox('trim', from, to, -0.006, 0.085, T / 2 - 0.008, T / 2 + 0.014, F, false);
          };
          for (const o of ops) {
            if (o.kind === 'window' || o.kind === 'grille' || o.bottom > 0) continue;
            board(o.a);
            from = o.b;
          }
          board(L);
        }
        // (the end of a wall between rooms, where it stands out into one: it was half in the paint of the room behind it)
        if (wd.side === 'inner' && rooms && (inner || other)) for (const [x, way] of [[0, -1], [L, 1]] as const) {
          const o = x + way * 0.34, room = rooms.at(a.x + dir.x * o, a.y + dir.y * o);
          if (room < 0) continue;
          const look: RoomLook = dadoOf ? { wall: wd.int, foot: dadoOf[wd.int] } : lookOf(room);
          for (const [key, y0, y1] of [[look.foot, 0, look.foot ? DADO : 0], [look.wall, look.foot ? DADO : 0, h]] as const) if (key && y1 > y0) {
            const g = boxGeo(x - 0.003, x + 0.003, y0, y1, -T / 2 - 0.001, T / 2 + 0.001, this.tile(key), F), at = way > 0 ? 0 : 6;
            g.setIndex(new THREE.BufferAttribute(g.index!.array.slice(at, at + 6), 1));
            this.push(key, g);
          }
        }
        const layers: [MatKey, number, number][] = [
          [wd.int, -T / 2, 0],
          [wd.ext, 0, T / 2],
        ];
        for (const [key, z0, z1] of layers) {
          // (Where the outside is a model's, the outer half of the wall is there to stop a body and is not drawn. And
          // the inner half stands a hair back from each opening: its ends lay in the sides of the model's, and flickered.)
          const modelled = !!bp.shell?.model && wd.side !== 'inner';
          const drawn = !(modelled && z1 > 0), e = modelled ? 0.006 : 0;
          // (inside: the half of an outside wall that is the room's, and both halves of a wall between rooms)
          const dado = z1 <= 0 || wd.side === 'inner' ? dadoOf?.[key] : undefined;
          const own = z0 < 0 ? inner : other;
          const part = (x0: number, x1: number, ya: number, yb: number, sill?: number) => {
            if (x1 - x0 < 0.001 || yb - ya < 0.001) return;
            if (own) {
              this.face = { ...face, sill };
              for (const q of own) {
                const xa = Math.max(q.x0, x0), xb = Math.min(q.x1, x1), line = q.foot ? Math.min(yb, Math.max(ya, DADO)) : ya;
                if (xb - xa < 0.001) continue;
                if (line - ya > 0.001) addBox(q.foot!, xa, xb, ya, line, z0, z1, F, false);
                if (yb - line > 0.001) addBox(q.key, xa, xb, line, yb, z0, z1, F, false);
              }
              this.face = null;
              return this.collider((x1 - x0) / 2, (yb - ya) / 2, (z1 - z0) / 2, F.clone().multiply(new THREE.Matrix4().makeTranslation((x0 + x1) / 2, (ya + yb) / 2, (z0 + z1) / 2)), surf(key));
            }
            this.face = { ...face, sill };
            if (drawn && yb > seen && ya < seen && !(dado && ya < DADO - 0.01)) {
              addBox(key, x0, x1, ya, seen, z0, z1, F, false);
              this.collider((x1 - x0) / 2, (yb - ya) / 2, (z1 - z0) / 2, F.clone().multiply(new THREE.Matrix4().makeTranslation((x0 + x1) / 2, (ya + yb) / 2, (z0 + z1) / 2)), surf(key));
            } else if (drawn && dado && ya < DADO - 0.01) {
              // (one piece of wall in two paints: the lower stands on the floor, the upper on it)
              addBox(dado, x0, x1, ya, Math.min(yb, DADO), z0, z1, F);
              if (yb > DADO) addBox(key, x0, x1, DADO, yb, z0, z1, F);
            } else if (drawn) addBox(key, x0, x1, ya, yb, z0, z1, F);
            else this.collider((x1 - x0) / 2, (yb - ya) / 2, (z1 - z0) / 2, F.clone().multiply(new THREE.Matrix4().makeTranslation((x0 + x1) / 2, (ya + yb) / 2, (z0 + z1) / 2)), surf(key));
            this.face = null;
          };
          // (A window over a door, in the same stretch of the wall (a church's gable: its door, a tall window over it):
          // taken one at a time, the window's wall was laid from the floor up to its sill, across the doorway, and
          // the door's from its head up across the window. The owner, 2026-10-19: "multiple doorways are uusable in the
          // churches". So where openings share a stretch, the wall is laid in strips between their edges, each solid
          // where none of the openings over it is.)
          const stacked = ops.some((o, i) => ops.slice(0, i).some((p) => o.a < p.b - 1e-6));
          if (stacked) {
            const cuts = [...new Set([0, L, ...ops.flatMap((o) => [o.a, o.b])].filter((x) => x >= 0 && x <= L))].sort((p, q) => p - q);
            for (let k = 0; k + 1 < cuts.length; k++) {
              const x0 = cuts[k], x1 = cuts[k + 1], open = ops.filter((o) => o.a <= x0 + 1e-6 && o.b >= x1 - 1e-6).map((o): [number, number] => [o.bottom, o.top]).sort((p, q) => p[0] - q[0]);
              let y = 0;
              for (const [ya, yb] of open) {
                if (ya > y) part(x0, x1, y, ya, ya);
                y = Math.max(y, yb);
              }
              if (y < h) part(x0, x1, y, h);
            }
          } else {
            let cur = 0;
            for (const o of ops) {
              if (o.a > cur) part(cur, o.a - e, 0, h);
              if (o.top < h) part(o.a - e, o.b + e, o.top + e, h);
              if (o.bottom > 0) part(o.a - e, o.b + e, 0, o.bottom - e, o.bottom);
              cur = o.b + e;
            }
            if (cur < L) part(cur, L, 0, h);
          }
        }
        // frames, glass, doors
        for (const o of ops) {
          // (a model's doorway is as wide as it is: a thin frame, that the door left in it is one a body goes through)
          const fw = bp.shell && o.kind === 'door' && wd.side !== 'inner' ? 0.035 : 0.07;
          // (An outside wall of ours is seen to be thick: its windows stand in the inner half of it, ten centimetres back
          // from the face, a door's frame seven. They were flush with the face, a picture of a window on a card.)
          const mine = ours && wd.side !== 'inner' && (o.kind === 'window' || o.kind === 'door'), key: MatKey = mine ? FR : 'trim';
          const fz0 = -T / 2 - 0.01, fz1 = mine ? (o.kind === 'door' ? 0.03 : -0.008) : T / 2 + 0.01, mz = mine ? -0.045 : 0;
          addBox(key, o.a, o.a + fw, o.bottom, o.top, fz0, fz1, F, false);
          addBox(key, o.b - fw, o.b, o.bottom, o.top, fz0, fz1, F, false);
          // (between the two posts: lapped over them, its grain and theirs flickered through each other at each corner)
          // (and a door's down over the top of the leaf: a line of daylight stood along every one)
          addBox(key, o.a + fw, o.b - fw, o.top - fw - (mine && o.kind === 'door' ? 0.035 : 0), o.top, fz0, fz1, F, false);
          if (o.kind === 'window') {
            // (a board under it indoors; outdoors its sill, src/world/house/walls.ts)
            addBox(key, o.a - 0.04, o.b + 0.04, o.bottom - 0.04, o.bottom + 0.02, fz0 - 0.04, mine ? -0.014 : fz1 + 0.06, F, false);
            // (the post stands on the board, and the bar across is a little thicker than the post, as a joiner has them: in
            // one plane where they cross, each showed through the other. The owner, 2026-12-27: "windows have overlapping textures in the center")
            addBox(key, (o.a + o.b) / 2 - 0.025, (o.a + o.b) / 2 + 0.025, o.bottom + 0.019, o.top - fw + 0.001, mz - 0.03, mz + 0.03, F, false);
            addBox(key, o.a + fw - 0.001, o.b - fw + 0.001, (o.bottom + o.top) / 2 + 0.15, (o.bottom + o.top) / 2 + 0.2, mz - 0.036, mz + 0.036, F, false);
            // (boarded up: its glass went long ago)
            const glazed = throws.chance(0.7) && !o.boards;
            if (glazed && !(mine && roll() < 0.45)) this.box('glass', o.a + fw, o.b - fw, o.bottom, o.top - fw, mz - 0.006, mz + 0.006, 1, F);
            else if (mine && !o.boards) glazing(F.clone().premultiply(BI).multiply(new THREE.Matrix4().makeTranslation((o.a + o.b) / 2, o.bottom, mz)), o.b - o.a, o.top - o.bottom, (p) => worn.push(p), roll, !glazed);
            if (wd.side !== 'inner' && !hidden((o.a + o.b) / 2)) {
              // (a house of boards has a casing of its own round each, src/world/house/walls.ts)
              const tr = ours && /^(planks|boards_)/.test(bp.ext) ? undefined : bp.dress?.trim;
              if (tr) {
                // a lintel over it and a sill under it, of the wall's own stuff painted: the back of each a little way into the wall
                addBox(tr, o.a - 0.12, o.b + 0.12, o.top - 0.003, o.top + 0.17, T / 2 - 0.01, T / 2 + 0.05, F, false);
                addBox(tr, o.a - 0.1, o.b + 0.1, o.bottom - 0.125, o.bottom - 0.044, T / 2 - 0.01, T / 2 + 0.095, F, false);
              }
              if (o.boards) {
                // planks nailed across it from outside, none of them quite level, a gap between each and the next
                const tall = o.top - o.bottom, n = Math.max(3, Math.round(tall / 0.3)), tile = this.tile('planks');
                for (let k = 0; k < n; k++) {
                  const y = o.bottom + (tall * (k + 0.5)) / n, lean = (((k * 7 + Math.round(o.a * 10)) % 5) - 2) * 0.035, wide = 0.085 + ((k * 3) % 4) * 0.008;
                  const P = F.clone().multiply(new THREE.Matrix4().makeTranslation((o.a + o.b) / 2, y, T / 2 + (mine ? (logs ? 0.15 : 0.07) : 0.035) + (k % 2) * 0.012)).multiply(new THREE.Matrix4().makeRotationZ(lean));
                  this.box('planks', -(o.b - o.a) / 2 - 0.16, (o.b - o.a) / 2 + 0.16, -wide, wide, -0.011, 0.011, tile, P);
                }
                // (and they stop a shot, as boards do)
                this.collider((o.b - o.a) / 2, tall / 2, 0.012, F.clone().multiply(new THREE.Matrix4().makeTranslation((o.a + o.b) / 2, (o.bottom + o.top) / 2, T / 2 + 0.035)), 'wood');
              }
              if (o.bars) {
                const bars = Math.max(2, Math.round((o.b - o.a) / 0.14)), tile = this.tile('steel');
                for (let k = 1; k < bars; k++) {
                  const x = o.a + ((o.b - o.a) * k) / bars;
                  this.box('steel', x - 0.009, x + 0.009, o.bottom + 0.02, o.top - fw, T / 2 - 0.05, T / 2 - 0.032, tile, F);
                }
                for (const at of [o.bottom + 0.3, o.top - 0.35]) this.box('steel', o.a + fw, o.b - fw, at - 0.012, at + 0.012, T / 2 - 0.058, T / 2 - 0.05, tile, F);
              }
            }
            // windows block movement but not bullets
            const c = new THREE.Matrix4().makeTranslation((o.a + o.b) / 2, (o.bottom + o.top) / 2, 0);
            this.collider((o.b - o.a) / 2, (o.top - o.bottom) / 2, 0.05, F.clone().multiply(c), 'glass', GLASS_GROUPS);
          } else if (o.kind === 'grille') {
            // bars: an upright every hand's breadth and two rails across them
            const bars = Math.max(2, Math.round((o.b - o.a) / 0.115)), tile = this.tile('steel');
            for (let k = 1; k < bars; k++) {
              const x = o.a + ((o.b - o.a) * k) / bars;
              this.box('steel', x - 0.012, x + 0.012, o.bottom, o.top - fw, -0.012, 0.012, tile, F);
            }
            for (const at of [o.bottom + 0.4, o.top - 0.5]) this.box('steel', o.a + fw, o.b - fw, at - 0.016, at + 0.016, -0.02, 0.02, tile, F);
            const c = new THREE.Matrix4().makeTranslation((o.a + o.b) / 2, (o.bottom + o.top) / 2, 0);
            this.collider((o.b - o.a) / 2, (o.top - o.bottom) / 2, 0.04, F.clone().multiply(c), 'metal', GLASS_GROUPS);
          } else if (o.kind === 'door') {
            const hinge = F.clone().multiply(new THREE.Matrix4().makeTranslation(o.a + fw, 0, 0));
            // (a door added since throws dice of its own, so that whatever is thrown for after it falls as it always did)
            const own = o.added ? new RNG(plot.seed ^ Math.round(o.a * 100 + y0 * 977)) : throws;
            const leaf = { ...(plot.type === 'blockhouse' ? { leaf: PLATED } : {}), m: hinge, w: o.b - o.a - fw * 2, h: o.top - fw, id: `${plot.id}_door${this.doorSpecs.length}`, open: wd.still ? false : own.chance(0.35), swing: wd.still ? 1 : own.chance(0.5) ? 1 : -1, look: leafOf(plot.type, homely, /^(planks|boards_)/.test(bp.ext), wd.side === 'inner') };
            // (a door the plan was given since: it goes after every other on the map, so that none is renumbered)
            if (o.added) this.addedDoors.push({ ...leaf, id: `${plot.id}_door` });
            else this.doorSpecs.push(leaf);
          }
          // (a barn's open front has the same lip as a door)
          if (o.kind !== 'window' && o.kind !== 'grille' && o.bottom === 0 && wd.side !== 'inner' && y0 === 0 && !o.join) {
            this.doorstep(F, o.a, o.b);
            outside.push({ F, a: o.a, b: o.b, front: wd.side === 'front' });
          }
          if (o.kind === 'window' && wd.side !== 'inner' && !hidden((o.a + o.b) / 2)) panes.push({ F, a: o.a, b: o.b, bottom: o.bottom, top: o.top, L });
        }
      }
    };
    // (under a floor above, the walls go on up past the edge of it: the outside of the house is one wall from the ground to the roof)
    raise(bp.walls, 0, bp.upper || bp.levels ? h + SLAB : h, h);
    for (const s of bp.whole?.rooms ?? []) raise(s.walls, s.y, s.h);

    // --- a building of several floors, with a flat roof that is walked on (the hospital, the police headquarters)
    /** how high each floor is over the ground one: [0, the first above it, ...]; and the roof */
    const storeyY: number[] = [0];
    let roofY = 0;
    if (bp.levels) {
      const ups = bp.levels, wells = bp.wells ?? [], deck = bp.deck;
      let top = h;
      for (const l of ups) {
        storeyY.push(top + SLAB);
        top += SLAB + l.h;
      }
      roofY = top + SLAB;
      const x0i = joined.has('left') ? -hw : -hw + T, x1i = joined.has('right') ? hw : hw - T, z0i = joined.has('back') ? -hd : -hd + T, z1i = joined.has('front') ? hd : hd - T;
      /** the storeys a well climbs: storey s is the climb from floor s to the one above it (the last, to the roof) */
      const climbs = (wl: Well) => Math.min(wl.upTo ?? ups.length + 1, ups.length + 1);
      const lo = (wl: Well) => Math.min(wl.land, wl.far), hi = (wl: Well) => Math.max(wl.land, wl.far);
      /**
       * A floor, or the roof: from y0 up to y1, with a hole over every stairwell that comes up through it. Its
       * top is one stuff and its underside, which is the ceiling of the rooms below, another: two layers, one on
       * the other, and no face of either in a face of anything else.
       */
      const CEIL = 0.045, lid: MatKey = plot.type === 'works_hall' ? 'wall_concrete' : 'ceiling';
      const slab = (topKey: MatKey, y0: number, y1: number, holes: Well[]) => {
        const xs = [...new Set([x0i, x1i, ...holes.flatMap((wl) => [wl.x0, wl.x1])])].sort((p, q) => p - q);
        const zs = [...new Set([z0i, z1i, ...holes.flatMap((wl) => [lo(wl), hi(wl)])])].sort((p, q) => p - q);
        const open = (x: number, z: number) => holes.some((wl) => x > wl.x0 && x < wl.x1 && z > lo(wl) && z < hi(wl));
        for (let j = 0; j + 1 < zs.length; j++) {
          let from = -1;
          for (let i = 0; i < xs.length; i++) {
            const solid = i + 1 < xs.length && !open((xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2);
            if (solid && from < 0) from = i;
            if (solid || from < 0) continue;
            this.box(topKey, xs[from], xs[i], y0 + CEIL, y1, zs[j], zs[j + 1], this.tile(topKey), B);
            this.box(lid, xs[from], xs[i], y0, y0 + CEIL, zs[j], zs[j + 1], this.tile(lid), B);
            this.collider((xs[i] - xs[from]) / 2, (y1 - y0) / 2, (zs[j + 1] - zs[j]) / 2, B.clone().multiply(new THREE.Matrix4().makeTranslation((xs[from] + xs[i]) / 2, (y0 + y1) / 2, (zs[j] + zs[j + 1]) / 2)), surf(topKey));
            from = -1;
          }
        }
      };
      ups.forEach((l, k) => {
        slab(l.floor, storeyY[k + 1] - SLAB, storeyY[k + 1], wells.filter((wl) => climbs(wl) > k));
        // (its outside walls go on up past the edge of the floor or the roof over it)
        raise(l.walls, storeyY[k + 1], l.h + SLAB, l.h, k === ups.length - 1 && bp.roofType === 'gable' ? l.h : undefined);
      });
      slab(deck ? 'bitumen' : bp.roof, roofY - SLAB, roofY, wells.filter((wl) => climbs(wl) > ups.length));

      // the stairs: in each well, from every floor to the next, two half flights and the landing between them
      const LANDING = 1.45, GAP = 0.07;
      for (const wl of wells) {
        const dz = Math.sign(wl.far - wl.land), turn = wl.far - dz * LANDING, xm = (wl.x0 + wl.x1) / 2;
        const n = climbs(wl);
        for (let st = 0; st < n; st++) {
          const ya = storeyY[st], yb = st < ups.length ? storeyY[st + 1] : roofY, ym = (ya + yb) / 2;
          const out: Stairs = { x0: wl.x0, x1: xm - GAP, foot: wl.land, top: turn };
          const back: Stairs = { x0: xm + GAP, x1: wl.x1, foot: turn, top: wl.land };
          this.flight(B, plot.id, out, ya, ym, undefined, 'concrete');
          this.flight(B, plot.id, back, ym, yb, [xm, wl.land - dz * 1.3], 'concrete');
          // the landing: as thick as a floor, and it stops a shot
          addBox('concrete', wl.x0, wl.x1, ym - 0.16, ym, Math.min(turn, wl.far), Math.max(turn, wl.far), B);
          // Under each half flight, a slab along its slope: the backs of the steps are not seen from below, and
          // a shot does not go through a stair. (Its top lies along the feet of the risers, a hair under them.)
          for (const [f, y0, y1] of [[out, ya, ym], [back, ym, yb]] as [Stairs, number, number][]) {
            const up = y1 - y0, L = Math.abs(f.top - f.foot), fd = Math.sign(f.top - f.foot), tilt = Math.atan2(up, L), len = Math.hypot(up, L);
            const S = B.clone().multiply(new THREE.Matrix4().makeTranslation((f.x0 + f.x1) / 2, (y0 + y1) / 2, (f.foot + f.top) / 2)).multiply(new THREE.Matrix4().makeRotationX(-fd * tilt));
            const half = (f.x1 - f.x0) / 2, under = 0.13;
            // (a finger narrower than the flight each side: its sides lay in the plane of the treads' ends)
            this.box('concrete', -half + 0.008, half - 0.008, -under, -0.012, -len / 2 + 0.12, len / 2 - 0.12, this.tile('concrete'), S);
            this.collider(half, under / 2, len / 2 - 0.12, S.clone().multiply(new THREE.Matrix4().makeTranslation(0, -under / 2 - 0.012, 0)), 'concrete');
          }
          // (on the ground the space under the way out is walled in: there is nothing under it to walk into)
          if (st === 0) {
            for (let k = 1; k < 4; k++) {
              const za = wl.land + dz * (k / 4) * Math.abs(turn - wl.land), zb = wl.land + dz * ((k + 1) / 4) * Math.abs(turn - wl.land);
              const tall = (k / 4) * (ym - ya) - 0.14;
              if (tall > 0.05) this.collider((out.x1 - out.x0) / 2, tall / 2, Math.abs(zb - za) / 2, B.clone().multiply(new THREE.Matrix4().makeTranslation((out.x0 + out.x1) / 2, tall / 2, (za + zb) / 2)), 'concrete');
            }
            // (its other side too, where no wall of the house is there: the belfry's and the cells' stood open on that side)
            const walled = Math.min(Math.abs(wl.x0 + hw - T), ...bp.walls.map((q) => (q.from && q.to && Math.abs(q.from[0] - q.to[0]) < 0.01 ? Math.abs(q.from[0] - wl.x0) : 9))) < 0.15;
            for (const x of walled ? [out.x1 - 0.025] : [out.x1 - 0.025, out.x0 + 0.025]) this.push('concrete', wedgeGeo(Math.abs(turn - wl.land), ym - ya - 0.13, 0.05, this.tile('concrete'), B.clone().multiply(new THREE.Matrix4().makeTranslation(x, 0, wl.land)).multiply(new THREE.Matrix4().makeRotationY(dz < 0 ? Math.PI : 0))));
            // (and its tall end, under the landing's edge: from under the landing one looked in at the backs of the steps.
            // The owner, 2026-12-28: "back of staircases missing panel")
            addBox('concrete', out.x0 + 0.004, out.x1 - 0.004, 0, ym - 0.155, Math.min(turn - dz * 0.05, turn - dz * 0.004), Math.max(turn - dz * 0.05, turn - dz * 0.004), B);
          }
          // the string of each half flight, down the gap between the two: through the gap the floor below showed as a
          // strip of boards beside the steps ("bugg floor")
          for (const [f, y0, y1, x] of [[out, ya, ym, out.x1 + 0.031], [back, ym, yb, back.x0 - 0.031]] as [Stairs, number, number, number][]) {
            const L = f.top - f.foot, fd = Math.sign(L), tilt = Math.atan2(y1 - y0, Math.abs(L)), len = Math.hypot(y1 - y0, L);
            this.box('concrete', -0.028, 0.028, -0.15, 0.2, -len / 2 + 0.02, len / 2 - 0.13, this.tile('concrete'), B.clone().multiply(new THREE.Matrix4().makeTranslation(x, (y0 + y1) / 2, (f.foot + f.top) / 2)).multiply(new THREE.Matrix4().makeRotationX(-fd * tilt)));
          }
          // a rail down the middle for each half flight, on its own side of the gap
          this.rail(B, out.x1 + 0.02, wl.land, out.x1 + 0.02, turn, ya, ym, 'steel');
          this.rail(B, back.x0 - 0.02, turn, back.x0 - 0.02, wl.land, ym, yb, 'steel');
        }
        // At the head of the well nothing goes on up: the side the next flight would have left by is open over
        // the one below, and is railed off.
        const headY = n <= ups.length ? storeyY[n] : roofY;
        this.rail(B, wl.x0, wl.land, xm, wl.land, headY, headY, 'steel');
      }

      // What its face has on it (see Dress): a band round it at every floor and under the wall round its roof, and
      // piers up it. The back of each lies a little way into the wall, and each stands out a different distance from
      // every other, so that where two cross neither's face lies in the other's.
      const dr = bp.dress;
      if (dr) {
        const topY = roofY + (deck?.parapet ?? 0);
        // (`storey`: the floor whose walls it runs along the top of: not on a side that is not built, nor where
        // another part of the building stands against that floor; nor across a way left open in the wall round the roof)
        const storeys = [bp.walls, ...ups.map((l) => l.walls)];
        const round = (key: MatKey, y0: number, y1: number, out: number, storey: number | null) => {
          const cut = (side: Side): [number, number][] => (storey === null ? (deck?.open ?? []).filter((o) => o.side === side).map((o): [number, number] => [o.a, o.b]) : storeys[storey].find((q) => q.side === side)?.covered ?? []);
          if (!joined.has('front')) for (const [a, b] of spans(-hw - out, hw + out, cut('front'))) addBox(key, a, b, y0, y1, hd - 0.014, hd + out, B, false);
          if (!joined.has('back')) for (const [a, b] of spans(-hw - out, hw + out, cut('back'))) addBox(key, a, b, y0, y1, -hd - out, -hd + 0.014, B, false);
          if (!joined.has('left')) for (const [a, b] of spans(-hd - 0.002, hd + 0.002, cut('left'))) addBox(key, -hw - out, -hw + 0.014, y0, y1, a, b, B, false);
          if (!joined.has('right')) for (const [a, b] of spans(-hd - 0.002, hd + 0.002, cut('right'))) addBox(key, hw - 0.014, hw + out, y0, y1, a, b, B, false);
        };
        if (dr.bands) {
          for (let k = 1; k < storeyY.length; k++) round(dr.bands, storeyY[k] - SLAB - 0.04, storeyY[k] + 0.05, 0.062, k - 1);
          round(dr.bands, roofY - SLAB - 0.04, roofY + 0.05, 0.062, ups.length);
          if (deck) round(dr.bands, topY - 0.24, topY - 0.03, 0.088, null);
        }
        if (dr.piers) {
          const y0 = (dr.plinth?.h ?? 0.26) - 0.012, y1 = topY - 0.03, half = dr.piers.w / 2, out = 0.075, key = dr.piers.key;
          for (const x of dr.piers.front ?? []) addBox(key, x - half, x + half, y0, y1, hd + 0.003, hd + out, B, false);
          for (const x of dr.piers.back ?? []) addBox(key, x - half, x + half, y0, y1, -hd - out, -hd - 0.003, B, false);
          for (const z of dr.piers.left ?? []) addBox(key, -hw - out, -hw - 0.003, y0, y1, z - half, z + half, B, false);
          for (const z of dr.piers.right ?? []) addBox(key, hw + 0.003, hw + out, y0, y1, z - half, z + half, B, false);
        }
      }

      if (deck) {
        // the wall round the roof's edge: the outside walls carried on up, and a coping on them
        const p0 = roofY, p1 = roofY + deck.parapet;
        // (not on a side that is not built: the roof runs on there; and not across a way left open. The coping
        // overhangs at the building's corners and stops flush at an opening; a side's stops short of the front's
        // and the back's, so that the tops of two never lie in one plane over one another.)
        const gaps = (side: Side) => (deck.open ?? []).filter((o) => o.side === side).map((o): [number, number] => [o.a, o.b]);
        for (const [side, za, zb] of [['front', hd - T, hd], ['back', -hd, -hd + T]] as [Side, number, number][]) {
          if (joined.has(side)) continue;
          for (const [a, b] of spans(-hw, hw, gaps(side))) {
            addBox(bp.ext, a, b, p0, p1, za, zb, B);
            addBox(bp.dress?.cope ?? 'concrete', a - (a === -hw ? 0.05 : 0), b + (b === hw ? 0.05 : 0), p1, p1 + 0.07, za - 0.05, zb + 0.05, B, false);
          }
        }
        const zlo = joined.has('back') ? -hd : -hd + T, zhi = joined.has('front') ? hd : hd - T;
        for (const [side, xa, xb] of [['left', -hw, -hw + T], ['right', hw - T, hw]] as [Side, number, number][]) {
          if (joined.has(side)) continue;
          for (const [a, b] of spans(zlo, zhi, gaps(side))) {
            addBox(bp.ext, xa, xb, p0, p1, a, b, B);
            addBox(bp.dress?.cope ?? 'concrete', xa - 0.05, xb + 0.05, p1, p1 + 0.07, a === zlo && !joined.has('back') ? a + 0.05 : a, b === zhi && !joined.has('front') ? b - 0.05 : b, B, false);
          }
        }
        // what stands over each stair, and its roof
        raise(deck.walls, roofY, deck.h, deck.h);
        for (const r of deck.roofs) addBox('concrete', r.x0 - 0.18, r.x1 + 0.18, roofY + deck.h, roofY + deck.h + 0.16, r.z0 - 0.18, r.z1 + 0.18, B);
        for (const b of deck.boxes) addBox(b.key, b.x0, b.x1, roofY + b.y0, roofY + b.y1, b.z0, b.z1, B, !b.soft);
      }

      // Stairs of steel outside (see Escape). In a frame of its own: z along the wall the way the flights run
      // from the doors, x across it (out from the wall is x times `o`), the floor of the building at y = 0. Two
      // lanes, the inner against the wall. From each landing the way down leaves by the outer lane, turns on a
      // landing half way, and comes back by the inner to the landing below, under the flight it left by.
      for (const es of bp.escapes ?? []) {
        const along = es.side === 'left' || es.side === 'right';
        // (the middle of the doors, on the wall's outer face)
        const at = new THREE.Vector3(es.side === 'left' ? -hw : es.side === 'right' ? hw : es.at, 0, es.side === 'front' ? hd : es.side === 'back' ? -hd : es.at);
        const turn = along ? (es.dir > 0 ? 0 : Math.PI) : es.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        // (which way x is out: the frame's x, turned so, is +x of the building at 0, -z at a quarter turn, ...)
        const fx = new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn)), outV = new THREE.Vector3(es.side === 'left' ? -1 : es.side === 'right' ? 1 : 0, 0, es.side === 'front' ? 1 : es.side === 'back' ? -1 : 0);
        const o = Math.sign(fx.dot(outV)) || 1;
        const E = B.clone().multiply(new THREE.Matrix4().makeTranslation(at.x, 0, at.z)).multiply(new THREE.Matrix4().makeRotationY(turn));
        const lane = (k: 0 | 1): [number, number] => (o > 0 ? [0.04 + k * 0.99, 0.99 + k * 0.99] : [-0.99 - k * 0.99, -0.04 - k * 0.99]);
        const X0 = o > 0 ? 0.04 : -1.98, X1 = o > 0 ? 1.98 : -0.04, far = o > 0 ? X1 : X0, DOOR = 0.85, RUN = 2.4, TURN = 1.0, GROUND = -0.1;
        // the heights it stops at, from the ground up: the ground, each floor with a door, the roof
        const stops = [GROUND, ...storeyY.slice(1, 1 + es.floors), ...(es.roof ? [roofY] : [])];
        const plate = (z0: number, z1: number, y: number) => {
          addBox('steel', X0, X1, y - 0.05, y, z0, z1, E);
          // (a channel under its outer edge and its two ends)
          addBox('steel', far - 0.03, far + 0.03, y - 0.16, y - 0.05, z0, z1, E, false);
        };
        for (let k = 1; k < stops.length; k++) {
          const lower = stops[k - 1], upper = stops[k], mid = (lower + upper) / 2;
          plate(-DOOR, DOOR, upper);
          plate(DOOR + RUN, DOOR + RUN + TURN, mid);
          const [a0, a1] = lane(0), [b0, b1] = lane(1);
          this.flight(E, plot.id, { x0: b0, x1: b1, foot: DOOR + RUN, top: DOOR }, mid, upper, undefined, 'steel');
          this.flight(E, plot.id, { x0: a0, x1: a1, foot: DOOR, top: DOOR + RUN }, lower, mid, undefined, 'steel');
          // rails: round the landing at the doors (not the side the flights are on), down the outside of the upper
          // flight and between it and the lower, round the landing half way
          this.rail(E, far, -DOOR, far, DOOR, upper, upper, 'steel');
          // (begun a hand's breadth off the wall: its first post stood in the band round the building at that floor)
          this.rail(E, o > 0 ? X0 + 0.07 : X0, -DOOR, o > 0 ? X1 : X1 - 0.07, -DOOR, upper, upper, 'steel');
          this.rail(E, far, DOOR, far, DOOR + RUN, upper, mid, 'steel');
          this.rail(E, (o > 0 ? a1 : a0) + o * 0.005, DOOR, (o > 0 ? a1 : a0) + o * 0.005, DOOR + RUN, upper, mid, 'steel');
          this.rail(E, far, DOOR + RUN, far, DOOR + RUN + TURN, mid, mid, 'steel');
          this.rail(E, o > 0 ? X0 + 0.07 : X0, DOOR + RUN + TURN, o > 0 ? X1 : X1 - 0.07, DOOR + RUN + TURN, mid, mid, 'steel');
        }
        // what it stands on: posts from the ground to the rail of the highest landing, at its outer corners
        const topY = stops[stops.length - 1] + 0.93;
        for (const z of [-DOOR, DOOR, DOOR + RUN, DOOR + RUN + TURN]) addBox('steel', far - 0.04, far + 0.04, -0.5, z > DOOR ? topY - (stops[stops.length - 1] - stops[stops.length - 2]) / 2 : topY, z - 0.04, z + 0.04, E);
        // (a hair out: in the plane of the concrete the wall stands on, its foot flickered)
        const near = (o > 0 ? X0 : X1) + o * 0.008;
        addBox('steel', near - 0.04, near + 0.04, -0.5, topY - (stops[stops.length - 1] - stops[stops.length - 2]) / 2, DOOR + RUN + TURN - 0.04, DOOR + RUN + TURN + 0.04, E);
      }
    }

    // a ladder up the outside of a wall to its roof (the owner, 2026-12-28: "items on roof but no roof access? is there a ladder here?")
    if (bp.ladders?.length) {
      const roof = plot.floorY + h + SLAB + (bp.levels ?? []).reduce((s, l) => s + l.h + SLAB, 0), iron = new Laid(this.tile('steel'));
      for (const l of bp.ladders) {
        const line = roofLadder(plot, [hw, hd], l, roof, (x, z) => heightAt(this.world.heights, x, z));
        ironLadder(iron, line, (y) => (l.out ?? 0.2) - leant(line, y), { splay: 0.46 });
        this.ladders.push(line);
      }
      this.push('steel', iron.made());
    }

    // bars, counters, plinths: plain shapes on a floor. (Of every building: until 2026-12-27 only those of several floors with
    // a flat roof had theirs made, and the shop's and the tavern's counters and the log houses' porches were never there)
    for (const fl of bp.fittings ?? []) {
      for (const f of fl.list) {
        const y = storeyY[fl.level] ?? (fl.level && bp.upper ? h + SLAB : 0);
        if (f.glass) this.box('glass', f.x0, f.x1, y + f.y0, y + f.y1, f.z0, f.z1, 1, B);
        else if (!f.bare) addBox(f.key, f.x0, f.x1, y + f.y0, y + f.y1, f.z0, f.z1, B, !f.soft);
        if (f.glass || f.bare) this.collider((f.x1 - f.x0) / 2, (f.y1 - f.y0) / 2, Math.max(0.04, (f.z1 - f.z0) / 2), B.clone().multiply(new THREE.Matrix4().makeTranslation((f.x0 + f.x1) / 2, y + (f.y0 + f.y1) / 2, (f.z0 + f.z1) / 2)), f.bare ? 'concrete' : 'glass', f.bare ? undefined : GLASS_GROUPS);
      }
    }

    // (a building of one or two floors in a dress of its own: piers up its face and a band under its roof, as the big
    // ones have. Said of the cathedral and never drawn till 2026-10-23, the owner: "the church is missing character")
    if (!bp.levels && bp.dress && (bp.dress.piers || bp.dress.bands)) {
      const dr = bp.dress, y0 = (dr.plinth?.h ?? 0.26) - 0.012, out = 0.075;
      if (dr.piers) {
        const half = dr.piers.w / 2, key = dr.piers.key;
        for (const x of dr.piers.front ?? []) addBox(key, x - half, x + half, y0, H - 0.03, hd + 0.003, hd + out, B, false);
        for (const x of dr.piers.back ?? []) addBox(key, x - half, x + half, y0, H - 0.03, -hd - out, -hd - 0.003, B, false);
        for (const z of dr.piers.left ?? []) addBox(key, -hw - out, -hw - 0.003, y0, H - 0.03, z - half, z + half, B, false);
        for (const z of dr.piers.right ?? []) addBox(key, hw + 0.003, hw + out, y0, H - 0.03, z - half, z + half, B, false);
      }
      if (dr.bands) {
        // (proud of the piers, so that no face of the one lies in a face of the other)
        const at = [H - 0.42, ...(bp.upper ? [h + SLAB / 2 - 0.16] : [])], o2 = out + 0.03;
        for (const ya of at) {
          const yb = ya + (ya === at[0] ? 0.412 : 0.32);
          if (!joined.has('front')) addBox(dr.bands, -hw - o2, hw + o2, ya, yb, hd - 0.014, hd + o2, B, false);
          if (!joined.has('back')) addBox(dr.bands, -hw - o2, hw + o2, ya, yb, -hd - o2, -hd + 0.014, B, false);
          if (!joined.has('left')) addBox(dr.bands, -hw - o2, -hw + 0.014, ya, yb, -hd - 0.002, hd + 0.002, B, false);
          if (!joined.has('right')) addBox(dr.bands, hw - 0.014, hw + o2, ya, yb, -hd - 0.002, hd + 0.002, B, false);
        }
      }
    }

    // --- the floor above, and the stairs to it
    if (bp.upper && bp.stairs) {
      const up = bp.upper, st = bp.stairs;
      const y1 = h + SLAB;
      const zmin = Math.min(st.top, st.foot), zmax = Math.max(st.top, st.foot), dz = Math.sign(st.top - st.foot);
      // the floor between the two: all of it but the well the stairs come up through
      // (and under it, in the room below, a ceiling: its boards' own underside was a sauna's)
      const under: MatKey = /^(planks|boards_)/.test(bp.ext) ? 'planks' : 'ceiling';
      const slab = (xa: number, xb: number, za: number, zb: number) => {
        if (xb - xa <= 0.02 || zb - za <= 0.02) return;
        this.box(up.floor, xa, xb, h + 0.045, y1, za, zb, this.tile(up.floor), B);
        this.box(under, xa, xb, h, h + 0.045, za, zb, this.tile(under), B);
        this.collider((xb - xa) / 2, (y1 - h) / 2, (zb - za) / 2, B.clone().multiply(new THREE.Matrix4().makeTranslation((xa + xb) / 2, (h + y1) / 2, (za + zb) / 2)), surf(up.floor));
      };
      const x0i = -hw + T, x1i = hw - T, z0i = -hd + T, z1i = hd - T;
      slab(x0i, st.x0, z0i, z1i);
      slab(st.x1, x1i, z0i, z1i);
      slab(st.x0, st.x1, z0i, zmin);
      slab(st.x0, st.x1, zmax, z1i);
      const L = zmax - zmin, xc = (st.x0 + st.x1) / 2;
      // (which side of it is open to the room: the one further from a wall. Until 2026-10-19 a flight a hand short of
      // the right-hand wall, the merchant's and the two-floor log house's, was taken for one against the left: its side
      // to the room stood open on the hollow under the steps with no rail, and its way off the head was through the
      // wall. The owner: "new buildings are missing panels on the stairs in the trader town and nearby")
      const open = hw - T - st.x1 < st.x0 + hw - T ? st.x0 : st.x1, away = open === st.x0 ? -1 : 1;
      // (off the head of them: onto the landing and round the end of the rail, into the room)
      const { rise, run } = this.flight(B, plot.id, st, 0, y1, [open + away * 0.8, st.top + dz * 0.6]);
      // under it the space is boarded in: solid to everything
      for (let k = 1; k < 4; k++) {
        const za = st.foot + dz * (k / 4) * L, zb = st.foot + dz * ((k + 1) / 4) * L;
        const top = (k / 4) * y1 - 0.12;
        this.collider((st.x1 - st.x0) / 2 - 0.02, top / 2, Math.abs(zb - za) / 2, B.clone().multiply(new THREE.Matrix4().makeTranslation(xc, top / 2, (za + zb) / 2)), 'wood');
      }
      // (boarded up both sides: the room's, and the wall's, where a gap to the wall showed the hollow as well)
      // (their boards 2 cm thick each way of the flight's side, and a hair more: in the plane of the skirting beside them they flickered)
      for (const side of [st.x0, st.x1]) this.push('planks', wedgeGeo(L, y1 - rise, 0.056, this.tile('planks'), B.clone().multiply(new THREE.Matrix4().makeTranslation(side, 0, st.foot)).multiply(new THREE.Matrix4().makeRotationY(dz < 0 ? Math.PI : 0))));
      // and its tall end, under the head of the flight, is boarded too: from behind, the
      // backs of the steps were seen, and the hollow under them
      this.box('planks', st.x0, st.x1, 0, h, Math.min(st.top, st.top + dz * 0.04), Math.max(st.top, st.top + dz * 0.04), this.tile('planks'), B);
      // rails: up the open side of the flight, and round the well on the floor above
      this.rail(B, open + away * 0.035, st.foot, open + away * 0.035, st.top, rise, y1);
      // (a hand's breadth short of the head of the rail that comes up the flight: the two bars ended in one another)
      this.rail(B, open + away * 0.035, st.foot + dz * run, open + away * 0.035, st.top - dz * 0.09, y1, y1);
      this.rail(B, st.x0, st.foot + dz * run, st.x1, st.foot + dz * run, y1, y1);
      raise(up.walls, y1, up.h);
    }

    // --- what makes the outside of it a place somebody built
    const lived = plot.type === 'house_small' || plot.type === 'house_brick' || plot.type === 'house_two' || plot.type === 'cabin';
    const at = new THREE.Vector3();
    const pitch = bp.shell ? bp.shell.ridge - H : bp.roofType === 'gable' ? d * (plot.type === 'barn' ? 0.36 : 0.32) : bp.roofType === 'shed' ? 0.55 : 0, lean = Math.atan2(pitch, bp.roofType === 'gable' ? hd : d);
    // (where a gable stands against a neighbour's, a row's houses wall to wall as Pokrov's lanes are, the roof stops
    // at it: 0.45 m out each, two roofs went through each other where houses stood 0.2 m apart. The owner,
    // 2026-10-23: "the buildings to the south east of pokrov are clipping into each other")
    const kt = plot.type, against: [boolean, boolean] = isKam(kt) ? [kamAgainst(kt, 'left') > H - 0.3, kamAgainst(kt, 'right') > H - 0.3] : this.abuts(plot), over: [number, number] = bp.roofType === 'gable' ? [against[0] ? 0.04 : 0.45, against[1] ? 0.04 : 0.45] : bp.roofType === 'shed' ? [0.3, 0.3] : [0.25, 0.25];
    /** what stands proud of its walls and roof is told this much of it (src/world/house/parts.ts) */
    const job: HouseJob = {
      type: plot.type, seed: Math.abs(plot.seed), ext: bp.ext, roof: bp.roof, roofType: bp.roofType, w, d, H, rise: pitch, ang: lean,
      slope: bp.roofType === 'gable' ? hd / Math.cos(lean) + 0.45 : d / Math.cos(lean) + 0.35, over, against, deck: bp.levels && bp.deck ? roofY : null, rim: { h: bp.deck?.parapet ?? 0, open: bp.deck?.open ?? [] }, holes,
      heads: bp.levels ? [...(bp.deck?.roofs ?? []), ...(bp.wells ?? []).filter((q) => (q.upTo ?? 99) > bp.levels!.length).map((q) => ({ x0: q.x0, x1: q.x1, z0: Math.min(q.land, q.far), z1: Math.max(q.land, q.far) }))] : [],
      storeys: bp.levels ? storeyY.slice() : bp.upper ? [0, h + SLAB] : [0], sides: (['front', 'back', 'left', 'right'] as const).filter((q) => !joined.has(q)),
      dressed: !!bp.dress, frames: FR, lived: homely,
      ground: (x, z) => { at.set(x, 0, z).applyMatrix4(B); return Math.max(heightAt(this.world.heights, at.x, at.z), benchAt(at.x, at.z)) - at.y; },
      tile: (key) => this.tile(key),
      solid: (key, x0, x1, y0, y1, z0, z1, frame) => addBox(key, x0, x1, y0, y1, z0, z1, frame ? B.clone().multiply(frame) : B, false),
      part: (p) => { worn.push(p); },
    };
    // (dice of its own: nothing here may take a throw from the ones the yard is laid out with)
    const rq = new RNG(plot.seed ^ 0x51ed5);
    for (const o of outside) {
      // a step at each door, a hand's breadth deep, or down to the ground under it where that lies lower: a town's
      // floors stand 0.3 m over its pad, and every step there stood 16 cm in the air (the owner, 2026-10-19: "the front
      // step fo the houses, and the wooden shack are floating still"). Not past STEP_DOWN: that is a deck's or a pier's.
      let foot = -0.14;
      for (const x of [o.a - 0.22, (o.a + o.b) / 2, o.b + 0.22]) for (const z of [T / 2, T / 2 + 0.72]) {
        at.set(x, 0, z).applyMatrix4(o.F);
        foot = Math.min(foot, Math.max(heightAt(this.world.heights, at.x, at.z), benchAt(at.x, at.z)) - at.y - 0.03);
      }
      const stairs = plot.under !== undefined && foot < -STEP_DOWN;
      // (and from a door the ground has fallen away from, real stairs down to it, the way there is room for them)
      const spot = (x: number, z: number) => at.set(x, 0, z).applyMatrix4(o.F), ground = (x: number, z: number) => { spot(x, z); return Math.max(heightAt(this.world.heights, at.x, at.z), benchAt(at.x, at.z)) - at.y; };
      const down = stairs ? wayDown(o.a, o.b, foot, ground, (x, z) => { spot(x, z); return this.within(at.x, at.z, plot); }) : null;
      if (down && down.way !== 'out') {
        alongWall(o.a, o.b, down, foot, ground, (x0, x1, y0, y1, z0, z1) => addBox('concrete', x0, x1, y0, y1, z0, z1, o.F), (xa, za, xb, zb, ya, yb) => this.rail(o.F, xa, za, xb, zb, ya, yb, 'steel'));
        continue;
      }
      addBox('concrete', o.a - 0.22, o.b + 0.22, foot < -STEP_DOWN && !stairs ? -0.14 : foot, -0.012, T / 2 - 0.03, T / 2 + 0.72, o.F, stairs);
      if (stairs) for (let k = 0, top = -0.25; top > foot; k++, top -= RISE) addBox('concrete', o.a - 0.22, o.b + 0.22, foot, top, T / 2 + 0.72 + k * TREAD, T / 2 + 0.72 + (k + 1) * TREAD, o.F);
      // (not a shop's: its board hangs there)
      if (!o.front || !(lived || plot.type === 'clinic')) continue;
      // and over the front one a little roof on two brackets
      if (ours) canopy(job, BI.clone().multiply(o.F).multiply(new THREE.Matrix4().makeTranslation((o.a + o.b) / 2, 0, T / 2)), o.b - o.a, FR);
    }
    if (ours && !bp.dress && homely && rq.chance(0.6)) {
      // shutters, hung open either side of each window that has the wall for them
      const paint: MatKey = FR === 'frame_white' ? (rq.chance(0.5) ? 'frame_blue' : 'frame_green') : FR;
      for (const p of panes) {
        const wide = Math.min(0.46, (p.b - p.a) / 2) + 0.16;
        if (p.a - wide < 0.12 || p.b + wide > p.L - 0.12 || outside.some((q) => q.F === p.F && q.a - 0.14 < p.b + wide && q.b + 0.14 > p.a - wide) || panes.some((q) => q !== p && q.F === p.F && q.a < p.b + wide * 2 && q.b > p.a - wide * 2)) continue;
        shutters(job, BI.clone().multiply(p.F).multiply(new THREE.Matrix4().makeTranslation((p.a + p.b) / 2, p.bottom, T / 2)), p.b - p.a, p.top - p.bottom, logs ? 0.13 : /^(planks|boards_)/.test(bp.ext) ? 0.05 : 0.006, paint, roll);
      }
    }
    if (ours) {
      const sides = outsideWalls(job);
      if (isKam(plot.type)) kamDress(job, sides, B);
      if (isCity(plot.type)) cityDress(job, sides, B);
      roofing(job);
      // (indoors: a home and a public building have mouldings, a barn and a shed bare walls)
      const fine = homely || !!bp.dress || (ours && /^(clinic|store|police|guardpost|barracks|works_office|flats|zavod_flats)$/.test(plot.type));
      // (a beam stops at the hole a stair comes up through)
      const up = [...(bp.wells ?? []).map((q) => ({ x0: q.x0, x1: q.x1, z0: Math.min(q.land, q.far), z1: Math.max(q.land, q.far), to: storeyY[Math.min(q.upTo ?? 99, storeyY.length)] ?? roofY })), ...(bp.upper && bp.stairs ? [{ x0: bp.stairs.x0, x1: bp.stairs.x1, z0: Math.min(bp.stairs.top, bp.stairs.foot), z1: Math.max(bp.stairs.top, bp.stairs.foot), to: h + SLAB }] : [])];
      insides(job, faces, fine ? FR : 'trim', !fine ? null : wooden ? FR : 'ceiling', floors.filter((q) => !bp.deck || q.y < roofY - 0.1).map((q) => ({ y: q.y, h: q.h, holes: up.filter((o) => q.y < o.to - 0.5) })), homely && wooden);
      greatRooms(job, faces, floors, (bp.wells ?? []).map((q) => [q.x0, q.x1]));
      flues(job, storeys);
      litter(job, faces, [...(bp.wells ?? []).map((q) => ({ x0: q.x0, x1: q.x1, z0: Math.min(q.land, q.far), z1: Math.max(q.land, q.far) })), ...(bp.stairs ? [{ x0: bp.stairs.x0, x1: bp.stairs.x1, z0: Math.min(bp.stairs.top, bp.stairs.foot), z1: Math.max(bp.stairs.top, bp.stairs.foot) }] : [])], wooden, !fine);
      const beams = homely && wooden ? Math.max(2, Math.round((w - 0.4) / 1.25)) : 0;
      hang(job, sides, bp.levels ? [] : floors.map((q) => ({ y: q.y, h: q.h, list: q.rooms.list, beams })), (kind, x, y, z, rot, scale, far) => {
        at.set(x, y, z).applyMatrix4(B);
        hungThings.push({ kind, x: at.x, y: at.y, z: at.z, rot: rot + plot.rot, scale, far });
      }, roll);
      this.parts.house(B, worn);
    }

    // (its boards hang clear of what stands out of the wall over a door: bricks on end, a band)
    const proudest = ours && /brick/.test(bp.ext) ? 0.085 : 0.05;
    if (bp.sign) this.signs.push({ m: B.clone().multiply(new THREE.Matrix4().makeTranslation(bp.sign.x, bp.sign.y, hd + proudest + (bp.sign.out ?? 0))), text: bp.sign.text, sub: bp.sign.sub, board: bp.sign.board, ink: bp.sign.ink, size: bp.sign.size });
    if (plot.type === 'police') {
      this.signs.push({ m: B.clone().multiply(new THREE.Matrix4().makeTranslation(0, 2.55, hd + proudest)), text: 'ПОЛИЦИЯ', sub: 'POLICE' });
    }
    // (a clinic's board is white with a red cross's red on it, beside its porch; a shop's is green, over its door)
    if (plot.type === 'clinic') this.signs.push({ m: B.clone().multiply(new THREE.Matrix4().makeTranslation(-0.5, 2.1, hd + proudest + 0.05)), text: 'МЕДПУНКТ', sub: 'CLINIC', board: '#e4e0d4', ink: '#8c1f1f' });
    if (plot.type === 'store') this.signs.push({ m: B.clone().multiply(new THREE.Matrix4().makeTranslation(0, 2.64, hd + 0.13)), text: 'МАГАЗИН', sub: 'SHOP', board: '#2f4a33', ink: '#e8ebf0' });

    // roofs
    if (bp.whole) {
      // (the model's)
    } else if (bp.shell) {
      // What stops a body and a shot, where the model's roof had it: a slab under each slope, and the two ends under them.
      const { ridge, eave, out } = bp.shell;
      const ang = Math.atan2(ridge - eave, out), len = Math.hypot(out, ridge - eave);
      for (const s of [1, -1]) {
        const R = B.clone().multiply(new THREE.Matrix4().makeTranslation(0, ridge, 0)).multiply(new THREE.Matrix4().makeRotationX(s * ang));
        this.collider(hw + 0.78, 0.06, len / 2, R.multiply(new THREE.Matrix4().makeTranslation(0, -0.06, (s * len) / 2)), 'metal');
      }
      for (const sx of [1, -1]) this.collider(T / 2, (ridge - H) / 4, hd * 0.7, B.clone().multiply(new THREE.Matrix4().makeTranslation(sx * (hw - T / 2), H + (ridge - H) / 4, 0)), 'plaster');
      if (bp.shell.model) this.shells.push({ model: bp.shell.model, m: B.clone().multiply(new THREE.Matrix4().makeTranslation(0, -bp.shell.lift, 0)) });
    }
    if (bp.roofType === 'gable' && !bp.whole && !bp.shell?.model) {
      const rise = pitch, ang = lean, [ohL, ohR] = over, slopeLen = job.slope;
      for (const s of [1, -1]) {
        const R = B.clone()
          .multiply(new THREE.Matrix4().makeTranslation(0, H + rise + 0.02, 0))
          .multiply(new THREE.Matrix4().makeRotationX(s * ang));
        const z0 = s > 0 ? 0 : -slopeLen, z1 = s > 0 ? slopeLen : 0;
        addBox(bp.roof, -hw - ohL, hw + ohR, 0, 0.1, z0, z1, R, !bp.shell);
      }
      // gable ends
      for (const sx of [1, -1]) {
        const G = B.clone().multiply(new THREE.Matrix4().makeTranslation(sx * (hw - T / 2), H, 0));
        this.face = { inv: G.clone().multiply(new THREE.Matrix4().makeRotationY((sx * Math.PI) / 2)).invert(), length: 0.01, height: 30, outer: true };
        this.push(bp.ext, prismGeo(hd, rise, T, this.tile(bp.ext), G, [-sx, hd - T, bp.upper ? bp.upper.h : h]));
        this.face = null;
      }
    } else if (bp.whole || bp.shell) {
      // (done)
    } else if (bp.roofType === 'shed') {
      // single pitch: highest over the door, falling to the back wall
      const rise = pitch, ang = lean;
      const R = B.clone()
        .multiply(new THREE.Matrix4().makeTranslation(0, h + rise, hd))
        .multiply(new THREE.Matrix4().makeRotationX(-ang));
      addBox(bp.roof, -hw - 0.3, hw + 0.3, 0, 0.08, -(d / Math.cos(ang) + 0.35), 0.35, R);
      // the front wall carries on up to the high edge of the roof
      addBox(bp.ext, -hw, hw, h, h + rise, hd - T, hd, B, false);
      // and each side wall is closed by a wedge under the slope
      // (as far as the front wall and no further: run on to the front, its side lay in the end of that wall and the corner flickered)
      for (const sx of [1, -1]) {
        const G = B.clone().multiply(new THREE.Matrix4().makeTranslation(sx * (hw - T / 2), h, -hd));
        this.push(bp.ext, wedgeGeo(d - T, (rise * (d - T)) / d, T, this.tile(bp.ext), G));
      }
    } else if (!bp.levels) {
      addBox(bp.roof, -hw - 0.25, hw + 0.25, H, H + 0.22, -hd - 0.25, hd + 0.25, B);
      // (the rooms under it had the roof's own mouldy concrete over them: whitewashed, and no lower to a head by more than a finger's nail)
      if (ours && !/planks|concrete/.test(overhead)) addBox('ceiling', -hw + T, hw - T, H - 0.02, H + 0.01, -hd + T, hd - T, B, false);
    }

    // furniture: indoors, so it only has to be drawn from close by (through a window or the door).
    // A barn stands open at the front and shows its insides from further off.
    const indoorFar = plot.type === 'barn' || plot.type === 'garage' ? 95 : 46;
    const inst = (id: string, lx: number, lz: number, rot: number, scale = 1, y = 0, tip?: [number, number]) => {
      // (the sink's taps are at its model's side, where every plan has its back: each stood a quarter turn wrong, its bare
      // side to the room. The owner, 2026-12-28: "bad rotation". And 6 cm nearer its wall, as it is less deep that way)
      if (id === 'med_sink') (lx -= Math.sin(rot) * 0.06), (lz -= Math.cos(rot) * 0.06), (rot -= Math.PI / 2);
      const p = new THREE.Vector3(lx, y, lz).applyMatrix4(B), down = tip && { lean: [tip[0], tip[1], p.y + lies(assets.manifest.models[id], tip) * scale] as [number, number, number], tipped: true };
      // (a bed is seen from the far end of a ward: "some of the props in the hospital are floating like the hospital bed
      // tops", 2026-10-12, when its frame went out before its mattress did)
      this.world.props.push({ kind: id, x: p.x, y: p.y, z: p.z, rot: rot + plot.rot, scale, far: id === 'old_bed_frame' ? Math.max(indoorFar, 110) : indoorFar, ...down });
    };
    // what stands on a floor (whose own level is y0), and where things are found on it
    const stock = (furniture: Furn[], loot: [number, number, number][], y0: number, usage: Usage[] = bp.usage) => {
      for (const f of furniture) inst(f.id, f.x, f.z, f.rot, f.scale ?? 1, (f.y ?? 0) + y0, f.tip);
      // A rack: a place (or two, side by side) on each of its boards that is said to hold a thing, on the clear
      // part of the board. Kept by: they are let into the list after every other place on the map. (None at the
      // trading post, where nothing is left lying: see `his`.)
      for (const f of furniture) {
        const rack = RACKS[f.id];
        if (!rack || !f.on || his) continue;
        const c = Math.cos(f.rot), s = Math.sin(f.rot), seg = rack.half[0] / rack.places;
        for (const b of f.on) {
          for (let k = 0; k < rack.places; k++) {
            const ox = rack.mid[0] - rack.half[0] + (2 * k + 1) * seg, oz = rack.mid[1];
            const p = new THREE.Vector3(f.x + ox * c + oz * s, rack.boards[b] + 0.003 + (f.y ?? 0) + y0, f.z - ox * s + oz * c).applyMatrix4(B);
            this.racked.push({ x: p.x, y: p.y, z: p.z, usage, building: plot.id, floor: false, surf: { x: p.x, z: p.z, rot: f.rot + plot.rot, hx: seg, hz: rack.half[1], clear: rack.clear } });
          }
        }
      }

      // loot points: on the floor, or on the furniture surface underneath
      const local = (f: Furn, lx: number, lz: number): [number, number] => {
        const c = Math.cos(f.rot), s = Math.sin(f.rot);
        const dx = lx - f.x, dz = lz - f.z;
        return [c * dx - s * dz, s * dx + c * dz];
      };
      const bounds = (f: Furn) => {
        const e = assets.manifest.models[f.id];
        const k = f.scale ?? 1;
        return { hx: ((e.max[0] - e.min[0]) / 2) * k, hz: ((e.max[2] - e.min[2]) / 2) * k, top: e.max[1] * k };
      };
      const onFurniture = new Map<string, { f: Furn; ly: number; pts: [number, number][] }>();
      for (const [lx, ly, lz] of loot) {
        // (on the ground floor, or on one of the floors of a building that is a model's)
        if (ly < 0.1 || bp.whole?.floors.some((f) => Math.abs(ly - f) < 0.1)) {
          const p = new THREE.Vector3(lx, ly + y0, lz).applyMatrix4(B);
          this.lootPoints.push({ x: p.x, y: p.y, z: p.z, usage, building: plot.id, floor: true });
          continue;
        }
        const f = furniture.find((q) => {
          const [ox, oz] = local(q, lx, lz);
          const b = bounds(q);
          // (and on the floor the thing stands on: what is upstairs in a house that is a model's is not under what is said to lie upstairs)
          return Math.abs(ox) < b.hx + 0.12 && Math.abs(oz) < b.hz + 0.12 && ly > (q.y ?? 0) - 0.05 && ly < (q.y ?? 0) + 2.6;
        });
        if (!f || CRATE_KINDS.has(f.id)) continue;
        const key = `${furniture.indexOf(f)}:${ly}`;
        if (!onFurniture.has(key)) onFurniture.set(key, { f, ly, pts: [] });
        onFurniture.get(key)!.pts.push(local(f, lx, lz));
      }
      // several points on one surface share it side by side, so their items never overlap
      for (const { f, ly, pts } of onFurniture.values()) {
        const b = bounds(f);
        const [ix, iz] = SURFACE_INSET[f.id] ?? [0.05, 0.05];
        const HX = b.hx - ix, HZ = b.hz - iz;
        const along = HX >= HZ; // split along the longer side
        const L = along ? HX : HZ;
        pts.sort((p, q) => (along ? p[0] - q[0] : p[1] - q[1]));
        pts.forEach((_, i) => {
          const seg = L / pts.length;
          const centre = -L + (2 * i + 1) * seg;
          const ox = along ? centre : 0, oz = along ? 0 : centre;
          const c = Math.cos(f.rot), s = Math.sin(f.rot);
          const levels = SHELF_LEVELS[f.id];
          // (heights are from the floor the thing stands on: upstairs furniture said where it lay from the ground floor, and what was on it hung in the room below)
          const up = f.y ?? 0, lh = ly - up;
          const sy = levels ? levels.reduce((best, l) => (Math.abs(l - lh) < Math.abs(best - lh) ? l : best)) + 0.003 : lh;
          const p = new THREE.Vector3(f.x + ox * c + oz * s, (f.id === 'old_bed_frame' ? BED_TOP + 0.003 : TOP_SURFACE.has(f.id) ? b.top + 0.003 : sy) + up + y0, f.z - ox * s + oz * c).applyMatrix4(B);
          this.lootPoints.push({
            x: p.x, y: p.y, z: p.z, usage, building: plot.id, floor: false,
            surf: { x: p.x, z: p.z, rot: f.rot + plot.rot, hx: along ? seg : HX, hz: along ? HZ : seg, clear: SHELF_CLEARANCE[f.id] ?? 10 },
          });
        });
      }
    };
    // (at the trading post nothing is left lying for whoever walks in: what is there is the trader's, and is bought)
    // (his shop and his shed, that is: the bunkhouse along the yard is nobody's)
    const his = plot.type !== 'hut' && this.world.sites.some((st) => st.kind === 'market' && Math.hypot(st.x - plot.x, st.z - plot.z) < 40);
    stock(bp.furniture, his ? [] : bp.loot, 0);
    // (and under the gas, more: see UNDER_GAS)
    const more = UNDER_GAS[plot.type];
    if (more && this.gassed(plot)) {
      stock(more.furniture, [], 0);
      for (const [lx, lz] of more.floor ?? []) {
        const p = new THREE.Vector3(lx, 0.02, lz).applyMatrix4(B);
        this.racked.push({ x: p.x, y: p.y, z: p.z, usage: bp.usage, building: plot.id, floor: true });
      }
    }
    if (bp.upper) stock(bp.upper.furniture, bp.upper.loot, h + SLAB);
    (bp.levels ?? []).forEach((l, k) => stock(l.furniture, l.loot, storeyY[k + 1], l.usage));
    if (bp.deck) {
      const firstUp = this.lootPoints.length;
      stock(bp.deck.furniture, bp.deck.loot, roofY, bp.deck.usage);
      // (the places on the roof that always hold a thing: each the nearest of the roof's places to where it is said to be)
      for (const k of bp.deck.keeps ?? []) {
        const at = new THREE.Vector3(k.x, roofY, k.z).applyMatrix4(B);
        const mine = this.lootPoints.slice(firstUp).filter((q) => !q.keeps);
        mine.sort((p, q) => Math.hypot(p.x - at.x, p.z - at.z) - Math.hypot(q.x - at.x, q.z - at.z));
        if (mine[0]) mine[0].keeps = k.id;
      }
    }

    // (and what people left on their tables and walls, now that it is known where on them things are found)
    if (ours) {
      const left: HousePart[] = [], holes = [...(bp.wells ?? []).map((q) => ({ x0: q.x0, x1: q.x1, z0: Math.min(q.land, q.far), z1: Math.max(q.land, q.far) })), ...(bp.stairs ? [{ x0: bp.stairs.x0, x1: bp.stairs.x1, z0: Math.min(bp.stairs.top, bp.stairs.foot), z1: Math.max(bp.stairs.top, bp.stairs.foot) }] : [])];
      homeThings({ job: { ...job, part: (p) => { left.push(p); } }, faces, floors, storeys, holes, points: this.lootPoints.slice(firstPoint), inverse: BI, put: (kind, x, y, z, rot, scale, far) => { at.set(x, y, z).applyMatrix4(B); hungThings.push({ kind, x: at.x, y: at.y, z: at.z, rot: rot + plot.rot, scale, far }); } });
      if (left.length) this.parts.house(B, left);
    }

    // where a weapon is always to be found: on the floor first (anything fits there)
    if (plot.arms) {
      const mine = this.lootPoints.slice(firstPoint);
      const pick = [...mine.filter((p) => p.floor), ...mine.filter((p) => !p.floor)].slice(0, plot.arms);
      for (const p of pick) p.arms = plot.type === 'police' || plot.type === 'police_hq' || plot.type === 'guardpost' || plot.type === 'blockhouse' || plot.type === 'barracks' || plot.type === 'tent' ? 'guns' : 'any';
    }

    // yard clutter
    for (let k = 0; k < (bp.threw ?? 0); k++) rng.next();
    const later = this.world.buildings.indexOf(plot) >= this.world.buildings.findIndex((o) => o.type === 'hospital');
    const yard = ['Barrel_01', 'barrel_03', 'wooden_crate_01', 'cardboard_box_01', 'metal_trash_can', 'old_tyre', 'trashbag', 'trashbag', 'cardboard_box_01'];
    // (Kamenka's yards are laid by hand: src/sim/kamenka-things.ts)
    const n = isKam(plot.type) ? 0 : plot.type === 'guardpost' || plot.type === 'blockhouse' ? 1 : rng.int(2, 5);
    const placed: THREE.Vector3[] = [];
    for (let i = 0; i < n; i++) {
      const side = rng.int(0, 3);
      let lx: number, lz: number;
      if (side === 0) { lx = rng.range(-hw, hw); lz = -hd - rng.range(0.5, 1.4); }
      else if (side === 1) { lx = -hw - rng.range(0.5, 1.4); lz = rng.range(-hd, hd); }
      else if (side === 2) { lx = hw + rng.range(0.5, 1.4); lz = rng.range(-hd, hd); }
      else { lx = rng.chance(0.5) ? -hw + 0.6 : hw - 0.6; lz = hd + rng.range(0.6, 1.4); }
      const p = new THREE.Vector3(lx, 0, lz).applyMatrix4(B);
      // (Round a building built since the hospital, which is every one that stands close to others or is one part
      // of several: not where another building stands, nor against its wall, nor on what already lies in the next
      // yard. The buildings before that are left to their dice: what lies round them lies where it has always lain.)
      if (later && (inPassages(p.x, p.z) || this.world.buildings.some((o) => {
        const dx = p.x - o.x, dz = p.z - o.z;
        if (o === plot || dx * dx + dz * dz > FARTHEST) return false;
        const [ow, od] = BUILDING_FOOTPRINT[o.type], oc = Math.cos(o.rot), os = Math.sin(o.rot);
        return Math.abs(dx * oc - dz * os) < ow / 2 + 0.7 && Math.abs(dx * os + dz * oc) < od / 2 + 0.7;
      }) || this.world.props.some((q) => Math.abs(q.x - p.x) < 1.5 && Math.abs(q.z - p.z) < 1.5 && !q.far && Math.hypot(q.x - p.x, q.z - p.z) < 1.5))) continue;
      // never two things in the one spot
      if (placed.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 1.15)) continue;
      placed.push(p);
      let kind = rng.pick(yard);
      // one can per placement (the source file has a clean and a rusty one)
      if (kind === 'metal_trash_can') {
        kind += rng.chance(0.5) ? '@0' : '@1';
        // (The cans are a pair, 1.8 m from end to end, and are turned any way: stood half a metre from a wall, one
        // of them was in it. They stand a full metre off, on the side they were on. No dice are thrown for this.)
        if (side === 0) lz = Math.min(lz, -hd - 1.05);
        else if (side === 1) lx = Math.min(lx, -hw - 1.05);
        else if (side === 2) lx = Math.max(lx, hw + 1.05);
        else lz = Math.max(lz, hd + 1.05);
        p.set(lx, 0, lz).applyMatrix4(B);
      }
      const gy = heightAt(this.world.heights, p.x, p.z) + (kind === 'old_tyre' ? 0.08 : 0);
      this.world.props.push({ kind, x: p.x, y: gy, z: p.z, rot: rng.range(0, Math.PI * 2), scale: 1 });
      if (kind === 'barrel_03') {
        // small things get left on top of a barrel (a water barrel: nothing is left on a
        // fuel drum, which may not be there in a minute)
        // (on its lid, which is let 3 cm down inside its rim: at the rim's height they hung over it)
        const top = assets.manifest.models[kind].max[1] - BARREL_LID;
        this.lootPoints.push({ x: p.x, y: gy + top + 0.003, z: p.z, usage: bp.usage, building: plot.id, floor: false, surf: { x: p.x, z: p.z, rot: 0, hx: 0.17, hz: 0.17, clear: 10 } });
      }
    }
    if ((plot.type === 'house_small' || plot.type === 'house_brick') && rng.chance(0.3)) {
      const p = new THREE.Vector3(hw + 2.6, 0, rng.range(-1, 1)).applyMatrix4(B);
      // (not parked on the bins)
      if (!placed.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 2.6)) this.world.props.push({ kind: 'covered_car', x: p.x, y: heightAt(this.world.heights, p.x, p.z), z: p.z, rot: plot.rot + rng.range(-0.15, 0.15), scale: 1 });
    }
    if (plot.type === 'cabin') {
      const p = new THREE.Vector3(-1.5, 0, hd + 3.2).applyMatrix4(B);
      this.world.props.push({ kind: 'stone_fire_pit', x: p.x, y: heightAt(this.world.heights, p.x, p.z), z: p.z, rot: 0, scale: 1 });
    }
  }

  /**
   * The stairs there are, for anything that has to find its way up or down by them: which
   * building, where each begins and ends, and a spot on the floor above that is clear of the
   * well and its rail (all in the world's space).
   */
  flights: { plot: string; foot: THREE.Vector3; head: THREE.Vector3; off: THREE.Vector3 }[] = [];

  /**
   * A flight of stairs from y0 up to y1: boards and risers to look at, and one slope to walk
   * on, laid along the fronts of the steps from a tread before the first to a tread short of
   * the last. A body goes up it as up a bank, with no step to catch its feet on; it stops
   * feet and nothing else.
   */
  private flight(B: THREE.Matrix4, plot: string, st: Stairs, y0: number, y1: number, off?: [number, number], key: MatKey = 'planks') {
    const up = y1 - y0, dz = Math.sign(st.top - st.foot), L = Math.abs(st.top - st.foot);
    const N = Math.round(up / 0.2), rise = up / N, run = L / N;
    const tile = this.tile(key);
    for (let i = 0; i < N; i++) {
      const za = st.foot + dz * i * run, zb = st.foot + dz * (i + 1) * run;
      // (each tread overhangs the one under it; the last does not overhang the floor it comes up to, whose top is its own)
      const last = i === N - 1;
      this.box(key, st.x0, st.x1, y0 + (i + 1) * rise - 0.045, y0 + (i + 1) * rise, Math.min(za, zb) - (last && dz < 0 ? 0 : 0.015), Math.max(za, zb) + (last && dz > 0 ? 0 : 0.015), tile, B);
      this.box(key, st.x0 + 0.02, st.x1 - 0.02, y0 + i * rise, y0 + (i + 1) * rise - 0.045, Math.min(za, za + dz * 0.025), Math.max(za, za + dz * 0.025), tile, B);
    }
    const tilt = Math.atan2(up, L), HALF = 0.04, xc = (st.x0 + st.x1) / 2;
    const ramp = new THREE.Matrix4()
      .makeTranslation(xc, y0 + up / 2 - HALF * Math.cos(tilt), (st.foot + st.top) / 2 - dz * run + dz * HALF * Math.sin(tilt))
      .multiply(new THREE.Matrix4().makeRotationX(-dz * tilt));
    this.collider((st.x1 - st.x0) / 2, HALF, Math.hypot(up, L) / 2, B.clone().multiply(ramp), 'wood', GLASS_GROUPS);
    // (and the last tread, level, from where the slope ends to the floor above: left open, whatever is found by looking straight down fell through it)
    this.collider((st.x1 - st.x0) / 2, HALF, run / 2 + 0.03, B.clone().multiply(new THREE.Matrix4().makeTranslation(xc, y1 - HALF, st.top - (dz * run) / 2)), 'wood', GLASS_GROUPS);
    const head = new THREE.Vector3(xc, y1, st.top + dz * 0.5).applyMatrix4(B);
    this.flights.push({ plot, foot: new THREE.Vector3(xc, y0, st.foot - dz * 0.7).applyMatrix4(B), head, off: off ? new THREE.Vector3(off[0], y1, off[1]).applyMatrix4(B) : head });
    return { rise, run };
  }

  /**
   * A rail from one point to another (level, or up a flight): posts and two bars, and a body
   * does not go through it or over it. (Nothing else is stopped: it is bars, and a bullet
   * goes between them. What stops a body stands straight up from the line of the rail,
   * whatever the slope: leant with the slope, as the bars are, the low end of it hung out
   * over the landing at the height of a head.)
   */
  private rail(B: THREE.Matrix4, xa: number, za: number, xb: number, zb: number, ya: number, yb: number, key: MatKey = 'trim') {
    const len = Math.hypot(xb - xa, zb - za, yb - ya), flat = Math.hypot(xb - xa, zb - za);
    const tile = this.tile(key);
    const turn = new THREE.Matrix4().makeRotationY(Math.atan2(xb - xa, zb - za));
    const bar = (up: number, half: number) => {
      const R = B.clone().multiply(new THREE.Matrix4().makeTranslation(xa, ya + up, za)).multiply(turn).multiply(new THREE.Matrix4().makeRotationX(-Math.atan2(yb - ya, flat)));
      this.box(key, -half, half, -half, half, 0, len, tile, R);
    };
    bar(0.93, 0.03);
    bar(0.47, 0.017);
    const posts = Math.max(1, Math.round(flat / 0.95));
    for (let k = 0; k <= posts; k++) {
      const u = k / posts;
      // (painted by where it stands in the building: where two rails meet, the post of each is there, and the two show as one)
      const px = xa + (xb - xa) * u, py = ya + (yb - ya) * u, pz = za + (zb - za) * u;
      this.box(key, px - 0.025, px + 0.025, py, py + 0.93, pz - 0.025, pz + 0.025, tile, B);
    }
    const tall = Math.abs(yb - ya) + 1;
    this.collider(0.03, tall / 2, flat / 2, B.clone().multiply(new THREE.Matrix4().makeTranslation((xa + xb) / 2, Math.min(ya, yb) + tall / 2, (za + zb) / 2)).multiply(turn), 'wood', GLASS_GROUPS);
  }

  /**
   * A watchtower: four legs, a flight up one side to a landing across the back, a second up
   * the other side to the platform, a boarded parapet round that and an iron roof over it.
   * From the top a rifle sees over every roof about it; and whoever is up there is seen
   * from everywhere.
   */
  private planTower(plot: BuildingPlot) {
    const B = new THREE.Matrix4().compose(new THREE.Vector3(plot.x, plot.floorY, plot.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), plot.rot), new THREE.Vector3(1, 1, 1));
    const first = this.lootPoints.length;
    const box = (key: MatKey, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, collide = true) => {
      this.box(key, x0, x1, y0, y1, z0, z1, this.tile(key), B);
      if (collide) this.collider((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2, B.clone().multiply(new THREE.Matrix4().makeTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)), key === 'roof_iron' ? 'metal' : 'wood');
    };
    // (E: half its width. IN, OUT: the near and far edges of a flight from the middle. F: how far along the side a flight runs either way.)
    const MID = 2.6, TOP = 5.2, ROOF = 7.5, E = 2.8, IN = 1.65, OUT = 2.65, F = 1.6, RIM = E - 0.11;
    // legs, and the beams that tie them
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box('planks', sx * E - 0.11, sx * E + 0.11, -0.7, ROOF, sz * E - 0.11, sz * E + 0.11);
    for (const y of [MID - 0.16, TOP - 0.3]) {
      for (const s of [-1, 1]) {
        box('planks', -E, E, y, y + 0.14, s * E - 0.06, s * E + 0.06, false);
        box('planks', s * E - 0.06, s * E + 0.06, y, y + 0.14, -E, E, false);
      }
    }
    // braces: a cross of boards between the legs, under the landing on three sides and above it on all four
    const brace = (xa: number, za: number, xb: number, zb: number, ya: number, yb: number) => {
      const flat = Math.hypot(xb - xa, zb - za), len = Math.hypot(flat, yb - ya);
      const R = B.clone()
        .multiply(new THREE.Matrix4().makeTranslation(xa, ya, za))
        .multiply(new THREE.Matrix4().makeRotationY(Math.atan2(xb - xa, zb - za)))
        .multiply(new THREE.Matrix4().makeRotationX(-Math.atan2(yb - ya, flat)));
      // (to one side of the line between the legs: the board that crosses it runs the other way and so lies to the other side, against it)
      this.box('planks', 0, 0.04, -0.06, 0.06, 0, len, this.tile('planks'), R);
    };
    for (const [y0, y1, front] of [[0.15, MID - 0.3, false], [MID + 0.1, TOP - 0.45, true]] as [number, number, boolean][]) {
      for (const s of [-1, 1]) {
        brace(s * E, -E, s * E, E, y0, y1);
        brace(s * E, E, s * E, -E, y0, y1);
        if (s < 0 || front) {
          brace(-E, s * E, E, s * E, y0, y1);
          brace(E, s * E, -E, s * E, y0, y1);
        }
      }
    }
    // up one side to the landing across the back, and up the other to the platform
    const a: Stairs = { x0: -OUT, x1: -IN, foot: F, top: -F }, b: Stairs = { x0: IN, x1: OUT, foot: -F, top: F };
    this.flight(B, plot.id, a, 0, MID);
    this.flight(B, plot.id, b, MID, TOP, [IN - 0.9, F + 0.6]);
    // the landing, railed on every side a body could go off it
    box('planks', -RIM, RIM, MID - 0.1, MID, -RIM, -F);
    this.rail(B, -RIM, -RIM, RIM, -RIM, MID, MID);
    this.rail(B, -IN, -F, IN, -F, MID, MID);
    this.rail(B, -RIM, -F, -RIM, -RIM, MID, MID);
    this.rail(B, RIM, -RIM, RIM, -F, MID, MID);
    // each flight between two rails
    this.rail(B, -RIM, F, -RIM, -F, 0.17, MID);
    this.rail(B, -IN + 0.035, F, -IN + 0.035, -F, 0.17, MID);
    this.rail(B, RIM, -F, RIM, F, MID + 0.17, TOP);
    this.rail(B, IN - 0.035, -F, IN - 0.035, F, MID + 0.17, TOP);
    // the platform: all of it but the well the second flight comes up through (which has a rail across its foot)
    box('planks', -E, b.x0, TOP - 0.14, TOP, -E, E);
    box('planks', b.x1, E, TOP - 0.14, TOP, -E, E);
    box('planks', b.x0, b.x1, TOP - 0.14, TOP, -E, b.foot);
    box('planks', b.x0, b.x1, TOP - 0.14, TOP, b.top - 0.02, E);
    this.rail(B, b.x0, b.foot, b.x1, b.foot, TOP, TOP);
    this.rail(B, IN - 0.035, -F, IN - 0.035, F - 0.35, TOP, TOP);
    // a parapet of boards, chest high, and a roof of iron on the legs
    for (const s of [-1, 1]) {
      box('planks_ext', -E, E, TOP, TOP + 1.05, s * E - 0.04, s * E + 0.04);
      box('planks_ext', s * E - 0.04, s * E + 0.04, TOP, TOP + 1.05, -E, E);
      box('trim', -E - 0.03, E + 0.03, TOP + 1.05, TOP + 1.1, s * E - 0.07, s * E + 0.07, false);
      box('trim', s * E - 0.07, s * E + 0.07, TOP + 1.05, TOP + 1.1, -E - 0.03, E + 0.03, false);
    }
    const R = B.clone().multiply(new THREE.Matrix4().makeTranslation(0, ROOF, 0)).multiply(new THREE.Matrix4().makeRotationX(0.09));
    this.box('roof_iron', -E - 0.45, E + 0.45, 0, 0.07, -E - 0.45, E + 0.45, this.tile('roof_iron'), R);
    this.collider(E + 0.45, 0.04, E + 0.45, R, 'metal');
    // what is kept up there: a case of arms, and whatever was left on the boards
    const at = (lx: number, ly: number, lz: number) => new THREE.Vector3(lx, ly, lz).applyMatrix4(B);
    const c = at(-1.9, TOP, -2.1);
    this.world.props.push({ kind: 'weapons_case', x: c.x, y: c.y, z: c.z, rot: plot.rot + Math.PI / 2, scale: 1 });
    for (const [lx, lz] of [[-0.2, -0.6], [-1.6, 1.4], [0.5, 2.0]]) {
      const p = at(lx, TOP + 0.02, lz);
      // (a hunting tower's a hunter's first: src/sim/watchtowers.ts)
      this.lootPoints.push({ x: p.x, y: p.y, z: p.z, usage: plot.id.startsWith('hunting_') ? ['Hunting', 'Military'] : ['Military'], building: plot.id, floor: true });
    }
    if (plot.arms) for (const p of this.lootPoints.slice(first, first + plot.arms)) p.arms = 'guns';
  }

  /** which of a building's gables (its own -x, +x) stand within a metre of a neighbour's side by side with it, turned as it is */
  private abutting: Map<string, [boolean, boolean]> | null = null;
  private abuts(plot: BuildingPlot): [boolean, boolean] {
    if (!this.abutting) {
      const list = this.world.buildings, map = new Map<string, [boolean, boolean]>();
      for (const a of list) {
        const [wa, da] = BUILDING_FOOTPRINT[a.type] ?? [0, 0], c = Math.cos(a.rot), s = Math.sin(a.rot), out: [boolean, boolean] = [false, false];
        for (const b of list) {
          if (b === a || Math.abs(b.x - a.x) > 30 || Math.abs(b.z - a.z) > 30 || Math.abs(Math.sin(b.rot - a.rot)) > 0.05) continue;
          const [wb, db] = BUILDING_FOOTPRINT[b.type] ?? [0, 0], dx = b.x - a.x, dz = b.z - a.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
          const gap = Math.abs(lx) - (wa + wb) / 2;
          if (Math.abs(lz) < (da + db) / 4 && gap > -0.1 && gap < 1) out[lx > 0 ? 1 : 0] = true;
        }
        map.set(a.id, out);
      }
      this.abutting = map;
    }
    return this.abutting.get(plot.id) ?? [false, false];
  }

  /** (`leaf`: it is a container's leaf, of the orange one (0) or the blue (1), and not a door of boards) */
  doorSpecs: { m: THREE.Matrix4; w: number; h: number; id: string; open: boolean; swing: number; leaf?: number; look?: number }[] = [];
  /** the doors plans were given since the map's were numbered: hung after every other (see Opening.added) */
  private addedDoors: Buildings['doorSpecs'] = [];
  /** sign boards to hang (police station): world matrix of the board's centre, facing +z */
  private signs: SignBoard[] = [];

  private planVillageProps() {
    const rng = new RNG(4711);
    // street lamps along the road through the village
    const pts = this.world.road.points;
    let lastLamp = -1e9;
    for (let i = 0; i < pts.length / 3 - 1; i++) {
      const x = pts[i * 3], z = pts[i * 3 + 2];
      if (Math.hypot(x - 30, z - 10) > 95) continue;
      const along = i * 4;
      if (along - lastLamp < 36) continue;
      lastLamp = along;
      const nx = pts[i * 3 + 3] - x, nz = pts[i * 3 + 5] - z;
      const l = Math.hypot(nx, nz);
      const side = (i / 9) % 2 < 1 ? 1 : -1;
      const px = x + (-nz / l) * 4.4 * side, pz = z + (nx / l) * 4.4 * side;
      this.world.props.push({ kind: 'lamp_pole', x: px, y: heightAt(this.world.heights, px, pz), z: pz, rot: Math.atan2(nx, nz) + (side > 0 ? -Math.PI / 2 : Math.PI / 2), scale: 1 });
    }
    // military checkpoint dressing
    const camp = this.world.pois.find((p) => p.name === 'Military Checkpoint')!;
    for (let i = 0; i < 7; i++) {
      const a = -0.6 + i * 0.22;
      const px = camp.x + Math.cos(a) * 21, pz = camp.z + Math.sin(a) * 21;
      this.world.props.push({ kind: 'concrete_road_barrier', x: px, y: heightAt(this.world.heights, px, pz), z: pz, rot: -a, scale: 1 });
    }
    const crates: [number, number, string][] = [[6, 4, 'weapons_case'], [7.5, 6.5, 'weapons_case'], [4.5, 7, 'weapons_case'], [-3, 12, 'weapons_case']];
    for (const [ox, oz, kind] of crates) {
      const px = camp.x + ox, pz = camp.z + oz;
      const y = heightAt(this.world.heights, px, pz);
      const rot = rng.range(0, Math.PI);
      this.world.props.push({ kind, x: px, y, z: pz, rot, scale: 1 });
    }
    const cx = camp.x + 12, cz = camp.z + 2;
    this.world.props.push({ kind: 'covered_car', x: cx, y: heightAt(this.world.heights, cx, cz), z: cz, rot: 0.4, scale: 1 });
  }

  /** Builds merged meshes, colliders are already created during plan(). */
  build(scene: THREE.Scene) {
    const group = new THREE.Group();
    group.name = 'buildings';
    if (this.lay) this.batchWalls(group);
    else this.mergeWalls(group);
    this.lay = null;
    this.parts.build(group, (key) => this.material(key), WALLS_FIRST, (show, x, z, r, within) => this.far.push({ show, shown: true, x, z, r, cover: false, within }));
    scene.add(group);
    this.buildRest(scene);
  }

  /**
   * The walls, floors and roofs of the map, a building at a time (2026-10-16). Each paint was one mesh for the whole
   * map, its ball the size of the map: every wall was drawn in every frame wherever the eye looked, and all of them
   * again into the sun's shadow maps (538,000 triangles a frame into the shadows at the crossroads, for shadows that
   * reach 70 m). Each paint is still one thing to draw, a BatchedMesh, but it holds each building as a part of its
   * own: a part out of the view, out of a shadow map or past the draw distance is left out of that drawing.
   */
  private batchWalls(group: THREE.Group) {
    // One shape for the sun's shadow maps, as in mergeWalls: a shadow map takes no notice of paint.
    const casters = new Map<string, { side: THREE.Side; shadowSide: THREE.Side | null; parts: Map<string, THREE.BufferGeometry[]> }>();
    for (const [key, bins] of this.lay!.paints) {
      const mat = this.material(key);
      const casts = key !== 'glass' && !mat.transparent && !(mat.alphaTest > 0);
      const mesh = this.batch([...bins.values()].map((b) => b.shape()), mat);
      if (!mesh) continue;
      mesh.castShadow = key !== 'glass' && !casts;
      mesh.receiveShadow = true;
      mesh.name = `building:${key}`;
      mesh.renderOrder = key === 'glass' ? 2 : WALLS_FIRST;
      group.add(mesh);
      if (!casts) continue;
      const k = `${mat.side}|${mat.shadowSide}`;
      if (!casters.has(k)) casters.set(k, { side: mat.side, shadowSide: mat.shadowSide, parts: new Map() });
      const c = casters.get(k)!;
      for (const [who, b] of bins) {
        if (!c.parts.has(who)) c.parts.set(who, []);
        c.parts.get(who)!.push(b.shade());
      }
    }
    for (const c of casters.values()) {
      const caster = this.batch([...c.parts.values()].map(shadesJoined), wallsFirst(c.side, c.shadowSide ?? THREE.DoubleSide), true);
      if (!caster) continue;
      caster.castShadow = true;
      caster.receiveShadow = false;
      // (in the shadow maps, and in the view before all else, into the depth alone: see wallsFirst. Not on a phone, whose
      // card throws out what is hidden by itself. three asks this of every pass it draws; and in a map only if one of
      // its parts is, see cullBatch)
      caster.renderOrder = WALLS_FIRST - 1;
      const parts = caster.intersectsFrustum;
      caster.intersectsFrustum = function (this: THREE.BatchedMesh, f) { return (!TOUCH || SHADOW_FRUSTA.has(f)) && parts.call(this, f); };
      caster.name = 'buildings shadow';
      group.add(caster);
    }
  }

  /** One BatchedMesh of parts, each in the world's frame and kept in `far`. @param bare the shadows' shape: only where its points are */
  private batch(made: THREE.BufferGeometry[], mat: THREE.Material, bare = false): THREE.BatchedMesh | null {
    made = made.filter((g) => g.index!.count);
    if (!made.length) return null;
    const mesh = new THREE.BatchedMesh(made.length, made.reduce((n, g) => n + g.getAttribute('position').count, 0), made.reduce((n, g) => n + g.index!.count, 0), mat);
    for (const g of made) {
      const s = ballOf(g), id = mesh.addInstance(mesh.addGeometry(g));
      this.far.push({ show: (on) => mesh.setVisibleAt(id, on), shown: true, x: s.center.x, z: s.center.z, r: s.radius });
      g.dispose();
    }
    mesh.sortObjects = false;
    // (not tested a part at a time against the view by three before each drawing of it: that went through every part
    // of the map, two hundred of them for the concrete, in the view and again in each of the sun's maps, a tenth of a
    // millisecond a draw, and sent the list to the card every time. Parts past the draw distance are hidden by `far`;
    // the rest are sent as they are, measured in the owner's flight 2026-10-18: +2.7% fps, a fifth fewer frames over 33 ms)
    mesh.perObjectFrustumCulled = false;
    mesh.matrixAutoUpdate = false;
    // (and culled a part at a time in each drawing, the view and each shadow map, with nothing sent to the card for it:
    // see cullBatch. The one shadow shape (`bare`) is drawn into the shadow maps alone.)
    // (In the view the bare shape is laid only where every part of the building is drawn for certain, well within the draw
    // distance: over a wall left out it would be a hole in the world.)
    cullBatch(mesh, bare && TOUCH, bare ? (b, eye) => !this.area && Math.hypot(b.center.x - eye.x, b.center.z - eye.z) + b.radius < Math.min(WALLS_FIRST_TO, this.drawDistance - 16) : undefined);
    letGoOnPhone(mesh);
    return mesh;
  }

  /** The walls as they were drawn before 2026-10-16, for a browser that cannot draw a list of ranges in one go: each paint one mesh for the map. */
  private mergeWalls(group: THREE.Group) {
    for (const [key, list] of this.geoms) {
      const merged = mergeGeometries(list.map(({ g }) => (g.index ? g.toNonIndexed() : g)), false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, this.material(key));
      mesh.castShadow = key !== 'glass';
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.name = `building:${key}`;
      mesh.renderOrder = key === 'glass' ? 2 : WALLS_FIRST;
      letGoOnPhone(mesh);
      group.add(mesh);
    }
    // One shape for the sun's shadow maps (2026-10-12). Every wall, floor and roof of the map is one mesh for each
    // paint, forty-odd of them, and a shadow map takes no notice of paint: each was a thing to draw again in every
    // shadow map, ninety draws a frame for what one draw says. The same triangles, as one mesh that is drawn only
    // into the shadow maps (one for each way a paint's faces are turned for a shadow); the painted ones cast
    // nothing of their own. A paint with holes in it (none today) would go on casting for itself.
    {
      const casters = new Map<string, { side: THREE.Side; shadowSide: THREE.Side | null; shapes: THREE.BufferGeometry[]; of: THREE.Mesh[] }>();
      for (const mesh of group.children as THREE.Mesh[]) {
        const mat = mesh.material as THREE.Material;
        if (!mesh.castShadow || mat.transparent || mat.alphaTest > 0) continue;
        const k = `${mat.side}|${mat.shadowSide}`;
        if (!casters.has(k)) casters.set(k, { side: mat.side, shadowSide: mat.shadowSide, shapes: [], of: [] });
        const c = casters.get(k)!;
        c.shapes.push(new THREE.BufferGeometry().setAttribute('position', mesh.geometry.getAttribute('position')));
        c.of.push(mesh);
      }
      for (const c of casters.values()) {
        const shape = c.shapes.length > 1 ? mergeGeometries(c.shapes, false) : c.shapes[0];
        if (!shape) continue;
        const caster = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ side: c.side, shadowSide: c.shadowSide ?? THREE.DoubleSide }));
        caster.castShadow = true;
        caster.receiveShadow = false;
        // (in the shadow maps and not in the view: three asks this of every pass it draws)
        caster.frustumCulled = true;
        caster.intersectsFrustum = (f) => SHADOW_FRUSTA.has(f);
        caster.matrixAutoUpdate = false;
        caster.name = 'buildings shadow';
        letGoOnPhone(caster);
        group.add(caster);
        for (const m of c.of) m.castShadow = false;
      }
    }
  }

  /** What else a building is drawn with: signs, doors, the containers' leaves, the outsides that are models. */
  private buildRest(scene: THREE.Scene) {
    // (drawn or not with the buildings, by the draw distance and by the ground a game is played on: see `only`. Their edges in
    // a copy of the trim's paint: the houses' own is asked for its place in the walls' weather, which a board has none of)
    hangBoards(scene, this.signs, this.material('trim', ' boards'), (m) => this.atmo.register(m), (show, x, z, r) => this.far.push({ show, shown: true, x, z, r, cover: false }));

    const doorMat = this.material('planks', ' doors', { patch: leafLook, key: 'leaf' }) as THREE.MeshStandardMaterial;
    const handleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.85, roughness: 0.42 });
    this.atmo.register(handleMat);
    // (a container's leaves: there once its model has come; not drawn from further off than the shell)
    const leaves: { mesh: THREE.Mesh; blue: number }[] = [], none = new THREE.BufferGeometry();
    const hang = (blue: number) => {
      const mesh = new THREE.Mesh(none, handleMat);
      mesh.visible = false;
      mesh.castShadow = mesh.receiveShadow = true;
      leaves.push({ mesh, blue });
      const lod = new THREE.LOD();
      lod.addLevel(mesh, 0);
      lod.addLevel(new THREE.Object3D(), 345);
      return lod;
    };
    // (a strong room's door is steel: a base's metal door, stretched to its frame, the owner's word on the blockhouse)
    const plated = (w: number, h: number) => {
      const g = new THREE.Group();
      void assets.model('bb_door_metal').then((root) => {
        const box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3());
        root.scale.set(w / size.x, h / size.y, 0.07 / size.z);
        root.position.set(-box.min.x * root.scale.x, -box.min.y * root.scale.y, (-(box.min.z + box.max.z) / 2) * root.scale.z);
        root.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          m.castShadow = m.receiveShadow = true;
          this.atmo.register(m.material as THREE.Material);
        });
        g.add(root);
      }).catch(() => {});
      return g;
    };
    for (const s of this.doorSpecs) {
      const d = new Door(s.m, s.w, s.h, doorMat, handleMat, s.id, s.leaf === undefined ? undefined : { mesh: s.leaf === PLATED ? plated(s.w, s.h) : hang(s.leaf), surface: 'metal' });
      d.look = s.look ?? 0;
      // (of where it stands, not of the dice the world is thrown with)
      d.seed = Math.abs(Math.sin(s.m.elements[12] * 12.9898 + s.m.elements[14] * 78.233 + s.m.elements[13] * 3.7) * 43758.5453) % 1;
      if (s.open) d.setOpen(true, s.swing);
      // (a hinge that holds nothing is kept out of the world: see the Door's constructor)
      if (d.pivot.children.length) scene.add(d.pivot);
      this.doors.push(d);
    }
    new DoorBatch(scene, this.doors, doorMat, handleMat);
    if (leaves.length) {
      void assets.model(CONTAINER.id).then((model) => {
        const [part] = extractParts(model, (n) => !containerShell(n));
        if (!part) return;
        const paint = part.material.clone(), shapes = [part.geometry, part.geometry.clone()];
        paintBlue(shapes[1]);
        this.atmo.register(paint);
        for (const { mesh, blue } of leaves) Object.assign(mesh, { geometry: shapes[blue], material: paint, visible: true });
      });
    }
    // The outsides that are models, painted as the walls are (in the weather, and before what grows). (All the copies
    // of one model are drawn at one go, a piece of it at a time: the five shanty mansions were thirty things to draw
    // and are six, and every barrack, tent and house of one kind likewise. What is seen through stays a copy for each:
    // see src/core/one-draw.ts.)
    const painted = new Map<THREE.Material, THREE.Material>();
    const byModel = new Map<string, Buildings['shells']>();
    for (const sh of this.shells) {
      if (!byModel.has(sh.model)) byModel.set(sh.model, []);
      byModel.get(sh.model)!.push(sh);
    }
    for (const [model, list] of byModel) {
      void assets.model(model).then((src) => {
        src.updateMatrixWorld(true);
        const at = new THREE.Matrix4();
        const pieces: { geometry: THREE.BufferGeometry; matrixWorld: THREE.Matrix4; name: string; paint: THREE.Material; shade?: 'none' | 'only' }[] = [];
        const shell = this.multiDraw ? '' : ' shell', shadow = () => new THREE.MeshBasicMaterial({ shadowSide: THREE.DoubleSide });
        if (model === 'shanty_mansion') {
          const all: THREE.Mesh[] = [];
          src.traverse((o) => (o as THREE.Mesh).isMesh && all.push(o as THREE.Mesh));
          const { rest, laid, shade } = layShanty(all, (key) => this.tile(key));
          for (const { g, m, of } of rest) {
            const paint = this.paintShell(painted, of.material as THREE.Material) as THREE.MeshStandardMaterial;
            // (its orange iron taken down to the rust of the sheets beside it)
            paint.color.setRGB(0.5, 0.45, 0.43);
            pieces.push({ geometry: g, matrixWorld: m, name: of.name, paint, shade: 'none' });
          }
          for (const [key, geometry] of laid) pieces.push({ geometry, matrixWorld: new THREE.Matrix4(), name: `${model}:${key}`, paint: this.material(key, shell), shade: 'none' });
          pieces.push({ geometry: shade, matrixWorld: new THREE.Matrix4(), name: `${model} shadow`, paint: shadow(), shade: 'only' });
        } else src.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          const paint = this.paintShell(painted, m.material as THREE.Material);
          if (model !== 'house_interior' || !m.geometry.index) return void pieces.push({ geometry: m.geometry, matrixWorld: m.matrixWorld, name: m.name, paint });
          // (the brick block's great faces in the houses' own paints; into the shadow maps the model goes whole, as one)
          const { rest, laid } = layShell(m.geometry, m.matrixWorld, (key) => this.tile(key));
          pieces.push({ geometry: rest, matrixWorld: m.matrixWorld, name: m.name, paint, shade: 'none' });
          for (const [key, geometry] of laid) pieces.push({ geometry, matrixWorld: new THREE.Matrix4(), name: `${m.name}:${key}`, paint: this.material(key, shell), shade: 'none' });
          pieces.push({ geometry: m.geometry, matrixWorld: m.matrixWorld, name: `${m.name} shadow`, paint: shadow(), shade: 'only' });
        });
        for (const m of pieces) {
          const { paint } = m, unseen = m.shade === 'only';
          if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
          const reach = (mx: THREE.Matrix4) => m.geometry.boundingSphere!.clone().applyMatrix4(mx);
          if (paint.transparent || list.length === 1) {
            if (unseen) continue;
            for (const sh of list) {
              const one = new THREE.Mesh(m.geometry, paint);
              one.matrixAutoUpdate = false;
              one.matrix.multiplyMatrices(sh.m, m.matrixWorld);
              one.castShadow = one.receiveShadow = true;
              one.renderOrder = WALLS_FIRST;
              one.name = m.name;
              scene.add(one);
              const s = reach(one.matrix);
              this.far.push({ show: (on) => (one.visible = on), shown: true, x: s.center.x, z: s.center.z, r: s.radius });
            }
            this.drawnFrom = null;
            continue;
          }
          // (each copy a part of one BatchedMesh: drawn only where it is in the view, or in a shadow map, and within the draw distance)
          if (this.multiDraw) {
            const g = m.geometry, many = new THREE.BatchedMesh(list.length, g.getAttribute('position').count, g.index?.count ?? 0, paint);
            const shape = many.addGeometry(g);
            for (const sh of list) {
              const id = many.addInstance(shape), s = reach(at.multiplyMatrices(sh.m, m.matrixWorld));
              many.setMatrixAt(id, at);
              this.far.push({ show: (on) => many.setVisibleAt(id, on), shown: true, x: s.center.x, z: s.center.z, r: s.radius });
            }
            many.sortObjects = false;
            many.matrixAutoUpdate = false;
            many.castShadow = m.shade !== 'none';
            many.receiveShadow = !unseen;
            many.renderOrder = WALLS_FIRST;
            many.name = m.name;
            // (culled a copy at a time without three's list sent to the card at every drawing: see cullBatch)
            many.perObjectFrustumCulled = false;
            cullBatch(many);
            const parts = many.intersectsFrustum;
            if (unseen) many.intersectsFrustum = function (this: THREE.BatchedMesh, f) { return SHADOW_FRUSTA.has(f) && parts.call(this, f); };
            scene.add(many);
            this.drawnFrom = null;
            continue;
          }
          const many = new THREE.InstancedMesh(m.geometry, paint, list.length);
          // (drawn into a view, or a shadow map, when one of the copies is in it: the copies stand all over the map,
          // and the ball round all of them is in every one)
          const balls = list.map((sh, i) => {
            many.setMatrixAt(i, at.multiplyMatrices(sh.m, m.matrixWorld));
            return m.geometry.boundingSphere!.clone().applyMatrix4(at);
          });
          many.intersectsFrustum = (f) => (!unseen || SHADOW_FRUSTA.has(f)) && balls.some((b) => f.intersectsSphere(b));
          many.computeBoundingSphere();
          many.matrixAutoUpdate = false;
          many.castShadow = m.shade !== 'none';
          many.receiveShadow = !unseen;
          many.renderOrder = WALLS_FIRST;
          many.name = m.name;
          scene.add(many);
        }
        const round = new THREE.Box3().setFromObject(src).getBoundingSphere(new THREE.Sphere());
        for (const sh of list) {
          if (!sh.solid) continue;
          // what stops a body and a shot is the model itself: every triangle of it, where it stands (made when somebody
          // is near or a shot passes, as the boulders' are: 0.8 s of the loading screen, src/core/solid-later.ts)
          const ball = round.clone().applyMatrix4(sh.m);
          physics.later.add(ball.center, ball.radius, () => {
          const verts: number[] = [], index: number[] = [], v = new THREE.Vector3(), at = new THREE.Matrix4();
          src.traverse((o) => {
            const m = o as THREE.Mesh;
            if (!m.isMesh) return;
            at.multiplyMatrices(sh.m, m.matrixWorld);
            const pos = m.geometry.getAttribute('position'), first = verts.length / 3;
            for (let i = 0; i < pos.count; i++) {
              v.fromBufferAttribute(pos, i).applyMatrix4(at);
              verts.push(v.x, v.y, v.z);
            }
            const ix = m.geometry.getIndex();
            if (ix) for (let i = 0; i < ix.count; i++) index.push(first + ix.getX(i));
            else for (let i = 0; i < pos.count; i++) index.push(first + i);
          });
          return physics.addStatic(physics.R.ColliderDesc.trimesh(new Float32Array(verts), new Uint32Array(index)), sh.solid!, { x: 0, y: 0, z: 0 });
          });
        }
      });
    }
    // what of a container stops a body and a shot: its floor, its roof, its two sides, and the plated half of each end
    for (const it of this.containers) {
      const m = containerMatrix(it), q = new THREE.Quaternion().setFromRotationMatrix(m);
      const { hx, hz, h } = CONTAINER;
      for (const [cx, cy, cz, bx, by, bz] of [[0, -0.04, 0, hx, 0.06, hz], [0, h - 0.01, 0, hx, 0.03, hz], [-hx + 0.015, h / 2, 0, 0.03, h / 2, hz], [hx - 0.015, h / 2, 0, 0.03, h / 2, hz], [hx / 2, h / 2, hz - 0.015, hx / 2, h / 2, 0.03], [-hx / 2, h / 2, -hz + 0.015, hx / 2, h / 2, 0.03]]) {
        physics.addStaticQuat(physics.R.ColliderDesc.cuboid(bx, by, bz), 'metal', new THREE.Vector3(cx, cy, cz).applyMatrix4(m), q);
      }
    }
  }

  /**
   * A model's paint, as the walls are painted: its colour and its relief, and no more of what the download says of
   * itself. (Its own word for how it shines, and the shade it has baked into it for the picture it was made for, made
   * the brick house black indoors, where there is no sun and that shade took all the light there was.) One for each
   * paint of the download, however many copies of the model there are.
   */
  private paintShell(painted: Map<THREE.Material, THREE.Material>, was: THREE.Material): THREE.Material {
    let mine = painted.get(was);
    if (mine) return mine;
    const src = was as THREE.MeshStandardMaterial;
    const made = new THREE.MeshStandardMaterial({ map: src.map, normalMap: src.normalMap, color: src.color, roughness: src.roughnessMap ? 0.9 : Math.max(0.6, src.roughness), metalness: 0, side: src.side, alphaTest: src.alphaTest, transparent: src.transparent, opacity: src.opacity });
    // (seen along a street, a wall is seen at a slant: sharp at a slant as it is face on)
    for (const t of [made.map, made.normalMap]) {
      if (!t) continue;
      t.anisotropy = assets.maxAnisotropy;
      t.needsUpdate = true;
    }
    made.name = src.name;
    // (which model's pictures these are, for when they are wanted at the size they came: see Assets.sharpen)
    made.userData.hi = src.userData.hi;
    const wear = weatherShell(src.name);
    this.atmo.register(made, wear.patch, wear.key);
    painted.set(was, (mine = made));
    return mine;
  }

  private matCache = new Map<string, THREE.Material>();
  /** @param apart a paint of its own, the same in every way (the doors' leaves, drawn many times over, are not drawn with the walls' own: three chose a shader again each time it went from the one to the other) */
  /** a paint of the buildings' and how many metres its picture covers, for what is made beside them in their stuffs (Pokrov's tower tents) */
  paintOf(key: Exclude<MatKey, 'glass'>): { mat: THREE.Material; tile: number } {
    return { mat: this.material(key), tile: MATS[key].tile };
  }

  private material(key: MatKey, apart = '', own?: { patch: ShaderPatch; key: string }): THREE.Material {
    let m = this.matCache.get(key + apart);
    if (m) return m;
    if (key === 'glass') {
      m = new THREE.MeshStandardMaterial({ color: 0x1d2622, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.32, depthWrite: false, envMapIntensity: 1.6 });
    } else if (key === 'home_things') {
      // (drawn over the litter wherever a rug lies on it)
      const map = assets.texture('assets/tex/homes_diff.webp', { srgb: true, whenDrawn: true }), mine = (m = new THREE.MeshStandardMaterial({ map, roughness: 0.88, metalness: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
      m.onBeforeRender = () => { assets.want(map); delete (mine as { onBeforeRender?: unknown }).onBeforeRender; };
    } else if (key === 'floor_litter') {
      m = new THREE.MeshStandardMaterial({ color: 0xe8dcc6, map: assets.texture('assets/tex/litter.webp', { srgb: true, repeat: true, whenDrawn: true }), roughness: 0.95, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const mine = m as THREE.MeshStandardMaterial;
      m.onBeforeRender = () => {
        assets.want(mine.map);
        delete (mine as { onBeforeRender?: unknown }).onBeforeRender;
      };
    } else {
      const def = MATS[key];
      // (its pictures when it is first drawn with, or once the menu is up, but for what the menu shows, which comes down
      // while the houses are laid: ten megabytes of rooms the menu waited for and does not show, 2026-12-27)
      const t = assets.pbr(def.tex, true, !FROM_THE_AIR.has(def.tex));
      m = new THREE.MeshStandardMaterial({
        map: t.map,
        normalMap: t.normalMap,
        roughnessMap: t.armMap,
        aoMap: t.armMap,
        // (none is metal, the irons neither: rust and old zinc and paint are not, and one that is mirrors a dark sky: they were black)
        metalness: 0,
        roughness: 1,
        color: def.color ?? 0xffffff,
      });
      if (def.gain) (m as THREE.MeshStandardMaterial).color.multiplyScalar(def.gain);
      const mine = m;
      m.onBeforeRender = () => {
        for (const p of [t.map, t.normalMap, t.armMap]) assets.want(p);
        delete (mine as { onBeforeRender?: unknown }).onBeforeRender;
      };
    }
    // (Walls, floors and roofs are one picture each, laid over and over: on a wall forty metres long the same stain
    // came round every three, in rows. A slow change of tone across the world, different at every place, is put over
    // the picture: the rows are not seen for it. "we are re-using the same textures too much", 2026-10-11.)
    // (and since 2026-12-27 the weather, on every one of them by one shader: src/world/weathering.ts)
    const wear = key === 'glass' ? weatherGlass() : weatherWall(key, MATS[key].surface);
    if (own) this.atmo.register(m, (sh) => { wear.patch(sh); own.patch(sh); }, `${wear.key}|${own.key}`);
    else this.atmo.register(m, wear.patch, wear.key);
    this.matCache.set(key + apart, m);
    return m;
  }

  /** Something else drawn or not by the draw distance as the buildings are (a town's walls, a dome), and counted as cover by `hides`: where it stands and how far it reaches. */
  keepFar(show: (on: boolean) => void, x: number, z: number, r: number, within?: number) {
    this.far.push({ show, shown: true, x, z, r, ...(within ? { within, cover: false } : {}) });
    this.drawnFrom = null;
  }

  /** where what stands is drawn (null: everywhere): a game played on part of the map, src/game/modes.ts */
  private area: ((x: number, z: number) => boolean) | null = null;
  only(area: ((x: number, z: number) => boolean) | null) {
    this.area = area;
    this.drawnFrom = null;
    for (const d of this.doors) d.setAway(!!area && !area(d.pivot.position.x, d.pivot.position.z));
  }

  /** The player's draw distance, metres (Settings: Video). */
  setDrawDistance(d: number) {
    this.drawDistance = d;
    this.drawnFrom = null;
  }

  /** Each building, and each copy of a model outside, drawn or not by how far its nearest edge is: looked at again every 8 m walked. */
  private drawWithin(eye: { x: number; z: number }) {
    const was = this.drawnFrom;
    if (was && (eye.x - was.x) ** 2 + (eye.z - was.z) ** 2 < 8 * 8) return;
    this.drawnFrom = { x: eye.x, z: eye.z };
    for (const f of this.far) {
      const on = Math.hypot(f.x - eye.x, f.z - eye.z) - f.r <= Math.min(this.drawDistance, f.within ?? Infinity) && (!this.area || this.area(f.x, f.z));
      if (on !== f.shown) f.show((f.shown = on));
    }
  }

  /** Does a building this eye leaves undrawn stand between it and that point? A player there is then not drawn either (Avatar.veil). */
  hides(eye: { x: number; z: number }, at: { x: number; z: number }): boolean {
    const dx = at.x - eye.x, dz = at.z - eye.z, len2 = dx * dx + dz * dz;
    if (len2 <= this.drawDistance * this.drawDistance) return false;
    for (const f of this.far) {
      if (f.shown || f.cover === false) continue;
      // (the nearest the line from the eye to it comes to the building's middle)
      const t = Math.max(0, Math.min(1, ((f.x - eye.x) * dx + (f.z - eye.z) * dz) / len2));
      if ((eye.x + dx * t - f.x) ** 2 + (eye.z + dz * t - f.z) ** 2 < f.r * f.r) return true;
    }
    return false;
  }

  private handlesT = 0;
  update(dt: number, eye?: { x: number; z: number }) {
    if (eye) this.drawWithin(eye);
    for (const d of this.doors) d.update(dt);
    // (a door's handle is drawn where it can be seen: from across the street it is less than a pixel, and it was one more thing to draw for every door in sight)
    if (eye && (this.handlesT += dt) > 0.4) {
      this.handlesT = 0;
      for (const d of this.doors) if (d.size) d.showHandle((d.pivot.position.x - eye.x) ** 2 + (d.pivot.position.z - eye.z) ** 2 < HANDLE_SEEN * HANDLE_SEEN);
    }
  }
}

export type { Instance };
// (the plans were in this file: what else asks for their kinds still asks here)
export type { Blueprint, Deck, Dress, Escape, Fitting, Furn, Level, MatKey, Opening, Side, Stairs, Upper, Usage, WallDef, Well } from './blueprints/types';

/** a kind of building's blueprint, as planning makes it (for whoever checks one: test/towns.test.ts) */
export { blueprint as blueprintOf };
