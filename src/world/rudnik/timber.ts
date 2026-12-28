// WHAT THE MINING TOWN'S CARPENTERS, SMITHS AND MASONS PUT UP, piece by piece: beams, boards, stairs, handrails, rods,
// rails, each laid where it is said in the world, drawn and solid at once. The works are too big and too particular for
// models (a trestle from one rim to the other, a headframe thirty metres tall): they are built as they were built, of
// sawn timber and rolled iron, with photographed surfaces, a plank a plank. All that is made of one stuff in one part
// of the works is one mesh. What is small (`fine`) is a mesh of its own, not drawn from the far rim.

import * as THREE from 'three';
import { physics } from '../../core/physics';
import { Shape, dice } from '../house/shape';

export type P3 = [number, number, number];
export type Stuff = 'timber' | 'plank' | 'red' | 'char' | 'steel' | 'rust' | 'tin' | 'rail' | 'stone' | 'flag' | 'concrete' | 'brick' | 'linen' | 'kerb' | 'bark' | 'rock' | 'rut' | 'earth' | 'sand' | 'sign';
/** how many metres one picture of each covers */
const TILE: Record<Stuff, number> = { timber: 1.6, plank: 1.7, red: 1.9, char: 1.6, steel: 1.6, rust: 1.8, tin: 2.2, rail: 1, stone: 2.6, flag: 2.2, concrete: 2.4, brick: 1.6, linen: 1.1, kerb: 1.4, bark: 0.9, rock: 3.2, rut: 1, earth: 2.6, sand: 3, sign: 1 };
type Surface = 'wood' | 'metal' | 'concrete';
const SOUND: Record<Stuff, Surface> = { timber: 'wood', plank: 'wood', red: 'wood', char: 'wood', steel: 'metal', rust: 'metal', tin: 'metal', rail: 'metal', stone: 'concrete', flag: 'concrete', concrete: 'concrete', brick: 'concrete', linen: 'wood', kerb: 'concrete', bark: 'wood', rock: 'concrete', rut: 'concrete', earth: 'concrete', sand: 'concrete', sign: 'metal' };

export const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const mix = (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: P3): P3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const long = (a: P3, b: P3) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);

export interface BeamOpts {
  /** a body walks into it */
  solid?: boolean;
  /** which way its top looks, for one that stands on end or lies turned */
  up?: P3;
  /** its ends are seen by nobody */
  open?: boolean;
}

export class Kit {
  /** by part, stuff and whether it is small */
  readonly shapes = new Map<string, Shape>();
  /** which part of the works what is put in now belongs to */
  part = 'town';
  /** what is put in now is small: not drawn from afar */
  fine = false;
  readonly roll: () => number;

  constructor(seed: number) {
    this.roll = dice(seed);
  }

  /** a number between -k and k */
  jog(k: number) {
    return (this.roll() * 2 - 1) * k;
  }

  shape(stuff: Stuff) {
    const key = `${this.part}|${stuff}|${this.fine ? 1 : 0}`;
    let s = this.shapes.get(key);
    if (!s) this.shapes.set(key, (s = new Shape()));
    return s;
  }

  /** what is said in `f` put in as small things */
  small(f: () => void) {
    const was = this.fine;
    this.fine = true;
    f();
    this.fine = was;
    return this;
  }

  /** the way a beam from a to b lies: along, across, over */
  private frame(a: P3, b: P3, up?: P3): [P3, P3, P3] {
    const d = unit(sub(b, a)), s = unit(cross(up ?? (Math.abs(d[1]) > 0.985 ? [0, 0, 1] : [0, 1, 0]), d));
    return [d, s, cross(d, s)];
  }

