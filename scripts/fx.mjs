// Pictures for effects that are not made in code.
//
//   public/assets/fx/smoke.webp          two by two tiles: three puffs of smoke out of Kenney's Particle Pack (CC0), and a
//                                        plain soft dot (for what is not smoke: a spark, a chip, a drop).
//                                        White is where it is, black where it is not (src/game/effects.ts)
//
// The pack is unpacked by hand into assets-src/kenney_particles/. Run by scripts/fetch-assets.mjs (npm run assets).

import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

/** the pack's own names for the three puffs that are used, and how big a tile of the sheet is */
export const SMOKE = { puffs: ['smoke_01', 'smoke_04', 'smoke_07'], px: 256 };

export async function buildFx({ SRC, OUT, exists }) {
  const kenney = path.join(SRC, 'kenney_particles', 'PNG (Black background)');
  if (!(await exists(kenney))) {
    console.log('fx: the smoke\'s pictures are not in assets-src (kenney_particles/): left as they are');
    return;
  }
  const out = path.join(OUT, 'fx');
  await fs.mkdir(out, { recursive: true });

  const puffs = [];
  for (const name of SMOKE.puffs) puffs.push(await sharp(path.join(kenney, `${name}.png`)).removeAlpha().greyscale().resize(SMOKE.px, SMOKE.px).png().toBuffer());
  // (the dot: all of it in the middle, nothing at the edge)
  const dot = Buffer.alloc(SMOKE.px * SMOKE.px);
  for (let y = 0; y < SMOKE.px; y++) for (let x = 0; x < SMOKE.px; x++) dot[y * SMOKE.px + x] = Math.round(255 * Math.max(0, 1 - Math.hypot(x - SMOKE.px / 2 + 0.5, y - SMOKE.px / 2 + 0.5) / (SMOKE.px / 2)) ** 1.6);
  puffs.push(await sharp(dot, { raw: { width: SMOKE.px, height: SMOKE.px, channels: 1 } }).png().toBuffer());
  await sharp({ create: { width: SMOKE.px * 2, height: SMOKE.px * 2, channels: 3, background: '#000' } })
    .composite(puffs.map((input, i) => ({ input, left: (i % 2) * SMOKE.px, top: Math.floor(i / 2) * SMOKE.px })))
    .webp({ quality: 90 })
    .toFile(path.join(out, 'smoke.webp'));

  console.log(`fx    smoke.webp ${((await fs.stat(path.join(out, 'smoke.webp'))).size / 1024).toFixed(0)} KB  (Kenney)`);
}
