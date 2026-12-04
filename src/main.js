import { log, flush, setLogContext, logBoot } from './log.js';
import '@fontsource/josefin-sans/300.css';
import '@fontsource/josefin-sans/400.css';
import '@fontsource/josefin-sans/700.css';
import '@fontsource/special-elite/400.css';
import '@fontsource/cormorant-garamond/400-italic.css';
import '@fontsource/cormorant-garamond/600-italic.css';
import '@fontsource/cormorant-garamond/700.css';
import '@fontsource/caveat/400.css';
import '@fontsource/caveat/600.css';
import '@fontsource/reenie-beanie/400.css';
import './ui/styles.css';
import * as THREE from 'three';
import { Renderer } from './engine/renderer.js';
import { installAtmosphere, patchScene, ATMOS } from './engine/atmosphere.js';
import { buildWorld, POI, LAKE, waterShapeD, creekAt, insideMine, MINE, heightAt } from './world/layout.js';
import { createTerrain, createGroundTextures, densityAt } from './world/terrain.js';
import { createWater } from './world/water.js';
import { createVegetation, PUSHER } from './world/vegetation.js';
import { createRockFormations } from './world/mountains.js';
import { createGrass } from './world/grass.js';
import { createProps } from './world/props.js';
import { createSky } from './world/sky.js';
import { createFX } from './world/fx.js';
import { createWildlife } from './world/wildlife.js';
import { TimeOfDay } from './world/timeofday.js';
import { Colliders } from './player/collision.js';
import { PlayerController } from './player/controller.js';
import { createBody } from './player/body.js';
import { AudioEngine } from './audio/audio.js';
import { UI } from './ui/ui.js';
import { Story } from './story/story.js';
import { Dialogue } from './story/dialogue.js';
import { CHAPTERS, NOTES } from './story/script.js';
import { ANIMAL_NAMES, notebookEntries } from './story/side.js';
import { Music } from './audio/music.js';
import { VoiceBank } from './audio/voice.js';
import { playIntro, holdShot } from './cinematic.js';
import { TIMING, setPaused, wait as gameWait, newEpoch, currentEpoch, gameNow } from './engine/timing.js';
import { runAutotest } from './autotest.js';
import { createTerrainShadow } from './engine/terrainShadow.js';
import { K, is, down, kb, kn, setBindings } from './input.js';
import { listSaves, writeSave, readSave, latestSave, loadSettings, saveSettings } from './save.js';

const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));

class Game {
  async boot() {
    this.ui = new UI(document.getElementById('ui'));
    this.hash = Object.fromEntries(location.hash.slice(1).split('&').filter(Boolean).map((kv) => { const [k, v] = kv.split('='); return [k, v ?? '1']; }));
    this.settings = await loadSettings();
    if (this.hash.quality) this.settings.quality = this.hash.quality;
    const q = this.settings.quality;
    this.ui.progress(0.05, 'Surveying the basin');
    await frame();

    // canvas-painted signs and the map use the web fonts: load them first, or the canvases fall back to Arial
    await Promise.race([
      Promise.all(['700 40px "Josefin Sans"', '400 40px "Josefin Sans"', '400 40px "Special Elite"', 'italic 600 40px "Cormorant Garamond"', 'italic 400 40px "Cormorant Garamond"', '700 40px "Cormorant Garamond"', '400 40px "Caveat"', '600 40px "Caveat"', '400 40px "Reenie Beanie"']
        .map((f) => document.fonts.load(f).catch(() => null))),
      wait(4),
    ]);
    installAtmosphere();
    this.canvas = document.getElementById('game');
    this.renderer = new Renderer(this.canvas);
    this.renderer.setQuality(q);
    logBoot(this.renderer.r, this.settings);
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x000000, 0.0); // enables USE_FOG in materials
    this.camera = new THREE.PerspectiveCamera(this.settings.fov, innerWidth / innerHeight, 0.1, 9000);
    this.scene.add(this.camera);

    buildWorld();
    this.ui.progress(0.15, 'Raising the mountains');
    await frame();
    this.colliders = new Colliders();
    const terrain = createTerrain();
    this.scene.add(terrain.group);
    this.scene.add(createRockFormations(terrain.sampleHeight).group);
    this.ui.progress(0.35, 'Filling the lakes');
    await frame();
    const tex = createGroundTextures();
    this.tshadow = createTerrainShadow(this.renderer.r, tex.hTex, terrain.sampleHeight, q === 'low' ? 512 : 1024);
    this.water = createWater(tex.hTex);
    this.water.reflector.enabled = q !== 'low';
    this.scene.add(this.water.group);
    this.scene.add(this.water.dressing);
    this.ui.progress(0.45, 'Planting the forest');
    await frame();
    this.veg = createVegetation(this.colliders, q);
    this.scene.add(this.veg.group);
    this.ui.progress(0.65, 'Building the cabin');
    await frame();
    this.world = createProps(this.colliders, q, terrain.sampleHeight);
    this.scene.add(this.world.group);
    this.grass = createGrass(tex.hTex, tex.dTex, q);
    this.scene.add(this.grass.group);
    this.sky = createSky();
    this.scene.add(this.sky.mesh);
    this.fx = createFX(this.scene, tex.hTex);
    this.wildlife = createWildlife(this.scene, this.colliders, this.veg);
    this.notes = NOTES;
    patchScene(this.scene);
    this.ui.progress(0.78, 'Drawing the map');
    await frame();
    this.ui.buildMap();
    this.ui.progress(0.86, 'Tuning the radio');
    await frame();

    this.time = new TimeOfDay({ scene: this.scene, sky: this.sky, renderer: this.renderer });
    this.time.setShadowQuality(q);
    this.time.lightningFlash = 0;
    this.time.onLightning = () => this.audio.thunder(1 + Math.random() * 1.5);
    this.player = new PlayerController(this.camera, this.canvas, this.colliders);
    this.body = createBody(); // Sam's legs, when he looks down
    this.scene.add(this.body.root);
    this.audio = new AudioEngine();
    this.music = new Music(this.audio);
    this.ui.sound = { hover: () => this.audio.uiHover(), click: () => this.audio.uiClick() };
    this.ui.onNoteClosed = () => { if (this.state === 'play' && !this.ui.journalOpen && !this.ui.mapOpen) this.player.lock(); };
    this.story = new Story(this);
    setLogContext(() => (this.state === 'title' ? { day: '-', hour: this.time.hour, phase: 'title' } : { day: this.story.s.day, hour: this.time.hour, phase: this.story.s.phase }));
    this.time.plot = () => this.story.timeWindow(); // the clock follows the story (cleared in debug captures)
    this.dlg = new Dialogue(this.ui, this.audio, this.story);
    this.dlg.voices = new VoiceBank(this.audio);
    this.player.onStep = (s, k) => this.audio.footstep(s, k);
    this.player.onStandUp = () => this.standUp();
    this.player.brushFn = (x, z) => this.veg.brushAt(x, z);
    this.player.onBrush = (amt, fast) => this.audio.play('brush', { gain: (0.18 + amt * 0.3) * (fast ? 1.25 : 1), rate: 0.9 + Math.random() * 0.25, send: 0.3 });
    this.applySettings();

