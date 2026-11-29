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

function flowerGeometry() {
  // a stem + a little crossed head
  const pos = [], col = [], nor = [];
  const add = (p, c) => { pos.push(...p); col.push(...c); nor.push(0, 1, 0); };
  const h = 0.42;
  for (const s of [0, 1]) {
    const dx = s ? 0 : 0.012, dz = s ? 0.012 : 0;
    add([-dx, 0, -dz], [0, 0, 0]); add([dx, 0, dz], [0, 0, 0]); add([0, h, 0], [0.9, 0, 0]);
  }
  const head = 0.035;
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI;
    const dx = Math.cos(a) * head, dz = Math.sin(a) * head;
    add([-dx, h - head, -dz], [1, 1, 0]); add([dx, h - head, dz], [1, 1, 0]); add([dx, h + head, dz], [1, 1, 0]);
    add([-dx, h - head, -dz], [1, 1, 0]); add([dx, h + head, dz], [1, 1, 0]); add([-dx, h + head, -dz], [1, 1, 0]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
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

function makeField({ geo, spacing, radius, channel, minScale, maxScale, threshold = 0, colorGLSL, sway = 0.25, name }) {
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
        vec2 wxz = uCam.xz + mod(aOffset - uCam.xz + uField * 0.5, uField) - uField * 0.5;
        vec2 cell = floor(wxz * 7.0);
        float r1 = gh(cell), r2 = gh(cell + 17.3), r3 = gh(cell + 41.7);
        wxz += (vec2(r1, r2) - 0.5) * ${spacing.toFixed(2)} * 0.9;
        vec4 gd = groundData(wxz);
        float dens = gd.${channel};
        float dist = distance(wxz, uCam.xz);
        float fade = smoothstep(${radius.toFixed(1)}, ${(radius * 0.72).toFixed(1)}, dist);
        float present = step(r3 * (1.0 - ${threshold.toFixed(2)}) + ${threshold.toFixed(2)}, dens);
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
  const grass = makeField({
    name: 'grass', geo: tuftGeometry(7, 0.5, 0.022, 7), spacing: 0.5 * q, radius: 48, channel: 'r', minScale: 0.55, maxScale: 1.15, threshold: 0.08, sway: 0.3,
    colorGLSL: `
      vec3 base = mix(vec3(0.11, 0.15, 0.045), vec3(0.22, 0.19, 0.07), dry);
      vec3 tip = mix(vec3(0.33, 0.42, 0.12), vec3(0.55, 0.45, 0.18), dry);
      vColor.rgb = mix(base, tip, hf2) * (0.85 + r3 * 0.3);`,
  });
  const ferns = makeField({
    name: 'ferns', geo: fernGeometry(), spacing: 1.9 * q, radius: 44, channel: 'a', minScale: 0.6, maxScale: 1.15, threshold: 0.3, sway: 0.15,
    colorGLSL: `
      vColor.rgb = mix(vec3(0.12, 0.17, 0.06), vec3(0.34, 0.44, 0.14), hf2) * (0.8 + r3 * 0.35);
      vColor.rgb = mix(vColor.rgb, vec3(0.42, 0.3, 0.1) * hf2, step(0.9, r2) * 0.7);`,
  });
  const flowers = makeField({
    name: 'flowers', geo: flowerGeometry(), spacing: 1.1 * q, radius: 34, channel: 'g', minScale: 0.6, maxScale: 1.1, threshold: 0.35, sway: 0.35,
    colorGLSL: `
      vec3 stem = vec3(0.14, 0.2, 0.06);
      vec3 petal = r1 < 0.35 ? vec3(0.85, 0.22, 0.5) : r1 < 0.6 ? vec3(0.45, 0.32, 0.85) : r1 < 0.85 ? vec3(1.0, 0.75, 0.15) : vec3(0.95, 0.93, 0.85);
      vColor.rgb = mix(stem, petal * 1.2, color.g);`,
  });
  const all = [grass, ferns, flowers];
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
