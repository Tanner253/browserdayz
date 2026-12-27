import type RAPIER from '@dimforge/rapier3d-compat';

/** something solid that is not made yet: where it is, how far it reaches from there, and what makes it */
interface Waiting { x: number; y: number; z: number; r: number; make: () => RAPIER.Collider }
type P = { x: number; y: number; z: number };

/** what is within this of the eye is made at once, one a frame, metres; and what is this near where somebody is stood, before they are */
const NEAR = 110, UNDERFOOT = 24;
/** what is further off is made all the same, one every so many frames, until there is none left */
const FAR_EVERY = 5;

/**
 * Solid shapes made when they are wanted and not before the first frame (2026-12-27). The map's 1,231 boulders are each
 * solid as a net of a few thousand triangles, 6 ms of sorting apiece in the physics' engine: 7.5 s of the loading screen,
 * for boulders nearly all of which stand where nobody is. Nobody can tell which are made: a ray that would pass one still
 * waiting makes it and is asked of it (Physics.raycast), and whatever is near the eye is made before anybody walks into it.
 */
export class SolidLater {
  private list: Waiting[] = [];
  private frames = 0;
  /** made since the world's last step: the engine's own queries do not see them until the next (they are asked one by one) */
  readonly fresh: RAPIER.Collider[] = [];

  get left() {
    return this.list.length;
  }

  add(at: P, r: number, make: () => RAPIER.Collider) {
    this.list.push({ x: at.x, y: at.y, z: at.z, r, make });
  }

  private take(i: number) {
    const w = this.list[i], last = this.list.pop()!;
    if (last !== w) this.list[i] = last;
    this.fresh.push(w.make());
  }

  /** whatever still waits that a line passes, made */
  met(from: P, dir: P, len: number) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const w = this.list[i], dx = w.x - from.x, dy = w.y - from.y, dz = w.z - from.z;
      const t = Math.max(0, Math.min(len, dx * dir.x + dy * dir.y + dz * dir.z)), ex = dx - dir.x * t, ey = dy - dir.y * t, ez = dz - dir.z * t;
      if (ex * ex + ey * ey + ez * ez > w.r * w.r) continue;
      this.take(i);
    }
  }

  /** all that stands about a place, made now: somebody is to stand there */
  about(x: number, z: number, within = UNDERFOOT) {
    for (let i = this.list.length - 1; i >= 0; i--) if (Math.hypot(this.list[i].x - x, this.list[i].z - z) < within + this.list[i].r) this.take(i);
  }

  /** a frame of the game: the nearest to the eye is made */
  tick(eye: P) {
    if (!this.list.length) return;
    let best = 0, near = Infinity;
    for (let i = 0; i < this.list.length; i++) {
      const w = this.list[i], d = Math.hypot(w.x - eye.x, w.y - eye.y, w.z - eye.z) - w.r;
      if (d < near) (near = d), (best = i);
    }
    if (near < NEAR || ++this.frames % FAR_EVERY === 0) this.take(best);
  }
}
