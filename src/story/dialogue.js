// Plays dialogue line arrays: subtitles + radio sfx + recorded voices + choices.
import { wait, TIMING } from '../engine/timing.js';
import { log } from '../log.js';
const NAMES = { J: 'June', S: 'You', D: '???', T: '', N: '' };

export class Dialogue {
  constructor(ui, audio, story) {
    this.ui = ui;
    this.audio = audio;
    this.story = story;
    this.busy = false;
    this.queue = [];
    this.skip = false;
    this.radioOpen = false;
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Enter' || e.code === 'NumpadEnter') this.skip = true;
    });
  }

  play(lines) {
    return new Promise((resolve) => {
      this.queue.push({ lines, resolve });
      if (!this.busy) this.pump();
    });
  }

  async pump() {
    this.busy = true;
    while (this.queue.length) {
      const { lines, resolve } = this.queue.shift();
      await this.runLines(lines);
      await this.closeRadio();
      resolve();
    }
    this.busy = false;
  }

  async openRadio() {
    if (this.radioOpen) return;
    this.radioOpen = true;
    this.audio.squelch(true);
    await wait(0.25);
  }

  async closeRadio() {
    if (!this.radioOpen) return;
    this.radioOpen = false;
    this.audio.squelch(false);
    await wait(0.2);
  }

  async runLines(lines) {
    if (this.voices && !TIMING.fast) {
      const flat = [];
      // every line that might play, including the player's own replies (spoken as S)
      const reply = (t) => (t.startsWith('[Radio]') ? t.replace('[Radio]', '').trim() : t.startsWith('[') ? null : t);
      const walk = (ls) => { for (const l of ls) { if (l.choice) l.choice.forEach((o) => { const r = !o.silent && reply(o.t); if (r) flat.push({ s: 'S', t: r }); if (o.then) walk(o.then); }); else flat.push(l); } };
      walk(lines);
      this.voices.prefetch(flat);
    }
    for (const line of lines) {
      if (line.choice) { await this.runChoice(line); continue; }
      await this.line(line);
    }
  }

  async line(l) {
    const speaker = l.s;
    const radio = speaker === 'J' || speaker === 'S';
    if (radio && this.story.s.inv.radio) await this.openRadio();
    else await this.closeRadio();
    if (l.pause) await wait(l.pause);
    if (l.t === '...') { this.ui.subtitle(speaker, NAMES[speaker], '. . .', l.radio); await wait(1.6); this.ui.subtitle(null); return; }
    let voiceDur = 0;
    let handle = null;
    if (this.voices && !TIMING.fast && this.voices.has(speaker, l.t)) {
      const p = this.voices.get(speaker, l.t);
      const buf = p ? await Promise.race([p, wait(0.8)]) : null;
      if (buf) {
        // June and Daniel come through the radio; Sam is heard dry (his own voice), his thoughts close and intimate
        const mode = speaker === 'J' ? (l.radio === 'weak' ? 'weak' : 'radio') : speaker === 'D' ? (l.radio === 'tape' ? 'tape' : 'transmission') : speaker === 'T' ? 'thought' : 'dry';
        handle = this.voices.play(buf, mode);
      }
    }
    if (!TIMING.fast) log('SAY', `${speaker}: ${l.t.length > 90 ? l.t.slice(0, 88) + '…' : l.t}`, this.voices && this.voices.has(speaker, l.t) ? (handle ? undefined : 'voice not ready in time') : 'no recording');
    if (speaker === 'D') this.audio.setStatic(handle ? 0.45 : 0.9, 0.2);
    const dur = handle ? (handle.dur + 0.45) / 0.65 : Math.max(2.2, l.t.length * 0.055 + 1.1, voiceDur + 0.6) * TIMING.scale;
    this.skip = false;
    await this.ui.typeSubtitle(speaker, NAMES[speaker], l.t, l.radio, () => this.skip);
    const t0 = performance.now();
    this.skip = false;
    while ((performance.now() - t0) / 1000 < dur * 0.65) {
      if (this.skip) { if (handle) handle.stop(); break; }
      await wait(0.05);
    }
    this.ui.subtitle(null);
    if (speaker === 'D') this.audio.setStatic(0.5, 0.4);
    await wait(0.28);
  }

  async runChoice(node) {
    await this.closeRadio();
    const opts = node.choice;
    const silentIdx = opts.findIndex((o) => o.silent);
    const timeout = node.timeout ?? (silentIdx >= 0 ? 14 : 0);
    const idx = await this.ui.choose(opts.map((o) => o.t), timeout, silentIdx);
    const o = opts[idx] || opts[opts.length - 1];
    this.lastChoice = opts[idx] ? idx : opts.length - 1;
    log('CHOICE', `picked ${idx + 1}/${opts.length}${opts[idx] ? '' : ' (timeout/fallback)'}: ${o.t}`, opts.map((x) => x.t.slice(0, 40)));
    if (o.set) this.story.s.flags[o.set] = true;
    if (o.trust) this.story.s.trust += o.trust;
    let text = o.t;
    if (!o.silent && !text.startsWith('[')) await this.line({ s: 'S', t: text });
    else if (text.startsWith('[Radio]')) await this.line({ s: 'S', t: text.replace('[Radio]', '').trim() });
    if (o.then) await this.runLines(o.then);
  }
}
