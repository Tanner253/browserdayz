// The flame at a gun's muzzle: a body of burning gas and not a picture of one, so that it is right from the front, from the
// side and over one's own barrel alike. The owner, 2026-12-28: "the muzzle flashes for guns looks like it needs work,
// missing animations". It was two flat cards with candle flames on them: from the front nothing was seen of it at all.
// A small box over the muzzle is looked through in a few steps. In it: the ball of fire at the bore, white; the jet down the
// line of the shot; and the tongues its brake or flash hider throws out to the sides, so many and so far for each gun.
// It opens in the first hundredth of a second, tears, comes away from the muzzle and burns out orange in three more.
import * as THREE from 'three';
import { TOUCH } from '../core/device';

/** seconds from the shot to nothing: four pictures at sixty a second */
export const LIFE = 0.062;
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

// All in lengths of the flame, x to the gun's right, y up, z out along the barrel from the bore.
const pars = /* glsl */ `
uniform vec4 uShot; // its length in metres, this shot's own number, how far through its life, how bright
uniform vec4 uForm; // how many tongues, their angle off the barrel, their length, how fat the jet is
varying vec3 vAt, vEye, vLow, vHigh;
`;

const vertex = /* glsl */ `
${pars}
uniform float uHeight;
void main() {
  vec3 x = normalize(modelViewMatrix[0].xyz), y = normalize(modelViewMatrix[1].xyz), z = -normalize(modelViewMatrix[2].xyz);
  vec3 bore = modelViewMatrix[3].xyz;
  // (far off it is kept a few pixels across: a shot at night is seen from the next hill)
  float pixel = 2.0 * max(0.0, -bore.z) / (projectionMatrix[1][1] * uHeight);
  float size = max(uShot.x, 13.0 * pixel);
  float out_ = max(0.2 + uForm.w, uForm.x > 0.0 ? sin(uForm.y) * uForm.z * 1.2 + 0.06 : 0.0);
  vLow = vec3(-out_, -out_, min(-0.1, cos(uForm.y) * uForm.z * 1.2 - 0.06));
  vHigh = vec3(out_, out_, 1.12);
  vAt = mix(vLow, vHigh, position + 0.5);
  vEye = -vec3(dot(bore, x), dot(bore, y), dot(bore, z)) / size;
  gl_Position = projectionMatrix * vec4(bore + (x * vAt.x + y * vAt.y + z * vAt.z) * size, 1.0);
  // (hidden by what hides the muzzle, and by nothing else: the box's own far side may be in a wall)
  vec4 at = projectionMatrix * vec4(bore + z * 0.05 * size, 1.0);
  if (gl_Position.w > 0.0 && at.w > 0.0) gl_Position.z = at.z / at.w * gl_Position.w;
}
`;

