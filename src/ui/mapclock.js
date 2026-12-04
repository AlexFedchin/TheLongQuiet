// The old brass pocket watch that lies beside the map: game time on an aged enamel dial (Roman numerals, a railway
// minute track, blued spade hands, a small seconds dial) with the date in a little window. Drawn on a canvas: the case
// and dial once, the hands whenever the minute changes.

const W = 420, H = 540, CX = 210, CY = 300, R = 168;

function caseAndDial() {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  // soft shadow on the table
  x.save(); x.shadowColor = 'rgba(0,0,0,0.6)'; x.shadowBlur = 40; x.shadowOffsetY = 18;
  x.fillStyle = '#5a4020'; x.beginPath(); x.arc(CX, CY, R + 20, 0, Math.PI * 2); x.fill(); x.restore();
  // bow (the ring at the top) and the crown
  const brass = (y0, y1) => { const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#f2d58a'); g.addColorStop(0.35, '#c99a3c'); g.addColorStop(0.7, '#8a6224'); g.addColorStop(1, '#d8b060'); return g; };
  x.lineWidth = 13; x.strokeStyle = brass(20, 110);
  x.beginPath(); x.ellipse(CX, 62, 46, 40, 0, 0, Math.PI * 2); x.stroke();
  x.lineWidth = 3; x.strokeStyle = 'rgba(255,240,200,0.5)'; x.beginPath(); x.ellipse(CX, 60, 44, 38, 0, Math.PI * 1.1, Math.PI * 1.7); x.stroke();
  x.fillStyle = brass(96, 130); x.fillRect(CX - 16, 96, 32, 30);
  x.strokeStyle = 'rgba(60,40,10,0.6)'; x.lineWidth = 1.5;
  for (let i = -14; i <= 14; i += 4) { x.beginPath(); x.moveTo(CX + i, 97); x.lineTo(CX + i, 125); x.stroke(); } // knurling on the crown
  x.fillStyle = brass(120, 140); x.fillRect(CX - 10, 124, 20, 12);
  // case: brass with a bright bevel
  const cg = x.createRadialGradient(CX - 60, CY - 80, 20, CX, CY, R + 22);
  cg.addColorStop(0, '#f6e0a0'); cg.addColorStop(0.45, '#c8973a'); cg.addColorStop(0.85, '#7a5420'); cg.addColorStop(1, '#3a2810');
  x.fillStyle = cg; x.beginPath(); x.arc(CX, CY, R + 20, 0, Math.PI * 2); x.fill();
  x.strokeStyle = 'rgba(255,236,190,0.55)'; x.lineWidth = 3; x.beginPath(); x.arc(CX, CY, R + 11, Math.PI * 0.95, Math.PI * 1.65); x.stroke();
  x.strokeStyle = 'rgba(40,24,8,0.55)'; x.lineWidth = 2; x.beginPath(); x.arc(CX, CY, R + 4, 0, Math.PI * 2); x.stroke();
  // wear: dark tarnish in the bevel
  for (let i = 0; i < 260; i++) {
    const a = Math.random() * Math.PI * 2, r = R + 6 + Math.random() * 13;
    x.fillStyle = `rgba(${Math.random() < 0.5 ? '40,26,8' : '255,240,200'},${Math.random() * 0.18})`;
    x.fillRect(CX + Math.cos(a) * r, CY + Math.sin(a) * r, 2, 2);
  }
  // enamel dial, aged toward the edge, with a fine hairline crack
  const dg = x.createRadialGradient(CX - 30, CY - 40, 10, CX, CY, R);
  dg.addColorStop(0, '#f7f0dc'); dg.addColorStop(0.7, '#ece0c2'); dg.addColorStop(1, '#cdbb90');
  x.fillStyle = dg; x.beginPath(); x.arc(CX, CY, R, 0, Math.PI * 2); x.fill();
  x.strokeStyle = 'rgba(90,70,40,0.35)'; x.lineWidth = 1; x.beginPath();
  x.moveTo(CX + R * 0.62, CY - R * 0.55); x.lineTo(CX + R * 0.5, CY - R * 0.38); x.lineTo(CX + R * 0.53, CY - R * 0.25); x.lineTo(CX + R * 0.41, CY - R * 0.12); x.stroke();
  // railway minute track
  x.strokeStyle = '#1e1a14'; x.lineWidth = 1.4;
  x.beginPath(); x.arc(CX, CY, R - 12, 0, Math.PI * 2); x.stroke();
  x.beginPath(); x.arc(CX, CY, R - 24, 0, Math.PI * 2); x.stroke();
  for (let m = 0; m < 60; m++) {
    const a = (m / 60) * Math.PI * 2 - Math.PI / 2, five = m % 5 === 0;
    x.lineWidth = five ? 3 : 1.2;
    x.beginPath(); x.moveTo(CX + Math.cos(a) * (R - 12), CY + Math.sin(a) * (R - 12)); x.lineTo(CX + Math.cos(a) * (R - 24), CY + Math.sin(a) * (R - 24)); x.stroke();
  }
  // Roman numerals, upright like an old railroad watch
  const ROM = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  x.fillStyle = '#1a1612'; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let h = 0; h < 12; h++) {
    const a = (h / 12) * Math.PI * 2 - Math.PI / 2;
    x.font = `${h === 0 ? 34 : 30}px "Cormorant Garamond", serif`;
    x.fillText(ROM[h], CX + Math.cos(a) * (R - 50), CY + Math.sin(a) * (R - 50));
  }
  x.font = 'italic 17px "Cormorant Garamond", serif'; x.fillStyle = '#3a3024';
  x.fillText('Cascade Watch Co.', CX, CY - 64);
  x.font = '9px "Josefin Sans", sans-serif'; x.fillText('RAILWAY SPECIAL', CX, CY - 46);
  // small seconds dial
  x.strokeStyle = '#2a241c'; x.lineWidth = 1.2; x.beginPath(); x.arc(CX, CY + 72, 30, 0, Math.PI * 2); x.stroke();
  for (let s = 0; s < 60; s += 5) { const a = (s / 60) * Math.PI * 2 - Math.PI / 2; x.beginPath(); x.moveTo(CX + Math.cos(a) * 25, CY + 72 + Math.sin(a) * 25); x.lineTo(CX + Math.cos(a) * 30, CY + 72 + Math.sin(a) * 30); x.stroke(); }
  // speckle and grime on the enamel
  for (let i = 0; i < 900; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * R;
    x.fillStyle = `rgba(${Math.random() < 0.7 ? '90,70,40' : '255,255,255'},${Math.random() * 0.06})`;
    x.fillRect(CX + Math.cos(a) * r, CY + Math.sin(a) * r, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  return c;
}

let base = null;

// Spade hand: a blued steel blade with a pierced spade near the tip.
function hand(x, ang, len, w, spade) {
  x.save(); x.translate(CX, CY); x.rotate(ang);
  const g = x.createLinearGradient(-w, 0, w, 0); g.addColorStop(0, '#0e1a3a'); g.addColorStop(0.5, '#2a4a8a'); g.addColorStop(1, '#0e1a3a');
  x.fillStyle = g;
  x.beginPath();
  x.moveTo(-w * 0.6, 22); x.lineTo(-w * 0.45, -len * 0.62); x.lineTo(-w * spade, -len * 0.72); x.lineTo(0, -len); x.lineTo(w * spade, -len * 0.72); x.lineTo(w * 0.45, -len * 0.62); x.lineTo(w * 0.6, 22); x.closePath(); x.fill();
  x.fillStyle = '#ece0c2'; x.beginPath(); x.ellipse(0, -len * 0.73, w * spade * 0.4, len * 0.04, 0, 0, Math.PI * 2); x.fill(); // the spade's piercing
  x.restore();
}

// hour: game hours (0..24, fractional); date: e.g. '6/16/89' (its day goes in the window)
export function drawMapClock(canvas, hour, date) {
  if (!base) base = caseAndDial();
  canvas.width = W; canvas.height = H;
  const x = canvas.getContext('2d');
  x.drawImage(base, 0, 0);
  // date window at three o'clock
  const day = date ? date.split('/')[1] : '';
  x.fillStyle = '#fbf6e8'; x.fillRect(CX + 62, CY - 13, 34, 26);
  x.strokeStyle = '#6a5a3a'; x.lineWidth = 2; x.strokeRect(CX + 62, CY - 13, 34, 26);
  x.fillStyle = '#1a1612'; x.font = 'bold 18px "Josefin Sans", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(day, CX + 79, CY + 1);
  const h12 = hour % 12, min = (hour * 60) % 60;
  // the seconds hand ticks with real time, just to show the watch is running
  const sec = (performance.now() / 1000) % 60;
  x.save(); x.translate(CX, CY + 72); x.rotate((Math.floor(sec) / 60) * Math.PI * 2);
  x.strokeStyle = '#1a1612'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, 6); x.lineTo(0, -26); x.stroke(); x.restore();
  hand(x, (h12 / 12) * Math.PI * 2, R * 0.52, 7, 1.6);
  hand(x, (min / 60) * Math.PI * 2, R * 0.8, 5, 1.4);
  // brass cannon pinion over the hands
  const pg = x.createRadialGradient(CX - 3, CY - 3, 1, CX, CY, 10); pg.addColorStop(0, '#f6e0a0'); pg.addColorStop(1, '#8a6224');
  x.fillStyle = pg; x.beginPath(); x.arc(CX, CY, 9, 0, Math.PI * 2); x.fill();
  // crystal: a soft highlight across the glass
  const hl = x.createLinearGradient(CX - R, CY - R, CX + R * 0.2, CY + R * 0.2);
  hl.addColorStop(0, 'rgba(255,255,255,0.22)'); hl.addColorStop(0.45, 'rgba(255,255,255,0.04)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = hl; x.beginPath(); x.arc(CX, CY, R, 0, Math.PI * 2); x.fill();
}
