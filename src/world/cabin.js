// Kestrel Cabin — a lived-in log cabin, furnished and interactive.
// Local frame: x across (7 m), z deep (9 m), +z is the front/porch. Floor top at FY.
import * as THREE from 'three';
import { GeoBuilder, mat4, blobGeometry } from '../engine/geo.js';
import { POI } from './layout.js';
import { PAL, C, V, frameAt, subFrame, groundY, logWall, chair, texturedPlane, texturedBox } from './propkit.js';
import * as T from './textures.js';
import * as Pp from './papers.js';
import { dressCabin } from './cabinDress.js';
import { makePile, splitPiece } from './firewood.js';

const FY = 0.6;
const BOUNCE_WARM = new THREE.Color(0xfff2e0);

// Grime for the window glass, four panes' worth in one texture (each pane uses a quarter): a thin even film, heavier
// toward the edges and the bottom, dried rain runs, specks of dust and pollen, a fly-spot or two. RGBA: alpha = dirt.
let dirtTex = null;
function dirtyGlassTexture() {
  if (dirtTex) return dirtTex;
  const S = 512, c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d');
  let seed = 4021;
  const r = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let q = 0; q < 4; q++) {
    const ox = (q % 2) * S / 2, oy = (1 - (q >> 1)) * S / 2, Q = S / 2; // canvas y is flipped against uv v
    x.save(); x.beginPath(); x.rect(ox, oy, Q, Q); x.clip();
    x.fillStyle = 'rgba(150,140,120,0.07)'; x.fillRect(ox, oy, Q, Q); // the film
    // edges and corners: grime gathers where the cloth never reached
    for (const [gx0, gy0, gx1, gy1, a] of [[0, 0, 0, 0.22, 0.38], [0, 1, 0, 0.7, 0.5], [0, 0, 0.18, 0, 0.3], [1, 0, 0.82, 0, 0.3]]) {
      const g = x.createLinearGradient(ox + gx0 * Q, oy + gy0 * Q, ox + gx1 * Q, oy + gy1 * Q);
      g.addColorStop(0, `rgba(110,100,82,${a})`); g.addColorStop(1, 'rgba(110,100,82,0)');
      x.fillStyle = g; x.fillRect(ox, oy, Q, Q);
    }
    for (const [cx0, cy0] of [[0, 1], [1, 1]]) {
      const g = x.createRadialGradient(ox + cx0 * Q, oy + cy0 * Q, 0, ox + cx0 * Q, oy + cy0 * Q, Q * 0.45);
      g.addColorStop(0, 'rgba(95,86,70,0.55)'); g.addColorStop(1, 'rgba(95,86,70,0)');
      x.fillStyle = g; x.fillRect(ox, oy, Q, Q);
    }
    // blotches of uneven film
    for (let i = 0; i < 40; i++) {
      const px = ox + r() * Q, py = oy + r() * Q, rr = 10 + r() * 50, g = x.createRadialGradient(px, py, 0, px, py, rr);
      g.addColorStop(0, `rgba(140,130,110,${0.04 + r() * 0.06})`); g.addColorStop(1, 'rgba(140,130,110,0)');
      x.fillStyle = g; x.fillRect(px - rr, py - rr, rr * 2, rr * 2);
    }
    // dried rain runs: thin wavering lines from the top, ending in a little bead of dirt
    for (let i = 0; i < 26; i++) {
      let px = ox + r() * Q, py = oy + r() * Q * 0.3;
      const len = Q * (0.2 + r() * 0.7);
      x.strokeStyle = `rgba(120,110,92,${0.1 + r() * 0.12})`; x.lineWidth = 0.8 + r() * 1.6;
      x.beginPath(); x.moveTo(px, py);
      for (let t = 0; t < len; t += 6) { px += (r() - 0.5) * 1.6; py += 6; x.lineTo(px, py); }
      x.stroke();
      x.fillStyle = 'rgba(100,90,72,0.3)'; x.beginPath(); x.ellipse(px, py, 1.6, 2.4, 0, 0, 6.283); x.fill();
    }
    // dust and pollen specks, a few fly-spots
    for (let i = 0; i < 700; i++) {
      x.fillStyle = r() < 0.9 ? `rgba(160,150,120,${0.1 + r() * 0.3})` : `rgba(40,34,28,${0.3 + r() * 0.4})`;
      const s2 = 0.5 + r() * 1.4; x.fillRect(ox + r() * Q, oy + r() * Q, s2, s2);
    }
    x.restore();
  }
  dirtTex = new THREE.CanvasTexture(c);
  dirtTex.colorSpace = THREE.SRGBColorSpace;
  return dirtTex;
}
const HW = 3.5, HD = 4.5;
const TOP = FY + 2.62; // wall top
const RH = 1.9; // ridge rise
const OV = 0.55; // eave overhang
const roofY = (x) => TOP + RH * (1 - Math.abs(x) / HW);

