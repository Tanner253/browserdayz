// SAND ON THE WIND (2026-12-28, the owner of a film of somebody else's desert: "i like the wind/dust blowing in the wind in
// the dmeo here its also visually stunning where our game is still lacking"). Two things together, both of the one wind: the
// sand that runs over the ground in long low snakes is painted by the ground itself (BLOWN_GROUND, in ground-paint.ts, which
// costs two reads of a picture it has open already, and those only in the desert); and the thin sheets of it that lift off and
// go by at the height of a knee are these: forty cards that keep to the ground about the eye, in one draw.

import * as THREE from 'three';
import { macroTexture } from './macro';
import { weatherUniforms } from './weather-paint';

/** the way the ground's own ripples say it blows (airFlow in ground-paint.ts) */
export const FLOW = { x: 0.91, z: -0.41 };
/** the pictures of it go round after this many metres of wind: a whole number of times each */
const ROUND = 1000;
const CARDS = 44;
/** how far round the eye they are, metres */
const BOX = 130;

/** the running sand over the ground, laid on its colour last of all: uSand is how far the wind has gone, and how hard it blows */
export const BLOWN_GROUND = /* glsl */ `
if (desert > 0.0 && uSand.y > 0.01 && gN.y > 0.6) {
  vec3 sandTo = vTerrainPos - cameraPosition;
  float sandFar = length(sandTo);
  // (seen along the ground there is all of its depth to look through, from above next to none)
  float along = 1.0 - abs(sandTo.y) / max(sandFar, 0.01);
  float seen = mix(0.3, 1.0, along * along) * smoothstep(0.8, 4.0, sandFar) * (1.0 - 0.6 * smoothstep(120.0, 420.0, sandFar));
  float gusts = texture2D(tMacro, vec2((windUV.x - uSand.x) * 0.004, windUV.y * 0.006)).b;
  float wander = 0.8 * (macro2.r - 0.5);
  float snake = texture2D(tMacro, vec2((windUV.x - uSand.x) * 0.018, windUV.y * 0.115 + wander * 0.16)).r * 0.6
              + texture2D(tMacro, vec2((windUV.x - uSand.x * 1.5) * 0.046, windUV.y * 0.31 + wander * 0.3)).g * 0.4;
  float blown = desert * uSand.y * seen * smoothstep(0.42, 0.76, snake) * (0.35 + 0.65 * smoothstep(0.36, 0.6, gusts)) * smoothstep(0.78, 0.95, gN.y);
  tAlb.rgb = mix(tAlb.rgb, vec3(0.72, 0.6, 0.45), 0.55 * blown);
  gLean *= 1.0 - 0.75 * blown;
}
`;

export class BlownSand {
  readonly mesh: THREE.Mesh;
  private readonly at = new THREE.InstancedBufferAttribute(new Float32Array(CARDS * 4), 4);
  /** each one's place across the wind, along it, its size and its own speed */
  private readonly lot = Array.from({ length: CARDS }, (_, i) => ({ a: ((i + 0.5) / CARDS) * BOX, b: ((i * 0.6180339887) % 1) * BOX, turn: 0, size: 0.6 + ((i * 0.7548777) % 1) * 0.8, pace: 0.8 + ((i * 0.5698403) % 1) * 0.5 }));
  private gone = 0;
  private readonly u = {
    tMacro: { value: null as THREE.Texture | null },
    uSand: weatherUniforms.uSand,
    uSun: { value: new THREE.Vector3(0, 1, 0) },
    uAir: { value: new THREE.Color() },
  };

