// One of the server's survivors in a fight: cover, its sights, its rounds, running, the infected, and its end.

import { F_AIM, F_CROUCH, F_DEAD, F_GROUND, F_PRONE, type KillInfo, type S2C } from '../src/net/protocol';
import { WEAPON_RULES, hitDamage, type HitZone } from '../src/sim/combat';
import { ITEMS, makeItem, stockGun } from '../src/sim/items';
import { BODY_GRID, Container } from '../src/sim/inventory';
import { I_ATTACK, I_CHASE, modeOf } from '../src/sim/infected';
import type { Vec3 } from '../src/sim/grenades';
import { shotHeard } from '../src/sim/heard';
import { broadcast, broadcastNear, send } from './players';
import { boxes, economy, horde, issue, log } from './index';
import { infectedBody } from './acts';
import { bodyInfo, fellWay } from './bodies';
import { dealt } from './checks';
import { walled } from './solid';
import { runsDown } from './run-down';
import { indoors, route, standAt, straight, type Spot } from './npc-walk';
import { clear, eyeOf, noticeIn, wrap, yawTo } from './npc-sight';
import { STYLE, feud } from './npc-mind';
import { NPC, SAY, foeOf, going, chestOf, ground, isNpc, noStairs, okFoe, partyOf, reachOf, rnd, spotOf, sq, those, upper, type Foe, type Npc } from './npc-self';
import { face, flagsOf, step } from './npc-legs';
import { fought, heard } from './npc-plans';

/**
 * Cover from somebody at `from`: a place it can walk to where nothing of it can be seen from there crouched, and
 * beside it (or at it, stood up: a low wall, a window) a place it can fire from. Under a roof before in the open
 * ("should hide in buildings"), then the nearest.
 */
export function findCover(n: Npc, from: Vec3, about?: { x: number; z: number }, reach = 160): { cover: NonNullable<Npc['cover']>; peek: Spot; way: Spot[] } | null {
  const at = spotOf(n), mid = about ?? at, found: { cover: NonNullable<Npc['cover']>; peek: Spot; score: number }[] = [];
  for (const r of [2.5, 5, 8, 12, 16, 22]) {
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + r, cx = mid.x + Math.cos(a) * r, cz = mid.z + Math.sin(a) * r;
      // (on the ground there; on its own floor if it is up a building; and, in a building near, the floor above: a
      // window over them is the place a player takes)
      const gy = ground.height(cx, cz), inb = indoors(cx, cz), ys = [standAt(cx, cz, gy + 0.3)];
      if (at.y > gy + 1.5) ys.push(standAt(cx, cz, at.y));
      else if (inb && r <= 12 && k % 2 === 0) ys.push(...upper(cx, cz));
      let was = -99;
      for (const y of ys) {
        if (y === null || Math.abs(y - was) < 0.5 || Math.abs(y - at.y) > 4.5) continue;
        was = y;
        if (clear(from, [cx, y + 0.95, cz]) || clear(from, [cx, y + 0.4, cz])) continue;
        const score = r - (inb ? 9 : 0) - (y > gy + 2 ? 7 : 0) + Math.abs(y - at.y) * 1.5, c: Spot = { x: cx, y, z: cz };
        // (a low wall or a window: hidden crouched, and over it stood up)
        if (clear([cx, y + 1.58, cz], from, true)) {
          found.push({ cover: { ...c, low: true }, peek: c, score });
          continue;
        }
        // (or a corner, a doorway: a step or two out of it to the side there is a line to them)
        const side = Math.atan2(from[0] - cx, from[2] - cz) + Math.PI / 2;
        for (const s of [1.4, -1.4, 2.4, -2.4]) {
          const p = straight(c, { x: cx + Math.sin(side) * s, z: cz + Math.cos(side) * s });
          if (!p || !clear([p.x, p.y + 1.58, p.z], from, true)) continue;
          found.push({ cover: { ...c, low: false }, peek: p, score });
          break;
        }
      }
    }
  }
  found.sort((a, b) => a.score - b.score);
  // (the best few it can get to: straight, or by a way found, a longer one where there are stairs to climb)
  for (const f of found.slice(0, 2)) {
    const s = straight(at, f.cover), stairs = Math.abs(f.cover.y - at.y) > 1.2;
    if (s && Math.abs(s.y - f.cover.y) < 0.6) return { cover: f.cover, peek: f.peek, way: [] };
    const way = route(at, f.cover, stairs ? 600 : reach);
    if (way) return { cover: f.cover, peek: f.peek, way };
    if (stairs) noStairs.add(sq(f.cover.x, f.cover.z));
  }
  return null;
}

