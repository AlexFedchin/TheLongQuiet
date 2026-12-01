// GPU scatter fields (grass tufts, ferns, flowers) that wrap around the camera.
import * as THREE from 'three';
import { ATMOS } from '../engine/atmosphere.js';
import { GRID } from './layout.js';

function tuftGeometry(blades = 6, h = 0.55, w = 0.07, seed = 1) {
  const pos = [], col = [], nor = [];
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let b = 0; b < blades; b++) {
    const a = r() * Math.PI * 2;
    const ox = Math.cos(a) * r() * 0.18, oz = Math.sin(a) * r() * 0.18;
    const ry = r() * Math.PI;
    const bh = h * (0.6 + r() * 0.6);
    const lean = (r() - 0.5) * 0.18;
    const dx = Math.cos(ry), dz = Math.sin(ry);
    const lx = Math.cos(a) * lean, lz = Math.sin(a) * lean;
    const P = (t, side) => [ox + dx * side * w * (1 - t) + lx * t * t, bh * t, oz + dz * side * w * (1 - t) + lz * t * t];
    const v = [P(0, -1), P(0, 1), P(0.55, -1), P(0.55, 1), P(1, 0)];
    const tris = [[0, 1, 2], [1, 3, 2], [2, 3, 4]];
    for (const t of tris) for (const i of t) { pos.push(...v[i]); col.push(v[i][1] / bh, 0, 0); nor.push(0, 1, 0); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); // r = height fraction
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

function fernGeometry() {
  const pos = [], col = [], nor = [];
  const fronds = 7;
  for (let f = 0; f < fronds; f++) {
    const a = (f / fronds) * Math.PI * 2 + f * 0.3;
    const dx = Math.cos(a), dz = Math.sin(a);
    const L = 0.8 + (f % 3) * 0.15;
    const segs = 5;
    let prev = null;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const x = dx * L * t, z = dz * L * t;
      const y = Math.sin(t * Math.PI * 0.85) * 0.45 * L;
      const w = 0.16 * Math.sin(Math.PI * Math.min(1, t * 1.15)) + 0.01;
      const l = [x - dz * w, y, z + dx * w], rr = [x + dz * w, y, z - dx * w];
      if (prev) {
        const quad = [prev[0], prev[1], l, prev[1], rr, l];
        for (const p of quad) { pos.push(...p); col.push(0.3 + t * 0.7, 1, 0); nor.push(0, 1, 0); }
      }
      prev = [l, rr];
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

// Vertex colour channels for scatter geometry: r = height fraction (wind sway), g = petal / seed mask, b = flower centre.
function geoFrom(pos, col) {
  const nor = [];
  for (let i = 0; i < pos.length; i += 3) nor.push(0, 1, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

function seeded(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

// A narrow tapering ribbon from a to b (stems, blades, leaves); w0/w1 are half widths at each end, bend curves the tip.
function ribbon(pos, col, a, b, w0, w1, H, mask = [0, 0], segs = 3, bend = [0, 0]) {
  const dx = b[0] - a[0], dz = b[2] - a[2];
  const l = Math.hypot(dx, dz);
  const px = l > 1e-3 ? -dz / l : 1, pz = l > 1e-3 ? dx / l : 0; // vertical stems: width along x
  const P = (t, side) => {
    const w = w0 + (w1 - w0) * t;
    return [a[0] + dx * t + px * w * side + bend[0] * t * t, a[1] + (b[1] - a[1]) * t, a[2] + dz * t + pz * w * side + bend[1] * t * t];
  };
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs;
    const q = [P(t0, -1), P(t0, 1), P(t1, 1), P(t1, -1)];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      pos.push(...q[k]);
      const t = k < 2 ? t0 : t1;
      col.push(q[k][1] / H, mask[0] + (mask[1] - mask[0]) * t, 0);
    }
  }
}

// Daisy / aster / buttercup: a stem, two leaves, and a slightly cupped ring of petals around a domed centre.
function daisyGeometry(petals = 9, seed = 3) {
  const pos = [], col = [];
  const r = seeded(seed);
  const H = 0.44;
  ribbon(pos, col, [0, 0, 0], [0.02, H, 0.01], 0.008, 0.005, H, [0, 0], 3, [0.015, 0]);
  for (let k = 0; k < 2; k++) { const a = k * 2.6 + 0.4; ribbon(pos, col, [0, 0.02, 0], [Math.cos(a) * 0.13, 0.12 + k * 0.04, Math.sin(a) * 0.13], 0.004, 0.022, H, [0, 0], 2); }
  const cx = 0.02, cy = H, cz = 0.01, R = 0.075;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2 + r() * 0.2;
    const ca = Math.cos(a), sa = Math.sin(a), w = (Math.PI / petals) * R * 0.95;
    const base = [cx + ca * 0.012, cy, cz + sa * 0.012];
    const m1 = [cx + ca * R * 0.55 - sa * w, cy + 0.006, cz + sa * R * 0.55 + ca * w];
    const m2 = [cx + ca * R * 0.55 + sa * w, cy + 0.006, cz + sa * R * 0.55 - ca * w];
    const tip = [cx + ca * R, cy + 0.016, cz + sa * R];
    for (const p of [base, m1, tip, base, tip, m2]) { pos.push(...p); col.push(1, 1, 0); }
  }
  const c0 = [cx, cy + 0.014, cz];
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * Math.PI * 2, a1 = ((i + 1) / 6) * Math.PI * 2;
    pos.push(...c0, cx + Math.cos(a1) * 0.017, cy + 0.005, cz + Math.sin(a1) * 0.017, cx + Math.cos(a0) * 0.017, cy + 0.005, cz + Math.sin(a0) * 0.017);
    col.push(1, 0, 1, 1, 0, 1, 1, 0, 1);
  }
  return geoFrom(pos, col);
}

// Lupine / fireweed: a tall stem carrying a tapering spike of small florets, palmate leaves at the foot.
function spikeGeometry(seed = 5) {
  const pos = [], col = [];
  const r = seeded(seed);
  const H = 0.62;
  ribbon(pos, col, [0, 0, 0], [0.01, H, 0], 0.009, 0.004, H, [0, 0], 4);
  for (let k = 0; k < 5; k++) { const a = k * 1.26; ribbon(pos, col, [0, 0.04, 0], [Math.cos(a) * 0.15, 0.1, Math.sin(a) * 0.15], 0.006, 0.02, H, [0, 0], 2); }
  const y0 = H * 0.5;
  const n = 18;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const y = y0 + (H - y0) * t;
    const a = i * 2.4 + r();
    const rad = 0.042 * (1 - t * 0.7);
    const ca = Math.cos(a), sa = Math.sin(a);
    const ox = 0.01 * t + ca * rad, oz = sa * rad;
    const s = 0.021 * (1 - t * 0.45);
    // each floret: a small upturned diamond facing outwards
    const p0 = [ox - sa * s, y, oz + ca * s], p1 = [ox + ca * s * 1.4, y + s * 0.6, oz + sa * s * 1.4], p2 = [ox + sa * s, y, oz - ca * s], p3 = [ox - ca * s * 0.3, y + s * 1.6, oz - sa * s * 0.3];
    for (const p of [p0, p1, p3, p1, p2, p3]) { pos.push(...p); col.push(p[1] / H, 1, 0); }
  }
  return geoFrom(pos, col);
}

// Yarrow: a stem topped with a flat umbrella of tiny five-petalled florets.
function umbelGeometry(seed = 9) {
  const pos = [], col = [];
  const r = seeded(seed);
  const H = 0.52;
  ribbon(pos, col, [0, 0, 0], [0, H, 0], 0.008, 0.005, H, [0, 0], 3);
  for (let k = 0; k < 3; k++) { const a = k * 2.1; ribbon(pos, col, [0, 0.05 + k * 0.05, 0], [Math.cos(a) * 0.12, 0.16 + k * 0.05, Math.sin(a) * 0.12], 0.003, 0.016, H, [0, 0], 2); }
  for (let i = 0; i < 15; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.075;
    const x = Math.cos(a) * d, z = Math.sin(a) * d, y = H + 0.012 - d * 0.18;
    const s = 0.015;
    const ring = [0, 1, 2, 3, 4].map((k) => { const b = (k / 5) * Math.PI * 2 + a; return [x + Math.cos(b) * s, y, z + Math.sin(b) * s]; });
    for (let k = 0; k < 5; k++) { pos.push(x, y + 0.004, z, ...ring[k], ...ring[(k + 1) % 5]); col.push(1, 1, 0, 1, 1, 0, 1, 1, 0); }
  }
  return geoFrom(pos, col);
}

// Tall meadow grass: long arching blades plus a few stalks with seed heads.
function tallGrassGeometry(seed = 11) {
  const pos = [], col = [];
  const r = seeded(seed);
  const H = 1.0;
  for (let b = 0; b < 9; b++) {
    const a = r() * Math.PI * 2;
    const len = H * (0.55 + r() * 0.4);
    const lean = 0.12 + r() * 0.25;
    const ox = Math.cos(a) * r() * 0.1, oz = Math.sin(a) * r() * 0.1;
    ribbon(pos, col, [ox, 0, oz], [ox + Math.cos(a) * lean * 0.4, len, oz + Math.sin(a) * lean * 0.4], 0.016, 0.002, H, [0, 0], 4, [Math.cos(a) * lean, Math.sin(a) * lean]);
  }
  for (let k = 0; k < 3; k++) {
    const a = r() * Math.PI * 2;
    const len = H * (0.85 + r() * 0.2);
    const tx = Math.cos(a) * 0.08, tz = Math.sin(a) * 0.08;
    ribbon(pos, col, [0, 0, 0], [tx, len * 0.78, tz], 0.005, 0.003, H, [0, 0], 3);
    ribbon(pos, col, [tx, len * 0.78, tz], [tx * 1.25, len, tz * 1.25], 0.011, 0.002, H, [1, 1], 3); // seed head
  }
  return geoFrom(pos, col);
}

// Low leafy groundcover (clover, wild strawberry, plantain): a rosette of broad leaves lying almost flat.
function rosetteGeometry(seed = 13) {
  const pos = [], col = [];
  const r = seeded(seed);
  const H = 0.16;
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + r() * 0.4;
    const L = 0.12 + r() * 0.07;
    const ca = Math.cos(a), sa = Math.sin(a);
    const w = 0.045;
    const base = [0, 0.01, 0], m1 = [ca * L * 0.5 - sa * w, 0.06 + r() * 0.04, sa * L * 0.5 + ca * w], m2 = [ca * L * 0.5 + sa * w, 0.06 + r() * 0.04, sa * L * 0.5 - ca * w];
    const tip = [ca * L, 0.05 + r() * 0.06, sa * L];
    for (const p of [base, m1, tip, base, tip, m2]) { pos.push(...p); col.push(p[1] / H, 0, 0); }
  }
  return geoFrom(pos, col);
}

