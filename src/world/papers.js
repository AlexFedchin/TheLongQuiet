// Paper goods and painted surfaces for the cabin: everything here carries real writing — typed letters, handwritten
// logs, labels, spines, maps drawn from the actual basin layout. Canvas-drawn, cached, no external assets.
import * as THREE from 'three';
import { NOTES } from '../story/script.js';
import { POI, PATHS, LAKE, RESERVOIR, CREEKS, heightAt } from './layout.js';

const cache = {};
const once = (k, f) => cache[k] || (cache[k] = f());
let seed = 1234567;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const rr = (a, b) => a + rnd() * (b - a);

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function tex(c, { repeat, alpha } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  if (alpha) t.premultiplyAlpha = false;
  return t;
}

// ------------------------------------------------------------------ drawing helpers
export const INK = { pencil: 'rgba(58,58,64,0.82)', blue: '#1e2c66', black: '#18181e', red: '#a5261b', faded: 'rgba(60,64,90,0.6)' };

function fibers(x, w, h, n = 2000, a = 0.05) {
  for (let i = 0; i < n; i++) {
    x.fillStyle = `rgba(${rnd() < 0.5 ? '90,70,40' : '255,255,255'},${rnd() * a})`;
    x.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1);
  }
}
// aged paper: base tone, fibres, yellowed edges, the odd foxing spot
function paper(x, w, h, { base = '#eee4cb', age = 0.5, spots = 4 } = {}) {
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  fibers(x, w, h, (w * h) / 180, 0.05);
  const g = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.6);
  g.addColorStop(0, 'rgba(150,110,50,0)'); g.addColorStop(1, `rgba(140,96,40,${0.35 * age})`);
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (let i = 0; i < spots; i++) {
    const r = rr(2, 9) * (w / 500);
    x.fillStyle = `rgba(150,100,50,${rr(0.04, 0.12) * age})`;
    x.beginPath(); x.arc(rnd() * w, rnd() * h, r, 0, 6.28); x.fill();
  }
}
function coffeeRing(x, cx, cy, r, a = 0.22) {
  x.save();
  for (let k = 0; k < 3; k++) {
    x.strokeStyle = `rgba(120,70,30,${a * (1 - k * 0.3)})`; x.lineWidth = r * (0.05 + k * 0.03);
    x.beginPath(); x.arc(cx + k, cy - k, r * (1 - k * 0.02), rr(0, 1), rr(4.5, 6.28)); x.stroke();
  }
  x.fillStyle = `rgba(140,90,40,${a * 0.25})`; x.beginPath(); x.arc(cx, cy, r, 0, 6.28); x.fill();
  x.restore();
}
function ruled(x, w, h, top, step, { margin = 0, color = 'rgba(80,120,170,0.35)', marginColor = 'rgba(190,60,60,0.4)' } = {}) {
  x.strokeStyle = color; x.lineWidth = 1.2;
  for (let y = top; y < h - 6; y += step) { x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); }
  if (margin) { x.strokeStyle = marginColor; x.lineWidth = 1.5; x.beginPath(); x.moveTo(margin, 0); x.lineTo(margin, h); x.stroke(); }
}

// Handwriting: word by word with a wandering baseline and slant, wraps at maxW. Returns the next line's y.
export function hand(x, text, px, py, o = {}) {
  const { size = 30, font = 'Caveat', weight = 400, color = INK.blue, lh = 1.12, maxW = 1e9, slant = 0, wobble = 1 } = o;
  x.save();
  x.font = `${weight} ${size}px "${font}"`;
  x.fillStyle = color;
  x.textBaseline = 'alphabetic';
  let y = py;
  for (const para of String(text).split('\n')) {
    let cx = px, drift = 0;
    const words = para.split(' ');
    for (const w of words) {
      const ww = x.measureText(w).width, sp = x.measureText(' ').width;
      if (cx + ww > px + maxW && cx > px) { cx = px; y += size * lh; drift = 0; }
      drift += rr(-0.6, 0.6) * wobble;
      x.save();
      x.translate(cx, y + drift);
      x.rotate(slant + rr(-0.025, 0.025) * wobble);
      x.globalAlpha = rr(0.82, 1);
      x.fillText(w, 0, 0);
      x.restore();
      cx += ww + sp * rr(0.85, 1.2);
    }
    y += size * lh;
  }
  x.restore();
  return y;
}
// Typewriter: per-character ink variance and a slight misalignment, like a worn ribbon.
export function typed(x, text, px, py, o = {}) {
  const { size = 18, lh = 1.5, color = '#1c1a1e', maxW = 1e9 } = o;
  x.save();
  x.font = `${size}px "Special Elite"`;
  const cw = x.measureText('M').width;
  const cols = Math.max(8, Math.floor(maxW / cw));
  let y = py;
  for (const raw of String(text).split('\n')) {
    // hard wrap at the column limit, on spaces
    const lines = [];
    let s = raw;
    while (s.length > cols) { let cut = s.lastIndexOf(' ', cols); if (cut < cols * 0.5) cut = cols; lines.push(s.slice(0, cut)); s = s.slice(cut).replace(/^ /, ''); }
    lines.push(s);
    for (const l of lines) {
      for (let i = 0; i < l.length; i++) {
        if (l[i] === ' ') continue;
        x.fillStyle = color;
        x.globalAlpha = rr(0.62, 0.98);
        x.fillText(l[i], px + i * cw + rr(-0.4, 0.4), y + rr(-0.5, 0.5));
      }
      y += size * lh;
    }
  }
  x.restore();
  return y;
}
function centered(x, text, cx, y, font, color) {
  x.save(); x.font = font; x.fillStyle = color; x.textAlign = 'center'; x.fillText(text, cx, y); x.restore();
}
function tornEdge(x, x0, y0, x1, y1, depth) {
  x.beginPath(); x.moveTo(x0, y0);
  const n = 40;
  for (let i = 1; i <= n; i++) { const t = i / n; x.lineTo(x0 + (x1 - x0) * t + rr(-depth, depth), y0 + (y1 - y0) * t); }
}

// ------------------------------------------------------------------ the assignment letter (typed, signed)
export const assignmentLetter = () => once('letter', () => {
  const W = 760, H = 1050;
  const [c, x] = canvas(W, H);
  paper(x, W, H, { base: '#f1ead6', age: 0.35, spots: 3 });
  // letterhead
  x.strokeStyle = '#2a3a2a'; x.lineWidth = 2; x.beginPath(); x.arc(86, 82, 34, 0, 6.28); x.stroke();
  x.beginPath(); x.moveTo(86, 58); x.lineTo(70, 100); x.lineTo(102, 100); x.closePath(); x.fillStyle = '#2a3a2a'; x.fill();
  centered(x, 'KESTREL BASIN', 86, 128, 'bold 11px "Josefin Sans"', '#2a3a2a');
  x.font = 'bold 22px "Josefin Sans"'; x.fillStyle = '#23301f'; x.fillText('KESTREL BASIN COMMUNICATIONS PROJECT', 140, 76);
  x.font = '14px "Josefin Sans"'; x.fillStyle = '#4a5a44'; x.fillText('HALVORSEN LOOKOUT  ·  CHANNEL 3  ·  146.52 MHz', 140, 100);
  x.fillStyle = '#23301f'; x.fillRect(40, 140, W - 80, 2);
  const body = NOTES.assignment_note.pages[0].split('\n').slice(1).join('\n').replace(/\n— J\. Hollis, Coordinator$/, '');
  let y = typed(x, 'June 9, 1989', W - 230, 186, { size: 17 });
  y = typed(x, body, 52, y + 16, { size: 17, lh: 1.45, maxW: W - 104 });
  // signature + typed name
  hand(x, 'June Hollis', 70, y + 30, { size: 52, font: 'Reenie Beanie', color: INK.blue, wobble: 0.6, slant: -0.04 });
  typed(x, 'J. Hollis, Coordinator', 60, y + 72, { size: 17 });
  // a fold line and a crease of shadow
  x.fillStyle = 'rgba(0,0,0,0.06)'; x.fillRect(0, H * 0.335, W, 3); x.fillRect(0, H * 0.668, W, 3);
  x.fillStyle = 'rgba(255,255,255,0.18)'; x.fillRect(0, H * 0.335 + 3, W, 2); x.fillRect(0, H * 0.668 + 3, W, 2);
  coffeeRing(x, W - 120, H - 140, 62, 0.16);
  return tex(c);
});

