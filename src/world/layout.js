// Hand-designed map of the Kestrel Basin. Pure JS (no three.js) so it can also run in node tooling.
// Coordinates: x = east, z = south (north is -z), y = up. Units are meters.
import { makeNoise2D, fbm, ridged, clamp, lerp, smoothstep, hash2 } from './noise.js';

export const GRID = { half: 700, cell: 2 };
GRID.n = (GRID.half * 2) / GRID.cell + 1; // vertices per side
export const PLAY_RADIUS = 575;

export const LAKE = { name: 'Mirror Lake', x: 70, z: -30, r: 105, level: 0, seed: 3 };
export const RESERVOIR = { name: 'Orrin Reservoir', x: 260, z: 270, r: 130, level: -7, seed: 7 };
export const TOWER_FAR = { x: 1500, z: -1050 }; // Halvorsen Lookout (June) — on a far peak

// Points of interest. y is filled in by buildWorld().
export const POI = {
  trailhead: { x: -330, z: 380, label: 'Trailhead' },
  cabin: { x: -150, z: 220, label: 'Kestrel Cabin', rot: 0.35 },
  truck: { x: -168, z: 246 },
  campsite: { x: -60, z: 62, label: 'Old Campsite' },
  repeaterA: { x: -345, z: 25, label: 'Repeater A' },
  carvedTree: { x: -322, z: 46 },
  repeaterB: { x: 40, z: -142, label: 'Repeater B' },
  bridge: { x: 238, z: -172 },
  station: { x: 300, z: -190, label: 'Kestrel Guard Station', rot: -0.2 },
  repeaterC: { x: 345, z: -240, label: 'Repeater C' },
  overlook: { x: 40, z: 322, label: 'Orrin Overlook' },
  town: { x: 165, z: 292, label: 'Old Orrin' },
  steeple: { x: 213, z: 304 },
  dam: { x: 362, z: 372, label: 'Orrin Dam', rot: Math.PI / 4 },
  damHouse: { x: 318, z: 412 },
  mine: { x: -260, z: -376, label: 'Kestrel Mine' },
  burn: { x: 150, z: -330, r: 95, label: 'The \'79 Burn' },
  birchMeadow: { x: -300, z: 70 },
  // side points of interest along the long walks (built in src/world/pois.js)
  woodcamp: { x: -227, z: 158, label: 'Logging Camp' },
  weather: { x: -60, z: 106, label: 'Weather Station' },
  dock: { x: 39, z: 85, label: 'Old Dock' },
  blind: { x: 116.5, z: -170, label: 'Hunting Stand' },
  beaver: { x: 195, z: -137, label: 'Beaver Dam' },
  homestead: { x: -64, z: 266, label: 'Hollis Homestead' },
  orecart: { x: -232, z: -375, label: 'Ore Cart' },
  burntruck: { x: 135.9, z: -357.5, label: 'Burned Truck' },
};

// Clear ground (no trees, bushes or boulders) around structures: radius in metres.
export const CLEARINGS = { woodcamp: 9, weather: 7, dock: 8, blind: 4, beaver: 7, homestead: 13, orecart: 5, burntruck: 7 };

// Worn ground at the side POIs: tints the terrain and thins the grass so the set pieces sit in trodden dirt, wood
// chips, ash or mud instead of standing in untouched meadow. `face` is the point the POI's frame looks at (same as
// facing() in pois.js), `at` an offset in that frame, r the radius in metres, s the strength.
export const GROUND_PATCHES = [
  { k: 'woodcamp', face: [-236, 166], at: [3.4, -2.4], r: 3.4, kind: 'chips' },
  { k: 'woodcamp', face: [-236, 166], at: [-2.6, -2.2], r: 2.8, kind: 'dirt', s: 0.7 },
  { k: 'woodcamp', face: [-236, 166], at: [-4.6, 1.2], r: 1.9, kind: 'ash' },
  { k: 'weather', face: [-76, 98], at: [0, 0], r: 3.1, kind: 'dirt', s: 0.75 },
  { k: 'weather', face: [-76, 98], at: [0, 3.4], r: 1.8, kind: 'dirt', s: 0.6 },
  { k: 'homestead', face: [-70, 276], at: [0, -2.4], r: 2.6, kind: 'dirt', s: 0.75 },
  { k: 'homestead', face: [-70, 276], at: [-4.6, -1.2], r: 1.6, kind: 'dirt', s: 0.6 },
  { k: 'blind', face: [118, -158], at: [0, 1.2], r: 2.3, kind: 'dirt', s: 0.6 },
  { k: 'burntruck', face: [134.3, -351.7], at: [0, 0], r: 6.5, kind: 'ash' },
  { k: 'orecart', face: null, at: [0, 0], r: 4.2, kind: 'gravel', s: 0.7 },
  // the yard (cabin frame, rot 0.35): trodden earth round the fire pit, ash in it, chips at the woodpile, the outhouse path
  { k: 'cabin', face: [-115.71, 313.94], at: [3.5, 12], r: 2.9, kind: 'dirt', s: 0.8 },
  { k: 'cabin', face: [-115.71, 313.94], at: [3.5, 12], r: 1.05, kind: 'ash' },
  { k: 'cabin', face: [-115.71, 313.94], at: [-6.2, -0.6], r: 2.2, kind: 'chips', s: 0.8 },
  { k: 'cabin', face: [-115.71, 313.94], at: [-6, -8], r: 1.7, kind: 'dirt', s: 0.7 },
  // gravel round the relay pads, where the crews worked
  // (wide and full strength: no grass may grow up through the 5 x 3.6 m pad)
  { k: 'repeaterA', face: null, at: [0, 0], r: 6.6, kind: 'gravel', s: 1 },
  { k: 'repeaterB', face: null, at: [0, 0], r: 6.6, kind: 'gravel', s: 1 },
  { k: 'repeaterC', face: null, at: [0, 0], r: 6.6, kind: 'gravel', s: 1 },
  { k: 'damHouse', face: null, at: [4.5, -6], r: 6.6, kind: 'gravel', s: 1 },
];
export const PATCH_COLORS = { dirt: '#6b5a40', chips: '#a07c50', ash: '#3c3834', mud: '#4a3e30', gravel: '#77716a' };
export function patchFrame(k, face) {
  const P = POI[k];
  const rot = face ? Math.atan2(face[0] - P.x, face[1] - P.z) : 0;
  const c = Math.cos(rot), s = Math.sin(rot);
  return (lx, lz) => [P.x + lx * c + lz * s, P.z - lx * s + lz * c];
}
let patchCache = null;
// strongest patch at a point: { m: 0..1, kind }
export function groundPatchAt(x, z) {
  patchCache ||= GROUND_PATCHES.map((g) => { const [px, pz] = patchFrame(g.k, g.face)(g.at[0], g.at[1]); return { ...g, px, pz, s: g.s ?? 1 }; });
  let m = 0, kind = null;
  for (const g of patchCache) {
    const dx = x - g.px, dz = z - g.pz;
    if (Math.abs(dx) > g.r * 1.4 || Math.abs(dz) > g.r * 1.4) continue;
    const wob = 1 + 0.22 * Math.sin(Math.atan2(dz, dx) * 3 + g.px) + 0.12 * Math.sin(Math.atan2(dz, dx) * 7 + g.pz);
    const k = smoothstep(g.r, g.r * 0.45, Math.hypot(dx, dz) * wob) * g.s;
    if (k > m) { m = k; kind = g.kind; }
  }
  return { m, kind };
}

