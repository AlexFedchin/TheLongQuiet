// Terrain shadow: the shadow map only covers ~160 m around the player, so the mountains of the rim never block the sun.
// This pass marches the height field from every point of the basin toward the light (sun or moon) and stores how much
// of it is visible (soft penumbra). Lit materials multiply their directional light by it (see lights chunk patch in
// atmosphere.js), and the volumetric pass dims its shafts with it. Recomputed every few frames as the light moves.
import * as THREE from 'three';
import { ATMOS, TSHADOW } from './atmosphere.js';
import { GRID } from '../world/layout.js';

const FAR = { half: 4000, n: 321 }; // coarse far height field (25 m) for the ranges beyond the near grid

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tNear;
uniform sampler2D tFar;
uniform vec3 uDir;
float Hn(vec2 xz) {
  vec2 f = (xz + ${GRID.half.toFixed(1)}) / ${GRID.cell.toFixed(1)};
  return texelFetch(tNear, ivec2(clamp(f + 0.5, vec2(0.0), vec2(${(GRID.n - 1).toFixed(1)}))), 0).r;
}
float Hf(vec2 xz) { return texture2D(tFar, (xz + ${FAR.half.toFixed(1)}) / ${(FAR.half * 2).toFixed(1)} * ${((FAR.n - 1) / FAR.n).toFixed(6)} + ${(0.5 / FAR.n).toFixed(6)}).r; }
float H(vec2 xz) { return (abs(xz.x) < ${(GRID.half - 4).toFixed(1)} && abs(xz.y) < ${(GRID.half - 4).toFixed(1)}) ? Hn(xz) : Hf(xz); }
void main() {
  vec2 p = (vUv * 2.0 - 1.0) * ${TSHADOW.half.toFixed(1)};
  float h0 = H(p) + 2.5;
  float lxz = max(length(uDir.xz), 1e-4);
  vec2 d = uDir.xz / lxz;
  float tanE = uDir.y / lxz;
  float k = 1.0, s = 8.0;
  for (int i = 0; i < 60; i++) {
    float pen = 2.0 + s * 0.025; // wider penumbra for distant ridges
    k = min(k, smoothstep(-pen, pen, h0 + s * tanE - H(p + d * s)));
    if (k <= 0.0 || s > 5200.0) break;
    s *= 1.115;
  }
  gl_FragColor = vec4(k, k, k, 1.0);
}
`;

export function createTerrainShadow(renderer, hTex, sampleHeight, size = 1024) {
  const far = new Uint16Array(FAR.n * FAR.n);
  for (let j = 0; j < FAR.n; j++) for (let i = 0; i < FAR.n; i++) {
    far[j * FAR.n + i] = THREE.DataUtils.toHalfFloat(sampleHeight(i * 25 - FAR.half, j * 25 - FAR.half));
  }
  const farTex = new THREE.DataTexture(far, FAR.n, FAR.n, THREE.RedFormat, THREE.HalfFloatType);
  farTex.minFilter = farTex.magFilter = THREE.LinearFilter;
  farTex.needsUpdate = true;
  const target = new THREE.WebGLRenderTarget(size, size, { type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false,
    uniforms: { tNear: { value: hTex }, tFar: { value: farTex }, uDir: { value: new THREE.Vector3(0, 1, 0) } },
  });
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  scene.add(quad);
  ATMOS.uTShadow.value = target.texture;
  const last = new THREE.Vector3(9, 9, 9);
  let frame = 0;
  return {
    target,
    // dir: unit vector toward the light. Re-run when it has moved (at most every 4th frame) or when forced.
    update(dir, force = false) {
      frame++;
      if (!force && (last.distanceToSquared(dir) < 1e-7 || frame % 4)) return;
      last.copy(dir);
      mat.uniforms.uDir.value.copy(dir);
      const r = renderer, prev = r.getRenderTarget();
      r.setRenderTarget(target);
      r.render(scene, cam);
      r.setRenderTarget(prev);
      ATMOS.uTShadowOn.value = 1;
    },
  };
}
