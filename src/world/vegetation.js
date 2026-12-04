import * as THREE from 'three';
import { GeoBuilder, blobGeometry, mat4 } from '../engine/geo.js';
import { ATMOS } from '../engine/atmosphere.js';
import { makeRng, smoothstep, hash2 } from './noise.js';
import { GRID, PLAY_RADIUS, heightAt, normalAt, birchAt, burnAt, creekAt, pathAt, waterLevelAt, POI, meadowAt, CLEARINGS, structureClear, onDam, underReservoir, canyonWalk } from './layout.js';
const inClearing = (x, z, pad = 2) => Object.keys(CLEARINGS).some((k) => Math.hypot(x - POI[k].x, z - POI[k].z) < CLEARINGS[k] + pad);
import { densityAt } from './terrain.js';
import { rockGeometry, rockMaterial } from './rocks.js';

const C = (h) => new THREE.Color(h);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- geometry
// Variants (so no forest edge is a row of clones): lean (the crown drifts sideways with height), broken (the top
// fraction snapped off, a bare grey spike left), thin (tiers that grew sparse: smaller and ragged), asym (a crown
// fuller on one side, like a tree that grew toward the light at a clearing's edge).
function pineGeometry({ H = 18, tiers = 8, rMax = 3.4, seg = 10, rng, far = false, colors, lean = 0, broken = 0, thin = [], asym = 0 }) {
  const b = new GeoBuilder();
  const trunkC = colors.trunk, trunkD = colors.trunk.clone().multiplyScalar(0.62);
  const lx = (y) => lean * Math.pow(Math.max(0, y) / H, 2) * H * 0.12; // sideways drift of the axis at height y
  const topH = H * (1 - broken);
  if (!far) {
    // trunk darker toward the base, flared into a few roots that run into the ground
    const tg = new THREE.CylinderGeometry(0.12 * H / 18, 0.32 * H / 18, H * 0.5, 7, 4);
    const tp = tg.attributes.position;
    for (let i = 0; i < tp.count; i++) { const y = tp.getY(i) + H * 0.25; tp.setX(i, tp.getX(i) + lx(y)); }
    b.addGeometry(tg, mat4(0, H * 0.25, 0), (x, y) => trunkD.clone().lerp(trunkC, Math.min(1, (y + H * 0.25) / (H * 0.3))));
    tg.dispose();
    const rr = 0.32 * H / 18;
    for (let k = 0; k < 4; k++) {
      const a = k * 1.57 + rng() * 0.8, L = rr * (2.2 + rng());
      // cone tip outward and a little down (Rz turns +y to +x and down, Ry swings it round to the root's angle)
      b.addGeometry(new THREE.ConeGeometry(rr * 0.55, L, 5), mat4(Math.cos(a) * L * 0.38, rr * 0.3, Math.sin(a) * L * 0.38, -a, 1, 1, 1, 0, -(Math.PI / 2 + 0.25)), trunkD);
    }
    if (broken > 0) { // the snapped top: a bare silver spike with a splintered end
      b.addGeometry(new THREE.CylinderGeometry(0.03, 0.1 * H / 18, H * 0.2, 5), mat4(lx(topH), topH - H * 0.02, 0), C('#8a8478'));
    }
  } else b.cylAt(0.1, 0.3, H * 0.25, 4, 0, H * 0.125, 0, trunkC);
  const T = far ? 3 : tiers;
  const sg = far ? 6 : seg;
  const base = H * 0.16;
  const span = topH - base;
  const aDir = rng() * Math.PI * 2;
  for (let i = 0; i < T; i++) {
    const f = i / T;
    const y0 = base + span * f * 0.94;
    const th = span / T * (far ? 1.45 : 1.85);
    const sparse = !far && thin.includes(i);
    let r = (rMax * Math.pow(1 - f * (1 - broken * 0.6), 0.95) + 0.35) * (0.92 + rng() * 0.16) * (sparse ? 0.62 : 1);
    if (broken > 0 && i === T - 1) r *= 0.7; // the old top is gone: no neat point
    const cx = lx(y0);
    const apex = new THREE.Vector3(cx + (rng() - 0.5) * 0.15, y0 + th * (broken > 0 && i === T - 1 ? 0.45 : 1), (rng() - 0.5) * 0.15);
    const ring = [];
    const rot = rng() * Math.PI;
    for (let k = 0; k < sg * 2; k++) {
      const a = rot + (k / (sg * 2)) * Math.PI * 2;
      const outer = k % 2 === 0;
      const side = 1 + asym * Math.cos(a - aDir);
      const rr = r * side * (outer ? 1 : 0.72) * (0.9 + rng() * (sparse ? 0.5 : 0.2));
      const droop = outer ? -th * (sparse ? 0.3 : 0.18) : th * 0.04;
      ring.push(new THREE.Vector3(cx + Math.cos(a) * rr, y0 + droop + (rng() - 0.5) * 0.15, Math.sin(a) * rr));
    }
    const inner = new THREE.Vector3(cx, y0 + th * 0.3, 0);
    const cTop = colors.top.clone().lerp(colors.tip, f * 0.6);
    const cEdge = colors.edge.clone().lerp(colors.tip, f * 0.3);
    const cUnder = colors.under;
    // outer skirt: u runs round the tier (3 needle sprays per tooth), v from the trunk (0) out to the branch tips (1);
    // notches between the teeth sit at v 0.72, so the sprays fan out to the tips
    const rep = 1.5, var1 = 0.92 + rng() * 0.16;
    const uvOf = (k) => [(k / ring.length) * ring.length * 0.5 / rep, k % 2 === 0 ? 1 : 0.74];
    for (let k = 0; k < ring.length; k++) {
      const p1 = ring[k], p2 = ring[(k + 1) % ring.length];
      const u1 = uvOf(k), u2 = uvOf(k + 1), ua = [(u1[0] + u2[0]) / 2, 0.02];
      pushSoft(b, [apex, p2, p1], [cTop.clone().multiplyScalar(var1), cEdge, cEdge], H, false, [ua, u2, u1]);
      // underside
      pushSoft(b, [inner, p1, p2], [cUnder, cUnder.clone().lerp(cEdge, 0.3), cUnder.clone().lerp(cEdge, 0.3)], H, true, [ua, u1, u2]);
    }
  }
  return b.build();
}

