// Rendering pipeline: HDR scene -> raymarched volumetric light (shadow-mapped) -> bloom -> grade/tonemap.
import * as THREE from 'three';
import { ATMOS, TSHADOW } from './atmosphere.js';

const FS_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const VOL_FRAG = /* glsl */ `
precision highp float;
precision highp sampler2DShadow;
varying vec2 vUv;
uniform sampler2D tDepth;
uniform sampler2DShadow tShadow;
uniform mat4 uShadowMatrix;
uniform mat4 uProjInv;
uniform mat4 uViewInv;
uniform vec3 uCamPos;
uniform vec3 uLightDir;
uniform vec3 uLightColor;
uniform float uDensity;
uniform float uFalloff;
uniform float uBase;
uniform float uMaxDist;
uniform float uFrame;
uniform float uTime;
uniform float uHasShadow;
uniform vec2 uRes;
uniform sampler2D uTShadow;
uniform float uTShadowOn;
uniform float uSunOn;
// flashlight beam: position, direction, cone (cos outer, cos inner), range, colour*density, its shadow map
uniform float uSpotOn;
uniform vec3 uSpotPos;
uniform vec3 uSpotDir;
uniform vec2 uSpotCone;
uniform float uSpotRange;
uniform vec3 uSpotColor;
uniform sampler2DShadow tSpotShadow;
uniform mat4 uSpotShadowMatrix;
#ifndef STEPS
#define STEPS 32
#endif
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
void main() {
  float d = texture2D(tDepth, vUv).x;
  vec4 clip = vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  vec4 vp = uProjInv * clip; vp /= vp.w;
  vec3 wp = (uViewInv * vp).xyz;
  vec3 rd = wp - uCamPos;
  float dist = length(rd);
  rd /= dist;
  float maxD = min(dist, uMaxDist);
  float stepL = maxD / float(STEPS);
  float t = stepL * ign(gl_FragCoord.xy + uFrame * 5.588238);
  float acc = 0.0;
  if (uSunOn > 0.5) for (int i = 0; i < STEPS; i++) {
    vec3 p = uCamPos + rd * t;
    float lit = 1.0;
    if (uHasShadow > 0.5) {
      vec4 sc = uShadowMatrix * vec4(p, 1.0);
      vec3 c = sc.xyz / sc.w;
      if (c.x > 0.0 && c.x < 1.0 && c.y > 0.0 && c.y < 1.0 && c.z < 1.0) lit = texture(tShadow, vec3(c.xy, c.z - 0.0008));
    }
    if (uTShadowOn > 0.5) lit *= texture2D(uTShadow, clamp((p.xz + ${TSHADOW.half.toFixed(1)}) / ${(TSHADOW.half * 2).toFixed(1)}, 0.0, 1.0)).r;
    float dens = exp(-uFalloff * max(p.y - uBase, -20.0));
    dens *= 0.65 + 0.7 * vnoise(p * 0.06 + vec3(uTime * 0.15, 0.0, uTime * 0.08));
    acc += lit * dens * stepL;
    t += stepL;
  }
  float cosT = dot(rd, uLightDir);
  float g = 0.62;
  float hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cosT, 1.5);
  float phase = 0.08 + hg * 0.12;
  vec3 col = uLightColor * acc * uDensity * phase;
  if (uSpotOn > 0.5) {
    // the flashlight's cone in the air: a short, finer march, shadowed by its own map (trunks and timbers cut dark wedges)
    float sMax = min(dist, uSpotRange);
    float sStep = sMax / 20.0;
    float st = sStep * ign(gl_FragCoord.yx + uFrame * 3.17);
    float sAcc = 0.0;
    for (int i = 0; i < 20; i++) {
      vec3 p = uCamPos + rd * st;
      vec3 L = p - uSpotPos;
      float d = length(L);
      float cone = smoothstep(uSpotCone.x, uSpotCone.y, dot(L / max(d, 1e-3), uSpotDir));
      if (cone > 0.0) {
        vec4 sc = uSpotShadowMatrix * vec4(p, 1.0);
        vec3 c = sc.xyz / sc.w;
        float lit = (c.x > 0.0 && c.x < 1.0 && c.y > 0.0 && c.y < 1.0 && c.z < 1.0) ? texture(tSpotShadow, vec3(c.xy, c.z - 0.0015)) : 1.0;
        // the air right at the lens would fill the whole view: the beam reads from a couple of metres out
        float att = pow(clamp(1.0 - d / uSpotRange, 0.0, 1.0), 2.0) / (1.0 + d * d * 0.04) * smoothstep(1.0, 6.0, d);
        float n = 0.6 + 0.8 * vnoise(p * 0.7 + vec3(0.0, uTime * 0.25, uTime * 0.1));
        sAcc += cone * lit * att * n * sStep;
      }
      st += sStep;
    }
    col += uSpotColor * sAcc;
  }
  gl_FragColor = vec4(col, 1.0);
}
`;

