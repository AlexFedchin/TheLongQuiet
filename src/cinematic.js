// Opening lore sequence: slow camera moves across the basin with captions and the intro score.
import * as THREE from 'three';
import { is } from './input.js';
import { POI, heightAt, waterLevelAt } from './world/layout.js';
import { TIMING, wait } from './engine/timing.js';


// Timing of one shot in the opening: fade in, caption(s), fade out. The camera move spans all of it, so it never
// stops while the shot is still on screen.
const FADE_IN = 1.4, FADE_OUT = 1.4, GAP = 0.9;
const captionTime = (s) => (s.text2 ? s.dur * 0.5 + GAP + Math.max(0, s.dur * 0.5 - 2.4) : s.dur - 1.6);
export const shotLength = (s) => FADE_IN + captionTime(s) + FADE_OUT;

export function shots() {
  const A = POI.repeaterA, S = POI.steeple, D = POI.dam, C = POI.cabin, T = POI.towerFar;
  const h = (x, z, o) => Math.max(heightAt(x, z), waterLevelAt(x, z)) + o;
  return [
    { // camera above the canopy (16 m put the lens inside a fir)
      hour: 6.4, weather: 'hazy', dur: 9.5,
      from: [110, h(110, 240, 34), 238], to: [140, h(140, 262, 30), 262], look: [S.x, -2, S.z], look2: [S.x + 10, 0, S.z + 6],
      text: 'Kestrel Basin, Oregon.\nNinety square miles of fir, granite and cold water, closed in by mountains on every side.',
    },
    {
      hour: 8.3, weather: 'clear', dur: 9,
      from: [300, h(300, 332, 6), 332], to: [318, h(318, 348, 5), 348], look: [D.x, D.y + 2, D.z], look2: [D.x + 8, D.y, D.z + 4],
      text: 'In 1958 the Bureau of Reclamation dammed the Orrin River.\nA town of two hundred people went under the water.',
    },
    {
      hour: 17.9, weather: 'clear', dur: 9.5,
      from: [A.x + 16, h(A.x + 16, A.z + 24, 4), A.z + 24], to: [A.x + 9, h(A.x + 9, A.z + 16, 3), A.z + 16], look: [A.x, A.y + 9, A.z], look2: [A.x, A.y + 6, A.z],
      text: 'In 1976 the Forest Service strung four radio relays across the basin,\nso that one voice from a lookout could reach anywhere below.',
    },
    {
      hour: 19.7, weather: 'clear', dur: 9.5,
      from: [40, 4.5, 78], to: [70, 4.0, 72], look: [70, 8, -80], look2: [90, 6, -80],
      text: 'In the summer of 1979 the relays went quiet, one by one.\nNobody came to fix them.',
    },
    {
      hour: 21.8, weather: 'clear', dur: 9, fov: 6, // long lens on the far lookout
      from: [C.x + 30, h(C.x + 30, C.z - 40, 30), C.z - 40], to: [C.x + 38, h(C.x + 38, C.z - 46, 32), C.z - 46], look: [T.x, T.y - 6, T.z], look2: [T.x, T.y - 9, T.z],
      text: 'For ten years the lookout on Halvorsen Peak kept watch\nover a basin that had stopped answering.',
    },
    {
      hour: 16.6, weather: 'clear', dur: 12,
      from: [C.x + 24, h(C.x + 24, C.z + 40, 3.5), C.z + 40], to: [C.x + 12, h(C.x + 12, C.z + 24, 2.6), C.z + 24], look: [C.x, C.y + 2.5, C.z], look2: [C.x, C.y + 2.2, C.z],
      text: 'In the spring of 1989 you answer an ad in the back of the Bend Bulletin.',
      text2: '"SEASONAL TECHNICIAN WANTED. Remote radio relay maintenance.\nCabin provided. Solitude guaranteed."',
    },
    {
      hour: 16.9, weather: 'clear', dur: 12,
      from: [C.x - 14, h(C.x - 14, C.z + 16, 1.7), C.z + 16], to: [C.x - 8, h(C.x - 8, C.z + 12, 1.7), C.z + 12], look: [C.x + 2, C.y + 1.8, C.z], look2: [C.x + 4, C.y + 1.8, C.z],
      text: 'The woman on the phone says her name is June.\nShe says the work is simple. She says the basin is beautiful this time of year.',
      text2: 'She is right about one of those things.',
    },
  ];
}

