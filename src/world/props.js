// Hand-built structures and set dressing for the Kestrel Basin.
import * as THREE from 'three';
import { GeoBuilder, mat4, textTexture, blobGeometry } from '../engine/geo.js';
import { makeRng } from './noise.js';
import { POI, MINE, TOWER_FAR, RESERVOIR, heightAt, farHeight, buildWorld, PATHS, catmull } from './layout.js';
import { rockGeometry } from './vegetation.js';

const C = (h) => new THREE.Color(h);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const PAL = {
  log: C('#7a5236'), log2: C('#6a4630'), logEnd: C('#b08860'), plank: C('#8a6a48'), plankDark: C('#5e4632'),
  roof: C('#6e3328'), roofDark: C('#4a2620'), stone: C('#8a857c'), stoneDark: C('#5e5a54'), metal: C('#5a6060'),
  rust: C('#7a4a30'), green: C('#5e6e58'), concrete: C('#a8a49a'), concreteDark: C('#7c7870'), white: C('#e8e2d4'),
  black: C('#1c1a18'), red: C('#8a2a22'), cloth: C('#8a3a2a'), plaid: C('#a83a2a'), blue: C('#2c3a5a'), yellow: C('#d8a830'),
  paper: C('#e8dcc0'), rope: C('#a89068'), canvas: C('#a8643a'), teal: C('#4a7470'), glassDark: C('#1a2228'),
};

export function createProps(colliders, quality) {
  buildWorld();
  const rng = makeRng(99);
  const root = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const interactables = [];
  const dynamic = {};
  const lights = [];
  const anims = [];

  const ctx = {
    rng, root, mat, colliders, interactables, dynamic, lights, anims,
    addMesh(b, opts = {}) {
      const m = new THREE.Mesh(b.build(), opts.mat || mat);
      m.castShadow = opts.cast !== false;
      m.receiveShadow = true;
      (opts.parent || root).add(m);
      return m;
    },
    // collider from a local frame
    box(frame, lx, lz, hw, hd, lry, y0, y1, opts) {
      const p = V(lx, 0, lz).applyMatrix4(frame.m);
      return colliders.addBox(p.x, p.z, hw, hd, frame.rot + lry, frame.y + y0, frame.y + y1, opts);
    },
    interact(id, pos, opts = {}) {
      const it = { id, pos: pos.clone(), radius: opts.radius || 2.2, label: opts.label || 'Examine', enabled: true, ...opts };
      interactables.push(it);
      return it;
    },
  };

  buildCabin(ctx);
  buildTruckAndYard(ctx);
  ['A', 'B', 'C', 'D'].forEach((k) => buildRepeater(ctx, k));
  buildStation(ctx);
  buildCampsite(ctx);
  buildBridge(ctx);
  buildDam(ctx);
  buildTown(ctx);
  buildMine(ctx);
  buildSigns(ctx);
  buildPoles(ctx);
  buildRoadGate(ctx);
  buildOverlook(ctx);
  buildFarTower(ctx);
  buildCarvedTree(ctx);
  return { group: root, interactables, dynamic, lights, anims };
}

function frameAt(x, z, rot, y) {
  const yy = y ?? heightAt(x, z);
  const m = new THREE.Matrix4().compose(V(x, yy, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), rot), V(1, 1, 1));
  return { m, rot, x, z, y: yy, toWorld: (lx, ly, lz) => V(lx, ly, lz).applyMatrix4(m) };
}

// log wall with openings (u along wall, y up). Openings: [{u0,u1,y0,y1}]
function logWall(b, f, a, c, height, openings, logR = 0.14, ext = 0.28) {
  const dir = V(c.x - a.x, 0, c.z - a.z);
  const L = dir.length();
  dir.normalize();
  const rows = Math.floor(height / (logR * 1.85));
  for (let k = 0; k < rows; k++) {
    const y = a.y + logR + k * logR * 1.85;
    const cuts = openings.filter((o) => y + logR * 0.5 > o.y0 && y - logR * 0.5 < o.y1).sort((p, q) => p.u0 - q.u0);
    let u = -ext;
    const segs = [];
    for (const o of cuts) { if (o.u0 > u) segs.push([u, o.u0]); u = Math.max(u, o.u1); }
    if (u < L + ext) segs.push([u, L + ext]);
    const col = (k % 2 ? PAL.log : PAL.log2).clone().multiplyScalar(0.9 + ((k * 7) % 5) * 0.04);
    for (const [u0, u1] of segs) {
      const p0 = V(a.x + dir.x * u0, y, a.z + dir.z * u0), p1 = V(a.x + dir.x * u1, y, a.z + dir.z * u1);
      b.beam(p0, p1, logR * 2, col, f.m, 7);
    }
  }
}

function plankBox(b, f, w, h, d, x, y, z, color, ry = 0) {
  b.boxAt(w, h, d, x, y, z, color, ry, 0, 0, f.m);
}