// triangle with soft "spherical" normals around the tree axis — gives the painterly Firewatch shading
function pushSoft(b, pts, cols, H, under = false, uvs = null) {
  for (let i = 0; i < 3; i++) {
    const p = pts[i];
    const n = new THREE.Vector3(p.x, (p.y - H * 0.42) * 0.55, p.z);
    if (under) n.y -= 0.35;
    if (n.lengthSq() < 1e-4) n.set(0, 1, 0);
    n.normalize();
    b.pos.push(p.x, p.y, p.z);
    b.nor.push(n.x, n.y, n.z);
    b.col.push(cols[i].r, cols[i].g, cols[i].b);
    if (uvs) b.uv.push(uvs[i][0], uvs[i][1]); else b.uv.push(0, 0);
  }
}

// Needle sprays for the fir and spruce skirts, multiplied over the vertex colours: v (canvas y, flipY off) runs from
// the trunk (top rows: plain, opaque, so untextured parts such as the trunk at uv 0,0 stay as they are) out to the
// branch tips, where the needles end raggedly (alpha cut: the silhouette edge breaks up into needle tips).
// Tileable across u. Strokes fan outward and a little down, dark gaps between sprays, sunlit tips.
let needleTex = null;
function needleTexture() {
  if (needleTex) return needleTex;
  const W = 256, H = 256, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d'), r = makeRng(3131);
  x.fillStyle = 'rgb(246,246,246)'; x.fillRect(0, 0, W, H);
  // shadowed gaps between sprays (3 sprays across the tile)
  for (let k = 0; k < 3; k++) for (const o of [-W, 0, W]) {
    const cx = ((k + 0.5) / 3) * W + o, g = x.createLinearGradient(cx - W / 6, 0, cx + W / 6, 0);
    g.addColorStop(0, 'rgba(110,110,110,0.32)'); g.addColorStop(0.5, 'rgba(110,110,110,0)'); g.addColorStop(1, 'rgba(110,110,110,0.32)');
    x.fillStyle = g; x.fillRect(cx - W / 6, H * 0.06, W / 3, H);
  }
  // needles: short strokes along each spray's axis, fanning outward, lighter toward the tips
  for (let i = 0; i < 5200; i++) {
    const k = (r() * 3) | 0, v = Math.pow(r(), 0.7) * 0.98 + 0.02, spread = (r() - 0.5) * (W / 3) * (0.25 + v * 0.8);
    const px = ((k + 0.5) / 3) * W + spread, py = v * H, len = 5 + r() * 9, ang = Math.PI / 2 + spread / W * 1.6 + (r() - 0.5) * 0.5;
    const l = Math.min(255, 175 + v * 80 + (r() - 0.5) * 80), a = 0.45 + r() * 0.5;
    x.strokeStyle = `rgba(${l | 0},${l | 0},${l | 0},${a})`; x.lineWidth = 0.9 + r() * 0.9;
    for (const o of [-W, 0, W]) { x.beginPath(); x.moveTo(px + o, py); x.lineTo(px + o + Math.cos(ang) * len, py + Math.sin(ang) * len); x.stroke(); }
  }
  // the ragged rim: clear the alpha beyond a jagged line of needle tips
  const img = x.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < W; i++) {
    const k = ((i / W) * 3) % 1, edge = H * (0.9 + 0.08 * Math.sin(k * Math.PI)) - Math.abs(Math.sin(i * 1.7) * Math.sin(i * 0.37)) * H * 0.07 - r() * H * 0.03;
    for (let j = 0; j < H; j++) d[(j * W + i) * 4 + 3] = j > edge ? 0 : 255;
  }
  for (let j = 0; j < 14; j++) for (let i = 0; i < W; i++) { const o = (j * W + i) * 4; d[o] = d[o + 1] = d[o + 2] = 255; d[o + 3] = 255; }
  x.putImageData(img, 0, 0);
  needleTex = new THREE.CanvasTexture(c);
  needleTex.flipY = false;
  needleTex.wrapS = THREE.RepeatWrapping;
  needleTex.colorSpace = THREE.SRGBColorSpace;
  needleTex.anisotropy = 8;
  return needleTex;
}

