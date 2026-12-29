// The panel of somebody with a role (2026-10-11; laid out again 2026-10-12).
//
// It gives no order of its own. Every button writes the order it stands for (see src/net/orders.ts) and has the
// game send it as if it had been typed, so the server holds a button to exactly what it holds a typed order to,
// and what came of it is said back in words: here, along the bottom, and in the chat. The lists are asked of the
// server while the panel is open (`ask`), every two seconds.
//
// How it is laid out, and why. The first one had the players on one page and the things to hand out on another,
// and whoever was picked on the first was silently who the second gave to: "why am i selecting the player on 1
// screen and then manipulating the player on another it makes no sense ... it should be EASY to use and
// intuitive". So:
//   - WHO is down the left, always: yourself at the top, then everybody online. One of them is picked at all times.
//   - WHAT is on the right, and is all about whoever is picked: their card across the top, and under it what can be
//     done to them, the things that can be given to them (as pictures), and the kits. Every button says who it is for.
//   - The server's own pages (a word to everybody, the bans, the roles) are reached from the foot of the left side.
//     So is Entities: what can be stood in the world and taken out of it (cars, the infected), drawn row by row
//     from the one list of them in src/net/orders.ts.
// Every name is set as text and never as markup; the only markup made here is the drawings of the icons, which are
// written out below.
//
// The window (2026-10-13: "We can make the admin panel take up more of the screen so theres more space to work
// with and less scrolling, not 100% of the screen but maybe more. maybe make the window resizable, that would be
// best"). It opens at most of the screen, is moved by its title bar and resized by any edge or corner, and where
// it was left is kept by the browser (`zona.admin.window`); "Reset layout" in the title bar, or a double click on
// the bar, puts it back. Nothing in it is laid out to a size in pixels of the window: every page is a grid that
// takes as many columns as there is room for.
//
// What is drawn again, and when. The lists come every two seconds while it is open. Each part (the bar, the left
// side, the head, the body, the foot) is made again only when what it shows has changed, and whatever in it had
// the keyboard is given the keyboard back (`swap`): the panel can be worked with Tab and Enter alone.

import type { AdminLists } from '../net/protocol';
import '../net/orders';
import type { Entity, Role } from '../net/orders';
import { ITEMS } from '../sim/items';
import '../sim/kits';
import '../sim/powers';
import { ANIMALS } from '../sim/animals';
import type { S2C } from '../net/protocol';

import { controls, keyOf, shown } from '../core/keys';
import './admin.css';
import { StoreTab } from './admin-store';
import { windowMethods } from './admin/window';
import { partsMethods } from './admin/parts';
import { playerMethods } from './admin/player';
import { pagesMethods } from './admin/pages';
import { worldMethods } from './admin/world';

export interface AdminActions {
  /** an order, as it would be typed (`/kick #12 why`) */
  order(line: string): void;
  /** the lists are wanted (again); with `find`, the All players search too */
  ask(find?: string): void;
  /** the picture of a player's note is wanted (server/notes.ts) */
  picture(n: number): void;
  /** the free camera, put on or off */
  freecam(on: boolean): void;
  /** the map, opened to be right-clicked on */
  map(): void;
  /** the free camera, set behind a player and kept with them as they go */
  watch(id: number): void;
  /** night made day, in this game alone */
  night(on: boolean): void;
  /** the colour of the word ADMIN before this admin's name in the chat (null: the rainbow; 'off': no tag at all) */
  tint(color: string | null): void;
  /** one of the far sight's switches (the ESP list) put on or off: everybody's name, every thing lying about, every animal, every one of the infected */
  esp(which: EspSwitch, on: boolean): void;
  /** how far off animals are drawn for this admin, metres (never past the draw distance, whatever is chosen) */
  animalsFar(m: number): void;
  /** what the middle of the game's view is on, behind the window (null: nothing within reach) */
  look(): AdminLook | null;
  /** somebody has been picked on the left (0: nobody): the admin's map rings them too */
  picked(id: number): void;
  /** an order to the store's book (src/ui/admin-store.ts) */
  store(act: unknown): void;
  close(): void;
}

/** the far sight's switches: what each shows, through anything */
export type EspSwitch = 'names' | 'loot' | 'animals' | 'infected';
export const ESP_LIST: { k: EspSwitch; label: string; does: string; ic: string }[] = [
  { k: 'names', label: 'Players', does: 'Everybody’s name where they are, however far', ic: 'eye' },
  { k: 'loot', label: 'Loot', does: 'Every thing within 150 m of your view: on the ground, put away, on bodies, in crates and stashes', ic: 'box' },
  // (2026-10-24: "admin panel needs a toggle for show animals")
  { k: 'animals', label: 'Animals', does: 'Every animal on the map, however far: down or bleeding too', ic: 'animal' },
  { k: 'infected', label: 'Infected', does: 'Every one of the infected on the map, however far, and those down', ic: 'infected' },
];

/** the Animal distance's choices, metres (ANIMALS.admin at most: the server holds it to that) */
export const ANIMAL_REACH = [300, 500, 600, 800, 1000, 1500].filter((m) => m <= ANIMALS.admin);

/** what the middle of the view is on: where, how far off, and what it is */
export interface AdminLook {
  x: number;
  y: number;
  z: number;
  dist: number;
  /** level ground, or a floor: a thing can be stood on it at that height */
  flat: boolean;
  /** what it is, in a few words: "the ground", "car number 7" */
  what: string;
  /** a car: its number */
  car?: number;
  /** an animal: its number, for /del animal */
  animal?: number;
  /** a body: its number, for /delbody (a player's body's uid, or the number of one of the infected) */
  body?: string;
}
/** one of those online, as the lists have them */
export type AdminPlayer = AdminLists['players'][number];

/** what the panel is told of whoever has it open */
export interface AdminSelf {
  role: Role | null;
  /** a head admin (the server's word): the restart is theirs alone */
  top?: boolean;
  id: number;
  god: boolean;
  hidden: boolean;
  clip: boolean;
  voidInv: boolean;
  voidTag: boolean;
  /** what they carry weighs nothing; firing takes no round out of their gun (src/sim/powers.ts) */
  weightless: boolean;
  endless: boolean;
  /** their inventory never fills: what their pockets cannot take goes into the hold (not said by a game from before it: off) */
  bottomless?: boolean;
  creative?: boolean;
  /** the server's hour, whether an admin has stopped it, and the weather, whether an admin holds it (server/sky.ts) */
  clock?: string;
  stopped?: boolean;
  weather?: string;
  weatherHeld?: boolean;
  /** it is day in this game alone, whatever the hour */
  night: boolean;
  /** everybody's name is shown where they are */
  names: boolean;
  /** every thing lying about is shown where it is */
  loot?: boolean;
  /** every animal is shown where it is */
  animals?: boolean;
  /** and every one of the infected */
  infected?: boolean;
  /** how far off animals are drawn for them, metres, and their draw distance, which it never passes */
  animalsFar?: number;
  draw?: number;
  /** the colour chosen for the word ADMIN in the chat (null: the rainbow) */
  tint: string | null;
  freecam: boolean;
  x: number;
  z: number;
}

