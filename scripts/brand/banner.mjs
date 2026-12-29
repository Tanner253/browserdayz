// The mark and the banner in every size they are asked for: the helmet on its grave by the lake (scripts/brand/logo.jpg, a picture
// of the game: the owner, 2026-12-28, "swap logos now and favicon") and the squad about it (squad.jpg: "banner C").
//   node scripts/brand/banner.mjs      writes public/brand/icon-*.png, og.jpg, marketing/zona-logo.jpg, zona-banner*.jpg
// Nothing is said on them that can stop being true, and nothing about the coin (the owner, 2026-12-27).
import sharp from 'sharp';

const LOGO = 'scripts/brand/logo.jpg', SQUAD = 'scripts/brand/squad.jpg';
const part = (left, top, side) => sharp(LOGO).extract({ left, top, width: side, height: side }).toBuffer();
// (small, it is the helmet over the board and no more, brighter and crisper: the whole of it is a smudge in a browser's tab)
for (const n of [32, 48, 180, 192]) await sharp(await part(430, 360, 760)).linear(1.22, -6).modulate({ saturation: 1.2 }).resize(n, n, { kernel: 'lanczos3' }).sharpen({ sigma: 0.7 }).png({ palette: n > 48, quality: 95 }).toFile(`public/brand/icon-${n}.png`);
await sharp(await part(100, 200, 1360)).linear(1.1, 0).modulate({ saturation: 1.1 }).resize(512, 512).png({ palette: true, quality: 95 }).toFile('public/brand/icon-512.png');
await sharp(LOGO).jpeg({ quality: 94 }).toFile('marketing/zona-logo.jpg');

/** the squad cut to a shape, the board with the name at the middle of it; `low`: how much of what is cut off comes off the top */
async function squad(out, w, h, low, over = '') {
  const m = await sharp(SQUAD).metadata(), wide = Math.min(m.width, Math.round((m.height * w) / h)), high = Math.min(m.height, Math.round((wide * h) / w));
  const back = await sharp(SQUAD).extract({ left: Math.round((m.width - wide) / 2), top: Math.round((m.height - high) * low), width: wide, height: high }).resize(w, h).toBuffer();
  await sharp(back).composite(over ? [{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${over}</svg>`) }] : []).jpeg({ quality: 88, mozjpeg: true }).toFile(out);
  console.log(out, `${w}x${h}`);
}
const type = (size, y, text, more) => `<text x="600" y="${y}" text-anchor="middle" font-family="Barlow Condensed, Bahnschrift, Arial Narrow, sans-serif" font-size="${size}" ${more}>${text}</text>`;
await squad('public/brand/og.jpg', 1200, 630, 0.5, `<defs><linearGradient id="a" x2="0" y2="1"><stop offset=".72" stop-color="#0b0d0e" stop-opacity="0"/><stop offset="1" stop-color="#0b0d0e" stop-opacity=".92"/></linearGradient></defs><rect width="1200" height="630" fill="url(#a)"/>
  ${type(40, 592, 'FREE PVP SURVIVAL IN YOUR BROWSER', 'font-weight="700" letter-spacing="4" fill="#f0ece2"')}`);
await squad('marketing/zona-banner.jpg', 1500, 500, 0.35);
await squad('marketing/zona-banner-600x200.jpg', 600, 200, 0.35);
