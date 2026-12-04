// THE LONG QUIET — script data: chapters, notes, reports.
// Speakers: J = June (radio), S = you (Sam, over radio), T = your thoughts, D = Daniel (through static), N = narration

export const CHAPTERS = {
  1: { title: 'Relay', date: 'Tuesday, June 13, 1989', hour: 16.15, weather: 'clear' },
  2: { title: 'Mirror Lake', date: 'Wednesday, June 14, 1989', hour: 8.4, weather: 'clear' },
  3: { title: 'The Guard Station', date: 'Thursday, June 15, 1989', hour: 9.2, weather: 'hazy' },
  4: { title: 'Fog', date: 'Friday, June 16, 1989', hour: 7.3, weather: 'fog' },
  5: { title: 'The Long Quiet', date: 'Saturday, June 17, 1989', hour: 2.6, weather: 'storm' },
};

export const PROLOGUE = [
  'In the spring of 1989 you answer an ad in the back of the Bend Bulletin.',
  '"SEASONAL TECHNICIAN WANTED. Remote radio relay maintenance, Kestrel Basin. Cabin provided. Solitude guaranteed."',
  'After the year you\'ve had, solitude sounds a lot like medicine.',
  'The woman on the phone says her name is June. She says the work is simple. She says the basin is beautiful this time of year.',
  'She is right about one of those things.',
];

export const EPILOGUE = [
  'Search and Rescue reached the Kestrel Mine on the morning of June 18, 1989.',
  'The remains of Lily Ash, aged eight, were recovered from the bottom of the shaft.\nThe man in the chair was identified as Daniel Ash by his wedding ring.',
  'June Ash was never found.',
  'The Kestrel Basin relay network was dismantled that autumn.',
  'Some nights, truckers on Highway 20 still swear they pick up a man\'s voice on channel 3.\nCounting.\nWaiting for someone to answer.',
];

