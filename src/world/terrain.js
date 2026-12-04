import * as THREE from 'three';
import {
  GRID, buildWorld, heightAt, farHeight, LOOKOUT, pathAt, creekAt, meadowAt, burnAt, birchAt, forestDensity,
  waterLevelAt, LAKE, RESERVOIR, waterShapeD, belowDam, MINE, POI, nB, nC, nE, groundPatchAt, PATCH_COLORS,
} from './layout.js';
import { smoothstep, clamp, fbm } from './noise.js';

const C = (h) => new THREE.Color(h);
const PAL = {
  meadow: C('#8c9748'), meadowDry: C('#b49b56'), forest: C('#5a4e2e'), needles: C('#6e5a33'),
  moss: C('#5c6a34'), path: C('#a07a4c'), road: C('#9a8360'), rock: C('#8a8274'), rockDark: C('#69655d'),
  sand: C('#ab966c'), ring: C('#c2b79d'), bedShallow: C('#6c6a4c'), bedDeep: C('#3a4a44'),
  burn: C('#3b332d'), burnAsh: C('#5c524a'), aspen: C('#9e9a48'), snow: C('#e6eaee'), alpine: C('#7c7a5a'),
  mud: C('#6a5a44'),
};
const PATCH = Object.fromEntries(Object.entries(PATCH_COLORS).map(([k, v]) => [k, C(v)]));

// Coarse density raster for vegetation & ground painting (4 m)
export const DENS = { cell: 4, n: 0, data: null };
export function buildDensity() {
  if (DENS.data) return DENS;
  const half = GRID.half;
  DENS.n = (half * 2) / DENS.cell + 1;
  DENS.data = new Float32Array(DENS.n * DENS.n);
  for (let j = 0; j < DENS.n; j++) for (let i = 0; i < DENS.n; i++) {
    DENS.data[j * DENS.n + i] = forestDensity(i * DENS.cell - half, j * DENS.cell - half);
  }
  return DENS;
}
export function densityAt(x, z) {
  const fx = (x + GRID.half) / DENS.cell, fz = (z + GRID.half) / DENS.cell;
  const n = DENS.n;
  if (fx < 0 || fz < 0 || fx >= n - 1 || fz >= n - 1) return 0;
  const ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz, i = iz * n + ix, d = DENS.data;
  return (d[i] * (1 - tx) + d[i + 1] * tx) * (1 - tz) + (d[i + n] * (1 - tx) + d[i + n + 1] * tx) * tz;
}

