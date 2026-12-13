// ai.js — the enemy phase. Every enemy plans a real move: it enumerates the
// tiles it can reach, scores every attack it could make from each of them
// (expected damage, kills, wounded/healer priority, cover, doctrine), then
// walks its path and strikes. Three doctrines bend the scoring:
//   aggressive — nearest warden, trades to the death
//   defensive  — holds near the shrine, only engages in reach
//   hunter     — flanks for healers/wounded, retreats when badly hurt

import { G, players, enemies, logEvent, showBanner, refreshSide, tickStatuses,
         checkEnd, unitAt, dist, effectiveMove } from './state.js';
import { computeMove, canAttack, tileDefense, shrineTiles, key } from './path.js';
import { forecast, performAttack, animateMove, damageUnit, attackShrine, sleep } from './combat.js';
import { sfx } from './audio.js';

function nearestShrineDist(x, y) {
  const tiles = shrineTiles();
  if (!tiles.length) return 99;
  return Math.min(...tiles.map(t => Math.abs(t.x - x) + Math.abs(t.y - y)));
}

// Score one hypothetical: stand on (x,y), attack target (or null = just move).
function scoreOption(unit, x, y, target, doctrine) {
  let score = tileDefense(x, y) * 1.6;               // prefer cover/crags
  const travel = Math.abs(x - unit.x) + Math.abs(y - unit.y);
  score -= travel * 0.15;                              // mild laziness
  if (target) {
    const fc = forecast(unit, target, x, y);
    const expected = (fc.hit / 100) * (fc.dmg + (fc.crit / 100) * (fc.critDmg - fc.dmg));
    score += expected * 2.2;
    if (fc.dmg >= target.hp) score += 26;             // secure the kill
    else if (fc.critDmg >= target.hp) score += 9;     // maybe the kill
    score += (1 - target.hp / target.maxHp) * 10;     // focus the wounded
    if (target.kind === 'mender') score += doctrine === 'hunter' ? 22 : 9;
    if (target.kind === 'pyre' || target.kind === 'archer') score += 5;
    if (fc.counter) score -= (fc.counter.hit / 100) * fc.counter.dmg * 1.1;
    if (fc.flank) score += 6;
    if (unit.hex) score += 4;                          // spreading slow is good
    if (unit.splash) score += 3;
  } else {
    // No attack from here: value closing distance / holding position.
    const foes = players();
    if (!foes.length) return score;
    const nearest = Math.min(...foes.map(p => Math.abs(p.x - x) + Math.abs(p.y - y)));
    if (doctrine === 'defensive') {
      score -= nearestShrineDist(x, y) * 2.4;          // stay by the flame
      score -= Math.max(0, 4 - nearest) * 1.2;         // don't overextend
    } else if (doctrine === 'hunter') {
      const prey = foes.slice().sort((a, b) =>
        (a.kind === 'mender' ? 0 : 1) - (b.kind === 'mender' ? 0 : 1) ||
        a.hp / a.maxHp - b.hp / b.maxHp)[0];
      score -= (Math.abs(prey.x - x) + Math.abs(prey.y - y)) * 2.0;
    } else {
      score -= nearest * 2.2;                          // charge
    }
  }
  if (doctrine === 'defensive' && target) {
    score -= nearestShrineDist(x, y) * 1.1;            // fight near home
  }
  return score;
}

