// Side points of interest along the long walks: things to stop for, read, report to June, and a few of Lily's
// hidden treasures. Story hooks (thoughts, reports, side quests) live in src/story/side.js; this file only builds
// the geometry, colliders and interactables.
import * as THREE from 'three';
import { GeoBuilder, mat4, textTexture, blobGeometry } from '../engine/geo.js';
import { POI, LAKE, MINE, heightAt, buildWorld, waterShapeD } from './layout.js';
import { rockGeometry } from './rocks.js';
import { PAL, C, V, frameAt, signBoard } from './propkit.js';
import { axe, logRound, halfRound } from './firewood.js';

const charred = C('#2a2522'), char2 = C('#3a3230'), ash = C('#6a625a');

export function buildPOIs(ctx) {
  buildWoodcamp(ctx);
  buildWeatherStation(ctx);
  buildDock(ctx);
  buildBlind(ctx);
  buildBeaverDam(ctx);
  buildHomestead(ctx);
  buildOreCart(ctx);
  buildBurnTruck(ctx);
  buildSupplyCrate(ctx);
  buildChores(ctx);
  const A = POI.repeaterA;
  lilyStone(ctx, 1, { x: A.x + 3.4, z: A.z + 2.4 }, 0.6);
}

// ------------------------------------------------------------------ evening chores around the cabin
// Split firewood at the chopping block, cook on the stove, put the groceries away. Enabled by the story.
// Both chores show what is happening: the axe is taken from the block and swung (one strike per chop sound) until the
// round on the block splits and the halves fall; dinner browns in a skillet on the stove and steams.
function buildChores(ctx) {
  const find = (id) => ctx.interactables.find((i) => i.id === id);
  const stove = find('stove'), coffee = find('coffee');
  const c = POI.chop;
  const chopIt = ctx.interact('chop_wood', V(c.x, c.top + 0.25, c.z), { label: 'Split firewood', radius: 2.0, size: 0.2, holdSound: { name: null } });
  const cookIt = ctx.interact('cook', stove.pos.clone().add(V(0, 0.35, 0)), { label: 'Cook dinner', radius: 1.8, holdSound: { name: 'sizzle', every: 10, gain: 0.35 } });
  cookIt.enabled = false;
  ctx.interact('stow_food', coffee.pos.clone().add(V(0, 0.05, 0)), { label: 'Put the groceries away', radius: 1.8 }).enabled = false;
  const rng = makeRngLocal(77);
  const mk = (fn) => { const b = new GeoBuilder(); fn(b); const m = new THREE.Mesh(b.build(), ctx.mat); m.castShadow = true; m.receiveShadow = true; return m; };
  const M = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(1, 1, 1));

  // --- the axe, stuck in the block when not in use (blade buried in the top, handle angled up)
  const stuck = mk((b) => axe(b, new THREE.Matrix4()));
  const blockYaw = 0.9;
  stuck.position.set(c.x + Math.cos(blockYaw) * 0.06, c.top - 0.03, c.z - Math.sin(blockYaw) * 0.06);
  stuck.rotation.set(0, blockYaw, 0, 'YXZ');
  stuck.rotateZ(-1.15); // blade (local +x) points down into the wood, handle (local +y) rises at ~25 degrees
  stuck.translateX(-0.13); // sink the edge ~4 cm into the block
  ctx.root.add(stuck);

  // --- the round waiting on the block (only while the chore is the objective) and the two halves it splits into
  const R = 0.14, LEN = 0.42;
  const round = mk((b) => logRound(b, M(0, 0, 0, -Math.PI / 2, 0, 0), rng, LEN, R, 9));
  round.position.set(c.x, c.top + LEN / 2, c.z);
  ctx.root.add(round);
  const halves = [-1, 1].map((sd) => {
    const g = new THREE.Group(); // pivot on the block top under the half's outer edge, so it tips outward
    g.position.set(c.x, c.top, c.z);
    g.rotation.y = 0.4;
    const m = mk((b) => halfRound(b, M(sd * R * 0.42, LEN / 2, 0, -Math.PI / 2, sd > 0 ? 0 : Math.PI, 0), rng, LEN, R));
    const tip = new THREE.Group();
    tip.position.x = sd * R; // hinge at the outer bottom edge
    m.position.x -= sd * R;
    tip.add(m);
    g.add(tip);
    ctx.root.add(g);
    return { g, tip, sd };
  });

  // --- the held axe (first person): a pivot at the hands, the head 0.7 m out along the handle
  const held = new THREE.Group();
  const heldAxe = mk((b) => axe(b, new THREE.Matrix4()));
  heldAxe.castShadow = false;
  // blade (local +x) faces down at the moment of the strike, handle (local +y) runs back to the hands
  heldAxe.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, -1, 0), V(0, 0, 1), V(-1, 0, 0)));
  heldAxe.position.set(0, 0, -0.7);
  held.add(heldAxe);
  held.position.set(0.12, -0.36, -0.28);
  held.visible = false;

  // --- skillet on the stove, with dinner in it (raw -> browned while cooking), and steam
  const cf = POI.cabin.frame;
  const pan = new THREE.Group();
  const hob = cf.toWorld(-2.72 + 0.19, 0.6 + 0.745, -1.2 - 0.15); // front corner of the hob, clear of the stovepipe
  pan.position.copy(hob);
  pan.rotation.y = cf.rot + 0.7;
  pan.add(mk((b) => {
    const iron = C('#26231f');
    b.cylAt(0.115, 0.105, 0.012, 16, 0, 0.006, 0, iron);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; b.boxAt(0.05, 0.04, 0.008, Math.cos(a) * 0.112, 0.026, Math.sin(a) * 0.112, iron, -a + Math.PI / 2, 0, -0.25); }
    b.boxAt(0.17, 0.016, 0.026, 0.2, 0.035, 0, iron, 0, 0, 0.18); // handle
  }));
  const foodMat = new THREE.MeshLambertMaterial({ color: C('#d6a48a') });
  const food = new THREE.Group();
  for (let i = 0; i < 4; i++) { // sausages
    const s = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.07, 3, 8), foodMat);
    s.rotation.set(0, 0.3 + i * 0.25, Math.PI / 2); s.position.set(-0.04 + i * 0.026, 0.03, -0.035 + (i % 2) * 0.02); food.add(s);
  }
  const potMat = new THREE.MeshLambertMaterial({ color: C('#e8d8a0') });
  for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.008, 9), potMat); p.position.set(-0.05 + (i % 3) * 0.04, 0.018, 0.04 + Math.floor(i / 3) * 0.025); p.rotation.z = (i % 2) * 0.2; food.add(p); }
  food.visible = false;
  pan.add(food);
  ctx.root.add(pan);
  const steamTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'); const g = x.createRadialGradient(32, 32, 2, 32, 32, 30); g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); })();
  const puffs = Array.from({ length: 10 }, (_, i) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, transparent: true, depthWrite: false, opacity: 0, fog: false }));
    sp.userData.t = i / 10; sp.userData.ox = (Math.random() - 0.5) * 0.12; sp.userData.oz = (Math.random() - 0.5) * 0.12;
    ctx.root.add(sp); return sp;
  });
  const raw = C('#d8a890'), done = C('#7a4022'), potRaw = C('#ece0b0'), potDone = C('#c08840');

  let split = 0, swingAudio = -1, steam = 0;
  const _t = new THREE.Vector3();
  ctx.anims.push((dt, g) => {
    const s = g.story.s;
    // ---- chopping
    const chopping = !!g.target && g.state === 'play' && g.target.it === chopIt && g.target.prompt && g.target.prompt.hold && g.player.keys.KeyE && g.holdT > 0;
    if (chopping && !held.parent) g.camera.add(held);
    held.visible = !!chopping;
    stuck.visible = !chopping;
    if (chopping) {
      // 0.8 s per stroke: raise the axe over the shoulder, then drive it down; impact at 82% of the stroke
      const T = 0.8, t = g.holdT, n = Math.floor(t / T), p = (t % T) / T;
      const up = 1.75, down = -0.5;
      let phi;
      if (p < 0.6) { const k = p / 0.6; phi = down + (up - down) * (k * k * (3 - 2 * k)); } else if (p < 0.82) { const k = (p - 0.6) / 0.22; phi = up + (down - up) * (k * k); } else phi = down;
      held.rotation.set(phi, 0, 0);
      // place the hands so that the blade comes down on the top of the round, wherever the player stands
      _t.set(c.x, c.top + LEN + 0.01, c.z);
      g.camera.worldToLocal(_t);
      _t.y += Math.sin(-down) * 0.7; _t.z += Math.cos(down) * 0.7; // head offset at the strike, undone
      _t.x = THREE.MathUtils.clamp(_t.x, -0.35, 0.35); _t.y = THREE.MathUtils.clamp(_t.y, -0.75, -0.2); _t.z = THREE.MathUtils.clamp(_t.z, -0.75, -0.25);
      held.position.lerp(_t, held.userData.placed ? Math.min(1, dt * 8) : 1);
      held.userData.placed = true;
      if (p >= 0.82 && swingAudio !== n) { swingAudio = n; g.audio.play('chop', { gain: 0.55, rate: 0.92 + Math.random() * 0.16 }); round.position.y = c.top + LEN / 2 - 0.006; }
      else round.position.y += (c.top + LEN / 2 - round.position.y) * Math.min(1, dt * 20);
    } else { swingAudio = -1; held.userData.placed = false; }
    // ---- the round and the halves
    const waiting = s.objective === 'chop' && !s.flags.wood;
    round.visible = waiting;
    if (s.flags.wood) split = Math.min(1, split + dt * 1.6); else split = 0;
    for (const h of halves) {
      h.g.visible = !!s.flags.wood && s.day === 1;
      // tip over outward off the hinge, then drop off the block onto the chips
      const k1 = Math.min(1, split * 2), k2 = Math.max(0, split * 2 - 1);
      h.tip.rotation.z = -h.sd * k1 * k1 * 1.57;
      h.tip.position.x = h.sd * (R + 0.34 * k2);
      h.g.position.y = c.top - (c.top - c.y - 0.01) * k2 * k2;
    }
    // ---- cooking
    const cooking = !!g.target && g.state === 'play' && g.target.it.id === 'cook' && g.target.prompt && g.target.prompt.hold && g.player.keys.KeyE && g.holdT > 0;
    const cookedToday = !!s.flags.cooked && s.day === 1;
    food.visible = !!(cooking || cookedToday);
    const k = cookedToday ? 1 : cooking ? Math.min(1, g.holdT / 3) : 0;
    foodMat.color.copy(raw).lerp(done, k);
    potMat.color.copy(potRaw).lerp(potDone, k);
    steam += ((cooking ? 1 : cookedToday && steam > 0.01 ? 0.15 : 0) - steam) * Math.min(1, dt * (cooking ? 2 : 0.08));
    for (const sp of puffs) {
      sp.userData.t = (sp.userData.t + dt * 0.45) % 1;
      const u = sp.userData.t;
      sp.position.set(hob.x + sp.userData.ox * (1 + u), hob.y + 0.04 + u * 0.55, hob.z + sp.userData.oz * (1 + u));
      sp.scale.setScalar(0.06 + u * 0.22);
      sp.material.opacity = steam * Math.sin(u * Math.PI) * 0.35;
      sp.visible = steam > 0.005;
    }
  });
}

