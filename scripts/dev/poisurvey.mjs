// Dev helper: terrain relief and trail clearance around each side POI. node scripts/dev/poisurvey.mjs [radius]
import { buildWorld, POI, CLEARINGS, heightAt, pathAt, waterLevelAt } from '../../src/world/layout.js';
buildWorld();
const R0 = +(process.argv[2] || 0);
for (const k of Object.keys(CLEARINGS)) {
  const p = POI[k], r = R0 || CLEARINGS[k];
  let lo = 1e9, hi = -1e9, near = 1e9, wet = 0;
  for (let dx = -r; dx <= r; dx += 0.5) for (let dz = -r; dz <= r; dz += 0.5) {
    if (dx * dx + dz * dz > r * r) continue;
    const h = heightAt(p.x + dx, p.z + dz); lo = Math.min(lo, h); hi = Math.max(hi, h);
    near = Math.min(near, pathAt(p.x + dx, p.z + dz).d);
    if (waterLevelAt(p.x + dx, p.z + dz) > h) wet++;
  }
  console.log(k.padEnd(10), `r=${r}`.padEnd(5), `centre ${heightAt(p.x, p.z).toFixed(2)}`, `relief ${(hi - lo).toFixed(2)} m`, `trail at centre ${pathAt(p.x, p.z).d.toFixed(1)} m`, `closest trail in clearing ${near.toFixed(1)} m`, wet ? `wet cells ${wet}` : '');
}
