// Shared building blocks for structures and interiors.
import * as THREE from 'three';
import { heightAt } from './layout.js';

export const C = (h) => new THREE.Color(h);
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

export const PAL = {
  log: C('#76583f'), log2: C('#665038'), logEnd: C('#b49266'), chink: C('#8c7c64'), plank: C('#8a6a48'), plankDark: C('#5e4632'),
  floor: C('#9a7650'), floorDark: C('#7a5a3c'), trim: C('#4e3a2a'), roof: C('#6e3328'), roofDark: C('#4a2620'), ceiling: C('#a88a64'),
  stone: C('#8a857c'), stoneDark: C('#5e5a54'), brick: C('#8a4a34'), metal: C('#5a6060'), iron: C('#262422'), brass: C('#b08a3a'),
  rust: C('#7a4a30'), green: C('#5e6e58'), concrete: C('#a8a49a'), concreteDark: C('#7c7870'), white: C('#e8e2d4'),
  black: C('#1c1a18'), red: C('#8a2a22'), cloth: C('#8a3a2a'), plaid: C('#a83a2a'), blue: C('#2c3a5a'), yellow: C('#d8a830'),
  paper: C('#e8dcc0'), rope: C('#a89068'), canvas: C('#a8643a'), teal: C('#4a7470'), glassDark: C('#1a2228'), enamel: C('#e4e0d6'),
  leather: C('#6a3e26'), wool: C('#5a5a48'), curtain: C('#5e7468'), mattress: C('#d8cfbc'),
};

export function frameAt(x, z, rot, y) {
  const yy = y ?? heightAt(x, z);
  const m = new THREE.Matrix4().compose(V(x, yy, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), rot), V(1, 1, 1));
  return { m, rot, x, z, y: yy, toWorld: (lx, ly, lz) => V(lx, ly, lz).applyMatrix4(m) };
}

// child frame inside a parent frame (position + extra yaw)
export function subFrame(f, lx, ly, lz, ry = 0) {
  const m = new THREE.Matrix4().compose(V(lx, ly, lz), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), V(1, 1, 1)).premultiply(f.m);
  return { m, rot: f.rot + ry, toWorld: (x, y, z) => V(x, y, z).applyMatrix4(m) };
}

// Log wall with openings. u runs along the wall from a to c. Openings: [{u0,u1,y0,y1}] (y relative to frame).
export function logWall(b, f, a, c, height, openings, { logR = 0.14, ext = 0.3, chink = true } = {}) {
  const dir = V(c.x - a.x, 0, c.z - a.z);
  const L = dir.length();
  dir.normalize();
  const step = logR * 1.85;
  const rows = Math.floor(height / step);
  const ry = Math.atan2(-dir.z, dir.x);
  for (let k = 0; k < rows; k++) {
    const y = a.y + logR + k * step;
    const cuts = openings.filter((o) => y + logR * 0.6 > o.y0 && y - logR * 0.6 < o.y1).sort((p, q) => p.u0 - q.u0);
    let u = -ext;
    const segs = [];
    for (const o of cuts) { if (o.u0 > u) segs.push([u, o.u0]); u = Math.max(u, o.u1); }
    if (u < L + ext) segs.push([u, L + ext]);
    const tone = (k * 7919) % 11;
    const col = (k % 2 ? PAL.log : PAL.log2).clone().multiplyScalar(0.88 + tone * 0.022);
    // A row cut by an opening but lying mostly below (or above) it keeps a shortened log under the sill
    // (or over the head), so there is no see-through gap between the last full log and the frame.
    for (const o of cuts) {
      const lo = y < o.y0 ? y - logR : y > o.y1 ? o.y1 : null;
      const hi = y < o.y0 ? o.y0 : y > o.y1 ? y + logR : null;
      if (lo === null || hi - lo < 0.005) continue;
      const cu0 = Math.max(o.u0, 0), cu1 = Math.min(o.u1, L), cu = (cu0 + cu1) / 2;
      if (cu1 - cu0 > 0.01) b.boxAt(cu1 - cu0, hi - lo, logR * 1.9, a.x + dir.x * cu, (lo + hi) / 2, a.z + dir.z * cu, col, ry, 0, 0, f.m);
    }
    for (const [u0, u1] of segs) {
      const p0 = V(a.x + dir.x * u0, y, a.z + dir.z * u0), p1 = V(a.x + dir.x * u1, y, a.z + dir.z * u1);
      b.beam(p0, p1, logR * 2, col, f.m, 8);
      // pale end grain caps where the log is cut at an opening
      for (const [uu, pp] of [[u0, p0], [u1, p1]]) {
        if (uu > 0.05 && uu < L - 0.05) b.cylAt(logR * 0.97, logR * 0.97, 0.012, 8, pp.x, pp.y, pp.z, PAL.logEnd, 0, ry, Math.PI / 2, f.m);
      }
      if (chink && k > 0) {
        const mid = (u0 + u1) / 2, len = Math.max(0.01, Math.min(u1, L) - Math.max(u0, 0));
        const cu = (Math.max(u0, 0) + Math.min(u1, L)) / 2;
        if (len > 0.02) b.boxAt(len, 0.032, logR * 2.2, a.x + dir.x * cu, y - step / 2, a.z + dir.z * cu, PAL.chink, ry, 0, 0, f.m);
        void mid;
      }
    }
  }
}

