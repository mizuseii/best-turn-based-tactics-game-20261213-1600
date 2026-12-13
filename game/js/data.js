// data.js — every static table in EMBERFALL TACTICS: terrains, the 5 warden
// classes, the 4 enemy kinds, the 3 enemy doctrines, the 8 handcrafted
// missions and the between-mission upgrade pool. Numbers in the title are
// counted from these tables, so they stay true by construction.

export const COLS = 12;
export const ROWS = 8;
export const TILE = 64;
export const BOARD_X = 24;
export const BOARD_Y = 104;

// ---------------------------------------------------------------- terrains
// cost: movement points to enter (Infinity = impassable)
// cover: hit-chance penalty for anyone shooting INTO this tile
// def: flat damage reduction for a defender standing here
export const TERRAIN = {
  '.': { id: 'plain',  name: 'Ember Plain', cost: 1,        cover: 0,  def: 0, glyph: '' },
  'F': { id: 'forest', name: 'Ashwood',     cost: 2,        cover: 20, def: 1, glyph: '♣' },
  'H': { id: 'hill',   name: 'High Crag',   cost: 2,        cover: 10, def: 1, glyph: '▲' },
  '~': { id: 'water',  name: 'Blackwater',  cost: Infinity, cover: 0,  def: 0, glyph: '≈' },
  '#': { id: 'wall',   name: 'Ruin Wall',   cost: Infinity, cover: 0,  def: 0, glyph: '▦' },
  'S': { id: 'shrine', name: 'Ember Shrine',cost: 1,        cover: 10, def: 1, glyph: '✦' },
  'E': { id: 'exit',   name: 'Dawn Gate',   cost: 1,        cover: 0,  def: 0, glyph: '➤' },
};
export const TERRAIN_COUNT = Object.keys(TERRAIN).length; // 7

// ---------------------------------------------------------------- wardens
// range: [min, max] Manhattan distance. ability: cooldown in rounds.
export const CLASSES = {
  blade: {
    id: 'blade', name: 'Blade', icon: '⚔', color: '#e8b34b', cloak: '#8a5a1d',
    hp: 30, move: 4, dmg: 9, range: [1, 1], hit: 88, crit: 12,
    role: 'Front-line duellist. Holds a tile and punishes anything beside it.',
    ability: { id: 'shieldwall', name: 'Shieldwall', cd: 3, kind: 'instant',
      text: 'Shield self + adjacent allies (absorbs 8) for 2 rounds.' },
  },
  archer: {
    id: 'archer', name: 'Archer', icon: '➶', color: '#7fd08a', cloak: '#2e5d3a',
    hp: 20, move: 4, dmg: 8, range: [2, 3], hit: 84, crit: 18,
    role: 'Longbow skirmisher. Deadly from a crag, helpless up close.',
    ability: { id: 'volley', name: 'Ember Volley', cd: 3, kind: 'tile', range: 4,
      text: 'Rain fire on a tile: 6 damage to every enemy on/around it.' },
  },
  lancer: {
    id: 'lancer', name: 'Lancer', icon: '♞', color: '#6fb7e8', cloak: '#274b6e',
    hp: 26, move: 6, dmg: 8, range: [1, 1], hit: 86, crit: 14, charge: 4,
    role: 'Cavalry of the ash roads. +4 damage after moving 3+ tiles.',
    ability: { id: 'dash', name: 'Second Wind', cd: 3, kind: 'instant',
      text: 'Gain +3 movement right now and act again after moving.' },
  },
  pyre: {
    id: 'pyre', name: 'Pyre', icon: '♨', color: '#ff7a45', cloak: '#7a2d16',
    hp: 19, move: 3, dmg: 10, range: [1, 2], hit: 80, crit: 10, splash: 3,
    role: 'Ember mage. Blasts splash 3 onto enemies beside the target.',
    ability: { id: 'ignite', name: 'Ignite', cd: 3, kind: 'enemy', range: 3,
      text: 'Set an enemy and its neighbours burning: 4/round for 2 rounds.' },
  },
  mender: {
    id: 'mender', name: 'Mender', icon: '✚', color: '#f2e6b8', cloak: '#6e6234',
    hp: 21, move: 4, dmg: 5, range: [1, 2], hit: 82, crit: 6, heal: 9,
    role: 'Field chirurgeon. Click a wounded ally to mend 9 HP instead.',
    ability: { id: 'mend', name: 'Greater Mend', cd: 3, kind: 'ally', range: 3,
      text: 'Restore 16 HP to an ally and cleanse burn/slow.' },
  },
};

