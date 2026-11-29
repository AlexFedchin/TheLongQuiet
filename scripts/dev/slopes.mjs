import { buildWorld, heightAt } from '../../src/world/layout.js';
const W = buildWorld();
for (const p of W.paths) {
  let worst = 0, at = null;
  for (let i = 1; i < p.line.length; i++) {
    const [x0, z0] = p.line[i - 1], [x1, z1] = p.line[i];
    const d = Math.hypot(x1 - x0, z1 - z0);
    const g = Math.abs(heightAt(x1, z1) - heightAt(x0, z0)) / d;
    if (g > worst) { worst = g; at = [Math.round(x1), Math.round(z1)]; }
  }
  console.log(p.id.padEnd(10), 'max grade', (worst * 100).toFixed(0) + '%', 'at', at);
}
// local micro-slope around the mine pad
let m = 0; for (let z = -395; z < -340; z += 1) { const g = Math.abs(heightAt(-258, z + 1) - heightAt(-258, z)); m = Math.max(m, g); console.log(z, heightAt(-258, z).toFixed(1)); }
