import * as THREE from 'three';
import { assets } from '../core/assets';
import { become } from '../core/full-later';
import type { Kind } from './ground';
import { layerOf, type Asked, type Layer } from './ground-layer';

/** the size a layer's colour is held at, and the relief of the kinds that are not soft */
const FULL = 1024;
/** and what a start comes with (scripts/first-pictures.mjs) */
const FIRST = { colour: 512, relief: 256 };
/** `?relief=full` on a development build: every kind's relief at full size, to photograph the half-size ones against */
const FULL_RELIEF = !!import.meta.env?.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).get('relief') === 'full';

function arrayOf(data: Uint8Array | null, side: number, layers: number, srgb: boolean): THREE.DataArrayTexture {
  const tex = new THREE.DataArrayTexture(data as Uint8Array<ArrayBuffer>, side, side, layers);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = assets.maxAnisotropy;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  // (not said to be ready: whoever fills it says so when it is full)
  // (the copy this side of the card is let go once the card has it: a smaller heap is a cheaper one to tidy)
  tex.onUpdate = () => {
    (tex.image as { data: Uint8Array | null }).data = null;
  };
  return tex;
}

/** layers made one after another on a thread of its own; on the page, where that cannot be had */
class Layers {
  private worker: Worker | null = null;
  private waiting = new Map<number, { a: Asked; done: (l: Layer) => void; fail: (e: unknown) => void }>();
  private ids = 0;
  private canvases = new Map<number, CanvasRenderingContext2D>();