function makeRngLocal(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// facing: a frame at a POI turned so local +z points at (tx, tz)
const facing = (P, tx, tz, y) => frameAt(P.x, P.z, Math.atan2(tx - P.x, tz - P.z), y);

// Lily's painted stones: a fist-sized river stone with a faded painted face, a rusted tin wedged beside it.
// n = 1..5 (see LILY_STONES in src/story/side.js for what each tin holds).
function lilyStone(ctx, n, p, ry = 0) {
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
  const stone = ctx.addMesh(b);
  stone.castShadow = false;
  const t = new GeoBuilder();
  t.boxAt(0.16, 0.07, 0.11, 0.2, 0.035, -0.04, PAL.rust, 0.4, 0, 0, f.m);
  t.boxAt(0.165, 0.012, 0.115, 0.2, 0.074, -0.04, C('#8a5a38'), 0.4, 0, 0.05, f.m);
  const tin = ctx.addMesh(t, { cast: false });
  ctx.dynamic['lily_tin_' + n] = tin;
  ctx.interact('lily_stone_' + n, f.toWorld(0.08, 0.15, 0), { label: 'Look at the painted stone', radius: 1.7 });
  (POI.lilyStones ||= {})[n] = { x: p.x, z: p.z, y };
}

// ------------------------------------------------------------------ LOGGING CAMP (ridge trail, day 1)
// A giant fir felled with a crosscut saw decades ago and never hauled out: springboard notches in the stump,
// the saw still lying across the log, a sawbuck and a collapsed lean-to.
function buildWoodcamp(ctx) {
  const P = POI.woodcamp;
  const f = facing(P, -236, 166);
  const b = new GeoBuilder();
  // the felled log, lying across the clearing, its cut end toward the trail
  const L = 13, R = 0.72;
  const a = f.toWorld(-1.5, R * 0.92, 1.2), e = f.toWorld(-1.5 + L * 0.94, R * 0.8 + 0.2, 1.2 - L * 0.34);
  b.beam(a, e, R * 2, PAL.log2, null, 12);
  { // pale saw-cut end grain facing the trail
    const dir = e.clone().sub(a).normalize();
    const m = new THREE.Matrix4().compose(a.clone().addScaledVector(dir, -0.03), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir), V(1, 1, 1));
    b.addGeometry(new THREE.CylinderGeometry(R * 0.97, R * 0.97, 0.06, 14), m, PAL.logEnd);
  }
  for (let i = 0; i < 4; i++) b.boxAt(0.5, 0.06, 0.7, -1.5 + 3 + i * 2.6, R * 1.75 + 0.15 * (i / 4), 1.2 - (3 + i * 2.6) * 0.36, C('#4a6a38').lerp(PAL.log2, 0.4), 0.36, 0, 0.2, f.m); // moss
  // the stump it came from, with two springboard notches
  const sx = 3.4, sz = -2.4;
  b.cylAt(0.86, 1.0, 1.15, 14, sx, 0.55, sz, PAL.log, 0, 0, 0, f.m);
  b.cylAt(0.84, 0.84, 0.04, 14, sx, 1.13, sz, PAL.logEnd, 0, 0, 0, f.m);
  b.boxAt(0.14, 0.1, 0.12, sx - 0.95, 0.75, sz, PAL.black, 0, 0, 0, f.m);
  b.boxAt(0.12, 0.1, 0.14, sx + 0.2, 0.62, sz + 0.98, PAL.black, 0.4, 0, 0, f.m);
  // springboard still jammed in one notch
  b.boxAt(1.4, 0.05, 0.18, sx - 1.6, 0.76, sz, PAL.plankDark, 0, 0, -0.05, f.m);
  // crosscut saw across the log
  const saw = f.toWorld(1.6, R * 1.9, 0.62);
  const sm = mat4(saw.x, saw.y, saw.z, f.rot + 0.36 + 1.2, 1, 1, 1, 0, 0.05);
  b.box(1.9, 0.015, 0.16, sm, C('#6a5a4e'));
  for (const s of [-1, 1]) b.addGeometry(new THREE.CylinderGeometry(0.025, 0.025, 0.3, 6), mat4(s * 1.02, 0.1, 0, 0).premultiply(sm), PAL.plankDark);
  // sawbuck (X-frame) with a short bolt of wood
  for (const z of [-0.35, 0.35]) {
    b.beam(f.toWorld(-3.4, 0, -2.2 + z), f.toWorld(-2.6, 1.0, -2.2 + z), 0.08, PAL.plankDark);
    b.beam(f.toWorld(-2.6, 0, -2.2 + z), f.toWorld(-3.4, 1.0, -2.2 + z), 0.08, PAL.plankDark);
  }
  b.beam(f.toWorld(-3.0, 0.62, -2.9), f.toWorld(-3.0, 0.62, -1.5), 0.3, PAL.log, null, 8);
  // collapsed lean-to: two poles and a sagging roof of split shakes
  b.beam(f.toWorld(-1.2, 0, -4.4), f.toWorld(-1.0, 1.6, -4.0), 0.1, PAL.plankDark);
  b.beam(f.toWorld(1.4, 0, -4.6), f.toWorld(1.2, 1.1, -4.2), 0.1, PAL.plankDark);
  for (let i = 0; i < 7; i++) b.boxAt(0.28, 0.03, 1.5, -1.0 + i * 0.36, 0.95 - i * 0.08, -4.6, C('#6a5038').multiplyScalar(0.8 + (i % 3) * 0.1), 0, -0.9 + i * 0.03, 0.1, f.m);
  // rusted axe head and wedge in the chips
  b.boxAt(0.18, 0.04, 0.1, 2.6, 0.03, -1.1, PAL.rust, 0.7, 0, 0, f.m);
  b.boxAt(0.06, 0.04, 0.16, 2.9, 0.03, -0.8, PAL.rust, 0.2, 0, 0, f.m);
  // wood chips
  for (let i = 0; i < 40; i++) { const r = ctx.rng(), q = ctx.rng() * 6.28; b.boxAt(0.08, 0.015, 0.05, sx + Math.cos(q) * (1.2 + r * 1.8), 0.01, sz + Math.sin(q) * (1.2 + r * 1.8), PAL.logEnd.clone().multiplyScalar(0.7 + ctx.rng() * 0.3), q, 0, 0, f.m); }
  ctx.addMesh(b);
  // colliders: the log as a chain of circles, the stump, the sawbuck
  for (let t = 0; t <= 1.0001; t += 0.08) { const p = a.clone().lerp(e, t); ctx.colliders.addCircle(p.x, p.z, R, -1e9, p.y + R); }
  ctx.colliders.addCircle(f.toWorld(sx, 0, sz).x, f.toWorld(sx, 0, sz).z, 1.0, -1e9, f.y + 1.15);
  ctx.box(f, -3.0, -2.2, 0.5, 0.75, 0, -1, 1.0, { walk: false });
  ctx.interact('woodcamp', f.toWorld(1.6, R * 1.9, 0.62), { label: 'Look at the saw', radius: 2.4, report: true, alsoE: true });
  lilyStone(ctx, 2, { x: f.toWorld(sx, 0, sz).x, z: f.toWorld(sx, 0, sz).z, y: f.y + 1.15 }, f.rot + 0.5);
}

