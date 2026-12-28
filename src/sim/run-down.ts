// Killed at a run, a body goes on (the owner, 2026-12-28, of a video of men shot running: "how clean the body movement
// animations are"): the run carries into the fall, down onto the knees and along the ground on them, and it lies some
// metres on from where the round found it. How far is said here, for the server that lays the body to be searched
// (server/run-down.ts) and for the games that show it going there (src/game/avatar/going-down.ts).

export const RUN_DOWN = {
  /** below this it falls where it stands, m/s; and no faster than this is counted */
  from: 2.6, most: 6.5,
  /** how long its pace carries it, seconds: by that much of its pace the hips go on */
  carries: 0.42,
  /** how far ahead of the place a body is said to lie at its hips are, lying on its face (deathF in src/game/avatar/moves.json) */
  hips: 0.84,
  /** how near to straight ahead it was running (the cosine): a body going sideways falls as one standing does */
  ahead: 0.75,
};

/** how far on from where it was killed the place of the body is, metres, for a pace in m/s */
export const goesOn = (speed: number) => Math.max(0, Math.min(RUN_DOWN.most, speed) * RUN_DOWN.carries - RUN_DOWN.hips);
