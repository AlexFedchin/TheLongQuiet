// Recorded voice lines (Chatterbox / VoxCPM2, see scripts/voice) played through radio / tape / inner-voice chains.
function loadArrayBuffer(url) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('GET', url);
    x.responseType = 'arraybuffer';
    x.onload = () => (x.status === 200 || (x.status === 0 && x.response) ? resolve(x.response) : reject(new Error(url + ' ' + x.status)));
    x.onerror = () => reject(new Error(url));
    x.send();
  });
}

export class VoiceBank {
  constructor(audio) {
    this.audio = audio;
    this.index = null;
    this.buffers = new Map();
    this.pending = new Map();
    this.ready = this.loadIndex();
    this.current = null;
  }

  async loadIndex() {
    try {
      const buf = await loadArrayBuffer('./voice/lines.json');
      this.index = JSON.parse(new TextDecoder().decode(buf));
    } catch {
      this.index = {};
    }
  }

  has(who, text) { return !!(this.index && this.index[who + '|' + text]); }

  get(who, text) {
    const e = this.index && this.index[who + '|' + text];
    if (!e || !this.audio.ready) return null;
    if (this.buffers.has(e.file)) return Promise.resolve(this.buffers.get(e.file));
    if (this.pending.has(e.file)) return this.pending.get(e.file);
    const p = loadArrayBuffer('./voice/' + e.file)
      .then((ab) => this.audio.ctx.decodeAudioData(ab))
      .then((b) => { this.buffers.set(e.file, b); this.pending.delete(e.file); return b; })
      .catch(() => { this.pending.delete(e.file); return null; });
    this.pending.set(e.file, p);
    return p;
  }

  prefetch(lines) {
    for (const l of lines) if (l && l.s && l.t) this.get(l.s, l.t);
  }

  // Plays a buffer through a speaker-specific chain. mode: 'radio' | 'weak' | 'transmission' | 'tape' | 'dry'
  play(buffer, mode) {
    const a = this.audio, ctx = a.ctx, t = ctx.currentTime + 0.02;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const out = ctx.createGain();
    out.gain.value = 1;
    let node = src;
    const chain = (n) => { node.connect(n); node = n; return n; };
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass';
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
    const pk = ctx.createBiquadFilter(); pk.type = 'peaking';
    const sh = ctx.createWaveShaper();
    const curve = (k) => { const c = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; c[i] = Math.tanh(x * k) / Math.tanh(k); } return c; };
    const extra = [];
    if (mode === 'radio' || mode === 'weak') {
      hp.frequency.value = mode === 'weak' ? 420 : 300; lp.frequency.value = mode === 'weak' ? 2600 : 3300;
      pk.frequency.value = 1700; pk.gain.value = 5; pk.Q.value = 1;
      sh.curve = curve(mode === 'weak' ? 3.2 : 2.2);
      chain(hp); chain(pk); chain(sh); chain(lp);
      if (mode === 'weak') { // fading signal: slow gain wobble + dropouts
        const lfo = ctx.createOscillator(); lfo.frequency.value = 0.7;
        const lg = ctx.createGain(); lg.gain.value = 0.35;
        lfo.connect(lg).connect(out.gain); lfo.start(t); extra.push(lfo);
        out.gain.value = 0.7;
      }
    } else if (mode === 'transmission') {
      hp.frequency.value = 480; lp.frequency.value = 2400; pk.frequency.value = 1200; pk.gain.value = 6; pk.Q.value = 0.8;
      sh.curve = curve(3.6);
      chain(hp); chain(pk); chain(sh); chain(lp);
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.45;
      const lg = ctx.createGain(); lg.gain.value = 0.3;
      lfo.connect(lg).connect(out.gain); lfo.start(t); extra.push(lfo);
      out.gain.value = 0.75;
    } else if (mode === 'tape') {
      hp.frequency.value = 140; lp.frequency.value = 4200; pk.frequency.value = 900; pk.gain.value = 2; pk.Q.value = 0.7;
      sh.curve = curve(1.4);
      chain(hp); chain(pk); chain(sh); chain(lp);
      // wow & flutter
      const wow = ctx.createOscillator(); wow.frequency.value = 0.55;
      const wg = ctx.createGain(); wg.gain.value = 9;
      wow.connect(wg).connect(src.detune); wow.start(t); extra.push(wow);
      const fl = ctx.createOscillator(); fl.frequency.value = 7.5;
      const fg = ctx.createGain(); fg.gain.value = 3;
      fl.connect(fg).connect(src.detune); fl.start(t); extra.push(fl);
    } else if (mode === 'thought') {
      // inner voice: close and soft, no room around it
      hp.frequency.value = 90; lp.frequency.value = 9000; chain(hp); chain(lp);
      out.gain.value = 0.9;
    } else {
      hp.frequency.value = 80; chain(hp);
    }
    node.connect(out);
    out.connect(a.voice);
    const send = ctx.createGain(); send.gain.value = mode === 'tape' ? 0.45 : mode === 'thought' ? 0.03 : 0.15;
    out.connect(send).connect(a.fxSend);
    src.start(t);
    const dur = buffer.duration;
    for (const e of extra) e.stop(t + dur + 0.2);
    // duck the music under speech
    a.music.gain.setTargetAtTime(a.vol.music * 0.8 * 0.45, ctx.currentTime, 0.25);
    const handle = {
      dur,
      stop: () => { try { src.stop(); } catch { /* already stopped */ } },
      ended: new Promise((r) => { src.onended = r; }),
    };
    handle.ended.then(() => { if (this.current === handle) { this.current = null; a.music.gain.setTargetAtTime(a.vol.music * 0.8, ctx.currentTime, 0.8); } });
    this.current = handle;
    return handle;
  }
}