// ------------------------------------------------------------------ FIRE WEATHER STATION (lake meadow, day 2)
function buildWeatherStation(ctx) {
  const P = POI.weather;
  const f = facing(P, -76, 98);
  const b = new GeoBuilder();
  const white = C('#e6e2d6'), whiteD = C('#c8c2b2');
  // fenced square
  for (const [x, z] of [[-2.6, -2.6], [2.6, -2.6], [2.6, 2.6], [-2.6, 2.6]]) b.boxAt(0.12, 1.1, 0.12, x, 0.55, z, PAL.plankDark, 0, 0, 0, f.m);
  for (const [x0, z0, x1, z1] of [[-2.6, -2.6, 2.6, -2.6], [2.6, -2.6, 2.6, 2.6], [-2.6, -2.6, -2.6, 2.6]]) for (const y of [0.45, 0.95]) b.beam(f.toWorld(x0, y, z0), f.toWorld(x1, y, z1), 0.06, PAL.plank);
  // front rail with a gap for the gate (the gate hangs open)
  for (const y of [0.45, 0.95]) { b.beam(f.toWorld(-2.6, y, 2.6), f.toWorld(-0.7, y, 2.6), 0.06, PAL.plank); b.beam(f.toWorld(0.7, y, 2.6), f.toWorld(2.6, y, 2.6), 0.06, PAL.plank); }
  b.boxAt(1.3, 0.7, 0.05, 1.1, 0.6, 3.2, PAL.plank, -1.2, 0, 0, f.m);
  // Stevenson screen: louvered box on four legs, door facing north (away from the sun)
  const sx = -0.8, sz = -0.6;
  for (const [x, z] of [[-0.35, -0.3], [0.35, -0.3], [0.35, 0.3], [-0.35, 0.3]]) b.boxAt(0.06, 1.1, 0.06, sx + x, 0.55, sz + z, whiteD, 0, 0, 0, f.m);
  b.boxAt(0.9, 0.62, 0.72, sx, 1.42, sz, white, 0, 0, 0, f.m);
  b.boxAt(1.0, 0.06, 0.82, sx, 1.78, sz, white, 0, 0, 0, f.m);
  for (let i = 0; i < 6; i++) { b.boxAt(0.92, 0.025, 0.04, sx, 1.18 + i * 0.1, sz + 0.37, whiteD, 0, -0.5, 0, f.m); b.boxAt(0.92, 0.025, 0.04, sx, 1.18 + i * 0.1, sz - 0.37, whiteD, 0, 0.5, 0, f.m); }
  // rain gauge
  b.cylAt(0.1, 0.1, 0.55, 12, 1.3, 0.55, -1.0, C('#9aa0a0'), 0, 0, 0, f.m);
  b.cylAt(0.12, 0.1, 0.06, 12, 1.3, 0.85, -1.0, C('#b8bcbc'), 0, 0, 0, f.m);
  b.boxAt(0.4, 0.3, 0.4, 1.3, 0.15, -1.0, PAL.plankDark, 0, 0, 0, f.m);
  // mast
  b.cylAt(0.05, 0.07, 4.6, 8, 1.4, 2.3, 1.2, C('#8a8e8a'), 0, 0, 0, f.m);
  // fuel stick rack (fire-danger fuel moisture sticks)
  b.boxAt(0.9, 0.05, 0.05, -1.4, 0.6, 1.4, PAL.plankDark, 0, 0, 0, f.m);
  for (let i = 0; i < 4; i++) b.boxAt(0.04, 0.04, 0.5, -1.7 + i * 0.2, 0.62, 1.4, PAL.logEnd, 0, 0, 0, f.m);
  ctx.addMesh(b);
  // spinning anemometer and wind vane on the mast
  const top = f.toWorld(1.4, 4.65, 1.2);
  const cups = new GeoBuilder();
  for (let i = 0; i < 3; i++) { const q = (i / 3) * Math.PI * 2; cups.beam(V(0, 0, 0), V(Math.cos(q) * 0.32, 0, Math.sin(q) * 0.32), 0.015, PAL.metal); cups.addGeometry(new THREE.SphereGeometry(0.06, 8, 6, 0, Math.PI), mat4(Math.cos(q) * 0.32, 0, Math.sin(q) * 0.32, -q), PAL.metal); }
  const cupM = new THREE.Mesh(cups.build(), ctx.mat);
  cupM.position.copy(top);
  cupM.castShadow = true;
  ctx.root.add(cupM);
  const vane = new GeoBuilder();
  vane.boxAt(0.04, 0.04, 0.9, 0, 0, 0, PAL.black);
  vane.boxAt(0.02, 0.24, 0.26, 0, 0, -0.4, PAL.black);
  vane.addGeometry(new THREE.ConeGeometry(0.05, 0.14, 6), mat4(0, 0, 0.5, 0, 1, 1, 1, Math.PI / 2), PAL.black);
  const vaneM = new THREE.Mesh(vane.build(), ctx.mat);
  vaneM.position.copy(top).add(V(0, -0.35, 0));
  ctx.root.add(vaneM);
  let spin = 0, dir = 0;
  ctx.anims.push((dt, g) => {
    if (!g.time) return;
    const w = g.time.w.wind;
    spin += dt * (1.5 + w * 14);
    cupM.rotation.y = spin;
    dir += (Math.sin(g.clock ? g.clock.elapsedTime * 0.13 : 0) * 0.8 + 0.6 - dir) * Math.min(1, dt * 0.8);
    vaneM.rotation.y = dir;
  });
  const sign = textTexture([{ t: 'U.S. FOREST SERVICE', size: 26 }, { t: 'FIRE WEATHER STA. 14', size: 38 }, { t: 'Read daily · 1400 hrs', size: 22 }], { w: 512, h: 200, bg: '#e8e0c8', fg: '#2a3a2a', border: '#3a5a3a' });
  signBoard(ctx.root, sign, f, -1.9, 1.05, 2.66, 0, 1.0, 0.4, { d: 0.03, back: true, edge: '#d8d0b8' });
  // fence colliders (the gate gap stays open)
  ctx.box(f, 0, -2.6, 2.7, 0.08, 0, -1, 1.1, { walk: false });
  ctx.box(f, -2.6, 0, 0.08, 2.7, 0, -1, 1.1, { walk: false });
  ctx.box(f, 2.6, 0, 0.08, 2.7, 0, -1, 1.1, { walk: false });
  ctx.box(f, -1.65, 2.6, 0.95, 0.08, 0, -1, 1.1, { walk: false });
  ctx.box(f, 1.65, 2.6, 0.95, 0.08, 0, -1, 1.1, { walk: false });
  ctx.box(f, sx, sz, 0.48, 0.4, 0, -1, 1.8, { walk: false });
  ctx.colliders.addCircle(f.toWorld(1.3, 0, -1.0).x, f.toWorld(1.3, 0, -1.0).z, 0.25);
  ctx.colliders.addCircle(top.x, top.z, 0.1);
  ctx.interact('weather_station', f.toWorld(sx, 1.4, sz + 0.4), { label: 'Read the instruments', radius: 2.0 });
}

