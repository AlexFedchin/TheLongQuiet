// Interiors: Orrin Dam control house and the Kestrel Mine (tunnel + Daniel's den).
import * as THREE from 'three';
import { GeoBuilder, mat4, textTexture, blobGeometry } from '../engine/geo.js';
import { POI, MINE, heightAt } from './layout.js';
import { PAL, C, V, frameAt, subFrame, chair, texturedPlane } from './propkit.js';
import * as T from './textures.js';
import { withArt } from './textures.js';

const think = (g, text) => g.dlg.play([{ s: 'N', t: text }], { interruptible: true }); // noticing: subtitle only, not voiced

// ====================================================================== DAM CONTROL HOUSE
export function buildDamHouse(ctx) {
  const H = POI.damHouse;
  const hf = frameAt(H.x, H.z, POI.dam.rot + Math.PI, heightAt(H.x, H.z));
  const b = new GeoBuilder();
  const hw = 2.6, hd = 2.1, wallH = 3.0, fy = 0.3;
  const conc = PAL.concrete, concD = PAL.concreteDark;
  // plinth + steps
  b.boxAt(hw * 2 + 0.5, 0.5, hd * 2 + 0.5, 0, 0.05, 0, concD, 0, 0, 0, hf.m);
  for (let i = 0; i < 2; i++) b.boxAt(1.4, 0.14, 0.32, 1.2, fy - 0.08 - i * 0.14, hd + 0.4 + i * 0.3, concD, 0, 0, 0, hf.m);
  // floor: worn linoleum tiles
  for (let i = 0; i < 10; i++) for (let j = 0; j < 8; j++) {
    b.boxAt(0.5, 0.02, 0.5, -hw + 0.27 + i * 0.52, fy + 0.01, -hd + 0.27 + j * 0.52, (i + j) % 2 ? C('#7a7468') : C('#8e8676'), 0, 0, 0, hf.m);
  }
  // walls with openings, built in strips; door on +z (local) at x 0.7..1.7
  const door = { x0: 0.7, x1: 1.7 };
  const wins = { front: [[-1.9, -0.6]], back: [[-1.0, 1.0]], left: [[-0.7, 0.7]], right: [] };
  const wall = (axis, sign, openings, doorSpan) => {
    const len = axis === 'x' ? hw * 2 : hd * 2;
    const at = (u, y, h, w2) => {
      const t = 0.22;
      if (axis === 'x') b.boxAt(w2, h, t, -hw + u + w2 / 2, fy + y + h / 2, sign * hd, conc, 0, 0, 0, hf.m);
      else b.boxAt(t, h, w2, sign * hw, fy + y + h / 2, -hd + u + w2 / 2, conc, 0, 0, 0, hf.m);
    };
    let u = 0;
    const ops = openings.map(([a, c]) => ({ u0: a + len / 2, u1: c + len / 2, y0: 1.0, y1: 2.0 }));
    if (doorSpan) ops.push({ u0: doorSpan.x0 + len / 2, u1: doorSpan.x1 + len / 2, y0: 0, y1: 2.15 });
    ops.sort((p, q) => p.u0 - q.u0);
    for (const o of ops) {
      if (o.u0 > u) at(u, 0, wallH, o.u0 - u);
      if (o.y0 > 0) at(o.u0, 0, o.y0, o.u1 - o.u0);
      at(o.u0, o.y1, wallH - o.y1, o.u1 - o.u0);
      u = o.u1;
    }
    if (u < len) at(u, 0, len - u > 0 ? wallH : 0, len - u);
    return ops;
  };
  const frontOps = wall('x', 1, wins.front, door);
  wall('x', -1, wins.back);
  wall('z', -1, wins.left);
  wall('z', 1, wins.right);
  // roof slab + parapet + downpipe
  b.boxAt(hw * 2 + 0.7, 0.25, hd * 2 + 0.7, 0, fy + wallH + 0.12, 0, concD, 0, 0, 0, hf.m);
  b.boxAt(hw * 2 + 0.7, 0.3, 0.12, 0, fy + wallH + 0.4, hd + 0.29, concD, 0, 0, 0, hf.m);
  b.cylAt(0.05, 0.05, wallH + 0.3, 8, hw + 0.2, fy + (wallH + 0.3) / 2, hd + 0.2, PAL.rust, 0, 0, 0, hf.m);
  // ceiling inside + hanging bulb
  b.boxAt(hw * 2 - 0.2, 0.04, hd * 2 - 0.2, 0, fy + wallH - 0.02, 0, C('#b8b2a4'), 0, 0, 0, hf.m);
  b.beam(V(0, fy + wallH - 0.03, 0).applyMatrix4(hf.m), V(0, fy + wallH - 0.55, 0).applyMatrix4(hf.m), 0.012, PAL.black, null, 3);
  b.cylAt(0.11, 0.05, 0.08, 12, 0, fy + wallH - 0.6, 0, C('#2a4a3a'), 0, 0, 0, hf.m);
  b.cylAt(0.035, 0.035, 0.06, 8, 0, fy + wallH - 0.66, 0, C('#d8d0b8'), 0, 0, 0, hf.m);
  // windows: frames + glass
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xa8b4b8, transparent: true, opacity: 0.22, roughness: 0.2, metalness: 0.2, depthWrite: false });
  const addWindow = (cx, cz, ry, w) => {
    const wf = subFrame(hf, cx, 0, cz, ry);
    for (const s of [-1, 1]) {
      b.boxAt(w + 0.1, 0.06, 0.06, 0, fy + 1.0 + (s > 0 ? 1.0 : 0), 0, PAL.metal, 0, 0, 0, wf.m);
      b.boxAt(0.06, 1.0, 0.06, s * w / 2, fy + 1.5, 0, PAL.metal, 0, 0, 0, wf.m);
    }
    b.boxAt(0.04, 1.0, 0.05, 0, fy + 1.5, 0, PAL.metal, 0, 0, 0, wf.m);
    b.boxAt(w, 0.04, 0.05, 0, fy + 1.5, 0, PAL.metal, 0, 0, 0, wf.m);
    b.boxAt(w + 0.2, 0.05, 0.32, 0, fy + 0.98, 0, concD, 0, 0, 0, wf.m);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.0), glassMat);
    pane.position.copy(wf.toWorld(0, fy + 1.5, 0));
    pane.rotation.y = wf.rot;
    pane.renderOrder = 3;
    ctx.root.add(pane);
  };
  addWindow(-1.25, hd, 0, 1.3);
  addWindow(0, -hd, Math.PI, 2.0);
  addWindow(-hw, 0, -Math.PI / 2, 1.4);
  // door (steel, ajar)
  const dm = new GeoBuilder();
  dm.boxAt(1.0, 2.12, 0.05, 0.5, 1.06, 0, C('#4a5a52'));
  dm.boxAt(0.8, 0.5, 0.06, 0.5, 1.6, 0, C('#3e4c46'));
  dm.cylAt(0.03, 0.03, 0.1, 8, 0.88, 1.0, 0, PAL.metal, Math.PI / 2, 0, 0);
  const doorMesh = new THREE.Mesh(dm.build(), ctx.mat);
  doorMesh.castShadow = true;
  const pivot = new THREE.Group();
  pivot.position.copy(hf.toWorld(door.x0, fy, hd));
  pivot.rotation.y = hf.rot - 1.2;
  pivot.add(doorMesh);
  ctx.root.add(pivot);
  void frontOps;

  // two-tone painted walls: green wainscot with a dado rail
  for (const [cx, cz, w2, d2] of [[0, -hd + 0.125, hw * 2 - 0.3, 0.02], [-hw + 0.125, 0, 0.02, hd * 2 - 0.3], [hw - 0.125, 0, 0.02, hd * 2 - 0.3]]) {
    b.boxAt(w2, 1.0, d2, cx, fy + 0.5, cz, C('#4e6256'), 0, 0, 0, hf.m);
    b.boxAt(w2 + (d2 > 0.05 ? 0 : 0.02), 0.06, d2 + 0.03, cx, fy + 1.02, cz, C('#3a4a40'), 0, 0, 0, hf.m);
  }
  // ---- interior furnishings
  // control panel along the back wall (under the big window)
  b.boxAt(3.0, 0.95, 0.6, 0, fy + 0.475, -hd + 0.42, C('#55605c'), 0, 0, 0, hf.m);
  b.boxAt(3.04, 0.05, 0.66, 0, fy + 0.97, -hd + 0.42, C('#3e4844'), 0, 0, 0, hf.m);
  b.boxAt(3.0, 0.5, 0.06, 0, fy + 0.72, -hd + 0.12, C('#4a5450'), -0.0, -0.35, 0, hf.m);
  texturedPlane(ctx.root, T.gauges(), hf, 0, fy + 0.78, -hd + 0.735, 0, 2.9, 0.33, { rx: -0.0 });
  for (let i = 0; i < 10; i++) {
    b.cylAt(0.02, 0.02, 0.03, 8, -1.3 + i * 0.29, fy + 0.99, -hd + 0.55, i % 3 ? PAL.white : PAL.red, 0, 0, 0, hf.m);
    b.beam(V(-1.3 + i * 0.29, fy + 1.0, -hd + 0.4).applyMatrix4(hf.m), V(-1.3 + i * 0.29 + 0.03, fy + 1.08, -hd + 0.38).applyMatrix4(hf.m), 0.012, PAL.black, null, 4);
  }
  // valve wheel on the left wall
  const vwf = subFrame(hf, -hw + 0.3, fy + 1.3, 1.2, Math.PI / 2);
  b.addGeometry(new THREE.TorusGeometry(0.32, 0.03, 8, 24), new THREE.Matrix4().premultiply(vwf.m), C('#8a2a22'));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI; b.beam(vwf.toWorld(Math.cos(a) * 0.32, Math.sin(a) * 0.32, 0), vwf.toWorld(-Math.cos(a) * 0.32, -Math.sin(a) * 0.32, 0), 0.025, C('#8a2a22'), null, 4); }
  b.cylAt(0.06, 0.06, 0.32, 10, -hw + 0.18, fy + 1.3, 1.2, PAL.metal, 0, 0, Math.PI / 2, hf.m);
  // desk with typewriter, papers, records box, lamp, chair
  const dx = -1.2, dz = 1.1;
  b.boxAt(1.4, 0.05, 0.75, dx, fy + 0.76, dz, PAL.plank, 0, 0, 0, hf.m);
  for (const [ox, oz] of [[-0.65, -0.33], [0.65, -0.33], [-0.65, 0.33], [0.65, 0.33]]) b.boxAt(0.04, 0.76, 0.04, dx + ox, fy + 0.38, dz + oz, PAL.metal, 0, 0, 0, hf.m);
  b.boxAt(0.44, 0.6, 0.66, dx + 0.45, fy + 0.3, dz, C('#6a7468'), 0, 0, 0, hf.m);
  // typewriter
  b.boxAt(0.42, 0.1, 0.34, dx - 0.15, fy + 0.84, dz - 0.05, C('#2a2c2a'), 0.1, 0, 0, hf.m);
  b.boxAt(0.44, 0.06, 0.08, dx - 0.15, fy + 0.92, dz - 0.18, C('#1e201e'), 0.1, 0, 0, hf.m);
  b.boxAt(0.22, 0.2, 0.004, dx - 0.15, fy + 1.0, dz - 0.18, PAL.paper, 0.1, 0.15, 0, hf.m);
  for (let i = 0; i < 4; i++) for (let k = 0; k < 9; k++) b.cylAt(0.012, 0.012, 0.012, 6, dx - 0.31 + k * 0.04, fy + 0.9 - i * 0.005, dz + 0.0 + i * 0.035, PAL.white, 0, 0, 0, hf.m);
  for (let i = 0; i < 6; i++) b.boxAt(0.21, 0.004, 0.29, dx + 0.25 + (i % 2) * 0.05, fy + 0.79 + i * 0.004, dz + 0.1 - (i % 3) * 0.04, PAL.paper.clone().multiplyScalar(0.9 + (i % 2) * 0.06), i * 0.2, 0, 0, hf.m);
  b.boxAt(0.42, 0.18, 0.32, dx + 0.35, fy + 0.88, dz - 0.2, C('#3a3020'), 0.2, 0, 0, hf.m); // records box
  b.boxAt(0.44, 0.03, 0.34, dx + 0.35, fy + 0.98, dz - 0.2, C('#4a3e2a'), 0.35, 0, 0.12, hf.m); // lid ajar
  chair(b, hf, dx, fy, dz + 0.65, Math.PI, C('#6a6a62'), C('#3a3a36'));
  // filing cabinets with an open drawer
  for (let i = 0; i < 2; i++) {
    const fx = hw - 0.35, fz = -1.0 + i * 0.55;
    b.boxAt(0.5, 1.32, 0.5, fx, fy + 0.66, fz, C('#6a7468'), 0, 0, 0, hf.m);
    for (let k = 0; k < 4; k++) {
      const open = i === 1 && k === 1 ? 0.35 : 0;
      b.boxAt(0.04, 0.28, 0.46, fx - 0.25 - open, fy + 0.18 + k * 0.32, fz, C('#5e685c'), 0, 0, 0, hf.m);
      b.boxAt(0.02, 0.03, 0.14, fx - 0.28 - open, fy + 0.26 + k * 0.32, fz, PAL.metal, 0, 0, 0, hf.m);
      if (open) for (let p = 0; p < 6; p++) b.boxAt(0.3, 0.22, 0.01, fx - 0.1 - open + 0.0, fy + 0.2 + k * 0.32, fz - 0.15 + p * 0.06, p % 2 ? C('#d8c890') : PAL.paper, 0, 0, 0, hf.m);
    }
  }
  // wall chart, clock, wall phone, rain slicker on a hook, fire extinguisher
  b.boxAt(0.05, 0.78, 1.06, hw - 0.12, fy + 1.75, 1.0, PAL.trim, 0, 0, 0, hf.m);
  texturedPlane(ctx.root, T.waterChart(), hf, hw - 0.152, fy + 1.75, 1.0, -Math.PI / 2, 1.0, 0.72);
  b.cylAt(0.16, 0.16, 0.05, 20, 1.8, fy + 2.45, -hd + 0.14, PAL.white, Math.PI / 2, 0, 0, hf.m);
  b.cylAt(0.17, 0.17, 0.04, 20, 1.8, fy + 2.45, -hd + 0.12, PAL.black, Math.PI / 2, 0, 0, hf.m);
  b.beam(V(1.8, fy + 2.45, -hd + 0.17).applyMatrix4(hf.m), V(1.8, fy + 2.56, -hd + 0.17).applyMatrix4(hf.m), 0.01, PAL.black, null, 3);
  b.beam(V(1.8, fy + 2.45, -hd + 0.17).applyMatrix4(hf.m), V(1.87, fy + 2.41, -hd + 0.17).applyMatrix4(hf.m), 0.01, PAL.black, null, 3);
  b.boxAt(0.2, 0.3, 0.1, hw - 0.17, fy + 1.55, -0.2, C('#2a2a2a'), 0, 0, 0, hf.m); // wall phone
  b.boxAt(0.05, 0.2, 0.06, hw - 0.23, fy + 1.58, -0.12, C('#1a1a1a'), 0, 0, 0, hf.m);
  b.beam(V(hw - 0.24, fy + 1.48, -0.12).applyMatrix4(hf.m), V(hw - 0.2, fy + 1.1, -0.15).applyMatrix4(hf.m), 0.01, PAL.black, null, 3);
  b.boxAt(0.4, 0.95, 0.08, -hw + 0.18, fy + 1.4, -1.5, C('#c8a030'), 0, 0, 0.04, hf.m);
  b.cylAt(0.06, 0.06, 0.36, 12, 2.2, fy + 1.2, hd - 0.18, C('#b02a1c'), 0, 0, 0, hf.m);
  const tex = textTexture([{ t: 'ORRIN DAM', size: 56 }, { t: 'BUREAU OF RECLAMATION · 1958', size: 22 }], { w: 512, h: 200, bg: '#c8c0a8', fg: '#3a3428', grain: false, border: '#3a3428' });
  texturedPlane(ctx.root, tex, hf, -0.8, fy + 2.5, hd + 0.115, 0, 1.4, 0.55);
  ctx.addMesh(b);
  // daylight bounce + a cool fill so the room reads in fog
  const bounce = new THREE.PointLight(0xe8eef0, 0, 7, 1.0);
  bounce.position.copy(hf.toWorld(0, fy + 2.4, 0.3));
  ctx.root.add(bounce);
  ctx.anims.push((dt, g) => { bounce.intensity = 2.4 * g.time.daylight; });

  // colliders
  ctx.box(hf, 0, 0, hw + 0.15, hd + 0.15, 0, -2, fy);
  for (let i = 0; i < 2; i++) ctx.box(hf, 1.2, hd + 0.4 + i * 0.3, 0.7, 0.16, 0, -2, fy - 0.08 - i * 0.14 + 0.07);
  ctx.box(hf, 0, -hd, hw, 0.13, 0, fy, fy + 3.2, { walk: false });
  ctx.box(hf, hw, 0, 0.13, hd, 0, fy, fy + 3.2, { walk: false });
  ctx.box(hf, -hw, 0, 0.13, hd, 0, fy, fy + 3.2, { walk: false });
  ctx.box(hf, (-hw + door.x0) / 2, hd, (door.x0 + hw) / 2, 0.13, 0, fy, fy + 3.2, { walk: false });
  ctx.box(hf, (door.x1 + hw) / 2, hd, (hw - door.x1) / 2, 0.13, 0, fy, fy + 3.2, { walk: false });
  ctx.box(hf, 0, -hd + 0.42, 1.52, 0.32, 0, fy, fy + 1.0, { walk: false });
  ctx.box(hf, dx, dz, 0.72, 0.4, 0, fy, fy + 0.8, { walk: false });
  ctx.box(hf, hw - 0.35, -0.72, 0.27, 0.55, 0, fy, fy + 1.35, { walk: false });

  // interactions
  ctx.interact('records_box', hf.toWorld(dx + 0.35, fy + 0.95, dz - 0.2), { label: 'Search the box', radius: 1.7 });
  ctx.interact('dam_typewriter', hf.toWorld(dx - 0.15, fy + 0.95, dz - 0.1), { label: 'Read the typewriter', radius: 1.6, onUse: (g) => think(g, '"To whom it may concern. I am writing again regarding the Kestrel relays. They should not be shut off. Someone may still be list—" It stops mid-word.') });
  ctx.interact('dam_chart', hf.toWorld(hw - 0.3, fy + 1.75, 1.0), { label: 'Look at the chart', radius: 1.8, onUse: (g) => think(g, 'Pool elevation, 1958 to 1981. The line drops off a cliff after 1976. Nobody has logged a reading since October 1980.') });
  ctx.interact('dam_valve', hf.toWorld(-hw + 0.45, fy + 1.3, 1.2), { label: 'Turn the valve', radius: 1.6, onUse: (g) => { g.audio.play('valve', { gain: 0.5 }); think(g, 'It won\'t budge. Rusted solid.'); } });
  ctx.interact('dam_phone', hf.toWorld(hw - 0.35, fy + 1.55, -0.2), { label: 'Pick up the phone', radius: 1.6, onUse: (g) => { g.audio.play('phone', { gain: 0.5 }); think(g, 'Dead. Not even a dial tone. Just my own breathing in the earpiece.'); } });
  ctx.interact('dam_panel', hf.toWorld(0, fy + 1.1, -hd + 0.6), { label: 'Look at the gauges', radius: 2.0, onUse: (g) => think(g, 'Gate 1, Gate 2, Gate 3. Every needle is parked at zero. One red lamp under HEAD has been painted over by hand.') });
}