  constructor(private readonly groundAt: (x: number, z: number) => number) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    this.at.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('at', this.at);
    g.instanceCount = CARDS;
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
attribute vec4 at;
varying vec3 vAt;
varying vec3 vTo;
void main() {
  vec3 to = at.xyz - cameraPosition;
  float far = length( to.xz );
  vec2 side = vec2( - to.z, to.x ) / max( far, 0.01 );
  float wide = 9.0 * at.w, high = 2.1 * at.w;
  vec3 p = at.xyz + vec3( side.x, 0.0, side.y ) * position.x * wide + vec3( 0.0, position.y * high - 0.25, 0.0 );
  vTo = p - cameraPosition;
  // (none near enough to be walked into as a card, nor at the edge of where they are)
  vAt = vec3( position.xy, smoothstep( 5.0, 13.0, far ) * ( 1.0 - smoothstep( ${(BOX * 0.36).toFixed(1)}, ${(BOX * 0.49).toFixed(1)}, far ) ) );
  gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
}`,
      fragmentShader: /* glsl */ `
uniform sampler2D tMacro;
uniform vec4 uSand;
uniform vec3 uSun;
uniform vec3 uAir;
varying vec3 vAt;
varying vec3 vTo;
void main() {
  // (torn by what the ground's own noise is, sheared as wind over the ground shears it: its foot is behind its head)
  vec2 q = vec2( dot( vTo.xz + cameraPosition.xz, vec2( ${FLOW.x}, ${FLOW.z} ) ) - uSand.x * 1.25 - vAt.y * 1.4, vAt.y * 2.1 );
  float n = texture2D( tMacro, vec2( q.x * 0.06, q.y * 0.13 ) ).r * 0.6 + texture2D( tMacro, vec2( q.x * 0.172, q.y * 0.4 + 0.3 ) ).g * 0.4;
  float up = vAt.y, body = smoothstep( 0.0, 0.16, up ) * exp( - up * 2.6 ) * ( 1.0 - smoothstep( 0.6, 1.0, up ) ) * ( 1.0 - vAt.x * vAt.x ) * ( 1.0 - vAt.x * vAt.x );
  float a = uSand.y * vAt.z * body * smoothstep( 0.36, 0.62, n ) * 3.0;
  if ( a < 0.004 ) discard;
  // (against the sun every grain of it is lit)
  float mu = max( dot( normalize( vTo ), uSun ), 0.0 );
  // (its own colour by as much light as the air has: by the air's colour too it was a blue mist lying on the sand)
  vec3 hue = mix( vec3( dot( uAir, vec3( 0.3, 0.55, 0.15 ) ) ), uAir, 0.25 ) * vec3( 1.42, 1.08, 0.74 ) * ( 0.95 + 0.9 * mu * mu * mu );
  gl_FragColor = vec4( hue, min( a, 0.72 ) );
}`,
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.name = 'blown sand';
    this.mesh.frustumCulled = this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = 4;
    this.mesh.visible = false;
    this.mesh.raycast = () => {};
  }

  /**
   * @param desert how far into the desert the eye is, 0 to 1 @param hard how hard it blows, 0 to 1 (a storm's: more)
   * @param shut whether there is a roof over the eye
   */
  update(dt: number, seconds: number, eye: THREE.Vector3, desert: number, storm: number, shut: boolean, sun: THREE.Vector3, air: THREE.Color) {
    // (it comes in gusts: a long breath, a shorter one on it, and quiet between)
    const breath = 0.5 + 0.5 * Math.sin(seconds * 0.21) * Math.sin(seconds * 0.083 + 1.3), gust = Math.min(1, 0.4 + 0.5 * breath + 0.14 * Math.sin(seconds * 0.77) + 0.5 * storm);
    this.gone = (this.gone + dt * (3.6 + 5.2 * gust + 5 * storm)) % ROUND;
    const s = weatherUniforms.uSand.value;
    s.set(this.gone, gust, 0, 0);
    const show = desert > 0.02 && !shut;
    this.mesh.visible = show;
    if (!show) return;
    this.u.tMacro.value ??= macroTexture();
    this.u.uSun.value.copy(sun);
    this.u.uAir.value.copy(air);
    const step = dt * (3.6 + 5.2 * gust + 5 * storm), h = BOX / 2, ea = eye.x * FLOW.x + eye.z * FLOW.z, eb = -eye.x * FLOW.z + eye.z * FLOW.x;
    this.lot.forEach((l, i) => {
      l.b += step * l.pace;
      // (wrapped about the eye, along the wind and across it)
      const b = ((((l.b - ea) % BOX) + BOX) % BOX) - h + ea, a = ((((l.a - eb) % BOX) + BOX) % BOX) - h + eb, x = b * FLOW.x - a * FLOW.z, z = b * FLOW.z + a * FLOW.x;
      this.at.setXYZW(i, x, this.groundAt(x, z), z, l.size * desert);
    });
    this.at.needsUpdate = true;
  }
}
