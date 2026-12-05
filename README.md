<p align="center">
  <img src="public/icon.png" width="120" alt="The Long Quiet icon: a fire lookout over a lake at dusk">
</p>

<h1 align="center">T H E &nbsp; L O N G &nbsp; Q U I E T</h1>

<p align="center"><i>Kestrel Basin, Oregon. June 1989. Five days, four radio relays, one voice on channel 3.<br>And every night at nine, someone else on the line.</i></p>

<p align="center">
  <img src="public/art/keyart.jpg" alt="Mirror Lake at dusk, from the game">
</p>

<p align="center">
  <b>A first-person mystery set in the mountains, told over a handheld radio.</b><br>
  For Windows · plays in an evening · all screenshots are in-game
</p>

---

> *In the spring of 1989 you answer an ad in the back of the Bend Bulletin.*
> *"SEASONAL TECHNICIAN WANTED. Remote radio relay maintenance, Kestrel Basin. Cabin provided. Solitude guaranteed."*
> *After the year you've had, solitude sounds a lot like medicine.*
> *The woman on the phone says her name is June. She says the work is simple. She says the basin is beautiful this time of year.*
>
> ***She is right about one of those things.***

You are Sam. You have a cabin at the edge of the woods, a map, a flashlight, and a radio. The four relay towers that tie the basin to the outside world have been dead since the last maintenance cycle, and it's your job to bring them back, one a day.

June keeps you company on channel 3 from the Halvorsen fire lookout. She is funny, sharp, and lonely, and she seems to know the basin better than anyone should. She reads you the fire weather in the mornings and waits up for you at night.

Then the second relay comes back on, and you hear a man's voice on the frequency. He's counting, slowly, and talking to someone who isn't answering.

## Why you might like it

<table>
<tr>
<td width="50%"><img src="docs/media/cabin-dusk.jpg" alt="Kestrel Cabin at dusk"></td>
<td width="50%"><img src="docs/media/relay-b.jpg" alt="Relay B in a forest clearing"></td>
</tr>
<tr>
<td><b>A place, not a level.</b> One continuous basin you cross on foot: birch ridges, Mirror Lake, a burned forest, the empty town of Old Orrin beside a reservoir, a dam with a canyon and a waterfall below it, and an old mine in the northwest hills. There are no loading screens and no markers floating in the air. You find your way with a paper map, a compass, and your own eyes.</td>
<td><b>Real work with your hands.</b> Every relay is restored step by step. You swap the battery, open the cabinet, seat a new board, and tune the dial until the carrier locks in. In the evenings there's firewood to split and stack, a stove to light, a lamp to light, and a fire pit to sit by.</td>
</tr>
<tr>
<td><img src="docs/media/fog.jpg" alt="An old campsite in the flashlight beam, in fog"></td>
<td><img src="docs/media/storm.jpg" alt="The old dock in a rainstorm"></td>
</tr>
<tr>
<td><b>Light that tells the time.</b> A full day and night with a sun and moon that set behind the real ridgeline, volumetric light through the trees, ground mist at dawn, and fog banks that roll through the forest. Your flashlight casts real shadows, and so do the lantern and the campfire.</td>
<td><b>Weather with a mood.</b> Clear mornings, heat haze, a whole day lost to fog, and a storm on the last night. In the rain, puddles fill the ruts in the trails and the lake shivers.</td>
</tr>
<tr>
<td><img src="docs/media/cabin-night.jpg" alt="Inside the cabin at night, lamp and stove lit"></td>
<td><img src="docs/media/map.jpg" alt="The basin map with Sam's pocket watch"></td>
</tr>
<tr>
<td><b>A voice to come home to.</b> June is fully voiced, and so is Sam, his spoken lines and his private thoughts both. Talk to her about what you're looking at: aim at anything and press <kbd>R</kbd>. She has something to say about the old dock, the beaver dam, and the apple tree at the homestead. She keeps a wildlife log, asks you small favours, and talks with you as you walk.</td>
<td><b>A notebook that remembers.</b> Sam writes down what happens, what he found, what June asked him, and what he hasn't told her yet. Clues link up when you notice they belong together. Papers, letters and a child's drawings are yours to read, and your pocket watch sits beside the map.</td>
</tr>
<tr>
<td><img src="docs/media/campfire.jpg" alt="The cabin at blue hour with the fire pit lit"></td>
<td><img src="docs/media/canyon.jpg" alt="The canyon below Orrin Dam"></td>
</tr>
<tr>
<td><b>Things to wander off for.</b> A little girl's five hidden treasures, with a map that leads to them. Fishing off the dock, animals to spot through the field glasses, a weather station, a logging camp, a hunting stand, and a burned-out truck. None of it is required, and all of it adds to the story.</td>
<td><b>Choices that add up.</b> How honest you are with June, what you tell her, and what you keep to yourself all count. There are two endings, and the last choice only decides so much: the rest was decided by everything before it. Finishing the game unlocks every chapter for replaying.</td>
</tr>
</table>

<p align="center">
  <img src="docs/media/reservoir.jpg" width="49%" alt="Orrin Reservoir in the evening haze">
  <img src="docs/media/mine.jpg" width="49%" alt="The hills near the Kestrel Mine">
</p>

## What it is