  /** a squared beam from a to b, w across and h over, its grain along it */
  beam(stuff: Stuff, a: P3, b: P3, w: number, h: number, o: BeamOpts = {}) {
    const [, s, t] = this.frame(a, b, o.up), T = TILE[stuff], L = long(a, b), u0 = this.roll(), v0 = this.roll(), S = this.shape(stuff);
    const at = (p: P3, i: number, j: number): P3 => [p[0] + (s[0] * i * w + t[0] * j * h) / 2, p[1] + (s[1] * i * w + t[1] * j * h) / 2, p[2] + (s[2] * i * w + t[2] * j * h) / 2];
    const v = (k: number) => v0 + (k * L) / T, u = (k: number) => u0 + k / T;
    S.quad(at(a, -1, 1), at(b, -1, 1), at(b, 1, 1), at(a, 1, 1), [u(0), v(0)], [u(0), v(1)], [u(w), v(1)], [u(w), v(0)]);
    S.quad(at(a, 1, -1), at(b, 1, -1), at(b, -1, -1), at(a, -1, -1), [u(0.4), v(0)], [u(0.4), v(1)], [u(0.4 + w), v(1)], [u(0.4 + w), v(0)]);
    S.quad(at(a, 1, -1), at(a, 1, 1), at(b, 1, 1), at(b, 1, -1), [u(0.8), v(0)], [u(0.8 + h), v(0)], [u(0.8 + h), v(1)], [u(0.8), v(1)]);
    S.quad(at(a, -1, -1), at(b, -1, -1), at(b, -1, 1), at(a, -1, 1), [u(1.2), v(0)], [u(1.2), v(1)], [u(1.2 + h), v(1)], [u(1.2 + h), v(0)]);
    if (!o.open) {
      S.quad(at(b, -1, -1), at(b, 1, -1), at(b, 1, 1), at(b, -1, 1), [u(0), v0], [u(w), v0], [u(w), v0 + h / T], [u(0), v0 + h / T]);
      S.quad(at(a, -1, -1), at(a, -1, 1), at(a, 1, 1), at(a, 1, -1), [u(0), v0], [u(0), v0 + h / T], [u(w), v0 + h / T], [u(w), v0]);
    }
    if (o.solid) this.solid(SOUND[stuff], a, b, w, h, o.up);
    return this;
  }

