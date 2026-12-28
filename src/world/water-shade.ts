// How water looks: one shader for the sea, the lakes, the swamp and the river (2026-12-27, Astra's direction: "a river
// reflecting a dark bank, then look down and discover stones moving optically beneath their feet"; the owner: "real
// water like with physics and stuff"). What is where is ocean.ts's and water.ts's; this is what it looks like there.
//
//   under it   the picture of the world behind it (water-behind.ts), bent as water bends it: a ray down through the
//              surface goes steeper, so the bed looks nearer and a post is broken at the water line. What comes up
//              through it is dyed by how much water it came through, red first, and by what floats in it
//   on it      the far bank, trees and houses, found by walking the mirrored ray through the same picture; the sky's own
//              light where there is nothing. More of it the flatter it is looked across (Fresnel)
//   the sun    a glitter as wide as the waves too small to be seen are steep: near, single sparks; far, one broad road
//              of light, which does not flicker. And its web on the bed, in the shallows
//   its skin   waves of three or four sizes in one picture; the river's carried down it, faster in its middle; and the
//              rings of whatever has touched it (ripples.ts)
//
// Told apart by numbers wherever they can be (a look is uniforms, `lookOf`), so that the lakes and the swamp are one
// shader. By a word at the head of it: WATER_RIVER, WATER_SEA (waves that move the surface, breakers), WATER_SOLID (deep
// sea, drawn before the ground: nothing behind it), SEA_CUT (a lake's box), SEA_ROOMS (rooms standing in it).

import * as THREE from 'three';
import { BEHIND } from './water-behind';
import { RIPPLES } from './ripples';
import { RINGS } from './weather-paint';

export interface WaterLook {
  /** what is lost of red, green and blue in each metre of it */
  absorb: [number, number, number];
  /** its own colour, where nothing is seen through it */
  scatter: [number, number, number];
  /** its waves, longest first: how long (metres), how steep at the most, how fast (metres a second), and which way round from the wind (radians) */
  waves: [long: number, steep: number, pace: number, turn: number][];
  /** how rough its skin is before any wave */
  rough: number;
  /** the web of light on its bed: how wide its cells (metres), how bright, and how deep it is gone */
  web: [cell: number, bright: number, gone: number];
  /** foam where it meets what stands in it and at its edge (a share) */
  foam: number;
  /** duckweed and scum (a share) */
  weed: number;
  /** how much darker the sky's low light is in it where no bank was found to mirror: its banks are not in the sky's picture */
  dim: number;
  /** the ground just over it: how high it is wet (metres), and what is left of its light there */
  wet: [up: number, left: number];
  /** how much of the ground's own green its bed has lost to silt (a share): the ground is painted as if it were dry, and a bed of lawn was a green carpet */
  silt: number;
}

export const SEA_LOOK: WaterLook = {
  absorb: [0.31, 0.105, 0.065], scatter: [0.012, 0.075, 0.1],
  waves: [[18, 0.085, 5.3, 0], [5.2, 0.105, 2.85, 0.54], [1.25, 0.075, 1.4, -0.75], [0.32, 0.045, 0.71, 1.19]],
  rough: 0.115, web: [1.2, 0.45, 4], foam: 1, weed: 0, dim: 0, wet: [0.45, 0.7], silt: 0,
};
export const LAKE_LOOK: WaterLook = {
  absorb: [0.56, 0.235, 0.29], scatter: [0.02, 0.066, 0.052],
  waves: [[3.6, 0.028, 1.8, 0], [0.95, 0.064, 1.2, 0.54], [0.28, 0.08, 0.66, -0.75], [0.085, 0.09, 0.36, 1.19]],
  rough: 0.075, web: [0.55, 0.3, 2], foam: 0.1, weed: 0, dim: 0.4, wet: [0.1, 0.62], silt: 0.5,
};
export const RIVER_LOOK: WaterLook = {
  absorb: [0.72, 0.4, 0.52], scatter: [0.03, 0.058, 0.045],
  waves: [[1.6, 0.075, 0.4, 0.5], [0.48, 0.12, 0.3, -0.6], [0.16, 0.13, 0.2, 0.25], [0.055, 0.1, 0.1, -1.1]],
  rough: 0.095, web: [0.36, 0.22, 1.25], foam: 0.35, weed: 0, dim: 0.5, wet: [0.4, 0.6], silt: 0.85,
};
/** a pond in a wood: a lake's water brown as tea, stiller (the empty valley's, 2026-12-28) */
export const PEAT_LOOK: WaterLook = {
  absorb: [0.62, 0.86, 1.6], scatter: [0.016, 0.021, 0.011],
  waves: [[2.4, 0.014, 1.3, 0], [0.7, 0.03, 0.95, 0.54], [0.2, 0.034, 0.55, -0.75], [0.07, 0.03, 0.33, 1.19]],
  rough: 0.065, web: [0.5, 0.1, 1.5], foam: 0.06, weed: 0.1, dim: 0.45, wet: [0.14, 0.55], silt: 0.6,
};
export const SWAMP_LOOK: WaterLook = {
  absorb: [1.7, 2.3, 3.8], scatter: [0.036, 0.04, 0.014],
  waves: [[1.9, 0.009, 1.05, 0], [0.52, 0.016, 0.78, 0.54], [0.14, 0.012, 0.47, -0.75], [0.05, 0, 0, 0]],
  rough: 0.055, web: [0.5, 0, 1], foam: 0, weed: 0.35, dim: 0.5, wet: [0.18, 0.46], silt: 0.4,
};

