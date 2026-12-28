// The smoke of a shot. (The flame itself, its sparks and what each gun's is like: ./muzzle-flash.ts.)
import * as THREE from 'three';
import { eddies as noise } from './muzzle-flash';

export { BRAKED, flameOf, MuzzleFlash, MuzzleSparks, muzzleArt } from './muzzle-flash';

const flow = /* glsl */ `
uniform sampler2D uFlow;
vec4 eddy(vec2 p) {
  return texture2D(uFlow, (p + 0.5) / 128.0) - 0.5;
}
`;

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