/**
 * Its sights on them, ten times a second (the owner, 2026-11-15: "the ai's are not very good at shooting ... play more
 * natural and human like"). No roll of a die: `ax` and `ay` are how far off their chest its sights are, in metres at
 * where they stand. Sights come onto somebody over a third of a second or so, trail behind whoever crosses in front
 * of them, and sway more the further off, stood more than crouched or lying, and when it has just been hit; out of
 * sight they are lost and have to be brought on again. So one who stands still in the open is hit, and one who runs
 * across, breaks the line or shoots first is not.
 */
export function track(n: Npc, c: Foe, seen: boolean, dt: number, now: number) {
  const p = c.pose, d = Math.max(1, Math.hypot(p[0] - n.pose[0], p[2] - n.pose[2]));
  if (!seen) {
    n.ax = rnd(-1, 1) * (0.8 + d * 0.03);
    n.ay = rnd(-0.5, 0.5);
    return;
  }
  const [vx, vz] = going(c), lx = (p[2] - n.pose[2]) / d, lz = -(p[0] - n.pose[0]) / d;
  // (across its line: it follows a little behind them)
  const want = -(vx * lx + vz * lz) * 0.17 / n.skill, k = 1 - Math.exp(-dt / (0.45 / n.skill));
  // (the owner, 2026-11-15, of the pass before: 'the npc seem to be "too good" at playing now ... we just want to get
  // REALISM in here': a hand that wanders half as much again, sights slower onto somebody, a longer look before the first round)
  const low = n.pose[5] & F_PRONE ? 0.0027 : n.pose[5] & F_CROUCH ? 0.0042 : 0.0063;
  const sway = (low * d * (now - n.hitAt < 900 ? 2.2 : 1) * (Math.hypot(n.vx, n.vz) > 0.5 ? 2 : 1)) / n.skill;
  n.ax += (want - n.ax) * k + rnd(-1, 1) * sway;
  n.ay += (0 - n.ay) * k + rnd(-1, 1) * sway * 0.7;
  n.kick *= 0.55;
}

