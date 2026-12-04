// The Kestrel Mine: a hand-cut adit through living rock that opens into Daniel's den, with the old shaft at the back.
// The rock is one continuous noise-displaced shell (tunnel → flare → chamber → rounded back wall), faceted and
// vertex-painted (strata, quartz veins, rust and copper stains, damp, soot) with a tileable bump texture on top.
import * as THREE from 'three';
import { GeoBuilder, mat4, textTexture, blobGeometry } from '../engine/geo.js';
import { POI, MINE, heightAt, mineHalfWidth } from './layout.js';
import { PAL, C, V, frameAt, texturedPlane } from './propkit.js';
import * as T from './textures.js';
import { withArt } from './textures.js';
import { rockGeometry, rockMaterial } from './rocks.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const think = (g, text) => g.dlg.play([{ s: 'N', t: text }], { interruptible: true }); // noticing: subtitle only, not voiced

// ---------------------------------------------------------------- 3D value noise (deterministic)
function hash3(x, y, z) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
function vnoise3(x, y, z) { // -1..1
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a, b, t) => a + (b - a) * t;
  const c = (i, j, k) => hash3(xi + i, yi + j, zi + k);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w) * 2 - 1;
}
function fbm3(x, y, z, oct = 3) {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { s += vnoise3(x * f + i * 17.3, y * f - i * 9.1, z * f + i * 5.7) * a; n += a; a *= 0.5; f *= 2.03; }
  return s / n;
}
const sat = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sstep = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- canvas textures
// Tileable rock: fbm + Voronoi fracture lines. Returns a soft grey detail map (multiplies the vertex paint) and a bump map.
function rockTextures({ cracks = true } = {}) {
  const S = 512;
  const lattice = (cells, seed) => { const a = new Float32Array(cells * cells); let s = seed; for (let i = 0; i < a.length; i++) { s = (s * 16807) % 2147483647; a[i] = s / 2147483647; } return a; };
  const tnoise = (cells, seed) => {
    const L = lattice(cells, seed), out = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const fx = (x / S) * cells, fy = (y / S) * cells, x0 = Math.floor(fx), y0 = Math.floor(fy);
      const u = fx - x0, v = fy - y0, uu = u * u * (3 - 2 * u), vv = v * v * (3 - 2 * v);
      const g = (i, j) => L[((y0 + j) % cells) * cells + ((x0 + i) % cells)];
      out[y * S + x] = (g(0, 0) * (1 - uu) + g(1, 0) * uu) * (1 - vv) + (g(0, 1) * (1 - uu) + g(1, 1) * uu) * vv;
    }
    return out;
  };
  const oct = [tnoise(4, 11), tnoise(8, 23), tnoise(16, 37), tnoise(32, 41), tnoise(64, 53)];
  // Voronoi cracks (wrapping)
  const G = 5, pts = lattice(G * G * 2, 77);
  const crack = new Float32Array(S * S), cellId = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const fx = (x / S) * G, fy = (y / S) * G, cx = Math.floor(fx), cy = Math.floor(fy);
    let f1 = 9, f2 = 9, id = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const gx = (cx + i + G) % G, gy = (cy + j + G) % G, k = (gy * G + gx) * 2;
      const px = cx + i + pts[k] * 0.85 + 0.075, py = cy + j + pts[k + 1] * 0.85 + 0.075;
      const d = Math.hypot(px - fx, py - fy);
      if (d < f1) { f2 = f1; f1 = d; id = pts[k]; } else if (d < f2) f2 = d;
    }
    // fractures, not cobbles: thin, and only where a noise field lets the crack run
    const run = oct[1][y * S + x] * 0.6 + oct[2][y * S + x] * 0.4;
    crack[y * S + x] = 1 - (1 - sstep(0.0, 0.025, f2 - f1)) * sstep(0.45, 0.6, run);
    cellId[y * S + x] = id;
  }
  const cMap = document.createElement('canvas'); cMap.width = cMap.height = S;
  const cBump = document.createElement('canvas'); cBump.width = cBump.height = S;
  const xm = cMap.getContext('2d'), xb = cBump.getContext('2d');
  const im = xm.createImageData(S, S), ib = xb.createImageData(S, S);
  for (let i = 0; i < S * S; i++) {
    const lo = oct[0][i] * 0.5 + oct[1][i] * 0.5, hi = oct[2][i] * 0.5 + oct[3][i] * 0.3 + oct[4][i] * 0.2;
    const grit = oct[4][i];
    const cr = cracks ? crack[i] : 1;
    // each fracture plate gets its own slight tone; cracks dark; fine grit
    let v = 0.74 + (cellId[i] - 0.5) * 0.07 + (lo - 0.5) * 0.3 + (hi - 0.5) * 0.22;
    v = v * (0.55 + 0.45 * cr);
    if (grit > 0.8) v += 0.08; else if (grit < 0.2) v -= 0.06;
    if (!cracks) { const sp = Math.sin(i * 12.9898) * 43758.5453; const r = sp - Math.floor(sp); if (r > 0.93) v += 0.14; else if (r < 0.05) v -= 0.18; }
    v = sat(v);
    im.data[i * 4] = v * 255; im.data[i * 4 + 1] = v * 247; im.data[i * 4 + 2] = v * 236; im.data[i * 4 + 3] = 255;
    const h = sat(0.15 + lo * 0.4 + hi * 0.4 + (cellId[i] - 0.5) * 0.1 - (1 - cr) * 0.4);
    ib.data[i * 4] = ib.data[i * 4 + 1] = ib.data[i * 4 + 2] = h * 255; ib.data[i * 4 + 3] = 255;
  }
  xm.putImageData(im, 0, 0); xb.putImageData(ib, 0, 0);
  const mk = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: mk(cMap, true), bump: mk(cBump, false) };
}

// Weathered timber: grain streaks along v, checks (cracks), a couple of knots. Grey-ish so it multiplies vertex colour.
function woodTexture() {
  const W = 128, H = 512;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = '#c8c0b4'; x.fillRect(0, 0, W, H);
  let s = 5;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 70; i++) {
    const px = r() * W, wv = 1 + r() * 3, dark = r() < 0.6;
    x.strokeStyle = dark ? `rgba(40,28,18,${0.08 + r() * 0.18})` : `rgba(255,248,230,${0.05 + r() * 0.1})`;
    x.lineWidth = wv;
    x.beginPath(); x.moveTo(px, 0);
    for (let y = 0; y <= H; y += 32) x.lineTo(px + Math.sin(y * 0.01 + i) * 3 + (r() - 0.5) * 2, y);
    x.stroke();
  }
  for (let i = 0; i < 9; i++) { // checks
    const px = r() * W, y0 = r() * H, len = 40 + r() * 160;
    x.strokeStyle = 'rgba(20,12,8,0.55)'; x.lineWidth = 1 + r() * 1.5;
    x.beginPath(); x.moveTo(px, y0); x.lineTo(px + (r() - 0.5) * 6, y0 + len); x.stroke();
  }
  for (let i = 0; i < 3; i++) { // knots
    const kx = r() * W, ky = r() * H;
    for (let k = 5; k > 0; k--) { x.fillStyle = `rgba(50,32,20,${0.12 + (5 - k) * 0.08})`; x.beginPath(); x.ellipse(kx, ky, k * 2.6, k * 4.5, 0, 0, 6.28); x.fill(); }
  }
  for (let i = 0; i < 2500; i++) { x.fillStyle = `rgba(0,0,0,${r() * 0.08})`; x.fillRect(r() * W, r() * H, 1, 2 + r() * 4); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// A cobweb: radial threads + a sagging spiral, on transparent canvas.
function cobwebTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d');
  x.strokeStyle = 'rgba(235,230,220,0.55)'; x.lineWidth = 1.2;
  const cx = 8, cy = 8, n = 9;
  for (let i = 0; i < n; i++) { const a = (i / (n - 1)) * Math.PI / 2; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * 250, cy + Math.sin(a) * 250); x.stroke(); }
  x.lineWidth = 0.9;
  for (let r = 18; r < 240; r += 13 + r * 0.06) {
    x.beginPath();
    for (let i = 0; i < n; i++) { const a = (i / (n - 1)) * Math.PI / 2, rr = r - (i % 2) * 3; const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr; if (i) x.quadraticCurveTo(cx + Math.cos(a - 0.1) * (rr - 6), cy + Math.sin(a - 0.1) * (rr - 6), px, py); else x.moveTo(px, py); }
    x.stroke();
  }
  x.strokeStyle = 'rgba(235,230,220,0.25)'; x.lineWidth = 2;
  for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(cx + 40 + i * 30, cy + 10); x.quadraticCurveTo(cx + 60 + i * 20, cy + 80, cx + 10, cy + 60 + i * 30); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function lilyDrawingTexture(variant = 0) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 192;
  const x = c.getContext('2d');
  x.fillStyle = variant === 2 ? '#e8e0f0' : '#efe6d0'; x.fillRect(0, 0, 256, 192);
  x.lineWidth = 4; x.lineCap = 'round';
  if (variant === 1) {
    x.strokeStyle = '#3a6a9a'; x.beginPath(); x.ellipse(128, 120, 90, 40, 0, 0, 6.28); x.stroke();
    x.strokeStyle = '#7a4a2a'; x.beginPath(); x.moveTo(128, 120); x.lineTo(128, 40); x.lineTo(150, 60); x.stroke();
    x.fillStyle = '#5a3a8a'; x.font = '18px "Special Elite", monospace'; x.fillText('DROWNED CASTLE', 40, 30);
  } else if (variant === 2) {
    x.strokeStyle = '#2a2a2a';
    for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(60 + i * 60, 170); x.lineTo(60 + i * 60, 60); x.stroke(); x.beginPath(); x.moveTo(40 + i * 60, 80); x.lineTo(80 + i * 60, 80); x.stroke(); }
    x.fillStyle = '#5a3a8a'; x.font = '18px "Special Elite", monospace'; x.fillText('ALFRED  BETTY  CARL', 20, 30);
  } else {
    x.strokeStyle = '#3a7a3a';
    for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(20 + i * 48, 170); x.lineTo(40 + i * 48, 90); x.lineTo(60 + i * 48, 170); x.stroke(); }
    x.strokeStyle = '#d8a020'; x.beginPath(); x.arc(210, 40, 18, 0, 6.28); x.stroke();
    x.strokeStyle = '#2a2a2a'; x.beginPath(); x.moveTo(100, 170); x.lineTo(100, 120); x.moveTo(100, 130); x.lineTo(85, 150); x.moveTo(100, 130); x.lineTo(115, 150); x.stroke();
    x.beginPath(); x.arc(100, 110, 9, 0, 6.28); x.stroke();
    x.beginPath(); x.moveTo(140, 170); x.lineTo(140, 140); x.stroke(); x.beginPath(); x.arc(140, 133, 6, 0, 6.28); x.stroke();
    x.fillStyle = '#5a3a8a'; x.font = '18px "Special Elite", monospace'; x.fillText('ME + DAD', 60, 30);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const [art, caption, adult] = DRAWINGS[variant];
  withArt(art, t, (img) => {
    const s = Math.max(256 / img.width, 192 / img.height);
    x.drawImage(img, (img.width - 256 / s) / 2, (img.height - 192 / s) / 2, 256 / s, 192 / s, 0, 0, 256, 192);
    // her captions wobble in purple crayon; the adult's copies are printed too neatly, in pencil
    x.save(); x.translate(14, 24); x.rotate(adult ? 0 : -0.04 + (variant % 3) * 0.03);
    x.fillStyle = adult ? '#4a4a4a' : ['#5a3a8a', '#2a5a9a', '#b03a2a'][variant % 3]; x.font = adult ? '14px "Josefin Sans", sans-serif' : '16px "Special Elite", monospace';
    x.fillText(caption, 0, 0); x.restore();
  });
  return t;
}

// The nine drawings on the board in the mine: [art, caption, drawn by an adult]
const DRAWINGS = [
  ['drawing_tower', 'ME + DAD'], ['drawing_castle', 'DROWNED CASTLE'], ['drawing_cabin', 'OUR CABIN'],
  ['drawing_lookout', 'MOM AT WORK'], ['drawing_fishing', 'BIGGEST FISH'], ['drawing_deer', 'DEERS'],
  ['drawing_cart', 'THE ORE CART'], ['drawing_towers', 'ALFRED BETTY CARL'], ['drawing_adult', 'LILY', true],
];

