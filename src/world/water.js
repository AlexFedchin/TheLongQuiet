// Lakes and creeks. The lake surfaces mirror the world through a planar reflection (a second, half-resolution render
// from a camera flipped under the water plane), ruffled by wind waves; shallows show the bed, shores foam, rain rings.
// Lily pads and reeds dress the shallow margins of Mirror Lake.
import * as THREE from 'three';
import { fogUniforms, ATMOS } from '../engine/atmosphere.js';
import { GRID, LAKE, POI, RESERVOIR, belowDam, buildWorld, creekSurfaceAt, heightAt, waterShapeD } from './layout.js';
import { makeRng } from './noise.js';

const VERT = /* glsl */ `
attribute float aFlow;
attribute float aAcross;
uniform mat4 uReflMatrix;
varying vec3 vWorld;
varying float vFlow;
varying float vAcross;
varying vec4 vReflUv;
#include <fog_pars_vertex>
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vFlow = aFlow;
  vAcross = aAcross;
  vReflUv = uReflMatrix * wp;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tHeight;
uniform sampler2D tRefl;
uniform float uReflOn;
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
uniform float uWind;
varying vec3 vWorld;
varying float vFlow;
varying float vAcross;
varying vec4 vReflUv;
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
// Directional wind waves: a handful of travelling sines (slope returned directly), long swell to short chop.
// Each band fades out once it gets smaller than a pixel, so distant water calms instead of shimmering.
vec2 waveSlope(vec2 p, float dist) {
  vec2 s = vec2(0.0);
  float t = uTime;
  float wind = 0.35 + uWind * 0.9;
  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    float ang = 0.6 + sin(fi * 2.4) * 0.9 + fi * 0.21;       // spread around the wind direction
    vec2 d = vec2(cos(ang), sin(ang));
    float k = 0.21 * pow(1.71, fi) * (1.0 + 0.13 * sin(fi * 5.3)); // wavenumber, not a clean ladder
    float a = 0.3 / pow(1.45, fi) * wind;                      // slope amplitude
    float w = sqrt(9.8 * k);                                   // deep-water dispersion
    float lod = 1.0 - smoothstep(10.0, 40.0, dist * k);        // too small to see: fade
    float ph = dot(d, p) * k - w * t * 0.55 + fi * 1.7;
    s += d * cos(ph) * a * k * lod;
  }
  // micro ripples (cats' paws drifting with the gusts)
  float gust = smoothstep(0.35, 0.8, vn(p * 0.025 + vec2(t * 0.05, t * 0.03))) * uWind;
  vec2 q = p * 2.2 + vec2(t * 0.7, t * 0.4);
  float e = 0.08;
  float n0 = vn(q), nx = vn(q + vec2(e, 0.0)), nz = vn(q + vec2(0.0, e));
  s += vec2(nx - n0, nz - n0) / e * (0.05 + gust * 0.25) * (1.0 - smoothstep(10.0, 40.0, dist));
  return s;
}
// rain: expanding rings in a jittered grid of drops
float rainRipples(vec2 p) {
  float r = 0.0;
  for (int l = 0; l < 2; l++) {
    vec2 q = p * (l == 0 ? 1.6 : 2.3) + float(l) * 7.3;
    vec2 c = floor(q), f = fract(q);
    float h = hh(c + float(l) * 3.1);
    vec2 o = vec2(hh(c + 1.7), hh(c + 5.3)) * 0.6 + 0.2;
    float t = fract(uTime * 0.9 + h);
    float d = length(f - o);
    r += sin(clamp((d - t * 0.5) * 40.0, -3.14159, 3.14159)) * (1.0 - t) * smoothstep(0.5 * t + 0.08, 0.5 * t, d);
  }
  return r;
}
void main() {
  vec2 p = vWorld.xz;
  vec3 V = normalize(cameraPosition - vWorld);
  float dist = length(cameraPosition - vWorld);
  vec3 n;
  float w0 = 0.0;
  if (uCreek > 0.5) {
    // creek: flow-aligned ripples
    vec2 q = vec2(vFlow * 0.9 - uTime * 1.6, vAcross * 1.4);
    float e = 0.15;
    float a = vn(q * 1.3) * 0.6 + vn(q * 3.1 + 5.0) * 0.4;
    float bx = vn((q + vec2(e, 0.0)) * 1.3) * 0.6 + vn((q + vec2(e, 0.0)) * 3.1 + 5.0) * 0.4;
    float bz = vn((q + vec2(0.0, e)) * 1.3) * 0.6 + vn((q + vec2(0.0, e)) * 3.1 + 5.0) * 0.4;
    w0 = a;
    // gentle flow ripples on top of the lake's wind waves; steeper normals swung every ripple between the grey
    // horizon and the blue zenith and read as a blotchy gradient
    vec2 sl = waveSlope(p, dist) * 0.6 - vec2((a - bx) / e, (a - bz) / e) * 0.22 * (1.0 - smoothstep(10.0, 40.0, dist));
    n = normalize(vec3(-sl.x, 1.0, -sl.y));
  } else {
    vec2 sl = waveSlope(p, dist);
    if (uWet > 0.01) {
      float e = 0.03;
      float r0 = rainRipples(p), rx = rainRipples(p + vec2(e, 0.0)), rz = rainRipples(p + vec2(0.0, e));
      sl += vec2(rx - r0, rz - r0) / e * 0.012 * uWet * (1.0 - smoothstep(8.0, 30.0, dist));
    }
    n = normalize(vec3(-sl.x, 1.0, -sl.y));
  }
  n = normalize(mix(n, vec3(0.0, 1.0, 0.0), smoothstep(60.0, 600.0, dist) * 0.85));
  vec3 R = reflect(-V, n);
  R.y = abs(R.y);
  float sd = max(dot(R, uSunDir), 0.0);
  vec3 horizon = mix(uFogColor, uSunFogColor, pow(sd, 5.0));
  vec3 sky = mix(horizon, mix(uSkyHorizon, uSkyTop, pow(clamp(R.y, 0.0, 1.0), 0.5)), smoothstep(0.0, 0.3, R.y));
  sky = mix(sky, sky * vec3(0.35, 0.42, 0.38), smoothstep(0.18, 0.0, R.y) * 0.75 * (1.0 - uNight * 0.5)); // tree line
  // a creek runs under the trees: it mirrors banks and canopy far more than open sky
  if (uCreek > 0.5) sky = mix(sky, sky * vec3(0.42, 0.5, 0.42), (0.35 + 0.4 * smoothstep(0.55, 0.0, R.y)) * (1.0 - uNight * 0.5));
  // planar reflection, pushed around by the wave normal
  if (uReflOn > 0.5) {
    vec2 ruv = vReflUv.xy / vReflUv.w + n.xz * 0.022 * (1.0 - smoothstep(8.0, 160.0, dist));
    vec3 refl = texture2D(tRefl, clamp(ruv, 0.001, 0.999)).rgb;
    sky = refl;
  }
  float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  float depth = vWorld.y - terrainH(p);
  // body colour: what light comes back out of the water (scattered, darker with depth)
  vec3 body = mix(uShallow, uDeep, smoothstep(0.0, uCreek > 0.5 ? 1.2 : 6.0, depth));
  vec3 amb = uSkyHorizon * 0.55 + uSunColor * 0.12;
  body *= amb;
  vec3 col = mix(body, sky, fres);
  // sun: a tight hot core plus glitter on the wave facets around it
  float sdl = max(dot(R, uLightDir), 0.0);
  float glint = pow(sdl, 900.0) * 9.0 + pow(sdl, 90.0) * 0.35;
  // glitter: a few cells hold a small round point that twinkles in and out (not the whole cell, which read as squares)
  vec2 sp = p * 9.0, sc = floor(sp);
  float sh = hh(sc), sOn = step(0.9, hh(sc + 17.3));
  vec2 so = vec2(hh(sc + 3.1), hh(sc + 9.7)) * 0.6 + 0.2;
  float saa = max(fwidth(sp.x), fwidth(sp.y));
  float spot = smoothstep(0.14 + saa, 0.0, length(fract(sp) - so)) * (1.0 - smoothstep(0.35, 1.0, saa));
  float tw = pow(max(sin((uTime * 1.6 + sh * 9.0) * 3.14159), 0.0), 6.0);
  float sparkle = sOn * spot * tw * pow(sdl, 24.0) * 4.0 * (1.0 - smoothstep(20.0, 120.0, dist));
  float tsh = 1.0;
#ifdef USE_FOG
  tsh = lqTerrainShadow(vWorld); // no sun glitter when the sun is behind the ridge
#endif
  col += uSunColor * (glint + sparkle) * (1.0 - uNight * 0.7) * tsh;
  // shoreline: foam lines that wash in and fade, plus creek white-water
  float shoreBand = smoothstep(0.6, 0.0, depth);
  float wash = 0.5 + 0.5 * sin(depth * 18.0 - uTime * 1.3 + vn(p * 0.4) * 6.0);
  // a calm mountain lake barely foams: a thin, broken lip at the waterline, a few washes more when the wind is up
  float brk = smoothstep(0.35, 0.7, vn(p * 0.9 + 7.0));
  float calm = 0.35 + 0.65 * smoothstep(0.3, 0.9, uWind);
  float shore = (shoreBand * smoothstep(0.62, 0.97, wash * (0.6 + 0.6 * vn(p * 1.7 + uTime * 0.2))) * calm + smoothstep(0.08, 0.0, depth) * 0.35 * brk);
  float white = 0.0;
  if (uCreek > 0.5) white = smoothstep(0.62, 0.9, w0) * 0.5;
  col = mix(col, (uSkyHorizon * 0.75 + uSunColor * 0.15), clamp(shore * 0.3 + white, 0.0, 1.0));
  // clear shallows: the bed shows through until about a metre and a half deep
  float alpha = mix(0.25, uCreek > 0.5 ? 0.9 : 0.97, smoothstep(0.0, uCreek > 0.5 ? 0.6 : 1.6, depth)) * smoothstep(-0.02, 0.06, depth);
  alpha = max(alpha, fres * smoothstep(-0.05, 0.05, depth));
  alpha = max(alpha, clamp(shore * 0.3 + white, 0.0, 1.0) * smoothstep(-0.02, 0.04, depth));
  gl_FragColor = vec4(col, alpha);
  #include <fog_fragment>
}
`;

