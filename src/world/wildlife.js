// Life in the basin: hares, deer, chipmunks and a porcupine that wander near the player (and bolt when you come too
// close), butterflies over the meadows, and aspen leaves drifting down under the birch stands.
// Animals spawn out of sight around the player and are recycled when left far behind, so only a handful exist at once.
import * as THREE from 'three';
import { GeoBuilder, mat4, blobGeometry } from '../engine/geo.js';
import { heightAt, normalAt, waterLevelAt, meadowAt, pathAt, POI, PLAY_RADIUS, insideMine } from './layout.js';
import { densityAt } from './terrain.js';
import { makeRng } from './noise.js';
import { patchMaterial } from '../engine/atmosphere.js';

const C = (h) => new THREE.Color(h);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
let sharedMat = null; // one fog-patched material for every animal (they spawn after the scene was patched)
const mat = () => (sharedMat ||= patchMaterial(new THREE.MeshLambertMaterial({ vertexColors: true })));

// ---------------------------------------------------------------- models (each part a mesh so it can move)
function part(geoFn, parent, x = 0, y = 0, z = 0) {
  const b = new GeoBuilder();
  geoFn(b);
  const m = new THREE.Mesh(b.build(), parent.userData.mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.userData.mat = parent.userData.mat;
  parent.add(m);
  return m;
}
const ell = (b, rx, ry, rz, x, y, z, col, rng, rough = 0.06) => b.addGeometry(blobGeometry(1, 1, rng, rough, 1), mat4(x, y, z, 0, rx, ry, rz), col);

function hareModel(rng) {
  const g = new THREE.Group();
  g.userData.mat = mat();
  const fur = C('#7a6650'), furD = C('#5a4a3a'), belly = C('#c8b8a0'), dark = C('#1a1612');
  const body = part((b) => { ell(b, 0.13, 0.12, 0.2, 0, 0, 0, fur, rng); ell(b, 0.1, 0.08, 0.14, 0, -0.04, 0.02, belly, rng); ell(b, 0.05, 0.05, 0.05, 0, 0.04, 0.2, C('#e8e0d4'), rng); }, g, 0, 0.17, 0);
  const head = part((b) => { ell(b, 0.075, 0.075, 0.095, 0, 0, 0, fur, rng); ell(b, 0.015, 0.015, 0.015, 0.055, 0.02, -0.04, dark, rng, 0); ell(b, 0.015, 0.015, 0.015, -0.055, 0.02, -0.04, dark, rng, 0); ell(b, 0.02, 0.016, 0.02, 0, -0.01, -0.095, C('#4a3a30'), rng, 0); }, body, 0, 0.09, -0.2);
  const ears = [-1, 1].map((s) => part((b) => { b.boxAt(0.045, 0.16, 0.018, 0, 0.08, 0, furD); b.boxAt(0.03, 0.12, 0.004, 0, 0.08, -0.01, C('#b8987a')); }, head, s * 0.035, 0.05, 0.02));
  const hind = [-1, 1].map((s) => part((b) => { ell(b, 0.05, 0.07, 0.09, 0, 0, 0, fur, rng); b.boxAt(0.04, 0.03, 0.14, 0, -0.07, -0.03, furD); }, g, s * 0.085, 0.1, 0.1));
  const fore = [-1, 1].map((s) => part((b) => { b.boxAt(0.035, 0.12, 0.035, 0, -0.05, 0, fur); }, g, s * 0.06, 0.11, -0.14));
  ears.forEach((e, i) => { e.rotation.x = -0.25; e.rotation.z = (i ? -1 : 1) * 0.15; });
  return { g, body, head, ears, hind, fore };
}

function deerModel(rng) {
  // a mule deer in summer coat: grey-tan, pale belly and rump, big oval ears, dark forehead, white throat; legs with a
  // real knee in front and a backward hock behind, thin cannons, dark hooves
  const g = new THREE.Group();
  g.userData.mat = mat();
  const coat = C('#7e6852'), coatD = C('#5e4c3c'), coatL = C('#94806a'), pale = C('#d6cab6'), dark = C('#1e1814'), ear = C('#6e5c4a');
  const body = part((b) => {
    ell(b, 0.29, 0.31, 0.68, 0, 0, 0, coat, rng, 0.04);
    ell(b, 0.27, 0.32, 0.3, 0, 0.04, -0.42, coat, rng, 0.03); // deep chest
    ell(b, 0.2, 0.26, 0.24, 0, 0.1, -0.5, coatL, rng, 0.03); // shoulders
    for (const s of [-1, 1]) ell(b, 0.13, 0.28, 0.26, s * 0.15, 0.02, 0.45, coat, rng, 0.03); // haunches
    ell(b, 0.21, 0.13, 0.42, 0, -0.19, -0.02, pale, rng, 0.02);  // pale belly
    ell(b, 0.15, 0.17, 0.07, 0, 0.06, 0.68, pale, rng, 0.02); // white rump patch
  }, g, 0, 1.02, 0);
  const neck = part((b) => {
    b.beam(V(0, 0, 0), V(0, 0.26, -0.13), 0.27, coat, null, 8);
    b.beam(V(0, 0.24, -0.12), V(0, 0.5, -0.26), 0.19, coat, null, 8);
    ell(b, 0.1, 0.12, 0.08, 0, 0.36, -0.29, pale, rng, 0.02); // throat patch
  }, body, 0, 0.12, -0.55);
  const head = part((b) => {
    ell(b, 0.095, 0.105, 0.15, 0, 0.01, -0.06, coat, rng, 0.03); // skull
    ell(b, 0.062, 0.07, 0.12, 0, -0.03, -0.21, coatL, rng, 0.02); // tapering muzzle
    ell(b, 0.07, 0.05, 0.08, 0, 0.07, -0.1, coatD, rng, 0.02); // dark forehead
    ell(b, 0.045, 0.04, 0.04, 0, -0.04, -0.32, dark, rng, 0); // nose
    ell(b, 0.05, 0.025, 0.05, 0, -0.08, -0.26, pale, rng, 0.01); // chin
    for (const s of [-1, 1]) {
      ell(b, 0.018, 0.02, 0.02, s * 0.085, 0.03, -0.1, dark, rng, 0); // eyes
      // big mule-deer ears: flat ovals, angled out
      b.addGeometry(blobGeometry(1, 1, rng, 0.02, 1), mat4(s * 0.12, 0.14, 0.04, 0, 0.075, 0.13, 0.02, -0.2, s * -0.75), ear);
    }
  }, neck, 0, 0.5, -0.24);
  const legs = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.17, 0.92, sz * 0.5);
    g.add(pivot);
    pivot.userData.mat = g.userData.mat;
    part((b) => {
      if (sz < 0) { // fore: forearm, knee, cannon
        b.beam(V(0, 0.08, 0), V(0, -0.42, -0.01), 0.12, coat, null, 7);
        ell(b, 0.05, 0.05, 0.05, 0, -0.43, -0.01, coatD, rng, 0);
        b.beam(V(0, -0.43, -0.01), V(0, -0.86, 0), 0.052, coatD, null, 5);
      } else { // hind: thigh down and back to the hock, then the long cannon forward to the hoof
        b.beam(V(0, 0.08, -0.02), V(0, -0.36, 0.13), 0.16, coat, null, 7);
        ell(b, 0.05, 0.06, 0.06, 0, -0.37, 0.13, coatD, rng, 0);
        b.beam(V(0, -0.37, 0.13), V(0, -0.86, 0.02), 0.055, coatD, null, 5);
      }
      ell(b, 0.04, 0.035, 0.05, 0, -0.875, -0.015, dark, rng, 0); // hoof
    }, pivot);
    return pivot;
  });
  const tail = part((b) => { b.boxAt(0.07, 0.15, 0.04, 0, -0.06, 0, pale); b.boxAt(0.045, 0.05, 0.045, 0, -0.14, 0, dark); }, body, 0, 0.18, 0.72);
  return { g, body, neck, head, legs, tail };
}

