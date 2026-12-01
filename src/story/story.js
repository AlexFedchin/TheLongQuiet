import * as THREE from 'three';
import { CHAPTERS, NOTES, REPORTS, PROLOGUE, EPILOGUE } from './script.js';
import { POI } from '../world/layout.js';

import { wait as sleep } from '../engine/timing.js';

const OBJ = {
  explore: { t: 'Look around the cabin', target: 'cabin' },
  gear: { t: 'Take the radio, map and flashlight from the cabin', target: 'cabin' },
  relayA: { t: 'Restore Relay A on Birch Ridge', target: 'repeaterA' },
  relayB: { t: 'Restore Relay B on the north shore of Mirror Lake', target: 'repeaterB' },
  relayC: { t: 'Restore Relay C above the old guard station', target: 'repeaterC' },
  relayD: { t: 'Restore Relay D at the Orrin Dam', target: 'damHouse' },
  home: { t: 'Head back to the cabin', target: 'cabin' },
  sleep: { t: 'Get some sleep', target: 'cabin' },
  mine: { t: 'Get to the Kestrel Mine', target: 'mine' },
  findJune: { t: 'Find June', target: 'mine' },
  walkout: { t: 'Walk out into the morning', target: null },
};

function defaultState() {
  return {
    day: 1, phase: 'start', flags: {}, relays: { A: false, B: false, C: false, D: false },
    notes: [], inv: { radio: false, map: false, flashlight: false }, objective: 'explore',
    reports: [], zones: [], trust: 0,
  };
}

export class Story {
  constructor(g) {
    this.g = g;
    this.s = defaultState();
    this.busy = false;
    this.timers = [];
  }

  get flags() { return this.s.flags; }
  get objective() { return OBJ[this.s.objective] || null; }
  objectiveTarget() {
    const o = this.objective;
    if (!o || !o.target) return null;
    const p = POI[o.target];
    if (o.target.startsWith('repeater') || o.target === 'damHouse') return p.relay || p;
    if (o.target === 'mine' && this.s.phase === 'inMine') return POI.mine.den;
    return p;
  }

  setObjective(key, announce = true) {
    this.s.objective = key;
    if (announce && OBJ[key]) this.g.ui.showObjective(OBJ[key].t, true);
  }

  canSave() { return !this.busy && !this.g.dlg.busy && this.s.phase !== 'dawn' && this.s.phase !== 'ending'; }

  serialize() { return JSON.parse(JSON.stringify(this.s)); }
  load(state) {
    this.s = Object.assign(defaultState(), state);
    this.busy = false;
    // A save made before the day's opening call finished (the start-of-day autosave, or older saves that got stuck
    // there) replays that call: it is what hands out the day's objective and moves the story on.
    const intro = this['day' + this.s.day + 'Intro'];
    const needIntro = intro && !this.s.flags['intro' + this.s.day] && this.s.phase === 'start';
    if (needIntro && this.s.objective === 'sleep') this.s.objective = null; // stale "Get some sleep" from the night before
    this.applyEnvironment();
    if (OBJ[this.s.objective]) this.g.ui.showObjective(OBJ[this.s.objective].t, true);
    if (needIntro) this.run(() => this.runIntro(this.s.day));
  }

  async runIntro(day) {
    const intro = this['day' + day + 'Intro'];
    if (intro) await intro.call(this);
    this.s.flags['intro' + day] = true;
  }

  addNote(id) {
    if (!this.s.notes.includes(id)) { this.s.notes.push(id); this.g.ui.toast('Journal updated'); }
  }

  async run(fn) {
    this.busy = true;
    try { await fn(); } catch (e) { console.error(e); }
    this.busy = false;
  }

  say(lines) { return this.g.dlg.play(lines); }

  // ------------------------------------------------------------------ environment per state
  applyEnvironment() {
    const g = this.g, d = g.world.dynamic, s = this.s;
    for (const k of ['A', 'B', 'C', 'D']) {
      const lamp = d['lamp_' + k];
      if (lamp) lamp.material.color.setRGB(s.relays[k] ? 0.2 : 3, s.relays[k] ? 3 : 0.15, s.relays[k] ? 0.4 : 0.1);
    }
    for (const id of ['pickup_radio', 'pickup_map', 'pickup_flashlight']) {
      const key = id.replace('pickup_', '');
      if (d[id]) d[id].visible = !s.inv[key];
      g.setInteractEnabled(id, !s.inv[key]);
    }
    const messy = !!s.flags.cabinMess && s.day === 3;
    if (d.cabin_mess) d.cabin_mess.visible = messy;
    if (d.cabin_tidy) d.cabin_tidy.visible = !messy;
    if (d.floorboardInteract) d.floorboardInteract.enabled = !!s.flags.cabinMess && s.day >= 3;
    if (d.circled_map) d.circled_map.visible = !!s.flags.cabinMess && s.day <= 4 && !s.flags.mapTaken;
    g.setInteractEnabled('circled_map', !!s.flags.cabinMess && !s.flags.mapTaken && s.day <= 4);
    const day5 = s.day === 5;
    for (const id of ['lantern_june', 'june_radio']) if (d[id]) d[id].visible = day5;
    g.world.lanternsOn = day5;
    for (const id of ['final_tape', 'daniel', 'drawings', 'shaft', 'tape_shelf']) g.setInteractEnabled(id, day5);
    g.setInteractEnabled('lily_drawing', !s.notes.includes('lily_drawing'));
    g.world.towerLight = !(s.phase === 'dawn' || s.phase === 'ending');
    g.player.hasFlashlight = s.inv.flashlight;
    if (!s.inv.flashlight) g.player.setFlashlight(false);
    g.ui.setHasMap(s.inv.map);
    g.audio.state.dread = s.day >= 5 ? 0.8 : s.day === 4 ? 0.3 : s.flags.cabinMess ? 0.25 : 0;
  }

