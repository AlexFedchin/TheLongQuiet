// Fully procedural audio: ambience, foley, radio and music synthesized with Web Audio.

const rand = (a, b) => a + Math.random() * (b - a);

export class AudioEngine {
  constructor() {
    this.ready = false;
    this.vol = { master: 0.8, music: 0.6, ambience: 0.8, sfx: 0.9, voice: 0.5 };
    this.state = { wind: 0.4, daylight: 1, night: 0, rain: 0, creek: 0, lake: 0, forest: 0.5, indoor: 0, mine: 0, hour: 12, dread: 0 };
    this.nextBird = 2;
    this.nextNight = 1;
    this.nextOwl = 10;
    this.nextFrog = 3;
    this.nextCreak = 15;
    this.musicNodes = [];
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

    // reverbs
    this.revCabin = this.makeReverb(0.6, 3.5);
    this.revMine = this.makeReverb(3.2, 2.2);
    this.revForest = this.makeReverb(1.6, 4.5);
    this.wetCabin = ctx.createGain(); this.wetCabin.gain.value = 0;
    this.wetMine = ctx.createGain(); this.wetMine.gain.value = 0;
    this.wetForest = ctx.createGain(); this.wetForest.gain.value = 0.18;
    this.fxSend = ctx.createGain();
    this.fxSend.connect(this.wetCabin).connect(this.revCabin).connect(this.master);
    this.fxSend.connect(this.wetMine).connect(this.revMine).connect(this.master);
    this.fxSend.connect(this.wetForest).connect(this.revForest).connect(this.master);

    // noise buffers
    this.white = this.noiseBuffer('white');
    this.pink = this.noiseBuffer('pink');
    this.brown = this.noiseBuffer('brown');

    // wind bed
    this.windSrc = this.loop(this.brown);
    this.windLP = ctx.createBiquadFilter(); this.windLP.type = 'lowpass'; this.windLP.frequency.value = 400;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    this.windSrc.connect(this.windLP).connect(this.windGain).connect(this.amb);
    // leaves rustle
    this.leafSrc = this.loop(this.pink);
    this.leafBP = ctx.createBiquadFilter(); this.leafBP.type = 'bandpass'; this.leafBP.frequency.value = 4200; this.leafBP.Q.value = 0.6;
    this.leafHP = ctx.createBiquadFilter(); this.leafHP.type = 'highpass'; this.leafHP.frequency.value = 1800;
    this.leafGain = ctx.createGain(); this.leafGain.gain.value = 0;
    this.leafSrc.connect(this.leafBP).connect(this.leafHP).connect(this.leafGain).connect(this.amb);
    // creek
    this.creekSrc = this.loop(this.pink);
    const cb = ctx.createBiquadFilter(); cb.type = 'bandpass'; cb.frequency.value = 1100; cb.Q.value = 0.5;
    this.creekLFO = ctx.createBiquadFilter(); this.creekLFO.type = 'peaking'; this.creekLFO.frequency.value = 2400; this.creekLFO.gain.value = 6;
    this.creekGain = ctx.createGain(); this.creekGain.gain.value = 0;
    this.creekSrc.connect(cb).connect(this.creekLFO).connect(this.creekGain).connect(this.amb);
    // lake lapping
    this.lakeSrc = this.loop(this.brown);
    const lb = ctx.createBiquadFilter(); lb.type = 'bandpass'; lb.frequency.value = 500; lb.Q.value = 0.8;
    this.lakeGain = ctx.createGain(); this.lakeGain.gain.value = 0;
    this.lakeSrc.connect(lb).connect(this.lakeGain).connect(this.amb);
    // rain
    this.rainSrc = this.loop(this.white);
    const rh = ctx.createBiquadFilter(); rh.type = 'highpass'; rh.frequency.value = 900;
    this.rainLP = ctx.createBiquadFilter(); this.rainLP.type = 'lowpass'; this.rainLP.frequency.value = 7000;
    this.rainGain = ctx.createGain(); this.rainGain.gain.value = 0;
    this.rainSrc.connect(rh).connect(this.rainLP).connect(this.rainGain).connect(this.amb);
    // room tone (indoors / mine)
    this.roomSrc = this.loop(this.brown);
    const rl = ctx.createBiquadFilter(); rl.type = 'lowpass'; rl.frequency.value = 160;
    this.roomGain = ctx.createGain(); this.roomGain.gain.value = 0;
    this.roomSrc.connect(rl).connect(this.roomGain).connect(this.amb);
    // radio static bed
    this.staticSrc = this.loop(this.white);
    const sb = ctx.createBiquadFilter(); sb.type = 'bandpass'; sb.frequency.value = 2200; sb.Q.value = 0.7;
    this.staticGain = ctx.createGain(); this.staticGain.gain.value = 0;
    this.staticSrc.connect(sb).connect(this.staticGain).connect(this.voice);
    // dread drone
    this.droneGain = ctx.createGain(); this.droneGain.gain.value = 0;
    const dl = ctx.createBiquadFilter(); dl.type = 'lowpass'; dl.frequency.value = 300;
    [55, 55.4, 82.4, 116.5].forEach((f) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(dl); o.start(); });
    dl.connect(this.droneGain).connect(this.music);

