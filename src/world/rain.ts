// RAIN AND SNOW ABOUT THE EYE (2026-12-28), and what a drop does where it lands. The drops are a box of them that goes with
// the eye, each at its own place in the world, wrapped from one face of the box to the other as the eye moves: nobody runs
// through a cloud of rain that follows them. None falls under a roof (`Roofs`: how high the highest thing is over each metre
// of ground near by), so that from a doorway the rain is seen to stop at the sill.

import * as THREE from 'three';
import { TOUCH } from '../core/device';
import { physics, WORLD_GROUPS } from '../core/physics';
import { ROOFS, ROOFS_PARS, weatherUniforms } from './weather-paint';

const DOWN = { x: 0, y: -1, z: 0 };

/** The height of the highest thing over each metre of ground near the eye, asked of the walls a few dozen at a time. */
export class Roofs {
  private readonly n = ROOFS.side;
  private readonly heights = new Uint16Array(this.n * this.n).fill(THREE.DataUtils.toHalfFloat(-1000));
  private readonly of = new Int32Array(this.n * this.n).fill(0x7fffffff);
  private readonly tex = new THREE.DataTexture(this.heights, this.n, this.n, THREE.RedFormat, THREE.HalfFloatType);
  private at = 0;
  constructor() {
    this.tex.wrapS = this.tex.wrapT = THREE.RepeatWrapping;
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter;
    this.tex.needsUpdate = true;
    weatherUniforms.tRoofs.value = this.tex;
  }
  /** @returns whether all of them are known */
  update(eye: THREE.Vector3, rays = 70) {
    const n = this.n, ex = Math.floor(eye.x) - n / 2, ez = Math.floor(eye.z) - n / 2;
    let asked = 0, looked = 0;
    for (; looked < n * n && asked < rays; looked++, this.at = (this.at + 1) % (n * n)) {
      const i = this.at % n, j = (this.at / n) | 0;
      // (which metre of the world this one of the picture's points stands for now)
      const x = ex + ((((i - ex) % n) + n) % n), z = ez + ((((j - ez) % n) + n) % n), key = Math.imul(x, 20011) + z;
      if (this.of[this.at] === key) continue;
      this.of[this.at] = key;
      asked++;
      const from = { x: x + 0.5, y: eye.y + 45, z: z + 0.5 }, hit = physics.raycast(from, DOWN, 110, WORLD_GROUPS);
      this.heights[this.at] = THREE.DataUtils.toHalfFloat(hit ? from.y - hit.toi : -1000);
    }
    if (asked) this.tex.needsUpdate = true;
    weatherUniforms.uRoofs.value.set(eye.x, eye.z, 1);
    return asked < rays;
  }
  /** (a door opened, a wall built: asked again from the start) */
  forget() { this.of.fill(0x7fffffff); }
}

const DROPS = TOUCH ? 900 : 8000, SPLASHES = TOUCH ? 0 : 900;
const BOX = [26, 17, 26] as const, SPREAD = 20;
const v3 = (a: readonly number[]) => `vec3( ${a.map((v) => v.toFixed(1)).join(', ')} )`;

export class Rain {
  readonly group = new THREE.Group();

