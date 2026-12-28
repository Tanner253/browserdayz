// A note pinned to what you see, for whoever mends it: F9, type what is wrong, Enter. For developers only, never in a player's build.
//   pins({ renderer })            is enough for a three.js page, WebGL or WebGPU: it finds the camera by itself
// Saved by the page's dev server (lib/pins.mjs) as a picture with its place written on it, and a file an agent can read: npm run pins.
// ?view=x,y,z,yaw,pitch,fov      opens exactly that view again, direction included. Every pin carries this address.
// A game that has its own idea of where the player is also gives:
//   view()          { x, y, z, yaw, pitch, fov } now (radians; yaw 0 looks along -z)      go(view, also)   put the player there
//   about()         { building: 'barn 12', hour: '14:20' }: facts worth writing down       also()   { hour: .6 }: what go() needs besides the place
//   opened(), closed()   while the note is typed (let go of the keys held)                 page     the address to come back to, if not this one
const N = ['x', 'y', 'z', 'yaw', 'pitch', 'fov'], css = 'position:fixed;z-index:2147483647;left:50%;transform:translateX(-50%);font:15px/1.4 system-ui,sans-serif;color:#fff;background:rgba(12,14,12,.92);border:1px solid #d9a93a;border-radius:6px;';

export function pins({ renderer = null, canvas = renderer?.domElement, view = null, go = null, about = () => ({}), also = () => ({}), opened = () => {}, closed = () => {}, page = null, save = '/pin', key = 'F9' } = {}) {
  let cam = null, held = null, box = null, mouse = null; globalThis.pinned = true;
  if (renderer && !(view && go)) {
    // the main camera is the one that sees farthest (a gun in the hand often has one of its own); a held view is put back before every draw
    const real = renderer.render;
    renderer.render = function (s, c, ...more) {
      if (c?.isPerspectiveCamera && !c.parent?.isCubeCamera && (!cam || c.far >= cam.far)) cam = c;
      if (held && c === cam) { c.position.set(held.x, held.y, held.z); c.rotation.order = 'YXZ'; c.rotation.set(held.pitch, held.yaw, 0); c.updateMatrixWorld(); if (held.fov && c.fov !== held.fov) { c.fov = held.fov; c.updateProjectionMatrix(); } }
      return real.call(this, s, c, ...more);
    };
  }
  view ??= () => { if (!cam) return null; const e = cam.matrixWorld.elements; return { x: e[12], y: e[13], z: e[14], yaw: Math.atan2(e[8], e[10]), pitch: Math.asin(Math.max(-1, Math.min(1, -e[9]))), fov: cam.fov }; };
  if (!go) { go = (v) => { held = v; }; for (const e of ['mousedown', 'wheel', 'touchstart']) addEventListener(e, () => { held = null; }, true); addEventListener('keydown', (e) => { if (e.code !== key && !box) held = null; }, true); }

  const address = (v, more) => {
    const u = new URL(page ?? location.href); u.hash = ''; for (const k of ['view', 'with', 'see', 'at']) u.searchParams.delete(k); const w = Object.entries(more).map(([k, x]) => `${k}:${x}`).join(';');
    return `${u.href}${u.search ? '&' : '?'}view=${N.map((k) => +(v[k] ?? 0).toFixed(k === 'yaw' || k === 'pitch' ? 4 : 2)).join(',')}${w ? `&with=${w}` : ''}`;
  };
  const say = (text, ms = 3500) => { const d = document.createElement('div'); d.style.cssText = css + 'bottom:24px;padding:8px 16px;pointer-events:none'; d.textContent = text; document.body.append(d); setTimeout(() => d.remove(), ms); };

  // The picture is read right after the game has drawn: a canvas is empty again once the browser has shown it.
  const picture = async () => {
    const w = Math.min(1920, canvas.width), h = Math.round(canvas.height * w / canvas.width), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = w; c.height = h;
    for (let i = 0; i < 30; i++) { await new Promise((r) => requestAnimationFrame(r)); x.drawImage(canvas, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data; for (let k = 0; k < d.length; k += 4004) if (d[k] | d[k + 1] | d[k + 2]) return { c, x }; }
    return { c, x };
  };
  const stamp = ({ c, x }, lines, note, at) => {
    const s = c.width / 1280, wrap = (t, max) => { const out = ['']; for (const w of t.split(/\s+/)) { const next = out.at(-1) ? `${out.at(-1)} ${w}` : w; if (x.measureText(next).width > max && out.at(-1)) out.push(w); else out[out.length - 1] = next; } return out; };
    const block = (rows, px, y0, up) => { x.font = `${px}px system-ui,sans-serif`; const all = rows.flatMap((r) => wrap(r, c.width - 40 * s)), lh = px * 1.35, w = Math.max(...all.map((r) => x.measureText(r).width)) + 20 * s, h = all.length * lh + 10 * s, y = up ? y0 - h : y0; x.fillStyle = 'rgba(8,10,8,.78)'; x.fillRect(0, y, w, h); x.fillStyle = '#fff'; x.textBaseline = 'top'; all.forEach((r, i) => x.fillText(r, 10 * s, y + 6 * s + i * lh)); };
    x.lineWidth = 3 * s; for (const [colour, r] of [['#000', 27], ['#ffb400', 24]]) { x.strokeStyle = colour; x.beginPath(); x.arc(at[0] * c.width, at[1] * c.height, r * s, 0, 7); x.stroke(); }
    block(lines, 13 * s, 0, false); if (note) block([note], 22 * s, c.height, true);
    return new Promise((r) => c.toBlob(r, 'image/jpeg', .9));
  };

  const shut = () => { if (!box) return; box.remove(); box = null; canvas.focus?.(); closed(); };
  const open = async () => {
    const v = view(); if (!v) return say('Nothing drawn yet, so there is no view to pin');
    const more = also(), facts = Object.entries(about()).filter(([, t]) => t !== null && t !== undefined && t !== ''), url = address(v, more), r = canvas.getBoundingClientRect(), locked = !!document.pointerLockElement || !mouse, at = locked ? [.5, .5] : [(mouse[0] - r.left) / r.width, (mouse[1] - r.top) / r.height].map((n) => Math.max(0, Math.min(1, n)));
    const shot = picture(), size = [Math.round(r.width), Math.round(r.height)], when = new Date(); opened();
    box = document.createElement('div'); box.style.cssText = css + 'bottom:18%;width:min(640px,86vw);padding:12px 14px';
    box.innerHTML = '<div style="margin-bottom:8px">What is wrong here? <span style="opacity:.65">Enter saves, F9 closes</span></div><input maxlength="600" autocomplete="off" style="box-sizing:border-box;width:100%;font:16px system-ui,sans-serif;padding:8px 10px;color:#fff;background:#1c201c;border:1px solid #555;border-radius:4px;outline:none">';
    const input = box.querySelector('input'); document.body.append(box); input.focus();
    // (what is typed is not the game's keys; a key let go of still is, or the player would walk on)
    for (const e of ['keydown', 'keypress']) input.addEventListener(e, (k) => k.stopPropagation());
    input.addEventListener('keydown', async (k) => {
      if (k.code === 'Escape' || k.code === key) { k.preventDefault(); return shut(); } if (k.code !== 'Enter' && k.code !== 'NumpadEnter') return; k.preventDefault(); const note = input.value.trim(); shut();
      const deg = (a) => `${Math.round(a * 180 / Math.PI)}°`, lines = [`x ${v.x.toFixed(2)}  y ${v.y.toFixed(2)}  z ${v.z.toFixed(2)}   heading ${deg(v.yaw)}  tilt ${deg(v.pitch)}  view ${Math.round(v.fov)}°   ${when.toLocaleString('sv')}`, ...(facts.length ? [facts.map(([k, t]) => `${k}: ${t}`).join('   ')] : []), url];
      const pin = { note, when: when.toISOString(), view: v, also: more, about: Object.fromEntries(facts), mark: at, size, page: globalThis.DEV?.page, url };
      const send = async (to, body) => { const a = await fetch(to, { method: 'POST', body }); if (!a.ok) throw new Error(`${a.status}`); return a.json(); };
      let kept = null; try { kept = await send(save, JSON.stringify(pin)); } catch { /* no dev server: the picture carries everything */ }
      const pic = await stamp(await shot, kept ? [`Pin ${kept.n}   code ${kept.commit}`, ...lines] : lines, note, at);
      try { if (!kept) throw 0; await send(`${save}?n=${kept.n}`, pic); say(`Pinned as number ${kept.n}`); }
      catch { const a = document.createElement('a'); a.href = URL.createObjectURL(pic); a.download = `pin-${when.toISOString().replace(/\D/g, '').slice(0, 14)}.jpg`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); say('No dev server to keep it: the picture is in your downloads'); }
    });
  };
  addEventListener('mousemove', (e) => { mouse = [e.clientX, e.clientY]; }, { capture: true, passive: true });
  addEventListener('keydown', (e) => { if (e.code !== key || e.repeat || box) return; e.preventDefault(); e.stopImmediatePropagation(); void open(); }, true);

  const q = new URLSearchParams(location.search), nums = q.get('view')?.split(',').map(Number);
  if (nums?.length >= 5 && nums.every(Number.isFinite)) go(Object.fromEntries(N.map((k, i) => [k, nums[i]])), Object.fromEntries((q.get('with') ?? '').split(';').filter(Boolean).map((s) => [s.slice(0, s.indexOf(':')), s.slice(s.indexOf(':') + 1)])));
  return { open, view, go, address: () => address(view(), also()) };
}
