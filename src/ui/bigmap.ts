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
import { breathe } from '../core/breathe';
import { bookmark, distanceText, drawLabel, drawPin, setBookmark } from './bookmark';
import { layNames, type Box, type Mark } from './bigmap-names';
import { TOUCH } from '../core/device';
import type { GasZone } from '../sim/gas';
import { TIERS, type Tier } from '../sim/tiers';
import { playEdge } from '../world/outline';
import { ZONA_VOID } from '../sim/items';
import { westAt } from '../world/zona';
import { swampShore } from '../world/worldgen/west-water';
import { BUILDING_FOOTPRINT, CELL, SEA_LEVEL, SQUARE_HALF, WORLD_NX, WORLD_X0, WORLD_X1, WORLD_Z0, WORLD_Z1, type World } from '../world/worldgen';
import type { MenuSpot } from './hud';
import { vehicleMark } from './minimap';
import { traderCoin, type TraderMark } from './minimap';
import { RECYCLER_MARK, STALLS, STALL_MARK } from '../sim/camp';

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
const GRID = 100, CONTOUR = 25;
/** written beside the line past which a tag is worth nothing; its arrow is drawn, `ARROW` ems of room for it: the map's letters have
 *  none, and Windows went through its own for one, 40 to 500 ms of a frame (2026-12-27) */
