// Hand-built structures and set dressing for the Kestrel Basin.
import * as THREE from 'three';
import { GeoBuilder, mat4, textTexture, blobGeometry } from '../engine/geo.js';
import { makeRng } from './noise.js';
import { POI, MINE, TOWER_FAR, LOOKOUT, RESERVOIR, CANYON, heightAt, farHeight, buildWorld, PATHS, catmull, creekSurfaceAt } from './layout.js';
import { rockGeometry } from './vegetation.js';
import { PAL, C, V, frameAt, signBoard, weatheredMaterial } from './propkit.js';
import { woodHeap, logRound, chips } from './firewood.js';
import { buildCabin } from './cabin.js';
import { buildDamHouse } from './interiors.js';
import { buildMine } from './mine.js';
import { buildCampfire } from './campfire.js';
import { buildPOIs } from './pois.js';
import { buildJune } from './june.js';

export function createProps(colliders, quality, farSample) {
  buildWorld();
  const rng = makeRng(99);
  const root = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const interactables = [];
  const dynamic = {};
  const lights = [];
  const anims = [];

  const ctx = {
    rng, root, mat, colliders, interactables, dynamic, lights, anims, farSample,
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
  buildPOIs(ctx);
  buildJune(ctx);
  return { group: root, interactables, dynamic, lights, anims };
}

// a fieldstone at world (x, z), half sunk where it lies
function stoneAt(b, rng, x, z, size, color, { sy = 0.7, sx = 1, sz = 1, y, ry = rng() * 6.28, sink = 0.3 } = {}) {
  const g = rockGeometry(rng, 1, false, 1);
  const gy = y ?? heightAt(x, z);
  b.addGeometry(g, mat4(x, gy - size * sy * sink, z, ry, size * sx, size * sy, size * sz), color);
  g.dispose();
}
// a square post standing in the ground at world (x, z), h above the ground, sunk 0.3 m
function post(b, x, z, h, w, color, { lean = 0, dir = 0 } = {}) {
  const g = heightAt(x, z);
  b.beam(V(x, g - 0.3, z), V(x + Math.cos(dir) * lean * h, g + h, z + Math.sin(dir) * lean * h), w, color, null, 4);
}

// a round log (bark furrows), axis along y, for the old structures
function barkCyl(r, len) {
  const g = new THREE.CylinderGeometry(r * 0.95, r, len, 8, Math.max(1, Math.round(len / 0.8)));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + 0.06 * Math.sin(a * 7 + y * 1.3) + 0.04 * Math.sin(y * 3.1 + a * 2); p.setXYZ(i, x * k, y, z * k); }
  g.computeVertexNormals();
  return g;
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
  const rng = makeRng(4417);
  const M = (x, yy, z, rx, ry, rz) => new THREE.Matrix4().compose(V(x, yy, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(1, 1, 1));
  // a loose heap of split firewood against the west wall, a few unsplit rounds waiting beside it
  const hc = cf.toWorld(-5.75, 0, -1.7);
  woodHeap(y, rng, hc.x, hc.z, heightAt, 1.05, 0.8, 95);
  ctx.colliders.addCircle(hc.x, hc.z, 0.95);
  for (let i = 0; i < 4; i++) {
    const p = cf.toWorld(-6.6 + (i % 2) * 0.5, 0, 0.2 + i * 0.32);
    const r = 0.13 + rng() * 0.05, g0 = minGround(p.x, p.z, r);
    // three stand on end, bedded on their lowest edge; the fourth lies on its side
    logRound(y, i === 3 ? M(p.x, g0 + r * 0.92, p.z, 0, rng() * 6, 0) : M(p.x, g0 + 0.2 - 0.025, p.z, -Math.PI / 2, rng() * 6, 0), rng, 0.4, r, 9);
  }
  // chopping block: a big weathered round, sunk a little into the ground, its top scored by old cuts
  const cb = cf.toWorld(-6, 0, 1.5), gy = minGround(cb.x, cb.z, 0.34) + 0.03;
  logRound(y, M(cb.x, gy + 0.2, cb.z, -Math.PI / 2, 0.3, 0), rng, 0.5, 0.34, 11);
  for (let i = 0; i < 7; i++) y.boxAt(0.16 + rng() * 0.12, 0.006, 0.008, cb.x + (rng() - 0.5) * 0.25, gy + 0.453, cb.z + (rng() - 0.5) * 0.25, C('#5a4028'), rng() * 3.14);
  POI.chop = { x: cb.x, z: cb.z, y: gy, top: gy + 0.45 };
  chips(y, rng, cb.x, cb.z, heightAt, 1.5, 70);
  ctx.colliders.addCircle(cb.x, cb.z, 0.4);
  // fire pit (lightable, with log benches): see campfire.js
  const fr = cf.toWorld(3.5, 0, 12), fy = heightAt(fr.x, fr.z);
  buildCampfire(ctx, fr.x, fr.z, Math.atan2(cf.z - fr.z, cf.x - fr.x));
  POI.firering = { x: fr.x, z: fr.z, y: fy };
  // outhouse: board-and-batten privy on stone piers (level on the slope), shed roof, crescent moon in the door
  buildOuthouse(ctx, y, cf.toWorld(-6, 0, -8), cf.rot, rng);
  ctx.addMesh(y);
}

// lowest ground under a disc (so a thing standing there touches the ground all round, sunk on the high side)
function minGround(x, z, r) {
  let g = heightAt(x, z);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; g = Math.min(g, heightAt(x + Math.cos(a) * r, z + Math.sin(a) * r)); }
  return g;
}

function buildOuthouse(ctx, b, at, rot, rng) {
  const W2 = 0.65, D2 = 0.65;
  const c = Math.cos(rot), s = Math.sin(rot), G = (lx, lz) => heightAt(at.x + lx * c + lz * s, at.z - lx * s + lz * c);
  const corners = [[-W2, -D2], [W2, -D2], [-W2, D2], [W2, D2]];
  const gs = corners.map(([x, z]) => G(x, z)), base = Math.min(Math.max(...gs) + 0.06, gs.reduce((a, v) => a + v, 0) / 4 + 0.12); // dug into the slope a little, on stones below
  const f = frameAt(at.x, at.z, rot, base);
  const stone = (i) => PAL.stone.clone().lerp(PAL.stoneDark, 0.3 + ((i * 0.37) % 1) * 0.5);
  // piers: flat stones stacked from below the ground up to the sill at each corner and mid-sides
  let n = 0;
  for (const [x, z] of [...corners, [0, -D2], [0, D2]]) {
    const g = G(x, z) - base;
    for (let yy = g - 0.12; yy < -0.02; yy += 0.11) b.boxAt(0.3 + (n % 3) * 0.04, Math.min(0.11, -0.02 - yy), 0.26, x, yy + Math.min(0.11, -0.02 - yy) / 2, z, stone(n++), (n * 0.7) % 1, 0, 0, f.m);
  }
  // sills and floor
  const sill = PAL.plankDark.clone().multiplyScalar(0.8);
  for (const z of [-D2, D2]) b.boxAt(W2 * 2 + 0.1, 0.12, 0.12, 0, 0.04, z, sill, 0, 0, 0, f.m);
  for (const x of [-W2, W2]) b.boxAt(0.12, 0.12, D2 * 2, x, 0.04, 0, sill, 0, 0, 0, f.m);
  b.boxAt(W2 * 2, 0.04, D2 * 2, 0, 0.12, 0, PAL.plankDark, 0, 0, 0, f.m);
  // walls: vertical boards with hairline gaps, weathered to different greys, battens over the joints
  const Hf = 2.2, Hb = 1.95, hAt = (z) => Hb + ((z + D2) / (2 * D2)) * (Hf - Hb);
  const board = (i) => C('#7a6a56').lerp(C('#8e8a80'), ((i * 0.618) % 1) * 0.7).multiplyScalar(0.8 + ((i * 0.31) % 1) * 0.25);
  let bi = 0;
  for (const sx of [-1, 1]) for (let z = -D2 + 0.07; z < D2; z += 0.145) { const h = hAt(z) - 0.1; b.boxAt(0.025, h, 0.14, sx * (W2 + 0.012), 0.1 + h / 2, z, board(bi++), 0, 0, 0, f.m); }
  for (let x = -W2 + 0.07; x < W2; x += 0.145) { const h = Hb - 0.1; b.boxAt(0.14, h, 0.025, x, 0.1 + h / 2, -(D2 + 0.012), board(bi++), 0, 0, 0, f.m); }
  // front: two narrow boards either side of the door, the door, a header board
  const dw = 0.78;
  for (const sx of [-1, 1]) b.boxAt(W2 - dw / 2, Hf - 0.1, 0.025, sx * (dw / 2 + (W2 - dw / 2) / 2), 0.1 + (Hf - 0.1) / 2, D2 + 0.012, board(bi++), 0, 0, 0, f.m);
  b.boxAt(dw, Hf - 1.95, 0.025, 0, 1.95 + (Hf - 1.95) / 2, D2 + 0.012, board(bi++), 0, 0, 0, f.m);
  const door = C('#6e5a44');
  for (let x = -dw / 2 + 0.065; x < dw / 2; x += 0.13) b.boxAt(0.125, 1.8, 0.03, x, 0.14 + 0.9, D2 + 0.03, door.clone().multiplyScalar(0.85 + ((x * 7.3) % 0.2)), 0, 0, 0, f.m);
  for (const yy of [0.35, 1.7]) b.boxAt(dw - 0.06, 0.1, 0.025, 0, yy, D2 + 0.055, door.clone().multiplyScalar(0.75), 0, 0, 0, f.m);
  const zb = Math.atan2(1.35, dw - 0.12);
  b.boxAt(Math.hypot(1.35, dw - 0.12), 0.09, 0.022, 0, 1.025, D2 + 0.055, door.clone().multiplyScalar(0.72), 0, 0, zb, f.m);
  // crescent moon: a dark disc with a board-coloured disc offset over it
  const moon = (r, ox, col, dz) => { for (let k = 0; k < 14; k++) { const a0 = (k / 14) * 6.283, a1 = ((k + 1) / 14) * 6.283; b.tri(f.toWorld(ox, 1.62, D2 + dz), f.toWorld(ox + Math.cos(a0) * r, 1.62 + Math.sin(a0) * r, D2 + dz), f.toWorld(ox + Math.cos(a1) * r, 1.62 + Math.sin(a1) * r, D2 + dz), col); } };
  moon(0.075, 0.02, C('#120e0c'), 0.047); moon(0.07, 0.055, door, 0.0475);
  b.cylAt(0.012, 0.012, 0.06, 6, 0.3, 1.0, D2 + 0.08, PAL.iron, Math.PI / 2, 0, 0, f.m); // latch peg
  for (const yy of [0.4, 1.65]) b.boxAt(0.2, 0.03, 0.012, -dw / 2 + 0.08, yy, D2 + 0.07, PAL.iron, 0, 0, 0, f.m); // strap hinges
  // shed roof: boards running front to back with tar paper and battens, overhanging all round
  const ang = Math.atan2(Hf - Hb, 2 * D2), mid = (Hf + Hb) / 2 + 0.08, len = (2 * D2 + 0.5) / Math.cos(ang);
  b.boxAt(W2 * 2 + 0.36, 0.04, len, 0, mid, 0.05, C('#3a3632'), 0, -ang, 0, f.m);
  for (let x = -W2 - 0.12; x <= W2 + 0.13; x += 0.28) b.boxAt(0.04, 0.03, len, x, mid + 0.035, 0.05, C('#2c2926'), 0, -ang, 0, f.m);
  b.boxAt(W2 * 2 + 0.38, 0.12, 0.03, 0, Hf + 0.02, D2 + 0.27, PAL.plankDark, 0, 0, 0, f.m); // fascia
  // a vent hole high in the side wall, a toilet-paper can on a nail, a worn path stone at the door
  b.boxAt(0.03, 0.12, 0.18, W2 + 0.03, Hb - 0.2, 0, C('#100c0a'), 0, 0, 0, f.m);
  const ps = f.toWorld(0, 0, D2 + 0.45);
  b.boxAt(0.5, 0.06, 0.35, ps.x, heightAt(ps.x, ps.z) + 0.01, ps.z, PAL.stone.clone().multiplyScalar(0.9), rot + 0.2, 0, 0);
  ctx.box(f, 0, 0, W2 + 0.05, D2 + 0.05, 0, -1.5, 2.4, { walk: false });
}

