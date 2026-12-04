import * as THREE from 'three';
import { down } from '../input.js';
import { PLAY_RADIUS, heightAt, waterLevelAt, pathAt, meadowAt, burnAt, insideMine, creekAt, normalAt, canyonWalk } from '../world/layout.js';

const EYE = 1.68;

export class PlayerController {
  constructor(camera, dom, colliders) {
    this.camera = camera;
    this.dom = dom;
    this.colliders = colliders;
    this.pos = new THREE.Vector3(0, 0, 0); // feet
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.keys = {};
    this.enabled = false;
    this.lookEnabled = true;
    this.moveEnabled = true;
    this.onGround = true;
    this.vy = 0;
    this.bobT = 0;
    this.stepAcc = 0;
    this.sensitivity = 1;
    this.invertY = false;
    this.headBob = 1;
    this.fovBase = 70;
    this.zoom = 0;
    this.speedMul = 1;
    this.onStep = null;
    this.flashOn = false;
    this.hasFlashlight = false;
    this.lastSurface = 'grass';
    this.brush = 0; // 0..1: pushing through bushes / young trees (slows you down)
    this.wetFeet = 0;
    this.lookTarget = null; // smoothly turn the camera toward a point (cinematics)
    this.toggleRun = false; // settings: tap Run to start running instead of holding it
    this.runLatched = false;
    this.stillT = 0;

    this.flashlight = new THREE.SpotLight(0xfff0d8, 0, 38, 0.48, 0.55, 1.4);
    // it casts shadows (trunks, timbers and fence rails throw long wedges that swing as you walk) and projects a cookie:
    // a hot centre, a faint ring and a soft uneven edge, like an old reflector
    // castShadow stays on (toggling it would recompile every material); the map is only re-rendered while the light is on
    this.flashlight.castShadow = true;
    this.flashlight.shadow.autoUpdate = false;
    this.flashlight.shadow.mapSize.set(1024, 1024);
    this.flashlight.shadow.camera.near = 0.25;
    this.flashlight.shadow.camera.far = 40;
    this.flashlight.shadow.bias = -0.0025; // the beam grazes the ground from eye height: generous biases or it shadows itself
    this.flashlight.shadow.normalBias = 0.12;
    this.flashlight.map = flashCookie();
    this.flashTarget = new THREE.Object3D();
    camera.add(this.flashlight);
    camera.add(this.flashTarget);
    this.flashlight.position.set(0.25, -0.25, 0.1);
    this.flashTarget.position.set(0, 0, -6);
    this.flashlight.target = this.flashTarget;

    window.addEventListener('keydown', (e) => {
      if (!e.repeat && this.toggleRun && down({ [e.code]: true }, 'run')) this.runLatched = !this.runLatched;
      this.keys[e.code] = true;
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    // mouse buttons are keys too ('Mouse2' = right button: the field glasses by default), so they can be bound
    window.addEventListener('mousedown', (e) => {
      const code = 'Mouse' + e.button;
      if (this.toggleRun && down({ [code]: true }, 'run')) this.runLatched = !this.runLatched;
      this.keys[code] = true;
    });
    window.addEventListener('mouseup', (e) => { this.keys['Mouse' + e.button] = false; });
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('blur', () => { this.keys = {}; });
    document.addEventListener('mousemove', (e) => {
      if (!this.enabled || !this.lookEnabled || document.pointerLockElement !== this.dom) return;
      const s = 0.0022 * this.sensitivity * (1 - this.zoom * 0.7);
      this.yaw -= e.movementX * s;
      this.pitch -= e.movementY * s * (this.invertY ? -1 : 1);
      this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch));
    });
  }

  lock() { if (document.pointerLockElement !== this.dom) { this.lockT = performance.now(); this.dom.requestPointerLock?.()?.catch?.(() => {}); } }
  unlock() { if (document.pointerLockElement) { this.unlockT = performance.now(); document.exitPointerLock(); } }

