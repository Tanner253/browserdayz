// A ROOM IS LIT BY ITS WINDOWS (2026-12-27). Every wall, floor and ceiling indoors took the whole sky's light, as if the
// roof were off: a room was one even grey from the window to the far corner, and looked like a drawing of a room. Here the
// sky's share is what comes in: most beside a window, less the further in and the more turned away, little in a room with
// none. The house the eye is in (or nearest to) says its windows, the dozen nearest the eye, and every lit shader reads
// them in one short loop, as it does the lamps (src/core/lamplight.ts): out of doors that loop is one comparison.

import * as THREE from 'three';

/** the most that are worked out at once: a floor of the hospital has more, and those are the far ones */
const MOST = 12;

/** a hole the day comes in at, in its house's own frame */
export interface WindowLight {
  x: number; y: number; z: number;
  /** which way is into the room: 0 +x, 1 -x, 2 +z, 3 -z */
  way: 0 | 1 | 2 | 3;
  /** square metres of open sky it is worth */
  area: number;
  /** all the windows of its room together, square metres to one of floor (worked out: `lightHouses`) */
  share?: number;
  /** the room it is a window of */
  x0: number; z0: number; x1: number; z1: number; y0: number; y1: number;
}
export interface LitHouse {
  x: number; y: number; z: number; rot: number;
  hw: number; hd: number; y0: number; y1: number;
  windows: WindowLight[];
}

const list = new Float32Array(MOST * 12);
export const roomUniforms = {
  /** how many windows are said, or -1: no house near */
  uWindows: { value: -1 },
  uWindow: { value: list },
  uHouseAt: { value: new THREE.Vector4() },
  uHouseTurn: { value: new THREE.Vector4(1, 0, 0, 0) },
  uHouseTop: { value: 0 },
};

export const ROOM_PARS = /* glsl */ `
uniform float uWindows;
uniform vec4 uWindow[ ${MOST * 3} ];
uniform vec4 uHouseAt;
uniform vec4 uHouseTurn;
uniform float uHouseTop;
`;

/** laid after the sky's light is read (three's lights_fragment_maps): what of it comes to this point of a room */
export const ROOM_LIGHT = /* glsl */ `
#if defined( RE_IndirectDiffuse ) && defined( LAMPS_IN_LIST )
	if ( uWindows > -0.5 ) {
		// (into the house's own frame: its foot, its turn)
		vec3 roomAt = cameraPosition + geometryPosition * mat3( viewMatrix ) - uHouseAt.xyz;
		roomAt = vec3( roomAt.x * uHouseTurn.x - roomAt.z * uHouseTurn.y, roomAt.y, roomAt.x * uHouseTurn.y + roomAt.z * uHouseTurn.x );
		vec3 roomN = geometryNormal * mat3( viewMatrix );
		roomN = vec3( roomN.x * uHouseTurn.x - roomN.z * uHouseTurn.y, roomN.y, roomN.x * uHouseTurn.y + roomN.z * uHouseTurn.x );
		// (a front door hangs in the outer face of its wall, on the box's very edge: the side of it that looks in is the room's. It
		// had the whole sky on it until 2026-12-28, and shone white in every dim room)
		vec2 roomEdge = uHouseTurn.zw + 0.35 * step( 0.5, - roomN.xz * sign( roomAt.xz ) );
		if ( abs( roomAt.x ) < roomEdge.x && abs( roomAt.z ) < roomEdge.y && roomAt.y > -0.3 && roomAt.y < uHouseTop ) {
			roomAt.xz = clamp( roomAt.xz, 0.22 - uHouseTurn.zw, uHouseTurn.zw - 0.22 );
			float roomIn = 0.0, roomAll = 0.0, roomCorner = -1.0;
			vec4 roomLast = vec4( 0.0 );
			for ( int k = 0; k < ${MOST}; k ++ ) {
				if ( float( k ) >= uWindows ) break;
				vec4 a = uWindow[ k * 3 ], b = uWindow[ k * 3 + 1 ], c = uWindow[ k * 3 + 2 ];
				if ( roomAt.y < b.z - 0.3 || roomAt.y > b.w + 0.3 ) continue;
				// (through a doorway a little of the next room's day comes on)
				vec2 over = max( c.xy - roomAt.xz, roomAt.xz - c.zw );
				float share = mix( 1.0, 0.16, clamp( ( max( over.x, over.y ) - 0.06 ) * 3.0, 0.0, 1.0 ) );
				// (where two of its walls meet, or a wall and the floor, each hides half the room from the other: the last foot of a
				// ceiling is a third darker than its middle. The room's box is known, so it is reckoned, not looked for in the picture)
				// (a passage that turns has a box that reaches into the room beside it: where a place is in two, the one it is deeper in
				// says. And asked at the middle of a wall's thickness: asked at its face, the sums' last figure striped the paper)
				if ( max( over.x, over.y ) < 0.1 && c != roomLast ) {
					roomLast = c;
					vec3 wall = max( min( roomAt - vec3( c.x, b.z, c.y ), vec3( c.z, b.w, c.w ) - roomAt ), 0.0 );
					vec3 hid = 1.0 - ( 0.4 * exp( - wall * 3.4 ) + 0.25 * exp( - wall * 1.0 ) ) * ( 1.0 - abs( roomN ) );
					roomCorner = max( roomCorner, hid.x * hid.y * hid.z );
				}
				vec3 to = a.xyz - roomAt;
				float r2 = max( dot( to, to ), 0.04 );
				to *= inversesqrt( r2 );
				float out1 = b.x < 1.5 ? ( 2.0 * b.x - 1.0 ) * to.x : ( 2.0 * b.x - 5.0 ) * to.z;
				roomIn += share * a.w * max( out1, 0.0 ) * max( dot( roomN, to ) * 0.8 + 0.2, 0.0 ) / ( 1.1 * r2 + a.w );
				roomAll += share * b.y;
			}
			if ( roomCorner < 0.0 ) roomCorner = 1.0;
			// (what the walls throw on from one to another is even; what comes straight from the glass is not)
			// (a third of a room's light was the same everywhere in it until 2026-12-28, and it looked it: flat, whatever the hour)
			float roomSky = mix( 1.0, roomCorner * ( 0.11 + 0.26 * ( 1.0 - exp( - roomAll * 9.0 ) ) + 1.9 * ( 1.0 - exp( - roomIn * 6.0 ) ) ), uHouseAt.w );
			// (what comes up off the sunlit ground outside is warm, and lies on the ceiling. What comes down from the sky is blue, but
			// most of a room's light has been round its walls first and has their colour: every floor and table was lavender, 2026-12-28)
			vec3 roomHue = mix( vec3( 1.0 ), mix( vec3( 1.16, 1.0, 0.8 ), vec3( 1.06, 1.0, 0.89 ), roomN.y * 0.5 + 0.5 ), uHouseAt.w );
			iblIrradiance *= roomSky * roomHue;
			irradiance *= roomSky * roomHue;
			#if defined( RE_IndirectSpecular )
				// (what shines back off a table is the ceiling and the walls, not the blue over the roof)
				vec3 roomShine = min( roomSky, 1.0 ) * roomHue * mix( vec3( 1.0 ), vec3( 1.1, 1.0, 0.82 ), uHouseAt.w );
				radiance *= roomShine;
				clearcoatRadiance *= roomShine;
			#endif
		}
	}
#endif
`;