  /** a wall nobody sees along a beam's own line */
  solid(surface: Surface, a: P3, b: P3, w: number, h: number, up?: P3) {
    const [d, s, t] = this.frame(a, b, up), m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...d), new THREE.Vector3(...t), new THREE.Vector3(-s[0], -s[1], -s[2])), q = new THREE.Quaternion().setFromRotationMatrix(m), c = mix(a, b, 0.5);
    physics.addStaticQuat(physics.R.ColliderDesc.cuboid(long(a, b) / 2, h / 2, w / 2), surface, { x: c[0], y: c[1], z: c[2] }, q);
    return this;
  }

  /** a box square to the world */
  box(stuff: Stuff, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, o: { solid?: boolean; not?: string; along?: 'x' | 'y' | 'z' } = {}) {
    this.shape(stuff).box(x0, x1, y0, y1, z0, z1, TILE[stuff], { not: o.not, along: o.along, shift: [this.roll(), this.roll()] });
    if (o.solid) physics.addStatic(physics.R.ColliderDesc.cuboid((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2), SOUND[stuff], { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2 });
    return this;
  }

  /** a face of four corners, anticlockwise as it is looked at, its picture by the metre from its first corner; `both`: seen from behind as well */
  face(stuff: Stuff, a: P3, b: P3, c: P3, d: P3, o: { both?: boolean; shift?: [number, number]; turned?: boolean } = {}) {
    const T = TILE[stuff], [u0, v0] = o.shift ?? [this.roll(), this.roll()], ab = unit(sub(b, a)), n = unit(cross(ab, sub(d, a))), up = cross(n, ab);
    const uv = (p: P3): [number, number] => {
      const q = sub(p, a), x = (q[0] * ab[0] + q[1] * ab[1] + q[2] * ab[2]) / T, y = (q[0] * up[0] + q[1] * up[1] + q[2] * up[2]) / T;
      return o.turned ? [u0 + y, v0 + x] : [u0 + x, v0 + y];
    };
    const S = this.shape(stuff);
    S.quad(a, b, c, d, uv(a), uv(b), uv(c), uv(d));
    if (o.both) S.quad(b, a, d, c, uv(b), uv(a), uv(d), uv(c));
    return this;
  }

  /** a round bar, a rope or a pipe from a to b */
  rod(stuff: Stuff, a: P3, b: P3, r: number, sides = 6, o: { solid?: boolean; r1?: number } = {}) {
    const [, s, t] = this.frame(a, b), T = TILE[stuff], L = long(a, b), v0 = this.roll(), S = this.shape(stuff), r1 = o.r1 ?? r;
    const ring = (p: P3, rr: number, v: number) => Array.from({ length: sides + 1 }, (_, i) => {
      const k = (i / sides) * Math.PI * 2, n = add([s[0] * Math.cos(k), s[1] * Math.cos(k), s[2] * Math.cos(k)], t, Math.sin(k));
      return { p: add(p, n, rr), n, uv: [(i / sides) * Math.max(1, Math.round((6.28 * rr) / T)), v] as [number, number] };
    });
    S.skin([ring(a, r, v0), ring(b, r1, v0 + L / T)]);
    if (r > 0.1) for (const [p, rr, way] of [[b, r1, 1], [a, r, -1]] as const) {
      const pts = ring(p, rr, 0).slice(0, sides).map((q) => q.p);
      S.fan(way > 0 ? pts : pts.reverse(), pts.map((q) => { const e = sub(q, p); return [0.5 + (e[0] * s[0] + e[1] * s[1] + e[2] * s[2]) / T, 0.5 + (e[0] * t[0] + e[1] * t[1] + e[2] * t[2]) / T]; }));
    }
    if (o.solid) this.solid(SOUND[stuff], a, b, r * 1.8, r * 1.8);
    return this;
  }

  /** a rope hung from a to b, so much of its length down in the middle */
  rope(a: P3, b: P3, sag: number, r = 0.02, stuff: Stuff = 'rail') {
    const n = Math.max(2, Math.ceil(long(a, b) / 4)), at = (t: number): P3 => { const p = mix(a, b, t); p[1] -= sag * 4 * t * (1 - t); return p; };
    for (let i = 0; i < n; i++) this.rod(stuff, at(i / n), at((i + 1) / n), r, 4);
    return this;
  }

  /**
   * A floor of boards from a to b, laid across the way, on two bearers; its height is the boards' top. From afar one
   * sheet of planking, near to boards of their own with a finger between them, a few of them sprung or split short.
   */
  deck(a: P3, b: P3, w: number, o: { stuff?: Stuff; bearers?: boolean; gone?: (t: number) => boolean } = {}) {
    const stuff = o.stuff ?? 'plank', [d, s] = this.frame(a, b), L = long(a, b), down = (p: P3, k: number): P3 => [p[0], p[1] - k, p[2]];
    this.beam(stuff, down(a, 0.075), down(b, 0.075), w - 0.12, 0.05, { up: [0, 1, 0] });
    this.solid(SOUND[stuff], down(a, 0.09), down(b, 0.09), w, 0.18);
    if (o.bearers !== false) for (const k of [-1, 1]) this.beam('timber', add(down(a, 0.2), s, k * (w / 2 - 0.22)), add(down(b, 0.2), s, k * (w / 2 - 0.22)), 0.16, 0.2);
    this.small(() => {
      for (let q = 0.1; q < L; ) {
        const bw = 0.17 + this.roll() * 0.07, m = add(a, d, q + bw / 2 - 0.1);
        if (!o.gone?.(q / L)) {
          const e0 = w / 2 + this.jog(0.05) - (this.roll() < 0.05 ? 0.3 : 0), e1 = w / 2 + this.jog(0.05), y = this.jog(0.006);
          const p0 = add(m, s, -e0), p1 = add(m, s, e1);
          this.beam(stuff, [p0[0], p0[1] - 0.025 + y, p0[2]], [p1[0], p1[1] - 0.025 - y, p1[2]], bw, 0.05);
        }
        q += bw + 0.014;
      }
    });
    return this;
  }

  /** a handrail along a line of points: posts, a rail to the hand, one to the knee */
  rail(line: P3[], o: { stuff?: Stuff; h?: number; every?: number } = {}) {
    const stuff = o.stuff ?? 'timber', h = o.h ?? 1.02, iron = stuff === 'steel' || stuff === 'rust', up = (p: P3, k: number): P3 => [p[0], p[1] + k, p[2]];
    this.small(() => {
      for (let i = 0; i + 1 < line.length; i++) {
        const [a, b] = [line[i], line[i + 1]], n = Math.max(1, Math.round(long(a, b) / (o.every ?? 1.9)));
        for (let k = i ? 1 : 0; k <= n; k++) { const p = mix(a, b, k / n); if (iron) this.rod(stuff, up(p, -0.2), up(p, h), 0.025, 5); else this.beam(stuff, up(p, -0.25), up(p, h + 0.03), 0.09, 0.09, { up: unit([b[0] - a[0], 0, b[2] - a[2]]) }); }
        for (const [y, t] of [[h, 0.1], [h * 0.52, 0.08]]) { if (iron) this.rod(stuff, up(a, y), up(b, y), 0.022, 5); else this.beam(stuff, up(a, y), up(b, y + this.jog(0.02)), 0.045, t); this.solid(SOUND[stuff], up(a, y), up(b, y), 0.08, 0.1); }
      }
    });
    return this;
  }

  /**
   * A flight of stairs between two spots, its top step level with what it comes up to. A body goes up a slope under
   * the treads' edges. `rail`: which sides have a handrail, as one goes up.
   */
  stairs(top: P3, foot: P3, w: number, o: { stuff?: Stuff; rail?: 'both' | 'left' | 'right' | 'none'; closed?: boolean; iron?: boolean } = {}) {
    const stuff = o.stuff ?? 'plank', rise = top[1] - foot[1], n = Math.max(2, Math.round(rise / 0.19)), dx = top[0] - foot[0], dz = top[2] - foot[2], run = Math.hypot(dx, dz), f: P3 = [dx / run, 0, dz / run], s: P3 = [f[2], 0, -f[0]], go = run / n;
    const frame: Stuff = o.iron ? 'rust' : 'timber';
    if (stuff === 'stone' || stuff === 'flag') {
      // (steps of stone, solid to the ground)
      for (let i = 0; i < n; i++) {
        const y = foot[1] + ((i + 1) * rise) / n, m = add(foot, f, go * (i + 0.5));
        this.beam(stuff, add([m[0], y - 0.35, m[2]], s, -w / 2 + this.jog(0.04)), add([m[0], y - 0.35, m[2]], s, w / 2 + this.jog(0.04)), go + 0.06, 0.7);
      }
    } else {
      for (const k of [-1, 1]) this.beam(frame, add([foot[0], foot[1] - 0.1, foot[2]], s, k * (w / 2 - 0.03)), add([top[0], top[1] - 0.16, top[2]], s, k * (w / 2 - 0.03)), 0.07, 0.3);
      this.small(() => {
        for (let i = 0; i < n; i++) {
          const y = foot[1] + ((i + 1) * rise) / n, m = add(foot, f, go * (i + 0.5));
          this.beam(stuff, add([m[0], y - 0.025, m[2]], s, -w / 2 + 0.03), add([m[0], y - 0.025, m[2]], s, w / 2 - 0.03), go + 0.05, 0.05);
        }
      });
    }
    // (the slope a body walks lies on the steps' edges: it begins a step before the foot and ends a step before the top, whose step is flat)
    const l = Math.hypot(rise, run), nrm: P3 = [(-f[0] * rise) / l, run / l, (-f[2] * rise) / l], t2 = 0.1;
    this.solid(SOUND[stuff], add(add(foot, f, -go), nrm, -t2), add(add(top, f, -go), nrm, -t2), w, t2 * 2);
    this.solid(SOUND[stuff], add([top[0], top[1] - 0.1, top[2]], f, -go - 0.05), [top[0], top[1] - 0.1, top[2]], w, 0.2);
    if (o.rail && o.rail !== 'none') for (const [side, k] of [['left', 1], ['right', -1]] as const) if (o.rail === 'both' || o.rail === side)
      this.rail([add([foot[0], foot[1] + 0.12, foot[2]], s, k * (w / 2)), add([top[0], top[1] + 0.05, top[2]], s, k * (w / 2))], { stuff: frame, h: 0.95 });
    return this;
  }

  /** a wheel about `c`, its axle along `axis`: a rim, a boss and spokes */
  wheel(stuff: Stuff, c: P3, axis: P3, r: number, o: { rim?: number; deep?: number; spokes?: number; from?: number; spoke?: Stuff } = {}) {
    const ax = unit(axis), [, s, t] = this.frame([0, 0, 0], ax), n = Math.max(10, Math.round(r * 11)), rim = o.rim ?? 0.06, deep = o.deep ?? 0.07, spokes = o.spokes ?? 8;
    const at = (k: number, q: number): P3 => add(add(c, s, Math.cos(k) * q), t, Math.sin(k) * q);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, m = (a + b) / 2;
      this.beam(stuff, at(a, r - rim / 2), at(b, r - rim / 2), deep, rim, { up: sub(at(m, 1), c), open: true });
    }
    for (let i = 0; i < spokes; i++) { const a = (o.from ?? 0) + (i / spokes) * Math.PI * 2; this.rod(o.spoke ?? stuff, c, at(a, r - rim), Math.max(0.018, r * 0.022), 5); }
    return this.rod(stuff, add(c, ax, -deep * 0.9), add(c, ax, deep * 0.9), Math.max(0.05, r * 0.11), 8);
  }

  /** two rails on their sleepers along a line of points (the height that of the ground or the deck under them) */
  track(line: P3[], o: { sleepers?: boolean } = {}) {
    const G = 0.36;
    for (let i = 0; i + 1 < line.length; i++) {
      const a = line[i], b = line[i + 1], [, s] = this.frame(a, b), over = (p: P3, y: number, k: number): P3 => add([p[0], p[1] + y, p[2]], s, k);
      for (const k of [-G, G]) this.beam('rail', over(a, 0.13, k), over(b, 0.13, k), 0.06, 0.1, { open: i > 0 && i + 2 < line.length });
      if (o.sleepers !== false) this.small(() => {
        const n = Math.max(1, Math.round(long(a, b) / 0.75));
        for (let j = 0; j < n; j++) { const p = mix(a, b, (j + 0.5) / n); this.beam('timber', over(p, 0.02, -0.66 + this.jog(0.05)), over(p, 0.02, 0.66 + this.jog(0.05)), 0.19, 0.13); }
      });
    }
    return this;
  }
}