// ------------------------------------------------------------------ CABIN
function buildCabin(ctx) {
  const P = POI.cabin;
  const f = frameAt(P.x, P.z, P.rot, P.y);
  const b = new GeoBuilder();
  const W = 7, D = 9, FH = 0.6, WH = 2.9;
  const hw = W / 2, hd = D / 2;
  // stone piers + floor
  for (const [x, z] of [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd], [0, -hd], [0, hd], [-hw, 0], [hw, 0]]) b.boxAt(0.6, FH + 0.6, 0.6, x, (FH - 0.6) / 2, z, PAL.stoneDark, 0, 0, 0, f.m);
  b.boxAt(W + 0.2, 0.2, D + 0.2, 0, FH - 0.1, 0, PAL.plankDark, 0, 0, 0, f.m);
  for (let i = 0; i < 16; i++) b.boxAt(W - 0.1, 0.03, D / 16 - 0.02, 0, FH + 0.01, -hd + (i + 0.5) * (D / 16), PAL.plank.clone().multiplyScalar(0.85 + (i % 3) * 0.08), 0, 0, 0, f.m);
  const fy = FH;
  // walls (front = +z)
  const door = { u0: hw - 0.55, u1: hw + 0.55, y0: fy - 1, y1: fy + 2.1 };
  logWall(b, f, V(-hw, fy, hd), V(hw, fy, hd), WH, [door, { u0: 0.7, u1: 2.0, y0: fy + 0.9, y1: fy + 1.9 }, { u0: 5.0, u1: 6.3, y0: fy + 0.9, y1: fy + 1.9 }]);
  logWall(b, f, V(hw, fy, -hd), V(-hw, fy, -hd), WH, [{ u0: 2.6, u1: 4.4, y0: fy + 0.9, y1: fy + 1.9 }]);
  logWall(b, f, V(hw, fy, hd), V(hw, fy, -hd), WH, [{ u0: 3.0, u1: 4.4, y0: fy + 0.9, y1: fy + 1.9 }]);
  logWall(b, f, V(-hw, fy, -hd), V(-hw, fy, hd), WH, [{ u0: 5.4, u1: 6.8, y0: fy + 0.9, y1: fy + 1.9 }]);
  // window frames
  const frame = (x, z, ry) => {
    b.boxAt(1.4, 0.1, 0.34, x, fy + 0.88, z, PAL.plankDark, ry, 0, 0, f.m);
    b.boxAt(1.4, 0.1, 0.34, x, fy + 1.92, z, PAL.plankDark, ry, 0, 0, f.m);
    b.boxAt(0.06, 1.0, 0.06, x, fy + 1.4, z, PAL.plankDark, ry, 0, 0, f.m);
  };
  frame(-hw + 1.35, hd, 0); frame(-hw + 5.65, hd, 0); frame(0, -hd, 0); frame(hw, 0.8, Math.PI / 2); frame(-hw, 1.6, Math.PI / 2);
  // gable roof (ridge along z)
  const rh = 2.0, ov = 0.6;
  const top = fy + WH;
  const slopeL = Math.hypot(hw + ov, rh + 0.3);
  const ang = Math.atan2(rh + 0.3, hw + ov);
  for (const s of [-1, 1]) {
    const cx = s * (hw + ov) / 2, cy = top + rh / 2 - 0.05;
    b.boxAt(slopeL + 0.1, 0.16, D + 1.6 + 2.6, cx, cy, 1.3, PAL.roof, 0, 0, -s * ang, f.m);
    // tin ribs
    for (let i = 0; i < 18; i++) b.boxAt(slopeL + 0.1, 0.05, 0.05, cx, cy + 0.1, -hd - 0.8 + i * 0.75, PAL.roofDark, 0, 0, -s * ang, f.m);
  }
  b.boxAt(0.25, 0.25, D + 4.2, 0, top + rh + 0.2, 1.3, PAL.roofDark, 0, 0, 0, f.m);
  // gables
  for (const z of [hd + 0.02, -hd - 0.02]) {
    const g1 = V(-hw, top, z).applyMatrix4(f.m), g2 = V(hw, top, z).applyMatrix4(f.m), g3 = V(0, top + rh + 0.2, z).applyMatrix4(f.m);
    b.tri(g1, z > 0 ? g2 : g3, z > 0 ? g3 : g2, PAL.plank);
    b.tri(g1, z > 0 ? g3 : g2, z > 0 ? g2 : g3, PAL.plankDark);
  }
  // chimney (stone) on -x wall
  for (let i = 0; i < 14; i++) b.boxAt(1.1 - (i > 9 ? 0.3 : 0), 0.45, 1.0 - (i > 9 ? 0.3 : 0), -hw - 0.45, i * 0.45 + 0.2, -1.6, (i % 2 ? PAL.stone : PAL.stoneDark), (i % 3) * 0.04, 0, 0, f.m);
  // porch
  const pz0 = hd, pz1 = hd + 2.6;
  b.boxAt(W + 1.4, 0.16, pz1 - pz0, 0, fy - 0.08, (pz0 + pz1) / 2, PAL.plankDark, 0, 0, 0, f.m);
  for (let i = 0; i < 12; i++) b.boxAt(W + 1.4, 0.03, 0.2, 0, fy + 0.01, pz0 + 0.12 + i * 0.21, PAL.plank.clone().multiplyScalar(0.85 + (i % 2) * 0.1), 0, 0, 0, f.m);
  for (const x of [-hw - 0.6, -1.5, 1.5, hw + 0.6]) b.boxAt(0.18, 2.6, 0.18, x, fy + 1.3, pz1 - 0.1, PAL.log, 0, 0, 0, f.m);
  for (const s of [-1, 1]) {
    b.boxAt(W / 2 - 0.9, 0.08, 0.08, s * (hw / 2 + 1.1), fy + 0.9, pz1 - 0.1, PAL.log, 0, 0, 0, f.m);
    for (let i = 0; i < 7; i++) b.boxAt(0.05, 0.85, 0.05, s * (1.7 + i * 0.32), fy + 0.45, pz1 - 0.1, PAL.log2, 0, 0, 0, f.m);
  }
  // steps
  for (let i = 0; i < 3; i++) b.boxAt(1.6, 0.18, 0.36, 0, fy - 0.2 - i * 0.2, pz1 + 0.18 + i * 0.36, PAL.plankDark, 0, 0, 0, f.m);
  // ---- interior
  const iy = fy;
  // bed (back-left)
  b.boxAt(1.0, 0.4, 2.0, -hw + 0.65, iy + 0.2, -hd + 1.15, PAL.plankDark, 0, 0, 0, f.m);
  b.boxAt(0.95, 0.18, 1.95, -hw + 0.65, iy + 0.49, -hd + 1.15, PAL.white, 0, 0, 0, f.m);
  b.boxAt(1.0, 0.1, 1.3, -hw + 0.65, iy + 0.6, -hd + 1.55, PAL.plaid, 0, 0, 0, f.m);
  b.boxAt(0.6, 0.14, 0.38, -hw + 0.65, iy + 0.64, -hd + 0.42, PAL.paper, 0, 0, 0, f.m);
  b.boxAt(1.0, 0.8, 0.08, -hw + 0.65, iy + 0.4, -hd + 0.12, PAL.plankDark, 0, 0, 0, f.m);
  // desk with radio (back wall right)
  b.boxAt(1.6, 0.06, 0.7, hw - 1.1, iy + 0.78, -hd + 0.5, PAL.plank, 0, 0, 0, f.m);
  for (const [x, z] of [[-0.75, -0.3], [0.75, -0.3], [-0.75, 0.3], [0.75, 0.3]]) b.boxAt(0.06, 0.78, 0.06, hw - 1.1 + x, iy + 0.39, -hd + 0.5 + z, PAL.plankDark, 0, 0, 0, f.m);
  b.boxAt(0.6, 0.28, 0.32, hw - 1.3, iy + 0.95, -hd + 0.38, PAL.metal, 0, 0, 0, f.m); // base radio
  b.boxAt(0.5, 0.02, 0.02, hw - 1.3, iy + 1.0, -hd + 0.54, PAL.black, 0, 0, 0, f.m);
  b.cylAt(0.01, 0.01, 0.9, 4, hw - 1.05, iy + 1.5, -hd + 0.3, PAL.black, 0, 0, 0, f.m);
  b.boxAt(0.12, 0.08, 0.2, hw - 0.7, iy + 0.85, -hd + 0.52, PAL.black, 0, 0, 0, f.m); // mic
  // chair
  chair(b, f, hw - 1.2, iy, -hd + 1.25, Math.PI);
  // table + chairs (center-front)
  b.boxAt(1.4, 0.06, 0.9, -0.6, iy + 0.76, 1.6, PAL.plank, 0, 0, 0, f.m);
  for (const [x, z] of [[-0.62, -0.38], [0.62, -0.38], [-0.62, 0.38], [0.62, 0.38]]) b.boxAt(0.07, 0.76, 0.07, -0.6 + x, iy + 0.38, 1.6 + z, PAL.plankDark, 0, 0, 0, f.m);
  chair(b, f, -0.6, iy, 2.4, 0);
  chair(b, f, -1.6, iy, 1.6, Math.PI / 2);
  // stove near chimney + pipe
  b.boxAt(0.7, 0.7, 0.6, -hw + 0.6, iy + 0.45, -1.6, PAL.black, 0, 0, 0, f.m);
  b.cylAt(0.08, 0.08, 2.4, 8, -hw + 0.6, iy + 2.0, -1.6, PAL.black, 0, 0, 0, f.m);
  // kitchen counter + shelves (right wall)
  b.boxAt(0.6, 0.9, 2.2, hw - 0.35, iy + 0.45, 1.8, PAL.plankDark, 0, 0, 0, f.m);
  b.boxAt(0.62, 0.05, 2.25, hw - 0.35, iy + 0.92, 1.8, PAL.plank, 0, 0, 0, f.m);
  for (let s = 0; s < 3; s++) {
    b.boxAt(0.3, 0.04, 1.8, hw - 0.2, iy + 1.35 + s * 0.42, -1.9, PAL.plank, 0, 0, 0, f.m);
    for (let k = 0; k < 9; k++) {
      const hh = 0.2 + ((k * 7 + s * 3) % 5) * 0.03;
      b.boxAt(0.2, hh, 0.07 + (k % 2) * 0.03, hw - 0.22, iy + 1.37 + s * 0.42 + hh / 2, -2.6 + k * 0.16, [PAL.red, PAL.blue, PAL.green, PAL.yellow, PAL.paper][(k + s) % 5], 0, 0, 0, f.m);
    }
  }
  // rug
  b.boxAt(2.2, 0.02, 1.5, -0.6, iy + 0.03, -0.6, C('#7a3a30'), 0, 0, 0, f.m);
  b.boxAt(1.9, 0.025, 1.2, -0.6, iy + 0.035, -0.6, C('#a8784a'), 0, 0, 0, f.m);
  // ceiling beams
  for (let i = -3; i <= 3; i++) b.boxAt(W, 0.18, 0.18, 0, top - 0.05, i * 1.3, PAL.log2, 0, 0, 0, f.m);
  ctx.addMesh(b);

  // map on wall (texture) + photo
  const mapTex = textTexture([{ t: 'KESTREL BASIN', size: 34 }, { t: 'U.S.F.S. — 1972', size: 20 }], { w: 256, h: 192, bg: '#d9c9a0', fg: '#4a3a28', grain: true, border: '#7a6040' });
  addDecal(ctx.root, mapTex, f, -0.2, iy + 1.6, -hd + 0.2, 0, 1.1, 0.8);

  // door (open)
  const db = new GeoBuilder();
  db.boxAt(1.0, 2.05, 0.07, 0.5, 1.02, 0, PAL.plankDark);
  for (let i = 0; i < 4; i++) db.boxAt(0.22, 2.0, 0.08, 0.13 + i * 0.25, 1.02, 0.01, PAL.plank.clone().multiplyScalar(0.9 + i * 0.04));
  db.boxAt(0.9, 0.12, 0.1, 0.5, 0.5, 0.04, PAL.plankDark); db.boxAt(0.9, 0.12, 0.1, 0.5, 1.6, 0.04, PAL.plankDark);
  const doorMesh = new THREE.Mesh(db.build(), ctx.mat);
  doorMesh.castShadow = true;
  const hinge = f.toWorld(hw - 0.55 - 3.5 + 3.5 - hw + hw - 0.55 - hw + 0.0, fy, hd);
  // hinge on the left side of the doorway (u0 in wall coords from -hw)
  const hingeLocal = V(-hw + door.u0 - 0.0, fy, hd - 0.05);
  doorMesh.position.copy(hingeLocal.applyMatrix4(f.m));
  doorMesh.rotation.y = f.rot - 1.9;
  ctx.root.add(doorMesh);
  void hinge;

  // lamp (interior light)
  const lampPos = f.toWorld(hw - 0.9, iy + 1.05, -hd + 0.55);
  const lb = new GeoBuilder();
  lb.cylAt(0.08, 0.1, 0.04, 8, 0, -0.2, 0, PAL.black);
  lb.cylAt(0.015, 0.015, 0.25, 4, 0, -0.08, 0, PAL.black);
  const lamp = new THREE.Mesh(lb.build(), ctx.mat);
  lamp.position.copy(lampPos);
  ctx.root.add(lamp);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.18, 12, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.5, 0.8), side: THREE.DoubleSide }));
  shade.position.copy(lampPos).add(V(0, 0.12, 0));
  ctx.root.add(shade);
  const pl = new THREE.PointLight(0xffb070, 0, 14, 1.6);
  pl.position.copy(f.toWorld(0, iy + 2.2, -0.5));
  pl.castShadow = false;
  ctx.root.add(pl);
  ctx.lights.push({ light: pl, kind: 'cabin', base: 9, shade });
  // window glow planes (warm at night)
  const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 0, 0), side: THREE.DoubleSide });
  const glowGeo = new THREE.PlaneGeometry(1.25, 0.95);
  for (const [x, z, ry] of [[-hw + 1.35, hd - 0.02, 0], [-hw + 5.65, hd - 0.02, 0], [0, -hd + 0.02, 0], [hw - 0.02, 0.8, Math.PI / 2], [-hw + 0.02, 1.6, Math.PI / 2]]) {
    const g = new THREE.Mesh(glowGeo, glowMat);
    g.position.copy(f.toWorld(x, fy + 1.4, z));
    g.rotation.y = f.rot + ry;
    ctx.root.add(g);
  }
  ctx.lights.push({ kind: 'cabinGlow', mat: glowMat });

  // colliders: floor + porch + steps (walkable), walls
  ctx.box(f, 0, 0, hw + 0.1, hd + 0.1, 0, -2, fy, { id: 'cabinFloor' });
  ctx.box(f, 0, (pz0 + pz1) / 2, hw + 0.7, (pz1 - pz0) / 2, 0, -2, fy, { id: 'porch' });
  for (let i = 0; i < 3; i++) ctx.box(f, 0, pz1 + 0.18 + i * 0.36, 0.8, 0.18, 0, -2, fy - 0.11 - i * 0.2);
  const wt = 0.16;
  ctx.box(f, 0, -hd, hw + 0.3, wt, 0, fy - 0.1, fy + 3, { walk: false });
  ctx.box(f, -hw, 0, wt, hd + 0.3, 0, fy - 0.1, fy + 3, { walk: false });
  ctx.box(f, hw, 0, wt, hd + 0.3, 0, fy - 0.1, fy + 3, { walk: false });
  ctx.box(f, (-hw + (door.u0 - hw) * 1) / 2 - 0.0 + 0, hd, 0, 0, 0, 0, 0, { walk: false }); // placeholder (no-op)
  // front wall split around door
  const leftEnd = -hw + door.u0, rightStart = -hw + door.u1;
  ctx.box(f, (-hw + leftEnd) / 2, hd, (leftEnd + hw) / 2, wt, 0, fy - 0.1, fy + 3, { walk: false });
  ctx.box(f, (rightStart + hw) / 2, hd, (hw - rightStart) / 2, wt, 0, fy - 0.1, fy + 3, { walk: false });
  // porch rails
  ctx.box(f, -(hw / 2 + 1.1), pz1 - 0.1, W / 4 - 0.45, 0.08, 0, fy, fy + 1.0, { walk: false });
  ctx.box(f, hw / 2 + 1.1, pz1 - 0.1, W / 4 - 0.45, 0.08, 0, fy, fy + 1.0, { walk: false });
  // furniture
  ctx.box(f, -hw + 0.65, -hd + 1.15, 0.5, 1.0, 0, fy, fy + 0.65, { walk: false });
  ctx.box(f, hw - 1.1, -hd + 0.5, 0.8, 0.35, 0, fy, fy + 0.85, { walk: false });
  ctx.box(f, -0.6, 1.6, 0.7, 0.45, 0, fy, fy + 0.8, { walk: false });
  ctx.box(f, hw - 0.35, 1.8, 0.3, 1.1, 0, fy, fy + 0.95, { walk: false });
  ctx.box(f, -hw + 0.6, -1.6, 0.35, 0.3, 0, fy, fy + 0.9, { walk: false });
  ctx.box(f, -hw - 0.45, -1.6, 0.55, 0.5, 0, -2, fy + 6, { walk: false });

  // interactables
  ctx.interact('bed', f.toWorld(-hw + 0.65, iy + 0.6, -hd + 1.2), { label: 'Sleep', radius: 1.8 });
  ctx.interact('radio_base', f.toWorld(hw - 1.3, iy + 1.0, -hd + 0.45), { label: 'Use base radio', radius: 1.8 });
  // pickups on the table / desk (meshes are dynamic)
  const pickups = new THREE.Group();
  const mk = (id, geoFn, x, y, z, label) => {
    const g = new GeoBuilder();
    geoFn(g);
    const m = new THREE.Mesh(g.build(), ctx.mat);
    m.position.copy(f.toWorld(x, y, z));
    m.rotation.y = f.rot + 0.3;
    m.castShadow = true;
    ctx.root.add(m);
    ctx.dynamic[id] = m;
    ctx.interact(id, m.position, { label, radius: 1.6 });
  };
  mk('pickup_radio', (g) => { g.boxAt(0.08, 0.2, 0.05, 0, 0.1, 0, PAL.black); g.cylAt(0.008, 0.008, 0.2, 4, 0.025, 0.3, 0, PAL.black); g.boxAt(0.06, 0.03, 0.01, 0, 0.16, 0.026, PAL.yellow); }, -0.9, iy + 0.79, 1.45, 'Take radio');
  mk('pickup_map', (g) => { g.boxAt(0.42, 0.01, 0.3, 0, 0.005, 0, PAL.paper); g.boxAt(0.2, 0.012, 0.12, 0.05, 0.006, 0.02, C('#7a9a6a')); }, -0.3, iy + 0.79, 1.7, 'Take map');
  mk('pickup_flashlight', (g) => { g.cylAt(0.025, 0.025, 0.22, 8, 0, 0.03, 0, C('#a83a2a'), 0, 0, Math.PI / 2); g.cylAt(0.035, 0.03, 0.05, 8, 0.13, 0.03, 0, PAL.metal, 0, 0, Math.PI / 2); }, hw - 0.6, iy + 0.82, -hd + 0.62, 'Take flashlight');
  mk('assignment_note', (g) => { g.boxAt(0.22, 0.005, 0.3, 0, 0.003, 0, PAL.paper); }, hw - 1.7, iy + 0.82, -hd + 0.55, 'Read note');
  void pickups;

  // Day 3 intrusion: mess (hidden by default)
  const mess = new GeoBuilder();
  for (let i = 0; i < 9; i++) mess.boxAt(0.22, 0.004, 0.3, -1.5 + i * 0.37 + Math.sin(i) * 0.2, iy + 0.04, 0.2 + Math.cos(i * 2) * 0.8, PAL.paper, i * 0.7, 0, 0, f.m);
  mess.boxAt(0.45, 0.9, 0.45, -1.4, iy + 0.22, 2.0, PAL.plankDark, 0.4, 0, Math.PI / 2, f.m); // knocked chair
  mess.boxAt(0.5, 0.2, 0.4, hw - 0.4, iy + 0.1, -0.5, PAL.plank, 0.2, 0, 0, f.m); // drawer on floor
  const messMesh = ctx.addMesh(mess);
  messMesh.visible = false;
  ctx.dynamic.cabin_mess = messMesh;
  const cmap = new GeoBuilder();
  cmap.boxAt(0.5, 0.004, 0.36, 0, 0, 0, PAL.paper);
  cmap.boxAt(0.12, 0.006, 0.12, -0.12, 0.002, -0.08, C('#b02020'));
  const cmapMesh = new THREE.Mesh(cmap.build(), ctx.mat);
  cmapMesh.position.copy(f.toWorld(-0.6, iy + 0.8, 1.6));
  cmapMesh.rotation.y = f.rot - 0.4;
  cmapMesh.visible = false;
  ctx.root.add(cmapMesh);
  ctx.dynamic.circled_map = cmapMesh;
  const it = ctx.interact('circled_map', cmapMesh.position, { label: 'Look at the map', radius: 1.6 });
  it.enabled = false;

  POI.cabin.floorY = fy + f.y;
  POI.cabin.frame = f;
  POI.cabin.spawn = f.toWorld(1.2, 0, 7.8);
}

