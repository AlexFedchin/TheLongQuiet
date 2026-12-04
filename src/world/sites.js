// The set pieces at the side points of interest (built from buildPOIs in pois.js): the logging camp, the fire weather
// station, the old dock, the hunting stand, the beaver dam, the Hollis homestead, the ore cart spur and the burned
// engine. Every piece that touches the ground is placed on the terrain where it stands (posts are sunk, rigid
// objects are pitched/rolled onto the slope with settleFrame), and nothing solid is put on a trail.
import * as THREE from 'three';
import { GeoBuilder, mat4, textTexture, blobGeometry } from '../engine/geo.js';
import { POI, LAKE, MINE, heightAt, buildWorld, pathAt, catmull } from './layout.js';
import { rockGeometry } from './rocks.js';
import { PAL, C, V, frameAt, signBoard, groundY, settleFrame, slab, limb } from './propkit.js';

const UP = V(0, 1, 0);
const charred = C('#2a2522'), char2 = C('#3a3230'), ash = C('#6a625a');
export const facing = (P, tx, tz, y) => frameAt(P.x, P.z, Math.atan2(tx - P.x, tz - P.z), y);
const tone = (c, k) => c.clone().multiplyScalar(k);
const mix = (a, b, t) => a.clone().lerp(b, Math.max(0, Math.min(1, t)));
// cheap smooth weathering noise in world space (0..1)
const wn = (x, y, z) => 0.5 + 0.25 * Math.sin(x * 2.1 + Math.sin(z * 1.7) * 1.3 + y * 0.9) + 0.25 * Math.sin(z * 2.9 + Math.sin(x * 1.3 + y * 2.2) * 1.1);
const wn2 = (x, y, z) => 0.5 + 0.5 * Math.sin(x * 7.3 + Math.sin(z * 5.1 + y * 3.7) * 1.7) * Math.sin(z * 6.1 + y * 4.3);
// is a point (with a footprint radius r) clear of every trail? Trails are ~1.8 m wide.
export const offTrail = (x, z, r = 0) => pathAt(x, z).d > r + 1.1;

// a fieldstone, half sunk where it lies (world position = ground contact point)
function stone(b, rng, x, z, size, color, { sy = 0.7, sx = 1, sz = 1, y, ry = rng() * 6.28, sink = 0.3 } = {}) {
  const g = rockGeometry(rng, 1, false, 1);
  const gy = y ?? heightAt(x, z);
  b.addGeometry(g, mat4(x, gy - size * sy * sink, z, ry, size * sx, size * sy, size * sz), color);
  g.dispose();
}
// a square or round post standing in the ground at world (x, z), h above the ground, sunk 0.3 m
function post(b, x, z, h, w, color, { round = false, lean = 0, dir = 0, gy } = {}) {
  const g = gy ?? heightAt(x, z);
  const top = V(x + Math.cos(dir) * lean * h, g + h, z + Math.sin(dir) * lean * h), bot = V(x, g - 0.3, z);
  if (round) limb(b, bot, top, w / 2, w * 0.45, color, 7); else slab(b, bot, top, w, w, color);
  return { g, top };
}
// a lathe-turned object (crock, bottle, pot) from a [radius, height] profile, placed by a matrix
function lathe(b, prof, m, color, seg = 12) {
  const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  b.addGeometry(g, m, color);
  g.dispose();
}
// perturb a cylinder's radius into bark furrows (in place) and return it
function barkify(g, amp = 0.04, freq = 9, seed = 0) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
    const k = 1 + amp * Math.sin(a * freq + y * 0.5 + seed) + amp * 0.5 * Math.sin(y * 2.3 + a * 3 + seed * 2);
    p.setXYZ(i, x * k, y, z * k);
  }
  g.computeVertexNormals();
  return g;
}
// a terrain-hugging strip or patch (decal): polygon offset keeps it on top of the ground without flicker
let decalMat = null;
function decal(ctx, b) {
  decalMat ||= new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 });
  return ctx.addMesh(b, { mat: decalMat, cast: false });
}
function decalStrip(b, pts, w, color) { // pts: world [x, z] centreline
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
    const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * w / 2, nz = (dx / l) * w / 2;
    const P = (x, z) => V(x, heightAt(x, z) + 0.025, z);
    const col = color.clone().multiplyScalar(0.9 + ((i * 7) % 5) * 0.04);
    b.quad(P(x0 - nx, z0 - nz), P(x0 + nx, z0 + nz), P(x1 + nx, z1 + nz), P(x1 - nx, z1 - nz), col);
  }
}
// two-sided triangle / quad (for thin sheets seen from both sides)
function tri2(b, a, c, d, color) { b.tri(a, c, d, color); b.tri(a, d, c, color); }
function quad2(b, a, c, d, e, color) { b.quad(a, c, d, e, color); b.quad(a, e, d, c, color); }

// Lily's painted stones: a fist-sized river stone with a faded painted face, a rusted tin wedged beside it.
// n = 1..5 (see LILY_STONES in src/story/side.js for what each tin holds).
export function lilyStone(ctx, n, p, ry = 0) {
  const y = p.y ?? heightAt(p.x, p.z);
  const b = new GeoBuilder();
  const paint = [C('#c84a3a'), C('#3a7ac8'), C('#e0b030'), C('#4aa060'), C('#b05ac0')][n - 1];
  const g = rockGeometry(ctx.rng, 0.17, false, 2, 900 + n);
  b.addGeometry(g, mat4(p.x, y + 0.08, p.z, ry, 1, 0.6, 1), paint.clone().lerp(C('#8a8478'), 0.35));
  g.dispose();
  const f = frameAt(p.x, p.z, ry, y);
  // two eyes and a smile, faded
  b.boxAt(0.035, 0.012, 0.035, -0.05, 0.17, 0.06, C('#f0ead8'), 0, 0, 0, f.m);
  b.boxAt(0.035, 0.012, 0.035, 0.05, 0.17, 0.06, C('#f0ead8'), 0, 0, 0, f.m);
  b.boxAt(0.012, 0.012, 0.012, -0.05, 0.178, 0.06, PAL.black, 0, 0, 0, f.m);
  b.boxAt(0.012, 0.012, 0.012, 0.05, 0.178, 0.06, PAL.black, 0, 0, 0, f.m);
  for (let i = 0; i < 5; i++) b.boxAt(0.022, 0.01, 0.016, -0.045 + i * 0.0225, 0.165, 0.12 - Math.sin((i / 4) * Math.PI) * 0.02, C('#f0ead8'), 0, 0, 0, f.m);
  const stoneM = ctx.addMesh(b);
  stoneM.castShadow = false;
  // the tin sits on whatever is under it (ground, stump top, hearth)
  const tp = f.toWorld(0.2, 0, -0.04);
  const ty = p.y != null ? y : Math.min(y, heightAt(tp.x, tp.z));
  const tf = frameAt(tp.x, tp.z, ry, ty);
  const t = new GeoBuilder();
  t.boxAt(0.16, 0.07, 0.11, 0, 0.03, 0, PAL.rust, 0.4, 0, 0, tf.m);
  t.boxAt(0.165, 0.012, 0.115, 0, 0.069, 0, C('#8a5a38'), 0.4, 0, 0.05, tf.m);
  const tin = ctx.addMesh(t, { cast: false });
  ctx.dynamic['lily_tin_' + n] = tin;
  ctx.interact('lily_stone_' + n, f.toWorld(0.08, 0.15, 0), { label: 'Look at the painted stone', radius: 1.7 });
  (POI.lilyStones ||= {})[n] = { x: p.x, z: p.z, y };
}

