// Lakes and rivers, drawn (the owner, 2026-10-16: "i want lakes and rivers as well in natural spots in the map since we
// now have water"). Where they are and how deep is src/sim/water.ts, from the world's `water`; this only draws them.
//
//   const water = new Waterways(scene, atmo, world.water, groundAt, { seaLevel });   // after atmo.init, while loading
//   water.update(dt, camera.position, camera);                                        // each frame
//   water.reach = drawDistance;
//
// A lake is the sea's own surface (src/world/ocean.ts) over the lake's box, in a calmer look, coloured by the depth of
// the ground under it, and nothing past its outline. A river is a ribbon laid along its middle line at its water's
// height, in pieces of RIVER.piece metres (each out of view or out of reach is not drawn), a little wider than its water
// so that its edge is where the bank comes up through it; what is on it runs down it at the river's own pace, faster in
// its middle and where it falls; and where it runs into a lake or the sea it thins away into that water, so that the two
// meet without a seam. How they all look is src/world/water-shade.ts.
//
// What touches the water is told here (`stir`): the rings run out from it (src/world/ripples.ts).

import * as THREE from 'three';
import type { Atmosphere } from './atmosphere';
import { Ocean, ROOMS_GLSL, roomsFor, sharedWaves, skyOf } from './ocean';
import { LAKE_LOOK, PEAT_LOOK, RIVER_LOOK, SWAMP_LOOK, WATER_MAIN, WATER_PARS, lookOf, wetMaterial } from './water-shade';
import { behind } from './water-behind';
import { WADE, inside, type River, type WaterRoom, type Waters } from '../sim/water';
import { weatherUniforms } from './weather-paint';

/** The mist on a swamp: its sheets' heights over the water and how thick each is, at its thickest (dusk and dawn). */
export const SWAMP_MIST = { sheets: [0.25, 0.7, 1.3], thick: [0.55, 0.4, 0.22], day: 0.1 };

/** How a river is laid (its look is RIVER_LOOK, src/world/water-shade.ts). */
export const RIVER = {
  /** metres between the points it is laid through along its way, and how many across it */
  step: 3,
  /** and through a brook, whose steps are a pace long */
  fine: 0.7,
  across: 9,
  /** metres either side past its water's edge that the ribbon reaches (under the bank, where the ground hides it) */
  margin: 3,
  /** metres of river to a piece: a piece is drawn or not as a whole */
  piece: 150,
  /** metres over which it thins away into a lake or the sea it runs into */
  fade: 28,
  /** a fall of this share (metres in a metre) and more is white water */
  white: 0.09,
};

export class Waterways {
  readonly group = new THREE.Group();
  readonly lakes: Ocean[] = [];
  private pieces: { mesh: THREE.Mesh; wet?: THREE.Mesh; c: THREE.Vector3; r: number }[] = [];
  private mists: THREE.ShaderMaterial[] = [];
  private material: THREE.ShaderMaterial;
  private wet: THREE.ShaderMaterial;
  private time = 0;
  private reachNow = Infinity;

