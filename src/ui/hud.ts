// A lean HUD: small vitals, a compass strip, a corner map (src/ui/minimap.ts), prompts
// only when relevant. Plain DOM; updated once per frame with cheap diffs.

import { assets } from '../core/assets';
import { breathe } from '../core/breathe';
import { pen } from '../core/pen';
import { ARCADE } from '../core/arcade';
import '../net/orders';
import type { Offer, Role } from '../net/orders';
import { reloadPage } from '../core/leave';

import '../sim/blood';
import './status';
import { StatusView, symbol } from './status-view';
import { KeysView } from './keys-view';

import { BACK_SHORT, BACK_WHY, mountUpdates } from './updates';
import '../net/protocol';
import type { ChatChannel } from '../net/protocol';
import '../sim/langs';
import { onLang, tr } from '../i18n';
import { PadBinds } from './pad-binds';
import { bind, bindable, controls, setControls, shown, type Controls } from '../core/keys';
import { GROUPS, audio, type Group, type Mix } from '../core/audio';
import { TOUCH } from '../core/device';
import { EMOTE, WHEEL_RING } from '../sim/emotes';
import { RINGS, onWheelSlots, wheelEntries, wheelSlots } from './wheel-slots';
import { Radial } from './radial';
import '../sim/tiers';
import type { Tier } from '../sim/tiers';
import { ITEMS, TAG_FRESH, TAG_HOLD_MIN, ZONA_VOID } from '../sim/items';
import { kindIcon } from './kind-icons';
import { howtoMore } from './howto-more';
import { INFECTED } from '../sim/infected';
import { GAS } from '../sim/gas';
import { dogTag } from './dogtag';
import './adsense';
import { EmotesMenu } from './emotes-menu';
import './elite-crown';
import { reportPlay } from '../core/conversion';
import { EMBED } from '../core/embed';
import { DISCORD, discordBtn } from './discord';
import { WhoPicker } from './who';
import '../sim/survivor';
import { DEFAULT_GRAPHICS, loadMix, saveGraphics, saveMix, type Graphics } from '../core/settings';
import { frontMethods } from './hud/front';
import { settingsMethods } from './hud/settings';
import { chatMethods } from './hud/chat';
import { eachFrameMethods } from './hud/each-frame';

export type Stance = 'stand' | 'crouch' | 'prone';
/** the corner's three figures: which, its word, and how it is drawn (a round head and lines for the body, in 24 by 24) */
const STANCES: [Stance, string, string][] = [
  ['stand', 'Standing', '<circle cx="12" cy="3.6" r="2.3"/><path d="M12 7.5v7M12 9.5l-3.4 3.6M12 9.5l3.4 3.6M12 14.5l-2.6 6.8M12 14.5l2.6 6.8"/>'],
  ['crouch', 'Crouched', '<circle cx="14.2" cy="6.6" r="2.3"/><path d="M13.2 9.6L10 15.2M10 15.2l5 1.4-.8 4.6M10 15.2L8.3 21.2M12.3 11.2l3.4 2.6"/>'],
  ['prone', 'Prone', '<circle cx="3.9" cy="14.4" r="2.2"/><path d="M6.6 15.9l8.6 1.1M15.2 17l6.4-.9M15.2 17l5.9 2.3M8.6 16.2l1.7 3.5"/>'],
];

/**
 * The settings, a page at a time, as a game has them (2026-10-13: "tab the settings menu like a video game would be
 * tabbed"): what each page is called. The first is the one shown when the settings are opened, and that is the
 * controls: the mouse's sensitivity is at the head of them, where it was at the head of the settings before they had
 * pages, and is the first thing anybody opening them sees. (Game has one thing on it yet, and is last.)
 */
export const SET_TABS = [['controls', 'Controls'], ['audio', 'Audio'], ['video', 'Video'], ['game', 'Game'], ['account', 'Account']] as const;
export type SetTab = (typeof SET_TABS)[number][0];
/** the four groups of sound under the one volume (src/core/audio.ts, GROUPS): what each is called, and what it turns */
export const MIX_ROWS: Record<Group, [name: string, turns: string]> = {
  fx: ['Effects', 'Guns, blasts, footsteps, doors'],
  voice: ['Voice', 'Other players talking, and the calls said aloud'],
  ambience: ['Ambience', 'Wind, birds, fires, the bunker'],
  ui: ['Interface', 'Your pockets, and the tick of a shot landing'],
  vehicles: ['Vehicles', 'Jeeps and helicopters'],
};

// (and the party's, to its members wherever they are: the owner, 2026-10-27, "as well as a team/party chat")
const CHANNELS: ChatChannel[] = ['global', 'near', 'party'];
export const CHANNEL_LABEL: Record<ChatChannel | 'system' | 'pm', string> = { global: 'Global', near: 'Proximity', staff: 'Staff', party: 'Party', system: '', pm: 'To you' };

/** A mark on the menu's map: where it is in the world, what it is called, and what is said of it when it is pointed at. */
export interface MenuSpot {
  x: number;
  z: number;
  name: string;
  tip: string;
  kind: 'town' | 'police' | 'clinic' | 'shop' | 'trader' | 'army' | 'site' | 'gas' | 'spawn' | 'well';
  /** its name is always shown, not only when pointed at */
  label?: boolean;
  /** which step of the map it is (src/sim/tiers.ts), and what is to be had there */
  tier?: Tier;
  finds?: string;
}

/**
 * One thing the hands can do with what is in them, and what does it: the left button, the right, or the wheel.
 * Drawn in the corner as a small mouse with that part of it lit and the word beside it, as DayZ draws it (asked for
 * 2026-10-11: "there should be a icon on the bottom right or left of the screen showing what to press").
 */
export interface HandAct {
  on: 'l' | 'r' | 'w';
  /** done for as long as it is held */
  hold?: boolean;
  text: string;
  /** a figure or two under the word */
  sub?: string;
}

/** a mouse, small, with one part of it lit */
export const mouseSvg = (on: HandAct['on']) => `<svg viewBox="26 4 68 108" aria-hidden="true"><rect class="m-body" x="30" y="8" width="60" height="100" rx="30"/><path class="m-part${on === 'l' ? ' on' : ''}" d="M57 11C43 12.5 33 23 33 38v6h24z"/><path class="m-part${on === 'r' ? ' on' : ''}" d="M63 11c14 1.5 24 12 24 27v6H63z"/><path class="m-line" d="M60 8v38M30 46h60"/><rect class="m-wheel${on === 'w' ? ' on' : ''}" x="54" y="18" width="12" height="22" rx="6"/></svg>`;

export interface HotbarEntry {
  key: string;
  id: string | null;
  /** a plated gun's finish: its own picture (`<id>|<finish>` in the icons) */
  look?: string;
  label: string;
  active: boolean;
  dim: boolean;
}

export const half = (px: number) => Math.round(px * 2) / 2;

/** The HUD's own size, in its own pixels (the window over its zoom): kept here, as to ask the page for it is to have it laid out. */
export const page = { w: 1, h: 1 };

/** The page scaled to the window, so it reads the same on a laptop, a 1440p monitor and a phone (also the sandbox's). */
export function fitScreen(touch: boolean) {
  const w = window.innerWidth, h = window.innerHeight;
  const css = document.documentElement.style;
  const z = Math.round(Math.max(0.7, Math.min(1.7, h / 860, w / 1400)) * 100) / 100;
  css.setProperty('--ui-zoom', String(z));
  page.w = w / z;
  page.h = h / z;
  // dialogs grow with a big screen but never shrink below their designed size...
  css.setProperty('--dialog-zoom', String(touch ? Math.max(0.55, Math.min(1, h / 640, w / 760)) : Math.max(1, z)));
  // ...except on a phone, where they and the inventory have to fit a small screen whole
  css.setProperty('--inv-zoom', String(touch ? Math.max(0.5, Math.min(1.7, h / 700, w / 1340)) : z));
}

/** The hot bar's squares as the HUD draws them (also the sandbox's: src/dev/sandbox-inventory.ts). */
export function hotbarCells(list: HotbarEntry[], icons: Record<string, string>): string {
  return list
    .map((h, i) => {
      const url = h.id ? (h.look && icons[`${h.id}|${h.look}`]) || icons[h.id] : '';
      const icon = url ? `<i style="background-image:url(${url})"></i>` : '';
      return `${i === 3 ? '<span class="hb-gap"></span>' : ''}<div class="hb${h.active ? ' on' : ''}${h.dim ? ' dim' : ''}${h.id ? '' : ' empty'}"><b>${/^\d$/.test(h.key) ? shown(`Digit${h.key}`) : h.key}</b>${icon}${h.id && ITEMS[h.id] ? kindIcon(h.id) : ''}<em>${h.label}</em></div>`;
    })
    .join('');
}

/** where the game is talked about, and its token's address on Solana: both shown on the main menu */
export const X_HANDLE = 'zonaSOL_';
export { DISCORD } from './discord';
/**
 * The Discord and X, at every death and every match's end in every game (the owner, 2026-10-23: "whenever a player
 * dies, on any game mode, we should show them the discord link and X link, to get them to join the discord. Same with
 * game settlement on battle royale"). Each opens in a tab of its own: the game goes on behind.
 */
export const socialRow = () =>
  `<div class="soc-row"><a class="soc-discord" href="${DISCORD}" target="_blank" rel="noopener noreferrer">Join the Discord</a><a class="soc-x" href="https://x.com/${X_HANDLE}" target="_blank" rel="noopener noreferrer">Follow @${X_HANDLE}</a></div>`;
export const CONTRACT = 'GvfAzdPF466PJsPJMzXQeX3TSqmJm9YxAG8xBJ6ypump';

/** an entry of the game's own changelog, as the menu's Updates panel lists it */
export interface LogEntry {
  id: string;
  title: string;
  /** its day, as the page says it */
  when: string;
  /** the sentence or two under its title */
  lead: string;
}
/** how many of them the panel lists */
export const LOG_SHOWN = 4;
/** kept in the browser: whether the Updates panel was left open, and the newest of each kind that was in it when it last was */
export const NEWS_OPEN = 'zona.updates.open', NEWS_SEEN = 'zona.updates.seen';