// ------------------------------------------------------------------ REPEATERS
// ---- relay pads: painted concrete. Top: the whole slab on one canvas (PW x PD metres), unique per relay.
function padTopTexture(k, PW, PD, PZ) {
  const PX = 160, W = Math.round(PW * PX), H = Math.round(PD * PX);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  let seed = 1000 + k.charCodeAt(0) * 97; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const U = (lx) => (lx + PW / 2) * PX, Vv = (lz) => (lz - PZ + PD / 2) * PX; // relay frame (lx, lz) -> canvas
  x.fillStyle = '#a4a097'; x.fillRect(0, 0, W, H);
  const blot = (cx, cy, rad, col, a) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad); g.addColorStop(0, col.replace('A', a)); g.addColorStop(1, col.replace('A', 0)); x.fillStyle = g; x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2); };
  for (let i = 0; i < 60; i++) blot(r() * W, r() * H, 30 + r() * 120, r() < 0.5 ? 'rgba(70,66,58,A)' : 'rgba(200,196,186,A)', 0.05 + r() * 0.08); // mottle
  for (let i = 0; i < 14000; i++) { const v = r(); x.fillStyle = v < 0.55 ? `rgba(70,66,58,${0.08 + r() * 0.18})` : `rgba(215,210,200,${0.06 + r() * 0.14})`; const s = 0.6 + r() * 1.4; x.fillRect(r() * W, r() * H, s, s); } // fine aggregate, low contrast
  // trowel arcs, faint
  x.strokeStyle = 'rgba(255,250,240,0.05)'; x.lineWidth = 6;
  for (let i = 0; i < 26; i++) { x.beginPath(); x.arc(r() * W, r() * H, 40 + r() * 80, r() * 6, r() * 6 + 1.2); x.stroke(); }
  // water stains: darker rings where puddles dried
  for (let i = 0; i < 7; i++) { const cx = r() * W, cy = r() * H, rr = 40 + r() * 90; blot(cx, cy, rr, 'rgba(80,78,70,A)', 0.18); x.strokeStyle = 'rgba(70,66,58,0.18)'; x.lineWidth = 2; x.beginPath(); x.ellipse(cx, cy, rr * 0.8, rr * 0.6, r() * 3, 0, 6.3); x.stroke(); }
  // cracks: wandering hairlines from the edges, one bigger settlement crack with a spalled lip
  const crack = (x0, y0, ang, len, wdt, a) => { x.strokeStyle = `rgba(40,36,32,${a})`; x.lineWidth = wdt; x.beginPath(); x.moveTo(x0, y0); let px = x0, py = y0; for (let s = 0; s < len; s += 8) { ang += (r() - 0.5) * 0.7; px += Math.cos(ang) * 8; py += Math.sin(ang) * 8; x.lineTo(px, py); if (r() < 0.06) crack(px, py, ang + (r() - 0.5) * 2, len * 0.3, wdt * 0.6, a * 0.8); } x.stroke(); };
  for (let i = 0; i < 7; i++) { const side = Math.floor(r() * 4); const x0 = side < 2 ? r() * W : side === 2 ? 0 : W, y0 = side === 0 ? 0 : side === 1 ? H : r() * H; crack(x0, y0, Math.atan2(H / 2 - y0, W / 2 - x0) + (r() - 0.5), 80 + r() * 220, 1.4, 0.55); }
  { const y0 = H * (0.3 + r() * 0.4); x.fillStyle = 'rgba(90,86,78,0.35)'; x.beginPath(); x.moveTo(0, y0 - 6); for (let s = 0; s <= W * 0.45; s += 12) x.lineTo(s, y0 + Math.sin(s * 0.05) * 10 - 7 - r() * 4); for (let s = W * 0.45; s >= 0; s -= 12) x.lineTo(s, y0 + Math.sin(s * 0.05) * 10 + 7 + r() * 4); x.fill(); crack(0, y0, 0, W * 0.5, 2.6, 0.75); }
  // chipped corners and edges: broken-away concrete showing coarse aggregate
  for (const [cx, cy] of [[0, 0], [W, 0], [0, H], [W, H]]) if (r() < 0.75) { x.fillStyle = 'rgba(110,104,94,0.9)'; x.beginPath(); x.moveTo(cx, cy); for (let a = 0; a < 7; a++) { const ang = (a / 6) * Math.PI / 2 + (cx ? Math.PI / 2 : 0) * (cy ? 1 : 0); x.lineTo(cx + (cx ? -1 : 1) * (12 + r() * 28) * Math.abs(Math.cos(ang)), cy + (cy ? -1 : 1) * (12 + r() * 28) * Math.abs(Math.sin(ang))); } x.fill(); }
  // rust runs: from the three tower legs and the cabinet's feet, downhill toward the front edge
  const rust = (lx, lz, len) => { const cx = U(lx), cy = Vv(lz); blot(cx, cy, 26, 'rgba(120,66,30,A)', 0.55); for (let i = 0; i < 4; i++) { const g = x.createLinearGradient(cx, cy, cx, cy + len); g.addColorStop(0, 'rgba(128,70,32,0.45)'); g.addColorStop(1, 'rgba(128,70,32,0)'); x.fillStyle = g; x.fillRect(cx - 10 + i * 6 + r() * 4, cy, 3 + r() * 4, len * (0.6 + r() * 0.5)); } };
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; rust(Math.cos(a) * 0.9, Math.sin(a) * 0.9, 70 + r() * 60); }
  rust(1.25, 0.45, 90); rust(1.95, 0.45, 70); rust(-1.5, -0.35, 50);
  // lichen and moss: orange-grey and green rosettes, thickest near the edges and in the shade behind the tower
  for (let i = 0; i < 46; i++) { // a colony: a loose cluster of tiny specks, denser in the middle
    const ex = r() < 0.6 ? (r() < 0.5 ? r() * 70 : W - r() * 70) : r() * W, ey = r() < 0.6 ? (r() < 0.5 ? r() * 80 : H - r() * 60) : r() * H;
    const lich = r() < 0.5, n = 30 + r() * 70, sp = 6 + r() * 16;
    for (let j = 0; j < n; j++) {
      const a = r() * 6.3, d = Math.pow(r(), 1.6) * sp;
      x.fillStyle = lich ? `rgba(${165 + r() * 40},${140 + r() * 30},${80 + r() * 30},${0.25 + r() * 0.35})` : `rgba(${70 + r() * 30},${100 + r() * 30},${50 + r() * 20},${0.25 + r() * 0.4})`;
      x.fillRect(ex + Math.cos(a) * d, ey + Math.sin(a) * d, 1 + r() * 2.2, 1 + r() * 2.2);
    }
  }
  // grime: a darker band all round the edge, and needles / leaf litter swept into the corners
  const e = x.createLinearGradient(0, 0, 0, 36); e.addColorStop(0, 'rgba(60,54,44,0.35)'); e.addColorStop(1, 'rgba(60,54,44,0)');
  x.fillStyle = e; x.fillRect(0, 0, W, 36); x.save(); x.translate(0, H); x.scale(1, -1); x.fillRect(0, 0, W, 36); x.restore();
  const e2 = x.createLinearGradient(0, 0, 36, 0); e2.addColorStop(0, 'rgba(60,54,44,0.35)'); e2.addColorStop(1, 'rgba(60,54,44,0)');
  x.fillStyle = e2; x.fillRect(0, 0, 36, H); x.save(); x.translate(W, 0); x.scale(-1, 1); x.fillRect(0, 0, 36, H); x.restore();
  for (let i = 0; i < 160; i++) { const cx = r() < 0.5 ? r() * 40 : W - r() * 40, cy = r() * H; x.strokeStyle = `rgba(${110 + r() * 40},${80 + r() * 20},${40 + r() * 20},0.7)`; x.lineWidth = 1.2; const a = r() * 6.3, l = 6 + r() * 10; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l); x.stroke(); }
  // a stencilled survey mark and a date scratched in when it was wet
  x.fillStyle = 'rgba(60,56,50,0.45)'; x.font = '600 22px "Josefin Sans", sans-serif'; x.fillText('USFS  BM 61', U(-2.2), Vv(1.75));
  x.fillStyle = 'rgba(70,64,56,0.4)'; x.font = '400 30px "Caveat", cursive'; x.fillText(k === 'B' ? 'D.A. + L.A. 77' : 'D.A. 6/76', U(0.9), Vv(-1.25));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
// sides: 1.5 m tiles of formwork-board concrete (horizontal seams, tie holes), dirt splashed up from the ground at the bottom
let padSide = null;
function padSideTexture() {
  if (padSide) return padSide;
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d');
  let seed = 4242; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  x.fillStyle = '#aaa69c'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 4000; i++) { x.fillStyle = r() < 0.5 ? `rgba(60,56,50,${0.1 + r() * 0.25})` : `rgba(220,214,204,${0.08 + r() * 0.2})`; x.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 2); }
  for (let y = 0; y < S; y += S / 5) { x.fillStyle = 'rgba(60,56,48,0.2)'; x.fillRect(0, y, S, 1.5); x.fillStyle = 'rgba(230,226,216,0.12)'; x.fillRect(0, y + 2, S, 1); for (let i = 0; i < S; i += 24 + r() * 30) { x.fillStyle = `rgba(80,74,64,${0.03 + r() * 0.06})`; x.fillRect(i, y, 12 + r() * 30, S / 5); } } // faint board marks
  for (const [cx, cy] of [[S * 0.25, S * 0.3], [S * 0.75, S * 0.3], [S * 0.25, S * 0.7], [S * 0.75, S * 0.7]]) { x.fillStyle = 'rgba(40,36,30,0.6)'; x.beginPath(); x.arc(cx, cy, 3, 0, 6.3); x.fill(); x.fillStyle = 'rgba(120,66,30,0.3)'; x.fillRect(cx - 1.5, cy, 3, 18 + r() * 14); } // tie holes, rusting
  for (let i = 0; i < 14; i++) { const cx = r() * S; const g = x.createLinearGradient(0, 0, 0, S * 0.8); g.addColorStop(0, 'rgba(50,46,40,0.25)'); g.addColorStop(1, 'rgba(50,46,40,0)'); x.fillStyle = g; x.fillRect(cx, 0, 3 + r() * 8, S * (0.3 + r() * 0.5)); } // streaks down from the top edge
  const d = x.createLinearGradient(0, S * 0.55, 0, S); d.addColorStop(0, 'rgba(80,66,46,0)'); d.addColorStop(1, 'rgba(80,66,46,0.55)'); x.fillStyle = d; x.fillRect(0, S * 0.55, S, S * 0.45); // dirt splash
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  padSide = t;
  return t;
}