const COMMON = /* glsl */ `
uniform sampler2D tH;
uniform sampler2D tD;
uniform vec3 uCam;
uniform float uField;
uniform float uTime;
uniform float uWind;
uniform vec4 uTrample; // player xz, radius, strength
attribute vec2 aOffset;
float gh(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float terrainH(vec2 xz) {
  vec2 f = (xz + ${GRID.half.toFixed(1)}) / ${GRID.cell.toFixed(1)};
  ivec2 i = ivec2(floor(f));
  vec2 t = fract(f);
  float a = texelFetch(tH, i, 0).r, b = texelFetch(tH, i + ivec2(1, 0), 0).r;
  float c = texelFetch(tH, i + ivec2(0, 1), 0).r, d = texelFetch(tH, i + ivec2(1, 1), 0).r;
  if (t.x + t.y <= 1.0) return a + (b - a) * t.x + (c - a) * t.y;
  return d + (c - d) * (1.0 - t.x) + (b - d) * (1.0 - t.y);
}
vec4 groundData(vec2 xz) {
  return texture2D(tD, (xz + ${GRID.half.toFixed(1)}) / ${(GRID.half * 2).toFixed(1)} + 0.5 / ${GRID.n.toFixed(1)});
}
`;

function makeField({ geo, spacing, radius, channel, minScale, maxScale, threshold = 0, colorGLSL, sway = 0.25, name, seed = 0, presence = '' }) {
  const field = Math.ceil((radius * 2) / spacing) * spacing;
  const count = Math.round(field / spacing) ** 2;
  const offsets = new Float32Array(count * 2);
  let i = 0;
  const per = Math.round(field / spacing);
  for (let z = 0; z < per; z++) for (let x = 0; x < per; x++) {
    offsets[i++] = x * spacing;
    offsets[i++] = z * spacing;
  }
  const ig = new THREE.InstancedBufferGeometry();
  ig.index = geo.index;
  for (const k of Object.keys(geo.attributes)) ig.setAttribute(k, geo.attributes[k]);
  ig.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 2));
  ig.instanceCount = count;
  ig.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);

  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const uniforms = {
    tH: { value: null }, tD: { value: null }, uCam: { value: new THREE.Vector3() }, uField: { value: field },
    uTime: ATMOS.uTime, uWind: ATMOS.uWind, uTrample: { value: new THREE.Vector4(0, 0, 0.9, 1) },
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', `float faceDirection = gl_FrontFacing ? 1.0 : -1.0;
      vec3 normal = normalize(vNormal);
      vec3 nonPerturbedNormal = normal;`);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + COMMON)
      .replace('#include <beginnormal_vertex>', `vec3 objectNormal = vec3(0.0, 1.0, 0.0);
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3(1.0, 0.0, 0.0);
        #endif`)
      .replace('#include <begin_vertex>', `
        // Wrap the instance into the field around the camera. Its world spot only changes when it wraps (at the faded
        // rim) and its random seed comes from an integer grid id, so tufts never re-roll as the camera moves (the old
        // floor(wxz * 7.0) id flipped with float noise and made the grass flicker while walking).
        vec2 wrapK = floor((aOffset - uCam.xz) / uField + 0.5);
        vec2 wxz = aOffset - wrapK * uField;
        vec2 cell = floor(wxz / ${spacing.toFixed(4)} + 0.5) + ${(seed * 1000).toFixed(1)};
        float r1 = gh(cell * 0.0131), r2 = gh(cell * 0.0173 + 17.3), r3 = gh(cell * 0.0119 + 41.7);
        wxz += (vec2(r1, r2) - 0.5) * ${spacing.toFixed(2)} * 0.9;
        vec4 gd = groundData(wxz);
        float dens = gd.${channel};
        float dist = distance(wxz, uCam.xz);
        float fade = smoothstep(${radius.toFixed(1)}, ${(radius * 0.72).toFixed(1)}, dist);
        float present = step(r3 * (1.0 - ${threshold.toFixed(2)}) + ${threshold.toFixed(2)}, dens);
        ${presence}
        float sc = mix(${minScale.toFixed(2)}, ${maxScale.toFixed(2)}, r2) * present * fade * (0.55 + 0.45 * dens);
        float ang = r1 * 6.2831;
        float ca = cos(ang), sa = sin(ang);
        vec3 transformed = vec3(position.x * ca - position.z * sa, position.y, position.x * sa + position.z * ca) * sc;
        float hf = color.r;
        float ph = wxz.x * 0.21 + wxz.y * 0.17;
        float w = (sin(uTime * 1.7 + ph) * 0.6 + sin(uTime * 3.1 + ph * 2.3) * 0.3 + 0.35) * uWind;
        transformed.x += w * hf * hf * ${sway.toFixed(2)} * sc;
        transformed.z += w * hf * hf * ${(sway * 0.5).toFixed(2)} * sc;
        // trample around the player
        vec2 away = wxz - uTrample.xy;
        float td = length(away);
        float tr = smoothstep(uTrample.z, 0.0, td) * uTrample.w;
        transformed.xz += (away / max(td, 0.001)) * tr * hf * 0.35 * sc;
        transformed.y *= 1.0 - tr * 0.5;
        transformed.xz += wxz;
        transformed.y += terrainH(wxz) - 0.03;
        #ifdef USE_COLOR
        { float hf2 = color.r; float dry = gd.b; ${colorGLSL} }
        #endif
      `);
  };
  mat.customProgramCacheKey = () => 'field-' + name;
  const mesh = new THREE.Mesh(ig, mat);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.name = name;
  return { mesh, uniforms };
}

