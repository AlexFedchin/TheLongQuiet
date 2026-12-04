// Ambience, foley, radio and cues built from real recordings (public/sfx, see scripts/sfx and CREDITS.md).
// One-shots are decoded up front; ambience beds are decoded while audible and released after they go quiet;
// music and cues stream from media elements so long pieces never sit in memory as raw PCM.
import { TIMING } from '../engine/timing.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];

export function loadArrayBuffer(url) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('GET', url);
    x.responseType = 'arraybuffer';
    x.onload = () => (x.status === 200 || (x.status === 0 && x.response) ? resolve(x.response) : reject(new Error(url + ' ' + x.status)));
    x.onerror = () => reject(new Error(url));
    x.send();
  });
}

const SFX = './sfx/';
const SILENT = 0.0005;

// A looping ambience recording with its own gain; decoded only while it is needed.
class Bed {
  constructor(engine, name, dest) {
    this.e = engine;
    this.name = name;
    this.gain = engine.ctx.createGain();
    this.gain.gain.value = 0;
    this.panner = engine.ctx.createStereoPanner(); // where the source is, left/right of the listener (lake, relay hum, campfire)
    this.gain.connect(this.panner).connect(dest);
    this.target = 0;
    this.src = null;
    this.loading = false;
    this.quietFor = 0;
  }

  set(v, tc = 0.4) {
    this.target = v;
    this.gain.gain.setTargetAtTime(v, this.e.ctx.currentTime, tc);
  }

  pan(v, tc = 0.25) { this.panner.pan.setTargetAtTime(Math.max(-1, Math.min(1, v || 0)), this.e.ctx.currentTime, tc); }

  tick(dt) {
    if (this.target > SILENT) {
      this.quietFor = 0;
      if (!this.src && !this.loading) this.start();
    } else if (this.src && (this.quietFor += dt) > 40) this.release();
  }

  async start() {
    const info = this.e.index[this.name];
    if (!info) return;
    this.loading = true;
    try {
      const buf = await this.e.decode(info.files[0]);
      if (buf && !this.src && this.target > SILENT) {
        const s = this.e.ctx.createBufferSource();
        s.buffer = buf;
        s.loop = true;
        s.connect(this.gain);
        s.start(0, Math.random() * buf.duration);
        this.src = s;
      }
    } finally { this.loading = false; }
  }

  release() {
    if (!this.src) return;
    try { this.src.stop(); } catch { /* not started */ }
    this.src.disconnect();
    this.src = null; // buffer becomes collectable
  }
}

export class AudioEngine {
  constructor() {
    this.ready = false;
    this.vol = { master: 0.8, music: 0.6, ambience: 0.8, sfx: 0.9, voice: 0.5 };
    this.state = { wind: 0.4, daylight: 1, night: 0, rain: 0, creek: 0, lake: 0, forest: 0.5, indoor: 0, mine: 0, hour: 12, dread: 0 };
    this.nextBird = 2;
    this.nextOwl = 10;
    this.nextCreak = 15;
    this.index = {};
    this.buffers = new Map();
    this.cues = [];
  }

  init() {
    if (this.ready) return;
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.ctx = ctx;
    this.master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 3;
    this.master.connect(comp).connect(ctx.destination);
    const bus = (v) => { const g = ctx.createGain(); g.gain.value = v; g.connect(this.master); return g; };
    this.amb = bus(this.vol.ambience);
    this.sfx = bus(this.vol.sfx);
    this.music = bus(this.vol.music);
    this.voice = bus(this.vol.voice);

    // reverbs: recorded impulse responses (cabin room, tunnel, forest), swapped in when loaded
    this.wetCabin = ctx.createGain(); this.wetCabin.gain.value = 0;
    this.wetMine = ctx.createGain(); this.wetMine.gain.value = 0;
    this.wetForest = ctx.createGain(); this.wetForest.gain.value = 0.18;
    this.fxSend = ctx.createGain();
    for (const [wet, ir] of [[this.wetCabin, 'ir_cabin'], [this.wetMine, 'ir_mine'], [this.wetForest, 'ir_forest']]) {
      const c = ctx.createConvolver();
      this.fxSend.connect(wet).connect(c).connect(this.master);
      this.whenLoaded(ir, (buf) => { c.buffer = buf; });
    }

    // outdoor sounds pass through a "walls" filter that closes when you step inside
    this.outdoor = ctx.createBiquadFilter();
    this.outdoor.type = 'lowpass'; this.outdoor.frequency.value = 18000; this.outdoor.Q.value = 0.5;
    this.outdoor.connect(this.amb);
    this.outdoor.connect(this.fxSend);

    const bed = (name, dest = this.outdoor) => new Bed(this, name, dest);
    this.beds = {
      wind: bed('wind'), leaves: bed('leaves'), creek: bed('creek'), lake: bed('lake'), rain: bed('rain'),
      crickets: bed('crickets'), frogs: bed('frogs'), hum: bed('hum'),
      rain_in: bed('rain_in', this.amb), room: bed('room', this.amb), mine: bed('mine', this.amb), fire: bed('fire', this.amb),
      static: bed('static', this.voice), drone: bed('drone', this.music), clock: bed('clock', this.amb),
    };

    // level meters (used by the silent audio test)
    this.meters = {};
    for (const k of ['music', 'amb', 'voice', 'sfx']) { const an = ctx.createAnalyser(); an.fftSize = 2048; this[k].connect(an); this.meters[k] = an; }
    this.ready = true;
    this.applyVolumes();
    this.loaded = this.loadAll();
  }