function buildRepeater(ctx, k) {
  const rng = ctx.rng;
  const key = k === 'D' ? 'damHouse' : 'repeater' + k;
  const P = POI[key];
  let px = P.x, pz = P.z;
  if (k === 'D') { px += 4.5; pz -= 6; }
  const toTower = Math.atan2(TOWER_FAR.x - px, TOWER_FAR.z - pz);
  // the pad is poured level: its top just clears the highest ground under it, and on a slope its downhill face shows
  // as a deep concrete footing going into the ground (nothing floats)
  const cs = Math.cos(toTower), sn = Math.sin(toTower), G = (lx, lz) => heightAt(px + lx * cs + lz * sn, pz - lx * sn + lz * cs);
  // the pad is wide enough for everything that stands on it: tower, cabinet (and its door swinging open), battery box,
  // solar panel and sign (PW x PD, centred PZ forward of the tower)
  const PW = 5.0, PD = 3.6, PZ = 0.2;
  let gmax = -1e9, gmin = 1e9;
  for (let i = 0; i <= 6; i++) for (let j = 0; j <= 5; j++) { const g = G((i / 6 - 0.5) * PW, PZ + (j / 5 - 0.5) * PD); gmax = Math.max(gmax, g); gmin = Math.min(gmin, g); }
  const f = frameAt(px, pz, toTower, gmax - 0.17);
  const b = new GeoBuilder();
  const steel = C('#9a9c96'), steelD = C('#6e706a');
  const padBot = gmin - f.y - 0.3, padH = 0.25 - padBot;
  { // poured concrete with its own painted wear: the top (stains, cracks, rust runs, lichen) and the sides (formwork seams, dirt band)
    const top = padTopTexture(k, PW, PD, PZ), side = padSideTexture();
    const sx = side.clone(), sz = side.clone();
    for (const [t, w] of [[sx, PD], [sz, PW]]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(w / 1.5, padH / 1.5); t.offset.set(0, 1 - ((padH / 1.5) % 1)); t.needsUpdate = true; }
    const mx = new THREE.MeshLambertMaterial({ map: sx }), mz = new THREE.MeshLambertMaterial({ map: sz }), mt = new THREE.MeshLambertMaterial({ map: top });
    const pad = new THREE.Mesh(new THREE.BoxGeometry(PW, padH, PD), [mx, mx, new THREE.MeshBasicMaterial({ visible: false }), mx, mz, mz]);
    pad.matrixAutoUpdate = false;
    pad.matrix.makeTranslation(0, 0.25 - padH / 2, PZ).premultiply(f.m);
    pad.castShadow = true; pad.receiveShadow = true;
    ctx.root.add(pad);
    // the top as its own quad, UVs straight from the relay frame (canvas x = +x, canvas top = the back edge)
    const x0 = -PW / 2, x1 = PW / 2, z0 = PZ - PD / 2, z1 = PZ + PD / 2;
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute([x0, 0.25, z0, x0, 0.25, z1, x1, 0.25, z1, x1, 0.25, z0], 3));
    tg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 1, 1], 2));
    tg.setIndex([0, 1, 2, 0, 2, 3]);
    tg.computeVertexNormals();
    tg.applyMatrix4(f.m);
    const padTop = new THREE.Mesh(tg, mt);
    padTop.receiveShadow = true;
    ctx.root.add(padTop);
    ctx.box(f, 0, PZ, PW / 2, PD / 2, 0, padBot, 0.25); // you can walk onto it
  }
  // guy wires to three anchor blocks in the ground, turnbuckles at the bottom
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 3, ax = Math.cos(a) * 6.5, az = Math.sin(a) * 6.5, ag = G(ax, az) - f.y;
    b.boxAt(0.45, 0.5, 0.45, ax, ag - 0.12, az, PAL.concrete.clone().multiplyScalar(0.9), a, 0, 0, f.m);
    { const w = f.toWorld(ax, 0, az); ctx.colliders.addCircle(w.x, w.z, 0.3); }
    b.beam(f.toWorld(ax, ag + 0.13, az), f.toWorld(ax * 0.97, ag + 0.35, az * 0.97), 0.03, PAL.iron, null, 4);
    b.beam(f.toWorld(ax * 0.97, ag + 0.35, az * 0.97), f.toWorld(Math.cos(a) * 0.45, 9.25, Math.sin(a) * 0.45), 0.012, C('#7c7e78'), null, 3);
  }
  const H = 12, r0 = 0.9, r1 = 0.25;
  const legs = [0, 1, 2].map((i) => (i / 3) * Math.PI * 2);
  const at = (a, y) => { const r = r0 + (r1 - r0) * (y / H); return V(Math.cos(a) * r, y + 0.25, Math.sin(a) * r).applyMatrix4(f.m); };
  for (const a of legs) {
    b.beam(at(a, 0), at(a, H), 0.07, steel, null, 4);
    b.boxAt(0.26, 0.03, 0.26, Math.cos(a) * r0, 0.265, Math.sin(a) * r0, steelD, -a, 0, 0, f.m); // base plate
    for (const [u, v] of [[-0.09, -0.09], [0.09, -0.09], [-0.09, 0.09], [0.09, 0.09]]) b.cylAt(0.014, 0.014, 0.05, 6, Math.cos(a) * r0 + u, 0.29, Math.sin(a) * r0 + v, PAL.iron, 0, 0, 0, f.m); // anchor nuts
  }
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
  // the cabinet door is its own mesh on a hinge (it opens during the repair); behind it: a dark inside, a rack, the board
  const HX = 1.17, HY = 0.95, HZ = 0.495; // hinge line, in the relay's frame
  const db = new GeoBuilder();
  db.boxAt(0.86, 1.34, 0.02, 0.43, 0, 0, PAL.green.clone().multiplyScalar(0.85));
  db.boxAt(0.04, 0.16, 0.04, 0.73, 0.05, 0.015, PAL.metal);
  db.boxAt(0.5, 0.12, 0.02, 0.43, 0.5, 0.012, PAL.white);
  db.boxAt(0.86, 1.34, 0.004, 0.43, 0, -0.012, PAL.green.clone().multiplyScalar(0.55)); // inner face, darker
  db.boxAt(0.26, 0.15, 0.004, 0.43, 0.22, -0.016, C('#d8cca8')); // the maintenance tag inside the door
  for (let i = 0; i < 4; i++) db.boxAt(0.2, 0.005, 0.002, 0.43, 0.26 - i * 0.025, -0.0185, C('#5a5040'));
  b.boxAt(0.8, 1.26, 0.008, 1.6, 0.95, 0.479, C('#4a5048'), 0, 0, 0, f.m); // inside of the cabinet (grey-painted steel)
  for (const x of [1.36, 1.84]) b.boxAt(0.03, 1.1, 0.012, x, 0.95, 0.484, PAL.metal, 0, 0, 0, f.m); // rack rails
  b.boxAt(0.36, 0.1, 0.03, 1.6, 0.5, 0.488, C('#2e2e2a'), 0, 0, 0, f.m); // power supply
  b.boxAt(0.12, 0.04, 0.01, 1.48, 1.45, 0.488, C('#c8b878'), 0, 0, 0, f.m); // fuse strip
  const boardOld = new GeoBuilder(), boardNew = new GeoBuilder();
  boardOld.boxAt(0.34, 0.44, 0.012, 1.6, 1.0, 0.486, C('#6a5a3e'), 0, 0, 0, f.m);
  boardOld.boxAt(0.14, 0.3, 0.004, 1.71, 1.0, 0.4935, C('#120e0a'), 0, 0, 0, f.m); // scorched edge
  boardNew.boxAt(0.34, 0.44, 0.012, 1.6, 1.0, 0.486, C('#3f9a52'), 0, 0, 0, f.m);
  for (let i = 0; i < 6; i++) boardNew.boxAt(0.05, 0.03, 0.008, 1.5 + (i % 3) * 0.1, 0.9 + Math.floor(i / 3) * 0.16, 0.494, i % 2 ? C('#1a1a1a') : C('#c8a050'), 0, 0, 0, f.m); // chips
  const bOld = new THREE.Mesh(boardOld.build(), ctx.mat), bNew = new THREE.Mesh(boardNew.build(), ctx.mat);
  bNew.visible = false;
  ctx.root.add(bOld, bNew);
  // solar panel
  const sp = new THREE.Matrix4().compose(V(-1.6, 1.4, 0.3), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.75, 0, 0)), V(1, 1, 1)).premultiply(f.m);
  b.boxAt(1.4, 0.05, 1.0, 0, 0, 0, C('#1c2a44'), 0, 0, 0, sp);
  for (let i = 0; i < 4; i++) b.boxAt(0.02, 0.06, 1.0, -0.52 + i * 0.35, 0.002, 0, C('#a0a8b0'), 0, 0, 0, sp);
  b.beam(f.toWorld(-1.6, 0.25, 0.3), f.toWorld(-1.6, 1.3, 0.3), 0.06, steelD, null, 4);
  // battery box & cable
  b.boxAt(0.6, 0.4, 0.4, -1.5, 0.45, -0.6, C('#3a3a36'), 0, 0, 0, f.m);
  b.beam(f.toWorld(1.2, 0.5, 0.2), f.toWorld(0.6, 0.6, 0.1), 0.03, PAL.black, null, 4);
  b.beam(f.toWorld(0.6, 0.6, 0.1), f.toWorld(0.3, H - 1, 0.05), 0.03, PAL.black, null, 4);
  // ten years unattended: louvred vents, hinges and a padlocked hasp on the cabinet, a stencilled plate; grey conduit
  // from the cabinet down into the pad and up the tower leg with straps; a ground rod with its copper lead gone green;
  // a gravel apron round the pad with weeds and needles in it
  for (let i = 0; i < 5; i++) db.boxAt(0.4, 0.018, 0.03, 0.43, -0.5 + i * 0.05, 0.003, C('#3a4438'), 0, 0.4, 0);
  for (const y of [0.45, 1.45]) b.cylAt(0.018, 0.018, 0.1, 6, 1.17, y, 0.5, PAL.metal, 0, 0, 0, f.m);
  b.boxAt(0.05, 0.08, 0.03, 2.0, 1.12, 0.51, PAL.iron, 0, 0, 0, f.m); b.cylAt(0.025, 0.025, 0.03, 8, 2.0, 1.04, 0.53, C('#8a7a48'), Math.PI / 2, 0, 0, f.m);
  db.boxAt(0.22, 0.1, 0.005, 0.43, 0.3, 0.013, C('#c8b878'));
  const conduit = C('#8a8c86');
  b.beam(f.toWorld(1.4, 0.28, 0.2), f.toWorld(1.4, 0.32, 0.25), 0.05, conduit, null, 6);
  b.beam(f.toWorld(1.4, 0.3, 0.2), f.toWorld(0.95, 0.3, 0.05), 0.05, conduit, null, 6);
  b.beam(f.toWorld(0.95, 0.3, 0.05), f.toWorld(0.85, 3.0, 0.02), 0.045, conduit, null, 6);
  for (let y = 0.8; y < 3; y += 0.7) b.boxAt(0.08, 0.03, 0.08, 0.88, y, 0.03, PAL.metal, 0, 0, 0, f.m);
  { const gp = f.toWorld(-1.3, 0, PZ + PD / 2 + 0.25); const gy = heightAt(gp.x, gp.z); b.beam(V(gp.x, gy - 0.3, gp.z), V(gp.x, gy + 0.2, gp.z), 0.03, C('#8a6a3a'), null, 6); // ground rod just off the pad
    const edge = f.toWorld(-1.3, 0.27, PZ + PD / 2 - 0.02);
    b.beam(V(gp.x, gy + 0.15, gp.z), edge, 0.012, C('#5a8a6a'), null, 3);
    b.beam(edge, f.toWorld(-0.45, 0.27, 0.5), 0.012, C('#5a8a6a'), null, 3); }
  for (let i = 0; i < 46; i++) {
    const a = rng() * 6.28, r = 2.2 + rng() * 1.3, lx = Math.cos(a) * r * 1.2, lz = PZ + Math.sin(a) * r;
    if (Math.abs(lx) < PW / 2 + 0.1 && Math.abs(lz - PZ) < PD / 2 + 0.1) continue;
    const p = f.toWorld(lx, 0, lz);
    stoneAt(b, rng, p.x, p.z, 0.05 + rng() * 0.08, C('#8a867c').multiplyScalar(0.8 + rng() * 0.3), { sy: 0.5, sink: 0.4 });
  }
  const wmat = weatheredMaterial({ baseY: f.y + 0.25, streak: 0.7, rust: 0.6, moss: 0.5, grime: 0.7 });
  ctx.addMesh(b, { mat: wmat });
  const door = new THREE.Mesh(db.build(), wmat);
  door.castShadow = true; door.receiveShadow = true;
  door.matrixAutoUpdate = false;
  ctx.root.add(door);
  const hinge = new THREE.Matrix4().makeTranslation(HX, HY, HZ).premultiply(f.m), rot = new THREE.Matrix4();
  let ang = -1;
  const setDoor = (a) => { if (Math.abs(a - ang) < 1e-4) return; ang = a; door.matrix.multiplyMatrices(hinge, rot.makeRotationY(-a)); door.matrixWorldNeedsUpdate = true; };
  setDoor(0);
  // the story says how far along the repair is (see Story.relayVisual): door open, old or new board
  ctx.anims.push((dt, g) => {
    const v = g.story && g.story.relayVisual ? g.story.relayVisual(k) : null;
    const want = v && v.open ? 1.95 : 0;
    setDoor(ang + (want - ang) * Math.min(1, dt * (want ? 3.2 : 4.5)));
    if (v) { bNew.visible = v.newBoard; bOld.visible = !v.newBoard; }
  });
  // status lamp
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.2, 0.1) }));
  lamp.position.copy(f.toWorld(1.32, 1.69, 0.36)); // on the cabinet roof (the door opens)
  ctx.root.add(lamp);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 0, 0) }));
  beacon.position.copy(top.clone().add(V(0, 3.25, 0)));
  ctx.root.add(beacon);
  ctx.dynamic['lamp_' + k] = lamp;
  ctx.dynamic['beacon_' + k] = beacon;
  // sign
  const tex = textTexture([{ t: 'U.S. FOREST SERVICE', size: 30 }, { t: `KESTREL BASIN RELAY ${k}`, size: 40 }, { t: 'AUTHORIZED PERSONNEL ONLY', size: 22 }], { w: 512, h: 220, bg: '#3e5a40', fg: '#efe6c8', border: '#efe6c8' });
  signBoard(ctx.root, tex, f, -0.3, 0.95, 1.62, 0, 1.06, 0.46, { d: 0.04, edge: '#2c3a2c' });
  const sb = new GeoBuilder();
  { const gp = G(-0.3, 1.565) - f.y - 0.3; sb.boxAt(0.06, 0.95 - gp, 0.06, -0.3, (0.95 + gp) / 2, 1.565, PAL.plankDark, 0, 0, 0, f.m); } // post set into the ground
  ctx.addMesh(sb);
  ctx.box(f, 0, 0, 1.1, 1.1, 0, -1, 14, { walk: false });
  ctx.box(f, 1.6, 0.2, 0.45, 0.3, 0, -1, 1.7, { walk: false });
  ctx.box(f, -1.6, 0.3, 0.7, 0.5, 0, -1, 1.8, { walk: false });
  ctx.interact('repeater_' + k, f.toWorld(1.6, 1.1, 0.9), { label: 'Repair relay', radius: 2.0 });
  ctx.interact('relaybatt_' + k, f.toWorld(-1.5, 0.75, -0.6), { label: 'Battery bank', radius: 1.9, size: 0.15 });
  POI[key].relay = f.toWorld(1.6, 0, 1.4);
  POI[key].relayFrame = f;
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
  // fieldstone lower walls laid in courses, broken round-log walls above them (each course one log running as far as
  // it still stands), notched ends at the corners
  const walls = [[V(-W / 2, 0.3, -D / 2), V(W / 2, 0.3, -D / 2)], [V(W / 2, 0.3, -D / 2), V(W / 2, 0.3, D / 2)], [V(W / 2, 0.3, D / 2), V(-W / 2, 0.3, D / 2)], [V(-W / 2, 0.3, D / 2), V(-W / 2, 0.3, -D / 2)]];
  const fsc = () => PAL.stone.clone().lerp(PAL.stoneDark, rng() * 0.7).multiplyScalar(0.85 + rng() * 0.25);
  walls.forEach(([a, c], wi) => {
    const L = a.distanceTo(c);
    const dir = c.clone().sub(a).normalize();
    const ry = Math.atan2(-dir.z, dir.x);
    const hgt = (u) => (wi === 2 && u > 3 && u < 4.5 ? 0 : 0.6 + Math.abs(Math.sin(u * 1.3 + wi)) * (wi === 0 ? 2.2 : 1.2));
    // stone courses up to 0.9 m
    for (let y = 0, k = 0; y < 0.9; y += 0.3, k++) {
      for (let u = (k % 2) * 0.22; u < L; u += 0.44) {
        if (hgt(u) <= y) continue;
        const p = f.toWorld(0, 0, 0).set(0, 0, 0).copy(a).addScaledVector(dir, u + 0.2).applyMatrix4(f.m);
        stoneAt(b, rng, p.x, p.z, 0.25, fsc(), { y: p.y + y + 0.08, sy: 1.45, sx: 1.7, sz: 1.3, ry: f.rot + ry + (rng() - 0.5) * 0.15, sink: 0 });
      }
    }
    // log courses above: one log per course per standing stretch
    for (let y = 1.05, k = 0; y < 3.4; y += 0.3, k++) {
      let u0 = -1;
      for (let u = 0; u <= L + 0.01; u += 0.1) {
        const up = u < L && hgt(u) > y;
        if (up && u0 < 0) u0 = u;
        if (!up && u0 >= 0) {
          const ext = (u0 < 0.05 ? 0.25 : 0) + (u > L - 0.05 ? 0.25 : 0);
          const s0 = a.clone().addScaledVector(dir, u0 - (u0 < 0.05 ? 0.25 : 0)), s1 = a.clone().addScaledVector(dir, u + (u > L - 0.05 ? 0.25 : 0));
          void ext;
          const lc = PAL.log2.clone().lerp(C('#8a8070'), 0.35).multiplyScalar(0.75 + rng() * 0.35);
          b.addGeometry(barkCyl(0.13, s0.distanceTo(s1)), new THREE.Matrix4().compose(s0.clone().add(s1).multiplyScalar(0.5).applyMatrix4(f.m).add(V(0, y - 0.3 + (k % 2) * 0.02, 0)),
            new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), s1.clone().sub(s0).normalize().transformDirection(f.m)), V(1, 1, 1)), lc);
          u0 = -1;
        }
      }
    }
  });
  // the chimney still stands: fieldstone courses in running bond, tapering, a few stones gone from the top
  {
    const cx = -W / 2 + 0.6;
    for (let i = 0; i < 22; i++) {
      const wdt = i > 16 ? 0.75 : 1.1, y = 0.42 + i * 0.3;
      for (let j = 0; j < 4; j++) {
        if (i > 19 && rng() < 0.4) continue;
        const lx = cx - wdt / 2 + 0.2 + (j % 2) * (wdt - 0.4) + ((i % 2) - 0.5) * 0.08, lz = (j < 2 ? -0.32 : 0.32);
        const p = f.toWorld(lx, 0, lz);
        stoneAt(b, rng, p.x, p.z, 0.3, fsc(), { y: f.y + y, sy: 1.35, sx: 1.25, sz: 1.05, ry: f.rot + (rng() - 0.5) * 0.12, sink: 0 });
      }
    }
    b.boxAt(0.5, 0.5, 0.45, cx + 0.3, 0.7, 0, PAL.black, 0, 0, 0, f.m); // firebox mouth
  }
  // collapsed roof beams
  for (let i = 0; i < 6; i++) {
    const x = -W / 2 + 1.2 + i * 1.2;
    b.beam(f.toWorld(x, 0.4, -D / 2 + 0.3), f.toWorld(x + 0.3, 2.4 - (i % 3) * 0.6, D / 2 - 0.8), 0.18, PAL.log, null, 6);
  }
  { // a fallen section of roof: boards with rows of cedar shingles, some slipped, moss in the laps
    const rm = new THREE.Matrix4().compose(V(1.4, 1.0, 0.8), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, 0.2, 0.25, 'YXZ')), V(1, 1, 1)).premultiply(f.m);
    b.boxAt(4, 0.06, 3, 0, 0, 0, PAL.plankDark, 0, 0, 0, rm);
    for (let r = 0; r < 9; r++) for (let k = 0; k < 14; k++) {
      if (rng() < 0.12) continue;
      b.boxAt(0.27 + rng() * 0.06, 0.025, 0.42, -1.85 + k * 0.285, 0.05 + r * 0.004, -1.3 + r * 0.32 + (rng() - 0.5) * 0.04, C('#6a5444').lerp(C('#8a8070'), rng() * 0.6).multiplyScalar(0.8 + rng() * 0.3), (rng() - 0.5) * 0.08, 0.08, 0, rm);
    }
  }
  // rusty stove, bed frame, desk with logbook
  { // potbelly stove, toppled a little; the pipe fallen beside it
    const sm = new THREE.Matrix4().compose(V(-W / 2 + 1.6, 0.36, 1.4), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.2, 0.12)), V(1, 1, 1)).premultiply(f.m);
    b.cylAt(0.26, 0.3, 0.55, 12, 0, 0.38, 0, PAL.rust, 0, 0, 0, sm);
    b.cylAt(0.31, 0.31, 0.06, 12, 0, 0.66, 0, C('#4a2a1c'), 0, 0, 0, sm);
    b.cylAt(0.18, 0.2, 0.18, 10, 0, 0.78, 0, PAL.rust, 0, 0, 0, sm);
    for (let k = 0; k < 4; k++) b.beam(V(Math.cos(k * 1.57) * 0.22, 0.12, Math.sin(k * 1.57) * 0.22).applyMatrix4(sm), V(Math.cos(k * 1.57) * 0.28, -0.05, Math.sin(k * 1.57) * 0.28).applyMatrix4(sm), 0.04, PAL.iron, null, 4);
    b.beam(f.toWorld(-W / 2 + 1.9, 0.42, 1.0), f.toWorld(-W / 2 + 3.1, 0.38, 0.2), 0.12, C('#3a2a20'), null, 8);
  }
  { // iron bedstead with sagging springs
    const ir = C('#4a3226');
    for (const z of [-2.3, -1.5]) { b.beam(f.toWorld(1.6, 0.68, z), f.toWorld(3.4, 0.66, z), 0.04, ir, null, 6); }
    for (const x of [1.6, 3.4]) { b.beam(f.toWorld(x, 0.66, -2.3), f.toWorld(x, 0.66, -1.5), 0.04, ir, null, 6); for (const z of [-2.3, -1.5]) b.beam(f.toWorld(x, 0.33, z), f.toWorld(x, x < 2 ? 1.2 : 0.95, z), 0.04, ir, null, 6); }
    b.beam(f.toWorld(1.6, 1.15, -2.3), f.toWorld(1.6, 1.15, -1.5), 0.035, ir, null, 6);
    for (let i = 0; i < 9; i++) { const x = 1.75 + i * 0.19; b.beam(f.toWorld(x, 0.66, -2.28), f.toWorld(x, 0.6 - Math.sin(i / 8 * Math.PI) * 0.05, -1.9), 0.012, ir, null, 3); b.beam(f.toWorld(x, 0.6 - Math.sin(i / 8 * Math.PI) * 0.05, -1.9), f.toWorld(x, 0.66, -1.52), 0.012, ir, null, 3); }
  }
  b.boxAt(1.2, 0.06, 0.7, -0.6, 1.1, -2.2, PAL.plank, 0, 0, 0, f.m);
  for (const [x, z] of [[-1.15, -2.5], [-0.05, -2.5], [-1.15, -1.9], [-0.05, -1.9]]) b.boxAt(0.06, 0.75, 0.06, x, 0.72, z, PAL.plankDark, 0, 0, 0, f.m);
  b.boxAt(0.32, 0.05, 0.24, -0.6, 1.16, -2.15, C('#5a2a22'), 0.2, 0, 0, f.m); // logbook
  // sign post
  b.boxAt(0.12, 2.0, 0.12, 0, 1.0, D / 2 + 3, PAL.plankDark, 0, 0, 0, f.m);
  ctx.addMesh(b, { mat: weatheredMaterial({ baseY: P.y, streak: 0.55, rust: 0.5, moss: 0.55, grime: 0.7 }) });
  const tex = textTexture([{ t: 'KESTREL CREEK', size: 46 }, { t: 'GUARD STATION', size: 38 }, { t: 'EST. 1931', size: 24 }], { w: 512, h: 256, bg: '#5a3a24', fg: '#d8c8a0', border: '#d8c8a0' });
  signBoard(ctx.root, tex, f, 0, 1.8, D / 2 + 3.09, 0, 1.4, 0.7, { d: 0.05, rz: 0.06, back: true });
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
  // Left in a hurry, years ago: an A-frame tent fallen in at the back, its canvas sagging between the ridge and the
  // ground and torn at the door, a sleeping bag still inside; a ring of fire-blackened stones over ash and charred
  // ends; the cooler's lid knocked askew; a folding chair on its side; a shirt on a sagging line; a child's boot.
  const P = POI.campsite;
  const f = frameAt(P.x, P.z, 0.8, P.y);
  const b = new GeoBuilder();
  const rng = ctx.rng;
  const G = (lx, lz) => { const w = f.toWorld(lx, 0, lz); return heightAt(w.x, w.z) - f.y; };
  // ---- tent: two sagging canvas panels (grids) from the ridge to the ground, both sides drawn
  const canvas = PAL.canvas.clone().multiplyScalar(0.78), stain = C('#4a3424');
  const ridge = (t) => V(0, 1.1 + (0.38 - 1.1) * Math.pow(t, 1.4) - Math.sin(t * Math.PI) * 0.12, -1.0 + t * 2.2);
  for (const side of [-1, 1]) {
    const NU = 6, NV = 8, pts = [];
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
      const t = j / NV, u = i / NU, r = ridge(t);
      const gx = side * (1.0 + t * 0.15), gz = r.z + (side > 0 ? t * 0.15 : 0);
      const x = r.x + (gx - r.x) * u, z = r.z + (gz - r.z) * u;
      let y = r.y + (G(gx, gz) + 0.04 - r.y) * u - Math.sin(u * Math.PI) * (0.1 + t * 0.18); // the canvas sags between ridge and ground
      y = Math.max(y, G(x, z) + 0.03);
      pts.push(f.toWorld(x, y, z));
    }
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
      const a = pts[j * (NU + 1) + i], c = pts[j * (NU + 1) + i + 1], d = pts[(j + 1) * (NU + 1) + i + 1], e = pts[(j + 1) * (NU + 1) + i];
      const col = canvas.clone().lerp(stain, (i / NU) * 0.35 + (j / NV) * 0.1); // damp and dirt creep up from the ground edge
      b.quad(a, c, d, e, col); b.quad(a, e, d, c, col.clone().multiplyScalar(0.7));
    }
  }
  // torn door flap hanging from the front pole, the pole, guy lines to stakes
  b.tri(f.toWorld(0, 1.08, -1.02), f.toWorld(-0.55, 0.25, -1.25), f.toWorld(-0.1, 0.05, -1.3), canvas.clone().multiplyScalar(0.85));
  b.tri(f.toWorld(0, 1.08, -1.02), f.toWorld(-0.1, 0.05, -1.3), f.toWorld(-0.55, 0.25, -1.25), canvas.clone().multiplyScalar(0.6));
  b.beam(f.toWorld(0, G(0, -1.05), -1.05), f.toWorld(0, 1.12, -1.0), 0.03, PAL.metal, null, 6);
  for (const s of [-1, 1]) { const st = f.toWorld(s * 0.6, G(s * 0.6, -2.2) + 0.12, -2.2); b.beam(f.toWorld(0, 1.1, -1.0), st, 0.008, PAL.rope, null, 3); b.beam(st, st.clone().add(V(0, -0.3, 0)), 0.03, PAL.plankDark, null, 4); }
  // sleeping bag lump inside the door
  { const p = f.toWorld(0.1, G(0.1, 0.2) + 0.1, 0.2); b.addGeometry(blobGeometry(1, 1, rng, 0.08, 1), mat4(p.x, p.y, p.z, f.rot + 0.2, 0.3, 0.14, 0.85), C('#3e4a36')); }
  // ---- fire ring: blackened stones on a disc of ash, charred ends of wood
  const fx = 2.5, fz = 1;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * 6.28 + rng() * 0.2, p = f.toWorld(fx + Math.cos(a) * 0.7, 0, fz + Math.sin(a) * 0.7);
    stoneAt(b, rng, p.x, p.z, 0.2 + rng() * 0.07, PAL.stoneDark.clone().lerp(PAL.black, 0.2 + rng() * 0.35), { sy: 0.7, sink: 0.35 });
  }
  { const g = new THREE.CircleGeometry(0.62, 16); g.rotateX(-Math.PI / 2); const p = f.toWorld(fx, 0, fz); b.addGeometry(g, mat4(p.x, heightAt(p.x, p.z) + 0.03, p.z), C('#3a3632')); g.dispose(); }
  for (let i = 0; i < 4; i++) { const a = rng() * 6.28, p0 = f.toWorld(fx + Math.cos(a) * 0.1, 0, fz + Math.sin(a) * 0.1), p1 = f.toWorld(fx + Math.cos(a) * 0.5, 0, fz + Math.sin(a) * 0.5); p0.y = heightAt(p0.x, p0.z) + 0.06; p1.y = heightAt(p1.x, p1.z) + 0.07; b.beam(p0, p1, 0.07, C('#1e1a18'), null, 6); }
  // ---- cooler, lid knocked askew; folding chair on its side
  b.boxAt(0.6, 0.36, 0.38, 3.6, G(3.6, -0.6) + 0.18, -0.6, C('#3a5e78'), 0.4, 0, 0, f.m);
  b.boxAt(0.56, 0.02, 0.34, 3.6, G(3.6, -0.6) + 0.36, -0.6, PAL.white, 0.4, 0, 0, f.m);
  b.boxAt(0.62, 0.06, 0.4, 3.75, G(3.6, -0.6) + 0.4, -0.45, C('#e2ddd0'), 0.75, 0.15, 0.08, f.m);
  for (const s of [-1, 1]) b.boxAt(0.04, 0.06, 0.12, 3.6 + s * 0.31 * Math.cos(0.4), G(3.6, -0.6) + 0.3, -0.6 - s * 0.31 * Math.sin(0.4), PAL.black, 0.4, 0, 0, f.m);
  {
    const cm = new THREE.Matrix4().compose(V(1.9, G(1.9, 2.4) + 0.27, 2.4), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.6, 1.35)), V(1, 1, 1)).premultiply(f.m);
    const al = C('#a8aaa6'), web = [C('#3e6a48'), C('#d8d4c4')];
    for (const s of [-1, 1]) { b.beam(V(s * 0.25, -0.25, -0.25).applyMatrix4(cm), V(s * 0.25, -0.25, 0.25).applyMatrix4(cm), 0.025, al, null, 5); b.beam(V(s * 0.25, -0.25, -0.25).applyMatrix4(cm), V(s * 0.25, 0.3, -0.3).applyMatrix4(cm), 0.025, al, null, 5); }
    for (let i = 0; i < 5; i++) { b.boxAt(0.5, 0.012, 0.07, 0, -0.24, -0.2 + i * 0.1, web[i % 2], 0, 0, 0, cm); b.boxAt(0.5, 0.07, 0.012, 0, -0.15 + i * 0.1, -0.27, web[i % 2], 0, 0, 0, cm); }
  }
  // ---- the boot: a small yellow rubber boot on its side, rounded toe
  { const bm = new THREE.Matrix4().compose(V(-1.6, G(-1.6, 1.5) + 0.05, 1.5), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.3, 1.45)), V(1, 1, 1)).premultiply(f.m);
    b.cylAt(0.055, 0.06, 0.2, 10, 0, 0.1, 0, PAL.yellow, 0, 0, 0, bm); b.boxAt(0.1, 0.06, 0.16, 0, 0.03, 0.06, PAL.yellow, 0, 0, 0, bm); b.cylAt(0.05, 0.05, 0.1, 10, 0, 0.03, 0.14, PAL.yellow, Math.PI / 2, 0, 0, bm); b.cylAt(0.06, 0.06, 0.02, 10, 0, 0.2, 0, C('#3a3a36'), 0, 0, 0, bm); }
  // ---- rusted lantern, a tin cup, a frying pan in the grass
  b.cylAt(0.08, 0.1, 0.25, 8, 3.1, G(3.1, 1.8) + 0.08, 1.8, PAL.rust, 0, 0, 1.2, f.m);
  b.cylAt(0.04, 0.035, 0.08, 10, 2.9, G(2.9, 0.1) + 0.04, 0.1, C('#5a6a72'), 0, 0, 0, f.m);
  b.cylAt(0.13, 0.11, 0.035, 14, 1.6, G(1.6, 0.3) + 0.02, 0.3, PAL.iron, 0, 0, 0.1, f.m); b.beam(f.toWorld(1.72, G(1.6, 0.3) + 0.04, 0.3), f.toWorld(2.0, G(2.0, 0.35) + 0.03, 0.35), 0.03, PAL.iron, null, 4);
  // ---- tin box under a flat rock (Lily's drawing)
  b.boxAt(0.3, 0.12, 0.2, -2.4, G(-2.4, -1.0) + 0.06, -1.0, PAL.rust, 0.5, 0, 0, f.m);
  { const p = f.toWorld(-2.55, 0, -1.05); stoneAt(b, rng, p.x, p.z, 0.42, PAL.stone, { y: heightAt(p.x, p.z) + 0.16, sy: 0.3, sx: 1.0, sz: 0.75, ry: 0.8 + f.rot, sink: 0 }); }
  // ---- clothesline: a sagging line between two posts, a faded shirt hanging from it
  const pa = f.toWorld(-3, G(-3, 2.6) + 1.75, 2.6), pb = f.toWorld(2.2, G(2.2, 3.4) + 1.65, 3.4);
  const lineAt = (t) => pa.clone().lerp(pb, t).add(V(0, -Math.sin(t * Math.PI) * 0.22, 0));
  for (let i = 0; i < 8; i++) b.beam(lineAt(i / 8), lineAt((i + 1) / 8), 0.01, PAL.rope, null, 3);
  { const t0 = 0.43, c = lineAt(t0), dir = pb.clone().sub(pa).normalize(), shirt = C('#6a7a96');
    const NW = 4, NH = 5, pts = [];
    for (let j = 0; j <= NH; j++) for (let i = 0; i <= NW; i++) { const u = i / NW - 0.5, v = j / NH; pts.push(c.clone().addScaledVector(dir, u * 0.48).add(V(0, -v * 0.55 + Math.abs(u) * 0.04, Math.sin(v * 3 + u * 2) * 0.03))); }
    for (let j = 0; j < NH; j++) for (let i = 0; i < NW; i++) { const a = pts[j * (NW + 1) + i], q = pts[j * (NW + 1) + i + 1], d = pts[(j + 1) * (NW + 1) + i + 1], e = pts[(j + 1) * (NW + 1) + i]; const cc = shirt.clone().multiplyScalar(0.85 + rng() * 0.15); b.quad(a, q, d, e, cc); b.quad(a, e, d, q, cc.clone().multiplyScalar(0.75)); }
  }
  post(b, pa.x, pa.z, 1.8, 0.12, PAL.plankDark, {});
  post(b, pb.x, pb.z, 1.7, 0.12, PAL.plankDark, {});
  ctx.addMesh(b, { mat: weatheredMaterial({ baseY: P.y, streak: 0.25, rust: 0.6, moss: 0.3, grime: 0.6 }) });
  ctx.box(f, 0, 0, 1.1, 1.3, 0, -1, 1.1, { walk: false });
  ctx.box(f, 3.6, -0.6, 0.35, 0.25, 0.4, -1, 0.45, { walk: false });
  ctx.interact('campsite_tent', f.toWorld(0, 0.6, 1.6), { label: 'Examine tent', radius: 2.2, report: true });
  ctx.interact('lily_drawing', f.toWorld(-2.4, 0.2, -1.0), { label: 'Lift the rock', radius: 1.8 });
  ctx.interact('yellow_boot', f.toWorld(-1.6, 0.1, 1.5), { label: 'Examine boot', radius: 1.6, report: true });
}

