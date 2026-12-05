// Generates build/icon.png (256x256), build/icon.ico (16..256) and public/icon.png procedurally — no external assets.
// The picture: Halvorsen Lookout on its knoll at dusk, Mirror Lake below it holding the low sun, firs at the shore.
// Everything is drawn in a 256-unit space and supersampled, so every size comes out clean.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const mix = (a, b, t) => a + (b - a) * t;
const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const fract = (x) => x - Math.floor(x);

// dusk palette (the game's own: plum, ember, June orange, cream)
const SKY = [[0, hex('#1b1220')], [0.22, hex('#2f1d40')], [0.45, hex('#6e2f4e')], [0.6, hex('#c2553a')], [0.72, hex('#f2a65a')], [0.78, hex('#ffcf8a')]];
const SUN = hex('#fff0cc'), GLOW = hex('#ffb36b');
const FAR = hex('#8a4553'), MID = hex('#55293f'), HILL = hex('#2c1a2c'), INK = hex('#150d19');
const LAMP = hex('#ffc46b'), CREAM = hex('#f4ead6');

const HORIZON = 199;          // lake surface line
const SUNP = [166, 178], SUNR = 25;
const TX = 92;                // tower centre line
const TBASE = 170;            // tower foot on the knoll

function skyAt(v) {
  for (let i = 1; i < SKY.length; i++) if (v <= SKY[i][0]) return mixc(SKY[i - 1][1], SKY[i][1], smooth(SKY[i - 1][0], SKY[i][0], v));
  return SKY[SKY.length - 1][1];
}
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}
const ridge = (x, seed, base, amp) =>
  base + Math.sin(x * 0.035 + seed) * amp + Math.sin(x * 0.09 + seed * 2.3) * amp * 0.5 + Math.sin(x * 0.23 + seed * 1.7) * amp * 0.18;
// the knoll the tower stands on: a rounded rise on the left falling to the lake
const knoll = (x) => TBASE + 1 + Math.pow(Math.max(0, Math.abs(x - TX) - 19) / 21, 1.7) * 22 + Math.sin(x * 0.3) * 0.6;

// a fir: a narrow spire of drooping tiers, slightly uneven
function fir(x, y, cx, by, h, w, seed) {
  if (y > by || y < by - h) return false;
  const t = (by - y) / h;
  if (t < 0.06) return Math.abs(x - cx) < w * 0.08;
  const dx = Math.abs(x - cx) / w;
  const n = 8 + Math.floor(fract(seed * 7.13) * 4);
  // branch tips droop: the tier phase runs down toward the tips, so every whorl ends in a sloping skirt
  const ph = t * n + seed - dx * 1.4 * (1 - t * 0.5);
  const k = Math.floor(ph), tier = fract(ph);
  const jit = 0.85 + fract(Math.sin((k + seed * 10) * 91.7) * 4375.5) * 0.3;
  const env = Math.pow(1 - t, 1.1) * (0.3 + 0.7 * Math.pow(tier, 1.6)) * jit;
  return dx < env + 0.02 || (t > 0.9 && dx < 0.05);
}

