// The flame at a gun's muzzle, made of the same photographs of fire a campfire and a grenade burn with (flames.ts), and
// coloured as theirs are. The owner, 2026-12-28: "the muzzle flashes for guns looks like it needs work, missing animations";
// and of a flame worked out in numbers in place of the two flat cards there were: "this fire doenst look good or real
// enough why not use the same fire meshes as the fireplace and grenades".
// A dozen cards in one draw: balls of fire at the bore, turned to the eye; flames down the line of the shot; and flames out
// to the sides where the gun's brake or flash hider throws them, so many and so far for each gun. The cards along a line turn
// about it to the eye, and are let go as they are looked at end on: over one's own barrel it is the balls and the side
// flames that are seen. It leaps out in the first hundredth of a second, tears, comes away and burns out in four more.
import * as THREE from 'three';
import { LOOK, flameSheet } from './flames';

/** seconds from the shot to nothing: four pictures at sixty a second */
export const LIFE = 0.055;
const viewport = new THREE.Vector4();

// (the same eddies feed the fire and the smoke; their mips quiet the distant shots)
function turbulence() {
  const bytes = new Uint8Array(128 * 128 * 4);
  let state = 0x65ab320f;
  for (let i = 0; i < bytes.length; ++i) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    bytes[i] = state >>> 24;
  }
  const tex = new THREE.DataTexture(bytes, 128, 128);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
export const eddies = { value: turbulence() };

/** the photographs, pixels of a sheet 1024 a side: left, top, right, bottom. The fire of each runs from its foot to its top. */
const PICTURES = [
  [787, 536, 1012, 800], [784, 123, 1009, 321], [137, 158, 540, 525], // balls: rolling, round, a hot heart
  [333, 530, 538, 984], [560, 558, 766, 990], [787, 536, 1012, 990], // long flames
  [18, 377, 104, 517], [16, 552, 72, 692], [20, 856, 72, 1006], // small ones that break off
];
const BALLS = 3, JETS = 4, SIDES = 6;

