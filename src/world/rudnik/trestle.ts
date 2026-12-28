// THE CROSSINGS: the ore railway's trestle from rim to rim, a truss of it over the road and the river; the tipple at its
// south end, its bin over the road; the plank bridge down by the post. Open to anybody who will walk them: a trestle is
// eighty metres in everyone's sight, so there are carts, sheets of iron and stacked sleepers on it to get behind, and
// two refuges out to the side as there are on any such bridge.

import { BRIDGE, TIPPLE, TRESTLE } from '../../sim/rudnik-works';
import { hang } from './signs';
import { mix, type Kit, type P3 } from './timber';

type Ground = (x: number, z: number) => number;

/** a post to the ground from (x, y, z), leaning by dx and dz to the metre, on a block of stone */
export function postDown(k: Kit, ground: Ground, x: number, y: number, z: number, r: number, dx = 0, dz = 0, stuff: 'timber' | 'rust' = 'timber'): P3 {
  // (where it meets the ground: the lean carries it out, so the ground is asked again from there)
  let g = ground(x, z);
  for (let i = 0; i < 3; i++) g = ground(x + dx * (y - g), z + dz * (y - g));
  const f: P3 = [x + dx * (y - g), g, z + dz * (y - g)];
  k.beam(stuff, [f[0] + dx * 0.3, g - 0.3, f[2] + dz * 0.3], [x, y, z], r, r, { solid: true, up: [0, 0, 1] });
  k.box('concrete', f[0] - r * 1.2, f[0] + r * 1.2, g - 0.9, g + 0.22, f[2] - r * 1.2, f[2] + r * 1.2, { solid: true });
  return f;
}

/** one bent of the trestle: a cap on two plumb posts and two leaning, girts across it and braces between them */
function bent(k: Kit, ground: Ground, z: number) {
  const { x, y } = TRESTLE, top = y - 1.05;
  k.beam('timber', [x - 2.3, y - 0.87, z], [x + 2.3, y - 0.87, z], 0.36, 0.36);
  const feet = [[-1.95, -0.17], [-0.75, 0], [0.75, 0], [1.95, 0.17]].map(([o, lean]) => ({ o, lean, f: postDown(k, ground, x + o, top, z, 0.32, lean) }));
  const low = Math.max(...feet.map((q) => q.f[1])) + 0.7, tiers = Math.max(1, Math.round((top - low) / 4.2)), wide = (h: number) => 1.95 + (top - h) * 0.17;
  for (let t = 0; t < tiers; t++) {
    const a = low + ((top - low) * t) / tiers, b = low + ((top - low) * (t + 1)) / tiers;
    for (const s of [-1, 1]) {
      k.beam('timber', [x - wide(a) - 0.25, a, z + s * 0.24], [x + wide(a) + 0.25, a, z + s * 0.24], 0.1, 0.26);
      k.beam('timber', [x - s * wide(a), a, z + s * 0.23], [x + s * wide(b), b - 0.1, z + s * 0.23], 0.08, 0.22);
    }
  }
  return low;
}