function chipmunkModel(rng) {
  const g = new THREE.Group();
  g.userData.mat = mat();
  const fur = C('#7a5a3e'), stripe = C('#2a1e16'), light = C('#d8c6a8');
  const body = part((b) => {
    ell(b, 0.045, 0.045, 0.085, 0, 0, 0, fur, rng, 0.03);
    for (const s of [-1, 0, 1]) b.boxAt(0.012, 0.006, 0.13, s * 0.022, 0.043, 0, s ? light : stripe);
  }, g, 0, 0.055, 0);
  const head = part((b) => { ell(b, 0.035, 0.034, 0.042, 0, 0, 0, fur, rng, 0.02); for (const s of [-1, 1]) ell(b, 0.008, 0.008, 0.008, s * 0.025, 0.012, -0.022, stripe, rng, 0); }, body, 0, 0.02, -0.085);
  const tail = part((b) => { b.beam(V(0, 0, 0), V(0, 0.08, 0.07), 0.028, C('#5a4232'), null, 5); }, body, 0, 0.01, 0.08);
  return { g, body, head, tail };
}

function porcupineModel(rng) {
  const g = new THREE.Group();
  g.userData.mat = mat();
  const fur = C('#3a3028'), quill = C('#b8a890'), quillD = C('#4a3e32'), face = C('#2a221c');
  const body = part((b) => {
    ell(b, 0.2, 0.17, 0.3, 0, 0, 0, fur, rng, 0.08);
    // quills: many thin spikes over the back, pale tips
    const r = makeRng(77);
    for (let i = 0; i < 140; i++) {
      const u = r() * Math.PI * 2, v = r() * 1.2;
      const nx = Math.cos(u) * Math.sin(v), ny = Math.cos(v), nz = Math.sin(u) * Math.sin(v) * 1.2 + 0.15;
      if (ny < 0.05) continue;
      const base = V(nx * 0.18, ny * 0.15, nz * 0.26);
      const tip = base.clone().add(V(nx * 0.16, ny * 0.12 + 0.03, nz * 0.18 + 0.05));
      b.beam(base, tip, 0.012, r() < 0.5 ? quill : quillD, null, 3);
    }
  }, g, 0, 0.19, 0);
  const head = part((b) => { ell(b, 0.08, 0.075, 0.1, 0, 0, 0, face, rng, 0.04); ell(b, 0.03, 0.025, 0.03, 0, -0.02, -0.09, C('#141010'), rng, 0); }, body, 0, -0.03, -0.3);
  const feet = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => part((b) => { b.boxAt(0.05, 0.08, 0.07, 0, -0.04, 0, face); }, g, sx * 0.12, 0.08, sz * 0.15));
  return { g, body, head, feet };
}