// Debug: freeze the camera at fraction `frac` of intro shot `i` (hash shot=i&st=frac).
export function holdShot(g, i, frac = 0) {
  const s = shots()[i];
  g.time.hour = s.hour; g.time.paused = true;
  g.time.setWeather(s.weather, true);
  g.player.enabled = false;
  g.state = 'intro';
  const v = new THREE.Vector3(...s.from).lerp(new THREE.Vector3(...s.to), frac);
  const lk = new THREE.Vector3(...s.look).lerp(new THREE.Vector3(...s.look2), frac);
  setFov(g, s.fov);
  g.cineUpdate = () => { g.camera.position.copy(v); g.camera.lookAt(lk); };
}

function setFov(g, fov) {
  const f = fov || g.settings.fov;
  if (g.camera.fov !== f) { g.camera.fov = f; g.camera.updateProjectionMatrix(); }
}

export async function playIntro(g) {
  const list = shots();
  const prevState = g.state;
  const prevEnabled = g.player.enabled;
  g.state = 'intro';
  g.ui.showHUD(false);
  g.player.enabled = false;
  g.time.paused = true;
  g.music.play('intro', { crossfade: 2, fadeIn: 1.5 });
  const cam = g.camera;
  const cur = { shot: null, t: 0 };
  g.cine = cur;
  let skip = false;
  let holdT = 0;
  const onKey = (e) => { if (e.code === 'Space' || e.code === 'Escape' || is(e, 'skip')) holdT = holdT || performance.now(); };
  const onUp = () => { holdT = 0; g.ui.skipHint(0); };
  addEventListener('keydown', onKey);
  addEventListener('keyup', onUp);
  const checkSkip = () => {
    if (holdT) { const p = (performance.now() - holdT) / 1000 / 1.2; g.ui.skipHint(Math.min(1, p)); if (p >= 1) skip = true; }
    return skip;
  };
  const v = new THREE.Vector3(), lk = new THREE.Vector3();
  g.cineUpdate = (dt) => {
    if (!cur.shot) return;
    cur.t += dt / TIMING.scale;
    const s = cur.shot;
    // constant speed over the whole time the shot is visible (fades included), no ease-in or ease-out; it may run a
    // touch past the end point if a hitch stretches the shot, rather than freezing during the fade-out
    const k = Math.min(1.1, cur.t / shotLength(s));
    v.set(...s.from).lerp(new THREE.Vector3(...s.to), k);
    lk.set(...s.look).lerp(new THREE.Vector3(...s.look2), k);
    setFov(g, s.fov);
    cam.position.copy(v);
    cam.lookAt(lk);
    checkSkip();
  };
  g.ui.letterbox(true);
  for (let i = 0; i < list.length && !skip; i++) {
    const s = list[i];
    g.time.hour = s.hour;
    g.time.setWeather(s.weather, true);
    cur.shot = s; cur.t = 0;
    await g.fadeIn(FADE_IN);
    g.ui.caption(s.text);
    const half = s.text2 ? s.dur * 0.5 : captionTime(s);
    for (let t = 0; t < half && !skip; t += 0.1) await wait(0.1);
    if (s.text2 && !skip) { g.ui.caption(null); await wait(GAP); g.ui.caption(s.text2); for (let t = 0; t < s.dur * 0.5 - 2.4 && !skip; t += 0.1) await wait(0.1); }
    g.ui.caption(null);
    await g.fadeOut(skip ? 0.4 : FADE_OUT);
  }
  if (!skip) {
    g.ui.letterbox(false);
    await g.ui.titleCard();
  }
  removeEventListener('keydown', onKey);
  removeEventListener('keyup', onUp);
  g.ui.letterbox(false); // before skipHint: the hint stays up while the letterbox is on
  g.ui.skipHint(0);
  g.ui.caption(null);
  cur.shot = null;
  g.cineUpdate = null;
  setFov(g, null);
  g.music.stop(skip ? 1.5 : 4);
  g.state = prevState;
  g.player.enabled = prevEnabled;
}