    this.buildGuitar();
    // level meters (used by the silent audio test)
    this.meters = {};
    for (const k of ['music', 'amb', 'voice', 'sfx']) { const an = ctx.createAnalyser(); an.fftSize = 2048; this[k].connect(an); this.meters[k] = an; }
    this.ready = true;
    this.applyVolumes();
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

  noiseBuffer(type) {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        if (type === 'white') d[i] = w * 0.5;
        else if (type === 'pink') {
          b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
          b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
          d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
        } else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      }
    }
    return buf;
  }

  loop(buf) {
    const s = this.ctx.createBufferSource();
    s.buffer = buf; s.loop = true;
    s.loopStart = Math.random() * 2;
    s.start(0, Math.random() * 3);
    return s;
  }

  makeReverb(seconds, decay) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    const c = ctx.createConvolver();
    c.buffer = buf;
    return c;
  }

  // ------------------------------------------------------------ per-frame ambience
  update(dt, s) {
    if (!this.ready) return;
    Object.assign(this.state, s);
    const st = this.state, t = this.ctx.currentTime;
    const out = 1 - st.indoor * (st.doorOpen === false ? 0.9 : 0.6) - st.mine * 0.9;
    const gust = 0.6 + 0.4 * Math.sin(t * 0.21) * Math.sin(t * 0.077 + 1.3);
    const wind = st.wind * gust;
    this.windGain.gain.setTargetAtTime((0.05 + wind * 0.22) * Math.max(0.15, out), t, 0.3);
    this.windLP.frequency.setTargetAtTime(220 + wind * 700, t, 0.4);
    this.leafGain.gain.setTargetAtTime(wind * st.forest * 0.06 * Math.max(0, out), t, 0.3);
    this.creekGain.gain.setTargetAtTime(st.creek * 0.22 * Math.max(0.05, out), t, 0.4);
    this.creekLFO.frequency.setTargetAtTime(1800 + Math.sin(t * 1.7) * 600, t, 0.1);
    this.lakeGain.gain.setTargetAtTime(st.lake * 0.08 * (0.6 + 0.4 * Math.sin(t * 0.9)) * Math.max(0.05, out), t, 0.3);
    this.rainGain.gain.setTargetAtTime(st.rain * (st.indoor > 0.5 ? 0.16 : st.mine > 0.5 ? 0.02 : 0.2), t, 0.5);
    this.rainLP.frequency.setTargetAtTime(st.indoor > 0.5 ? 1800 : 7000, t, 0.3);
    this.roomGain.gain.setTargetAtTime(st.indoor * 0.025 + st.mine * 0.06, t, 0.5);
    this.wetCabin.gain.setTargetAtTime(st.indoor * 0.35, t, 0.2);
    this.wetMine.gain.setTargetAtTime(st.mine * 0.6, t, 0.2);
    this.wetForest.gain.setTargetAtTime((1 - st.indoor) * (1 - st.mine) * 0.16, t, 0.2);
    this.droneGain.gain.setTargetAtTime(st.dread * 0.025, t, 1.5);

    // birds (day)
    this.nextBird -= dt;
    if (this.nextBird < 0) {
      const dawnDusk = Math.max(0, 1 - Math.abs(st.hour - 6.5) / 2) + Math.max(0, 1 - Math.abs(st.hour - 19.5) / 1.5);
      const activity = st.daylight * (0.5 + dawnDusk) * (1 - st.rain) * (1 - st.mine) * (1 - st.dread * 0.6);
      if (activity > 0.05) this.bird(st.hour > 18.5 || st.hour < 7.5);
      this.nextBird = rand(1.2, 5) / Math.max(0.2, activity);
    }
    // night: crickets, owls, frogs
    this.nextNight -= dt;
    if (this.nextNight < 0) {
      if (st.night > 0.3 && st.rain < 0.3 && st.mine < 0.5) this.cricket(st.night);
      this.nextNight = rand(0.4, 1.4);
    }
    this.nextOwl -= dt;
    if (this.nextOwl < 0) {
      if (st.night > 0.6 && st.rain < 0.3 && st.mine < 0.5) this.owl();
      this.nextOwl = rand(18, 45);
    }
    this.nextFrog -= dt;
    if (this.nextFrog < 0) {
      if (st.lake > 0.1 && (st.night > 0.3 || st.hour > 19)) this.frog(st.lake);
      this.nextFrog = rand(0.6, 2.5);
    }
    // stove fire crackle
    if (st.fire > 0.02) {
      this.fireT = (this.fireT || 0) - dt;
      if (this.fireT < 0) {
        this.fireT = rand(0.03, 0.22);
        const t2 = this.ctx.currentTime;
        this.noiseHit(t2, rand(1500, 5000), 3, 'bandpass', rand(0.01, 0.04), 0.12 * st.fire, this.amb);
        if (Math.random() < 0.08) this.noiseHit(t2, 400, 1, 'lowpass', 0.3, 0.1 * st.fire, this.amb, this.brown);
      }
    }
    // tree creaks & distant woodpecker
    this.nextCreak -= dt;
    if (this.nextCreak < 0) {
      if (st.mine < 0.5 && st.indoor < 0.5) {
        if (wind > 0.45 || st.dread > 0.4) this.creak(); else if (st.daylight > 0.6) this.woodpecker();
      }
      this.nextCreak = rand(12, 30);
    }
  }

  env(g, t, a, peak, d, end = 0.0001) {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(end, t + a + d);
  }

  panner(pan, dist = 1) {
    const p = this.ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 12000 / (1 + dist * 1.6);
    p.connect(lp).connect(this.amb);
    lp.connect(this.fxSend);
    return p;
  }

  bird(dusk) {
    const ctx = this.ctx, t = ctx.currentTime + 0.05;
    const dist = rand(0.3, 2.5);
    const out = this.panner(rand(-0.9, 0.9), dist);
    const vol = 0.05 / (0.6 + dist);
    const species = dusk && Math.random() < 0.55 ? 'thrush' : ['warbler', 'chickadee', 'finch', 'sparrow'][(Math.random() * 4) | 0];
    const tone = (f0, f1, start, dur, v = 1, type = 'sine') => {
      const o = ctx.createOscillator(); o.type = type;
      const g = ctx.createGain();
      o.frequency.setValueAtTime(f0, t + start);
      o.frequency.exponentialRampToValueAtTime(f1, t + start + dur);
      g.gain.setValueAtTime(0.0001, t + start);
      g.gain.exponentialRampToValueAtTime(vol * v, t + start + Math.min(0.02, dur * 0.3));
      g.gain.exponentialRampToValueAtTime(0.0001, t + start + dur);
      o.connect(g).connect(out);
      o.start(t + start); o.stop(t + start + dur + 0.05);
    };
    if (species === 'thrush') {
      // hermit thrush: long pure intro note then a rising flutey cascade
      const base = rand(1500, 2600);
      tone(base, base, 0, 0.42, 0.9);
      let s = 0.45;
      for (let i = 0; i < 7; i++) {
        const f = base * (1.15 + i * 0.09) * (i % 2 ? 1.08 : 1);
        tone(f, f * (i % 2 ? 0.94 : 1.06), s, 0.07, 0.7 - i * 0.05);
        s += 0.075;
      }
      // vibrato tail
      const o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain();
      o.frequency.value = base * 1.9; lfo.frequency.value = 28; lg.gain.value = 90;
      lfo.connect(lg).connect(o.frequency);
      this.env(g, t + s, 0.02, vol * 0.4, 0.35);
      o.connect(g).connect(out); o.start(t + s); lfo.start(t + s); o.stop(t + s + 0.5); lfo.stop(t + s + 0.5);
    } else if (species === 'chickadee') {
      const f = rand(3000, 3600);
      tone(f, f * 0.98, 0, 0.28, 1);
      tone(f * 0.84, f * 0.82, 0.34, 0.32, 0.9);
    } else if (species === 'warbler') {
      const f = rand(3800, 5200);
      const n = 6 + ((Math.random() * 6) | 0);
      for (let i = 0; i < n; i++) tone(f * (1 + (i % 2) * 0.12), f * 0.8, i * 0.075, 0.06, 0.6 + (i / n) * 0.4);
    } else if (species === 'finch') {
      const f = rand(2400, 3400);
      for (let i = 0; i < 9; i++) tone(f * rand(0.9, 1.3), f * rand(0.8, 1.4), i * 0.09 + rand(0, 0.02), 0.07, 0.7);
    } else {
      const f = rand(4000, 6000);
      tone(f, f * 1.2, 0, 0.12, 0.6);
      for (let i = 0; i < 5; i++) tone(f * 0.7, f * 0.6, 0.18 + i * 0.05, 0.04, 0.5);
    }
  }

  cricket(night) {
    const ctx = this.ctx, t = ctx.currentTime;
    const out = this.panner(rand(-1, 1), rand(0.5, 2));
    const f = rand(4200, 4900);
    const chirps = 2 + ((Math.random() * 3) | 0);
    for (let c = 0; c < chirps; c++) {
      const o = ctx.createOscillator(); o.frequency.value = f;
      const am = ctx.createOscillator(); am.frequency.value = rand(28, 40);
      const amg = ctx.createGain(); amg.gain.value = 0.5;
      const g = ctx.createGain();
      const st = t + c * 0.32;
      g.gain.setValueAtTime(0, st);
      g.gain.linearRampToValueAtTime(0.012 * night, st + 0.02);
      g.gain.linearRampToValueAtTime(0, st + 0.16);
      am.connect(amg).connect(g.gain);
      o.connect(g).connect(out);
      o.start(st); am.start(st); o.stop(st + 0.2); am.stop(st + 0.2);
    }
  }

  owl() {
    const ctx = this.ctx, t = ctx.currentTime;
    const out = this.panner(rand(-0.8, 0.8), 1.6);
    const pattern = [[0, 0.35], [0.55, 0.22], [0.82, 0.22], [1.15, 0.7]];
    for (const [s, d] of pattern) {
      const o = ctx.createOscillator(); o.type = 'sine';
      const g = ctx.createGain();
      o.frequency.setValueAtTime(390, t + s);
      o.frequency.linearRampToValueAtTime(350, t + s + d);
      this.env(g, t + s, 0.06, 0.05, d);
      o.connect(g).connect(out); o.start(t + s); o.stop(t + s + d + 0.1);
    }
  }

  frog(near) {
    const ctx = this.ctx, t = ctx.currentTime;
    const out = this.panner(rand(-1, 1), 1.2);
    const n = 2 + ((Math.random() * 3) | 0);
    const f = rand(180, 320);
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 4; bp.Q.value = 4;
      const g = ctx.createGain();
      this.env(g, t + i * 0.14, 0.01, 0.02 * near, 0.09);
      o.connect(bp).connect(g).connect(out); o.start(t + i * 0.14); o.stop(t + i * 0.14 + 0.12);
    }
  }

  creak() {
    const ctx = this.ctx, t = ctx.currentTime;
    const out = this.panner(rand(-1, 1), 1);
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(rand(70, 110), t);
    o.frequency.linearRampToValueAtTime(rand(120, 180), t + 1.2);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 600; bp.Q.value = 6;
    const g = ctx.createGain();
    this.env(g, t, 0.3, 0.025, 1.2);
    o.connect(bp).connect(g).connect(out); o.start(t); o.stop(t + 1.6);
  }

  woodpecker() {
    const ctx = this.ctx, t = ctx.currentTime;
    const out = this.panner(rand(-1, 1), 2.2);
    for (let i = 0; i < 14; i++) {
      const s = ctx.createBufferSource(); s.buffer = this.white;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 3;
      const g = ctx.createGain();
      this.env(g, t + i * 0.055, 0.002, 0.05, 0.03);
      s.connect(bp).connect(g).connect(out); s.start(t + i * 0.055, Math.random()); s.stop(t + i * 0.055 + 0.05);
    }
  }

  thunder(dist = 1) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime + dist * 1.2;
    const s = ctx.createBufferSource(); s.buffer = this.brown;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.9 / dist, t + 0.15);
    g.gain.exponentialRampToValueAtTime(0.25 / dist, t + 1.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 6);
    s.connect(lp).connect(g).connect(this.amb);
    lp.connect(this.fxSend);
    s.start(t, Math.random() * 2); s.stop(t + 6.5);
    const crack = ctx.createBufferSource(); crack.buffer = this.white;
    const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 900;
    const cg = ctx.createGain();
    this.env(cg, t, 0.01, 0.25 / dist, 0.6);
    crack.connect(hp).connect(cg).connect(this.amb); crack.start(t); crack.stop(t + 0.8);
  }

  // ------------------------------------------------------------ foley
  footstep(surface, strength = 1) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const v = strength * 0.5;
    const burst = (freq, q, type, dur, gain, delay = 0, buf = this.white) => {
      const s = ctx.createBufferSource(); s.buffer = buf;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain();
      this.env(g, t + delay, 0.004, gain * v, dur);
      s.connect(f).connect(g);
      g.connect(this.sfx); g.connect(this.fxSend);
      s.start(t + delay, Math.random() * 3); s.stop(t + delay + dur + 0.05);
    };
    const thud = (f0, dur, gain) => {
      const o = ctx.createOscillator(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 0.5, t + dur);
      const g = ctx.createGain(); this.env(g, t, 0.005, gain * v, dur);
      o.connect(g); g.connect(this.sfx); g.connect(this.fxSend); o.start(t); o.stop(t + dur + 0.05);
    };
    switch (surface) {
      case 'grass': burst(2600, 0.6, 'bandpass', 0.12, 0.18); burst(5000, 0.8, 'highpass', 0.08, 0.06, 0.03); break;
      case 'leaves': for (let i = 0; i < 4; i++) burst(rand(2000, 4500), 1.2, 'bandpass', 0.04, 0.16, i * rand(0.012, 0.03)); burst(500, 0.7, 'lowpass', 0.08, 0.2); break;
      case 'dirt': burst(700, 0.6, 'lowpass', 0.1, 0.4, 0, this.brown); burst(3000, 1, 'bandpass', 0.05, 0.07, 0.01); thud(90, 0.08, 0.08); break;
      case 'gravel': for (let i = 0; i < 6; i++) burst(rand(2500, 6000), 2, 'bandpass', 0.025, 0.14, i * rand(0.008, 0.025)); burst(600, 0.6, 'lowpass', 0.09, 0.25, 0, this.brown); break;
      case 'wood': thud(130, 0.14, 0.4); burst(900, 2.5, 'bandpass', 0.08, 0.2); burst(240, 4, 'bandpass', 0.18, 0.12, 0.01); break;
      case 'water': burst(1200, 0.7, 'bandpass', 0.22, 0.25); burst(3500, 0.5, 'bandpass', 0.15, 0.12, 0.05); break;
      case 'rock': burst(1800, 2, 'bandpass', 0.04, 0.2); thud(160, 0.06, 0.15); break;
      case 'ash': burst(1500, 0.7, 'bandpass', 0.09, 0.14); burst(400, 0.7, 'lowpass', 0.06, 0.15, 0, this.brown); break;
      default: burst(1500, 0.7, 'bandpass', 0.08, 0.2);
    }
  }

  noiseHit(t, freq, q, type, dur, gain, dest = this.sfx, buf = this.white) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    this.env(g, t, 0.004, gain, dur);
    s.connect(f).connect(g).connect(dest);
    g.connect(this.fxSend);
    s.start(t, Math.random() * 3); s.stop(t + dur + 0.1);
    return f;
  }

  door(open = true) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(open ? 180 : 260, t);
    o.frequency.linearRampToValueAtTime(open ? 320 : 150, t + 0.55);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 7;
    const g = ctx.createGain(); this.env(g, t, 0.08, 0.035, 0.5);
    o.connect(bp).connect(g).connect(this.sfx); g.connect(this.fxSend);
    o.start(t); o.stop(t + 0.7);
    if (!open) { this.noiseHit(t + 0.5, 200, 1, 'lowpass', 0.18, 0.5, this.sfx, this.brown); this.click(900, 0.05); }
  }

  match() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.noiseHit(t, 3000, 1.5, 'bandpass', 0.12, 0.25);
    this.noiseHit(t + 0.1, 1200, 0.6, 'bandpass', 0.6, 0.12);
  }

  pump(amount = 1) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) this.noiseHit(t + i * 0.35, 300, 2, 'bandpass', 0.15, 0.12 * amount, this.sfx, this.brown);
    this.noiseHit(t + 0.6, 1400, 0.7, 'bandpass', 1.3 * amount, 0.18 * amount);
  }

  page() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.noiseHit(t, 4500, 0.8, 'highpass', 0.15, 0.08);
    this.noiseHit(t + 0.07, 2500, 0.8, 'bandpass', 0.12, 0.06);
  }

  creakWood() {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(110, t); o.frequency.linearRampToValueAtTime(150, t + 0.3);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 5;
    const g = ctx.createGain(); this.env(g, t, 0.05, 0.03, 0.3);
    o.connect(bp).connect(g).connect(this.sfx); o.start(t); o.stop(t + 0.45);
  }

  uiHover() { if (this.ready) { const t = this.ctx.currentTime; this.noiseHit(t, 5000, 2, 'bandpass', 0.04, 0.03); } }
  uiClick() {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(660, t); o.frequency.exponentialRampToValueAtTime(440, t + 0.12);
    const g = ctx.createGain(); this.env(g, t, 0.005, 0.06, 0.2);
    o.connect(g).connect(this.sfx); o.start(t); o.stop(t + 0.3);
  }

  click(freq = 1800, gain = 0.1) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = freq;
    const g = ctx.createGain(); this.env(g, t, 0.002, gain, 0.04);
    o.connect(g).connect(this.sfx); o.start(t); o.stop(t + 0.06);
  }

  squelch(open = true) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.white;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = open ? 1900 : 1400; bp.Q.value = 0.9;
    const g = ctx.createGain();
    this.env(g, t, 0.005, 0.22, open ? 0.18 : 0.25);
    s.connect(bp).connect(g).connect(this.voice); s.start(t, Math.random()); s.stop(t + 0.35);
    const o = ctx.createOscillator(); o.frequency.value = open ? 1250 : 980;
    const og = ctx.createGain(); this.env(og, t + 0.02, 0.005, 0.05, 0.08);
    o.connect(og).connect(this.voice); o.start(t + 0.02); o.stop(t + 0.15);
  }

  setStatic(level, time = 0.3) {
    if (!this.ready) return;
    this.staticGain.gain.setTargetAtTime(level * 0.12, this.ctx.currentTime, time);
  }

  // A filtered "murmur" so radio lines feel spoken. pitch ~ speaker voice.
  murmur(text, pitch = 180, radio = true, rate = 1) {
    if (!this.ready || this.vol.voice <= 0.01) return 0;
    const ctx = this.ctx;
    let t = ctx.currentTime + 0.05;
    const words = text.replace(/[^a-zA-Z' ]/g, ' ').split(/\s+/).filter(Boolean);
    const out = ctx.createGain(); out.gain.value = 0.5;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = radio ? 1400 : 1000; bp.Q.value = radio ? 1.4 : 0.5;
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * (radio ? 3 : 1.2)); }
    shaper.curve = curve;
    out.connect(shaper).connect(bp).connect(this.voice);
    const vowels = [[700, 1200], [400, 2000], [300, 900], [500, 1700], [600, 1000], [350, 2300]];
    const src = ctx.createOscillator(); src.type = 'sawtooth'; src.frequency.value = pitch;
    const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.Q.value = 6;
    const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.Q.value = 8;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(f1).connect(g); src.connect(f2).connect(g);
    g.connect(out);
    const start = t;
    for (const w of words) {
      const syl = Math.max(1, Math.round(w.length / 3));
      for (let s = 0; s < syl; s++) {
        const d = rand(0.09, 0.16) / rate;
        const vw = vowels[(Math.random() * vowels.length) | 0];
        f1.frequency.setValueAtTime(vw[0], t); f2.frequency.setValueAtTime(vw[1], t);
        src.frequency.setValueAtTime(pitch * rand(0.92, 1.1), t);
        src.frequency.linearRampToValueAtTime(pitch * rand(0.85, 1.05), t + d);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.09, t + d * 0.25);
        g.gain.linearRampToValueAtTime(0.0001, t + d);
        t += d + 0.015;
      }
      t += rand(0.04, 0.09) / rate;
    }
    src.start(start); src.stop(t + 0.1);
    return t - start;
  }

  // Karplus-Strong plucked strings, pre-rendered per note
  buildGuitar() {
    const ctx = this.ctx;
    this.notes = {};
    const sr = ctx.sampleRate;
    const midis = [];
    for (let m = 38; m <= 81; m++) midis.push(m);
    for (const m of midis) {
      const f = 440 * Math.pow(2, (m - 69) / 12);
      const len = Math.floor(sr * 3.2);
      const buf = ctx.createBuffer(1, len, sr);
      const d = buf.getChannelData(0);
      const N = Math.round(sr / f);
      const ring = new Float32Array(N);
      for (let i = 0; i < N; i++) ring[i] = (Math.random() * 2 - 1) * (0.6 + 0.4 * Math.sin((i / N) * Math.PI));
      let idx = 0, prev = 0;
      const damp = 0.996 - (m - 38) * 0.00006;
      for (let i = 0; i < len; i++) {
        const cur = ring[idx];
        const next = ring[(idx + 1) % N];
        const v = damp * 0.5 * (cur + next);
        ring[idx] = v * 0.7 + prev * 0.3;
        prev = v;
        d[i] = cur * Math.min(1, i / 40);
        idx = (idx + 1) % N;
      }
      this.notes[m] = buf;
    }
  }

  pluck(midi, when = 0, gain = 0.22, pan = 0) {
    if (!this.ready || !this.notes[midi]) return;
    const ctx = this.ctx, t = ctx.currentTime + when;
    const s = ctx.createBufferSource(); s.buffer = this.notes[midi];
    const g = ctx.createGain(); g.gain.value = gain;
    const p = ctx.createStereoPanner(); p.pan.value = pan;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3800;
    s.connect(lp).connect(g).connect(p).connect(this.music);
    p.connect(this.fxSend);
    s.start(t);
    this.musicNodes.push(s);
    s.onended = () => { this.musicNodes = this.musicNodes.filter((n) => n !== s); };
  }

  pad(midis, dur = 8, gain = 0.03) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    lp.connect(g).connect(this.music); g.connect(this.fxSend);
    for (const m of midis) for (const det of [-6, 6]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.value = 440 * Math.pow(2, (m - 69) / 12); o.detune.value = det;
      o.connect(lp); o.start(t); o.stop(t + dur + 0.1);
    }
  }

  // Musical cues: sequences of arpeggiated chords
  cue(name) {
    if (!this.ready) return;
    const seqs = {
      // Dmaj9 - Bm7 - Gmaj7 - A
      warm: [[50, 57, 62, 66, 69, 64], [47, 54, 62, 66, 69], [43, 50, 59, 62, 66], [45, 52, 57, 61, 64, 69]],
      gentle: [[52, 59, 64, 67, 71], [48, 55, 60, 64, 67], [43, 55, 59, 62, 67], [50, 57, 62, 66]],
      uneasy: [[47, 54, 59, 62, 65], [46, 53, 58, 62], [44, 51, 56, 59, 62], [43, 50, 55, 58]],
      dark: [[38, 45, 50, 53, 56], [37, 44, 49, 52], [36, 43, 48, 51, 54], [38, 45, 50, 53]],
      ending: [[50, 57, 62, 65, 69], [46, 53, 58, 62, 65], [43, 50, 55, 58, 62], [45, 52, 57, 61, 64]],
      sting: [[45, 52, 57, 60, 63]],
    };
    const seq = seqs[name];
    if (!seq) return;
    const slow = name === 'dark' || name === 'ending' || name === 'uneasy';
    const barLen = slow ? 4.2 : 3.2;
    seq.forEach((chord, ci) => {
      const t0 = ci * barLen;
      chord.forEach((m, i) => this.pluck(m, t0 + i * (slow ? 0.42 : 0.28) + Math.random() * 0.03, 0.16 + (i === 0 ? 0.06 : 0), (i % 2 ? 0.3 : -0.3)));
      if (!slow && ci % 2 === 1) this.pluck(chord[chord.length - 1] + 12, t0 + 2.2, 0.08, 0.5);
    });
    if (slow) this.pad([seq[0][0] + 12, seq[0][2], seq[0][3]], seq.length * barLen, name === 'dark' ? 0.022 : 0.016);
  }

  stopMusic() {
    for (const n of this.musicNodes) { try { n.stop(); } catch { /* ignore */ } }
    this.musicNodes = [];
  }
}
