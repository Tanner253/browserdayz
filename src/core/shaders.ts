import type * as THREE from 'three';

/** a shader as three keeps it; `used`: it has been drawn with, and is not asked about again (read by three itself: scripts/one-shader.ts) */
export interface Program { id: number; isReady(): boolean; usedTimes: number; getUniforms(): unknown; getAttributes(): unknown; used?: boolean }

/**
 * What a frame of the game gives to shaders drawn with for the first time, milliseconds. three asks the card for the name
 * and the place of every setting in one then, two to six milliseconds of trips there and back.
 */
const FIRST_MS = 4;
/** and what it gives to asking after those still being made: each asking is a trip to the card and back */
const ASK_MS = 2;

/**
 * Nothing of the world is drawn with a shader the card has not finished making (2026-12-27). three asks for a shader the
 * moment a thing is first drawn and then stands still until it is made, a tenth of a second and more for each: which is
 * why the loading screen used to make every shader of the whole map before the first frame, half of its wait. Here a
 * thing whose shader is still being made is left out of the frame, and is in the next one after it is made: the card's
 * own workers make a dozen at once, and the frames go on. (What comes near is still got ready ahead, Renderer.ready, so
 * that nothing is seen to come late.)
 *
 * Only what is drawn in the scenes given: the passes over the picture and the pictures made once (the sky's light, the
 * far trees) are nothing without their shader and are waited for as three does. The sun's shadows of those scenes the
 * same way as the scenes (they were waited for: 20 to 226 ms of a still page for each new sort of thing's, and all of
 * them in the first frame of a start), and as a shadow map is kept, one with a thing left out is drawn again next frame.
 */
export class Shaders {
  /** the shaders that were wanted in the frame before and were not to be had */
  waiting = 0;
  /** frames of the game so far */
  frames = 0;
  /** the loading screen is up: no frame to keep */
  unhurried = true;
  private refused = new Set<Program>();
  private spent = 0;
  private asking = 0;

  /** the shadows of the game's own scenes are being drawn, and whether anything was left out of them */
  private shades = false;
  private owed = false;

  /** @param hands what is held before the eye: the last of the scenes drawn, and never made to wait for the others' share of a frame */
  constructor(gl: THREE.WebGLRenderer, private scenes: THREE.Object3D[], private hands: THREE.Object3D) {
    (gl as unknown as { mayDraw: Shaders['mayDraw'] }).mayDraw = this.mayDraw;
    const maps = gl.shadowMap as unknown as { render(lights: THREE.DirectionalLight[], scene: THREE.Object3D, camera: THREE.Camera): void }, draw = maps.render;
    maps.render = (lights, scene, camera) => {
      if (!scenes.includes(scene)) return draw.call(maps, lights, scene, camera);
      const now = lights.filter((l) => l.shadow && (l.shadow.autoUpdate || l.shadow.needsUpdate));
      this.shades = true;
      this.owed = false;
      draw.call(maps, lights, scene, camera);
      this.shades = false;
      if (this.owed) for (const l of now) l.shadow.needsUpdate = true;
    };
  }

  /** a new frame of the game */
  frame() {
    this.frames++;
    this.waiting = this.refused.size;
    this.refused.clear();
    this.spent = this.asking = 0;
  }

  /** those the frame just drawn wanted and did not get, that are still being made (the end of what each is known by) */
  get lacking(): string[] {
    return [...this.refused].filter((p) => !p.isReady()).map((p) => String((p as Program & { cacheKey?: string }).cacheKey).slice(-48));
  }

  private made(p: Program) {
    const t = performance.now(), is = p.isReady();
    this.asking += performance.now() - t;
    return is;
  }

  private mayDraw = (p: Program, scene: THREE.Object3D): boolean => {
    if (!this.shades && !this.scenes.includes(scene)) return (p.used = true);
    // (the hands and the gun are drawn after the world: on a busy card one answer took more than the frame's share, the world had
    // it in every frame, and there were neither hands nor gun for minutes: "first person is broke i cant see my hands or
    // anything", 2026-12-28)
    if (scene === this.hands) {
      if (!this.made(p)) { this.refused.add(p); this.owed = true; return false; }
      return (p.used = true);
    }
    if (this.refused.has(p) || this.asking > ASK_MS || (this.spent > FIRST_MS && !this.unhurried) || !this.made(p)) {
      this.refused.add(p);
      this.owed = true;
      return false;
    }
    const t = performance.now();
    p.getUniforms();
    p.getAttributes();
    this.spent += performance.now() - t;
    return (p.used = true);
  };
}

/** shown, with all it hangs from, in this scene */
const shownIn = (o: THREE.Object3D, scene: THREE.Scene) => {
  for (let p: THREE.Object3D | null = o; p?.visible; p = p.parent) if (p === scene) return true;
  return false;
};

/**
 * Every time it is asked for a shader the library goes through all that is shown in the world for the world's lamps: a
 * millisecond or two at each asking, half a second between the menu and the way in (2026-12-28). While `ask` runs the
 * world answers it with its lamps alone, in the order they stand in it.
 */
export class Lamps {
  private all: THREE.Light[] = [];
  private at = -Infinity;
  constructor(private scene: THREE.Scene) {}

  private get lit() {
    // (looked for again now and then: a lamp come into the world since)
    if (performance.now() - this.at > 500) {
      this.at = performance.now();
      this.all = [];
      this.scene.traverse((o) => void ((o as THREE.Light).isLight && this.all.push(o as THREE.Light)));
    }
    return this.all.filter((l) => shownIn(l, this.scene));
  }

  /** which lamps there are, for whoever must know that a shader was written for others */
  get said() {
    return this.lit.map((l) => `${l.type}${+l.castShadow}`).join();
  }

  alone<T>(ask: () => T): T {
    const lit = this.lit, scene = this.scene as { traverseVisible?: THREE.Object3D['traverseVisible'] };
    scene.traverseVisible = (f) => lit.forEach(f);
    try {
      return ask();
    } finally {
      delete scene.traverseVisible;
    }
  }
}