// ------------------------------------------------------------------ the radio log, open: 1979 → torn pages → 1989
export const LOG_ENTRIES_OLD = [
  ['6/04/79', '0700', 'A–D carrier OK. Clear wx.'],
  ['6/11/79', '0705', 'B weak — new RX-12 board. OK.'],
  ['6/19/79', '0640', 'B fried, lightning. Rebuilt.'],
  ['', '', 'L. found a deer skull. Keeping it.'],
  ['6/25/79', '0700', 'All relays OK.'],
  ['7/02/79', '0650', 'C solar panel cracked. Taped.'],
  ['7/09/79', '0700', 'All OK. L. rode along to B,'],
  ['', '', 'saw an osprey take a fish.'],
  ['7/16/79', '0710', 'D batteries low. Swapped 2.'],
  ['7/21/79', '2150', 'Open carrier on 3, abt 40 sec.'],
  ['', '', 'No voice. Probably skip.'],
];
export const radioLog = () => once('radiolog', () => {
  const W = 1200, H = 860;
  const [c, x] = canvas(W, H);
  x.fillStyle = '#5a2a22'; x.fillRect(0, 0, W, H); // cover board around the pages
  const pg = (x0, w) => {
    x.save(); x.beginPath(); x.rect(x0, 18, w, H - 36); x.clip();
    x.translate(x0, 18);
    paper(x, w, H - 36, { base: '#efe7d2', age: 0.55, spots: 6 });
    x.restore();
  };
  const L = 24, M = W / 2, R = W - 24, top = 18;
  pg(L, M - L); pg(M, R - M);
  const header = (x0) => {
    x.font = 'bold 15px "Josefin Sans"'; x.fillStyle = '#5a6a8a';
    x.fillText('DATE', x0 + 18, top + 52); x.fillText('TIME', x0 + 112, top + 52); x.fillText('CH', x0 + 178, top + 52); x.fillText('REMARKS', x0 + 222, top + 52); x.fillText('INIT', x0 + M - L - 66, top + 52);
    x.strokeStyle = 'rgba(80,110,160,0.45)'; x.lineWidth = 1.2;
    for (let y = top + 66; y < H - 30; y += 40) { x.beginPath(); x.moveTo(x0 + 6, y); x.lineTo(x0 + M - L - 6, y); x.stroke(); }
    for (const cx of [100, 166, 210, M - L - 78]) { x.strokeStyle = 'rgba(190,70,70,0.35)'; x.beginPath(); x.moveTo(x0 + cx, top + 30); x.lineTo(x0 + cx, H - 30); x.stroke(); }
    centered(x, 'STATION LOG  —  KESTREL BASE', x0 + (M - L) / 2, top + 26, '13px "Josefin Sans"', '#7a8aa8');
  };
  header(L); header(M);
  // left page: the old hand, in pencil, slightly smudged
  let y = top + 100;
  for (const [d, t, r] of LOG_ENTRIES_OLD) {
    const o = { size: 34, font: 'Reenie Beanie', color: INK.pencil, wobble: 1.2 };
    if (d) { hand(x, d, L + 14, y, o); hand(x, t, L + 108, y, o); hand(x, '3', L + 182, y, o); hand(x, 'D.A.', L + M - L - 70, y, o); }
    hand(x, r, L + 220, y, o);
    y += 40;
  }
  // smudge where a hand dragged through the pencil
  x.fillStyle = 'rgba(70,70,80,0.08)'; x.beginPath(); x.ellipse(L + 300, top + 420, 160, 26, -0.1, 0, 6.28); x.fill();
  // right page: the stubs of torn-out pages along the gutter, then the 1989 entries
  x.save();
  x.fillStyle = '#e6dcc4';
  for (let k = 0; k < 4; k++) {
    x.save(); tornEdge(x, M + 6 + k * 9, top + 4, M + 6 + k * 9, H - 22, 5); x.lineTo(M, H - 22); x.lineTo(M, top + 4); x.closePath();
    x.fillStyle = k % 2 ? '#e9e0c8' : '#ddd2b6'; x.fill(); x.strokeStyle = 'rgba(80,60,40,0.3)'; x.lineWidth = 1; x.stroke(); x.restore();
  }
  x.restore();
  y = top + 100;
  const jh = { size: 30, font: 'Caveat', color: INK.black, wobble: 0.5 };
  hand(x, '6/09/89', M + 30, y, jh); hand(x, '1100', M + 112, y, jh); hand(x, '3', M + 182, y, jh);
  hand(x, 'Cabin opened, aired out.', M + 222, y, jh); hand(x, 'J.H.', M + M - L - 70, y, jh);
  hand(x, 'Base set OK. Stove drawn.', M + 222, y + 40, jh);
  hand(x, 'Welcome, tech. Ch 3 always.', M + 222, y + 80, jh);
  const sam = { size: 31, font: 'Caveat', weight: 600, color: INK.blue, wobble: 1 };
  y += 160;
  hand(x, '6/13/89', M + 30, y, sam); hand(x, '1610', M + 112, y, sam); hand(x, '3', M + 182, y, sam);
  hand(x, 'Arrived. Truck made it.', M + 222, y, sam); hand(x, 'S.', M + M - L - 60, y, sam);
  hand(x, 'Checked in w/ Halvorsen —', M + 222, y + 40, sam);
  hand(x, 'June. Loud & clear.', M + 222, y + 80, sam);
  hand(x, '?', M + 222, y + 160, { ...sam, color: 'rgba(30,44,102,0.5)' });
  // gutter shadow + page curl highlight
  const g = x.createLinearGradient(M - 40, 0, M + 40, 0);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(40,20,10,0.4)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(M - 40, top, 80, H - 36);
  coffeeRing(x, L + 420, H - 150, 58, 0.2);
  return tex(c);
});
// one torn-out log page for the ransacked floor
export const logPage = (i) => once('logpage' + i, () => {
  const W = 420, H = 580;
  const [c, x] = canvas(W, H);
  paper(x, W, H, { base: '#ece3cc', age: 0.7, spots: 8 });
  ruled(x, W, H, 70, 34, { margin: 60 });
  let y = 100;
  const o = { size: 28, font: 'Reenie Beanie', color: INK.pencil, wobble: 1.3 };
  const lines = [['7/2' + (3 + i) + '/79', 'Out on the ridge to dark.'], ['', 'Nothing.'], ['', 'Carrier on 3 again.'], ['', 'Left the set on all night.'], ['', 'Nothing.']];
  for (const [d, t] of lines.slice(0, 3 + (i % 3))) { if (d) hand(x, d, 8, y, o); hand(x, t, 70, y, o); y += 34; }
  x.fillStyle = 'rgba(0,0,0,0.12)'; tornEdge(x, 0, 0, 0, H, 4); x.lineTo(8, H); x.lineTo(8, 0); x.fill();
  return tex(c);
});

// ------------------------------------------------------------------ yellow legal pad by the radio
export const legalPad = () => once('legalpad', () => {
  const W = 560, H = 800;
  const [c, x] = canvas(W, H);
  x.fillStyle = '#f4e27a'; x.fillRect(0, 0, W, H);
  fibers(x, W, H, 2400, 0.05);
  x.fillStyle = '#7a2a22'; x.fillRect(0, 0, W, 46); // binding strip
  for (let i = 0; i < 28; i++) { x.fillStyle = 'rgba(0,0,0,0.15)'; x.fillRect(i * 20 + 4, 38, 10, 4); }
  ruled(x, W, H, 104, 36, { margin: 78, color: 'rgba(70,110,160,0.45)', marginColor: 'rgba(180,40,40,0.55)' });
  const o = { size: 34, font: 'Caveat', weight: 600, color: INK.blue, wobble: 1 };
  hand(x, 'CH 1  146.40  Bend FS', 92, 132, o);
  hand(x, 'CH 2  146.46  (dead?)', 92, 168, o);
  hand(x, 'CH 3  146.52  Halvorsen', 92, 204, o);
  hand(x, '= June', 330, 240, { ...o, color: INK.red });
  x.strokeStyle = INK.red; x.lineWidth = 2.5; x.beginPath(); x.ellipse(332, 196, 120, 26, -0.03, 0, 6.28); x.stroke();
  hand(x, 'check in 0800 + 2000', 92, 312, o);
  hand(x, 'A  Birch Ridge (W)', 92, 384, o);
  hand(x, 'B  Mirror Lake N shore', 92, 420, o);
  hand(x, 'C  above guard stn', 92, 456, o);
  hand(x, 'D  Orrin Dam', 92, 492, o);
  hand(x, 'boards in each cabinet', 120, 528, { ...o, size: 28, color: INK.faded });
  // crossed-out phone number, pressed hard
  hand(x, '541-389-', 92, 600, o);
  x.strokeStyle = INK.blue; x.lineWidth = 3;
  for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(88, 590 + rr(-10, 4)); x.lineTo(240, 588 + rr(-10, 4)); x.stroke(); }
  hand(x, "don't.", 260, 604, { ...o, size: 30 });
  // doodles: mountains, a little radio mast with waves, a spiral
  x.strokeStyle = 'rgba(30,44,102,0.8)'; x.lineWidth = 2;
  x.beginPath(); x.moveTo(330, 760); x.lineTo(380, 690); x.lineTo(410, 730); x.lineTo(450, 670); x.lineTo(520, 760); x.stroke();
  x.beginPath(); x.moveTo(450, 670); x.lineTo(450, 630); x.stroke();
  for (let r = 10; r < 34; r += 10) { x.beginPath(); x.arc(450, 630, r, -2.4, -0.7); x.stroke(); }
  x.beginPath(); for (let a = 0; a < 18; a += 0.2) { const r = a * 2.2; x.lineTo(130 + Math.cos(a) * r, 720 + Math.sin(a) * r); } x.stroke();
  return tex(c);
});

