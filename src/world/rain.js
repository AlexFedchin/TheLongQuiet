// Rain: wind-slanted streak billboards in two depth layers, ground splashes and lightning bolts.
import * as THREE from 'three';
import { ATMOS } from '../engine/atmosphere.js';
import { GRID } from './layout.js';

const TERRAIN_GLSL = /* glsl */ `
uniform sampler2D tH;
float terrainH(vec2 xz) {
  vec2 f = (xz + ${GRID.half.toFixed(1)}) / ${GRID.cell.toFixed(1)};
  ivec2 i = ivec2(floor(f));
  vec2 t = fract(f);
  float a = texelFetch(tH, i, 0).r, b = texelFetch(tH, i + ivec2(1, 0), 0).r;
  float c = texelFetch(tH, i + ivec2(0, 1), 0).r, d = texelFetch(tH, i + ivec2(1, 1), 0).r;
  return mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
}
float rh(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
`;

function streakLayer({ count, box, len, width, speed, alpha, name, nearFade = 1.2 }) {
  const quad = new THREE.PlaneGeometry(1, 1);
  quad.translate(0, -0.5, 0); // top of the streak at the drop position
  const g = new THREE.InstancedBufferGeometry();
  g.index = quad.index;
  g.setAttribute('position', quad.attributes.position);
  g.setAttribute('uv', quad.attributes.uv);
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) seeds.set([Math.random() * box.x, Math.random() * box.y, Math.random() * box.z, Math.random()], i * 4);
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  g.instanceCount = count;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: {
      uCam: { value: new THREE.Vector3() }, uTime: ATMOS.uTime, uBox: { value: box }, uAmt: { value: 0 }, uWind: { value: new THREE.Vector2(2, 1) },
      uFog: ATMOS.uFogColor, uSky: ATMOS.uSkyHorizon, uFlash: ATMOS.uLightning, uLen: { value: len }, uWidth: { value: width }, uSpeed: { value: speed }, uAlpha: { value: alpha }, uNear: { value: nearFade },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform vec3 uCam; uniform float uTime; uniform vec3 uBox; uniform vec2 uWind; uniform float uLen; uniform float uWidth; uniform float uSpeed; uniform float uAmt; uniform float uNear;
      varying vec2 vUv; varying float vFade;
      void main() {
        float sp = uSpeed * (0.85 + aSeed.w * 0.3);
        vec3 vel = vec3(uWind.x, -sp, uWind.y);
        vec3 p = aSeed.xyz + vel * uTime;
        // wrap the drop *center* around the camera (whole streak moves together)
        vec3 c = uCam + mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5;
        vec3 dir = normalize(vel);
        vec3 toCam = normalize(cameraPosition - c);
        vec3 side = normalize(cross(dir, toCam));
        float L = uLen * (0.7 + aSeed.w * 0.6);
        vec3 w = c + side * position.x * uWidth - dir * position.y * L;
        float d = length(c - cameraPosition);
        vFade = smoothstep(uNear, uNear * 2.5, d) * (1.0 - smoothstep(uBox.x * 0.38, uBox.x * 0.5, d)) * step(aSeed.w, uAmt * 1.05);
        vUv = uv;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAlpha; uniform vec3 uFog; uniform vec3 uSky; uniform float uFlash; uniform float uAmt;
      varying vec2 vUv; varying float vFade;
      void main() {
        float across = 1.0 - abs(vUv.x * 2.0 - 1.0);
        float along = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.6, 1.0, vUv.y));
        float a = across * along * vFade * uAlpha;
        float lum = dot(mix(uFog, uSky, 0.5), vec3(0.3, 0.59, 0.11));
        vec3 col = vec3(0.8, 0.84, 0.92) * (lum * 1.25 + 0.04) + vec3(0.6, 0.65, 0.8) * uFlash;
        gl_FragColor = vec4(col, a);
      }`,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.name = name;
  mesh.renderOrder = 5;
  return { mesh, mat };
}

export function createRain(group, hTex) {
  const near = streakLayer({ count: 12000, box: new THREE.Vector3(28, 18, 28), len: 0.7, width: 0.008, speed: 11, alpha: 0.42, name: 'rainNear', nearFade: 1.6 });
  const far = streakLayer({ count: 7000, box: new THREE.Vector3(90, 40, 90), len: 2.6, width: 0.05, speed: 13, alpha: 0.24, name: 'rainFar', nearFade: 9 });
  group.add(near.mesh, far.mesh);

  // splashes: tiny expanding rings on the ground around the player
  const SN = 1100;
  const sg = new THREE.InstancedBufferGeometry();
  const ring = new THREE.PlaneGeometry(1, 1);
  ring.rotateX(-Math.PI / 2);
  sg.index = ring.index;
  sg.setAttribute('position', ring.attributes.position);
  sg.setAttribute('uv', ring.attributes.uv);
  const ss = new Float32Array(SN);
  for (let i = 0; i < SN; i++) ss[i] = Math.random() * 1000;
  sg.setAttribute('aSeed', new THREE.InstancedBufferAttribute(ss, 1));
  sg.instanceCount = SN;
  const splashMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { tH: { value: hTex }, uCam: { value: new THREE.Vector3() }, uTime: ATMOS.uTime, uAmt: { value: 0 }, uFog: ATMOS.uFogColor, uIndoorY: { value: -999 } },
    vertexShader: /* glsl */ `
      ${TERRAIN_GLSL}
      attribute float aSeed; uniform vec3 uCam; uniform float uTime; uniform float uAmt;
      varying vec2 vUv; varying float vAge; varying float vOn;
      void main() {
        float rate = 2.2;
        float slot = floor(uTime * rate + aSeed);
        float age = fract(uTime * rate + aSeed);
        // each splash lands at a fixed spot in the world (a 28 m tile wrapped around the camera, the seam out in the
        // faded edge), so it stays on the ground while he walks instead of travelling with him
        vec2 p = vec2(rh(slot * 1.31 + aSeed), rh(slot * 2.17 + aSeed * 0.7)) * 28.0;
        vec2 xz = uCam.xz + mod(p - uCam.xz + 14.0, 28.0) - 14.0;
        float r = length(xz - uCam.xz);
        float y = terrainH(xz) + 0.03;
        float size = 0.05 + age * 0.22;
        vec3 w = vec3(xz.x, y, xz.y) + position * size;
        vAge = age; vUv = uv;
        vOn = step(rh(slot + aSeed * 3.1), uAmt) * smoothstep(14.0, 8.0, r);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uFog; varying vec2 vUv; varying float vAge; varying float vOn;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float ringA = smoothstep(0.75, 0.9, d) * smoothstep(1.0, 0.92, d);
        float dot0 = smoothstep(0.35, 0.0, d) * step(vAge, 0.18);
        float a = (ringA * (1.0 - vAge) * 0.28 + dot0 * 0.35) * vOn;
        gl_FragColor = vec4(uFog * 1.25 + vec3(0.1), a);
      }`,
  });
  const splashes = new THREE.Mesh(sg, splashMat);
  splashes.frustumCulled = false;
  splashes.renderOrder = 4;
  group.add(splashes);

  // lightning bolt (rebuilt every strike)
  const boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 6.5, 9), transparent: true, opacity: 1, depthWrite: false, fog: false });
  let bolt = null;
  let boltT = 0;
  const makeBolt = (camPos) => {
    if (bolt) { group.remove(bolt); bolt.geometry.dispose(); }
    const ang = Math.random() * Math.PI * 2, dist = 500 + Math.random() * 700;
    const base = new THREE.Vector3(camPos.x + Math.cos(ang) * dist, camPos.y - 40, camPos.z + Math.sin(ang) * dist);
    const pts = [];
    let p = base.clone().add(new THREE.Vector3(0, 420, 0));
    pts.push(p.clone());
    while (p.y > base.y) {
      p = p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 50, -20 - Math.random() * 30, (Math.random() - 0.5) * 50));
      pts.push(p.clone());
    }
    const geos = [];
    const addSeg = (a, b, w) => {
      const dir = b.clone().sub(a); const len = dir.length();
      const g = new THREE.CylinderGeometry(w, w, len, 4, 1, true);
      g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()), new THREE.Vector3(1, 1, 1)));
      geos.push(g);
    };
    for (let i = 0; i < pts.length - 1; i++) {
      addSeg(pts[i], pts[i + 1], 1.6);
      if (Math.random() < 0.25) { // branch
        let q = pts[i].clone();
        for (let k = 0; k < 3; k++) { const n = q.clone().add(new THREE.Vector3((Math.random() - 0.5) * 60, -15 - Math.random() * 20, (Math.random() - 0.5) * 60)); addSeg(q, n, 0.8); q = n; }
      }
    }
    // merge
    const flat = geos.map((g) => (g.index ? g.toNonIndexed() : g));
    let total = 0; for (const g of flat) total += g.attributes.position.array.length;
    const pos = new Float32Array(total); let o = 0;
    for (const g of flat) { pos.set(g.attributes.position.array, o); o += g.attributes.position.array.length; g.dispose(); }
    for (const g of geos) g.dispose();
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, o), 3));
    bolt = new THREE.Mesh(merged, boltMat);
    bolt.frustumCulled = false;
    group.add(bolt);
    boltT = 0.35;
  };

  let lastFlash = 0;
  return {
    meshes: [near.mesh, far.mesh, splashes], near, far,
    update(t, camPos, amt, wind, opts = {}) {
      const w = new THREE.Vector2(1.2 + wind * 3.2, 0.6 + wind * 1.4);
      for (const L of [near, far]) {
        L.mat.uniforms.uCam.value.copy(camPos);
        L.mat.uniforms.uAmt.value = amt;
        L.mat.uniforms.uWind.value.copy(w);
        L.mesh.visible = amt > 0.02;
      }
      splashMat.uniforms.uCam.value.copy(camPos);
      splashMat.uniforms.uAmt.value = amt * (opts.splash ?? 1);
      splashes.visible = amt > 0.05;
      const flash = ATMOS.uLightning.value;
      if (flash > 0.8 && lastFlash <= 0.8 && amt > 0.3) makeBolt(camPos);
      lastFlash = flash;
      if (bolt) {
        boltT -= 1 / 60;
        bolt.visible = boltT > 0 && (boltT > 0.25 || (boltT > 0.1 && boltT < 0.17));
        boltMat.opacity = Math.max(0, Math.min(1, boltT * 4));
      }
    },
  };
}