// ================================================================== LOGGING CAMP (ridge trail, day 1)
// A giant fir felled with a crosscut saw decades ago and never hauled out: springboard notches in the stump, the saw
// rusted onto the log, a sawbuck with a bucksaw, a collapsed lean-to, a fire ring with the crew's coffee pot.
export function buildWoodcamp(ctx) {
  const P = POI.woodcamp, rng = ctx.rng;
  const f = facing(P, -236, 166);
  const b = new GeoBuilder();
  const bark = C('#5a4430'), barkD = C('#382a1e'), grey = C('#8c8274'), endC = C('#b8a07c'), moss = C('#5a7430'), rust = C('#6e4630');
  const sideN = f.toWorld(0, 0, 1).sub(f.toWorld(0, 0, 0)); // local +z (toward the trail) in world

  // ---- the felled fir: tapered, furrowed, resting on the ground along its length
  const L = 13.4, R0 = 0.74, R1 = 0.44;
  const a0 = f.toWorld(-1.5, 0, 1.2), e0 = f.toWorld(-1.5 + L * 0.94, 0, 1.2 - L * 0.34);
  const axisXZ = (t) => V(a0.x + (e0.x - a0.x) * t, 0, a0.z + (e0.z - a0.z) * t);
  const gAt = (t) => { const p = axisXZ(t); return heightAt(p.x, p.z); };
  const Rt = (t) => R0 + (R1 - R0) * t;
  let yA = gAt(0) + R0 * 0.8, yE = gAt(1) + R1 * 0.8;
  let maxGap = -1e9, minGap = 1e9;
  for (let i = 0; i <= 24; i++) { const t = i / 24, gap = yA + (yE - yA) * t - Rt(t) - gAt(t); maxGap = Math.max(maxGap, gap); minGap = Math.min(minGap, gap); }
  const drop = Math.max(0, Math.min(maxGap - 0.08, minGap + R0 * 0.85));
  yA -= drop; yE -= drop;
  const A = V(a0.x, yA, a0.z), E = V(e0.x, yE, e0.z);
  const dir = E.clone().sub(A).normalize(), len = A.distanceTo(E);
  const axis = (t) => A.clone().lerp(E, t);
  const p1 = new THREE.Vector3().crossVectors(dir, UP).normalize(), p2 = new THREE.Vector3().crossVectors(p1, dir).normalize();
  if (p1.dot(sideN) < 0) p1.negate(); // p1 points to the trail side
  {
    const g = barkify(new THREE.CylinderGeometry(R1, R0, len, 22, 16, true), 0.07, 11, 1.3);
    const q = new THREE.Quaternion().setFromUnitVectors(UP, dir);
    const m = new THREE.Matrix4().compose(A.clone().lerp(E, 0.5), q, V(1, 1, 1));
    b.addGeometry(g, m, (lx, ly, lz, v) => {
      const t = Math.max(0, Math.min(1, v.clone().sub(A).dot(dir) / len)), ax = axis(t);
      const up = (v.y - ax.y) / Rt(t), furrow = 0.5 + 0.5 * Math.sin(Math.atan2(lz, lx) * 11 + ly * 0.5 + 1.3);
      let c = mix(barkD, bark, furrow * furrow * 1.1);
      c = mix(c, grey, wn(v.x * 0.7, v.y, v.z * 0.7) * 0.5 * (1 - t * 0.3));
      const mz = wn2(v.x * 0.8, v.y * 0.8, v.z * 0.8);
      if (up > 0.35 && mz > 0.62) c = mix(c, moss, Math.min(0.85, (up - 0.35) * 1.6 + (mz - 0.62) * 1.5));
      return c;
    });
    g.dispose();
    // saw-cut butt with growth rings and a check crack
    const disc = (r, h, off, col) => { const d = new THREE.CylinderGeometry(r, r, h, 18); b.addGeometry(d, new THREE.Matrix4().compose(A.clone().addScaledVector(dir, -off), q, V(1, 1, 1)), col); d.dispose(); };
    disc(R0 * 1.02, 0.04, 0.02, endC);
    [[0.8, '#9a7e5c'], [0.62, '#b89c74'], [0.42, '#94785a'], [0.2, '#7a5e44']].forEach(([k, c], i) => disc(R0 * k, 0.006, 0.042 + i * 0.005, C(c)));
    slab(b, A.clone().addScaledVector(dir, -0.065).addScaledVector(p2, 0.05), A.clone().addScaledVector(dir, -0.065).addScaledVector(p2, R0 * 0.95), 0.025, 0.02, C('#3a2e22'));
    // broken, splintered top end
    const de = new THREE.CylinderGeometry(R1 * 0.98, R1 * 0.98, 0.05, 14);
    b.addGeometry(de, new THREE.Matrix4().compose(E.clone().addScaledVector(dir, 0.01), q, V(1, 1, 1)), C('#9a8466'));
    de.dispose();
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + rng() * 0.4, rr = R1 * (0.35 + rng() * 0.55);
      const base = E.clone().addScaledVector(p1, Math.cos(a) * rr).addScaledVector(p2, Math.sin(a) * rr);
      const sl = 0.15 + rng() * 0.45, cone = new THREE.ConeGeometry(0.05 + rng() * 0.07, sl, 4);
      b.addGeometry(cone, new THREE.Matrix4().compose(base.clone().addScaledVector(dir, sl / 2), new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().addScaledVector(p2, (rng() - 0.5) * 0.3).normalize()), V(1, 1, 1)), C('#a89070'));
      cone.dispose();
    }
    // dead branch stubs on the upper half
    for (let k = 0; k < 9; k++) {
      const t = 0.3 + rng() * 0.65, a = 0.3 + rng() * 2.6, n = p1.clone().multiplyScalar(Math.cos(a)).addScaledVector(p2, Math.sin(a));
      const s = axis(t).addScaledVector(n, Rt(t) * 0.85), e = s.clone().addScaledVector(n, 0.2 + rng() * 0.5).addScaledVector(dir, 0.15);
      limb(b, s, e, 0.07, 0.025, grey, 5);
    }
    // bracket fungus on the shaded side
    for (let k = 0; k < 6; k++) {
      const t = 0.15 + rng() * 0.6, n = p1.clone().negate(), h = (rng() - 0.3) * 0.5;
      const c = axis(t).addScaledVector(n, Rt(t) * Math.sqrt(1 - h * h) * 0.97).addScaledVector(UP, Rt(t) * h);
      const r = 0.08 + rng() * 0.08, ry = Math.atan2(-n.z, n.x);
      for (let j = 0; j < 1 + (k % 2); j++) {
        const hd = new THREE.CylinderGeometry(r * (1 - j * 0.25), r * 1.05 * (1 - j * 0.25), 0.035, 10, 1, false, 0, Math.PI);
        b.addGeometry(hd, mat4(c.x, c.y - j * 0.11, c.z, ry), j ? C('#c8b48a') : C('#d8c8a0'));
        hd.dispose();
      }
    }
    // a broken-off limb lying beside the trunk
    const lb = axis(0.7).addScaledVector(p1, -(Rt(0.7) + 0.5)), le = lb.clone().addScaledVector(dir, -2.4).addScaledVector(p1, -0.9);
    limb(b, V(lb.x, heightAt(lb.x, lb.z) + 0.06, lb.z), V(le.x, heightAt(le.x, le.z) + 0.04, le.z), 0.1, 0.04, grey, 6);
  }
  for (let i = 0; i <= 25; i++) { const t = i / 25, p = axis(t); ctx.colliders.addCircle(p.x, p.z, Rt(t), -1e9, p.y + Rt(t)); }

  // ---- the stump it came from, with root flare, the hinge wood and two springboard notches
  const sx = 3.4, sz = -2.4, sc = f.toWorld(sx, 0, sz), sg = heightAt(sc.x, sc.z);
  let sMin = sg;
  for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.28; sMin = Math.min(sMin, heightAt(sc.x + Math.cos(a) * 1.1, sc.z + Math.sin(a) * 1.1)); }
  const sTop = sg + 1.15, sBot = sMin - 0.35;
  {
    const g = barkify(new THREE.CylinderGeometry(0.86, 1.04, sTop - sBot, 18, 4, true), 0.05, 13, 0.4);
    b.addGeometry(g, mat4(sc.x, (sTop + sBot) / 2, sc.z), (lx, ly, lz, v) => mix(mix(barkD, bark, 0.5 + 0.5 * Math.sin(Math.atan2(lz, lx) * 13 + 0.4)), grey, 0.25 + wn(v.x, v.y, v.z) * 0.4));
    g.dispose();
    b.cylAt(0.87, 0.87, 0.05, 18, sc.x, sTop - 0.02, sc.z, C('#9e9078'));
    [[0.66, '#8a7c66'], [0.4, '#a29480'], [0.16, '#7a6c58']].forEach(([r, c], i) => b.cylAt(r, r, 0.006, 16, sc.x, sTop + 0.006 + i * 0.004, sc.z, C(c)));
    // the hinge: a strip of wood the tree tore off as it fell, with pulled splinters
    const hr = f.rot + 0.4, hm = mat4(sc.x, sTop, sc.z, hr);
    b.box(1.45, 0.07, 0.1, new THREE.Matrix4().makeTranslation(0, 0.035, 0.18).premultiply(hm), C('#a89878'));
    for (let k = 0; k < 7; k++) b.box(0.03, 0.08 + rng() * 0.18, 0.03, new THREE.Matrix4().makeTranslation(-0.6 + k * 0.2, 0.1, 0.18 + (rng() - 0.5) * 0.04).premultiply(hm), C('#c0ac88'));
    // undercut face: a darker sloped wedge on the felling side
    b.box(1.3, 0.04, 0.42, new THREE.Matrix4().compose(V(0, -0.1, 0.62), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.45, 0, 0)), V(1, 1, 1)).premultiply(hm), C('#6e604c'));
    // roots flaring into the ground
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * 6.28 + 0.3, d = V(Math.cos(a), 0, Math.sin(a)), far = sc.clone().addScaledVector(d, 1.8 + rng() * 0.5);
      limb(b, V(sc.x + d.x * 0.7, sg + 0.4, sc.z + d.z * 0.7), V(far.x, heightAt(far.x, far.z) - 0.12, far.z), 0.3, 0.06, (lx, ly, lz, v) => mix(barkD, grey, wn(v.x, v.y, v.z) * 0.5), 6);
    }
    // springboard notches, one board still jammed in
    const notch = (a, h) => { const d = V(Math.cos(a), 0, Math.sin(a)); b.addGeometry(new THREE.BoxGeometry(0.16, 0.11, 0.2), mat4(sc.x + d.x * 0.92, sg + h, sc.z + d.z * 0.92, -a), PAL.black); return d; };
    const dn = notch(f.rot + 2.2, 0.75);
    notch(f.rot - 0.5, 0.62);
    const nb = V(sc.x + dn.x * 0.85, sg + 0.76, sc.z + dn.z * 0.85);
    slab(b, nb, nb.clone().addScaledVector(dn, 1.45).add(V(0, -0.06, 0)), 0.18, 0.05, C('#6a5640'));
    b.addGeometry(new THREE.BoxGeometry(0.2, 0.025, 0.14), mat4(nb.x + dn.x * 0.06, nb.y, nb.z + dn.z * 0.06, -Math.atan2(dn.z, dn.x)), rust);
  }
  ctx.colliders.addCircle(sc.x, sc.z, 1.05, -1e9, sTop);
  lilyStone(ctx, 2, { x: sc.x, z: sc.z, y: sTop }, f.rot + 0.5);

  // ---- the crosscut saw, rusted onto the top of the log
  {
    const t = 0.3, top = axis(t).addScaledVector(UP, Rt(t) + 0.004);
    const sm = new THREE.Matrix4().makeBasis(dir, UP, p1).setPosition(top); // x along the log, z across it
    const SL = 1.75, depth = (s) => 0.075 + 0.075 * (1 - (2 * s / SL) ** 2);
    const blade = C('#6a4a36'), bladeR = C('#7e5638');
    for (let i = 0; i < 14; i++) {
      const s0 = -SL / 2 + (i / 14) * SL, s1 = s0 + SL / 14, d = (depth(s0) + depth(s1)) / 2;
      b.box(SL / 14 + 0.002, 0.012, d, new THREE.Matrix4().makeTranslation((s0 + s1) / 2, 0.006, d / 2 - 0.02).premultiply(sm), i % 3 ? blade : bladeR);
    }
    for (let s = -SL / 2 + 0.04; s < SL / 2 - 0.04; s += 0.05) { // teeth along the curved belly
      const d = depth(s) - 0.02, P0 = V(s - 0.018, 0.012, d).applyMatrix4(sm), P1 = V(s + 0.018, 0.012, d).applyMatrix4(sm), P2 = V(s, 0.012, d + 0.03).applyMatrix4(sm);
      tri2(b, P0, P1, P2, blade);
    }
    // one handle left, upright; the other lies in the grass
    b.addGeometry(new THREE.CylinderGeometry(0.022, 0.022, 0.28, 6), new THREE.Matrix4().makeTranslation(SL / 2 - 0.05, 0.14, 0.03).premultiply(sm), C('#4a3a2a'));
    const hg = top.clone().addScaledVector(p1, Rt(t) + 0.9);
    b.addGeometry(new THREE.CylinderGeometry(0.022, 0.022, 0.28, 6), mat4(hg.x, heightAt(hg.x, hg.z) + 0.02, hg.z, rng() * 3, 1, 1, 1, Math.PI / 2), C('#4a3a2a'));
    ctx.interact('woodcamp', top.clone().add(V(0, 0.12, 0)), { label: 'Look at the saw', radius: 2.4, report: true, alsoE: true });
  }

  // ---- sawbuck (X-frames of peeled poles) with a bolt of wood and a bucksaw leaning on it
  {
    const pole = C('#8a7458');
    for (const zz of [-0.38, 0.38]) {
      const fa = f.toWorld(-3.45, 0, -2.2 + zz), fb = f.toWorld(-2.55, 0, -2.2 + zz);
      const ga = heightAt(fa.x, fa.z), gb = heightAt(fb.x, fb.z), top = (ga + gb) / 2 + 1.0;
      const ta = f.toWorld(-2.6, 0, -2.2 + zz), tb = f.toWorld(-3.4, 0, -2.2 + zz);
      limb(b, V(fa.x, ga - 0.15, fa.z), V(ta.x, top, ta.z), 0.05, 0.04, pole, 6);
      limb(b, V(fb.x, gb - 0.15, fb.z), V(tb.x, top, tb.z), 0.05, 0.04, pole, 6);
    }
    const c0 = f.toWorld(-3.0, 0, -2.2), cg = heightAt(c0.x, c0.z);
    limb(b, V(c0.x, cg + 0.42, c0.z).add(f.toWorld(0, 0, -0.4).sub(f.toWorld(0, 0, 0))), V(c0.x, cg + 0.42, c0.z).add(f.toWorld(0, 0, 0.4).sub(f.toWorld(0, 0, 0))), 0.035, 0.035, pole, 5);
    const ba = f.toWorld(-3.0, 0, -2.95), bb = f.toWorld(-3.0, 0, -1.45);
    limb(b, V(ba.x, cg + 0.7, ba.z), V(bb.x, cg + 0.7, bb.z), 0.15, 0.15, (lx, ly, lz, v) => mix(bark, grey, wn(v.x, v.y, v.z) * 0.5), 9);
    for (const q of [ba, bb]) b.cylAt(0.14, 0.14, 0.01, 9, q.x, cg + 0.7, q.z, endC, Math.PI / 2, f.rot, 0);
    // bucksaw: H-frame leaning against the sawbuck
    const bf = f.toWorld(-3.0, 0, -0.95), bg = heightAt(bf.x, bf.z);
    const lean = new THREE.Matrix4().compose(V(bf.x, bg - 0.02, bf.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35, f.rot, 0, 'YXZ')), V(1, 1, 1));
    for (const s of [-0.32, 0.32]) b.box(0.035, 0.75, 0.035, new THREE.Matrix4().makeTranslation(s, 0.37, 0).premultiply(lean), C('#5a4632'));
    b.box(0.64, 0.03, 0.03, new THREE.Matrix4().makeTranslation(0, 0.4, 0).premultiply(lean), C('#5a4632'));
    b.box(0.7, 0.03, 0.006, new THREE.Matrix4().makeTranslation(0, 0.06, 0).premultiply(lean), rust);
    b.box(0.64, 0.012, 0.012, new THREE.Matrix4().makeTranslation(0, 0.72, 0).premultiply(lean), PAL.rope);
    ctx.box(f, -3.0, -2.2, 0.5, 0.8, 0, -1, 1.0, { walk: false });
  }

  // ---- the collapsed lean-to: one forked pole still standing, the ridge pole down, shakes slid off the back
  {
    const pf = f.toWorld(-1.2, 0, -4.2), pg = heightAt(pf.x, pf.z);
    const ptop = V(pf.x, pg + 1.7, pf.z).add(f.toWorld(0.12, 0, 0.2).sub(f.toWorld(0, 0, 0)));
    limb(b, V(pf.x, pg - 0.3, pf.z), ptop, 0.07, 0.055, C('#6a5644'), 6);
    for (const s of [-1, 1]) limb(b, ptop, ptop.clone().add(f.toWorld(s * 0.14, 0, 0).sub(f.toWorld(0, 0, 0))).add(V(0, 0.2, 0)), 0.04, 0.025, C('#6a5644'), 5);
    const rEnd = f.toWorld(2.2, 0, -4.7), rg = heightAt(rEnd.x, rEnd.z);
    const R2 = V(rEnd.x, rg + 0.05, rEnd.z);
    limb(b, ptop, R2, 0.065, 0.06, C('#5e4c3c'), 6);
    // second pole lying where it fell
    const q0 = f.toWorld(1.6, 0, -3.6), q1 = f.toWorld(2.9, 0, -2.6);
    limb(b, V(q0.x, heightAt(q0.x, q0.z) + 0.05, q0.z), V(q1.x, heightAt(q1.x, q1.z) + 0.05, q1.z), 0.06, 0.05, C('#5e4c3c'), 6);
    // shakes: upper end on the ridge pole, lower end in the grass behind
    for (let i = 0; i < 9; i++) {
      const t = 0.05 + i * 0.105;
      const up = ptop.clone().lerp(R2, t).add(V(0, 0.04, 0));
      const lo = up.clone().add(f.toWorld(0.1 * (rng() - 0.5), 0, -1.25).sub(f.toWorld(0, 0, 0)));
      lo.y = heightAt(lo.x, lo.z) + 0.02;
      if (up.y < lo.y + 0.08) continue;
      slab(b, lo, up, 0.24 + rng() * 0.06, 0.025, tone(C('#8a7a66'), 0.7 + rng() * 0.3));
    }
    for (let i = 0; i < 5; i++) { // a few lying loose
      const p = f.toWorld(-0.5 + rng() * 3, 0, -3.5 + rng() * 0.8);
      b.addGeometry(new THREE.BoxGeometry(0.25, 0.025, 1.1), mat4(p.x, heightAt(p.x, p.z) + 0.015, p.z, rng() * 3, 1, 1, 1, (rng() - 0.5) * 0.1), tone(C('#8a7a66'), 0.65 + rng() * 0.3));
    }
    // rusted bucket on its side under the poles
    const bk = f.toWorld(0.4, 0, -3.9);
    b.addGeometry(new THREE.CylinderGeometry(0.15, 0.12, 0.28, 10, 1, true), mat4(bk.x, heightAt(bk.x, bk.z) + 0.13, bk.z, f.rot + 0.6, 1, 1, 1, Math.PI / 2), rust);
    b.cylAt(0.12, 0.12, 0.01, 10, bk.x, heightAt(bk.x, bk.z) + 0.13, bk.z, C('#5a3a28'), Math.PI / 2, f.rot + 0.6, 0);
  }

  // ---- fire ring with charcoal, a half-burned log and the enamel coffee pot
  {
    const fc = f.toWorld(-4.6, 0, 1.2);
    for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.28 + rng() * 0.2; stone(b, rng, fc.x + Math.cos(a) * 0.62, fc.z + Math.sin(a) * 0.62, 0.17 + rng() * 0.06, tone(PAL.stone, 0.6 + rng() * 0.3), { sy: 0.8 }); }
    for (let k = 0; k < 9; k++) { const a = rng() * 6.28, r = rng() * 0.4, x = fc.x + Math.cos(a) * r, z = fc.z + Math.sin(a) * r; b.addGeometry(new THREE.BoxGeometry(0.08, 0.05, 0.06), mat4(x, heightAt(x, z) + 0.01, z, a), k % 3 ? C('#1e1a18') : C('#4a4440')); }
    const fl = fc.clone().add(V(0.1, 0, -0.2));
    limb(b, V(fl.x - 0.3, heightAt(fl.x, fl.z) + 0.06, fl.z), V(fl.x + 0.25, heightAt(fl.x, fl.z) + 0.08, fl.z + 0.15), 0.07, 0.05, charred, 6);
    const pp = fc.clone().add(f.toWorld(0.9, 0, 0.3).sub(f.toWorld(0, 0, 0))), pgy = heightAt(pp.x, pp.z);
    const blue = C('#2e4e6a');
    lathe(b, [[0, 0], [0.085, 0], [0.09, 0.03], [0.075, 0.17], [0.05, 0.2], [0.03, 0.21], [0, 0.215]], mat4(pp.x, pgy - 0.01, pp.z, 0, 1, 1, 1, 0.08), blue);
    b.addGeometry(new THREE.ConeGeometry(0.018, 0.1, 6), mat4(pp.x + 0.08, pgy + 0.13, pp.z, 0, 1, 1, 1, 0, -0.9), blue);
    b.addGeometry(new THREE.TorusGeometry(0.06, 0.01, 4, 10, Math.PI), mat4(pp.x - 0.07, pgy + 0.12, pp.z, Math.PI / 2, 1, 1, 1, 0, Math.PI / 2), PAL.iron);
  }

  // ---- peavey leaning on the log, rusted axe head and wedges in the chips
  {
    const t = 0.55, q = axis(t).addScaledVector(p1, Rt(t) * 0.75).addScaledVector(UP, Rt(t) * 0.55);
    const foot = q.clone().addScaledVector(p1, 1.15); foot.y = heightAt(foot.x, foot.z) - 0.05;
    limb(b, foot, q, 0.03, 0.026, C('#7a6448'), 6);
    const hd = q.clone().addScaledVector(q.clone().sub(foot).normalize(), 0.12);
    limb(b, q, hd, 0.035, 0.03, PAL.iron, 6);
    limb(b, q.clone().add(V(0, 0.02, 0)), q.clone().addScaledVector(dir, 0.25).add(V(0, -0.12, 0)), 0.018, 0.008, PAL.iron, 4);
  }
  for (const [x, z, w, d, ry] of [[2.6, -1.0, 0.18, 0.1, 0.7], [2.95, -0.75, 0.06, 0.16, 0.2], [2.4, -0.6, 0.05, 0.15, 1.3]]) {
    const p = f.toWorld(x, 0, z); b.addGeometry(new THREE.BoxGeometry(w, 0.04, d), mat4(p.x, heightAt(p.x, p.z) + 0.01, p.z, f.rot + ry), PAL.rust);
  }
  // wood chips and bark scraps around the stump
  for (let i = 0; i < 70; i++) {
    const r = 1.15 + rng() * 2.2, q = rng() * 6.28, x = sc.x + Math.cos(q) * r, z = sc.z + Math.sin(q) * r;
    b.addGeometry(new THREE.BoxGeometry(0.06 + rng() * 0.07, 0.014, 0.04 + rng() * 0.04), mat4(x, heightAt(x, z) + 0.006, z, q, 1, 1, 1, (rng() - 0.5) * 0.3), i % 5 ? tone(endC, 0.65 + rng() * 0.3) : barkD);
  }
  for (let i = 0; i < 7; i++) { const p = f.toWorld(-6 + rng() * 12, 0, -5 + rng() * 7); stone(b, rng, p.x, p.z, 0.15 + rng() * 0.25, tone(PAL.stone, 0.65 + rng() * 0.25)); }
  ctx.addMesh(b);
}