// Trails. Control points get Catmull-Rom smoothed.
export const PATHS = [
  { id: 'road', width: 4.2, kind: 'road', pts: [[-420, 500], [-385, 445], [-330, 380], [-275, 335], [-215, 285], [-172, 248], [-150, 232], [-146, 230]] },
  { id: 'ridge', width: 1.8, kind: 'trail', pts: [[-146, 230], [-170, 214], [-190, 196], [-232, 170], [-262, 132], [-292, 92], [-318, 58], [-340, 30]] },
  { id: 'lake', width: 1.8, kind: 'trail', pts: [[-146, 230], [-128, 205], [-122, 182], [-98, 140], [-76, 98], [-62, 66], [-48, 22], [-30, -30], [-12, -80], [10, -118], [38, -138]] },
  { id: 'station', width: 1.7, kind: 'trail', pts: [[38, -138], [80, -152], [130, -160], [180, -166], [238, -172], [268, -180], [290, -177], [314, -186], [326, -214], [343, -236]] },
  { id: 'reservoir', width: 1.8, kind: 'trail', pts: [[-146, 230], [-108, 252], [-60, 282], [-10, 306], [38, 318], [86, 312], [128, 296], [160, 290], [200, 282], [240, 290]] },
  { id: 'damtrail', width: 1.8, kind: 'trail', pts: [[160, 290], [150, 340], [170, 398], [200, 405], [235, 404], [265, 404], [292, 407], [310, 412]] },
  { id: 'mine', width: 1.6, kind: 'trail', pts: [[290, -177], [270, -230], [262, -262], [205, -318], [140, -350], [70, -362], [0, -372], [-80, -384], [-160, -380], [-215, -376], [-258, -374]] },
  { id: 'ridgemine', width: 1.4, kind: 'trail', pts: [[-340, 30], [-352, -40], [-352, -120], [-338, -210], [-310, -290], [-282, -350], [-262, -372]] },
  { id: 'lakeshore', width: 1.3, kind: 'trail', pts: [[-48, 22], [-20, 60], [30, 92], [90, 96], [130, 70], [160, 30], [178, -20], [168, -70], [160, -110], [180, -166]] },
];

export const CREEKS = [
  { id: 'kestrel', width: 3.2, pts: [[600, -660], [520, -540], [440, -440], [380, -350], [310, -268], [262, -205], [238, -172], [200, -140], [160, -112], [128, -96]], end: 0.15 },
  { id: 'outlet', width: 2.6, pts: [[118, 58], [138, 100], [162, 132], [186, 152], [205, 166]], end: -7.0 },
  // below the dam: seepage from the outlet at its foot runs down the canyon floor, over the edge (CANYON) in a fall,
  // and on down the valley as a stream far below
  { id: 'spillway', width: 0.9, pts: [[367.5, 377.5], [371, 381], [375, 385], [382, 396], [388, 406], [395, 416], [402, 425], [408, 433], [412, 440], [416, 446], [423, 455], [429, 465], [436, 474], [446, 481], [457, 486], [468, 491], [477, 498], [484, 508], [486, 520]], end: -86 },
];

// The canyon below the dam ends in a cliff: past the brink (B, across the flow `dir`) the floor drops ~35 m to a plunge
// pool and the stream below. The canyon floor up to the brink is walkable even past PLAY_RADIUS; the brink itself
// stops you (canyonWalk), so the edge of the world there is a real edge, not a voice telling you to turn back.
export const CANYON = { B: [411, 438], dir: [0.573, 0.819], half: 42, top: -12, below: -62 };
export function canyonFrame(x, z) {
  const dx = x - CANYON.B[0], dz = z - CANYON.B[1], [ux, uz] = CANYON.dir;
  return { s: dx * ux + dz * uz, l: dx * uz - dz * ux, r: Math.hypot(dx, dz) };
}
// 'in' on the canyon floor between the dam and the brink, 'edge' at the brink (don't step further), else null
export function canyonWalk(x, z) {
  const { s, l } = canyonFrame(x, z);
  if (Math.abs(l) > CANYON.half + 6 || s < -95) return null;
  return s > -1.4 ? 'edge' : 'in';
}

export const MEADOWS = [
  { x: -150, z: 222, r: 46 },
  { x: -300, z: 70, r: 55 },
  { x: -20, z: 120, r: 40 },
  { x: 110, z: 90, r: 38 },
  { x: 300, z: -185, r: 32 },
  { x: -330, z: 375, r: 30 },
  { x: 40, z: 318, r: 28 },
  { x: -240, z: -372, r: 26 },
];

// Flattened pads around structures (target height computed from the raw terrain).
const PADS = [
  { k: 'cabin', r: 24, f: 14 }, { k: 'station', r: 16, f: 12 }, { k: 'campsite', r: 9, f: 8 },
  { k: 'repeaterA', r: 8, f: 8 }, { k: 'repeaterB', r: 6, f: 6 }, { k: 'repeaterC', r: 8, f: 8 },
  { k: 'trailhead', r: 14, f: 10 }, { k: 'overlook', r: 7, f: 6 }, { k: 'mine', r: 9, f: 6 },
  { k: 'damHouse', r: 9, f: 8 },
  { k: 'woodcamp', r: 6, f: 7 }, { k: 'weather', r: 5, f: 6 }, { k: 'homestead', r: 9, f: 8 }, { k: 'blind', r: 3, f: 4 },
  { k: 'burntruck', r: 6, f: 7 },
];

const BUILDING_PADS = { cabin: 12, station: 9, damHouse: 6 };

// Gorges/valleys that cut through the mountain rim (for views out of the basin).
const VALLEYS = [
  { a: [330, 340], b: [900, 960], w: 70, drop: 75 },
  { a: [-330, 380], b: [-820, 960], w: 90, drop: 10 },
];

// Mine tunnel (in local frame: entrance at mouth, extends toward -z).
export const MINE = {
  mouth: { x: -260, z: -390 },
  length: 40,
  width: 3.2,
  height: 3.0,
  chamber: { len: 18, w: 12, h: 4.4 },
  flare: 3, // the tunnel opens into the chamber over this many metres
};

