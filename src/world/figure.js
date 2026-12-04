// People: a small rigid-segment rig (pelvis, spine, chest, neck, head, arms, legs) whose parts are modelled from lathe
// profiles and ellipsoids, vertex-coloured, posed by blending named poses (quaternion slerp per joint). Used for June
// (sitting on the ore cart rails at dawn, climbing the rope out of the shaft) and for Sam's own legs (player/body.js).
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

// ---------------------------------------------------------------------- June
// June Ash, 47, nine years a fire lookout: auburn hair going grey in a long braid over her shoulder, Daniel's heavy wool
// coat (too big for her, sleeves rolled), a cream fisherman's sweater, faded jeans, laced leather boots. Grey with mud
// from the shaft. The bundle is Lily, wrapped in June's red quilted jacket and tied with the rope.
export function buildJune() {
  const R = new Rig();
  const skin = C('#dca88a'), skinD = C('#b98068'), blush = C('#d48a7a'), lips = C('#a8645e'), lash = C('#3a2620'), brow = C('#5a3424');
  const hair = C('#73402a'), hairL = C('#9a5a38'), grey = C('#a39890'), coat = C('#5e5242'), coatD = C('#463c30'), lining = C('#6e2e26');
  const sweater = C('#bcae8e'), sweaterD = C('#a49474'), jeans = C('#53627a'), jeansL = C('#7584a0'), boot = C('#5c3c24'), bootD = C('#3a2616'), sole = C('#1e1814');
  const mud = C('#6e6354'), mudD = C('#4e463c');
  // mud: blotches that thicken toward the ground (and on the right side, where she slid down the rock)
  const muddy = (base, lx, ly, lz, amt) => {
    const n = wn(lx * 6.1, ly * 5.3, lz * 6.7), n2 = wn(lx * 19, ly * 17, lz * 23);
    const k = Math.max(0, amt * 1.6 - 0.5 + (n - 0.5) * 1.3 + (n2 - 0.5) * 0.4);
    return mixC(base.clone().multiplyScalar(0.88 + n2 * 0.22), n2 > 0.6 ? mud : mudD, Math.min(0.85, k));
  };
  const weave = (base, lx, ly, lz, s = 1) => base.clone().multiplyScalar(0.9 + wn(lx * 40 * s, ly * 40 * s, lz * 40 * s) * 0.16);

  // joints (standing proportions, metres; +z forward, limbs hang along -y)
  R.joint('pelvis', null, 0, 0.98, 0);
  R.joint('spine', 'pelvis', 0, 0.09, 0);
  R.joint('chest', 'spine', 0, 0.19, 0);
  R.joint('neck', 'chest', 0, 0.23, 0.0);
  R.joint('head', 'neck', 0, 0.075, 0.01);
  for (const s of [-1, 1]) {
    const S = s < 0 ? 'R' : 'L'; // +x is her left
    R.joint('shoulder' + S, 'chest', s * 0.17, 0.165, -0.01);
    R.joint('elbow' + S, 'shoulder' + S, 0, -0.285, 0);
    R.joint('wrist' + S, 'elbow' + S, 0, -0.25, 0);
    R.joint('hip' + S, 'pelvis', s * 0.092, -0.06, 0.0);
    R.joint('knee' + S, 'hip' + S, 0, -0.43, 0);
    R.joint('ankle' + S, 'knee' + S, 0, -0.42, 0);
  }

  // pelvis: jeans seat and hips under the coat, the coat's back skirt
  R.part('pelvis', (b) => {
    ell(b, 0, -0.035, -0.005, 0.165, 0.11, 0.12, (x, y, z) => muddy(weave(jeans, x, y, z), x, y, z, 0.3));
    ell(b, 0, 0.03, 0, 0.158, 0.06, 0.112, C('#2a221c')); // belt line
    const g = new THREE.CylinderGeometry(0.2, 0.23, 0.42, 18, 1, true, Math.PI * 0.62, Math.PI * 0.76); // back half of the skirt
    b.addGeometry(g, M(0, -0.16, -0.01, 0, Math.PI, 0, 1, 1, 0.85), (x, y, z) => muddy(weave(coat, x, y, z), x, y + 0.2, z, 0.25 - y * 0.6));
    g.dispose();
    const gi = new THREE.CylinderGeometry(0.195, 0.225, 0.41, 18, 1, true, Math.PI * 0.62, Math.PI * 0.76);
    gi.scale(-1, 1, 1); // the lining, seen from inside
    b.addGeometry(gi, M(0, -0.16, -0.01, 0, Math.PI, 0, 1, 1, 0.85), lining);
    gi.dispose();
  });
  // lower back / waist in the coat
  R.part('spine', (b) => {
    lathe(b, [[0.0, -0.02], [0.168, -0.02], [0.172, 0.06], [0.176, 0.2], [0.0, 0.2]], (x, y, z) => muddy(weave(coat, x, y, z), x, y, z, 0.15), M(0, 0, 0), { sx: 1.1, sz: 0.8, seg: 20 });
    for (let i = 0; i < 2; i++) ell(b, 0.012, 0.03 + i * 0.12, 0.138, 0.011, 0.011, 0.006, C('#1c1612')); // buttons
    for (const s of [-1, 1]) ell(b, s * 0.11, 0.06, 0.125, 0.06, 0.04, 0.012, coatD, { ey: s * 0.5 }); // pocket flaps
  });
  // chest and shoulders in the coat; the sweater's roll neck and the turned-up collar
  R.part('chest', (b) => {
    lathe(b, [[0.0, -0.01], [0.176, -0.01], [0.185, 0.08], [0.19, 0.15], [0.165, 0.2], [0.11, 0.235], [0.0, 0.24]], (x, y, z) => muddy(weave(coat, x, y, z), x, y, z, 0.08 + Math.max(0, x) * 0.6), M(0, 0, 0), { sx: 1.14, sz: 0.78, seg: 22 });
    // the coat hangs open at the top: lapels folded back, the sweater between them
    ell(b, 0, 0.19, 0.088, 0.062, 0.05, 0.045, (x, y, z) => weave(sweater, x, y, z, 2).multiplyScalar(0.85 + 0.12 * Math.abs(Math.sin(x * 160)))); // the sweater, filling the open neck of the coat
    for (const s of [-1, 1]) {
      const g = new THREE.BoxGeometry(0.05, 0.15, 0.012);
      b.addGeometry(g, M(s * 0.068, 0.14, 0.132, -0.15, s * 0.45, s * 0.3), coatD);
      g.dispose();
    }
    lathe(b, [[0.0, 0.215], [0.068, 0.215], [0.074, 0.245], [0.07, 0.29], [0.058, 0.305], [0.0, 0.305]], (x, y, z) => weave(sweater, x, y, z, 2).multiplyScalar(0.88 + 0.14 * Math.abs(Math.sin(Math.atan2(x, z) * 9))), M(0, 0, 0.012), { seg: 20 }); // roll neck, ribbed
    const col = new THREE.CylinderGeometry(0.115, 0.1, 0.07, 18, 1, true, Math.PI * 0.35, Math.PI * 1.3); // collar, turned up behind the neck, open at the front
    b.addGeometry(col, M(0, 0.24, -0.015, 0, Math.PI, 0), (x, y, z) => weave(coat, x, y, z)); col.dispose();
    const coli = new THREE.CylinderGeometry(0.112, 0.097, 0.068, 18, 1, true, Math.PI * 0.35, Math.PI * 1.3); coli.scale(-1, 1, 1);
    b.addGeometry(coli, M(0, 0.24, -0.015, 0, Math.PI, 0), lining); coli.dispose();
    for (const s of [-1, 1]) ell(b, s * 0.17, 0.165, -0.01, 0.075, 0.07, 0.07, (x, y, z) => muddy(weave(coat, x, y, z), x, y, z, 0.05)); // shoulders
  });
  R.part('neck', (b) => { lathe(b, [[0, -0.02], [0.046, -0.02], [0.042, 0.04], [0.044, 0.09], [0, 0.09]], skin, M(0, 0, 0.005), { sz: 0.95 }); });

  // head: the skull, a face with lowered lids, hair drawn back into a braid
  R.part('head', (b) => {
    const face = (x, y, z) => {
      let c = skin.clone();
      const cheek = Math.exp(-(((Math.abs(x) - 0.048) / 0.022) ** 2 + ((y - 0.075) / 0.02) ** 2 + ((z - 0.07) / 0.03) ** 2));
      c = mixC(c, blush, cheek * 0.45);
      if (z < 0.02) c.multiplyScalar(0.92); // the shadowed sides
      c = mixC(c, skinD, Math.max(0, (0.05 - y) * 4) * 0.3); // under the jaw
      if (x > 0.02 && y > 0.04 && y < 0.11 && z > 0.05 && wn(x * 40, y * 40, z * 40) > 0.58) c = mixC(c, mud, 0.55); // a smear of mud on her left cheek
      return c;
    };
    ell(b, 0, 0.1, 0.008, 0.087, 0.11, 0.1, face, { seg: 28 });
    ell(b, 0, 0.048, 0.04, 0.058, 0.044, 0.055, face, { seg: 20 }); // jaw and chin
    ell(b, 0, 0.035, 0.068, 0.022, 0.02, 0.02, face, { seg: 12 }); // chin
    for (const s of [-1, 1]) ell(b, s * 0.047, 0.075, 0.07, 0.03, 0.025, 0.028, face, { seg: 12 }); // cheekbones
    // nose: bridge, tip, wings
    ell(b, 0, 0.1, 0.094, 0.012, 0.03, 0.016, face, { seg: 12, ex: -0.25 });
    ell(b, 0, 0.076, 0.106, 0.014, 0.012, 0.014, face, { seg: 12 });
    for (const s of [-1, 1]) ell(b, s * 0.012, 0.074, 0.099, 0.009, 0.008, 0.01, skinD, { seg: 8 });
    // closed, lowered eyes: lid, lash line, a little shadow above
    for (const s of [-1, 1]) {
      ell(b, s * 0.032, 0.11, 0.084, 0.019, 0.011, 0.011, face, { seg: 12, ey: s * 0.35 }); // eyelid
      ell(b, s * 0.032, 0.104, 0.091, 0.017, 0.0022, 0.004, lash, { seg: 10, ey: s * 0.35, ez: s * -0.08 }); // lash line
      ell(b, s * 0.035, 0.134, 0.088, 0.021, 0.0042, 0.008, brow, { seg: 10, ey: s * 0.32, ez: s * 0.14 }); // brows, the inner ends raised
      ell(b, s * 0.086, 0.098, -0.002, 0.012, 0.026, 0.019, skinD, { seg: 10 }); // ears
    }
    // mouth: upper and lower lip, the corners turned down a little
    ell(b, 0, 0.058, 0.094, 0.021, 0.0055, 0.009, lips, { seg: 12 });
    ell(b, 0, 0.051, 0.092, 0.017, 0.0065, 0.009, mixC(lips, skin, 0.3), { seg: 12 });
    for (const s of [-1, 1]) ell(b, s * 0.021, 0.054, 0.088, 0.004, 0.003, 0.004, skinD, { seg: 6 });
    // hair: a cap over the crown and back of the head, drawn back from the forehead, streaked with grey
    const hairC = (x, y, z) => {
      const streak = wn(x * 70, 0, z * 70 + y * 8);
      let c = mixC(hair, hairL, streak * 0.6);
      if (wn(x * 33 + 3, y * 2, z * 33) > 0.74) c = mixC(c, grey, 0.75);
      return c.multiplyScalar(0.85 + 0.25 * Math.max(0, y - 0.1) * 6);
    };
    const cap = new THREE.SphereGeometry(1, 32, 20, 0, Math.PI * 2, 0, 1.66);
    b.addGeometry(cap, M(0, 0.108, -0.006, -0.82, 0, 0, 0.095, 0.12, 0.11), hairC); cap.dispose();
    ell(b, 0, 0.085, -0.075, 0.075, 0.07, 0.05, hairC, { seg: 16 }); // fullness gathered at the back, into the braid
    for (const s of [-1, 1]) ell(b, s * 0.077, 0.13, -0.012, 0.024, 0.05, 0.062, hairC, { seg: 14, ez: s * 0.12, ex: 0.3 }); // swept back over the temples and the tops of the ears

    // a few loose strands fallen forward
    cord(b, [V(-0.04, 0.2, 0.07), V(-0.065, 0.16, 0.09), V(-0.072, 0.11, 0.085), V(-0.066, 0.07, 0.07)], 0.004, 0.002, hairL, 6);
    cord(b, [V(0.03, 0.205, 0.07), V(0.058, 0.17, 0.088), V(0.07, 0.13, 0.086)], 0.0035, 0.002, hair, 6);
    // the braid: from the nape, round her left side and over the shoulder onto her chest
    const path = [V(0.0, 0.06, -0.085), V(0.05, 0.02, -0.075), V(0.09, -0.02, -0.04), V(0.11, -0.07, 0.01), V(0.115, -0.13, 0.05), V(0.11, -0.2, 0.075), V(0.104, -0.27, 0.085), V(0.1, -0.33, 0.088)];
    const curve = new THREE.CatmullRomCurve3(path);
    const N = 16;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1), p = curve.getPoint(t), tg = curve.getTangent(t), r = 0.026 * (1 - t * 0.55);
      const side = V(-tg.z, 0, tg.x).normalize().multiplyScalar((i % 2 ? 1 : -1) * r * 0.35);
      const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), tg);
      const g = new THREE.SphereGeometry(1, 12, 8);
      b.addGeometry(g, new THREE.Matrix4().compose(p.clone().add(side), q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), (i % 2 ? 0.5 : -0.5))), V(r * 0.85, r * 1.5, r * 0.8)), hairC);
      g.dispose();
    }
    const end = curve.getPoint(1);
    ell(b, end.x, end.y - 0.005, end.z, 0.011, 0.012, 0.011, C('#2a4a6a'), { seg: 8 }); // the hair tie
    for (let k = 0; k < 5; k++) tube(b, end, end.clone().add(V((k - 2) * 0.006, -0.045 - (k % 2) * 0.01, (k % 3 - 1) * 0.005)), 0.006, 0.0015, hairC, 5); // the tuft
  });

  // arms: Daniel's sleeves, too long and rolled back twice; the sweater cuff; bare hands
  for (const s of [-1, 1]) {
    const S = s < 0 ? 'R' : 'L';
    R.part('shoulder' + S, (b) => {
      lathe(b, [[0, 0.03], [0.07, 0.02], [0.068, -0.06], [0.062, -0.18], [0.057, -0.29], [0, -0.29]], (x, y, z) => muddy(weave(coat, x, y, z), x, y, z, 0.12 + (s > 0 ? 0.25 : 0)), M(0, 0, 0), { sz: 0.95 });
    });
    R.part('elbow' + S, (b) => {
      ell(b, 0, 0, 0, 0.057, 0.057, 0.057, coat);
      lathe(b, [[0, 0], [0.056, 0], [0.054, -0.1], [0.052, -0.17], [0, -0.17]], (x, y, z) => muddy(weave(coat, x, y, z), x, y, z, 0.2), M(0, 0, 0));
      lathe(b, [[0.051, -0.16], [0.062, -0.165], [0.064, -0.2], [0.058, -0.212], [0.0, -0.212]], (x, y, z) => weave(lining, x, y, z), M(0, 0, 0)); // the rolled cuff shows the lining
      lathe(b, [[0.0, -0.205], [0.044, -0.205], [0.042, -0.24], [0.0, -0.24]], (x, y, z) => weave(sweaterD, x, y, z, 2), M(0, 0, 0)); // sweater cuff
      lathe(b, [[0.0, -0.235], [0.03, -0.235], [0.028, -0.252], [0, -0.252]], skin, M(0, 0, 0), { sz: 0.75 }); // wrist
    });
    R.part('wrist' + S, (b) => {
      const hs = (x, y, z) => mixC(skin, mud, wn(x * 60, y * 60, z * 60) > 0.62 ? 0.5 : 0.06);
      ell(b, 0, -0.047, 0.004, 0.041, 0.052, 0.02, hs, { seg: 16 }); // palm
      // fingers, gently curled (holding on)
      for (let k = 0; k < 4; k++) {
        const fx = (k - 1.5) * 0.017, len = [0.04, 0.045, 0.043, 0.035][k];
        const p0 = V(fx, -0.09, 0.0), p1 = V(fx, -0.09 - len * 0.6, 0.012), p2 = V(fx, -0.09 - len * 0.85, 0.035), p3 = V(fx, -0.09 - len * 0.8, 0.05);
        cord(b, [p0, p1, p2, p3], 0.0105, 0.0085, hs, 8);
      }
      cord(b, [V(-s * 0.03, -0.035, 0.008), V(-s * 0.045, -0.06, 0.025), V(-s * 0.04, -0.08, 0.04)], 0.0095, 0.007, hs, 7); // thumb
    });
    // legs: faded jeans, worn pale at the thigh and knee, mud from the knee down; leather boots, laced
    R.part('hip' + S, (b) => {
      lathe(b, [[0, 0.02], [0.086, 0.02], [0.09, -0.08], [0.082, -0.22], [0.07, -0.34], [0.06, -0.43], [0, -0.43]], (x, y, z) => {
        const worn = Math.max(0, z) * 6 * (0.5 + 0.5 * wn(x * 20, y * 8, z * 20));
        return muddy(mixC(weave(jeans, x, y, z), jeansL, worn * 0.5), x, y, z, Math.max(0, -y - 0.2) * 1.2 + (s > 0 ? 0.2 : 0));
      }, M(0, 0, 0), { sz: 1.05, seg: 18 });
      // the coat's front panel lying over the thigh
      const g = new THREE.CylinderGeometry(0.108, 0.098, 0.32, 14, 1, true, -Math.PI * 0.45, Math.PI * 0.9);
      b.addGeometry(g, M(s * 0.012, -0.13, 0.01, 0, 0, 0, 1, 1, 1.08), (x, y, z) => muddy(weave(coat, x, y, z), x, y, z, 0.25 - y)); g.dispose();
    });
    R.part('knee' + S, (b) => {
      ell(b, 0, 0, 0.005, 0.061, 0.061, 0.062, (x, y, z) => muddy(mixC(weave(jeans, x, y, z), jeansL, 0.25), x, y, z, 0.6));
      lathe(b, [[0, 0], [0.06, 0], [0.062, -0.1], [0.052, -0.24], [0.046, -0.3], [0, -0.3]], (x, y, z) => muddy(weave(jeans, x, y, z), x, y, z, 0.6 - y), M(0, 0, 0));
      // boot shaft with a padded collar, eyelets and laces up the front
      lathe(b, [[0, -0.27], [0.066, -0.27], [0.064, -0.33], [0.061, -0.42], [0, -0.42]], (x, y, z) => muddy(boot, x, y, z, 0.5), M(0, 0, 0), { seg: 16 });
      const tor = new THREE.TorusGeometry(0.064, 0.012, 6, 18); b.addGeometry(tor, M(0, -0.27, 0, Math.PI / 2), bootD); tor.dispose();
      for (let k = 0; k < 5; k++) {
        const y = -0.29 - k * 0.026;
        for (const t of [-1, 1]) ell(b, t * 0.018, y, 0.061, 0.004, 0.004, 0.003, C('#8a8278'), { seg: 6 });
        const lace = new THREE.BoxGeometry(0.04, 0.004, 0.004); b.addGeometry(lace, M(0, y - 0.012, 0.064, 0, 0, (k % 2 ? 0.45 : -0.45)), C('#2a201a')); lace.dispose();
      }
    });
    R.part('ankle' + S, (b) => {
      const bc = (x, y, z) => muddy(boot, x, y, z, 0.7);
      ell(b, 0, -0.025, 0.04, 0.055, 0.05, 0.1, bc, { seg: 18 }); // instep and vamp
      ell(b, 0, -0.035, 0.125, 0.048, 0.035, 0.045, bc, { seg: 14 }); // toe cap
      ell(b, 0, -0.03, -0.035, 0.05, 0.045, 0.05, bc, { seg: 14 }); // heel
      const so = new THREE.BoxGeometry(0.106, 0.026, 0.27); b.addGeometry(so, M(0, -0.07, 0.045), sole); so.dispose();
      const ts = new THREE.CylinderGeometry(0.053, 0.053, 0.026, 14, 1, false, 0, Math.PI); b.addGeometry(ts, M(0, -0.07, 0.18, 0, Math.PI / 2, 0), sole); ts.dispose(); // round toe of the sole
    });
  }

  // the bundle: Lily, wrapped in June's red quilted jacket, a grey blanket at one end, tied twice with rope
  const bundle = new THREE.Group();
  {
    const b = new GeoBuilder();
    const red = C('#7e3628'), redD = C('#5e261c'), blanket = C('#7a7670'), rope = C('#a08a62');
    const quilt = (x, y, z) => mixC(red, redD, (Math.abs(Math.sin(z * 45)) < 0.15 ? 0.7 : 0) + wn(x * 30, y * 30, z * 30) * 0.25).multiplyScalar(0.9 + wn(x * 9, y * 9, z * 9) * 0.15);
    const dirty = (x, y, z) => muddy(quilt(x, y, z), x, y, z, 0.35);
    ell(b, 0, 0, 0, 0.105, 0.09, 0.26, dirty, { seg: 22 });
    // folds: the jacket wrapped round and tucked, a collar at the head end, the hem bunched at the foot
    ell(b, 0.03, 0.035, 0.06, 0.085, 0.06, 0.15, dirty, { seg: 16, ey: 0.35, ez: 0.2 });
    ell(b, -0.04, 0.03, -0.1, 0.075, 0.055, 0.13, dirty, { seg: 16, ey: -0.3, ez: -0.25 });
    ell(b, 0, 0.0, 0.215, 0.09, 0.08, 0.07, (x, y, z) => mixC(dirty(x, y, z), C('#4a2a20'), 0.35), { seg: 14 }); // corduroy collar
    for (let k = 0; k < 4; k++) ell(b, (k - 1.5) * 0.04, 0.07, -0.02 + (k % 2) * 0.05, 0.03, 0.018, 0.09, dirty, { seg: 10, ey: (k - 1.5) * 0.4 }); // creases on top
    ell(b, 0, 0.0, -0.27, 0.075, 0.07, 0.06, blanket, { seg: 14 }); // blanket end
    const sl = new THREE.CylinderGeometry(0.035, 0.04, 0.22, 10); b.addGeometry(sl, M(0.08, 0.05, 0.02, 0.2, 0, 1.3), redD); sl.dispose(); // a sleeve wrapped round
    for (const z of [-0.12, 0.12]) { const t = new THREE.TorusGeometry(0.1, 0.008, 6, 20); b.addGeometry(t, M(0, 0, z, 0, 0, 0, 1.08, 0.97, 1), rope); t.dispose(); }
    const m = new THREE.Mesh(b.build(), figureMat()); m.castShadow = true; m.receiveShadow = true;
    bundle.add(m);
  }
  R.bundle = bundle;

  // poses -----------------------------------------------------------------
  // sitting low on the rail (seat ~0.12 m above the ground), knees up, the bundle across her lap, head bowed over it
  R.definePose('sit', {
    pelvis: [-0.3, 0, 0], spine: [0.3, 0, 0], chest: [0.18, 0, 0], neck: [0.2, 0.05, 0.04], head: [0.22, 0.15, 0.06],
    hipL: [-1.62, 0.16, 0], kneeL: [2.15, 0, 0], ankleL: [-0.48, 0, 0],
    hipR: [-1.5, -0.14, 0], kneeR: [1.98, 0, 0], ankleR: [-0.4, 0, 0],
    shoulderL: [-0.5, 0, 0.1], elbowL: [-1.3, -0.95, 0], wristL: [0.35, 2.3, 0],
    shoulderR: [-0.62, 0, -0.1], elbowR: [-1.2, 0.85, 0], wristR: [0.35, -2.3, 0],
  });
  // on the rope, hands overhead, one knee up (A and B alternate as she climbs)
  R.definePose('climbA', {
    spine: [0.1, 0, 0], neck: [-0.25, 0, 0], head: [-0.35, 0, 0],
    shoulderL: [-2.85, 0, 0.1], elbowL: [-0.35, 0, 0], wristL: [0, 0, 0],
    shoulderR: [-2.3, 0, -0.15], elbowR: [-1.1, 0, 0], wristR: [0, 0, 0],
    hipL: [-1.1, 0, -0.1], kneeL: [1.5, 0, 0], ankleL: [-0.3, 0, 0],
    hipR: [-0.2, 0, 0.05], kneeR: [0.5, 0, 0], ankleR: [0.3, 0, 0],
  });
  R.definePose('climbB', {
    spine: [0.1, 0, 0], neck: [-0.2, 0, 0], head: [-0.35, 0, 0],
    shoulderL: [-2.3, 0, 0.15], elbowL: [-1.1, 0, 0], wristL: [0, 0, 0],
    shoulderR: [-2.85, 0, -0.1], elbowR: [-0.35, 0, 0], wristR: [0, 0, 0],
    hipL: [-0.2, 0, -0.05], kneeL: [0.5, 0, 0], ankleL: [0.3, 0, 0],
    hipR: [-1.1, 0, 0.1], kneeR: [1.5, 0, 0], ankleR: [-0.3, 0, 0],
  });
  // at the lip of the shaft: forearms flat on the collar timber, chest over the edge, looking up
  R.definePose('edge', {
    spine: [0.55, 0, 0], chest: [0.25, 0, 0], neck: [-0.55, 0, 0], head: [-0.45, 0, 0],
    shoulderL: [-1.75, 0, 0.35], elbowL: [-0.9, 0, 0], wristL: [0.9, 0, 0],
    shoulderR: [-1.7, 0, -0.35], elbowR: [-0.95, 0, 0], wristR: [0.9, 0, 0],
    hipL: [-0.3, 0, 0], kneeL: [0.6, 0, 0], hipR: [0.1, 0, 0], kneeR: [0.3, 0, 0],
  });
  R.pose('sit');
  return R;
}
