// Shared timing so automated tests can fast-forward cutscenes and dialogue.
export const TIMING = { scale: 1, fast: false };
export const wait = (s) => new Promise((r) => setTimeout(r, s * 1000 * TIMING.scale));
