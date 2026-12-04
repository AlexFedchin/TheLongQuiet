// June in the world: sitting on the ore cart rails at dawn in the light ending, and on the rope in the shaft while Sam
// hauls her up. The figure is "Woman character" by Incod ART 3D (Sketchfab, CC BY 4.0; see CREDITS.md), slimmed by
// scripts/models/june.mjs and repainted by scripts/models/june_textures.py: auburn hair going grey with a braid, a cream
// sweater, faded muddy jeans, leather boots, and Daniel's brown wool coat, grown here as a shell over her body mesh that
// bends with the same skeleton. Poses aim each bone of the Mixamo skeleton along a direction in her own frame.
// The story switches her with dynamic.june.show(mode).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { POI } from './layout.js';
import { patchMaterial } from '../engine/atmosphere.js';
import { buildBundle, buildBraid, figureMat } from './figure.js';

const HEIGHT = 1.66; // metres (the model is 177 units tall)
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// pose: bone -> direction it points (toward its child) in her frame (+z ahead, +x her left, +y up); parents first
const POSES = {
  // low on the rail, knees up, the bundle across her lap, bent over it
  sit: [['Hips', V(0, 0.96, -0.28)], ['Spine', V(0, 0.95, 0.3)], ['Spine1', V(0, 0.9, 0.42)], ['Spine2', V(0, 0.86, 0.5)], ['Neck', V(0, 0.78, 0.62)], ['Head', V(0.06, 0.6, 0.8)],
    ['LeftUpLeg', V(0.2, 0.32, 0.93)], ['LeftLeg', V(0.04, -0.94, 0.33)], ['LeftFoot', V(0, -0.55, 0.83)],
    ['RightUpLeg', V(-0.16, 0.28, 0.95)], ['RightLeg', V(-0.03, -0.95, 0.3)], ['RightFoot', V(0, -0.55, 0.83)],
    ['LeftArm', V(0.32, -0.8, 0.5)], ['LeftForeArm', V(-0.72, -0.22, 0.66)], ['LeftHand', V(-0.6, -0.4, 0.68)],
    ['RightArm', V(-0.32, -0.8, 0.5)], ['RightForeArm', V(0.72, -0.22, 0.66)], ['RightHand', V(0.6, -0.4, 0.68)]],
  // on the rope, one hand high and one lower, a knee up; looking up at Sam (A and B alternate as she climbs)
  climbA: [['Spine', V(0, 0.98, 0.15)], ['Neck', V(0, 0.95, -0.1)], ['Head', V(0, 0.75, -0.65)],
    ['LeftArm', V(0.12, 0.96, 0.25)], ['LeftForeArm', V(-0.08, 0.97, 0.2)], ['RightArm', V(-0.3, 0.55, 0.78)], ['RightForeArm', V(0.15, 0.75, 0.64)],
    ['LeftUpLeg', V(0.12, -0.35, 0.93)], ['LeftLeg', V(0, -0.95, 0.3)], ['RightUpLeg', V(-0.06, -0.98, 0.15)], ['RightLeg', V(0, -0.97, -0.25)]],
  climbB: [['Spine', V(0, 0.98, 0.15)], ['Neck', V(0, 0.95, -0.1)], ['Head', V(0, 0.75, -0.65)],
    ['LeftArm', V(0.3, 0.55, 0.78)], ['LeftForeArm', V(-0.15, 0.75, 0.64)], ['RightArm', V(-0.12, 0.96, 0.25)], ['RightForeArm', V(0.08, 0.97, 0.2)],
    ['LeftUpLeg', V(0.06, -0.98, 0.15)], ['LeftLeg', V(0, -0.97, -0.25)], ['RightUpLeg', V(-0.12, -0.35, 0.93)], ['RightLeg', V(0, -0.95, 0.3)]],
  // at the lip: forearms flat on the collar timber, chest over the edge, head up
  edge: [['Spine', V(0, 0.7, 0.7)], ['Spine1', V(0, 0.5, 0.86)], ['Spine2', V(0, 0.42, 0.9)], ['Neck', V(0, 0.75, 0.66)], ['Head', V(0, 0.95, 0.3)],
    ['LeftArm', V(0.35, -0.2, 0.92)], ['LeftForeArm', V(-0.5, -0.12, 0.86)], ['RightArm', V(-0.35, -0.2, 0.92)], ['RightForeArm', V(0.5, -0.12, 0.86)],
    ['LeftUpLeg', V(0.05, -0.97, -0.22)], ['LeftLeg', V(0, -0.95, 0.25)], ['RightUpLeg', V(-0.05, -0.98, 0.1)], ['RightLeg', V(0, -0.96, 0.2)]],
};
// the child each bone aims at
const AIM_CHILD = { Hips: 'Spine', Spine: 'Spine1', Spine1: 'Spine2', Spine2: 'Neck', Neck: 'Head', Head: 'HeadTop_End', Hand: 'HandMiddle1', Foot: 'ToeBase', UpLeg: 'Leg', Leg: 'Foot', Arm: 'ForeArm', ForeArm: 'Hand' };
const childOf = (n) => { const side = n.startsWith('Left') ? 'Left' : n.startsWith('Right') ? 'Right' : ''; return side + AIM_CHILD[n.slice(side.length)]; };