function chair(b, f, x, y, z, ry) {
  const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), V(1, 1, 1)).premultiply(f.m);
  b.boxAt(0.45, 0.05, 0.45, 0, 0.45, 0, PAL.plank, 0, 0, 0, m);
  for (const [a, c] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) b.boxAt(0.04, 0.45, 0.04, a, 0.225, c, PAL.plankDark, 0, 0, 0, m);
  b.boxAt(0.45, 0.5, 0.04, 0, 0.72, -0.21, PAL.plankDark, 0, 0, 0, m);
}

function addDecal(parent, tex, f, x, y, z, ry, w, h) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: tex }));
  m.position.copy(f.toWorld(x, y, z));
  m.rotation.y = f.rot + ry;
  parent.add(m);
  return m;
}

// ------------------------------------------------------------------ TRUCK + YARD
function buildTruckAndYard(ctx) {
  const T = POI.truck;
  const f = frameAt(T.x, T.z, POI.cabin.rot + 1.2);
  const b = new GeoBuilder();
  const body = C('#4f7a74'), trim = C('#d8d0bc');
  b.boxAt(1.9, 0.7, 5.0, 0, 0.95, 0, body, 0, 0, 0, f.m);
  b.boxAt(1.86, 0.8, 1.6, 0, 1.7, 0.35, body, 0, 0, 0, f.m);
  b.boxAt(1.7, 0.6, 0.05, 0, 1.75, 1.16, PAL.glassDark, 0, -0.2, 0, f.m);
  b.boxAt(1.88, 0.5, 1.2, 0, 1.75, 0.35, PAL.glassDark, 0, 0, 0, f.m);
  b.boxAt(1.95, 0.25, 0.2, 0, 0.75, 2.55, trim, 0, 0, 0, f.m);
  b.boxAt(1.95, 0.25, 0.2, 0, 0.75, -2.55, trim, 0, 0, 0, f.m);
  b.boxAt(1.9, 0.5, 1.9, 0, 1.45, -1.5, body.clone().multiplyScalar(0.8), 0, 0, 0, f.m); // bed walls
  b.boxAt(1.6, 0.52, 1.7, 0, 1.47, -1.5, PAL.black, 0, 0, 0, f.m);
  for (const [x, z] of [[-0.9, 1.6], [0.9, 1.6], [-0.9, -1.6], [0.9, -1.6]]) b.cylAt(0.4, 0.4, 0.3, 12, x, 0.42, z, PAL.black, 0, 0, Math.PI / 2, f.m);
  b.boxAt(0.6, 0.4, 0.8, 0.3, 1.9, -1.4, C('#6a5a3a'), 0.3, 0, 0, f.m); // gear box in bed
  ctx.addMesh(b);
  ctx.box(f, 0, 0, 1.0, 2.6, 0, -1, 2.3, { walk: false });
  ctx.interact('truck', f.toWorld(0.9, 1.2, 0.5), { label: 'Truck', radius: 2.5 });

  // woodpile, chopping block, fire ring, outhouse
  const cf = POI.cabin.frame;
  const y = new GeoBuilder();
  for (let r = 0; r < 4; r++) for (let i = 0; i < 9 - r; i++) {
    const p0 = cf.toWorld(-5.3 + 0.08 * r, 0.15 + r * 0.26, -3 + i * 0.27 + r * 0.13);
    const p1 = p0.clone().add(V(Math.cos(cf.rot), 0, -Math.sin(cf.rot)).multiplyScalar(-0.7));
    y.beam(p0, p1, 0.24, (i + r) % 2 ? PAL.log : PAL.logEnd, null, 6);
  }
  const cb = cf.toWorld(-6, 0, 1.5);
  y.cylAt(0.32, 0.36, 0.55, 10, cb.x, heightAt(cb.x, cb.z) + 0.27, cb.z, PAL.log);
  y.beam(V(cb.x, cb.y + 0.6, cb.z), V(cb.x + 0.3, cb.y + 1.15, cb.z + 0.2), 0.04, PAL.plank);
  ctx.colliders.addCircle(cb.x, cb.z, 0.4);
  // fire ring
  const fr = cf.toWorld(3.5, 0, 12);
  const fy = heightAt(fr.x, fr.z);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    y.boxAt(0.35, 0.22, 0.28, fr.x + Math.cos(a) * 0.8, fy + 0.08, fr.z + Math.sin(a) * 0.8, PAL.stone.clone().multiplyScalar(0.8 + (i % 3) * 0.1), a);
  }
  y.boxAt(0.6, 0.04, 0.6, fr.x, fy + 0.03, fr.z, PAL.black);
  for (const a of [0.4, 2.3, 4.2]) {
    const bx = fr.x + Math.cos(a) * 2.2, bz = fr.z + Math.sin(a) * 2.2;
    y.beam(V(bx - Math.sin(a) * 0.9, heightAt(bx, bz) + 0.25, bz + Math.cos(a) * 0.9), V(bx + Math.sin(a) * 0.9, heightAt(bx, bz) + 0.25, bz - Math.cos(a) * 0.9), 0.4, PAL.log, null, 8);
    ctx.colliders.addCircle(bx, bz, 0.5);
  }
  POI.firering = { x: fr.x, z: fr.z, y: fy };
  // outhouse
  const of = frameAt(cf.toWorld(-6, 0, -8).x, cf.toWorld(-6, 0, -8).z, cf.rot);
  y.boxAt(1.3, 2.2, 1.3, 0, 1.1, 0, PAL.plank, 0, 0, 0, of.m);
  y.boxAt(1.5, 0.1, 1.6, 0, 2.3, 0.05, PAL.roof, 0, -0.15, 0, of.m);
  y.boxAt(0.12, 0.25, 0.02, 0, 1.8, 0.66, PAL.black, 0, 0, 0, of.m);
  ctx.box(of, 0, 0, 0.7, 0.7, 0, -1, 2.4, { walk: false });
  ctx.addMesh(y);
  // campfire light (lit on certain evenings)
  const fl = new THREE.PointLight(0xff8a3a, 0, 12, 1.8);
  fl.position.set(fr.x, fy + 0.6, fr.z);
  ctx.root.add(fl);
  ctx.lights.push({ light: fl, kind: 'campfire', base: 0 });
}

// ------------------------------------------------------------------ REPEATERS
function buildRepeater(ctx, k) {
  const key = k === 'D' ? 'damHouse' : 'repeater' + k;
  const P = POI[key];
  let px = P.x, pz = P.z;
  if (k === 'D') { px += 4.5; pz -= 6; }
  const toTower = Math.atan2(TOWER_FAR.x - px, TOWER_FAR.z - pz);
  const f = frameAt(px, pz, toTower, heightAt(px, pz) - 0.05);
  const b = new GeoBuilder();
  const steel = C('#9a9c96'), steelD = C('#6e706a');
  b.boxAt(3.2, 0.3, 3.2, 0, 0.1, 0, PAL.concrete, 0, 0, 0, f.m);
  const H = 12, r0 = 0.9, r1 = 0.25;
  const legs = [0, 1, 2].map((i) => (i / 3) * Math.PI * 2);
  const at = (a, y) => { const r = r0 + (r1 - r0) * (y / H); return V(Math.cos(a) * r, y + 0.25, Math.sin(a) * r).applyMatrix4(f.m); };
  for (const a of legs) b.beam(at(a, 0), at(a, H), 0.07, steel, null, 4);
  for (let y = 0; y < H; y += 1.5) {
    for (let i = 0; i < 3; i++) {
      const a0 = legs[i], a1 = legs[(i + 1) % 3];
      b.beam(at(a0, y), at(a1, y), 0.035, steelD, null, 4);
      b.beam(at(a0, y), at(a1, y + 1.5), 0.03, steelD, null, 4);
    }
  }
  const topP = at(0, H);
  const top = f.toWorld(0, H + 0.25, 0);
  b.beam(top, top.clone().add(V(0, 3.2, 0)), 0.04, steel, null, 4);
  b.boxAt(0.6, 0.3, 0.6, 0, H + 0.4, 0, steelD, 0, 0, 0, f.m);
  // yagi pointed toward the lookout tower
  const yb = new THREE.Matrix4().compose(V(0, H - 0.6, 0.2), new THREE.Quaternion(), V(1, 1, 1)).premultiply(f.m);
  b.boxAt(0.04, 0.04, 2.0, 0, 0, 0.9, steel, 0, 0, 0, yb);
  for (let i = 0; i < 6; i++) b.boxAt(1.0 - i * 0.08, 0.025, 0.025, 0, 0, 0.1 + i * 0.35, steel, 0, 0, 0, yb);
  void topP;
  // cabinet
  b.boxAt(0.9, 1.4, 0.55, 1.6, 0.95, 0.2, PAL.green, 0, 0, 0, f.m);
  b.boxAt(0.86, 1.34, 0.02, 1.6, 0.95, 0.48, PAL.green.clone().multiplyScalar(0.85), 0, 0, 0, f.m);
  b.boxAt(0.04, 0.16, 0.04, 1.9, 1.0, 0.5, PAL.metal, 0, 0, 0, f.m);
  b.boxAt(0.5, 0.12, 0.02, 1.6, 1.45, 0.5, PAL.white, 0, 0, 0, f.m);
  // solar panel
  const sp = new THREE.Matrix4().compose(V(-1.6, 1.4, 0.3), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.75, 0, 0)), V(1, 1, 1)).premultiply(f.m);
  b.boxAt(1.4, 0.05, 1.0, 0, 0, 0, C('#1c2a44'), 0, 0, 0, sp);
  for (let i = 0; i < 4; i++) b.boxAt(0.02, 0.06, 1.0, -0.52 + i * 0.35, 0.002, 0, C('#a0a8b0'), 0, 0, 0, sp);
  b.beam(f.toWorld(-1.6, 0.25, 0.3), f.toWorld(-1.6, 1.3, 0.3), 0.06, steelD, null, 4);
  // battery box & cable
  b.boxAt(0.6, 0.4, 0.4, -1.5, 0.45, -0.6, C('#3a3a36'), 0, 0, 0, f.m);
  b.beam(f.toWorld(1.2, 0.5, 0.2), f.toWorld(0.6, 0.6, 0.1), 0.03, PAL.black, null, 4);
  b.beam(f.toWorld(0.6, 0.6, 0.1), f.toWorld(0.3, H - 1, 0.05), 0.03, PAL.black, null, 4);
  ctx.addMesh(b);
  // status lamp
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.2, 0.1) }));
  lamp.position.copy(f.toWorld(1.35, 1.55, 0.5));
  ctx.root.add(lamp);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 0, 0) }));
  beacon.position.copy(top.clone().add(V(0, 3.25, 0)));
  ctx.root.add(beacon);
  ctx.dynamic['lamp_' + k] = lamp;
  ctx.dynamic['beacon_' + k] = beacon;
  // sign
  const tex = textTexture([{ t: 'U.S. FOREST SERVICE', size: 30 }, { t: `KESTREL BASIN RELAY ${k}`, size: 40 }, { t: 'AUTHORIZED PERSONNEL ONLY', size: 22 }], { w: 512, h: 220, bg: '#3e5a40', fg: '#efe6c8', border: '#efe6c8' });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.43), new THREE.MeshLambertMaterial({ map: tex }));
  sign.position.copy(f.toWorld(-0.3, 0.95, 1.62));
  sign.rotation.y = f.rot;
  ctx.root.add(sign);
  const sb = new GeoBuilder();
  sb.boxAt(1.06, 0.48, 0.04, -0.3, 0.95, 1.6, PAL.plankDark, 0, 0, 0, f.m);
  sb.boxAt(0.06, 0.95, 0.06, -0.3, 0.47, 1.57, PAL.plankDark, 0, 0, 0, f.m);
  ctx.addMesh(sb);
  ctx.box(f, 0, 0, 1.1, 1.1, 0, -1, 14, { walk: false });
  ctx.box(f, 1.6, 0.2, 0.45, 0.3, 0, -1, 1.7, { walk: false });
  ctx.box(f, -1.6, 0.3, 0.7, 0.5, 0, -1, 1.8, { walk: false });
  ctx.interact('repeater_' + k, f.toWorld(1.6, 1.1, 0.9), { label: 'Repair relay', radius: 2.0 });
  POI[key].relay = f.toWorld(1.6, 0, 1.4);
}

