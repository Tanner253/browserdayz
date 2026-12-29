// F9 pins a note to what is seen, with its place and its picture, for whoever mends it (the owner, 2026-12-27, sharing
// x.com/kurotori4423's: "this is something that should be in our configuration/workflow files ... to speed debugging").
// On the dev page, in the test copy on 8080 (scripts/local-build.mjs), and on the live site for an admin once the server has said they
// are one ("the f9 isnt working deployed?", 2026-12-28): nobody else's page fetches this. Kept in progress/pins
// (`node scripts/pins.mjs` lists them), and `?view=` on the dev page stands exactly there again, flying, at that hour.
// ./pins.js and scripts/pin-desk.mjs are copies of HQ/toolbox/webgpu-kit's: a change goes there first.
import type { WeatherKind } from '../sim/weather';
import * as THREE from 'three';
import type { Game } from '../game/game';
import { pins, type PinView } from './pins.js';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

export function installPins(game: Game) {
  if ((globalThis as { pinned?: boolean }).pinned) return;
  const g = game as Any, DEV_PAGE = 'http://localhost:5173';
  const e = new THREE.Euler();
  const clock = (p: number) => `${String(Math.floor(p * 24)).padStart(2, '0')}:${String(Math.floor((p * 1440) % 60)).padStart(2, '0')}`;
  pins({
    canvas: g.s.r.renderer.domElement,
    // (kept by the page it is pinned on, on this computer; from the live site by the owner's local copy, when that is up)
    save: /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? '/pin' : 'http://localhost:8080/pin',
    // (played alone there: a world of one's own, where flying to a spot is nobody else's business)
    page: `${DEV_PAGE}/zona?server=http://127.0.0.1:9`,
    view: () => {
      const c = g.s.r.camera as THREE.PerspectiveCamera;
      e.setFromQuaternion(c.quaternion, 'YXZ');
      return { x: c.position.x, y: c.position.y, z: c.position.z, yaw: e.y, pitch: e.x, fov: c.fov };
    },
    also: () => ({ hour: +g.hourNow().toFixed(4), weather: g.weather.kind }),
    about: () => {
      const c = g.s.r.camera.position, near = g.s.world.buildings.map((b: Any, i: number) => ({ b, i, d: Math.hypot(b.x - c.x, b.z - c.z) })).sort((a: Any, b: Any) => a.d - b.d)[0];
      const at = g.adminLook?.(), G = g.gfx;
      return {
        looking: at ? `${at.what}, ${at.dist.toFixed(1)} m off, at ${at.x.toFixed(1)} ${at.y.toFixed(1)} ${at.z.toFixed(1)}` : 'nothing within 300 m',
        building: near && near.d < 60 ? `${near.b.type} number ${near.i}, ${near.d.toFixed(0)} m` : '',
        hand: g.weapons?.equippedItem?.id ?? g.inHand?.id ?? '',
        hour: clock(g.hourNow()),
        graphics: `scale ${G.scale}, edges ${G.msaa}, corners ${G.ao}, shadows ${G.shadows}, foliage ${G.foliage}, grass ${G.grass ? 'on' : 'off'}, ${G.draw} m`,
        page: `${g.online ? 'online' : 'alone'}, ${import.meta.env.DEV ? 'dev page' : `built ${__BUILT__.slice(0, 16)}`}`,
      };
    },
    // (a key held as the note is opened would walk on for as long as it is typed)
    opened: () => g.input.releaseAll(),
    go: (v: PinView, also) => {
      const wait = setInterval(() => {
        if (!g.started || g.joining || g.player.dead) return;
        clearInterval(wait);
        const p = g.player;
        if (also.hour) g.hourHeld = +also.hour;
        if (also.weather) g.weather.hold(also.weather as WeatherKind);
        p.spawn(v.x, v.y - p.eye, v.z, v.yaw);
        p.setFly(true);
        // (the eye is not quite where the feet say: put right by what is left over once it has come, which is a few frames
        // on. Put right while it was still on its way, it ran off with the whole distance: 2026-12-27)
        const right = () => {
          const c = g.s.r.camera.position, dx = v.x - c.x, dy = v.y - c.y, dz = v.z - c.z;
          if (Math.hypot(dx, dy, dz) < 4) p.pos.set(p.pos.x + dx, p.pos.y + dy, p.pos.z + dz);
          p.yaw = v.yaw;
          p.pitch = v.pitch;
        };
        p.yaw = v.yaw;
        p.pitch = v.pitch;
        for (const ms of [800, 2000, 4000]) setTimeout(right, ms);
      }, 200);
    },
  });
}
