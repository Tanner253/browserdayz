// The notes pinned in the game with F9 (src/dev/pins-zona.ts), kept in progress/pins:
//   node scripts/pins.mjs                       the open ones: what is wrong, where, its picture, the address of the same view
//   node scripts/pins.mjs look <number>         that view as the code draws it now: progress/pins/<number>-now.png (dev page up)
//   node scripts/pins.mjs done <number> <what was done>
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pinCommand, pinOf } from './pin-desk.mjs';

const dir = path.resolve('progress/pins'), words = process.argv.slice(2);
if (words[0] === 'look') {
  const p = pinOf(dir, words[1]), out = fs.mkdtempSync(path.join(os.tmpdir(), 'zona-pin-')), js = path.join(out, 'look.js');
  // (as it was drawn for whoever pinned it: their own settings, and three seconds for what is near to load)
  const said = /scale ([\d.]+), edges (\d), corners (\w+), shadows (\w+), foliage (\w+), grass (on|off), (\d+) m/.exec(p.about?.graphics ?? '');
  const gfx = said && JSON.stringify({ scale: +said[1], msaa: +said[2], ao: said[3], shadows: said[4], foliage: said[5], grass: said[6] === 'on', draw: +said[7] });
  fs.writeFileSync(js, "await T.join(); await T.wait(6000); await shot('now'); return JSON.stringify({ at: window.__game.s.r.camera.position.toArray().map((n) => +n.toFixed(2)), errors: T.errors.slice(0, 5) });");
  const [w, h] = p.size ?? [1600, 900], run = spawnSync(process.execPath, ['assets-src/_wf/me/play.mjs', js, out, String(w), String(h), p.url], { env: { ...process.env, PLAY_PRE: 'assets-src/_wf/me/still.js', PLAY_LIMIT: '170', PLAY_PORT: process.env.PLAY_PORT ?? '9361', ...(gfx ? { PLAY_GFX: gfx } : {}) }, encoding: 'utf8', timeout: 400000 });
  const shot = path.join(out, 'now.png');
  if (!fs.existsSync(shot)) { console.log((run.stdout ?? '').slice(-900), run.stderr?.slice(-400)); process.exit(1); }
  fs.copyFileSync(shot, path.join(dir, `${p.n}-now.png`));
  fs.rmSync(out, { recursive: true, force: true });
  console.log(`progress/pins/${p.n}-now.png, beside progress/pins/${p.n}.jpg: ${p.note}\n${/\{"out".*|\{"at".*/.exec(run.stdout ?? '')?.[0].slice(0, 300) ?? ''}`);
} else if (!pinCommand(dir, words)) { console.log('node scripts/pins.mjs [all | look <number> | done <number> <what was done>]'); process.exit(1); }