export function buildTrestle(k: Kit, ground: Ground) {
  const T = TRESTLE, { x, y } = T;
  k.part = 'bridge';
  // the deck, in lengths from bent to bent; a board gone here and there, never two together
  const cuts = [T.z0 - 1.2, ...T.bents, T.z1 + 1.2];
  let sprung = 0;
  for (let i = 0; i + 1 < cuts.length; i++) k.deck([x, y, cuts[i]], [x, y, cuts[i + 1]], T.half * 2, { bearers: false, gone: () => { sprung = sprung > 0 ? sprung - 1 : k.roll() < 0.03 ? 9 : 0; return sprung === 9; } });
  // the stringers, two under the track and one under the footway, and the sleepers' ends out past the boards
  for (const o of [-1.7, -0.45, 1.25]) k.beam('timber', [x + o, y - 0.45, T.z0 - 1.6], [x + o, y - 0.45, T.z1 + 1.6], 0.26, 0.46);
  for (let z = T.z0; z < T.z1; z += 2.4) k.beam('timber', [x - 2.25, y - 0.17, z], [x + 2.25, y - 0.17, z], 0.2, 0.18);
  for (const z of T.bents) bent(k, ground, z);
  // the sway braces from bent to bent, and the walings that tie them, but where the truss is
  for (let i = 0; i + 1 < T.bents.length; i++) {
    const a = T.bents[i], b = T.bents[i + 1];
    if (b - a > 12) continue;
    const deep = Math.min(6, y - 1.6 - Math.max(ground(x, a), ground(x, b)));
    if (deep < 2) continue;
    for (const s of [-1, 1]) {
      const o = x + s * (1.95 + deep * 0.17 + 0.2);
      k.beam('timber', [x + s * 2.15, y - 1.2, a], [o, y - 1.05 - deep, b], 0.1, 0.22).beam('timber', [x + s * 2.15, y - 1.2, b], [o, y - 1.05 - deep, a], 0.1, 0.22).beam('timber', [o, y - 1.05 - deep, a - 0.4], [o, y - 1.05 - deep, b + 0.4], 0.12, 0.24);
    }
  }
  // THE TRUSS over the road and the water: iron under the deck, its lower chord tied, its panels braced each way
  {
    const a = -452, b = -430, n = 6, lo = y - 4.0, hi = y - 0.78;
    for (const s of [-1.5, 1.5]) {
      k.beam('rust', [x + s, hi, a], [x + s, hi, b], 0.26, 0.24).beam('rust', [x + s, lo, a + 3.67], [x + s, lo, b - 3.67], 0.24, 0.22);
      for (let i = 0; i <= n; i++) {
        const z = a + ((b - a) * i) / n, end = i === 0 || i === n;
        if (!end) k.beam('rust', [x + s, lo, z], [x + s, hi, z], 0.14, 0.14);
        if (i < n) { const z1 = a + ((b - a) * (i + 1)) / n, down = i < n / 2; k.beam('rust', [x + s, i === 0 ? hi : down ? hi : lo, z], [x + s, i === n - 1 ? hi : down ? lo : hi, z1], 0.16, 0.1); }
      }
    }
    for (let i = 1; i < n; i++) { const z = a + ((b - a) * i) / n, z1 = a + ((b - a) * (i + 1)) / n; k.beam('rust', [x - 1.5, lo, z], [x + 1.5, lo, z], 0.14, 0.12); if (i < n - 1) k.beam('rust', [x - 1.5, lo, z], [x + 1.5, lo, z1], 0.08, 0.06); }
  }
  // the abutments: stone, let into the rim
  for (const [z0, z1] of [[T.z0 - 1.6, T.z0 + 0.9], [T.z1 - 0.9, T.z1 + 1.6]]) k.box('stone', x - 2.6, x + 2.6, Math.min(ground(x - 2, z0), ground(x + 2, z1), ground(x, z1), ground(x, z0)) - 1.5, y - 0.68, z0, z1, { solid: true });
  // the handrails, a length of the east one carried away over the water
  const w = T.half + 0.02;
  k.rail([[x - w, y, T.z0 + 0.3], [x - w, y, T.z1 - 0.3]], { every: 2.4 });
  k.rail([[x + w, y, T.z0 + 0.3], [x + w, y, -469.3]], { every: 2.4 }).rail([[x + w, y, -466.7], [x + w, y, -447.6]], { every: 2.4 }).rail([[x + w, y, -444.2], [x + w, y, -431.3]], { every: 2.4 }).rail([[x + w, y, -428.7], [x + w, y, T.z1 - 0.3]], { every: 2.4 });
  // the refuges, out to the east on struts: drums and a sheet of iron in the one, sandbags of ore in the other
  for (const z of [-468, -430]) {
    k.deck([x + w, y, z], [x + w + 1.7, y, z], 2.5, { bearers: true });
    k.rail([[x + w, y, z - 1.25], [x + w + 1.68, y, z - 1.25], [x + w + 1.68, y, z + 1.25], [x + w, y, z + 1.25]], { every: 1.3 });
    for (const o of [-1.0, 1.0]) k.beam('timber', [x + 1.9, y - 2.4, z + o * 0.4], [x + w + 1.5, y - 0.3, z + o], 0.14, 0.18);
    k.beam('tin', [x + w + 1.6, y + 0.5, z - 1.2], [x + w + 1.6, y + 0.5, z + 1.2], 0.03, 0.98, { solid: true });
  }
  // sheets of iron wired to the rails, sleepers left stacked: something to get behind, by turns on either side
  for (const [s, z, L] of [[-1, -481, 2.6], [1, -476.4, 2], [-1, -462, 2.2], [1, -456, 2.8], [-1, -441, 2], [1, -437.4, 2.4], [-1, -424, 2.6], [1, -417.6, 2]]) k.beam('tin', [x + s * (w - 0.05), y + 0.5, z - L / 2], [x + s * (w - 0.07), y + 0.52, z + L / 2], 0.03, 0.96, { solid: true });
  for (const [z, n] of [[-471.5, 3], [-448.6, 2], [-420.4, 3]]) for (let i = 0; i < n; i++) for (const o of [0, 0.27, 0.54]) k.beam('timber', [x + 0.85 + o + k.jog(0.03), y + 0.12 + i * 0.22, z - 0.72], [x + 0.85 + o + k.jog(0.03), y + 0.12 + i * 0.22, z + 0.72], 0.25, 0.21, { solid: true });
  hang(k, 'shut', [x + 0.6, y + 1.35, T.z1 + 1.9], 0.05, 1.5);
  for (const o of [-0.1, 1.3]) k.beam('timber', [x + o, y - 0.5, T.z1 + 1.83], [x + o, y + 1.75, T.z1 + 1.83], 0.09, 0.09);
}

