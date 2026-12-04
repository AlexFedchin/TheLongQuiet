// Music: recorded pieces from OpenGameArt (bbatv, migfus20, SpringySpringo) and Kevin MacLeod (CC BY — see CREDITS.md), streamed from
// public/sfx through Web Audio so they share the music bus, reverb, voice ducking and the cassette's radio chain.
const TRACKS = { title: 'music_title', intro: 'music_intro', cassette: 'music_cassette', search: 'music_search' };

export class Music {
  constructor(audio) {
    this.audio = audio;
    this.current = null;
  }

  get ctx() { return this.audio.ctx; }

  ensureOut(radio) {
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.value = 0;
    if (radio) {
      // a small cassette deck speaker: narrow band, a little saturation, slow wow
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 280;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3600;
      const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 1400; pk.gain.value = 3;
      const sh = ctx.createWaveShaper(); const c = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; c[i] = Math.tanh(x * 1.8) / Math.tanh(1.8); } sh.curve = c;
      out.connect(hp).connect(pk).connect(lp).connect(sh).connect(this.audio.music);
      const send = ctx.createGain(); send.gain.value = 0.6;
      sh.connect(send).connect(this.audio.fxSend);
    } else {
      out.connect(this.audio.music);
      const send = ctx.createGain(); send.gain.value = 0.25;
      out.connect(send).connect(this.audio.fxSend);
    }
    return out;
  }

  play(name, opts = {}) {
    const a = this.audio;
    if (!a.ready) return;
    this.stop(opts.crossfade ?? 1.5);
    const key = TRACKS[name];
    const info = a.index[key];
    const ctx = this.ctx;
    const out = this.ensureOut(!!opts.radio);
    const gain = opts.gain ?? 1;
    out.gain.setValueAtTime(0.0001, ctx.currentTime);
    out.gain.exponentialRampToValueAtTime(gain, ctx.currentTime + (opts.fadeIn ?? 2));
    const cur = { name, out, el: null, src: null };
    this.current = cur;
    const start = () => {
      if (this.current !== cur) return;
      const i = a.index[key];
      if (!i) return;
      const el = new Audio('./sfx/' + i.files[0]);
      el.loop = opts.loop ?? name !== 'intro';
      if (opts.radio) el.preservesPitch = false;
      cur.el = el;
      cur.src = ctx.createMediaElementSource(el);
      cur.src.connect(out);
      if (opts.radio) this.wow(cur, el);
      el.onended = () => { if (this.current === cur) this.current = null; };
      el.play().catch(() => {});
    };
    if (info) start(); else if (a.loaded) a.loaded.then(start);
  }

  // tape wow & flutter: tiny, slow playback-rate drift
  wow(cur, el) {
    const t0 = performance.now();
    cur.wowTimer = setInterval(() => {
      const t = (performance.now() - t0) / 1000;
      el.playbackRate = 1 + 0.0035 * Math.sin(t * 2 * Math.PI * 0.55) + 0.0012 * Math.sin(t * 2 * Math.PI * 2.3);
    }, 50);
  }

  stop(fade = 1.5) {
    const cur = this.current;
    this.current = null;
    if (!cur || !this.ctx) return;
    const g = cur.out.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(Math.max(0.0001, g.value), t);
    g.exponentialRampToValueAtTime(0.0001, t + Math.max(0.05, fade));
    setTimeout(() => {
      clearInterval(cur.wowTimer);
      if (cur.el) { cur.el.pause(); cur.el.removeAttribute('src'); cur.el.load(); }
      try { cur.out.disconnect(); if (cur.src) cur.src.disconnect(); } catch { /* ignore */ }
    }, (fade + 0.5) * 1000);
  }

  get playing() { return this.current ? this.current.name : null; }
}
