// THE LONG QUIET — side content: things to do between the relays.
//   * June's walk-and-talk: short radio chats that start on their own during long walks (days 1-4)
//   * June's wildlife log: point at an animal and press R to call it in
//   * Lily's treasures: five tins hidden around the basin, found with her crayon map (in the cabin trunk)
//   * thoughts (E) and radio reports (R) for the side points of interest (src/world/pois.js)
//   * evening chores and the conversations that close each day
// Speakers as in script.js: J = June, S = Sam aloud, T = Sam's thoughts.

// ------------------------------------------------------------------ walk-and-talk
// Played in order, one per ~150 m of walking once the radio has been quiet for a while.
export const BANTER = {
  1: [
    [
      { s: 'J', t: 'You know what I can see from up here? Your cabin. Well, I could, if you\'d lit the stove.' },
      { s: 'S', t: 'It\'s June. Who lights a stove in June?' },
      { s: 'J', t: 'Everybody, by about nine o\'clock tonight. You\'ll see.' },
    ],
    [
      { s: 'J', t: 'Fun fact for the walk. Those aspens on the ridge are all one tree. Same roots. Hundreds of trunks, one plant.' },
      { choice: [
        { t: 'That\'s either beautiful or terrifying.', then: [{ s: 'J', t: 'Most things up here are both.' }] },
        { t: 'How do you know all this?', then: [{ s: 'J', t: 'Ten summers and a library card.' }] },
      ] },
    ],
    [
      { s: 'J', t: 'If a big gray bird starts following you, that\'s a Clark\'s nutcracker. He\'s not judging you. He\'s just like that.' },
      { s: 'S', t: 'Noted.' },
    ],
  ],
  2: [
    [
      { s: 'J', t: 'Sam, what kind of music do you listen to?' },
      { choice: [
        { t: 'Whatever\'s on the truck radio.', then: [{ s: 'J', t: 'So, static and farm reports.' }] },
        { t: 'Mostly the quiet, lately.', then: [{ s: 'J', t: '...Yeah. That\'s a good station.', pause: 0.8 }], trust: 1 },
      ] },
    ],
    [
      { s: 'J', t: 'Mirror Lake is forty feet deep in the middle. The old-timers say nobody ever found the bottom of the east end.' },
      { s: 'S', t: 'Is that true?' },
      { s: 'J', t: 'No. But it\'s a good thing to say to a flatlander.' },
    ],
    [
      { s: 'J', t: 'If you\'re near the water, the loons should be back. Listen for something that sounds like a lost person laughing.' },
      { s: 'S', t: 'Great. Thanks for that.' },
      { s: 'J', t: 'You\'re welcome.' },
    ],
  ],
  3: [
    [
      { s: 'J', t: 'Kestrel, check-in. Still upright?' },
      { s: 'S', t: 'Still upright.' },
      { s: 'J', t: 'Good. Stay that way.' },
    ],
    [
      { s: 'J', t: 'Do you ever think about going back? To wherever it is you came from.' },
      { choice: [
        { t: 'Every day.', then: [{ s: 'J', t: 'That\'s honest.' }] },
        { t: 'Not yet.', then: [{ s: 'J', t: 'Not yet is a good answer.' }], trust: 1 },
      ] },
    ],
    [
      { s: 'J', t: "You know what the job really is? Not the radio. I sit up here and I look for smoke." },
      { s: 'S', t: 'Seen any?' },
      { s: 'J', t: "For ten years I've been watching for one particular kind. A little campfire, somewhere it shouldn't be.", pause: 1 },
      { s: 'J', t: 'I never saw it.' },
    ],
    [
      { s: 'J', t: 'The fire in seventy-nine came right down to the creek. It burned for eleven days. You could see the glow from up here all night.' },
      { choice: [
        { t: 'Were you up there then?', then: [{ s: 'J', t: '...No. Not that year.', pause: 1.2 }] },
        { t: 'Must have been something to see.', then: [{ s: 'J', t: 'It was. I didn\'t want to see it.' }] },
      ] },
    ],
  ],
  4: [
    [
      { s: 'J', t: 'Talk to me while you walk. The fog makes me nervous when I can\'t see you.' },
      { s: 'S', t: 'You can see me?' },
      { s: 'J', t: 'Usually. A little orange dot on the trail. Not today.' },
    ],
    [
      { s: 'J', t: 'When this is all done, I\'m going to sleep for a week.' },
      { s: 'S', t: 'You don\'t sleep.' },
      { s: 'J', t: 'Then I\'ll start.' },
    ],
  ],
};