/** the cards, a square each: which corner; its number, its sort (0 ball, 1 along the shot, 2 to a side), its number of that sort */
function cards() {
  const at: number[] = [], sort: number[] = [], of: number[] = [];
  const all = [...Array.from({ length: SIDES }, (_, i) => [2, i]), ...Array.from({ length: JETS }, (_, i) => [1, i]), ...Array.from({ length: BALLS }, (_, i) => [0, i])];
  all.forEach(([k, i], n) => {
    at.push(-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0);
    for (let c = 0; c < 4; c++) sort.push(k, i, n);
    of.push(n * 4, n * 4 + 1, n * 4 + 2, n * 4, n * 4 + 2, n * 4 + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('aSort', new THREE.Float32BufferAttribute(sort, 3));
  g.setIndex(of);
  return g;
}

// All in lengths of the flame, z out along the barrel from the bore.
const vertex = /* glsl */ `
attribute vec3 aSort;
uniform vec4 uShot; // its length in metres, this shot's own number, how far through its life, how bright
uniform vec4 uForm; // how many side flames, their angle off the barrel, their length, how fat the flame along it is
uniform float uHeight;
uniform vec4 uPicture[9];
varying vec2 vOn;
varying vec4 vRect;
varying vec4 vBurn; // how much of it is there, how hot, its own number, which half of the picture is its left
float once(float n) { return fract(sin((n + 1.0) * 91.7 + uShot.y * 437.3) * 43758.5); }
void main() {
  vec3 x = normalize(modelViewMatrix[0].xyz), y = normalize(modelViewMatrix[1].xyz), z = -normalize(modelViewMatrix[2].xyz);
  vec3 bore = modelViewMatrix[3].xyz;
  // (far off it is kept a few pixels across: a shot at night is seen from the next hill)
  float pixel = 2.0 * max(0.0, -bore.z) / (projectionMatrix[1][1] * uHeight);
  float size = max(uShot.x, 13.0 * pixel), t = uShot.z, n = aSort.z * 7.0;
  float leap = 0.62 + 0.38 * smoothstep(0.0, 0.28, t), late = smoothstep(0.3, 1.0, t);
  vec3 at, eye = normalize(-bore);
  float there = 1.0, hot = 1.0, pick;
  if (aSort.x < 0.5) {
    // a ball at the bore, any way up
    float spin = 6.2831853 * once(n), r = (0.17 - 0.035 * aSort.y + 0.32 * uForm.w) * (0.75 + 0.5 * once(n + 1.0)) * leap * (1.0 + 0.25 * late);
    vec2 p = vec2(position.x, position.y * 2.0 - 1.0) * r;
    p = vec2(p.x * cos(spin) - p.y * sin(spin), p.x * sin(spin) + p.y * cos(spin));
    at = z * (0.05 + 0.12 * aSort.y + 0.12 * late) + vec3(p, 0.0);
    pick = floor(once(n + 2.0) * 2.999);
    hot = 1.0 - 0.12 * aSort.y;
    there = 0.95 - 0.25 * aSort.y;
  } else {
    // a flame along a line from the bore: down the barrel, or out where the hider lets it go
    bool side = aSort.x > 1.5;
    float round_ = side ? 6.2831853 * (aSort.y + (uForm.x < 2.5 ? 0.5 : once(0.0) + 0.45 * (once(n) - 0.5))) / max(1.0, uForm.x) : 6.2831853 * once(n);
    float off = side ? uForm.y * (0.85 + 0.3 * once(n + 1.0)) : 0.06 + 0.16 * once(n + 1.0);
    if (side && uForm.x > 2.5 && uForm.x < 3.5) round_ = 2.0944 * aSort.y + 1.5708 * 2.0 + 0.25 * (once(n) - 0.5);
    vec3 way = normalize((x * sin(round_) + y * cos(round_)) * sin(off) + z * cos(off));
    float len = (side ? uForm.z * (0.5 + 0.55 * once(n + 3.0)) : 0.62 + 0.42 * once(n + 3.0)) * leap;
    float wide = side ? len * (0.26 + 0.12 * once(n + 4.0)) : uForm.w * (0.85 + 0.5 * once(n + 4.0));
    vec3 across = cross(way, normalize(eye - way * 0.0001));
    float flat_ = length(across);
    across /= max(flat_, 0.001);
    at = way * (len * (position.y * (1.0 + 0.2 * late) - 0.05 + 0.3 * late)) + across * position.x * wide * (1.0 + 0.35 * late);
    there = smoothstep(0.12, 0.5, flat_) * (side ? step(aSort.y + 0.5, uForm.x) : 1.0);
    pick = side ? 3.0 + floor(once(n + 2.0) * 5.999) : 3.0 + floor(once(n + 2.0) * 2.999);
    hot = side ? 0.85 : 0.95;
  }
  vec4 where = uPicture[int(pick + 0.5)] / 1024.0;
  vRect = where;
  vOn = vec2(position.x * (once(n + 5.0) < 0.5 ? -1.0 : 1.0) * 0.5 + 0.5, position.y);
  vBurn = vec4(there * uShot.w, hot * mix(1.2, 0.62, smoothstep(0.0, 0.8, t)), once(n + 6.0), late);
  gl_Position = projectionMatrix * vec4(bore + at * size, 1.0);
  // (hidden by what hides the muzzle, and by nothing else: a card's own far side may be in a wall)
  vec4 muzzle = projectionMatrix * vec4(bore + z * 0.05 * size, 1.0);
  if (gl_Position.w > 0.0 && muzzle.w > 0.0) gl_Position.z = muzzle.z / muzzle.w * gl_Position.w;
}
`;

// (the photograph's heat and its yellow, and the colour made from them: as in flames.ts and blast/shaders.ts)
const fragment = /* glsl */ `
uniform sampler2D tSheet;
uniform sampler2D uFlow;
varying vec2 vOn;
varying vec4 vRect;
varying vec4 vBurn;
void main() {
  if (vBurn.x < 0.004) discard;
  vec2 eddy = texture2D(uFlow, vOn * 0.045 + vBurn.z * vec2(3.7, 5.3)).rg - 0.5;
  vec2 on = vOn + eddy * (0.1 + 0.2 * vBurn.w) * smoothstep(0.0, 0.35, vOn.y);
  float edge = smoothstep(0.0, 0.1, on.x) * smoothstep(0.0, 0.1, 1.0 - on.x) * smoothstep(0.0, 0.05, on.y) * smoothstep(0.0, 0.1, 1.0 - on.y);
  vec2 q = clamp(on, 0.0, 1.0);
  vec4 t = texture2D(tSheet, vec2(mix(vRect.x, vRect.z, q.x), mix(vRect.w, vRect.y, q.y)));
  float bright = max(t.r, max(t.g, t.b)), heat = smoothstep(0.03, 0.75, dot(t.rgb, vec3(0.3, 0.6, 0.1)));
  // (as it goes only what is brightest in the picture still burns)
  float left = smoothstep(vBurn.w * 0.95 - 0.22, vBurn.w * 0.95 + 0.04, heat);
  float red = mix(${LOOK.red[0].toFixed(3)}, ${LOOK.red[1].toFixed(3)}, heat) * vBurn.y;
  vec3 colour = vec3(red, red * min(t.g / max(t.r, 0.001), 0.62) * ${LOOK.green.toFixed(3)}, red * ${LOOK.blue.toFixed(3)});
  // (hotter than any campfire at the first: its brightest goes to a pale yellow)
  colour = mix(colour, vec3(3.3, 1.95, 0.02), smoothstep(0.7, 1.0, heat) * smoothstep(0.85, 1.2, vBurn.y));
  float alpha = t.a * edge * vBurn.x * left * mix(0.3, 1.0, smoothstep(0.02, 0.5, bright)) * smoothstep(0.02, 0.24, t.a);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(colour * alpha, alpha * 0.9);
}
`;

/**
 * How long each gun's flame is, metres. It is the powder still burning when the bullet is out: much of it from a short
 * barrel on a full charge (the AKS-74U, two sawn-off barrels), little from a long one, from a birdcage flash hider or from a
 * pistol's small case, least from a slow .45. (It went by three kinds of gun, and a .50 threw less than a carbine.)
 */
const FLAMES: Record<string, number> = {
  m9: 0.24, colt: 0.21, deagle: 0.46, flare_gun: 0.26,
  mosin: 0.55, mosin9130: 0.5, sniper50: 0.78, barrett: 0.86, vssk: 0.3, m32: 0.28,
  benelli: 0.58, db12: 0.58, dual_sawnoff: 0.8,
  ak: 0.5, aks74u: 0.66, a91: 0.32, ar15: 0.4, mp7a1: 0.3, scorpion: 0.27, mpa: 0.29, dual_smg: 0.29, dual_mac10: 0.32,
};
export const flameOf = (id: string, kind: string) => FLAMES[id] ?? (kind === 'pistol' ? 0.24 : kind === 'rifle' ? 0.55 : 0.4);

/** What is on the muzzle and so what the flame is like: how many tongues, how far off the barrel (radians), how long, how fat the jet. */
type Form = [number, number, number, number];
const FORMS: Record<string, Form> = {
  // (a birdcage's slots: five short tongues round a small jet; the AK's brake, out to both sides and up; the short AK's cone, a ball)
  ar15: [5, 0.92, 0.62, 0.17], ak: [3, 1.22, 0.5, 0.2], aks74u: [6, 0.72, 0.5, 0.29], a91: [4, 0.85, 0.42, 0.2],
  // (two chambers thrown out and back: nearly all of a .50's flame goes to its sides)
  barrett: [2, 1.72, 0.8, 0.15], sniper50: [2, 1.62, 0.74, 0.15],
  mosin: [4, 0.6, 0.45, 0.2], mosin9130: [0, 0, 0, 0.24],
  benelli: [5, 0.6, 0.5, 0.3], db12: [5, 0.62, 0.5, 0.33], dual_sawnoff: [6, 0.7, 0.55, 0.36],
  m9: [3, 0.95, 0.5, 0.27], colt: [3, 0.95, 0.42, 0.29], deagle: [4, 1.15, 0.62, 0.27],
};
export const formOf = (id: string): Form => FORMS[id] ?? [4, 0.8, 0.46, 0.23];
/** guns whose brake turns the blast out to both sides and a little back */
export const BRAKED = new Set(['barrett', 'sniper50']);

export interface MuzzleArt {
  geometry: THREE.BufferGeometry;
  material: THREE.ShaderMaterial;
}

let art: Promise<MuzzleArt> | undefined;
export function muzzleArt(): Promise<MuzzleArt> {
  return art ??= Promise.resolve({
    geometry: cards(),
    material: new THREE.ShaderMaterial({
      name: 'Muzzle flame',
      uniforms: { uShot: { value: new THREE.Vector4() }, uForm: { value: new THREE.Vector4() }, uHeight: { value: 1 }, uFlow: eddies, tSheet: flameSheet, uPicture: { value: PICTURES.map((p) => new THREE.Vector4(...p)) } },
      vertexShader: vertex, fragmentShader: fragment,
      // (what it gives is added, what it hides taken away)
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, forceSinglePass: true, fog: false, toneMapped: false,
    }),
  });
}

export class MuzzleFlash {
  readonly root = new THREE.Group();
  readonly light = new THREE.Color(0, 0, 0);
  private readonly shot = new THREE.Vector4(0, 0, 1, 0);
  private readonly form = new THREE.Vector4(4, 0.8, 0.46, 0.23);
  private age = LIFE;

  get glow(): number { return this.shot.w; }

  constructor(art: MuzzleArt) {
    const mesh = new THREE.Mesh(art.geometry, art.material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 20;
    mesh.onBeforeRender = (renderer) => {
      // (two shots drawn one after the other may use the very same bound material)
      const u = art.material.uniforms;
      u.uShot.value.copy(this.shot);
      u.uForm.value.copy(this.form);
      u.uHeight.value = Math.max(1, renderer.getCurrentViewport(viewport).w);
      art.material.uniformsNeedUpdate = true;
    };
    this.root.add(mesh);
    this.root.visible = false;
  }

  /**
   * @param size how long it is, metres (flameOf) @param id the gun, for what its muzzle makes of it
   * @param dark 0 in full sun, 1 at night: by day only the heart of a flame is bright enough to be seen (the owner,
   * 2026-12-28, of a day's one as large as a night's: "maybe a bit too dramatic")
   */
  fire(size: number, id = '', dark = 1) {
    this.age = 0;
    // (and no two shots alike: now and then nearly all of the powder is burnt before the bullet is out)
    this.shot.set(size * (0.6 + 0.4 * dark) * (0.62 + 0.55 * Math.random()), Math.random(), 0, 1);
    this.form.fromArray(formOf(id));
    this.form.z *= 0.8 + 0.4 * Math.random();
    this.root.visible = true;
    this.update(0);
  }

  update(dt: number) {
    if (this.age >= LIFE) return;
    this.age += dt;
    this.shot.z = Math.min(1, this.age / LIFE);
    this.shot.w = 1 - THREE.MathUtils.smoothstep(this.age, 0.022, LIFE);
    // (the light of it goes sooner than the last of the flame)
    this.light.setRGB(12, 7, 3).multiplyScalar(1 - THREE.MathUtils.smoothstep(this.age, 0.012, 0.05));
    this.root.visible = this.age < LIFE;
  }
}

const sparkVertex = /* glsl */ `
attribute vec4 iPlace;
attribute vec4 iWay;
uniform float uHeight;
varying vec2 vP;
varying float vHeat;
void main() {
  vec4 a = modelViewMatrix * vec4(iPlace.xyz, 1.0), b = modelViewMatrix * vec4(iPlace.xyz - iWay.xyz, 1.0);
  vec4 A = projectionMatrix * a, B = projectionMatrix * b;
  vec2 line = B.xy / max(0.01, B.w) - A.xy / max(0.01, A.w), side = normalize(vec2(-line.y, line.x) + 0.00001);
  float pixel = 2.0 / uHeight, wide = max(0.0011 * projectionMatrix[1][1] / max(0.05, A.w), 0.9 * pixel);
  gl_Position = position.x < 0.0 ? A : B;
  gl_Position.xy += side * vec2(projectionMatrix[0][0] / projectionMatrix[1][1], 1.0) * position.y * wide * 2.0 * gl_Position.w;
  vP = position.xy;
  vHeat = iPlace.w;
}
`;
const sparkFragment = /* glsl */ `
varying vec2 vP;
varying float vHeat;
void main() {
  float tail = 1.0 - (vP.x * 0.5 + 0.5);
  gl_FragColor = vec4(mix(vec3(1.6, 0.32, 0.03), vec3(7.0, 4.2, 1.5), vHeat * tail) * tail * smoothstep(0.0, 0.25, vHeat) * (1.0 - vP.y * vP.y), 1.0);
}
`;

interface Spark { at: THREE.Vector3; v: THREE.Vector3; t: number; life: number }
const _d = new THREE.Vector3();

/** Grains of powder still burning, thrown out ahead of a shot: gone within a couple of metres and a sixth of a second. */
export class MuzzleSparks {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly pool: Spark[];
  private next = 0;
  private readonly place: THREE.InstancedBufferAttribute;
  private readonly way: THREE.InstancedBufferAttribute;
  private live = false;

  constructor(most: number) {
    this.pool = Array.from({ length: most }, () => ({ at: new THREE.Vector3(), v: new THREE.Vector3(), t: 1, life: 0 }));
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iPlace', (this.place = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute));
    g.setAttribute('iWay', (this.way = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute));
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'Muzzle sparks', uniforms: { uHeight: { value: 1 } }, vertexShader: sparkVertex, fragmentShader: sparkFragment,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false, toneMapped: false,
    }));
    this.mesh.onBeforeRender = (renderer) => void (this.mesh.material.uniforms.uHeight.value = Math.max(1, renderer.getCurrentViewport(viewport).w));
    this.mesh.name = 'muzzle sparks';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  burst(at: THREE.Vector3, dir: THREE.Vector3, many: number) {
    this.live = true;
    for (let i = 0; i < many; i++) {
      const s = this.pool[this.next++ % this.pool.length], wide = 0.1 + 0.45 * Math.random() ** 2, fast = 9 + 19 * Math.random();
      _d.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      s.v.copy(dir).addScaledVector(_d, wide).multiplyScalar(fast);
      s.at.copy(at).addScaledVector(s.v, 0.006);
      s.t = 0;
      s.life = 0.05 + 0.13 * Math.random();
    }
  }

  update(dt: number) {
    if (!this.live) return;
    let n = 0;
    for (const s of this.pool) {
      if (s.t >= s.life || (s.t += dt) >= s.life) continue;
      s.v.multiplyScalar(Math.exp(-9 * dt)).y -= 7 * dt;
      s.at.addScaledVector(s.v, dt);
      this.place.setXYZW(n, s.at.x, s.at.y, s.at.z, 1 - s.t / s.life);
      _d.copy(s.v).multiplyScalar(0.008);
      this.way.setXYZW(n++, _d.x, _d.y, _d.z, 0);
    }
    this.live = n > 0;
    this.mesh.visible = n > 0;
    this.mesh.geometry.instanceCount = n;
    if (n) this.place.needsUpdate = this.way.needsUpdate = true;
  }
}
