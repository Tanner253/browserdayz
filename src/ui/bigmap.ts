// The map, opened large (M), drawn as the owner's picture of it is (2026-10-17: "can we make our map like better?"):
// the land in its own colours (PAPER: deep green country varying with height and wet ground, golden desert, the
// canyon's banded red rock, snow, deep water), lit from the north-west so its shape stands up off the sheet, every
// tree a canopy, cream roads cased in dark, dark roofs, a grid of hundred-metre squares lettered across and numbered
// down; big names for the regions and an icon by each place; a title, a compass, a legend, a scale and the square
// under the pointer, round a worn edge.
//
// It can be looked into: the wheel (or two fingers) brings it nearer about wherever it is pointed at, a drag
// moves it, and there are buttons for both and one that goes back to where you stand. It has a way out that can
// be seen (an X in its corner: asked for, for phones above all, which have no M and no Esc).
//
// And it says where things are to be had. Every building that has anything in it is outlined in the colour of
// the step of the map it is on (src/sim/tiers.ts), each step switched on and off from the bar along its top;
// pointed at, a building says what kind of thing is kept there: medical, military, what a house has. (Asked for:
// "allow the player to zoom in on the map and we should redo the map it doesnt look very official like a
// military map, lets add an x button", and "a filter overlay to the in game map to toggle the loot tier and
// locations so in game i can see where the good loot is". It had a dot for every place a thing can lie, a count
// of them on each button and a list of the things themselves, and was told: "we dont need an individual dot for
// each spawn simply list what category of loot exists at that building and make the building outline the color
// of the tier / dont need to list items or show how many spots spawn loot".)
//
// The small round map in the corner of the screen is another thing (minimap.ts) and is as it was.

import { WAY } from '../sim/sites';
import '../core/breathe';
import { bookmark, setBookmark } from './bookmark';
import './bigmap-names';
import type { Mark } from './bigmap-names';
import { TOUCH } from '../core/device';
import type { GasZone } from '../sim/gas';
import { TIERS, type Tier } from '../sim/tiers';
import '../world/outline';
import '../sim/items';
import '../world/zona';
import '../world/worldgen/west-water';
import { BUILDING_FOOTPRINT, SQUARE_HALF, WORLD_X0, WORLD_X1, WORLD_Z0, WORLD_Z1, type World } from '../world/worldgen';
import type { MenuSpot } from './hud';
import { vehicleMark } from './minimap';
import './minimap';
import type { TraderMark } from './minimap';
import { RECYCLER_MARK, STALLS, STALL_MARK } from '../sim/camp';
import { peopleMethods } from './bigmap/people';
import { sheetMethods } from './bigmap/sheet';
import { drawMethods } from './bigmap/draw';

type Pt = { x: number; z: number };
/** what stands about the world now, as the corner map is told it */
export interface MapLive {
  jeeps: (Pt & { k?: number })[];
  wells: Pt[];
  traders: TraderMark[];
  drops: Pt[];
  pings: (Pt & { at: number })[];
}

/** metres between the lines of the grid, and between contour lines (every fifth is drawn heavier) */
export const GRID = 100, CONTOUR = 25;
/** written beside the line past which a tag is worth nothing; its arrow is drawn, `ARROW` ems of room for it: the map's letters have
 *  none, and Windows went through its own for one, 40 to 500 ms of a frame (2026-12-27) */
export const NO_TAGS = 'NO TAGS', ARROW = 0.72;
/** the first column of the grid, counted from the square's corner (its lines are laid from there): the one the world's west edge falls in */
export const COL0 = Math.floor((WORLD_X0 + SQUARE_HALF) / GRID);
/**
 * A column's name, counted from the world's west edge: A to Z, then AA, AB... (the same on the band along the top and in
 * each square's corner, so that whoever says "I'm in C12" is found there). `k`: its west line is -SQUARE_HALF + k * GRID.
 */
