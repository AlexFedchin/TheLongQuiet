// Global atmosphere uniforms + a fog model injected into every three.js material.
import * as THREE from 'three';

export const ATMOS = {
  uSunDir: { value: new THREE.Vector3(0.3, 0.6, 0.3).normalize() },
  uLightDir: { value: new THREE.Vector3(0.3, 0.6, 0.3).normalize() }, // sun or moon, whichever lights the world
  uSunColor: { value: new THREE.Color(1, 0.9, 0.8) },
  uFogColor: { value: new THREE.Color(0.6, 0.7, 0.8) },
  uSunFogColor: { value: new THREE.Color(1.0, 0.8, 0.6) },
  uFogDensity: { value: 0.0016 },
  uFogFalloff: { value: 0.012 },
  uFogBase: { value: 0.0 },
  uHaze: { value: 0.00012 },
  uVolNear: { value: 110.0 },
  uCamWorld: { value: new THREE.Matrix4() },
  uTime: { value: 0 },
  uWind: { value: 0.5 },
  uWet: { value: 0 },
  uSkyTop: { value: new THREE.Color(0.2, 0.4, 0.8) },
  uSkyHorizon: { value: new THREE.Color(0.6, 0.7, 0.8) },
  uNight: { value: 0 },
  uLightning: { value: 0 },
  uTShadow: { value: null }, // terrain (mountain) shadow toward the sun/moon, see terrainShadow.js
  uTShadowOn: { value: 0 },
};
export const TSHADOW = { half: 700 }; // world area the terrain shadow texture covers (-half..half on x and z)

export const FOG_GLSL = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uFogColor;
uniform vec3 uSunFogColor;
uniform float uFogDensity;
uniform float uFogFalloff;
uniform float uFogBase;
uniform float uHaze;
uniform float uVolNear;
uniform float uLightning;
uniform float uWet;
uniform sampler2D uTShadow;
uniform float uTShadowOn;
float lqTerrainShadow(vec3 w) {
  vec2 uv = (w.xz + ${TSHADOW.half.toFixed(1)}) / ${(TSHADOW.half * 2).toFixed(1)};
  if (uTShadowOn < 0.5 || uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 1.0;
  return texture2D(uTShadow, uv).r;
}
vec3 lqApplyFog(vec3 col, vec3 wpos) {
  col *= 1.0 - uWet * 0.14; // rain-darkened surfaces
  vec3 ro = cameraPosition;
  vec3 rd = wpos - ro;
  float dist = length(rd);
  rd /= max(dist, 1e-4);
  float b = uFogFalloff;
  float c = uFogDensity * exp(-b * (ro.y - uFogBase));
  float fogAmt = c * dist;
  if (abs(rd.y) > 1e-4) fogAmt = c * (1.0 - exp(-b * rd.y * dist)) / (b * rd.y);
  fogAmt += uHaze * dist;
  float ext = 1.0 - exp(-max(fogAmt, 0.0));
  float sunAmt = pow(max(dot(rd, uSunDir), 0.0), 5.0);
  vec3 fogCol = mix(uFogColor, uSunFogColor, sunAmt * smoothstep(uVolNear * 0.6, uVolNear * 1.2, dist));
  fogCol += vec3(0.55, 0.6, 0.8) * uLightning * 0.3;
  return mix(col, fogCol, ext);
}
`;

let installed = false;
export function installAtmosphere() {
  if (installed) return;
  installed = true;
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = `#ifdef USE_FOG
  varying vec3 vFogWorldPos;
  uniform mat4 uCamWorld;
#endif`;
  C.fog_vertex = `#ifdef USE_FOG
  vFogWorldPos = (uCamWorld * mvPosition).xyz;
#endif`;
  C.fog_pars_fragment = `#ifdef USE_FOG
  varying vec3 vFogWorldPos;
  ${FOG_GLSL}
#endif`;
  // the sun/moon is also blocked by the mountains: scale the directional light by the terrain shadow
  C.lights_fragment_begin = C.lights_fragment_begin.replace(
    'getDirectionalLightInfo( directionalLight, directLight );',
    `getDirectionalLightInfo( directionalLight, directLight );
		#ifdef USE_FOG
		directLight.color *= lqTerrainShadow( vFogWorldPos );
		#endif`,
  );
  if (!C.lights_fragment_begin.includes('lqTerrainShadow')) console.warn('terrain shadow: lights chunk patch did not apply');
  C.fog_fragment = `#ifdef USE_FOG
  gl_FragColor.rgb = lqApplyFog(gl_FragColor.rgb, vFogWorldPos);
#endif`;
}

// Add atmosphere uniforms to a built-in material (chains existing onBeforeCompile).
export function patchMaterial(mat) {
  if (mat.userData.lqPatched) return mat;
  mat.userData.lqPatched = true;
  const prev = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey(); // capture before wrapping (defaults to the source of onBeforeCompile)
  mat.customProgramCacheKey = () => 'lq|' + key;
  mat.onBeforeCompile = (shader, renderer) => {
    Object.assign(shader.uniforms, ATMOS);
    if (prev) prev(shader, renderer);
  };
  mat.needsUpdate = true;
  return mat;
}

export function patchScene(root) {
  root.traverse((o) => {
    if (!o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) if (!m.isShaderMaterial) patchMaterial(m);
  });
}

// Uniforms needed by a ShaderMaterial that includes fog chunks.
export function fogUniforms() {
  return { ...THREE.UniformsLib.fog, ...ATMOS };
}
