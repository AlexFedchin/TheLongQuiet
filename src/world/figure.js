// People: a small rigid-segment rig (pelvis, spine, chest, neck, head, arms, legs) whose parts are modelled from lathe
// profiles and ellipsoids, vertex-coloured, posed by blending named poses (quaternion slerp per joint). Used for Sam's
// own legs (player/body.js); also builds the bundle June carries and her braid (on her rigged model, world/june.js).
import * as THREE from 'three';
import { GeoBuilder } from '../engine/geo.js';
import { patchMaterial } from '../engine/atmosphere.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const C = (h) => new THREE.Color(h);
const _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'); // joints: z (out to the side), then x (swing), then y (turn about the parent bone)

// matrix from position, Euler (XYZ) and scale
export function M(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  return new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz));
}
// cheap smooth value noise for colour variation (cloth weave, mud, skin)
export function wn(x, y, z) {
  return (Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 0.5 + Math.sin(x * 4.1 - y * 3.3 + z * 5.7) * 0.3 + Math.sin(x * 23.1 + z * 17.3 - y * 9.1) * 0.2) * 0.5 + 0.5;
}
export function mixC(a, b, t) { return a.clone().lerp(b, Math.max(0, Math.min(1, t))); }

// a body of revolution along -y (or +y) from radius/height pairs; sx/sz squash the cross-section to an ellipse
export function lathe(b, prof, color, m = new THREE.Matrix4(), { seg = 16, sx = 1, sz = 1 } = {}) {
  const pts = prof.map(([r, y]) => new THREE.Vector2(Math.max(0.0005, r), y));
  const g = new THREE.LatheGeometry(pts, seg);
  g.computeVertexNormals();
  b.addGeometry(g, new THREE.Matrix4().makeScale(sx, 1, sz).premultiply(m), color);
  g.dispose();
}
// ellipsoid
export function ell(b, x, y, z, rx, ry, rz, color, { seg = 16, ex = 0, ey = 0, ez = 0, m } = {}) {
  const g = new THREE.SphereGeometry(1, seg, Math.max(6, seg * 0.6 | 0));
  const mm = M(x, y, z, ex, ey, ez, rx, ry, rz);
  if (m) mm.premultiply(m);
  b.addGeometry(g, mm, color);
  g.dispose();
}
// a tapered tube between two points
export function tube(b, a, c, r0, r1, color, seg = 10) {
  const d = c.clone().sub(a), len = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, false);
  b.addGeometry(g, new THREE.Matrix4().compose(a.clone().add(c).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1)), color);
  g.dispose();
}
// a smooth tube along a polyline of points (radius tapering from r0 to r1), with ball joints so bends stay closed
export function cord(b, pts, r0, r1, color, seg = 8) {
  for (let i = 0; i < pts.length - 1; i++) {
    const t0 = i / (pts.length - 1), t1 = (i + 1) / (pts.length - 1);
    tube(b, pts[i], pts[i + 1], r0 + (r1 - r0) * t0, r0 + (r1 - r0) * t1, color, seg);
    if (i) ell(b, pts[i].x, pts[i].y, pts[i].z, r0 + (r1 - r0) * t0, r0 + (r1 - r0) * t0, r0 + (r1 - r0) * t0, color, { seg });
  }
}

let sharedMat = null;
export const figureMat = () => (sharedMat ||= patchMaterial(new THREE.MeshLambertMaterial({ vertexColors: true })));

// A rig: named joints (THREE.Group) and a builder per joint. pose(name) / blend(a, b, t) set joint rotations.
export class Rig {
  constructor() { this.root = new THREE.Group(); this.j = {}; this.poses = {}; this.parts = []; }
  joint(name, parent, x, y, z) {
    const g = new THREE.Group(); g.name = name; g.position.set(x, y, z);
    (parent ? this.j[parent] : this.root).add(g);
    this.j[name] = g;
    return g;
  }
  // geometry for a joint, built by fn(b) in the joint's own frame
  part(joint, fn, { cast = true, mat } = {}) {
    const b = new GeoBuilder();
    fn(b);
    const m = new THREE.Mesh(b.build(), mat || figureMat());
    m.castShadow = cast; m.receiveShadow = true;
    this.j[joint].add(m);
    this.parts.push(m);
    return m;
  }
  // pose: { joint: [rx, ry, rz], ... } (Euler XYZ); joints not named rest at 0
  definePose(name, p) { this.poses[name] = p; }
  quat(pose, name, out) { const r = this.poses[pose][name]; return r ? out.setFromEuler(_e.set(r[0], r[1], r[2], 'YXZ')) : out.identity(); }
  blend(a, b, t) {
    const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
    for (const n in this.j) {
      this.quat(a, n, qa); this.quat(b, n, qb);
      this.j[n].quaternion.slerpQuaternions(qa, qb, t);
    }
  }
  pose(a) { this.blend(a, a, 0); }
  // layer a small rotation on one joint (breathing, head turns) after a pose
  nudge(name, rx, ry = 0, rz = 0) { this.j[name].quaternion.multiply(_q.setFromEuler(_e.set(rx, ry, rz, 'YXZ'))); }
}