// Halvorsen Lookout: four splayed legs (two seen), girts and X bracing, a catwalk with railing, the cab with its
// band of lit windows, a hipped roof and the lightning rod. Returns 'ink', 'lamp' or null.
const LEG_TOP = 104, LEG_BOT = TBASE, HB = 21, HT = 11;
const legX = (y, s) => TX + s * mix(HT, HB, (y - LEG_TOP) / (LEG_BOT - LEG_TOP));
const LEVELS = [LEG_TOP, 125, 147, LEG_BOT];
function tower(x, y) {
  if (x < TX - 30 || x > TX + 30 || y < 52 || y > TBASE + 2) return null;
  // roof: hipped, a little overhang, apex then the rod
  const ROOF_B = 79, ROOF_T = 66;
  if (y >= ROOF_T && y <= ROOF_B) {
    const t = (y - ROOF_T) / (ROOF_B - ROOF_T);
    if (Math.abs(x - TX) < mix(2.5, 17, t)) return 'ink';
  }
  if (segDist(x, y, TX, 56, TX, 67) < 0.7) return 'ink';
  // cab
  if (y > ROOF_B && y < 99 && Math.abs(x - TX) < 13) {
    if (y > 81.5 && y < 92 && Math.abs(x - TX) < 11) {
      const m = fract((x - TX + 11) / 5.5);     // mullions every 5.5
      return m < 0.18 ? 'ink' : 'lamp';
    }
    return 'ink';
  }
  // catwalk deck + railing
  if (y >= 99 && y <= 103 && Math.abs(x - TX) < 18.5) return 'ink';
  if (Math.abs(y - 90.5) < 0.65 && Math.abs(x - TX) < 18.5 && Math.abs(x - TX) > 12.5) return 'ink';
  for (const s of [-1, 1]) for (const k of [12.8, 15.6, 18.2]) if (Math.abs(x - TX - s * k) < 0.6 && y > 90 && y < 100) return 'ink';
  // legs
  for (const s of [-1, 1]) if (y < knoll(x) + 1 && segDist(x, y, legX(LEG_TOP, s), LEG_TOP, legX(LEG_BOT + 6, s), LEG_BOT + 6) < 1.8) return 'ink';
  // girts and X bracing in each bay
  for (let i = 0; i < LEVELS.length - 1; i++) {
    const a = LEVELS[i], b = LEVELS[i + 1];
    if (i > 0 && segDist(x, y, legX(a, -1), a, legX(a, 1), a) < 0.9) return 'ink';
    if (segDist(x, y, legX(a, -1), a, legX(b, 1), b) < 0.62) return 'ink';
    if (segDist(x, y, legX(a, 1), a, legX(b, -1), b) < 0.62) return 'ink';
  }
  return null;
}

const TREES = [
  // [cx, base, height, half width] — left shore under the knoll, right shore framing the sun
  [14, 238, 118, 22], [36, 244, 92, 17], [-2, 246, 70, 15], [56, 250, 58, 12],
  [222, 238, 122, 23], [246, 242, 96, 18], [200, 248, 72, 14], [184, 252, 46, 10],
];

const KNOLL_FIRS = [[56, 20, 5], [63, 15, 4], [48, 13, 3.5], [124, 18, 4.5], [131, 24, 5.5], [140, 14, 3.5]];

function sample(x, y) {
  const cx = x - 128, cy = y - 128, r = Math.hypot(cx, cy);
  if (r > 124) return null;
  let c;
  if (y < HORIZON) {
    c = skyAt(y / HORIZON * 0.8);
    // a few early stars, high up
    const gx = Math.floor(x / 9), gy = Math.floor(y / 9), h = fract(Math.sin(gx * 127.1 + gy * 311.7) * 43758.5);
    if (y < 70 && h > 0.9) {
      const sx = (gx + 0.2 + fract(h * 13) * 0.6) * 9, sy = (gy + 0.2 + fract(h * 29) * 0.6) * 9;
      const d = Math.hypot(x - sx, y - sy);
      c = mixc(c, CREAM, (1 - smooth(0.2, 0.9, d)) * (1 - y / 70) * 0.85);
    }
    // sun and its glow
    const sd = Math.hypot(x - SUNP[0], y - SUNP[1]);
    c = mixc(c, GLOW, Math.pow(Math.max(0, 1 - sd / 95), 2) * 0.55);
    c = mixc(c, SUN, 1 - smooth(SUNR - 0.8, SUNR + 0.8, sd));
    // far range in haze, middle range, then the knoll
    const fr = ridge(x, 1.3, 176, 9);
    if (y > fr) c = mixc(FAR, skyAt(0.74), 0.25 * (1 - smooth(fr, fr + 18, y)));
    const mr = ridge(x, 4.1, 189, 6) + Math.max(0, x - 150) * 0.04;
    if (y > mr) c = MID;
    if (y > knoll(x)) c = HILL;
  } else {
    // Mirror Lake: the sky reflected, darker, with the sun's broken streak and the far shore's dark band
    const ry = HORIZON - (y - HORIZON) * 1.6;
    c = mixc(skyAt(clamp(ry / HORIZON, 0, 1) * 0.8), hex('#2a1a30'), 0.35 + (y - HORIZON) / 120);
    const band = smooth(HORIZON, HORIZON + 2, y) * (1 - smooth(HORIZON + 2, HORIZON + 5, y));
    c = mixc(c, MID, band * 0.8);
    const wob = Math.sin(y * 1.9) * 2.5 + Math.sin(y * 4.3) * 1.2;
    const streakW = 11 - (y - HORIZON) * 0.12;
    const lines = Math.pow(Math.max(0, Math.sin(y * 2.2 + Math.sin(x * 0.1))), 3);
    const sun = (1 - smooth(streakW * 0.4, streakW, Math.abs(x - SUNP[0] - wob))) * lines * (1 - (y - HORIZON) / 50);
    c = mixc(c, mixc(GLOW, SUN, 0.5), clamp(sun, 0, 1) * 0.9);
    // the knoll's reflection
    if (HORIZON - (y - HORIZON) * 1.2 > knoll(x + Math.sin(y * 1.7) * 1.2)) c = mixc(c, HILL, 0.7);
  }
  // the knoll runs down to the water on the left
  if (y > knoll(x)) c = HILL;
  const t = tower(x, y);
  if (t === 'ink') c = INK;
  else if (t === 'lamp') c = LAMP;
  // lamp glow round the cab
  const gd = Math.hypot((x - TX) * 0.75, y - 86.5);
  if (!t) c = mixc(c, LAMP, Math.pow(Math.max(0, 1 - gd / 30), 2.2) * 0.35);
  // firs on the knoll's shoulders, then the shore trees and the near bank
  for (let i = 0; i < KNOLL_FIRS.length; i++) {
    const [tx, h, w] = KNOLL_FIRS[i];
    if (y > knoll(tx) - h && fir(x, y, tx, knoll(tx) + 2, h, w, i * 0.37 + 0.5)) c = mixc(HILL, INK, 0.55);
  }
  for (let i = 0; i < TREES.length; i++) {
    const [tx, by, h, w] = TREES[i];
    if (fir(x, y, tx, by, h, w, i * 0.618 + 0.11)) c = INK;
  }
  if (y > 226 + Math.sin(x * 0.07) * 4 + Math.sin(x * 0.31) * 1.2) c = INK;
  // rim: a thin cream ring with a soft dark inner edge
  c = mixc(c, mixc(c, INK, 0.6), smooth(113, 119, r) * 0.6);
  c = mixc(c, CREAM, smooth(119.2, 120.6, r));
  return c;
}

