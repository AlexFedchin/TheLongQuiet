# The Long Quiet

A first-person story game set in the Kestrel Basin, summer 1989.

You take a seasonal job restoring four old radio relays in a remote mountain basin. Your only company is June, a voice on channel 3 from a fire lookout thirty miles away. Over five days the relays come back online — and so does a voice that shouldn't be there.

Stylized, painterly visuals (soft gradients, layered atmospheric haze), real-time volumetric light, a full day/night cycle with weather, field-recorded ambience and foley, an acoustic score, and a branching radio-dialogue story that grows darker toward the end. Roughly 60–90 minutes.

## Play

| What | How |
|---|---|
| Play from source | double-click `start.bat` (installs dependencies the first time) |
| Build a shareable `.exe` | double-click `build-exe.bat` → `release/TheLongQuiet.exe` |
| Run the automated test | double-click `test.bat` (silent, hidden window) |

Requires [Node.js 20+](https://nodejs.org) to build. The built `.exe` needs nothing installed.

`release/TheLongQuiet.exe` is a single portable file — send it to anyone. `release/TheLongQuiet-Setup-1.0.0.exe` is an optional installer with Start-menu and desktop shortcuts.

> The exe is not code-signed (that needs a paid certificate). The first time someone downloads and runs it, Windows SmartScreen may say "Windows protected your PC" — click **More info → Run anyway**. The exe carries a proper name, icon, version and publisher details, and runs fullscreen with no console window.

### Controls

| Key | Action |
|---|---|
| WASD / mouse | walk / look |
| Shift / Ctrl | run (or tap to toggle, in Settings) / walk slowly |
| E | interact (hold for repairs) |
| R | radio June about what you're looking at |
| Right mouse (hold) | field glasses |
| M | map |
| J or Tab | Sam's notebook (notes, objectives, papers) |
| F | flashlight |
| 1 / 2 / 3 | choose a dialogue reply |
| Enter | skip the current line / continue |
| Esc | pause: save, load, settings (Settings › Controls rebinds every key) |
| F11 | toggle fullscreen |
| F8 | mark a moment in the bug log (+ screenshot) |

### Reporting a bug

Every run writes a detailed log to `%APPDATA%\The Long Quiet\logs\session-<date>-<time>.log` (the newest 20 are kept): build and GPU, every story step, interaction, dialogue line and choice, saves and loads, your position every 5 seconds, frame rate every 15 seconds, errors, and automatic checks (stuck against a wall, fell under the ground, a sequence that never finished, renderer crashes or freezes).

When something looks wrong, press **F8**: the moment is marked in the log and a screenshot is saved next to it. Then just send the log (and the `-mark*.png` files). `node scripts/dev/logs.mjs` prints a summary of the newest log (`--list`, `--grep <regex>`, `--tail N`, `--full`).

### Saves

Manual saves to three slots from the pause menu, plus an automatic save at the start of each day. **Continue** on the title screen loads the most recent save. Saves live in `%APPDATA%\The Long Quiet\saves`.

## Development

```
npm install
npm start            # build + run in Electron
npm run dev          # browser dev server (saves go to localStorage)
npm test             # silent automated playthrough of all five days
npm run dist         # portable exe + installer into release/
npm run debug-map    # top-down layout render → captures/map.png
```

Screenshot helper (renders off-screen and muted):

```
node scripts/shots.mjs name "debug&poi=cabin&ox=8&oz=22&yaw=0.2&h=11&nohud"
```

Debug hash parameters: `poi` (any key of `POI` in `src/world/layout.js`, plus runtime ones like `chop`, `crate`), `ox`/`oz` offsets, `x`/`z`, `yaw`, `pitch`, `h` (hour), `w` (`clear|hazy|fog|storm`), `day`, `flash`, `nohud`, `map`, `title`, `hide=grass,ferns`, `quality=low|medium|high`, `near=rock|aspen|bush|fir` (+`nd` distance, `na` angle: stand by the biggest one nearby), `critters` (one of each animal in view), `bedpose=sit|lie` (+`lids`, `blur`), `lifestats`, side-content staging: `side` (Lily map + some finds), `phase=`, `obj=`, `crate`, `journal`, `aimdeer` (with `critters`).

### Layout

```
electron/        Electron shell (window, saves on disk, capture mode for tests)
src/main.js      game orchestration: boot, title, input, interaction, save/load
src/engine/      renderer + post (volumetric light, bloom, grade), fog model, geometry tools
src/world/       map layout & height field, terrain, water, vegetation, grass, props, sky, time of day, particles
src/player/      first-person controller, collision
src/story/       script (dialogue, notes), story engine, dialogue runner
src/audio/       ambience beds, foley, radio chain and music (plays recordings from public/sfx)
src/ui/          HUD, menus, map, journal, notes
scripts/         icon generator, capture/test tools
```

Models and textures are generated in code. All sound effects, ambience and music are real recordings — CC0 field recordings and foley from Freesound, and music by Kevin MacLeod (CC BY 4.0); see [CREDITS.md](CREDITS.md) and `scripts/sfx/`. Voices (June, Daniel) were recorded locally with Qwen3-TTS and checked with Whisper; a few paintings, snapshots and children's drawings were generated locally with SDXL. See CLAUDE.md for the pipelines.
