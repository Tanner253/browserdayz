// The picture of what hangs, lies and is written up in the towns' public rooms (src/world/public-rooms/): boards with
// their papers, a timetable, ticket windows' names, prices, a banner, the rules of a garage, a carpet, cloth, varnished
// wood. All one sheet of 2048, so that a room's worth of it is one thing to draw. The writing is Russian as such a place
// would have it, its English under what a player has to read. Aged all over by the same stains.
//   ASSETS_SRC=<...>/assets-src node scripts/public-rooms.mjs
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const SRC = process.env.ASSETS_SRC ?? 'assets-src', HF = path.join(SRC, 'incoming/higgsfield/rooms'), WOOD = path.join(SRC, 'incoming/polyhaven-cloth/wood_cabinet_worn_long_diff_1k.jpg'), OUT = 'public/assets/tex', S = 2048;
if (!fs.existsSync(WOOD)) { const r = await fetch('https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/wood_cabinet_worn_long/wood_cabinet_worn_long_diff_1k.jpg'); if (!r.ok) throw new Error(`wood ${r.status}`); fs.writeFileSync(WOOD, Buffer.from(await r.arrayBuffer())); }
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const svg = (w, h, body) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`)).png().toBuffer();
const text = (x, y, s, size, fill, more = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${more.includes('font-family') ? '' : 'font-family="Arial Narrow, Arial"'} ${more}>${esc(s)}</text>`;
const mid = 'text-anchor="middle"', bold = 'font-weight="bold"', hand = 'font-family="Segoe Script" font-weight="bold"', type = 'font-family="Courier New" font-weight="bold"';
let n = 7;
const roll = () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646;

