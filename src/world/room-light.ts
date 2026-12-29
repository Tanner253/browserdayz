// A ROOM IS LIT BY ITS WINDOWS (2026-12-27). Every wall, floor and ceiling indoors took the whole sky's light, as if the
// roof were off: a room was one even grey from the window to the far corner, and looked like a drawing of a room. Here the
// sky's share is what comes in: most beside a window, less the further in and the more turned away, little in a room with
// none. The house the eye is in (or nearest to) says its windows, the dozen nearest the eye, and every lit shader reads
// them in one short loop, as it does the lamps (src/core/lamplight.ts).
// Every other house about is lit by one figure, what its rooms with windows have between them. Until 2026-12-28 there was
// the one house and no other, and its rooms went from the open sky's light to their own as one came within fourteen metres
// (the owner: "its really jarring to see lights turn on as you get close to them maybe 15 meters is the trigger range").

import * as THREE from 'three';
import { TOUCH } from '../core/device';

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
interface Whole { x: number; y: number; z: number; rot: number; boxes: number[][]; windows: WindowLight[]; /** see `evenOf` */ even?: number }
/** the most parts one building is made of */
const PARTS = 4;
/** so many parts of the other houses about are known, the nearest, and none from further than this, metres */
const MANY = TOUCH ? 6 : 20, FAR = 120;

const list = new Float32Array(MOST * 12);
export const roomUniforms = {
  /** how many windows are said, or -1: no house near */
  uWindows: { value: -1 },
  uWindow: { value: list },
  uHouseAt: { value: new THREE.Vector4() },
  uHouseTurn: { value: new THREE.Vector2(1, 0) },
  uHouseBox: { value: Array.from({ length: PARTS }, () => new THREE.Vector4()) },
  uHouseTop: { value: new THREE.Vector4() },
  /** what share of the sky's light its rooms have between them, and how far that is said */
  uHouseEven: { value: new THREE.Vector2(1, 0) },
  /** the other houses' parts: how many; the middle of each and half its size; its turn, its top and its share; its foot and how far it is said */
  uFar: { value: 0 },
  uFarAt: { value: Array.from({ length: MANY }, () => new THREE.Vector4()) },
  uFarTurn: { value: Array.from({ length: MANY }, () => new THREE.Vector4()) },
  uFarFoot: { value: Array.from({ length: MANY }, () => new THREE.Vector2()) },
};

export const ROOM_PARS = /* glsl */ `
uniform float uWindows;
uniform vec4 uWindow[ ${MOST * 3} ];
uniform vec4 uHouseAt;
uniform vec2 uHouseTurn;
uniform vec4 uHouseBox[ ${PARTS} ];
uniform vec4 uHouseTop;
uniform vec2 uHouseEven;
uniform float uFar;
uniform vec4 uFarAt[ ${MANY} ];
uniform vec4 uFarTurn[ ${MANY} ];
uniform vec2 uFarFoot[ ${MANY} ];
`;

