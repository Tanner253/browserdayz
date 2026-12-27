// Every plan drawn from above, a floor at a time, for a person to judge: walls as they are cut at the height of a window's
// sill, doors with their swing, what stands where, the places for things, and every fault in red (scripts/plan-check.ts).
import sharp from 'sharp';
import { lines, type House } from './gather';
import { storeys, type Fault, type Walk } from './checks';

const S = 46, PAD = 26, HEAD = 34;
const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
const short = (id: string) => id.replace(/_0\d$|_worn|_frame|painted_wooden_|scandinavian_|metal_|wooden_|steel_|old_|electric_|_white/g, '').replace(/_/g, ' ');
const TINT: [RegExp, string][] = [[/bed/, '#9db4d8'], [/chair|stool|bench|sofa/, '#c9a77c'], [/table|desk|counter/, '#c08f58'], [/shel|rack|cabinet|locker|case|night/, '#a8845e'], [/stove|heater|forge/, '#c46a4a'], [/crate|box|barrel|Barrel|tyre/, '#9c9a72']];
const ROOMS = ['#f3efe2', '#e6efe4', '#e4ebf3', '#f3e7e4', '#efe6f2', '#f2f0d8', '#e2f0f0', '#eee9e0'];

/** one building: its floors side by side */
export function draw(h: House, w: Walk, faults: Fault[], title: string): { svg: string; w: number; h: number } {
  const ss = storeys(h), W = h.bp.w * S + PAD * 2, D = h.bp.d * S + PAD * 2, out: string[] = [];
  const X = (k: number, x: number) => k * W + PAD + (x + h.bp.w / 2) * S, Z = (z: number) => HEAD + PAD + (z + h.bp.d / 2) * S;
  const r = (k: number, x0: number, z0: number, x1: number, z1: number, fill: string, more = '') => `<rect x="${X(k, x0).toFixed(1)}" y="${Z(z0).toFixed(1)}" width="${((x1 - x0) * S).toFixed(1)}" height="${((z1 - z0) * S).toFixed(1)}" fill="${fill}" ${more}/>`;
  ss.forEach((s, k) => {
    // rooms, and where in them nobody can walk
    const f = w.floors[k], rm = w.rooms[k];
    for (let j = 0; j < w.nz; j++) for (let i = 0; i < w.nx; ) {
      const q = j * w.nx + i, a = rm[q] ? (f[q] === 1 ? '#f0b7a8' : ROOMS[rm[q] % ROOMS.length]) : '';
      let e = i + 1;
      while (e < w.nx && (rm[j * w.nx + e] ? (f[j * w.nx + e] === 1 ? '#f0b7a8' : ROOMS[rm[j * w.nx + e] % ROOMS.length]) : '') === a) e++;
      if (a) out.push(r(k, w.x0 + i * 0.1, w.z0 + j * 0.1, w.x0 + e * 0.1, w.z0 + j * 0.1 + 0.105, a));
      i = e;
    }
    for (const b of h.solids) if (b.square && !b.soft && b.lo[1] < s.y + 1.05 && b.hi[1] > s.y + 1.0) out.push(r(k, b.lo[0], b.lo[2], b.hi[0], b.hi[2], '#3d3a36'));
    // stairs
    if (h.bp.stairs && k < 2) { const t = h.bp.stairs, z0 = Math.min(t.foot, t.top), z1 = Math.max(t.foot, t.top); for (let q = 0; q <= 14; q++) { const z = z0 + ((z1 - z0) * q) / 14; out.push(`<line x1="${X(k, t.x0)}" x2="${X(k, t.x1)}" y1="${Z(z)}" y2="${Z(z)}" stroke="#7a6a50" stroke-width="1"/>`); } out.push(`<text x="${X(k, (t.x0 + t.x1) / 2)}" y="${Z(t.foot)}" font-size="11" text-anchor="middle" fill="#7a3010">foot</text>`); }
    for (const wl of h.bp.wells ?? []) out.push(r(k, wl.x0, Math.min(wl.land, wl.far), wl.x1, Math.max(wl.land, wl.far), 'none', 'stroke="#7a6a50" stroke-dasharray="4 3"'), `<text x="${X(k, (wl.x0 + wl.x1) / 2)}" y="${Z((wl.land + wl.far) / 2)}" font-size="12" text-anchor="middle" fill="#7a3010">stair</text>`);
    for (const l of lines(h.bp)) if (l.storey === k) for (const o of l.openings) {
      const a = Math.min(o.a, o.b), b = Math.max(o.a, o.b), c = o.kind === 'window' ? '#5aa7d6' : o.kind === 'grille' ? '#888' : o.kind === 'gap' ? '#f7d774' : '#f7f2e6';
      out.push(l.along === 'x' ? r(k, a, l.at - 0.1, b, l.at + 0.1, c, 'stroke="#222" stroke-width=".6"') : r(k, l.at - 0.1, a, l.at + 0.1, b, c, 'stroke="#222" stroke-width=".6"'));
    }
    for (const d of h.doors) if (Math.abs(d.at[1] - s.y) < 0.4) {
      const [ux, uz] = d.dir, e = [d.at[0] + ux * d.w, d.at[2] + uz * d.w];
      for (const n of [1, -1]) { const q = [d.at[0] - uz * d.w * n, d.at[2] + ux * d.w * n]; out.push(`<path d="M${X(k, e[0])} ${Z(e[1])} A${d.w * S} ${d.w * S} 0 0 ${n > 0 ? 1 : 0} ${X(k, q[0])} ${Z(q[1])}" fill="none" stroke="#b07b2c" stroke-width=".8" stroke-dasharray="3 3"/>`); }
    }
    for (const t of h.things) if (t.own && t.y > s.y - 0.2 && t.y < s.y + s.h - 0.05) {
      const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => `${X(k, t.c[0] + t.ax[0][0] * t.h[0] * u + t.ax[2][0] * t.h[2] * v).toFixed(1)},${Z(t.c[2] + t.ax[0][2] * t.h[0] * u + t.ax[2][2] * t.h[2] * v).toFixed(1)}`).join(' ');
      out.push(`<polygon points="${pts}" fill="${TINT.find(([q]) => q.test(t.id))?.[1] ?? '#b9b2a4'}" stroke="#4a4338" stroke-width=".8" opacity=".9"/>`);
      const fr = [t.c[0] + t.ax[2][0] * t.h[2] * 0.8, t.c[2] + t.ax[2][2] * t.h[2] * 0.8];
      out.push(`<circle cx="${X(k, fr[0])}" cy="${Z(fr[1])}" r="1.8" fill="#222"/>`, `<text x="${X(k, t.c[0])}" y="${Z(t.c[2]) + 3}" font-size="8" text-anchor="middle" fill="#111">${esc(short(t.id))}</text>`);
    }
    for (const q of h.loot) if (q.at[1] > s.y - 0.2 && q.at[1] < s.y + s.h && Math.abs(q.at[0]) < h.bp.w / 2 && Math.abs(q.at[2]) < h.bp.d / 2) out.push(`<circle cx="${X(k, q.at[0])}" cy="${Z(q.at[2])}" r="${q.floor ? 3.2 : 2.2}" fill="${q.floor ? '#2f8f3a' : '#7bcf6f'}" stroke="#fff" stroke-width=".5"/>`);
    for (const f2 of faults) if (f2.storey === k) out.push(`<circle cx="${X(k, f2.at[0])}" cy="${Z(f2.at[2])}" r="9" fill="none" stroke="#e02020" stroke-width="2.4"/>`);
    out.push(`<text x="${X(k, 0)}" y="${Z(h.bp.d / 2) + 18}" font-size="11" text-anchor="middle" fill="#555">${k === 0 ? 'front' : `floor ${k}`}</text>`);
  });
  out.push(`<text x="${PAD}" y="22" font-size="17" font-weight="700" fill="#1d1a16">${esc(title)}</text>`);
  return { svg: out.join('\n'), w: W * ss.length, h: D + HEAD };
}