  // ------------------------------------------------------------------ flow
  async newGame() {
    this.s = defaultState();
    this.applyEnvironment();
    this.busy = true;
    await this.g.playIntro();
    this.busy = false;
    await this.startDay(1);
  }

  async startDay(day) {
    const g = this.g;
    const ch = CHAPTERS[day];
    this.s.day = day;
    this.s.phase = 'start';
    this.s.zones = [];
    this.s.objective = null; // the day's call hands out the next task
    g.time.hour = ch.hour;
    g.time.setWeather(ch.weather, true);
    const c = POI.cabin.frame;
    if (day === 1) {
      const p = POI.truck;
      g.player.teleport(p.x + 3.0, p.z - 2.5, Math.atan2(-(POI.cabin.x - p.x), -(POI.cabin.z - p.z)));
    } else {
      const bed = c.toWorld(-1.6, 0, -2.6);
      g.player.teleport(bed.x, bed.z, c.rot + Math.PI * 0.85);
    }
    this.applyEnvironment();
    g.renderer.post.uFade.value = 1;
    this.busy = true;
    await g.ui.chapterCard(day, ch.title, ch.date);
    if (day > 1 && POI.cabin.bed) await g.wakeUp();
    else g.fadeIn(2.5);
    this.busy = false;
    g.autosave();
    this.run(() => this.runIntro(day));
  }

  async day1Intro() {
    this.setObjective('explore');
    await sleep(2.5);
    await this.say([{ s: 'T', t: 'So this is Kestrel Cabin. Smaller than the picture. Most things are.' }]);
    this.g.audio.cue('warm');
  }

  async day2Intro() {
    await sleep(3);
    await this.say([
      { s: 'J', t: 'Morning, Kestrel. You alive down there?' },
      { choice: [
        { t: 'Slept like the dead.', then: [{ s: 'J', t: 'That\'s the altitude. Give it a week and you\'ll be up with the birds.' }] },
        { t: 'Something was scratching at the walls all night.', then: [{ s: 'J', t: 'Pine martens. Or a bear. ...Probably a marten. Keep your food in the tin.' }] },
        { t: 'I dreamed about water.', then: [{ s: 'J', t: '...', pause: 2 }, { s: 'J', t: 'The lake does that to people. Funny you say that, though.' }] },
      ] },
      { s: 'J', t: 'Relay B today. North shore of Mirror Lake. Take the lake trail south of the cabin, it loops up past the old campsite.' },
      { s: 'J', t: 'It\'s an easy walk. Bring a sandwich. Look at the water. That\'s an order from your coordinator.' },
    ]);
    this.s.phase = 'toB';
    this.setObjective('relayB');
  }

  async day3Intro() {
    await sleep(3);
    await this.say([
      { s: 'J', t: 'Kestrel, Halvorsen. Rise and shine.' },
      { s: 'J', t: 'Relay C sits on the hill above the old Kestrel Creek guard station. Go past the lake, cross the footbridge over the creek, and keep heading east.' },
      { s: 'J', t: 'The station\'s been empty a long time. Don\'t go poking around in the ruins, the floor\'s rotten through.' },
      { choice: [
        { t: 'Wouldn\'t dream of it.', then: [{ s: 'J', t: 'Uh-huh.' }] },
        { t: 'What happened to it?', then: [{ s: 'J', t: 'Nothing happened to it. People just stopped going there.' }] },
      ] },
    ]);
    this.s.phase = 'toC';
    this.setObjective('relayC');
  }

  async day4Intro() {
    await sleep(3.5);
    this.g.audio.cue('uneasy');
    await this.say([
      { s: 'J', t: 'Kestrel. You there?' },
      { choice: [
        { t: 'I\'m here. I barely slept.', then: [{ s: 'J', t: 'I know. Me neither.' }] },
        { t: 'Who was in my cabin, June?', set: 'askedIntruder', then: [{ s: 'J', t: '...', pause: 2.5 }, { s: 'J', t: 'Not on the radio, Sam. Not yet.' }] },
      ] },
      { s: 'J', t: 'Last relay. D, at the Orrin Dam, south-east of you. Take the overlook trail and follow the reservoir around.' },
      { s: 'J', t: 'The fog\'s thick this morning. Stay on the trail.' },
      { s: 'J', t: 'When it\'s done... I\'ll tell you everything. I promise you that.' },
    ]);
    this.s.phase = 'toD';
    this.setObjective('relayD');
  }

  async day5Intro() {
    const g = this.g;
    g.audio.setStatic(0.8, 0.5);
    await sleep(2.5);
    await this.say([
      { s: 'T', t: 'The base radio. Someone\'s on it.' },
      { s: 'J', t: 'Sam... Sam, are you there...', radio: 'weak' },
      { s: 'J', t: 'I found it. It\'s a tape deck. A tape deck and a car battery and a kitchen timer. That\'s all it ever was. That\'s all.', radio: 'weak' },
      { s: 'J', t: 'He\'s here, Sam. He\'s been sitting here this whole time. In his good coat.', radio: 'weak' },
      { s: 'J', t: 'There\'s a shaft. There\'s a rope. She\'s down there. I know she is.', radio: 'weak' },
      { s: 'J', t: 'I\'m going down to get her.', radio: 'weak' },
      { choice: [
        { t: 'June! June, wait for me!' },
        { t: 'June, don\'t. Please. I\'m coming.' },
      ], timeout: 0 },
      { s: 'T', t: 'Static. Nothing but static.' },
    ]);
    g.audio.setStatic(0, 1);
    this.s.phase = 'toMine';
    this.setObjective('mine');
    g.audio.cue('dark');
  }

