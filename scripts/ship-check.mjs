// node scripts/ship-check.mjs [what is live, a commit: main]     WHAT THIS CHANGE NEEDS BEFORE IT IS RELEASED (2026-12-27).
// Nobody has to remember it: PROTOCOL, WORLD_REV, LOOT_REV, the server's walls baked again, a computer's copies of
// the models, `main` merged in, the restart note, the changelog. Each is worked out from what changed since the commit
// and, for the map, from both maps made and held side by side (the live one's prints are kept: the first run of a
// release takes a minute, the next a few seconds). It changes nothing, asks nothing of the live site or server, and
// exits 1 while something is a MUST. LOOK is for a person to judge.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { keepWorld } from './kept-world.mjs';
import { ROOT, closure } from './reads.mjs';

const live = process.argv[2] ?? 'main';
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 }).trim();
const lines = (s) => s.split('\n').filter(Boolean);
const was = (f) => { try { return execFileSync('git', ['show', `${live}:${f}`], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 28 }); } catch { return ''; } };
const is = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const number = (text, name) => Number(new RegExp(`${name} = (\\d+)`).exec(text)?.[1]);
const changed = lines(git('diff', '--name-only', live)), touches = (...of) => changed.filter((f) => of.some((o) => f === o || f.startsWith(`${o}/`)));
const some = (list) => `${list.slice(0, 4).join(', ')}${list.length > 4 ? ` and ${list.length - 4} more` : ''}`;

let musts = 0;
const say = (how, what) => { if (how === 'MUST') musts++; console.log(`${how.padEnd(5)} ${what}`); };
/** a number that has to go up with something */
const raised = (name, file, need, why) => {
  const [a, b] = [number(was(file), name), number(is(file), name)];
  if (b > a) say('ok', `${name} ${a} -> ${b}`);
  else if (need) say(need, `${name} is still ${b} (${file}): ${why}`);
  else say('ok', `${name} ${b}: nothing it answers for has changed`);
};

console.log(`${changed.length} files changed since ${live} (${git('rev-parse', '--short', live)})\n`);

// ---- the tree itself
const loose = lines(git('status', '--porcelain', '--untracked-files=no'));
say(loose.length ? 'MUST' : 'ok', loose.length ? `${loose.length} files not committed: what goes out is what is committed` : 'everything is committed');
let holds = true;
try { git('merge-base', '--is-ancestor', live, 'HEAD'); } catch { holds = false; }
say(holds ? 'ok' : 'MUST', holds ? `${live} is in this branch` : `${live} is not in this branch: git merge ${live}`);

// ---- which halves go out (the same paths as deploy.mjs and the server's host)
const server = touches('server', 'src/sim', 'src/world', 'src/net', 'src/core', 'package.json', 'package-lock.json', 'render.yaml');
say('ok', server.length ? `the game server restarts: ${some(server)}` : 'the site alone: the game server is left running');