/**
 * The entries of the changelog, newest first, read off the page the site serves (public/changelog/index.html: each
 * is an <article class="entry"> with an id, a day and a title). It is the page itself that is asked for, so what the
 * menu lists is whatever was last published with the front end, and nothing is kept in step by hand. None, if the
 * page cannot be had.
 */
export async function changelog(): Promise<LogEntry[]> {
  try {
    const r = await fetch('/changelog/index.html', { cache: 'no-cache' });
    if (!r.ok) return [];
    const page = new DOMParser().parseFromString(await r.text(), 'text/html');
    const out: LogEntry[] = [];
    for (const a of page.querySelectorAll('article.entry[id]')) {
      const title = a.querySelector('h2')?.textContent?.trim();
      // (its id goes into a link: letters, figures and hyphens, or the entry is left out)
      if (!title || !/^[\w-]+$/.test(a.id)) continue;
      out.push({ id: a.id, title, when: a.querySelector('time')?.textContent?.trim() ?? '', lead: a.querySelector('.lead')?.textContent?.trim() ?? '' });
    }
    return out;
  } catch {
    return [];
  }
}

/** everything there is to be given (never a tag: one is only ever taken from somebody) */
export const THINGS = Object.values(ITEMS).filter((d) => d.id !== 'dogtag').map((d) => ({ id: d.id, name: d.name }));

/**
 * Blood on the glass: three splashes, each a pool with what flew off it and the run below, drawn as a picture the
 * browser makes once (a rough edge from noise, and the pool and its drops run together where they touch).
 */
const splash = (seed: number, pool: string, flecks: string, run: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 150'><defs><filter id='f' x='-30%' y='-30%' width='160%' height='160%'><feTurbulence type='fractalNoise' baseFrequency='0.05' numOctaves='2' seed='${seed}' result='n'/><feDisplacementMap in='SourceGraphic' in2='n' scale='18'/><feGaussianBlur stdDeviation='1.7' result='b'/><feColorMatrix in='b' values='1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 15 -5.5'/></filter><radialGradient id='g' cx='42%' cy='26%' r='80%'><stop offset='0' stop-color='#8e0e09'/><stop offset='.5' stop-color='#5e0402'/><stop offset='1' stop-color='#330100'/></radialGradient></defs><g filter='url(#f)' fill='url(#g)' opacity='.88'>${pool}${flecks}${run}</g></svg>`,
  )}")`;
/**
 * Each splash drawn once into a plain picture, as soon as the menu is up (2026-10-17, the stutter players felt in a
 * fight, "when i get into a fight i lag a lot"): its noise, warp and blur are among the dearest things a browser draws,
 * and drawn as an SVG it was drawn again on the first drop of a fight (a frame of 100 ms) and as each drop grew. The
 * SVG is what is shown until its picture is ready.
 */
const bakeSplashes = async (): Promise<string[]> => {
  const out: string[] = [];
  // (one after another, and written down off the page's thread: the three in one frame were 0.15 s of the menu)
  for (const svg of SPLASHES) {
    await breathe(true);
    out.push(
      await new Promise<string>((done) => {
        const img = new Image();
        img.onload = () => {
          const c = document.createElement('canvas');
          // (as sharp as the biggest drop, 110 by 165, on a screen of two pixels to a point)
          c.width = 240;
          c.height = 360;
          pen(c).drawImage(img, 0, 0, c.width, c.height);
          c.toBlob((made) => done(made ? `url("${URL.createObjectURL(made)}")` : svg), 'image/png');
        };
        img.onerror = () => done(svg);
        img.src = svg.slice(5, -2);
      }),
    );
  }
  return out;
};
const SPLASHES = [
  splash(3, "<ellipse cx='50' cy='42' rx='27' ry='23'/>", "<circle cx='18' cy='24' r='5'/><circle cx='86' cy='52' r='4.5'/><circle cx='72' cy='12' r='3.5'/><circle cx='12' cy='58' r='3'/><circle cx='88' cy='22' r='2.5'/>", "<path d='M45 56 Q47 104 49 136 Q50 142 52 136 Q54 104 56 56 Z'/>"),
  splash(11, "<ellipse cx='48' cy='38' rx='22' ry='27'/>", "<circle cx='80' cy='30' r='6'/><circle cx='16' cy='40' r='4'/><circle cx='30' cy='8' r='3'/><circle cx='84' cy='64' r='3'/>", "<path d='M40 58 Q41 88 42 110 Q43 115 45 110 Q46 88 47 58 Z'/><path d='M54 56 Q56 76 57 92 Q58 96 60 92 Q60 76 61 56 Z'/>"),
  splash(27, "<ellipse cx='52' cy='40' rx='32' ry='18'/>", "<circle cx='14' cy='30' r='4.5'/><circle cx='90' cy='44' r='3.5'/><circle cx='62' cy='10' r='4'/><circle cx='26' cy='62' r='3'/><circle cx='78' cy='66' r='2.5'/>", "<path d='M58 52 Q60 92 61 122 Q62 128 64 122 Q64 92 66 52 Z'/>"),
];

/** a name over a head (a player, a dead one, a vanished one, the admin's own body), or a thing lying about by its sort (in a body, a crate or a stash: 'box') */
export type EspKind = '' | 'dead' | 'ghost' | 'me' | 'box' | 'gun' | 'ammo' | 'med' | 'gear' | 'food' | 'item' | 'beast' | 'zed';

export class HUD {
  root: HTMLDivElement;
  /** Emotes: the wheel's slots set, each watched first; opened in the game from the wheel (src/ui/emotes-menu.ts) */
  readonly emotes = new EmotesMenu();
  /** which survivor you are, on the menu (src/ui/who.ts) */
  readonly who = new WhoPicker();
  /** the voice your calls are said in (src/sim/survivor.ts VOICES), and a new one picked in Settings */
  callVoice = 0;
  onVoice: (n: number) => void = () => {};
  /** the menu's Build & craft button (src/ui/guide.ts) */
  onGuide: () => void = () => {};
  el: Record<string, HTMLElement> = {};
  notes: HTMLDivElement;
  last: Record<string, string> = {};
  /** the survivor's state: the symbols in the corner, and the same in words for the inventory (src/ui/status-view.ts) */
  status: StatusView;
  keys: KeysView;
  /** the stance last drawn in the corner: the corner is written only when it changes */
  stanceNow: Stance | null | undefined;

  /** the splashes as plain pictures, once drawn (see bakeSplashes) */
  splashes: string[] | null = null;

