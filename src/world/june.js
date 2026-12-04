// June in the world: sitting on the ore cart rails at dawn in the light ending, and on the rope in the shaft while Sam
// hauls her up. The figure is "Woman character" by Incod ART 3D (Sketchfab, CC BY 4.0; see CREDITS.md), slimmed by
// scripts/models/june.mjs and repainted by scripts/models/june_textures.py: auburn hair going grey with a braid, a cream
// sweater, faded muddy jeans, leather boots, and Daniel's brown wool coat, grown here as a shell over her body mesh that
// bends with the same skeleton. Poses aim each bone of the Mixamo skeleton along a direction in her own frame.
// The story switches her with dynamic.june.show(mode) and drives the haul with june.haul({ climb, stroke, out }).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { POI } from './layout.js';
import { patchMaterial } from '../engine/atmosphere.js';
import { buildBundle, buildBraid, figureMat } from './figure.js';

const HEIGHT = 1.66; // metres (the model is 177 units tall)
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const smooth = (x) => x * x * (3 - 2 * x);

// pose: bone -> direction it points (toward its child) in her frame (+z ahead, +x her left, +y up); parents first.
// Every pose lists the same bones, so any two blend cleanly.
const B = (hips, sp, sp1, sp2, neck, head, la, lfa, lh, ra, rfa, rh, lul, ll, lf, rul, rl, rf) => [
  ['Hips', hips], ['Spine', sp], ['Spine1', sp1], ['Spine2', sp2], ['Neck', neck], ['Head', head],
  ['LeftArm', la], ['LeftForeArm', lfa], ['LeftHand', lh], ['RightArm', ra], ['RightForeArm', rfa], ['RightHand', rh],
  ['LeftUpLeg', lul], ['LeftLeg', ll], ['LeftFoot', lf], ['RightUpLeg', rul], ['RightLeg', rl], ['RightFoot', rf]];
// on the rope, walking up the cribbing: leaning back from the rope, both hands on it (one high, one at her chest),
// boots flat on the wall, face turned up into Sam's light. A and B swap hands and feet as she climbs.
const climb = (s) => B(V(0, 0.93, -0.36), V(0, 0.94, -0.33), V(0, 0.95, -0.3), V(0, 0.96, -0.27), V(0, 0.9, -0.1), V(0.05 * s, 0.55, -0.83),
  s > 0 ? V(0.1, 0.8, 0.6) : V(0.2, 0.3, 0.93), s > 0 ? V(-0.12, 0.85, 0.5) : V(-0.25, 0.6, 0.76), V(-0.3, 0.5, 0.8),
  s > 0 ? V(-0.2, 0.3, 0.93) : V(-0.1, 0.8, 0.6), s > 0 ? V(0.25, 0.6, 0.76) : V(0.12, 0.85, 0.5), V(0.3, 0.5, 0.8),
  s > 0 ? V(0.14, -0.25, 0.96) : V(0.1, -0.72, 0.69), s > 0 ? V(0, -0.86, 0.5) : V(0, -0.5, 0.86), V(0, 0.55, 0.83),
  s > 0 ? V(-0.1, -0.72, 0.69) : V(-0.14, -0.25, 0.96), s > 0 ? V(0, -0.5, 0.86) : V(0, -0.86, 0.5), V(0, 0.55, 0.83));