export const NOTES = {
  assignment_note: {
    title: 'Assignment Letter',
    style: 'typed',
    pages: [
      `KESTREL BASIN COMMUNICATIONS PROJECT
Seasonal Technician — Assignment

Welcome to Kestrel Cabin.

Four radio relay stations in the basin (A through D) have been offline since the last maintenance cycle. Your task this week is to restore each to working order. Replacement boards are stocked in the cabinet at every site.

  RELAY A — Birch Ridge, west of the cabin
  RELAY B — Mirror Lake, north shore
  RELAY C — Above the old Kestrel Creek guard station
  RELAY D — Orrin Dam control house

Your handheld radio is on the table. Keep it on you at all times. Channel 3 reaches the Halvorsen Lookout.

Check in daily.

— J. Hollis, Coordinator`,
    ],
  },
  lily_drawing: {
    title: "A Child's Drawing",
    style: 'hand',
    // page 1 is the drawing itself (crayon, drawn in src/ui/paper.js), page 2 its back, in an adult's pencil
    pages: [
      { draw: 'lily' },
      { style: 'pencil', text: `Lil —
If you find this, STAY PUT.
Keep your radio on channel 3.
Dad's coming.
— D.` },
    ],
  },
  logbook: {
    title: 'Logbook — D. Ash, 1979',
    style: 'hand',
    pages: [
      `June 2, 1979
Kestrel relay maintenance, season three. Brought Lil this year. June doesn't like it. "A relay tower is no place for an eight-year-old, Daniel." Lil says she's my assistant. She has already named all four towers. A is Alfred.`,
      `June 19
Relay B fried again — lightning. Lil found a mule deer skull by the lake and wants to keep it. Told her only if she carries it herself. She carried it four miles.

July 7
Bad week. More than I should have. Lil made pancakes on the stove. Burnt. Best I ever had.`,
      `July 22
Lil is gone.
She was at the campsite this morning.
Searched until dark. Sheriff's people come tomorrow.`,
      `July 30
They're dragging the lake. They say a kid that age, near water. I told them she knows to stay away from the water. I told them.

August 14
Search suspended. June won't speak to me. She says I wasn't watching. She's right.`,
      `September 2
The relays stay on. If Lil is out there with the little Motorola I gave her, she will hear me. Channel 3. Every night at nine.

I'll keep talking until she answers.`,
    ],
  },
  circled_map: {
    title: 'Your Map',
    style: 'hand',
    pages: [
      `[Your basin map has been unfolded on the table and weighted with your coffee mug. Someone has drawn a thick red circle around the old Kestrel Mine, in the northwest hills.]

Beside it, in the same red marker:

HERE?
146.52 — 9 PM

[The handwriting is small and slanted. It isn't yours.]`,
    ],
  },
  records_box: {
    title: 'Records Box',
    style: 'typed',
    pages: [
      `THE BEND BULLETIN — August 15, 1979

SEARCH FOR MISSING GIRL SUSPENDED

KESTREL BASIN — After twenty-four days, Deschutes County officials have suspended the search for Lily Ash, 8, who vanished July 22 from a campsite near Mirror Lake.

Her father, Daniel Ash, a seasonal radio technician, told investigators he left the girl alone for "less than an hour." Divers searched Mirror Lake for three weeks.

"She is still out there," said the girl's mother, June Ash, who has criticized the decision. "Somebody is not telling the truth."`,
      `U.S. DEPARTMENT OF AGRICULTURE — FOREST SERVICE
Deschutes National Forest — Memorandum, March 3, 1981

SUBJECT: Kestrel Basin relay network

1. The Kestrel Basin relay network (Relays A–D) is hereby DECOMMISSIONED. No further maintenance is authorized or funded.

2. Seasonal technician D. Ash has not been seen since October 1980. Basin search negative.

3. Halvorsen Lookout to be staffed on a volunteer basis by Mrs. J. Ash, at her own request.`,
    ],
  },
  unsent_letter: {
    title: 'Unsent Letter',
    style: 'hand',
    pages: [
      `M —

I started this letter six times. I'm out of paper so this one is going to have to be it.

I'm not running away. I know that's what you think. I just need to be somewhere quiet enough that I can hear myself think about it. About us. About the house.

There's a job in the mountains. Fixing radios. Can you believe that? Me, fixing anything.

I'll write when I've figured out what to say.`,
    ],
  },
  final_tape: {
    title: 'Cassette — "FOR JUNIE"',
    style: 'typed',
    pages: [`[A cassette in the deck. On the label, in pencil: FOR JUNIE. The tape is rewound to the start.]`],
  },
  tape_shelf: {
    title: 'Tapes',
    style: 'hand',
    pages: [
      `[Dozens of cassettes, labeled in the same careful pencil.]

LIL #1 — 9/2/79
LIL #2 — 9/3/79
LIL #3 — 9/4/79
...
LIL #388 — 10/1/80

[The last one is unlabeled.]`,
    ],
  },
  book_birds: {
    title: 'Birds of the Cascades',
    style: 'typed',
    pages: [
      `HERMIT THRUSH (Catharus guttatus)

A shy bird of the forest floor, more often heard than seen. Its song is a single clear note followed by a spiralling, flute-like cascade, usually at dusk.

[In the margin, in pencil: "Heard one at the lake 6/19 — L. says it sounds like a spaceship." Underlined twice.]`,
      `GRAY JAY (Perisoreus canadensis)

Bold and curious. Known to campers as the "camp robber" for its habit of taking food from tables and even from hands.

[Pencil: "Took Lil's whole pancake. She forgave him."]`,
    ],
  },
  book_manual: {
    title: 'Relay Maintenance Manual',
    style: 'typed',
    pages: [
      `U.S.F.S. VHF RELAY STATION — FIELD MANUAL (rev. 1976)

Section 4: Restoring a station after outage
  1. Inspect the solar array and battery bank.
  2. Replace the receiver board (part RX-12).
  3. Confirm carrier on CH 3 (146.52 MHz).
  4. Log the date and your initials inside the cabinet door.

A relay will retransmit ANY carrier it receives on channel 3. Stations left powered unattended may relay unexpected signals across the basin.`,
    ],
  },
  book_lily: {
    title: 'The Little Lighthouse',
    style: 'hand',
    pages: [
      `[A thin children's picture book. A red lighthouse on the cover, a small boat beneath it.]

"Every night the little lighthouse turned on its light, so the boats would always know the way home."`,
      `[Inside the front cover, in crayon:]

THIS BOOK BELONGS TO
LILY ASH
AGE 7

[Underneath, in an adult's hand: "Reading #34. She makes me do all the voices."]`,
    ],
  },
  corkboard: {
    title: 'Notices',
    style: 'typed',
    pages: [
      `RELAY SCHEDULE (posted 1979)
  A — Birch Ridge ........ check monthly
  B — Mirror Lake ........ check monthly
  C — Guard Station ...... check monthly
  D — Orrin Dam .......... check monthly

EMERGENCY: Channel 3 · 146.52 · Halvorsen Lookout monitors 24 hrs.

[A yellow note, newer:] BEARS ARE ACTIVE. STORE FOOD IN THE TIN.

[A fishing licence stub: OREGON ANGLING, 1979, ASH, DANIEL R.]

[A note in black ink:] Tech — pump sticks, prime it twice. — J.

[A polaroid, faded nearly white: two people and a very small third one, standing on a dock. On the border: "the dock, 78".]`,
    ],
  },
  radio_log: {
    title: 'Station Log — Kestrel Base',
    style: 'hand',
    pages: [
      `[Pencil, a cramped slanting hand. Every entry initialled D.A.]

6/04/79  A–D carrier OK. Clear wx.
6/19/79  B fried, lightning. Rebuilt. L. found a deer skull. Keeping it.
7/02/79  C solar panel cracked. Taped.
7/09/79  All OK. L. rode along to B, saw an osprey take a fish.
7/16/79  D batteries low. Swapped 2.
7/21/79  Open carrier on 3, abt 40 sec. No voice. Probably skip.`,
      `[The next pages have been torn out. Only ragged stubs along the spine.]

6/09/89  Cabin opened, aired out. Base set OK. Stove drawn. Welcome, tech. Ch 3 always. — J.H.

6/13/89  Arrived. Truck made it. Checked in w/ Halvorsen — June. Loud & clear. — S.

[Below my entry, a question mark. I don't remember writing it.]`,
    ],
  },
  newspaper: {
    title: 'The Bulletin — June 9, 1989',
    style: 'typed',
    pages: [
      `DRY SPRING PUTS FIRE CREWS ON EARLY ALERT

BASIN RELAYS TO REOPEN THIS SUMMER
KESTREL BASIN — The four mountain radio relays, silent since 1980, will be brought back on line by a seasonal technician, the project coordinator said.

[In the classifieds, an ad circled in blue ballpoint — my pen:]
SEASONAL TECHNICIAN WANTED. Remote radio relay maintenance, Kestrel Basin. Cabin provided. Solitude guaranteed.`,
    ],
  },
  door_marks: {
    title: 'The Door Frame',
    style: 'hand',
    pages: [
      `[Pencil lines on the inside of the door frame, each one dated, climbing.]

LIL 5 — 6/76
LIL 6 — 6/77
LIL 7 — 6/78
LIL 8 — 6/79

[Nothing above that.]`,
    ],
  },
  cemetery: {
    title: 'Headstones',
    style: 'hand',
    pages: [
      `[Weathered stone, scoured by twenty years of water.]

ELIAS HOLLIS
1871 — 1931
"He Kept The Light"

RUTH ANNE HOLLIS
1880 — 1952

[Hollis. Like June.]`,
    ],
  },
};

