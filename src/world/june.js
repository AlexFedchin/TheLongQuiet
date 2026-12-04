// June in the world: sitting on the ore cart rails at dawn in the light ending, and on the rope in the shaft while Sam
// hauls her up. The figure itself is in figure.js; the story switches her with dynamic.june.show(mode).
import * as THREE from 'three';
import { POI } from './layout.js';
import { buildJune as buildJuneRig } from './figure.js';

export function buildJune(ctx) {
  const R = buildJuneRig();
  const root = R.root;
  root.visible = false;
  root.position.set(0, -500, 0); // parked out of the world until shown
  ctx.root.add(root);
  const bundle = R.bundle;
  let mode = 'hidden', t = Math.random() * 10, climbPhase = 0;

  const place = {
    // on the rail: the seat of her jeans on the rail head, facing the trail
    sit() {
      const s = POI.orecart.seat;
      if (!s) return;
      root.position.set(s.x, s.y + 0.075 - 0.98, s.z);
      root.rotation.set(0, s.yaw, 0);
      R.pose('sit');
      R.j.pelvis.position.set(0, 0.98, -0.02);
      R.j.pelvis.add(bundle);
      bundle.position.set(0.0, 0.12, 0.26);
      bundle.rotation.set(-0.15, Math.PI / 2 - 0.25, 0.1);
    },
    // hanging on the rope in the shaft, facing Sam at the edge; y is set every frame by the haul
    climb() {
      const sp = POI.mine.shaftPos, rope = POI.mine.ropePos || sp;
      const hp = POI.mine.haulPos || sp, yaw = Math.atan2(hp.x - rope.x, hp.z - rope.z); // face Sam, up at the edge
      root.position.set(rope.x - Math.sin(yaw) * 0.24, sp.y - 12, rope.z - Math.cos(yaw) * 0.24); // the rope in front of her
      root.rotation.set(0, yaw, 0);
      R.j.pelvis.position.set(0, 0.98, 0);
      R.j.chest.add(bundle); // tied on her back
      bundle.position.set(0, 0.1, -0.2);
      bundle.rotation.set(0.15, 0, Math.PI / 2);
      R.pose('climbA');
    },
  };

  const june = {
    rig: R,
    get mode() { return mode; },
    show(m) {
      mode = m;
      root.visible = m !== 'hidden';
      if (m === 'sit') place.sit();
      if (m === 'climb' || m === 'edge') place.climb();
      if (m === 'edge') R.pose('edge');
    },
    // the haul: how far up the shaft (0 = out of sight below, 1 = at the lip) and the climbing stroke (0..1 per pull)
    climbTo(k, stroke) {
      const sp = POI.mine.shaftPos;
      root.position.y = sp.y - 1.35 - (1 - k) * 11;
      climbPhase = stroke;
      const i = Math.floor(stroke) % 2, f = stroke - Math.floor(stroke);
      const e = f * f * (3 - 2 * f);
      R.blend(i ? 'climbB' : 'climbA', i ? 'climbA' : 'climbB', e);
    },
    // the last heave: from the rope to her forearms on the collar timber
    toEdge(k) {
      const sp = POI.mine.shaftPos;
      R.blend(Math.floor(climbPhase) % 2 ? 'climbB' : 'climbA', 'edge', k);
      root.position.y = sp.y - 1.35 + k * 0.25;
    },
  };
  ctx.dynamic.june = june;

  // small life: breathing in the chest, the head shifting a little, now and then a deeper breath
  ctx.anims.push((dt) => {
    if (mode !== 'sit') return;
    t += dt;
    R.pose('sit');
    const br = Math.sin(t * 1.35) * 0.018 + Math.max(0, Math.sin(t * 0.21)) ** 8 * 0.05;
    R.nudge('chest', -br, 0, 0);
    R.nudge('neck', br * 0.6, 0, 0);
    R.nudge('head', Math.sin(t * 0.37) * 0.025, Math.sin(t * 0.23) * 0.04, 0);
    R.nudge('shoulderL', br * 0.5, 0, 0); R.nudge('shoulderR', br * 0.5, 0, 0);
  });
  return june;
}