// ------------------------------------------------------------------ BRIDGE
// A timber footbridge over Kestrel Creek: log abutments dug into both banks, two trestle bents standing in the creek,
// stringers that follow the deck, planks, and railings. The deck profile starts and ends on the ground.
function buildBridge(ctx) {
  const W = buildWorld();
  const c = W.creeks[0];
  let best = 0, bd = 1e9;
  c.line.forEach(([x, z], i) => { const d = Math.hypot(x - POI.bridge.x, z - POI.bridge.z); if (d < bd) { bd = d; best = i; } });
  const [x0, z0] = c.line[Math.max(0, best - 2)], [x1, z1] = c.line[Math.min(c.line.length - 1, best + 2)];
  const [cx, cz] = c.line[best];
  const rot = Math.atan2(x1 - x0, z1 - z0); // local x spans across the creek
  const water = creekSurfaceAt(1, c.cum[best]);
  const bedY = c.bed[best];
  const f = frameAt(cx, cz, rot, 0);
  const ground = (lx, lz = 0) => { const p = f.toWorld(lx, 0, lz); return heightAt(p.x, p.z); };
  const groundW = (lx) => Math.max(ground(lx, -0.8), ground(lx, 0), ground(lx, 0.8)); // highest point under the deck's width
  // span: walk out from the middle until the bank is up near deck height
  const clear = water + 0.9; // underside of the deck clears the water
  let xa = -4, xb = 4;
  while (xa > -14 && groundW(xa) < clear) xa -= 0.25;
  while (xb < 14 && groundW(xb) < clear) xb += 0.25;
  xa -= 1.2; xb += 1.2; // run onto the bank
  const L = xb - xa;
  const N = Math.max(16, Math.round(L / 0.42)); // ~0.42 m planks
  // deck height: a gentle arch over the water, never below the bank under it, landing on the ground at both ends
  // ends land on the ground along the walking line, so stepping on is a few cm (across the width, the bank may bury a plank edge)
  const yA = ground(xa) + 0.05, yB = ground(xb) + 0.05;
  const mid = Math.max(clear + 0.25, (yA + yB) / 2);
  const prof = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, lx = xa + t * L;
    const lin = yA + (yB - yA) * t;
    let y = lin + (mid - (yA + yB) / 2) * Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** 0.7;
    y = Math.max(y, ground(lx) + 0.05);
    prof.push([lx, y]);
  }
  for (let k = 0; k < 4; k++) for (let i = 1; i < N; i++) prof[i][1] = Math.max(ground(prof[i][0]) + 0.05, (prof[i - 1][1] + prof[i][1] * 2 + prof[i + 1][1]) / 4);
  const yAt = (lx) => { const u = Math.max(0, Math.min(N - 1e-6, ((lx - xa) / L) * N)); const i = Math.floor(u), t = u - i; return prof[i][1] + (prof[i + 1][1] - prof[i][1]) * t; };
  const P = (lx, dy, lz) => f.toWorld(lx, yAt(lx) + dy, lz);

  const b = new GeoBuilder();
  const wood = PAL.plank, dark = PAL.plankDark, log = PAL.log, log2 = PAL.log2;
  const rng = ctx.rng;
  // planks, each tilted to the local slope; walkable colliders follow them
  for (let i = 0; i < N; i++) {
    const [la, ya] = prof[i], [lb, yb] = prof[i + 1];
    const lx = (la + lb) / 2, y = (ya + yb) / 2;
    const tilt = Math.atan2(yb - ya, lb - la);
    b.boxAt((lb - la) * 0.94, 0.06, 1.7 + (rng() - 0.5) * 0.08, lx, y - 0.03, (rng() - 0.5) * 0.04, wood.clone().multiplyScalar(0.78 + rng() * 0.28), 0, 0, tilt, f.m);
    ctx.box(f, lx, 0, (lb - la) / 2 + 0.02, 0.85, 0, y - 3, y);
  }
  // stringers under the planks (three log beams following the profile)
  for (const sz of [-0.62, 0, 0.62]) for (let i = 0; i < N; i += 2) {
    const j = Math.min(N, i + 2);
    b.beam(P(prof[i][0], -0.16, sz), P(prof[j][0], -0.16, sz), 0.2, log, null, 6);
  }
  // abutments: stacked logs crosswise at each end, sunk into the bank
  for (const [lx, dir] of [[xa + 0.6, 1], [xb - 0.6, -1]]) {
    const top = yAt(lx) - 0.26;
    const g = Math.min(ground(lx, -0.9), ground(lx, 0.9), ground(lx, 0)) - 0.4;
    for (let y = top, k = 0; y > g; y -= 0.28, k++) {
      b.cylAt(0.15, 0.15, 2.3, 7, lx + (k % 2) * 0.08 * dir, y, 0, k % 2 ? log : log2, Math.PI / 2, 0, 0, f.m);
    }
    for (const sz of [-1.05, 1.05]) b.cylAt(0.13, 0.15, top - g + 0.3, 7, lx, (top + g) / 2, sz, log2, 0, 0, 0, f.m);
  }
  // trestle bents standing in the creek: posts down to the bed, a cap beam, X-bracing
  const span = [xa + 1.8, xb - 1.8];
  const nb = Math.max(2, Math.round((span[1] - span[0]) / 4.5));
  const bents = Array.from({ length: nb }, (_, k) => span[0] + ((k + 1) * (span[1] - span[0])) / (nb + 1));
  for (const lx of bents) {
    const top = yAt(lx) - 0.27;
    const foot = Math.min(bedY, ground(lx, 0)) - 0.6;
    b.boxAt(0.24, 0.22, 2.1, lx, top, 0, log2, 0, 0, 0, f.m); // cap
    for (const sz of [-0.8, 0.8]) b.cylAt(0.12, 0.14, top - foot, 7, lx, (top + foot) / 2, sz, log, 0.06 * Math.sign(sz), 0, 0, f.m);
    const lo = Math.max(foot + 0.4, water - 0.3);
    b.beam(f.toWorld(lx, top - 0.15, -0.8), f.toWorld(lx, lo, 0.8), 0.09, dark, null, 4);
    b.beam(f.toWorld(lx, top - 0.15, 0.8), f.toWorld(lx, lo, -0.8), 0.09, dark, null, 4);
    // a few stones piled around the feet against the current
    for (let k = 0; k < 4; k++) b.addGeometry(blobGeometry(0.22 + rng() * 0.15, 0, rng, 0.25, 0.7), mat4(0, 0, 0).premultiply(new THREE.Matrix4().makeTranslation(f.toWorld(lx + (rng() - 0.5) * 0.6, bedY + 0.1, (k < 2 ? -0.8 : 0.8) + (rng() - 0.5) * 0.4))), PAL.stone.clone().multiplyScalar(0.75 + rng() * 0.3));
  }
  // railings: posts every ~1.3 m, a top rail and a mid rail that follow the deck
  const posts = [];
  for (let lx = xa + 0.35; lx <= xb - 0.3; lx += 1.3) posts.push(lx);
  if (xb - 0.35 - posts[posts.length - 1] > 0.5) posts.push(xb - 0.35);
  for (const sz of [-0.86, 0.86]) {
    for (const lx of posts) b.boxAt(0.1, 1.15, 0.1, lx, yAt(lx) + 0.5, sz, log, 0, 0, 0, f.m);
    for (let i = 0; i < posts.length - 1; i++) {
      b.beam(P(posts[i], 1.05, sz), P(posts[i + 1], 1.05, sz), 0.08, log2, null, 6);
      b.beam(P(posts[i], 0.55, sz), P(posts[i + 1], 0.55, sz), 0.06, log2, null, 6);
    }
    for (let i = 0; i < N; i += 2) {
      const lx = (prof[i][0] + prof[Math.min(N, i + 2)][0]) / 2;
      ctx.box(f, lx, sz * 1.05, 0.45, 0.06, 0, yAt(lx) - 0.5, yAt(lx) + 1.1, { walk: false });
    }
  }
  ctx.addMesh(b, { mat: weatheredMaterial({ baseY: water, streak: 0.4, rust: 0.1, moss: 0.6, grime: 0.8 }) });
  POI.bridge.ends = [f.toWorld(xa - 1.5, 0, 0), f.toWorld(xb + 1.5, 0, 0)]; // for the walk-across test
}