// Radio "reports" — press R while looking at something. One-off conversations.
export const REPORTS = {
  carved_tree: [
    { s: 'S', t: 'June, there\'s a carving on one of the aspens up here. "D.A. plus L.A., \'79."' },
    { s: 'J', t: '...Kids, probably. People used to camp up on the ridge.', pause: 1.6 },
    { s: 'S', t: 'Ten years ago.' },
    { s: 'J', t: 'Ten years is a long time in the woods. Bark heals over most things.' },
  ],
  campsite_tent: [
    { s: 'S', t: 'There\'s an old campsite on the lake trail. The tent\'s rotted right through. Looks like whoever camped here left in a hurry.' },
    { s: 'J', t: 'People leave all kinds of things out there.', pause: 1.2 },
    { s: 'S', t: 'A long time ago, by the look of it.' },
    { s: 'J', t: 'Yeah.' },
  ],
  yellow_boot: [
    { s: 'S', t: 'June, there\'s a kid\'s rain boot out here. Yellow. Tiny.' },
    { s: 'J', t: '...', pause: 2.5 },
    { s: 'J', t: 'Sam, could you just... leave that where it is? Please.' },
    { choice: [
      { t: 'Okay. I won\'t touch it.', then: [{ s: 'J', t: 'Thank you.' }] },
      { t: 'Why? What is this place?', then: [{ s: 'J', t: 'Because it\'s not ours to move. That\'s all.' }] },
    ] },
  ],
  station_sign: [
    { s: 'S', t: 'I\'m at the guard station. "Established 1931." Place has seen better decades.' },
    { s: 'J', t: 'It was a nice little station once. Somebody planted lilacs by the door. You can still find them in May if you know where to look.' },
    { s: 'S', t: 'You\'ve been here?' },
    { s: 'J', t: 'I\'ve been a lot of places, Sam.' },
  ],
  road_gate: [
    { s: 'S', t: 'The road out of the basin\'s washed out past the gate.' },
    { s: 'J', t: 'Every spring. The county fixes it in August, if they remember. Don\'t worry — if you need out, I can get a truck to the other side.' },
    { s: 'S', t: 'Comforting.' },
  ],
  mine_entrance: [
    { s: 'S', t: 'June... I\'m at the mine.' },
    { s: 'N', t: 'Nothing. Just the rain.' },
  ],
  truck: [
    { s: 'T', t: 'Good old truck. Two hundred and eleven thousand miles and one working speaker.' },
  ],
};