// Walkable half-width of the mine at local z (0 at the mouth, negative into the hill): tunnel, flare, chamber.
export function mineHalfWidth(lz) {
  if (lz >= -MINE.length) return MINE.width / 2;
  const u = Math.min(1, (-MINE.length - lz) / MINE.flare), t = u * u * (3 - 2 * u);
  return MINE.width / 2 + (MINE.chamber.w / 2 - MINE.width / 2) * t;
}
// Inverse of mineHalfWidth over the flare: the most +z local z where the half-width reaches hw (null if never).
export function mineZForHalfWidth(hw) {
  if (hw <= MINE.width / 2) return 0;
  if (hw > MINE.chamber.w / 2) return null;
  const t = (hw - MINE.width / 2) / (MINE.chamber.w / 2 - MINE.width / 2);
  let a = 0, b = 1;
  for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (m * m * (3 - 2 * m) < t) a = m; else b = m; }
  return -MINE.length - b * MINE.flare;
}

const nA = makeNoise2D(11);
const nB = makeNoise2D(23);
const nC = makeNoise2D(37);
const nD = makeNoise2D(51);
const nE = makeNoise2D(73);
const nF = makeNoise2D(89); // mountain domain warp
const nG = makeNoise2D(97); // crag detail

// Eyes that must see June's cab (x, eye height, z) and a conservative cab height to aim the col at.
const SIGHT_EYES = [[-150, 0.5, 220], [-20, 4, 120], [90, 3, 96]];
const SIGHT_CAB_Y = 470;

// Mountain peaks beyond the play area. Each one is a pyramid: 3-5 planar faces that meet in knife-edge aretes,
// slightly concave (steep near the summit, flaring at the foot) and fluted by couloirs. Ranges are the union
// (max) of neighbouring pyramids, so they meet in sharp V-shaped cols instead of blending into noisy hills.
// Kept out of the valley gorges, clear of the lookout peak and off the sightlines to June's cab.
const SIGHT_FROM = [[-150, 220], [-20, 120], [90, 96], [-116, 177]]; // cabin, meadow, lake shore, intro camera
function makePeak(rnd, x, z, H, s, k, ph) {
  const nx = [], nz = [], sl = [];
  for (let f = 0; f < k; f++) {
    const a = ph + (f / k) * Math.PI * 2 + (rnd() - 0.5) * (Math.PI * 2 / k) * 0.4;
    nx.push(Math.cos(a)); nz.push(Math.sin(a)); sl.push(s * (0.75 + rnd() * 0.5));
  }
  const reach = H / Math.min(...sl) + 2; // farthest a face reaches before it meets the ground
  return { x, z, H, k, nx, nz, sl, reach, gam: 1.25 + rnd() * 0.35, gully: 0.05 + rnd() * 0.05, ph: rnd() * 100 };
}
// Mountain ranges: crest lines (an inner ring around the basin, broken where the two gorges leave it and where the
// sightline to the lookout passes; long ranges running outward, one of them carrying Halvorsen Lookout; side spurs).
// Between them lie broad, low, forested valleys. The two gorges out of the basin continue as valleys.
export const RANGES = (() => {
  let seed = 919;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const out = [];
  const polar = (a, R) => [Math.cos(a) * R, (Math.sin(a) * R) / 1.08];
  const deg = Math.PI / 180;
  // inner ring, in arcs between the gaps (angles measured as atan2(z*1.08, x))
  const gaps = [47, 131, -35].map((a) => a * deg), gapW = 15 * deg;
  const ring = [];
  for (let a = -180; a < 180; a += 7) {
    const r = a * deg;
    const gap = gaps.some((g) => Math.abs(Math.atan2(Math.sin(r - g), Math.cos(r - g))) < gapW);
    if (gap) { if (ring.length > 1) out.push({ pts: ring.splice(0), w: 430, amp: 0.85 }); ring.length = 0; continue; }
    ring.push(polar(r, 1020 + nF(a * 0.05, 3.7) * 120));
  }
  if (ring.length > 1) { out[0].pts.unshift(...ring); } // wrap the last arc onto the first
  // long ranges heading outward (between the valleys), wandering a little
  const spokes = [-35, -92, -148, 168, 89, 8];
  for (const [si, a0] of spokes.entries()) {
    const pts = [];
    let a = a0 * deg;
    const R0 = a0 === -35 ? 1500 : 1150;
    for (let R = R0; R <= 5200; R += 260) {
      a += nF(si * 7.1, R * 0.0006) * 0.09;
      pts.push(polar(a, R));
    }
    out.push({ pts, w: 620, amp: 1.15 });
    // side spurs, alternating sides
    for (let k = 0; k < 3; k++) {
      const i = 2 + k * 4 + ((rnd() * 2) | 0);
      if (i >= pts.length - 1) break;
      const [bx, bz] = pts[i], [nx, nz] = pts[i + 1];
      const dir = Math.atan2(nz - bz, nx - bx) + (k % 2 ? 1 : -1) * (45 + rnd() * 25) * deg;
      const len = 900 + rnd() * 700, sp = [];
      for (let t = 0; t <= len; t += 220) sp.push([bx + Math.cos(dir) * t, bz + Math.sin(dir) * t]);
      out.push({ pts: sp, w: 430, amp: 0.8 });
    }
  }
  // an outer cross range tying the far ends together on the north side
  {
    const pts = [];
    for (let a = -170; a <= -10; a += 8) pts.push(polar(a * deg, 4300 + nF(a * 0.04, 9.1) * 300));
    out.push({ pts, w: 560, amp: 1.0 });
  }
  return out;
})();
// Range raster (50 m): m = how much of a range this point lies on (0 in a valley floor, 1 on a crest), a = crest amplitude.
const RR = (() => {
  const cell = 50, half = 5800, n = (2 * half) / cell + 1;
  const m = new Float32Array(n * n), a = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * cell - half, z = j * cell - half;
    let best = 0, amp = 0;
    for (const r of RANGES) {
      for (let s = 0; s < r.pts.length - 1; s++) {
        const [ax, az] = r.pts[s], [bx, bz] = r.pts[s + 1];
        if (Math.abs(x - ax) > r.w + 300 && Math.abs(x - bx) > r.w + 300) continue;
        const [d] = distSeg(x, z, ax, az, bx, bz);
        const v = smoothstep(r.w, r.w * 0.2, d + nE(x * 0.002, z * 0.002) * 120);
        if (v > best) best = v;
        if (v > 0.05) amp = Math.max(amp, r.amp * v);
      }
    }
    m[j * n + i] = best; a[j * n + i] = best > 0 ? amp / best : 0;
  }
  return { cell, half, n, m, a };
})();
export function rangeAt(x, z) {
  const fx = (x + RR.half) / RR.cell, fz = (z + RR.half) / RR.cell;
  if (fx < 0 || fz < 0 || fx >= RR.n - 1 || fz >= RR.n - 1) return [0, 0];
  const ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz, i = iz * RR.n + ix;
  const bl = (A) => (A[i] * (1 - tx) + A[i + 1] * tx) * (1 - tz) + (A[i + RR.n] * (1 - tx) + A[i + RR.n + 1] * tx) * tz;
  return [bl(RR.m), bl(RR.a)];
}