// ------------------------------------------------------------------ DAM
function buildDam(ctx) {
  const P = POI.dam;
  const crest = RESERVOIR.level + 5.5;
  const f = frameAt(P.x, P.z, P.rot, crest);
  const b = new GeoBuilder();
  const L = 96;
  // body: concrete steps descending downstream (+z local is downstream). Each slab starts where the previous
  // one ends and sits lower, so no two visible faces share a plane (coplanar slabs z-fought and flickered).
  for (let i = 0, z0 = -2; i < 8; i++) {
    const z1 = 2 + i * 2.2, top = -0.02 - i * 0.9, bottom = -(6 + i * 6);
    b.boxAt(L - i * 2, top - bottom, z1 - z0, 0, (top + bottom) / 2, (z0 + z1) / 2, (i % 2 ? PAL.concrete : PAL.concreteDark).clone().multiplyScalar(0.95 - i * 0.03), 0, 0, 0, f.m);
    z0 = z1;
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
    // gate hoist: a steel A-frame over each gate with its drum and chain, rust running down from the gate seat
    for (const s of [-1, 1]) b.beam(f.toWorld(i * 5 + s * 1.5, 0.3, -2.3), f.toWorld(i * 5, 3.3, -2.3), 0.12, PAL.rust, null, 4);
    b.cylAt(0.28, 0.28, 0.5, 12, i * 5, 3.25, -2.3, C('#4a3a30'), 0, 0, Math.PI / 2, f.m);
    b.beam(f.toWorld(i * 5, 3.0, -2.3), f.toWorld(i * 5, 0.2, -2.35), 0.04, PAL.iron, null, 4);
    for (let k = 0; k < 3; k++) b.boxAt(0.12 + k * 0.05, 2.4 + k * 0.8, 0.02, i * 5 - 1 + k * 0.9, -1.4 - k * 0.4, -2.52, C('#6a3a24'), 0, 0, 0, f.m);
  }
  // expansion joints down the downstream face, every 8 m (dark lines with a little seep below each)
  for (let x = -L / 2 + 8; x < L / 2 - 2; x += 8) for (let i = 0; i < 8; i++) {
    const z1 = 2 + i * 2.2, top = -0.02 - i * 0.9;
    b.boxAt(0.06, 0.92, 0.02, x, top - 0.45, z1 + 0.01, C('#4a4842'), 0, 0, 0, f.m);
    b.boxAt(0.06, 0.02, 2.2, x, top + 0.005, z1 - 1.1, C('#5a5850'), 0, 0, 0, f.m);
  }
  // the low-level outlet at the foot of the dam: a concrete headwall with a rusted pipe, still seeping into the canyon
  {
    // where the hillside meets the stepped face (the lower steps are buried)
    let lz = 2;
    const gAt = (z) => { const p = f.toWorld(0, 0, z); return heightAt(p.x, p.z) - crest; };
    const stepTop = (z) => -0.02 - Math.min(7, Math.floor((z - 2) / 2.2) + 1) * 0.9;
    while (lz < 18 && gAt(lz) < stepTop(lz) - 0.2) lz += 0.25;
    const gy = gAt(lz + 0.6);
    b.boxAt(2.6, 1.6, 0.5, 0, gy + 0.55, lz + 0.2, PAL.concreteDark, 0, 0, 0, f.m);
    b.cylAt(0.4, 0.4, 0.9, 16, 0, gy + 0.5, lz + 0.75, PAL.rust.clone().multiplyScalar(0.8), Math.PI / 2, 0, 0, f.m, true);
    b.cylAt(0.37, 0.37, 0.04, 16, 0, gy + 0.5, lz + 0.5, C('#0c0b0a'), Math.PI / 2, 0, 0, f.m);
    b.boxAt(1.2, 0.1, 1.2, 0, gy + 0.03, lz + 1.6, C('#5a5a50'), 0.06, 0, 0, f.m); // apron
  }
  ctx.addMesh(b, { mat: weatheredMaterial({ baseY: RESERVOIR.level - 2, streak: 1.0, rust: 0.4, moss: 0.45, grime: 0.6 }) });
  ctx.box(f, 0, 0, L / 2, 2, 0, -60, 0.3);
  ctx.box(f, 0, 1.9, L / 2, 0.1, 0, 0, 2.5, { walk: false });
  ctx.box(f, 0, -1.9, L / 2, 0.1, 0, 0, 2.5, { walk: false });
  POI.dam.crest = crest;

  buildDamHouse(ctx);
  buildSpillway(ctx);
}

