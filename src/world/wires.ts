// The wires from one street's pole to the next (2026-12-27): every village and country road here has them, and a pole with
// none is a stick. A span joins two of the street's poles (`lamp_pole`, scripts/lamp-pole.mjs) that stand on one side of
// it, three wires to a span, each hanging as a wire does. One mesh for all the map's: each wire is a ribbon turned to the
// eye, never thinner than about a point of the screen, but fainter by as much as it was widened: so it neither breaks up
// into dashes nor stands out far off.
import * as THREE from 'three';
import type { World } from './worldgen';
import { heightAt } from './worldgen';

export const LAMP_POLE = 'lamp_pole';
/** metres over a pole's foot: its wires, and its lamp */
const WIRE_UP = 8.08, LAMP_UP = 4.78;
/** metres from the post to the lamp, over the road; and between the wires on the cross-arm */
const LAMP_OUT = 0.88, APART = 0.54;
/** the longest and the shortest span, metres; how far one hangs, as a share of its length; how near the ground it may come */
const LONG = 78, SHORT = 12, SAG = 0.021, CLEAR = 4.6;
const PIECES = 14;

export interface Pole { x: number; y: number; z: number; rot: number; scale?: number }

/** the lamp of a pole: over the road, under its arm */
export function poleLamp(p: Pole): THREE.Vector3 {
  return new THREE.Vector3(p.x - Math.sin(p.rot) * LAMP_OUT, p.y + LAMP_UP, p.z - Math.cos(p.rot) * LAMP_OUT);
}

/** which poles are joined: each to the nearest on its own side of the road, either way along it */
export function spans(poles: readonly Pole[]): [number, number][] {
  const out: [number, number][] = [], seen = new Set<string>();
  poles.forEach((a, i) => {
    const fx = Math.sin(a.rot), fz = Math.cos(a.rot);
    for (const way of [1, -1]) {
      let best = -1, near = LONG;
      poles.forEach((b, k) => {
        const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
        if (k === i || len >= near || len < SHORT) return;
        if ((dx * fz - dz * fx) * way <= 0 || Math.abs(dx * fx + dz * fz) > len * 0.3 || Math.cos(a.rot - b.rot) < 0.8) return;
        near = len;
        best = k;
      });
      const key = `${Math.min(i, best)}-${Math.max(i, best)}`;
      if (best < 0 || seen.has(key)) continue;
      seen.add(key);
      out.push([i, best]);
    }
  });
  return out;
}

export function makeWires(world: World): THREE.Mesh | null {
  const poles = world.props.filter((p) => p.kind === LAMP_POLE), at: number[] = [], along: number[] = [], side: number[] = [], idx: number[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3();
  for (const [i, k] of spans(poles)) {
    const A = poles[i], B = poles[k], len = Math.hypot(B.x - A.x, B.z - A.z), hang = len * SAG;
    const point = (t: number, off: number, out: THREE.Vector3) => {
      a.set(A.x + Math.sin(A.rot) * off, A.y + WIRE_UP, A.z + Math.cos(A.rot) * off);
      b.set(B.x + Math.sin(B.rot) * off, B.y + WIRE_UP, B.z + Math.cos(B.rot) * off);
      out.lerpVectors(a, b, t).y -= 4 * hang * t * (1 - t);
      return out;
    };
    let low = Infinity;
    for (let t = 0.1; t < 0.95; t += 0.1) low = Math.min(low, point(t, 0, p).y - heightAt(world.surface, p.x, p.z));
    if (low < CLEAR) continue;
    for (const off of [-APART, 0, APART]) {
      const first = at.length / 3;
      for (let n = 0; n <= PIECES; n++) {
        const t = n / PIECES;
        point(t, off, p);
        point(Math.min(1, t + 0.02), off, q).sub(point(Math.max(0, t - 0.02), off, a.clone())).normalize();
        for (const s of [-1, 1]) {
          at.push(p.x, p.y, p.z);
          along.push(q.x, q.y, q.z);
          side.push(s);
        }
        if (n < PIECES) { const v = first + n * 2; idx.push(v, v + 1, v + 2, v + 2, v + 1, v + 3); }
      }
    }
  }
  if (!idx.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geo.setAttribute('along', new THREE.Float32BufferAttribute(along, 3));
  geo.setAttribute('side', new THREE.Float32BufferAttribute(side, 1));
  geo.setIndex(at.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  // (weathered aluminium against the sky is all but black)
  const mat = new THREE.MeshBasicMaterial({ color: 0x15140f, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 along;\nattribute float side;\nvarying float vThin;')
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        vec3 toEye = cameraPosition - position;
        float far = length(toEye), wide = max(0.011, far * 0.00042);
        transformed += normalize(cross(along, toEye)) * side * wide;
        vThin = max(0.16, 0.011 / wide) * (1.0 - smoothstep(420.0, 620.0, far));`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vThin;')
      .replace('#include <opaque_fragment>', 'diffuseColor.a *= vThin;\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'wires';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'wires';
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  return mesh;
}