  constructor(public icons: Record<string, string> = {}) {
    assets.later(() => void bakeSplashes().then((s) => (this.splashes = s)));
    this.root = document.createElement('div');
    this.root.id = 'hud';
    this.root.innerHTML = `
      <div class="hud-cross"><i></i><i></i><i></i><i></i></div>
      <div class="hud-hit"><i></i><i></i><i></i><i></i></div>
      <div class="hud-prompt"></div>
      <div class="hud-side"><div class="hud-acts"></div><div class="hud-keys"></div><div class="hud-stance"></div></div>
      <div class="hud-mark"></div>
      <div class="hud-says"></div>
      <div class="hud-progress"><div class="hud-progress-label"></div><svg class="hud-ring" viewBox="0 0 48 48" aria-hidden="true"><circle class="ring-track" cx="24" cy="24" r="20"/><circle class="ring-fill" cx="24" cy="24" r="20" pathLength="100"/></svg></div>
      <div class="hud-compass"><div class="hud-compass-strip"></div><div class="hud-compass-needle"></div></div>
      <div class="hud-bearing"></div>
      <div class="hud-area"></div>
      <div class="hud-notes"></div>
      <div class="hud-weapon"><div class="hud-weapon-name"></div><div class="hud-weapon-ammo"></div></div>
      <div class="hud-vitals"></div>
      <div class="hud-arms"><div></div></div>
      <div class="hud-stamina"><div></div></div>
      <div class="hud-ride"><b>0</b><small>km/h</small><div class="ride-bars"><div class="ride-fuel" title="fuel"><i></i></div><div class="ride-hp" title="what it has left in it"><i></i></div></div><div class="ride-seats"></div></div>
      <div class="hud-hotbar"></div>
      <div class="hud-chat">
        <div class="chat-log"></div>
        <div class="chat-orders"></div>
        <div class="chat-entry"><span class="chat-ch"></span><input class="chat-input" maxlength="160" spellcheck="false" autocomplete="off"></div>
        <div class="chat-hint"><b>Tab</b> switch channel · <b>Enter</b> send · empty <b>Enter</b> closes<span class="chat-hint-orders"> · <b>/</b> orders</span></div>
      </div>
      <div class="hud-scope">
        <svg viewBox="-100 -100 200 200" preserveAspectRatio="xMidYMid meet">
          <defs><radialGradient id="sv" r="1"><stop offset="0.82" stop-color="#000" stop-opacity="0"/><stop offset="0.97" stop-color="#000" stop-opacity="0.85"/></radialGradient></defs>
          <circle r="96" fill="url(#sv)"/>
          <!-- each scope its own mark (the owner, 2026-10-17: "guns should use their own attachments ... the mismatch
               does not work"): the PU scope's; a mil-dot crosshair for the .50s' own scopes; the PSO-1's chevrons for the
               VSSK's; the Elcan's, lit in its middle -->
          <g class="ret ret-pu">
          <g stroke="#0c0b0a" fill="#0c0b0a">
            <rect x="-1.1" y="0" width="2.2" height="96"/>
            <polygon points="-1.6,0 1.6,0 0,-4"/>
            <rect x="-96" y="-0.6" width="78" height="1.2"/>
            <rect x="18" y="-0.6" width="78" height="1.2"/>
            <rect x="-24" y="-1.4" width="6" height="2.8"/>
            <rect x="18" y="-1.4" width="6" height="2.8"/>
          </g>
          <g fill="#0c0b0a" font-family="monospace" font-size="4">
            <text x="3" y="12">2</text><text x="3" y="24">4</text><text x="3" y="38">6</text><text x="3" y="54">8</text>
          </g>
          <g stroke="#0c0b0a" stroke-width="0.8">
            <line x1="-3" y1="12" x2="0" y2="12"/><line x1="-3" y1="24" x2="0" y2="24"/><line x1="-3" y1="38" x2="0" y2="38"/><line x1="-3" y1="54" x2="0" y2="54"/>
          </g>
          </g>
          <g class="ret ret-mildot" fill="#0c0b0a">
            <rect x="-96" y="-1.5" width="56" height="3"/><rect x="40" y="-1.5" width="56" height="3"/><rect x="-1.5" y="40" width="3" height="56"/><rect x="-1.5" y="-96" width="3" height="56"/>
            <rect x="-40" y="-0.25" width="80" height="0.5"/><rect x="-0.25" y="-40" width="0.5" height="80"/>
            <circle cx="-32" cy="0" r="0.9"/><circle cx="0" cy="-32" r="0.9"/><circle cx="-24" cy="0" r="0.9"/><circle cx="0" cy="-24" r="0.9"/><circle cx="-16" cy="0" r="0.9"/><circle cx="0" cy="-16" r="0.9"/><circle cx="-8" cy="0" r="0.9"/><circle cx="0" cy="-8" r="0.9"/><circle cx="8" cy="0" r="0.9"/><circle cx="0" cy="8" r="0.9"/><circle cx="16" cy="0" r="0.9"/><circle cx="0" cy="16" r="0.9"/><circle cx="24" cy="0" r="0.9"/><circle cx="0" cy="24" r="0.9"/><circle cx="32" cy="0" r="0.9"/><circle cx="0" cy="32" r="0.9"/>
          </g>
          <g class="ret ret-pso" fill="#0c0b0a">
            <polygon points="-3.2,5.4 0,0 3.2,5.4 2.2,5.4 0,1.9 -2.2,5.4"/>
            <polygon points="-2.2,13.8 0,10 2.2,13.8 1.5,13.8 0,11.4 -1.5,13.8"/><polygon points="-2.2,20.8 0,17 2.2,20.8 1.5,20.8 0,18.4 -1.5,20.8"/><polygon points="-2.2,27.8 0,24 2.2,27.8 1.5,27.8 0,25.4 -1.5,27.8"/>
            <rect x="-36" y="-0.3" width="30" height="0.6"/><rect x="6" y="-0.3" width="30" height="0.6"/><rect x="-36.3" y="-2.2" width="0.6" height="2.2"/><rect x="-30.3" y="-2.2" width="0.6" height="2.2"/><rect x="-24.3" y="-2.2" width="0.6" height="2.2"/><rect x="-18.3" y="-2.2" width="0.6" height="2.2"/><rect x="-12.3" y="-2.2" width="0.6" height="2.2"/><rect x="11.7" y="-2.2" width="0.6" height="2.2"/><rect x="17.7" y="-2.2" width="0.6" height="2.2"/><rect x="23.7" y="-2.2" width="0.6" height="2.2"/><rect x="29.7" y="-2.2" width="0.6" height="2.2"/><rect x="35.7" y="-2.2" width="0.6" height="2.2"/>
            <path d="M -42 27 Q -27 31 -12 36" fill="none" stroke="#0c0b0a" stroke-width="0.6"/><rect x="-42" y="35.7" width="30" height="0.6"/>
            <g font-family="monospace" font-size="3.6"><text x="-41" y="25">2</text><text x="-34" y="26.6">4</text><text x="-27" y="28.6">6</text><text x="-20" y="31">8</text><text x="-14" y="33.4">10</text></g>
          </g>
          <g class="ret ret-elcan" fill="#0c0b0a">
            <rect x="-96" y="-1.2" width="66" height="2.4"/><rect x="30" y="-1.2" width="66" height="2.4"/><rect x="-1.2" y="30" width="2.4" height="66"/><rect x="-1.2" y="-96" width="2.4" height="66"/>
            <rect x="-30" y="-0.3" width="60" height="0.6"/><rect x="-0.3" y="-30" width="0.6" height="60"/>
            <rect x="-3" y="7.7" width="6" height="0.6"/><rect x="-2.5" y="13.7" width="5" height="0.6"/><rect x="-2" y="19.7" width="4" height="0.6"/><rect x="-1.5" y="25.7" width="3" height="0.6"/>
            <circle r="1.3" fill="#e0301c"/>
          </g>
          <!-- the ACOG's: a lit chevron whose tip is where the sights are set, over a ladder to hold over with, its rungs
               5 mrad apart from the tip on, the first at ten (a mrad is 0.865 here: four times over a view 62 degrees high,
               half of which is 129.9 of these). Numbered for one gun's fall they were read wrong on the next, and the
               AR-15's, 300 to 600 metres, all lay within the chevron -->
          <g class="ret ret-acog" fill="#0c0b0a">
            <rect x="-0.2" y="6.6" width="0.4" height="15.25"/>
            <rect x="-3.6" y="8.4" width="7.2" height="0.5"/><rect x="-2.9" y="12.72" width="5.8" height="0.5"/><rect x="-2.2" y="17.04" width="4.4" height="0.5"/><rect x="-1.5" y="21.35" width="3" height="0.5"/>
            <path d="M -4.1 5.2 L 0 0 L 4.1 5.2 L 2.55 5.2 L 0 1.95 L -2.55 5.2 Z" fill="#ff2a14" stroke="#5a0a04" stroke-width="0.18"/>
          </g>
        </svg>
        <div class="scope-read"><b class="sr-range"></b><span class="sr-zoom"></span></div>
        <div class="scope-breath"><i></i><span></span></div>
      </div>
      <div class="hud-damage"></div>
      <div class="hud-bleedfx"></div>
      <div class="hud-blooddrops"></div>
      <div class="hud-bleed"><i class="hb-cut">${symbol('bleed')}</i><i class="hb-drop">${symbol('blood')}</i><span></span></div>
      <div class="hud-hitdir"><i></i></div>
      <div class="hud-fps"></div>
      <div class="hud-online"><i></i><b></b><span></span></div>
      <div class="hud-net"></div>
      <div class="hud-feed"></div>
      <div class="hud-under"><div class="hud-board"></div><div class="hud-tags"></div></div>
      <div class="hud-fatal"><div class="fatal-title">Disconnected</div><div class="fatal-sub"></div><button class="dead-btn fatal-btn">Reconnect</button></div>
      <div class="hud-dead"><div class="dead-title">You are dead</div><div class="dead-sub"></div><button class="dead-btn">Respawn <small>Space</small></button>${socialRow()}<a class="dead-back" data-back><b>Back ZONA on X</b><span>Like, reply, repost. ${BACK_SHORT}</span></a><div class="dead-ad" hidden></div></div>
      <div class="hud-start">
        <div class="sm-cut"></div>
        <header class="sm-top">
          <div class="sm-brand"><img src="/brand/zona-mark-plain.svg" alt=""><b>ZONA</b></div>
          <nav class="sm-nav start-tabs" aria-label="Menu">
            <button type="button" data-tab="play" class="on">Play</button>
            <button type="button" data-tab="howto" class="sm-howto">How to play</button>
            <button type="button" data-tab="gfx">Settings</button>
          </nav>
          <div class="sm-status">
            <button type="button" class="store-btn sm-store sm-guide">Build &amp; craft</button>
            <button type="button" class="store-btn sm-store">Store</button>
            ${ARCADE ? '<a class="sm-out sm-arena" href="/">All games</a>' : ''}
            <a class="sm-out" href="/changelog/" target="_blank" rel="noopener">Changelog</a>
            <button class="sl-ca" type="button" title="Copy"><code>${CONTRACT.slice(0, 4)}…${CONTRACT.slice(-4)}</code></button>
            ${discordBtn('sm-discord')}
          </div>
        </header>
        <div class="sm-main">
          <section class="sm-hero start-id">
            <div class="start-kicker"><span>PvP survival shooter</span><em>Free to play</em></div>
            <div class="start-title" aria-label="ZONA"><span style="--i:0">Z</span><span style="--i:1">O</span><span style="--i:2">N</span><span style="--i:3">A</span></div>
            <p class="start-sub">Players hunt you. So do the infected.</p>
            <p class="start-sub2">Take a dog tag off another player, stay alive ${TAG_HOLD_MIN} minutes, cash it in. Nobody has a tag in their first ${TAG_FRESH / 60} minutes alive${ZONA_VOID ? ' in the Zona' : ''}, and a tag carried ${ZONA_VOID ? 'out of the Zona' : 'down a basement'} is void.</p>
            <div class="sm-enter">
              <label class="sm-name">
                <span class="sm-name-label">Your name<em>over your head, on your dog tag</em></span>
                <span class="sm-name-field">
                  <svg class="sm-name-pen" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-4-4L4 16v4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M13.5 6.5l4 4" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>
                  <input id="start-name" class="start-name" maxlength="16" spellcheck="false" autocomplete="off" enterkeyhint="go" placeholder="Type a name">
                  <i class="sm-name-left">16</i>
                </span>
              </label>
              <button class="start-btn" type="button"><span>Deploy</span></button>
              <button class="start-out" type="button" title="Log out" aria-label="Log out"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 4H5v16h8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M10 12h10M16.5 8.5 20 12l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><b></b></button>
              <div class="sm-tag" title="Your dog tag: whoever kills you takes it"></div>
            </div>
            <div class="sm-give"><button type="button" data-say="feedback">Give feedback</button><button type="button" data-say="support">Support the dev</button></div>
            <div class="start-queue"><div class="sq-pos"></div><div class="sq-sub"></div><button class="sq-leave" type="button">Play on your own instead</button></div>
            <div class="start-online"></div>
            <ol class="sm-loop" aria-label="How a life goes">
              <li><i>1</i>Drop in</li><li><i>2</i>Loot</li><li><i>3</i>Take a tag</li><li><i>4</i>Hold ${TAG_HOLD_MIN}:00</li><li><i>5</i>Cash in</li>
            </ol>
          </section>
          <aside class="sm-sheet start-brief" data-tab="play">
            <div class="sm-sheet-head"><h2></h2><button class="sm-close" type="button" aria-label="Close">&times;</button></div>
            <div class="start-pane pane-map">
              <div class="mm"><canvas width="720" height="720"></canvas><div class="mm-spots"></div><div class="mm-tip" role="tooltip"></div></div>
              <div class="mm-side">
                <p class="mm-hint"></p>
                <div class="mm-said"></div>
                <ul class="mm-legend">
                  <li><i class="k-spawn"></i>You start here</li>
                  <li><i class="k-site"></i>A place with a weapon</li>
                  <li><i class="k-police"></i>Police station</li>
                  <li><i class="k-army"></i>The army's</li>
                  <li><i class="k-gas"></i>Gas: mask needed</li>
                </ul>
              </div>
            </div>
            <div class="start-pane pane-brief">
              <ol class="ht-steps" aria-label="How a life goes">
                <li style="--i:0"><figure><img src="/howto/drop-in.jpg" alt="" loading="lazy" decoding="async"><i>01</i></figure><b>Drop in</b><span>On the west coast, bare hands. The further east, the better the loot.</span></li>
                <li style="--i:1"><figure><img src="/howto/loot.jpg" alt="" loading="lazy" decoding="async"><i>02</i></figure><b>Loot inward</b><span>Tier 1, where you start, holds no gun. Then tier by tier: pistols, SMGs, rifles. Police and army places hold the most.</span></li>
                <li style="--i:2"><figure><img src="/howto/fight.jpg" alt="" loading="lazy" decoding="async"><i>03</i></figure><b>Fight</b><span>Anyone you meet can kill you and take everything.</span></li>
                <li style="--i:3"><figure><img src="/howto/tag.jpg" alt="" loading="lazy" decoding="async"><i>04</i></figure><b>Take their tag</b><span>Everybody alive ${TAG_FRESH / 60} minutes${ZONA_VOID ? ' in the Zona' : ''} carries a dog tag. Kill them and loot it.</span></li>
                <li style="--i:4"><figure><img src="/howto/hold.jpg" alt="" loading="lazy" decoding="async"><i>05</i></figure><b>Hold ${TAG_HOLD_MIN}:00</b><span>Stay alive with it for ${TAG_HOLD_MIN} minutes to cash it in.</span></li>
              </ol>
              <h3 class="ht-h">What wants you dead</h3>
              <div class="ht-threats">
                <div><img src="/howto/players.jpg" alt="" loading="lazy" decoding="async"><b>Other players</b><span>Anyone you meet can kill you and take everything you carry, your tag with it.</span></div>
                <div><img src="/howto/infected.jpg" alt="" loading="lazy" decoding="async"><b>The infected</b><span>They see ${INFECTED.sight} m in front of them and hear a shot from ${INFECTED.hearShot} m. Crouch past them, or fit a suppressor.</span></div>
                <div><img src="/howto/gas.jpg" alt="" loading="lazy" decoding="async"><b>The gas</b><span>The ${GAS.place} lies under it: Tier 4 loot, and the keycards to the bunker. A gas mask lets you breathe it: the police stations keep them.</span></div>
                <div><img src="/howto/bunker.jpg" alt="" loading="lazy" decoding="async"><b>The bunker</b><span>Bunker 17, on the map: dark, and shut. A keycard from the gas opens its door, loudly: it stays open while anybody is inside. Tier 5, the best loot, is down there and in the fort; the ${ITEMS.benelli.name} shotgun nowhere else.</span></div>
              </div>
              ${howtoMore()}
            </div>

            <div class="start-pane pane-gfx start-gfx">
              <div class="set-tabs" role="tablist" aria-label="Settings">
                <kbd class="set-key" aria-hidden="true">Q</kbd>
                ${SET_TABS.map(([id, name]) => `<button type="button" role="tab" data-set="${id}">${name}</button>`).join('')}
                <kbd class="set-key" aria-hidden="true">E</kbd>
              </div>
              <div class="set-body">
                <div class="set-page" role="tabpanel" data-set="controls"><button type="button" class="store-btn sm-guide-set" style="margin:0 0 10px">Build &amp; craft guide</button><div class="set-rows"></div><h4 class="set-h set-keys">Keys</h4><div class="kbs"></div></div>
                <div class="set-page" role="tabpanel" data-set="audio"></div>
                <div class="set-page" role="tabpanel" data-set="video"></div>
                <div class="set-page" role="tabpanel" data-set="game"></div>
                <div class="set-page set-account" role="tabpanel" data-set="account"></div>
              </div>
            </div>
          </aside>
        </div>
        <footer class="sm-foot start-links">
          <a class="sl-x" href="https://x.com/${X_HANDLE}" target="_blank" rel="noopener noreferrer">@${X_HANDLE}</a>
          <button type="button" class="sl-x" data-say="feedback">Feedback</button>
          <button type="button" class="sl-x" data-say="support">Support the dev</button>
          <a class="sm-back" data-back title="${BACK_WHY}"><b>Back ZONA on X</b><em>Like · Reply · Repost</em></a>
          ${ARCADE ? '' : '<a class="sl-x" href="/privacy/" target="_blank" rel="noopener">Privacy</a>'}
          <div class="sm-live"><i></i><span></span></div>
        </footer>
      </div>
    `;
    document.getElementById('ui')!.appendChild(this.root);
    // (the store, over the menu: src/ui/store/)
    this.root.querySelector('.sm-store:not(.sm-guide)')!.addEventListener('click', () => void import('./store/panel').then((m) => m.openStore()));
    // (what a player has to say, and a tip to the dev: src/ui/feedback.ts)
    for (const b of this.root.querySelectorAll<HTMLElement>('[data-say]')) b.addEventListener('click', (e) => {
      e.stopPropagation();
      void import('./feedback').then((m) => (b.dataset.say === 'support' ? m.openSupport() : m.openFeedback()));
    });
    // (the building and crafting guide, at any time: src/ui/guide.ts)
    this.root.querySelector('.sm-guide')!.addEventListener('click', () => this.onGuide());
    this.root.querySelector('.sm-guide-set')!.addEventListener('click', () => this.onGuide());
    for (const k of ['cross', 'hit', 'prompt', 'acts', 'keys', 'stance', 'mark', 'progress', 'compass', 'bearing', 'area', 'weapon', 'vitals', 'stamina', 'arms', 'ride', 'hotbar', 'chat', 'scope', 'damage', 'bleedfx', 'blooddrops', 'bleed', 'hitdir', 'fps', 'online', 'net', 'feed', 'board', 'tags', 'fatal', 'dead', 'start']) {
      this.el[k] = this.root.querySelector(`.hud-${k}`) as HTMLElement;
    }
    this.notes = this.root.querySelector('.hud-notes') as HTMLDivElement;
    this.el.says = this.root.querySelector('.hud-says') as HTMLElement;
    // (the wheel on T: one radial menu, src/ui/radial.ts; a soft tick for each new wedge, a firmer one for the choice)
    this.radial = new Radial({ rings: RINGS, per: WHEEL_RING, className: 'hud-wheel', tick: () => audio.click(2600, 0.05, 0.008), chose: () => audio.click(1500, 0.12, 0.018) });
    this.root.insertBefore(this.radial.el, this.el.says.nextSibling);
    this.radial.set(wheelEntries(wheelSlots()));
    onLang(() => this.radial.set(wheelEntries(wheelSlots())));
    // (set again in Emotes: the wedges drawn afresh)
    onWheelSlots((ids) => {
      this.radial.set(wheelEntries(ids));
      this.wheelHeld = undefined;
    });
    this.status = new StatusView(this.el.vitals);
    this.keys = new KeysView(this.el.keys, mouseSvg);
    this.buildCompass();
    // (the game's news, in a corner of the way in: it comes when it comes, and the menu does not wait for it. What X
    // gave is shut into a pill the moment it is there, and the changelog is put over it: see `mountNews`.)
    void mountUpdates(this.el.start, X_HANDLE).then(() => this.mountNews()).catch(() => {});
    // And said again in the chat, to whoever is in the game and not at a menu: ten minutes in, and every twenty after.
    // (A line among the others, not a thing over the view: nobody is shot for reading it.)
    const remind = () => {
      if (!this.el.start.classList.contains('show')) this.chatLine('system', '', `Enjoying ZONA? Like, reply and repost our newest post on X (@${X_HANDLE}). ${BACK_SHORT} The link is on the menu.`);
    };
    setTimeout(() => {
      remind();
      setInterval(remind, 20 * 60_000);
    }, 10 * 60_000);
    (this.root.querySelector('.fatal-btn') as HTMLButtonElement).onclick = () => reloadPage();
    const chat = this.root.querySelector('.chat-input') as HTMLInputElement;
    chat.addEventListener('keydown', (e) => {
      e.stopPropagation();
      const picks = this.offered?.picks ?? [];
      if (e.key === 'Tab') {
        e.preventDefault();
        // an order being typed: the one that is lit is written out. Talk: same box, different audience
        if (picks.length) this.take(picks[this.lit]);
        else if (!this.offered) {
          // (Tab goes round them; whoever has a role has a third, heard by nobody without one)
          const all: ChatChannel[] = this.role ? [...CHANNELS, 'staff'] : CHANNELS;
          this.setChannel(all[(Math.max(0, all.indexOf(this.channel)) + (e.shiftKey ? all.length - 1 : 1)) % all.length]);
        }
      } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && picks.length) {
        e.preventDefault();
        this.lit = (this.lit + (e.key === 'ArrowDown' ? 1 : picks.length - 1)) % picks.length;
        this.showOffer();
      } else if (e.key === '/' && e.repeat && chat.value === '/') {
        // the key that opened the box is still held down
        e.preventDefault();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        // the key that opened the box is still held down
        if (e.repeat) return;
        let text = chat.value.trim();
        // An order's name, typed or half typed: Enter writes out the one that is lit, and gives it at once if
        // there is no more to it than its name.
        if (this.offered && !this.offered.order && picks.length) {
          if (!picks[this.lit].whole) return void this.take(picks[this.lit]);
          text = picks[this.lit].fill.trim();
        }
        // The admin password. `/admin` by itself turns this same box into one that does not show what is typed
        // in it; what is typed then goes to the server as a thing of its own, never as talk, and is kept nowhere.
        if (this.passMode) {
          const pw = chat.value;
          this.closeChat();
          if (pw) this.onPass(pw);
          return;
        }
        if (/^\/admin$/i.test(text)) {
          chat.value = '';
          chat.type = 'password';
          chat.placeholder = 'Admin password, then Enter (Esc to leave)';
          this.passMode = true;
          return;
        }
        this.closeChat();
        if (text) this.chatSend(this.channel, text);
      } else if (e.key === 'Escape') this.closeChat();
    });
    chat.addEventListener('input', () => this.suggest());
    chat.addEventListener('blur', () => this.chatOpen && this.closeChat());
    // (a click on what is said, or its scroll bar, leaves the box being typed in: the chat stays open)
    this.el.chat.addEventListener('click', (e) => {
      const n = (e.target as HTMLElement).closest<HTMLElement>('.chat-line[data-orig]'), body = n?.querySelector<HTMLElement>('span:last-child');
      if (!n || !body) return;
      const other = n.dataset.orig!;
      n.dataset.orig = body.textContent ?? '';
      body.textContent = other;
      n.classList.toggle('as-typed');
    });
    this.el.chat.addEventListener('mousedown', (e) => {
      if (this.chatOpen && e.target !== chat) e.preventDefault();
    });
    this.setChannel('global');
    // the contract address, copied: shortened and unlabelled in the top bar (the owner, 2026-10-22, with the site up for
    // AdSense's review: "put the CA unlabeled in the nav with ... in the middle truncating it, click to copy it would make
    // it more lowkey"). It was a box of its own along the bottom, CA and the whole address.
    const ca = this.root.querySelector('.sl-ca') as HTMLButtonElement;
    const code = ca.querySelector('code') as HTMLElement;
    const short = code.textContent!;
    ca.addEventListener('click', () => {
      const done = (ok: boolean) => {
        if (!ok) return;
        code.textContent = 'Copied';
        ca.classList.add('done');
        setTimeout(() => {
          code.textContent = short;
          ca.classList.remove('done');
        }, 1600);
      };
      const pick = () => {
        // no clipboard to write to (an old browser, a page not served securely): the whole address, left selected for the player to copy
        code.textContent = CONTRACT;
        const r = document.createRange();
        r.selectNodeContents(code);
        const sel = getSelection();
        sel?.removeAllRanges();
        sel?.addRange(r);
        done(false);
      };
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(CONTRACT).then(() => done(true), pick);
      else pick();
    });
    // the name: keys typed into it are not the game's, and Enter in it is the Deploy button
    const name = this.root.querySelector('.start-name') as HTMLInputElement;
    // every letter is struck into the tag beside it (src/ui/dogtag.ts), and how many more there is room for is said
    dogTag(this.root.querySelector('.sm-tag') as HTMLElement, name);
    const left = this.root.querySelector('.sm-name-left') as HTMLElement;
    const count = () => (left.textContent = String(16 - name.value.length));
    name.addEventListener('input', count);
    count();
    name.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key !== 'Enter' || e.repeat) return;
      name.blur();
      if (!this.el.start.classList.contains('paused')) reportPlay('zona');
      this.startClicked();
    });
    // the menu along the top: Play is the way in itself; the rest open a sheet beside it
    const tabs = this.root.querySelector('.start-tabs') as HTMLElement;
    tabs.addEventListener('click', (e) => {
      const tab = (e.target as HTMLElement).closest('button')?.dataset.tab;
      if (!tab) return;
      if (tab === 'howto') this.howTo(true);
      else this.sheet(tab);
    });
    (this.root.querySelector('.sm-close') as HTMLButtonElement).onclick = () => this.sheet('play');
    this.root.append(this.emotes.root);
    (this.root.querySelector('.sm-main') as HTMLElement).append(this.who.root);
    window.addEventListener('keydown', (e) => {
      // (Escape shuts an open sheet before it does anything else: the game's own Escape is the pause, and that is this menu)
      if (e.code === 'Escape' && this.el.start.classList.contains('sheet') && !this.el.start.classList.contains('paused')) this.sheet('play');
    });
    const gfx = this.root.querySelector('.start-gfx') as HTMLElement;
    gfx.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b && this.padBinds.click(b)) return;
      if (b?.dataset.set) this.setTab(b.dataset.set as SetTab);
      else if (b?.dataset.k) this.setGraphic(b.dataset.k, b.dataset.v ?? '');
    });
    // (a slider is heard, or felt, as it is dragged: nothing is drawn afresh under the hand that is dragging it)
    gfx.addEventListener('input', (e) => {
      const r = e.target as HTMLInputElement;
      if (!r.classList?.contains('gfx-range')) return;
      const v = Number(r.value), said = r.nextElementSibling as HTMLElement, what = r.dataset.s ?? '';
      if (what === 'sens' || what === 'aim' || what === 'padSens') {
        const c = { ...controls(), [what]: v };
        setControls(c);
        this.keysChanged(c);
        said.textContent = `${v.toFixed(2)}×`;
      } else if (what === 'volume' || GROUPS.includes(what as Group)) {
        // (the one volume is kept with the picture's settings, where it has always been; the four groups by themselves)
        if (what === 'volume') {
          this.gfx.volume = v / 100;
          saveGraphics(this.gfx);
        } else {
          this.mix[what as Group] = v / 100;
          saveMix(this.mix);
        }
        this.soundChanged(this.gfx.volume, { ...this.mix });
        said.textContent = `${v}%`;
      }
    });
    // The settings' pages by the keyboard, as a game has them: Q and E, or left and right, go to the page before and
    // the page after. (Not while a slider has the keyboard, whose own left and right are; nor while a thing waits
    // for a key, which is that thing's key and no page's.)
    window.addEventListener('keydown', (e) => {
      if (!this.el.start.classList.contains('show') || (this.root.querySelector('.start-brief') as HTMLElement).dataset.tab !== 'gfx') return;
      if (this.binding || e.ctrlKey || e.altKey || e.metaKey) return;
      const at = e.target as HTMLElement | null, typing = at?.tagName === 'INPUT' || at?.tagName === 'TEXTAREA';
      const arrow = e.code === 'ArrowLeft' ? -1 : e.code === 'ArrowRight' ? 1 : 0;
      const step = arrow && !typing ? arrow : typing && (at as HTMLInputElement).type !== 'range' ? 0 : e.code === 'KeyQ' ? -1 : e.code === 'KeyE' ? 1 : 0;
      if (!step) return;
      e.preventDefault();
      // (no Account page inside itch.io: src/core/embed.ts)
      const order = SET_TABS.map(([id]) => id).filter((id) => !(EMBED && id === 'account'));
      this.setTab(order[(order.indexOf(this.tab) + step + order.length) % order.length]);
    });
    // ---- the controls: click a thing, press the key for it
    const kbs = this.root.querySelector('.kbs') as HTMLElement;
    kbs.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      if (b.classList.contains('kbs-reset')) {
        this.binding = null;
        return void this.setKeys({ ...controls(), keys: {} });
      }
      if (b.dataset.code) {
        this.binding = this.binding === b.dataset.code ? null : b.dataset.code;
        this.renderKeys();
      }
    });
    // (the next key pressed while a thing waits for one is the key it is put on: taken here before anything else
    // hears of it, the menu's own Escape and the game's keyboard among them)
    const take = (key: string, e: Event) => {
      if (!this.binding) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const code = this.binding;
      this.binding = null;
      if (key !== 'Escape' && bindable(key)) this.setKeys(bind(controls(), code, key));
      else this.renderKeys();
    };
    window.addEventListener('keydown', (e) => take(e.code, e), true);
    // (and a mouse button, pressed on the strip that asks for one: anywhere else a click is a click)
    kbs.addEventListener('mousedown', (e) => {
      if ((e.target as HTMLElement).closest('.kbs-mouse')) take(`Mouse${e.button}`, e);
    }, true);
    kbs.addEventListener('contextmenu', (e) => e.preventDefault());
    this.mapTips();
    // scale the whole HUD with the window so it reads the same on a laptop and a 1440p monitor
    const fit = () => fitScreen(TOUCH);
    document.body.classList.toggle('touch', TOUCH);
    this.el.hotbar.addEventListener('pointerdown', (e) => {
      const key = (e.target as HTMLElement).closest('.hb')?.querySelector('b')?.textContent;
      if (key) this.hotbarTapped(key);
    });
    fit();
    window.addEventListener('resize', fit);
    window.addEventListener('orientationchange', () => setTimeout(fit, 250));
    document.addEventListener('fullscreenchange', () => setTimeout(fit, 250));
  }

  /**
   * The compass: drawn into a picture of its own when the heading moves (2026-10-18). It was seventy-two marks with
   * shadows in a strip faded at its ends by a mask, and every turn of the view the page drew the masked strip again:
   * hidden in the owner's flight it gave 6% more frames. The same marks, sizes, colours and fade, four pixels a degree.
   */
  compass: { ctx: CanvasRenderingContext2D; k: number; ink: string; font: string; strip: HTMLCanvasElement | null; fade: CanvasGradient | null } | null = null;
  /** the bearings, whole degrees, of the others in the player's party (src/game/party.ts marks) */
  compassMates: number[] = [];
  buildCompass() {
    const strip = this.root.querySelector('.hud-compass-strip') as HTMLElement;
    const c = document.createElement('canvas');
    c.className = 'hud-compass-canvas';
    strip.replaceWith(c);
    const css = getComputedStyle(this.root), v = (n: string, or: string) => css.getPropertyValue(n).trim() || or;
    this.compass = { ctx: c.getContext('2d')!, k: 0, ink: v('--ink', '#f0ece2'), font: v('--font', 'sans-serif'), strip: null, fade: null };
    // (sharp at whatever the page is zoomed to: measured again when the window changes)
    const fit = () => {
      const r = c.getBoundingClientRect(), k = Math.max(1, (r.width || 420) / 420) * devicePixelRatio;
      if (this.compass && Math.abs(k - this.compass.k) > 0.01) {
        this.compass.k = k;
        c.width = Math.round(420 * k);
        c.height = Math.round(30 * k);
        this.compass.strip = this.compass.fade = null;
        this.last.compass = '';
      }
    };
    fit();
    window.addEventListener('resize', fit);
    // (its letters again once the page's own face has come)
    document.fonts?.addEventListener('loadingdone', () => {
      if (this.compass) this.compass.strip = null;
      this.last.compass = '';
    });
  }

  /** the whole round of it, once, with a half turn's width to spare: each turn of the head is then one picture moved */
  compassStrip(k: number, ink: string, font: string) {
    const c = document.createElement('canvas'), g = c.getContext('2d')!;
    const names: Record<number, string> = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    c.width = Math.ceil((360 + 110) * 4 * k);
    c.height = Math.round(30 * k);
    g.scale(k, k);
    g.textAlign = 'center';
    g.fillStyle = ink;
    g.shadowColor = 'rgba(0,0,0,0.85)';
    g.shadowBlur = 3 * k;
    g.shadowOffsetY = k;
    for (let d = -60; d <= 420; d += 5) {
      const at = (d + 55) * 4, n = (d + 360) % 360, name = names[n];
      if (name) {
        g.globalAlpha = 1;
        g.font = `600 ${name.length > 1 ? 13 : 16}px ${font}`;
        g.fillText(name, at, 18);
      } else if (n % 15 === 0) {
        g.globalAlpha = 0.86;
        g.font = `500 11px ${font}`;
        g.fillText(String(n), at, 17);
      } else {
        g.globalAlpha = 0.62;
        g.fillRect(at - 0.5, 10, 1, 5);
      }
    }
    return c;
  }

  drawCompass(deg: number) {
    const C = this.compass;
    if (!C) return;
    const { ctx: g, k } = C;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    g.drawImage((C.strip ??= this.compassStrip(k, C.ink, C.font)), Math.round((210 - (deg + 55) * 4) * k), 0);
    g.setTransform(k, 0, 0, k, 0, 0);
    // (the others in the party, whichever way they are: a green dot under the bearing)
    for (const b of this.compassMates) {
      const off = ((((b - deg) % 360) + 540) % 360) - 180;
      if (Math.abs(off) > 52) continue;
      g.beginPath();
      g.arc(210 + off * 4, 25, 2.6, 0, Math.PI * 2);
      g.fillStyle = '#86d46f';
      g.fill();
    }
    // (faded at its ends as the mask did: clear, whole from a quarter in, clear again)
    if (!C.fade) {
      C.fade = g.createLinearGradient(0, 0, 420, 0);
      C.fade.addColorStop(0, 'rgba(0,0,0,0)');
      C.fade.addColorStop(0.25, '#000');
      C.fade.addColorStop(0.75, '#000');
      C.fade.addColorStop(1, 'rgba(0,0,0,0)');
    }
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = C.fade;
    g.fillRect(0, 0, 420, 30);
    g.globalCompositeOperation = 'source-over';
  }

  set(key: string, el: HTMLElement, value: string, prop: 'text' | 'html' | 'hurt' = 'text') {
    if (this.last[key] === value) return;
    this.last[key] = value;
    if (prop === 'text') el.textContent = value;
    else if (prop === 'html') el.innerHTML = value;
    else el.style.setProperty('--hurt', value);
  }
  /** when the figures read now and then were last written (see update) */
  slowAt = 0;

  toggle(el: HTMLElement, cls: string, on: boolean) {
    if (el.classList.contains(cls) !== on) el.classList.toggle(cls, on);
  }

  /**
   * The wheel (hold T).
   * @param pick the entry the mouse is on (-1 = none) and where the mouse is from the middle, each way -1..1
   * @param held the id of the thing the body is keeping up now (picking it again stops it)
   * @param last what a tap of T on its own repeats
   */
  wheel(open: boolean, pick = -1, at: [number, number] = [0, 0], held: string | null = null, last = '', chosen = false) {
    const r = this.radial;
    if (!open) return r.close(chosen ? pick : -1);
    const slots = wheelSlots();
    r.open();
    if (held !== this.wheelHeld) {
      this.wheelHeld = held;
      slots.forEach((id, i) => r.mark(i, id === held ? 'held' : EMOTE[id]?.hold ? 'keeps' : null));
    }
    r.point(pick, at);
    const e = pick >= 0 ? EMOTE[slots[pick]] : null;
    // (in the middle with nothing picked: a click opens Emotes, where the wheel is set; the owner: "just put the 'click to edit' in the center of the radial wheel")
    if (pick === Radial.CANCEL) r.hub('Cancel', 'let go of T');
    else r.hub(e ? (e.id === held ? 'Stop' : e.say ?? e.label) : 'Click to edit', e ? 'let go of T' : last ? `tap T: ${last}` : 'let go to close');
  }
  /** the wedge of the wheel on T a pointer is on (`Radial.pickAt`): a slot, `Radial.CANCEL`, or -1 */
  wheelPick(at: [number, number]): number {
    return this.radial.pickAt(at);
  }
  /** the wheel on T (`wheel`), and the emote it last showed as kept up (undefined: none shown yet) */
  radial!: Radial;
  wheelHeld: string | null | undefined = undefined;

  says = new Map<number, HTMLElement>();
  /**
   * What somebody near called out, over their head.
   * @param at where their head is on screen, as fractions of it; null takes the words away
   * @param age seconds since it was said (it pops in)
   */
  say(who: number, text: string, at: [number, number] | null, age = 1) {
    let el = this.says.get(who);
    if (!at) {
      el?.remove();
      this.says.delete(who);
      return;
    }
    if (!el) {
      el = document.createElement('div');
      el.className = 'say';
      this.el.says.appendChild(el);
      this.says.set(who, el);
    }
    const said = tr(text);
    if (el.textContent !== said) el.textContent = said;
    // (moved, not laid out, and only when it has moved half a pixel)
    const to = `${half(at[0] * page.w)}px ${half(at[1] * page.h)}px`;
    if (el.dataset.at !== to) el.style.translate = el.dataset.at = to;
    const k = Math.min(1, age / 0.12), big = (k < 1 ? 0.4 + k * 0.75 : 1.15 - Math.min(0.15, (age - 0.12) * 1.2)).toFixed(3);
    if (el.dataset.k !== big) el.style.setProperty('--k', (el.dataset.k = big));
  }

  zoneEl: HTMLDivElement | null = null;
  /**
   * The warning that tags taken off others are being carried out of the Zona: how many, and the seconds left
   * before they are void (null: no warning).
   */
  /** @param down down a basement, which is out of the Zona too, rather than over its line */
  zone(left: number | null, tags: number, down = false) {
    if (left === null) {
      this.zoneEl?.classList.remove('show');
      return;
    }
    if (!this.zoneEl) {
      this.zoneEl = document.createElement('div');
      this.zoneEl.className = 'zone-warn';
      this.zoneEl.innerHTML = '<b>You are leaving the Zona</b><span></span><i></i><em>Turn back: tags are earned inside the red line on the map (M)</em>';
      this.root.appendChild(this.zoneEl);
    }
    (this.zoneEl.children[0] as HTMLElement).textContent = down ? 'Dog tags are void down a basement' : 'You are leaving the Zona';
    (this.zoneEl.children[3] as HTMLElement).textContent = down ? 'Go back up: a tag is cashed in above ground' : 'Turn back: tags are earned inside the red line on the map (M)';
    const s = Math.ceil(left);
    (this.zoneEl.children[1] as HTMLElement).textContent = s > 0 ? `${tags === 1 ? 'Your dog tag is' : `Your ${tags} dog tags are`} void in` : `${tags === 1 ? 'Your dog tag is' : 'Your dog tags are'} void`;
    (this.zoneEl.children[2] as HTMLElement).textContent = s > 0 ? String(s) : '';
    this.zoneEl.classList.add('show');
  }

  note(text: string, kind: 'info' | 'warn' | 'good' = 'info') {
    const n = document.createElement('div');
    n.className = `note note-${kind}`;
    n.textContent = text;
    this.notes.appendChild(n);
    setTimeout(() => n.classList.add('out'), 3200);
    setTimeout(() => n.remove(), 4000);
    while (this.notes.children.length > 5) this.notes.firstChild?.remove();
  }

  area(name: string) {
    const a = this.el.area;
    a.innerHTML = `<span>${name}</span>`;
    a.classList.remove('show');
    void a.offsetWidth;
    a.classList.add('show');
    // (and out of the page once it has faded: there unseen, it cost the frame as much as the crosshair, 2026-10-18)
    a.onanimationend = () => a.classList.remove('show');
  }

  /** told whenever the start screen is shown or put away (the Arena's menu stands in for it there: src/ui/arena-menu.ts) */
  onStartShown: (on: boolean, paused: boolean, text: string) => void = () => {};

  spots: MenuSpot[] = [];

  voiceEl: HTMLElement | null = null;
  voiceKey = '';

  /** the drops there are to put on the glass, which is next, when the next is due, and how fast it was bleeding a frame ago */
  drops: HTMLElement[] = [];
  dropAt = 0;
  dropDue = 0;
  bledAt = 0;
  /**
   * Blood on the glass while a wound is open: a drop lands somewhere toward the edge of the view, and runs. The
   * faster the bleeding, the oftener; a new wound lands several at once. (As DayZ shows it. They are a dozen
   * elements moved by the browser's own animation: nothing is drawn by the game.)
   */
  bloodOnGlass(rate: number) {
    const host = this.el.blooddrops, now = performance.now();
    if (!this.drops.length) {
      for (let k = 0; k < 14; k++) {
        const d = host.appendChild(document.createElement('i'));
        // (each its own splash, its own size and its own way up, for good: the browser draws each once and keeps it)
        const size = 46 + ((k * 37) % 5) * 16;
        d.style.width = `${size}px`;
        d.style.height = `${Math.round(size * 1.5)}px`;
        d.style.backgroundImage = (this.splashes ?? SPLASHES)[k % SPLASHES.length];
        // (its run over, it is let go of: a drop on the glass is a layer of its own only while it runs)
        d.addEventListener('animationend', () => d.classList.remove('on'));
        d.style.setProperty('--turn', `${((k * 53) % 9) * 5 - 20}deg`);
        d.style.setProperty('--flip', k % 2 ? '-1' : '1');
        this.drops.push(d);
      }
    }
    const land = () => {
      const d = this.drops[this.dropAt++ % this.drops.length];
      // (toward the edges: the middle of the view is what somebody is aiming with)
      const side = Math.random();
      const x = side < 0.42 ? 1 + Math.random() * 20 : side < 0.84 ? 74 + Math.random() * 20 : 22 + Math.random() * 52;
      const y = side < 0.84 ? 2 + Math.random() * 64 : Math.random() < 0.6 ? 1 + Math.random() * 9 : 58 + Math.random() * 12;
      d.style.left = `${x.toFixed(1)}%`;
      d.style.top = `${y.toFixed(1)}%`;
      d.style.setProperty('--run', `${(18 + Math.random() * 46).toFixed(0)}px`);
      d.style.setProperty('--life', `${(3 + Math.random() * 2).toFixed(2)}s`);
      // (started again on the next frame, not by asking the page to lay itself out there and then: four drops at a new
      // wound were four layouts of the whole page in one frame)
      d.classList.remove('on');
      requestAnimationFrame(() => d.classList.add('on'));
    };
    if (rate > this.bledAt + 0.5) for (let k = 0; k < 4; k++) land();
    this.bledAt = rate;
    if (rate <= 0) return;
    if (now < this.dropDue) return;
    // (one wound in a limb: a drop every second and a half; as fast as anybody bleeds: three a second)
    this.dropDue = now + (1500 - 1150 * Math.min(1, rate / 18)) * (0.7 + Math.random() * 0.6);
    land();
  }

  /** the survivor's state with a line of words to each symbol: one element, kept up to date here, for the inventory to put in its Status column */
  get statusPanel(): HTMLElement {
    return this.status.panel;
  }

  hotbarTapped: (key: string) => void = () => {};

  // ---------------------------------------------------------------- menu: the controls

  keysChanged: (c: Controls) => void = () => {};
  /** the thing that is waiting for a key to be pressed for it */
  binding: string | null = null;
  /** the controller's buttons, each thing's to be put on another (src/ui/pad-binds.ts) */
  padBinds = new PadBinds((c) => this.keysChanged(c), () => this.renderGraphics());

  // ---------------------------------------------------------------- menu: graphics, account

  gfx: Graphics = { ...DEFAULT_GRAPHICS };
  gfxChanged: (g: Graphics) => void = () => {};
  gfxInfo: () => string = () => '';
  accountShown: () => void = () => {};

  /** which page of the settings is shown */
  tab: SetTab = SET_TABS[0][0];
  /** the four groups of sound, as they are kept (the one volume over them is `gfx.volume`, where it has always been) */
  mix: Mix = loadMix();
  soundChanged: (volume: number, mix: Mix) => void = () => {};

  // ---------------------------------------------------------------- chat

  /** channel the next message goes to (remembered between messages) */
  channel: ChatChannel = 'global';
  chatOpen = false;
  chatSend: (ch: ChatChannel, text: string) => void = () => {};
  chatClosed: () => void = () => {};

  // ---- orders (src/net/orders.ts): offered under the box as one is typed, to whoever has a role

  /** what this player may order on the server (the server says, and is the one that holds them to it); whoever has a
   * role finds their panel's key among the keys in Settings, to be put on another */
  get role() {
    return this.roleNow;
  }
  set role(r: Role | null) {
    if (r === this.roleNow) return;
    this.roleNow = r;
    if (this.binding === 'Backquote') this.binding = null;
    this.renderKeys();
  }
  roleNow: Role | null = null;
  /** who else is online, to be named in an order */
  people: () => { id: number; name: string }[] = () => [];
  /** the names of who left lately, newest last: they can still be banned */
  gone: string[] = [];
  offered: Offer | null = null;
  /** which of what is offered Tab would take */
  lit = 0;

  // ---- leaving the proper way (see "a life kept by the server" in server/index.ts)

  /** the button on the pause screen was pressed: the wait is asked for, or (true) called off */
  onLogout: (cancel: boolean) => void = () => {};
  /** playing on a server (there is somebody to leave) */
  live = false;
  outLeft = 0;
  outTimer = 0;

  setLive(on: boolean) {
    this.live = on;
    this.toggle(this.el.start, 'live', on);
    const b = this.root.querySelector('.start-out') as HTMLButtonElement;
    b.onclick = (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.onLogout(this.outLeft > 0);
    };
  }

  /** The wait to leave: so many seconds of it are left (0: there is none). Counted down here, and said wherever the player is looking. */
  setLogout(left: number) {
    window.clearInterval(this.outTimer);
    this.outLeft = Math.max(0, Math.round(left));
    let bar = this.root.querySelector('.hud-logout') as HTMLElement | null;
    if (!bar) this.root.appendChild((bar = Object.assign(document.createElement('div'), { className: 'hud-logout' })));
    const show = () => {
      // (the button is a square with the way out drawn on it; while the wait runs it shows the seconds, and pressing it stays)
      const out = this.root.querySelector('.start-out') as HTMLElement;
      const say = this.outLeft > 0 ? `Stay in the game (out in ${this.outLeft} s)` : 'Log out';
      out.title = say;
      out.setAttribute('aria-label', say);
      (out.querySelector('b') as HTMLElement).textContent = this.outLeft > 0 ? String(this.outLeft) : '';
      this.toggle(out, 'counting', this.outLeft > 0);
      bar!.textContent = this.outLeft > 0 ? `Logging out in ${this.outLeft} s. Stay where you are: moving, firing or being hit stops it.` : '';
      this.toggle(bar!, 'show', this.outLeft > 0);
    };
    show();
    if (this.outLeft > 0) {
      this.outTimer = window.setInterval(() => {
        this.outLeft = Math.max(0, this.outLeft - 1);
        show();
        if (!this.outLeft) window.clearInterval(this.outTimer);
      }, 1000);
    }
  }

  /** Said to everybody by an admin or a mod: across the screen for a while (and it is in the chat as well). */
  announce(text: string, by: string) {
    let n = this.root.querySelector('.hud-announce') as HTMLElement | null;
    if (!n) this.root.appendChild((n = Object.assign(document.createElement('div'), { className: 'hud-announce' })));
    const who = document.createElement('small'), what = document.createElement('div');
    who.textContent = `${by}, to everybody`;
    what.textContent = text;
    n.replaceChildren(who, what);
    n.classList.remove('show');
    void n.offsetWidth;
    n.classList.add('show');
    window.clearTimeout(this.announceT);
    this.announceT = window.setTimeout(() => n!.classList.remove('show'), 9000);
  }
  announceT = 0;

  /**
   * The server is about to be restarted: said across the top of the picture, with why if that was said, and counted
   * down. It stays until the game has gone (see Game, 'restart').
   * @param seconds how long until it does (0: it is stopping now)
   */
  restarting(why: string, seconds: number) {
    let n = this.root.querySelector('.hud-restart') as HTMLElement | null;
    if (!n) this.root.appendChild((n = Object.assign(document.createElement('div'), { className: 'hud-restart' })));
    const head = document.createElement('b'), reason = document.createElement('span'), kept = document.createElement('small');
    reason.textContent = why;
    kept.textContent = 'You are kept as you are, where you stand. The game comes back by itself.';
    n.replaceChildren(head, ...(why ? [reason] : []), kept);
    n.classList.add('show');
    const until = performance.now() + seconds * 1000;
    const tick = () => {
      const left = Math.ceil((until - performance.now()) / 1000);
      head.textContent = left > 0 ? `Server restarting in ${left} s` : 'Server restarting';
    };
    tick();
    window.clearInterval(this.restartT);
    this.restartT = window.setInterval(tick, 250);
  }
  restartT = 0;

  /**
   * Names over heads, as an admin's free camera shows them: each where its head is on the screen (in hundredths
   * of the screen's width and height). An empty list takes them all away.
   */
  /** @param list where each name goes, as parts of the screen across and down (0 to 1) */
  esp(list: { x: number; y: number; name: string; sub: string; size: number; kind: EspKind }[]) {
    let box = this.root.querySelector('.hud-esp') as HTMLElement | null;
    if (!box) {
      if (!list.length) return;
      this.root.appendChild((box = Object.assign(document.createElement('div'), { className: 'hud-esp' })));
    }
    while (box.children.length < list.length) {
      const n = document.createElement('i');
      n.append(document.createElement('b'), document.createElement('small'));
      box.appendChild(n);
    }
    if (!list.length && !this.espShown) return;
    this.espShown = list.length;
    // (Each name is moved by a transform, which costs the page nothing but putting it somewhere else: set by its
    // left and top, as it was at first, every name was a new laying out of the page sixty times a second, and with
    // a frame round each body besides. "its causing lag", 2026-10-13.)
    const wide = box.clientWidth, tall = box.clientHeight;
    for (let i = 0; i < box.children.length; i++) {
      const n = box.children[i] as HTMLElement, q = list[i];
      if (!q) {
        if (n.style.display !== 'none') n.style.display = 'none';
        continue;
      }
      if (n.style.display) n.style.display = '';
      n.style.transform = `translate3d(${Math.round(q.x * wide)}px, ${Math.round(q.y * tall)}px, 0) translate(-50%, -100%)`;
      const size = `${q.size}px`;
      if (n.style.fontSize !== size) n.style.fontSize = size;
      if (n.dataset.k !== q.kind) n.dataset.k = q.kind;
      const [name, sub] = n.children as unknown as HTMLElement[];
      if (name.textContent !== q.name) name.textContent = q.name;
      if (sub.textContent !== q.sub) sub.textContent = q.sub;
    }
  }
  espShown = 0;
  /** how much of the progress ring is left empty, hundredths (see `progress` in the state) */
  ringOff = -1;

  /** which of an admin's powers are on, said at the top of the screen for as long as any is ('' for none) */
  setPowers(text: string) {
    let n = this.root.querySelector('.hud-powers') as HTMLElement | null;
    if (!n) this.root.appendChild((n = Object.assign(document.createElement('div'), { className: 'hud-powers' })));
    n.textContent = text;
    this.toggle(n, 'show', !!text);
  }

  /**
   * An admin whose death leaves nothing they carried (void inventory): a small mark by the vitals for as long as the
   * server says it is on. The owner, 2026-10-26, of it put on again by a restart with nothing to show it: "the ui needs
   * to reflect that though".
   */
  setVoid(on: boolean) {
    let n = this.root.querySelector('.hud-void') as HTMLElement | null;
    if (!n && !on) return;
    if (!n) {
      n = Object.assign(document.createElement('div'), { className: 'hud-void', textContent: 'VOID INV' });
      n.title = 'Void inventory is on: when you die, nothing you carry is left on your body. /voidinv off, and you leave it as anybody does.';
      this.root.appendChild(n);
    }
    this.toggle(n, 'show', on);
  }

  /** the box is asking for the admin password (see the Enter key, above) */
  passMode = false;
  /** the admin password, typed: the game sends it to the server */
  onPass: (pw: string) => void = () => {};
  /** whether the death screen may carry an ad (ZONA's only: set by the game) */
  adsHere: () => boolean = () => false;
  adTried = false;
  deadAd = false;

  /** connection line under the frame counter */
  setNet(text: string) {
    this.netText = text;
  }
  netText = '';

  /** kill feed / server messages, top right */
  feed(text: string, mine = false) {
    const n = document.createElement('div');
    n.className = 'feed' + (mine ? ' mine' : '');
    n.textContent = text;
    this.el.feed.appendChild(n);
    setTimeout(() => n.classList.add('out'), 6500);
    setTimeout(() => n.remove(), 7300);
    while (this.el.feed.children.length > 6) this.el.feed.firstChild?.remove();
  }

  /**
   * The leaderboard under the map: the five at the top, this player's own line picked out,
   * and added underneath when they are further down. Null takes it away (playing alone).
   * @param rows [name, kills, tags cashed in], best first
   * @param me where this player stands in the whole list (-1 = not on it)
   * @param mine their own kills and tags
   */
  setBoard(rows: [string, number, number, 1?][] | null, me = -1, mine: [number, number] = [0, 0], name = '') {
    const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
    if (!rows) return this.set('board', this.el.board, '', 'html');
    // (a VIP's tag in purple before their name, as in chat: the store's)
    const row = (n: number, r: [string, number, number, 1?], own: boolean) => `<div class="lb-row${own ? ' me' : ''}"><i>${n}</i><span>${r[3] ? '<em class="vip-tag">VIP</em>' : ''}${esc(r[0])}</span><b>${r[1]}</b><b>${r[2]}</b></div>`;
    let html = `<div class="lb-head"><span>Leaderboard</span><b title="kills">Kills</b><b title="tags cashed in">Tags</b></div>`;
    html += rows.length ? rows.map((r, i) => row(i + 1, r, i === me)).join('') : `<div class="lb-none">No kills or tags yet</div>`;
    if (me >= rows.length) html += `<div class="lb-gap"></div>` + row(me + 1, [name || 'You', mine[0], mine[1]], true);
    this.set('board', this.el.board, html, 'html');
  }

  /** other players' dog tags being carried, each with the time left until it is cashed in */
  setTags(list: { name: string; clock: string }[]) {
    const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
    this.set('tags', this.el.tags, list.map((t) => `<div class="tag-row"><i></i><span>${esc(t.name)}</span><b>${t.clock}</b></div>`).join(''), 'html');
  }

  /** flash an arc on the side the hit came from (angle relative to where you are looking) */
  hitFrom(angle: number) {
    const a = this.el.hitdir;
    a.style.transform = `translate(-50%, -50%) rotate(${angle}rad)`;
    a.classList.remove('show');
    void a.offsetWidth;
    a.classList.add('show');
  }

  /** the connection is gone: nothing more can happen until the page reloads */
  fatal(reason: string) {
    (this.root.querySelector('.fatal-sub') as HTMLElement).textContent = reason;
    this.toggle(this.el.fatal, 'show', true);
    this.toggle(this.el.start, 'show', false);
  }

  startClicked: () => void = () => {};

  /**
   * The click that starts a game, or goes back into one. Before a game it is the button and
   * nothing else (a stray click on the way in should not take the mouse); from the pause it is
   * the button or anywhere on the picture behind the menu, as it always was. Either way it is
   * the same click that captures the mouse.
   */
  onStart(cb: () => void) {
    this.startClicked = cb;
    this.el.start.onclick = (e) => {
      const t = e.target as HTMLElement;
      const paused = this.el.start.classList.contains('paused');
      const bare = t === this.el.start || t.classList.contains('sm-main') || t.classList.contains('sm-hero') || t.classList.contains('sm-cut');
      if (!t.closest('.start-btn') && !(paused && bare)) return;
      if (this.el.start.classList.contains('busy')) return;
      e.preventDefault();
      if (!paused) reportPlay('zona');
      cb();
    };
  }

  onRespawn(cb: () => void) {
    // the Disconnected screen's Reconnect button shares the style: pick the one on the death screen
    (this.root.querySelector('.hud-dead .dead-btn') as HTMLButtonElement).onclick = cb;
  }

  /**
   * Standing, crouched or lying down, in the corner with the mouse's helpers: the figure of how the player is (the
   * owner, 2026-10-20: "can we get crouched and standing and prone icons to show in the bottom left so the user knows
   * when theyre crouched"; and of three figures with a word, lit yellow: "we can just show the icon, doesnt need to be
   * yellow, can be a bit larger so its visable. bottom left like the mouse helpers").
   */
  setStance(st: Stance | null) {
    if (st === this.stanceNow) return;
    const e = this.el.stance;
    this.stanceNow = st;
    this.toggle(e, 'show', !!st);
    if (!st) return;
    const [, word, svg] = STANCES.find(([k]) => k === st)!;
    e.innerHTML = `<svg viewBox="0 0 24 24" role="img" aria-label="${word}">${svg}</svg>`;
  }
}

