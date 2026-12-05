// June in the world: sitting on the ore cart rails at dawn in the light ending, and on the rope in the shaft while Sam
// hauls her up. The figure is "Casual NPC Woman | Free Low-Poly 3D Model" by Stan (Sketchfab, CC BY 4.0; see
// CREDITS.md), a stylised flat-colour figure that sits with the painterly world: scripts/models/june.mjs drops her bag,
// scripts/models/june_textures.py repaints her palette (Daniel's brown coat over a cream sweater, faded jeans, brown
// boots, auburn hair going grey) and a braid is added here. Poses aim each bone of the Mixamo skeleton along a
// direction in her own frame; sitting, her legs are solved onto the ground in front of her.
// The story switches her with dynamic.june.show(mode) and drives the haul with june.haul({ climb, stroke, out }).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { POI, heightAt } from './layout.js';
import { patchMaterial } from '../engine/atmosphere.js';
import { buildBundle, buildBraid, figureMat } from './figure.js';

const HEIGHT = 1.6; // metres from her soles to the top of her head bone (the hair stands a little above)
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
    // one flat palette: nearest filtering keeps each swatch clean (no bleeding between neighbouring colours)
    const pal = map('june_palette.png');
    pal.magFilter = THREE.NearestFilter; pal.minFilter = THREE.NearestFilter; pal.generateMipmaps = false;
    const skin = patchMaterial(new THREE.MeshLambertMaterial({ map: pal }));
    model.traverse((o) => {
      if (o.isBone) bones[o.name.replace(/^mixamorig:?/, '').replace(/_\d+$/, '')] = o;
      if (!o.isSkinnedMesh) return;
      o.material = skin;
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
    });
    for (const n in bones) bindQ[n] = bones[n].quaternion.clone();
    // her size in the file's own units, soles to the top of the head bone
    const h0 = world('HeadTop_End').y - Math.min(world('LeftToe_End').y, world('LeftFoot').y);
    const u = h0 / 170; // the braid below is laid out in centimetres of a 170 cm woman
    // the braid, from under the hair at the nape round her left side onto her chest, riding on the head bone
    const head = bones.Head, hp = head.getWorldPosition(V(0, 0, 0));
    const path = [V(0, 4, -8), V(3, -1, -9), V(7, -5.5, -6.5), V(9.5, -10, -2), V(10.5, -16, 3), V(10, -23, 6), V(9, -29, 7.5)].map((p) => p.multiplyScalar(u).add(hp));
    const braid = new THREE.Mesh(buildBraid(path, 2.3 * u).build(), figureMat());
    braid.geometry.applyMatrix4(head.matrixWorld.clone().invert());
    braid.castShadow = true;
    head.add(braid);
    model.scale.setScalar(HEIGHT / h0);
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
      if (m === 'sit') { placeSit(); sitQ = null; }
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

  // on the cart's end timber: the seat of her jeans on the timber, thighs level, boots flat on the ground in front of
  // her (the legs are solved onto the terrain), the bundle lying across her thighs and her hands resting on top of it.
  // Everything is placed from the solved body, so nothing passes through anything else.
  function placeSit() {
    const s = POI.orecart.seat;
    if (!s) return;
    root.position.set(s.x, s.y, s.z);
    root.rotation.set(0, s.yaw, 0);
    blend('sit', 'sit', 0);
    root.updateMatrixWorld(true);
    root.position.y += s.y + 0.09 - world('Hips').y;
    root.updateMatrixWorld(true);
    sitPose();
  }
  const ik = { a: V(0, 0, 0), k: V(0, 0, 0), f: V(0, 0, 0), t: V(0, 0, 0) };
  // two-bone chain from `a` (lengths L1, L2) to target `t`, bending toward `pole`: the middle joint
  function solve2(a, t, L1, L2, pole) {
    const ax = t.clone().sub(a), dist = Math.min(ax.length(), L1 + L2 - 1e-3); ax.normalize();
    const cosA = (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    const pl = pole.clone().addScaledVector(ax, -pole.dot(ax)).normalize();
    return a.clone().addScaledVector(ax, cosA * L1).addScaledVector(pl, sinA * L1);
  }
  function sitPose() {
    blend('sit', 'sit', 0);
    root.updateMatrixWorld(true);
    const yaw = root.rotation.y, fwd = V(Math.sin(yaw), 0, Math.cos(yaw)), left = V(Math.cos(yaw), 0, -Math.sin(yaw)), up = V(0, 1, 0);
    // legs: heel on the ground ahead of the hip, about a right angle at the knee
    for (const side of ['Left', 'Right']) {
      bones[side + 'UpLeg'].getWorldPosition(ik.a); bones[side + 'Leg'].getWorldPosition(ik.k); bones[side + 'Foot'].getWorldPosition(ik.f);
      const L1 = ik.a.distanceTo(ik.k), L2 = ik.k.distanceTo(ik.f), reach = (L1 + L2) * 0.9;
      const out = (side === 'Left' ? 1 : -1) * 0.07;
      let d = 0.3;
      for (let i = 0; i < 24; i++) {
        ik.t.copy(ik.a).addScaledVector(fwd, d).addScaledVector(left, out);
        ik.t.y = heightAt(ik.t.x, ik.t.z) + 0.07;
        d = Math.max(0.05, Math.min(L1 + L2, d + (reach - ik.t.distanceTo(ik.a)) * 0.7));
      }
      ik.t.copy(ik.a).addScaledVector(fwd, d).addScaledVector(left, out);
      ik.t.y = heightAt(ik.t.x, ik.t.z) + 0.07;
      const knee = solve2(ik.a, ik.t, L1, L2, up.clone().addScaledVector(fwd, 0.5));
      aimBone(side + 'UpLeg', knee.clone().sub(ik.a));
      aimBone(side + 'Leg', ik.t.clone().sub(knee));
      aimBone(side + 'Foot', fwd.clone().add(V(0, -0.05, 0)));
    }
    // the bundle across her thighs, resting on them (thigh 7 cm thick, the bundle 9 cm half-height)
    const thighs = [];
    for (const side of ['Left', 'Right']) thighs.push(world(side + 'UpLeg').lerp(world(side + 'Leg'), 0.55));
    const lap = thighs[0].add(thighs[1]).multiplyScalar(0.5).add(V(0, 0.07 + 0.09, 0));
    root.add(bundle);
    bundle.scale.setScalar(1 / root.getWorldScale(V(1, 1, 1)).x);
    bundle.position.copy(root.worldToLocal(lap.clone()));
    bundle.rotation.set(0, Math.PI / 2, 0.06);
    // hands on top of the bundle, a hand's width either side of its middle, elbows out and back
    for (const side of ['Left', 'Right']) {
      const s = side === 'Left' ? 1 : -1;
      const sh = world(side + 'Arm'), el = world(side + 'ForeArm'), wr = world(side + 'Hand');
      const L1 = sh.distanceTo(el), L2 = el.distanceTo(wr);
      const target = lap.clone().addScaledVector(left, s * 0.11).addScaledVector(fwd, -0.02).add(V(0, 0.09 + 0.035, 0));
      const elbow = solve2(sh, target, L1, L2, left.clone().multiplyScalar(s * 0.8).addScaledVector(fwd, -0.6).add(V(0, -0.2, 0)));
      aimBone(side + 'Arm', elbow.clone().sub(sh));
      aimBone(side + 'ForeArm', target.clone().sub(elbow));
      aimBone(side + 'Hand', fwd.clone().addScaledVector(left, -s * 0.3).add(V(0, -0.35, 0)));
    }
  }
  // turn one bone (in world space) so it points at `dir`, toward its aim child
  function aimBone(n, dir) {
    const b = bones[n], ch = bones[childOf(n)];
    root.updateMatrixWorld(true);
    const a = b.getWorldPosition(V(0, 0, 0)), cur = ch.getWorldPosition(V(0, 0, 0)).sub(a).normalize();
    const dq = new THREE.Quaternion().setFromUnitVectors(cur, dir.clone().normalize());
    const wq = b.getWorldQuaternion(new THREE.Quaternion()), pq = b.parent.getWorldQuaternion(new THREE.Quaternion());
    b.quaternion.copy(pq.invert().multiply(dq.multiply(wq)));
    b.updateMatrixWorld(true);
  }

  // small life while she sits: breathing in the chest, the head shifting a little, now and then a deeper breath
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  let sitQ = null;
  ctx.anims.push((dt) => {
    if (!ropeSet && POI.mine && POI.mine.shaftPos) ropeStraight();
    if (mode !== 'sit' || !ready || !root.visible) return;
    t += dt;
    if (!sitQ) { sitQ = {}; for (const n in bones) sitQ[n] = bones[n].quaternion.clone(); }
    for (const n in bones) bones[n].quaternion.copy(sitQ[n]);
    const br = Math.sin(t * 1.35) * 0.02 + Math.max(0, Math.sin(t * 0.21)) ** 8 * 0.05;
    bones.Spine2.quaternion.multiply(q.setFromEuler(e.set(-br, 0, 0)));
    bones.Head.quaternion.multiply(q.setFromEuler(e.set(Math.sin(t * 0.37) * 0.03, Math.sin(t * 0.23) * 0.05, 0)));
  });
  return june;
}