/** the drawings laid out on sheets no wider than `wide` */
export async function sheets(list: { svg: string; w: number; h: number }[], out: string, wide = 2400, tall = 2600): Promise<string[]> {
  const pages: { x: number; y: number; s: string }[][] = [[]], size: [number, number][] = [];
  let x = 0, y = 0, row = 0, mw = 0;
  for (const d of list) {
    if (x && x + d.w > wide) { x = 0; y += row; row = 0; }
    if (y && y + d.h > tall) { size.push([mw, y + row]); pages.push([]); x = y = row = mw = 0; }
    pages[pages.length - 1].push({ x, y, s: d.svg });
    x += d.w; row = Math.max(row, d.h); mw = Math.max(mw, x);
  }
  size.push([mw, y + row]);
  const made: string[] = [];
  for (const [k, p] of pages.entries()) {
    const [W, H] = size[k].map(Math.ceil), file = out.replace(/(\.\w+)$/, `${pages.length > 1 ? `-${k + 1}` : ''}$1`);
    await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="Arial"><rect width="${W}" height="${H}" fill="#fff"/>${p.map((q) => `<g transform="translate(${q.x} ${q.y})">${q.s}</g>`).join('')}</svg>`)).jpeg({ quality: 88 }).toFile(file);
    made.push(file);
  }
  return made;
}