/** One round at them: heard and seen by every game near, and gone where its sights were, with the gun's own climb. */
export function fire(n: Npc, c: Foe, now: number) {
  const rule = WEAPON_RULES[n.w], p = c.pose, o = eyeOf(n.pose), aim = chestOf(p);
  const d = Math.hypot(aim[0] - o[0], aim[1] - o[1], aim[2] - o[2]);
  const x = n.ax + rnd(-1, 1) * d * 0.0025 * (1 + n.kick), y = n.ay + rnd(-1, 1) * d * 0.0025 + d * 0.0012 * n.kick, wide = Math.abs(x);
  // (and the gun climbs with each round of a burst)
  n.kick += 1;
  n.ay += d * 0.003;
  n.ax += rnd(-1, 1) * d * 0.0025;
  // (what of them the round finds, by how they stand)
  let zone: HitZone | null = null;
  if (p[5] & F_PRONE) zone = wide < 0.35 && y > -0.25 && y < 0.2 ? (Math.random() < 0.15 ? 'head' : 'torso') : null;
  else {
    const [head, neck, hip, foot] = p[5] & F_CROUCH ? [0.5, 0.25, -0.3, -0.75] : [0.62, 0.33, -0.35, -1.1];
    if (y > neck && y < head && wide < 0.14) zone = 'head';
    else if (y > hip && y <= neck) zone = wide < 0.24 ? 'torso' : wide < 0.36 ? 'arms' : null;
    else if (y >= foot && y <= hip && wide < 0.22) zone = 'legs';
  }
  // (from the gun as from the eye: one whose eyes alone are over a crest or a wall has no shot. And it is fired at
  // their chest: a head it sees over something is seen, not hit)
  const hit = NPC.aim > 0 && !!zone && clear(o, aim, true) && clear([o[0], o[1] - 0.35, o[2]], aim, true) && !walled(n.pose, aim);
  const side = Math.atan2(aim[0] - o[0], aim[2] - o[2]) + Math.PI / 2;
  const tx = aim[0] + Math.sin(side) * x, ty = aim[1] + y, tz = aim[2] + Math.cos(side) * x;
  const len = Math.max(0.001, Math.hypot(tx - o[0], ty - o[1], tz - o[2]));
  heard(o[0], o[2], shotHeard(n.w, false)[1], n, c, now);
  broadcastNear({ t: 'shot', id: n.id, o: [o[0], o[1] - 0.12, o[2]], d: [(tx - o[0]) / len, (ty - o[1]) / len, (tz - o[2]) / len], w: n.w, sup: false }, o[0], o[2], 700);
  n.mag--;
  if (!hit || !rule || !zone) return;
  // (the quarter is for players: between themselves a round is nearer a round, or two parties would never settle it)
  const amount = hitDamage(n.w, zone, d) * (isNpc(c) ? 0.7 : NPC.harm);
  if (amount <= 0) return;
  // (never `lastHitBy`: see the head of this file)
  if (SAY) log(`[npc ${n.id}] hit ${c.name} ${zone} ${amount.toFixed(0)} at ${Math.round(d)} m`);
  if (isNpc(c)) {
    feud(partyOf(n), partyOf(c));
    // (another of them: down, or it turns on whoever hit it)
    c.hp -= amount;
    c.hitAt = now;
    if (c.hp <= 0) {
      down(c, now, n.pose[0], n.pose[2], { by: n.id, byName: n.name, w: n.w, zone, dist: Math.round(d) });
      log(`a ${n.name} killed a ${c.name} (${n.w}, ${Math.round(d)} m)`);
    } else if (c.dry) {
      c.last = [n.pose[0], n.pose[1], n.pose[2]];
      flee(c, now);
    } else if (c.band !== n.band) onTo(c, n, now);
    return;
  }
  dealt(c, amount, zone, n.w);
  const flat = Math.max(0.001, Math.hypot(p[0] - o[0], p[2] - o[2]));
  send(c, { t: 'dmg', from: n.id, amount, zone, w: n.w, dir: [(p[0] - o[0]) / flat, 0, (p[2] - o[2]) / flat] });
}

/** after them: where they were, and from now */
/** a fresh magazine from what it carries; with no rounds left it is `dry` */
export function reload(n: Npc) {
  const take = Math.min(n.cap, n.rounds);
  n.rounds -= take;
  n.mag = take;
  if (!take) n.dry = true;
}

/** out of rounds: away from whoever it was fighting, at a run, and it fights nobody until it finds some */
export function flee(n: Npc, now: number, why = 'out of rounds, away') {
  const a = Math.atan2(n.pose[0] - n.last[0], n.pose[2] - n.last[2]) + rnd(-0.5, 0.5);
  if (SAY) log(`[npc ${n.id}] ${why}`);
  n.state = 'hunt';
  n.foe = 0;
  n.seek = 0;
  n.cover = n.peek = null;
  n.lie = false;
  n.to = { x: n.pose[0] + Math.sin(a) * 60, z: n.pose[2] + Math.cos(a) * 60 };
  n.pace = NPC.run;
  n.until = now + 20000;
}