export type Player = AdminPlayer;
type View = 'who' | 'world' | 'entities' | 'server' | 'bans' | 'roles' | 'store' | 'people' | 'reports';
type Sub = 'actions' | 'items' | 'kits' | 'pockets';
/** where the window stands and how big it is, in pixels of the screen */
export type Box = { x: number; y: number; w: number; h: number };
export const WINDOW_KEPT = 'zona.admin.window';
/** where a thing given from the panel goes, as this admin last chose: kept in their browser ('ground': at the feet; anything else, or nothing kept: into the inventory) */
export const GIVE_KEPT = 'zona.admin.give';
/** the least the window is made, the most it opens at when nothing is kept, and how near the edge of the screen it goes */
export const MIN_W = 720, MIN_H = 440, OPEN_W = 1760, OPEN_H = 1120, GAP = 8;
/** the edges and corners it is resized by */
export const EDGES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'] as const;
/** how many of a thing one press of Spawn can stand: these, as far as its row in ENTITIES allows */
export const COUNTS = [1, 2, 3, 5, 10, 25];
/** how far about the admin the infected are put down, metres */
export const CULL = [30, 60, 120, 250];
/** the drawing each kind of thing goes by on the Entities page (a new kind in ENTITIES is asked for one here) */
export const ENTITY_ICON: Record<Entity['kind'], string> = { car: 'car', infected: 'infected', animal: 'animal' };
/** what somebody carries, as the server last had it from their game (`/pockets`) */
type Pockets = Extract<S2C, { t: 'inv' }>;
export const SLOT_NAME: Record<string, string> = { primary: 'On the back', secondary: 'On the back', holster: 'Holster', head: 'Head', face: 'Face', vest: 'Vest', back: 'Pack', hands: 'Hands', feet: 'Feet', neck: 'Round the neck', melee: 'Belt' };
export const POCKET_NAME: Record<string, string> = { tags: 'Tag pouch', jacket: 'Jacket', pants: 'Trousers', hold: 'Hold (an admin’s bottomless inventory)' };
export const KIND: Record<string, string> = { weapon: 'Guns', magazine: 'Magazines', ammo: 'Ammunition', attachment: 'Attachments', melee: 'Melee', clothing: 'Clothing', medical: 'Medical', food: 'Food', drink: 'Drink', tool: 'Tools', stash: 'Containers', misc: 'Other' };
export const KINDS = [...new Set(Object.values(KIND))];
/** everything there is to give, in the order the grid shows it, and how many there are of each kind: worked out once, the first time the grid is drawn (it was sorted and counted over at every drawing) */
let GIVEN: { all: (typeof ITEMS)[string][]; count: Record<string, number> } | null = null;
export const given = () => {
  if (GIVEN) return GIVEN;
  const kindOf = (d: (typeof ITEMS)[string]) => KIND[d.category] ?? 'Other';
  const all = Object.values(ITEMS).filter((d) => d.id !== 'dogtag').sort((a, b) => KINDS.indexOf(kindOf(a)) - KINDS.indexOf(kindOf(b)) || a.name.localeCompare(b.name));
  const count: Record<string, number> = {};
  for (const d of all) count[kindOf(d)] = (count[kindOf(d)] ?? 0) + 1;
  return (GIVEN = { all, count });
};