// Birch bark, painted once: chalky cream bark with a faint pink-grey cast, rows of dark horizontal lenticels, black
// chevron scars where old branches fell, peeling curls, and the dark fissured bark birches grow near the ground.
// The top-left 8x8 corner stays plain white: crown foliage maps there so the texture leaves its vertex colours alone.
let barkTex = null;
function birchBarkTexture() {
  if (barkTex) return barkTex;
  const W = 256, H = 2048;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  const r = makeRng(1717);
  // base: off-white with soft vertical streaks
  x.fillStyle = '#e9e4d8';
  x.fillRect(0, 0, W, H);
  for (let i = 0; i < 160; i++) {
    const px = r() * W, w = 6 + r() * 30;
    x.fillStyle = `rgba(${150 + r() * 60},${140 + r() * 50},${130 + r() * 50},${0.04 + r() * 0.06})`;
    x.fillRect(px, 0, w, H);
  }
  // pinkish / grey blotches
  for (let i = 0; i < 420; i++) {
    const px = r() * W, py = r() * H, rw = 8 + r() * 46, rh = 4 + r() * 22;
    x.fillStyle = r() < 0.5 ? `rgba(200,170,160,${0.08 + r() * 0.12})` : `rgba(120,118,110,${0.06 + r() * 0.1})`;
    x.beginPath(); x.ellipse(px, py, rw, rh, 0, 0, Math.PI * 2); x.fill();
  }
  // lenticels: thin dark horizontal dashes, denser and longer towards the base
  for (let i = 0; i < 2000; i++) {
    const py = Math.pow(r(), 0.8) * H;
    const low = py / H; // 1 = ground (canvas y grows downward; v=0 is the trunk base)
    const px = r() * W, len = 5 + r() * 16 + low * 10;
    x.strokeStyle = `rgba(40,34,30,${0.3 + r() * 0.4})`;
    x.lineWidth = 0.8 + r() * 1.3;
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + len, py + (r() - 0.5) * 1.5); x.stroke();
    if (px + len > W) { x.beginPath(); x.moveTo(px - W, py); x.lineTo(px + len - W, py); x.stroke(); }
  }
  // branch scars: black chevrons ("eyes") with a knot
  for (let i = 0; i < 34; i++) {
    const px = r() * W, py = r() * H * 0.88, w = 14 + r() * 28, h = 6 + r() * 11;
    for (const ox of [0, -W, W]) {
      x.fillStyle = 'rgba(28,24,22,0.92)';
      x.beginPath();
      x.moveTo(px + ox - w, py - h * 0.2);
      x.quadraticCurveTo(px + ox, py + h * 1.3, px + ox + w, py - h * 0.2);
      x.quadraticCurveTo(px + ox, py + h * 0.4, px + ox - w, py - h * 0.2);
      x.fill();
      x.beginPath(); x.ellipse(px + ox, py - h * 0.5, 3 + r() * 3, 2 + r() * 2, 0, 0, Math.PI * 2); x.fill();
    }
  }
  // peeling curls: light strips with a shadowed edge
  for (let i = 0; i < 40; i++) {
    const px = r() * W, py = r() * H * 0.9, w = 10 + r() * 30;
    x.fillStyle = 'rgba(250,246,238,0.9)';
    x.fillRect(px, py, w, 3 + r() * 3);
    x.fillStyle = 'rgba(120,90,70,0.5)';
    x.fillRect(px, py + 4, w, 1.5);
  }
  // the base: dark, rough, fissured bark climbing ~1.5 m with a ragged edge
  const baseH = H * 0.085;
  for (let px = 0; px < W; px += 2) {
    const top = H - baseH * (0.6 + 0.4 * Math.sin(px * 0.07) * Math.sin(px * 0.023 + 1)) - r() * 40;
    const g = x.createLinearGradient(0, top, 0, H);
    g.addColorStop(0, 'rgba(60,52,46,0)'); g.addColorStop(0.25, 'rgba(60,52,46,0.85)'); g.addColorStop(1, 'rgba(38,33,29,1)');
    x.fillStyle = g;
    x.fillRect(px, top, 2, H - top);
  }
  for (let i = 0; i < 90; i++) { // vertical fissures in the base
    const px = r() * W, py = H - r() * baseH;
    x.strokeStyle = `rgba(15,12,10,${0.5 + r() * 0.4})`; x.lineWidth = 1 + r() * 2;
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + (r() - 0.5) * 6, py - 20 - r() * 60); x.stroke();
  }
  x.fillStyle = '#ffffff';
  x.fillRect(0, 0, 8, 8);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  barkTex = t;
  return t;
}