// ------------------------------------------------------------------ OLD DOCK + ROWBOAT (Mirror Lake south shore)
function buildDock(ctx) {
  const P = POI.dock;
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
  for (let z = z0; z < z0 + L; z += 0.24, i++) {
    if (missing.has(i)) continue;
    const sag = Math.max(0, z - z0 - 6) * -0.025;
    b.boxAt(Wd, 0.05, 0.22, 0, deckY + sag + ((i * 13) % 5) * 0.004, z, plankC(i), ((i * 7) % 5 - 2) * 0.008, 0, ((i * 3) % 5 - 2) * 0.006, f.m);
  }
  // stringers and pilings
  for (const x of [-0.7, 0.7]) b.boxAt(0.12, 0.16, L, x, deckY - 0.1, z0 + L / 2, PAL.plankDark, 0, 0, 0, f.m);
  for (let z = z0 + 1.5; z < z0 + L; z += 2.6) for (const x of [-0.8, 0.8]) {
    const p = f.toWorld(x, 0, z), gy = Math.min(heightAt(p.x, p.z), LAKE.level) - 1.5;
    b.cylAt(0.11, 0.13, deckY + 0.3 - gy, 7, x, (deckY + 0.3 + gy) / 2, z, PAL.log2, 0, 0, 0, f.m);
  }
  // mooring post with a frayed rope end
  b.cylAt(0.09, 0.1, 0.9, 7, 0.75, deckY + 0.4, z0 + L - 0.3, PAL.log2, 0, 0, 0, f.m);
  b.beam(f.toWorld(0.75, deckY + 0.7, z0 + L - 0.3), f.toWorld(1.1, LAKE.level + 0.05, z0 + L + 0.4), 0.025, PAL.rope);
  ctx.addMesh(b);
  // overturned rowboat on the bank beside the dock
  const bf = frameAt(f.toWorld(-3.4, 0, z0 - 0.6).x, f.toWorld(-3.4, 0, z0 - 0.6).z, ang + 0.35);
  const hull = new GeoBuilder();
  const hullC = C('#4a6a7a'), keelC = C('#e0d8c4');
  for (let k = 0; k < 9; k++) {
    const t = k / 8, zz = -1.7 + t * 3.4;
    const w = 0.62 * Math.sin(Math.PI * (0.12 + t * 0.76));
    hull.boxAt(w * 2, 0.06, 0.42, 0, 0.5 - Math.abs(t - 0.5) * 0.12, zz, hullC.clone().multiplyScalar(0.85 + (k % 2) * 0.1), 0, 0, 0, bf.m);
    for (const s of [-1, 1]) hull.boxAt(0.05, 0.42, 0.42, s * w, 0.28, zz, hullC.clone().multiplyScalar(0.75), 0, 0, s * 0.35, bf.m);
  }
  hull.boxAt(0.08, 0.06, 3.5, 0, 0.55, 0, keelC, 0, 0, 0, bf.m);
  hull.boxAt(0.06, 0.05, 1.6, 0.9, 0.03, 0.6, PAL.plank, 0.3, 0, 0, bf.m); // oar
  hull.boxAt(0.16, 0.03, 0.4, 0.95, 0.03, 1.45, PAL.plank, 0.3, 0, 0, bf.m);
  ctx.addMesh(hull);
  ctx.box(bf, 0, 0, 0.65, 1.75, 0, -1, 0.6, { walk: false });
  // walkable deck over the water, railings-free; posts block only at the far end
  const mid = f.toWorld(0, 0, z0 + L / 2);
  ctx.colliders.addBox(mid.x, mid.z, Wd / 2, L / 2, ang, -3, deckY + 0.03, { id: 'dock' });
  const post = f.toWorld(0.75, 0, z0 + L - 0.3);
  ctx.colliders.addCircle(post.x, post.z, 0.12, deckY - 1, deckY + 0.9);
  ctx.interact('dock', f.toWorld(0, deckY + 1.0, z0 + 1.5), { label: 'Look at the dock', radius: 2.6, report: true, alsoE: true, size: 0.3 });
  ctx.interact('skip_stone', f.toWorld(0, deckY + 0.6, z0 + L - 0.9), { label: 'Skip a stone', radius: 2.2 });
  const pz = f.toWorld(-1.4, 0, z0 - 0.2);
  lilyStone(ctx, 3, { x: pz.x, z: pz.z }, ang);
}

