// Canvas-painted textures for interiors (fabric, paper, signage, instruments). No external assets.
import * as THREE from 'three';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function tex(c, repeat) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
function grain(x, w, h, n = 1400, a = 0.05) {
  for (let i = 0; i < n; i++) {
    x.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * a})`;
    x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
}
const cache = {};
// Painted art from public/art (generated locally, see scripts/art). Drawn into the canvas when it loads.
export function withArt(name, t, draw) {
  const img = new Image();
  img.onload = () => { draw(img); t.needsUpdate = true; };
  img.src = './art/' + name + '.jpg';
}
const cover = (x, img, dx, dy, dw, dh) => {
  const s = Math.max(dw / img.width, dh / img.height);
  const sw = dw / s, sh = dh / s;
  x.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, dx, dy, dw, dh);
};
const once = (k, f) => cache[k] || (cache[k] = f());

export const plaid = (a = '#9c2a22', b = '#1c1414', c2 = '#c8483a') => once('plaid' + a + b, () => {
  const [c, x] = canvas(256, 256);
  x.fillStyle = a; x.fillRect(0, 0, 256, 256);
  x.globalAlpha = 0.85;
  x.fillStyle = b;
  for (let i = 0; i < 256; i += 64) { x.fillRect(i, 0, 32, 256); x.fillRect(0, i, 256, 32); }
  x.globalAlpha = 0.35; x.fillStyle = c2;
  for (let i = 40; i < 256; i += 64) { x.fillRect(i, 0, 4, 256); x.fillRect(0, i, 256, 4); }
  x.globalAlpha = 1;
  // weave
  for (let y = 0; y < 256; y += 2) { x.fillStyle = `rgba(0,0,0,${y % 4 ? 0.06 : 0.0})`; x.fillRect(0, y, 256, 1); }
  grain(x, 256, 256, 2500, 0.06);
  return tex(c, [2, 2]);
});

export const quilt = () => once('quilt', () => {
  const [c, x] = canvas(256, 256);
  const cols = ['#d8c8a0', '#7a4a3a', '#4a6a7a', '#b88a4a', '#5a6a3a', '#a85a4a', '#e0d4b8'];
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    x.fillStyle = cols[(i * 3 + j * 5) % cols.length];
    x.fillRect(i * 32, j * 32, 32, 32);
    if ((i + j) % 3 === 0) { x.fillStyle = cols[(i + j + 2) % cols.length]; x.beginPath(); x.moveTo(i * 32, j * 32); x.lineTo(i * 32 + 32, j * 32); x.lineTo(i * 32, j * 32 + 32); x.fill(); }
  }
  x.strokeStyle = 'rgba(40,30,20,0.45)'; x.setLineDash([3, 3]); x.lineWidth = 1;
  for (let i = 0; i <= 256; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 256); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(256, i); x.stroke(); }
  grain(x, 256, 256, 1600, 0.06);
  return tex(c);
});

export const corkBoard = () => once('cork', () => {
  const [c, x] = canvas(512, 340);
  x.fillStyle = '#b08850'; x.fillRect(0, 0, 512, 340);
  for (let i = 0; i < 6000; i++) { x.fillStyle = `rgba(${90 + Math.random() * 60},${60 + Math.random() * 40},30,${0.25 + Math.random() * 0.35})`; x.fillRect(Math.random() * 512, Math.random() * 340, 2, 2); }
  const paper = (px, py, w, h, rot, bg, lines, title) => {
    x.save(); x.translate(px, py); x.rotate(rot);
    x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(-w / 2 + 4, -h / 2 + 5, w, h);
    x.fillStyle = bg; x.fillRect(-w / 2, -h / 2, w, h);
    x.fillStyle = '#2a2a2a';
    if (title) { x.font = 'bold 15px "Josefin Sans", sans-serif'; x.fillText(title, -w / 2 + 10, -h / 2 + 22); }
    x.fillStyle = 'rgba(40,40,60,0.55)';
    for (let i = 0; i < lines; i++) x.fillRect(-w / 2 + 10, -h / 2 + 32 + i * 11, w - 20 - (i % 3) * 18, 3);
    x.fillStyle = '#c0281c'; x.beginPath(); x.arc(0, -h / 2 + 7, 5, 0, 6.28); x.fill();
    x.restore();
  };
  // basin map sheet
  x.save(); x.translate(150, 170); x.rotate(-0.04);
  x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(-120 + 5, -115 + 6, 240, 230);
  x.fillStyle = '#e8dcbc'; x.fillRect(-120, -115, 240, 230);
  x.strokeStyle = 'rgba(120,80,40,0.5)'; x.lineWidth = 1;
  for (let r = 20; r < 160; r += 14) { x.beginPath(); x.ellipse(-10, 10, r, r * 0.8, 0.4, 0, 6.28); x.stroke(); }
  x.fillStyle = '#86aab4'; x.beginPath(); x.ellipse(10, -10, 32, 26, 0.3, 0, 6.28); x.fill(); x.beginPath(); x.ellipse(60, 60, 40, 30, -0.2, 0, 6.28); x.fill();
  x.strokeStyle = '#b02a1c'; x.lineWidth = 3;
  for (const [mx, my] of [[-70, 0], [5, -42], [70, -55], [90, 85]]) { x.beginPath(); x.arc(mx, my, 10, 0, 6.28); x.stroke(); }
  x.fillStyle = '#3a2a1a'; x.font = 'bold 14px "Josefin Sans", sans-serif'; x.fillText('KESTREL BASIN', -110, -96);
  x.fillStyle = '#c0281c'; x.beginPath(); x.arc(0, -108, 5, 0, 6.28); x.fill();
  x.restore();
  paper(380, 80, 150, 110, 0.05, '#f2ecd8', 6, 'RELAY SCHEDULE');
  paper(400, 230, 130, 120, -0.06, '#f4e48a', 7, 'CH. 3  146.52');
  paper(300, 300, 90, 60, 0.12, '#eef0f2', 3, 'BEAR!');
  // polaroid
  x.save(); x.translate(470, 300); x.rotate(0.15);
  x.fillStyle = '#f6f4ee'; x.fillRect(-28, -32, 56, 64);
  x.fillStyle = '#6a8aa8'; x.fillRect(-23, -27, 46, 42);
  x.fillStyle = '#3a4a3a'; x.beginPath(); x.moveTo(-23, 15); x.lineTo(-5, -5); x.lineTo(8, 6); x.lineTo(23, -10); x.lineTo(23, 15); x.fill();
  x.restore();
  grain(x, 512, 340, 1500, 0.05);
  const t = tex(c);
  withArt('dock_polaroid', t, (img) => { x.save(); x.translate(470, 300); x.rotate(0.15); cover(x, img, -23, -27, 46, 42); x.restore(); });
  return t;
});

export const calendar = () => once('cal', () => {
  const [c, x] = canvas(256, 380);
  x.fillStyle = '#f2ece0'; x.fillRect(0, 0, 256, 380);
  x.fillStyle = '#5a7a5a'; x.fillRect(0, 0, 256, 150);
  // painting: mountains
  x.fillStyle = '#e8b880'; x.fillRect(10, 10, 236, 130);
  x.fillStyle = '#9a6a7a'; x.beginPath(); x.moveTo(10, 120); x.lineTo(70, 50); x.lineTo(120, 100); x.lineTo(170, 40); x.lineTo(246, 110); x.lineTo(246, 140); x.lineTo(10, 140); x.fill();
  x.fillStyle = '#3a4a3a'; for (let i = 0; i < 14; i++) { const px = 14 + i * 17; x.beginPath(); x.moveTo(px, 140); x.lineTo(px + 8, 104 - (i % 3) * 8); x.lineTo(px + 16, 140); x.fill(); }
  x.fillStyle = '#2a2a2a'; x.font = 'bold 30px "Josefin Sans", sans-serif'; x.textAlign = 'center';
  x.fillText('JUNE 1989', 128, 186);
  x.font = '14px "Josefin Sans", sans-serif';
  const days = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  days.forEach((d, i) => x.fillText(d, 22 + i * 35, 212));
  for (let d = 1; d <= 30; d++) {
    const cell = d + 3; // June 1 1989 was a Thursday
    const col = cell % 7, row = Math.floor(cell / 7);
    x.fillStyle = d === 13 ? '#b02a1c' : '#3a3a3a';
    x.fillText(String(d), 22 + col * 35, 240 + row * 28);
    if (d === 13) { x.strokeStyle = '#b02a1c'; x.lineWidth = 2.5; x.beginPath(); x.arc(22 + col * 35, 235 + row * 28, 13, 0, 6.28); x.stroke(); }
  }
  grain(x, 256, 380, 900, 0.05);
  const t = tex(c);
  withArt('calendar', t, (img) => { cover(x, img, 10, 10, 236, 130); });
  return t;
});

export const fireDangerSign = () => once('fire', () => {
  const [c, x] = canvas(400, 300);
  x.fillStyle = '#5a3a22'; x.fillRect(0, 0, 400, 300);
  x.fillStyle = '#e8d8b0'; x.font = 'bold 34px "Josefin Sans", sans-serif'; x.textAlign = 'center';
  x.fillText('FIRE DANGER', 200, 46);
  x.font = 'bold 22px "Josefin Sans", sans-serif'; x.fillText('TODAY', 200, 76);
  const cols = ['#3a7a3a', '#3a6aa8', '#d8c030', '#d87a20', '#b02a1c'];
  const labels = ['LOW', 'MOD', 'HIGH', 'V.HIGH', 'EXTR'];
  for (let i = 0; i < 5; i++) {
    const a0 = Math.PI + (i / 5) * Math.PI, a1 = Math.PI + ((i + 1) / 5) * Math.PI;
    x.fillStyle = cols[i]; x.beginPath(); x.moveTo(200, 250); x.arc(200, 250, 150, a0, a1); x.fill();
    const am = (a0 + a1) / 2;
    x.fillStyle = '#1a1a1a'; x.font = 'bold 15px "Josefin Sans", sans-serif';
    x.fillText(labels[i], 200 + Math.cos(am) * 110, 256 + Math.sin(am) * 110);
  }
  x.fillStyle = '#5a3a22'; x.beginPath(); x.arc(200, 250, 50, 0, 6.28); x.fill();
  x.strokeStyle = '#1a1a1a'; x.lineWidth = 8; x.beginPath(); x.moveTo(200, 250); x.lineTo(200 + Math.cos(Math.PI * 1.12) * 140, 250 + Math.sin(Math.PI * 1.12) * 140); x.stroke();
  x.fillStyle = '#1a1a1a'; x.beginPath(); x.arc(200, 250, 12, 0, 6.28); x.fill();
  grain(x, 400, 300, 1800, 0.08);
  return tex(c);
});

export const poster = () => once('poster', () => {
  const [c, x] = canvas(300, 420);
  x.fillStyle = '#e8d8b0'; x.fillRect(0, 0, 300, 420);
  x.fillStyle = '#c86a3a'; x.fillRect(16, 16, 268, 290);
  x.fillStyle = '#f2b45a'; x.beginPath(); x.arc(150, 150, 60, 0, 6.28); x.fill();
  x.fillStyle = '#7a3a4a'; x.beginPath(); x.moveTo(16, 230); x.lineTo(90, 150); x.lineTo(140, 200); x.lineTo(210, 120); x.lineTo(284, 210); x.lineTo(284, 306); x.lineTo(16, 306); x.fill();
  x.fillStyle = '#2a2230'; for (let i = 0; i < 12; i++) { const px = 16 + i * 24; x.beginPath(); x.moveTo(px, 306); x.lineTo(px + 12, 240 - (i % 4) * 14); x.lineTo(px + 24, 306); x.fill(); }
  x.fillStyle = '#2a2230'; x.textAlign = 'center';
  x.font = 'bold 30px "Josefin Sans", sans-serif'; x.fillText('KEEP IT GREEN', 150, 350);
  x.font = '15px "Josefin Sans", sans-serif'; x.fillText('Every fire starts small.', 150, 378);
  x.fillText('U.S. FOREST SERVICE', 150, 402);
  grain(x, 300, 420, 2200, 0.08);
  const t = tex(c);
  withArt('poster', t, (img) => { cover(x, img, 16, 16, 268, 290); grain(x, 300, 420, 1200, 0.06); });
  return t;
});

export const radioPanel = () => once('radio', () => {
  const [c, x] = canvas(320, 160);
  x.fillStyle = '#4a4e4a'; x.fillRect(0, 0, 320, 160);
  x.fillStyle = '#d8d0b0'; x.fillRect(16, 16, 150, 56);
  x.strokeStyle = '#2a2a2a'; x.lineWidth = 1;
  for (let i = 0; i <= 10; i++) { const px = 24 + i * 13.4; x.beginPath(); x.moveTo(px, 60); x.lineTo(px, i % 5 ? 54 : 48); x.stroke(); }
  x.strokeStyle = '#b02a1c'; x.lineWidth = 2; x.beginPath(); x.moveTo(90, 66); x.lineTo(118, 26); x.stroke();
  x.fillStyle = '#2a2a2a'; x.font = 'bold 10px "Josefin Sans", sans-serif'; x.fillText('SIGNAL', 24, 30);
  x.fillStyle = '#101410'; x.fillRect(180, 18, 120, 30);
  x.fillStyle = '#ff9a3a'; x.font = 'bold 22px "Special Elite", monospace'; x.fillText('146.52', 196, 42);
  x.fillStyle = '#d8d0b0'; x.font = 'bold 11px "Josefin Sans", sans-serif';
  x.fillText('KESTREL BASE · CH 3', 180, 66);
  for (let i = 0; i < 4; i++) {
    const kx = 40 + i * 72;
    x.fillStyle = '#1a1a1a'; x.beginPath(); x.arc(kx, 115, 20, 0, 6.28); x.fill();
    x.strokeStyle = '#8a8a8a'; x.lineWidth = 2; x.beginPath(); x.moveTo(kx, 115); x.lineTo(kx + Math.cos(i * 1.3) * 16, 115 + Math.sin(i * 1.3) * 16); x.stroke();
    x.fillStyle = '#c8c0a0'; x.font = '9px "Josefin Sans", sans-serif'; x.fillText(['VOL', 'SQL', 'TONE', 'CH'][i], kx - 10, 148);
  }
  grain(x, 320, 160, 900, 0.06);
  return tex(c);
});

export const waterChart = () => once('wchart', () => {
  const [c, x] = canvas(420, 300);
  x.fillStyle = '#ece4cc'; x.fillRect(0, 0, 420, 300);
  x.fillStyle = '#2a2a2a'; x.font = 'bold 18px "Josefin Sans", sans-serif'; x.fillText('ORRIN RESERVOIR — POOL ELEVATION', 18, 30);
  x.strokeStyle = 'rgba(40,60,80,0.25)'; x.lineWidth = 1;
  for (let i = 0; i < 12; i++) { x.beginPath(); x.moveTo(40, 50 + i * 20); x.lineTo(400, 50 + i * 20); x.stroke(); }
  x.strokeStyle = '#2a5a8a'; x.lineWidth = 2.5; x.beginPath();
  for (let i = 0; i <= 60; i++) { const px = 40 + i * 6; const py = 90 + Math.sin(i * 0.5) * 18 + (i > 45 ? (i - 45) * 7 : 0); i ? x.lineTo(px, py) : x.moveTo(px, py); }
  x.stroke();
  x.fillStyle = '#5a5a5a'; x.font = '11px "Josefin Sans", sans-serif';
  ['1958', '1964', '1970', '1976', '1981'].forEach((y, i) => x.fillText(y, 34 + i * 88, 290));
  x.fillStyle = '#b02a1c'; x.font = 'italic 13px "Cormorant Garamond", serif'; x.fillText('last reading 10/80', 300, 230);
  grain(x, 420, 300, 1500, 0.06);
  return tex(c);
});

export const gauges = () => once('gauges', () => {
  const [c, x] = canvas(512, 200);
  x.fillStyle = '#55605c'; x.fillRect(0, 0, 512, 200);
  for (let i = 0; i < 5; i++) {
    const gx = 56 + i * 100;
    x.fillStyle = '#e8e4d8'; x.beginPath(); x.arc(gx, 80, 38, 0, 6.28); x.fill();
    x.strokeStyle = '#1a1a1a'; x.lineWidth = 3; x.stroke();
    x.lineWidth = 1;
    for (let k = 0; k < 9; k++) { const a = Math.PI * 0.8 + (k / 8) * Math.PI * 1.4; x.beginPath(); x.moveTo(gx + Math.cos(a) * 30, 80 + Math.sin(a) * 30); x.lineTo(gx + Math.cos(a) * 36, 80 + Math.sin(a) * 36); x.stroke(); }
    const a = Math.PI * 0.8 + (0.1 + i * 0.13) * Math.PI * 1.4;
    x.strokeStyle = '#b02a1c'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(gx, 80); x.lineTo(gx + Math.cos(a) * 28, 80 + Math.sin(a) * 28); x.stroke();
    x.fillStyle = '#e8e4d8'; x.font = 'bold 11px "Josefin Sans", sans-serif'; x.textAlign = 'center';
    x.fillText(['GATE 1', 'GATE 2', 'GATE 3', 'HEAD', 'FLOW'][i], gx, 140);
    x.fillStyle = i === 3 ? '#5a1a14' : '#1a3a1a'; x.beginPath(); x.arc(gx, 168, 7, 0, 6.28); x.fill();
  }
  grain(x, 512, 200, 1500, 0.07);
  return tex(c);
});

// One round dial face of the dam's control panel (a 1958 pressure-gauge style): aged cream enamel, numbered arc,
// label and unit printed on the face. Transparent outside the dial, so it can sit on a disc.
const GAUGES = [['GATE 1', 'FT OPEN', 10], ['GATE 2', 'FT OPEN', 10], ['GATE 3', 'FT OPEN', 10], ['HEAD', 'FEET', 100], ['FLOW', 'CFS x100', 50]];
export const gaugeFace = (i) => once('gaugeFace' + i, () => {
  const [c, x] = canvas(256, 256);
  const [label, unit, max] = GAUGES[i], cx = 128, cy = 128;
  const g = x.createRadialGradient(cx - 20, cy - 26, 10, cx, cy, 124);
  g.addColorStop(0, '#f1ead6'); g.addColorStop(0.75, '#e2d8bc'); g.addColorStop(1, '#c6b894');
  x.fillStyle = g; x.beginPath(); x.arc(cx, cy, 124, 0, Math.PI * 2); x.fill();
  // tea-coloured age stain creeping in from one side
  const st = x.createRadialGradient(cx + 70, cy + 60, 4, cx + 70, cy + 60, 90);
  st.addColorStop(0, 'rgba(150,110,50,0.28)'); st.addColorStop(1, 'rgba(150,110,50,0)');
  x.fillStyle = st; x.beginPath(); x.arc(cx, cy, 124, 0, Math.PI * 2); x.fill();
  const a0 = Math.PI * 0.75, span = Math.PI * 1.5;
  // a red band at the top of the scale
  x.strokeStyle = '#a8321e'; x.lineWidth = 7; x.beginPath(); x.arc(cx, cy, 98, a0 + span * 0.82, a0 + span); x.stroke();
  x.strokeStyle = '#1c1a16';
  for (let k = 0; k <= 50; k++) {
    const a = a0 + (k / 50) * span, big = k % 5 === 0, r0 = big ? 86 : 93;
    x.lineWidth = big ? 3 : 1.3;
    x.beginPath(); x.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); x.lineTo(cx + Math.cos(a) * 103, cy + Math.sin(a) * 103); x.stroke();
  }
  x.fillStyle = '#1c1a16'; x.font = 'bold 19px "Josefin Sans", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let k = 0; k <= 10; k += 2) { const a = a0 + (k / 10) * span; x.fillText(String(Math.round((k / 10) * max)), cx + Math.cos(a) * 70, cy + Math.sin(a) * 70); }
  x.font = 'bold 22px "Josefin Sans", sans-serif'; x.fillText(label, cx, cy + 46);
  x.font = '13px "Josefin Sans", sans-serif'; x.fillText(unit, cx, cy + 68);
  x.font = 'italic 11px "Cormorant Garamond", serif'; x.fillStyle = '#4a4436'; x.fillText('Pacific Gauge Co. · Portland', cx, cy - 40);
  x.lineWidth = 2; x.strokeStyle = '#2a261e'; x.beginPath(); x.arc(cx, cy, 122, 0, Math.PI * 2); x.stroke();
  grain(x, 256, 256, 900, 0.06);
  x.globalCompositeOperation = 'destination-in'; x.beginPath(); x.arc(cx, cy, 124, 0, Math.PI * 2); x.fill();
  const t = tex(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
});

// The engraved label plate under each gauge's lamp.
export const gaugePlate = (i) => once('gaugePlate' + i, () => {
  const [c, x] = canvas(256, 64);
  x.fillStyle = '#1e211f'; x.fillRect(0, 0, 256, 64);
  x.strokeStyle = '#8a8a80'; x.lineWidth = 3; x.strokeRect(4, 4, 248, 56);
  x.fillStyle = '#d8d4c4'; x.font = 'bold 28px "Josefin Sans", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(GAUGES[i][0], 128, 34);
  grain(x, 256, 64, 300, 0.08);
  const t = tex(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
});

export const photo = () => once('photo', () => {
  const [c, x] = canvas(200, 160);
  x.fillStyle = '#f2ead8'; x.fillRect(0, 0, 200, 160);
  const g = x.createLinearGradient(0, 10, 0, 130);
  g.addColorStop(0, '#9ab8c8'); g.addColorStop(1, '#e8c8a0');
  x.fillStyle = g; x.fillRect(10, 10, 180, 120);
  x.fillStyle = '#4a6a8a'; x.fillRect(10, 95, 180, 35);
  x.fillStyle = '#2a2a2a';
  x.beginPath(); x.arc(84, 70, 8, 0, 6.28); x.fill(); x.fillRect(78, 78, 12, 26);
  x.beginPath(); x.arc(110, 72, 7, 0, 6.28); x.fill(); x.fillRect(105, 79, 11, 24);
  x.fillStyle = 'rgba(255,240,210,0.25)'; x.fillRect(10, 10, 180, 120);
  const t = tex(c);
  withArt('coast_photo', t, (img) => { cover(x, img, 10, 10, 180, 120); });
  return t;
});

export const bookCover = (title, color, fg = '#f2e2b8') => once('book' + title, () => {
  const [c, x] = canvas(256, 340);
  x.fillStyle = color; x.fillRect(0, 0, 256, 340);
  x.strokeStyle = fg; x.lineWidth = 4; x.strokeRect(14, 14, 228, 312);
  x.fillStyle = fg; x.textAlign = 'center'; x.font = 'bold 26px "Cormorant Garamond", serif';
  title.split('\n').forEach((l, i) => x.fillText(l, 128, 120 + i * 32));
  grain(x, 256, 340, 1500, 0.08);
  return tex(c);
});
