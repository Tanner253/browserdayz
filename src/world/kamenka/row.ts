// A house of KAMENKA's rows (2026-12-28): a stair along one side of it, rooms on the street and on the yard, a way through from
// the one to the other. What each is (how many floors, which side its stair, where its walls run, its shop, its balconies,
// its roof) is its own line in src/world/kamenka/plans.ts; this makes the plan of it.

import { door, gap, win } from '../blueprints/types';
import type { Usage } from '../buildings';
import { type Blueprint, type Box, type Deck, type Fitting, LISTS, type Level, type MatKey, type Opening, type RoomOf, Storey, type WallDef, type Well, pick, roll } from './rooms';

export interface Shop { text: string; sub: string; board: string; ink: string; /** what its front is painted */ paint: MatKey; things: readonly string[]; store: readonly string[]; usage: Usage[] }
export interface HouseSpec {
  /** storeys over the ground one, and how high the rooms are: the ground's, the others' */
  up: number; h0: number; h: number;
  ext: MatKey; roof: MatKey; lid: 'gable' | 'deck';
  /** which side of the front its stair is on, as the front is looked out of (-1: at -x) */
  hall: -1 | 1;
  /** where the wall between the street's rooms and the yard's runs, or that there is a wide way between them */
  cut: 'deep' | 'shallow' | 'open';
  dress?: { trim: MatKey; plinth?: MatKey; bands?: MatKey; cope?: MatKey; piers?: boolean };
  /** its foot is two storeys down in the yard: the street comes to its third floor */
  feet?: boolean;
  /** a way through under it, from the street to the yard */
  arch?: boolean;
  shop?: Shop;
  /** what its floors are, from the street's up: the front room, the yard's */
  rooms: [RoomOf, RoomOf][];
  /** balconies: on which floor of the house, over which of its windows, of what */
  bal?: [floor: number, k: number, kind: 'iron' | 'boards'][];
  /** a door in the yard's wall where a window would be, for the plank that comes to it: which floor, which window */
  plank?: [floor: number, k: number];
  /** windows of its far side that would look at the next house's wall: which floor, the street's room (0) or the yard's (1) */
  blind?: [floor: number, room: 0 | 1][];
  /** so many tables down the middle of the shop's room (a canteen's) */
  tables?: number;
  seed: number;
  /** how many in the hundred of the things have a place on them */
  kept?: number;
  floor?: MatKey;
  usage?: Usage[];
}

export type Frame = { hw: number; hd: number; z0: number; z1: number; land: number; X: (a: number) => number; span: (a: number, b: number) => [number, number] };
/** measures from the stair's side: `X(a)` is `a` metres in from it */
export function frameOf(w: number, d: number, side: -1 | 1, run = 4): Frame {
  const hw = w / 2, hd = d / 2, z0 = -hd + 0.2, X = (a: number) => (side < 0 ? -hw + a : hw - a);
  return { hw, hd, z0, z1: hd - 0.2, land: z0 + run, X, span: (a, b) => (side < 0 ? [X(a), X(b)] : [X(b), X(a)]) };
}
export const boxOf = (f: Frame, a: number, b: number, z0: number, z1: number): Box => { const [x0, x1] = f.span(a, b); return { x0, x1, z0, z1 }; };