// ---------------------------------------------------------------------- the bundle
// What June carries out of the shaft: Lily, wrapped in June's red quilted jacket, a grey blanket at one end, tied twice
// with the rope. Metres, long axis along z.
export function buildBundle() {
  const b = new GeoBuilder();
  const red = C('#7e3628'), redD = C('#5e261c'), blanket = C('#7a7670'), rope = C('#a08a62'), mud = C('#6e6354'), mudD = C('#4e463c');
  const muddy = (base, lx, ly, lz, amt) => {
    const n = wn(lx * 6.1, ly * 5.3, lz * 6.7), n2 = wn(lx * 19, ly * 17, lz * 23);
    const k = Math.max(0, amt * 1.6 - 0.5 + (n - 0.5) * 1.3 + (n2 - 0.5) * 0.4);
    return mixC(base.clone().multiplyScalar(0.88 + n2 * 0.22), n2 > 0.6 ? mud : mudD, Math.min(0.85, k));
  };
  const quilt = (x, y, z) => mixC(red, redD, (Math.abs(Math.sin(z * 45)) < 0.15 ? 0.7 : 0) + wn(x * 30, y * 30, z * 30) * 0.25).multiplyScalar(0.9 + wn(x * 9, y * 9, z * 9) * 0.15);
  const dirty = (x, y, z) => muddy(quilt(x, y, z), x, y, z, 0.35);
  ell(b, 0, 0, 0, 0.105, 0.09, 0.26, dirty, { seg: 22 });
  // folds: the jacket wrapped round and tucked, a collar at the head end, creases on top
  ell(b, 0.03, 0.035, 0.06, 0.085, 0.06, 0.15, dirty, { seg: 16, ey: 0.35, ez: 0.2 });
  ell(b, -0.04, 0.03, -0.1, 0.075, 0.055, 0.13, dirty, { seg: 16, ey: -0.3, ez: -0.25 });
  ell(b, 0, 0.0, 0.215, 0.09, 0.08, 0.07, (x, y, z) => mixC(dirty(x, y, z), C('#4a2a20'), 0.35), { seg: 14 });
  for (let k = 0; k < 4; k++) ell(b, (k - 1.5) * 0.04, 0.07, -0.02 + (k % 2) * 0.05, 0.03, 0.018, 0.09, dirty, { seg: 10, ey: (k - 1.5) * 0.4 });
  ell(b, 0, 0.0, -0.27, 0.075, 0.07, 0.06, blanket, { seg: 14 });
  const sl = new THREE.CylinderGeometry(0.035, 0.04, 0.22, 10); b.addGeometry(sl, M(0.08, 0.05, 0.02, 0.2, 0, 1.3), redD); sl.dispose();
  for (const z of [-0.12, 0.12]) { const t = new THREE.TorusGeometry(0.1, 0.008, 6, 20); b.addGeometry(t, M(0, 0, z, 0, 0, 0, 1.08, 0.97, 1), rope); t.dispose(); }
  const m = new THREE.Mesh(b.build(), figureMat()); m.castShadow = true; m.receiveShadow = true;
  return m;
}

// June's braid (auburn going grey, a blue hair tie), along a path of points; built in whatever units the points are in
export function buildBraid(path, r0) {
  const b = new GeoBuilder();
  const hair = C('#73402a'), hairL = C('#9a5a38'), grey = C('#a39890');
  const hairC = (x, y, z) => { let c = mixC(hair, hairL, wn(x * 7 / r0, y, z * 7 / r0) * 0.6); if (wn(x * 3.3 / r0 + 3, y * 0.2 / r0, z * 3.3 / r0) > 0.74) c = mixC(c, grey, 0.7); return c; };
  const curve = new THREE.CatmullRomCurve3(path);
  const N = 18;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), p = curve.getPoint(t), tg = curve.getTangent(t), r = r0 * (1 - t * 0.55);
    const side = new THREE.Vector3(-tg.z, 0, tg.x).normalize().multiplyScalar((i % 2 ? 1 : -1) * r * 0.35);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tg).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), i % 2 ? 0.5 : -0.5));
    const g = new THREE.SphereGeometry(1, 12, 8);
    b.addGeometry(g, new THREE.Matrix4().compose(p.clone().add(side), q, new THREE.Vector3(r * 0.85, r * 1.5, r * 0.8)), hairC);
    g.dispose();
  }
  const end = curve.getPoint(1), tg = curve.getTangent(1);
  ell(b, end.x, end.y, end.z, r0 * 0.42, r0 * 0.46, r0 * 0.42, C('#2a4a6a'), { seg: 8 });
  for (let k = 0; k < 5; k++) tube(b, end, end.clone().addScaledVector(tg, r0 * 1.8).add(new THREE.Vector3((k - 2) * r0 * 0.22, 0, (k % 3 - 1) * r0 * 0.2)), r0 * 0.24, r0 * 0.06, hairC, 5);
  return b;
}