function aspenGeometry(rng, far = false) {
  const b = new GeoBuilder();
  const H = 13;
  const white = C('#ffffff');
  // trunk: tapered, a little crooked, UV-mapped to the bark (u around, v up the trunk)
  const radial = far ? 5 : 10, rows = far ? 3 : 10;
  const trunkH = H * 0.82;
  const trunk = new THREE.CylinderGeometry(0.11, 0.21, trunkH, radial, rows);
  const tp = trunk.attributes.position;
  const lean = (rng() - 0.5) * 0.25, wob = rng() * 6;
  for (let i = 0; i < tp.count; i++) {
    const y = tp.getY(i) + trunkH / 2, t = y / trunkH;
    const flare = 1 + Math.max(0, 0.18 - t) * 2.2; // root flare
    tp.setX(i, tp.getX(i) * flare + lean * t * t * 1.4 + Math.sin(t * 7 + wob) * 0.05);
    tp.setZ(i, tp.getZ(i) * flare + Math.cos(t * 5 + wob) * 0.05);
  }
  trunk.computeVertexNormals();
  b.addGeometry(trunk, mat4(0, trunkH / 2, 0), white, { uvScale: [1, 1] });
  trunk.dispose();
  if (!far) {
    // a few thin, dark-tipped branches reaching up into the crown
    for (let i = 0; i < 6; i++) {
      const y = H * (0.48 + rng() * 0.3), a = rng() * Math.PI * 2, L = 1.2 + rng() * 1.4;
      const s = new THREE.Vector3(lean * (y / trunkH) ** 2 * 1.4, y, 0);
      const e = s.clone().add(new THREE.Vector3(Math.cos(a) * L, L * (0.6 + rng() * 0.5), Math.sin(a) * L));
      const g = new THREE.CylinderGeometry(0.02, 0.055, s.distanceTo(e), 5, 1);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), e.clone().sub(s).normalize());
      b.addGeometry(g, new THREE.Matrix4().compose(s.clone().add(e).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)), white, { uvScale: [0.3, 0.12] });
      g.dispose();
    }
  }
  // the crown: many small leafy lumps around a few clusters (not a handful of big faceted blobs, whose flat faces
  // self-shadowed into hard light/dark facets). Shaded softly around the crown's centre like the conifers.
  const leafA = C('#b8ae48'), leafB = C('#cfac4c'), leafC = C('#93a046');
  const clusters = far ? 3 : 6, per = far ? 1 : 5;
  const crownC = new THREE.Vector3(lean * 0.8, H * 0.74, 0);
  for (let i = 0; i < clusters; i++) {
    const a = rng() * Math.PI * 2, d = far ? 0.6 : 0.5 + rng() * 1.3;
    const cy = H * (0.6 + (far ? i * 0.13 : rng() * 0.36));
    const cc = new THREE.Vector3(Math.cos(a) * d + lean * 0.8, cy, Math.sin(a) * d);
    for (let j = 0; j < per; j++) {
      const r = far ? 2.4 : 0.75 + rng() * 0.6;
      const g = blobGeometry(r, 1, rng, far ? 0.2 : 0.16, 0.85);
      const o = far ? new THREE.Vector3() : new THREE.Vector3((rng() - 0.5) * 1.6, (rng() - 0.4) * 1.1, (rng() - 0.5) * 1.6);
      const center = cc.clone().add(o);
      const leaf = leafA.clone().lerp(rng() < 0.5 ? leafB : leafC, rng());
      const lift = 0.78 + 0.32 * THREE.MathUtils.clamp((center.y - H * 0.6) / (H * 0.35), 0, 1); // sunlit top, shaded inner bottom
      b.addGeometry(g, mat4(center.x, center.y, center.z, rng() * 6), (lx, ly) => leaf.clone().multiplyScalar(lift * (0.85 + 0.2 * (ly / r * 0.5 + 0.5))), {
        normalFn: (v, n) => { n.set(v.x - crownC.x, (v.y - crownC.y) * 0.8, v.z - crownC.z).normalize(); },
        uv: [0.004, 0.998], // plain white corner of the bark texture
      });
      g.dispose();
    }
  }
  return b.build();
}

// A dead standing tree: the bark half gone (silver wood showing in bands), a splintered top, tapering dead branches,
// some snapped short, a few hanging. Burnt ones are charred black low down, weathered grey higher up.
function snagGeometry(rng, burnt = false) {
  const b = new GeoBuilder();
  const H = burnt ? 11 : 15;
  const silver = C('#9a9284'), bark = C('#5a4636'), char = C('#1c1714'), ash = C('#4a4038');
  const colAt = (y) => {
    const f = y / H;
    if (burnt) return char.clone().lerp(ash, THREE.MathUtils.smoothstep(f, 0.25, 0.85));
    const band = Math.sin(y * 2.3 + Math.sin(y * 0.7) * 2) > 0.2; // peeled bands
    return (band ? silver : bark).clone().multiplyScalar(0.85 + f * 0.25);
  };
  const tg = new THREE.CylinderGeometry(0.07, 0.3, H, 7, 8);
  const tp = tg.attributes.position;
  const lean = (rng() - 0.5) * 0.4;
  for (let i = 0; i < tp.count; i++) { const y = tp.getY(i) + H / 2; tp.setX(i, tp.getX(i) + lean * (y / H) ** 2 * 1.5); }
  b.addGeometry(tg, mat4(0, H / 2, 0), (x, y) => colAt(y + H / 2));
  tg.dispose();
  // splintered top: three thin shards
  for (let k = 0; k < 3; k++) { const a = k * 2.1 + rng(); b.beam(V3(lean * 1.5, H - 0.1, 0), V3(lean * 1.5 + Math.cos(a) * 0.05, H + 0.4 + rng() * 0.6, Math.sin(a) * 0.05), 0.05, colAt(H), null, 3); }
  // root flare
  for (let k = 0; k < 4; k++) { const a = k * 1.57 + rng() * 0.6; b.addGeometry(new THREE.ConeGeometry(0.16, 0.9, 5), mat4(Math.cos(a) * 0.32, 0.12, Math.sin(a) * 0.32, -a, 1, 1, 1, 0, -(Math.PI / 2 + 0.3)), colAt(0)); }
  const n = burnt ? 7 : 11;
  for (let i = 0; i < n; i++) {
    const y = H * (0.28 + rng() * 0.62);
    const a = rng() * Math.PI * 2;
    const snapped = rng() < 0.4, hang = !burnt && rng() < 0.2;
    const L = ((1 - y / H) * 2.6 + 0.4) * (snapped ? 0.3 : 1);
    const sx = lean * (y / H) ** 2 * 1.5;
    const dir = new THREE.Vector3(Math.cos(a), hang ? -0.7 : burnt ? 0.45 : -0.05 + rng() * 0.35, Math.sin(a)).normalize();
    const g = new THREE.CylinderGeometry(0.012, 0.055, L, 4, 1);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    b.addGeometry(g, new THREE.Matrix4().compose(new THREE.Vector3(sx, y, 0).addScaledVector(dir, L / 2), q, new THREE.Vector3(1, 1, 1)), colAt(y));
    g.dispose();
  }
  return b.build();
}

