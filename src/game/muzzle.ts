import * as THREE from 'three';

const LIFE = 0.045;
const viewport = new THREE.Vector4();

// The same eddies feed combustion and smoke. Mips quiet the distant shots.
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

const noise = { value: turbulence() };
const flow = /* glsl */ `
uniform sampler2D uFlow;
vec4 eddy(vec2 p) {
  return texture2D(uFlow, (p + 0.5) / 128.0) - 0.5;
}
`;

// One face around the bore, one ribbon with real depth down the barrel.
// The ribbon turns about the bore so its width survives a side view.
function flashGeometry() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([
    -1,-1,0, 1,-1,0, 1,1,0, -1,1,0,
    -1,-1,1, 1,-1,1, 1,1,1, -1,1,1,
  ], 3));
  g.setIndex([0,1,2, 0,2,3, 4,5,6, 4,6,7]);
  return g;
}

const flashPars = /* glsl */ `
uniform vec4 uShot;
varying vec2 vP;
varying float vRibbon;
varying float vSide;
varying float vFar;
varying vec4 vFork;
`;

const flashVertex = /* glsl */ `
${flashPars}
uniform float uHeight;
void main() {
  vec3 bore = modelViewMatrix[3].xyz;
  vec3 axis = -normalize(modelViewMatrix[2].xyz);
  vec2 projected = axis.xy + bore.xy * axis.z / max(0.02, -bore.z);
  float span = length(projected);
  vec2 across = vec2(-projected.y, projected.x) / max(span, 0.0001);
  float pixel = 2.0 * max(0.0, -bore.z) / (projectionMatrix[1][1] * uHeight);
  float size = uShot.x;
  float late = smoothstep(0.28, 1.0, uShot.z);
  float scale = smoothstep(0.22, 0.29, size);
  float radius = size * mix(0.231, 0.284, scale) * (1.0 - 0.23 * late);
  vec2 angle = vec2(0.48, -1.16) + vec2(2.07, -2.29) * fract(uShot.y * vec2(37.3, 71.9));
  vFork = vec4(cos(angle.x), sin(angle.x), cos(angle.y), sin(angle.y));
  float width = max(radius, 7.5 * pixel);
  vFar = 1.0 - radius / width;
  vSide = smoothstep(0.025, 0.45, span);
  vRibbon = position.z;
  vP = position.xy;
  vec3 at;
  if (vRibbon < 0.5) {
    float roll = uShot.y * 6.2831853;
    float c = cos(roll), s = sin(roll);
    vP = mat2(c, s, -s, c) * vP;
    at = bore + axis * (0.055 * size);
    at.xy += position.xy * width * mix(1.0, 0.52, vSide * (1.0 - vFar));
  } else {
    vP.x = position.x * 0.54 + 0.515;
    at = bore + axis * (vP.x * size * (1.0 - 0.18 * late));
    at.xy += across * position.y * size * (0.134 - 0.042 * late);
  }
  gl_Position = projectionMatrix * vec4(at, 1.0);
}
`;