const REACH = 14;
const roomOf = (w: WindowLight) => `${w.x0},${w.z0},${w.y0}`;
let houses: LitHouse[] = [];
/** The houses there are to be lit. */
export function lightHouses(all: LitHouse[]) {
  // (a tent, whose cloth lets the day through, and a house that is one model whose windows nobody listed, stay as lit as they were)
  houses = all.filter((h) => h.windows.length);
  for (const h of houses) {
    const rooms = new Map<string, number>();
    for (const w of h.windows) rooms.set(roomOf(w), (rooms.get(roomOf(w)) ?? 0) + w.area);
    for (const w of h.windows) w.share = rooms.get(roomOf(w))! / Math.max(4, (w.x1 - w.x0) * (w.z1 - w.z0));
  }
}

/** how far a place is from a house's walls: 0 inside them */
function away(h: LitHouse, x: number, y: number, z: number) {
  const dx = x - h.x, dz = z - h.z, c = Math.cos(h.rot), s = Math.sin(h.rot);
  const u = Math.abs(dx * c - dz * s) - h.hw, v = Math.abs(dx * s + dz * c) - h.hd, w = Math.max(h.y + h.y0 - y, y - h.y - h.y1);
  return Math.hypot(Math.max(u, 0), Math.max(v, 0), Math.max(w, 0));
}

const near: { w: WindowLight; d: number }[] = [];
/** The list written afresh, for a picture taken from `eye` (beside the lamps': src/game/lamps.ts). */
export function sayRooms(eye: THREE.Vector3) {
  let best: LitHouse | null = null, how = REACH;
  for (const h of houses) {
    if (Math.abs(h.x - eye.x) > 60 || Math.abs(h.z - eye.z) > 60) continue;
    const d = away(h, eye.x, eye.y, eye.z);
    if (d < how) (how = d), (best = h);
  }
  const u = roomUniforms;
  if (!best) return void (u.uWindows.value = -1);
  const h = best, c = Math.cos(h.rot), s = Math.sin(h.rot);
  // (from outside it comes on as one walks up to it, so that no window is seen to darken)
  u.uHouseAt.value.set(h.x, h.y, h.z, 1 - THREE.MathUtils.smoothstep(how, REACH * 0.55, REACH));
  u.uHouseTurn.value.set(c, s, h.hw, h.hd);
  u.uHouseTop.value = h.y1;
  const dx = eye.x - h.x, dz = eye.z - h.z, ex = dx * c - dz * s, ey = eye.y - h.y, ez = dx * s + dz * c;
  near.length = 0;
  for (const w of h.windows) near.push({ w, d: Math.hypot(w.x - ex, (w.y - ey) * 3, w.z - ez) });
  near.sort((a, b) => a.d - b.d);
  // (the last of the dozen fade before they are left out, or the light would jump as one walks)
  const edge = near.length > MOST ? near[MOST].d : Infinity, n = Math.min(MOST, near.length);
  const fade = (d: number) => (edge === Infinity ? 1 : THREE.MathUtils.clamp((edge - d) / 3, 0.01, 1));
  // (a ward of forty windows is as light as forty make it, whichever dozen are said)
  const same = (w: WindowLight) => near.reduce((sum, q, i) => (i < n && q.w.x0 === w.x0 && q.w.z0 === w.z0 && q.w.y0 === w.y0 ? sum + fade(q.d) : sum), 0);
  for (let k = 0; k < n; k++) {
    const { w, d } = near[k], o = k * 12, on = fade(d);
    list[o] = w.x; list[o + 1] = w.y; list[o + 2] = w.z; list[o + 3] = w.area * on;
    list[o + 4] = w.way; list[o + 5] = ((w.share ?? 0) * on) / same(w); list[o + 6] = w.y0; list[o + 7] = w.y1;
    list[o + 8] = w.x0; list[o + 9] = w.z0; list[o + 10] = w.x1; list[o + 11] = w.z1;
  }
  u.uWindows.value = n;
}