export function createGrass(hTex, dTex, quality = 'high') {
  const q = quality === 'low' ? 1.45 : quality === 'medium' ? 1.18 : 1;
  // per-tuft hue: fresh green, yellow-green, blue-green or sun-dried straw, from a slow patch noise plus jitter
  const grassTint = `
      float pch = gh(floor(wxz / 7.0) * 0.37) * 0.6 + r1 * 0.4;
      vec3 base = mix(vec3(0.11, 0.15, 0.045), vec3(0.22, 0.19, 0.07), dry);
      vec3 tip = mix(vec3(0.33, 0.42, 0.12), vec3(0.55, 0.45, 0.18), dry);
      if (pch < 0.25) tip = mix(tip, vec3(0.24, 0.40, 0.20), 0.6);
      else if (pch > 0.8) tip = mix(tip, vec3(0.62, 0.52, 0.24), 0.65);
      else if (pch > 0.6) tip = mix(tip, vec3(0.45, 0.50, 0.14), 0.5);`;
  const grass = makeField({
    name: 'grass', geo: tuftGeometry(9, 0.5, 0.024, 7), spacing: 0.44 * q, radius: 48, channel: 'r', minScale: 0.55, maxScale: 1.15, threshold: 0.08, sway: 0.3, seed: 1,
    colorGLSL: grassTint + `
      vColor.rgb = mix(base, tip, hf2) * (0.85 + r3 * 0.3);`,
  });
  // a dense near layer on top of the main field: fills the ground between tufts where the player actually looks,
  // and fades out well before the main field does, so the extra cost stays close to the camera
  const grassNear = makeField({
    name: 'grassnear', geo: tuftGeometry(8, 0.46, 0.024, 19), spacing: 0.26 * q, radius: 26, channel: 'r', minScale: 0.5, maxScale: 1.05, threshold: 0.04, sway: 0.3, seed: 8,
    colorGLSL: grassTint + `
      vColor.rgb = mix(base, tip, hf2) * (0.82 + r3 * 0.3);`,
  });
  const tall = makeField({
    name: 'tallgrass', geo: tallGrassGeometry(), spacing: 0.85 * q, radius: 40, channel: 'r', minScale: 0.6, maxScale: 1.25, threshold: 0.5, sway: 0.45, seed: 2,
    presence: 'present *= step(gd.a, 0.3);', // open ground, not the forest floor
    colorGLSL: grassTint + `
      vec3 seedC = mix(vec3(0.40, 0.31, 0.16), vec3(0.56, 0.46, 0.27), r2);
      vColor.rgb = mix(mix(base, tip, hf2) * (0.85 + r3 * 0.3), seedC, color.g);`,
  });
  const rosettes = makeField({
    name: 'groundcover', geo: rosetteGeometry(), spacing: 1.3 * q, radius: 30, channel: 'a', minScale: 0.7, maxScale: 1.4, threshold: 0.1, sway: 0.05, seed: 3,
    colorGLSL: `
      vColor.rgb = mix(vec3(0.10, 0.16, 0.05), vec3(0.26, 0.38, 0.12), hf2) * (0.8 + r3 * 0.4);
      vColor.rgb = mix(vColor.rgb, vec3(0.42, 0.22, 0.10) * (0.5 + hf2), step(0.86, r2) * 0.6);`,
  });
  const ferns = makeField({
    name: 'ferns', geo: fernGeometry(), spacing: 1.9 * q, radius: 44, channel: 'a', minScale: 0.6, maxScale: 1.15, threshold: 0.3, sway: 0.15, seed: 4,
    colorGLSL: `
      vColor.rgb = mix(vec3(0.12, 0.17, 0.06), vec3(0.34, 0.44, 0.14), hf2) * (0.8 + r3 * 0.35);
      vColor.rgb = mix(vColor.rgb, vec3(0.42, 0.3, 0.1) * hf2, step(0.9, r2) * 0.7);`,
  });
  const stem = 'vec3 stem = mix(vec3(0.12, 0.18, 0.05), vec3(0.24, 0.32, 0.10), hf2);';
  const daisies = makeField({
    name: 'flowers', geo: daisyGeometry(), spacing: 1.0 * q, radius: 36, channel: 'g', minScale: 0.75, maxScale: 1.25, threshold: 0.3, sway: 0.35, seed: 5,
    colorGLSL: stem + `
      vec3 petal = r1 < 0.45 ? vec3(0.95, 0.93, 0.86) : r1 < 0.7 ? vec3(1.0, 0.78, 0.12) : r1 < 0.88 ? vec3(0.62, 0.50, 0.90) : vec3(0.95, 0.55, 0.70);
      vec3 centre = (r1 >= 0.45 && r1 < 0.7) ? vec3(0.55, 0.32, 0.05) : vec3(0.95, 0.70, 0.10);
      vColor.rgb = mix(mix(stem, petal * 1.15, color.g), centre, color.b);`,
  });
  const spikes = makeField({
    name: 'flowers2', geo: spikeGeometry(), spacing: 1.5 * q, radius: 38, channel: 'g', minScale: 0.75, maxScale: 1.3, threshold: 0.4, sway: 0.4, seed: 6,
    colorGLSL: stem + `
      vec3 petal = r1 < 0.5 ? vec3(0.42, 0.38, 0.92) : r1 < 0.82 ? vec3(0.92, 0.32, 0.62) : vec3(0.95, 0.88, 0.95);
      vColor.rgb = mix(stem, petal * (0.85 + hf2 * 0.45), color.g);`,
  });
  const umbels = makeField({
    name: 'flowers3', geo: umbelGeometry(), spacing: 1.7 * q, radius: 34, channel: 'g', minScale: 0.75, maxScale: 1.2, threshold: 0.35, sway: 0.3, seed: 7,
    colorGLSL: stem + `
      vec3 petal = r1 < 0.65 ? vec3(0.96, 0.94, 0.86) : vec3(1.0, 0.86, 0.45);
      vColor.rgb = mix(stem, petal, color.g);`,
  });
  const all = [grass, grassNear, tall, rosettes, ferns, daisies, spikes, umbels];
  for (const f of all) { f.uniforms.tH.value = hTex; f.uniforms.tD.value = dTex; }
  const group = new THREE.Group();
  all.forEach((f) => group.add(f.mesh));
  return {
    group,
    update(camPos, playerPos) {
      for (const f of all) {
        f.uniforms.uCam.value.copy(camPos);
        f.uniforms.uTrample.value.set(playerPos.x, playerPos.z, 0.9, 1);
      }
    },
  };
}