const flashFragment = /* glsl */ `
${flashPars}
${flow}

// Each tongue starts at the bore. The turbulent tip opens up and splits.
float tongue(vec2 p, vec2 axis, float reach, float width, float bend, float late) {
  float t = dot(p, axis) / reach;
  float side = dot(p, vec2(-axis.y, axis.x)) - bend * t * t;
  float fan = smoothstep(0.0, 0.38, t) * (1.0 - smoothstep(0.36, 1.0, t));
  float w = width * (0.45 + fan) * (1.0 - 0.36 * late);
  float end = smoothstep(-0.035, 0.065, t) * (1.0 - smoothstep(0.56, 1.0, t));
  return end * (1.0 - smoothstep(w * 0.13, w, abs(side)));
}

void main() {
  vec2 p = vP;
  float age = uShot.z;
  float late = smoothstep(0.28, 0.93, age);
  vec2 seed = vec2(113.0, 71.0) * uShot.y;
  vec2 q = p * mix(vec2(3.8), vec2(5.1, 2.2), vRibbon);
  vec4 roll = eddy(q + seed - vec2(age * 1.35, age * 0.36));
  vec4 tear = eddy(q * 3.9 + seed + roll.rg * 1.48 - age * 2.1);
  vec4 sparks = eddy(q * 11.8 + seed + tear.ba * 1.6);
  vec2 fold = roll.rg * 0.19 + tear.ba * 0.091 + sparks.rg * 0.036;
  float fuel = clamp(0.91 + roll.b * 0.64 + tear.r * 0.54 + sparks.b * 0.34 - late * 0.18, 0.0, 1.2);
  float core = 0.0, fire;
  if (vRibbon < 0.5) {
    float r = length(p);
    vec2 jet = p + fold * smoothstep(0.0, 0.53, r);
    vec2 reach = fract(uShot.y * vec2(13.7, 29.3));
    float mainJet = tongue(jet, vec2(1.0, 0.0), 0.98, 0.144, 0.21 * (reach.x - 0.5), late);
    float fork = tongue(jet, vFork.xy, 0.34 + 0.38 * reach.x, 0.111, -0.086, late);
    float split = tongue(jet, vFork.zw, 0.19 + 0.41 * reach.y, 0.076, 0.063, late);
    float shred = tongue(jet + 0.5 * fold, vec2(0.94, 0.34), 0.47 + 0.32 * reach.y, 0.046, -0.09, late);
    fire = max(mainJet, max(0.87 * fork, (0.37 + 0.48 * reach.y) * split));
    fire = max(fire, 0.72 * shred) * (1.0 - smoothstep(0.78, 0.99, r));
    // At range the bright root must still hit a few pixels.
    core = 1.0 - smoothstep(0.009, 0.108 + 0.24 * vFar, r * (1.0 + 0.56 * tear.g - 0.34 * fire));
  } else {
    float x = p.x;
    float y = p.y + fold.y * (0.60 + 1.32 * x);
    float neck = smoothstep(-0.019, 0.035, x);
    float tail = 1.0 - smoothstep(0.52, 1.01, x + fold.x * 0.56);
    float w = (0.13 + 0.23 * smoothstep(0.0, 0.27, x)) * (1.0 - x * 0.87);
    float jet = 1.0 - smoothstep(0.01, w + 0.035, abs(y));
    float lip = 1.0 - smoothstep(0.01, 0.14, abs(y - x * (0.84 + roll.a * 0.62)));
    fire = max(jet, lip * 0.72 * (1.0 - smoothstep(0.2, 0.69, x))) * neck * tail * vSide;
  }
  // The scene adds bloom. Leave the thinner fuel below its white shoulder.
  float body = min(1.0, fire * fuel);
  vec3 heat = mix(vec3(2.1, 0.49, 0.03), vec3(2.75, 1.5, 0.24), body) * body;
  heat += vec3(9.4, 8.2, 6.7) * core;
  gl_FragColor = vec4(heat * uShot.w, 1.0);
}
`;

/**
 * How long each gun's flame is, metres. It is the powder still burning when the bullet is out: much of it from a short
 * barrel on a full charge (the AKS-74U, two sawn-off barrels), little from a long one, from a birdcage flash hider or from a
 * pistol's small case, least from a slow .45. (It went by three kinds of gun, and a .50 threw less than a carbine.)
 */
const FLAMES: Record<string, number> = {
  m9: 0.2, colt: 0.17, deagle: 0.42, flare_gun: 0.24,
  mosin: 0.55, mosin9130: 0.45, sniper50: 0.78, barrett: 0.86, vssk: 0.3, m32: 0.24,
  benelli: 0.58, db12: 0.56, dual_sawnoff: 0.8,
  ak: 0.5, aks74u: 0.68, a91: 0.3, ar15: 0.33, mp7a1: 0.27, scorpion: 0.24, mpa: 0.27, dual_smg: 0.27, dual_mac10: 0.3,
};
export const flameOf = (id: string, kind: string) => FLAMES[id] ?? (kind === 'pistol' ? 0.22 : kind === 'rifle' ? 0.55 : 0.4);
/** guns whose brake turns the blast out to both sides and a little back */
export const BRAKED = new Set(['barrett', 'sniper50']);

export interface MuzzleArt {
  geometry: THREE.BufferGeometry;
  material: THREE.ShaderMaterial;
}

let art: Promise<MuzzleArt> | undefined;

export function muzzleArt(): Promise<MuzzleArt> {
  return art ??= Promise.resolve({
    geometry: flashGeometry(),
    material: new THREE.ShaderMaterial({
      name: 'Muzzle flame',
      uniforms: { uShot: { value: new THREE.Vector4() }, uHeight: { value: 1 }, uFlow: noise },
      vertexShader: flashVertex, fragmentShader: flashFragment,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: true,
      side: THREE.DoubleSide, forceSinglePass: true, fog: false, toneMapped: false,
    }),
  });
}

export class MuzzleFlash {
  readonly root = new THREE.Group();
  readonly light = new THREE.Color(0, 0, 0);
  private readonly shot = new THREE.Vector4(0, 0, 1, 0);
  private age = LIFE;

  get glow(): number { return this.shot.w; }