/** cycles of the wave picture's commonest wave across it: a wave `long` metres is the picture laid `long` times this wide */
const CYCLES = 6;

/** A look, and what every water shares, as uniforms. */
export function lookOf(l: WaterLook, wind: [number, number] = [1, 0.18]) {
  const w = new THREE.Vector2(...wind).normalize();
  return {
    ...BEHIND,
    ...RIPPLES,
    uAbsorb: { value: new THREE.Vector3(...l.absorb) },
    uScatter: { value: new THREE.Vector3(...l.scatter) },
    // (each wave: its way over the ground, one over the picture's width, its pace; and how steep each is)
    uWave: { value: l.waves.map(([long, , pace, turn]) => { const d = w.clone().rotateAround(new THREE.Vector2(), turn); return new THREE.Vector4(d.x, d.y, 1 / (long * CYCLES), pace); }) },
    uSteep: { value: new THREE.Vector4(...l.waves.map((q) => q[1])) },
    uRough: { value: l.rough * l.rough },
    uWeb: { value: new THREE.Vector3(1 / (l.web[0] * 5), l.web[1], l.web[2]) },
    uFoam: { value: l.foam },
    uWeed: { value: l.weed },
    uDim: { value: l.dim },
    uWet: { value: new THREE.Vector3(...l.wet, l.silt) },
  };
}

/** What the water shaders read of the world behind them: how far each point of it is, and where. */
export const BEHIND_GLSL = /* glsl */ `
  uniform sampler2D uScene;
  uniform highp sampler2D uSceneDepth;
  uniform float uGrab;
  uniform vec4 uScreen;
  uniform vec3 uRay0;
  uniform vec3 uRayX;
  uniform vec3 uRayY;
  uniform mat4 uViewProj;
  // metres straight ahead of the eye (not along the ray) that a depth stands for
  float metres( float d ) { return uScreen.z * uScreen.w / ( uScreen.w - d * ( uScreen.w - uScreen.z ) ); }
  float behindAt( vec2 uv ) { return metres( textureLod( uSceneDepth, uv, 0.0 ).r ); }
  vec3 rayAt( vec2 uv ) { return uRay0 + uv.x * uRayX + uv.y * uRayY; }`;

/**
 * The sea's surface as it moves, for the vertices and the points alike: swell; low breakers coming in one behind another
 * along the shore's own line, closer together and slower as it shoals (`here`: how deep, how far from the water's edge,
 * the way out from it, shorter where it is sheltered); and the sheet of the last one running up the sand and back.
 *
 * What differs along a crest is read at the place itself. It was read at so many metres along the shore, reckoned from
 * the map's middle by the shore's own way: 3,700 m off, every small turn of the shore slid it 70 m a metre, and the
 * surf was thirty hard furrows (2026-12-27).
 */
