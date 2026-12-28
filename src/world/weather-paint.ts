// What the weather is to the shaders (src/sim/weather.ts is what it is; src/game/weather.ts drives it). One set of numbers,
// shared by everything lit, by the haze, the sky and the water. With no weather each of these lines is one comparison.

import * as THREE from 'three';

/** the roofs near the eye: so many places a side, a metre apart, going round on themselves as the eye goes */
export const ROOFS = { side: 64, reach: 30 };
export const weatherUniforms = {
  /** how grey the sky is, how thick the air, how wet what lies open is, how hard it rains: each 0 to 1 */
  uWeather: { value: new THREE.Vector4() },
  /** the height of the highest thing over each place near the eye (`Roofs`, src/game/weather.ts) */
  tRoofs: { value: null as THREE.Texture | null },
  /** the eye's own place, and whether the roofs are known */
  uRoofs: { value: new THREE.Vector3() },
  /** how far the wind over the sand has gone, metres, and how hard it blows there (src/world/blown-sand.ts) */
  uSand: { value: new THREE.Vector4() },
};

/** the air of a grey day over the gain the sky is drawn with */
export const GREY_AIR = new THREE.Color(0.61, 0.64, 0.675);
export const GREY_AIR_GLSL = `vec3(${GREY_AIR.toArray().map((v) => v.toFixed(4)).join(', ')})`;

/** Rain on water: rings, each opening for half a second round a place of its own. Their slope, to be laid on the waves'. */
export const RINGS = /* glsl */ `
vec2 rainRings( vec2 p, float dist, float now ) {
  vec2 s = vec2( 0.0 );
  float near = uWeather.w * ( 1.0 - smoothstep( 9.0, 26.0, dist ) );
  if ( near <= 0.0 ) return s;
  for ( int i = 0; i < 3; i ++ ) {
    float k = float( i ), wide = 0.34 + 0.13 * k;
    vec2 q = p / wide + k * 17.3, c = floor( q );
    vec3 h = fract( sin( vec3( dot( c, vec2( 127.1, 311.7 ) ), dot( c, vec2( 269.5, 183.3 ) ), dot( c, vec2( 419.2, 371.9 ) ) ) + k ) * 43758.5453 );
    float t = now * ( 1.5 + 0.5 * h.z ) + h.z * 9.0, n = floor( t );
    t -= n;
    h.xy = fract( h.xy + n * vec2( 0.7548777, 0.5698403 ) );
    if ( fract( h.z * 7.0 + n * 0.618 ) > 0.35 + 0.65 * uWeather.w ) continue;
    vec2 to = ( q - c - 0.28 - 0.44 * h.xy ) * wide;
    float r = length( to ), at = ( r - t * 0.26 * wide - 0.004 ) / ( 0.006 + 0.016 * t );
    s += to / max( r, 0.002 ) * at * exp( - at * at ) * ( 1.0 - t ) * ( 1.0 - t ) * 0.85;
  }
  return s * near;
}`;

/**
 * A bolt in the sky: down out of the cloud to the ground, bent at every scale, with two branches that die out on the way.
 * `uBolt`: which way it is (radians, as atan( z, x )), how bright it burns now, and its number, which is its shape.
 */
export const BOLT = /* glsl */ `
uniform vec3 uBolt;
float jag( float h, float seed ) {
  float s = 0.0, a = 0.042, f = 8.0;
  for ( int i = 0; i < 5; i ++ ) {
    float n = floor( h * f ), k = h * f - n;
    s += a * ( mix( fract( sin( n * 127.1 + seed * 7.31 ) * 43758.5453 ), fract( sin( ( n + 1.0 ) * 127.1 + seed * 7.31 ) * 43758.5453 ), k ) - 0.5 );
    a *= 0.52; f *= 2.3; seed += 3.7;
  }
  return s;
}
vec3 boltIn( vec3 d, float px ) {
  float up = asin( clamp( d.y, -1.0, 1.0 ) ), a = mod( atan( d.z, d.x ) - uBolt.x + 3.14159265, 6.2831853 ) - 3.14159265;
  if ( up < -0.03 || up > 0.44 || abs( a ) > 0.36 ) return vec3( 0.0 );
  float way = jag( up, uBolt.z ), off = abs( a - way ), wide = 0.0007 + px, lit = exp( - off / wide ) + 0.0016 / ( off + 0.006 );
  for ( int i = 0; i < 2; i ++ ) {
    float k = float( i ), from = 0.31 - 0.11 * k, side = k < 0.5 ? 1.0 : -1.0, down = from - up;
    if ( down > 0.0 && down < 0.15 ) lit += 0.5 * ( 1.0 - down / 0.15 ) * exp( - abs( a - jag( from, uBolt.z ) - side * down * 0.75 - jag( up, uBolt.z + 11.0 + k ) + jag( from, uBolt.z + 11.0 + k ) ) / ( wide * 0.7 ) );
  }
  return vec3( 0.78, 0.86, 1.0 ) * lit * uBolt.y * 5.0 * smoothstep( 0.44, 0.24, up ) * smoothstep( 0.36, 0.18, abs( a ) );
}`;

export const WEATHER_PARS = /* glsl */ `
uniform vec4 uWeather;`;

export const ROOFS_PARS = /* glsl */ `
uniform highp sampler2D tRoofs;
uniform vec3 uRoofs;
// how high the highest thing over a place is (a roof, a bridge, the ground itself); nothing, further off than they are known
float roofOver( vec2 p ) {
  vec2 off = abs( p - uRoofs.xy );
  return uRoofs.z > 0.5 && max( off.x, off.y ) < ${ROOFS.reach.toFixed(1)} ? textureLod( tRoofs, p / ${ROOFS.side.toFixed(1)}, 0.0 ).r : -1e4;
}`;

