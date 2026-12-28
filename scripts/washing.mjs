// The cloth of the washing on the lines (src/world/kamenka/cloth.ts): five of Poly Haven's fabrics (CC0) in one picture, so
// that all that hangs in a town is one thing to draw. The plain ones are taken down to a pale grey, to be dyed by what they are.
//   ASSETS_SRC=<...>/assets-src node scripts/washing.mjs
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const SRC = path.join(process.env.ASSETS_SRC ?? 'assets-src', 'incoming/polyhaven-cloth'), OUT = 'public/assets/tex/washing_diff.webp';
const FROM = { check: ['fabric_pattern_05', 'col_02'], gingham: ['fabric_pattern_07', 'col_2'], damask: ['floral_jacquard', 'diff'], linen: ['rough_linen', 'diff'], denim: ['denim_fabric', 'diff'] };
fs.mkdirSync(SRC, { recursive: true });
const get = async (k) => {
  const [id, map] = FROM[k], file = path.join(SRC, `${id}_${map}_1k.jpg`);
  if (!fs.existsSync(file)) { const r = await fetch(`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/${id}/${id}_${map}_1k.jpg`); if (!r.ok) throw new Error(`${id}: ${r.status}`); fs.writeFileSync(file, Buffer.from(await r.arrayBuffer())); }
  return file;
};
/** its pattern in greys, its middle at `mid` and its contrast `by` times what it was */
const pale = async (file, w, h, mid, by) => { const { channels: [c] } = await sharp(file).greyscale().stats(); return sharp(file).greyscale().resize(w, h).linear(by, mid - c.mean * by).toColourspace('srgb').png().toBuffer(); };
const cells = [
  { input: await sharp(await get('check')).resize(512, 512).modulate({ brightness: 1.25, saturation: 1.15 }).png().toBuffer(), left: 0, top: 0 },
  { input: await sharp(await get('gingham')).resize(512, 512).modulate({ brightness: 1.15 }).png().toBuffer(), left: 512, top: 0 },
  { input: await pale(await get('damask'), 512, 512, 196, 2.6), left: 0, top: 512 },
  { input: await pale(await get('linen'), 256, 512, 226, 1.6), left: 512, top: 512 },
  { input: await sharp(await get('denim')).extract({ left: 0, top: 0, width: 512, height: 1024 }).resize(256, 512).modulate({ saturation: 0.75, brightness: 0.9 }).png().toBuffer(), left: 768, top: 512 },
];
await sharp({ create: { width: 1024, height: 1024, channels: 3, background: '#888' } }).composite(cells).webp({ quality: 84 }).toFile(OUT);
console.log(OUT, fs.statSync(OUT).size);