  setFlashlight(on) {
    this.flashOn = on && this.hasFlashlight;
    this.flashlight.intensity = this.flashOn ? 44 : 0;
    this.flashlight.shadow.autoUpdate = this.flashOn;
  }

  teleport(x, z, yaw = this.yaw, y) {
    this.pos.set(x, y ?? this.colliders.groundAt(x, z, 1e4), z);
    this.yaw = yaw;
    this.pitch = 0;
    this.vy = 0;
  }

  surfaceAt(x, z, onBox) {
    if (onBox) return 'wood';
    if (insideMine(x, z, 0.5)) return 'gravel';
    const wl = waterLevelAt(x, z);
    if (wl > -1e8 && heightAt(x, z) < wl + 0.05) return 'water';
    const p = pathAt(x, z);
    if (p.mask > 0.4) return p.kind === 2 ? 'gravel' : 'dirt';
    if (creekAt(x, z) < 5) return 'rock';
    const n = normalAt(x, z);
    if (n[1] < 0.8) return 'rock';
    if (burnAt(x, z) > 0.5) return 'ash';
    if (meadowAt(x, z) > 0.4) return 'grass';
    return 'leaves';
  }

  sit(seat) {
    this.seat = seat;
    this.pos.copy(seat.pos);
    this.yaw = seat.yaw;
    this.pitch = -0.08;
    this.vel.set(0, 0, 0);
  }

  stand() {
    if (!this.seat) return;
    const s = this.seat;
    this.seat = null;
    // step forward off the seat
    const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
    const p = { x: s.pos.x + fx * 0.55, y: s.pos.y, z: s.pos.z + fz * 0.55 };
    this.colliders.resolve(p, 0.32, 1.75);
    this.pos.set(p.x, this.colliders.groundAt(p.x, p.z, s.pos.y + 0.2), p.z);
  }