function makeMat(creek, shallow, deep, tex, refl) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    // writes depth: the volumetric light marches to the surface, not on through the water to the bed (that underwater
    // stretch caught the shadow map and drew a hard haze edge across the lake)
    depthWrite: true,
    fog: true,
    uniforms: {
      ...fogUniforms(),
      tHeight: { value: tex },
      tRefl: { value: refl.rt.texture },
      uReflOn: { value: 0 },
      uReflMatrix: { value: refl.matrix },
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

// ---------------------------------------------------------------- planar reflection
function createReflector() {
  const rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: 0 });
  const cam = new THREE.PerspectiveCamera();
  const matrix = new THREE.Matrix4();
  const plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
  const fwd = new THREE.Vector3(), up = new THREE.Vector3(), target = new THREE.Vector3(), camPos = new THREE.Vector3();
  const prevCamWorld = new THREE.Matrix4();
  const R = {
    rt, matrix, enabled: true, scale: 0.5, level: null,
    // Render `scene` as seen in a mirror at height `level`. hide: objects to leave out of the reflection.
    render(r, scene, camera, level, hide) {
      camera.getWorldPosition(camPos);
      if (camPos.y < level + 0.05) return false;
      const size = r.getDrawingBufferSize(new THREE.Vector2());
      const w = Math.max(64, Math.floor(size.x * R.scale)), h = Math.max(36, Math.floor(size.y * R.scale));
      if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
      // mirrored camera
      camera.getWorldDirection(fwd);
      up.set(0, 1, 0).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
      cam.position.set(camPos.x, 2 * level - camPos.y, camPos.z);
      target.copy(camPos).add(fwd); target.y = 2 * level - target.y;
      cam.up.set(up.x, -up.y, up.z);
      cam.lookAt(target);
      cam.fov = camera.fov; cam.aspect = camera.aspect; cam.near = camera.near; cam.far = camera.far;
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      // texture matrix: world -> reflection texture uv
      matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
      matrix.multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      // oblique near plane = the water plane, so nothing under the water ends up in the mirror
      plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, level, 0)).applyMatrix4(cam.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const pm = cam.projectionMatrix.elements;
      q.x = (Math.sign(clip.x) + pm[8]) / pm[0];
      q.y = (Math.sign(clip.y) + pm[9]) / pm[5];
      q.z = -1.0;
      q.w = (1.0 + pm[10]) / pm[14];
      clip.multiplyScalar(2.0 / clip.dot(q));
      pm[2] = clip.x; pm[6] = clip.y; pm[10] = clip.z + 1.0 - 0.003; pm[14] = clip.w;
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      // render
      const vis = hide.map((o) => o.visible);
      hide.forEach((o) => { o.visible = false; });
      const prevTarget = r.getRenderTarget(), prevAuto = r.shadowMap.autoUpdate;
      prevCamWorld.copy(ATMOS.uCamWorld.value);
      ATMOS.uCamWorld.value.copy(cam.matrixWorld);
      r.shadowMap.autoUpdate = false;
      r.setRenderTarget(rt);
      r.clear();
      r.render(scene, cam);
      r.setRenderTarget(prevTarget);
      r.shadowMap.autoUpdate = prevAuto;
      ATMOS.uCamWorld.value.copy(prevCamWorld);
      hide.forEach((o, i) => { o.visible = vis[i]; });
      return true;
    },
  };
  return R;
}

