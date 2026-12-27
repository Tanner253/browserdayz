// The site's own pages while the Arena and the battle royale are put away (src/core/arcade.ts): what they say of the two,
// their links to them and the two pages that are about nothing else, taken out of what is built. The files in public/
// are as they were, so that the one word there brings all of it back.
import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { ARCADE } from '../src/core/arcade';

/** the pages about the battle royale alone: whoever comes to one is sent to the game */
const PAGES = ['browser-battle-royale', 'games-like-pubg'];

const SAID: [RegExp | string, string][] = [
  // links to the two, in the lists of links and by themselves
  [/ · <a href="\/(browser-battle-royale|games-like-pubg)\/">[^<]*<\/a>/g, ''],
  [/<a (class="alt" )?href="\/(browser-battle-royale\/|games-like-pubg\/|battleroyale|arena)">[^<]*<\/a>/g, ''],
  // index.html
  [' · PvP Survival &amp; Battle Royale</title>', ' · PvP Survival</title>'],
  [' · PvP survival &amp; battle royale" />', ' · PvP survival" />'],
  [' Battle Royale and Arena too.', ''],
  [' Battle Royale and Arena modes."', '"'],
  ['"First-person shooter","Survival","Battle royale"', '"First-person shooter","Survival"'],
  [' · the infected · battle royale</div>', ' · the infected</div>'],
  // public/free-fps-games
  ['open-world PvP survival, Battle Royale and Arena modes, real gunplay', 'open-world PvP survival, real gunplay'],
  ['Open-world PvP survival, Battle Royale and Arena. No download.', 'Open-world PvP survival. No download.'],
  ['A first-person PvP shooter with three modes: ZONA, an open-world survival game in the spirit of DayZ; Battle Royale, with a plane, parachutes and a closing circle; and Arena, quick fights with set loadouts.', 'A first-person PvP shooter: an open-world survival game in the spirit of DayZ.'],
  ['A first-person PvP shooter with three modes: open-world survival, Battle Royale and Arena.', 'A first-person PvP shooter: open-world survival in the spirit of DayZ.'],
  ['Yes. Battle Royale has duos and squads, and in ZONA you can team up with other players.', 'Yes. In ZONA you can team up with other players.'],
  [/\n *<div class="card"><h3>(Battle Royale|Arena)<\/h3>.*<\/div>/g, ''],
];
const without = (html: string) => SAID.reduce((s, [a, b]) => (typeof a === 'string' ? s.split(a).join(b) : s.replace(a, b)), html);

export function oneGame(): Plugin | false {
  let out = 'dist';
  if (ARCADE) return false;
  return {
    name: 'one-game',
    configResolved: (c) => void (out = path.resolve(c.root, c.build.outDir)),
    transformIndexHtml: without,
    closeBundle() {
      if (!fs.existsSync(path.join(out, 'sitemap.xml'))) return;
      for (const d of fs.readdirSync(out, { withFileTypes: true })) {
        const file = path.join(out, d.name, 'index.html');
        // (the changelog is what happened, and stays as it was written)
        if (!d.isDirectory() || d.name === 'changelog' || !fs.existsSync(file)) continue;
        fs.writeFileSync(file, PAGES.includes(d.name) ? '<!doctype html><meta charset="utf-8"><title>ZONA</title><meta name="robots" content="noindex"><link rel="canonical" href="https://www.zonapvp.fun/"><meta http-equiv="refresh" content="0;url=/">\n' : without(fs.readFileSync(file, 'utf8')));
      }
      const map = path.join(out, 'sitemap.xml');
      fs.writeFileSync(map, fs.readFileSync(map, 'utf8').split('\n').filter((l) => !PAGES.some((p) => l.includes(`/${p}/`))).join('\n'));
    },
  };
}