/** Where water stands on open ground: in patches some paces across with ragged edges, at the same places every time. */
const POOLS = /* glsl */ `
float wetDice( vec2 c ) { return fract( sin( dot( c, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float wetSwell( vec2 p ) {
  vec2 c = floor( p ), f = fract( p );
  f *= f * ( 3.0 - 2.0 * f );
  return mix( mix( wetDice( c ), wetDice( c + vec2( 1.0, 0.0 ) ), f.x ), mix( wetDice( c + vec2( 0.0, 1.0 ) ), wetDice( c + 1.0 ), f.x ), f.y );
}
${RINGS}`;
/** the ground and the roads begin with this: water stands on them (`WET`) */
export const WET_GROUND = `#define WET_SHINE 0.35\n#define WET_POOLS\n`;
export const WET_ROAD = `#define WET_SHINE 0.75\n#define WET_POOLS\n`;
export const WET_GROUND_PARS = `#ifdef WET_POOLS\n${POOLS}\nfloat poolSky = 1.0;\n#endif\n`;
/** (looked across, a pool mirrors what stands along the horizon and not the bright sky over it: woods, houses) */
export const WET_MIRROR = `#ifdef WET_POOLS\n\treflectedLight.indirectSpecular *= poolSky;\n#endif`;

/**
 * Rain on whatever is lit: laid after the surface's own colour, roughness and normal are known. What drinks water goes darker,
 * and all of it shines more; most on what faces up, a little on a wall, none in the house the eye is in or beside (its box is
 * the one its rooms are lit by, src/world/room-light.ts: the ground's paint has no room for a picture of the roofs). On level
 * ground and roads it stands in pools, which mirror the sky and are ringed by the drops.
 */
export const WET = /* glsl */ `
// (how much of a shine a wet one takes: leaves and blades have their own, and turned to tin)
#ifndef WET_SHINE
#define WET_SHINE 1.0
#endif
#if defined( USE_FOG ) && defined( STANDARD )
	if ( uWeather.x > 0.0 ) {
		// (snow is painted for a blue sky, whose light it keeps in every hollow: under cloud it is grey)
		float pale = uWeather.x * smoothstep( 0.42, 0.7, min( diffuseColor.r, diffuseColor.g ) ) * step( diffuseColor.r, diffuseColor.b );
		diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.84, 0.82, 0.77 ) * dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) ), pale );
	}
	if ( uWeather.z > 0.004 ) {
		vec3 wetN = normal * mat3( viewMatrix );
		float open = 1.0;
		#ifdef LAMPS_IN_LIST
			if ( uWindows > -0.5 ) {
				vec3 at = vFogWorldPos - uHouseAt.xyz;
				at = vec3( at.x * uHouseTurn.x - at.z * uHouseTurn.y, at.y, at.x * uHouseTurn.y + at.z * uHouseTurn.x );
				// (how far outside every part of it, less than nothing within)
				float outOf = 1.0;
				if ( at.y > -0.3 ) for ( int k = 0; k < 4; k ++ ) {
					vec4 box = uHouseBox[ k ];
					if ( at.y < uHouseTop[ k ] - 0.05 ) outOf = min( outOf, max( max( box.x - at.x, at.x - box.z ), max( box.y - at.z, at.z - box.w ) ) );
				}
				open = smoothstep( -0.24, -0.06, outOf );
			}
		#endif
		float wet = uWeather.z * open * ( 0.3 + 0.7 * smoothstep( -0.1, 0.65, wetN.y ) );
		diffuseColor.rgb *= 1.0 - 0.5 * wet * smoothstep( 0.35, 0.95, roughnessFactor ) * ( 1.0 - metalnessFactor );
		roughnessFactor = mix( roughnessFactor, min( roughnessFactor, 0.3 + 0.28 * roughnessFactor ), wet * WET_SHINE );
		#ifdef WET_POOLS
			float level = smoothstep( 0.9915, 0.998, ( nonPerturbedNormal * mat3( viewMatrix ) ).y ) * uWeather.z * open;
			if ( level > 0.01 ) {
				vec2 g = vFogWorldPos.xz;
				float lie = 0.56 * wetSwell( g * 0.23 ) + 0.3 * wetSwell( g * 0.71 + 7.3 ) + 0.14 * wetSwell( g * 2.9 + 3.1 );
				// (and fills the low places of the surface's own grain first)
				float edge = 0.74 - 0.13 * level + 0.1 * ( 1.0 - wetN.y ), film = level * smoothstep( edge - 0.09, edge, lie ), pool = level * smoothstep( edge, edge + 0.035, lie );
				float poolFar = distance( vFogWorldPos, cameraPosition );
				vec2 ring = rainRings( g, poolFar, fogDensity ) * 0.4;
				diffuseColor.rgb *= 1.0 - 0.38 * film - 0.2 * pool;
				roughnessFactor = mix( mix( roughnessFactor, 0.32, 0.7 * film ), 0.05, pool );
				poolSky = mix( 1.0, 0.3 + 0.7 * smoothstep( 0.02, 0.3, ( cameraPosition.y - vFogWorldPos.y ) / poolFar ), max( 0.6 * film, pool ) );
				normal = normalize( mix( normal, normalize( ( viewMatrix * vec4( - ring.x, 1.0, - ring.y, 0.0 ) ).xyz ), max( 0.6 * film, pool ) ) );
			}
		#endif
	}
#endif
`;