export const PEAKS = (() => {
  const out = [];
  let seed = 4242;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const SP = 230;
  const ok = (x, z, reach) => {
    if (VALLEYS.some((v) => distSeg(x, z, v.a[0], v.a[1], v.b[0], v.b[1])[0] < v.w * 1.3 + reach * 0.55)) return false;
    if (Math.hypot(x - TOWER_FAR.x, z - TOWER_FAR.z) < 330 + reach * 0.5) return false;
    return !SIGHT_FROM.some(([sx, sz]) => distSeg(x, z, sx, sz, TOWER_FAR.x, TOWER_FAR.z)[0] < reach * 0.75 + 50);
  };
  // crest summits along every range, two aretes running along the crest so the range reads as one ridge line
  for (const r of RANGES) {
    for (let s = 0; s < r.pts.length - 1; s++) {
      const [ax, az] = r.pts[s], [bx, bz] = r.pts[s + 1];
      const dir = Math.atan2(bz - az, bx - ax), len = Math.hypot(bx - ax, bz - az);
      for (let t = rnd() * 120; t < len; t += 150 + rnd() * 120) {
        const x = ax + Math.cos(dir) * t, z = az + Math.sin(dir) * t;
        const R = Math.hypot(x, z * 1.08);
        const H = (170 + rnd() * 170) * r.amp * (0.75 + 0.5 * smoothstep(900, 3000, R)) * (rnd() < 0.12 ? 1.4 : 1);
        const s4 = 1.0 + rnd() * 0.45;
        if (R > 5400 || R < 640 + (H / s4) * 0.3) continue;
        const p = makePeak(rnd, x + (rnd() - 0.5) * 60, z + (rnd() - 0.5) * 60, H, s4, 4, dir + Math.PI / 4 + (rnd() - 0.5) * 0.3);
        if (ok(p.x, p.z, p.reach)) out.push(p);
      }
    }
  }
  // the flanks: smaller pyramids, only on the ranges (valley floors stay open)
  for (let gz = -6600; gz <= 6600; gz += SP) for (let gx = -6600; gx <= 6600; gx += SP) {
    const x = gx + (rnd() - 0.5) * SP * 0.9, z = gz + (rnd() - 0.5) * SP * 0.9;
    const R = Math.hypot(x, z * 1.08);
    const [m0, amp0] = rangeAt(x, z), wall = smoothstep(4600, 5800, R); // the distant wall beyond the ranges
    const m = Math.max(m0, wall), amp = Math.max(amp0, wall);
    const grow = smoothstep(700, 2200, R);
    const H = (110 + rnd() * 150) * (0.7 + 0.5 * grow) * (0.35 + 0.65 * m) * Math.max(0.8, amp), s = 1.05 + rnd() * 0.5;
    const k = rnd() < 0.3 ? 3 : rnd() < 0.75 ? 4 : 5, ph = rnd() * 6.283;
    const keep = rnd() < 0.9 * smoothstep(0.15, 0.6, m) + 0.03;
    if (!keep || R > 6600 || R < 610 + (H / s) * 0.3) continue;
    const p = makePeak(rnd, x, z, H, s, k, ph);
    if (!ok(x, z, p.reach)) continue;
    out.push(p);
    // a shoulder summit on one of the aretes (between two adjacent faces)
    if (rnd() < 0.55) {
      const f = (rnd() * k) | 0, g = (f + 1) % k;
      const ax = p.nx[f] + p.nx[g], az = p.nz[f] + p.nz[g], al = Math.hypot(ax, az) || 1;
      const d = p.reach * (0.32 + rnd() * 0.2);
      const q = makePeak(rnd, x + (ax / al) * d, z + (az / al) * d, H * (0.5 + rnd() * 0.2), s * (0.9 + rnd() * 0.3), rnd() < 0.5 ? 3 : 4, rnd() * 6.283);
      if (ok(q.x, q.z, q.reach) && Math.hypot(q.x, q.z * 1.08) > 610 + q.reach * 0.3) out.push(q);
    }
  }
  return out;
})();
// Halvorsen Lookout: the tower stands on a broad flat shoulder (a pyramid clipped at LOOKOUT_TOP, ~50 m across: wide
// enough that the coarse far-terrain mesh is truly flat under it), and the real summit rises behind it, away from the
// basin, so the lookout is not perched on the very top of a bald cone.
const LOOKOUT_TOP = 464.5;
const LOOKOUT_PEAK = (() => {
  let seed = 77;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  // H is the full height above sea level so its foot lies below the ground everywhere (no cliff at the rim)
  const p = makePeak(rnd, TOWER_FAR.x, TOWER_FAR.z, LOOKOUT_TOP + 50 + 5, 0.95, 4, 0.5);
  p.gam = 1.25;
  p.gully = 0.035;
  return p;
})();
const LOOKOUT_SUMMIT = (() => {
  let seed = 177;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  // away from the basin and off to one side, so from below the tower stands on the left shoulder of the peak
  const a = Math.atan2(TOWER_FAR.z - 220, TOWER_FAR.x + 150) + 0.75, dx = Math.cos(a), dz = Math.sin(a);
  const p = makePeak(rnd, TOWER_FAR.x + dx * 160, TOWER_FAR.z + dz * 160, LOOKOUT_TOP + 100 + 5, 1.05, 3, 1.9);
  p.gam = 1.35;
  return p;
})();
export const LOOKOUT = { x: TOWER_FAR.x, z: TOWER_FAR.z, top: LOOKOUT_TOP, flat: 48, summit: LOOKOUT_SUMMIT };

// Spatial buckets so a height sample only tests the peaks whose footprint can reach it.
const PB = { cell: 300, map: new Map() };
for (const [i, p] of PEAKS.entries()) {
  for (let cz = Math.floor((p.z - p.reach) / PB.cell); cz <= Math.floor((p.z + p.reach) / PB.cell); cz++)
    for (let cx = Math.floor((p.x - p.reach) / PB.cell); cx <= Math.floor((p.x + p.reach) / PB.cell); cx++) {
      const key = cx * 65536 + cz;
      if (!PB.map.has(key)) PB.map.set(key, []);
      PB.map.get(key).push(i);
    }
}

