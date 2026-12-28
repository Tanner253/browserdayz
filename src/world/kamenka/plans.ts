// KAMENKA's houses, each by its line (2026-12-28). The owner, of the old town: "lot of building reuse here would be nice to
// work in some new building layouts here and make the city more dynamic". No two are one house: how many floors, how high
// its rooms, which side its stair, how its walls run, what it was, what it is faced and roofed with. Where each stands:
// src/sim/kamenka.ts.

import { KAM_SIZE, type KamType } from '../../sim/kamenka-sizes';
import { type KamPlot, houseAt, kamPlot, openings } from '../../sim/kamenka';
import type { Blueprint, MatKey } from '../buildings';
import { belfryPlan, burntPlan, gatePlan, hallPlan, hotelPlan, navePlan, policePlan, worksPlan } from './public';
import { type HouseSpec, type Shop, housePlan } from './row';

const shop = (text: string, sub: string, paint: MatKey, board: string, ink: string, usage: Shop['usage'], things: string[], store: string[]): Shop => ({ text, sub, paint, board, ink, usage, things, store });
const SHELF = 'steel_frame_shelves_01', BOX = 'cardboard_box_01';

const HOUSES: Partial<Record<KamType, HouseSpec>> = {
  // ---- the road, from the valley down, its west side
  kam_tailor: {
    up: 1, h0: 2.95, h: 2.7, ext: 'ochre_ext', roof: 'roof_iron_red', lid: 'gable', hall: 1, cut: 'deep', dress: { trim: 'kam_dust' }, seed: 101, rooms: [['living', 'kitchen'], ['bed', 'store']], bal: [[1, 1, 'iron']],
    shop: shop('ОХОТА И РЫБАЛКА', 'HUNTING & FISHING', 'frame_green', '#23382c', '#e2dcc0', ['Hunting', 'Industrial'], ['gun_rack', SHELF, 'wooden_military_crate', SHELF, 'painted_wooden_cabinet', SHELF, 'crate_big'], ['bb_workbench', SHELF, 'crate_big', BOX]),
  },
  kam_lodging: { up: 2, h0: 2.8, h: 2.6, ext: 'kam_blue', roof: 'roof_slate', lid: 'gable', hall: -1, cut: 'shallow', dress: { trim: 'kam_ash', bands: 'kam_ash', piers: true }, seed: 113, rooms: [['living', 'kitchen'], ['bed', 'bed'], ['bed', 'bed']], bal: [[2, 0, 'iron']] },
  kam_baker: {
    up: 1, h0: 3.05, h: 2.6, ext: 'brick_red', roof: 'roof_tiles', lid: 'gable', hall: -1, cut: 'deep', dress: { trim: 'concrete' }, seed: 127, blind: [[1, 1]], rooms: [['living', 'bed'], ['living', 'bed']],
    shop: shop('ХЛЕБ', 'BAKERY', 'boards_pale', '#6b3a1c', '#f0e2c0', ['Shop'], [SHELF, SHELF, 'painted_wooden_cabinet'], ['wood_stove', 'wood_stove', 'painted_wooden_table', SHELF, BOX]),
  },
  kam_grocer: {
    up: 1, h0: 2.85, h: 2.65, ext: 'kam_rose', roof: 'bitumen', lid: 'deck', hall: -1, cut: 'deep', dress: { trim: 'kam_dust', bands: 'kam_dust', cope: 'roof_iron_red' }, seed: 131, rooms: [['living', 'kitchen'], ['living', 'store']], bal: [[1, 0, 'boards']],
    shop: shop('ПРОДУКТЫ', 'GROCERY', 'frame_blue', '#1f3d52', '#e8ebf0', ['Shop'], [SHELF, SHELF, SHELF, SHELF, SHELF, 'water_cooler'], ['crate_big', SHELF, SHELF, BOX, BOX, 'steel_locker']),
  },
  kam_arch: { up: 1, h0: 3.2, h: 2.55, ext: 'brick_ext', roof: 'bitumen', lid: 'deck', hall: 1, cut: 'open', arch: true, dress: { trim: 'kam_ash', cope: 'brick_red' }, seed: 139, rooms: [['work', 'store'], ['living', 'kitchen']], kept: 30 },
  kam_yellow: { up: 2, h0: 2.75, h: 2.6, ext: 'plaster_yellow', roof: 'roof_iron', lid: 'gable', hall: 1, cut: 'deep', dress: { trim: 'trim_white' }, seed: 149, rooms: [['living', 'kitchen'], ['bed', 'living'], ['bed', 'store']], bal: [[1, 0, 'iron'], [2, 1, 'iron']], kept: 30 },
  kam_flat: { up: 1, h0: 2.9, h: 2.75, ext: 'plaster_green', roof: 'bitumen', lid: 'deck', hall: 1, cut: 'shallow', dress: { trim: 'kam_ash', cope: 'roof_iron_clean' }, seed: 151, rooms: [['living', 'kitchen'], ['living', 'bed']], bal: [[1, 2, 'boards']] },
  kam_teacher: { up: 1, h0: 2.8, h: 2.65, ext: 'kam_fallen', roof: 'roof_tiles', lid: 'gable', hall: -1, cut: 'deep', seed: 163, rooms: [['living', 'kitchen'], ['living', 'bed']] },
  // ---- and its east side
  kam_smith: {
    up: 1, h0: 3, h: 2.5, ext: 'brick_rough', roof: 'roof_iron_clean', lid: 'gable', hall: 1, cut: 'shallow', seed: 173, rooms: [['living', 'kitchen'], ['living', 'bed']],
    shop: shop('МАСТЕРСКАЯ', 'REPAIRS', 'boards_green', '#3a3428', '#e0d4b0', ['Hunting', 'Industrial'], ['bb_workbench', SHELF, 'Barrel_01', SHELF, 'steel_table'], ['bb_workbench', SHELF, 'crate_big', 'steel_locker', 'Barrel_01']),
  },
  kam_brick: { up: 2, h0: 2.8, h: 2.7, ext: 'brick_red', roof: 'roof_slate', lid: 'gable', hall: -1, cut: 'open', dress: { trim: 'kam_dust' }, seed: 181, blind: [[2, 0]], rooms: [['living', 'kitchen'], ['living', 'bed'], ['bed', 'bed']], bal: [[1, 1, 'iron'], [2, 1, 'iron']], kept: 30 },
  kam_chemist: {
    up: 1, h0: 3.1, h: 2.8, ext: 'hosp_ext', roof: 'roof_iron_green', lid: 'gable', hall: 1, cut: 'deep', dress: { trim: 'kam_dust', piers: true }, seed: 191, rooms: [['office', 'store'], ['office', 'bed']], kept: 90, usage: ['Medic'],
    shop: shop('АПТЕКА', 'PHARMACY', 'frame_white', '#e4e0d4', '#1d6b3a', ['Medic'], ['med_cabinet', 'med_cabinet', SHELF, 'med_cabinet', 'hospital_bench'], ['med_cabinet', SHELF, 'med_sink', 'med_cabinet', BOX]),
  },
  kam_corner: {
    up: 2, h0: 2.9, h: 2.7, ext: 'plaster_grey', roof: 'bitumen', lid: 'deck', hall: -1, cut: 'deep', dress: { trim: 'kam_cream', bands: 'kam_cream', piers: true, cope: 'roof_iron_red' }, seed: 193, rooms: [['living', 'kitchen'], ['bed', 'living'], ['living', 'bed']], bal: [[1, 1, 'iron'], [2, 0, 'boards'], [2, 2, 'boards']], kept: 28,
    shop: shop('КНИГИ', 'BOOKS', 'boards_blue', '#3c2430', '#e8dcc0', ['Town'], ['wooden_bookshelf_worn', 'wooden_bookshelf_worn', 'Shelf_01', 'wooden_bookshelf_worn'], ['wooden_bookshelf_worn', BOX, BOX, 'metal_office_desk']),
  },
  kam_photo: {
    up: 1, h0: 3, h: 2.65, ext: 'kam_cream', roof: 'roof_slate', lid: 'gable', hall: 1, cut: 'deep', dress: { trim: 'kam_ash' }, seed: 199, rooms: [['living', 'kitchen'], ['living', 'bed']], bal: [[1, 2, 'iron']],
    shop: shop('ФОТОАТЕЛЬЕ', 'PHOTOGRAPHER', 'frame_white', '#2a2a30', '#e8e4d8', ['Town'], ['sofa_02', 'painted_wooden_cabinet', 'GreenChair_01', 'Shelf_01'], ['steel_table', SHELF, 'med_sink', BOX]),
  },
  kam_canteen: {
    up: 1, h0: 3, h: 2.6, ext: 'brick_white', roof: 'bitumen', lid: 'deck', hall: 1, cut: 'shallow', dress: { trim: 'concrete', bands: 'brick_red' }, seed: 211, rooms: [['office', 'store'], ['living', 'store']], tables: 3, floor: 'floor_terrazzo',
    shop: shop('СТОЛОВАЯ', 'CANTEEN', 'boards_green', '#5a2420', '#efe2c2', ['Shop'], ['painted_wooden_cabinet', 'water_cooler', 'painted_wooden_bench'], ['electric_stove', 'electric_stove', 'med_sink', 'steel_table', SHELF, SHELF]),
  },
  kam_long: { up: 1, h0: 2.7, h: 2.55, ext: 'plaster_ext', roof: 'roof_tiles', lid: 'gable', hall: -1, cut: 'open', seed: 223, rooms: [['living', 'kitchen'], ['bed', 'bed']] },
  // ---- the upper street, their feet in the yards below it
  kam_step_a: {
    up: 3, h0: 2.6, h: 2.6, feet: true, ext: 'kam_cream', roof: 'roof_iron_red', lid: 'gable', hall: -1, cut: 'deep', dress: { trim: 'kam_dust' }, seed: 227, rooms: [['living', 'store'], ['living', 'bed']], bal: [[3, 1, 'iron']], kept: 26,
    shop: shop('ПАРИКМАХЕРСКАЯ', 'BARBER', 'frame_blue', '#2a4a4e', '#efe8d6', ['Town'], ['painted_wooden_cabinet', 'med_sink', 'painted_wooden_bench', 'painted_wooden_chair_01'], ['cardboard_box_01', SHELF, 'med_sink']),
  },
  kam_step_b: { up: 4, h0: 2.6, h: 2.6, feet: true, ext: 'brick_red', roof: 'bitumen', lid: 'deck', hall: 1, cut: 'shallow', dress: { trim: 'kam_ash', bands: 'kam_ash', cope: 'roof_iron_clean' }, seed: 229, rooms: [['living', 'kitchen'], ['living', 'bed'], ['bed', 'bed']], bal: [[3, 0, 'iron'], [4, 0, 'iron'], [3, 2, 'boards']], plank: [2, 0], kept: 24 },
  kam_step_c: {
    up: 3, h0: 2.6, h: 2.6, feet: true, ext: 'plaster_green', roof: 'roof_tiles', lid: 'gable', hall: -1, cut: 'deep', dress: { trim: 'kam_dust', bands: 'kam_dust' }, seed: 233, rooms: [['living', 'kitchen'], ['bed', 'living']], bal: [[3, 0, 'boards']], kept: 26, tables: 1,
    shop: shop('ЧАЙНАЯ', 'TEA ROOM', 'boards_pale', '#6a2a1a', '#f2e4c4', ['Town'], ['painted_wooden_cabinet', 'sofa_02', 'painted_wooden_bench'], ['wood_stove', 'med_sink', SHELF, 'painted_wooden_cabinet']),
  },
  kam_step_d: { up: 3, h0: 2.6, h: 2.6, feet: true, ext: 'kam_fallen', roof: 'roof_iron_green', lid: 'gable', hall: 1, cut: 'open', seed: 239, rooms: [['living', 'kitchen'], ['bed', 'bed']], bal: [[3, 1, 'iron']], plank: [2, 0], kept: 26 },
  kam_wedge: { up: 1, h0: 2.6, h: 2.45, ext: 'planks_brown', roof: 'roof_iron', lid: 'gable', hall: 1, cut: 'open', seed: 241, rooms: [['living', 'kitchen'], ['bed', 'bed']], bal: [[1, 1, 'boards']] },
  // ---- and with the hill behind them
  kam_miner: { up: 1, h0: 2.75, h: 2.6, ext: 'brick_ext', roof: 'roof_slate', lid: 'gable', hall: -1, cut: 'open', dress: { trim: 'concrete' }, seed: 251, rooms: [['living', 'kitchen'], ['bed', 'living']], bal: [[1, 2, 'iron']] },
  kam_widow: { up: 1, h0: 2.6, h: 2.45, ext: 'planks_green', roof: 'roof_iron_red', lid: 'gable', hall: 1, cut: 'shallow', seed: 257, rooms: [['living', 'kitchen'], ['bed', 'bed']] },
  kam_reading: {
    up: 1, h0: 3, h: 2.8, ext: 'church_ochre', roof: 'roof_iron_green', lid: 'gable', hall: -1, cut: 'open', dress: { trim: 'trim_white', bands: 'trim_white', piers: true }, seed: 263, rooms: [['office', 'office'], ['office', 'store']],
    shop: shop('БИБЛИОТЕКА', 'LIBRARY', 'frame_white', '#24324a', '#e8e4d4', ['Town'], ['wooden_bookshelf_worn', 'wooden_bookshelf_worn', 'wooden_bookshelf_worn', 'WoodenTable_01', 'wooden_bookshelf_worn', 'wooden_bookshelf_worn'], ['wooden_bookshelf_worn', 'wooden_bookshelf_worn', 'metal_office_desk', 'Shelf_01', 'wooden_bookshelf_worn', BOX, 'wooden_bookshelf_worn']),
  },
};
const OWN: Partial<Record<KamType, (w: number, d: number) => Blueprint>> = { kam_works: worksPlan, kam_police: policePlan, kam_burnt: burntPlan, kam_gate: gatePlan, kam_hall: hallPlan, kam_hotel: hotelPlan, kam_nave: navePlan, kam_belfry: belfryPlan };

