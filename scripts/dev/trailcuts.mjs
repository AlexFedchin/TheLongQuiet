// Dev: how deep each trail is cut into (or raised above) the ground beside it: height of the ground 14 m to each side
// minus the trail's own height, worst per trail. Deep cuts read as trenches with walls; run after map/grading edits.
import { buildWorld, heightAt } from '../../src/world/layout.js';
const W = buildWorld();
for (const p of W.paths) {
  let worst = 0, at = null, wall = 0, wat = null;
  for (let i = 1; i < p.line.length; i++) {
    const [x0, z0] = p.line[i - 1], [x1, z1] = p.line[i];
    const d = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / d, nz = (x1 - x0) / d;
    const h = heightAt(x1, z1);
    for (const s of [-1, 1]) {
      const cut = heightAt(x1 + nx * s * 14, z1 + nz * s * 14) - h;
      if (cut > worst) { worst = cut; at = [Math.round(x1), Math.round(z1)]; }
      for (let o = 2; o < 14; o += 1) { const g = (heightAt(x1 + nx * s * (o + 1), z1 + nz * s * (o + 1)) - heightAt(x1 + nx * s * o, z1 + nz * s * o)); if (g > wall) { wall = g; wat = [Math.round(x1 + nx * s * o), Math.round(z1 + nz * s * o)]; } }
    }
  }
  console.log(p.id.padEnd(12), 'deepest cut', worst.toFixed(1) + ' m', 'at', at, ' steepest bank', (wall * 100).toFixed(0) + "%", "at", wat);
}