const tmp = new THREE.Color();
function groundColor(x, z, h, ny, out) {
  const p = pathAt(x, z);
  const meadow = meadowAt(x, z);
  const burn = burnAt(x, z);
  const birch = birchAt(x, z);
  const fd = densityAt(x, z);
  const n1 = fbm(nB, x * 0.02, z * 0.02, 2);
  const n2 = nC(x * 0.11, z * 0.11);
  // base: forest floor vs meadow
  out.copy(PAL.forest).lerp(PAL.needles, smoothstep(-0.3, 0.5, n1));
  out.lerp(PAL.moss, smoothstep(0.2, 0.6, nE(x * 0.013, z * 0.013)) * 0.5);
  const grassy = clamp(meadow + (1 - fd) * 0.55, 0, 1);
  tmp.copy(PAL.meadow).lerp(PAL.meadowDry, smoothstep(-0.2, 0.6, n1 + n2 * 0.2));
  out.lerp(tmp, grassy);
  if (birch > 0) out.lerp(PAL.aspen, birch * 0.45 * grassy + birch * 0.15);
  if (burn > 0) { tmp.copy(PAL.burn).lerp(PAL.burnAsh, smoothstep(-0.2, 0.5, n2)); out.lerp(tmp, burn * 0.8); }
  // alpine & rock
  const slope = 1 - ny;
  const rockM = smoothstep(0.32, 0.5, slope + n2 * 0.06);
  tmp.copy(PAL.rock).lerp(PAL.rockDark, smoothstep(-0.3, 0.4, n1));
  out.lerp(PAL.alpine, smoothstep(120, 190, h) * 0.7);
  out.lerp(tmp, Math.max(rockM, smoothstep(150, 230, h) * 0.8));
  out.lerp(PAL.snow, smoothstep(250, 300, h + n1 * 25) * smoothstep(0.55, 0.3, slope));
  // water margins
  const dl = waterShapeD(LAKE, x, z);
  if (dl < 1.3) {
    const sh = h - LAKE.level;
    if (sh < 1.2) out.lerp(PAL.sand, smoothstep(1.2, 0.2, sh) * 0.85);
    if (sh < 0) out.copy(PAL.bedShallow).lerp(PAL.bedDeep, smoothstep(0, -6, sh));
  }
  const dr = waterShapeD(RESERVOIR, x, z);
  if (dr < 1.5 && !belowDam(x, z)) {
    const sh = h - RESERVOIR.level;
    if (sh < 6.5 && sh > 0) out.lerp(PAL.ring, smoothstep(6.5, 4.5, sh) * (0.75 + n2 * 0.15));
    if (sh < 1.2 && sh > -0.5) out.lerp(PAL.mud, smoothstep(1.2, 0.0, sh) * 0.8);
    if (sh < 0) out.copy(PAL.mud).lerp(PAL.bedDeep, smoothstep(0, -8, sh));
  }
  const cd = creekAt(x, z);
  if (cd < 6) out.lerp(PAL.rockDark, smoothstep(6, 2, cd) * 0.75);
  // worn ground at the side POIs (dirt, chips, ash, mud)
  const gp = groundPatchAt(x, z);
  if (gp.m > 0) out.lerp(PATCH[gp.kind], gp.m * 0.85);
  // paths last
  if (p.mask > 0) out.lerp(p.kind === 2 ? PAL.road : PAL.path, p.mask * 0.92);
  // subtle per-vertex value noise
  out.multiplyScalar(0.93 + n2 * 0.07);
  return out;
}

