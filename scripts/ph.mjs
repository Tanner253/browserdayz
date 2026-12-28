// A model of Poly Haven's (CC0) fetched whole as a source for scripts/packs.mjs, without the whole asset run:
//   ASSETS_SRC=<...>/assets-src node scripts/ph.mjs <id>[=1k|2k|4k] ...      into <assets-src>/incoming/polyhaven/<id>/
// Then an entry in LOCAL_MODELS (scripts/assets.config.mjs; "The long tools" there are such), and packs.mjs.
// It prints what the site says of each: its true size in metres, its triangles, who made it.
import fs from 'node:fs/promises';
import path from 'node:path';

const SRC = process.env.ASSETS_SRC ?? path.resolve('assets-src'), API = 'https://api.polyhaven.com';
const get = async (url) => { const r = await fetch(url, { headers: { 'User-Agent': 'asset-pipeline/0.1' } }); if (!r.ok) throw new Error(`${r.status} ${url}`); return r; };
for (const arg of process.argv.slice(2)) {
  const [id, res = '2k'] = arg.split('='), dir = path.join(SRC, 'incoming/polyhaven', id);
  const [info, files] = await Promise.all([get(`${API}/info/${id}`).then((r) => r.json()), get(`${API}/files/${id}`).then((r) => r.json())]);
  const g = files.gltf[res].gltf, all = [[path.basename(g.url), g], ...Object.entries(g.include ?? {})];
  for (const [rel, f] of all) {
    const to = path.join(dir, rel);
    if ((await fs.stat(to).catch(() => null))?.size === f.size) continue;
    await fs.mkdir(path.dirname(to), { recursive: true });
    await fs.writeFile(to, Buffer.from(await (await get(f.url)).arrayBuffer()));
  }
  console.log(`${id}  ${path.basename(g.url)}  ${(info.dimensions ?? []).map((v) => (v / 1000).toFixed(3)).join(' x ')} m  ${info.polycount} polygons  by ${Object.keys(info.authors ?? {}).join(', ')}`);
}