// ------------------------------------------------------------------ June's wildlife log
export const WILDLIFE = {
  intro: [
    { s: 'J', t: 'You\'re calling in wildlife now? Okay, I love this. I keep a list. Every animal anybody\'s seen in the basin since 1980.' },
    { s: 'J', t: 'You\'re officially on it. Keep them coming.' },
  ],
  deer: [
    { s: 'S', t: 'June, there\'s a deer. Right in front of me. Huge ears.' },
    { s: 'J', t: 'Mule deer. They\'re not scared of much. Say hi from me.' },
  ],
  hare: [
    { s: 'S', t: 'There\'s a rabbit out here. Enormous feet.' },
    { s: 'J', t: 'Snowshoe hare. In winter he goes white. In summer he just looks embarrassed about it.' },
  ],
  porcupine: [
    { s: 'S', t: 'June, there\'s a porcupine. It\'s... rattling at me.' },
    { s: 'J', t: 'Then back off, flatlander. He won\'t chase you. He doesn\'t have to.' },
  ],
  chipmunk: [
    { s: 'S', t: 'A chipmunk just stole something off the trail.' },
    { s: 'J', t: 'Yellow-pine chipmunk. Professional thief. Check your pockets.' },
  ],
  done: [
    { s: 'J', t: 'That\'s four for four. Deer, hare, porcupine, chipmunk.' },
    { s: 'J', t: 'You\'re a better naturalist than the last three rangers put together. I\'m putting a gold star on the board.' },
  ],
};
export const ANIMAL_NAMES = { deer: 'mule deer', hare: 'snowshoe hare', porcupine: 'porcupine', chipmunk: 'chipmunk' };

// ------------------------------------------------------------------ Lily's treasures
export const LILY_STONES = {
  1: { item: 'a blue glass marble', lines: [
    { s: 'N', t: 'A river stone with a lopsided red face painted on it. Wedged behind it, a rusted tin.' },
    { s: 'N', t: 'Inside: a blue glass marble, and a scrap of paper. "Treasure number one. Alfred is the best tower."' },
  ] },
  2: { item: 'a gray jay feather', lines: [
    { s: 'N', t: 'A painted stone on top of the stump, and a tin tucked into a springboard notch.' },
    { s: 'N', t: 'A gray jay feather. "Number two. A giant cut this down. He was sad after."' },
  ] },
  3: { item: 'a root beer bottle cap', lines: [
    { s: 'N', t: 'A blue-faced stone by the dock post. The tin is full of sand, and one bottle cap.' },
    { s: 'N', t: '"Number three. The dock. Dad says I can jump off the end when I\'m nine."' },
  ] },
  4: { item: 'a baby tooth', lines: [
    { s: 'N', t: 'A yellow stone on the lodge. In the tin, something wrapped in tissue paper.' },
    { s: 'N', t: 'A baby tooth. "Number four. Beaver castle. The king is named Gerald."' },
  ] },
  5: { item: 'a small brass key', lines: [
    { s: 'N', t: 'A purple stone on the hearth, and a tin pushed back into the firebox.' },
    { s: 'N', t: 'A little brass key, the kind for a diary. "Number five. Great-grandpa Elias kept the light. Now I keep it."' },
  ] },
};
export const LILY_FINALE = [
  { s: 'N', t: 'Five tins. A marble, a feather, a bottle cap, a tooth, a key.' },
  { s: 'T', t: 'Everything an eight-year-old thought was worth keeping. And she kept it all out here, where her dad worked.' },
];
export const LILY_TELL_BEFORE = [
  { s: 'J', t: '...', pause: 3 },
  { s: 'J', t: 'She made that map the summer she was seven. She hid those tins all over the basin. Nobody ever found all five.', pause: 0.6 },
  { s: 'J', t: 'Keep them safe for me, Sam. Please.' },
];
export const LILY_TELL_AFTER = [
  { s: 'J', t: '...', pause: 2.5 },
  { s: 'J', t: 'The club. She would have let you in. She was very strict about the club.' },
  { s: 'J', t: 'Thank you, Sam.' },
];