const fragment = /* glsl */ `
${pars}
uniform sampler2D uFlow;
vec4 eddy(vec2 p) { return texture2D(uFlow, (p + 0.5) / 128.0) - 0.5; }
float once(float n) { return fract(sin(n * 91.7 + uShot.y * 437.3) * 43758.5); }

/** how much burns here (x) and how hot it is (y) */
vec2 fire(vec3 p, float late) {
  vec2 seed = uShot.y * vec2(113.0, 71.0);
  // the gas runs out along the barrel: the eddies in it with it
  vec3 q = p * 7.5 - vec3(0.0, 0.0, uShot.z * 2.6);
  vec4 a = eddy(q.xz + q.y * vec2(0.71, 0.33) + seed), b = eddy(q.yz * 1.07 + q.x * vec2(-0.43, 0.62) + seed.yx);
  vec4 c = eddy((q.xy + q.z * vec2(0.52, -0.81)) * 2.9 + a.xy * 2.2 + seed);
  float r0 = length(p);
  vec3 w = p + (vec3(a.x, b.x, a.y + b.y) * 0.17 + c.xyz * 0.075) * smoothstep(0.02, 0.45, r0) * (1.0 + late);
  float r = length(w.xy);
  float reach = 0.7 + 0.3 * smoothstep(0.0, 0.3, uShot.z);
  // the jet: narrow at the bore, fat at two fifths, torn at its end, and off the muzzle as it dies
  float u = w.z / reach, wide = uForm.w * (0.24 + 1.55 * pow(clamp(u, 0.0, 1.0), 0.62)) * pow(clamp(1.0 - u, 0.0, 1.0), 0.55);
  float left = smoothstep(late * 0.42 - 0.03, late * 0.5 + 0.05, w.z);
  float jet = (1.0 - smoothstep(0.1, 1.0, r / max(wide, 0.001))) * left;
  float burn = jet;
  if (uForm.x > 0.5) {
    float part = 6.2831853 / uForm.x, turn = atan(w.x, w.y) + (uForm.x < 2.5 ? 1.5707963 : (once(0.0) - 0.5) * 0.7);
    float k = floor(turn / part + 0.5), off = turn - k * part;
    k = mod(k, uForm.x);
    float len = uForm.z * (0.5 + 0.7 * once(k + 1.0)) * reach, angle = uForm.y * (0.86 + 0.28 * once(k + 7.0));
    float along = r * sin(angle) + w.z * cos(angle), v = along / len;
    vec2 aside = vec2(r * cos(angle) - w.z * sin(angle), r * sin(off));
    float thick = 0.105 * (0.3 + 1.25 * clamp(v, 0.0, 1.0)) * pow(clamp(1.0 - v, 0.0, 1.0), 0.6) * (1.0 - 0.45 * late);
    burn = max(burn, (1.0 - smoothstep(0.05, 1.0, length(aside) / max(thick, 0.001))) * step(0.0, v) * smoothstep(late * 0.5 - 0.02, late * 0.5 + 0.05, along));
  }
  float ball = (1.0 - smoothstep(0.02, 0.15 + 0.25 * uForm.w, length(p - vec3(0.0, 0.0, 0.05)))) * (1.0 - late);
  // holes torn in it, more of them as it goes out
  float torn = 0.5 + a.z * 0.62 + b.z * 0.62 + c.w * 0.5;
  float left_ = clamp(burn * 1.7 - (0.3 + 0.95 * late) * (1.0 - torn), 0.0, 1.0);
  return vec2(max(left_, ball), max(left_ * left_ * (1.08 - 0.62 * late - 0.34 * smoothstep(0.1, 0.9, w.z)), ball * 1.15));
}

void main() {
  vec3 way = normalize(vAt - vEye), a = (vLow - vEye) / way, b = (vHigh - vEye) / way;
  vec3 near = min(a, b), far = max(a, b);
  float t0 = max(max(near.x, near.y), max(near.z, 0.0)), t1 = min(far.x, min(far.y, far.z));
  if (t1 <= t0) discard;
  float late = smoothstep(0.22, 1.0, uShot.z), dt = (t1 - t0) / float(STEPS);
  float t = t0 + dt * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 light = vec3(0.0);
  float through = 1.0;
  for (int i = 0; i < STEPS; i++) {
    vec2 f = fire(vEye + way * t, late);
    t += dt;
    if (f.x < 0.004) continue;
    vec3 heat = mix(vec3(1.35, 0.2, 0.018), vec3(3.6, 1.45, 0.25), smoothstep(0.08, 0.5, f.y));
    heat = mix(heat, vec3(9.5, 7.6, 5.0), smoothstep(0.5, 1.0, f.y));
    float gone = exp(-f.x * dt * 30.0);
    light += through * (1.0 - gone) * heat;
    through *= gone;
    if (through < 0.03) break;
  }
  // (over a white sky as over a black wall: it hides a little of what is behind it)
  gl_FragColor = vec4(light * uShot.w, (1.0 - through) * uShot.w * 0.8);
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
    geometry: new THREE.BoxGeometry(1, 1, 1),
    material: new THREE.ShaderMaterial({
      name: 'Muzzle flame',
      defines: { STEPS: TOUCH ? 10 : 20 },
      uniforms: { uShot: { value: new THREE.Vector4() }, uForm: { value: new THREE.Vector4() }, uHeight: { value: 1 }, uFlow: eddies },
      vertexShader: vertex, fragmentShader: fragment,
      // (what it gives is added, what it hides taken away)
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
      transparent: true, depthWrite: false, depthTest: true, side: THREE.BackSide, fog: false, toneMapped: false,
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

  /** @param size how long it is, metres (flameOf) @param id the gun, for what its muzzle makes of it */
  fire(size: number, id = '') {
    this.age = 0;
    this.shot.set(size * (0.82 + 0.36 * Math.random()), Math.random(), 0, 1);
    this.form.fromArray(formOf(id));
    // (no two alike: now and then the hider eats nearly all of it)
    this.form.z *= 0.8 + 0.4 * Math.random();
    this.root.visible = true;
    this.update(0);
  }

  update(dt: number) {
    if (this.age >= LIFE) return;
    this.age += dt;
    this.shot.z = Math.min(1, this.age / LIFE);
    this.shot.w = 1 - THREE.MathUtils.smoothstep(this.age, 0.03, LIFE);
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
      _d.copy(s.v).multiplyScalar(0.013);
      this.way.setXYZW(n++, _d.x, _d.y, _d.z, 0);
    }
    this.live = n > 0;
    this.mesh.visible = n > 0;
    this.mesh.geometry.instanceCount = n;
    if (n) this.place.needsUpdate = this.way.needsUpdate = true;
  }
}
