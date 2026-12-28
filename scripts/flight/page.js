// The flight itself, in the page (scripts/flight.mjs): window.F, once the game is up and handed over as __flight.
window.F = (() => {
  const g = window.__flight, S = window.__sent, R = g.s.r.renderer, P = g.player, W = g.s.world, perf = g.perf;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), next = () => new Promise((r) => requestAnimationFrame(r));

  // ---- every frame, into one block of numbers made beforehand: a list that grew would be collecting its own garbage
  const COLS = ['stamp', 'at', 'ms', 'logic', 'submit', 'card', 'leg', 'x', 'y', 'z', 'draws', 'tris', 'shaders', 'tex', 'texB', 'buf', 'bufB', 'links', 'heap'], C = COLS.length;
  const rows = new Float64Array(C * 260000), legs = [], made = [];
  let n = 0, leg = -1, move = null, tex = 0, texB = 0, buf = 0, bufB = 0, link = 0, progs = 0;
  const real = g.frame;
  g.frame = function (stamp) {
    move?.(stamp);
    const slot = perf.i, a = performance.now();
    perf.gpu[slot] = 0;
    real.call(g, stamp);
    const ms = performance.now() - a, list = R.info.programs;
    if (leg >= 0 && n < 260000) {
      const o = n * C, p = P.pos, i = R.info.render;
      rows[o] = stamp; rows[o + 1] = a; rows[o + 2] = ms; rows[o + 3] = perf.logic[slot]; rows[o + 4] = perf.submit[slot]; rows[o + 5] = slot; rows[o + 6] = leg;
      rows[o + 7] = p.x; rows[o + 8] = p.y; rows[o + 9] = p.z; rows[o + 10] = i.calls; rows[o + 11] = i.triangles; rows[o + 12] = Math.max(0, list.length - progs);
      rows[o + 13] = S.tex - tex; rows[o + 14] = S.texB - texB; rows[o + 15] = S.buf - buf; rows[o + 16] = S.bufB - bufB; rows[o + 17] = S.link - link; rows[o + 18] = performance.memory.usedJSHeapSize;
      for (let k = progs; k < list.length; k++) made.push([stamp, list[k]]);
      n++;
      // (the card's own time for a frame is known some frames later)
      if (n > 40) { const q = (n - 41) * C + 5; rows[q] = perf.gpu[rows[q]]; }
    }
    tex = S.tex; texB = S.texB; buf = S.buf; bufB = S.bufB; link = S.link; progs = list.length;
  };
  const begin = (name) => { legs.push(name); leg = legs.length - 1; };
  /** (a leg ends: the forty frames the card has yet to answer for waited for, and filled in) */
  const stop = async () => {
    leg = -1;
    const from = Math.max(0, n - 40), slots = Array.from({ length: n - from }, (_, k) => rows[(from + k) * C + 5]);
    for (let k = 0; k < 8; k++) await next();
    slots.forEach((s, k) => (rows[(from + k) * C + 5] = perf.gpu[s]));
    // (and so that the next leg's fortieth frame does not fill them in again, they are stepped over)
    pad();
  };
  const pad = () => { for (let k = 0; k < 40; k++) { rows.fill(0, n * C, (n + 1) * C); rows[n * C + 6] = -1; n++; } };

  /** the ground at a place: the net is two metres a square, from the map's corner */
  const NX = 2305, NZ = 769, H = W.surface;
  const ground = (x, z) => {
    const u = Math.min(NX - 1.001, Math.max(0, (x + 3840) / 2)), v = Math.min(NZ - 1.001, Math.max(0, (z + 768) / 2)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * NX + i;
    return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + NX] * (1 - a) + H[k + NX + 1] * a) * b;
  };
  /** a line of [x, z] told off every `step` metres, its corners rounded over `round` metres */
  const even = (pts, step, round) => {
    const out = [[...pts[0]]];
    let left = step;
    for (let i = 1; i < pts.length; i++) {
      let [x, z] = pts[i - 1];
      const [ex, ez] = pts[i];
      for (let d = Math.hypot(ex - x, ez - z); d >= left; d = Math.hypot(ex - x, ez - z)) { x += ((ex - x) / d) * left; z += ((ez - z) / d) * left; out.push([x, z]); left = step; }
      left -= Math.hypot(ex - x, ez - z);
    }
    const r = Math.round(round / step), sx = [0], sz = [0];
    for (const [x, z] of out) { sx.push(sx.at(-1) + x); sz.push(sz.at(-1) + z); }
    return out.map((_, i) => { const k = Math.min(r, i, out.length - 1 - i), a = i - k, b = i + k + 1; return [(sx[b] - sx[a]) / (b - a), (sz[b] - sz[a]) / (b - a)]; });
  };
  const along = (line, step, d) => { const f = Math.min(line.length - 1.001, d / step), i = Math.floor(f), t = f - i, a = line[i], b = line[i + 1]; return a.map((v, k) => v + (b[k] - v) * t); };

  // ---------------------------------------------------------------- over the whole map

  const FLY = { speed: 45, over: 55, step: 4 };
  /** lanes 310 m apart from end to end of the map, there and back, joined by half circles; its height the highest ground near ahead and `over` */
  const lanes = (short) => {
    const pts = [], zs = short ? [-310, 0] : [-620, -310, 0, 310, 620], A = short ? -500 : -3685, B = short ? 300 : 615;
    zs.forEach((z, i) => {
      const [a, b, side] = i % 2 ? [B, A, -1] : [A, B, 1];
      pts.push([a, z], [b, z]);
      if (i < zs.length - 1) for (let k = 1; k < 12; k++) { const t = -Math.PI / 2 + (k / 12) * Math.PI; pts.push([b + side * Math.cos(t) * 125, z + 155 + Math.sin(t) * 155]); }
    });
    const line = even(pts, FLY.step, 40), raw = line.map(([x, z]) => Math.max(ground(x, z), ground(x + 14, z), ground(x - 14, z), ground(x, z + 14), ground(x, z - 14)));
    const high = raw.map((_, i) => { let m = -99; for (let k = Math.max(0, i - 15); k <= Math.min(raw.length - 1, i + 22); k++) m = Math.max(m, raw[k]); return m; });
    return line.map(([x, z], i) => { let s = 0, c = 0; for (let k = Math.max(0, i - 20); k <= Math.min(high.length - 1, i + 20); k++) { s += high[k]; c++; } return [x, s / c + FLY.over, z]; });
  };
  const path = { fly: [], low: [] };
  const flight = async (short) => {
    const line = lanes(short), heli = [...g.garage.jeeps.values()].find((j) => j.kind === 2);
    if (!heli) throw new Error('no helicopter on the map');
    path.fly = line.filter((_, i) => i % 6 === 0).map(([x, , z]) => [Math.round(x), Math.round(z)]);
    const put = (d) => {
      const [x, y, z] = along(line, FLY.step, d), [ax, ay, az] = along(line, FLY.step, d + 6), l = Math.hypot(ax - x, az - z) || 1;
      const yaw = Math.atan2(-(ax - x), -(az - z)) / 2, nose = -0.09, v = FLY.speed;
      heli.fuel = 100;
      heli.place([x, y, z, Math.cos(yaw) * Math.sin(nose), Math.sin(yaw) * Math.cos(nose), -Math.sin(yaw) * Math.sin(nose), Math.cos(yaw) * Math.cos(nose), ((ax - x) / l) * v, ((ay - y) / l) * v, ((az - z) / l) * v, 0, 1]);
    };
    put(0);
    P.spawn(line[0][0], line[0][1], line[0][2], 0);
    g.garage.use(heli);
    if (!g.garage.ride) throw new Error('no seat in the helicopter');
    move = () => put(0);
    await wait(6000);
    begin('flight');
    let t0 = 0, over;
    const done = new Promise((r) => (over = r)), long = (line.length - 1) * FLY.step;
    move = (stamp) => { t0 ||= stamp; const d = ((stamp - t0) / 1000) * FLY.speed; put(Math.min(d, long)); if (d >= long) over(); };
    await done;
    await stop();
    move = null;
    g.garage.out();
    return Math.round(long);
  };

  // ---------------------------------------------------------------- through every place, on foot's height at a jeep's pace

  const PACE = 14;
  /** its longest stretch of road through or past a place; a straight line over it where there is none */
  const road = (p) => {
    const reach = Math.max(110, Math.min(200, p.r + 70));
    let best = null;
    for (const { points } of [W.road, ...W.roads]) {
      for (let i = 0, run = [], near = 1e9; i <= points.length; i += 3) {
        const x = points[i], z = points[i + 2], d = i < points.length ? Math.hypot(x - p.x, z - p.z) : 1e9;
        if (d < reach) { run.push([x, z]); near = Math.min(near, d); continue; }
        if (run.length > 1) { let l = 0; for (let k = 1; k < run.length; k++) l += Math.hypot(run[k][0] - run[k - 1][0], run[k][1] - run[k - 1][1]); const worth = l - near; if (near < Math.max(45, p.r * 0.7) && l > 90 && (!best || worth > best.worth)) best = { worth, run }; }
        run = []; near = 1e9;
      }
    }
    return best?.run ?? [[p.x - reach, p.z], [p.x + reach, p.z]];
  };
  const low = async (places) => {
    for (const p of places) {
      const line = even(road(p), 1, 5), long = line.length - 1;
      path.low.push(line.filter((_, i) => i % 12 === 0).map(([x, z]) => [Math.round(x), Math.round(z)]));
      const put = (d, look) => { const [x, z] = along(line, 1, d), [ax, az] = along(line, 1, d + 6); P.spawn(x, ground(x, z) + 0.05, z, Math.atan2(-(ax - x), -(az - z)) + look); };
      move = () => put(0, 0);
      await wait(3000);
      // (along it, looking to one side and the other as one does)
      for (const k of ['KeyW', 'ShiftLeft']) g.input.simulate(k, true);
      begin(p.name);
      let t0 = 0, over;
      const done = new Promise((r) => (over = r));
      move = (stamp) => { t0 ||= stamp; const t = (stamp - t0) / 1000; put(Math.min(t * PACE, long), 0.7 * Math.sin(t * 0.9)); if (t * PACE >= long) over(); };
      await done;
      for (const k of ['KeyW', 'ShiftLeft']) g.input.simulate(k, false);
      await stop();
      // (and stood at the point of it nearest the middle, once all the way round)
      const at = line.map(([x, z], i) => [Math.hypot(x - p.x, z - p.z), i]).sort((a, b) => a[0] - b[0])[0][1];
      move = () => put(at, 0);
      await wait(1200);
      begin(p.name);
      let u0 = 0, round;
      const turned = new Promise((r) => (round = r));
      move = (stamp) => { u0 ||= stamp; const t = (stamp - u0) / 5000; put(at, Math.min(t, 1) * Math.PI * 2); if (t >= 1) round(); };
      await turned;
      await stop();
    }
    move = null;
  };

  // ---------------------------------------------------------------- the rest

  /** (a moment of the page's own clock to be found again in the profile, by this function's name) */
  function flightMark() { const t = performance.now(); while (performance.now() - t < 15) Math.sqrt(t); return t; }
  const ready = async () => {
    await g.join();
    if (g.paused) g.unpause();
    g.hourHeld = 0.36;
    g.weather.hold('clear');
    P.god = g.powers.god = true;
    P.spawn(30, ground(30, 10) + 0.05, 10, 0);
    // (till all that is built behind the menu stands: what of it a player meets is the start's to say, load.mjs)
    const marked = (name) => performance.getEntriesByType('mark').some((m) => m.name === name);
    for (let i = 0; i < 1200 && !(marked('every gun built') && [...g.garage.jeeps.values()].some((j) => j.kind === 2)); i++) await wait(100);
    document.querySelector('.gd-x')?.click();
    await wait(6000);
    document.querySelector('.gd-x')?.click();
    return { started: g.started, paused: g.paused, gfx: g.gfx, size: [innerWidth, innerHeight], origin: performance.timeOrigin, places: W.pois.filter((p) => p.radius >= 20).map((p) => ({ name: p.name, x: p.x, z: p.z, r: p.radius })) };
  };
  /** what is painted with each shader made on the way, and the frames */
  const data = () => {
    const wears = (p) => { const out = new Set(); const look = (root) => root?.traverse?.((o) => { for (const m of [o.material].flat()) if (m && [...(R.properties.get(m).programs?.values() ?? [])].includes(p)) out.add(`${o.name || o.parent?.name || o.type}/${m.name || m.type}`); }); look(g.s.r.scene); look(g.s.r.vmScene); return [...out].slice(0, 3).join(', '); };
    const bytes = new Uint8Array(rows.buffer, 0, n * C * 8), CH = 0x8000; let b = '';
    for (let i = 0; i < bytes.length; i += CH) b += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    return { cols: COLS, legs, rows: btoa(b), made: made.map(([t, p]) => [t, p.name, wears(p)]), big: S.big, path };
  };

  /** the map from above, a dot of it two metres: its colours from the ground's own weights, its roads, its places' names; the key under it. As bare dots, for read.mjs to mark */
  const map = (places, key) => {
    const c = document.createElement('canvas'), x = c.getContext('2d'), h = W.heights, sp = W.splat, sand = W.sand;
    c.width = NX; c.height = NZ + 70;
    const img = x.createImageData(NX, NZ), D = img.data;
    const PAINT = [[92, 104, 66], [66, 78, 52], [112, 108, 102], [128, 118, 100]];
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const k = j * NX + i, o = k * 4, s = 0.72 + Math.max(-0.4, Math.min(0.5, (h[k] - h[Math.min(k + 1, h.length - 1)] + h[k] - h[Math.min(k + NX, h.length - 1)]) * 0.16));
      const w = sp[o] + sp[o + 1] + sp[o + 2] + sp[o + 3] || 1, dry = Math.min(1, (sand[o] + sand[o + 1] + sand[o + 2] + sand[o + 3]) / 255);
      for (let q = 0; q < 3; q++) { let v = 0; for (let e = 0; e < 4; e++) v += (PAINT[e][q] * sp[o + e]) / w; v = v * (1 - dry) + [168, 142, 100][q] * dry; if (h[k] < -16) v = [44, 66, 82][q]; D[o + q] = v * s * 0.8; }
      D[o + 3] = 255;
    }
    x.fillStyle = '#111'; x.fillRect(0, 0, c.width, c.height); x.putImageData(img, 0, 0);
    const X = (v) => (v + 3840) / 2, Z = (v) => (v + 768) / 2;
    x.strokeStyle = 'rgba(230,220,200,.45)'; x.lineWidth = 2;
    for (const { points: p } of [W.road, ...W.roads]) { x.beginPath(); for (let i = 0; i < p.length; i += 3) x.lineTo(X(p[i]), Z(p[i + 2])); x.stroke(); }
    x.strokeStyle = 'rgba(255,255,255,.16)'; x.lineWidth = 1;
    x.beginPath(); for (const [a, b] of path.fly) x.lineTo(X(a), Z(b)); x.stroke();
    x.textAlign = 'center'; x.lineWidth = 4; x.strokeStyle = 'rgba(0,0,0,.75)'; x.fillStyle = '#fff';
    for (const p of places) { x.font = `${p.r >= 50 ? 'bold 19' : '14'}px sans-serif`; for (const f of ['strokeText', 'fillText']) x[f](p.name, X(p.x), Z(p.z) - 12); }
    x.textAlign = 'left'; x.font = '18px sans-serif';
    let at = 14;
    for (const [name, colour] of key) { x.fillStyle = colour; x.beginPath(); x.arc(at + 8, NZ + 36, 8, 0, 7); x.fill(); x.fillStyle = '#ddd'; x.fillText(name, at + 22, NZ + 42); at += x.measureText(name).width + 48; }
    const all = x.getImageData(0, 0, c.width, c.height).data, CH = 0x8000; let b = '';
    for (let i = 0; i < all.length; i += CH) b += String.fromCharCode.apply(null, all.subarray(i, i + CH));
    return { w: c.width, h: c.height, dots: btoa(b) };
  };
  return { ready, flight, low, mark: flightMark, data, map };
})();
