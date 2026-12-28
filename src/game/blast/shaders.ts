// The shaders blasts are drawn by: the cards of fire, smoke and dust, and what is thrown out of the ground.
// (One part of blast.ts, cut out of it whole on 2026-12-27 so that it can be read and worked on alone: nothing in it was changed.)

import * as THREE from 'three';
import { LOOK as FLAME } from '../flames';
import { LAND } from './rules';

/**
 * The fog and the gas, as the game's own lit things take them, for something that reckons them at its corners
 * and not at every point: the same lines (src/world/atmosphere.ts writes them into three.js for everything
 * else), with the one thing in them that only a point of the picture knows taken out.
 */
export function airGlsl(): string {
  // (nor the camera's matrix, which the fog's lines ask for in a picture's points and three.js gives every vertex
  // shader already: asked twice, no smoke, dust, spark or flame was drawn from 2026-10-18 on, each a shader that
  // would not build, and every shot that raised dust drew with one (found 2026-10-19 hunting a lost picture))
  return THREE.ShaderChunk.fog_pars_fragment.replace('varying vec3 vFogWorldPos;', '').replace('uniform mat4 projectionMatrix;', '').replace(/gl_FragCoord/g, 'vec4( 0.5 )');
}

/** `vAir`: what the air adds (rgb) and how much of the thing is left (a), reckoned at `world` */
export const AIR_AT = /* glsl */ `
  #ifdef USE_FOG
  {
    vec3 airRay = world - cameraPosition;
    float airFar = length( airRay );
    vec3 airDir = airRay / max( airFar, 1e-4 );
    float lost = atmoFogAmount( cameraPosition, airDir, airFar );
    vAir = vec4( atmoFogColor( airDir ) * lost, 1.0 - lost );
  }
  #else
    vAir = vec4( 0.0, 0.0, 0.0, 1.0 );
  #endif`;

export const CARD_VERT = () => /* glsl */ `
  attribute vec3 iMid;
  attribute vec4 iShape;
  attribute vec4 iAxis;
  attribute vec4 iRect;
  attribute vec4 iRect2;
  attribute vec4 iTint;
  attribute vec4 iKind;
  attribute vec4 iMore;
  uniform vec3 uSun;
  varying vec2 vOn;
  varying vec4 vRect;
  varying vec4 vRect2;
  varying vec4 vTint;
  varying vec4 vKind;
  varying vec4 vMore;
  varying vec2 vHalf;
  varying vec4 vAir;
  // x: how far over its floor this point is; y: how lit by the sky and the sun; z: 1 where the picture is pushed about from inside
  varying vec3 vAt;
  ${airGlsl()}
  void main() {
    vec3 toEye = cameraPosition - iMid;
    float far = length( toEye );
    vec3 eye = toEye / max( far, 1e-4 );
    vec3 right, up;
    float near = 1.0, rolls = 0.0;
    if ( iAxis.w < 0.5 ) {
      // facing the eye, turned about the line to it
      vec3 ref = abs( eye.y ) > 0.98 ? vec3( 1.0, 0.0, 0.0 ) : vec3( 0.0, 1.0, 0.0 );
      vec3 r0 = normalize( cross( ref, eye ) ), u0 = cross( eye, r0 );
      float c = cos( iShape.z ), s = sin( iShape.z );
      right = ( r0 * c + u0 * s ) * iShape.x;
      up = ( u0 * c - r0 * s ) * iShape.y;
      // (as the eye comes into it, it is let go: a card that fills the whole picture is a wall, and is paid for point by point)
      float big = max( iShape.x, iShape.y );
      near = smoothstep( 0.3 * big, 0.3 * big + max( 0.7, 0.6 * big ), far );
      rolls = 1.0;
    } else if ( iAxis.w < 1.5 ) {
      // a streak: as long as it is said, and turned about its own length to face the eye
      up = iAxis.xyz;
      right = normalize( cross( up, eye ) + vec3( 1e-5, 0.0, 0.0 ) ) * iShape.x;
      near = smoothstep( 0.2, 0.9, far );
    } else {
      // laid on ground that faces iAxis
      vec3 n = iAxis.xyz;
      vec3 t = normalize( cross( n, vec3( 0.0, 0.0, 1.0 ) ) ), b = cross( t, n );
      float c = cos( iShape.z ), s = sin( iShape.z );
      right = ( t * c + b * s ) * iShape.x;
      up = ( b * c - t * s ) * iShape.y;
    }
    vec3 off = right * position.x + up * position.y;
    vec3 world = iMid + off;
    vec3 way = off / max( length( off ), 1e-4 );
    vOn = position.xy;
    vRect = iRect;
    vRect2 = iRect2;
    vTint = vec4( iTint.rgb, iTint.a * near );
    vKind = iKind;
    vMore = iMore;
    vHalf = vec2( length( right ), length( up ) );
    // (lit from above and from the sun's side: what makes a flat puff a round one)
    vAt = vec3( world.y - iShape.w, iAxis.w > 1.5 ? 1.0 : 0.8 + 0.22 * way.y + 0.3 * max( dot( way, uSun ), 0.0 ), rolls );
    ${AIR_AT}
    gl_Position = projectionMatrix * viewMatrix * vec4( world, 1.0 );
  }`;

