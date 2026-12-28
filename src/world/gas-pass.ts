// The gas, drawn once over the finished picture of the world (2026-12-27).
//
// It was in the fog's lines, and the fog's lines are in every lit material: two clouds of it, ten steps each, were half
// of what each of the game's two hundred-odd shaders cost to make (316 to 373 ms whole, 151 to 158 without the fog: taken
// apart one by one, progress/compare-1227/ablate.mjs), and every point of the picture asked every frame whether it was
// looking through a cloud on the far side of the map. The same lines are here in one shader, over the picture, reading
// how far off each point is from the frame's own depth; and not drawn at all with no cloud in view.
//
// Every gas in a world is drawn by these lines and no others (GAS in src/sim/gas.ts, where the owner's words on how it
// should look are). Each is a low dome of it, reaching GAS.skirt further than it is breathed. How thick it is at a point:
// nothing at the dome's edge, rising (slowly, then fast) to its thickest where the breathing begins and the same from
// there in; thinned away above GAS.top of its height; and in the skirt broken into puffs and gaps by a slow pattern
// fixed in the world. How much lies along a line of sight is counted in ten steps along the part of the line that is in
// the dome, each line starting a different fraction of a step along (by where its pixel is), so that ten steps show as a
// fine grain and not as bands.
//
// Seen from outside it is a thick bank with a soft, broken edge, and whoever is in it is hidden by a few metres of it.
// To an eye that is in it, it is all but gone (GAS.within of it is left), over the way in through the skirt. The shader
// knows where the eye is and not what is on the face under it: an eye with no mask sees the air clear as well, for the
// seconds it lasts, through the green that closes in from the edges of the screen as the lungs fill (src/game/gas.ts).

import * as THREE from 'three';
import { Pass } from 'postprocessing';
import { TOUCH } from '../core/device';
import { GAS, type GasCloud } from '../sim/gas';
import { weatherUniforms } from './weather-paint';

const v3 = (x: number, y: number, z: number) => `vec3( ${x.toFixed(5)}, ${y.toFixed(5)}, ${z.toFixed(5)} )`;

/** what the gas is drawn by: the light it stands in, as the sky was read (Atmosphere) */
export interface GasLight { sun: THREE.Vector3; colour: THREE.Color; dayAir: number; air: number; airFall: number }

