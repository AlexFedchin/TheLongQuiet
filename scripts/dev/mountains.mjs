// Dev helper: top-down hillshade of the mountain rim → captures/<name>.png, plus a check that June's cab
// stays visible from the porch, the meadow and the lake shore. node scripts/dev/mountains.mjs [name] [halfExtent]
import fs from 'node:fs';
import { encodePNG } from '../png.mjs';
import { farHeight, TOWER_FAR } from '../../src/world/layout.js';

const name = process.argv[2] || 'mtn_map';
const half = +(process.argv[3] || 2600), S = 1000, px = (2 * half) / S;
const t0 = Date.now();
const H = new Float32Array((S + 1) * (S + 1));
for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++) H[j * (S + 1) + i] = farHeight(i * px - half, j * px - half);
const ms = Date.now() - t0;
const img = new Uint8Array(S * S * 4);
let maxH = -1e9;
for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
  const h = H[j * (S + 1) + i], hx = H[j * (S + 1) + i + 1] - h, hz = H[(j + 1) * (S + 1) + i] - h;
  maxH = Math.max(maxH, h);
  // light from the northwest, 45 deg up
  let nx = -hx / px, ny = 1, nz = -hz / px; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
  const sh = Math.max(0, nx * -0.5 + ny * 0.707 + nz * -0.5);
  const t = Math.min(1, Math.max(0, h / 600));
  const base = [90 + 150 * t, 110 + 130 * t, 80 + 150 * t];
  const k = (y) => (Math.abs(h % 50) < 1.2 && h > 60 ? 0.75 : 1) * y;
  const o = (j * S + i) * 4;
  for (let c = 0; c < 3; c++) img[o + c] = Math.min(255, k(base[c] * (0.25 + sh)));
  img[o + 3] = 255;
}
// mark the lookout
const ti = Math.round((TOWER_FAR.x + half) / px), tj = Math.round((TOWER_FAR.z + half) / px);
for (let d = -4; d <= 4; d++) for (const [a, b] of [[ti + d, tj], [ti, tj + d]]) { const o = (b * S + a) * 4; img[o] = 255; img[o + 1] = 60; img[o + 2] = 60; }
fs.writeFileSync(`captures/${name}.png`, encodePNG(img, S, S));
console.log(`${name}.png  ${S}px over ±${half} m in ${ms} ms, max height ${maxH.toFixed(0)} m, summit at lookout ${farHeight(TOWER_FAR.x, TOWER_FAR.z).toFixed(1)} m`);

// sightlines to the cab (eye positions as in layout.js; ground height from farHeight is fine for this)
const CAB = farHeight(TOWER_FAR.x, TOWER_FAR.z) + 30;
for (const [ex, ey, ez, label] of [[-150, 1.7, 220, 'porch'], [-20, 4, 120, 'meadow'], [90, 3, 96, 'shore'], [-116, 2, 177, 'intro cam']]) {
  const y0 = farHeight(ex, ez) + ey;
  let worst = 1e9;
  for (let t = 0.05; t < 0.97; t += 0.002) {
    const x = ex + (TOWER_FAR.x - ex) * t, z = ez + (TOWER_FAR.z - ez) * t;
    worst = Math.min(worst, y0 + (CAB - y0) * t - farHeight(x, z));
  }
  console.log(`  cab from ${label.padEnd(9)} clearance ${worst.toFixed(1)} m ${worst > 0 ? 'ok' : 'BLOCKED'}`);
}
