// SAND ON THE WIND (2026-12-28, the owner of a film of somebody else's desert: "i like the wind/dust blowing in the wind in
// the dmeo here its also visually stunning where our game is still lacking"; of our first go, broad curls of it that looked
// stirred: "the desert sand in the wind does not look good or realistic"). What the real thing is: threads a hand wide and
// some metres long, straight down the wind, a veil one sees the ground through; and single grains going by. So, of one wind:
//   the threads are painted by the ground itself (BLOWN_GROUND, in ground-paint.ts: four reads of a picture it has open
//   already, and those only in the desert);
//   a thin veil of it hangs at the height of a shin (forty cards that keep to the ground about the eye, one draw);
//   and close by the grains themselves are drawn, each as long as it goes in a sixtieth of a second (one draw).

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
/** the grains: so many heaps of so many, in so wide a square round the eye */
const HEAPS = 36, GRAINS = 80, NEAR = 26;

/** a thread's worth of the noise, far longer down the wind than across it. (Each time round across the wind it starts elsewhere
 *  along it, or the same threads lay side by side every few metres; the seam runs down the wind, where nobody sees it.) */
const threads = (along: number, across: number, pace: number, place: string) =>
  `textureGrad(tMacro, vec2((run.x - uSand.x * ${pace.toFixed(2)}) * ${along} + floor(run.y * ${across}) * 0.381, run.y * ${across}), runX * vec2(${along}, ${across}), runY * vec2(${along}, ${across})).${place}`;

/** the running sand over the ground, laid on its colour last of all: uSand is how far the wind has gone, and how hard it blows */
export const BLOWN_GROUND = /* glsl */ `
if (desert > 0.0 && uSand.y > 0.01 && gN.y > 0.6) {
  vec3 sandTo = vTerrainPos - cameraPosition;
  float sandFar = length(sandTo);
  // (seen along the ground there is all of its depth to look through, from above next to none)
  float along = 1.0 - abs(sandTo.y) / max(sandFar, 0.01);
  float seen = mix(0.3, 1.0, along * along) * smoothstep(0.8, 4.0, sandFar) * (1.0 - 0.6 * smoothstep(120.0, 420.0, sandFar));
  vec3 gusts = texture2D(tMacro, vec2((windUV.x - uSand.x) * 0.004, windUV.y * 0.007)).rgb;
  // (down the wind, bending by a metre or two in some tens)
  vec2 run = vec2(windUV.x, windUV.y + 1.5 * (gusts.r - 0.5));
  vec2 runX = vec2(dot(dPx, airFlow), dot(dPx, acrossFlow)), runY = vec2(dot(dPy, airFlow), dot(dPy, acrossFlow));
  float fine = ${threads(0.012, 0.31, 1.25, 'g')} * 0.55 + ${threads(0.03, 0.9, 1.6, 'r')} * 0.45;
  float bands = smoothstep(0.4, 0.68, ${threads(0.005, 0.07, 1, 'r')}) * (0.3 + 0.7 * smoothstep(0.36, 0.62, gusts.b));
  float blown = desert * uSand.y * seen * bands * (0.16 + 0.84 * smoothstep(0.46, 0.64, fine)) * smoothstep(0.78, 0.95, gN.y);
  tAlb.rgb = mix(tAlb.rgb, vec3(0.74, 0.56, 0.4), 0.7 * blown);
  gLean *= 1.0 - 0.3 * blown;
}
`;

/** the light on what is in the air: its own colour by as much light as the air has (by the air's colour too it was a blue mist
 *  lying on the sand), and against the sun every grain of it lit */
const LIT = /* glsl */ `
vec3 lit( vec3 way ) {
  float mu = max( dot( normalize( way ), uSun ), 0.0 );
  return mix( vec3( dot( uAir, vec3( 0.3, 0.55, 0.15 ) ) ), uAir, 0.25 ) * vec3( 1.36, 1.03, 0.72 ) * ( 0.92 + 1.1 * mu * mu * mu );
}`;

export class BlownSand {
  readonly group = new THREE.Group();
  private readonly at = new THREE.InstancedBufferAttribute(new Float32Array(CARDS * 4), 4);
  private readonly heap = new THREE.InstancedBufferAttribute(new Float32Array(HEAPS * 3), 3);
  private readonly slope = new THREE.InstancedBufferAttribute(new Float32Array(HEAPS * 2), 2);
  /** each one's place across the wind, along it, its size and its own speed */
  private readonly lot = Array.from({ length: CARDS }, (_, i) => ({ a: ((i + 0.5) / CARDS) * BOX, b: ((i * 0.6180339887) % 1) * BOX, size: 0.6 + ((i * 0.7548777) % 1) * 0.8, pace: 0.8 + ((i * 0.5698403) % 1) * 0.5 }));
  private gone = 0;
  private readonly u = {
    tMacro: { value: null as THREE.Texture | null },
    uSand: weatherUniforms.uSand,
    uSun: { value: new THREE.Vector3(0, 1, 0) },
    uAir: { value: new THREE.Color() },
    uDesert: { value: 0 },
  };

