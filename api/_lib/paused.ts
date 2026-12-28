// Payouts paused (the owner, 2026-12-28: "we will be pausing payouts by the way"). While this is true:
//   - the site pays nothing and settles nothing (payouts.ts: `paused`), whatever PAYOUTS says; what is in the book, paid,
//     waiting or owed, stays in it as it stands; the coin's creator rewards are collected into the treasury as before
//   - a dog tag held its full time is claimed: it counts on the leaderboard, and is not listed for a payment
//   - the game asks nobody for a wallet and speaks of no payment, and /payouts says that they are paused
// To begin them again: false here, and a deploy of both. First look at what waits in the book: a tag older than MAX_AGE
// (four days) is refused when it is next looked at, so whoever waited through the pause would lose theirs.
export const PAYOUTS_PAUSED = true;