// Scalable ambient obscurance (McGuire et al.), half resolution, from the depth buffer alone: positions are rebuilt from
// depth, the normal from neighbouring texels. Contact darkening where things meet: chair legs on the floor, trunks in
// the grass, room corners, the porch underside. Faded out with distance (the far landscape keeps its painted look).
const AO_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDepth;
uniform mat4 uProj;
uniform mat4 uProjInv;
uniform vec2 uRes;
uniform float uRadius;
uniform float uIntensity;
uniform float uFrame;
vec3 viewPos(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  vec4 v = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  return v.xyz / v.w;
}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  float d0 = texture2D(tDepth, vUv).x;
  if (d0 >= 0.99999) { gl_FragColor = vec4(1.0); return; }
  vec3 P = viewPos(vUv);
  float fade = smoothstep(80.0, 35.0, -P.z);
  if (fade <= 0.0) { gl_FragColor = vec4(1.0); return; }
  vec2 px = vec2(1.0 / uRes.x, 0.0), py = vec2(0.0, 1.0 / uRes.y);
  vec3 dxa = viewPos(vUv + px) - P, dxb = P - viewPos(vUv - px);
  vec3 dya = viewPos(vUv + py) - P, dyb = P - viewPos(vUv - py);
  vec3 dx = abs(dxa.z) < abs(dxb.z) ? dxa : dxb, dy = abs(dya.z) < abs(dyb.z) ? dya : dyb;
  vec3 N = normalize(cross(dx, dy));
  float r = uRadius * min(1.0, 0.35 + -P.z * 0.08); // tighter right under the eye
  float rPx = r * uProj[1][1] / -P.z * 0.5 * uRes.y;
  rPx = min(rPx, 48.0);
  if (rPx < 1.0) { gl_FragColor = vec4(1.0); return; }
  float rnd = ign(gl_FragCoord.xy + uFrame * 7.13) * 6.2831853;
  float r2 = r * r, sum = 0.0;
  const int N_S = 12;
  for (int i = 0; i < N_S; i++) {
    float a = (float(i) + 0.5) / float(N_S);
    float ang = a * 6.2831853 * 3.0 + rnd;
    vec2 off = vec2(cos(ang), sin(ang)) * a * rPx / uRes;
    vec3 v = viewPos(vUv + off) - P;
    float vv = dot(v, v), vn = dot(v, N);
    float f = max(r2 - vv, 0.0);
    sum += f * f * f * max((vn - 0.02 * -P.z * 0.05 - 0.01) / (0.01 + vv), 0.0);
  }
  float ao = max(0.0, 1.0 - sum * uIntensity / (r2 * r2 * r2) * (5.0 / float(N_S)));
  gl_FragColor = vec4(vec3(mix(1.0, ao, fade)), 1.0);
}
`;

const BLUR_FRAG = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tInput;
uniform vec2 uDir;
void main() {
  vec3 c = texture2D(tInput, vUv).rgb * 0.227027;
  c += texture2D(tInput, vUv + uDir * 1.3846153).rgb * 0.3162162;
  c += texture2D(tInput, vUv - uDir * 1.3846153).rgb * 0.3162162;
  c += texture2D(tInput, vUv + uDir * 3.2307692).rgb * 0.0702702;
  c += texture2D(tInput, vUv - uDir * 3.2307692).rgb * 0.0702702;
  gl_FragColor = vec4(c, 1.0);
}
`;

