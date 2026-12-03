// Shared building blocks for structures and interiors.
import * as THREE from 'three';
import { heightAt } from './layout.js';

export const C = (h) => new THREE.Color(h);
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

export const PAL = {
  log: C('#76583f'), log2: C('#665038'), logEnd: C('#b49266'), chink: C('#8c7c64'), plank: C('#8a6a48'), plankDark: C('#5e4632'),
  floor: C('#9a7650'), floorDark: C('#7a5a3c'), trim: C('#4e3a2a'), roof: C('#6e3328'), roofDark: C('#4a2620'), ceiling: C('#a88a64'),
  stone: C('#8a857c'), stoneDark: C('#5e5a54'), brick: C('#8a4a34'), metal: C('#5a6060'), iron: C('#262422'), brass: C('#b08a3a'),
  rust: C('#7a4a30'), green: C('#5e6e58'), concrete: C('#a8a49a'), concreteDark: C('#7c7870'), white: C('#e8e2d4'),
  black: C('#1c1a18'), red: C('#8a2a22'), cloth: C('#8a3a2a'), plaid: C('#a83a2a'), blue: C('#2c3a5a'), yellow: C('#d8a830'),
  paper: C('#e8dcc0'), rope: C('#a89068'), canvas: C('#a8643a'), teal: C('#4a7470'), glassDark: C('#1a2228'), enamel: C('#e4e0d6'),
  leather: C('#6a3e26'), wool: C('#5a5a48'), curtain: C('#5e7468'), mattress: C('#d8cfbc'),
};

export function frameAt(x, z, rot, y) {
  const yy = y ?? heightAt(x, z);
  const m = new THREE.Matrix4().compose(V(x, yy, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), rot), V(1, 1, 1));
  return { m, rot, x, z, y: yy, toWorld: (lx, ly, lz) => V(lx, ly, lz).applyMatrix4(m) };
}

// Ground height under a local point of an upright frame, relative to the frame's origin.
export function groundY(f, lx, lz) { const p = f.toWorld(lx, 0, lz); return heightAt(p.x, p.z) - f.y; }

// A frame that rests on the terrain: pitched and rolled to the plane through a (2hw x 2hl) footprint, then lowered so
// that no point of the footprint's rim floats above the ground (plus `sink`), without burying it deeper than `maxBury`.
export function settleFrame(x, z, rot, hw, hl, { sink = 0.04, maxBury = 0.35, maxTilt = 0.3 } = {}) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const G = (lx, lz) => heightAt(x + lx * c + lz * s, z - lx * s + lz * c);
  const front = (G(-hw, hl) + G(hw, hl)) / 2, back = (G(-hw, -hl) + G(hw, -hl)) / 2;
  const right = (G(hw, -hl) + G(hw, hl)) / 2, left = (G(-hw, -hl) + G(-hw, hl)) / 2;
  const cl = (v) => Math.max(-maxTilt, Math.min(maxTilt, v));
  const pitch = cl(Math.atan((front - back) / (2 * hl))), roll = cl(Math.atan((right - left) / (2 * hw)));
  const y0 = (front + back + right + left) / 4;
  const plane = (lx, lz) => y0 + Math.tan(pitch) * lz + Math.tan(roll) * lx;
  let minRes = 1e9, mean = 0, n = 0;
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
    if (i > 0 && i < 8 && j > 0 && j < 8) continue; // rim only
    const lx = -hw + (2 * hw * i) / 8, lz = -hl + (2 * hl * j) / 8;
    const r = G(lx, lz) - plane(lx, lz);
    minRes = Math.min(minRes, r); mean += r; n++;
  }
  mean /= n;
  const y = y0 + Math.max(minRes, mean - maxBury) - sink;
  const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-pitch, rot, roll, 'YXZ')), V(1, 1, 1));
  return { m, rot, x, z, y, pitch, roll, toWorld: (lx, ly, lz) => V(lx, ly, lz).applyMatrix4(m) };
}

const _UP = new THREE.Vector3(0, 1, 0);
// A flat board from a to c (world points): w wide across, t thick (thin side faces up when the board lies flat).
export function slab(b, a, c, w, t, color, spin = 0) {
  const y = c.clone().sub(a); const len = y.length(); y.normalize();
  const x = new THREE.Vector3().crossVectors(y, _UP);
  if (x.lengthSq() < 1e-6) x.set(1, 0, 0);
  x.normalize();
  if (spin) x.applyAxisAngle(y, spin);
  const zz = new THREE.Vector3().crossVectors(x, y);
  const m = new THREE.Matrix4().makeBasis(x, y, zz).setPosition(a.clone().add(c).multiplyScalar(0.5));
  b.box(w, len, t, m, color);
}

