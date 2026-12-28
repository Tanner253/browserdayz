// The panel's page of the hour and the weather (the owner, 2026-12-28: "make sure admin panel has QOL update like weather
// change and time set etc"): every button is an order that could be typed (/time, /weather: server/sky.ts), and beside
// them the orders most wanted while looking round the world, which were a page apart or only in the chat.

import { clockAt, DAY, phaseAtClock } from '../../sim/daynight';
import { el, type AdminUI } from '../admin-ui';

const HOURS: [string, string][] = [['dawn', 'Dawn'], ['morning', 'Morning'], ['noon', 'Noon'], ['evening', 'Evening'], ['dusk', 'Dusk'], ['night', 'Night'], ['midnight', 'Midnight']];
const SKIES: [string, string, string][] = [
  ['clear', 'Clear', 'Sun, or stars'], ['grey', 'Overcast', 'One grey sky'], ['fog', 'Fog', 'Thick air, little to see'],
  ['rain', 'Rain', 'Wet ground, snow on the heights'], ['storm', 'Storm', 'Hard rain and lightning'],
];
const two = (n: number) => String(n).padStart(2, '0');

export const worldMethods = {
  world(this: AdminUI): HTMLElement[] {
    const s = this.self, grid = el('div', 'adm-cards');
    // ---- the hour: by name, or slid to
    const hours = el('div', 'adm-choice');
    for (const [id, label] of HOURS) hours.append(this.button(label, () => this.send(`/time ${id}`)));
    const [h, m] = (s.clock ?? '12:00').split(':').map(Number);
    const slide = el('input', 'adm-hour'), at = el('b', 'adm-clock', s.clock ?? '');
    slide.type = 'range';
    slide.min = '0';
    slide.max = '1430';
    slide.step = '10';
    slide.value = String(h * 60 + m);
    slide.dataset.k = 'hour';
    slide.setAttribute('aria-label', 'The hour');
    const said = () => `${two(Math.floor(+slide.value / 60))}:${two(+slide.value % 60)}`;
    let held = false;
    slide.oninput = () => {
      held = true;
      at.textContent = said();
    };
    slide.onchange = () => this.send(`/time ${said()}`);
    // (the clock on the page goes on by itself: a day is thirty-two minutes, so a minute of it is over a second)
    const from = performance.now(), phase = phaseAtClock(h + m / 60);
    const tick = window.setInterval(() => {
      if (!at.isConnected) return window.clearInterval(tick);
      if (held || s.stopped) return;
      at.textContent = clockAt(phase + (performance.now() - from) / 1000 / DAY.length);
    }, 1000);
    grid.append(this.card('The hour, for everybody', 'clock',
      this.line(at, slide), hours,
      this.line(s.stopped ? this.button('Let the clock go on', () => this.send('/time go'), 'good', 'clock') : this.button('Stop the clock here', () => this.send('/time stop'), '', 'clock'), this.button('Back to the server’s own', () => this.send('/time natural'))),
      el('div', 'dim', 'A day lasts thirty-two minutes, eight of them night. A clock that is stopped stays at whatever hour you set.'),
    ));
    // ---- the weather
    const skies = el('div', 'adm-choice');
    for (const [id, label, does] of SKIES) {
      const b = this.button(label, () => this.send(`/weather ${id}`), s.weather === id ? 'on' : '');
      b.title = does;
      skies.append(b);
    }
    const now = SKIES.find(([id]) => id === s.weather)?.[1] ?? 'Clear';
    grid.append(this.card('The weather, for everybody', 'sun', skies,
      this.line(this.button('Let it change by itself', () => this.send('/weather natural'), s.weatherHeld ? 'good' : '')),
      el('div', 'dim', s.weatherHeld ? `${now} is held until you let it change by itself.` : `${now} now, and changing by itself every nine minutes. One you pick comes on over a few seconds, the desert too, and is held.`),
    ));
    // ---- what is wanted most while going round
    grid.append(this.card('Here and now', 'target',
      this.line(this.button('Supply drop here', () => this.send('/airdrop'), '', 'box'), this.button('Five infected here', () => this.send('/spawn infected 5'), '', 'infected'), this.button('A jeep here', () => this.send('/spawn jeep'), '', 'car')),
      this.line(this.button('Heal me', () => this.send('/heal'), '', 'user'), this.button('Fill my magazines', () => this.send('/refill'), '', 'box'), this.button('Open the map to travel', () => this.act.map(), '', 'pin')),
      this.line(this.grave('w:delz', 'Clear infected, 60 m', () => this.send('/delz 60'), 'infected'), this.grave('w:bodies', 'Clear bodies, 60 m', () => this.send('/delbodies 60'), 'skull'), this.grave('w:wrecks', 'Clear burned-out cars', () => this.send('/wrecks'), 'trash')),
      this.line(this.button('Save everybody now', () => this.send('/save'), '', 'server')),
    ));
    return [grid];
  },
};
