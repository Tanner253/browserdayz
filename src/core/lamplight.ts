// EVERY LAMP IN ONE LIST (2026-12-27). three keeps its lights in the scene and writes a shader for so many of them: with
// the lamps' pool in the world or out of it every lit thing had two shaders, half the start's shaders and half of what
// was made behind the menu, and dusk had to wait for the second set. Here the world's own lamps (flashlights, street
// lamps, torches, the nearest fire's glow, a muzzle's flash) are said in one list of numbers that every lit shader reads
// in one short loop: none lit costs nothing, the first one lit makes no shader, and the answer to a light is written into
// each shader once and not once a lamp. The sums are three's own (its falling off, its cone), so the picture is the same.

import * as THREE from 'three';

/** the most that are worked out at once (the pool's eight, a fire's, a muzzle's, and room) */
const MOST = 12;

/** a lamp, said as three says a point light, or a spot light if it has a direction */
export class LampLight {
  readonly position = new THREE.Vector3();
  readonly color: THREE.Color;
  /** which way it shines (a length of one), for one that has a cone; `angle` and `penumbra` as three's */
  dir: THREE.Vector3 | null = null;
  angle = 0;
  penumbra = 0;
  static readonly all: LampLight[] = [];
  constructor(color: THREE.ColorRepresentation, public intensity = 0, public distance = 20, public decay = 2) {
    this.color = new THREE.Color(color);
    LampLight.all.push(this);
  }
}

/** three points of the list a lamp: where it is and its reach; its light and how fast it falls off; its way (as long as the cosine its light is whole within) and the cosine of its cone */
const list = new Float32Array(MOST * 12);
export const lampUniforms = { uLamps: { value: 0 }, uLamp: { value: list } };

/** The list written afresh, for a picture taken from `eye`: a scene's `onBeforeRender` says it, so that it is this very frame's. */
export function sayLamps(eye: THREE.Vector3) {
  let n = 0;
  for (const l of LampLight.all) {
    if (l.intensity <= 0 || n >= MOST) continue;
    // (one whose light is nowhere near what is seen is not carried: half a kilometre is the end of what is drawn lit)
    if (l.position.distanceToSquared(eye) > 250000) continue;
    const o = n++ * 12, k = l.intensity;
    list[o] = l.position.x; list[o + 1] = l.position.y; list[o + 2] = l.position.z; list[o + 3] = l.distance;
    list[o + 4] = l.color.r * k; list[o + 5] = l.color.g * k; list[o + 6] = l.color.b * k; list[o + 7] = l.decay;
    const soft = l.dir ? Math.cos(l.angle * (1 - l.penumbra)) : 1, d = l.dir;
    list[o + 8] = d ? d.x * soft : 0; list[o + 9] = d ? d.y * soft : 0; list[o + 10] = d ? d.z * soft : 0; list[o + 11] = d ? Math.cos(l.angle) : -2;
  }
  lampUniforms.uLamps.value = n;
}

export const LAMPS_PARS = /* glsl */ `
#define LAMPS_IN_LIST
uniform float uLamps;
uniform vec4 uLamp[ ${MOST * 3} ];
`;

export const LAMPS_LOOP = /* glsl */ `
#if defined( RE_Direct ) && defined( LAMPS_IN_LIST )
	for ( int k = 0; k < ${MOST}; k ++ ) {
		if ( float( k ) >= uLamps ) break;
		vec4 lampAt = uLamp[ k * 3 ], lampLight = uLamp[ k * 3 + 1 ], lampWay = uLamp[ k * 3 + 2 ];
		vec3 toLamp = ( viewMatrix * vec4( lampAt.xyz, 1.0 ) ).xyz - geometryPosition;
		float lampOff = length( toLamp );
		if ( lampOff >= lampAt.w ) continue;
		directLight.direction = toLamp / lampOff;
		float lampShare = getDistanceAttenuation( lampOff, lampAt.w, lampLight.w );
		if ( lampWay.w > -1.5 ) {
			float whole = length( lampWay.xyz );
			lampShare *= smoothstep( lampWay.w, whole, dot( directLight.direction, - ( viewMatrix * vec4( lampWay.xyz / whole, 0.0 ) ).xyz ) );
		}
		if ( lampShare <= 0.0 ) continue;
		directLight.color = lampLight.rgb * lampShare;
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
#endif
`;