// ====================================================================== MINE
function lilyDrawingTexture(variant = 0) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 192;
  const x = c.getContext('2d');
  x.fillStyle = variant === 2 ? '#e8e0f0' : '#efe6d0'; x.fillRect(0, 0, 256, 192);
  x.lineWidth = 4; x.lineCap = 'round';
  if (variant === 1) {
    x.strokeStyle = '#3a6a9a'; x.beginPath(); x.ellipse(128, 120, 90, 40, 0, 0, 6.28); x.stroke();
    x.strokeStyle = '#7a4a2a'; x.beginPath(); x.moveTo(128, 120); x.lineTo(128, 40); x.lineTo(150, 60); x.stroke();
    x.fillStyle = '#5a3a8a'; x.font = '18px "Special Elite", monospace'; x.fillText('DROWNED CASTLE', 40, 30);
  } else if (variant === 2) {
    x.strokeStyle = '#2a2a2a';
    for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(60 + i * 60, 170); x.lineTo(60 + i * 60, 60); x.stroke(); x.beginPath(); x.moveTo(40 + i * 60, 80); x.lineTo(80 + i * 60, 80); x.stroke(); }
    x.fillStyle = '#5a3a8a'; x.font = '18px "Special Elite", monospace'; x.fillText('ALFRED  BETTY  CARL', 20, 30);
  } else {
    x.strokeStyle = '#3a7a3a';
    for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(20 + i * 48, 170); x.lineTo(40 + i * 48, 90); x.lineTo(60 + i * 48, 170); x.stroke(); }
    x.strokeStyle = '#d8a020'; x.beginPath(); x.arc(210, 40, 18, 0, 6.28); x.stroke();
    x.strokeStyle = '#2a2a2a'; x.beginPath(); x.moveTo(100, 170); x.lineTo(100, 120); x.moveTo(100, 130); x.lineTo(85, 150); x.moveTo(100, 130); x.lineTo(115, 150); x.stroke();
    x.beginPath(); x.arc(100, 110, 9, 0, 6.28); x.stroke();
    x.beginPath(); x.moveTo(140, 170); x.lineTo(140, 140); x.stroke(); x.beginPath(); x.arc(140, 133, 6, 0, 6.28); x.stroke();
    x.fillStyle = '#5a3a8a'; x.font = '18px "Special Elite", monospace'; x.fillText('ME + DAD', 60, 30);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const art = ['drawing_tower', 'drawing_castle', 'drawing_cabin'][variant];
  withArt(art, t, (img) => {
    const s = Math.max(256 / img.width, 192 / img.height);
    x.drawImage(img, (img.width - 256 / s) / 2, (img.height - 192 / s) / 2, 256 / s, 192 / s, 0, 0, 256, 192);
    x.fillStyle = '#5a3a8a'; x.font = '16px "Special Elite", monospace';
    x.fillText(['ME + DAD', 'DROWNED CASTLE', 'OUR CABIN'][variant], 14, 24);
  });
  return t;
}