export function colName(k: number) {
  let n = k - COL0, s = '';
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return s;
}
/** how near it can be brought: 1 is the whole sheet */
const NEAREST = 9;
/** a part of the world printed: its north-west corner, its south-east, and how many pixels to a metre */
export interface Area { x0: number; z0: number; x1: number; z1: number; S: number }
/** a part printed: its picture, where its corner is, and its pixels to a metre */
export interface Sheet { c: HTMLCanvasElement; x0: number; z0: number; S: number }
export const INK = '#1d1b16';
/** the land's colours, as the owner's picture has them: deep, before the light and shade are laid over them */
export const PAPER = {
  lush: [74, 118, 50], dry: [132, 140, 76], field: [104, 132, 58],
  sand: [214, 172, 104], dune: [230, 198, 136], red: [168, 80, 48], stone: [124, 112, 94],
  snow: [234, 237, 240], shallow: [72, 128, 160], deep: [30, 70, 108],
};
/** a smooth noise of the world's own, 0 to 1, over squares `cell` metres across: what the country's colour varies by */
export function vnoise(x: number, z: number, cell: number): number {
  const fx = x / cell, fz = z / cell, ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
  const at = (a: number, b: number) => {
    let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const sx = tx * tx * (3 - 2 * tx), sz = tz * tz * (3 - 2 * tz);
  return (at(ix, iz) * (1 - sx) + at(ix + 1, iz) * sx) * (1 - sz) + (at(ix, iz + 1) * (1 - sx) + at(ix + 1, iz + 1) * sx) * sz;
}
export const mix = (a: number[], b: number[], t: number) => a.map((v, j) => v + (b[j] - v) * t);
/** the regions, named large across the land they are (the owner's picture: SAND DUNES, RED CANYON), world metres */
export const REGIONS: { name: string; x: number; z: number; colour: string }[] = [
  { name: 'THE DESERT', x: -3150, z: -520, colour: '#f3dfb0' },
  { name: 'RED CANYON', x: -2380, z: 120, colour: '#f2c0a0' },
  { name: 'THE GREEN WEST', x: -1250, z: -600, colour: '#d6ecc0' },
  { name: 'THE VALLEY', x: 120, z: -560, colour: '#d6ecc0' },
];
/** the mark by a place's name, by its kind */
export const ICON: Partial<Record<MenuSpot['kind'], string>> = { town: '⌂', police: '★', clinic: '✚', shop: '◆', trader: '$', army: '✦', site: '▲', gas: '☣' };
/** where the peak's snow lies, metres (the ridge's crest, 95 to 128 m, is under it) */
export const SNOW_ON = 132;
const TIER_IDS: Tier[] = [1, 2, 3, 4, 5];
const KEPT = 'zona.map';
/** a tier's colour on the sheet: its own, but for the first, which is a pale one made for a dark ground */
export const onPaper = (t: Tier) => (t === 1 ? '#8d846c' : TIERS[t].colour);
/** what a kind of building is called */
const CALLED: Record<string, string> = {
  house_small: 'House', house_brick: 'Brick house', house_two: 'Two-floor house', townhouse: 'Brick townhouse', shanty: 'Plank house', cabin: 'Cabin', hut: 'Long hut',
  barn: 'Barn', shed: 'Shed', garage: 'Workshop', store: 'Shop', clinic: 'Clinic', police: 'Police station', police_hq: 'Police headquarters', hospital: 'Hospital', barracks: 'Barracks', guardpost: 'Guard post', tower: 'Watchtower', tent: 'Army tent',
  // (the new towns', 2026-10-16)
  cathedral: 'Cathedral', cathedral_arm: 'Cathedral', cathedral_apse: 'Cathedral', belfry: 'Belfry', cells: "Monks' cells", refectory: 'Refectory', abbot: "Abbot's house",
  tavern: 'Tavern', merchant: "Merchant's house", smithy: 'Smithy', izba: 'Log house', izba_two: 'Two-floor log house', izba_wet: 'Flooded log house', chapel: 'Chapel', sawmill: 'Sawmill',
  works_hall: 'Works hall', works_office: 'Works office', zavod_flats: "Workers' flats", boathouse: 'Boathouse', smokehouse: 'Smokehouse', barn_sunk: 'Sunken barn',
};
/** the kinds of thing kept in a place, by what the place is said to be used for (what is not here says where a place is, not what is in it) */
const KIND: Record<string, string> = { Village: 'Residential', Town: 'Residential', Farm: 'Farm', Industrial: 'Industrial', Military: 'Military', Hunting: 'Hunting', Medic: 'Medical', Hospital: 'Medical', Police: 'Police', Shop: 'Food and supplies', Bunker: 'Military' };

/** a building with something in it: where it stands, its step of the map, and the kinds of thing kept there */
interface Held { name: string; x: number; z: number; rot: number; w: number; d: number; tier: Tier; kinds: string[]; gas: boolean }

/** `key`: the legend unfolded; `v`: 2 since the cars were off unless asked for (2026-10-19), what was kept before saying nothing of them */
interface Shown { tiers: Tier[]; names: boolean; wells: boolean; cars: boolean; grid: boolean; key: boolean; v?: number }

/** somebody on the server, as an admin's map shows them: where, which way they face, and how they are */
export interface MapPerson { id?: number; x: number; z: number; name: string; yaw?: number; dead?: boolean; faint?: boolean; staff?: boolean; asleep?: boolean; away?: boolean; seat?: boolean; hp?: number; flags?: number }
/** what can be done to somebody from the map: the list that opens when their dot is clicked (`select` is the click itself) */
export type PersonAct = 'select' | 'goto' | 'bring' | 'watch' | 'message' | 'panel';
/**
 * How an admin has their map show people: kept by the browser (2026-10-13: "allow admin map customization controls
 * to change the players name color and other helpful things").
 */
export interface AdminShown {
  /** everybody's dot, at all */
  on: boolean;
  names: boolean;
  /** the colour of the names, and their size and the dots' (CSS pixels) */
  colour: string;
  size: number;
  dot: number;
  facing: boolean;
  hp: boolean;
  flags: boolean;
  dead: boolean;
  /** bodies left behind, and those whose game is not answering */
  asleep: boolean;
  /** where each has been in the last minute */
  trail: boolean;
  /** a ring of so many metres round the admin and round whoever is picked (0: none) */
  ring: number;
  /** the box of these settings is unfolded */
  open: boolean;
}
export const ADMIN_KEPT = 'zona.map.admin';
// (on a phone the box opens folded: the sheet is small there)
export const ADMIN_SHOWN: AdminShown = { on: true, names: true, colour: '#1d1b16', size: 12, dot: 4.5, facing: true, hp: false, flags: true, dead: true, asleep: true, trail: false, ring: 0, open: !TOUCH };
/** a trail is this long, seconds, and has a point for every so many metres gone */
export const TRAIL_S = 60, TRAIL_STEP = 3;
export const DOT = { player: '#1f5fd0', staff: '#7a3fd0', away: '#c98a1e', asleep: '#7d8a99', dead: '#6b6b63' };

export class BigMap {
  root: HTMLDivElement;
  open = false;
  /** asked to be shut (its X, or a tap outside it) */
  onClose: () => void = () => {};
  /** everybody on the server, where they stand (an admin's map alone): each a dot with their name by it */
  people: MapPerson[] = [];
  /**
   * Told again and again while an admin has the map open (twice a second: see `feedMap` in game.ts), so that the
   * dots move as people do. 2026-10-13: "the admin map needs to have LIVE updates and i want to see a dot where
   * the player is". Nothing is laid out here but the list of names to pick from, and that only when who is on changes.
   */
  setPeople(list: MapPerson[]) {
    if (!list.length && !this.people.length) return;
    this.people = list;
    this.dirty = true;
    const now = performance.now() / 1000;
    if (this.adm.trail) {
      for (const q of list) {
        if (q.id === undefined || q.dead) continue;
        const t = this.trails.get(q.id) ?? [], last = t[t.length - 1];
        if (!last || Math.hypot(last.x - q.x, last.z - q.z) >= TRAIL_STEP) t.push({ x: q.x, z: q.z, at: now });
        while (t.length && now - t[0].at > TRAIL_S) t.shift();
        this.trails.set(q.id, t);
      }
      for (const id of this.trails.keys()) if (!list.some((q) => q.id === id)) this.trails.delete(id);
    } else if (this.trails.size) this.trails.clear();
    if (this.sel && !list.some((q) => q.id === this.sel)) this.pick(0);
    const key = list.map((q) => `${q.id}:${q.name}`).join('|');
    if (key !== this.peopleKey) {
      this.peopleKey = key;
      this.listPeople();
    }
  }
  /** the others in the player's party, where they stand (src/game/party.ts marks): a green dot each and their name */
  mates: { x: number; z: number; name: string }[] = [];
  /** the stop the pass in the pockets is for, and the way down told beside the map: nothing until a pass has been held */
  next: { x: number; z: number; name: string } | null = null;
  setWay(step: number) {
    const was = this.next;
    this.next = step > 0 ? WAY[step] : null;
    if (this.next === was) return;
    this.dirty = true;
    const box = this.root.querySelector<HTMLElement>('.hm-down');
    if (!box) return;
    box.hidden = !this.next;
    box.innerHTML = `<b>The way down</b>${WAY.map((w, k) => `<p class="${k < step ? 'done' : k === step ? 'now' : ''}">${w.say}</p>`).join('')}`;
  }
  setMates(list: { x: number; z: number; name: string }[]) {
    if (!list.length && !this.mates.length) return;
    this.mates = list;
    this.dirty = true;
  }
  /** what an admin does to somebody from the map (see PersonAct): null, and a dot is only a dot */
  onPerson: ((id: number, what: PersonAct) => void) | null = null;
  admin = false;
  adm: AdminShown = { ...ADMIN_SHOWN };
  /** the box of an admin's settings on the map, and the short list that opens on a dot that is clicked */
  admBox = document.createElement('div');
  whoBox = document.createElement('div');
  /** whoever is picked (their number; 0, nobody) */
  sel = 0;
  trails = new Map<number, { x: number; z: number; at: number }[]>();
  peopleKey = '';

  /** a place on the sheet right-clicked (an admin goes there): null, and a right-click is nothing */
  onPick: ((x: number, z: number) => void) | null = null;
  sheet: Sheet[] | null = null;
  /** the Zona's line round the towns, in world metres, made once (it never changes) */
  zonaPath: Path2D | null = null;
  /** pixels of the sheet to a metre: finer on a computer, which has the memory for it and looks closer */
  S = TOUCH ? 1 : 2;
  view: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  tip: HTMLElement;
  key: HTMLElement;
  zoom = 1;
  at: Pt = { x: 0, z: 0 };
  me = { x: 0, z: 0, yaw: 0 };
  dirty = true;
  // (the cars and the legend off until asked for, the owner, 2026-10-19: "this map looks too busy")
  // (cars shown, as they always were: hidden by default for a night, 2026-10-20, they read as no cars at all, the owner:
  // "cars are not spawning on the game")
  shown: Shown = { tiers: [...TIER_IDS], names: true, wells: true, cars: true, grid: true, key: false, v: 3 };
  /** the places' marks where they were last drawn (see `layNames`), and the one pointed at, whose name is written by it */
  laid: Mark[] = [];
  hot: MenuSpot | null = null;
  /** fingers (or the mouse button) down on it, and how far apart two of them were */
  down = new Map<number, { x: number; y: number }>();
  pinch = 0;
  dragged = 0;
  /** the last tap on the sheet, for a double one (which sets or takes off the bookmark) */
  lastTap = { t: -1e9, x: 0, y: 0 };

  held: Held[] = [];

  constructor(
    public world: World,
    points: { x: number; z: number; tier?: Tier; usage: string[]; building: string }[],
    public spots: MenuSpot[],
    public gases: GasZone[],
    public live: () => MapLive,
  ) {
    // every building, with the step its places are on (most of them) and the kinds of thing they are for
    const inside = new Map<string, typeof points>();
    for (const q of points) inside.set(q.building, [...(inside.get(q.building) ?? []), q]);
    const most = <T,>(list: T[]) => {
      const n = new Map<T, number>();
      for (const v of list) n.set(v, (n.get(v) ?? 0) + 1);
      return [...n].sort((a, b) => b[1] - a[1]).map(([v]) => v);
    };
    const kinds = (list: typeof points) => most(list.flatMap((q) => q.usage.map((u) => KIND[u]).filter(Boolean)));
    for (const b of world.buildings) {
      const list = inside.get(b.id);
      if (!list?.length) continue;
      inside.delete(b.id);
      const [w, d] = BUILDING_FOOTPRINT[b.type];
      this.held.push({ name: CALLED[b.type] ?? 'Building', x: b.x, z: b.z, rot: b.rot, w, d, tier: most(list.map((q) => q.tier ?? 1))[0], kinds: kinds(list), gas: list.some((q) => q.usage.includes('Gas')) });
    }
    // (The fort is no building of the sheet's either, and was marked with the bunker: seventy places of it counted
    // into the bunker's box, and nothing on the map where the fort stands. It is its own mark, and of the fourth
    // step whatever each room of it is: 2026-10-13, "castle is T4 loot and needs to render that color on the map".
    // As wide as its places within the walls lie.)
    const fort = inside.get('castle');
    if (fort?.length && world.castle) {
      inside.delete('castle');
      const C = world.castle, off = fort.filter((q) => (q.tier ?? 1) >= 3).map((q) => Math.hypot(q.x - C.x, q.z - C.z)).sort((m, n) => m - n);
      const wide = Math.min(90, Math.max(30, 2 * (off[Math.floor(off.length * 0.9)] ?? 15) + 6));
      const named = spots.find((q) => q.x === C.x && q.z === C.z)?.name ?? 'The fort';
      // (of the fifth since 2026-10-18: "orlanoy tier 5")
      this.held.push({ name: named, x: C.x, z: C.z, rot: C.rot, w: wide, d: wide, tier: 5, kinds: kinds(fort), gas: false });
    }
    // (and a wreck with things about it: each where it lies)
    const wrecks = inside.get('wreck');
    if (wrecks?.length) {
      inside.delete('wreck');
      const groups: (typeof points)[] = [];
      for (const q of wrecks) {
        const g = groups.find((list) => Math.hypot(list[0].x - q.x, list[0].z - q.z) < 40);
        if (g) g.push(q);
        else groups.push([q]);
      }
      for (const g of groups) {
        const x = g.reduce((m, q) => m + q.x, 0) / g.length, z = g.reduce((m, q) => m + q.z, 0) / g.length;
        this.held.push({ name: 'A wreck', x, z, rot: 0, w: 9, d: 9, tier: most(g.map((q) => q.tier ?? 1))[0], kinds: kinds(g), gas: false });
      }
    }
    // (Kalat's pieces, each cave of the pass and the cache on its floor, the ruined houses before the fort: each its own
    // mark where its places lie, of the step they are on. Until 2026-10-16 all of them were counted into the bunker's
    // box below. The basements' places are under houses that are marked already.)
    inside.delete('cellar');
    const own = (key: string, name: (k: string) => string) => {
      for (const k of [...inside.keys()].filter((q) => q === key || q.startsWith(key + '_'))) {
        const list = inside.get(k)!;
        inside.delete(k);
        const x = list.reduce((m, q) => m + q.x, 0) / list.length, z = list.reduce((m, q) => m + q.z, 0) / list.length;
        const off = list.map((q) => Math.hypot(q.x - x, q.z - z)).sort((m, n) => m - n), wide = Math.min(60, Math.max(10, 2 * (off[Math.floor(off.length * 0.9)] ?? 4) + 6));
        this.held.push({ name: name(k), x, z, rot: 0, w: wide, d: wide, tier: most(list.map((q) => q.tier ?? 1))[0], kinds: kinds(list), gas: false });
      }
    };
    own('ruins', () => 'Kalat');
    own('cave', (k) => (/floor/.test(k) ? 'The pass: its cache' : `Cave: ${k.slice(5)}`));
    own('hamlet', () => 'Ruined houses');
    // (and what is in no building on the sheet, which is the bunker under its hill: marked where its way in is)
    const rest = [...inside.values()].flat();
    if (rest.length) {
      const tier = most(rest.map((q) => q.tier ?? 1))[0], at = spots.find((q) => q.tier === tier && q.label) ?? { x: rest[0].x, z: rest[0].z, name: 'Bunker' };
      this.held.push({ name: at.name, x: at.x, z: at.z, rot: 0, w: 14, d: 14, tier, kinds: kinds(rest), gas: false });
    }
    try {
      const was = JSON.parse(localStorage.getItem(KEPT) ?? 'null') as Partial<Shown> | null;
      // (what was kept with the cars hidden by default, v 2, is not held to for the cars: they are shown again)
      if (was && was.v !== 3) delete was.cars;
      if (was && Array.isArray(was.tiers)) this.shown = { ...this.shown, ...was, tiers: was.tiers.filter((t) => TIER_IDS.includes(t)), v: 3 };
    } catch {
      /* nothing kept: everything shown */
    }
    this.root = document.createElement('div');
    this.root.className = 'hud-map';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="hm-sheet">
        <div class="hm-bar">
          <div class="hm-title"><b>MAP</b><span>GRID ${GRID} M · CONTOURS ${CONTOUR} M</span></div>
          <div class="hm-tiers" title="The loot is worse in the west and better to the east: the coast is tier 1, the bunker tier 5"><span class="hm-way"><span class="hm-long">West</span><span class="hm-short">W</span></span>${TIER_IDS.map((t) => `<button type="button" data-tier="${t}" style="--c:${TIERS[t].colour}"><i></i><span class="hm-long">Tier&nbsp;</span><span class="hm-short">T</span>${t}</button>`).join('')}<span class="hm-way"><span class="hm-long">East</span><span class="hm-short">E</span> &#8594;</span></div>
          <div class="hm-show">
            <button type="button" data-show="names">Names</button>
            <button type="button" data-show="wells">Wells</button>
            <button type="button" data-show="cars">Cars</button>
            <button type="button" data-show="grid">Grid</button>
          </div>
          <div class="hm-zoom">
            <button type="button" data-zoom="-1" aria-label="Further off">−</button>
            <button type="button" data-zoom="1" aria-label="Nearer">+</button>
            <button type="button" data-zoom="0" aria-label="Where I am">Me</button>
          </div>
          <button type="button" class="hm-x" aria-label="Close the map">✕</button>
        </div>
        <div class="hm-view"><canvas></canvas>
          <div class="hm-frame" aria-hidden="true">
            <div class="hm-cart"><b>ZONA</b><span>SURVIVE · LOOT · EXTRACT</span></div>
            <svg class="hm-rose" viewBox="-60 -60 120 120"><circle r="44" class="o"/><circle r="36" class="d"/><polygon points="0,-40 6,0 0,40 -6,0" class="ns"/><polygon points="-40,0 0,-6 40,0 0,6" class="ew"/><polygon points="0,-40 6,0 -6,0" class="n"/><text y="-47">N</text><text y="57" class="s">S</text><text x="53" y="4" class="s">E</text><text x="-53" y="4" class="s">W</text></svg>
            <div class="hm-legend"><button type="button" class="hm-fold">Key</button><div class="hm-rows"><div><i>⌂</i>Town</div><div><i>★</i>Police</div><div><i>✚</i>Medical</div><div><i>✦</i>Army</div><div><i>▲</i>Site</div><div><i>☣</i>Gas</div>${Object.entries(STALL_MARK).map(([k, m]) => `<div><i class="tc" style="background:${m.colour}">${m.letter}</i>Trader: ${STALLS[k as keyof typeof STALLS].name.toLowerCase()}</div>`).join('')}<div><i class="tc" style="background:${RECYCLER_MARK.colour}">${RECYCLER_MARK.letter}</i>Recycler</div><div><i class="rd"></i>Road</div><div><i class="tr"></i>Track</div><div class="v"><i class="vk"><canvas data-k="0" width="48" height="32"></canvas></i>UAZ</div><div class="v"><i class="vk"><canvas data-k="1" width="48" height="32"></canvas></i>Police car</div><div class="v"><i class="vk"><canvas data-k="2" width="48" height="32"></canvas></i>Helicopter</div></div></div>
            <div class="hm-sector"><span>SECTOR</span><b>—</b></div>
          </div>
          <div class="hm-tip" hidden></div></div>
        <div class="hm-key"></div>
        <div class="hm-down" hidden></div>
      </div>`;
    this.view = this.root.querySelector('canvas')!;
    this.g = this.view.getContext('2d')!;
    this.tip = this.root.querySelector('.hm-tip')!;
    this.key = this.root.querySelector('.hm-key')!;
    this.say(null);
    this.marks();
    this.buildAdmin(this.root.querySelector<HTMLElement>('.hm-view')!);

    this.root.querySelector('.hm-x')!.addEventListener('click', () => this.onClose());
    // (a press on the dark round the sheet is a way out too)
    this.root.addEventListener('pointerdown', (e) => {
      if (e.target === this.root) this.onClose();
    });
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('[data-tier]')) {
      const t = Number(b.dataset.tier) as Tier;
      b.addEventListener('click', () => {
        this.shown.tiers = this.shown.tiers.includes(t) ? this.shown.tiers.filter((q) => q !== t) : [...this.shown.tiers, t];
        this.keep();
        this.say(t);
      });
      b.addEventListener('pointerenter', () => this.say(t));
      b.addEventListener('pointerleave', () => this.say(null));
    }
    // (the legend's vehicles, drawn as the sheet draws them)
    for (const c of this.root.querySelectorAll<HTMLCanvasElement>('.hm-legend canvas[data-k]')) {
      const g = c.getContext('2d');
      if (g) vehicleMark(g, c.width / 2 - (c.dataset.k === '2' ? 1 : 0), c.height / 2 + 1, 9.5, Number(c.dataset.k), '#211c14', 2.4);
    }
    // (the legend folded to its button until it is opened, and kept as it was left)
    this.root.querySelector('.hm-fold')!.addEventListener('click', () => {
      this.shown.key = !this.shown.key;
      this.keep();
    });
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('[data-show]')) {
      b.addEventListener('click', () => {
        const k = b.dataset.show as 'names' | 'wells' | 'cars' | 'grid';
        this.shown[k] = !this.shown[k];
        this.keep();
      });
    }
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('[data-zoom]')) {
      b.addEventListener('click', () => {
        const d = Number(b.dataset.zoom);
        if (d) this.nearer(d > 0 ? 1.6 : 1 / 1.6);
        else {
          this.at = { x: this.me.x, z: this.me.z };
          if (this.zoom < 2.5) this.zoom = 2.5;
          this.clamp();
        }
      });
    }

    const v = this.view;
    v.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = v.getBoundingClientRect();
      this.nearer(e.deltaY < 0 ? 1.25 : 1 / 1.25, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    }, { passive: false });
    v.addEventListener('pointerdown', (e) => {
      try {
        v.setPointerCapture(e.pointerId);
      } catch {
        /* a pointer that is already gone */
      }
      this.down.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.dragged = 0;
      this.pinch = 0;
    });
    v.addEventListener('pointermove', (e) => {
      const was = this.down.get(e.pointerId), r = v.getBoundingClientRect();
      if (this.admin && this.adm.open) this.sayAt((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
      if (!was) return void this.point((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, e.clientX - r.left, e.clientY - r.top);
      const k = this.perMetre() * (r.width / v.width);
      if (this.down.size === 1) {
        // one finger, or the mouse held down: the sheet goes with it
        this.at.x -= (e.clientX - was.x) / k;
        this.at.z -= (e.clientY - was.y) / k;
        this.dragged += Math.abs(e.clientX - was.x) + Math.abs(e.clientY - was.y);
        // (and the short list that was open on a dot is put away: the dot is no longer under it)
        if (this.dragged >= 6) this.whoBox.hidden = true;
      }
      was.x = e.clientX;
      was.y = e.clientY;
      if (this.down.size === 2) {
        // two fingers: nearer as they part, about the point between them
        const [a, b] = [...this.down.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinch > 0 && d > 0) this.nearer(d / this.pinch, ((a.x + b.x) / 2 - r.left) / r.width, ((a.y + b.y) / 2 - r.top) / r.height);
        this.pinch = d;
        this.dragged = 99;
      }
      this.clamp();
      this.tip.hidden = true;
    });
    const up = (e: PointerEvent) => {
      if (!this.down.delete(e.pointerId)) return;
      this.pinch = 0;
      // (a tap, on a phone: what is tapped says what it is, as a thing pointed at does)
      const r = v.getBoundingClientRect();
      if (this.dragged >= 6 || e.type !== 'pointerup') return;
      // (to an admin, a click on somebody's dot picks them: see `clickPerson`)
      if (e.button === 0 && this.clickPerson((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, e.clientX - r.left, e.clientY - r.top)) return;
      if (e.button === 0 && this.doubleTap(e, r)) return;
      this.point((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, e.clientX - r.left, e.clientY - r.top);
    };
    v.addEventListener('pointerup', up);
    v.addEventListener('pointercancel', up);
    v.addEventListener('pointerleave', () => {
      this.tip.hidden = true;
      this.hold(null);
    });
    v.addEventListener('contextmenu', (e) => {
      if (!this.onPick) return;
      e.preventDefault();
      const r = v.getBoundingClientRect(), k = this.perMetre();
      this.onPick(this.at.x + (((e.clientX - r.left) / r.width - 0.5) * v.width) / k, this.at.z + (((e.clientY - r.top) / r.height - 0.5) * v.height) / k);
    });
    window.addEventListener('resize', () => (this.dirty = true));
  }

  /**
   * A second tap close to the first and soon after it: the bookmark goes there, or, made on the bookmark itself, comes
   * off. (pointerup and not dblclick, so that a finger on a phone does it as a mouse does.)
   */
  doubleTap(e: PointerEvent, r: DOMRect): boolean {
    const now = performance.now(), was = this.lastTap;
    const twice = now - was.t < 350 && Math.hypot(e.clientX - was.x, e.clientY - was.y) < 24;
    this.lastTap = twice ? { t: -1e9, x: 0, y: 0 } : { t: now, x: e.clientX, y: e.clientY };
    if (!twice) return false;
    const v = this.view, k = this.perMetre();
    const wx = this.at.x + (((e.clientX - r.left) / r.width - 0.5) * v.width) / k, wz = this.at.z + (((e.clientY - r.top) / r.height - 0.5) * v.height) / k;
    // (on the pin is within a fingertip of its head, which stands above the place it marks)
    const pin = bookmark(), cssK = k * (r.width / v.width);
    const onPin = pin && Math.hypot((wx - pin.x) * cssK, (wz - pin.z) * cssK + 16) < 20;
    setBookmark(onPin ? null : { x: wx, z: wz });
    this.tip.hidden = true;
    this.dirty = true;
    return true;
  }

  // ------------------------------------------------------------------ opened and shut

  /**
   * @param x,z where the player stands: the sheet opens about them, as near as the old square was whole (it opened on
   * the square wherever they were, and in the west they were off it: the owner, 2026-10-17, "when i open the map it
   * shows it only on the old map ... zoomed in on the player by default")
   */
  show(x: number, z: number) {
    this.open = true;
    this.root.hidden = false;
    this.me.x = x;
    this.me.z = z;
    // (opened on the whole map, as far out as it goes, the owner, 2026-10-17: "the map by default should be completely
    // zoomed out"; nought until the picture's size is known, see `update`)
    this.zoom = 0;
    this.at = { x: (WORLD_X0 + WORLD_X1) / 2, z: (WORLD_Z0 + WORLD_Z1) / 2 };
    this.down.clear();
    this.tip.hidden = true;
    this.whoBox.hidden = true;
    this.sheet ??= this.print();
    this.press = null;
    this.dirty = true;
  }

  hide() {
    this.open = false;
    this.root.hidden = true;
  }

  /**
   * The printed sheet drawn into another canvas, `k` pixels a metre with the world's x, z at its middle (the death
   * screen's map of beds: src/ui/spawn-map.ts). Printed first if it is not yet.
   */
  paintSheet(g: CanvasRenderingContext2D, W: number, H: number, x: number, z: number, k: number) {
    this.sheet ??= this.print();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#15170f';
    g.fillRect(0, 0, W, H);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    for (const s of this.sheet) {
      g.setTransform(k / s.S, 0, 0, k / s.S, W / 2 + (s.x0 - x) * k, H / 2 + (s.z0 - z) * k);
      g.drawImage(s.c, 0, 0);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  keep() {
    try {
      localStorage.setItem(KEPT, JSON.stringify(this.shown));
    } catch {
      /* a browser that keeps nothing */
    }
    this.marks();
    this.dirty = true;
  }

  /** the buttons say what is switched on */
  marks() {
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('[data-tier]')) b.classList.toggle('on', this.shown.tiers.includes(Number(b.dataset.tier) as Tier));
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('[data-show]')) b.classList.toggle('on', this.shown[b.dataset.show as 'names']);
    const key = this.root.querySelector('.hm-legend')!;
    key.classList.toggle('open', this.shown.key);
    key.classList.toggle('nocars', !this.shown.cars);
  }

  /** the line under the sheet: what a step of the map is, or how the sheet is read */
  say(t: Tier | null) {
    const T = t ? TIERS[t] : null;
    this.key.innerHTML = T
      ? `<b style="color:${T.colour}">${T.name}</b><span>${T.where}.</span>`
      : `<span>A building is outlined in the colour of its tier. ${TOUCH ? 'Tap' : 'Point at'} one for the kind of loot kept there. ${TOUCH ? 'Two fingers bring it nearer, one moves it.' : 'The wheel brings it nearer, a drag moves it.'} ${TOUCH ? 'Double-tap' : 'Double-click'} to set a bookmark; again on it to take it off.</span>`;
  }

  // ------------------------------------------------------------------ where things are on the screen

  /** pixels of the picture to a metre, as near as it is now */
  perMetre() {
    return (Math.min(this.view.width, this.view.height) / (2 * SQUARE_HALF)) * this.zoom;
  }

  /** how far off it can be put: 1 is the square (the map as it was, where it opens), less the whole world, the ground west of the square in it */
  farthest(W = this.view.width, H = this.view.height) {
    return Math.min(1, Math.min(W / (WORLD_X1 - WORLD_X0), H / (WORLD_Z1 - WORLD_Z0)) / (Math.min(W, H) / (2 * SQUARE_HALF)));
  }

  /** brought nearer (or further) about a point of the picture, 0..1 each way */
  nearer(by: number, u = 0.5, w = 0.5) {
    const W = this.view.width, H = this.view.height, k0 = this.perMetre();
    const wx = this.at.x + ((u - 0.5) * W) / k0, wz = this.at.z + ((w - 0.5) * H) / k0;
    this.zoom = Math.min(NEAREST, Math.max(this.farthest(), this.zoom * by));
    this.whoBox.hidden = true;
    const k = this.perMetre();
    this.at.x = wx - ((u - 0.5) * W) / k;
    this.at.z = wz - ((w - 0.5) * H) / k;
    this.clamp();
  }

  /**
   * The sheet is not dragged off the picture: not off the world, and no further than the square would let it (it
   * opens on the square, as it did before the world grew west, and stays put there).
   */
  clamp() {
    const k = this.perMetre(), halfW = this.view.width / 2 / k, halfH = this.view.height / 2 / k, edge = SQUARE_HALF;
    const keep = (v: number, half: number, lo: number, hi: number) => {
      const was = half >= edge ? [0, 0] : [-edge + half, edge - half];
      if (half >= (hi - lo) / 2) return (lo + hi) / 2;
      return Math.min(Math.max(hi - half, was[1]), Math.max(Math.min(lo + half, was[0]), v));
    };
    this.at.x = keep(this.at.x, halfW, WORLD_X0, WORLD_X1);
    this.at.z = keep(this.at.z, halfH, WORLD_Z0, WORLD_Z1);
    this.dirty = true;
  }

  /** something pointed at (or tapped): the place nearest it, if one is near, says what it is */
  point(u: number, w: number, left: number, top: number) {
    const W = this.view.width, H = this.view.height, k = this.perMetre();
    const wx = this.at.x + ((u - 0.5) * W) / k, wz = this.at.z + ((w - 0.5) * H) / k;
    // (a small place's mark pointed at has its name written by it, if it had none for want of room or nearness)
    let hot: MenuSpot | null = null, by = (TOUCH ? 26 : 12) * (W / Math.max(1, this.view.clientWidth));
    for (const m of this.laid) {
      const d = Math.hypot(m.x - u * W, m.y - w * H);
      if (!m.name && d < by) [hot, by] = [m.s, d];
    }
    this.hold(hot);
    // (the square under the pointer, as its corner names it, and where in the world that is)
    const sector = this.root.querySelector('.hm-sector b');
    if (sector) {
      const col = Math.floor((wx + SQUARE_HALF) / GRID), row = Math.floor((wz + SQUARE_HALF) / GRID) + 1;
      sector.textContent = wx >= WORLD_X0 && wx <= WORLD_X1 && wz >= WORLD_Z0 && wz <= WORLD_Z1 ? `${colName(col)}${row}` : '—';
    }
    // (within a finger's width of it on the screen, whatever that is in metres just now)
    const reach = (TOUCH ? 26 : 16) * (W / Math.max(1, this.view.clientWidth)) / k;
    // a building first: the one the point is in (or all but in), if its tier is being shown
    let house: Held | null = null, near = reach * 0.6;
    for (const h of this.held) {
      if (!this.shown.tiers.includes(h.tier)) continue;
      const dx = wx - h.x, dz = wz - h.z, c = Math.cos(h.rot), sn = Math.sin(h.rot);
      const lx = Math.abs(dx * c - dz * sn) - h.w / 2, lz = Math.abs(dx * sn + dz * c) - h.d / 2, out = Math.max(0, lx, lz);
      if (out < near) {
        near = out;
        house = h;
      }
    }
    // (to an admin, somebody's dot before anything under it: who they are, and how they are)
    const who = this.personAt(wx, wz, reach), trader = this.live().traders.find((t) => Math.hypot(t.x - wx, t.z - wz) < reach * 1.4);
    if (trader && !who) {
      this.tip.innerHTML = `<b>${trader.name}</b><i style="color:${trader.colour}">By ${trader.near}</i><p>${trader.tip}</p>`;
    } else if (who) {
      const b = document.createElement('b'), i = document.createElement('i'), p = document.createElement('p');
      b.textContent = who.name;
      i.textContent = `${who.id !== undefined ? `#${who.id} · ` : ''}${Math.round(who.x)}, ${Math.round(who.z)} · ${Math.round(Math.hypot(who.x - this.me.x, who.z - this.me.z))} m from you`;
      i.style.color = who.dead ? '#9a9a90' : who.staff ? '#c8a8ff' : '#8fb4ff';
      p.textContent = `${this.stateOf(who) || 'alive'}. Click for what can be done.`;
      this.tip.replaceChildren(b, i, p);
    } else if (house) {
      const T = TIERS[house.tier];
      this.tip.innerHTML = `<b>${house.name}</b><i style="color:${T.colour}">${T.name}</i><p class="finds">${house.kinds.join(' · ') || 'Odds and ends'}</p>${house.gas ? '<p>Under the gas: a mask is needed.</p>' : ''}`;
    } else {
      let best: MenuSpot | null = null, far = reach;
      for (const q of this.spots) {
        if (q.kind === 'spawn') continue;
        const d = Math.hypot(q.x - wx, q.z - wz);
        if (d < far) {
          far = d;
          best = q;
        }
      }
      if (!best) return void (this.tip.hidden = true);
      const T = best.tier ? TIERS[best.tier] : null;
      this.tip.innerHTML = `<b>${best.name}</b>${T ? `<i style="color:${T.colour}">${T.name}</i>` : ''}<p>${best.tip}</p>`;
    }
    this.tip.hidden = false;
    const box = this.view.getBoundingClientRect();
    this.tip.style.left = `${Math.min(box.width - 290, Math.max(8, left + 16))}px`;
    this.tip.style.top = `${Math.min(box.height - 150, Math.max(8, top + 14))}px`;
  }

  // ------------------------------------------------------------------ the sheet, printed once

  /** the sheet as it is being printed ahead of the first time it is asked for (see `ahead`) */
  press: Generator<void, Sheet[]> | null = null;

  // ------------------------------------------------------------------ each frame it is open

  /** how wide each word is as it is written: measured once, not for every drawing of the sheet, which is every frame it is walked with */
  widths = new Map<string, number>();
}

// The methods that live in bigmap/ (see each file there): TypeScript is told of them here, and they are put back on
// the class as it had them, not enumerable. (Cut out on 2026-12-27 so that bigmap.ts can be read in pieces.)
type Methods<T> = { [K in keyof T]: T[K] extends (this: BigMap, ...a: infer A) => infer R ? (...a: A) => R : never };
export interface BigMap {
  setAdmin: Methods<typeof peopleMethods>['setAdmin'];
  pick: Methods<typeof peopleMethods>['pick'];
  buildAdmin: Methods<typeof peopleMethods>['buildAdmin'];
  listPeople: Methods<typeof peopleMethods>['listPeople'];
  seen: Methods<typeof peopleMethods>['seen'];
  personAt: Methods<typeof peopleMethods>['personAt'];
  sayAt: Methods<typeof peopleMethods>['sayAt'];
  stateOf: Methods<typeof peopleMethods>['stateOf'];
  clickPerson: Methods<typeof peopleMethods>['clickPerson'];
  drawPeople: Methods<typeof peopleMethods>['drawPeople'];
  hold: Methods<typeof sheetMethods>['hold'];
  ahead: Methods<typeof sheetMethods>['ahead'];
  print: Methods<typeof sheetMethods>['print'];
  printing: Methods<typeof sheetMethods>['printing'];
  printed: Methods<typeof sheetMethods>['printed'];
  wide: Methods<typeof sheetMethods>['wide'];
  wordsAhead: Methods<typeof sheetMethods>['wordsAhead'];
  update: Methods<typeof drawMethods>['update'];
}
for (const part of [peopleMethods, sheetMethods, drawMethods]) {
  for (const [name, d] of Object.entries(Object.getOwnPropertyDescriptors(part))) Object.defineProperty(BigMap.prototype, name, { ...d, enumerable: false });
}
