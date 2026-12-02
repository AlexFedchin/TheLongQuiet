// Kestrel Cabin set dressing: the small things that make it look lived in. Sam's half-unpacked bag and drying socks,
// the old tenants' traces (a station log with torn-out pages, pencil marks on the door frame), papers you can read up
// close, labelled tins, a clock that keeps the game's time. Coordinates are in the cabin's local frame (see cabin.js).
import * as THREE from 'three';
import { GeoBuilder, mat4, blobGeometry } from '../engine/geo.js';
import { PAL, C, V, texturedPlane, texturedBox } from './propkit.js';
import * as T from './textures.js';
import * as Pp from './papers.js';

export function dressCabin(ctx, f, K) {
  const { FY, HW, HD, TOP, b } = K;
  const fy = FY;
  const W = (x, y, z) => f.toWorld(x, y, z);
  const root = ctx.root;
  const tidy = []; // things that are thrown about when the cabin is ransacked
  const updates = [];
  let s = 4242;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);

  const plane = (t, x, y, z, ry, w, h, o) => texturedPlane(root, t, f, x, y, z, ry, w, h, o);
  const flat = (t, x, y, z, yaw, w, d, o = {}) => texturedPlane(root, t, f, x, y, z, yaw, w, d, { ...o, rx: -Math.PI / 2 });
  const matCache = {};
  const plainMat = (col) => matCache[col] || (matCache[col] = new THREE.MeshLambertMaterial({ color: col }));
  // a box with a picture on one face (BoxGeometry faces: +x, -x, +y, -y, +z, -z)
  const coverBox = (t, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0, side = '#e8e0cc', face = 2) => {
    const mats = Array(6).fill(plainMat(side));
    mats[face] = new THREE.MeshLambertMaterial({ map: t });
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats);
    m.position.copy(W(x, y, z)); m.rotation.set(rx, f.rot + ry, rz, 'YXZ');
    m.castShadow = true; m.receiveShadow = true;
    root.add(m);
    return m;
  };
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xcfe0e0, transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.1, depthWrite: false });
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x9ab8c0, transparent: true, opacity: 0.35, roughness: 0.05, depthWrite: false });
  const glassy = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.copy(W(x, y, z)); m.renderOrder = 2; root.add(m); return m; };
  const blob = (r, x, y, z, col, sx = 1, sy = 1, sz = 1, amp = 0.15, ry = 0) => b.addGeometry(blobGeometry(r, 1, ctx.rng, amp, 1), mat4(x, y, z, ry, sx, sy, sz).premultiply(f.m), col);

  // ================================================================= WALL CLOCK (keeps game time) + alarm clock
  const clock = (face, r, x, y, z, ry, o = {}) => {
    const g = new THREE.Group();
    g.position.copy(W(x, y, z)); g.rotation.set(0, f.rot + ry, 0, 'YXZ');
    root.add(g);
    const fm = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshLambertMaterial({ map: face }));
    fm.position.z = (o.depth || 0.03) + 0.0015; g.add(fm);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.08, r * 1.12, o.depth || 0.03, 40), plainMat(o.case || '#5a3a24'));
    body.rotation.x = Math.PI / 2; body.position.z = (o.depth || 0.03) / 2; body.castShadow = true; g.add(body);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 1.03, r * 0.07, 8, 40), plainMat(o.rim || '#3a2414'));
    rim.position.z = (o.depth || 0.03) + 0.004; g.add(rim);
    const hand = (len, wid, col, z) => {
      const p = new THREE.Group(); p.position.z = (o.depth || 0.03) + z; g.add(p);
      const m = new THREE.Mesh(new THREE.BoxGeometry(wid, len, 0.002), plainMat(col)); m.position.y = len * 0.38; p.add(m);
      return p;
    };
    const hh = hand(r * 0.55, r * 0.07, '#141414', 0.003), mh = hand(r * 0.82, r * 0.045, '#141414', 0.005), sh = hand(r * 0.86, r * 0.015, '#a5261b', 0.007);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.05, r * 0.05, 0.004, 12), plainMat('#141414')); cap.rotation.x = Math.PI / 2; cap.position.z = (o.depth || 0.03) + 0.009; g.add(cap);
    updates.push((g2) => {
      const h = g2.time.hour;
      hh.rotation.z = -((h % 12) / 12) * Math.PI * 2;
      mh.rotation.z = -(h % 1) * Math.PI * 2;
      sh.rotation.z = -Math.floor((performance.now() / 1000) % 60) / 60 * Math.PI * 2;
    });
    return g;
  };
  clock(Pp.clockFace('wall'), 0.13, 0.1, fy + 2.02, -4.345, 0, { depth: 0.05 });
  b.cylAt(0.004, 0.004, 0.02, 4, 0.1, fy + 2.17, -4.33, PAL.iron, Math.PI / 2, 0, 0, f.m); // nail

  // relay network chart, framed, under the clock
  b.boxAt(0.5, 0.38, 0.025, 0.08, fy + 1.42, -4.335, PAL.trim, 0, 0, 0, f.m);
  plane(Pp.networkChart(), 0.08, fy + 1.42, -4.32, 0, 0.44, 0.32);
  // pressed lupine above the nightstand
  b.boxAt(0.22, 0.28, 0.02, -1.96, fy + 1.42, -4.335, C('#6a4a2a'), 0, 0, 0, f.m);
  plane(Pp.pressedFlower(), -1.96, fy + 1.42, -4.322, 0, 0.17, 0.23);
  // the lake painting on the west wall, over the woodbox
  b.boxAt(0.035, 0.46, 0.62, -HW + 0.17, fy + 1.62, 0.12, C('#7a5a2a'), 0, 0, 0, f.m);
  b.boxAt(0.03, 0.4, 0.56, -HW + 0.18, fy + 1.62, 0.12, C('#3a2a18'), 0, 0, 0, f.m);
  plane(Pp.lakePainting(), -HW + 0.197, fy + 1.62, 0.12, Math.PI / 2, 0.52, 0.37);

  // ================================================================= DESK: station log, legal pad, batteries, binoculars
  const dt = fy + 0.76;
  // the log: open, pages bowing up from the gutter
  const logW = 0.46, logD = 0.33, lx0 = 1.98, lz0 = -3.84, lyaw = 0.1;
  b.boxAt(logW + 0.02, 0.012, logD + 0.02, lx0, dt + 0.006, lz0, C('#5a2a22'), lyaw, 0, 0, f.m);
  plane(Pp.radioLog(), lx0 - Math.cos(lyaw) * logW / 4, dt + 0.016, lz0 + Math.sin(lyaw) * logW / 4, lyaw, logW / 2, logD, { rx: -Math.PI / 2, rz: 0 }).geometry = halfPage(logW / 2, logD, 0, 0.5, 1);
  plane(Pp.radioLog(), lx0 + Math.cos(lyaw) * logW / 4, dt + 0.016, lz0 - Math.sin(lyaw) * logW / 4, lyaw, logW / 2, logD, { rx: -Math.PI / 2 }).geometry = halfPage(logW / 2, logD, 0.5, 1, -1);
  b.beam(W(1.86, dt + 0.03, -3.7), W(2.02, dt + 0.03, -3.64), 0.008, PAL.yellow, null, 6); // pencil on the page
  b.cylAt(0.004, 0.0, 0.012, 6, 2.025, dt + 0.03, -3.638, C('#3a3a3a'), 0, 0, Math.PI / 2 + 0.36, f.m);
  // legal pad between radio and mic
  b.boxAt(0.2, 0.012, 0.29, 1.26, dt + 0.006, -3.76, C('#7a2a22'), 0.12, 0, 0, f.m);
  flat(Pp.legalPad(), 1.26, dt + 0.0125, -3.76, 0.12, 0.195, 0.28);
  b.beam(W(1.3, dt + 0.016, -3.66), W(1.41, dt + 0.006, -3.75), 0.008, C('#1e3a8a'), null, 6); // ballpoint, rolled off the pad
  b.beam(W(1.41, dt + 0.006, -3.75), W(1.425, dt + 0.005, -3.762), 0.009, C('#e8e4dc'), null, 6);
  // D cells
  for (let i = 0; i < 3; i++) {
    b.cylAt(0.017, 0.017, 0.06, 10, 0.5 + i * 0.037, dt + 0.03, -3.7 + (i % 2) * 0.01, i === 2 ? C('#a8342a') : C('#1e1e1e'), 0, 0, 0, f.m);
    b.cylAt(0.0172, 0.0172, 0.018, 10, 0.5 + i * 0.037, dt + 0.051, -3.7 + (i % 2) * 0.01, C('#b87a3a'), 0, 0, 0, f.m);
  }
  b.cylAt(0.017, 0.017, 0.06, 10, 0.53, dt + 0.017, -3.65, C('#1e1e1e'), 0, 0.6, Math.PI / 2, f.m);
  // binoculars on the window sill
  const sillY = fy + 0.947, backSillZ = -HD + 0.22;
  for (const o of [-0.035, 0.035]) b.cylAt(0.026, 0.03, 0.12, 10, 1.62 + o, sillY + 0.03, backSillZ, C('#262626'), Math.PI / 2, 0.1, 0, f.m);
  b.boxAt(0.04, 0.02, 0.05, 1.62, sillY + 0.03, backSillZ, C('#3a3a3a'), 0.1, 0, 0, f.m);
  // wildflowers in a jar on the same sill
  glassy(new THREE.CylinderGeometry(0.034, 0.03, 0.11, 14, 1, true), glassMat, 1.9, sillY + 0.055, backSillZ);
  glassy(new THREE.CylinderGeometry(0.031, 0.028, 0.07, 14), waterMat, 1.9, sillY + 0.036, backSillZ);
  const flowerCols = [C('#7a5ab0'), C('#e8c040'), C('#f2ece0'), C('#8a5ab8'), C('#d86a3a')];
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9, r = 0.015 + (i % 3) * 0.02;
    const top = V(1.9 + Math.cos(a) * r * 2.5, sillY + 0.2 + (i % 3) * 0.04, backSillZ + Math.sin(a) * r * 1.5);
    b.beam(W(1.9, sillY + 0.01, backSillZ), W(top.x, top.y, top.z), 0.005, C('#4a6a2a'), null, 4);
    if (i % 2 === 0) for (let k = 0; k < 4; k++) blob(0.012, top.x, top.y - k * 0.018, top.z, flowerCols[0].clone().multiplyScalar(1 - k * 0.08));
    else blob(0.02, top.x, top.y, top.z, flowerCols[1 + (i % 4)], 1, 0.6, 1);
  }

  // ================================================================= NIGHTSTAND: paperback, candle, water glass
  const nx = -1.96, nz = -4.05, nt = fy + 0.56;
  coverBox(Pp.paperback('north', 'North of\nEverything', 'R. Calder', '#2a4a5a', '#f2e2b8', (x, w, h) => { x.fillStyle = '#e8a050'; x.beginPath(); x.arc(w / 2, h * 0.55, 60, 0, 6.28); x.fill(); x.fillStyle = '#1a2a30'; x.beginPath(); x.moveTo(0, h * 0.75); x.lineTo(w * 0.35, h * 0.5); x.lineTo(w * 0.6, h * 0.7); x.lineTo(w, h * 0.45); x.lineTo(w, h); x.lineTo(0, h); x.fill(); }),
    0.12, 0.025, 0.18, nx - 0.1, nt + 0.0125, nz + 0.07, 0.3, 0, 0, '#e8dcc0');
  // candle in an enamel chamberstick, burned down and dripping
  b.cylAt(0.06, 0.065, 0.014, 16, nx + 0.15, nt + 0.007, nz - 0.1, PAL.enamel, 0, 0, 0, f.m);
  b.cylAt(0.064, 0.064, 0.004, 16, nx + 0.15, nt + 0.015, nz - 0.1, C('#2a4a7a'), 0, 0, 0, f.m);
  b.cylAt(0.022, 0.022, 0.03, 12, nx + 0.15, nt + 0.03, nz - 0.1, PAL.enamel, 0, 0, 0, f.m);
  b.cylAt(0.017, 0.018, 0.075, 12, nx + 0.15, nt + 0.08, nz - 0.1, C('#f0e6cc'), 0, 0, 0, f.m);
  for (let i = 0; i < 4; i++) { const a = i * 1.7; b.cylAt(0.004, 0.005, 0.03 + (i % 2) * 0.02, 5, nx + 0.15 + Math.cos(a) * 0.018, nt + 0.07 - (i % 2) * 0.01, nz - 0.1 + Math.sin(a) * 0.018, C('#f4ecd6'), 0, 0, 0, f.m); }
  b.cylAt(0.0015, 0.0015, 0.012, 4, nx + 0.15, nt + 0.123, nz - 0.1, PAL.black, 0, 0, 0.2, f.m);
  b.beam(W(nx + 0.21, nt + 0.012, nz - 0.1), W(nx + 0.24, nt + 0.03, nz - 0.1), 0.01, PAL.enamel, null, 4);
  glassy(new THREE.CylinderGeometry(0.03, 0.026, 0.1, 14, 1, true), glassMat, nx + 0.02, nt + 0.05, nz + 0.14);
  glassy(new THREE.CylinderGeometry(0.028, 0.025, 0.06, 14), waterMat, nx + 0.02, nt + 0.031, nz + 0.14);
  // wristwatch by the glass
  b.boxAt(0.025, 0.008, 0.11, nx + 0.1, nt + 0.004, nz + 0.16, C('#4a2a1a'), 0.9, 0, 0, f.m);
  b.cylAt(0.016, 0.016, 0.01, 12, nx + 0.1, nt + 0.01, nz + 0.16, PAL.brass, 0, 0, 0, f.m);
  b.cylAt(0.013, 0.013, 0.002, 12, nx + 0.1, nt + 0.016, nz + 0.16, C('#f2eee2'), 0, 0, 0, f.m);
  // moccasin slippers by the bed
  for (const [ox, oz, a] of [[0, 0, 0.2], [0.12, 0.06, -0.1]]) {
    b.boxAt(0.09, 0.05, 0.24, -2.1 + ox, fy + 0.025, -2.75 + oz, C('#7a5032'), a, 0, 0, f.m);
    b.boxAt(0.07, 0.012, 0.14, -2.1 + ox - Math.sin(a) * 0.04, fy + 0.051, -2.75 + oz - Math.cos(a) * 0.04, C('#e8dcc0'), a, 0, 0, f.m);
  }

  // ================================================================= BED: sweater, open paperback, second pillow, rag rug
  const bx = -2.79;
  const aran = Pp.knit('#d6ccb2', '#b0a284');
  tidy.push(texturedBox(root, aran, f, 0.46, 0.04, 0.34, bx + 0.1, fy + 0.645, -2.98, 0.35));
  tidy.push(texturedBox(root, aran, f, 0.11, 0.34, 0.07, bx + 0.52, fy + 0.5, -2.86, 0.0, 0, 0.08)); // sleeve over the edge
  tidy.push(texturedBox(root, aran, f, 0.1, 0.045, 0.34, bx - 0.1, fy + 0.65, -2.86, -0.6));
  tidy.push(texturedBox(root, aran, f, 0.4, 0.05, 0.08, bx + 0.06, fy + 0.66, -2.8, 0.35)); // ribbed hem
  const book = Pp.paperback('ninth', 'The Ninth\nWinter', 'Edith Marlow', '#8a3a24', '#f6e6c4', (x, w, h) => { x.fillStyle = '#f2e6cc'; for (let i = 0; i < 40; i++) { x.beginPath(); x.arc(Math.random() * w, 160 + Math.random() * (h - 220), 2 + Math.random() * 3, 0, 6.28); x.fill(); } x.fillStyle = '#2a1a14'; x.fillRect(w * 0.45, h * 0.55, 30, 120); x.beginPath(); x.moveTo(w * 0.32, h * 0.58); x.lineTo(w * 0.5, h * 0.4); x.lineTo(w * 0.68, h * 0.58); x.fill(); });
  for (const sd of [-1, 1]) tidy.push(coverBox(book, 0.11, 0.012, 0.17, bx - 0.18 + sd * 0.052 * Math.cos(0.5), fy + 0.645, -3.2 - sd * 0.052 * Math.sin(0.5), 0.5, 0, -sd * 0.2, '#f0e8d4'));
  { const m = new THREE.Mesh(blobGeometry(0.26, 1, ctx.rng, 0.05, 1), plainMat('#cfd4d6')); m.position.copy(W(bx + 0.06, fy + 0.765, -3.9)); m.rotation.set(0.12, f.rot + 0.18, 0, 'YXZ'); m.scale.set(1.0, 0.22, 0.58); m.castShadow = true; root.add(m); tidy.push(m); }
  texturedBox(root, Pp.ragRug(), f, 1.15, 0.008, 0.62, -1.95, fy + 0.008, -3.05, Math.PI / 2 + 0.04, 0, 0, C('#a89a88'));

  // ================================================================= DRYING POLE over the stove: socks, flannel shirt, towel
  const pz = -2.3, py = fy + 2.06; // right under the tie beam, so the cords hang straight down
  b.cylAt(0.016, 0.016, 1.35, 8, -2.6, py, pz, C('#8a6a44'), 0, 0, Math.PI / 2, f.m);
  for (const x of [-3.18, -2.02]) b.beam(W(x, py, pz), W(x, TOP - 0.04, pz), 0.008, PAL.rope, null, 4);
  const sock = (x, col, cuff) => {
    b.boxAt(0.095, 0.28, 0.022, x, py - 0.15, pz + 0.02, col, 0, 0, 0, f.m); // leg, front of the pole
    b.boxAt(0.095, 0.16, 0.022, x, py - 0.08, pz - 0.02, col, 0, 0, 0, f.m); // cuff end, back of the pole
    b.boxAt(0.097, 0.03, 0.024, x, py - 0.135, pz - 0.02, cuff, 0, 0, 0, f.m);
    b.boxAt(0.097, 0.03, 0.024, x, py - 0.03, pz + 0.02, col.clone().multiplyScalar(0.85), 0, 0, 0, f.m);
    b.boxAt(0.095, 0.075, 0.16, x, py - 0.29, pz + 0.09, col, 0, 0, 0, f.m); // foot
    b.boxAt(0.097, 0.077, 0.05, x, py - 0.29, pz + 0.155, cuff, 0, 0, 0, f.m); // toe
    b.boxAt(0.097, 0.06, 0.04, x, py - 0.275, pz + 0.01, cuff, 0, 0, 0, f.m); // heel
  };
  sock(-3.1, C('#a89c88'), C('#a8321e')); sock(-2.97, C('#a89c88'), C('#a8321e'));
  const shirt = T.plaid('#3a4a6a', '#141820', '#8a9ab8');
  for (const sd of [-1, 1]) texturedBox(root, shirt, f, 0.46, 0.5 - (sd > 0 ? 0 : 0.22), 0.012, -2.5, py - 0.25 - (sd > 0 ? 0 : -0.11), pz + sd * 0.016);
  for (const sx2 of [-0.27, 0.27]) texturedBox(root, shirt, f, 0.1, 0.46, 0.014, -2.5 + sx2, py - 0.27, pz + 0.02, 0, 0, sx2 * 0.15);
  texturedBox(root, Pp.stripedTowel('#ece4cf', '#3a5a8a'), f, 0.3, 0.32, 0.01, -2.1, py - 0.16, pz + 0.014);
  texturedBox(root, Pp.stripedTowel('#ece4cf', '#3a5a8a'), f, 0.3, 0.12, 0.01, -2.1, py - 0.06, pz - 0.014);

  // ================================================================= MANTEL on the brick shield
  const SX = -2.72, SZ = -1.2, mxx = -HW + 0.17 + 0.025 + 0.1, my = fy + 1.48;
  b.boxAt(0.2, 0.035, 0.95, mxx, my, SZ, C('#6a4a2e'), 0, 0, 0, f.m);
  for (const z of [SZ - 0.36, SZ + 0.36]) b.boxAt(0.15, 0.1, 0.03, mxx - 0.02, my - 0.065, z, PAL.iron, 0, 0, 0, f.m);
  const mt = my + 0.0175;
  coverBox(Pp.smallLabel('matches', 256, 140, (x, w, h) => {
    x.fillStyle = '#c8321e'; x.fillRect(0, 0, w, h); x.fillStyle = '#f2c840'; x.fillRect(0, 30, w, 80);
    x.fillStyle = '#1a1a1a'; x.textAlign = 'center'; x.font = 'bold 30px "Josefin Sans"'; x.fillText('KITCHEN', w / 2, 66); x.font = 'bold 20px "Josefin Sans"'; x.fillText('STRIKE ANYWHERE', w / 2, 96);
    x.fillStyle = '#f2ece0'; x.font = 'bold 16px "Josefin Sans"'; x.fillText('250 MATCHES', w / 2, 132);
  }), 0.035, 0.06, 0.11, mxx + 0.01, mt + 0.03, SZ - 0.32, 0.05, 0, 0, '#c8321e', 0);
  b.cylAt(0.04, 0.035, 0.085, 12, mxx, mt + 0.043, SZ + 0.3, C('#e8e4dc'), 0, 0, 0, f.m); // enamel mug
  b.cylAt(0.041, 0.041, 0.008, 12, mxx, mt + 0.083, SZ + 0.3, C('#2a3a5a'), 0, 0, 0, f.m);
  b.cylAt(0.035, 0.04, 0.015, 10, mxx + 0.02, mt + 0.008, SZ + 0.08, PAL.brass, 0, 0, 0, f.m); // brass candle stub
  b.cylAt(0.014, 0.014, 0.05, 8, mxx + 0.02, mt + 0.04, SZ + 0.08, C('#efe4c8'), 0, 0, 0, f.m);
  blob(0.035, mxx + 0.02, mt + 0.03, SZ - 0.1, C('#6a4a2a'), 0.8, 1.2, 0.8, 0.3); // pinecone
  b.boxAt(0.12, 0.08, 0.02, mxx - 0.02, mt + 0.045, SZ - 0.05, PAL.trim, Math.PI / 2, 0, 0, f.m); // little framed snapshot
  plane(Pp.smallLabel('snap', 200, 130, (x, w, h) => { x.fillStyle = '#f2ead8'; x.fillRect(0, 0, w, h); const g = x.createLinearGradient(0, 8, 0, h - 8); g.addColorStop(0, '#c8b89a'); g.addColorStop(1, '#8a7a5a'); x.fillStyle = g; x.fillRect(8, 8, w - 16, h - 16); x.fillStyle = '#5a5040'; x.beginPath(); x.moveTo(8, 80); x.lineTo(70, 30); x.lineTo(120, 70); x.lineTo(160, 40); x.lineTo(w - 8, 70); x.lineTo(w - 8, h - 8); x.lineTo(8, h - 8); x.fill(); x.fillStyle = '#3a3428'; x.fillRect(90, 60, 10, 40); x.beginPath(); x.arc(95, 54, 7, 0, 6.28); x.fill(); x.fillStyle = 'rgba(255,240,210,0.3)'; x.fillRect(8, 8, w - 16, h - 16); }), mxx - 0.008, mt + 0.047, SZ - 0.05, Math.PI / 2, 0.1, 0.064);
  // ash bucket + shovel on the hearth
  b.cylAt(0.12, 0.1, 0.26, 14, -2.25, fy + 0.15, -1.68, C('#8a8e8a'), 0, 0, 0, f.m, true);
  b.cylAt(0.112, 0.112, 0.01, 14, -2.25, fy + 0.22, -1.68, C('#5a5652'), 0, 0, 0, f.m);
  b.beam(W(-2.25, fy + 0.2, -1.68), W(-2.3, fy + 0.62, -1.62), 0.014, PAL.iron, null, 4);
  b.boxAt(0.1, 0.008, 0.12, -2.25, fy + 0.22, -1.7, PAL.iron, 0, -0.1, 0, f.m);
  // kindling bucket with rolled newspaper
  b.cylAt(0.13, 0.11, 0.3, 14, -2.2, fy + 0.15, 0.1, C('#6a6e6a'), 0, 0, 0, f.m, true);
  b.cylAt(0.12, 0.12, 0.01, 14, -2.2, fy + 0.22, 0.1, C('#2a2420'), 0, 0, 0, f.m);
  const newsMat = new THREE.MeshLambertMaterial({ map: Pp.newspaper() });
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.34, 10), newsMat);
    m.position.copy(W(-2.2 + (i - 1) * 0.05, fy + 0.34, 0.1 + (i % 2) * 0.04)); m.rotation.set(0.15 * (i - 1), f.rot + i, 0.2, 'YXZ'); m.castShadow = true; root.add(m);
  }
  for (let i = 0; i < 5; i++) b.beam(W(-2.2 + (rnd() - 0.5) * 0.12, fy + 0.2, 0.1 + (rnd() - 0.5) * 0.12), W(-2.2 + (rnd() - 0.5) * 0.2, fy + 0.45 + rnd() * 0.1, 0.1 + (rnd() - 0.5) * 0.2), 0.02, PAL.logEnd.clone().multiplyScalar(0.8), null, 4);

  // ================================================================= KITCHEN: labelled tins and jars, crock, bowl, towel, list
  const lab = Pp.labelAtlas();
  const ab = new GeoBuilder();
  const white = C('#ffffff');
  const tin = (rt, h, x, y, z, name, ry = 0) => {
    const cell = Pp.labelCell(name);
    const g = new THREE.CylinderGeometry(rt, rt, h, 18, 1);
    const uv = g.attributes.uv, n = g.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, cell[0] + 0.5 * (cell[2] - cell[0]), cell[3] - 0.03 * (cell[3] - cell[1]));
      else uv.setXY(i, cell[0] + uv.getX(i) * (cell[2] - cell[0]), cell[1] + uv.getY(i) * (cell[3] - cell[1]));
    }
    ab.addGeometry(g, mat4(x, y + h / 2, z, ry).premultiply(f.m), white);
    g.dispose();
  };
  const shelfX = HW - 0.27;
  const rows = [
    ['beans', 'beans', 'soup', 'hash', 'peaches', 'peaches', 'milk', 'soup', 'beans'],
    ['honey', 'jam', 'jam', 'coffee', 'milk', 'hash', 'honey', 'beans', 'soup'],
  ];
  [fy + 1.4625, fy + 1.8625].forEach((y, r) => {
    let z = -1.82;
    rows[r].forEach((name, i) => {
      const jar = name === 'honey' || name === 'jam';
      const rad = jar ? 0.045 : name === 'coffee' ? 0.06 : 0.04, h = jar ? 0.14 : name === 'coffee' ? 0.15 : 0.11;
      z += rad + 0.012;
      tin(rad, h, shelfX + (rnd() - 0.5) * 0.03, y, z, name, -Math.PI / 2 + (rnd() - 0.5) * 0.9);
      if (!jar && name !== 'coffee' && r === 0 && i % 3 === 1) tin(rad, h, shelfX, y + h, z, rows[1 - r][i] === 'jam' ? 'soup' : 'beans', -Math.PI / 2 + rnd()); // stacked
      z += rad + 0.03 + rnd() * 0.04;
    });
  });
  const kx = 3.06, kt = fy + 0.95;
  tin(0.065, 0.16, kx - 0.1, kt, 1.44, 'coffee', -Math.PI / 2 + 0.2);
  tin(0.04, 0.11, kx + 0.15, kt, -1.25, 'milk', -Math.PI / 2 - 0.4);
  const labelMesh = ctx.addMesh(ab, { mat: new THREE.MeshLambertMaterial({ map: lab, vertexColors: true }) });
  void labelMesh;
  // enamel mugs on cup hooks under the lower shelf
  [['#e8e4dc', '#1e2a4a'], ['#3a5a8a', '#e8e4dc'], ['#e8e4dc', '#a8321e']].forEach(([body, rim], i) => {
    const z = -1.55 + i * 0.22;
    b.beam(W(HW - 0.22, fy + 1.437, z), W(HW - 0.22, fy + 1.4, z), 0.006, PAL.brass, null, 4);
    b.cylAt(0.04, 0.036, 0.085, 12, HW - 0.22, fy + 1.33, z + 0.012, C(body), 0.25, 0, 0, f.m);
    b.cylAt(0.041, 0.041, 0.008, 12, HW - 0.22, fy + 1.372, z + 0.023, C(rim), 0.25, 0, 0, f.m);
  });
  // crock of wooden spoons
  b.cylAt(0.06, 0.055, 0.14, 14, kx + 0.12, kt + 0.07, -0.55, C('#e4dcc8'), 0, 0, 0, f.m);
  b.cylAt(0.061, 0.061, 0.02, 14, kx + 0.12, kt + 0.1, -0.55, C('#3a5a8a'), 0, 0, 0, f.m);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3, tip = W(kx + 0.12 + Math.cos(a) * 0.05, kt + 0.32 + (i % 2) * 0.04, -0.55 + Math.sin(a) * 0.05);
    b.beam(W(kx + 0.12, kt + 0.04, -0.55), tip, 0.012, C('#b88a5a'), null, 4);
    const tp = f.toWorld(0, 0, 0); void tp;
    b.addGeometry(blobGeometry(0.022, 0, ctx.rng, 0.05, 0.5), new THREE.Matrix4().makeTranslation(tip.x, tip.y, tip.z), C('#b88a5a'));
  }
  // bowl of apples and onions
  b.cylAt(0.13, 0.07, 0.07, 16, kx - 0.04, kt + 0.035, -1.6, C('#e4e0d6'), 0, 0, 0, f.m);
  b.cylAt(0.131, 0.131, 0.01, 16, kx - 0.04, kt + 0.07, -1.6, C('#2a4a7a'), 0, 0, 0, f.m);
  [[0.04, 0.03, '#a8281e'], [-0.05, 0.02, '#c8a050'], [0.0, -0.05, '#8a2a1e'], [-0.02, 0.06, '#c8a050'], [0.05, -0.04, '#6a8a2a']].forEach(([ox, oz, c], i) => blob(0.035, kx - 0.04 + ox, kt + 0.085 + (i > 2 ? 0.03 : 0), -1.6 + oz, C(c), 1, 0.9, 1, 0.08));
  // bread knife on the board, soap and a sponge by the sink
  b.boxAt(0.012, 0.004, 0.2, kx - 0.08, kt + 0.075, -0.82, C('#c8c8c4'), 0.4, 0, 0, f.m);
  b.boxAt(0.018, 0.014, 0.1, kx - 0.12, kt + 0.078, -0.68, C('#5a3a22'), 0.4, 0, 0, f.m);
  b.cylAt(0.025, 0.028, 0.14, 10, kx + 0.16, kt + 0.07, 0.42, C('#5a8a4a'), 0, 0, 0, f.m);
  b.cylAt(0.008, 0.012, 0.03, 6, kx + 0.16, kt + 0.155, 0.42, C('#e8e4dc'), 0, 0, 0, f.m);
  b.boxAt(0.07, 0.03, 0.1, kx + 0.12, kt + 0.015, 0.3, C('#d8b030'), 0.3, 0, 0, f.m);
  b.boxAt(0.07, 0.008, 0.1, kx + 0.12, kt + 0.034, 0.3, C('#3a6a3a'), 0.3, 0, 0, f.m);
  // tea towel hung over a cabinet handle
  texturedBox(root, Pp.stripedTowel(), f, 0.008, 0.36, 0.22, kx - 0.325, fy + 0.52, 0.38);
  texturedBox(root, Pp.stripedTowel(), f, 0.03, 0.012, 0.22, kx - 0.315, fy + 0.7, 0.38);
  // supply list pinned beside the window
  plane(Pp.supplyList(), HW - 0.16, fy + 1.98, 2.0, -Math.PI / 2, 0.15, 0.23, { rz: 0.04 });
  b.cylAt(0.008, 0.008, 0.01, 8, HW - 0.165, fy + 2.08, 2.0, C('#c0281c'), 0, 0, Math.PI / 2, f.m);
  // dried herbs hanging from the tie beam
  for (const [x, col] of [[2.05, '#6a7a4a'], [2.32, '#8a7a4a'], [2.6, '#5a6a3a'], [2.88, '#7a6a5a']]) {
    const top = TOP - 0.03, by = top - 0.26 - (x * 7 % 3) * 0.03;
    b.beam(W(x, top, 1.5), W(x, by, 1.5), 0.005, PAL.rope, null, 3);
    b.cylAt(0.014, 0.014, 0.025, 6, x, by, 1.5, C('#a8322a'), 0, 0, 0, f.m);
    for (let k = 0; k < 9; k++) {
      const a = k * 0.7, rr2 = 0.02 + (k % 3) * 0.012;
      b.beam(W(x, by, 1.5), W(x + Math.cos(a) * rr2, by - 0.18 - (k % 3) * 0.03, 1.5 + Math.sin(a) * rr2), 0.005, C('#6a5a3a'), null, 3);
      blob(0.022, x + Math.cos(a) * rr2 * 1.1, by - 0.13 - (k % 3) * 0.03, 1.5 + Math.sin(a) * rr2 * 1.1, C(col).multiplyScalar(0.85 + (k % 3) * 0.1), 0.8, 1.6, 0.8, 0.3);
    }
  }

  // ================================================================= DINING TABLE: solitaire, candle in a bottle, salt + pepper
  const tx = 0.7, tz = 1.5, tt = fy + 0.76;
  const sol = texturedPlane(root, Pp.solitaire(), f, tx + 0.29, tt + 0.0015, tz - 0.2, -0.06, 0.5, 0.35, { rx: -Math.PI / 2, transparent: true });
  sol.material.alphaTest = 0.4; sol.material.transparent = false;
  b.cylAt(0.036, 0.038, 0.17, 12, tx - 0.12, tt + 0.085, tz - 0.28, C('#2a4a2e'), 0, 0, 0, f.m);
  b.cylAt(0.014, 0.034, 0.06, 12, tx - 0.12, tt + 0.2, tz - 0.28, C('#2a4a2e'), 0, 0, 0, f.m);
  b.cylAt(0.013, 0.013, 0.08, 10, tx - 0.12, tt + 0.27, tz - 0.28, C('#e8dcc0'), 0, 0, 0, f.m);
  for (let i = 0; i < 9; i++) { const a = i * 0.7, len = 0.025 + (i % 3) * 0.02, r = 0.02 + len * 0.15; b.cylAt(0.004, 0.006, len, 5, tx - 0.12 + Math.cos(a) * r, tt + 0.232 - len / 2, tz - 0.28 + Math.sin(a) * r, C(i % 3 === 1 ? '#c83a2a' : i % 3 === 2 ? '#3a6a8a' : '#f0e4c8'), Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35, f.m); }
  b.cylAt(0.024, 0.02, 0.014, 10, tx - 0.12, tt + 0.235, tz - 0.28, C('#efe2c4'), 0, 0, 0, f.m); // wax collar
  b.cylAt(0.0015, 0.0015, 0.012, 4, tx - 0.12, tt + 0.315, tz - 0.28, PAL.black, 0, 0, 0, f.m);
  for (const [ox, col] of [[-0.52, '#efeae0'], [-0.46, '#3a3a3a']]) { b.cylAt(0.016, 0.019, 0.07, 10, tx + ox, tt + 0.035, tz + 0.32, C('#d8dce0'), 0, 0, 0, f.m); b.cylAt(0.017, 0.017, 0.015, 10, tx + ox, tt + 0.077, tz + 0.32, col === '#efeae0' ? PAL.metal : PAL.brass, 0, 0, 0, f.m); }

  // gingham oilcloth with the edges hanging down
  const ging = Pp.gingham();
  flat(ging, tx, tt + 0.0008, tz, 0, 1.26, 0.86).material.polygonOffsetUnits = -2;
  for (const [ox, oz, w, d] of [[0, 0.43, 1.26, 0.006], [0, -0.43, 1.26, 0.006], [0.63, 0, 0.006, 0.86], [-0.63, 0, 0.006, 0.86]]) texturedBox(root, ging, f, w, 0.1, d, tx + ox, tt - 0.05, tz + oz);
  // canoe paddle up on the east wall, over the kitchen window
  b.cylAt(0.016, 0.016, 1.0, 8, HW - 0.2, fy + 2.42, 0.45, C('#b88a5a'), Math.PI / 2, 0, 0, f.m);
  b.addGeometry(blobGeometry(0.2, 1, ctx.rng, 0.02, 1), mat4(HW - 0.2, fy + 2.42, 1.15, 0, 0.1, 0.4, 1.4).premultiply(f.m), C('#a87a4a'));
  b.boxAt(0.04, 0.05, 0.09, HW - 0.2, fy + 2.42, -0.1, C('#7a5030'), 0, 0, 0, f.m); // T-grip
  for (const z of [0.2, 0.9]) b.boxAt(0.12, 0.03, 0.03, HW - 0.22, fy + 2.38, z, PAL.trim, 0, 0, 0, f.m);
  // folded wool blanket and work gloves on the trunk
  texturedBox(root, T.plaid('#4a5a3a', '#1c2018', '#8a9a6a'), f, 0.5, 0.09, 0.36, 1.98, fy + 0.565, 3.95, 0.06);
  for (const [ox, a] of [[0, 0.3], [0.08, -0.2]]) { b.boxAt(0.09, 0.02, 0.15, 2.48 + ox, fy + 0.535, 3.92, C('#b8945a'), a, 0, 0, f.m); for (let k = 0; k < 4; k++) b.boxAt(0.016, 0.018, 0.06, 2.48 + ox + Math.cos(a) * (-0.03 + k * 0.02) - Math.sin(a) * 0.09, fy + 0.535, 3.92 - Math.sin(a) * (-0.03 + k * 0.02) - Math.cos(a) * 0.09, C('#a8844a'), a, 0, 0, f.m); }

  // ================================================================= ARMCHAIR SIDE TABLE: newspaper + reading glasses
  const stx = -1.45, stz = 0.35, stt = fy + 0.615;
  coverBox(Pp.newspaper(), 0.2, 0.012, 0.26, stx - 0.04, stt + 0.006, stz - 0.04, 0.45, 0, 0, '#d8d2c2');
  for (const o of [-0.03, 0.03]) b.addGeometry(new THREE.TorusGeometry(0.022, 0.003, 6, 16), mat4(stx - 0.06 + o, stt + 0.015, stz - 0.1, 0, 1, 1, 1, Math.PI / 2).premultiply(f.m), C('#3a2a1a'));
  b.beam(W(stx - 0.068, stt + 0.016, stz - 0.1), W(stx - 0.052, stt + 0.016, stz - 0.1), 0.003, C('#3a2a1a'), null, 3);

  // ================================================================= DOOR AREA: key rack, height marks, duffel bag
  b.boxAt(0.22, 0.07, 0.02, -0.86, fy + 1.48, HD - 0.155, C('#6a4a2e'), 0, 0, 0, f.m);
  for (let i = 0; i < 3; i++) b.cylAt(0.004, 0.004, 0.04, 5, -0.94 + i * 0.08, fy + 1.465, HD - 0.18, PAL.brass, Math.PI / 2, 0, 0, f.m);
  b.addGeometry(new THREE.TorusGeometry(0.018, 0.003, 6, 14), mat4(-0.94, fy + 1.44, HD - 0.19, 0, 1, 1, 1, 0, 0).premultiply(f.m), PAL.metal);
  b.boxAt(0.014, 0.05, 0.004, -0.945, fy + 1.4, HD - 0.19, C('#c8a040'), 0, 0, 0.2, f.m);
  b.boxAt(0.014, 0.045, 0.004, -0.932, fy + 1.405, HD - 0.192, C('#b8b8b0'), 0, 0, -0.1, f.m);
  b.boxAt(0.03, 0.05, 0.008, -0.95, fy + 1.39, HD - 0.196, C('#5a2a1a'), 0, 0, 0.15, f.m); // leather fob
  // pencil marks inside the doorway, on the jamb liner (the frame face you brush past)
  const hm0 = 0.85, hm1 = 1.55;
  plane(Pp.heightMarks(hm0, hm1), 0.534, fy + (hm0 + hm1) / 2, HD, -Math.PI / 2, 0.32, hm1 - hm0);
  // Sam's duffel, half unpacked, under the front window
  const dbx = -1.92, dbz = 3.98;
  b.addGeometry(new THREE.CylinderGeometry(0.17, 0.17, 0.7, 14), mat4(dbx, fy + 0.15, dbz, 0.05, 1, 1, 0.9, 0, Math.PI / 2).premultiply(f.m), C('#4e5236'));
  for (const sd of [-1, 1]) b.cylAt(0.165, 0.165, 0.02, 14, dbx + sd * 0.35, fy + 0.15, dbz, C('#3a3e28'), 0, 0.05, Math.PI / 2, f.m);
  b.boxAt(0.56, 0.02, 0.07, dbx, fy + 0.31, dbz, C('#1e1e18'), 0.05, 0, 0, f.m); // open zip
  texturedBox(root, T.plaid('#8a2a22', '#1a1414'), f, 0.26, 0.07, 0.16, dbx - 0.05, fy + 0.32, dbz + 0.02, 0.4, 0.2, 0.1);
  texturedBox(root, Pp.knit('#3a4a5a', '#c8c0a8'), f, 0.2, 0.06, 0.12, dbx + 0.16, fy + 0.31, dbz - 0.03, -0.3, -0.15, 0);
  for (const sd of [-1, 1]) { b.beam(W(dbx + sd * 0.12, fy + 0.3, dbz + 0.1), W(dbx + sd * 0.08, fy + 0.4, dbz + 0.12), 0.025, C('#2a2a1e'), null, 4); }
  b.beam(W(dbx - 0.12, fy + 0.4, dbz + 0.12), W(dbx + 0.08, fy + 0.4, dbz + 0.12), 0.025, C('#2a2a1e'), null, 4);
  b.beam(W(dbx + 0.35, fy + 0.1, dbz + 0.12), W(dbx + 0.62, fy + 0.01, dbz - 0.2), 0.035, C('#2a2a1e'), null, 4); // strap trailing on the floor
  b.boxAt(0.25, 0.05, 0.18, dbx + 0.55, fy + 0.025, dbz - 0.28, C('#2a3a5a'), 0.6, 0, 0, f.m); // shaving kit
  ctx.box(f, dbx, dbz, 0.37, 0.19, 0, fy - 0.1, fy + 0.35, { walk: false });

  // ================================================================= WASH STAND: soap, razor, toothbrush, striped towel, mirror
  const wx = -2.95, wz = 3.85, wt = fy + 0.82;
  b.boxAt(0.1, 0.012, 0.07, wx + 0.12, wt + 0.006, wz - 0.36, PAL.enamel, 0, 0, 0, f.m);
  b.boxAt(0.07, 0.022, 0.045, wx + 0.12, wt + 0.022, wz - 0.36, C('#e8d8a8'), 0.2, 0, 0, f.m);
  b.cylAt(0.032, 0.028, 0.09, 10, wx - 0.14, wt + 0.045, wz + 0.31, C('#c8d0c8'), 0, 0, 0, f.m);
  b.beam(W(wx - 0.14, wt + 0.03, wz + 0.31), W(wx - 0.12, wt + 0.17, wz + 0.29), 0.008, C('#a8321e'), null, 4);
  b.boxAt(0.01, 0.025, 0.012, wx - 0.12, wt + 0.17, wz + 0.282, C('#f2f2ec'), 0, 0, 0.1, f.m);
  b.beam(W(wx + 0.12, wt + 0.006, wz - 0.24), W(wx + 0.17, wt + 0.006, wz - 0.12), 0.012, C('#2a2a2a'), null, 4); // razor
  b.boxAt(0.04, 0.008, 0.012, wx + 0.18, wt + 0.006, wz - 0.11, C('#c8c8c4'), 0.4, 0, 0, f.m);
  b.cylAt(0.018, 0.022, 0.05, 10, wx - 0.1, wt + 0.025, wz - 0.36, C('#7a4a2a'), 0, 0, 0, f.m); // shaving brush
  b.cylAt(0.022, 0.012, 0.04, 10, wx - 0.1, wt + 0.07, wz - 0.36, C('#e8e0d0'), 0, 0, 0, f.m);
  texturedBox(root, Pp.stripedTowel('#efe8d8', '#a8321e'), f, 0.02, 0.5, 0.27, wx + 0.235, fy + 0.56, wz + 0.2);

  // ================================================================= WINDOW SILLS: nest, stones and a feather; lamp; bottle + plant
  const wSill = (cx, cz, ry) => (u) => { const c = Math.cos(ry), sn = Math.sin(ry); const lx = u, lz = -0.22; return [cx + lx * c + lz * sn, cz - lx * sn + lz * c]; };
  const west = wSill(-HW, 1.6, -Math.PI / 2);
  { const [x, z] = west(-0.35); b.addGeometry(new THREE.TorusGeometry(0.05, 0.022, 6, 14), mat4(x, sillY + 0.02, z, 0, 1, 1, 1, Math.PI / 2).premultiply(f.m), C('#6a5034')); blob(0.04, x, sillY + 0.012, z, C('#4a3a26'), 1, 0.4, 1); for (let i = 0; i < 3; i++) blob(0.012, x + (i - 1) * 0.015, sillY + 0.03, z + (i % 2) * 0.01, C('#a8c0c8'), 1, 0.8, 1.2, 0.05); }
  [[0.05, 0.028, '#8a8a84'], [0.13, 0.022, '#c8b8a0'], [0.2, 0.018, '#5a5a5e']].forEach(([u, r, c]) => { const [x, z] = west(u); blob(r, x, sillY + r * 0.6, z, C(c), 1.2, 0.6, 1); });
  { const [x, z] = west(0.38); b.boxAt(0.02, 0.003, 0.17, x, sillY + 0.003, z, C('#d8d4cc'), 0.3, 0, 0, f.m); b.beam(W(x, sillY + 0.004, z - 0.08), W(x, sillY + 0.004, z + 0.08), 0.003, C('#5a5048'), null, 3); }
  const eastFront = wSill(2.15, HD, 0);
  { const [x, z] = eastFront(0.3); // kerosene lamp
    b.cylAt(0.055, 0.06, 0.012, 14, x, sillY + 0.006, z, PAL.brass, 0, 0, 0, f.m);
    glassy(new THREE.SphereGeometry(0.05, 14, 10), new THREE.MeshStandardMaterial({ color: 0xc89a5a, transparent: true, opacity: 0.6, roughness: 0.1, depthWrite: false }), x, sillY + 0.05, z).scale.set(1, 0.8, 1);
    b.cylAt(0.025, 0.03, 0.02, 12, x, sillY + 0.095, z, PAL.brass, 0, 0, 0, f.m);
    glassy(new THREE.CylinderGeometry(0.022, 0.03, 0.15, 14, 1, true), glassMat, x, sillY + 0.18, z);
    b.boxAt(0.012, 0.03, 0.003, x, sillY + 0.12, z, C('#e8dcc0'), 0, 0, 0, f.m); }
  { const [x, z] = eastFront(-0.3); for (let i = 0; i < 3; i++) blob(0.03, x + i * 0.07, sillY + 0.03, z, C('#6a4a2a'), 0.8, 1.3, 0.8, 0.3); }
  const westFront = wSill(-2.15, HD, 0);
  { const [x, z] = westFront(-0.32); b.cylAt(0.03, 0.032, 0.14, 12, x, sillY + 0.07, z, C('#2a4a7a'), 0, 0, 0, f.m); b.cylAt(0.01, 0.022, 0.05, 10, x, sillY + 0.165, z, C('#2a4a7a'), 0, 0, 0, f.m); }
  { const [x, z] = westFront(0.3); b.cylAt(0.055, 0.042, 0.09, 12, x, sillY + 0.045, z, C('#a85a3a'), 0, 0, 0, f.m); b.cylAt(0.058, 0.058, 0.015, 12, x, sillY + 0.09, z, C('#b8664a'), 0, 0, 0, f.m); for (let i = 0; i < 6; i++) { const a = i * 1.05; blob(0.03, x + Math.cos(a) * 0.035, sillY + 0.12 + (i % 2) * 0.04, z + Math.sin(a) * 0.03, C('#4a6a34').multiplyScalar(0.9 + (i % 3) * 0.1), 1, 1.4, 0.6, 0.2); } }

  // ================================================================= SNOWSHOES crossed on the back gable
  const shoe = (cx, cy, z, ang) => {
    const P = (u, v) => { u *= 1.35; v *= 1.35; return W(cx + u * Math.cos(ang) - v * Math.sin(ang), cy + u * Math.sin(ang) + v * Math.cos(ang), z); };
    const pts = [];
    for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI; pts.push([0.08 + Math.cos(a) * 0.28, Math.sin(a) * 0.14]); }
    pts.push([-0.42, 0.01], [-0.42, -0.01]);
    for (let i = 16; i >= 0; i--) { const a = (i / 16) * Math.PI; pts.push([0.08 + Math.cos(a) * 0.28, -Math.sin(a) * 0.14]); }
    for (let i = 0; i < pts.length - 1; i++) b.beam(P(...pts[i]), P(...pts[i + 1]), 0.04, C('#b8925a'), null, 4);
    for (let k = -4; k <= 5; k++) { const u = k * 0.05; const h = Math.sqrt(Math.max(0, 1 - ((u - 0.08) / 0.28) ** 2)) * 0.135 * (u < -0.2 ? (u + 0.42) / 0.22 : 1); if (h > 0.01) b.beam(P(u, -h), P(u, h), 0.009, C('#d8c49a'), null, 3); }
    for (let k = -2; k <= 2; k++) b.beam(P(-0.38, k * 0.02), P(0.34, k * 0.05), 0.009, C('#d8c49a'), null, 3);
    b.beam(P(0.06, -0.12), P(0.06, 0.12), 0.02, C('#7a5a3a'), null, 4);
    b.beam(P(-0.12, -0.12), P(-0.12, 0.12), 0.02, C('#7a5a3a'), null, 4);
    b.boxAt(0.1, 0.12, 0.02, 0, 0, 0, C('#4a2a1a'), 0, 0, 0, new THREE.Matrix4().compose(P(0.0, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, f.rot, ang, 'YXZ')), V(1, 1, 1)));
  };
  shoe(-0.14, TOP + 0.62, -HD + 0.06, 1.05);
  shoe(0.14, TOP + 0.62, -HD + 0.09, Math.PI - 1.05);
  b.cylAt(0.005, 0.005, 0.06, 4, 0, TOP + 0.78, -HD + 0.04, PAL.iron, Math.PI / 2, 0, 0, f.m);

  // ================================================================= interactions for the new readables
  const readNote = (g, id) => { g.story.addNote(id); g.ui.showNote(g.notes[id]); g.audio.page(); };
  ctx.interact('cabin_log', W(lx0, dt + 0.05, lz0), { label: 'Read the station log', radius: 1.6, onUse: (g) => readNote(g, 'radio_log') });
  ctx.interact('door_marks', W(0.535, fy + 1.12, HD + 0.03), { label: 'Look at the door frame', radius: 1.3, size: 0.12, onUse: (g) => readNote(g, 'door_marks') });
  ctx.interact('cabin_paper', W(stx - 0.04, stt + 0.03, stz - 0.04), { label: 'Read the newspaper', radius: 1.5, onUse: (g) => readNote(g, 'newspaper') });

  return { tidy, update: (g) => { for (const u of updates) u(g); } };
}

// one page of an open book: a plane bowed up from the gutter, uv window [u0,u1] of the two-page spread
function halfPage(w, d, u0, u1, side) {
  const g = new THREE.PlaneGeometry(w, d, 8, 1);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const t = (p.getX(i) / w + 0.5); // 0 at left edge
    const fromGutter = side > 0 ? 1 - t : t; // 0 at the gutter
    p.setZ(i, Math.sin(Math.min(1, fromGutter * 2.2) * Math.PI * 0.5) * 0.012 * (1 - fromGutter * 0.6));
    uv.setX(i, u0 + uv.getX(i) * (u1 - u0));
  }
  g.computeVertexNormals();
  return g;
}