const POSES = {
  // low on the rail, knees up, the bundle across her lap, bent over it
  sit: B(V(0, 0.96, -0.28), V(0, 0.95, 0.3), V(0, 0.9, 0.42), V(0, 0.86, 0.5), V(0, 0.78, 0.62), V(0.06, 0.6, 0.8),
    V(0.32, -0.8, 0.5), V(-0.72, -0.22, 0.66), V(-0.6, -0.4, 0.68), V(-0.32, -0.8, 0.5), V(0.72, -0.22, 0.66), V(0.6, -0.4, 0.68),
    V(0.2, 0.32, 0.93), V(0.04, -0.94, 0.33), V(0, -0.55, 0.83), V(-0.16, 0.28, 0.95), V(-0.03, -0.95, 0.3), V(0, -0.55, 0.83)),
  climbA: climb(1),
  climbB: climb(-1),
  // at the lip: forearms flat on the collar timber, chest against the cribbing, head up, legs hanging
  edge: B(V(0, 0.98, 0.15), V(0, 0.9, 0.42), V(0, 0.8, 0.6), V(0, 0.78, 0.62), V(0, 0.8, 0.6), V(0, 0.98, 0.2),
    V(0.3, 0.1, 0.95), V(-0.35, -0.1, 0.93), V(-0.2, -0.2, 0.96), V(-0.3, 0.1, 0.95), V(0.35, -0.1, 0.93), V(0.2, -0.2, 0.96),
    V(0.06, -0.98, -0.15), V(0, -0.94, 0.33), V(0, -0.2, 0.98), V(-0.05, -0.99, 0.05), V(0, -0.96, 0.28), V(0, -0.2, 0.98)),
  // the heave: chest over the timber, arms braced on the floor beyond, her left knee up onto the lip
  heave: B(V(0, 0.5, 0.86), V(0, 0.38, 0.92), V(0, 0.32, 0.95), V(0, 0.3, 0.95), V(0, 0.55, 0.83), V(0, 0.85, 0.52),
    V(0.25, -0.72, 0.64), V(0.05, -0.92, 0.38), V(0, -0.6, 0.8), V(-0.25, -0.72, 0.64), V(-0.05, -0.92, 0.38), V(0, -0.6, 0.8),
    V(0.15, -0.35, 0.92), V(0, -0.5, -0.86), V(0, -0.6, -0.8), V(-0.08, -0.96, -0.25), V(0, -0.98, 0.15), V(0, -0.3, 0.95)),
  // out, on hands and knees on the floor
  crawl: B(V(0, 0.12, 0.99), V(0, 0.1, 0.99), V(0, 0.06, 1), V(0, 0.04, 1), V(0, 0.42, 0.9), V(0, 0.8, 0.6),
    V(0.12, -0.98, 0.12), V(0.04, -0.99, 0.1), V(0, -0.3, 0.95), V(-0.12, -0.98, 0.12), V(-0.04, -0.99, 0.1), V(0, -0.3, 0.95),
    V(0.1, -0.99, -0.05), V(0, -0.1, -0.99), V(0, -0.5, -0.86), V(-0.1, -0.99, -0.05), V(0, -0.1, -0.99), V(0, -0.5, -0.86)),
  // kneeling, sat back on her heels, upright, hands on her thighs, looking at him
  kneel: B(V(0, 0.98, -0.12), V(0, 0.97, 0.12), V(0, 0.96, 0.2), V(0, 0.95, 0.25), V(0, 0.9, 0.42), V(0.03, 0.97, 0.2),
    V(0.18, -0.92, 0.33), V(-0.1, -0.5, 0.86), V(-0.1, -0.7, 0.7), V(-0.18, -0.92, 0.33), V(0.1, -0.5, 0.86), V(0.1, -0.7, 0.7),
    V(0.14, -0.5, 0.85), V(0, -0.12, -0.99), V(0, -0.35, -0.94), V(-0.14, -0.5, 0.85), V(0, -0.12, -0.99), V(0, -0.35, -0.94)),
};
// the child each bone aims at
const AIM_CHILD = { Hips: 'Spine', Spine: 'Spine1', Spine1: 'Spine2', Spine2: 'Neck', Neck: 'Head', Head: 'HeadTop_End', Hand: 'HandMiddle1', Foot: 'ToeBase', UpLeg: 'Leg', Leg: 'Foot', Arm: 'ForeArm', ForeArm: 'Hand' };
const childOf = (n) => { const side = n.startsWith('Left') ? 'Left' : n.startsWith('Right') ? 'Right' : ''; return side + AIM_CHILD[n.slice(side.length)]; };

// The way out of the shaft, in the shaft's frame (dx toward the far wall, y up from the floor, dz along it): each key
// is a pose and where one of her body points touches (the collar timber's top is at y 0.18, its inner face at dx -1.33).
const OUT_KEYS = [
  { t: 0 }, // the top of the climb (filled in from the rope)
  { t: 0.22, pose: 'edge', at: ['LeftForeArm', 'RightForeArm'], p: [-1.56, 0.25, 0] },
  { t: 0.5, pose: 'heave', at: ['LeftLeg'], p: [-1.6, 0.26, 0.06] },
  { t: 0.74, pose: 'crawl', at: ['LeftLeg', 'RightLeg'], p: [-2.02, 0.07, 0] },
  { t: 1, pose: 'kneel', at: ['LeftLeg', 'RightLeg'], p: [-2.3, 0.07, 0] },
];