/**
 * Hurt, with nothing to dress it or no stomach for more: away from them at a run, once a fight. Out of the fight it
 * dresses what it can, and it may be back.
 */
export function runOff(n: Npc, now: number) {
  flee(n, now, 'breaks off');
  n.broke = true;
  n.until = now + 14000;
}

export function onTo(n: Npc, c: Foe, now: number) {
  if (n.state !== 'fight' || n.foe !== c.id) {
    n.state = 'fight';
    n.foe = c.id;
    // (found, or hit, where they lay in wait: that is over)
    if (n.band.trip?.kind === 'ambush') n.band.trip = null;
    n.band.greet = null;
    n.act = 'open';
    n.cover = n.peek = null;
    n.coverAt = 0;
    n.pushAt = now + rnd(...STYLE[n.style].push);
    n.goRound = Math.random() < STYLE[n.style].flank;
    if (SAY) log(`[npc ${n.id}] (${n.style}${n.goRound ? ', going round' : ''}) after ${c.name} at ${Math.round(Math.hypot(c.pose[0] - n.pose[0], c.pose[2] - n.pose[2]))} m`);
    // (a moment to take them in before the first round)
    n.nextShot = now + rnd(600, 1200) / n.skill;
    n.left = 0;
    n.ax = rnd(1.2, 2.6) * (Math.random() < 0.5 ? -1 : 1);
    n.ay = rnd(-0.6, 0.6);
  }
  n.last = [c.pose[0], c.pose[1], c.pose[2]];
  n.sawAt = now;
  // (and those it keeps with know of them as it does)
  for (const m of those(n.band)) {
    if (m === n || m === c || m.state === 'fight' || m.dry || Math.hypot(m.pose[0] - n.pose[0], m.pose[2] - n.pose[2]) > 80) continue;
    onTo(m, c, now);
    // (two on one: one keeps them busy from where it is, the other goes round)
    if (!n.goRound) m.goRound = true;
  }
}

/** A round at where they went out of sight, to keep them there: heard and seen, and it hits nobody. */
export function pinDown(n: Npc) {
  const o = eyeOf(n.pose), d = Math.max(1, Math.hypot(n.last[0] - o[0], n.last[2] - o[2])), w = d * 0.02;
  const t: Vec3 = [n.last[0] + rnd(-1, 1) * w, n.last[1] + 1 + rnd(-1, 1) * w * 0.5, n.last[2] + rnd(-1, 1) * w];
  const len = Math.max(0.001, Math.hypot(t[0] - o[0], t[1] - o[1], t[2] - o[2]));
  broadcastNear({ t: 'shot', id: n.id, o: [o[0], o[1] - 0.12, o[2]], d: [(t[0] - o[0]) / len, (t[1] - o[1]) / len, (t[2] - o[2]) / len], w: n.w, sup: false }, o[0], o[2], 700);
  n.mag--;
}