// ================================================================== FIRE WEATHER STATION (lake meadow, day 2)
export function buildWeatherStation(ctx) {
  const P = POI.weather, rng = ctx.rng;
  const f = facing(P, -76, 98);
  const b = new GeoBuilder();
  const white = C('#e6e2d6'), whiteD = C('#c8c2b2'), peel = C('#a49c8c'), gal = C('#9aa0a0'), galD = C('#70767a');
  const W = (x, y, z) => f.toWorld(x, y, z);
  const g = (x, z) => groundY(f, x, z);
  const H = 2.6;
  // ---- fence: posts in the ground, two rails running post to post at a constant height above it
  const run = (pts) => {
    const tops = pts.map(([x, z]) => { const w = W(x, 0, z); const { g: gy } = post(b, w.x, w.z, 1.15, 0.1, tone(PAL.plankDark, 0.85 + rng() * 0.2)); b.addGeometry(new THREE.ConeGeometry(0.075, 0.08, 4), mat4(w.x, gy + 1.19, w.z, f.rot + Math.PI / 4), PAL.plankDark); return { w, gy }; });
    for (let i = 0; i < tops.length - 1; i++) for (const y of [0.42, 0.92]) {
      const a = tops[i], c = tops[i + 1];
      slab(b, V(a.w.x, a.gy + y, a.w.z), V(c.w.x, c.gy + y, c.w.z), 0.025, 0.1, tone(PAL.plank, 0.85 + ((i * 3 + y * 10) % 3) * 0.06));
    }
  };
  const side = (x0, z0, x1, z1) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.3)); return Array.from({ length: n + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n]); };
  run([...side(-0.7, H, -H, H), ...side(-H, H, -H, -H).slice(1), ...side(-H, -H, H, -H).slice(1), ...side(H, -H, H, H).slice(1), ...side(H, H, 0.7, H).slice(1)]);
  // gate hanging open on the hinge post at x = 0.7, swung outward
  {
    const hw = W(0.7, 0, H), ga = 1.15, o = W(0, 0, 0), wd = W(-Math.cos(ga), 0, Math.sin(ga)).sub(o);
    const leaf = (u, y) => V(hw.x + wd.x * u, y, hw.z + wd.z * u);
    const far = leaf(1.3, 0), gb = Math.max(heightAt(hw.x, hw.z), heightAt(far.x, far.z)) + 0.1;
    for (const u of [0.05, 1.3]) slab(b, leaf(u, gb), leaf(u, gb + 0.95), 0.06, 0.05, PAL.plank);
    for (const y of [0.05, 0.5, 0.92]) slab(b, leaf(0.02, gb + y), leaf(1.33, gb + y), 0.03, 0.09, tone(PAL.plank, 0.9));
    slab(b, leaf(0.08, gb + 0.06), leaf(1.27, gb + 0.9), 0.03, 0.08, tone(PAL.plank, 0.8));
    for (const y of [0.2, 0.8]) b.addGeometry(new THREE.BoxGeometry(0.16, 0.03, 0.02), mat4(leaf(0.06, gb + y).x, gb + y, leaf(0.06, gb + y).z, Math.atan2(-wd.z, wd.x)), PAL.iron);
  }
  // ---- Stevenson screen: louvered box on braced legs, double roof, door open on its thermometers
  const sx = -0.8, sz = -0.6, sgy = g(sx, sz), by = sgy + 1.1, bw = 0.9, bh = 0.62, bd = 0.72;
  const S = new THREE.Matrix4().compose(W(sx, by, sz), new THREE.Quaternion().setFromAxisAngle(UP, f.rot), V(1, 1, 1));
  const sb = (w, h, d, x, y, z, col, ry = 0, rx = 0, rz = 0) => b.box(w, h, d, new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(1, 1, 1)).premultiply(S), col);
  for (const [x, z] of [[-0.36, -0.28], [0.36, -0.28], [0.36, 0.28], [-0.36, 0.28]]) {
    const w = V(x, 0, z).applyMatrix4(S); const gl = heightAt(w.x, w.z) - f.y - by;
    sb(0.06, -gl + 0.3, 0.06, x, (gl - 0.3) / 2, z, whiteD);
  }
  for (const z of [-0.28, 0.28]) { sb(0.72, 0.04, 0.03, 0, -0.6, z, whiteD); sb(0.03, 0.04, 0.95, -0.36, -0.55, 0, whiteD, 0, 0.0); }
  sb(0.03, 0.04, 0.6, 0.36, -0.55, 0, whiteD);
  for (const s of [-1, 1]) sb(0.03, 0.9, 0.03, s * 0.36, -0.5, 0, whiteD, 0, 0, s * 0.7); // side braces
  sb(bw - 0.1, bh - 0.06, bd - 0.1, 0, bh / 2, 0, C('#4e4c46')); // shaded inside
  sb(bw, 0.04, bd, 0, 0.02, 0, white); // floor
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) sb(0.04, bh, 0.04, x * (bw / 2 - 0.02), bh / 2, z * (bd / 2 - 0.02), white);
  for (let i = 0; i < 7; i++) {
    const y = 0.07 + i * 0.075;
    sb(bw - 0.06, 0.012, 0.06, 0, y, -bd / 2 + 0.01, i % 2 ? white : whiteD, 0, -0.6, 0);
    for (const s of [-1, 1]) sb(0.06, 0.012, bd - 0.06, s * (bw / 2 - 0.01), y, 0, i % 2 ? white : whiteD, 0, 0, s * 0.6);
  }
  sb(bw + 0.12, 0.04, bd + 0.12, 0, bh + 0.02, 0, white);
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) sb(0.05, 0.08, 0.05, x * 0.4, bh + 0.08, z * 0.32, whiteD);
  sb(bw + 0.22, 0.035, bd + 0.24, 0, bh + 0.15, 0.02, white, 0, -0.08); // upper roof, sloped to the back
  for (let i = 0; i < 9; i++) sb(0.06 + rng() * 0.08, 0.002, 0.04 + rng() * 0.06, -0.4 + rng() * 0.8, bh + 0.169, -0.3 + rng() * 0.6, peel, rng() * 3);
  // the door (front, +z) open on its left hinge
  {
    const hx = -bw / 2 + 0.02, hz = bd / 2 + 0.01, oa = -1.25;
    const D = new THREE.Matrix4().compose(V(hx, 0, hz), new THREE.Quaternion().setFromAxisAngle(UP, oa), V(1, 1, 1)).premultiply(S);
    const db = (w, h, d, x, y, z, col, rx = 0) => b.box(w, h, d, new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), V(1, 1, 1)).premultiply(D), col);
    for (const x of [0.02, bw - 0.06]) db(0.04, bh - 0.04, 0.03, x, bh / 2, 0, white);
    for (const y of [0.04, bh - 0.04]) db(bw - 0.06, 0.04, 0.03, bw / 2 - 0.02, y, 0, white);
    for (let i = 0; i < 7; i++) db(bw - 0.1, 0.012, 0.06, bw / 2 - 0.02, 0.08 + i * 0.075, 0, i % 2 ? white : whiteD, 0.6);
    db(0.03, 0.06, 0.03, bw - 0.08, bh / 2, 0.025, PAL.iron);
    for (const y of [0.1, bh - 0.1]) sb(0.03, 0.06, 0.02, hx, y, hz + 0.01, PAL.iron);
    // thermometers inside: dry and wet bulb upright, max/min pair on a rack
    for (const [x, wet] of [[-0.12, false], [0.04, true]]) {
      sb(0.025, 0.32, 0.012, x, 0.3, bd / 2 - 0.12, white);
      sb(0.006, 0.22, 0.014, x, 0.3, bd / 2 - 0.115, PAL.red);
      if (wet) { sb(0.03, 0.06, 0.03, x, 0.12, bd / 2 - 0.12, PAL.paper); sb(0.06, 0.04, 0.05, x, 0.07, bd / 2 - 0.12, gal); }
    }
    for (const y of [0.46, 0.52]) sb(0.34, 0.016, 0.016, 0.02, y, bd / 2 - 0.2, white, 0, 0, y > 0.5 ? 0.04 : -0.04);
  }
  // ---- rain gauge: 8-inch can in an iron stand on a plank base
  {
    const rx = 1.3, rz = -1.0, w = W(rx, 0, rz), rg = heightAt(w.x, w.z);
    b.addGeometry(new THREE.BoxGeometry(0.5, 0.06, 0.5), mat4(w.x, rg + 0.01, w.z, f.rot), PAL.plankDark);
    for (let k = 0; k < 3; k++) { const a = (k / 3) * 6.28; limb(b, V(w.x + Math.cos(a) * 0.2, rg + 0.03, w.z + Math.sin(a) * 0.2), V(w.x + Math.cos(a) * 0.12, rg + 0.45, w.z + Math.sin(a) * 0.12), 0.012, 0.012, PAL.iron, 4); }
    b.cylAt(0.105, 0.105, 0.6, 14, w.x, rg + 0.34, w.z, gal);
    b.cylAt(0.125, 0.105, 0.08, 14, w.x, rg + 0.68, w.z, C('#b8bcbc'), 0, 0, 0, undefined, true);
    b.cylAt(0.1, 0.1, 0.01, 14, w.x, rg + 0.66, w.z, C('#2a2c2c'));
    b.cylAt(0.11, 0.11, 0.02, 14, w.x, rg + 0.25, w.z, galD);
    // measuring stick hung on a nail on the nearest fence post
    const mp = W(H - 0.06, 0, -1.3);
    b.addGeometry(new THREE.BoxGeometry(0.02, 0.6, 0.01), mat4(mp.x, heightAt(mp.x, mp.z) + 0.75, mp.z, f.rot + Math.PI / 2), C('#c8b890'));
  }
  // ---- mast: concrete footing, guy wires to stakes, crossarm with anemometer and vane, junction box and conduit
  const mx = 1.4, mz = 1.2, mw = W(mx, 0, mz), mg = heightAt(mw.x, mw.z);
  b.cylAt(0.2, 0.24, 0.3, 10, mw.x, mg - 0.05, mw.z, PAL.concrete);
  b.cylAt(0.05, 0.065, 4.9, 8, mw.x, mg + 2.3, mw.z, C('#8a8e8a'));
  for (const a of [0.9, 2.95, 4.95]) {
    const stk = V(mw.x + Math.cos(f.rot + a) * 1.15, 0, mw.z + Math.sin(f.rot + a) * 1.15); stk.y = heightAt(stk.x, stk.z);
    limb(b, V(mw.x, mg + 3.4, mw.z), stk.clone().add(V(0, 0.12, 0)), 0.007, 0.007, galD, 3);
    b.addGeometry(new THREE.BoxGeometry(0.04, 0.35, 0.04), mat4(stk.x, stk.y + 0.02, stk.z, 0, 1, 1, 1, 0.3), PAL.plankDark);
  }
  const armY = mg + 4.72;
  b.addGeometry(new THREE.BoxGeometry(1.0, 0.04, 0.04), mat4(mw.x, armY, mw.z, f.rot), galD);
  const cupAt = W(mx + 0.46, 0, mz), vaneAt = W(mx - 0.46, 0, mz);
  b.cylAt(0.012, 0.012, 0.16, 6, cupAt.x, armY + 0.08, cupAt.z, galD);
  b.cylAt(0.012, 0.012, 0.12, 6, vaneAt.x, armY + 0.06, vaneAt.z, galD);
  b.addGeometry(new THREE.BoxGeometry(0.2, 0.26, 0.12), mat4(mw.x, mg + 1.25, mw.z, f.rot, 1, 1, 1), C('#7a807a'));
  b.addGeometry(new THREE.BoxGeometry(0.22, 0.03, 0.14), mat4(mw.x, mg + 1.395, mw.z, f.rot, 1, 1, 1, -0.2), C('#6a706a'));
  limb(b, V(mw.x, mg - 0.2, mw.z).add(W(0, 0, 0.09).sub(W(0, 0, 0))), V(mw.x, mg + 1.12, mw.z).add(W(0, 0, 0.09).sub(W(0, 0, 0))), 0.012, 0.012, PAL.iron, 4);
  limb(b, V(mw.x, mg + 1.38, mw.z).add(W(0, 0, 0.07).sub(W(0, 0, 0))), V(mw.x, armY, mw.z).add(W(0, 0, 0.07).sub(W(0, 0, 0))), 0.006, 0.006, PAL.black, 3);
  // ---- fuel moisture sticks on their wire, a foot above the ground
  {
    const a = W(-1.9, 0, 1.4), c = W(-0.9, 0, 1.4);
    const pa = post(b, a.x, a.z, 0.4, 0.05, PAL.plankDark), pc = post(b, c.x, c.z, 0.4, 0.05, PAL.plankDark);
    limb(b, pa.top.clone().add(V(0, -0.04, 0)), pc.top.clone().add(V(0, -0.04, 0)), 0.004, 0.004, galD, 3);
    for (let i = 0; i < 4; i++) {
      const p = pa.top.clone().lerp(pc.top, 0.2 + i * 0.2).add(V(0, -0.12, 0));
      b.addGeometry(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6), mat4(p.x, p.y, p.z, f.rot + Math.PI / 2, 1, 1, 1, Math.PI / 2), tone(PAL.logEnd, 0.95 - i * 0.05));
      for (const s of [-0.18, 0.18]) b.addGeometry(new THREE.CylinderGeometry(0.003, 0.003, 0.08, 3), mat4(p.x, p.y + 0.05, p.z, 0).premultiply(new THREE.Matrix4().makeTranslation(...W(s, 0, 0).sub(W(0, 0, 0)).toArray())), galD);
    }
  }
  // ---- logbook box on a post by the gate
  {
    const w = W(-1.1, 0, 2.15); const { g: lg } = post(b, w.x, w.z, 1.0, 0.09, PAL.plankDark);
    b.addGeometry(new THREE.BoxGeometry(0.32, 0.24, 0.16), mat4(w.x, lg + 1.1, w.z, f.rot), C('#6e7670'));
    b.addGeometry(new THREE.BoxGeometry(0.34, 0.03, 0.2), mat4(w.x, lg + 1.235, w.z, f.rot, 1, 1, 1, -0.25), C('#5e665f'));
    b.addGeometry(new THREE.BoxGeometry(0.04, 0.04, 0.02), mat4(...W(-1.1, 0, 2.24).toArray().map((v, i) => (i === 1 ? lg + 1.12 : v)), f.rot), PAL.brass);
  }
  // a few stones and an old bucket by the mast
  for (let i = 0; i < 6; i++) { const p = W(-2.2 + rng() * 4.4, 0, -2.2 + rng() * 4.4); stone(b, rng, p.x, p.z, 0.08 + rng() * 0.08, tone(PAL.stone, 0.7 + rng() * 0.2)); }
  ctx.addMesh(b);

  // ---- spinning anemometer and wind vane on the crossarm
  const cups = new GeoBuilder();
  cups.cylAt(0.03, 0.03, 0.06, 8, 0, 0, 0, PAL.metal);
  for (let i = 0; i < 3; i++) { const q = (i / 3) * Math.PI * 2; cups.beam(V(0, 0, 0), V(Math.cos(q) * 0.3, 0, Math.sin(q) * 0.3), 0.012, PAL.metal); cups.addGeometry(new THREE.SphereGeometry(0.055, 8, 6, 0, Math.PI), mat4(Math.cos(q) * 0.3, 0, Math.sin(q) * 0.3, -q), PAL.metal); }
  const cupM = new THREE.Mesh(cups.build(), ctx.mat);
  cupM.position.set(cupAt.x, armY + 0.17, cupAt.z);
  cupM.castShadow = true;
  ctx.root.add(cupM);
  const vane = new GeoBuilder();
  vane.boxAt(0.03, 0.03, 0.75, 0, 0, 0, PAL.black);
  vane.boxAt(0.015, 0.2, 0.24, 0, 0.02, -0.34, PAL.black);
  vane.addGeometry(new THREE.ConeGeometry(0.04, 0.12, 6), mat4(0, 0, 0.42, 0, 1, 1, 1, Math.PI / 2), PAL.black);
  const vaneM = new THREE.Mesh(vane.build(), ctx.mat);
  vaneM.position.set(vaneAt.x, armY + 0.13, vaneAt.z);
  vaneM.castShadow = true;
  ctx.root.add(vaneM);
  let spin = 0, vdir = 0;
  ctx.anims.push((dt, gm) => {
    if (!gm.time) return;
    const w = gm.time.w.wind;
    spin += dt * (1.5 + w * 14);
    cupM.rotation.y = spin;
    vdir += (Math.sin(gm.clock ? gm.clock.elapsedTime * 0.13 : 0) * 0.8 + 0.6 - vdir) * Math.min(1, dt * 0.8);
    vaneM.rotation.y = vdir;
  });

  // ---- signs: the station board on the front fence, and the fire danger dial by the gate
  const sign = textTexture([{ t: 'U.S. FOREST SERVICE', size: 26 }, { t: 'FIRE WEATHER STA. 14', size: 38 }, { t: 'Read daily · 1400 hrs', size: 22 }], { w: 512, h: 200, bg: '#e8e0c8', fg: '#2a3a2a', border: '#3a5a3a' });
  signBoard(ctx.root, sign, f, -1.9, g(-1.9, H) + 0.7, H + 0.08, 0, 1.0, 0.4, { d: 0.03, back: true, edge: '#d8d0b8' });
  {
    const dx = 1.85, dz = H + 1.0, gl = g(dx - 0.55, dz), gr = g(dx + 0.55, dz);
    const pb = new GeoBuilder();
    for (const [x, gy] of [[dx - 0.55, gl], [dx + 0.55, gr]]) { const w = W(x, 0, dz); post(pb, w.x, w.z, 1.75, 0.09, PAL.plankDark, { gy: gy + f.y }); }
    ctx.addMesh(pb);
    signBoard(ctx.root, fireDangerTexture(), f, dx, Math.max(gl, gr) + 1.25, dz + 0.06, 0, 1.25, 0.78, { d: 0.04, edge: '#5a4030' });
  }
  // fence colliders (the gate gap stays open)
  ctx.box(f, 0, -H, H + 0.1, 0.08, 0, -1, 1.6, { walk: false });
  ctx.box(f, -H, 0, 0.08, H + 0.1, 0, -1, 1.6, { walk: false });
  ctx.box(f, H, 0, 0.08, H + 0.1, 0, -1, 1.6, { walk: false });
  ctx.box(f, -1.65, H, 0.95, 0.08, 0, -1, 1.6, { walk: false });
  ctx.box(f, 1.65, H, 0.95, 0.08, 0, -1, 1.6, { walk: false });
  ctx.box(f, sx, sz, 0.5, 0.42, 0, -1, by + 1.0, { walk: false });
  ctx.colliders.addCircle(W(1.3, 0, -1.0).x, W(1.3, 0, -1.0).z, 0.25);
  ctx.colliders.addCircle(mw.x, mw.z, 0.2);
  ctx.interact('weather_station', W(sx, by + 0.3, sz + 0.45), { label: 'Read the instruments', radius: 2.0 });
}

// The fire danger rating dial, painted on a board (text drawn on the canvas).
function fireDangerTexture() {
  const w = 512, h = 320, cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const x = cv.getContext('2d');
  x.fillStyle = '#6a4a32'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 60; i++) { x.strokeStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.08})`; x.beginPath(); const y = Math.random() * h; x.moveTo(0, y); x.lineTo(w, y + (Math.random() - 0.5) * 8); x.stroke(); }
  x.fillStyle = '#e8dcc0'; x.fillRect(14, 14, w - 28, h - 28);
  const cx = w / 2, cy = 236, R = 190, cols = ['#3a7a3a', '#2a5a9a', '#d8b020', '#d86a20', '#b02a20'], labels = ['LOW', 'MODERATE', 'HIGH', 'VERY HIGH', 'EXTREME'];
  for (let i = 0; i < 5; i++) {
    x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, R, Math.PI + (i / 5) * Math.PI, Math.PI + ((i + 1) / 5) * Math.PI); x.closePath();
    x.fillStyle = cols[i]; x.fill(); x.strokeStyle = '#e8dcc0'; x.lineWidth = 4; x.stroke();
    const a = Math.PI + ((i + 0.5) / 5) * Math.PI;
    x.save(); x.translate(cx + Math.cos(a) * R * 0.66, cy + Math.sin(a) * R * 0.66); x.rotate(a < Math.PI * 1.5 ? a + Math.PI : a);
    x.fillStyle = i === 2 ? '#2a2a20' : '#f4ead6'; x.font = `700 ${labels[i].length > 6 ? 17 : 21}px "Josefin Sans", sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(labels[i], 0, 0); x.restore();
  }
  x.beginPath(); x.arc(cx, cy, 62, Math.PI, 0); x.fillStyle = '#e8dcc0'; x.fill();
  // the arrow, left on HIGH
  x.save(); x.translate(cx, cy); x.rotate(0.12);
  x.fillStyle = '#1e1a16'; x.beginPath(); x.moveTo(-9, 0); x.lineTo(9, 0); x.lineTo(0, -R * 0.92); x.closePath(); x.fill(); x.restore();
  x.beginPath(); x.arc(cx, cy, 12, 0, Math.PI * 2); x.fillStyle = '#1e1a16'; x.fill();
  x.fillStyle = '#2a2a20'; x.font = '700 30px "Josefin Sans", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('FIRE DANGER TODAY', cx, 284);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