// A tapered round limb from a (radius r0) to c (radius r1), world points. color may be a function (see GeoBuilder).
export function limb(b, a, c, r0, r1, color, seg = 7) {
  const d = c.clone().sub(a); const len = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, false);
  const m = new THREE.Matrix4().compose(a.clone().add(c).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(_UP, d.normalize()), V(1, 1, 1));
  b.addGeometry(g, m, color);
  g.dispose();
}

// child frame inside a parent frame (position + extra yaw)
export function subFrame(f, lx, ly, lz, ry = 0) {
  const m = new THREE.Matrix4().compose(V(lx, ly, lz), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), V(1, 1, 1)).premultiply(f.m);
  return { m, rot: f.rot + ry, toWorld: (x, y, z) => V(x, y, z).applyMatrix4(m) };
}

// Log wall with openings. u runs along the wall from a to c. Openings: [{u0,u1,y0,y1}] (y relative to frame).
export function logWall(b, f, a, c, height, openings, { logR = 0.14, ext = 0.3, chink = true } = {}) {
  const dir = V(c.x - a.x, 0, c.z - a.z);
  const L = dir.length();
  dir.normalize();
  const step = logR * 1.85;
  const rows = Math.floor(height / step);
  const ry = Math.atan2(-dir.z, dir.x);
  for (let k = 0; k < rows; k++) {
    const y = a.y + logR + k * step;
    const cuts = openings.filter((o) => y + logR * 0.6 > o.y0 && y - logR * 0.6 < o.y1).sort((p, q) => p.u0 - q.u0);
    let u = -ext;
    const segs = [];
    for (const o of cuts) { if (o.u0 > u) segs.push([u, o.u0]); u = Math.max(u, o.u1); }
    if (u < L + ext) segs.push([u, L + ext]);
    const tone = (k * 7919) % 11;
    const col = (k % 2 ? PAL.log : PAL.log2).clone().multiplyScalar(0.88 + tone * 0.022);
    // A row cut by an opening but lying mostly below (or above) it keeps a shortened log under the sill
    // (or over the head), so there is no see-through gap between the last full log and the frame.
    for (const o of cuts) {
      const lo = y < o.y0 ? y - logR : y > o.y1 ? o.y1 : null;
      const hi = y < o.y0 ? o.y0 : y > o.y1 ? y + logR : null;
      if (lo === null || hi - lo < 0.005) continue;
      const cu0 = Math.max(o.u0, 0), cu1 = Math.min(o.u1, L), cu = (cu0 + cu1) / 2;
      if (cu1 - cu0 > 0.01) b.boxAt(cu1 - cu0, hi - lo, logR * 1.9, a.x + dir.x * cu, (lo + hi) / 2, a.z + dir.z * cu, col, ry, 0, 0, f.m);
    }
    for (const [u0, u1] of segs) {
      const p0 = V(a.x + dir.x * u0, y, a.z + dir.z * u0), p1 = V(a.x + dir.x * u1, y, a.z + dir.z * u1);
      b.beam(p0, p1, logR * 2, col, f.m, 8);
      // pale end grain caps where the log is cut at an opening
      for (const [uu, pp] of [[u0, p0], [u1, p1]]) {
        if (uu > 0.05 && uu < L - 0.05) b.cylAt(logR * 0.97, logR * 0.97, 0.012, 8, pp.x, pp.y, pp.z, PAL.logEnd, 0, ry, Math.PI / 2, f.m);
      }
      if (chink && k > 0) {
        const mid = (u0 + u1) / 2, len = Math.max(0.01, Math.min(u1, L) - Math.max(u0, 0));
        const cu = (Math.max(u0, 0) + Math.min(u1, L)) / 2;
        if (len > 0.02) b.boxAt(len, 0.032, logR * 2.2, a.x + dir.x * cu, y - step / 2, a.z + dir.z * cu, PAL.chink, ry, 0, 0, f.m);
        void mid;
      }
    }
  }
}

export function chair(b, f, x, y, z, ry, color = PAL.plank, dark = PAL.plankDark) {
  const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), V(1, 1, 1)).premultiply(f.m);
  b.boxAt(0.44, 0.05, 0.42, 0, 0.45, 0, color, 0, 0, 0, m);
  for (const [a, c] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]]) b.cylAt(0.022, 0.018, 0.45, 6, a, 0.225, c, dark, 0, 0, 0, m);
  for (const s of [-0.19, 0.19]) b.cylAt(0.02, 0.02, 0.52, 6, s, 0.72, -0.19, dark, 0, 0, 0, m);
  for (let i = 0; i < 3; i++) b.boxAt(0.36, 0.05, 0.025, 0, 0.6 + i * 0.13, -0.19, color, 0, 0, 0, m);
  b.boxAt(0.36, 0.02, 0.02, 0, 0.15, 0.18, dark, 0, 0, 0, m);
  b.boxAt(0.36, 0.02, 0.02, 0, 0.15, -0.18, dark, 0, 0, 0, m);
  return m;
}

