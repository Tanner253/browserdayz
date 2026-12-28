// The page's half of scripts/crowd-check.ts: join, go to the row, and take its picture from both ends and close by.
const g = window.__game, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), at = new URLSearchParams(location.search).get('at').split(',').map(Number);
const t0 = performance.now(), when = {}, now = () => +((performance.now() - t0) / 1000).toFixed(1), first = (k) => (when[k] ??= now());
await g.join();
first('in');
for (let k = 0; k < 300 && !g.online; k++) await sleep(100);
if (!g.online) return 'NOT IN ' + JSON.stringify(g.net.refused ?? null);
if (g.paused) g.unpause();
// (how long after the page is let in each of them can be seen, has their clothes on and their gun in hand)
const watch = setInterval(() => { for (const r of g.remotes.values()) { if (r.id >= 100000) continue; if (r.ready && r.avatar.root.parent) first(r.id + ' body'); if (r.ready && !r.asked) { r.asked = 1; r.avatar.wardrobe.dressed().then(() => first(r.id + ' clothes')); } if (r.heldObj) first(r.id + ' gun'); } if (g.s.atmo) first('up'); }, 100);
g.hourHeld = 0.42;
const css = document.createElement('style'); css.textContent = '#hud{visibility:hidden!important}.gd-veil{display:none!important}'; document.head.append(css);
const { heightAt } = await import('/src/world/worldgen.ts'), p = g.player, up = (x, z) => heightAt(g.s.world.heights, x, z);
const look = async (n, x, z, tx, tz, wait = 1500) => { const y = up(x, z), yaw = Math.atan2(-(tx - x), -(tz - z)); p.spawn(x, y + 0.05, z, yaw); p.setFly(true); p.yaw = yaw; p.pitch = Math.atan2(up(tx, tz) + 1.0 - (y + 1.65), Math.hypot(tx - x, tz - z)); await sleep(wait); await shot(n); };
await look('all', at[0] + 9, at[1] + 5, at[0], at[1], 24000);
// (each where they are then, from in front and a little to the side)
for (const r of [...g.remotes.values()].filter((r) => r.id < 100000).sort((a, b) => a.id - b.id)) { const q = r.avatar.root.position, y = r.avatar.root.rotation.y, a = y + 0.45, d = 2.3; await look('p' + (r.id - 1), q.x - Math.sin(a) * d, q.z - Math.cos(a) * d, q.x, q.z, 260); }
await look('side', at[0] - 9, at[1] + 2, at[0], at[1]);
clearInterval(watch);
const seen = [...g.remotes.keys()].filter((id) => id < 100000).length;
return 'CROWD ' + JSON.stringify({ id: g.net.id, seen, when, weather: g.weather.kind, clockOff: +(g.weather.seconds - Date.now() / 1000).toFixed(2), errors: (window.T?.errors ?? []).slice(0, 5) });
