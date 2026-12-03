# Voices: The Long Quiet

## Casting (the rule for every narration, now and later)

Decided after the bake-off (Nov 2026): **Qwen3-TTS and IndexTTS lose on every line. Chatterbox classic wins calm lines, VoxCPM2 wins emotional ones.** The voice differs slightly between the two engines; with only two speaking characters that is acceptable.

1. **Grade every line 1–5** for how much emotion it should carry (`"grade"` in `direction.json`):
   - **1:** routine, chatty, light humour, directions ("Relay B today…", "Loud and clear, technician.")
   - **2:** mild colour: wistful, curious, a little tired, gentle teasing with weight under it
   - **3:** clearly emotional but held together: guarded, evasive, guilty, grave, tender about Lily
   - **4:** strong: fear, pleading, grief close to the surface, haunted radio voices, Daniel's confession
   - **5:** breaking: crying, horror, the shaft, "I've got her", Daniel's last words
2. **Engine by grade** (`CAST` / `engine_for` in `common.py`):
   - **1–2 → Chatterbox classic** (`engines/chatterbox.py --classic`; per-line `exaggeration`, default 0.5)
   - **3–5 → VoxCPM2** (`engines/voxcpm.py`); every one of these lines needs a `style` (a plain-English acting direction, e.g. "whispering, dazed, peaceful and broken")
   - **Exception: Sam (`S` and `T`) is VoxCPM2 at every grade** (`CAST_WHO` in `common.py`; Dec 2026, the user found his Chatterbox lines robotic). His grade 1–2 lines still need a `style`, kept light so the read stays understated: small words ("dry, a little tired", "curious, friendly", thoughts prefixed "quietly to himself, inner thoughts, close to the microphone; "), never strong emotions.
   - **Sam's everyday lines (grade 1–3) are read relaxed and nonchalant** (Dec 2026: with style directions alone he came out pushed, close to shouting). Those lines carry `"voxcpm_mode": "prompt"` (VoxCPM2 also continues from `refs/sam.wav` and its transcript, so the read inherits the reference's easy delivery), `"voxcpm_cfg": 1.5`, a style starting "relaxed and nonchalant, calm, laid-back, soft conversational voice, not loud" (grade 3: "calm and contained, low voice, held back, not loud; " + the hint), and `"calm_pick": true`: `use.py --cast` then takes, of the takes with a clean transcript (WER ≤ 0.12), the darkest one (lowest spectral centroid; a pushed voice is brighter). Only grade 4–5 moments get the full emotional direction.
   - `"engine": "<name>"` on a line overrides the rule. Use it rarely, and only after listening.
3. **Never use Qwen3-TTS or IndexTTS for game lines.** `record.py` stays only because it designed the reference voices in `.cache/refs/`, which both engines clone.
4. **When in doubt between 2 and 3, ask whether the line has a subtext the player should hear.** If yes, it's a 3 (VoxCPM2). If a dry, flat delivery is fine, it's a 2 (Chatterbox).

Characters: June (`J`), Daniel (`D`) and Sam, the player (`S` for what he says, including the reply the player picks; `T` for his thoughts, played dry and close in the game). Sam's reference voice was designed with `record.py --only sam --refs-only` (Qwen VoiceDesign, reference only).

For new or changed lines: run `extract_lines.mjs`, give each new line a `grade` (plus a `style` if grade ≥ 3), then:

```powershell
node scripts/voice/extract_lines.mjs
scripts\voice\.cache\tools\venv-chatterbox\Scripts\python scripts\voice\engines\chatterbox.py --classic --cast
scripts\voice\.cache\tools\venv-voxcpm\Scripts\python scripts\voice\engines\voxcpm.py --cast
<venv-qwen>\python scripts\voice\qa.py --engine chatterbox-classic   # deletes failed takes; re-run the engine to replace them
<venv-qwen>\python scripts\voice\qa.py --engine voxcpm
<venv-qwen>\python scripts\voice\use.py --cast                       # best QA take per line -> .cache/takes/ -> export
<venv-qwen>\python scripts\voice\pauses.py                           # align + export with punctuation-shaped pauses
```

`--cast` records 3 takes per line; `use.py --cast` keeps the one with the lowest Whisper word error (ties go to take 0). To swap a take you dislike, delete its file and re-run, or point the line at another take with `--picks`.

Python needs the Windows certificate store on this PC (TLS is intercepted): the engine venvs have `pip-system-certs`; for `uv` set `UV_NATIVE_TLS=1`.

---

# Background: the alternatives that were compared

The game's voices are currently Qwen3-TTS (`record.py`): one designed reference per character, every line cloned from it. That keeps the voice consistent, but every line is cloned from the same calm reference, so grief, fear and tears all come out flat.

This folder has four alternatives, all chosen to run on an **RTX 3070 Ti (8 GB)**. None of them needs you to record anything. They plug into the same pipeline: same `lines.json`, same reference voices, Whisper QA and export to `public/voice/`. They write candidate takes next to the current ones without replacing them, so you can compare first.