// ------------------------------------------------------------------ HUNTING STAND (station trail, day 3)
function buildBlind(ctx) {
  const P = POI.blind;
  const f = facing(P, 118, -158);
  const b = new GeoBuilder();
  const H = 3.6;
  for (const [x, z] of [[-0.9, -0.9], [0.9, -0.9], [0.9, 0.9], [-0.9, 0.9]]) b.beam(f.toWorld(x * 1.15, 0, z * 1.15), f.toWorld(x, H + 1.1, z), 0.14, PAL.log2, null, 6);
  // cross bracing
  for (const [ax, az, bx, bz] of [[-0.9, -0.9, 0.9, -0.9], [0.9, -0.9, 0.9, 0.9], [0.9, 0.9, -0.9, 0.9], [-0.9, 0.9, -0.9, -0.9]]) {
    b.beam(f.toWorld(ax * 1.1, 0.4, az * 1.1), f.toWorld(bx * 1.03, H - 0.2, bz * 1.03), 0.06, PAL.plankDark);
  }
  // platform, low walls, roof of corrugated tin
  for (let k = 0; k < 9; k++) b.boxAt(2.0, 0.05, 0.2, 0, H, -0.85 + k * 0.215, PAL.plank.clone().multiplyScalar(0.85 + (k % 3) * 0.06), 0, 0, 0, f.m);
  for (const s of [-1, 1]) { b.boxAt(2.0, 0.7, 0.04, 0, H + 0.4, s * 0.98, PAL.plankDark, 0, 0, 0, f.m); b.boxAt(0.04, 0.7, 2.0, s * 0.98, H + 0.4, 0, PAL.plankDark, 0, 0, 0, f.m); }
  b.boxAt(2.4, 0.04, 2.4, 0, H + 1.6, 0, C('#7a7a72'), 0, 0.12, 0, f.m);
  b.boxAt(0.5, 0.04, 0.5, 0.2, H + 0.45, -0.4, PAL.rust, 0, 0, 0, f.m); // folding seat
  // ladder on the trail side (+z), a gap cut in the front wall
  for (const x of [-0.25, 0.25]) b.beam(f.toWorld(x, 0, 1.9), f.toWorld(x, H + 0.6, 1.02), 0.06, PAL.log2);
  for (let k = 1; k < 11; k++) { const t = k / 11; b.beam(f.toWorld(-0.25, t * (H + 0.6), 1.9 - t * 0.88), f.toWorld(0.25, t * (H + 0.6), 1.9 - t * 0.88), 0.035, PAL.plankDark); }
  ctx.addMesh(b);
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = f.toWorld(x * 1.05, 0, z * 1.05); ctx.colliders.addCircle(p.x, p.z, 0.14); }
  // the platform floor and walls (walkable from up there)
  ctx.box(f, 0, 0, 1.0, 1.0, 0, H - 0.4, H + 0.03, { id: 'blindFloor' });
  for (const s of [-1, 1]) { ctx.box(f, 0, -0.98, 1.0, 0.04, 0, H, H + 0.8, { walk: false }); ctx.box(f, s * 0.98, 0, 0.04, 1.0, 0, H, H + 0.8, { walk: false }); }
  ctx.box(f, -0.65, 0.98, 0.35, 0.04, 0, H, H + 0.8, { walk: false });
  ctx.box(f, 0.65, 0.98, 0.35, 0.04, 0, H, H + 0.8, { walk: false });
  const up = { x: f.toWorld(0, 0, 0.35).x, z: f.toWorld(0, 0, 0.35).z, y: f.y + H + 0.03, yaw: f.rot };
  const down = { x: f.toWorld(0, 0, 2.6).x, z: f.toWorld(0, 0, 2.6).z, yaw: f.rot + Math.PI };
  POI.blind.up = up; POI.blind.down = down;
  ctx.interact('blind_up', f.toWorld(0, 1.4, 1.75), { label: 'Climb the ladder', radius: 1.8 });
  ctx.interact('blind_down', f.toWorld(0, H + 0.5, 0.95), { label: 'Climb down', radius: 1.2 });
}

