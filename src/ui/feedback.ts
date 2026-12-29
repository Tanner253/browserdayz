// The menu's Feedback and Support the dev (the owner, 2026-12-27: "a way in the menu pause menu for people to give
// feedback, also would be nice to have a donate to the dev button with stripe integration"). Loaded when first pressed.
// Feedback goes to the game server (server/feedback.ts). A tip by card is paid on Stripe's own page, at the address of the
// owner's payment link (CARD_TIP): no card detail ever touches ZONA, and no key of Stripe's is kept in it.
import './feedback.css';
import { CARD_TIP } from '../../api/_lib/shop-items';
import { playerName, remoteServer } from '../net/client';
import { FEEDBACK } from '../sim/feedback';

let el: HTMLElement | null = null;

function shut() {
  el?.remove();
  el = null;
}

function open(name: string, inner: string) {
  shut();
  el = document.createElement('div');
  el.id = 'say';
  el.innerHTML = `<div class="say-in" role="dialog" aria-label="${name}"><header><b>${name}</b><button type="button" class="say-x" aria-label="Close">&times;</button></header>${inner}</div>`;
  el.addEventListener('mousedown', (e) => e.target === el && shut());
  // (what is typed here is not the game's: W is a letter, and Escape shuts this and not the menu)
  for (const k of ['keydown', 'keyup', 'keypress'] as const) el.addEventListener(k, (e) => {
    e.stopPropagation();
    if (k === 'keydown' && (e as KeyboardEvent).code === 'Escape') shut();
  });
  (el.querySelector('.say-x') as HTMLElement).onclick = shut;
  document.body.appendChild(el);
  return el;
}

/** what somebody plays on, told with their words: the browser, the screen and how fast it is drawn */
const playsOn = () => [document.querySelector('.hud-fps')?.textContent?.trim(), `${innerWidth}x${innerHeight} at ${devicePixelRatio}`, navigator.userAgent].filter(Boolean).join(' · ').slice(0, 240);

export function openFeedback() {
  const box = open('Feedback', `
    <p>What should be fixed, and what should be in the game? It goes straight to the dev.</p>
    ${matchMedia('(pointer: coarse)').matches ? '' : '<p>In the game, press F9 to send a picture of what is wrong with your note.</p>'}
    <div class="say-kinds">${FEEDBACK.kinds.map((k, i) => `<button type="button" data-kind="${k}"${i ? '' : ' class="on"'}>${k}</button>`).join('')}</div>
    <textarea maxlength="${FEEDBACK.text}" rows="6" placeholder="What happened, and where?"></textarea>
    <input maxlength="${FEEDBACK.reach}" autocomplete="off" placeholder="Email or Discord, if you want an answer (optional)">
    <footer><small>Your name in the game, your browser and your screen size are sent with it.</small><button type="button" class="say-go">Send</button></footer>`);
  const text = box.querySelector('textarea')!, reach = box.querySelector('input')!, go = box.querySelector('.say-go') as HTMLButtonElement, note = box.querySelector('small')!;
  let kind = FEEDBACK.kinds[0];
  const kinds = box.querySelectorAll<HTMLButtonElement>('[data-kind]');
  kinds.forEach((b) => (b.onclick = () => {
    kind = b.dataset.kind!;
    kinds.forEach((o) => o.classList.toggle('on', o === b));
    text.focus();
  }));
  text.focus();
  go.onclick = async () => {
    go.disabled = true;
    let why = 'It could not be sent. Try again in a minute.';
    try {
      const r = (await (await fetch(`${remoteServer() ?? ''}/feedback`, { method: 'POST', body: JSON.stringify({ kind, text: text.value, reach: reach.value, name: playerName(), on: playsOn() }), signal: AbortSignal.timeout(12_000) })).json()) as { ok: boolean; why?: string };
      if (r.ok) {
        box.querySelector('.say-in')!.innerHTML = '<div class="say-done"><b>Thank you</b><p>Your feedback has been sent.</p><button type="button" class="say-go">Back</button></div>';
        (box.querySelector('.say-go') as HTMLElement).onclick = shut;
        return;
      }
      why = r.why ?? why;
    } catch {
      /* said below */
    }
    note.textContent = why;
    note.classList.add('bad');
    go.disabled = false;
  };
}

export function openSupport() {
  const store = () => (shut(), void import('./store/panel').then((m) => m.openStore()));
  // (until the payment link is there, the site has only the store's own way to pay; at the owner's desk it says what is missing)
  const desk = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  if (!CARD_TIP && !desk) return store();
  const box = open('Support the dev', `
    <p>ZONA is free to play. A tip helps pay for its servers and for building more of it. It buys nothing that helps in a fight.</p>
    <div class="say-pay"><a class="say-go${CARD_TIP ? '' : ' off'}"${CARD_TIP ? ` href="${CARD_TIP}" target="_blank" rel="noopener noreferrer"` : ''}>Tip by card</a></div>
    <footer><small>${CARD_TIP ? 'You pick the amount on Stripe\u2019s own page. ZONA never sees your card.' : 'Not switched on yet: it needs the address of your Stripe payment link (CARD_TIP).'}</small><button type="button" class="say-other">Other ways to pay</button></footer>`);
  (box.querySelector('.say-other') as HTMLElement).onclick = store;
}