  constructor(
    scene: THREE.Scene,
    private atmo: Atmosphere,
    waters: Waters,
    ground: (x: number, z: number) => number,
    o: { seaLevel?: number } = {},
  ) {
    for (const lake of waters.lakes) {
      const xs = lake.outline.map((p) => p[0]), zs = lake.outline.map((p) => p[1]);
      this.lakes.push(
        new Ocean(scene, atmo, {
          seaLevel: lake.level,
          x0: Math.min(...xs) - 6, x1: Math.max(...xs) + 6, z0: Math.min(...zs) - 6, z1: Math.max(...zs) + 6,
          tile: 128,
          cell: 2,
          depthAt: (x, z) => (inside(lake.outline, x, z) ? lake.level - ground(x, z) : -1),
          look: { ...(lake.swamp ? SWAMP_LOOK : lake.peat ? PEAT_LOOK : LAKE_LOOK), cut: true },
          rooms: waters.rooms,
        }),
      );
      if (lake.swamp) this.mistOver(scene, lake.level, lake.outline, waters.rooms);
    }
    const fog = scene.fog as THREE.FogExp2 | null, w = sharedWaves();
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        // (its waves run up it as the water carries them down: they stand nearly still, as a stream's do)
        ...lookOf(RIVER_LOOK, [0, -1]),
        uWaves: { value: w.tex },
        uTime: { value: 0 },
        uSunDir: { value: atmo.sunDir },
        uSun: { value: new THREE.Color() },
        uSky: { value: 1 },
        envMap: { value: null },
        fogColor: { value: fog ? fog.color : new THREE.Color() },
        fogDensity: atmo.seconds,
      uWeather: weatherUniforms.uWeather,
      },
      defines: fog ? { USE_FOG: '', FOG_EXP2: '' } : {},
      vertexShader: RIVER_VERTEX,
      fragmentShader: RIVER_FRAGMENT,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: true,
      fog: false,
      // (a hair nearer the eye than the lake or the sea it runs into, where the two lie at one height)
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    });
    skyOf(atmo, this.material);
    this.wet = wetMaterial(this.material.uniforms, { WATER_LEANS: '' }, RIVER_VERTEX, false);
    const into = (x: number, z: number, y: number) =>
      (o.seaLevel !== undefined && y <= o.seaLevel + 0.3) || waters.lakes.some((l) => Math.abs(l.level - y) < 0.4 && inside(l.outline, x, z));
    for (const river of waters.rivers) for (const piece of riverPieces(river, ground, into)) {
      const mesh = new THREE.Mesh(piece, this.material);
      mesh.name = `river ${river.name ?? ''}`;
      mesh.matrixAutoUpdate = false;
      behind.watch(mesh);
      this.group.add(mesh);
      piece.computeBoundingSphere();
      const wet = new THREE.Mesh(piece, this.wet);
      wet.matrixAutoUpdate = false;
      wet.renderOrder = 1;
      wet.name = 'wet bank';
      this.group.add(wet);
      this.pieces.push({ mesh, wet, c: piece.boundingSphere!.center, r: piece.boundingSphere!.radius });
    }
    this.group.name = 'rivers';
    scene.add(this.group);
  }

  /**
   * Mist over a swamp: sheets of it a little over the water, drifting, thickest at dusk and dawn, thinning toward the
   * swamp's edge and away from an eye that is in it (it is seen as a haze, never as a sheet). Each sheet is laid on
   * a grid of 10 m over the swamp, thinning over the 30 m in from its shore (as one square thinning to the square's
   * sides it drew a rectangle on the swamp from the sky, the owner: "too ugly").
   */
  private mistOver(scene: THREE.Scene, level: number, shore: [number, number][], rooms?: WaterRoom[]) {
    const xs = shore.map((p) => p[0]), zs = shore.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const fog = scene.fog as THREE.FogExp2 | null, inRooms = roomsFor(rooms, { x0, x1, z0, z1 }, level);
    const mist = new THREE.ShaderMaterial({
      defines: inRooms.defines,
      uniforms: { ...inRooms.uniforms, uWaves: { value: sharedWaves().tex }, uTime: { value: 0 }, uMist: { value: 0 }, fogColor: { value: fog ? fog.color : new THREE.Color(0.6, 0.65, 0.7) } },
      vertexShader: /* glsl */ `
        attribute float aThick;
        varying vec3 vP;
        varying float vThick;
        void main() {
          vP = position;
          vThick = aThick;
          gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 );
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uWaves;
        uniform float uTime;
        uniform float uMist;
        uniform vec3 fogColor;
        varying vec3 vP;
        varying float vThick;
        ${ROOMS_GLSL}
        void main() {
          vec2 p = vP.xz;
          // (none in a room: a room's air is its own)
          #ifdef SEA_ROOMS
            for ( int i = 0; i < SEA_ROOMS; i++ ) if ( fromRoom( i, p ) < 0.0 ) discard;
          #endif
          float n = texture2D( uWaves, p * 0.006 + vec2( uTime * 0.0035, uTime * 0.002 ) ).b * 0.6 + texture2D( uWaves, p * 0.019 - vec2( uTime * 0.006, 0.0 ) ).b * 0.4;
          float a = uMist * vThick * smoothstep( 0.3, 0.75, n ) * smoothstep( 1.5, 9.0, distance( cameraPosition, vP ) );
          gl_FragColor = vec4( fogColor * 1.15 * a, a );
        }`,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      fog: false,
    });
    // (how far in from the shore each point of the grid is: nothing outside it)
    const G = 10, nx = Math.ceil((x1 - x0) / G) + 1, nz = Math.ceil((z1 - z0) / G) + 1, edge = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + i * G, z = z0 + j * G;
      if (!inside(shore, x, z)) continue;
      let d = Infinity;
      for (let k = 0; k < shore.length; k++) {
        const [ax, az] = shore[k], [bx, bz] = shore[(k + 1) % shore.length], ex = bx - ax, ez = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
        d = Math.min(d, Math.hypot(x - ax - ex * u, z - az - ez * u));
      }
      const t = Math.min(1, d / 30);
      edge[j * nx + i] = t * t * (3 - 2 * t);
    }
    const quads: number[] = [], thick: number[] = [];
    SWAMP_MIST.sheets.forEach((h, s) => {
      const y = level + h;
      for (let j = 0; j + 1 < nz; j++) for (let i = 0; i + 1 < nx; i++) {
        const c = [j * nx + i, j * nx + i + 1, (j + 1) * nx + i, (j + 1) * nx + i + 1];
        if (c.every((k) => edge[k] === 0)) continue;
        for (const k of [c[0], c[2], c[1], c[1], c[2], c[3]]) {
          quads.push(x0 + (k % nx) * G, y, z0 + Math.floor(k / nx) * G);
          thick.push(SWAMP_MIST.thick[s] * edge[k]);
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(quads, 3));
    g.setAttribute('aThick', new THREE.Float32BufferAttribute(thick, 1));
    g.computeBoundingSphere();
    this.mists.push(mist);
    const mesh = new THREE.Mesh(g, mist);
    mesh.name = 'swamp mist';
    mesh.matrixAutoUpdate = false;
    // (after the water it lies over)
    mesh.renderOrder = 2;
    this.group.add(mesh);
    this.pieces.push({ mesh, c: g.boundingSphere!.center, r: g.boundingSphere!.radius });
  }

  /** tiles and pieces further than this from the eye are not drawn: the draw distance */
  get reach() {
    return this.reachNow;
  }
  set reach(m: number) {
    this.reachNow = m;
    for (const l of this.lakes) l.reach = m;
  }

  update(dt: number, eye: THREE.Vector3, camera?: THREE.Camera) {
    this.time += dt;
    for (const l of this.lakes) l.update(dt, eye, camera);
    const u = this.material.uniforms;
    u.uTime.value = this.time % 3600;
    u.uSun.value.copy(this.atmo.sunTint).multiplyScalar(this.atmo.sunNow);
    u.uSky.value = this.atmo.skySeen;
    if (!u.envMap.value) skyOf(this.atmo, this.material);
    else u.envMap.value = this.atmo.skyLight;
    // (a swamp's mist is thickest as the light comes and goes: night is 0 by day, 1 at night, between at dusk and dawn)
    const n = Math.min(1, Math.max(0, this.atmo.night)), thick = SWAMP_MIST.day + (1 - SWAMP_MIST.day) * Math.pow(Math.sin(Math.PI * Math.min(1, n * 1.25)), 0.7);
    for (const m of this.mists) {
      m.uniforms.uTime.value = this.time % 3600;
      m.uniforms.uMist.value = thick;
    }
    for (const p of this.pieces) {
      const far = p.c.distanceTo(eye) - p.r;
      p.mesh.visible = far < this.reachNow;
      if (p.wet) p.wet.visible = far < 70 && behind.inSight;
    }
  }

  dispose() {
    for (const l of this.lakes) l.dispose();
    this.group.removeFromParent();
    for (const p of this.pieces) {
      behind.forget(p.mesh);
      p.mesh.geometry.dispose();
    }
    this.material.dispose();
    this.wet.dispose();
    for (const m of this.mists) m.dispose();
  }
}

/**
 * A river laid as ribbons, a piece every RIVER.piece metres: its middle line taken smoothly through its points (its
 * height and width straight between them, so that a step stays a step), points every RIVER.step metres along and
 * RIVER.across across. Each point knows how deep the water is over the ground there, which way and how fast it runs,
 * how white it is (by how steeply it falls just above), and how much of it is drawn (thinning into the water it runs
 * into).
 */
export function riverPieces(river: River, ground: (x: number, z: number) => number, into: (x: number, z: number, y: number) => boolean): THREE.BufferGeometry[] {
  const P = river.pts;
  if (P.length < 2) return [];
  // the line taken smoothly through its points (Catmull-Rom on the ground's plane), sampled every RIVER.step metres
  const at = (k: number, t: number) => {
    const p0 = P[Math.max(0, k - 1)], p1 = P[k], p2 = P[k + 1], p3 = P[Math.min(P.length - 1, k + 2)];
    const cr = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    return [cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1]), p1[2] + (p2[2] - p1[2]) * t, p1[3] + (p2[3] - p1[3]) * t];
  };
  const line: number[][] = [];
  for (let k = 0; k + 1 < P.length; k++) {
    const n = Math.max(1, Math.round(Math.hypot(P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1]) / (river.edge ? RIVER.fine : RIVER.step)));
    for (let s = 0; s < n; s++) line.push(at(k, s / n));
  }
  line.push([...P[P.length - 1]]);
  // along it: how far, which way, how steeply it falls, how white, how much of it is drawn
  const along = [0];
  for (let i = 1; i < line.length; i++) along.push(along[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  // (a brook a stone's throw long would be all fade)
  const total = along[along.length - 1], long = Math.min(RIVER.fade, total * 0.08);
  const fadeStart = into(line[0][0], line[0][1], line[0][2]), fadeEnd = into(line[line.length - 1][0], line[line.length - 1][1], line[line.length - 1][2]);
  const N = line.length, way: [number, number][] = [], fall: number[] = [], white: number[] = [];
  for (let i = 0; i < N; i++) {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(N - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) || 1;
    way.push([dx / len, dz / len]);
    fall.push(Math.max(0, a[2] - b[2]) / len);
  }
  // (white below a fall as well as on it: carried on downstream, dying away over some fifteen metres)
  // (a brook's only where a slide of it ends in quieter water, and gone within a pace; on the slide itself a hint)
  const [from, full, tail] = river.edge ? [0.12, 0.42, 0.8] : [RIVER.white * 0.4, RIVER.white, 15];
  const drop = (i: number) => { let up = 0; for (let k = i; k >= 0 && along[i] - along[k] < 1.6; k--) up = Math.max(up, fall[k]); return Math.max(up - fall[i], 0.75 * Math.min(fall[i], 0.6) - 0.1); };
  for (let i = 0, carried = 0; i < N; i++) {
    const here = Math.min(1, Math.max(0, ((river.edge ? drop(i) : fall[i]) - from) / (full - from)));
    carried = Math.max(here, carried * Math.exp(-(i ? along[i] - along[i - 1] : 0) / tail));
    white.push(carried * (river.white ?? 1));
  }
  // the pieces: each its points' rows, sharing its first row with the last of the one before
  const out: THREE.BufferGeometry[] = [], A = RIVER.across, per = Math.max(2, Math.round(RIVER.piece / (river.edge ? RIVER.fine : RIVER.step)));
  for (let i0 = 0; i0 < N - 1; i0 += per) {
    const i1 = Math.min(N - 1, i0 + per), rows = i1 - i0 + 1;
    const pos = new Float32Array(rows * A * 3), uv = new Float32Array(rows * A * 2), flow = new Float32Array(rows * A * 4), water = new Float32Array(rows * A * 4);
    for (let r = 0; r < rows; r++) {
      const i = i0 + r, [cx, cz, y, width] = line[i], [wx, wz] = way[i], half = width / 2 + (river.edge ?? RIVER.margin);
      const speed = Math.min(WADE.fastest, WADE.pace[0] + WADE.pace[1] * fall[i] * 100);
      // (into a lake or the sea it thins away over RIVER.fade; an end that runs into nothing, a spring, over a few metres)
      const shown = Math.min(1, along[i] / (fadeStart ? long : 6), (total - along[i]) / (fadeEnd ? long : 6));
      for (let k = 0; k < A; k++) {
        const u = -1 + (2 * k) / (A - 1), x = cx - wz * u * half, z = cz + wx * u * half, o = r * A + k;
        pos.set([x, y, z], o * 3);
        uv.set([u * (half / (width / 2)), along[i]], o * 2);
        flow.set([wx, wz, speed, fall[i]], o * 4);
        water.set([y - ground(x, z), white[i], shown, river.edge ? -width : width], o * 4);
      }
    }
    const index: number[] = [];
    for (let r = 0; r + 1 < rows; r++) for (let k = 0; k + 1 < A; k++) {
      // (counter-clockwise seen from above: the ribbon is drawn from above only)
      const a = r * A + k, b = a + 1, c = a + A, d = c + 1;
      index.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aFlow', new THREE.BufferAttribute(flow, 4));
    g.setAttribute('aWater', new THREE.BufferAttribute(water, 4));
    g.setIndex(index);
    out.push(g);
  }
  return out;
}

const RIVER_VERTEX = /* glsl */ `
  #ifdef USE_FOG
    varying vec3 vFogWorldPos;
  #endif
  attribute vec4 aFlow;
  attribute vec4 aWater;
  varying vec3 vSea;
  varying vec2 vUv;
  varying vec4 vFlow;
  varying vec4 vWater;
  void main() {
    vSea = position;
    vUv = uv;
    vFlow = aFlow;
    vWater = aWater;
    #ifdef USE_FOG
      vFogWorldPos = position;
    #endif
    gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 );
  }`;

const RIVER_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  varying vec4 vFlow;
  varying vec4 vWater;
  ${WATER_PARS}
  // (a brook's foam: soft threads drawn out along it, from the smooth of the waves' picture)
  float threads( vec2 q ) { return 0.5 * texture2D( uWaves, q * vec2( 0.43, 0.13 ) ).b + 0.5 * texture2D( uWaves, q * vec2( 1.1, 0.29 ) + 0.41 ).b; }

  void main() {
    float depth = vWater.x, white = vWater.y, shown = vWater.z, width = abs( vWater.w ), brook = step( vWater.w, 0.0 ); // (a brook's width is given under nought)
    // (nothing where the bank is over it)
    if ( depth < -0.3 ) discard;
    vec3 toEye = cameraPosition - vSea;
    float dist = length( toEye );
    vec3 V = toEye / max( dist, 1e-4 );
    vec2 p = vSea.xz, way = normalize( vFlow.xy ), side = vec2( -way.y, way.x );
    // (a brook goes down in steps: its surface leans down the fall, and is looked at from below as often as from above)
    vec2 lean = -way * vFlow.w * brook;
    float facing = dot( V, normalize( vec3( -lean.x, 1.0, -lean.y ) ) ), foot = dist * uPix / max( facing, 0.12 );
    // (and thins to nothing over the wet stones of its edge)
    shown *= mix( 1.0, smoothstep( 0.0, 0.1, depth ) * thinned( dist, max( facing, 0.1 ) ), brook );
    // where on it, in metres: across it and along it; and how fast it runs here: its middle faster than its banks, in
    // threads that wander down it (\`seam\`), smoother in one and rougher in the next
    vec2 q = vec2( vUv.x * width * 0.5, vUv.y );
    float u = min( abs( vUv.x ), 1.0 ), seam = texture2D( uWaves, vec2( q.x * 0.085, q.y * 0.012 - uTime * 0.006 ) ).b;
    float pace = vFlow.z * ( 1.15 - 0.85 * u * u ) * ( 0.7 + 0.6 * seam );
    float riffle = smoothstep( 0.02, 0.1, depth ) * ( 1.0 - smoothstep( 0.18, 0.42, depth ) ) * ( 0.4 + 0.6 * u );

    // What is on the water is carried down it. It runs at another pace at every point, so that carried on for ever the
    // picture would be drawn out to threads: it is carried for a few seconds and begun again, twice over, the one
    // fading in as the other fades out.
    float turn = uTime / 3.4 + seam * 0.8, f0 = fract( turn ), f1 = fract( turn + 0.5 ), w0 = 1.0 - abs( f0 * 2.0 - 1.0 );
    vec2 q0 = q - vec2( 0.0, pace * 3.4 * ( f0 - 0.5 ) ) + floor( turn ) * vec2( 1.37, 2.91 ), q1 = q - vec2( 0.0, pace * 3.4 * ( f1 - 0.5 ) ) + floor( turn + 0.5 ) * vec2( 2.13, 1.71 );
    vec2 s0 = vec2( 0.0 ), s1 = vec2( 0.0 );
    float r0 = 0.0, r1 = 0.0, crest = 0.0, still = 0.0, lift = 0.0, weed = 0.0;
    wave( q0, uWave[ 0 ], uSteep.x, foot, s0, r0, crest );
    wave( q0, uWave[ 1 ], uSteep.y, foot, s0, r0, crest );
    wave( q0, uWave[ 2 ], uSteep.z, foot, s0, r0, crest );
    wave( q1, uWave[ 0 ], uSteep.x, foot, s1, r1, crest );
    wave( q1, uWave[ 1 ], uSteep.y, foot, s1, r1, crest );
    wave( q1, uWave[ 2 ], uSteep.z, foot, s1, r1, crest );
    // (its finest shiver, close by only: it is what breaks the sun up into sparks)
    if ( dist < 12.0 ) {
      wave( q0, uWave[ 3 ], uSteep.w, foot, s0, r0, crest );
      wave( q1, uWave[ 3 ], uSteep.w, foot, s1, r1, crest );
    } else { r0 += uSteep.w * uSteep.w * 0.11; r1 += uSteep.w * uSteep.w * 0.11; }
    float rough = mix( r1, r0, w0 );
    vec2 run = mix( s1, s0, w0 ) / sqrt( w0 * w0 + ( 1.0 - w0 ) * ( 1.0 - w0 ) );
    // (over stones it stands in small crests that stay where they are, the water running through them)
    vec4 stand = vec4( uWave[ 1 ].xy, uWave[ 1 ].z * 1.6, 0.05 );
    wave( q + run * 0.4, stand, uSteep.y * 1.5 * riffle * smoothstep( 0.2, 0.9, pace ), foot, run, rough, crest );
    float stirs = ( 0.55 + 0.9 * smoothstep( 0.3, 0.7, seam ) ) * ( 0.6 + 0.4 * smoothstep( 0.1, 0.8, pace ) ) * ( 1.0 + mix( 1.1, 0.3, brook ) * riffle + mix( 2.6, 0.5, brook ) * white + 1.8 * brook * min( vFlow.w, 1.0 ) );
    // (smooth lanes and rough ones, drawn out along the current and carried down it)
    stirs *= 0.55 + smoothstep( 0.25, 0.75, texture2D( uWaves, vec2( q.x / 2.1, ( q.y - uTime * 0.85 ) / 27.0 ) ).b );
    run *= stirs;
    rough *= stirs * stirs;
    vec2 slope = run.x * side + run.y * way + lean;

    // White only where it falls, in streaks drawn out downstream, and in the lee of what stands in it; and a few
    // bubbles riding the threads of the current, which show it running even to somebody standing still
    float net = mix( texture2D( uWaves, vec2( q1.x, q1.y * 0.35 ) * 0.55 ).a, texture2D( uWaves, vec2( q0.x, q0.y * 0.35 ) * 0.55 ).a, w0 ), rim = collar( depth, dist );
    float cover = white * 0.62 + rim * smoothstep( 0.15, 0.9, pace ) * 0.5;
    float foam = smoothstep( 1.0 - cover, 1.25 - cover, net ) * sqrt( cover ) * 0.9;
    float fleck = mix( texture2D( uWaves, q1 * 0.83 ).a, texture2D( uWaves, q0 * 0.83 ).a, w0 ) * smoothstep( 0.6, 0.75, seam );
    foam = max( foam, smoothstep( 0.93, 0.99, fleck ) * uFoam * ( 1.0 - lost( foot, 0.83 * 3.0 ) ) ) * smoothstep( 0.0, 0.05, depth );
    // (a brook's is another thing: on water three metres wide a river's net lay in spots like a hide, and drew both
    // banks round in white. Only at the foot of a step and round a stone out in it, in a few soft threads)
    if ( brook > 0.0 ) {
      float soft = mix( threads( q1 ), threads( q0 ), w0 ), stone = rim * smoothstep( 0.16, 0.34, depth ) * ( 1.0 - smoothstep( 0.5, 0.75, u ) );
      float own = smoothstep( 0.6 - 0.12 * white, 0.86 - 0.12 * white, soft ) * white * 0.7 + stone * smoothstep( 0.35, 0.7, soft ) * 0.45;
      foam = mix( foam, own * smoothstep( 0.03, 0.14, depth ), brook );
    }

    ${WATER_MAIN}
    #include <colorspace_fragment>
  }`;