export const CARD_FRAG = /* glsl */ `
  uniform sampler2D tSheet;
  uniform sampler2D tFire;
  uniform sampler2D tRipple;
  uniform float uTime;
  uniform float uDaylight;
  varying vec2 vOn;
  varying vec4 vRect;
  varying vec4 vRect2;
  varying vec4 vTint;
  varying vec4 vKind;
  varying vec4 vMore;
  varying vec2 vHalf;
  varying vec4 vAir;
  varying vec3 vAt;
  void main() {
    float fade = vTint.a;
    if ( vMore.w > 0.0 ) fade *= smoothstep( 0.0, vMore.w, vAt.x );
    if ( fade < 0.003 ) discard;
    vec2 on = vOn * 0.5 + 0.5;
    float fire = step( 0.5, vKind.x ), own = vKind.w;
    // A picture is a still. What moves in it is where each point of the card reads it from: pushed about by a
    // pattern that runs through it (fast through fire, which boils; slowly through smoke, which rolls), fixed
    // in metres, so that a card that swells shows more of the pattern and is not the same picture stretched.
    vec2 at = vOn * vHalf;
    float runs = uTime * mix( 0.42, 2.3, fire );
    vec2 a = texture2D( tRipple, at * 0.5 + vec2( own * 3.7, own * 5.3 - runs * 0.5 ) ).rg - 0.5;
    vec2 b = texture2D( tRipple, at * 1.5 + vec2( own * 9.1 + runs * 0.3, own * 2.9 - runs * 0.9 ) ).gr - 0.5;
    vec2 push = ( a * 0.2 + b * 0.08 ) * min( 0.5 + 0.35 * max( vHalf.x, vHalf.y ), 1.3 ) * vAt.z * mix( 0.8, 1.0, fire );
    vec2 from = on + push / ( 2.0 * max( vHalf, vec2( 0.01 ) ) );
    float edge = smoothstep( 0.0, 0.08, from.x ) * smoothstep( 0.0, 0.08, 1.0 - from.x ) * smoothstep( 0.0, 0.08, from.y ) * smoothstep( 0.0, 0.08, 1.0 - from.y );
    edge = mix( 1.0, edge, vAt.z );
    vec2 q = clamp( from, 0.0, 1.0 );
    vec3 body, light = vec3( 0.0 );
    float alpha, covers;
    if ( fire > 0.5 ) {
      vec4 t = texture2D( tFire, vec2( mix( vRect.x, vRect.z, q.x ), mix( vRect.w, vRect.y, q.y ) ) );
      if ( vMore.x > 0.002 ) t = mix( t, texture2D( tFire, vec2( mix( vRect2.x, vRect2.z, q.x ), mix( vRect2.w, vRect2.y, q.y ) ) ), vMore.x );
      // What the photograph gives is how HOT each point is and how yellow; the colour is made from those two for
      // the curve this game's picture is finished by (src/game/flames.ts: LOOK). A ball of fire cools: vKind.z is
      // its heat, over 1 at the first (whiter than a flame), 1 a flame, and falling: as it falls only what is
      // brightest in the picture still burns, and the rest of it is soot with a dull red in it.
      float hot = max( t.r, max( t.g, t.b ) );
      float thin = smoothstep( 0.02, 0.5, hot );
      float heat = smoothstep( 0.03, 0.75, dot( t.rgb, vec3( 0.3, 0.6, 0.1 ) ) );
      // (A photograph a hand wide, drawn as a ball of fire five metres across, is smooth where fire is not: a
      // finer run of the same pattern, fixed in metres as the push is, breaks its heat up into the small
      // dark and bright of a thing that is boiling.)
      float grain = texture2D( tRipple, at * 2.9 + vec2( own * 4.1 + runs * 0.2, own * 7.7 - runs * 1.2 ) ).r;
      heat = clamp( heat * ( 0.66 + 0.68 * grain ), 0.0, 1.0 );
      float warm = min( vKind.z, 1.0 );
      float cold = ( 1.0 - warm ) * 1.3;
      float burns = smoothstep( cold - 0.25, cold + 0.05, heat );
      // (and as it cools what still burns is redder, dimmer and thinner: yellow, then orange, then a dull red)
      float red = mix( ${FLAME.red[0].toFixed(3)}, ${FLAME.red[1].toFixed(3)}, heat ) * max( vKind.z, 1.0 ) * mix( 0.5, 1.0, warm );
      vec3 flame = vec3( red, red * min( t.g / max( t.r, 0.001 ), 0.62 ) * ${FLAME.green.toFixed(3)} * mix( 0.5, 1.0, warm ), red * ${FLAME.blue.toFixed(3)} );
      vec3 soot = vec3( 0.045, 0.036, 0.03 ) * uDaylight + vec3( 0.3, 0.05, -0.02 ) * heat * warm;
      body = mix( soot, flame, burns );
      alpha = t.a * edge * fade * mix( 0.3, 1.0, thin ) * smoothstep( 0.02, 0.24, t.a ) * mix( 0.6, 1.0, max( warm, 1.0 - burns ) );
      light = body * ${FLAME.glow.toFixed(3)} * burns;
      covers = alpha;
    } else {
      float d = texture2D( tSheet, vec2( mix( vRect.x, vRect.z, q.x ), mix( vRect.w, vRect.y, q.y ) ) ).r;
      alpha = clamp( d * vMore.y, 0.0, 1.0 ) * edge * fade;
      float dense = smoothstep( 0.15, 0.85, d );
      // smoke and dust: as bright as the hour, lit from above and from the sun's side, dark at the heart; and
      // while there is a fire in it, lit by that from inside
      body = vTint.rgb * mix( 1.0, vMore.z, dense ) * uDaylight * vAt.y + vec3( 1.0, 0.36, -0.07 ) * vKind.z * ( 0.12 + 0.88 * dense * dense );
      // (what is all light, a spark or the flash, is its own colour whatever the hour, and hides nothing)
      body = mix( body, vTint.rgb, vKind.y );
      covers = alpha * ( 1.0 - vKind.y );
    }
    if ( alpha < 0.003 ) discard;
    // (the air between: a body is lost into it, and a light is only dimmed by it)
    vec3 seen = mix( body * vAir.a + vAir.rgb, body * vAir.a, fire > 0.5 ? 0.0 : vKind.y );
    gl_FragColor = vec4( seen * alpha + light * vAir.a * alpha, covers );
  }`;