// ---------------------------------------------------------------- behaviour
// stride: metres travelled per gait cycle (walk, run), so legs and hops keep pace with the ground instead of a clock;
// every: least seconds between two spawns of the kind (a deer is an occasion, not a herd)
const KINDS = {
  hare: { model: hareModel, walk: 1.2, run: 6.5, flee: 8, radius: 0.15, hop: true, scale: 1.25, stride: [0.55, 1.9], every: 45 },
  deer: { model: deerModel, walk: 0.9, run: 8, flee: 22, radius: 0.5, scale: 1.2, stride: [1.5, 4.2], every: 300 },
  chipmunk: { model: chipmunkModel, walk: 1.5, run: 3.5, flee: 5, radius: 0.08, dart: true, stride: [0.18, 0.32], every: 40 },
  porcupine: { model: porcupineModel, walk: 0.35, run: 0.55, flee: 4, radius: 0.25, waddle: true, stride: [0.22, 0.26], every: 240 },
};

function habitat(kind, x, z) {
  if (Math.hypot(x, z) > PLAY_RADIUS - 20 || insideMine(x, z, 4)) return false;
  const wl = waterLevelAt(x, z);
  if (wl > -1e8 && heightAt(x, z) < wl + 0.2) return false;
  if (normalAt(x, z)[1] < 0.84) return false;
  for (const k of ['cabin', 'station', 'damHouse', 'mine']) if (Math.hypot(x - POI[k].x, z - POI[k].z) < 14) return false;
  const d = densityAt(x, z), m = meadowAt(x, z);
  if (kind === 'hare') return m > 0.25 || (d > 0.15 && d < 0.65);
  if (kind === 'deer') return m > 0.4;
  if (kind === 'chipmunk' || kind === 'porcupine') return d > 0.35 && pathAt(x, z).d > 1.5;
  return true;
}

