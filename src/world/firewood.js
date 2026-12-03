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

// ------------------------------------------------------------------ settling: pieces that rest on what is under them
// Cross-sections in the piece's xy plane (the piece runs along local z): a wedge cut from a round, or a whole round.
function wedgePoly(rng, r) {
  const span = 0.9 + rng() * 0.95, a0 = rng() * Math.PI * 2, segs = 3;
  const poly = [[(rng() - 0.5) * r * 0.15, (rng() - 0.5) * r * 0.15]];
  for (let i = 0; i <= segs; i++) { const a = a0 + (span * i) / segs, rr = r * (0.93 + rng() * 0.12); poly.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
  return poly;
}
function roundPoly(rng, r, seg = 8) {
  const poly = [], a0 = rng() * 6.28;
  for (let i = 0; i < seg; i++) { const a = a0 + (i / seg) * Math.PI * 2, rr = r * (0.95 + rng() * 0.08); poly.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
  return poly;
}
// Turn the polygon so its edge `e` lies flat at the bottom (y = 0), centred on x = 0.
function restOn(poly, e) {
  const n = poly.length, A = poly[e], B = poly[(e + 1) % n];
  let ang = -Math.atan2(B[1] - A[1], B[0] - A[0]);
  const rot = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];
  let q = poly.map((p) => rot(p, ang));
  const ey = q[e][1];
  if (q.reduce((s, p) => s + p[1], 0) / n < ey) { ang += Math.PI; q = poly.map((p) => rot(p, ang)); } // the body above the edge
  const minY = Math.min(...q.map((p) => p[1])), minX = Math.min(...q.map((p) => p[0])), maxX = Math.max(...q.map((p) => p[0]));
  return q.map((p) => [p[0] - (minX + maxX) / 2, p[1] - minY]);
}
// lowest and highest point of the polygon over x (null outside it)
function envelope(poly, x) {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < poly.length; i++) {
    const A = poly[i], B = poly[(i + 1) % poly.length];
    if ((x < Math.min(A[0], B[0])) || (x > Math.max(A[0], B[0]))) continue;
    const t = Math.abs(B[0] - A[0]) < 1e-6 ? 0 : (x - A[0]) / (B[0] - A[0]), y = A[1] + (B[1] - A[1]) * t;
    lo = Math.min(lo, y); hi = Math.max(hi, y);
  }
  return lo === Infinity ? null : [lo, hi];
}

