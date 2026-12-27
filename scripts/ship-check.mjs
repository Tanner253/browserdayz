// node scripts/ship-check.mjs [what is live, a commit: main]     WHAT THIS CHANGE NEEDS BEFORE IT IS RELEASED (2026-12-27).
// Nobody has to remember it: PROTOCOL, WORLD_REV, LOOT_REV, the server's walls baked again, a computer's copies of
// the models, `main` merged in, the restart note, the changelog. Each is worked out from what changed since the commit
// and, for the map, from both maps made and held side by side (the live one's prints are kept: the first run of a
// release takes a minute, the next a few seconds). It changes nothing, asks nothing of the live site or server, and
// exits 1 while something is a MUST. LOOK is for a person to judge.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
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
  const at = path.join(kept, `live-${git('rev-parse', live)}.json`);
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
const loot = other('loot') || other('crates'), ground = other('ground');
const what = [loot && `places for loot (${old.lootN} -> ${now.lootN}, searched ${old.cratesN} -> ${now.cratesN})`, ground && 'the ground', other('buildings') && 'where buildings stand', other('things') && 'rocks, props, walls or towns'].filter(Boolean);
say(what.length ? 'LOOK' : 'ok', what.length ? `the map is another: ${what.join('; ')}. npx tsx scripts/stash-guard.ts <stashes.json> says whether a player's stash is touched` : 'the map is the live one, to the millimetre');
const why = `${loot ? 'the places for loot' : 'the ground'} changed. Raising it sets everybody down afresh at the map's edge with their gear: tell the owner first (they asked on 2026-10-19 for no resets)`;
raised('WORLD_REV', 'server/index.ts', (loot || ground) && 'MUST', why);
raised('LOOT_REV', 'src/game/game.ts', (loot || ground) && 'MUST', 'a game kept in a browser holds loot by its number');

// ---- the server's walls: their print is only of where the buildings stand, so what they are shaped by is asked too
const baked = git('log', '-1', '--format=%h', '--', 'server/solids.bin.gz');
const since = lines(git('diff', '--name-only', baked)).filter((f) => /^src\/world\/|^src\/core\/physics|^src\/sim\/(castle|ruins|towns|posts|basements|bridge|pass|cave|bunker|train)/.test(f));
say(what.length ? 'MUST' : since.length ? 'LOOK' : 'ok', what.length || since.length ? `the server's walls were baked at ${baked}; since then ${some(since)} changed: if anything solid is another shape or in another place, node scripts/solid-bake.mjs (dev page up)` : 'the server\'s walls are of this map');

// ---- a computer's copies of the models
try { execFileSync(process.execPath, [tsx, 'test/lean.test.ts'], { cwd: ROOT, stdio: 'pipe' }); say('ok', 'the lean copies are of the models as they are'); }
catch (e) { say('MUST', /copies made from older files[^\n]{0,200}/.exec(String(e.stderr))?.[0] ?? 'the lean copies are behind: node scripts/lean.mjs'); }

// ---- what players are told
const fresh = (f, how, words) => say(changed.includes(f) ? 'ok' : how, `${words}${changed.includes(f) ? '' : ` (${f} is the live one's)`}`);
if (server.length) fresh('server/restart-note.json', 'MUST', 'the note players read as the server restarts');
fresh('public/changelog/index.html', 'LOOK', 'a changelog entry, with pictures');

console.log(`\n${musts ? `${musts} to do before a release` : 'nothing more is needed'}. The rest by hand: node scripts/typecheck.mjs, node scripts/test-all.mjs, the owner's own test of the build.`);
process.exit(musts ? 1 : 0);
