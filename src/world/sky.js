import * as THREE from 'three';
import { ATMOS } from '../engine/atmosphere.js';

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`;

const FRAG = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uFogColor;
uniform vec3 uSunFogColor;
uniform vec3 uSunDisc;
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;
uniform float uSunVis;
uniform float uMoonVis;
uniform float uStars;
uniform float uCloudCover;
uniform float uTime;
uniform float uNight;
uniform float uLightning;
uniform float uStorm;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec2 x) {
  vec2 i = floor(x); vec2 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
  return s;
}
void main() {
  vec3 dir = normalize(vDir);
  float h = dir.y;
  float sd = dot(dir, uSunDir);
  vec3 horizon = mix(uFogColor, uSunFogColor, pow(max(sd, 0.0), 5.0));
  vec3 upper = mix(uSkyHorizon, uSkyTop, pow(clamp(h, 0.0, 1.0), 0.5));
  upper += uSunFogColor * pow(max(sd, 0.0), 3.0) * 0.25 * (1.0 - clamp(h * 1.5, 0.0, 1.0));
  vec3 col = mix(horizon, upper, smoothstep(-0.02, 0.28, h));
  // below horizon fade into the fog color
  col = mix(col, uFogColor * 0.85, smoothstep(0.0, -0.25, h));

  // sun glow + disc
  col += uSunDisc * (pow(max(sd, 0.0), 220.0) * 0.6 + pow(max(sd, 0.0), 24.0) * 0.12) * uSunVis;
  float disc = smoothstep(0.99955, 0.99975, sd);
  col += uSunDisc * disc * 22.0 * uSunVis * smoothstep(-0.03, 0.02, h);

  // stars
  if (uStars > 0.001 && h > 0.0) {
    vec3 p = dir * 320.0;
    vec3 cell = floor(p);
    float r = hash3(cell);
    if (r > 0.985) {
      vec3 c = cell + 0.5 + (vec3(hash3(cell + 3.1), hash3(cell + 7.7), hash3(cell + 1.3)) - 0.5) * 0.6;
      float d = length(p - c);
      float tw = 0.6 + 0.4 * sin(uTime * (2.0 + r * 6.0) + r * 50.0);
      float s = smoothstep(0.32, 0.0, d) * (r - 0.985) * 66.0 * tw;
      col += vec3(0.85, 0.9, 1.0) * s * uStars * smoothstep(0.0, 0.25, h) * 2.2 * (1.0 - uStorm);
    }
    // milky band
    float band = exp(-pow(dot(dir, normalize(vec3(0.3, 0.2, 1.0))) * 3.2, 2.0));
    col += vec3(0.25, 0.28, 0.4) * band * fbm(dir.xz * 6.0 + dir.y * 3.0) * 0.18 * uStars;
  }

  // moon
  float md = dot(dir, uMoonDir);
  float moon = smoothstep(0.99935, 0.9996, md);
  vec3 moonCol = vec3(0.92, 0.95, 1.0) * (0.8 + 0.2 * fbm(dir.xy * 400.0));
  col += (moonCol * moon * 3.0 * uMoonVis + vec3(0.3, 0.38, 0.55) * pow(max(md, 0.0), 300.0) * 0.4 * uMoonVis) * (1.0 - uStorm);

  // low sun: clouds take the sunset colour from below and stay lit a while after the sun is down (twilight)
  float lowSun = 1.0 - smoothstep(0.04, 0.38, uSunDir.y);
  float twi = smoothstep(-0.16, 0.0, uSunDir.y);
  float dusk = lowSun * twi * (1.0 - uNight); // uSunDir becomes the moon after dark: no sunset colour then
  // high cirrus: thin streaks in every weather, a few even on clear days
  if (h > 0.0) {
    vec2 cu = dir.xz / (h + 0.06) * 0.2 + vec2(uTime * 0.0025, uTime * 0.0008);
    float ci = fbm(vec2(cu.x * 0.55 + cu.y * 0.3, cu.y * 2.8 - cu.x * 0.4));
    float cirr = smoothstep(0.52, 0.78, ci) * smoothstep(0.03, 0.3, h) * (1.0 - uCloudCover * 0.6) * 0.42;
    vec3 cc = mix(uCloudLit, uSunFogColor * 1.25, dusk * 0.85) * (1.0 - uNight * 0.6);
    col = mix(col, cc, cirr);
  }
  // stylized clouds
  if (h > -0.02) {
    vec2 uv = dir.xz / (h + 0.11) * 0.55;
    uv += vec2(uTime * 0.004, uTime * 0.0015) * (1.0 + uStorm * 2.5); // storm clouds race
    float n = fbm(uv * 1.1);
    float n2 = fbm(uv * 3.3 + 4.0);
    float shape = n * 0.75 + n2 * 0.25;
    float cover = mix(0.7, 0.28, uCloudCover);
    float c = smoothstep(cover, cover + 0.16, shape);
    float edge = smoothstep(cover + 0.2, cover, shape) * c;
    vec3 lit = mix(uCloudShade, uCloudLit, clamp(0.35 + 0.65 * smoothstep(cover, cover + 0.35, n2 + (sd * 0.5 + 0.5) * 0.35), 0.0, 1.0));
    lit += uSunFogColor * pow(max(sd, 0.0), 6.0) * edge * 0.9 * uSunVis;
    // dusk: undersides glow orange-pink (more toward the sun), thick cores stay darker
    float thick = smoothstep(cover + 0.05, cover + 0.35, shape);
    lit = mix(lit, uSunFogColor * (0.9 + 0.5 * pow(max(sd, 0.0), 2.0)) + uCloudShade * 0.25, dusk * (0.75 - thick * 0.45));
    // a heavy ceiling is lumpy: dark bellies and paler seams instead of one flat grey
    lit *= mix(1.0, 0.5 + 0.75 * smoothstep(0.25, 0.85, n2 * 0.7 + n * 0.3), smoothstep(0.75, 1.0, uCloudCover));
    // a thunderstorm: one unbroken, low ceiling of heavy cells, dark bellies with paler rolls between them (at night
    // they read against the faint skyglow), lit from inside, cell by cell, when the lightning goes
    float cells = fbm(uv * 0.7 + vec2(uTime * 0.01, 0.0));
    float roll = smoothstep(0.3, 0.75, cells * 0.6 + n2 * 0.4);
    vec3 stormCol = mix(uCloudShade * 0.55, uCloudLit * 0.9, roll) * (1.0 - uNight * 0.55) + vec3(0.016, 0.018, 0.026) * uNight * (0.5 + roll);
    lit = mix(lit, stormCol, uStorm);
    c = mix(c, 1.0, uStorm * 0.95);
    lit += vec3(0.6, 0.65, 0.85) * uLightning * (2.0 + uStorm * 2.5 * smoothstep(0.35, 0.8, cells));
    float fade = smoothstep(-0.01, 0.18, h);
    col = mix(col, lit, c * fade * mix(0.92, 1.0, uStorm));
  }
  col += vec3(0.4, 0.45, 0.6) * uLightning * 0.5;
  gl_FragColor = vec4(col, 1.0);
}
`;

export function createSky() {
  const uniforms = {
    uSunDir: ATMOS.uSunDir,
    uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
    uSkyTop: ATMOS.uSkyTop,
    uSkyHorizon: ATMOS.uSkyHorizon,
    uFogColor: ATMOS.uFogColor,
    uSunFogColor: ATMOS.uSunFogColor,
    uSunDisc: { value: new THREE.Color(1, 0.9, 0.7) },
    uCloudLit: { value: new THREE.Color(1, 1, 1) },
    uCloudShade: { value: new THREE.Color(0.6, 0.65, 0.75) },
    uSunVis: { value: 1 },
    uMoonVis: { value: 0 },
    uStars: { value: 0 },
    uCloudCover: { value: 0.3 },
    uTime: ATMOS.uTime,
    uNight: ATMOS.uNight,
    uLightning: ATMOS.uLightning,
    uStorm: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, uniforms, side: THREE.BackSide, depthWrite: false, depthTest: true,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  mesh.userData.noPatch = true;
  return { mesh, uniforms };
}