// ================================================================== OLD DOCK + ROWBOAT (Mirror Lake south shore)
export function buildDock(ctx) {
  const P = POI.dock, rng = ctx.rng;
  const ang = Math.atan2(LAKE.x - P.x, LAKE.z - P.z); // +z points out over the water
  const f = frameAt(P.x, P.z, ang, 0);
  const deckY = LAKE.level + 0.72, L = 10, Wd = 1.7;
  // start the deck a couple of metres inland, where the bank is about deck height
  let z0 = -4;
  for (let z = -6; z < 2; z += 0.25) { const p = f.toWorld(0, 0, z); if (heightAt(p.x, p.z) < deckY - 0.12) { z0 = z - 0.6; break; } }
  POI.dock.z0 = z0;
  const b = new GeoBuilder();
  const plankC = (i) => C('#7a6248').multiplyScalar(0.72 + ((i * 37) % 11) * 0.03);
  const missing = new Set([9, 14, 15, 22]);
  let i = 0;
  const lakeBed = (x, z) => { const p = f.toWorld(x, 0, z); return Math.min(heightAt(p.x, p.z), LAKE.level); };
  for (let z = z0; z < z0 + L; z += 0.24, i++) {
    if (missing.has(i)) continue;
    const sag = Math.max(0, z - z0 - 6) * -0.025;
    const y = deckY + sag + ((i * 13) % 5) * 0.004;
    b.boxAt(Wd, 0.05, 0.22, 0, y, z, plankC(i), ((i * 7) % 5 - 2) * 0.008, 0, ((i * 3) % 5 - 2) * 0.006, f.m);
    for (const x of [-0.7, 0.7]) b.boxAt(0.018, 0.006, 0.018, x, y + 0.027, z, C('#3a2a22'), 0, 0, 0, f.m); // nail heads
  }
  // the broken plank hanging into the water through the gap
  { const z = z0 + 14 * 0.24; slab(b, f.toWorld(0.72, deckY - 0.02, z), f.toWorld(-0.35, LAKE.level - 0.15, z + 0.12), 0.22, 0.05, plankC(14)); }
  // stringers, cap beams on each pair of pilings, X-bracing under the deck
  for (const x of [-0.7, 0.7]) b.boxAt(0.12, 0.16, L, x, deckY - 0.1, z0 + L / 2, PAL.plankDark, 0, 0, 0, f.m);
  for (let z = z0 + 1.5; z < z0 + L; z += 2.6) {
    const gyL = lakeBed(-0.8, z) - 1.5, gyR = lakeBed(0.8, z) - 1.5;
    for (const [x, gy] of [[-0.8, gyL], [0.8, gyR]]) b.cylAt(0.11, 0.13, deckY + 0.3 - gy, 7, x, (deckY + 0.3 + gy) / 2, z, (lx, ly, lz, v) => (v.y < LAKE.level + 0.12 ? C('#3e3a2e') : PAL.log2), 0, 0, 0, f.m);
    b.boxAt(1.9, 0.14, 0.16, 0, deckY - 0.24, z, PAL.plankDark, 0, 0, 0, f.m);
    const lo = Math.max(Math.min(gyL, gyR) + 1.5, LAKE.level - 0.9);
    if (lo < deckY - 0.5) for (const s of [-1, 1]) slab(b, f.toWorld(-0.8 * s, deckY - 0.3, z + 0.13), f.toWorld(0.8 * s, lo, z + 0.13), 0.12, 0.04, tone(PAL.plankDark, 0.85));
  }
  // shore abutment: a crib of logs under the landward end, set into the bank, with stones around it
  {
    const ga = groundY(f, 0, z0 + 0.1), gap = deckY - 0.18 - ga;
    const n = Math.max(1, Math.ceil(gap / 0.22));
    for (let k = 0; k < n; k++) {
      const y = Math.min(deckY - 0.18 - 0.11, ga + 0.05 + k * 0.22);
      b.addGeometry(new THREE.CylinderGeometry(0.12, 0.12, 2.3, 8), new THREE.Matrix4().compose(f.toWorld(0, y, z0 + 0.15 - k * 0.02), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ang, Math.PI / 2, 'YXZ')), V(1, 1, 1)), tone(PAL.log2, 0.8 + k * 0.08));
    }
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const p = f.toWorld(s * (1.35 + rng() * 0.3), 0, z0 - 0.2 + k * 0.45); stone(b, rng, p.x, p.z, 0.2 + rng() * 0.12, tone(PAL.stone, 0.65 + rng() * 0.25)); }
  }
  // mooring post with the frayed rope end, an iron cleat on the deck
  b.cylAt(0.09, 0.1, 0.9 + 1.4, 7, 0.75, deckY + 0.4 - 0.7, z0 + L - 0.3, PAL.log2, 0, 0, 0, f.m);
  b.beam(f.toWorld(0.75, deckY + 0.7, z0 + L - 0.3), f.toWorld(1.1, LAKE.level + 0.05, z0 + L + 0.4), 0.025, PAL.rope);
  for (let k = 0; k < 3; k++) b.boxAt(0.12, 0.014, 0.12, 0.75, deckY + 0.6 + k * 0.03, z0 + L - 0.3, PAL.rope, k * 0.5, 0, 0, f.m);
  b.boxAt(0.24, 0.04, 0.05, -0.55, deckY + 0.05, z0 + L - 0.8, PAL.iron, 0, 0, 0, f.m);
  b.boxAt(0.05, 0.06, 0.05, -0.55, deckY + 0.04, z0 + L - 0.8, PAL.iron, 0, 0, 0, f.m);
  // stones along the waterline and reeds/cattails in the shallows on either side of the dock
  let reeds = 0;
  for (let k = 0; k < 160 && reeds < 16; k++) {
    const r = 2.5 + rng() * 12, a = ang + Math.PI + (rng() - 0.5) * 3.6;
    const x = P.x + Math.sin(a) * r * -1, z = P.z + Math.cos(a) * r * -1;
    const lx = (x - f.x) * Math.cos(ang) - (z - f.z) * Math.sin(ang), lz = (x - f.x) * Math.sin(ang) + (z - f.z) * Math.cos(ang);
    if (Math.abs(lx) < 1.6 && lz > z0 - 2 && lz < z0 + L + 1) continue;
    const h = heightAt(x, z);
    if (h < LAKE.level - 0.4 || h > LAKE.level + 0.12 || !offTrail(x, z, 0.5)) continue;
    reeds++;
    const n = 7 + Math.floor(rng() * 8);
    for (let j = 0; j < n; j++) {
      const ox = x + (rng() - 0.5) * 0.7, oz = z + (rng() - 0.5) * 0.7, hh = 0.9 + rng() * 0.8, la = rng() * 6.28, lean = 0.05 + rng() * 0.15;
      const base = V(ox, heightAt(ox, oz) - 0.05, oz), mid = base.clone().add(V(Math.cos(la) * lean * 0.4, hh * 0.55, Math.sin(la) * lean * 0.4)), top = base.clone().add(V(Math.cos(la) * lean, hh, Math.sin(la) * lean));
      const col = mix(C('#5e6e34'), C('#a49a5e'), rng());
      slab(b, base, mid, 0.025, 0.01, col, rng() * 3);
      slab(b, mid, top, 0.018, 0.008, col, rng() * 3);
      if (j % 3 === 0) b.addGeometry(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 6), new THREE.Matrix4().compose(top.clone().add(V(0, 0.02, 0)), new THREE.Quaternion().setFromUnitVectors(UP, top.clone().sub(mid).normalize()), V(1, 1, 1)), C('#5a3a24'));
    }
  }
  for (let k = 0; k < 10; k++) { const p = f.toWorld((rng() < 0.5 ? -1 : 1) * (2 + rng() * 5), 0, z0 + 0.5 + rng() * 3); const h = heightAt(p.x, p.z); if (h > LAKE.level - 0.5 && h < LAKE.level + 0.6) stone(b, rng, p.x, p.z, 0.15 + rng() * 0.2, tone(PAL.stone, 0.55 + rng() * 0.3)); }
  ctx.addMesh(b);

  // ---- overturned rowboat on the bank beside the dock: a lofted lapstrake hull, keel up, resting on its gunwales
  const bp = f.toWorld(-3.4, 0, z0 - 0.6);
  const bf = settleFrame(bp.x, bp.z, ang + 0.35, 0.65, 1.75, { sink: 0.03 });
  const hull = new GeoBuilder();
  const flip = new THREE.Matrix4().makeRotationZ(Math.PI).premultiply(new THREE.Matrix4().makeTranslation(0, 0.56, 0)).premultiply(bf.m);
  buildHull(hull, flip, { len: 3.5, beam: 1.3, depth: 0.5, paint: C('#4a6a7a'), wood: C('#8a7258'), trim: C('#e0d8c4') });
  // oars beside it, one half under the hull
  for (const [x0, z0o, x1, z1o] of [[0.95, -0.4, 1.15, 1.9], [-0.2, -1.2, -1.2, 0.6]]) {
    const a = bf.toWorld(x0, 0, z0o), c = bf.toWorld(x1, 0, z1o); a.y = heightAt(a.x, a.z) + 0.03; c.y = heightAt(c.x, c.z) + 0.03;
    limb(hull, a, a.clone().lerp(c, 0.7), 0.025, 0.022, C('#9a8466'), 6);
    slab(hull, a.clone().lerp(c, 0.68), c, 0.15, 0.02, C('#8a7458'));
  }
  const cn = bf.toWorld(0.95, 0, 1.6); // rusted bailing can
  hull.addGeometry(new THREE.CylinderGeometry(0.07, 0.07, 0.14, 8, 1, true), mat4(cn.x, heightAt(cn.x, cn.z) + 0.06, cn.z, 1.1, 1, 1, 1, Math.PI / 2), PAL.rust);
  ctx.addMesh(hull);
  ctx.box(bf, 0, 0, 0.66, 1.78, 0, -1, 0.65, { walk: false });
  // walkable deck over the water, railings-free; posts block only at the far end
  const mid = f.toWorld(0, 0, z0 + L / 2);
  ctx.colliders.addBox(mid.x, mid.z, Wd / 2, L / 2, ang, -3, deckY + 0.03, { id: 'dock' });
  const pst = f.toWorld(0.75, 0, z0 + L - 0.3);
  ctx.colliders.addCircle(pst.x, pst.z, 0.12, deckY - 1, deckY + 0.9);
  ctx.interact('dock', f.toWorld(0, deckY + 1.0, z0 + 1.5), { label: 'Look at the dock', radius: 2.6, report: true, alsoE: true, size: 0.3 });
  ctx.interact('skip_stone', f.toWorld(0, deckY + 0.6, z0 + L - 0.9), { label: 'Skip a stone', radius: 2.2 });
  // an old fishing rod left lying along the deck edge near the end, cork grip and reel, line wound round the post
  {
    const rb = new GeoBuilder(), y = deckY + 0.035;
    const r0 = f.toWorld(-0.62, y, z0 + L - 3.1), r1 = f.toWorld(-0.5, y + 0.02, z0 + L - 0.75);
    limb(rb, r0, r0.clone().lerp(r1, 0.16), 0.016, 0.014, C('#b89a6a'), 6); // cork grip
    limb(rb, r0.clone().lerp(r1, 0.16), r1, 0.009, 0.004, C('#5a4030'), 5); // cane
    const reel = r0.clone().lerp(r1, 0.2); reel.y += 0.035;
    rb.addGeometry(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 10), mat4(reel.x, reel.y, reel.z, ang, 1, 1, 1, 0, Math.PI / 2), C('#6a6a62'));
    const tin = f.toWorld(-0.35, y + 0.03, z0 + L - 2.5); // a rusted tackle tin
    rb.addGeometry(new THREE.BoxGeometry(0.18, 0.06, 0.1), mat4(tin.x, tin.y, tin.z, ang + 0.3), PAL.rust);
    ctx.addMesh(rb);
  }
  ctx.interact('fish', f.toWorld(-0.55, deckY + 0.25, z0 + L - 1.8), { label: 'Fish off the end of the dock', radius: 2.0, size: 0.15 });
  const pz = f.toWorld(-1.4, 0, z0 - 0.2);
  lilyStone(ctx, 3, { x: pz.x, z: pz.z }, ang);
}

// An upright open boat lofted from cross-sections (+z bow, keel at y ~ 0, gunwale at y ~ depth), placed by m.
function buildHull(b, m, { len, beam, depth, paint, wood, trim }) {
  const NS = 16, NJ = 10;
  const half = (t) => (beam / 2) * (t < 0.5 ? 0.78 + 0.22 * Math.sin((t / 0.5) * Math.PI / 2) : Math.pow(Math.cos(((t - 0.5) / 0.5) * Math.PI / 2), 0.75));
  const keel = (t) => 0.05 * ((t - 0.45) * 2) ** 2;
  const sheer = (t) => depth + 0.1 * t * t + 0.03 * (1 - t);
  const pt = (t, j, inset = 0) => {
    const ph = -Math.PI / 2 + (j / NJ) * Math.PI, w = Math.max(0.005, half(t) - inset), k = keel(t) + inset;
    const y = k + (sheer(t) - k) * (1 - Math.pow(Math.cos(ph), 0.55));
    return V(w * Math.sin(ph), y, -len / 2 + t * len).applyMatrix4(m);
  };
  for (let s = 0; s < NS; s++) {
    const t0 = s / NS, t1 = (s + 1) / NS;
    for (let j = 0; j < NJ; j++) {
      const strake = Math.min(j, NJ - 1 - j);
      const col = (strake === 0 ? trim : paint).clone().multiplyScalar(0.82 + (strake % 2) * 0.12 + ((s * 7 + j * 3) % 5) * 0.015);
      quad2(b, pt(t0, j), pt(t1, j), pt(t1, j + 1), pt(t0, j + 1), col);
      quad2(b, pt(t0, j, 0.03), pt(t0, j + 1, 0.03), pt(t1, j + 1, 0.03), pt(t1, j, 0.03), wood);
    }
    for (const j of [0, NJ]) quad2(b, pt(t0, j), pt(t1, j), pt(t1, j, 0.03), pt(t0, j, 0.03), trim); // gunwale caps
  }
  // transom (stern board) and keel strip
  const c0 = V(0, (keel(0) + sheer(0)) / 2, -len / 2).applyMatrix4(m);
  for (let j = 0; j < NJ; j++) tri2(b, c0, pt(0, j), pt(0, j + 1), wood);
  { const a = pt(0.0, NJ / 2), c = pt(1.0, NJ / 2); slab(b, a, c, 0.07, 0.07, trim); }
  // thwarts (seats) inside
  for (const t of [0.3, 0.62]) slab(b, pt(t, 1, 0.04), pt(t, NJ - 1, 0.04), 0.22, 0.03, wood);
}

// ================================================================== HUNTING STAND (station trail, day 3)
export function buildBlind(ctx) {
  const P = POI.blind, rng = ctx.rng;
  const f = facing(P, 118, -158);
  const b = new GeoBuilder();
  const H = 3.6, W = (x, y, z) => f.toWorld(x, y, z);
  const pole = (lx, lz) => { const p = W(lx, 0, lz); return V(p.x, heightAt(p.x, p.z) - 0.3, p.z); };
  // legs: peeled poles splayed out, standing in the ground
  const legTop = (x, z) => W(x, H + 1.12, z);
  const corners = [[-0.9, -0.9], [0.9, -0.9], [0.9, 0.9], [-0.9, 0.9]];
  const legs = corners.map(([x, z]) => ({ foot: pole(x * 1.18, z * 1.18), top: legTop(x, z) }));
  const legAt = (k, y) => { const { foot, top } = legs[k], t = (f.y + y - foot.y) / (top.y - foot.y); return foot.clone().lerp(top, t); };
  for (const l of legs) limb(b, l.foot, l.top, 0.15, 0.12, (lx, ly, lz, v) => mix(PAL.log2, C('#8a7a64'), wn(v.x, v.y, v.z) * 0.6), 7);
  // X-bracing on every side, two tiers, plus a horizontal girt
  for (let k = 0; k < 4; k++) {
    const k2 = (k + 1) % 4;
    for (const [y0, y1] of [[0.35, 1.9], [1.9, H - 0.25]]) {
      slab(b, legAt(k, y0), legAt(k2, y1), 0.09, 0.03, tone(PAL.plankDark, 0.9 + rng() * 0.15), Math.PI / 2);
      slab(b, legAt(k2, y0), legAt(k, y1), 0.09, 0.03, tone(PAL.plankDark, 0.85 + rng() * 0.15), Math.PI / 2);
    }
    slab(b, legAt(k, 1.9), legAt(k2, 1.9), 0.1, 0.04, PAL.plankDark, Math.PI / 2);
  }
  // platform: joists, floor boards
  for (const x of [-0.75, 0, 0.75]) b.boxAt(0.08, 0.12, 2.1, x, H - 0.09, 0, PAL.plankDark, 0, 0, 0, f.m);
  for (let k = 0; k < 9; k++) b.boxAt(2.05, 0.05, 0.2, 0, H, -0.86 + k * 0.215, tone(PAL.plank, 0.82 + (k % 3) * 0.06), 0, 0, (rng() - 0.5) * 0.01, f.m);
  // walls of vertical boards with gaps, a shooting rail on top, a gap at the front for the ladder
  const wall = (x0, z0, x1, z1, skip) => {
    const n = 11;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      if (skip && skip(x, z)) continue;
      const h = 0.78 - (i * 37 % 5) * 0.01;
      b.boxAt(Math.abs(x1 - x0) > 0.1 ? 0.15 : 0.025, h, Math.abs(z1 - z0) > 0.1 ? 0.15 : 0.025, x, H + 0.02 + h / 2, z, tone(PAL.plankDark, 0.85 + ((i * 7) % 4) * 0.06), 0, 0, 0, f.m);
    }
    slab(b, W(x0, H + 0.82, z0), W(x1, H + 0.82, z1), 0.12, 0.04, PAL.plank);
  };
  wall(-0.98, -0.98, 0.98, -0.98); wall(-0.98, -0.98, -0.98, 0.98); wall(0.98, -0.98, 0.98, 0.98);
  wall(-0.98, 0.98, 0.98, 0.98, (x) => Math.abs(x) < 0.32);
  // burlap tacked around the outside, frayed and torn at the bottom
  const burlap = C('#7a6c4a');
  for (const [x0, z0, x1, z1, nx, nz] of [[-1.0, -1.02, 1.0, -1.02, 0, -1], [-1.02, -1.0, -1.02, 1.0, -1, 0], [1.02, -1.0, 1.02, 1.0, 1, 0]]) {
    for (let i = 0; i < 8; i++) {
      const t0 = i / 8, t1 = (i + 1) / 8, drop = 0.55 + ((i * 53) % 7) * 0.05;
      const a = W(x0 + (x1 - x0) * t0, H + 0.78, z0 + (z1 - z0) * t0), c = W(x0 + (x1 - x0) * t1, H + 0.78, z0 + (z1 - z0) * t1);
      const sag = W(nx * 0.03, 0, nz * 0.03).sub(W(0, 0, 0));
      quad2(b, a, c, c.clone().add(V(0, -drop, 0)).add(sag), a.clone().add(V(0, -drop - 0.06, 0)).add(sag), tone(burlap, 0.85 + ((i * 3) % 4) * 0.06));
    }
  }
  // corner posts carrying a corrugated tin roof, rusting; the roof clears a standing head (eye 1.68 m + bob)
  const RH = 2.2;
  for (const [x, z] of corners) b.boxAt(0.07, RH - 0.81, 0.07, x * 1.04, H + (RH + 0.75) / 2, z * 1.04, PAL.plankDark, 0, 0, 0, f.m);
  for (let k = 0; k < 16; k++) {
    const x = -1.2 + (k + 0.5) * 0.15;
    b.boxAt(0.08, 0.02, 2.5, x, H + RH + (k % 2) * 0.025, 0, (lx, ly, lz, v) => mix(C('#7a7a72'), C('#7a4a30'), wn2(v.x * 1.5, v.y, v.z * 1.5) * 1.3 - 0.2), 0, 0.12, 0, f.m);
  }
  // inside: folding stool, thermos, a tin can on the rail; hoist rope and bucket hanging on the side
  b.boxAt(0.36, 0.03, 0.32, 0.25, H + 0.42, -0.4, PAL.rust, 0, 0, 0, f.m);
  for (const s of [-1, 1]) slab(b, W(0.25 + s * 0.15, H + 0.02, -0.55), W(0.25 - s * 0.15, H + 0.42, -0.25), 0.025, 0.025, PAL.iron);
  b.cylAt(0.045, 0.045, 0.28, 8, -0.55, H + 0.17, -0.6, C('#3a5a3a'), 0, 0, 0, f.m);
  b.cylAt(0.035, 0.035, 0.1, 8, 0.6, H + 0.89, -0.98, PAL.rust, 0, 0, 0, f.m);
  { const top = W(1.05, H + 0.7, -0.4), bot = W(1.12, 1.0, -0.4); bot.y = Math.max(bot.y, heightAt(bot.x, bot.z) + 0.4); limb(b, top, bot.clone().add(V(0, 0.22, 0)), 0.01, 0.01, PAL.rope, 3); b.addGeometry(new THREE.CylinderGeometry(0.13, 0.1, 0.22, 10, 1, true), mat4(bot.x, bot.y + 0.1, bot.z), PAL.rust); }
  // ladder on the trail side (+z), its feet in the ground
  {
    const fl = [-0.25, 0.25].map((x) => { const p = W(x, 0, 1.95); return V(p.x, heightAt(p.x, p.z) - 0.15, p.z); });
    const tl = [-0.25, 0.25].map((x) => W(x, H + 0.6, 1.02));
    for (let s = 0; s < 2; s++) limb(b, fl[s], tl[s], 0.07, 0.06, PAL.log2, 6);
    for (let k = 1; k < 12; k++) { const t = k / 12; limb(b, fl[0].clone().lerp(tl[0], t), fl[1].clone().lerp(tl[1], t), 0.04, 0.04, tone(PAL.plankDark, 0.9 + (k % 3) * 0.06), 5); }
  }
  // salt lick on a stump out in front of the stand, the block worn into a saddle
  {
    const sp = W(0.6, 0, -6.5), sg = heightAt(sp.x, sp.z);
    b.addGeometry(barkify(new THREE.CylinderGeometry(0.28, 0.34, 0.75, 10), 0.06, 7), mat4(sp.x, sg + 0.12, sp.z), PAL.log2);
    b.cylAt(0.27, 0.27, 0.02, 10, sp.x, sg + 0.5, sp.z, PAL.logEnd);
    b.addGeometry(new THREE.BoxGeometry(0.28, 0.12, 0.28), mat4(sp.x, sg + 0.57, sp.z, 0.4), C('#d8d0c4'));
    b.addGeometry(new THREE.BoxGeometry(0.16, 0.05, 0.3), mat4(sp.x, sg + 0.64, sp.z, 0.4), C('#c8beae'));
    ctx.colliders.addCircle(sp.x, sp.z, 0.32);
  }
  ctx.addMesh(b);
  for (const l of legs) ctx.colliders.addCircle(l.foot.x, l.foot.z, 0.15);
  // the platform floor and walls (walkable from up there)
  ctx.box(f, 0, 0, 1.0, 1.0, 0, H - 0.4, H + 0.03, { id: 'blindFloor' });
  for (const s of [-1, 1]) { ctx.box(f, 0, -0.98, 1.0, 0.04, 0, H, H + 0.8, { walk: false }); ctx.box(f, s * 0.98, 0, 0.04, 1.0, 0, H, H + 0.8, { walk: false }); }
  ctx.box(f, -0.65, 0.98, 0.35, 0.04, 0, H, H + 0.8, { walk: false });
  ctx.box(f, 0.65, 0.98, 0.35, 0.04, 0, H, H + 0.8, { walk: false });
  const up = { x: W(0, 0, 0.35).x, z: W(0, 0, 0.35).z, y: f.y + H + 0.03, yaw: f.rot };
  const down = { x: W(0, 0, 2.6).x, z: W(0, 0, 2.6).z, yaw: f.rot + Math.PI };
  POI.blind.up = up; POI.blind.down = down;
  ctx.interact('blind_up', W(0, 1.4, 1.75), { label: 'Climb the ladder', radius: 1.8 });
  ctx.interact('blind_down', W(0, H + 0.5, 0.95), { label: 'Climb down', radius: 1.2 });
}

