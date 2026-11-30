// Separate rock formations on the mountain rim: jagged spires, blade-like fins and broken crags, so the skyline
// reads as rock shapes standing on the terrain instead of one smooth noise surface. Everything here lies outside
// the play area, so it is purely visual (no colliders).
import * as THREE from 'three';
import { HORNS, GRID } from './layout.js';
import { smoothstep } from './noise.js';

const C = (h) => new THREE.Color(h);

function mulberry(seed) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Faceted, jittered cone from y=0 (base, radius 1) to y=1 (tip). kind shapes the profile.
function formationGeometry(rng, kind, snow) {
  const seg = kind === 'crag' ? 7 : 6, rings = kind === 'crag' ? 3 : 5;
  const g = new THREE.CylinderGeometry(0, 1, 1, seg, rings, false);
  g.translate(0, 0.5, 0);
  const p = g.attributes.position;
  const jit = new Map();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const key = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`; // shared vertices move together (no cracks)
    if (!jit.has(key)) jit.set(key, [0.72 + rng() * 0.5, (rng() - 0.5) * 0.12, rng()]);
    const [rs, dy, tw] = jit.get(key);
    // profile: spires stay slender then snap to a point, crags are squat and broken
    const prof = kind === 'spire' ? Math.pow(1 - y, 0.7) / Math.max(1e-3, 1 - y) : kind === 'fin' ? 1 : (1 - y * 0.35) / Math.max(1e-3, 1 - y);
    const r = (1 - y) * prof;
    const a = Math.atan2(z, x) + (tw - 0.5) * 0.35 * y;
    const len = Math.hypot(x, z) > 1e-4 ? r * rs : 0;
    p.setXYZ(i, Math.cos(a) * len, Math.min(1, Math.max(0, y + (y > 0.02 && y < 0.98 ? dy : 0))), Math.sin(a) * len);
  }
  const ng = g.toNonIndexed();
  g.dispose();
  ng.computeVertexNormals();
  const pos = ng.attributes.position, col = new Float32Array(pos.count * 3);
  const rock = C('#8a8478'), rockD = C('#5e5a54'), snowC = C('#e8ecf0'), c = new THREE.Color();
  for (let i = 0; i < pos.count; i += 3) {
    // per-face color: darker low, lighter faces up high, snow on the upper faces of snowy variants
    const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    c.copy(rockD).lerp(rock, smoothstep(0, 0.8, y) * (0.7 + rng() * 0.3));
    if (snow) c.lerp(snowC, smoothstep(0.55, 0.7, y + (rng() - 0.5) * 0.15));
    for (let k = 0; k < 3; k++) c.toArray(col, (i + k) * 3);
  }
  ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return ng;
}

export function createRockFormations(sampleHeight) {
  const rng = mulberry(9001);
  const group = new THREE.Group();
  group.name = 'rockFormations';
  const kinds = ['spire', 'fin', 'crag'];
  const geos = {};
  for (const k of kinds) for (const snow of [false, true]) geos[k + (snow ? 'S' : '')] = formationGeometry(rng, k, snow);
  const lists = Object.fromEntries(Object.keys(geos).map((k) => [k, []]));
  const slopeAt = (x, z) => { const e = 18; return Math.hypot(sampleHeight(x + e, z) - sampleHeight(x - e, z), sampleHeight(x, z + e) - sampleHeight(x, z - e)) / (2 * e); };
  const place = (kind, x, z, size) => {
    const y0 = sampleHeight(x, z);
    const sl = slopeAt(x, z);
    let sx, sy, sz;
    if (kind === 'spire') { sy = size * (1.6 + rng() * 1.4); sx = size * (0.32 + rng() * 0.2); sz = sx * (0.7 + rng() * 0.5); }
    else if (kind === 'fin') { sy = size * (0.8 + rng() * 0.7); sx = size * (1.1 + rng() * 0.8); sz = size * (0.18 + rng() * 0.12); }
    else { sy = size * (0.55 + rng() * 0.4); sx = size * (0.8 + rng() * 0.5); sz = sx * (0.6 + rng() * 0.5); }
    // bury the downhill side too: on a slope the ground drops by slope x half-width across the base
    const sink = sy * 0.18 + sl * Math.max(sx, sz) * 1.1;
    if (sink > sy * 0.75) return; // too steep for this shape: it would only show as an overhang
    const snowy = y0 + sy * 0.7 > 250 + rng() * 60;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y0 - sink, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler((rng() - 0.5) * 0.18, rng() * 6.28, (rng() - 0.5) * 0.18)),
      new THREE.Vector3(sx, sy, sz),
    );
    lists[kind + (snowy ? 'S' : '')].push(m);
  };
  // clusters crowning each horn peak
  for (const h of HORNS) {
    const n = 2 + ((rng() * 3) | 0);
    for (let i = 0; i < n; i++) {
      const a = rng() * 6.28, r = rng() * h.rad * 0.18;
      place(i === 0 ? 'spire' : rng() < 0.5 ? 'spire' : 'fin', h.x + Math.cos(a) * r, h.z + Math.sin(a) * r, 22 + rng() * 22);
    }
  }
  // scattered over the rim, more on high and steep ground
  let tries = 0, placed = 0;
  while (placed < 900 && tries < 20000) {
    tries++;
    const a = rng() * Math.PI * 2, R = 590 + Math.pow(rng(), 1.4) * 2200;
    const x = Math.cos(a) * R, z = (Math.sin(a) * R) / 1.08;
    if (Math.abs(x) < GRID.half - 120 && Math.abs(z) < GRID.half - 120 && Math.hypot(x, z * 1.08) < 600) continue;
    const y = sampleHeight(x, z), sl = slopeAt(x, z);
    const want = smoothstep(60, 200, y) * 0.7 + smoothstep(0.45, 1.1, sl) * 0.5;
    if (rng() > want) continue;
    const r = rng();
    const kind = sl > 0.9 && r < 0.5 ? 'fin' : r < 0.35 ? 'spire' : r < 0.6 ? 'fin' : 'crag';
    place(kind, x, z, 8 + Math.pow(rng(), 2) * 30);
    placed++;
  }
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  for (const [k, list] of Object.entries(lists)) {
    if (!list.length) continue;
    const im = new THREE.InstancedMesh(geos[k], mat, list.length);
    list.forEach((m, i) => im.setMatrixAt(i, m));
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    im.castShadow = false;
    im.receiveShadow = true;
    im.name = 'rock_' + k;
    group.add(im);
  }
  return { group, count: Object.values(lists).reduce((a, l) => a + l.length, 0) };
}
