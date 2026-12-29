// Feedback from the menu and the pause (the owner, 2026-12-27: "we need to add a way in the menu pause menu for people to
// give feedback"). The page's form is src/ui/feedback.ts; the game server keeps it (server/feedback.ts) and an admin reads
// it in the panel, under Reports. Asked over a plain request, so that somebody who cannot get into a game can say so.
export const FEEDBACK = {
  kinds: ['Something is broken', 'It runs badly', 'An idea', 'Something I like', 'Something else'],
  /** the most letters of a message, and of how to reach whoever wrote it */
  text: 1000,
  reach: 80,
  /** as many as one address may send in an hour */
  hourly: 5,
  /** a note pinned with F9 (src/ui/note.ts) carries a picture: no larger than this, in bytes */
  pic: 400_000,
};