  // ------------------------------------------------------------ loading
  async loadAll() {
    try {
      this.index = JSON.parse(new TextDecoder().decode(await loadArrayBuffer(SFX + 'index.json')));
    } catch { this.index = {}; return; }
    // one-shots and impulse responses are small: decode them all now
    const jobs = [];
    for (const [name, info] of Object.entries(this.index)) {
      if (info.loop || name.startsWith('music_') || name.startsWith('cue_')) continue;
      for (const f of info.files) jobs.push(this.decode(f, true));
    }
    await Promise.all(jobs);
    for (const [name, cbs] of Object.entries(this.waiting || {})) for (const cb of cbs) this.withBuffer(name, cb);
    this.waiting = null;
  }

  decode(file, keep = false) {
    if (this.buffers.has(file)) return this.buffers.get(file);
    const p = loadArrayBuffer(SFX + file).then((ab) => this.ctx.decodeAudioData(ab)).catch(() => null);
    if (keep) this.buffers.set(file, p);
    p.then((b) => { if (keep) this.buffers.set(file, b); });
    return p;
  }

  whenLoaded(name, cb) { (this.waiting ||= {})[name] = [...(this.waiting[name] || []), cb]; }
  withBuffer(name, cb) { const info = this.index[name]; const b = info && this.buffers.get(info.files[0]); if (b && !(b instanceof Promise)) cb(b); }

  variant(name) {
    const info = this.index[name];
    if (!info) return null;
    const b = this.buffers.get(pick(info.files));
    return b && !(b instanceof Promise) ? b : null;
  }

  levels() {
    const out = {};
    const buf = new Float32Array(2048);
    for (const [k, an] of Object.entries(this.meters || {})) { an.getFloatTimeDomainData(buf); let s = 0; for (const v of buf) s += v * v; out[k] = Math.round(20 * Math.log10(Math.sqrt(s / buf.length) + 1e-9)); }
    return out;
  }