  // ------------------------------------------------------------------ per-frame triggers
  update(dt) {
    const g = this.g, s = this.s;
    const p = g.player.pos;
    const near = (key, r) => { const q = POI[key]; return q && Math.hypot(p.x - q.x, p.z - q.z) < r; };
    const once = (id) => { if (s.zones.includes(id)) return false; s.zones.push(id); return true; };
    if (this.busy || g.dlg.busy) return;

    if (s.day === 1) {
      if (s.phase === 'toA' && near('birchMeadow', 45) && once('aspens')) this.run(() => this.d1Aspens());
      if (s.phase === 'returnA' && near('cabin', 18) && once('home1')) this.run(() => this.d1Home());
    }
    if (s.day === 2) {
      if (s.phase === 'toB' && near('campsite', 13) && once('camp')) this.run(() => this.say([{ s: 'T', t: 'Someone camped here. A long time ago.' }]));
      if (s.phase === 'returnB' && near('cabin', 18) && once('home2')) this.run(() => this.d2Home());
    }
    if (s.day === 3) {
      if (s.phase === 'toC' && near('bridge', 14) && once('bridge')) this.run(() => this.d3Bridge());
      if (s.phase === 'returnC' && near('cabin', 30) && once('home3')) this.run(() => this.d3Home());
      if (s.phase === 'sleep3' && g.time.hour > 20.95 && g.time.hour < 21.3 && once('nine3') && g.isIndoors()) this.run(() => this.nightTransmission());
    }
    if (s.day === 4) {
      if (s.phase === 'toD' && near('town', 55) && once('town')) this.run(() => this.say([{ s: 'T', t: 'Stone foundations, stumps, a fence going nowhere. A whole town under the water line.' }]));
      if (s.phase === 'sleep4' && (g.time.hour > 21.8 || g.time.hour < 4) && once('juneLeaves')) this.run(() => this.d4JuneLeaves());
    }
    if (s.day === 5) {
      if (s.phase === 'toMine' && Math.hypot(p.x - 0, p.z + 372) < 40 && once('halfway')) this.run(() => this.say([
        { s: 'J', t: '...so quiet down here...', radio: 'weak' },
        { s: 'S', t: 'June? June, can you hear me?' },
        { s: 'T', t: 'Nothing.' },
      ]));
      if (s.phase === 'toMine' && near('mine', 14) && once('mineArrive')) this.run(() => this.d5Arrive());
      if (s.phase === 'inMine' && POI.mine.den && Math.hypot(p.x - POI.mine.den.x, p.z - POI.mine.den.z) < 7 && once('den')) this.run(() => this.say([
        { s: 'T', t: 'Candles. Drawings. Shelves of tapes.' },
        { s: 'T', t: 'And someone sitting very still in a chair.' },
      ]));
      if (s.phase === 'dawn') {
        this.dawnT = (this.dawnT || 0) + dt;
        const m = POI.mine;
        if ((this.dawnT > 50 || Math.hypot(p.x - m.x, p.z - m.z) > 45) && once('end')) this.run(() => this.ending());
      }
    }
  }

  // ------------------------------------------------------------------ interactions
  prompt(id) {
    const s = this.s;
    if (id.startsWith('repeater_')) {
      const k = id.slice(-1);
      if (s.relays[k]) return { label: `Relay ${k} — working`, disabled: true };
      const need = { A: 'toA', B: 'toB', C: 'toC', D: 'toD' }[k];
      if (s.phase !== need) return { label: `Relay ${k} — not today`, disabled: true };
      return { label: `Repair Relay ${k}`, hold: 3.5 };
    }
    if (id === 'bed') return { label: this.canSleep() ? 'Sleep' : 'Sleep (not yet)', disabled: !this.canSleep() && !this.g.dlg.busy ? false : false };
    if (id === 'radio_base') return { label: 'Use base radio' };
    return null;
  }

  canSleep() { return this.s.phase.startsWith('sleep'); }

  onInteract(id) {
    const g = this.g, s = this.s;
    if (NOTES[id] && !id.startsWith('final')) {
      if (id === 'lily_drawing') { this.run(() => this.findDrawing()); return; }
      if (id === 'circled_map') { this.run(() => this.readCircledMap()); return; }
      if (id === 'records_box') { this.run(() => this.readRecords()); return; }
      if (id === 'logbook') { this.run(() => this.readLogbook()); return; }
      if (id === 'assignment_note') { this.run(() => this.readAssignment()); return; }
      this.addNote(id);
      g.ui.showNote(NOTES[id]);
      return;
    }
    if (id === 'truck') { this.addNote('unsent_letter'); g.ui.showNote(NOTES.unsent_letter); return; }
    if (id.startsWith('pickup_')) { this.pickup(id.replace('pickup_', '')); return; }
    if (id.startsWith('repeater_')) { this.run(() => this.repairRelay(id.slice(-1))); return; }
    if (id === 'bed') { this.trySleep(); return; }
    if (id === 'radio_base') { this.run(() => this.baseRadio()); return; }
    if (id === 'viewer') { g.useViewer(); if (s.day === 4 && !s.flags.viewer4) { s.flags.viewer4 = true; this.run(() => this.d4Viewer()); } return; }
    if (id === 'final_tape') { this.run(() => this.playFinalTape()); return; }
    if (id === 'daniel') { this.run(() => this.say([{ s: 'T', t: 'A wool coat. A hat. Hands folded in his lap like he\'s waiting for a bus.' }, { s: 'T', t: 'He\'s been here a long time. Since the fall of 1980, I\'d guess. Waiting.' }])); return; }
    if (id === 'drawings') { this.run(() => this.say([{ s: 'T', t: 'Crayon drawings, dozens of them. Towers. Trees. A big stick figure holding a small one\'s hand.' }, { s: 'T', t: 'Some of them are newer. Drawn by an adult, trying to draw like a child.' }])); return; }
    if (id === 'shaft') { this.run(() => this.atShaft()); return; }
    if (REPORTS[id]) this.onReport(id);
  }

