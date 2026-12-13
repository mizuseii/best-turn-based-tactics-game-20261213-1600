// state.js — the single mutable game state, seeded RNG, campaign save,
// mission setup, logging and small shared helpers every other module uses.

import { CLASSES, ENEMIES, MISSIONS, SQUAD, TERRAIN, UPGRADES } from './data.js';

// ------------------------------------------------------------------- RNG
// mulberry32: tiny, fast, seedable via ?seed= so a battle can be replayed.
let rngState = 123456789;
export function seedRng(n) { rngState = (n >>> 0) || 1; }
export function rand() {
  rngState |= 0; rngState = (rngState + 0x6D2B79F5) | 0;
  let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function randInt(a, b) { return a + Math.floor(rand() * (b - a + 1)); }
export function chance(pct) { return rand() * 100 < pct; }
// Deterministic per-tile hash for decoration (never consumes combat RNG).
export function tileHash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 974634211) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// ------------------------------------------------------------------- save
const SAVE_KEY = 'emberfall-tactics-v1';
export const save = {
  unlocked: 1,            // missions 0..unlocked-1 are playable
  stars: {},              // missionIndex -> 1..3
  upgrades: [],           // upgrade ids, may repeat (they stack)
  muted: false,
  campaignDone: false,
};
export function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) Object.assign(save, JSON.parse(raw));
  } catch (e) { /* private mode: play unsaved */ }
}
export function persistSave() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ }
}
export function upgradeCount(id) { return save.upgrades.filter(u => u === id).length; }

// ------------------------------------------------------------------- state
export const G = {
  screen: 'menu',          // menu | missions | battle | upgrade | victory | defeat | complete
  help: false,
  paused: false,
  missionIndex: 0,
  mission: null,
  grid: [],                // grid[y][x] = terrain char
  units: [],               // every living unit, both sides
  round: 1,
  phase: 'player',         // player | enemy | over
  selected: null,          // unit object or null
  hover: { x: -1, y: -1 },
  cursor: { x: 0, y: 0 },
  moveTiles: new Map(),    // "x,y" -> {cost, path:[{x,y}]}
  targetTiles: new Set(),  // "x,y" attackable/healable right now
  abilityMode: false,
  banner: '', bannerT: 0,  // phase banner text + seconds left
  log: [],
  particles: [],
  floaters: [],            // damage numbers
  projectiles: [],
  shake: 0,
  time: 0,
  busy: false,             // an animation / enemy phase is running
  shrineHp: 0,
  escaped: 0,
  stats: null,
  upgradeOffer: [],
  lastResult: null,
  demo: null,
  mouse: { x: 0, y: 0 },
  buttons: [],             // rebuilt every frame by ui.js: {x,y,w,h,id,label}
};

export function logEvent(text, kind = '') {
  G.log.push({ text, kind });
  if (G.log.length > 40) G.log.shift();
}

export function unitAt(x, y) {
  return G.units.find(u => u.hp > 0 && u.x === x && u.y === y) || null;
}
export function terrainAt(x, y) {
  if (x < 0 || y < 0 || y >= G.grid.length || x >= G.grid[0].length) return null;
  return TERRAIN[G.grid[y][x]];
}
export function dist(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }
export function players() { return G.units.filter(u => u.side === 'player' && u.hp > 0); }
export function enemies() { return G.units.filter(u => u.side === 'enemy' && u.hp > 0); }

// ------------------------------------------------------------ unit factory
let nextId = 1;
function makeUnit(side, kindId, name, x, y) {
  const base = side === 'player' ? CLASSES[kindId] : ENEMIES[kindId];
  const u = {
    id: nextId++, side, kind: kindId, name: name || base.name,
    x, y, px: x, py: y,           // px/py = render position (tweened)
    maxHp: base.hp, hp: base.hp,
    move: base.move, dmg: base.dmg, range: base.range.slice(),
    hit: base.hit, crit: base.crit,
    icon: base.icon, color: base.color, cloak: base.cloak,
    role: base.role, splash: base.splash || 0, charge: base.charge || 0,
    heal: base.heal || 0, hex: !!base.hex,
    ability: base.ability || null, cd: 0,
    moved: 0, hasMoved: false, hasActed: false, done: false,
    burn: 0, slow: 0, shield: 0, flash: 0, lunge: 0, lungeDir: { x: 0, y: 0 },
    facing: side === 'player' ? 1 : -1, dead: false, deathT: 0,
  };
  if (side === 'player') applyUpgrades(u);
  return u;
}

function applyUpgrades(u) {
  u.maxHp += 4 * upgradeCount('vigor');
  u.hp = u.maxHp;
  u.dmg += upgradeCount('edge');
  u.move += upgradeCount('boots');
  u.hit += 6 * upgradeCount('focus');
  u.crit += 7 * upgradeCount('crit');
  if (upgradeCount('ward') > 0) u.shield = 8 * upgradeCount('ward');
  if (u.kind === 'mender') u.heal += 4 * upgradeCount('mend');
}
export function abilityCd(u) {
  if (!u.ability) return 0;
  return Math.max(1, u.ability.cd - upgradeCount('kindle'));
}