// ------------------------------------------------------------------ GUARD STATION RUINS
function buildStation(ctx) {
  const P = POI.station;
  const f = frameAt(P.x, P.z, P.rot, P.y);
  const b = new GeoBuilder();
  const rng = ctx.rng;
  const W = 8, D = 6;
  // foundation
  b.boxAt(W + 0.4, 0.5, D + 0.4, 0, 0.05, 0, PAL.stoneDark, 0, 0, 0, f.m);
  b.boxAt(W, 0.06, D, 0, 0.32, 0, PAL.plankDark, 0, 0, 0, f.m);
  // broken floor planks
  for (let i = 0; i < 10; i++) if (rng() > 0.3) b.boxAt(W * (0.3 + rng() * 0.6), 0.04, 0.5, (rng() - 0.5) * 2, 0.37, -D / 2 + 0.3 + i * 0.6, PAL.plank.clone().multiplyScalar(0.7 + rng() * 0.3), (rng() - 0.5) * 0.1, 0, 0, f.m);
  // stone lower walls with broken log upper walls of varying height
  const walls = [[V(-W / 2, 0.3, -D / 2), V(W / 2, 0.3, -D / 2)], [V(W / 2, 0.3, -D / 2), V(W / 2, 0.3, D / 2)], [V(W / 2, 0.3, D / 2), V(-W / 2, 0.3, D / 2)], [V(-W / 2, 0.3, D / 2), V(-W / 2, 0.3, -D / 2)]];
  walls.forEach(([a, c], wi) => {
    const L = a.distanceTo(c);
    const dir = c.clone().sub(a).normalize();
    for (let u = 0; u < L; u += 0.5) {
      const hgt = wi === 2 && u > 3 && u < 4.5 ? 0 : 0.6 + Math.abs(Math.sin(u * 1.3 + wi)) * (wi === 0 ? 2.2 : 1.2);
      if (hgt <= 0) continue;
      for (let y = 0; y < hgt; y += 0.32) {
        const p = a.clone().addScaledVector(dir, u + 0.25);
        const isLog = y > 0.9;
        b.boxAt(isLog ? 0.52 : 0.5, 0.3, isLog ? 0.26 : 0.4, p.x, p.y + y + 0.15, p.z, isLog ? PAL.log2.clone().multiplyScalar(0.8 + rng() * 0.35) : PAL.stone.clone().lerp(PAL.stoneDark, rng()).multiplyScalar(0.85 + rng() * 0.25), Math.atan2(-dir.z, dir.x), 0, 0, f.m);
      }
    }
  });
  // chimney intact
  for (let i = 0; i < 16; i++) b.boxAt(1.2 - (i > 11 ? 0.3 : 0), 0.4, 1.0, -W / 2 + 0.6, 0.5 + i * 0.4, 0, PAL.stone.clone().lerp(PAL.stoneDark, rng()), i * 0.03, 0, 0, f.m);
  // collapsed roof beams
  for (let i = 0; i < 6; i++) {
    const x = -W / 2 + 1.2 + i * 1.2;
    b.beam(f.toWorld(x, 0.4, -D / 2 + 0.3), f.toWorld(x + 0.3, 2.4 - (i % 3) * 0.6, D / 2 - 0.8), 0.18, PAL.log, null, 6);
  }
  b.boxAt(4, 0.12, 3, 1.4, 1.0, 0.8, PAL.roof.clone().multiplyScalar(0.7), 0.2, 0.3, 0.25, f.m);
  // rusty stove, bed frame, desk with logbook
  b.boxAt(0.7, 0.7, 0.6, -W / 2 + 1.6, 0.7, 1.4, PAL.rust, 0.2, 0, 0.1, f.m);
  b.boxAt(1.9, 0.08, 0.9, 2.5, 0.7, -1.9, PAL.rust, 0, 0, 0, f.m);
  for (const [x, z] of [[1.6, -2.3], [3.4, -2.3], [1.6, -1.5], [3.4, -1.5]]) b.boxAt(0.05, 0.4, 0.05, x, 0.5, z, PAL.rust, 0, 0, 0, f.m);
  b.boxAt(1.2, 0.06, 0.7, -0.6, 1.1, -2.2, PAL.plank, 0, 0, 0, f.m);
  for (const [x, z] of [[-1.15, -2.5], [-0.05, -2.5], [-1.15, -1.9], [-0.05, -1.9]]) b.boxAt(0.06, 0.75, 0.06, x, 0.72, z, PAL.plankDark, 0, 0, 0, f.m);
  b.boxAt(0.32, 0.05, 0.24, -0.6, 1.16, -2.15, C('#5a2a22'), 0.2, 0, 0, f.m); // logbook
  // sign post
  b.boxAt(0.12, 2.0, 0.12, 0, 1.0, D / 2 + 3, PAL.plankDark, 0, 0, 0, f.m);
  ctx.addMesh(b);
  const tex = textTexture([{ t: 'KESTREL CREEK', size: 46 }, { t: 'GUARD STATION', size: 38 }, { t: 'EST. 1931', size: 24 }], { w: 512, h: 256, bg: '#5a3a24', fg: '#d8c8a0', border: '#d8c8a0' });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7), new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide }));
  sign.position.copy(f.toWorld(0, 1.8, D / 2 + 3.08));
  sign.rotation.y = f.rot;
  sign.rotation.z = 0.06;
  ctx.root.add(sign);
  ctx.box(f, 0, 0, W / 2 + 0.2, D / 2 + 0.2, 0, -2, 0.35, {});
  ctx.box(f, 0, -D / 2, W / 2, 0.25, 0, 0.3, 3, { walk: false });
  ctx.box(f, W / 2, 0, 0.25, D / 2, 0, 0.3, 3, { walk: false });
  ctx.box(f, -W / 2, 0, 0.25, D / 2, 0, 0.3, 3, { walk: false });
  ctx.box(f, -2.6, D / 2, 1.4, 0.25, 0, 0.3, 3, { walk: false });
  ctx.box(f, 2.9, D / 2, 1.1, 0.25, 0, 0.3, 3, { walk: false });
  ctx.box(f, -W / 2 + 0.6, 0, 0.7, 0.6, 0, 0, 7, { walk: false });
  ctx.box(f, -0.6, -2.2, 0.65, 0.4, 0, 0.3, 1.2, { walk: false });
  ctx.interact('logbook', f.toWorld(-0.6, 1.2, -2.1), { label: 'Read logbook', radius: 1.8 });
  ctx.interact('station_sign', f.toWorld(0, 1.6, D / 2 + 3.2), { label: 'Read sign', radius: 2.2, report: true });
}

// ------------------------------------------------------------------ CAMPSITE
function buildCampsite(ctx) {
  const P = POI.campsite;
  const f = frameAt(P.x, P.z, 0.8, P.y);
  const b = new GeoBuilder();
  // collapsed A-frame tent
  const tc = PAL.canvas.clone().multiplyScalar(0.8);
  const t1 = [f.toWorld(-1, 0.05, -1.2), f.toWorld(1, 0.05, -1.2), f.toWorld(0, 1.1, -1.0), f.toWorld(0, 0.7, 1.2)];
  b.tri(t1[0], t1[2], t1[3], tc); b.tri(t1[0], t1[3], t1[2], tc.clone().multiplyScalar(0.7));
  b.tri(t1[1], t1[3], t1[2], tc); b.tri(t1[1], t1[2], t1[3], tc.clone().multiplyScalar(0.7));
  b.tri(f.toWorld(1, 0.05, -1.2), f.toWorld(1.1, 0.05, 1.3), f.toWorld(0, 0.7, 1.2), tc.clone().multiplyScalar(0.9));
  b.tri(f.toWorld(1, 0.05, -1.2), f.toWorld(0, 0.7, 1.2), f.toWorld(1.1, 0.05, 1.3), tc.clone().multiplyScalar(0.6));
  b.beam(f.toWorld(0, 0, -1.05), f.toWorld(0, 1.12, -1.0), 0.03, PAL.metal);
  // fire ring
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28; b.boxAt(0.3, 0.2, 0.25, 2.5 + Math.cos(a) * 0.7, 0.08, 1 + Math.sin(a) * 0.7, PAL.stoneDark, a, 0, 0, f.m); }
  // cooler & camp chair (tipped)
  b.boxAt(0.6, 0.38, 0.38, 3.6, 0.19, -0.6, C('#3a6a8a'), 0.4, 0, 0, f.m);
  b.boxAt(0.62, 0.06, 0.4, 3.6, 0.4, -0.6, PAL.white, 0.4, 0, 0, f.m);
  const cm = new THREE.Matrix4().compose(V(1.9, 0.25, 2.4), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.6, 1.3)), V(1, 1, 1)).premultiply(f.m);
  b.boxAt(0.5, 0.04, 0.5, 0, 0, 0, C('#2a5a3a'), 0, 0, 0, cm);
  b.boxAt(0.5, 0.5, 0.04, 0, 0.25, -0.25, C('#2a5a3a'), 0, 0, 0, cm);
  // child's yellow boot
  b.boxAt(0.1, 0.18, 0.1, -1.6, 0.09, 1.5, PAL.yellow, 0.3, 0, 0, f.m);
  b.boxAt(0.1, 0.06, 0.2, -1.6, 0.03, 1.56, PAL.yellow, 0.3, 0, 0, f.m);
  // rusted lantern
  b.cylAt(0.08, 0.1, 0.25, 8, 3.1, 0.12, 1.8, PAL.rust, 0, 0, 0.4, f.m);
  // tin box under a flat rock
  b.boxAt(0.3, 0.12, 0.2, -2.4, 0.06, -1.0, PAL.rust, 0.5, 0, 0, f.m);
  b.boxAt(0.7, 0.14, 0.55, -2.55, 0.18, -1.05, PAL.stone, 0.8, 0.1, 0.25, f.m);
  // clothesline with faded shirt
  b.beam(f.toWorld(-3, 1.7, 2.6), f.toWorld(2.2, 1.6, 3.4), 0.01, PAL.rope);
  b.boxAt(0.45, 0.5, 0.02, -0.6, 1.4, 3.02, C('#6a7a9a'), -0.15, 0, 0.1, f.m);
  b.cylAt(0.06, 0.08, 1.8, 6, -3, 0.9, 2.6, PAL.plankDark, 0, 0, 0, f.m);
  b.cylAt(0.06, 0.08, 1.7, 6, 2.2, 0.85, 3.4, PAL.plankDark, 0, 0, 0, f.m);
  ctx.addMesh(b);
  ctx.box(f, 0, 0, 1.1, 1.3, 0, -1, 1.1, { walk: false });
  ctx.box(f, 3.6, -0.6, 0.35, 0.25, 0.4, -1, 0.45, { walk: false });
  ctx.interact('campsite_tent', f.toWorld(0, 0.6, 1.6), { label: 'Examine tent', radius: 2.2, report: true });
  ctx.interact('lily_drawing', f.toWorld(-2.4, 0.2, -1.0), { label: 'Lift the rock', radius: 1.8 });
  ctx.interact('yellow_boot', f.toWorld(-1.6, 0.1, 1.5), { label: 'Examine boot', radius: 1.6, report: true });
}