  hasReport(id) {
    return !!REPORTS[id] && this.s.inv.radio && !this.s.reports.includes(id) && this.s.day < 5 && !(id === 'mine_entrance');
  }

  onReport(id) {
    if (!REPORTS[id] || this.s.reports.includes(id)) return;
    if (id === 'truck' || id === 'mine_entrance') { this.s.reports.push(id); this.run(() => this.say(REPORTS[id])); return; }
    if (!this.s.inv.radio) return;
    this.s.reports.push(id);
    this.run(() => this.say(REPORTS[id]));
  }

  pickup(what) {
    const s = this.s, g = this.g;
    s.inv[what] = true;
    g.audio.play('pickup', { gain: 0.5 });
    g.ui.toast({ radio: 'Took the handheld radio  ·  [R] to report', map: 'Took the map  ·  [M] to open', flashlight: 'Took the flashlight  ·  [F] to toggle' }[what]);
    this.applyEnvironment();
    if (s.day === 1 && s.inv.radio && s.inv.map && s.inv.flashlight && s.phase === 'gear') {
      s.phase = 'radioIntro';
      this.run(() => this.d1RadioIntro());
    } else if (s.day === 1 && s.phase === 'start' && !s.flags.sawNote) {
      this.setObjective('gear');
      s.phase = 'gear';
    }
  }

  async readAssignment() {
    const s = this.s;
    this.addNote('assignment_note');
    await this.g.ui.showNote(NOTES.assignment_note);
    if (!s.flags.sawNote) {
      s.flags.sawNote = true;
      if (s.day === 1 && (s.phase === 'start' || s.phase === 'gear')) {
        s.phase = 'gear';
        if (s.inv.radio && s.inv.map && s.inv.flashlight) { s.phase = 'radioIntro'; await this.d1RadioIntro(); }
        else this.setObjective('gear');
      }
    }
  }

  // ------------------------------------------------------------------ day 1
  async d1RadioIntro() {
    await sleep(1.5);
    this.g.audio.squelch(true);
    await this.say([
      { s: 'J', t: 'Kestrel Cabin, this is Halvorsen Lookout. Anybody home?' },
      { choice: [
        { t: 'This is Sam. I made it.', then: [{ s: 'J', t: 'There you are! I was starting to think the road ate you.' }] },
        { t: 'Who\'s asking?', then: [{ s: 'J', t: 'Who\'s asking, she says. The person signing your checks, smart guy.' }] },
        { t: '...', silent: true, then: [{ s: 'J', t: 'Push the button on the side, Sam. The big one. Like a walkie-talkie.' }, { s: 'S', t: 'Uh. Hi. Sam here.' }] },
      ], timeout: 14 },
      { s: 'J', t: 'It\'s June. We talked on the phone. Welcome to the edge of the world.' },
      { s: 'J', t: 'Step outside and look east. Way out, on the big peak past the rim — see the little tower? That\'s me.' },
      { choice: [
        { t: 'That\'s... really far away.', then: [{ s: 'J', t: 'Thirty miles as the crow flies. A lot closer as the radio flies.' }] },
        { t: 'You live up there? Alone?', then: [{ s: 'J', t: 'Me, a woodstove, and a pair of binoculars older than you.' }] },
      ] },
      { s: 'J', t: 'You read the letter? Relay A is up on Birch Ridge, west of you. Follow the trail past the woodpile, up through the aspens.' },
      { s: 'J', t: 'And Sam — the sun goes down fast in the basin. Keep that flashlight on you.' },
    ]);
    this.s.phase = 'toA';
    this.setObjective('relayA');
  }

  async d1Aspens() {
    await this.say([
      { s: 'J', t: 'How\'s the climb?' },
      { choice: [
        { t: 'Beautiful. The aspens are already going gold.', then: [{ s: 'J', t: 'They do that up there. Something about the soil. Always the first to turn and the last to let go.' }], trust: 1 },
        { t: 'Steep. My lungs are somewhere back by the cabin.', then: [{ s: 'J', t: 'You\'re at six thousand feet, flatlander. Breathe through your nose.' }] },
        { t: 'I\'ve seen trees before.', then: [{ s: 'J', t: 'Not these ones, you haven\'t.' }] },
      ] },
      { s: 'J', t: 'Can I tell you something? Most people who take a job like this are running from something.', pause: 0.5 },
      { s: 'J', t: 'You don\'t have to tell me what.' },
      { choice: [
        { t: 'Maybe later.', then: [{ s: 'J', t: 'Later\'s good. We\'ve got all summer.' }] },
        { t: 'I\'m not running. I\'m... pausing.', then: [{ s: 'J', t: 'Pausing. I like that. I might steal that.' }], trust: 1 },
        { t: 'What are you running from?', then: [{ s: 'J', t: 'Ha. Ask me again in a month.' }] },
      ] },
    ]);
  }

  async repairRelay(k) {
    const g = this.g, s = this.s;
    s.relays[k] = true;
    this.applyEnvironment();
    g.audio.play('relay', { gain: 0.6 });
    await sleep(0.3);
    g.audio.squelch(true);
    g.ui.toast(`Relay ${k} restored`);
    await sleep(1.2);
    if (k === 'A') {
      await this.say([
        { s: 'T', t: 'There\'s a maintenance tag inside the cabinet door. "Serviced — D.A. — 9/80."' },
        { s: 'J', t: 'Whoa — there it is! I\'ve got A on my board. Clean as a whistle. Nice work, Sam.' },
        { s: 'J', t: 'That\'s plenty for your first day. Head home and make some dinner. The sunset from your porch is the one thing in this job I can actually promise.' },
      ]);
      s.phase = 'returnA';
      this.setObjective('home');
      g.audio.cue('gentle');
    }
    if (k === 'B') await this.d2Transmission();
    if (k === 'C') await this.d3Transmission();
    if (k === 'D') await this.d4Confession();
  }

