// The waterfall down the scarp, "Vodopad": the gully's stream leaps off its lip to a ledge, runs over it and leaps again
// into the plunge pool (the stream, the pool and the brook off it are the map's own water: src/sim/water.ts). Here is the
// falling water itself, three sheets of it one before another, each as water falls: slow and whole at the lip, faster
// and torn to white strings below; the boil where it lands, the spray that hangs in the bowl, and the noise of it.

import * as THREE from 'three';
import { audio } from '../../core/audio';
import { FALL } from '../../sim/valley';
import type { Atmosphere } from '../atmosphere';

const G = 9.81;
const clock = { value: 0 };

/** a square of soft noise that meets itself at its edges: r fine strings, g broad gaps */
function noiseTex() {
  const N = 128, d = new Uint8Array(N * N * 4), grid = (n: number, seed: number) => Array.from({ length: n * n }, (_, i) => { const s = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; return s - Math.floor(s); });
  const layer = (n: number, seed: number) => { const g = grid(n, seed); return (x: number, y: number) => { const fx = (x / N) * n, fy = (y / N) * n, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v), q = (a: number, b: number) => g[(b % n) * n + (a % n)]; return (q(i, j) * (1 - su) + q(i + 1, j) * su) * (1 - sv) + (q(i, j + 1) * (1 - su) + q(i + 1, j + 1) * su) * sv; }; };
  const a = layer(16, 1), b = layer(32, 2), c = layer(64, 3), e = layer(4, 4), f = layer(8, 5);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4;
    d[i] = 255 * (0.4 * a(x, y) + 0.35 * b(x, y) + 0.25 * c(x, y));
    d[i + 1] = 255 * (0.6 * e(x, y) + 0.4 * f(x, y));
    d[i + 2] = d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/** where a strand of a leap lands: how long it falls, how far out from the lip */
const lands = (l: (typeof FALL.leaps)[number], foot: number, fast: number) => { const T = Math.sqrt((2 * (l.y - foot)) / G); return { T, z: l.z - fast * T }; };

/** a leap's sheets, two to a strand: `aFall` (seconds since it left the rock, how far across -1 to 1, which sheet), `aLong` (how long it falls, metres across) */
function sheets(): THREE.BufferGeometry {
  const pos: number[] = [], fall: number[] = [], len: number[] = [], index: number[] = [], C = 8, R = 26;
  const rows = (base: number, R: number) => { for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const a = base + r * (C + 1) + c, b = a + C + 1; index.push(a, b, a + 1, a + 1, b, b + 1); } };
  FALL.leaps.forEach((L, l) => {
    const foot = l === 0 ? FALL.leaps[1].y : FALL.pool;
    L.strands.forEach(([dx, wide, speed], n) => {
      for (let s = 0; s < 2; s++) {
        const base = pos.length / 3, fast = speed * (1 + 0.2 * s), w = wide * (1 - 0.25 * s), { T } = lands(L, foot, fast), sway = Math.sin(l * 3 + n * 5 + s * 2);
        for (let r = 0; r <= R; r++) for (let c = 0; c <= C; c++) {
          // (from a pace back on the rock, over the lip, and down; spreading as it goes, a thin strand the more)
          const t = -0.35 + (r / R) * (T + 0.4), u = (c / C) * 2 - 1, fell = t > 0 ? 0.5 * G * t * t : 0, spread = 1 + (0.2 + 0.35 / wide) * Math.max(0, t / T);
          // (and over a lip that is no straight edge)
          const lip = 0.13 * Math.sin(u * 3.1 + n * 2.7 + l) + 0.07 * Math.sin(u * 7.3 + n);
          pos.push(FALL.x + dx + (s - 0.5) * 0.3 + 0.28 * sway * Math.max(0, t) + (u * w * spread) / 2, Math.max(foot - 0.15, L.y - 0.02 + 0.03 * s - fell - 0.05 * u * u + lip * 0.6), L.z + lip * 1.6 - fast * t - 0.3 * (1 - u * u) * Math.max(0, t / T));
          fall.push(t, u, s + n * 2 + l * 6);
          len.push(T, (u * w * spread) / 2);
        }
        rows(base, R);
      }
    });
  });
  // (the run over the ledge between the two: as wide as all the strands that land on it)
  const [A, B] = FALL.leaps, z0 = lands(A, B.y, 2).z + 0.8, base = pos.length / 3;
  for (let r = 0; r <= 4; r++) for (let c = 0; c <= C; c++) { const u = (c / C) * 2 - 1, half = 3.9 + r * 0.1; pos.push(FALL.x + 0.1 + u * half, B.y - 0.09 + 0.04 * Math.sin(u * 9 + r), z0 + ((B.z - 0.1 - z0) * r) / 4); fall.push(0.9 - r * 0.15, u, 6); len.push(1.2, u * half); }
  rows(base, 4);
  const g = new THREE.BufferGeometry().setIndex(index);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aFall', new THREE.Float32BufferAttribute(fall, 3));
  g.setAttribute('aLong', new THREE.Float32BufferAttribute(len, 2));
  // (lit as spray is, from above and from the open side, whichever way a sheet happens to face)
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill([0, 0.8, -0.6]).flat(), 3));
  return g;
}

