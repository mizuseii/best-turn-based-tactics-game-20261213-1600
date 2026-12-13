// path.js — Dijkstra movement over terrain costs with zone-of-control,
// attack-range enumeration, and line-of-sight for ranged attacks.

import { COLS, ROWS, TERRAIN } from './data.js';
import { G, terrainAt, unitAt, effectiveMove } from './state.js';

export const key = (x, y) => `${x},${y}`;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// A tile is in an enemy zone of control if an opposing unit stands beside it.
// Entering ZoC ends your movement there (classic tactics rule): you may stop
// and fight, but you may not slip past a guarded line for free.
export function inZoC(unit, x, y) {
  for (const [dx, dy] of DIRS) {
    const other = unitAt(x + dx, y + dy);
    if (other && other.side !== unit.side) return true;
  }
  return false;
}

function passableFor(unit, x, y) {
  if (!inBounds(x, y)) return false;
  const t = terrainAt(x, y);
  if (!t || t.cost === Infinity) return false;
  const occupant = unitAt(x, y);
  if (occupant && occupant.side !== unit.side) return false; // cannot enter foe tile
  return true;
}

// Dijkstra from the unit's tile. Returns Map key -> {x, y, cost, path} for
// every tile the unit may END its move on (allies may be passed through but
// not stopped on). The unit's own tile is included with cost 0.
export function computeMove(unit, budget = effectiveMove(unit)) {
  const result = new Map();
  const best = new Map();
  const startK = key(unit.x, unit.y);
  best.set(startK, 0);
  // Small board (96 tiles): a simple array-based priority scan is plenty.
  const frontier = [{ x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] }];
  while (frontier.length) {
    let bi = 0;
    for (let i = 1; i < frontier.length; i++) {
      if (frontier[i].cost < frontier[bi].cost) bi = i;
    }
    const node = frontier.splice(bi, 1)[0];
    const k = key(node.x, node.y);
    if (node.cost > (best.get(k) ?? Infinity)) continue;
    const occupant = unitAt(node.x, node.y);
    if (!occupant || occupant === unit) {
      result.set(k, { x: node.x, y: node.y, cost: node.cost, path: node.path });
    }
    // ZoC: movement stops on entering a guarded tile (unless it is home).
    if (!(node.x === unit.x && node.y === unit.y) && inZoC(unit, node.x, node.y)) continue;
    for (const [dx, dy] of DIRS) {
      const nx = node.x + dx, ny = node.y + dy;
      if (!passableFor(unit, nx, ny)) continue;
      const step = terrainAt(nx, ny).cost;
      const nc = node.cost + step;
      if (nc > budget) continue;
      const nk = key(nx, ny);
      if (nc < (best.get(nk) ?? Infinity)) {
        best.set(nk, nc);
        frontier.push({ x: nx, y: ny, cost: nc, path: [...node.path, { x: nx, y: ny }] });
      }
    }
  }
  return result;
}

// Path to one tile even if beyond this turn's budget (AI approach marches).
// Ignores ZoC stopping but still respects terrain and enemy bodies.
export function findPath(unit, tx, ty, budget = 99) {
  const best = new Map([[key(unit.x, unit.y), 0]]);
  const frontier = [{ x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] }];
  let goal = null;
  while (frontier.length) {
    let bi = 0;
    for (let i = 1; i < frontier.length; i++) {
      if (frontier[i].cost < frontier[bi].cost) bi = i;
    }
    const node = frontier.splice(bi, 1)[0];
    if (node.x === tx && node.y === ty) { goal = node; break; }
    if (node.cost > (best.get(key(node.x, node.y)) ?? Infinity)) continue;
    for (const [dx, dy] of DIRS) {
      const nx = node.x + dx, ny = node.y + dy;
      if (!passableFor(unit, nx, ny)) continue;
      const nc = node.cost + terrainAt(nx, ny).cost;
      if (nc > budget) continue;
      const nk = key(nx, ny);
      if (nc < (best.get(nk) ?? Infinity)) {
        best.set(nk, nc);
        frontier.push({ x: nx, y: ny, cost: nc, path: [...node.path, { x: nx, y: ny }] });
      }
    }
  }
  return goal ? goal.path : null;
}

// Effective max range: ranged units on a High Crag shoot one tile farther.
export function maxRange(unit, fromX = unit.x, fromY = unit.y) {
  const t = terrainAt(fromX, fromY);
  const bonus = (t && t.id === 'hill' && unit.range[1] >= 2) ? 1 : 0;
  return unit.range[1] + bonus;
}
export function inRange(unit, tx, ty, fromX = unit.x, fromY = unit.y) {
  const d = Math.abs(tx - fromX) + Math.abs(ty - fromY);
  return d >= unit.range[0] && d <= maxRange(unit, fromX, fromY);
}

// Walls and only walls block shots; forest gives cover instead of blocking.
export function hasLoS(x0, y0, x1, y1) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = Math.round(x0 + (x1 - x0) * t);
    const y = Math.round(y0 + (y1 - y0) * t);
    if (x === x0 && y === y0) continue;
    if (x === x1 && y === y1) continue;
    const terr = terrainAt(x, y);
    if (terr && terr.id === 'wall') return false;
  }
  return true;
}

export function canAttack(unit, target, fromX = unit.x, fromY = unit.y) {
  if (!target || target.hp <= 0) return false;
  if (!inRange(unit, target.x, target.y, fromX, fromY)) return false;
  if (unit.range[1] >= 2 && !hasLoS(fromX, fromY, target.x, target.y)) return false;
  return true;
}

// Every tile the unit could strike from where it stands (for the red wash),
// plus healable ally tiles for the Mender.
export function computeTargets(unit) {
  const tiles = new Set();
  for (const other of G.units) {
    if (other.hp <= 0 || other === unit) continue;
    const foe = other.side !== unit.side;
    if (foe && canAttack(unit, other)) tiles.add(key(other.x, other.y));
    if (!foe && unit.heal > 0 && other.hp < other.maxHp) {
      const d = Math.abs(other.x - unit.x) + Math.abs(other.y - unit.y);
      if (d >= 1 && d <= 2) tiles.add(key(other.x, other.y));
    }
  }
  return tiles;
}

// Tiles an ability may be aimed at, by ability kind.
export function computeAbilityTargets(unit) {
  const tiles = new Set();
  const ab = unit.ability;
  if (!ab) return tiles;
  const r = ab.range || 0;
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
      if (d > r) continue;
      if (ab.kind === 'tile') tiles.add(key(x, y));
      const occ = unitAt(x, y);
      if (!occ) continue;
      if (ab.kind === 'enemy' && occ.side !== unit.side) tiles.add(key(x, y));
      if (ab.kind === 'ally' && occ.side === unit.side && occ !== unit) tiles.add(key(x, y));
    }
  }
  return tiles;
}

// How good is a tile to stand on? Used by the AI for cover-seeking.
export function tileDefense(x, y) {
  const t = terrainAt(x, y);
  if (!t) return -99;
  return t.cover / 10 + t.def * 2 + (t.id === 'hill' ? 1.5 : 0);
}

export function shrineTiles() {
  const out = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (G.grid[y] && G.grid[y][x] === 'S') out.push({ x, y });
    }
  }
  return out;
}

export { TERRAIN };
