// Day/night cycle + weather. Drives lights, fog, sky and grading every frame.
import * as THREE from 'three';
import { ATMOS } from '../engine/atmosphere.js';
import { TIMING } from '../engine/timing.js';

const C = (h) => new THREE.Color(h); // sRGB hex -> linear (ColorManagement enabled)

// hour, skyTop, skyHorizon, fog, sunFog, sunColor, sunI, hemiSky, hemiGround, hemiI, cloudLit, cloudShade
const KEYS = [
  [0.0, '#070b1c', '#18203c', '#141c32', '#1e2644', '#8aa2d8', 0.22, '#34487e', '#10141f', 0.42, '#2a3350', '#141a2c'],
  [4.3, '#0b1230', '#252b4e', '#1e2442', '#2c3050', '#8aa2d8', 0.16, '#364a80', '#10131d', 0.42, '#323a5c', '#181d33'],
  [5.4, '#26346e', '#c98478', '#8c7488', '#eea072', '#ff9a68', 0.5, '#5c6496', '#3a2a2c', 0.45, '#f0a888', '#6a5878'],
  [6.6, '#4a72b6', '#f0b88e', '#d6aa90', '#ffcc94', '#ffc690', 2.0, '#8aa0c8', '#5a4a3a', 0.6, '#fff0dc', '#b0a0a8'],
  [9.0, '#3d7cc6', '#9ec2dc', '#94b2c8', '#ffe9c4', '#fff0d8', 3.0, '#a0c0e2', '#55533e', 0.7, '#ffffff', '#b0bccc'],
  [13.0, '#3779cc', '#98bedc', '#92b0c9', '#fff4dc', '#fff6ea', 3.15, '#a2c4e6', '#56553f', 0.7, '#ffffff', '#b4bfcf'],
  [16.6, '#4176be', '#b8c6cc', '#aeb6b8', '#ffd9a2', '#ffe2b2', 2.9, '#a0b8d2', '#605440', 0.68, '#fff6e6', '#b0b0ba'],
  [18.6, '#3a58a4', '#f2b272', '#e2aa7a', '#ffb262', '#ffb262', 2.5, '#9090b8', '#6a4a34', 0.78, '#ffe0b0', '#a08898'],
  [19.6, '#2b3a7e', '#f27a52', '#ca7a6c', '#ff7c42', '#ff8444', 1.3, '#7a6a9a', '#4a3030', 0.64, '#ffb080', '#7a5a78'],
  [20.4, '#1a2258', '#a2516c', '#6c4c68', '#c46262', '#c47272', 0.32, '#4a4a7a', '#201820', 0.4, '#a06078', '#3a3050'],
  [21.4, '#0d1330', '#2c3156', '#222842', '#323855', '#8aa2d8', 0.2, '#38508a', '#11151f', 0.44, '#2e3654', '#161c30'],
  [24.0, '#070b1c', '#18203c', '#141c32', '#1e2644', '#8aa2d8', 0.22, '#34487e', '#10141f', 0.42, '#2a3350', '#141a2c'],
].map((k) => ({
  h: k[0], skyTop: C(k[1]), skyHor: C(k[2]), fog: C(k[3]), sunFog: C(k[4]), sun: C(k[5]), sunI: k[6],
  hemiSky: C(k[7]), hemiGround: C(k[8]), hemiI: k[9], cloudLit: C(k[10]), cloudShade: C(k[11]),
}));

export const WEATHER = {
  clear: { fog: 1.0, cover: 0.36, overcast: 0, rain: 0, wind: 0.45, vol: 1.0 },
  hazy: { fog: 1.8, cover: 0.45, overcast: 0.15, rain: 0, wind: 0.5, vol: 1.4 },
  fog: { fog: 9.0, cover: 0.85, overcast: 0.55, rain: 0, wind: 0.25, vol: 2.2 },
  storm: { fog: 2.6, cover: 1.0, overcast: 0.9, rain: 1, wind: 1.0, vol: 0.4 },
};

const _c = new THREE.Color();
const tmpGrey = new THREE.Color();
function desat(c, amt, dark = 1) {
  const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
  tmpGrey.setRGB(l, l, l);
  c.lerp(tmpGrey, amt);
  c.multiplyScalar(dark);
  return c;
}

