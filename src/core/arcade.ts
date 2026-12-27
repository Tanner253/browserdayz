/**
 * The Arena and the battle royale, put away for now (the owner, 2026-12-27: "we can remove arena and battle royale from
 * the game for now but we might bring them back in the future"). This one word brings both back: their doors, menus,
 * links and addresses. While it is false nothing of theirs is fetched or built (their code is in files of its own,
 * asked for only under this word), and their addresses are the Zone's. No server is told: what is said over the line
 * is as it was. (Read by vite.config.ts too, for the pages and the links of the site.)
 */
export const ARCADE = false;

export type Mode = 'zona' | 'arena' | 'br';

/** what an address says of a match, all of it the two modes' */
const THEIRS = ['mode', 'wager', 'size', 'kills', 'loadout', 'stake', 'watch', 'go', 'arena'];

/** this page's game, by its address: /arena or a wager is the Arena, /zona or any switch on the address is the Zone (development and test pages), and the bare site asks (null) */
export function modeOf(wager: boolean): Mode | null {
  if (!ARCADE) return 'zona';
  const path = location.pathname.replace(/\/+$/, '');
  if (new URLSearchParams(location.search).get('wager') === 'br' || path === '/battleroyale' || path === '/br') return 'br';
  if (wager || path === '/arena') return 'arena';
  if (path === '/zona' || location.search.length > 1) return 'zona';
  return null;
}

/** The address of a page that came for one of the two, or for the bare site, made the Zone's, with whatever else it said kept. */
export function zoneAddress() {
  const q = new URLSearchParams(location.search);
  for (const k of THEIRS) q.delete(k);
  const s = q.toString();
  history.replaceState(null, '', `/zona${s ? `?${s}` : ''}${location.hash}`);
}

/** whether this page is in the battle royale (its address: `?wager=br`, the arena's door with the battle royale's word) */
export const brPage = () => ARCADE && new URLSearchParams(location.search).get('wager') === 'br';

/**
 * How a page already built goes to another game as it is (src/game/modes.ts, set once the page is up): `to` a game,
 * `br` the battle royale on a map with its address said (a lobby to go straight into). Unset, a page is loaded.
 */
export const doorGo: { to: ((m: Mode) => void) | null; br: ((map: number, search: string) => void) | null } = { to: null, br: null };