// Restoring a relay, the manual's way (Section 4): battery bank, open the cabinet, swap the RX-12 board, tune to
// channel 3, log it inside the door. One set of things to notice per relay; all N (seen, not said).
export const RELAY_STEPS = {
  A: {
    batt: 'Battery bank: eleven point nine volts. Low, but the panel has kept it alive for nine years.',
    open: 'The padlock has rusted through. It comes off in my hand, and the door swings open with a groan.',
    board: 'The old RX-12 comes out scorched black along one edge. The new one slides into the rack with a click.',
    tag: 'There\'s a maintenance tag inside the door. "Serviced — D.A. — 9/80."',
  },
  B: {
    batt: 'A lightning scorch runs across the battery lid. The cells still read twelve volts. Tough old things.',
    open: 'The hasp is already broken off. Someone pried it a long time ago.',
    board: 'This board is cooked right through. Lightning. Scratched into the corner of the rack: a small, careful smiley face.',
    tag: 'The tag inside the door: "Serviced — D.A. & L.A. (assistant) — 6/79." In crayon, under it, a lopsided star. Then, in pencil: "D.A. — 9/80."',
  },
  C: {
    batt: 'The solar panel is cracked corner to corner and taped with electrical tape gone brittle. The battery reads eleven volts. Enough.',
    open: 'The padlock has been cut, clean. A long time ago.',
    board: 'Mice have nested in the bottom of the cabinet. The old board is chewed. The new one goes in above the nest; they can keep the rest.',
    tag: 'The tag: "D.A. — 9/80." And under it, smaller, pressed hard: "Still here, Lil."',
  },
  D: {
    batt: 'Two of the cells are newer than the rest. "10/80" on them in grease pencil. He kept this one going right to the end.',
    open: 'Unlocked. The key is still in the padlock, on a ring with a little plastic lighthouse.',
    board: 'Water got in. The board is green with corrosion. The new one goes in; the old one goes in my pocket. I don\'t know why.',
    tag: 'The last entry on the tag: "D.A. — 10/1/80." The pencil pressed so hard it tore the card.',
  },
  noBattery: 'The manual says the battery bank first. It\'s the black box under the solar panel.',
  tuned: 'The needle settles on one-four-six point five two. A clean carrier. The status lamp goes green.',
  sign: (d) => `I write mine underneath. "S. — ${d}."`,
};
export const DAY_DATES = { 1: '6/13/89', 2: '6/14/89', 3: '6/15/89', 4: '6/16/89', 5: '6/17/89' };