// The creek below the dam: stones along its banks and in it, and two big boulders framing the lip of the falls
function buildSpillway(ctx) {
  const c = buildWorld().creeks.find((k) => k.id === 'spillway');
  if (!c) return;
  const rng = makeRng(4417), b = new GeoBuilder();
  const grey = () => C('#7a766c').multiplyScalar(0.75 + rng() * 0.35).lerp(C('#5a6a48'), rng() * 0.3);
  const brink = CANYON.B;
  for (let i = 1; i < c.line.length - 1; i++) {
    const [x, z] = c.line[i], [x2, z2] = c.line[i + 1];
    const along = (x - brink[0]) * CANYON.dir[0] + (z - brink[1]) * CANYON.dir[1];
    if (along > 4 && along < 30) continue; // the fall itself
    let dx = x2 - x, dz = z2 - z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    for (let k = 0; k < 3; k++) {
      const side = rng() < 0.5 ? -1 : 1, inStream = rng() < 0.25, off = inStream ? (rng() - 0.5) * 1.6 : side * (1.9 + rng() * 1.6);
      const px = x - dz * off + dx * (rng() - 0.5) * 2.5, pz = z + dx * off + dz * (rng() - 0.5) * 2.5;
      const size = inStream ? 0.22 + rng() * 0.25 : 0.25 + rng() * 0.55;
      stoneAt(b, rng, px, pz, size, grey(), { sy: 0.55 + rng() * 0.3, sx: 1 + rng() * 0.4, sink: 0.4 });
    }
  }
  // the lip: two big boulders either side of where the water goes over, and a few smaller ones between
  const ux = CANYON.dir[0], uz = CANYON.dir[1];
  for (const [off, size] of [[-4.2, 2.1], [4.6, 1.7], [-6.5, 1.2], [7.2, 1.4], [2.2, 0.7], [-2.4, 0.6]]) {
    const px = brink[0] + uz * off - ux * 1.5, pz = brink[1] - ux * off - uz * 1.5;
    stoneAt(b, rng, px, pz, size, grey(), { sy: 0.7, sx: 1.2, sink: 0.35 });
    if (size > 1) ctx.colliders?.addCircle?.(px, pz, size * 0.8);
  }
  ctx.addMesh(b, { cast: true });
}