/**
 * The thrown ground.
 *
 * The download is 1,416 pieces, each moved by keys of its own. Baked (scripts/blast.mjs), it is one shape, every
 * point of it knowing which piece it is of, and a table: a row a piece, two places a frame (where the piece is
 * and whether it is there yet; how it is turned), thirty frames a second for three seconds, as the download has
 * them. The shader reads the two frames either side of the moment and goes between them: nothing is reckoned for
 * it here but a clock. Each blast that throws is one more copy of the shape in the same draw, with its own
 * place, clock, size, paint and room.
 *
 * It is thrown about the way the ground faces (on a slope it lands on the slope). It is not solid: where a wall
 * stands in its way, the pieces bound that way are drawn in toward the blast so that they come down at the wall's
 * foot and not through it (eight ways round are looked along, and a piece takes what its own way allows); under a
 * roof they are held under it. It lands on the ground as the ground is (see LAND), and when it has lain a few
 * seconds it sinks into it.
 */
export const THROWN_PARS = /* glsl */ `
  attribute vec2 aUv;
  attribute vec2 aWho;
  attribute vec4 iAt;
  attribute vec4 iHow;
  attribute vec4 iUp;
  attribute vec4 iPaint;
  attribute vec3 iTop;
  attribute vec3 iSide;
  attribute vec4 iReachA;
  attribute vec4 iReachB;
  uniform sampler2D tMotion;
  uniform sampler2D tThrownLand;
  // x: frames, y: pieces, z: a point of the shape is this many metres at the most (its numbers run to one), w: frames a second
  uniform vec4 uThrown;
  // where a point's place on its picture runs from and to; how far out and how high the download throws
  uniform vec4 uThrownUv;
  varying vec3 vThrownUv;
  varying vec3 vThrownTint;
  vec3 thrownTurn( vec4 q, vec3 v ) { return v + 2.0 * cross( q.xyz, cross( q.xyz, v ) + q.w * v ); }`;