export function buildMine(ctx) {
  const M = MINE.mouth;
  const fy = POI.mine.floor;
  const f = frameAt(M.x, M.z, 0, fy);
  const rng = ctx.rng;
  const b = new GeoBuilder();
  const L = MINE.length, w = MINE.width, h = MINE.height;
  const rock = C('#5a5650'), rock2 = C('#46423e'), rock3 = C('#3a3632'), timber = C('#6a4c34'), timberD = C('#4e3826');
  const rockCol = () => [rock, rock2, rock3][(rng() * 3) | 0];
  // tunnel shell: slabs + lumpy rock facing
  for (let z = 0; z > -L; z -= 1.0) {
    const j = () => (rng() - 0.5) * 0.25;
    b.boxAt(0.6, h + 0.8, 1.05, -w / 2 - 0.3 + j() * 0.3, h / 2, z - 0.5, rockCol(), j() * 0.2, 0, j() * 0.1, f.m);
    b.boxAt(0.6, h + 0.8, 1.05, w / 2 + 0.3 + j() * 0.3, h / 2, z - 0.5, rockCol(), j() * 0.2, 0, j() * 0.1, f.m);
    b.boxAt(w + 1.4, 0.6, 1.05, 0, h + 0.3 + j() * 0.2, z - 0.5, rockCol(), 0, j() * 0.1, j() * 0.1, f.m);
    b.boxAt(w + 0.2, 0.2, 1.05, 0, -0.1, z - 0.5, C('#4a4036'), 0, 0, 0, f.m);
    if (z % 2 === 0) for (const s of [-1, 1]) {
      const g = blobGeometry(0.35 + rng() * 0.25, 1, rng, 0.35, 1.2);
      b.addGeometry(g, mat4(s * (w / 2 - 0.02), 0.4 + rng() * 2.0, z - 0.5 + (rng() - 0.5) * 0.6, rng() * 6, 1, 1, 0.6).premultiply(f.m), rockCol());
      g.dispose();
    }
  }
  // timber sets with lagging boards overhead
  for (let z = -0.4; z > -L; z -= 3) {
    for (const s of [-1, 1]) {
      b.boxAt(0.22, h, 0.22, s * (w / 2 - 0.2), h / 2, z, timber, 0, 0, s * 0.03, f.m);
      b.boxAt(0.12, 0.12, 0.28, s * (w / 2 - 0.36), h - 0.35, z, timberD, 0, 0, s * 0.8, f.m);
    }
    b.boxAt(w, 0.25, 0.26, 0, h - 0.12, z, timber, 0, 0, 0, f.m);
    for (let k = 0; k < 6; k++) b.boxAt(0.18, 0.04, 3.0, -w / 2 + 0.3 + k * ((w - 0.6) / 5), h + 0.02, z - 1.5, timberD.clone().multiplyScalar(0.85 + (k % 2) * 0.15), 0, 0, 0, f.m);
  }
  // rails & ties
  for (const s of [-0.45, 0.45]) b.boxAt(0.06, 0.08, L + 6, s, 0.04, -L / 2 + 3, PAL.rust, 0, 0, 0, f.m);
  for (let z = 5; z > -L; z -= 0.7) b.boxAt(1.3, 0.06, 0.18, 0, 0.0, z, timber.clone().multiplyScalar(0.7), 0, (rng() - 0.5) * 0.08, 0, f.m);
  // portal
  for (const s of [-1, 1]) b.boxAt(0.4, h + 0.6, 0.4, s * (w / 2 + 0.1), (h + 0.6) / 2, 0.2, timber, 0, 0, s * 0.02, f.m);
  b.boxAt(w + 1.6, 0.45, 0.45, 0, h + 0.6, 0.2, timber, 0, 0, 0.03, f.m);
  for (let i = 0; i < 26; i++) {
    const a = (i / 25) * Math.PI;
    const r = 3.2 + rng() * 1.6;
    const g = blobGeometry(1.3 + rng() * 0.9, 1, rng, 0.3, 0.8);
    b.addGeometry(g, mat4(Math.cos(a) * r, Math.sin(a) * r * 1.1 + 0.4, -0.4 - rng() * 0.8, rng() * 6).premultiply(f.m), (x, y) => (y > 0.4 ? rock : rock2));
    g.dispose();
  }
  b.boxAt(w + 0.6, 0.22, 0.05, 0, 2.2, 0.45, PAL.plank, 0, 0, 0.12, f.m);
  b.boxAt(1.4, 0.22, 0.05, -0.9, 0.9, 0.45, PAL.plank, 0, 0, -0.25, f.m);
  b.boxAt(0.8, 0.22, 0.05, 1.3, 1.6, 0.48, PAL.plank, 0, 0, 0.4, f.m);
  // ore cart
  b.boxAt(1.0, 0.6, 1.4, 0, 0.6, 3.0, PAL.rust, 0, 0, 0, f.m);
  b.boxAt(0.9, 0.04, 1.3, 0, 0.88, 3.0, C('#2a2420'), 0, 0, 0, f.m);
  for (const [x, z] of [[-0.45, 2.6], [0.45, 2.6], [-0.45, 3.4], [0.45, 3.4]]) b.cylAt(0.15, 0.15, 0.08, 8, x, 0.15, z, PAL.black, 0, 0, Math.PI / 2, f.m);

  // ---- chamber (Daniel's den)
  const CL = MINE.chamber.len, CW = MINE.chamber.w, CH = MINE.chamber.h;
  const z0 = -L, z1 = -L - CL;
  for (let z = z0; z > z1; z -= 1.2) for (const s of [-1, 1]) b.boxAt(0.8, CH + 1, 1.25, s * (CW / 2 + 0.4), CH / 2, z - 0.6, rockCol(), (rng() - 0.5) * 0.1, 0, 0, f.m);
  for (let x = -CW / 2; x < CW / 2; x += 1.2) {
    b.boxAt(1.25, 0.8, CL + 0.5, x + 0.6, CH + 0.4 + (rng() - 0.5) * 0.3, (z0 + z1) / 2, rockCol(), 0, 0, (rng() - 0.5) * 0.08, f.m);
    b.boxAt(1.25, CH + 1, 0.8, x + 0.6, CH / 2, z1 - 0.4, rockCol(), 0, 0, 0, f.m);
    if (Math.abs(x + 0.6) > w / 2 + 0.3) b.boxAt(1.25, CH + 1, 0.8, x + 0.6, CH / 2, z0 + 0.4, rock2, 0, 0, 0, f.m);
  }
  b.boxAt(w + 0.4, CH - h + 0.6, 0.8, 0, h + (CH - h) / 2 + 0.3, z0 + 0.4, rock, 0, 0, 0, f.m);
  // lumpy rock lining so the den reads as a cave, not a box
  for (let i = 0; i < 46; i++) {
    const side = i % 3;
    let x, z, y = rng() * CH;
    if (side === 0) { x = -CW / 2 + 0.05; z = z0 - rng() * CL; } else if (side === 1) { x = CW / 2 - 0.05; z = z0 - rng() * CL; } else { x = (rng() - 0.5) * CW; z = z1 + 0.05; }
    const g = blobGeometry(0.4 + rng() * 0.5, 1, rng, 0.35, 1.0);
    b.addGeometry(g, mat4(x, y, z, rng() * 6, side === 2 ? 1 : 0.55, 1, side === 2 ? 0.55 : 1).premultiply(f.m), rockCol());
    g.dispose();
  }
  for (let i = 0; i < 18; i++) {
    const g = blobGeometry(0.5 + rng() * 0.4, 1, rng, 0.3, 0.5);
    b.addGeometry(g, mat4((rng() - 0.5) * CW, CH - 0.05, z0 - rng() * CL, rng() * 6).premultiply(f.m), rockCol());
    g.dispose();
  }
  // chamber cribbing: posts and caps
  for (const zz of [z0 - 5, z0 - 11]) {
    for (const s of [-1, 1]) b.boxAt(0.26, CH, 0.26, s * (CW / 2 - 0.6), CH / 2, zz, timber, 0, 0, 0, f.m);
    b.boxAt(CW - 0.8, 0.3, 0.3, 0, CH - 0.15, zz, timber, 0, 0, 0, f.m);
  }
  // floor with shaft hole
  const shaft = { x: 3.2, z: z1 + 3.2, s: 1.6 };
  for (let x = -CW / 2; x < CW / 2; x += 1) for (let z = z0; z > z1; z -= 1) {
    const cx = x + 0.5, cz = z - 0.5;
    if (Math.abs(cx - shaft.x) < shaft.s && Math.abs(cz - shaft.z) < shaft.s) continue;
    b.boxAt(1.02, 0.2, 1.02, cx, -0.1 + (rng() - 0.5) * 0.02, cz, C('#4a4036').multiplyScalar(0.9 + rng() * 0.15), 0, 0, 0, f.m);
  }
  for (const [dx, dz, ww, dd] of [[-shaft.s, 0, 0.3, shaft.s * 2], [shaft.s, 0, 0.3, shaft.s * 2], [0, -shaft.s, shaft.s * 2, 0.3], [0, shaft.s, shaft.s * 2, 0.3]]) b.boxAt(ww, 30, dd, shaft.x + dx, -15, shaft.z + dz, rock2, 0, 0, 0, f.m);
  b.boxAt(shaft.s * 2, 0.2, shaft.s * 2, shaft.x, -30, shaft.z, PAL.black, 0, 0, 0, f.m);
  // headframe + windlass + rope + railing
  for (const [dx, dz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) b.boxAt(0.2, 2.8, 0.2, shaft.x + dx, 1.4, shaft.z + dz, timber, 0, 0, 0, f.m);
  b.boxAt(3.2, 0.22, 0.22, shaft.x, 2.8, shaft.z, timber, 0, 0, 0, f.m);
  b.cylAt(0.2, 0.2, 0.9, 10, shaft.x, 2.55, shaft.z, timberD, 0, 0, Math.PI / 2, f.m);
  b.beam(f.toWorld(shaft.x + 0.45, 2.55, shaft.z), f.toWorld(shaft.x + 0.7, 2.25, shaft.z), 0.04, PAL.iron);
  b.beam(f.toWorld(shaft.x + 0.1, 2.5, shaft.z), f.toWorld(shaft.x + 0.1, -18, shaft.z), 0.035, PAL.rope);
  for (const s of [-1, 1]) {
    b.boxAt(3.2, 0.08, 0.08, shaft.x, 1.0, shaft.z + s * 1.5, timber, 0, 0, 0, f.m);
    b.boxAt(0.08, 0.08, 3.2, shaft.x + s * 1.5, 1.0, shaft.z, timber, 0, 0, 0, f.m);
  }
  // cot with army blanket and pillow
  const cx0 = -CW / 2 + 1.2, cz0 = z0 - 4;
  for (const [ox, oz] of [[-0.4, -0.95], [0.4, -0.95], [-0.4, 0.95], [0.4, 0.95]]) b.boxAt(0.05, 0.4, 0.05, cx0 + ox, 0.2, cz0 + oz, timberD, 0, 0, 0, f.m);
  for (const s of [-1, 1]) b.boxAt(0.05, 0.05, 2.0, cx0 + s * 0.42, 0.38, cz0, timber, 0, 0, 0, f.m);
  b.boxAt(0.82, 0.08, 1.95, cx0, 0.44, cz0, C('#6a6a4e'), 0, 0, 0, f.m);
  b.boxAt(0.86, 0.06, 1.2, cx0, 0.5, cz0 + 0.3, C('#4a5038'), 0.03, 0, 0, f.m);
  b.boxAt(0.04, 0.3, 1.2, cx0 + 0.43, 0.36, cz0 + 0.3, C('#4a5038'), 0, 0, 0, f.m);
  b.addGeometry(blobGeometry(0.25, 1, rng, 0.06, 0.35), mat4(cx0, 0.55, cz0 - 0.75, 0, 1.1, 1, 0.7).premultiply(f.m), C('#bab0a0'));
  // coat on a nail
  b.beam(f.toWorld(-CW / 2 + 0.25, 1.8, z0 - 6.3), f.toWorld(-CW / 2 + 0.45, 1.8, z0 - 6.3), 0.02, PAL.iron);
  b.addGeometry(blobGeometry(0.28, 1, rng, 0.12, 2.2), mat4(-CW / 2 + 0.42, 1.25, z0 - 6.3, 0, 0.7, 1, 1).premultiply(f.m), C('#3a3830'));
  // empty bottles by the cot
  for (let i = 0; i < 9; i++) {
    const bx = cx0 + 0.6 + (i % 3) * 0.12 + rng() * 0.05, bz = cz0 + 0.7 + Math.floor(i / 3) * 0.12;
    const lying = i % 4 === 3;
    b.cylAt(0.035, 0.035, 0.22, 8, bx, lying ? 0.04 : 0.11, bz, C(i % 2 ? '#2a4a2a' : '#4a3a1e'), lying ? Math.PI / 2 : 0, rng() * 3, 0, f.m);
    if (!lying) b.cylAt(0.014, 0.02, 0.06, 6, bx, 0.25, bz, C(i % 2 ? '#2a4a2a' : '#4a3a1e'), 0, 0, 0, f.m);
  }
  // table, chair with the figure, tape rig, batteries, child's flashlight
  const tz = z0 - 9;
  b.boxAt(1.6, 0.06, 0.8, -1.0, 0.8, tz, PAL.plank, 0, 0, 0, f.m);
  for (const [x, z] of [[-1.7, -0.3], [-0.3, -0.3], [-1.7, 0.3], [-0.3, 0.3]]) b.boxAt(0.06, 0.8, 0.06, x, 0.4, tz + z, timber, 0, 0, 0, f.m);
  b.boxAt(0.5, 0.15, 0.3, -1.2, 0.9, tz - 0.05, C('#3a3a3a'), 0, 0, 0, f.m);
  b.boxAt(0.18, 0.02, 0.1, -1.25, 0.98, tz - 0.05, C('#888'), 0, 0, 0, f.m);
  for (const s of [-1, 1]) b.cylAt(0.035, 0.035, 0.01, 10, -1.25 + s * 0.06, 0.985, tz - 0.05, C('#d8d0b8'), 0, 0, 0, f.m);
  b.boxAt(0.4, 0.25, 0.3, -0.5, 0.95, tz - 0.1, PAL.metal, 0, 0, 0, f.m);
  b.cylAt(0.02, 0.02, 0.02, 8, -0.4, 0.95, tz + 0.06, C('#b02a1c'), Math.PI / 2, 0, 0, f.m);
  b.boxAt(0.12, 0.08, 0.1, -0.85, 0.87, tz + 0.2, C('#d8d0b8'), 0.4, 0, 0, f.m); // kitchen timer
  for (let i = 0; i < 3; i++) b.boxAt(0.3, 0.25, 0.2, -1.6 + i * 0.35, 0.12, tz - 0.5, C('#2a2a2a'), 0, 0, 0, f.m);
  for (let i = 0; i < 3; i++) b.beam(f.toWorld(-1.6 + i * 0.35, 0.26, tz - 0.5), f.toWorld(-0.6, 0.86, tz - 0.2), 0.012, i % 2 ? PAL.red : PAL.black, null, 3);
  b.beam(f.toWorld(-0.5, 1.05, tz - 0.1), f.toWorld(-0.3, CH + 0.2, tz - 0.6), 0.03, PAL.black);
  b.cylAt(0.025, 0.025, 0.16, 10, -0.75, 0.86, tz + 0.25, PAL.yellow, 0, 0.6, Math.PI / 2, f.m); // child's flashlight
  b.cylAt(0.034, 0.028, 0.04, 10, -0.68, 0.86, tz + 0.3, PAL.yellow, 0, 0.6, Math.PI / 2, f.m);
  // candles on the table (glow added below)
  const candles = [[-1.55, tz + 0.25], [-1.45, tz + 0.3], [-0.2, tz + 0.28]];
  for (const [x, z] of candles) b.cylAt(0.022, 0.025, 0.12, 8, x, 0.89, z, C('#e8e0c8'), 0, 0, 0, f.m);
  // crates
  for (const [x, z, r] of [[CW / 2 - 0.9, z0 - 2.2, 0.1], [CW / 2 - 0.9, z0 - 2.9, -0.15], [CW / 2 - 0.95, z0 - 2.55, 0.05]]) {
    const y = z === z0 - 2.55 ? 0.75 : 0.25;
    b.boxAt(0.6, 0.5, 0.6, x, y, z, timberD, r, 0, 0, f.m);
    b.boxAt(0.62, 0.06, 0.62, x, y + 0.15, z, timber, r, 0, 0, f.m);
  }
  // shelves of tapes
  for (let s = 0; s < 4; s++) {
    b.boxAt(2.0, 0.04, 0.35, -CW / 2 + 1.3, 0.5 + s * 0.45, z0 - 12, PAL.plank, 0, 0, 0, f.m);
    for (let k = 0; k < 14; k++) b.boxAt(0.1, 0.07, 0.07, -CW / 2 + 0.45 + k * 0.13, 0.56 + s * 0.45, z0 - 12, k % 4 ? C('#2a2a2a') : C('#c8c0a8'), 0, 0, 0, f.m);
  }
  for (const x of [-CW / 2 + 0.32, -CW / 2 + 2.28]) b.boxAt(0.05, 1.9, 0.35, x, 0.95, z0 - 12, timber, 0, 0, 0, f.m);
  // the chair and the figure in the wool coat
  const chM = new THREE.Matrix4().compose(V(0.2, 0, tz), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), 0.4), V(1, 1, 1)).premultiply(f.m);
  b.boxAt(0.5, 0.05, 0.5, 0, 0.45, 0, timber, 0, 0, 0, chM);
  for (const [a, c] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]) b.boxAt(0.04, 0.45, 0.04, a, 0.22, c, timber, 0, 0, 0, chM);
  b.boxAt(0.5, 0.6, 0.04, 0, 0.75, 0.23, timber, 0, 0, 0, chM);
  b.addGeometry(blobGeometry(0.32, 1, rng, 0.15, 1.4), mat4(0, 0.85, 0.05).premultiply(chM), C('#3e3a30'));
  b.addGeometry(blobGeometry(0.16, 1, rng, 0.1, 1.1), mat4(0.05, 1.25, -0.08, 0, 1, 1, 1, 0.5, 0.2).premultiply(chM), C('#2a2620'));
  b.boxAt(0.36, 0.04, 0.36, 0.05, 1.37, -0.1, C('#3a3226'), 0, 0.5, 0.2, chM);
  for (const s of [-1, 1]) b.addGeometry(blobGeometry(0.07, 1, rng, 0.1, 0.6), mat4(s * 0.1, 0.62, -0.18).premultiply(chM), C('#3e3a30'));
  ctx.addMesh(b, { cast: true });

  // drawings on the wall (three different pictures)
  const draws = [lilyDrawingTexture(0), lilyDrawingTexture(1), lilyDrawingTexture(2)];
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.32), new THREE.MeshLambertMaterial({ map: draws[(i + Math.floor(i / 3)) % 3], side: THREE.DoubleSide }));
    m.position.copy(f.toWorld(CW / 2 - 0.3, 1.0 + (i % 3) * 0.42, z0 - 2.5 - Math.floor(i / 3) * 0.75 - (i % 2) * 0.1));
    m.rotation.set(0, -Math.PI / 2, (rng() - 0.5) * 0.25);
    ctx.root.add(m);
  }
  const sign = textTexture([{ t: 'KESTREL MINE', size: 50 }, { t: 'DANGER · KEEP OUT', size: 34 }], { w: 512, h: 200, bg: '#d8c8a0', fg: '#8a1a14', border: '#8a1a14' });
  texturedPlane(ctx.root, sign, f, 0, h + 1.1, 0.46, 0, 1.4, 0.55, { rz: -0.05 });

  // lanterns + candles (lit on day 5)
  const lanternMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 0, 0) });
  const lantern = (id, x, y, z) => {
    const g = new GeoBuilder();
    g.cylAt(0.09, 0.11, 0.05, 8, 0, 0, 0, PAL.black);
    g.cylAt(0.05, 0.05, 0.05, 8, 0, 0.3, 0, PAL.black);
    g.beam(V(0, 0.32, 0), V(0, 0.42, 0), 0.01, PAL.black);
    const m = new THREE.Mesh(g.build(), ctx.mat);
    m.position.copy(f.toWorld(x, y, z));
    ctx.root.add(m);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.24, 8), lanternMat.clone());
    glass.position.copy(m.position).add(V(0, 0.15, 0));
    ctx.root.add(glass);
    const pl = new THREE.PointLight(0xffa04a, 0, 9, 1.7);
    pl.position.copy(glass.position).add(V(0, 0.2, 0));
    ctx.root.add(pl);
    ctx.lights.push({ light: pl, kind: id, base: 4, glass });
    ctx.dynamic[id] = m;
  };
  lantern('lantern_june', 0.9, 0.05, 1.6);
  lantern('lantern_den', -0.7, 0.84, tz + 0.2);
  const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 0, 0) });
  const flames = candles.map(([x, z]) => {
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 4), flameMat);
    fl.scale.set(1, 2.2, 1);
    fl.position.copy(f.toWorld(x, 0.98, z));
    ctx.root.add(fl);
    return fl;
  });
  let ct = 0;
  ctx.anims.push((dt, g) => {
    ct += dt;
    const on = g.world.lanternsOn;
    const k = 0.85 + Math.sin(ct * 19) * 0.1 + Math.sin(ct * 7.3) * 0.05;
    flameMat.color.setRGB(on ? 6 * k : 0, on ? 3.2 * k : 0, on ? 0.8 : 0);
    for (const fl of flames) fl.scale.y = 2.2 * (0.9 + Math.sin(ct * 23 + fl.position.x * 10) * 0.12);
  });

  // June's radio at the shaft edge
  const jr = new GeoBuilder();
  jr.boxAt(0.08, 0.2, 0.05, 0, 0.1, 0, PAL.black, 0, 0, 1.4);
  const jrm = new THREE.Mesh(jr.build(), ctx.mat);
  jrm.position.copy(f.toWorld(shaft.x - 1.9, 0.05, shaft.z + 1.2));
  ctx.root.add(jrm);
  ctx.dynamic.june_radio = jrm;

  // colliders
  ctx.box(f, shaft.x, shaft.z, 1.6, 1.6, 0, -40, 1.1, { walk: false, id: 'shaft' });
  ctx.box(f, cx0, cz0, 0.5, 1.0, 0, -1, 0.7, { walk: false });
  ctx.box(f, -1.0, tz, 0.85, 0.45, 0, -1, 1.0, { walk: false });
  ctx.box(f, 0.2, tz, 0.32, 0.32, 0, -1, 1.4, { walk: false });
  ctx.box(f, -CW / 2 + 1.3, z0 - 12, 1.0, 0.2, 0, -1, 2.3, { walk: false });
  ctx.box(f, CW / 2 - 0.9, z0 - 2.55, 0.4, 0.75, 0, -1, 1.1, { walk: false });
  ctx.box(f, 0, 3.0, 0.55, 0.75, 0, -1, 1.0, { walk: false });
  ctx.box(f, -w / 2 - 0.4, 0.3, 0.3, 0.3, 0, -1, 4, { walk: false });
  ctx.box(f, w / 2 + 0.4, 0.3, 0.3, 0.3, 0, -1, 4, { walk: false });
  for (const zz of [z0 - 5, z0 - 11]) for (const s of [-1, 1]) ctx.box(f, s * (CW / 2 - 0.6), zz, 0.15, 0.15, 0, -1, CH, { walk: false });

  ctx.interact('mine_entrance', f.toWorld(0, 1.2, 1.5), { label: 'Examine', radius: 2.5, report: true });
  ctx.interact('final_tape', f.toWorld(-1.2, 1.0, tz - 0.05), { label: 'Play the tape', radius: 1.7 });
  ctx.interact('daniel', f.toWorld(0.2, 1.1, tz), { label: 'Look closer', radius: 1.6 });
  ctx.interact('drawings', f.toWorld(CW / 2 - 0.5, 1.4, z0 - 3.3), { label: 'Look at the drawings', radius: 2.0 });
  ctx.interact('shaft', f.toWorld(shaft.x - 1.7, 1.0, shaft.z + 1.0), { label: 'Look down the shaft', radius: 2.2 });
  ctx.interact('tape_shelf', f.toWorld(-CW / 2 + 1.3, 1.2, z0 - 11.7), { label: 'Look at the tapes', radius: 1.8 });
  ctx.interact('lily_flashlight', f.toWorld(-0.72, 0.9, tz + 0.27), { label: 'Pick up the little flashlight', radius: 1.5, onUse: (g) => think(g, 'Yellow plastic, a cartoon sticker half peeled off. The batteries have rusted into the casing. He kept it on the table, next to the tape deck.') });
  ctx.interact('bottles', f.toWorld(cx0 + 0.7, 0.3, cz0 + 0.8), { label: 'Look at the bottles', radius: 1.5, onUse: (g) => think(g, 'Empty bottles. Dozens of them, lined up neatly by the cot, like he was counting something.') });
  POI.mine.inside = f.toWorld(0, 0, -4);
  POI.mine.den = f.toWorld(0, 0, z0 - 6);
  POI.mine.shaftPos = f.toWorld(shaft.x, 0, shaft.z);

  // Daniel's antenna on the cliff above
  const ax = M.x + 4, az = M.z - 22;
  const ay = heightAt(ax, az);
  const a = new GeoBuilder();
  a.cylAt(0.06, 0.1, 9, 5, ax, ay + 4.5, az, PAL.metal);
  a.beam(V(ax, ay + 8.5, az), V(ax + 1.2, ay + 8.5, az), 0.03, PAL.metal);
  a.beam(V(ax, ay + 7.5, az), V(ax - 1.0, ay + 7.5, az + 0.5), 0.03, PAL.metal);
  for (const [dx, dz] of [[3, 2], [-3, 1], [0, -3]]) a.beam(V(ax, ay + 8, az), V(ax + dx, ay, az + dz), 0.01, PAL.black);
  ctx.addMesh(a);
}