| | Engine | What it gives | GPU memory | License |
|---|---|---|---|---|
| 1 | **IndexTTS 2.5** (bilibili) | Voice and emotion are separate controls: June's voice + "sad 0.7", or + an emotional clip by any voice. Has a speed control. | not published; bf16, should fit | bilibili Model Use License |
| 2 | **Chatterbox Turbo** (Resemble AI) | Real nonverbal sounds from tags in the text: `[sigh]` `[sniff]` `[gasp]` `[chuckle]` `[laugh]` `[groan]` `[cough]` `[clear throat]`. | small (350M) | MIT |
| 3 | **VoxCPM2** (OpenBMB, 2B) | Clones the voice and follows a plain-English direction per line: "(crying, almost whispering, trembling)". 48 kHz output. | ~8 GB (their table) | Apache-2.0 |
| 4 | **Step-Audio-EditX** (StepFun, 3B) | **Edits the current Qwen takes**: "sadder" (repeat to make it stronger), "whisper", "slower", plus sighs, breaths and laughs inserted into the existing take. The voice stays exactly as it is now. | ~6–8 GB with the 4-bit model | Apache-2.0 |

Option 4 is the most direct fix for flat lines, because voice consistency is guaranteed. Its catch: it runs on vLLM, which is Linux-only, so on Windows it needs WSL2.

**Considered and left out:**
- **Higgs Audio v2/v3, Fish Audio S2-Pro / Drama 3:** very expressive, but 24 GB+ (their own docs).
- **Dia / Dia2:** the voice drifts between lines and its nonverbal cues are unreliable.
- **Maya1:** has emotion tags, but no cloning, and users report tags read aloud; ~8–16 GB.
- **CosyVoice 3 (0.5B):** fits easily, but its emotion instructions are mostly shown for Chinese, and its demo ignores instructions in fast-clone mode.
- **Seed-VC:** needs you to record each line.

## Acting notes: `direction.json`

One file drives all engines. Per line (keyed by id from `.cache/lines.json`):

- `note`: what the line should feel like (shown on the comparison page; IndexTTS can also use it with `--emo-text`)
- `emotion` + `alpha`: IndexTTS emotion mix (`happy angry sad afraid disgusted melancholic surprised calm`)
- `emo_ref`: optional emotional reference clip for IndexTTS, `.cache/emo/<file>.wav`. Any voice works, e.g. a crying take from another engine you liked.
- `pace`: IndexTTS speed (1.3 = 30% slower)
- `tagged`: the line with Chatterbox tags. Step-Audio-EditX inserts the nearest sound it has (`[sniff]`→breath, `[gasp]`→inhale).
- `exaggeration` / `cfg`: Chatterbox classic
- `style`: VoxCPM2 direction in plain English
- `edit`: Step-Audio-EditX edit chain, e.g. `["sad", "sad", "whisper"]`. Emotions: `happy angry sad fear surprised depressed empathy coldness embarrass …`; styles: `whisper gentle older serious deeply murmur …`; speed: `slower`, `more slower`.

`bakeoff` lists 12 lines that range from warm and teasing to sobbing. Those are generated by default. `defaults` covers every other line.

## Setup (on the GPU PC, once)

Everything goes in `scripts/voice/.cache/tools/` (git-ignored). Run commands from the repo root.

**1. IndexTTS 2.5** (Windows)

```powershell
git clone https://github.com/index-tts/index-tts scripts\voice\.cache\tools\index-tts
cd scripts\voice\.cache\tools\index-tts
pip install -U uv
uv sync --extra webui          # skip --all-extras on Windows (DeepSpeed rarely installs there)
uv tool install huggingface-hub
hf download IndexTeam/IndexTTS-2.5 --local-dir=checkpoints
cd ..\..\..\..\..
```

A few small helper models download on the first run. Needs CUDA Toolkit 12.8+ if the install complains. If it runs out of memory, use the older IndexTTS-2: `hf download IndexTeam/IndexTTS-2 --local-dir=checkpoints_2` and set `INDEXTTS_VERSION=2`.

**2. Chatterbox Turbo** (Windows)

```powershell
py -3.11 -m venv scripts\voice\.cache\tools\venv-chatterbox
scripts\voice\.cache\tools\venv-chatterbox\Scripts\pip install torch==2.6.0 torchaudio==2.6.0 --index-url https://download.pytorch.org/whl/cu124
scripts\voice\.cache\tools\venv-chatterbox\Scripts\pip install chatterbox-tts soundfile
```

Weights download to the Hugging Face cache on the first run (or set `CHATTERBOX_CKPT` to a local folder).

**3. VoxCPM2** (Windows; Python 3.10–3.12)

```powershell
py -3.11 -m venv scripts\voice\.cache\tools\venv-voxcpm
scripts\voice\.cache\tools\venv-voxcpm\Scripts\pip install torch torchaudio --index-url https://download.pytorch.org/whl/cu124
scripts\voice\.cache\tools\venv-voxcpm\Scripts\pip install voxcpm soundfile huggingface-hub
scripts\voice\.cache\tools\venv-voxcpm\Scripts\hf download openbmb/VoxCPM2 --local-dir scripts\voice\.cache\tools\VoxCPM2
```

