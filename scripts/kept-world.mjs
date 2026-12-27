// THE MAP, MADE ONCE FOR A RUN OF TESTS (2026-12-27). Seventy tests make the map, and so does every server that sixty of
// them start, some of them five: the same 25 seconds of the processor each time, most of what the suite cost. The two
// test runners make it once (`keepWorld`) and every process under them is handed a copy of its own in a tenth of a
// second (`generateWorld` in src/world/worldgen/generate.ts asks for one first). It is kept under the hash of every
// file the map is made from, so a change to any of them makes it again. Only the runners say where it is: a test run
// by itself, fingerprint.ts, the dev server and the live one all make the map, as ever.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import v8 from 'node:v8';

// (loaded ahead of everything in each process of the run: NODE_OPTIONS, below)
const kept = process.env.ZONA_KEPT_WORLD;
if (kept) globalThis.zonaKeptWorld = () => {
  // (V8's own words, not v8.deserialize's: that one gives every grid back as a window on one shared buffer)
  const d = new v8.Deserializer(fs.readFileSync(kept));
  d.readHeader();
  return d.readValue();
};

/** makes the map if this tree's is not kept yet, and has every process started from here on given it */
export async function keepWorld() {
  const { ROOT, closure } = await import('./reads.mjs');
  const h = createHash('sha1');
  for (const f of [...closure('src/world/worldgen/generate.ts')].sort()) h.update(f).update(fs.readFileSync(path.join(ROOT, f)));
  const dir = path.join(ROOT, 'node_modules', '.cache', 'zona-worlds'), file = path.join(dir, `${h.digest('hex').slice(0, 16)}.bin`);
  if (!fs.existsSync(file)) {
    const t0 = Date.now();
    fs.mkdirSync(dir, { recursive: true });
    const part = `${file}.${process.pid}`;
    execFileSync(process.execPath, [path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs'), path.join(ROOT, 'scripts', 'kept-world.make.ts'), part], { cwd: ROOT, stdio: 'inherit' });
    fs.renameSync(part, file);
    console.log(`the map made once for these tests: ${Math.round((Date.now() - t0) / 1000)} s`);
    // (every copy of the repo keeps its maps here, 33 MB each: the eight last used are enough)
    const old = fs.readdirSync(dir).map((f) => path.join(dir, f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs).slice(8);
    for (const f of old) fs.rmSync(f, { force: true });
  } else fs.utimesSync(file, new Date(), new Date());
  process.env.ZONA_KEPT_WORLD = file;
  process.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ''} --import ${pathToFileURL(import.meta.filename)}`.trim();
}