  resume() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume(); }

  applyVolumes() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.master, t, 0.1);
    this.amb.gain.setTargetAtTime(this.vol.ambience, t, 0.1);
    this.sfx.gain.setTargetAtTime(this.vol.sfx, t, 0.1);
    this.music.gain.setTargetAtTime(this.vol.music * 0.8, t, 0.1);
    this.voice.gain.setTargetAtTime(this.vol.voice, t, 0.1);
  }

  // ------------------------------------------------------------ playback
  // Plays a random variant of a recorded sound. opts: gain, rate (±jitter added), pan, dist (far = duller),
  // delay (s), bus ('sfx' | 'amb' | 'voice' | 'outdoor'), send (reverb amount)
  play(name, opts = {}) {
    if (TIMING.rec && TIMING.recHook) TIMING.recHook({ k: 'sfx', name, gain: opts.gain ?? 1, rate: opts.rate ?? 1, delay: opts.delay || 0 });
    if (!this.ready) return null;
    const buf = this.variant(name);
    if (!buf) return null;
    const ctx = this.ctx, t = ctx.currentTime + (opts.delay || 0);
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.playbackRate.value = (opts.rate ?? 1) * (1 + (opts.jitter ?? 0.03) * (Math.random() * 2 - 1));
    const g = ctx.createGain();
    g.gain.value = opts.gain ?? 1;
    let node = s.connect(g);
    if (opts.dist) {
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 14000 / (1 + opts.dist * 1.4);
      node = node.connect(lp);
    }
    if (opts.pan) {
      const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, opts.pan));
      node = node.connect(p);
    }
    node.connect(opts.bus === 'amb' ? this.amb : opts.bus === 'voice' ? this.voice : opts.bus === 'outdoor' ? this.outdoor : this.sfx);
    if (opts.send !== 0 && opts.bus !== 'outdoor') { const sg = ctx.createGain(); sg.gain.value = opts.send ?? 0.5; node.connect(sg).connect(this.fxSend); }
    s.start(t);
    return s;
  }

  // ------------------------------------------------------------ per-frame ambience
  update(dt, s) {
    if (!this.ready) return;
    Object.assign(this.state, s);
    const st = this.state, t = this.ctx.currentTime, B = this.beds;
    const inside = Math.max(st.indoor, st.mine);
    const out = 1 - st.indoor * (st.doorOpen === false ? 0.85 : 0.55) - st.mine * 0.9;
    const gust = 0.6 + 0.4 * Math.sin(t * 0.21) * Math.sin(t * 0.077 + 1.3);
    const wind = st.wind * gust;
    // walls: indoors the outside world is muffled (more so with the door shut)
    this.outdoor.frequency.setTargetAtTime(st.mine > 0.5 ? 500 : st.indoor > 0.5 ? (st.doorOpen === false ? 900 : 2600) : 18000, t, 0.25);

    B.wind.set((0.08 + wind * 0.5) * Math.max(0.2, out), 0.5);
    B.leaves.set(wind * st.forest * 0.35 * Math.max(0, out), 0.4);
    B.creek.set(st.creek * 0.55 * Math.max(0.08, out), 0.5);
    B.lake.set(st.lake * 0.4 * Math.max(0.08, out), 0.5);
    B.lake.pan(st.lakePan); B.frogs.pan((st.lakePan || 0) * 0.7); B.creek.pan(st.creekPan);
    B.hum.set((st.hum || 0) * 0.55 * Math.max(0.1, out), 0.6); B.hum.pan(st.humPan);
    B.fire.pan((st.campfire || 0) > (st.fire || 0) ? st.firePan : 0);
    B.rain.set(st.rain * 0.65 * (1 - inside), 0.6);
    B.rain_in.set(st.rain * 0.55 * st.indoor, 0.6);
    const night = st.night * (1 - st.rain * 0.8) * (1 - st.mine) * (1 - st.dread * 0.4);
    B.crickets.set(night * 0.32 * Math.max(0.15, out), 1.5);
    B.frogs.set(st.lake * Math.max(st.night, st.hour > 19 ? 0.6 : 0) * (1 - st.rain * 0.7) * 0.45 * Math.max(0.1, out), 1.5);
    B.room.set(st.indoor * 0.18, 0.5);
    B.mine.set(st.mine * 0.6, 0.6);
    B.fire.set(Math.max(st.fire || 0, st.campfire || 0) * 0.5, 0.8); // the stove indoors or the fire pit outside
    B.drone.set(st.dread * 0.28, 2.5);
    B.clock.set((st.clock || 0) * 0.3, 1.2);
    for (const b of Object.values(B)) b.tick(dt);

    this.wetCabin.gain.setTargetAtTime(st.indoor * 0.35, t, 0.2);
    this.wetMine.gain.setTargetAtTime(st.mine * 0.6, t, 0.2);
    this.wetForest.gain.setTargetAtTime((1 - st.indoor) * (1 - st.mine) * 0.16, t, 0.2);

    // birds (day): real songs scattered around the listener
    this.nextBird -= dt;
    if (this.nextBird < 0) {
      const dawnDusk = Math.max(0, 1 - Math.abs(st.hour - 6.5) / 2) + Math.max(0, 1 - Math.abs(st.hour - 19.5) / 1.5);
      const activity = st.daylight * (0.5 + dawnDusk) * (1 - st.rain) * (1 - st.mine) * (1 - st.dread * 0.6);
      if (activity > 0.05) this.bird(st.hour > 18.5 || st.hour < 7.5);
      this.nextBird = rand(2, 7) / Math.max(0.2, activity);
    }
    this.nextOwl -= dt;
    if (this.nextOwl < 0) {
      if (st.night > 0.6 && st.rain < 0.3 && st.mine < 0.5) { const d = rand(1, 2.5); this.play('owl', { gain: 0.5 / d, pan: rand(-0.8, 0.8), dist: d, bus: 'outdoor', jitter: 0.02 }); }
      this.nextOwl = rand(25, 60);
    }
    // tree creaks in wind (or dread) & a distant woodpecker on calm days
    this.nextCreak -= dt;
    if (this.nextCreak < 0) {
      if (st.mine < 0.5 && st.indoor < 0.5) {
        if (wind > 0.45 || st.dread > 0.4) this.play('creak_tree', { gain: 0.35, pan: rand(-1, 1), dist: rand(0.5, 1.5), bus: 'outdoor', rate: rand(0.85, 1.05) });
        else if (st.daylight > 0.6) { const d = rand(1.5, 3); this.play('woodpecker', { gain: 0.5 / d, pan: rand(-1, 1), dist: d, bus: 'outdoor' }); }
      }
      this.nextCreak = rand(14, 32);
    }
  }

  bird(dusk) {
    const species = dusk && Math.random() < 0.6 ? 'bird_thrush' : pick(['bird_wren', 'bird_chickadee', 'bird_finch', 'bird_sparrow', 'bird_thrush']);
    const dist = rand(0.4, 2.6);
    this.play(species, { gain: 0.13 / (0.5 + dist), pan: rand(-0.9, 0.9), dist, bus: 'outdoor', jitter: 0.04 });
  }

  thunder(dist = 1) {
    if (!this.ready) return;
    const name = dist < 1.4 ? 'thunder_near' : dist < 2 ? 'thunder_mid' : 'thunder_far';
    this.play(name, { gain: Math.min(1, 1.1 / dist), delay: dist * 1.2, bus: 'amb', send: 0.3, jitter: 0.06, rate: 0.95 });
  }

  // ------------------------------------------------------------ foley
  footstep(surface, strength = 1) {
    const name = this.index['step_' + surface] ? 'step_' + surface : 'step_dirt';
    this.play(name, { gain: 0.24 * strength * rand(0.8, 1.05), jitter: 0.05, send: 0.4 });
    // the jacket brushing with each stride (quiet, not every step)
    if (Math.random() < 0.7) this.play('cloth_walk', { gain: 0.06 * strength * rand(0.7, 1.1), jitter: 0.06, send: 0.1, delay: rand(0.02, 0.12) });
  }
  // clothes moving: sitting down, getting up, lying back
  rustle(gain = 1) { this.play('cloth', { gain: 0.4 * gain, jitter: 0.05, send: 0.15 }); }

  door(open = true) { this.play(open ? 'door_open' : 'door_close', { gain: open ? 0.45 : 0.6 }); }
  match() { this.play('match', { gain: 0.45 }); }
  pump() { this.play('pump', { gain: 0.5 }); }
  pour() { this.play('pour', { gain: 0.45 }); }
  page() { this.play('page', { gain: 0.4 }); }
  creakWood() { this.play('creak_wood', { gain: 0.3, rate: rand(0.9, 1.1) }); }
  uiHover() { this.play('ui_hover', { gain: 0.1, send: 0, jitter: 0.08 }); }
  uiClick() { this.play('ui_click', { gain: 0.28, send: 0 }); }

  squelch(open = true) { this.play(open ? 'squelch_open' : 'squelch_close', { gain: 0.4, bus: 'voice', send: 0.1, jitter: 0.01 }); }

  setStatic(level, time = 0.3) {
    if (!this.ready) return;
    this.beds.static.set(level * 0.22, time);
  }

  // Musical cues: short recorded phrases, streamed
  cue(name) {
    if (!this.ready || !this.index['cue_' + name]) return;
    const el = new Audio(SFX + this.index['cue_' + name].files[0]);
    const src = this.ctx.createMediaElementSource(el);
    const g = this.ctx.createGain(); g.gain.value = 0.9;
    src.connect(g).connect(this.music);
    const send = this.ctx.createGain(); send.gain.value = 0.2; g.connect(send).connect(this.fxSend);
    const c = { el, g, src };
    this.cues.push(c);
    el.onended = () => this.dropCue(c);
    el.play().catch(() => this.dropCue(c));
  }

  dropCue(c) {
    this.cues = this.cues.filter((x) => x !== c);
    c.el.pause(); c.el.removeAttribute('src'); c.el.load();
    try { c.src.disconnect(); } catch { /* gone */ }
  }

  stopMusic() {
    const t = this.ctx ? this.ctx.currentTime : 0;
    for (const c of this.cues) { c.g.gain.setTargetAtTime(0, t, 0.3); setTimeout(() => this.dropCue(c), 1500); }
  }
}