/** laid after the sky's light is read (three's lights_fragment_maps): what of it comes to this point of a room */
export const ROOM_LIGHT = /* glsl */ `
#if defined( RE_IndirectDiffuse ) && defined( LAMPS_IN_LIST )
	if ( uWindows > -0.5 ) {
		// (into the house's own frame: its foot, its turn)
		vec3 roomWorld = cameraPosition + geometryPosition * mat3( viewMatrix ), roomTurn = geometryNormal * mat3( viewMatrix );
		// (what share of the sky's light comes here, and how far the room is known: nothing out of doors)
		vec2 roomSaid = vec2( 1.0, 0.0 );
		vec3 roomAt = roomWorld - uHouseAt.xyz;
		roomAt = vec3( roomAt.x * uHouseTurn.x - roomAt.z * uHouseTurn.y, roomAt.y, roomAt.x * uHouseTurn.y + roomAt.z * uHouseTurn.x );
		vec3 roomN = roomTurn;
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
		if ( roomHere ) roomSaid = uHouseEven;
		if ( roomHere && uHouseAt.w > 0.0 ) {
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
			roomSaid.x = mix( uHouseEven.x, roomCorner * ( 0.11 + 0.26 * ( 1.0 - exp( - roomAll * 9.0 ) ) + 1.9 * ( 1.0 - exp( - roomIn * 6.0 ) ) ), uHouseAt.w );
		}
		// (the other houses about: which one this is in, if any, by its box alone. A face on the box's edge is the room's if it looks in)
		if ( ! roomHere ) for ( int k = 0; k < ${MANY}; k ++ ) {
			if ( float( k ) >= uFar ) break;
			vec4 at = uFarAt[ k ], turn = uFarTurn[ k ];
			vec2 off = roomWorld.xz - at.xy;
			off = vec2( off.x * turn.x - off.y * turn.y, off.x * turn.y + off.y * turn.x );
			if ( abs( off.x ) > at.z + 0.35 || abs( off.y ) > at.w + 0.35 || roomWorld.y > turn.z || roomWorld.y < uFarFoot[ k ].x ) continue;
			vec2 n = vec2( roomTurn.x * turn.x - roomTurn.z * turn.y, roomTurn.x * turn.y + roomTurn.z * turn.x );
			vec2 edge = at.zw + 0.35 * step( 0.5, - n * sign( off ) );
			if ( abs( off.x ) < edge.x && abs( off.y ) < edge.y ) { roomSaid = vec2( turn.w, uFarFoot[ k ].y ); break; }
		}
		if ( roomSaid.y > 0.0 ) {
			float roomSky = roomSaid.x;
			// (what comes up off the sunlit ground outside is warm, and lies on the ceiling. What comes down from the sky is blue, but
			// most of a room's light has been round its walls first and has their colour: every floor and table was lavender, 2026-12-28)
			vec3 roomHue = mix( vec3( 1.0 ), mix( vec3( 1.16, 1.0, 0.8 ), vec3( 1.06, 1.0, 0.89 ), roomTurn.y * 0.5 + 0.5 ), roomSaid.y );
			iblIrradiance *= roomSky * roomHue;
			irradiance *= roomSky * roomHue;
			#if defined( RE_IndirectSpecular )
				// (what shines back off a table is the ceiling and the walls, not the blue over the roof)
				vec3 roomShine = min( roomSky, 1.0 ) * roomHue * mix( vec3( 1.0 ), vec3( 1.1, 1.0, 0.82 ), roomSaid.y );
				radiance *= roomShine;
				clearcoatRadiance *= roomShine;
			#endif
		}
	}
#endif
`;

/** the house one is at is lit window by window: wholly this near its walls, not at all this far, metres */
const NEAR = 8, REACH = 26;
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

/**
 * What share of the sky's light the rooms of a house have, one figure for all of them that have a window: the shader's own
 * sum for a room, taken at five places of each, facing up, down and each way, and each room counted by its glass.
 */