  async d1Home() {
    await this.say([
      { s: 'J', t: 'You made it back before dark. I\'m impressed. The last guy got lost twice.' },
      { s: 'S', t: 'There was a last guy?' },
      { s: 'J', t: '...Figure of speech. Get some sleep, Sam. Big day tomorrow. Well. Medium day.' },
    ]);
    this.s.phase = 'sleep1';
    this.setObjective('sleep');
  }

  // ------------------------------------------------------------------ day 2
  async findDrawing() {
    const g = this.g, s = this.s;
    await this.say([{ s: 'T', t: 'There\'s a rusted tin wedged under the rock. Something inside, wrapped in plastic.' }]);
    this.addNote('lily_drawing');
    g.setInteractEnabled('lily_drawing', false);
    await g.ui.showNote(NOTES.lily_drawing);
    g.audio.cue('uneasy');
    await this.say([
      { s: 'T', t: '"Dad\'s coming." Somebody left this here for a little girl to find.' },
      { choice: [
        { t: '[Radio] June, I found something at the campsite.', set: 'toldDrawing', then: [
          { s: 'J', t: 'What kind of something?' },
          { s: 'S', t: 'A kid\'s drawing, in a tin. "Me and Dad and the radio tower. Lily, age eight." And a note on the back. "Stay put. Dad\'s coming."' },
          { s: 'J', t: '...', pause: 3 },
          { s: 'J', t: 'I have to — I\'ll call you back.' },
        ], trust: 1 },
        { t: '[Keep it to yourself]', then: [{ s: 'T', t: 'I fold it carefully and put it in my pocket. It doesn\'t feel like mine to talk about.' }] },
      ] },
    ]);
  }

  async d2Transmission() {
    const g = this.g;
    await sleep(1.5);
    g.audio.setStatic(0.9, 0.4);
    await sleep(1.0);
    await this.say([
      { s: 'D', t: '...forty-one... forty-two... forty-three...' },
      { s: 'D', t: '...Lil, if you can hear this... follow the light home...' },
      { s: 'D', t: '...Dad\'s still here... Dad\'s still here...' },
    ]);
    g.audio.setStatic(0, 0.6);
    await sleep(1.2);
    await this.say([
      { choice: [
        { t: 'June? Did you just hear that?' },
        { t: 'June, there\'s somebody else on this channel.' },
      ] },
      { s: 'J', t: 'Hear what? I had you loud and clear, then a burst of noise.', pause: 1 },
      { s: 'S', t: 'A man\'s voice. Counting. Talking to someone called Lil.' },
      { s: 'J', t: 'That\'s skip. Atmospheric skip — signals bouncing off the ionosphere. You\'ll pick up truckers from Idaho, hams in Alaska. It happens in summer.' },
      { choice: [
        { t: 'It sounded close. Really close.', then: [{ s: 'J', t: 'Skip always sounds close. That\'s what makes it creepy.' }] },
        { t: 'Okay. Weird, though.', then: [{ s: 'J', t: 'Weird is the basin\'s middle name.' }] },
      ] },
      { s: 'J', t: 'Head on home, Sam. You did good today.' },
    ]);
    this.s.phase = 'returnB';
    this.setObjective('home');
  }

  async d2Home() {
    await this.say([
      { s: 'J', t: 'Can I tell you something embarrassing?' },
      { choice: [{ t: 'Always.' }, { t: 'Is it about the voice?', then: [{ s: 'J', t: 'No. It\'s not about the voice.' }] }] },
      { s: 'J', t: 'When nobody\'s on the channel, I talk anyway. Out loud. I narrate my day to the radio. "June is making coffee. June is looking at a hawk."' },
      { s: 'J', t: 'Ten summers up here does things to a person.' },
      { choice: [
        { t: 'Ten years? Why do you stay?', then: [{ s: 'J', t: 'Somebody has to watch the basin.', pause: 1 }] },
        { t: 'I talk to my truck, if that helps.', then: [{ s: 'J', t: 'It helps a little.' }], trust: 1 },
      ] },
      { s: 'J', t: 'Goodnight, Kestrel.' },
    ]);
    this.s.phase = 'sleep2';
    this.setObjective('sleep');
  }

  // ------------------------------------------------------------------ day 3
  async d3Bridge() {
    await this.say([
      { s: 'J', t: 'You at the creek yet? There used to be cutthroat trout in there as long as your forearm.' },
      { choice: [
        { t: 'Do you fish?', then: [{ s: 'J', t: 'I used to. Someone I knew could catch them with his bare hands. Lie on the bank, tickle their bellies. I never believed it until I saw it.' }] },
        { t: 'I\'m more of a canned-tuna person.', then: [{ s: 'J', t: 'Heathen.' }] },
      ] },
    ]);
  }