export class TimeOfDay {
  constructor({ scene, sky, renderer }) {
    this.scene = scene;
    this.sky = sky;
    this.renderer = renderer;
    this.hour = 15.5;
    this.speed = 1 / 60; // game hours per real second (1 game minute per second)
    this.paused = false;
    // Story clock: when set, returns the hour window {from, to} the current story step takes place in. Time runs
    // naturally inside it and stops at `to`, so the light matches the plot however long the player takes; a step that
    // starts later than the clock fast-forwards the sky to `from` over a few seconds.
    this.plot = null;
    this.weatherName = 'clear';
    this.w = { ...WEATHER.clear };
    this.wTarget = { ...WEATHER.clear };
    this.indoor = 0; // 0..1 dampens fog/vol inside buildings
    this.mine = 0; // 0..1 underground
    this.lightningT = 0;
    this.nextLightning = 8;

    const sun = new THREE.DirectionalLight(0xffffff, 3);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const s = 80;
    Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 600 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.05;
    sun.shadow.radius = 2.5;
    scene.add(sun, sun.target);
    this.sun = sun;
    this.hemi = new THREE.HemisphereLight(0xa0c0ff, 0x504030, 0.7);
    scene.add(this.hemi);

    this.sunDir = new THREE.Vector3();
    this.moonDir = new THREE.Vector3();
    this.cur = { skyTop: new THREE.Color(), skyHor: new THREE.Color(), fog: new THREE.Color(), sunFog: new THREE.Color(), sun: new THREE.Color(), hemiSky: new THREE.Color(), hemiGround: new THREE.Color(), cloudLit: new THREE.Color(), cloudShade: new THREE.Color(), sunI: 1, hemiI: 1 };
  }

  setShadowQuality(q) {
    const size = q === 'low' ? 1024 : q === 'medium' ? 2048 : 4096;
    this.sun.shadow.mapSize.set(size, size);
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
  }

  setWeather(name, instant = false) {
    this.weatherName = name;
    this.wTarget = { ...WEATHER[name] };
    if (instant) this.w = { ...this.wTarget };
  }

  sample(h) {
    h = ((h % 24) + 24) % 24;
    let i = 0;
    while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++;
    const a = KEYS[i], b = KEYS[i + 1];
    const t = THREE.MathUtils.smoothstep(h, a.h, b.h);
    const c = this.cur;
    for (const k of ['skyTop', 'skyHor', 'fog', 'sunFog', 'sun', 'hemiSky', 'hemiGround', 'cloudLit', 'cloudShade']) c[k].copy(a[k]).lerp(b[k], t);
    c.sunI = THREE.MathUtils.lerp(a.sunI, b.sunI, t);
    c.hemiI = THREE.MathUtils.lerp(a.hemiI, b.hemiI, t);
    return c;
  }

  // advance the clock by dt seconds, following the story window when there is one
  advance(dt) {
    const w = this.plot && this.plot();
    if (!w) { this.hour = (this.hour + dt * this.speed) % 24; return; }
    const fwd = (a, b) => (((b - a) % 24) + 24) % 24; // hours forward from a to b
    const h = this.hour, len = fwd(w.from, w.to);
    if (fwd(w.from, h) <= len) { this.hour = (h + Math.min(dt * this.speed, fwd(h, w.to))) % 24; return; } // inside: natural pace, hold at `to`
    const ahead = fwd(h, w.from);
    if (ahead > 12) return; // the clock is already past this step's window (e.g. after resting): never wind it back
    // catch up: eased, about 1 game hour per 5 s, faster for long gaps; instant while the automated test fast-forwards
    const step = TIMING.fast ? ahead : Math.min(ahead, dt * Math.max(0.04, Math.min(0.6, ahead * 0.35)));
    this.hour = (h + step) % 24;
  }