/** a balcony over the street (or the yard: `out` -1): its slab on two brackets, and what keeps one on it */
export function balcony(c: number, half: number, z: number, out: 1 | -1, kind: 'iron' | 'boards', key: MatKey = 'boards_pale', deep = 0.95): Fitting[] {
  const f: Fitting[] = [], x0 = c - half, x1 = c + half;
  const b = (k: MatKey, xa: number, xb: number, y0: number, y1: number, a: number, e: number, soft = false) => f.push({ key: k, x0: xa, x1: xb, y0, y1, z0: Math.min(z + out * a, z + out * e), z1: Math.max(z + out * a, z + out * e), ...(soft ? { soft: true } : {}) });
  b('concrete', x0, x1, -0.17, -0.03, -0.02, deep);
  b('concrete', x0 - 0.03, x1 + 0.03, -0.06, -0.025, -0.02, deep + 0.03, true);
  for (const x of [x0 + 0.18, x1 - 0.3]) { b('concrete', x, x + 0.12, -0.42, -0.17, 0, 0.3, true); b('concrete', x + 0.01, x + 0.11, -0.3, -0.17, 0.3, deep * 0.72, true); }
  if (kind === 'iron') {
    b('steel', x0, x1, 0.97, 1.01, deep - 0.05, deep - 0.01);
    for (const x of [x0, x1 - 0.04]) b('steel', x, x + 0.04, 0.97, 1.01, 0, deep - 0.05);
    for (const x of [x0, x1 - 0.04]) b('steel', x, x + 0.04, -0.03, 1.05, deep - 0.05, deep - 0.01, true);
    b('steel', x0, x1, 0.08, 0.1, deep - 0.04, deep - 0.02, true);
    // (every third bar doubled low down: the only pattern the town's smith had)
    let n = 0;
    for (let x = x0 + 0.12; x < x1 - 0.06; x += 0.12, n++) { b('steel', x - 0.007, x + 0.007, 0.1, 0.97, deep - 0.037, deep - 0.023, true); if (n % 3 === 1) b('steel', x - 0.045, x + 0.045, 0.42, 0.45, deep - 0.036, deep - 0.024, true); }
    for (const x of [x0 + 0.02, x1 - 0.02]) for (let q = 0.14; q < deep - 0.08; q += 0.13) b('steel', x - 0.007, x + 0.007, 0.0, 0.97, q - 0.007, q + 0.007, true);
  } else {
    b(key, x0, x1, 0.02, 0.98, deep - 0.05, deep - 0.01);
    for (const x of [x0, x1 - 0.04]) b(key, x, x + 0.04, 0.02, 0.98, 0, deep - 0.05);
    b('trim', x0 - 0.02, x1 + 0.02, 0.98, 1.02, deep - 0.08, deep + 0.02, true);
  }
  return f;
}

/** the front of a shop: painted boards round its window and door and a board along over them, from x0 to x1 along the front */
export function shopFront(x0: number, x1: number, z: number, key: MatKey, holes: [number, number, number][], top = 2.95): Fitting[] {
  const f: Fitting[] = [], b = (xa: number, xb: number, y0: number, y1: number, e: number) => { if (xb - xa > 0.02) f.push({ key, x0: xa, x1: xb, y0, y1, z0: z - 0.01, z1: z + e, soft: true }); };
  b(x0, x1, 2.42, top, 0.1);
  b(x0 - 0.04, x1 + 0.04, top, top + 0.07, 0.2);
  let from = x0;
  for (const [a, e, foot] of [...holes].sort((p, q) => p[0] - q[0])) { b(from, a - 0.012, -0.05, 2.42, 0.075); if (foot > 0.1) b(a - 0.012, e + 0.012, -0.05, foot, 0.11); from = e + 0.012; }
  b(from, x1, -0.05, 2.42, 0.075);
  return f;
}

/** the room over a stair's head on a roof: the stair is at the back in the corner of its side */
export function headRoom(f: Frame, side: -1 | 1, parapet: number, ext: MatKey, H = 2.35): Pick<Deck, 'walls' | 'roofs' | 'boxes' | 'h'> {
  // (its door where the last flight comes up: that is always the well's half toward +x, so by the side wall in a house whose
  // stair is on that side. It was on the other half there, over the open well, and those stairs ended at a wall)
  const [a, b] = f.span(0.2, 3.0), [p, q] = side < 0 ? f.span(1.6, 2.5) : f.span(0.45, 1.35), [o0, o1] = f.span(0, 0.2), [w0, w1] = f.span(0, 3.0), x = f.X(2.9);
  return {
    h: H,
    walls: [
      { side: 'inner', from: [a, f.land + 0.1], to: [b, f.land + 0.1], ext, int: 'int_plaster', openings: [door(p, q, 2.05)] },
      { side: 'inner', from: [x, f.z0], to: [x, f.land], ext: side < 0 ? 'int_plaster' : ext, int: side < 0 ? ext : 'int_plaster', openings: [] },
    ],
    roofs: [{ x0: w0, x1: w1, z0: -f.hd, z1: f.land + 0.2 }],
    boxes: [{ key: ext, x0: w0, x1: w1, y0: parapet + 0.07, y1: H, z0: -f.hd, z1: f.z0 }, { key: ext, x0: o0, x1: o1, y0: parapet + 0.07, y1: H, z0: f.z0, z1: f.land + 0.2 }],
  };
}