  constructor(private readonly groundAt: (x: number, z: number) => number) {
    this.group.name = 'blown sand';
    this.group.visible = false;
    this.group.add(this.veil(), this.grains());
    for (const m of this.group.children) {
      m.frustumCulled = m.matrixAutoUpdate = false;
      m.renderOrder = 4;
      m.raycast = () => {};
    }
  }

  private veil(): THREE.Mesh {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    g.setAttribute('at', this.at.setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = CARDS;
    return new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
attribute vec4 at;
varying vec3 vAt;
varying vec3 vTo;
void main() {
  vec3 to = at.xyz - cameraPosition;
  float far = length( to.xz );
  vec2 side = vec2( - to.z, to.x ) / max( far, 0.01 );
  float wide = 11.0 * at.w, high = 0.8 * at.w;
  vec3 p = at.xyz + vec3( side.x, 0.0, side.y ) * position.x * wide + vec3( 0.0, position.y * high - 0.12, 0.0 );
  vTo = p - cameraPosition;
  // (none near enough to be walked into as a card, nor at the edge of where they are)
  vAt = vec3( position.xy, smoothstep( 6.0, 15.0, far ) * ( 1.0 - smoothstep( ${(BOX * 0.36).toFixed(1)}, ${(BOX * 0.49).toFixed(1)}, far ) ) );
  gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
}`,
      fragmentShader: /* glsl */ `
uniform sampler2D tMacro;
uniform vec4 uSand;
uniform vec3 uSun;
uniform vec3 uAir;
varying vec3 vAt;
varying vec3 vTo;
${LIT}
void main() {
  // (long and low, its foot behind its head as wind over the ground shears it: no shape to it that an eye can follow)
  vec2 here = vTo.xz + cameraPosition.xz;
  float down = dot( here, vec2( ${FLOW.x}, ${FLOW.z} ) ) - uSand.x * 1.25 - vAt.y * 0.9, over = dot( here, vec2( ${-FLOW.z}, ${FLOW.x} ) );
  float n = texture2D( tMacro, vec2( down * 0.012, over * 0.1 + vAt.y * 0.24 ) ).r * 0.65 + texture2D( tMacro, vec2( down * 0.032, over * 0.2 + vAt.y * 0.5 ) ).g * 0.35;
  float up = vAt.y, off = 1.0 - vAt.x * vAt.x;
  float a = uSand.y * vAt.z * smoothstep( 0.0, 0.2, up ) * exp( - up * 3.4 ) * ( 1.0 - smoothstep( 0.5, 1.0, up ) ) * off * off * smoothstep( 0.34, 0.66, n ) * 1.7;
  if ( a < 0.004 ) discard;
  gl_FragColor = vec4( lit( vTo ), min( a, 0.42 ) );
}`,
    }));
  }

  private grains(): THREE.Mesh {
    const g = new THREE.InstancedBufferGeometry(), n = GRAINS, own = new Float32Array(n * 16), end = new Float32Array(n * 8), idx: number[] = [];
    for (let i = 0; i < n; i++) {
      const r = [(i * 0.6180339887) % 1, (i * 0.7548776662) % 1, (i * 0.5698402910 + 0.31) % 1, (i * 0.4142135624 + 0.17) % 1];
      for (let k = 0; k < 4; k++) { own.set(r, (i * 4 + k) * 4); end.set([k & 1, k >> 1], (i * 4 + k) * 2); }
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    }
    // (three wants a place for every corner: the shader works out its own)
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 12), 3));
    g.setAttribute('own', new THREE.BufferAttribute(own, 4));
    g.setAttribute('end', new THREE.BufferAttribute(end, 2));
    g.setAttribute('heap', this.heap.setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('slope', this.slope.setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx);
    g.instanceCount = HEAPS;
    return new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
attribute vec4 own;
attribute vec2 end;
attribute vec3 heap;
attribute vec2 slope;
uniform sampler2D tMacro;
uniform vec4 uSand;
uniform vec3 uSun;
uniform vec3 uAir;
uniform float uDesert;
varying vec4 vHue;
${LIT}
const vec2 to = vec2( ${FLOW.x}, ${FLOW.z} ), over = vec2( ${-FLOW.z}, ${FLOW.x} );
void main() {
  float span = ${(NEAR / Math.sqrt(HEAPS) * 1.3).toFixed(2)};
  // (each at a pace of its own, and in hops: most of them within a hand of the ground)
  vec2 off = to * ( fract( own.x + uSand.x * ( 0.04 + 0.1 * own.w ) ) - 0.5 ) * span + over * ( own.y - 0.5 ) * span;
  float high = 0.015 + own.z * own.z * own.z * 0.55 * ( 0.45 + 0.55 * abs( sin( uSand.x * ( 0.9 + own.w ) + own.x * 40.0 ) ) );
  vec3 p = heap + vec3( off.x, dot( off, slope ) + high, off.y ), way = p - cameraPosition;
  float far = length( way ), pixel = far / ( projectionMatrix[1][1] * 540.0 ), wide = max( 0.0016, pixel );
  vec3 line = vec3( to.x, dot( to, slope ), to.y ), side = normalize( cross( line, way ) );
  p += line * ( end.x - 0.5 ) * ( 0.05 + 0.11 * own.w ) * ( 0.5 + uSand.y ) + side * ( end.y - 0.5 ) * wide;
  // (where the ground's own threads are thick, as they are read there)
  vec2 there = heap.xz + off;
  float band = textureLod( tMacro, vec2( ( dot( there, to ) - uSand.x ) * 0.005, dot( there, over ) * 0.07 ), 0.0 ).r;
  float a = uDesert * uSand.y * ( 0.25 + 0.75 * smoothstep( 0.4, 0.62, band ) ) * smoothstep( 0.7, 1.6, far ) * ( 1.0 - smoothstep( ${(NEAR * 0.3).toFixed(1)}, ${(NEAR * 0.48).toFixed(1)}, far ) );
  vHue = vec4( lit( way ) * ( 0.75 + 0.5 * own.x ), a * min( 1.0, 0.0042 / wide ) * 0.85 );
  gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
}`,
      fragmentShader: /* glsl */ `
varying vec4 vHue;
void main() { if ( vHue.a < 0.01 ) discard; gl_FragColor = vHue; }`,
    }));
  }

  /**
   * @param desert how far into the desert the eye is, 0 to 1 @param storm how much of a storm there is, 0 to 1: it blows harder
   * @param shut whether there is a roof over the eye
   */
  update(dt: number, seconds: number, eye: THREE.Vector3, desert: number, storm: number, shut: boolean, sun: THREE.Vector3, air: THREE.Color) {
    // (it comes in gusts: a long breath, a shorter one on it, and quiet between)
    const breath = 0.5 + 0.5 * Math.sin(seconds * 0.21) * Math.sin(seconds * 0.083 + 1.3), gust = Math.min(1, 0.4 + 0.5 * breath + 0.14 * Math.sin(seconds * 0.77) + 0.5 * storm);
    const step = dt * (3.6 + 5.2 * gust + 5 * storm);
    this.gone = (this.gone + step) % ROUND;
    weatherUniforms.uSand.value.set(this.gone, gust, 0, 0);
    const show = desert > 0.02 && !shut;
    this.group.visible = show;
    if (!show) return;
    this.u.tMacro.value ??= macroTexture();
    this.u.uSun.value.copy(sun);
    this.u.uAir.value.copy(air);
    this.u.uDesert.value = desert;
    const ea = eye.x * FLOW.x + eye.z * FLOW.z, eb = -eye.x * FLOW.z + eye.z * FLOW.x;
    // (wrapped about the eye, along the wind and across it)
    const round = (v: number, e: number, box: number) => ((((v - e + box / 2) % box) + box) % box) - box / 2 + e;
    this.lot.forEach((l, i) => {
      l.b += step * l.pace;
      const b = round(l.b, ea, BOX), a = round(l.a, eb, BOX), x = b * FLOW.x - a * FLOW.z, z = b * FLOW.z + a * FLOW.x;
      this.at.setXYZW(i, x, this.groundAt(x, z), z, l.size * desert);
    });
    this.at.needsUpdate = true;
    const row = Math.sqrt(HEAPS), cell = NEAR / row, d = 1.2;
    for (let i = 0; i < HEAPS; i++) {
      const j = Math.floor(i / row), b = round((i % row) * cell + j * 1.7 + this.gone * 1.1, ea, NEAR), a = round(j * cell, eb, NEAR), x = b * FLOW.x - a * FLOW.z, z = b * FLOW.z + a * FLOW.x, y = this.groundAt(x, z);
      this.heap.setXYZ(i, x, y, z);
      this.slope.setXY(i, (this.groundAt(x + d, z) - this.groundAt(x - d, z)) / (2 * d), (this.groundAt(x, z + d) - this.groundAt(x, z - d)) / (2 * d));
    }
    this.heap.needsUpdate = this.slope.needsUpdate = true;
  }
}
