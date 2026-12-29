// A note pinned to what is seen, by anybody who plays (the owner, 2026-12-28: "can you port the f9 functionality to the live
// server so other people can submit as well?"). F9, what is wrong in a few words, Enter: the server is sent the words, the place
// and the way looked, and the picture with those written on it (server/feedback.ts, server/notes.ts); an admin reads it in the
// panel, under Reports, and hands it on to whoever mends it. Loaded when first pressed.
// The picture is the game's own and nothing over it: no chat, no names. Where it was taken is not told to who took it: the game
// says nobody's place to them.
// On the owner's own copy it goes into progress/pins as well, which `node scripts/pins.mjs` reads.
import './feedback.css';
import { remoteServer, playerName } from '../net/client';
import { FEEDBACK } from '../sim/feedback';
import type { Game } from '../game/game';
import { spotOf, viewUrl } from '../game/spot';
import { tr } from '../i18n';

const HOME = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
let box: HTMLElement | null = null;

/** the game's picture: read right after it has drawn, as a canvas is empty again once the browser has shown it */
async function picture(from: HTMLCanvasElement) {
  const w = Math.min(1280, from.width), h = Math.round((from.height * w) / from.width), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true })!;
  c.width = w;
  c.height = h;
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => requestAnimationFrame(r));
    x.drawImage(from, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data;
    for (let k = 0; k < d.length; k += 4004) if (d[k] | d[k + 1] | d[k + 2]) return c;
  }
  return c;
}

/** the facts written over the top of the picture, the words along its foot, and a ring where the player looked */
function stamped(shot: HTMLCanvasElement, lines: string[], note: string) {
  const c = document.createElement('canvas'), x = c.getContext('2d')!, s = shot.width / 1280;
  c.width = shot.width;
  c.height = shot.height;
  x.drawImage(shot, 0, 0);
  const wrap = (text: string) => text.split(/\s+/).reduce((rows, w) => {
    const next = rows.at(-1) ? `${rows.at(-1)} ${w}` : w;
    if (x.measureText(next).width > c.width - 40 * s && rows.at(-1)) rows.push(w);
    else rows[rows.length - 1] = next;
    return rows;
  }, ['']);
  const block = (rows: string[], px: number, foot: boolean) => {
    x.font = `${px}px system-ui, sans-serif`;
    const all = rows.flatMap(wrap), lh = px * 1.35, h = all.length * lh + 10 * s, y = foot ? c.height - h : 0;
    x.fillStyle = 'rgba(8, 10, 8, 0.78)';
    x.fillRect(0, y, Math.max(...all.map((r) => x.measureText(r).width)) + 20 * s, h);
    x.fillStyle = '#fff';
    all.forEach((r, i) => x.fillText(r, 10 * s, y + 5 * s + lh * (i + 0.78)));
  };
  x.lineWidth = 3 * s;
  for (const [colour, r] of [['#000', 27], ['#ffb400', 24]] as const) {
    x.strokeStyle = colour;
    x.beginPath();
    x.arc(c.width / 2, c.height / 2, r * s, 0, 7);
    x.stroke();
  }
  block(lines, 13 * s, false);
  block([note], 22 * s, true);
  return c;
}

const jpeg = (c: HTMLCanvasElement, q: number) => new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', q));

export async function openNote(game: Game) {
  if (box) return;
  const canvas = game.s.r.renderer.domElement, spot = spotOf(game), when = new Date(), shot = picture(canvas);
  box = document.createElement('div');
  box.id = 'note';
  box.setAttribute('role', 'dialog');
  box.innerHTML = `<div class="note-pic"></div><div class="note-in"><b>${tr('What is wrong here?')}</b>
    <input maxlength="600" autocomplete="off" enterkeyhint="send">
    <small>${tr('The dev gets this picture, where you stand and your graphics settings with it.')}</small></div>
    <button type="button" class="say-go">${tr('Send')}</button>`;
  const input = box.querySelector('input')!, small = box.querySelector('small')!, go = box.querySelector('button')!;
  document.body.append(box);
  // (as while typing in the chat: the character stands still, the gun is quiet and the mouse is let go, src/game/game/frame.ts)
  game.input.releaseAll();
  const mine = !game.hud.chatOpen;
  game.hud.chatOpen = true;
  const shut = () => {
    box?.remove();
    box = null;
    if (mine) game.hud.chatOpen = false;
  };
  input.focus();
  void shot.then((c) => box?.querySelector('.note-pic')?.append(c));

  const send = async () => {
    const text = input.value.trim();
    if (text.length < 3) return void (small.textContent = tr('Write a few words first.'));
    go.disabled = true;
    const { view: v, also, about } = spot, deg = (a: number) => `${Math.round((a * 180) / Math.PI)}°`, facts = Object.entries(about).filter(([, t]) => t);
    const lines = [`x ${v.x.toFixed(2)}  y ${v.y.toFixed(2)}  z ${v.z.toFixed(2)}   heading ${deg(v.yaw)}  tilt ${deg(v.pitch)}  view ${Math.round(v.fov)}°   ${when.toLocaleString('sv')}`, facts.map(([k, t]) => `${k}: ${t}`).join('   ')];
    const pic = stamped(await shot, [`${playerName() || 'Somebody'}   ${lines[0]}`, lines[1]], text);
    let jpg = await jpeg(pic, 0.84);
    for (const q of [0.7, 0.5, 0.3]) if (jpg && jpg.size > FEEDBACK.pic) jpg = await jpeg(pic, q);
    const pin = { when: when.toISOString(), view: v, also, about: Object.fromEntries(facts), mark: [0.5, 0.5], size: [canvas.clientWidth, canvas.clientHeight] };
    const post = async (to: string, body: BodyInit) => (await (await fetch(to, { method: 'POST', body, signal: AbortSignal.timeout(20_000) })).json()) as { ok?: boolean; why?: string; pic?: string; n?: number };
    let why = 'It could not be sent. Try again in a minute.', said = 'Sent to the dev. Thank you.';
    try {
      const at = `${remoteServer() ?? ''}/feedback`, r = await post(at, JSON.stringify({ kind: FEEDBACK.kinds[0], text, name: playerName(), on: `${innerWidth}x${innerHeight} at ${devicePixelRatio} · ${navigator.userAgent}`.slice(0, 240), pin }));
      if (!r.ok) throw (why = r.why ?? why);
      // (the words are what matters: they are in, whatever becomes of the picture)
      if (r.pic && jpg) await post(`${at}/pic?id=${r.pic}`, jpg).catch(() => {});
      if (HOME) {
        const kept = await post('/pin', JSON.stringify({ note: text, ...pin, url: viewUrl(spot) })).catch(() => null);
        if (kept?.n && jpg) await post(`/pin?n=${kept.n}`, jpg).catch(() => {});
        if (kept?.n) said = `Sent, and pinned as number ${kept.n}.`;
      }
      shut();
      game.hud.note(tr(said), 'info');
    } catch {
      small.textContent = tr(why);
      small.classList.add('bad');
      go.disabled = false;
    }
  };
  go.onclick = () => void send();
  // (what is typed here is not the game's keys; a key let go of still is, or the player would walk on)
  for (const k of ['keydown', 'keypress'] as const) input.addEventListener(k, (e) => {
    e.stopPropagation();
    if (k !== 'keydown') return;
    const code = (e as KeyboardEvent).code;
    if (code === 'Escape' || code === 'F9') shut();
    else if (code === 'Enter' || code === 'NumpadEnter') void send();
    else return;
    e.preventDefault();
  });
}