  constructor(art: MuzzleArt) {
    const mesh = new THREE.Mesh(art.geometry, art.material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 20;
    mesh.onBeforeRender = (renderer) => {
      // Two consecutive players may use the very same bound material.
      art.material.uniforms.uShot.value.copy(this.shot);
      art.material.uniforms.uHeight.value = Math.max(1, renderer.getCurrentViewport(viewport).w);
      art.material.uniformsNeedUpdate = true;
    };
    this.root.add(mesh);
    this.root.visible = false;
  }

  fire(size: number) {
    this.age = 0;
    this.shot.set(size * (0.89 + 0.22 * Math.random()), Math.random(), 0, 1);
    this.root.visible = true;
    this.update(0);
  }

  update(dt: number) {
    if (this.age >= LIFE) return;
    this.age += dt;
    this.shot.z = Math.min(1, this.age / LIFE);
    this.shot.w = 1 - THREE.MathUtils.smoothstep(this.age, 0.012, LIFE);
    this.light.setRGB(12, 7, 3).multiplyScalar(this.glow);
    this.root.visible = this.age < LIFE;
  }
}

const gasPars = /* glsl */ `
uniform vec3 uSun;
varying vec2 vP, vForward, vWind;
varying vec3 vSun;
varying vec4 vState;
`;

const gasVertex = /* glsl */ `
${gasPars}
attribute vec4 iPlace, iState;
attribute vec3 iAxis;
void main() {
  vec3 at = (viewMatrix * vec4(iPlace.xyz, 1.0)).xyz;
  vec3 axis = mat3(viewMatrix) * iAxis;
  vec2 dir = axis.xy + at.xy * axis.z / max(0.1, -at.z);
  float extent = length(dir);
  vec2 along = dir / max(0.001, extent);
  vec2 p = position.xy;
  // Stretch without rotating. Looking straight down the axis has no pole.
  vec2 offset = p + along * dot(p, dir);
  at.xy += offset * iPlace.w;
  gl_Position = projectionMatrix * vec4(at, 1.0);
  vForward = along * min(1.0, extent);
  vP = p;
  vWind = (mat3(viewMatrix) * vec3(0.45, 0.0, 0.28)).xy;
  vSun = mat3(viewMatrix) * uSun;
  vState = iState;
  vState.z *= smoothstep(0.06, 0.36, -at.z);
}
`;

const gasFragment = /* glsl */ `
${gasPars}
${flow}
uniform float uLight;
uniform vec3 uSunColor;
void main() {
  float age = vState.x, seed = vState.y, jet = vState.w;
  vec2 p = vP;
  float axial = dot(p, vForward);
  vec2 cone = p + (p - axial * vForward) * (0.39 - 0.61 * axial) * jet;
  vec2 drift = age * (vWind * 1.8 + vec2(0.0, 0.91) + jet * vForward);
  vec2 q = cone * 2.08 + seed * 119.0 - drift;
  vec4 roll = eddy(q);
  vec2 curl = vec2(roll.y, -roll.x) * (0.8 + age * 1.7);
  vec4 tear = eddy(q * 3.23 + curl - drift * 0.46);
  vec4 thread = eddy(q * 9.7 + curl * 2.6 + tear.gb * 1.56 - drift);
  vec2 warped = cone + roll.rg * 0.58 + tear.rg * 0.16 + thread.rg * 0.052;
  float r = length(warped) + roll.b * 0.27 + tear.a * 0.16 + thread.a * 0.072;
  float edge = 1.0 - smoothstep(0.45, 0.99, dot(p,p));
  float front = 1.0 - smoothstep(0.025, 0.23, abs(r - 0.51));
  float strands = roll.a + tear.g * 0.62 + tear.b * 0.27 + thread.b * 0.31;
  float loose = smoothstep(-0.31, 0.34, strands - age * 0.13);
  float veil = (1.0 - smoothstep(0.08, 0.96, r)) * (0.19 + 0.81 * loose);
  float pressure = ((1.0 - smoothstep(0.1, 0.77, r)) * 0.56 + front * 0.44)
                 * (0.46 + 0.54 * loose);
  float release = mix(smoothstep(0.013, 0.061, age), 1.0, jet);
  float fade = (1.0 - smoothstep(mix(0.27, 0.09, jet), 1.0, age)) * (1.0 - age * 0.27);
  float alpha = mix(veil, pressure, jet) * edge * vState.z * release * fade;
  float light = dot(p + roll.rg * 1.21, vSun.xy) + vSun.z * 0.21 + tear.a * 0.29;
  // The sun uniform is normalized to noon. Shadowed folds read against pale ground.
  vec3 smoke = vec3(0.105, 0.134, 0.177) * uLight
             + uSunColor * (0.61 + 0.14 * front) * smoothstep(-0.38, 0.69, light);
  gl_FragColor = vec4(smoke, min(0.29, alpha));
}
`;

type GasLight = {
  uLight: { value: number };
  uSun: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
};

function parcel() {
  return {
    at: new THREE.Vector3(), dir: new THREE.Vector3(), curl: new THREE.Vector3(),
    t: 0, life: 0, size: 0, seed: 0, strength: 0, jet: false,
  };
}

const wind = new THREE.Vector3(0.45, 0, 0.28);

export class MuzzleGas {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly pool: ReturnType<typeof parcel>[];
  private readonly place: THREE.InstancedBufferAttribute;
  private readonly state: THREE.InstancedBufferAttribute;
  private readonly axis: THREE.InstancedBufferAttribute;
  private readonly centre = new THREE.Vector3();
  private readonly stretch = new THREE.Vector3();
  private next = 0;