// ------------------------------------------------------------------ topographic basin map (drawn from the real layout)
const MAPB = { x0: -480, x1: 480, z0: -460, z1: 520 };
function drawBasinMap(x, W, H, { folds = true, title = true, marks = true } = {}) {
  paper(x, W, H, { base: '#ece3c6', age: 0.4, spots: 5 });
  const sx = W / (MAPB.x1 - MAPB.x0), sz = H / (MAPB.z1 - MAPB.z0);
  const P = (wx, wz) => [(wx - MAPB.x0) * sx, (wz - MAPB.z0) * sz];
  // hypsometric wash + contours from the height field
  const N = 150, M = Math.round(N * H / W);
  const hs = new Float32Array((N + 1) * (M + 1));
  for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) hs[j * (N + 1) + i] = heightAt(MAPB.x0 + (i / N) * (MAPB.x1 - MAPB.x0), MAPB.z0 + (j / M) * (MAPB.z1 - MAPB.z0));
  const cw = W / N, ch = H / M;
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
    const h = hs[j * (N + 1) + i];
    const t = Math.max(0, Math.min(1, (h + 10) / 160));
    x.fillStyle = `rgba(${150 - t * 40},${150 - t * 70},${80 - t * 40},${0.1 + t * 0.22})`;
    x.fillRect(i * cw, j * ch, cw + 1, ch + 1);
  }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
    const a = hs[j * (N + 1) + i], b = hs[j * (N + 1) + i + 1], d = hs[(j + 1) * (N + 1) + i];
    const k = (v) => Math.floor(v / 12);
    if (k(a) !== k(b) || k(a) !== k(d)) {
      const major = Math.floor(Math.max(a, b, d) / 60) !== Math.floor(Math.min(a, b, d) / 60);
      x.fillStyle = major ? 'rgba(130,80,40,0.65)' : 'rgba(150,100,50,0.38)';
      x.fillRect(i * cw + cw * 0.3, j * ch + ch * 0.3, major ? 2.2 : 1.4, major ? 2.2 : 1.4);
    }
  }
  // water
  const blob = (o) => { const [cx, cz] = P(o.x, o.z); x.beginPath(); x.ellipse(cx, cz, o.r * sx * 0.95, o.r * sz * 0.8, 0.3, 0, 6.28); x.fillStyle = '#8fb3bd'; x.fill(); x.strokeStyle = '#4a7a8a'; x.lineWidth = 1.6; x.stroke(); };
  blob(LAKE); blob(RESERVOIR);
  x.strokeStyle = '#4a7a8a';
  for (const cr of CREEKS) { x.lineWidth = 1.8; x.beginPath(); cr.pts.forEach(([a, b], i) => { const [px, py] = P(a, b); i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke(); }
  // trails + road
  for (const p of PATHS) {
    x.strokeStyle = p.kind === 'road' ? '#5a3a22' : '#8a2a1c';
    x.lineWidth = p.kind === 'road' ? 3 : 1.8;
    x.setLineDash(p.kind === 'road' ? [] : [6, 4]);
    x.beginPath(); p.pts.forEach(([a, b], i) => { const [px, py] = P(a, b); i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke();
  }
  x.setLineDash([]);
  const label = (txt, wx, wz, o = {}) => { const [px, py] = P(wx, wz); x.font = o.font || `italic 600 ${Math.round(W / 46)}px "Cormorant Garamond"`; x.fillStyle = o.color || '#3a2a1a'; x.textAlign = 'center'; x.fillText(txt, px + (o.dx || 0), py + (o.dy || 0)); };
  label('Mirror Lake', LAKE.x, LAKE.z, { color: '#2a5a6a' });
  label('Orrin Reservoir', RESERVOIR.x, RESERVOIR.z, { color: '#2a5a6a' });
  label('Birch Ridge', -330, 90);
  label("the '79 burn", 150, -330, { color: '#6a3a2a' });
  label('Old Orrin', 165, 292, { dy: -10 });
  label('Kestrel Mine', -260, -376, { dy: -12 });
  label('Guard Stn.', 300, -190, { dy: 22 });
  label('Orrin Dam', 362, 372, { dy: 22 });
  // cabin square
  const [cx, cz] = P(POI.cabin.x, POI.cabin.z);
  x.fillStyle = '#2a1a10'; x.fillRect(cx - 5, cz - 5, 10, 10);
  label('Kestrel Cabin', POI.cabin.x, POI.cabin.z, { dy: 24, font: `bold ${Math.round(W / 50)}px "Josefin Sans"` });
  // mine: crossed hammers
  const [mx, mz] = P(POI.mine.x, POI.mine.z);
  x.strokeStyle = '#2a1a10'; x.lineWidth = 2; x.beginPath(); x.moveTo(mx - 6, mz - 6); x.lineTo(mx + 6, mz + 6); x.moveTo(mx + 6, mz - 6); x.lineTo(mx - 6, mz + 6); x.stroke();
  if (marks) {
    for (const k of ['A', 'B', 'C', 'D']) {
      const p = k === 'D' ? POI.damHouse : POI['repeater' + k];
      const [px, py] = P(p.x, p.z);
      x.strokeStyle = '#b0281c'; x.lineWidth = 3; x.beginPath(); x.arc(px, py, W / 52, 0, 6.28); x.stroke();
      hand(x, k, px + W / 40, py - W / 60, { size: Math.round(W / 22), font: 'Caveat', weight: 600, color: '#b0281c' });
    }
  }
  // grid, border, title block, north arrow
  x.strokeStyle = 'rgba(60,40,20,0.18)'; x.lineWidth = 1;
  for (let i = 1; i < 6; i++) { x.beginPath(); x.moveTo((W / 6) * i, 0); x.lineTo((W / 6) * i, H); x.stroke(); x.beginPath(); x.moveTo(0, (H / 6) * i); x.lineTo(W, (H / 6) * i); x.stroke(); }
  x.strokeStyle = '#3a2a1a'; x.lineWidth = 3; x.strokeRect(8, 8, W - 16, H - 16);
  if (title) {
    const tx0 = W - 18 - W * 0.46; // top-right: the north-west corner is where the mine is
    x.fillStyle = 'rgba(236,227,198,0.92)'; x.fillRect(tx0, 18, W * 0.46, H * 0.11);
    x.strokeStyle = '#3a2a1a'; x.lineWidth = 1.5; x.strokeRect(tx0, 18, W * 0.46, H * 0.11);
    x.fillStyle = '#2a1a10'; x.textAlign = 'left';
    x.font = `bold ${Math.round(W / 26)}px "Josefin Sans"`; x.fillText('KESTREL BASIN', tx0 + 12, 18 + H * 0.055);
    x.font = `${Math.round(W / 56)}px "Josefin Sans"`; x.fillText('U.S.F.S.  ·  1:24,000  ·  CONTOUR 40 FT', tx0 + 12, 18 + H * 0.09);
  }
  const nx = W - 50, ny = H - 70;
  x.fillStyle = '#2a1a10'; x.beginPath(); x.moveTo(nx, ny - 30); x.lineTo(nx - 10, ny + 8); x.lineTo(nx, ny); x.lineTo(nx + 10, ny + 8); x.closePath(); x.fill();
  centered(x, 'N', nx, ny + 30, `bold ${Math.round(W / 40)}px "Josefin Sans"`, '#2a1a10');
  if (folds) {
    for (let i = 1; i < 3; i++) { x.fillStyle = 'rgba(0,0,0,0.08)'; x.fillRect((W / 3) * i, 0, 2, H); x.fillStyle = 'rgba(255,255,255,0.2)'; x.fillRect((W / 3) * i + 2, 0, 2, H); }
    x.fillStyle = 'rgba(0,0,0,0.08)'; x.fillRect(0, H / 2, W, 2); x.fillStyle = 'rgba(255,255,255,0.2)'; x.fillRect(0, H / 2 + 2, W, 2);
  }
}
// day 3: the same map, with someone else's red marker around the mine
export const circledMap = () => once('circledmap', () => {
  const W = 1000, H = 1020;
  const [c, x] = canvas(W, H);
  drawBasinMap(x, W, H);
  const px = ((POI.mine.x - MAPB.x0) / (MAPB.x1 - MAPB.x0)) * W, py = ((POI.mine.z - MAPB.z0) / (MAPB.z1 - MAPB.z0)) * H;
  x.strokeStyle = 'rgba(190,20,20,0.9)'; x.lineWidth = 9; x.lineCap = 'round';
  for (let k = 0; k < 3; k++) { x.beginPath(); x.ellipse(px + k * 3, py - k * 2, 78 + k * 4, 62 + k * 3, 0.2 * k, 0.1, 6.5); x.stroke(); }
  hand(x, 'HERE?', px + 95, py + 20, { size: 64, font: 'Reenie Beanie', color: 'rgba(190,20,20,0.95)', slant: 0.12 });
  hand(x, '146.52 — 9 PM', px - 40, py + 130, { size: 50, font: 'Reenie Beanie', color: 'rgba(190,20,20,0.95)', slant: 0.12 });
  return tex(c);
});
export const basinMap = () => once('basinmap', () => {
  const W = 1000, H = 1020;
  const [c, x] = canvas(W, H);
  drawBasinMap(x, W, H);
  return tex(c);
});

// ------------------------------------------------------------------ cork board, with real notices
export const corkBoardDetailed = (withPolaroid) => once('cork2', () => {
  const W = 1200, H = 800;
  const [c, x] = canvas(W, H);
  x.fillStyle = '#b08850'; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 26000; i++) { x.fillStyle = `rgba(${90 + rnd() * 70},${60 + rnd() * 45},${25 + rnd() * 20},${0.25 + rnd() * 0.4})`; x.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 2, 2 + rnd() * 2); }
  // ghosts of long-gone papers: pin holes and paler rectangles
  for (let i = 0; i < 6; i++) { x.fillStyle = 'rgba(220,190,140,0.12)'; x.fillRect(rnd() * W, rnd() * H, 100 + rnd() * 120, 80 + rnd() * 120); }
  for (let i = 0; i < 70; i++) { x.fillStyle = 'rgba(30,20,10,0.6)'; x.fillRect(rnd() * W, rnd() * H, 2, 2); }
  const pin = (px, py, col = '#c0281c') => { x.fillStyle = 'rgba(0,0,0,0.3)'; x.beginPath(); x.arc(px + 3, py + 4, 9, 0, 6.28); x.fill(); x.fillStyle = col; x.beginPath(); x.arc(px, py, 9, 0, 6.28); x.fill(); x.fillStyle = 'rgba(255,255,255,0.5)'; x.beginPath(); x.arc(px - 3, py - 3, 3, 0, 6.28); x.fill(); };
  const sheet = (px, py, w, h, rot, draw, o = {}) => {
    x.save(); x.translate(px, py); x.rotate(rot);
    x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(-w / 2 + 6, -h / 2 + 8, w, h);
    x.save(); x.translate(-w / 2, -h / 2);
    x.beginPath(); x.rect(0, 0, w, h); x.clip();
    if (o.bg) { x.fillStyle = o.bg; x.fillRect(0, 0, w, h); fibers(x, w, h, w * h / 200, 0.05); } else paper(x, w, h, { age: o.age ?? 0.7, spots: 6 });
    draw(w, h);
    x.restore();
    pin(0, -h / 2 + 14, o.pin);
    x.restore();
  };
  // the basin map
  sheet(300, 410, 500, 520, -0.035, (w, h) => drawBasinMap(x, w, h, { folds: true, title: true }), { pin: '#2a5ab0' });
  // relay schedule (typed, 1979)
  sheet(780, 190, 330, 270, 0.04, (w) => {
    centered(x, 'RELAY SCHEDULE', w / 2, 42, 'bold 24px "Josefin Sans"', '#222');
    typed(x, 'A  Birch Ridge ... monthly\nB  Mirror Lake ... monthly\nC  Guard Stn. .... monthly\nD  Orrin Dam ..... monthly\n\nLog every visit.\nposted 5/79  D.A.', 22, 84, { size: 15, lh: 1.45, maxW: w - 30 });
  });
  // channel card
  sheet(1050, 230, 230, 210, -0.07, (w) => {
    centered(x, 'EMERGENCY', w / 2, 40, 'bold 22px "Josefin Sans"', '#a5261b');
    centered(x, 'CHANNEL 3', w / 2, 82, 'bold 30px "Josefin Sans"', '#222');
    centered(x, '146.52 MHz', w / 2, 116, '20px "Special Elite"', '#222');
    centered(x, 'Halvorsen Lookout', w / 2, 152, 'italic 600 22px "Cormorant Garamond"', '#333');
    centered(x, 'monitored 24 hrs', w / 2, 180, 'italic 600 19px "Cormorant Garamond"', '#555');
  }, { bg: '#eef0f2', pin: '#2a8a3a' });
  // bear notice
  sheet(800, 560, 300, 230, 0.06, (w) => {
    centered(x, 'BEARS ARE ACTIVE', w / 2, 46, 'bold 26px "Josefin Sans"', '#222');
    x.fillStyle = '#3a2a1a'; x.beginPath(); x.ellipse(w / 2, 110, 46, 26, 0, 0, 6.28); x.fill(); x.beginPath(); x.arc(w / 2 + 46, 96, 18, 0, 6.28); x.fill();
    for (const lx of [-30, -10, 14, 32]) x.fillRect(w / 2 + lx, 120, 9, 26);
    typed(x, 'Store all food in the tin.\nNever feed wildlife.', 26, 180, { size: 15, maxW: w - 40 });
  }, { bg: '#f4e48a' });
  // fishing licence stub + a newer hand-written note
  sheet(1060, 520, 200, 150, -0.1, (w) => {
    x.fillStyle = '#2a4a6a'; x.fillRect(0, 0, w, 34);
    centered(x, 'OREGON ANGLING', w / 2, 24, 'bold 16px "Josefin Sans"', '#eef');
    typed(x, '1979  RESIDENT\nNo. 0418823\nASH, DANIEL R.', 14, 64, { size: 15, maxW: w - 20 });
  }, { bg: '#e8e4d8', pin: '#d8a830' });
  sheet(1060, 700, 210, 130, 0.08, (w) => {
    hand(x, 'Tech —', 16, 40, { size: 30, font: 'Caveat', color: INK.black });
    hand(x, 'pump sticks, prime it twice.  — J.', 16, 74, { size: 26, font: 'Caveat', color: INK.black, maxW: w - 24 });
  }, { bg: '#f6f2e6', pin: '#2a5ab0' });
  // the polaroid (painted art swaps in when present)
  const pol = { x: 610, y: 700, r: 0.15 };
  x.save(); x.translate(pol.x, pol.y); x.rotate(pol.r);
  x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(-62, -66, 130, 150);
  x.fillStyle = '#f6f4ee'; x.fillRect(-66, -72, 130, 150);
  x.fillStyle = '#9ab0b8'; x.fillRect(-56, -62, 110, 104);
  x.fillStyle = '#6a7a6a'; x.fillRect(-56, 10, 110, 32);
  hand(x, 'the dock, 78', -50, 66, { size: 22, font: 'Caveat', color: INK.blue });
  x.restore();
  pin(pol.x - 8, pol.y - 72, '#d8a830');
  const t = tex(c);
  if (withPolaroid) withPolaroid(t, (img) => { x.save(); x.translate(pol.x, pol.y); x.rotate(pol.r); const s = Math.max(110 / img.width, 104 / img.height); const sw = 110 / s, sh = 104 / s; x.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, -56, -62, 110, 104); x.restore(); });
  return t;
});