// The methods that live in hud/ (see each file there): TypeScript is told of them here, and they are put back on
// the class as it had them, not enumerable. (Cut out on 2026-12-27 so that hud.ts can be read in pieces.)
type Methods<T> = { [K in keyof T]: T[K] extends (this: HUD, ...a: infer A) => infer R ? (...a: A) => R : never };
export interface HUD {
  showStart: Methods<typeof frontMethods>['showStart'];
  deploy: Methods<typeof frontMethods>['deploy'];
  settingsInto: Methods<typeof frontMethods>['settingsInto'];
  howTo: Methods<typeof frontMethods>['howTo'];
  refused: Methods<typeof frontMethods>['refused'];
  sheet: Methods<typeof frontMethods>['sheet'];
  menuScene: Methods<typeof frontMethods>['menuScene'];
  mountNews: Methods<typeof frontMethods>['mountNews'];
  entrance: Methods<typeof frontMethods>['entrance'];
  setMenuMap: Methods<typeof frontMethods>['setMenuMap'];
  mapTips: Methods<typeof frontMethods>['mapTips'];
  setName: Methods<typeof frontMethods>['setName'];
  pinName: Methods<typeof frontMethods>['pinName'];
  nameValue: Methods<typeof frontMethods>['nameValue'];
  voice: Methods<typeof frontMethods>['voice'];
  setOffline: Methods<typeof frontMethods>['setOffline'];
  setOnline: Methods<typeof frontMethods>['setOnline'];
  setStartOnline: Methods<typeof frontMethods>['setStartOnline'];
  setQueue: Methods<typeof frontMethods>['setQueue'];
  onHotbar: Methods<typeof settingsMethods>['onHotbar'];
  onControls: Methods<typeof settingsMethods>['onControls'];
  setKeys: Methods<typeof settingsMethods>['setKeys'];
  renderKeys: Methods<typeof settingsMethods>['renderKeys'];
  bindGraphics: Methods<typeof settingsMethods>['bindGraphics'];
  accountPane: Methods<typeof settingsMethods>['accountPane'];
  onAccount: Methods<typeof settingsMethods>['onAccount'];
  setGraphic: Methods<typeof settingsMethods>['setGraphic'];
  onSound: Methods<typeof settingsMethods>['onSound'];
  setTab: Methods<typeof settingsMethods>['setTab'];
  renderGraphics: Methods<typeof settingsMethods>['renderGraphics'];
  onChat: Methods<typeof chatMethods>['onChat'];
  setChannel: Methods<typeof chatMethods>['setChannel'];
  openChat: Methods<typeof chatMethods>['openChat'];
  closeChat: Methods<typeof chatMethods>['closeChat'];
  suggest: Methods<typeof chatMethods>['suggest'];
  take: Methods<typeof chatMethods>['take'];
  showOffer: Methods<typeof chatMethods>['showOffer'];
  chatLine: Methods<typeof chatMethods>['chatLine'];
  translated: Methods<typeof chatMethods>['translated'];
  chatLate: Methods<typeof chatMethods>['chatLate'];
  update: Methods<typeof eachFrameMethods>['update'];
}
for (const part of [frontMethods, settingsMethods, chatMethods, eachFrameMethods]) {
  for (const [name, d] of Object.entries(Object.getOwnPropertyDescriptors(part))) Object.defineProperty(HUD.prototype, name, { ...d, enumerable: false });
}