// ------------------------------------------------------------------ side points of interest
// E: a thought. R: a radio report to June (REPORTS merges these in).
export const POI_THOUGHTS = {
  woodcamp: 'A two-man crosscut saw, rusted solid to the log. Somebody cut this giant down by hand and never came back for it.',
  dock: 'The planks are soft as cake. There\'s still a rope on the end post, cut clean.',
  beaver: 'A beaver dam. The creek runs slower and darker behind it, full of sky.',
  homestead: 'A chimney with no house left around it. The hearth is still black from somebody\'s fires, every winter, for decades.',
  homestead_sign: 'HOLLIS, 1912. Carved deep, then painted. Underneath, much smaller, scratched in with a pocketknife: J.H. plus D.A.',
  orecart: 'An ore cart on its rails, still half full of rock. Like the shift just ended.',
  orecart5: 'Rails, running straight into the dark. "Follow the rails home."',
  burntruck: 'A fire engine, burned down to the frame. Engine 22. A crew helmet in the ash, melted on one side.',
  apple1: 'Small, sour, and a little wormy. The best apple I\'ve had in a year.',
  apple2: 'I put a couple more in my pocket for later.',
  blindTop: 'From up here the whole north shore opens up. The lake, the burn, the guard station roof. A good place to wait for something to come out of the trees.',
  weatherLater: 'Dry bulb, wet bulb, the fuel sticks. Nobody\'s reading these but me.',
};
export const POI_APPROACH = {
  woodcamp: 'A clearing, and one tree that never made it out.',
  dock: 'A dock. Most of one.',
  blind: 'A hunting stand, up on stilts.',
  beaver: 'Something\'s been building in the creek.',
  homestead: 'A chimney, standing in a field by itself.',
  burntruck: 'Something big out in the snags, burned black.',
};
export const SIDE_REPORTS = {
  woodcamp: [
    { s: 'S', t: 'June, there\'s an old logging camp on the ridge trail. A whole fir, cut by hand, and just left there.' },
    { s: 'J', t: 'That\'s from the thirties. The C.C.C. boys were going to build a lodge at the lake. Then the war came and everybody went home.' },
    { s: 'J', t: 'Or didn\'t.', pause: 1 },
  ],
  dock: [
    { s: 'S', t: 'I found the old dock on the south shore.' },
    { s: 'J', t: '...', pause: 2 },
    { s: 'J', t: 'We used to swim off the end of it. You had to jump far, past the weeds.' },
    { choice: [
      { t: 'We?', then: [{ s: 'J', t: 'People. Summer people. Don\'t fall in, Sam. It\'s colder than it looks.' }] },
      { t: 'Is it safe?', then: [{ s: 'J', t: 'Nothing out there is safe. It\'s still nice.' }] },
    ] },
  ],
  beaver: [
    { s: 'S', t: 'There\'s a beaver dam on the creek.' },
    { s: 'J', t: 'They\'re back? The Forest Service trapped them all out in the seventies. Somebody forgot to tell the beavers.' },
    { s: 'S', t: 'Good for them.' },
    { s: 'J', t: 'Good for them.' },
  ],
  homestead: [
    { s: 'S', t: 'June, I\'m at an old homestead on the reservoir trail. Just a chimney left. The sign says Hollis, 1912. Hollis, like you?' },
    { s: 'J', t: '...', pause: 2.5 },
    { s: 'J', t: 'My great-grandfather built that house. Elias. He kept the light at Orrin, on the old lake, before the dam.' },
    { s: 'J', t: 'I spent every summer of my childhood in that kitchen. There was an apple tree. Is the apple tree still there?' },
    { choice: [
      { t: 'It is. It\'s full of apples.', then: [{ s: 'J', t: '...Good. Eat one for me.' }], trust: 1 },
      { t: 'Barely.', then: [{ s: 'J', t: 'Barely is still there.' }] },
    ] },
  ],
  orecart: [
    { s: 'S', t: 'June, there are rails out here. And an ore cart, still loaded.' },
    { s: 'J', t: 'That\'s the Kestrel Mine. They closed it in forty-one. Don\'t go in there, Sam. I mean that.' },
  ],
  burntruck: [
    { s: 'S', t: 'I found a burned-out fire truck in the old burn.' },
    { s: 'J', t: 'Engine twenty-two. The wind turned on them. Everybody walked out. The truck didn\'t.' },
    { s: 'J', t: 'August, seventy-nine. The searchers had to pull out of the basin for the whole eleven days.' },
    { s: 'S', t: 'Searchers?' },
    { s: 'J', t: '...Somebody was lost that summer. It\'s a long story.', pause: 1 },
  ],
};

