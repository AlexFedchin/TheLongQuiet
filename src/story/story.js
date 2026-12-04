import * as THREE from 'three';
import { CHAPTERS, NOTES, REPORTS, PROLOGUE, EPILOGUE, RELAY_STEPS, DAY_DATES } from './script.js';
import { POI, MINE, insideMine } from '../world/layout.js';

import { wait as sleep, TIMING } from '../engine/timing.js';
import { log } from '../log.js';
import { kb } from '../input.js';
import { TIMING as TIMING_ } from '../engine/timing.js';
import {
  BANTER, WILDLIFE, LILY_STONES, LILY_FINALE, LILY_TELL_BEFORE, LILY_TELL_AFTER, POI_THOUGHTS, POI_APPROACH, SIDE_REPORTS,
  WEATHER_READ, DAY1_HOME, DAY1_COOKED, DAY1_SUNSET, DAY2_CRATE, CHORE_THOUGHTS, NOTES_SIDE,
  REQUESTS, REQUEST_LINES, LINK_LINES, FISH_LINES, REPORT_NAMES,
} from './side.js';

Object.assign(NOTES, NOTES_SIDE);

// day 5, on the way to the mine: what Sam says into the handheld (nobody answers)
const JUNE_CALLS = [
  { t: 'June, it\'s Sam. Come in.', after: 'Static.' },
  { t: 'June? Talk to me. Just say something. Anything.' },
  { t: 'Halvorsen, this is Kestrel. Come in, Halvorsen.', after: "The rain on the radio's grille. Nothing else." },
  { t: 'June!', shout: true },
  { t: 'I\'m on the trail, June. I\'m coming. Just hold on.' },
  { t: 'Please. Please answer me.' },
];
Object.assign(REPORTS, SIDE_REPORTS);
const _v = new THREE.Vector3(), _f = new THREE.Vector3();

const OBJ = {
  explore: { t: 'Look around the cabin', target: 'cabin' },
  gear: { t: 'Take the radio, map and flashlight from the cabin', target: 'cabin' },
  relayA: { t: 'Restore Relay A on Birch Ridge', target: 'repeaterA' },
  relayB: { t: 'Restore Relay B on the north shore of Mirror Lake', target: 'repeaterB' },
  relayC: { t: 'Restore Relay C above the old guard station', target: 'repeaterC' },
  relayD: { t: 'Restore Relay D at the Orrin Dam', target: 'damHouse' },
  home: { t: 'Head back to the cabin', target: 'cabin' },
  chop: { t: 'Split some firewood at the chopping block', target: 'cabin' },
  lightStove: { t: 'Light the stove in the cabin', target: 'cabin' },
  cook: { t: 'Cook dinner on the stove', target: 'cabin' },
  sunset: { t: 'Watch the sunset from the porch rocker', target: 'cabin' },
  weather: { t: 'Read the fire weather station in the lake meadow', target: 'weather' },
  supplies: { t: 'Pick up the supply crate at the road gate', target: 'crate' },
  stow: { t: 'Bring the supplies home and put them away', target: 'cabin' },
  rest2: { t: 'The afternoon is yours — explore, or sit on the porch until evening', target: null },
  rest3: { t: 'The rest of the day is yours. Be back inside by dark', target: 'cabin' },
  rest4: { t: 'Head home and rest until nightfall', target: 'cabin' },
  sleep: { t: 'Get some sleep', target: 'cabin' },
  bearings: { t: 'At nine, take bearings on the voice from the base radio', target: 'cabin' },
  mine: { t: 'Get to the Kestrel Mine', target: 'mine' },
  findJune: { t: 'Find June', target: 'mine' },
  deck: { t: 'Turn off the tape deck', target: 'mine' },
  haul: { t: 'Pull June up', target: 'mine' },
  walkout: { t: 'Walk down the ridge trail to Relay A and shut it down', target: 'repeaterA' },
};

function defaultState() {
  return {
    day: 1, phase: 'start', flags: {}, relays: { A: false, B: false, C: false, D: false },
    notes: [], inv: { radio: false, map: false, flashlight: false, crate: false }, objective: 'explore',
    reports: [], zones: [], trust: 0,
    wildlife: [], lily: [], banter: {}, bestSkip: 0,
    requests: {}, seenR: [], links: [], bestFish: 0, // June's daily asks, reportable things seen, clues connected
    rsteps: {}, bearings: {}, // bearings: night 4, the direction of the voice from each relay (degrees) // relay repair progress: steps done (1 battery, 2 cabinet open, 3 new board, 4 tuned; then logged = restored)
  };
}

export class Story {
  constructor(g) {
    this.g = g;
    this.s = defaultState();
    this.busy = false;
    this.timers = [];
    this.walked = 0; this.quietT = 0; this.lastP = null;
    this.watch = { phase: null, objective: null, day: null, flags: 0, notes: 0 };
    this.hookWorld();
  }

  // Wrap a few cabin interactables (built in world/cabin.js) so the story hears about them.
  hookWorld() {
    const its = this.g.world?.interactables || [];
    const wrap = (id, after) => { const it = its.find((i) => i.id === id); if (!it || !it.onUse) return; const orig = it.onUse; it.onUse = (g, x) => { orig(g, x); after(); }; };
    wrap('stove', () => this.onStove());
    wrap('trunk', () => this.onTrunk());
    wrap('sit_rocker', () => this.onRocker());
    for (const it of its) if (/^sit_(log\d|stump)/.test(it.id)) wrap(it.id, () => this.onRocker(true)); // the seats round the yard fire pit
  }

  get flags() { return this.s.flags; }
  get objective() { return OBJ[this.s.objective] || null; }
  objectiveTarget() {
    const o = this.objective;
    if (!o || !o.target) return null;
    const p = POI[o.target];
    if (o.target.startsWith('repeater') || o.target === 'damHouse') return p.relay || p;
    if (o.target === 'mine' && (this.s.phase === 'inMine' || this.s.phase === 'shutdown')) return POI.mine.den;
    if (o.target === 'mine' && this.s.phase === 'haul') return POI.mine.shaftPos;
    return p;
  }

  setObjective(key, announce = true) {
    if (key !== this.s.objective) { log('OBJ', `${this.s.objective || '-'} -> ${key}`, OBJ[key] ? OBJ[key].t : undefined); this.g.checkpointDue = true; } // saved once the story is free
    this.s.objective = key;
    if (announce && OBJ[key]) this.g.ui.showObjective(OBJ[key].t, true);
  }

  canSave() { return !this.busy && !this.g.dlg.busy && this.s.phase !== 'dawn' && this.s.phase !== 'ending'; }

  serialize() { return JSON.parse(JSON.stringify(this.s)); }
  load(state) {
    this.s = Object.assign(defaultState(), state);
    this.s.inv = Object.assign(defaultState().inv, this.s.inv);
    // saves from before the evening update: day 2's old "head home" phase now leads to the supply crate
    if (this.s.day === 2 && this.s.phase === 'returnB') { this.s.phase = 'supplies'; this.s.objective = 'supplies'; log('LOAD', 'migrated old day-2 save: returnB -> supplies'); }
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
    try { await fn(); } catch (e) { console.error('story sequence failed', e); }
    this.busy = false;
  }

  say(lines) { return this.g.dlg.play(lines); }
  // a line the player triggered (looked at something, reported it): cuts off the previous one instead of queueing
  remark(lines) { return this.g.dlg.play(lines, { interruptible: true }); }