export function createWildlife(scene, colliders, veg) {
  const group = new THREE.Group();
  group.name = 'wildlife';
  scene.add(group);
  const rng = makeRng(2024);
  const animals = [];
  const tmp = new THREE.Vector3();

  function spawn(kind, player, fwd) {
    for (let tries = 0; tries < 30; tries++) {
      const a = Math.random() * Math.PI * 2, r = 30 + Math.random() * 40;
      const x = player.x + Math.cos(a) * r, z = player.z + Math.sin(a) * r;
      // prefer spots behind or beside the view so nothing pops in in front of you
      if ((Math.cos(a) * fwd.x + Math.sin(a) * fwd.z) > 0.55) continue;
      if (!habitat(kind, x, z)) continue;
      const k = KINDS[kind];
      const parts = k.model(rng);
      parts.g.scale.setScalar(k.scale || 1);
      group.add(parts.g);
      const an = { kind, k, parts, pos: V(x, heightAt(x, z), z), heading: Math.random() * 6.28, state: 'idle', t: 1 + Math.random() * 3, phase: Math.random() * 6, target: null, speed: 0, alert: 0 };
      animals.push(an);
      return an;
    }
    return null;
  }

  function remove(an) {
    group.remove(an.parts.g);
    an.parts.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    animals.splice(animals.indexOf(an), 1);
  }

  function pickTarget(an, away) {
    for (let i = 0; i < 10; i++) {
      let a = Math.random() * Math.PI * 2;
      let r = 4 + Math.random() * (an.kind === 'deer' ? 18 : 9);
      if (away) { a = Math.atan2(away.z, away.x) + (Math.random() - 0.5) * 1.2; r = an.kind === 'deer' ? 40 : an.kind === 'porcupine' ? 5 : 18; }
      const x = an.pos.x + Math.cos(a) * r, z = an.pos.z + Math.sin(a) * r;
      if (habitat(an.kind, x, z) || (away && i > 6)) return V(x, 0, z);
    }
    return null;
  }

  // ------------------------------------------------------------ butterflies
  const BN = 26;
  const wingGeo = new THREE.BufferGeometry();
  wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.02, 0.05, 0, -0.035, 0.045, 0, 0.01, 0, 0, 0.02, 0.035, 0, 0.03, 0.035, 0, 0.0,
    0, 0, -0.02, -0.045, 0, 0.01, -0.05, 0, -0.035, 0, 0, 0.02, -0.035, 0, 0.0, -0.035, 0, 0.03], 3));
  wingGeo.setAttribute('aSide', new THREE.Float32BufferAttribute([0, 1, 1, 0, 1, 1, 0, -1, -1, 0, -1, -1], 1));
  wingGeo.computeVertexNormals();
  const bMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  bMat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = { value: 0 };
    bMat.userData.sh = sh;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSide;\nuniform float uT;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float fl = sin(uT * 22.0 + float(gl_InstanceID) * 1.7) * 1.1;
        float ax = abs(transformed.x);
        transformed.y += ax * sin(fl) * 1.4 * abs(aSide);
        transformed.x = sign(transformed.x) * ax * cos(fl);`);
  };
  bMat.customProgramCacheKey = () => 'butterfly';
  patchMaterial(bMat);
  const flies = new THREE.InstancedMesh(wingGeo, bMat, BN);
  flies.frustumCulled = false;
  const flyCols = ['#f0d040', '#f4f0e8', '#e08030', '#a8c0f0', '#f0a0c0'].map(C);
  const flyState = [];
  for (let i = 0; i < BN; i++) { flies.setColorAt(i, flyCols[i % flyCols.length]); flyState.push({ p: V(0, -999, 0), home: V(0, -999, 0), ph: Math.random() * 100, life: 0 }); }
  flies.name = 'butterflies';
  group.add(flies);

  // ------------------------------------------------------------ falling aspen leaves
  const aspens = [];
  {
    const m4 = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    veg.group.traverse((o) => {
      if (!o.isInstancedMesh || o.userData.sp !== 'aspen') return;
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); m4.decompose(p, q, s); aspens.push([p.x, p.y, p.z, s.y]); }
    });
  }
  const LN = 220;
  const leafGeo = new THREE.BufferGeometry();
  leafGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.06, 0.045, 0, 0.005, 0, 0, 0.05, 0, 0, -0.06, 0, 0, 0.05, -0.045, 0, 0.005], 3));
  leafGeo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  // unlit (a tumbling leaf is lit from both sides anyway), dimmed with the daylight each frame
  const leafMat = patchMaterial(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, LN);
  leaves.frustumCulled = false;
  const leafCols = ['#e0b640', '#d89a30', '#c8b846', '#e8c858', '#b07a2a', '#9fae46'].map(C);
  const leafState = [];
  for (let i = 0; i < LN; i++) { leaves.setColorAt(i, leafCols[i % leafCols.length]); leafState.push({ alive: false, p: V(), v: V(), rot: V(), spin: V(), ground: 0, rest: 0, ph: 0 }); }
  leaves.name = 'leaves';
  group.add(leaves);
  let leafAcc = 0;

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = V(1, 1, 1), zero = V(0, 0, 0);
  let time = 0;
  const fwd = new THREE.Vector3();
  const nextSpawn = { deer: 90 }; // no deer in the first minutes

  function update(dt, g) {
    time += dt;
    const player = g.player.pos;
    g.camera.getWorldDirection(fwd);
    const hour = g.time.hour, day = g.time.daylight, rain = g.time.w.rain, wind = g.time.w.wind;
    const dread = g.audio?.state?.dread || 0;
    const quiet = g.indoor > 0.5 || insideMine(player.x, player.z, 2) || g.state === 'title' || g.state === 'intro';
    const dawnDusk = (hour > 5.2 && hour < 9.5) || (hour > 17 && hour < 21.5);
    // how many of each should be around
    const want = quiet || dread > 0.5 ? { hare: 0, deer: 0, chipmunk: 0, porcupine: 0 } : {
      hare: rain > 0.5 ? 0 : day > 0.2 ? 2 : 1,
      deer: rain > 0.5 ? 0 : dawnDusk ? 1 : 0, // one deer, at dawn or dusk, now and then
      chipmunk: day > 0.4 && rain < 0.4 ? 2 : 0,
      porcupine: hour > 17 || hour < 7 ? 1 : 0,
    };
    for (const kind of Object.keys(KINDS)) {
      const have = animals.filter((a) => a.kind === kind);
      if (have.length < want[kind] && time > (nextSpawn[kind] || 0) && Math.random() < dt * 0.3) {
        if (spawn(kind, player, fwd)) nextSpawn[kind] = time + KINDS[kind].every * (0.7 + Math.random() * 0.6);
      }
      // recycle the ones left far behind, or surplus ones out of sight
      for (const a of have) {
        const d = Math.hypot(a.pos.x - player.x, a.pos.z - player.z);
        tmp.set(a.pos.x - player.x, 0, a.pos.z - player.z).normalize();
        const behind = tmp.dot(fwd) < 0.2;
        if (d > 110 || (have.length > want[kind] && d > 30 && behind)) remove(a);
      }
    }
    for (const an of animals.slice()) step(an, dt, player);
    updateFlies(dt, player, day, rain, quiet);
    updateLeaves(dt, player, wind, quiet, rain, day);
  }

  function step(an, dt, player) {
    const k = an.k, P = an.parts;
    const dx = an.pos.x - player.x, dz = an.pos.z - player.z, dp = Math.hypot(dx, dz);
    an.t -= dt;
    // alarm: the player came too close (running makes it worse)
    if (dp < k.flee && an.state !== 'flee' && api.flee !== false) {
      if (an.kind === 'porcupine') { an.state = 'bristle'; an.t = 3 + Math.random() * 2; }
      else { an.state = 'flee'; an.target = pickTarget(an, { x: dx / (dp || 1), z: dz / (dp || 1) }); an.t = 8; }
    }
    if (an.state === 'idle' && an.t <= 0) {
      an.target = pickTarget(an);
      an.state = an.target ? 'walk' : 'idle';
      an.t = an.target ? 12 : 2;
    }
    let speed = 0;
    if ((an.state === 'walk' || an.state === 'flee') && an.target) {
      const tx = an.target.x - an.pos.x, tz = an.target.z - an.pos.z, td = Math.hypot(tx, tz);
      if (td < 0.5 || an.t <= 0) { an.state = 'idle'; an.t = an.kind === 'deer' ? 4 + Math.random() * 8 : 1.5 + Math.random() * 5; an.target = null; }
      else {
        const want = Math.atan2(tx, tz);
        let dh = want - an.heading;
        while (dh > Math.PI) dh -= Math.PI * 2;
        while (dh < -Math.PI) dh += Math.PI * 2;
        an.heading += dh * Math.min(1, dt * (an.state === 'flee' ? 8 : 3));
        speed = an.state === 'flee' ? k.run : k.walk;
        if (k.dart && an.state === 'walk') { // stop-start scurrying: short dashes and still pauses
          an.dash = (an.dash ?? 0) - dt;
          if (an.dash < -(an.pause ?? 0.8)) { an.dash = 0.35 + Math.random() * 0.6; an.pause = 0.4 + Math.random() * 1.2; }
          speed *= an.dash > 0 ? 1.5 : 0;
        }
      }
    }
    if (an.state === 'bristle' && an.t <= 0) { an.state = 'walk'; an.target = pickTarget(an, { x: dx / (dp || 1), z: dz / (dp || 1) }); an.t = 10; }
    an.speed += (speed - an.speed) * Math.min(1, dt * (an.kind === 'deer' ? 2.2 : k.dart ? 9 : 4));
    const nx = an.pos.x + Math.sin(an.heading) * an.speed * dt, nz = an.pos.z + Math.cos(an.heading) * an.speed * dt;
    const wl = waterLevelAt(nx, nz);
    if (wl > -1e8 && heightAt(nx, nz) > wl - 0.05 || wl < -1e8) {
      const p = { x: nx, y: an.pos.y, z: nz };
      colliders.resolve(p, k.radius, 1.0);
      an.pos.x = p.x; an.pos.z = p.z;
    } else if (an.state !== 'flee') { an.state = 'idle'; an.t = 1; }
    an.pos.y = heightAt(an.pos.x, an.pos.z);
    // gait: one cycle per stride travelled (blending walk -> run stride with speed), nothing ticks while standing
    const runK = THREE.MathUtils.clamp((an.speed - k.walk) / Math.max(0.1, k.run - k.walk), 0, 1);
    const stride = k.stride[0] + (k.stride[1] - k.stride[0]) * runK;
    an.phase += (an.speed * dt) / stride;
    const cyc = an.phase * Math.PI * 2;
    // every pose eases toward its target, so no part ever snaps from one frame to the next
    const sm = an.sm ||= {};
    const ease = (key, target, rate = 6) => (sm[key] = (sm[key] ?? target) + (target - (sm[key] ?? target)) * Math.min(1, dt * rate));
    const gq = P.g;
    gq.position.copy(an.pos);
    const moving = Math.min(1, an.speed / Math.max(0.1, k.walk));
    const idle = an.state === 'idle' || an.state === 'bristle';
    an.idleT = idle ? (an.idleT || 0) + dt : 0;
    if (an.kind === 'hare') {
      const hop = Math.max(0, Math.sin(cyc * 0.5)) * moving; // one hop per stride: up, then a moment on the ground
      gq.position.y += hop * (0.1 + runK * 0.22);
      P.body.rotation.x = Math.cos(cyc * 0.5) * (0.12 + runK * 0.15) * moving;
      P.hind.forEach((h) => { h.rotation.x = -Math.max(0, Math.sin(cyc * 0.5)) * (0.4 + runK * 0.4) * moving; });
      P.fore.forEach((f) => { f.rotation.x = Math.sin(cyc * 0.5 + 0.6) * (0.35 + runK * 0.3) * moving; });
      // idle: nibbling, a slow sit-up to look around now and then, ears turning
      const sitUp = ease('sit', idle && Math.sin(an.idleT * 0.35 + an.phase) > 0.75 ? 1 : 0, 2.5);
      P.body.rotation.x -= sitUp * 0.6;
      P.head.rotation.x = ease('head', idle ? 0.35 * (1 - sitUp) + Math.sin(time * 5) * 0.03 * (1 - sitUp) : -0.1, 5);
      P.ears.forEach((ea, i) => { ea.rotation.x = ease('ear' + i, -0.25 - (an.state === 'flee' ? 0.6 : 0) + Math.pow(Math.max(0, Math.sin(time * 0.7 + i * 2.1 + an.phase * 3)), 12) * 0.35, 8); });
    } else if (an.kind === 'deer') {
      const gallop = runK > 0.4;
      P.legs.forEach((L, i) => {
        const ph = gallop ? (i < 2 ? 0 : Math.PI * 0.6) + (i % 2) * 0.35 : [0, Math.PI, Math.PI * 0.5, Math.PI * 1.5][i]; // walk: four-beat
        L.rotation.x = Math.sin(cyc + ph) * (0.3 + runK * 0.45) * moving;
      });
      gq.position.y += (gallop ? Math.abs(Math.sin(cyc)) * 0.2 : Math.abs(Math.sin(cyc * 2)) * 0.015) * moving;
      an.alert = ease('alert', dp < k.flee * 1.6 ? 1 : 0, 1.5);
      // grazing: head goes down for a while, comes up to chew and look, goes down again
      const graze = ease('graze', idle && an.alert < 0.5 && Math.sin(an.idleT * 0.22 + an.phase) > -0.2 ? 1 : 0, 1.2);
      P.neck.rotation.x = graze * 1.5 - an.alert * 0.25 + Math.sin(cyc) * 0.04 * moving;
      P.head.rotation.x = graze * 0.4;
      P.tail.rotation.x = ease('tail', an.state === 'flee' ? -1.2 : Math.sin(time * 1.3 + an.phase) * 0.12, 5);
    } else if (an.kind === 'chipmunk') {
      gq.position.y += Math.abs(Math.sin(cyc * 0.5)) * 0.035 * moving;
      P.tail.rotation.x = ease('tail', -0.4 + Math.sin(cyc * 0.5) * 0.25 * moving + (idle ? Math.sin(time * 2.2) * 0.1 : 0), 10);
      P.head.rotation.x = ease('head', idle ? Math.sin(time * 3.1 + an.phase) * 0.12 : 0, 8);
      P.body.rotation.x = ease('pop', idle && Math.sin(an.idleT * 0.5 + an.phase) > 0.7 ? -0.9 : 0, 6); // up on its haunches, then down
    } else if (an.kind === 'porcupine') {
      P.body.rotation.z = Math.sin(cyc) * 0.06 * moving;
      P.feet.forEach((f, i) => { f.rotation.x = Math.sin(cyc + (i % 2 ? Math.PI : 0)) * 0.45 * moving; });
      const bristle = ease('bristle', an.state === 'bristle' ? 1 : 0, 3);
      P.body.scale.setScalar(1 + bristle * 0.12 + Math.sin(time * 1.2) * 0.008);
      P.head.rotation.x = bristle * 0.5;
    }
    // heading and slope tilt, both eased (the terrain's normals jump from one 2 m triangle to the next)
    const n = normalAt(an.pos.x, an.pos.z);
    const pitch = ease('pitch', -n[2] * 0.6 * Math.cos(an.heading) + n[0] * 0.6 * Math.sin(an.heading), 4);
    gq.rotation.set(pitch, an.heading + Math.PI, 0);
  }

  function updateFlies(dt, player, day, rain, quiet) {
    const active = day > 0.5 && rain < 0.2 && !quiet;
    flies.visible = active;
    if (bMat.userData.sh) bMat.userData.sh.uniforms.uT.value = time;
    if (!active) return;
    for (let i = 0; i < BN; i++) {
      const f = flyState[i];
      f.life -= dt;
      if (f.life <= 0 || Math.hypot(f.home.x - player.x, f.home.z - player.z) > 45) {
        // new home over a flowery meadow near the player
        f.life = 20 + Math.random() * 30;
        f.home.set(-999, -999, -999);
        for (let t = 0; t < 12; t++) {
          const a = Math.random() * 6.28, r = 4 + Math.random() * 30;
          const x = player.x + Math.cos(a) * r, z = player.z + Math.sin(a) * r;
          if (meadowAt(x, z) > 0.45 && waterLevelAt(x, z) < -1e8) { f.home.set(x, heightAt(x, z), z); f.p.set(x, f.home.y + 0.6, z); break; }
        }
      }
      if (f.home.y < -900) { m4.compose(zero, q.identity(), zero); flies.setMatrixAt(i, m4); continue; }
      f.ph += dt;
      const ph = f.ph + i * 3.1;
      // lazy wandering loops close to the flowers, with little dips
      f.p.x = f.home.x + Math.sin(ph * 0.31) * 3 + Math.sin(ph * 1.7) * 0.4;
      f.p.z = f.home.z + Math.cos(ph * 0.27) * 3 + Math.cos(ph * 1.3) * 0.4;
      f.p.y = heightAt(f.p.x, f.p.z) + 0.45 + Math.abs(Math.sin(ph * 0.9)) * 0.5 + Math.sin(ph * 5) * 0.06;
      const hd = Math.atan2(Math.cos(ph * 0.31) * 0.93, -Math.sin(ph * 0.27) * 0.81);
      e.set(Math.sin(ph * 3) * 0.2, hd, 0);
      m4.compose(f.p, q.setFromEuler(e), V(1.3, 1.3, 1.3));
      flies.setMatrixAt(i, m4);
    }
    flies.instanceMatrix.needsUpdate = true;
  }

  function updateLeaves(dt, player, wind, quiet, rain, day = 1) {
    leafMat.color.setScalar(0.12 + 0.75 * day);
    // spawn under aspens near the player; more in gusts
    if (!quiet && aspens.length) {
      leafAcc += dt * (1.8 + wind * 8) * (1 - rain * 0.5);
      while (leafAcc > 1) {
        leafAcc -= 1;
        const near = [];
        for (let k = 0; k < 40; k++) { const a = aspens[(Math.random() * aspens.length) | 0]; if (Math.hypot(a[0] - player.x, a[2] - player.z) < 40) near.push(a); }
        if (!near.length) break;
        const tr = near[(Math.random() * near.length) | 0];
        const L = leafState.find((l) => !l.alive);
        if (!L) break;
        const a = Math.random() * 6.28, r = Math.random() * 2.2;
        L.alive = true;
        L.p.set(tr[0] + Math.cos(a) * r, tr[1] + 13 * tr[3] * (0.55 + Math.random() * 0.35), tr[2] + Math.sin(a) * r);
        L.v.set((Math.random() - 0.5) * 0.3, -(0.55 + Math.random() * 0.45), (Math.random() - 0.5) * 0.3);
        L.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        L.spin.set(1 + Math.random() * 3, 1 + Math.random() * 2, 1 + Math.random() * 3);
        L.ph = Math.random() * 6;
        L.ground = heightAt(L.p.x, L.p.z);
        L.rest = 0;
      }
    }
    for (let i = 0; i < LN; i++) {
      const L = leafState[i];
      if (!L.alive) { m4.compose(zero, q.identity(), zero); leaves.setMatrixAt(i, m4); continue; }
      let sc = 2.0;
      if (L.rest > 0) {
        L.rest += dt;
        if (L.rest > 25) sc *= Math.max(0, 1 - (L.rest - 25) / 3);
        if (L.rest > 28 || Math.hypot(L.p.x - player.x, L.p.z - player.z) > 70) L.alive = false;
      } else {
        L.ph += dt;
        // flutter: side-to-side pendulum drift plus the wind
        L.p.x += (L.v.x + Math.sin(L.ph * 2.6) * 0.5 + wind * 0.6) * dt;
        L.p.z += (L.v.z + Math.cos(L.ph * 2.1) * 0.4 + wind * 0.25) * dt;
        L.p.y += L.v.y * (0.75 + 0.35 * Math.sin(L.ph * 5.2)) * dt;
        L.rot.x += L.spin.x * dt; L.rot.y += L.spin.y * dt; L.rot.z += L.spin.z * dt;
        L.ground = heightAt(L.p.x, L.p.z);
        const wl = waterLevelAt(L.p.x, L.p.z);
        const floor = wl > L.ground ? wl : L.ground;
        if (L.p.y <= floor + 0.02) { L.p.y = floor + 0.02; L.rest = 0.001; L.rot.x = 0; L.rot.z = 0; }
      }
      e.set(L.rot.x, L.rot.y, L.rot.z);
      m4.compose(L.p, q.setFromEuler(e), V(sc, sc, sc));
      leaves.setMatrixAt(i, m4);
    }
    leaves.instanceMatrix.needsUpdate = true;
  }

  // debug / staging: put an animal at x,z facing `heading`
  function spawnAt(kind, x, z, heading = 0) {
    const k = KINDS[kind];
    const parts = k.model(rng);
    parts.g.scale.setScalar(k.scale || 1);
    group.add(parts.g);
    const an = { kind, k, parts, pos: V(x, heightAt(x, z), z), heading, state: 'idle', t: 30, phase: Math.random() * 6, target: null, speed: 0, alert: 0 };
    animals.push(an);
    return an;
  }
  const stats = () => ({ aspens: aspens.length, leaves: leafState.filter((l) => l.alive).length, falling: leafState.filter((l) => l.alive && !l.rest).length, animals: animals.map((a) => a.kind).join(',') });
  const api = { group, update, animals, leaves, flies, spawnAt, flee: true, stats };
  return api;
}
