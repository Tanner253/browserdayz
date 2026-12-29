// Ladders in the game (2026-10-24, base building's fourth step): a ladder leant on a wall, and the ladder under a hatch.
// Walked into, facing it, W climbs it (the body's own climbing is src/game/player.ts, climbStep); at its top, F climbs
// down it. Ladders stood one on another are climbed as one. Plan v2: "Ladder ... Leans on any wall. Raiders' ladders
// work anywhere too".

import type * as THREE from 'three';
import type { Input } from '../../core/input';
import { audio } from '../../core/audio';
import { shapeOf } from '../../sim/build/solids';
import { inBase } from '../../sim/build/doors';
import { toWorld, worldYaw } from '../../sim/build/snap';
import type { Bases } from '../../sim/build/bases';
import { leant, type Rungs as Line } from '../../sim/ladders';
import { LADDER } from '../rungs';

export interface Climber {
  pos: THREE.Vector3;
  yaw: number;
  dead: boolean;
  climb: Line | null;
  hang: (x: number, y: number, z: number) => void;
}

const card = (head: string, keys: string, kbd?: string) => `<span class="bc">${kbd ? `<kbd>${kbd}</kbd>` : ''}<b>${head}</b><i>${keys}</i></span>`;

export class LadderView {
  private lines: Line[] = [];
  /** ladders that are part of the place and of nobody's base: the bolt-hole's, the chimneys', those up to roofs (src/sim/ladders.ts) */
  fixed: Line[] = [];
  private t = 0;
  /** how many times a foot has come down on a rung by the height one is at, and what the rungs are */
  private steps = NaN;
  private rung: 'wood' | 'metal' = 'metal';

  constructor(private input: Input, private store: () => Bases, private body: () => Climber) {}

  /** the ladders near: every piece with a ladder's line, joined where one stands on another */
  private gather(at: THREE.Vector3) {
    // (the rungs of those are all hung five centimetres off the line)
    const all: Line[] = this.fixed.filter((l) => Math.hypot(l.x - at.x, l.z - at.z) < 30).map((l) => ({ ...l, proud: 0.05 }));
    for (const b of this.store().near(at.x, at.z, 30)) {
      for (const p of b.pieces.values()) {
        const c = shapeOf(p.k).climb;
        if (!c) continue;
        const [x, y, z] = toWorld(b, ...inBase(p, [c.x, 0, c.z]));
        const a = worldYaw(b, p.r), s = Math.sin(a), co = Math.cos(a);
        // (the way out, turned as the piece is: three.js's turn of (x, z) by `a`)
        const nx = c.out[0] * co + c.out[1] * s, nz = -c.out[0] * s + c.out[1] * co;
        all.push({ x, z, nx, nz, y0: y + c.y0, y1: y + c.y1 });
      }
    }
    all.sort((a, b) => a.y0 - b.y0);
    const out: Line[] = [];
    for (const l of all) {
      const under = out.find((o) => Math.hypot(o.x - l.x, o.z - l.z) < 0.05 && o.nx * l.nx + o.nz * l.nz > 0.99 && Math.abs(o.y1 - l.y0) < 0.1);
      if (under) under.y1 = l.y1;
      else out.push({ ...l });
    }
    this.lines = out;
  }

  /** the ladder somebody else is on: hung off its rungs, their feet off the floor (nothing is sent to say so) */
  under(at: THREE.Vector3): Line | null {
    for (const l of this.lines) {
      const rx = at.x - l.x, rz = at.z - l.z, d = rx * l.nx + rz * l.nz + leant(l, at.y);
      if (d > 0.22 && d < 0.68 && Math.abs(rx * l.nz - rz * l.nx) < 0.3 && at.y > l.y0 + 0.12 && at.y < l.y1 - 0.06) return l;
    }
    return null;
  }

  private take(me: Climber, l: Line) {
    me.climb = { ...l };
    this.steps = NaN;
    // (those of the map are steel, and hung off their line; a base's are of planks)
    this.rung = l.proud ? 'metal' : 'wood';
  }

  /** each frame: on a ladder, what the keys do; at one, W into it climbs it, and at its top F climbs down */
  frame(dt: number, ok: boolean): string | null {
    const me = this.body();
    if (me.climb) {
      if (me.dead) me.climb = null;
      // (a boot set down on a rung, quietly, as each foot is seen to take one (rungs.ts), and nothing while one hangs still. It was
      // a creak twice in every second and a half, on steel too: the owner, 2026-12-28, "the ladder climbing sound is annoying and bad")
      if (me.climb) {
        const up = (me.pos.y - me.climb.y0) / LADDER.round, n = Math.floor(up - LADDER.foot.at[0]) + Math.floor(up - LADDER.foot.at[1]);
        if (n !== this.steps && !Number.isNaN(this.steps)) audio.footstep(this.rung, 1.1);
        this.steps = n;
      }
      return me.climb ? card('On the ladder', 'W up · S down · Space lets go') : null;
    }
    if ((this.t -= dt) <= 0) {
      this.t = 0.5;
      this.gather(me.pos);
    }
    if (!ok) return null;
    const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw);
    for (const l of this.lines) {
      const rx = me.pos.x - l.x, rz = me.pos.z - l.z, d = rx * l.nx + rz * l.nz + leant(l, me.pos.y), lat = Math.abs(rx * l.nz - rz * l.nx), feet = me.pos.y;
      // (in front of it, facing it: W climbs)
      if (lat < 0.45 && d > 0.05 && d < 0.95 && feet > l.y0 - 0.4 && feet < l.y1 - 0.3) {
        if (fx * -l.nx + fz * -l.nz > 0.4 && this.input.held('KeyW')) this.take(me, l);
        return null;
      }
      // (at its top, over it: F climbs down)
      if (lat < 0.6 && Math.abs(feet - l.y1) < 0.45 && d > -1.1 && d < 0.5) {
        if (this.input.pressed('KeyF')) {
          const out = 0.5 - leant(l, l.y1 - 0.6);
          this.take(me, l);
          me.hang(l.x + l.nx * out, l.y1 - 0.6, l.z + l.nz * out);
        }
        return card('Climb down', 'the ladder', 'F');
      }
    }
    return null;
  }
}