const lines = (L: GasLight) => {
  const out = 1 + GAS.skirt;
  return /* glsl */ `
#define GAS_STEPS ${TOUCH ? 5 : 10}
#define GAS_THICK ${GAS.thick.toFixed(5)}
// (one over how deep in the edge of what is breathed lies, depth being 0 at the dome's edge and 1 at its middle)
#define GAS_FULL ${(1 / (1 - 1 / (out * out))).toFixed(5)}
#define GAS_TOP ${GAS.top.toFixed(5)}
#define GAS_PUFFS ${GAS.puffs.toFixed(5)}
#define GAS_WITHIN ${GAS.within.toFixed(5)}
#define GAS_COLOR ${v3(L.colour.r, L.colour.g, L.colour.b)}
#define GAS_SUN ${v3(L.sun.x, L.sun.y, L.sun.z)}
#define GAS_DAY_AIR ${L.dayAir.toFixed(5)}
#define GAS_NOW uNow
uniform float uNow;
uniform vec4 uWeather;
uniform vec3 fogColor;
uniform vec3 uMid[ GAS_CLOUDS ];
uniform vec3 uInv[ GAS_CLOUDS ];
uniform float uLow[ GAS_CLOUDS ];
  // the way it drifts, metres a second
#define GAS_WIND vec3( 0.55, 0.03, 0.3 )
// A slow pattern fixed in the world: three waves, each bent by another, no two of them lined up, so that nothing
// in it repeats that an eye can find. About -1 to 1; its broadest swells are some 45 m across.
float gasNoise( vec3 w ) {
  float n = sin( dot( w, vec3( 0.061, 0.113, 0.047 ) ) + 1.9 * sin( dot( w, vec3( -0.039, 0.021, 0.071 ) ) ) );
  n += 0.6 * sin( dot( w, vec3( -0.127, 0.093, 0.149 ) ) + 1.5 * sin( dot( w, vec3( 0.083, -0.057, 0.031 ) ) ) + 2.1 );
  n += 0.35 * sin( dot( w, vec3( 0.31, 0.19, -0.27 ) ) + 1.2 * sin( dot( w, vec3( -0.21, 0.13, 0.17 ) ) ) + 4.3 );
  return n / 1.95;
}
// how thick it is at a point: where in its dome (the middle 0, the edge 1 out), and where in the world
float gasAt( vec3 p, vec3 w ) {
  float full = clamp( ( 1.0 - dot( p, p ) ) * GAS_FULL, 0.0, 1.0 );
  float d = full * full;
  if ( full <= 0.0 ) return 0.0;
  // (Only its skirt is broken into puffs, and only its top is ragged: low down, from where it is breathed in, it
  // is whole, and costs nothing to know.)
  bool whole = full > 0.999 && p.y < GAS_TOP - 0.3;
  float n = whole ? 0.0 : gasNoise( w - GAS_WIND * GAS_NOW );
  d = clamp( d + GAS_PUFFS * n * ( 1.0 - full ) * min( full * 6.0, 1.0 ), 0.0, 1.0 );
  return d * ( 1.0 - smoothstep( GAS_TOP + 0.26 * n - 0.1, 1.0 + 0.12 * n, p.y ) );
}
// How much of one of them lies along a line of sight: the middle of it, one over its reach each way, and the
// height it has none under. Added to got: x, metres of it at its thickest; y, the same weighed by how high in
// it each metre was; z, how lit the face of it is that the line of sight comes to, weighed by w, how much of a
// face there is (none, to an eye that sees through it).
float gasNear = 1e9;
void gasThrough( vec3 ro, vec3 rd, float dist, vec3 mid, vec3 inv, float low, inout vec4 got ) {
  vec3 q = ( ro - mid ) * inv;
  vec3 d = rd * inv;
  float a = dot( d, d ), b = dot( q, d ), c = dot( q, q ) - 1.0;
  float h = b * b - a * c;
  if ( h <= 0.0 ) return;
  h = sqrt( h );
  float t1 = max( ( -b - h ) / a, 0.0 ), t2 = min( ( -b + h ) / a, dist );
  float over = ro.y - low;
  if ( abs( rd.y ) > 1e-5 ) {
    float tp = -over / rd.y;
    if ( rd.y > 0.0 ) t1 = max( t1, tp ); else t2 = min( t2, tp );
  } else if ( over < 0.0 ) return;
  if ( t2 <= t1 ) return;
  gasNear = min( gasNear, t1 );
  // (how far in the eye is: nothing outside it, one from where it is breathed. An eye that is in it sees through it.)
  float thin = mix( 1.0, GAS_WITHIN, smoothstep( 0.15, 0.75, clamp( -c * GAS_FULL, 0.0, 1.0 ) ) );
  float dt = ( t2 - t1 ) / float( GAS_STEPS );
  float t = t1 + dt * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
  vec2 sum = vec2( 0.0 );
  // where the line of sight is stopped by it: each step's place, weighed by how much is first lost there
  vec3 face = vec3( 0.0 );
  float faces = 0.0, seen = 1.0;
  for ( int i = 0; i < GAS_STEPS; i++ ) {
    vec3 p = q + d * t, w = ro + rd * t;
    float k = gasAt( p, w );
    float lost = seen * ( 1.0 - exp( -GAS_THICK * k * dt * thin ) );
    face += lost * w;
    faces += lost;
    seen -= lost;
    sum += vec2( k, k * p.y );
    t += dt;
  }
  got.xy += sum * dt * thin;
  if ( faces > 1e-4 ) {
    // How lit that face is: by how much of the gas lies between it and the sun (a few metres toward the sun
    // from it: in the open there, it is a lit crest; deep in it there, a shaded hollow), and by a finer run of
    // the same pattern, drifting with it, which is the billows on it.
    vec3 at = face / faces, sunward = at + GAS_SUN * 9.0;
    float shaded = gasAt( ( sunward - mid ) * inv, sunward );
    float billow = gasNoise( ( at - GAS_WIND * GAS_NOW ) * 2.6 );
    got.z += faces * exp( -1.4 * shaded ) * ( 1.0 + 0.38 * billow );
    got.w += faces;
  }
}
// what the gas does to a line of sight: x, how much of what is seen along it is lost; y, how high in it, on the
// whole, the gas on that line was (0 its foot, 1 its top); z, how lit its face is there (about 0.2 to 1.2)
vec3 gasAmount( vec3 ro, vec3 rd, float dist ) {
  vec4 got = vec4( 0.0 );
  for ( int k = 0; k < GAS_CLOUDS; k++ ) gasThrough( ro, rd, dist, uMid[ k ], uInv[ k ], uLow[ k ], got );
  return vec3( 1.0 - exp( -GAS_THICK * got.x ), got.y / max( got.x, 1e-4 ), got.w > 1e-4 ? got.z / got.w : 1.0 );
}
vec3 gasColor( vec3 rd, float high, float light ) {
  // A little lit through, looking toward the sun; no brighter than the air is at this hour; darker at its foot
  // than toward its top; and its face lit and shaded as a bank of anything is that stands in the sun, paler
  // where it is lit: so that it is seen as a thing with depth to it and not as a colour laid over the view.
  float lit = clamp( dot( fogColor, vec3( 1.0 ) ) / GAS_DAY_AIR, 0.0, 1.0 );
  vec3 col = GAS_COLOR * ( 1.0 + 0.45 * pow( max( dot( rd, GAS_SUN ), 0.0 ), 4.0 ) ) * mix( 0.78, 1.15, smoothstep( 0.0, 0.5, high ) ) * mix( 0.42, 1.36, light );
  col = mix( col, vec3( dot( col, vec3( 0.36 ) ) ) * 1.08, 0.3 * smoothstep( 0.55, 1.15, light ) );
  return col * lit;
}`;
};

