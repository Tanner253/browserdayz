// One headless game on the graphics card at a time (the owner, 2026-10-18: "gpu and cpu load is a main bottleneck
// when running multiple lanes at same time"). Two lanes' Chromes on one card each run slower than one after the
// other, and the frame times they measure are false. play.mjs, film.mjs and stills.mjs wait here for whichever run
// holds the card; PLAY_GL=swiftshader runs (drawn by the processor) and PLAY_LOCK=0 do not wait.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const LOCK = path.join(os.tmpdir(), 'zona-card.lock');
// (the holder writes the lock again every minute; one not written for five is left by a run that was killed)
const BEAT_MS = 60_000, STALE_MS = 5 * 60_000;
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

/** waits until no other headless run holds the card, then holds it until this process ends */
export async function takeCard(label) {
  if (process.env.PLAY_LOCK === '0') return;
  // (PLAY_SLOTS=2: a run that only takes pictures may share the card with one other, 2026-12-27, several hands at work
  // on the look at once: whichever of the two places comes free first. Its frame times mean nothing; a run that measures
  // leaves it unset and waits for the first place, which is no promise that the second is empty.)
  // (PLAY_ALONE=1: a run that measures. It waits its turn with the others, then holds both places, so what it times is the game and no neighbour)
  const alone = process.env.PLAY_ALONE === '1';
  if (process.env.PLAY_SLOTS === '2' || alone) {
    // (in turn, by a ticket each: left to chance, one of six that waited stood there for ten minutes)
    const mine = path.join(LOCK + '.queue', `${Date.now()}-${process.pid}`);
    fs.mkdirSync(path.dirname(mine), { recursive: true });
    fs.writeFileSync(mine, label);
    const off = () => fs.rmSync(mine, { force: true });
    process.on('exit', off);
    for (let told = 0; ; ) {
      const line = fs.readdirSync(path.dirname(mine)).sort((a, b) => parseInt(a) - parseInt(b)).filter((f) => alive(+f.split('-')[1]) || (fs.rmSync(path.join(path.dirname(mine), f), { force: true }), false)), before = line.indexOf(path.basename(mine));
      if (before <= 0 && alone) { for (const f of [LOCK, LOCK + '2']) await takeLock(f, label, 'the graphics card'); return off(); }
      if (before <= 0) for (const f of [LOCK, LOCK + '2']) if (await takeLock(f, label, 'the graphics card', '', true)) return off();
      if (Date.now() - told > 30_000) { told = Date.now(); console.log(`waiting for the graphics card: ${Math.max(0, before)} before this one`); }
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  return takeLock(LOCK, label, 'the graphics card', ' (PLAY_LOCK=0 runs alongside)');
}

/** the same wait for any one-at-a-time thing (test-all: two suites at once share ports and hang) */
export async function takeLock(LOCK, label, what, hint = '', once = false) {
  let told = 0;
  for (;;) {
    const at = Date.now();
    try {
      fs.writeFileSync(LOCK, JSON.stringify({ pid: process.pid, label, since: at, at }), { flag: 'wx' });
      setInterval(() => {
        const held = read(LOCK);
        if (held?.pid === process.pid) fs.writeFileSync(LOCK, JSON.stringify({ ...held, at: Date.now() }));
      }, BEAT_MS).unref();
      process.on('exit', () => { if (read(LOCK)?.pid === process.pid) try { fs.rmSync(LOCK); } catch { /* gone */ } });
      return true;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
    }
    const held = read(LOCK);
    let stale = held ? !alive(held.pid) || at - held.at > STALE_MS : false;
    // (a lock that cannot be read and is not new was half written by a run that died)
    if (!held) try { stale = at - fs.statSync(LOCK).mtimeMs > 5000; } catch { continue; }
    if (stale) {
      if (JSON.stringify(read(LOCK)) === JSON.stringify(held)) try { fs.rmSync(LOCK); } catch { /* taken already */ }
      continue;
    }
    if (once) return false;
    if (held && at - told > 30_000) {
      told = at;
      console.log(`waiting for ${what}: ${held.label} (pid ${held.pid}) has had it ${Math.round((at - held.since) / 1000)} s${hint}`);
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
}
