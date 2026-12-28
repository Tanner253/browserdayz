// The picture of what hangs and lies in the homes (src/world/homes/): carpets, curtain cloth, an oilcloth, a rag rug,
// photographs, the icons of a house's corner and their towel, calendars. All one sheet of 2048, so that a house's worth of
// it is one thing to draw; where each piece lies is said again in src/world/homes/cells.ts (the two are changed together).
//   ASSETS_SRC=<...>/assets-src node scripts/homes-sheet.mjs
import path from 'node:path';
import sharp from 'sharp';

const SRC = process.env.ASSETS_SRC ?? 'assets-src', HF = path.join(SRC, 'incoming/higgsfield/homes'), ROOMS = path.join(SRC, 'incoming/higgsfield/rooms'), OUT = 'public/assets/tex/homes_diff.webp';
const from = (dir, name) => sharp(path.join(dir, name));
const svg = (w, h, body) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`)).png().toBuffer();
const text = (x, y, s, size, fill, more = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="middle" font-family="Arial Narrow, Arial" ${more}>${s}</text>`;
const pieces = [], lay = (input, left, top) => pieces.push({ input, left, top });

// carpets: the deer by their lake, the red one with its star, the hall's runner laid along
lay(await from(HF, 'deer.png').resize(768, 512, { fit: 'fill' }).modulate({ brightness: 0.92, saturation: 0.85 }).toBuffer(), 0, 0);
lay(await from(HF, 'carpet.png').resize(768, 512, { fit: 'fill' }).modulate({ brightness: 0.92, saturation: 0.85 }).toBuffer(), 768, 0);
lay(await from(ROOMS, 'rug.png').rotate(90).resize(1024, 448, { fit: 'cover' }).modulate({ saturation: 0.8 }).toBuffer(), 0, 1600);

// cloths, each a quarter of one scan; the flowered one once more washed out to blue
const quarter = (x, y) => from(HF, 'cloths.png').extract({ left: x * 1030 + 6, top: y * 1032 + 6, width: 1000, height: 1000 }).resize(512, 512);
lay(await quarter(0, 0).modulate({ brightness: 0.95, saturation: 0.75 }).toBuffer(), 1536, 0);
lay(await quarter(1, 0).modulate({ saturation: 0.7 }).toBuffer(), 0, 512);
lay(await quarter(0, 1).modulate({ brightness: 0.9, saturation: 0.75 }).toBuffer(), 512, 512);
lay(await quarter(1, 1).toBuffer(), 1024, 512);
lay(await quarter(0, 0).modulate({ brightness: 0.86, saturation: 0.5, hue: 150 }).tint('#b9c4cf').toBuffer(), 1536, 512);

// eight photographs, each cut inside its own white edge, on the card it is mounted on
for (let k = 0; k < 8; k++) {
  const p = await from(HF, 'photos.png').extract({ left: 34 + (k % 4) * 583, top: 36 + (k >> 2) * 866, width: 506, height: 760 }).resize(168, 252, { fit: 'cover' }).toBuffer();
  lay(await sharp({ create: { width: 192, height: 288, channels: 3, background: '#cdbf9f' } }).composite([{ input: p, left: 12, top: 14 }]).png().toBuffer(), (k % 4) * 192, 1024 + (k >> 2) * 288);
}
// the Mother of God, the Saviour and Nicholas, as they stand in a house's corner
for (let k = 0; k < 3; k++) lay(await from(ROOMS, 'icons.png').extract({ left: 14 + k * 585, top: 1178, width: 548, height: 560 }).resize(256, 256, { fit: 'fill' }).modulate({ brightness: 0.85 }).toBuffer(), 1152 + k * 256, 1024);