// Bilateral blur for the half-res volumetric light: taps across a depth edge are dropped, so the bright air behind a
// roof or a trunk does not smear over it (that smear read as a soft "depth of field" halo around everything at night).
const LINEAR_DEPTH = /* glsl */ `
uniform vec2 uNearFar;
float linDepth(float d) { float z = d * 2.0 - 1.0; return 2.0 * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x)); }
`;
const VOL_BLUR_FRAG = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tInput;
uniform sampler2D tDepth;
uniform vec2 uDir;
${LINEAR_DEPTH}
void main() {
  float d0 = linDepth(texture2D(tDepth, vUv).x);
  vec3 c = texture2D(tInput, vUv).rgb * 0.227027;
  float wsum = 0.227027;
  for (int i = 0; i < 4; i++) {
    float o = i < 2 ? 1.3846153 : 3.2307692;
    float s = (i % 2 == 0) ? 1.0 : -1.0;
    float gw = i < 2 ? 0.3162162 : 0.0702702;
    vec2 uv = vUv + uDir * o * s;
    float di = linDepth(texture2D(tDepth, uv).x);
    float w = gw * exp(-abs(di - d0) / (0.03 * d0 + 0.05));
    c += texture2D(tInput, uv).rgb * w;
    wsum += w;
  }
  gl_FragColor = vec4(c / wsum, 1.0);
}
`;

const BRIGHT_FRAG = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tInput;
uniform float uThreshold;
uniform vec2 uTexel;
void main() {
  vec3 c = vec3(0.0);
  c += texture2D(tInput, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
  c += texture2D(tInput, vUv + uTexel * vec2( 1.0, -1.0)).rgb;
  c += texture2D(tInput, vUv + uTexel * vec2(-1.0,  1.0)).rgb;
  c += texture2D(tInput, vUv + uTexel * vec2( 1.0,  1.0)).rgb;
  c *= 0.25;
  float l = max(max(c.r, c.g), c.b);
  float k = max(l - uThreshold, 0.0) / max(l, 1e-4);
  gl_FragColor = vec4(min(c * k, vec3(40.0)), 1.0);
}
`;

const FINAL_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tScene;
uniform sampler2D tVol;
uniform sampler2D tBloomA;
uniform sampler2D tBloomB;
uniform float uExposure;
uniform float uBloom;
uniform float uTime;
uniform float uFade;
uniform float uVignette;
uniform float uGrain;
uniform float uSaturation;
uniform float uContrast;
uniform vec3 uShadowTint;
uniform vec3 uHighTint;
uniform float uFlash;
uniform float uBlur;
uniform float uDesat;
uniform float uLids;
uniform sampler2D tDepth;
uniform vec2 uVolRes;
uniform sampler2D tAO;
uniform float uAO;
${LINEAR_DEPTH}
// joint bilateral upsample of the half-res volumetric light, guided by the full-res depth
vec3 volUpsample() {
  float d0 = linDepth(texture2D(tDepth, vUv).x);
  vec2 st = vUv * uVolRes - 0.5;
  vec2 i0 = floor(st), fr = st - i0;
  vec3 acc = vec3(0.0); float wsum = 0.0;
  for (int k = 0; k < 4; k++) {
    vec2 o = vec2(float(k % 2), float(k / 2));
    vec2 uv = (i0 + o + 0.5) / uVolRes;
    float bw = (o.x > 0.5 ? fr.x : 1.0 - fr.x) * (o.y > 0.5 ? fr.y : 1.0 - fr.y);
    float di = linDepth(texture2D(tDepth, uv).x);
    float w = bw * exp(-abs(di - d0) / (0.02 * d0 + 0.05)) + bw * 1e-4;
    acc += texture2D(tVol, uv).rgb * w; wsum += w;
  }
  return acc / max(wsum, 1e-6);
}
vec3 aces(vec3 x) {
  const float a = 2.51; const float b = 0.03; const float c = 2.43; const float d = 0.59; const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}
