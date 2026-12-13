// input.js — mouse + keyboard, selection, and the player's half of the turn:
// select a warden, move along the previewed path, attack/heal/use an ability,
// wait, end turn. Also routes every UI button id to its action.

import { BOARD_X, BOARD_Y, TILE, COLS, ROWS, MISSIONS } from './data.js';
import { G, save, persistSave, startMission, unitAt, players, logEvent,
         checkEnd, rollUpgradeOffer, effectiveMove } from './state.js';
import { computeMove, computeTargets, computeAbilityTargets, key } from './path.js';
import { animateMove, performAttack, performAbility, healUnit, floater,
         embers, sleep } from './combat.js';
import { runEnemyPhase, allPlayersDone } from './ai.js';
import { sfx, toggleMute, ensureAudio } from './audio.js';

// ------------------------------------------------------------ selection
export function refreshHighlights() {
  const u = G.selected;
  G.moveTiles = new Map();
  G.targetTiles = new Set();
  if (!u || u.side !== 'player' || u.done || G.phase !== 'player' || G.busy) return;
  if (G.abilityMode) {
    G.targetTiles = computeAbilityTargets(u);
    return;
  }
  if (!u.hasMoved) G.moveTiles = computeMove(u, effectiveMove(u) + (u.dashBonus || 0));
  if (!u.hasActed) G.targetTiles = computeTargets(u);
}

export function selectUnit(u, silent = false) {
  G.selected = u;
  G.abilityMode = false;
  if (u) {
    G.cursor = { x: u.x, y: u.y };
    if (!silent) sfx.select();
  }
  refreshHighlights();
}

function clearSelection() {
  G.selected = null;
  G.abilityMode = false;
  refreshHighlights();
}

// After any action: if the mission ended, show the result; if every warden
// is done, hand over to the enemy automatically.
export async function afterAction() {
  refreshHighlights();
  if (checkEnd()) { await showResult(); return; }
  if (G.phase === 'player' && allPlayersDone() && !G.busy) {
    await sleep(420);
    if (G.phase === 'player' && allPlayersDone()) await endTurn();
  }
}

export async function showResult() {
  const r = G.lastResult;
  if (!r) return;
  await sleep(650);
  G.screen = r.win ? 'victory' : 'defeat';
  if (r.win) sfx.victory(); else sfx.defeat();
}

export async function endTurn() {
  if (G.phase !== 'player' || G.busy || G.screen !== 'battle') return;
  G.busy = true;
  clearSelection();
  await runEnemyPhase(() => {});
  G.busy = false;
  refreshHighlights();
  if (G.phase === 'over') await showResult();
  else {
    const ready = players().find(u => !u.done);
    if (ready) selectUnit(ready, true);
  }
}

// ------------------------------------------------------------ player verbs
async function doMove(u, tile) {
  G.busy = true;
  refreshHighlights();
  const path = tile.path;
  u.x = tile.x; u.y = tile.y;
  u.moved = tile.cost;
  u.hasMoved = true;
  u.dashBonus = 0;
  await animateMove(u, path);
  u.px = u.x; u.py = u.y;
  G.busy = false;
  logEvent(`${u.name} moves to ${String.fromCharCode(65 + u.x)}${u.y + 1}.`);
  // Dawn Gate: stepping through removes the warden from the field, safely.
  if (G.grid[u.y][u.x] === 'E' && G.mission.objective === 'exit') {
    G.escaped += 1;
    floater(u.x, u.y - 0.4, 'THROUGH THE GATE!', '#a8ffd8', true);
    embers(u.x, u.y, 18);
    sfx.gate();
    logEvent(`${u.name} slips through the Dawn Gate (${G.escaped}/${G.mission.need}).`, 'good');
    G.units = G.units.filter(q => q !== u);
    clearSelection();
    await afterAction();
    return;
  }
  selectUnit(u, true);
  await afterAction();
}

async function doAttack(u, target) {
  G.busy = true;
  G.moveTiles = new Map(); G.targetTiles = new Set();
  u.hasActed = true; u.done = true;
  await performAttack(u, target);
  G.busy = false;
  clearSelection();
  await afterAction();
}