  update(dt, camPos) {
    if (!this.paused) this.advance(dt);
    const h = this.hour;
    // weather blend
    const k = 1 - Math.exp(-dt * 0.25);
    for (const key of Object.keys(this.w)) this.w[key] += (this.wTarget[key] - this.w[key]) * k;
    const w = this.w;

    // sun path (sunrise ~5:45, sunset ~20:15)
    const a = ((h - 5.75) / 14.5) * Math.PI;
    this.sunDir.set(Math.cos(a), Math.sin(a) * 0.9, 0.42).normalize();
    // the moon rises in the east around 20:50 (so the walk home after the evening chores always has some moonlight) and
    // climbs slowly; it sets mid-morning
    const am = ((h - 20.85) / 13.5) * Math.PI;
    this.moonDir.set(Math.cos(am) * 0.9, Math.sin(am) * 0.75 - 0.02, -0.35).normalize();

    const c = this.sample(h);
    const sunUp = THREE.MathUtils.smoothstep(this.sunDir.y, -0.04, 0.06);
    // moonlight grows with altitude (dim and reddened air near the horizon), the disc fades in as it clears the horizon
    const moonRise = THREE.MathUtils.smoothstep(this.moonDir.y, -0.03, 0.08);
    const moonUp = THREE.MathUtils.smoothstep(this.moonDir.y, -0.02, 0.32) * (1 - sunUp);
    const night = 1 - THREE.MathUtils.smoothstep(this.sunDir.y, -0.18, 0.02);
    ATMOS.uNight.value = night;

    const oc = w.overcast;
    desat(c.skyTop, oc * 0.8, 1 - oc * 0.45);
    desat(c.skyHor, oc * 0.75, 1 - oc * 0.45);
    desat(c.fog, oc * 0.7, 1 - oc * 0.52);
    desat(c.sunFog, oc * 0.85, 1 - oc * 0.45);
    desat(c.cloudLit, oc * 0.7, 1 - oc * 0.55);
    desat(c.cloudShade, oc * 0.6, 1 - oc * 0.5);

    // which body lights the world
    const useMoon = this.sunDir.y < -0.02;
    const lightDir = useMoon ? this.moonDir : this.sunDir;
    let li = useMoon ? 0.2 * moonUp * (1 - w.rain * 0.9) : c.sunI * sunUp; // no moonlight through a storm
    li *= 1 - oc * 0.85;
    li *= 1 - this.indoor * 0.0;
    ATMOS.uSunDir.value.copy(this.sunDir.y > -0.25 ? this.sunDir : this.moonDir);
    ATMOS.uLightDir.value.copy(lightDir);
    const lightColor = _c.copy(useMoon ? new THREE.Color(0.55, 0.68, 1.0) : c.sun);
    this.sun.color.copy(lightColor);
    this.sun.intensity = li;
    this.sun.position.copy(camPos).addScaledVector(lightDir, 250);
    this.sun.target.position.copy(camPos);
    // snap shadow camera to texels to avoid shimmering
    this.sun.target.updateMatrixWorld();
    this.sun.updateMatrixWorld();
    this.snapShadow(camPos, lightDir);
    // castShadow stays on (toggling it changes the shadow count and recompiles every material, a freeze at dusk);
    // when the light is too faint to matter the map just stops being redrawn
    this.sun.shadow.autoUpdate = li > 0.02;

    this.hemi.color.copy(c.hemiSky);
    this.hemi.groundColor.copy(c.hemiGround);
    this.hemi.intensity = c.hemiI * 1.7 * (1 - night * 0.1) * (1 - oc * 0.2) * (1 - this.indoor * 0.35) * (1 - this.mine * 0.985) + this.lightningFlash * 1.4;

    ATMOS.uSkyTop.value.copy(c.skyTop);
    ATMOS.uSkyHorizon.value.copy(c.skyHor);
    ATMOS.uFogColor.value.copy(c.fog);
    ATMOS.uSunFogColor.value.copy(c.sunFog);
    ATMOS.uSunColor.value.copy(lightColor).multiplyScalar(li);
    const baseFog = 0.0009 + night * 0.0003;
    ATMOS.uFogDensity.value = baseFog * w.fog * (1 - this.indoor * 0.7) * (1 - this.mine * 0.97);
    ATMOS.uFogFalloff.value = w.fog > 3 ? 0.006 : 0.011;
    ATMOS.uFogBase.value = -8;
    // heavy fog swallows the rim and is broken into banks you walk in and out of
    const heavy = THREE.MathUtils.smoothstep(w.fog, 2.5, 7);
    // rain draws grey curtains across the distance
    ATMOS.uHaze.value = (0.00005 * (1 + heavy * 15) + w.rain * 0.0007) * (1 - this.mine * 0.97);
    ATMOS.uFogBreak.value = heavy * 0.8;
    // ground mist lies over the lake and in the low meadows: thick at dawn, thinner at dusk and through the night,
    // gone by mid-morning and in rain (the wind tears it up)
    const dawnMist = THREE.MathUtils.smoothstep(h, 3.5, 5.2) * (1 - THREE.MathUtils.smoothstep(h, 7.0, 9.2));
    const eveMist = THREE.MathUtils.smoothstep(h, 19.2, 21.0) + (h < 5 ? 1 : 0);
    const mist = Math.max(dawnMist, eveMist * 0.55) * (1 - w.rain) * (1 - this.indoor * 0.8) * (1 - this.mine);
    ATMOS.uMist.value = mist * 0.011 + heavy * 0.006; // uMistBase (the ground under the camera) is set by the game loop
    ATMOS.uMistColor.value.copy(c.fog).lerp(c.sunFog, 0.12).multiplyScalar(0.95 + night * 0.15);
    if (this.mine > 0) { ATMOS.uFogColor.value.multiplyScalar(1 - this.mine * 0.9); ATMOS.uSunFogColor.value.multiplyScalar(1 - this.mine * 0.9); }
    ATMOS.uWind.value = w.wind;

    const su = this.sky.uniforms;
    su.uMoonDir.value.copy(this.moonDir);
    su.uSunVis.value = sunUp * (1 - oc);
    su.uMoonVis.value = moonRise * (1 - sunUp * 0.8) * (1 - oc * 0.9) * (1 - w.rain);
    su.uStars.value = night * (1 - w.cover * 0.85) * (1 - w.rain);
    su.uStorm.value = w.rain; // in rain: a solid storm ceiling, no moon, no stars
    su.uCloudCover.value = w.cover;
    su.uSunDisc.value.copy(c.sun).multiplyScalar(1.4);
    su.uCloudLit.value.copy(c.cloudLit);
    su.uCloudShade.value.copy(c.cloudShade);

    // volumetrics + grade
    const R = this.renderer;
    const golden = 1 - THREE.MathUtils.smoothstep(this.sunDir.y, 0.15, 0.55);
    R.vol.uLightColor.value.copy(lightColor).multiplyScalar(li);
    R.vol.uDensity.value = (0.0035 + golden * 0.006 + night * 0.004) * w.vol * (1 - this.indoor * 0.6);
    R.vol.uFalloff.value = 0.025;
    R.vol.uBase.value = camPos.y - 10;
    R.post.uExposure.value = 1.0 + night * 0.55;
    // night: the deepest shadows lift toward a cool skyglow blue, so path, meadow and buildings still read as shapes
    R.post.uShadowTint.value.setRGB(0.012 + night * 0.004, 0.02 + night * 0.008, 0.045 + night * 0.03);
    R.post.uHighTint.value.setRGB(1.03 + golden * 0.03, 1.0, 0.95 - golden * 0.04);
    // midday (high sun) is graded calmer: less saturation, a little more contrast, cooler shadows, so the warm hours
    // are the payoff and noon reads as a long, quiet working day rather than a postcard
    const midday = THREE.MathUtils.smoothstep(this.sunDir.y, 0.3, 0.75);
    R.post.uSaturation.value = 1.1 - oc * 0.25 - midday * 0.2;
    R.post.uContrast.value = 1.04 + midday * 0.06;
    R.post.uShadowTint.value.b += midday * 0.02; R.post.uShadowTint.value.g += midday * 0.006;

    // lightning
    this.lightningFlash = 0;
    if (w.rain > 0.6) {
      this.nextLightning -= dt;
      if (this.nextLightning < 0) {
        this.lightningT = 0.6;
        this.nextLightning = 9 + Math.random() * 22;
        if (this.onLightning) this.onLightning();
      }
    }
    if (this.lightningT > 0) {
      this.lightningT -= dt;
      const t = this.lightningT;
      this.lightningFlash = (t > 0.45 ? 1 : t > 0.35 ? 0.2 : t > 0.25 ? 0.8 : Math.max(0, t) * 1.5) * 0.9;
    }
    ATMOS.uLightning.value = this.lightningFlash;
    R.post.uFlash.value = this.lightningFlash * 0.12;
  }

  snapShadow(camPos, lightDir) {
    const cam = this.sun.shadow.camera;
    const size = (cam.right - cam.left) / this.sun.shadow.mapSize.x;
    // compute light-space position of target and snap
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), lightDir.clone().negate(), new THREE.Vector3(0, 1, 0));
    const inv = m.clone().invert();
    const p = camPos.clone().applyMatrix4(inv);
    p.x = Math.round(p.x / size) * size;
    p.y = Math.round(p.y / size) * size;
    p.applyMatrix4(m);
    this.sun.target.position.copy(p);
    this.sun.position.copy(p).addScaledVector(lightDir, 250);
  }

  // story clock helpers
  get isNight() { return this.hour > 20.6 || this.hour < 5.2; }
  get daylight() { return THREE.MathUtils.smoothstep(this.sunDir.y, -0.05, 0.1); }
}