// ------------------------------------------------------------------ the fire weather station (day 2 task)
export const WEATHER_READ = [
  { s: 'S', t: 'Halvorsen, Kestrel. Fire weather, station fourteen. Dry bulb seventy-one, wet bulb fifty-four. Wind southwest at six. Fuel stick reads eight.' },
  { s: 'J', t: 'Copy. Seventy-one, fifty-four, southwest six, fuel stick eight. That\'s moderate. I\'ll put it on the board.' },
  { s: 'J', t: 'Look at you. A real lookout\'s assistant.' },
  { choice: [
    { t: 'Do I get a hat?', then: [{ s: 'J', t: 'You get my undying gratitude. The hat costs extra.' }] },
    { t: 'Is moderate bad?', then: [{ s: 'J', t: 'Moderate is fine. Moderate is a nice, boring word. I like boring.' }] },
  ] },
  { s: 'J', t: 'Okay. On to Relay B, technician.' },
];

// ------------------------------------------------------------------ evenings
export const DAY1_HOME = [
  { s: 'J', t: 'You made it back before dark. I\'m impressed. The last guy got lost twice.' },
  { s: 'S', t: 'There was a last guy?' },
  { s: 'J', t: '...Figure of speech.', pause: 0.8 },
  { s: 'J', t: 'Now. Dinner. There\'s a chopping block by the woodpile. Split a few rounds, get the stove going, and make yourself something hot.' },
  { s: 'J', t: 'That\'s an order from your coordinator.' },
];
export const DAY1_COOKED = [
  { s: 'J', t: 'Is that chili I smell from thirty miles away?' },
  { s: 'S', t: 'You cannot smell my chili.' },
  { s: 'J', t: 'A woman can dream. Go sit on the porch, Sam. The sun\'s about to put on a show.' },
];
export const DAY1_SUNSET = [
  { s: 'J', t: 'Kestrel. Look east, past the rim. Watch the big peak.' },
  { s: 'J', t: 'There. See that little light? That\'s me, turning on my lamp.' },
  { s: 'S', t: 'I see you.' },
  { s: 'J', t: 'Then you\'re never really alone out there. Remember that.' },
  { choice: [
    { t: 'Do you ever get lonely up there?', then: [{ s: 'J', t: 'Every night, right about now. Then somebody calls.' }], trust: 1 },
    { t: 'Goodnight, June.', then: [] },
  ] },
  { s: 'J', t: 'Get some sleep, Sam. Big day tomorrow. Well. Medium day.' },
];
export const DAY2_CRATE = [
  { s: 'J', t: 'Oh, before you head home. The county left a supply crate for you at the road gate, past the cabin. Groceries, batteries.' },
  { s: 'J', t: 'I put a little something in there too. Don\'t open it in front of the bears.' },
];
export const CHORE_THOUGHTS = {
  chop: 'Three rounds of pine, split clean on the second try. Mostly.',
  chopLater: 'The woodbox is full. My shoulders say that\'s enough.',
  cook: 'A can of chili, heated right in the can, eaten standing up at the stove. Fine dining.',
  cookLater: 'Beans again. Hot, at least.',
  crate: 'There\'s a note taped to the lid. "Kestrel. Do not let the bears have this. J."',
  stow: 'Coffee, real coffee. Eight D batteries. A deck of cards. A paperback. And a letter.',
  noWood: 'The woodbox is empty. I need to split some wood first.',
  rockerSit: 'The rocker creaks. The whole basin turns gold, one ridge at a time.',
  fireSit: 'The fire ticks and settles. I feed it a split now and then and let the afternoon burn down with it.',
  fireSitCold: 'Cold ashes, a ring of stones, a log to sit on. The shadows of the trees walk slowly across the yard.',
};

