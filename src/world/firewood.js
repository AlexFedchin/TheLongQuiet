// Firewood: split wedges and log rounds with bark, fresh split faces and end grain; a loose heap of them; an axe.
// Everything is flat-shaded vertex-coloured triangles added to a GeoBuilder.
import * as THREE from 'three';
import { C } from './propkit.js';

const BARK = C('#4a3828'), BARK2 = C('#5e4630'), SPLIT = C('#c9a272'), SPLIT2 = C('#d8b888'), END = C('#b48a58'), END2 = C('#9a7448');
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const jit = (col, rng, amt = 0.12) => col.clone().multiplyScalar(1 - amt / 2 + rng() * amt);

// A prism along local z (length len) over a convex CCW polygon in the xy plane. side(i) colours the face from vertex
// i to i+1, cap is the end colour. Each end is cut a little crooked.
function prism(b, m, poly, len, side, cap, rng) {
  const z0 = -len / 2 + (rng() - 0.5) * 0.03, z1 = len / 2 + (rng() - 0.5) * 0.03, tz = (rng() - 0.5) * 0.04;
  const P = (p, z) => new THREE.Vector3(p[0], p[1], z + p[1] * tz).applyMatrix4(m);
  const n = poly.length;
  const lo = poly.map((p) => P(p, z0)), hi = poly.map((p) => P(p, z1));
  for (let i = 1; i < n - 1; i++) { b.tri(hi[0], hi[i], hi[i + 1], cap); b.tri(lo[0], lo[i + 1], lo[i], cap); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; b.quad(lo[i], lo[j], hi[j], hi[i], side(i)); }
}