  constructor() {
    if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return;
    try {
      this.worker = new Worker(new URL('./ground-pictures.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = ({ data }: MessageEvent<{ id: number; layer?: Layer; error?: string }>) => {
        const w = this.waiting.get(data.id);
        this.waiting.delete(data.id);
        if (data.layer) w?.done(data.layer);
        else if (w) this.here(w.a).then(w.done, w.fail);
      };
      this.worker.onerror = (e) => {
        e.preventDefault();
        this.over();
        for (const w of this.waiting.values()) this.here(w.a).then(w.done, w.fail);
        this.waiting.clear();
      };
    } catch {
      this.worker = null;
    }
  }

  make(a: Asked): Promise<Layer> {
    if (!this.worker) return this.here(a);
    return new Promise((done, fail) => {
      const id = ++this.ids;
      this.waiting.set(id, { a, done, fail });
      this.worker!.postMessage({ id, ...a });
    });
  }

  over() {
    this.worker?.terminate();
    this.worker = null;
  }

  private line: Promise<unknown> = Promise.resolve();
  private here(a: Asked): Promise<Layer> {
    const made = this.line.then(() =>
      layerOf(a, (side) => {
        let c = this.canvases.get(side);
        if (!c) {
          const e = document.createElement('canvas');
          e.width = e.height = side;
          this.canvases.set(side, (c = e.getContext('2d', { willReadFrequently: true })!));
        }
        return c;
      }),
    );
    this.line = made.catch(() => undefined);
    return made;
  }
}

/**
 * The ground's pictures as the paint holds them.
 *   colour  every kind's colour, and in the fourth place how proud of the ground each point stands, which is what
 *           layers and copies are joined by
 *   relief  the two slopes of its normal, and its roughness: in two arrays, the kinds whose relief is soft and fine
 *           at half the size (a quarter of the memory, and not seen: grass, needles, moss)
 * So a look at a layer is two fetches where the paint as it was made three, which is what pays for looking at each
 * layer twice (see groundTap).
 *
 * A start has the small copies of all of them (2026-12-27: 25 MB in front of the menu, and the arrays of them four
 * seconds of a busy card), and the pictures as they are come behind the menu: into arrays of their own, a strip at a
 * time, which take the first ones' place when they are whole (`sharpen`).
 *
 * And of each layer what a tap is told so as not to be made: its mean colour (as light, not as the file's numbers),
 * its mean roughness and its mean height. Far off a picture is its mean; and two copies half and half are flatter
 * than either, which is put right about the mean.
 */
export function buildGround(kinds: Kind[], sets: { diff: string; nor: string; arm: string }[]) {
  const n = kinds.length, layers = new Layers();
  // (each kind's place in the array its relief is in)
  const quiet = kinds.map((k) => !!k.quiet && !FULL_RELIEF);
  let loudN = 0, quietN = 0;
  const place = kinds.map((_, l) => (quiet[l] ? quietN++ : loudN++));
  const mean = kinds.map(() => new THREE.Vector3()), flat = kinds.map(() => new THREE.Vector2());
  const first = assets.smallFirst, S = first ? FIRST.colour : FULL, R = first ? FIRST.relief : FULL;
  const trio = (side: number, relief: number, filled: boolean) => {
    const room = (s: number, m: number) => (filled ? new Uint8Array(s * s * 4 * m) : null);
    return {
      colour: arrayOf(room(side, n), side, n, true),
      loud: arrayOf(room(relief, Math.max(1, loudN)), relief, Math.max(1, loudN), false),
      soft: arrayOf(room(relief / 2, Math.max(1, quietN)), relief / 2, Math.max(1, quietN), false),
    };
  };
  const now = trio(S, R, true);
  const told = (l: number, layer: Layer) => {
    mean[l].set(...layer.mean);
    flat[l].set(...layer.flat);
  };
  const made = (l: number, files: Promise<ArrayBuffer>[], side: number, relief: number) =>
    Promise.all(files).then(([diff, arm, nor]) => layers.make({ diff, arm, nor, colour: side, relief: quiet[l] ? relief / 2 : relief }));

  const lay = async () => {
    const into = Object.fromEntries(Object.entries(now).map(([k, t]) => [k, (t.image as { data: Uint8Array }).data])) as Record<keyof typeof now, Uint8Array>;
    await Promise.all(
      sets.map(async (s, l) => {
        const layer = await made(l, [s.diff, s.arm, s.nor].map((f) => assets.raw(assets.firstOf(f))), S, R);
        into.colour.set(layer.colour, l * layer.colour.length);
        into[quiet[l] ? 'soft' : 'loud'].set(layer.relief, place[l] * layer.relief.length);
        told(l, layer);
      }),
    );
    for (const t of Object.values(now)) t.needsUpdate = true;
    if (!first) layers.over();
  };

  /** the pictures as they are, in place of the small ones: asked for once the menu is up */
  const sharpen = async () => {
    const strips = assets.strips;
    if (!first || !strips) return;
    const next = trio(FULL, FULL, false), all = Object.values(next);
    for (const t of all) strips.room(t);
    const means: Layer[] = [];
    // (two layers' files on their way while one goes on the card: all of them at once were 150 MB of the page's)
    const get = (l: number) => {
      const p = l < n ? made(l, [sets[l].diff, sets[l].arm, sets[l].nor].map((f) => assets.file(f)), FULL, FULL) : null;
      p?.catch(() => undefined);
      return p;
    };
    const coming = [get(0), get(1)];
    for (let l = 0; l < n; l++) {
      const layer = (await coming[l])!;
      coming.push(get(l + 2));
      await strips.layer(next.colour, l, layer.colour, l === n - 1);
      await strips.layer(next[quiet[l] ? 'soft' : 'loud'], place[l], layer.relief, place[l] === (quiet[l] ? quietN : loudN) - 1);
      layer.colour = layer.relief = new Uint8Array(0);
      means.push(layer);
    }
    layers.over();
    for (const [k, t] of Object.entries(next) as [keyof typeof next, THREE.DataArrayTexture][]) {
      become(now[k], t);
      strips.whole(now[k]);
      t.dispose();
    }
    means.forEach((m, l) => told(l, m));
  };
  return { ...now, mean, flat, quiet, place, laid: lay(), sharpen };
}
