# CLAUDE.md — The Long Quiet

First-person narrative game (three.js + Vite, packaged with Electron). See README.md for structure and commands.

## Working conventions (from the user — always follow)

1. **Test silently.** Never pop up windows or play sound while testing. Use the capture mode (`LQ_CAPTURE` env → muted, no taskbar entry, fullscreen requests ignored; on Windows an off-screen window, on Linux/macOS Electron offscreen rendering so no window is ever mapped — Wayland ignores off-screen positions):
   - `npm test` / `node scripts/test.mjs` — automated playthrough of all five days (fast-forwarded) + save/load round trip. Must end with `[TEST] DONE all passed`.
   - `node scripts/shots.mjs name "debug&…"` — screenshots into `captures/` (git-ignored). Look at them before claiming a visual change works.
   - Capture window is 1600x900; `LQ_SIZE=WxH` overrides it. The loading-screen key art is an in-game screenshot: `sh scripts/dev/keyart.sh` re-shoots it.
   - Capture/test runs keep their own saves and settings (`<userData>/saves-capture`, `settings-capture.json`), so the playthrough never touches the player's slots.
   - `npm start` opens a visible window — that is for the user to play, don't use it for testing.
2. **Commit and push after every change**, without asking (remote `origin` = github.com/AlexFedchin/TheLongQuiet, branch `main`).
3. **Report results as an Artifact page**, mostly visual (screenshots, before/after). **Every visual change gets a before/after comparison slider** (drag to wipe between the two images, same camera/hash for both): capture the "before" shots *before* editing, with `node scripts/shots.mjs before_x "…"`, then `after_x` with the identical hash. Every page uses the game's style (dusk palette: deep plum `#1b1220` background, warm cream `#f4ead6` text, ember accent `#e8794a`, June orange `#ffb36b`; Josefin Sans headings with wide letter-spacing, Cormorant Garamond italic for captions) and its title starts with **"The Long Quiet — "**.

## Playthrough logs (debugging the user's sessions)

Every run writes `%APPDATA%\The Long Quiet\logs\session-*.log` (test/capture runs: `capture-*.log`, kept separately). Renderer side: `src/log.js` (`log(cat, msg, data)`; story phase/objective/flag/note changes, every interaction, dialogue line + whether a voice file played, choices, saves/loads, POS every 5 s, PERF every 15 s, errors and console warnings, ANOM checks: stuck, under terrain, outside play area, stuck sequences, hitches). Main side (`electron/main.cjs`): renderer crash/freeze, GPU process loss, focus/fullscreen. **F8** in game = MARK + screenshot (`<log>-markN.png`). After the user plays, start with `node scripts/dev/logs.mjs` (newest session; `--grep`, `--tail`, `--full`, `--list`). Log new systems with `log()` too.

## Story structure (days, side content)

Main beats are in `src/story/script.js` + `story.js`; side content in `src/story/side.js` (June's walk-and-talk `BANTER`, wildlife log, Lily's five treasures + her map in the cabin trunk, POI thoughts/reports, weather station, evening chores) with set pieces in `src/world/sites.js` (built from `buildPOIs` in pois.js; `CLEARINGS` in layout.js keep trees off them, `GROUND_PATCHES` tint the ground and thin the grass under them). Every ground-touching piece is placed on the terrain where it stands: posts via `post()` (sunk 0.3 m), rigid objects via `settleFrame` (pitch/roll to the slope, no rim floating); `buildPOIs` warns `[POI] collider ... on a trail` in the log if a solid lands on a path. Check sites with `sh scripts/dev/sitecams.sh <prefix>` (close-up + overhead shots, `ocam=dx,dy,dz` debug param) and `node scripts/dev/poisurvey.mjs` (relief and trail clearance per site). Days don't end at noon any more: when the day's work is done in daylight the objective becomes free time (`rest2..4`), and the bed / porch rocker pass time to evening (`restTarget`, `passTime`). Sleep is only allowed in the evening (`canSleep`).

