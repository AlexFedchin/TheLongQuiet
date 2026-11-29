import * as THREE from 'three';
import { fogUniforms, ATMOS } from '../engine/atmosphere.js';
import { GRID, LAKE, RESERVOIR, buildWorld, creekSurfaceAt } from './layout.js';

const VERT = /* glsl */ `
attribute float aFlow;
attribute float aAcross;
varying vec3 vWorld;
varying float vFlow;
varying float vAcross;
#include <fog_pars_vertex>
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vFlow = aFlow;
  vAcross = aAcross;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tHeight;
uniform float uGridHalf;
uniform float uCell;
uniform float uN;
uniform float uTime;
uniform float uCreek;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uSunColor;
uniform vec3 uLightDir;
uniform vec3 uShallow;
uniform vec3 uDeep;
uniform float uNight;
uniform float uWet;
varying vec3 vWorld;
varying float vFlow;
varying float vAcross;
#include <fog_pars_fragment>
float hh(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 x) { vec2 i = floor(x); vec2 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + vec2(1, 1)), f.x), f.y); }
float terrainH(vec2 xz) {
  vec2 f = (xz + uGridHalf) / uCell;
  ivec2 i = ivec2(floor(f));
  vec2 t = fract(f);
  float a = texelFetch(tHeight, i, 0).r, b = texelFetch(tHeight, i + ivec2(1, 0), 0).r;
  float c = texelFetch(tHeight, i + ivec2(0, 1), 0).r, d = texelFetch(tHeight, i + ivec2(1, 1), 0).r;
  return mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
}
float waves(vec2 p) {
  float t = uTime;
  if (uCreek > 0.5) {
    vec2 q = vec2(vFlow * 0.9 - t * 1.6, vAcross * 1.4);
    return vn(q * 1.3) * 0.6 + vn(q * 3.1 + 5.0) * 0.4;
  }
  return vn(p * 0.35 + vec2(t * 0.11, t * 0.07)) * 0.5 + vn(p * 0.9 - vec2(t * 0.15, -t * 0.12)) * 0.35 + vn(p * 2.7 + vec2(t * 0.3, t * 0.2)) * 0.15
    + uWet * vn(p * 9.0 + t * 4.0) * 0.4;
}
void main() {
  vec2 p = vWorld.xz;
  float e = 0.15;
  float w0 = waves(p);
  float wx = waves(p + vec2(e, 0.0));
  float wz = waves(p + vec2(0.0, e));
  float strength = uCreek > 0.5 ? 0.9 : 0.35;
  vec3 n = normalize(vec3((w0 - wx) / e * strength, 1.0, (w0 - wz) / e * strength));
  vec3 V = normalize(cameraPosition - vWorld);
  float dist = length(cameraPosition - vWorld);
  n = normalize(mix(n, vec3(0.0, 1.0, 0.0), smoothstep(30.0, 400.0, dist)));
  vec3 R = reflect(-V, n);
  float sd = max(dot(R, uSunDir), 0.0);
  vec3 horizon = mix(uFogColor, uSunFogColor, pow(sd, 5.0));
  vec3 sky = mix(horizon, mix(uSkyHorizon, uSkyTop, pow(clamp(R.y, 0.0, 1.0), 0.5)), smoothstep(0.0, 0.3, R.y));
  // fake reflection of the dark tree line near the horizon
  sky = mix(sky, sky * vec3(0.35, 0.42, 0.38), smoothstep(0.18, 0.0, R.y) * 0.75 * (1.0 - uNight * 0.5));
  float fres = 0.03 + 0.97 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  float depth = vWorld.y - terrainH(p);
  vec3 body = mix(uShallow, uDeep, smoothstep(0.0, uCreek > 0.5 ? 1.2 : 5.0, depth));
  vec3 amb = uSkyHorizon * 0.55 + uSunColor * 0.12;
  body *= amb;
  vec3 col = mix(body, sky, fres);
  float glint = pow(max(dot(R, uLightDir), 0.0), 600.0) * 6.0 + pow(max(dot(R, uLightDir), 0.0), 60.0) * 0.25;
  col += uSunColor * glint;
  // shoreline foam & creek white-water
  float shore = smoothstep(0.45, 0.0, depth) * (0.55 + 0.45 * vn(p * 1.5 + uTime * 0.4));
  float white = 0.0;
  if (uCreek > 0.5) white = smoothstep(0.62, 0.9, w0) * 0.5;
  col = mix(col, (uSkyHorizon * 0.8 + uSunColor * 0.25) * 1.1, clamp(shore * 0.45 + white, 0.0, 1.0));
  float alpha = smoothstep(-0.02, 0.35, depth) * (uCreek > 0.5 ? 0.9 : 0.97);
  alpha = max(alpha, fres * smoothstep(-0.05, 0.05, depth));
  gl_FragColor = vec4(col, alpha);
  #include <fog_fragment>
}
`;

function makeMat(creek, shallow, deep, tex) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    fog: true,
    uniforms: {
      ...fogUniforms(),
      tHeight: { value: tex },
      uGridHalf: { value: GRID.half },
      uCell: { value: GRID.cell },
      uN: { value: GRID.n },
      uCreek: { value: creek ? 1 : 0 },
      uShallow: { value: new THREE.Color(shallow) },
      uDeep: { value: new THREE.Color(deep) },
      uLightDir: ATMOS.uLightDir,
    },
  });
}

export function createWater(hTex) {
  const W = buildWorld();
  const group = new THREE.Group();
  const lakeMat = makeMat(false, '#6c8a72', '#1d3b48', hTex);
  const resMat = makeMat(false, '#7a8a72', '#22404a', hTex);
  const creekMat = makeMat(true, '#7c9a86', '#2c4a50', hTex);

  const disc = (body, mat) => {
    const g = new THREE.CircleGeometry(body.r * 1.45, 96);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, mat);
    m.position.set(body.x, body.level, body.z);
    m.renderOrder = 2;
    group.add(m);
  };
  disc(LAKE, lakeMat);
  disc(RESERVOIR, resMat);

  // creek ribbons
  W.creeks.forEach((c, ci) => {
    const line = c.line;
    const pos = [], flow = [], across = [], idx = [];
    const width = c.width + 1.5;
    for (let i = 0; i < line.length; i++) {
      const [x, z] = line[i];
      const [x2, z2] = line[Math.min(line.length - 1, i + 1)];
      const [x0, z0] = line[Math.max(0, i - 1)];
      let dx = x2 - x0, dz = z2 - z0;
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const y = creekSurfaceAt(ci + 1, c.cum[i]);
      for (const s of [-1, 1]) {
        pos.push(x - dz * width * s, y, z + dx * width * s);
        flow.push(c.cum[i]);
        across.push(s);
      }
      if (i < line.length - 1) {
        const a = i * 2, b = a + 1, cc = a + 2, d = a + 3;
        idx.push(a, b, cc, b, d, cc);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 1));
    g.setAttribute('aAcross', new THREE.Float32BufferAttribute(across, 1));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, creekMat);
    m.renderOrder = 1;
    group.add(m);
  });
  return group;
}
