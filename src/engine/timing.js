// Shared timing so automated tests can fast-forward cutscenes and dialogue.
// Story/dialogue time stops while the game is paused (Esc menu): `wait` and `gameNow` only count unpaused time, so a
// queued conversation picks up where it was instead of firing every pending line the moment the menu closes.
// rec: a video recording in progress ({ fps, ms, ... }): game time then advances exactly one frame per rendered frame,
// however long each frame takes to capture (Game.startRec)
export const TIMING = { scale: 1, fast: false, paused: false, rec: null };

let pausedAt = 0, pausedMs = 0;
export function setPaused(p) {
  if (p === TIMING.paused) return;
  const now = performance.now();
  if (p) pausedAt = now; else pausedMs += now - pausedAt;
  TIMING.paused = p;
}
// milliseconds of unpaused time
export const gameNow = () => (TIMING.rec ? TIMING.rec.ms : (TIMING.paused ? pausedAt : performance.now()) - pausedMs);

// Loading a save (or a new game / quitting to the title) starts a new epoch: waits begun before it never resolve, so
// whatever story sequence or conversation was running in the old game just stops instead of carrying on in the new one.
let epoch = 0;
export const newEpoch = () => ++epoch;
export const currentEpoch = () => epoch;

export const wait = (s) => new Promise((r) => {
  const end = gameNow() + s * 1000 * TIMING.scale, ep = epoch;
  const tick = () => { if (ep !== epoch) return; const left = end - gameNow(); if (left <= 0) r(); else setTimeout(tick, Math.min(Math.max(left, 1), 100)); };
  tick();
});
