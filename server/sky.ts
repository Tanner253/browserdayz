// The hour and the weather, and an admin's word over them (the owner, 2026-12-28: "make sure admin panel has QOL update
// like weather change and time set etc"). Left alone both are the wall clock's (src/sim/daynight.ts, src/sim/weather.ts),
// the same for everybody and not put back by a restart. An admin may put the clock on or back, stop it, or hold one kind
// of weather: for everybody at once, animals too, until it is put back or the server starts again.
import { DAY, clockAt, phaseAtClock, phaseOf } from '../src/sim/daynight';
import { KINDS, kindOf, WEATHER, type WeatherKind } from '../src/sim/weather';

/** `shift`: seconds the clock has been put on; `stop`: the hour it stands at; `kind`: the weather held */
const sky: { shift: number; stop: number | null; kind: WeatherKind | null } = { shift: 0, stop: null, kind: null };

/** which share of the day it is on this server */
export const phaseNow = (at = Date.now()) => sky.stop ?? phaseOf(at / 1000 + sky.shift);
/** the sky as every game is told it: when it comes in, and when an admin changes it */
export const skyNow = () => ({ hour: phaseNow(), now: Date.now() / 1000, ...(sky.stop !== null && { stop: true as const }), ...(sky.kind && { weather: sky.kind }) });

/** hours by name, as the clock says them */
export const HOURS: Record<string, string> = { dawn: '05:45', morning: '09:00', noon: '13:00', day: '13:00', evening: '18:00', dusk: '19:55', night: '21:30', midnight: '01:00' };

/** @returns what was done, in words, or null: that is no time */
export function setTime(word: string, at = Date.now()): string | null {
  const w = word.toLowerCase();
  if (w === 'stop') {
    sky.stop = phaseNow(at);
    return `The clock stands at ${clockAt(sky.stop)}.`;
  }
  const go = (p: number) => {
    sky.stop = null;
    sky.shift = p * DAY.length - ((at / 1000) % DAY.length);
  };
  if (w === 'go') {
    if (sky.stop === null) return `The clock is going: it is ${clockAt(phaseNow(at))}.`;
    go(sky.stop);
    return `The clock goes on from ${clockAt(phaseNow(at))}.`;
  }
  if (w === 'natural') {
    [sky.shift, sky.stop] = [0, null];
    return `The clock is its own again: ${clockAt(phaseNow(at))}.`;
  }
  const m = /^(\d{1,2})(?::(\d\d))?$/.exec(HOURS[w] ?? w);
  if (!m || +m[1] > 23 || +(m[2] ?? 0) > 59) return null;
  const p = phaseAtClock(+m[1] + +(m[2] ?? 0) / 60);
  if (sky.stop !== null) sky.stop = p;
  else go(p);
  return `It is ${clockAt(phaseNow(at))} for everybody${sky.stop !== null ? ', and the clock stands still' : ''}.`;
}

/** @returns what was done, in words, or null: there is no such weather */
export function setWeather(word: string, at = Date.now()): string | null {
  const w = word.toLowerCase();
  if (w === 'natural') {
    sky.kind = null;
    return `The weather is its own again: ${kindOf(Math.floor(at / 1000 / WEATHER.spell))}.`;
  }
  if (!(w in KINDS)) return null;
  sky.kind = w as WeatherKind;
  return `The weather turns to ${w} for everybody, and stays so until it is put back to natural.`;
}