// Height of one pyramid above its foot (0 outside its footprint).
function pyramid(p, x, z) {
  const dx = x - p.x, dz = z - p.z;
  if (dx * dx + dz * dz > p.reach * p.reach) return 0;
  let u1 = -1e9, u2 = -1e9, f1 = 0;
  for (let f = 0; f < p.k; f++) {
    const u = (dx * p.nx[f] + dz * p.nz[f]) * p.sl[f]; // drop below the summit along face f (planar)
    if (u > u1) { u2 = u1; u1 = u; f1 = f; } else if (u > u2) u2 = u;
  }
  // rounded aretes: a smooth max over the two steepest faces softens the crease over ~SOFT m instead of a knife edge
  const SOFT = 14, hk = Math.max(0, SOFT - (u1 - u2)) / SOFT, us = u1 + hk * hk * SOFT * 0.25;
  if (us >= p.H) return 0;
  const t = 1 - Math.max(0, us) / p.H;
  let h = p.H * Math.pow(t, p.gam);
  // couloirs run straight down each face; they fade out toward the aretes and the summit so the edges stay crisp
  const lat = -dx * p.nz[f1] + dz * p.nx[f1], down = Math.max(0, u1) / p.sl[f1];
  const n = nG(lat * 0.0065 + p.ph + f1 * 17.3, down * 0.002);
  const cut = Math.pow(1 - Math.abs(n), 3);
  const edge = smoothstep(0, 32, u1 - u2), mid = smoothstep(0.98, 0.8, t) * smoothstep(0.0, 0.25, t);
  h -= p.H * p.gully * cut * edge * mid;
  return h;
}

// Union of all pyramids at (x, z).
function peakField(x, z) {
  const list = PB.map.get(Math.floor(x / PB.cell) * 65536 + Math.floor(z / PB.cell));
  let h = 0;
  if (list) for (const i of list) {
    const v = pyramid(PEAKS[i], x, z);
    if (v <= 0) continue;
    // smooth union: neighbouring peaks meet in rounded cols rather than a hard V
    const k = 22, d = Math.abs(v - h);
    h = Math.max(v, h) + (d < k ? ((k - d) * (k - d)) / (4 * k) : 0);
  }
  return h;
}


function distSeg(px, pz, ax, az, bx, bz) {
  const vx = bx - ax, vz = bz - az;
  const wx = px - ax, wz = pz - az;
  const t = clamp((wx * vx + wz * vz) / (vx * vx + vz * vz), 0, 1);
  const dx = wx - vx * t, dz = wz - vz * t;
  return [Math.sqrt(dx * dx + dz * dz), t];
}

export function catmull(pts, step = 3) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const n = Math.max(2, Math.ceil(len / step));
    for (let j = 0; j < n; j++) {
      const t = j / n, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1].slice());
  return out;
}

function waterShapeD(body, x, z) {
  const dx = x - body.x, dz = z - body.z;
  const a = Math.atan2(dz, dx);
  const wob = 1 + 0.16 * Math.sin(a * 3 + body.seed) + 0.09 * Math.sin(a * 5 + body.seed * 2.1) + 0.05 * nE(Math.cos(a) * 2 + body.seed, Math.sin(a) * 2);
  return Math.sqrt(dx * dx + dz * dz) / (body.r * wob);
}

// ----------------------------------------------------------------------------
// Rasters (computed once)
const W = { built: false };

function rasterIndex(x, z) {
  const fx = (x + GRID.half) / GRID.cell, fz = (z + GRID.half) / GRID.cell;
  return [fx, fz];
}

function bilinear(arr, x, z, outside = 0) {
  const n = GRID.n;
  const [fx, fz] = rasterIndex(x, z);
  if (fx < 0 || fz < 0 || fx >= n - 1 || fz >= n - 1) return outside;
  const ix = fx | 0, iz = fz | 0;
  const tx = fx - ix, tz = fz - iz;
  const i = iz * n + ix;
  const a = arr[i], b = arr[i + 1], c = arr[i + n], d = arr[i + n + 1];
  return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
}

function rasterizePolyline(pts, maxR, dist, param, extra, extraVal, cumLen) {
  const n = GRID.n;
  for (let s = 0; s < pts.length - 1; s++) {
    const [ax, az] = pts[s], [bx, bz] = pts[s + 1];
    const minX = Math.min(ax, bx) - maxR, maxX = Math.max(ax, bx) + maxR;
    const minZ = Math.min(az, bz) - maxR, maxZ = Math.max(az, bz) + maxR;
    const i0 = Math.max(0, Math.floor((minX + GRID.half) / GRID.cell)), i1 = Math.min(n - 1, Math.ceil((maxX + GRID.half) / GRID.cell));
    const j0 = Math.max(0, Math.floor((minZ + GRID.half) / GRID.cell)), j1 = Math.min(n - 1, Math.ceil((maxZ + GRID.half) / GRID.cell));
    for (let j = j0; j <= j1; j++) {
      const z = j * GRID.cell - GRID.half;
      for (let i = i0; i <= i1; i++) {
        const x = i * GRID.cell - GRID.half;
        const [d, t] = distSeg(x, z, ax, az, bx, bz);
        const idx = j * n + i;
        if (d < dist[idx]) {
          dist[idx] = d;
          if (param) param[idx] = cumLen ? lerp(cumLen[s], cumLen[s + 1], t) : 0;
          if (extra) extra[idx] = extraVal;
        }
      }
    }
  }
}

