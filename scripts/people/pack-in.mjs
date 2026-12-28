// the skin's pieces to be laid out again, with how much bigger each is to be: work/pack-in.json for pack.py
import fs from 'node:fs'; import { person, islands, WORK } from './mesh.mjs'; const o = person('p0'), I = islands(o), k = [.74, 1.3, 1.2, 1.2, .7, .7], faces = [], uv = [], of = [];
I.slice(0, 6).forEach((l, i) => { for (const f of l) { faces.push(o.faces[f].v.length); of.push(f); for (const u of o.faces[f].uv) uv.push(u[0] * k[i] + i * 2, u[1] * k[i]); } });
fs.writeFileSync(WORK + 'pack-in.json', JSON.stringify({ faces, uv, of }));