/** a paper pinned up: its lines, a little askew, with its shadow and its pin */
function paper(x, y, w, h, fill, turn, lines, pin = '#8c2a22') {
  let o = `<g transform="translate(${x + w / 2} ${y + h / 2}) rotate(${turn}) translate(${-w / 2} ${-h / 2})"><rect x="4" y="5" width="${w}" height="${h}" fill="#000" opacity="0.35"/><rect width="${w}" height="${h}" fill="${fill}"/><path d="M0 ${h * 0.5}H${w}M${w * 0.5} 0V${h}" stroke="#000" opacity="0.08" stroke-width="2"/>`;
  for (const [ly, s, size, c, more = ''] of lines) o += text(more.includes('middle') ? w / 2 : 12, ly, s, size, c, more);
  return `${o}<circle cx="${w / 2}" cy="8" r="6" fill="${pin}"/><circle cx="${w / 2 - 2}" cy="6" r="2" fill="#fff" opacity="0.6"/></g>`;
}
const K = '#1d1c1a', R = '#9c1f18', B = '#27365c';
// the hotel's board: green cloth in a wooden frame
const notices = await svg(1024, 640, `<rect width="1024" height="640" fill="#5b4028"/><rect x="26" y="26" width="972" height="588" fill="#3d5140"/><rect x="26" y="26" width="972" height="62" fill="#33463a"/>${text(512, 70, 'ОБЪЯВЛЕНИЯ', 44, '#d9cfae', `${mid} ${bold} letter-spacing="8"`)}
${paper(48, 104, 292, 372, '#ddd3b8', -1.2, [[44, 'ВНИМАНИЕ!', 40, R, `${mid} ${bold}`], [84, 'ЭВАКУАЦИЯ', 34, K, `${mid} ${bold}`], [124, 'Автобусы отходят', 25, K, mid], [154, 'от площади 14 мая', 25, K, mid], [184, 'в 6:00 и в 9:30.', 25, K, mid], [228, 'С собой: паспорт,', 23, K, mid], [256, 'вода, еда на 2 дня,', 23, K, mid], [284, 'одно место багажа.', 23, K, mid], [326, 'Штаб ГО, г. Каменка', 20, B, mid], [352, 'Evacuation: buses 6:00, 9:30', 17, '#555', mid]])}
${paper(362, 110, 300, 196, '#e6e0d0', 1.4, [[42, 'УВАЖАЕМЫЕ ГОСТИ!', 27, K, `${mid} ${bold}`], [78, 'Горячая вода — по пятницам,', 21, K, mid], [104, 'с 19:00 до 21:00.', 21, K, mid], [138, 'Ключи сдавать дежурной.', 21, K, mid], [172, 'Администрация', 19, B, mid]])}
${paper(684, 100, 288, 220, '#d6cba6', -0.8, [[46, 'БУФЕТ ЗАКРЫТ', 34, R, `${mid} ${bold}`], [88, 'Хлеб по талонам', 26, K, mid], [118, 'в школе, 8:00 – 10:00', 24, K, mid], [160, 'Талон — один на семью', 22, K, mid], [194, 'Bread by ration card', 17, '#555', mid]])}
${paper(372, 324, 258, 256, '#e9e6dc', -2.2, [[48, 'Маша!', 30, B, hand], [86, 'Мы уехали', 26, B, hand], [120, 'к тёте Вере', 26, B, hand], [154, 'в Покров.', 26, B, hand], [188, 'Ключ у соседки.', 22, B, hand], [230, 'Папа. 13 мая', 22, B, hand]], '#2b5a8c')}
${paper(652, 338, 168, 240, '#d9d2c4', 2.6, [[34, 'ПРОПАЛ', 27, K, `${mid} ${bold}`], [196, 'Серёжа, 9 лет', 19, K, mid], [222, 'Missing', 17, '#555', mid]]).replace('</g>', '<rect x="28" y="48" width="112" height="126" fill="#5d5a55"/><circle cx="84" cy="98" r="26" fill="#a29a8e"/><path d="M40 174q8 -46 44 -46t44 46z" fill="#7a736a"/></g>')}
${paper(836, 336, 144, 248, '#cfd4d2', -1.6, [[36, 'АВТОБУС', 24, K, `${mid} ${bold}`], [70, '7:40', 24, K, `${mid} ${type}`], [98, '11:15', 24, K, `${mid} ${type}`], [126, '16:05', 24, K, `${mid} ${type}`], [168, 'ОТМЕНЁН', 25, R, `${mid} ${bold}`], [200, 'с 9 мая', 22, R, mid]])}
<rect x="60" y="500" width="250" height="84" fill="#c9bf9c" transform="rotate(1 180 540)"/><g transform="rotate(1 180 540)">${text(185, 534, 'НЕ КУРИТЬ', 32, R, `${mid} ${bold}`)}${text(185, 566, 'в номерах и на лестнице', 20, K, mid)}</g>`);
// the bus station's board: white letters on slats of dark blue
const RUNS = [['101', 'КАМЕНКА', 'KAMENKA', '6:20', '3', 'ОТМЕНЁН'], ['104', 'РУДНОГОРСК', 'RUDNOGORSK', '7:05', '1', 'ОТМЕНЁН'], ['107', 'ПОКРОВ', 'POKROV', '8:40', '2', 'ОТМЕНЁН'], ['112', 'ЗАСТАВА', 'ZASTAVA', '9:15', '—', 'НЕТ ПРОЕЗДА'], ['115', 'ЗАВОД', 'ZAVOD', '11:30', '1', 'ОТМЕНЁН'], ['118', 'ПЕСКИ', 'PESKI', '13:50', '4', 'ОТМЕНЁН'], ['Э', 'ЭВАКУАЦИЯ', 'EVACUATION', '6:00', '1–4', 'УШЁЛ'], ['', '', '', '', '', '']];
const times = await svg(1024, 640, `<rect width="1024" height="640" fill="#8b8f90"/><rect x="14" y="14" width="996" height="612" fill="#18253a"/><rect x="14" y="14" width="996" height="76" fill="#101a2b"/>${text(512, 66, 'РАСПИСАНИЕ ДВИЖЕНИЯ АВТОБУСОВ', 46, '#e8e4d4', `${mid} ${bold}`)}
${[['РЕЙС', 30], ['НАПРАВЛЕНИЕ', 128], ['ОТПР.', 512], ['ПЛ.', 650], ['ПРИМЕЧАНИЕ', 736]].map(([s, x]) => text(x, 122, s, 24, '#b9a65c', bold)).join('')}
${RUNS.map((r, k) => { const y = 136 + k * 60; return `<rect x="22" y="${y}" width="980" height="54" fill="${k % 2 ? '#1d2c44' : '#22334e'}"/><path d="M22 ${y + 27}H1002" stroke="#000" opacity="0.35" stroke-width="2"/>${text(30, y + 40, r[0], 38, '#efe9d6', bold)}${text(128, y + 40, r[1], 38, '#efe9d6', bold)}${text(400, y + 40, r[2], 17, '#9db0c8')}${text(512, y + 40, r[3], 38, '#f0d873', bold)}${text(656, y + 40, r[4], 36, '#efe9d6', bold)}${text(736, y + 40, r[5], 34, r[5] === 'УШЁЛ' ? '#8fd08a' : '#e2674f', bold)}`; }).join('')}`);
/** a painted board with a name, its English small under it */
const board = (w, h, ru, en, back, ink) => svg(w, h, `<rect width="${w}" height="${h}" fill="${ink}"/><rect x="5" y="5" width="${w - 10}" height="${h - 10}" fill="${back}"/>${text(w / 2, h * 0.63, ru, h * 0.56, ink, `${mid} ${bold} letter-spacing="3"`)}${text(w / 2, h * 0.88, en, h * 0.19, ink, `${mid} letter-spacing="2"`)}`);
const signs = [['КАССА 1', 'TICKETS', '#1f3350', '#e9e4d2'], ['КАССА 2', 'TICKETS', '#1f3350', '#e9e4d2'], ['СПРАВОЧНАЯ', 'INFORMATION', '#1f3350', '#e9e4d2'], ['КАМЕРА ХРАНЕНИЯ', 'LEFT LUGGAGE', '#5b2a1d', '#ecdfbf'], ['МЯСО', 'MEAT', '#7c241c', '#efe3c6'], ['РЫБА', 'FISH', '#23506a', '#e6e8df'], ['ОВОЩИ · ФРУКТЫ', 'VEGETABLES', '#2f5631', '#efe7c9'], ['МОЛОКО · СЫР', 'DAIRY', '#d8d2bf', '#28405e']];
/** a price on a card stuck in what it is the price of */
const price = (ru, much) => svg(170, 128, `<rect width="170" height="128" fill="#d9cfb2"/><rect x="4" y="4" width="162" height="120" fill="none" stroke="#7a2a20" stroke-width="3"/>${text(85, 46, ru, 30, K, `${mid} ${bold}`)}${text(85, 98, much, 46, R, `${mid} ${bold}`)}`);
const rule = (ru1, ru2, en, art) => svg(256, 384, `<rect width="256" height="384" fill="#d9cba0"/><rect x="8" y="8" width="240" height="368" fill="none" stroke="#7c1f17" stroke-width="6"/><rect x="8" y="8" width="240" height="70" fill="#9c2a1e"/>${text(128, 56, ru1, 40, '#f0e4c4', `${mid} ${bold}`)}${art}${text(128, 318, ru2, 31, K, `${mid} ${bold}`)}${text(128, 354, en, 17, '#4a453b', mid)}`);
const load = '<path d="M128 84V150M112 150h32v10a16 16 0 1 1 -22 16" stroke="#26231f" stroke-width="9" fill="none"/><rect x="66" y="190" width="124" height="52" fill="#26231f"/><path d="M128 150L70 190M128 150L186 190" stroke="#26231f" stroke-width="5"/><circle cx="92" cy="262" r="10" fill="#9c2a1e"/><path d="M92 272v14M92 276l-14 -8M92 276l14 -8" stroke="#9c2a1e" stroke-width="7"/>';
const smoke = '<circle cx="128" cy="184" r="78" fill="none" stroke="#9c2a1e" stroke-width="15"/><rect x="72" y="176" width="86" height="18" fill="#efe6cc" stroke="#26231f" stroke-width="4"/><rect x="158" y="176" width="22" height="18" fill="#c25c2a" stroke="#26231f" stroke-width="4"/><path d="M182 168q10 -14 0 -26t4 -24" stroke="#26231f" stroke-width="5" fill="none"/><path d="M74 130L182 238" stroke="#9c2a1e" stroke-width="15"/>';
const jack = '<path d="M46 170h118l22 34v26H46z" fill="#26231f"/><circle cx="82" cy="236" r="20" fill="#26231f" stroke="#d9cba0" stroke-width="5"/><path d="M150 232v36M132 268h36" stroke="#9c2a1e" stroke-width="12"/><path d="M40 280h176" stroke="#26231f" stroke-width="6"/><path d="M196 110v64M196 188v12" stroke="#9c2a1e" stroke-width="14"/>';
/** a cloth of stripes, or red with a slogan: over the weave of a linen */
const weave = await sharp(path.join(SRC, 'incoming/polyhaven-cloth/rough_linen_diff_1k.jpg')).greyscale().resize(1024, 512).linear(1.1, 60).png().toBuffer();
const cloth = async (w, h, body) => sharp(await svg(w, h, body)).composite([{ input: await sharp(weave).extract({ left: 0, top: 0, width: w, height: h }).toBuffer(), blend: 'multiply' }]).png().toBuffer();
const banner = await cloth(1024, 224, `<rect width="1024" height="224" fill="#a3231a"/>${text(512, 110, 'ДОБРО ПОЖАЛОВАТЬ', 92, '#efe4c4', `${mid} ${bold}`)}${text(512, 190, 'НА ПРИОЗЁРНЫЙ РЫНОК', 68, '#efe4c4', `${mid} ${bold}`)}`);
const stripe = (a, b) => cloth(256, 384, Array.from({ length: 8 }, (_, k) => `<rect x="${k * 32}" width="32" height="384" fill="${k % 2 ? a : b}"/>`).join(''));
/** letters in a pigeonhole, a brass tag with its number */
const post = await svg(256, 128, `<rect width="256" height="128" fill="#2a1c12"/>${Array.from({ length: 5 }, (_, k) => `<rect x="${8 + k * 48}" y="${18 + roll() * 22}" width="42" height="120" fill="${['#d8cdb0', '#c9bb96', '#dfd8c6', '#b9c0bd', '#d2c3a0'][k]}" transform="rotate(${(roll() - 0.5) * 9} ${30 + k * 48} 80)"/>`).join('')}`);
const tags = await svg(512, 64, Array.from({ length: 8 }, (_, k) => `<g transform="translate(${k * 64} 0)"><rect width="64" height="64" fill="#2a1c12"/><path d="M32 4L52 18V60H12V18z" fill="#b08a3e"/><circle cx="32" cy="14" r="4" fill="#2a1c12"/>${text(32, 47, String(201 + k), 24, '#2c1f0c', `${mid} ${bold}`)}</g>`).join(''));