export const SURF = {
  /** metres between two at the water's edge, and how much more for each metre out; seconds between two */
  near: 8, more: 0.16, every: 4.9,
  /** how high the highest stand, how far out they are felt, and from where they break */
  high: 0.32, reach: 120, breaks: 50,
  /** the open sea's swell; and how far up over the sea's level the sheet runs, least and most */
  swell: 0.32, run: [0.035, 0.15],
};
/** where in its turn a breaker's crest is */
const CREST = 0.35;
export const SEA_GLSL = /* glsl */ `
  // which breaker a point is under and how far through it, in turns (x), each its own line and none quite along the
  // shore; and the same at the water's edge (y)
  vec2 surfTurn( vec2 p, float g, float t ) {
    float edge = ( textureLod( uWaves, p * 0.0051, 0.0 ).b - 0.5 ) * 1.3 + t / ${SURF.every.toFixed(2)};
    float turn = edge + log( 1.0 + g * ${(SURF.more / SURF.near).toFixed(5)} ) / ${SURF.more.toFixed(3)}, k = floor( turn ), through = sin( ( turn - k ) * 3.14159 );
    return vec2( turn + ( textureLod( uWaves, p * 0.0067 + k * vec2( 0.37, 0.61 ), 0.0 ).b - 0.5 ) * 0.7 * through * through, edge );
  }
  // The breaker there: how high the water stands, how that rises with the way out, how far past its crest (turns: under
  // 0 is its face), and how much of a wave it is at this place along its length. No narrower than what looks at it can
  // hold: \`blur\` turns to a point of the screen, \`least\` to the squares it is laid in. Wider, it is lower.
  vec4 surfAt( vec2 p, vec4 here, float turn, float blur, float least ) {
    float k = floor( turn ), past = turn - k - ${CREST}, g = here.g;
    float line = smoothstep( 0.32, 0.7, textureLod( uWaves, p * 0.0085 + k * vec2( 0.61, 0.23 ), 0.0 ).b );
    float high = min( ${SURF.high.toFixed(3)} * ( 0.3 + 0.7 * line ) * ( 1.0 - 0.45 * smoothstep( 18.0, 60.0, g ) ), 0.02 + 0.45 * max( here.r, 0.0 ) );
    high *= ( 1.0 - smoothstep( ${(SURF.reach * 0.5).toFixed(1)}, ${SURF.reach.toFixed(1)}, g ) ) * min( length( here.ba ), 1.0 ) * smoothstep( 0.0, 5.0, g );
    vec2 is = vec2( mix( 0.1, 0.24, smoothstep( 10.0, 60.0, g ) ), 0.28 ), w = sqrt( max( is, vec2( least ) ) * max( is, vec2( least ) ) + blur * blur );
    float wide = past < 0.0 ? w.x : w.y, e = exp( -past * past / ( wide * wide ) );
    high *= ( is.x + is.y ) / ( w.x + w.y );
    return vec4( high * ( e - 0.3 ), high * e * -2.0 * past / ( wide * wide * ( ${SURF.near.toFixed(1)} + ${SURF.more.toFixed(3)} * g ) ), past, line );
  }
  // The sheet running up the sand: how high it stands now, how high this one has got, and how lately (1: it is still there,
  // 0: long sunk in); and whether it is on its way up. One level along any few metres of beach, so that it has one edge.
  vec4 surfRun( vec2 p, float edge ) {
    float u = edge - ${(CREST - 0.05).toFixed(2)}, k = floor( u );
    u -= k;
    float most = mix( ${SURF.run[0].toFixed(3)}, ${SURF.run[1].toFixed(3)}, smoothstep( 0.2, 0.8, textureLod( uWaves, p * 0.0043 + k * vec2( 0.29, 0.53 ), 0.0 ).b ) );
    float now = most * ( u < 0.32 ? sin( u * 4.9087 ) : 1.0 - smoothstep( 0.32, 1.0, u ) );
    return vec4( now, u < 0.32 ? now : most, 1.0 - smoothstep( 0.45, 1.0, u ), smoothstep( 0.0, 0.05, u ) * ( 1.0 - smoothstep( 0.22, 0.4, u ) ) );
  }
  vec2 swellAt( vec2 p, float t ) { return p * 0.0093 - vec2( t * 0.055, t * 0.01 ); }
  float swellOf( float g ) { return ${(SURF.swell * 2).toFixed(3)} * smoothstep( 0.0, 40.0, g ); }`;