// ------------------------------------------------------------------ newspaper (folded once)
const NEWS_FILL = 'The Forest Service said Tuesday that crews will be staged earlier this year after the driest spring on record east of the Cascades. Ranger districts from Sisters to Crescent are asking campers to keep fires small and drowned. County road crews expect the Kestrel road washout to be repaired by August. Residents reported a mild night and clear skies over the weekend. ';
export const newspaper = () => once('news', () => {
  const W = 800, H = 1040;
  const [c, x] = canvas(W, H);
  paper(x, W, H, { base: '#e4dfd0', age: 0.25, spots: 2 });
  centered(x, 'The Bulletin', W / 2, 92, 'bold 84px "Cormorant Garamond"', '#141414');
  x.fillStyle = '#141414'; x.fillRect(30, 112, W - 60, 3); x.fillRect(30, 146, W - 60, 1.5);
  x.font = '15px "Josefin Sans"'; x.fillStyle = '#222';
  x.fillText('CENTRAL OREGON', 34, 136); x.textAlign = 'right'; x.fillText('FRIDAY, JUNE 9, 1989  ·  25¢', W - 34, 136); x.textAlign = 'left';
  x.font = 'bold 50px "Cormorant Garamond"'; x.fillStyle = '#111';
  x.fillText('Dry spring puts fire', 34, 210); x.fillText('crews on early alert', 34, 262);
  // photo
  x.fillStyle = '#8a8a84'; x.fillRect(34, 290, 470, 300);
  for (let i = 0; i < 9000; i++) { const px = 34 + rnd() * 470, py = 290 + rnd() * 300; const d = py < 420 ? 0.2 : 0.55; x.fillStyle = `rgba(20,20,20,${d * rnd()})`; x.beginPath(); x.arc(px, py, 1.6, 0, 6.28); x.fill(); }
  x.fillStyle = '#2a2a2a';
  for (let i = 0; i < 16; i++) { const px = 40 + i * 30; x.beginPath(); x.moveTo(px, 590); x.lineTo(px + 15, 450 - (i % 4) * 22); x.lineTo(px + 30, 590); x.fill(); }
  x.font = 'italic 16px "Cormorant Garamond"'; x.fillStyle = '#333'; x.fillText('Smoke over the Metolius, last August. — Bulletin file photo', 34, 612);
  const column = (cx, cy, w, h, txt, size = 12.5) => {
    x.save(); x.beginPath(); x.rect(cx, cy - size, w, h); x.clip();
    x.font = `${size}px "Cormorant Garamond"`; x.fillStyle = '#222';
    let line = '', y = cy;
    const words = (txt + NEWS_FILL + NEWS_FILL + NEWS_FILL).split(' ');
    for (const w2 of words) { const t2 = line ? line + ' ' + w2 : w2; if (x.measureText(t2).width > w) { x.fillText(line, cx, y); y += size * 1.2; line = w2; if (y > cy + h) break; } else line = t2; }
    x.restore();
  };
  column(34, 650, 225, 360, 'BEND — ');
  column(279, 650, 225, 360, '');
  x.fillStyle = '#141414'; x.fillRect(524, 290, 1.5, 720);
  x.font = 'bold 27px "Cormorant Garamond"'; x.fillStyle = '#111';
  x.fillText('Basin relays to', 540, 316); x.fillText('reopen this summer', 540, 346);
  column(540, 376, 226, 270, 'KESTREL BASIN — The four mountain radio relays, silent since 1980, will be brought back on line by a seasonal technician, the project coordinator said. ');
  x.fillRect(540, 660, 226, 1.5);
  x.font = 'bold 24px "Cormorant Garamond"'; x.fillText('Weather', 540, 692);
  x.font = '15px "Josefin Sans"'; x.fillText('Sunny, highs near 78.', 540, 720); x.fillText('Lows 40. Winds light.', 540, 742);
  x.font = 'bold 24px "Cormorant Garamond"'; x.fillText('Classifieds', 540, 790);
  column(540, 816, 226, 190, 'SEASONAL TECHNICIAN WANTED. Remote radio relay maintenance, Kestrel Basin. Cabin provided. Solitude guaranteed. Call Halvorsen. — FOR SALE 1974 Ford pickup, runs. — LOST: gray cat, Shevlin Park. ', 13);
  // the ad, circled in blue ballpoint
  x.strokeStyle = 'rgba(30,44,120,0.85)'; x.lineWidth = 3;
  for (let k = 0; k < 2; k++) { x.beginPath(); x.ellipse(652 + k * 3, 842 - k * 2, 124, 40, -0.03 + k * 0.03, 0.2, 6.6); x.stroke(); }
  x.fillStyle = 'rgba(0,0,0,0.07)'; x.fillRect(0, H / 2, W, 3);
  return tex(c);
});