// ------------------------------------------------------------------ BRIDGE
function buildBridge(ctx) {
  const W = buildWorld();
  const c = W.creeks[0];
  let best = 0, bd = 1e9;
  c.line.forEach(([x, z], i) => { const d = Math.hypot(x - POI.bridge.x, z - POI.bridge.z); if (d < bd) { bd = d; best = i; } });
  const [x0, z0] = c.line[Math.max(0, best - 2)], [x1, z1] = c.line[Math.min(c.line.length - 1, best + 2)];
  const [cx, cz] = c.line[best];
  const ang = Math.atan2(x1 - x0, z1 - z0); // creek direction
  const rot = ang; // bridge local x spans across the creek
  const L = 13;
  const ex = Math.cos(rot), ez = -Math.sin(rot);
  const hA = heightAt(cx - ex * L / 2, cz - ez * L / 2), hB = heightAt(cx + ex * L / 2, cz + ez * L / 2);
  const f = frameAt(cx, cz, rot, 0);
  const b = new GeoBuilder();
  const segs = 13;
  for (let i = 0; i < segs; i++) {
    const t = (i + 0.5) / segs;
    const lx = -L / 2 + t * L;
    const y = Math.max(hA + (hB - hA) * t, c.bed[best] + 1.6) + 0.15 + Math.sin(t * Math.PI) * 0.3;
    for (let k = 0; k < 3; k++) b.boxAt(0.3, 0.07, 1.6, lx - 0.33 + k * 0.33, y, 0, PAL.plank.clone().multiplyScalar(0.8 + ((i + k) % 3) * 0.1), 0, 0, 0, f.m);
    ctx.box(f, lx, 0, L / segs / 2 + 0.02, 0.8, 0, y - 3, y + 0.035);
    if (i % 3 === 0) {
      for (const s of [-1, 1]) b.boxAt(0.1, 1.1, 0.1, lx, y + 0.55, s * 0.82, PAL.log, 0, 0, 0, f.m);
    }
    for (const s of [-1, 1]) b.boxAt(L / segs + 0.02, 0.07, 0.07, lx, y + 1.0, s * 0.82, PAL.log2, 0, 0, 0, f.m);
    ctx.box(f, lx, 0.9, L / segs / 2, 0.06, 0, y - 1, y + 1.1, { walk: false });
    ctx.box(f, lx, -0.9, L / segs / 2, 0.06, 0, y - 1, y + 1.1, { walk: false });
  }
  // stringers
  const yMid = Math.max((hA + hB) / 2, c.bed[best] + 1.6);
  for (const s of [-1, 1]) b.boxAt(L, 0.25, 0.18, 0, yMid - 0.05, s * 0.7, PAL.log, 0, 0, 0, f.m);
  ctx.addMesh(b);
}

// ------------------------------------------------------------------ DAM
function buildDam(ctx) {
  const P = POI.dam;
  const crest = RESERVOIR.level + 5.5;
  const f = frameAt(P.x, P.z, P.rot, crest);
  const b = new GeoBuilder();
  const L = 96;
  // body: stepped concrete slabs downstream (+z local is downstream)
  for (let i = 0; i < 8; i++) {
    const d = 4 + i * 2.2, hgt = 6 + i * 6;
    b.boxAt(L - i * 2, hgt, d, 0, -hgt / 2 + 0.01, d / 2 - 2, (i % 2 ? PAL.concrete : PAL.concreteDark).clone().multiplyScalar(0.95 - i * 0.03), 0, 0, 0, f.m);
  }
  // walkway, railings, lamps
  b.boxAt(L, 0.3, 4, 0, 0.15, 0, PAL.concrete, 0, 0, 0, f.m);
  for (const s of [-1, 1]) {
    b.boxAt(L, 0.08, 0.08, 0, 1.15, s * 1.85, PAL.rust, 0, 0, 0, f.m);
    b.boxAt(L, 0.06, 0.06, 0, 0.7, s * 1.85, PAL.rust, 0, 0, 0, f.m);
    for (let x = -L / 2; x <= L / 2; x += 2.4) b.boxAt(0.07, 1.15, 0.07, x, 0.6, s * 1.85, PAL.rust, 0, 0, 0, f.m);
  }
  for (let x = -40; x <= 40; x += 16) {
    b.boxAt(0.15, 4.2, 0.15, x, 2.1, -1.6, PAL.metal, 0, 0, 0, f.m);
    b.boxAt(0.8, 0.12, 0.25, x + 0.35, 4.2, -1.6, PAL.metal, 0, 0, 0, f.m);
  }
  // spillway gates (upstream side)
  for (let i = -2; i <= 2; i++) {
    b.boxAt(3.6, 3, 0.4, i * 5, -1.4, -2.3, PAL.rust.clone().multiplyScalar(0.9), 0, 0, 0, f.m);
    b.boxAt(0.8, 4.5, 1.2, i * 5 + 2.4, 1.6, -2.3, PAL.concreteDark, 0, 0, 0, f.m);
  }
  ctx.addMesh(b);
  ctx.box(f, 0, 0, L / 2, 2, 0, -60, 0.3);
  ctx.box(f, 0, 1.9, L / 2, 0.1, 0, 0, 2.5, { walk: false });
  ctx.box(f, 0, -1.9, L / 2, 0.1, 0, 0, 2.5, { walk: false });
  POI.dam.crest = crest;

  // control house (at the shore end)
  const H = POI.damHouse;
  const hf = frameAt(H.x, H.z, P.rot, heightAt(H.x, H.z));
  const h = new GeoBuilder();
  const hw = 2.5, hd = 2;
  h.boxAt(hw * 2 + 0.3, 0.3, hd * 2 + 0.3, 0, 0.15, 0, PAL.concreteDark, 0, 0, 0, hf.m);
  const door = { u0: 1.8, u1: 2.8, y0: -1, y1: 2.3 };
  const wallBox = (a, c, openings) => {
    const dir = c.clone().sub(a); const L2 = dir.length(); dir.normalize();
    const ry = Math.atan2(-dir.z, dir.x);
    // build in vertical strips around openings
    let u = 0;
    const cuts = openings.sort((p, q) => p.u0 - q.u0);
    const strips = [];
    for (const o of cuts) { strips.push([u, o.u0, 0, 3]); strips.push([o.u0, o.u1, 0, o.y0 > 0 ? o.y0 : 0]); strips.push([o.u0, o.u1, o.y1, 3]); u = o.u1; }
    strips.push([u, L2, 0, 3]);
    for (const [u0, u1, y0, y1] of strips) {
      if (u1 - u0 < 0.01 || y1 - y0 < 0.01) continue;
      const m = (u0 + u1) / 2;
      const p = a.clone().addScaledVector(dir, m);
      h.boxAt(u1 - u0, y1 - y0, 0.2, p.x, 0.3 + (y0 + y1) / 2, p.z, PAL.concrete, ry, 0, 0, hf.m);
    }
  };
  wallBox(V(-hw, 0, hd), V(hw, 0, hd), [door, { u0: 0.4, u1: 1.4, y0: 1.1, y1: 2.0 }]);
  wallBox(V(hw, 0, -hd), V(-hw, 0, -hd), [{ u0: 1.5, u1: 3.5, y0: 1.1, y1: 2.0 }]);
  wallBox(V(hw, 0, hd), V(hw, 0, -hd), []);
  wallBox(V(-hw, 0, -hd), V(-hw, 0, hd), [{ u0: 1.4, u1: 2.6, y0: 1.1, y1: 2.0 }]);
  h.boxAt(hw * 2 + 0.6, 0.25, hd * 2 + 0.6, 0, 3.4, 0, PAL.concreteDark, 0, 0, 0, hf.m);
  // interior: desk + filing cabinet + old control panel
  h.boxAt(1.4, 0.06, 0.7, -1.4, 1.1, -1.4, PAL.plank, 0, 0, 0, hf.m);
  for (const [x, z] of [[-2.0, -1.7], [-0.8, -1.7], [-2.0, -1.1], [-0.8, -1.1]]) h.boxAt(0.05, 0.8, 0.05, x, 0.7, z, PAL.metal, 0, 0, 0, hf.m);
  h.boxAt(0.5, 1.3, 0.6, 2.0, 0.95, -1.5, C('#6a7468'), 0, 0, 0, hf.m);
  h.boxAt(2.0, 1.6, 0.4, 0.6, 1.1, -1.75, C('#55605c'), 0, 0, 0, hf.m);
  for (let i = 0; i < 8; i++) h.cylAt(0.06, 0.06, 0.05, 8, -0.2 + i * 0.22, 1.5, -1.53, i % 3 ? PAL.white : PAL.red, Math.PI / 2, 0, 0, hf.m);
  h.boxAt(0.4, 0.15, 0.3, -1.3, 1.2, -1.35, C('#3a3020'), 0.2, 0, 0, hf.m); // records box
  ctx.addMesh(h);
  ctx.box(hf, 0, 0, hw + 0.15, hd + 0.15, 0, -2, 0.3);
  ctx.box(hf, 0, -hd, hw, 0.12, 0, 0.3, 3.4, { walk: false });
  ctx.box(hf, hw, 0, 0.12, hd, 0, 0.3, 3.4, { walk: false });
  ctx.box(hf, -hw, 0, 0.12, hd, 0, 0.3, 3.4, { walk: false });
  ctx.box(hf, (-hw + (door.u0 - hw)) / 2, hd, (door.u0) / 2, 0.12, 0, 0.3, 3.4, { walk: false });
  ctx.box(hf, (door.u1 - hw + hw) / 2, hd, (hw * 2 - door.u1) / 2, 0.12, 0, 0.3, 3.4, { walk: false });
  ctx.box(hf, -1.4, -1.4, 0.75, 0.4, 0, 0.3, 1.2, { walk: false });
  ctx.box(hf, 0.6, -1.7, 1.1, 0.3, 0, 0.3, 2.0, { walk: false });
  ctx.interact('records_box', hf.toWorld(-1.3, 1.25, -1.35), { label: 'Search the box', radius: 1.7 });
  const tex = textTexture([{ t: 'ORRIN DAM', size: 56 }, { t: 'BUREAU OF RECLAMATION · 1958', size: 22 }], { w: 512, h: 200, bg: '#c8c0a8', fg: '#3a3428', grain: false, border: '#3a3428' });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.62), new THREE.MeshLambertMaterial({ map: tex }));
  sign.position.copy(hf.toWorld(0, 2.75, hd + 0.13));
  sign.rotation.y = hf.rot;
  ctx.root.add(sign);
}