    this.state = 'title';
    this.holdT = 0;
    this.tickers = []; // per-frame animations (sleep sequence etc.)
    this.camPose = null;
    this.viewer = null;
    this.playtime = 0;
    this.setupInput();
    addEventListener('resize', () => { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); });

    // warm up shaders
    this.ui.progress(0.94, 'Waiting for dusk');
    this.time.hour = 19.3;
    this.time.update(0, new THREE.Vector3());
    this.tshadow.update(ATMOS.uLightDir.value, true);
    this.titleCam(0);
    this.ui.progress(0.96, 'Compiling shaders');
    await frame();
    try { await this.renderer.r.compileAsync(this.scene, this.camera); } catch (e) { console.warn(e); }
    this.renderer.render(this.scene, this.camera, this.time.sun);
    await frame();
    this.ui.progress(1, '');
    this.clock = new THREE.Clock();
    this.tick = () => { this.loop(); if (TIMING.rec) this.recFrame(); };
    this.renderer.r.setAnimationLoop(this.tick);

    log('BOOT', 'ready', { hash: location.hash || '', quality: q });
    this.diag = { t: 0, frames: 0, worst: 0, long: 0, posT: 0, perfT: 0, stuckT: 0, lastPos: null, lastState: null, busyT: 0, dlgT: 0, anomT: {} };
    if (this.hash.autotest) return runAutotest(this);
    if (this.hash.audiotest) return this.audioTest();
    if (this.hash.debug) return this.startDebug();
    this.ui.hideLoading();
    this.showTitle();
  }

  // ------------------------------------------------------------ settings
  applySettings() {
    const s = this.settings;
    this.player.sensitivity = s.sensitivity;
    this.player.invertY = s.invertY;
    this.player.headBob = s.headBob ? 1 : 0;
    this.player.fovBase = s.fov;
    this.player.toggleRun = !!s.toggleRun;
    setBindings(s.bindings);
    this.ui.navMode = s.navigation || 'guided';
    Object.assign(this.audio.vol, { master: s.master, music: s.music, ambience: s.ambience, sfx: s.sfx, voice: s.voice });
    this.audio.applyVolumes();
    if (window.lqNative) window.lqNative.setFullscreen(s.fullscreen);
  }

  onSettingChange(s, k) {
    log('STATE', 'setting changed', { [k]: s[k] });
    if (k === 'quality') {
      this.renderer.setQuality(s.quality);
      this.time.setShadowQuality(s.quality);
      this.veg.setNearDist(s.quality === 'low' ? 110 : s.quality === 'medium' ? 150 : 190);
      this.water.reflector.enabled = s.quality !== 'low';
      this.ui.toast('Some quality changes apply fully after restart');
    }
    this.applySettings();
    saveSettings(s);
  }

  // ------------------------------------------------------------ title
  async showTitle() {
    this.state = 'title';
    this.ui.showHUD(false);
    this.player.enabled = false;
    this.player.unlock();
    this.time.hour = 19.25;
    this.time.paused = true;
    this.time.setWeather('clear', true);
    this.story.s.day = 1;
    this.story.applyEnvironment();
    this.titleT = 0;
    this.fadeIn(3);
    // title ambience + theme (Electron allows audio without a gesture; browsers start on first input)
    this.audio.init();
    this.audio.resume();
    if (!this.audioUnlockBound) {
      this.audioUnlockBound = true;
      const unlock = () => { this.audio.resume(); if (this.state === 'title' && this.music.playing !== 'title') this.music.play('title', { gain: 1.6 }); };
      addEventListener('pointerdown', unlock);
      addEventListener('keydown', unlock);
    }
    if (this.music.playing !== 'title') this.music.play('title', { fadeIn: 4, gain: 1.6 });
    const latest = await latestSave();
    this.ui.showTitle([
      { label: 'Continue', note: latest ? `Day ${['', 'One', 'Two', 'Three', 'Four', 'Five'][latest.meta.day] || latest.meta.day} · ${latest.meta.clock}` : '', disabled: !latest, action: () => this.loadSlot(latest.slot) },
      { label: 'New Game', action: () => this.newGame() },
      { label: 'Load Game', action: () => this.loadMenu(() => this.ui.hidePanel()) },
      ...(this.settings.completed ? [{ label: 'Chapters', note: (this.settings.endings || []).length > 1 ? 'both endings seen' : '', action: () => this.ui.chaptersPanel(CHAPTERS, (d) => this.playChapter(d), () => this.ui.hidePanel()) }] : []),
      { label: 'Settings', action: () => this.ui.settingsPanel(this.settings, (s, k) => this.onSettingChange(s, k), () => this.ui.hidePanel()) },
      { label: 'Quit', action: () => (window.lqNative ? window.lqNative.quit() : window.close()) },
    ]);
  }

  // Main menu: a slow drift over open water on Mirror Lake, looking north across it to the rim.
  // The arc stays 40+ m from any shore, so it never passes through trees (see titleCamPath + autotest).
  titleCam(t) {
    const p = titleCamPath(t);
    this.camera.position.set(p.x, p.y, p.z);
    this.camera.lookAt(p.lx, p.ly, p.lz);
  }

  async beginPlay() {
    this.audio.init();
    this.audio.resume();
    this.ui.hideTitle();
    this.ui.hidePanel();
    this.state = 'play';
    this.time.paused = false;
    this.player.enabled = true;
    this.ui.showHUD(true);
    this.player.lock();
  }

  async newGame() {
    log('STATE', 'new game');
    this.audio.init();
    this.audio.resume();
    await this.fadeOut(1.5);
    this.leaveCurrentGame();
    this.ui.hideTitle();
    this.ui.hidePanel();
    this.state = 'cinematic';
    this.playtime = 0;
    this.player.lock();
    await this.story.newGame();
    this.state = 'play';
    this.time.paused = false;
    this.player.enabled = true;
    this.ui.showHUD(true);
  }

  // ------------------------------------------------------------ save / load
  saveData() {
    const s = this.story.s;
    const h = this.time.hour;
    const clock = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
    return {
      version: 1,
      meta: { day: s.day, title: CHAPTERS[s.day].title, clock, savedAt: Date.now(), playtime: this.playtime },
      story: this.story.serialize(),
      player: { x: this.player.pos.x, y: this.player.pos.y, z: this.player.pos.z, yaw: this.player.yaw, pitch: this.player.pitch, flash: this.player.flashOn },
      hour: h,
      weather: this.time.weatherName,
    };
  }

  // a snapshot of each day's start, for chapter select once the game has been finished
  async saveChapter(day) {
    try { await writeSave('chapter' + day, this.saveData()); } catch (e) { console.error(e); }
  }

  markCompleted(ending) {
    const s = this.settings;
    s.completed = true;
    s.endings = [...new Set([...(s.endings || []), ending])];
    log('STATE', 'game completed', { ending, endings: s.endings });
    saveSettings(s);
  }

  // Chapter select: start a day from its saved snapshot (or a plausible state for it when there is none)
  async playChapter(day) {
    log('STATE', 'chapter select: day ' + day);
    this.audio.init();
    this.audio.resume();
    await this.fadeOut(1.5);
    this.leaveCurrentGame();
    this.ui.hideTitle();
    this.ui.hidePanel();
    this.audio.stopMusic();
    this.music.stop(2);
    this.state = 'cinematic';
    this.player.lock();
    if (day === 1) { this.playtime = 0; await this.story.newGame(); }
    else {
      const snap = await readSave('chapter' + day);
      this.story.s = snap && snap.story && snap.story.day === day ? Object.assign(this.story.chapterState(day), snap.story) : this.story.chapterState(day);
      this.playtime = snap && snap.meta ? snap.meta.playtime || 0 : 0;
      this.player.enabled = true;
      await this.story.startDay(day);
    }
    this.state = 'play';
    this.time.paused = false;
    this.player.enabled = true;
    this.ui.showHUD(true);
  }

  async autosave() {
    log('SAVE', 'autosave (start of day)');
    try { await writeSave('auto', this.saveData()); } catch (e) { console.error(e); }
  }

  // Checkpoint: a save each time the objective changes, taken as soon as the story is free to save (not mid-sequence
  // or mid-conversation), so a crash or a quit costs at most the current task.
  updateCheckpoint(dt) {
    if (!this.checkpointDue || this.state !== 'play' || !this.story.canSave() || this.ui.modal) { this.cpT = 0; return; }
    if ((this.cpT = (this.cpT || 0) + dt) < 1.5) return;
    this.checkpointDue = false;
    this.cpT = 0;
    const sd = this.saveData();
    log('SAVE', 'checkpoint', { objective: sd.story.objective, phase: sd.story.phase });
    writeSave('checkpoint', sd).catch((e) => console.error(e));
  }

  async saveTo(slot) {
    if (!this.story.canSave()) { log('SAVE', 'save refused (story busy)', { slot, busy: this.story.busy, dlg: this.dlg.busy }); this.ui.toast('Can\'t save right now'); return false; }
    const sd = this.saveData();
    log('SAVE', 'saved to ' + slot, { pos: sd.player, objective: sd.story.objective });
    await writeSave(slot, sd);
    this.ui.toast('Game saved');
    return true;
  }

  // Stop everything the game in progress had running: story sequences and their waits (new timing epoch), the
  // conversation and any open choice, camera animations. Called after the fade-out of a load / new game / quit to title.
  leaveCurrentGame() {
    newEpoch();
    this.dlg.reset();
    this.story.busy = false;
    this.tickers.length = 0;
    this.camPose = null;
    log('STATE', 'left the game in progress (sequences and dialogue stopped)');
  }

  async loadSlot(slot) {
    const data = await readSave(slot);
    if (!data) { log('LOAD', 'slot empty or unreadable: ' + slot); return; }
    log('LOAD', 'loading ' + slot, { meta: data.meta, phase: data.story.phase, objective: data.story.objective, pos: data.player });
    this.audio.init();
    this.audio.resume();
    setPaused(false);
    this.pausedFrom = null;
    await this.fadeOut(1.2);
    this.leaveCurrentGame();
    this.ui.hideTitle();
    this.ui.hidePanel();
    this.audio.stopMusic();
    this.music.stop(2);
    if (this.player.seat) this.player.stand();
    this.camPose = null;
    this.tickers.length = 0;
    this.renderer.post.uLids.value = 0; this.renderer.post.uBlur.value = 0;
    this.audio.state.clock = 0;
    this.player.moveEnabled = true;
    this.time.hour = data.hour;
    this.time.setWeather(data.weather || 'clear', true);
    this.story.load(data.story);
    this.checkpointDue = false;
    this.ui.setDayLabel(`Day ${['', 'One', 'Two', 'Three', 'Four', 'Five'][data.story.day]} · ${CHAPTERS[data.story.day].title}`);
    this.ui.showObjective(null, true);
    const p = data.player;
    this.player.teleport(p.x, p.z, p.yaw, p.y);
    this.player.pitch = p.pitch || 0;
    this.player.setFlashlight(!!p.flash);
    this.playtime = data.meta.playtime || 0;
    this.state = 'play';
    this.time.paused = false;
    this.player.enabled = true;
    this.ui.showHUD(true);
    this.player.lock();
    this.fadeIn(2);
    // "Previously": the last few lines of Sam's notebook, so a returning player knows where things stand
    const recent = notebookEntries(this.story.s).flatMap((e) => e.lines).slice(-3);
    if (recent.length) this.ui.recap(recent, `Day ${['', 'One', 'Two', 'Three', 'Four', 'Five'][data.story.day]} · ${CHAPTERS[data.story.day].title}`);
  }

  async loadMenu(back) {
    const slots = await listSaves();
    this.ui.slotsPanel('Load Game', slots, (s) => this.loadSlot(s.slot), back, 'load');
  }

  async saveMenu() {
    const slots = await listSaves();
    if (!this.story.canSave()) this.ui.toast('Can\'t save during a conversation');
    this.ui.slotsPanel('Save Game', slots, async (s) => { if (await this.saveTo(s.slot)) this.saveMenu(); }, () => this.pauseMenu(), 'save');
  }

  // ------------------------------------------------------------ pause
  pauseMenu() {
    log('STATE', 'pause menu');
    if (this.state !== 'paused') this.pausedFrom = this.state;
    this.state = 'paused';
    this.player.unlock();
    this.time.paused = true;
    setPaused(true); // story + dialogue timers stop with the audio
    if (this.audio.ctx) this.audio.ctx.suspend();
    this.ui.menuPanel('Paused', [
      { label: 'Resume', action: () => this.resume() },
      { label: 'Save Game', action: () => this.saveMenu() },
      { label: 'Load Game', action: () => this.loadMenu(() => this.pauseMenu()) },
      { label: 'Settings', action: () => this.ui.settingsPanel(this.settings, (s, k) => this.onSettingChange(s, k), () => this.pauseMenu()) },
      { label: 'Quit to Title', action: () => this.quitToTitle() },
    ], `<div class="hint">${kn('forward')}${kn('left')}${kn('back')}${kn('right')} move · ${kn('run')} run · ${kn('walk')} walk slowly · ${kn('interact')} interact · ${kn('report')} radio June · ${kn('glasses')} field glasses · ${kn('map')} map · ${kn('journal')} notebook · ${kn('flashlight')} flashlight · ${kn('skip')} skip line</div>`);
  }

  resume() {
    this.ui.hidePanel();
    this.state = this.pausedFrom && this.pausedFrom !== 'paused' ? this.pausedFrom : 'play';
    this.pausedFrom = null;
    this.time.paused = false;
    setPaused(false);
    if (this.audio.ctx) this.audio.ctx.resume();
    this.player.lock();
  }

  async quitToTitle() {
    log('STATE', 'quit to title');
    this.ui.hidePanel();
    setPaused(false);
    this.pausedFrom = null;
    if (this.audio.ctx) this.audio.ctx.resume();
    await this.fadeOut(1);
    this.leaveCurrentGame();
    this.audio.stopMusic();
    this.ui.toggleMap(false);
    this.ui.showJournal(false, this.story);
    this.showTitle();
  }

  finishGame() {
    log('STATE', 'game finished (credits done)', { playtime: Math.round(this.playtime) });
    this.ui.subtitle(null);
    this.showTitle();
  }

  // ------------------------------------------------------------ sleeping
  // Run fn(k) every frame for `dur` seconds (k: 0..1, eased), fast-forwarded with the rest of the story timing.
  animate(dur, fn, ease = (x) => x * x * (3 - 2 * x)) {
    if (TIMING.fast) { fn(1); return Promise.resolve(); }
    return new Promise((resolve) => {
      let t = 0;
      const tick = (dt) => {
        t += dt / Math.max(1e-3, TIMING.scale);
        const k = Math.min(1, t / dur);
        fn(ease(k));
        if (k >= 1) { this.tickers.splice(this.tickers.indexOf(tick), 1); resolve(); }
      };
      this.tickers.push(tick);
    });
  }

  // camera pose looking from `eye` at `target` with `up`
  poseQuat(eye, target, up = new THREE.Vector3(0, 1, 0)) {
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, target, up));
  }

  // pin the camera to a pose (overrides the player camera until released with camPose = null)
  holdCamera(pos, quat) { this.camPose = { p: pos.clone(), q: quat.clone() }; }

  moveCamera(dur, toPos, toQuat) {
    const p0 = this.camPose ? this.camPose.p.clone() : this.camera.position.clone();
    const q0 = this.camPose ? this.camPose.q.clone() : this.camera.quaternion.clone();
    this.holdCamera(p0, q0);
    return this.animate(dur, (k) => {
      this.camPose.p.lerpVectors(p0, toPos, k);
      this.camPose.q.slerpQuaternions(q0, toQuat, k);
    });
  }

  // eyelids: animate uLids through keyframes [[t, value], ...] (seconds)
  lids(keys) {
    const u = this.renderer.post.uLids, total = keys[keys.length - 1][0];
    return this.animate(total, (k) => {
      const t = k * total;
      let i = 0;
      while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
      const [t0, v0] = keys[i], [t1, v1] = keys[i + 1];
      const f = Math.min(1, Math.max(0, (t - t0) / Math.max(1e-3, t1 - t0)));
      u.value = v0 + (v1 - v0) * (f * f * (3 - 2 * f));
    }, (x) => x);
  }

  // Smooth camera move through key poses [{ t: seconds, p: eye, L: look-at point, up? }]. Eye, look point and up vector
  // follow centripetal Catmull-Rom splines and the timing a monotone cubic through the key times, so the motion flows
  // through the keys without stopping (the old moves were separate eased segments that halted at every pose).
  cameraPath(keys) {
    const Y = new THREE.Vector3(0, 1, 0), n = keys.length;
    const P = new THREE.CatmullRomCurve3(keys.map((k) => k.p.clone()), false, 'centripetal');
    const L = new THREE.CatmullRomCurve3(keys.map((k) => k.L.clone()), false, 'centripetal');
    const U = new THREE.CatmullRomCurve3(keys.map((k) => (k.up || Y).clone()), false, 'catmullrom', 0.5);
    const ts = keys.map((k) => k.t), T = ts[n - 1];
    const d = ts.map((_, i) => (i === 0 || i === n - 1 ? 0 : 2 / (ts[i + 1] - ts[i - 1]))); // key index per second
    const uAt = (t) => {
      let i = 0;
      while (i < n - 2 && t > ts[i + 1]) i++;
      const h = Math.max(1e-3, ts[i + 1] - ts[i]), f = Math.min(1, Math.max(0, (t - ts[i]) / h)), f2 = f * f, f3 = f2 * f;
      return ((2 * f3 - 3 * f2 + 1) * i + (f3 - 2 * f2 + f) * h * d[i] + (-2 * f3 + 3 * f2) * (i + 1) + (f3 - f2) * h * d[i + 1]) / (n - 1);
    };
    const p = new THREE.Vector3(), l = new THREE.Vector3(), up = new THREE.Vector3(), m = new THREE.Matrix4();
    this.holdCamera(keys[0].p, new THREE.Quaternion());
    const pose = (u) => { P.getPoint(u, p); L.getPoint(u, l); U.getPoint(u, up).normalize(); this.camPose.p.copy(p); this.camPose.q.setFromRotationMatrix(m.lookAt(p, l, up)); };
    pose(0);
    return this.animate(T, (k) => pose(Math.min(1, Math.max(0, uAt(k * T)))), (x) => x);
  }

  // where the camera is and what it looks at right now, as a cameraPath key
  eyeKey(t = 0) {
    const p = this.camera.position.clone();
    return { t, p, L: p.clone().add(new THREE.Vector3(0, 0, -2).applyQuaternion(this.camera.quaternion)) };
  }

  // play a sound `t` seconds into an animation (skipped while the automated test fast-forwards)
  sfxAt(t, name, opts) { if (!TIMING.fast) gameWait(t).then(() => { if (this.state !== 'title') this.audio.play(name, opts); }); }

  async goToSleep() {
    const B = POI.cabin.bed, pl = this.player, post = this.renderer.post, V = (x, y, z) => new THREE.Vector3(x, y, z);
    this.state = 'sleep';
    pl.moveEnabled = false;
    this.ui.setPrompt(null);
    this.music.stop(3);
    this.audio.stopMusic();
    // one continuous movement: step to the bed edge, sit down (a relieved sigh), slump a moment, lie back under the blanket
    const out = B.sitLook.clone().sub(B.sit).setY(0).normalize();
    const edge = B.sit.clone().addScaledVector(out, 0.35).add(V(0, 0.42, 0));
    const slump = B.sit.clone().addScaledVector(out, 0.06).add(V(0, -0.06, 0));
    const lieMid = B.sit.clone().lerp(B.head, 0.55).add(V(0, 0.2, 0));
    this.sfxAt(0.1, 'cloth', { gain: 0.24 });
    this.sfxAt(1.6, 'sigh', { gain: 0.42, send: 0.15 }); // a long, relieved breath out as he sits
    this.sfxAt(1.65, 'bed_creak', { gain: 0.55 });
    this.sfxAt(2.6, 'cloth', { gain: 0.2, rate: 0.95 });
    this.sfxAt(3.0, 'sheets', { gain: 0.5 });
    this.sfxAt(4.6, 'bed_creak', { gain: 0.3, rate: 0.9 });
    await this.cameraPath([
      this.eyeKey(0),
      { t: 1.1, p: edge, L: B.sitLook.clone().add(V(0, -0.3, 0)) },
      { t: 1.8, p: B.sit, L: B.sitLook },
      { t: 2.7, p: slump, L: B.sitLook.clone().add(V(0, -0.55, 0)) },
      { t: 3.9, p: lieMid, L: B.sitLook.clone().lerp(B.look, 0.6), up: V(0, 1, 0).lerp(B.headDir, 0.6).normalize() },
      { t: 5.0, p: B.head, L: B.look, up: B.headDir },
    ]);
    this.audio.state.clock = 1;
    // drowsy: slow blinks, the room going soft, then the lids stay shut
    const blur = this.animate(7, (k) => { post.uBlur.value = k * 0.9; }, (x) => x);
    await this.lids([[0, 0], [1.4, 0.55], [2.0, 0.2], [3.4, 0.75], [4.1, 0.45], [5.6, 0.92], [6.2, 0.8], [7.2, 1]]);
    await blur;
    post.uFade.value = 1;
    if (ATMOS.uNight.value > 0.3 || this.time.hour > 20) this.audio.play('owl', { gain: 0.25, dist: 2, bus: 'outdoor' });
    await gameWait(2.2);
    this.audio.state.clock = 0;
  }

  // called by Story.startDay after the chapter card on days 2-5: wake up in bed
  async wakeUp() {
    const B = POI.cabin.bed, pl = this.player, post = this.renderer.post, V = (x, y, z) => new THREE.Vector3(x, y, z);
    this.state = 'sleep';
    pl.moveEnabled = false;
    post.uLids.value = 1;
    post.uBlur.value = 0.9;
    post.uFade.value = 0;
    this.holdCamera(B.head.clone(), this.poseQuat(B.head, B.look, B.headDir));
    this.audio.state.clock = 0;
    if (this.time.daylight > 0.2) { this.audio.bird(false); gameWait(1.6).then(() => this.audio.bird(true)); }
    // eyes open slowly, with a long yawn
    this.sfxAt(1.5, 'yawn', { gain: 0.55, send: 0.15 });
    const unblur = this.animate(4.5, (k) => { post.uBlur.value = 0.9 * (1 - k); }, (x) => x);
    await this.lids([[0, 1], [0.9, 0.55], [1.3, 0.95], [2.3, 0.3], [2.6, 0.6], [3.8, 0]]);
    await unblur;
    // sit up, swing the legs out, lean forward and stand: one movement
    const out = B.sitLook.clone().sub(B.sit).setY(0).normalize();
    const lieMid = B.sit.clone().lerp(B.head, 0.5).add(V(0, 0.24, 0));
    const lean = B.sit.clone().addScaledVector(out, 0.16).add(V(0, -0.05, 0));
    const standEye = B.stand.clone().add(V(0, 1.68, 0));
    const fwd = V(-Math.sin(B.standYaw), 0, -Math.cos(B.standYaw));
    this.sfxAt(0.05, 'sheets', { gain: 0.45 });
    this.sfxAt(0.3, 'cloth', { gain: 0.24 });
    this.sfxAt(1.55, 'bed_creak', { gain: 0.5, rate: 1.05 });
    this.sfxAt(2.25, 'cloth', { gain: 0.24 });
    this.sfxAt(2.45, 'bed_creak', { gain: 0.3, rate: 1.15 });
    await this.cameraPath([
      { t: 0, p: B.head, L: B.look, up: B.headDir },
      { t: 0.9, p: lieMid, L: B.look.clone().lerp(B.sitLook, 0.5), up: V(0, 1, 0).lerp(B.headDir, 0.45).normalize() },
      { t: 1.7, p: B.sit, L: B.sitLook },
      { t: 2.3, p: lean, L: B.sitLook.clone().add(V(0, -0.6, 0)) },
      { t: 3.3, p: standEye, L: standEye.clone().addScaledVector(fwd, 2) },
    ]);
    this.camPose = null;
    pl.teleport(B.stand.x, B.stand.z, B.standYaw);
    pl.moveEnabled = true;
    post.uLids.value = 0;
    post.uBlur.value = 0;
    this.state = 'play';
  }

  // Sit down on a chair / armchair / the rocker: turn, lower onto the seat (clothes rustle, the wood creaks).
  async sit(seat) {
    const pl = this.player, V = (x, y, z) => new THREE.Vector3(x, y, z);
    if (this.moving || pl.seat) return;
    this.moving = true;
    this.state = 'cutscene';
    pl.moveEnabled = false;
    this.ui.setPrompt(null);
    const fwd = V(-Math.sin(seat.yaw), 0, -Math.cos(seat.yaw));
    const eye = seat.pos.clone().add(V(0, 0.8, 0));
    const over = eye.clone().add(V(0, 0.66, 0)).addScaledVector(fwd, 0.28);
    this.sfxAt(0.05, 'cloth', { gain: 0.24 });
    this.sfxAt(0.75, 'cloth', { gain: 0.2, rate: 0.95 });
    if (!TIMING.fast) gameWait(0.95).then(() => this.audio.creakWood());
    await this.cameraPath([
      this.eyeKey(0),
      { t: 0.55, p: over, L: over.clone().addScaledVector(fwd, 2).add(V(0, -0.55, 0)) },
      { t: 1.15, p: eye, L: eye.clone().addScaledVector(fwd, 2).add(V(0, -0.16, 0)) },
    ]);
    pl.sit(seat);
    this.camPose = null;
    pl.moveEnabled = true;
    this.state = 'play';
    this.moving = false;
    this.ui.toast(`${kb('interact')} or move to stand up`);
  }

  // Get up from a seat: lean forward and rise.
  async standUp() {
    const pl = this.player, V = (x, y, z) => new THREE.Vector3(x, y, z);
    if (this.moving || !pl.seat) return;
    this.moving = true;
    const prev = this.state;
    this.state = 'cutscene';
    const s = pl.seat, fwd = V(-Math.sin(s.yaw), 0, -Math.cos(s.yaw));
    const p = { x: s.pos.x + fwd.x * 0.55, y: s.pos.y, z: s.pos.z + fwd.z * 0.55 };
    this.colliders.resolve(p, 0.32, 1.75);
    const standEye = V(p.x, this.colliders.groundAt(p.x, p.z, s.pos.y + 0.2) + 1.68, p.z);
    const k0 = this.eyeKey(0);
    const lean = k0.p.clone().addScaledVector(fwd, 0.2).add(V(0, -0.05, 0));
    this.sfxAt(0.02, 'cloth', { gain: 0.24 });
    if (!TIMING.fast) this.audio.creakWood();
    await this.cameraPath([
      k0,
      { t: 0.35, p: lean, L: lean.clone().addScaledVector(fwd, 2).add(V(0, -0.6, 0)) },
      { t: 0.95, p: standEye, L: standEye.clone().addScaledVector(fwd, 2) },
    ]);
    pl.stand();
    this.camPose = null;
    this.state = prev === 'cutscene' || prev === 'paused' ? 'play' : prev;
    this.moving = false;
  }

  // Go in or out of the cabin: step up to the door, open it, walk through and pull it shut behind you. The door is
  // otherwise always closed (on day 3 it is found standing open: see Story.applyEnvironment).
  async passDoor() {
    if (this.moving) return;
    const f = POI.cabin.frame, { HD, FY } = POI.cabin.local, st = this.world.dynamic.cabinState, pl = this.player;
    const dx = pl.pos.x - f.x, dz = pl.pos.z - f.z;
    const out = dx * Math.sin(f.rot) + dz * Math.cos(f.rot) < HD; // inside now: going out
    this.moving = true;
    this.state = 'cutscene';
    pl.moveEnabled = false;
    this.ui.setPrompt(null);
    log('ACT', out ? 'goes outside' : 'goes inside');
    const W = (x, y, z) => f.toWorld(x, y, z), s = out ? 1 : -1, eyeY = FY + 1.66;
    const look = (z, x = 0, y = FY + 1.5) => W(x, y, z);
    // One unbroken walk: ease up to the door (the hand finds the latch, the door swings in), carry on through at an
    // even pace, and pull it shut behind you without turning round. The door opens inward (hinge at x -0.5), so
    // inside the path keeps clear of its swing, and going in it only closes once you are past its arc.
    const start = out ? W(0.26, eyeY, HD - 1.0) : W(0.02, eyeY, HD + 0.9);
    const near = out ? W(0.16, eyeY - 0.01, HD - 0.45) : W(0.04, eyeY - 0.01, HD + 0.42);
    const thru = W(0.08, eyeY - 0.025, HD + s * 0.08);
    const end = out ? W(0.02, eyeY - 0.005, HD + 1.0) : W(0.12, eyeY - 0.005, HD - 1.0);
    const endFwd = out ? W(0, eyeY, HD + 1.7) : W(0.15, eyeY, HD - 1.65);
    const T0 = 0.7; // reaching the latch
    gameWait(T0 - 0.12).then(() => { st.doorOpen = true; this.audio.door(true); });
    this.sfxAt(T0 - 0.2, 'cloth', { gain: 0.14 });
    for (const t of [T0 + 0.35, T0 + 0.82, T0 + 1.3, T0 + 1.78]) if (!TIMING.fast) gameWait(t).then(() => this.audio.footstep('wood', 0.75));
    const shut = out ? T0 + 1.35 : T0 + 1.75; // a backward reach of the hand, the eyes stay ahead
    gameWait(shut).then(() => { st.doorOpen = false; this.sfxAt(0.05, 'cloth', { gain: 0.12 }); if (!TIMING.fast) gameWait(0.34).then(() => this.audio.door(false)); });
    await this.cameraPath([
      this.eyeKey(0),
      { t: T0, p: start, L: look(HD + s * 0.4, 0.15, FY + 1.2) }, // eyes on the latch
      { t: T0 + 0.5, p: near, L: look(HD + s * 2.5, 0.05, FY + 1.42) },
      { t: T0 + 1.0, p: thru, L: look(HD + s * 4, 0, FY + 1.5) },
      { t: T0 + 1.55, p: end, L: look(HD + s * 5, 0.05, FY + 1.52) },
      { t: T0 + 2.25, p: endFwd, L: look(HD + s * 6, 0.1, FY + 1.55) },
    ]);
    if (TIMING.fast) st.doorOpen = false;
    st.doorOpen = false;
    const dir = W(0, 0, s).sub(W(0, 0, 0));
    pl.teleport(endFwd.x, endFwd.z, Math.atan2(-dir.x, -dir.z), POI.cabin.floorY);
    this.camPose = null;
    pl.moveEnabled = true;
    this.state = 'play';
    this.moving = false;
  }

  // ------------------------------------------------------------ video recording (debug rec=fps&recfor=s)
  // Game time steps exactly 1/fps per rendered frame; after each frame the loop pauses while Electron grabs it
  // (rec:frame, into $LQ_REC_DIR). Every sound and voice line is logged with its time ([REC] lines in the capture log),
  // so scripts/dev/video.mjs can mix the soundtrack the muted capture couldn't play.
  startRec(fps = 30, seconds = 30) {
    if (!window.lqNative || !window.lqNative.recFrame) { console.warn('[REC] no recorder in this build'); return; }
    TIMING.rec = { fps, ms: gameNow(), t: this.clock.elapsedTime, n: 0, total: Math.round(fps * seconds) };
    TIMING.recHook = (e) => this.recEvent(e);
    log('REC', `start ${fps} fps ${seconds} s`);
  }
  recEvent(e) { if (TIMING.rec) log('REC', JSON.stringify({ t: +((TIMING.rec.n) / TIMING.rec.fps).toFixed(3), ...e })); }
  recFrame() {
    const R = TIMING.rec;
    this.renderer.r.setAnimationLoop(null);
    window.lqNative.recFrame(R.n).then(() => {
      R.n++;
      if (R.n >= R.total) { log('REC', `done ${R.n} frames`); TIMING.rec = null; console.warn('[REC] DONE'); }
      this.renderer.r.setAnimationLoop(this.tick);
    });
  }

  // ------------------------------------------------------------ fades
  fadeTo(target, time) {
    const ep = currentEpoch();
    return new Promise((done) => {
      const resolve = () => { if (ep === currentEpoch()) done(); }; // a fade from the old game doesn't resume its sequence
      const u = this.renderer.post.uFade;
      const from = u.value;
      const t0 = gameNow(); // (game time: a video recording steps it frame by frame, the Esc menu holds it)
      const step = () => {
        const k = Math.min(1, (gameNow() - t0) / 1000 / Math.max(0.01, time * TIMING.scale));
        u.value = from + (target - from) * k;
        if (k < 1) requestAnimationFrame(step); else resolve();
      };
      step();
    });
  }
  fadeIn(t = 2) { return this.fadeTo(0, t); }
  fadeOut(t = 2) { return this.fadeTo(1, t); }

  // ------------------------------------------------------------ input
  setupInput() {
    this.canvas.addEventListener('click', () => {
      if (this.state === 'play' && !this.ui.modal) this.player.lock();
    });
    // Losing the mouse during play (alt-tab, the OS taking it) opens the pause menu. Not when the game itself let go of
    // it, or while a grab it asked for is still pending: closing the menu with Esc re-requests the lock, and the
    // 'unlocked' event of the menu opening could arrive after that and pop the menu straight back up.
    document.addEventListener('pointerlockchange', () => {
      const pl = this.player, now = performance.now();
      if (document.pointerLockElement) return;
      if (now - (pl.unlockT || 0) < 600 || now - (pl.lockT || 0) < 900) return;
      if (this.state === 'play' && !this.ui.modal && !this.ui.mapOpen && !this.ui.journalOpen && !this.viewer) {
        setTimeout(() => { if (!document.pointerLockElement && this.state === 'play' && performance.now() - (pl.lockT || 0) > 900) this.pauseMenu(); }, 60);
      }
    });
    document.addEventListener('pointerlockerror', () => { if (this.state === 'play' && !this.ui.modal) this.ui.toast('Click to look around'); });
    // Electron re-sends Esc from the main process as a user gesture (see electron/main.cjs): dispatch it like a real key
    // press, from the focused element so capture listeners (notes) can still stop it before it reaches the game.
    window.__lqEsc = (repeat) => {
      const t = document.activeElement && document.activeElement !== document.body ? document.activeElement : document.body;
      t.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, repeat, bubbles: true, cancelable: true }));
    };
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.code === 'Escape' && performance.now() - (this.escT || 0) < 250) return; // one press, one action
      if (e.code === 'Escape') this.escT = performance.now();
      if (e.code === 'Escape' && !this.ui.layers.pause.classList.contains('hidden') && (this.state === 'paused' || this.state === 'title')) {
        // Esc steps back out of a sub-panel (settings, saves) first, then closes the pause menu
        if (this.ui.panelBack) { this.ui.sound?.click(); this.ui.panelBack(); return; }
        if (this.state === 'paused') this.resume();
        return;
      }
      if (this.state === 'paused' && e.code === 'Escape') { this.resume(); return; }
      if (e.code === 'Escape' && (this.state === 'cutscene' || this.state === 'sleep') && !this.ui.modal) { this.pauseMenu(); return; }
      if (this.state !== 'play' || this.ui.modal) return;
      if (e.code === 'Escape') {
        if (this.viewer) { this.endViewer(); return; }
        if (this.ui.mapOpen) { this.ui.toggleMap(false); this.player.lock(); return; }
        if (this.ui.journalOpen) { this.ui.showJournal(false, this.story); this.player.lock(); return; }
        this.pauseMenu();
        return;
      }
      if (e.code === 'F8') { this.markMoment(); return; }
      if (is(e, 'interact')) {
        if (this.viewer) { this.endViewer(); return; }
        if (this.player.seat) { this.standUp(); return; }
        const t = this.target;
        if (t) log('ACT', `E on ${t.it.id}${t.prompt?.disabled ? ' (disabled)' : t.prompt?.hold ? ' (hold)' : ''}`, t.prompt?.label || t.it.label);
        else log('ACT', 'E pressed with nothing targeted');
        if (t && !t.prompt?.hold && !t.prompt?.disabled && t.hasE) {
          if (t.it.onUse) t.it.onUse(this, t.it);
          else this.story.onInteract(t.it.id);
        }
      }
      if (is(e, 'report')) {
        if (this.target && this.target.canReport) { log('ACT', 'R report on ' + this.target.it.id); this.story.onReport(this.target.it.id); }
        else if (!this.story.reportAnimal()) log('ACT', 'R pressed with nothing reportable' + (this.target ? ' (target ' + this.target.it.id + ')' : ''));
      }
      if (is(e, 'flashlight')) { if (this.player.hasFlashlight) { this.player.setFlashlight(!this.player.flashOn); this.audio.play('flashlight', { gain: 0.5 }); } }
      if (is(e, 'map')) {
        if (!this.ui.hasMap) { this.ui.toast('I don\'t have a map yet'); return; }
        this.ui.toggleMap(!this.ui.mapOpen);
        if (this.ui.journalOpen) this.ui.showJournal(false, this.story);
        this.audio.play('map', { gain: 0.35 });
      }
      if (is(e, 'journal') || e.code === 'Tab') {
        e.preventDefault();
        const on = !this.ui.journalOpen;
        this.ui.showJournal(on, this.story);
        if (on) { this.ui.toggleMap(false); this.player.unlock(); } else this.player.lock();
        this.ui.showObjective(null, true);
      }
    });
  }

  setInteractEnabled(id, on) {
    for (const it of this.world.interactables) if (it.id === id) it.enabled = on;
  }

  isIndoors() { return this.indoor > 0.5; }

  playIntro() { return playIntro(this); }

  useViewer() {
    const o = POI.overlook;
    this.viewer = { t: 0 };
    this.player.moveEnabled = false;
    this.player.lookTarget = new THREE.Vector3(POI.steeple.x, -2, POI.steeple.z);
    this.ui.toast(`${kb('interact')} step away`);
    setTimeout(() => { if (this.viewer) this.player.lookTarget = null; }, 1600);
    void o;
  }
  endViewer() {
    this.viewer = null;
    this.player.zoom = 0;
    this.player.moveEnabled = true;
    this.player.lookTarget = null;
  }

  // ------------------------------------------------------------ interaction picking
  pickInteractable() {
    const cam = this.camera.position;
    const fwd = this.player.forward(new THREE.Vector3());
    let best = null, bestScore = 1e9;
    const d = new THREE.Vector3();
    for (const it of this.world.interactables) {
      if (!it.enabled) continue;
      // big things (doors) take a wider aim: `size` widens the cone, `points` adds extra spots to aim at
      const size = it.size || 0;
      for (const p of it.points ? it.points() : [it.pos]) {
        d.copy(p).sub(cam);
        const dist = d.length();
        if (dist > it.radius + 0.6 + size) continue;
        const along = d.dot(fwd);
        if (along < 0.2) continue;
        const perp = Math.sqrt(Math.max(0, dist * dist - along * along));
        if (perp > 0.35 + size + dist * 0.18) continue;
        const score = Math.max(0, perp - size * 0.8) + dist * 0.15;
        if (score < bestScore) { bestScore = score; best = it; }
      }
    }
    if (!best) return null;
    const prompt = best.labelFn ? { label: best.labelFn(this) } : this.story.prompt(best.id);
    const canReport = best.report && this.story.hasReport(best.id);
    const hasE = !best.report || best.alsoE || best.id === 'truck';
    return { it: best, prompt, canReport, hasE };
  }

  // ------------------------------------------------------------ main loop
  loop() {
    const rawDt = this.clock.getDelta(); // the real frame time, for the hitch log (the simulation clamps it)
    const R = TIMING.rec;
    if (R) { R.ms += 1000 / R.fps; R.t += 1 / R.fps; }
    const dt = R ? 1 / R.fps : Math.min(0.05, rawDt);
    const t = R ? R.t : this.clock.elapsedTime;
    ATMOS.uTime.value = t;
    const pl = this.player;

    for (const a of this.world.anims) a(dt, this);
    if (this.state === 'title') {
      this.titleT += dt;
      this.titleCam(this.titleT);
    } else if (this.state === 'intro') {
      if (this.cineUpdate) this.cineUpdate(dt);
    } else {
      if (this.state === 'play') this.playtime += dt;
      pl.update(this.state === 'play' ? dt : 0);
      if (pl.flashOn) { // day 5 in the mine the flashlight is failing: it dips, and once it dies outright (Story.mineDark)
        let f = 1;
        if (this.flashDead) f = 0;
        else if (this.flashStutter > 0) { this.flashStutter -= dt; f = Math.random() < 0.45 ? 0.05 : 0.6 + Math.random() * 0.4; }
        else if (this.story.s.day === 5 && this.time.mine > 0.2) { this.flickT = (this.flickT || 0) - dt; if (this.flickT < 0) { this.flickT = 2 + Math.random() * 6; this.flickN = 0.12 + Math.random() * 0.25; } if (this.flickN > 0) { this.flickN -= dt; f = 0.25 + Math.random() * 0.5; } }
        pl.flashlight.intensity = 44 * f;
      }
      if (this.state !== 'paused') for (const tk of this.tickers.slice()) tk(dt);
      if (this.camPose) { this.camera.position.copy(this.camPose.p); this.camera.quaternion.copy(this.camPose.q); }
      this.body.update(dt, pl, this);
      if (this.viewer) { pl.zoom = Math.min(1, pl.zoom + dt * 1.5); this.ui.setGlasses(0); }
      else { // field glasses (they came with the flashlight): hold to look, the view narrows to two circles
        const want = this.state === 'play' && !this.ui.modal && !this.ui.mapOpen && !this.ui.journalOpen && this.story.s.inv.flashlight && down(pl.keys, 'glasses') ? 1 : 0;
        if (want && !this.glassesOn) { this.glassesOn = true; this.audio.play('cloth', { gain: 0.25 }); log('ACT', 'field glasses up'); }
        if (!want) this.glassesOn = false;
        pl.zoom += (want * 0.82 - pl.zoom) * Math.min(1, dt * 7);
        if (pl.zoom < 0.002) pl.zoom = 0;
        this.ui.setGlasses(pl.zoom / 0.82);
      }
      // interaction
      if (this.state === 'play' && !this.ui.modal) {
        this.target = pl.seat ? null : this.pickInteractable();
        const items = [];
        if (pl.seat) items.push({ key: kn('interact'), label: 'Stand up' });
        let reportable = false;
        if (this.target) {
          const { it, prompt, canReport, hasE } = this.target;
          if (hasE) items.push({ key: kn('interact'), label: prompt?.label || it.label, hold: prompt?.hold, disabled: prompt?.disabled });
          if (canReport) { items.push({ key: kn('report'), label: 'Radio June about this', radio: true }); reportable = true; if (!this.story.s.seenR.includes(it.id)) this.story.s.seenR.push(it.id); }
        }
        if (!pl.seat && !reportable) { // an animal in view can be called in even with something else under the crosshair
          const kind = this.story.animalInView();
          if (kind) { items.push({ key: kn('report'), label: 'Radio June: a ' + ANIMAL_NAMES[kind], radio: true }); reportable = true; }
        }
        if (reportable && !this.story.s.flags.hintR) { this.story.s.flags.hintR = true; this.ui.toast(`${kb('report')} tells June about what you're looking at`); }
        this.ui.setPrompt(items.length ? items : null);
        // hold to repair
        const hold = this.target?.prompt?.hold;
        if (hold && down(pl.keys, 'interact') && !this.target.prompt.disabled) {
          this.holdT += dt;
          const hs = this.target.it.holdSound; // per-interactable hold sound (axe strikes, sizzle), else the repair ratchet
          if (hs) { const ev = hs.every; if (hs.name && (Math.floor(this.holdT / ev) !== Math.floor((this.holdT - dt) / ev) || this.holdT === dt)) this.audio.play(hs.name, { gain: hs.gain, rate: 0.92 + Math.random() * 0.16 }); } // name null: the interactable animates its own sounds
          else if ((this.toolT = (this.holdT === dt ? 0.05 : (this.toolT ?? 0) - dt)) <= 0) { // tinkering in the cabinet: an uneven rhythm of small tool-on-metal sounds
            this.audio.play(Math.random() < 0.55 ? 'repair_clank' : 'repair_tink', { gain: 0.16 + Math.random() * 0.12, rate: 0.9 + Math.random() * 0.2, pan: (Math.random() - 0.5) * 0.3, send: 0.25 });
            this.toolT = 0.22 + Math.random() * 0.5;
          }
          this.ui.setHold(this.holdT / hold);
          if (this.holdT >= hold) { this.holdT = 0; this.ui.setHold(0); log('ACT', 'hold complete on ' + this.target.it.id); if (this.target.it.onUse) this.target.it.onUse(this, this.target.it); else this.story.onInteract(this.target.it.id); }
        } else if (this.holdT > 0) { this.holdT = 0; this.ui.setHold(0); }
      } else this.ui.setPrompt(null);
      this.story.update(dt);
      this.updateCheckpoint(dt);
      this.ui.tick(dt);
      this.ui.setEdge(pl.nearEdge && this.state === 'play');
      const heading = -pl.yaw;
      const target = this.story.objectiveTarget();
      this.ui.updateCompass(heading, pl.pos.x, pl.pos.z, target, this.settings.marker && this.settings.navigation !== 'explorer');
      this.ui.updateClock(this.time.hour, /^rest/.test(this.story.s.objective || '') && this.state === 'play');
      this.ui.drawMapOverlay(pl.pos.x, pl.pos.z, heading, target, this.story.s.relays, this.story.s);
    }

    const camPos = this.camera.position;
    // indoor detection
    const cf = POI.cabin.frame;
    let indoor = 0;
    if (cf) {
      const dx = camPos.x - cf.x, dz = camPos.z - cf.z;
      const lx = dx * Math.cos(cf.rot) - dz * Math.sin(cf.rot), lz = dx * Math.sin(cf.rot) + dz * Math.cos(cf.rot);
      if (Math.abs(lx) < 3.4 && Math.abs(lz) < 4.4 && camPos.y < POI.cabin.floorY + 3.2) indoor = 1;
    }
    const dh = POI.damHouse;
    if (Math.hypot(camPos.x - dh.x, camPos.z - dh.z) < 2.3 && camPos.y < heightAt(dh.x, dh.z) + 3.5) indoor = 1;
    const inMine = insideMine(camPos.x, camPos.z) ? 1 : 0;
    const mineDepth = inMine ? Math.min(1, (MINE.mouth.z - camPos.z) / 8) : 0;
    this.indoor = indoor;
    this.time.indoor += (Math.max(indoor, mineDepth) - this.time.indoor) * Math.min(1, dt * 2);
    this.time.mine = mineDepth;
    this.time.update(this.state === 'title' ? 0 : dt, camPos);
    ATMOS.uMistBase.value = heightAt(camPos.x, camPos.z) - 0.6; // ground mist hugs the ground around you

    this.updateLights(t);
    this.veg.update(camPos);
    PUSHER.value.set(pl.pos.x, pl.pos.z, 1.1, this.state === 'play' ? 1 : 0);
    if (this.state === 'play') this.wildlife.update(dt, this);
    this.grass.update(camPos, pl.pos);
    this.sky.mesh.position.copy(camPos);
    this.water.updateReflection(this.renderer.r, this.scene, this.camera, this.reflHide ||= [this.water.group, this.water.dressing, this.grass.group, this.fx.group]);
    const daylight = this.time.daylight;
    this.fx.update(t, camPos, { rainAmt: this.time.w.rain * (1 - Math.max(indoor, inMine)), daylight, night: ATMOS.uNight.value, light: this.time.sun, wind: this.time.w.wind, canopy: Math.max(indoor, THREE.MathUtils.smoothstep(densityAt(camPos.x, camPos.z), 0.35, 0.75)), dark: inMine ? 1 : 0 });
    ATMOS.uWet.value = this.time.w.rain;

    // audio ambience
    if (this.audio.ready) {
      const ld = waterShapeD(LAKE, camPos.x, camPos.z);
      this.updateSoundPlaces(dt, camPos);
      this.audio.update(dt, {
        ...this.soundPlaces,
        wind: this.time.w.wind, daylight, night: ATMOS.uNight.value, rain: this.time.w.rain,
        creek: THREE.MathUtils.smoothstep(45, 6, creekAt(camPos.x, camPos.z)),
        lake: THREE.MathUtils.smoothstep(1.5, 1.02, ld) * (ld > 0.95 ? 1 : 0.4),
        forest: densityAt(camPos.x, camPos.z), indoor, mine: mineDepth, hour: this.time.hour,
      });
    }
    this.tshadow.update(ATMOS.uLightDir.value);
    // the flashlight's beam shows in the air: faintly on a clear night, plainly in fog, rain and the dusty mine
    const tw = this.time.w;
    this.renderer.spot = { light: pl.flashlight, density: 0.00007 * Math.max(0, tw.vol - 0.6 + tw.rain * 0.8) * (1 - this.time.indoor * 0.5) + mineDepth * 0.00012 };
    this.renderer.render(this.scene, this.camera, this.time.sun);
    if (this.diag) this.diagnostics(rawDt);
  }

  // Where the placed sounds are, left/right of the camera: the lake (the water around you, weighted by nearness),
  // the creek, the hum of the nearest working relay and the campfire. Pan -1 = left, 1 = right.
  updateSoundPlaces(dt, cam) {
    const sp = this.soundPlaces ||= { lakePan: 0, creekPan: 0, hum: 0, humPan: 0, firePan: 0 };
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion); right.y = 0; right.normalize();
    const panTo = (dx, dz, spread = 0.85) => { const l = Math.hypot(dx, dz); return l < 1e-3 ? 0 : ((dx * right.x + dz * right.z) / l) * spread; };
    if ((this.placeT = (this.placeT || 0) - dt) <= 0) { // the water survey is the costly part: 5 times a second
      this.placeT = 0.2;
      let wx = 0, wz = 0, wt = 0, cx = 0, cz = 0, ct = 0;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2, ux = Math.sin(a), uz = Math.cos(a);
        for (const d of [5, 12, 24, 45, 80]) {
          const x = cam.x + ux * d, z = cam.z + uz * d;
          if (waterShapeD(LAKE, x, z) < 1) { wx += ux / d; wz += uz / d; wt += 1 / d; }
          if (creekAt(x, z) < 4) { cx += ux / d; cz += uz / d; ct += 1 / d; }
        }
      }
      // the more one-sided the water, the harder the pan; standing on a spit with water all round it stays centred
      this.lakeDir = wt ? { x: wx / wt, z: wz / wt } : null;
      this.creekDir = ct ? { x: cx / ct, z: cz / ct } : null;
    }
    const dirPan = (d) => (d ? panTo(d.x, d.z) * Math.min(1, Math.hypot(d.x, d.z) * 1.6) : 0);
    sp.lakePan = dirPan(this.lakeDir);
    sp.creekPan = dirPan(this.creekDir);
    // nearest repaired relay hums
    let best = 1e9, bp = null;
    for (const k of ['A', 'B', 'C', 'D']) {
      if (!this.story.s.relays[k] || this.story.s.flags.networkOff) continue; // shut down at dawn on day 5: silent
      const P = POI[k === 'D' ? 'damHouse' : 'repeater' + k], r = P && P.relay;
      if (!r) continue;
      const d = Math.hypot(r.x - cam.x, r.z - cam.z);
      if (d < best) { best = d; bp = r; }
    }
    sp.hum = bp ? 1 - THREE.MathUtils.smoothstep(best, 1.5, 22) : 0;
    sp.humPan = bp ? panTo(bp.x - cam.x, bp.z - cam.z) * Math.min(1, best / 2) : 0;
    const F = POI.firering;
    sp.firePan = F ? panTo(F.x - cam.x, F.z - cam.z) * Math.min(1, Math.hypot(F.x - cam.x, F.z - cam.z) / 2) : 0;
  }

  // ------------------------------------------------------------ session log: periodic samples + anomaly checks
  diagnostics(dt) {
    const D = this.diag, pl = this.player, s = this.story;
    D.frames++;
    const ms = dt * 1000;
    if (ms > D.worst) D.worst = ms;
    if (ms >= 49) D.long++;
    if (this.state !== D.lastState) { log('STATE', `${D.lastState || '-'} -> ${this.state}`); D.lastState = this.state; }
    const anom = (key, msg, data, every = 20) => { const now = performance.now(); if ((D.anomT[key] || 0) > now) return; D.anomT[key] = now + every * 1000; log('ANOM', msg, data); };
    const p = pl.pos;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) anom('nan', 'player position is not a number', { x: p.x, y: p.y, z: p.z });
    if (this.state === 'play' || this.state === 'sleep') {
      D.posT += dt;
      if (D.posT >= 5) {
        D.posT = 0;
        log('POS', `${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.z.toFixed(1)}`, { yaw: +(pl.yaw % 6.283).toFixed(2), in: this.indoor > 0.5 ? 1 : 0, w: this.time.weatherName, obj: s.s.objective, flash: pl.flashOn ? 1 : 0, seat: pl.seat ? 1 : 0, busy: (s.busy ? 'S' : '') + (this.dlg.busy ? 'D' : '') });
      }
      const ground = heightAt(p.x, p.z);
      if (p.y < ground - 2.5 && !insideMine(p.x, p.z, 1)) anom('under', 'player is below the terrain', { x: p.x, y: p.y, z: p.z, ground });
      if (Math.hypot(p.x, p.z * 1.08) > 640) anom('far', 'player is outside the play area', { x: p.x, z: p.z });
      // stuck: pressing a move key for 4 s without getting anywhere
      const k = pl.keys || {};
      const pushing = this.state === 'play' && pl.moveEnabled && !pl.seat && !this.ui.modal && (down(k, 'forward') || down(k, 'back') || down(k, 'left') || down(k, 'right'));
      if (pushing) {
        if (!D.lastPos) D.lastPos = p.clone();
        D.stuckT += dt;
        if (D.stuckT > 4) { if (p.distanceTo(D.lastPos) < 0.3) anom('stuck', 'player pushing a move key for 4 s without moving', { x: p.x, y: p.y, z: p.z, yaw: pl.yaw }); D.stuckT = 0; D.lastPos.copy(p); }
      } else { D.stuckT = 0; D.lastPos = null; }
    }
    D.busyT = s.busy ? D.busyT + dt : 0;
    if (D.busyT > 120) { anom('busy', 'story sequence has been running for 2 min', { phase: s.s.phase, dlg: this.dlg.busy }, 120); D.busyT = 0; }
    D.dlgT = this.dlg.busy ? D.dlgT + dt : 0;
    if (D.dlgT > 180) { anom('dlg', 'dialogue has been playing for 3 min', { queue: this.dlg.queue.length }, 180); D.dlgT = 0; }
    if (ms > 250 && this.state !== 'paused' && document.hasFocus()) anom('hitch', `frame hitch ${ms.toFixed(0)} ms`, { state: this.state, in: this.indoor > 0.5 ? 1 : 0 }, 2);
    D.perfT += dt;
    if (D.perfT >= 15) {
      const mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
      log('PERF', `fps ${(D.frames / D.perfT).toFixed(1)} worst ${D.worst.toFixed(0)}ms slow ${D.long}`, { calls: this.renderer.stats.calls, tris: this.renderer.stats.tris, heapMB: mem, animals: this.wildlife.animals.length });
      D.perfT = 0; D.frames = 0; D.worst = 0; D.long = 0;
    }
  }

  // F8: the player marks a moment ("something's wrong here"): logged with context and a screenshot beside the log
  async markMoment() {
    const s = this.story.s, p = this.player.pos;
    log('MARK', 'player marked this moment (F8)', { x: p.x, y: p.y, z: p.z, yaw: this.player.yaw, pitch: this.player.pitch, objective: s.objective, target: this.target ? this.target.it.id : null, flags: Object.keys(s.flags).join(','), notes: s.notes.length });
    let shot = null;
    try { if (window.lqNative && window.lqNative.logShot) shot = await window.lqNative.logShot('mark' + Math.round(performance.now() / 1000)); } catch (e) { console.error(e); }
    if (shot) log('MARK', 'screenshot ' + shot);
    flush();
    this.ui.toast('Moment marked in the log  ·  thanks');
  }

  updateLights(t) {
    const h = this.time.hour;
    const night = ATMOS.uNight.value;
    const day = this.story.s.day;
    for (const L of this.world.lights) {
      if (L.kind === 'cabin') {
        const on = (h > 19.3 || h < 6.6) || (day === 5 && this.story.s.phase !== 'dawn');
        L.light.intensity = on ? L.base : 0;
        L.shade.material.color.setRGB(on ? 2.4 : 0.3, on ? 1.6 : 0.25, on ? 0.8 : 0.2);
      } else if (L.kind === 'cabinGlow') {
        const on = (h > 19.3 || h < 6.6) || day === 5;
        const k = on ? 0.9 + Math.sin(t * 3) * 0.02 : 0.0;
        L.mat.color.setRGB(1.6 * k, 0.95 * k, 0.45 * k);
      } else if (L.kind === 'tower') {
        const lit = this.world.towerLight && this.story.s.phase === 'dawn'; // the dark ending: still burning in the morning
        const on = this.world.towerLight && (night > 0.2 || lit);
        const k = on ? Math.max(night, lit ? 0.55 : 0) : 0;
        L.mat.color.setRGB(2.2 * k, 1.4 * k, 0.6 * k);
        L.sprite.material.color.setRGB(0.9 * k, 0.6 * k, 0.25 * k);
      } else if (L.kind === 'lantern_june' || L.kind === 'lantern_den') {
        const on = this.world.lanternsOn;
        const fl = 0.85 + Math.sin(t * 13 + L.base) * 0.06 + Math.sin(t * 31) * 0.04;
        L.light.intensity = on ? L.base * fl : 0;
        L.glass.material.color.setRGB(on ? 3 * fl : 0.05, on ? 1.8 * fl : 0.05, on ? 0.7 : 0.05);
      }
    }
    // relay beacons blink at night once repaired
    for (const k of ['A', 'B', 'C', 'D']) {
      const b = this.world.dynamic['beacon_' + k];
      if (!b) continue;
      const on = this.story.s.relays[k] && !this.story.s.flags.networkOff && night > 0.3 && Math.sin(t * 2.2 + k.charCodeAt(0)) > 0.6;
      b.material.color.setRGB(on ? 6 : 0.15, on ? 0.3 : 0.02, on ? 0.2 : 0.02);
    }
  }

  // ------------------------------------------------------------ silent audio test (#audiotest): measures bus levels
  async audioTest() {
    this.ui.hideLoading();
    const log = (...a) => console.warn('[AUDIO]', ...a);
    const sample = async (label, secs = 4) => { let peak = { music: -200, amb: -200, voice: -200, sfx: -200 }; for (let i = 0; i < secs * 10; i++) { await wait(0.1); const l = this.audio.levels(); for (const k in peak) peak[k] = Math.max(peak[k], l[k]); } log(label, JSON.stringify(peak)); return peak; };
    this.showTitle();
    await wait(1);
    log('context state', this.audio.ctx && this.audio.ctx.state);
    const t = await sample('title (music + dusk ambience)', 6);
    this.music.play('cassette', { radio: true });
    const c = await sample('cassette', 4);
    this.music.stop(0.2);
    await this.dlg.voices.ready;
    const keys = Object.keys(this.dlg.voices.index || {});
    log('voice clips indexed', keys.length);
    let v = { voice: -200 };
    if (keys.length) { const [who, ...rest] = keys[0].split('|'); const p = this.dlg.voices.get(who, rest.join('|')); const buf = await p; if (buf) { this.dlg.voices.play(buf, 'radio'); v = await sample('voice clip (radio chain) ' + buf.duration.toFixed(1) + 's', 3); } }
    this.audio.footstep('wood', 1); this.audio.door(true); this.audio.squelch(true);
    const f = await sample('foley', 1);
    // every recorded sound: one-shots decoded, each bed and cue produces signal
    const A = this.audio;
    await A.loaded;
    const idx = Object.entries(A.index);
    const shots = idx.filter(([n, i]) => !i.loop && !/^(music|cue)_/.test(n));
    const missing = shots.flatMap(([, i]) => i.files.filter((fl) => !(A.buffers.get(fl) instanceof AudioBuffer)));
    log('sfx indexed', idx.length, 'one-shot files decoded', shots.reduce((a, [, i]) => a + i.files.length, 0) - missing.length, 'missing', JSON.stringify(missing));
    const silentBeds = [];
    for (const [name, bed] of Object.entries(A.beds)) {
      bed.set(0.5, 0.05); bed.tick(0);
      let peak = -200;
      for (let i = 0; i < 30 && peak < -70; i++) { await wait(0.1); const l = A.levels(); peak = Math.max(l.amb, l.voice, l.music); }
      if (peak < -70) silentBeds.push(name);
      bed.set(0, 0.05); await wait(0.25); bed.release();
    }
    log('beds', Object.keys(A.beds).length, 'silent', JSON.stringify(silentBeds));
    const silentCues = [];
    for (const n of ['warm', 'gentle', 'uneasy', 'dark', 'ending', 'sting']) {
      A.cue(n);
      let peak = -200;
      for (let i = 0; i < 30 && peak < -60; i++) { await wait(0.1); peak = Math.max(peak, A.levels().music); }
      if (peak < -60) silentCues.push(n);
      A.stopMusic(); await wait(0.4);
    }
    log('cues silent', JSON.stringify(silentCues));
    const ok = t.music > -60 && t.amb > -70 && c.music > -60 && f.sfx > -60 && (!keys.length || v.voice > -60) && !missing.length && !silentBeds.length && !silentCues.length && shots.length > 40;
    console.warn('[AUDIO] DONE', ok ? 'all buses produce sound' : 'SILENT BUS DETECTED');
  }

  // ------------------------------------------------------------ debug capture
  startDebug() {
    const H = this.hash;
    this.ui.hideLoading();
    this.state = 'play';
    this.story.s.inv = { radio: true, map: true, flashlight: true };
    if (H.day) { this.story.s.day = +H.day; }
    this.story.applyEnvironment();
    this.time.plot = null;
    this.time.hour = parseFloat(H.h || '15');
    this.time.paused = !!H.freeze;
    this.time.setWeather(H.w || 'clear', true);
    const x = parseFloat(H.x || POI.cabin.spawn.x), z = parseFloat(H.z || POI.cabin.spawn.z);
    if (H.cab) { const cf = POI.cabin.frame; const p = cf.toWorld(parseFloat(H.lx || 0), 0, parseFloat(H.lz || 0)); this.player.teleport(p.x, p.z, cf.rot + parseFloat(H.yaw || 0)); }
    else if (H.poi && POI[H.poi]) this.player.teleport(POI[H.poi].x + parseFloat(H.ox || 0), POI[H.poi].z + parseFloat(H.oz || 0), parseFloat(H.yaw || 0));
    else this.player.teleport(x, z, parseFloat(H.yaw || 0));
    this.player.pitch = parseFloat(H.pitch || 0);
    if (H.lookat && POI[H.lookat]) { const q = POI[H.lookat], p = this.player.pos; this.player.yaw = Math.atan2(-(q.x - p.x), -(q.z - p.z)) + parseFloat(H.yaw || 0); } // debug: face a POI (yaw = extra turn)
    if (H.near) { // debug: stand a few metres from the biggest rock / tree of a kind (near=rock|aspen|fir..) and look at it
      const m4 = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
      let best = null, bs = -1e9;
      this.veg.group.traverse((o) => {
        if (!o.isInstancedMesh || o.userData.sp !== H.near) return;
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, m4); m4.decompose(p, q, sc);
          const d = Math.hypot(p.x - this.player.pos.x, p.z - this.player.pos.z);
          const score = Math.min(sc.x, 2.2) * 30 - d;
          if (d < 80 && score > bs) { bs = score; best = { x: p.x, z: p.z, s: sc.x }; }
        }
      });
      if (best) {
        const dist = parseFloat(H.nd || 0) || best.s * 2.2 + 2.5, a = parseFloat(H.na) || 0;
        const cx = best.x + Math.sin(a) * dist, cz = best.z + Math.cos(a) * dist;
        this.player.teleport(cx, cz, Math.atan2(-(best.x - cx), -(best.z - cz)));
        this.player.pitch = parseFloat(H.pitch || -0.2);
      }
    }
    if (H.critters) { // debug: one of each animal in front of the camera
      const f = this.player.forward(new THREE.Vector3()); f.y = 0; f.normalize();
      const r = new THREE.Vector3(-f.z, 0, f.x), p0 = this.player.pos;
      for (const [kind, d, side] of [['porcupine', 4.2, -1.4], ['chipmunk', 3.6, 1.0], ['hare', 6.5, 1.6], ['deer', +(H.deerd || 16), -2]]) {
        this.wildlife.spawnAt(kind, p0.x + f.x * d + r.x * side, p0.z + f.z * d + r.z * side, Math.atan2(-f.x, -f.z) + 1.2 * side);
      }
      this.wildlife.flee = false;
      if (H.aimdeer) { const d = this.wildlife.animals.find((a) => a.kind === 'deer'); if (d) { const dx = d.pos.x - p0.x, dz = d.pos.z - p0.z; this.player.yaw = Math.atan2(-dx, -dz); this.player.pitch = Math.atan2(d.pos.y + 1.0 - (this.player.pos.y + 1.68), Math.hypot(dx, dz)); } }
    }
    if (H.bedpose) { // debug: the sleep sequence's camera poses (bedpose=sit|lie, lids=0..1, blur=0..1)
      const B = POI.cabin.bed;
      if (H.bedpose === 'sit') this.holdCamera(B.sit, this.poseQuat(B.sit, B.sitLook));
      else this.holdCamera(B.head, this.poseQuat(B.head, B.look, B.headDir));
      this.renderer.post.uLids.value = parseFloat(H.lids || 0);
      this.renderer.post.uBlur.value = parseFloat(H.blur || 0);
    }
    if (H.fly) this.player.pos.y += parseFloat(H.fly);
    if (H.ocam && H.lookat && POI[H.lookat]) { // debug: hold the camera at ocam=dx,dy,dz from the lookat POI (dy above its ground), looking at it
      const q = POI[H.lookat], [dx, dy, dz] = H.ocam.split(',').map(Number), gy = heightAt(q.x, q.z);
      const eye = new THREE.Vector3(q.x + dx, 0, q.z + dz), at = new THREE.Vector3(q.x + parseFloat(H.ax || 0), gy + parseFloat(H.ay || 0.8), q.z + parseFloat(H.az || 0));
      eye.y = Math.max(gy + dy, heightAt(eye.x, eye.z) + 1.2);
      this.holdCamera(eye, this.poseQuat(eye, at));
    }
    if (H.relaycam) { // debug: hold the camera in front of a relay cabinet (relaycam=A..D, rcam=lx,ly,lz in the relay's frame)
      const P = POI[H.relaycam === 'D' ? 'damHouse' : 'repeater' + H.relaycam], f = P && P.relayFrame;
      if (f) { const [a, b2, c2] = (H.rcam || '2.4,1.75,2.6').split(',').map(Number); const eye = f.toWorld(a, b2, c2), at = f.toWorld(1.6, 1.0, 0.3); this.holdCamera(eye, this.poseQuat(eye, at)); }
    }
    if (H.mcam) { // debug: camera in the mine's local frame (mcam=lx,ly,lz&mlook=lx,ly,lz; the mouth is 0,0,0, the den runs to -z)
      const M = MINE.mouth, fy = POI.mine.floor, L = (v) => { const [a, b2, c2] = v.split(',').map(Number); return new THREE.Vector3(M.x + a, fy + b2, M.z + c2); };
      const eye = L(H.mcam), at = L(H.mlook || '0,1,-46'); this.holdCamera(eye, this.poseQuat(eye, at));
    }
    if (H.nav) { this.settings.navigation = H.nav; this.applySettings(); }
    if (H.rstep) { const k = H.relaycam || 'A'; this.story.s.rsteps[k] = +H.rstep; this.story.applyEnvironment(); } // debug: a relay part-way through its repair
    if (H.dialtest) setTimeout(() => this.ui.tuneDial({ title: 'Relay A', sub: 'Tune the receiver to channel 3 — 146.52', min: 144, max: 148, start: +(H.dialtest > 1 ? H.dialtest : 146.31), target: 146.52, width: 0.12, tol: 0.012, unit: 'MHz', fmt: (v) => v.toFixed(2), ticks: 0.5, minor: 0.1 }), 600);
    if (H.bear) { const m = POI.mine; for (const [k, q] of Object.entries({ A: POI.repeaterA, B: POI.repeaterB, C: POI.repeaterC, D: POI.damHouse })) { const r = q.relay || q; this.story.s.bearings[k] = Math.round(((Math.atan2(m.x - r.x, -(m.z - r.z)) * 180) / Math.PI + 360) % 360); } } // debug: night-4 bearings drawn
    if (H.nbdemo) { // debug: a mid-game state for the notebook (day 4 morning)
      const s = this.story.s;
      Object.assign(s, { day: 4, phase: 'toD', objective: 'relayD', relays: { A: true, B: true, C: true, D: false }, lily: [1, 2, 3, 4], wildlife: ['deer', 'hare', 'chipmunk'], bestSkip: 6, bestFish: 14,
        reports: ['carved_tree', 'woodcamp', 'dock', 'campsite_tent', 'beaver'], seenR: ['carved_tree', 'woodcamp', 'dock', 'campsite_tent', 'beaver', 'yellow_boot', 'station_sign', 'burntruck'],
        requests: { 3: { id: 'beaver', done: true }, 4: { id: 'homestead', done: false } }, links: ['dock'] });
      Object.assign(s.flags, { cooked: true, weather: true, stowed: true, cabinMess: true, listened3: true, lilyMap: true });
      s.notes = ['assignment_note', 'corkboard', 'lily_map', 'weather_card', 'lily_drawing', 'june_letter', 'logbook', 'circled_map', 'book_birds'];
      s.inv = { radio: true, map: true, flashlight: true, crate: false };
    }
    if (H.summary) setTimeout(() => { Object.assign(this.story.s.flags, { ending: H.summary, leftTreasures: true, letterHome: true }); this.ui.summaryScreen(this.story.summary()); }, 600);
    if (H.chapters) setTimeout(() => this.ui.chaptersPanel(CHAPTERS, () => {}, () => this.ui.hidePanel()), 600);
    if (H.recap) setTimeout(() => this.ui.recap(notebookEntries(this.story.s).flatMap((e) => e.lines).slice(-3), 'Day Four · Fog'), 300);
    if (H.glasses) setTimeout(() => { this.player.keys[K.glasses] = true; }, 300); // debug: look through the field glasses
    if (H.settings) setTimeout(() => this.ui.settingsPanel(this.settings, (s2, k) => this.onSettingChange(s2, k), () => this.ui.hidePanel()), 500);
    if (H.controls) setTimeout(() => this.ui.controlsPanel(this.settings, (s2, k) => this.onSettingChange(s2, k), () => this.ui.hidePanel()), 500);
    if (H.sitdesk) this.world.interactables.find((i) => i.id === 'sit_desk').onUse(this);
    if (H.stove) this.world.dynamic.cabinState.stove = true;
    if (H.desklamp) this.world.dynamic.cabinState.deskLamp = true;
    if (H.intro) { this.music.play('intro'); setTimeout(() => this.playIntro(), 100); }
    if (H.raintest) { const L = this.fx.rain.near; L.mat.uniforms.uWidth.value = 0.3; L.mat.uniforms.uAlpha.value = 1; console.warn('[DBG] rain near visible', L.mesh.visible, 'count', L.mesh.geometry.instanceCount, 'in scene', !!L.mesh.parent, L.mesh.parent && L.mesh.parent.parent === this.scene); setTimeout(() => console.warn('[DBG] later visible', L.mesh.visible, 'amt', L.mat.uniforms.uAmt.value, 'time', L.mat.uniforms.uTime.value.toFixed(2)), 5000); }
    if (H.mess) { this.story.s.flags.cabinMess = true; this.story.s.day = 3; this.story.applyEnvironment(); }
    // side-content staging: side (Lily's map + 2 treasures, 2 animals logged), phase=<phase>, obj=<objective key>, journal
    if (H.side) { const s = this.story.s; s.flags.lilyMap = true; s.lily = [1, 3]; s.wildlife = ['deer', 'hare']; s.bestSkip = 5; s.notes.push('lily_map', 'assignment_note'); this.story.applyEnvironment(); }
    if (H.phase) { this.story.s.phase = H.phase; this.story.applyEnvironment(); }
    if (H.obj) this.story.setObjective(H.obj);
    if (H.crate) { this.story.s.day = 2; this.story.s.phase = 'supplies'; this.story.applyEnvironment(); }
    if (H.note) setTimeout(() => this.ui.showNote(this.notes[H.note]), 600); // debug: open a note full screen
    if (H.journal) setTimeout(() => this.ui.showJournal(true, this.story), 500);
    // animation staging for captures: holde (hold E on whatever is aimed at), passdoor=ms, sit=<seat id>&sitat=ms, sleep=ms, wake=ms
    if (H.holde) setTimeout(() => { this.player.keys[K.interact] = true; }, parseFloat(H.holde) || 0);
    if (H.walkfwd) setTimeout(() => { this.player.keys[K.forward] = true; if (H.walkfwd === 'run') this.player.keys[K.run] = true; }, 500); // debug: walk (or run) forward
    if (H.stovelit) this.world.dynamic.cabinState.stove = true;
    if (H.lamp) this.world.dynamic.cabinState.lamp = true;
    if (H.campfire) { const c = this.world.dynamic.campfire; c.lit = true; c.amt = 1; c.day = this.story.s.day; }
    if (H.passdoor) setTimeout(() => this.passDoor(), +H.passdoor);
    // June staging: june=sit|climb|edge (jk = how far up the shaft 0..1, js = climbing stroke), jcam=right,up,front
    // metres from her (in her own frame: front = the way she faces), looking at jlook=right,up,front (default her chest)
    if (H.june) {
      const J = this.world.dynamic.june;
      if (H.june === 'sit') J.show('sit'); else { J.show('haul'); J.haul({ climb: +(H.jk || 0.9), stroke: +(H.js || 0), out: H.june === 'out' ? +(H.jo || 1) : H.june === 'edge' ? 0.22 : 0 }); }
      // scam=dx,y,dz&slook=dx,y,dz: a camera in the shaft's frame (dx toward the far wall, y up from the floor)
      if (H.scam) {
        const m = POI.mine, P = (v) => { const [a, b2, f] = v.split(',').map(Number); return m.shaftPos.clone().addScaledVector(m.shaftX, a).add(new THREE.Vector3(0, b2, 0)).addScaledVector(m.shaftZ, f); };
        const eye = P(H.scam), at = P(H.slook || '-1,-1,0');
        this.holdCamera(eye, this.poseQuat(eye, at));
      } else if (H.jcam) {
        const r = J.rig.root, yaw = r.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw);
        const L = (v) => { const [a, b2, f] = v.split(',').map(Number); return new THREE.Vector3(r.position.x + c * a + s * f, r.position.y + (H.june === 'sit' ? 0.9 : 0) + b2, r.position.z - s * a + c * f); };
        const eye = L(H.jcam), at = L(H.jlook || (H.june === 'sit' ? '0,0.35,0.2' : '0,1.4,0'));
        this.holdCamera(eye, this.poseQuat(eye, at));
        this.player.teleport(eye.x, eye.z, 0);
      }
    }
    if (H.haul) setTimeout(() => { // debug: the haul up the shaft (snaps=... to watch it)
      const s = this.story.s, hp = POI.mine.haulPos; Object.assign(s, { day: 5, phase: 'haul' }); s.flags.ending = 'light'; s.flags.deckOff = true;
      // standing back from the collar facing the rope (as you would be when you use it), then the haul a moment later
      const m = POI.mine, at = m.shaftPos.clone().addScaledVector(m.shaftX, -2.9).addScaledVector(m.shaftZ, 0.9), rp = m.ropePos;
      this.player.teleport(at.x, at.z, Math.atan2(-(rp.x - at.x), -(rp.z - at.z)));
      setTimeout(() => {
        if (H.rec) this.startRec(+H.rec || 30, +(H.recfor || 30));
        this.story.run(() => this.story.haulUp());
      }, 600);
    }, +H.haul || 800);
    if (H.junehide) this.world.dynamic.june.show('hidden'); // report captures: the same camera without her
    if (H.nolegs) this.body.update = () => {};
    if (H.nowatch) document.head.insertAdjacentHTML('beforeend', '<style>#map .watch{display:none}</style>');
    if (H.perfprobe) import('./perfprobe.js').then((m) => m.runPerfProbe(this)); // debug: frame times round the cabin
    if (H.sit) setTimeout(() => { const it = this.world.interactables.find((i) => i.id === H.sit); if (it) it.onUse(this, it); }, +(H.sitat || 0));
    if (H.sleep) setTimeout(() => this.goToSleep(), +H.sleep);
    if (H.wake) setTimeout(() => this.wakeUp(), +H.wake);
    // snaps=ms,ms,..: screenshots at exact times after staging, saved beside the capture log as <log>-snap<ms>.png
    if (H.snaps && window.lqNative && window.lqNative.logShot) for (const ms of H.snaps.split(',')) setTimeout(() => window.lqNative.logShot('snap' + ms), +ms);
    this.player.enabled = true;
    if (H.flash) { this.player.hasFlashlight = true; this.player.setFlashlight(true); }
    this.ui.showHUD(!H.nohud);
    if (H.title) { this.ui.showHUD(false); this.showTitle(); }
    if (H.map) this.ui.toggleMap(true);
    if (H.say) { this.ui.showObjective('Restore Relay B on the north shore of Mirror Lake', true); this.ui.setDayLabel('Day Two · Mirror Lake'); this.ui.showObjective(null, true); this.ui.subtitle('J', 'June', "That's skip. Atmospheric skip — signals bouncing off the ionosphere. It happens in summer."); this.ui.choose(['It sounded close. Really close.', 'Okay. Weird, though.']); }
    if (H.hide) for (const n of H.hide.split(',')) this.scene.traverse((o) => { if (o.name === n) o.visible = false; });
    if (H.shot) { holdShot(this, +H.shot, parseFloat(H.st || '0')); this.ui.showHUD(false); }
    if (H.cam || H.lcam) { // free debug camera: cam=x,y,z&look=x,y,z[&fov=deg]; lcam/llook: the same in the cabin's local frame
      const cf = POI.cabin.frame, L = (s) => { const [a, b2, c2] = s.split(',').map(Number); return cf.toWorld(a, b2, c2); };
      const c = H.lcam ? L(H.lcam) : new THREE.Vector3(...H.cam.split(',').map(Number)), l = H.lcam ? L(H.llook || '0,1,0') : new THREE.Vector3(...(H.look || '0,0,0').split(',').map(Number));
      if (H.fov) { this.camera.fov = +H.fov; this.camera.updateProjectionMatrix(); }
      this.player.enabled = false; this.state = 'intro'; this.ui.showHUD(false);
      this.cineUpdate = () => { this.camera.position.copy(c); this.camera.lookAt(l); };
    }
    // debug probe: pick=x,y;x,y (pixels of a 1600x900 frame) → logs what each ray hits
    if (H.pick) setTimeout(() => {
      const rc = new THREE.Raycaster();
      for (const pt of H.pick.split(';')) {
        const [px, py] = pt.split(',').map(Number);
        rc.setFromCamera(new THREE.Vector2(px / 800 - 1, 1 - py / 450), this.camera);
        const hits = rc.intersectObjects(this.scene.children, true).filter((h) => h.object.visible && !h.object.isSprite && !h.object.isPoints && !h.object.isLine).slice(0, 4);
        console.warn('[PICK]', pt, hits.map((h) => { const chain = []; for (let o = h.object; o && o !== this.scene; o = o.parent) chain.push((o.name || o.type) + (o.isInstancedMesh ? '#' + h.instanceId : '')); return h.object.geometry.computeBoundingBox(), `${chain.join('<')} objpos=(${h.object.getWorldPosition(new THREE.Vector3()).toArray().map((v) => v.toFixed(1))}) size=(${h.object.geometry.boundingBox.getSize(new THREE.Vector3()).toArray().map((v) => v.toFixed(1))}) verts=${h.object.geometry.attributes.position.count} bb=[${h.object.geometry.boundingBox.min.toArray().map((v) => v.toFixed(0))}..${h.object.geometry.boundingBox.max.toArray().map((v) => v.toFixed(0))}] mat=${[].concat(h.object.material)[0].type}:${[].concat(h.object.material)[0].name || ''} col=${h.object.geometry.attributes.color && h.face ? [h.object.geometry.attributes.color.getX(h.face.a), h.object.geometry.attributes.color.getY(h.face.a), h.object.geometry.attributes.color.getZ(h.face.a)].map((v) => v.toFixed(2)) : '-'} d=${h.distance.toFixed(1)} @(${h.point.x.toFixed(1)},${h.point.y.toFixed(1)},${h.point.z.toFixed(1)}) geo=${h.object.geometry.type}`; }).join(' | ') || 'nothing');
      }
    }, 6000);
    if (H.lifestats) setTimeout(() => console.warn('[LIFE]', JSON.stringify(this.wildlife.stats())), 9000);
    window.__game = this;
    let n = 0; const t0 = performance.now() + 4000;
    const fps = () => { if (performance.now() < t0) return requestAnimationFrame(fps); n++; if (performance.now() - t0 < 5000) requestAnimationFrame(fps); else console.warn('[PERF] avg fps', (n / 5).toFixed(1), 'draw calls', this.renderer.stats.calls, 'tris', this.renderer.stats.tris); };
    requestAnimationFrame(fps);
  }
}

export function titleCamPath(t) {
  const a = Math.sin(t * 0.02) * 0.5;
  const cx = LAKE.x, cz = LAKE.z + 10, r = 40;
  return { x: cx + Math.sin(a) * r, y: LAKE.level + 7, z: cz + Math.cos(a) * r, lx: cx - 160 - Math.sin(a) * 120, ly: 60, lz: cz - 620 };
}

const game = new Game();
game.boot().catch((e) => {
  console.error(e);
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;color:#f4ead6;font:16px sans-serif;background:#0d0b10;z-index:99;padding:40px;text-align:center';
  d.textContent = 'Something went wrong while loading the basin: ' + (e && e.message ? e.message : e);
  document.body.appendChild(d);
});