Firewood is dropped, not placed: `makePile(groundAt, frame)` in `firewood.js` settles each split/round on the ground or the pieces under it (heap, porch stack, fire pit pile) — use it for any new wood. The yard fire pit (`campfire.js`) is lightable (`dynamic.campfire`), with log/stump seats; Halvorsen Lookout stands on a flat shoulder (`LOOKOUT` in layout.js, summit beside it) wide enough that the coarse far-terrain mesh is flat under the tower, ringed by `buildLookoutForest` planted on `terrain.sampleHeight`.

## Story clock, dialogue rules, door, animations

- **Time follows the plot**, not real time: `Story.timeWindow()` gives the hour window of the current step (day + objective/phase); `TimeOfDay.advance` runs at 1 game min/s inside it, waits at its end, and eases forward to the start of a later window. Debug captures clear it (`time.plot = null`). New story steps need a window there.
- **Voiced vs. noticed**: `T` lines are thoughts Sam really expresses (voiced); `N` lines are things he only notices, describes or reads (POI/approach/chore tables, Lily's tins, object one-liners via `think`, story-beat descriptions): same italic subtitle, never voiced or recorded. Voice a new thought only when it is a real reaction or feeling (cabin: `muse(g, …)`; side tables: `think(t, true)`). User's rule.
- **Dialogue**: story beats `say()` queue up; player-triggered lines use `remark()` / `dlg.play(lines, { interruptible: true })`: they cut off the previous remark, are skipped during a story conversation, and the same one is refused twice in a row (60 s). Reports check `dlg.canInterrupt()`.
- **Pause** (`setPaused` in timing.js) freezes `wait`/`gameNow`, so dialogue and story timers stop with the Esc menu. Use `gameWait`/`wait`, never raw `setTimeout`, for anything story-timed.
- **Cabin door** is always shut; using it plays `Game.passDoor()` (open, walk through, pull it closed). Day 3 finds it standing open (`applyEnvironment`). Cabin lamps never auto-light (except day 5) and reset each morning.
- **Camera animations**: `Game.cameraPath(keys)` (spline eye/look/up + monotone timing) for bed, wake, sit/stand, door; `sfxAt(t, name)` for timed foley (`cloth`, `groan`, `yawn`, `bed_creak`...).
- **Terrain shadow** (`src/engine/terrainShadow.js`): the rim blocks the low sun/moon (height-field march into a texture, applied in the patched lights chunk and the volumetric pass). The volumetric light is blurred/upsampled depth-aware (no halos around silhouettes).
- **Placed sounds**: every ambience `Bed` has a stereo panner; `Game.updateSoundPlaces` pans the lake/frogs and creek toward the water around the camera, and the nearest repaired relay's `hum` and the campfire's crackle toward their source.
- Debug staging extras: `lcam=x,y,z&llook=x,y,z` (camera in the cabin's local frame), `lamp`, `stovelit`, `campfire`, `note=<id>` (open a note full screen).
- Animation captures: `node scripts/dev/snaps.mjs name "debug&...&passdoor=3000" 3300,3700` (screenshots at exact ms after staging; staging params `holde`, `passdoor`, `sit`+`sitat`, `sleep`, `wake`, `stovelit`, `lookat=<poi>`); `python scripts/dev/grid.py out.png cols imgs...` for an unlabelled frame strip.

- **Light & atmosphere systems** (visual audit, Dec 2026): flashlight, cabin lantern and campfire cast shadows; the flashlight's cone is also marched in the volumetric pass (`renderer.spot`, density set in the main loop: fog/rain/mine only). Half-res ambient obscurance (`aoMat` in renderer.js, off on low). Ground mist is a second height layer hugging the ground under the camera (`uMist`, `uMistBase`, banks from `lqBanks`), heavy fog is broken into banks (`uFogBreak`). Rain: puddles in trail ruts (terrain `aPath` attribute), wet sheen in `lqApplyFog`. Lit cabin windows: emissive glass + additive spill patches (no extra lights). Moon rises 20:50; moonless nights have a skyglow floor (night keys in timeofday.js).
- **Old structures** use `weatheredMaterial({ baseY, streak, rust, moss, grime })` from propkit.js (per-pixel streaks, ground grime, moss in world space) — use it for any new weathered build. Conifers come in variants (`fir2..4`, `spruce2..3`, `variantOf` in vegetation.js); broadleaf crowns are many small lumps with soft normals around the crown centre (big faceted blobs self-shadow into hard facets).

## Player-facing systems (Dec 2026 pass)

- **Input**: every action reads its key from `K` in `src/input.js` (`is(e, 'interact')`, `down(keys, 'run')`, `kn()`/`kb()` for hint text); mouse buttons are codes (`Mouse2` = field glasses). Never hard-code `KeyE` etc. Settings › Controls rebinds (`settings.bindings`); `toggleRun`, slow walk (`walk`).
- **Relays** are restored in steps (`Story.relayStep`, `s.rsteps[k]`: battery 1, open 2, board 3, tuned 4, then logged = `relays[k]`); props.js animates the hinged door / swaps the board from `Story.relayVisual(k)`. `ui.tuneDial(opts)` is the shared dial (relay tuning, night-4 bearings `takeBearings`, `s.bearings`).
- **Endings**: `trustScore()` + the shaft choice set `flags.ending` ('light' | 'dark'); phases after the shaft: `shutdown` (disconnect the deck) → `haul` (light only) → `dawn` (shut down Relay A, `shutdownRelayA`, the letter) → `ending` (`endingCards()`, `summary()` end screen). Finishing sets `settings.completed/endings` and unlocks Chapters (`chapterN` snapshot saves, `Story.chapterState`).
- **Side**: June's daily favor (`REQUESTS`, `s.requests`), clue links (`LINK_LINES`, `s.links`, checked in `sideUpdate`), fishing (`goFishing`), seen-but-untold reportables (`s.seenR`). The journal is Sam's notebook (`notebookEntries(s)` in side.js; also the "Previously" recap after a load). Checkpoint save on objective change (`updateCheckpoint`, slot `checkpoint`).
- New debug params: `relaycam=A..D` (+`rcam`, `rstep`), `mcam`/`mlook` (mine frame), `dialtest`, `glasses`, `nav=explorer`, `bear`, `nbdemo` (mid-game notebook state), `summary=light|dark`, `chapters`, `recap`, `settings`, `controls`.
- New voiced lines (June/Daniel/Sam) need recording with the casting pipeline; until then they show as subtitles.

## Gotchas learned the hard way

- Shadow-casting lights keep `castShadow = true` permanently and gate the cost with `shadow.autoUpdate` / `shadow.needsUpdate`: toggling `castShadow` changes the shadow count in every program and recompiles all materials (a hitch).
- The fog chunk (`FOG_GLSL`) is injected into almost every material: never declare a uniform there that materials also declare themselves (`uTime`, `uNight`...). Use aliases (`uFogTime`, `uFogNight` = the same ATMOS objects).
- A rock from `rockGeometry` is ~0.75 x size x sy tall and sits ~0.2 below its origin: stacked courses must step by that, or they float as "pancakes".

- three.js caches shader programs by `onBeforeCompile.toString()`. Any material patched via `onBeforeCompile` whose source text is shared must set `customProgramCacheKey` (see grass.js, vegetation.js, terrain.js, `patchMaterial` in atmosphere.js) — otherwise materials silently share the wrong shader.
- In three r187 `vColor` is a vec4 in some paths: assign `vColor.rgb`.
- PCF shadow maps are depth textures with compare mode; sample with `sampler2DShadow` (used by the volumetric pass and dust motes).
- Terrain is a 2 m height grid (`layout.js`); `heightAt` matches the mesh triangles exactly. Trails get graded profiles (`gradeTrails`) — after map edits run `node scripts/dev/slopes.mjs` so trail grades stay well under the 125% climb limit.
- Story sequences are async; saving is blocked while `story.busy` or a dialogue is playing.
- Loading a save / new game / quit to title calls `Game.leaveCurrentGame()`: a new timing epoch (`newEpoch`) makes every pending `wait` and fade of the old game never resolve, and `dlg.reset()` drops its conversation and choice. So anything a sequence awaits must be a `wait`, a fade or a dialogue, or it may carry on into the loaded game.
- Use `TIMING`/`wait` from `src/engine/timing.js` for any delay in story/UI so the automated test can fast-forward it.

## Sounds & music (real recordings)

No synthesized audio: every sound is a recording listed in `scripts/sfx/sources.mjs` (Freesound CC0 / CC BY, Kevin MacLeod CC BY 4.0).
`node scripts/sfx/fetch.mjs download` (verifies each license from its page, caches in `scripts/sfx/.cache/`) → `analyze [ids]` (spectrogram PNGs, to check cuts without listening) → `build [ids]` (trim / seamless loop / slice footsteps / normalize → `public/sfx/*.ogg`, `index.json`, `CREDITS.md`). Needs ffmpeg with libvorbis (`$FFMPEG` or PATH).
Runtime: `audio.play(name, opts)` picks a random variant; ambience beds decode only while audible; music and cues stream via media elements. New sources must be CC0 or CC BY (credit lands in CREDITS.md and the end credits).

## Local AI assets (voice + art)

Models and the CUDA Python envs live in the user's other project (`F:\LastBastion\last-bastion\scripts\{audio,art}\.cache`). RTX 3070 Ti, 8 GB — run TTS and SDXL one at a time.

- **Voices** (June, Daniel, and Sam: his spoken lines `S`, his chosen replies and his thoughts `T`, all from `refs/sam.wav`). **Casting rule (user's decision, always follow):** grade every line 1–5 for emotional intensity (`grade` in `scripts/voice/direction.json`); **1–2 → Chatterbox classic, 3–5 → VoxCPM2** (with a plain-English `style` direction); **except Sam (`S`/`T`): VoxCPM2 for every line**, grade 1–2 with a light, understated `style` (Chatterbox sounded robotic on him). **Never use Qwen3-TTS or IndexTTS for game lines.** Full rules, grade definitions and commands: "Casting" in `scripts/voice/README.md`. Pipeline: `extract_lines.mjs` → `engines/chatterbox.py --classic --cast` + `engines/voxcpm.py --cast` (engine venvs in `scripts/voice/.cache/tools/`) → `qa.py --engine <e>` (deletes failed takes, re-run engine) → `use.py --cast` (best take per line) → `pauses.py`. The Qwen3 `record.py` only made the reference voices (`.cache/refs/`) both engines clone. Then `<venv-qwen>/python scripts/voice/pauses.py`: Whisper word timestamps → pauses shaped by punctuation (natural ones kept, beats/"..."/Daniel lengthened, missing ones inserted) → export. `record.py` uses `non_streaming_mode=True` (the default streams text in lockstep with audio and flattens intonation) and picks reference voices by pace and pitch movement. Output: `public/voice/*.ogg` + `public/voice/lines.json` keyed `"J|text"`. Radio/tape processing is applied at runtime in `src/audio/voice.js`, so editing a line only needs that line re-recorded.
  `<venv-qwen>` = `F:\LastBastion\last-bastion\scripts\audio\.cache\venv-qwen\Scripts`.
  **More emotional alternatives** (all fit 8 GB, none needs the user to record: IndexTTS 2.5 emotion control, Chatterbox Turbo `[sigh]` tags, VoxCPM2 style directions, Step-Audio-EditX editing the existing Qwen takes; the last one needs WSL2 because of vLLM): `scripts/voice/README.md`. Acting notes per line in `scripts/voice/direction.json`; engines write candidates to `.cache/engines/<engine>/`, `node scripts/voice/bakeoff.mjs` builds a comparison page, `use.py` promotes picks into the game. Shared helpers live in `scripts/voice/common.py`.
- **Art**: `<venv-art>/python scripts/art/generate.py [shot]` → candidates in `scripts/art/.cache/out/` → chosen ones resized into `public/art/<shot>.jpg`. Textures draw a canvas fallback and swap the painting in when the file exists (`withArt` in `src/world/textures.js`). Never generate text in images; draw it on the canvas.
  `<venv-art>` = `F:\LastBastion\last-bastion\scripts\art\.cache\venv\Scripts`.
