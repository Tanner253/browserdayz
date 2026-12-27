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
  float radius = size * (0.34 - 0.105 * late);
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
    at.xy += across * position.y * size * (0.185 - 0.065 * late);
  }
  gl_Position = projectionMatrix * vec4(at, 1.0);
}
`;

const flashFragment = /* glsl */ `
${flashPars}
${flow}
void main() {
  vec2 p = vP;
  float age = uShot.z;
  float late = smoothstep(0.3, 0.95, age);
  vec2 seed = vec2(113.0, 71.0) * uShot.y;
  vec2 q = p * mix(vec2(2.65), vec2(5.1, 2.2), vRibbon);
  vec4 billow = eddy(q + seed - vec2(age * 1.35, age * 0.36));
  vec4 tear = eddy(q * 3.9 + seed + billow.rg * 1.48 - age * 2.1);
  vec4 sparks = eddy(q * 11.8 + seed + tear.ba * 1.6);
  vec2 fold = billow.rg * 0.41 + tear.ba * 0.17 + sparks.rg * 0.055;
  float fuel = 0.62 + billow.b * 0.72 + tear.r * 0.59 + sparks.b * 0.31 - late * 0.33;
  float core, fire, fringe;
  if (vRibbon < 0.5) {
    float r = length(p);
    float shell = length(p + fold) + billow.a * 0.24 + tear.g * 0.14;
    // A buckled, split sheet with a long torn lip on one side.
    float lip = abs(p.y + fold.y + 0.48 * p.x * p.x - 0.16 * p.x);
    float rag = 1.0 - smoothstep(0.03, 0.28, lip + abs(p.x - 0.19) * 0.24);
    float skin = 1.0 - smoothstep(0.025, 0.19, abs(shell - 0.38));
    float pockets = smoothstep(0.33, 0.82, fuel);
    float hot = 1.0 - smoothstep(0.06, 0.47, shell + late * 0.19);
    float taper = 1.0 - smoothstep(0.56, 0.96, r);
    fire = (hot * 0.84 + rag * 1.42 + skin * 0.45) * pockets * taper;
    fringe = (hot + rag + skin * 0.46) * max(fuel, 0.0) * taper;
    float bore = r + dot(fold, p) * 0.72 + min(r * 0.46, 0.13) * tear.g;
    core = 1.0 - smoothstep(0.035, 0.25 + 0.14 * vFar, bore);
    core += 0.32 * hot * max(0.0, fuel);
  } else {
    float x = p.x;
    float y = abs(p.y + fold.y * (0.45 + x) + billow.a * 0.22 * x);
    float neck = smoothstep(-0.021, 0.04, x);
    float tail = 1.0 - smoothstep(0.42, 1.01, x + fold.x * 0.45);
    float width = (0.15 + 0.39 * smoothstep(0.0, 0.26, x)) * (1.0 - x * 0.84);
    float mask = neck * tail * vSide * (1.0 - smoothstep(0.72, 0.99, abs(p.y)));
    float hot = 1.0 - smoothstep(0.01, width + 0.05, y);
    float shred = 1.0 - smoothstep(0.015, 0.21, abs(y - width * 0.84));
    fire = (hot + shred * 0.65) * smoothstep(0.19, 0.76, fuel) * mask;
    fringe = (hot + shred) * max(fuel, 0.0) * mask;
    core = (1.0 - smoothstep(0.01, 0.26, y + 0.22 * x)) * mask;
  }
  vec3 heat = vec3(14.0, 12.4, 9.6) * core + vec3(5.4, 3.95, 2.48) * fire;
  heat += vec3(1.22, 0.37, 0.048) * fringe;
  gl_FragColor = vec4(heat * uShot.w, 1.0);
}
`;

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
  float loose = smoothstep(-0.26, 0.31, strands - age * 0.25);
  float veil = (1.0 - smoothstep(0.02, 0.92, r)) * loose;
  float pressure = ((1.0 - smoothstep(0.1, 0.77, r)) * 0.56 + front * 0.44)
                 * (0.46 + 0.54 * loose);
  float release = mix(smoothstep(0.0, 0.105, age), 1.0, jet);
  float fade = (1.0 - smoothstep(0.07, 1.0, age)) * (1.0 - age * 0.52);
  float alpha = mix(veil, pressure, jet) * edge * vState.z * release * fade;
  float light = dot(p + roll.rg * 1.21, vSun.xy) + vSun.z * 0.21 + tear.a * 0.29;
  vec3 smoke = vec3(0.145, 0.18, 0.24) * uLight
             + uSunColor * (0.22 + 0.05 * front) * smoothstep(-0.55, 0.61, light);
  gl_FragColor = vec4(smoke, min(0.28, alpha));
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
      a.life = a.jet ? 0.12 : 0.7 + 0.4 * random();
      a.size = size * (a.jet ? 1 : 0.76 + random() * 0.43);
      a.strength = strength * (a.jet ? 0.25 : 0.15);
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