export const NOTES_SIDE = {
  lily_map: {
    title: 'Lily\'s Treasure Map',
    style: 'hand',
    pages: [
      `[Folded small and pushed into the toe of the mitten at the bottom of the trunk. Crayon, on the back of an old relay schedule.]

LILYS TREASURE MAP
TOP SECRET!!

X  by ALFRED  (the tower on the yellow hill)
X  on the GIANTS LOG
X  at the DOCK
X  at the BEAVER CASTLE
X  at GRANDPAS CHIMNEY

IF YOU FIND ALL 5 YOUR IN THE CLUB`,
      `[A wobbly drawing of the basin: a blue blob of a lake, a zig-zag tower, a house with smoke. Five red X's.
On the bottom, in an adult's pencil:]

Lil's map, summer '78. She made me promise not to look.
I looked. Don't tell her. — D.`,
    ],
  },
  june_letter: {
    title: 'Letter in the Supply Crate',
    style: 'hand',
    pages: [
      `Kestrel —

Coffee (real, not the can in the cupboard; I've seen the can).
Batteries, D cell, eight. The flashlight eats them.
A deck of cards. Solitaire is the only game for one person that isn't sad.
A paperback I finished. The ending is terrible. You'll love it.

Welcome to the basin. I'm glad somebody's down there.

— J.

P.S. If you hear things at night, it's the wind in the stovepipe. Mostly.`,
    ],
  },
  weather_card: {
    title: 'Fire Weather Card — Sta. 14',
    style: 'typed',
    pages: [
      `U.S.F.S. FIRE WEATHER OBSERVATION — STATION 14 (KESTREL BASIN)

  DRY BULB ........... 71 °F
  WET BULB ........... 54 °F
  REL. HUMIDITY ...... 31 %
  WIND ............... SW 6 mph
  FUEL STICK ......... 8
  STATE OF WEATHER ... clear

[The last pencilled card in the box is dated 10/01/80. Initials D.A. Someone has drawn a tiny sun in the corner.]`,
    ],
  },
  lily_diary: {
    title: 'Lily\'s Diary',
    style: 'hand',
    pages: [
      `MY DIARY
PRIVATE!!!
LILY ASH, AGE 8

KEEP OUT
(THIS MEANS YOU DAD)`,
      `June 30
Dad let me name the towers. A is Alfred. B is Betsy. C is Captain. D is Dolores. Mom says Dolores is a funny name for a tower. It is a funny tower.

July 9
We saw a osprey take a fish!!! Dad says I am the best assistant he ever had. I am the only assistant he ever had.`,
      `July 20
Dad was sad today. He gets sad and then he drinks the brown stuff and then he sleeps in the day. I put a blanket on him and did not tell Mom.`,
      `July 21
Tomorrow Dad is taking me to the OLD MINE to see the ore cart!!! It is a secret from Mom.

I will bring my flashlight. If I get lost I will count to 40 and stay put, like Dad says. That is the rule.

Then he comes and finds me.`,
    ],
  },
  sam_letter_home: {
    title: 'Letter to M',
    style: 'hand',
    pages: [
      `M —

I started this letter six times. This is the seventh, written on the back of it, sitting under a radio tower at sunrise.

I'm coming home. I think I finally know what to say. It isn't much. It's that I'm sorry I stopped talking. That I'd rather have the hard conversation than nine more years of quiet.

Leave the porch light on.

— S.`,
    ],
  },
  sam_letter_stay: {
    title: 'Letter to M',
    style: 'hand',
    pages: [
      `M —

I started this letter six times. This is the seventh, written on the back of it, sitting under a radio tower at sunrise.

I'm not coming back. I think we both knew that before I left. But I'm not running any more, either. I'm done pretending the quiet is the same as peace.

Keep the house. Keep the good dishes. I hope somebody calls you every night, right about when it gets lonely.

— S.`,
    ],
  },
  bearings_map: {
    title: 'Bearings — Night of June 16',
    style: 'hand',
    pages: [
      `[Four pencil lines on my map, ruled against the edge of the logbook. One from each relay, along the bearing where the voice was loudest.]

A — Birch Ridge
B — Mirror Lake
C — Guard Station
D — Orrin Dam

They cross in the northwest hills. Right on top of June's red circle.

KESTREL MINE.

[Under it, the question mark she drew. I don't cross it out.]`,
    ],
  },
  lily_club: {
    title: 'Lily\'s Treasures',
    style: 'hand',
    pages: [
      `[Five rusted tins, lined up on my table.]

1. ALFRED — a blue glass marble
2. THE GIANTS LOG — a gray jay feather
3. THE DOCK — a root beer bottle cap
4. BEAVER CASTLE — a baby tooth
5. GRANDPAS CHIMNEY — a little brass key

IF YOU FIND ALL 5 YOUR IN THE CLUB

I think I'm in the club.`,
    ],
  },
};