vec3 toSRGB(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 col = texture2D(tScene, vUv).rgb;
  if (uBlur > 0.0) {
    vec3 b = texture2D(tBloomA, vUv).rgb * 0.0;
    vec3 s = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398;
      s += texture2D(tScene, vUv + vec2(cos(a), sin(a)) * 0.004 * uBlur).rgb;
    }
    col = mix(col, s / 8.0, clamp(uBlur, 0.0, 1.0)) + b;
  }
  if (uAO > 0.0) {
    // obscurance darkens mostly the ambient part: brightly sunlit surfaces keep most of their light
    float ao = texture2D(tAO, vUv).r;
    float lum = dot(col, vec3(0.299, 0.587, 0.114));
    col *= mix(1.0, mix(ao, 1.0, smoothstep(0.35, 2.2, lum) * 0.65), uAO);
  }
  col += volUpsample();
  vec3 bloom = texture2D(tBloomA, vUv).rgb * 0.6 + texture2D(tBloomB, vUv).rgb * 0.8;
  col += bloom * uBloom;
  col *= uExposure;
  col += vec3(0.7, 0.75, 0.9) * uFlash;
  col = aces(col);
  col = toSRGB(col);
  // grade
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(l), col, uSaturation * (1.0 - uDesat));
  col = (col - 0.5) * uContrast + 0.5;
  col += uShadowTint * (1.0 - smoothstep(0.0, 0.55, l)) * 0.6;
  col *= mix(vec3(1.0), uHighTint, smoothstep(0.4, 1.0, l));
  // eyelids (falling asleep / waking): dark closing in from top and bottom along a gentle curve
  if (uLids > 0.0) {
    float o = 1.0 - uLids;
    float ed = abs(vUv.y - 0.5) * 2.0 + pow(abs(vUv.x - 0.5) * 1.3, 2.0) * 0.6;
    col *= 1.0 - smoothstep(o - 0.22, o + 0.02, ed);
  }
  // vignette
  vec2 q = vUv - 0.5;
  col *= 1.0 - uVignette * smoothstep(0.25, 0.85, length(q * vec2(1.25, 1.0)));
  // grain
  col += (hash(vUv * 1000.0 + fract(uTime) * 100.0) - 0.5) * uGrain;
  col *= 1.0 - uFade;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