export function buildTipple(k: Kit, ground: Ground) {
  const P = TIPPLE, y = P.y, zm = (P.z0 + P.z1) / 2;
  k.part = 'bridge';
  for (const [z0, z1] of [[P.z0, zm], [zm, P.z1]]) k.deck([P.x0, y, (z0 + z1) / 2], [P.x1, y, (z0 + z1) / 2], z1 - z0, { bearers: false });
  const xs = [-2059.4, -2055, -2050.35], zs = [P.z0 + 0.25, zm, P.z1 - 0.25];
  for (const z of zs) k.beam('timber', [P.x0 - 0.2, y - 0.32, z], [P.x1 + 0.3, y - 0.32, z], 0.24, 0.4);
  for (const x of xs) {
    k.beam('timber', [x, y - 0.66, P.z0], [x, y - 0.66, P.z1], 0.28, 0.28);
    for (const z of zs) postDown(k, ground, x, y - 0.8, z, 0.28);
    const lo = Math.max(...zs.map((z) => ground(x, z))) + 0.5;
    if (y - lo > 2.2) for (const [a, b] of [[zs[0], zs[1]], [zs[1], zs[2]]]) k.beam('timber', [x + 0.18, lo, a], [x + 0.18, y - 1, b], 0.08, 0.2).beam('timber', [x - 0.18, lo, b], [x - 0.18, y - 1, a], 0.08, 0.2);
  }
  // the bin's house at its end: posts, a roof of iron, boards to the west and to the river
  const r0 = -2056.4, r1 = P.x1, eave = y + 3.1, ridge = y + 4.3;
  for (const x of [r0, -2053.2, r1 - 0.15]) for (const z of [P.z0 + 0.15, P.z1 - 0.15]) k.beam('timber', [x, y - 0.2, z], [x, eave, z], 0.18, 0.18, { solid: true });
  for (const z of [P.z0 + 0.15, P.z1 - 0.15]) k.beam('timber', [r0 - 0.3, eave, z], [r1 + 0.3, eave, z], 0.16, 0.2);
  for (const s of [-1, 1]) {
    const e = zm + s * ((P.z1 - P.z0) / 2 + 0.5);
    k.beam('tin', [(r0 + r1) / 2, ridge, zm], [(r0 + r1) / 2, eave - 0.05, e], r1 - r0 + 1, 0.04, { solid: true });
  }
  for (const x of [r0, r1 - 0.15]) k.beam('timber', [x, eave, P.z0], [x, ridge, zm], 0.12, 0.16).beam('timber', [x, eave, P.z1], [x, ridge, zm], 0.12, 0.16).beam('timber', [x, eave, zm], [x, ridge, zm], 0.12, 0.12);
  k.box('plank', r0, r1, y, y + 1.15, P.z0 + 0.03, P.z0 + 0.09, { solid: true, along: 'x' }).box('plank', r1 - 0.12, r1 - 0.06, y, y + 1.3, P.z0 + 0.1, -396.6, { solid: true, along: 'z' });
  // THE BIN: a funnel of plate hung under the floor, its mouth over the road's side; the chute from it, on a trestle leg
  const f0: P3[] = [[-2054.6, y - 0.12, zm - 1.5], [-2051.6, y - 0.12, zm - 1.5], [-2051.6, y - 0.12, zm + 1.5], [-2054.6, y - 0.12, zm + 1.5]], f1: P3[] = [[-2052.6, 10.7, zm - 0.5], [-2051.6, 10.7, zm - 0.5], [-2051.6, 10.7, zm + 0.5], [-2052.6, 10.7, zm + 0.5]];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; k.face('rust', f1[i], f0[i], f0[j], f1[j], { both: true }); }
  const c0: P3 = [-2052.2, 10.5, zm], c1: P3 = [-2041.4, 4.9, zm];
  k.beam('rust', c0, c1, 1.0, 0.05, { solid: true });
  for (const s of [-0.5, 0.5]) k.beam('rust', [c0[0], c0[1] + 0.22, zm + s], [c1[0], c1[1] + 0.22, zm + s], 0.04, 0.46);
  for (const t of [0.42, 0.9]) { const p = mix(c0, c1, t); for (const s of [-0.62, 0.62]) postDown(k, ground, p[0], p[1] + 0.1, zm + s, 0.16, 0, 0); k.beam('timber', [p[0], p[1] - 0.12, zm - 0.8], [p[0], p[1] - 0.12, zm + 0.8], 0.16, 0.16); }
  // (the grizzly over the bin: bars a boot will not go through)
  for (let i = 0; i < 9; i++) k.beam('rail', [-2054.7, y + 0.03, zm - 1.4 + i * 0.35], [-2051.5, y + 0.03, zm - 1.4 + i * 0.35], 0.07, 0.07);
  k.track([[TRESTLE.rail, y, TRESTLE.z1 + 1], [TRESTLE.rail, ground(TRESTLE.rail, -407) + 0.06, -407], [-2066.2, y - 0.05, -403.6], [-2064.4, y - 0.02, -401.2], [-2061.6, y, zm], [-2051.4, y, zm]]);
  k.rail([[P.x0 + 1, y, P.z0], [r0, y, P.z0]]).rail([[P.x0 + 1, y, P.z1], [-2051.8, y, P.z1]]);
  hang(k, 'load', [-2047.4, 8.6, zm + 0.78], 0, 2.2);
}

