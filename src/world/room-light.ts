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
  /** all its rooms (x0, z0, x1, z1, y0, y1), the ways through to another part of the same building (x, z, how wide, y), and the sides it has no wall of its own on */
  rooms?: number[][];
  joins?: number[][];
  joined?: string[];
}
/** a building as it is lit: one part, or several that open into one another, in the frame of the one with most windows */
interface Whole { x: number; y: number; z: number; rot: number; boxes: number[][]; windows: WindowLight[] }
/** the most parts one building is made of */
const PARTS = 4;

const list = new Float32Array(MOST * 12);
export const roomUniforms = {
  /** how many windows are said, or -1: no house near */
  uWindows: { value: -1 },
  uWindow: { value: list },
  uHouseAt: { value: new THREE.Vector4() },
  uHouseTurn: { value: new THREE.Vector2(1, 0) },
  uHouseBox: { value: Array.from({ length: PARTS }, () => new THREE.Vector4()) },
  uHouseTop: { value: new THREE.Vector4() },
};

export const ROOM_PARS = /* glsl */ `
uniform float uWindows;
uniform vec4 uWindow[ ${MOST * 3} ];
uniform vec4 uHouseAt;
uniform vec2 uHouseTurn;
uniform vec4 uHouseBox[ ${PARTS} ];
uniform vec4 uHouseTop;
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
		// (a hospital is three houses that open into one another: until 2026-12-28 only the one the eye was in was lit as rooms are,
		// and a passage went on past the joint in the open sky's light, along a line drawn over its floor: the owner's note 23)
		bool roomHere = false;
		for ( int k = 0; k < ${PARTS}; k ++ ) {
			vec4 box = uHouseBox[ k ];
			vec2 halfBox = 0.5 * ( box.zw - box.xy ), inBox = roomAt.xz - 0.5 * ( box.zw + box.xy );
			vec2 roomEdge = halfBox + 0.35 * step( 0.5, - roomN.xz * sign( inBox ) );
			if ( abs( inBox.x ) < roomEdge.x && abs( inBox.y ) < roomEdge.y && roomAt.y > -0.3 && roomAt.y < uHouseTop[ k ] ) {
				roomHere = true;
				roomAt.xz += clamp( inBox, 0.22 - halfBox, halfBox - 0.22 ) - inBox;
				break;
			}
		}
		if ( roomHere ) {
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
let houses: Whole[] = [];
const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** what stands in `b`'s frame, in `a`'s: a place, and a box of two corners */
function into(a: LitHouse, b: LitHouse) {
  const ca = Math.cos(a.rot), sa = Math.sin(a.rot), cb = Math.cos(b.rot), sb = Math.sin(b.rot);
  const at = (x: number, z: number): [number, number] => {
    const dx = b.x + x * cb + z * sb - a.x, dz = b.z - x * sb + z * cb - a.z;
    return [dx * ca - dz * sa, dx * sa + dz * ca];
  };
  const box = (q: number[]) => {
    const [p, r] = at(q[0], q[1]), [t, v] = at(q[2], q[3]);
    return [Math.min(p, t), Math.min(r, v), Math.max(p, t), Math.max(r, v)];
  };
  return { at, box, up: b.y - a.y };
}
/** the box of a part: on a side where it has no wall of its own it goes on through the wall that is there */
const boxOf = (h: LitHouse) => {
  const on = (side: string) => (h.joined?.includes(side) ? 0.75 : 0);
  return [-h.hw - on('left'), -h.hd - on('back'), h.hw + on('right'), h.hd + on('front')];
};
const meet = (p: number[], q: number[], by: number) => Math.min(p[2], q[2]) - Math.max(p[0], q[0]) > by && Math.min(p[3], q[3]) - Math.max(p[1], q[1]) > by;

/** The houses there are to be lit. */
export function lightHouses(all: LitHouse[]) {
  houses = [];
  const taken = new Set<LitHouse>();
  // (the part with most windows first: the others are said in its frame)
  for (const h of [...all].sort((p, q) => q.windows.length - p.windows.length)) {
    // (a tent, whose cloth lets the day through, and a house that is one model whose windows nobody listed, stay as lit as they were)
    if (taken.has(h) || !h.windows.length) continue;
    taken.add(h);
    const parts = [h];
    for (let i = 0; i < parts.length; i++) for (const o of all) {
      if (parts.length >= PARTS || taken.has(o) || !(o.joined?.length || parts[i].joined?.length) || Math.hypot(o.x - h.x, o.z - h.z) > 70) continue;
      // (square to one another, and one's open side in the other)
      if (Math.abs(Math.sin(2 * (o.rot - h.rot))) > 0.02 || !meet(boxOf(parts[i]), into(parts[i], o).box(boxOf(o)), 0.05)) continue;
      taken.add(o);
      parts.push(o);
    }
    const w: Whole = { x: h.x, y: h.y, z: h.z, rot: h.rot, boxes: [], windows: [] }, joins: number[][] = [];
    const rooms: number[][] = [];
    for (const o of parts) {
      const to = into(h, o);
      w.boxes.push([...to.box(boxOf(o)), o.y0 + to.up, o.y1 + to.up]);
      for (const j of o.joins ?? []) joins.push([...to.at(j[0], j[1]), j[2], j[3] + to.up]);
      for (const r of o.rooms ?? []) rooms.push([...to.box(r), r[4] + to.up, r[5] + to.up]);
      if (o === h) w.windows.push(...o.windows);
      else for (const q of o.windows) {
        const [x, z] = to.at(q.x, q.z), [x1, z1] = to.at(q.x + WAYS[q.way][0], q.z + WAYS[q.way][1]), b = to.box([q.x0, q.z0, q.x1, q.z1]);
        w.windows.push({ ...q, x, z, y: q.y + to.up, way: WAYS.findIndex(([p, r]) => Math.abs(p - x1 + x) + Math.abs(r - z1 + z) < 0.1) as WindowLight['way'], x0: b[0], z0: b[1], x1: b[2], z1: b[3], y0: q.y0 + to.up, y1: q.y1 + to.up });
      }
    }
    // (a passage that goes on into the next part as wide as it came is one room, not two with a wall between)
    if (parts.length > 1) for (const [jx, jz, wide, jy] of joins) {
      const both = rooms.filter((r) => Math.abs(r[4] - jy) < 0.6 && jx > r[0] - 0.8 && jx < r[2] + 0.8 && jz > r[1] - 0.8 && jz < r[3] + 0.8);
      if (both.length !== 2) continue;
      const across = both[0][2] < both[1][0] + 0.1 || both[1][2] < both[0][0] + 0.1 ? 1 : 0, span = (r: number[]) => r[across + 2] - r[across];
      if (wide < 0.6 * Math.max(span(both[0]), span(both[1]))) continue;
      const one = [Math.min(both[0][0], both[1][0]), Math.min(both[0][1], both[1][1]), Math.max(both[0][2], both[1][2]), Math.max(both[0][3], both[1][3])];
      for (const q of w.windows) if (both.some((r) => Math.abs(q.x0 - r[0]) + Math.abs(q.z0 - r[1]) + Math.abs(q.x1 - r[2]) + Math.abs(q.z1 - r[3]) < 0.1 && Math.abs(q.y0 - r[4]) < 0.6)) Object.assign(q, { x0: one[0], z0: one[1], x1: one[2], z1: one[3] });
      for (const r of both) one.forEach((v, k) => (r[k] = v));
    }
    const share = new Map<string, number>();
    for (const q of w.windows) share.set(roomOf(q), (share.get(roomOf(q)) ?? 0) + q.area);
    for (const q of w.windows) q.share = share.get(roomOf(q))! / Math.max(4, (q.x1 - q.x0) * (q.z1 - q.z0));
    houses.push(w);
  }
}

/** how far a place is from a house's walls: 0 inside them */
function away(h: Whole, x: number, y: number, z: number) {
  const dx = x - h.x, dz = z - h.z, c = Math.cos(h.rot), s = Math.sin(h.rot), u = dx * c - dz * s, v = dx * s + dz * c;
  let best = Infinity;
  for (const b of h.boxes) best = Math.min(best, Math.hypot(Math.max(b[0] - u, u - b[2], 0), Math.max(b[1] - v, v - b[3], 0), Math.max(h.y + b[4] - y, y - h.y - b[5], 0)));
  return best;
}

const near: { w: WindowLight; d: number }[] = [];
/** The list written afresh, for a picture taken from `eye` (beside the lamps': src/game/lamps.ts). */
export function sayRooms(eye: THREE.Vector3) {
  let best: Whole | null = null, how = REACH;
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
  u.uHouseTurn.value.set(c, s);
  // (a part that is not there is a box nothing is in)
  for (let k = 0; k < PARTS; k++) {
    const b = h.boxes[k];
    if (b) u.uHouseBox.value[k].set(b[0], b[1], b[2], b[3]);
    u.uHouseTop.value.setComponent(k, b ? b[5] : -1e6);
  }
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
