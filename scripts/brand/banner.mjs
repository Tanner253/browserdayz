// The banners: what a link to the site shows, the top of the page on X, and the square mark, all out of one picture of the
// game (scripts/brand/key.jpg: the menu with nothing over it, src/game/menu-scenes/home.ts) and the steel sign.
//   node scripts/brand/banner.mjs      writes public/brand/og.jpg and marketing/zona-banner.jpg, zona-banner-600x200.jpg, zona-logo.jpg
// Nothing is said on them that can stop being true, and nothing about the coin (the owner, 2026-12-27).
import sharp from 'sharp';

const KEY = 'scripts/brand/key.jpg', SIGN = 'public/brand/zona.webp';
const type = (size, x, y, text, more = '') => `<text x="${x}" y="${y}" font-family="Barlow Condensed, Bahnschrift, Arial Narrow, sans-serif" font-size="${size}" ${more}>${text}</text>`;

/** @param at which part of the picture is kept: its top left and its width, of the whole picture's (0..1) */
async function banner(out, w, h, { sign, x, y, line, at = [0, 0, 1], url = true }) {
  const m = await sharp(KEY).metadata(), cw = Math.round(m.width * at[2]), ch = Math.min(m.height, Math.round((cw * h) / w));
  const back = await sharp(KEY).extract({ left: Math.round(m.width * at[0]), top: Math.min(m.height - ch, Math.round(m.height * at[1])), width: cw, height: ch }).resize(w, h).toBuffer();
  const word = await sharp(SIGN).resize({ width: sign }).toBuffer(), high = (await sharp(word).metadata()).height;
  const under = y + high + line * 1.5;
  const over = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <defs><linearGradient id="a"><stop offset="0" stop-color="#0b0d0e" stop-opacity=".88"/><stop offset=".36" stop-color="#0b0d0e" stop-opacity=".5"/><stop offset=".62" stop-color="#0b0d0e" stop-opacity="0"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#a)"/>
    ${type(line, x + 6, under, 'PVP SURVIVAL', `font-weight="700" letter-spacing="${line * 0.09}" fill="#ec8a3e"`)}
    ${type(line * 0.72, x + 6, under + line * 1.12, 'Free, in your browser. No download.', 'font-weight="500" letter-spacing=".5" fill="#f0ece2"')}
    ${url ? type(line * 0.72, x + 6, h - y * 0.8, 'zonapvp.fun', 'font-weight="600" letter-spacing="1" fill="#f0ece2" fill-opacity=".85"') : ''}</svg>`;
  await sharp(back).composite([{ input: Buffer.from(over), left: 0, top: 0 }, { input: word, left: x, top: y }]).jpeg({ quality: 90 }).toFile(out);
  console.log(out, `${w}x${h}`);
}

await banner('public/brand/og.jpg', 1200, 630, { sign: 500, x: 56, y: 62, line: 38 });
await banner('marketing/zona-banner.jpg', 1500, 500, { sign: 470, x: 64, y: 46, line: 36, at: [0, 0.2, 1] });
// (small: the sign and two lines, no address, which nobody could read)
await banner('marketing/zona-banner-600x200.jpg', 600, 200, { sign: 232, x: 24, y: 24, line: 22, at: [0, 0.2, 1], url: false });
await sharp('public/brand/icon-512.png').flatten({ background: '#0b0d0e' }).jpeg({ quality: 92 }).toFile('marketing/zona-logo.jpg');