function render(S) {
  const out = new Uint8Array(S * S * 4), k = 256 / S;
  const ss = S <= 32 ? 8 : S <= 64 ? 6 : 4;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const acc = [0, 0, 0]; let n = 0;
    for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
      const c = sample((x + (sx + 0.5) / ss) * k, (y + (sy + 0.5) / ss) * k);
      if (c) { acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]; n++; }
    }
    const i = (y * S + x) * 4;
    if (n) { out[i] = acc[0] / n; out[i + 1] = acc[1] / n; out[i + 2] = acc[2] / n; }
    out[i + 3] = (n / (ss * ss)) * 255;
  }
  return out;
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
function png(S, px) {
  const raw = Buffer.alloc(S * (S * 4 + 1));
  for (let y = 0; y < S; y++) { raw[y * (S * 4 + 1)] = 0; Buffer.from(px.buffer, y * S * 4, S * 4).copy(raw, y * (S * 4 + 1) + 1); }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const sizes = [16, 24, 32, 48, 64, 128, 256];
const pngs = sizes.map((s) => png(s, render(s)));
const big = pngs[pngs.length - 1];
const dir = path.resolve('build');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'icon.png'), big);
// ICO with one PNG entry per size (PNG entries are supported since Windows Vista)
const header = Buffer.alloc(6); header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(sizes.length, 4);
let offset = 6 + 16 * sizes.length;
const entries = sizes.map((s, i) => {
  const e = Buffer.alloc(16);
  e[0] = s >= 256 ? 0 : s; e[1] = s >= 256 ? 0 : s; e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6);
  e.writeUInt32LE(pngs[i].length, 8); e.writeUInt32LE(offset, 12); offset += pngs[i].length;
  return e;
});
fs.writeFileSync(path.join(dir, 'icon.ico'), Buffer.concat([header, ...entries, ...pngs]));
fs.mkdirSync('public', { recursive: true });
fs.writeFileSync(path.join('public', 'icon.png'), big);
if (process.argv.includes('--big')) { fs.mkdirSync('captures', { recursive: true }); fs.writeFileSync('captures/icon_1024.png', png(1024, render(1024))); }
console.log('icon written', sizes.join(','));
