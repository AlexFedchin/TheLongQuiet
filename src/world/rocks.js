// Boulders and stones: a dense sphere pushed out by layered noise, then broken by a few fracture planes, so each rock
// has big flat cleaved faces with rounded, weathered edges. Smooth normals; the shader adds fine grain and bump.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ATMOS } from '../engine/atmosphere.js';

// small deterministic 3D value noise
function hash3(x, y, z, s) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise3(x, y, z, s) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const L = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz, s);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w) * 2 - 1;
}
function fbm3(x, y, z, s, oct = 4) {
  let a = 0.5, f = 1, t = 0;
  for (let i = 0; i < oct; i++) { t += vnoise3(x * f, y * f, z * f, s + i * 17) * a; a *= 0.5; f *= 2.03; }
  return t;
}

// detail: icosphere subdivision (4 ≈ 5k triangles near, 1 for distance). Same seed → same silhouette at every detail.
export function rockGeometry(rng, size = 1, mossy = true, detail = 4, seedIn) {
  const seed = seedIn ?? Math.floor(rng() * 1e6);
  const r = mulberry(seed);
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g);
  const p = g.attributes.position;
  // fracture planes: points beyond a plane are pulled most of the way onto it (cleaved faces, slightly rounded)
  const cuts = [];
  const nc = 5 + Math.floor(r() * 4);
  for (let i = 0; i < nc; i++) {
    const a = r() * Math.PI * 2, e = (r() - 0.3) * 1.3;
    const n = new THREE.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).normalize();
    cuts.push({ n, d: 0.48 + r() * 0.24, k: 1 });
  }
  const squash = 0.68 + r() * 0.28, stretch = 1 + r() * 0.3;
  const v = new THREE.Vector3();
  const rad = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const big = fbm3(v.x * 1.3, v.y * 1.3, v.z * 1.3, seed, 3);
    const fine = fbm3(v.x * 5.5, v.y * 5.5, v.z * 5.5, seed + 7, 3);
    v.multiplyScalar(1 + big * 0.2);
    for (const c of cuts) {
      const over = v.dot(c.n) - c.d;
      if (over > 0) v.addScaledVector(c.n, -over * c.k);
    }
    v.multiplyScalar(1 + fine * 0.035); // weathering on top of the cleaved faces
    v.x *= stretch; v.y *= squash;
    if (v.y < -0.12) v.y = -0.12 + (v.y + 0.12) * 0.25; // flat underside, sits on the ground
    rad[i] = v.length();
    p.setXYZ(i, v.x * size, v.y * size, v.z * size);
  }
  g.computeVertexNormals();
  // colour: granite greys, darker in hollows and low down, moss on top faces, rusty / pale lichen blotches
  const nrm = g.attributes.normal;
  const col = new Float32Array(p.count * 3);
  const rock = new THREE.Color('#948d82'), rockD = new THREE.Color('#5d5952'), warm = new THREE.Color('#9a8670');
  const moss = new THREE.Color('#5c6b30'), mossD = new THREE.Color('#3f4d22'), lichen = new THREE.Color('#b9b48e'), rust = new THREE.Color('#9a6a3a');
  const c = new THREE.Color();
  let mean = 0; for (let i = 0; i < p.count; i++) mean += rad[i]; mean /= p.count;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).multiplyScalar(1 / size);
    const ny = nrm.getY(i);
    const hollow = THREE.MathUtils.clamp((mean - rad[i]) * 3.5, 0, 1);
    const band = fbm3(v.x * 2.2, v.y * 6.0, v.z * 2.2, seed + 31, 3); // faint strata
    c.copy(rockD).lerp(rock, THREE.MathUtils.clamp(0.55 + v.y * 0.6 + band * 0.5, 0, 1));
    c.lerp(warm, THREE.MathUtils.clamp(fbm3(v.x * 1.7, v.y * 1.7, v.z * 1.7, seed + 3, 2) * 0.9, 0, 0.45));
    c.multiplyScalar(1 - hollow * 0.45);
    if (mossy) {
      const m = THREE.MathUtils.smoothstep(ny + fbm3(v.x * 3, v.y * 3, v.z * 3, seed + 11, 3) * 0.6, 0.45, 0.85);
      c.lerp(m > 0.5 ? moss : mossD, m * 0.85);
    }
    const li = fbm3(v.x * 7, v.y * 7, v.z * 7, seed + 19, 2);
    if (li > 0.28) c.lerp(lichen, Math.min(1, (li - 0.28) * 4) * 0.55);
    else if (li < -0.36) c.lerp(rust, Math.min(1, (-li - 0.36) * 4) * 0.35);
    c.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.count * 2), 2));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

function mulberry(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Lambert + world-space grain: speckled albedo and a bumped normal from 3D noise, fading out with distance.
export function rockMaterial() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWetR = ATMOS.uWet;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRockW;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        {
          vec4 rw = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            rw = instanceMatrix * rw;
          #endif
          vRockW = (modelMatrix * rw).xyz;
        }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vRockW;
        uniform float uWetR;
        float rH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float rN(vec3 x) { vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(rH(i), rH(i + vec3(1,0,0)), f.x), mix(rH(i + vec3(0,1,0)), rH(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(rH(i + vec3(0,0,1)), rH(i + vec3(1,0,1)), f.x), mix(rH(i + vec3(0,1,1)), rH(i + vec3(1,1,1)), f.x), f.y), f.z); }
        float rF(vec3 p) { return rN(p) * 0.55 + rN(p * 2.7) * 0.3 + rN(p * 7.3) * 0.15; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float rDist = length(vRockW - cameraPosition);
        float rFade = 1.0 - smoothstep(25.0, 70.0, rDist);
        float grain = rF(vRockW * 3.1);
        float speck = step(0.83, rN(vRockW * 38.0));
        diffuseColor.rgb *= mix(1.0, 0.72 + grain * 0.56 - speck * 0.25, rFade);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float e = 0.035;
          vec3 q = vRockW * 4.0;
          float h0 = rF(q);
          vec3 gr = vec3(rF(q + vec3(e, 0.0, 0.0)) - h0, rF(q + vec3(0.0, e, 0.0)) - h0, rF(q + vec3(0.0, 0.0, e)) - h0) / e;
          vec3 bump = (viewMatrix * vec4(gr, 0.0)).xyz;
          normal = normalize(normal - bump * 0.16 * rFade);
        }`);
  };
  mat.customProgramCacheKey = () => 'lq-rock-v1';
  return mat;
}