// ------------------------------------------------------------------ DROWNED TOWN
function buildTown(ctx) {
  const T = POI.town;
  const rng = ctx.rng;
  const b = new GeoBuilder();
  const foundations = [[-14, -8, 6, 8, 0.2], [-2, -14, 7, 5, 0.1], [10, -6, 5, 6, -0.15], [-10, 8, 8, 6, 0.3], [6, 10, 6, 5, 0], [18, 6, 4, 4, 0.5]];
  for (const [ox, oz, w, d, r] of foundations) {
    const f = frameAt(T.x + ox, T.z + oz, r);
    const walls = [[-w / 2, -d / 2, w / 2, -d / 2], [w / 2, -d / 2, w / 2, d / 2], [w / 2, d / 2, -w / 2, d / 2], [-w / 2, d / 2, -w / 2, -d / 2]];
    for (const [ax, az, cx, cz] of walls) {
      const L = Math.hypot(cx - ax, cz - az);
      for (let u = 0; u < L; u += 0.6) {
        if (rng() < 0.15) continue;
        const t = (u + 0.3) / L;
        const hh = 0.25 + rng() * 0.5;
        b.boxAt(0.58, hh, 0.4, ax + (cx - ax) * t, hh / 2 - 0.1, az + (cz - az) * t, PAL.stone.clone().lerp(C('#c2b79d'), 0.4).multiplyScalar(0.8 + rng() * 0.2), Math.atan2(-(cz - az), cx - ax), 0, 0, f.m);
      }
    }
    if (rng() < 0.5) for (let i = 0; i < 4; i++) b.boxAt(0.9, 0.4, 0.8, -w / 2 + 0.6, 0.2 + i * 0.4, 0, PAL.stoneDark, 0, 0, 0, f.m);
    ctx.colliders.addCircle(T.x + ox, T.z + oz, 0.01);
  }
  // stumps of the cleared forest
  for (let i = 0; i < 40; i++) {
    const a = rng() * 6.28, r = 20 + rng() * 40;
    const x = T.x + Math.cos(a) * r, z = T.z + Math.sin(a) * r;
    const y = heightAt(x, z);
    if (y < RESERVOIR.level + 0.1) continue;
    b.cylAt(0.25 + rng() * 0.2, 0.35 + rng() * 0.2, 0.5, 7, x, y + 0.15, z, C('#8a7a66'));
    ctx.colliders.addCircle(x, z, 0.35);
  }
  // rusted car
  {
    const f = frameAt(T.x + 2, T.z + 2, 1.1);
    b.boxAt(1.8, 0.6, 4.2, 0, 0.45, 0, PAL.rust, 0, 0, 0.08, f.m);
    b.boxAt(1.6, 0.6, 1.9, 0, 1.0, -0.2, PAL.rust.clone().multiplyScalar(0.8), 0, 0, 0.08, f.m);
    b.boxAt(1.5, 0.4, 1.8, 0, 1.02, -0.2, PAL.black, 0, 0, 0.08, f.m);
    ctx.box(f, 0, 0, 0.95, 2.15, 0, -1, 1.4, { walk: false });
  }
  // fence posts & cemetery
  for (let i = 0; i < 14; i++) {
    const x = T.x - 26 + i * 2.2, z = T.z + 20 + Math.sin(i) * 0.5;
    const y = heightAt(x, z);
    if (rng() < 0.25) continue;
    b.boxAt(0.12, 1.0, 0.12, x, y + 0.4, z, C('#7a6a58'), 0, rng() * 0.2, rng() * 0.2);
  }
  for (let i = 0; i < 9; i++) {
    const x = T.x - 22 + (i % 3) * 2.2 + rng() * 0.5, z = T.z + 23 + Math.floor(i / 3) * 1.8;
    const y = heightAt(x, z);
    b.boxAt(0.5, 0.7, 0.12, x, y + 0.3, z, PAL.stone.clone().lerp(PAL.white, 0.3), rng() * 0.2, 0, (rng() - 0.5) * 0.3);
  }
  ctx.addMesh(b);
  ctx.interact('cemetery', V(T.x - 20, heightAt(T.x - 20, T.z + 24) + 0.5, T.z + 24), { label: 'Read the headstones', radius: 3 });
  // wooden sign
  const sf = frameAt(T.x - 30, T.z - 20, 0.9);
  const sb = new GeoBuilder();
  sb.boxAt(0.12, 1.6, 0.12, -0.8, 0.8, 0, PAL.plankDark, 0, 0, 0, sf.m);
  sb.boxAt(0.12, 1.6, 0.12, 0.8, 0.8, 0, PAL.plankDark, 0, 0, 0, sf.m);
  ctx.addMesh(sb);
  const tex = textTexture([{ t: 'SITE OF OLD ORRIN', size: 40 }, { t: 'POP. 212 · FLOODED 1958', size: 26 }], { w: 512, h: 200, bg: '#6a4a2c', fg: '#e8d8b0', border: '#e8d8b0' });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.7), new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide }));
  sign.position.copy(sf.toWorld(0, 1.3, 0.07));
  sign.rotation.y = sf.rot;
  ctx.root.add(sign);

  // church steeple in the water
  const S = POI.steeple;
  const base = heightAt(S.x, S.z);
  const f = frameAt(S.x, S.z, 0.3, base);
  const st = new GeoBuilder();
  const topY = RESERVOIR.level + 4 - base;
  const wc = C('#d8d0bc'), wcd = C('#a8a090');
  st.boxAt(4.4, topY, 4.4, 0, topY / 2, 0, wcd, 0, 0, 0, f.m);
  st.boxAt(3.6, 3.2, 3.6, 0, topY + 1.6, 0, wc, 0, 0, 0, f.m);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    st.boxAt(1.4, 1.8, 0.1, Math.sin(a) * 1.82, topY + 1.8, Math.cos(a) * 1.82, PAL.black, a, 0, 0, f.m);
  }
  st.cylAt(0.4, 0.55, 0.6, 10, 0, topY + 1.6, 0, C('#6a5a3a'), 0, 0, 0, f.m);
  // spire
  const sp = new THREE.ConeGeometry(2.7, 6.5, 4, 1);
  st.addGeometry(sp, mat4(0, topY + 3.2 + 3.25, 0, Math.PI / 4), C('#4a4a50'));
  st.beam(f.toWorld(0, topY + 9.6, 0), f.toWorld(0, topY + 11, 0), 0.08, PAL.black);
  st.beam(f.toWorld(-0.4, topY + 10.5, 0), f.toWorld(0.4, topY + 10.5, 0), 0.08, PAL.black);
  ctx.addMesh(st);
  ctx.colliders.addCircle(S.x, S.z, 3.1);
}