export class GasPass extends Pass {
  private readonly mat: THREE.ShaderMaterial;
  /** one for each cloud, hidden where the gas is not to be seen (another game's ground: src/game/modes.ts) */
  readonly marks: THREE.Object3D[];
  private readonly ball = new THREE.Sphere();
  private readonly view = new THREE.Frustum();
  private readonly m = new THREE.Matrix4();
  /** drawn once whatever is in view, so that its shader is made behind the loading screen */
  private fresh = true;

  constructor(private readonly eye: THREE.PerspectiveCamera, private readonly clouds: GasCloud[], light: GasLight, now: { value: number }, air: THREE.Color) {
    super('GasPass');
    // (laid over the picture where it stands, which is not read: nothing to swap)
    this.needsSwap = false;
    this.needsDepthTexture = true;
    const out = 1 + GAS.skirt;
    this.marks = clouds.map((c) => {
      const o = new THREE.Object3D();
      o.position.set(c.x, c.y, c.z);
      return o;
    });
    this.fullscreenMaterial = this.mat = new THREE.ShaderMaterial({
      name: 'gas',
      transparent: true,
      depthTest: false,
      depthWrite: false,
      fog: false,
      defines: { GAS_CLOUDS: clouds.length },
      uniforms: {
        tDepth: { value: null },
        uNow: now,
        uWeather: weatherUniforms.uWeather,
        // (the air's colour, which the gas is no brighter than: the same object the fog has, so it is the hour's)
        fogColor: { value: air },
        uMid: { value: clouds.map((c) => new THREE.Vector3(c.x, c.y, c.z)) },
        uInv: { value: clouds.map((c) => new THREE.Vector3(1 / (c.r * out), 1 / (c.h * out), 1 / (c.r * out))) },
        uLow: { value: clouds.map((c) => c.floor) },
        uEye: { value: new THREE.Vector3() },
        uFar: { value: 1 },
        uUnproject: { value: new THREE.Matrix4() },
        uTurn: { value: new THREE.Matrix4() },
      },
      vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 1.0, 1.0 ); }',
      fragmentShader: /* glsl */ `
precision highp float;
precision highp sampler2D;
varying vec2 vUv;
uniform sampler2D tDepth;
uniform vec3 uEye;
uniform float uFar;
uniform mat4 uUnproject;
uniform mat4 uTurn;
${lines(light)}
void main() {
  float deep = texture2D( tDepth, vUv ).x;
  vec4 at = uUnproject * vec4( vec3( vUv, deep ) * 2.0 - 1.0, 1.0 );
  vec3 ray = at.xyz / at.w;
  float dist = length( ray );
  vec3 rd = normalize( ( uTurn * vec4( ray, 0.0 ) ).xyz );
  // (the sky is as far as the draw distance: nothing past that is drawn)
  vec3 gasIs = gasAmount( uEye, rd, deep >= 1.0 ? uFar : dist );
  if ( gasIs.x < 0.002 ) discard;
  // (and the bank itself stands in the air's haze, by how far off its near face is: from across the map it was as
  // green as at its edge)
  float k = rd.y * ${light.airFall.toFixed(6)}, h = exp( -max( uEye.y, -50.0 ) * ${light.airFall.toFixed(6)} ) * ${light.air.toFixed(6)} * ( 1.0 + 7.0 * uWeather.y * uWeather.y );
  float haze = exp( -max( abs( k ) > 1e-4 ? h * ( 1.0 - exp( -gasNear * k ) ) / k : h * gasNear, 0.0 ) );
  haze *= 1.0 - smoothstep( uFar * 0.72, uFar * 0.97, gasNear );
  gl_FragColor = vec4( gasColor( rd, gasIs.y, gasIs.z ), gasIs.x * haze );
}`,
    });
  }

  setDepthTexture(t: THREE.Texture) {
    this.mat.uniforms.tDepth.value = t;
  }

  /** whether any of it is to be seen from here (asked before each frame: a pass not enabled costs nothing) */
  look() {
    if (this.fresh) {
      this.fresh = false;
      this.enabled = this.clouds.length > 0;
      return;
    }
    const e = this.eye, p = e.position;
    this.view.setFromProjectionMatrix(this.m.multiplyMatrices(e.projectionMatrix, e.matrixWorldInverse));
    this.enabled = this.clouds.some((c, i) => {
      if (!this.marks[i].visible) return false;
      const r = Math.max(c.r, c.h) * (1 + GAS.skirt);
      this.ball.center.set(c.x, c.y, c.z);
      this.ball.radius = r;
      return this.ball.center.distanceTo(p) - r < e.far * 0.97 && this.view.intersectsSphere(this.ball);
    });
  }

  render(renderer: THREE.WebGLRenderer, inputBuffer: THREE.WebGLRenderTarget) {
    const u = this.mat.uniforms, e = this.eye;
    u.uEye.value.setFromMatrixPosition(e.matrixWorld);
    u.uFar.value = e.far;
    u.uUnproject.value.copy(e.projectionMatrixInverse);
    u.uTurn.value.copy(e.matrixWorld);
    renderer.setRenderTarget(this.renderToScreen ? null : inputBuffer);
    renderer.render(this.scene, this.camera);
  }
}