  // ------------------------------------------------------------------ environment per state
  applyEnvironment() {
    const g = this.g, d = g.world.dynamic, s = this.s;
    for (const k of ['A', 'B', 'C', 'D']) {
      const lamp = d['lamp_' + k];
      const on = s.relays[k] || (s.rsteps[k] || 0) >= 4;
      if (lamp) lamp.material.color.setRGB(on ? 0.2 : 3, on ? 3 : 0.15, on ? 0.4 : 0.1);
    }
    for (const id of ['pickup_radio', 'pickup_map', 'pickup_flashlight']) {
      const key = id.replace('pickup_', '');
      if (d[id]) d[id].visible = !s.inv[key];
      g.setInteractEnabled(id, !s.inv[key]);
    }
    const messy = !!s.flags.cabinMess && s.day === 3;
    // day 3: coming home, the door is standing open until Sam steps inside (it stays shut otherwise: see Game.passDoor)
    if (d.cabinState) d.cabinState.doorOpen = this.doorAjar();
    g.setInteractEnabled('door_cabin', !this.doorAjar()); // standing open: you just walk in
    if (d.cabin_mess) d.cabin_mess.visible = messy;
    if (d.cabin_tidy) d.cabin_tidy.visible = !messy;
    if (d.floor_hole) d.floor_hole.visible = !!s.flags.cabinMess && s.day >= 3; // the pried-up board (see the floorboard)
    if (d.floorboardInteract) d.floorboardInteract.enabled = !!s.flags.cabinMess && s.day >= 3;
    if (d.circled_map) d.circled_map.visible = !!s.flags.cabinMess && s.day <= 4 && !s.flags.mapTaken;
    g.setInteractEnabled('circled_map', !!s.flags.cabinMess && !s.flags.mapTaken && s.day <= 4);
    const day5 = s.day === 5;
    // June: on the rope only while she is hauled up (haulUp drives her); sitting on the ore cart rails at dawn if she
    // walked out with Sam
    if (d.june) {
      const sit = s.flags.ending === 'light' && (s.phase === 'dawn' || s.phase === 'ending');
      if (sit) { if (d.june.mode !== 'sit') d.june.show('sit'); } else if (!(s.phase === 'haul' && s.flags.hauled)) d.june.show('hidden');
    }
    for (const id of ['lantern_june', 'june_radio']) if (d[id]) d[id].visible = day5;
    g.world.lanternsOn = day5;
    for (const id of ['final_tape', 'daniel', 'drawings', 'shaft', 'tape_shelf', 'lily_diary']) g.setInteractEnabled(id, day5);
    g.setInteractEnabled('lily_drawing', !s.notes.includes('lily_drawing'));
    // the lookout lamp: off at dawn if June walked out with Sam; burning on, with nobody to put it out, if she didn't
    g.world.towerLight = !(s.phase === 'dawn' || s.phase === 'ending') || s.flags.ending === 'dark';
    const lampA = g.world.dynamic.lamp_A;
    if (lampA && s.flags.networkOff) lampA.material.color.setRGB(0.15, 0.12, 0.1);
    g.player.hasFlashlight = s.inv.flashlight;
    if (!s.inv.flashlight) g.player.setFlashlight(false);
    g.ui.setHasMap(s.inv.map);
    // side content
    const crateOut = s.day === 2 && s.phase === 'supplies' && !s.inv.crate && !s.flags.stowed;
    if (d.supply_crate) d.supply_crate.visible = crateOut;
    if (d.crateCollider) d.crateCollider.enabled = crateOut;
    g.setInteractEnabled('supply_crate', crateOut);
    g.setInteractEnabled('stow_food', !!s.inv.crate);
    g.player.speedMul = s.inv.crate ? 0.78 : 1;
    for (let n = 1; n <= 5; n++) if (d['lily_tin_' + n]) d['lily_tin_' + n].visible = !s.lily.includes(n);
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
    const cab = g.world.dynamic.cabinState; // a new morning: lamps out, stove cold
    if (cab) Object.assign(cab, { lamp: null, deskLamp: false, stove: false });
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
    g.saveChapter(day);
    log('STORY', `day ${day} begins`, { title: ch.title, hour: ch.hour, weather: ch.weather, trust: this.s.trust });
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
      { s: 'J', t: 'And there\'s a fire weather station in the meadow by the lake, right off the trail. Read me the instruments on your way. I need the numbers for my board.' },
    ]);
    this.s.phase = 'toB';
    this.setObjective(this.s.flags.weather ? 'relayB' : 'weather');
  }

  async day3Intro() {
    await sleep(3);
    await this.say([
      { s: 'J', t: 'Kestrel, Halvorsen. Rise and shine.' },
      { s: 'J', t: 'See the haze? That\'s smoke. There\'s a fire over past Sisters, forty miles out. The wind\'s carrying it away from us. It\'ll just make the sunset pretty.' },
      { s: 'J', t: 'Relay C sits on the hill above the old Kestrel Creek guard station. Go past the lake, cross the footbridge over the creek, and keep heading east.' },
      { s: 'J', t: 'The station\'s been empty a long time. Don\'t go poking around in the ruins, the floor\'s rotten through.' },
      { choice: [
        { t: 'Wouldn\'t dream of it.', then: [{ s: 'J', t: 'Uh-huh.' }] },
        { t: 'What happened to it?', then: [{ s: 'J', t: 'Nothing happened to it. People just stopped going there.' }] },
      ] },
    ]);
    await this.askRequest(3);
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
      ...(this.s.flags.listened3 ? [
        { s: 'J', t: 'You listened last night. Didn\'t you.' },
        { s: 'S', t: 'He said good night to her.' },
        { s: 'J', t: '...He always does.', pause: 1.5 },
      ] : this.s.flags.missed3 ? [{ s: 'J', t: 'Thank you for not listening last night.', pause: 0.6 }] : []),
      { s: 'J', t: 'Last relay. D, at the Orrin Dam, south-east of you. Take the overlook trail and follow the reservoir around.' },
      { s: 'J', t: 'The fog\'s thick this morning. Good for the fire. Bad for you. Stay on the trail.' },
      { s: 'J', t: 'When it\'s done... I\'ll tell you everything. I promise you that.' },
    ]);
    await this.askRequest(4);
    this.s.phase = 'toD';
    this.setObjective('relayD');
  }

  async day5Intro() {
    const g = this.g;
    g.audio.setStatic(0.8, 0.5);
    await sleep(2.5);
    await this.say([
      { s: 'N', t: 'The base radio. Someone\'s on it.' },
      { s: 'J', t: 'Sam... Sam, are you there...', radio: 'weak' },
      { s: 'J', t: this.s.flags.promisedMorning ? 'I said I\'d wait for you. I\'m sorry. I couldn\'t.' : 'I\'m at the mine. I couldn\'t wait for the light.', radio: 'weak' },
      { s: 'J', t: 'There\'s a room at the end of the tunnel. His things. All of his things.', radio: 'weak' },
      { s: 'J', t: 'And something\'s playing. His voice. It\'s coming from right here, Sam. Right in front of me.', radio: 'weak' },
      { s: 'J', t: 'I have to look.', radio: 'weak' },
      { choice: [
        { t: 'June! June, wait for me!' },
        { t: 'June, don\'t. Please. I\'m coming.' },
      ], timeout: 0 },
      { s: 'N', t: 'Static. Nothing but static.' },
    ]);
    g.audio.setStatic(0, 1);
    this.s.phase = 'toMine';
    this.setObjective('mine');
  }

  // day 5: Sam keys the handheld on the way to the mine. Squelch, his voice, then only static.
  async callJune() {
    const g = this.g, i = this.calls5 = (this.calls5 || 0) + 1, line = JUNE_CALLS[i - 1];
    log('STORY', `calling June (${i}/${JUNE_CALLS.length}), no answer`);
    if (line.shout) { await this.say([{ s: 'S', t: line.t }]); await sleep(2.5); return; }
    g.audio.squelch(true);
    await sleep(0.3);
    await this.say([{ s: 'S', t: line.t }]);
    g.audio.squelch(false);
    await sleep(0.4);
    g.audio.setStatic(0.55, 0.15);
    await sleep(2.6);
    g.audio.setStatic(0, 1.2);
    if (line.after) await this.say([{ s: 'N', t: line.after }]);
  }

  // day 3 evening: someone left the cabin door standing open; it stays that way until Sam goes in
  doorAjar() { const s = this.s; return s.day === 3 && (s.phase === 'returnC' || s.phase === 'mess3') && !s.flags.inside3; }

  cabinLocal(p) {
    const f = POI.cabin.frame, dx = p.x - f.x, dz = p.z - f.z;
    return { x: dx * Math.cos(f.rot) - dz * Math.sin(f.rot), z: dx * Math.sin(f.rot) + dz * Math.cos(f.rot) };
  }

  // well inside the room: a step past the door leaf, his back to it
  insideCabin(p) { const l = this.cabinLocal(p); return Math.abs(l.x) < 3.3 && l.z > -4.3 && l.z < POI.cabin.local.HD - 1.0 && p.y < POI.cabin.floorY + 3; }

  // can Sam see the cabin doorway from where he stands? In front of the cabin (not round the back or the sides,
  // where the walls hide it), within ~40 m, and the doorway inside the view. Right at the door counts regardless.
  seesCabinDoor() {
    const g = this.g, f = POI.cabin.frame, { HD, FY } = POI.cabin.local, p = g.player.pos;
    const door = f.toWorld(0, FY + 1.1, HD);
    const dx = p.x - door.x, dz = p.z - door.z, dist = Math.hypot(dx, dz);
    if (dist < 4) return true;
    const ahead = dx * Math.sin(f.rot) + dz * Math.cos(f.rot); // metres in front of the door plane
    const side = Math.abs(dx * Math.cos(f.rot) - dz * Math.sin(f.rot));
    if (dist > 40 || ahead < 1.5 || side > ahead * 1.6 + 2) return false;
    const cam = g.camera, v = this._seeV || (this._seeV = new THREE.Vector3());
    cam.updateMatrixWorld();
    v.copy(door).project(cam);
    return v.z < 1 && Math.abs(v.x) < 0.8 && Math.abs(v.y) < 0.85;
  }

  // ------------------------------------------------------------------ per-frame triggers
  update(dt) {
    const g = this.g, s = this.s;
    const p = g.player.pos;
    const near = (key, r) => { const q = POI[key]; return q && Math.hypot(p.x - q.x, p.z - q.z) < r; };
    const once = (id) => { if (s.zones.includes(id)) return false; s.zones.push(id); return true; };
    this.logChanges();
    // walk-and-talk bookkeeping: distance walked outdoors since the radio was last busy
    if (this.lastP) { const step = Math.hypot(p.x - this.lastP.x, p.z - this.lastP.z); if (step < 3) this.walked += step; }
    this.lastP = { x: p.x, z: p.z };
    // the open door on day 3: once Sam is a step inside (clear of the leaf, his back to it) it is simply shut behind
    // him, no animation, no prompt
    const cab = g.world.dynamic.cabinState;
    if (cab && cab.doorOpen && this.doorAjar() && !g.moving && this.insideCabin(p)) {
      s.flags.inside3 = true;
      cab.doorOpen = false;
      cab.doorAngle = 0;
      g.setInteractEnabled('door_cabin', true);
      log('ACT', 'stepped in through the open door: it is shut behind him');
    }
    // day 5, the run to the mine: a tense score under it (survives a load), gone once he reaches the portal
    if (g.music) {
      if (s.phase === 'toMine' && g.music.playing !== 'search' && g.state === 'play') g.music.play('search', { gain: 0.8, fadeIn: 6 });
      else if (s.phase !== 'toMine' && g.music.playing === 'search') g.music.stop(8);
    }
    if (this.busy || g.dlg.busy || g.state !== 'play') { this.quietT = 0; this.walked = Math.min(this.walked, 40); return; }
    this.quietT += dt;
    if (g.world.dynamic.cabinState) g.setInteractEnabled('cook', !!g.world.dynamic.cabinState.stove);
    if (this.sideUpdate(dt, near)) return;

    if (s.day === 1) {
      if (s.phase === 'toA' && near('birchMeadow', 45) && once('aspens')) this.run(() => this.d1Aspens());
      if (s.phase === 'returnA' && near('cabin', 18) && once('home1')) this.run(() => this.d1Home());
      if (s.phase === 'evening1' && g.time.hour > 20.3 && once('sunset1')) this.run(() => this.d1Sunset());
    }
    if (s.day === 2) {
      if (s.phase === 'toB' && near('campsite', 13) && once('camp')) this.run(() => this.say([{ s: 'N', t: 'Someone camped here. A long time ago.' }]));
      if (s.phase === 'evening2' && (g.time.hour > 19.8 || g.time.hour < 5) && once('home2')) this.run(() => this.d2Home());
    }
    if (s.day === 3) {
      if (s.phase === 'toC' && near('bridge', 14) && once('bridge')) this.run(() => this.d3Bridge());
      if (s.phase === 'returnC' && this.seesCabinDoor() && once('home3')) this.run(() => this.d3Home());
      if (s.phase === 'sleep3' && g.time.hour > 20.95 && g.time.hour < 23 && !s.flags.missed3 && once('nine3')) this.run(() => this.nightTransmission());
    }
    if (s.day === 4) {
      if (s.phase === 'toD' && near('town', 55) && once('town')) this.run(() => this.say([{ s: 'N', t: 'Stone foundations, stumps, a fence going nowhere. A whole town under the water line.' }]));
      if (s.phase === 'listen4' && s.objective === 'rest4' && this.isEvening()) this.setObjective('bearings');
      if (s.phase === 'listen4' && g.time.hour > 20.95 && !s.flags.nine4 && once('nine4call')) this.run(() => this.say([
        { s: 'J', t: 'Kestrel. It\'s nine. He\'s starting. Get on the base set.' },
      ]));
      if (s.phase === 'sleep4' && (g.time.hour > 21.8 || g.time.hour < 4) && once('juneLeaves')) this.run(() => this.d4JuneLeaves());
    }
    if (s.day === 5) {
      // he keeps calling her on the way; nobody answers
      if (s.phase === 'toMine' && !s.zones.includes('halfway') && (this.calls5 || 0) < JUNE_CALLS.length && this.quietT > (this.calls5 ? 40 : 18)) this.run(() => this.callJune());
      if (s.phase === 'toMine' && Math.hypot(p.x - 0, p.z + 372) < 40 && once('halfway')) this.run(() => this.say([
        { s: 'J', t: '...so quiet down here...', radio: 'weak' },
        { s: 'S', t: 'June? June, can you hear me?' },
        { s: 'N', t: 'Nothing.' },
      ]));
      if (s.phase === 'toMine' && near('mine', 14) && once('mineArrive')) this.run(() => this.d5Arrive());
      if (s.phase === 'inMine' && insideMine(p.x, p.z) && MINE.mouth.z - p.z > 17 && MINE.mouth.z - p.z < 34 && once('mineDark')) this.run(() => this.mineDark());
      if (s.phase === 'inMine' && POI.mine.den && Math.hypot(p.x - POI.mine.den.x, p.z - POI.mine.den.z) < 7 && once('den')) this.run(() => this.say([
        { s: 'N', t: 'Candles, burned down. Drawings. Shelves and shelves of tapes.' },
        { s: 'N', t: 'And a chair at the end of the table, with someone in it.' },
      ]));
    }
  }

  // ------------------------------------------------------------------ interactions
  prompt(id) {
    const s = this.s;
    if (id === 'repeater_A' && s.phase === 'dawn') return s.flags.networkOff ? { label: 'Relay A — off', disabled: true } : { label: 'Shut down Relay A', hold: 2 };
    if (id === 'final_tape' && s.flags.deckOff) return { label: 'The deck — disconnected', disabled: true };
    if (id === 'final_tape' && s.phase === 'shutdown') return { label: 'Disconnect the battery', hold: 1.8 };
    if (id === 'shaft' && s.flags.hauled) return { label: 'The rope', disabled: true };
    if (id === 'shaft' && s.phase === 'haul') return { label: 'Haul the rope', hold: 6 };
    if (id === 'lily_diary') return { label: s.lily.includes(5) ? 'Open the diary with the little brass key' : 'Look at the little diary' };
    if (id.startsWith('repeater_')) {
      const k = id.slice(-1);
      if (s.relays[k]) return { label: `Relay ${k} — ${s.flags.networkOff ? 'off' : 'working'}`, disabled: true };
      if (!this.relayToday(k)) return { label: `Relay ${k} — not today`, disabled: true };
      const st = s.rsteps[k] || 0;
      if (st === 0) return { label: `Relay ${k} — check the battery bank first`, disabled: true };
      if (st === 1) return { label: 'Open the cabinet' };
      if (st === 2) return { label: 'Swap the receiver board', hold: 2.6 };
      if (st === 3) return { label: 'Tune the relay to channel 3' };
      return { label: 'Log the service inside the door' };
    }
    if (id.startsWith('relaybatt_')) {
      const k = id.slice(-1);
      if (s.relays[k]) return { label: 'Battery bank — charging', disabled: true };
      if (!this.relayToday(k)) return { label: 'Battery bank', disabled: true };
      return (s.rsteps[k] || 0) === 0 ? { label: 'Check the battery bank', hold: 1.6 } : { label: 'Battery bank — checked', disabled: true };
    }
    if (id === 'bed') return { label: this.canSleep() ? 'Sleep' : this.restTarget() ? (this.s.day >= 3 ? 'Rest until dark' : 'Rest until evening') : 'Sleep (not yet)' };
    if (id === 'chop_wood') return this.s.objective === 'chop' ? { label: 'Split firewood', hold: 2.4 } : { label: 'Split firewood' };
    if (id === 'cook') return this.s.objective === 'cook' && !this.s.flags.cooked ? { label: 'Cook dinner', hold: 3 } : { label: 'Heat something up' };
    if (id.startsWith('lily_stone_') && this.s.lily.includes(+id.slice(-1))) return { label: 'Look at the painted stone' };
    if (id === 'radio_base') {
      if (s.phase === 'listen4' && this.g.time.hour > 20.9) return { label: 'Take bearings on the voice' };
      if (s.phase === 'sleep3' && this.isEvening() && !s.zones.includes('nine3') && !s.flags.missed3) return { label: 'Wait by the radio for nine o\'clock' };
      return { label: 'Use base radio' };
    }
    return null;
  }

  // Story clock (see TimeOfDay.plot): the hours each step of the plot happens in. Time runs at its natural pace inside
  // the window and waits at its end, so dinner is at dusk and the sunset call comes at sunset however long the walk took.
  timeWindow() {
    const s = this.s, o = s.objective, ph = s.phase, W = (from, to) => ({ from, to });
    if (this.g.state === 'title') return null;
    const evening = W(this.isEvening() ? this.g.time.hour : 20.4, 23.6); // free night after the day's last beat
    switch (s.day) {
      case 1:
        if (/^(start|gear|radioIntro)$/.test(ph)) return W(16.15, 16.6);
        if (o === 'relayA') return W(16.6, 18.1);
        if (o === 'home') return W(18.1, 18.9);
        if (o === 'chop') return W(18.9, 19.15);
        if (o === 'lightStove') return W(19.1, 19.35);
        if (o === 'cook') return W(19.3, 19.6);
        if (ph === 'evening1') return W(19.6, 20.35); // the sunset call fires at 20:18
        if (ph === 'sleep1') return W(20.4, 23.6);
        break;
      case 2:
        if (ph === 'start') return W(8.4, 8.8);
        if (o === 'weather') return W(8.8, 10.5);
        if (o === 'relayB') return W(10.5, 13.5);
        if (o === 'supplies') return W(13.6, 15.5);
        if (o === 'stow') return W(15.5, 16.6);
        if (o === 'rest2') return W(16.6, 17.8);
        if (ph === 'evening2' || ph === 'sleep2') return W(19.8, 23.6);
        break;
      case 3:
        if (ph === 'start') return W(9.2, 9.6);
        if (o === 'relayC') return W(9.6, 14.0);
        if (ph === 'returnC') return W(14.0, 17.0);
        if (ph === 'mess3') return W(17.0, 18.0);
        if (o === 'rest3') return W(18.0, 19.0);
        if (ph === 'sleep3') return s.zones.includes('nine3') || s.flags.missed3 ? W(21.0, 23.6) : W(this.isEvening() ? this.g.time.hour : 19.3, 21.0); // the evening runs on to the 9 PM broadcast
        break;
      case 4:
        if (ph === 'start') return W(7.3, 7.7);
        if (o === 'relayD') return W(7.7, 13.5);
        if (o === 'rest4') return W(13.6, 17.5);
        if (ph === 'listen4') return W(Math.max(20.6, this.g.time.hour), 21.3); // nine o'clock: the bearings
        if (ph === 'sleep4') return W(21.85, 23.9);
        break;
      case 5:
        if (ph === 'start' || ph === 'toMine') return W(2.6, 3.6);
        if (ph === 'inMine') return W(3.6, 4.6);
        if (ph === 'shutdown' || ph === 'haul') return W(4.2, 4.9);
        if (ph === 'dawn') return W(5.55, 7.6);
        if (ph === 'ending') return W(5.55, 7.6);
        break;
    }
    return /^(sleep|evening)/.test(ph) ? evening : null;
  }

  isEvening() { const h = this.g.time.hour; return h >= 19.3 || h < 5; }
  canSleep() { return this.s.phase.startsWith('sleep') && this.isEvening(); }
  // When the day's work is done but it is still light: the hour that resting (bed) or the porch rocker skips to.
  restTarget() {
    const ph = this.s.phase;
    const t = { evening1: 20.45, evening2: 19.9, sleep1: 19.6, sleep2: 19.6, sleep3: 20.6, sleep4: 21.85, listen4: 20.92 }[ph];
    if (!t) return null;
    const h = this.g.time.hour;
    if (h < 5 || h >= t - 0.05) return null;
    if ((ph.startsWith('sleep') || ph === 'listen4') && this.isEvening() && h >= 20.5) return null;
    if (ph.startsWith('sleep') && this.isEvening()) return null;
    return t;
  }
  // Enter "the day is done" for day n: sleep is allowed once it is evening; before that the objective is free time.
  goSleepPhase(n) {
    this.s.phase = 'sleep' + n;
    this.setObjective(this.isEvening() ? 'sleep' : 'rest' + Math.max(2, n));
  }

  onInteract(id) {
    const g = this.g, s = this.s;
    if (NOTES[id] && !id.startsWith('final')) {
      if (id === 'lily_drawing') { this.run(() => this.findDrawing()); return; }
      if (id === 'lily_diary') { this.run(() => this.readDiary()); return; }
      if (id === 'circled_map') { this.run(() => this.readCircledMap()); return; }
      if (id === 'records_box') { this.run(() => this.readRecords()); return; }
      if (id === 'logbook') { this.run(() => this.readLogbook()); return; }
      if (id === 'assignment_note') { this.run(() => this.readAssignment()); return; }
      this.addNote(id);
      g.ui.showNote(NOTES[id]);
      return;
    }
    if (id === 'truck') { this.addNote('unsent_letter'); g.ui.showNote(NOTES.unsent_letter); return; }
    if (this.onSideInteract(id)) return;
    if (id.startsWith('pickup_')) { this.pickup(id.replace('pickup_', '')); return; }
    if (id === 'repeater_A' && s.phase === 'dawn') { this.run(() => this.shutdownRelayA()); return; }
    if (id.startsWith('repeater_')) { this.run(() => this.relayStep(id.slice(-1))); return; }
    if (id.startsWith('relaybatt_')) { this.run(() => this.relayStep(id.slice(-1), 'batt')); return; }
    if (id === 'bed') { this.trySleep(); return; }
    if (id === 'radio_base') { this.run(() => this.baseRadio()); return; }
    if (id === 'viewer') { g.useViewer(); if (s.day === 4 && !s.flags.viewer4) { s.flags.viewer4 = true; this.run(() => this.d4Viewer()); } return; }
    if (id === 'final_tape') { this.run(() => this.playFinalTape()); return; }
    if (id === 'daniel') { this.run(() => this.seeDaniel()); return; }
    if (id === 'lily_diary') { this.run(() => this.readDiary()); return; }
    if (id === 'drawings') { this.remark([{ s: 'N', t: 'Crayon drawings, dozens of them. Towers. Trees. A big stick figure holding a small one\'s hand.' }, { s: 'N', t: 'Some of them are newer. Drawn by an adult, trying to draw like a child.' }]); return; }
    if (id === 'shaft') { this.run(() => (s.phase === 'haul' ? this.haulUp() : this.atShaft())); return; }
    if (REPORTS[id]) this.onReport(id);
  }

  hasReport(id) {
    return !!REPORTS[id] && this.s.inv.radio && !this.s.reports.includes(id) && this.s.day < 5 && !(id === 'mine_entrance') && this.g.dlg.canInterrupt();
  }

  // ------------------------------------------------------------------ session log: story state changes
  logChanges() {
    const s = this.s, w = this.watch;
    if (s.day !== w.day) { w.day = s.day; }
    if (s.phase !== w.phase) { log('STORY', `phase ${w.phase || '-'} -> ${s.phase}`); w.phase = s.phase; }
    const fk = Object.keys(s.flags);
    if (fk.length !== w.flags) { if (fk.length > w.flags) log('FLAG', fk.slice(w.flags).join(', ')); w.flags = fk.length; }
    if (s.notes.length !== w.notes) { if (s.notes.length > w.notes) log('NOTE', s.notes.slice(w.notes).join(', ')); w.notes = s.notes.length; }
  }

  onReport(id) {
    if (!REPORTS[id] || this.s.reports.includes(id)) return;
    if (!this.g.dlg.canInterrupt()) { log('ACT', 'report held back: a conversation is playing'); return; }
    if (id === 'truck' || id === 'mine_entrance') { this.s.reports.push(id); this.remark(REPORTS[id]); return; }
    if (!this.s.inv.radio) return;
    this.s.reports.push(id);
    const rq = this.s.requests[this.s.day];
    if (rq && rq.id === id && !rq.done) {
      rq.done = true;
      log('STORY', `June's request answered: ${id}`);
      this.remark([...REPORTS[id], ...REQUEST_LINES[id].done]).then((ok) => { if (ok) this.g.ui.toast('June\'s request  ·  answered'); });
      return;
    }
    this.remark(REPORTS[id]);
  }

  // June asks for news of one place (the first of the day's candidates not already reported)
  async askRequest(day) {
    const s = this.s;
    if (s.requests[day] || !s.inv.radio) return;
    const id = (REQUESTS[day] || []).find((k) => !s.reports.includes(k));
    if (!id) return;
    s.requests[day] = { id, done: false };
    log('STORY', `June's request (day ${day}): ${id}`);
    await this.say(REQUEST_LINES[id].ask);
    this.g.ui.toast('June asked a favor  ·  see the notebook');
  }

  pickup(what) {
    const s = this.s, g = this.g;
    s.inv[what] = true;
    g.audio.play('pickup', { gain: 0.5 });
    g.ui.toast({ radio: `Took the handheld radio  ·  ${kb('report')} to radio June about things`, map: `Took the map  ·  ${kb('map')} to open`, flashlight: `Took the flashlight and the field glasses  ·  ${kb('flashlight')} light  ·  hold ${kb('glasses')} to look` }[what]);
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

  relayToday(k) { return this.s.phase === { A: 'toA', B: 'toB', C: 'toC', D: 'toD' }[k]; }
  // how the cabinet looks (props.js animates the door and swaps the board from this)
  relayVisual(k) {
    const st = this.s.rsteps[k] || 0, done = !!this.s.relays[k];
    return { open: !done && st >= 2, newBoard: done || st >= 3 };
  }

  // One step of a repair: battery bank, open the cabinet, swap the board, tune to channel 3, log it (= restored).
  async relayStep(k, part) {
    const g = this.g, s = this.s;
    if (s.relays[k] || !this.relayToday(k)) return;
    const st = s.rsteps[k] || 0, L = RELAY_STEPS[k];
    const note = (t) => this.say([{ s: 'N', t }]);
    log('STORY', `relay ${k} step ${part || st}`);
    if (part === 'batt') {
      if (st > 0) return;
      s.rsteps[k] = 1;
      g.audio.play('repair_tink', { gain: 0.3 });
      await note(L.batt);
      return;
    }
    if (st === 0) { this.remark([{ s: 'N', t: RELAY_STEPS.noBattery }]); return; }
    if (st === 1) {
      s.rsteps[k] = 2;
      g.audio.play('creak_wood', { gain: 0.4, rate: 1.3 });
      await note(L.open);
      return;
    }
    if (st === 2) {
      s.rsteps[k] = 3;
      g.audio.play('ratchet', { gain: 0.4 });
      await note(L.board);
      return;
    }
    if (st === 3) {
      g.player.moveEnabled = false;
      g.player.lookEnabled = false;
      const ok = await g.ui.tuneDial({
        title: `Relay ${k}`, sub: 'Tune the receiver to channel 3 — 146.52', min: 144, max: 148, start: 144.6 + Math.random() * 0.6, target: 146.52,
        width: 0.12, tol: 0.012, unit: 'MHz', fmt: (v) => v.toFixed(2), ticks: 0.5, minor: 0.1,
        onSignal: (sig) => g.audio.setStatic(0.42 * (1 - sig), 0.08),
      });
      g.audio.setStatic(0, 0.4);
      g.player.moveEnabled = true;
      g.player.lookEnabled = true;
      g.player.lock();
      if (!ok) return;
      s.rsteps[k] = 4;
      this.applyEnvironment();
      g.audio.play('relay', { gain: 0.45 });
      g.audio.squelch(true);
      await note(RELAY_STEPS.tuned);
      return;
    }
    g.audio.play('page', { gain: 0.35 });
    await this.say([{ s: 'N', t: L.tag }, { s: 'N', t: RELAY_STEPS.sign(DAY_DATES[s.day]) }]);
    await this.repairRelay(k);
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
    await this.say(DAY1_HOME);
    this.s.phase = 'chores1';
    this.setObjective(this.s.flags.wood ? (this.g.world.dynamic.cabinState?.stove ? 'cook' : 'lightStove') : 'chop');
  }

  async d1Sunset() {
    this.g.audio.cue('warm');
    await this.say(DAY1_SUNSET);
    this.goSleepPhase(1);
  }

  // ------------------------------------------------------------------ day 2
  async findDrawing() {
    const g = this.g, s = this.s;
    await this.say([{ s: 'N', t: 'There\'s a rusted tin wedged under the rock. Something inside, wrapped in plastic.' }]);
    this.addNote('lily_drawing');
    g.setInteractEnabled('lily_drawing', false);
    await g.ui.showNote(NOTES.lily_drawing);
    g.audio.cue('uneasy');
    await this.say([
      { s: 'N', t: '"Dad\'s coming." Somebody left this here for a little girl to find.' },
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
    await sleep(0.8);
    await this.say(DAY2_CRATE);
    this.s.phase = 'supplies';
    this.applyEnvironment();
    this.setObjective('supplies');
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
    this.goSleepPhase(2);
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
      { s: 'N', t: 'Daniel Ash. "June won\'t speak to me."' },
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
      { s: 'N', t: 'The door\'s wide open.' },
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
    this.goSleepPhase(3);
    g.audio.state.dread = 0.35;
  }

  async nightTransmission() {
    const g = this.g, s = this.s;
    s.flags.listened3 = true;
    g.audio.setStatic(0.7, 0.8);
    await sleep(1.5);
    await this.say([
      { s: 'N', t: g.isIndoors() ? 'Nine o\'clock. The base radio clicks on by itself.' : 'Nine o\'clock. The handheld on my belt clicks on by itself.' },
      { s: 'D', t: '...good night, Lil. Good night, little bird. Dad\'s right here. Dad\'s still here...' },
      { s: 'D', t: '...follow the rails, Lil... the light\'s on... follow the rails home...' },
    ]);
    g.audio.setStatic(0, 1);
    await this.say([
      { choice: [
        { t: '[Radio] June... are you hearing this?', set: 'called3', then: [
          { s: 'J', t: '...', pause: 2.5 },
          { s: 'J', t: 'I told you not to listen.' },
          { s: 'J', t: 'I\'ve heard it every night since October, Sam. Go to sleep.' },
        ], trust: 1 },
        { t: '[Turn the volume down and sit in the dark]', then: [{ s: 'N', t: 'The static hisses on for a long time after.' }] },
      ] },
    ]);
  }

  // Night 3, before nine: June said not to listen. Stay up by the set, or go to bed and miss it.
  async waitForNine() {
    const g = this.g;
    await this.say([{ choice: [{ t: '[Sit by the radio and wait for nine o\'clock]' }, { t: '[Leave it]' }] }]);
    if (g.dlg.lastChoice !== 0) return;
    this.say([{ s: 'N', t: 'I pull the chair up to the base set. The minute hand crawls.' }]);
    await this.passTime(20.97, true);
  }

  // ------------------------------------------------------------------ day 4
  async d4Viewer() {
    await this.say([
      { s: 'N', t: 'A church steeple, sticking straight up out of the reservoir. Like it\'s trying to breathe.' },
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
        { s: 'N', t: '"Decommissioned. No further maintenance is authorized."' },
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
      { s: 'J', t: 'Then the fire came through that August. They pulled the searchers out for eleven days. When they came back, they only looked in the lake.' },
      { s: 'J', t: 'Then last October I heard him. Just for a second, under the static on my set. His voice. Counting.' },
      { s: 'J', t: 'One relay can hear a signal. Four relays can tell you where it\'s coming from. I couldn\'t walk down there myself. I couldn\'t... I can\'t go near that basin.' },
      { s: 'J', t: 'So I put an ad in the paper.' },
      { choice: [
        { t: 'You used me.', then: [{ s: 'J', t: 'Yes. I did. Would you have come if I\'d told you the truth?' }, { s: 'S', t: '...' }] },
        { t: 'You could have just told me.', then: [{ s: 'J', t: 'And you would have gotten back in your truck. Anyone would.' }], trust: 1 },
        { t: 'Is he alive?', then: [{ s: 'J', t: 'I don\'t know. I don\'t know what I want the answer to be.' }], trust: 1 },
      ] },
      { s: 'J', t: 'That was me, in your cabin. I came down two nights ago. I needed his old survey maps — they were under the floorboards. That cabin was ours, Sam. Before.' },
      { s: 'J', t: 'I circled where I thought it was. With three relays I couldn\'t be sure. That\'s why the question mark.' },
      { s: 'J', t: 'I\'m sorry I frightened you.' },
      { s: 'J', t: 'Tonight at nine he\'ll start again. Your base set can talk to every relay and turn its antenna. Take a bearing from each one, Sam. Then we\'ll both know.' },
    ]);
    s.phase = 'listen4';
    this.setObjective(this.isEvening() ? 'bearings' : 'rest4');
  }

  // Night 4: direction finding from the base set. For each relay, swing its antenna until the voice peaks; the four
  // bearings are drawn on the map and cross at the mine. Esc on a dial stops; the base set picks up where it left off.
  async takeBearings() {
    const g = this.g, s = this.s;
    const relays = { A: POI.repeaterA, B: POI.repeaterB, C: POI.repeaterC, D: POI.damHouse };
    const m = POI.mine;
    const bearingOf = (k) => { const r = relays[k].relay || relays[k]; return ((Math.atan2(m.x - r.x, -(m.z - r.z)) * 180) / Math.PI + 360) % 360; };
    const first = !s.flags.nine4;
    s.flags.nine4 = true;
    g.player.moveEnabled = false;
    if (first) {
      g.audio.setStatic(0.6, 0.6);
      await this.say([
        { s: 'N', t: 'The base set hums. Under the static, faint, a man\'s voice.' },
        { s: 'D', t: '...thirty-eight... thirty-nine... Lil, are you counting with me...' },
        { s: 'J', t: 'Relay by relay, Sam. Swing the antenna until he\'s loudest. Call out the bearing.' },
      ]);
    }
    const names = { A: 'Relay A — Birch Ridge', B: 'Relay B — Mirror Lake', C: 'Relay C — Guard Station', D: 'Relay D — Orrin Dam' };
    for (const k of ['A', 'B', 'C', 'D']) {
      if (s.bearings[k] != null) continue;
      const target = bearingOf(k);
      g.player.lookEnabled = false;
      const ok = await g.ui.tuneDial({
        title: names[k], sub: 'Swing the antenna until the voice is loudest', min: 0, max: 360, wrap: true, start: (target + 120 + Math.random() * 120) % 360, target,
        width: 16, tol: 3.5, unit: '°', fmt: (v) => String(Math.round(v) % 360).padStart(3, '0'), ticks: 45, minor: 15,
        label: (v) => ({ 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW', 360: 'N' }[Math.round(v)] || ''),
        onSignal: (sig) => g.audio.setStatic(0.5 * (1 - sig) + 0.08, 0.08),
      });
      g.player.lookEnabled = true;
      if (!ok) { g.audio.setStatic(0, 0.6); g.player.moveEnabled = true; g.player.lock(); return; }
      s.bearings[k] = Math.round(target);
      log('STORY', `bearing from relay ${k}: ${s.bearings[k]}°`);
      g.ui.toast(`Relay ${k}  ·  bearing ${String(s.bearings[k]).padStart(3, '0')}°  ·  drawn on your map`);
      if (k === 'A') await this.say([{ s: 'S', t: `Relay A. ${String(s.bearings[k]).padStart(3, '0')}.` }, { s: 'J', t: 'Copy. North by a little west. Next.' }]);
      if (k === 'B') await this.say([{ s: 'S', t: `B. ${String(s.bearings[k]).padStart(3, '0')}.` }, { s: 'J', t: 'Copy.' }]);
      if (k === 'C') await this.say([{ s: 'N', t: 'Three pencil lines on my map, leaning toward the same hills.' }]);
    }
    g.player.lookEnabled = true;
    g.audio.setStatic(0.3, 0.5);
    await this.say([
      { s: 'D', t: '...forty... ready or not, Lil... here I come...' },
    ]);
    g.audio.setStatic(0, 1.2);
    g.player.moveEnabled = true;
    this.addNote('bearings_map');
    g.audio.cue('dark');
    await this.say([
      { s: 'N', t: 'Four lines. They cross in the northwest hills, right on top of June\'s red circle.' },
      { s: 'S', t: 'June. They cross at the old Kestrel Mine.' },
      { s: 'J', t: '...That\'s what I got. Every time I\'ve ever tried. I just couldn\'t be sure.', pause: 1.5 },
      { s: 'J', t: 'He\'s been playing hide-and-seek with her for nine years, Sam. Counting to forty, every night.' },
      { s: 'J', t: 'I\'m going to the mine.' },
      { choice: [
        { t: 'Not alone. Wait for me — we\'ll go together in the morning.', set: 'promisedMorning', then: [{ s: 'J', t: '...Okay. In the morning.', pause: 1 }], trust: 1 },
        { t: 'June, whatever\'s in there, you don\'t want to find it.', then: [{ s: 'J', t: 'I\'ve wanted to find it for ten years.' }] },
      ] },
      { s: 'J', t: 'Get some rest, Sam. You\'ve done more than anyone had a right to ask.' },
    ]);
    this.goSleepPhase(4);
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
      { s: 'N', t: 'Her lantern. Still lit, sitting in the mud by the rails.' },
      { s: 'S', t: 'June? June!' },
      { s: 'N', t: 'Just the rain, and something dripping, deep inside.' },
    ]);
    this.s.phase = 'inMine';
    this.setObjective('findJune');
    g.audio.cue('uneasy');
  }

  // Halfway down the adit the flashlight dies; in the dark, from deeper in, his voice. Then it stutters back on.
  async mineDark() {
    const g = this.g;
    g.flashDead = true;
    g.audio.play('flashlight', { gain: 0.4, rate: 0.8 });
    await sleep(0.8);
    await this.say([{ s: 'N', t: 'The flashlight dies.' }]);
    await sleep(1.4);
    g.audio.setStatic(0.35, 0.4);
    await this.say([{ s: 'D', t: '...thirty-nine... forty... ready or not, Lil...', radio: 'tape' }]);
    g.audio.setStatic(0, 1.2);
    await sleep(0.8);
    g.flashDead = false;
    g.flashStutter = 1.6;
    await sleep(1);
    await this.say([{ s: 'N', t: 'It stutters back on. The rails run on ahead of me, into the dark. Follow the rails.' }]);
  }

  async seeDaniel() {
    const s = this.s;
    if (s.flags.sawDaniel) {
      this.remark([{ s: 'N', t: 'A wool coat. A hat. Hands folded in his lap like he\'s waiting for a bus.' }, { s: 'T', t: 'He\'s been here a long time. Since the fall of 1980, I\'d guess. Waiting.' }]);
      return;
    }
    s.flags.sawDaniel = true;
    this.g.audio.cue('sting');
    await this.say([
      { s: 'N', t: 'A man in a wool coat and a hat, sitting very straight, hands folded in his lap. He has been here a long, long time.' },
      { s: 'N', t: 'A wedding ring, loose on the bone of his finger.' },
      { s: 'T', t: 'Daniel.' },
      { s: 'T', t: 'You never left her. Did you.' },
    ]);
  }

  async readDiary() {
    const g = this.g, s = this.s;
    if (!s.lily.includes(5)) {
      this.remark([{ s: 'N', t: 'A little red diary with stickers on the cover and a brass clasp. Locked. The keyhole is tiny, the kind for a toy key.' }]);
      return;
    }
    const first = !s.notes.includes('lily_diary');
    if (first) await this.say([{ s: 'N', t: 'The little brass key from her chimney tin. It turns.' }]);
    this.addNote('lily_diary');
    await g.ui.showNote(NOTES.lily_diary);
    if (!first || s.flags.diaryRead) return;
    s.flags.diaryRead = true;
    await this.say([
      { s: 'N', t: '"If I get lost I will count to 40 and stay put."' },
      { s: 'T', t: 'He\'s been counting to forty for her. Every night. For nine years.' },
    ]);
  }

  async playFinalTape() {
    const g = this.g, s = this.s;
    if (s.flags.deckOff) return;
    if (s.phase === 'shutdown') { await this.shutDeck(); return; }
    if (s.flags.tapePlayed) { this.remark([{ s: 'T', t: 'I can\'t listen to it again.' }]); return; }
    s.flags.tapePlayed = true;
    g.player.moveEnabled = false;
    await this.say([
      { s: 'N', t: 'A reel-to-reel deck, wired to a car battery and a kitchen timer. That\'s all the voice ever was.' },
      { s: 'N', t: 'A cassette sits in the spare deck beside it. On the label, in pencil: FOR JUNIE.' },
    ]);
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
    await this.say([{ s: 'N', t: 'The tape runs out. The deck clicks off.' }]);
  }

  // How much June has come to trust Sam: the trust earned in conversation, plus what he chose to share and promise.
  // Conversation alone tops out around 16; the side content (her favors, telling her about her basin, her wildlife log,
  // putting two and two together, Lily's tins) adds up to 9 more, so 'completely' needs both.
  trustScore() { return this.talkTrust() + this.sideTrust(); }
  talkTrust() {
    const s = this.s, f = s.flags;
    return s.trust + (f.toldDrawing ? 1 : 0) + (f.confronted3 ? 1 : 0) + (f.called3 ? 1 : 0) + (f.toldTreasure ? 2 : 0)
      + (f.promisedMorning ? 2 : 0) + (s.lily.length === 5 ? 1 : 0) - (f.lied3 ? 2 : 0);
  }
  sideTrust() {
    const s = this.s, reportable = Object.keys(REPORT_NAMES);
    const favors = Object.values(s.requests).filter((r) => r.done).length;
    const told = s.reports.filter((r) => reportable.includes(r)).length;
    return Math.min(9, favors + Math.floor(told / 3) + (s.wildlife.length >= 3 ? 1 : 0) + s.links.length + (s.lily.length >= 3 ? 1 : 0));
  }

  async atShaft() {
    const g = this.g, s = this.s;
    if (s.phase === 'haul') return; // the rope is hauled with a hold (see onInteract)
    if (s.flags.shaftDone) { this.remark([{ s: 'N', t: 'The rope hangs down into the black.' }]); return; }
    await this.say([
      { s: 'N', t: 'A rope, tied off on the old headframe, running straight down into the black. It\'s taut.' },
      { s: 'N', t: 'June\'s radio is lying at the edge. Hissing.' },
    ]);
    if (!s.flags.tapePlayed) {
      await this.say([{ s: 'N', t: 'There\'s a tape deck on the table behind me. Still wired up.' }]);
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
    ]);
    // Lily's treasures go down the rope to her
    if (s.lily.length) {
      await this.say([{ choice: [{ t: `[Tie Lily's ${s.lily.length === 1 ? 'tin' : 'tins'} into your bandana and lower ${s.lily.length === 1 ? 'it' : 'them'} down the rope]` }, { t: '[Keep them]' }] }]);
      if (g.dlg.lastChoice === 0) {
        s.flags.leftTreasures = true;
        g.audio.play('cloth', { gain: 0.4 });
        await this.say([
          { s: 'N', t: 'They slide down into the dark, clinking on the rock.' },
          { s: 'J', t: '...What is —', radio: 'weak', pause: 2 },
          ...(s.lily.length === 5
            ? [{ s: 'J', t: 'Her marble. Her feather. Her tooth... All five. Nobody ever found all five.', radio: 'weak' }, { s: 'J', t: 'She\'d have let you in the club, Sam.', radio: 'weak' }]
            : [{ s: 'J', t: 'Her tins. She kept these all over the basin. Oh, Lil.', radio: 'weak' }]),
        ]);
      }
    }
    const score = this.trustScore();
    await this.say([
      { choice: [
        { t: 'June, come up. Please. I\'ll pull you up.' },
        { t: 'Stay with me. Keep talking to me.' },
        { t: '...', silent: true },
      ], timeout: 16 },
    ]);
    const pick = g.dlg.lastChoice;
    const light = pick === 0 && score >= 9;
    s.flags.ending = light ? 'light' : 'dark';
    log('STORY', `the shaft: choice ${pick + 1}, trust ${score} (talk ${this.talkTrust()}, side ${this.sideTrust()}) -> ${s.flags.ending} ending`, { trust: s.trust, flags: Object.keys(s.flags).join(',') });
    const lastWords = [
      ...(s.flags.promisedMorning ? [{ s: 'J', t: 'I\'m sorry I didn\'t wait for you. You\'d have come. I know you would have.', radio: 'weak', pause: 0.8 }] : []),
      ...(s.flags.confronted3 ? [{ s: 'J', t: 'You always asked the right questions, Sam. Even when I didn\'t want you to.', radio: 'weak' }] : []),
    ];
    if (light) {
      await this.say([
        { s: 'J', t: '...', radio: 'weak', pause: 2 },
        { s: 'J', t: 'I\'m so tired, Sam.', radio: 'weak' },
        ...lastWords,
        { s: 'J', t: 'Okay. Okay. Turn off the tape first. I can\'t listen to him anymore. Then pull us up.', radio: 'weak' },
      ]);
      g.audio.setStatic(0.08, 2);
      s.phase = 'shutdown';
      this.setObjective('deck');
    } else {
      await this.say([
        ...(pick === 0 ? [{ s: 'J', t: 'I can\'t, Sam. I can\'t leave her down here again.', radio: 'weak', pause: 1 }] : []),
        ...(pick === 1 ? [{ s: 'J', t: 'I\'m here. I\'m right here. Just a little longer.', radio: 'weak', pause: 1 }] : []),
        ...lastWords,
        { s: 'J', t: 'It\'s quiet down here. It\'s so quiet.', radio: 'weak', pause: 1 },
        { s: 'J', t: 'You know what she used to call this basin? The long quiet. Because you could hear everything and nothing at the same time.', radio: 'weak' },
        { s: 'J', t: 'Don\'t come down, Sam. Go home. Turn it off for me — the tape, and then Alfred. He carries all the others. Let him rest.', radio: 'weak' },
        { s: 'J', t: 'Goodnight, Kestrel.', radio: 'weak', pause: 2 },
      ]);
      g.audio.setStatic(0, 3);
      await sleep(2);
      await this.say([{ s: 'N', t: 'The rope goes slack.' }]);
      s.phase = 'shutdown';
      this.setObjective('deck');
    }
    g.player.lookTarget = null;
    g.player.moveEnabled = true;
  }

  // The last thing in the mine: pull the clip off the battery. The timer stops; nobody is counting any more.
  async shutDeck() {
    const g = this.g, s = this.s;
    s.flags.deckOff = true;
    g.audio.play('tape_button', { gain: 0.5, rate: 0.8 });
    await this.say([{ s: 'N', t: 'I pull the clip off the battery terminal. The kitchen timer stops ticking.' }, { s: 'N', t: 'For the first time in nine years, nobody is counting.' }]);
    if (s.flags.ending === 'light') {
      s.phase = 'haul';
      this.setObjective('haul');
      await this.say([{ s: 'J', t: 'Thank you. ...Pull, Sam.', radio: 'weak' }]);
      return;
    }
    await sleep(1.5);
    await this.dawn();
  }

  // The haul, as one continuous scripted shot (like going to bed): Sam goes down on one knee behind the collar timber,
  // eight hand-over-hand heaves while June walks up the cribbing into his light, then she gets her forearms on the
  // timber, a knee up, crawls out and kneels in front of him as he sits back. Camera, June and every sound run off one
  // clock, so nothing stops and starts between the parts.
  async haulUp() {
    const g = this.g, s = this.s;
    if (s.flags.hauled) return;
    s.flags.hauled = true;
    g.player.moveEnabled = false;
    g.ui.setPrompt(null);
    const J = g.world.dynamic.june, mp = POI.mine, X = mp.shaftX, Z = mp.shaftZ;
    const V3 = (x, y, z) => new THREE.Vector3(x, y, z), UP = V3(0, 1, 0);
    const P = (dx, y, dz) => mp.shaftPos.clone().addScaledVector(X, dx).add(V3(0, y, 0)).addScaledVector(Z, dz);
    const sm = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
    J.show('haul'); J.haul({ climb: 0, stroke: 0 });
    g.player.setFlashlight(true);
    // timeline (seconds)
    const T_KNEEL = 2.2, PULLS = 8, PT = 1.45, T_HAUL = T_KNEEL + PULLS * PT, T_OUT = 5.6, T_END = T_HAUL + T_OUT + 1.6;
    // kneeling on the collar, leaning out over the lip to see down the wall she's climbing; then back on his knees behind
    // the timber as she reaches it, and back on his heels as she crawls out
    const eye = g.eyeKey(0), kneel = P(-1.2, 0.6, 0.22), back0 = P(-2.1, 0.9, 0.45), back1 = P(-2.9, 0.82, 0.8), back2 = P(-3.15, 0.98, 0.52);
    const ropeDown = P(-0.95, -6, 0);
    // what happens when: sounds, and lines (not awaited: they ride along with the shot)
    const ev = [
      [0.2, () => g.audio.play('cloth', { gain: 0.4 })],
      [1.5, () => g.audio.play('step_gravel', { gain: 0.16, rate: 0.85 })],
      [2.4, () => this.say([{ s: 'N', t: "Hand over hand. The rope bites. Something knocks against the rock, far below, and then she's climbing too." }])],
    ];
    for (let i = 0; i < PULLS; i++) {
      const t0 = T_KNEEL + i * PT;
      ev.push([t0, () => g.audio.play('rope_tight', { gain: 0.5, jitter: 0.05 })]);
      ev.push([t0 + 0.12, () => g.audio.play('groan', { gain: 0.3 + (i / PULLS) * 0.14, send: 0.2, jitter: 0.04 })]);
      ev.push([t0 + 0.8, () => g.audio.play('rope_creak', { gain: 0.32, jitter: 0.06 })]);
      if (i % 2) ev.push([t0 + 0.5, () => g.audio.play('step_gravel', { gain: 0.1, rate: 0.72, send: 0.6 })]); // grit falling past her
      if (i === 3) ev.push([t0 + 0.3, () => this.say([{ s: 'J', t: 'Keep pulling. Don\'t stop.', radio: 'live' }])]);
      if (i === 5) ev.push([t0 + 0.2, () => this.say([{ s: 'S', t: 'Come on, June. Come on.' }])]);
      if (i === 6) ev.push([t0 + 0.9, () => this.say([{ s: 'J', t: 'Almost... almost.', radio: 'live' }])]);
    }
    ev.push([T_HAUL + 0.1, () => { g.audio.play('cloth', { gain: 0.45 }); g.audio.play('groan', { gain: 0.42, send: 0.2 }); }]);
    ev.push([T_HAUL + 0.5, () => { lastLine = this.say([{ s: 'N', t: 'Her hand on the edge. Then her arm. Then June Ash, grey with mud, holding something small wrapped in her coat.' }]); }]);
    ev.push([T_HAUL + 1.4, () => g.audio.play('step_gravel', { gain: 0.22, rate: 0.9 })]);
    ev.push([T_HAUL + 2.3, () => g.audio.play('cloth', { gain: 0.4 })]);
    ev.push([T_HAUL + 3.4, () => g.audio.play('step_gravel', { gain: 0.2, rate: 1.05 })]);
    ev.push([T_HAUL + 4.6, () => g.audio.play('cloth', { gain: 0.3 })]);
    ev.sort((a, b) => a[0] - b[0]);
    let next = 0, lastT = 0, lastLine = null;
    const look = eye.L.clone(), cam = V3(0, 0, 0), up = V3(0, 1, 0), m = new THREE.Matrix4(), want = V3(0, 0, 0);
    g.holdCamera(eye.p, g.camera.quaternion.clone());
    await g.animate(T_END, (k) => {
      const t = k * T_END, dt = Math.max(0, t - lastT);
      lastT = t;
      while (next < ev.length && ev[next][0] <= t) ev[next++][1]();
      let climb = 0, stroke = 0, out = 0, lean = 0, side = 0;
      if (t < T_HAUL) {
        const th = Math.max(0, t - T_KNEEL), i = Math.min(PULLS - 1, Math.floor(th / PT)), f = t < T_KNEEL ? 0 : Math.min(1, th / PT - i);
        // a heave: lean back hard while the rope comes in (she rises), then forward to take a new grip (she hangs)
        lean = t < T_KNEEL ? 0 : f < 0.55 ? Math.sin((f / 0.55) * Math.PI / 2) : Math.cos(((f - 0.55) / 0.45) * Math.PI / 2);
        side = i % 2 ? 1 : -1;
        climb = t < T_KNEEL ? 0 : (i + sm(f / 0.6)) / PULLS;
        stroke = i + f;
        J.haul({ climb, stroke });
      } else {
        out = Math.min(1, (t - T_HAUL) / T_OUT);
        J.haul({ out });
      }
      // the camera: from where he stood down onto his knee, the heaves on top, then back on his heels as she comes out
      const a = sm(t / T_KNEEL);
      cam.copy(eye.p).lerp(kneel, a);
      cam.y += Math.sin(a * Math.PI) * 0.06; // a little dip-and-settle as he kneels
      cam.addScaledVector(X, -0.1 * lean).add(V3(0, 0.05 * lean - 0.02, 0)).addScaledVector(Z, 0.02 * side * lean);
      if (out > 0) cam.lerp(back0, sm(out / 0.24)).lerp(back1, sm((out - 0.3) / 0.38)).lerp(back2, sm((out - 0.62) / 0.38));
      // looking: down the rope while she's still in the dark, then at her face, smoothly followed
      const head = J.headPos();
      if (head && (climb > 0.12 || out > 0)) want.copy(head).add(V3(0, out > 0.8 ? -0.05 : -0.12, 0));
      else want.copy(ropeDown);
      if (t < T_KNEEL) want.lerpVectors(eye.L, want, sm(t / T_KNEEL));
      look.lerp(want, dt > 0 ? 1 - Math.exp(-dt * (t < T_KNEEL ? 8 : 3.2)) : 1);
      // looking steeply down the shaft, 'up' on screen turns toward the far wall (a straight-down lookAt would spin)
      const steep = sm((-want.clone().sub(cam).normalize().y - 0.55) / 0.35);
      up.set(0, 1, 0).multiplyScalar(1 - steep).addScaledVector(X, steep).addScaledVector(Z, 0.025 * side * lean).normalize();
      g.camPose.p.copy(cam);
      g.camPose.q.setFromRotationMatrix(m.lookAt(cam, look, up));
    }, (x) => x);
    await lastLine;
    await sleep(0.6);
    await g.fadeOut(3);
    await sleep(1);
    g.camPose = null;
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
    if (s.flags.ending === 'light') {
      await this.say([
        { s: 'N', t: 'Morning. The storm\'s gone east.' },
        { s: 'N', t: 'June sits on the ore cart rails in Daniel\'s coat, the bundle in her lap. She hasn\'t said anything for a long time.' },
        { s: 'J', t: 'Go on, Sam. Alfred first. He was always first.', radio: 'live' },
        { s: 'J', t: 'I\'ll be here. I\'m not going anywhere today.', radio: 'live' },
        { s: 'N', t: 'Out past the rim, on the big peak, the lookout is dark. Nobody up there to light it. She\'s here.' },
      ]);
    } else {
      await this.say([
        { s: 'N', t: 'Morning. The storm\'s gone east.' },
        { s: 'N', t: 'Out past the rim, on the big peak, the lookout\'s lamp is still burning. Nobody is up there to put it out.' },
        { s: 'T', t: 'Alfred first. That\'s what she asked.' },
      ]);
    }
  }

  // Dawn, Relay A: shut Alfred down (the network goes dark), then sit at the foot of the tower and write to M.
  async shutdownRelayA() {
    const g = this.g, s = this.s;
    if (s.flags.networkOff) return;
    s.flags.networkOff = true;
    g.audio.play('creak_wood', { gain: 0.35, rate: 1.3 });
    await sleep(0.6);
    g.audio.play('relay', { gain: 0.35, rate: 0.7 });
    this.applyEnvironment();
    await this.say([
      { s: 'N', t: 'I open Alfred\'s cabinet one last time and pull the board I put in five days ago. The lamp goes out.' },
      { s: 'N', t: 'Across the basin, one after another, the beacons on the other towers go dark. Nothing left to carry.' },
    ]);
    g.audio.cue('gentle');
    await sleep(1.5);
    await this.say([
      { s: 'N', t: 'I sit down at the foot of the tower with my back against the pad. In my jacket, the letter. I\'m out of paper. This one is going to have to be it.' },
      { choice: [
        { t: '[Write: "M — I\'m coming home. I think I finally know what to say."]', set: 'letterHome' },
        { t: '[Write: "M — I\'m not coming back. But I\'m not running any more, either."]', set: 'letterStay' },
        { t: '[Not yet. Fold it back into your pocket.]' },
      ] },
    ]);
    if (s.flags.letterHome || s.flags.letterStay) this.addNote(s.flags.letterHome ? 'sam_letter_home' : 'sam_letter_stay');
    await sleep(1.2);
    await this.say([{ s: 'N', t: 'The sun comes over the rim. The whole basin, quiet.' }]);
    await sleep(2);
    await this.ending();
  }

  endingCards() {
    const s = this.s, f = s.flags, light = f.ending === 'light';
    const items = [...s.lily].sort().map((n) => LILY_STONES[n].item.replace(/^an? /, ''));
    const list = items.length > 1 ? items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1] : items[0];
    const tins = f.leftTreasures && items.length ? [`${light ? 'In her coat pocket' : 'Beside her'} were ${items.length === 1 ? 'a rusted tin' : items.length + ' rusted tins'}: ${list}.`] : [];
    const letter = f.letterHome ? ['In July a letter postmarked Bend arrived at a house in Eugene.\nIt began: "M — I\'m coming home."']
      : f.letterStay ? ['In July a letter postmarked Bend arrived at a house in Eugene.\nIt began: "M — I\'m not coming back. But I\'m not running any more."'] : [];
    if (light) {
      return [
        'June Ash walked out of the Kestrel Basin on the morning of June 18, 1989, carrying her daughter.',
        ...tins,
        'Lily Ash was buried in the Hollis plot above the reservoir, beside the man who kept the light.\nAt June\'s request, Daniel Ash was buried beside her.',
        'The Kestrel Basin relay network was dismantled that autumn.\nThe Halvorsen Lookout was staffed the next summer by a new volunteer.',
        ...letter,
        'June never went back up to the lookout.\nBut some nights on channel 3, truckers on Highway 20 hear a woman\'s voice.\n"Goodnight, Kestrel," she says.\nAnd then the quiet.',
      ];
    }
    return [
      'Search and Rescue reached the Kestrel Mine on the morning of June 18, 1989.',
      'The remains of Lily Ash, aged eight, were recovered from the bottom of the shaft.\nThe man in the chair was identified as Daniel Ash by his wedding ring.',
      ...tins,
      'June Ash was never found.',
      'The Kestrel Basin relay network was dismantled that autumn.',
      ...letter,
      'Some nights, truckers on Highway 20 still swear they pick up a man\'s voice on channel 3.\nCounting.\nWaiting for someone to answer.',
    ];
  }

  async ending() {
    const g = this.g;
    this.s.phase = 'ending';
    g.audio.cue('ending');
    await g.fadeOut(5);
    await g.ui.textSlides(this.endingCards(), { slow: true });
    await g.ui.credits();
    g.markCompleted(this.s.flags.ending || 'dark');
    await g.ui.summaryScreen(this.summary());
    g.finishGame();
  }

  // ------------------------------------------------------------------ cabin radio & sleep
  async baseRadio() {
    const s = this.s, g = this.g;
    if (!s.inv.radio) { this.remark([{ s: 'N', t: 'A big old base station. The handheld should be around here somewhere.' }]); return; }
    if (s.phase === 'listen4') {
      if (g.time.hour > 20.9) { await this.takeBearings(); return; }
      this.remark([{ s: 'N', t: 'Static on channel 3. Not yet. Nine o\'clock.' }]);
      return;
    }
    if (s.phase === 'sleep3' && this.isEvening() && !s.zones.includes('nine3') && !s.flags.missed3) { await this.waitForNine(); return; }
    // after June has gone (night 4 after she signs off, all of day 5) nobody is on the other end
    if (s.day === 5 || s.zones.includes('juneLeaves')) {
      if (s.flags.ending === 'light' && s.phase === 'dawn') { this.remark([{ s: 'N', t: "Just static on channel 3. She's here, not up there." }]); return; }
      if (s.flags.baseNobody) { this.remark([{ s: 'N', t: 'Static on channel 3. Nobody.' }]); return; }
      s.flags.baseNobody = true;
      g.audio.squelch(true);
      await this.say([{ s: 'S', t: 'June? June, are you there? Come in.' }]);
      g.audio.squelch(false);
      g.audio.setStatic(0.5, 0.15);
      await sleep(2.5);
      g.audio.setStatic(0, 1);
      await this.say([{ s: 'N', t: 'Static. Nobody on the other end.' }]);
      return;
    }
    const key = `base${s.day}_${s.phase}`;
    if (s.flags[key]) { this.remark([{ s: 'N', t: 'Just static on channel 3.' }]); return; }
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
    const rest = this.restTarget();
    if (!this.canSleep() && rest) { this.run(() => this.passTime(rest)); return; }
    const s3 = this.s;
    if (s3.phase === 'sleep3' && !s3.zones.includes('nine3') && !s3.flags.missed3 && g.time.hour < 20.95 && !s3.flags.askedNine) {
      s3.flags.askedNine = true;
      this.run(async () => {
        await this.say([{ choice: [{ t: '[Sleep. June said not to listen.]' }, { t: '[Stay up for nine o\'clock]' }] }]);
        if (g.dlg.lastChoice === 0) { s3.flags.missed3 = true; log('STORY', 'slept through the 9 PM broadcast'); this.trySleep(); }
        else await this.waitForNine();
      });
      return;
    }
    if (!this.canSleep()) {
      const lines = {
        start: 'I just got here. I should look around first.', gear: 'Not now. I should get my gear together.', radioIntro: 'Not now.',
        toA: 'I should get Relay A working first.', toB: 'Relay B first. Then sleep.', toC: 'I need to get to Relay C.', toD: 'One more relay. Then sleep.',
        returnA: 'I should head back... wait, I am back.', mess3: 'Not with the cabin like this. What happened here?', toMine: 'Sleep? June is out there.', inMine: '...',
        chores1: 'Dinner first. My stomach is louder than the creek.', supplies: 'The supply crate first. Before the bears find it.',
        listen4: 'Not yet. Nine o\'clock first.', returnD: 'Not yet.',
      };
      this.remark([{ s: 'T', t: lines[this.s.phase] || 'I can\'t sleep now.' }]);
      return;
    }
    log('STORY', 'going to sleep', { day: this.s.day, hour: g.time.hour });
    this.run(async () => {
      await g.goToSleep();
      await this.startDay(this.s.day + 1);
    });
  }

  // Skip ahead to `to` o'clock: a fade (bed) or a slow time-lapse while sitting in the porch rocker.
  async passTime(to, lapse = false) {
    const g = this.g, h0 = g.time.hour;
    const span = ((to - h0) % 24 + 24) % 24;
    log('STORY', `time passes ${h0.toFixed(2)} -> ${to.toFixed(2)}${lapse ? ' (porch time-lapse)' : ''}`);
    if (lapse) {
      await g.animate(Math.min(10, 4 + span * 0.9), (k) => { g.time.hour = (h0 + span * k) % 24; });
    } else {
      await g.fadeOut(1.2);
      g.audio.state.clock = 1;
      await sleep(1.6);
      g.time.hour = to;
      g.audio.state.clock = 0;
      await g.fadeIn(1.6);
    }
    g.time.hour = to;
    if (this.s.phase.startsWith('sleep') && this.s.objective.startsWith('rest')) this.setObjective('sleep');
  }

  // ------------------------------------------------------------------ side content (see side.js)
  // Returns true when it started a sequence this frame.
  sideUpdate(dt, near) {
    const g = this.g, s = this.s;
    // free time: the objective turns into "get some sleep" when evening comes
    if (s.phase.startsWith('sleep') && s.objective && s.objective.startsWith('rest') && this.isEvening()) { this.setObjective('sleep'); }
    // two halves of something seen: Sam puts them together
    if (s.day < 5) {
      const n = (id) => s.notes.includes(id);
      const links = {
        light: s.lily.includes(5) && (n('cemetery') || n('book_lily') || s.reports.includes('homestead') || s.flags.readSign),
        cabin: n('door_marks') && n('logbook'),
        dock: n('corkboard') && s.reports.includes('dock'),
      };
      for (const k in links) if (links[k] && !s.links.includes(k)) {
        s.links.push(k);
        log('STORY', `link: ${k}`);
        this.run(() => this.say(LINK_LINES[k]));
        return true;
      }
    }
    // first sight of a side point of interest
    if (s.day < 5) for (const k in POI_APPROACH) {
      if (!s.flags['seen_' + k] && near(k, 13)) {
        s.flags['seen_' + k] = true;
        this.run(() => this.say([{ s: 'N', t: POI_APPROACH[k] }]));
        return true;
      }
    }
    // June's walk-and-talk
    const list = BANTER[s.day];
    if (list && s.inv.radio && !g.isIndoors() && this.walked > 150 && this.quietT > 40 && !near('cabin', 45) && !/^(sleep|evening|chores|start|gear|radioIntro|mess)/.test(s.phase)) {
      const i = s.banter[s.day] || 0;
      if (i < list.length) {
        s.banter[s.day] = i + 1;
        this.walked = 0;
        log('STORY', `walk-and-talk ${s.day}.${i + 1}`);
        this.run(() => this.say(list[i]));
        return true;
      }
    }
    return false;
  }

  onSideInteract(id) {
    const g = this.g, s = this.s;
    const think = (t, aloud = false) => this.remark([{ s: aloud ? 'T' : 'N', t }]); // noticing is a subtitle; only a real reaction is voiced
    if (id === 'homestead_sign') s.flags.readSign = true;
    if (id === 'fish') {
      if (this.fishing) { if (this.fishBite) this.fishCaught = true; return true; }
      this.run(() => this.goFishing());
      return true;
    }
    if (POI_THOUGHTS[id] && !['orecart'].includes(id)) { think(POI_THOUGHTS[id]); return true; }
    if (id === 'orecart') { think(s.day === 5 ? POI_THOUGHTS.orecart5 : POI_THOUGHTS.orecart); return true; }
    if (id.startsWith('lily_stone_')) { this.run(() => this.findLilyStone(+id.slice(-1))); return true; }
    if (id === 'weather_station') { this.run(() => this.readWeather()); return true; }
    if (id === 'skip_stone') { this.skipStone(); return true; }
    if (id === 'apple_tree') { if (s.flags.apple) think(POI_THOUGHTS.apple2); else think(POI_THOUGHTS.apple1, true); s.flags.apple = true; g.audio.play('pickup', { gain: 0.3 }); return true; }
    if (id === 'blind_up') {
      const u = POI.blind.up;
      g.audio.creakWood();
      g.player.teleport(u.x, u.z, u.yaw, u.y);
      if (!s.flags.blindTop) { s.flags.blindTop = true; think(POI_THOUGHTS.blindTop); }
      return true;
    }
    if (id === 'blind_down') { const d = POI.blind.down; g.audio.creakWood(); g.player.teleport(d.x, d.z, d.yaw); return true; }
    if (id === 'chop_wood') {
      if (s.objective !== 'chop') { think(s.flags.wood ? CHORE_THOUGHTS.chopLater : CHORE_THOUGHTS.chopLater); return true; }
      s.flags.wood = true;
      g.audio.play('chop', { gain: 0.6, rate: 0.85 });
      g.ui.toast('Firewood split');
      think(CHORE_THOUGHTS.chop);
      this.setObjective(g.world.dynamic.cabinState?.stove ? 'cook' : 'lightStove');
      return true;
    }
    if (id === 'cook') {
      if (s.objective !== 'cook' || s.flags.cooked) { think(CHORE_THOUGHTS.cookLater); return true; } // once: the objective only moves on after June's call
      s.flags.cooked = true;
      g.setInteractEnabled('cook', false);
      this.run(async () => {
        await this.say([{ s: 'N', t: CHORE_THOUGHTS.cook }]);
        if (s.inv.radio) await this.say(DAY1_COOKED);
        s.phase = 'evening1';
        this.setObjective('sunset');
      });
      return true;
    }
    if (id === 'supply_crate') {
      s.inv.crate = true;
      g.audio.play('pickup', { gain: 0.5 });
      g.ui.toast('Carrying the supply crate');
      this.applyEnvironment();
      this.setObjective('stow');
      think(CHORE_THOUGHTS.crate);
      return true;
    }
    if (id === 'stow_food') {
      s.inv.crate = false;
      s.flags.stowed = true;
      g.audio.play('trunk', { gain: 0.4 });
      this.applyEnvironment();
      this.run(async () => {
        await this.say([{ s: 'N', t: CHORE_THOUGHTS.stow }]);
        this.addNote('june_letter');
        await g.ui.showNote(NOTES.june_letter);
        if (s.day === 2 && s.phase === 'supplies') { s.phase = 'evening2'; this.setObjective(this.isEvening() ? 'sleep' : 'rest2'); await this.askRequest(2); }
      });
      return true;
    }
    return false;
  }

  onStove() {
    const st = this.g.world.dynamic.cabinState;
    if (st && st.stove && this.s.objective === 'lightStove') this.setObjective('cook');
  }

  onTrunk() {
    if (this.s.flags.lilyMap) return;
    this.s.flags.lilyMap = true;
    this.run(async () => {
      await this.say([{ s: 'N', t: 'There\'s something folded up inside the mitten.' }]);
      this.addNote('lily_map');
      await this.g.ui.showNote(NOTES.lily_map);
      this.g.ui.toast('Lily\'s treasures marked on your map');
    });
  }

  // the porch rocker, or a seat by the yard fire: in free time, pass the day to evening
  onRocker(fire = false) {
    const rest = this.restTarget();
    if (this.busy) return;
    const lit = fire && this.g.world.dynamic.campfire?.lit;
    const line = !fire ? CHORE_THOUGHTS.rockerSit : lit ? CHORE_THOUGHTS.fireSit : CHORE_THOUGHTS.fireSitCold;
    if (!rest) { if (!fire) this.remark([{ s: 'N', t: line }]); return; } // nothing to wait for: just the view
    this.run(async () => {
      await this.say([{ choice: [{ t: fire ? '[Sit by the fire until evening]' : '[Watch the day go by]' }, { t: '[Just sit for a minute]' }] }]);
      if (this.g.dlg.lastChoice !== 0 || !this.g.player.seat) return;
      this.say([{ s: 'N', t: line }]);
      await this.passTime(rest, true);
    });
  }

  readWeather() {
    const g = this.g, s = this.s;
    return (async () => {
      this.addNote('weather_card');
      await g.ui.showNote(NOTES.weather_card);
      if (s.flags.weather || s.day !== 2 || s.relays.B || !s.inv.radio) { if (s.flags.weather || s.day !== 2 || s.relays.B) await this.say([{ s: 'N', t: POI_THOUGHTS.weatherLater }]); return; }
      s.flags.weather = true;
      await this.say(WEATHER_READ);
      if (s.objective === 'weather') this.setObjective('relayB');
    })();
  }

  // Cast, wait for the float to go under, press interact in time. The best catch goes in the notebook.
  async goFishing() {
    const g = this.g, s = this.s;
    this.fishing = true; this.fishBite = false; this.fishCaught = false;
    g.player.moveEnabled = false;
    try {
      g.audio.play('step_water', { gain: 0.25, rate: 1.4, delay: 0.5 });
      await this.say([{ s: 'N', t: FISH_LINES.cast }]);
      await sleep(2.5 + Math.random() * 5);
      if (!TIMING_.fast && Math.random() < 0.15) { await this.say([{ s: 'N', t: FISH_LINES.nothing }]); return; }
      this.fishBite = true;
      g.audio.play('step_water', { gain: 0.45, rate: 0.9 });
      g.ui.toast(`${FISH_LINES.bite}  ·  ${kb('interact')}`);
      if (TIMING_.fast) this.fishCaught = true;
      for (let i = 0; i < 28 && !this.fishCaught; i++) await sleep(0.05);
      this.fishBite = false;
      if (!this.fishCaught) { await this.say([{ s: 'N', t: FISH_LINES.missed[Math.floor(Math.random() * 2)] }]); return; }
      const inches = 9 + Math.round(Math.random() * 10);
      const first = !s.bestFish;
      const best = inches > s.bestFish;
      s.bestFish = Math.max(s.bestFish, inches);
      log('ACT', `caught a ${inches}-inch cutthroat`);
      g.audio.play('step_water', { gain: 0.5, rate: 1.1 });
      g.ui.toast(`Cutthroat trout  ·  ${inches} in${best && !first ? '  ·  biggest yet' : ''}`);
      await this.say([{ s: 'N', t: FISH_LINES.caught(inches) }]);
      if (first && s.inv.radio && s.day < 5) await this.say(FISH_LINES.first);
    } finally {
      this.fishing = false; this.fishBite = false;
      g.player.moveEnabled = true;
    }
  }

  // Chapter select: a plausible start of day n (relays before it done, gear in hand) when no snapshot was saved
  chapterState(day) {
    const s = defaultState();
    s.day = day;
    s.inv = { radio: true, map: true, flashlight: true, crate: false };
    for (const k of ['A', 'B', 'C', 'D'].slice(0, day - 1)) { s.relays[k] = true; s.rsteps[k] = 4; }
    s.notes = ['assignment_note'];
    Object.assign(s.flags, { sawNote: true, weather: day > 2, stowed: day > 2, cooked: day > 1, wood: day > 1 });
    if (day > 2) s.notes.push('lily_drawing', 'june_letter', 'weather_card');
    if (day > 3) s.notes.push('logbook', 'circled_map');
    if (day > 4) { s.notes.push('records_box', 'bearings_map'); s.flags.records = true; for (const k of ['A', 'B', 'C', 'D']) s.bearings[k] = 0; }
    return s;
  }

  // the end screen: what the player found and how it went
  summary() {
    const s = this.s, f = s.flags;
    const reportable = Object.keys(REPORT_NAMES);
    const papers = Object.keys(NOTES).filter((k) => !/^sam_letter/.test(k) && k !== 'final_tape');
    const rq = Object.values(s.requests);
    const score = this.trustScore();
    return {
      ending: f.ending === 'light' ? 'The Light' : 'The Long Quiet',
      line: f.ending === 'light' ? 'June walked out of the basin, carrying her daughter.' : 'June stayed below, with Lily.',
      rows: [
        ['Relays restored', `${Object.values(s.relays).filter(Boolean).length} of 4`],
        ['Lily\'s treasures', `${s.lily.length} of 5${f.leftTreasures ? ' — lowered to her' : ''}`],
        ['June\'s wildlife log', `${s.wildlife.length} of 4`],
        ['Told June about', `${s.reports.filter((r) => reportable.includes(r)).length} of ${reportable.length} places`],
        ['June\'s favors', rq.length ? `${rq.filter((r) => r.done).length} of ${rq.length}` : 'none asked'],
        ['Papers read', `${s.notes.filter((n) => papers.includes(n)).length} of ${papers.length}`],
        ['Things put together', `${s.links.length} of 3`],
        ['Best stone skip', s.bestSkip ? `${s.bestSkip}` : '—'],
        ['Biggest trout', s.bestFish ? `${s.bestFish} inches` : '—'],
        ['June came to trust you', score >= 19 ? 'completely' : score >= 14 ? 'a great deal' : score >= 8 ? 'somewhat' : 'a little'],
        ['The letter to M', f.letterHome ? '"I\'m coming home."' : f.letterStay ? '"I\'m not running any more."' : 'not yet'],
      ],
    };
  }

  skipStone() {
    const s = this.s;
    const r = Math.random();
    const n = r < 0.15 ? 1 : r < 0.45 ? 2 + Math.floor(Math.random() * 2) : r < 0.85 ? 4 + Math.floor(Math.random() * 2) : 6 + Math.floor(Math.random() * 3);
    const best = n > s.bestSkip;
    s.bestSkip = Math.max(s.bestSkip, n);
    for (let i = 0, t = 0.35; i < n; i++, t += 0.42 * Math.pow(0.8, i)) this.g.audio.play('step_water', { gain: 0.35 * Math.pow(0.78, i), rate: 1.25 + i * 0.06, delay: t }); // one splash per skip
    const t = n === 1 ? 'One skip and a sad little plunk.' : n <= 3 ? 'Two... three. Not bad.' : n <= 5 ? 'Four, five! The rings run nearly out to the weeds.' : 'Six, seven... more than I can count. Nobody saw it, of course.';
    this.remark([{ s: 'T', t }]);
    this.g.ui.toast(`${n} skip${n > 1 ? 's' : ''}${best && s.bestSkip > 1 ? '  ·  personal best' : ''}`);
  }

  async findLilyStone(n) {
    const g = this.g, s = this.s;
    if (s.lily.includes(n)) { this.remark([{ s: 'N', t: 'The tin is empty now. I left the stone where she put it.' }]); return; }
    s.lily.push(n);
    g.audio.play('pickup', { gain: 0.4 });
    this.applyEnvironment();
    log('STORY', `Lily's treasure ${n} found (${s.lily.length}/5)`);
    await this.say(LILY_STONES[n].lines);
    g.ui.toast(`Lily's treasures  ·  ${s.lily.length} of 5`);
    if (!s.flags.lilyMap && s.lily.length === 1) s.flags.lilySeen = true;
    if (s.lily.length < 5) return;
    this.addNote('lily_club');
    g.audio.cue('gentle');
    await this.say(LILY_FINALE);
    if (s.inv.radio && s.day <= 4) {
      await this.say([{ choice: [{ t: '[Radio] June... I found Lily\'s treasures. All five tins.', set: 'toldTreasure' }, { t: '[Keep them to yourself]' }] }]);
      if (s.flags.toldTreasure) await this.say(s.relays.D ? LILY_TELL_AFTER : LILY_TELL_BEFORE);
    }
  }

  // June's wildlife log: the animal (not yet logged) the player is looking at, if any.
  animalInView() {
    const g = this.g, s = this.s;
    if (!s.inv.radio || s.day >= 5 || s.wildlife.length >= 4 || !g.wildlife) return null;
    const cam = g.camera.position, fwd = g.player.forward(_f);
    let best = null, bs = 1e9;
    for (const a of g.wildlife.animals) {
      if (s.wildlife.includes(a.kind)) continue;
      _v.copy(a.pos).add({ x: 0, y: a.kind === 'deer' ? 1.0 : 0.25, z: 0 }).sub(cam);
      const dist = _v.length();
      const zoom = g.player.zoom || 0; // through the field glasses you can call in an animal much farther off
      if (dist > 32 + zoom * 80) continue;
      const along = _v.dot(fwd);
      if (along < 1) continue;
      const perp = Math.sqrt(Math.max(0, dist * dist - along * along));
      if (perp > 1.0 + dist * (0.1 - zoom * 0.07)) continue;
      if (perp < bs) { bs = perp; best = a.kind; }
    }
    return best;
  }

  reportAnimal() {
    const kind = this.animalInView();
    if (!kind) return false;
    if (this.busy || !this.g.dlg.canInterrupt()) return true;
    const s = this.s;
    s.wildlife.push(kind);
    log('ACT', 'R report: wildlife ' + kind, { logged: s.wildlife.length });
    const lines = [...(s.wildlife.length === 1 ? WILDLIFE.intro : []), ...WILDLIFE[kind], ...(s.wildlife.length === 4 ? WILDLIFE.done : [])];
    this.g.ui.toast(`June's wildlife log  ·  ${s.wildlife.length} of 4`);
    this.remark(lines);
    return true;
  }
}

export { OBJ };
