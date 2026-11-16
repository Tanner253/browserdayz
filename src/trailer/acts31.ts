// The thirty-first film's shots, "Come play" (shots31.ts, board marketing/plan-trailer-31.html, the owner 2026-11-15:
// "in the opener show our total players and our payout statistics like totals and top earners etc... to set the hook
// then a fast roll action packed trailer end with come play zonapvp", "film it go", "do vertical cut only"). Upright,
// for phones. Three parts: the figures over a darkened town, one a blow of the score; the roll, a cut a bar or so; the
// end card. Everything in the roll is the game: the stand-ins are its own players, their rounds its own bullets.
import * as THREE from 'three';
import { BRACED, DRONE, ON_FOOT, Operator, Spectate, pitchTo, yawTo } from './human';
import { DUSK, GOLDEN, NIGHT, NOON, SUNSET, V, ease, flat, fwdOf, rightOf, type Ctx } from './frame28';
import { BAR31 } from './music31';
import { TAG_HOLD, makeItem, tagClock } from '../sim/items';
import { TOWN } from '../world/worldgen';
import { BUNKER, bunkerAt, levelY } from '../sim/bunker';
import { VAULT_DOOR } from '../sim/bunker-deep';
import { SITES } from '../sim/sites';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

/**
 * The figures on the screen, each read from the live record on the day below; READ THEM AGAIN BEFORE A TAKE:
 * players: /healthz `kept` (characters the server keeps); tags, paid, sol: /api/cashins?format=json (`tags`, `paid`,
 * `paidSol`); top: the board on /payouts (curl, never a browser that runs its script).
 */
export const LIVE31 = {
  day: '15 NOV 2026',
  players: 994,
  tags: 1065,
  paid: 923,
  sol: 10.92,
  top: [['B97R…5t4i', '0.44', 31], ['AerD…W4Uq', '0.364', 36], ['BBBM…PwcM', '0.30', 18]] as [string, string, number][],
};
const GEAR = ['tactical_jacket', 'combat_trousers', 'rubber_boots', 'chest_rig', 'balaclava'];

const CSS = `
.x31-hook { position: absolute; inset: 0; display: grid; align-content: center; justify-items: center; text-align: center; background: rgba(4, 5, 4, 0.86); font-family: var(--trailer-font); color: #f2ede2; }
.x31-hook b { display: block; font-weight: 800; font-size: 31vw; line-height: 0.92; letter-spacing: 0.02em; text-shadow: 0 1vw 6vw rgba(0, 0, 0, 0.8); }
.x31-hook b.s { font-size: 19vw; }
.x31-hook u { display: block; margin-top: 2.4vw; text-decoration: none; font-weight: 800; font-size: 7.4vw; letter-spacing: 0.2em; color: #ffd35a; }
.x31-hook i { display: block; margin-top: 2vw; font-style: normal; font-weight: 600; font-size: 3.9vw; letter-spacing: 0.16em; color: rgba(242, 237, 226, 0.7); }
.x31-hook ol { list-style: none; margin: 3vw 0 0; padding: 0; width: 84vw; }
.x31-hook li { display: flex; justify-content: space-between; align-items: baseline; padding: 2.1vw 0; border-bottom: 1px solid rgba(242, 237, 226, 0.22); font-weight: 800; font-size: 7.2vw; letter-spacing: 0.04em; }
.x31-hook li span { font: 600 4.6vw 'JetBrains Mono', ui-monospace, monospace; letter-spacing: 0; color: rgba(242, 237, 226, 0.8); }
.x31-hook li em { font-style: normal; color: #ffd35a; }
.x31-hook li small { font-size: 3.6vw; font-weight: 600; letter-spacing: 0.1em; color: rgba(242, 237, 226, 0.6); margin-left: 1.6vw; }
.x31-hook s { position: absolute; left: 0; right: 0; bottom: 9vw; text-decoration: none; font: 600 2.9vw 'JetBrains Mono', ui-monospace, monospace; letter-spacing: 0.1em; color: rgba(242, 237, 226, 0.5); }
.x31-word { position: absolute; left: 0; right: 0; bottom: 17vw; text-align: center; font: 800 15vw/1 var(--trailer-font); letter-spacing: 0.1em; color: #f2ede2; text-shadow: 0 0.6vw 4vw rgba(0, 0, 0, 0.9), 0 0 1vw rgba(0, 0, 0, 0.9); }
.x31-end { position: absolute; inset: 0; display: grid; align-content: center; justify-items: center; text-align: center; background: rgba(4, 5, 4, 0.62); font-family: var(--trailer-font); color: #f2ede2; }
.x31-end img { width: 24vw; margin-bottom: 3vw; }
.x31-end u { text-decoration: none; font-weight: 800; font-size: 9vw; letter-spacing: 0.3em; color: #ffd35a; }
.x31-end b { font-weight: 800; font-size: 29vw; line-height: 0.9; letter-spacing: 0.06em; text-shadow: 0 1vw 7vw rgba(0, 0, 0, 0.8); }
.x31-end em { margin-top: 3vw; font-style: normal; font-weight: 800; font-size: 9.6vw; letter-spacing: 0.05em; color: #ffd35a; }
.x31-end h5 { margin: 3vw 0 0; font-weight: 800; font-size: 3.7vw; letter-spacing: 0.12em; white-space: nowrap; }
.x31-paid { position: absolute; left: 0; right: 0; top: 24vw; text-align: center; font-family: var(--trailer-font); color: #f2ede2; text-shadow: 0 0.6vw 4vw rgba(0, 0, 0, 0.9); }
.x31-paid i { display: block; font-style: normal; font-weight: 800; font-size: 6vw; letter-spacing: 0.24em; color: #ffd35a; }
.x31-paid b { display: block; font-weight: 800; font-size: 15.5vw; line-height: 1; letter-spacing: 0.03em; }
`;