// The six wardens of the company — five classes, two Blades.
export const SQUAD = [
  { name: 'Sera',  cls: 'blade' },
  { name: 'Bram',  cls: 'blade' },
  { name: 'Wren',  cls: 'archer' },
  { name: 'Cass',  cls: 'lancer' },
  { name: 'Ivo',   cls: 'pyre' },
  { name: 'Mira',  cls: 'mender' },
];

// ---------------------------------------------------------------- enemies
export const ENEMIES = {
  brute: {
    id: 'brute', name: 'Cinder Brute', icon: '♜', color: '#c94f4f', cloak: '#571d1d',
    hp: 34, move: 3, dmg: 10, range: [1, 1], hit: 78, crit: 8,
    role: 'A wall of slag and spite. Slow, enormous, hits like a falling gate.',
  },
  skirmisher: {
    id: 'skirmisher', name: 'Ash Skirmisher', icon: '♟', color: '#d98a4b', cloak: '#5d3a1a',
    hp: 18, move: 6, dmg: 7, range: [1, 1], hit: 86, crit: 16,
    role: 'Fast knife-work. Hunts whoever is already bleeding.',
  },
  hexer: {
    id: 'hexer', name: 'Gloam Hexer', icon: '♝', color: '#b07fe8', cloak: '#3d2560',
    hp: 17, move: 4, dmg: 8, range: [2, 3], hit: 82, crit: 10, hex: true,
    role: 'Curses from the back rank: its hits also slow the target.',
  },
  boss: {
    id: 'boss', name: 'VHAL, THE EMBER TYRANT', icon: '♛', color: '#ff4d6d', cloak: '#4a0f1e',
    hp: 72, move: 4, dmg: 13, range: [1, 2], hit: 86, crit: 15, splash: 3,
    role: 'The thing that ate the dawn. Splashes fire, shrugs off wounds.',
  },
};

// ---------------------------------------------------------------- doctrines
export const DOCTRINES = {
  aggressive: {
    id: 'aggressive', name: 'AGGRESSIVE',
    text: 'Charges the nearest warden and trades blows to the death.',
  },
  defensive: {
    id: 'defensive', name: 'DEFENSIVE',
    text: 'Holds ground near the shrine; only strikes what comes in reach.',
  },
  hunter: {
    id: 'hunter', name: 'HUNTER',
    text: 'Flanks for the Mender and the wounded; falls back when hurt.',
  },
};

// ---------------------------------------------------------------- upgrades
// Offered 1-of-3 after every victory; stack squad-wide for the campaign.
export const UPGRADES = [
  { id: 'vigor',   icon: '♥', name: 'Ember Vigor',    text: '+4 max HP for every warden, healed now.' },
  { id: 'edge',    icon: '⚔', name: 'Honed Edges',    text: '+1 damage for every warden attack.' },
  { id: 'boots',   icon: '➤', name: 'Ashroad Boots',  text: '+1 movement for every warden.' },
  { id: 'focus',   icon: '◎', name: 'Warden Focus',   text: '+6% hit chance for every warden.' },
  { id: 'ward',    icon: '⛨', name: 'Shrine Ward',    text: 'Wardens start each mission shielded (8).' },
  { id: 'kindle',  icon: '♨', name: 'Kindled Hearts', text: 'Abilities recharge 1 round faster.' },
  { id: 'crit',    icon: '✦', name: 'Dawnblessed',    text: '+7% critical chance for every warden.' },
  { id: 'mend',    icon: '✚', name: 'Deep Satchels',  text: 'Mira mends +4 HP with every heal.' },
];