// ---------------------------------------------------------------- shore dressing
function lilyPadGeometry() {
  // a flat disc with a wedge notch, slightly cupped
  const pos = [], col = [], nor = [];
  const seg = 14, notch = 0.5;
  for (let i = 0; i < seg; i++) {
    const a0 = notch / 2 + (i / seg) * (Math.PI * 2 - notch), a1 = notch / 2 + ((i + 1) / seg) * (Math.PI * 2 - notch);
    pos.push(0, 0.01, 0, Math.cos(a1), 0.03, Math.sin(a1), Math.cos(a0), 0.03, Math.sin(a0));
    for (let k = 0; k < 3; k++) { nor.push(0, 1, 0); col.push(k ? 1 : 0.8, 0, 0); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

function reedGeometry() {
  // a clump of tall thin blades and two cattail heads
  const pos = [], col = [], nor = [];
  const rng = makeRng(31);
  const blade = (x, z, h, lean, a, head) => {
    const dx = Math.cos(a), dz = Math.sin(a);
    const w = 0.025;
    const P = (t, s) => [x + dx * lean * t * t + -dz * w * s * (1 - t), h * t, z + dz * lean * t * t + dx * w * s * (1 - t)];
    for (let i = 0; i < 4; i++) {
      const t0 = i / 4, t1 = (i + 1) / 4;
      const q = [P(t0, -1), P(t0, 1), P(t1, 1), P(t1, -1)];
      for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...q[k]); nor.push(0, 1, 0); col.push(q[k][1] / 1.8, 0, 0); }
    }
    if (head) {
      const hx = x + dx * lean * 0.7, hz = z + dz * lean * 0.7, y0 = h * 0.72, y1 = h * 0.9, r = 0.035;
      for (let k = 0; k < 6; k++) {
        const b0 = (k / 6) * Math.PI * 2, b1 = ((k + 1) / 6) * Math.PI * 2;
        const v = [[hx + Math.cos(b0) * r, y0, hz + Math.sin(b0) * r], [hx + Math.cos(b1) * r, y0, hz + Math.sin(b1) * r], [hx + Math.cos(b1) * r, y1, hz + Math.sin(b1) * r], [hx + Math.cos(b0) * r, y1, hz + Math.sin(b0) * r]];
        for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...v[i]); nor.push(Math.cos(b0), 0, Math.sin(b0)); col.push(v[i][1] / 1.8, 1, 0); }
      }
    }
  };
  for (let i = 0; i < 14; i++) {
    const a = rng() * Math.PI * 2, d = rng() * 0.35;
    blade(Math.cos(a) * d, Math.sin(a) * d, 1.0 + rng() * 0.8, 0.15 + rng() * 0.35, rng() * Math.PI * 2, i < 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

function swayMaterial(name, colorGLSL, sway, bob = 0) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = ATMOS.uTime;
    shader.uniforms.uWind = ATMOS.uWind;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        float ph = ip.x * 0.37 + ip.z * 0.23;
        float hf = color.r;
        transformed.x += sin(uTime * 1.3 + ph) * ${sway.toFixed(3)} * hf * hf * (0.3 + uWind);
        transformed.z += cos(uTime * 1.1 + ph * 1.3) * ${sway.toFixed(3)} * 0.6 * hf * hf * (0.3 + uWind);
        transformed.y += sin(uTime * 0.9 + ph * 2.0) * ${bob.toFixed(3)};`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        { vec3 c0 = color; ${colorGLSL} }`);
  };
  mat.customProgramCacheKey = () => 'shore-' + name;
  return mat;
}