function rawHeight(x, z, opts = {}) {
  const R = Math.hypot(x, z * 1.08);
  // Regional tilt: high to the northwest, low toward the southeast reservoir.
  let h = 7 + (-x * 0.012 - z * 0.022) * (1 - 0.7 * smoothstep(1200, 4000, R));
  h += fbm(nA, x * 0.0032, z * 0.0032, 4) * 15;
  const pathM = opts.pathM || 0;
  h += fbm(nB, x * 0.017, z * 0.017, 3) * 2.4 * (1 - pathM * 0.75);
  h += nC(x * 0.09, z * 0.09) * 0.22 * (1 - pathM);

  // Birch Ridge
  {
    const [d, t] = distSeg(x, z, -440, -130, -265, 175);
    const along = Math.sin(t * Math.PI) * 0.6 + 0.4;
    h += 40 * along * Math.exp(-((d / 62) ** 2)) * (0.85 + 0.15 * nD(x * 0.01, z * 0.01));
  }
  // Station hill, overlook bluff, rocky point at Repeater B
  h += 16 * Math.exp(-(((x - 352) ** 2 + (z + 250) ** 2) / (55 * 55)));
  h += 9 * Math.exp(-(((x - 40) ** 2 + (z - 328) ** 2) / (34 * 34)));
  h += 5 * Math.exp(-(((x - 40) ** 2 + (z + 146) ** 2) / (16 * 16)));

  // Mountain rim
  let rim = smoothstep(380, 690, R);
  let valleyCut = 0;
  for (const v of VALLEYS) {
    const [d, t] = distSeg(x, z, v.a[0], v.a[1], v.b[0], v.b[1]);
    const m = smoothstep(v.w * 1.6, v.w * 0.4, d) * smoothstep(-0.05, 0.02, t);
    rim *= 1 - m * 0.92;
    valleyCut = Math.max(valleyCut, m * v.drop * smoothstep(0.0, 0.35, t));
  }
  const ridgeN = ridged(nD, x * 0.0021 + 3.1, z * 0.0021, 5);
  // beyond the play area the rim becomes a range of pyramidal peaks on a lower massif; inside (R < 560) nothing changes
  const g = smoothstep(560, 720, R);
  let rimShape = 230 * ridgeN;
  if (g > 0) {
    const wx = x + 110 * fbm(nF, x * 0.0016, z * 0.0016, 3), wz = z + 110 * fbm(nF, x * 0.0016 + 41.3, z * 0.0016 - 17.9, 3);
    const rw = ridged(nD, wx * 0.0021 + 3.1, wz * 0.0021, 4);
    // the massif only stands under the ranges; between them the ground falls to broad U-shaped valley floors
    const [m] = rangeAt(x, z);
    const on = Math.max(m, smoothstep(1250, 820, R), smoothstep(4600, 5800, R));
    const floor = -58 + 14 * fbm(nB, x * 0.0012, z * 0.0012, 2);
    rimShape = lerp(rimShape, lerp(floor, 120 * Math.pow(rw, 1.5) + 40 * m, on), g);
  }
  h += rim * (70 + rimShape + 60 * fbm(nE, x * 0.001, z * 0.001, 2) * (g > 0 ? 0.5 + 0.5 * smoothstep(0.1, 0.6, Math.max(rangeAt(x, z)[0], smoothstep(1250, 820, R), smoothstep(4600, 5800, R))) : 1));
  h -= valleyCut;
  if (g > 0) {
    // a broad saddle in the massif so June's lit cab stays in view from the porch, the meadow and the lake shore
    // (the peaks themselves keep clear of these sightlines), then the peaks, then a steep safety clip for their feet
    const col = (flank, slack) => {
      for (const [ex, ey, ez] of SIGHT_EYES) {
        const [d, t] = distSeg(x, z, ex, ez, TOWER_FAR.x, TOWER_FAR.z);
        if (t < 0.08 || t > 0.9) continue;
        const cap = ey + (SIGHT_CAB_Y - ey) * t - slack + Math.max(0, d - 30) * flank;
        if (h > cap) h = lerp(h, cap, g * smoothstep(0.9, 0.8, t));
      }
    };
    col(0.32, 25);
    h += g * peakField(x, z);
    col(1.1, 10);
  }
  // Far lookout peak
  // (tall enough that June's cab clears the rim from the cabin, lake and meadows; flat summit for the tower)
  const lp = pyramid(LOOKOUT_PEAK, x, z);
  if (lp > 0) h = Math.max(h, Math.min(LOOKOUT_TOP, lp - 5));
  const ls = pyramid(LOOKOUT_SUMMIT, x, z);
  if (ls > 0) h = Math.max(h, ls - 5);

  // the falls below the dam: past the brink the canyon floor drops to the plunge pool (and joins the valley further on)
  {
    const { s, l, r } = canyonFrame(x, z);
    // above the brink a gently falling gravel floor (the creek runs on it at a walking grade, not down a ramp)
    if (s > -95 && s < 1 && Math.abs(l) < CANYON.half + 20) {
      const m = smoothstep(CANYON.half + 20, CANYON.half - 4, Math.abs(l)) * smoothstep(-95, -60, s);
      const fill = CANYON.top - s * 0.11 + 0.5 * nC(x * 0.1, z * 0.1);
      if (h < fill) h = lerp(h, fill, m);
    }
    if (r < 200 && s > -2) {
      const m = smoothstep(-0.5, 2.5, s) * smoothstep(CANYON.half + 14, CANYON.half - 8, Math.abs(l)) * smoothstep(200, 150, r);
      const floor = CANYON.below + 1.6 * nC(x * 0.08, z * 0.08) - Math.max(0, s - 30) * 0.25;
      if (h > floor) h = lerp(h, floor, m);
    }
  }
  // Cliff behind the mine
  {
    const wx = smoothstep(-350, -300, x) * smoothstep(-160, -210, x) * smoothstep(-1000, -800, z); // ends under the rim
    h += wx * smoothstep(-388, -402, z) * 28;
    h += wx * smoothstep(-400, -470, z) * 30;
  }
  return h;
}

function carveWater(h, x, z) {
  // Mirror Lake
  {
    const d = waterShapeD(LAKE, x, z);
    if (d < 1.7) {
      h = lerp(h, LAKE.level + 1.4 + (d - 1) * 4, smoothstep(1.7, 1.0, d));
      if (d < 1.1) {
        const t = clamp((1.07 - d) / 0.55, 0, 1);
        h -= Math.pow(t, 0.75) * 10;
      }
    }
  }
  // Reservoir (drawn down; a pale "bathtub ring" sits above the waterline)
  {
    const d = waterShapeD(RESERVOIR, x, z);
    if (d < 1.8) {
      h = lerp(h, RESERVOIR.level + 2.0 + (d - 1) * 12, smoothstep(1.8, 1.0, d));
      if (d < 1.12) {
        const t = clamp((1.1 - d) / 0.6, 0, 1);
        h -= Math.pow(t, 0.7) * 16;
      }
      // Exposed flats of the drowned town
      const dt = Math.hypot(x - POI.town.x, z - POI.town.z);
      const m = smoothstep(62, 30, dt);
      if (m > 0) h = lerp(h, RESERVOIR.level + 0.55 + nC(x * 0.05, z * 0.05) * 0.25, m);
    }
  }
  return h;
}

