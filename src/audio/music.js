// Scheduled music: composed pieces played by synthesized instruments (guitar, felt piano, cello, pads).
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

const CH = {
  // guitar voicings (low → high)
  D: [50, 57, 62, 66], Bm: [47, 54, 59, 62], G: [43, 50, 55, 59], A: [45, 52, 57, 61], DF: [42, 50, 57, 62], Em: [40, 47, 52, 55],
  Asus: [45, 52, 57, 62], Dm: [50, 57, 62, 65], Bb: [46, 53, 58, 62], F: [41, 48, 53, 57], C: [48, 55, 60, 64], Gm: [43, 50, 55, 58],
  Gmaj: [43, 47, 50, 55, 59, 67], Cmaj: [48, 52, 55, 60, 64], Dmaj: [50, 54, 57, 62, 66], Emin: [40, 47, 52, 55, 59, 64],
};

export class Music {
  constructor(audio) {
    this.audio = audio;
    this.events = [];
    this.current = null;
    this.timer = null;
  }

  get ctx() { return this.audio.ctx; }

  ensureOut(radio) {
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.value = 0;
    if (radio) {
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 280;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
      const sh = ctx.createWaveShaper(); const c = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; c[i] = Math.tanh(x * 1.8); } sh.curve = c;
      out.connect(hp).connect(lp).connect(sh).connect(this.audio.music);
      lp.connect(this.audio.fxSend);
    } else {
      out.connect(this.audio.music);
      const send = ctx.createGain(); send.gain.value = 0.35;
      out.connect(send).connect(this.audio.fxSend);
    }
    return out;
  }

  // ------------------------------------------------------------ voices
  pluck(m, t, gain = 0.2, pan = 0) {
    const buf = this.audio.notes[m];
    if (!buf) return;
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = buf;
    const g = ctx.createGain(); g.gain.value = gain;
    const p = ctx.createStereoPanner(); p.pan.value = pan;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3400;
    s.connect(lp).connect(g).connect(p).connect(this.out);
    s.start(t);
    s.stop(t + 3.3);
  }

  strum(chord, t, gain = 0.14, up = false, spread = 0.018) {
    const notes = up ? [...chord].reverse() : chord;
    notes.forEach((m, i) => this.pluck(m, t + i * spread, gain * (up ? 0.7 : 1), (i / notes.length - 0.5) * 0.5));
  }

  keys(m, t, dur = 1.5, gain = 0.12, pan = 0.15) {
    const ctx = this.ctx;
    const f = mtof(m);
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    out.gain.exponentialRampToValueAtTime(gain * 0.35, t + 0.4);
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur + 1.2);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(2600, t); lp.frequency.exponentialRampToValueAtTime(900, t + dur);
    const p = ctx.createStereoPanner(); p.pan.value = pan;
    out.connect(lp).connect(p).connect(this.out);
    for (const [mult, type, g] of [[1, 'triangle', 0.7], [2, 'sine', 0.22], [3, 'sine', 0.06]]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f * mult; o.detune.value = (Math.random() - 0.5) * 4;
      const og = ctx.createGain(); og.gain.value = g;
      o.connect(og).connect(out); o.start(t); o.stop(t + dur + 1.3);
    }
  }

  bowed(m, t, dur, gain = 0.05, pan = -0.2) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m);
    const vib = ctx.createOscillator(); vib.frequency.value = 5.2;
    const vg = ctx.createGain(); vg.gain.value = mtof(m) * 0.006;
    vib.connect(vg).connect(o.frequency);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 650; lp.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(1.2, dur * 0.4));
    g.gain.setValueAtTime(gain, t + dur * 0.75);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.8);
    const p = ctx.createStereoPanner(); p.pan.value = pan;
    o.connect(lp).connect(g).connect(p).connect(this.out);
    o.start(t); vib.start(t); o.stop(t + dur + 0.9); vib.stop(t + dur + 0.9);
  }

  pad(ms, t, dur, gain = 0.02) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.5);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100;
    lp.connect(g).connect(this.out);
    for (const m of ms) for (const det of [-7, 7]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det;
      o.connect(lp); o.start(t); o.stop(t + dur + 0.6);
    }
  }

  // ------------------------------------------------------------ pieces (return [{t, fn}] relative to start)
  titleTheme() {
    const beat = 60 / 76, bar = beat * 4, ev = [];
    const prog = ['D', 'Bm', 'G', 'A', 'DF', 'G', 'Em', 'A', 'Bm', 'G', 'D', 'A', 'G', 'DF', 'Em', 'Asus'];
    const arp = [0, 2, 3, 1, 2, 3, 1, 2];
    prog.forEach((c, bi) => {
      const v = CH[c];
      const t0 = bi * bar;
      arp.forEach((ix, k) => ev.push({ t: t0 + k * beat / 2 + Math.random() * 0.012, fn: (t) => this.pluck(k === 0 ? v[0] : v[ix] + (k > 4 && ix === 3 ? 12 : 0), t, k === 0 ? 0.2 : 0.13, (k % 2 ? 0.25 : -0.25)) }));
      if (bi >= 8) ev.push({ t: t0, fn: (t) => this.bowed(v[0] - 12, t, bar * 0.95, 0.035) });
      ev.push({ t: t0, fn: (t) => this.pad([v[1] + 12, v[2] + 12], t, bar, 0.008) });
    });
    // melody (bar, beat, midi, beats)
    const mel = [[4, 0, 74, 2], [4, 2, 73, 1], [4, 3, 71, 1], [5, 0, 69, 3], [6, 0, 71, 1.5], [6, 1.5, 69, 0.5], [6, 2, 67, 2], [7, 0, 69, 4],
      [8, 0, 78, 2], [8, 2, 76, 2], [9, 0, 74, 3], [9, 3, 71, 1], [10, 0, 74, 2], [10, 2, 76, 2], [11, 0, 73, 4],
      [12, 0, 71, 1.5], [12, 1.5, 74, 0.5], [12, 2, 76, 2], [13, 0, 74, 3], [14, 0, 71, 2], [14, 2, 69, 2], [15, 0, 69, 4]];
    for (const [b, bt, m, d] of mel) ev.push({ t: b * bar + bt * beat, fn: (t) => this.keys(m, t, d * beat, 0.1) });
    return { ev, length: prog.length * bar };
  }

  introTheme() {
    const beat = 60 / 62, bar = beat * 4, ev = [];
    const prog = ['Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'Gm', 'A', 'Dm', 'Bb', 'F', 'C', 'Gm', 'Bb', 'A', 'A'];
    prog.forEach((c, bi) => {
      const v = CH[c];
      const t0 = bi * bar;
      [0, 2, 3, 1, 3, 2].forEach((ix, k) => ev.push({ t: t0 + k * beat * 0.66 + Math.random() * 0.02, fn: (t) => this.pluck(v[ix] + (k === 4 ? 12 : 0), t, k === 0 ? 0.18 : 0.11, k % 2 ? 0.3 : -0.3) }));
      ev.push({ t: t0, fn: (t) => this.pad([v[0] + 12, v[1] + 12, v[2] + 12], t, bar * 1.02, bi < 4 ? 0.01 : 0.016) });
      if (bi >= 4) ev.push({ t: t0, fn: (t) => this.bowed(v[0] - 12, t, bar * 0.98, 0.04) });
    });
    const mel = [[4, 0, 69, 3], [4, 3, 67, 1], [5, 0, 65, 4], [6, 0, 67, 2], [6, 2, 70, 2], [7, 0, 69, 4],
      [8, 0, 74, 3], [8, 3, 72, 1], [9, 0, 70, 3], [9, 3, 69, 1], [10, 0, 72, 2], [10, 2, 69, 2], [11, 0, 67, 4],
      [12, 0, 70, 2], [12, 2, 69, 2], [13, 0, 65, 4], [14, 0, 64, 2], [14, 2, 61, 2], [15, 0, 62, 4]];
    for (const [b, bt, m, d] of mel) ev.push({ t: b * bar + bt * beat, fn: (t) => this.keys(m, t, d * beat, 0.11, -0.1) });
    const end = prog.length * bar;
    ev.push({ t: end, fn: (t) => { this.strum(CH.Dm, t, 0.16, false, 0.06); this.pad([62, 65, 69], t, 8, 0.016); this.bowed(38, t, 7, 0.045); this.keys(74, t + 0.5, 6, 0.08); } });
    return { ev, length: end + 9, once: true };
  }

  cassetteSong() {
    const beat = 60 / 96, bar = beat * 4, ev = [];
    const prog = ['Gmaj', 'Cmaj', 'Gmaj', 'Dmaj', 'Emin', 'Cmaj', 'Gmaj', 'Dmaj'];
    prog.forEach((c, bi) => {
      const v = CH[c];
      const t0 = bi * bar;
      [[0, false, 0.15], [1, false, 0.1], [1.5, true, 0.08], [2, false, 0.12], [2.5, true, 0.08], [3, false, 0.1], [3.5, true, 0.08]].forEach(([bt, up, g]) => ev.push({ t: t0 + bt * beat, fn: (t) => this.strum(v, t, g, up, 0.012) }));
      ev.push({ t: t0, fn: (t) => this.pluck(v[0] - 12 > 38 ? v[0] - 12 : v[0], t, 0.18, 0) });
    });
    const mel = [[0, 0, 74, 1], [0, 1, 71, 1], [0, 2, 74, 2], [1, 0, 76, 1.5], [1, 1.5, 74, 0.5], [1, 2, 72, 2], [2, 0, 71, 1], [2, 1, 74, 1], [2, 2, 79, 2], [3, 0, 78, 4],
      [4, 0, 76, 1.5], [4, 1.5, 74, 0.5], [4, 2, 71, 2], [5, 0, 72, 1], [5, 1, 76, 1], [5, 2, 74, 2], [6, 0, 71, 1], [6, 1, 69, 1], [6, 2, 67, 2], [7, 0, 69, 4]];
    for (const [b, bt, m, d] of mel) ev.push({ t: b * bar + bt * beat, fn: (t) => this.keys(m, t, d * beat * 0.9, 0.09, 0) });
    return { ev, length: prog.length * bar };
  }

  // ------------------------------------------------------------ transport
  play(name, opts = {}) {
    if (!this.audio.ready) return;
    this.stop(opts.crossfade ?? 1.5);
    const ctx = this.ctx;
    this.out = this.ensureOut(!!opts.radio);
    const gain = opts.gain ?? 1;
    this.out.gain.setValueAtTime(0.0001, ctx.currentTime);
    this.out.gain.exponentialRampToValueAtTime(gain, ctx.currentTime + (opts.fadeIn ?? 2));
    const gen = { title: () => this.titleTheme(), intro: () => this.introTheme(), cassette: () => this.cassetteSong() }[name];
    if (!gen) return;
    this.current = { name, gen, start: ctx.currentTime + 0.15, idx: 0, piece: gen(), out: this.out, loop: opts.loop ?? !['intro'].includes(name) };
    const cur = this.current;
    cur.piece.ev.sort((a, b) => a.t - b.t);
    this.timer = setInterval(() => this.tick(cur), 120);
    this.tick(cur);
  }

  tick(cur) {
    if (cur !== this.current) return;
    const now = this.ctx.currentTime;
    const horizon = now + 1.0;
    while (true) {
      const e = cur.piece.ev[cur.idx];
      if (!e) {
        if (cur.loop) { cur.start += cur.piece.length; cur.piece = cur.gen(); cur.piece.ev.sort((a, b) => a.t - b.t); cur.idx = 0; continue; }
        if (now > cur.start + cur.piece.length) { clearInterval(this.timer); this.current = null; }
        break;
      }
      const t = cur.start + e.t;
      if (t > horizon) break;
      if (t >= now - 0.05) e.fn(Math.max(t, now));
      cur.idx++;
    }
  }

  stop(fade = 1.5) {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.current && this.current.out && this.ctx) {
      const g = this.current.out.gain, t = this.ctx.currentTime;
      g.cancelScheduledValues(t);
      g.setValueAtTime(Math.max(0.0001, g.value), t);
      g.exponentialRampToValueAtTime(0.0001, t + Math.max(0.05, fade));
      const out = this.current.out;
      setTimeout(() => { try { out.disconnect(); } catch { /* ignore */ } }, (fade + 3.5) * 1000);
    }
    this.current = null;
  }

  get playing() { return this.current ? this.current.name : null; }
}