// ================================================================== BEAVER DAM (Kestrel Creek, day 3)
// A real dam across the channel: a mud-and-stick bank from bed to crest, sticks laid across the flow, the downstream
// face bristling; the lodge dug into the bank with its feed pile in the water; pencil-point stumps, a half-gnawed
// aspen still standing and one they dropped toward the water.
export function buildBeaverDam(ctx) {
  const rng = ctx.rng;
  const Wd = buildWorld(), c = Wd.creeks[0];
  let bi = 0, bd = 1e9;
  c.line.forEach(([x, z], i) => { const d = Math.hypot(x - POI.beaver.x, z - POI.beaver.z); if (d < bd) { bd = d; bi = i; } });
  const [cx, cz] = c.line[bi], [nx, nz] = c.line[Math.min(c.line.length - 1, bi + 1)];
  const along = Math.atan2(nx - cx, nz - cz);
  const surf = c.bed[bi] + 0.55;
  const f = frameAt(cx, cz, along, surf); // y = 0 is the water surface, +z downstream, x across
  const G = (x, z) => groundY(f, x, z);
  const b = new GeoBuilder();
  const mud = C('#4a3c2c'), mudW = C('#3a2e22');
  const stick = (i) => (i % 4 === 0 ? C('#b8a882') : i % 3 ? C('#6a5440') : C('#8a7458')).clone().multiplyScalar(0.75 + ((i * 17) % 7) * 0.05);
  // banks: walk out from the middle until the ground clears the crest
  const crest = 0.22;
  // from the water's edge, carry the dam a little way into each bank (until the bank reaches the crest, at most 1.2 m)
  let uL = -0.5, uR = 0.5;
  while (uL > -7 && G(uL, 0) < 0) uL -= 0.2;
  while (uR < 7 && G(uR, 0) < 0) uR += 0.2;
  for (let k = 0; k < 6 && G(uL, 0) < crest; k++) uL -= 0.2;
  for (let k = 0; k < 6 && G(uR, 0) < crest; k++) uR += 0.2;
  uL -= 0.3; uR += 0.3;
  const zc = (u) => -0.35 * (1 - ((2 * (u - uL)) / (uR - uL) - 1) ** 2); // bowed upstream
  const sec = (u) => { // upstream toe, crest up, crest down, downstream toe: [z, y]
    const z = zc(u);
    const top = crest;
    return [[z - 1.7, G(u, z - 1.7) - 0.2], [z - 0.45, top], [z + 0.3, top - 0.05], [z + 1.25, G(u, z + 1.25) - 0.2]];
  };
  const NU = 28;
  const us = Array.from({ length: NU + 1 }, (_, i) => uL + ((uR - uL) * i) / NU);
  const secs = us.map(sec);
  for (let i = 0; i < NU; i++) for (let j = 0; j < 3; j++) {
    const a = secs[i][j], c2 = secs[i][j + 1], d = secs[i + 1][j + 1], e = secs[i + 1][j];
    const col = (j === 1 ? mud : mudW).clone().multiplyScalar(0.85 + ((i * 7 + j) % 5) * 0.05);
    b.quad(f.toWorld(us[i], a[1], a[0]), f.toWorld(us[i], c2[1], c2[0]), f.toWorld(us[i + 1], d[1], d[0]), f.toWorld(us[i + 1], e[1], e[0]), col);
  }
  const surfPt = (u, s) => { // point on the dam surface: s 0 = upstream toe .. 1 = downstream toe
    const q = sec(u), k = s * 3, j = Math.min(2, Math.floor(k)), t = k - j;
    return [q[j][0] + (q[j + 1][0] - q[j][0]) * t, q[j][1] + (q[j + 1][1] - q[j][1]) * t];
  };
  for (let i = 0; i < 260; i++) {
    const u = uL + 0.4 + rng() * (uR - uL - 0.8), s = 0.25 + rng() * 0.7;
    const [z, y] = surfPt(u, s);
    if (G(u, z) > y - 0.1) continue; // the bank: no sticks strewn up the grass
    const a = f.toWorld(u, y + 0.03, z);
    const yaw = (rng() - 0.5) * 1.0 + (s > 0.7 ? (rng() - 0.5) * 1.5 : 0), ln = 0.5 + rng() * 1.3;
    const d = f.toWorld(Math.cos(yaw) * ln, (s > 0.66 ? -0.25 : 0.05) * ln * rng(), Math.sin(yaw) * ln).sub(f.toWorld(0, 0, 0));
    limb(b, a.clone().addScaledVector(d, -0.5), a.clone().addScaledVector(d, 0.5), 0.025 + rng() * 0.03, 0.02 + rng() * 0.015, stick(i), 5);
  }
  // sticks bristling out of the downstream face, pointing down the flow
  for (let i = 0; i < 40; i++) {
    const u = uL + 0.6 + rng() * (uR - uL - 1.2), [z, y] = surfPt(u, 0.72 + rng() * 0.15);
    if (G(u, z) > y - 0.1) continue;
    const a = f.toWorld(u, y, z), e = f.toWorld(u + (rng() - 0.5) * 0.4, y - 0.2 - rng() * 0.3, z + 0.4 + rng() * 0.6);
    limb(b, a, e, 0.03, 0.015, stick(i + 3), 4);
  }
  // foam where the water spills over the downstream face
  for (let i = 0; i < 16; i++) {
    const u = uL + 0.5 + rng() * (uR - uL - 1.0), z = zc(u) + 1.1 + rng() * 1.4;
    if (G(u, z) > -0.05) continue;
    const p = f.toWorld(u, 0.02, z);
    b.addGeometry(blobGeometry(0.06 + rng() * 0.07, 0, rng, 0.35, 0.12), mat4(p.x, p.y - 0.01, p.z, rng() * 3, 1.6, 1, 1), C('#c4d2d0'));
  }
  // ---- the lodge, dug into the gentler bank with its foot in the water
  const sgn = G(uR + 1.2, 2.4) < G(uL - 1.2, 2.4) ? 1 : -1;
  const lx = sgn > 0 ? uR - 0.2 : uL + 0.2, lz = 2.6;
  let lodgeY = 1e9;
  for (let k = 0; k < 14; k++) { const a = (k / 14) * 6.28; lodgeY = Math.min(lodgeY, G(lx + Math.cos(a) * 1.6, lz + Math.sin(a) * 1.4)); }
  lodgeY = Math.max(lodgeY, -0.45);
  const LC = f.toWorld(lx, lodgeY - 0.15, lz), LS = V(1.9, 1.45, 1.7);
  {
    const dome = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    const p = dome.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.08 * Math.sin(x * 5 + z * 3) + 0.06 * Math.sin(z * 7 - y * 4); p.setXYZ(i, x * k, y * k, z * k); }
    dome.computeVertexNormals();
    b.addGeometry(dome, mat4(LC.x, LC.y, LC.z, along, LS.x, LS.y, LS.z), (lx2, ly, lz2, v) => mix(mudW, mud, wn(v.x, v.y, v.z)));
    dome.dispose();
  }
  for (let i = 0; i < 260; i++) {
    const th = rng() * 6.28, ph = Math.acos(Math.sqrt(rng())) * 0.95; // denser near the top
    const n = V(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th));
    const p = LC.clone().add(V(n.x * LS.x, n.y * LS.y, n.z * LS.z).multiplyScalar(1.0));
    if (p.y < heightAt(p.x, p.z) - 0.05 && p.y < f.y - 0.05) continue;
    // laid mostly down the slope of the dome, some around it
    let down = V(-n.x * n.y, 1 - n.y * n.y, -n.z * n.y);
    down = down.lengthSq() < 1e-4 ? V(1, 0, 0) : down.normalize().negate();
    const around = new THREE.Vector3().crossVectors(n, down).normalize();
    const d = down.multiplyScalar(0.8 + rng() * 0.2).addScaledVector(around, (rng() - 0.5) * 0.9).normalize().multiplyScalar(0.3 + rng() * 0.45);
    limb(b, p.clone().addScaledVector(d, -0.5).addScaledVector(n, -0.04), p.clone().addScaledVector(d, 0.5).addScaledVector(n, -0.04), 0.025 + rng() * 0.02, 0.018, stick(i + 11), 4);
  }
  // feed pile: leafy cut branches sunk in the water in front of the lodge
  {
    const fp = f.toWorld(lx - sgn * 1.9, 0, lz + 0.4);
    b.addGeometry(blobGeometry(0.6, 1, rng, 0.3, 0.3), mat4(fp.x, f.y - 0.14, fp.z, rng() * 3, 1.2, 1, 0.9), C('#34401e'));
    for (let i = 0; i < 18; i++) { const a = rng() * 6.28, s = V(fp.x + Math.cos(a) * 0.5, f.y - 0.3, fp.z + Math.sin(a) * 0.5); limb(b, s, s.clone().add(V(Math.cos(a) * 0.8, 0.25 + rng() * 0.45, Math.sin(a) * 0.8)), 0.025, 0.012, stick(i), 4); }
    for (let i = 0; i < 5; i++) { const a = rng() * 6.28; b.addGeometry(blobGeometry(0.14, 0, rng, 0.3, 0.6), mat4(fp.x + Math.cos(a) * 0.7, f.y + 0.06, fp.z + Math.sin(a) * 0.7), C('#6a7a34')); }
  }
  // mud slide from the bank into the water beside the lodge
  {
    const db = new GeoBuilder(), pts = [];
    for (let k = 0; k <= 8; k++) { const p = f.toWorld(lx + sgn * (2.6 - k * 0.42), 0, lz - 1.9 + k * 0.08); pts.push([p.x, p.z]); }
    decalStrip(db, pts, 0.75, C('#3e3226'));
    decal(ctx, db);
  }
  // ---- pencil-point stumps with chips, a half-gnawed aspen standing, one felled toward the water
  const aspen = C('#d8d4c4'), aspenD = C('#4a4640'), pale = C('#d8c49a');
  const bankX = (s, extra) => (s > 0 ? uR : uL) + s * extra;
  const pencil = (x, z, r) => {
    const p = f.toWorld(x, 0, z), gy = heightAt(p.x, p.z);
    b.cylAt(r, r * 1.15, 0.45, 8, p.x, gy + 0.1, p.z, aspen);
    b.addGeometry(new THREE.ConeGeometry(r, 0.26, 8), mat4(p.x, gy + 0.45, p.z, rng() * 3), pale);
    for (let i = 0; i < 12; i++) { const a = rng() * 6.28, rr = 0.25 + rng() * 0.6, x2 = p.x + Math.cos(a) * rr, z2 = p.z + Math.sin(a) * rr; b.addGeometry(new THREE.BoxGeometry(0.05, 0.012, 0.03), mat4(x2, heightAt(x2, z2) + 0.005, z2, a), pale); }
  };
  pencil(bankX(-sgn, 1.6), -2.2, 0.13); pencil(bankX(sgn, 2.6), -2.0, 0.15); pencil(bankX(-sgn, 2.8), 3.4, 0.11); pencil(bankX(sgn, 3.6), 5.8, 0.12);
  {
    const p = f.toWorld(bankX(-sgn, 3.4), 0, -4.2), gy = heightAt(p.x, p.z);
    b.cylAt(0.16, 0.19, 0.6, 9, p.x, gy + 0.05, p.z, aspen);
    b.addGeometry(new THREE.CylinderGeometry(0.055, 0.16, 0.14, 9), mat4(p.x, gy + 0.42, p.z), pale);
    b.addGeometry(new THREE.CylinderGeometry(0.16, 0.055, 0.14, 9), mat4(p.x, gy + 0.56, p.z), pale);
    const g2 = new THREE.CylinderGeometry(0.1, 0.16, 6.2, 9);
    b.addGeometry(g2, mat4(p.x, gy + 0.63 + 3.1, p.z), (lx2, ly, lz2) => (Math.sin(ly * 9 + lx2 * 30) > 0.85 ? aspenD : aspen));
    g2.dispose();
    for (const [dx, dy, dz, r] of [[0.4, 6.6, 0.1, 1.1], [-0.5, 6.2, -0.3, 0.95], [0.1, 7.4, 0.2, 0.9]]) b.addGeometry(blobGeometry(r, 1, rng, 0.3, 0.8), mat4(p.x + dx, gy + dy, p.z + dz), C('#9aa040'));
    for (let i = 0; i < 16; i++) { const a = rng() * 6.28, rr = 0.25 + rng() * 0.6, x2 = p.x + Math.cos(a) * rr, z2 = p.z + Math.sin(a) * rr; b.addGeometry(new THREE.BoxGeometry(0.05, 0.012, 0.03), mat4(x2, heightAt(x2, z2) + 0.005, z2, a), pale); }
    ctx.colliders.addCircle(p.x, p.z, 0.2);
  }
  {
    const s0 = f.toWorld(bankX(sgn, 3.2), 0, -3.6), sgy = heightAt(s0.x, s0.z);
    b.cylAt(0.15, 0.17, 0.3, 9, s0.x, sgy + 0.05, s0.z, aspen);
    b.addGeometry(new THREE.ConeGeometry(0.15, 0.18, 9), mat4(s0.x, sgy + 0.29, s0.z), pale);
    const e0 = f.toWorld(bankX(sgn, -0.8), 0, -2.6);
    const ey = Math.max(heightAt(e0.x, e0.z), f.y - 0.1) + 0.1, sy = heightAt(s0.x, s0.z) + 0.16;
    const a = f.toWorld(bankX(sgn, 2.7), 0, -3.4); a.y = Math.max(heightAt(a.x, a.z), f.y - 0.1) + 0.15;
    const e = V(e0.x, ey, e0.z);
    limb(b, a, e, 0.14, 0.08, (lx2, ly, lz2, v) => (wn2(v.x, v.y, v.z) > 0.75 ? aspenD : wn(v.x, v.y, v.z) > 0.62 ? pale : aspen), 9);
    b.addGeometry(new THREE.ConeGeometry(0.14, 0.2, 9), new THREE.Matrix4().compose(a.clone().addScaledVector(a.clone().sub(e).normalize(), 0.1), new THREE.Quaternion().setFromUnitVectors(UP, a.clone().sub(e).normalize()), V(1, 1, 1)), pale);
    for (let i = 0; i < 6; i++) { const t = 0.35 + i * 0.1, s = a.clone().lerp(e, t), d = V(rng() - 0.5, 0.5 + rng() * 0.5, rng() - 0.5).normalize(); limb(b, s, s.clone().addScaledVector(d, 0.4 + rng() * 0.7), 0.035, 0.015, pale, 4); }
    void sy;
  }
  ctx.addMesh(b);
  ctx.colliders.addCircle(LC.x, LC.z, 1.75, -1e9, LC.y + LS.y);
  ctx.box(f, (uL + uR) / 2, zc((uL + uR) / 2) - 0.1, (uR - uL) / 2, 0.55, 0, -2, crest);
  POI.beaver.y = f.y;
  ctx.interact('beaver', f.toWorld((uL + uR) / 2, 0.8, 0), { label: 'Look at the dam', radius: 3.0, report: true, alsoE: true, size: 0.5 });
  // Lily's stone on dry ground above the lodge
  let sp = null;
  for (let k = 0; k < 10 && !sp; k++) { const q = f.toWorld(lx + sgn * (2.0 + k * 0.3), 0, lz + 1.2); if (heightAt(q.x, q.z) > f.y + 0.15) sp = q; }
  sp ||= f.toWorld(lx + sgn * 3, 0, lz + 1.2);
  lilyStone(ctx, 4, { x: sp.x, z: sp.z }, along);
}