  private readonly splashes: THREE.Mesh;
  private readonly u = {
    ...weatherUniforms,
    fogColor: { value: new THREE.Color() },
    /** how far each of the three sorts has fallen: two of rain, and snow (kept on the box, so that hours of it stay exact) */
    uGone: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
    uWind: { value: new THREE.Vector2() },
    /** the seconds, how much falls, how much of it is snow, and one point of the picture at a metre */
    uNow: { value: new THREE.Vector4() },
    uFlash: { value: 0 },
  };
  constructor() {
    const quad = (n: number, corners: number[]) => {
      const g = new THREE.InstancedBufferGeometry(), seed = new Float32Array(n * 4);
      let s = 9241;
      const dice = () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0) / 4294967296;
      for (let i = 0; i < seed.length; i++) seed[i] = dice();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(corners), 3));
      g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
      g.setIndex([0, 1, 2, 2, 1, 3]);
      g.instanceCount = n;
      return g;
    };
    const mesh = (g: THREE.BufferGeometry, vertexShader: string, fragmentShader: string) => {
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader, fragmentShader, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }));
      m.frustumCulled = m.matrixAutoUpdate = false;
      m.renderOrder = 60;
      m.raycast = () => {};
      this.group.add(m);
      return m;
    };
    const PARS = /* glsl */ `
uniform vec3 uGone[ 3 ];
uniform vec2 uWind;
uniform vec4 uNow;
attribute vec4 seed;
varying vec3 vAt;${ROOFS_PARS}`;
    mesh(quad(DROPS, [-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), /* glsl */ `${PARS}
void main() {
  // (one number says which sort it is, another when in a shower it is one of those that fall)
  float lot = fract( seed.w * 37.0 );
  bool flake = lot < uNow.z;
  int sort = flake ? 2 : seed.w < 0.5 ? 0 : 1;
  vec3 box = ${v3(BOX)}, p = seed.xyz * box + uGone[ sort ];
  if ( flake ) p.xz += 0.35 * vec2( sin( uNow.x * 0.9 + seed.w * 50.0 ), cos( uNow.x * 0.7 + seed.x * 50.0 ) );
  p = mod( p - cameraPosition, box ) - 0.5 * box + cameraPosition;
  vec3 way = flake ? vec3( 0.0, -1.0, 0.0 ) : normalize( vec3( uWind.x, sort == 0 ? -8.2 : -10.0, uWind.y ) );
  vec3 to = p - cameraPosition;
  float dist = length( to ), fine = uNow.w * dist, wide = flake ? 0.009 + 0.011 * seed.x : 0.0021, wider = max( wide, 0.62 * fine );
  vec3 side = normalize( cross( way, to ) ), up = flake ? normalize( cross( to, side ) ) * wider * 2.0 : -way * ( sort == 0 ? 0.24 : 0.34 );
  gl_Position = projectionMatrix * viewMatrix * vec4( p + side * position.x * wider + up * ( position.y - ( flake ? 0.5 : 0.0 ) ), 1.0 );
  // (thinner than a point of the picture it is that much fainter, and fades at the box's own edge)
  float edge = 1.0 - smoothstep( 0.38, 0.5, length( to.xz ) / box.x );
  vAt = vec3( position.x, position.y, edge * smoothstep( 0.8, 2.6, dist ) * ( flake ? min( 1.0, wide / wider * 2.4 ) : mix( 0.42, 1.0, wide / wider ) ) * ( flake ? -1.0 : 1.0 ) );
  if ( fract( seed.w * 91.0 ) > uNow.y || p.y < roofOver( p.xz ) ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
}`, /* glsl */ `
uniform vec3 fogColor;
uniform float uFlash;
varying vec3 vAt;
void main() {
  float a = vAt.z < 0.0 ? 0.85 * smoothstep( 1.0, 0.25, length( vec2( vAt.x, vAt.y * 2.0 - 1.0 ) ) ) : 0.62 * ( 1.0 - vAt.x * vAt.x ) * smoothstep( 0.0, 0.25, vAt.y ) * smoothstep( 1.0, 0.6, vAt.y );
  gl_FragColor = vec4( fogColor * ( vAt.z < 0.0 ? 2.1 : 1.45 ) + uFlash * 0.5, a * abs( vAt.z ) );
}`);
    this.splashes = mesh(quad(SPLASHES, [-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), /* glsl */ `${PARS}
void main() {
  // each lands, throws up its little crown for a seventh of a second, and lands somewhere else
  float beat = uNow.x * ( 5.5 + 2.0 * seed.z ) + seed.w * 60.0, n = floor( beat ), k = beat - n;
  vec2 lot = fract( seed.xy + vec2( 0.7548777, 0.5698403 ) * n );
  vec3 p = vec3( 0.0 );
  p.xz = mod( lot * ${SPREAD.toFixed(1)} - cameraPosition.xz, ${SPREAD.toFixed(1)} ) - ${(SPREAD / 2).toFixed(1)} + cameraPosition.xz;
  p.y = roofOver( p.xz );
  // (between a roof's edge and the ground there is nothing to land on)
  float flat1 = roofOver( floor( p.xz ) + 0.5 );
  vec3 to = p - cameraPosition;
  float dist = length( to ), size = ( 0.012 + 0.017 * seed.z ) * ( 0.5 + 0.8 * k );
  vec3 side = normalize( vec3( -to.z, 0.0, to.x ) );
  gl_Position = projectionMatrix * viewMatrix * vec4( p + side * position.x * max( size, uNow.w * dist * 1.3 ) + vec3( 0.0, position.y * size * 1.2, 0.0 ), 1.0 );
  vAt = vec3( position.x, position.y, ( 1.0 - k ) * ( 1.0 - smoothstep( 6.0, 10.0, length( to.xz ) ) ) * min( 1.0, size / ( uNow.w * dist * 1.3 ) ) );
  if ( seed.z > uNow.y * ( 1.0 - uNow.z ) || p.y < -900.0 || abs( flat1 - p.y ) > 0.4 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
}`, /* glsl */ `
uniform vec3 fogColor;
uniform float uFlash;
varying vec3 vAt;
void main() {
  // (a low open crown: bright at its rim, hollow in the middle)
  float r = length( vec2( vAt.x, vAt.y * 1.1 ) ), rim = smoothstep( 0.45, 0.72, r ) * smoothstep( 1.0, 0.8, r );
  gl_FragColor = vec4( fogColor * 1.5 + uFlash * 0.4, 0.3 * vAt.z * ( rim + 0.3 * smoothstep( 0.5, 0.0, r ) ) );
}`);
    this.splashes.visible = SPLASHES > 0;
    this.group.name = 'rain';
    this.group.visible = false;
  }

  /**
   * @param amount how much falls, 0 to 1 @param snow how much of it is snow @param air the air's colour now
   * @param point the width of one point of the picture at a metre's distance
   */
  update(dt: number, seconds: number, amount: number, snow: number, wind: THREE.Vector2, air: THREE.Color, point: number, flash: number) {
    this.group.visible = amount > 0.01;
    if (!this.group.visible) return;
    const go = (v: THREE.Vector3, down: number, blown: number) => {
      v.set(v.x + wind.x * blown * dt, v.y - down * dt, v.z + wind.y * blown * dt);
      v.x %= BOX[0]; v.y %= BOX[1]; v.z %= BOX[2];
    };
    go(this.u.uGone.value[0], 8.2, 1);
    go(this.u.uGone.value[1], 10, 1);
    go(this.u.uGone.value[2], 1.1, 0.45);
    this.u.uWind.value.copy(wind);
    this.u.uNow.value.set(seconds % 4096, amount, snow, point);
    this.u.fogColor.value.copy(air);
    this.u.uFlash.value = flash;
    this.splashes.visible = SPLASHES > 0 && snow < 0.95;
  }
}