function dressShore(group) {
  const rng = makeRng(808);
  const pads = [], reeds = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  for (const body of [LAKE, RESERVOIR]) {
    const isLake = body === LAKE;
    for (let i = 0; i < (isLake ? 9000 : 5000); i++) {
      const a = rng() * Math.PI * 2, r = body.r * (0.7 + rng() * 0.75);
      const x = body.x + Math.cos(a) * r, z = body.z + Math.sin(a) * r;
      if (!isLake && belowDam(x, z)) continue;
      const depth = body.level - heightAt(x, z);
      const clump = Math.sin(x * 0.05 + body.seed) * Math.sin(z * 0.06 - body.seed) > 0.1; // patches, not a ring
      if (isLake && depth > 0.35 && depth < 1.6 && clump && pads.length < 900) {
        // a cluster of pads
        for (let k = 0; k < 6; k++) {
          const px = x + (rng() - 0.5) * 2.4, pz = z + (rng() - 0.5) * 2.4;
          const d2 = body.level - heightAt(px, pz);
          if (d2 < 0.3) continue;
          const sc = 0.16 + rng() * 0.16;
          m4.compose(new THREE.Vector3(px, body.level + 0.012 + rng() * 0.004, pz), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * 6.28), s.set(sc, 1, sc));
          pads.push(m4.clone());
        }
      } else if (depth > -0.25 && depth < 0.4 && (clump || rng() < 0.25) && reeds.length < 700) {
        const sc = 0.7 + rng() * 0.6;
        m4.compose(new THREE.Vector3(x, Math.max(heightAt(x, z), body.level - 0.4) - 0.05, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * 6.28), s.set(sc, sc * (0.8 + rng() * 0.4), sc));
        reeds.push(m4.clone());
      }
    }
  }
  const mk = (geo, mat, list, name) => {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((m, i) => im.setMatrixAt(i, m));
    im.computeBoundingSphere();
    im.receiveShadow = true;
    im.name = name;
    group.add(im);
    return im;
  };
  mk(lilyPadGeometry(), swayMaterial('pads', `
    float hv = fract(sin(dot(vec2(instanceMatrix[3][0], instanceMatrix[3][2]), vec2(12.9898, 78.233))) * 43758.5453);
    vColor.rgb = mix(vec3(0.10, 0.20, 0.07), vec3(0.22, 0.34, 0.10), c0.r) * (0.8 + hv * 0.4);
    vColor.rgb = mix(vColor.rgb, vec3(0.42, 0.30, 0.10), step(0.92, hv) * 0.6);`, 0.0, 0.004), pads, 'lilypads');
  mk(reedGeometry(), swayMaterial('reeds', `
    vColor.rgb = mix(vec3(0.16, 0.20, 0.07), vec3(0.50, 0.52, 0.22), c0.r);
    vColor.rgb = mix(vColor.rgb, vec3(0.28, 0.16, 0.08), c0.g);`, 0.12), reeds, 'reeds').castShadow = true;
}