// ================================================================== HOLLIS HOMESTEAD (reservoir trail, day 4)
// A fieldstone chimney standing alone over its foundation, the firebox with its crane and pot, rotted joists, an iron
// bedstead and a cookstove in the weeds, the well, a walking plow, the apple tree, a fence, the fallen sign.
export function buildHomestead(ctx) {
  const P = POI.homestead, rng = ctx.rng;
  const f = facing(P, -70, 276);
  const b = new GeoBuilder();
  const W = (x, y, z) => f.toWorld(x, y, z);
  const g = (x, z) => groundY(f, x, z);
  const stoneC = (k) => PAL.stone.clone().lerp(C(['#9a8a72', '#7a7468', '#a09684', '#6e6a62'][k % 4]), 0.5).multiplyScalar(0.78 + ((k * 31) % 9) * 0.035);
  const fw = 3.4, fd = 2.8;
  // ---- foundation: fieldstones along the outline, one or two courses, a gap and a flat doorstep at the front
  let k = 0;
  for (const [x0, z0, x1, z1] of [[-fw, -fd, fw, -fd], [fw, -fd, fw, fd], [fw, fd, -fw, fd], [-fw, fd, -fw, -fd]]) {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.46);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      k++;
      if (z > fd - 0.1 && Math.abs(x) < 0.55) continue; // doorway
      if ((k * 13) % 11 === 0) continue; // a stone gone
      const w = W(x, 0, z), s = 0.25 + ((k * 7) % 5) * 0.02;
      stone(b, rng, w.x, w.z, s, stoneC(k), { sy: 0.85, sx: 1.2, sink: 0.25 });
      if ((k * 5) % 3 !== 0) stone(b, rng, w.x + (rng() - 0.5) * 0.1, w.z + (rng() - 0.5) * 0.1, s * 0.85, stoneC(k + 2), { sy: 0.75, y: heightAt(w.x, w.z) + s * 0.55, sink: 0 });
    }
  }
  { const d = W(0, 0, fd + 0.25); stone(b, rng, d.x, d.z, 0.5, stoneC(3), { sy: 0.28, sx: 1.4, sz: 0.8, ry: f.rot, sink: 0.4 }); }
  // a rotted sill log on the back-left wall, joists across the cellar, some broken and fallen in
  const rot = C('#4a3a2c'), rotM = C('#56603a');
  { const a = W(-fw, 0, -fd + 0.3), c = W(-fw, 0, fd - 1.4); limb(b, V(a.x, heightAt(a.x, a.z) + 0.42, a.z), V(c.x, heightAt(c.x, c.z) + 0.38, c.z), 0.13, 0.12, (lx, ly, lz, v) => mix(rot, rotM, wn(v.x, v.y, v.z) - 0.2), 7); }
  for (const [x, broken] of [[-2.3, false], [-0.8, true], [0.9, false], [2.4, true]]) {
    if (broken) {
      const a = W(x, 0, -fd + 0.2), m = W(x + 0.1, 0, -0.2), c = W(x, 0, fd - 0.2), m2 = W(x - 0.1, 0, 0.5);
      slab(b, V(a.x, heightAt(a.x, a.z) + 0.3, a.z), V(m.x, heightAt(m.x, m.z) + 0.04, m.z), 0.12, 0.16, rot, Math.PI / 2);
      slab(b, V(c.x, heightAt(c.x, c.z) + 0.28, c.z), V(m2.x, heightAt(m2.x, m2.z) + 0.04, m2.z), 0.12, 0.16, tone(rot, 0.9), Math.PI / 2);
    } else {
      const a = W(x, 0, -fd + 0.2), c = W(x, 0, fd - 0.2);
      slab(b, V(a.x, heightAt(a.x, a.z) + 0.3, a.z), V(c.x, heightAt(c.x, c.z) + 0.28, c.z), 0.12, 0.16, (lx, ly, lz, v) => mix(rot, rotM, wn(v.x, v.y, v.z) * 0.8 - 0.1), Math.PI / 2);
    }
  }
  // ---- the chimney: fieldstone courses in running bond, a real firebox recess with lintel, sloped shoulders, cap
  const cz0 = -fd - 0.1, cg = g(0, cz0);
  let cMin = cg;
  for (const [x, z] of [[-0.9, -0.55], [0.9, -0.55], [0.9, 0.55], [-0.9, 0.55]]) cMin = Math.min(cMin, g(x, cz0 + z));
  const base = cMin - 0.35, top = cg + 5.6, course = 0.28;
  const wAt = (h) => (h < 1.75 ? 1.8 : h < 2.45 ? 1.8 - ((h - 1.75) / 0.7) * 0.85 : 0.95);
  const dAt = (h) => (h < 1.75 ? 1.1 : h < 2.45 ? 1.1 - ((h - 1.75) / 0.7) * 0.3 : 0.8);
  const fbW = 0.5, fbH = 0.95, fbD = 0.42; // firebox half-width, height, back-wall thickness
  let row = 0;
  for (let y = base; y < top - 0.01; y += course, row++) {
    const h = y + course / 2 - cg, w = wAt(h), d = dAt(h), last = y + course >= top - 0.01;
    const ww = last ? w + 0.14 : w, dd = last ? d + 0.12 : d;
    let x = -ww / 2;
    const offs = (row % 2) * 0.17;
    const widths = [];
    let acc = -ww / 2 + 0.2 + offs;
    widths.push(acc - x);
    while (acc < ww / 2 - 0.05) { const sw = 0.26 + ((row * 7 + widths.length * 13) % 7) * 0.035; widths.push(Math.min(sw, ww / 2 - acc)); acc += sw; }
    for (const sw of widths) {
      if (sw < 0.04) { x += sw; continue; }
      const segs = [];
      const inBox = h < fbH && h > -0.1;
      if (inBox && x < fbW && x + sw > -fbW) { // split around the firebox opening
        if (x < -fbW) segs.push([x, -fbW, dd]);
        segs.push([Math.max(x, -fbW), Math.min(x + sw, fbW), fbD]);
        if (x + sw > fbW) segs.push([fbW, x + sw, dd]);
      } else segs.push([x, x + sw, dd]);
      for (const [a, c2, depth] of segs) {
        const kk = row * 11 + Math.round(a * 10);
        const jitter = ((kk * 17) % 5 - 2) * 0.012;
        let col = stoneC(kk);
        if (Math.abs((a + c2) / 2) < 0.65 && h > fbH - 0.05 && h < fbH + 0.9) col = col.clone().lerp(C('#2a2622'), 0.45 - (h - fbH) * 0.4); // soot over the opening
        const zc2 = cz0 - dd / 2 + depth / 2 + jitter;
        b.boxAt(c2 - a - 0.02, course - 0.02, depth, (a + c2) / 2, y + course / 2, zc2, col, ((kk % 3) - 1) * 0.02, 0, ((kk % 5) - 2) * 0.01, f.m);
      }
      x += sw;
    }
  }
  const cy = (h) => cg + h;
  b.boxAt(fbW * 2 - 0.02, fbH, 0.02, 0, cy(fbH / 2), cz0 - dAt(0) / 2 + fbD + 0.012, C('#1e1a18'), 0, 0, 0, f.m); // soot-black back
  b.boxAt(fbW * 2 + 0.3, 0.16, 0.34, 0, cy(fbH + 0.02), cz0 + dAt(0) / 2 - 0.15, stoneC(5), 0, 0, 0, f.m); // lintel stone
  b.boxAt(fbW * 2, 0.05, dAt(0) - fbD, 0, cy(0.02), cz0 - dAt(0) / 2 + fbD + (dAt(0) - fbD) / 2, C('#2a2420'), 0, 0, 0, f.m); // ash in the firebox
  for (const s of [-1, 1]) slab(b, W(s * 0.9, cy(1.75) + 0.02, cz0), W(s * 0.475, cy(2.45) + 0.02, cz0), dAt(1.9) + 0.06, 0.06, stoneC(7), Math.PI / 2 * 0); // shoulders
  b.boxAt(0.5, 0.03, 0.4, 0, top + 0.02, cz0, C('#141210'), 0, 0, 0, f.m); // flue
  // hearthstone and the iron crane with a pot, the mantel beam fallen across the hearth
  { const hs = W(0, 0, cz0 + 0.95); stone(b, rng, hs.x, hs.z, 0.6, stoneC(9), { sy: 0.18, sx: 1.6, sz: 0.85, ry: f.rot, sink: 0.4 }); }
  {
    const zf = cz0 + dAt(0) / 2 - 0.15;
    b.boxAt(0.025, 0.8, 0.025, -0.4, cy(0.45), zf, PAL.iron, 0, 0, 0, f.m);
    b.boxAt(0.55, 0.025, 0.025, -0.15, cy(0.78), zf, PAL.iron, 0, 0, 0, f.m);
    slab(b, W(-0.4, cy(0.5), zf), W(-0.05, cy(0.78), zf), 0.02, 0.02, PAL.iron);
    b.boxAt(0.012, 0.22, 0.012, 0.05, cy(0.66), zf, PAL.iron, 0, 0, 0, f.m);
    lathe(b, [[0, 0], [0.12, 0.02], [0.15, 0.1], [0.14, 0.2], [0.12, 0.22], [0.13, 0.24]], new THREE.Matrix4().compose(W(0.12, cy(0.04), zf - 0.15), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.25)), V(1, 1, 1)), C('#22201e'));
    const ma = W(-0.95, cy(1.12), cz0 + dAt(0) / 2 + 0.1), mb = W(0.7, 0, cz0 + dAt(0) / 2 + 1.0); mb.y = heightAt(mb.x, mb.z) + 0.08;
    slab(b, ma, mb, 0.16, 0.12, (lx, ly, lz, v) => mix(C('#3a2a1e'), charred, wn(v.x, v.y, v.z)));
  }
  // ---- iron bedstead in the weeds (settled onto the ground)
  {
    const bp = W(1.8, 0, 0.6), bf = settleFrame(bp.x, bp.z, f.rot + 0.25, 0.5, 1.0, { sink: 0.08 });
    const B = new GeoBuilder(); const rust = (kk) => tone(PAL.rust, 0.8 + (kk % 4) * 0.08);
    const bar = (a, c2, r, kk) => limb(B, bf.toWorld(...a), bf.toWorld(...c2), r, r, rust(kk), 5);
    for (const [x, z, h] of [[-0.45, -0.95, 1.05], [0.45, -0.95, 1.05], [0.45, 0.95, 0.75], [-0.45, 0.95, 0.75]]) bar([x, -0.15, z], [x, h, z], 0.022, x > 0 ? 1 : 2);
    for (const [z, h] of [[-0.95, 1.0], [0.95, 0.7]]) {
      for (const y of [0.32, h]) bar([-0.45, y, z], [0.45, y, z], 0.016, 3);
      for (let i = 1; i < 6; i++) bar([-0.45 + i * 0.15, 0.32, z], [-0.45 + i * 0.15, h, z], 0.008, i);
    }
    for (const x of [-0.45, 0.45]) bar([x, 0.3, -0.95], [x, 0.3, 0.95], 0.018, 4);
    for (let i = 0; i < 9; i++) bar([-0.45, 0.3, -0.8 + i * 0.2], [0.45, 0.3, -0.8 + i * 0.2], 0.006, i);
    for (let i = 0; i < 4; i++) bar([-0.3 + i * 0.2, 0.3, -0.95], [-0.3 + i * 0.2, 0.3, 0.95], 0.005, i);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 9; j++) B.addGeometry(new THREE.CylinderGeometry(0.035, 0.035, 0.07, 6, 1, true), bf.m.clone().multiply(new THREE.Matrix4().makeTranslation(-0.3 + i * 0.2, 0.34, -0.8 + j * 0.2)), rust(i + j));
    ctx.addMesh(B);
    ctx.box(bf, 0, 0, 0.5, 1.0, 0, -1, 1.0, { walk: false });
  }
  // ---- cookstove settled into the weeds: firebox and oven doors, lids on the top, warming shelf, pipe stub
  {
    const sp = W(-1.9, 0, -1.3), sf = settleFrame(sp.x, sp.z, f.rot - 0.5, 0.4, 0.32, { sink: 0.06 });
    const iron = C('#2e2a26'), ironR = C('#4a3226');
    const S = (w, h, d, x, y, z, col, rx = 0, ry = 0, rz = 0) => b.box(w, h, d, new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1)).premultiply(sf.m), col);
    for (const [x, z] of [[-0.34, -0.26], [0.34, -0.26], [0.34, 0.26], [-0.34, 0.26]]) S(0.06, 0.32, 0.06, x, 0.06, z, iron);
    S(0.8, 0.5, 0.6, 0, 0.47, 0, (lx, ly, lz, v) => mix(iron, ironR, wn2(v.x, v.y, v.z)));
    S(0.84, 0.04, 0.64, 0, 0.74, 0, iron);
    for (const [x, z] of [[-0.2, -0.13], [0.2, -0.13], [-0.2, 0.13], [0.2, 0.13]]) b.addGeometry(new THREE.CylinderGeometry(0.1, 0.1, 0.015, 12), sf.m.clone().multiply(new THREE.Matrix4().makeTranslation(x, 0.765, z)), ironR);
    S(0.3, 0.26, 0.02, -0.2, 0.48, 0.305, ironR); S(0.36, 0.3, 0.02, 0.18, 0.47, 0.305, iron);
    S(0.12, 0.02, 0.03, 0.18, 0.56, 0.32, C('#8a8478'));
    S(0.84, 0.36, 0.06, 0, 0.94, -0.3, iron); S(0.84, 0.03, 0.22, 0, 1.12, -0.22, iron);
    b.addGeometry(new THREE.CylinderGeometry(0.08, 0.08, 0.25, 10, 1, true), sf.m.clone().multiply(new THREE.Matrix4().makeTranslation(0.25, 1.25, -0.22)), ironR);
    ctx.box(sf, 0, 0, 0.42, 0.34, 0, -1, 1.1, { walk: false });
  }
  // crocks, an enamel basin, bottles in the grass
  {
    const at = (x, z) => { const p = W(x, 0, z); return [p, heightAt(p.x, p.z)]; };
    let [p, y] = at(-2.4, 0.9); lathe(b, [[0, 0], [0.13, 0], [0.15, 0.08], [0.15, 0.24], [0.11, 0.32], [0.1, 0.35], [0.11, 0.36]], mat4(p.x, y - 0.03, p.z), C('#b0a080'));
    b.addGeometry(new THREE.CylinderGeometry(0.115, 0.115, 0.012, 10), mat4(p.x, y + 0.2, p.z), C('#5a4a34'));
    [p, y] = at(-1.4, 1.6); lathe(b, [[0, 0], [0.1, 0], [0.12, 0.05], [0.12, 0.2], [0.1, 0.24]], mat4(p.x, y + 0.11, p.z, 0.6, 1, 1, 1, 0, Math.PI / 2 - 0.1), C('#8a7a5e'));
    [p, y] = at(1.4, -1.9); lathe(b, [[0, 0], [0.12, 0], [0.2, 0.08], [0.22, 0.1]], mat4(p.x, y - 0.01, p.z, 0, 1, 1, 1, 0.15), PAL.enamel);
    for (const [x, z, c2, lie] of [[-0.6, -1.8, '#5a3a1a', true], [-0.4, -1.6, '#3a5a3a', false], [2.4, 1.9, '#5a3a1a', true], [0.3, 2.2, '#6a7a7a', true]]) {
      [p, y] = at(x, z);
      lathe(b, [[0, 0], [0.035, 0], [0.036, 0.15], [0.014, 0.2], [0.012, 0.25], [0.015, 0.26], [0, 0.26]], lie ? mat4(p.x, y + 0.03, p.z, rng() * 6, 1, 1, 1, 0, Math.PI / 2) : mat4(p.x, y - 0.02, p.z), C(c2), 8);
    }
  }
  // ---- the well: two courses of fieldstone in a ring, dark water, a rotten cover half off, a bucket
  {
    const wc = W(-4.7, 0, -1.2), wg = heightAt(wc.x, wc.z);
    for (let course = 0; course < 2; course++) for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.28 + course * 0.26, x = wc.x + Math.cos(a) * 0.62, z = wc.z + Math.sin(a) * 0.62;
      stone(b, rng, x, z, 0.21, stoneC(i + course * 5), { sy: 0.85, sx: 1.1, ry: -a, y: heightAt(x, z) + course * 0.24, sink: course ? 0 : 0.2 });
    }
    b.cylAt(0.5, 0.5, 0.04, 14, wc.x, wg - 0.45, wc.z, C('#141a1a'));
    b.cylAt(0.52, 0.52, 0.5, 14, wc.x, wg - 0.22, wc.z, C('#2a2620'), 0, 0, 0, undefined, true);
    const c1 = wc.clone().add(W(0, 0, 0.25).sub(W(0, 0, 0))); c1.y = 0;
    slab(b, c1.clone().add(W(-0.75, 0, 0).sub(W(0, 0, 0))).add(V(0, wg + 0.46, 0)), c1.clone().add(W(0.75, 0, 0).sub(W(0, 0, 0))).add(V(0, wg + 0.42, 0)), 0.22, 0.04, tone(PAL.plankDark, 0.8));
    slab(b, c1.clone().add(W(-0.6, 0, -0.26).sub(W(0, 0, 0))).add(V(0, wg + 0.45, 0)), c1.clone().add(W(0.3, 0, -0.5).sub(W(0, 0, 0))).add(V(0, wg - 0.2, 0)), 0.2, 0.04, tone(PAL.plankDark, 0.7));
    const bk = W(-3.9, 0, -0.6);
    b.addGeometry(new THREE.CylinderGeometry(0.15, 0.12, 0.26, 10, 1, true), mat4(bk.x, heightAt(bk.x, bk.z) + 0.12, bk.z), PAL.rust);
    b.cylAt(0.12, 0.12, 0.01, 10, bk.x, heightAt(bk.x, bk.z) + 0.0, bk.z, PAL.rust);
    b.addGeometry(new THREE.TorusGeometry(0.15, 0.006, 4, 12, Math.PI), mat4(bk.x, heightAt(bk.x, bk.z) + 0.25, bk.z, 0.5, 1, 1, 1, 0, 0.4), PAL.iron);
    ctx.colliders.addCircle(wc.x, wc.z, 0.8, -1e9, wg + 0.5);
  }
  // ---- a walking plow left at the end of a furrow, half in the ground
  {
    const pp = W(4.7, 0, 3.0), pf = settleFrame(pp.x, pp.z, f.rot + 2.4, 0.25, 0.8, { sink: 0.12 });
    const T = (x, y, z) => pf.toWorld(x, y, z);
    limb(b, T(0, 0.35, -0.75), T(0, 0.45, 0.85), 0.05, 0.04, C('#5a4632'), 6); // beam
    for (const s of [-1, 1]) limb(b, T(s * 0.05, 0.3, -0.25), T(s * 0.3, 0.95, -1.1), 0.03, 0.025, C('#6a5640'), 6); // handles
    limb(b, T(-0.3, 0.92, -1.05), T(0.3, 0.92, -1.05), 0.015, 0.015, C('#6a5640'), 4);
    quad2(b, T(0, 0.02, 0.25), T(0.25, 0.1, -0.05), T(0.22, 0.42, -0.2), T(0, 0.38, 0.05), C('#4e3a2e')); // moldboard
    tri2(b, T(0, 0.02, 0.25), T(0.25, 0.1, -0.05), T(0.02, 0.0, 0.45), PAL.rust); // share
    limb(b, T(0, 0.38, 0.05), T(0, 0.02, 0.0), 0.02, 0.02, PAL.iron, 4);
    b.addGeometry(new THREE.TorusGeometry(0.05, 0.012, 4, 10), new THREE.Matrix4().makeTranslation(0, 0.45, 0.9).premultiply(pf.m), PAL.iron);
  }
  // ---- the old apple tree: a gnarled, leaning trunk, branches and a crown full of apples, windfalls in the grass
  const at = W(-5.6, 0, 3.6), ay = heightAt(at.x, at.z);
  const appleR = C('#b8402a'), appleY = C('#c88a2a'), leafC = [C('#5a7a3a'), C('#4e6e32'), C('#66843e')];
  {
    const barkA = (lx, ly, lz, v) => mix(C('#4a3a2c'), C('#7a7062'), wn(v.x * 2, v.y * 2, v.z * 2) * 0.7);
    const t0 = V(at.x, ay - 0.25, at.z), t1 = V(at.x + 0.18, ay + 0.8, at.z + 0.06), t2 = V(at.x + 0.42, ay + 1.55, at.z + 0.18);
    limb(b, t0, t1, 0.27, 0.23, barkA, 9); limb(b, t1, t2, 0.23, 0.18, barkA, 9);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.28 + 0.5, e = V(at.x + Math.cos(a) * 0.65, 0, at.z + Math.sin(a) * 0.65); e.y = heightAt(e.x, e.z) - 0.1; limb(b, V(at.x + Math.cos(a) * 0.12, ay + 0.3, at.z + Math.sin(a) * 0.12), e, 0.13, 0.05, barkA, 6); }
    const ends = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 6.28 + 0.3, up = 0.65 + (i % 2) * 0.25;
      const m1 = t2.clone().add(V(Math.cos(a) * 0.8, up * 0.9, Math.sin(a) * 0.8)), m2 = m1.clone().add(V(Math.cos(a + 0.4) * 0.8, up * 0.55, Math.sin(a + 0.4) * 0.8));
      limb(b, t2, m1, 0.12, 0.08, barkA, 6); limb(b, m1, m2, 0.08, 0.035, barkA, 5);
      ends.push(m2, m1.clone().lerp(m2, 0.4).add(V(0, 0.3, 0)));
    }
    ends.push(t2.clone().add(V(0.1, 1.6, 0.05)));
    const crown = t2.clone().add(V(0, 1.1, 0)); // leaves shade softly around the crown's centre, not facet by facet
    ends.forEach((e, i) => {
      const r = i === ends.length - 1 ? 1.3 : 0.75 + ((i * 7) % 4) * 0.12;
      for (let j = 0; j < 4; j++) { // each leafy mass a clump of smaller lumps (a broken outline)
        const rr = r * (0.5 + rng() * 0.25), o = V((rng() - 0.5) * r, (rng() - 0.3) * r * 0.6, (rng() - 0.5) * r);
        const lc = leafC[(i + j) % 3].clone().multiplyScalar(0.85 + rng() * 0.25);
        b.addGeometry(blobGeometry(rr, 1, rng, 0.16, 0.8), mat4(e.x + o.x, e.y + 0.15 + o.y, e.z + o.z, rng() * 3), lc, {
          normalFn: (v, n) => { n.set(v.x - crown.x, (v.y - crown.y) * 0.85, v.z - crown.z).normalize(); },
        });
      }
      for (let j = 0; j < 4; j++) {
        const th = rng() * 6.28, ph = 1.2 + rng() * 1.2, d = V(Math.sin(ph) * Math.cos(th), Math.cos(ph) * 0.72, Math.sin(ph) * Math.sin(th));
        const q = e.clone().add(V(0, 0.15, 0)).addScaledVector(d, r * 0.72);
        b.addGeometry(new THREE.SphereGeometry(0.065, 6, 5), mat4(q.x, q.y, q.z), j % 3 ? appleR : appleY);
      }
    });
    for (let i = 0; i < 12; i++) { const q = rng() * 6.28, r = 0.6 + rng() * 2.2, x = at.x + Math.cos(q) * r, z = at.z + Math.sin(q) * r; b.addGeometry(new THREE.SphereGeometry(0.06, 6, 5), mat4(x, heightAt(x, z) + 0.035, z, 0, 1, 0.85, 1), i % 3 ? C('#8a3a20') : C('#6a4a22')); }
  }
  // ---- broken fence line toward the trail: leaning posts, split rails between the ones still standing
  {
    const posts = [];
    for (let i = 0; i < 7; i++) {
      const x = -5.6 + i * 1.9, w = W(x, 0, 5.6);
      if (!offTrail(w.x, w.z, 0.3)) { posts.push(null); continue; }
      const lean = ((i * 5) % 3 - 1) * 0.12, h = 1.05 - (i % 3) * 0.18;
      posts.push(post(b, w.x, w.z, h, 0.12, tone(PAL.log2, 0.85 + (i % 3) * 0.08), { round: true, lean, dir: f.rot + i }));
    }
    for (let i = 0; i < posts.length - 1; i++) {
      const a = posts[i], c2 = posts[i + 1];
      if (!a || !c2) continue;
      if (i === 2) { slab(b, V(a.top.x, a.g + 0.55, a.top.z), V(c2.top.x, c2.g + 0.05, c2.top.z), 0.1, 0.07, PAL.plankDark); continue; } // fallen rail
      for (const y of [0.45, 0.8]) if (y < Math.min(a.top.y - a.g, c2.top.y - c2.g)) slab(b, V(a.top.x, a.g + y, a.top.z), V(c2.top.x, c2.g + y, c2.top.z), 0.1, 0.07, tone(PAL.plankDark, 0.9 + y * 0.1));
    }
  }
  // the sign post broken off, the sign leaning back against it
  const sgp = W(2.8, 0, 4.35), sgy = heightAt(sgp.x, sgp.z);
  post(b, sgp.x, sgp.z, 0.62, 0.14, PAL.log2);
  for (let i = 0; i < 4; i++) b.addGeometry(new THREE.ConeGeometry(0.03, 0.1 + rng() * 0.08, 4), mat4(sgp.x + (rng() - 0.5) * 0.08, sgy + 0.66, sgp.z + (rng() - 0.5) * 0.08), C('#8a7458'));
  ctx.addMesh(b);
  const st = textTexture([{ t: 'HOLLIS', size: 70 }, { t: '1912', size: 40 }], { w: 512, h: 220, bg: '#6a5038', fg: '#e8d8b0', border: '#4a3020' });
  {
    const sh = 0.55, th = 0.6, foot = W(2.8, 0, 4.35 + Math.sin(th) * sh + 0.08);
    const gl = Math.min(heightAt(foot.x, foot.z), ...[-0.62, 0.62].map((dx) => { const q = W(2.8 + dx, 0, 4.35 + Math.sin(th) * sh + 0.08); return heightAt(q.x, q.z); }));
    const c2 = V(0, Math.cos(th) * sh / 2, -Math.sin(th) * sh / 2);
    signBoard(ctx.root, st, f, 2.8 + c2.x, gl - f.y - 0.03 + c2.y, 4.35 + Math.sin(th) * sh + 0.08 + c2.z, 0, 1.3, sh, { d: 0.06, rx: -th });
  }
  // colliders
  ctx.box(f, 0, cz0, 0.92, 0.57, 0, base - 0.5, top, { walk: false });
  ctx.colliders.addCircle(at.x + 0.2, at.z + 0.1, 0.35);
  ctx.interact('homestead', W(0, cg + 1.4, cz0 + 0.8), { label: 'Look at the chimney', radius: 3.0, report: true, alsoE: true, size: 0.4 });
  ctx.interact('homestead_sign', W(2.8, sgy - f.y + 0.3, 4.75), { label: 'Read the sign', radius: 2.0 });
  ctx.interact('apple_tree', V(at.x + 0.3, ay + 1.6, at.z + 0.2), { label: 'Pick an apple', radius: 2.6, size: 0.4 });
  const sp = W(0.35, 0, cz0 + 0.85);
  lilyStone(ctx, 5, { x: sp.x, z: sp.z, y: heightAt(sp.x, sp.z) + 0.06 }, f.rot + Math.PI);
}

