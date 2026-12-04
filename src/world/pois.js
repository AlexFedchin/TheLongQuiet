import { down } from '../input.js';
// Side points of interest along the long walks: things to stop for, read, report to June, and a few of Lily's
// hidden treasures. Story hooks (thoughts, reports, side quests) live in src/story/side.js; this file only builds
// the geometry, colliders and interactables.
import * as THREE from 'three';
import { GeoBuilder } from '../engine/geo.js';
import { POI, pathAt, waterShapeD } from './layout.js';
import { PAL, C, V, frameAt } from './propkit.js';
import { axe, logRound, halfRound } from './firewood.js';
import { lilyStone, buildWoodcamp, buildWeatherStation, buildDock, buildBlind, buildBeaverDam, buildHomestead, buildOreCart, buildBurnTruck } from './sites.js';

export function buildPOIs(ctx) {
  // every solid collider the side content adds must stay off the trails: warn (shows in the capture log) if one doesn't
  const col = ctx.colliders, addC = col.addCircle, addB = col.addBox;
  const near = (x, z) => pathAt(x, z).d < 1.0;
  col.addCircle = function (x, z, r, ...rest) { if (near(x, z) || pathAt(x, z).d < r + 0.9) console.warn(`[POI] collider circle on a trail at ${x.toFixed(1)}, ${z.toFixed(1)} (r ${r.toFixed(2)}, trail ${pathAt(x, z).d.toFixed(2)} m)`); return addC.call(this, x, z, r, ...rest); };
  col.addBox = function (cx, cz, hw, hd, ry, y0, y1, opts = {}) {
    if (opts.walk === false) {
      const c = Math.cos(ry), s = Math.sin(ry);
      for (const [u, v] of [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) {
        const x = cx + u * hw * c + v * hd * s, z = cz - u * hw * s + v * hd * c;
        if (near(x, z)) { console.warn(`[POI] collider box on a trail at ${x.toFixed(1)}, ${z.toFixed(1)} (trail ${pathAt(x, z).d.toFixed(2)} m)`); break; }
      }
    }
    return addB.call(this, cx, cz, hw, hd, ry, y0, y1, opts);
  };
  try { buildSites(ctx); } finally { col.addCircle = addC; col.addBox = addB; }
  buildSupplyCrate(ctx);
  buildChores(ctx);
}

function buildSites(ctx) {
  buildWoodcamp(ctx);
  buildWeatherStation(ctx);
  buildDock(ctx);
  buildBlind(ctx);
  buildBeaverDam(ctx);
  buildHomestead(ctx);
  buildOreCart(ctx);
  buildBurnTruck(ctx);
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
    const chopping = !!g.target && g.state === 'play' && g.target.it === chopIt && g.target.prompt && g.target.prompt.hold && down(g.player.keys, 'interact') && g.holdT > 0;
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
    const cooking = !!g.target && g.state === 'play' && g.target.it.id === 'cook' && g.target.prompt && g.target.prompt.hold && down(g.player.keys, 'interact') && g.holdT > 0;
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