  async readLogbook() {
    const g = this.g, s = this.s;
    this.addNote('logbook');
    await g.ui.showNote(NOTES.logbook);
    if (s.flags.logbookTalk) return;
    s.flags.logbookTalk = true;
    g.audio.cue('uneasy');
    await this.say([
      { s: 'T', t: 'Daniel Ash. "June won\'t speak to me."' },
      { s: 'T', t: 'June.' },
      { choice: [
        { t: '[Radio] June... who\'s Daniel Ash?', set: 'confronted3', then: [
          { s: 'J', t: '...', pause: 3 },
          { s: 'J', t: 'Where did you find that name?' },
          { s: 'S', t: 'There\'s a logbook in the guard station. 1979. He talks about his daughter, Lily. And a wife named June.' },
          { s: 'J', t: 'June is a common name, Sam.' },
          { choice: [
            { t: 'Is it?', then: [{ s: 'J', t: 'Fix the relay. Please. We\'ll talk later.' }] },
            { t: 'Okay. Sorry.', then: [{ s: 'J', t: 'Don\'t be sorry. Just... fix the relay.' }] },
          ] },
        ] },
        { t: '[Radio] Found some old maintenance records at the station. Nothing interesting.', set: 'lied3', then: [
          { s: 'J', t: 'Good. Leave them. It\'s all rotten anyway.' },
          { s: 'T', t: 'She said that a little too fast.' },
        ] },
        { t: '[Say nothing]' },
      ] },
    ]);
  }

  async d3Transmission() {
    const g = this.g;
    await sleep(1.2);
    g.audio.setStatic(1, 0.4);
    await sleep(1);
    await this.say([
      { s: 'D', t: '...the light\'s on, Lil. Can you see it? Follow the rails. Follow the rails home...' },
      { s: 'D', t: '...I\'m sorry. I\'m so sorry. I\'m right here...' },
    ]);
    g.audio.setStatic(0, 0.8);
    await sleep(1.5);
    await this.say([
      { s: 'J', t: '...I heard it.', pause: 0.5 },
      { s: 'J', t: 'I heard it that time.' },
      { choice: [
        { t: 'June, who is that?', then: [{ s: 'J', t: 'Go home, Sam. It\'s getting late. Please just go home.' }] },
        { t: 'Are you okay?', then: [{ s: 'J', t: 'No. Go home, Sam. Please.' }], trust: 1 },
      ] },
    ]);
    this.s.phase = 'returnC';
    this.s.flags.cabinMess = true;
    this.applyEnvironment();
    this.setObjective('home');
  }

  async d3Home() {
    const g = this.g;
    g.audio.cue('sting');
    await this.say([
      { s: 'T', t: 'The door\'s wide open.' },
      { s: 'T', t: 'I closed it. I know I closed it.' },
    ]);
    this.s.phase = 'mess3';
    this.setObjective('home', false);
    g.ui.showObjective('Check the cabin', true);
  }

  async readCircledMap() {
    const g = this.g, s = this.s;
    this.addNote('circled_map');
    await g.ui.showNote(NOTES.circled_map);
    if (s.phase !== 'mess3') return;
    await this.say([
      { s: 'S', t: 'June. Someone\'s been in my cabin.' },
      { s: 'J', t: '...Are you hurt?', pause: 1 },
      { s: 'S', t: 'No. They went through everything. They drew on my map — they circled the old mine. "146.52, 9 PM."' },
      { s: 'J', t: '...', pause: 3 },
      { s: 'J', t: 'Lock the door tonight, Sam. Push the table against it if you have to.' },
      { choice: [
        { t: 'You know who it was.', then: [{ s: 'J', t: 'I\'ll call you in the morning. I promise.' }] },
        { t: 'What\'s at 146.52?', then: [{ s: 'J', t: 'Channel 3. ...Don\'t listen tonight, Sam. Just sleep.' }] },
      ] },
    ]);
    s.phase = 'sleep3';
    this.setObjective('sleep');
    g.audio.state.dread = 0.35;
  }

  async nightTransmission() {
    const g = this.g;
    g.audio.setStatic(0.7, 0.8);
    await sleep(1.5);
    await this.say([
      { s: 'T', t: 'Nine o\'clock. The base radio clicks on by itself.' },
      { s: 'D', t: '...good night, Lil. Good night, little bird. Dad\'s right here. Dad\'s still here...' },
    ]);
    g.audio.setStatic(0, 1);
  }

  // ------------------------------------------------------------------ day 4
  async d4Viewer() {
    await this.say([
      { s: 'T', t: 'A church steeple, sticking straight up out of the reservoir. Like it\'s trying to breathe.' },
      { s: 'S', t: 'June. There\'s a church in the middle of the reservoir.' },
      { s: 'J', t: 'Old Orrin. They flooded the town in \'58 for the dam. When the water\'s low you can walk the old streets.' },
      { s: 'J', t: 'Lily used to call it the drowned castle.' },
      { s: 'S', t: '...Lily?' },
      { s: 'J', t: '...', pause: 3 },
      { s: 'J', t: 'Fix the relay, Sam.' },
    ]);
  }

  async readRecords() {
    const g = this.g, s = this.s;
    this.addNote('records_box');
    await g.ui.showNote(NOTES.records_box);
    if (!s.flags.records) {
      s.flags.records = true;
      g.audio.cue('dark');
      await this.say([
        { s: 'T', t: '"Decommissioned. No further maintenance is authorized."' },
        { s: 'T', t: 'There is no project. There never was a job.' },
        { s: 'T', t: 'There\'s just June.' },
      ]);
    }
  }