export const WATER_PARS = /* glsl */ `
  uniform sampler2D uWaves;
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSun;
  uniform float uSky;
  uniform vec3 uAbsorb;
  uniform vec3 uScatter;
  uniform vec3 uWet;
  uniform vec4 uWave[ 4 ];
  uniform vec4 uSteep;
  uniform float uRough;
  uniform vec3 uWeb;
  uniform float uFoam;
  uniform float uWeed;
  uniform float uDim;
  uniform float uPix;
  uniform sampler2D uRipple;
  uniform vec4 uRippleAt;
  varying vec3 vSea;
  #ifdef SEA_SKY
    uniform sampler2D envMap;
    #include <cube_uv_reflection_fragment>
  #endif
  #include <fog_pars_fragment>
  #ifndef USE_FOG
    uniform vec3 fogColor;
  #endif
  ${BEHIND_GLSL}

  vec3 skyIn( vec3 d, float rough ) {
    #ifdef SEA_SKY
      return textureCubeUV( envMap, d, rough ).rgb * uSky;
    #else
      return fogColor * mix( 1.0, 0.75, d.y );
    #endif
  }

  // How much of a wave picture laid this wide is lost in one point of the screen: what is lost of its waves as slopes
  // is given to the glitter as roughness, so that far water is broad light and not a shimmer.
  float lost( float foot, float inv ) { return smoothstep( 0.03, 0.4, foot * inv ); }

  // One size of wave: the picture laid along the way it runs and carried along it, its slopes turned back to the world's.
  void wave( vec2 p, vec4 w, float steep, float foot, inout vec2 s, inout float rough, inout float crest ) {
    vec2 d = w.xy, side = vec2( -d.y, d.x );
    vec4 t = texture2D( uWaves, vec2( dot( p, d ) - w.w * uTime, dot( p, side ) ) * w.z );
    vec2 q = ( t.rg * 2.0 - 1.0 ) * steep;
    float gone = lost( foot, w.z );
    s += ( q.x * d + q.y * side ) * ( 1.0 - gone );
    rough += steep * steep * 0.11 * gone;
    crest = max( crest, t.b * ( 1.0 - gone ) );
  }

  #ifndef USE_FOG
    uniform vec4 uWeather;
  #endif
  ${RINGS}

  // The rings running on it: their slope, and how high the water stands.
  vec3 stirred( vec2 p ) {
    if ( uRippleAt.w <= 0.0 ) return vec3( 0.0 );
    vec2 uv = ( p - uRippleAt.xy ) * uRippleAt.z, e = abs( uv - 0.5 );
    float in1 = ( 1.0 - smoothstep( 0.4, 0.49, max( e.x, e.y ) ) ) * uRippleAt.w;
    if ( in1 <= 0.0 ) return vec3( 0.0 );
    vec2 c = vec2( 1.0 / 256.0, 0.0 );
    float x1 = textureLod( uRipple, uv + c, 0.0 ).r, x0 = textureLod( uRipple, uv - c, 0.0 ).r;
    float z1 = textureLod( uRipple, uv + c.yx, 0.0 ).r, z0 = textureLod( uRipple, uv - c.yx, 0.0 ).r;
    return vec3( vec2( x1 - x0, z1 - z0 ) / ( 2.0 * c.x / uRippleAt.z ) * 1.7, ( x0 + x1 + z0 + z1 ) * 0.25 ) * in1;
  }

  // Close about what stands in it (a stone, a post, a leg): not where the bed itself comes up.
  float collar( float depth, float dist ) {
    #ifdef WATER_SOLID
      return 0.0;
    #else
      if ( uGrab < 0.5 ) return 0.0;
      float mine = metres( gl_FragCoord.z ), through = ( behindAt( gl_FragCoord.xy * uScreen.xy ) - mine ) * dist / mine;
      return ( 1.0 - smoothstep( 0.02, 0.24, through ) ) * smoothstep( 0.12, 0.3, depth );
    #endif
  }

  // How much of a thin water is there: nothing where the ground comes up to it, all of it a hand further out (by the
  // ground as drawn: a depth read at the ribbon's corners left a line along the bank)
  float thinned( float dist, float facing ) {
    #ifdef WATER_SOLID
      return 1.0;
    #else
      if ( uGrab < 0.5 ) return 1.0;
      float mine = metres( gl_FragCoord.z );
      return smoothstep( 0.0, 0.16, ( behindAt( gl_FragCoord.xy * uScreen.xy ) - mine ) * dist / mine * facing );
    #endif
  }

  #ifndef WATER_SOLID
  // The far bank in it: the mirrored ray walked through the world as drawn, in longer and longer steps, until it goes
  // behind something; then back and forth to where it did. What it met, and how sure (0: nothing, or off the screen).
  // (drawn: how far up and down the picture it is smeared, as a far bank is in water that is not quite still)
  // (a ray that leaves the picture: the bank stands on past its edge. With none of it found there the sky was mirrored
  // instead, and a swimmer looking down with the bank's top just out of sight had its mirrored picture come and go with
  // every nod: the owner's note, 2026-12-28. So what stands at the edge is carried on past it, less and less, as far as
  // the ray is outside when it is as deep as that.)
  vec4 beyond( vec3 from, vec3 way, vec2 edge ) {
    float d = behindAt( edge );
    vec4 a = uViewProj * vec4( from, 1.0 ), b = uViewProj * vec4( way, 0.0 );
    if ( d > uScreen.w * 0.6 || b.w < 1e-4 || d < a.w ) return vec4( 0.0 );
    vec2 off = max( abs( ( a + b * ( ( d - a.w ) / b.w ) ).xy / d ) - 1.0, 0.0 );
    vec3 met = ( textureLod( uScene, edge, 0.0 ).rgb + textureLod( uScene, edge - vec2( 0.0, 0.05 ), 0.0 ).rgb ) * 0.5;
    return vec4( min( met, vec3( 12.0 ) ), 1.0 - smoothstep( 0.0, 0.9, max( off.x, off.y ) ) );
  }
  vec4 mirrored( vec3 from, vec3 way, float dist, float drawn ) {
    float t = 0.25 + dist * 0.012, before = 0.0, grow = 1.42;
    for ( int i = 0; i < 17; i ++ ) {
      vec4 c = uViewProj * vec4( from + way * t, 1.0 );
      if ( c.w <= 0.0 ) return vec4( 0.0 );
      vec2 uv = c.xy / c.w * 0.5 + 0.5;
      if ( uv.x < 0.0 || uv.x > 1.0 || uv.y > 1.0 || uv.y < 0.0 ) return uv.y < 0.0 ? vec4( 0.0 ) : beyond( from, way, clamp( uv, vec2( 0.004 ), vec2( 0.996 ) ) );
      float deep = c.w - behindAt( uv );
      if ( deep > 0.0 && deep < ( t - before ) * 1.6 + 0.35 ) {
        float a = before, b = t;
        for ( int k = 0; k < 5; k ++ ) {
          float m = ( a + b ) * 0.5;
          c = uViewProj * vec4( from + way * m, 1.0 );
          uv = c.xy / c.w * 0.5 + 0.5;
          if ( c.w - behindAt( uv ) > 0.0 ) b = m; else a = m;
        }
        vec2 up = vec2( 0.0, drawn );
        vec3 met = ( textureLod( uScene, uv + up, 0.0 ).rgb + textureLod( uScene, uv - up, 0.0 ).rgb ) * 0.5;
        return vec4( min( met, vec3( 12.0 ) ), smoothstep( 0.0, 0.05, uv.y ) );
      }
      before = t;
      t *= grow;
    }
    return vec4( 0.0 );
  }
  #endif`;

