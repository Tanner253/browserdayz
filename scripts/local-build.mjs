// node scripts/local-build.mjs     the built game the local server gives out (dist, port 8080), for the owner to test, with the F9 notes in it
// While somebody is playing there the files of the build before are left lying (2026-12-27: a rebuild took them away under the owner's
// open page); they see the new one when they load the page again. The live site is built on its own host, without VITE_PINS.
import { spawnSync } from 'node:child_process';

const on = await fetch('http://localhost:8080/healthz', { signal: AbortSignal.timeout(3000) }).then((r) => r.json()).then((h) => h.players ?? 0, () => 0);
const t = Date.now(), r = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', on ? '--emptyOutDir=false' : '--emptyOutDir'], { env: { ...process.env, VITE_PINS: '1' }, stdio: ['ignore', 'ignore', 'inherit'] });
console.log(r.status ? `the build failed (${r.status})` : `built in ${Math.round((Date.now() - t) / 1000)} s${on ? `; ${on} playing on 8080: a reload shows it` : ''}`);
process.exit(r.status ?? 1);