async function doHeal(u, target) {
  G.busy = true;
  G.moveTiles = new Map(); G.targetTiles = new Set();
  u.hasActed = true; u.done = true;
  sfx.heal();
  healUnit(target, u.heal, u.name);
  await sleep(380);
  G.busy = false;
  clearSelection();
  await afterAction();
}

async function doAbility(u, tx, ty) {
  G.busy = true;
  G.abilityMode = false;
  G.moveTiles = new Map(); G.targetTiles = new Set();
  const result = await performAbility(u, tx, ty);
  G.busy = false;
  if (result === 'dash') {
    // Second Wind: movement re-opens, the warden may still act afterwards.
    selectUnit(u, true);
    refreshHighlights();
    return;
  }
  u.hasActed = true; u.done = true;
  clearSelection();
  await afterAction();
}

function doWait(u) {
  u.done = true; u.hasActed = true; u.hasMoved = true;
  logEvent(`${u.name} waits, watching the ash.`);
  sfx.cancel();
  clearSelection();
  afterAction();
}

// ------------------------------------------------------------ tile clicks
export async function clickTile(x, y) {
  if (G.screen !== 'battle' || G.phase !== 'player' || G.busy || G.help || G.paused) return;
  G.cursor = { x, y };
  const clicked = unitAt(x, y);
  const sel = G.selected;
  // Ability targeting takes precedence.
  if (sel && G.abilityMode) {
    if (G.targetTiles.has(key(x, y))) { await doAbility(sel, x, y); return; }
    G.abilityMode = false;
    refreshHighlights();
    sfx.cancel();
    return;
  }
  if (sel && !sel.done && G.targetTiles.has(key(x, y)) && clicked) {
    if (clicked.side === 'enemy') { await doAttack(sel, clicked); return; }
    if (clicked.side === 'player' && sel.heal > 0) { await doHeal(sel, clicked); return; }
  }
  if (sel && !sel.done && !sel.hasMoved && G.moveTiles.has(key(x, y)) &&
      !(x === sel.x && y === sel.y)) {
    await doMove(sel, G.moveTiles.get(key(x, y)));
    return;
  }
  if (clicked && clicked.side === 'player') { selectUnit(clicked); return; }
  if (clicked && clicked.side === 'enemy') {
    logEvent(`${clicked.name}: ${clicked.hp}/${clicked.maxHp} HP. ` +
      (sel ? 'Out of reach — move closer or pick another target.' : 'Select a warden first.'));
    sfx.cancel();
    return;
  }
  clearSelection();
}

// ------------------------------------------------------------ buttons
export async function handleButton(id) {
  ensureAudio();
  if (id === 'mute') { toggleMute(); return; }
  if (id === 'help') { G.help = true; sfx.select(); return; }
  if (id === 'close-help') { G.help = false; sfx.cancel(); return; }
  if (id === 'menu') { G.screen = 'menu'; G.paused = false; sfx.cancel(); return; }
  if (id === 'missions') { G.screen = 'missions'; G.paused = false; sfx.select(); return; }
  if (id === 'play') {
    const next = Math.min(save.unlocked - 1, MISSIONS.length - 1);
    beginMission(next);
    return;
  }
  if (id.startsWith('mission-')) {
    beginMission(Number(id.slice('mission-'.length)));
    return;
  }
  if (id === 'resume') { G.paused = false; sfx.confirm(); return; }
  if (id === 'restart' || id === 'retry') { beginMission(G.missionIndex); return; }
  if (id === 'endturn') { sfx.confirm(); await endTurn(); return; }
  if (id === 'wait') { if (G.selected) doWait(G.selected); return; }
  if (id === 'ability') {
    const u = G.selected;
    if (!u || !u.ability || u.cd > 0 || u.hasActed || G.busy) return;
    if (u.ability.kind === 'instant') { await doAbility(u, u.x, u.y); return; }
    G.abilityMode = !G.abilityMode;
    sfx.select();
    refreshHighlights();
    return;
  }
  if (id === 'upgrade') {
    rollUpgradeOffer();
    G.screen = 'upgrade';
    sfx.upgrade();
    return;
  }
  if (id.startsWith('upgrade-')) {
    const offer = G.upgradeOffer[Number(id.slice('upgrade-'.length))];
    if (offer) {
      save.upgrades.push(offer.id);
      persistSave();
      logEvent(`Blessing taken: ${offer.name}.`);
    }
    sfx.upgrade();
    beginMission(Math.min(G.missionIndex + 1, MISSIONS.length - 1));
    return;
  }
  if (id === 'complete') { G.screen = 'complete'; sfx.victory(); return; }
}

