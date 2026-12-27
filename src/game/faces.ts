// How everybody is dressed, as their games said it, and the pictures of them made from it (the panel's heads, the
// portrait): what was last sent of this player's own, and what is drawn already.

export class Faces {
  backKey = '';
  /** what each player has on that shows, as the server last said: their picture in the panel wears it */
  gearOf = new Map<number, string[]>();
  /** a head drawn, for each name and each set of things worn */
  heads = new Map<string, string>();
  headsBusy = false;
  portraitN = 0;
  gearKey = '';
}