// ================================================================== ORE CART + RAILS (into the mine, day 5)
// A narrow-gauge spur laid beside the mine trail (not on it), every tie bedded in the ground where it lies, joining the
// tunnel's own rails at the portal. The cart sits on it, half full of ore.
export function buildOreCart(ctx) {
  const rng = ctx.rng;
  const W = buildWorld();
  const path = W.paths.find((p) => p.id === 'mine');
  const raw = path.line.filter(([x]) => x < -196);
  // offset to the side of the trail facing the mine, then bend into the portal
  const off = [];
  for (let i = 0; i < raw.length; i++) {
    const [x, z] = raw[i], [xa, za] = raw[Math.max(0, i - 1)], [xb, zb] = raw[Math.min(raw.length - 1, i + 1)];
    const dx = xb - xa, dz = zb - za, l = Math.hypot(dx, dz) || 1;
    const nx = -dz / l, nz = dx / l, s = nz < 0 ? 1 : -1; // toward -z (north, the mountain)
    off.push([x + nx * s * 1.9, z + nz * s * 1.9]);
  }
  const M = MINE.mouth;
  const lastX = off[off.length - 1][0];
  while (off.length > 2 && Math.hypot(off[off.length - 1][0] - M.x, off[off.length - 1][1] - M.z) < 15) off.pop();
  off.push([lastX * 0.5 + M.x * 0.5, M.z + 11], [M.x, M.z + 8.5], [M.x, M.z + 6.4]);
  const line = catmull(off, 0.35);
  // resample at the tie spacing
  const ties = [];
  let acc = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const [x0, z0] = line[i], [x1, z1] = line[i + 1], l = Math.hypot(x1 - x0, z1 - z0);
    while (acc <= l) { const t = acc / l; ties.push({ x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, dx: (x1 - x0) / l, dz: (z1 - z0) / l }); acc += 0.7; }
    acc -= l;
  }
  const gauge = 0.45;
  for (const t of ties) {
    const nx = -t.dz, nz = t.dx;
    t.nx = nx; t.nz = nz;
    const hs = [heightAt(t.x, t.z), heightAt(t.x + nx * 0.62, t.z + nz * 0.62), heightAt(t.x - nx * 0.62, t.z - nz * 0.62)];
    t.lo = Math.min(...hs);
    t.top = t.lo + 0.025;
  }
  for (let k = 0; k < 2; k++) for (let i = 1; i < ties.length - 1; i++) ties[i].top = Math.min(ties[i].lo + 0.035, (ties[i - 1].top + ties[i].top * 2 + ties[i + 1].top) / 4);
  const b = new GeoBuilder();
  const rail = C('#5a4a40'), tie = C('#4a3a2c');
  ties.forEach((t, i) => {
    if ((i * 37) % 23 === 5) return; // rotted away
    const y = t.top - 0.04, ry = Math.atan2(t.dx, t.dz);
    b.addGeometry(new THREE.BoxGeometry(1.25, 0.08, 0.17), mat4(t.x, y, t.z, ry, 1, 1, 1, (rng() - 0.5) * 0.04, (rng() - 0.5) * 0.06), tone(tie, 0.75 + ((i * 7) % 5) * 0.07));
    for (const s of [-gauge, gauge]) for (const o of [-0.05, 0.05]) b.addGeometry(new THREE.BoxGeometry(0.03, 0.03, 0.03), mat4(t.x + t.nx * (s + o), t.top + 0.012, t.z + t.nz * (s + o), ry), PAL.iron);
    // ballast between the ties
    for (let k = 0; k < 2; k++) { const u = (rng() - 0.5) * 1.3, v = 0.25 + rng() * 0.2; stone(b, rng, t.x + t.nx * u + t.dx * v, t.z + t.nz * u + t.dz * v, 0.05 + rng() * 0.05, tone(PAL.stoneDark, 0.8 + rng() * 0.35), { sink: 0.5 }); }
  });
  for (let i = 0; i < ties.length - 1; i++) {
    const a = ties[i], c = ties[i + 1];
    for (const s of [-gauge, gauge]) {
      const p0 = V(a.x + a.nx * s, a.top + 0.045, a.z + a.nz * s), p1 = V(c.x + c.nx * s, c.top + 0.045, c.z + c.nz * s);
      slab(b, p0, p1.clone().addScaledVector(p1.clone().sub(p0).normalize(), 0.004), 0.05, 0.09, rail);
      slab(b, p0.clone().add(V(0, 0.04, 0)), p1.clone().add(V(0, 0.04, 0)), 0.07, 0.025, tone(rail, 1.15));
    }
  }
  // the end of the line: a buffer stop of crossed timbers and a dirt pile
  {
    const t = ties[0], back = V(t.x - t.dx * 0.6, 0, t.z - t.dz * 0.6), ry = Math.atan2(t.dx, t.dz);
    for (const s of [-0.5, 0.5]) { const p = V(back.x + t.nx * s, 0, back.z + t.nz * s); post(b, p.x, p.z, 0.75, 0.2, PAL.log2); }
    b.addGeometry(new THREE.BoxGeometry(1.4, 0.24, 0.24), mat4(back.x, heightAt(back.x, back.z) + 0.6, back.z, ry), PAL.log2);
    b.addGeometry(blobGeometry(1, 1, rng, 0.25, 0.4), mat4(back.x - t.dx * 0.8, heightAt(back.x, back.z) - 0.1, back.z - t.dz * 0.8, ry, 1.1, 0.9, 1), C('#6a5e4c'));
    ctx.colliders.addCircle(back.x, back.z, 0.7, -1e9, heightAt(back.x, back.z) + 0.75);
  }
  ctx.addMesh(b, { cast: false });

  // ---- the cart, on the rails nearest its POI
  const P = POI.orecart;
  let ci = 1, cd = 1e9;
  ties.forEach((t, i) => { const d = Math.hypot(t.x - P.x, t.z - P.z); if (i > 1 && i < ties.length - 2 && d < cd) { cd = d; ci = i; } });
  const t = ties[ci], ta = ties[ci - 1], tb = ties[ci + 1];
  const yaw = Math.atan2(t.dx, t.dz), pitch = Math.atan2(tb.top - ta.top, 1.4);
  const pos = V(t.x, t.top + 0.085, t.z);
  // where June sits at dawn (light ending): on the rail a few ties down from the cart, facing the trail
  {
    const ts = ties[Math.min(ties.length - 2, ci + 3)], spawn = { x: POI.mine.x + 1.5, z: POI.mine.z + 10 };
    const side = (spawn.x - ts.x) * ts.nx + (spawn.z - ts.z) * ts.nz > 0 ? 1 : -1;
    POI.orecart.seat = { x: ts.x + ts.nx * side * gauge, z: ts.z + ts.nz * side * gauge, y: ts.top + 0.1, ground: heightAt(ts.x + ts.nx * side * 0.95, ts.z + ts.nz * side * 0.95), yaw: Math.atan2(ts.nx * side, ts.nz * side) };
  }
  const m = new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromEuler(new THREE.Euler(-pitch, yaw, 0, 'YXZ')), V(1, 1, 1));
  const fc = { m, rot: yaw, y: pos.y, toWorld: (x, y, z) => V(x, y, z).applyMatrix4(m) };
  const c = new GeoBuilder();
  const iron = C('#5e4a3e'), ironD = C('#3a2e28');
  const bodyCol = (lx, ly, lz, v) => mix(iron, C('#7a4a2e'), wn2(v.x * 1.4, v.y * 1.4, v.z * 1.4) * 1.2 - 0.2).multiplyScalar(0.85 + wn(v.x * 3, v.y * 3, v.z * 3) * 0.25);
  const CM = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1)).premultiply(m);
  // wheels with flanges, axles and bearing boxes
  for (const z of [-0.42, 0.42]) {
    for (const s of [-1, 1]) {
      c.addGeometry(new THREE.CylinderGeometry(0.18, 0.18, 0.07, 14), CM(s * gauge, 0.18, z, 0, 0, Math.PI / 2), PAL.iron);
      c.addGeometry(new THREE.CylinderGeometry(0.215, 0.215, 0.02, 14), CM(s * (gauge - 0.045), 0.18, z, 0, 0, Math.PI / 2), PAL.iron);
      c.addGeometry(new THREE.CylinderGeometry(0.06, 0.06, 0.09, 8), CM(s * (gauge + 0.07), 0.18, z, 0, 0, Math.PI / 2), ironD);
      c.addGeometry(new THREE.BoxGeometry(0.08, 0.14, 0.16), CM(s * (gauge + 0.12), 0.2, z), ironD);
    }
    c.addGeometry(new THREE.CylinderGeometry(0.03, 0.03, 1.0, 6), CM(0, 0.18, z, 0, 0, Math.PI / 2), ironD);
  }
  for (const s of [-1, 1]) c.addGeometry(new THREE.BoxGeometry(0.1, 0.12, 1.55), CM(s * 0.6, 0.36, 0), PAL.iron); // side sills
  for (const z of [-0.8, 0.8]) {
    c.addGeometry(new THREE.BoxGeometry(1.3, 0.16, 0.12), CM(0, 0.38, z), C('#4a3a2c')); // end timbers
    c.addGeometry(new THREE.BoxGeometry(0.12, 0.1, 0.14), CM(0, 0.36, z + Math.sign(z) * 0.1), PAL.iron);
    c.addGeometry(new THREE.TorusGeometry(0.06, 0.014, 4, 10), CM(0, 0.32, z + Math.sign(z) * 0.2, 0, Math.PI / 2, 0.3), PAL.iron);
  }
  // flared hopper: trapezoid sides (both faces), bottom plate, top rim, vertical straps
  const B0 = [0.42, 0.62], B1 = [0.56, 0.74], y0 = 0.45, y1 = 1.08;
  const Pt = (sx, sz, top) => V(sx * (top ? B1[0] : B0[0]), top ? y1 : y0, sz * (top ? B1[1] : B0[1])).applyMatrix4(m);
  const sides = [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]];
  for (const [[ax, az], [bx, bz]] of sides) {
    const col = bodyCol(0, 0, 0, Pt(ax, az, false));
    quad2(c, Pt(ax, az, false), Pt(bx, bz, false), Pt(bx, bz, true), Pt(ax, az, true), col);
    slab(c, Pt(ax, az, true), Pt(bx, bz, true), 0.05, 0.05, ironD); // rim angle
    for (const t2 of [0.25, 0.5, 0.75]) slab(c, Pt(ax, az, false).lerp(Pt(bx, bz, false), t2), Pt(ax, az, true).lerp(Pt(bx, bz, true), t2), 0.05, 0.015, ironD, Math.PI / 2);
  }
  c.addGeometry(new THREE.BoxGeometry(B0[0] * 2, 0.03, B0[1] * 2), CM(0, y0, 0), iron);
  // ore: a heap in the hopper, a few lumps above the rim
  c.addGeometry(blobGeometry(1, 1, rng, 0.25, 0.4), CM(0, 0.84, 0).multiply(new THREE.Matrix4().makeScale(0.5, 0.45, 0.65)), PAL.stoneDark);
  for (let i = 0; i < 12; i++) {
    const g = rockGeometry(rng, 1, false, 1), s = 0.1 + rng() * 0.12;
    c.addGeometry(g, CM((rng() - 0.5) * 0.7, 0.92 + rng() * 0.16, (rng() - 0.5) * 1.0, rng() * 3, rng() * 3, 0).multiply(new THREE.Matrix4().makeScale(s, s * 0.8, s)), tone(i % 3 ? PAL.stoneDark : C('#7a6a52'), 0.8 + rng() * 0.3));
    g.dispose();
  }
  // brake lever on one side
  slab(c, fc.toWorld(0.68, 0.3, -0.5), fc.toWorld(0.72, 0.95, -0.2), 0.03, 0.03, PAL.iron);
  c.addGeometry(new THREE.SphereGeometry(0.035, 6, 4), CM(0.72, 0.96, -0.2), PAL.iron);
  ctx.addMesh(c);
  // spilled ore along the ties
  const sp = new GeoBuilder();
  for (let i = 0; i < 9; i++) { const tt = ties[Math.min(ties.length - 1, ci + 2 + Math.floor(rng() * 4))], u = (rng() - 0.3) * 2.2; stone(sp, rng, tt.x + tt.nx * u, tt.z + tt.nz * u, 0.08 + rng() * 0.1, tone(PAL.stoneDark, 0.8 + rng() * 0.3)); }
  ctx.addMesh(sp);
  ctx.box(fc, 0, 0, 0.65, 0.85, 0, -1, 1.1, { walk: false });
  ctx.interact('orecart', fc.toWorld(0, 1.0, 0.8), { label: 'Look at the ore cart', radius: 2.2, report: true, alsoE: true });
}

