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
  const g = new THREE.Group();
  g.userData.mat = mat();
  const coat = C('#8a6a48'), coatD = C('#6a5038'), pale = C('#d8c8b0'), dark = C('#1e1814');
  const body = part((b) => {
    ell(b, 0.3, 0.33, 0.7, 0, 0, 0, coat, rng, 0.04);
    ell(b, 0.27, 0.3, 0.3, 0, 0.03, -0.42, coat, rng, 0.03); // deep chest
    ell(b, 0.22, 0.14, 0.42, 0, -0.18, 0, pale, rng, 0.02);  // pale belly
    ell(b, 0.13, 0.15, 0.06, 0, 0.06, 0.68, pale, rng, 0.02); // white rump patch
  }, g, 0, 1.02, 0);
  const neck = part((b) => { b.beam(V(0, 0, 0), V(0, 0.5, -0.26), 0.26, coat, null, 7); }, body, 0, 0.12, -0.55);
  const head = part((b) => {
    ell(b, 0.1, 0.11, 0.2, 0, 0, -0.08, coat, rng, 0.03);
    ell(b, 0.05, 0.05, 0.06, 0, -0.03, -0.27, dark, rng, 0);
    for (const s of [-1, 1]) { b.boxAt(0.08, 0.2, 0.03, s * 0.11, 0.13, 0.04, coatD, 0, 0, s * -0.6); ell(b, 0.02, 0.02, 0.02, s * 0.08, 0.04, -0.12, dark, rng, 0); }
  }, neck, 0, 0.5, -0.24);
  const legs = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.17, 0.92, sz * 0.5);
    g.add(pivot);
    pivot.userData.mat = g.userData.mat;
    part((b) => { b.beam(V(0, 0.05, 0), V(0, -0.42, sz * 0.05), sz > 0 ? 0.16 : 0.12, coat, null, 6); b.beam(V(0, -0.42, sz * 0.05), V(0, -0.88, 0), 0.06, coatD, null, 5); b.boxAt(0.07, 0.05, 0.09, 0, -0.88, -0.02, dark); }, pivot);
    return pivot;
  });
  const tail = part((b) => { b.boxAt(0.07, 0.15, 0.04, 0, -0.06, 0, pale); b.boxAt(0.04, 0.05, 0.045, 0, -0.14, 0, dark); }, body, 0, 0.18, 0.72);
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
const KINDS = {
  hare: { model: hareModel, walk: 1.6, run: 7.5, flee: 9, radius: 0.15, hop: true, scale: 1.25 },
  deer: { model: deerModel, walk: 1.1, run: 9, flee: 26, radius: 0.5, scale: 1.2 },
  chipmunk: { model: chipmunkModel, walk: 1.8, run: 4.5, flee: 5, radius: 0.08, dart: true },
  porcupine: { model: porcupineModel, walk: 0.45, run: 0.7, flee: 4, radius: 0.25, waddle: true },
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
      hare: rain > 0.5 ? 1 : day > 0.2 ? 4 : 1,
      deer: rain > 0.5 ? 0 : dawnDusk ? 3 : day > 0.3 ? 1 : 0,
      chipmunk: day > 0.4 && rain < 0.4 ? 3 : 0,
      porcupine: hour > 16 || hour < 8 ? 2 : 1,
    };
    for (const kind of Object.keys(KINDS)) {
      const have = animals.filter((a) => a.kind === kind);
      if (have.length < want[kind] && Math.random() < dt * 0.5) spawn(kind, player, fwd);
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
        if (k.dart && an.state === 'walk') speed *= Math.sin(an.phase * 0.7) > 0 ? 1.6 : 0.15; // stop-start scurrying
      }
    }
    if (an.state === 'bristle' && an.t <= 0) { an.state = 'walk'; an.target = pickTarget(an, { x: dx / (dp || 1), z: dz / (dp || 1) }); an.t = 10; }
    an.speed += (speed - an.speed) * Math.min(1, dt * 5);
    const nx = an.pos.x + Math.sin(an.heading) * an.speed * dt, nz = an.pos.z + Math.cos(an.heading) * an.speed * dt;
    const wl = waterLevelAt(nx, nz);
    if (wl > -1e8 && heightAt(nx, nz) > wl - 0.05 || wl < -1e8) {
      const p = { x: nx, y: an.pos.y, z: nz };
      colliders.resolve(p, k.radius, 1.0);
      an.pos.x = p.x; an.pos.z = p.z;
    } else if (an.state !== 'flee') { an.state = 'idle'; an.t = 1; }
    an.pos.y = heightAt(an.pos.x, an.pos.z);
    an.phase += dt * (an.speed * (k.hop ? 2.2 : k.waddle ? 9 : an.kind === 'deer' ? 2.6 : 9) + 0.6);
    // pose
    const gq = P.g;
    gq.position.copy(an.pos);
    gq.rotation.set(0, an.heading + Math.PI, 0);
    const moving = Math.min(1, an.speed / Math.max(0.1, k.walk));
    if (an.kind === 'hare') {
      const hop = Math.abs(Math.sin(an.phase * Math.PI)) * moving;
      gq.position.y += hop * (an.state === 'flee' ? 0.32 : 0.14);
      P.body.rotation.x = Math.cos(an.phase * Math.PI) * 0.25 * moving;
      P.hind.forEach((h) => { h.rotation.x = -Math.sin(an.phase * Math.PI) * 0.7 * moving; });
      P.fore.forEach((f) => { f.rotation.x = Math.sin(an.phase * Math.PI) * 0.6 * moving; });
      // idle: nibbling, ear twitches, now and then sitting up to look around
      const sitUp = an.state === 'idle' ? Math.max(0, Math.sin(time * 0.4 + an.phase * 3)) ** 8 : 0;
      P.body.rotation.x -= sitUp * 0.7;
      P.head.rotation.x = an.state === 'idle' ? (0.35 + Math.sin(time * 9) * 0.05) * (1 - sitUp) : -0.1;
      P.ears.forEach((ea, i) => { ea.rotation.x = -0.25 - (an.state === 'flee' ? 0.6 : 0) + (Math.sin(time * 3 + i * 2 + an.phase) > 0.97 ? 0.3 : 0); });
    } else if (an.kind === 'deer') {
      const s = Math.sin(an.phase * Math.PI);
      const gallop = an.state === 'flee';
      P.legs.forEach((L, i) => { const ph = gallop ? (i < 2 ? 0 : Math.PI * 0.6) : (i === 0 || i === 3 ? 0 : Math.PI); L.rotation.x = Math.sin(an.phase * Math.PI + ph) * (gallop ? 0.8 : 0.35) * moving; });
      gq.position.y += gallop ? Math.abs(s) * 0.25 : 0;
      const graze = an.state === 'idle' ? Math.max(0, Math.sin(time * 0.25 + an.phase)) : 0;
      P.neck.rotation.x = graze * 1.6 - (an.alert > 0 ? 0.2 : 0);
      P.head.rotation.x = graze * 0.4;
      P.tail.rotation.x = gallop ? -1.2 : Math.sin(time * 4) * 0.2;
      an.alert = dp < k.flee * 1.6 ? 1 : 0;
      if (an.alert && an.state === 'idle') { P.neck.rotation.x = -0.25; } // head up, watching you
    } else if (an.kind === 'chipmunk') {
      const s = Math.abs(Math.sin(an.phase * Math.PI)) * moving;
      gq.position.y += s * 0.05;
      P.tail.rotation.x = -0.4 + Math.sin(an.phase * 2) * 0.3;
      P.head.rotation.x = an.state === 'idle' ? Math.sin(time * 14 + an.phase) * 0.15 : 0;
      P.body.rotation.x = an.state === 'idle' && Math.sin(time * 0.7 + an.phase) > 0.6 ? -0.9 : 0; // pops up on its haunches
    } else if (an.kind === 'porcupine') {
      const s = Math.sin(an.phase);
      P.body.rotation.z = s * 0.06 * moving;
      P.feet.forEach((f, i) => { f.rotation.x = Math.sin(an.phase + (i % 2 ? Math.PI : 0)) * 0.5 * moving; });
      const bristle = an.state === 'bristle' ? 1 : 0;
      P.body.scale.setScalar(1 + bristle * 0.12 + Math.sin(time * 1.5) * 0.01);
      P.head.rotation.x = bristle * 0.5;
    }
    // tilt with the slope
    const n = normalAt(an.pos.x, an.pos.z);
    gq.rotation.x = -n[2] * 0.6 * Math.cos(an.heading) + n[0] * 0.6 * Math.sin(an.heading);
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
