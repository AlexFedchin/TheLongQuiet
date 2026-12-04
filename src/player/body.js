// Sam's own legs, seen when he looks down: canvas work trousers, the hem of his field jacket, laced leather boots.
// The same rig parts as June (world/figure.js). They walk with the head bob's stride (one gait cycle = two steps, a foot
// lands as the bob dips), swing wider when he runs, and fold when he sits.
import * as THREE from 'three';
import { Rig, C, M, wn, mixC, lathe, ell } from '../world/figure.js';

export function createBody() {
  const R = new Rig();
  const cloth = C('#5c4f3c'), clothD = C('#463c2e'), jacket = C('#4e5236'), jacketD = C('#3a3d28'), boot = C('#4a3220'), bootD = C('#2e1e12'), sole = C('#1a1410'), belt = C('#2a1e16');
  const weave = (base, x, y, z) => base.clone().multiplyScalar(0.88 + wn(x * 45, y * 45, z * 45) * 0.18);
  const dusty = (base, x, y, z, k) => mixC(weave(base, x, y, z), C('#7a6a52'), Math.max(0, k + (wn(x * 8, y * 8, z * 8) - 0.5) * 0.6) * 0.5);

  R.joint('pelvis', null, 0, 0.95, 0);
  for (const s of [-1, 1]) {
    const S = s < 0 ? 'R' : 'L';
    R.joint('hip' + S, 'pelvis', s * 0.1, -0.06, 0);
    R.joint('knee' + S, 'hip' + S, 0, -0.44, 0);
    R.joint('ankle' + S, 'knee' + S, 0, -0.43, 0);
  }
  R.part('pelvis', (b) => {
    ell(b, 0, -0.03, 0, 0.18, 0.12, 0.13, (x, y, z) => weave(cloth, x, y, z));
    lathe(b, [[0.0, 0.0], [0.178, 0.0], [0.18, 0.04], [0.0, 0.04]], belt, M(0, 0.0, 0), { sx: 1, sz: 0.74, seg: 20 });
    ell(b, 0.0, 0.02, 0.098, 0.03, 0.022, 0.01, C('#8a7a5a')); // buckle
    // the jacket's hem at the back and sides (closed shapes: seen from above there is no inside to look into)
    for (const s of [-1, 1]) ell(b, s * 0.15, 0.03, -0.04, 0.05, 0.09, 0.1, (x, y, z) => weave(jacket, x, y, z), { ez: s * 0.15 });
    ell(b, 0, 0.03, -0.1, 0.16, 0.09, 0.05, (x, y, z) => weave(jacketD, x, y, z));
  }, { cast: false });
  for (const s of [-1, 1]) {
    const S = s < 0 ? 'R' : 'L';
    R.part('hip' + S, (b) => {
      lathe(b, [[0, 0.02], [0.092, 0.02], [0.095, -0.1], [0.085, -0.25], [0.072, -0.37], [0.064, -0.44], [0, -0.44]], (x, y, z) => {
        let c = weave(cloth, x, y, z);
        if (Math.abs(x - s * 0.088) < 0.006) c = c.multiplyScalar(0.8); // outseam
        if (z > 0.07 && y < -0.08 && y > -0.2 && x * s > 0.02) c = mixC(c, clothD, 0.5); // the cargo pocket
        return c;
      }, M(0, 0, 0), { sz: 1.05, seg: 18 });
    }, { cast: false });
    R.part('knee' + S, (b) => {
      ell(b, 0, 0, 0.005, 0.064, 0.064, 0.066, (x, y, z) => dusty(cloth, x, y, z, 0.2));
      lathe(b, [[0, 0], [0.064, 0], [0.066, -0.1], [0.058, -0.24], [0.052, -0.3], [0, -0.3]], (x, y, z) => dusty(cloth, x, y, z, 0.2 - y), M(0, 0, 0));
      lathe(b, [[0, -0.26], [0.07, -0.26], [0.068, -0.33], [0.065, -0.43], [0, -0.43]], (x, y, z) => dusty(boot, x, y, z, 0.25), M(0, 0, 0), { seg: 16 }); // boot shaft
      const tor = new THREE.TorusGeometry(0.068, 0.012, 6, 18); b.addGeometry(tor, M(0, -0.26, 0, Math.PI / 2), bootD); tor.dispose();
      for (let k = 0; k < 5; k++) {
        const y = -0.285 - k * 0.028;
        for (const t of [-1, 1]) ell(b, t * 0.02, y, 0.066, 0.0045, 0.0045, 0.003, C('#7a7268'), { seg: 6 });
        const lace = new THREE.BoxGeometry(0.044, 0.005, 0.005); b.addGeometry(lace, M(0, y - 0.013, 0.069, 0, 0, (k % 2 ? 0.45 : -0.45)), C('#c8b896')); lace.dispose();
      }
    }, { cast: false });
    R.part('ankle' + S, (b) => {
      const bc = (x, y, z) => dusty(boot, x, y, z, 0.3);
      ell(b, 0, -0.025, 0.045, 0.06, 0.055, 0.11, bc, { seg: 18 });
      ell(b, 0, -0.035, 0.14, 0.052, 0.038, 0.05, bc, { seg: 14 }); // toe cap
      ell(b, 0, -0.03, -0.035, 0.055, 0.05, 0.055, bc, { seg: 14 });
      const so = new THREE.BoxGeometry(0.115, 0.03, 0.3); b.addGeometry(so, M(0, -0.075, 0.05), sole); so.dispose();
      const ts = new THREE.CylinderGeometry(0.0575, 0.0575, 0.03, 14, 1, false, 0, Math.PI); b.addGeometry(ts, M(0, -0.075, 0.2, 0, Math.PI / 2, 0), sole); ts.dispose();
    }, { cast: false });
  }
  R.definePose('stand', { hipL: [0, 0, 0.03], hipR: [0, 0, -0.03], kneeL: [0.05, 0, 0], kneeR: [0.05, 0, 0] });
  R.definePose('sit', { hipL: [-1.5, 0.1, 0], hipR: [-1.5, -0.1, 0], kneeL: [1.45, 0, 0], kneeR: [1.45, 0, 0], ankleL: [0.05, 0, 0], ankleR: [0.05, 0, 0] });
  R.pose('stand');

  const root = R.root;
  root.visible = false;
  root.position.set(0, -500, 0);
  let amp = 0, seat = 0, yawBody = 0;
  const q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
  const set = (n, x, y = 0, z = 0) => R.j[n].quaternion.setFromEuler(e.set(x, y, z, 'YXZ'));

  return {
    root,
    // hidden in cutscenes (a held camera), in bed, on the title; seated pose on a seat
    update(dt, pl, game) {
      const show = game.state === 'play' && !game.camPose && pl.enabled !== false && !game.viewer;
      root.visible = show;
      if (!show) return;
      const sp = Math.hypot(pl.vel.x, pl.vel.z), run = Math.min(1, Math.max(0, (sp - 2.4) / 1.6));
      amp += ((pl.seat ? 0 : Math.min(1, sp / 2)) - amp) * Math.min(1, dt * 8);
      seat += ((pl.seat ? 1 : 0) - seat) * Math.min(1, dt * 6);
      // the body faces where he walks or looks: it follows the camera's yaw, a little behind it
      let dy = pl.yaw - yawBody; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
      yawBody += dy * Math.min(1, dt * 10);
      if (Math.abs(dy) > 1.2) yawBody = pl.yaw - Math.sign(dy) * 1.2;
      const fx = -Math.sin(yawBody), fz = -Math.cos(yawBody);
      // the hips sit a hand's width behind the eyes, so looking down shows the legs and boots, not the inside of him
      const back = pl.seat ? 0.22 : 0.2 + Math.max(0, -pl.pitch - 0.5) * 0.4; // looking down he leans his head forward over his feet
      const baseY = pl.seat ? pl.pos.y + 0.12 - 0.95 : pl.pos.y + (pl.onGround ? 0 : 0.05);
      root.position.set(pl.pos.x - fx * back, baseY, pl.pos.z - fz * back);
      root.rotation.set(0, yawBody + Math.PI, 0);
      if (seat > 0.5) { R.pose('sit'); return; }
      // gait: one cycle every two steps (bobT counts steps); a foot is planted as the head dips (bobT whole)
      const ph = pl.bobT * Math.PI, A = (0.42 + run * 0.4) * amp, Kb = (0.55 + run * 0.6) * amp;
      for (const [S, o] of [['L', 0], ['R', Math.PI]]) {
        const p = ph + o, swing = Math.cos(p); // +1: leg forward (heel strike), -1: leg back (toe off)
        const lift = Math.max(0, Math.sin(p)); // the swing phase, travelling forward: the knee folds
        const hipX = -A * swing - run * 0.12 * amp;
        const knee = 0.08 + Kb * lift * lift + 0.12 * amp * Math.max(0, swing);
        set('hip' + S, hipX, 0, S === 'L' ? 0.03 : -0.03);
        set('knee' + S, knee);
        set('ankle' + S, -0.6 * (hipX + knee) * 0.5 + 0.25 * amp * Math.max(0, -swing));
      }
      if (!pl.onGround) { set('hipL', -0.35); set('hipR', -0.15); set('kneeL', 0.7); set('kneeR', 0.4); }
      // the pelvis rolls and dips a little with the stride
      R.j.pelvis.position.y = 0.95 - Math.abs(Math.sin(ph)) * 0.02 * amp;
      R.j.pelvis.quaternion.setFromEuler(e.set(0, Math.sin(ph) * 0.12 * amp, Math.cos(ph) * 0.04 * amp, 'YXZ'));
    },
  };
}