// ---------------------------------------------------------------- small geometry helpers
const _n = new THREE.Vector3(), _e1 = new THREE.Vector3(), _e2 = new THREE.Vector3();
function pushTri(b, a, c, d, col, ua, uc, ud) {
  _e1.subVectors(c, a); _e2.subVectors(d, a); _n.crossVectors(_e1, _e2).normalize();
  for (const [p, u] of [[a, ua], [c, uc], [d, ud]]) { b.pos.push(p.x, p.y, p.z); b.nor.push(_n.x, _n.y, _n.z); b.col.push(col.r, col.g, col.b); b.uv.push(u[0], u[1]); }
}
// tapered limb a→c (local points through matrix m); faces whose normal points up get the dust colour
function limbM(b, m, a, c, r0, r1, base, dust, seg = 8, sx = 1) {
  const A = a.clone().applyMatrix4(m), Cc = c.clone().applyMatrix4(m);
  const d = Cc.clone().sub(A), len = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, false);
  const M = new THREE.Matrix4().compose(A.clone().add(Cc).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(sx, 1, 1));
  let ny = 0;
  b.addGeometry(g, M, dust ? () => (ny > 0.55 ? dust : base) : base, { normalFn: (v, n) => { ny = n.y; } });
  g.dispose();
}
function sphereM(b, m, x, y, z, r, color, sx = 1, sy = 1, sz = 1, seg = 8) {
  const g = new THREE.SphereGeometry(r, seg, Math.max(4, seg >> 1));
  b.addGeometry(g, mat4(x, y, z, 0, sx, sy, sz).premultiply(m), color);
  g.dispose();
}
// a displaced blob with shared vertices and smooth normals (cloth: blanket, pillow, coat)
function softBlob(r, detail, rng, amp, squash) {
  const g0 = blobGeometry(r, detail, rng, amp, squash);
  g0.deleteAttribute('normal'); g0.deleteAttribute('uv');
  const g = mergeVertices(g0, 1e-4);
  g0.dispose();
  g.computeVertexNormals();
  return g;
}
const jitter = (c, rng, k = 0.12) => c.clone().multiplyScalar(1 - k + rng() * k * 2);
// Smooth-shaded indexed surface (shared vertices → no visible triangles). pts: local Vector3s, uvs: [u, v], idx: triangle
// indices, inward(p) → a direction the surface should face at p; colorAt(p, n, i) → Color per vertex.
function smoothSurface(f, pts, uvs, idx, inward, colorAt) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(pts.length * 3);
  pts.forEach((p, i) => { pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; });
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs.flat()), 2));
  // winding: test a few triangles against the inward direction and flip all if most face away
  let vote = 0;
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3();
  for (let t = 0; t < idx.length; t += 3 * Math.max(1, Math.floor(idx.length / 300))) {
    const a = pts[idx[t]], b = pts[idx[t + 1]], c = pts[idx[t + 2]];
    n.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a));
    vote += Math.sign(n.dot(inward(a)));
  }
  if (vote < 0) for (let t = 0; t < idx.length; t += 3) { const k = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = k; }
  g.setIndex(idx);
  g.computeVertexNormals();
  const nr = g.attributes.normal, col = new Float32Array(pts.length * 3), nv = new THREE.Vector3();
  pts.forEach((p, i) => { nv.fromBufferAttribute(nr, i); colorAt(p, nv, i).toArray(col, i * 3); });
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.applyMatrix4(f.m);
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