function planUnit(unit, doctrine) {
  const reach = computeMove(unit);
  const foes = players();
  let best = null;
  for (const tile of reach.values()) {
    // Option: move only.
    let s = scoreOption(unit, tile.x, tile.y, null, doctrine);
    if (!best || s > best.score) best = { score: s, tile, target: null };
    // Options: move then attack each foe in range from there.
    for (const foe of foes) {
      if (!canAttack(unit, foe, tile.x, tile.y)) continue;
      s = scoreOption(unit, tile.x, tile.y, foe, doctrine);
      if (s > best.score) best = { score: s, tile, target: foe };
    }
    // Defend missions: striking the shrine is an option from beside it.
    if (G.mission.objective === 'defend' && nearestShrineDist(tile.x, tile.y) <= 1) {
      s = 30 + tileDefense(tile.x, tile.y);
      if (doctrine === 'defensive') s += 8;
      if (s > best.score) best = { score: s, tile, target: 'shrine' };
    }
  }
  // Hunter doctrine: badly hurt hunters break off toward cover away from foes.
  if (doctrine === 'hunter' && unit.hp <= unit.maxHp * 0.3 && foes.length) {
    let retreat = null;
    for (const tile of reach.values()) {
      const nearest = Math.min(...foes.map(p => Math.abs(p.x - tile.x) + Math.abs(p.y - tile.y)));
      const s = nearest * 3 + tileDefense(tile.x, tile.y) * 2;
      if (!retreat || s > retreat.score) retreat = { score: s, tile, target: null };
    }
    if (retreat && (!best.target || best.score < 34)) {
      logEvent(`${unit.name} falls back to cover.`);
      return retreat;
    }
  }
  // Defensive doctrine: if nobody is in reach, mostly hold position.
  if (doctrine === 'defensive' && best && !best.target) {
    const home = reach.get(key(unit.x, unit.y));
    const anyNear = foes.some(p => dist(unit, p) <= effectiveMove(unit) + unit.range[1] + 1);
    if (!anyNear && home) return { score: 0, tile: home, target: null };
  }
  return best;
}

async function takeEnemyTurn(unit, doctrine) {
  if (unit.hp <= 0 || players().length === 0) return;
  const plan = planUnit(unit, doctrine);
  if (!plan) return;
  const { tile, target } = plan;
  if (tile.x !== unit.x || tile.y !== unit.y) {
    const from = { x: unit.x, y: unit.y };
    unit.x = tile.x; unit.y = tile.y;
    unit.moved = tile.cost;
    await animateMove(unit, tile.path);
    unit.px = unit.x; unit.py = unit.y;
    if (from.x !== unit.x || from.y !== unit.y) {
      // (movement already narrated by animation; keep log for blows)
    }
  }
  if (target === 'shrine' && G.shrineHp > 0) {
    await attackShrine(unit);
  } else if (target && target.hp > 0 && canAttack(unit, target)) {
    await performAttack(unit, target);
  }
  unit.done = true;
  await sleep(150);
}

// Full enemy phase, then hand control back (or end the mission).
export async function runEnemyPhase(onDone) {
  G.phase = 'enemy';
  G.selected = null;
  G.moveTiles = new Map();
  G.targetTiles = new Set();
  G.abilityMode = false;
  showBanner(`ROUND ${G.round} — ENEMY PHASE`);
  sfx.banner();
  logEvent(`— Enemy phase (${G.mission.doctrine}) —`, 'bad');
  await sleep(750);
  tickStatuses('enemy', { damage: (u, n, k) => damageUnit(u, n, k) });
  if (checkEnd()) { onDone(); return; }
  const doctrine = G.mission.doctrine;
  // Boss and brutes act first so the line visibly advances as a wave.
  const order = enemies().sort((a, b) =>
    (b.kind === 'boss') - (a.kind === 'boss') || b.maxHp - a.maxHp);
  for (const unit of order) {
    if (G.phase === 'over') break;
    await takeEnemyTurn(unit, doctrine);
    if (checkEnd()) break;
    if (players().length === 0) break;
  }
  if (G.phase !== 'over') {
    G.round += 1;
    if (checkEnd()) { onDone(); return; }   // defend: survived the rounds
    G.phase = 'player';
    refreshSide('player');
    tickStatuses('player', { damage: (u, n, k) => damageUnit(u, n, k) });
    showBanner(`ROUND ${G.round} — YOUR MOVE`);
    sfx.banner();
    logEvent(`— Round ${G.round}: your move —`, 'gold');
    if (checkEnd()) { onDone(); return; }
  }
  onDone();
}

export function allPlayersDone() {
  const alive = players();
  return alive.length > 0 && alive.every(u => u.done);
}

export { unitAt };