const NO_TAGS = 'NO TAGS', ARROW = 0.72;
/** the first column of the grid, counted from the square's corner (its lines are laid from there): the one the world's west edge falls in */
const COL0 = Math.floor((WORLD_X0 + SQUARE_HALF) / GRID);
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
interface Area { x0: number; z0: number; x1: number; z1: number; S: number }
/** a part printed: its picture, where its corner is, and its pixels to a metre */
interface Sheet { c: HTMLCanvasElement; x0: number; z0: number; S: number }
const INK = '#1d1b16';
/** the land's colours, as the owner's picture has them: deep, before the light and shade are laid over them */
const PAPER = {
  lush: [74, 118, 50], dry: [132, 140, 76], field: [104, 132, 58],
  sand: [214, 172, 104], dune: [230, 198, 136], red: [168, 80, 48], stone: [124, 112, 94],
  snow: [234, 237, 240], shallow: [72, 128, 160], deep: [30, 70, 108],
};
/** a smooth noise of the world's own, 0 to 1, over squares `cell` metres across: what the country's colour varies by */
function vnoise(x: number, z: number, cell: number): number {
  const fx = x / cell, fz = z / cell, ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
  const at = (a: number, b: number) => {
    let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const sx = tx * tx * (3 - 2 * tx), sz = tz * tz * (3 - 2 * tz);
  return (at(ix, iz) * (1 - sx) + at(ix + 1, iz) * sx) * (1 - sz) + (at(ix, iz + 1) * (1 - sx) + at(ix + 1, iz + 1) * sx) * sz;
}
const mix = (a: number[], b: number[], t: number) => a.map((v, j) => v + (b[j] - v) * t);
/** the regions, named large across the land they are (the owner's picture: SAND DUNES, RED CANYON), world metres */
const REGIONS: { name: string; x: number; z: number; colour: string }[] = [
  { name: 'THE DESERT', x: -3150, z: -520, colour: '#f3dfb0' },
  { name: 'RED CANYON', x: -2380, z: 120, colour: '#f2c0a0' },
  { name: 'THE GREEN WEST', x: -1250, z: -600, colour: '#d6ecc0' },
  { name: 'THE VALLEY', x: 120, z: -560, colour: '#d6ecc0' },
];
/** the mark by a place's name, by its kind */
const ICON: Partial<Record<MenuSpot['kind'], string>> = { town: '⌂', police: '★', clinic: '✚', shop: '◆', trader: '$', army: '✦', site: '▲', gas: '☣' };
/** where the peak's snow lies, metres (the ridge's crest, 95 to 128 m, is under it) */
const SNOW_ON = 132;
const TIER_IDS: Tier[] = [1, 2, 3, 4, 5];
const KEPT = 'zona.map';
/** a tier's colour on the sheet: its own, but for the first, which is a pale one made for a dark ground */
const onPaper = (t: Tier) => (t === 1 ? '#8d846c' : TIERS[t].colour);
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
interface AdminShown {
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
const ADMIN_KEPT = 'zona.map.admin';
// (on a phone the box opens folded: the sheet is small there)
const ADMIN_SHOWN: AdminShown = { on: true, names: true, colour: '#1d1b16', size: 12, dot: 4.5, facing: true, hp: false, flags: true, dead: true, asleep: true, trail: false, ring: 0, open: !TOUCH };
/** a trail is this long, seconds, and has a point for every so many metres gone */
const TRAIL_S = 60, TRAIL_STEP = 3;
const DOT = { player: '#1f5fd0', staff: '#7a3fd0', away: '#c98a1e', asleep: '#7d8a99', dead: '#6b6b63' };

export class BigMap {
  root: HTMLDivElement;
  open = false;
  /** asked to be shut (its X, or a tap outside it) */
  onClose: () => void = () => {};
  /** everybody on the server, where they stand (an admin's map alone): each a dot with their name by it */
  private people: MapPerson[] = [];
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
  private mates: { x: number; z: number; name: string }[] = [];
  /** the stop the pass in the pockets is for, and the way down told beside the map: nothing until a pass has been held */
  private next: { x: number; z: number; name: string } | null = null;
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
  private admin = false;
  private adm: AdminShown = { ...ADMIN_SHOWN };
  /** the box of an admin's settings on the map, and the short list that opens on a dot that is clicked */
  private admBox = document.createElement('div');
  private whoBox = document.createElement('div');
  /** whoever is picked (their number; 0, nobody) */
  private sel = 0;
  private trails = new Map<number, { x: number; z: number; at: number }[]>();
  private peopleKey = '';

  /** The map is an admin's, or is not: the settings box is theirs alone, and so are the dots. */
  setAdmin(on: boolean) {
    if (on === this.admin) return;
    this.admin = on;
    this.admBox.hidden = !on;
    if (!on) {
      this.people = [];
      this.trails.clear();
      this.pick(0);
    }
    this.dirty = true;
  }

  /** Whoever is picked on the map (from the panel too): ringed, and the range ring is round them. */
  pick(id: number) {
    this.sel = id;
    this.whoBox.hidden = true;
    const find = this.admBox.querySelector<HTMLSelectElement>('[data-adm="find"]');
    if (find) find.value = id ? String(id) : '';
    this.dirty = true;
  }

  /** the admin's box, made once: every switch in it changes how the dots are drawn and is kept by the browser */
  private buildAdmin(view: HTMLElement) {
    try {
      const was = JSON.parse(localStorage.getItem(ADMIN_KEPT) ?? 'null') as Partial<AdminShown> | null;
      if (was && typeof was === 'object') {
        for (const k of Object.keys(ADMIN_SHOWN) as (keyof AdminShown)[]) if (typeof was[k] === typeof ADMIN_SHOWN[k]) (this.adm as unknown as Record<string, unknown>)[k] = was[k];
        if (!/^#[0-9a-f]{6}$/i.test(this.adm.colour)) this.adm.colour = ADMIN_SHOWN.colour;
        this.adm.size = Math.min(22, Math.max(9, this.adm.size));
        this.adm.dot = Math.min(10, Math.max(3, this.adm.dot));
        this.adm.ring = Math.min(500, Math.max(0, this.adm.ring));
      }
    } catch {
      /* nothing kept: as it is made */
    }
    const check = (k: keyof AdminShown, label: string, tip: string) => `<label title="${tip}"><input type="checkbox" data-adm="${k}"><span>${label}</span></label>`;
    const b = this.admBox;
    b.className = 'hm-adm';
    b.hidden = true;
    b.innerHTML = `
      <button type="button" class="hm-adm-t" data-adm="open" title="Fold this box away, or open it"><b>Admin view</b><span class="hm-adm-n"></span><i></i></button>
      <div class="hm-adm-b">
        <label class="hm-adm-row"><span>Find a player</span><select data-adm="find" title="The map goes to them, and they are picked"></select></label>
        <div class="hm-adm-checks">
          ${check('on', 'Players', 'Everybody’s dot, on or off')}
          ${check('names', 'Names', 'Each name beside its dot')}
          ${check('facing', 'Facing', 'A point on each dot, the way they face')}
          ${check('hp', 'Health', 'Health after the name')}
          ${check('flags', 'Cheat flags', 'How often the cheat checks fired on them, after the name')}
          ${check('dead', 'The dead', 'Those who are dead: a grey cross')}
          ${check('asleep', 'Bodies left, tabbed out', 'Those who left a body behind (a hollow dot), and those whose game is not answering (amber)')}
          ${check('trail', 'Trail, last minute', 'A line where each has been in the last minute')}
        </div>
        <label class="hm-adm-row"><span>Name colour</span><input type="color" data-adm="colour" title="The colour of the names"></label>
        <label class="hm-adm-row"><span>Name size</span><input type="range" min="9" max="22" step="1" data-adm="size" title="How big the names are"></label>
        <label class="hm-adm-row"><span>Dot size</span><input type="range" min="3" max="10" step="0.5" data-adm="dot" title="How big the dots are"></label>
        <label class="hm-adm-row"><span>Range ring</span><select data-adm="ring" title="A ring round you, and round whoever is picked"><option value="0">Off</option><option value="50">50 m</option><option value="100">100 m</option><option value="200">200 m</option><option value="500">500 m</option></select></label>
        <div class="hm-adm-key"><i style="background:${DOT.player}"></i>player<i style="background:${DOT.staff}"></i>staff<i style="background:${DOT.away}"></i>tabbed out<i class="hollow" style="border-color:${DOT.asleep}"></i>body left<i class="cross" style="color:${DOT.dead}">×</i>dead</div>
        <div class="hm-adm-foot"><span class="hm-adm-at" title="The map numbers under the pointer: what /tp and /spawn take"></span><button type="button" data-adm="reset" title="Every setting in this box as it was made">Reset</button></div>
        <p class="hm-adm-hint">Click a dot for what can be done. Right-click the map to go there.</p>
      </div>`;
    const w = this.whoBox;
    w.className = 'hm-who';
    w.hidden = true;
    w.innerHTML = `<b></b><small></small>
      <button type="button" data-who="goto">Go to them</button>
      <button type="button" data-who="bring">Bring them here</button>
      <button type="button" data-who="watch">Watch them</button>
      <button type="button" data-who="message">Message them</button>
      <button type="button" data-who="panel">Open in the panel</button>`;
    view.append(b, w);
    const set = () => {
      const A = this.adm as unknown as Record<string, unknown>;
      for (const i of b.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input[data-adm], select[data-adm]')) {
        const k = i.dataset.adm!;
        if (k === 'find') continue;
        if (i instanceof HTMLInputElement && i.type === 'checkbox') i.checked = !!A[k];
        else i.value = String(A[k]);
      }
      b.classList.toggle('shut', !this.adm.open);
      b.querySelector('.hm-adm-t')!.setAttribute('aria-expanded', String(this.adm.open));
    };
    const keep = () => {
      try {
        localStorage.setItem(ADMIN_KEPT, JSON.stringify(this.adm));
      } catch {
        /* a browser that keeps nothing: it lasts as long as the page does */
      }
      this.dirty = true;
    };
    set();
    const changed = (e: Event) => {
      const i = e.target as HTMLInputElement | HTMLSelectElement, k = i.dataset?.adm as keyof AdminShown | 'find' | undefined;
      if (!k || k === 'open') return;
      if (k === 'find') {
        const q = this.people.find((p) => p.id === Number(i.value));
        if (!q) return void this.pick(0);
        this.pick(q.id ?? 0);
        this.at = { x: q.x, z: q.z };
        if (this.zoom < 3) this.zoom = 3;
        this.clamp();
        this.onPerson?.(q.id ?? 0, 'select');
        return;
      }
      const A = this.adm as unknown as Record<string, unknown>;
      if (i instanceof HTMLInputElement && i.type === 'checkbox') A[k] = i.checked;
      else if (k === 'colour') A[k] = /^#[0-9a-f]{6}$/i.test(i.value) ? i.value : ADMIN_SHOWN.colour;
      else A[k] = Number(i.value) || 0;
      // (trails switched off are forgotten there and then: switched on again, they start from where people are)
      if (!this.adm.trail) this.trails.clear();
      keep();
    };
    b.addEventListener('input', changed);
    b.addEventListener('change', changed);
    b.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('button[data-adm]');
      if (!t) return;
      if (t.dataset.adm === 'open') this.adm.open = !this.adm.open;
      else this.adm = { ...ADMIN_SHOWN, open: this.adm.open };
      set();
      keep();
    });
    // (a key pressed in the box is the box's: an arrow on a slider does not walk the admin off)
    b.addEventListener('keydown', (e) => {
      if (e.code !== 'Escape' && e.code !== 'KeyM') e.stopPropagation();
    });
    w.addEventListener('click', (e) => {
      const what = (e.target as HTMLElement).closest<HTMLElement>('button[data-who]')?.dataset.who as PersonAct | undefined, id = this.sel;
      if (!what || !id) return;
      w.hidden = true;
      this.onPerson?.(id, what);
    });
  }

  /** the names to pick from in the admin's box, and how many there are: made again when who is on changes */
  private listPeople() {
    const find = this.admBox.querySelector<HTMLSelectElement>('[data-adm="find"]'), n = this.admBox.querySelector('.hm-adm-n');
    if (!find || !n) return;
    n.textContent = `${this.people.length} other${this.people.length === 1 ? '' : 's'} on`;
    const first = new Option(this.people.length ? 'Pick one…' : 'Nobody else is on', '');
    find.replaceChildren(first, ...[...this.people].filter((q) => q.id !== undefined).sort((a, b) => a.name.localeCompare(b.name)).map((q) => new Option(`${q.name}  #${q.id}`, String(q.id))));
    find.value = this.sel ? String(this.sel) : '';
  }

  /** whether somebody is drawn, as the admin's switches stand */
  private seen(q: MapPerson) {
    return this.admin && this.adm.on && (this.adm.dead || !q.dead) && (this.adm.asleep || !(q.asleep || q.away));
  }

  /** whoever's dot is nearest a place on the sheet, within `reach` metres of it */
  private personAt(wx: number, wz: number, reach: number): MapPerson | null {
    let best: MapPerson | null = null, far = reach;
    for (const q of this.people) {
      if (!this.seen(q)) continue;
      const d = Math.hypot(q.x - wx, q.z - wz);
      if (d < far) {
        far = d;
        best = q;
      }
    }
    return best;
  }

  /** the map numbers under the pointer, written in the admin's box (what `/tp` and `/spawn` take) */
  private sayAt(u: number, w: number) {
    const k = this.perMetre(), at = this.admBox.querySelector('.hm-adm-at');
    if (at) at.textContent = `Pointer: ${Math.round(this.at.x + ((u - 0.5) * this.view.width) / k)}, ${Math.round(this.at.z + ((w - 0.5) * this.view.height) / k)}`;
  }

  /** how somebody is, in a few words */
  private stateOf(q: MapPerson) {
    return [q.dead ? 'dead' : q.asleep ? 'gone: body left behind' : q.away ? 'not answering (tabbed out)' : q.hp !== undefined ? `${Math.round(q.hp)} health` : '', q.seat ? 'in a car' : '', q.faint && !q.asleep ? 'vanished' : '', q.staff ? 'staff' : '', q.flags ? `${q.flags} cheat flag${q.flags === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ');
  }

  /**
   * A click on the sheet, to an admin: on a dot, that player is picked and the short list of what can be done opens
   * beside them; anywhere else, nobody is. @returns whether it was on a dot
   */
  private clickPerson(u: number, w: number, left: number, top: number): boolean {
    if (!this.admin || !this.adm.on) return false;
    const W = this.view.width, H = this.view.height, k = this.perMetre();
    const q = this.personAt(this.at.x + ((u - 0.5) * W) / k, this.at.z + ((w - 0.5) * H) / k, ((TOUCH ? 26 : 16) * (W / Math.max(1, this.view.clientWidth))) / k);
    if (!q || q.id === undefined) {
      if (this.sel) this.pick(0);
      this.whoBox.hidden = true;
      return false;
    }
    this.pick(q.id);
    this.whoBox.querySelector('b')!.textContent = q.name;
    this.whoBox.querySelector('small')!.textContent = `#${q.id} · ${Math.round(q.x)}, ${Math.round(q.z)} · ${Math.round(Math.hypot(q.x - this.me.x, q.z - this.me.z))} m from you${this.stateOf(q) ? ` · ${this.stateOf(q)}` : ''}`;
    // (the dead and the gone are not brought or watched)
    for (const b of this.whoBox.querySelectorAll<HTMLButtonElement>('button[data-who]')) b.disabled = (b.dataset.who === 'bring' || b.dataset.who === 'watch') && (!!q.dead || !!q.asleep);
    this.whoBox.hidden = false;
    const box = this.view.getBoundingClientRect();
    this.whoBox.style.left = `${Math.min(Math.max(8, box.width - 232), Math.max(8, left + 14))}px`;
    this.whoBox.style.top = `${Math.min(Math.max(8, box.height - 230), Math.max(8, top + 10))}px`;
    this.tip.hidden = true;
    this.onPerson?.(q.id, 'select');
    return true;
  }

  /** Everybody else, to an admin: a dot each that points the way they face, their name, and (asked for) their trail and a ring. */
  private drawPeople(g: CanvasRenderingContext2D, sx: (wx: number) => number, sy: (wz: number) => number, W: number, Hh: number, u: number, k: number) {
    const A = this.adm, r = A.dot * u, now = performance.now() / 1000;
    const on = (px: number, py: number, m: number) => px > -m && py > -m && px < W + m && py < Hh + m;
    const picked = this.sel ? this.people.find((q) => q.id === this.sel && this.seen(q)) : undefined;
    // a ring of so many metres: round the admin, and round whoever is picked
    if (A.ring) {
      g.lineWidth = 1.6 * u;
      g.setLineDash([6 * u, 5 * u]);
      for (const c of [this.me, ...(picked ? [picked] : [])]) {
        const px = sx(c.x), py = sy(c.z), rr = A.ring * k;
        if (!on(px, py, rr)) continue;
        g.strokeStyle = c === this.me ? 'rgba(170, 40, 24, 0.85)' : 'rgba(31, 95, 208, 0.9)';
        g.beginPath();
        g.arc(px, py, rr, 0, Math.PI * 2);
        g.stroke();
      }
      g.setLineDash([]);
    }
    // where each has been in the last minute: a line that fades toward its old end
    if (A.trail) {
      g.lineCap = g.lineJoin = 'round';
      g.lineWidth = Math.max(1.5 * u, r * 0.5);
      for (const q of this.people) {
        const t = q.id === undefined || !this.seen(q) ? undefined : this.trails.get(q.id);
        if (!t || t.length < 1) continue;
        const pts = [...t, { x: q.x, z: q.z, at: now }];
        for (let i = 1; i < pts.length; i++) {
          const age = (now - pts[i].at) / TRAIL_S;
          g.strokeStyle = `rgba(${q.staff ? '122, 63, 208' : '31, 95, 208'}, ${(0.75 * (1 - Math.min(1, age))).toFixed(2)})`;
          g.beginPath();
          g.moveTo(sx(pts[i - 1].x), sy(pts[i - 1].z));
          g.lineTo(sx(pts[i].x), sy(pts[i].z));
          g.stroke();
        }
      }
    }
    // (a pale name wants a dark edge to be read on paper, and a dark one a pale edge)
    const ink = A.colour, light = (parseInt(ink.slice(1, 3), 16) * 0.299 + parseInt(ink.slice(3, 5), 16) * 0.587 + parseInt(ink.slice(5, 7), 16) * 0.114) / 255 > 0.6;
    g.font = `600 ${Math.round(A.size * u)}px 'Barlow Condensed', 'Bahnschrift', sans-serif`;
    g.textAlign = 'left';
    g.lineJoin = 'round';
    for (const q of this.people) {
      if (!this.seen(q)) continue;
      const px = sx(q.x), py = sy(q.z);
      if (!on(px, py, 80 * u)) continue;
      g.globalAlpha = q.faint && !q.asleep ? 0.6 : 1;
      const colour = q.dead ? DOT.dead : q.asleep ? DOT.asleep : q.away ? DOT.away : q.staff ? DOT.staff : DOT.player;
      if (q.id !== undefined && q.id === this.sel) {
        g.beginPath();
        g.arc(px, py, r + 5 * u, 0, Math.PI * 2);
        g.lineWidth = 2.5 * u;
        g.strokeStyle = '#ffd24a';
        g.stroke();
        g.lineWidth = 1 * u;
        g.strokeStyle = INK;
        g.stroke();
      }
      if (q.dead) {
        // the dead: a cross where they lie
        for (const [w, s] of [[4.2 * u, '#fff8e0'], [2 * u, colour]] as [number, string][]) {
          g.lineWidth = w;
          g.strokeStyle = s;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(px - r, py - r);
          g.lineTo(px + r, py + r);
          g.moveTo(px + r, py - r);
          g.lineTo(px - r, py + r);
          g.stroke();
        }
      } else {
        if (A.facing && q.yaw !== undefined && !q.asleep) {
          // the way they face: a point on the dot (the same turn as the admin's own arrow)
          g.save();
          g.translate(px, py);
          g.rotate(-q.yaw);
          g.beginPath();
          g.moveTo(0, -r * 2.3);
          g.lineTo(r * 0.85, -r * 0.5);
          g.lineTo(-r * 0.85, -r * 0.5);
          g.closePath();
          g.lineWidth = 2 * u;
          g.strokeStyle = '#fff8e0';
          g.stroke();
          g.fillStyle = colour;
          g.fill();
          g.restore();
        }
        g.beginPath();
        g.arc(px, py, r, 0, Math.PI * 2);
        if (q.asleep) {
          // a body left behind: a hollow dot (pale within, its colour round it, and a pale edge to be seen on a dark ground)
          g.fillStyle = '#fff8e0';
          g.fill();
          g.lineWidth = 4.4 * u;
          g.strokeStyle = '#fff8e0';
          g.stroke();
          g.lineWidth = 2 * u;
          g.strokeStyle = colour;
          g.stroke();
        } else {
          g.lineWidth = 2.4 * u;
          g.strokeStyle = '#fff8e0';
          g.stroke();
          g.fillStyle = colour;
          g.fill();
        }
      }
      if (A.names) {
        const more = `${q.dead ? ' (dead)' : q.asleep ? ' (body left)' : q.away ? ' (tabbed out)' : ''}${A.hp && !q.dead && q.hp !== undefined ? `  ${Math.round(q.hp)}` : ''}${A.flags && q.flags ? `  ${q.flags} flag${q.flags === 1 ? '' : 's'}` : ''}`;
        const tx = px + r + 4 * u, ty = py + A.size * u * 0.34;
        g.lineWidth = Math.max(2, A.size * u * 0.26);
        g.strokeStyle = light ? 'rgba(20, 18, 12, 0.9)' : 'rgba(226, 221, 200, 0.92)';
        g.strokeText(q.name + more, tx, ty);
        g.fillStyle = q.dead || q.asleep ? (light ? '#c9c6ba' : '#55554e') : ink;
        g.fillText(q.name + more, tx, ty);
      }
      g.globalAlpha = 1;
    }
  }
  /** a place on the sheet right-clicked (an admin goes there): null, and a right-click is nothing */
  onPick: ((x: number, z: number) => void) | null = null;
  private sheet: Sheet[] | null = null;
  /** the Zona's line round the towns, in world metres, made once (it never changes) */
  private zonaPath: Path2D | null = null;
  /** pixels of the sheet to a metre: finer on a computer, which has the memory for it and looks closer */
  private S = TOUCH ? 1 : 2;
  private view: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private tip: HTMLElement;
  private key: HTMLElement;
  private zoom = 1;
  private at: Pt = { x: 0, z: 0 };
  private me = { x: 0, z: 0, yaw: 0 };
  private dirty = true;
  // (the cars and the legend off until asked for, the owner, 2026-10-19: "this map looks too busy")
  // (cars shown, as they always were: hidden by default for a night, 2026-10-20, they read as no cars at all, the owner:
  // "cars are not spawning on the game")
  private shown: Shown = { tiers: [...TIER_IDS], names: true, wells: true, cars: true, grid: true, key: false, v: 3 };
  /** the places' marks where they were last drawn (see `layNames`), and the one pointed at, whose name is written by it */
  private laid: Mark[] = [];
  private hot: MenuSpot | null = null;
  /** fingers (or the mouse button) down on it, and how far apart two of them were */
  private down = new Map<number, { x: number; y: number }>();
  private pinch = 0;
  private dragged = 0;
  /** the last tap on the sheet, for a double one (which sets or takes off the bookmark) */
  private lastTap = { t: -1e9, x: 0, y: 0 };

  private held: Held[] = [];

  constructor(
    private world: World,
    points: { x: number; z: number; tier?: Tier; usage: string[]; building: string }[],
    private spots: MenuSpot[],
    private gases: GasZone[],
    private live: () => MapLive,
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
  private doubleTap(e: PointerEvent, r: DOMRect): boolean {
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

  private keep() {
    try {
      localStorage.setItem(KEPT, JSON.stringify(this.shown));
    } catch {
      /* a browser that keeps nothing */
    }
    this.marks();
    this.dirty = true;
  }

  /** the buttons say what is switched on */
  private marks() {
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('[data-tier]')) b.classList.toggle('on', this.shown.tiers.includes(Number(b.dataset.tier) as Tier));
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('[data-show]')) b.classList.toggle('on', this.shown[b.dataset.show as 'names']);
    const key = this.root.querySelector('.hm-legend')!;
    key.classList.toggle('open', this.shown.key);
    key.classList.toggle('nocars', !this.shown.cars);
  }

  /** the line under the sheet: what a step of the map is, or how the sheet is read */
  private say(t: Tier | null) {
    const T = t ? TIERS[t] : null;
    this.key.innerHTML = T
      ? `<b style="color:${T.colour}">${T.name}</b><span>${T.where}.</span>`
      : `<span>A building is outlined in the colour of its tier. ${TOUCH ? 'Tap' : 'Point at'} one for the kind of loot kept there. ${TOUCH ? 'Two fingers bring it nearer, one moves it.' : 'The wheel brings it nearer, a drag moves it.'} ${TOUCH ? 'Double-tap' : 'Double-click'} to set a bookmark; again on it to take it off.</span>`;
  }

  // ------------------------------------------------------------------ where things are on the screen

  /** pixels of the picture to a metre, as near as it is now */
  private perMetre() {
    return (Math.min(this.view.width, this.view.height) / (2 * SQUARE_HALF)) * this.zoom;
  }

  /** how far off it can be put: 1 is the square (the map as it was, where it opens), less the whole world, the ground west of the square in it */
  private farthest(W = this.view.width, H = this.view.height) {
    return Math.min(1, Math.min(W / (WORLD_X1 - WORLD_X0), H / (WORLD_Z1 - WORLD_Z0)) / (Math.min(W, H) / (2 * SQUARE_HALF)));
  }

  /** brought nearer (or further) about a point of the picture, 0..1 each way */
  private nearer(by: number, u = 0.5, w = 0.5) {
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
  private clamp() {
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
  private point(u: number, w: number, left: number, top: number) {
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

  private hold(s: MenuSpot | null) {
    if (s === this.hot) return;
    this.hot = s;
    this.dirty = true;
  }

  // ------------------------------------------------------------------ the sheet, printed once

  /** the sheet as it is being printed ahead of the first time it is asked for (see `ahead`) */
  private press: Generator<void, Sheet[]> | null = null;

  /**
   * The sheet is printed before anybody opens the map, a strip of it in each frame's spare time. Printed whole
   * the first time M was pressed, it was a quarter of a second in which nothing moved (257 and 284 ms measured).
   */
  ahead() {
    if (this.sheet || this.press) return;
    const press = (this.press = this.printing());
    void (async () => {
      for (;;) {
        await breathe();
        // (opened before it was done: it was finished there and then, in `print`)
        if (this.press !== press) return;
        const step = press.next();
        if (!step.done) continue;
        this.sheet = step.value;
        this.press = null;
        this.dirty = true;
        return void this.wordsAhead();
      }
    })();
  }

  /** the sheet whole, now: what is left of it, if it was being printed ahead */
  private print(): Sheet[] {
    const press = this.press ?? this.printing();
    for (;;) {
      const step = press.next();
      if (step.done) return step.value;
    }
  }

  /**
   * The square at the sheet's own fineness, as it was printed before the world grew west; and the ground west of it
   * (ground only, as yet: 2026-10-16) at half that, which is half the memory again and not a third of it.
   */
  private *printing(): Generator<void, Sheet[]> {
    const square = yield* this.printed({ x0: -SQUARE_HALF, z0: -SQUARE_HALF, x1: SQUARE_HALF, z1: SQUARE_HALF, S: this.S });
    const west = yield* this.printed({ x0: WORLD_X0, z0: WORLD_Z0, x1: -SQUARE_HALF, z1: WORLD_Z1, S: this.S / 2 });
    return [west, square];
  }

  private *printed(a: Area): Generator<void, Sheet> {
    const world = this.world, S = a.S, NW = Math.round((a.x1 - a.x0) * S), NH = Math.round((a.z1 - a.z0) * S);
    const c = document.createElement('canvas');
    c.width = NW;
    c.height = NH;
    const g = c.getContext('2d')!;
    const img = g.createImageData(NW, NH), D = img.data;
    // (the samples of the world's net the part covers: `nx` across from column `ox`, `nz` down from row `oz`)
    const H = world.heights, R = WORLD_NX, ox = (a.x0 - WORLD_X0) / CELL, oz = (a.z0 - WORLD_Z0) / CELL, nx = (a.x1 - a.x0) / CELL + 1, nz = (a.z1 - a.z0) / CELL + 1;
    // (how high and low the ground goes, read over the square as it always was, so that every part is coloured alike)
    let lo = 1e9, hi = -1e9;
    const side = (2 * SQUARE_HALF) / CELL + 1, sx0 = (-SQUARE_HALF - WORLD_X0) / CELL, sz0 = (-SQUARE_HALF - WORLD_Z0) / CELL;
    for (let i = 0; i < side * side; i += 5) {
      const h = H[(sz0 + Math.floor(i / side)) * R + sx0 + (i % side)];
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
    // the ground's height under every point of a row of the sheet
    const row = (py: number, out: Float32Array) => {
      const fz = (Math.min(NH - 1, py) / (NH - 1)) * (nz - 1), z0 = Math.min(nz - 2, fz | 0), tz = fz - z0;
      for (let px = 0; px <= NW; px++) {
        const fx = (Math.min(NW - 1, px) / (NW - 1)) * (nx - 1), x0 = Math.min(nx - 2, fx | 0), tx = fx - x0, i = (oz + z0) * R + ox + x0;
        out[px] = (H[i] * (1 - tx) + H[i + 1] * tx) * (1 - tz) + (H[i + R] * (1 - tx) + H[i + R + 1] * tx) * tz;
      }
    };
    let prev = new Float32Array(NW + 1), cur = new Float32Array(NW + 1), next = new Float32Array(NW + 1);
    const sand = world.sand;
    row(0, cur);
    prev.set(cur);
    for (let y = 0; y < NH; y++) {
      row(y + 1, next);
      const wz = a.z0 + (y + 0.5) / S;
      for (let x = 0; x < NW; x++) {
        const h = cur[x], wx = a.x0 + (x + 0.5) / S;
        // how steep, metres in a metre, across and down the sheet
        const dx = (cur[x + 1] - cur[x > 0 ? x - 1 : 0]) * 0.5 * S, dz = (next[x] - prev[x]) * 0.5 * S;
        // The light: from the north-west and high, on ground made 2.6 times as steep as it is, so that the valley's low
        // hills read as well as the ridge and the dunes (the owner's picture: the land stands up off the sheet).
        const ux = -dx * 2.6, uz = -dz * 2.6, lam = Math.max(0, (-0.58 * ux + 0.67 - 0.58 * uz) / Math.hypot(ux, 1, uz));
        const lit = Math.min(1.28, Math.max(0.42, 0.32 + lam * 1.0));
        const steep = Math.hypot(dx, dz), k = (h - lo) / Math.max(1, hi - lo);
        const si = sand ? ((oz + Math.round((Math.min(NH - 1, y) / (NH - 1)) * (nz - 1))) * R + ox + Math.round((x / (NW - 1)) * (nx - 1))) * 4 : -1;
        const desert = si >= 0 ? sand![si] / 255 : 0;
        const n1 = vnoise(wx, wz, 90), n2 = vnoise(wx + 913, wz - 377, 23);
        // the country: lush low down and in the wet, olive and drier up the hills, in patches as fields and meadows are
        let c = mix(mix(PAPER.lush, PAPER.dry, Math.min(1, Math.max(0, k * 1.1 + (n1 - 0.5) * 0.7))), PAPER.field, n2 > 0.72 ? (n2 - 0.72) * 2 : 0);
        c = mix(c, mix(PAPER.sand, PAPER.dune, n1), desert);
        // rock where it is steep: the desert's and the canyon's red, in beds a metre or so thick; elsewhere grey stone
        if (steep > 0.7) {
          const band = 0.94 + 0.07 * Math.sin(h * 0.85 + n2 * 2.4);
          c = mix(c, desert > 0.3 ? PAPER.red.map((v) => v * band) : PAPER.stone, Math.min(1, (steep - 0.7) * 1.4));
        }
        if (h > SNOW_ON) c = mix(c, PAPER.snow, Math.min(1, (h - SNOW_ON) / 12));
        let shade = lit * (0.94 + k * 0.1);
        // the sea: deeper further out, and no light or shade on it
        if (h < SEA_LEVEL) {
          c = mix(PAPER.shallow, PAPER.deep, Math.min(1, (SEA_LEVEL - h) / 10));
          shade = 1;
        }
        let r = c[0] * shade, gr = c[1] * shade, bl = c[2] * shade;
        // a contour every twenty-five metres, faint: the light and shade say the rest
        const a0 = Math.floor(h / CONTOUR), ar = Math.floor(cur[x + 1] / CONTOUR), ad = Math.floor(next[x] / CONTOUR);
        if (h >= SEA_LEVEL && steep < 0.45 && (a0 !== ar || a0 !== ad)) {
          r += (40 - r) * 0.22;
          gr += (32 - gr) * 0.22;
          bl += (20 - bl) * 0.22;
        }
        const i = (y * NW + x) * 4;
        D[i] = r;
        D[i + 1] = gr;
        D[i + 2] = bl;
        D[i + 3] = 255;
      }
      const t = prev;
      prev = cur;
      cur = next;
      next = t;
      // (a strip of sixteen rows put down, and a pause)
      if ((y & 15) === 15 || y === NH - 1) {
        const from = y - (y & 15);
        g.putImageData(img, 0, 0, 0, from, NW, y - from + 1);
        yield;
      }
    }
    const X = (wx: number) => (wx - a.x0) * S, Y = (wz: number) => (wz - a.z0) * S;
    // The woods: every tree a canopy (the owner's picture: woods that read as forest, not a faint wash), its shadow
    // to the south-east, its crown, and its lit north-west side, each laid for all the trees at once.
    const crowns = world.trees.filter((t) => !t.kind.startsWith('bush'));
    const pass = (fill: string, r: number, off: number) => {
      g.fillStyle = fill;
      g.beginPath();
      for (const t of crowns) {
        const px = X(t.x) + off * S, py = Y(t.z) + off * S;
        g.moveTo(px + r * S, py);
        g.arc(px, py, r * S, 0, Math.PI * 2);
      }
      g.fill();
    };
    pass('rgba(12, 22, 8, 0.22)', 3.6, 1.1);
    yield;
    pass('rgba(38, 66, 30, 0.62)', 3.1, 0);
    yield;
    pass('rgba(96, 134, 58, 0.32)', 1.5, -0.9);
    yield;
    // the lakes, the swamp and the river, deep blue with a light bank (the swamp's water greener, as its reeds are through it)
    for (const lake of world.water?.lakes ?? []) {
      g.beginPath();
      // (the swamp by its own shore, as its ground is made: its water's outline is the plan's box, a rectangle on the sheet)
      (lake.swamp ? swampShore : lake.outline).forEach(([x, z], i) => (i ? g.lineTo(X(x), Y(z)) : g.moveTo(X(x), Y(z))));
      g.closePath();
      g.fillStyle = lake.swamp ? 'rgba(52, 96, 84, 0.72)' : 'rgba(34, 84, 128, 0.94)';
      g.fill();
      g.strokeStyle = lake.swamp ? 'rgba(150, 186, 150, 0.5)' : 'rgba(150, 196, 220, 0.75)';
      g.lineWidth = 1.6 * S;
      g.stroke();
    }
    g.lineJoin = g.lineCap = 'round';
    for (const [extra, colour] of [[2.4, 'rgba(18, 40, 64, 0.85)'], [0, 'rgba(64, 128, 182, 0.95)']] as [number, string][]) {
      g.strokeStyle = colour;
      for (const river of world.water?.rivers ?? []) {
        for (let i = 1; i < river.pts.length; i++) {
          const [ax, az, , aw] = river.pts[i - 1], [bx, bz] = river.pts[i];
          g.lineWidth = Math.max(1.5, (aw + extra) * S);
          g.beginPath();
          g.moveTo(X(ax), Y(az));
          g.lineTo(X(bx), Y(bz));
          g.stroke();
        }
      }
    }
    yield;
    // the grid: hundred-metre squares, plain to see on the darker land (the owner, 2026-10-16: "make the grid lines more
    // prominent by default so its easier for people to tell where the grids are")
    g.strokeStyle = 'rgba(8, 12, 8, 0.32)';
    g.lineWidth = Math.max(1, S * 0.7);
    // (laid from the square's corner, wherever the part is: one grid the world over)
    const gx = (((-SQUARE_HALF - a.x0) % GRID) + GRID) % GRID, gz = (((-SQUARE_HALF - a.z0) % GRID) + GRID) % GRID;
    for (let m = gx; m <= a.x1 - a.x0; m += GRID) {
      g.beginPath();
      g.moveTo(m * S, 0);
      g.lineTo(m * S, NH);
      g.stroke();
    }
    for (let m = gz; m <= a.z1 - a.z0; m += GRID) {
      g.beginPath();
      g.moveTo(0, m * S);
      g.lineTo(NW, m * S);
      g.stroke();
    }
    // and each square's name faint in its top corner ("im in C12 for example is helpful to people")
    g.fillStyle = 'rgba(248, 242, 222, 0.42)';
    g.font = `600 ${Math.max(7, Math.round(GRID * S * 0.11))}px 'JetBrains Mono', ui-monospace, monospace`;
    g.textAlign = 'left';
    g.textBaseline = 'top';
    for (let m = gx - GRID; m <= a.x1 - a.x0; m += GRID) {
      const k = Math.round((a.x0 + m + SQUARE_HALF) / GRID);
      for (let n = gz - GRID; n <= a.z1 - a.z0; n += GRID) {
        const row = Math.round((a.z0 + n + SQUARE_HALF) / GRID) + 1;
        if (row < 1 || a.x0 + m + GRID <= WORLD_X0) continue;
        g.fillText(`${colName(k)}${row}`, Math.max(m, 0) * S + 3, Math.max(n, 0) * S + 3);
      }
    }
    g.textBaseline = 'alphabetic';
    // the roads: cream, cased in dark (the owner's picture)
    g.lineJoin = g.lineCap = 'round';
    for (const [extra, colour] of [[3, '#211c14'], [0, '#e6d8b0']] as [number, string][]) {
      for (const road of [world.road, ...world.roads]) {
        const pts = road.points;
        g.strokeStyle = colour;
        g.lineWidth = (road.width + extra) * S;
        g.beginPath();
        for (let i = 0; i < pts.length; i += 3) {
          if (i === 0) g.moveTo(X(pts[i]), Y(pts[i + 2]));
          else g.lineTo(X(pts[i]), Y(pts[i + 2]));
        }
        g.stroke();
      }
    }
    // the ways that are not roads, each as a map draws what it is (`Way`): a cart track in long strokes, a foot
    // path in a finer broken line, as a way that is walked and not driven (and one few come by, finer still); pale on
    // a thin dark line, to be seen on the dark country
    for (const [extra, colour] of [[1.2, 'rgba(24, 20, 14, 0.7)'], [0, 'rgba(232, 218, 178, 0.9)']] as [number, string][]) {
      g.strokeStyle = colour;
      for (const path of world.paths) {
        g.lineWidth = ((path.driven ? 1.9 : path.faint ? 1.1 : 1.4) + extra) * S;
        g.setLineDash(path.driven ? [9 * S, 3 * S] : path.faint ? [2 * S, 4 * S] : [3 * S, 3 * S]);
        g.beginPath();
        path.line.forEach(([x, z], i) => (i ? g.lineTo(X(x), Y(z)) : g.moveTo(X(x), Y(z))));
        g.stroke();
      }
    }
    g.setLineDash([]);
    yield;
    // every building, by its own footprint: a dark roof with a lit edge
    for (const [grow, colour] of [[0.8, 'rgba(226, 214, 180, 0.55)'], [0, '#29241e']] as [number, string][]) {
      g.fillStyle = colour;
      for (const b of world.buildings) {
        const [w, d] = BUILDING_FOOTPRINT[b.type];
        g.save();
        g.translate(X(b.x), Y(b.z));
        g.rotate(-b.rot);
        g.fillRect((-w / 2 - grow) * S, (-d / 2 - grow) * S, (w + grow * 2) * S, (d + grow * 2) * S);
        g.restore();
      }
    }
    g.fillStyle = '#29241e';
    for (const s of world.solids) {
      g.beginPath();
      g.arc(X(s.x), Y(s.z), Math.max(1.2, s.r) * S, 0, Math.PI * 2);
      g.fill();
    }
    yield;
    // The line round the Zona: tags are earned inside it. It is drawn as a boundary is printed: one thin line
    // the whole way round, and a band of its colour laid along the inside of it, fading inward, which says at
    // any point of it which side is the Zona. (It was a dashed arc for each round the Zona is made of, and read
    // as a row of circles: "i dont like the segmented circles".)
    g.beginPath();
    // (no line while the Zona voids nothing: ZONA_VOID, off until there are bases)
    for (const ring of ZONA_VOID ? playEdge() : []) {
      g.moveTo(X(ring[0].x), Y(ring[0].z));
      for (let i = 1; i < ring.length - 1; i++) g.lineTo(X(ring[i].x), Y(ring[i].z));
      g.closePath();
    }
    // (the band: the same line stroked wider and wider, faintly, with all of it that falls outside cut away)
    g.save();
    g.clip('evenodd');
    g.strokeStyle = 'rgba(150, 38, 28, 0.024)';
    for (let k = 1; k <= 12; k++) {
      g.lineWidth = k * 3 * S;
      g.stroke();
    }
    g.restore();
    g.strokeStyle = 'rgba(150, 38, 28, 0.9)';
    g.lineWidth = 1.4 * S;
    g.stroke();
    return { c, x0: a.x0, z0: a.z0, S };
  }

  // ------------------------------------------------------------------ each frame it is open

  /** how wide each word is as it is written: measured once, not for every drawing of the sheet, which is every frame it is walked with */
  private widths = new Map<string, number>();

  private wide(s: string, size: number, weight: number, spacing: number, u: number) {
    const key = `${weight}|${size * u}|${spacing}|${s}`, had = this.widths.get(key), g = this.g;
    if (had !== undefined) return had;
    g.font = `${weight} ${Math.round(size * u)}px 'Barlow Condensed', 'Bahnschrift', sans-serif`;
    g.letterSpacing = `${(size * u * spacing).toFixed(1)}px`;
    const w = g.measureText(s).width;
    g.letterSpacing = '0px';
    if (this.widths.size > 4000) this.widths.clear();
    this.widths.set(key, w);
    return w;
  }

  /**
   * The words the map opens with, measured before anybody opens it, one in a frame's spare time (2026-12-27). The names
   * are laid once with every place in the middle of the picture, their widths guessed, for the list of what will be asked.
   */
  private async wordsAhead() {
    await document.fonts?.ready;
    const u = Math.min(2, window.devicePixelRatio || 1), W = window.innerWidth * u, H = window.innerHeight * u, zoom = this.zoom || this.farthest(W, H);
    const k = (Math.min(W, H) / (2 * SQUARE_HALF)) * zoom, asked = new Map<string, [string, number, number, number]>([['', [NO_TAGS, 15, 700, 0.08]]]);
    const measure = (s: string, size: number, weight: number, spacing: number) => (asked.set(`${weight}|${size}|${spacing}|${s}`, [s, size, weight, spacing]), s.length * size * u * 0.5);
    layNames({ spots: this.spots, regions: REGIONS, gases: this.gases, sx: () => W / 2, sy: () => H / 2, W, H, u, k, zoom, touch: TOUCH, names: this.shown.names, taken: [], measure });
    for (const [s, size, weight, spacing] of asked.values()) {
      await breathe();
      this.wide(s, size, weight, spacing, u);
    }
  }

  /** @param yaw the way the player faces, radians (0 = north, turning left is positive) */
  update(x: number, z: number, yaw: number) {
    if (!this.open || !this.sheet) return;
    const m = this.me, live = this.live(), now = performance.now() / 1000;
    if (Math.abs(m.x - x) > 0.3 || Math.abs(m.z - z) > 0.3 || Math.abs(m.yaw - yaw) > 0.02) this.dirty = true;
    m.x = x;
    m.z = z;
    m.yaw = yaw;
    const v = this.view, dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(2, Math.round(v.clientWidth * dpr)), Hh = Math.max(2, Math.round(v.clientHeight * dpr));
    if (v.width !== W || v.height !== Hh) {
      v.width = W;
      v.height = Hh;
      if (this.zoom > 0) this.clamp();
    }
    if (this.zoom === 0) {
      this.zoom = this.farthest();
      this.clamp();
      this.dirty = true;
    }
    if (!this.dirty && !live.pings.length) return;
    this.dirty = false;
    const g = this.g, k = this.perMetre(), u = dpr;
    const sx = (wx: number) => W / 2 + (wx - this.at.x) * k, sy = (wz: number) => Hh / 2 + (wz - this.at.z) * k;
    const on = (px: number, py: number, r = 0) => px > -r && py > -r && px < W + r && py < Hh + r;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#15170f';
    g.fillRect(0, 0, W, Hh);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    for (const s of this.sheet) {
      g.setTransform(k / s.S, 0, 0, k / s.S, sx(s.x0), sy(s.z0));
      g.drawImage(s.c, 0, 0);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    // The Zona's west line, drawn here at one width at any distance: on the sheet it is a metre or two wide, a hair
    // at the whole map's distance, and dark red down the red canyon it runs by (the owner, 2026-10-19: "the map does
    // not show the zona boundaries?"). Its words are put with the names, below.
    // (and the Zona's own line round the towns, drawn smaller on 2026-10-24, the same red but whole, at one width at any
    // distance as the owner drew it: on the sheet alone it was a hair at the whole map's distance)
    if (ZONA_VOID) {
      this.zonaPath ??= (() => {
        const p = new Path2D();
        for (const ring of playEdge()) {
          p.moveTo(ring[0].x, ring[0].z);
          for (let i = 1; i < ring.length - 1; i++) p.lineTo(ring[i].x, ring[i].z);
          p.closePath();
        }
        return p;
      })();
      g.save();
      g.setTransform(k, 0, 0, k, sx(0), sy(0));
      g.lineJoin = 'round';
      g.lineWidth = (5 * u) / k;
      g.strokeStyle = 'rgba(20, 8, 6, 0.5)';
      g.stroke(this.zonaPath);
      g.lineWidth = (2.6 * u) / k;
      g.strokeStyle = 'rgba(255, 64, 44, 0.95)';
      g.stroke(this.zonaPath);
      g.restore();
    }
    const zx = ZONA_VOID ? sx(westAt(220)) : NaN;
    const zonaOn = ZONA_VOID && sx(-2013) < W + 60 * u && sx(-1950) > -60 * u;
    if (zonaOn) {
      g.beginPath();
      for (let z = -776; z <= 776; z += 6) (z === -776 ? g.moveTo : g.lineTo).call(g, sx(westAt(z)), sy(z));
      g.lineWidth = 5 * u;
      g.strokeStyle = 'rgba(20, 8, 6, 0.55)';
      g.stroke();
      g.setLineDash([11 * u, 6 * u]);
      g.lineWidth = 2.4 * u;
      g.strokeStyle = 'rgba(255, 64, 44, 0.95)';
      g.stroke();
      g.setLineDash([]);
    }
    // (names as the owner's picture has them: light lettering on a dark halo, spaced)
    const text = (s: string, px: number, py: number, size: number, colour = '#f4eedc', weight = 700, spacing = 0.08) => {
      g.font = `${weight} ${Math.round(size * u)}px 'Barlow Condensed', 'Bahnschrift', sans-serif`;
      g.letterSpacing = `${(size * u * spacing).toFixed(1)}px`;
      g.lineWidth = Math.max(2.5, size * u * 0.32);
      g.strokeStyle = 'rgba(10, 9, 6, 0.82)';
      g.lineJoin = 'round';
      g.strokeText(s, px, py);
      g.fillStyle = colour;
      g.fillText(s, px, py);
      g.letterSpacing = '0px';
    };
    const measure = (s: string, size: number, weight: number, spacing: number) => this.wide(s, size, weight, spacing, u);
    // (the scale's bar: a round number of metres, about a hand's width of the picture)
    const want = (170 * u) / k, metres = [10, 20, 50, 100, 200, 500, 1000].reduce((p, q) => (Math.abs(q - want) < Math.abs(p - want) ? q : p)), bar = metres * k;
    // Where every name goes, none on another nor under what is over the sheet (layNames): the title, the compass, the
    // legend and the square's box (hud.css), the grid's bands, the scale, and the Zona's words.
    const vr = v.getBoundingClientRect(), f = W / Math.max(1, vr.width), taken: Box[] = [];
    for (const el of this.root.querySelectorAll<HTMLElement>('.hm-cart, .hm-rose, .hm-legend, .hm-sector')) {
      const r = el.getBoundingClientRect();
      if (r.width) taken.push([(r.left - vr.left) * f, (r.top - vr.top) * f, (r.right - vr.left) * f, (r.bottom - vr.top) * f]);
    }
    if (this.shown.grid) {
      const x0 = Math.max(0, sx(WORLD_X0)), y0 = Math.max(0, sy(WORLD_Z0));
      taken.push([x0, y0, W, y0 + 17 * u], [x0, y0, x0 + 19 * u, Hh]);
    }
    taken.push([W - 22 * u - bar - 14 * u, Hh - 56 * u, W, Hh]);
    const zly = Math.min(Hh - 30 * u, Math.max(34 * u, sy(220)));
    if (zonaOn) {
      const b = measure(NO_TAGS, 15, 700, 0.08) + 15 * u * ARROW;
      taken.push([zx - 9 * u - b - 4 * u, zly - 16 * u, zx + 4 * u, zly + 6 * u]);
    }
    const laid = layNames({ spots: this.spots, regions: REGIONS, gases: this.gases, sx, sy, W, H: Hh, u, k, zoom: this.zoom, touch: TOUCH, names: this.shown.names, taken, measure });
    this.laid = laid.marks;
    // the regions, large and faint behind everything else, at any distance but the nearest
    g.globalAlpha = 0.9;
    for (const r of laid.regions) {
      g.textAlign = r.align;
      text(r.text, r.x, r.y, r.size, r.colour, 700, 0.22);
    }
    g.globalAlpha = 1;

    // the gas: the ground it lies on, hatched round
    for (const gas of this.gases) {
      const qx = sx(gas.x), qz = sy(gas.z), qr = gas.r * k;
      if (on(qx, qz, qr)) {
        g.beginPath();
        g.arc(qx, qz, qr, 0, Math.PI * 2);
        g.fillStyle = 'rgba(168, 190, 40, 0.3)';
        g.fill();
        g.setLineDash([7 * u, 5 * u]);
        g.lineWidth = 2 * u;
        g.strokeStyle = 'rgba(96, 112, 10, 0.95)';
        g.stroke();
        g.setLineDash([]);
      }
    }

    // what is kept where: each building that has anything in it, outlined in the colour of its step of the map
    if (this.shown.tiers.length) {
      const line = Math.max(2 * u, Math.min(4.5 * u, k * 1.1));
      for (const h of this.held) {
        if (!this.shown.tiers.includes(h.tier)) continue;
        const px = sx(h.x), py = sy(h.z), w = h.w * k, d = h.d * k;
        if (!on(px, py, Math.max(w, d) + line * 2)) continue;
        g.save();
        g.translate(px, py);
        g.rotate(-h.rot);
        // (a dark edge under the colour, so that a pale one is seen on paper; the colour laid over the building too, thinly)
        g.lineJoin = 'miter';
        g.strokeStyle = 'rgba(20, 18, 12, 0.9)';
        g.lineWidth = line + 2 * u;
        g.strokeRect(-w / 2 - line / 2, -d / 2 - line / 2, w + line, d + line);
        g.fillStyle = onPaper(h.tier);
        g.globalAlpha = 0.35;
        g.fillRect(-w / 2, -d / 2, w, d);
        g.globalAlpha = 1;
        g.strokeStyle = onPaper(h.tier);
        g.lineWidth = line;
        g.strokeRect(-w / 2 - line / 2, -d / 2 - line / 2, w + line, d + line);
        g.restore();
      }
    }

    // a well: a drop of water
    if (this.shown.wells) {
      const r = 6.5 * u;
      for (const t of live.wells) {
        const qx = sx(t.x), qz = sy(t.z);
        if (!on(qx, qz, r * 2)) continue;
        g.beginPath();
        g.moveTo(qx, qz - r * 1.5);
        g.bezierCurveTo(qx + r * 1.3, qz - r * 0.1, qx + r, qz + r, qx, qz + r);
        g.bezierCurveTo(qx - r, qz + r, qx - r * 1.3, qz - r * 0.1, qx, qz - r * 1.5);
        g.fillStyle = '#3f8fd0';
        g.fill();
        g.lineWidth = 1.6 * u;
        g.strokeStyle = INK;
        g.stroke();
      }
    }
    // the traders: a coin of the colour of what each sells, with its letter (the corner map's mark)
    for (const t of live.traders) {
      const qx = sx(t.x), qz = sy(t.z), r = (TOUCH ? 10 : 8.5) * u;
      if (!on(qx, qz, r)) continue;
      traderCoin(g, qx, qz, r, t);
    }
    // supply drops and helicopters down: a crate, for as long as it stands
    for (const d of live.drops) {
      const qx = sx(d.x), qz = sy(d.z), h = 7 * u;
      if (!on(qx, qz, h * 2)) continue;
      g.fillStyle = '#f39a2b';
      g.strokeStyle = INK;
      g.lineWidth = 1.8 * u;
      g.beginPath();
      g.rect(qx - h, qz - h * 0.8, h * 2, h * 1.6);
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(qx - h, qz - h * 0.25);
      g.lineTo(qx + h, qz - h * 0.25);
      g.moveTo(qx, qz - h * 0.8);
      g.lineTo(qx, qz + h * 0.8);
      g.lineWidth = 1.2 * u;
      g.stroke();
    }
    // whoever carries a tag they took: a ring that beats, as on the corner map
    for (const p of live.pings) {
      const age = now - p.at, beat = (age * 1.4) % 1, qx = sx(p.x), qz = sy(p.z), r0 = 8 * u;
      g.lineWidth = 2.4 * u;
      g.strokeStyle = `rgba(214, 48, 24, ${0.9 * (1 - beat)})`;
      g.beginPath();
      g.arc(qx, qz, r0 * (0.6 + beat * 1.9), 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = 'rgb(214, 48, 24)';
      g.beginPath();
      g.arc(qx, qz, r0 * 0.6, 0, Math.PI * 2);
      g.fill();
    }

    // the places: each mark, with its name where layNames found room (the towns and the places that matter at any
    // distance, the small ones nearer); and the one pointed at, named over everything by its mark
    // (the gas's words with them, over the buildings, which covered a letter of them)
    for (const n of laid.gas) {
      if (!n) continue;
      g.textAlign = n.align;
      text(n.text, n.x, n.y, n.size, '#e8f08c');
    }
    if (this.shown.names) {
      const colour = (q: MenuSpot) => (q.tier && this.shown.tiers.includes(q.tier) ? '#fbf6e6' : '#e2dccb');
      for (const m of laid.marks) {
        // (its mark: a dark disc with a rim of its tier's colour, its sign in it)
        g.beginPath();
        g.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        g.fillStyle = 'rgba(16, 14, 10, 0.88)';
        g.fill();
        g.lineWidth = 1.4 * u;
        g.strokeStyle = m.s.tier ? onPaper(m.s.tier) : '#e8d9a8';
        g.stroke();
        const icon = ICON[m.s.kind];
        if (icon) {
          g.fillStyle = '#efe4c2';
          g.font = `700 ${Math.round(m.r * 1.26)}px 'Segoe UI Symbol', 'Barlow Condensed', sans-serif`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(icon, m.x, m.y + 0.5 * u);
          g.textBaseline = 'alphabetic';
        }
        if (m.name) {
          g.textAlign = m.name.align;
          text(m.name.text, m.name.x, m.name.y, m.name.size, colour(m.s), m.name.weight);
        }
      }
      const m = this.hot && laid.marks.find((q) => q.s === this.hot && !q.name);
      if (m) {
        const name = m.s.name.toUpperCase(), tx = m.x + m.r + 6 * u, ty = m.y + m.size * u * 0.34, w = measure(name, m.size, 700, 0.08);
        g.fillStyle = 'rgba(14, 13, 11, 0.86)';
        g.fillRect(tx - 4 * u, m.y - m.size * u * 0.7, w + 10 * u, m.size * u * 1.4);
        g.textAlign = 'left';
        text(name, tx, ty, m.size, '#fbf6e6');
      }
    }

    // every vehicle nobody is in, each by its kind (vehicleMark): over the places' names, so that none is hidden under one (the hospital's helicopter was)
    if (this.shown.cars) {
      const h = 8 * u;
      for (const j of live.jeeps) {
        const qx = sx(j.x), qz = sy(j.z);
        if (on(qx, qz, h * 3)) vehicleMark(g, qx, qz, h, j.k, INK, 1.8 * u);
      }
    }
    // the grid's letters and numbers, along the top and down the left of the picture
    if (this.shown.grid) {
      // (along the sheet's own edges where the whole of it is in the picture, and the picture's where it runs off it)
      // (the bands along the world's top and down its west edge; the letters and numbers the square's, as they always
      // were: the ground west of it has none as yet)
      const half = SQUARE_HALF, x0 = Math.max(0, sx(WORLD_X0)), x1 = Math.min(W, sx(WORLD_X1)), y0 = Math.max(0, sy(WORLD_Z0)), y1 = Math.min(Hh, sy(WORLD_Z1));
      g.fillStyle = 'rgba(21, 23, 15, 0.82)';
      g.fillRect(x0, y0, x1 - x0, 17 * u);
      g.fillRect(x0, y0, 19 * u, y1 - y0);
      g.font = `700 ${Math.round(11 * u)}px 'JetBrains Mono', ui-monospace, monospace`;
      g.fillStyle = '#e9e4d8';
      g.textAlign = 'center';
      // (the columns across the whole world, from its west edge: they were the square's alone, and the west had none)
      for (let k = COL0; -half + (k + 0.5) * GRID < WORLD_X1; k++) {
        const px = sx(-half + (k + 0.5) * GRID);
        if (px > x0 + 24 * u && px < x1 - 6 * u) g.fillText(colName(k), px, y0 + 12.5 * u);
      }
      for (let i = 0; (i + 0.5) * GRID < 2 * SQUARE_HALF; i++) {
        const py = sy(-half + (i + 0.5) * GRID);
        if (py > y0 + 24 * u && py < y1 - 6 * u) g.fillText(String(i + 1), x0 + 9.5 * u, py + 4 * u);
      }
    }

    // a scale: a round number of metres, about a hand's width of the picture, as a bar in four on a dark panel
    {
      const m = metres, len = bar;
      const x1 = W - 22 * u, y1 = Hh - 22 * u;
      g.fillStyle = 'rgba(14, 13, 11, 0.86)';
      g.fillRect(x1 - len - 14 * u, y1 - 34 * u, len + 28 * u, 46 * u);
      g.strokeStyle = 'rgba(200, 180, 130, 0.45)';
      g.lineWidth = 1 * u;
      g.strokeRect(x1 - len - 14 * u, y1 - 34 * u, len + 28 * u, 46 * u);
      g.fillStyle = '#e4ddcc';
      for (let q = 0; q < 4; q++) if (q % 2 === 0) g.fillRect(x1 - len + (q * len) / 4, y1 - 8 * u, len / 4, 6 * u);
      g.strokeStyle = '#e4ddcc';
      g.strokeRect(x1 - len, y1 - 8 * u, len, 6 * u);
      g.font = `600 ${Math.round(10.5 * u)}px 'JetBrains Mono', ui-monospace, monospace`;
      g.textAlign = 'center';
      for (let q = 0; q <= 4; q += 2) {
        g.textAlign = q === 0 ? 'left' : q === 4 ? 'right' : 'center';
        g.fillText(q === 4 ? `${m} M` : String((m * q) / 4), x1 - len + (q * len) / 4 + (q === 4 ? 6 * u : 0), y1 - 14 * u);
      }
    }

    // everybody else, to an admin: a dot each, and their name (how, is the admin's to choose: see `drawPeople`)
    if (this.admin && ((this.adm.on && this.people.length) || this.adm.ring)) {
      g.save();
      this.drawPeople(g, sx, sy, W, Hh, u, k);
      g.restore();
    }
    // the next stop on the way down
    if (this.next) {
      const px = sx(this.next.x), py = sy(this.next.z), r = 8 * u;
      g.save();
      drawPin(g, px, py, r, { fill: '#ff8a1f', edge: '#2a1605', halo: 'rgba(255, 248, 224, 0.9)' });
      g.font = `700 ${Math.round(14 * u)}px 'Barlow Condensed', 'Bahnschrift', sans-serif`;
      g.textAlign = 'center';
      g.lineJoin = 'round';
      g.lineWidth = 3 * u;
      g.strokeStyle = 'rgba(255, 248, 224, 0.9)';
      g.strokeText(this.next.name, px, py + 15 * u);
      g.fillStyle = '#8a3f06';
      g.fillText(this.next.name, px, py + 15 * u);
      g.restore();
    }
    // the others in the player's party: green, as their dots over their heads are
    if (this.mates.length) {
      g.save();
      g.font = `600 ${Math.round(13 * u)}px 'Barlow Condensed', 'Bahnschrift', sans-serif`;
      g.textAlign = 'left';
      g.lineJoin = 'round';
      for (const q of this.mates) {
        const px = sx(q.x), py = sy(q.z), r = 5 * u;
        if (!on(px, py, 80 * u)) continue;
        g.beginPath();
        g.arc(px, py, r, 0, Math.PI * 2);
        g.fillStyle = '#86d46f';
        g.fill();
        g.lineWidth = 1.6 * u;
        g.strokeStyle = INK;
        g.stroke();
        g.lineWidth = 3 * u;
        g.strokeStyle = 'rgba(255, 248, 224, 0.9)';
        g.strokeText(q.name, px + r + 3 * u, py + 4 * u);
        g.fillStyle = '#2e5a22';
        g.fillText(q.name, px + r + 3 * u, py + 4 * u);
      }
      g.restore();
    }

    // the player's own bookmark (bookmark.ts): a pin, and how far it is from them
    const pin = bookmark();
    if (pin) {
      const qx = sx(pin.x), qz = sy(pin.z), r = 7 * u;
      if (on(qx, qz, 40 * u)) {
        // (as the player's own arrow is drawn on this sheet: red, ringed in cream, the owner's ink round that)
        drawPin(g, qx, qz, r, { fill: '#d2311b', edge: INK, halo: '#fff8e0' });
        drawLabel(g, distanceText(Math.hypot(pin.x - x, pin.z - z)), qx, qz + 15 * u, 14 * u);
      }
    }
    // (no tags west of the line, ever; east of it, only inside the Zona's own line, drawn on the sheet: 2026-10-24)
    if (zonaOn) {
      g.textAlign = 'right';
      text(NO_TAGS, zx - 9 * u, zly, 15, '#ff7a62');
      g.textAlign = 'left';
      const e = 15 * u, ax = zx - 9 * u - measure(NO_TAGS, 15, 700, 0.08) - e * 0.2, ay = zly - e * 0.34;
      g.beginPath();
      g.moveTo(ax, ay - e * 0.22);
      g.lineTo(ax - e * 0.4, ay);
      g.lineTo(ax, ay + e * 0.22);
      g.closePath();
      g.stroke();
      g.fill();
    }

    // you: an arrow pointing the way you face
    {
      const s = 11 * u;
      g.save();
      g.translate(sx(x), sy(z));
      g.rotate(-yaw);
      g.beginPath();
      g.moveTo(0, -s);
      g.lineTo(s * 0.62, s * 0.72);
      g.lineTo(0, s * 0.34);
      g.lineTo(-s * 0.62, s * 0.72);
      g.closePath();
      g.lineWidth = 4 * u;
      g.strokeStyle = '#fff8e0';
      g.stroke();
      g.fillStyle = '#d2311b';
      g.fill();
      g.lineWidth = 1.2 * u;
      g.strokeStyle = INK;
      g.stroke();
      g.restore();
    }
  }
}
