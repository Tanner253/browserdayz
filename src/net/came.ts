// Tells the game server how far this visitor has got (server/came.ts): a step's name and, for the menu, how long the start
// took. Nothing of theirs goes with it. Once a page for each; built sites only, so that this machine's own runs count nobody.
import { remoteServer } from './client';

const told = new Set<string>();

export function came(step: 'page' | 'menu' | 'play' | 'world' | 'stay', secs = 0) {
  if (!import.meta.env?.PROD || told.has(step)) return;
  told.add(step);
  // (asked for as a plain page is, and its answer not read: no leave to ask it first is needed)
  fetch(`${remoteServer() ?? ''}/came?step=${step}${secs ? `&secs=${Math.round(secs)}` : ''}`, { mode: 'no-cors', keepalive: true, cache: 'no-store' }).catch(() => {});
}
