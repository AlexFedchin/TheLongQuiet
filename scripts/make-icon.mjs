// Generates build/icon.png (256x256) and build/icon.ico procedurally — no external assets.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const S = 256;
const out = new Uint8Array(S * S * 4);
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

const top = hex('#2b1d3f'), mid = hex('#c2553a'), low = hex('#f2a65a');
const far = hex('#7a3b4a'), near = hex('#3a2236'), trees = hex('#170f1c');

function ridge(x, seed, base, amp) {
  return base + Math.sin(x * 0.045 + seed) * amp + Math.sin(x * 0.11 + seed * 2.3) * amp * 0.45 + Math.sin(x * 0.27 + seed) * amp * 0.15;
}
function pine(x, y, cx, by, h, w) {
  // stacked triangles silhouette
  if (y > by || y < by - h) return false;
  const t = (by - y) / h; // 0 bottom 1 top
  const tier = (t * 4) % 1;
  const width = w * (1 - t) * (0.55 + 0.45 * (1 - tier));
  return Math.abs(x - cx) < width || (Math.abs(x - cx) < w * 0.08 && t < 0.15);
}
function sample(px, py) {
  const x = px, y = py;
  const cx = x - 128, cy = y - 128;
  const r = Math.sqrt(cx * cx + cy * cy);
  if (r > 124) return null;
  const v = y / S;
  let c = v < 0.55 ? top.map((a, i) => mix(a, mid[i], smooth(0.05, 0.55, v))) : mid.map((a, i) => mix(a, low[i], smooth(0.55, 0.72, v)));
  // sun
  const sd = Math.hypot(x - 150, y - 150);
  if (sd < 26) c = hex('#ffe2a8');
  else c = c.map((a, i) => mix(a, [255, 210, 150][i], Math.max(0, 1 - sd / 70) * 0.35));
  if (y > ridge(x, 1.3, 160, 12)) c = far;
  if (y > ridge(x, 4.1, 182, 9)) c = near;
  // lookout tower
  if (Math.abs(x - 78) < 1.6 && y > 120 && y < 170) c = trees;
  if (x > 70 && x < 86 && y > 112 && y < 124) c = trees;
  if (x > 74 && x < 82 && y > 115 && y < 120) c = hex('#ffcf6b');
  if (y > 205 + Math.sin(x * 0.2) * 2) c = trees;
  const ps = [[30, 222, 92, 34], [58, 226, 70, 26], [196, 224, 100, 36], [226, 230, 78, 28], [172, 230, 54, 20], [110, 236, 40, 16]];
  for (const [pcx, pby, h, w] of ps) if (pine(x, y, pcx, pby, h, w)) c = trees;
  // rim
  const rim = smooth(118, 124, r);
  c = c.map((a) => mix(a, 230, rim * 0.9));
  return c;
}
for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
  let acc = [0, 0, 0, 0];
  for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) {
    const c = sample(x + (sx + 0.5) / 4, y + (sy + 0.5) / 4);
    if (c) { acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]; acc[3] += 255; }
  }
  const n = acc[3] / 255;
  const i = (y * S + x) * 4;
  out[i] = n ? acc[0] / n : 0; out[i + 1] = n ? acc[1] / n : 0; out[i + 2] = n ? acc[2] / n : 0; out[i + 3] = acc[3] / 16;
}

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
const raw = Buffer.alloc(S * (S * 4 + 1));
for (let y = 0; y < S; y++) { raw[y * (S * 4 + 1)] = 0; Buffer.from(out.buffer, y * S * 4, S * 4).copy(raw, y * (S * 4 + 1) + 1); }
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);

const dir = path.resolve('build');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'icon.png'), png);
// ICO with embedded PNG (supported since Windows Vista)
const header = Buffer.alloc(6); header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(1, 4);
const entry = Buffer.alloc(16);
entry[0] = 0; entry[1] = 0; entry[2] = 0; entry[3] = 0; entry.writeUInt16LE(1, 4); entry.writeUInt16LE(32, 6);
entry.writeUInt32LE(png.length, 8); entry.writeUInt32LE(22, 12);
fs.writeFileSync(path.join(dir, 'icon.ico'), Buffer.concat([header, entry, png]));
fs.mkdirSync('public', { recursive: true });
fs.writeFileSync(path.join('public', 'icon.png'), png);
console.log('icon written');