// One split piece of firewood (a wedge cut from a round): bark on the curved back, pale split faces, end grain.
export function splitPiece(b, m, rng, len = 0.42, r = 0.13) {
  const span = 0.9 + rng() * 0.95, a0 = rng() * Math.PI * 2, segs = 3;
  const core = [(rng() - 0.5) * r * 0.15, (rng() - 0.5) * r * 0.15];
  const poly = [core];
  for (let i = 0; i <= segs; i++) { const a = a0 + (span * i) / segs, rr = r * (0.93 + rng() * 0.12); poly.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
  const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
  for (const p of poly) { p[0] -= cx; p[1] -= cy; }
  const bark = jit(rng() < 0.5 ? BARK : BARK2, rng), split = jit(rng() < 0.5 ? SPLIT : SPLIT2, rng, 0.16), end = jit(rng() < 0.6 ? END : END2, rng);
  prism(b, m, poly, len, (i) => (i === 0 || i === poly.length - 1 ? split : bark), end, rng);
}

// An unsplit round of a log (r radius, len long), bark all round.
export function logRound(b, m, rng, len = 0.42, r = 0.12, seg = 8) {
  const poly = [], a0 = rng() * 6.28;
  for (let i = 0; i < seg; i++) { const a = a0 + (i / seg) * Math.PI * 2, rr = r * (0.95 + rng() * 0.08); poly.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
  const bark = jit(BARK, rng), end = jit(END, rng);
  prism(b, m, poly, len, () => bark, end, rng);
}

// Half of a round, as it falls off the block after a split (flat face on local +x... the split plane is x = 0).
export function halfRound(b, m, rng, len, r, seg = 5) {
  const poly = [];
  for (let i = 0; i <= seg; i++) { const a = -Math.PI / 2 + (i / seg) * Math.PI; poly.push([Math.cos(a) * r - r * 0.42, Math.sin(a) * r]); }
  const bark = jit(BARK, rng), split = jit(SPLIT2, rng, 0.1), end = jit(END, rng);
  prism(b, m, poly, len, (i) => (i === poly.length - 1 ? split : bark), end, rng);
}

const mtx = (x, y, z, rx, ry, rz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));

// A loose heap of firewood around (cx, cz): mostly split pieces, a few rounds, lying every which way and higher in
// the middle. groundAt(x, z) gives the ground height.
export function woodHeap(b, rng, cx, cz, groundAt, R = 1.1, H = 0.75, n = 90) {
  for (let i = 0; i < n; i++) {
    const d = R * Math.sqrt(rng()), a = rng() * Math.PI * 2;
    const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    const surf = H * Math.max(0, 1 - Math.pow(d / R, 1.5));
    const y = groundAt(x, z) + 0.06 + surf * (0.35 + 0.65 * Math.sqrt(rng()));
    const slope = Math.atan2(H * 1.5 * Math.pow(d / R, 0.5) / R, 1) * (rng() < 0.5 ? 1 : 0.5);
    const yaw = rng() * Math.PI * 2;
    // tip the piece down the heap's slope when it lies across it
    const m = mtx(x, y, z, (rng() - 0.5) * 0.5 - slope * Math.cos(yaw - a) * 0.8, yaw, rng() * Math.PI * 2);
    const len = 0.34 + rng() * 0.16;
    if (rng() < 0.16) logRound(b, m, rng, len, 0.07 + rng() * 0.05);
    else splitPiece(b, m, rng, len, 0.1 + rng() * 0.06);
  }
}

// Wood chips and bark flakes scattered on the ground.
export function chips(b, rng, cx, cz, groundAt, R = 1.4, n = 50) {
  for (let i = 0; i < n; i++) {
    const d = R * Math.pow(rng(), 0.7), a = rng() * Math.PI * 2, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    const col = rng() < 0.7 ? jit(SPLIT2, rng, 0.25) : jit(BARK2, rng);
    b.boxAt(0.03 + rng() * 0.06, 0.008, 0.015 + rng() * 0.03, x, groundAt(x, z) + 0.006, z, col, rng() * 6.28, (rng() - 0.5) * 0.3, (rng() - 0.5) * 0.3);
  }
}

// Tapered box from x0 to x1 (height h, thickness t at each end), centred on y = yc, z = 0. For the axe head.
function taper(b, m, x0, x1, h0, h1, t0, t1, col, yc0 = 0, yc1 = 0) {
  const v = (x, h, t, yc, sy, sz) => new THREE.Vector3(x, yc + (sy * h) / 2, (sz * t) / 2).applyMatrix4(m);
  const A = [v(x0, h0, t0, yc0, -1, -1), v(x0, h0, t0, yc0, 1, -1), v(x0, h0, t0, yc0, 1, 1), v(x0, h0, t0, yc0, -1, 1)];
  const B = [v(x1, h1, t1, yc1, -1, -1), v(x1, h1, t1, yc1, 1, -1), v(x1, h1, t1, yc1, 1, 1), v(x1, h1, t1, yc1, -1, 1)];
  b.quad(A[0], A[3], A[2], A[1], col); b.quad(B[0], B[1], B[2], B[3], col);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; b.quad(A[i], A[j], B[j], B[i], col); }
}

// A felling axe in its own frame: the head at the origin with the blade toward +x (cutting edge at x = 0.16, running
// along y), the hickory handle along +y to about 0.8 m.
export function axe(b, m) {
  const steel = C('#55595e'), edge = C('#b9bdc2'), wood = C('#b88a52'), grip = C('#7a5432');
  taper(b, m, -0.05, 0.03, 0.075, 0.075, 0.05, 0.046, steel); // poll + eye
  taper(b, m, 0.03, 0.135, 0.075, 0.14, 0.046, 0.008, steel, 0, -0.012); // cheeks flaring into the bit
  taper(b, m, 0.135, 0.162, 0.14, 0.148, 0.008, 0.002, edge, -0.012, -0.014); // honed edge
  const pts = [[0.0, -0.05], [0.006, 0.08], [0.012, 0.3], [0.004, 0.52], [-0.012, 0.72], [-0.004, 0.8]];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = _a.set(pts[i][0], pts[i][1], 0).applyMatrix4(m).clone(), c = _c.set(pts[i + 1][0], pts[i + 1][1], 0).applyMatrix4(m).clone();
    b.beam(a, c, i >= 3 ? 0.036 : 0.03, i >= 4 ? grip : wood, null, 6);
  }
  void _b; void _d;
}
