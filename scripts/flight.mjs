// How smooth the game is, measured over the whole map with one command (the owner, 2026-12-28: "youll need to fly the
// whole map, and make sure the pc is not busy with other things when measuring to get a fair read").
//
//   node scripts/flight.mjs                    all of it: the start, the flight at full, the flight as a laptop gets it
//   node scripts/flight.mjs full|laptop|load   one of them (several may be named)
//   node scripts/flight.mjs proof [load]       that the tool works: two short lanes and two places, small; no figures to go by
//   node scripts/flight.mjs read <folder>      a run's report written again
//   node scripts/flight.mjs compare <a> <b>    two runs of one flight, place by place, before and after
//   --out <folder>  --places Kamenka,Pokrov  (those alone, no flight)   --keep (the builds as they are)   --anyway (a busy PC too)
//
// Flown in a build as players get it but for its names being kept, at a helicopter's 45 m/s in lanes 310 m apart, then along
// the road through every place at 14 m/s. The way is by the clock, so two runs see the same at the same moment. Out come
// report.txt, long-frames.txt (why each frame over 25 ms was) and map.png, in progress/flight/<when>/.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { openChrome, quiet, serve, sleep, watch } from './flight/chrome.mjs';
import { compare, KEY, read, regions } from './flight/read.mjs';
import { starts } from './flight/load.mjs';

const args = process.argv.slice(2), opt = (n) => { const i = args.indexOf('--' + n); return i < 0 ? '' : args.splice(i, 2)[1]; }, flag = (n) => { const i = args.indexOf('--' + n); return i >= 0 && !!args.splice(i, 1); };
const OUT = opt('out'), ONLY = opt('places'), KEEP = flag('keep'), ANYWAY = flag('anyway');
if (args[0] === 'read') { console.log(read(args[1])); process.exit(0); }
if (args[0] === 'compare') { console.log(compare(args[1], args[2])); process.exit(0); }
const proof = args[0] === 'proof', what = proof ? (args[1] ? args.slice(1) : ['load', 'proof']) : args.length ? args : ['load', 'full', 'laptop'];

const FULL = { scale: 1, msaa: 4, ao: 'full', shadows: 'high', foliage: 'high' }, FRESH = { scale: 0.75, msaa: 2, ao: 'off', shadows: 'low', foliage: 'medium' };
const LOOKS = { full: { w: 2560, h: 1440, gfx: FULL }, laptop: { w: 1920, h: 1080, gfx: FRESH }, proof: { w: 960, h: 540, gfx: FRESH } };
/** the places gone through, by the map's own names for them, west to east */
const PLACES = ['Peski', 'Bereg', 'Mys', 'Kalat', 'Aerodrom', "Kar'yer", 'Blokpost', 'Karavan', 'Zavod', 'Stolovaya', 'Rudnik', 'Rudnogorsk', 'Zastava', 'Mokroye', 'Pokrov', 'Gorodok', 'Ozerki', 'Lipki', 'Priozerny', 'Chemical Works', 'Army Camp', 'Military Checkpoint', 'Zelenaya Dolina', 'Kolkhoz Yard', 'Quarry Dacha', 'Logging Camp', 'Orlinoye', 'Kamenka'];

const root = path.resolve(import.meta.dirname, '..');
process.chdir(root);
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
const build = (dir, more) => {
  if (KEEP && fs.existsSync(path.join(dir, 'index.html'))) return;
  console.log(`building ${dir}`);
  const r = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', dir, '--emptyOutDir', ...more], { env: { ...process.env, VITE_CACHE: process.env.VITE_CACHE ?? '.vite-flight' }, stdio: ['ignore', 'ignore', 'pipe'], encoding: 'utf8' });
  if (r.status) throw new Error('the build failed: ' + r.stderr.slice(-600));
};
const when = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-'), out = path.resolve(OUT || `progress/flight/${when}`);
fs.mkdirSync(out, { recursive: true });
if (what.some((n) => LOOKS[n])) build('dist-fly', ['--minify', 'false']);
if (what.includes('load')) build('dist-next', []);

// (the card with nobody beside it for a run that measures; a proof only waits its turn)
if (!proof) process.env.PLAY_ALONE = '1';
const { takeCard } = await import('./card-lock.mjs');
await takeCard('the flight over the map');