// ------------------------------------------------------------------ BEAVER DAM (Kestrel Creek, day 3)
function buildBeaverDam(ctx) {
  const W = buildWorld();
  const c = W.creeks[0];
  // nearest creek point and its direction
  let bi = 0, bd = 1e9;
  c.line.forEach(([x, z], i) => { const d = Math.hypot(x - POI.beaver.x, z - POI.beaver.z); if (d < bd) { bd = d; bi = i; } });
  const [cx, cz] = c.line[bi], [nx, nz] = c.line[Math.min(c.line.length - 1, bi + 1)];
  const along = Math.atan2(nx - cx, nz - cz);
  const f = frameAt(cx, cz, along, c.bed[bi] + 0.3);
  const b = new GeoBuilder();
  const stick = (i) => (i % 3 ? C('#6a5440') : C('#8a7458')).clone().multiplyScalar(0.7 + ((i * 17) % 7) * 0.05);
  // the dam: a curved bank of sticks and mud across the channel
  for (let i = 0; i < 120; i++) {
    const u = (ctx.rng() - 0.5) * 9, h = ctx.rng() * 0.9 * (1 - Math.abs(u) / 6);
    const zz = Math.cos(u * 0.25) * 0.8 - 0.5 + (ctx.rng() - 0.5) * 0.8;
    const a = f.toWorld(u, h, zz), q = ctx.rng() * 6.28, len = 0.6 + ctx.rng() * 1.3;
    b.beam(a, a.clone().add(V(Math.cos(q) * len, (ctx.rng() - 0.5) * 0.4, Math.sin(q) * len)), 0.04 + ctx.rng() * 0.05, stick(i), null, 4);
  }
  b.addGeometry(blobGeometry(1, 1, ctx.rng, 0.2, 0.35), mat4(0, 0, 0, 0, 4.6, 1, 1.1).premultiply(f.m), C('#4a3c2c'));
  // the lodge: a dome of sticks on the near bank
  const lx = 3.6, lz = 2.2;
  b.addGeometry(blobGeometry(1, 1, ctx.rng, 0.25, 0.6), mat4(lx, 0.3, lz, 0, 1.8, 1.6, 1.6).premultiply(f.m), C('#4e3e2e'));
  for (let i = 0; i < 70; i++) {
    const q = ctx.rng() * 6.28, r = ctx.rng() * 1.6, hgt = Math.sqrt(Math.max(0, 1 - (r / 1.7) ** 2)) * 1.2;
    const a = f.toWorld(lx + Math.cos(q) * r, 0.3 + hgt, lz + Math.sin(q) * r);
    b.beam(a, a.clone().add(V(Math.cos(q + 1.4) * 0.9, -0.3, Math.sin(q + 1.4) * 0.9)), 0.04, stick(i + 7), null, 4);
  }
  // gnawed stumps (pencil points)
  for (const [x, z] of [[-4.5, 3.4], [5.8, -2.6], [6.4, 3.8]]) {
    const p = f.toWorld(x, 0, z), gy = heightAt(p.x, p.z);
    b.cylAt(0.13, 0.15, 0.35, 8, p.x, gy + 0.17, p.z, PAL.log);
    b.addGeometry(new THREE.ConeGeometry(0.13, 0.22, 8), mat4(p.x, gy + 0.45, p.z), PAL.logEnd);
  }
  ctx.addMesh(b);
  const lp = f.toWorld(lx, 0, lz);
  ctx.colliders.addCircle(lp.x, lp.z, 1.7, -1e9, f.y + 1.6);
  POI.beaver.y = f.y;
  ctx.interact('beaver', f.toWorld(0, 0.8, 0), { label: 'Look at the dam', radius: 3.0, report: true, alsoE: true, size: 0.5 });
  const sp = f.toWorld(lx - 1.4, 0, lz + 1.1);
  lilyStone(ctx, 4, { x: sp.x, z: sp.z }, along);
}

