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

/**
 * What a surface gives back of the sun and the sky by its polish (2026-12-27). three works out from a small table how much
 * that is, at the head of its lights chunk, and all of it is multiplied by what is put there: in 0.186.1 the cascades'
 * own copy of the chunk (three/addons/csm) was never given those lines, so every surface in the world gave back none of
 * it, and brass, blades and gun metal were black. The same lines, put where three has them, but the table worked out and
 * not looked up (Karis's fit of it, three's own until it had the table): a shader may have sixteen pictures, the ground
 * has all of them already, and with one more there was no ground.
 * What is rough and no metal (earth, grass, asphalt, brick, cloth) gives back a quarter of it: every picture and colour of
 * the ground was chosen without, and with all of it the roads were bleached and the hills had a white rim, as nothing here
 * says how much of the sky a hollow or a blade of grass really sees.
 */
export function gleam(cascades: string, threes: string): string {
  const a = threes.indexOf('#ifdef STANDARD'), b = threes.indexOf('IncidentLight directLight;', a);
  if (cascades.includes('material.dfg') || a < 0 || b < 0 || !threes.slice(a, b).includes('material.dfg')) return cascades;
  const lines = threes.slice(a, b).replace('material.dfg = texture2D( dfgLUT, vec2( material.roughness, dotNVms ) ).rg;', `
	vec4 fitMs = material.roughness * vec4( - 1.0, - 0.0275, - 0.572, 0.022 ) + vec4( 1.0, 0.0425, 1.04, - 0.04 );
	material.dfg = vec2( - 1.04, 1.04 ) * ( min( fitMs.x * fitMs.x, exp2( - 9.28 * dotNVms ) ) * fitMs.x + fitMs.y ) + fitMs.zw;
	material.dfg *= 1.0 - 0.75 * smoothstep( 0.6, 0.9, material.roughness ) * ( 1.0 - material.metalness );`);
  return lines.includes('dfgLUT') ? cascades : cascades.replace('IncidentLight directLight;', () => lines + 'IncidentLight directLight;');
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
  // (development, `?nogleam`: the world without it, as it was)
  if (!(DEV && new URLSearchParams(location.search).has('nogleam'))) csm.lights_fragment_begin = gleam(csm.lights_fragment_begin, ShaderChunk.lights_fragment_begin);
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