// ------------------------------------------------------------------ June's requests (one a day, days 2-4)
// She asks for news of one place; the first candidate the player hasn't already reported is asked for. Reporting it
// (R, as usual) adds her answer.
export const REQUESTS = { 2: ['dock', 'woodcamp'], 3: ['beaver', 'burntruck'], 4: ['homestead'] };
export const REQUEST_LINES = {
  dock: {
    short: 'Is there still a rope on the old dock\'s end post?',
    ask: [{ s: 'J', t: 'Sam, a favor, if you\'ve got the afternoon. The old dock on the south shore. Tell me if there\'s still a rope on the end post.' }],
    done: [{ s: 'J', t: 'Cut clean.', pause: 1.5 }, { s: 'J', t: '...Yeah. I cut it. The summer after. It was a swing rope.' }],
  },
  woodcamp: {
    short: 'What\'s left of the logging camp on the ridge trail?',
    ask: [{ s: 'J', t: 'If you\'re out walking this afternoon, the old logging camp on the ridge trail. Tell me if the big saw is still in that log.' }],
    done: [{ s: 'J', t: 'Still there. Good. Some things ought to stay put.' }],
  },
  beaver: {
    short: 'Are the beavers back on Kestrel Creek?',
    ask: [{ s: 'J', t: 'And somebody told me the beavers are back on Kestrel Creek. If you pass the ponds, I want to hear it from you.' }],
    done: [{ s: 'J', t: 'They\'re back. Okay. I wanted one thing in this basin to come back.' }],
  },
  burntruck: {
    short: 'Is the burned engine still out in the old burn?',
    ask: [{ s: 'J', t: 'One more thing. Out in the old burn there\'s a fire engine. If you see it, tell me it\'s still there.' }],
    done: [{ s: 'J', t: 'Still there. Some things don\'t get to leave.' }],
  },
  homestead: {
    short: 'Is the apple tree at the Hollis place still standing?',
    ask: [{ s: 'J', t: 'The reservoir trail goes past a chimney standing on its own. If you stop there, tell me about the apple tree.' }],
    done: [{ s: 'J', t: 'Thank you, Sam. I needed to know something there was still alive.' }],
  },
};
export const REPORT_NAMES = {
  carved_tree: 'the carving on the aspen', campsite_tent: 'the old campsite', yellow_boot: 'the little yellow boot', station_sign: 'the guard station',
  road_gate: 'the washed-out road', woodcamp: 'the logging camp', dock: 'the old dock', beaver: 'the beaver dam', homestead: 'the Hollis homestead',
  orecart: 'the ore cart', burntruck: 'the burned fire engine',
};

