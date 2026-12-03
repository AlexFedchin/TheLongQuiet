// Old paper for the notes you read full screen, painted on a canvas to the size of the sheet: yellowed toward the
// edges, fibres and foxing spots, fold creases, the odd water stain or coffee ring, a torn deckled edge and a soft
// dog-ear. Each note gets its own sheet (seeded by its title). Also Lily's crayon drawing (no text in images: every
// word on it is drawn on the canvas with a handwriting font).

function rngFrom(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const cache = new Map();

// A data URL of a sheet `w` x `h` (CSS px). kind: 'typed' (bond letter paper), 'hand' (cream, faint ruled lines),
// 'school' (wide-ruled school paper with a margin line, for Lily).
export function paperImage(seed, w, h, kind = 'typed') {
  const key = `${seed}|${w}|${h}|${kind}`;
  if (cache.has(key)) return cache.get(key);
  const r = rngFrom(seed + kind), dpr = Math.min(2, window.devicePixelRatio || 1);
  const c = document.createElement('canvas');
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  const x = c.getContext('2d');
  x.scale(dpr, dpr);
  // the torn outline: a jittered rectangle, a few nicks, one dog-eared corner folded back
  const ear = r() < 0.7 ? 18 + r() * 26 : 0, earCorner = (r() * 4) | 0;
  const path = () => {
    const pts = [], jig = (n, ax, ay, bx, by, nx, ny) => {
      for (let i = 0; i <= n; i++) {
        const t = i / n, o = (r() - 0.5) * 2.2 + (r() < 0.04 ? -r() * 5 : 0);
        pts.push([ax + (bx - ax) * t + nx * o, ay + (by - ay) * t + ny * o]);
      }
    };
    const m = 6, corners = [[m, m], [w - m, m], [w - m, h - m], [m, h - m]];
    for (let k = 0; k < 4; k++) {
      const [ax, ay] = corners[k], [bx, by] = corners[(k + 1) % 4];
      const nx = by - ay ? Math.sign(ay - by) * -1 : 0, ny = bx - ax ? Math.sign(bx - ax) * -1 : 0;
      let sx = ax, sy = ay, ex = bx, ey = by;
      const L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L;
      if (ear && k === earCorner) { sx += ux * ear; sy += uy * ear; }
      if (ear && (k + 1) % 4 === earCorner) { ex -= ux * ear; ey -= uy * ear; }
      jig(Math.round(L / 7), sx, sy, ex, ey, -ny || nx, nx ? 0 : ny);
    }
    x.beginPath();
    pts.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py)));
    x.closePath();
  };
  // base colour and its yellowing
  path();
  x.save();
  x.clip();
  const base = kind === 'typed' ? [238, 231, 212] : kind === 'school' ? [241, 236, 222] : [236, 225, 196];
  x.fillStyle = `rgb(${base})`;
  x.fillRect(0, 0, w, h);
  const vg = x.createRadialGradient(w * (0.45 + r() * 0.1), h * (0.45 + r() * 0.1), Math.min(w, h) * 0.2, w / 2, h / 2, Math.hypot(w, h) * 0.62);
  vg.addColorStop(0, 'rgba(255,250,235,0.25)'); vg.addColorStop(0.7, 'rgba(190,150,80,0.12)'); vg.addColorStop(1, 'rgba(140,95,40,0.42)');
  x.fillStyle = vg; x.fillRect(0, 0, w, h);
  // uneven tone: big soft blotches
  for (let i = 0; i < 26; i++) {
    const px = r() * w, py = r() * h, rr = 30 + r() * 140, g = x.createRadialGradient(px, py, 0, px, py, rr);
    const dark = r() < 0.6;
    g.addColorStop(0, dark ? `rgba(150,110,50,${0.03 + r() * 0.05})` : `rgba(255,252,240,${0.05 + r() * 0.08})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(px - rr, py - rr, rr * 2, rr * 2);
  }
  // ruled lines
  if (kind === 'hand' || kind === 'school') {
    const step = kind === 'school' ? 30 : 32, top = kind === 'school' ? 70 : 92;
    x.strokeStyle = kind === 'school' ? 'rgba(90,130,190,0.42)' : 'rgba(110,140,180,0.22)'; x.lineWidth = 1;
    for (let yy = top; yy < h - 20; yy += step) { x.beginPath(); x.moveTo(8, yy + (r() - 0.5)); x.lineTo(w - 8, yy + (r() - 0.5)); x.stroke(); }
    x.strokeStyle = kind === 'school' ? 'rgba(200,80,80,0.45)' : 'rgba(190,90,90,0.18)';
    x.beginPath(); x.moveTo(kind === 'school' ? 64 : 52, 8); x.lineTo(kind === 'school' ? 64 : 52, h - 8); x.stroke();
  }
  // fibres and grain
  for (let i = 0; i < w * h / 90; i++) {
    x.fillStyle = r() < 0.5 ? `rgba(120,95,60,${r() * 0.07})` : `rgba(255,255,250,${r() * 0.1})`;
    x.fillRect(r() * w, r() * h, 1 + r() * 2, 1);
  }
  for (let i = 0; i < 70; i++) {
    const px = r() * w, py = r() * h, a = r() * 6.28, l = 4 + r() * 12;
    x.strokeStyle = `rgba(110,90,60,${0.05 + r() * 0.08})`; x.lineWidth = 0.6;
    x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(a) * l * 0.5 + (r() - 0.5) * 4, py + Math.sin(a) * l * 0.5 + (r() - 0.5) * 4, px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke();
  }
  // foxing: rust-brown age spots, in loose clusters
  for (let cl = 0; cl < 4; cl++) {
    const cx = r() * w, cy = r() * h;
    for (let i = 0; i < 6 + r() * 14; i++) {
      const px = cx + (r() - 0.5) * 120, py = cy + (r() - 0.5) * 120, rr = 0.8 + r() * 3.5;
      const g = x.createRadialGradient(px, py, 0, px, py, rr * 2.2);
      g.addColorStop(0, `rgba(140,80,30,${0.25 + r() * 0.3})`); g.addColorStop(0.5, `rgba(150,95,40,${0.1 + r() * 0.1})`); g.addColorStop(1, 'rgba(150,95,40,0)');
      x.fillStyle = g; x.beginPath(); x.arc(px, py, rr * 2.2, 0, 6.28); x.fill();
    }
  }
  // a water stain (a tide line) or a coffee ring
  if (r() < 0.55) {
    const px = w * (0.15 + r() * 0.7), py = h * (0.15 + r() * 0.7), rr = 40 + r() * 70, ring = r() < 0.45;
    x.save(); x.translate(px, py); x.scale(1, 0.8 + r() * 0.4);
    if (ring) { x.strokeStyle = 'rgba(120,70,30,0.18)'; x.lineWidth = 3 + r() * 3; x.beginPath(); x.arc(0, 0, rr * 0.45, r() * 3, r() * 3 + 5.2); x.stroke(); }
    else {
      const g = x.createRadialGradient(0, 0, rr * 0.6, 0, 0, rr);
      g.addColorStop(0, 'rgba(160,120,60,0.06)'); g.addColorStop(0.93, 'rgba(130,90,40,0.18)'); g.addColorStop(1, 'rgba(130,90,40,0)');
      x.fillStyle = g; x.beginPath(); x.arc(0, 0, rr, 0, 6.28); x.fill();
    }
    x.restore();
  }
  // fold creases: a shadowed valley next to a bright ridge, the paper a touch darker along it
  const folds = kind === 'school' ? [[0.5, 'h']] : [[0.33 + (r() - 0.5) * 0.04, 'h'], [0.66 + (r() - 0.5) * 0.04, 'h']];
  if (r() < 0.35) folds.push([0.5, 'v']);
  for (const [t, d] of folds) {
    const p0 = d === 'h' ? [0, h * t + (r() - 0.5) * 6] : [w * t + (r() - 0.5) * 6, 0], p1 = d === 'h' ? [w, h * t + (r() - 0.5) * 6] : [w * t + (r() - 0.5) * 6, h];
    const nx = d === 'h' ? 0 : 1, ny = d === 'h' ? 1 : 0;
    const g = x.createLinearGradient(p0[0] - nx * 14, p0[1] - ny * 14, p0[0] + nx * 14, p0[1] + ny * 14);
    g.addColorStop(0, 'rgba(120,90,50,0)'); g.addColorStop(0.45, 'rgba(120,90,50,0.13)'); g.addColorStop(0.5, 'rgba(90,65,35,0.22)'); g.addColorStop(0.53, 'rgba(255,252,240,0.35)'); g.addColorStop(1, 'rgba(255,252,240,0)');
    x.fillStyle = g;
    if (d === 'h') x.fillRect(0, Math.min(p0[1], p1[1]) - 14, w, Math.abs(p1[1] - p0[1]) + 28); else x.fillRect(Math.min(p0[0], p1[0]) - 14, 0, Math.abs(p1[0] - p0[0]) + 28, h);
    // wear where creases cross the edge
    for (const e of [p0, p1]) { const gg = x.createRadialGradient(e[0], e[1], 0, e[0], e[1], 26); gg.addColorStop(0, 'rgba(110,75,35,0.3)'); gg.addColorStop(1, 'rgba(110,75,35,0)'); x.fillStyle = gg; x.fillRect(e[0] - 26, e[1] - 26, 52, 52); }
  }
  // darker, frayed rim
  x.restore();
  path();
  x.strokeStyle = 'rgba(120,85,40,0.35)'; x.lineWidth = 1.6; x.stroke();
  // the dog-ear: the folded-back triangle, the back of the paper, a little lighter, with a shadow
  if (ear) {
    const cs = [[6, 6, 1, 1], [w - 6, 6, -1, 1], [w - 6, h - 6, -1, -1], [6, h - 6, 1, -1]][earCorner];
    const [cx, cy, sx, sy] = cs;
    x.save();
    x.shadowColor = 'rgba(40,25,10,0.35)'; x.shadowBlur = 6; x.shadowOffsetX = sx * 2; x.shadowOffsetY = sy * 2;
    x.fillStyle = `rgb(${base.map((v) => v - 14)})`;
    x.beginPath(); x.moveTo(cx + sx * ear, cy); x.lineTo(cx + sx * ear, cy + sy * ear); x.lineTo(cx, cy + sy * ear); x.closePath(); x.fill();
    x.restore();
  }
  const url = c.toDataURL('image/png');
  cache.set(key, url);
  return url;
}

// Lily's crayon drawing on school paper: the radio tower with its zig-zag signals, Dad and Lily holding hands, the sun,
// grass and a few trees, a big title and her name, all in wax crayon (several jittered passes per stroke).
export function drawLily(canvas) {
  const w = canvas.width, h = canvas.height, x = canvas.getContext('2d'), r = rngFrom('lily-drawing');
  const crayon = (pts, col, width0 = 5, passes = 3, alpha = 0.75) => {
    const width = width0 * 1.9;
    for (let p = 0; p < passes; p++) {
      x.strokeStyle = col; x.globalAlpha = alpha * (0.6 + r() * 0.4); x.lineWidth = width * (0.7 + r() * 0.5); x.lineCap = 'round'; x.lineJoin = 'round';
      x.beginPath();
      pts.forEach(([px, py], i) => { const jx = px + (r() - 0.5) * width * 0.6, jy = py + (r() - 0.5) * width * 0.6; if (i) x.lineTo(jx, jy); else x.moveTo(jx, jy); });
      x.stroke();
    }
    x.globalAlpha = 1;
  };
  const line = (ax, ay, bx, by, col, width, passes) => { const n = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / 14)), pts = []; for (let i = 0; i <= n; i++) pts.push([ax + (bx - ax) * i / n, ay + (by - ay) * i / n]); crayon(pts, col, width, passes); };
  const scribbleFill = (cx, cy, rx, ry, col, n = 40, width = 4) => { for (let i = 0; i < n; i++) { const a = r() * 6.28, b = a + Math.PI + (r() - 0.5) * 0.6; crayon([[cx + Math.cos(a) * rx * r(), cy + Math.sin(a) * ry * r()], [cx + Math.cos(b) * rx * r(), cy + Math.sin(b) * ry * r()]], col, width, 1, 0.55); } };
  const circle = (cx, cy, rad, col, width = 5) => { const pts = []; for (let i = 0; i <= 26; i++) { const a = (i / 24) * 6.28; pts.push([cx + Math.cos(a) * rad * (0.95 + r() * 0.1), cy + Math.sin(a) * rad * (0.95 + r() * 0.1)]); } crayon(pts, col, width, 3); };
  const gy = h * 0.8;
  // grass: green scribble along the bottom
  for (let i = 0; i < 70; i++) { const px = 70 + r() * (w - 100); line(px, gy + 10 + r() * 30, px + (r() - 0.5) * 10, gy - 6 - r() * 22, '#3f8f3a', 4, 1); }
  line(66, gy, w - 30, gy + 6, '#2f7a30', 6, 2);
  // sun in the corner, rays
  const sx = w - 110, sy = 110;
  scribbleFill(sx, sy, 46, 46, '#f2c21a', 70, 6);
  circle(sx, sy, 48, '#e8a812', 6);
  for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.28 + 0.2; line(sx + Math.cos(a) * 62, sy + Math.sin(a) * 62, sx + Math.cos(a) * (92 + r() * 16), sy + Math.sin(a) * (92 + r() * 16), '#f0b81a', 5, 2); }
  // trees: green lollipops with brown trunks
  for (const [tx, s] of [[120, 1], [w - 150, 0.85]]) {
    line(tx, gy, tx + 3, gy - 70 * s, '#7a4a22', 9, 2);
    scribbleFill(tx, gy - 105 * s, 42 * s, 48 * s, '#2f8a3a', 60, 6);
    circle(tx, gy - 105 * s, 45 * s, '#22702c', 5);
  }
  // the radio tower: a tall narrow A with cross lines, a red light on top, zig-zags coming off it
  const tx = w * 0.4, top = h * 0.17;
  line(tx - 46, gy, tx - 6, top, '#555a66', 6, 3);
  line(tx + 46, gy, tx + 6, top, '#555a66', 6, 3);
  for (let i = 1; i < 7; i++) { const t = i / 7, yy = gy + (top - gy) * t, hw = 46 - 40 * t; line(tx - hw, yy, tx + hw, yy - 4, '#555a66', 4, 2); if (i % 2) line(tx - hw, yy, tx + hw * 0.8, yy + (gy - top) / 7, '#666b78', 3, 1); }
  scribbleFill(tx, top - 10, 12, 12, '#d8301e', 20, 5);
  for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) {
    const pts = [], r0 = 30 + k * 26;
    for (let i = 0; i <= 6; i++) pts.push([tx + sd * (r0 + i * 6), top - 30 + i * 9 + (i % 2 ? -10 : 10)]);
    crayon(pts, '#d8301e', 4, 2);
  }
  // Dad and Lily, stick figures holding hands: a big one with a hat, a small one with pigtails and a yellow dress
  const fig = (fx, s, hat) => {
    const head = gy - 150 * s;
    circle(fx, head, 20 * s, '#3a2a1e', 5);
    line(fx, head + 20 * s, fx, gy - 60 * s, '#3a2a1e', 5, 2);
    line(fx, gy - 60 * s, fx - 22 * s, gy - 2, '#3a2a1e', 5, 2);
    line(fx, gy - 60 * s, fx + 22 * s, gy - 2, '#3a2a1e', 5, 2);
    crayon([[fx - 7 * s, head - 4 * s], [fx - 6 * s, head - 2 * s]], '#222', 5, 1);
    crayon([[fx + 6 * s, head - 4 * s], [fx + 7 * s, head - 2 * s]], '#222', 5, 1);
    crayon([[fx - 9 * s, head + 6 * s], [fx, head + 11 * s], [fx + 9 * s, head + 6 * s]], '#c0302a', 4, 2); // smile
    if (hat) { line(fx - 30 * s, head - 18 * s, fx + 30 * s, head - 20 * s, '#4a3424', 7, 2); scribbleFill(fx, head - 30 * s, 17 * s, 11 * s, '#5a3e2a', 30, 5); }
    return head;
  };
  const dx = w * 0.62, lx = w * 0.62 + 95;
  const dh = fig(dx, 1.15, true);
  // Lily: a triangle dress, pigtails
  const s = 0.7, lh = gy - 150 * s;
  circle(lx, lh, 20 * s, '#3a2a1e', 5);
  crayon([[lx, lh + 14], [lx - 30, gy - 40], [lx + 30, gy - 40], [lx, lh + 14]], '#e8b81a', 5, 2);
  scribbleFill(lx, gy - 62, 22, 18, '#f2c21a', 30, 5);
  line(lx - 10, gy - 40, lx - 14, gy - 2, '#3a2a1e', 5, 2); line(lx + 10, gy - 40, lx + 14, gy - 2, '#3a2a1e', 5, 2);
  line(lx - 15, lh - 6, lx - 30, lh + 6, '#8a4a1a', 5, 2); line(lx + 15, lh - 6, lx + 30, lh + 6, '#8a4a1a', 5, 2);
  crayon([[lx - 7, lh + 3], [lx, lh + 8], [lx + 7, lh + 3]], '#c0302a', 4, 2);
  // the held hands
  line(dx, dh + 50, lx - 22, lh + 30, '#3a2a1e', 5, 2);
  line(dx, dh + 50, dx - 40, dh + 85, '#3a2a1e', 5, 2);
  line(lx, lh + 26, lx + 30, lh + 46, '#3a2a1e', 5, 2);
  // the words: a big wobbly title, the name smaller (handwriting fonts, crayon colours, a little crooked)
  const write = (text, px, py, size, col, rot, font = 'Reenie Beanie') => {
    x.save(); x.translate(px, py); x.rotate(rot); x.font = `${size}px "${font}"`; x.fillStyle = col; x.globalAlpha = 0.85;
    let cx = 0;
    for (const ch of text) { x.save(); x.translate(cx, (r() - 0.5) * size * 0.12); x.rotate((r() - 0.5) * 0.12); x.fillText(ch, 0, 0); x.fillText(ch, 0.8, 0.4); x.restore(); cx += x.measureText(ch).width * (1.02 + r() * 0.08); }
    x.restore(); x.globalAlpha = 1;
  };
  write('ME + DAD + THE RADIO TOWER', 80, 70, 62, '#2a55a8', -0.03);
  write('by Lily, 8', w - 260, h - 24, 52, '#b8302a', -0.05);
}
