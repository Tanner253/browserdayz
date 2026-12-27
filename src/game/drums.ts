// The fuel drums: those about to go up, and when each blown one stands again.

export class Drums {
  // fuel drums (see src/sim/barrels.ts): the ones a blast of ours has reached and that are about
  // to go up, and, playing alone, the ones that are gone and when each is stood up again
  fuses: { i: number; t: number }[] = [];
  drumsBack: { i: number; t: number }[] = [];
}