const tops = new Map<string, number>();
/** how high the walls of one of the town's houses go, over the town's old floor (a gabled one's: half way up its gable) */
export function townTop(p: KamPlot): number {
  if (!tops.has(p.type)) { const bp = p.type.startsWith('kam_') ? kamPlan(p.type as KamType) : null, H = bp ? (bp.levels ?? []).reduce((h, l) => h + 0.2 + l.h, bp.h) : 3; tops.set(p.type, H + (bp?.deck ? 0.2 + bp.deck.parapet : p.d * 0.17)); }
  return p.floor + tops.get(p.type)!;
}
/** how high over a house's floor the next one's wall stands against that end of it: its windows below that would look at bricks, those over it at the street */
export function against(type: KamType, side: 'left' | 'right'): number {
  const p = kamPlot(type), x = (side === 'left' ? -1 : 1) * (p.w / 2 + 0.5), next = houseAt(p.u + x * Math.cos(p.turn), p.v - x * Math.sin(p.turn));
  return next.off < 0 && next.p !== p ? townTop(next.p) - p.floor : -9;
}

// (drawn up once: three ask for each at the start, and nobody writes on it)
const drawnUp = new Map<KamType, Blueprint>();
export function kamPlan(type: KamType): Blueprint {
  let p = drawnUp.get(type);
  if (!p) drawnUp.set(type, (p = drawUp(type)));
  return p;
}
function drawUp(type: KamType): Blueprint {
  const [w, d] = KAM_SIZE[type], own = OWN[type], spec = HOUSES[type];
  if (!own && !spec) throw new Error(`Kamenka: no plan for ${type}`);
  const bp = own ? own(w, d) : housePlan(w, d, spec!), ways = openings(type);
  return bp.deck && ways.length ? { ...bp, deck: { ...bp.deck, open: ways } } : bp;
}