// ================================================================== BURNED FIRE ENGINE (in the '79 burn)
// A wildland engine burned to the frame and settled into the ash on its rims: cab with its pillars and a door hanging
// open, seat springs and wheel inside, hood and grille, fenders, compartment doors, hose reel, ladder rack, light bar,
// pump panel; the crew's helmet, a shovel, a Pulaski and a run of melted hose in the ash.
export function buildBurnTruck(ctx) {
  const P = POI.burntruck, rng = ctx.rng;
  const f = facing(P, 134.3, -351.7);
  const t = settleFrame(P.x, P.z, f.rot + 1.1, 1.1, 3.0, { sink: 0.12 });
  const b = new GeoBuilder();
  const rust = C('#5a3426'), red = C('#7a2a22');
  const burnt = (lx, ly, lz, v) => {
    const n = wn(v.x * 2.6, v.y * 2.6, v.z * 2.6), n2 = wn2(v.x * 2.4, v.y * 2.4, v.z * 2.4);
    const sm = (a, c2, x) => { const k = Math.max(0, Math.min(1, (x - a) / (c2 - a))); return k * k * (3 - 2 * k); };
    let col = mix(charred, C('#5e3a2a'), sm(0.45, 0.8, n));
    col = mix(col, C('#6e6862'), sm(0.55, 0.85, n2) * 0.6);
    col = mix(col, C('#80492a'), sm(0.85, 0.97, wn2(v.x * 6, v.y * 6, v.z * 6)) * 0.7);
    if (v.y - t.y < 0.95 && n2 > 0.78) col = mix(col, red, 0.7); // a little of the red left low on the panels
    return col;
  };
  const T = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1)).premultiply(t.m);
  const box = (w, h, d, x, y, z, col = burnt, rx = 0, ry = 0, rz = 0) => { // subdivided so the burn pattern shows across big panels
    const g = new THREE.BoxGeometry(w, h, d, Math.ceil(w / 0.2), Math.ceil(h / 0.2), Math.ceil(d / 0.2));
    b.addGeometry(g, T(x, y, z, rx, ry, rz), col); g.dispose();
  };
  const tw = (x, y, z) => t.toWorld(x, y, z);
  // rims, no tires: steel discs and hubs, sunk into the ash; the tire beads lie in loops beside them
  for (const [x, z] of [[-1.0, 2.0], [1.0, 2.0], [-1.0, -1.6], [1.0, -1.6], [-1.0, -2.35], [1.0, -2.35]]) {
    b.addGeometry(new THREE.CylinderGeometry(0.29, 0.29, 0.2, 16, 1, true), T(x, 0.24, z, 0, 0, Math.PI / 2), C('#5a4438')); // bare rim
    b.addGeometry(new THREE.CylinderGeometry(0.25, 0.25, 0.02, 16), T(x * 1.04, 0.24, z, 0, 0, Math.PI / 2), C('#4a3a30')); // wheel disc
    b.addGeometry(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 10), T(x * 1.08, 0.24, z, 0, 0, Math.PI / 2), C('#3a3430')); // hub
    for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.28; b.addGeometry(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 6), T(x * 1.06, 0.24 + Math.sin(a) * 0.17, z + Math.cos(a) * 0.17, 0, 0, Math.PI / 2), C('#1e1a18')); } // vent holes
  }
  for (const [x, z, a] of [[1.45, 1.6, 0.4], [-1.5, -2.9, 1.2], [1.4, -2.0, 2.0]]) { const p = tw(x, 0, z); b.addGeometry(new THREE.TorusGeometry(0.34, 0.012, 4, 18), mat4(p.x, heightAt(p.x, p.z) + 0.02, p.z, a, 1, 1, 1, Math.PI / 2 - 0.08), C('#4a4440')); }
  // frame rails and cross members
  for (const s of [-0.45, 0.45]) box(0.14, 0.22, 6.0, s, 0.5, -0.05, PAL.iron);
  for (const z of [-2.8, -1.0, 0.6, 2.4]) box(1.0, 0.1, 0.12, 0, 0.48, z, PAL.iron);
  // front bumper, slightly bent; grille, hood, headlights on the fenders
  box(2.15, 0.2, 0.14, 0, 0.58, 3.18, C('#3a3634'), 0, 0.03, 0.04);
  box(1.25, 0.6, 1.25, 0, 1.08, 2.5);
  box(1.26, 0.08, 1.2, 0, 1.4, 2.5, burnt, 0.04);
  box(1.2, 0.62, 0.06, 0, 1.06, 3.12, C('#1e1c1a'));
  for (let i = 0; i < 9; i++) box(0.04, 0.56, 0.05, -0.48 + i * 0.12, 1.06, 3.15, C('#4a4440'));
  for (const s of [-1, 1]) {
    const fg = new THREE.CylinderGeometry(0.46, 0.46, 0.42, 12, 1, true, 0, Math.PI);
    b.addGeometry(fg, T(s * 0.86, 0.4, 2.05, 0, 0, Math.PI / 2), burnt);
    fg.dispose();
    box(0.42, 0.04, 0.9, s * 0.86, 0.86, 2.75, burnt, -0.15);
    b.addGeometry(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 10, 1, true), T(s * 0.8, 0.98, 3.0, Math.PI / 2, 0, 0), C('#3a3634'));
    box(0.42, 0.04, 0.9, s * 0.86, 0.66, 1.15, C('#3a3634')); // running board
  }
  // cab: lower body, pillars, sagging roof, rear wall with its window hole; doors, one hanging open
  box(2.0, 0.6, 1.5, 0, 0.98, 1.1);
  for (const s of [-1, 1]) {
    slab(b, tw(s * 0.96, 1.28, 1.82), tw(s * 0.92, 2.0, 1.6), 0.07, 0.07, burnt); // A pillar
    slab(b, tw(s * 0.96, 1.28, 0.38), tw(s * 0.95, 2.02, 0.4), 0.08, 0.08, burnt); // B pillar
  }
  box(1.98, 0.05, 1.3, 0, 2.03, 1.0, burnt, 0.03, 0, 0.05);
  box(2.0, 0.05, 0.05, 0, 1.28, 1.86, C('#3a3634'));
  for (const [w, h, x, y] of [[2.0, 0.22, 0, 1.39], [2.0, 0.18, 0, 1.95], [0.4, 0.5, -0.8, 1.66], [0.4, 0.5, 0.8, 1.66]]) box(w, h, 0.06, x, y, 0.36);
  box(1.85, 0.25, 0.3, 0, 1.38, 1.68, C('#2a2624')); // dash
  b.addGeometry(new THREE.TorusGeometry(0.19, 0.022, 5, 14), T(-0.45, 1.5, 1.42, -0.9), C('#1a1816'));
  slab(b, tw(-0.45, 1.5, 1.42), tw(-0.45, 1.25, 1.75), 0.04, 0.04, C('#1a1816'));
  // seat frame and springs
  box(1.6, 0.06, 0.55, 0, 1.24, 0.75, PAL.iron); box(1.6, 0.55, 0.06, 0, 1.52, 0.45, PAL.iron, -0.12);
  for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++) b.addGeometry(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 6, 1, true), T(-0.66 + i * 0.22, 1.33, 0.62 + j * 0.25), C('#4a4440'));
  for (let i = 0; i < 6; i++) b.addGeometry(new THREE.TorusGeometry(0.06, 0.008, 4, 8), T(-0.55 + i * 0.22, 1.55, 0.47, -0.12), C('#4a4440'));
  box(0.05, 0.5, 1.05, 1.0, 1.0, 1.1, burnt); // right door, shut
  { // left door hanging open on its front hinge
    const hz = 1.78, oa = 0.75, D = T(-1.0, 1.0, hz).multiply(new THREE.Matrix4().makeRotationY(-oa));
    b.box(0.05, 0.62, 1.0, D.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -0.5)), burnt);
    b.box(0.05, 0.08, 1.0, D.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.5, -0.5)), C('#3a3634'));
    b.box(0.05, 0.08, 0.06, D.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.72, -0.95)), C('#3a3634'));
  }
  // body: water tank and compartments, one door gone, one hanging; hose bed of melted hose, reel, ladder rack, beacons
  box(2.1, 1.05, 3.3, 0, 1.12, -1.15);
  box(1.95, 0.08, 3.2, 0, 1.68, -1.15, burnt, 0, 0, 0.03);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const z = -2.4 + i * 0.82;
    if (s > 0 && i === 1) { box(0.03, 0.75, 0.66, s * 1.04, 1.1, z, C('#141210')); continue; }
    if (s > 0 && i === 3) { const D = T(s * 1.06, 1.1, z + 0.33).multiply(new THREE.Matrix4().makeRotationY(1.1)); b.box(0.04, 0.72, 0.64, D.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -0.32)), burnt); continue; }
    for (const [w, h, dy, dz] of [[0.025, 0.04, 0.38, 0], [0.025, 0.04, -0.38, 0], [0.025, 0.78, 0, 0.34], [0.025, 0.78, 0, -0.34]]) box(w, h, dz ? 0.04 : 0.7, s * 1.065, 1.1 + dy, z + dz, C('#1e1c1a'));
    box(0.04, 0.03, 0.12, s * 1.08, 1.2, z + 0.2, C('#4a4440'));
  }
  for (let i = 0; i < 4; i++) b.addGeometry(blobGeometry(1, 1, rng, 0.3, 0.4), T(-0.4 + i * 0.26, 1.78, -1.8 + (i % 2) * 0.3).multiply(new THREE.Matrix4().makeScale(0.13, 0.1, 0.7)), C('#4a4440'));
  b.addGeometry(new THREE.CylinderGeometry(0.33, 0.33, 0.9, 12), T(0.45, 2.02, -0.55, 0, 0, Math.PI / 2), ash);
  for (const s of [-1, 1]) b.addGeometry(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 12), T(0.45 + s * 0.47, 2.02, -0.55, 0, 0, Math.PI / 2), C('#3a3634'));
  for (const x of [-0.95, -0.6]) slab(b, tw(x, 1.82, -2.7), tw(x, 1.84, 0.1), 0.05, 0.05, C('#3a3634'));
  for (let i = 0; i < 8; i++) slab(b, tw(-0.95, 1.85, -2.6 + i * 0.36), tw(-0.6, 1.85, -2.6 + i * 0.36), 0.035, 0.035, C('#3a3634'));
  box(1.4, 0.12, 0.25, 0, 2.11, 1.35, C('#2a2624'), 0.1, 0, -0.08); // melted light bar
  for (const s of [-1, 1]) b.addGeometry(new THREE.CylinderGeometry(0.09, 0.11, 0.1, 8), T(s * 0.55, 2.2, 1.35), C('#3a3634'));
  // rear: step bumper and pump panel with its gauges and valve handles
  box(2.0, 0.12, 0.35, 0, 0.6, -2.95, PAL.iron);
  box(1.6, 0.6, 0.04, 0, 1.15, -2.82, C('#3a3634'));
  for (let i = 0; i < 3; i++) { b.addGeometry(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 12), T(-0.45 + i * 0.45, 1.28, -2.85, Math.PI / 2, 0, 0), i === 1 ? C('#8a8478') : C('#6a6460')); b.addGeometry(new THREE.CylinderGeometry(0.06, 0.06, 0.006, 12), T(-0.45 + i * 0.45, 1.28, -2.867, Math.PI / 2, 0, 0), C('#1e1c1a')); }
  for (let i = 0; i < 2; i++) { box(0.18, 0.03, 0.03, -0.25 + i * 0.5, 0.98, -2.88, C('#5a5450')); box(0.03, 0.1, 0.03, -0.25 + i * 0.5, 0.93, -2.86, C('#5a5450')); }
  ctx.addMesh(b);
  const plate = textTexture([{ t: 'U S F S', size: 60 }, { t: 'ENGINE 22', size: 34 }], { w: 512, h: 160, bg: '#4a4238', fg: '#a89a80' });
  const pm = signBoard(ctx.root, plate, t, 1.035, 1.0, 1.08, Math.PI / 2, 0.8, 0.25, { d: 0.02 });
  pm.quaternion.setFromRotationMatrix(new THREE.Matrix4().extractRotation(t.m)).multiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2));
  // in the ash around it
  const d = new GeoBuilder();
  { // crew helmet half buried, melted on one side
    const p = tw(2.2, 0, 1.6), y = heightAt(p.x, p.z);
    d.addGeometry(new THREE.SphereGeometry(0.17, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat4(p.x, y - 0.04, p.z, 0.4, 1, 0.85, 1.1, 0.35), C('#b89a40'));
    d.addGeometry(new THREE.CylinderGeometry(0.24, 0.25, 0.02, 14), mat4(p.x, y + 0.0, p.z, 0.4, 1, 1, 1, 0.35, 0.12), C('#9a8030'));
    d.addGeometry(blobGeometry(0.1, 0, rng, 0.4, 0.5), mat4(p.x + 0.12, y + 0.04, p.z - 0.05), C('#6a5a2a'));
  }
  { // shovel with the handle burned to a stub
    const a = tw(-2.0, 0, -2.4), c2 = tw(-2.15, 0, -1.6); a.y = heightAt(a.x, a.z) + 0.03; c2.y = heightAt(c2.x, c2.z) + 0.06;
    slab(d, a.clone().addScaledVector(c2.clone().sub(a).normalize(), -0.3), a, 0.24, 0.02, PAL.rust);
    limb(d, a, c2, 0.02, 0.018, charred, 5);
  }
  { // Pulaski: axe blade and adze on a charred stub
    const p = tw(1.9, 0, -2.9), y = heightAt(p.x, p.z) + 0.03;
    d.addGeometry(new THREE.BoxGeometry(0.3, 0.035, 0.07), mat4(p.x, y, p.z, 0.8), PAL.rust);
    d.addGeometry(new THREE.BoxGeometry(0.06, 0.035, 0.12), mat4(p.x + Math.cos(0.8) * 0.15, y, p.z - Math.sin(0.8) * 0.15, 0.8), PAL.rust);
    const e = V(p.x - Math.sin(0.8) * 0.45, 0, p.z - Math.cos(0.8) * 0.45); e.y = heightAt(e.x, e.z) + 0.03;
    limb(d, V(p.x, y, p.z), e, 0.022, 0.018, charred, 5);
  }
  { // melted hose snaking off the back into the ash
    let x = tw(-0.3, 0, -3.2).x, z = tw(-0.3, 0, -3.2).z, a = t.rot + Math.PI + 0.3;
    const pts = [];
    for (let i = 0; i < 18; i++) { pts.push(V(x, heightAt(x, z) + 0.03, z)); a += Math.sin(i * 0.9) * 0.35; x += Math.sin(a) * 0.32; z += Math.cos(a) * 0.32; }
    for (let i = 0; i < pts.length - 1; i++) limb(d, pts[i], pts[i + 1], 0.035, 0.035, i % 4 ? C('#4a4440') : C('#5a5048'), 6);
  }
  { // canteen
    const p = tw(-1.8, 0, 2.4); d.addGeometry(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 12), mat4(p.x, heightAt(p.x, p.z) + 0.02, p.z, 0.4), C('#5a5a48'));
  }
  ctx.addMesh(d);
  ctx.box(t, 0, 0, 1.1, 3.1, 0, -1, 2.1, { walk: false });
  ctx.interact('burntruck', t.toWorld(1.3, 1.2, 1.0), { label: 'Look at the truck', radius: 2.6, report: true, alsoE: true, size: 0.4 });
}