export function buildWorld() {
  if (W.built) return W;
  const n = GRID.n, N = n * n;
  const pathDist = new Float32Array(N).fill(999);
  const pathKind = new Uint8Array(N);
  const creekDist = new Float32Array(N).fill(999);
  const creekS = new Float32Array(N);
  const creekId = new Uint8Array(N);

  const pathS = new Float32Array(N);
  const pathId = new Uint8Array(N);
  W.paths = PATHS.map((p) => {
    const line = catmull(p.pts, 3);
    const cum = [0];
    for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
    return { ...p, line, cum };
  });
  W.paths.forEach((p, pi) => rasterizePolyline(p.line, p.width + 18, pathDist, pathS, pathId, pi + 1, p.cum));
  for (let i = 0; i < N; i++) if (pathId[i]) pathKind[i] = W.paths[pathId[i] - 1].kind === 'road' ? 2 : 1;

  // Creek beds: sample raw terrain along the line, enforce a monotonic descent.
  W.creeks = CREEKS.map((c, ci) => {
    const line = catmull(c.pts, 3);
    const cum = [0];
    for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
    let bed = line.map(([x, z]) => carveWater(rawHeight(x, z), x, z) - 1.0);
    bed[bed.length - 1] = Math.min(bed[bed.length - 1], c.end - 0.6);
    for (let i = 1; i < bed.length; i++) bed[i] = Math.min(bed[i], bed[i - 1] - 0.02);
    // gentle smoothing (keeps monotonic)
    for (let k = 0; k < 6; k++) for (let i = 1; i < bed.length - 1; i++) bed[i] = Math.min(bed[i - 1], (bed[i - 1] + bed[i] * 2 + bed[i + 1]) / 4);
    rasterizePolyline(line, c.width + 14, creekDist, creekS, creekId, ci + 1, cum);
    return { ...c, line, cum, bed, total: cum[cum.length - 1] };
  });

  W.pathDist = pathDist; W.pathKind = pathKind;
  W.creekDist = creekDist; W.creekS = creekS; W.creekId = creekId;

  // Pad targets
  for (const p of PADS) {
    const poi = POI[p.k];
    p.x = poi.x; p.z = poi.z;
    p.h = carveWater(rawHeight(p.x, p.z), p.x, p.z);
  }
  POI.mine.floor = PADS.find((p) => p.k === 'mine').h;

  const height = new Float32Array(N);
  for (let j = 0; j < n; j++) {
    const z = j * GRID.cell - GRID.half;
    for (let i = 0; i < n; i++) {
      const x = i * GRID.cell - GRID.half;
      const idx = j * n + i;
      height[idx] = composeHeight(x, z, pathDist[idx], pathKind[idx], creekDist[idx], creekS[idx], creekId[idx]);
    }
  }
  W.height = height;
  gradeTrails(height, pathDist, pathS, pathId, creekDist);
  W.built = true;

  for (const k of Object.keys(POI)) POI[k].y = heightAt(POI[k].x, POI[k].z);
  POI.mine.y = POI.mine.floor;
  return W;
}

// Give every trail a smooth longitudinal profile (no cliffs at pad edges) and blend the ground toward it.
function gradeTrails(height, pathDist, pathS, pathId, creekDist) {
  const n = GRID.n;
  const sample = (x, z) => {
    const i = Math.round((x + GRID.half) / GRID.cell), j = Math.round((z + GRID.half) / GRID.cell);
    return height[Math.max(0, Math.min(n - 1, j)) * n + Math.max(0, Math.min(n - 1, i))];
  };
  const cells = W.paths.map(() => []);
  for (let idx = 0; idx < height.length; idx++) if (pathId[idx]) cells[pathId[idx] - 1].push(idx);
  // Grade trails in order; later trails sample the already-graded ground so junctions agree.
  W.paths.forEach((p, pi) => {
    let prof = p.line.map(([x, z]) => sample(x, z));
    const L = prof.length;
    for (let k = 0; k < 30; k++) {
      const next = prof.slice();
      for (let i = 1; i < L - 1; i++) {
        let s = 0, c = 0;
        for (let o = -4; o <= 4; o++) { s += prof[Math.max(0, Math.min(L - 1, i + o))]; c++; }
        next[i] = s / c;
      }
      prof = next;
    }
    const maxG = 0.42;
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 1; i < L - 1; i++) { const ds = p.cum[i] - p.cum[i - 1]; prof[i] = clamp(prof[i], prof[i - 1] - maxG * ds, prof[i - 1] + maxG * ds); }
      for (let i = L - 2; i >= 1; i--) { const ds = p.cum[i + 1] - p.cum[i]; prof[i] = clamp(prof[i], prof[i + 1] - maxG * ds, prof[i + 1] + maxG * ds); }
    }
    p.profile = prof;
    const w = p.width + 0.6;
    for (const idx of cells[pi]) {
      const d = pathDist[idx];
      if (d > w + 17) continue;
      let lo = 0, hi = p.cum.length - 1;
      const sv = pathS[idx];
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p.cum[m] < sv) lo = m; else hi = m; }
      const t = clamp((sv - p.cum[lo]) / Math.max(1e-3, p.cum[hi] - p.cum[lo]), 0, 1);
      const target = lerp(prof[lo], prof[hi], t);
      // the bank widens with the height it has to make up (a 1:1.3 batter at most), so a cut or fill reads as a
      // sloping bank, not a wall
      const bank = clamp(Math.abs(height[idx] - target) * 1.3, 5, 17);
      let m = smoothstep(w + bank, w, d) * smoothstep(4.5, 9, creekDist[idx]); // keep creek channels open
      const cx = (idx % n) * GRID.cell - GRID.half, cz = Math.floor(idx / n) * GRID.cell - GRID.half;
      for (const pd of PADS) { if (!BUILDING_PADS[pd.k]) continue; const dd = Math.hypot(cx - pd.x, cz - pd.z); const R = BUILDING_PADS[pd.k]; if (dd < R) m *= smoothstep(R * 0.7, R, dd); } // never re-shape building footprints
      height[idx] = lerp(height[idx], target, m);
    }
  });
}

function creekBed(id, s) {
  const c = W.creeks[id - 1];
  const cum = c.cum;
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] < s) lo = m; else hi = m; }
  const t = clamp((s - cum[lo]) / Math.max(1e-3, cum[hi] - cum[lo]), 0, 1);
  return lerp(c.bed[lo], c.bed[hi], t);
}

function composeHeight(x, z, pd, pk, cd, cs, cid) {
  const pathW = pk === 2 ? 4.2 : 1.8;
  const pathM = pd < 900 ? smoothstep(pathW + 3, pathW * 0.5, pd) : 0;
  let h = rawHeight(x, z, { pathM });
  h = carveWater(h, x, z);
  // pads
  for (const p of PADS) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.r + p.f) h = lerp(h, p.h, smoothstep(p.r + p.f, p.r, d));
  }
  // creek channel
  if (cid > 0 && cd < 20) {
    const c = CREEKS[cid - 1];
    const bed = creekBed(cid, cs);
    const wide = c.width;
    const bankM = smoothstep(wide + 12, wide * 0.6, cd);
    const target = bed + smoothstep(0, wide + 10, cd) * 2.2;
    if (h > target) h = lerp(h, target, bankM);
    h -= smoothstep(wide, 0, cd) * 0.5;
  }
  // path trench (slight)
  if (pathM > 0) h -= pathM * 0.18;
  // mine pad keeps the floor flat into the tunnel mouth
  {
    const mx = x - MINE.mouth.x, mz = z - MINE.mouth.z;
    if (Math.abs(mx) < 7 && mz > -3 && mz < 14) h = lerp(h, POI.mine.floor ?? h, smoothstep(7, 4.5, Math.abs(mx)) * smoothstep(14, 8, mz));
  }
  return h;
}