export function fight(n: Npc, now: number, dt: number) {
  const c = foeOf(n.foe);
  if (!okFoe(c)) {
    const was = c as Foe | undefined;
    calm(n, now);
    // (they are down, and it may be that one of the party goes over to the body: npc-plans.ts)
    if (was && !was.alive) fought(n, was, now);
    return;
  }
  if (n.dry) return void flee(n, now);
  const st = STYLE[n.style], reach = reachOf(n), near = Math.min(st.near, reach * 0.7);
  if (!n.broke && n.hp < st.breaks && now - n.hitAt < 3000 && (n.bandages <= 0 || n.nerve < 0.45)) return void runOff(n, now);
  const seen = noticeIn(n.pose, c.pose, true, 0) < Infinity;
  track(n, c, seen, dt, now);
  if (seen) {
    n.last = [c.pose[0], c.pose[1], c.pose[2]];
    n.lastV = going(c);
    n.sawAt = now;
    n.flanked = false;
    n.pin = Math.random() < st.pins;
  } else if (now - n.sawAt > 11000) {
    // (lost: to where they were last, sights up, a look about there, and on the way they were going)
    n.state = 'hunt';
    n.to = { x: n.last[0], z: n.last[2] };
    n.pace = NPC.jog;
    n.until = now + 30000;
    n.seek = 2;
    n.seekAt = 0;
    return;
  }
  const foeAt: Vec3 = [n.last[0], n.last[1] + 1.4, n.last[2]], dist = Math.hypot(n.last[0] - n.pose[0], n.last[2] - n.pose[2]);
  const toFoe = yawTo(n.pose[0], n.pose[2], n.last[0], n.last[2]);
  // (cover looked for once it is in a fight, again when what it has no longer hides it, or it has none and is hit)
  // (and it does not sit behind one wall for ever: after a while it works nearer, or round to a side, cover to cover)
  // (out of its gun's reach it does not wait behind its cover: it is on toward them at once)
  const push = !!n.cover && n.act === 'hide' && dist > near && (now > n.pushAt || dist > reach);
  // (one that keeps its distance falls back when they are too near)
  const off = !push && st.far > 0 && seen && !!n.cover && n.act === 'hide' && dist < st.far && now > n.pushAt;
  // (and with them out of sight a few seconds it goes round for another line on where they were: "move to find angles")
  const round = (n.goRound && !n.cover && dist > 14) || (!seen && !n.flanked && now - n.sawAt > 3000 && n.act !== 'back' && n.act !== 'out' && dist > 6);
  if (!n.lie && now >= n.coverAt && (!n.cover || push || off || round || (n.act === 'hide' && clear(foeAt, [n.cover.x, n.cover.y + 0.95, n.cover.z])))) {
    n.coverAt = now + 2500;
    n.pushAt = now + rnd(...st.push);
    n.goRound = false;
    const way = Math.atan2(n.last[0] - n.pose[0], n.last[2] - n.pose[2]) + rnd(-0.8, 0.8), far = Math.min(14, dist * 0.35);
    // (round them: a place off to one side of the line it had, a little nearer)
    const arc = Math.atan2(n.pose[0] - n.last[0], n.pose[2] - n.last[2]) + (Math.random() < 0.5 ? 1 : -1) * rnd(0.8, 1.3), out = Math.max(8, Math.min(28, dist * 0.75));
    const about = round ? { x: n.last[0] + Math.sin(arc) * out, z: n.last[2] + Math.cos(arc) * out } : push ? { x: n.pose[0] + Math.sin(way) * far, z: n.pose[2] + Math.cos(way) * far } : off ? { x: n.pose[0] - Math.sin(way) * 16, z: n.pose[2] - Math.cos(way) * 16 } : undefined;
    if (round) n.flanked = true;
    const found = findCover(n, foeAt, about, round ? 400 : 160) ?? ((push || off || round) && n.cover && n.peek ? { cover: n.cover, peek: n.peek, way: [] } : null);
    if (SAY) log(`[npc ${n.id}] ${round ? 'round for a line, ' : push ? 'nearer, ' : off ? 'falls back, ' : ''}cover ${found ? `${found.cover.y > ground.height(found.cover.x, found.cover.z) + 2 ? 'upstairs ' : ''}${found.cover.low ? 'low' : 'corner'}${indoors(found.cover.x, found.cover.z) ? ' indoors' : ''} ${Math.round(Math.hypot(found.cover.x - n.pose[0], found.cover.z - n.pose[2]))} m off` : 'none'}`);
    n.cover = found?.cover ?? null;
    n.peek = found?.peek ?? null;
    if (found) {
      n.act = 'back';
      n.to = { x: found.cover.x, z: found.cover.z, y: found.cover.y };
      // (the way it was found by, if it is not a straight one)
      n.wayFor = n.to;
      n.way = found.way;
      n.wayAt = 0;
      n.progD = Infinity;
      n.progAt = now;
      n.pace = NPC.run;
    } else if (n.act !== 'fire') {
      n.act = 'open';
      // (nothing to get behind, and they are far off: one that keeps its distance goes down where it is)
      if (n.style === 'marksman' && dist > 45) n.lie = true;
    }
  }
  const shoot = () => {
    if (now < n.nextShot) return;
    if (n.mag <= 0) {
      // (a magazine out: behind cover, or where it stands, for as long as a new one takes)
      reload(n);
      n.left = 0;
      n.nextShot = now + 2600;
      return;
    }
    if (n.left <= 0) n.left = Math.round(rnd(n.burst[0], n.burst[1]));
    if (seen && dist > reach) {
      // (too far off for its gun: it holds its fire)
      n.left = 0;
      n.nextShot = now + 400;
      return;
    }
    if (seen) fire(n, c, now);
    else if (n.pin && now - n.sawAt < 2800) pinDown(n);
    else {
      // (nobody to fire at: it holds its fire)
      n.left = 0;
      n.nextShot = now + 300;
      return;
    }
    n.left--;
    n.nextShot = now + Math.max(120, (WEAPON_RULES[n.w]?.interval ?? 0.2) * 1000 * rnd(1.1, 1.6)) + (n.left <= 0 ? rnd(700, 1500) : 0);
  };
  if (n.lie) {
    // (lying up, and they have not found it: it fires from where it lies. Hit, or with them on top of it, it is up)
    if (now - n.hitAt < 4000 || dist < 10 || (!seen && now - n.sawAt > 3000)) n.lie = false;
    else {
      n.vx = n.vz = 0;
      face(n, toFoe, dt);
      n.pose[4] = Math.atan2(n.last[1] + 1.1 - (n.pose[1] + 0.35), Math.max(1, dist));
      n.pose[5] = F_GROUND | F_PRONE | F_AIM;
      shoot();
      return;
    }
  }
  if (!n.cover) {
    // (in the open: a step aside between bursts, down on a knee as often as not, on toward them when they are far)
    const moving = !!n.to && step(n, dt);
    if (!moving) {
      n.to = null;
      n.vx = n.vz = 0;
      face(n, toFoe, dt);
      n.pose[4] = Math.atan2(n.last[1] + 1.1 - (n.pose[1] + 1.5), Math.max(1, dist));
      shoot();
      if (now > n.until && n.left <= 0) {
        n.until = now + rnd(1800, 3800);
        const side = toFoe + (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2 + (dist > near * 1.5 || dist > reach ? 0.9 : st.far && dist < st.far ? -0.9 : 0), far = rnd(3, 6);
        n.to = { x: n.pose[0] - Math.sin(side) * far, z: n.pose[2] - Math.cos(side) * far };
        // (backing off, as a player's legs do it)
        n.pace = NPC.jog * (Math.cos(side - toFoe) < -0.2 ? 0.75 : 1);
        n.act = Math.random() < 0.5 ? 'open' : 'hide';
      }
    } else face(n, toFoe, dt);
    n.pose[5] = flagsOf(n, moving, !moving, !moving && n.act === 'hide');
    return;
  }
  // (from cover: behind it; out, or up; a burst; back)
  if (n.act === 'back' || n.act === 'out') {
    const moving = step(n, dt);
    if (moving) {
      face(n, Math.atan2(-n.vx, -n.vz), dt, 10);
      n.pose[5] = flagsOf(n, true, false, false);
      return;
    }
    n.to = null;
    n.vx = n.vz = 0;
    if (n.act === 'back') {
      n.act = 'hide';
      n.until = now + rnd(...st.hold) + (n.mag <= 0 ? 2200 : 0);
      if (n.mag <= 0) reload(n);
    } else {
      n.act = 'fire';
      n.left = 0;
      n.nextShot = now + rnd(300, 600);
      n.until = now + rnd(2200, 4200);
    }
  }
  face(n, toFoe, dt);
  n.pose[4] = Math.atan2(n.last[1] + 1.1 - (n.pose[1] + 1.5), Math.max(1, dist));
  if (n.act === 'hide') {
    n.pose[5] = flagsOf(n, false, false, true);
    if (now > n.until) {
      if (n.cover.low) {
        n.act = 'fire';
        n.left = 0;
        n.nextShot = now + rnd(350, 650);
        n.until = now + rnd(2000, 3800);
      } else if (n.peek) {
        n.act = 'out';
        n.to = { x: n.peek.x, z: n.peek.z, y: n.peek.y };
        n.pace = NPC.walk;
      }
    }
    return;
  }
  // (firing: stood, sights up; done with the burst or hit, down or back again)
  n.pose[5] = flagsOf(n, false, true, false);
  shoot();
  if ((now > n.until && n.left <= 0) || n.mag <= 0 || now - n.hitAt < 250) {
    if (n.cover.low) {
      n.act = 'hide';
      n.until = now + rnd(...st.hold) + (n.mag <= 0 ? 2200 : 0);
      if (n.mag <= 0) reload(n);
    } else {
      n.act = 'back';
      n.to = { x: n.cover.x, z: n.cover.z, y: n.cover.y };
      n.pace = NPC.run;
    }
  }
}

/**
 * The infected (the owner, 2026-11-15: "they need to know how to kill zombies that are trying to kill them"): one
 * that is after somebody within a few strides of it, or any at arm's length, is turned on and shot, the head as often
 * as a hurried shot finds it, before anything else it was about. True when it is busy with one.
 */
export function zeds(n: Npc, now: number, dt: number): boolean {
  if (n.dry) return false;
  let best: (typeof horde.bodies extends Map<number, infer B> ? B : never) | null = null, bd = n.state === 'fight' ? 6 : 16;
  for (const b of horde.bodies.values()) {
    if (b.diedAt) continue;
    const d = Math.hypot(b.s[0] - n.pose[0], b.s[2] - n.pose[2]);
    if (d >= bd || Math.abs(b.s[1] - n.pose[1]) > 3 || (d > 5 && modeOf(b.s[4]) !== I_CHASE && modeOf(b.s[4]) !== I_ATTACK)) continue;
    if (!clear(eyeOf(n.pose), [b.s[0], b.s[1] + 1.3, b.s[2]], true)) continue;
    best = b;
    bd = d;
  }
  if (!best) return false;
  n.to = null;
  n.vx = n.vz = 0;
  n.lie = false;
  n.lootAt = 0;
  face(n, yawTo(n.pose[0], n.pose[2], best.s[0], best.s[2]), dt, 9);
  n.pose[4] = 0;
  n.pose[5] = flagsOf(n, false, true, false);
  if (now < n.nextShot || Math.abs(wrap(yawTo(n.pose[0], n.pose[2], best.s[0], best.s[2]) - n.pose[3])) > 0.3) return true;
  if (n.mag <= 0) {
    reload(n);
    n.nextShot = now + 2400;
    return true;
  }
  const o = eyeOf(n.pose), head = Math.random() < 0.3, at: Vec3 = [best.s[0], best.s[1] + (head ? 1.6 : 1.2), best.s[2]];
  const len = Math.max(0.001, Math.hypot(at[0] - o[0], at[1] - o[1], at[2] - o[2]));
  broadcastNear({ t: 'shot', id: n.id, o: [o[0], o[1] - 0.12, o[2]], d: [(at[0] - o[0]) / len, (at[1] - o[1]) / len, (at[2] - o[2]) / len], w: n.w, sup: false }, o[0], o[2], 700);
  n.mag--;
  n.nextShot = now + Math.max(160, (WEAPON_RULES[n.w]?.interval ?? 0.2) * 1000 * rnd(1.4, 2.4));
  // (a moving, lurching thing: nine in ten at arm's length, half at fifteen metres)
  if (Math.random() > Math.min(0.9, 1.05 - bd * 0.035) * n.skill) return true;
  const zone: HitZone = head ? 'head' : 'torso', r = horde.hurt(best.i, hitDamage(n.w, zone, bd), now);
  if (!r) return true;
  const flat = Math.max(0.001, Math.hypot(best.s[0] - o[0], best.s[2] - o[2])), dir: [number, number] = [(best.s[0] - o[0]) / flat, (best.s[2] - o[2]) / flat];
  const body = r.dead ? infectedBody(best, dir) : undefined;
  broadcast({ t: 'ihp', i: best.i, hp: r.hp, dead: r.dead, by: n.id, zone, dir, ...(body ? { body } : {}) });
  return true;
}

export function calm(n: Npc, now: number) {
  n.state = 'roam';
  n.foe = 0;
  n.to = null;
  n.cover = n.peek = null;
  n.lie = false;
  n.lootAt = 0;
  n.seek = 0;
  n.broke = false;
  n.aware.clear();
  n.gaze = NaN;
  n.pace = NPC.walk;
  n.waitUntil = now + rnd(2000, 6000);
  n.pose[4] = 0;
  n.pose[5] = F_GROUND;
}

/** Down: its body where it fell with what it had, searched as any body is, and no tag in it. */
export function down(n: Npc, now: number, fx: number, fz: number, by: Pick<KillInfo, 'by' | 'byName' | 'w' | 'zone' | 'dist'>) {
  n.alive = false;
  // (those it kept with: with little nerve they run, with a good deal they come on at once)
  for (const m of those(n.band)) {
    if (m.state !== 'fight') continue;
    if (m.nerve < 0.35 && !m.broke) runOff(m, now);
    else if (m.nerve > 0.65) m.pushAt = now;
  }
  n.diedAt = now;
  // (killed at a run, it goes on down: src/sim/run-down.ts)
  const on = runsDown(n.pose, n.vx, n.vz);
  n.vx = n.vz = n.v = 0;
  n.pose[5] = F_GROUND | F_DEAD;
  const len = Math.max(0.001, Math.hypot(n.pose[0] - fx, n.pose[2] - fz));
  const way = on ? 1 : fellWay(n.pose[3], [(n.pose[0] - fx) / len, (n.pose[2] - fz) / len]);
  const lies = on ?? { x: n.pose[0], y: n.pose[1], z: n.pose[2], rot: n.pose[3] };
  const uid = `nbody_${n.id}`, box = new Container(uid, 'Body', BODY_GRID[0], BODY_GRID[1], [], true);
  const gun = stockGun(makeItem(n.w), 0);
  if (ITEMS[n.w]?.weapon?.mag) gun.mag = ITEMS[n.w].weapon!.mag!;
  stockGun(gun, Math.max(0, n.mag));
  // (all it had: the rounds it had not fired, its dressings, and what it had picked up)
  const ammo = ITEMS[n.w]?.weapon?.ammo;
  const had = [gun, ...(ammo && ITEMS[ammo] && n.rounds > 0 ? [makeItem(ammo, Math.min(n.rounds, ITEMS[ammo].stack ?? n.rounds))] : []), ...Array.from({ length: Math.min(3, n.bandages) }, () => makeItem('bandage')), ...n.pack];
  for (const it of had) box.add(it);
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const body = { cid: uid, kind: 'corpse' as const, w: BODY_GRID[0], h: BODY_GRID[1], items: box.serialize().items, x: r2(lies.x), y: r2(lies.y), z: r2(lies.z), rot: Math.round(lies.rot * 1000) / 1000, emptiedAt: -1, name: n.name, expires: economy.time + NPC.lies, v: way, bd: n.bd };
  for (const it of body.items) issue(it);
  boxes.set(uid, body as never);
  const k: KillInfo = { id: n.id, name: n.name, ...by, v: way };
  broadcast({ t: 'death', k, corpse: bodyInfo(body) } as S2C);
}