// ------------------------------------------------------------------ putting two and two together
// When the player has seen both halves of something, Sam connects them (noticed, then a short reaction).
export const LINK_LINES = {
  light: [
    { s: 'N', t: '"He Kept The Light." Elias Hollis, on the headstone. Lily\'s great-grandpa Elias, in her tin: "Now I keep it."' },
    { s: 'N', t: 'And every night, out on the peak, June turns on her lamp so I can see it.' },
    { s: 'T', t: 'Hollis. Lily. June.' },
  ],
  cabin: [
    { s: 'N', t: '"LIL 8 — 6/79," on my door frame. "Brought Lil this year," in the logbook.' },
    { s: 'T', t: 'This was their cabin. She grew an inch a year in my doorway.' },
  ],
  dock: [
    { s: 'N', t: 'The polaroid on the corkboard. Two people and a very small third one, on a dock. "The dock, 78."' },
    { s: 'N', t: '"We used to swim off the end of it," June said. We.' },
  ],
};

// ------------------------------------------------------------------ fishing off the dock
export const FISH_LINES = {
  cast: 'I flick the old line out past the weeds. The float sits on the mirror of the lake.',
  bite: 'A tug on the line!',
  missed: ['Gone. Something big, or something smart.', 'Too slow. The float bobs up empty.'],
  nothing: 'Nothing. Just the float, and the lake, and me.',
  caught: (n) => `A cutthroat, ${n} inches, speckled like a pinecone. I let him go.`,
  first: [
    { s: 'J', t: 'Did I just hear you whoop? Are you fishing off my — off the old dock?' },
    { s: 'S', t: 'Cutthroat. I put him back.' },
    { s: 'J', t: 'Good man. He was probably older than your truck.' },
  ],
};

// ------------------------------------------------------------------ Sam's notebook (the journal)
// What Sam would have written each day, from what actually happened. Plain lines, first person.
export function notebookEntries(s) {
  const f = s.flags, n = (id) => s.notes.includes(id), out = [];
  const add = (day, lines) => { const l = lines.filter(Boolean); if (l.length && day <= s.day) out.push({ day, lines: l }); };
  add(1, [
    'Arrived. Truck made it. The cabin is smaller than the picture.',
    s.inv.radio && 'June, on channel 3, from a fire lookout thirty miles off. She talks like she\'s known me for years.',
    s.relays.A && 'Relay A, Birch Ridge: back on the air. The tag in the cabinet says D.A., 9/80.',
    f.cooked && 'Chili, in the can, standing at the stove.',
    (s.day > 1 || s.phase === 'sleep1') && 'June turned her lamp on for me at sunset. "You\'re never really alone out there."',
  ]);
  add(2, [
    f.weather && 'Read June the fire weather. Moderate. She likes boring.',
    n('lily_drawing') && 'A child\'s drawing in a tin at the old campsite. "Stay put. Dad\'s coming."',
    s.relays.B && 'Relay B. Then a man\'s voice on channel 3, counting, talking to someone called Lil. June says it\'s skip.',
    f.stowed && 'June sent real coffee, batteries, cards, a paperback. And a letter.',
  ]);
  add(3, [
    n('logbook') && 'A logbook at the guard station: Daniel Ash, 1979. His daughter, Lily. His wife — June.',
    s.relays.C && 'Relay C. The voice again. This time June heard it too.',
    f.cabinMess && 'Someone was in the cabin. On my map: a red circle round the old mine. "146.52 — 9 PM."',
    f.listened3 && 'I stayed up for nine. He said goodnight to her. "Follow the rails home."',
    f.missed3 && 'I went to bed before nine, like she asked. I don\'t know if that was right.',
  ]);
  add(4, [
    f.viewer4 && 'A church steeple in the middle of the reservoir. Lily called it the drowned castle.',
    f.records && 'There is no job. There never was. There\'s just June.',
    s.relays.D && 'All four relays. Then June told me: Lily was her daughter. Daniel kept the relays talking to her.',
    Object.keys(s.bearings || {}).length === 4 && 'Took bearings at nine. Four pencil lines. They cross at the Kestrel Mine.',
    s.zones.includes('juneLeaves') && 'She\'s gone to the mine. "Don\'t follow me in the dark."',
  ]);
  add(5, [
    'June on the base set, from the mine. Then nothing but static.',
    f.sawDaniel && 'Daniel. In his good coat. He never left her.',
    f.diaryRead && 'Lily\'s diary: "If I get lost I will count to 40 and stay put."',
    f.tapePlayed && 'The tape. He brought her to the mine. He told them the lake.',
  ]);
  return out;
}