// ----------------------------------------------------------------------------
// Queries
export function heightAt(x, z) {
  const n = GRID.n;
  const fx = (x + GRID.half) / GRID.cell, fz = (z + GRID.half) / GRID.cell;
  if (fx < 0 || fz < 0 || fx >= n - 1 || fz >= n - 1) return farHeight(x, z);
  // Triangle-exact interpolation matching the terrain mesh (diagonal from (i,j+1) to (i+1,j))
  const ix = fx | 0, iz = fz | 0;
  const tx = fx - ix, tz = fz - iz;
  const i = iz * n + ix;
  const H = W.height;
  const a = H[i], b = H[i + 1], c = H[i + n], d = H[i + n + 1];
  if (tx + tz <= 1) return a + (b - a) * tx + (c - a) * tz;
  return d + (c - d) * (1 - tx) + (b - d) * (1 - tz);
}

export function farHeight(x, z) {
  return carveWater(rawHeight(x, z), x, z);
}

export function normalAt(x, z, out = [0, 1, 0]) {
  const e = 1.5;
  const hx = heightAt(x + e, z) - heightAt(x - e, z);
  const hz = heightAt(x, z + e) - heightAt(x, z - e);
  const l = Math.hypot(hx, 2 * e, hz);
  out[0] = -hx / l; out[1] = (2 * e) / l; out[2] = -hz / l;
  return out;
}

export function pathAt(x, z) {
  const d = bilinear(W.pathDist, x, z, 999);
  const [fx, fz] = rasterIndex(x, z);
  const n = GRID.n;
  const k = fx >= 0 && fz >= 0 && fx < n && fz < n ? W.pathKind[(Math.round(fz) * n + Math.round(fx))] : 0;
  const w = k === 2 ? 4.2 : 1.8;
  return { d, kind: k, mask: smoothstep(w * 0.75, w * 0.3, d) };
}

export function creekAt(x, z) {
  const d = bilinear(W.creekDist, x, z, 999);
  return d;
}

export function waterLevelAt(x, z) {
  // returns water surface height or -Infinity
  if (waterShapeD(LAKE, x, z) < 1.25) return LAKE.level;
  if (waterShapeD(RESERVOIR, x, z) < 1.3 && !belowDam(x, z)) return RESERVOIR.level;
  const [fx, fz] = rasterIndex(x, z);
  const n = GRID.n;
  if (fx >= 0 && fz >= 0 && fx < n - 1 && fz < n - 1) {
    const idx = Math.round(fz) * n + Math.round(fx);
    const id = W.creekId[idx];
    if (id && W.creekDist[idx] < CREEKS[id - 1].width + 1) return creekBed(id, W.creekS[idx]) + 0.55;
  }
  return -Infinity;
}

export function creekSurfaceAt(id, s) { return creekBed(id, s) + 0.55; }

export function meadowAt(x, z) {
  let m = 0;
  for (const md of MEADOWS) {
    const d = Math.hypot(x - md.x, z - md.z) / md.r;
    m = Math.max(m, smoothstep(1.15, 0.55, d + nE(x * 0.03, z * 0.03) * 0.25));
  }
  return m;
}

export function burnAt(x, z) {
  const b = POI.burn;
  const d = Math.hypot(x - b.x, z - b.z) / b.r;
  return smoothstep(1.1, 0.7, d + nD(x * 0.02, z * 0.02) * 0.25);
}

export function birchAt(x, z) {
  const [d] = distSeg(x, z, -440, -130, -265, 175);
  return smoothstep(110, 40, d + nC(x * 0.015, z * 0.015) * 30);
}

const _n = [0, 1, 0];
export function forestDensity(x, z) {
  const R = Math.hypot(x, z * 1.08);
  let d = smoothstep(-0.35, 0.3, fbm(nB, x * 0.0055 + 7, z * 0.0055, 3));
  d = 0.25 + 0.75 * d;
  d *= 1 - meadowAt(x, z) * 0.97;
  const p = pathAt(x, z);
  const pw = p.kind === 2 ? 4.2 : 1.8;
  d *= smoothstep(pw + 0.8, pw + 4.5, p.d);
  d *= smoothstep(4, 9, creekAt(x, z));
  const wl = waterLevelAt(x, z);
  const h = heightAt(x, z);
  if (wl > -1e9 && h < wl + 1.2) d = 0;
  if (waterShapeD(LAKE, x, z) < 1.12 || (waterShapeD(RESERVOIR, x, z) < 1.18 && !belowDam(x, z))) d = 0;
  normalAt(x, z, _n);
  d *= smoothstep(0.62, 0.8, _n[1]);
  // treeline on far mountains
  d *= smoothstep(190, 120, h);
  // keep structure areas clear
  d *= structureClear(x, z);
  // denser forest beyond the walkable basin
  if (R > 520) d = Math.min(1, d * 1.25 + 0.1);
  return clamp(d, 0, 1);
}

// on the Orrin Dam's body (crest 96 m long, the stepped face running ~18 m downstream), with a margin
export function onDam(x, z, pad = 4) {
  const q = POI.dam, c = Math.cos(q.rot), s = Math.sin(q.rot), dx = x - q.x, dz = z - q.z;
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  return Math.abs(lx) < 48 + pad && lz > -4 - pad && lz < 18 + pad;
}

// downstream of the dam's axis (the canyon below it): the reservoir's water, shore colours and reeds stop here
export function belowDam(x, z) {
  const q = POI.dam;
  return (x - q.x) * Math.sin(q.rot) + (z - q.z) * Math.cos(q.rot) > -0.5;
}

// ground below the reservoir's water level near it (the pool under the dam shows the reservoir's water surface too)
export function underReservoir(x, z) {
  return heightAt(x, z) < RESERVOIR.level + 0.4 && Math.hypot(x - RESERVOIR.x, z - RESERVOIR.z) < RESERVOIR.r * 1.9;
}

// 0 on and around the buildings, the dam and the side clearings, 1 well away from them (trees, lone meadow trees)
export function structureClear(x, z) {
  let d = 1;
  for (const k of ['cabin', 'station', 'campsite', 'repeaterA', 'repeaterB', 'repeaterC', 'trailhead', 'overlook', 'mine', 'damHouse', 'dam']) {
    const q = POI[k];
    const r = k === 'cabin' ? 26 : k === 'dam' ? 50 : k === 'station' ? 18 : 10;
    d *= smoothstep(r, r + 6, Math.hypot(x - q.x, z - q.z));
  }
  for (const k in CLEARINGS) { const q = POI[k], r = CLEARINGS[k]; d *= smoothstep(r, r + 5, Math.hypot(x - q.x, z - q.z)); }
  return d;
}

export function insideMine(x, z, pad = 0) {
  const lx = x - MINE.mouth.x, lz = z - MINE.mouth.z;
  if (lz > 0.5 || lz < -(MINE.length + MINE.chamber.len)) return false;
  return Math.abs(lx) < mineHalfWidth(lz) + pad;
}

export { hash2, nA, nB, nC, nD, nE, waterShapeD };