function terrainMaterial() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.customProgramCacheKey = () => 'terrain';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uMineMouth = { value: new THREE.Vector4(MINE.mouth.x, MINE.mouth.z, POI.mine.floor + MINE.height + 0.4, MINE.width / 2 + 0.25) };
    shader.uniforms.uMineLen = { value: MINE.length + MINE.chamber.len + 2 };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec4 uMineMouth; uniform float uMineLen;
        float th(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
        float tn(vec2 x){ vec2 i=floor(x); vec2 f=fract(x); f=f*f*(3.0-2.0*f);
          return mix(mix(th(i),th(i+vec2(1,0)),f.x),mix(th(i+vec2(0,1)),th(i+vec2(1,1)),f.x),f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float lqPuddle = 0.0;
        #ifdef USE_FOG
          vec3 wp = vFogWorldPos;
          vec2 ml = wp.xz - uMineMouth.xy;
          if (ml.y < 0.6 && ml.y > -uMineLen && abs(ml.x) < (ml.y < -${MINE.length.toFixed(1)} ? ${(MINE.chamber.w / 2 + 0.3).toFixed(2)} : uMineMouth.w) && wp.y < uMineMouth.z + (ml.y < -${MINE.length.toFixed(1)} ? 1.6 : 0.0)) discard;
          float tv = tn(wp.xz * 0.35) * 0.5 + tn(wp.xz * 1.7) * 0.3 + tn(wp.xz * 0.06) * 0.6;
          diffuseColor.rgb *= 0.8 + tv * 0.3;
          // rain: puddles collect in the ruts of trails and worn ground (dark water that mirrors the grey sky)
          if (uWet > 0.01) {
            float pm = smoothstep(0.56, 0.7, tn(wp.xz * 0.21) * 0.65 + tn(wp.xz * 0.83 + 3.1) * 0.35);
            lqPuddle = pm * smoothstep(0.35, 0.8, vPath) * smoothstep(0.2, 0.9, uWet);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.3, lqPuddle);
          }
        #endif`)
      .replace('#include <fog_fragment>', `#ifdef USE_FOG
        if (lqPuddle > 0.0) {
          vec3 vd = normalize(vFogWorldPos - cameraPosition);
          float fr = 0.25 + 0.75 * pow(1.0 - abs(vd.y), 3.0);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogColor * 0.75, lqPuddle * fr * 0.8);
        }
        #endif
        #include <fog_fragment>`)
      .replace('#include <common>', `#include <common>
varying float vPath;`);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aPath;
varying float vPath;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vPath = aPath;`);
  };
  return mat;
}

export function createTerrain() {
  const W = buildWorld();
  buildDensity();
  const group = new THREE.Group();
  const n = GRID.n, cell = GRID.cell, half = GRID.half;
  const H = W.height;
  const mat = terrainMaterial();

  // per-vertex normals and colors for the whole grid
  const N = n * n;
  const normals = new Float32Array(N * 3);
  const colors = new Float32Array(N * 3);
  const paths = new Float32Array(N); // trail / worn-ground mask: puddles collect there in rain
  const c = new THREE.Color();
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const idx = j * n + i;
      const hL = H[j * n + Math.max(0, i - 1)], hR = H[j * n + Math.min(n - 1, i + 1)];
      const hD = H[Math.max(0, j - 1) * n + i], hU = H[Math.min(n - 1, j + 1) * n + i];
      let nx = hL - hR, ny = 2 * cell, nz = hD - hU;
      const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      normals[idx * 3] = nx; normals[idx * 3 + 1] = ny; normals[idx * 3 + 2] = nz;
      const x = i * cell - half, z = j * cell - half;
      groundColor(x, z, H[idx], ny, c);
      colors[idx * 3] = c.r; colors[idx * 3 + 1] = c.g; colors[idx * 3 + 2] = c.b;
      paths[idx] = Math.max(pathAt(x, z).mask, groundPatchAt(x, z).m * 0.8);
    }
  }

  const CH = 50; // cells per chunk
  const chunks = Math.ceil((n - 1) / CH);
  for (let cj = 0; cj < chunks; cj++) {
    for (let ci = 0; ci < chunks; ci++) {
      const i0 = ci * CH, j0 = cj * CH;
      const i1 = Math.min(n - 1, i0 + CH), j1 = Math.min(n - 1, j0 + CH);
      const w = i1 - i0 + 1, hgt = j1 - j0 + 1;
      const skirt = ci === 0 || cj === 0 || ci === chunks - 1 || cj === chunks - 1;
      const vcount = w * hgt + (skirt ? (w + hgt) * 2 : 0);
      const pos = new Float32Array(vcount * 3), nor = new Float32Array(vcount * 3), colr = new Float32Array(vcount * 3), pth = new Float32Array(vcount);
      let v = 0;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const idx = j * n + i;
        pos[v * 3] = i * cell - half; pos[v * 3 + 1] = H[idx]; pos[v * 3 + 2] = j * cell - half;
        nor.set(normals.subarray(idx * 3, idx * 3 + 3), v * 3);
        colr.set(colors.subarray(idx * 3, idx * 3 + 3), v * 3);
        pth[v] = paths[idx];
        v++;
      }
      const ind = [];
      for (let j = 0; j < hgt - 1; j++) for (let i = 0; i < w - 1; i++) {
        const a = j * w + i, b = a + 1, cc = a + w, d = cc + 1;
        ind.push(a, cc, b, b, cc, d);
      }
      if (skirt) {
        // skirts on the outer border hide cracks against the far terrain
        const addSkirt = (list) => {
          const start = v;
          for (const k of list) {
            pos[v * 3] = pos[k * 3]; pos[v * 3 + 1] = pos[k * 3 + 1] - 25; pos[v * 3 + 2] = pos[k * 3 + 2];
            nor.set(nor.subarray(k * 3, k * 3 + 3), v * 3); colr.set(colr.subarray(k * 3, k * 3 + 3), v * 3); pth[v] = 0;
            v++;
          }
          for (let q = 0; q < list.length - 1; q++) {
            const a = list[q], b = list[q + 1], a2 = start + q, b2 = start + q + 1;
            ind.push(a, b, a2, b, b2, a2, a, a2, b, b, a2, b2);
          }
        };
        if (cj === 0) addSkirt([...Array(w).keys()]);
        if (cj === chunks - 1) addSkirt([...Array(w).keys()].map((i) => (hgt - 1) * w + i));
        if (ci === 0) addSkirt([...Array(hgt).keys()].map((j) => j * w));
        if (ci === chunks - 1) addSkirt([...Array(hgt).keys()].map((j) => j * w + w - 1));
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, v * 3), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor.subarray(0, v * 3), 3));
      g.setAttribute('color', new THREE.BufferAttribute(colr.subarray(0, v * 3), 3));
      g.setAttribute('aPath', new THREE.BufferAttribute(pth.subarray(0, v), 1));
      g.setIndex(ind);
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = true;
      m.castShadow = true;
      m.matrixAutoUpdate = false;
      group.add(m);
    }
  }

  const far = createFarTerrain(mat);
  group.add(far.mesh);
  // height of the terrain *as drawn*: exact near grid, the far mesh's own triangles beyond it
  const sampleHeight = (x, z) => (Math.abs(x) < GRID.half - 2 && Math.abs(z) < GRID.half - 2 ? heightAt(x, z) : far.sample(x, z));
  return { group, material: mat, normals, colors, sampleHeight };
}

// The rim, seen from the basin: big triangles, so the detail is painted per pixel. Rock strata band the steep faces,
// noise in the normal picks out ridges and gullies inside each facet, and the forest band below the treeline is mottled
// into dark clumps of trees rather than one flat carpet.
function farTerrainMaterial() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.customProgramCacheKey = () => 'farTerrain';
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        float fh(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
        float fn(vec2 x){ vec2 i=floor(x); vec2 f=fract(x); f=f*f*(3.0-2.0*f);
          return mix(mix(fh(i),fh(i+vec2(1,0)),f.x),mix(fh(i+vec2(0,1)),fh(i+vec2(1,1)),f.x),f.y); }
        float ff(vec2 p){ return fn(p) * 0.55 + fn(p * 2.1 + 3.7) * 0.3 + fn(p * 4.3 + 9.1) * 0.15; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        #ifdef USE_FOG
          vec3 fw = vFogWorldPos;
          vec3 wn = normalize(cross(dFdx(fw), dFdy(fw)));
          if (wn.y < 0.0) wn = -wn;
          float steep = smoothstep(0.25, 0.6, 1.0 - wn.y);
          float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
          float green = smoothstep(0.0, 0.03, diffuseColor.g - diffuseColor.r);
          // strata: tilted bands of lighter and darker rock on the steep faces
          float band = sin(fw.y * 0.3 + ff(fw.xz * 0.006) * 14.0 + fw.x * 0.012) * (0.55 + 0.45 * ff(fw.xz * 0.02 + 5.0));
          diffuseColor.rgb *= mix(1.0, 0.88 + 0.18 * smoothstep(-0.5, 0.7, band), steep * (1.0 - green) * smoothstep(0.85, 0.5, lum));
          // forest band: clumps of dark crowns with paler gaps
          float clump = ff(fw.xz * 0.045);
          diffuseColor.rgb *= mix(1.0, 0.7 + 0.45 * smoothstep(0.3, 0.75, clump), green);
        #endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #ifdef USE_FOG
        {
          // ridges and gullies inside each big facet: a world-space noise gradient tilts the normal
          vec2 q = vFogWorldPos.xz * 0.012;
          float e = 0.35, n0 = ff(q);
          vec2 gr = vec2(ff(q + vec2(e, 0.0)) - n0, ff(q + vec2(0.0, e)) - n0) / e;
          vec3 pw = vec3(-gr.x, 0.0, -gr.y) * 0.9;
          normal = normalize(normal + (viewMatrix * vec4(pw, 0.0)).xyz);
        }
        #endif`);
  };
  return mat;
}