// ====================================================================== BUILD
export function buildMine(ctx) {
  const M = MINE.mouth;
  const fy = POI.mine.floor;
  const f = frameAt(M.x, M.z, 0, fy);
  const rng = ctx.rng;
  const L = MINE.length, w = MINE.width, h = MINE.height;
  const CL = MINE.chamber.len, CW = MINE.chamber.w, CH = MINE.chamber.h;
  const z0 = -L, z1 = -L - CL, FL = MINE.flare;
  const W = (x, y, z) => V(x, y, z).applyMatrix4(f.m);

  // materials
  const rt = rockTextures();
  rt.map.repeat.set(1, 1); rt.bump.repeat.set(1, 1);
  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: rt.map, bumpMap: rt.bump, bumpScale: 2.2, roughness: 0.82, metalness: 0 });
  const ft = rockTextures({ cracks: false });
  const floorMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: ft.map, bumpMap: ft.bump, bumpScale: 1.6, roughness: 0.9, metalness: 0 });
  const woodMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: woodTexture() });
  const metalMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.55 });
  const glossMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.05 });
  const surfaces = []; // smooth indexed rock / floor surfaces, added as their own meshes
  const rockB = new GeoBuilder(), woodB = new GeoBuilder(), metalB = new GeoBuilder(), glossB = new GeoBuilder(), b = new GeoBuilder();

  // ------------------------------------------------------------ rock shell
  // flare parameter: 0 in the tunnel, 1 in the chamber
  const flareT = (lz) => { const u = sat((-L - lz) / FL); return u * u * (3 - 2 * u); };
  const zEnd = z1, CAP = 1.8;
  const NSEG = 128;
  const rockAt = (x, y, z, t) => { // outward displacement (m) of the shell at its base position
    const big = fbm3(x * 0.32, y * 0.32, z * 0.32, 3);
    const ridge = 1 - Math.abs(vnoise3(x * 0.95 + 40, y * 0.95, z * 0.95));
    const fine = fbm3(x * 2.1, y * 2.1, z * 2.1, 2);
    const amp = 1 + t * 0.9;
    let d = 0.24 + big * 0.42 * amp + ridge * ridge * ridge * 0.26 + fine * 0.09;
    return d;
  };
  const profile = (lz) => {
    const t = flareT(lz);
    const hw = mineHalfWidth(Math.max(lz, zEnd)) + 0.14 + Math.max(0, lz + 1.2) * 0.35; // mouth flares a little
    const H = h + 0.38 + (CH + 0.32 - h - 0.38) * t;
    const n = 3 + t * 1.2; // boxier chamber so the cribbing fits under the roof
    return { t, hw, H, n };
  };
  const zs = [];
  for (let z = 0.7; z > -L; z -= 0.2) zs.push(z);
  for (let z = -L; z > zEnd; z -= 0.24) zs.push(z);
  for (let i = 1; i <= 22; i++) { const k = 1 - 0.7 * (i / 22); zs.push(zEnd - Math.sqrt(1 - k * k) * CAP); } // shrink evenly to 30 %; a rock patch closes the rest
  const NP = NSEG + 3; // skirt + arch(NSEG+1) + skirt
  const grid = [], dgrid = [], ugrid = [], vgrid = [];
  for (const lz of zs) {
    const zc = Math.max(lz, zEnd);
    const P = profile(zc);
    const q = lz < zEnd ? sat((zEnd - lz) / CAP) : 0;
    const k = Math.sqrt(Math.max(0, 1 - q * q)); // back wall: rings shrink toward the middle
    const cy = P.H * 0.42;
    const ring = [], dr = [], ur = [];
    let arc = 0, prev = null;
    for (let j = 0; j < NP; j++) {
      let bx, by;
      if (j === 0 || j === NP - 1) { bx = (j === 0 ? -1 : 1) * P.hw; by = -0.3; } else {
        const th = Math.PI * (1 - (j - 1) / NSEG), c = Math.cos(th), s = Math.sin(th);
        bx = P.hw * Math.sign(c) * Math.pow(Math.abs(c), 2 / P.n);
        by = P.H * Math.pow(Math.abs(s), 2 / P.n);
      }
      // displacement direction: away from the ring centre (horizontal for the skirt)
      let dx = bx, dy = j === 0 || j === NP - 1 ? 0 : (by - cy) * 0.8;
      const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
      let px, py, pz, d;
      if (k < 1) {
        // back dome: shrink the base ring toward the floor centre, then displace with noise sampled where the point
        // really is (sampling the unshrunk ring would stretch the bumps into radial streaks)
        const sx = bx * k, sy = -0.3 + (by + 0.3) * k, sz = lz;
        let ox = sx, oy = sy + 0.3, oz = (sz - zEnd) * 1.4;
        const ol = Math.hypot(ox, oy, oz) || 1; ox /= ol; oy /= ol; oz /= ol;
        d = Math.max(-0.05, rockAt(sx, Math.max(0, sy), sz, 1));
        px = sx + ox * d; py = sy + oy * d; pz = sz + oz * d;
      } else {
        d = rockAt(bx, Math.max(0, by), lz, P.t);
        const floorZone = by < 2.2 && lz > zEnd - 0.01;
        d = Math.max(d, floorZone ? -0.02 : -0.08);
        if (by > P.H * 0.8) d = Math.max(d, -0.06);
        px = bx + dx * d; py = by + dy * d; pz = lz;
      }
      if (prev) arc += Math.hypot(px - prev[0], py - prev[1], pz - prev[2]); // texture u: arc length along the ring
      prev = [px, py, pz];
      ring.push(V(px, py, pz)); dr.push(d); ur.push(arc);
    }
    grid.push(ring); dgrid.push(dr); ugrid.push(ur); vgrid.push(lz - (1 - k) * 3.2); // v keeps running over the back dome
  }
  const rockCol = new THREE.Color(), cA = C('#7a7266'), cB = C('#5a544c'), cSand = C('#9a8c74'), cShale = C('#3e3934'), cQuartz = C('#d8d0bc'), cRust = C('#8e5532'), cCopper = C('#5f7a68'), cSoot = C('#1e1a17');
  const soot = W(-0.6, CH, z0 - 9); // above Daniel's candles
  const paint = (x, y, z, d, ny) => {
    const base = fbm3(x * 0.16, y * 0.16, z * 0.16, 2);
    rockCol.copy(cA).lerp(cB, sat(base * 0.9 + 0.5));
    // tilted strata, pinched by noise
    const sv = y * 1.35 + x * 0.1 + z * 0.06 + fbm3(x * 0.35, y * 0.35, z * 0.35, 2) * 1.1;
    const band = Math.sin(sv * 2.3);
    if (band > 0.72) rockCol.lerp(cSand, (band - 0.72) * 2.4);
    else if (band < -0.86) rockCol.lerp(cShale, (-band - 0.86) * 5);
    // quartz veins and the rust that bleeds down from them
    const vn = Math.abs(vnoise3(x * 0.42 + 3.1, y * 0.42 - 7.7, z * 0.42 + 1.3));
    if (vn < 0.055) rockCol.lerp(cQuartz, (1 - vn / 0.055) * 0.85);
    const streak = fbm3(x * 0.9, y * 0.12, z * 0.9, 2);
    if (streak > 0.28) rockCol.lerp(cRust, sat((streak - 0.28) * 2.2) * 0.75);
    const cu = fbm3(x * 0.5 + 11, y * 0.5, z * 0.5 - 4, 2);
    if (cu > 0.42) rockCol.lerp(cCopper, sat((cu - 0.42) * 3) * 0.6);
    // damp: dark near the floor and in vertical seep streaks
    let wet = sstep(0.7, 0.0, y) * 0.35;
    const seep = fbm3(x * 1.4 + 5, y * 0.08, z * 1.4, 2);
    if (seep > 0.35) wet += sat((seep - 0.35) * 3) * 0.3;
    rockCol.multiplyScalar(1 - wet);
    // recesses darker, protrusions lighter; downward faces a touch darker
    rockCol.multiplyScalar(1.1 - sat((d - 0.15) * 0.7) * 0.45 - (ny < -0.5 ? 0.08 : 0));
    // candle soot on the den roof
    const sd = Math.hypot(x - (soot.x - f.x), z - (soot.z - f.z));
    if (y > 2.6 && sd < 2.6) rockCol.lerp(cSoot, sstep(2.6, 0.4, sd) * sstep(2.6, 4.2, y) * 0.8);
    return rockCol.multiplyScalar(0.93 + vnoise3(x * 2.7, y * 2.7, z * 2.7) * 0.09);
  };
  const US = 0.42;
  {
    const pts = [], uvs = [], ds = [], idx = [];
    zs.forEach((lz, i) => grid[i].forEach((p, jj) => { pts.push(p); uvs.push([ugrid[i][jj] * US, vgrid[i] * US]); ds.push(dgrid[i][jj]); }));
    for (let i = 0; i < zs.length - 1; i++) for (let jj = 0; jj < NP - 1; jj++) {
      const a = i * NP + jj, bq = a + 1, c = a + NP + 1, d = a + NP;
      if ((i + jj) % 2) idx.push(a, bq, c, a, c, d); else idx.push(a, bq, d, bq, c, d);
    }
    const ref = new THREE.Vector3();
    surfaces.push([smoothSurface(f, pts, uvs, idx, (p) => ref.set(0, profile(Math.max(p.z, zEnd)).H * 0.42, Math.max(p.z, zEnd - 0.3)).sub(p),
      (p, n, i) => paint(p.x, p.y, p.z, ds[i], n.y)), rockMat]);
  }
  // the last bit of the back wall: a rough patch of rock just behind the smallest ring
  {
    const zb = zEnd - Math.sqrt(1 - 0.09) * CAP - 0.08, S = 0.2;
    const pzf = (x, y) => zb - 0.1 - Math.abs(fbm3(x * 0.8, y * 0.8, 7, 3)) * 0.55 - Math.max(0, 1.2 - Math.hypot(x, y - 0.6)) * 0.25;
    const NX = Math.round(6.8 / S), NY = Math.round(2.9 / S), pts = [], uvs = [], idx = [];
    for (let iy = 0; iy <= NY; iy++) for (let ix = 0; ix <= NX; ix++) { const x = -3.4 + ix * S, y = -0.3 + iy * S; pts.push(V(x, y, pzf(x, y))); uvs.push([x * US, y * US]); }
    for (let iy = 0; iy < NY; iy++) for (let ix = 0; ix < NX; ix++) { const a = iy * (NX + 1) + ix; idx.push(a, a + 1, a + NX + 2, a, a + NX + 2, a + NX + 1); }
    surfaces.push([smoothSurface(f, pts, uvs, idx, () => V(0, 0, 1), (p, n) => paint(p.x, p.y, p.z, 0.3 + (zb - p.z), n.y)), rockMat]);
  }

  // ------------------------------------------------------------ floor: packed dirt, gravel, damp rut between the rails
  const shaft = { x: 3.2, z: z1 + 3.2, s: 1.6 };
  const FC = 0.3;
  const fh = (x, z) => 0.02 + fbm3(x * 1.7, 0, z * 1.7, 2) * 0.018;
  const cDirt = C('#5a4e42'), cGravel = C('#6c655b'), cDamp = C('#3a322a'), cTrod = C('#4a4038');
  const fcol = new THREE.Color();
  {
    const pts = [], uvs = [], idx = [], vmap = new Map();
    const vert = (ix, iz) => {
      const k = ix * 100000 + iz;
      if (vmap.has(k)) return vmap.get(k);
      const x = -6.9 + ix * FC, z = 0.8 - iz * FC;
      pts.push(V(x, fh(x, z), z)); uvs.push([x * 0.5, z * 0.5]); vmap.set(k, pts.length - 1);
      return pts.length - 1;
    };
    const NZ = Math.ceil((0.8 - (zEnd - CAP)) / FC), NX = Math.ceil(13.8 / FC);
    for (let iz = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) {
      const cx = -6.9 + (ix + 0.5) * FC, cz = 0.8 - (iz + 0.5) * FC;
      const hw = mineHalfWidth(Math.max(cz, zEnd)) + 0.75 + Math.max(0, cz + 1.2) * 0.4;
      if (Math.abs(cx) > hw) continue;
      if (Math.abs(cx - shaft.x) < shaft.s - 0.05 && Math.abs(cz - shaft.z) < shaft.s - 0.05) continue;
      const a = vert(ix, iz), bq = vert(ix + 1, iz), c = vert(ix + 1, iz + 1), d = vert(ix, iz + 1);
      idx.push(a, bq, c, a, c, d);
    }
    const floorCol = (p) => {
      const cx = p.x, cz = p.z;
      const n = fbm3(cx * 0.5, 3, cz * 0.5, 2);
      fcol.copy(cDirt).lerp(cGravel, sat(n + 0.4));
      const mhw = mineHalfWidth(Math.max(cz, zEnd));
      fcol.lerp(cGravel, sstep(mhw - 0.7, mhw, Math.abs(cx)) * 0.6);
      if (cz > -L) fcol.lerp(cDamp, sstep(0.85, 0.5, Math.abs(cx)) * (0.45 + fbm3(cx * 2, 1, cz * 0.7, 2) * 0.4));
      if (cz < -L) fcol.lerp(cTrod, sstep(3.4, 2.4, Math.hypot(cx + 0.4, (cz - (z0 - 8)) * 0.6)) * 0.5); // worn around the table
      return fcol.multiplyScalar(0.9 + vnoise3(cx * 3.3, 0, cz * 3.3) * 0.12);
    };
    surfaces.push([smoothSurface(f, pts, uvs, idx, () => V(0, 1, 0), floorCol), floorMat]);
  }
  // puddles (glossy, catch the flashlight)
  const puddle = (x, z, r, sx = 1) => {
    const n = 14, pts = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, rr = r * (0.7 + rng() * 0.45); pts.push(W(x + Math.cos(a) * rr * sx, 0.038, z + Math.sin(a) * rr)); }
    const c0 = W(x, 0.038, z), col = C('#16130f');
    for (let i = 0; i < n; i++) pushTri(glossB, c0, pts[i], pts[(i + 1) % n], col, [0, 0], [0, 0], [0, 0]);
  };
  for (const [x, z, r, sx] of [[0.1, -7.5, 0.5, 0.9], [-0.35, -14.2, 0.38, 1.3], [0.4, -23.6, 0.55, 0.8], [-0.1, -31, 0.45, 1.1], [0.2, -36.5, 0.32, 1], [-4.2, z0 - 14.5, 0.6, 1.4], [2.0, z0 - 2.0, 0.4, 1.2]]) puddle(x, z, r, sx);

  // rubble along the wall bases, and a couple of old falls
  const stones = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => rockGeometry(rng, 1, false, 1, 4100 + i * 7)); // smooth low-poly stones
  const boulders = [0, 1, 2, 3, 4].map((i) => rockGeometry(rng, 1, true, 3, 5200 + i * 11));
  const stoneTint = C('#a89e90');
  const stoneMat = rockMaterial(), stoneB = new GeoBuilder();
  const rubble = (x, z, s, col) => {
    stoneB.addGeometry(stones[(rng() * stones.length) | 0], mat4(x, s * 0.08, z, rng() * 6, s * (0.9 + rng() * 0.4), s * (0.7 + rng() * 0.4), s).premultiply(f.m), col || jitter(stoneTint, rng, 0.15), { multiplyVertexColor: true });
  };
  for (let z = -1; z > zEnd + 0.5; z -= 0.45) for (const sgn of [-1, 1]) {
    if (rng() < 0.35) continue;
    const hw = mineHalfWidth(z);
    rubble(sgn * (hw + 0.05 - rng() * 0.25), z + (rng() - 0.5) * 0.4, 0.05 + rng() * 0.13);
  }
  for (const [x, z, n] of [[-1.55, -12.5, 14], [1.6, -27.3, 18], [-5.4, z0 - 15.5, 22], [5.3, z0 - 9.6, 12]]) for (let i = 0; i < n; i++) {
    const a = rng() * 6.28, r = rng() * 0.8;
    rubble(x + Math.cos(a) * r * 0.6 * (x > 0 ? 1 : 1), z + Math.sin(a) * r, 0.08 + rng() * 0.22 * (1 - r));
  }

  // ------------------------------------------------------------ timber sets (posts, caps, wedges, lagging)
  const timber = C('#7a5a3e'), timberD = C('#5a4230'), timberG = C('#6a6256');
  const tcol = () => jitter([timber, timberD, timberG, timber][(rng() * 4) | 0], rng, 0.1);
  const beam = (a, c, t, col, sq = 4) => woodB.beam(W(a.x, a.y, a.z), W(c.x, c.y, c.z), t, col || tcol(), null, sq);
  const setZ = [];
  for (let z = -0.6; z > -L + 1; z -= 3) setZ.push(z);
  const sagged = 5; // one cap has cracked and sags, propped by a new post
  setZ.forEach((z, si) => {
    const lean = 0.06;
    const px = w / 2 - 0.2;
    for (const s of [-1, 1]) {
      const top = V(s * (px - lean), h - 0.22, z + (rng() - 0.5) * 0.05), bot = V(s * px + s * (rng() - 0.5) * 0.04, 0.0, z + (rng() - 0.5) * 0.06);
      beam(bot, top, 0.22 + rng() * 0.03);
      woodB.boxAt(0.34, 0.08, 0.34, s * px, 0.04, z, timberD, rng() * 0.3, 0, 0, f.m); // sill block
      woodB.boxAt(0.1, 0.24, 0.3, s * (px - lean - 0.17), h - 0.42, z, timberD, 0, 0, s * 0.5, f.m); // knee brace stub
    }
    if (si === sagged) {
      beam(V(-w / 2 + 0.1, h - 0.12, z), V(-0.05, h - 0.32, z), 0.25);
      beam(V(0.05, h - 0.3, z), V(w / 2 - 0.1, h - 0.1, z), 0.25);
      beam(V(0.15, 0, z + 0.25), V(0.0, h - 0.43, z + 0.12), 0.16, C('#9a7a56')); // newer prop
      woodB.boxAt(0.3, 0.1, 0.3, 0.12, 0.05, z + 0.25, C('#8a6a48'), 0.4, 0, 0, f.m);
    } else beam(V(-w / 2 + 0.05, h - 0.1, z), V(w / 2 - 0.05, h - 0.12, z), 0.26);
    // wedges between the cap and the rock
    for (let k = 0; k < 3; k++) woodB.boxAt(0.2, 0.18 + rng() * 0.12, 0.2, -0.9 + k * 0.9 + (rng() - 0.5) * 0.2, h + 0.08, z, tcol(), rng(), 0, 0, f.m);
    // lagging boards toward the next set
    if (si < setZ.length - 1) for (let k = 0; k < 7; k++) {
      if (rng() < 0.12) continue;
      const x = -w / 2 + 0.35 + k * ((w - 0.7) / 6) + (rng() - 0.5) * 0.06;
      if (si === 8 && k === 2) { // one board has broken and hangs down
        woodB.boxAt(0.17, 0.035, 1.5, x, h - 0.35, z - 0.8, timberD, 0.08, 0.45, 0.05, f.m);
        continue;
      }
      woodB.boxAt(0.17 + rng() * 0.04, 0.035, 3.0, x, h + 0.03 + rng() * 0.02, z - 1.5, tcol(), (rng() - 0.5) * 0.04, 0, (rng() - 0.5) * 0.06, f.m);
    }
  });
  // chamber cribbing: heavier posts and caps under the roof, with blocking up to the rock
  const cribX = 4.4, cribTop = 3.7;
  for (const zz of [z0 - 5, z0 - 11]) {
    for (const s of [-1, 1]) {
      beam(V(s * cribX, 0, zz), V(s * (cribX - 0.08), cribTop - 0.18, zz), 0.3);
      woodB.boxAt(0.44, 0.1, 0.44, s * cribX, 0.05, zz, timberD, 0.2, 0, 0, f.m);
      beam(V(s * (cribX - 0.1), cribTop - 1.0, zz), V(s * (cribX - 0.8), cribTop - 0.2, zz), 0.16); // diagonal brace
    }
    beam(V(-cribX - 0.3, cribTop - 0.05, zz), V(cribX + 0.3, cribTop - 0.1, zz), 0.34);
    for (const x of [-3, -1, 1.2, 3.1]) woodB.boxAt(0.24, 1.2, 0.24, x, cribTop + 0.6, zz, tcol(), rng() * 0.3, 0, 0, f.m);
  }

  // ------------------------------------------------------------ rails: head / web / foot on ties with spikes; fishplates
  const steel = C('#5a4636'), steelHead = C('#7a6a5c'), tie = C('#4e3c2c');
  for (const s of [-0.45, 0.45]) {
    for (let z = 5; z > -L + 1.2; z -= 6) {
      const len = Math.min(6, z - (-L + 1.2)), zc = z - len / 2, yaw = (rng() - 0.5) * 0.004;
      metalB.boxAt(0.1, 0.014, len - 0.02, s, 0.075, zc, steel, yaw, 0, 0, f.m);
      metalB.boxAt(0.022, 0.06, len - 0.02, s, 0.11, zc, steel, yaw, 0, 0, f.m);
      metalB.boxAt(0.05, 0.026, len - 0.02, s, 0.152, zc, steelHead, yaw, 0, 0, f.m);
      for (const sd of [-1, 1]) metalB.boxAt(0.012, 0.05, 0.45, s + sd * 0.022, 0.11, z, C('#4a3a2e'), 0, 0, 0, f.m); // fishplate
    }
  }
  for (let z = 5; z > -L + 1.4; z -= 0.62 + rng() * 0.16) {
    if (rng() < 0.04) continue; // a missing tie
    const len = 1.25 + rng() * 0.12, yaw = (rng() - 0.5) * 0.12;
    woodB.boxAt(len, 0.07, 0.16 + rng() * 0.04, (rng() - 0.5) * 0.06, 0.035, z, jitter(tie, rng, 0.2), yaw, 0, 0, f.m);
    for (const s of [-0.45, 0.45]) for (const sd of [-1, 1]) metalB.boxAt(0.016, 0.03, 0.016, s + sd * 0.065, 0.085, z + (sd * 0.03), C('#2a2420'), 0, 0, 0, f.m);
  }
  // end stop where the rails run out at the chamber
  woodB.boxAt(1.4, 0.3, 0.3, 0, 0.2, -L + 1.1, timberD, 0, 0, 0, f.m);
  for (const s of [-0.5, 0.5]) woodB.boxAt(0.18, 0.18, 0.7, s, 0.12, -L + 1.45, timberD, 0, -0.35, 0, f.m);

  // ------------------------------------------------------------ services: cable on insulators, dead lamps, air pipe
  const cable = C('#141210');
  const cablePts = [];
  setZ.forEach((z) => cablePts.push(V(w / 2 - 0.44, h - 0.75, z)));
  for (let i = 0; i < cablePts.length; i++) {
    const p = cablePts[i];
    metalB.cylAt(0.025, 0.03, 0.06, 6, p.x, p.y + 0.03, p.z, C('#c8c0b0'), 0, 0, 0, f.m); // porcelain insulator
    metalB.boxAt(0.1, 0.012, 0.012, p.x + 0.05, p.y + 0.06, p.z, PAL.iron, 0, 0, 0, f.m);
    if (i < cablePts.length - 1) {
      const q = cablePts[i + 1], N = 8;
      let last = p;
      for (let k = 1; k <= N; k++) {
        const t = k / N, sag = Math.sin(t * Math.PI) * (i === 4 ? 0.9 : 0.22);
        const c = V(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t - sag, p.z + (q.z - p.z) * t);
        b.beam(W(last.x, last.y, last.z), W(c.x, c.y, c.z), 0.018, cable, null, 4);
        last = c;
      }
    }
  }
  setZ.forEach((z, si) => {
    if (si % 2) return;
    const lx = 0.0, ly = h - 0.23;
    metalB.boxAt(0.12, 0.06, 0.12, lx, ly - 0.03, z - 0.02, C('#3a3a34'), 0, 0, 0, f.m);
    metalB.cylAt(0.05, 0.05, 0.05, 8, lx, ly - 0.09, z - 0.02, C('#2a2a26'), 0, 0, 0, f.m);
    if (si % 4) glossB.cylAt(0.032, 0.026, 0.07, 8, lx, ly - 0.15, z - 0.02, C('#706a58'), 0, 0, 0, f.m); // bulb
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2; metalB.beam(W(lx + Math.cos(a) * 0.05, ly - 0.11, z - 0.02 + Math.sin(a) * 0.05), W(lx + Math.cos(a) * 0.04, ly - 0.21, z - 0.02 + Math.sin(a) * 0.04), 0.008, PAL.iron, null, 4); }
    b.beam(W(lx, ly, z - 0.02), W(w / 2 - 0.44, h - 0.75, z), 0.012, cable, null, 4);
  });
  const pipeX = -(w / 2) - 0.03, pipeY = 0.34;
  for (let z = 1; z > -L + 1; z -= 4) {
    const len = Math.min(4, z - (-L + 1));
    metalB.cylAt(0.085, 0.085, len - 0.04, 10, pipeX, pipeY, z - len / 2, jitter(C('#6a4a34'), rng), Math.PI / 2, 0, 0, f.m);
    metalB.cylAt(0.12, 0.12, 0.04, 10, pipeX, pipeY, z, C('#4e3a2a'), Math.PI / 2, 0, 0, f.m);
    for (let k = 0; k < 8; k++) metalB.cylAt(0.008, 0.008, 0.07, 4, pipeX + Math.cos(k * 0.785) * 0.105, pipeY + Math.sin(k * 0.785) * 0.105, z, PAL.iron, Math.PI / 2, 0, 0, f.m);
    woodB.boxAt(0.28, 0.26, 0.14, pipeX, 0.13, z - 1.5, timberD, 0, 0, 0, f.m); // saddle
  }

  // ------------------------------------------------------------ tunnel props
  // a pick against a post, a shovel, a rusted bucket, a powder box, drill steels
  {
    const z = setZ[2] - 0.15;
    woodB.beam(W(1.18, 0.02, z - 0.35), W(1.36, 0.9, z - 0.05), 0.04, C('#8a6a48'), null, 6);
    const hp = W(1.36, 0.9, z - 0.05);
    metalB.beam(hp.clone().add(V(0, -0.04, -0.28)), hp.clone().add(V(0, 0.06, 0.26)), 0.035, C('#3a3430'), null, 4);
  }
  woodB.beam(W(-1.1, 0.05, -17.2), W(-0.75, 0.05, -18.4), 0.035, C('#8a6a48'), null, 6);
  metalB.boxAt(0.24, 0.02, 0.3, -1.12, 0.06, -17.05, C('#4a3e34'), -0.29, 0.1, 0, f.m);
  metalB.cylAt(0.15, 0.12, 0.3, 12, -1.15, 0.16, -9.3, C('#7a4c2e'), 0, 0, 0.1, f.m, true);
  metalB.cylAt(0.12, 0.12, 0.01, 12, -1.15, 0.03, -9.3, C('#3a2a1e'), 0, 0, 0, f.m);
  metalB.addGeometry(new THREE.TorusGeometry(0.15, 0.006, 4, 12, Math.PI), mat4(-1.15, 0.31, -9.3, 0.6, 1, 1, 1, -0.6).premultiply(f.m), PAL.iron);
  {
    const bx = 1.12, bz = -21.4;
    woodB.boxAt(0.36, 0.3, 0.55, bx, 0.15, bz, C('#8a6a40'), 0.08, 0, 0, f.m);
    woodB.boxAt(0.38, 0.03, 0.57, bx - 0.04, 0.32, bz + 0.1, C('#7a5a38'), 0.3, 0, 0.1, f.m);
    const pt = textTexture([{ t: 'EXPLOSIVES', size: 46 }, { t: 'HIGH · DANGER', size: 26 }], { w: 512, h: 220, bg: '#b8935a', fg: '#7a1610', border: '#7a1610' });
    texturedPlane(ctx.root, pt, f, bx - 0.185, 0.15, bz, -Math.PI / 2 + 0.08, 0.5, 0.22);
    for (let i = 0; i < 4; i++) metalB.cylAt(0.016, 0.016, 1.1, 6, 1.38 - i * 0.03, 0.55, -24.8 + i * 0.05, C('#4a4644'), 0.08, 0, 0.12 + i * 0.03, f.m);
  }
  // level sign near the chamber
  {
    const st = textTexture([{ t: 'KESTREL MINING CO.', size: 30 }, { t: 'No. 1 LEVEL', size: 44 }, { t: 'SHAFT AHEAD · NO NAKED LIGHTS', size: 20 }], { w: 512, h: 256, bg: '#c8b890', fg: '#2a2016', border: '#2a2016' });
    const z = setZ[setZ.length - 1] + 0.14;
    texturedPlane(ctx.root, st, f, -(w / 2 - 0.2) + 0.12, 1.75, z, 0, 0.62, 0.31);
    woodB.boxAt(0.66, 0.35, 0.02, -(w / 2 - 0.2) + 0.12, 1.75, z - 0.012, timberD, 0, 0, 0, f.m);
  }
  // corner cobwebs in some timber sets
  const webTex = cobwebTexture();
  const webMat = new THREE.MeshLambertMaterial({ map: webTex, transparent: true, side: THREE.DoubleSide, depthWrite: false });
  const web = (p, ux, uy, size) => { // web anchored at corner p, spanning along unit dirs ux, uy (local)
    const g = new THREE.BufferGeometry();
    const a = W(p.x, p.y, p.z), bq = W(p.x + ux.x * size, p.y + ux.y * size, p.z + ux.z * size), c = W(p.x + uy.x * size, p.y + uy.y * size, p.z + uy.z * size);
    g.setAttribute('position', new THREE.Float32BufferAttribute([a.x, a.y, a.z, bq.x, bq.y, bq.z, c.x, c.y, c.z], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0.03, 0.97, 1, 0.97, 0.03, 0], 2));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, webMat); m.renderOrder = 4; ctx.root.add(m);
  };
  setZ.forEach((z, si) => { if (si % 3 === 1) { const s = si % 2 ? 1 : -1; web(V(s * (w / 2 - 0.41), h - 0.24, z - 0.02), V(-s, 0, 0), V(0, -1, 0), 0.55 + rng() * 0.3); } });

  // ------------------------------------------------------------ portal + ore cart outside
  for (const s of [-1, 1]) woodB.beam(W(s * (w / 2 + 0.1), 0, 0.2), W(s * (w / 2 + 0.05), h + 0.6, 0.2), 0.42, timber, null, 4);
  woodB.beam(W(-w / 2 - 0.8, h + 0.6, 0.2), W(w / 2 + 0.8, h + 0.66, 0.2), 0.45, timberD, null, 4);
  for (let i = 0; i < 26; i++) {
    const a = (i / 25) * Math.PI;
    const r = 3.2 + rng() * 1.6;
    const sc = 1.3 + rng() * 0.9;
    stoneB.addGeometry(boulders[i % boulders.length], mat4(Math.cos(a) * r, Math.sin(a) * r * 1.1 + 0.4, -0.4 - rng() * 0.8, rng() * 6, sc * 1.05, sc * 0.95, sc, (rng() - 0.5) * 0.6, (rng() - 0.5) * 0.6).premultiply(f.m), C('#bcb4a8'), { multiplyVertexColor: true });
  }
  woodB.boxAt(w + 0.6, 0.22, 0.05, 0, 2.2, 0.45, PAL.plank, 0, 0, 0.12, f.m);
  woodB.boxAt(1.4, 0.22, 0.05, -0.9, 0.9, 0.45, PAL.plank, 0, 0, -0.25, f.m);
  woodB.boxAt(0.8, 0.22, 0.05, 1.3, 1.6, 0.48, PAL.plank, 0, 0, 0.4, f.m);
  for (const [x, y] of [[-1.5, 2.2], [1.5, 2.2], [-1.5, 0.75], [-0.3, 1.05], [1.0, 1.45], [1.6, 1.75]]) metalB.cylAt(0.012, 0.012, 0.03, 5, x, y, 0.48, PAL.iron, Math.PI / 2, 0, 0, f.m);
  {
    // ore cart: tapered riveted hopper on a chassis, flanged wheels on the rails, a heap of ore
    const cm = mat4(0, 0, 3.0, 0.03).premultiply(f.m);
    const rust = C('#5e3a26'), rustD = C('#46291a'), iron = C('#2e2a26');
    const body = (bw, bh, bd, x, y, z, col, ry, rx, rz) => metalB.boxAt(bw, bh, bd, x, y, z, col, ry, rx, rz, cm);
    body(0.78, 0.04, 1.1, 0, 0.5, 0, rustD);
    for (const s of [-1, 1]) {
      body(0.04, 0.56, 1.32, s * 0.47, 0.78, 0, jitter(rust, rng), 0, 0, -s * 0.2);
      body(0.92, 0.56, 0.04, 0, 0.78, s * 0.63, jitter(rust, rng), 0, s * 0.16, 0);
      body(0.06, 0.05, 1.42, s * 0.53, 1.06, 0, iron); // rim
      body(1.06, 0.05, 0.06, 0, 1.06, s * 0.68, iron);
      for (const zz of [-0.4, 0, 0.4]) body(0.05, 0.56, 0.06, s * 0.49, 0.78, zz, rustD, 0, 0, -s * 0.2); // straps
      for (const zz of [-0.55, 0.55]) body(0.06, 0.1, 0.1, s * 0.25, 0.42, zz * 0.8, iron);
      body(0.08, 0.1, 1.2, s * 0.25, 0.42, 0, iron); // chassis rails
    }
    for (let i = 0; i < 24; i++) { const s = i % 2 ? 1 : -1, zz = -0.6 + Math.floor(i / 2) * 0.11; metalB.cylAt(0.012, 0.012, 0.02, 5, s * 0.535, 0.98, zz, iron, 0, 0, Math.PI / 2, cm); }
    for (const zz of [-0.42, 0.42]) {
      metalB.cylAt(0.03, 0.03, 1.04, 8, 0, 0.33, zz, iron, 0, 0, Math.PI / 2, cm);
      for (const s of [-0.45, 0.45]) {
        metalB.cylAt(0.16, 0.16, 0.07, 14, s, 0.33, zz, C('#3a3028'), 0, 0, Math.PI / 2, cm);
        metalB.cylAt(0.19, 0.19, 0.02, 14, s - Math.sign(s) * 0.045, 0.33, zz, C('#2a2420'), 0, 0, Math.PI / 2, cm);
        metalB.cylAt(0.05, 0.05, 0.09, 8, s, 0.33, zz, C('#5a4a3a'), 0, 0, Math.PI / 2, cm);
      }
    }
    for (const s of [-1, 1]) { body(0.16, 0.12, 0.1, 0, 0.42, s * 0.74, iron); metalB.addGeometry(new THREE.TorusGeometry(0.05, 0.012, 4, 10), mat4(0, 0.4, s * 0.83, 0, 1, 1, 1, Math.PI / 2).premultiply(cm), iron); }
    for (let i = 0; i < 16; i++) {
      const sc = 0.08 + rng() * 0.09;
      stoneB.addGeometry(stones[i % stones.length], mat4((rng() - 0.5) * 0.6, 1.0 + rng() * 0.12 - Math.abs(rng() - 0.5) * 0.2, (rng() - 0.5) * 0.9, rng() * 6, sc).premultiply(cm), jitter(i % 5 ? C('#857c70') : C('#b07850'), rng, 0.15), { multiplyVertexColor: true });
    }
  }

  // ====================================================================== DEN
  const tz = z0 - 9;
  // ---- Daniel's table: planked top with gaps, braced legs
  for (let i = 0; i < 5; i++) woodB.boxAt(1.64, 0.045, 0.15, -1.0, 0.8, tz - 0.32 + i * 0.16, jitter(PAL.plank, rng, 0.12), (rng() - 0.5) * 0.01, 0, 0, f.m);
  for (const s of [-1, 1]) woodB.boxAt(1.5, 0.08, 0.05, -1.0, 0.73, tz + s * 0.34, timberD, 0, 0, 0, f.m);
  for (const [x, z] of [[-1.72, -0.32], [-0.28, -0.32], [-1.72, 0.32], [-0.28, 0.32]]) woodB.boxAt(0.07, 0.78, 0.07, x, 0.39, tz + z, timber, 0, 0, 0, f.m);
  woodB.beam(W(-1.7, 0.15, tz - 0.3), W(-0.3, 0.6, tz - 0.3), 0.04, timberD);
  woodB.beam(W(-1.72, 0.2, tz), W(-0.28, 0.2, tz), 0.04, timberD);
  // reel-to-reel deck
  {
    const dx = -1.2, dz = tz - 0.05, top = 0.825;
    metalB.boxAt(0.52, 0.13, 0.36, dx, top + 0.065, dz, C('#3a3834'), 0, 0, 0, f.m);
    metalB.boxAt(0.5, 0.012, 0.34, dx, top + 0.136, dz, C('#8a8478'), 0, 0, 0, f.m);
    for (const s of [-1, 1]) {
      metalB.cylAt(0.1, 0.1, 0.012, 20, dx, top + 0.15, dz + s * 0.1, C('#6a645a'), 0, 0, 0, f.m);
      b.cylAt(0.068, 0.068, 0.016, 18, dx, top + 0.152, dz + s * 0.1, C('#2a2018'), 0, 0, 0, f.m); // tape pack
      metalB.cylAt(0.018, 0.018, 0.03, 8, dx, top + 0.16, dz + s * 0.1, C('#c8c0b0'), 0, 0, 0, f.m);
      for (let k = 0; k < 3; k++) { const a = k * 2.09 + s; b.boxAt(0.012, 0.004, 0.05, dx + Math.cos(a) * 0.04, top + 0.162, dz + s * 0.1 + Math.sin(a) * 0.04, C('#d8d0bc'), -a, 0, 0, f.m); }
    }
    b.boxAt(0.02, 0.006, 0.18, dx + 0.07, top + 0.155, dz, C('#2a2018'), 0, 0, 0, f.m); // tape path
    metalB.boxAt(0.06, 0.03, 0.08, dx + 0.08, top + 0.155, dz, C('#a8a090'), 0, 0, 0, f.m); // heads
    for (let k = 0; k < 4; k++) metalB.cylAt(0.018, 0.018, 0.02, 10, dx + 0.27, top + 0.07, dz - 0.12 + k * 0.08, C('#1a1816'), 0, 0, Math.PI / 2, f.m);
    b.boxAt(0.004, 0.05, 0.07, dx + 0.262, top + 0.09, dz + 0.04, C('#e8dcb0'), 0, 0, 0, f.m); // VU meter
  }
  // transmitter with its painted front facing the chair
  {
    const rx = -0.5, rz = tz - 0.1;
    metalB.boxAt(0.4, 0.26, 0.32, rx, 0.955, rz, C('#4a4e4a'), 0, 0, 0, f.m);
    metalB.boxAt(0.42, 0.02, 0.34, rx, 1.09, rz, C('#3a3e3a'), 0, 0, 0, f.m);
    texturedPlane(ctx.root, T.radioPanel(), f, rx + 0.201, 0.955, rz, Math.PI / 2, 0.3, 0.17);
    for (let k = 0; k < 6; k++) metalB.boxAt(0.3, 0.008, 0.012, rx - 0.02, 1.0 - k * 0.025, rz - 0.161, C('#2a2c2a'), 0, 0, 0, f.m); // vents
    glossB.cylAt(0.012, 0.012, 0.012, 8, rx + 0.205, 0.89, rz + 0.12, C('#c02a1a'), 0, 0, Math.PI / 2, f.m); // pilot lamp
  }
  // desk microphone and headphones
  metalB.cylAt(0.05, 0.06, 0.02, 12, -0.32, 0.835, tz + 0.12, C('#2a2a28'), 0, 0, 0, f.m);
  metalB.beam(W(-0.32, 0.84, tz + 0.12), W(-0.33, 0.98, tz + 0.1), 0.012, C('#5a5a58'), null, 6);
  metalB.cylAt(0.03, 0.03, 0.08, 10, -0.31, 1.0, tz + 0.1, C('#8a8a84'), 0, 0, 1.2, f.m);
  b.addGeometry(new THREE.TorusGeometry(0.08, 0.008, 4, 14, Math.PI), mat4(-0.75, 0.835, tz - 0.25, 0.3, 1, 1, 1, -Math.PI / 2).premultiply(f.m), C('#2a2826'));
  for (const s of [-1, 1]) b.cylAt(0.035, 0.035, 0.03, 10, -0.75 + Math.cos(0.3) * s * 0.08, 0.84, tz - 0.25 - Math.sin(0.3) * s * 0.08, C('#1a1816'), 0, 0, 0, f.m);
  // kitchen timer, tin mug, notepad + pencil, ashtray
  metalB.cylAt(0.045, 0.05, 0.06, 12, -0.55, 0.855, tz + 0.24, C('#d8d0b8'), 0, 0, 0, f.m);
  metalB.cylAt(0.04, 0.04, 0.008, 12, -0.55, 0.888, tz + 0.24, C('#a82a1a'), 0, 0, 0, f.m);
  metalB.cylAt(0.04, 0.036, 0.09, 10, -1.62, 0.87, tz - 0.22, C('#7a8a8a'), 0, 0, 0, f.m, true);
  metalB.addGeometry(new THREE.TorusGeometry(0.025, 0.006, 4, 8), mat4(-1.66, 0.87, tz - 0.22, 0, 1, 1, 1, 0, Math.PI / 2).premultiply(f.m), C('#7a8a8a'));
  b.boxAt(0.15, 0.012, 0.21, -1.05, 0.83, tz + 0.22, PAL.paper, 0.25, 0, 0, f.m);
  b.boxAt(0.15, 0.006, 0.21, -1.07, 0.84, tz + 0.21, C('#d8ccb0'), 0.32, 0, 0, f.m);
  b.cylAt(0.004, 0.004, 0.16, 5, -1.0, 0.85, tz + 0.25, PAL.yellow, Math.PI / 2, 0.9, 0, f.m);
  metalB.cylAt(0.05, 0.045, 0.02, 12, -1.42, 0.835, tz + 0.18, C('#4a4844'), 0, 0, 0, f.m);
  for (let i = 0; i < 4; i++) b.cylAt(0.005, 0.005, 0.04, 5, -1.42 + (rng() - 0.5) * 0.05, 0.85, tz + 0.18 + (rng() - 0.5) * 0.05, C('#d8d0c0'), Math.PI / 2, rng() * 6, 0, f.m);
  // car batteries under the table, wired up
  for (let i = 0; i < 3; i++) {
    const bx = -1.6 + i * 0.36, bz = tz - 0.5;
    b.boxAt(0.3, 0.22, 0.18, bx, 0.11, bz, C('#232320'), (rng() - 0.5) * 0.1, 0, 0, f.m);
    b.boxAt(0.31, 0.02, 0.19, bx, 0.23, bz, C('#3a3a36'), 0, 0, 0, f.m);
    for (const s of [-1, 1]) metalB.cylAt(0.016, 0.018, 0.03, 8, bx + s * 0.1, 0.255, bz, s > 0 ? C('#b04a2a') : C('#8a8a84'), 0, 0, 0, f.m);
    for (let k = 0; k < 6; k++) b.cylAt(0.01, 0.01, 0.01, 6, bx - 0.1 + k * 0.04, 0.245, bz + 0.05, C('#4a4a46'), 0, 0, 0, f.m);
  }
  for (let i = 0; i < 3; i++) {
    const a = W(-1.6 + i * 0.36 + 0.1, 0.26, tz - 0.5), mid = W(-1.0 + i * 0.1, 0.12, tz - 0.25), e = W(-1.2, 0.86, tz - 0.22);
    b.beam(a, mid, 0.012, i % 2 ? C('#a02a1a') : PAL.black, null, 4);
    b.beam(mid, e, 0.012, i % 2 ? C('#a02a1a') : PAL.black, null, 4);
  }
  // antenna lead up into the roof, clipped to the cribbing
  {
    const p0 = V(-0.5, 1.1, tz - 0.1), p1 = V(-0.4, 2.2, tz - 1.2), p2 = V(-0.3, cribTop - 0.1, z0 - 11 + 0.18), p3 = V(-0.2, CH + 0.8, z0 - 11.6);
    for (const [a, c] of [[p0, p1], [p1, p2], [p2, p3]]) b.beam(W(a.x, a.y, a.z), W(c.x, c.y, c.z), 0.024, PAL.black, null, 6);
  }
  // child's flashlight
  b.cylAt(0.025, 0.025, 0.16, 10, -0.75, 0.855, tz + 0.25 - 0.07, PAL.yellow, 0, 0.6, Math.PI / 2, f.m);
  b.cylAt(0.034, 0.028, 0.04, 10, -0.68, 0.855, tz + 0.3 - 0.07, PAL.yellow, 0, 0.6, Math.PI / 2, f.m);
  glossB.cylAt(0.028, 0.028, 0.005, 10, -0.66, 0.855, tz + 0.315 - 0.07, C('#d8d8c8'), 0, 0.6, Math.PI / 2, f.m);
  // candles with wax runs and puddles
  const candles = [[-1.55, tz + 0.25, 0.12], [-1.45, tz + 0.31, 0.08], [-0.24, tz - 0.3, 0.14]];
  for (const [x, z, hh] of candles) {
    b.cylAt(0.022, 0.026, hh, 8, x, 0.823 + hh / 2, z, C('#e8e0c8'), 0, 0, 0, f.m);
    b.cylAt(0.05 + rng() * 0.02, 0.06 + rng() * 0.03, 0.008, 10, x + 0.01, 0.826, z, C('#ddd4b8'), 0, 0, 0, f.m);
    for (let k = 0; k < 3; k++) { const a = rng() * 6.28; b.boxAt(0.008, hh * (0.4 + rng() * 0.4), 0.01, x + Math.cos(a) * 0.024, 0.823 + hh * 0.5, z + Math.sin(a) * 0.024, C('#f0e8d0'), -a, 0, 0, f.m); }
    b.beam(W(x, 0.823 + hh, z), W(x, 0.823 + hh + 0.015, z), 0.003, PAL.black, null, 4); // wick
  }

  // ---- Lily's diary: a small red book with a brass clasp and keyhole, at the end of the table (her key is in tin 5)
  {
    const lx = -0.38, lz = tz + 0.27, top = 0.823;
    b.boxAt(0.15, 0.028, 0.2, lx, top + 0.014, lz, C('#9a2a2a'), 0.25, 0, 0, f.m); // cover
    b.boxAt(0.142, 0.022, 0.192, lx + 0.004, top + 0.014, lz + 0.002, C('#efe4c8'), 0.25, 0, 0, f.m); // page block
    b.boxAt(0.15, 0.006, 0.2, lx, top + 0.031, lz, C('#a83232'), 0.25, 0, 0, f.m); // top cover
    const cx = lx + Math.cos(0.25) * 0.078, cz = lz - Math.sin(0.25) * 0.078;
    b.boxAt(0.012, 0.034, 0.05, cx, top + 0.017, cz, C('#c8a050'), 0.25, 0, 0, f.m); // brass clasp
    b.boxAt(0.006, 0.012, 0.012, cx + 0.006, top + 0.022, cz, C('#2a2010'), 0.25, 0, 0, f.m); // keyhole
    for (let i = 0; i < 3; i++) b.boxAt(0.05, 0.002, 0.014, lx - 0.02 + i * 0.02, top + 0.0345, lz - 0.05 + i * 0.03, [PAL.red, C('#f0c040'), C('#4a7ac0')][i], 0.25 + i * 0.4, 0, 0, f.m); // stickers
  }

  // ---- the chair and Daniel
  const chX = 0.5, chZ = tz + 0.12, chR = 1.47;
  const chM = new THREE.Matrix4().compose(V(chX, 0, chZ), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), chR), V(1, 1, 1)).premultiply(f.m);
  {
    const cw = C('#6e5038'), cd = C('#4e3826');
    for (let i = 0; i < 4; i++) woodB.boxAt(0.115, 0.04, 0.46, -0.18 + i * 0.12, 0.45, 0, jitter(cw, rng, 0.1), 0, 0, 0, chM);
    for (const [a, c] of [[-0.21, -0.2], [0.21, -0.2], [-0.21, 0.2], [0.21, 0.2]]) woodB.cylAt(0.024, 0.02, 0.45, 7, a, 0.225, c, cd, 0, 0, 0, chM);
    for (const s of [-1, 1]) { woodB.boxAt(0.02, 0.025, 0.4, s * 0.21, 0.14, 0, cd, 0, 0, 0, chM); woodB.cylAt(0.022, 0.022, 0.6, 7, s * 0.2, 0.75, 0.21, cd, -0.06, 0, 0, chM); }
    woodB.boxAt(0.44, 0.02, 0.025, 0, 0.12, 0.2, cd, 0, 0, 0, chM);
    woodB.boxAt(0.46, 0.08, 0.04, 0, 1.03, 0.23, cw, 0, -0.06, 0, chM);
    for (let i = 0; i < 3; i++) woodB.cylAt(0.012, 0.012, 0.52, 6, -0.1 + i * 0.1, 0.74, 0.215, cd, -0.06, 0, 0, chM);
  }
  {
    // A seated man, long dead: boots planted, trousers, the wool coat hanging off a frame gone to bone; hands folded
    // in his lap; the head dropped forward and to one side, a skull under the hat brim. Dust settled on top of it all.
    const m = chM;
    const coat = C('#3e372d'), coatD = C('#2c2720'), dust = C('#5e574b'), trousers = C('#26231f'), boot = C('#201810');
    const bone = C('#9c8a68'), skin = C('#5a4632'), sock = C('#0f0c0a'), hat = C('#2e271f'), band = C('#16120e');
    // legs: thighs on the seat, shins straight down, boots
    for (const s of [-1, 1]) {
      const hip = V(s * 0.1, 0.56, 0.04), knee = V(s * 0.13, 0.55, -0.37), ankle = V(s * 0.15, 0.12, -0.41);
      limbM(b, m, hip, knee, 0.085, 0.062, trousers, dust, 9);
      sphereM(b, m, knee.x, knee.y, knee.z, 0.062, trousers);
      limbM(b, m, knee, ankle, 0.055, 0.042, trousers, null, 8);
      b.cylAt(0.05, 0.048, 0.05, 9, ankle.x, 0.13, ankle.z, trousers, 0, 0, 0, m); // turn-up
      b.boxAt(0.11, 0.12, 0.27, s * 0.15, 0.06, -0.49, boot, s * 0.08, 0, 0, m);
      b.boxAt(0.1, 0.06, 0.08, s * 0.15 + s * 0.008, 0.04, -0.61, boot, s * 0.08, 0.3, 0, m);
      b.boxAt(0.115, 0.022, 0.29, s * 0.15, 0.011, -0.5, C('#120e0a'), s * 0.08, 0, 0, m); // sole
      sphereM(b, m, ankle.x, 0.16, ankle.z + 0.02, 0.04, sock);
    }
    // coat: a slumped torso, skirt over the thighs, sleeves
    const torso = new THREE.CylinderGeometry(0.17, 0.19, 0.5, 10);
    let ny = 0;
    b.addGeometry(torso, new THREE.Matrix4().compose(V(0, 0.82, 0.08), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.18, 0, 0.05)), V(1.15, 1, 0.72)).premultiply(m), () => (ny > 0.55 ? dust : coat), { normalFn: (v, n) => { ny = n.y; } });
    torso.dispose();
    limbM(b, m, V(-0.2, 1.02, 0.04), V(0.2, 1.02, 0.04), 0.07, 0.07, coat, dust, 9); // shoulders
    for (const s of [-1, 1]) sphereM(b, m, s * 0.2, 1.02, 0.04, 0.072, coat);
    b.cylAt(0.1, 0.075, 0.1, 10, 0, 1.08, 0.02, coatD, -0.3, 0, 0, m, true); // turned-up collar
    for (const s of [-1, 1]) b.boxAt(0.07, 0.24, 0.02, s * 0.055, 0.96, -0.06, coatD, s * 0.25, -0.18, 0, m); // lapels
    for (const s of [-1, 1]) b.boxAt(0.17, 0.02, 0.3, s * 0.11, 0.655, -0.1, coatD, -s * 0.12, 0.05, s * 0.32, m); // coat fronts falling open over the thighs
    for (const s of [-1, 1]) b.boxAt(0.03, 0.34, 0.4, s * 0.215, 0.5, -0.05, coatD, 0, 0, s * 0.1, m); // skirt falling off the seat
    for (let i = 0; i < 3; i++) b.cylAt(0.013, 0.013, 0.012, 8, -0.005, 0.95 - i * 0.12, -0.06 + i * 0.01, C('#1a1612'), Math.PI / 2 - 0.18, 0, 0, m);
    // arms: upper arm hanging, forearm along the thigh, hands folded in the lap
    for (const s of [-1, 1]) {
      const sh = V(s * 0.21, 1.0, 0.05), el = V(s * 0.22, 0.72, -0.02), wr = V(s * 0.06, 0.65, -0.27);
      limbM(b, m, sh, el, 0.065, 0.055, coat, dust, 8);
      sphereM(b, m, el.x, el.y, el.z, 0.056, coat);
      limbM(b, m, el, wr, 0.056, 0.05, coat, dust, 8);
      b.cylAt(0.052, 0.052, 0.03, 8, wr.x * 0.9, wr.y, wr.z + 0.01, coatD, Math.PI / 2 - 0.3, -s * 0.5, 0, m); // cuff
      limbM(b, m, wr, V(s * 0.035, 0.635, -0.3), 0.02, 0.016, bone, null, 6); // wrist bones
    }
    // hands: thin, gone to bone and leather, the right over the left
    const hand = (cx, cy, cz, dir, col) => {
      b.boxAt(0.06, 0.02, 0.075, cx, cy, cz, col, dir * 0.4, 0.1, 0, m);
      for (let k = 0; k < 4; k++) {
        const kx = cx - dir * 0.03, kz = cz - 0.035 + k * 0.022, tipx = cx - dir * 0.085, tipz = kz + 0.004;
        limbM(b, m, V(kx, cy, kz), V(tipx, cy - 0.025, tipz), 0.0085, 0.006, k % 2 ? bone : col, null, 5);
        limbM(b, m, V(tipx, cy - 0.025, tipz), V(tipx + dir * 0.012, cy - 0.055, tipz), 0.006, 0.0045, bone, null, 5);
      }
      limbM(b, m, V(cx + dir * 0.01, cy, cz - 0.04), V(cx - dir * 0.03, cy - 0.01, cz - 0.07), 0.009, 0.006, bone, null, 5); // thumb
    };
    hand(-0.035, 0.625, -0.31, -1, skin);
    hand(0.03, 0.648, -0.305, 1, bone);
    // neck and the head, dropped forward and to the side
    limbM(b, m, V(0, 1.04, 0.03), V(0.02, 1.11, -0.02), 0.034, 0.03, skin, null, 7);
    const hm = new THREE.Matrix4().compose(V(0.035, 1.15, -0.05), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.55, 0.15, -0.32, 'YXZ')), V(1, 1, 1)).premultiply(m);
    sphereM(b, hm, 0, 0.01, 0.0, 0.095, bone, 0.86, 1.0, 1.06, 12); // cranium
    sphereM(b, hm, 0, -0.045, -0.035, 0.07, bone, 0.95, 0.85, 0.9, 10); // face
    for (const s of [-1, 1]) {
      sphereM(b, hm, s * 0.033, -0.012, -0.083, 0.024, C('#120e0b'), 1, 0.9, 0.7, 8); // eye sockets
      sphereM(b, hm, s * 0.052, -0.045, -0.07, 0.019, bone, 1, 0.8, 1, 6); // cheekbones
      sphereM(b, hm, s * 0.07, 0.0, 0.0, 0.03, skin, 0.5, 1, 1, 6); // what is left of the ears
    }
    sphereM(b, hm, 0, -0.043, -0.098, 0.012, C('#120e0b'), 0.8, 1.4, 0.6, 6); // nasal cavity
    b.boxAt(0.055, 0.016, 0.022, 0, -0.077, -0.087, C('#b8aa88'), 0, 0.1, 0, hm); // upper teeth
    b.boxAt(0.05, 0.03, 0.03, 0, -0.098, -0.08, C('#140f0c'), 0, 0, 0, hm); // the open mouth
    b.boxAt(0.07, 0.022, 0.07, 0, -0.118, -0.055, bone, 0, 0.35, 0, hm); // dropped jaw
    b.boxAt(0.05, 0.012, 0.016, 0, -0.106, -0.088, C('#b0a282'), 0, 0.35, 0, hm); // lower teeth
    for (let i = 0; i < 7; i++) { const a = -1.2 + i * 0.4; limbM(b, hm, V(Math.sin(a) * 0.08, -0.02, Math.cos(a) * 0.06 + 0.02), V(Math.sin(a) * 0.085, -0.09 - rng() * 0.04, Math.cos(a) * 0.065 + 0.03), 0.004, 0.002, C('#8a8478'), null, 4); } // wisps of hair
    // hat
    b.cylAt(0.165, 0.165, 0.012, 20, 0, 0.068, -0.01, hat, 0.06, 0, 0, hm);
    b.cylAt(0.088, 0.1, 0.1, 14, 0, 0.12, 0.0, hat, 0, 0, 0, hm);
    b.cylAt(0.101, 0.101, 0.025, 14, 0, 0.085, 0.0, band, 0, 0, 0, hm);
    b.boxAt(0.12, 0.02, 0.06, 0, 0.165, 0.0, C('#2e271f'), 0, 0, 0, hm); // pinch in the crown
  }

  // ---- cot: canvas camp cot, rumpled army blanket, pillow, boots and a book under it
  const cx0 = -CW / 2 + 1.25, cz0 = z0 - 4;
  {
    const frame = C('#5a5040'), canvas = C('#6e6a50'), blanket = C('#3a4030');
    for (const s of [-1, 1]) woodB.beam(W(cx0 + s * 0.38, 0.4, cz0 - 1.0), W(cx0 + s * 0.38, 0.4, cz0 + 1.0), 0.04, frame, null, 6);
    for (const e of [-1, 1]) {
      woodB.beam(W(cx0 - 0.4, 0.4, cz0 + e * 0.98), W(cx0 + 0.4, 0.4, cz0 + e * 0.98), 0.035, frame, null, 6);
      for (const s of [-1, 1]) { woodB.beam(W(cx0 - 0.36, 0.0, cz0 + e * 0.85 + s * 0.12), W(cx0 + 0.36, 0.4, cz0 + e * 0.85 - s * 0.12), 0.03, frame, null, 5); }
    }
    for (let i = 0; i < 6; i++) b.boxAt(0.74, 0.02, 0.33, cx0, 0.4 - Math.sin(((i + 0.5) / 6) * Math.PI) * 0.05, cz0 - 0.83 + i * 0.33, canvas, 0, 0, 0, f.m);
    const bg = softBlob(0.5, 3, rng, 0.05, 0.16);
    b.addGeometry(bg, mat4(cx0 + 0.02, 0.44, cz0 + 0.25, 0.05, 0.85, 1, 1.6).premultiply(f.m), (x, y) => (y > 0.0 ? blanket : C('#2e3426')));
    bg.dispose();
    for (let i = 0; i < 4; i++) b.boxAt(0.015, 0.3 - (i % 2) * 0.05, 0.28, cx0 + 0.47 + i * 0.006, 0.31, cz0 - 0.1 + i * 0.27, C('#2e3426'), (i % 2 ? 0.12 : -0.1), 0, 0.3 + (i % 2) * 0.08, f.m); // blanket hanging over the edge
    b.addGeometry(softBlob(0.25, 3, rng, 0.04, 0.35), mat4(cx0, 0.5, cz0 - 0.72, 0.1, 1.1, 1, 0.7).premultiply(f.m), C('#bab0a0'));
    for (const s of [-1, 1]) {
      b.boxAt(0.11, 0.13, 0.28, cx0 + 0.6 + s * 0.08, 0.065, cz0 - 0.5 + s * 0.03, C('#2e2218'), 0.2 + s * 0.1, 0, 0, f.m);
      b.cylAt(0.05, 0.055, 0.18, 8, cx0 + 0.6 + s * 0.08, 0.2, cz0 - 0.44 + s * 0.03, C('#2e2218'), 0, 0, 0, f.m);
    }
    b.boxAt(0.15, 0.03, 0.21, cx0 - 0.05, 0.015, cz0 + 0.4, C('#6a2a22'), 0.4, 0, 0, f.m);
  }
  // coat on a nail in the cribbing post
  metalB.beam(W(-cribX + 0.12, 1.8, z0 - 5), W(-cribX + 0.28, 1.82, z0 - 5), 0.015, PAL.iron, null, 4);
  b.addGeometry(softBlob(0.26, 3, rng, 0.06, 2.3), mat4(-cribX + 0.32, 1.27, z0 - 5, 0, 0.55, 1, 1).premultiply(f.m), C('#3e3a30'));
  b.cylAt(0.13, 0.13, 0.012, 14, -cribX + 0.36, 1.86, z0 - 5, C('#2e2820'), 0, 0, 1.3, f.m); // cap on the nail
  // bottles by the cot: glass that catches the light
  for (let i = 0; i < 11; i++) {
    const bx = cx0 + 0.6 + (i % 3) * 0.11 + rng() * 0.04, bz = cz0 + 0.55 + Math.floor(i / 3) * 0.12;
    const lying = i % 4 === 3, gc = C(i % 3 ? '#1e3a22' : '#4a3216');
    if (lying) { glossB.cylAt(0.034, 0.034, 0.2, 8, bx, 0.035, bz, gc, Math.PI / 2, rng() * 3, 0, f.m); continue; }
    glossB.cylAt(0.034, 0.034, 0.17, 8, bx, 0.085, bz, gc, 0, 0, 0, f.m);
    glossB.cylAt(0.014, 0.034, 0.05, 8, bx, 0.195, bz, gc, 0, 0, 0, f.m);
    glossB.cylAt(0.013, 0.014, 0.06, 8, bx, 0.25, bz, gc, 0, 0, 0, f.m);
    if (i % 2) b.boxAt(0.05, 0.07, 0.002, bx, 0.09, bz - 0.035, C('#c8b890'), 0, 0, 0, f.m); // label
  }
  // camp stove, kettle and a stack of cans on a crate
  {
    const sx = -CW / 2 + 0.95, sz = z0 - 7.1;
    woodB.boxAt(0.55, 0.42, 0.45, sx, 0.21, sz, timberD, 0.1, 0, 0, f.m);
    for (let i = 0; i < 3; i++) woodB.boxAt(0.57, 0.06, 0.47, sx, 0.06 + i * 0.15, sz, timber, 0.1, 0, 0, f.m);
    metalB.boxAt(0.42, 0.1, 0.24, sx, 0.47, sz, C('#2e5a3a'), 0.1, 0, 0, f.m);
    metalB.boxAt(0.42, 0.18, 0.02, sx - 0.01, 0.6, sz + 0.12, C('#2e5a3a'), 0.1, -0.2, 0, f.m);
    for (const s of [-1, 1]) metalB.cylAt(0.06, 0.06, 0.012, 12, sx + s * 0.1, 0.525, sz, C('#1a1a18'), 0, 0, 0, f.m);
    metalB.cylAt(0.06, 0.075, 0.12, 12, sx + 0.1, 0.59, sz, C('#8a8a80'), 0, 0, 0, f.m);
    metalB.beam(W(sx + 0.17, 0.6, sz), W(sx + 0.23, 0.66, sz), 0.016, C('#8a8a80'), null, 6);
    metalB.addGeometry(new THREE.TorusGeometry(0.05, 0.006, 4, 10, Math.PI), mat4(sx + 0.1, 0.65, sz, 0, 1, 1, 1).premultiply(f.m), PAL.iron);
    for (let i = 0; i < 7; i++) {
      const k = i < 4 ? i : i - 4, layer = i < 4 ? 0 : 1;
      metalB.cylAt(0.04, 0.04, 0.11, 10, sx - 0.38 + (k % 2) * 0.09 + layer * 0.045, 0.055 + layer * 0.11, sz + 0.25 + Math.floor(k / 2) * 0.09 + layer * 0.045, i % 3 ? C('#a89a80') : C('#8a3a2a'), 0, 0, 0, f.m);
    }
  }
  // crates with slats and stencils
  const crate = (x, y, z, r, open) => {
    const cm = mat4(x, y, z, r).premultiply(f.m);
    woodB.boxAt(0.6, 0.5, 0.6, 0, 0, 0, jitter(timberD, rng), 0, 0, 0, cm);
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) woodB.boxAt(0.62, 0.12, 0.02, 0, -0.17 + k * 0.17, s * 0.3, jitter(timber, rng), 0, 0, 0, cm);
    for (const s of [-1, 1]) for (const t of [-1, 1]) woodB.boxAt(0.05, 0.52, 0.05, s * 0.29, 0, t * 0.29, timberD, 0, 0, 0, cm);
    if (open) { woodB.boxAt(0.62, 0.03, 0.62, 0.15, 0.36, -0.1, timber, 0.4, 0, 0.5, cm); for (let i = 0; i < 6; i++) metalB.cylAt(0.04, 0.04, 0.1, 10, -0.15 + (i % 3) * 0.12, 0.2, -0.1 + Math.floor(i / 3) * 0.14, C('#a89a80'), 0, 0, 0, cm); }
    else woodB.boxAt(0.62, 0.03, 0.62, 0, 0.26, 0, timber, 0, 0, 0, cm);
  };
  crate(CW / 2 - 0.95, 0.25, z0 - 6.6, 0.1, true);
  crate(CW / 2 - 0.95, 0.25, z0 - 7.3, -0.15);
  crate(CW / 2 - 1.0, 0.77, z0 - 6.95, 0.05);
  const stencil = textTexture([{ t: 'U.S. ARMY', size: 40 }, { t: 'RATIONS · 24', size: 28 }], { w: 256, h: 128, bg: '#6a4c34', fg: '#c8b890', grain: true });
  texturedPlane(ctx.root, stencil, f, CW / 2 - 1.27, 0.25, z0 - 7.3 - 0.05, -Math.PI / 2 - 0.15, 0.44, 0.22);
  // tape shelves: braced uprights, boxed tapes with coloured spines and labels, some fallen
  {
    const sx = -CW / 2 + 1.35, sz = z0 - 12;
    for (const x of [sx - 0.98, sx + 0.98]) for (const d of [-0.15, 0.15]) woodB.boxAt(0.05, 2.0, 0.05, x, 1.0, sz + d, timber, 0, 0, 0, f.m);
    woodB.beam(W(sx - 0.98, 0.1, sz + 0.17), W(sx + 0.98, 1.9, sz + 0.17), 0.03, timberD);
    for (let s = 0; s < 4; s++) {
      woodB.boxAt(2.04, 0.035, 0.36, sx, 0.5 + s * 0.45, sz, jitter(PAL.plank, rng, 0.1), 0, 0, 0, f.m);
      let x = sx - 0.92;
      while (x < sx + 0.9) {
        if (rng() < 0.08) { x += 0.12; continue; }
        const tw = 0.03 + rng() * 0.012, lean = s === 2 && x > sx + 0.6 ? 0.35 : 0;
        const spine = [C('#2a2a2a'), C('#c8c0a8'), C('#7a2a22'), C('#2a3a5a'), C('#d8c890')][(rng() * 5) | 0];
        b.boxAt(tw, 0.19, 0.18, x, 0.62 + s * 0.45, sz + 0.02, spine, 0, 0, lean, f.m);
        if (rng() < 0.7) b.boxAt(tw + 0.002, 0.05, 0.004, x, 0.64 + s * 0.45, sz - 0.07, C('#ece4d0'), 0, 0, lean, f.m);
        x += tw + 0.006;
      }
    }
    for (let i = 0; i < 5; i++) b.boxAt(0.035, 0.19, 0.18, sx - 0.6 + rng() * 1.3, 0.02, sz - 0.45 - rng() * 0.4, C('#2a2a2a'), rng() * 6, Math.PI / 2, 0, f.m);
    metalB.cylAt(0.09, 0.09, 0.015, 18, sx + 0.5, 0.008, sz - 0.5, C('#6a645a'), 0, 0, 0, f.m);
  }
  // drawings pinned to a board nailed between two props against the right wall
  {
    const bx = CW / 2 - 0.42, bz = z0 - 4.35;
    woodB.boxAt(0.035, 1.35, 2.5, bx, 1.45, bz, C('#8a7458'), 0, 0, 0, f.m);
    for (const s of [-1, 1]) woodB.beam(W(bx + 0.08, 0, bz + s * 1.15), W(bx + 0.08, 2.4, bz + s * 1.15), 0.12, timberD);
  }
  // ---- headframe over the shaft: braced legs, a sheave wheel, a windlass with a crank
  {
    const sxc = shaft.x, szc = shaft.z;
    for (const [dx, dz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) beam(V(sxc + dx, 0, szc + dz), V(sxc + dx * 0.72, 3.25, szc + dz * 0.72), 0.2);
    for (const s of [-1, 1]) {
      beam(V(sxc - 1.4, 0.5, szc + s * 1.42), V(sxc + 1.05, 2.9, szc + s * 1.08), 0.11);
      beam(V(sxc + s * 1.42, 0.5, szc - 1.4), V(sxc + s * 1.08, 2.9, szc + 1.05), 0.11);
      beam(V(sxc - 1.15, 3.25, szc + s * 1.08), V(sxc + 1.15, 3.25, szc + s * 1.08), 0.2);
    }
    beam(V(sxc, 3.3, szc - 1.2), V(sxc, 3.3, szc + 1.2), 0.2);
    // sheave
    const shM = mat4(sxc + 0.1, 3.62, szc, Math.PI / 2).premultiply(f.m);
    metalB.addGeometry(new THREE.TorusGeometry(0.3, 0.04, 6, 24), shM, C('#3a3430'));
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI; metalB.beam(V(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0).applyMatrix4(shM), V(-Math.cos(a) * 0.3, -Math.sin(a) * 0.3, 0).applyMatrix4(shM), 0.025, C('#3a3430'), null, 4); }
    metalB.cylAt(0.05, 0.05, 0.3, 8, sxc + 0.1, 3.62, szc, PAL.iron, Math.PI / 2, 0, 0, f.m);
    for (const s of [-1, 1]) woodB.boxAt(0.1, 0.5, 0.14, sxc + 0.1, 3.5, szc + s * 0.12, timberD, 0, 0, 0, f.m);
    // windlass on the -x side
    const wx = sxc - 3.6; // set back from the collar: the haul happens on this side
    for (const s of [-1, 1]) { beam(V(wx - 0.3, 0, szc + s * 0.55), V(wx, 1.0, szc + s * 0.55), 0.12); beam(V(wx + 0.3, 0, szc + s * 0.55), V(wx, 1.0, szc + s * 0.55), 0.12); }
    woodB.cylAt(0.17, 0.17, 1.0, 12, wx, 1.0, szc, timberD, Math.PI / 2, 0, 0, f.m);
    for (let k = 0; k < 7; k++) b.addGeometry(new THREE.TorusGeometry(0.18, 0.018, 4, 14), mat4(wx, 1.0, szc - 0.3 + k * 0.05, 0).premultiply(f.m), PAL.rope);
    metalB.cylAt(0.025, 0.025, 1.4, 6, wx, 1.0, szc, PAL.iron, Math.PI / 2, 0, 0, f.m);
    for (const s of [-1, 1]) { metalB.boxAt(0.04, 0.3, 0.03, wx, 0.87, szc + s * 0.7, PAL.iron, 0, 0, 0.3, f.m); metalB.cylAt(0.02, 0.02, 0.16, 6, wx + 0.05, 0.73, szc + s * 0.78, C('#5a4a3a'), Math.PI / 2, 0, 0, f.m); }
    b.beam(W(wx, 1.17, szc), W(sxc + 0.1 - 0.3, 3.62, szc), 0.03, PAL.rope, null, 5);
    // the taut rope, tied off on the headframe leg and running down into the black
    // June's rope: tied off on the near headframe leg, along the collar timber, over the lip (where the railing broke)
    // and straight down the cribbing into the black
    b.beam(W(sxc - 1.33, 1.3, szc + 1.33), W(sxc - 1.46, 0.22, szc + 0.35), 0.03, PAL.rope, null, 5);
    b.beam(W(sxc - 1.46, 0.22, szc + 0.35), W(sxc - 1.4, 0.21, szc), 0.033, PAL.rope, null, 5);
    // (the part down the shaft is drawn by june.js: it follows her hands while she climbs it)
    for (let k = 0; k < 3; k++) b.addGeometry(new THREE.TorusGeometry(0.11, 0.02, 4, 10), mat4(sxc - 1.33, 1.23 + k * 0.05, szc + 1.33, 0, 1, 1, 1, Math.PI / 2).premultiply(f.m), PAL.rope);
    // collar timbers and the cribbed shaft going down; rock below
    for (const [ddx, ddz, ww, dd] of [[-1.62, 0, 0.3, 3.55], [1.62, 0, 0.3, 3.55], [0, -1.62, 3.55, 0.3], [0, 1.62, 3.55, 0.3]]) woodB.boxAt(ww, 0.24, dd, sxc + ddx, 0.06, szc + ddz, jitter(timberD, rng), 0, 0, 0, f.m);
    for (let y = -0.3; y > -6; y -= 0.34) for (const [ddx, ddz, ww, dd] of [[-1.42, 0, 0.18, 3.0], [1.42, 0, 0.18, 3.0], [0, -1.42, 3.0, 0.18], [0, 1.42, 3.0, 0.18]]) woodB.boxAt(ww, 0.3, dd, sxc + ddx, y, szc + ddz, jitter(C('#3e3024'), rng, 0.15), 0, 0, 0, f.m);
    for (const [ddx, ddz, ww, dd] of [[-shaft.s, 0, 0.3, shaft.s * 2], [shaft.s, 0, 0.3, shaft.s * 2], [0, -shaft.s, shaft.s * 2, 0.3], [0, shaft.s, shaft.s * 2, 0.3]]) rockB.boxAt(ww, 30, dd, sxc + ddx, -15, szc + ddz, C('#2a2622'), 0, 0, 0, f.m);
    rockB.boxAt(shaft.s * 2, 0.2, shaft.s * 2, sxc, -30, szc, PAL.black, 0, 0, 0, f.m);
    // railing: posts and two rails, one broken and hanging
    for (const [dx, dz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5], [0, -1.5], [0, 1.5], [1.5, 0]]) woodB.boxAt(0.08, 1.05, 0.08, sxc + dx * 1.07, 0.52, szc + dz * 1.07, timber, 0, 0, 0, f.m);
    woodB.boxAt(0.08, 0.26, 0.08, sxc - 1.6, 0.13, szc, timber, 0, 0, 0.2, f.m); // the middle post on the near side snapped off
    for (const s of [-1, 1]) for (const y of [0.55, 1.02]) {
      woodB.boxAt(3.3, 0.07, 0.06, sxc, y, szc + s * 1.6, tcol(), 0, 0, 0, f.m);
      if (s > 0 && y > 1) { woodB.boxAt(0.06, 0.07, 1.6, sxc + s * 1.6, y, szc - 0.8, tcol(), 0, 0, 0, f.m); woodB.boxAt(0.06, 0.07, 1.6, sxc + s * 1.6 - 0.05, y - 0.35, szc + 0.75, tcol(), 0, 0.45, 0, f.m); }
      else if (s < 0 && y > 1) woodB.boxAt(0.06, 0.07, 1.7, sxc - 2.05, 0.04, szc - 1.1, tcol(), 0, 0.5, 0, f.m); // the top rail, down on the floor
      else if (s < 0) woodB.boxAt(0.06, 0.07, 1.65, sxc - 1.6, 0.5, szc - 0.85, tcol(), -0.06, 0, 0, f.m); // the lower one, half of it gone into the shaft
      else woodB.boxAt(0.06, 0.07, 3.3, sxc + s * 1.6, y, szc, tcol(), 0, 0, 0, f.m);
    }
  }
  // a web in the corner of the chair and of the shelves
  web(V(-CW / 2 + 0.38, 1.98, z0 - 11.85), V(1, 0, 0), V(0, -1, 0), 0.5);
  {
    const p = V(0.1, 0.03, 0).applyMatrix4(new THREE.Matrix4().compose(V(chX, 0, chZ), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), chR), V(1, 1, 1)));
    web(V(p.x + 0.0, 0.42, p.z + 0.0), V(0.1, -1, 0.0).normalize(), V(-0.7, 0, 0.7).normalize(), 0.38);
  }

  ctx.addMesh(rockB, { mat: rockMat });
  ctx.addMesh(stoneB, { mat: stoneMat });
  for (const [g, m] of surfaces) { const mesh = new THREE.Mesh(g, m); mesh.castShadow = m !== floorMat; mesh.receiveShadow = true; ctx.root.add(mesh); }
  ctx.addMesh(woodB, { mat: woodMat });
  ctx.addMesh(metalB, { mat: metalMat });
  ctx.addMesh(glossB, { mat: glossMat, cast: false });
  ctx.addMesh(b, { cast: true });

  // drawings on the board (nine different pictures), pinned
  const draws = DRAWINGS.map((_, i) => lilyDrawingTexture(i));
  const pins = new GeoBuilder();
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.32), new THREE.MeshLambertMaterial({ map: draws[[0, 3, 6, 4, 8, 1, 7, 2, 5][i]], side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));
    const lx = CW / 2 - 0.445, ly = 1.0 + (i % 3) * 0.42, lz = z0 - 3.6 - Math.floor(i / 3) * 0.75 - (i % 2) * 0.1, rz = (rng() - 0.5) * 0.25;
    m.position.copy(W(lx, ly, lz));
    m.rotation.set(0, -Math.PI / 2, rz);
    ctx.root.add(m);
    pins.cylAt(0.009, 0.009, 0.012, 6, lx - 0.006, ly + 0.14, lz - Math.sin(rz) * 0.0, [PAL.red, C('#2a5a9a'), PAL.yellow][i % 3], 0, 0, Math.PI / 2, f.m);
  }
  ctx.addMesh(pins, { cast: false });
  const sign = textTexture([{ t: 'KESTREL MINE', size: 50 }, { t: 'DANGER · KEEP OUT', size: 34 }], { w: 512, h: 200, bg: '#d8c8a0', fg: '#8a1a14', border: '#8a1a14' });
  texturedPlane(ctx.root, sign, f, 0, h + 1.1, 0.46, 0, 1.4, 0.55, { rz: -0.05 });

  // lanterns + candles (lit on day 5)
  const lanternMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 0, 0) });
  const lantern = (id, x, y, z) => {
    const g = new GeoBuilder();
    g.cylAt(0.09, 0.11, 0.05, 10, 0, 0, 0, PAL.black);
    g.cylAt(0.05, 0.07, 0.05, 10, 0, 0.3, 0, PAL.black);
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.4; g.beam(V(Math.cos(a) * 0.085, 0.02, Math.sin(a) * 0.085), V(Math.cos(a) * 0.07, 0.29, Math.sin(a) * 0.07), 0.012, PAL.black); }
    g.addGeometry(new THREE.TorusGeometry(0.07, 0.006, 4, 12, Math.PI), new THREE.Matrix4().makeTranslation(0, 0.34, 0), PAL.black);
    const m = new THREE.Mesh(g.build(), ctx.mat);
    m.position.copy(W(x, y, z));
    ctx.root.add(m);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.24, 10), lanternMat.clone());
    glass.position.copy(m.position).add(V(0, 0.15, 0));
    ctx.root.add(glass);
    const pl = new THREE.PointLight(0xffa04a, 0, 9, 1.7);
    pl.position.copy(glass.position).add(V(0, 0.2, 0));
    ctx.root.add(pl);
    ctx.lights.push({ light: pl, kind: id, base: 4, glass });
    ctx.dynamic[id] = m;
  };
  lantern('lantern_june', 0.9, 0.05, 1.6);
  lantern('lantern_den', -0.85, 0.84, tz + 0.05);
  const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 0, 0) });
  const flames = candles.map(([x, z, hh]) => {
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 4), flameMat);
    fl.scale.set(1, 2.2, 1);
    fl.position.copy(W(x, 0.823 + hh + 0.035, z));
    ctx.root.add(fl);
    return fl;
  });
  let ct = 0;
  ctx.anims.push((dt, g) => {
    ct += dt;
    const on = g.world.lanternsOn;
    const k = 0.85 + Math.sin(ct * 19) * 0.1 + Math.sin(ct * 7.3) * 0.05;
    flameMat.color.setRGB(on ? 6 * k : 0, on ? 3.2 * k : 0, on ? 0.8 : 0);
    for (const fl of flames) fl.scale.y = 2.2 * (0.9 + Math.sin(ct * 23 + fl.position.x * 10) * 0.12);
  });

  // June's radio at the shaft edge
  const jr = new GeoBuilder();
  jr.boxAt(0.08, 0.2, 0.05, 0, 0.1, 0, PAL.black, 0, 0, 1.4);
  jr.beam(V(0.02, 0.12, 0), V(0.2, 0.15, 0.01), 0.008, PAL.black);
  const jrm = new THREE.Mesh(jr.build(), ctx.mat);
  jrm.position.copy(W(shaft.x - 1.9, 0.05, shaft.z + 1.2));
  ctx.root.add(jrm);
  ctx.dynamic.june_radio = jrm;

  // colliders
  ctx.box(f, shaft.x, shaft.z, 1.75, 1.75, 0, -40, 1.1, { walk: false, id: 'shaft' });
  ctx.box(f, shaft.x - 2.25, shaft.z, 0.4, 0.75, 0, -1, 1.2, { walk: false });
  ctx.box(f, cx0, cz0, 0.5, 1.0, 0, -1, 0.7, { walk: false });
  ctx.box(f, -1.0, tz, 0.85, 0.42, 0, -1, 1.0, { walk: false });
  ctx.box(f, chX - 0.12, chZ, 0.42, 0.32, chR, -1, 1.4, { walk: false });
  ctx.box(f, -CW / 2 + 1.35, z0 - 12, 1.05, 0.22, 0, -1, 2.3, { walk: false });
  ctx.box(f, CW / 2 - 0.95, z0 - 6.95, 0.4, 0.75, 0, -1, 1.1, { walk: false });
  ctx.box(f, -CW / 2 + 0.95, z0 - 7.1, 0.3, 0.26, 0, -1, 0.7, { walk: false });
  ctx.box(f, CW / 2 - 0.42, z0 - 4.35, 0.15, 1.3, 0, -1, 2.4, { walk: false });
  ctx.box(f, 0, 3.0, 0.6, 0.8, 0, -1, 1.1, { walk: false });
  ctx.box(f, 1.12, -21.4, 0.22, 0.3, 0, -1, 0.35, { walk: false });
  ctx.box(f, 0, -L + 1.2, 0.75, 0.25, 0, -1, 0.35, { walk: false });
  ctx.box(f, -w / 2 - 0.4, 0.3, 0.3, 0.3, 0, -1, 4, { walk: false });
  ctx.box(f, w / 2 + 0.4, 0.3, 0.3, 0.3, 0, -1, 4, { walk: false });
  for (const zz of [z0 - 5, z0 - 11]) for (const s of [-1, 1]) ctx.box(f, s * cribX, zz, 0.2, 0.2, 0, -1, CH, { walk: false });
  ctx.box(f, 0.1, setZ[sagged] + 0.2, 0.12, 0.15, 0, -1, h, { walk: false }); // the newer prop

  ctx.interact('mine_entrance', W(0, 1.2, 1.5), { label: 'Examine', radius: 2.5, report: true });
  ctx.interact('final_tape', W(-1.2, 1.0, tz - 0.05), { label: 'Play the tape', radius: 1.7 });
  ctx.interact('daniel', W(chX - 0.1, 1.0, chZ), { label: 'Look closer', radius: 1.7 });
  ctx.interact('drawings', W(CW / 2 - 0.6, 1.4, z0 - 4.3), { label: 'Look at the drawings', radius: 2.0 });
  ctx.interact('shaft', W(shaft.x - 1.7, 1.0, shaft.z + 1.0), { label: 'Look down the shaft', radius: 2.2 });
  ctx.interact('tape_shelf', W(-CW / 2 + 1.35, 1.2, z0 - 11.7), { label: 'Look at the tapes', radius: 1.8 });
  ctx.interact('lily_flashlight', W(-0.72, 0.9, tz + 0.2), { label: 'Pick up the little flashlight', radius: 1.5, onUse: (g) => think(g, 'Yellow plastic, a cartoon sticker half peeled off. The batteries have rusted into the casing. He kept it on the table, next to the tape deck.') });
  ctx.interact('lily_diary', W(-0.38, 0.9, tz + 0.27), { label: 'Look at the little diary', radius: 1.5 });
  ctx.interact('bottles', W(cx0 + 0.7, 0.3, cz0 + 0.7), { label: 'Look at the bottles', radius: 1.5, onUse: (g) => think(g, 'Empty bottles. Dozens of them, lined up neatly by the cot, like he was counting something.') });
  POI.mine.inside = W(0, 0, -4);
  POI.mine.den = W(0, 0, z0 - 6);
  POI.mine.shaftPos = W(shaft.x, 0, shaft.z);
  POI.mine.ropePos = W(shaft.x - 1.3, 0, shaft.z); // the taut rope, down the near wall of the shaft
  POI.mine.haulPos = W(shaft.x - 2.05, 0, shaft.z + 0.45); // where Sam kneels to haul it, just behind the collar timber
  // the shaft's own frame (the haul is staged in it): x across toward the far wall, z along it
  POI.mine.shaftX = W(1, 0, 0).sub(W(0, 0, 0)).normalize();
  POI.mine.shaftZ = W(0, 0, 1).sub(W(0, 0, 0)).normalize();

  // Daniel's antenna on the cliff above
  const ax = M.x + 4, az = M.z - 22;
  const ay = heightAt(ax, az);
  const a = new GeoBuilder();
  a.cylAt(0.06, 0.1, 9, 5, ax, ay + 4.5, az, PAL.metal);
  a.beam(V(ax, ay + 8.5, az), V(ax + 1.2, ay + 8.5, az), 0.03, PAL.metal);
  a.beam(V(ax, ay + 7.5, az), V(ax - 1.0, ay + 7.5, az + 0.5), 0.03, PAL.metal);
  for (const [dx, dz] of [[3, 2], [-3, 1], [0, -3]]) a.beam(V(ax, ay + 8, az), V(ax + dx, ay, az + dz), 0.01, PAL.black);
  ctx.addMesh(a);
}
