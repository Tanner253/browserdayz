// Where somebody stands and what they are looking at, as a note pinned with F9 carries it (src/ui/note.ts, src/dev/pins-zona.ts):
// enough for whoever mends it to open the very same view again.
import * as THREE from 'three';
import type { Game } from './game';

export interface Spot {
  /** the eye: where, which way (radians; 0 looks along -z) and how wide */
  view: { x: number; y: number; z: number; yaw: number; pitch: number; fov: number };
  /** what the view needs besides the place */
  also: { hour: number; weather: string };
  /** facts worth writing down */
  about: Record<string, string>;
}

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const e = new THREE.Euler();
const clock = (p: number) => `${String(Math.floor(p * 24)).padStart(2, '0')}:${String(Math.floor((p * 1440) % 60)).padStart(2, '0')}`;

/** the page that opens this view again: the dev page, played alone (src/dev/pins-zona.ts) */
export const viewUrl = (s: Pick<Spot, 'view' | 'also'>) => `http://localhost:5173/zona?server=${encodeURIComponent('http://127.0.0.1:9')}&view=${(['x', 'y', 'z', 'yaw', 'pitch', 'fov'] as const).map((k) => +s.view[k].toFixed(k === 'yaw' || k === 'pitch' ? 4 : 2)).join(',')}&with=hour:${s.also.hour};weather:${s.also.weather}`;

export function spotOf(game: Game): Spot {
  const g = game as Any, c = g.s.r.camera as THREE.PerspectiveCamera, p = c.position, G = g.gfx, at = g.adminLook?.();
  const near = g.s.world.buildings.map((b: Any, i: number) => ({ b, i, d: Math.hypot(b.x - p.x, b.z - p.z) })).sort((a: Any, b: Any) => a.d - b.d)[0];
  e.setFromQuaternion(c.quaternion, 'YXZ');
  return {
    view: { x: p.x, y: p.y, z: p.z, yaw: e.y, pitch: e.x, fov: c.fov },
    also: { hour: +g.hourNow().toFixed(4), weather: g.weather.kind },
    about: {
      looking: at ? `${at.what}, ${at.dist.toFixed(1)} m off, at ${at.x.toFixed(1)} ${at.y.toFixed(1)} ${at.z.toFixed(1)}` : 'nothing within 300 m',
      building: near && near.d < 60 ? `${near.b.type} number ${near.i}, ${near.d.toFixed(0)} m` : '',
      hand: g.weapons?.equippedItem?.id ?? g.inHand?.id ?? '',
      hour: clock(g.hourNow()),
      graphics: `scale ${G.scale}, edges ${G.msaa}, corners ${G.ao}, shadows ${G.shadows}, foliage ${G.foliage}, grass ${G.grass ? 'on' : 'off'}, ${G.draw} m`,
      page: `${g.online ? 'online' : 'alone'}, ${import.meta.env.DEV ? 'dev page' : `built ${__BUILT__.slice(0, 16)}`}`,
    },
  };
}
