// each painted view beside the render it was painted from, and the two half and half: does every feature sit where it was?
import sharp from 'sharp'; const H = 'assets-src/incoming/makehuman/paint/', k = process.argv[3] ?? 'front', w = 440, h = 550, t = [];
let x = 0; for (const i of [0, 1, 2, 3]) { const p = await sharp(`${H}p${i}_${k}_painted.png`).resize(w, h, { fit: 'fill' }).removeAlpha().png().toBuffer(), m = await sharp(`${H}p${i}_${k}_painted.png`).metadata(); console.log(i, m.width, m.height);
  const r = await sharp(`${H}p${i}_${k}.png`).resize(w, h, { fit: 'fill' }).removeAlpha().raw().toBuffer(), q = await sharp(p).raw().toBuffer(), o = Buffer.alloc(r.length); for (let n = 0; n < r.length; n++) o[n] = (r[n] + q[n]) >> 1;
  t.push({ input: p, left: x, top: 0 }, { input: await sharp(o, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer(), left: x, top: h }); x += w; }
await sharp({ create: { width: x, height: h * 2, channels: 3, background: '#000' } }).composite(t).jpeg({ quality: 88 }).toFile(process.argv[2]);