export function buildJune(ctx) {
  const root = new THREE.Group();
  root.visible = false;
  root.position.set(0, -500, 0); // parked out of the world until shown
  ctx.root.add(root);
  const bundle = buildBundle();
  root.add(bundle);
  let mode = 'hidden', pending = null, t = Math.random() * 10, climbPhase = 0, ready = false;
  const bones = {}, poseQ = {}, bindQ = {};
  const tl = new THREE.TextureLoader();
  const map = (f) => { const tx = tl.load('./models/' + f); tx.flipY = false; tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; return tx; };
  const mat = (f, opts = {}) => patchMaterial(new THREE.MeshLambertMaterial({ map: map(f), ...opts }));

  new GLTFLoader().load('./models/june.glb', (gltf) => {
    const model = gltf.scene;
    model.updateMatrixWorld(true);
    const mats = { Bodymat_0: mat('june_body.jpg'), Shoesmat: mat('june_boots.jpg'), Bottommat: mat('june_jeans.jpg'), Hairmat: mat('june_hair.jpg', { side: THREE.DoubleSide }), Topmat: mat('june_sweater.jpg') };
    const parts = {};
    model.traverse((o) => {
      if (o.isBone) bones[o.name.replace(/^mixamorig/, '').replace(/_\d+$/, '')] = o;
      if (!o.isSkinnedMesh) return;
      o.material = mats[o.material.name] || patchMaterial(new THREE.MeshLambertMaterial({ color: 0x2a1a14 })); // eyelashes
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      if (o.material === mats.Bodymat_0 && o.geometry.attributes.position.count > 5000) parts.body = o;
      if (o.material === mats.Topmat) parts.top = o;
      if (o.material === mats.Bottommat) parts.jeans = o;
    });
    for (const n in bones) bindQ[n] = bones[n].quaternion.clone();
    // Daniel's coat, in three shells over her (the body mesh has no skin under the clothes): the top's torso, the body's
    // arms down to the wrists, the jeans from the waist to mid-thigh
    const coatMat = mat('june_coat.jpg', { side: THREE.DoubleSide, vertexColors: true });
    if (parts.top) { parts.top.parent.add(coatShell(parts.top, coatMat, () => true, () => 1.1)); parts.top.visible = false; }
    if (parts.body) parts.body.parent.add(coatShell(parts.body, coatMat, (p) => Math.abs(p.x) > 17 && Math.abs(p.x) < 60 && p.y > 120, () => 1.8));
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

  const place = {
    // on the rail: the seat of her jeans on the rail head, facing the trail; the bundle across her lap
    sit() {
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
    },
    // on the rope in the shaft, facing Sam at the edge; the bundle tied on her back
    climb() {
      const sp = POI.mine.shaftPos, rope = POI.mine.ropePos || sp, hp = POI.mine.haulPos || sp;
      const yaw = Math.atan2(hp.x - rope.x, hp.z - rope.z);
      root.position.set(rope.x - Math.sin(yaw) * 0.24, sp.y - 12, rope.z - Math.cos(yaw) * 0.24); // the rope in front of her
      root.rotation.set(0, yaw, 0);
      blend('climbA', 'climbA', 0);
      root.updateMatrixWorld(true);
      const sp2 = bones.Spine2, ws = sp2.getWorldScale(V(1, 1, 1)).x;
      sp2.add(bundle);
      bundle.scale.setScalar(1 / ws);
      bundle.position.set(0, 0.1 / ws, -0.2 / ws);
      bundle.rotation.set(0.15, 0, Math.PI / 2);
    },
  };

  const june = {
    rig: { root },
    get mode() { return mode; },
    show(m) {
      mode = m;
      root.visible = m !== 'hidden';
      if (!ready) { pending = m; return; }
      if (m === 'sit') place.sit();
      if (m === 'climb' || m === 'edge') place.climb();
      if (m === 'edge') blend('edge', 'edge', 0);
    },
    // the haul: how far up the shaft (0 = out of sight below, 1 = at the lip) and the climbing stroke (0..1 per pull)
    climbTo(k, stroke) {
      const sp = POI.mine.shaftPos;
      root.position.y = sp.y - 1.35 - (1 - k) * 11;
      climbPhase = stroke;
      if (!ready) return;
      const i = Math.floor(stroke) % 2, f = stroke - Math.floor(stroke);
      blend(i ? 'climbB' : 'climbA', i ? 'climbA' : 'climbB', f * f * (3 - 2 * f));
    },
    // the last heave: from the rope to her forearms on the collar timber
    toEdge(k) {
      const sp = POI.mine.shaftPos;
      root.position.y = sp.y - 1.35 + k * 0.25;
      if (ready) blend(Math.floor(climbPhase) % 2 ? 'climbB' : 'climbA', 'edge', k);
    },
  };
  ctx.dynamic.june = june;

  // small life while she sits: breathing in the chest, the head shifting a little, now and then a deeper breath
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  ctx.anims.push((dt) => {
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
