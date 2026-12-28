/**
 * What a picture made for a thing in the world is drawn with: by the processor, and not by the card, as Chrome draws a
 * page's own pictures. Drawn once and put on the card, there is nothing for the card to be quick at: the concrete of the
 * bunker is 5,200 specks on 512 points a side, and four of it were 1.4 s of Chrome's graphics process, which the page then
 * waited 0.9 s for at its next picture (a trace of the start, 2026-12-27).
 */
export const pen = (c: HTMLCanvasElement) => c.getContext('2d', { willReadFrequently: true })!;