// A sign board: a thin box whose front (and optionally back) face carries the painted text. The text is part of the
// board itself, so there is no second surface a hair away from it to z-fight and flicker.
export function signBoard(parent, texture, f, x, y, z, ry, w, h, opts = {}) {
  const face = new THREE.MeshLambertMaterial({ map: texture });
  const edge = new THREE.MeshLambertMaterial({ color: opts.edge || '#4a3020' });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, opts.d || 0.045), [edge, edge, edge, edge, face, opts.back ? face : edge]);
  m.position.copy(f.toWorld(x, y, z));
  m.rotation.set(opts.rx || 0, f.rot + ry, opts.rz || 0, 'YXZ');
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function texturedPlane(parent, texture, f, x, y, z, ry, w, h, opts = {}) {
  // planes sit on walls and boards: a depth offset keeps them in front of the surface behind instead of flickering
  const mat = new THREE.MeshLambertMaterial({ map: texture, side: opts.double ? THREE.DoubleSide : THREE.FrontSide, transparent: !!opts.transparent, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.copy(f.toWorld(x, y, z));
  m.rotation.set(opts.rx || 0, f.rot + ry, opts.rz || 0, 'YXZ');
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

// textured box (e.g. blanket, book) — texture on every face
export function texturedBox(parent, texture, f, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0, color) {
  const mat = new THREE.MeshLambertMaterial({ map: texture, color: color || 0xffffff });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.copy(f.toWorld(x, y, z));
  m.rotation.set(rx, f.rot + ry, rz, 'YXZ');
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}

// Weathering for the old structures, painted per pixel in world space so even a single big box face gets it: dark
// water / rust streaks running down vertical faces from their tops, a grime band near the ground (splash and damp),
// moss and lichen on faces that look up, and a broad mottle so no surface is one flat colour.
// baseY: the ground level of the site (world y) the grime band rises from.
export function weatheredMaterial({ baseY = 0, streak = 0.6, rust = 0.3, moss = 0.35, grime = 0.6, key = 'w' } = {}) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const u = { uWBase: { value: baseY }, uWParams: { value: new THREE.Vector4(streak, rust, moss, grime) } };
  mat.userData.weather = u;
  mat.customProgramCacheKey = () => 'weathered';
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uWBase; uniform vec4 uWParams;
        float wh(vec2 p){ p = fract(p*vec2(127.1,311.7)); p += dot(p,p+34.5); return fract(p.x*p.y); }
        float wnz(vec2 x){ vec2 i=floor(x); vec2 f=fract(x); f=f*f*(3.0-2.0*f);
          return mix(mix(wh(i),wh(i+vec2(1,0)),f.x),mix(wh(i+vec2(0,1)),wh(i+vec2(1,1)),f.x),f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        #ifdef USE_FOG
        {
          vec3 wp = vFogWorldPos;
          vec3 wn = normalize(cross(dFdx(wp), dFdy(wp)));
          if (dot(wn, cameraPosition - wp) < 0.0) wn = -wn;
          float vert = 1.0 - abs(wn.y);
          float along = dot(wp.xz, normalize(vec2(-wn.z, wn.x) + 1e-4)); // runs across the face
          // streaks: thin, irregular, longer from the top down
          float st = smoothstep(0.58, 0.9, wnz(vec2(along * 5.0, wp.y * 0.25)) * (0.6 + 0.6 * wnz(vec2(along * 1.3, wp.y * 0.9 + 4.0))));
          st *= vert * uWParams.x;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.55, 0.48) + vec3(0.07, 0.035, 0.01) * uWParams.y * 2.0, st);
          // grime band rising from the ground
          float low = 1.0 - smoothstep(0.0, 0.9 + 0.5 * wnz(vec2(along * 0.8, 1.0)), wp.y - uWBase);
          diffuseColor.rgb *= 1.0 - low * 0.32 * uWParams.w;
          // moss / lichen on faces that look up (and a little on the shady low parts)
          float up = smoothstep(0.45, 0.9, wn.y) + low * vert * 0.4;
          float mm = smoothstep(0.45, 0.8, wnz(wp.xz * 1.7 + wp.y * 0.6) * 0.7 + wnz(wp.xz * 6.0) * 0.3) * up * uWParams.z;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.34, 0.18) * (0.8 + 0.4 * wnz(wp.xz * 9.0)), mm * 0.75);
          // broad mottle
          diffuseColor.rgb *= 0.88 + 0.24 * wnz(wp.xz * 0.9 + wp.y * 0.5);
        }
        #endif`);
  };
  return mat;
}