// ---- what the two say to each other: the protocol's own words, comments and spaces left out
const words = (t) => t.replace(/\/\*[\s\S]*?\*\/|(^|[^:'"`])\/\/[^\n]*/g, '$1').replace(/PROTOCOL = \d+/, '').replace(/\s+/g, '');
raised('PROTOCOL', 'src/net/protocol.ts', words(was('src/net/protocol.ts')) !== words(is('src/net/protocol.ts')) && 'LOOK', 'its words have changed: raise it if a page of the old release and a server of the new one would misunderstand each other');

// ---- the map, both of them
await keepWorld();
const tsx = path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs'), kept = path.join(ROOT, 'node_modules', '.cache', 'zona-worlds');
const print = (dir, env = process.env) => JSON.parse(/^PRINT (.*)$/m.exec(execFileSync(process.execPath, [tsx, 'scripts/ship-check.world.ts'], { cwd: dir, encoding: 'utf8', env, maxBuffer: 1 << 26 }))[1]);
function livePrint() {
  // (named after what is asked of it as well: a question more, and it is asked again)
  const asked = createHash('sha1').update(fs.readFileSync(path.join(ROOT, 'scripts', 'ship-check.world.ts'))).digest('hex').slice(0, 6), at = path.join(kept, `live-${git('rev-parse', live)}-${asked}.json`);
  if (fs.existsSync(at)) return JSON.parse(fs.readFileSync(at, 'utf8'));
  // (the live tree's sources unpacked beside this one's node_modules, as stash-guard.ts does, and taken away after)
  const dir = path.join(ROOT, '.stash-base-ship');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const tar = execFileSync('git', ['archive', '--format=tar', live, 'src', 'server', 'api', 'package.json', 'tsconfig.json', 'public/assets/manifest.json'], { cwd: ROOT, maxBuffer: 1 << 29 });
  execFileSync('tar', ['-x', '-f', '-'], { cwd: dir, input: tar });
  fs.mkdirSync(path.join(dir, 'scripts'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'scripts', 'ship-check.world.ts'), path.join(dir, 'scripts', 'ship-check.world.ts'));
  try {
    const { ZONA_KEPT_WORLD: _, ...env } = process.env; // (its own map, never this tree's)
    const p = print(dir, env);
    fs.writeFileSync(at, JSON.stringify(p));
    return p;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const madeOf = [...closure('server/world.ts')].filter((f) => changed.includes(f)), old = madeOf.length || changed.includes('public/assets/manifest.json') ? livePrint() : null, now = old && print(ROOT);
const other = (k) => !!old && old[k] !== now[k];
/** which of a list's places moved, how far, and in what (they are held one by one: an order that changed is a change) */
function moved(k) {
  if (!old) return '';
  const [a, b] = [old[k], now[k]], by = {};
  let far = 0, n = 0;
  if (a.length !== b.length) return `${a.length} -> ${b.length}`;
  a.forEach((p, i) => {
    const q = b[i], d = Math.hypot(p[1] - q[1], p[2] - q[2], p[3] - q[3]);
    if (p[0] === q[0] && !d) return;
    n++;
    far = Math.max(far, d);
    const at = p[0].replace(/_\d+$/, '');
    by[at] = (by[at] ?? 0) + 1;
  });
  return n ? `${n} of ${a.length} moved, up to ${far.toFixed(1)} m (${Object.entries(by).sort((x, y) => y[1] - x[1]).slice(0, 9).map(([t, c]) => `${t} ${c}`).join(', ')})` : '';
}
const loot = moved('loot'), searched = moved('searched'), ground = other('ground');
/** the lists that are kept by number, or stood by where the rocks are: what changed in each, and whether a number now means another thing */
const lists = Object.entries(old?.lists ?? {}).map(([k, a]) => ({ k, a: a.length, b: now.lists[k].length, n: a.filter((v, i) => v !== now.lists[k][i]).length })).filter((l) => l.n || l.a !== l.b);
const what = [loot && `places for loot: ${loot}`, searched && `things searched: ${searched}`, ground && 'the ground', other('buildings') && 'where buildings stand', other('things') && 'rocks, props, walls or towns', ...lists.map((l) => `${l.k}: ${l.n ? `${l.n} of ${l.a} are others` : `the ${l.a} there were as they were`}${l.b > l.a ? `, ${l.b - l.a} more` : l.b < l.a ? `, ${l.a - l.b} gone` : ''}`)].filter(Boolean);
say(what.length ? 'LOOK' : 'ok', what.length ? `the map is another. ${what.join('; ')}. npx tsx scripts/stash-guard.ts <stashes.json> says whether a player's stash is touched` : 'the map is the live one');
// (a house redrawn inside, its buildings and the ground where they were, needs neither number: what was kept in it is laid
// at the new places and clear of the new walls by itself, server/replan.ts, and what is searched is known by where it stands,
// so more of it renumbers nothing. Places for loot counted otherwise do need them, and so does the ground)
const count = old && (old.loot.length !== now.loot.length || old.loot.some((p, i) => p[0] !== now.loot[i][0])), again = ground || other('buildings') || count;
// (raising it alone sets everybody down afresh at the map's edge: the owner asked on 2026-10-19 for no such resets)
raised('WORLD_REV', 'server/index.ts', again && 'MUST', 'raised, the world\'s loot is laid again. Give the old number its line in REMADE (server/keep.ts), only where somebody kept could now stand in a wall: with no line everybody is set down afresh. The owner is told either way');
raised('LOOT_REV', 'src/game/game.ts', again && 'MUST', 'a game kept in a browser has its loot by place too');

// ---- the server's walls: held by the server to a print of where the buildings stand and of their plans, asked here as it
// asks. What is built round a plan (a stair's ramp, a rock, a town's wall) is in no print: said when its files changed since
const file = gunzipSync(fs.readFileSync(path.join(ROOT, 'server/solids.bin.gz'))), of = JSON.parse(file.toString('utf8', 12, 12 + file.readUInt32LE(8))).print;
const mine = (now ?? print(ROOT)).walls, baked = git('log', '-1', '--format=%h', '--', 'server/solids.bin.gz'), bake = 'node scripts/solid-bake.mjs (dev page up)';
const since = lines(git('diff', '--name-only', baked)).filter((f) => /^src\/world\/|^src\/core\/physics|^src\/sim\/(castle|ruins|towns|posts|basements|bridge|pass|cave|bunker|train)/.test(f));
if (of !== mine) say('MUST', `the server's walls are another map's (baked ${of}, this one ${mine}), and it goes without any: ${bake}`);
else say(since.length ? 'LOOK' : 'ok', since.length ? `the server's walls were baked at ${baked}; since then ${some(since)} changed: if anything solid is another shape or in another place, ${bake}` : 'the server\'s walls are of this map');

// ---- a computer's copies of the models
try { execFileSync(process.execPath, [tsx, 'test/lean.test.ts'], { cwd: ROOT, stdio: 'pipe' }); say('ok', 'the lean copies are of the models as they are'); }
catch (e) { say('MUST', /copies made from older files[^\n]{0,200}/.exec(String(e.stderr))?.[0] ?? 'the lean copies are behind: node scripts/lean.mjs'); }

// ---- the small copies a start comes with
try { execFileSync(process.execPath, [tsx, 'test/first-pictures.test.ts'], { cwd: ROOT, stdio: 'pipe' }); say('ok', 'the small copies are of the walls\' and the ground\'s pictures as they are'); }
catch (e) { say('MUST', /small copies behind their pictures[^\n]{0,200}/.exec(String(e.stderr))?.[0] ?? 'the small copies are behind: node scripts/first-pictures.mjs'); }

// ---- what players are told
const fresh = (f, how, words) => say(changed.includes(f) ? 'ok' : how, `${words}${changed.includes(f) ? '' : ` (${f} is the live one's)`}`);
if (server.length) fresh('server/restart-note.json', 'MUST', 'the note players read as the server restarts');
// (cut at 120 letters by the server, and deploy.mjs stops at a longer one: said here, before the owner is asked)
if (server.length) {
  const n = String(JSON.parse(fs.readFileSync('server/restart-note.json', 'utf8')).why ?? '').length;
  say(n <= 120 ? 'ok' : 'MUST', `that note is ${n} letters of the 120 shown`);
}
fresh('public/changelog/index.html', 'LOOK', 'a changelog entry, with pictures');

console.log(`\n${musts ? `${musts} to do before a release` : 'nothing more is needed'}. The rest by hand: node scripts/typecheck.mjs, node scripts/test-all.mjs, the owner's own test of the build.`);
process.exit(musts ? 1 : 0);