// ------------------------------------------------------------------ solitaire spread (transparent canvas)
export const solitaire = () => once('solitaire', () => {
  const W = 1024, H = 720;
  const [c, x] = canvas(W, H);
  const cw = 100, chh = 140;
  const suits = ['♠', '♥', '♦', '♣'], ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const card = (px, py, up, r, s, rot = 0) => {
    x.save(); x.translate(px + cw / 2, py + chh / 2); x.rotate(rot); x.translate(-cw / 2, -chh / 2);
    x.fillStyle = 'rgba(0,0,0,0.25)'; x.beginPath(); x.roundRect(3, 4, cw, chh, 9); x.fill();
    x.fillStyle = up ? '#f6f2e8' : '#9a2a24'; x.beginPath(); x.roundRect(0, 0, cw, chh, 9); x.fill();
    x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 1.2; x.stroke();
    if (!up) {
      x.strokeStyle = 'rgba(255,230,200,0.6)'; x.lineWidth = 1.5; x.strokeRect(8, 8, cw - 16, chh - 16);
      for (let i = -chh; i < cw + chh; i += 10) { x.beginPath(); x.moveTo(8 + i, 8); x.lineTo(8 + i + chh, 8 + chh); x.stroke(); }
    } else {
      const red = s === 1 || s === 2;
      x.fillStyle = red ? '#b0221a' : '#151515';
      x.font = 'bold 30px "Josefin Sans"'; x.fillText(ranks[r], 8, 32);
      x.font = '26px serif'; x.fillText(suits[s], 9, 60);
      x.font = '58px serif'; x.textAlign = 'center'; x.fillText(suits[s], cw / 2 + 6, chh / 2 + 30); x.textAlign = 'left';
    }
    x.restore();
  };
  // seven columns cascading
  for (let col = 0; col < 7; col++) {
    for (let k = 0; k <= col; k++) {
      const up = k === col;
      card(260 + col * 108, 20 + k * 26, up, (col * 5 + k * 3 + 6) % 13, (col + k) % 4, rr(-0.03, 0.03));
    }
  }
  // stock + waste
  for (let k = 0; k < 4; k++) card(18 + k * 1.5, 30 - k * 1.5, false, 0, 0, 0.02);
  card(120, 40, true, 11, 1, -0.06); card(138, 42, true, 2, 3, 0.04);
  // foundations
  card(20, 220, true, 0, 0, 0.05); card(20, 380, true, 1, 2, -0.04);
  // a stray card off to the side, half turned
  card(150, 560, true, 6, 2, 0.6);
  return tex(c);
});

// ------------------------------------------------------------------ paperback cover
export const paperback = (key, title, author, bg, fg, art) => once('pb' + key, () => {
  const W = 360, H = 540;
  const [c, x] = canvas(W, H);
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  if (art) art(x, W, H);
  x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(0, 0, W, 150);
  x.textAlign = 'center'; x.fillStyle = fg;
  x.font = 'bold 40px "Cormorant Garamond"';
  title.split('\n').forEach((l, i) => x.fillText(l, W / 2, 64 + i * 42));
  x.font = '18px "Josefin Sans"'; x.fillText(author.toUpperCase(), W / 2, H - 30);
  fibers(x, W, H, 2500, 0.08);
  // creased spine edge and worn corners
  x.fillStyle = 'rgba(255,255,255,0.18)'; for (let i = 0; i < 6; i++) x.fillRect(4 + i * 3, rr(0, H), 1.5, rr(30, 120));
  x.fillStyle = 'rgba(255,255,255,0.25)'; x.beginPath(); x.moveTo(W, 0); x.lineTo(W - 18, 0); x.lineTo(W, 16); x.fill();
  return tex(c);
});

// ------------------------------------------------------------------ book spines for a whole shelf (transparent strip)
const TITLES = [
  'Moby-Dick', 'Walden', 'White Fang', 'Leaves of Grass', 'Western Trees', 'Knots & Splices', 'Wild Edibles of the Northwest',
  'Small Engine Repair', 'Star Charts', 'Birds of Oregon', 'Collected Poems', 'Pacific Weather', 'First Aid', 'Tide & Timber',
  'The Call of the Wild', 'Antenna Theory', 'Fly Tying', 'Oregon Atlas', 'Mushrooms', 'The Odyssey', 'Canning & Curing',
  'Two Years Before the Mast', 'Basic Electronics', 'Trail Guide: Cascades', 'The Sea-Wolf', 'Night Sky', 'Logbook 1977',
  'Logbook 1978', 'Treasure Island', 'Kidnapped', 'Geology of Oregon', 'Ham Radio Handbook', 'Cribbage Rules', 'Snowshoeing',
];
let titleIx = 0;
export function spineStrip(key, books, wM, hM) {
  return once('spine' + key, () => {
    const PX = 900; // px per metre
    const W = Math.ceil(wM * PX), H = Math.ceil(hM * PX);
    const [c, x] = canvas(W, H);
    x.clearRect(0, 0, W, H);
    for (const bk of books) {
      if (bk.skip) continue;
      const x0 = Math.round(bk.u0 * PX), x1 = Math.round(bk.u1 * PX), w = x1 - x0;
      const h = Math.round(bk.h * PX), y0 = H - h;
      const col = '#' + bk.color.getHexString();
      x.fillStyle = col; x.fillRect(x0, y0, w, h);
      // rounded-spine shading
      const g = x.createLinearGradient(x0, 0, x1, 0);
      g.addColorStop(0, 'rgba(0,0,0,0.35)'); g.addColorStop(0.3, 'rgba(255,255,255,0.08)'); g.addColorStop(0.7, 'rgba(0,0,0,0.0)'); g.addColorStop(1, 'rgba(0,0,0,0.4)');
      x.fillStyle = g; x.fillRect(x0, y0, w, h);
      const light = bk.color.r + bk.color.g + bk.color.b > 1.5;
      const ink = light ? '#2a2018' : (rnd() < 0.5 ? '#e8cf8a' : '#efe6d2');
      // bands
      const style = (bk.style ?? Math.floor(rnd() * 4));
      x.fillStyle = ink;
      if (style === 0) { x.fillRect(x0 + 2, y0 + 10, w - 4, 2); x.fillRect(x0 + 2, y0 + 16, w - 4, 1); x.fillRect(x0 + 2, H - 18, w - 4, 2); x.fillRect(x0 + 2, H - 24, w - 4, 1); }
      if (style === 1) { x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(x0, y0 + 14, w, 22); x.fillRect(x0, H - 40, w, 22); x.fillStyle = ink; }
      if (style === 2) { x.fillRect(x0 + 1, y0 + 6, w - 2, 1.5); x.fillRect(x0 + 1, H - 8, w - 2, 1.5); }
      // title runs bottom-to-top, like most spines here
      const title = bk.title || TITLES[titleIx++ % TITLES.length];
      const fs = Math.max(9, Math.min(w * 0.62, 22));
      x.save(); x.translate(x0 + w / 2 + fs * 0.36, H - 30 - (style === 1 ? 14 : 0)); x.rotate(-Math.PI / 2);
      x.font = `${style === 3 ? '600 ' : 'bold '}${fs}px ${style === 3 ? '"Josefin Sans"' : '"Cormorant Garamond"'}`;
      x.fillStyle = ink;
      let t = title;
      const maxL = h - 70;
      while (x.measureText(t).width > maxL && t.length > 3) t = t.slice(0, -2);
      if (t !== title) t = t.replace(/\s*\S?$/, '') || title.slice(0, 4);
      x.fillText(t, 0, 0);
      x.restore();
      // publisher mark
      x.fillStyle = ink; x.globalAlpha = 0.7; x.fillRect(x0 + w / 2 - 3, H - 12, 6, 4); x.globalAlpha = 1;
      // scuffs
      for (let i = 0; i < 5; i++) { x.fillStyle = `rgba(255,255,255,${rnd() * 0.12})`; x.fillRect(x0 + rnd() * w, y0 + rnd() * h, 1.5, rr(4, 20)); }
    }
    const t = tex(c);
    return t;
  });
}