// ------------------------------------------------------------------ MINE
function buildMine(ctx) {
  const M = MINE.mouth;
  const fy = POI.mine.floor;
  const f = frameAt(M.x, M.z, 0, fy);
  const rng = ctx.rng;
  const b = new GeoBuilder();
  const L = MINE.length, w = MINE.width, h = MINE.height;
  const rock = C('#5a5650'), rock2 = C('#46423e'), timber = C('#6a4c34');
  // tunnel shell
  for (let z = 0; z > -L; z -= 1.0) {
    const j = () => (rng() - 0.5) * 0.25;
    b.boxAt(0.6, h + 0.8, 1.05, -w / 2 - 0.3 + j() * 0.3, h / 2, z - 0.5, rng() < 0.5 ? rock : rock2, j() * 0.2, 0, j() * 0.1, f.m);
    b.boxAt(0.6, h + 0.8, 1.05, w / 2 + 0.3 + j() * 0.3, h / 2, z - 0.5, rng() < 0.5 ? rock : rock2, j() * 0.2, 0, j() * 0.1, f.m);
    b.boxAt(w + 1.4, 0.6, 1.05, 0, h + 0.3 + j() * 0.2, z - 0.5, rng() < 0.5 ? rock2 : rock, 0, j() * 0.1, j() * 0.1, f.m);
    b.boxAt(w + 0.2, 0.2, 1.05, 0, -0.1, z - 0.5, C('#4a4036'), 0, 0, 0, f.m);
  }
  // timber sets
  for (let z = -0.4; z > -L; z -= 3) {
    b.boxAt(0.22, h, 0.22, -w / 2 + 0.2, h / 2, z, timber, 0, 0, 0, f.m);
    b.boxAt(0.22, h, 0.22, w / 2 - 0.2, h / 2, z, timber, 0, 0, 0, f.m);
    b.boxAt(w, 0.25, 0.26, 0, h - 0.12, z, timber, 0, 0, 0, f.m);
  }
  // rails
  for (const s of [-0.45, 0.45]) b.boxAt(0.06, 0.08, L + 6, s, 0.04, -L / 2 + 3, PAL.rust, 0, 0, 0, f.m);
  for (let z = 5; z > -L; z -= 0.7) b.boxAt(1.3, 0.06, 0.18, 0, 0.0, z, timber.clone().multiplyScalar(0.7), 0, 0, 0, f.m);
  // portal
  b.boxAt(0.4, h + 0.6, 0.4, -w / 2 - 0.1, (h + 0.6) / 2, 0.2, timber, 0, 0, 0, f.m);
  b.boxAt(0.4, h + 0.6, 0.4, w / 2 + 0.1, (h + 0.6) / 2, 0.2, timber, 0, 0, 0, f.m);
  b.boxAt(w + 1.6, 0.45, 0.45, 0, h + 0.6, 0.2, timber, 0, 0, 0.03, f.m);
  // rock face around the portal
  for (let i = 0; i < 26; i++) {
    const a = (i / 25) * Math.PI;
    const r = 3.2 + rng() * 1.6;
    const g = blobGeometry(1.3 + rng() * 0.9, 1, rng, 0.3, 0.8);
    b.addGeometry(g, mat4(Math.cos(a) * r, Math.sin(a) * r * 1.1 + 0.4, -0.4 - rng() * 0.8, rng() * 6), (x, y) => (y > 0.4 ? rock : rock2));
    g.dispose();
  }
  // boards across (partially broken)
  b.boxAt(w + 0.6, 0.22, 0.05, 0, 2.2, 0.45, PAL.plank, 0, 0, 0.12, f.m);
  b.boxAt(1.4, 0.22, 0.05, -0.9, 0.9, 0.45, PAL.plank, 0, 0, -0.25, f.m);
  // ore cart
  b.boxAt(1.0, 0.6, 1.4, 0, 0.6, 3.0, PAL.rust, 0, 0, 0, f.m);
  for (const [x, z] of [[-0.45, 2.6], [0.45, 2.6], [-0.45, 3.4], [0.45, 3.4]]) b.cylAt(0.15, 0.15, 0.08, 8, x, 0.15, z, PAL.black, 0, 0, Math.PI / 2, f.m);

  // ---- chamber (Daniel's den)
  const CL = MINE.chamber.len, CW = MINE.chamber.w, CH = MINE.chamber.h;
  const z0 = -L, z1 = -L - CL;
  for (let z = z0; z > z1; z -= 1.2) {
    for (const s of [-1, 1]) b.boxAt(0.8, CH + 1, 1.25, s * (CW / 2 + 0.4), CH / 2, z - 0.6, rng() < 0.5 ? rock : rock2, (rng() - 0.5) * 0.1, 0, 0, f.m);
  }
  for (let x = -CW / 2; x < CW / 2; x += 1.2) {
    b.boxAt(1.25, 0.8, CL + 0.5, x + 0.6, CH + 0.4 + (rng() - 0.5) * 0.3, (z0 + z1) / 2, rng() < 0.5 ? rock2 : rock, 0, 0, (rng() - 0.5) * 0.08, f.m);
    b.boxAt(1.25, CH + 1, 0.8, x + 0.6, CH / 2, z1 - 0.4, rng() < 0.5 ? rock : rock2, 0, 0, 0, f.m);
    if (Math.abs(x + 0.6) > w / 2 + 0.3) b.boxAt(1.25, CH + 1, 0.8, x + 0.6, CH / 2, z0 + 0.4, rock2, 0, 0, 0, f.m);
  }
  b.boxAt(w + 0.4, CH - h + 0.6, 0.8, 0, h + (CH - h) / 2 + 0.3, z0 + 0.4, rock, 0, 0, 0, f.m);
  // floor with shaft hole at far right: build floor tiles around it
  const shaft = { x: 3.2, z: z1 + 3.2, s: 1.6 };
  for (let x = -CW / 2; x < CW / 2; x += 1) for (let z = z0; z > z1; z -= 1) {
    const cx = x + 0.5, cz = z - 0.5;
    if (Math.abs(cx - shaft.x) < shaft.s && Math.abs(cz - shaft.z) < shaft.s) continue;
    b.boxAt(1.02, 0.2, 1.02, cx, -0.1, cz, C('#4a4036'), 0, 0, 0, f.m);
  }
  // shaft walls going down
  for (const [dx, dz, ww, dd] of [[-shaft.s, 0, 0.3, shaft.s * 2], [shaft.s, 0, 0.3, shaft.s * 2], [0, -shaft.s, shaft.s * 2, 0.3], [0, shaft.s, shaft.s * 2, 0.3]]) b.boxAt(ww, 30, dd, shaft.x + dx, -15, shaft.z + dz, rock2, 0, 0, 0, f.m);
  b.boxAt(shaft.s * 2, 0.2, shaft.s * 2, shaft.x, -30, shaft.z, PAL.black, 0, 0, 0, f.m);
  // headframe + rope + railing
  for (const [dx, dz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) b.boxAt(0.2, 2.8, 0.2, shaft.x + dx, 1.4, shaft.z + dz, timber, 0, 0, 0, f.m);
  b.boxAt(3.2, 0.22, 0.22, shaft.x, 2.8, shaft.z, timber, 0, 0, 0, f.m);
  b.cylAt(0.2, 0.2, 0.5, 10, shaft.x, 2.6, shaft.z, PAL.rust, 0, 0, Math.PI / 2, f.m);
  b.beam(f.toWorld(shaft.x + 0.1, 2.5, shaft.z), f.toWorld(shaft.x + 0.1, -18, shaft.z), 0.035, PAL.rope);
  for (const s of [-1, 1]) {
    b.boxAt(3.2, 0.08, 0.08, shaft.x, 1.0, shaft.z + s * 1.5, timber, 0, 0, 0, f.m);
    b.boxAt(0.08, 0.08, 3.2, shaft.x + s * 1.5, 1.0, shaft.z, timber, 0, 0, 0, f.m);
  }
  // den furniture: cot, table, chair, shelves of tapes, rig
  b.boxAt(0.9, 0.35, 2.0, -CW / 2 + 1.2, 0.35, z0 - 4, timber, 0, 0, 0, f.m);
  b.boxAt(0.85, 0.12, 1.9, -CW / 2 + 1.2, 0.58, z0 - 4, C('#5a5a48'), 0, 0, 0, f.m);
  b.boxAt(0.9, 0.08, 1.2, -CW / 2 + 1.2, 0.66, z0 - 4.3, C('#6a3a2a'), 0, 0, 0, f.m);
  b.boxAt(1.6, 0.06, 0.8, -1.0, 0.8, z0 - 9, PAL.plank, 0, 0, 0, f.m);
  for (const [x, z] of [[-1.7, -9.3], [-0.3, -9.3], [-1.7, -8.7], [-0.3, -8.7]]) b.boxAt(0.06, 0.8, 0.06, x, 0.4, z0 + z + 0, timber, 0, 0, 0, f.m);
  // tape deck + transmitter + car batteries
  b.boxAt(0.5, 0.15, 0.3, -1.2, 0.9, z0 - 9.05, C('#3a3a3a'), 0, 0, 0, f.m);
  b.boxAt(0.18, 0.02, 0.1, -1.25, 0.98, z0 - 9.05, C('#888'), 0, 0, 0, f.m);
  b.boxAt(0.4, 0.25, 0.3, -0.5, 0.95, z0 - 9.1, PAL.metal, 0, 0, 0, f.m);
  for (let i = 0; i < 3; i++) b.boxAt(0.3, 0.25, 0.2, -1.6 + i * 0.35, 0.12, z0 - 9.5, C('#2a2a2a'), 0, 0, 0, f.m);
  b.beam(f.toWorld(-0.5, 1.05, z0 - 9.1), f.toWorld(-0.3, CH + 0.2, z0 - 9.6), 0.03, PAL.black); // antenna lead up the rock
  // shelves of tapes
  for (let s = 0; s < 4; s++) {
    b.boxAt(2.0, 0.04, 0.35, -CW / 2 + 1.3, 0.5 + s * 0.45, z0 - 12, PAL.plank, 0, 0, 0, f.m);
    for (let k = 0; k < 14; k++) b.boxAt(0.1, 0.07, 0.07, -CW / 2 + 0.45 + k * 0.13, 0.56 + s * 0.45, z0 - 12, k % 4 ? C('#2a2a2a') : C('#c8c0a8'), 0, 0, 0, f.m);
  }
  // the chair with the figure (abstracted, wrapped in a wool coat)
  const chM = new THREE.Matrix4().compose(V(0.2, 0, z0 - 9.0), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), 0.4), V(1, 1, 1)).premultiply(f.m);
  b.boxAt(0.5, 0.05, 0.5, 0, 0.45, 0, timber, 0, 0, 0, chM);
  for (const [a, c] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]) b.boxAt(0.04, 0.45, 0.04, a, 0.22, c, timber, 0, 0, 0, chM);
  b.boxAt(0.5, 0.6, 0.04, 0, 0.75, 0.23, timber, 0, 0, 0, chM);
  const coat = C('#3e3a30');
  b.addGeometry(blobGeometry(0.32, 1, rng, 0.15, 1.4), mat4(0, 0.85, 0.05).premultiply(chM), coat);
  b.addGeometry(blobGeometry(0.16, 1, rng, 0.1, 1.1), mat4(0.05, 1.25, -0.08, 0, 1, 1, 1, 0.5, 0.2).premultiply(chM), C('#2a2620'));
  b.boxAt(0.36, 0.04, 0.36, 0.05, 1.37, -0.1, C('#3a3226'), 0, 0.5, 0.2, chM); // hat brim
  ctx.addMesh(b, { cast: true });

  // drawings on the wall
  const drawTex = lilyDrawingTexture();
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.32), new THREE.MeshLambertMaterial({ map: drawTex, side: THREE.DoubleSide }));
    m.position.copy(f.toWorld(CW / 2 - 0.05, 1.2 + (i % 2) * 0.5, z0 - 3 - i * 0.7));
    m.rotation.y = -Math.PI / 2;
    m.rotation.z = (rng() - 0.5) * 0.2;
    ctx.root.add(m);
  }
  // mine sign
  const tex = textTexture([{ t: 'KESTREL MINE', size: 50 }, { t: 'DANGER · KEEP OUT', size: 34 }], { w: 512, h: 200, bg: '#d8c8a0', fg: '#8a1a14', border: '#8a1a14' });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.55), new THREE.MeshLambertMaterial({ map: tex }));
  sign.position.copy(f.toWorld(0, h + 1.1, 0.46));
  sign.rotation.z = -0.05;
  ctx.root.add(sign);

  // lanterns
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
  lantern('lantern_den', -0.7, 0.84, z0 - 8.8);

  // June's radio at the shaft edge
  const jr = new GeoBuilder();
  jr.boxAt(0.08, 0.2, 0.05, 0, 0.1, 0, PAL.black, 0, 0, 1.4);
  const jrm = new THREE.Mesh(jr.build(), ctx.mat);
  jrm.position.copy(f.toWorld(shaft.x - 1.9, 0.05, shaft.z + 1.2));
  ctx.root.add(jrm);
  ctx.dynamic.june_radio = jrm;

  // colliders
  ctx.box(f, shaft.x, shaft.z, 1.6, 1.6, 0, -40, 1.1, { walk: false, id: 'shaft' });
  ctx.box(f, -CW / 2 + 1.2, z0 - 4, 0.5, 1.0, 0, -1, 0.7, { walk: false });
  ctx.box(f, -1.0, z0 - 9, 0.85, 0.45, 0, -1, 1.0, { walk: false });
  ctx.box(f, 0.2, z0 - 9.0, 0.32, 0.32, 0, -1, 1.4, { walk: false });
  ctx.box(f, -CW / 2 + 1.3, z0 - 12, 1.0, 0.2, 0, -1, 2.3, { walk: false });
  ctx.box(f, 0, 3.0, 0.55, 0.75, 0, -1, 1.0, { walk: false });
  ctx.box(f, -w / 2 - 0.4, 0.3, 0.3, 0.3, 0, -1, 4, { walk: false });
  ctx.box(f, w / 2 + 0.4, 0.3, 0.3, 0.3, 0, -1, 4, { walk: false });

  ctx.interact('mine_entrance', f.toWorld(0, 1.2, 1.5), { label: 'Examine', radius: 2.5, report: true });
  ctx.interact('final_tape', f.toWorld(-1.2, 1.0, z0 - 9.05), { label: 'Play the tape', radius: 1.7 });
  ctx.interact('daniel', f.toWorld(0.2, 1.1, z0 - 9.0), { label: 'Look closer', radius: 1.6 });
  ctx.interact('drawings', f.toWorld(CW / 2 - 0.4, 1.4, z0 - 4.6), { label: 'Look at the drawings', radius: 2.0 });
  ctx.interact('shaft', f.toWorld(shaft.x - 1.7, 1.0, shaft.z + 1.0), { label: 'Look down the shaft', radius: 2.2 });
  ctx.interact('tape_shelf', f.toWorld(-CW / 2 + 1.3, 1.2, z0 - 11.7), { label: 'Look at the tapes', radius: 1.8 });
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

function lilyDrawingTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 192;
  const x = c.getContext('2d');
  x.fillStyle = '#efe6d0'; x.fillRect(0, 0, 256, 192);
  x.lineWidth = 4; x.lineCap = 'round';
  x.strokeStyle = '#3a7a3a';
  for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(20 + i * 48, 170); x.lineTo(40 + i * 48, 90); x.lineTo(60 + i * 48, 170); x.stroke(); }
  x.strokeStyle = '#d8a020'; x.beginPath(); x.arc(210, 40, 18, 0, 6.28); x.stroke();
  x.strokeStyle = '#2a2a2a'; x.beginPath(); x.moveTo(100, 170); x.lineTo(100, 120); x.moveTo(100, 130); x.lineTo(85, 150); x.moveTo(100, 130); x.lineTo(115, 150); x.stroke();
  x.beginPath(); x.arc(100, 110, 9, 0, 6.28); x.stroke();
  x.beginPath(); x.moveTo(140, 170); x.lineTo(140, 140); x.stroke(); x.beginPath(); x.arc(140, 133, 6, 0, 6.28); x.stroke();
  x.fillStyle = '#5a3a8a'; x.font = '18px "Special Elite", monospace'; x.fillText('ME + DAD', 60, 30);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ------------------------------------------------------------------ SIGNS, POLES, GATE, OVERLOOK, TOWER
