// F9 pins a note to what is seen, with its place and its picture, for whoever mends it (the owner, 2026-12-27, sharing
// x.com/kurotori4423's: "this is something that should be in our configuration/workflow files ... to speed debugging").
// On the dev page alone: everybody else's F9 is src/ui/note.ts, whose notes come to the server and, on the owner's own copy, here
// too. Kept in progress/pins (`node scripts/pins.mjs` lists them), and `?view=` stands exactly there again, flying, at that hour.
// ./pins.js and scripts/pin-desk.mjs are copies of HQ/toolbox/webgpu-kit's: a change goes there first.
import type { WeatherKind } from '../sim/weather';
import type { Game } from '../game/game';
import { spotOf } from '../game/spot';
import { pins, type PinView } from './pins.js';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

export function installPins(game: Game) {
  if ((globalThis as { pinned?: boolean }).pinned) return;
  const g = game as Any, DEV_PAGE = 'http://localhost:5173';
  pins({
    canvas: g.s.r.renderer.domElement,
    save: '/pin',
    // (played alone there: a world of one's own, where flying to a spot is nobody else's business)
    page: `${DEV_PAGE}/zona?server=http://127.0.0.1:9`,
    view: () => spotOf(game).view,
    also: () => spotOf(game).also,
    about: () => spotOf(game).about,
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