export function buildCabin(ctx) {
  const P = POI.cabin;
  const f = frameAt(P.x, P.z, P.rot, P.y);
  const state = { doorOpen: false, doorAngle: 0, lamp: null, deskLamp: false, stove: false, tape: false, coffee: false };
  ctx.dynamic.cabinState = state;
  const b = new GeoBuilder();
  const W = (x, y, z) => f.toWorld(x, y, z);

  // ------------------------------------------------------------ foundation & floor
  for (const [x, z] of [[-HW, -HD], [HW, -HD], [-HW, HD], [HW, HD], [0, -HD], [0, HD], [-HW, 0], [HW, 0], [-HW, HD + 2.5], [HW, HD + 2.5], [0, HD + 2.5]]) {
    for (let k = 0; k < 3; k++) b.addGeometry(blobGeometry(0.3 - k * 0.03, 1, ctx.rng, 0.18, 0.55), mat4(x + (k % 2) * 0.03, -0.25 + k * 0.24, z, k * 0.9).premultiply(f.m), (k % 2 ? PAL.stone : PAL.stoneDark).clone().multiplyScalar(0.9 + k * 0.05));
  }
  // skirting boards between floor and ground
  for (const [a, c] of [[V(-HW, 0, HD), V(HW, 0, HD)], [V(HW, 0, -HD), V(-HW, 0, -HD)], [V(HW, 0, HD), V(HW, 0, -HD)], [V(-HW, 0, -HD), V(-HW, 0, HD)]]) {
    const L = a.distanceTo(c), dir = c.clone().sub(a).normalize(), ry = Math.atan2(-dir.z, dir.x);
    for (let u = 0.12; u < L; u += 0.24) { const p = a.clone().addScaledVector(dir, u); b.boxAt(0.22, FY + 0.3, 0.03, p.x, (FY - 0.3) / 2 - 0.02, p.z, PAL.plankDark.clone().multiplyScalar(0.8 + ((u * 13) % 3) * 0.08), ry, 0, 0, f.m); }
  }
  // subfloor, built round the one board Hollis's maps hid under (x -1.7..-1.5, z -2.45..-1.55): a hollow lined with
  // tar paper below it. The intact floor plane covers it; on the ransacked days the floor with that board gone shows it.
  const HX0 = -1.7, HX1 = -1.5, HZ0 = -2.45, HZ1 = -1.55, sx0 = -HW - 0.1, sx1 = HW + 0.1, sz0 = -HD - 0.1, sz1 = HD + 0.1;
  b.boxAt(HX0 - sx0, 0.16, sz1 - sz0, (sx0 + HX0) / 2, FY - 0.1, 0, PAL.plankDark, 0, 0, 0, f.m);
  b.boxAt(sx1 - HX1, 0.16, sz1 - sz0, (HX1 + sx1) / 2, FY - 0.1, 0, PAL.plankDark, 0, 0, 0, f.m);
  b.boxAt(HX1 - HX0, 0.16, HZ0 - sz0, (HX0 + HX1) / 2, FY - 0.1, (sz0 + HZ0) / 2, PAL.plankDark, 0, 0, 0, f.m);
  b.boxAt(HX1 - HX0, 0.16, sz1 - HZ1, (HX0 + HX1) / 2, FY - 0.1, (HZ1 + sz1) / 2, PAL.plankDark, 0, 0, 0, f.m);
  {
    const tar = C('#1b1814'), tar2 = C('#24201b'), hx = (HX0 + HX1) / 2, hz = (HZ0 + HZ1) / 2, dep = 0.26, yb = FY - 0.18;
    b.boxAt(0.36, 0.02, 1.06, hx, yb - dep, hz, tar, 0, 0, 0, f.m); // bottom
    for (const sgn of [-1, 1]) {
      b.boxAt(0.02, dep, 1.06, hx + sgn * 0.11, yb - dep / 2, hz, sgn < 0 ? tar : tar2, 0, 0, 0, f.m); // long sides
      b.boxAt(0.24, dep, 0.02, hx, yb - dep / 2, hz + sgn * 0.46, tar2, 0, 0, 0, f.m); // ends
    }
    b.boxAt(0.12, 0.004, 0.2, hx + 0.02, yb - dep + 0.012, hz - 0.25, C('#3a3128'), 0.3, 0, 0, f.m); // a torn scrap of tar paper
    b.boxAt(0.08, 0.004, 0.06, hx - 0.03, yb - dep + 0.012, hz + 0.3, C('#8a7a60'), 1.1, 0, 0, f.m); // corner of a paper left behind
  }
  // floor: one painted plank texture for the whole room (grain, knots, nails, a trodden path from the door, scorch by the stove)
  const floorTex = Pp.plankFloor(HW * 2, HD * 2, {
    wear: [[0, 3.6, 0.55, 1.1, 0.22], [0.4, 2.0, 0.9, 0.9, 0.14], [1.38, -3.0, 0.45, 0.45, 0.2], [-2.2, -1.1, 0.5, 0.6, 0.12], [2.5, 0.5, 0.3, 1.6, 0.16], [-2.05, -3.1, 0.3, 0.7, 0.12], [-1.0, 0.8, 0.9, 0.5, 0.1]],
    stains: [[-2.2, -1.2, 0.35, 'scorch'], [2.6, 0.8, 0.28, 'water'], [-2.6, 3.85, 0.3, 'water'], [0.25, 1.9, 0.1, 'ring'], [1.2, -3.6, 0.12, 'ring']],
  });
  const floorPlane = texturedPlane(ctx.root, floorTex, f, 0, FY + 0.004, 0, 0, HW * 2, HD * 2, { rx: -Math.PI / 2 });
  floorPlane.material.polygonOffsetUnits = -1;
  { // the same floor with that one board pried out (shown on the ransacked days instead of the whole one)
    const sh = new THREE.Shape([V(-HW, -HD), V(HW, -HD), V(HW, HD), V(-HW, HD)].map((p) => new THREE.Vector2(p.x, p.y)));
    sh.holes.push(new THREE.Path([new THREE.Vector2(HX0, -HZ1), new THREE.Vector2(HX0, -HZ0), new THREE.Vector2(HX1, -HZ0), new THREE.Vector2(HX1, -HZ1)]));
    const geo = new THREE.ShapeGeometry(sh), pos = geo.attributes.position, uv = geo.attributes.uv; // plane y = -local z
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + HW) / (HW * 2), (pos.getY(i) + HD) / (HD * 2));
    const holed = new THREE.Mesh(geo, floorPlane.material);
    holed.position.copy(floorPlane.position); holed.rotation.copy(floorPlane.rotation);
    holed.receiveShadow = true; holed.visible = false;
    ctx.root.add(holed);
    ctx.dynamic.floor_hole = { set visible(v) { holed.visible = v; floorPlane.visible = !v; if (ctx.dynamic.prised_board) ctx.dynamic.prised_board.visible = v; } };
  }

  // ------------------------------------------------------------ walls
  const wy0 = FY - 0.04, WH = 2.75;
  const door = { u0: HW - 0.55, u1: HW + 0.55, y0: FY - 1, y1: FY + 2.12 };
  const win = (u0, u1) => ({ u0, u1, y0: FY + 0.95, y1: FY + 1.95 });
  logWall(b, f, V(-HW, wy0, HD), V(HW, wy0, HD), WH, [door, win(0.7, 2.0), win(5.0, 6.3)]);
  logWall(b, f, V(HW, wy0, -HD), V(-HW, wy0, -HD), WH, [win(1.4, 2.8)]);
  logWall(b, f, V(HW, wy0, HD), V(HW, wy0, -HD), WH, [win(3.0, 4.4)]);
  logWall(b, f, V(-HW, wy0, -HD), V(-HW, wy0, HD), WH, [win(5.4, 6.8)]);
  // top plates
  for (const [cx, cz, w, d] of [[0, HD, HW * 2 + 0.6, 0.3], [0, -HD, HW * 2 + 0.6, 0.3], [HW, 0, 0.3, HD * 2 + 0.6], [-HW, 0, 0.3, HD * 2 + 0.6]]) b.boxAt(w, 0.12, d, cx, TOP + 0.02, cz, PAL.log2, 0, 0, 0, f.m);

  // windows: [center x, center z, local yaw (outward normal), width]
  const windows = [[-2.15, HD, 0, 1.3], [2.15, HD, 0, 1.3], [1.4, -HD, Math.PI, 1.4], [HW, 0.8, Math.PI / 2, 1.4], [-HW, 1.6, -Math.PI / 2, 1.4]];
  const glassGeo = [];
  for (const [cx, cz, ry, w] of windows) {
    const wf = subFrame(f, cx, 0, cz, ry);
    const yc = FY + 1.45, h = 1.0;
    for (const s of [-1, 1]) {
      const z = s * 0.17;
      b.boxAt(w + 0.24, 0.1, 0.04, 0, yc + h / 2 + 0.05, z, PAL.trim, 0, 0, 0, wf.m);
      b.boxAt(0.1, h + 0.2, 0.04, -w / 2 - 0.07, yc, z, PAL.trim, 0, 0, 0, wf.m);
      b.boxAt(0.1, h + 0.2, 0.04, w / 2 + 0.07, yc, z, PAL.trim, 0, 0, 0, wf.m);
      b.boxAt(w + 0.3, 0.05, 0.16, 0, yc - h / 2 - 0.03, s * 0.22, PAL.plank, 0, 0, 0, wf.m); // sills
    }
    // jamb liners through the wall thickness
    b.boxAt(w, 0.03, 0.34, 0, yc + h / 2, 0, PAL.plank, 0, 0, 0, wf.m);
    b.boxAt(0.03, h, 0.34, -w / 2, yc, 0, PAL.plank, 0, 0, 0, wf.m);
    b.boxAt(0.03, h, 0.34, w / 2, yc, 0, PAL.plank, 0, 0, 0, wf.m);
    // sash + muntins
    b.boxAt(w, 0.05, 0.05, 0, yc, 0.02, PAL.white, 0, 0, 0, wf.m);
    b.boxAt(0.04, h, 0.05, 0, yc, 0.02, PAL.white, 0, 0, 0, wf.m);
    b.boxAt(w, 0.05, 0.05, 0, yc - h / 2 + 0.03, 0.02, PAL.white, 0, 0, 0, wf.m);
    b.boxAt(w, 0.05, 0.05, 0, yc + h / 2 - 0.03, 0.02, PAL.white, 0, 0, 0, wf.m);
    glassGeo.push({ wf, w, h, yc, cx, cz, ry });
    // curtains (inside) on a rod, tied back
    b.cylAt(0.012, 0.012, w + 0.5, 6, 0, yc + h / 2 + 0.16, -0.26, PAL.iron, 0, 0, Math.PI / 2, wf.m);
    for (const s of [-1, 1]) {
      // gathered fabric: narrow folds that alternate depth, flaring toward the hem
      for (let k = 0; k < 7; k++) {
        const x = s * (w / 2 + 0.06 - k * 0.032);
        const flare = k * 0.012;
        b.boxAt(0.034, h + 0.3, 0.012, x + s * flare * 0.5, yc - 0.0, -0.27 - (k % 2) * 0.026, PAL.curtain.clone().multiplyScalar(0.78 + (k % 2) * 0.22), 0, 0, 0, wf.m);
      }
      b.boxAt(0.3, 0.035, 0.07, s * (w / 2 - 0.08), yc - 0.15, -0.3, PAL.red, 0, 0, 0, wf.m); // tie-back
    }
  }

  // ------------------------------------------------------------ roof, rafters, ceiling, gables
  const slope = Math.atan2(RH, HW);
  const sl = Math.hypot(HW + OV, RH * (1 + OV / HW));
  for (const s of [-1, 1]) {
    const xm = s * (HW + OV) / 2;
    const ym = (roofY(0) + roofY(s * (HW + OV))) / 2;
    // metal roofing with ribs
    b.boxAt(sl + 0.05, 0.05, HD * 2 + 1.1 + 2.7, xm, ym + 0.1, 1.35, PAL.roof, 0, 0, -s * slope, f.m);
    for (let z = -HD - 0.5; z <= HD + 3.1; z += 0.42) b.boxAt(sl + 0.05, 0.035, 0.03, xm, ym + 0.14, z, PAL.roofDark, 0, 0, -s * slope, f.m);
    // roof deck = visible ceiling boards from inside
    for (let k = 0; k < 22; k++) {
      const t = (k + 0.5) / 22;
      const x = s * (HW + OV) * t;
      const y = roofY(x) + 0.03;
      b.boxAt(0.2 / Math.cos(slope) + 0.004, 0.025, HD * 2 + 1.0 + 2.6, x, y, 1.3, PAL.ceiling.clone().multiplyScalar(0.84 + (k % 3) * 0.07), 0, 0, -s * slope, f.m);
    }
    // rafters
    for (let z = -HD - 0.4; z <= HD + 2.9; z += 0.9) {
      b.beam(f.toWorld(s * (HW + OV), roofY(s * (HW + OV)) - 0.08, z), f.toWorld(0, roofY(0) - 0.08, z), 0.11, PAL.log2.clone().multiplyScalar(0.9), null, 4);
    }
    // fascia
    b.boxAt(0.04, 0.2, HD * 2 + 3.9, s * (HW + OV + 0.02), roofY(HW + OV) - 0.02, 1.35, PAL.trim, 0, 0, 0, f.m);
  }
  b.boxAt(0.2, 0.24, HD * 2 + 3.9, 0, roofY(0) - 0.08, 1.35, PAL.log2, 0, 0, 0, f.m); // ridge beam
  b.boxAt(0.32, 0.08, HD * 2 + 3.9, 0, roofY(0) + 0.17, 1.35, PAL.roofDark, 0, 0, 0, f.m); // ridge cap
  // tie beams
  for (const z of [-2.3, 1.5]) b.boxAt(HW * 2 + 0.2, 0.2, 0.18, 0, TOP + 0.06, z, PAL.log, 0, 0, 0, f.m);
  b.boxAt(0.12, roofY(0) - TOP - 0.2, 0.12, 0, (TOP + roofY(0)) / 2, -2.3, PAL.log2, 0, 0, 0, f.m); // king post
  // gables (plank triangles both faces) + vent
  for (const z of [HD, -HD]) {
    for (let x0 = -HW; x0 < HW - 0.01; x0 += 0.25) {
      const x1 = x0 + 0.25, xc = (x0 + x1) / 2;
      const hgt = roofY(xc) - TOP;
      if (hgt < 0.05) continue;
      b.boxAt(0.24, hgt, 0.05, xc, TOP + hgt / 2, z, PAL.plank.clone().multiplyScalar(0.85 + ((x0 * 8) & 1) * 0.08), 0, 0, 0, f.m);
    }
    b.boxAt(0.5, 0.35, 0.07, 0, TOP + 1.05, z, PAL.trim, 0, 0, 0, f.m);
    for (let i = 0; i < 4; i++) b.boxAt(0.44, 0.03, 0.09, 0, TOP + 0.92 + i * 0.08, z, PAL.plankDark, 0, 0, 0, f.m);
  }

  // ------------------------------------------------------------ porch
  const pz0 = HD, pz1 = HD + 2.6;
  b.boxAt(HW * 2 + 1.4, 0.14, pz1 - pz0, 0, FY - 0.08, (pz0 + pz1) / 2, PAL.plankDark, 0, 0, 0, f.m);
  for (let i = 0; i < 13; i++) b.boxAt(HW * 2 + 1.4, 0.03, 0.19, 0, FY - 0.005, pz0 + 0.11 + i * 0.2, PAL.floor.clone().multiplyScalar(0.78 + ((i * 5) % 3) * 0.07), 0, 0, 0, f.m);
  for (const x of [-HW - 0.6, -1.4, 1.4, HW + 0.6]) {
    b.cylAt(0.09, 0.1, roofY(HW + OV) - FY + 0.3, 8, x, (FY + roofY(HW + OV) + 0.3) / 2, pz1 - 0.12, PAL.log, 0, 0, 0, f.m);
  }
  b.boxAt(HW * 2 + 1.5, 0.16, 0.16, 0, roofY(HW + OV) + 0.12, pz1 - 0.12, PAL.log2, 0, 0, 0, f.m);
  for (const s of [-1, 1]) {
    const x0 = s * 1.4, x1 = s * (HW + 0.6);
    b.boxAt(Math.abs(x1 - x0), 0.07, 0.09, (x0 + x1) / 2, FY + 0.92, pz1 - 0.12, PAL.log, 0, 0, 0, f.m);
    // bottom rail lying on the deck, balusters standing on it up to the top rail (nothing hangs in the air)
    b.boxAt(Math.abs(x1 - x0), 0.06, 0.08, (x0 + x1) / 2, FY + 0.03, pz1 - 0.12, PAL.log2, 0, 0, 0, f.m);
    for (let x = Math.min(x0, x1) + 0.2; x < Math.max(x0, x1) - 0.1; x += 0.22) b.boxAt(0.045, 0.84, 0.045, x, FY + 0.48, pz1 - 0.12, PAL.log2, 0, 0, 0, f.m);
    // side rails
    b.boxAt(0.09, 0.07, pz1 - pz0, s * (HW + 0.6), FY + 0.92, (pz0 + pz1) / 2, PAL.log, 0, 0, 0, f.m);
    b.boxAt(0.08, 0.06, pz1 - pz0 - 0.1, s * (HW + 0.6), FY + 0.03, (pz0 + pz1) / 2, PAL.log2, 0, 0, 0, f.m);
    for (let z = pz0 + 0.25; z < pz1 - 0.2; z += 0.22) b.boxAt(0.045, 0.84, 0.045, s * (HW + 0.6), FY + 0.48, z, PAL.log2, 0, 0, 0, f.m);
  }
  // skirt boards from the deck down into the ground along the porch front and sides (the ground falls away under it)
  {
    const skirt = (x, z, ry) => {
      const gy = groundY(f, x, z), top = FY - 0.15, bot = Math.min(gy - 0.12, top - 0.05);
      b.boxAt(0.19, top - bot, 0.03, x, (top + bot) / 2, z, PAL.plankDark.clone().multiplyScalar(0.72 + ((x * 37 + z * 11) % 1 + 1) % 1 * 0.12), ry, 0, 0, f.m);
    };
    for (let x = -HW - 0.6; x <= HW + 0.61; x += 0.2) if (Math.abs(x) > 0.9) skirt(x, pz1 + 0.005, 0);
    for (const sx of [-1, 1]) for (let z = pz0 + 0.1; z < pz1; z += 0.2) skirt(sx * (HW + 0.71), z, Math.PI / 2);
  }
  for (let i = 0; i < 3; i++) {
    b.boxAt(1.7, 0.06, 0.34, 0, FY - 0.22 - i * 0.2, pz1 + 0.17 + i * 0.32, PAL.plank, 0, 0, 0, f.m);
    b.boxAt(1.6, FY - 0.22 - i * 0.2 + 0.25, 0.3, 0, (FY - 0.25 - i * 0.2 - 0.25) / 2, pz1 + 0.18 + i * 0.32, PAL.plankDark.clone().multiplyScalar(0.8), 0, 0, 0, f.m);
  }
  // porch dressing: firewood stack, mat, broom, lantern bracket
  { // split firewood stacked against the wall: laid one by one along the row, each settling on the deck or the row
    // below (so they touch, no gaps to see through), the top row half used up
    const rng = ctx.rng, pile = makePile(() => FY + 0.012, f.m);
    for (let r = 0; r < 4; r++) {
      let x = 1.8 + (r % 2) * 0.07;
      const end = r === 3 ? 2.55 : 3.22;
      while (x < end) {
        const rr = 0.085 + rng() * 0.03;
        pile.drop(b, rng() < 0.12 ? 'round' : 'split', x, HD + 0.42 + (rng() - 0.5) * 0.05, (rng() - 0.5) * 0.12, rng, { len: 0.4 + rng() * 0.1, r: rr, bark: 0.4 });
        x += rr * 1.45 + rng() * 0.02;
      }
    }
  }
  b.boxAt(0.9, 0.015, 0.55, 0, FY + 0.01, HD + 0.5, C('#6a5a3a'), 0, 0, 0, f.m);
  b.beam(W(-1.1, FY + 0.02, HD + 0.25), W(-1.0, FY + 1.35, HD + 0.2), 0.03, PAL.plank);
  b.boxAt(0.22, 0.25, 0.05, -1.1, FY + 0.12, HD + 0.28, C('#b8a060'), 0, 0.15, 0, f.m);
  b.beam(W(0.85, FY + 2.15, HD + 0.16), W(0.85, FY + 2.15, HD + 0.42), 0.025, PAL.iron);
  b.beam(W(0.85, FY + 2.15, HD + 0.42), W(0.85, FY + 2.02, HD + 0.42), 0.012, PAL.iron);

  // stove pipe through the roof (exterior part)
  const SX = -2.72, SZ = -1.2;
  b.cylAt(0.078, 0.078, 1.15, 10, SX, roofY(SX) + 0.45, SZ, PAL.iron, 0, 0, 0, f.m);
  b.cylAt(0.16, 0.16, 0.05, 12, SX, roofY(SX) + 0.18, SZ, PAL.metal, 0, 0, 0, f.m);
  b.cylAt(0.01, 0.2, 0.12, 10, SX, roofY(SX) + 1.12, SZ, PAL.metal, 0, 0, 0, f.m);
  b.cylAt(0.12, 0.12, 0.04, 12, SX, TOP - 0.0 + RH * (1 - Math.abs(SX) / HW) - 0.02, SZ, PAL.metal, 0, 0, 0, f.m); // ceiling thimble

  // radio mast beside the cabin with antenna wire to the gable
  const mx = HW + 1.2, mz = -HD + 0.8;
  b.cylAt(0.05, 0.07, 8, 6, mx, 4, mz, PAL.metal, 0, 0, 0, f.m);
  b.boxAt(1.2, 0.04, 0.04, mx, 7.6, mz, PAL.metal, 0, 0, 0, f.m);
  b.beam(W(mx, 7.6, mz), W(0, roofY(0) + 0.1, -HD), 0.012, PAL.black, null, 3);
  for (const [dx, dz] of [[1.5, 0.8], [0.4, -1.6]]) b.beam(W(mx, 7, mz), W(mx + dx, 0, mz + dz), 0.008, PAL.black, null, 3);
  // rain barrel
  b.cylAt(0.32, 0.3, 0.85, 12, HW + 0.45, 0.42, HD - 0.4, C('#5a4a36'), 0, 0, 0, f.m);
  for (const y of [0.12, 0.72]) b.cylAt(0.335, 0.335, 0.04, 12, HW + 0.45, y, HD - 0.4, PAL.iron, 0, 0, 0, f.m);

  // ------------------------------------------------------------ INTERIOR
  const fy = FY;
  // bed --------------------------------------------------------
  const bx = -2.79, bz = -3.3;
  // where the camera goes when you lie down / get up (sleep sequence)
  POI.cabin.bed = {
    head: W(bx + 0.04, fy + 0.8, -3.74), look: W(bx + 0.1, fy + 2.7, -2.3), headDir: W(bx, fy, -4.5).sub(W(bx, fy, -3.0)).normalize(),
    sit: W(bx + 0.52, fy + 1.22, -3.05), sitLook: W(bx + 3.2, fy + 1.1, -2.6),
    stand: W(-1.6, fy, -2.7), standYaw: f.rot + Math.PI * 0.85,
  };
  for (const [x, z, h] of [[bx - 0.47, -4.26, 1.05], [bx + 0.47, -4.26, 1.05], [bx - 0.47, -2.34, 0.72], [bx + 0.47, -2.34, 0.72]]) b.boxAt(0.08, h, 0.08, x, fy + h / 2, z, PAL.trim, 0, 0, 0, f.m);
  for (const s of [-1, 1]) b.boxAt(0.05, 0.14, 1.9, bx + s * 0.47, fy + 0.3, bz, PAL.plankDark, 0, 0, 0, f.m);
  b.boxAt(0.88, 0.14, 0.05, bx, fy + 0.3, -2.34, PAL.plankDark, 0, 0, 0, f.m);
  for (let i = 0; i < 5; i++) b.boxAt(0.1, 0.55, 0.03, bx - 0.32 + i * 0.16, fy + 0.68, -4.26, PAL.plank, 0, 0, 0, f.m);
  b.boxAt(0.94, 0.08, 0.06, bx, fy + 1.0, -4.26, PAL.trim, 0, 0, 0, f.m);
  b.boxAt(0.88, 0.32, 0.04, bx, fy + 0.52, -2.34, PAL.plank, 0, 0, 0, f.m);
  b.boxAt(0.92, 0.2, 1.88, bx, fy + 0.46, bz, PAL.mattress, 0, 0, 0, f.m);
  b.boxAt(0.94, 0.025, 1.86, bx, fy + 0.57, bz, PAL.white, 0, 0, 0, f.m);
  b.addGeometry(blobGeometry(0.3, 1, ctx.rng, 0.05, 0.32), mat4(bx, fy + 0.64, -3.98, 0, 1.0, 1, 0.62).premultiply(f.m), C('#efe8d8'));
  const blanketParts = [
    texturedBox(ctx.root, T.plaid(), f, 0.98, 0.05, 1.32, bx, fy + 0.6, -2.98),
    texturedBox(ctx.root, T.plaid(), f, 0.98, 0.09, 0.2, bx, fy + 0.63, -3.66),
    texturedBox(ctx.root, T.plaid(), f, 0.03, 0.3, 1.32, bx - 0.49, fy + 0.45, -2.98),
    texturedBox(ctx.root, T.plaid(), f, 0.03, 0.3, 1.32, bx + 0.49, fy + 0.45, -2.98),
  ];
  texturedBox(ctx.root, T.quilt(), f, 0.82, 0.11, 0.34, bx, fy + 0.68, -2.55, 0.04);
  // nightstand
  const nx = -1.96, nz = -4.05;
  b.boxAt(0.46, 0.5, 0.4, nx, fy + 0.27, nz, PAL.plank, 0, 0, 0, f.m);
  b.boxAt(0.5, 0.04, 0.44, nx, fy + 0.54, nz, PAL.trim, 0, 0, 0, f.m);
  b.boxAt(0.4, 0.15, 0.02, nx, fy + 0.4, nz + 0.205, PAL.plankDark, 0, 0, 0, f.m);
  b.cylAt(0.018, 0.018, 0.025, 8, nx, fy + 0.4, nz + 0.225, PAL.brass, Math.PI / 2, 0, 0, f.m);
  b.cylAt(0.05, 0.05, 0.035, 12, nx + 0.12, fy + 0.62, nz + 0.05, C('#3a5a6a'), Math.PI / 2, 0.4, 0, f.m); // alarm clock
  { const face = new THREE.Mesh(new THREE.CircleGeometry(0.042, 24), new THREE.MeshLambertMaterial({ map: Pp.clockFace('alarm') }));
    face.position.copy(W(nx + 0.12 + 0.0185 * Math.sin(0.4), fy + 0.62, nz + 0.05 + 0.0185 * Math.cos(0.4))); face.rotation.set(0, f.rot + 0.4, 0, 'YXZ'); ctx.root.add(face); }
  for (const s of [-1, 1]) b.cylAt(0.018, 0.018, 0.02, 8, nx + 0.12 + s * 0.035, fy + 0.67, nz + 0.05, PAL.brass, 0, 0, 0, f.m);
  b.boxAt(0.17, 0.13, 0.015, nx - 0.08, fy + 0.63, nz - 0.1, PAL.trim, 0.25, -0.15, 0, f.m);
  texturedPlane(ctx.root, T.photo(), f, nx - 0.078, fy + 0.632, nz - 0.091, 0.25, 0.14, 0.105, { rx: -0.15 });

  // cork board, calendar, posters ------------------------------
  b.boxAt(1.32, 0.9, 0.03, -0.9, fy + 1.55, -4.345, PAL.trim, 0, 0, 0, f.m);
  texturedPlane(ctx.root, Pp.corkBoardDetailed((t, draw) => T.withArt('dock_polaroid', t, draw)), f, -0.9, fy + 1.55, -4.325, 0, 1.25, 0.83);
  texturedPlane(ctx.root, T.calendar(), f, 2.78, fy + 1.55, -4.33, 0.02, 0.32, 0.47);
  b.cylAt(0.006, 0.006, 0.03, 4, 2.78, fy + 1.79, -4.33, PAL.iron, Math.PI / 2, 0, 0, f.m);
  b.boxAt(0.04, 0.5, 0.64, -HW + 0.16, fy + 1.6, 2.95, PAL.trim, 0, 0, 0, f.m);
  texturedPlane(ctx.root, T.fireDangerSign(), f, -HW + 0.185, fy + 1.6, 2.95, Math.PI / 2, 0.6, 0.45);
  texturedPlane(ctx.root, T.poster(), f, HW - 0.15, fy + 1.45, -2.32, -Math.PI / 2, 0.42, 0.59);

  // radio desk -------------------------------------------------
  const dx = 1.4, dz = -3.98, dt = fy + 0.76;
  b.boxAt(1.92, 0.045, 0.74, dx, dt - 0.022, dz, PAL.plank, 0, 0, 0, f.m);
  b.boxAt(1.92, 0.08, 0.02, dx, dt - 0.08, dz + 0.36, PAL.trim, 0, 0, 0, f.m);
  for (const z of [dz - 0.32, dz + 0.32]) b.boxAt(0.06, 0.74, 0.06, dx - 0.9, fy + 0.37, z, PAL.trim, 0, 0, 0, f.m);
  b.boxAt(0.48, 0.72, 0.68, dx + 0.7, fy + 0.36, dz, PAL.plankDark, 0, 0, 0, f.m);
  for (let i = 0; i < 3; i++) {
    b.boxAt(0.44, 0.2, 0.02, dx + 0.7, fy + 0.13 + i * 0.235, dz + 0.345, PAL.plank, 0, 0, 0, f.m);
    b.boxAt(0.1, 0.018, 0.025, dx + 0.7, fy + 0.15 + i * 0.235, dz + 0.36, PAL.brass, 0, 0, 0, f.m);
  }
  b.boxAt(1.4, 0.5, 0.02, dx - 0.22, fy + 0.45, dz - 0.33, PAL.plankDark, 0, 0, 0, f.m);
  // base radio
  const rx = 0.98, rz = -4.12;
  b.boxAt(0.62, 0.3, 0.36, rx, dt + 0.15, rz, C('#3e423e'), 0, 0, 0, f.m);
  b.boxAt(0.64, 0.02, 0.38, rx, dt + 0.31, rz, C('#2a2c2a'), 0, 0, 0, f.m);
  for (const s of [-1, 1]) b.boxAt(0.02, 0.06, 0.24, rx + s * 0.33, dt + 0.24, rz, PAL.metal, 0, 0, 0, f.m);
  texturedPlane(ctx.root, T.radioPanel(), f, rx, dt + 0.15, rz + 0.182, 0, 0.6, 0.29);
  b.boxAt(0.2, 0.2, 0.16, rx - 0.45, dt + 0.1, rz + 0.02, C('#2e302e'), 0.2, 0, 0, f.m); // speaker
  b.cylAt(0.075, 0.075, 0.01, 14, rx - 0.45 + 0.02, dt + 0.11, rz + 0.1, C('#4a4a46'), Math.PI / 2, 0.2, 0, f.m);
  b.beam(W(rx, dt + 0.2, rz - 0.18), W(rx + 0.1, dt + 0.2, -4.33), 0.012, PAL.black, null, 3);
  b.beam(W(rx + 0.1, dt + 0.2, -4.33), W(rx + 0.1, TOP - 0.1, -4.33), 0.012, PAL.black, null, 3);
  // microphone on stand
  b.cylAt(0.07, 0.08, 0.025, 14, 1.55, dt + 0.012, -3.82, PAL.iron, 0, 0, 0, f.m);
  b.cylAt(0.008, 0.008, 0.2, 6, 1.55, dt + 0.11, -3.82, PAL.metal, 0, 0, 0, f.m);
  b.cylAt(0.032, 0.03, 0.11, 10, 1.55, dt + 0.23, -3.8, C('#2a2a2a'), 1.1, 0, 0, f.m);
  b.beam(W(1.55, dt + 0.01, -3.85), W(1.2, dt + 0.01, -4.0), 0.01, PAL.black, null, 3);
  // headphones
  for (const s of [-1, 1]) b.cylAt(0.045, 0.045, 0.035, 10, 1.78 + s * 0.08, dt + 0.02, -4.16, PAL.black, 0, 0, 0, f.m);
  b.beam(W(1.7, dt + 0.04, -4.16), W(1.78, dt + 0.13, -4.18), 0.012, PAL.metal, null, 3);
  b.beam(W(1.78, dt + 0.13, -4.18), W(1.86, dt + 0.04, -4.16), 0.012, PAL.metal, null, 3);
  // pencil cup and coffee (the open station log is in cabinDress.js)
  b.cylAt(0.04, 0.035, 0.11, 10, 0.58, dt + 0.055, -4.18, C('#7a3a2a'), 0, 0, 0, f.m);
  for (let i = 0; i < 4; i++) b.beam(W(0.58 + (i - 1.5) * 0.012, dt + 0.05, -4.18), W(0.58 + (i - 1.5) * 0.03, dt + 0.2, -4.18 + (i % 2) * 0.02), 0.008, i % 2 ? PAL.yellow : PAL.red, null, 4);
  b.cylAt(0.042, 0.04, 0.09, 12, 2.18, dt + 0.045, -3.7, C('#e8e4dc'), 0, 0, 0, f.m);
  b.cylAt(0.043, 0.043, 0.012, 12, 2.18, dt + 0.085, -3.7, C('#3a5a8a'), 0, 0, 0, f.m);
  b.boxAt(0.015, 0.05, 0.012, 2.23, dt + 0.05, -3.7, C('#e8e4dc'), 0, 0, 0, f.m);
  // banker's lamp
  const lx = 2.2, lz = -4.16;
  b.boxAt(0.16, 0.02, 0.1, lx, dt + 0.01, lz, PAL.brass, 0, 0, 0, f.m);
  b.cylAt(0.008, 0.008, 0.28, 6, lx, dt + 0.15, lz, PAL.brass, 0, 0, 0, f.m);
  const deskShadeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.06, 0.18, 0.08), side: THREE.DoubleSide });
  const deskShade = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.32, 14, 1, true, 0, Math.PI), deskShadeMat);
  deskShade.position.copy(W(lx, dt + 0.3, lz + 0.01));
  deskShade.rotation.set(0, f.rot, Math.PI / 2, 'YXZ');
  ctx.root.add(deskShade);
  const deskBulb = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 0.1, 0.08) }));
  deskBulb.position.copy(W(lx, dt + 0.27, lz + 0.01));
  deskBulb.rotation.set(0, f.rot, Math.PI / 2, 'YXZ');
  ctx.root.add(deskBulb);
  const deskLight = new THREE.PointLight(0xffd8a0, 0, 4.5, 1.8);
  deskLight.position.copy(W(lx, dt + 0.2, lz + 0.12));
  ctx.root.add(deskLight);

  // desk chair (separate so it can be knocked over in the ransacked state)
  const dcb = new GeoBuilder();
  chair(dcb, f, 1.38, fy, -3.25, Math.PI);
  const deskChair = new THREE.Mesh(dcb.build(), ctx.mat);
  deskChair.castShadow = true; deskChair.receiveShadow = true;
  ctx.root.add(deskChair);

  // bookshelf ---------------------------------------------------
  const sx = 3.17, szc = -3.375, sh = 1.95, sw = 1.25;
  for (const z of [szc - sw / 2, szc + sw / 2]) b.boxAt(0.34, sh, 0.035, sx, fy + sh / 2, z, PAL.plankDark, 0, 0, 0, f.m);
  b.boxAt(0.02, sh, sw, sx + 0.17, fy + sh / 2, szc, PAL.trim, 0, 0, 0, f.m);
  const shelvesY = [0.05, 0.46, 0.86, 1.26, 1.66, 1.94];
  for (const y of shelvesY) b.boxAt(0.34, 0.03, sw, sx, fy + y, szc, PAL.plank, 0, 0, 0, f.m);
  const bookCols = ['#6a2a24', '#2a3a5a', '#3a5a3a', '#a8782a', '#5a3a28', '#c8bca0', '#7a4a5a', '#2a2a2a', '#4a6a7a', '#8a5a2a'].map(C);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const special = {};
  // books stand flush with the shelf front so one painted strip per shelf carries every spine (titles, bands)
  const front = sx - 0.17;
  for (let si = 0; si < 4; si++) {
    let z = szc - sw / 2 + 0.05;
    const y0 = fy + shelvesY[si] + 0.015;
    const strip = [];
    while (z < szc + sw / 2 - 0.08) {
      if (si === 2 && z > szc + 0.1 && z < szc + 0.5) { z += 0.4; continue; } // gap for the tape player
      const w = 0.025 + rnd() * 0.035, h = 0.17 + rnd() * 0.11, d = 0.15 + rnd() * 0.07;
      const lean = rnd() < 0.08 ? 0.25 : 0;
      if (rnd() < 0.06) { // a flat stack
        for (let k = 0; k < 3; k++) b.boxAt(d, 0.035, 0.18 + rnd() * 0.04, front + d / 2, y0 + 0.018 + k * 0.036, z + 0.1, bookCols[(si * 3 + k) % bookCols.length], 0, 0, 0, f.m);
        z += 0.24; continue;
      }
      const col = bookCols[Math.floor(rnd() * bookCols.length)].clone().multiplyScalar(0.85 + rnd() * 0.25);
      b.boxAt(d, h, w, front + d / 2 + (lean ? 0.02 : 0), y0 + h / 2, z + w / 2, col, 0, lean, 0, f.m);
      if (!lean) strip.push({ u0: z - (szc - sw / 2), u1: z + w - (szc - sw / 2), h, color: col });
      z += w + 0.004 + (lean ? 0.06 : 0);
    }
    const sp = texturedPlane(ctx.root, Pp.spineStrip('s' + si, strip, sw, 0.3), f, front - 0.0015, y0 + 0.15, szc, -Math.PI / 2, sw, 0.3, { transparent: true });
    sp.material.alphaTest = 0.5; sp.material.transparent = false;
  }
  // the three readable books stand slightly proud on the lowest shelf
  const specials = [['book_birds', '#3a5a3a', 0.06, 0.26, 'Birds of the Cascades'], ['book_manual', '#5a5e5a', 0.045, 0.28, 'VHF Relay Field Manual'], ['book_lily', '#d8a830', 0.03, 0.21, 'The Little Lighthouse']];
  const spStrip = [];
  specials.forEach(([id, col, w, h, title], i) => {
    const z = szc - 0.4 + i * 0.32;
    b.boxAt(0.2, h, w, sx - 0.08, fy + shelvesY[4] + 0.015 + h / 2, z, C(col), 0, 0, 0, f.m);
    special[id] = W(sx - 0.2, fy + shelvesY[4] + h / 2, z);
    spStrip.push({ u0: z - w / 2 - (szc - sw / 2), u1: z + w / 2 - (szc - sw / 2), h, color: C(col), title, style: 0 });
  });
  { const sp = texturedPlane(ctx.root, Pp.spineStrip('special', spStrip, sw, 0.3), f, sx - 0.1815, fy + shelvesY[4] + 0.015 + 0.15, szc, -Math.PI / 2, sw, 0.3, { transparent: true }); sp.material.alphaTest = 0.5; sp.material.transparent = false; }
  // tape player on the shelf
  const tpz = szc + 0.3, tpy = fy + shelvesY[2] + 0.015;
  b.boxAt(0.18, 0.16, 0.36, sx - 0.02, tpy + 0.08, tpz, C('#2a2a2c'), 0, 0, 0, f.m);
  for (const s of [-1, 1]) b.cylAt(0.05, 0.05, 0.01, 12, sx - 0.115, tpy + 0.08, tpz + s * 0.11, C('#4a4a4a'), 0, 0, Math.PI / 2, f.m);
  b.boxAt(0.01, 0.05, 0.1, sx - 0.115, tpy + 0.1, tpz, C('#8a8a7a'), 0, 0, 0, f.m);
  b.beam(W(sx - 0.02, tpy + 0.16, tpz - 0.14), W(sx - 0.02, tpy + 0.24, tpz + 0.14), 0.012, PAL.metal, null, 3);
  // jar + tin on top shelf
  b.cylAt(0.06, 0.06, 0.16, 10, sx - 0.02, fy + shelvesY[5] + 0.095, szc - 0.4, C('#9ab0a8'), 0, 0, 0, f.m);
  b.cylAt(0.07, 0.07, 0.1, 10, sx - 0.02, fy + shelvesY[5] + 0.065, szc + 0.3, C('#a83a2a'), 0, 0, 0, f.m);

  // kitchen -----------------------------------------------------
  const kx = 3.06, kz = 0.2, kl = 4.2, kt = fy + 0.9;
  b.boxAt(0.58, 0.86, kl, kx, fy + 0.43, kz, PAL.plankDark, 0, 0, 0, f.m);
  b.boxAt(0.04, 0.1, kl, kx - 0.29, fy + 0.05, kz, PAL.trim, 0, 0, 0, f.m);
  for (let i = 0; i < 7; i++) {
    const z = kz - kl / 2 + 0.3 + i * 0.6;
    b.boxAt(0.02, 0.62, 0.54, kx - 0.3, fy + 0.5, z, PAL.plank.clone().multiplyScalar(0.95 + (i % 2) * 0.05), 0, 0, 0, f.m);
    b.boxAt(0.02, 0.5, 0.42, kx - 0.31, fy + 0.5, z, PAL.plank.clone().multiplyScalar(0.85), 0, 0, 0, f.m);
    b.cylAt(0.015, 0.015, 0.03, 8, kx - 0.33, fy + 0.68, z + 0.18, PAL.iron, 0, 0, Math.PI / 2, f.m);
  }
  b.boxAt(0.64, 0.05, kl + 0.04, kx - 0.02, kt + 0.025, kz, C('#a07848'), 0, 0, 0, f.m);
  // sink + hand pump
  b.boxAt(0.44, 0.06, 0.52, kx - 0.03, kt + 0.04, 0.8, PAL.enamel, 0, 0, 0, f.m);
  b.boxAt(0.36, 0.02, 0.44, kx - 0.03, kt + 0.065, 0.8, C('#9a9a94'), 0, 0, 0, f.m);
  const pz = 1.2;
  b.cylAt(0.05, 0.06, 0.32, 10, kx + 0.12, kt + 0.21, pz, C('#2a4a3a'), 0, 0, 0, f.m);
  b.beam(W(kx + 0.12, kt + 0.3, pz), W(kx - 0.05, kt + 0.28, pz - 0.05), 0.04, C('#2a4a3a'), null, 6);
  b.beam(W(kx + 0.12, kt + 0.4, pz), W(kx + 0.12, kt + 0.55, pz + 0.3), 0.025, PAL.iron, null, 4);
  b.cylAt(0.04, 0.04, 0.03, 8, kx + 0.12, kt + 0.39, pz, PAL.iron, 0, 0, 0, f.m);
  // camp stove + percolator
  // a worn two-burner camp stove: olive case with scuffed edges, lid and side wings up as windscreens, chrome grate,
  // the red fuel tank across the front with its pump and valve; a speckled-enamel percolator on the front burner
  const olive = C('#46553a'), oliveD = C('#2f3a28'), chrome = C('#a8aca8'), tankR = C('#7a2e24');
  b.boxAt(0.32, 0.1, 0.52, kx - 0.02, kt + 0.1, 1.9, olive, 0, 0, 0, f.m);
  b.boxAt(0.33, 0.012, 0.53, kx - 0.02, kt + 0.152, 1.9, oliveD, 0, 0, 0, f.m); // rim
  b.boxAt(0.014, 0.3, 0.52, kx + 0.15, kt + 0.3, 1.9, olive, 0, 0, -0.12, f.m); // lid, propped open at the back
  b.boxAt(0.012, 0.28, 0.48, kx + 0.14, kt + 0.3, 1.9, oliveD, 0, 0, -0.12, f.m);
  for (const s of [-1, 1]) b.boxAt(0.3, 0.13, 0.012, kx - 0.03, kt + 0.21, 1.9 + s * 0.265, olive, 0, s * 0.18, 0, f.m); // side wings
  for (const z of [1.78, 2.02]) { b.cylAt(0.08, 0.08, 0.01, 12, kx - 0.02, kt + 0.155, z, PAL.black, 0, 0, 0, f.m); b.cylAt(0.04, 0.04, 0.012, 10, kx - 0.02, kt + 0.16, z, C('#5a5a5a'), 0, 0, 0, f.m); }
  for (let i = 0; i < 5; i++) b.boxAt(0.28, 0.008, 0.008, kx - 0.02, kt + 0.168, 1.7 + i * 0.1, chrome, 0, 0, 0, f.m); // grate
  b.cylAt(0.042, 0.042, 0.26, 10, kx - 0.2, kt + 0.1, 1.9, tankR, Math.PI / 2, 0, 0, f.m); // fuel tank
  b.cylAt(0.012, 0.012, 0.07, 6, kx - 0.2, kt + 0.1, 2.06, chrome, Math.PI / 2, 0, 0, f.m); // pump
  b.cylAt(0.018, 0.018, 0.02, 8, kx - 0.2, kt + 0.1, 2.1, PAL.black, Math.PI / 2, 0, 0, f.m);
  b.cylAt(0.016, 0.016, 0.03, 8, kx - 0.2, kt + 0.15, 1.82, PAL.black, 0, 0, 0, f.m); // valve knob
  const enamel = C('#33465c'), enamelL = C('#d8dcd8');
  b.cylAt(0.055, 0.07, 0.24, 12, kx - 0.02, kt + 0.28, 1.78, enamel, 0, 0, 0, f.m);
  for (let i = 0; i < 14; i++) { const a = i * 2.4, y = kt + 0.18 + (i % 5) * 0.045; b.boxAt(0.008, 0.008, 0.004, kx - 0.02 + Math.cos(a) * 0.063, y, 1.78 + Math.sin(a) * 0.063, enamelL, -a, 0, 0, f.m); } // speckles
  b.cylAt(0.05, 0.056, 0.015, 12, kx - 0.02, kt + 0.405, 1.78, enamel, 0, 0, 0, f.m); // lid
  b.cylAt(0.02, 0.025, 0.04, 8, kx - 0.02, kt + 0.43, 1.78, C('#c8d0d8'), 0, 0, 0, f.m); // glass knob
  b.beam(W(kx - 0.02, kt + 0.32, 1.85), W(kx - 0.02, kt + 0.22, 1.86), 0.02, PAL.black, null, 4);
  b.beam(W(kx - 0.02, kt + 0.3, 1.71), W(kx - 0.12, kt + 0.36, 1.68), 0.018, enamel, null, 4);
  // dish rack + plates + cups
  b.boxAt(0.3, 0.02, 0.4, kx - 0.05, kt + 0.06, -0.2, PAL.metal, 0, 0, 0, f.m);
  for (let i = 0; i < 4; i++) b.cylAt(0.11, 0.11, 0.015, 14, kx - 0.05, kt + 0.17, -0.34 + i * 0.07, PAL.enamel, Math.PI / 2, 0, 0, f.m);
  b.cylAt(0.04, 0.035, 0.08, 10, kx - 0.08, kt + 0.11, -0.02, C('#3a5a8a'), 0, 0, 0, f.m);
  // bread board
  b.boxAt(0.25, 0.02, 0.38, kx - 0.04, kt + 0.06, -0.95, C('#b88a5a'), 0.1, 0, 0, f.m);
  { const loaf = C('#b8783a'), crumb = C('#ead8b0');
    b.addGeometry(new THREE.CylinderGeometry(0.065, 0.065, 0.2, 14), mat4(kx - 0.04, kt + 0.115, -1.0, 0, 1, 1, 0.75, Math.PI / 2).premultiply(f.m), loaf);
    b.boxAt(0.096, 0.05, 0.2, kx - 0.04, kt + 0.095, -1.0, loaf, 0, 0, 0, f.m);
    for (let i = 0; i < 4; i++) b.boxAt(0.1, 0.006, 0.012, kx - 0.04, kt + 0.168, -1.07 + i * 0.045, C('#8a5428'), 0, 0, 0.3, f.m); // scoring
    b.boxAt(0.094, 0.1, 0.004, kx - 0.04, kt + 0.11, -0.898, crumb, 0, 0, 0, f.m); // cut face
    b.boxAt(0.1, 0.012, 0.1, kx - 0.02, kt + 0.078, -0.84, crumb, 0.5, 1.45, 0, f.m); // a slice, fallen over
  }
  // wall shelves with cans & jars
  for (const y of [fy + 1.45, fy + 1.85]) {
    b.boxAt(0.24, 0.025, 1.7, HW - 0.26, y, -1.05, PAL.plank, 0, 0, 0, f.m);
    for (const z of [-1.8, -0.3]) b.boxAt(0.2, 0.03, 0.03, HW - 0.26, y - 0.06, z, PAL.iron, 0, 0, 0.6, f.m);
  }
  // hanging utensil rail with pot and pan
  b.cylAt(0.01, 0.01, 0.8, 6, HW - 0.2, fy + 1.62, 1.95, PAL.iron, Math.PI / 2, 0, 0, f.m);
  b.cylAt(0.13, 0.12, 0.12, 14, HW - 0.24, fy + 1.33, 1.75, C('#2a2a2a'), 0, 0, 0, f.m);
  b.beam(W(HW - 0.2, fy + 1.62, 1.75), W(HW - 0.24, fy + 1.4, 1.75), 0.008, PAL.iron, null, 3);
  b.cylAt(0.11, 0.11, 0.03, 14, HW - 0.2, fy + 1.3, 2.12, C('#1e1e1e'), 0, 0, Math.PI / 2, f.m);
  b.beam(W(HW - 0.2, fy + 1.62, 2.12), W(HW - 0.2, fy + 1.42, 2.12), 0.02, C('#1e1e1e'), null, 4);
  b.beam(W(HW - 0.2, fy + 1.6, 2.28), W(HW - 0.22, fy + 1.3, 2.28), 0.012, PAL.metal, null, 4);
  b.cylAt(0.035, 0.03, 0.025, 10, HW - 0.22, fy + 1.29, 2.28, PAL.metal, 0, 0, 0, f.m);

  // wood stove on a brick heat shield ---------------------------
  for (let r = 0; r < 22; r++) for (let c = 0; c < 7; c++) {
    const z = SZ - 0.7 + c * 0.2 + (r % 2) * 0.1 - 0.05;
    if (z > SZ + 0.72 || z < SZ - 0.72) continue;
    b.boxAt(0.05, 0.065, 0.185, -HW + 0.17, fy + 0.04 + r * 0.075, z, PAL.brick.clone().multiplyScalar(0.8 + ((r * 7 + c * 3) % 5) * 0.06), 0, 0, 0, f.m);
  }
  b.boxAt(0.035, 1.66, 1.42, -HW + 0.145, fy + 0.84, SZ, C('#5e5246'), 0, 0, 0, f.m); // mortar
  b.boxAt(1.2, 0.04, 1.25, SX + 0.12, fy + 0.02, SZ, PAL.stoneDark, 0, 0, 0, f.m);
  for (const [ox, oz] of [[-0.25, -0.2], [0.25, -0.2], [-0.25, 0.2], [0.25, 0.2]]) b.cylAt(0.025, 0.035, 0.2, 6, SX + ox, fy + 0.12, SZ + oz, PAL.iron, 0, 0, 0, f.m);
  b.boxAt(0.62, 0.48, 0.52, SX, fy + 0.46, SZ, PAL.iron, 0, 0, 0, f.m);
  b.boxAt(0.68, 0.04, 0.58, SX, fy + 0.72, SZ, C('#1a1816'), 0, 0, 0, f.m);
  b.boxAt(0.66, 0.03, 0.56, SX, fy + 0.22, SZ, C('#1a1816'), 0, 0, 0, f.m);
  b.boxAt(0.02, 0.3, 0.34, SX + 0.315, fy + 0.46, SZ, C('#302c28'), 0, 0, 0, f.m); // door
  b.beam(W(SX + 0.335, fy + 0.5, SZ - 0.12), W(SX + 0.36, fy + 0.5, SZ - 0.02), 0.018, PAL.metal, null, 4);
  for (const s of [-1, 1]) b.cylAt(0.02, 0.02, 0.04, 6, SX + 0.33, fy + 0.46 + s * 0.11, SZ + 0.16, PAL.iron, 0, 0, Math.PI / 2, f.m);
  b.cylAt(0.1, 0.1, 0.06, 12, SX, fy + 0.77, SZ, PAL.iron, 0, 0, 0, f.m);
  b.cylAt(0.075, 0.075, roofY(SX) - (fy + 0.78), 10, SX, (roofY(SX) + fy + 0.78) / 2, SZ, C('#1e1c1a'), 0, 0, 0, f.m);
  b.cylAt(0.085, 0.085, 0.04, 10, SX, fy + 1.4, SZ, PAL.iron, 0, 0, 0, f.m); // damper collar
  // kettle on the stove
  { const kx0 = SX - 0.1, kz0 = SZ + 0.12, ky = fy + 0.74, kc = C('#2e4a6a'), kd = C('#1e2a3a');
    b.cylAt(0.1, 0.115, 0.13, 18, kx0, ky + 0.065, kz0, kc, 0, 0, 0, f.m);
    b.cylAt(0.075, 0.1, 0.035, 18, kx0, ky + 0.147, kz0, kc, 0, 0, 0, f.m);
    b.cylAt(0.04, 0.045, 0.018, 14, kx0, ky + 0.173, kz0, kd, 0, 0, 0, f.m);
    b.cylAt(0.014, 0.014, 0.018, 8, kx0, ky + 0.19, kz0, PAL.black, 0, 0, 0, f.m);
    b.cylAt(0.116, 0.116, 0.008, 18, kx0, ky + 0.004, kz0, kd, 0, 0, 0, f.m);
    b.beam(W(kx0, ky + 0.06, kz0 + 0.09), W(kx0, ky + 0.15, kz0 + 0.2), 0.026, kc, null, 6); // spout
    for (let i = 0; i < 6; i++) { const a0 = Math.PI * (i / 6), a1 = Math.PI * ((i + 1) / 6); b.beam(W(kx0 + Math.cos(a0) * 0.08, ky + 0.16 + Math.sin(a0) * 0.1, kz0), W(kx0 + Math.cos(a1) * 0.08, ky + 0.16 + Math.sin(a1) * 0.1, kz0), 0.012, PAL.black, null, 4); }
    for (let i = 0; i < 26; i++) b.cylAt(0.004, 0.004, 0.003, 4, kx0 + Math.cos(i * 2.4) * 0.105, ky + 0.02 + ((i * 0.37) % 1) * 0.1, kz0 + Math.sin(i * 2.4) * 0.105, C('#e8e4dc'), Math.PI / 2, -i * 2.4 + Math.PI / 2, 0, f.m); // enamel chips
  }
  const stoveGlowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 0, 0) });
  const stoveGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.08), stoveGlowMat);
  stoveGlow.position.copy(W(SX + 0.327, fy + 0.56, SZ));
  stoveGlow.rotation.y = f.rot + Math.PI / 2;
  ctx.root.add(stoveGlow);
  const stoveLight = new THREE.PointLight(0xff8a3a, 0, 6, 1.8);
  stoveLight.position.copy(W(SX + 0.6, fy + 0.5, SZ));
  ctx.root.add(stoveLight);
  // firewood box + poker stand
  b.boxAt(0.52, 0.32, 0.4, SX + 0.0, fy + 0.16, SZ + 0.95, PAL.plankDark, 0, 0, 0, f.m);
  { // a jumble of split pine in the box (local axis z of a piece runs along the box: turn it a quarter)
    const rng = ctx.rng;
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Matrix4().compose(V(SX + (rng() - 0.5) * 0.04, fy + 0.3 + Math.floor(i / 4) * 0.075 + rng() * 0.02, SZ + 0.8 + (i % 4) * 0.1 + (rng() - 0.5) * 0.02), new THREE.Quaternion().setFromEuler(new THREE.Euler((rng() - 0.5) * 0.25, Math.PI / 2 + (rng() - 0.5) * 0.3, rng() * 6.28, 'YXZ')), V(1, 1, 1)).premultiply(f.m);
      splitPiece(b, m, rng, 0.42 + rng() * 0.06, 0.065 + rng() * 0.02);
    }
  }
  b.cylAt(0.07, 0.08, 0.02, 10, SX + 0.05, fy + 0.01, SZ - 0.62, PAL.iron, 0, 0, 0, f.m);
  b.cylAt(0.01, 0.01, 0.75, 6, SX + 0.05, fy + 0.38, SZ - 0.62, PAL.iron, 0, 0, 0, f.m);
  for (let i = 0; i < 3; i++) b.beam(W(SX + 0.05, fy + 0.72, SZ - 0.62), W(SX + 0.02 + i * 0.03, fy + 0.05, SZ - 0.62 + (i - 1) * 0.05), 0.012, PAL.iron, null, 4);

  // armchair + side table --------------------------------------
  const af = subFrame(f, -1.55, fy, -0.55, -Math.PI / 2);
  const leather = PAL.leather;
  for (const [x, z] of [[-0.3, -0.28], [0.3, -0.28], [-0.3, 0.28], [0.3, 0.28]]) b.cylAt(0.025, 0.02, 0.14, 6, x, 0.07, z, PAL.trim, 0, 0, 0, af.m);
  b.boxAt(0.72, 0.18, 0.7, 0, 0.23, 0.02, leather, 0, 0, 0, af.m);
  b.boxAt(0.56, 0.12, 0.58, 0, 0.38, 0.05, leather.clone().multiplyScalar(1.1), 0, 0, 0, af.m);
  b.boxAt(0.72, 0.62, 0.16, 0, 0.6, -0.3, leather, -0.0, -0.12, 0, af.m);
  for (const s of [-1, 1]) b.boxAt(0.12, 0.26, 0.68, s * 0.31, 0.43, 0.02, leather.clone().multiplyScalar(0.92), 0, 0, 0, af.m);
  texturedBox(ctx.root, T.plaid('#2a4a3a', '#141c18', '#5a7a5a'), af, 0.42, 0.05, 0.32, 0.06, 0.465, 0.12, 0.25, 0, 0);
  b.cylAt(0.22, 0.22, 0.03, 16, -1.45 + 0.0, fy + 0.6, 0.35, PAL.plank, 0, 0, 0, f.m);
  b.cylAt(0.03, 0.04, 0.58, 8, -1.45, fy + 0.3, 0.35, PAL.trim, 0, 0, 0, f.m);
  b.cylAt(0.16, 0.18, 0.025, 12, -1.45, fy + 0.012, 0.35, PAL.trim, 0, 0, 0, f.m);
  b.cylAt(0.04, 0.035, 0.09, 10, -1.36, fy + 0.66, 0.43, C('#e8e4dc'), 0, 0, 0, f.m);

  // braided oval rug
  const rugCols = [C('#7a3a30'), C('#b8925a'), C('#4a5a4a'), C('#a8603a'), C('#d8c4a0'), C('#5a3a2a')];
  for (let i = 0; i < 7; i++) {
    const r = 1.0 - i * 0.135;
    b.addGeometry(new THREE.CylinderGeometry(r, r, 0.012, 40), mat4(-1.0, fy + 0.008 + i * 0.0015, -0.9, 0, 1.3, 1, 0.9).premultiply(f.m), rugCols[i % rugCols.length]);
  }

  // dining table + chairs + hanging lantern --------------------
  const tx = 0.7, tz = 1.5, tt = fy + 0.76;
  b.boxAt(1.22, 0.05, 0.82, tx, tt - 0.025, tz, PAL.plank, 0, 0, 0, f.m);
  b.boxAt(1.1, 0.08, 0.7, tx, tt - 0.09, tz, PAL.plankDark, 0, 0, 0, f.m);
  for (const [ox, oz] of [[-0.52, -0.33], [0.52, -0.33], [-0.52, 0.33], [0.52, 0.33]]) b.cylAt(0.035, 0.028, 0.72, 8, tx + ox, fy + 0.36, tz + oz, PAL.trim, 0, 0, 0, f.m);
  b.cylAt(0.04, 0.035, 0.09, 10, tx - 0.42, tt + 0.045, tz - 0.22, C('#3a5a8a'), 0, 0, 0, f.m);
  b.cylAt(0.036, 0.036, 0.004, 10, tx - 0.42, tt + 0.08, tz - 0.22, C('#3a2414'), 0, 0, 0, f.m); // cold coffee
  const tableChairA = new GeoBuilder(); chair(tableChairA, f, tx - 0.85, fy, tz, Math.PI / 2);
  const tableChairB = new GeoBuilder(); chair(tableChairB, f, tx + 0.85, fy, tz + 0.05, -Math.PI / 2);
  for (const cb of [tableChairA, tableChairB]) { const m = new THREE.Mesh(cb.build(), ctx.mat); m.castShadow = true; m.receiveShadow = true; ctx.root.add(m); }
  // lantern hanging from the tie beam
  const hlY = fy + 2.0;
  b.beam(W(tx, TOP - 0.04, tz), W(tx, hlY + 0.3, tz), 0.01, PAL.iron, null, 3);
  b.cylAt(0.1, 0.12, 0.05, 12, tx, hlY - 0.12, tz, C('#7a2a22'), 0, 0, 0, f.m);
  b.cylAt(0.06, 0.1, 0.07, 12, tx, hlY + 0.18, tz, C('#7a2a22'), 0, 0, 0, f.m);
  for (const s of [-1, 1]) b.beam(W(tx + s * 0.1, hlY - 0.1, tz), W(tx + s * 0.08, hlY + 0.15, tz), 0.01, C('#7a2a22'), null, 3);
  const lanternGlowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 0.18, 0.15), transparent: true, opacity: 0.85 });
  // globe chimney (lathe), burner + wick inside, wire guard around it
  const globePts = [[0.05, -0.1], [0.072, -0.06], [0.085, 0.0], [0.08, 0.06], [0.06, 0.11], [0.045, 0.14]].map(([r, y]) => new THREE.Vector2(r, y));
  const lanternGlass = new THREE.Mesh(new THREE.LatheGeometry(globePts, 18), lanternGlowMat);
  lanternGlass.position.copy(W(tx, hlY + 0.0, tz));
  lanternGlass.renderOrder = 3;
  b.cylAt(0.035, 0.04, 0.03, 12, tx, hlY - 0.085, tz, PAL.brass, 0, 0, 0, f.m);
  b.boxAt(0.02, 0.025, 0.004, tx, hlY - 0.06, tz, C('#e8dcc0'), 0, 0, 0, f.m);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; b.beam(W(tx + Math.cos(a) * 0.098, hlY - 0.1, tz + Math.sin(a) * 0.098), W(tx + Math.cos(a) * 0.07, hlY + 0.15, tz + Math.sin(a) * 0.07), 0.006, C('#5a1e18'), null, 3); }
  b.addGeometry(new THREE.TorusGeometry(0.096, 0.004, 5, 20), mat4(tx, hlY + 0.0, tz, 0, 1, 1, 1, Math.PI / 2).premultiply(f.m), C('#5a1e18'));
  ctx.root.add(lanternGlass);
  // a pool of light that falls off into dark corners (physical decay), with real shadows: the table, the chairs and the
  // lantern's own cage throw them across the floor and walls. The map is only redrawn while it burns and you are near.
  const lanternLight = new THREE.PointLight(0xffc996, 0, 8, 2);
  lanternLight.position.copy(W(tx, hlY - 0.05, tz));
  lanternLight.castShadow = true;
  lanternLight.shadow.mapSize.set(512, 512);
  lanternLight.shadow.camera.near = 0.12;
  lanternLight.shadow.camera.far = 9;
  lanternLight.shadow.bias = -0.003;
  lanternLight.shadow.radius = 3;
  lanternLight.shadow.autoUpdate = false;
  ctx.root.add(lanternLight);
  // porch lantern (glows with the main lamp)
  const porchGlass = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), lanternGlowMat);
  porchGlass.scale.set(1, 1.3, 1);
  porchGlass.position.copy(W(0.85, FY + 1.88, HD + 0.42));
  ctx.root.add(porchGlass);

  // wash stand + mirror ----------------------------------------
  const wx = -2.95, wz = 3.85;
  b.boxAt(0.46, 0.04, 0.8, wx, fy + 0.8, wz, PAL.plank, 0, 0, 0, f.m);
  for (const [ox, oz] of [[-0.2, -0.36], [0.2, -0.36], [-0.2, 0.36], [0.2, 0.36]]) b.boxAt(0.04, 0.8, 0.04, wx + ox, fy + 0.4, wz + oz, PAL.trim, 0, 0, 0, f.m);
  b.boxAt(0.42, 0.03, 0.76, wx, fy + 0.25, wz, PAL.plankDark, 0, 0, 0, f.m);
  b.cylAt(0.2, 0.12, 0.09, 16, wx + 0.02, fy + 0.865, wz - 0.08, PAL.enamel, 0, 0, 0, f.m);
  b.cylAt(0.17, 0.17, 0.01, 16, wx + 0.02, fy + 0.905, wz - 0.08, C('#3a4a5a'), 0, 0, 0, f.m);
  b.cylAt(0.06, 0.08, 0.24, 12, wx + 0.05, fy + 0.94, wz + 0.25, PAL.enamel, 0, 0, 0, f.m);
  b.boxAt(0.04, 0.62, 0.48, -HW + 0.16, fy + 1.55, wz, PAL.trim, 0, 0, 0, f.m);
  const mirror = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.54), new THREE.MeshLambertMaterial({ map: Pp.mirrorTex(), emissive: 0x141818 }));
  mirror.position.copy(W(-HW + 0.185, fy + 1.55, wz));
  mirror.rotation.y = f.rot + Math.PI / 2;
  ctx.root.add(mirror);

  // door wall: coat pegs, jacket, hat, pack, boots, extinguisher, first aid
  b.boxAt(0.7, 0.1, 0.03, 1.05, fy + 1.68, HD - 0.155, PAL.trim, 0, 0, 0, f.m);
  for (let i = 0; i < 3; i++) b.cylAt(0.015, 0.012, 0.1, 6, 0.83 + i * 0.22, fy + 1.68, HD - 0.2, PAL.trim, Math.PI / 2, 0, 0, f.m);
  texturedBox(ctx.root, T.plaid('#8a2a22', '#1a1414'), f, 0.42, 0.7, 0.12, 0.83, fy + 1.32, HD - 0.24, 0, 0.05, 0.03);
  b.cylAt(0.13, 0.15, 0.08, 14, 1.27, fy + 1.66, HD - 0.27, C('#5a4a32'), 1.3, 0, 0, f.m);
  b.cylAt(0.21, 0.21, 0.01, 16, 1.27, fy + 1.66, HD - 0.24, C('#5a4a32'), 1.3, 0, 0, f.m);
  b.addGeometry(blobGeometry(0.22, 1, ctx.rng, 0.1, 1.4), mat4(1.05, fy + 0.28, HD - 0.35, 0, 1, 1, 0.6).premultiply(f.m), C('#4a5a3a'));
  b.boxAt(0.3, 0.06, 0.08, 1.05, fy + 0.45, HD - 0.28, C('#3a4a2a'), 0, 0, 0, f.m);
  for (const s of [-1, 1]) {
    b.boxAt(0.1, 0.2, 0.12, -0.95 + s * 0.07, fy + 0.1, HD - 0.4, C('#4a3020'), 0.1 * s, 0, 0, f.m);
    b.boxAt(0.1, 0.05, 0.26, -0.95 + s * 0.07, fy + 0.025, HD - 0.34, C('#3a2418'), 0.1 * s, 0, 0, f.m);
  }
  b.cylAt(0.07, 0.07, 0.4, 12, -1.2, fy + 1.2, HD - 0.24, C('#b02a1c'), 0, 0, 0, f.m);
  b.cylAt(0.02, 0.03, 0.06, 8, -1.2, fy + 1.43, HD - 0.24, PAL.black, 0, 0, 0, f.m);
  b.boxAt(0.28, 0.2, 0.08, HW - 0.2, fy + 1.55, 3.0, PAL.white, 0, 0, 0, f.m);
  b.boxAt(0.012, 0.1, 0.03, HW - 0.245, fy + 1.55, 3.0, C('#b02a1c'), 0, 0, 0, f.m);
  b.boxAt(0.012, 0.03, 0.1, HW - 0.245, fy + 1.55, 3.0, C('#b02a1c'), 0, 0, 0, f.m);

  // trunk + fishing rod ----------------------------------------
  const trx = 2.15, trz = 3.95;
  b.boxAt(1.0, 0.42, 0.5, trx, fy + 0.22, trz, C('#3a4a5a'), 0, 0, 0, f.m);
  b.boxAt(1.02, 0.1, 0.52, trx, fy + 0.47, trz, C('#344250'), 0, 0, 0, f.m);
  for (const s of [-1, 1]) b.boxAt(0.06, 0.53, 0.53, trx + s * 0.3, fy + 0.27, trz, C('#6a4a2a'), 0, 0, 0, f.m);
  b.boxAt(0.1, 0.08, 0.02, trx, fy + 0.4, trz + 0.26, PAL.brass, 0, 0, 0, f.m);
  b.beam(W(HW - 0.2, fy + 0.02, HD - 0.25), W(HW - 0.5, fy + 2.35, HD - 0.2), 0.012, C('#3a2a1a'), null, 4);
  b.cylAt(0.04, 0.04, 0.05, 10, HW - 0.24, fy + 0.35, HD - 0.24, PAL.metal, 0, 0, 0.13, f.m);

  const dress = dressCabin(ctx, f, { FY, HW, HD, TOP, b });
  const cabinMesh = ctx.addMesh(b);
  void cabinMesh;

  // glass panes: old glass with the grime of years on it (thicker toward the frame and in the bottom corners, rain
  // streaks, dust specks). No glow of its own: at night you see the room through it, lit by whatever is really burning.
  const glassMat = new THREE.MeshStandardMaterial({ map: dirtyGlassTexture(), color: 0xffffff, transparent: true, roughness: 0.15, metalness: 0.05, depthWrite: false, side: THREE.DoubleSide });
  glassGeo.forEach((g, i) => {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(g.w, g.h), glassMat);
    const uv = pane.geometry.attributes.uv; // each pane shows a different patch of the grime
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 0.5 + (i % 2) * 0.5, uv.getY(k) * 0.5 + ((i >> 1) % 2) * 0.5);
    pane.position.copy(g.wf.toWorld(0, g.yc, 0.0));
    pane.rotation.y = g.wf.rot;
    pane.renderOrder = 3;
    ctx.root.add(pane);
  });

  // Lamplight leaving the cabin. From outside, a lit window is the brightest thing in the forest: the grime on the glass
  // catches the light and glows (outer face only, so from inside you still look through clean), and a warm patch with
  // the shadow of the sash cross falls on the porch boards or the ground under each window. Both follow whatever is
  // really burning inside (lantern, stove, desk lamp). Additive patches, not extra lights: no cost for the rest of the scene.
  const winGlowMat = new THREE.MeshBasicMaterial({ map: dirtyGlassTexture(), color: 0x000000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, alphaTest: 0 });
  winGlowMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    diffuseColor.rgb *= 0.35 + diffuseColor.a * 2.2; diffuseColor.a = 1.0;`); };
  winGlowMat.customProgramCacheKey = () => 'cabinWinGlow';
  const spillMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uCol: { value: new THREE.Color(0, 0, 0) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uCol; varying vec2 vUv;
      void main() {
        float u = vUv.x, v = vUv.y; // u -1..1 across the (widening) patch, v 0 at the wall .. 1 at the far end
        float edge = smoothstep(1.0, 0.7, abs(u)) * smoothstep(0.0, 0.12, v) * smoothstep(1.0, 0.45, v);
        float cross = 1.0 - 0.75 * (1.0 - smoothstep(0.03, 0.07, abs(u))) - 0.7 * (1.0 - smoothstep(0.025, 0.06, abs(v - 0.5)));
        float fall = 1.0 / (1.0 + v * v * 5.0);
        gl_FragColor = vec4(uCol * edge * cross * fall, 1.0);
      }`,
  });
  const PZ1 = HD + 2.6;
  for (const g of glassGeo) {
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(g.w, g.h), winGlowMat);
    glow.position.copy(g.wf.toWorld(0, g.yc, 0.012));
    glow.rotation.y = g.wf.rot;
    glow.renderOrder = 4;
    ctx.root.add(glow);
    // the spill: a grid in the window's frame, each vertex dropped onto the porch deck or the terrain beneath it
    const NU = 8, NV = 10, pos = [], uvs = [], idx = [];
    const cr = Math.cos(g.ry), sr = Math.sin(g.ry);
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
      const v = j / NV, u = (i / NU) * 2 - 1;
      const reach = g.cz === HD ? 2.25 : 2.9; // porch windows stop at the deck edge (beyond it the patch would hang down the skirt)
      const half = g.w / 2 + 0.1 + v * 0.9 * reach / 2.9, du = u * half, dv = 0.25 + v * reach;
      const lx = g.cx + du * cr + dv * sr, lz = g.cz - du * sr + dv * cr;
      const onPorch = lz > HD - 0.1 && lz < PZ1 - 0.05 && Math.abs(lx) < HW + 0.65;
      const ly = onPorch ? FY + 0.012 : groundY(f, lx, lz) + 0.05;
      const w = f.toWorld(lx, ly, lz);
      pos.push(w.x, w.y, w.z); uvs.push(u, v);
    }
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b2 = a + 1, c2 = a + NU + 1, d = c2 + 1; idx.push(a, c2, b2, b2, c2, d); }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    sg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    sg.setIndex(idx);
    const spill = new THREE.Mesh(sg, spillMat);
    spill.renderOrder = 2;
    spill.frustumCulled = false;
    ctx.root.add(spill);
  }

  // door (animated) --------------------------------------------
  const db = new GeoBuilder();
  for (let i = 0; i < 4; i++) db.boxAt(0.245, 2.06, 0.045, 0.13 + i * 0.25, 1.03, 0, PAL.plank.clone().multiplyScalar(0.88 + (i % 2) * 0.08));
  for (const y of [0.35, 1.7]) db.boxAt(0.92, 0.12, 0.04, 0.5, y, -0.04, PAL.plankDark);
  db.beam(V(0.12, 0.42, -0.04), V(0.88, 1.63, -0.04), 0.1, PAL.plankDark, null, 4);
  for (const y of [0.35, 1.7]) db.boxAt(0.42, 0.04, 0.015, 0.2, y, 0.03, PAL.iron);
  db.cylAt(0.03, 0.03, 0.05, 10, 0.88, 1.02, 0.045, PAL.iron, Math.PI / 2, 0, 0);
  db.cylAt(0.03, 0.03, 0.05, 10, 0.88, 1.02, -0.05, PAL.iron, Math.PI / 2, 0, 0);
  db.boxAt(0.04, 0.18, 0.02, 0.88, 1.12, 0.03, PAL.iron);
  const doorMesh = new THREE.Mesh(db.build(), ctx.mat);
  doorMesh.castShadow = true; doorMesh.receiveShadow = true;
  const doorPivot = new THREE.Group();
  doorPivot.position.copy(W(-0.5, FY + 0.02, HD - 0.02));
  doorPivot.add(doorMesh);
  ctx.root.add(doorPivot);
  // doorway casing
  const cb = new GeoBuilder();
  for (const s of [-1, 1]) {
    cb.boxAt(0.12, 2.2, 0.04, s * 0.61, FY + 1.1, HD + 0.17, PAL.trim, 0, 0, 0, f.m);
    cb.boxAt(0.12, 2.2, 0.04, s * 0.61, FY + 1.1, HD - 0.17, PAL.trim, 0, 0, 0, f.m);
    cb.boxAt(0.03, 2.14, 0.34, s * 0.55, FY + 1.07, HD, PAL.plank, 0, 0, 0, f.m);
  }
  for (const z of [HD + 0.17, HD - 0.17]) cb.boxAt(1.34, 0.12, 0.04, 0, FY + 2.2, z, PAL.trim, 0, 0, 0, f.m);
  cb.boxAt(1.1, 0.03, 0.34, 0, FY + 2.13, HD, PAL.plank, 0, 0, 0, f.m);
  cb.boxAt(1.16, 0.04, 0.38, 0, FY + 0.0, HD, PAL.trim, 0, 0, 0, f.m); // threshold
  ctx.addMesh(cb);

  // ransacked state (day 3)
  const messGroup = new THREE.Group();
  const mb = new GeoBuilder();
  for (let i = 0; i < 12; i++) texturedPlane(messGroup, i % 4 === 3 ? Pp.legalPad() : Pp.logPage(i % 3), f, -1.6 + ((i * 53) % 37) / 12, fy + 0.012 + i * 0.0006, -2.6 + ((i * 29) % 31) / 7, i * 0.9, 0.21, 0.29, { rx: -Math.PI / 2 });
  const tf = subFrame(f, 1.5, fy + 0.22, -2.9, 0.7);
  chair(mb, { m: new THREE.Matrix4().compose(V(0, 0, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)), V(1, 1, 1)).premultiply(tf.m) }, 0, -0.22, 0, 0);
  mb.boxAt(0.44, 0.2, 0.6, dx + 0.6, fy + 0.1, dz + 0.9, PAL.plank, 0.3, 0, 0, f.m); // pulled drawer
  for (let i = 0; i < 7; i++) mb.boxAt(0.18, 0.04, 0.26, 2.3 - i * 0.12, fy + 0.03 + (i % 2) * 0.04, -2.1 + (i % 3) * 0.2, bookCols[i % bookCols.length], i * 0.7, 0, (i % 2) * 0.2, f.m);
  // the pried-up floorboard and the hollow underneath
  { // the board itself, levered out and dropped beside the hole, bent nails up
    const pb = new GeoBuilder();
    pb.boxAt(0.19, 0.03, 0.9, -1.2, fy + 0.016, -1.98, C('#946e48'), 0.12, 0, 0, f.m);
    for (const dz of [-0.4, 0.4]) pb.cylAt(0.004, 0.004, 0.05, 4, -1.2 + dz * 0.12, fy + 0.05, -1.98 + dz, C('#4a4038'), 0, 0.3, 0, f.m);
    const pm = new THREE.Mesh(pb.build(), ctx.mat); pm.castShadow = pm.receiveShadow = true; pm.visible = false;
    ctx.root.add(pm);
    ctx.dynamic.prised_board = pm;
  }
  const messMesh = new THREE.Mesh(mb.build(), ctx.mat);
  messMesh.receiveShadow = true;
  messGroup.add(messMesh);
  messGroup.add(texturedBox(ctx.root, T.plaid(), f, 1.1, 0.08, 0.8, -1.8, fy + 0.04, -3.0, 0.4));
  messGroup.visible = false;
  ctx.root.add(messGroup);
  ctx.dynamic.cabin_mess = messGroup;
  ctx.dynamic.cabin_tidy = { set visible(v) { deskChair.visible = v; for (const o of blanketParts) o.visible = v; for (const o of dress.tidy) o.visible = v; } };

  // ------------------------------------------------------------ colliders
  ctx.box(f, 0, 0, HW + 0.1, HD + 0.1, 0, -2, FY, { id: 'cabinFloor' });
  ctx.box(f, 0, (pz0 + pz1) / 2, HW + 0.7, (pz1 - pz0) / 2, 0, -2, FY, { id: 'porch' });
  for (let i = 0; i < 3; i++) ctx.box(f, 0, pz1 + 0.17 + i * 0.32, 0.85, 0.16, 0, -2, FY - 0.19 - i * 0.2);
  const wt = 0.17, wtop = FY + 3;
  ctx.box(f, 0, -HD, HW + 0.3, wt, 0, FY - 0.1, wtop, { walk: false });
  ctx.box(f, -HW, 0, wt, HD + 0.3, 0, FY - 0.1, wtop, { walk: false });
  ctx.box(f, HW, 0, wt, HD + 0.3, 0, FY - 0.1, wtop, { walk: false });
  ctx.box(f, -(HW + 0.3 + 0.58) / 2, HD, (HW + 0.3 - 0.58) / 2, wt, 0, FY - 0.1, wtop, { walk: false });
  ctx.box(f, (HW + 0.3 + 0.58) / 2, HD, (HW + 0.3 - 0.58) / 2, wt, 0, FY - 0.1, wtop, { walk: false });
  const doorCol = ctx.box(f, 0, HD - 0.05, 0.56, 0.07, 0, FY - 0.1, FY + 2.1, { walk: false });
  for (const s of [-1, 1]) {
    ctx.box(f, s * (1.4 + HW + 0.6) / 2, pz1 - 0.12, (HW + 0.6 - 1.4) / 2, 0.07, 0, FY, FY + 1.0, { walk: false });
    ctx.box(f, s * (HW + 0.6), (pz0 + pz1) / 2, 0.07, (pz1 - pz0) / 2, 0, FY, FY + 1.0, { walk: false });
  }
  const furn = [
    [bx, bz, 0.52, 1.0, 0.7], [nx, nz, 0.25, 0.22, 0.6], [dx, dz, 0.97, 0.37, 0.85], [sx, szc, 0.19, 0.64, 2.0],
    [kx, kz, 0.31, 2.12, 0.95], [SX, SZ, 0.36, 0.32, 0.9], [SX, SZ + 0.95, 0.27, 0.21, 0.4], [-1.55, -0.55, 0.38, 0.38, 0.9],
    [-1.45, 0.35, 0.22, 0.22, 0.65], [tx, tz, 0.62, 0.42, 0.8], [wx, wz, 0.25, 0.42, 0.85], [trx, trz, 0.52, 0.27, 0.55],
    [1.38, -3.25, 0.22, 0.22, 0.9], [tx - 0.85, tz, 0.22, 0.22, 0.9], [tx + 0.85, tz + 0.05, 0.22, 0.22, 0.9],
  ];
  for (const [x, z, hw, hd, h] of furn) ctx.box(f, x, z, hw, hd, 0, FY - 0.1, FY + h, { walk: false });
  ctx.box(f, HW + 0.45, HD - 0.4, 0.33, 0.33, 0, -1, 0.9, { walk: false });
  ctx.box(f, HW + 1.2, -HD + 0.8, 0.1, 0.1, 0, -1, 8, { walk: false });

  // ------------------------------------------------------------ interactions
  const seat = (x, z, localYaw, h = 0.45) => ({ pos: W(x, FY + h, z), yaw: f.rot + localYaw });
  const I = (id, x, y, z, opts) => ctx.interact(id, W(x, y, z), opts);
  // story-driven
  I('bed', bx + 0.2, fy + 0.6, -3.0, { label: 'Sleep', radius: 1.9 });
  I('radio_base', rx, dt + 0.2, rz + 0.1, { label: 'Use base radio', radius: 1.7 });
  // pickups on the table
  const pickups = [
    ['pickup_radio', 'Take radio', (g) => { g.boxAt(0.075, 0.2, 0.045, 0, 0.1, 0, PAL.black); g.cylAt(0.008, 0.008, 0.18, 4, 0.022, 0.29, 0, PAL.black); g.boxAt(0.05, 0.03, 0.01, 0, 0.15, 0.024, PAL.yellow); g.cylAt(0.01, 0.01, 0.015, 6, -0.02, 0.205, 0, PAL.black); }, tx - 0.35, tz + 0.1, 0.4],
    ['pickup_map', 'Take map', (g) => { g.boxAt(0.3, 0.006, 0.3, 0, 0.003, 0, PAL.paper); g.tex = Pp.basinMap(); }, tx + 0.1, tz + 0.18, -0.2],
    ['pickup_flashlight', 'Take flashlight', (g) => { g.cylAt(0.024, 0.024, 0.2, 10, 0, 0.026, 0, C('#a83a2a'), 0, 0, Math.PI / 2); g.cylAt(0.034, 0.028, 0.05, 10, 0.12, 0.026, 0, PAL.metal, 0, 0, Math.PI / 2); g.boxAt(0.02, 0.01, 0.015, -0.02, 0.05, 0, PAL.black); }, tx + 0.47, tz + 0.27, 0.9],
  ];
  for (const [id, label, fn, x, z, ry] of pickups) {
    const g = new GeoBuilder();
    fn(g);
    const m = new THREE.Mesh(g.build(), ctx.mat);
    if (g.tex) { const top = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshLambertMaterial({ map: g.tex })); top.rotation.x = -Math.PI / 2; top.position.y = 0.0065; top.receiveShadow = true; m.add(top); }
    m.position.copy(W(x, tt, z));
    m.rotation.y = f.rot + ry;
    m.castShadow = true;
    ctx.root.add(m);
    ctx.dynamic[id] = m;
    ctx.interact(id, m.position.clone().add(V(0, 0.05, 0)), { label, radius: 1.6 });
  }
  const noteM = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.29), new THREE.MeshLambertMaterial({ map: Pp.assignmentLetter(), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));
  noteM.position.copy(W(0.72, dt + 0.002, -3.82)); noteM.rotation.set(-Math.PI / 2, f.rot - 0.2, 0, 'YXZ'); noteM.receiveShadow = true; ctx.root.add(noteM);
  ctx.interact('assignment_note', noteM.position.clone(), { label: 'Read note', radius: 1.6 });
  // circled map (day 3)
  const cmap = new GeoBuilder();
  cmap.boxAt(0.45, 0.004, 0.45, 0, 0, 0, PAL.paper);
  cmap.cylAt(0.045, 0.04, 0.09, 10, 0.19, 0.047, 0.17, C('#e8e4dc'));
  cmap.cylAt(0.04, 0.04, 0.004, 10, 0.19, 0.088, 0.17, C('#3a2414'));
  const cmapMesh = new THREE.Mesh(cmap.build(), ctx.mat);
  { const top = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.45), new THREE.MeshLambertMaterial({ map: Pp.circledMap() })); top.rotation.x = -Math.PI / 2; top.position.y = 0.0025; cmapMesh.add(top); }
  cmapMesh.position.copy(W(tx, tt + 0.003, tz));
  cmapMesh.rotation.y = f.rot - 0.4;
  cmapMesh.visible = false;
  ctx.root.add(cmapMesh);
  ctx.dynamic.circled_map = cmapMesh;
  ctx.interact('circled_map', cmapMesh.position.clone(), { label: 'Look at the map', radius: 1.6 }).enabled = false;

  // free interactions
  const think = (g, text) => g.dlg.play([{ s: 'N', t: text }], { interruptible: true }); // noticing: subtitle only, not voiced
  const muse = (g, text) => g.dlg.play([{ s: 'T', t: text }], { interruptible: true }); // a thought Sam really feels: voiced
  const readNote = (g, id) => { g.story.addNote(id); g.ui.showNote(g.notes[id]); g.audio.page(); };
  const doorway = W(0, FY + 1.1, HD), leafMid = V(0.5, 1.05, 0), leafPt = new THREE.Vector3();
  I('door_cabin', 0, FY + 1.1, HD, {
    radius: 2.4, size: 0.42,
    points: () => [doorway, doorMesh.localToWorld(leafPt.copy(leafMid))], // the doorway itself, and the swung leaf
    // the door stays shut: using it walks you through (open, step through, pull it closed behind you)
    labelFn: (g) => (state.doorOpen ? 'Close the door' : g.isIndoors() || g.player.pos.distanceTo(W(0, FY, HD - 1)) < g.player.pos.distanceTo(W(0, FY, HD + 1)) ? 'Go outside' : 'Go inside'),
    onUse: (g) => {
      if (state.doorOpen) { state.doorOpen = false; g.audio.door(false); g.story.s.flags.inside3 = true; return; }
      g.passDoor();
    },
  });
  I('lantern_cabin', tx, hlY, tz, {
    radius: 2.2,
    labelFn: (g) => (lanternLight.intensity > 0.1 ? 'Turn down the lantern' : 'Light the lantern'),
    onUse: (g) => { state.lamp = !(lanternLight.intensity > 0.1); g.audio.play(state.lamp ? 'match' : 'lantern', { gain: 0.4 }); },
  });
  I('desk_lamp', lx, dt + 0.3, lz + 0.05, {
    radius: 1.6,
    labelFn: () => (state.deskLamp ? 'Switch off the lamp' : 'Switch on the lamp'),
    onUse: (g) => { state.deskLamp = !state.deskLamp; g.audio.play('lamp', { gain: 0.45 }); },
  });
  I('stove', SX + 0.3, fy + 0.6, SZ, {
    radius: 1.8,
    labelFn: () => (state.stove ? 'Let the fire burn down' : 'Light the stove'),
    onUse: (g) => {
      state.stove = !state.stove;
      if (state.stove) { g.audio.match(); if (!state.toldStove) { state.toldStove = true; think(g, 'Newspaper, kindling, two splits of pine. The stove ticks as it warms up.'); } }
    },
  });
  I('tape_player', sx - 0.15, tpy + 0.1, tpz, {
    radius: 1.6,
    labelFn: () => (state.tape ? 'Stop the tape' : 'Play the tape'),
    onUse: (g) => { state.tape = !state.tape; g.audio.play('tape_button', { gain: 0.5 }); if (state.tape) g.music.play('cassette', { radio: true }); else g.music.stop(1); },
  });
  const bookLabels = { book_birds: 'Read "Birds of the Cascades"', book_manual: 'Read the radio manual', book_lily: 'Read "The Little Lighthouse"' };
  for (const id of Object.keys(bookLabels)) ctx.interact(id, special[id], { label: bookLabels[id], radius: 1.6, onUse: (g) => readNote(g, id) });
  I('corkboard', -0.9, fy + 1.55, -4.2, { label: 'Read the notices', radius: 2.0, onUse: (g) => readNote(g, 'corkboard') });
  I('calendar', 2.78, fy + 1.55, -4.22, { label: 'Look at the calendar', radius: 1.8, onUse: (g) => think(g, 'June, 1989. Someone circled the 13th in red, in handwriting that isn\'t mine. The months before it have been torn off.') });
  I('poster_fire', -HW + 0.3, fy + 1.6, 2.95, { label: 'Read the sign', radius: 2.0, onUse: (g) => think(g, 'Fire danger: LOW. The needle\'s rusted in place. Nobody has turned it in years.') });
  I('poster_green', HW - 0.3, fy + 1.45, -2.32, { label: 'Look at the poster', radius: 1.8, onUse: (g) => think(g, '"Keep it green." The paper\'s gone soft and wavy from damp winters.') });
  I('photo', nx - 0.08, fy + 0.64, nz - 0.08, { label: 'Look at the photo', radius: 1.5, onUse: (g) => muse(g, 'Me and M, at the coast. Two summers ago. I brought it so I would have to look at it.') });
  I('mirror', -HW + 0.35, fy + 1.55, wz, { label: 'Look in the mirror', radius: 1.6, onUse: (g) => { muse(g, state.mirrorSeen ? 'Still me.' : 'I look like somebody who drove for two days to get away from a phone.'); state.mirrorSeen = true; } });
  I('trunk', trx, fy + 0.5, trz + 0.1, { label: 'Open the trunk', radius: 1.7, onUse: (g) => { g.audio.play('trunk', { gain: 0.5 }); think(g, 'Spare wool blankets, a coffee can of fishing lures, and a child\'s mitten at the very bottom. Just one.'); } });
  I('pump', kx + 0.05, kt + 0.35, pz, { label: 'Work the pump', radius: 1.6, onUse: (g) => { g.audio.pump(); if (!state.pumped) { state.pumped = true; think(g, 'It coughs twice, then gives up a stream of cold, clean water. Tastes like stone.'); } } });
  I('coffee', kx - 0.05, kt + 0.3, 1.78, {
    radius: 1.6,
    labelFn: () => (state.coffee ? 'Pour another cup' : 'Make coffee'),
    onUse: (g) => { g.audio.pour(); state.coffee = true; think(g, ['Percolator coffee. Burnt, bitter, perfect.', 'Another cup. My hands stop shaking a little.', 'That\'s enough coffee for one cabin.'][Math.min(2, (state.cups = (state.cups || 0) + 1) - 1)]); },
  });
  I('floorboard', -1.6, fy + 0.05, -2.0, { label: 'Look at the floorboard', radius: 1.7, onUse: (g) => think(g, 'Someone pried this board up. There\'s a hollow underneath, lined with tar paper. Empty now.') }).enabled = false;
  ctx.dynamic.floorboardInteract = ctx.interactables[ctx.interactables.length - 1];
  // seats
  const seats = [
    ['sit_desk', 1.38, -3.25, 0, 'Sit at the desk'], ['sit_chairA', tx - 0.85, tz, -Math.PI / 2, 'Sit down'], ['sit_chairB', tx + 0.85, tz + 0.05, Math.PI / 2, 'Sit down'],
    ['sit_armchair', -1.55, -0.55, Math.PI / 2, 'Sit in the armchair', 0.42],
  ];
  for (const [id, x, z, yaw, label, h] of seats) {
    const s = seat(x, z, yaw, h ?? 0.45);
    I(id, x, fy + 0.55, z, { label, radius: 1.4, onUse: (g) => g.sit(s) });
  }
  // porch rocking chair
  const rcf = subFrame(f, -2.3, FY, HD + 1.4, 0); // faces out over the yard, like the seat
  const rb = new GeoBuilder();
  for (const s of [-1, 1]) {
    for (let k = 0; k < 6; k++) {
      const a0 = -0.5 + k * 0.17, a1 = a0 + 0.17;
      rb.beam(V(s * 0.24, 0.05 + (1 - Math.cos(a0)) * 1.1, Math.sin(a0) * 1.1 * 0.6), V(s * 0.24, 0.05 + (1 - Math.cos(a1)) * 1.1, Math.sin(a1) * 1.1 * 0.6), 0.04, PAL.trim, rcf.m, 4);
    }
    rb.boxAt(0.04, 0.42, 0.04, s * 0.24, 0.27, 0.22, PAL.trim, 0, 0, 0, rcf.m);
    rb.boxAt(0.04, 0.95, 0.04, s * 0.24, 0.55, -0.2, PAL.trim, 0, -0.12, 0, rcf.m);
    rb.boxAt(0.05, 0.04, 0.5, s * 0.26, 0.68, 0.02, PAL.plank, 0, 0, 0, rcf.m);
  }
  for (let i = 0; i < 5; i++) rb.boxAt(0.5, 0.025, 0.08, 0, 0.47, -0.17 + i * 0.09, PAL.plank, 0, 0, 0, rcf.m);
  for (let i = 0; i < 5; i++) rb.boxAt(0.07, 0.6, 0.02, -0.18 + i * 0.09, 0.82, -0.25, PAL.plank, 0, -0.12, 0, rcf.m);
  ctx.addMesh(rb);
  ctx.box(f, -2.3, HD + 1.4, 0.3, 0.35, 0, FY, FY + 1, { walk: false });
  const rseat = seat(-2.3, HD + 1.4, Math.PI);
  I('sit_rocker', -2.3, FY + 0.6, HD + 1.4, { label: 'Sit in the rocking chair', radius: 1.5, onUse: (g) => g.sit(rseat) });

  // ------------------------------------------------------------ per-frame: lights, door, glow
  const lantern = { light: lanternLight, glass: lanternGlowMat };
  const bounce = new THREE.PointLight(0xfff2e0, 0, 10, 0.9);
  bounce.position.copy(W(0, FY + 2.2, 0));
  ctx.root.add(bounce);
  let flick = 0, shadowTick = 0;
  ctx.anims.push((dt2, g) => {
    dress.update(g);
    // door swing (eased both ways); it only blocks the doorway while shut
    const target = state.doorOpen ? 1.75 : 0;
    state.doorAngle += (target - state.doorAngle) * Math.min(1, dt2 * 5.5);
    doorPivot.rotation.set(0, f.rot + state.doorAngle, 0);
    doorCol.enabled = !state.doorOpen;
    const day = g.story.s.day;
    // the lantern only burns when someone lit it (on day 5 Sam wakes to the storm with it already lit)
    const autoLamp = day === 5 && g.story.s.phase !== 'dawn' && g.story.s.phase !== 'ending';
    const lampOn = state.lamp == null ? autoLamp : state.lamp;
    flick += dt2;
    const fl = 1 + Math.sin(flick * 7.3) * 0.03 + Math.sin(flick * 17.1) * 0.02;
    lantern.light.intensity = lampOn ? 9 * fl : 0;
    const nearCabin = g.camera.position.distanceToSquared(lantern.light.position) < 18 * 18;
    lantern.light.shadow.needsUpdate = lampOn && nearCabin && (++shadowTick % 3 === 0 || lantern.light.shadow.map == null);
    lanternGlowMat.color.setRGB(lampOn ? 3.2 * fl : 0.1, lampOn ? 2.1 * fl : 0.1, lampOn ? 1.0 : 0.1);
    lanternGlowMat.opacity = lampOn ? 0.85 : 0.28;
    deskLight.intensity = state.deskLamp ? 2.6 : 0;
    deskBulb.material.color.setRGB(state.deskLamp ? 4 : 0.1, state.deskLamp ? 3.2 : 0.1, state.deskLamp ? 2 : 0.08);
    deskShadeMat.color.setRGB(state.deskLamp ? 0.12 : 0.06, state.deskLamp ? 0.42 : 0.18, state.deskLamp ? 0.16 : 0.08);
    const sf = 0.8 + Math.sin(flick * 11) * 0.12 + Math.sin(flick * 23.7) * 0.08;
    stoveLight.intensity = state.stove ? 3.2 * sf : 0;
    stoveGlowMat.color.setRGB(state.stove ? 5 * sf : 0, state.stove ? 1.8 * sf : 0, state.stove ? 0.4 : 0);
    // lamplight through the windows, seen from outside (fades in as the day light outside drops, so it never shows at noon)
    const inside = (lampOn ? fl : 0) + (state.stove ? 0.3 * sf : 0) + (state.deskLamp ? 0.25 : 0);
    const dark = 1 - g.time.daylight * 0.85;
    winGlowMat.color.setRGB(1.0, 0.62, 0.3).multiplyScalar(inside * dark * 0.6);
    // the patch on the ground needs a light above the windows: only the hanging lantern (2 m up) throws one. The stove
    // and the desk lamp sit at or below the sills, so their light goes up through the glass, never down onto the ground.
    spillMat.uniforms.uCol.value.setRGB(1.0, 0.6, 0.28).multiplyScalar((lampOn ? fl : 0) * dark * 0.42);
    // soft daylight bounce so the room isn't a cave at noon. It takes the colour of the sky outside (warm at noon, cool
    // and dim at dusk, gone at night), so with the lamps out the room is never brighter or warmer than the evening.
    const dl = g.time.daylight * (1 - g.time.w.overcast * 0.5);
    bounce.intensity = dl * dl * 3.2 * (state.doorOpen ? 1.15 : 1);
    bounce.color.copy(g.time.cur.hemiSky).lerp(BOUNCE_WARM, 0.45);
    g.audio.state.fire = state.stove ? Math.max(0, 1 - g.camera.position.distanceTo(stoveLight.position) / 9) : 0;
    g.audio.state.doorOpen = state.doorOpen;
  });

  POI.cabin.floorY = FY + f.y;
  POI.cabin.local = { HD, FY };
  POI.cabin.frame = f;
  POI.cabin.spawn = f.toWorld(0.9, 0, 9.8);
}