  update(dt) {
    const k = this.keys;
    if (this.seat) {
      if (this.enabled && (down(k, 'forward') || down(k, 'back') || down(k, 'left') || down(k, 'right') || down(k, 'jump'))) { if (this.onStandUp) this.onStandUp(); else this.stand(); }
      else {
        const cam = this.camera;
        const breathe = Math.sin(performance.now() * 0.0011) * 0.006;
        cam.position.set(this.pos.x, this.pos.y + 0.8 + breathe, this.pos.z);
        cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
        if (Math.abs(cam.fov - this.fovBase) > 0.05) { cam.fov += (this.fovBase - cam.fov) * Math.min(1, dt * 6); cam.updateProjectionMatrix(); }
        return { moved: 0, sprint: false };
      }
    }
    let fx = 0, fz = 0;
    if (this.enabled && this.moveEnabled) {
      if (down(k, 'forward') || k.ArrowUp) fz -= 1;
      if (down(k, 'back') || k.ArrowDown) fz += 1;
      if (down(k, 'left') || k.ArrowLeft) fx -= 1;
      if (down(k, 'right') || k.ArrowRight) fx += 1;
    }
    // pushing through bushes / saplings slows you down (eased so it doesn't snap)
    const brushNow = this.brushFn ? this.brushFn(this.pos.x, this.pos.z) : 0;
    this.brush += (brushNow - this.brush) * Math.min(1, dt * 6);
    const len = Math.hypot(fx, fz);
    if (len > 0) { fx /= len; fz /= len; }
    // run: held, or latched by a tap when "toggle run" is on (the latch lets go once you stop walking)
    if (len > 0) this.stillT = 0; else if ((this.stillT += dt) > 0.6) this.runLatched = false;
    const slow = down(k, 'walk');
    const sprint = !slow && (this.toggleRun ? this.runLatched : down(k, 'run') || k.ShiftRight) && fz < 0;
    let speed = (sprint ? 4.4 : slow ? 1.05 : 2.15) * this.speedMul * (1 - this.brush * 0.45);
    this.slow = slow && len > 0;
    const surf = this.lastSurface;
    if (surf === 'water') speed *= 0.6;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const wx = fx * cos + fz * sin;
    const wz = -fx * sin + fz * cos;
    const accel = this.onGround ? 12 : 2;
    this.vel.x += (wx * speed - this.vel.x) * Math.min(1, accel * dt);
    this.vel.z += (wz * speed - this.vel.z) * Math.min(1, accel * dt);

    const old = this.pos.clone();
    const next = this.pos.clone();
    next.x += this.vel.x * dt;
    next.z += this.vel.z * dt;

    // terrain slope limit (only on raw terrain)
    const gOld = this.colliders.groundAt(old.x, old.z, old.y);
    const gNew = this.colliders.groundAt(next.x, next.z, old.y);
    const horiz = Math.hypot(next.x - old.x, next.z - old.z);
    if (horiz > 1e-5 && gNew - gOld > horiz * 1.25 && gNew - old.y > 0.3) {
      // too steep: try sliding along x or z only
      const tryX = this.colliders.groundAt(next.x, old.z, old.y), tryZ = this.colliders.groundAt(old.x, next.z, old.y);
      const hx = Math.abs(next.x - old.x), hz = Math.abs(next.z - old.z);
      if (hx > 1e-5 && tryX - gOld < hx * 1.25) next.z = old.z;
      else if (hz > 1e-5 && tryZ - gOld < hz * 1.25) next.x = old.x;
      else { next.x = old.x; next.z = old.z; }
    }
    // deep water blocks
    const wl = waterLevelAt(next.x, next.z);
    // (a bridge or dock over the water is fine: what counts is the ground you'd stand on, walkable boxes included)
    if (wl > -1e8 && wl - heightAt(next.x, next.z) > 0.85 && gNew < wl - 0.05 && !insideMine(next.x, next.z)) {
      const wlo = waterLevelAt(old.x, old.z);
      const deepOld = wlo > -1e8 && wlo - heightAt(old.x, old.z) > 0.85;
      if (!deepOld) { next.x = old.x; next.z = old.z; this.vel.x *= 0.2; this.vel.z *= 0.2; }
    }
    // play area
    // (the canyon below the dam runs on past it to the brink of the falls, which stops you on its own: no warning there)
    const r = Math.hypot(next.x, next.z * 1.0), cw = canyonWalk(next.x, next.z);
    if (cw === 'edge') { next.x = old.x; next.z = old.z; this.vel.x *= 0.3; this.vel.z *= 0.3; this.nearEdge = false; }
    else if (cw === 'in') this.nearEdge = false;
    else if (r > PLAY_RADIUS) { next.x *= PLAY_RADIUS / r; next.z *= PLAY_RADIUS / r; this.nearEdge = true; } else this.nearEdge = r > PLAY_RADIUS - 25;

    next.y = old.y;
    this.colliders.resolve(next, 0.32, 1.75);
    this.pos.x = next.x; this.pos.z = next.z;

    // vertical
    const ground = this.colliders.groundAt(this.pos.x, this.pos.z, this.pos.y);
    if (this.enabled && this.moveEnabled && down(k, 'jump') && this.onGround) { this.vy = 3.6; this.onGround = false; }
    this.vy -= 13 * dt;
    this.pos.y += this.vy * dt;
    if (this.pos.y <= ground) {
      if (!this.onGround && this.vy < -4 && this.onStep) this.onStep(this.lastSurface, 1.4);
      this.pos.y = ground; this.vy = 0; this.onGround = true;
    } else if (this.onGround && this.pos.y - ground < 0.6 && this.vy <= 0) {
      // stick to slopes / steps going down
      this.pos.y = ground; this.vy = 0;
    } else this.onGround = this.pos.y - ground < 0.02;

    // footsteps + bob
    const moved = Math.hypot(this.pos.x - old.x, this.pos.z - old.z);
    const onBox = ground > heightAt(this.pos.x, this.pos.z) + 0.05 && !insideMine(this.pos.x, this.pos.z);
    this.lastSurface = this.surfaceAt(this.pos.x, this.pos.z, onBox);
    if (this.onGround && moved > 0.0005) {
      // one footstep per stride; the bob dips once per step (a full sway left-right takes two)
      const stride = sprint ? 1.45 : slow ? 0.7 : 0.98;
      this.bobT += moved / stride;
      this.stepAcc += moved;
      if (this.stepAcc > stride) {
        this.stepAcc -= stride;
        if (this.onStep) this.onStep(this.lastSurface, sprint ? 1.1 : slow ? 0.45 : 0.8); // creeping: soft steps
      }
      // foliage rustles as you push through it: once on the way in, then every half stride or so
      if (brushNow > 0.12) {
        this.brushAcc = (this.brushAcc || 0) + moved;
        if (!this.inBrush || this.brushAcc > stride * 0.6) { this.brushAcc = 0; if (this.onBrush) this.onBrush(brushNow, sprint); }
        this.inBrush = true;
      } else if (brushNow < 0.05) this.inBrush = false;
    }
    const bobAmp = Math.min(1, Math.hypot(this.vel.x, this.vel.z) / 3) * 0.032 * this.headBob;
    const bobY = (Math.abs(Math.sin(this.bobT * Math.PI)) - 0.5) * bobAmp * 1.6; // lowest as each foot lands
    const bobX = Math.cos(this.bobT * Math.PI) * bobAmp * 0.6; // weight shifts left-right over two steps

    // camera
    const cam = this.camera;
    if (this.lookTarget) {
      const d = this.lookTarget.clone().sub(cam.position);
      const ty = Math.atan2(-d.x, -d.z);
      const tp = Math.atan2(d.y, Math.hypot(d.x, d.z));
      let dyaw = ty - this.yaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      this.yaw += dyaw * Math.min(1, dt * 2.5);
      this.pitch += (tp - this.pitch) * Math.min(1, dt * 2.5);
    }
    cam.position.set(this.pos.x + bobX * cos, this.pos.y + EYE + bobY, this.pos.z - bobX * sin);
    cam.rotation.set(this.pitch, this.yaw, Math.sin(this.bobT * Math.PI) * bobAmp * 0.06, 'YXZ');
    const fov = this.fovBase * (1 - this.zoom * 0.72) + (sprint && moved > 0 ? 3 : 0);
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 6); cam.updateProjectionMatrix(); }
    // flashlight sway
    this.flashlight.position.set(0.22 + bobX * 0.5, -0.28 + bobY * 0.5, 0.1);
    return { moved, sprint };
  }

  forward(out = new THREE.Vector3()) {
    return out.set(0, 0, -1).applyEuler(this.camera.rotation);
  }
}

// Flashlight cookie: bright core, a darker band, a faint bright ring from the reflector, then a soft ragged falloff.
function flashCookie() {
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  // the cone's own penumbra does the outer falloff: the cookie only adds the core, a faint ring and some unevenness
  g.addColorStop(0, 'rgb(255,253,248)'); g.addColorStop(0.3, 'rgb(252,248,238)'); g.addColorStop(0.55, 'rgb(226,220,206)');
  g.addColorStop(0.63, 'rgb(250,244,232)'); g.addColorStop(0.72, 'rgb(206,198,184)'); g.addColorStop(0.86, 'rgb(170,162,150)'); g.addColorStop(1, 'rgb(130,124,114)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  // smudges on the lens
  let seed = 77; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.28, d = r() * S * 0.36, rr = 6 + r() * 20;
    const gg = x.createRadialGradient(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, 0, S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, rr);
    gg.addColorStop(0, `rgba(0,0,0,${0.05 + r() * 0.08})`); gg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gg; x.fillRect(0, 0, S, S);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