export const THROWN_VERT = /* glsl */ `
  vec3 transformed;
  {
    int piece = int( aWho.x + 0.5 );
    float fr = clamp( iAt.w * uThrown.w, 0.0, uThrown.x - 1.001 );
    int f0 = int( floor( fr ) );
    float w = fr - float( f0 );
    vec4 pA = texelFetch( tMotion, ivec2( f0 * 2, piece ), 0 ), qA = texelFetch( tMotion, ivec2( f0 * 2 + 1, piece ), 0 );
    vec4 pB = texelFetch( tMotion, ivec2( f0 * 2 + 2, piece ), 0 ), qB = texelFetch( tMotion, ivec2( f0 * 2 + 3, piece ), 0 );
    vec4 pEnd = texelFetch( tMotion, ivec2( int( uThrown.x - 1.0 ) * 2, piece ), 0 );
    float size = iHow.x;
    // which pieces: the biggest come first in the table, and a blast far off throws only so many of them
    float there = mix( pA.w, pB.w, w ) * step( aWho.x + 0.5, iHow.y * uThrown.y ) * smoothstep( 0.0, 0.07, iAt.w );
    vec3 p = mix( pA.xyz, pB.xyz, w );
    vec3 own = thrownTurn( normalize( mix( qA, qB, w ) ), position * uThrown.z * there );
    // turned about the upright, each blast its own way: no two throw the same heap
    float cy = cos( iUp.w ), sy = sin( iUp.w );
    vec2 lands = vec2( pEnd.x * cy + pEnd.z * sy, -pEnd.x * sy + pEnd.z * cy );
    // how far its own way is open (eight ways round, and between two of them a share of each)
    float sector = ( atan( lands.x, lands.y ) / 6.2831853 + 0.5 ) * 8.0;
    int s0 = int( floor( sector ) ) % 8, s1 = ( s0 + 1 ) % 8;
    float open = mix( s0 < 4 ? iReachA[ s0 ] : iReachB[ s0 - 4 ], s1 < 4 ? iReachA[ s1 ] : iReachB[ s1 - 4 ], fract( sector ) );
    float held = min( 1.0, max( open - 0.15, 0.05 ) / max( length( lands ) * size, 0.01 ) );
    float under = min( 1.0, max( iHow.w - 0.2, 0.05 ) / ( uThrownUv.w * size ) );
    vec3 at = vec3( ( p.x * cy + p.z * sy ) * held, p.y * under, ( -p.x * sy + p.z * cy ) * held ) * size;
    // the ground where it is bound for, over or under the blast's own slope: taken on as it flies
    vec2 g = clamp( lands * held / ( uThrownUv.z * ${LAND.out.toFixed(2)} ) * 0.5 + 0.5, 0.0, 1.0 ) * ${(LAND.n - 1).toFixed(1)};
    ivec2 g0 = min( ivec2( floor( g ) ), ivec2( ${LAND.n - 2} ) );
    vec2 gw = g - vec2( g0 );
    float ground = mix(
      mix( texelFetch( tThrownLand, ivec2( g0.y * ${LAND.n} + g0.x, gl_InstanceID ), 0 ).r, texelFetch( tThrownLand, ivec2( g0.y * ${LAND.n} + g0.x + 1, gl_InstanceID ), 0 ).r, gw.x ),
      mix( texelFetch( tThrownLand, ivec2( ( g0.y + 1 ) * ${LAND.n} + g0.x, gl_InstanceID ), 0 ).r, texelFetch( tThrownLand, ivec2( ( g0.y + 1 ) * ${LAND.n} + g0.x + 1, gl_InstanceID ), 0 ).r, gw.x ), gw.y );
    at.y += ground * smoothstep( 0.0, 0.45, iAt.w / ( uThrown.x / uThrown.w ) );
    own = vec3( own.x * cy + own.z * sy, own.y, -own.x * sy + own.z * cy ) * size;
    at += own;
    at.y -= iHow.z;
    vec3 n = iUp.xyz;
    vec3 t = normalize( cross( n, vec3( 0.0, 0.0, 1.0 ) ) ), b = cross( t, n );
    transformed = iAt.xyz + t * at.x + n * at.y + b * at.z;
    float side = aWho.y;
    vThrownUv = vec3( mix( vec2( uThrownUv.x ), vec2( uThrownUv.y ), aUv ) * mix( iPaint.z, iPaint.w, side ), mix( iPaint.x, iPaint.y, side ) );
    // (no two pieces quite the same shade)
    vThrownTint = mix( iTop, iSide, side ) * ( 0.82 + 0.36 * fract( aWho.x * 0.61803 ) );
  }`;

export const THROWN_FRAG = /* glsl */ `
  {
    vec3 paint = texture( tThrownPaint, vThrownUv ).rgb;
    // (held down as the ground holds its own pictures down: src/world/terrain.ts)
    float lum = dot( paint, vec3( 0.299, 0.587, 0.114 ) );
    paint *= ( lum < 0.34 ? lum : 0.34 + ( lum - 0.34 ) * 0.22 ) / max( lum, 1e-4 );
    diffuseColor.rgb *= paint * vThrownTint;
  }`;