export function buildBridge(k: Kit, ground: Ground) {
  const B = BRIDGE, { x, y } = B;
  k.part = 'river';
  let n = 0;
  k.deck([x, y, B.z0], [x, y, B.z1], B.half * 2, { gone: () => { n = n > 0 ? n - 1 : k.roll() < 0.06 ? 7 : 0; return n === 7; } });
  k.deck([x, ground(x, B.z0 - 1.7) + 0.03, B.z0 - 1.7], [x, y, B.z0 + 0.05], B.half * 2 - 0.2, { bearers: false }).deck([x, y, B.z1 - 0.05], [x, ground(x, B.z1 + 1.7) + 0.03, B.z1 + 1.7], B.half * 2 - 0.2, { bearers: false });
  for (const z of [B.z0 + 0.3, -485.2, -481.8, -478.6, B.z1 - 0.3]) {
    for (const s of [-0.85, 0.85]) k.rod('timber', [x + s * 1.12, Math.min(-3.4, ground(x + s, z)) - 1.2, z], [x + s, y - 0.3, z], 0.13, 8, { solid: true });
    k.rod('timber', [x - 1.35, y - 0.38, z], [x + 1.35, y - 0.38, z], 0.11, 7);
    if (z === -485.2 || z === -478.6) k.beam('timber', [x - 0.95, y - 1.7, z + 0.13], [x + 0.9, y - 0.5, z + 0.13], 0.05, 0.14);
  }
  k.rail([[x - B.half, y, B.z0 + 0.1], [x - B.half, y, B.z1 - 0.1]], { every: 2.1 }).rail([[x + B.half, y, B.z0 + 0.1], [x + B.half, y, -483]], { every: 2.1 });
  // (sheets of iron on the rail to the west: whoever crosses is looked down on from both rims)
  k.beam('tin', [x - B.half + 0.05, y + 0.48, -486.4], [x - B.half + 0.05, y + 0.5, -484], 0.03, 0.94, { solid: true }).beam('tin', [x - B.half + 0.05, y + 0.5, -481], [x - B.half + 0.05, y + 0.48, -478.2], 0.03, 0.94, { solid: true });
}