const _tv = new THREE.Vector3();

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.setPixelRatio(1);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.autoClear = true;
    r.toneMapping = THREE.NoToneMapping;
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.r = r;
    this.quality = 'high';
    this.renderScale = 1;
    this.frame = 0;

    this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.fsScene = new THREE.Scene();
    this.fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.fsQuad.frustumCulled = false;
    this.fsScene.add(this.fsQuad);

    this.volMat = new THREE.ShaderMaterial({
      vertexShader: FS_VERT, fragmentShader: VOL_FRAG, depthTest: false, depthWrite: false,
      uniforms: {
        tDepth: { value: null }, tShadow: { value: null }, uShadowMatrix: { value: new THREE.Matrix4() },
        uProjInv: { value: new THREE.Matrix4() }, uViewInv: { value: new THREE.Matrix4() }, uCamPos: { value: new THREE.Vector3() },
        uLightDir: ATMOS.uLightDir, uLightColor: { value: new THREE.Color() }, uDensity: { value: 0.03 },
        uFalloff: { value: 0.02 }, uBase: { value: 0 }, uMaxDist: { value: 110 }, uFrame: { value: 0 }, uTime: ATMOS.uTime,
        uHasShadow: { value: 1 }, uRes: { value: new THREE.Vector2() }, uTShadow: ATMOS.uTShadow, uTShadowOn: ATMOS.uTShadowOn,
        uSunOn: { value: 1 }, uSpotOn: { value: 0 }, uSpotPos: { value: new THREE.Vector3() }, uSpotDir: { value: new THREE.Vector3(0, 0, -1) },
        uSpotCone: { value: new THREE.Vector2(0.9, 0.95) }, uSpotRange: { value: 30 }, uSpotColor: { value: new THREE.Color() },
        tSpotShadow: { value: null }, uSpotShadowMatrix: { value: new THREE.Matrix4() },
      },
      defines: { STEPS: 32 },
    });
    this.blurMat = new THREE.ShaderMaterial({
      vertexShader: FS_VERT, fragmentShader: BLUR_FRAG, depthTest: false, depthWrite: false,
      uniforms: { tInput: { value: null }, uDir: { value: new THREE.Vector2() } },
    });
    this.nearFar = { value: new THREE.Vector2(0.1, 9000) };
    this.volBlurMat = new THREE.ShaderMaterial({
      vertexShader: FS_VERT, fragmentShader: VOL_BLUR_FRAG, depthTest: false, depthWrite: false,
      uniforms: { tInput: { value: null }, tDepth: { value: null }, uDir: { value: new THREE.Vector2() }, uNearFar: this.nearFar },
    });
    this.brightMat = new THREE.ShaderMaterial({
      vertexShader: FS_VERT, fragmentShader: BRIGHT_FRAG, depthTest: false, depthWrite: false,
      uniforms: { tInput: { value: null }, uThreshold: { value: 1.0 }, uTexel: { value: new THREE.Vector2() } },
    });
    this.finalMat = new THREE.ShaderMaterial({
      vertexShader: FS_VERT, fragmentShader: FINAL_FRAG, depthTest: false, depthWrite: false,
      uniforms: {
        tScene: { value: null }, tVol: { value: null }, tBloomA: { value: null }, tBloomB: { value: null },
        uExposure: { value: 1 }, uBloom: { value: 0.12 }, uTime: ATMOS.uTime, uFade: { value: 0 },
        uVignette: { value: 0.35 }, uGrain: { value: 0.025 }, uSaturation: { value: 1.08 }, uContrast: { value: 1.04 },
        uShadowTint: { value: new THREE.Color(0.02, 0.03, 0.06) }, uHighTint: { value: new THREE.Color(1.03, 1.0, 0.95) },
        uFlash: { value: 0 }, uBlur: { value: 0 }, uDesat: { value: 0 }, uLids: { value: 0 },
        tDepth: { value: null }, uVolRes: { value: new THREE.Vector2(1, 1) }, uNearFar: this.nearFar,
        tAO: { value: null }, uAO: { value: 0.6 },
      },
    });
    this.aoMat = new THREE.ShaderMaterial({
      vertexShader: FS_VERT, fragmentShader: AO_FRAG, depthTest: false, depthWrite: false,
      uniforms: { tDepth: { value: null }, uProj: { value: new THREE.Matrix4() }, uProjInv: { value: new THREE.Matrix4() }, uRes: { value: new THREE.Vector2() }, uRadius: { value: 0.75 }, uIntensity: { value: 0.55 }, uFrame: { value: 0 } },
    });
    this.aoOn = true;
    this.post = this.finalMat.uniforms;
    this.vol = this.volMat.uniforms;
    this.targets = null;
    this.spot = null; // { light, density }: the flashlight, drawn into the volumetric pass while it is on
  }

  setQuality(q) {
    this.quality = q;
    const steps = q === 'low' ? 16 : q === 'medium' ? 24 : 36;
    this.volMat.defines.STEPS = steps;
    this.volMat.needsUpdate = true;
    this.renderScale = q === 'low' ? 0.75 : 1;
    this.aoOn = q !== 'low';
    this.samples = q === 'low' ? 0 : 4;
    this.resize(true);
  }

  resize(force = false) {
    const w = Math.max(1, Math.floor(this.canvas.clientWidth * this.renderScale));
    const h = Math.max(1, Math.floor(this.canvas.clientHeight * this.renderScale));
    if (!force && this.targets && this.targets.w === w && this.targets.h === h) return;
    this.r.setSize(w, h, false);
    if (this.targets) Object.values(this.targets).forEach((t) => t && t.dispose && t.dispose());
    const opts = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    const scene = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.samples ?? 4 });
    scene.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1);
    const qw = Math.max(1, w >> 2), qh = Math.max(1, h >> 2);
    const ew = Math.max(1, w >> 3), eh = Math.max(1, h >> 3);
    this.targets = {
      w, h, scene,
      vol: new THREE.WebGLRenderTarget(hw, hh, opts), vol2: new THREE.WebGLRenderTarget(hw, hh, opts),
      ao: new THREE.WebGLRenderTarget(hw, hh, opts), ao2: new THREE.WebGLRenderTarget(hw, hh, opts),
      b4: new THREE.WebGLRenderTarget(qw, qh, opts), b4b: new THREE.WebGLRenderTarget(qw, qh, opts),
      b8: new THREE.WebGLRenderTarget(ew, eh, opts), b8b: new THREE.WebGLRenderTarget(ew, eh, opts),
    };
    this.vol.uRes.value.set(hw, hh);
    this.post.uVolRes.value.set(hw, hh);
  }

  pass(mat, target) {
    this.fsQuad.material = mat;
    this.r.setRenderTarget(target);
    this.r.render(this.fsScene, this.fsCam);
  }

  blur(src, tmp, w, h, radius = 1) {
    this.blurMat.uniforms.tInput.value = src.texture;
    this.blurMat.uniforms.uDir.value.set(radius / w, 0);
    this.pass(this.blurMat, tmp);
    this.blurMat.uniforms.tInput.value = tmp.texture;
    this.blurMat.uniforms.uDir.value.set(0, radius / h);
    this.pass(this.blurMat, src);
  }

  render(scene, camera, light) {
    this.resize();
    const T = this.targets;
    this.frame++;
    ATMOS.uCamWorld.value.copy(camera.matrixWorld);

    this.r.setRenderTarget(T.scene);
    this.r.render(scene, camera);
    this.stats = { calls: this.r.info.render.calls, tris: this.r.info.render.triangles };

    // volumetric light
    const v = this.vol;
    v.tDepth.value = T.scene.depthTexture;
    const sm = light && light.castShadow && light.shadow.map ? light.shadow.map.depthTexture : null;
    v.uHasShadow.value = sm ? 1 : 0;
    v.tShadow.value = sm;
    if (light) v.uShadowMatrix.value.copy(light.shadow.matrix);
    v.uProjInv.value.copy(camera.projectionMatrixInverse);
    v.uViewInv.value.copy(camera.matrixWorld);
    v.uCamPos.value.setFromMatrixPosition(camera.matrixWorld);
    v.uFrame.value = this.frame % 64;
    const sunOn = v.uDensity.value > 0.0001 && !!sm;
    v.uSunOn.value = sunOn ? 1 : 0;
    const sp = this.spot && this.spot.light, spm = sp && sp.intensity > 0 && sp.castShadow && sp.shadow.map ? sp.shadow.map.depthTexture : null;
    const spotOn = !!spm && this.spot.density > 0.0001;
    v.uSpotOn.value = spotOn ? 1 : 0;
    if (spotOn) {
      sp.getWorldPosition(v.uSpotPos.value);
      v.uSpotDir.value.copy(sp.target.getWorldPosition(_tv)).sub(v.uSpotPos.value).normalize();
      v.uSpotCone.value.set(Math.cos(sp.angle), Math.cos(sp.angle * (1 - sp.penumbra)));
      v.uSpotRange.value = sp.distance;
      v.uSpotColor.value.copy(sp.color).multiplyScalar(sp.intensity * this.spot.density);
      v.tSpotShadow.value = spm;
      v.uSpotShadowMatrix.value.copy(sp.shadow.matrix);
    }
    // both shadow samplers must hold a depth texture whenever the pass runs (WebGL refuses a mismatched sampler even in an untaken branch)
    if (!sunOn) v.tShadow.value = spm || sm;
    if (!spotOn) v.tSpotShadow.value = sm || spm;
    if (sunOn || spotOn) {
      this.pass(this.volMat, T.vol);
      const vb = this.volBlurMat.uniforms;
      vb.tDepth.value = T.scene.depthTexture;
      vb.tInput.value = T.vol.texture; vb.uDir.value.set(1 / T.vol.width, 0); this.pass(this.volBlurMat, T.vol2);
      vb.tInput.value = T.vol2.texture; vb.uDir.value.set(0, 1 / T.vol.height); this.pass(this.volBlurMat, T.vol);
      this.post.tVol.value = T.vol.texture;
    } else {
      this.r.setRenderTarget(T.vol); this.r.setClearColor(0x000000, 1); this.r.clear();
      this.post.tVol.value = T.vol.texture;
    }

    // ambient obscurance
    if (this.aoOn && this.post.uAO.value > 0) {
      const a = this.aoMat.uniforms;
      a.tDepth.value = T.scene.depthTexture;
      a.uProj.value.copy(camera.projectionMatrix); a.uProjInv.value.copy(camera.projectionMatrixInverse);
      a.uRes.value.set(T.ao.width, T.ao.height); a.uFrame.value = this.frame % 16;
      this.pass(this.aoMat, T.ao);
      const vb = this.volBlurMat.uniforms;
      vb.tDepth.value = T.scene.depthTexture;
      vb.tInput.value = T.ao.texture; vb.uDir.value.set(1 / T.ao.width, 0); this.pass(this.volBlurMat, T.ao2);
      vb.tInput.value = T.ao2.texture; vb.uDir.value.set(0, 1 / T.ao.height); this.pass(this.volBlurMat, T.ao);
      this.post.tAO.value = T.ao.texture;
    } else {
      this.r.setRenderTarget(T.ao); this.r.setClearColor(0xffffff, 1); this.r.clear(); this.r.setClearColor(0x000000, 1);
      this.post.tAO.value = T.ao.texture;
    }

    // bloom
    this.brightMat.uniforms.tInput.value = T.scene.texture;
    this.brightMat.uniforms.uTexel.value.set(1 / T.w, 1 / T.h);
    this.pass(this.brightMat, T.b4);
    this.blur(T.b4, T.b4b, T.b4.width, T.b4.height, 1.5);
    this.blurMat.uniforms.tInput.value = T.b4.texture;
    this.blurMat.uniforms.uDir.value.set(0, 0);
    this.pass(this.blurMat, T.b8);
    this.blur(T.b8, T.b8b, T.b8.width, T.b8.height, 2.0);
    this.blur(T.b8, T.b8b, T.b8.width, T.b8.height, 3.5);

    this.post.tScene.value = T.scene.texture;
    this.post.tDepth.value = T.scene.depthTexture;
    this.nearFar.value.set(camera.near, camera.far);
    this.post.tBloomA.value = T.b4.texture;
    this.post.tBloomB.value = T.b8.texture;
    this.pass(this.finalMat, null);
  }
}