const PUFFS = 88;
export class Fall {
  readonly group = new THREE.Group();
  private voice: ReturnType<typeof audio.fall> = null;
  private mist: THREE.Mesh;

  constructor(atmo: Atmosphere) {
    const noise = { value: noiseTex() }, see = '#include <common>\nuniform float uClock;\nuniform sampler2D tNoise;\n';
    const water = new THREE.MeshLambertMaterial({ color: 0xe6eef0, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    atmo.register(water, (s) => {
      Object.assign(s.uniforms, { uClock: clock, tNoise: noise });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aFall;\nattribute vec2 aLong;\nvarying vec3 vFall;\nvarying vec2 vLong;\nuniform float uClock;')
        // (never quite still: a sheet swings and bellies as it comes)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFall = aFall; vLong = aLong;\nfloat down = max(aFall.x, 0.0);\ntransformed.z -= down * 0.16 * sin(uClock * 2.3 - aFall.x * 5.0 + aFall.y * 2.0 + aFall.z);\ntransformed.x += down * 0.10 * sin(uClock * 1.7 - aFall.x * 4.0 + aFall.z * 2.1);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', see + 'varying vec3 vFall;\nvarying vec2 vLong;')
        .replace('#include <map_fragment>', /* glsl */ `
          // (the noise rides down with the water: read by when each drop left the lip, so that it draws out as it gathers speed)
          float left = vFall.x - uClock, seed = vFall.z * 0.37, k = clamp(vFall.x / vLong.x, 0.0, 1.0), over = vLong.y * 0.3;
          float strings = texture2D(tNoise, vec2(over + seed, left * 0.55 + seed)).r;
          float fine = texture2D(tNoise, vec2(over * 3.1 - seed, left * 1.05)).r;
          float gaps = texture2D(tNoise, vec2(over * 0.64 + seed * 2.0, left * 0.42)).g;
          float body = strings * 0.55 + fine * 0.25 + gaps * 0.35;
          // (whole at the lip, torn by the foot, ragged at its sides)
          float side = (1.0 - smoothstep(0.55, 1.0, abs(vFall.y) + (strings - 0.5) * 0.7)) * (1.0 - smoothstep(0.72, 0.98, abs(vFall.y))), need = mix(0.40, 0.56, k) + (1.0 - side) * 0.35;
          float a = smoothstep(need - 0.12, need + 0.16, body) * smoothstep(-0.35, -0.1, vFall.x) * side;
          diffuseColor.rgb *= mix(0.62, 1.12, smoothstep(0.35, 0.8, body)) * mix(vec3(0.80, 0.92, 0.95), vec3(1.0), smoothstep(0.0, 0.4, k));
          diffuseColor.a = a * mix(0.72, 0.9, k);`);
    }, 'valley-fall');
    const fall = new THREE.Mesh(sheets(), water);
    fall.receiveShadow = true;
    fall.renderOrder = 3;
    this.group.add(fall);
    // THE BOIL: where each leap lands, rings of white thrown out and breaking up
    const boil = new THREE.MeshLambertMaterial({ color: 0xe6eef0, transparent: true, depthWrite: false });
    atmo.register(boil, (s) => {
      Object.assign(s.uniforms, { uClock: clock, tNoise: noise });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = uv * 2.0 - 1.0;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', see + 'varying vec2 vAt;').replace('#include <map_fragment>', /* glsl */ `
        float r = length(vAt), a0 = atan(vAt.x, vAt.y) * 0.318, n = texture2D(tNoise, vec2(a0 * 2.0, r * 1.1 - uClock * 0.42)).r * 0.6 + texture2D(tNoise, vAt * 0.7 + uClock * 0.05).r * 0.5;
        diffuseColor.a = smoothstep(0.34, 0.75, n + 0.34 * (1.0 - r * 1.3)) * (1.0 - smoothstep(0.55, 1.0, r)) * 0.85;`);
    }, 'valley-boil');
    const [A, B] = FALL.leaps;
    const boils = [...B.strands.map(([dx, w, v]) => [FALL.x + dx, FALL.pool + 0.05, lands(B, FALL.pool, v).z - 0.3, 1.5 + w]), ...A.strands.map(([dx, w, v]) => [FALL.x + dx, B.y + 0.09, lands(A, B.y, v).z - 0.2, 0.6 + 0.5 * w])];
    for (const [x, y, z, r] of boils) {
      const g = new THREE.CircleGeometry(r, 28).rotateX(-Math.PI / 2), m = new THREE.Mesh(g, boil);
      m.position.set(x, y, z);
      m.renderOrder = 2;
      this.group.add(m);
    }
    // THE SPRAY: soft puffs that rise off the foot of each leap, drift down the bowl and thin away
    const quad = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(), life = new Float32Array(PUFFS * 4), foot = new Float32Array(PUFFS * 3);
    g.index = quad.index;
    for (const k of ['position', 'uv']) g.setAttribute(k, quad.getAttribute(k));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    for (let k = 0; k < PUFFS; k++) {
      const h = (n: number) => { const s = Math.sin(k * 91.7 + n * 37.3) * 43758.5453; return s - Math.floor(s); }, low = k % 4 !== 0, leap = low ? B : A, foot0 = low ? FALL.pool : B.y, v = leap.strands[0][2], wide = low ? 9.5 : 5.6;
      foot.set([FALL.x + 0.2 + (((k * 0.618) % 1) - 0.5) * wide + 0.6 * (h(1) - 0.5), foot0 + (low ? 0.4 : 0.3), lands(leap, foot0, v).z + (h(2) - 0.6) * 2], k * 3);
      life.set([h(3), 0.11 + 0.1 * h(4), (low ? 2.6 : 1.6) + 2.6 * h(5), h(6)], k * 4);
    }
    g.setAttribute('aFoot', new THREE.InstancedBufferAttribute(foot, 3));
    g.setAttribute('aLife', new THREE.InstancedBufferAttribute(life, 4));
    g.instanceCount = PUFFS;
    const mist = new THREE.MeshLambertMaterial({ color: 0xdfe8ea, transparent: true, depthWrite: false });
    atmo.register(mist, (s) => {
      Object.assign(s.uniforms, { uClock: clock, tNoise: noise });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aFoot;\nattribute vec4 aLife;\nvarying vec3 vPuff;\nvarying float vSeed;\nuniform float uClock;')
        .replace('#include <begin_vertex>', /* glsl */ `
          float at = fract(aLife.x + uClock * aLife.y), grow = 0.55 + 1.5 * sqrt(at);
          vec3 rightW = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), upW = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 transformed = aFoot + vec3((aLife.w - 0.5) * 5.0 * at, 3.4 * sqrt(at) - 1.2 * at * at, -5.5 * at) + (rightW * position.x + upW * position.y) * aLife.z * grow;
          vSeed = aLife.w;
          vPuff = vec3(uv, smoothstep(0.0, 0.16, at) * (1.0 - at) * (1.0 - at) );`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', see + 'varying vec3 vPuff;\nvarying float vSeed;').replace('#include <map_fragment>', /* glsl */ `
        float r = length(vPuff.xy - 0.5) * 2.0;
        diffuseColor.a = (1.0 - smoothstep(0.0, 1.0, r)) * mix(0.35, 1.0, texture2D(tNoise, vPuff.xy * 0.42 + vSeed * vec2(3.7, 9.1) + uClock * 0.013).g) * vPuff.z * 0.3;`);
    }, 'valley-spray');
    this.mist = new THREE.Mesh(g, mist);
    this.mist.frustumCulled = false;
    this.mist.renderOrder = 4;
    this.group.add(this.mist);
    this.group.name = 'valley fall';
  }

  update(dt: number, eye: THREE.Vector3) {
    const d = Math.hypot(eye.x - FALL.x, (eye.y - 40) * 0.6, eye.z - FALL.z);
    this.group.visible = d < 700;
    if (d < 700) clock.value += Math.min(dt, 0.1);
    this.mist.visible = d < 260;
    // (heard from a hundred and fifty metres as a hush in the trees; at its foot a voice has to be raised over it)
    if (d < 170 && !this.voice) this.voice = audio.fall();
    if (!this.voice) return;
    if (d > 190) { this.voice.stop(); this.voice = null; return; }
    const near = Math.max(0, 1 - Math.max(0, d - 8) / 160);
    this.voice.set({ x: FALL.x, y: 36, z: FALL.z + 6 }, near * near * near * 0.5, 500 + 7500 * near ** 3);
  }
}