export function buildJune(ctx) {
  const root = new THREE.Group();
  root.visible = false;
  root.position.set(0, -500, 0); // parked out of the world until shown
  ctx.root.add(root);
  const bundle = buildBundle();
  root.add(bundle);
  let mode = 'hidden', pending = null, t = Math.random() * 10, ready = false, outPath = null, ropeSet = false;
  // her rope down the shaft, in three straight runs: from the lip to her upper hand, between her hands, and from her
  // lower hand hanging straight down into the dark (just the lip to the bottom when she isn't on it)
  const ropeMat = patchMaterial(new THREE.MeshLambertMaterial({ color: 0x8a7556 }));
  const ropeSegs = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 1, 6, 1).translate(0, 0.5, 0), ropeMat); m.castShadow = true; m.frustumCulled = false; ctx.root.add(m); return m; });
  const ropeUp = V(0, 1, 0);
  function setRope(pts) {
    ropeSegs.forEach((m, i) => {
      const a = pts[i], b = pts[i + 1];
      m.visible = !!(a && b);
      if (!m.visible) return;
      const d = b.clone().sub(a), len = d.length();
      m.position.copy(a);
      m.quaternion.setFromUnitVectors(ropeUp, d.normalize());
      m.scale.set(1, len, 1);
    });
    ropeSet = true;
  }
  function ropeStraight() { const S = shaft(); if (S.sp) setRope([S.P(-1.4, 0.21, 0), S.P(-1.28, -18, 0)]); }
  function ropeInHands() {
    const S = shaft(), l = world('LeftHand'), r = world('RightHand'), hi = l.y > r.y ? l : r, lo = l.y > r.y ? r : l;
    setRope([S.P(-1.4, 0.21, 0), hi, lo, V(lo.x, S.sp.y - 18, lo.z)]);
  }
  const bones = {}, poseQ = {}, bindQ = {};
  const tl = new THREE.TextureLoader();
  const map = (f, color = true) => { const tx = tl.load('./models/' + f); tx.flipY = false; if (color) tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; return tx; };
  const mat = (f, opts = {}) => patchMaterial(new THREE.MeshLambertMaterial({ map: map(f), ...opts }));

  new GLTFLoader().load('./models/june.glb', (gltf) => {
    const model = gltf.scene;
    model.updateMatrixWorld(true);
    const mats = {
      Bodymat_0: mat('june_body.jpg'), Glovemat: mat('june_gloves.jpg'), Shoesmat: mat('june_boots.jpg'), Bottommat: mat('june_jeans.jpg'), Hairmat: mat('june_hair.jpg', { side: THREE.DoubleSide }), Topmat: mat('june_sweater.jpg'),
    };
    const parts = {};
    model.traverse((o) => {
      if (o.isBone) bones[o.name.replace(/^mixamorig/, '').replace(/_\d+$/, '')] = o;
      if (!o.isSkinnedMesh) return;
      // the eyelash cards were made for a texture of their own that the model doesn't ship (their UVs land on plain
      // skin): drawn solid they were black crescents, with the body texture skin-coloured flaps. Hidden; the face
      // texture has the lash line painted on the lids.
      if (o.material.name === 'Bodymat') { o.visible = false; return; }
      o.material = mats[o.material.name] || mats.Bodymat_0;
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      if (o.material === mats.Bodymat_0 && o.geometry.attributes.position.count > 5000) parts.body = o;
      if (o.material === mats.Topmat) parts.top = o;
      if (o.material === mats.Bottommat) parts.jeans = o;
    });
    for (const n in bones) bindQ[n] = bones[n].quaternion.clone();
    // Daniel's coat, in three shells over her (the body mesh has no skin under the clothes): the top's torso, the body's
    // arms down to the wrists (reaching in past the top's armholes and standing a little prouder, so the two overlap
    // instead of leaving dark slits at the shoulders), the jeans from the waist to mid-thigh
    const coatMat = mat('june_coat.jpg', { side: THREE.DoubleSide, vertexColors: true });
    if (parts.top) { parts.top.parent.add(coatShell(parts.top, coatMat, () => true, () => 1.1)); parts.top.visible = false; }
    if (parts.body) parts.body.parent.add(coatShell(parts.body, coatMat, (p) => Math.abs(p.x) > 12.5 && Math.abs(p.x) < 60 && p.y > 118, (p) => 1.6 + Math.max(0, 22 - Math.abs(p.x)) * 0.06));
    if (parts.jeans) parts.jeans.parent.add(coatShell(parts.jeans, coatMat, (p) => p.y > 74, (p) => 1.3 + Math.max(0, 95 - p.y) * 0.04));
    // the braid, from under the bob at the nape round her left side onto her chest, riding on the head bone
    const head = bones.Head, hp = head.getWorldPosition(V(0, 0, 0));
    const path = [V(0, 4, -8), V(3, -1, -9), V(7.5, -5.5, -6), V(10.5, -10, -1), V(11.5, -16, 4), V(11, -23, 7), V(10, -30, 8.5)].map((p) => p.add(hp));
    const braid = new THREE.Mesh(buildBraid(path, 2.3).build(), figureMat());
    braid.geometry.applyMatrix4(head.matrixWorld.clone().invert());
    braid.castShadow = true;
    head.add(braid);
    model.scale.setScalar(HEIGHT / 177);
    root.add(model);
    root.updateMatrixWorld(true);
    for (const p in POSES) poseQ[p] = computePose(POSES[p]);
    ready = true;
    if (pending) june.show(pending);
  });

  // aim each listed bone at its direction (in her frame), parents first; the result as local quaternions
  function computePose(list) {
    for (const n in bones) bones[n].quaternion.copy(bindQ[n]);
    root.updateMatrixWorld(true);
    const rq = root.getWorldQuaternion(new THREE.Quaternion());
    const a = V(0, 0, 0), c = V(0, 0, 0), wq = new THREE.Quaternion(), pq = new THREE.Quaternion(), dq = new THREE.Quaternion();
    for (const [n, dir] of list) {
      const b = bones[n], ch = bones[childOf(n)];
      if (!b || !ch) continue;
      b.getWorldPosition(a); ch.getWorldPosition(c);
      const cur = c.sub(a).normalize(), want = dir.clone().normalize().applyQuaternion(rq);
      dq.setFromUnitVectors(cur, want);
      b.getWorldQuaternion(wq);
      b.parent.getWorldQuaternion(pq);
      b.quaternion.copy(pq.invert().multiply(dq.multiply(wq)));
      b.updateMatrixWorld(true);
    }
    const out = {};
    for (const n in bones) out[n] = bones[n].quaternion.clone();
    return out;
  }
  function blend(a, b, k) { for (const n in bones) bones[n].quaternion.slerpQuaternions(poseQ[a][n], poseQ[b][n], k); }
  const world = (n) => bones[n].getWorldPosition(V(0, 0, 0));
  const mid = (names) => names.reduce((s, n) => s.add(world(n)), V(0, 0, 0)).multiplyScalar(1 / names.length);

  // the shaft's frame: a point (dx, y, dz) in world space, and her facing (toward Sam, -x)
  const shaft = () => {
    const m = POI.mine, X = m.shaftX || V(1, 0, 0), Z = m.shaftZ || V(0, 0, 1), sp = m.shaftPos;
    return { X, Z, sp, P: (dx, y, dz) => sp.clone().addScaledVector(X, dx).add(V(0, y, 0)).addScaledVector(Z, dz), yaw: Math.atan2(-X.x, -X.z) };
  };
  // move the root so that the mean of `names` lands on `target` (only along the axes given)
  function touch(names, target, axes = 'xyz') {
    root.updateMatrixWorld(true);
    const d = target.clone().sub(mid(names));
    if (!axes.includes('x')) d.x = 0;
    if (!axes.includes('y')) d.y = 0;
    if (!axes.includes('z')) d.z = 0;
    root.position.add(d);
    root.updateMatrixWorld(true);
  }
  // on the rope, k up the shaft (0 = 5 m down, out of the light; 1 = her head just under the lip), mid-stroke
  function placeClimb(k, stroke) {
    const S = shaft(), i = Math.floor(stroke) % 2, f = stroke - Math.floor(stroke);
    root.rotation.set(0, S.yaw, 0);
    blend(i ? 'climbB' : 'climbA', i ? 'climbA' : 'climbB', smooth(f));
    root.position.copy(S.P(-0.9, -2, 0));
    // whatever of her is nearest the cribbing (a boot, a knee) just touching its face (dx -1.33), across from the rope;
    // her head at the height the haul has reached
    root.updateMatrixWorld(true);
    const near = Math.min(...['LeftToeBase', 'RightToeBase', 'LeftLeg', 'RightLeg'].map((n) => world(n).sub(S.sp).dot(S.X)));
    root.position.addScaledVector(S.X, -1.25 - near);
    touch(['Head'], S.P(0, -0.3 - (1 - k) * 5, 0), 'y');
  }
  function attachBundleBack() {
    const sp2 = bones.Spine2, ws = sp2.getWorldScale(V(1, 1, 1)).x;
    sp2.add(bundle);
    bundle.scale.setScalar(1 / ws);
    bundle.position.set(0, 0.04 / ws, -0.17 / ws); // tied across her back, under the shoulder blades
    bundle.rotation.set(0, Math.PI / 2, 0.1);
  }
  // the keyed way out, solved once: a root position per key, then a smooth path through them
  function buildOut(stroke) {
    const S = shaft(), top = Math.floor(stroke) % 2 ? 'climbB' : 'climbA';
    const pts = [], poses = [];
    placeClimb(1, Math.floor(stroke));
    pts.push(root.position.clone()); poses.push(top);
    for (const key of OUT_KEYS.slice(1)) {
      blend(key.pose, key.pose, 0);
      touch(key.at, S.P(...key.p));
      pts.push(root.position.clone()); poses.push(key.pose);
    }
    const ts = OUT_KEYS.map((k) => k.t), n = ts.length;
    const d = ts.map((_, i) => (i === 0 || i === n - 1 ? 0 : 2 / (ts[i + 1] - ts[i - 1])));
    return { curve: new THREE.CatmullRomCurve3(pts, false, 'centripetal'), poses, ts, d };
  }

  const june = {
    rig: { root },
    get mode() { return mode; },
    show(m) {
      if (m === 'climb' || m === 'edge') m = 'haul';
      mode = m;
      root.visible = m !== 'hidden';
      if (!ready) { pending = m; return; }
      if (m === 'sit') placeSit();
      if (m === 'haul') { outPath = null; attachBundleBack(); placeClimb(0, 0); ropeInHands(); } else ropeStraight();
    },
    // the haul, one call per frame: climb 0..1 up the rope (stroke counts her hand-over-hand moves), then out 0..1
    // from the lip to kneeling on the floor in front of Sam
    haul({ climb = 1, stroke = 0, out = 0 }) {
      if (!ready || mode !== 'haul') return;
      if (out <= 0) { placeClimb(climb, stroke); ropeInHands(); return; }
      if (!outPath) outPath = buildOut(stroke);
      const { curve, poses, ts, d } = outPath, n = ts.length, tt = Math.min(1, out);
      // monotone timing through the keys (the same scheme as Game.cameraPath): she slows into each hold, never stops dead
      let i = 0;
      while (i < n - 2 && tt > ts[i + 1]) i++;
      const h = ts[i + 1] - ts[i], f = Math.min(1, Math.max(0, (tt - ts[i]) / h)), f2 = f * f, f3 = f2 * f;
      const u = ((2 * f3 - 3 * f2 + 1) * i + (f3 - 2 * f2 + f) * h * d[i] + (-2 * f3 + 3 * f2) * (i + 1) + (f3 - f2) * h * d[i + 1]) / (n - 1);
      const seg = Math.min(n - 2, Math.floor(u * (n - 1))), sf = u * (n - 1) - seg;
      blend(poses[seg], poses[seg + 1], smooth(Math.min(1, sf)));
      curve.getPoint(Math.min(1, Math.max(0, u)), root.position);
      root.updateMatrixWorld(true);
      // the rope stays in her hands until she has her arms on the timber, then lies straight over the lip
      if (tt < 0.05) ropeInHands(); else if (!outPath.straight) { ropeStraight(); outPath.straight = true; }
    },
    // where her face is (the camera follows it)
    headPos() { return ready && mode !== 'hidden' ? world('Head') : null; },
    // older calls
    climbTo(k, stroke) { this.haul({ climb: k, stroke }); },
    toEdge(k) { this.haul({ out: k * 0.22 }); },
  };
  ctx.dynamic.june = june;

  // on the rail: the seat of her jeans on the rail head, facing the trail; the bundle across her lap
  function placeSit() {
    const s = POI.orecart.seat;
    if (!s) return;
    root.position.set(s.x, s.y, s.z);
    root.rotation.set(0, s.yaw, 0);
    blend('sit', 'sit', 0);
    root.updateMatrixWorld(true);
    root.position.y += s.y + 0.09 - world('Hips').y;
    root.updateMatrixWorld(true);
    const lap = world('LeftUpLeg').add(world('RightUpLeg')).multiplyScalar(0.5).lerp(world('LeftLeg').add(world('RightLeg')).multiplyScalar(0.5), 0.45);
    root.add(bundle);
    bundle.scale.setScalar(1);
    bundle.position.copy(root.worldToLocal(lap.add(V(0, 0.1, 0))));
    bundle.rotation.set(-0.2, Math.PI / 2 - 0.2, 0.1);
  }

  // small life while she sits: breathing in the chest, the head shifting a little, now and then a deeper breath
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  ctx.anims.push((dt) => {
    if (!ropeSet && POI.mine && POI.mine.shaftPos) ropeStraight();
    if (mode !== 'sit' || !ready || !root.visible) return;
    t += dt;
    blend('sit', 'sit', 0);
    const br = Math.sin(t * 1.35) * 0.02 + Math.max(0, Math.sin(t * 0.21)) ** 8 * 0.05;
    bones.Spine2.quaternion.multiply(q.setFromEuler(e.set(-br, 0, 0)));
    bones.Head.quaternion.multiply(q.setFromEuler(e.set(Math.sin(t * 0.37) * 0.03, Math.sin(t * 0.23) * 0.05, 0)));
  });
  return june;
}