/** the board the garage's tools hung on, each one's place painted so that it came back: all gone but the paint */
const spanner = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-9 -78a22 22 0 1 0 18 0v26h-18zM-7 -44h14V60h-14zM-20 78a20 20 0 1 1 40 0a20 20 0 1 1 -40 0M-9 78a9 9 0 1 0 18 0a9 9 0 1 0 -18 0" fill-rule="evenodd"/></g>`;
const tools = await svg(512, 320, `<rect width="512" height="320" fill="#4d3a26"/><rect x="10" y="10" width="492" height="300" fill="#5e6f63"/>${Array.from({ length: 23 * 11 }, (_, k) => `<circle cx="${28 + (k % 23) * 20.8}" cy="${74 + Math.floor(k / 23) * 22}" r="1.6" fill="#2b332d"/>`).join('')}${text(256, 50, 'ИНСТРУМЕНТ — НА МЕСТО!', 34, '#e6dcc0', `${mid} ${bold}`)}
<g fill="#d9d3bd">${[0.98, 0.88, 0.78, 0.68, 0.58, 0.48].map((k, n) => spanner(50 + n * 38, 178 - (0.98 - k) * 80, k)).join('')}
<path d="M290 82h64v26h-22v110h-18V108h-24zM386 84l12 -4l14 60l14 -60l12 4l-14 74q26 40 22 92h-14q0 -46 -20 -76q-20 30 -20 76h-14q-4 -52 22 -92z"/><path d="M462 84h20v70h-6v76h-8v-76h-6zM270 262h150l30 -22h36v44H440l-20 -6H270z"/></g>`);
const wood = await sharp(WOOD).resize(512, 512).modulate({ brightness: 0.95, saturation: 0.95 }).png().toBuffer(), rug = await sharp(path.join(HF, 'rug.png')).resize(448, 1024, { fit: 'fill' }).png().toBuffer();
const at = (input, left, top) => ({ input, left, top });
const lay = [at(wood, 0, 0), at(rug, 512, 0), at(notices, 1024, 0), at(times, 0, 1024), at(banner, 0, 1664)];
for (const [k, s] of signs.entries()) lay.push(at(await board(512, 96, ...s), 1024 + (k % 2) * 512, 640 + Math.floor(k / 2) * 96));
for (const [k, p] of [['СОМ', '4–20'], ['КАРП', '2–80'], ['КАРТОФЕЛЬ', '0–15'], ['КАПУСТА', '0–12'], ['ТВОРОГ', '1–60'], ['САЛО', '5–00']].entries()) lay.push(at(await price(...p), 1024 + k * 170, 1024));
for (const [k, r] of [['НЕ СТОЙ', 'ПОД ГРУЗОМ!', 'KEEP CLEAR OF THE LOAD', load], ['НЕ КУРИТЬ!', 'БЕНЗИН', 'NO SMOKING: PETROL', smoke], ['ПРОВЕРЬ', 'УПОРЫ!', 'CHECK THE CHOCKS', jack]].entries()) lay.push(at(await rule(...r), 1024 + k * 256, 1152));
for (const [k, b] of [['АДМИНИСТРАТОР', 'RECEPTION', '#4a2c18', '#d8b96a'], ['МЕСТ НЕТ', 'NO VACANCY', '#d8d2bf', '#8c2a22']].entries()) lay.push(at(await board(512, 96, ...b), k * 512, 1888));
lay.push(at(await stripe('#9a3a2c', '#d8ceb4'), 1792, 1152), at(await stripe('#3d6b52', '#d8ceb4'), 1024, 1536), at(post, 0, 512), at(tags, 0, 640), at(tools, 0, 704), at(await cloth(512, 384, '<rect width="512" height="384" fill="#cfc6ae"/>'), 1280, 1536));
const sheet = await sharp({ create: { width: S, height: S, channels: 3, background: '#241a12' } }).composite(lay).png().toBuffer();
// the same years over all of it: broad stains, and dust in the grain
const fog = async (side, soft, by, low) => sharp(await sharp({ create: { width: side, height: side, channels: 3, background: '#808080', noise: { type: 'gaussian', mean: 128, sigma: 60 } } }).greyscale().blur(soft).normalise().png().toBuffer()).resize(S, S, { kernel: 'cubic' }).linear(by, low).toColourspace('srgb').png().toBuffer();
await sharp(sheet).composite([{ input: await fog(256, 5, 0.42, 158), blend: 'multiply' }, { input: await fog(1024, 0.8, 0.22, 205), blend: 'multiply' }]).modulate({ saturation: 0.9 }).webp({ quality: 86 }).toFile(path.join(OUT, 'rooms_diff.webp'));
console.log(fs.statSync(path.join(OUT, 'rooms_diff.webp')).size);
