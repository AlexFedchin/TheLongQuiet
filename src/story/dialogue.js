// Plays dialogue line arrays: subtitles + radio sfx + recorded voices + choices.
import { wait, TIMING, gameNow } from '../engine/timing.js';
import { log } from '../log.js';
import { is } from '../input.js';
// T = Sam's thoughts out loud (voiced); N = things he notices or reads (subtitle only, never voiced)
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
      if (is(e, 'skip')) this.skip = true;
    });
  }

  // Play a list of lines. Story beats queue up behind each other. Lines the player triggers (a thought about something
  // they looked at, a report to June) pass { interruptible: true }: they cut off whatever interruptible line is playing
  // instead of queueing behind it, are skipped while a story conversation is on, and the same one can't be triggered
  // twice in a row. Resolves when the lines are done (or were cut off / refused).
  play(lines, opts = {}) {
    return new Promise((resolve) => {
      const item = { lines, resolve, interruptible: !!opts.interruptible, key: opts.key || lines.map((l) => l.t || '').join('|') };
      if (item.interruptible) {
        if (this.busy && this.cur && !this.cur.interruptible) { log('SAY', 'player line skipped: a story conversation is playing', item.key.slice(0, 60)); resolve(false); return; }
        if (!this.canRepeat(item.key)) { log('SAY', 'player line refused: same as the last one', item.key.slice(0, 60)); resolve(false); return; }
        this.queue = this.queue.filter((q) => { if (q.interruptible) q.resolve(false); return !q.interruptible; });
        if (this.busy && this.cur) this.abortCurrent();
        this.queue.unshift(item);
      } else this.queue.push(item);
      if (!this.busy) this.pump();
    });
  }

  // the same player-triggered lines can't play twice in a row (until something else was said, or a minute passed)
  canRepeat(key) { return !(this.last && this.last.key === key && gameNow() - this.last.t < 60000); }
  // true when nothing is playing, or only a player-triggered line that a new one may cut off
  canInterrupt() { return !this.busy || !!(this.cur && this.cur.interruptible); }

  abortCurrent() {
    const c = this.cur;
    if (!c || c.aborted) return;
    c.aborted = true;
    if (this.handle) { this.handle.stop(); this.handle = null; }
    this.ui.subtitle(null);
    log('SAY', 'cut off by a new line');
  }

  // Drop everything from the old game (save loaded, new game, back to title): the playing line is cut, its choice box
  // removed, and neither it nor the queued conversations ever resolve, so the sequences waiting on them stop there.
  reset() {
    this.gen = (this.gen || 0) + 1;
    if (this.cur) this.cur.aborted = true;
    if (this.handle) { this.handle.stop(); this.handle = null; }
    this.queue = [];
    this.cur = null;
    this.busy = false;
    this.last = null;
    if (this.radioOpen) { this.radioOpen = false; this.audio.squelch(false); }
    this.audio.setStatic?.(0, 0.1);
    this.ui.cancelChoice();
    this.ui.subtitle(null);
    log('SAY', 'dialogue reset (old game left behind)');
  }

  async pump() {
    this.busy = true;
    const gen = this.gen;
    while (this.queue.length) {
      const item = this.queue.shift();
      this.cur = item;
      this.last = { key: item.key, t: gameNow() };
      await this.runLines(item.lines);
      if (gen !== this.gen) return; // reset while this was playing: a new game owns the dialogue now
      if (!item.aborted || !this.queue.length || !this.queue[0].interruptible) await this.closeRadio();
      if (gen !== this.gen) return;
      this.cur = null;
      item.resolve(!item.aborted);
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
    const item = this.cur;
    for (const line of lines) {
      if (item && item.aborted) return;
      if (line.choice) { await this.runChoice(line); continue; }
      await this.line(line);
    }
  }

  async line(l) {
    const speaker = l.s;
    const item = this.cur;
    const cut = () => !!(item && item.aborted);
    const radio = (speaker === 'J' || speaker === 'S') && l.radio !== 'live'; // 'live': said in person, not over the radio
    if (radio && this.story.s.inv.radio) await this.openRadio();
    else await this.closeRadio();
    if (l.pause) await wait(l.pause);
    if (l.t === '...') { this.ui.subtitle(speaker, NAMES[speaker], '. . .', l.radio); await wait(1.6); this.ui.subtitle(null); return; }
    let voiceDur = 0;
    let handle = null;
    if (TIMING.rec && TIMING.recHook && this.voices && this.voices.has(speaker, l.t)) TIMING.recHook({ k: 'voice', who: speaker, text: l.t, radio: l.radio || '' });
    if (this.voices && !TIMING.fast && this.voices.has(speaker, l.t)) {
      const p = this.voices.get(speaker, l.t);
      const buf = p ? await Promise.race([p, wait(0.8)]) : null;
      if (buf) {
        // June and Daniel come through the radio; Sam is heard dry (his own voice), his thoughts close and intimate
        const mode = speaker === 'J' ? (l.radio === 'weak' ? 'weak' : l.radio === 'live' ? 'dry' : 'radio') : speaker === 'D' ? (l.radio === 'tape' ? 'tape' : 'transmission') : speaker === 'T' ? 'thought' : 'dry';
        if (cut()) return;
        handle = this.voices.play(buf, mode);
        this.handle = handle;
      }
    }
    if (!TIMING.fast) log('SAY', `${speaker}: ${l.t.length > 90 ? l.t.slice(0, 88) + '…' : l.t}`, speaker === 'N' ? 'note (subtitle only)' : this.voices && this.voices.has(speaker, l.t) ? (handle ? undefined : 'voice not ready in time') : 'no recording');
    if (speaker === 'D') this.audio.setStatic(handle ? 0.45 : 0.9, 0.2);
    const dur = handle ? (handle.dur + 0.45) / 0.65 : Math.max(2.2, l.t.length * 0.055 + 1.1, voiceDur + 0.6) * TIMING.scale;
    this.skip = false;
    await this.ui.typeSubtitle(speaker, NAMES[speaker], l.t, l.radio, () => this.skip || cut());
    // hold the line for its length in unpaused time (the Esc menu freezes this along with the voice)
    const t0 = gameNow();
    this.skip = false;
    while ((gameNow() - t0) / 1000 < dur * 0.65) {
      if (this.skip || cut()) { if (handle) handle.stop(); break; }
      await wait(0.05);
    }
    if (this.handle === handle) this.handle = null;
    if (cut()) return;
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
    if (this.cur && this.cur.aborted) return;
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
