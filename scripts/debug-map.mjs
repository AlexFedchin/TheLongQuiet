// Renders a top-down debug view of the world layout to captures/map.png
import fs from 'node:fs';
import { encodePNG } from './png.mjs';
import { buildWorld, heightAt, waterLevelAt, pathAt, forestDensity, POI, burnAt, birchAt } from '../src/world/layout.js';
const t0 = Date.now();
buildWorld();
console.log('built in', Date.now() - t0, 'ms');
const S = 700, half = 700;
const img = new Uint8Array(S * S * 4);
let minH = 1e9, maxH = -1e9;
for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
  const wx = (x / S) * 2 * half - half, wz = (y / S) * 2 * half - half;
  const h = heightAt(wx, wz);
  minH = Math.min(minH, h); maxH = Math.max(maxH, h);
  const hx = heightAt(wx + 2, wz) - h, hz = heightAt(wx, wz + 2) - h;
  const shade = Math.max(0.2, Math.min(1.3, 0.85 - hx * 0.25 - hz * 0.15));
  let c = [120 + h * 0.6, 140 + h * 0.4, 90 + h * 0.3];
  const f = forestDensity(wx, wz);
  c = c.map((v, i) => v * (1 - f * 0.55) + [40, 70, 40][i] * f * 0.55);
  if (birchAt(wx, wz) > 0.5 && f > 0.2) c = [180, 170, 80];
  if (burnAt(wx, wz) > 0.5) c = [70, 60, 55];
  const p = pathAt(wx, wz);
  if (p.mask > 0.3) c = p.kind === 2 ? [200, 170, 120] : [190, 140, 90];
  const wl = waterLevelAt(wx, wz);
  if (wl > -1e9 && h < wl) c = [60, 110, 150];
  if (Math.abs(h % 10) < 0.35) c = c.map((v) => v * 0.8);
  const i = (y * S + x) * 4;
  img[i] = Math.min(255, c[0] * shade); img[i + 1] = Math.min(255, c[1] * shade); img[i + 2] = Math.min(255, c[2] * shade); img[i + 3] = 255;
}
for (const k in POI) {
  const p = POI[k];
  const px = Math.round(((p.x + half) / (2 * half)) * S), py = Math.round(((p.z + half) / (2 * half)) * S);
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    const i = ((py + dy) * S + px + dx) * 4; if (i < 0 || i >= img.length) continue;
    img[i] = 255; img[i + 1] = 40; img[i + 2] = 40;
  }
  console.log(k.padEnd(12), Math.round(p.x), Math.round(p.z), 'y=', p.y?.toFixed(1));
}
console.log('height range', minH.toFixed(1), maxH.toFixed(1));
fs.mkdirSync('captures', { recursive: true });
fs.writeFileSync('captures/map.png', encodePNG(img, S, S));