  async d4Confession() {
    const g = this.g, s = this.s;
    await sleep(1);
    await this.say([
      { s: 'J', t: 'All four. I can see all four of them on my board.', pause: 0.8 },
      { s: 'J', t: 'Thank you, Sam.' },
    ]);
    const openers = [
      { t: 'You lied to me, June. It\'s Ash, not Hollis.', then: [] },
      { t: 'Lily was your daughter.', then: [] },
    ];
    if (s.flags.records) openers.push({ t: 'I found the newspaper. And the memo. There is no job.', then: [] });
    await this.say([
      { choice: openers },
      { s: 'J', t: '...', pause: 2.5 },
      { s: 'J', t: 'Hollis was my name before I married him. I went back to it after.' },
      { s: 'J', t: 'Yes. Lily was my daughter.', pause: 1.2 },
      { s: 'J', t: 'Daniel put those relays up. After she was gone he kept them running. Every night on channel 3 he\'d talk to her. Telling her which way to walk. Then in the fall of 1980 he went down into the basin and he didn\'t come back.' },
      { s: 'J', t: 'They shut the network down. And for nine years it was quiet.' },
      { s: 'J', t: 'Then last October I heard him. Just for a second, under the static on my set. His voice. Counting.' },
      { s: 'J', t: 'One relay can hear a signal. Four relays can tell you where it\'s coming from. I couldn\'t walk down there myself. I couldn\'t... I can\'t go near that basin.' },
      { s: 'J', t: 'So I put an ad in the paper.' },
      { choice: [
        { t: 'You used me.', then: [{ s: 'J', t: 'Yes. I did. Would you have come if I\'d told you the truth?' }, { s: 'S', t: '...' }] },
        { t: 'You could have just told me.', then: [{ s: 'J', t: 'And you would have gotten back in your truck. Anyone would.' }], trust: 1 },
        { t: 'Is he alive?', then: [{ s: 'J', t: 'I don\'t know. I don\'t know what I want the answer to be.' }], trust: 1 },
      ] },
      { s: 'J', t: 'The signal is coming from the Kestrel Mine. The place I circled on your map.' },
      { s: 'J', t: 'That was me, in your cabin. I came down two nights ago. I needed his old survey maps — they were under the floorboards. That cabin was ours, Sam. Before.' },
      { s: 'J', t: 'I\'m sorry I frightened you.' },
      { s: 'J', t: 'I\'m going to the mine.' },
      { choice: [
        { t: 'Not alone. Wait for me — we\'ll go together in the morning.', set: 'promisedMorning', then: [{ s: 'J', t: '...Okay. In the morning.', pause: 1 }] },
        { t: 'June, whatever\'s in there, you don\'t want to find it.', then: [{ s: 'J', t: 'I\'ve wanted to find it for ten years.' }] },
      ] },
      { s: 'J', t: 'Go home, Sam. Get some rest. You\'ve done more than anyone had a right to ask.' },
    ]);
    s.phase = 'returnD';
    this.setObjective('home');
    s.phase = 'sleep4';
    this.setObjective('sleep', false);
    g.ui.showObjective('Head back to the cabin and get some sleep', true);
  }

  async d4JuneLeaves() {
    await this.say([
      { s: 'J', t: 'Sam. Are you awake?' },
      { s: 'J', t: 'I\'m sorry. I couldn\'t wait. I\'m already on the old mine road. I can see my breath.' },
      { s: 'J', t: 'Don\'t follow me in the dark. I mean it. I\'ll call you at first light.' },
      { choice: [
        { t: 'June, turn around. Please.', then: [{ s: 'J', t: 'Goodnight, Kestrel.' }] },
        { t: 'Call me the second you get there.', then: [{ s: 'J', t: 'I will. Goodnight, Kestrel.' }] },
      ] },
    ]);
  }

  // ------------------------------------------------------------------ day 5
  async d5Arrive() {
    const g = this.g;
    await this.say([
      { s: 'T', t: 'Her lantern. Still lit, sitting in the mud by the rails.' },
      { s: 'S', t: 'June? June!' },
      { s: 'T', t: 'Just the rain, and something dripping, deep inside.' },
    ]);
    this.s.phase = 'inMine';
    this.setObjective('findJune');
    g.audio.cue('uneasy');
  }

  async playFinalTape() {
    const g = this.g, s = this.s;
    if (s.flags.tapePlayed) { await this.say([{ s: 'T', t: 'I can\'t listen to it again.' }]); return; }
    s.flags.tapePlayed = true;
    g.player.moveEnabled = false;
    g.audio.play('tape_button', { gain: 0.6 });
    await sleep(0.4);
    g.audio.setStatic(0.35, 0.5);
    await this.say([
      { s: 'D', t: 'June.', radio: 'tape' },
      { s: 'D', t: 'If anyone ever finds this, I hope it\'s you. ...I hope it isn\'t.', radio: 'tape' },
      { s: 'D', t: 'I didn\'t leave her at the campsite. I brought her up here. To the mine. She wanted to see the ore cart. I had a bottle in my pack.', radio: 'tape' },
      { s: 'D', t: 'I sat down by the rails, and I closed my eyes. For a minute. Just a minute.', radio: 'tape' },
      { s: 'D', t: 'When I opened them she wasn\'t there. I found her flashlight at the edge of the shaft. Still on.', radio: 'tape' },
      { s: 'D', t: 'I couldn\'t get down to her. And when they came, I told them the campsite. I told them she went toward the lake.', radio: 'tape' },
      { s: 'D', t: 'I let them drag the lake for three weeks, June. I let you hate that lake.', radio: 'tape' },
      { s: 'D', t: 'So I come here. And I sit with her. And I play the tapes, so she isn\'t alone in the dark.', radio: 'tape' },
      { s: 'D', t: 'I\'ve set the deck to keep playing. After. Every night at nine.', radio: 'tape' },
      { s: 'D', t: 'I\'m sorry, Junie. I\'m so sorry. Tell her Dad\'s still here.', radio: 'tape' },
    ]);
    g.audio.setStatic(0, 1.5);
    g.player.moveEnabled = true;
    await sleep(1);
    await this.say([{ s: 'T', t: 'The tape runs out. The deck clicks off.' }]);
  }

