// A copy of every model file for a computer, its pictures already at the size a computer cuts them to as it loads
// (DESK_CAP in src/core/assets.ts: 512 a side for colour, 256 for the rest, since 2026-10-25); and for a phone, of the
// things it draws far, at PHONE_FAR. Most of each file was pictures that were downloaded at up to 2048 and thrown away
// on arrival; the owner, on shrinking the files to match: "we should do this". (What a computer draws a size up when
// close, it fetches as the file itself: see `sharpen` there.)
//
// The pixels are the game's own: each picture is unpacked and cut by Chrome with the very calls the game makes
// (`shrink` in assets.ts), read back off a WebGL texture, stored lossless (webp, colour under clear pixels kept), and
// unpacked again and compared before it is written. Shapes, movements and every other byte of the file are copied
// as they lie. A phone, the icon tool and the server go on using the files themselves.
//
// Each copy is named by the version of the file it was made from (the sha1 the build puts in assets/versions.json),
// so a model that is changed and not run through this again is loaded whole, never with an old copy.
//
//   node scripts/lean.mjs [--force]      after a model is brought in or changed (packs.mjs, tier-now.mjs, lods.mjs)
//   node scripts/lean.mjs uaz_469 [...]  those models alone (and their lighter copies): seconds, where the whole set is minutes
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import WebSocket from 'ws';
import { readGlb, rebuild } from './glb-pictures.mjs';

/** DESK_CAP and PHONE_FAR in src/core/assets.ts, which looks for the copies under these names: out of step, the game loads the files whole */
const DESK = { colour: 512, other: 256 };
const FAR = { colour: 256, other: 128 };
const ROOT = path.resolve('public/assets');
const dirOf = (cap) => path.join(ROOT, 'lean', `${cap.colour}-${cap.other}`);
const OUTS = [dirOf(DESK), dirOf(FAR)];
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
/** what a phone draws far (`far` in assets.ts): the manifest's models and their lighter copies */
const phoneFar = new Set(Object.values(manifest.models).flatMap((e) => [e.url, ...e.lods.map((l) => l.url)]));
const force = process.argv.includes('--force');
const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
/** is this file one of those named: the model itself, or its lighter copy (`<id>_lod1`), by whatever version */
const wanted = (file) => !only.length || only.includes(path.basename(file).split('.')[0].replace(/_lod\d+$/, ''));

/** the version the build gives a file (vite.config.ts, assetVersions) */
const version = (bytes) => createHash('sha1').update(bytes).digest('hex').slice(0, 10);

/**
 * Which pictures a computer cuts, and to what: those three puts in the slots `shrink` is run on (map and emissiveMap
 * as colour; normal, roughness, metalness and occlusion as the rest). A picture only another slot uses (an
 * extension's) is left whole, as the game leaves it. Null: a file this does not copy (and the game loads whole).
 */
function cuts(json, cap) {
  if ((json.scenes?.length ?? 1) > 1) return null;
  const source = (ti) => {
    const t = json.textures?.[ti];
    return t?.extensions?.KHR_texture_basisu ? -1 : (t?.extensions?.EXT_texture_webp?.source ?? t?.source);
  };
  const kind = new Map();
  for (const m of json.materials ?? []) {
    for (const [info, k] of [[m.pbrMetallicRoughness?.baseColorTexture, 'colour'], [m.emissiveTexture, 'colour'], [m.normalTexture, 'other'], [m.occlusionTexture, 'other'], [m.pbrMetallicRoughness?.metallicRoughnessTexture, 'other']]) {
      if (!info) continue;
      const i = source(info.index);
      if (i === -1) return null;
      if (i === undefined) continue;
      // (the game caps a picture by the first slot it meets it in: one that is both would depend on that order)
      if (kind.has(i) && kind.get(i) !== k) return null;
      kind.set(i, k);
    }
  }
  const out = new Map();
  for (const [i, k] of kind) {
    const img = json.images?.[i];
    if (img?.bufferView === undefined) return null;
    out.set(i, cap[k]);
  }
  return out;
}

// ------------------------------------------------------------------ Chrome, to cut the pictures as the game does

/** run in the page: `cut` is the game's own unpacking (three's ImageBitmapLoader) and `shrink`; `back` unpacks a copy to check it */
const PAGE = `
const gl = new OffscreenCanvas(1, 1).getContext('webgl2');
const pixels = (bmp) => {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  const out = new Uint8Array(bmp.width * bmp.height * 4);
  gl.readPixels(0, 0, bmp.width, bmp.height, gl.RGBA, gl.UNSIGNED_BYTE, out);
  gl.deleteFramebuffer(fb);
  gl.deleteTexture(t);
  let s = '';
  for (let k = 0; k < out.length; k += 0x8000) s += String.fromCharCode.apply(null, out.subarray(k, k + 0x8000));
  return btoa(s);
};
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const unpack = (b64, mime) => createImageBitmap(new Blob([bytes(b64)], { type: mime }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
window.cut = async (b64, mime, cap) => {
  const img = await unpack(b64, mime);
  const w = img.width, h = img.height;
  if (Math.max(w, h) <= cap) return null;
  const k = cap / Math.max(w, h);
  const sw = Math.max(1, Math.round(w * k)), sh = Math.max(1, Math.round(h * k));
  const small = await createImageBitmap(img, { resizeWidth: sw, resizeHeight: sh, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  img.close();
  if (small.width !== sw || small.height !== sh) throw new Error('not resized');
  const raw = pixels(small);
  small.close();
  return { w: sw, h: sh, raw };
};
window.back = async (b64, mime) => {
  const img = await unpack(b64, mime);
  const raw = pixels(img);
  img.close();
  return raw;
};
`;

