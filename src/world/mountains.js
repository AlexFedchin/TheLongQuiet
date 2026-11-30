// Separate rock formations on the mountain rim: teeth (gendarmes) along the aretes, cliff slabs and broken crags,
// all with flat facets so they read as the same rock as the pyramidal peaks. Everything here lies outside
// the play area, so it is purely visual (no colliders).
import * as THREE from 'three';
import { PEAKS, GRID } from './layout.js';
import { smoothstep } from './noise.js';

const C = (h) => new THREE.Color(h);

function mulberry(seed) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Planar-faced rock: a 3-5 sided pyramid (tooth) or a truncated one with a tilted top (slab, crag). One ring only,
// so every side is a single flat facet with sharp edges, like the peaks it stands on.
function formationGeometry(rng, kind, snow) {
  const seg = kind === 'tooth' ? 3 + ((rng() * 2) | 0) : kind === 'slab' ? 4 : 5;
  const top = kind === 'tooth' ? 0 : kind === 'slab' ? 0.25 : 0.4;
  const g = new THREE.CylinderGeometry(top, 1, 1, seg, 1, false);
  g.translate(0, 0.5, 0);
  const p = g.attributes.position;
  const jit = new Map();
  const tilt = [(rng() - 0.5) * (kind === 'slab' ? 2.4 : 0.6), (rng() - 0.5) * (kind === 'slab' ? 2.4 : 0.6)], apex = [(rng() - 0.5) * 0.25, (rng() - 0.5) * 0.25];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const key = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`; // shared vertices move together (no cracks)
    if (!jit.has(key)) jit.set(key, [0.75 + rng() * 0.45, (rng() - 0.5) * 0.5]);
    const [rs, da] = jit.get(key);
    const r = Math.hypot(x, z), a = Math.atan2(z, x) + da * (Math.PI / seg);
    let yy = y;
    if (y > 0.5 && top > 0) yy = 1 + Math.cos(a) * tilt[0] * top + Math.sin(a) * tilt[1] * top - 0.1; // tilted, broken top
    const lean = y > 0.5 && top === 0 ? apex : [0, 0];
    p.setXYZ(i, Math.cos(a) * r * rs + lean[0], Math.max(0, yy), Math.sin(a) * r * rs + lean[1]);
  }
  const ng = g.toNonIndexed();
  g.dispose();
  ng.computeVertexNormals();
  const pos = ng.attributes.position, col = new Float32Array(pos.count * 3);
  const rock = C('#8a8478'), rockD = C('#5e5a54'), snowC = C('#e8ecf0'), c = new THREE.Color();
  const nrm = ng.attributes.normal;
  for (let i = 0; i < pos.count; i += 3) {
    // per-face color: darker low and on steep sides, snow on the upward-facing faces of snowy variants
    const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3, up = nrm.getY(i);
    c.copy(rockD).lerp(rock, smoothstep(0, 0.8, y) * (0.6 + rng() * 0.4));
    if (snow) c.lerp(snowC, smoothstep(0.35, 0.7, up + y * 0.3 + (rng() - 0.5) * 0.15));
    for (let k = 0; k < 3; k++) c.toArray(col, (i + k) * 3);
  }
  ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return ng;
}

export function createRockFormations(sampleHeight) {
  const rng = mulberry(9001);
  const group = new THREE.Group();
  group.name = 'rockFormations';
  const kinds = ['tooth', 'slab', 'crag'];
  const geos = {};
  for (const k of kinds) for (const snow of [false, true]) geos[k + (snow ? 'S' : '')] = formationGeometry(rng, k, snow);
  const lists = Object.fromEntries(Object.keys(geos).map((k) => [k, []]));
  const slopeAt = (x, z) => { const e = 18; return Math.hypot(sampleHeight(x + e, z) - sampleHeight(x - e, z), sampleHeight(x, z + e) - sampleHeight(x, z - e)) / (2 * e); };
  const place = (kind, x, z, size) => {
    const y0 = sampleHeight(x, z);
    const sl = slopeAt(x, z);
    let sx, sy, sz;
    if (kind === 'tooth') { sy = size * (1.1 + rng() * 0.9); sx = size * (0.55 + rng() * 0.3); sz = sx * (0.7 + rng() * 0.5); }
    else if (kind === 'slab') { sy = size * (0.6 + rng() * 0.6); sx = size * (1.0 + rng() * 0.7); sz = size * (0.45 + rng() * 0.3); }
    else { sy = size * (0.45 + rng() * 0.35); sx = size * (0.8 + rng() * 0.5); sz = sx * (0.6 + rng() * 0.5); }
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
  // gendarmes: rock teeth along the aretes of the bigger peaks
  for (const p of PEAKS) {
    if (p.H < 200 || Math.hypot(p.x, p.z * 1.08) > 3200) continue;
    for (let f = 0; f < p.k; f++) {
      if (rng() < 0.4) continue;
      const g = (f + 1) % p.k;
      // the arete between faces f and g runs where sl_f (d.n_f) = sl_g (d.n_g), i.e. perpendicular to their difference
      const ex = p.sl[f] * p.nx[f] - p.sl[g] * p.nx[g], ez = p.sl[f] * p.nz[f] - p.sl[g] * p.nz[g];
      let ax = -ez, az = ex;
      if (ax * p.nx[f] + az * p.nz[f] < 0) { ax = -ax; az = -az; }
      const al = Math.hypot(ax, az); ax /= al; az /= al;
      const drop = (ax * p.nx[f] + az * p.nz[f]) * p.sl[f]; // height lost per metre along the arete
      const n = 1 + ((rng() * 3) | 0);
      for (let i = 0; i < n; i++) {
        const d = (0.15 + rng() * 0.45) * (p.H / drop);
        place('tooth', p.x + ax * d, p.z + az * d, 9 + rng() * 12);
      }
    }
  }
  // scattered over the rim, more on high and steep ground
  let tries = 0, placed = 0;
  while (placed < 700 && tries < 20000) {
    tries++;
    const a = rng() * Math.PI * 2, R = 590 + Math.pow(rng(), 1.4) * 2200;
    const x = Math.cos(a) * R, z = (Math.sin(a) * R) / 1.08;
    if (Math.abs(x) < GRID.half - 120 && Math.abs(z) < GRID.half - 120 && Math.hypot(x, z * 1.08) < 600) continue;
    const y = sampleHeight(x, z), sl = slopeAt(x, z);
    if (Math.max(sampleHeight(x + 30, z), sampleHeight(x - 30, z), sampleHeight(x, z + 30), sampleHeight(x, z - 30)) < y + 4) continue; // summit
    const want = smoothstep(60, 200, y) * 0.7 + smoothstep(0.45, 1.1, sl) * 0.5;
    if (rng() > want) continue;
    const r = rng();
    const kind = sl > 0.9 && r < 0.5 ? 'slab' : r < 0.25 ? 'tooth' : r < 0.55 ? 'slab' : 'crag';
    place(kind, x, z, kind === 'slab' ? 6 + Math.pow(rng(), 2) * 12 : 7 + Math.pow(rng(), 2) * 20);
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