/** The icons: each a few strokes on a square of 24. Drawn here; nothing is fetched. */
const ICON: Record<string, string> = {
  shield: '<path d="M12 3l7 3v5c0 4.6-3 8-7 10-4-2-7-5.4-7-10V6z"/>',
  ghost: '<path d="M6 20V10a6 6 0 0 1 12 0v10l-3-2-3 2-3-2z"/><circle cx="10" cy="10.5" r="0.9" fill="currentColor"/><circle cx="14" cy="10.5" r="0.9" fill="currentColor"/>',
  fly: '<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>',
  camera: '<path d="M4 8h3l2-2h6l2 2h3v11H4z"/><circle cx="12" cy="13.5" r="3.4"/>',
  sun: '<circle cx="12" cy="12" r="3.6"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>',
  heart: '<path d="M12 20s-7-4.6-7-10.2A3.8 3.8 0 0 1 12 7.6a3.8 3.8 0 0 1 7 2.2C19 15.4 12 20 12 20z"/>',
  skull: '<path d="M6 11a6 6 0 1 1 12 0v4.5h-2V19H8v-3.5H6z"/><circle cx="9.7" cy="11.5" r="1.3" fill="currentColor"/><circle cx="14.3" cy="11.5" r="1.3" fill="currentColor"/><path d="M11 19v-2M13 19v-2"/>',
  goto: '<path d="M4 12h13M12 6.5l5.5 5.5-5.5 5.5"/><path d="M20.5 5v14"/>',
  bring: '<path d="M20 12H7M12 6.5L6.5 12l5.5 5.5"/><path d="M3.5 5v14"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  mail: '<path d="M3.5 6h17v12h-17z"/><path d="M3.5 7l8.5 6 8.5-6"/>',
  warn: '<path d="M12 4l9 16H3z"/><path d="M12 10v4.5"/><circle cx="12" cy="17.2" r="0.6" fill="currentColor"/>',
  mute: '<path d="M4 10v4h3.5l4.5 4V6l-4.5 4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
  sound: '<path d="M4 10v4h3.5l4.5 4V6l-4.5 4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
  kick: '<path d="M10 4H5v16h5"/><path d="M9.5 12H20M15.5 7.5L20 12l-4.5 4.5"/>',
  clock: '<circle cx="12" cy="12" r="8.2"/><path d="M12 7.5V12l3 2"/>',
  ban: '<circle cx="12" cy="12" r="8.2"/><path d="M6.2 6.2l11.6 11.6"/>',
  star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L12 16.9l-5.3 2.8 1.1-5.9-4.3-4.1 5.9-.8z"/>',
  coin: '<circle cx="12" cy="12" r="8"/><path d="M12 7v10M14.6 9.6c-.3-.9-1.3-1.4-2.6-1.4-1.5 0-2.6.7-2.6 1.8 0 2.6 5.3 1.3 5.3 4 0 1.1-1.1 1.9-2.7 1.9-1.4 0-2.4-.6-2.7-1.6"/>',
  map: '<path d="M9 4.5l-6 2v13l6-2 6 2 6-2v-13l-6 2z"/><path d="M9 4.5v13M15 6.5v13"/>',
  megaphone: '<path d="M4 10v4l11 4.5v-13z"/><path d="M15 9.5a2.8 2.8 0 0 1 0 5M6.5 14.5V19h3v-3.3"/>',
  box: '<path d="M3.5 8L12 4l8.5 4v8L12 20l-8.5-4z"/><path d="M3.5 8L12 12l8.5-4M12 12v8"/>',
  pack: '<path d="M8 8V6.5a4 4 0 0 1 8 0V8"/><path d="M5.5 8h13v12h-13z"/><path d="M9 13h6v3H9z"/>',
  server: '<path d="M4 5h16v6H4zM4 13h16v6H4z"/><circle cx="7.3" cy="8" r="0.8" fill="currentColor"/><circle cx="7.3" cy="16" r="0.8" fill="currentColor"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5.5 5.5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M4.5 12.5l5 5 10-11"/>',
  user: '<circle cx="12" cy="8.5" r="3.6"/><path d="M5 20a7 7 0 0 1 14 0"/>',
  bolt: '<path d="M13 3L5 13.5h6L10 21l9-11h-6z"/>',
  pin: '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0C18.5 14.8 12 21 12 21z"/><circle cx="12" cy="10" r="2.3"/>',
  trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"/>',
  lock: '<rect x="6" y="11" width="12" height="9" rx="1"/><path d="M9 11V8a3 3 0 0 1 6 0v3"/>',
  car: '<path d="M4 16v-4l2-5h12l2 5v4z"/><circle cx="8" cy="16.5" r="1.6"/><circle cx="16" cy="16.5" r="1.6"/>',
  moon: '<path d="M19 14.5A8 8 0 0 1 9.5 5a8 8 0 1 0 9.5 9.5z"/>',
  flag: '<path d="M6 21V4M6 5h11l-2 4 2 4H6"/>',
  keys: '<path d="M4 7h16v10H4z"/><path d="M7 10.5h1M10.5 10.5h1M14 10.5h1M7.5 14h9"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  right: '<path d="M9 6l6 6-6 6"/>',
  // (a paw: an animal, 2026-10-23)
  animal: '<circle cx="5.5" cy="10" r="1.8"/><circle cx="9.5" cy="6" r="1.8"/><circle cx="14.5" cy="6" r="1.8"/><circle cx="18.5" cy="10" r="1.8"/><path d="M12 11.5c-2.8 0-5.5 3.6-5.5 6c0 1.8 1.8 2.3 2.9 1.8c.9-.4 1.7-.6 2.6-.6s1.7.2 2.6.6c1.1.5 2.9 0 2.9-1.8c0-2.4-2.7-6-5.5-6z"/>',
  infected: '<circle cx="9" cy="5.5" r="2.4"/><path d="M9 8v7.5M9 10.5h8.5M9 13h7.5M9 15.5l-3 5M9 15.5l3 5"/>',
  target: '<circle cx="12" cy="12" r="6.5"/><path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5"/>',
  window: '<path d="M4 5.5h16v13H4z"/><path d="M4 9h16"/><path d="M10 12.5l-2 2 2 2M8 14.5h6.5"/>',
  grip: '<path d="M20 9L9 20M20 14l-6 6M20 19l-1 1"/>',
  weight: '<path d="M9.5 8a2.5 2.5 0 1 1 5 0"/><path d="M7.5 8h9l2.5 11.5h-14z"/>',
  rounds: '<path d="M5.5 20V10l1.5-4.5L8.5 10v10zM10.5 20V10L12 5.5l1.5 4.5v10zM15.5 20V10L17 5.5l1.5 4.5v10z"/>',
  refill: '<path d="M6 4.5h7.5v15H6z"/><path d="M6 8.5h7.5M6 12.5h7.5"/><path d="M18 7v9M15.5 13.5L18 16l2.5-2.5"/>',
  hold: '<path d="M3.5 5h17v4.5h-17z"/><path d="M5.5 9.5V19M18.5 9.5V19"/><path d="M12 12v7.5M9 16.5l3 3 3-3"/>',
};
export const icon = (name: string, cls = '') => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', `adm-ic ${cls}`.trim());
  s.innerHTML = ICON[name] ?? '';
  return s;
};

export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
};

export class AdminUI {
  /** the STORE tab (src/ui/admin-store.ts) */
  store = new StoreTab({ el, button: (l, on, c, ic) => this.button(l, on, c, ic), grave: (k, l, on, ic) => this.grave(k, l, on, ic), order: (a) => this.act.store(a), redraw: () => this.isOpen && this.draw(true) });
  /** the server's answer to an order to the store's book */
  storeGot(m: { ok: boolean; view?: unknown; why?: string; who?: { name: string; acct: string; online: boolean }[] }) {
    this.store.got(m);
  }
  root = el('div', 'adm');
  isOpen = false;
  view: View = 'who';
  /**
   * The All players search: what is typed, the wait before it is asked, what was last asked, and what came of it. Asked
   * only when searched (typing, Enter, the button) and kept until the next search: the lists come every two seconds,
   * some without it, and each one drew the results away (2026-10-27: "it shows th elist of names then rerenders
   * everything, terrible ux").
   */
  findAll = '';
  findT = 0;
  searched = '';
  found: { q: string; rows: NonNullable<AdminLists['found']> } | null = null;
  sub: Sub = 'actions';
  self: AdminSelf = { role: null, id: 0, god: false, hidden: false, clip: false, voidInv: false, voidTag: false, weightless: false, endless: false, night: false, names: false, tint: null, freecam: false, x: 0, z: 0 };
  lists: AdminLists = { players: [], gone: [], bans: [], roles: [], checks: '' };
  /** the pictures of players' notes looked at, by the note's number (null: no longer kept) */
  notePics = new Map<number, string | null>();
  /** who everything on the right is about: a player's number (the admin's own, when it is themselves) */
  target = 0;
  /** what is typed in the boxes: kept while the lists are drawn again */
  find = '';
  /** what is typed to find somebody among the banned and the kept off */
  findBan = '';
  why = '';
  words = '';
  toAll = '';
  thing = '';
  kind = '';
  count = 1;
  /** a gun is handed over with a magazine in reach and something to put in it */
  fed = true;
  /**
   * Where a thing given goes: into the inventory of whoever it is for (what finds no room there lies at their
   * feet), or at their feet as it always did. Into the inventory unless this admin has chosen otherwise, and what
   * they chose is kept for them (2026-10-13: "the default mode for spawning loot for somone should be in their
   * inventory unless on space").
   */
  giveTo: 'inventory' | 'ground' = 'inventory';
  where = ['', ''];
  /** a button that has to be pressed twice (a ban, a killing): which, and until when the second press counts */
  sure: { key: string; until: number } | null = null;
  said: { at: number; text: string }[] = [];
  /** why the server is to restart, for the banner: a box of its own */
  restartWhy = '';
  /** which groups of places to travel to are open */
  openPlaces = new Set(['places']);
  /** each player's head, drawn by the game (see `setHeads`): by their number */
  heads: Record<number, string> = {};
  timer = 0;
  side = el('div', 'adm-side');
  head = el('div', 'adm-head');
  body = el('div', 'adm-body');
  log = el('div', 'adm-log');
  bar = el('div', 'adm-bar');
  /** what the body was last drawn as: it is not drawn again for a list that says the same */
  drawn = '';
  /** and the same for the bar, the left side, the head and the foot */
  drawnBar = '';
  drawnSide = '';
  drawnHead = '';
  drawnLog = '';
  /** counted up whenever the heads change, and whenever the server says something: the parts that show them are made again */
  headsN = 0;
  saidN = 0;
  /** the last answer to /stashes, its STASHES lines (server/stash-list.ts): copied in one press, as nothing said here can be selected */
  stashLines: string[] = [];
  held = false;
  /** where the window was left by whoever moved or resized it (null: where it opens), and where it stands now */
  box: Box | null = null;
  shown: Box = { x: 0, y: 0, w: 0, h: 0 };
  /** the Entities page: where a new thing is put, how many of each, and what the view was on when it was last asked */
  spawnAt: 'front' | 'look' = 'front';
  spawnN: Record<string, number> = {};
  /** the animal the one Animal tile on the Entities page stands */
  spawnBeast = '';
  /** the far sight's list is open */
  espOpen = false;
  looked: AdminLook | null = null;

