/**
 * `?quick` on a development page: the world to look at and nothing else, for a run that only takes pictures (the crew's
 * wish, 2026-12-27: a picture of one place was a minute and a half, most of it a loading screen's work for a game nobody
 * was going to play). No guns are built (but with `&gun`), no item pictures or loot models made, no bot check's range;
 * and no shader before something is drawn with it, so the first frames of a place are slow ones.
 */
const Q = import.meta.env?.DEV && typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
export const QUICK = !!Q?.has('quick');
/** a kit is going into the hands all the same */
export const QUICK_GUNS = QUICK && !!Q?.has('gun');