function bushGeometry(rng, kind) {
  // a shrub as a mound of many small leafy lumps (a lumpy, broken outline); no bare twigs (they read as black sticks)
  const b = new GeoBuilder();
  const base = kind === 0 ? C('#4a5c30') : kind === 1 ? C('#64703a') : C('#7a5a3a');
  const n = 16;
  for (let i = 0; i < n; i++) {
    const a = rng() * 6.28, d = Math.pow(rng(), 0.7) * 0.75;
    const r = 0.2 + rng() * 0.24 * (1 - d * 0.5);
    const y = 0.25 + (1 - d) * 0.45 + rng() * 0.15;
    const g = blobGeometry(r, 1, rng, 0.22, 0.8);
    const cc = base.clone().multiplyScalar(0.8 + rng() * 0.32);
    b.addGeometry(g, mat4(Math.cos(a) * d, y, Math.sin(a) * d, rng() * 6), (x, yy) => cc.clone().multiplyScalar(0.72 + 0.4 * (yy / r * 0.5 + 0.5) * (0.6 + y * 0.6)), {
      normalFn: (v, nn) => { nn.set(v.x, v.y - 0.15, v.z).normalize(); },
    });
    g.dispose();
  }
  return b.build();
}

export { rockGeometry };

export function logGeometry(rng, len = 7) {
  const b = new GeoBuilder();
  const bark = C('#5a4030'), end = C('#b08a5a');
  const g = new THREE.CylinderGeometry(0.32, 0.4, len, 8, 1);
  b.addGeometry(g, mat4(0, 0, 0, 0, 1, 1, 1, 0, Math.PI / 2), (x, y, z) => (Math.abs(y) > len / 2 - 0.01 ? end : bark));
  for (let i = 0; i < 4; i++) {
    const x = (rng() - 0.5) * len * 0.8, a = rng() * 6.28;
    b.beam(new THREE.Vector3(x, 0, 0), new THREE.Vector3(x + 0.3, Math.cos(a) * 1.0, Math.sin(a) * 1.0), 0.07, bark, null);
  }
  return b.build();
}

// The player pushes through bushes and saplings: xz, radius, strength (set every frame by the game)
export const PUSHER = { value: new THREE.Vector4(0, 0, 1.1, 0) };