// ------------------------------------------------------------------ can + jar labels (atlas, 4 x 2 cells)
export const LABELS = ['beans', 'soup', 'peaches', 'hash', 'coffee', 'milk', 'honey', 'jam'];
export const labelAtlas = () => once('labels', () => {
  const CW = 256, CH = 256, W = CW * 4, H = CH * 2;
  const [c, x] = canvas(W, H);
  const defs = {
    beans: ['#b8321f', '#f2d98a', 'HOMESTEAD', 'BAKED BEANS', (cx, cy) => { x.fillStyle = '#6a2a14'; for (let i = 0; i < 9; i++) { x.beginPath(); x.ellipse(cx - 22 + (i % 3) * 22, cy - 12 + Math.floor(i / 3) * 14, 9, 6, 0.4, 0, 6.28); x.fill(); } }],
    soup: ['#d8d2c2', '#b0221a', 'GRANGE', 'TOMATO SOUP', (cx, cy) => { x.fillStyle = '#c8a040'; x.beginPath(); x.arc(cx, cy, 20, 0, 6.28); x.fill(); x.fillStyle = '#b0221a'; x.beginPath(); x.arc(cx, cy, 14, 0, 6.28); x.fill(); }],
    peaches: ['#f0b050', '#5a2a14', 'SUNNYSIDE', 'CLING PEACHES', (cx, cy) => { x.fillStyle = '#e8743a'; x.beginPath(); x.arc(cx - 10, cy, 18, 0, 6.28); x.fill(); x.beginPath(); x.arc(cx + 14, cy + 4, 15, 0, 6.28); x.fill(); x.fillStyle = '#3a6a2a'; x.beginPath(); x.ellipse(cx, cy - 20, 10, 5, -0.5, 0, 6.28); x.fill(); }],
    hash: ['#2a5a3a', '#f2e6c0', 'TRAILHAND', 'CORNED BEEF HASH', (cx, cy) => { x.fillStyle = '#8a5a3a'; x.fillRect(cx - 26, cy - 12, 52, 26); x.fillStyle = '#c8a070'; for (let i = 0; i < 12; i++) x.fillRect(cx - 24 + rnd() * 46, cy - 10 + rnd() * 20, 5, 4); }],
    coffee: ['#1e2a4a', '#e8c070', 'HILLTOP', 'COFFEE  ·  1 LB', (cx, cy) => { x.fillStyle = '#e8c070'; x.beginPath(); x.moveTo(cx - 30, cy + 14); x.lineTo(cx - 8, cy - 18); x.lineTo(cx + 6, cy - 2); x.lineTo(cx + 16, cy - 12); x.lineTo(cx + 30, cy + 14); x.fill(); }],
    milk: ['#e8e6de', '#2a4a8a', 'MEADOW', 'EVAPORATED MILK', (cx, cy) => { x.fillStyle = '#2a4a8a'; x.beginPath(); x.ellipse(cx, cy, 26, 16, 0, 0, 6.28); x.fill(); x.fillStyle = '#e8e6de'; x.font = 'bold 18px "Josefin Sans"'; x.textAlign = 'center'; x.fillText('M', cx, cy + 7); }],
    honey: null, jam: null,
  };
  LABELS.forEach((k, i) => {
    const ox = (i % 4) * CW, oy = Math.floor(i / 4) * CH;
    x.save(); x.translate(ox, oy); x.beginPath(); x.rect(0, 0, CW, CH); x.clip();
    const d = defs[k];
    if (d) {
      // tin: ridged metal ends, printed label in the middle (design repeats front and back)
      const mg = x.createLinearGradient(0, 0, 0, CH);
      mg.addColorStop(0, '#9a9a94'); mg.addColorStop(0.5, '#d8d8d0'); mg.addColorStop(1, '#8a8a84');
      x.fillStyle = mg; x.fillRect(0, 0, CW, CH);
      x.fillStyle = d[0]; x.fillRect(0, 26, CW, CH - 52);
      for (const cx of [CW * 0.25, CW * 0.75]) {
        x.fillStyle = d[1]; x.textAlign = 'center';
        x.font = 'bold 19px "Josefin Sans"'; x.fillText(d[2], cx, 64);
        d[4](cx, 118);
        x.font = 'bold 15px "Josefin Sans"';
        const words = d[3].split(' ');
        x.fillText(words.slice(0, 2).join(' '), cx, 176); if (words.length > 2) x.fillText(words.slice(2).join(' '), cx, 196);
      }
      x.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 4; y < 26; y += 5) { x.fillRect(0, y, CW, 1); x.fillRect(0, CH - y, CW, 1); }
      fibers(x, CW, CH, 800, 0.08);
    } else {
      // jar: glass with contents, paper label with handwriting, a metal lid at the top
      x.fillStyle = k === 'honey' ? '#c8861e' : '#6a1a2a'; x.fillRect(0, 0, CW, CH);
      x.fillStyle = 'rgba(255,255,255,0.18)'; x.fillRect(20, 0, 14, CH); x.fillRect(CW / 2 + 20, 0, 14, CH);
      x.fillStyle = '#c8c4b8'; x.fillRect(0, 0, CW, 36);
      x.fillStyle = 'rgba(0,0,0,0.2)'; for (let y = 4; y < 36; y += 6) x.fillRect(0, y, CW, 1.5);
      for (const cx of [CW * 0.25, CW * 0.75]) {
        x.fillStyle = '#efe6cc'; x.fillRect(cx - 50, 100, 100, 70);
        x.strokeStyle = 'rgba(80,50,20,0.4)'; x.strokeRect(cx - 46, 104, 92, 62);
        hand(x, k === 'honey' ? 'Honey' : 'Huckleberry', cx - 42, 134, { size: k === 'honey' ? 30 : 22, font: 'Caveat', weight: 600, color: INK.black });
        hand(x, k === 'honey' ? "'88" : "Aug '88", cx - 30, 160, { size: 20, font: 'Caveat', color: INK.black });
      }
    }
    x.restore();
  });
  const t = tex(c);
  return t;
});
// uv rect of a label cell: [u0, v0, u1, v1] (flipY: canvas row 0 is the top)
export const labelCell = (name) => {
  const i = LABELS.indexOf(name);
  const u0 = (i % 4) / 4, row = Math.floor(i / 4);
  return [u0, 1 - (row + 1) / 2, u0 + 0.25, 1 - row / 2];
};

// ------------------------------------------------------------------ clock faces
export const clockFace = (kind = 'wall') => once('clock' + kind, () => {
  const S = 512;
  const [c, x] = canvas(S, S);
  const r = S / 2;
  x.fillStyle = kind === 'wall' ? '#efe6cf' : '#f2eee2'; x.fillRect(0, 0, S, S);
  fibers(x, S, S, 1800, 0.05);
  const g = x.createRadialGradient(r, r, r * 0.4, r, r, r);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(90,60,20,0.3)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  x.strokeStyle = '#1a1a1a'; x.fillStyle = '#1a1a1a';
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2, big = i % 5 === 0;
    x.lineWidth = big ? 7 : 2.5;
    x.beginPath(); x.moveTo(r + Math.sin(a) * r * (big ? 0.78 : 0.84), r - Math.cos(a) * r * (big ? 0.78 : 0.84)); x.lineTo(r + Math.sin(a) * r * 0.9, r - Math.cos(a) * r * 0.9); x.stroke();
  }
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = kind === 'wall' ? '600 62px "Cormorant Garamond"' : 'bold 54px "Josefin Sans"';
  for (let i = 1; i <= 12; i++) { const a = (i / 12) * Math.PI * 2; x.fillText(String(i), r + Math.sin(a) * r * 0.64, r - Math.cos(a) * r * 0.64 + 4); }
  x.font = kind === 'wall' ? 'italic 600 30px "Cormorant Garamond"' : 'bold 22px "Josefin Sans"';
  x.fillStyle = kind === 'wall' ? '#6a2a22' : '#3a5a6a';
  x.fillText(kind === 'wall' ? 'Ingraham' : 'BIG BEN', r, r + r * 0.34);
  return tex(c);
});

// ------------------------------------------------------------------ framed relay-network chart (blueprint-ish)
export const networkChart = () => once('netchart', () => {
  const W = 760, H = 560;
  const [c, x] = canvas(W, H);
  x.fillStyle = '#ece6d2'; x.fillRect(0, 0, W, H);
  fibers(x, W, H, 3000, 0.05);
  x.strokeStyle = 'rgba(60,90,130,0.15)'; x.lineWidth = 1;
  for (let i = 0; i < W; i += 20) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, H); x.stroke(); }
  for (let i = 0; i < H; i += 20) { x.beginPath(); x.moveTo(0, i); x.lineTo(W, i); x.stroke(); }
  x.fillStyle = '#1e3050'; x.font = 'bold 26px "Josefin Sans"'; x.fillText('KESTREL BASIN VHF RELAY NETWORK', 30, 50);
  x.font = '15px "Josefin Sans"'; x.fillText('U.S.F.S. COMMUNICATIONS  ·  DWG. KB-3  ·  REV. 1976', 30, 76);
  const nodes = { H: [660, 130, 'HALVORSEN LO'], A: [130, 300, 'A  BIRCH RIDGE'], B: [360, 200, 'B  MIRROR LAKE'], C: [560, 250, 'C  GUARD STN'], D: [470, 450, 'D  ORRIN DAM'], K: [220, 430, 'KESTREL BASE'] };
  x.strokeStyle = '#1e3050'; x.lineWidth = 2;
  x.setLineDash([10, 6]);
  for (const [a, b] of [['K', 'A'], ['A', 'B'], ['B', 'C'], ['C', 'H'], ['K', 'D'], ['D', 'C'], ['B', 'H']]) { x.beginPath(); x.moveTo(nodes[a][0], nodes[a][1]); x.lineTo(nodes[b][0], nodes[b][1]); x.stroke(); }
  x.setLineDash([]);
  for (const k of Object.keys(nodes)) {
    const [nx, ny, lab] = nodes[k];
    x.fillStyle = '#ece6d2'; x.beginPath(); x.arc(nx, ny, 16, 0, 6.28); x.fill(); x.stroke();
    x.fillStyle = '#1e3050';
    x.beginPath(); x.moveTo(nx, ny - 10); x.lineTo(nx - 7, ny + 8); x.lineTo(nx + 7, ny + 8); x.closePath(); x.fill();
    x.font = 'bold 15px "Josefin Sans"'; x.fillText(lab, nx + 22, ny + 5);
  }
  x.font = '17px "Special Elite"';
  x.fillText('ALL STATIONS: CH 3  146.52 MHz', 30, H - 60);
  x.fillText('RETRANSMIT ANY CARRIER ON CH 3', 30, H - 34);
  hand(x, 'keep these ON', 470, H - 40, { size: 34, font: 'Reenie Beanie', color: INK.pencil });
  return tex(c);
});