function createFarTerrain(nearMat) {
  // Grid spacing grows with distance: ~20 m just past the play area, ~45 m at the horizon. Each quad is split along
  // whichever diagonal fits the true surface better, so triangle edges follow the aretes instead of stair-stepping.
  const R = 7000, P = 1.6, cnt = 481;
  const coord = (i) => { const t = (i / (cnt - 1)) * 2 - 1; return Math.sign(t) * R * Math.pow(Math.abs(t), P); };
  const index = (x) => { const t = Math.sign(x) * Math.pow(Math.min(1, Math.abs(x) / R), 1 / P); return ((t + 1) / 2) * (cnt - 1); };
  const X = new Float32Array(cnt);
  for (let i = 0; i < cnt; i++) X[i] = coord(i);
  const pos = new Float32Array(cnt * cnt * 3), nor = new Float32Array(cnt * cnt * 3), colr = new Float32Array(cnt * cnt * 3);
  const c = new THREE.Color();
  const hs = new Float32Array(cnt * cnt);
  for (let j = 0; j < cnt; j++) for (let i = 0; i < cnt; i++) {
    const x = X[i], z = X[j];
    const inside = Math.abs(x) <= GRID.half && Math.abs(z) <= GRID.half;
    hs[j * cnt + i] = inside ? heightAt(x, z) - 0.5 : farHeight(x, z);
  }
  for (let j = 0; j < cnt; j++) for (let i = 0; i < cnt; i++) {
    const idx = j * cnt + i;
    const x = X[i], z = X[j];
    const h = hs[idx];
    const il = Math.max(0, i - 1), ir = Math.min(cnt - 1, i + 1), jd = Math.max(0, j - 1), ju = Math.min(cnt - 1, j + 1);
    const dhx = (hs[j * cnt + ir] - hs[j * cnt + il]) / (X[ir] - X[il]), dhz = (hs[ju * cnt + i] - hs[jd * cnt + i]) / (X[ju] - X[jd]);
    let nx = -dhx, ny = 1, nz = -dhz;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    pos[idx * 3] = x; pos[idx * 3 + 1] = h; pos[idx * 3 + 2] = z;
    nor[idx * 3] = nx; nor[idx * 3 + 1] = ny; nor[idx * 3 + 2] = nz;
    // distant: forest carpet colors below treeline, rock/snow above
    const slope = 1 - ny;
    c.copy(PAL.forest).lerp(C('#36402a'), 0.7);
    c.lerp(PAL.alpine, smoothstep(150, 220, h));
    c.lerp(PAL.rock, Math.max(smoothstep(0.3, 0.5, slope), smoothstep(200, 260, h) * 0.8));
    c.lerp(PAL.rockDark, smoothstep(0.55, 0.8, slope) * 0.6);
    // July snow: only what lingers on north faces and in gullies (the pale caps on every summit read as plastic)
    const north = smoothstep(0.15, -0.35, nz), gully = smoothstep(0.1, 0.5, fbm(nB, x * 0.011 + 7, z * 0.011, 2));
    c.lerp(PAL.snow, smoothstep(270, 340, h + fbm(nB, x * 0.004, z * 0.004, 2) * 40) * smoothstep(0.6, 0.3, slope) * Math.max(north * 0.9, gully * 0.6));
    c.multiplyScalar(0.9 + fbm(nB, x * 0.02, z * 0.02, 2) * 0.2); // broad mottling
    // Halvorsen's shoulder and the slopes under it carry a fir forest up to the tower; the summit behind stays rock
    const dl = Math.hypot(x - LOOKOUT.x, z - LOOKOUT.z);
    if (dl < 520) {
      const w = smoothstep(520, 260, dl) * smoothstep(LOOKOUT.top + 26, LOOKOUT.top + 4, h + fbm(nB, x * 0.02, z * 0.02, 2) * 18) * smoothstep(0.95, 0.6, slope);
      c.lerp(C('#2e3a25'), w * 0.9);
    }
    colr[idx * 3] = c.r; colr[idx * 3 + 1] = c.g; colr[idx * 3 + 2] = c.b;
  }
  // diagonal per quad: 0 = b-cc (triangles a,cc,b / b,cc,d), 1 = a-d (triangles a,cc,d / a,d,b)
  const diag = new Uint8Array((cnt - 1) * (cnt - 1));
  for (let j = 0; j < cnt - 1; j++) for (let i = 0; i < cnt - 1; i++) {
    const x = X[i], z = X[j], x1 = X[i + 1], z1 = X[j + 1];
    if (x >= -GRID.half && x1 <= GRID.half && z >= -GRID.half && z1 <= GRID.half) continue;
    const a = hs[j * cnt + i], b = hs[j * cnt + i + 1], cc = hs[(j + 1) * cnt + i], d = hs[(j + 1) * cnt + i + 1];
    const mid = farHeight((x + x1) / 2, (z + z1) / 2);
    if (Math.abs((a + d) / 2 - mid) < Math.abs((b + cc) / 2 - mid)) diag[j * (cnt - 1) + i] = 1;
  }
  // matches the mesh triangles
  const sample = (x, z) => {
    const fi = Math.min(cnt - 1.001, Math.max(0, index(x))), fj = Math.min(cnt - 1.001, Math.max(0, index(z)));
    const i = fi | 0, j = fj | 0;
    const tx = (x - X[i]) / (X[i + 1] - X[i]), tz = (z - X[j]) / (X[j + 1] - X[j]);
    const a = hs[j * cnt + i], b = hs[j * cnt + i + 1], cc = hs[(j + 1) * cnt + i], d = hs[(j + 1) * cnt + i + 1];
    if (diag[j * (cnt - 1) + i]) {
      if (tz >= tx) return a + (cc - a) * tz + (d - cc) * tx; // triangle a, cc, d
      return a + (b - a) * tx + (d - b) * tz;                 // triangle a, d, b
    }
    if (tx + tz <= 1) return a + (b - a) * tx + (cc - a) * tz;
    return d + (cc - d) * (1 - tx) + (b - d) * (1 - tz);
  };
  const ind = [];
  for (let j = 0; j < cnt - 1; j++) for (let i = 0; i < cnt - 1; i++) {
    if (X[i] >= -GRID.half && X[i + 1] <= GRID.half && X[j] >= -GRID.half && X[j + 1] <= GRID.half) continue;
    const a = j * cnt + i, b = a + 1, cc = a + cnt, d = cc + 1;
    if (diag[j * (cnt - 1) + i]) ind.push(a, cc, d, a, d, b);
    else ind.push(a, cc, b, b, cc, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(colr, 3));
  g.setIndex(ind);
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, farTerrainMaterial());
  m.receiveShadow = false;
  m.matrixAutoUpdate = false;
  return { mesh: m, sample };
}