export interface Plan { hook: number; end: number; slams: number[]; cuts: number[] }

export function shots31(c: Ctx): Plan {
  const { S, g, add, P, say, run, kit, when, piece, show, hand, look, eye, lightHands, ground, cleaners, drive, infected, pilot, seatIn, helis, notes } = c;
  const { floorAt } = ground;
  {
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  /** a place in Kamenka: along its street, and to a side of it */
  const K = (along: number, side = 0, up = 0) => {
    const [sx, sz] = TOWN.street;
    const p = V(TOWN.x + sx * along - sz * side, 0, TOWN.z + sz * along + sx * side);
    p.y = floorAt(p.x, p.z) + up;
    return p;
  };
  const man = (i: number, at: THREE.Vector3, to: THREE.Vector3, w = 'ak') => {
    const a = S.actor(i) as Any;
    a.place(at.x, at.z, yawTo(at, to), w, GEAR);
    a.pos.y = floorAt(at.x, at.z, at.y + 0.8);
    return a;
  };
  const runner = (a: Any, to: THREE.Vector3, v: number, dt: number) => {
    if (!a.alive) return;
    a.sprint = v > 5;
    a.go(to.x, to.z, v, dt);
    a.pos.y = floorAt(a.pos.x, a.pos.z, a.pos.y + 0.6);
  };
  cleaners.push(() => { if (!c.keepBody.on) for (const a of S.actors) if (a.pos.y > -100) a.hide(); });

  // ------------------------------------------------------------ the words
  const hook = piece('x31-hook', '');
  const word = piece('x31-word', '');
  const paid = piece('x31-paid', '<i>CASHED IN</i><b>+0.01 SOL</b>');
  const end = piece('x31-end', '<img src="/brand/zona-mark.svg" alt=""><u>COME PLAY</u><b>ZONA</b><em>ZONAPVP.FUN</em><h5>FREE · IN YOUR BROWSER · NO DOWNLOAD</h5>');
  cleaners.push(() => { for (const el of [hook, word, paid, end]) el.style.display = 'none'; });
  /** one word a cut, in and gone with it */
  const says = (len: number, w: string) => (t: number) => {
    if (word.textContent !== w) word.textContent = w;
    show(word, Math.min(1, t / 0.08, (len - 0.04 - t) / 0.1));
    word.style.transform = `scale(${(1.12 - 0.12 * ease(t / 0.18)).toFixed(3)})`;
  };

  const plan: Plan = { hook: 0, end: 0, slams: [], cuts: [] };
  let at = 0;
  const shot = (bars: number, name: string, s: Omit<Parameters<typeof add>[1], 'name' | 'm'>, w = '') => {
    const len = bars * BAR31, after = s.after;
    plan.cuts.push(at * BAR31);
    at += bars;
    add(len, { name, m: 'board', ...s, after: (t: number, st: Any) => { after?.(t, st); if (w) says(len, w)(t); } } as Any);
  };

  // ============================================================ THE HOOK
  // the figures, each on a blow of the score, over Kamenka gone dark under them
  {
    const n = (v: number, t: number, d = 0) => (v * (1 - Math.pow(1 - Math.min(1, Math.max(0, t) / 0.55), 3))).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
    const L = LIVE31, small = `<s>AS OF ${L.day} · ZONAPVP.FUN/PAYOUTS</s>`;
    const cards: [number, (t: number) => string][] = [
      [1, (t) => `<b>${n(L.players, t)}</b><u>SURVIVORS</u><i>AND COUNTING</i>${small}`],
      [1, (t) => `<b>${n(L.tags, t)}</b><u>DOG TAGS CASHED</u><i>TAKEN OFF A KILL · CARRIED OUT ALIVE</i>${small}`],
      [1, (t) => `<b class="s">${n(L.sol, t, 2)} SOL</b><u>PAID OUT</u><i>${L.paid} TAGS PAID · EVERY ONE ON CHAIN</i>${small}`],
      [1.25, () => `<u>TOP EARNERS</u><ol>${L.top.map(([w, sol, tags]) => `<li><span>${w}</span><div><em>${sol} SOL</em><small>${tags} TAGS</small></div></li>`).join('')}</ol>${small}`],
      [0.75, () => `<b class="s">KEEP WHAT<br>YOU KILL.</b>`],
    ];
    const starts: number[] = [];
    let sum = 0;
    for (const [bars] of cards) {
      starts.push(sum * BAR31);
      sum += bars;
    }
    plan.slams = starts.slice();
    shot(sum, 'hook', {
      hour: DUSK,
      // (no fade in: the first frame is what a phone shows before it plays)
      setup: () => { S.parkMe(); },
      cam: (t) => {
        const q = K(0, 0, 6), a = 0.6 + t * 0.035;
        return { p: q.clone().add(V(Math.cos(a) * 70, 46, Math.sin(a) * 70)), l: q, fov: 46 };
      },
      after: (t) => {
        let k = starts.length - 1;
        while (k > 0 && t < starts[k]) k--;
        const lt = t - starts[k], html = cards[k][1](lt);
        if (hook.innerHTML !== html) hook.innerHTML = html;
        show(hook, 1);
        const kid = hook.firstElementChild as HTMLElement | null;
        if (kid) kid.style.transform = `scale(${(1.16 - 0.16 * ease(lt / 0.16)).toFixed(3)})`;
      },
    });
    plan.hook = at * BAR31;
  }

  // ============================================================ THE ROLL
  // 01 the map from the air, low and fast over the green land to Kamenka
  shot(1, 'air', {
    hour: GOLDEN,
    setup: () => { S.parkMe(); },
    cam: (t) => {
      const f = fwdOf(yawTo(K(-520, 60), K(0))), a = K(-430, 40).addScaledVector(f, t * 95);
      a.y = Math.max(S.ground(a.x, a.z), S.ground(a.x + f.x * 40, a.z + f.z * 40)) + 62;
      return { p: a, l: a.clone().addScaledVector(f, 150).setY(a.y - 62), fov: 62 };
    },
  }, 'DROP IN');
  // 02 a rifle brought up: his own eyes, the street ahead
  shot(0.75, 'armed', {
    hud: true,
    hour: GOLDEN,
    setup: async () => {
      lightHands();
      kit(['ak', ['ammo_762', 90]]);
      S.hold(null);
      const me = K(-30);
      S.me(me.x, me.z, yawTo(me, K(0)), -0.05, me.y);
      hand.set(P().yaw, -0.05);
      await run(30);
    },
    tick: (t, _S, dt) => {
      look(t, dt);
      when(t, 0.08, 'draw', () => S.hold('primary', true));
    },
  }, 'GEAR UP');
  // 03 contact: one of them out from the side of the street, firing at the lens
  {
    const op = new Operator(BRACED, 3101, 42);
    let foe: Any = null, lens = V(0, 0, 0);
    shot(1, 'contact', {
      hour: GOLDEN,
      setup: async () => {
        S.parkMe();
        const from = K(-4, 9), to = K(-6, 1.5);
        foe = man(0, from, to);
        lens = K(-13.5, -0.4, 1.25);
        await run(24);
        op.reset(lens, foe.chest());
      },
      tick: (t, _S, dt) => {
        if (t < 0.55) runner(foe, K(-6, 1.5), 5.6, dt);
        else {
          foe.aim = true;
          foe.face(lens);
          for (let k = 0; k < 9; k++) when(t, 0.62 + k * 0.105, `f${k}`, () => foe.fireAt(lens.clone().add(V(0.5, 0.2, 0)), 0.03));
        }
      },
      cam: (t) => op.update(t, lens, foe.chest()),
    }, 'CONTACT');
  }
  // 04 return fire: his own eyes, the AK, and the man goes down
  {
    let foe: Any = null;
    shot(1.25, 'return', {
      hud: true,
      hour: GOLDEN,
      setup: async () => {
        notes(true);
        lightHands();
        kit(['ak', ['ammo_762', 90]]);
        S.hold('primary');
        const me = K(-24);
        S.me(me.x, me.z, yawTo(me, K(0)), 0, me.y);
        foe = man(0, K(-12, -6), K(-10, 8));
        await run(24);
        hand.set(yawTo(eye(), foe.chest()), pitchTo(eye(), foe.chest()));
        hand.look(-0.3, () => foe.chest().add(fwdOf(foe.yaw).multiplyScalar(0.4)), true, 0);
        say(`return: sees him ${ground.sees(eye(), foe.chest())}`);
      },
      tick: (t, _S, dt) => {
        look(t, dt);
        runner(foe, K(-10, 8), 4.8, dt);
        S.key('Mouse0', t > 0.3 && t < 0.95 && foe.alive);
        when(t, 1.0, 'fell', () => {
          if (foe.alive) foe.die(fwdOf(foe.yaw));
          S.feedKill('You', foe.name, 'AK', flat(eye(), foe.pos));
        });
      },
    }, 'RETURN FIRE');
  }
  // 05 the flank: two of them at a run down the side of the street, the lens over and behind
  {
    const op = new Operator(ON_FOOT, 3102, 50);
    shot(1, 'flank', {
      hour: GOLDEN,
      setup: async () => {
        S.parkMe();
        man(1, K(-96, 1.2), K(-30, 1.2));
        man(2, K(-99, -1.4), K(-30, -1.4));
        await run(30);
        const a = S.actor(1) as Any;
        op.reset(a.pos.clone().add(V(0, 5, 0)).addScaledVector(fwdOf(a.yaw), -7), a.chest());
      },
      tick: (_t, _S, dt) => {
        runner(S.actor(1), K(-30, 1.2), 6, dt);
        runner(S.actor(2), K(-30, -1.4), 5.8, dt);
      },
      cam: (t) => {
        const a = S.actor(1) as Any, f = fwdOf(a.yaw);
        return op.update(t, a.pos.clone().addScaledVector(f, -6.5).add(V(0, 4.2, 0)), a.pos.clone().addScaledVector(f, 5).setY(a.pos.y + 1));
      },
    }, 'FLANK');
  }
  // 06 a frag among them
  {
    const op = new Operator(BRACED, 3103, 44);
    let lens = V(0, 0, 0), mid = V(0, 0, 0);
    shot(1, 'frag', {
      hour: GOLDEN,
      setup: async () => {
        S.parkMe();
        mid = K(4, 1);
        man(1, K(-6, 2.2), mid);
        man(2, K(-8, -0.4), mid);
        lens = K(-22, -2.5, 1.4);
        // (the player stood near: a blast is drawn in full only about somebody)
        const me = K(-26, -4);
        S.me(me.x, me.z, yawTo(me, mid), 0, me.y);
        await run(24);
        op.reset(lens, mid.clone().setY(mid.y + 1));
      },
      tick: (t, _S, dt) => {
        runner(S.actor(1), mid, 5.2, dt);
        runner(S.actor(2), mid, 5.2, dt);
        when(t, 0.5, 'bang', () => {
          const a = S.actor(1) as Any, b = S.actor(2) as Any, at2 = a.pos.clone().lerp(b.pos, 0.5).add(V(0, 0.3, 0));
          g.explode(at2, false, 'frag');
          for (const q of [a, b]) if (q.alive) q.die(q.pos.clone().sub(at2).setY(0.4).normalize());
        });
      },
      cam: (t) => op.update(t, lens, mid.clone().setY(mid.y + 1)),
    }, 'FRAG OUT');
  }
  // 07 the infected, down the street at a run; 08 and shot from his own eyes
  {
    const op = new Operator(BRACED, 3104, 40);
    let lens = V(0, 0, 0), kills = 0;
    const runners = () => infected.zeds.filter((q: Any) => !q.dead && q.pos.y > -100).sort((p: Any, q: Any) => flat(p.pos, P().pos) - flat(q.pos, P().pos));
    shot(1, 'dead', {
      hour: DUSK,
      setup: async () => {
        S.clean();
        c.keepZeds.on = true;
        kit(['ak', ['ammo_762', 90]]);
        S.hold('primary');
        kills = 0;
        const me = K(-28);
        S.me(me.x, me.z, yawTo(me, K(10)), 0, me.y);
        await run(30);
        [[-3, -1], [0, 1.4], [3, -1.8], [6, 0.5]].forEach(([q, s], k) => {
          const p = K(q, s);
          infected.putZ(infected.zeds[k], p, yawTo(p, me), true);
          infected.awake(infected.zeds[k]);
        });
        await run(40);
        lens = K(-12, 1.6, 1.15);
        const z0 = runners()[0];
        op.reset(lens, z0 ? V(z0.pos.x, z0.pos.y + 1.1, z0.pos.z) : K(-2, 0, 1.1));
      },
      cam: (t) => {
        const z = runners()[0];
        return op.update(t, lens, z ? V(z.pos.x, z.pos.y + 1.1, z.pos.z) : K(-2, 0, 1.1));
      },
    }, 'THE INFECTED');
    shot(1, 'dead-shot', {
      hud: true,
      chain: true,
      setup: () => {
        c.keepZeds.on = false;
        lightHands();
        const z = runners()[0];
        if (z) hand.set(yawTo(eye(), V(z.pos.x, z.pos.y + 1.2, z.pos.z)), -0.02);
      },
      tick: (t, _S, dt) => {
        const z = runners()[0];
        if (z) hand.look(t, V(z.pos.x, z.pos.y + 1.2, z.pos.z), true, 9);
        look(t, dt);
        S.key('Mouse0', t > 0.1 && t % 0.7 < 0.32);
        if (z && flat(z.pos, P().pos) < 5 && kills < 4) {
          kills++;
          infected.dropZ(z, eye());
        }
      },
    });
    cleaners.push(() => { if (!c.keepZeds.on) infected.away(); });
  }
  // 09 the road: the jeep, driven, the game's own view from behind it
  shot(1, 'wheels', {
    hour: GOLDEN,
    setup: async () => {
      const R = drive.R(-1700, 40);
      drive.putJeep(R, 14);
      drive.board();
      drive.cruise = 19;
      await run(20);
    },
    tick: () => drive.wheel(),
  }, 'DRIVE');
  // 10 the MD-500 low over Pokrov, the lens on a spring beside it
  {
    const spec = new Spectate(3105, 60, 0.5, 0.7);
    const mid = V(-1843, 0, 0), bearing = yawTo(V(-1940, 0, -40), mid), f = fwdOf(bearing), r = rightOf(bearing);
    let H: Any = null;
    shot(1.25, 'sky', {
      hour: GOLDEN,
      setup: async () => {
        H = H ?? helis()[0];
        const start = mid.clone().addScaledVector(f, -120);
        start.y = S.ground(mid.x, mid.z) + 40;
        seatIn(H, start, bearing, 46);
        pilot.pts = [mid.clone().addScaledVector(f, 400).setY(start.y)];
        pilot.cruise = 48;
        spec.reset();
        await run(12);
      },
      tick: () => pilot.fly(H),
      cam: (t) => spec.update(t, H.pos, f.clone().multiplyScalar(-11).addScaledVector(r, 3.5).setY(4.5), f.clone().multiplyScalar(60).setY(-30)),
    }, 'FLY');
  }
  // 11 the long shot: the scope, a man at a run far down the street, the round, and he falls
  {
    let foe: Any = null;
    shot(1.5, 'sniper', {
      hud: true,
      hour: GOLDEN,
      setup: async () => {
        notes(true);
        lightHands(2.2, 1.6);
        kit(['mosin9130', ['ammo_762', 10]], { mosin9130: ['pu_scope'] });
        S.hold('primary');
        const me = K(-60);
        S.me(me.x, me.z, yawTo(me, K(40)), 0, me.y);
        foe = man(0, K(6, -6), K(10, 8));
        await run(24);
        hand.set(yawTo(eye(), foe.chest()), pitchTo(eye(), foe.chest()));
        hand.look(-0.3, () => foe.chest().add(fwdOf(foe.yaw).multiplyScalar(0.5)), true, 0);
        say(`sniper: ${flat(eye(), foe.pos).toFixed(0)} m, sees him ${ground.sees(eye(), foe.chest())}`);
      },
      tick: (t, _S, dt) => {
        look(t, dt);
        runner(foe, K(10, 8), 2.6, dt);
        S.key('Mouse2', true);
        when(t, 1.35, 'fire', () => S.tap('Mouse0', 80));
        when(t, 1.62, 'fell', () => {
          if (foe.alive) foe.die(fwdOf(foe.yaw));
          S.feedKill('You', foe.name, 'Mosin 91/30', flat(eye(), foe.pos));
        });
      },
    }, 'ONE SHOT');
  }
  // 12 the way down: the great hall on Level 3, its round door rolling aside
  {
    const op = new Operator(BRACED, 3106, 40);
    const BW = (level: number, rr: number, ff: number, up = 0) => {
      const [x, y, z] = bunkerAt(g.bunker.place as Any, rr, ff, levelY(level) + up);
      return V(x, y, z);
    };
    const site = (s: string, phase: string, left = 300) => g.sites.onSite({ t: 'site', s, phase, left, done: [] });
    let lens = V(0, 0, 0), lens2 = V(0, 0, 0), aim = V(0, 0, 0);
    cleaners.push(() => {
      site('vault', 'idle');
      if (g.bunker.open) g.bunker.setOpen(false, true);
    });
    shot(1.25, 'vault', {
      setup: async () => {
        g.bunker.setOpen(true, true);
        kit(['flashlight']);
        S.hold(null);
        const me = BW(3, -14.8, -24);
        S.me(me.x, me.z, 0, 0, me.y);
        site('vault', 'alarm', SITES.vault.hold);
        lens = BW(3, -9, -17, 1.7);
        lens2 = BW(3, -7.5, -14, 1.7);
        aim = BW(3, 0, VAULT_DOOR.f, VAULT_DOOR.y);
        await run(90);
        site('vault', 'spent', SITES.vault.again);
        await run(50);
        op.reset(lens, aim);
      },
      cam: (t) => op.update(t, lens.clone().lerp(lens2, t / (1.25 * BAR31)), aim),
    }, 'GO DEEPER');
    void BUNKER;
  }
  // 13 night: two of them across the street from one another, the dark lit by their guns
  {
    const op = new Operator(BRACED, 3107, 46);
    let lens = V(0, 0, 0);
    shot(1, 'night', {
      hour: NIGHT,
      setup: async () => {
        const me = K(-30, 0);
        S.me(me.x, me.z, 0, 0, me.y);
        S.parkMe();
        const a = man(1, K(-12, -1.5), K(6, 1.5)), b = man(2, K(6, 1.5), K(-12, -1.5));
        a.foe = b;
        b.foe = a;
        a.skill = b.skill = 0;
        a.crouch = true;
        lens = K(-17, -3.4, 1.3);
        await run(30);
        op.reset(lens, b.chest());
      },
      tick: (t) => {
        const a = S.actor(1) as Any, b = S.actor(2) as Any;
        a.aim = b.aim = true;
        a.face(b.chest());
        b.face(a.chest());
        for (let k = 0; k < 7; k++) when(t, 0.12 + k * 0.2, `a${k}`, () => a.fireAt(b.chest().add(V(0, 0.9, 0)), 0.02));
        for (let k = 0; k < 6; k++) when(t, 0.22 + k * 0.23, `b${k}`, () => b.fireAt(a.chest().add(V(0, 1.1, 0)), 0.02));
      },
      cam: (t) => op.update(t, lens, (S.actor(2) as Any).chest().lerp((S.actor(1) as Any).chest(), 0.45)),
    }, 'AFTER DARK');
  }
  // 14 the squad: three in a line, away from the lens and up the street together
  {
    const op = new Operator(ON_FOOT, 3108, 48);
    shot(1, 'squad', {
      hour: SUNSET,
      setup: async () => {
        S.parkMe();
        for (const k of [0, 1, 2]) man(k, K(-40 - k * 2.4, (k - 1) * 1.1), K(30, (k - 1) * 1.1));
        await run(30);
        const a = S.actor(2) as Any;
        op.reset(a.pos.clone().addScaledVector(fwdOf(a.yaw), -4.5).add(V(0, 1.6, 0)), (S.actor(0) as Any).chest());
      },
      tick: (_t, _S, dt) => { for (const k of [0, 1, 2]) runner(S.actor(k), K(30, (k - 1) * 1.1), 5.6, dt); },
      cam: (t) => {
        const a = S.actor(2) as Any, f = fwdOf(a.yaw);
        return op.update(t, a.pos.clone().addScaledVector(f, -4.2).add(V(0.5, 1.7, 0)), (S.actor(0) as Any).chest());
      },
    }, 'SQUAD UP');
  }
  // 15 the tag off the body, and the game's own clock on it; 16 cashed in
  {
    let body: Any = null;
    const big = piece('x28-clock', '<i>STAY ALIVE</i><b></b>');
    cleaners.push(() => { big.style.display = 'none'; });
    const tagOf = () => g.inv.find((q: Any) => q.id === 'dogtag') as Any;
    shot(1.25, 'tag', {
      hud: true,
      hour: GOLDEN,
      setup: async () => {
        notes(true);
        lightHands(2, 1.4);
        kit(['ak']);
        S.hold(null);
        const q = K(-10, 2);
        body = man(0, q, K(0, 2));
        await run(10);
        body.die(fwdOf(body.yaw));
        const f = fwdOf(body.yaw), s = rightOf(body.yaw), me = q.clone().addScaledVector(f, -1.3).addScaledVector(s, 1.2);
        me.y = floorAt(me.x, me.z, q.y + 0.8);
        S.me(me.x, me.z, yawTo(me, q), -0.5, me.y);
        await run(200);
        hand.set(yawTo(eye(), body.pos), pitchTo(eye(), body.pos.clone().setY(body.pos.y + 0.2)));
      },
      tick: (t, _S, dt) => {
        look(t, dt);
        when(t, 0.55, 'taken', () => {
          const it = makeItem('dogtag') as Any;
          it.owner = body.name;
          it.pid = 'film-31';
          it.holder = undefined;
          g.inv.add(it);
          g.tickTags(0);
          it.held = TAG_HOLD - 4;
          g.inventoryChanged();
        });
      },
      after: (t) => {
        const it = tagOf();
        show(big, t > 0.6 && it ? 1 : 0);
        if (it) big.querySelector('b')!.textContent = tagClock(it);
      },
    }, 'TAKE THE TAG');
    shot(1, 'paid', {
      hud: true,
      chain: true,
      setup: () => {
        const it = tagOf();
        if (it) it.held = TAG_HOLD - 0.35;
      },
      tick: (t, _S, dt) => look(t, dt),
      after: (t) => {
        const it = tagOf();
        show(big, it ? 1 : 0);
        if (it) big.querySelector('b')!.textContent = tagClock(it);
        show(paid, it ? 0 : 1);
        if (!it) paid.style.transform = `scale(${(1.2 - 0.2 * ease((t - 0.35) / 0.2)).toFixed(3)})`;
      },
    });
  }

  // ============================================================ COME PLAY
  plan.end = at * BAR31;
  shot(3, 'end', {
    hour: SUNSET,
    fadeOut: 0.4,
    setup: () => {
      S.parkMe();
      end.style.display = 'none';
    },
    cam: (t) => {
      const q = S.at(537, -371, 0), a = 1.1 + t * 0.03;
      return { p: q.clone().add(V(Math.cos(a) * 150, 95, Math.sin(a) * 150)), l: q, fov: 42 };
    },
    after: (t) => {
      show(end, Math.min(1, t / 0.1));
      (end.firstElementChild!.parentElement as HTMLElement).style.transform = `scale(${(1.1 - 0.1 * ease(t / 0.25)).toFixed(3)})`;
    },
  });
  void NOON; void DRONE;
  return plan;
}