function signPost(ctx, x, z, ry, lines, w = 1.5) {
  const f = frameAt(x, z, ry);
  const b = new GeoBuilder();
  b.boxAt(0.14, 2.0, 0.14, 0, 1.0, 0, PAL.plankDark, 0, 0, 0, f.m);
  ctx.addMesh(b);
  lines.forEach((l, i) => {
    const tex = textTexture([l], { w: 512, h: 96, bg: '#6a4628', fg: '#efdfb4', size: 44 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, 0.05), [null, null, null, null, new THREE.MeshLambertMaterial({ map: tex }), new THREE.MeshLambertMaterial({ map: tex })].map((mm) => mm || new THREE.MeshLambertMaterial({ color: '#5a3a20' })));
    m.position.copy(f.toWorld(0, 1.75 - i * 0.34, 0.1));
    m.rotation.y = f.rot + (i % 2 ? 0.05 : -0.04);
    m.castShadow = true;
    ctx.root.add(m);
  });
  ctx.colliders.addCircle(x, z, 0.15);
}

function buildSigns(ctx) {
  const c = POI.cabin;
  signPost(ctx, c.x + 9, c.z + 3, -0.6, ['◄ BIRCH RIDGE  ½ mi', 'MIRROR LAKE  ¾ mi ►', 'ORRIN RES.  1¼ mi ►']);
  signPost(ctx, -46, 28, 0.3, ['◄ KESTREL CABIN', 'LAKESHORE TRAIL ►']);
  signPost(ctx, 44, -128, -0.2, ['GUARD STATION ►', '◄ MIRROR LAKE']);
  signPost(ctx, 300, -175, 0.4, ['◄ OLD MINE ROAD', 'RELAY C ►']);
  signPost(ctx, 156, 282, 0.1, ['◄ OLD ORRIN', 'ORRIN DAM ►']);
  signPost(ctx, -336, 40, 0.9, ['RIDGE TRAIL ►', 'MINE (CLOSED)']);
  signPost(ctx, -150, -378, 0, ['◄ KESTREL MINE', 'NO ENTRY']);
}

function buildPoles(ctx) {
  // telephone poles along the road with sagging wire
  const road = catmull(PATHS[0].pts, 3);
  const b = new GeoBuilder();
  const poles = [];
  let acc = 0;
  for (let i = 1; i < road.length; i++) {
    acc += Math.hypot(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1]);
    if (acc > 38) {
      acc = 0;
      const [x, z] = road[i];
      const [x0, z0] = road[i - 1];
      const dx = x - x0, dz = z - z0, l = Math.hypot(dx, dz);
      const px = x + (-dz / l) * 4.5, pz = z + (dx / l) * 4.5;
      const y = heightAt(px, pz);
      b.cylAt(0.13, 0.17, 8, 6, px, y + 4, pz, C('#5a4636'));
      b.boxAt(1.6, 0.12, 0.12, px, y + 7.5, pz, C('#5a4636'), Math.atan2(dx, dz) + Math.PI / 2);
      poles.push(V(px, y + 7.6, pz));
      ctx.colliders.addCircle(px, pz, 0.2);
    }
  }
  for (let i = 0; i < poles.length - 1; i++) {
    const a = poles[i], c = poles[i + 1];
    const n = 8;
    let prev = a;
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const p = a.clone().lerp(c, t);
      p.y -= Math.sin(t * Math.PI) * 0.9;
      b.beam(prev, p, 0.025, PAL.black, null, 3);
      prev = p;
    }
  }
  ctx.addMesh(b, { cast: false });
}

function buildRoadGate(ctx) {
  const P = POI.trailhead;
  const f = frameAt(P.x - 18, P.z + 20, 0.75);
  const b = new GeoBuilder();
  b.boxAt(0.25, 1.2, 0.25, -3, 0.6, 0, PAL.metal, 0, 0, 0, f.m);
  b.boxAt(0.25, 1.2, 0.25, 3, 0.6, 0, PAL.metal, 0, 0, 0, f.m);
  b.boxAt(6.2, 0.12, 0.12, 0, 1.0, 0, C('#c8b030'), 0, 0, 0, f.m);
  for (let i = 0; i < 6; i++) b.boxAt(0.4, 0.13, 0.13, -2.5 + i, 1.0, 0.01, i % 2 ? PAL.black : C('#c8b030'), 0, 0, 0, f.m);
  // washed-out road debris
  for (let i = 0; i < 6; i++) b.beam(f.toWorld(-4 + i * 1.6, 0.3, 3 + (i % 2)), f.toWorld(-3 + i * 1.6, 0.4, 6 + (i % 3)), 0.5, PAL.log, null, 7);
  ctx.addMesh(b);
  const tex = textTexture([{ t: 'ROAD CLOSED', size: 52 }, { t: 'WASHOUT AHEAD', size: 30 }], { w: 512, h: 200, bg: '#e8e0c8', fg: '#1a1a1a', border: '#d0302a' });
  const s = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.55), new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide }));
  s.position.copy(f.toWorld(0, 1.5, 0));
  s.rotation.y = f.rot;
  ctx.root.add(s);
  ctx.box(f, 0, 0, 3.2, 0.2, 0, -1, 1.2, { walk: false });
  ctx.interact('road_gate', f.toWorld(0, 1.2, -0.8), { label: 'Read sign', radius: 2.5, report: true });
  // kiosk board
  const kf = frameAt(P.x + 6, P.z - 4, 0.75 + Math.PI);
  const k = new GeoBuilder();
  k.boxAt(0.2, 2.6, 0.2, -1.2, 1.3, 0, PAL.log, 0, 0, 0, kf.m);
  k.boxAt(0.2, 2.6, 0.2, 1.2, 1.3, 0, PAL.log, 0, 0, 0, kf.m);
  k.boxAt(2.9, 0.12, 1.0, 0, 2.65, 0, PAL.roof, 0, 0.25, 0, kf.m);
  ctx.addMesh(k);
  const kt = textTexture([{ t: 'KESTREL BASIN', size: 54 }, { t: 'WILDERNESS AREA', size: 34 }, { t: 'Pack it in · Pack it out', size: 22 }], { w: 512, h: 300, bg: '#5a3a22', fg: '#efdfb4', border: '#efdfb4' });
  const km = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.3), new THREE.MeshLambertMaterial({ map: kt, side: THREE.DoubleSide }));
  km.position.copy(kf.toWorld(0, 1.6, 0.02));
  km.rotation.y = kf.rot;
  ctx.root.add(km);
  ctx.box(kf, 0, 0, 1.3, 0.15, 0, -1, 2.6, { walk: false });
}

function buildOverlook(ctx) {
  const P = POI.overlook;
  const ry = Math.atan2(POI.steeple.x - P.x, POI.steeple.z - P.z);
  const f = frameAt(P.x, P.z, ry, P.y);
  const b = new GeoBuilder();
  b.boxAt(1.8, 0.08, 0.4, 0, 0.45, -1, PAL.plank, 0, 0, 0, f.m);
  b.boxAt(0.1, 0.45, 0.35, -0.8, 0.22, -1, PAL.plankDark, 0, 0, 0, f.m);
  b.boxAt(0.1, 0.45, 0.35, 0.8, 0.22, -1, PAL.plankDark, 0, 0, 0, f.m);
  // old coin viewer
  b.cylAt(0.08, 0.1, 1.1, 8, 0, 0.55, 1.4, PAL.metal, 0, 0, 0, f.m);
  b.boxAt(0.32, 0.26, 0.5, 0, 1.25, 1.4, C('#3a5a4a'), 0, -0.1, 0, f.m);
  b.cylAt(0.06, 0.06, 0.16, 8, -0.07, 1.3, 1.68, PAL.black, Math.PI / 2, 0, 0, f.m);
  b.cylAt(0.06, 0.06, 0.16, 8, 0.07, 1.3, 1.68, PAL.black, Math.PI / 2, 0, 0, f.m);
  ctx.addMesh(b);
  ctx.box(f, 0, -1, 0.9, 0.2, 0, -1, 0.5, { walk: false });
  ctx.colliders.addCircle(f.toWorld(0, 0, 1.4).x, f.toWorld(0, 0, 1.4).z, 0.25);
  ctx.interact('viewer', f.toWorld(0, 1.25, 1.1), { label: 'Look through the viewer', radius: 1.8 });
  POI.overlook.viewDir = ry;
}

function buildFarTower(ctx) {
  const x = TOWER_FAR.x, z = TOWER_FAR.z;
  const y = farHeight(x, z);
  const s = 2.2;
  const f = frameAt(x, z, 0.4, y - 1);
  const b = new GeoBuilder();
  const wood = C('#4a3a2e');
  const H = 14 * s;
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.beam(f.toWorld(dx * 3 * s, 0, dz * 3 * s), f.toWorld(dx * 1.6 * s, H, dz * 1.6 * s), 0.35 * s, wood, null, 4);
  for (let yy = 3 * s; yy < H; yy += 3.5 * s) {
    const r = 3 * s + ((1.6 - 3) * s * yy) / H;
    for (const [a, c] of [[[-1, -1], [1, 1]], [[1, -1], [-1, 1]]]) b.beam(f.toWorld(a[0] * r, yy, a[1] * r), f.toWorld(c[0] * r, yy + 3.5 * s, c[1] * r), 0.15 * s, wood, null, 4);
  }
  b.boxAt(4.4 * s, 0.4 * s, 4.4 * s, 0, H, 0, wood, 0, 0, 0, f.m);
  b.boxAt(4 * s, 1.2 * s, 4 * s, 0, H + 0.8 * s, 0, C('#6a5a48'), 0, 0, 0, f.m);
  b.boxAt(3.8 * s, 1.0 * s, 3.8 * s, 0, H + 1.9 * s, 0, C('#2a2a30'), 0, 0, 0, f.m);
  b.addGeometry(new THREE.ConeGeometry(3.5 * s, 1.6 * s, 4), mat4(0, H + 3.2 * s, 0, Math.PI / 4).premultiply(f.m), C('#3a3a3a'));
  ctx.addMesh(b, { cast: false });
  const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 0, 0) });
  const glow = new THREE.Mesh(new THREE.BoxGeometry(3.7 * s, 0.9 * s, 3.7 * s), glowMat);
  glow.position.copy(f.toWorld(0, H + 1.9 * s, 0));
  ctx.root.add(glow);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ color: new THREE.Color(0, 0, 0), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  sprite.scale.set(28, 28, 1);
  sprite.position.copy(glow.position);
  ctx.root.add(sprite);
  ctx.lights.push({ kind: 'tower', mat: glowMat, sprite });
  POI.towerFar = { x, z, y: glow.position.y };
}

function buildCarvedTree(ctx) {
  const P = POI.carvedTree;
  const y = heightAt(P.x, P.z);
  const b = new GeoBuilder();
  b.cylAt(0.28, 0.4, 7, 9, P.x, y + 3.5, P.z, C('#d8d2c2'));
  b.addGeometry(blobGeometry(2.4, 1, ctx.rng, 0.3, 0.85), mat4(P.x, y + 8, P.z), C('#d0b448'));
  b.addGeometry(blobGeometry(1.8, 1, ctx.rng, 0.3, 0.85), mat4(P.x + 1.2, y + 6.5, P.z + 0.6), C('#c4b040'));
  ctx.addMesh(b);
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#d8d2c2'; x.fillRect(0, 0, 128, 128);
  x.strokeStyle = '#3a3026'; x.lineWidth = 5; x.font = 'bold 30px serif'; x.fillStyle = '#3a3026';
  x.fillText('D.A.', 30, 42); x.fillText('+ L.A.', 18, 80); x.font = 'bold 22px serif'; x.fillText("'79", 46, 112);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const dir = Math.atan2(POI.repeaterA.x - P.x, POI.repeaterA.z - P.z) + Math.PI;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshLambertMaterial({ map: t, transparent: false }));
  m.position.set(P.x - Math.sin(dir) * 0.34, y + 1.5, P.z - Math.cos(dir) * 0.34);
  m.rotation.y = dir + Math.PI;
  ctx.root.add(m);
  ctx.colliders.addCircle(P.x, P.z, 0.42);
  ctx.interact('carved_tree', V(P.x - Math.sin(dir) * 0.6, y + 1.5, P.z - Math.cos(dir) * 0.6), { label: 'Look at the carving', radius: 2.0, report: true });
}

export { rockGeometry };
