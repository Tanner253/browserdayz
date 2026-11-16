// The thirty-first film: "Come play" (2026-11-15), a hype trailer made from scratch, upright for phones, about 41 s. The
// owner: "we need a hype trailer msde from scratch something super high quality and makes players wanna play, in the
// opener show our total players and our payout statistics like totals and top earners etc... to set the hook then a
// fast roll action packed trailer end with come play zonapvp"; "yes the total 994 players"; "do vertical cut only 1 video
// is needed". Board marketing/plan-trailer-31.html. Built on film 28's frame; its shots are acts31.ts (the figures on
// the screen are LIVE31 there: read them again before a take), its score music31.ts.
//   node scripts/film.mjs --cut 31 --tall --still                                 the take
//   node scripts/film.mjs --cut 31 --tall --draft --no-video --stills 15          a stills draft
import type { Shot, Stage } from './director';
import { frame28 } from './frame28';
import { shots31, type Plan } from './acts31';
import { scoreMusic31 } from './music31';

let total = 0;
let plan: Plan = { hook: 0, end: 0, slams: [], cuts: [] };
export const seconds = () => total;

export function score(ctx: BaseAudioContext, out: AudioNode) {
  scoreMusic31(ctx, out, { ...plan, total });
}

export function buildShots(S: Stage): Shot[] {
  const c = frame28(S, (s) => { total = s; });
  plan = shots31(c);
  c.say(`${c.shots.length} shots, ${total.toFixed(1)} s: the figures to ${plan.hook.toFixed(1)}, the end card from ${plan.end.toFixed(1)}`);
  return c.shots;
}