On Windows the script turns off torch.compile (it needs Triton).

**4. Step-Audio-EditX** (WSL2 Ubuntu; the repo is under `/mnt/f/...`)

```bash
cd /mnt/f/<path to repo>
git clone https://github.com/stepfun-ai/Step-Audio-EditX scripts/voice/.cache/tools/Step-Audio-EditX
cd scripts/voice/.cache/tools/Step-Audio-EditX && pip install -U uv && uv sync && uv pip install soundfile && cd -
cd scripts/voice/.cache/tools
git lfs install
git clone https://huggingface.co/stepfun-ai/Step-Audio-Tokenizer
git clone https://huggingface.co/stepfun-ai/Step-Audio-EditX-AWQ-4bit
cd -
```

WSL2 sees the NVIDIA GPU through the normal Windows driver; nothing extra to install on the Windows side. If vLLM still runs out of memory, lower `STEPEDIT_GPU_UTIL` (default 0.1) or close other GPU programs.

## Generate and compare

```powershell
node scripts/voice/extract_lines.mjs                      # as before

# 1. IndexTTS: 3 takes of each bake-off line
uv run --project scripts\voice\.cache\tools\index-tts python scripts\voice\engines\indextts.py
uv run --project scripts\voice\.cache\tools\index-tts python scripts\voice\engines\indextts.py --emo-text   # emotion from the note instead

# 2. Chatterbox
scripts\voice\.cache\tools\venv-chatterbox\Scripts\python scripts\voice\engines\chatterbox.py              # Turbo with [tags]
scripts\voice\.cache\tools\venv-chatterbox\Scripts\python scripts\voice\engines\chatterbox.py --classic    # exaggeration knob

# 3. VoxCPM2
scripts\voice\.cache\tools\venv-voxcpm\Scripts\python scripts\voice\engines\voxcpm.py
```

```bash
# 4. Step-Audio-EditX, in WSL (edits .cache/takes/, or .cache/takes_qwen/ once use.py has replaced some)
uv run --project scripts/voice/.cache/tools/Step-Audio-EditX python scripts/voice/engines/stepedit.py
```

```powershell
# optional: Whisper check of the candidates (bad takes are deleted; rerun the engine to replace them)
<venv-qwen>\python scripts\voice\qa.py --engine indextts

node scripts/voice/bakeoff.mjs        # -> scripts/voice/.cache/bakeoff.html, open it in a browser
```

Each engine accepts `--all` (every line, 1 take each), `--ids a,b`, `--only june|daniel|sam`, `--takes N` and `--force`. Runs pick up where they left off, so a deleted take is regenerated on the next run. Run engines one at a time: each one needs most of the GPU.

The comparison page puts the current Qwen3 take first, then every candidate with its Whisper score. Pick one per line, press **Save picks**, and move the downloaded `picks.json` into `scripts/voice/.cache/`.

## Pauses (applies to every engine, including Qwen3)

TTS tends to put the same ~0.5 s after every sentence and sometimes none at all, and gives "..." no more time than a full stop. `pauses.py` fixes that at export. It keeps the model's own pauses where they fit the punctuation, lengthens "...", written beats (". ...") and all of Daniel's pauses, inserts missing ones, and adds a short lead-in to lines written as "...I heard it." It finds the word boundaries with Whisper word timestamps (cached in `.cache/align/`). Speech is never stretched; only silence is added or removed.

```powershell
<venv-qwen>\python scripts\voice\pauses.py              # align new takes, then export with retimed pauses
<venv-qwen>\python scripts\voice\pauses.py --no-retime  # raw export, to compare
```

Per line in `direction.json`: `"pauses": [1.1, 0.3]` sets the pauses in order, and `"lead": 0.4` sets the silence before the first word.

## Put the chosen takes in the game

```powershell
<venv-qwen>\python scripts\voice\use.py --picks              # the takes you picked on the page
<venv-qwen>\python scripts\voice\use.py --engine stepedit    # or: one engine for everything (take 0, or --take N)
```

This copies the chosen takes into `.cache/takes/`, backs up the Qwen3 takes once to `.cache/takes_qwen/`, and re-exports `public/voice/*.ogg` + `lines.json`. The game's radio/tape processing applies as before. `--dry` shows what would change without changing anything.

## Tips

- **The reference voice matters.** Options 1–3 clone `.cache/refs/june.wav` / `daniel.wav` (the 5–7 s Qwen-designed voices). A longer reference (10–20 s) usually clones better. Joining two or three good Qwen takes into one file works.
- **Engines can be combined.** A crying take from Step-Audio-EditX or Chatterbox can be the `emo_ref` for IndexTTS on similar lines.
- **The edit chain is the main control for Step-Audio-EditX.** One `sad` is subtle and three is heavy. `whisper` usually needs two passes.