// ---------------------------------------------------------------- missions
// Map rows are 12 wide x 8 tall. player: [squadIndex, x, y].
// foes: [enemyKind, x, y]. objective kinds: rout | defend | exit | boss.
export const MISSIONS = [
  {
    name: 'I. Ashes on the Road', doctrine: 'aggressive', objective: 'rout',
    goal: 'Rout the ash-band: defeat every enemy.',
    intro: 'The road to the first shrine is held by cinder-thieves. Sera does not negotiate.',
    sky: ['#2b2340', '#6e3a2a'], ground: ['#4a4034', '#3c342a'], par: 6,
    map: [
      '............',
      '..FF....FF..',
      '..FF..HH....',
      '.....HH..F..',
      '.F........F.',
      '.F...##.....',
      '....F....FF.',
      '............',
    ],
    player: [[0,1,3],[1,1,4],[2,0,2],[3,0,5],[4,1,6],[5,0,4]],
    foes: [['skirmisher',9,2],['skirmisher',10,5],['brute',9,4],['hexer',11,3]],
  },
  {
    name: 'II. The Shrine of First Light', doctrine: 'defensive', objective: 'defend', rounds: 6, shrineHp: 26,
    goal: 'Defend the Ember Shrine for 6 rounds (or rout them).',
    intro: 'They come for the flame itself. Stand between the shrine and the dark.',
    sky: ['#1d2a4a', '#7a4a2a'], ground: ['#44403a', '#36322c'], par: 6,
    map: [
      '....FF......',
      '..F......F..',
      '.....##.....',
      '..H..SS..H..',
      '..H..SS..H..',
      '.....##.....',
      '..F......F..',
      '....FF......',
    ],
    player: [[0,4,3],[1,7,4],[2,5,1],[3,3,6],[4,6,6],[5,4,5]],
    foes: [['skirmisher',0,0],['skirmisher',11,7],['brute',11,0],['hexer',0,7],['skirmisher',11,3]],
  },
  {
    name: 'III. Blackwater Crossing', doctrine: 'hunter', objective: 'exit', need: 2,
    goal: 'Get 2 wardens to the Dawn Gate (➤) on the far bank.',
    intro: 'The ford is narrow and the hexers know it. Run, and cover the runners.',
    sky: ['#14273a', '#3a5a4a'], ground: ['#3d4438', '#31382e'], par: 7,
    map: [
      '.....~~...EE',
      '..F..~~..FEE',
      '.....~~.....',
      '..H......H..',
      '.....~~..F..',
      '.F...~~.....',
      '.....~~..H..',
      '..F..~~.....',
    ],
    player: [[0,1,3],[1,1,4],[2,0,1],[3,0,6],[4,1,6],[5,0,4]],
    foes: [['hexer',8,1],['hexer',9,6],['skirmisher',7,3],['brute',8,4],['skirmisher',10,2]],
  },
  {
    name: 'IV. The Ashwood Ambush', doctrine: 'hunter', objective: 'rout',
    goal: 'Rout the ambushers hiding in the Ashwood.',
    intro: 'Every tree has a knife in it. Forest cover cuts both ways — use it first.',
    sky: ['#1a2e22', '#5a4a26'], ground: ['#3a4232', '#2e3628'], par: 7,
    map: [
      '.FF..FF..FF.',
      '.FF......FF.',
      '....FHHF....',
      'FF..F..F..FF',
      'FF..F..F..FF',
      '....FHHF....',
      '.FF......FF.',
      '.FF..FF..FF.',
    ],
    player: [[0,5,3],[1,6,4],[2,5,6],[3,6,1],[4,4,4],[5,7,3]],
    foes: [['skirmisher',1,1],['skirmisher',10,1],['skirmisher',1,6],['skirmisher',10,6],
           ['hexer',5,0],['brute',6,7]],
  },
  {
    name: 'V. Crags of the Long Watch', doctrine: 'defensive', objective: 'rout',
    goal: 'Take the crags: rout the watch that holds the high ground.',
    intro: 'Whoever holds the crag shoots first and longest. Take it from them.',
    sky: ['#2a2a52', '#8a5a3a'], ground: ['#4c4438', '#3e382e'], par: 8,
    map: [
      '....HHHH....',
      '..F.HHHH.F..',
      '....H##H....',
      '.F........F.',
      '.F..~~~~..F.',
      '....~~~~....',
      '..FF....FF..',
      '............',
    ],
    player: [[0,4,7],[1,7,7],[2,2,6],[3,9,6],[4,5,6],[5,6,7]],
    foes: [['hexer',5,1],['hexer',6,1],['brute',4,2],['brute',7,2],['skirmisher',2,3],['skirmisher',9,3]],
  },
  {
    name: 'VI. The Sunken Chapel', doctrine: 'aggressive', objective: 'defend', rounds: 7, shrineHp: 30,
    goal: 'Defend the chapel shrine for 7 rounds (or rout them).',
    intro: 'Bells under black water. The flame must still be lit at dawn.',
    sky: ['#101c33', '#4a3a5e'], ground: ['#3c3f42', '#303336'], par: 7,
    map: [
      '~~........~~',
      '~~..F##F..~~',
      '.....##.....',
      '..F..SS..F..',
      '..F..SS..F..',
      '.....##.....',
      '.H........H.',
      '............',
    ],
    player: [[0,4,3],[1,7,4],[2,3,1],[3,8,6],[4,6,6],[5,4,5]],
    foes: [['brute',0,3],['brute',11,4],['skirmisher',5,0],['skirmisher',6,7],
           ['hexer',0,7],['hexer',9,0]],
  },
  {
    name: 'VII. Gate of Cinders', doctrine: 'hunter', objective: 'exit', need: 3,
    goal: 'Get 3 wardens through the Dawn Gate before the hunt closes.',
    intro: 'The gate is open for one night only. The hunters know the hour too.',
    sky: ['#33182a', '#8a3a26'], ground: ['#4a3830', '#3c2e28'], par: 8,
    map: [
      '.....##...EE',
      '..F..##..FEE',
      '.....##.....',
      '..H.......H.',
      '.....##..F..',
      '.F...##.....',
      '.....##..H..',
      '..F..##.....',
    ],
    player: [[0,1,3],[1,1,4],[2,0,1],[3,0,6],[4,1,6],[5,0,4]],
    foes: [['skirmisher',8,0],['skirmisher',8,7],['hexer',9,3],['brute',7,4],
           ['skirmisher',10,5],['hexer',7,1]],
  },
  {
    name: 'VIII. Vhal, the Ember Tyrant', doctrine: 'aggressive', objective: 'boss',
    goal: 'Slay VHAL, THE EMBER TYRANT. His guard will not let you pass quietly.',
    intro: 'Everything the company has bled for stands on this one field of ash.',
    sky: ['#1a0f24', '#a03a1e'], ground: ['#45322c', '#382822'], par: 9,
    map: [
      '..FF....FF..',
      '.F...HH...F.',
      '....HSS H...'.replace(' ', '.'),
      '..#..SS..#..',
      '..#......#..',
      '.F..F..F..F.',
      '....FHHF....',
      '............',
    ],
    player: [[0,4,7],[1,7,7],[2,2,6],[3,9,6],[4,5,7],[5,6,7]],
    foes: [['boss',5,2],['brute',4,3],['brute',7,3],['hexer',2,1],['hexer',9,1],
           ['skirmisher',1,4],['skirmisher',10,4]],
  },
];

export const TITLE = 'EMBERFALL TACTICS';
export const SUBTITLE =
  `6 wardens · 5 classes · ${MISSIONS.length} missions · ${TERRAIN_COUNT} terrains · 3 enemy doctrines`;

export function missionGoalText(m, state) {
  if (m.objective === 'defend') {
    return `${m.goal}  Shrine HP ${Math.max(0, state.shrineHp)}/${m.shrineHp} · hold ${Math.min(state.round, m.rounds)}/${m.rounds}`;
  }
  if (m.objective === 'exit') {
    return `${m.goal}  Through: ${state.escaped}/${m.need}`;
  }
  return m.goal;
}