// ------------------------------------------------------------------ DROWNED TOWN
function buildTown(ctx) {
  // Old Orrin, flooded in 1958 and shown again when the reservoir is drawn down: fieldstone foundations under a skin of
  // pale silt, chimney stubs, fallen silver timbers, a rusted '50s sedan sunk to its axles, stumps with a silt ring
  // (the waterline of thirty years), and the cemetery the water never quite took.
  const T = POI.town;
  const rng = ctx.rng;
  const b = new GeoBuilder();
  const silt = C('#a49680'), siltD = C('#857862'), timber = C('#8e877a');
  const fs = () => PAL.stone.clone().lerp(C('#b4a88c'), 0.4).lerp(PAL.stoneDark, rng() * 0.45).multiplyScalar(0.84 + rng() * 0.22);
  const foundations = [[-14, -8, 6, 8, 0.2], [-2, -14, 7, 5, 0.1], [10, -6, 5, 6, -0.15], [-10, 8, 8, 6, 0.3], [6, 10, 6, 5, 0], [18, 6, 4, 4, 0.5]];
  for (const [ox, oz, w, d, r] of foundations) {
    const f = frameAt(T.x + ox, T.z + oz, r);
    const walls = [[-w / 2, -d / 2, w / 2, -d / 2], [w / 2, -d / 2, w / 2, d / 2], [w / 2, d / 2, -w / 2, d / 2], [-w / 2, d / 2, -w / 2, -d / 2]];
    walls.forEach(([ax, az, cx, cz], wi) => {
      const L = Math.hypot(cx - ax, cz - az);
      for (let u = 0.2; u < L; u += 0.42 + rng() * 0.12) {
        if (rng() < 0.1) { u += 0.4; continue; } // a gap where stones were carried off
        const t = u / L, lx = ax + (cx - ax) * t, lz = az + (cz - az) * t;
        const p = f.toWorld(lx, 0, lz);
        const courses = 1 + (rng() < 0.55 ? 1 : 0) + (u < 0.8 || u > L - 0.8 ? 1 : 0);
        let y = heightAt(p.x, p.z) - 0.12;
        for (let k = 0; k < courses; k++) {
          const sz = 0.26 + rng() * 0.14;
          // a rock is ~0.75 x size x sy tall and sits ~0.2 below its origin: courses that touch
          stoneAt(b, rng, p.x + (rng() - 0.5) * 0.08, p.z + (rng() - 0.5) * 0.08, sz, fs(), { y: y + sz * 0.18, sy: 0.95, sx: 1.25, ry: Math.atan2(-(cz - az), cx - ax) + (rng() - 0.5) * 0.3, sink: 0 });
          y += sz * 0.66;
        }
      }
      if (wi === 2) { const p = f.toWorld(0, 0, d / 2 + 0.35); stoneAt(b, rng, p.x, p.z, 0.55, fs(), { sy: 0.25, sx: 1.4, sz: 0.7, ry: r, sink: 0.2 }); } // doorstep
    });
    // chimney stub: courses of fieldstone, the top ones tumbled
    if (rng() < 0.6) {
      const n = 4 + ((rng() * 4) | 0);
      for (let k = 0; k < n; k++) for (let j = 0; j < 4; j++) {
        if (k === n - 1 && rng() < 0.5) continue;
        const lx = -w / 2 + 0.45 + (j % 2) * 0.48 + (k % 2) * 0.12, lz = -0.25 + (j >> 1) * 0.5;
        const p = f.toWorld(lx, 0, lz);
        stoneAt(b, rng, p.x, p.z, 0.27, fs(), { y: heightAt(p.x, p.z) - 0.05 + k * 0.24 + 0.07, sy: 1.25, sx: 1.35, sz: 1.15, ry: r + (rng() - 0.5) * 0.2, sink: 0 });
      }
      for (let k = 0; k < 5; k++) { const p = f.toWorld(-w / 2 + 0.7 + (rng() - 0.3) * 2, 0, (rng() - 0.5) * 2); stoneAt(b, rng, p.x, p.z, 0.22 + rng() * 0.1, fs(), { sink: 0.4 }); } // fallen
    }
    // a fallen sill or joist or two, bleached and half buried
    for (let k = 0; k < 2; k++) {
      if (rng() < 0.3) continue;
      const a = f.toWorld((rng() - 0.5) * w * 0.8, 0, (rng() - 0.5) * d * 0.8), q = rng() * 6.28, L = 1.6 + rng() * 2;
      const e = V(a.x + Math.cos(q) * L, 0, a.z + Math.sin(q) * L);
      a.y = heightAt(a.x, a.z) + 0.04; e.y = heightAt(e.x, e.z) + 0.04;
      b.beam(a, e, 0.17, timber.clone().multiplyScalar(0.85 + rng() * 0.2), null, 4);
    }
    ctx.colliders.addCircle(T.x + ox, T.z + oz, 0.01);
  }
  // stumps of the cleared forest: flared roots, grey weathered tops, a pale silt ring where the water stood
  for (let i = 0; i < 40; i++) {
    const a = rng() * 6.28, r = 20 + rng() * 40;
    const x = T.x + Math.cos(a) * r, z = T.z + Math.sin(a) * r;
    const y = heightAt(x, z);
    if (y < RESERVOIR.level + 0.1) continue;
    const r0 = 0.25 + rng() * 0.2, h = 0.4 + rng() * 0.35;
    const g = new THREE.CylinderGeometry(r0, r0 * 1.35, h, 8, 3);
    b.addGeometry(g, mat4(x, y + h / 2 - 0.05, z, rng() * 6), (lx, ly) => (ly > h / 2 - 0.02 ? C('#9a9284') : ly < -h / 2 + 0.16 ? silt : C('#6a5a48').multiplyScalar(0.9 + rng() * 0.2)));
    g.dispose();
    for (let k = 0; k < 4; k++) { const q = k * 1.57 + rng(); b.addGeometry(new THREE.ConeGeometry(r0 * 0.4, r0 * 2.2, 5), mat4(x + Math.cos(q) * r0 * 1.1, y + 0.06, z + Math.sin(q) * r0 * 1.1, -q, 1, 1, 1, 0, -(Math.PI / 2 + 0.25)), siltD); }
    ctx.colliders.addCircle(x, z, 0.35);
  }
  // the sedan: a rounded '50s body, rusted through, sunk to the axles in silt and listing
  {
    const f = frameAt(T.x + 2, T.z + 2, 1.1);
    const m = new THREE.Matrix4().compose(V(0, -0.18, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.04, 0, 0.09)), V(1, 1, 1)).premultiply(f.m);
    const rustA = PAL.rust.clone(), rustB = C('#5a3424'), paint = C('#5e7470');
    const rc = () => (rng() < 0.25 ? paint.clone().multiplyScalar(0.8 + rng() * 0.2) : rustA.clone().lerp(rustB, rng()));
    const body = blobGeometry(1, 2, rng, 0.03, 1);
    b.addGeometry(body, mat4(0, 0.55, 0, 0, 0.95, 0.42, 2.25).premultiply(m), () => rc());
    body.dispose();
    const cab = blobGeometry(1, 2, rng, 0.03, 1);
    b.addGeometry(cab, mat4(0, 0.98, -0.15, 0, 0.78, 0.36, 1.05).premultiply(m), () => rc());
    cab.dispose();
    for (const s of [-1, 1]) {
      b.boxAt(0.02, 0.32, 1.1, s * 0.74, 1.0, -0.15, PAL.black, 0, 0, s * -0.25, m); // empty window holes
      for (const z of [-1.35, 1.3]) {
        b.cylAt(0.4, 0.4, 0.3, 14, s * 0.82, 0.35, z, rustB, 0, 0, Math.PI / 2, m); // wheel arch skirt
        b.cylAt(0.32, 0.32, 0.22, 12, s * 0.8, 0.3, z, PAL.black, 0, 0, Math.PI / 2, m); // rotted tyre
      }
    }
    b.boxAt(0.9, 0.3, 0.02, 0, 1.02, -0.85, PAL.black, 0, -0.5, 0, m); // windscreen hole
    b.boxAt(1.95, 0.12, 0.12, 0, 0.42, -2.25, C('#8a8478'), 0, 0, 0, m); // pitted bumpers
    b.boxAt(1.95, 0.12, 0.12, 0, 0.42, 2.22, C('#8a8478'), 0, 0, 0, m);
    for (let k = 0; k < 10; k++) { const p = f.toWorld((rng() - 0.5) * 3, 0, (rng() - 0.5) * 5.5); b.addGeometry(blobGeometry(0.35 + rng() * 0.3, 1, rng, 0.3, 0.35), mat4(p.x, heightAt(p.x, p.z), p.z), silt); } // silt drifted against it
    ctx.box(f, 0, 0, 0.95, 2.15, 0, -1, 1.4, { walk: false });
  }
  // fence posts & cemetery: leaning grey posts, round-topped and cross headstones, lichened, some fallen
  for (let i = 0; i < 14; i++) {
    const x = T.x - 26 + i * 2.2, z = T.z + 20 + Math.sin(i) * 0.5;
    if (rng() < 0.25) continue;
    post(b, x, z, 0.9 + rng() * 0.2, 0.12, C('#8a8274').multiplyScalar(0.85 + rng() * 0.2), { lean: (rng() - 0.5) * 0.25, dir: rng() * 6.28 });
  }
  for (let i = 0; i < 9; i++) {
    const x = T.x - 22 + (i % 3) * 2.2 + rng() * 0.5, z = T.z + 23 + Math.floor(i / 3) * 1.8;
    const y = heightAt(x, z);
    const sc = PAL.stone.clone().lerp(PAL.white, 0.3).multiplyScalar(0.8 + rng() * 0.2);
    const fallen = rng() < 0.2;
    const hm = new THREE.Matrix4().compose(V(x, y + (fallen ? 0.06 : -0.05), z), new THREE.Quaternion().setFromEuler(new THREE.Euler(fallen ? -1.5 : (rng() - 0.5) * 0.25, rng() * 0.3 - 0.15, (rng() - 0.5) * 0.2)), V(1, 1, 1));
    const kind = i % 3;
    if (kind === 1) { b.boxAt(0.12, 0.8, 0.1, 0, 0.4, 0, sc, 0, 0, 0, hm); b.boxAt(0.46, 0.12, 0.1, 0, 0.6, 0, sc, 0, 0, 0, hm); } // cross
    else {
      b.boxAt(0.5, 0.55, 0.12, 0, 0.27, 0, sc, 0, 0, 0, hm);
      b.cylAt(0.25, 0.25, 0.12, 14, 0, 0.55, 0, sc, Math.PI / 2, 0, 0, hm); // rounded top
      b.boxAt(0.62, 0.08, 0.2, 0, 0.04, 0, sc.clone().multiplyScalar(0.85), 0, 0, 0, hm); // plinth
    }
  }
  ctx.addMesh(b, { mat: weatheredMaterial({ baseY: heightAt(T.x, T.z), streak: 0.4, rust: 0.6, moss: 0.5, grime: 0.8 }) });
  ctx.interact('cemetery', V(T.x - 20, heightAt(T.x - 20, T.z + 24) + 0.5, T.z + 24), { label: 'Read the headstones', radius: 3 });
  // wooden sign
  const sf = frameAt(T.x - 30, T.z - 20, 0.9);
  const sb = new GeoBuilder();
  sb.boxAt(0.12, 1.6, 0.12, -0.8, 0.8, 0, PAL.plankDark, 0, 0, 0, sf.m);
  sb.boxAt(0.12, 1.6, 0.12, 0.8, 0.8, 0, PAL.plankDark, 0, 0, 0, sf.m);
  ctx.addMesh(sb);
  const tex = textTexture([{ t: 'SITE OF OLD ORRIN', size: 40 }, { t: 'POP. 212 · FLOODED 1958', size: 26 }], { w: 512, h: 200, bg: '#5e4228', fg: '#d8c89e', border: '#cbb98e', routed: true });
  signBoard(ctx.root, tex, sf, 0, 1.3, 0.085, 0, 1.8, 0.7, { d: 0.045, back: true });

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
  st.addGeometry(sp, mat4(0, topY + 3.2 + 3.25, 0, Math.PI / 4).premultiply(f.m), C('#4a4a50'));
  st.beam(f.toWorld(0, topY + 9.6, 0), f.toWorld(0, topY + 11, 0), 0.08, PAL.black);
  st.beam(f.toWorld(-0.4, topY + 10.5, 0), f.toWorld(0.4, topY + 10.5, 0), 0.08, PAL.black);
  ctx.addMesh(st);
  ctx.colliders.addCircle(S.x, S.z, 3.1);
}

