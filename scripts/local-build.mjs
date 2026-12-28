// node scripts/local-build.mjs     the built game the local server gives out (dist, port 8080), for the owner to test, with the F9 notes in it
// Built beside the one being played, started in a hidden Chrome as a player starts it, and only put in its place when it has
// come to its menu (2026-12-27: a copy given out untried left the owner at the loading screen, in the middle of testing).
// The files of the build before are left lying for a page that is open. The live site is built on its own host, without VITE_PINS.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';

const vite = 'node_modules/vite/bin/vite.js', next = 'dist-next', t = Date.now(), secs = () => Math.round((Date.now() - t) / 1000);
const r = spawnSync(process.execPath, [vite, 'build', '--outDir', next, '--emptyOutDir'], { env: { ...process.env, VITE_PINS: '1' }, stdio: ['ignore', 'ignore', 'inherit'] });
if (r.status) { console.log(`the build failed (${r.status}): what is on 8080 is as it was`); process.exit(1); }
console.log(`built in ${secs()} s, now started once`);
const see = spawn(process.execPath, [vite, 'preview', '--outDir', next, '--port', '5191', '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore' });
const tried = spawnSync(process.execPath, ['scripts/starts.mjs', 'http://127.0.0.1:5191/zona?server=http://127.0.0.1:9'], { encoding: 'utf8', timeout: 150000 });
see.kill();
console.log((tried.stdout ?? '').trim());
if (tried.status) { console.log('it does not start: what is on 8080 is as it was'); process.exit(1); }
fs.cpSync(`${next}/assets`, 'dist/assets', { recursive: true });
fs.cpSync(next, 'dist', { recursive: true });
console.log(`on 8080 after ${secs()} s: a reload shows it`);