  async atShaft() {
    const g = this.g, s = this.s;
    if (s.flags.shaftDone) return;
    await this.say([
      { s: 'T', t: 'A rope, tied off on the old headframe, running straight down into the black. It\'s taut.' },
      { s: 'T', t: 'June\'s radio is lying at the edge. Hissing.' },
    ]);
    if (!s.flags.tapePlayed) {
      await this.say([{ s: 'T', t: 'There\'s a tape deck on the table behind me. Still wired up.' }]);
      return;
    }
    s.flags.shaftDone = true;
    g.player.moveEnabled = false;
    g.player.lookTarget = POI.mine.shaftPos.clone().add(new THREE.Vector3(0, -2, 0));
    g.audio.setStatic(0.25, 1);
    g.audio.cue('ending');
    await this.say([
      { s: 'J', t: '...Sam?', radio: 'weak' },
      { s: 'J', t: 'I\'ve got her. I\'ve got her, Sam. She\'s so small.', radio: 'weak' },
      { choice: [
        { t: 'June, come up. Please. I\'ll pull you up.' },
        { t: 'Stay with me. Keep talking to me.' },
        { t: '...', silent: true },
      ], timeout: 16 },
      { s: 'J', t: 'It\'s quiet down here. It\'s so quiet.', radio: 'weak', pause: 1 },
      { s: 'J', t: 'You know what she used to call this basin? The long quiet. Because you could hear everything and nothing at the same time.', radio: 'weak' },
      { s: 'J', t: 'Don\'t come down, Sam. Go home. Turn the relays off for me. Let him rest.', radio: 'weak' },
      { s: 'J', t: 'Goodnight, Kestrel.', radio: 'weak', pause: 2 },
    ]);
    g.audio.setStatic(0, 3);
    await sleep(2);
    await this.say([{ s: 'T', t: 'The rope goes slack.' }]);
    await sleep(1.5);
    await this.dawn();
  }

  async dawn() {
    const g = this.g, s = this.s;
    await g.fadeOut(3);
    await sleep(1.5);
    g.player.lookTarget = null;
    s.phase = 'dawn';
    g.time.hour = 5.55;
    g.time.setWeather('clear', true);
    const m = POI.mine;
    g.player.teleport(m.x + 1.5, m.z + 10, Math.atan2(-(POI.towerFar.x - m.x), -(POI.towerFar.z - m.z)));
    this.applyEnvironment();
    g.player.setFlashlight(false);
    g.player.moveEnabled = true;
    g.audio.state.dread = 0;
    this.setObjective('walkout');
    await sleep(1);
    g.fadeIn(5);
    await sleep(4);
    await this.say([
      { s: 'T', t: 'Morning. The storm\'s gone east.' },
      { s: 'T', t: 'Out past the rim, on the big peak, the lookout\'s light is off.' },
    ]);
  }

  async ending() {
    const g = this.g;
    this.s.phase = 'ending';
    g.audio.cue('ending');
    await g.fadeOut(5);
    await g.ui.textSlides(EPILOGUE, { slow: true });
    await g.ui.credits();
    g.finishGame();
  }

  // ------------------------------------------------------------------ cabin radio & sleep
  async baseRadio() {
    const s = this.s, g = this.g;
    if (!s.inv.radio) { await this.say([{ s: 'T', t: 'A big old base station. The handheld should be around here somewhere.' }]); return; }
    const key = `base${s.day}_${s.phase}`;
    if (s.flags[key]) { await this.say([{ s: 'T', t: 'Just static on channel 3.' }]); return; }
    s.flags[key] = true;
    if (s.day === 1 && s.phase === 'sleep1') {
      await this.say([
        { s: 'S', t: 'June, you up?' },
        { s: 'J', t: 'I\'m a lookout, Sam. I\'m always up. What\'s wrong?' },
        { choice: [
          { t: 'Nothing. Just... it\'s really dark out here.', then: [{ s: 'J', t: 'Go outside and look up. Then tell me it\'s dark.' }], trust: 1 },
          { t: 'Just checking the base set works.', then: [{ s: 'J', t: 'Loud and clear, technician.' }] },
        ] },
        { s: 'J', t: 'Goodnight, Kestrel.' },
      ]);
    } else if (s.day === 2 && s.phase === 'sleep2') {
      await this.say([
        { s: 'S', t: 'June? That voice today. Did you really not hear anything?' },
        { s: 'J', t: '...', pause: 2.5 },
        { s: 'J', t: 'Goodnight, Sam.' },
      ]);
    } else if (s.day === 4 && s.phase === 'sleep4') {
      await this.say([
        { s: 'S', t: 'June? Are you still there?' },
        { s: 'J', t: 'I\'m here. I\'m packing a bag. Flashlight, rope, thermos.' },
        { s: 'J', t: 'Isn\'t it funny? I\'ve watched this basin through binoculars every day for nine years. I know every tree. I\'ve never walked any of it.' },
      ]);
    } else {
      await this.say([{ s: 'S', t: 'Kestrel to Halvorsen, checking in.' }, { s: 'J', t: 'Halvorsen hears you, Kestrel. Keep at it.' }]);
    }
  }

  trySleep() {
    const g = this.g;
    if (!this.canSleep()) {
      const lines = {
        start: 'I just got here. I should look around first.', gear: 'Not now. I should get my gear together.', radioIntro: 'Not now.',
        toA: 'I should get Relay A working first.', toB: 'Relay B first. Then sleep.', toC: 'I need to get to Relay C.', toD: 'One more relay. Then sleep.',
        returnA: 'I should head back... wait, I am back.', mess3: 'Not with the cabin like this. What happened here?', toMine: 'Sleep? June is out there.', inMine: '...',
      };
      this.run(() => this.say([{ s: 'T', t: lines[this.s.phase] || 'I can\'t sleep now.' }]));
      return;
    }
    this.run(async () => {
      await g.goToSleep();
      await this.startDay(this.s.day + 1);
    });
  }
}

export { OBJ };
