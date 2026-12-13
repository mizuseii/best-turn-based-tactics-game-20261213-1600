// main.js — boot, the render loop, ?seed= / ?demo= staging for screenshots,
// and a small window.__game handle so automated playtests can drive a battle.

import { G, loadSave, seedRng, startMission, players, enemies, unitAt,
         logEvent, save } from './state.js';
import { paintUI } from './ui.js';
import { updateFx } from './render.js';
import { attachInput, selectUnit, beginMission, endTurn, clickTile,
         refreshHighlights } from './input.js';
import { embers } from './combat.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);

loadSave();
seedRng(Number(params.get('seed')) || 20261213);
attachInput(canvas);
canvas.focus();

// ------------------------------------------------------------ demo staging
// ?demo=cover|menu|missions|battle|victory stages a deterministic scene so
// screenshots show the real game mid-action (ranges, forecast, HUD, log).
function stageCover() {
  startMission(4); // V. Crags of the Long Watch — defensive hexers on crags
  G.round = 3;
  G.banner = ''; G.bannerT = 0;
  const byName = n => G.units.find(u => u.name === n);
  const place = (u, x, y, hp) => {
    if (!u) return;
    u.x = x; u.y = y; u.px = x; u.py = y;
    if (hp) u.hp = hp;
  };
  // Wardens advanced to the water line, Wren covering from the south bank.
  place(byName('Sera'), 2, 4, 24);
  place(byName('Bram'), 7, 3, 19);
  place(byName('Wren'), 3, 4, 20);
  place(byName('Cass'), 9, 4, 22);
  place(byName('Ivo'), 5, 6, 15);
  place(byName('Mira'), 6, 6, 21);
  const foes = enemies();
  if (foes[2]) place(foes[2], 4, 2, 21);   // brute on the crag
  if (foes[3]) place(foes[3], 7, 2, 28);
  if (foes[4]) place(foes[4], 2, 3, 11);   // skirmisher closing on Sera
  if (foes[5]) place(foes[5], 8, 3, 14);
  byName('Sera').shield = 8;
  if (foes[4]) foes[4].burn = 1;
  G.stats = { dealt: 47, taken: 26, healed: 9, kills: 1, lost: 0, crits: 2 };
  G.log = [];
  logEvent('V. Crags of the Long Watch — take the high ground.', 'gold');
  logEvent('Ivo ignites the Ash Skirmisher — burning!', 'good');
  logEvent('Sera raises Shieldwall over the front line.', 'good');
  logEvent('Gloam Hexer hits Bram for 7 — slowed.', 'bad');
  logEvent('— Round 3: your move —', 'gold');
  // Wren selected, hovering the brute: move wash + target brackets + forecast.
  const wren = byName('Wren');
  selectUnit(wren, true);
  G.hover = { x: 4, y: 2 };
  G.cursor = { x: 4, y: 2 };
  embers(4, 2, 10);
  embers(5.5, 1, 8);
}

function stageDemo(name) {
  G.demo = name;
  if (name === 'cover' || name === 'battle') stageCover();
  else if (name === 'menu') G.screen = 'menu';
  else if (name === 'missions') {
    save.unlocked = 6;
    save.stars = { 0: 3, 1: 2, 2: 3, 3: 1, 4: 2 };
    save.upgrades = ['vigor', 'edge', 'boots'];
    G.screen = 'missions';
  } else if (name === 'victory') {
    startMission(7);
    G.round = 8;
    G.stats = { dealt: 214, taken: 88, healed: 41, kills: 7, lost: 1, crits: 6 };
    G.lastResult = {
      win: true, stars: 2, rounds: 8,
      why: 'Vhal is ash on the wind. The dawn returns.',
    };
    G.screen = 'victory';
  } else if (name === 'help') {
    stageCover();
    G.help = true;
  }
}
if (params.get('demo')) stageDemo(params.get('demo'));

// ------------------------------------------------------------ test handle
window.__game = {
  G,
  beginMission,
  endTurn,
  clickTile,
  selectUnit,
  refreshHighlights,
  players,
  enemies,
  unitAt,
  state() {
    return {
      screen: G.screen, phase: G.phase, round: G.round, busy: G.busy,
      mission: G.mission ? G.mission.name : null,
      players: players().map(u => ({ name: u.name, x: u.x, y: u.y, hp: u.hp, done: u.done })),
      enemies: enemies().map(u => ({ name: u.name, x: u.x, y: u.y, hp: u.hp })),
      selected: G.selected ? G.selected.name : null,
      moveTiles: G.moveTiles.size, targets: G.targetTiles.size,
      log: G.log.slice(-5).map(e => e.text),
    };
  },
  // Playtest helpers: resolve a mission immediately to exercise end screens.
  winNow() {
    for (const u of enemies()) { u.hp = 0; u.dead = true; }
    G.phase = 'player';
    return import('./state.js').then(m => {
      const ended = m.checkEnd();
      if (ended) { G.screen = 'victory'; }
      return ended;
    });
  },
};

// ------------------------------------------------------------ loop
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  G.time += dt;
  updateFx(dt);
  // Ambient shrine embers during battle.
  if (G.screen === 'battle' && Math.random() < dt * 2.2) {
    for (let y = 0; y < G.grid.length; y++) {
      for (let x = 0; x < G.grid[y].length; x++) {
        if (G.grid[y][x] === 'S' && Math.random() < 0.5) embers(x, y, 1);
      }
    }
  }
  paintUI(ctx);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
