// Debug: frame-time probe round the cabin (debug&perfprobe). Walks the camera in from the meadow, through the door,
// lights the stove, the lantern, the campfire, sits in the rocker and passes time; every frame over 60 ms is reported
// with the stage it happened in. node scripts/dev/perfprobe.mjs runs it in the silent capture window.
import { POI } from './world/layout.js';

export async function runPerfProbe(g) {
  const out = (m) => console.warn('[PROBE] ' + m);
  const f = POI.cabin.frame, { HD } = POI.cabin.local;
  let stage = 'boot', last = performance.now(), worst = 0, frames = 0;
  const spikes = [];
  const tick = () => {
    const now = performance.now(), ms = now - last; last = now;
    frames++; if (ms > worst) worst = ms;
    if (ms > 60) spikes.push(`${stage}: ${ms.toFixed(0)} ms`);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  const pause = (s) => new Promise((r) => setTimeout(r, s * 1000));
  const step = async (name, fn, secs = 3) => {
    stage = name; worst = 0; frames = 0;
    const t0 = performance.now();
    if (fn) await fn();
    await pause(secs);
    out(`${name.padEnd(22)} worst ${worst.toFixed(0)} ms, ${(frames / ((performance.now() - t0) / 1000)).toFixed(0)} fps`);
  };
  const at = (lx, lz, look = [0, HD]) => {
    const p = f.toWorld(lx, 0, lz), q = f.toWorld(look[0], 0, look[1]);
    g.player.teleport(p.x, p.z, Math.atan2(-(q.x - p.x), -(q.z - p.z)));
  };
  await pause(4);
  await step('settle far (60 m)', () => at(0, HD + 60), 4);
  for (const d of [40, 25, 14, 6]) await step(`approach ${d} m`, () => at(0.5, HD + d), 2);
  await step('round the back', () => at(-6, -HD - 4, [0, 0]), 3);
  await step('back to porch', () => at(0, HD + 1.2, [0, 0]), 2);
  await step('go inside (door)', () => g.passDoor(), 4);
  await step('light stove', () => { g.world.dynamic.cabinState.stove = true; }, 3);
  await step('light lantern', () => { g.world.dynamic.cabinState.lamp = true; }, 3);
  await step('go outside (door)', () => { at(0.2, HD - 1.0, [0, HD + 3]); return g.passDoor(); }, 4);
  await step('campfire lit', () => { g.world.dynamic.campfire.lit = true; }, 3);
  await step('walk to side wall', () => at(-6.2, 4.4, [-3.5, -2]), 3);
  await step('sit in rocker', () => { const it = g.world.interactables.find((i) => i.id === 'sit_rocker'); if (it) it.onUse(g, it); }, 4);
  await step('pass time 19 -> 21', () => { g.time.hour = 19; g.time.paused = false; g.time.plot = null; for (let i = 0; i < 40; i++) setTimeout(() => { g.time.hour += 0.05; }, i * 100); }, 5);
  out('spikes: ' + (spikes.length ? spikes.join(' | ') : 'none'));
  out('DONE');
}
