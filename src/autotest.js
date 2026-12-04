import * as THREE from 'three';
// Automated, silent playthrough of the whole story (open the game with #autotest).
// Drives the real interaction/story code at fast-forward speed and logs [TEST] lines.
import { TIMING, wait, setPaused } from './engine/timing.js';
import { POI, MINE } from './world/layout.js';
import { listSaves, writeSave, readSave } from './save.js';

export async function runAutotest(game) {
  TIMING.fast = true;
  TIMING.scale = 0.01;
  const S = game.story;
  let failures = 0;
  const log = (...a) => console.warn('[TEST]', ...a);
  const expect = (c, m) => { if (c) log('ok  ', m); else { failures++; console.warn('[TEST] FAIL', m); } };
  const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
  const until = async (pred, label, secs = 25) => {
    const t0 = performance.now();
    while (!pred()) {
      if ((performance.now() - t0) / 1000 > secs) { expect(false, `timeout waiting for ${label} (day ${S.s.day}, phase ${S.s.phase})`); return false; }
      await tick();
    }
    expect(true, label);
    return true;
  };
  const idle = async () => {
    const t0 = performance.now();
    while (S.busy || game.dlg.busy) { if (performance.now() - t0 > 30000) { expect(false, 'stuck in a sequence'); return; } await tick(); }
  };
  const frames = (n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
  const goTo = async (x, z, look) => {
    game.player.teleport(x, z);
    if (look) {
      const ey = game.player.pos.y + 1.68;
      const dx = look.x - x, dz = look.z - z;
      game.player.yaw = Math.atan2(-dx, -dz);
      game.player.pitch = Math.atan2(look.y - ey, Math.hypot(dx, dz));
    }
    await tick(120);
  };
  const act = async (id, report = false) => {
    const it = game.world.interactables.find((i) => i.id === id);
    if (!it) { expect(false, 'interactable exists: ' + id); return; }
    let placed = false;
    for (const d of [1.1, 1.5, 0.8]) {
      for (let a = 0; a < 16 && !placed; a++) {
        const ang = (a / 16) * Math.PI * 2;
        const x = it.pos.x + Math.cos(ang) * d, z = it.pos.z + Math.sin(ang) * d;
        const p = { x, y: game.colliders.groundAt(x, z, it.pos.y), z };
        const bx = p.x, bz = p.z;
        game.colliders.resolve(p, 0.32, 1.75);
        if (Math.hypot(p.x - bx, p.z - bz) < 0.01 && Math.abs(p.y + 1.6 - it.pos.y) < 1.6) {
          game.player.pos.y = p.y;
          await goTo(x, z, it.pos);
          placed = true;
        }
      }
      if (placed) break;
    }
    if (!placed) await goTo(it.pos.x + 1, it.pos.z, it.pos);
    await frames(4);
    const seen = game.target && game.target.it.id === id;
    expect(seen, 'player can aim at and reach ' + id + (seen ? '' : ` (target: ${game.target ? game.target.it.id : 'none'})`));
    if (report) S.onReport(id); else if (it.onUse) it.onUse(game, it); else S.onInteract(id);
    await tick(60);
    await idle();
  };
  // a relay the manual's way: battery bank, open, board, tune (the dial locks at once when fast), log it
  const repair = async (k) => {
    expect(S.prompt('repeater_' + k).disabled, `relay ${k}: the cabinet waits for the battery check`);
    expect(S.prompt('relaybatt_' + k).hold > 0, `relay ${k}: checking the battery bank is hold-to-act`);
    await act('relaybatt_' + k);
    expect(S.s.rsteps[k] === 1, `relay ${k}: battery checked`);
    for (let i = 0; i < 4 && !S.s.relays[k]; i++) await act('repeater_' + k);
    expect(S.s.relays[k] && S.relayVisual(k).newBoard && !S.relayVisual(k).open, `relay ${k}: restored in steps (new board, door shut again)`);
  };
  const sleepNow = async (day) => {
    await act('bed');
    await until(() => S.s.day === day && !S.busy, 'woke up on day ' + day, 40);
  };

  try {
    game.audio.init();
    game.state = 'play';
    game.player.enabled = true;
    game.ui.hideLoading();
    log('--- World placement');
    { // the world origin is open water in Mirror Lake: geometry there means a part was built without its frame transform
      const v = new THREE.Vector3(), stray = new Set();
      game.scene.updateMatrixWorld(true);
      game.scene.traverse((o) => {
        if (!o.isMesh || o.isInstancedMesh || !o.frustumCulled || !o.geometry.attributes.position) return; // shader-placed meshes (grass) are skipped
        const pos = o.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
          if (Math.hypot(v.x, v.z) < 12 && v.y > 0.5 && v.y < 120) { stray.add(o.name || o.geometry.type + ':' + pos.count); break; }
        }
      });
      expect(!stray.size, 'nothing stands at the world origin (mis-placed parts)' + (stray.size ? ' ' + [...stray].join(', ') : ''));
    }
    { // the main-menu camera loop must stay clear of every tree, bush and rock
      const { titleCamPath } = await import('./main.js');
      const m4 = new THREE.Matrix4(), q = new THREE.Vector3();
      const pts = [];
      game.veg.group.traverse((o) => { if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); q.setFromMatrixPosition(m4).applyMatrix4(o.matrixWorld); pts.push(q.x, q.z); } });
      let closest = 1e9;
      for (let t = 0; t < 315; t += 1.5) { // one full period of the drift
        const c = titleCamPath(t);
        for (let i = 0; i < pts.length; i += 2) closest = Math.min(closest, Math.hypot(pts[i] - c.x, pts[i + 1] - c.z));
      }
      expect(pts.length > 1000 && closest > 10, `main-menu camera stays clear of vegetation (closest ${closest.toFixed(1)} m over ${pts.length / 2} instances)`);
    }
    log('--- Day 1');
    await S.newGame();
    expect(S.s.day === 1, 'new game starts on day 1');
    await idle();
    log('--- Walking into the cabin');
    const cf = POI.cabin.frame;
    const walkTo = async (lx, lz, secs = 12) => {
      const target = cf.toWorld(lx, 0, lz);
      const t0 = performance.now();
      game.player.keys = {};
      while ((performance.now() - t0) / 1000 < secs) {
        const p = game.player.pos;
        const dx = target.x - p.x, dz = target.z - p.z;
        if (Math.hypot(dx, dz) < 0.45) { game.player.keys = {}; return true; }
        game.player.yaw = Math.atan2(-dx, -dz);
        game.player.keys = { KeyW: true };
        await tick(30);
      }
      game.player.keys = {};
      return false;
    };
    TIMING.scale = 1;
    const spawn = cf.toWorld(0.9, 0, 9.8);
    game.player.teleport(spawn.x, spawn.z);
    await tick(200);
    expect(await walkTo(0.05, 8.7), 'walk to the foot of the porch steps');
    expect(await walkTo(0, 6.4), 'climb the steps onto the porch');
    expect(await walkTo(0, 5.2), 'walk to the door');
    const st = game.world.dynamic.cabinState;
    const doorItem = game.world.interactables.find((i) => i.id === 'door_cabin');
    const lz = () => { const f = POI.cabin.frame, dx = game.player.pos.x - f.x, dz = game.player.pos.z - f.z; return dx * Math.sin(f.rot) + dz * Math.cos(f.rot); };
    expect(!st.doorOpen, 'the cabin door is shut');
    expect(!(await walkTo(0, 3.4, 3)), 'the shut door blocks the way in');
    expect(doorItem.labelFn(game) === 'Go inside', 'from the porch the door offers "Go inside" (' + doorItem.labelFn(game) + ')');
    await game.passDoor();
    await frames(3);
    expect(game.indoor > 0.5 && lz() < POI.cabin.local.HD, 'went in through the door');
    expect(!st.doorOpen && game.state === 'play', 'the door is shut behind you, control is back');
    expect(await walkTo(-0.6, 0.2), 'walk past the table and armchair');
    expect(await walkTo(-1.6, -2.4), 'reach the bedside');
    expect(await walkTo(1.4, -2.7), 'reach the radio desk');
    expect(await walkTo(2.3, 0.0), 'reach the kitchen counter');
    expect(await walkTo(2.25, 2.9), 'walk around the dining table');
    expect(await walkTo(0, 3.4), 'walk back to the door');
    expect(doorItem.labelFn(game) === 'Go outside', 'inside, the door offers "Go outside"');
    await game.passDoor();
    await frames(3);
    expect(lz() > POI.cabin.local.HD && !st.doorOpen, 'went out onto the porch, door shut again');
    expect(await walkTo(0.05, 9.0), 'walk down the steps');
    expect(await walkTo(0, 6.0), 'walk back up');
    await game.passDoor();
    await frames(3);
    expect(game.indoor > 0.5, 'back inside');
    TIMING.scale = 0.01;
    log('--- Cabin interactions');
    expect(!st.doorOpen, 'the door stays shut');
    { // player-triggered lines: a new one cuts off the last, the same one can't play twice in a row, story beats aren't cut
      const L = (t) => [{ s: 'T', t }];
      const p1 = game.dlg.play(L('Test thought one.'), { interruptible: true });
      const p2 = game.dlg.play(L('Test thought two.'), { interruptible: true });
      expect((await p1) === false && (await p2) === true, 'a new remark cuts off the one playing');
      expect((await game.dlg.play(L('Test thought two.'), { interruptible: true })) === false, 'the same remark is refused right after');
      const beat = game.dlg.play(L('Test story beat.'));
      const p3 = game.dlg.play(L('Test thought three.'), { interruptible: true });
      expect((await beat) === true && (await p3) === false, 'a remark does not cut off a story beat (it is skipped)');
      // the Esc menu freezes story/dialogue timers
      let fired = false;
      setPaused(true);
      wait(10).then(() => { fired = true; });
      await tick(250);
      const frozen = !fired;
      setPaused(false);
      await tick(250);
      expect(frozen && fired, 'story timers stop while paused and resume after');
    }
    await act('desk_lamp'); expect(st.deskLamp, 'desk lamp switches on');
    await act('stove'); expect(st.stove, 'stove lights');
    await act('lantern_cabin'); expect(st.lamp !== null, 'lantern responds');
    await act('tape_player'); expect(st.tape && game.music.playing === 'cassette', 'tape player plays the cassette song');
    await act('tape_player'); expect(!st.tape, 'tape stops');
    for (const id of ['book_birds', 'book_manual', 'book_lily', 'corkboard']) { await act(id); expect(S.s.notes.includes(id), 'read ' + id + ' (added to journal)'); }
    for (const id of ['calendar', 'poster_fire', 'poster_green', 'photo', 'mirror', 'trunk', 'pump', 'coffee']) await act(id);
    expect(S.s.notes.includes('lily_map') && S.s.flags.lilyMap, 'Lily\'s treasure map found in the trunk');
    await act('sit_armchair'); expect(!!game.player.seat, 'sat in the armchair');
    game.player.stand(); expect(!game.player.seat, 'stood up');
    await act('sit_desk'); expect(!!game.player.seat, 'sat at the desk'); game.player.stand();
    st.stove = false; st.deskLamp = false; st.lamp = null;
    await act('assignment_note');
    for (const k of ['radio', 'map', 'flashlight']) await act('pickup_' + k);
    expect(S.s.inv.radio && S.s.inv.map && S.s.inv.flashlight, 'took radio, map and flashlight');
    await until(() => S.s.phase === 'toA', 'June calls, relay A assigned');
    { // story clock: on the way to relay A the afternoon runs no later than 18:06, however long the walk takes
      const w = S.timeWindow();
      expect(w && w.from === 16.6 && w.to === 18.1, 'relay A happens between 16:36 and 18:06');
      const h0 = game.time.hour; game.time.hour = 18.1; game.time.advance(30);
      expect(Math.abs(game.time.hour - 18.1) < 1e-6, 'the clock waits at the end of the step (hour ' + game.time.hour.toFixed(2) + ')');
      game.time.hour = h0;
    }
    await goTo(POI.birchMeadow.x, POI.birchMeadow.z);
    await until(() => S.s.zones.includes('aspens'), 'aspen conversation triggers');
    await idle();
    await act('carved_tree', true);
    log('--- Side content, day 1');
    await act('lily_stone_1');
    expect(S.s.lily.includes(1) && !game.world.dynamic.lily_tin_1.visible, 'Lily\'s treasure 1 at relay A (tin taken)');
    { // June's wildlife log: a deer in front of the camera, reported with R
      const f = game.player.forward(new THREE.Vector3()); f.y = 0; f.normalize();
      const p0 = game.player.pos;
      game.wildlife.spawnAt('deer', p0.x + f.x * 12, p0.z + f.z * 12, 0);
      game.player.pitch = -0.02;
      await frames(3);
      expect(S.animalInView() === 'deer', 'deer in view can be reported');
      expect(S.reportAnimal(), 'R reports the deer');
      await tick(60); await idle();
      expect(S.s.wildlife.includes('deer'), 'deer is in June\'s wildlife log');
    }
    { // walk-and-talk: after enough walking with a quiet radio, June starts a chat
      S.walked = 400; S.quietT = 60;
      await until(() => (S.s.banter[1] || 0) >= 1, 'June starts a walk-and-talk', 5);
      await idle();
    }
    await act('woodcamp');
    await act('woodcamp', true);
    expect(S.s.reports.includes('woodcamp'), 'logging camp reported to June');
    await act('lily_stone_2');
    await repair('A');
    await until(() => S.s.phase === 'returnA', 'relay A repaired');
    await goTo(POI.cabin.spawn.x, POI.cabin.spawn.z);
    await until(() => S.s.phase === 'chores1', 'back home: June sends you to make dinner');
    await idle();
    game.world.dynamic.cabinState.stove = false;
    expect(S.s.objective === 'chop', 'objective: split firewood');
    expect(S.prompt('chop_wood').hold > 0, 'splitting wood is hold-to-act');
    await act('chop_wood');
    expect(S.s.flags.wood && S.s.objective === 'lightStove', 'wood split, objective: light the stove');
    await act('stove');
    expect(S.s.objective === 'cook', 'stove lit, objective: cook dinner');
    await act('cook');
    await act('cook'); // a second go while June is still on the radio: must not cook (and queue the call) again
    await until(() => S.s.phase === 'evening1', 'dinner cooked, June suggests the porch');
    await idle();
    expect(!S.prompt('cook').hold, 'dinner only cooks once');
    { // the fire pit: light it, sit on a log by it, let it burn down
      const cf = game.world.dynamic.campfire;
      await act('campfire');
      expect(cf.lit, 'campfire lit');
      TIMING.pick = (opts) => Math.max(0, opts.findIndex((o) => o.startsWith('[Just sit'))); // just sit (the other choice passes the day)
      await act('sit_log1');
      await until(() => !!game.player.seat, 'sitting on the log by the fire', 5);
      await until(() => !S.busy, 'the fire-seat choice answered', 10);
      TIMING.pick = null;
      game.player.stand();
      await act('campfire');
      expect(!cf.lit, 'campfire let burn down');
    }
    expect(!S.canSleep() && S.restTarget(), 'too early to sleep; the day can be passed until evening');
    await act('sit_rocker');
    await until(() => S.s.phase === 'sleep1' && S.s.objective === 'sleep', 'porch time-lapse, sunset call, allowed to sleep', 30);
    await idle();
    expect(game.time.hour > 20.2, 'it is evening after the porch (hour ' + game.time.hour.toFixed(2) + ')');
    game.player.stand();
    await act('radio_base');
    await sleepNow(2);

    log('--- Day 2');
    await until(() => S.s.phase === 'toB', 'relay B assigned');
    expect(S.s.objective === 'weather', 'objective: read the weather station first');
    await act('weather_station');
    expect(S.s.flags.weather && S.s.objective === 'relayB' && S.s.notes.includes('weather_card'), 'weather radioed to June, on to relay B');
    await act('dock');
    await act('dock', true);
    await act('skip_stone');
    expect(S.s.bestSkip > 0, 'skipped a stone off the dock');
    await act('fish');
    expect(S.s.bestFish >= 9, 'caught (and let go) a cutthroat off the dock (' + S.s.bestFish + ' in)');
    await act('lily_stone_3');
    await goTo(POI.campsite.x + 4, POI.campsite.z + 4);
    await until(() => S.s.zones.includes('camp'), 'campsite thought');
    await idle();
    await act('campsite_tent', true);
    await act('lily_drawing');
    expect(S.s.notes.includes('lily_drawing'), 'drawing added to journal');
    await repair('B');
    await until(() => S.s.phase === 'supplies' && S.s.objective === 'supplies', 'strange transmission, then the supply crate errand');
    await idle();
    expect(game.world.dynamic.supply_crate.visible, 'supply crate waits at the road gate');
    await act('supply_crate');
    expect(S.s.inv.crate && !game.world.dynamic.supply_crate.visible && game.player.speedMul < 1, 'carrying the crate (slower)');
    await act('stow_food');
    await until(() => S.s.phase === 'evening2' && S.s.notes.includes('june_letter'), 'groceries put away, June\'s letter read');
    expect(game.player.speedMul === 1 && S.s.objective === 'rest2', 'free afternoon');
    expect(S.prompt('bed').label === 'Rest until evening', 'bed offers to rest until evening');
    await act('bed');
    await until(() => S.s.phase === 'sleep2' && S.s.objective === 'sleep', 'evening conversation after resting', 30);
    await idle();
    await sleepNow(3);

    log('--- Day 3');
    await until(() => S.s.phase === 'toC', 'relay C assigned');
    await goTo(POI.bridge.x, POI.bridge.z + 3);
    await until(() => S.s.zones.includes('bridge'), 'creek conversation');
    await idle();
    { // walk across the footbridge, both ways, at real speed
      const [ea, eb] = POI.bridge.ends;
      const cross = async (from, to) => {
        game.player.teleport(from.x, from.z);
        const t0 = performance.now();
        TIMING.scale = 1;
        while ((performance.now() - t0) / 1000 < 20) {
          const p = game.player.pos, dx = to.x - p.x, dz = to.z - p.z;
          if (Math.hypot(dx, dz) < 0.6) break;
          game.player.yaw = Math.atan2(-dx, -dz);
          game.player.keys = { KeyW: true };
          await tick(30);
        }
        game.player.keys = {};
        TIMING.scale = 0.01;
        return Math.hypot(to.x - game.player.pos.x, to.z - game.player.pos.z) < 0.8;
      };
      expect(await cross(ea, eb), 'walk across the creek footbridge');
      expect(await cross(eb, ea), 'walk back over the footbridge');
    }
    await act('station_sign', true);
    expect(S.s.requests[3] && S.s.requests[3].id === 'beaver', 'June asks after the beavers (day 3 favor)');
    await act('beaver'); await act('beaver', true);
    expect(S.s.requests[3].done, "June's favor answered with the report");
    await act('lily_stone_4');
    await act('blind_up');
    expect(game.player.pos.y > POI.blind.up.y - 0.3, 'climbed the hunting stand (y ' + game.player.pos.y.toFixed(1) + ')');
    await tick(200);
    expect(game.player.pos.y > POI.blind.up.y - 0.3, 'stands on the platform without falling through');
    await act('blind_down');
    await act('burntruck'); await act('burntruck', true);
    await act('logbook');
    await repair('C');
    await until(() => S.s.phase === 'returnC', 'relay C + second transmission');
    expect(game.world.dynamic.cabin_mess.visible, 'cabin has been ransacked');
    { // round the back of the cabin the open door is out of sight: nothing yet
      const f = POI.cabin.frame, { HD, FY } = POI.cabin.local, door = f.toWorld(0, FY + 1.1, HD), back = f.toWorld(0, 0, -HD - 9);
      await goTo(back.x, back.z, door);
      await tick(300);
      expect(S.s.phase === 'returnC' && st.doorOpen, 'day 3: behind the cabin the open door is not seen yet (it stands open)');
      const front = f.toWorld(1.5, 0, HD + 12);
      await goTo(front.x, front.z, door);
    }
    await until(() => S.s.phase === 'mess3', 'notice the open door');
    expect(st.doorOpen, 'day 3: the door is found standing open');
    await idle();
    await act('circled_map');
    expect(!st.doorOpen, 'day 3: inside, the open door has shut behind you');
    await until(() => S.s.phase === 'sleep3', 'June: lock the door');
    expect(S.s.objective === 'rest3', 'daytime: free until dark, not "get some sleep"');
    await act('bed');
    expect(game.time.hour > 20.5, 'rested until dark (hour ' + game.time.hour.toFixed(2) + ')');
    expect(S.prompt('radio_base').label.startsWith('Wait by the radio'), "the base set offers to wait up for nine o'clock");
    const inside = POI.cabin.frame.toWorld(0, 0, 0.5);
    await goTo(inside.x, inside.z);
    await act('radio_base'); // stay up for it
    await until(() => S.s.zones.includes('nine3'), '9 PM transmission on the base radio', 40);
    await idle();
    expect(S.s.flags.listened3 && !S.s.flags.missed3, 'stayed up and listened');
    await sleepNow(4);

    log('--- Day 4');
    expect(game.time.weatherName === 'fog', 'day 4 is foggy');
    await until(() => S.s.phase === 'toD', 'relay D assigned');
    await act('viewer');
    game.endViewer();
    await idle();
    await act('cemetery');
    await act('homestead'); await act('homestead', true); await act('homestead_sign'); await act('apple_tree');
    await act('lily_stone_5');
    expect(S.s.lily.length === 5 && S.s.notes.includes('lily_club'), 'all five of Lily\'s treasures found');
    await act('records_box');
    expect(S.s.flags.records, 'found the newspaper and memo');
    await idle();
    expect(S.s.links.includes('dock') && S.s.links.includes('light'), 'Sam put two and two together (the dock photo; the light): ' + S.s.links.join(','));
    expect(S.s.requests[4] && S.s.requests[4].done, 'day 4 favor (the apple tree) answered');
    await repair('D');
    await until(() => S.s.phase === 'listen4', 'June confesses, the bearings are for tonight');
    await idle();
    expect(S.prompt('bed').label.startsWith('Rest'), 'the bed rests until nine (' + S.prompt('bed').label + ')');
    await act('bed');
    expect(game.time.hour > 20.9, 'rested until nine (hour ' + game.time.hour.toFixed(2) + ')');
    await idle();
    expect(S.prompt('radio_base').label === 'Take bearings on the voice', 'the base set takes bearings');
    await act('radio_base');
    await until(() => S.s.phase === 'sleep4', 'four bearings taken, they cross at the mine');
    expect(Object.keys(S.s.bearings).length === 4 && S.s.notes.includes('bearings_map'), 'bearings from all four relays on the map'); 

    log('--- Save / load round trip');
    const data = game.saveData();
    await writeSave('slot3', data);
    const back = await readSave('slot3');
    expect(back && JSON.stringify(back.story) === JSON.stringify(data.story), 'save file matches game state');
    const slots = await listSaves();
    expect(slots.find((x) => x.slot === 'auto' && x.meta && x.meta.day === 4), 'autosave exists for day 4');
    S.s.phase = 'toD'; // scramble state, then load
    await game.loadSlot('slot3');
    await tick(300);
    expect(S.s.phase === 'sleep4' && S.s.day === 4 && S.s.relays.D, 'story state restored after load');
    expect(Math.hypot(game.player.pos.x - data.player.x, game.player.pos.z - data.player.z) < 0.5, 'player position restored after load');
    // loading mid-conversation: the old conversation (and the sequence awaiting it) must stop, not carry on in the new game
    let leaked = false;
    S.run(async () => {
      await S.say([{ s: 'J', t: 'A conversation from the old game.', pause: 150 }, { choice: [{ t: 'Old reply A' }, { t: 'Old reply B' }] }]);
      leaked = true;
    });
    await tick(100);
    expect(game.dlg.busy, 'a conversation is playing before the load');
    await game.loadSlot('slot3');
    await tick(2500);
    expect(!leaked && !game.dlg.busy && !document.querySelector('#choices').children.length, 'loading a save stops the conversation in progress (no leftover lines or choices)');
    expect(S.canSave(), 'the loaded game is free to save (no stuck sequence)');
    // the start-of-day autosave is taken before June's morning call: loading it must replay the call
    await game.loadSlot('auto');
    await until(() => S.s.day === 4 && S.s.phase === 'toD' && S.s.objective === 'relayD', 'loading the day-start autosave replays the morning call');
    await idle();
    await game.loadSlot('slot3');
    await tick(300);
    game.time.hour = 22.0;
    await until(() => S.s.zones.includes('juneLeaves'), 'June leaves for the mine at night');
    await idle();
    await sleepNow(5);

    log('--- Day 5');
    expect(game.time.weatherName === 'storm', 'day 5 is stormy');
    await until(() => S.s.phase === 'toMine', 'June on the radio from the mine');
    await goTo(POI.mine.x, POI.mine.z + 4);
    await until(() => S.s.phase === 'inMine', 'arrive at the mine');
    await idle();
    await goTo(MINE.mouth.x, MINE.mouth.z - 24);
    await until(() => S.s.zones.includes('mineDark'), 'halfway down the adit the flashlight dies');
    await idle();
    expect(!game.flashDead, 'the flashlight comes back on');
    const den = POI.mine.den;
    await goTo(den.x, den.z + 2);
    await until(() => S.s.zones.includes('den'), 'enter the den');
    await idle();
    await act('orecart');
    await act('drawings');
    await act('daniel');
    expect(S.s.flags.sawDaniel, 'found Daniel in the chair');
    await act('lily_diary');
    expect(S.s.notes.includes('lily_diary') && S.s.flags.diaryRead, "opened Lily's diary with the key from tin 5");
    await act('final_tape');
    expect(S.s.flags.tapePlayed, 'played the final tape');
    await writeSave('slot2', game.saveData()); // to play the other ending from here
    log('--- Ending: June stays below');
    TIMING.pick = (opts) => { const i = opts.findIndex((o) => o.startsWith('Stay with me')); return i >= 0 ? i : 0; };
    await act('shaft');
    TIMING.pick = null;
    await until(() => S.s.phase === 'shutdown', "June's last words at the shaft");
    expect(S.s.flags.ending === 'dark' && S.s.flags.leftTreasures, "the dark ending (asked her to keep talking); Lily's tins lowered to her");
    expect(S.prompt('final_tape').hold > 0, 'the deck: disconnect the battery (hold)');
    await act('final_tape');
    await until(() => S.s.phase === 'dawn', 'the deck off, dawn', 40);
    await idle();
    expect(game.world.towerLight, 'dark ending: the lookout lamp still burns at dawn');
    expect(S.s.objective === 'walkout' && S.prompt('repeater_A').label === 'Shut down Relay A', 'dawn: walk to Relay A and shut it down');
    await act('repeater_A');
    await until(() => game.state === 'title', 'Relay A shut down, the letter, epilogue and credits, back to title', 60);
    expect(S.s.flags.networkOff && S.s.notes.includes('sam_letter_home'), 'the network is off; Sam wrote to M');
    log('--- Ending: June comes up');
    await game.loadSlot('slot2');
    await tick(300);
    await idle();
    S.s.trust = Math.max(S.s.trust, 10);
    await act('shaft');
    await until(() => S.s.phase === 'shutdown', 'she asks for the tape to be turned off first');
    expect(S.s.flags.ending === 'light', 'the light ending (asked her to come up, she trusts you)');
    await act('final_tape');
    await until(() => S.s.phase === 'haul', 'the deck off: pull her up');
    expect(S.prompt('shaft').hold > 0, 'hauling the rope is hold-to-act');
    await act('shaft');
    await until(() => S.s.phase === 'dawn', 'June up the shaft, dawn', 40);
    await idle();
    expect(!game.world.towerLight, "light ending: the lookout is dark (she's here)");
    expect(S.endingCards()[0].startsWith('June Ash walked out'), 'the epilogue tells her walking out');
    await act('repeater_A');
    await until(() => game.state === 'title', 'epilogue and credits, back to title', 60);
    expect(game.settings.completed && game.settings.endings.includes('light') && game.settings.endings.includes('dark'), 'both endings recorded as seen');
    log('--- Chapter select');
    await game.playChapter(4);
    await until(() => S.s.day === 4 && S.s.phase === 'toD' && !S.busy, "chapter 4 starts from its snapshot, June's morning call", 40);
    expect(S.s.relays.C && !S.s.relays.D, 'chapter 4: relays A-C done, D to go');
  } catch (e) {
    failures++;
    console.warn('[TEST] FAIL exception', e && e.stack ? e.stack : e);
  }
  console.warn('[TEST] DONE', failures ? `${failures} failure(s)` : 'all passed');
}