export function beginMission(index) {
  G.help = false;
  G.paused = false;
  startMission(index);
  sfx.banner();
  const first = players().find(u => !u.done);
  if (first) selectUnit(first, true);
}

// ------------------------------------------------------------ DOM wiring
export function attachInput(canvas) {
  const toGame = evt => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (evt.clientX - rect.left) * (1280 / rect.width),
      y: (evt.clientY - rect.top) * (720 / rect.height),
    };
  };
  canvas.addEventListener('mousemove', evt => {
    const p = toGame(evt);
    G.mouse = p;
    const tx = Math.floor((p.x - BOARD_X) / TILE);
    const ty = Math.floor((p.y - BOARD_Y) / TILE);
    G.hover = (tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS) ? { x: tx, y: ty } : { x: -1, y: -1 };
  });
  canvas.addEventListener('mouseleave', () => { G.hover = { x: -1, y: -1 }; });
  canvas.addEventListener('click', async evt => {
    ensureAudio();
    canvas.focus();
    const p = toGame(evt);
    // Buttons first (topmost registered last wins).
    for (let i = G.buttons.length - 1; i >= 0; i--) {
      const b = G.buttons[i];
      if (!b.disabled && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
        await handleButton(b.id);
        return;
      }
    }
    if (G.help || G.paused) return;
    const tx = Math.floor((p.x - BOARD_X) / TILE);
    const ty = Math.floor((p.y - BOARD_Y) / TILE);
    if (tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS) await clickTile(tx, ty);
  });
  canvas.addEventListener('keydown', async evt => {
    const k = evt.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(k)) {
      evt.preventDefault();
    }
    ensureAudio();
    if (k === 'm') { toggleMute(); return; }
    if (k === 'h') { G.help = !G.help; return; }
    if (G.help) { if (k === 'escape') G.help = false; return; }
    if (k === 'escape') {
      if (G.abilityMode) { G.abilityMode = false; refreshHighlights(); }
      else if (G.selected && G.screen === 'battle') clearSelection();
      else if (G.screen === 'battle') G.paused = !G.paused;
      return;
    }
    if (G.paused) return;
    if (G.screen !== 'battle') {
      if (k === 'enter' || k === ' ') {
        if (G.screen === 'menu') await handleButton('play');
        else if (G.screen === 'victory') {
          await handleButton(G.missionIndex >= MISSIONS.length - 1 ? 'complete' : 'upgrade');
        } else if (G.screen === 'defeat') await handleButton('retry');
        else if (G.screen === 'complete') await handleButton('missions');
      }
      return;
    }
    const moveCursor = (dx, dy) => {
      G.cursor = {
        x: Math.max(0, Math.min(COLS - 1, G.cursor.x + dx)),
        y: Math.max(0, Math.min(ROWS - 1, G.cursor.y + dy)),
      };
      G.hover = { ...G.cursor };
      sfx.step();
    };
    if (k === 'arrowleft' || k === 'a') moveCursor(-1, 0);
    else if (k === 'arrowright' || k === 'd') moveCursor(1, 0);
    else if (k === 'arrowup' || k === 'w') moveCursor(0, -1);
    else if (k === 'arrowdown' || k === 's') moveCursor(0, 1);
    else if (k === 'enter' || k === ' ') await clickTile(G.cursor.x, G.cursor.y);
    else if (k === 'e') await endTurn();
    else if (k === 'tab') {
      const ready = players().filter(u => !u.done);
      if (!ready.length) return;
      const idx = G.selected ? ready.indexOf(G.selected) : -1;
      selectUnit(ready[(idx + 1) % ready.length]);
    } else if (k === 'q') {
      if (G.selected) await handleButton('ability');
    } else if (k === 'x') {
      if (G.selected && !G.selected.done) doWait(G.selected);
    }
  });
}
