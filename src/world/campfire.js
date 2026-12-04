// The fire pit in the cabin yard: a ring of real, soot-blackened stones bedded in the ground, an ash bed with charcoal,
// a teepee of split wood, two bark-covered log benches and a stump to sit on, and the clutter of evenings spent there
// (coffee pot, grate, bucket, kindling, poking stick). The fire can be lit and let burn down: flames, glowing coals,
// rising sparks, smoke, a flickering light and the crackle, placed where the fire is.
import * as THREE from 'three';
import { GeoBuilder } from '../engine/geo.js';
import { ATMOS } from '../engine/atmosphere.js';
import { heightAt } from './layout.js';
import { rockGeometry, rockMaterial } from './rocks.js';
import { makePile, splitPiece, logRound } from './firewood.js';
import { makeRng } from './noise.js';
import { C, V } from './propkit.js';

const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y, o = 4) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += vnoise(x * f, y * f) * a; f *= 2; a *= 0.5; } return s; };

// ------------------------------------------------------------------ textures
let barkTex = null, endTex = null;
// Weathered conifer bark, tileable: grey-brown plates split by dark vertical furrows, a little lichen.
function barkTexture() {
  if (barkTex) return barkTex;
  const W = 256, H = 512, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d'), img = x.createImageData(W, H), r = makeRng(5150);
  const furrows = Array.from({ length: 16 }, () => ({ u: r(), w: 0.02 + r() * 0.03, ph: r() * 10 }));
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = i / W, v = j / H;
    let fur = 0;
    for (const f of furrows) {
      const wob = Math.sin(v * 6.28 * 2 + f.ph) * 0.02 + (fbm(v * 6 + f.ph, f.u * 4, 3) - 0.5) * 0.05;
      let d = Math.abs(u - f.u - wob); d = Math.min(d, 1 - d);
      fur = Math.max(fur, Math.max(0, 1 - d / f.w));
    }
    const plate = fbm(u * 8 + Math.floor(v * 7) * 0.37, v * 3, 4); // plates break across in short runs
    const cross = Math.pow(Math.max(0, Math.sin(v * 6.28 * 9 + fbm(u * 6, v * 2) * 6)), 24) * 0.5;
    let k = 0.6 + (plate - 0.5) * 0.7 + (fbm(u * 40, v * 12, 2) - 0.5) * 0.25 - fur * 0.5 - cross * 0.2;
    const li = fbm(u * 14 + 3, v * 7, 3);
    let R = 92 * k, G = 74 * k, B = 58 * k;
    if (li > 0.66 && fur < 0.3) { const t = Math.min(1, (li - 0.66) * 6) * 0.6; R += (150 - R) * t; G += (158 - G) * t; B += (128 - B) * t; }
    const o = (j * W + i) * 4;
    img.data[o] = Math.max(0, Math.min(255, R * 1.6)); img.data[o + 1] = Math.max(0, Math.min(255, G * 1.6)); img.data[o + 2] = Math.max(0, Math.min(255, B * 1.6)); img.data[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  barkTex = new THREE.CanvasTexture(c);
  barkTex.colorSpace = THREE.SRGBColorSpace;
  barkTex.wrapS = barkTex.wrapT = THREE.RepeatWrapping;
  barkTex.anisotropy = 8;
  return barkTex;
}
// End grain of a sawn log (cylinder cap uv: centre at 0.5, 0.5): growth rings, radial checks, a dark bark rim.
function endTexture() {
  if (endTex) return endTex;
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d'), img = x.createImageData(S, S), r = makeRng(77);
  const checks = Array.from({ length: 5 }, () => ({ a: r() * 6.28, len: 0.4 + r() * 0.5 }));
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const dx = i / S - 0.5, dy = j / S - 0.5, rr = Math.hypot(dx, dy) * 2, a = Math.atan2(dy, dx);
    const ring = 0.5 + 0.5 * Math.sin(rr * 70 + fbm(a * 2 + 5, rr * 3) * 4);
    let k = 0.78 + ring * 0.12 - rr * 0.18 + (fbm(i / 18, j / 18, 3) - 0.5) * 0.15;
    for (const ch of checks) { let da = Math.abs(a - ch.a); da = Math.min(da, 6.28 - da); if (rr > 1 - ch.len && da < 0.03 * (1 - rr * 0.5)) k *= 0.35; }
    let R = 196 * k, G = 160 * k, B = 112 * k;
    if (rr > 0.9) { const t = Math.min(1, (rr - 0.9) * 10); R += (70 - R) * t; G += (54 - G) * t; B += (40 - B) * t; } // bark rim
    const grey = Math.min(1, rr * 0.6); R += (150 - R) * grey * 0.25; G += (142 - G) * grey * 0.25; B += (130 - B) * grey * 0.25; // weathered silver
    const o = (j * S + i) * 4;
    img.data[o] = R; img.data[o + 1] = G; img.data[o + 2] = B; img.data[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  endTex = new THREE.CanvasTexture(c);
  endTex.colorSpace = THREE.SRGBColorSpace;
  return endTex;
}

// A bark-covered log (or a stump when upright) as its own mesh: [bark sides, end grain caps], smooth, with knobbly
// bark and moss where it faces the sky. `m` places the log; its axis is local y, centred, `len` long.
function logMesh(len, r, m, rng, { moss = 0.6, char = 0 } = {}) {
  const seg = 18, rows = Math.max(4, Math.round(len / 0.12));
  const g = new THREE.CylinderGeometry(r, r * 1.04, len, seg, rows, false);
  const p = g.attributes.position, seed = rng() * 100;
  const disp = (a, y) => 1 + (fbm(Math.cos(a) * 1.3 + seed, Math.sin(a) * 1.3 + y * 1.6, 3) - 0.5) * 0.16 + Math.sin(a * 7 + y * 2 + seed) * 0.015;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), rr = Math.hypot(x, z);
    if (rr < 1e-4) continue;
    const a = Math.atan2(z, x), k = disp(a, y);
    p.setXYZ(i, x * k, y, z * k);
  }
  g.computeVertexNormals();
  // the cylinder's caps sit in their own groups; their uvs already map the end-grain disc
  g.applyMatrix4(m);
  const n = g.attributes.normal, col = new Float32Array(p.count * 3), c = new THREE.Color();
  const mossC = C('#6d7a3a'), charC = C('#2a2420');
  for (let i = 0; i < p.count; i++) {
    const wx = p.getX(i), wz = p.getZ(i), up = n.getY(i);
    c.setRGB(1, 1, 1);
    const mm = THREE.MathUtils.smoothstep(up + (fbm(wx * 3, wz * 3, 3) - 0.5) * 0.9, 0.55, 0.9) * moss;
    c.lerp(mossC, mm * 0.8);
    if (char) c.lerp(charC, char);
    c.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  // bark repeats around and along; the caps keep their 0..1 disc
  const uv = g.attributes.uv, sideCount = (seg + 1) * (rows + 1);
  for (let i = 0; i < sideCount; i++) uv.setXY(i, uv.getX(i) * Math.max(2, Math.round(r * 16)), uv.getY(i) * len * 2.2);
  const bark = new THREE.MeshLambertMaterial({ map: barkTexture(), vertexColors: true });
  const end = new THREE.MeshLambertMaterial({ map: endTexture(), vertexColors: true });
  const mesh = new THREE.Mesh(g, [bark, end, end]);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}

// ------------------------------------------------------------------ fire effect materials
const flameMat = (seed) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  uniforms: { uTime: ATMOS.uTime, uAmt: { value: 0 }, uSeed: { value: seed } },
  vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform float uTime, uAmt, uSeed; varying vec2 vUv;
    float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += n(p) * a; p *= 2.03; a *= 0.5; } return s; }
    void main() {
      float t = uTime * 1.0 + uSeed * 7.0;
      vec2 uv = vUv;
      // tongues: noise scrolling upward, stretched; the body narrows and frays toward the top
      float q = fbm(vec2(uv.x * 3.2 + uSeed, uv.y * 2.2 - t * 1.9));
      float q2 = fbm(vec2(uv.x * 6.0 - uSeed, uv.y * 4.0 - t * 3.1));
      float x = (uv.x - 0.5) + (q - 0.5) * 0.35 * uv.y;
      float width = mix(0.36, 0.06, pow(uv.y, 0.8)) * (0.7 + 0.3 * uAmt);
      float body = 1.0 - smoothstep(width * 0.6, width, abs(x));
      float top = 1.0 - smoothstep(0.25, 0.95 * uAmt + 0.05, uv.y + (q2 - 0.5) * 0.5);
      float f = body * top * smoothstep(0.0, 0.08, uv.y);
      if (f < 0.01) discard;
      float core = smoothstep(0.35, 0.95, f * (1.0 - uv.y * 0.7));
      vec3 col = mix(vec3(0.75, 0.12, 0.02), vec3(1.0, 0.45, 0.08), smoothstep(0.0, 0.5, f));
      col = mix(col, vec3(1.0, 0.85, 0.5), core);
      gl_FragColor = vec4(col * f * 1.6 * uAmt, 1.0);
    }`,
});

function softTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// ------------------------------------------------------------------ build
export function buildCampfire(ctx, cx, cz, faceRot) {
  const rng = makeRng(9341);
  const gy = heightAt(cx, cz);
  const b = new GeoBuilder();       // ash, charcoal, wood, clutter (vertex colours, smooth where it matters)
  const sb = new GeoBuilder();      // stones (rock material)
  const R = 0.74;                    // ring radius (stone centres)

  // ---- ash bed: a shallow dish of grey ash with black charcoal patches, earth-brown toward the stones
  {
    const rings = 9, segs = 32, pos = [], col = [], idx = [], cc = new THREE.Color();
    const ash = C('#8e8a84'), ashD = C('#4a4642'), coal = C('#1c1a19'), earth = C('#5a4a38');
    pos.push(cx, heightAt(cx, cz) - 0.015, cz); ash.clone().lerp(coal, 0.5).toArray(col, 0);
    for (let i = 1; i <= rings; i++) for (let j = 0; j < segs; j++) {
      const rr = (i / rings) * (R + 0.05), a = (j / segs) * Math.PI * 2, x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
      const dish = -0.03 * (1 - (rr / R) ** 2) + (fbm(x * 9, z * 9, 3) - 0.5) * 0.02;
      pos.push(x, heightAt(x, z) + 0.012 + dish, z);
      const t = rr / R, nn = fbm(x * 6 + 4, z * 6, 4);
      cc.copy(ash).lerp(ashD, THREE.MathUtils.clamp((nn - 0.35) * 2.5, 0, 1));
      if (nn > 0.58 && t < 0.75) cc.lerp(coal, Math.min(1, (nn - 0.58) * 6));
      cc.lerp(earth, THREE.MathUtils.smoothstep(t, 0.78, 1.05));
      col.push(cc.r, cc.g, cc.b);
    }
    for (let j = 0; j < segs; j++) idx.push(0, 1 + ((j + 1) % segs), 1 + j);
    for (let i = 1; i < rings; i++) for (let j = 0; j < segs; j++) {
      const a = 1 + (i - 1) * segs + j, b2 = 1 + (i - 1) * segs + ((j + 1) % segs), c2 = a + segs, d = b2 + segs;
      idx.push(a, b2, c2, b2, d, c2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    b.addGeometry(g, new THREE.Matrix4(), C('#ffffff'), { multiplyVertexColor: true });
    // charcoal lumps and burnt ends lying in the ash
    for (let i = 0; i < 26; i++) {
      const rr = Math.sqrt(rng()) * R * 0.75, a = rng() * 6.28, x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
      b.boxAt(0.03 + rng() * 0.05, 0.02 + rng() * 0.025, 0.03 + rng() * 0.04, x, heightAt(x, z) + 0.005, z, C('#191716').multiplyScalar(0.8 + rng() * 0.5), rng() * 6.28, (rng() - 0.5) * 0.4, (rng() - 0.5) * 0.4);
    }
  }

  // ---- the stone ring: fourteen field stones, bedded a third into the ground, sooted on the inside and on top
  const stoneGeos = [0, 1, 2, 3, 4, 5].map((i) => rockGeometry(rng, 1, false, 3, 5100 + i * 17));
  const soot = C('#25221f'), cS = new THREE.Color();
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + (rng() - 0.5) * 0.15, rr = R + (rng() - 0.5) * 0.06;
    const x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
    const s = 0.17 + rng() * 0.07, sy = s * (0.75 + rng() * 0.35);
    let gmin = Infinity;
    for (let k = 0; k < 6; k++) { const aa = (k / 6) * 6.28; gmin = Math.min(gmin, heightAt(x + Math.cos(aa) * s, z + Math.sin(aa) * s)); }
    const m = new THREE.Matrix4().compose(V(x, gmin + sy * 0.05, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((rng() - 0.5) * 0.25, rng() * 6.28, (rng() - 0.5) * 0.25)), V(s * (1 + rng() * 0.3), sy, s));
    sb.addGeometry(stoneGeos[i % stoneGeos.length], m, (lx, ly, lz, w) => {
      const inward = 1 - Math.hypot(w.x - cx, w.z - cz) / R; // >0 toward the fire
      return cS.setRGB(1, 1, 1).lerp(soot, THREE.MathUtils.clamp(inward * 3 + (w.y - gy) * 1.2, 0, 0.85));
    }, { multiplyVertexColor: true });
  }

  // ---- wood in the pit: a teepee of splits over a few blackened ends, charred toward the bottom
  const woodStart = b.pos.length;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.28 + rng() * 0.4, rr = 0.24 + rng() * 0.06;
    const base = V(cx + Math.cos(a) * rr, gy + 0.02, cz + Math.sin(a) * rr);
    const apex = V(cx + (rng() - 0.5) * 0.06, gy + 0.5 + rng() * 0.1, cz + (rng() - 0.5) * 0.06);
    const dir = apex.clone().sub(base), len = dir.length();
    const zA = dir.normalize(), xA = new THREE.Vector3(0, 1, 0).cross(zA).normalize(), yA = zA.clone().cross(xA);
    const m = new THREE.Matrix4().makeBasis(xA, yA, zA).setPosition(base.clone().addScaledVector(zA, len / 2));
    splitPiece(b, m.multiply(new THREE.Matrix4().makeRotationZ(rng() * 6.28)), rng, len, 0.05 + rng() * 0.02);
  }
  for (let i = 0; i < 3; i++) {
    const a = rng() * 6.28, m = new THREE.Matrix4().compose(V(cx + Math.cos(a) * 0.12, gy + 0.05, cz + Math.sin(a) * 0.12), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rng() * 6.28, 0)), V(1, 1, 1));
    logRound(b, m, rng, 0.3 + rng() * 0.1, 0.05 + rng() * 0.02, 7);
  }
  for (let i = woodStart; i < b.pos.length; i += 3) { // char: black at the foot, brown-black in the middle, bark above
    const y = b.pos[i + 1] - gy, k = THREE.MathUtils.smoothstep(y, 0.42, 0.06);
    b.col[i] *= 1 - k * 0.85; b.col[i + 1] *= 1 - k * 0.88; b.col[i + 2] *= 1 - k * 0.9;
  }

  // ---- clutter: coffee pot on a flat stone, grate against the ring, bucket, kindling, poking stick, a small woodpile
  const toward = (a, d) => [cx + Math.cos(a) * d, cz + Math.sin(a) * d];
  {
    const [x, z] = toward(faceRot + 1.0, R + 0.32), y = heightAt(x, z);
    const fm = new THREE.Matrix4().compose(V(x, y - 0.02, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rng() * 6, 0)), V(0.3, 0.09, 0.26));
    sb.addGeometry(stoneGeos[2], fm, C('#ffffff'), { multiplyVertexColor: true });
    const pot = C('#2c3a46'), py = y + 0.08;
    b.cylAt(0.075, 0.09, 0.16, 12, x, py + 0.08, z, pot);
    b.cylAt(0.04, 0.075, 0.05, 12, x, py + 0.185, z, pot);
    b.cylAt(0.025, 0.025, 0.025, 8, x, py + 0.22, z, C('#a8aeb2'));
    b.beam(V(x + 0.07, py + 0.05, z), V(x + 0.15, py + 0.17, z), 0.022, pot, null, 6); // spout
    b.beam(V(x - 0.085, py + 0.15, z), V(x - 0.12, py + 0.06, z), 0.016, C('#1e1e1e'), null, 4); // handle
    for (let k = 0; k < 5; k++) { const a = rng() * 6.28; b.boxAt(0.025, 0.012, 0.02, x + Math.cos(a) * 0.06, py + 0.02 + rng() * 0.12, z + Math.sin(a) * 0.09, C('#e8e4dc'), a); } // enamel chips
  }
  {
    const [x, z] = toward(faceRot + 1.6, R + 0.2), y = heightAt(x, z), a = faceRot + 1.6 + Math.PI / 2, ux = Math.cos(a), uz = Math.sin(a);
    const iron = C('#2b2826');
    const lo = (t) => V(x + ux * t, y + 0.01, z + uz * t), hi = (t) => V(x + ux * t - Math.cos(faceRot + 1.6) * 0.22, y + 0.33, z + uz * t - Math.sin(faceRot + 1.6) * 0.22);
    b.beam(lo(-0.24), lo(0.24), 0.012, iron, null, 4); b.beam(hi(-0.24), hi(0.24), 0.012, iron, null, 4);
    for (let k = 0; k <= 8; k++) { const t = -0.24 + k * 0.06; b.beam(lo(t), hi(t), 0.008, iron, null, 4); }
  }
  {
    const [x, z] = toward(faceRot - 1.6, 1.6), y = heightAt(x, z), galv = C('#8f9496');
    b.cylAt(0.15, 0.12, 0.28, 16, x, y + 0.14, z, galv, 0, 0, 0, undefined, true);
    b.cylAt(0.145, 0.145, 0.004, 16, x, y + 0.23, z, C('#2e3a40'));
    for (const yy of [0.04, 0.27]) b.cylAt(yy > 0.1 ? 0.152 : 0.123, yy > 0.1 ? 0.152 : 0.123, 0.012, 16, x, y + yy, z, galv.clone().multiplyScalar(0.8));
    for (let k = 0; k <= 8; k++) { const a = (k / 8) * Math.PI; if (k) b.beam(V(x + Math.cos(a - Math.PI / 8) * 0.15, y + 0.28 + Math.sin(a - Math.PI / 8) * 0.12, z), V(x + Math.cos(a) * 0.15, y + 0.28 + Math.sin(a) * 0.12, z), 0.005, C('#555'), null, 3); }
  }
  {
    const [x, z] = toward(faceRot - 2.3, 1.5), y = heightAt(x, z);
    for (let k = 0; k < 14; k++) { const a = faceRot + (rng() - 0.5) * 0.25, l = 0.45 + rng() * 0.2, o = (rng() - 0.5) * 0.14; b.beam(V(x - Math.cos(a) * l / 2 + o, y + 0.015 + (k % 3) * 0.018, z - Math.sin(a) * l / 2), V(x + Math.cos(a) * l / 2 + o, y + 0.015 + (k % 3) * 0.018, z + Math.sin(a) * l / 2), 0.012, C('#6a5038').multiplyScalar(0.8 + rng() * 0.4), null, 4); }
    b.beam(V(x - 0.08, y + 0.05, z - 0.05), V(x + 0.08, y + 0.05, z + 0.05), 0.006, C('#b09060'), null, 3); // twine
  }
  {
    const [x0, z0] = toward(faceRot - 0.75, R + 0.12), [x1, z1] = toward(faceRot - 0.6, R + 0.85);
    b.beam(V(x0, heightAt(x0, z0) + 0.2, z0), V(x1, heightAt(x1, z1) + 0.03, z1), 0.028, C('#5a4632'), null, 6);
    b.beam(V(x0, heightAt(x0, z0) + 0.2, z0), V(x0 + (x1 - x0) * 0.12, heightAt(x0, z0) + 0.18, z0 + (z1 - z0) * 0.12), 0.03, C('#1a1714'), null, 6);
  }
  {
    const [x, z] = toward(faceRot + 3.5, 2.5);
    const pile = makePile(heightAt);
    for (let k = 0; k < 16; k++) pile.drop(b, rng() < 0.15 ? 'round' : 'split', x + (rng() - 0.5) * 0.3, z + (rng() - 0.5) * 0.3, faceRot + 0.4 + (rng() - 0.5) * 0.5, rng, { len: 0.38 + rng() * 0.1, r: 0.07 + rng() * 0.03, tries: 4, spread: 0.18 });
    ctx.colliders.addCircle(x, z, 0.4);
  }

  ctx.addMesh(b);
  ctx.addMesh(sb, { mat: rockMaterial() });

  // ---- benches: two logs and a stump round the ring, bedded into the ground where they lie
  const seats = [];
  const bench = (ang, dist, len, r) => {
    const [mx, mz] = toward(ang, dist), ta = ang + Math.PI / 2, ux = Math.cos(ta), uz = Math.sin(ta);
    const ax = mx - ux * len / 2, az = mz - uz * len / 2, bx = mx + ux * len / 2, bz = mz + uz * len / 2;
    const ya = heightAt(ax, az) + r * 0.78, yb = heightAt(bx, bz) + r * 0.78; // a quarter of it sunk in at both ends
    const mid = V(mx, Math.min((ya + yb) / 2, heightAt(mx, mz) + r * 0.82), mz);
    const axis = V(bx - ax, yb - ya, bz - az).normalize();
    const m = new THREE.Matrix4().compose(mid, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), axis), V(1, 1, 1));
    m.multiply(new THREE.Matrix4().makeRotationY(rng() * 6.28));
    ctx.root.add(logMesh(len, r, m, rng, { moss: 0.7 }));
    for (const t of [-0.3, 0.3]) ctx.colliders.addCircle(mx + ux * len * t, mz + uz * len * t, r + 0.12, -1e9, mid.y + r);
    return { x: mx, z: mz, top: mid.y + r * 0.9 };
  };
  const face = (x, z) => Math.atan2(-(cx - x), -(cz - z));
  for (const [i, [ang, len, r]] of [[faceRot + 0.25, 1.9, 0.21], [faceRot + 2.35, 1.7, 0.19]].entries()) {
    const s = bench(ang, 2.0, len, r);
    seats.push({ id: 'sit_log' + (i + 1), label: 'Sit on the log', seat: { pos: V(s.x, s.top, s.z), yaw: face(s.x, s.z) } });
  }
  {
    const [x, z] = toward(faceRot + 4.3, 1.85), h = 0.46, r = 0.27;
    let gmin = Infinity;
    for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.28; gmin = Math.min(gmin, heightAt(x + Math.cos(a) * r, z + Math.sin(a) * r)); }
    const m = new THREE.Matrix4().compose(V(x, gmin + h / 2 - 0.06, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((rng() - 0.5) * 0.06, rng() * 6, (rng() - 0.5) * 0.06)), V(1, 1, 1));
    ctx.root.add(logMesh(h, r, m, rng, { moss: 0.25 }));
    ctx.colliders.addCircle(x, z, r + 0.1, -1e9, gmin + h);
    seats.push({ id: 'sit_stump', label: 'Sit on the stump', seat: { pos: V(x, gmin + h - 0.06, z), yaw: face(x, z) } });
  }
  ctx.colliders.addCircle(cx, cz, R + 0.1, -1e9, gy + 0.25);

  // ---- fire: flames (camera-facing), glowing coals, sparks, smoke, light
  const fire = new THREE.Group();
  fire.position.set(cx, gy, cz);
  ctx.root.add(fire);
  const flames = [];
  for (let i = 0; i < 4; i++) {
    const w = 0.55 + rng() * 0.25, h = 0.95 + rng() * 0.4;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), flameMat(rng() * 10));
    mesh.position.set((rng() - 0.5) * 0.2, h / 2 + 0.02, (rng() - 0.5) * 0.2);
    mesh.renderOrder = 5;
    mesh.frustumCulled = false;
    fire.add(mesh);
    flames.push(mesh);
  }
  const coalMat = new THREE.MeshBasicMaterial({ color: 0x000000, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, map: softTexture() });
  const coals = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), coalMat);
  coals.rotation.x = -Math.PI / 2;
  coals.position.y = 0.035;
  fire.add(coals);
  // sparks: each rises, drifts and dies on its own cycle
  const SN = 60, seeds = new Float32Array(SN * 3);
  for (let i = 0; i < SN; i++) seeds.set([rng(), rng(), rng()], i * 3);
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SN * 3), 3));
  sg.setAttribute('seed', new THREE.BufferAttribute(seeds, 3));
  const sparkMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uTime: ATMOS.uTime, uAmt: { value: 0 } },
    vertexShader: /* glsl */`
      attribute vec3 seed; uniform float uTime, uAmt; varying float vA;
      void main() {
        float life = 1.6 + seed.x * 2.2, ph = fract(uTime / life + seed.y);
        vec3 p = vec3((seed.z - 0.5) * 0.4, 0.25, (seed.x - 0.5) * 0.4);
        p.y += ph * (1.4 + seed.z * 1.6);
        p.x += sin(ph * 9.0 + seed.y * 20.0) * 0.12 * ph + ph * (seed.y - 0.5) * 0.6;
        p.z += cos(ph * 7.0 + seed.x * 20.0) * 0.12 * ph;
        vA = (1.0 - ph) * smoothstep(0.0, 0.06, ph) * uAmt * step(seed.y, 0.25 + 0.75 * uAmt);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (2.0 + seed.z * 2.5) * (6.0 / -mv.z) * (1.0 - ph * 0.5);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying float vA;
      void main() { vec2 d = gl_PointCoord - 0.5; float k = smoothstep(0.5, 0.0, length(d)); gl_FragColor = vec4(vec3(1.0, 0.55, 0.15) * k * vA * 2.0, 1.0); }`,
  });
  const sparks = new THREE.Points(sg, sparkMat);
  sparks.frustumCulled = false;
  fire.add(sparks);
  const smokeTex = softTexture(), smoke = [];
  for (let i = 0; i < 7; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: 0x9a948c, transparent: true, opacity: 0, depthWrite: false }));
    sp.userData.ph = i / 7;
    fire.add(sp);
    smoke.push(sp);
  }
  const light = new THREE.PointLight(0xff8a3a, 0, 15, 1.6);
  light.position.set(0, 0.7, 0);
  // the seats, the ring stones and the woodpile throw shadows that flicker with the flame (the light wobbles a little);
  // castShadow stays on, the map is only redrawn while the fire burns and you are close enough to see it
  light.castShadow = true;
  light.shadow.mapSize.set(512, 512);
  light.shadow.camera.near = 0.2;
  light.shadow.camera.far = 16;
  light.shadow.bias = -0.004;
  light.shadow.radius = 2.5;
  light.shadow.autoUpdate = false;
  // the light hangs off the scene root, not the fire group: the group is hidden while the fire is out, and a hidden
  // light drops out of the light count, which recompiles every material in the scene (a freeze of seconds)
  const lightBase = fire.position.clone().add(V(0, 0.7, 0));
  light.position.copy(lightBase);
  ctx.root.add(light);
  fire.visible = false;

  // ---- state + interaction
  const state = { lit: false, amt: 0, day: null, told: false, sat: 0 };
  ctx.dynamic.campfire = state;
  ctx.interact('campfire', V(cx, gy + 0.4, cz), {
    radius: 2.4,
    labelFn: () => (state.lit ? 'Let the fire burn down' : 'Light the fire'),
    onUse: (g) => {
      if (!state.lit && g.time.w.rain > 0.4) { g.dlg.play([{ s: 'N', t: 'Everything is soaked. It won\'t catch in this.' }], { interruptible: true }); return; }
      state.lit = !state.lit;
      if (state.lit) {
        g.audio.match();
        g.audio.play('cloth', { gain: 0.15, delay: 0.3 });
        if (!state.told) { state.told = true; g.dlg.play([{ s: 'N', t: 'Birch bark, a fistful of twigs, then the splits. It catches on the second match.' }], { interruptible: true }); }
      }
    },
  });
  for (const s of seats) ctx.interact(s.id, s.seat.pos.clone().add(V(0, 0.15, 0)), { label: s.label, radius: 1.4, onUse: (g) => g.sit(s.seat) });

  const camPos = new THREE.Vector3();
  const SMOKE_LIT = new THREE.Color(0.95, 0.5, 0.22);
  let flick = 0;
  ctx.anims.push((dt, g) => {
    const day = g.story.s.day;
    if (state.day !== day) { if (state.day != null) state.lit = false; state.day = day; } // burnt out overnight
    if (state.lit && g.time.w.rain > 0.6) state.lit = false;
    state.amt += ((state.lit ? 1 : 0) - state.amt) * Math.min(1, dt * (state.lit ? 0.45 : 0.3));
    if (!state.lit && state.amt < 0.01) state.amt = 0;
    const a = state.amt;
    fire.visible = a > 0.005;
    g.camera.getWorldPosition(camPos);
    const d = camPos.distanceTo(fire.position);
    g.audio.state.campfire = a * Math.max(0, 1 - d / 16) ** 1.3;
    if (!fire.visible) { light.intensity = 0; return; }
    flick += dt;
    const fl = 0.8 + Math.sin(flick * 9.3) * 0.08 + Math.sin(flick * 23.1) * 0.06 + Math.sin(flick * 3.7) * 0.06;
    light.intensity = 6.5 * a * fl;
    light.position.set(lightBase.x + Math.sin(flick * 5.1) * 0.06, lightBase.y, lightBase.z + Math.cos(flick * 4.3) * 0.06);
    light.shadow.needsUpdate = d < 40;
    const yaw = Math.atan2(camPos.x - cx, camPos.z - cz);
    for (const [i, f] of flames.entries()) { f.rotation.set(0, yaw + (i - 1.5) * 0.35, 0); f.material.uniforms.uAmt.value = Math.min(1, a * (1.1 - i * 0.05)); }
    coalMat.color.setRGB(1.4 * a * fl, 0.38 * a * fl, 0.06 * a);
    sparkMat.uniforms.uAmt.value = a;
    for (const sp of smoke) {
      const ph = (sp.userData.ph + flick * 0.09) % 1;
      sp.position.set(Math.sin(ph * 4 + sp.userData.ph * 9) * 0.25 + ph * 0.6 * g.time.w.wind, 0.9 + ph * 3.2, Math.cos(ph * 3 + sp.userData.ph * 7) * 0.2);
      const s = 0.5 + ph * 1.9;
      sp.scale.set(s, s, 1);
      sp.material.opacity = 0.16 * Math.sin(ph * Math.PI) * a;
      // smoke is lit by the fire low down and fades into the dark sky as it rises (unlit sprites glowed grey at night)
      const day = g.time.daylight;
      sp.material.color.setRGB(0.6, 0.58, 0.55).multiplyScalar(0.25 + day * 0.75).lerp(SMOKE_LIT, Math.max(0, 1 - ph * 2.2) * 0.7 * (1 - day * 0.6));
    }
  });
  return { state };
}