// the calendar for the year it all stopped, a view over its months; and the one a leaf was torn from every morning
const MONTHS = ['ЯНВАРЬ', 'ФЕВРАЛЬ', 'МАРТ', 'АПРЕЛЬ', 'МАЙ', 'ИЮНЬ', 'ИЮЛЬ', 'АВГУСТ', 'СЕНТЯБРЬ', 'ОКТЯБРЬ', 'НОЯБРЬ', 'ДЕКАБРЬ'], YEAR = 1991;
const month = (m) => {
  const x = 14 + (m % 3) * 121, y = 306 + Math.floor(m / 3) * 66, first = (new Date(Date.UTC(YEAR, m, 1)).getUTCDay() + 6) % 7, days = new Date(Date.UTC(YEAR, m + 1, 0)).getUTCDate();
  let o = text(x + 55, y, MONTHS[m], 11, '#7a1f1a', 'font-weight="bold"');
  for (let d = 1; d <= days; d++) { const c = (first + d - 1) % 7, r = Math.floor((first + d - 1) / 7); o += text(x + 7 + c * 16, y + 10 + r * 8.6, d, 8, c > 4 ? '#a3231a' : '#2b2a27'); if (m < 8 || (m === 8 && d < 18)) o += `<path d="M${x + 3 + c * 16} ${y + 9 + r * 8.6}l8 -6" stroke="#27365c" stroke-width="0.8"/>`; }
  return o;
};
const view = await from(HF, 'photos.png').extract({ left: 34 + 3 * 583, top: 36 + 866 + 190, width: 506, height: 304 }).resize(356, 214, { fit: 'cover' }).tint('#8fa9b4').linear(1.1, 12).toBuffer();
const year = await svg(384, 576, `<rect width="384" height="576" fill="#ddd3b8"/>${text(192, 276, YEAR, 40, '#7a1f1a', 'font-weight="bold"')}${Array.from({ length: 12 }, (_, m) => month(m)).join('')}<path d="M0 0h384M0 576l60 -14l-40 14z" stroke="#8a7a58" fill="#b9aa84"/>`);
lay(await sharp(year).composite([{ input: view, left: 14, top: 14 }]).png().toBuffer(), 768, 1024);
lay(await svg(160, 208, `<rect width="160" height="208" fill="#6d2019"/><rect x="10" y="34" width="140" height="166" fill="#e3dcc6"/><path d="M10 34l6 5 8 -4 10 6 14 -5 12 4 16 -5 14 6 12 -5 16 5 14 -4 18 3v-6z" fill="#b8ab88"/>${text(80, 24, 'КАЛЕНДАРЬ', 18, '#e3cf9a', 'font-weight="bold"')}${text(80, 66, 'СЕНТЯБРЬ', 21, '#2b2a27', 'font-weight="bold"')}${text(80, 146, '17', 82, '#2b2a27', 'font-weight="bold"')}${text(80, 176, 'ВТОРНИК', 18, '#2b2a27')}${text(80, 193, 'Восход 6:07  Заход 18:43', 10, '#55514a')}`), 1152, 1280);

// the towel over the icons: linen, its two ends worked in red
const weave = await from(path.join(SRC, 'incoming/polyhaven-cloth'), 'rough_linen_diff_1k.jpg').greyscale().resize(512, 512).linear(1.05, 70).png().toBuffer();
const star = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#a02319"><path d="M0 -12L4 -4L12 0L4 4L0 12L-4 4L-12 0L-4 -4z"/><path d="M-12 -12h5v5zM12 -12h-5v5zM-12 12h5v-5zM12 12h-5v-5z"/></g>`;
const towel = await svg(192, 512, `<rect width="192" height="512" fill="#ece5d3"/>${[330, 344, 470, 484, 498].map((y) => `<rect y="${y}" width="192" height="5" fill="#a02319"/>`).join('')}${[0, 1, 2, 3].map((k) => star(24 + k * 48, 382, 1.6)).join('')}${[0, 1, 2, 3, 4, 5, 6, 7].map((k) => star(12 + k * 24, 438, 0.9)).join('')}${Array.from({ length: 24 }, (_, k) => `<path d="M${k * 8} 412l4 6l4 -6" stroke="#2b2a27" fill="none" stroke-width="2"/>`).join('')}`);
lay(await sharp(towel).composite([{ input: await sharp(weave).extract({ left: 0, top: 0, width: 192, height: 512 }).toBuffer(), blend: 'multiply' }]).png().toBuffer(), 1344, 1280);
lay(await sharp({ create: { width: 512, height: 512, channels: 3, background: '#b9ae92' } }).composite([{ input: weave, blend: 'multiply' }]).png().toBuffer(), 1536, 1280);

// frames: varnished wood, black lacquer, and gilt gone brown, each a strip
const wood = await from(path.join(SRC, 'incoming/polyhaven-cloth'), 'wood_cabinet_worn_long_diff_1k.jpg').resize(512, 512).png().toBuffer();
lay(await sharp(wood).modulate({ brightness: 0.75 }).extract({ left: 0, top: 0, width: 256, height: 256 }).toBuffer(), 1536, 1792);
lay(await sharp(wood).modulate({ brightness: 0.32, saturation: 0.5 }).extract({ left: 256, top: 0, width: 128, height: 256 }).toBuffer(), 1792, 1792);
lay(await sharp(wood).modulate({ brightness: 1.1 }).greyscale().linear(0.9, 30).tint('#b98f4e').extract({ left: 128, top: 256, width: 128, height: 256 }).toBuffer(), 1920, 1792);

const info = await sharp({ create: { width: 2048, height: 2048, channels: 3, background: '#4a4136' } }).composite(pieces).webp({ quality: 82 }).toFile(OUT);
console.log(OUT, Math.round(info.size / 1024), 'KB');