// A shell of the coat over one of her meshes: the triangles whose vertices pass `keep` (bind pose, 177 units tall,
// T-pose, +z ahead), pushed out along the smoothed normals by `offset` units and skinned to the same skeleton, so it
// moves with her. Uses that mesh's UVs (the wool weave tiles anywhere). Vertex colours carry the grime.
function coatShell(src, material, keep, offset) {
  const g = src.geometry, pos = g.attributes.position, nor = g.attributes.normal, n = pos.count;
  const M = src.matrixWorld, wp = V(0, 0, 0), key = (i) => `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
  const scale = new THREE.Vector3().setFromMatrixScale(M).x;
  const inCoat = new Uint8Array(n), smooth = {};
  for (let i = 0; i < n; i++) {
    wp.fromBufferAttribute(pos, i).applyMatrix4(M);
    inCoat[i] = keep(wp) ? 1 : 0;
    const k = key(i), s = smooth[k] || (smooth[k] = V(0, 0, 0));
    s.x += nor.getX(i); s.y += nor.getY(i); s.z += nor.getZ(i);
  }
  const out = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    wp.fromBufferAttribute(pos, i).applyMatrix4(M);
    const s = smooth[key(i)].clone().normalize(), off = offset(wp) / scale;
    out[i * 3] = pos.getX(i) + s.x * off; out[i * 3 + 1] = pos.getY(i) + s.y * off; out[i * 3 + 2] = pos.getZ(i) + s.z * off;
    // grime: mud toward the hem and the cuffs, darker on her right side (she slid down the rock on it)
    const m = Math.max(0, (90 - wp.y) / 18) * 0.5 + (Math.abs(wp.x) > 50 ? 0.25 : 0) + (wp.x < -5 ? 0.12 : 0);
    const c = 1 - Math.min(0.45, m * (0.6 + 0.4 * Math.sin(wp.x * 0.7 + wp.y * 0.4)));
    col[i * 3] = c; col[i * 3 + 1] = c * 0.97; col[i * 3 + 2] = c * 0.92;
  }
  const idx = g.index ? g.index.array : [...Array(n).keys()], tris = [];
  for (let i = 0; i < idx.length; i += 3) if (inCoat[idx[i]] && inCoat[idx[i + 1]] && inCoat[idx[i + 2]]) tris.push(idx[i], idx[i + 1], idx[i + 2]);
  const cg = new THREE.BufferGeometry();
  cg.setAttribute('position', new THREE.BufferAttribute(out, 3));
  cg.setAttribute('uv', g.attributes.uv);
  cg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  cg.setAttribute('skinIndex', g.attributes.skinIndex);
  cg.setAttribute('skinWeight', g.attributes.skinWeight);
  cg.setIndex(tris);
  cg.computeVertexNormals();
  const coat = new THREE.SkinnedMesh(cg, material);
  coat.position.copy(src.position); coat.quaternion.copy(src.quaternion); coat.scale.copy(src.scale);
  coat.bind(src.skeleton, src.bindMatrix);
  coat.castShadow = true; coat.receiveShadow = true; coat.frustumCulled = false;
  return coat;
}