export function chair(b, f, x, y, z, ry, color = PAL.plank, dark = PAL.plankDark) {
  const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), V(1, 1, 1)).premultiply(f.m);
  b.boxAt(0.44, 0.05, 0.42, 0, 0.45, 0, color, 0, 0, 0, m);
  for (const [a, c] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]]) b.cylAt(0.022, 0.018, 0.45, 6, a, 0.225, c, dark, 0, 0, 0, m);
  for (const s of [-0.19, 0.19]) b.cylAt(0.02, 0.02, 0.52, 6, s, 0.72, -0.19, dark, 0, 0, 0, m);
  for (let i = 0; i < 3; i++) b.boxAt(0.36, 0.05, 0.025, 0, 0.6 + i * 0.13, -0.19, color, 0, 0, 0, m);
  b.boxAt(0.36, 0.02, 0.02, 0, 0.15, 0.18, dark, 0, 0, 0, m);
  b.boxAt(0.36, 0.02, 0.02, 0, 0.15, -0.18, dark, 0, 0, 0, m);
  return m;
}

// A sign board: a thin box whose front (and optionally back) face carries the painted text. The text is part of the
// board itself, so there is no second surface a hair away from it to z-fight and flicker.
export function signBoard(parent, texture, f, x, y, z, ry, w, h, opts = {}) {
  const face = new THREE.MeshLambertMaterial({ map: texture });
  const edge = new THREE.MeshLambertMaterial({ color: opts.edge || '#4a3020' });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, opts.d || 0.045), [edge, edge, edge, edge, face, opts.back ? face : edge]);
  m.position.copy(f.toWorld(x, y, z));
  m.rotation.set(opts.rx || 0, f.rot + ry, opts.rz || 0, 'YXZ');
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function texturedPlane(parent, texture, f, x, y, z, ry, w, h, opts = {}) {
  // planes sit on walls and boards: a depth offset keeps them in front of the surface behind instead of flickering
  const mat = new THREE.MeshLambertMaterial({ map: texture, side: opts.double ? THREE.DoubleSide : THREE.FrontSide, transparent: !!opts.transparent, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.copy(f.toWorld(x, y, z));
  m.rotation.set(opts.rx || 0, f.rot + ry, opts.rz || 0, 'YXZ');
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

// textured box (e.g. blanket, book) — texture on every face
export function texturedBox(parent, texture, f, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0, color) {
  const mat = new THREE.MeshLambertMaterial({ map: texture, color: color || 0xffffff });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.copy(f.toWorld(x, y, z));
  m.rotation.set(rx, f.rot + ry, rz, 'YXZ');
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