  constructor(public places: { name: string; x: number; z: number; kind?: string }[], public act: AdminActions, public pictures: Record<string, string> = {}) {
    const main = el('div', 'adm-main');
    main.append(this.head, this.body);
    const mid = el('div', 'adm-mid');
    mid.append(this.side, main);
    this.root.append(this.bar, mid, this.log);
    // The window: moved by its bar, resized by any edge or corner, and kept where it was left.
    try {
      const b = JSON.parse(localStorage.getItem(WINDOW_KEPT) ?? 'null') as Partial<Box> | null;
      if (b && [b.x, b.y, b.w, b.h].every((v) => typeof v === 'number' && Number.isFinite(v))) this.box = { x: b.x!, y: b.y!, w: b.w!, h: b.h! };
    } catch {
      /* nothing kept: it opens where it is made */
    }
    try {
      if (localStorage.getItem(GIVE_KEPT) === 'ground') this.giveTo = 'ground';
    } catch {
      /* nothing kept: into the inventory */
    }
    for (const edge of EDGES) {
      const h = el('div', `adm-edge ${edge}`);
      h.addEventListener('pointerdown', (e) => this.grab(e, edge));
      this.root.append(h);
    }
    const grip = el('div', 'adm-grip');
    grip.title = 'Drag to resize the window';
    grip.append(icon('grip'));
    grip.addEventListener('pointerdown', (e) => this.grab(e, 'se'));
    this.root.append(grip);
    this.bar.title = 'Drag to move the window. Double-click to put it back where it opens.';
    this.bar.addEventListener('pointerdown', (e) => {
      if (!(e.target as HTMLElement).closest('button, input, kbd')) this.grab(e, 'move');
    });
    this.bar.addEventListener('dblclick', (e) => {
      if (!(e.target as HTMLElement).closest('button, input')) this.resetLayout();
    });
    window.addEventListener('resize', () => this.isOpen && this.fit());
    // (the window can be given the keyboard itself, so that Tab starts inside it and its key shuts it)
    this.root.tabIndex = -1;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Admin panel');
    // (a key pressed in the panel is the panel's: nothing of it reaches the game, but the two that shut it)
    this.root.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') return;
      e.stopPropagation();
      if (e.code === keyOf(controls(), 'Backquote')) {
        e.preventDefault();
        // (not a key held down: the window has the keyboard from the moment it opens, and the key that opened it is still down)
        if (!e.repeat) this.act.close();
      }
    });
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    // (nothing is drawn again between a button going down and coming up: the press would be lost)
    this.root.addEventListener('pointerdown', () => (this.held = true));
    window.addEventListener('pointerup', () => (this.held = false));
  }

  open(self: AdminSelf) {
    this.self = self;
    this.isOpen = true;
    this.root.classList.add('open');
    this.fit();
    if (!this.target || (self.role !== 'admin' && this.target === self.id)) this.target = self.role === 'admin' ? self.id : 0;
    if (self.role !== 'admin') {
      this.sub = 'actions';
      if (this.view === 'entities' || this.view === 'bans' || this.view === 'roles' || this.view === 'store' || this.view === 'people' || this.view === 'reports') this.view = 'who';
    }
    // (what the view is on, behind the window: asked now, while it is still what the admin was looking at)
    this.looked = self.role === 'admin' ? this.act.look() : null;
    this.draw(true);
    this.askLists();
    window.clearInterval(this.timer);
    this.timer = window.setInterval(() => this.isOpen && this.askLists(), 2000);
    this.root.focus({ preventScroll: true });
  }

  /**
   * Somebody picked from outside the panel (their dot on the admin's map): everything on the right is about them.
   * @param message the box that writes to them is given the keyboard
   */
  select(id: number, message = false) {
    if (id !== this.self.id && !this.lists.players.some((p) => p.id === id)) return;
    this.target = id;
    this.view = 'who';
    if (message || !this.admin) this.sub = 'actions';
    if (!this.isOpen) return;
    this.draw(true);
    if (message) this.body.querySelector<HTMLInputElement>('input[data-k="i:message"]')?.focus();
  }

  close() {
    this.isOpen = false;
    this.root.classList.remove('open');
    window.clearInterval(this.timer);
    (document.activeElement as HTMLElement | null)?.blur?.();
  }

  /** what the server says of this player has changed (a power put on, a role taken) */
  setSelf(self: AdminSelf) {
    const same = (Object.keys(self) as (keyof AdminSelf)[]).every((k) => k === 'x' || k === 'z' || self[k] === this.self[k]);
    this.self = self;
    // (no longer an admin: the pages that are an admin's alone are left)
    if (self.role !== 'admin' && (this.view === 'entities' || this.view === 'bans' || this.view === 'roles' || this.view === 'store' || this.view === 'people' || this.view === 'reports')) this.view = 'who';
    if (this.isOpen && !same) this.draw();
  }

  /** what somebody carries has come from the server (asked for with `/pockets`) */
  setPockets(m: Pockets) {
    this.pockets = m;
    if (this.isOpen && this.sub === 'pockets') this.draw(true);
  }
  pockets: Pockets | null = null;
  pocketsAsked = 0;

  setLists(l: AdminLists) {
    this.lists = l;
    // (a search's answer, kept until the next: the lists without one leave it as it is)
    if (l.found && this.searched) this.found = { q: this.searched, rows: l.found };
    // (a mod has nobody picked until there is somebody to pick)
    if (!this.pick() && this.self.role !== 'admin') this.target = l.players.find((p) => p.id !== this.self.id)?.id ?? 0;
    if (this.isOpen) this.draw();
  }

  /** everybody's head, as the game has drawn them: shown in place of the letter in the round badge */
  setHeads(heads: Record<number, string>) {
    const same = Object.keys(heads).length === Object.keys(this.heads).length && Object.entries(heads).every(([id, url]) => this.heads[Number(id)] === url);
    this.heads = heads;
    if (same) return;
    this.headsN++;
    if (!this.isOpen) return;
    if (!this.typing(this.side)) this.drawSide();
    this.drawHead();
  }

  /** a line the server said back: shown along the bottom */
  say(text: string) {
    if (/^\d+ stashes kept/.test(text)) this.stashLines = [];
    if (text.startsWith('STASHES ')) this.stashLines.push(text);
    this.said.push({ at: Date.now(), text });
    this.saidN++;
    if (this.said.length > 60) this.said.shift();
    if (this.isOpen) this.drawLog();
  }

  typing(inside: HTMLElement = this.root) {
    const a = document.activeElement;
    return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') && inside.contains(a);
  }

  /** a note's picture has come (base64), or word that it is no longer kept */
  notePicture(n: number, jpg: string | null) {
    this.notePics.set(n, jpg);
    this.draw();
  }

  /** the lists asked for (again) */
  askLists() {
    this.act.ask();
  }

  /** the All players search asked for, as it stands */
  search() {
    window.clearTimeout(this.findT);
    const q = this.findAll.trim();
    this.searched = q.length > 1 ? q : '';
    if (this.searched) this.act.ask(this.searched);
    else this.found = null;
    this.draw(true);
  }

  send(line: string) {
    this.act.order(line.trim());
    // (and what it did is in the lists a moment later)
    window.setTimeout(() => this.isOpen && this.askLists(), 700);
  }

  // ---------------------------------------------------------------- who is picked

  get admin() {
    return this.self.role === 'admin';
  }
  /** the row of whoever is picked (their own, made up from what the game knows, until the server's list has come) */
  pick(): Player | null {
    const p = this.lists.players.find((q) => q.id === this.target);
    if (p) return p;
    if (this.target && this.target === this.self.id) return { id: this.self.id, name: 'You', role: this.self.role, x: Math.round(this.self.x), z: Math.round(this.self.z), alive: true, flags: 0, mins: 0, hp: 100, kills: 0, tags: 0 } as Player;
    return null;
  }
  get mine() {
    return this.target === this.self.id;
  }
  /** how whoever is picked is written in an order: nothing for oneself (an order with nobody named is for whoever gave it) */
  get ref() {
    return this.mine ? '' : ` #${this.target}`;
  }

  // ---------------------------------------------------------------- drawing

  /** @param all the body too, whatever it was last drawn as */
  draw(all = false) {
    if (this.sure && this.sure.until <= Date.now()) this.sure = null;
    this.drawBar();
    if (!this.typing(this.side)) this.drawSide();
    this.drawHead();
    // (the body is drawn again only when what it shows has changed, and never under somebody typing in it or
    // pressing on it: a grid of a hundred pictures is not made again every two seconds for nothing)
    const key = this.bodyKey();
    if (all || (key !== this.drawn && !this.typing(this.body) && !this.held)) {
      // (how far each part that scrolls was scrolled is kept, and given back to the part made in its place: a thing
      // binned in somebody's pockets put the list back at its top. "when i deleted an item from inventory tab on
      // admin panel it scrolls my view back to the top", 2026-10-13.)
      const SCROLLS = '.adm-pockets, .adm-table, .adm-grid:not(.held)';
      const keep = this.body.scrollTop, inner = [...this.body.querySelectorAll(SCROLLS)].map((e) => e.scrollTop);
      this.swap(this.body, this.bodyOf());
      this.body.scrollTop = keep;
      this.body.querySelectorAll(SCROLLS).forEach((e, k) => (e.scrollTop = inner[k] ?? 0));
      this.drawn = key;
    }
    this.drawLog();
  }

  /** everything the body shows, in a word: when this is the same, the body is */
  bodyKey() {
    const p = this.pick(), s = this.self;
    const base = `${this.view}|${this.sub}|${this.target}|${s.role}|${this.sure?.key ?? ''}`;
    if (this.view === 'entities') return `${base}|${this.spawnAt}|${this.spawnBeast}|${JSON.stringify(this.spawnN)}|${JSON.stringify(this.looked ? [this.looked.what, Math.round(this.looked.x), Math.round(this.looked.z), Math.round(this.looked.dist)] : null)}|${JSON.stringify(this.lists.stats ?? {})}`;
    // (the clock on it runs by itself: worldClock)
    if (this.view === 'world') return `${base}|${s.stopped}|${s.weather}|${s.weatherHeld}`;
    if (this.view === 'server') return `${base}|${JSON.stringify(this.lists.stats ?? {})}|${this.lists.checks}|${this.lists.players.length}|${!!this.self.top}`;
    if (this.view === 'bans') return `${base}|${JSON.stringify(this.lists.bans)}|${JSON.stringify(this.lists.turned ?? [])}`;
    if (this.view === 'roles') return `${base}|${JSON.stringify(this.lists.roles)}`;
    if (this.view === 'store') return `${base}|${this.store.n}`;
    if (this.view === 'people') return `${base}|${this.findAll}|${this.searched}|${JSON.stringify(this.found)}`;
    if (this.view === 'reports') return `${base}|${JSON.stringify([this.lists.reports ?? [], this.lists.feedback ?? []])}|${this.notePics.size}`;
    if (this.sub === 'items') return `${base}|${this.kind}|${this.count}|${this.fed}|${this.giveTo}|${Object.keys(this.pictures).length}`;
    if (this.sub === 'kits') return base;
    if (this.sub === 'pockets') return `${base}|${this.pockets?.id}|${JSON.stringify(this.pockets?.inv ?? null).length}|${Object.keys(this.pictures).length}`;
    return `${base}|${p ? [p.role, p.muted, p.god, p.hidden, p.clip, p.voidInv, p.voidTag, p.weightless, p.endless, p.bottomless, p.alive].join() : ''}|${this.mine ? [s.god, s.hidden, s.clip, s.voidInv, s.voidTag, s.weightless, s.endless, s.bottomless, s.night, s.names, s.loot, s.freecam, s.tint].join() : ''}`;
  }

  bodyOf(): HTMLElement[] {
    if (this.view === 'world' && this.admin) return this.world();
    if (this.view === 'entities' && this.admin) return this.entities();
    if (this.view === 'server') return this.server();
    if (this.view === 'bans') return this.bans();
    if (this.view === 'roles') return this.roles();
    if (this.view === 'store') return this.store.body();
    if (this.view === 'people' && this.admin) return this.people();
    if (this.view === 'reports' && this.admin) return this.reportsList();
    const p = this.pick();
    if (!p) return [el('div', 'adm-empty', this.lists.players.length > 1 ? 'Pick somebody on the left.' : 'Nobody else is on.')];
    const tabs = el('div', 'adm-subs');
    const tab = (id: Sub, label: string, ic: string) => this.button(label, () => {
      this.sub = id;
      this.draw(true);
    }, `sub${this.sub === id ? ' on' : ''}`, ic);
    tabs.append(tab('actions', this.mine ? 'Powers and travel' : 'Actions', this.mine ? 'bolt' : 'user'));
    if (this.admin) tabs.append(tab('pockets', 'Inventory', 'pack'), tab('items', 'Give items', 'box'), tab('kits', 'Kits', 'pack'));
    const part = this.sub === 'items' && this.admin ? this.items(p) : this.sub === 'kits' && this.admin ? this.kits(p) : this.sub === 'pockets' && this.admin ? this.carried(p) : this.mine ? this.me() : this.actions(p);
    return [tabs, ...part];
  }

  drawBar() {
    const st = this.lists.stats;
    const key = `${this.admin}|${this.lists.players.length}|${st?.asleep ?? ''}|${st?.up ?? ''}|${st?.today ?? ''}|${this.lists.checks}`;
    if (key === this.drawnBar) return;
    this.drawnBar = key;
    const title = el('div', 'adm-title');
    title.append(icon('shield'), el('span', '', this.admin ? 'ADMIN PANEL' : 'MOD PANEL'));
    const chips = el('div', 'adm-chips');
    const chip = (ic: string, text: string, tip: string) => {
      const c = el('span', 'adm-chip');
      c.title = tip;
      c.append(icon(ic), el('span', '', text));
      return c;
    };
    chips.append(chip('user', `${this.lists.players.length} online`, 'Players on the server now'));
    if (st?.today) chips.append(chip('eye', `${st.today} today`, 'Different players in the world in the last 24 hours (it was on the main menu)'));
    if (st?.asleep) chips.append(chip('moon', `${st.asleep} left a body`, 'Closed the game without logging out: their body is still there'));
    if (st) chips.append(chip('clock', `up ${st.up < 120 ? `${st.up} min` : `${Math.round(st.up / 60)} h`}`, 'How long the server has been running'));
    chips.append(chip('flag', `checks: ${this.lists.checks || '?'}`, 'What the server does about cheating: watch (write it down) or enforce (refuse it)'));
    const reset = this.button('Reset layout', () => this.resetLayout(), 'ghostly', 'window');
    reset.title = 'Put this window back where it opens, at the size it opens. (Drag the bar to move it, any edge or corner to resize it.)';
    const x = this.button('Close', () => this.act.close(), 'ghostly', 'x');
    x.append(el('kbd', '', shown('Backquote')));
    this.swap(this.bar, [title, chips, reset, x]);
  }

  drawSide() {
    const f = this.find.toLowerCase().trim(), s = this.self;
    // (made again only when something it shows has changed: who is on and how they are, who is picked, a head drawn)
    const key = JSON.stringify([this.view, this.target, s.role, s.id, s.god, s.hidden, s.clip, s.x, s.z, this.headsN, this.sure?.key ?? '', this.lists.bans.length, this.lists.gone.slice(0, 10),
      this.lists.players.map((p) => [p.id, p.name, p.role, p.x, p.z, p.alive, p.hp, p.flags, p.asleep, p.away, p.god, p.hidden, p.clip, p.muted, p.seat])]);
    if (key === this.drawnSide) return;
    this.drawnSide = key;
    const top = el('div', 'adm-find');
    top.append(icon('search'), this.input(this.find, 'Find a player', (v) => {
      this.find = v;
      this.filterSide();
    }));
    const list = el('div', 'adm-who');
    const row = (p: Player, you = false) => {
      const r = el('button', `adm-p${this.view === 'who' && p.id === this.target ? ' on' : ''}${p.flags > 20 ? ' hot' : ''}`);
      r.type = 'button';
      r.dataset.k = `p${p.id}`;
      r.dataset.find = `${p.name} #${p.id}`.toLowerCase();
      const text = el('span', 'adm-p-text');
      const name = el('span', 'adm-p-name', you ? 'You' : p.name);
      if (p.role && !you) name.append(el('em', p.role, p.role === 'admin' ? 'A' : 'M'));
      const under = el('span', 'adm-p-sub');
      const state = !p.alive ? 'dead' : p.asleep ? 'gone, body left' : p.away ? 'tabbed out' : `${p.hp ?? '?'} hp`;
      const far = Math.round(Math.hypot(p.x - this.self.x, p.z - this.self.z));
      under.append(el('span', '', you ? p.name === 'You' ? `#${p.id}` : `${p.name} · #${p.id}` : `#${p.id} · ${state} · ${far} m`));
      text.append(name, under);
      if (!you) text.append(this.bar01(p.alive ? p.hp ?? 100 : 0, 'thin'));
      r.append(this.face(p), text);
      const marks = el('span', 'adm-marks');
      const mark = (on: boolean | undefined, ic: string, tip: string) => {
        if (!on) return;
        const m = icon(ic, 'lit');
        const t = document.createElementNS('http://www.w3.org/2000/svg', 'title');
        t.textContent = tip;
        m.append(t);
        marks.append(m);
      };
      mark(you ? this.self.god : p.god, 'shield', 'God mode');
      mark(you ? this.self.hidden : p.hidden, 'ghost', 'Vanished');
      mark(you ? this.self.clip : p.clip, 'fly', 'Noclip');
      mark(p.muted, 'mute', 'Muted');
      mark(!!p.seat, 'car', 'In a car');
      if (p.flags) {
        const fl = el('span', 'adm-flags', String(p.flags));
        fl.title = 'How often the cheat checks have fired on them';
        marks.append(fl);
      }
      r.append(marks);
      r.onclick = () => {
        this.target = p.id;
        this.view = 'who';
        if (!this.admin) this.sub = 'actions';
        this.act.picked(p.id);
        this.draw(true);
      };
      return r;
    };
    const me = this.lists.players.find((p) => p.id === this.self.id) ?? (this.self.id ? ({ id: this.self.id, name: 'You', role: this.self.role, x: 0, z: 0, alive: true, flags: 0, mins: 0, hp: 100, kills: 0, tags: 0 } as Player) : null);
    if (this.admin && me) {
      list.append(el('div', 'adm-group', 'Yourself'), row(me, true));
    }
    const others = this.lists.players.filter((p) => p.id !== this.self.id);
    list.append(el('div', 'adm-group', `Players  ${others.length}`));
    for (const p of others) list.append(row(p));
    if (!others.length) list.append(el('div', 'adm-none', this.lists.players.length ? 'Nobody else is on.' : 'The list is on its way.'));
    if (this.lists.gone.length) {
      list.append(el('div', 'adm-group', 'Left lately'));
      for (const g of this.lists.gone.slice(0, 10)) {
        const r = el('div', 'adm-p gone');
        r.dataset.find = `${g.name} #${g.id}`.toLowerCase();
        const text = el('span', 'adm-p-text');
        text.append(el('span', 'adm-p-name', g.name), el('span', 'adm-p-sub', `#${g.id} · ${g.mins} min ago`));
        r.append(el('span', 'adm-face dead', (g.name.trim().charAt(0) || '?').toUpperCase()), text);
        if (this.admin) {
          const b = this.grave(`gban${g.id}`, 'Ban', () => this.send(`/ban #${g.id}${this.why.trim() ? ` ${this.why.trim()}` : ''}`), 'ban');
          b.classList.add('small');
          r.append(b);
        }
        list.append(r);
      }
    }
    const nav = el('div', 'adm-nav');
    const go = (v: View, label: string, ic: string, tip: string, n = '') => {
      const b = this.button(label, () => {
        this.view = v;
        // (what the view is on is asked again as the page that uses it is opened)
        if (v === 'entities') this.looked = this.act.look();
        if (v === 'store') this.store.open();
        this.draw(true);
      }, `nav${this.view === v ? ' on' : ''}`, ic);
      b.title = tip;
      if (n) b.append(el('em', '', n));
      return b;
    };
    if (this.admin) nav.append(go('world', 'Time and weather', 'sun', 'The hour and the weather, for everybody, and the quick orders'), go('entities', 'Entities', 'car', 'Cars, the infected and animals: put them in the world, and take them out of it'));
    nav.append(go('server', 'Server', 'megaphone', 'A word to everybody, what the server is doing, and the keys'));
    // (everybody who has played, on or not, and the reports from the death screen: the owner, 2026-10-27, "why is there
    // no admin ui for thiis in the panel?")
    if (this.admin) nav.append(go('people', 'All players', 'search', 'Anybody who has played in the last 90 days, on or not: find them and ban them'), go('reports', 'Reports', 'flag', 'Reports from the death screen, each with how that death went', this.lists.reports?.length ? String(this.lists.reports.length) : ''));
    if (this.admin) nav.append(go('bans', 'Bans', 'ban', 'Who is banned or kept off, and lifting it', this.lists.bans.length ? String(this.lists.bans.length) : ''), go('roles', 'Roles', 'star', 'Who is an admin or a mod'), go('store', 'Store', 'coin', 'What was bought at the store: give, revoke, refund, move', this.store.view?.looks ? String(this.store.view.looks) : ''));
    const keep = this.side.querySelector('.adm-who')?.scrollTop ?? 0;
    this.swap(this.side, [top, list, nav]);
    list.scrollTop = keep;
    if (f) this.filterSide();
  }

  /** the list of players alone, as its filter is typed (the box keeps the keyboard) */
  filterSide() {
    const f = this.find.toLowerCase().trim();
    for (const r of this.side.querySelectorAll<HTMLElement>('.adm-p')) r.style.display = !f || (r.dataset.find ?? '').includes(f) ? '' : 'none';
  }

  /** across the top of the right side: who all of it is about */
  drawHead() {
    const p = this.view === 'who' ? this.pick() : null;
    const key = JSON.stringify([this.view, this.target, this.self.role, this.self.id, this.self.x, this.self.z, this.headsN, p]);
    if (key === this.drawnHead) return;
    this.drawnHead = key;
    if (this.view !== 'who') {
      const t = el('div', 'adm-head-t');
      const [ic, title, sub] = this.view === 'world' ? ['sun', 'Time and weather', 'What is set here is so for everybody at once, until it is put back or the server restarts.'] : this.view === 'entities' ? ['car', 'Entities', 'Cars, the infected and animals: put them in the world, and take them out of it. Everybody sees what is done here.']
        : this.view === 'server' ? ['megaphone', 'The server', 'A word to everybody, what the server is doing, and the keys.'] : this.view === 'store' ? ['coin', 'Store', 'What was bought, checked on chain as it was paid. A payment that came short or late needs a look: pass it, or refund it from the store’s wallet yourself and mark it so.'] : this.view === 'bans' ? ['ban', 'Bans', 'A ban is of the game that was played and of the connection it was played from. It outlasts the server’s restarts.'] : this.view === 'people' ? ['search', 'All players', 'Anybody who has played since the list began, or ever cashed a tag, on or not: found by a name or dev:, and banned by their game.'] : this.view === 'reports' ? ['flag', 'Reports', 'Reports from the death screen, newest first, each with how that death went as the server knew it.'] : ['star', 'Roles', 'A mod can warn, mute, kick and time out. An admin can do everything here.'];
      const text = el('div', 'adm-head-text');
      text.append(el('b', '', title), el('small', '', sub));
      t.append(icon(ic, 'huge'), text);
      this.swap(this.head, [t]);
      return;
    }
    if (!p) return void this.swap(this.head, [el('div', 'adm-head-t')]);
    const t = el('div', 'adm-head-t');
    const text = el('div', 'adm-head-text');
    const name = el('b', '', this.mine ? (p.name === 'You' ? 'You' : `${p.name}  (you)`) : p.name);
    if (p.role) name.append(el('em', p.role, p.role === 'admin' ? 'ADMIN' : 'MOD'));
    const facts = el('small');
    const fact = (ic: string, s: string) => {
      const f = el('span', 'adm-fact');
      f.append(icon(ic), el('span', '', s));
      facts.append(f);
    };
    fact('user', `#${p.id}`);
    fact('pin', `${p.x}, ${p.z}`);
    if (!this.mine) fact('goto', `${Math.round(Math.hypot(p.x - this.self.x, p.z - this.self.z))} m from you`);
    if (p.mins) fact('clock', `on ${p.mins} min`);
    if (p.kills) fact('skull', `${p.kills} kill${p.kills === 1 ? '' : 's'}`);
    if (p.tags) fact('star', `${p.tags} tag${p.tags === 1 ? '' : 's'} cashed`);
    if (p.flags) fact('flag', `${p.flags} flag${p.flags === 1 ? '' : 's'}`);
    // (the device their game runs on: /same dev:... lists everybody on it, /ban dev:... bans it)
    if (p.dev) fact('shield', `dev:${p.dev}`);
    const state = [p.alive ? '' : 'dead', p.asleep ? 'gone: body left behind' : p.away ? 'not answering (tabbed out)' : '', p.seat ? 'in a car' : '', p.muted ? 'muted' : ''].filter(Boolean).join(' · ');
    if (state) fact('warn', state);
    text.append(name, facts);
    const hp = el('div', 'adm-head-hp');
    hp.append(icon('heart'), this.bar01(p.alive ? p.hp ?? 100 : 0, 'wide'), el('span', '', p.alive ? `${p.hp ?? '?'}` : 'dead'));
    t.append(this.face(p, true), text, hp);
    const quick = el('div', 'adm-quick');
    if (this.admin && !this.mine) {
      quick.append(
        this.button('Go to', () => this.send(`/goto #${p.id}`), 'tall', 'goto'),
        this.button('Bring', () => this.send(`/bring #${p.id}`), 'tall', 'bring'),
        this.button('Watch', () => {
          this.act.watch(p.id);
          this.act.close();
        }, 'tall', 'eye'),
      );
    } else if (this.admin) {
      quick.append(this.button('Map', () => this.act.map(), 'tall', 'map'), this.button('Heal', () => this.send('/heal'), 'tall good', 'heart'));
    }
    this.swap(this.head, [t, quick]);
  }

  drawLog() {
    // (The last few things said, the newest lowest and the older the fainter. There is no list to scroll: 2026-10-13,
    // "when the notifications feed at the bottom fills up a scroll wheel appears im not a fan of that".)
    const big = this.view === 'server';
    const lines = this.said.slice(big ? -8 : -3);
    const key = `${big}|${this.saidN}`;
    if (key === this.drawnLog) return;
    this.drawnLog = key;
    this.log.classList.toggle('big', big);
    const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
    this.log.replaceChildren(icon('megaphone'), ...(lines.length ? lines.map((l, k) => {
      const row = el('div', k === lines.length - 1 ? 'last' : '');
      row.append(el('time', '', clock(l.at)), el('span', '', l.text));
      row.title = l.text;
      row.style.opacity = String(Math.max(0.4, 1 - (lines.length - 1 - k) * 0.1));
      return row;
    }) : [el('div', 'dim', 'What an order did is said here, and in the chat.')]));
    if (this.stashLines.length) this.log.append(this.copyStashes());
  }

  /**
   * The whole of the last answer to /stashes onto the clipboard in one press (2026-10-23: the owner pastes it to be
   * checked against before the map changes). Where the clipboard cannot be written, the text is laid out selected.
   */
  copyStashes() {
    const text = this.stashLines.join('\n'), b = el('button', 'adm-copy', `Copy the stash list (${this.stashLines.length} lines)`);
    b.onclick = () => {
      const pick = () => {
        const box = el('textarea', 'adm-copied');
        box.value = text;
        box.readOnly = true;
        b.replaceWith(box);
        box.select();
      };
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(() => void (b.textContent = 'Copied: paste it where it was asked for'), pick);
      else pick();
    };
    return b;
  }
}