// ------------------------------------------------------------------ pencil height marks on the door frame
export const HEIGHT_MARKS = [['LIL 5', '6/76', 1.07], ['LIL 6', '6/77', 1.14], ['LIL 7', '6/78', 1.2], ['LIL 8', '6/79', 1.27]];
export const heightMarks = (y0, y1) => once('heights', () => {
  const W = 300, H = 700;
  const [c, x] = canvas(W, H);
  x.fillStyle = '#8a6a48'; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 60; i++) { x.strokeStyle = `rgba(${rnd() < 0.5 ? '60,36,18' : '255,220,170'},${0.06 + rnd() * 0.08})`; x.lineWidth = 1 + rnd() * 2; x.beginPath(); const px = rnd() * W; x.moveTo(px, 0); x.bezierCurveTo(px + rr(-6, 6), H * 0.3, px + rr(-6, 6), H * 0.7, px + rr(-4, 4), H); x.stroke(); }
  // a paler worn band where hands push the frame
  x.fillStyle = 'rgba(200,170,120,0.08)'; x.fillRect(0, H * 0.25, W, H * 0.2);
  for (const [who, when, m] of HEIGHT_MARKS) {
    const y = H - ((m - y0) / (y1 - y0)) * H;
    x.strokeStyle = 'rgba(52,50,52,0.8)'; x.lineWidth = 3.5; x.beginPath(); x.moveTo(W * 0.2, y); x.lineTo(W * 0.75, y + rr(-2, 2)); x.stroke();
    hand(x, who, W * 0.2, y - 8, { size: 44, font: 'Reenie Beanie', color: 'rgba(52,50,56,0.85)', wobble: 0.6 });
    hand(x, when, W * 0.56, y - 8, { size: 36, font: 'Reenie Beanie', color: 'rgba(52,50,56,0.75)', wobble: 0.6 });
  }
  return tex(c);
});

// ------------------------------------------------------------------ supply list (pinned in the kitchen)
export const supplyList = () => once('supply', () => {
  const W = 360, H = 560;
  const [c, x] = canvas(W, H);
  paper(x, W, H, { base: '#f3edd9', age: 0.3, spots: 2 });
  ruled(x, W, H, 70, 36, {});
  const o = { size: 32, font: 'Caveat', weight: 600, color: INK.blue };
  hand(x, 'NEED — town run', 22, 50, { ...o, color: INK.black });
  const items = ['coffee (2)', 'matches', 'lamp oil', 'D batteries x8', 'flour, oats', 'eggs if they keep', 'peaches!', 'stamps', 'call M?'];
  items.forEach((t, i) => hand(x, '· ' + t, 22, 100 + i * 36, o));
  x.strokeStyle = INK.blue; x.lineWidth = 2.5; x.beginPath(); x.moveTo(22, 100 + 8 * 36 - 10); x.lineTo(130, 100 + 8 * 36 - 12); x.stroke();
  x.beginPath(); x.moveTo(22, 100 - 10); x.lineTo(150, 100 - 12); x.stroke();
  return tex(c);
});

// ------------------------------------------------------------------ pressed flower in a little frame
export const pressedFlower = () => once('flower', () => {
  const W = 300, H = 380;
  const [c, x] = canvas(W, H);
  paper(x, W, H, { base: '#efe8d6', age: 0.5, spots: 3 });
  x.strokeStyle = '#5a6a3a'; x.lineWidth = 3; x.beginPath(); x.moveTo(150, 330); x.bezierCurveTo(140, 260, 160, 200, 150, 140); x.stroke();
  for (const [lx, ly, a] of [[150, 260, -0.8], [150, 220, 0.9], [150, 290, 0.7]]) { x.save(); x.translate(lx, ly); x.rotate(a); x.fillStyle = '#6a7a42'; x.beginPath(); x.ellipse(18, 0, 22, 7, 0, 0, 6.28); x.fill(); x.restore(); }
  for (let i = 0; i < 6; i++) { x.save(); x.translate(150, 130); x.rotate((i / 6) * 6.28); x.fillStyle = i % 2 ? '#8a5aa0' : '#7a4a92'; x.beginPath(); x.ellipse(0, -26, 12, 26, 0, 0, 6.28); x.fill(); x.restore(); }
  x.fillStyle = '#e8c040'; x.beginPath(); x.arc(150, 130, 9, 0, 6.28); x.fill();
  hand(x, 'lupine — Birch Ridge', 50, 365, { size: 24, font: 'Caveat', color: INK.faded });
  return tex(c);
});

// ------------------------------------------------------------------ an oil painting: the lake at dusk
export const lakePainting = () => once('painting', () => {
  const W = 640, H = 460;
  const [c, x] = canvas(W, H);
  const sky = x.createLinearGradient(0, 0, 0, H * 0.55);
  sky.addColorStop(0, '#3a3a5a'); sky.addColorStop(0.55, '#c87a5a'); sky.addColorStop(1, '#f0b878');
  x.fillStyle = sky; x.fillRect(0, 0, W, H * 0.6);
  x.fillStyle = '#5a4a6a';
  x.beginPath(); x.moveTo(0, H * 0.46); x.lineTo(120, H * 0.28); x.lineTo(210, H * 0.4); x.lineTo(330, H * 0.2); x.lineTo(470, H * 0.42); x.lineTo(560, H * 0.32); x.lineTo(W, H * 0.44); x.lineTo(W, H * 0.6); x.lineTo(0, H * 0.6); x.fill();
  x.fillStyle = '#e8e0e8'; x.beginPath(); x.moveTo(330, H * 0.2); x.lineTo(305, H * 0.26); x.lineTo(320, H * 0.25); x.lineTo(335, H * 0.27); x.lineTo(352, H * 0.25); x.fill();
  const water = x.createLinearGradient(0, H * 0.6, 0, H);
  water.addColorStop(0, '#d89a6a'); water.addColorStop(1, '#2a3048');
  x.fillStyle = water; x.fillRect(0, H * 0.58, W, H * 0.42);
  x.fillStyle = '#1e2a24';
  for (let i = 0; i < 40; i++) { const px = i * 17 - 10, th = 40 + ((i * 37) % 50); x.beginPath(); x.moveTo(px, H * 0.62); x.lineTo(px + 9, H * 0.62 - th); x.lineTo(px + 18, H * 0.62); x.fill(); }
  // reflections + brush strokes
  for (let i = 0; i < 900; i++) {
    const px = rnd() * W, py = rnd() * H;
    x.fillStyle = py > H * 0.62 ? `rgba(${rnd() < 0.5 ? '240,190,130' : '40,50,70'},${rnd() * 0.18})` : `rgba(255,${200 + rnd() * 50},${150 + rnd() * 60},${rnd() * 0.08})`;
    x.fillRect(px, py, 6 + rnd() * 18, 2 + rnd() * 2);
  }
  x.fillStyle = 'rgba(30,20,10,0.6)'; x.font = 'italic 18px "Cormorant Garamond"'; x.fillText('R.A.H.', W - 70, H - 16);
  return tex(c);
});