export function createWater(hTex) {
  const W = buildWorld();
  const group = new THREE.Group();
  const refl = createReflector();
  const lakeMat = makeMat(false, '#6c8a72', '#1d3b48', hTex, refl);
  const resMat = makeMat(false, '#7a8a72', '#22404a', hTex, refl);
  const creekMat = makeMat(true, '#7c9a86', '#2c4a50', hTex, refl);

  // `cut` (optional) clips the disc to one side of a line: the reservoir stops inside the dam body, so its level
  // doesn't flood the canyon below the dam (the ground there drops far below it)
  const disc = (body, mat, cut) => {
    let g;
    if (cut) {
      const pts = [], R = body.r * 1.45, inside = (p) => cut(p.x + body.x, p.y + body.z) <= 0;
      const ring = []; for (let i = 0; i < 256; i++) { const a = (i / 256) * Math.PI * 2; ring.push(new THREE.Vector2(Math.cos(a) * R, Math.sin(a) * R)); }
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length], ia = inside(a), ib = inside(b);
        if (ia) pts.push(a);
        if (ia !== ib) {
          const da = cut(a.x + body.x, a.y + body.z), db = cut(b.x + body.x, b.y + body.z);
          pts.push(a.clone().lerp(b, da / (da - db)));
        }
      }
      // shape is in (x, z); ShapeGeometry lies in xy, so map y -> z with the rotation below (z = -y)
      g = new THREE.ShapeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, -p.y))), 1);
    } else g = new THREE.CircleGeometry(body.r * 1.45, 128);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, mat);
    m.position.set(body.x, body.level, body.z);
    m.renderOrder = 2;
    group.add(m);
  };
  disc(LAKE, lakeMat);
  {
    const q = POI.dam, c = Math.cos(q.rot), sn = Math.sin(q.rot);
    disc(RESERVOIR, resMat, (x, z) => (x - q.x) * sn + (z - q.z) * c + 0.5); // = belowDam: dam-local z beyond -0.5
  }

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
  const dressing = new THREE.Group();
  dressShore(dressing);

  return {
    group, dressing, reflector: refl,
    // Before the main render: mirror the world in whichever lake the camera is nearest (above the water, in range).
    updateReflection(r, scene, camera, hide) {
      lakeMat.uniforms.uReflOn.value = 0;
      resMat.uniforms.uReflOn.value = 0;
      if (!refl.enabled) return;
      const cp = camera.position;
      let best = null, bd = 1e9;
      for (const [body, mat] of [[LAKE, lakeMat], [RESERVOIR, resMat]]) {
        const d = Math.max(0, (waterShapeD(body, cp.x, cp.z) - 1) * body.r);
        if (d < bd && cp.y > body.level + 0.1) { bd = d; best = [body, mat]; }
      }
      if (!best || bd > 650) return;
      if (refl.render(r, scene, camera, best[0].level, hide)) best[1].uniforms.uReflOn.value = 1;
    },
  };
}