/** The shading, once each water has said what it is at this point (see WATER_MAIN's head). */
export const WATER_MAIN = /* glsl */ `
  // given: p, V, dist, foot; depth (metres of water, by the world's own ground), slope (its waves), rough, crest, foam
  // (0 to 1, where it is white by itself), still (1 in a flooded room), shown (a river thins into a lake)
  vec3 ring = stirred( p );
  slope += ring.xy + rainRings( p, dist, uTime );
  // (and further out than a ring can be seen, a skin of them)
  rough += 0.004 * uWeather.w * smoothstep( 6.0, 24.0, dist );
  // (looked across, a wave's far side is hidden: what is seen is flatter than the wave)
  vec3 N = normalize( vec3( -slope.x, 1.0, -slope.y ) );
  float NoV = max( dot( N, V ), 0.03 );
  vec3 down = refract( -V, N, 0.75 );
  float under = max( -down.y, 0.5 );

  vec3 light = fogColor * 0.9 + uSun * max( uSunDir.y, 0.0 ) * 0.16;
  float path = max( depth, 0.0 ) / under, thick = max( depth, 0.0 ), touch = 1.0;
  vec3 bed = vec3( 0.0 );
  #ifndef WATER_SOLID
    vec2 uv = gl_FragCoord.xy * uScreen.xy;
    float mine = metres( gl_FragCoord.z );
    if ( uGrab > 0.5 ) {
      float along = dist / mine, through = max( behindAt( uv ) - mine, 0.0 ) * along;
      // (the bent ray down to the bed, or as far as whatever stands close behind: a post is broken at the water line)
      // (at its very edge it hardly bends at all: the line it meets the ground in stays whole)
      float here0 = vSea.y - ( cameraPosition.y + rayAt( uv ).y * ( mine + through / along ) );
      float t = min( path, through ) * mix( 0.25, 1.0, smoothstep( 0.04, 0.22, here0 ) );
      vec4 c = uViewProj * vec4( vSea + down * t, 1.0 );
      // (eased off toward the picture's own edge, past which nothing is known)
      vec2 bent = c.xy / c.w * 0.5 + 0.5 - uv, room = mix( uv, 1.0 - uv, step( 0.0, bent ) );
      bent = uv + clamp( bent * smoothstep( vec2( 0.0 ), vec2( 0.12, 0.42 ), room ), -0.95 * uv, 0.95 * ( 1.0 - uv ) );
      float far = behindAt( bent );
      // (something standing before the water is not seen in it)
      if ( far < mine - 0.02 ) { bent = uv; far = behindAt( uv ); }
      vec3 G = cameraPosition + rayAt( bent ) * far;
      thick = clamp( vSea.y - G.y, 0.0, 60.0 );
      path = min( thick / under, max( far - mine, 0.0 ) * along + 0.02 );
      touch = smoothstep( 0.0, 0.035, thick );
      bed = min( textureLod( uScene, bent, 0.0 ).rgb, vec3( 12.0 ) );
      // (its bed is silt and gravel, whatever grows on the bank)
      bed = mix( bed, dot( bed, vec3( 0.3, 0.6, 0.1 ) ) * vec3( 0.86, 0.74, 0.57 ), uWet.z * smoothstep( 0.0, 0.3, thick ) );
      // (the sun's web: two nets of light drifting across each other, bright where both are, laid along the sun's own
      // way down; only where the bed is sunlit, and none by the moon or under cloud)
      float web = uWeb.y * ( 1.0 - uWeather.x ) * smoothstep( 0.03, 0.2, thick ) * ( 1.0 - smoothstep( 0.35 * uWeb.z, uWeb.z, thick ) ) * smoothstep( 0.1, 0.5, uSunDir.y ) * ( 1.0 - smoothstep( 14.0, 45.0, dist ) );
      if ( web > 0.004 ) {
        vec2 g = G.xz + uSunDir.xz / max( uSunDir.y, 0.2 ) * thick * 0.7 + slope * 0.6;
        float soft = thick * 1.6, a = textureLod( uWaves, g * uWeb.x + vec2( uTime * 0.021, uTime * 0.013 ), soft ).a, b = textureLod( uWaves, g * uWeb.x * 1.31 + vec2( -uTime * 0.017, uTime * 0.019 ) + 0.37, soft ).a;
        float n = min( a, b ), lum = dot( bed, vec3( 0.3, 0.6, 0.1 ) ), sunny = smoothstep( 0.014, 0.04, lum / max( dot( uSun, vec3( 0.3, 0.6, 0.1 ) ), 0.05 ) );
        bed *= 1.0 + web * sunny * ( pow( n, 2.6 ) * 6.5 - 0.6 );
      }
    }
  #endif
  // (light goes down through it as well as up)
  vec3 clear = exp( -uAbsorb * ( path + thick * 0.8 ) );
  vec3 body = uScatter * light * ( 1.0 - exp( -uAbsorb * path * 1.7 ) ) * ( 1.0 - 0.75 * still );
  // (a low sun behind a wave shows green through it)
  body += uScatter * uSun * pow( max( dot( -V, uSunDir ), 0.0 ), 4.0 ) * lift;

  // what is mirrored. (Rough water mirrors less of the flat glance than still water does.)
  float sigma = sqrt( rough );
  float F = 0.0204 + 0.9796 * pow( 1.0 - NoV, 5.0 * exp( -2.7 * sigma ) ) / ( 1.0 + 22.0 * pow( sigma, 1.5 ) );
  // (a glance's mirrored ray never goes down into the water: the next wave's face, which is sky)
  vec3 R = reflect( -V, normalize( vec3( N.x, N.y * ( 1.0 + 1.2 * smoothstep( 0.35, 0.02, V.y ) ), N.z ) ) );
  R.y = abs( R.y ) + 0.004;
  R = normalize( R );
  vec3 sky = skyIn( R, clamp( 0.06 + sigma * 1.6, 0.06, 0.6 ) ) * ( 1.0 - uDim * ( 1.0 - smoothstep( 0.0, 0.5, R.y ) ) );
  #ifndef WATER_SOLID
    // (looked down into it mirrors a fortieth: the bank is not walked to for that)
    float worth = smoothstep( 0.035, 0.06, F );
    if ( uGrab > 0.5 && worth > 0.0 ) {
      // (a point of the screen lies long over far water, as long as the eye is low: many waves in it, one of them drawn,
      // and the far bank came up in hard dashes. So by that length: its waves flattened, and what is met drawn out.)
      float laid = dist * uPix / max( V.y, 0.006 );
      vec3 calm = normalize( mix( R, vec3( -V.x, abs( V.y ) + 0.004, -V.z ), 0.93 * smoothstep( 0.08, 0.9, laid ) ) );
      vec4 seen = mirrored( vSea + vec3( 0.0, 0.02, 0.0 ), calm, dist, 0.0075 * smoothstep( 0.1, 1.2, laid ) );
      sky = mix( sky, seen.rgb, seen.a * worth );
    }
  #endif
  sky = mix( sky, fogColor * 0.04, still );

  // the sun's glitter: the share of the waves here that are turned to throw it at the eye
  vec3 H = normalize( V + uSunDir );
  vec2 off = H.xz / max( H.y, 0.05 ) - N.xz / N.y;
  float s2 = uRough * 0.05 + 0.0002 + rough;
  float D = exp( -dot( off, off ) / ( 2.0 * s2 ) ) / ( 6.2832 * s2 * pow( max( H.y, 0.05 ), 4.0 ) );
  float FH = 0.0204 + 0.9796 * pow( 1.0 - max( dot( H, V ), 0.0 ), 5.0 );
  vec3 spark = uSun * min( D * FH / ( 4.0 * max( NoV, 0.12 ) ), 14.0 ) * step( 0.0, uSunDir.y ) * ( 1.0 - still );

  #ifdef WATER_SEA
    // (a hand's breadth of water over sand mirrors no more than the shining sand it has just left: no line between them)
    touch = mix( 0.7, 1.0, smoothstep( 0.0, 0.3, thick ) );
    // (and its white gives out raggedly where it does, and not along its squares)
    foam *= smoothstep( 0.0, 0.025, thick - ( 1.0 - net ) * 0.05 );
  #endif
  F *= touch;
  vec3 col = body * ( 1.0 - F ) + sky * F + spark * touch;
  clear *= 1.0 - F;
  // (its first hand's breadth as dark as the wet ground it runs up to, or its edge is a line)
  #ifdef WATER_SEA
    clear *= mix( uWet.y, 1.0, smoothstep( 0.0, 0.35, thick ) );
  #else
    // (as far off as the wet ground is drawn, wetMaterial: past it the dark edge had nothing to run up to, and a swamp a
    // hand deep was drawn round with a pen from the air. The owner's note, 2026-12-27: "looks verry buggy")
    clear *= mix( mix( mix( uWet.y, 1.0, 0.25 ), 1.0, smoothstep( 35.0, 65.0, dist ) ), 1.0, smoothstep( 0.0, 0.28, thick ) );
  #endif
  vec3 froth = vec3( 0.72, 0.78, 0.76 ) * ( fogColor * 1.0 + uSun * max( uSunDir.y, 0.0 ) * 0.3 ) * ( 1.0 - 0.75 * still );
  col = mix( col, froth, foam );
  clear *= 1.0 - foam;
  if ( weed > 0.0 ) {
    vec3 green = mix( vec3( 0.045, 0.062, 0.016 ), vec3( 0.085, 0.1, 0.03 ), crest ) * ( fogColor * 1.1 + uSun * max( uSunDir.y, 0.0 ) * 0.3 ) * ( 1.0 - 0.75 * still );
    col = mix( col, green, weed );
    clear *= 1.0 - weed;
  }
  // the air between: over the water's own light. What came up through it has its own on it already
  #ifdef USE_FOG
    float air = atmoFogAmount( cameraPosition, -V, dist );
    col = mix( col, atmoFogColor( -V ) * ( 1.0 - dot( clear, vec3( 0.3333 ) ) ), air );
  #endif
  float a = 1.0;
  #ifdef WATER_SOLID
    col += clear * uScatter * light;
  #else
    if ( uGrab > 0.5 ) col += bed * clear;
    else a = 1.0 - dot( clear, vec3( 0.3333 ) );
    col *= shown;
    a *= shown;
  #endif
  gl_FragColor = vec4( clamp( col, 0.0, 32.0 ), clamp( a, 0.0, 1.0 ) );
  if ( any( isnan( gl_FragColor ) ) ) gl_FragColor = vec4( 0.0 );`;