| | |
|---|---|
| **Genre** | First-person narrative mystery / walking sim with light hands-on tasks |
| **Length** | Five in-game days; one evening to finish, longer if you go looking for things |
| **Platform** | Windows 10/11 (built on Electron; runs in a browser for development) |
| **Voices** | June, Sam and a third voice on the radio, all fully voiced |
| **Sound** | Real field recordings and foley (no synthesised effects), an acoustic score, and radio static processed live |
| **Saves** | Three manual slots, an autosave each morning, and a checkpoint at every new objective |
| **Accessibility** | Every key can be rebound, run can be held or toggled, there's a slow-walk key, subtitles for every line, and low/medium/high quality presets |

## Play it

**Get the game.** When a release is published, download `TheLongQuiet.exe` from this repository's **Releases** page. It's a single portable file with nothing to install. To build it yourself instead:

1. Install [Node.js 20+](https://nodejs.org).
2. Double-click **`start.bat`** to play from source (dependencies install the first time), or **`build-exe.bat`** to make `release/TheLongQuiet.exe` (portable) and `release/TheLongQuiet-Setup-1.0.0.exe` (installer with shortcuts).

> The exe isn't code-signed, because signing needs a paid certificate. The first time you run it, Windows SmartScreen may say *"Windows protected your PC"*. Click **More info → Run anyway**.

### Controls

| Key | Action |
|---|---|
| <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / mouse | walk / look |
| <kbd>Shift</kbd> / <kbd>Ctrl</kbd> | run (hold, or toggle in Settings) / walk slowly |
| <kbd>E</kbd> | interact (hold for repairs) |
| <kbd>R</kbd> | radio June about whatever you're looking at |
| Right mouse (hold) | field glasses |
| <kbd>M</kbd> | map and pocket watch |
| <kbd>J</kbd> or <kbd>Tab</kbd> | Sam's notebook |
| <kbd>F</kbd> | flashlight |
| <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> | choose a reply |
| <kbd>Enter</kbd> | skip a line / continue |
| <kbd>Esc</kbd> | pause: save, load, settings (rebind every key under Settings › Controls) |
| <kbd>F11</kbd> | fullscreen |
| <kbd>F8</kbd> | mark a moment for a bug report (saves a screenshot) |

### Found a bug?

Press **F8** when something looks wrong. The moment is marked in the game's log and a screenshot is saved next to it. Logs live in `%APPDATA%\The Long Quiet\logs\` (the newest 20 runs are kept). Send the `session-*.log` file and its `-mark*.png` screenshots along with your report. Saves are in `%APPDATA%\The Long Quiet\saves`.

## How it was made

*The Long Quiet* is built from scratch in **three.js**, inside a custom engine. The renderer handles volumetric light, terrain shadowing from the surrounding ridgeline, height fog with drifting banks, ambient occlusion and a painterly colour grade. **Vite** bundles it and **Electron** runs it.

- **Made in code.** The terrain, forests, cabin, relay towers, dam, mine and props are all generated in code. June's figure is a rigged, stylised character model, *Casual NPC Woman* by Stan (CC BY 4.0), recoloured for the game.
- **Recorded, not synthesised.** All sound effects and ambience are real recordings: CC0 and CC BY field recordings and foley from Freesound. The music is by Kevin MacLeod (CC BY 4.0).
- **Voices.** The voices were generated locally with open text-to-speech models (Chatterbox and VoxCPM2). Every line was directed for its emotional weight and checked with Whisper.
- **Paintings.** A handful of in-world paintings, photographs and children's drawings were generated locally with SDXL.

Full attributions are in [CREDITS.md](CREDITS.md) and in the game's end credits.

<details>
<summary><b>Development notes</b></summary>

```
npm install
npm start            # build + run in Electron
npm run dev          # browser dev server (saves go to localStorage)
npm test             # silent automated playthrough of all five days + save/load round trip
npm run dist         # portable exe + installer into release/
npm run icon         # regenerate the app icon (scripts/make-icon.mjs)
npm run debug-map    # top-down layout render → captures/map.png
```

Screenshots and videos render off-screen and muted:

```
node scripts/shots.mjs name "debug&poi=cabin&ox=8&oz=22&yaw=0.2&h=11&nohud"
LQ_SIZE=1920x1080 node scripts/dev/video.mjs name "debug&...&haul=1500" 27
node scripts/dev/logs.mjs          # summary of the newest play session log
```

```
electron/        Electron shell (window, saves on disk, capture/recording mode)
src/main.js      game orchestration: boot, title, input, interaction, save/load
src/engine/      renderer + post (volumetric light, AO, bloom, grade), fog, terrain shadow, timing
src/world/       layout & height field, terrain, water, vegetation, props, sites, June, sky, time of day
src/player/      first-person controller, collision, Sam's body
src/story/       script, story engine, side content, dialogue runner
src/audio/       ambience beds, foley, radio voice chain, music
src/ui/          HUD, menus, map + watch, notebook, papers, dials
scripts/         capture/test tools, sound, voice and art pipelines, model prep
```

The debug hash parameters, pipelines and conventions are documented in [CLAUDE.md](CLAUDE.md).

</details>

<p align="center"><br><i>Keep your radio on channel 3.</i></p>
