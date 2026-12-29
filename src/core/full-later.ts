import * as THREE from 'three';
import { drawnLast } from './card-keep';
import type { Strips } from './strips';

/**
 * The walls' and roofs' pictures as they are, sent for behind the menu, and put in the place of the small copies the
 * start came with (scripts/first-pictures.mjs; 2026-12-27: 55 of the 134 MB in front of the menu were these and the
 * ground's). Whatever was drawn last goes first, asked afresh for each: whoever deploys at once has what is round them
 * before the rest of the map. Each goes on the card a strip at a time (strips.ts) and is shown when it is whole.
 *
 * Nothing that is painted with one is touched: the texture stays, and what it is a picture of on the card is changed
 * under it. What the card has at the end is what it had when the file itself was all there was, pixel for pixel.
 */

/** what the card tells one picture from another by: two textures of one source alike in all of these are one picture there */
export const KEYED = ['wrapS', 'wrapT', 'magFilter', 'minFilter', 'anisotropy', 'internalFormat', 'format', 'type', 'generateMipmaps', 'premultiplyAlpha', 'flipY', 'unpackAlignment', 'colorSpace'] as const;

/** `t` is from here on the picture `other` is, under its own name: the same source keyed alike, which the card holds once */
export function become(t: THREE.Texture, other: THREE.Texture) {
  t.dispose();
  const to = t as unknown as Record<string, unknown>, from = other as unknown as Record<string, unknown>;
  // (one that was sent in strips is a picture the card was asked to make room for: asked again, it would be empty)
  if (to.isFramebufferTexture) to.isFramebufferTexture = false;
  // (`thin` in assets.ts waits on it to close its picture, which is now the other's)
  t.onUpdate = null as never;
  t.source = other.source;
  // (a packed picture is its smaller copies, kept beside its source and not in it: without them it could not go back on the card once
  // it had been taken off, and whatever was painted with it was black from then on, its first owner too. 2026-12-28)
  if (from.isCompressedTexture || to.isCompressedTexture) {
    to.isCompressedTexture = !!from.isCompressedTexture;
    t.mipmaps = other.mipmaps;
  }
  for (const k of KEYED) to[k] = from[k];
  t.version++;
}

/** so many fetched and unpacked ahead of the one going on the card */
const AT_ONCE = 3;
type Late = { t: THREE.Texture; rel: string; flip: boolean };

export class FullLater {
  private line: Late[] = [];
  private going = 0;
  private open = false;

  /** @param file a file's bytes, asked for behind everything else; @param strips what puts a picture on the card in parts */
  constructor(private file: (rel: string) => Promise<ArrayBuffer>, private strips: () => Strips | null) {}

  add(t: THREE.Texture, rel: string, flip: boolean) {
    this.line.push({ t, rel, flip });
    if (this.open) this.next();
  }

  /** the menu is up: from here on they come */
  begin() {
    this.open = true;
    this.next();
  }

  /** how many are still small */
  get left() {
    return this.line.length + this.going;
  }

  private next() {
    while (this.going < AT_ONCE && this.line.length) {
      let at = 0;
      for (let i = 1; i < this.line.length; i++) if (drawnLast(this.line[i].t) > drawnLast(this.line[at].t)) at = i;
      const [one] = this.line.splice(at, 1);
      this.going++;
      // (one that will not come is left as it is, small: the surface has its picture)
      void this.bring(one).catch((e) => console.warn('a picture left small', one.rel, e)).finally(() => {
        this.going--;
        this.next();
      });
    }
  }

  private async bring({ t, rel, flip }: Late) {
    const strips = this.strips();
    if (!strips) return;
    const picture = await createImageBitmap(new Blob([await this.file(rel)]), { ...(flip ? { imageOrientation: 'flipY' as const } : {}), premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const src = new THREE.Texture(picture);
    const to = src as unknown as Record<string, unknown>, from = t as unknown as Record<string, unknown>;
    for (const k of KEYED) to[k] = from[k];
    const on = await strips.put(src, t.anisotropy, () => true);
    const was = [picture.width, picture.height];
    picture.close();
    if (!on) return;
    // (keyed as it was when the card made room for it: its smaller copies were made since, and are not asked for again)
    on.generateMipmaps = false;
    become(t, on);
    t.userData.was = was;
    strips.whole(t);
    // (the name it went on the card under: the card keeps the picture for as long as `t` has it)
    on.dispose();
  }
}