// ------------------------------------------------------------ mission setup
export function startMission(index) {
  const m = MISSIONS[index];
  G.missionIndex = index;
  G.mission = m;
  G.grid = m.map.map(row => row.split(''));
  G.units = [];
  G.round = 1;
  G.phase = 'player';
  G.selected = null;
  G.abilityMode = false;
  G.moveTiles = new Map();
  G.targetTiles = new Set();
  G.log = [];
  G.particles = []; G.floaters = []; G.projectiles = [];
  G.shrineHp = m.shrineHp || 0;
  G.escaped = 0;
  G.busy = false;
  G.paused = false;
  G.help = false;
  G.stats = { dealt: 0, taken: 0, healed: 0, kills: 0, lost: 0, crits: 0 };
  for (const [squadIdx, x, y] of m.player) {
    const s = SQUAD[squadIdx];
    G.units.push(makeUnit('player', s.cls, s.name, x, y));
  }
  for (const [kind, x, y] of m.foes) {
    G.units.push(makeUnit('enemy', kind, null, x, y));
  }
  G.screen = 'battle';
  showBanner(`ROUND 1 — YOUR MOVE`);
  logEvent(`${m.name} — ${m.goal}`, 'gold');
  logEvent(`Enemy doctrine: ${m.doctrine.toUpperCase()}. Click a warden to begin.`);
  const first = players()[0];
  if (first) { G.cursor = { x: first.x, y: first.y }; }
}

export function showBanner(text) {
  G.banner = text;
  G.bannerT = 1.6;
}

// ------------------------------------------------------------ turn resets
export function refreshSide(side) {
  for (const u of G.units) {
    if (u.side !== side || u.hp <= 0) continue;
    u.hasMoved = false;
    u.hasActed = false;
    u.done = false;
    u.moved = 0;
    if (u.cd > 0) u.cd -= 1;
  }
}

// Status ticks at the start of a side's phase. Returns units killed by burn.
export function tickStatuses(side, hooks) {
  const killed = [];
  for (const u of G.units) {
    if (u.side !== side || u.hp <= 0) continue;
    if (u.burn > 0) {
      u.burn -= 1;
      hooks.damage(u, 4, 'burn');
      logEvent(`${u.name} burns for 4.`, 'bad');
      if (u.hp <= 0) killed.push(u);
    }
    if (u.slow > 0) u.slow -= 1;
  }
  return killed;
}

export function effectiveMove(u) {
  // Slow bites first; Second Wind's dash bonus stacks on top for one move.
  return Math.max(1, u.move - (u.slow > 0 ? 2 : 0)) + (u.dashBonus || 0);
}

// ------------------------------------------------------------ end of mission
export function checkEnd() {
  if (G.screen !== 'battle' || G.phase === 'over') return false;
  const m = G.mission;
  const alive = players().length;
  const foes = enemies();
  let result = null;
  if (alive === 0) result = { win: false, why: 'The company has fallen.' };
  else if (m.objective === 'defend' && G.shrineHp <= 0) {
    result = { win: false, why: 'The Ember Shrine was extinguished.' };
  } else if (m.objective === 'boss' && !foes.some(u => u.kind === 'boss')) {
    result = { win: true, why: 'Vhal is ash on the wind. The dawn returns.' };
  } else if (m.objective === 'exit' && G.escaped >= m.need) {
    result = { win: true, why: `${G.escaped} wardens slipped through the Dawn Gate.` };
  } else if (foes.length === 0) {
    result = { win: true, why: 'The field is yours. Every enemy is down.' };
  } else if (m.objective === 'defend' && G.round > m.rounds) {
    result = { win: true, why: `The shrine still burns after ${m.rounds} rounds.` };
  }
  if (!result) return false;
  G.phase = 'over';
  G.busy = false;
  result.rounds = G.round;
  result.stars = result.win ? starsFor(m) : 0;
  G.lastResult = result;
  if (result.win) {
    const prev = save.stars[G.missionIndex] || 0;
    if (result.stars > prev) save.stars[G.missionIndex] = result.stars;
    if (G.missionIndex + 1 >= save.unlocked && G.missionIndex + 1 < MISSIONS.length) {
      save.unlocked = G.missionIndex + 2;
    }
    if (G.missionIndex === MISSIONS.length - 1) save.campaignDone = true;
    persistSave();
  }
  return true;
}

function starsFor(m) {
  let stars = 1;
  if (G.stats.lost === 0) stars += 1;
  if (G.round <= m.par) stars += 1;
  return Math.min(3, stars);
}

export function rollUpgradeOffer() {
  const pool = UPGRADES.slice();
  const offer = [];
  while (offer.length < 3 && pool.length) {
    offer.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
  }
  G.upgradeOffer = offer;
  return offer;
}

export function totalStars() {
  return Object.values(save.stars).reduce((a, b) => a + b, 0);
}
