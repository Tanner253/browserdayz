// The picture the churches' icon walls are painted with (src/world/public-rooms/icon-wall.ts), out of four pictures made
// for ZONA with Higgsfield (Nano Banana, 2026-12-28): twelve icons, twelve standing saints, the royal doors and the
// bands of carved, gilded wood. One sheet of 2048, with its relief and how it shines at 1024.
//   node scripts/icon-wall.mjs      (ASSETS_SRC: the sources, as for scripts/packs.mjs)
import path from 'node:path';
import sharp from 'sharp';

const SRC = path.join(process.env.ASSETS_SRC ?? 'assets-src', 'incoming/higgsfield/rooms'), OUT = 'public/assets/tex', S = 2048;
const lay = [];
/** a piece of a picture (left, top, wide, high there) put on the sheet at x, y, w wide and h high */
const cut = async (name, [l, t, w, h], x, y, W, H) => lay.push({ input: await sharp(path.join(SRC, name)).extract({ left: Math.round(l), top: Math.round(t), width: Math.round(w), height: Math.round(h) }).resize(W, H, { fit: 'fill' }).toBuffer(), left: x, top: y });
// the icons by the way down: Mother of God, Christ, St Nicholas, the Annunciation; the four prophets; the two angels (cells of 584, a frame of 17 about each)
for (let k = 0; k < 4; k++) await cut('icons.png', [k * 584 + 17, 2 * 584 + 15, 552, 552], k * 512, 0, 512, 512);
for (let k = 0; k < 4; k++) await cut('icons.png', [k * 584 + 17, 17, 552, 552], k * 320, 1024, 320, 320);
for (const [n, k] of [0, 3].entries()) await cut('icons.png', [k * 584 + 292 - 120, 584 + 66, 240, 450], 1024 + n * 256, 1344, 256, 600);
// the saints (two rows of six)
for (let k = 0; k < 12; k++) await cut('saints.png', [(k % 6) * 337.5 + 23, Math.floor(k / 6) * 1015 + 25, 311, 981], k * 170, 512, 170, 512);
await cut('doors.png', [170, 62, 1412, 2212], 1536, 1024, 512, 812);
// the gilt: vine, cornice, arches, painted boards, the twisted column lying down
for (const [k, [t, h]] of [[4, 340], [352, 342], [706, 342], [1060, 336], [1436, 280]].entries()) await cut('gilt.png', [10, t, 2316, h], 0, 1344 + k * 140, 1024, 140);

const sheet = await sharp({ create: { width: S, height: S, channels: 3, background: '#1a140e' } }).composite(lay).png().toBuffer();
await sharp(sheet).webp({ quality: 86 }).toFile(path.join(OUT, 'icons_diff.webp'));

// its relief from its own light and dark, deep in the carving and next to none in the paint; and gold that shines where it is gold
const N = S / 2, { data } = await sharp(sheet).resize(N, N).blur(0.7).removeAlpha().raw().toBuffer({ resolveWithObject: true }), nor = Buffer.alloc(N * N * 3), arm = Buffer.alloc(N * N * 3);
const high = (x, y) => { const i = (Math.min(N - 1, Math.max(0, y)) * N + Math.min(N - 1, Math.max(0, x))) * 3; return (0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2]) / 255; };
const carved = (x, y) => (y >= 672 && x < 512 && !(y > 882 && y < 952) ? 1 : x >= 768 && y >= 512 && y < 918 ? 1 : 0);
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const i = (y * N + x) * 3, c = carved(x, y), k = c ? 5 : 0.9, dx = (high(x - 1, y) - high(x + 1, y)) * k, dy = (high(x, y - 1) - high(x, y + 1)) * k, L = Math.hypot(dx, dy, 1);
  nor[i] = 127.5 + 127.5 * (dx / L); nor[i + 1] = 127.5 - 127.5 * (dy / L); nor[i + 2] = 127.5 + 127.5 / L;
  const [r, g, b] = [data[i], data[i + 1], data[i + 2]], gold = Math.max(0, Math.min(1, ((r - b) / Math.max(40, r) - 0.35) * 3)) * Math.min(1, r / 110) * (g > r * 0.62 && g < r * 0.92 ? 1 : 0.15);
  arm[i] = 255; arm[i + 1] = 255 * (0.86 - gold * (c ? 0.4 : 0.26)); arm[i + 2] = 255 * gold * (c ? 0.72 : 0.3);
}
await sharp(nor, { raw: { width: N, height: N, channels: 3 } }).webp({ quality: 88 }).toFile(path.join(OUT, 'icons_nor.webp'));
await sharp(arm, { raw: { width: N, height: N, channels: 3 } }).blur(0.8).webp({ quality: 80 }).toFile(path.join(OUT, 'icons_arm.webp'));
