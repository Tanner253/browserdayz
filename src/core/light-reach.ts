// A lamp's light worked out only where it reaches (2026-10-20, the owner: "we need to figure out why"; a forest at noon
// cost the card 22 ms a frame at 2560x1440). three works out every point and spot light in the world's light list for
// every pixel of every lit thing, whatever its strength and however far it is: the gun's flash and the nearest fire's
// lamp are kept in the list at nothing, so that lighting one never makes new shaders, and by night the lamps' pool is
// in it too. A light is now worked out only if it has any colour, the pixel is within its reach, and for a spot,
// within its cone: past any of those three's own sums give it nothing at all, so the picture is the same to the bit.
// (`LIGHTS_ALL` defined on a material works every one out again, as before; `?lightsall` on a development page, all.)

import { ShaderChunk } from 'three';
// (its typings name it a type only; the module has the object itself)
import * as csmModule from 'three/addons/csm/CSMShader.js';
import { LAMPS_LOOP, LAMPS_PARS } from './lamplight';
import { ROOM_LIGHT, ROOM_PARS } from '../world/room-light';

const POINT = 'dot( pointLight.color, vec3( 1.0 ) ) > 0.0 && ( pointLight.distance <= 0.0 || distance( pointLight.position, geometryPosition ) < pointLight.distance )';
const SPOT =
  'dot( spotLight.color, vec3( 1.0 ) ) > 0.0 && ( spotLight.distance <= 0.0 || distance( spotLight.position, geometryPosition ) < spotLight.distance ) && dot( normalize( spotLight.position - geometryPosition ), spotLight.direction ) > spotLight.coneCos';

/** the body of each point and spot light's turn, from taking the light to adding what it gives, only where it reaches */
function onlyWhereItReaches(chunk: string): string {
  const wrap = (s: string, take: string, when: string) =>
    s.replace(new RegExp(`(${take.replace(/[[\]]/g, '\\$&')})([\\s\\S]*?RE_Direct\\([^;]*;)`), `$1\n#ifndef LIGHTS_ALL\nif ( ${when} ) {\n#endif$2\n#ifndef LIGHTS_ALL\n}\n#endif`);
  return wrap(wrap(chunk, 'pointLight = pointLights[ i ];', POINT), 'spotLight = spotLights[ i ];', SPOT);
}

/**
 * The sun worked out once (2026-12-27). Its shadows are three maps, and three keeps a sun for each: the whole of a
 * surface's answer to the light was written three times over in every shader, and worked out twice where two maps meet.
 * It is one sun of one colour, and the answer goes straight by how much of it falls: so how much falls is put together
 * from the maps first, each by its share, and the answer worked out once. The same sum, so the same picture.
 */
const SUN_FROM = '			directionalLight = directionalLights[ i ];\n			getDirectionalLightInfo( directionalLight, directLight );\n\n			#if ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )\n				// NOTE';
function sunOnce(chunk: string): string {
  const a = chunk.indexOf('#if defined( USE_SHADOWMAP ) && defined( CSM_FADE )'), b = chunk.indexOf('#elif defined (USE_SHADOWMAP)', a);
  if (a < 0 || b < 0 || !chunk.slice(a, b).includes(SUN_FROM)) return chunk;
  return chunk.slice(0, a) + /* glsl */ `#if defined( USE_SHADOWMAP ) && defined( CSM_FADE )
		float sunFalls = 0.0;
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
			{
				vec2 cascade = CSM_cascades[ i ];
				float middle = ( cascade.x + cascade.y ) / 2.0;
				float edge = linearDepth < middle ? cascade.x : cascade.y;
				float margin = 0.25 * edge * edge;
				float from = cascade.x - margin / 2.0, to = cascade.y + margin / 2.0;
				if ( linearDepth >= from && ( linearDepth < to || UNROLLED_LOOP_INDEX == CSM_CASCADES - 1 ) ) {
					float share = clamp( min( linearDepth - from, to - linearDepth ) / max( margin, 1e-9 ), 0.0, 1.0 );
					directionalLightShadow = directionalLightShadows[ i ];
					float lit = receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
					// (past the middle of the last map its shadows fade out and the sun does not)
					sunFalls += UNROLLED_LOOP_INDEX == CSM_CASCADES - 1 && linearDepth >= middle ? mix( 1.0, lit, share ) : lit * share;
				}
			}
		}
		#pragma unroll_loop_end
		directionalLight = directionalLights[ 0 ];
		getDirectionalLightInfo( directionalLight, directLight );
		directLight.color *= sunFalls;
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	` + chunk.slice(b);
}

// (its test runs outside a page, where there is no `import.meta.env`)
const DEV = typeof location !== 'undefined' && import.meta.env.DEV;
let done = false;
/** once, before any shader is made (the shadows' cascades put their own copy of the chunk in as they are made: both are changed) */
export function lightsOnlyWhereTheyReach() {
  if (done) return;
  done = true;
  // (development: `?lightsall`, every light worked out everywhere, as it was)
  if (DEV && new URLSearchParams(location.search).has('lightsall')) return;
  // (three turns the five looks into a shadow's map by a noise of each dot, and a soft edge of shade on a birch was a woven
  // grid once the picture was brought up sharp. Each look is four of the map's points already: left unturned they cover it)
  ShaderChunk.shadowmap_pars_fragment = ShaderChunk.shadowmap_pars_fragment.replace('float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;', 'const float phi = 0.6;');
  const csm = (csmModule as unknown as { CSMShader: { lights_fragment_begin: string; lights_pars_begin: string } }).CSMShader;
  const one = sunOnce(csm.lights_fragment_begin);
  if (one === csm.lights_fragment_begin) { if (DEV) console.warn('light-reach: the sun\'s lines read otherwise; left as they are'); }
  else csm.lights_fragment_begin = one;
  for (const [o, k] of [[ShaderChunk, 'lights_fragment_begin'], [csm, 'lights_fragment_begin']] as [Record<string, string>, string][]) {
    const was = o[k], now = onlyWhereItReaches(was);
    // (a three whose chunk reads otherwise is left as it is: nothing is changed by halves)
    if (now.split('#ifndef LIGHTS_ALL').length === 5) o[k] = now;
    else if (DEV) console.warn('light-reach: the lights chunk reads otherwise; left as it is');
    // (and the world's lamps, read from their list: src/core/lamplight.ts. Before the ambient light's part, after every light of three's own)
    o[k] = o[k].replace('#if defined( RE_IndirectDiffuse )', () => `${LAMPS_LOOP}#if defined( RE_IndirectDiffuse )`);
    if (DEV && !o[k].includes('LAMPS_IN_LIST')) console.warn('light-reach: no place for the lamps in the lights chunk');
  }
  // (the lamps' list is declared in both as well: the cascades lay their own copy of this chunk over three's when they are
  // made, and with it declared in three's alone every lamp in the world was dark, and nothing said so)
  ShaderChunk.lights_pars_begin = LAMPS_PARS + ROOM_PARS + ShaderChunk.lights_pars_begin;
  csm.lights_pars_begin = LAMPS_PARS + ROOM_PARS + csm.lights_pars_begin;
  // (and what of the sky's light comes in at a room's windows)
  ShaderChunk.lights_fragment_maps += ROOM_LIGHT;
}