// ------------------------------------------------------------------ HOLLIS HOMESTEAD (reservoir trail, day 4)
// A stone chimney standing alone over a foundation, an iron bedstead, an old apple tree, a fallen sign.
function buildHomestead(ctx) {
  const P = POI.homestead;
  const f = facing(P, -70, 276);
  const b = new GeoBuilder();
  const stone = (k) => PAL.stone.clone().multiplyScalar(0.72 + ((k * 31) % 9) * 0.04);
  // foundation outline
  const fw = 3.4, fd = 2.8;
  let k = 0;
  for (const [x0, z0, x1, z1] of [[-fw, -fd, fw, -fd], [fw, -fd, fw, fd], [fw, fd, -fw, fd], [-fw, fd, -fw, -fd]]) {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.5);
    for (let i = 0; i < n; i++) { const t = i / n; b.boxAt(0.46, 0.3 + ((k * 7) % 3) * 0.08, 0.4, x0 + (x1 - x0) * t, 0.12, z0 + (z1 - z0) * t, stone(k++), Math.atan2(x1 - x0, z1 - z0) + ((k % 3) - 1) * 0.1, 0, 0, f.m); }
  }
  // chimney at the back wall: hearth, tapering stack
  const cxz = [0, -fd - 0.1];
  for (let row = 0; row < 18; row++) {
    const y = 0.15 + row * 0.3, w = row < 5 ? 1.7 : row < 7 ? 1.7 - (row - 5) * 0.35 : 1.0, d = row < 5 ? 1.0 : 0.8;
    for (let i = 0; i < 3; i++) b.boxAt(w / 3 - 0.02, 0.28, d, cxz[0] - w / 3 + i * (w / 3), y, cxz[1], stone(row * 3 + i), ((row + i) % 3 - 1) * 0.03, 0, 0, f.m);
  }
  b.boxAt(0.9, 0.75, 0.4, 0, 0.5, cxz[1] + 0.32, PAL.black, 0, 0, 0, f.m); // hearth opening
  b.boxAt(1.9, 0.12, 0.5, 0, 1.0, cxz[1] + 0.45, C('#7a5a3c'), 0, 0, 0, f.m); // mantel
  b.boxAt(1.2, 0.08, 0.7, 0, 0.04, cxz[1] + 0.75, stone(99), 0, 0, 0, f.m); // hearthstone
  // iron bedstead, rusted, in the weeds
  const bx = 1.8, bz = 0.6;
  for (const [x, z] of [[-0.45, -0.95], [0.45, -0.95], [0.45, 0.95], [-0.45, 0.95]]) b.cylAt(0.025, 0.025, z < 0 ? 1.0 : 0.7, 6, bx + x, z < 0 ? 0.5 : 0.35, bz + z, PAL.rust, 0, 0, 0, f.m);
  for (const z of [-0.95, 0.95]) for (const y of [0.3, z < 0 ? 0.95 : 0.65]) b.beam(f.toWorld(bx - 0.45, y, bz + z), f.toWorld(bx + 0.45, y, bz + z), 0.03, PAL.rust);
  for (const x of [-0.45, 0.45]) b.beam(f.toWorld(bx + x, 0.3, bz - 0.95), f.toWorld(bx + x, 0.3, bz + 0.95), 0.03, PAL.rust);
  for (let i = 0; i < 7; i++) b.beam(f.toWorld(bx - 0.45, 0.3, bz - 0.8 + i * 0.27), f.toWorld(bx + 0.45, 0.3, bz - 0.8 + i * 0.27), 0.01, PAL.rust);
  // enamel basin, cracked crock
  b.cylAt(0.22, 0.14, 0.12, 12, -1.8, 0.06, 1.2, PAL.enamel, 0, 0, 0.2, f.m);
  b.cylAt(0.13, 0.15, 0.32, 10, -2.3, 0.16, -0.8, C('#a89878'), 0, 0, 0, f.m);
  // old apple tree beyond the foundation
  const at = f.toWorld(-5.6, 0, 3.6), ay = heightAt(at.x, at.z);
  b.beam(V(at.x, ay, at.z), V(at.x + 0.4, ay + 1.6, at.z + 0.2), 0.42, PAL.log2, null, 7);
  b.beam(V(at.x + 0.4, ay + 1.5, at.z + 0.2), V(at.x + 1.6, ay + 2.6, at.z + 0.6), 0.24, PAL.log2, null, 6);
  b.beam(V(at.x + 0.4, ay + 1.5, at.z + 0.2), V(at.x - 0.9, ay + 2.8, at.z - 0.4), 0.22, PAL.log2, null, 6);
  for (const [dx, dy, dz, r] of [[0.9, 3.1, 0.5, 1.6], [-0.6, 3.3, -0.3, 1.5], [0.2, 3.9, 0.1, 1.3]]) b.addGeometry(blobGeometry(r, 1, ctx.rng, 0.3, 0.75), mat4(at.x + dx, ay + dy, at.z + dz), C('#5a7a3a'));
  for (let i = 0; i < 26; i++) { const q = ctx.rng() * 6.28, r = 1.2 + ctx.rng() * 0.8, h = 2.7 + ctx.rng() * 1.5; b.addGeometry(new THREE.SphereGeometry(0.07, 5, 4), mat4(at.x + 0.2 + Math.cos(q) * r, ay + h, at.z + Math.sin(q) * r), C('#b8402a')); }
  for (let i = 0; i < 6; i++) { const q = ctx.rng() * 6.28, r = 0.8 + ctx.rng() * 2; b.addGeometry(new THREE.SphereGeometry(0.06, 5, 4), mat4(at.x + Math.cos(q) * r, ay + 0.05, at.z + Math.sin(q) * r), C('#8a3a20')); }
  // broken fence line toward the trail
  for (let i = 0; i < 6; i++) { const lean = ((i * 5) % 3 - 1) * 0.2; b.boxAt(0.12, 1.0 - (i % 3) * 0.2, 0.12, -5 + i * 1.9, 0.45, 5.6, PAL.log2, 0, lean, lean * 0.5, f.m); }
  b.beam(f.toWorld(-5, 0.75, 5.6), f.toWorld(-1.2, 0.6, 5.6), 0.06, PAL.plankDark);
  ctx.addMesh(b);
  // the fallen hand-carved sign
  const st = textTexture([{ t: 'HOLLIS', size: 70 }, { t: '1912', size: 40 }], { w: 512, h: 220, bg: '#6a5038', fg: '#e8d8b0', border: '#4a3020' });
  signBoard(ctx.root, st, f, 2.8, 0.12, 4.6, 0.3, 1.3, 0.55, { d: 0.06 });
  ctx.root.children[ctx.root.children.length - 1].rotation.x = -1.35;
  // colliders
  ctx.box(f, 0, cxz[1], 0.9, 0.55, 0, -1, 5.6, { walk: false });
  ctx.box(f, bx, bz, 0.5, 1.0, 0, -1, 1.0, { walk: false });
  ctx.colliders.addCircle(at.x + 0.2, at.z + 0.1, 0.35);
  ctx.interact('homestead', f.toWorld(0, 1.4, cxz[1] + 0.8), { label: 'Look at the chimney', radius: 3.0, report: true, alsoE: true, size: 0.4 });
  ctx.interact('homestead_sign', f.toWorld(2.8, 0.3, 4.6), { label: 'Read the sign', radius: 2.0 });
  ctx.interact('apple_tree', V(at.x + 0.3, ay + 1.6, at.z + 0.2), { label: 'Pick an apple', radius: 2.6, size: 0.4 });
  const sp = f.toWorld(0.35, 0, cxz[1] + 0.85);
  lilyStone(ctx, 5, { x: sp.x, z: sp.z, y: f.y + 0.08 }, f.rot + Math.PI);
}

// ------------------------------------------------------------------ ORE CART + RAILS (into the mine, day 5)
function buildOreCart(ctx) {
  const W = buildWorld();
  const path = W.paths.find((p) => p.id === 'mine');
  const b = new GeoBuilder();
  const rail = C('#5a4a40'), tie = C('#4a3a2c');
  // rails along the last stretch of the mine trail, then straight into the tunnel mouth
  const pts = path.line.filter(([x]) => x < -196).map(([x, z]) => V(x, 0, z));
  pts.push(V(MINE.mouth.x, 0, MINE.mouth.z + 6), V(MINE.mouth.x, 0, MINE.mouth.z - 2));
  const pos = (p) => V(p.x, p.z > MINE.mouth.z - 3 && Math.hypot(p.x - MINE.mouth.x, p.z - MINE.mouth.z) < 9 ? POI.mine.floor + 0.04 : heightAt(p.x, p.z) + 0.04, p.z);
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pos(pts[i]), e = pos(pts[i + 1]);
    const d = e.clone().sub(a); const len = Math.hypot(d.x, d.z);
    const nx = -d.z / len, nz = d.x / len;
    for (const s of [-0.46, 0.46]) b.beam(V(a.x + nx * s, a.y + 0.07, a.z + nz * s), V(e.x + nx * s, e.y + 0.07, e.z + nz * s), 0.06, rail);
    for (let t = (0.7 - acc) / len; t < 1; t += 0.7 / len) {
      const p = a.clone().lerp(e, t);
      b.boxAt(1.3, 0.06, 0.18, p.x, p.y, p.z, tie.clone().multiplyScalar(0.8 + ((i * 7 + Math.round(t * 10)) % 5) * 0.06), Math.atan2(d.x, d.z));
    }
    acc = (acc + len) % 0.7;
  }
  ctx.addMesh(b, { cast: false });
  // the cart, parked on the rails, half full of rock
  const P = POI.orecart;
  let bi = 0, bd = 1e9;
  pts.forEach((p, i) => { const d = Math.hypot(p.x - P.x, p.z - P.z); if (d < bd) { bd = d; bi = i; } });
  const a = pts[Math.min(bi, pts.length - 2)], e = pts[Math.min(bi, pts.length - 2) + 1];
  const f = frameAt(P.x, P.z, Math.atan2(e.x - a.x, e.z - a.z), heightAt(P.x, P.z) + 0.1);
  const c = new GeoBuilder();
  const iron = C('#5e4a3e');
  for (const [x, z] of [[-0.46, -0.5], [0.46, -0.5], [-0.46, 0.5], [0.46, 0.5]]) c.cylAt(0.2, 0.2, 0.06, 12, x, 0.2, z, PAL.iron, 0, 0, Math.PI / 2, f.m);
  c.boxAt(0.8, 0.12, 1.3, 0, 0.36, 0, PAL.iron, 0, 0, 0, f.m);
  c.boxAt(1.0, 0.06, 1.5, 0, 0.45, 0, iron, 0, 0, 0, f.m);
  for (const s of [-1, 1]) { c.boxAt(0.06, 0.6, 1.5, s * 0.6, 0.76, 0, iron, 0, 0, s * -0.2, f.m); c.boxAt(1.2, 0.6, 0.06, 0, 0.76, s * 0.75, iron.clone().multiplyScalar(0.9), 0, s * 0.15, 0, f.m); }
  c.addGeometry(blobGeometry(0.55, 1, ctx.rng, 0.35, 0.5), mat4(0, 0.95, 0).premultiply(f.m), PAL.stoneDark);
  c.boxAt(0.6, 0.04, 0.04, 0, 0.42, 0.95, PAL.iron, 0, 0, 0, f.m);
  ctx.addMesh(c);
  ctx.box(f, 0, 0, 0.65, 0.8, 0, -1, 1.1, { walk: false });
  ctx.interact('orecart', f.toWorld(0, 1.0, 0.8), { label: 'Look at the ore cart', radius: 2.2, report: true, alsoE: true });
}