function evenOf(h: Whole): number {
  const rooms = new Map<string, WindowLight[]>();
  for (const w of h.windows) (rooms.get(roomOf(w)) ?? rooms.set(roomOf(w), []).get(roomOf(w))!).push(w);
  let sum = 0, glass = 0;
  for (const all of rooms.values()) {
    const r = all[0], area = all.reduce((t, w) => t + w.area, 0);
    let light = 0, n = 0;
    for (const [fx, fz] of [[0.5, 0.5], [0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]]) {
      const x = r.x0 + (r.x1 - r.x0) * fx, y = r.y0 + 1.2, z = r.z0 + (r.z1 - r.z0) * fz;
      for (const [nx, ny, nz] of [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) {
        let come = 0;
        for (const w of all) {
          const dx = w.x - x, dy = w.y - y, dz = w.z - z, r2 = Math.max(dx * dx + dy * dy + dz * dz, 0.04), k = 1 / Math.sqrt(r2);
          come += (w.area * Math.max(-(WAYS[w.way][0] * dx + WAYS[w.way][1] * dz) * k, 0) * Math.max((nx * dx + ny * dy + nz * dz) * k * 0.8 + 0.2, 0)) / (1.1 * r2 + w.area);
        }
        light += 0.11 + 0.26 * (1 - Math.exp(-(r.share ?? 0) * 9)) + 1.9 * (1 - Math.exp(-come * 6));
        n++;
      }
    }
    sum += (light / n) * area;
    glass += area;
  }
  // (nine tenths: the corners, which the shader darkens and this does not)
  return Math.min(1, (0.9 * sum) / Math.max(glass, 0.01));
}

const near: { w: WindowLight; d: number }[] = [];
const about: { h: Whole; b: number[]; d: number }[] = [];
/** The list written afresh, for a picture taken from `eye` (beside the lamps': src/game/lamps.ts). */
export function sayRooms(eye: THREE.Vector3) {
  let best: Whole | null = null, how = FAR, next = FAR;
  about.length = 0;
  for (const h of houses) {
    const dx = eye.x - h.x, dz = eye.z - h.z;
    if (Math.abs(dx) > FAR + 70 || Math.abs(dz) > FAR + 70) continue;
    const c = Math.cos(h.rot), s = Math.sin(h.rot), x = dx * c - dz * s, z = dx * s + dz * c, y = eye.y - h.y;
    let d = Infinity;
    for (const b of h.boxes) {
      const to = Math.hypot(Math.max(b[0] - x, x - b[2], 0), Math.max(b[1] - z, z - b[3], 0), Math.max(b[4] - y, y - b[5], 0));
      if (to < FAR) about.push({ h, b, d: to });
      d = Math.min(d, to);
    }
    if (d < how) (next = how), (how = d), (best = h);
    else if (d < next) next = d;
  }
  const u = roomUniforms;
  if (!best) return void (u.uWindows.value = -1);
  const h = best, c = Math.cos(h.rot), s = Math.sin(h.rot);
  // the others, nearest first; the last of them fade into the open sky's light before they are left out
  let n = 0, edge = FAR;
  about.sort((p, q) => p.d - q.d);
  for (const p of about) {
    if (p.h === h) continue;
    if (n === MANY) {
      edge = p.d;
      break;
    }
    n++;
  }
  const said = (d: number) => THREE.MathUtils.clamp((edge - d) / Math.max(8, edge * 0.3), 0, 1);
  let k = 0;
  for (const { h: o, b, d } of about) {
    if (o === h || k === n) continue;
    const oc = Math.cos(o.rot), os = Math.sin(o.rot), mx = (b[0] + b[2]) / 2, mz = (b[1] + b[3]) / 2, on = said(d);
    u.uFarAt.value[k].set(o.x + mx * oc + mz * os, o.z - mx * os + mz * oc, (b[2] - b[0]) / 2 - 0.02, (b[3] - b[1]) / 2 - 0.02);
    u.uFarTurn.value[k].set(oc, os, o.y + b[5], 1 + ((o.even ??= evenOf(o)) - 1) * on);
    u.uFarFoot.value[k].set(o.y - 0.3, on);
    k++;
  }
  u.uFar.value = n;
  const on = THREE.MathUtils.clamp((FAR - how) / 30, 0, 1);
  u.uHouseEven.value.set(1 + ((h.even ??= evenOf(h)) - 1) * on, on);
  // (window by window as one walks up to it; and not at all where another house is as near, which is where it is that one's turn)
  u.uHouseAt.value.set(h.x, h.y, h.z, (1 - THREE.MathUtils.smoothstep(how, NEAR, REACH)) * THREE.MathUtils.clamp((next - how) / 1.5, 0, 1));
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
  const last = near.length > MOST ? near[MOST].d : Infinity, many = Math.min(MOST, near.length);
  const fade = (d: number) => (last === Infinity ? 1 : THREE.MathUtils.clamp((last - d) / 3, 0.01, 1));
  // (a ward of forty windows is as light as forty make it, whichever dozen are said)
  const same = (w: WindowLight) => near.reduce((sum, q, i) => (i < many && q.w.x0 === w.x0 && q.w.z0 === w.z0 && q.w.y0 === w.y0 ? sum + fade(q.d) : sum), 0);
  for (let k = 0; k < many; k++) {
    const { w, d } = near[k], o = k * 12, on = fade(d);
    list[o] = w.x; list[o + 1] = w.y; list[o + 2] = w.z; list[o + 3] = w.area * on;
    list[o + 4] = w.way; list[o + 5] = ((w.share ?? 0) * on) / same(w); list[o + 6] = w.y0; list[o + 7] = w.y1;
    list[o + 8] = w.x0; list[o + 9] = w.z0; list[o + 10] = w.x1; list[o + 11] = w.z1;
  }
  u.uWindows.value = many;
}