// Ground data textures for GPU grass/flowers
export function createGroundTextures() {
  const W = buildWorld();
  const n = GRID.n;
  const hTex = new THREE.DataTexture(W.height, n, n, THREE.RedFormat, THREE.FloatType);
  hTex.minFilter = hTex.magFilter = THREE.NearestFilter;
  hTex.needsUpdate = true;
  const dens = new Uint8Array(n * n * 4);
  // building footprints (local box in each building's frame) — no grass, ferns or flowers inside
  const feet = [
    { p: POI.cabin, rot: POI.cabin.rot, x0: -5.6, x1: 5.6, z0: -6.4, z1: 8.6 },
    { p: POI.station, rot: POI.station.rot, x0: -5.8, x1: 5.8, z0: -4.8, z1: 4.8 },
    { p: POI.damHouse, rot: POI.dam.rot + Math.PI, x0: -4.4, x1: 4.4, z0: -4.0, z1: 4.4 },
  ];
  const inFoot = (x, z) => {
    for (const ft of feet) {
      const dx = x - ft.p.x, dz = z - ft.p.z, c = Math.cos(ft.rot), s2 = Math.sin(ft.rot);
      const lx = dx * c - dz * s2, lz = dx * s2 + dz * c;
      if (lx > ft.x0 && lx < ft.x1 && lz > ft.z0 && lz < ft.z1) return true;
    }
    return false;
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * GRID.cell - GRID.half, z = j * GRID.cell - GRID.half;
    const idx = j * n + i;
    const p = pathAt(x, z);
    const meadow = meadowAt(x, z);
    const fd = densityAt(x, z);
    const burn = burnAt(x, z);
    const h = W.height[idx];
    const wl = waterLevelAt(x, z);
    const hl = W.height[j * n + Math.max(0, i - 1)], hr = W.height[j * n + Math.min(n - 1, i + 1)];
    const hd = W.height[Math.max(0, j - 1) * n + i], hu = W.height[Math.min(n - 1, j + 1) * n + i];
    const slope = Math.hypot(hl - hr, hd - hu) / (4 * GRID.cell);
    let g = clamp(meadow * 1.0 + (1 - fd) * 0.7 + 0.25, 0, 1);
    g *= 1 - smoothstep(0.62, 0.92, fd) * (1 - meadow) * 0.75; // under a closed canopy: needle duff and ferns, little grass
    g *= 1 - p.mask * 0.95;
    g *= smoothstep(1.0, 0.55, slope);
    g *= smoothstep(0, 0.5, h - (wl > -1e9 ? wl : -1e9));
    g *= smoothstep(1.2, 4.5, creekAt(x, z));
    if (waterShapeD(RESERVOIR, x, z) < 1.25 && h < RESERVOIR.level + 6 && !belowDam(x, z)) g *= 0.25;
    g *= 1 - burn * 0.5;
    if (h > 170) g *= smoothstep(220, 170, h);
    // flowers: meadows + burn (fireweed)
    let f = clamp(meadow * smoothstep(0.1, 0.5, nE(x * 0.02, z * 0.02)) + burn * 0.9, 0, 1) * (1 - p.mask);
    const dry = clamp(0.5 + fbm(nB, x * 0.02, z * 0.02, 2) * 0.8 + birchAt(x, z) * 0.3 - meadow * 0.1, 0, 1);
    let fern = clamp(fd * 1.2 - 0.2, 0, 1) * (1 - p.mask) * (1 - burn) * smoothstep(0.8, 0.4, slope) * smoothstep(2, 6, creekAt(x, z) + 2);
    if (wl > -1e9 && h < wl + 0.5) { f = 0; fern = 0; }
    const gp = groundPatchAt(x, z);
    if (gp.m > 0) { g *= 1 - gp.m * 0.85; f *= 1 - gp.m; fern *= 1 - gp.m; }
    if (Math.abs(x - POI.cabin.x) < 40 || Math.abs(x - POI.station.x) < 20 || Math.abs(x - POI.damHouse.x) < 20) {
      if (inFoot(x, z)) { g = 0; f = 0; fern = 0; }
    }
    dens[idx * 4] = g * 255; dens[idx * 4 + 1] = f * 255; dens[idx * 4 + 2] = dry * 255; dens[idx * 4 + 3] = fern * 255;
  }
  const dTex = new THREE.DataTexture(dens, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
  dTex.minFilter = dTex.magFilter = THREE.LinearFilter;
  dTex.needsUpdate = true;
  return { hTex, dTex };
}