  constructor(max: number, uniforms: GasLight) {
    const g = new THREE.InstancedBufferGeometry();
    const plane = new THREE.PlaneGeometry(2, 2);
    g.setIndex(plane.index);
    g.setAttribute('position', plane.attributes.position);
    const attribute = (name: string, n: number) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n);
      g.setAttribute(name, a.setUsage(THREE.DynamicDrawUsage));
      return a;
    };
    this.place = attribute('iPlace', 4);
    this.state = attribute('iState', 4);
    this.axis = attribute('iAxis', 3);
    this.pool = Array.from({ length: max }, parcel);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'Muzzle gas', uniforms: { ...uniforms, uFlow: noise },
      vertexShader: gasVertex, fragmentShader: gasFragment,
      transparent: true, depthWrite: false, fog: false, toneMapped: false,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  puff(at: THREE.Vector3, dir: THREE.Vector3, size: number, strength: number, seed = Math.random()): void {
    if (strength <= 0 || size <= 0 || !this.pool.length) return;
    let s = (seed * 16777213) >>> 0;
    const random = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
    const count = Math.min(this.pool.length, random() < 0.5 ? 3 : 4);
    for (let i = 0; i < count; i++) {
      const a = this.pool[this.next++ % this.pool.length];
      a.jet = i === 0;
      a.t = 0;
      a.life = a.jet ? 0.12 : 0.91 + 0.19 * random();
      a.size = size * (a.jet ? 1 : 0.76 + random() * 0.43);
      // Share one column of smoke between parcels so a third one adds shape.
      a.strength = strength / (0.66 + strength) * (a.jet ? 0.94 : 1.04 / (count - 1));
      a.seed = random();
      a.at.copy(at);
      a.dir.copy(dir).normalize();
      a.curl.set(random() - 0.5, random() * 0.58, random() - 0.5);
    }
  }

  update(dt: number, eye: THREE.Vector3): void {
    let n = 0;
    for (const a of this.pool) {
      if (a.t >= a.life || (a.t += dt) >= a.life) continue;
      const t = a.t, k = t / a.life, size = a.size;
      // Analytic drag keeps the jet in the same place at 30 and 144 Hz.
      const travel = a.jet ? 0.38 + 2.4 * (1 - Math.exp(-15 * t))
        : 0.13 + (0.83 + a.seed * 1.19) * (1 - Math.exp(-6 * t));
      const curl = (1 - Math.exp(-4 * t)) * (0.72 + 0.35 * Math.sin(7 * t + a.seed * 6));
      const p = this.centre.copy(a.at).addScaledVector(a.dir, size * travel)
        .addScaledVector(a.curl, size * curl).addScaledVector(wind, t);
      p.y += t * (0.08 + 0.17 * a.seed);
      const distance = p.distanceToSquared(eye);
      if (distance > 14400) continue;
      const radius = size * (a.jet ? 0.135 + 0.26 * k : 0.23 + 0.86 * Math.sqrt(k));
      const axis = this.stretch.copy(a.dir).multiplyScalar(a.jet ? 2.68 : 0.56 * (1 - k));
      if (!a.jet) axis.addScaledVector(wind, k * 2.25).addScaledVector(a.curl, curl);
      const fade = 1 - THREE.MathUtils.smoothstep(distance, 4900, 14400);
      this.place.setXYZW(n, p.x, p.y, p.z, radius);
      this.state.setXYZW(n, k, a.seed, a.strength * fade, Number(a.jet));
      this.axis.setXYZ(n++, axis.x, axis.y, axis.z);
    }
    this.mesh.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
    if (n) this.place.needsUpdate = this.state.needsUpdate = this.axis.needsUpdate = true;
  }
}