async function chrome() {
  const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => fs.existsSync(p));
  if (!exe) throw new Error('no Chrome found');
  const port = 9300 + Math.floor(Math.random() * 60);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'zona-lean-'));
  // (drawn by the processor: nothing is asked of the graphics card, and the pictures are cut on the processor either way)
  const proc = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: 'ignore' });
  let target;
  for (let k = 0; k < 80 && !target; k++) {
    await new Promise((r) => setTimeout(r, 250));
    try {
      target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
    } catch { /* not up yet */ }
  }
  if (!target) throw new Error('Chrome did not come up');
  const ws = new WebSocket(target.webSocketDebuggerUrl, { maxPayload: 1024 * 1024 * 1024 });
  await new Promise((r) => ws.once('open', r));
  let seq = 0;
  const waiting = new Map();
  ws.on('message', (raw) => {
    const m = JSON.parse(raw);
    const w = waiting.get(m.id);
    if (!w) return;
    waiting.delete(m.id);
    if (m.error) w[1](new Error(m.error.message));
    else if (m.result.exceptionDetails) w[1](new Error(m.result.exceptionDetails.exception?.description ?? m.result.exceptionDetails.text));
    else w[0](m.result.result.value);
  });
  const call = (expression) => new Promise((res, rej) => {
    const id = ++seq;
    waiting.set(id, [res, rej]);
    ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
  });
  await call(PAGE);
  return {
    cut: (bytes, mime, cap) => call(`cut(${JSON.stringify(bytes.toString('base64'))}, ${JSON.stringify(mime)}, ${cap})`),
    back: (bytes, mime) => call(`back(${JSON.stringify(bytes.toString('base64'))}, ${JSON.stringify(mime)})`),
    async close() {
      ws.close();
      proc.kill();
      for (let k = 0; k < 20; k++) {
        try {
          fs.rmSync(profile, { recursive: true, force: true });
          break;
        } catch {
          await new Promise((r) => setTimeout(r, 250));
        }
      }
    },
  };
}

// ------------------------------------------------------------------ every model file a computer loads

const files = [];
const walk = (dir) => {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, f.name);
    if (f.isDirectory()) {
      // (the copies as they came, which only the icon tool loads; and these copies themselves)
      if (f.name !== 'hi' && file !== path.join(ROOT, 'lean')) walk(file);
    } else if (f.name.endsWith('.glb')) files.push(file);
  }
};
walk(ROOT);
if (only.length) files.splice(0, files.length, ...files.filter(wanted));
for (const out of OUTS) fs.mkdirSync(out, { recursive: true });

const page = await chrome();
const made = new Set();
let was = 0, now = 0, copied = 0, skipped = 0, whole = 0;
try {
  for (const file of files) {
    const rel = path.relative(ROOT, file).split(path.sep).join('/');
    const bytes = fs.readFileSync(file);
    const name = `${rel.slice(0, -4)}.${version(bytes)}.glb`;
    const url = `assets/${rel}`;
    // (every file at DESK; and at FAR as well what a phone draws far)
    for (const cap of phoneFar.has(url) ? [DESK, FAR] : [DESK]) {
      const dest = path.join(dirOf(cap), name);
      const { json, bin } = readGlb(bytes);
      const caps = cuts(json, cap);
      if (!caps) {
        console.log(`  ${rel}: left whole (a picture used two ways, or not in the file)`);
        skipped++;
        continue;
      }
      // (made already from this very file)
      if (!force && fs.existsSync(dest) && fs.statSync(dest).size < bytes.length) {
        made.add(path.resolve(dest));
        was += bytes.length;
        now += fs.statSync(dest).size;
        continue;
      }
      const replaced = new Map();
      for (const [i, cap] of caps) {
        const img = json.images[i];
        const view = json.bufferViews[img.bufferView];
        const own = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
        const small = await page.cut(own, img.mimeType, cap);
        if (!small) continue;
        const raw = Buffer.from(small.raw, 'base64');
        const webp = await sharp(raw, { raw: { width: small.w, height: small.h, channels: 4 } }).webp({ lossless: true, exact: true, effort: 6 }).toBuffer();
        // (unpacked again as the game unpacks it: the very pixels, or nothing is written)
        if ((await page.back(webp, 'image/webp')) !== small.raw) throw new Error(`${rel}: picture ${i} did not come back the same`);
        // (lossless can outweigh the file's own lossy picture: then the picture stays as it came, and is cut on arrival as before)
        if (webp.length >= own.length) continue;
        replaced.set(view, webp);
        img.mimeType = 'image/webp';
      }
      if (!replaced.size) {
        whole++;
        continue;
      }
      const out = rebuild(json, bin, replaced);
      if (out.length >= bytes.length) {
        whole++;
        continue;
      }
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, out);
      made.add(path.resolve(dest));
      was += bytes.length;
      now += out.length;
      copied++;
      console.log(`  ${rel}: ${(bytes.length / 1048576).toFixed(2)} -> ${(out.length / 1048576).toFixed(2)} MB`);
    }
  }
} finally {
  await page.close();
}

// (copies of files that have since changed or gone)
let stale = 0;
const sweep = (dir) => {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, f.name);
    if (f.isDirectory()) sweep(file);
    else if (wanted(file) && !made.has(path.resolve(file))) {
      fs.rmSync(file);
      stale++;
    }
  }
};
for (const out of OUTS) sweep(out);
console.log(`${made.size} copies (${copied} made now, ${stale} old ones taken away), ${whole} files small enough as they are, ${skipped} left whole: ${(was / 1048576).toFixed(1)} -> ${(now / 1048576).toFixed(1)} MB`);