/**
 * The wet ground just over a water's edge: the water's own shape drawn once more, only where the ground stands before it,
 * and the ground there darkened by how little it is above the water, up to `uWet.x` metres (its edge broken, as damp
 * is). What stands in the water is wet as far up. Told by the picture behind, so nothing without it. By the sea (`moves`)
 * it is told by the still sea, whatever the wave: dark where the sheets run, and shining with the sky where the last one
 * has just drawn back, until it has sunk in.
 */
export function wetMaterial(uniforms: Record<string, THREE.IUniform>, defines: Record<string, string>, vertexShader: string, moves: boolean) {
  return new THREE.ShaderMaterial({
    uniforms,
    defines: { ...defines, WATER_WET: '' },
    vertexShader,
    fragmentShader: /* glsl */ `
      ${WATER_PARS}
      #ifdef WATER_SEA
        varying vec4 vRun;
      #endif
      #ifdef WATER_LEANS
        varying vec4 vFlow;
        varying vec4 vWater;
      #endif
      void main() {
        if ( uGrab < 0.5 ) discard;
        vec2 uv = gl_FragCoord.xy * uScreen.xy;
        float far = behindAt( uv );
        if ( far > 70.0 * ${moves ? '4.0' : '1.0'} ) discard;
        vec3 G = cameraPosition + rayAt( uv ) * far;
        float up = G.y - vSea.y, n = texture2D( uWaves, G.xz * 0.29 ).b * 0.6 + texture2D( uWaves, G.xz * 0.07 ).b * 0.7;
        #ifdef WATER_LEANS
          // (a brook's surface leans down its fall: so far over that, not over the point of it behind the ground)
          if ( vWater.w < 0.0 ) up += dot( G.xz - vSea.xz, normalize( vFlow.xy ) ) * vFlow.w;
        #endif
        if ( up < -0.05 || up > uWet.x * 1.6 ) discard;
        // (the plane met far past the ground that hides it is another shore's)
        float near = 1.0 - smoothstep( ${moves ? '200.0, 280.0' : '45.0, 70.0'}, far );
        #ifdef WATER_SEA
          float edge = 1.0 - smoothstep( 0.0, 0.035, up + ( n - 0.65 ) * 0.02 );
          up += vRun.x;
          float damp = ( 1.0 - smoothstep( 0.0, uWet.x * ( 0.35 + n * 0.5 ), up - 0.05 ) ) * near;
          vec3 V = normalize( cameraPosition - G );
          // (full where the water ends, and gone a metre up the sand: the sheet itself has no line to end in)
          float film = max( ( 1.0 - smoothstep( vRun.y * 0.95, vRun.y + 0.035, up + ( n - 0.65 ) * 0.03 ) ) * vRun.z, edge ) * near;
          vec2 s = ( texture2D( uWaves, G.xz * 0.83 ).rg * 2.0 - 1.0 ) * 0.02;
          vec3 R = reflect( -V, normalize( vec3( s.x, 1.0, s.y ) ) );
          R.y = abs( R.y ) + 0.004;
          float F = 0.0204 + 0.9796 * pow( 1.0 - max( V.y, 0.03 ), 5.0 );
          gl_FragColor = vec4( skyIn( normalize( R ), 0.12 ) * F * film * 0.7, mix( 1.0, uWet.y, damp ) * ( 1.0 - F * film * 0.7 ) );
        #else
          float damp = ( 1.0 - smoothstep( 0.0, uWet.x * ( 0.55 + n * 0.75 ), up ) ) * near;
          gl_FragColor = vec4( mix( vec3( 1.0 ), vec3( uWet.y ) * vec3( 0.97, 1.0, 1.02 ), damp ), 1.0 );
        #endif
      }`,
    transparent: true,
    // (the sea's: what is there by what is left of its light, and the sky's shine on it)
    ...(moves
      ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }
      : { blending: THREE.MultiplyBlending, premultipliedAlpha: true }),
    depthWrite: false,
    depthFunc: THREE.GreaterDepth,
    fog: false,
  });
}