// ------------------------------------------------------------------ wood floor, planks with wear (one texture for the whole room)
export const plankFloor = (wM, dM, opts = {}) => once('floor', () => {
  const PX = 180;
  const W = Math.round(wM * PX), H = Math.round(dM * PX);
  const [c, x] = canvas(W, H);
  const pw = 0.2 * PX;
  const tones = ['#9a7650', '#a07a52', '#946e48', '#8e6a46', '#a5805a', '#977250'];
  for (let i = 0; i * pw < W; i++) {
    const x0 = i * pw;
    // two or three boards per run, staggered butt joints
    let y = -((i * 97) % 5) * 0.37 * PX;
    while (y < H) {
      const len = (1.6 + ((i * 13 + Math.floor(y)) % 7) * 0.3) * PX;
      const tone = tones[Math.floor(rnd() * tones.length)];
      x.fillStyle = tone; x.fillRect(x0, y, pw, len);
      // grain
      for (let k = 0; k < 9; k++) {
        x.strokeStyle = `rgba(${rnd() < 0.6 ? '60,36,18' : '200,160,110'},${0.08 + rnd() * 0.12})`; x.lineWidth = 0.8 + rnd() * 1.6;
        const gx = x0 + 2 + rnd() * (pw - 4);
        x.beginPath(); x.moveTo(gx, y);
        for (let s = 0; s <= 8; s++) x.lineTo(gx + Math.sin(s * 0.9 + k) * rr(0.5, 2.5), y + (len * s) / 8);
        x.stroke();
      }
      if (rnd() < 0.35) { // knot
        const kx = x0 + rr(8, pw - 8), ky = y + rr(20, len - 20);
        for (let r = 9; r > 1; r -= 2) { x.strokeStyle = `rgba(70,40,20,${0.25 + (9 - r) * 0.05})`; x.lineWidth = 1.4; x.beginPath(); x.ellipse(kx, ky, r * 0.7, r * 1.4, 0, 0, 6.28); x.stroke(); }
        x.fillStyle = 'rgba(60,34,16,0.6)'; x.beginPath(); x.ellipse(kx, ky, 2.5, 4, 0, 0, 6.28); x.fill();
      }
      // butt joint + nails
      x.fillStyle = 'rgba(30,18,8,0.55)'; x.fillRect(x0, y, pw, 1.5);
      x.fillStyle = 'rgba(40,32,26,0.35)';
      for (const ny of [y + 7, y + len - 7]) for (const nx of [x0 + 9, x0 + pw - 9]) { x.beginPath(); x.arc(nx, ny, 1.1, 0, 6.28); x.fill(); }
      y += len;
    }
    // seam
    x.fillStyle = 'rgba(25,14,6,0.8)'; x.fillRect(x0, 0, 1.8, H);
    x.fillStyle = 'rgba(255,220,170,0.08)'; x.fillRect(x0 + 2, 0, 1.2, H);
  }
  // wear: a pale trodden path from the door to the table, desk and stove; grime along the walls
  const worn = (cx, cz, rx, rz, a) => {
    const [px, py] = [(cx / wM + 0.5) * W, (cz / dM + 0.5) * H];
    const g = x.createRadialGradient(px, py, 0, px, py, Math.max(rx, rz) * PX);
    g.addColorStop(0, `rgba(215,180,130,${a})`); g.addColorStop(1, 'rgba(215,180,130,0)');
    x.save(); x.translate(px, py); x.scale(rx / Math.max(rx, rz), rz / Math.max(rx, rz)); x.translate(-px, -py);
    x.fillStyle = g; x.fillRect(px - Math.max(rx, rz) * PX, py - Math.max(rx, rz) * PX, Math.max(rx, rz) * PX * 2, Math.max(rx, rz) * PX * 2); x.restore();
  };
  for (const [cx, cz, rx, rz, a] of opts.wear || []) worn(cx, cz, rx, rz, a);
  const edge = 0.35 * PX;
  for (const [gx, gy, gw, gh, dir] of [[0, 0, W, edge, 'down'], [0, H - edge, W, edge, 'up'], [0, 0, edge, H, 'right'], [W - edge, 0, edge, H, 'left']]) {
    const g = dir === 'down' ? x.createLinearGradient(0, 0, 0, edge) : dir === 'up' ? x.createLinearGradient(0, H, 0, H - edge) : dir === 'right' ? x.createLinearGradient(0, 0, edge, 0) : x.createLinearGradient(W, 0, W - edge, 0);
    g.addColorStop(0, 'rgba(40,24,12,0.35)'); g.addColorStop(1, 'rgba(40,24,12,0)');
    x.fillStyle = g; x.fillRect(gx, gy, gw, gh);
  }
  // scorch marks before the stove, a water stain by the sink, a dark ring where a pot sat
  for (const [cx, cz, r, col] of opts.stains || []) {
    const [px, py] = [(cx / wM + 0.5) * W, (cz / dM + 0.5) * H];
    for (let i = 0; i < (col === 'scorch' ? 14 : 1); i++) {
      const g = x.createRadialGradient(px + rr(-r, r) * PX * 0.6, py + rr(-r, r) * PX * 0.6, 0, px, py, r * PX * (col === 'scorch' ? 0.25 : 1));
      g.addColorStop(0, col === 'scorch' ? 'rgba(20,12,6,0.5)' : col === 'water' ? 'rgba(60,40,24,0.28)' : 'rgba(40,24,12,0.3)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.beginPath(); x.arc(px, py, r * PX, 0, 6.28); x.fill();
    }
  }
  // boot scuffs
  for (let i = 0; i < 140; i++) { x.strokeStyle = `rgba(30,20,10,${rnd() * 0.12})`; x.lineWidth = 1 + rnd() * 2; const px = rnd() * W, py = rnd() * H; x.beginPath(); x.moveTo(px, py); x.lineTo(px + rr(-14, 14), py + rr(-4, 4)); x.stroke(); }
  return tex(c);
});

// ------------------------------------------------------------------ gingham oilcloth
export const gingham = () => once('gingham', () => {
  const S = 512, n = 16, cell = S / n;
  const [c, x] = canvas(S, S);
  x.fillStyle = '#efe8d8'; x.fillRect(0, 0, S, S);
  x.fillStyle = 'rgba(150,52,42,0.36)';
  for (let i = 0; i < n; i += 2) { x.fillRect(i * cell, 0, cell, S); x.fillRect(0, i * cell, S, cell); }
  x.fillStyle = 'rgba(120,34,26,0.28)';
  for (let i = 0; i < n; i += 2) for (let j = 0; j < n; j += 2) x.fillRect(i * cell, j * cell, cell, cell);
  for (let i = 0; i < 2500; i++) { x.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.05)'; x.fillRect(rnd() * S, rnd() * S, 2, 2); }
  coffeeRing(x, S * 0.3, S * 0.62, 30, 0.18);
  return tex(c, { repeat: [3, 2] });
});

// ------------------------------------------------------------------ textiles: rag rug, striped towel, knit throw, wool sock
export const ragRug = () => once('ragrug', () => {
  const W = 512, H = 320;
  const [c, x] = canvas(W, H);
  const cols = ['#7a3a30', '#c8a878', '#4a5a6a', '#a8603a', '#e0d0b0', '#5a4a3a', '#6a7a5a', '#b84a3a'];
  for (let y = 0; y < H; y += 8) {
    for (let px = 0; px < W;) {
      const w = 14 + rnd() * 40;
      x.fillStyle = cols[Math.floor(rnd() * cols.length)]; x.fillRect(px, y, w, 8);
      x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(px, y + 6, w, 2);
      px += w;
    }
  }
  for (let i = 0; i < 3000; i++) { x.fillStyle = `rgba(255,255,255,${rnd() * 0.1})`; x.fillRect(rnd() * W, rnd() * H, 3, 1); }
  // warp threads at the fringe
  x.fillStyle = '#e8dcc0'; for (let y = 0; y < H; y += 6) { x.fillRect(0, y, 14, 2); x.fillRect(W - 14, y, 14, 2); }
  return tex(c);
});
export const stripedTowel = (a = '#e8e0cc', b = '#a8321e') => once('towel' + a + b, () => {
  const W = 256, H = 256;
  const [c, x] = canvas(W, H);
  x.fillStyle = a; x.fillRect(0, 0, W, H);
  x.fillStyle = b; for (const y of [24, 40, 210, 226]) x.fillRect(0, y, W, 8);
  for (let i = 0; i < 5000; i++) { x.fillStyle = `rgba(0,0,0,${rnd() * 0.08})`; x.fillRect(rnd() * W, rnd() * H, 1, 2); }
  return tex(c);
});
export const knit = (base = '#8a7a5a', alt = '#c8b890') => once('knit' + base, () => {
  const W = 256, H = 256;
  const [c, x] = canvas(W, H);
  x.fillStyle = base; x.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 10) for (let px = 0; px < W; px += 10) {
    x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 1.5;
    x.beginPath(); x.moveTo(px, y); x.lineTo(px + 5, y + 10); x.lineTo(px + 10, y); x.stroke();
  }
  x.fillStyle = alt; for (const y of [60, 70, 180, 190]) x.fillRect(0, y, W, 6);
  for (let px = 0; px < W; px += 20) { x.fillStyle = alt; x.beginPath(); x.moveTo(px, 120); x.lineTo(px + 10, 110); x.lineTo(px + 20, 120); x.lineTo(px + 10, 130); x.fill(); }
  return tex(c);
});

// a mirror: dim reflection of the room — log rows, a bright window, silvering worn at the corners
export const mirrorTex = () => once('mirror', () => {
  const W = 256, H = 340;
  const [c, x] = canvas(W, H);
  const g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#6a6058'); g.addColorStop(1, '#3a3430');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (let y = 10; y < H; y += 34) { x.fillStyle = 'rgba(120,80,50,0.35)'; x.fillRect(0, y, W, 24); x.fillStyle = 'rgba(160,140,110,0.25)'; x.fillRect(0, y + 24, W, 4); }
  x.fillStyle = 'rgba(220,230,220,0.55)'; x.fillRect(150, 70, 70, 90);
  x.fillStyle = 'rgba(80,80,70,0.6)'; x.fillRect(183, 70, 4, 90); x.fillRect(150, 112, 70, 4);
  const s = x.createLinearGradient(0, 0, W, H);
  s.addColorStop(0.2, 'rgba(255,255,255,0)'); s.addColorStop(0.45, 'rgba(255,255,255,0.18)'); s.addColorStop(0.55, 'rgba(255,255,255,0)');
  x.fillStyle = s; x.fillRect(0, 0, W, H);
  for (const [cx, cy] of [[0, 0], [W, 0], [0, H], [W, H]]) { const r = x.createRadialGradient(cx, cy, 0, cx, cy, 70); r.addColorStop(0, 'rgba(30,24,18,0.8)'); r.addColorStop(1, 'rgba(30,24,18,0)'); x.fillStyle = r; x.fillRect(0, 0, W, H); }
  return tex(c);
});

// small printed labels: matchbox, battery, etc.
export const smallLabel = (key, w, h, draw) => once('lbl' + key, () => {
  const [c, x] = canvas(w, h);
  draw(x, w, h);
  return tex(c);
});