// The methods that live in admin/ (see each file there): TypeScript is told of them here, and they are put back on
// the class as it had them, not enumerable. (Cut out on 2026-12-27 so that admin-ui.ts can be read in pieces.)
type Methods<T> = { [K in keyof T]: T[K] extends (this: AdminUI, ...a: infer A) => infer R ? (...a: A) => R : never };
export interface AdminUI {
  home: Methods<typeof windowMethods>['home'];
  least: Methods<typeof windowMethods>['least'];
  fit: Methods<typeof windowMethods>['fit'];
  grab: Methods<typeof windowMethods>['grab'];
  keepBox: Methods<typeof windowMethods>['keepBox'];
  resetLayout: Methods<typeof windowMethods>['resetLayout'];
  swap: Methods<typeof partsMethods>['swap'];
  button: Methods<typeof partsMethods>['button'];
  off: Methods<typeof partsMethods>['off'];
  grave: Methods<typeof partsMethods>['grave'];
  flip: Methods<typeof partsMethods>['flip'];
  espList: Methods<typeof partsMethods>['espList'];
  animalReach: Methods<typeof partsMethods>['animalReach'];
  input: Methods<typeof partsMethods>['input'];
  card: Methods<typeof partsMethods>['card'];
  line: Methods<typeof partsMethods>['line'];
  face: Methods<typeof partsMethods>['face'];
  bar01: Methods<typeof partsMethods>['bar01'];
  actions: Methods<typeof playerMethods>['actions'];
  carry: Methods<typeof playerMethods>['carry'];
  me: Methods<typeof playerMethods>['me'];
  forWhom: Methods<typeof playerMethods>['forWhom'];
  items: Methods<typeof playerMethods>['items'];
  filterItems: Methods<typeof playerMethods>['filterItems'];
  kits: Methods<typeof playerMethods>['kits'];
  carried: Methods<typeof playerMethods>['carried'];
  entities: Methods<typeof pagesMethods>['entities'];
  world: Methods<typeof worldMethods>['world'];
  server: Methods<typeof pagesMethods>['server'];
  people: Methods<typeof pagesMethods>['people'];
  reportsList: Methods<typeof pagesMethods>['reportsList'];
  noteParts: Methods<typeof pagesMethods>['noteParts'];
  bans: Methods<typeof pagesMethods>['bans'];
  roles: Methods<typeof pagesMethods>['roles'];
}
for (const part of [windowMethods, partsMethods, playerMethods, pagesMethods, worldMethods]) {
  for (const [name, d] of Object.entries(Object.getOwnPropertyDescriptors(part))) Object.defineProperty(AdminUI.prototype, name, { ...d, enumerable: false });
}
