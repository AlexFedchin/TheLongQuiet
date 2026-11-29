// Atmospheric particles: rain, sunlit dust motes, fireflies, distant birds.
import * as THREE from 'three';
import { ATMOS } from '../engine/atmosphere.js';
import { MEADOWS, heightAt } from './layout.js';
import { makeRng as makeRngProxy } from './noise.js';

export function createFX(scene) {
  const group = new THREE.Group();
  scene.add(group);

  // ---------------------------------------------------------- rain
  const RN = 7000, box = new THREE.Vector3(44, 28, 44);
  const rp = new Float32Array(RN * 2 * 3);
  const rr = new Float32Array(RN * 2);
  for (let i = 0; i < RN; i++) {
    const x = Math.random() * box.x, y = Math.random() * box.y, z = Math.random() * box.z;
    rp.set([x, y, z, x, y, z], i * 6);
    rr[i * 2] = 0; rr[i * 2 + 1] = 1;
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  rg.setAttribute('aEnd', new THREE.BufferAttribute(rr, 1));
  const rainMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uCam: { value: new THREE.Vector3() }, uTime: ATMOS.uTime, uBox: { value: box }, uAmt: { value: 0 }, uFog: ATMOS.uFogColor, uFlash: ATMOS.uLightning },
    vertexShader: /* glsl */ `
      attribute float aEnd; uniform vec3 uCam; uniform float uTime; uniform vec3 uBox; varying float vA;
      void main() {
        vec3 p = position;
        p.y = mod(p.y - uTime * 16.0, uBox.y);
        p.x += aEnd * 0.12; p.y += aEnd * 0.75;
        vec3 w = uCam + mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5;
        w.y = uCam.y - uBox.y * 0.5 + p.y;
        vA = aEnd;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAmt; uniform vec3 uFog; uniform float uFlash; varying float vA;
      void main() { gl_FragColor = vec4(uFog * 1.6 + vec3(0.25) + uFlash, 0.22 * uAmt * (0.4 + vA * 0.6)); }`,
  });
  const rain = new THREE.LineSegments(rg, rainMat);
  rain.frustumCulled = false;
  group.add(rain);

  // ---------------------------------------------------------- dust motes (lit by the shadow map)
  const DN = 2200, dbox = new THREE.Vector3(26, 12, 26);
  const dp = new Float32Array(DN * 3);
  for (let i = 0; i < DN; i++) dp.set([Math.random() * dbox.x, Math.random() * dbox.y, Math.random() * dbox.z], i * 3);
  const dg = new THREE.BufferGeometry();
  dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dustMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uCam: { value: new THREE.Vector3() }, uTime: ATMOS.uTime, uBox: { value: dbox }, uSun: ATMOS.uSunColor,
      tShadow: { value: null }, uShadowMatrix: { value: new THREE.Matrix4() }, uHas: { value: 0 }, uAmt: { value: 1 },
    },
    vertexShader: /* glsl */ `
      precision highp sampler2DShadow;
      uniform vec3 uCam; uniform float uTime; uniform vec3 uBox; uniform sampler2DShadow tShadow; uniform mat4 uShadowMatrix; uniform float uHas;
      varying float vLit; varying float vFade;
      void main() {
        vec3 p = position;
        p += vec3(sin(uTime * 0.13 + p.y) * 1.5, sin(uTime * 0.09 + p.x) * 0.8 + uTime * 0.05, cos(uTime * 0.11 + p.z) * 1.5);
        vec3 w = uCam + mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5;
        float lit = 1.0;
        if (uHas > 0.5) {
          vec4 sc = uShadowMatrix * vec4(w, 1.0);
          vec3 c = sc.xyz / sc.w;
          if (c.x > 0.0 && c.x < 1.0 && c.y > 0.0 && c.y < 1.0) lit = texture(tShadow, vec3(c.xy, c.z - 0.001));
        }
        vLit = lit;
        vec4 mv = viewMatrix * vec4(w, 1.0);
        vFade = smoothstep(13.0, 4.0, length(mv.xyz)) * smoothstep(0.3, 1.5, length(mv.xyz));
        gl_PointSize = 2.0 + 30.0 / max(1.0, -mv.z) ;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun; uniform float uAmt; varying float vLit; varying float vFade;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        gl_FragColor = vec4(uSun * 0.035 * a * vLit * vFade * uAmt, 1.0);
      }`,
  });
  const dust = new THREE.Points(dg, dustMat);
  dust.frustumCulled = false;
  group.add(dust);

  // ---------------------------------------------------------- fireflies
  const FN = 900;
  const fp = new Float32Array(FN * 3), fs = new Float32Array(FN);
  const rng = makeRngProxy(77);
  for (let i = 0; i < FN; i++) {
    const m = MEADOWS[i % MEADOWS.length];
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * m.r * 1.1;
    const x = m.x + Math.cos(a) * r, z = m.z + Math.sin(a) * r;
    fp.set([x, heightAt(x, z) + 0.4 + rng() * 2.2, z], i * 3);
    fs[i] = rng() * 100;
  }
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
  fg.setAttribute('aSeed', new THREE.BufferAttribute(fs, 1));
  const ffMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: ATMOS.uTime, uAmt: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float aSeed; uniform float uTime; varying float vB;
      void main() {
        vec3 p = position + vec3(sin(uTime * 0.4 + aSeed) * 1.2, sin(uTime * 0.7 + aSeed * 1.3) * 0.4, cos(uTime * 0.35 + aSeed) * 1.2);
        vB = pow(max(0.0, sin(uTime * (0.8 + fract(aSeed) * 0.9) + aSeed)), 6.0);
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(90.0 / -mv.z, 1.5, 12.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAmt; varying float vB;
      void main() { float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vec3(1.2, 1.6, 0.5) * a * vB * uAmt * 2.0, 1.0); }`,
  });
  const fireflies = new THREE.Points(fg, ffMat);
  fireflies.frustumCulled = false;
  group.add(fireflies);

  // ---------------------------------------------------------- birds
  const birdGeo = new THREE.BufferGeometry();
  birdGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.3, -0.9, 0, 0.1, 0, 0, 0.2, 0, 0, -0.3, 0, 0, 0.2, 0.9, 0, 0.1], 3));
  birdGeo.setAttribute('aWing', new THREE.Float32BufferAttribute([0, 1, 0, 0, 0, 1], 1));
  const birdMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uTime: ATMOS.uTime, uCol: { value: new THREE.Color(0.05, 0.05, 0.06) } },
    vertexShader: /* glsl */ `attribute float aWing; uniform float uTime;
      void main() { vec3 p = position; float ph = float(gl_InstanceID) * 1.7;
        p.y += aWing * sin(uTime * 9.0 + ph) * 0.6;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0); }`,
    fragmentShader: /* glsl */ `uniform vec3 uCol; void main() { gl_FragColor = vec4(uCol, 1.0); }`,
  });
  const flocks = [];
  for (let f = 0; f < 4; f++) {
    const n = 5 + f * 2;
    const im = new THREE.InstancedMesh(birdGeo, birdMat, n);
    im.frustumCulled = false;
    group.add(im);
    flocks.push({ im, n, cx: (rng() - 0.5) * 700, cz: (rng() - 0.5) * 700, r: 150 + rng() * 200, h: 70 + rng() * 60, speed: 0.03 + rng() * 0.03, ph: rng() * 6.28 });
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(2, 2, 2);

  return {
    group,
    update(t, camPos, { rainAmt, daylight, night, light, wind }) {
      rainMat.uniforms.uCam.value.copy(camPos);
      rainMat.uniforms.uAmt.value = rainAmt;
      rain.visible = rainAmt > 0.02;
      dustMat.uniforms.uCam.value.copy(camPos);
      const sm = light && light.castShadow && light.shadow.map ? light.shadow.map.depthTexture : null;
      dustMat.uniforms.tShadow.value = sm;
      dustMat.uniforms.uHas.value = sm ? 1 : 0;
      if (light) dustMat.uniforms.uShadowMatrix.value.copy(light.shadow.matrix);
      dustMat.uniforms.uAmt.value = daylight * (1 - rainAmt);
      dust.visible = !!sm && daylight > 0.05;
      ffMat.uniforms.uAmt.value = night * (1 - rainAmt) * (wind < 0.8 ? 1 : 0);
      fireflies.visible = night > 0.05;
      for (const fl of flocks) {
        fl.im.visible = daylight > 0.3 && rainAmt < 0.3;
        if (!fl.im.visible) continue;
        const a = t * fl.speed + fl.ph;
        for (let i = 0; i < fl.n; i++) {
          const off = i * 0.012;
          const row = Math.floor((i + 1) / 2) * (i % 2 ? 1 : -1);
          v.set(fl.cx + Math.cos(a - off) * fl.r + row * 1.5, fl.h + Math.sin(t * 0.5 + i) * 0.8, fl.cz + Math.sin(a - off) * fl.r);
          q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + Math.PI);
          m4.compose(v, q, s);
          fl.im.setMatrixAt(i, m4);
        }
        fl.im.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