const boarded = (o: Opening, on: boolean): Opening => (on ? { ...o, boards: true } : o);

/**
 * Where a shop's board goes: within the painted board along over its window (`shopFront`: 2.42 to 2.95 up, 10 cm out,
 * a ledge on it), and beside a balcony that stands over it, on the side with more room.
 */
function boardOver(s: HouseSpec, w: number, R: number, X: (a: number) => number): { x: number; y: number; size: number } {
  const from = 3.12, to = w - (s.dress?.piers ? 0.46 : 0.26), nF = R > 6.4 ? 3 : 2, bal = s.bal?.find((q) => q[0] === (s.feet ? 3 : 1));
  const c = bal ? 3.1 + ((R - 0.1) * (bal[1] + 0.5)) / nF : 0, [a, b] = !bal ? [from, to] : c - from > to - c ? [from, c - 1.1] : [c + 1.1, to];
  const size = Math.min(0.8, (b - a) / 2.6), half = size * 1.3;
  return { x: X(Math.min(Math.max((from + to) / 2, a + half), b - half)), y: 0, size };
}

export function housePlan(w: number, d: number, s: HouseSpec): Blueprint {
  const f = frameOf(w, d, s.hall, s.feet ? 3.75 : 4), { hd, z0, z1, land, X, span } = f, R = w - 3.2;
  const deep = z1 - (land + 1.25) > 2.3, zA = s.cut === 'shallow' || !deep ? land - 0.7 : land + 1.15, H = (n: number) => (n === 0 ? s.h0 : s.h);
  const nF = R > 6.4 ? 3 : 2, nB = R > 6 ? 2 : 1, wF = (k: number, half = 0.55) => span(3.1 + ((R - 0.1) * (k + 0.5)) / nF - half, 3.1 + ((R - 0.1) * (k + 0.5)) / nF + half), wB = (k: number, half = 0.5) => span(3.1 + ((R - 0.1) * (k + 0.5)) / nB - half, 3.1 + ((R - 0.1) * (k + 0.5)) / nB + half);
  const wells: Well[] = [{ x0: span(0.2, 2.8)[0], x1: span(0.2, 2.8)[1], land, far: z0, upTo: s.up + (s.lid === 'deck' ? 1 : 0) }];
  const far = s.hall < 0 ? 'right' : 'left', near = s.hall < 0 ? 'left' : 'right', paint = (n: number, k: number): MatKey => pick(['int_plaster', 'int_painted', 'int_plaster'] as MatKey[], s.seed + n, k);
  const floors: { st: Storey; h: number; usage?: Usage[] }[] = [], sign = s.shop ? { ...boardOver(s, w, R, X), text: s.shop.text, sub: s.shop.sub, board: s.shop.board, ink: s.shop.ink, out: /brick/.test(s.ext) ? 0.05 : 0.085 } : undefined;
  const street = s.feet ? 2 : 0;
  /** a wall along the house, its face to the stair's side and its other */
  const long = (st: Storey, x: number, a: number, b: number, ops: Opening[], hallward: MatKey, away: MatKey) => (s.hall < 0 ? st.along(x, a, b, ops, hallward, away) : st.along(x, a, b, ops, away, hallward));
  for (let n = 0; n <= s.up; n++) {
    const st = new Storey(w, d), h = H(n), seed = s.seed + n * 13.7, down = !!s.feet && n < 2, zF = down ? hd - 4 : z1, rooms = s.rooms[Math.max(0, n - street)] ?? s.rooms[s.rooms.length - 1];
    st.keep(boxOf(f, 0.2, 2.8, z0, land), boxOf(f, 0.2, 2.9, land, Math.min(zF, land + 1)));
    const climbs = n < wells[0].upTo!, front: Opening[] = [], back: Opening[] = [], side: Opening[] = [], shut = (k: number) => roll(seed, k) < 0.17;
    // (a window half way up each flight)
    back.push(climbs ? win(...span(1.05, 1.95), (h + 0.2) / 2 + 0.45, h - 0.12) : win(...span(1, 2), 0.9, 2.05));
    if (down) {
      // the feet of a house of the upper street: one long low room on the yard, its front wall against the street's bank
      st.across(zF + 0.1, X(s.hall < 0 ? 0.2 : w - 0.2), X(s.hall < 0 ? w - 0.2 : 0.2), [], 'concrete', 'int_plaster');
      long(st, X(2.9), z0, zF, [door(land + 0.04, land + 0.86, 2)], paint(n, 1), paint(n, 2));
      const split = R > 6.6 && n === 0 ? 3.1 + R * 0.55 : 0;
      if (split) st.along(X(split), z0, zF, [gap(land - 0.9, land + 0.3, 2.05)], 'int_plaster', 'int_plaster');
      if (n === 0) { back.push(door(...span(w - 1.7, w - 0.7), 2.05), { ...win(...span(3.6, 4.6), 1.1, 1.9), bars: true }); }
      else for (let k = 0; k < nB; k++) back.push(boarded(win(...wB(k), 0.95, 2), shut(k)));
      st.room(boxOf(f, 3, split ? split - 0.1 : w - 0.2, z0, zF), pick(LISTS[n ? 'store' : 'cellar'], seed, 3), seed, s.kept ?? 34);
      if (split) st.room(boxOf(f, split + 0.1, w - 0.2, z0, zF), pick(LISTS.store, seed, 4), seed + 1, s.kept ?? 34);
      if (roll(seed, 5) < 0.5) st.floor([X(3 + R * 0.45), (z0 + zF) / 2]);
      side.push(...(n ? [win(z0 + 1.2, z0 + 2.2, 0.95, 2)] : []));
      st.outer('front', s.ext, [], 'int_plaster');
    } else if (s.arch && n === 0) {
      // the way through: open at both ends, the stair on the one side of it and a room on the other
      const e = 6.7;
      front.push(gap(...span(3.2, 6.4), h - 0.25), win(...span(e + 1.1, w - 1), 0.9, 2.2));
      back.push(gap(...span(3.2, 6.4), h - 0.25), { ...win(...span(e + 1.4, w - 1.4), 1.2, 2.1), bars: true });
      long(st, X(2.9), z0, z1, [door(land + 0.7, land + 1.6)], 'int_painted', 'brick_rough');
      long(st, X(e), z0, z1, [door(-0.45, 0.5)], 'brick_rough', 'int_plaster');
      st.keep(boxOf(f, 3, 6.6, z0, z1));
      st.room(boxOf(f, e + 0.1, w - 0.2, z0, z1), s.shop?.things ?? pick(LISTS.work, seed, 2), seed, s.kept ?? 40);
    } else {
      const shop = n === street && s.shop, ways: Opening[] = [];
      if (n === street) front.push(door(...span(1.05, 2.05), 2.15));
      else front.push(win(...span(1.05, 2.0), 0.9, 2.1));
      if (shop) {
        const a = span(3.5, w - 2.2), b = span(w - 1.75, w - 0.65);
        front.push(win(...a, 0.55, 2.32), door(...b, 2.3));
        st.list.push(...shopFront(...span(3.1, w - (s.dress?.piers ? 0.44 : 0.15)), hd, shop.paint, [[...a, 0.55], [...b, 0]]));
      } else for (let k = 0; k < nF; k++) {
        const b = s.bal?.find((q) => q[0] === n && q[1] === k);
        if (b) { const [p, q] = wF(k, 0.45); front.push(door(p, q, 2.2)); st.list.push(...balcony((p + q) / 2, 1.05, hd, 1, b[2])); }
        else front.push(boarded(win(...wF(k), n === street ? 0.95 : 0.8, 2.15), shut(k)));
      }
      const yard = n === 0;
      if (yard) back.push(door(...span(w - 1.75, w - 0.8), 2.1), { ...win(...span(3.8, 4.8), 1.0, 2.1), bars: true });
      else for (let k = 0; k < nB; k++) back.push(s.plank?.[0] === n && s.plank[1] === k ? door(...wB(k, 0.46), 2.1) : boarded(win(...wB(k), 0.85, 2.1), shut(k + 5)));
      if (!yard) side.push(...[win(zA + 0.9, zA + 1.9, 0.85, 2.1), win(z0 + 1.1, z0 + 2.1, 0.85, 2.1)].filter((_, k) => !s.blind?.some((q) => q[0] === n && q[1] === k)));
      // the rooms on the street and on the yard
      const low = zA < land, pw = paint(n, 3), wide = s.cut === 'open' && !shop;
      ways.push(door(Math.max(land + 0.9, zA + 0.35), Math.max(land + 0.9, zA + 0.35) + 0.9));
      if (!low) ways.push(door(land + 0.06, land + 0.92));
      long(st, X(2.9), z0, z1, ways, 'int_painted', pw);
      const at = 3.1 + R * (0.18 + 0.4 * roll(seed, 8)), xa = X(s.hall < 0 ? 3 : w - 0.2), xb = X(s.hall < 0 ? w - 0.2 : 3);
      st.across(zA, xa, xb, [wide ? gap(...span(at, at + 2.4), 2.3) : door(...span(at, at + 0.9))], pw, paint(n, 4));
      // (the yard's side of a wide house is two rooms: a kitchen and what is behind it)
      const cutB = R > 5.6 && roll(seed, 9) < 0.7 ? 3.1 + R * (0.45 + 0.12 * roll(seed, 10)) : 0, a0 = boxOf(f, 3, w - 0.2, zA + 0.1, z1), clash = cutB && at < cutB + 0.2 && at + (wide ? 2.4 : 0.9) > cutB - 0.2;
      if (cutB && !clash) {
        const mid = (z0 + zA) / 2;
        long(st, X(cutB), z0, zA - 0.1, [door(mid - 0.45, mid + 0.45)], paint(n, 5), paint(n, 6));
        st.room(boxOf(f, 3, cutB - 0.1, z0, zA - 0.1), shop ? shop.store : pick(LISTS[rooms[1]], seed, 11), seed + 2, s.kept ?? 38).room(boxOf(f, cutB + 0.1, w - 0.2, z0, zA - 0.1), pick(LISTS[shop ? 'store' : rooms[1] === 'kitchen' ? 'bed' : rooms[1]], seed, 12), seed + 3, s.kept ?? 38);
      } else st.room(boxOf(f, 3, w - 0.2, z0, zA - 0.1), shop ? shop.store : pick(LISTS[rooms[1]], seed, 11), seed + 2, s.kept ?? 38);
      if (shop) {
        // a counter across the shop, the shelves behind it and along its walls
        const [c0, c1] = span(3.9, w - 2.2), n2 = Math.floor((c1 - c0) / 2.02);
        for (let k = 0; k < n2; k++) st.top('lab_counter', c0 + 1.01 + k * 2.02, zA + 1.35, 0, k === 0 ? 1 : 0);
        for (let k = 0; k < (s.tables ?? 0); k++) { const x = X(4.1 + (k + 0.5) * ((w - 5.4) / s.tables!)); const z = (zA + 1.65 + z1) / 2; st.top('WoodenTable_01', x, z, 0, roll(seed, 50 + k) < 0.6 ? 1 : 0).put('painted_wooden_stool', x - 1.16, z, 0.4 * k); }
        st.room(a0, shop.things, seed + 1, 74).floor([X(w - 1.3), z1 - 1.1]);
      } else st.room(a0, pick(LISTS[rooms[0]], seed, 13), seed + 1, s.kept ?? 38);
      if (roll(seed, 14) < 0.45) st.floor([X(3 + R * 0.5), (zA + z1) / 2]);
      if (roll(seed, 15) < 0.3) st.floor([X(1.4), z1 - 1.2]);
      st.lamp(h, X(3 + R / 2), (zA + z1) / 2);
    }
    if (!down) st.outer('front', s.ext, front, n === street && s.shop ? 'office_wall' : 'int_plaster');
    st.outer('back', s.ext, back).outer(far, s.ext, side).outer(near, s.ext, n > street && n > 0 ? [win(z1 - 2.1, z1 - 1.2, 0.9, 2.1)] : []);
    floors.push({ st, h, usage: n === street && s.shop ? s.shop.usage : s.usage });
  }
  const [g, ...rest] = floors, levels: Level[] = rest.map((q, k) => ({ h: q.h, int: 'int_plaster', floor: s.feet && k === 0 ? 'planks' : k % 2 ? 'floor_lino' : 'floor_wood', walls: q.st.walls as WallDef[], furniture: q.st.f.furniture, loot: q.st.f.loot, ...(q.usage ? { usage: q.usage } : {}) }));
  const base = floors.slice(0, street).reduce((y, q) => y + q.h + 0.2, 0);
  let deck: Deck | undefined;
  if (s.lid === 'deck') {
    const p = 0.8, head = headRoom(f, s.hall, p, s.ext), r = new Storey(w, d);
    if (roll(s.seed, 70) < 0.8) r.floor([X(w - 1.6), z0 + 1.2]);
    deck = {
      parapet: p, ...head, boxes: [
        ...head.boxes,
        // (the kitchens' chimney, and a hatch the roofers used)
        { key: 'brick_red', x0: X(w - 2.2) - 0.45, x1: X(w - 2.2) + 0.45, y0: 0, y1: 1.5, z0: -0.4, z1: 0.3 }, { key: 'concrete', x0: X(w - 2.2) - 0.53, x1: X(w - 2.2) + 0.53, y0: 1.5, y1: 1.58, z0: -0.48, z1: 0.38, soft: true },
      ],
      furniture: r.f.furniture, loot: r.f.loot,
    };
  }
  const dr = s.dress;
  return {
    w, d, h: s.h0, ext: s.ext, int: 'int_plaster', floor: s.floor ?? (s.feet ? 'floor_concrete' : s.shop ? 'floor_quarry' : s.arch ? 'floor_concrete' : 'floor_wood'), roof: s.lid === 'deck' ? 'bitumen' : s.roof, roofType: s.lid === 'deck' ? 'flat' : 'gable',
    walls: g.st.walls, furniture: g.st.f.furniture, loot: g.st.f.loot, levels, wells, ...(deck ? { deck } : {}),
    fittings: floors.map((q, level) => ({ level, list: q.st.list })),
    ...(dr ? { dress: { plinth: { h: 0.5, key: dr.plinth ?? 'plinth' }, trim: dr.trim, ...(dr.bands ? { bands: dr.bands } : {}), ...(dr.cope ? { cope: dr.cope } : {}), ...(dr.piers ? { piers: { front: [-w / 2 + 0.22, w / 2 - 0.22], w: 0.4, key: dr.trim } } : {}) } } : {}),
    ...(sign ? { sign: { ...sign, y: base + 2.68 } } : {}),
    usage: s.shop && !street ? s.shop.usage : s.usage ?? ['Town'],
  };
}