// ---------------------------------------------------------------- wind material
export function vegetationMaterial({ height = 18, sway = 0.6, flutter = 0, map = null, push = 0, alphaTest = 0 } = {}) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map, alphaTest });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = ATMOS.uTime;
    shader.uniforms.uWind = ATMOS.uWind;
    shader.uniforms.uPusher = PUSHER;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uWind;\nuniform vec4 uPusher;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #else
          vec3 ip = vec3(0.0);
        #endif
        float hgt = max(position.y, 0.0) / ${height.toFixed(1)};
        float ph = ip.x * 0.13 + ip.z * 0.17;
        float gust = 0.6 + 0.4 * sin(uTime * 0.31 + ip.x * 0.01);
        float sway = (sin(uTime * 1.1 + ph) * 0.6 + sin(uTime * 2.3 + ph * 1.7) * 0.25) * uWind * gust;
        transformed.x += sway * hgt * hgt * ${sway.toFixed(2)};
        transformed.z += sway * hgt * hgt * ${(sway * 0.6).toFixed(2)} * cos(ph);
        ${flutter > 0 ? `transformed += normal * sin(uTime * 9.0 + position.x * 3.0 + position.y * 2.0 + ph) * ${flutter.toFixed(3)} * uWind * hgt;` : ''}
        ${push > 0 ? `
        #ifdef USE_INSTANCING
        {
          // bend away from the player: offset worked out in world space, then taken back into the instance's frame
          mat3 im = mat3(instanceMatrix);
          vec3 wpv = im * transformed + ip;
          vec2 away = wpv.xz - uPusher.xy;
          float dd = length(away);
          float k = smoothstep(uPusher.z, 0.0, dd) * uPusher.w * smoothstep(0.0, 0.5, position.y);
          vec3 dW = vec3(away / max(dd, 0.05), 0.0).xzy * k * ${push.toFixed(2)};
          dW.y = -k * ${(push * 0.35).toFixed(2)};
          transformed += transpose(im) * dW / max(dot(im[0], im[0]), 1e-4);
        }
        #endif` : ''}`);
  };
  mat.customProgramCacheKey = () => `veg-${height}-${sway}-${flutter}-${map ? 'map' : ''}-${push}-${alphaTest}`;
  return mat;
}

// ---------------------------------------------------------------- placement
const CHUNK = 100;
// which shape of a species stands here: the plain tree most often, the leaners, sparse and broken ones among them
function variantOf(sp, r) {
  if (sp === 'fir') return r < 0.42 ? 'fir' : r < 0.68 ? 'fir2' : r < 0.9 ? 'fir4' : 'fir3';
  if (sp === 'spruce') return r < 0.55 ? 'spruce' : r < 0.85 ? 'spruce2' : 'spruce3';
  return sp;
}

export function createVegetation(colliders, quality = 'high') {
  const rng = makeRng(4242);
  const group = new THREE.Group();
  const conifer = (o) => ({
    // the needle texture darkens a little on average: the foliage colours are lifted to make up for it
    trunk: C('#5b3a28'), top: C(o.top).multiplyScalar(1.25), tip: C(o.tip).multiplyScalar(1.2), edge: C(o.edge).multiplyScalar(1.25), under: C(o.under).multiplyScalar(1.2),
  });
  const firC = conifer({ top: '#3f5a33', tip: '#6d8a42', edge: '#2f4a2c', under: '#2c3c2a' });
  const spruceC = conifer({ top: '#34503c', tip: '#5a7a4a', edge: '#284434', under: '#26362c' });
  const youngC = conifer({ top: '#4e6a36', tip: '#86a048', edge: '#3a5630', under: '#30402a' });

  const species = {
    fir: { near: pineGeometry({ H: 18, tiers: 8, rMax: 3.6, rng, colors: firC }), far: pineGeometry({ H: 18, rMax: 3.6, rng, far: true, colors: firC }), mat: vegetationMaterial({ height: 18, sway: 0.5, map: needleTexture(), alphaTest: 0.5 }), r: 0.42 },
    spruce: { near: pineGeometry({ H: 20, tiers: 10, rMax: 2.7, seg: 9, rng, colors: spruceC }), far: pineGeometry({ H: 20, rMax: 2.7, rng, far: true, colors: spruceC }), mat: vegetationMaterial({ height: 20, sway: 0.45, map: needleTexture(), alphaTest: 0.5 }), r: 0.4 },
    fir2: { near: pineGeometry({ H: 18, tiers: 8, rMax: 3.6, rng, colors: firC, lean: 1, thin: [2, 5], asym: 0.25 }), far: pineGeometry({ H: 18, rMax: 3.6, rng, far: true, colors: firC, lean: 1, thin: [2, 5], asym: 0.25 }), mat: vegetationMaterial({ height: 18, sway: 0.5, map: needleTexture(), alphaTest: 0.5 }), r: 0.42 },
    fir3: { near: pineGeometry({ H: 18, tiers: 8, rMax: 3.6, rng, colors: firC, broken: 0.22, thin: [3], asym: 0.15 }), far: pineGeometry({ H: 18, rMax: 3.6, rng, far: true, colors: firC, broken: 0.22, thin: [3], asym: 0.15 }), mat: vegetationMaterial({ height: 18, sway: 0.5, map: needleTexture(), alphaTest: 0.5 }), r: 0.42 },
    fir4: { near: pineGeometry({ H: 18, tiers: 8, rMax: 3.6, rng, colors: firC, asym: 0.45, thin: [1, 4], lean: -0.6 }), far: pineGeometry({ H: 18, rMax: 3.6, rng, far: true, colors: firC, asym: 0.45, thin: [1, 4], lean: -0.6 }), mat: vegetationMaterial({ height: 18, sway: 0.5, map: needleTexture(), alphaTest: 0.5 }), r: 0.42 },
    spruce2: { near: pineGeometry({ H: 20, tiers: 10, rMax: 2.7, seg: 9, rng, colors: spruceC, lean: -0.8, thin: [3, 6], asym: 0.2 }), far: pineGeometry({ H: 20, rMax: 2.7, rng, far: true, colors: spruceC, lean: -0.8, thin: [3, 6], asym: 0.2 }), mat: vegetationMaterial({ height: 20, sway: 0.45, map: needleTexture(), alphaTest: 0.5 }), r: 0.4 },
    spruce3: { near: pineGeometry({ H: 20, tiers: 10, rMax: 2.7, seg: 9, rng, colors: spruceC, broken: 0.15, asym: 0.3 }), far: pineGeometry({ H: 20, rMax: 2.7, rng, far: true, colors: spruceC, broken: 0.15, asym: 0.3 }), mat: vegetationMaterial({ height: 20, sway: 0.45, map: needleTexture(), alphaTest: 0.5 }), r: 0.4 },
    young: { near: pineGeometry({ H: 6, tiers: 5, rMax: 1.9, seg: 8, rng, colors: youngC }), far: pineGeometry({ H: 6, rMax: 1.9, rng, far: true, colors: youngC }), mat: vegetationMaterial({ height: 6, sway: 0.25, push: 0.45, map: needleTexture(), alphaTest: 0.5 }), r: 0.18 },
    aspen: { near: aspenGeometry(rng), far: aspenGeometry(rng, true), mat: vegetationMaterial({ height: 13, sway: 0.55, flutter: 0.05, map: birchBarkTexture() }), r: 0.22 },
    snag: { near: snagGeometry(rng), far: snagGeometry(rng), mat: vegetationMaterial({ height: 15, sway: 0.08 }), r: 0.3 },
    burnt: { near: snagGeometry(rng, true), far: snagGeometry(rng, true), mat: vegetationMaterial({ height: 11, sway: 0.05 }), r: 0.3 },
    bush: { near: bushGeometry(rng, 0), far: null, mat: vegetationMaterial({ height: 1.5, sway: 0.06, push: 0.55 }), r: 0, nearOnly: true },
    bush2: { near: bushGeometry(rng, 1), far: null, mat: vegetationMaterial({ height: 1.5, sway: 0.06, push: 0.55 }), r: 0, nearOnly: true },
  };
  // four boulder shapes, each at two levels of detail built from the same seed (same silhouette)
  const rockSeeds = [0, 1, 2, 3].map(() => Math.floor(rng() * 1e6));
  const rockGeos = rockSeeds.map((sd) => rockGeometry(rng, 1, true, 4, sd));
  const rockGeosFar = rockSeeds.map((sd) => rockGeometry(rng, 1, true, 1, sd));
  const rockMat = rockMaterial();
  const logGeo = logGeometry(rng);
  const logMat = new THREE.MeshLambertMaterial({ vertexColors: true });

  const chunks = new Map();
  const getChunk = (x, z) => {
    const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
    const k = cx + ',' + cz;
    let c = chunks.get(k);
    if (!c) { c = { cx, cz, center: new THREE.Vector3((cx + 0.5) * CHUNK, 0, (cz + 0.5) * CHUNK), items: {} }; chunks.set(k, c); }
    return c;
  };
  // foliage you can push through (bushes, young firs' low branches): spatial hash for brushAt()
  const brushGrid = new Map();
  const BC = 4;
  const addBrush = (x, z, r) => {
    const k = Math.floor(x / BC) + ',' + Math.floor(z / BC);
    (brushGrid.get(k) || brushGrid.set(k, []).get(k)).push([x, z, r]);
  };
  const push = (sp, x, z, s, ry, tint, yOff = -0.25) => {
    if (sp === 'bush' || sp === 'bush2') addBrush(x, z, 0.95 * s);
    else if (sp === 'young' && s > 0.55) addBrush(x, z, 1.35 * s);
    const y = heightAt(x, z) + yOff * s;
    const c = getChunk(x, z);
    (c.items[sp] ||= []).push({ m: mat4(x, y, z, ry, s, s * (0.9 + hash2(x | 0, z | 0) * 0.25), s), tint });
    c.center.y = y;
  };

  const spacing = quality === 'low' ? 6.4 : 5.4;
  const half = GRID.half - 4;
  const tint = new THREE.Color();
  let count = 0;
  for (let gz = -half; gz < half; gz += spacing) {
    for (let gx = -half; gx < half; gx += spacing) {
      const rng = makeRng((Math.round(gx * 10) * 73856093) ^ (Math.round(gz * 10) * 19349663) ^ 4242); // per cell: edits elsewhere don't reshuffle the forest
      const x = gx + (rng() - 0.5) * spacing * 0.95;
      const z = gz + (rng() - 0.5) * spacing * 0.95;
      const wl = waterLevelAt(x, z);
      if (wl > -1e8 && heightAt(x, z) < wl + 0.3) continue; // the density raster bleeds past shorelines: no trees in the water
      const d = densityAt(x, z);
      const r = rng();
      const burn = burnAt(x, z);
      if (burn > 0.4) {
        if (r < 0.05 + burn * 0.12) {
          push(rng() < 0.85 ? 'burnt' : 'snag', x, z, 0.8 + rng() * 0.5, rng() * 6.28, null);
          if (Math.hypot(x, z) < PLAY_RADIUS) colliders.addCircle(x, z, 0.3);
        }
        continue;
      }
      if (r > d * 0.92) {
        // occasional lone tree in meadows
        if (d < 0.2 && r < 0.004 && meadowAt(x, z) > 0.5 && pathAt(x, z).d > 6 && waterLevelAt(x, z) < -1e8 && creekAt(x, z) > 6 && structureClear(x, z) > 0.99 && !onDam(x, z) && !underReservoir(x, z)) {
          push(variantOf('fir', rng()), x, z, 0.9 + rng() * 0.4, rng() * 6.28, null);
          colliders.addCircle(x, z, 0.45);
        }
        continue;
      }
      // the density raster is coarse: it bleeds onto the dam, into creek channels and up to buildings
      if (onDam(x, z) || creekAt(x, z) < 3.5 || structureClear(x, z) < 0.05 || underReservoir(x, z)) continue;
      const birch = birchAt(x, z);
      let sp;
      const q = rng();
      if (birch > 0.3 && q < birch * 0.85) sp = 'aspen';
      else if (q < 0.03) sp = 'snag';
      else if (q < 0.2 || d < 0.35) sp = rng() < 0.6 ? 'young' : 'fir';
      else sp = rng() < 0.62 ? 'fir' : 'spruce';
      sp = variantOf(sp, rng());
      // a wider spread of sizes: mostly mid-aged trees, some old giants, some thin poles
      let s = sp === 'young' ? 0.6 + rng() * 0.8 : 0.55 + Math.pow(rng(), 1.3) * 0.9;
      const t = rng();
      tint.setRGB(0.88 + t * 0.2, 0.9 + rng() * 0.16, 0.86 + (1 - t) * 0.18);
      push(sp, x, z, s, rng() * 6.28, tint.clone());
      count++;
      if (Math.hypot(x, z) < PLAY_RADIUS + 10 || canyonWalk(x, z)) colliders.addCircle(x, z, species[sp].r * s + 0.12);
    }
  }

  // understory bushes
  for (let gz = -half; gz < half; gz += 3.6) {
    for (let gx = -half; gx < half; gx += 3.6) {
      const x = gx + (rng() - 0.5) * 3.4, z = gz + (rng() - 0.5) * 3.4;
      if (Math.hypot(x, z) > PLAY_RADIUS + 40) continue;
      const d = densityAt(x, z);
      const edge = d * (1 - d) * 4; // forest edges get the most shrubs
      if (rng() > edge * 0.16 + d * 0.03) continue;
      if (pathAt(x, z).d < 2.6 || creekAt(x, z) < 3 || waterLevelAt(x, z) > -1e8 || underReservoir(x, z)) continue;
      push(rng() < 0.6 ? 'bush' : 'bush2', x, z, 0.7 + rng() * 0.7, rng() * 6.28, null, 0);
    }
  }

  // rocks & boulders
  const rocks = [];
  for (let i = 0; i < 2600; i++) {
    const x = (rng() - 0.5) * 2 * (PLAY_RADIUS + 60), z = (rng() - 0.5) * 2 * (PLAY_RADIUS + 60);
    const n = normalAt(x, z);
    const slope = 1 - n[1];
    const cd = creekAt(x, z);
    const p = pathAt(x, z);
    const chance = 0.12 + slope * 1.6 + (cd < 10 ? 0.5 : 0) + birchAt(x, z) * 0.15;
    if (rng() > chance) continue;
    if (p.d < 2.5) continue;
    if (['cabin', 'station', 'damHouse', 'campsite', 'repeaterA', 'repeaterB', 'repeaterC', 'mine', 'trailhead', 'overlook'].some((k) => Math.hypot(x - POI[k].x, z - POI[k].z) < 14) || inClearing(x, z)) continue;
    const wl = waterLevelAt(x, z);
    const h = heightAt(x, z);
    if (wl > -1e8 && h < wl - 1.5) continue;
    let s = 0.3 + Math.pow(rng(), 3) * 2.6;
    if (cd < 8) s = 0.3 + rng() * 0.9;
    rocks.push({ x, z, s, v: (rng() * 4) | 0, ry: rng() * 6.28 });
  }
  // hand-placed boulders for landmarks
  [[44, -150, 2.4], [32, -136, 1.6], [50, -130, 1.3], [-330, 40, 1.8], [-360, 10, 2.2], [360, -250, 2.0], [330, -230, 1.4],
    [46, 328, 2.6], [30, 316, 1.7], [-244, -364, 2.0], [-282, -370, 1.6], [-30, 140, 1.4], [-176, 196, 1.1]].forEach(([x, z, s]) => rocks.push({ x, z, s, v: (x & 3), ry: x * 0.1, hand: true }));
  for (const r of rocks) {
    // settle on the lowest ground under the footprint, so the downhill side of a rock on a bank does not float
    let lo = heightAt(r.x, r.z);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; lo = Math.min(lo, heightAt(r.x + Math.cos(a) * r.s * 0.95, r.z + Math.sin(a) * r.s * 0.95)); }
    if (!r.hand && heightAt(r.x, r.z) - lo > r.s * 0.6) continue; // on a cut bank it would sink out of sight (and its collider stay)
    const y = lo - r.s * 0.12;
    const c = getChunk(r.x, r.z);
    (c.items['rock' + r.v] ||= []).push({ m: mat4(r.x, y, r.z, r.ry, r.s, r.s * (0.8 + (r.v % 2) * 0.3), r.s * 1.1) });
    if (r.s > 0.6) colliders.addCircle(r.x, r.z, r.s * 0.95);
  }

  // fallen logs
  for (let i = 0; i < 380; i++) {
    const x = (rng() - 0.5) * 2 * PLAY_RADIUS, z = (rng() - 0.5) * 2 * PLAY_RADIUS;
    if (densityAt(x, z) < 0.45 || pathAt(x, z).d < 4 || creekAt(x, z) < 5) continue;
    if (['cabin', 'station', 'damHouse', 'campsite', 'mine'].some((k) => Math.hypot(x - POI[k].x, z - POI[k].z) < 18) || inClearing(x, z, 4)) continue;
    const ry = rng() * Math.PI;
    const s = 0.7 + rng() * 0.5;
    const y = heightAt(x, z) + 0.3 * s;
    const c = getChunk(x, z);
    (c.items.log ||= []).push({ m: mat4(x, y, z, ry, s) });
    const dx = Math.cos(ry), dz = -Math.sin(ry);
    for (let k = -2; k <= 2; k++) colliders.addCircle(x + dx * k * 1.4 * s, z + dz * k * 1.4 * s, 0.45 * s);
  }

  // build instanced meshes per chunk
  const geos = {
    ...Object.fromEntries(Object.entries(species).map(([k, v]) => [k, v])),
  };
  const lodList = [];
  for (const c of chunks.values()) {
    const entry = { center: c.center, near: [], far: [] };
    for (const [sp, list] of Object.entries(c.items)) {
      let nearGeo, farGeo, mat, cast = true;
      if (sp.startsWith('rock')) { nearGeo = rockGeos[+sp.slice(4)]; farGeo = rockGeosFar[+sp.slice(4)]; mat = rockMat; }
      else if (sp === 'log') { nearGeo = logGeo; farGeo = null; mat = logMat; }
      else { const s = geos[sp]; nearGeo = s.near; farGeo = s.far; mat = s.mat; cast = !s.nearOnly; }
      const make = (geo, castShadow) => {
        const im = new THREE.InstancedMesh(geo, mat, list.length);
        list.forEach((it, i) => { im.setMatrixAt(i, it.m); if (it.tint) im.setColorAt(i, it.tint); });
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
        im.computeBoundingSphere();
        im.castShadow = castShadow;
        im.receiveShadow = true;
        im.matrixAutoUpdate = false;
        group.add(im);
        return im;
      };
      if (list.some((it) => it.tint) === false && !sp.startsWith('rock') && sp !== 'log') {
        // give untinted species a neutral tint so instanceColor is consistent
      }
      const nm = make(nearGeo, cast);
      nm.userData.sp = sp.startsWith('rock') ? 'rock' : sp;
      entry.near.push(nm);
      if (farGeo && farGeo !== nearGeo) entry.far.push(make(farGeo, false));
      else if (farGeo === nearGeo) entry.nearShared = true;
    }
    lodList.push(entry);
  }

  let nearDist = quality === 'low' ? 110 : quality === 'medium' ? 150 : 190;
  function update(camPos) {
    for (const e of lodList) {
      const dx = e.center.x - camPos.x, dz = e.center.z - camPos.z;
      const d = Math.sqrt(dx * dx + dz * dz) - CHUNK * 0.7;
      const near = d < nearDist;
      for (const m of e.near) {
        // logs share geometry in both LODs (hide only when very far); detailed rocks swap to their low-poly twin early
        const isRock = m.material === rockMat;
        const isBush = m.geometry === species.bush.near || m.geometry === species.bush2.near;
        m.visible = isRock ? d < 70 : m.material === logMat ? d < 420 : isBush ? d < 90 : near;
      }
      for (const m of e.far) m.visible = m.material === rockMat ? d >= 70 && d < 420 : !near;
    }
  }
  // 0..1: how deep into foliage the point x,z is
  function brushAt(x, z) {
    let best = 0;
    const i0 = Math.floor(x / BC), j0 = Math.floor(z / BC);
    for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) {
      const a = brushGrid.get(i + ',' + j);
      if (a) for (const [bx, bz, r] of a) { const d = Math.hypot(x - bx, z - bz); if (d < r) best = Math.max(best, 1 - d / r); }
    }
    return Math.min(1, best * 1.6);
  }
  return { group, update, count, brushAt, setNearDist: (v) => (nearDist = v) };
}
