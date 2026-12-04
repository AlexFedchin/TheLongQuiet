// Every sound and piece of music in the game, with where it came from and how it is cut.
//   src  'fs:<id>'     Freesound sound (HQ preview). License verified from its page on download; CC0 / CC BY only.
//        'im:<Title>'  Kevin MacLeod, incompetech.com (CC BY 4.0).
//   type 'loop'    seamless loop of `dur` s (crossfade `xf`), RMS-normalized to `level` dBFS
//        'music'   excerpt or whole piece, RMS-normalized, optional fades
//        'shot'    one cut [start, start+dur], peak-normalized
//        'phrases' up to `n` separate events found by an activity detector (birds, thunder, creaks)
//        'slices'  up to `n` short hits found by onset detection (footsteps, clicks), `len` s each
//        'ir'      impulse response for a convolver: leading silence trimmed, stereo, `dur` s
//   hp / lp   high/low-pass (Hz) before cutting; mono defaults to true except loops/music.
//   drop      indices of detected events to discard (checked by ear-less spectrogram review)
export const SOURCES = [
  // ---------------------------------------------------------------- ambience beds
  { id: 'wind', src: 'fs:321412', type: 'loop', start: 20, dur: 40, xf: 4, hp: 120 },
  { id: 'leaves', src: 'fs:444921', type: 'loop', start: 1, dur: 44, xf: 4 },
  { id: 'creek', src: 'fs:231536', type: 'loop', start: 0, dur: 32, xf: 3 },
  { id: 'lake', src: 'fs:614299', type: 'loop', start: 10, dur: 40, xf: 4 },
  { id: 'rain', src: 'fs:536843', type: 'loop', start: 1, dur: 38, xf: 4 }, // rain on the forest floor and leaves (rain_in is the cabin roof)
  { id: 'rain_in', src: 'fs:521773', type: 'loop', start: 10, dur: 40, xf: 4 },
  { id: 'room', src: 'fs:744447', type: 'loop', start: 5, dur: 24, xf: 4 },
  { id: 'mine', src: 'fs:740041', type: 'loop', start: 30, dur: 40, xf: 4 },
  { id: 'static', src: 'fs:50750', type: 'loop', start: 27, dur: 16, xf: 2 },
  { id: 'drone', src: 'fs:467026', type: 'loop', start: 2, dur: 40, xf: 6 },
  { id: 'fire', src: 'fs:532191', type: 'loop', start: 5, dur: 30, xf: 3 },
  { id: 'crickets', src: 'fs:333221', type: 'loop', start: 20, dur: 40, xf: 4, hp: 1500 },
  { id: 'frogs', src: 'fs:503211', type: 'loop', start: 20, dur: 40, xf: 4, hp: 300 },

  // ---------------------------------------------------------------- wildlife & weather
  { id: 'bird_thrush', src: 'fs:702167', type: 'phrases', n: 4, min: 0.8, max: 4, hp: 1200, dn: 18 }, // hermit thrush (the old take was mostly tent-muffled hiss)
  { id: 'bird_chickadee', src: 'fs:458512', type: 'shot', start: 0, dur: 3, hp: 1500 },
  { id: 'bird_wren', src: 'fs:734533', type: 'phrases', n: 5, min: 0.8, max: 5, hp: 1500 }, // close wren song, quiet background (replaced a noisy warbler)
  { id: 'bird_sparrow', src: 'fs:171463', type: 'phrases', n: 4, min: 0.8, max: 4, hp: 1500 },
  { id: 'bird_finch', src: 'fs:574281', type: 'phrases', n: 4, min: 0.8, max: 4, hp: 1500 },
  { id: 'owl', src: 'fs:479588', type: 'phrases', n: 2, min: 1, max: 6, hp: 150, gap: 0.9 },
  { id: 'woodpecker', src: 'fs:867542', type: 'shot', start: 1.2, dur: 1.8, hp: 300, fadeOut: 0.4 },
  { id: 'creak_tree', src: 'fs:554651', type: 'phrases', n: 4, min: 0.8, max: 5, hp: 120 },
  { id: 'thunder_near', src: 'fs:446753', type: 'shot', start: 0, dur: 14, fadeOut: 4 },
  { id: 'thunder_mid', src: 'fs:244053', type: 'shot', start: 0, dur: 15, fadeOut: 3 },
  { id: 'thunder_far', src: 'fs:128497', type: 'shot', start: 0, dur: 26, fadeOut: 8 },

  // ---------------------------------------------------------------- footsteps
  { id: 'step_grass', src: 'fs:206030', type: 'slices', n: 8, len: 0.4 },
  { id: 'step_leaves', src: 'fs:274833', type: 'slices', n: 8, len: 0.45 },
  { id: 'step_dirt', src: 'fs:264469', type: 'slices', n: 8, len: 0.4 },
  { id: 'step_gravel', src: 'fs:274832', type: 'slices', n: 8, len: 0.45 },
  { id: 'step_wood', src: 'fs:459970', type: 'slices', n: 8, len: 0.4 },
  { id: 'step_water', src: 'fs:265582', type: 'slices', n: 8, len: 0.55 },
  { id: 'step_rock', src: 'fs:459964', type: 'slices', n: 8, len: 0.35, hp: 180, drop: [4, 5] }, // hard, dry contact; high-passed so it doesn't read as hollow wood (earlier picks read as wood, then gravel)
  { id: 'step_ash', src: 'fs:384082', type: 'slices', n: 8, len: 0.4 },

  // ---------------------------------------------------------------- foley
  { id: 'door_open', src: 'fs:219499', type: 'shot', start: 0, dur: 1.0 },
  { id: 'door_close', src: 'fs:266682', type: 'shot', start: 0, dur: 0.7 },
  { id: 'trunk', src: 'fs:573654', type: 'shot', start: 0, dur: 2.3 },
  { id: 'match', src: 'fs:248236', type: 'shot', start: 0, dur: 4, fadeOut: 1.5 },
  { id: 'pump', src: 'fs:588629', type: 'shot', start: 0, dur: 6, fadeOut: 1 },
  { id: 'pour', src: 'fs:658711', type: 'shot', start: 0, dur: 5, fadeOut: 1 },
  { id: 'page', src: 'fs:136778', type: 'shot', start: 0, dur: 1.2 },
  { id: 'map', src: 'fs:447931', type: 'shot', start: 0, dur: 1.4 },
  { id: 'creak_wood', src: 'fs:377552', type: 'shot', start: 0, dur: 0.9 },
  { id: 'brush', src: 'fs:117884', type: 'slices', n: 8, len: 0.9, hp: 150 }, // pushing through bushes (one continuous take: cut at onsets)
  { id: 'bed_creak', src: 'fs:444389', type: 'shot', start: 0, dur: 0.75, fadeOut: 0.3 },
  { id: 'sheets', src: 'fs:444405', type: 'shot', start: 0, dur: 3.2, fadeOut: 1.0 },
  { id: 'clock', src: 'fs:237210', type: 'loop', start: 2, dur: 12, xf: 1 },
  { id: 'valve', src: 'fs:339184', type: 'shot', start: 0, dur: 3, fadeOut: 0.8 },
  { id: 'chop', src: 'fs:452554', type: 'shot', start: 0, dur: 0.9, fadeOut: 0.2 },
  { id: 'sizzle', src: 'fs:353124', type: 'shot', start: 3, dur: 5, fadeIn: 0.3, fadeOut: 1.5 },
  { id: 'yawn', src: 'fs:240139', type: 'shot', start: 0.15, dur: 3.3, fadeOut: 0.5 },
  { id: 'groan', src: 'fs:803168', type: 'phrases', n: 4, min: 0.25, max: 2.5 }, // effort: hauling June up the shaft
  { id: 'sigh', src: 'fs:656753', type: 'shot', start: 1.85, dur: 1.25, fadeIn: 0.05, fadeOut: 0.7, dn: 24 }, // a relieved exhale, sitting down on the bed
  { id: 'rope_creak', src: 'fs:676988', type: 'phrases', n: 4, min: 0.2, max: 3 }, // rope creaking under load
  { id: 'rope_tight', src: 'fs:137711', type: 'phrases', n: 6, min: 0.2, max: 3 }, // rope drawn tight through the hands
  { id: 'cloth', src: 'fs:481075', type: 'slices', n: 8, len: 1.1, hp: 120 }, // clothes moving: sitting, standing, lying down
  { id: 'cloth_walk', src: 'fs:788342', type: 'slices', n: 8, len: 0.5 }, // jacket brushing while walking
  { id: 'phone', src: 'fs:616840', type: 'phrases', n: 1, min: 0.3, max: 3 },
  { id: 'flashlight', src: 'fs:457463', type: 'shot', start: 0, dur: 0.25 },
  { id: 'lamp', src: 'fs:541762', type: 'shot', start: 0, dur: 1.1 },
  { id: 'lantern', src: 'fs:516740', type: 'slices', n: 3, len: 0.6 },
  { id: 'tape_button', src: 'fs:403247', type: 'slices', n: 4, len: 0.35 },
  { id: 'ratchet', src: 'fs:551497', type: 'slices', n: 6, len: 0.12 },
  { id: 'relay', src: 'fs:131599', type: 'shot', start: 0, dur: 2.3 },
  // relay repair: small hand-tool-on-metal sounds (tinkering, a tool room's clinks) (replaced the ratchet loop), the hum of a working relay
  { id: 'repair_clank', src: 'fs:565602', type: 'phrases', n: 8, min: 0.08, max: 0.9, gap: 0.06, hp: 220 },
  { id: 'repair_tink', src: 'fs:864409', type: 'phrases', n: 8, min: 0.08, max: 1.0, gap: 0.08, hp: 150 },
  { id: 'hum', src: 'fs:453444', type: 'loop', start: 2, dur: 10, xf: 2, hp: 45, level: -22 },
  { id: 'pickup', src: 'fs:667271', type: 'shot', start: 0, dur: 1.2 },
  { id: 'squelch_open', src: 'fs:321905', type: 'shot', start: 0, dur: 0.6 },
  { id: 'squelch_close', src: 'fs:524205', type: 'shot', start: 0, dur: 1.2 },
  { id: 'ui_click', src: 'fs:380137', type: 'shot', start: 0, dur: 0.3 },
  { id: 'ui_hover', src: 'fs:160678', type: 'shot', start: 0, dur: 0.12 },

  // ---------------------------------------------------------------- impulse responses (convolution reverbs)
  { id: 'ir_cabin', src: 'fs:465296', type: 'ir', dur: 0.6 },
  { id: 'ir_mine', src: 'fs:345344', type: 'ir', dur: 2.5 },
  { id: 'ir_forest', src: 'fs:463610', type: 'ir', dur: 3 },

  // ---------------------------------------------------------------- music (OpenGameArt + Kevin MacLeod)
  // Music in the mood of Alcest's "Protection (Acoustic)": slow, layered guitars, quiet openings that swell, few drums.
  // bbatv, "PEACE is king here." (post-rock inspired, CC BY 3.0); SpringySpringo's ambient solo guitar interludes and
  // migfus20's emotional guitar (CC BY 4.0), all from OpenGameArt.
  { id: 'music_title', src: "oga:peace-is-king-here/08%20%2C%20isn%27t%20the%20rain%20nice%20today_%201_0.mp3", title: "...isn't the rain nice today?", type: 'music', level: -20 },
  { id: 'music_intro', src: 'oga:peace-is-king-here/04%20a%20long%20night%2C%201.mp3', title: 'a long night,', type: 'music', start: 0, dur: 125, fadeOut: 12, level: -20 }, // quiet for 70 s, swells under the last shots and title card
  { id: 'music_cassette', src: 'oga:emotional-guitar-music/658151_migfus20_emotional-guitar-music_0.mp3', title: 'Emotional Guitar Music', type: 'music', level: -20 },
  { id: 'music_search', src: 'im:Lightless Dawn', type: 'music', level: -21 }, // day 5: the run through the storm to the mine, calling June
  { id: 'cue_warm', src: 'oga:ambient-solo-guitar-interludes/music3_2.mp3', title: 'Ambient Solo Guitar Interlude 3', type: 'music', start: 0, dur: 18, fadeOut: 5, level: -22 },
  { id: 'cue_gentle', src: 'oga:ambient-solo-guitar-interludes/music4_2.mp3', title: 'Ambient Solo Guitar Interlude 4', type: 'music', start: 0, dur: 20, fadeOut: 6, level: -22 },
  { id: 'cue_uneasy', src: 'im:Measured Paces', type: 'music', start: 0, dur: 20, fadeOut: 6, level: -22 },
  { id: 'cue_dark', src: 'im:Dark Times', type: 'music', start: 1, dur: 22, fadeOut: 7, level: -22 },
  { id: 'cue_sting', src: 'im:Trepidation', type: 'music', start: 2.4, dur: 7, fadeOut: 3, level: -20 },
  { id: 'cue_ending', src: 'oga:peace-is-king-here/03%20That%20feeling%20you%20give%20me.%201.mp3', title: 'That feeling you give me.', type: 'music', start: 0, dur: 110, fadeOut: 12, level: -22 }, // soft under June's goodbye and the epilogue, swelling at ~50 s
];
