// a person's mesh as export.py wrote it
import fs from 'node:fs'; export const WORK = 'assets-src/incoming/makehuman/work/';
export function person(p) {
  const j = JSON.parse(fs.readFileSync(`${WORK}${p}.json`)), b = fs.readFileSync(`${WORK}${p}.bin`), o = { ...j };
  for (const [k, q] of Object.entries(j.parts)) { const buf = b.buffer.slice(b.byteOffset + q.at, b.byteOffset + q.at + q.n * 4); o[k] = q.type === 'f' ? new Float32Array(buf) : new Uint32Array(buf); }
  o.faces = []; for (let f = 0, at = 0; f < o.fn.length; f++) { const n = o.fn[f], v = [], uv = []; for (let i = 0; i < n; i++, at++) { v.push(o.fv[at]); uv.push([o.fu[at * 2], o.fu[at * 2 + 1]]); } o.faces.push({ v, uv }); }
  o.w = []; for (let i = 0, at = 0; i < o.wn.length; i++) { const l = []; for (let k = 0; k < o.wn[i]; k++, at++) l.push([o.bones[o.wi[at]], o.ww[at]]); o.w.push(l); }
  o.P = (i) => [o.pos[i * 3], o.pos[i * 3 + 1], o.pos[i * 3 + 2]]; return o;
}
/** faces that hang together on the skin's flat picture */
export function islands(o) {
  const id = new Map(), par = []; const find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
  const key = (v, uv) => { const k = `${v}|${uv[0].toFixed(5)}|${uv[1].toFixed(5)}`; let n = id.get(k); if (n === undefined) id.set(k, (n = par.length)), par.push(n); return n; };
  const first = o.faces.map((f) => { const ks = f.v.map((v, i) => key(v, f.uv[i])); for (const k of ks) par[find(k)] = find(ks[0]); return ks[0]; });
  const by = new Map(); first.forEach((k, f) => { const r = find(k); if (!by.has(r)) by.set(r, []); by.get(r).push(f); }); return [...by.values()].sort((a, b) => b.length - a.length);
}