// ------------------------------------------------------------------ SIGNS, POLES, GATE, OVERLOOK, TOWER
function signPost(ctx, x, z, ry, lines, w = 1.5) {
  const f = frameAt(x, z, ry);
  const b = new GeoBuilder();
  b.boxAt(0.14, 2.0, 0.14, 0, 1.0, 0, PAL.plankDark, 0, 0, 0, f.m);
  ctx.addMesh(b);
  lines.forEach((l, i) => {
    const tex = textTexture([l], { w: 512, h: 96, bg: '#5e4026', fg: '#dccb9e', size: 44, routed: true });
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, 0.05), [null, null, null, null, new THREE.MeshLambertMaterial({ map: tex }), new THREE.MeshLambertMaterial({ map: tex })].map((mm) => mm || new THREE.MeshLambertMaterial({ color: '#5a3a20' })));
    m.position.copy(f.toWorld(0, 1.75 - i * 0.34, 0.135));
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
  // the road slopes across the gate: each post stands on its own ground (sunk 0.5 m into it) and the bar runs between them
  const gy = (lx, lz = 0) => { const w = f.toWorld(lx, 0, lz); return heightAt(w.x, w.z) - f.y; };
  const gL = gy(-3), gR = gy(3), yellow = C('#c8b030');
  for (const [x, g] of [[-3, gL], [3, gR]]) b.boxAt(0.25, 1.75, 0.25, x, g + 0.375, 0, PAL.metal, 0, 0, 0, f.m);
  const bar = (u) => V(-3 + u * 6.1, gL + (gR - gL) * u + 1.0, 0); // u 0..1 along the bar (local)
  b.beam(f.toWorld(...bar(0).toArray()), f.toWorld(...bar(1).toArray()), 0.07, yellow, null, 4);
  for (let i = 0; i < 6; i++) if (i % 2) b.beam(f.toWorld(...bar((0.5 + i) / 6.1 - 0.033).toArray()), f.toWorld(...bar((0.5 + i) / 6.1 + 0.033).toArray()), 0.075, PAL.black, null, 4);
  // washed-out road debris, resting on the ground
  for (let i = 0; i < 6; i++) {
    const a = [-4 + i * 1.6, 3 + (i % 2)], c = [-3 + i * 1.6, 6 + (i % 3)];
    b.beam(f.toWorld(a[0], gy(a[0], a[1]) + 0.22, a[1]), f.toWorld(c[0], gy(c[0], c[1]) + 0.22, c[1]), 0.5, PAL.log, null, 7);
  }
  ctx.addMesh(b);
  const mid = (gL + gR) / 2;
  const tex = textTexture([{ t: 'ROAD CLOSED', size: 52 }, { t: 'WASHOUT AHEAD', size: 30 }], { w: 512, h: 200, bg: '#e8e0c8', fg: '#1a1a1a', border: '#d0302a' });
  signBoard(ctx.root, tex, f, 0, mid + 1.5, 0, 0, 1.4, 0.55, { d: 0.035, back: true, edge: '#d8d0b8' });
  const gb = new GeoBuilder();
  for (const x of [-0.45, 0.45]) gb.boxAt(0.05, 0.22, 0.03, x, gL + (gR - gL) * ((x + 3) / 6.1) + 1.13, 0, PAL.metal, 0, 0, 0, f.m);
  ctx.addMesh(gb);
  ctx.box(f, 0, 0, 3.2, 0.2, 0, Math.min(gL, gR) - 1, Math.max(gL, gR) + 1.2, { walk: false });
  ctx.interact('road_gate', f.toWorld(0, mid + 1.2, -0.8), { label: 'Read sign', radius: 2.5, report: true });
  // kiosk board
  const kf = frameAt(P.x + 6, P.z - 4, 0.75 + Math.PI);
  const k = new GeoBuilder();
  k.boxAt(0.2, 2.6, 0.2, -1.2, 1.3, 0, PAL.log, 0, 0, 0, kf.m);
  k.boxAt(0.2, 2.6, 0.2, 1.2, 1.3, 0, PAL.log, 0, 0, 0, kf.m);
  k.boxAt(2.9, 0.12, 1.0, 0, 2.65, 0, PAL.roof, 0, 0.25, 0, kf.m);
  ctx.addMesh(k);
  const kt = textTexture([{ t: 'KESTREL BASIN', size: 54 }, { t: 'WILDERNESS AREA', size: 34 }, { t: 'Pack it in · Pack it out', size: 22 }], { w: 512, h: 300, bg: '#5a3a22', fg: '#efdfb4', border: '#efdfb4' });
  signBoard(ctx.root, kt, kf, 0, 1.6, 0, 0, 2.2, 1.3, { d: 0.06, back: true });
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
  const y = LOOKOUT.top; // the shoulder is flat at this height for ~50 m round the tower (layout.js)
  const s = 2.2;
  const f = frameAt(x, z, 0.4, y);
  const b = new GeoBuilder();
  const wood = C('#4a3a2e'), woodL = C('#6a5a48'), conc = C('#8a867e');
  const H = 14 * s;
  const rAt = (yy) => 3 * s + ((1.6 - 3) * s * yy) / H; // leg spread at height yy
  // footings: concrete piers sunk into the rock, the legs bolted on top
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.boxAt(0.9 * s, 1.6 * s, 0.9 * s, dx * 3 * s, -0.5 * s, dz * 3 * s, conc, 0, 0, 0, f.m);
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.beam(f.toWorld(dx * 3 * s, 0.25 * s, dz * 3 * s), f.toWorld(dx * 1.6 * s, H, dz * 1.6 * s), 0.35 * s, wood, null, 4);
  // girts and X-bracing on every face, section by section
  const corner = (cx, cz, yy) => f.toWorld(cx * rAt(yy), yy, cz * rAt(yy));
  const faces = [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]];
  for (let yy = 1.2 * s; yy < H - 0.5; yy += 3.4 * s) {
    const y2 = Math.min(H, yy + 3.4 * s);
    for (const [[ax, az], [bx, bz]] of faces) {
      b.beam(corner(ax, az, yy), corner(bx, bz, yy), 0.16 * s, wood, null, 4);
      b.beam(corner(ax, az, yy), corner(bx, bz, y2), 0.11 * s, wood, null, 4);
      b.beam(corner(bx, bz, yy), corner(ax, az, y2), 0.11 * s, wood, null, 4);
    }
  }
  // stairs: flights zigzagging up inside the frame with a landing at each turn
  const flights = 6, fh = H / flights;
  for (let k = 0; k < flights; k++) {
    const y0 = k * fh, y1 = y0 + fh, sx = k % 2 ? 1 : -1, w = 0.9 * s;
    for (const dz of [-w / 2, w / 2]) b.beam(f.toWorld(-sx * 1.0 * s, y0 + 0.2, -0.5 * s + dz), f.toWorld(sx * 1.0 * s, y1, -0.5 * s + dz), 0.08 * s, woodL, null, 4); // stringers
    b.boxAt(0.9 * s, 0.12 * s, w * 1.4, sx * 1.15 * s, y1, -0.5 * s, woodL, 0, 0, 0, f.m); // landing
    b.beam(f.toWorld(sx * 1.6 * s, y1, -0.5 * s - w * 0.7), f.toWorld(sx * 1.6 * s, y1 + 1.0 * s, -0.5 * s - w * 0.7), 0.06 * s, woodL, null, 4); // handrail post
  }
  // cab: floor, catwalk with railing all round, walls (lower boards, the window band, a header), hip roof with eaves
  b.boxAt(5.6 * s, 0.35 * s, 5.6 * s, 0, H, 0, wood, 0, 0, 0, f.m);
  for (const [[ax, az], [bx, bz]] of faces) {
    const A = V(ax * 2.75 * s, 0, az * 2.75 * s), B = V(bx * 2.75 * s, 0, bz * 2.75 * s);
    for (let t = 0; t <= 1.001; t += 0.125) { const P = A.clone().lerp(B, t); b.beam(f.toWorld(P.x, H + 0.15 * s, P.z), f.toWorld(P.x, H + 1.15 * s, P.z), 0.07 * s, woodL, null, 4); }
    b.beam(f.toWorld(A.x, H + 1.15 * s, A.z), f.toWorld(B.x, H + 1.15 * s, B.z), 0.1 * s, woodL, null, 4);
    b.beam(f.toWorld(A.x, H + 0.6 * s, A.z), f.toWorld(B.x, H + 0.6 * s, B.z), 0.06 * s, woodL, null, 4);
    // knee braces under the catwalk
    b.beam(f.toWorld(A.x * 0.55, H - 1.6 * s, A.z * 0.55), f.toWorld(A.x * 0.98, H - 0.1 * s, A.z * 0.98), 0.1 * s, wood, null, 4);
  }
  b.boxAt(4 * s, 1.2 * s, 4 * s, 0, H + 0.8 * s, 0, woodL, 0, 0, 0, f.m);
  b.boxAt(3.8 * s, 1.0 * s, 3.8 * s, 0, H + 1.9 * s, 0, C('#2a2a30'), 0, 0, 0, f.m);
  b.boxAt(4.05 * s, 0.35 * s, 4.05 * s, 0, H + 2.55 * s, 0, woodL, 0, 0, 0, f.m);
  b.addGeometry(new THREE.ConeGeometry(3.9 * s, 1.5 * s, 4), mat4(0, H + 3.45 * s, 0, Math.PI / 4).premultiply(f.m), C('#3a3a3a'));
  b.beam(f.toWorld(0, H + 4.1 * s, 0), f.toWorld(0, H + 5.6 * s, 0), 0.05 * s, C('#2a2a2a'), null, 4); // lightning rod
  b.beam(f.toWorld(1.6 * s, H + 2.6 * s, 1.6 * s), f.toWorld(1.6 * s, H + 6.4 * s, 1.6 * s), 0.06 * s, C('#5a5a5a'), null, 4); // radio mast
  b.beam(f.toWorld(1.1 * s, H + 6.0 * s, 1.6 * s), f.toWorld(2.1 * s, H + 6.0 * s, 1.6 * s), 0.04 * s, C('#5a5a5a'), null, 4);
  // on the shoulder: a woodshed with a lean-to roof, a cistern, an outhouse, the end of the trail
  const shed = (lx, lz, w, d, h, ry) => {
    const m = mat4(lx, 0, lz, ry).premultiply(f.m);
    b.boxAt(w, h, d, 0, h / 2 - 0.3, 0, woodL.clone().multiplyScalar(0.85), 0, 0, 0, m);
    b.boxAt(w + 0.6, 0.2, d + 0.6, 0, h - 0.1, 0, C('#3a3632'), 0, -0.25, 0, m);
  };
  shed(-12, 8, 4.5, 3, 2.6, 0.3);
  shed(10, 14, 1.4, 1.4, 2.3, -0.2);
  b.cylAt(1.4, 1.5, 2.4, 12, -6, 0.9, -11, C('#6e6a62'), 0, 0, 0, f.m);
  b.addGeometry(new THREE.ConeGeometry(1.6, 0.6, 12), mat4(-6, 2.4, -11).premultiply(f.m), C('#4a4640'));
  // a far landmark: fog it less than the terrain so its silhouette survives 1.8 km of night haze
  const lightFog = (m) => {
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', '#ifdef USE_FOG\n  gl_FragColor.rgb = mix(gl_FragColor.rgb, lqApplyFog(gl_FragColor.rgb, vFogWorldPos), 0.55);\n#endif'); };
    m.customProgramCacheKey = () => 'farTowerFog|' + m.type;
    return m;
  };
  const towerMat = lightFog(new THREE.MeshLambertMaterial({ vertexColors: true }));
  ctx.addMesh(b, { cast: false, mat: towerMat });
  // lit windows: a light band just proud of the dark cab walls, crossed by dark mullions
  const glowMat = lightFog(new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 0, 0) }));
  const glow = new THREE.Mesh(new THREE.BoxGeometry(3.86 * s, 0.62 * s, 3.86 * s), glowMat);
  glow.position.copy(f.toWorld(0, H + 1.95 * s, 0));
  glow.rotation.y = f.rot;
  ctx.root.add(glow);
  const mul = new GeoBuilder();
  for (const u of [-1.9, -0.95, 0, 0.95, 1.9]) {
    mul.boxAt(0.14 * s, 0.7 * s, 3.92 * s, u * s, H + 1.95 * s, 0, C('#1e1e22'), 0, 0, 0, f.m);
    mul.boxAt(3.92 * s, 0.7 * s, 0.14 * s, 0, H + 1.95 * s, u * s, C('#1e1e22'), 0, 0, 0, f.m);
  }
  ctx.addMesh(mul, { cast: false, mat: towerMat });
  // soft halo: a radial falloff, not a flat square
  const hc = document.createElement('canvas');
  hc.width = hc.height = 128;
  const hg = hc.getContext('2d');
  const grad = hg.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.12, 'rgba(255,255,255,0.45)');
  grad.addColorStop(0.4, 'rgba(255,255,255,0.08)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  hg.fillStyle = grad;
  hg.fillRect(0, 0, 128, 128);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(hc), color: new THREE.Color(0, 0, 0), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  sprite.scale.set(46, 46, 1);
  sprite.position.copy(glow.position);
  ctx.root.add(sprite);
  ctx.lights.push({ kind: 'tower', mat: glowMat, sprite });
  POI.towerFar = { x, z, y: glow.position.y };
  buildLookoutForest(ctx, x, z);
}

// Firs round Halvorsen Lookout: a ring of forest on the shoulder and the slopes under it (a clearing round the tower,
// thinning out up the summit rock). Planted on the far terrain as it is drawn, sunk a little so none floats.
function buildLookoutForest(ctx, cx, cz) {
  const rng = makeRng(6060), sample = ctx.farSample || farHeight;
  const g = new GeoBuilder();
  const dark = C('#26331f'), mid = C('#33442a'), trunk = C('#3a2a1e');
  g.cylAt(0.25, 0.4, 5, 5, 0, 0.5, 0, trunk);
  for (const [y0, r, h, col] of [[2.5, 3.0, 6, dark], [5.5, 2.4, 5.5, mid], [8.5, 1.7, 5, mid], [11.2, 1.0, 4.4, dark]]) g.addGeometry(new THREE.ConeGeometry(r, h, 7), mat4(0, y0 + h / 2, 0, rng() * 3), col);
  const geo = g.build();
  const mats = [];
  for (let n = 0, tries = 0; n < 720 && tries < 20000; tries++) {
    const a = rng() * Math.PI * 2, d = 16 + Math.pow(rng(), 0.8) * 420;
    const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    const h = sample(x, z);
    const e = 2.5, sl = Math.hypot(sample(x + e, z) - sample(x - e, z), sample(x, z + e) - sample(x, z - e)) / (2 * e);
    const ds = Math.hypot(x - LOOKOUT.summit.x, z - LOOKOUT.summit.z);
    if (sl > 1.1 || h > LOOKOUT.top + 18 + rng() * 22 || ds < 60) continue;
    if (d < 34 && rng() < 0.6) continue; // the clearing the tower stands in
    if (rng() > 0.85 - Math.max(0, h - LOOKOUT.top) * 0.02) continue;
    const k = 0.75 + rng() * 0.5;
    mats.push(new THREE.Matrix4().compose(V(x, h - 2.2, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), rng() * 6.28), V(k * (0.85 + rng() * 0.3), k * (1 + rng() * 0.3), k)));
    n++;
  }
  const im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }), mats.length);
  mats.forEach((m, i) => im.setMatrixAt(i, m));
  im.computeBoundingSphere();
  im.castShadow = false;
  im.name = 'lookoutForest';
  ctx.root.add(im);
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