// A height field over a patch of ground that firewood is dropped onto: each piece comes to rest on the ground or on
// the pieces under it (tilted along its length to fit), then raises the field where it lies. Coordinates are in the
// frame of `base` (a Matrix4, default world); groundAt(x, z) is the ground height in that frame.
export function makePile(groundAt, base = null, cell = 0.025) {
  const H = new Map();
  const key = (x, z) => Math.round(x / cell) * 100003 + Math.round(z / cell);
  const hAt = (x, z) => Math.max(groundAt(x, z), H.get(key(x, z)) ?? -Infinity);
  // where a piece with cross-section `poly` (resting face down) would come to lie at (x, z, yaw)
  function fit(poly, len, x, z, yaw) {
    const c = Math.cos(yaw), s = Math.sin(yaw), xs = poly.map((p) => p[0]), x0 = Math.min(...xs), x1 = Math.max(...xs);
    const pts = [];
    for (let t = -len / 2; t <= len / 2 + 1e-6; t += cell) for (let u = x0; u <= x1 + 1e-6; u += cell) {
      const env = envelope(poly, u);
      if (!env) continue;
      const wx = x + u * c + t * s, wz = z - u * s + t * c;
      pts.push({ t, u, wx, wz, env, b: hAt(wx, wz) - env[0] });
    }
    let a = -Infinity, bb = -Infinity;
    for (const p of pts) { if (p.t < 0) a = Math.max(a, p.b); else bb = Math.max(bb, p.b); }
    const slope = Math.max(-0.7, Math.min(0.7, (bb - a) / (len / 2)));
    let y = -Infinity;
    for (const p of pts) y = Math.max(y, p.b - slope * p.t);
    return { y, slope, pts };
  }
  return {
    hAt,
    // drop a piece (kind 'split' | 'round') near (x, z): of `tries` spots within `spread`, it ends up in the lowest
    // (pieces roll off the top of a heap). Returns the height of its top.
    drop(b, kind, x, z, yaw, rng, { len = 0.42, r = 0.12, tries = 1, spread = 0, bark = 0.35 } = {}) {
      let poly = kind === 'round' ? roundPoly(rng, r, 8) : wedgePoly(rng, r);
      const cx = poly.reduce((q, p) => q + p[0], 0) / poly.length, cy = poly.reduce((q, p) => q + p[1], 0) / poly.length;
      poly = poly.map((p) => [p[0] - cx, p[1] - cy]);
      // a split piece lies on one of its split faces, or now and then on its bark; a round on any facet
      const e = kind === 'round' ? (rng() * poly.length) | 0 : rng() < bark ? 1 + ((rng() * (poly.length - 2)) | 0) : rng() < 0.5 ? 0 : poly.length - 1;
      const rp = restOn(poly, e);
      let best = null;
      for (let i = 0; i < tries; i++) {
        const px = x + (i ? (rng() - 0.5) * 2 * spread : 0), pz = z + (i ? (rng() - 0.5) * 2 * spread : 0), yw = yaw + (i ? (rng() - 0.5) * 0.6 : 0);
        const f = fit(rp, len, px, pz, yw);
        if (!best || f.y < best.y) best = { ...f, x: px, z: pz, yaw: yw };
      }
      for (const p of best.pts) { const k = key(p.wx, p.wz), top = best.y + best.slope * p.t + p.env[1]; if (!(H.get(k) >= top)) H.set(k, top); }
      const m = new THREE.Matrix4().compose(new THREE.Vector3(best.x, best.y, best.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.atan(best.slope), best.yaw, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
      if (base) m.premultiply(base);
      if (kind === 'round') { const bk = jit(BARK, rng), en = jit(END, rng); prismFlat(b, m, rp, len, () => bk, en, rng); }
      else {
        const bk = jit(rng() < 0.5 ? BARK : BARK2, rng), sp = jit(rng() < 0.5 ? SPLIT : SPLIT2, rng, 0.16), en = jit(rng() < 0.6 ? END : END2, rng);
        // which edges are split faces: in rest order the polygon keeps its vertex order, so edges 0 and n-1 are the splits
        prismFlat(b, m, rp, len, (i) => (i === 0 || i === rp.length - 1 ? sp : bk), en, rng);
      }
      return best.y + Math.max(...rp.map((p) => p[1]));
    },
  };
}
// like prism, but with the ends cut square enough that the piece's underside stays where the pile put it
function prismFlat(b, m, poly, len, side, cap, rng) {
  const z0 = -len / 2 + (rng() - 0.5) * 0.02, z1 = len / 2 + (rng() - 0.5) * 0.02;
  const P = (p, z) => new THREE.Vector3(p[0], p[1], z).applyMatrix4(m);
  const n = poly.length, lo = poly.map((p) => P(p, z0)), hi = poly.map((p) => P(p, z1));
  for (let i = 1; i < n - 1; i++) { b.tri(hi[0], hi[i], hi[i + 1], cap); b.tri(lo[0], lo[i + 1], lo[i], cap); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; b.quad(lo[i], lo[j], hi[j], hi[i], side(i)); }
}

const mtx = (x, y, z, rx, ry, rz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));

// A loose heap of firewood around (cx, cz): mostly split pieces, a few rounds, thrown on one after another so each
// comes to rest on the ground or the pieces under it; aimed at the middle, they roll off the top into a mound.
export function woodHeap(b, rng, cx, cz, groundAt, R = 1.1, H = 0.75, n = 90) {
  const pile = makePile(groundAt);
  void H;
  for (let i = 0; i < n; i++) {
    const d = R * 0.75 * Math.pow(rng(), 1.4), a = rng() * Math.PI * 2;
    const round = rng() < 0.16, len = 0.34 + rng() * 0.16;
    pile.drop(b, round ? 'round' : 'split', cx + Math.cos(a) * d, cz + Math.sin(a) * d, rng() * Math.PI * 2, rng, { len, r: round ? 0.07 + rng() * 0.05 : 0.1 + rng() * 0.06, tries: 5, spread: R * 0.22 });
  }
  return pile;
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