async function fly(name) {
  const L = LOOKS[name], dir = path.join(out, name);
  fs.mkdirSync(dir, { recursive: true });
  const asked = proof ? null : await quiet(ANYWAY ? 0 : 15);
  if (asked?.length && !ANYWAY) { console.log(`Not measured: ${asked.join('; ')}. (--anyway measures all the same.)`); process.exitCode = 2; return; }
  const srv = await serve('dist-fly', { open: true }), chrome = await openChrome(L);
  try {
    await chrome.before(`localStorage.setItem('zona.gfx', ${JSON.stringify(JSON.stringify({ ...L.gfx, fpsLimit: 0, volume: 1, draw: 800, grass: true }))}); localStorage.setItem('zona.gfx.round', '99');`);
    await chrome.ask('Page.navigate', { url: `http://127.0.0.1:${srv.port}/zona?server=http://127.0.0.1:9&weather=clear` });
    for (let i = 0; !(await chrome.run(`!!window.__flight?.hud && !!document.querySelector('#loading.done')`).catch(() => false)); i++) { if (i > 600) throw new Error('the game did not come up'); await sleep(300); }
    await chrome.run(fs.readFileSync(new URL('./flight/page.js', import.meta.url), 'utf8') + '\n0');
    const D = await chrome.run('F.ready()', true);
    if (!D.started || D.paused) throw new Error('the game did not begin: ' + JSON.stringify(D).slice(0, 200));
    const places = ONLY ? ONLY.split(',') : proof ? ['Kamenka', 'Zelenaya Dolina'] : PLACES, list = places.map((n) => D.places.find((p) => p.name === n)), lost = places.filter((_, i) => !list[i]);
    if (lost.length) throw new Error('no such place on the map: ' + lost.join(', '));
    const stop = watch(path.join(dir, 'card.csv'), chrome), marks = {};
    await chrome.ask('Profiler.enable');
    await chrome.ask('Profiler.setSamplingInterval', { interval: 1000 });
    const part = async (n, body) => {
      await chrome.ask('Profiler.start');
      // (its first sample came a whole second after it was asked for: a mark made before that is in no profile)
      await sleep(3000);
      marks[n] = await chrome.run('F.mark()');
      await chrome.run(body, true);
      const { profile } = await chrome.ask('Profiler.stop');
      if (!profile.nodes.some((x) => x.callFrame.functionName === 'flightMark')) throw new Error(`the profile of the ${n} part has not its mark in it: what it says could not be laid to a frame`);
      fs.writeFileSync(path.join(dir, `${n}.cpuprofile`), JSON.stringify(profile));
    };
    const t0 = Date.now(), said = (s) => console.log(`${name}: ${s}, ${((Date.now() - t0) / 60000).toFixed(1)} min`);
    if (!ONLY) { await part('flight', `F.flight(${proof})`); said('the map flown over'); }
    await part('low', `F.low(${JSON.stringify(list)})`);
    said(`${list.length} places gone through`);
    const pc = stop(), { rows, ...rest } = await chrome.run('F.data()');
    fs.writeFileSync(path.join(dir, 'frames.bin'), Buffer.from(rows, 'base64'));
    fs.writeFileSync(path.join(dir, 'files.json'), JSON.stringify(Object.fromEntries(fs.readdirSync('dist-fly/assets').filter((f) => f.endsWith('.js')).map((f) => [f, regions(`dist-fly/assets/${f}`)]))));
    fs.writeFileSync(path.join(dir, 'run.json'), JSON.stringify({ ...rest, ...D, marks, pc, asked, look: name, when, commit: `${git('rev-parse', '--short', 'HEAD')}${git('status', '--porcelain', '-uno') ? ' and changes not committed' : ''}`, errors: chrome.errors }));
    const { dots, ...size } = await chrome.run(`F.map(${JSON.stringify(D.places.filter((p) => PLACES.includes(p.name)))}, ${JSON.stringify(KEY)})`);
    fs.writeFileSync(path.join(dir, 'map.json'), JSON.stringify(size));
    fs.writeFileSync(path.join(dir, 'map.dots'), Buffer.from(dots, 'base64'));
  } finally { await chrome.close(); srv.close(); }
  console.log('\n' + read(dir) + `\n\n${dir}\n`);
}

for (const n of what) {
  if (n === 'load') {
    const asked = proof ? [] : await quiet(ANYWAY ? 0 : 15);
    if (asked.length && !ANYWAY) { console.log(`Not measured: ${asked.join('; ')}. (--anyway measures all the same.)`); process.exitCode = 2; break; }
    console.log('\n' + (await starts('dist-next', path.join(out, 'load'), 1920, 1080)) + '\n');
  }
  if (LOOKS[n]) await fly(n);
  else if (n !== 'load') throw new Error(`no such run: ${n}`);
}
process.exit();
