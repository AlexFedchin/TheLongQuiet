// Interiors: the Orrin Dam control house. (The Kestrel Mine lives in mine.js.)
import * as THREE from 'three';
import { GeoBuilder, textTexture } from '../engine/geo.js';
import { POI, heightAt } from './layout.js';
import { PAL, C, V, frameAt, subFrame, chair, texturedPlane } from './propkit.js';
import * as T from './textures.js';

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
  // five round gauges on the console's front: steel bezel, enamel dial, black needle parked at zero, a glass, and under
  // each a pilot lamp and an engraved label plate (the lamp under HEAD painted over by hand)
  const face = -hd + 0.72;
  for (let i = 0; i < 5; i++) {
    const gx = -1.12 + i * 0.56, gy = fy + 0.72, gf = subFrame(hf, gx, gy, face, 0);
    b.cylAt(0.142, 0.142, 0.05, 28, gx, gy, face + 0.025, C('#2c302e'), Math.PI / 2, 0, 0, hf.m); // case
    b.addGeometry(new THREE.TorusGeometry(0.128, 0.014, 8, 32), new THREE.Matrix4().makeTranslation(0, 0, 0.052).premultiply(gf.m), C('#9a9a92')); // chrome bezel ring
    for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + (k * Math.PI) / 2; b.cylAt(0.008, 0.008, 0.01, 6, gx + Math.cos(a) * 0.155, gy + Math.sin(a) * 0.155, face + 0.004, C('#7a7a72'), Math.PI / 2, 0, 0, hf.m); } // mounting screws
    const dial = new THREE.Mesh(new THREE.CircleGeometry(0.122, 40), new THREE.MeshLambertMaterial({ map: T.gaugeFace(i), transparent: true }));
    dial.position.copy(gf.toWorld(0, 0, 0.051)); dial.rotation.set(0, hf.rot, 0, 'YXZ'); dial.receiveShadow = true; ctx.root.add(dial);
    // needle at the bottom of its scale (zero sits at 135 deg, lower left), a counterweight tail and a brass hub
    const na = Math.PI * 0.75 + (i === 4 ? 0.04 : 0), tip = gf.toWorld(Math.cos(-na) * 0.1, Math.sin(-na) * 0.1, 0.057), tail = gf.toWorld(-Math.cos(-na) * 0.025, -Math.sin(-na) * 0.025, 0.057);
    b.beam(tail, tip, 0.0045, C('#141414'), null, 4);
    b.cylAt(0.011, 0.011, 0.008, 10, gx, gy, face + 0.06, C('#a8884a'), Math.PI / 2, 0, 0, hf.m);
    // pilot lamp: a jewel in a knurled ring
    const ly = fy + 0.46;
    b.cylAt(0.032, 0.032, 0.02, 14, gx, ly, face + 0.01, C('#3a3e3c'), Math.PI / 2, 0, 0, hf.m);
    const jewel = i === 3 ? C('#4a2418') : i === 4 ? C('#7a5a1e') : C('#2e4a2a');
    b.addGeometry(new THREE.SphereGeometry(0.022, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, ly - gy, 0.02).premultiply(gf.m), jewel);
    if (i === 3) b.boxAt(0.07, 0.012, 0.004, gx + 0.005, ly + 0.004, face + 0.042, C('#5a2c1c'), 0, 0, 0.5, hf.m); // the brush stroke over it
    texturedPlane(ctx.root, T.gaugePlate(i), hf, gx, fy + 0.53, face + 0.004, 0, 0.2, 0.05);
  }
  // the glass over the dials (one pane each, faintly reflective)
  const glass = new THREE.MeshPhongMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, shininess: 90, specular: 0x666666, depthWrite: false });
  for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.CircleGeometry(0.124, 32), glass); m.position.copy(hf.toWorld(-1.12 + i * 0.56, fy + 0.72, face + 0.064)); m.rotation.set(0, hf.rot, 0, 'YXZ'); ctx.root.add(m); }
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