// ------------------------------------------------------------------ BURNED FIRE TRUCK (in the '79 burn)
function buildBurnTruck(ctx) {
  const P = POI.burntruck;
  const f = facing(P, 134.3, -351.7);
  const t = frameAt(P.x, P.z, f.rot + 1.1);
  const b = new GeoBuilder();
  // chassis on bare rims, settled into the ash at a tilt
  const tilt = new THREE.Matrix4().makeRotationZ(0.06).premultiply(t.m);
  b.boxAt(2.0, 0.25, 5.6, 0, 0.55, 0, charred, 0, 0, 0, tilt);
  b.boxAt(2.0, 1.1, 1.7, 0, 1.25, 1.9, char2, 0, 0, 0, tilt); // cab
  b.boxAt(1.9, 0.7, 0.05, 0, 1.45, 2.76, PAL.black, 0, -0.25, 0, tilt); // empty windscreen
  b.boxAt(1.96, 0.75, 1.0, 0, 1.4, 1.95, PAL.black, 0, 0, 0, tilt);
  b.boxAt(2.05, 0.6, 1.2, 0, 0.85, 2.95, charred, 0, 0, 0, tilt); // hood
  b.boxAt(2.1, 1.1, 3.4, 0, 1.15, -1.0, C('#4a2a22'), 0, 0, 0, tilt); // pump body, the red long gone to rust-black
  b.boxAt(1.9, 0.08, 3.2, 0, 1.74, -1.0, charred, 0, 0, 0.04, tilt);
  for (let i = 0; i < 5; i++) b.boxAt(0.05, 0.8, 0.5, 1.06, 1.1, -2.3 + i * 0.65, i % 2 ? char2 : C('#5a3428'), 0, 0, 0, tilt); // compartment doors
  b.cylAt(0.35, 0.35, 1.3, 10, -0.4, 1.95, -1.2, ash, 0, 0, Math.PI / 2, tilt); // hose reel
  for (const [x, z] of [[-1.0, 2.0], [1.0, 2.0], [-1.0, -1.6], [1.0, -1.6], [-1.0, -2.4], [1.0, -2.4]]) b.cylAt(0.32, 0.32, 0.22, 10, x, 0.32, z, PAL.iron, 0, 0, Math.PI / 2, tilt);
  b.boxAt(1.0, 0.08, 0.3, 0, 1.35, 2.82, C('#8a7a62'), 0, 0, 0, tilt); // stencil plate
  // a crew helmet half buried, shovel handle burned to a stub
  b.addGeometry(new THREE.SphereGeometry(0.17, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat4(2.2, 0.02, 1.6, 0, 1, 1, 1, 0.3).premultiply(t.m), C('#b89a40'));
  b.boxAt(0.4, 0.02, 0.24, 2.2, 0.01, 1.6, C('#9a8030'), 0, 0, 0, t.m);
  b.boxAt(0.25, 0.03, 0.3, -2.0, 0.02, -2.4, PAL.rust, 0.5, 0, 0, t.m);
  b.beam(t.toWorld(-2.0, 0.03, -2.2), t.toWorld(-2.1, 0.12, -1.5), 0.04, charred);
  ctx.addMesh(b);
  const plate = textTexture([{ t: 'U S F S', size: 60 }, { t: 'ENGINE 22', size: 34 }], { w: 512, h: 160, bg: '#4a4238', fg: '#a89a80' });
  signBoard(ctx.root, plate, t, 0, 1.36, 2.86, 0, 0.9, 0.26, { d: 0.02 });
  ctx.box(t, 0, 0, 1.1, 3.0, 0, -1, 2.0, { walk: false });
  ctx.interact('burntruck', t.toWorld(1.3, 1.2, 1.0), { label: 'Look at the truck', radius: 2.6, report: true, alsoE: true, size: 0.4 });
}

// ------------------------------------------------------------------ SUPPLY CRATE at the road gate (day 2)
function buildSupplyCrate(ctx) {
  const P = POI.trailhead;
  const f = frameAt(P.x - 14, P.z + 15, 0.75 + 0.3);
  const b = new GeoBuilder();
  const wood = C('#a8885c');
  b.boxAt(0.9, 0.6, 0.6, 0, 0.3, 0, wood, 0, 0, 0, f.m);
  for (const y of [0.08, 0.52]) b.boxAt(0.92, 0.08, 0.62, 0, y, 0, wood.clone().multiplyScalar(0.8), 0, 0, 0, f.m);
  b.boxAt(0.94, 0.04, 0.64, 0, 0.62, 0, wood.clone().multiplyScalar(0.9), 0, 0, 0, f.m);
  b.boxAt(0.3, 0.004, 0.2, 0.15, 0.645, 0.05, PAL.paper, 0.2, 0, 0, f.m); // a note taped on top
  const m = ctx.addMesh(b);
  m.visible = false;
  ctx.dynamic.supply_crate = m;
  POI.crate = { x: f.x, z: f.z, y: f.y };
  const cc = ctx.box(f, 0, 0, 0.47, 0.32, 0, -1, 0.66, { walk: false });
  cc.enabled = false;
  ctx.dynamic.crateCollider = cc;
  const it = ctx.interact('supply_crate', f.toWorld(0, 0.65, 0), { label: 'Pick up the supply crate', radius: 2.0 });
  it.enabled = false;
}

export { waterShapeD };
