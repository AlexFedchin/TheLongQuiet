# CLAUDE.md — The Long Quiet

First-person narrative game (three.js + Vite, packaged with Electron). See README.md for structure and commands.

## Working conventions (from the user — always follow)

1. **Test silently.** Never pop up windows or play sound while testing. Use the capture mode (`LQ_CAPTURE` env → off-screen, muted, non-focusable, no taskbar entry, fullscreen requests ignored):
   - `npm test` / `node scripts/test.mjs` — automated playthrough of all five days (fast-forwarded) + save/load round trip. Must end with `[TEST] DONE all passed`.
   - `node scripts/shots.mjs name "debug&…"` — screenshots into `captures/` (git-ignored). Look at them before claiming a visual change works.
   - `npm start` opens a visible window — that is for the user to play, don't use it for testing.
2. **Commit and push after every change**, without asking (remote `origin` = github.com/AlexFedchin/The-Long-Quiet, branch `main`).
3. **Report results as an Artifact page**, mostly visual (screenshots, before/after). Every page uses the game's style (dusk palette: deep plum `#1b1220` background, warm cream `#f4ead6` text, ember accent `#e8794a`, June orange `#ffb36b`; Josefin Sans headings with wide letter-spacing, Cormorant Garamond italic for captions) and its title starts with **"The Long Quiet — "**.

## Gotchas learned the hard way

- three.js caches shader programs by `onBeforeCompile.toString()`. Any material patched via `onBeforeCompile` whose source text is shared must set `customProgramCacheKey` (see grass.js, vegetation.js, terrain.js, `patchMaterial` in atmosphere.js) — otherwise materials silently share the wrong shader.
- In three r187 `vColor` is a vec4 in some paths: assign `vColor.rgb`.
- PCF shadow maps are depth textures with compare mode; sample with `sampler2DShadow` (used by the volumetric pass and dust motes).
- Terrain is a 2 m height grid (`layout.js`); `heightAt` matches the mesh triangles exactly. Trails get graded profiles (`gradeTrails`) — after map edits run `node scripts/dev/slopes.mjs` so trail grades stay well under the 125% climb limit.
- Story sequences are async; saving is blocked while `story.busy` or a dialogue is playing.
- Use `TIMING`/`wait` from `src/engine/timing.js` for any delay in story/UI so the automated test can fast-forward it.

## Local AI assets (voice + art)

Models and the CUDA Python envs live in the user's other project (`F:\LastBastion\last-bastion\scripts\{audio,art}\.cache`). RTX 3070 Ti, 8 GB — run TTS and SDXL one at a time.

- **Voices** (June, Daniel; Sam is the unvoiced player): `node scripts/voice/extract_lines.mjs` → `<venv-qwen>/python scripts/voice/record.py` (Qwen3-TTS VoiceDesign makes one reference per character, Base clones every line from it) → `<venv-qwen>/python scripts/voice/qa.py` (Whisper WER check, deletes failed takes) → re-run `record.py` until QA passes. Output: `public/voice/*.ogg` + `public/voice/lines.json` keyed `"J|text"`. Radio/tape processing is applied at runtime in `src/audio/voice.js`, so editing a line only needs that line re-recorded.
  `<venv-qwen>` = `F:\LastBastion\last-bastion\scripts\audio\.cache\venv-qwen\Scripts`.
- **Art**: `<venv-art>/python scripts/art/generate.py [shot]` → candidates in `scripts/art/.cache/out/` → chosen ones resized into `public/art/<shot>.jpg`. Textures draw a canvas fallback and swap the painting in when the file exists (`withArt` in `src/world/textures.js`). Never generate text in images; draw it on the canvas.
  `<venv-art>` = `F:\LastBastion\last-bastion\scripts\art\.cache\venv\Scripts`.
