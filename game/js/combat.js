// combat.js — forecasts, hit/damage resolution, counters, splash, healing,
// abilities, and the little animation primitives (tweens, particles,
// floating numbers, projectiles) that make a blow land on screen.

import { G, chance, logEvent, terrainAt, unitAt, abilityCd, randInt } from './state.js';
import { canAttack } from './path.js';
import { sfx } from './audio.js';

export const sleep = ms => new Promise(r => setTimeout(r, ms));

// ------------------------------------------------------------ fx spawners
export function burst(x, y, color, n = 14, speed = 2.4) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.4 + Math.random() * 0.6) * speed;
    G.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.1,
      life: 0.45 + Math.random() * 0.45, t: 0, color,
      size: 2 + Math.random() * 3.5, grav: 5.5,
    });
  }
}
export function embers(x, y, n = 8) {
  for (let i = 0; i < n; i++) {
    G.particles.push({
      x: x + (Math.random() - 0.5) * 0.7, y: y + (Math.random() - 0.5) * 0.4,
      vx: (Math.random() - 0.5) * 0.5, vy: -0.8 - Math.random() * 0.9,
      life: 0.8 + Math.random() * 0.8, t: 0,
      color: ['#ffb347', '#ff7a45', '#ffd97a'][i % 3],
      size: 1.6 + Math.random() * 2.4, grav: -0.6,
    });
  }
}
export function floater(x, y, text, color = '#fff', big = false) {
  G.floaters.push({ x, y, text, color, big, t: 0, life: big ? 1.25 : 0.95 });
}

// Tween a unit along a tile path; resolves when it arrives.
export async function animateMove(unit, path) {
  if (!path || path.length < 2) return;
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i];
    unit.facing = to.x > from.x ? 1 : to.x < from.x ? -1 : unit.facing;
    const steps = 7;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      unit.px = from.x + (to.x - from.x) * t;
      unit.py = from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * 0.07;
      await sleep(26);
    }
    unit.px = to.x; unit.py = to.y;
    if (i % 2 === 0) sfx.step();
  }
}

async function animateProjectile(att, def, kind) {
  const p = {
    x: att.px, y: att.py - 0.25, tx: def.px, ty: def.py - 0.25,
    t: 0, kind, color: kind === 'fire' ? '#ff8a3d' : '#e8f2ff',
  };
  G.projectiles.push(p);
  const steps = 11;
  for (let s = 1; s <= steps; s++) {
    p.t = s / steps;
    await sleep(24);
  }
  G.projectiles = G.projectiles.filter(q => q !== p);
}

async function animateLunge(att, def) {
  const dx = Math.sign(def.x - att.x), dy = Math.sign(def.y - att.y);
  att.lungeDir = { x: dx, y: dy };
  att.facing = dx !== 0 ? dx : att.facing;
  for (let s = 1; s <= 4; s++) { att.lunge = s / 4; await sleep(22); }
  for (let s = 3; s >= 0; s--) { att.lunge = s / 4; await sleep(24); }
  att.lunge = 0;
}

// ------------------------------------------------------------ forecast
export function isFlanked(attacker, defender) {
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  return dirs.some(([dx, dy]) => {
    const u = unitAt(defender.x + dx, defender.y + dy);
    return u && u !== attacker && u.side === attacker.side;
  });
}

export function forecast(att, def, fromX = att.x, fromY = att.y) {
  const notes = [];
  let hit = att.hit;
  const defTerr = terrainAt(def.x, def.y);
  const attTerr = terrainAt(fromX, fromY);
  if (defTerr && defTerr.cover) { hit -= defTerr.cover; notes.push(`${defTerr.name} cover −${defTerr.cover}`); }
  if (attTerr && attTerr.id === 'hill' && !(defTerr && defTerr.id === 'hill')) {
    hit += 10; notes.push('High ground +10');
  }
  if (defTerr && defTerr.id === 'hill' && !(attTerr && attTerr.id === 'hill')) {
    hit -= 10; notes.push('Shooting uphill −10');
  }
  const flank = isFlanked(att, def);
  if (flank) { hit += 15; notes.push('Flanked +15 hit, +2 dmg'); }
  let dmg = att.dmg + (flank ? 2 : 0);
  if (att.charge && att.moved >= 3) { dmg += att.charge; notes.push(`Charge +${att.charge}`); }
  if (defTerr && defTerr.def) { dmg -= defTerr.def; notes.push(`Terrain defence −${defTerr.def}`); }
  dmg = Math.max(1, dmg);
  hit = Math.max(5, Math.min(98, hit));
  const critDmg = Math.ceil(dmg * 1.6);
  let counter = null;
  // Would the defender strike back from where it stands?
  const probe = { ...def };
  if (canAttack(probe, { ...att, x: fromX, y: fromY })) {
    let chit = def.hit;
    if (attTerr && attTerr.cover) chit -= attTerr.cover;
    counter = {
      hit: Math.max(5, Math.min(98, chit)),
      dmg: Math.max(1, Math.floor(def.dmg * 0.7) - (attTerr ? attTerr.def : 0)),
    };
  }
  return { hit, dmg, crit: att.crit, critDmg, counter, notes, flank };
}

// ------------------------------------------------------------ damage
export function damageUnit(u, amount, kind = 'hit') {
  if (u.hp <= 0) return 0;
  let remaining = amount;
  if (u.shield > 0 && kind !== 'burn') {
    const absorbed = Math.min(u.shield, remaining);
    u.shield -= absorbed;
    remaining -= absorbed;
    if (absorbed > 0) floater(u.px, u.py - 0.85, `⛨ −${absorbed}`, '#9fd8ff');
  }
  u.hp = Math.max(0, u.hp - remaining);
  u.flash = 0.28;
  if (u.side === 'player') G.stats.taken += remaining;
  if (u.hp <= 0 && !u.dead) {
    u.dead = true;
    u.deathT = 0.001;
    burst(u.px, u.py, u.color, 26, 3.2);
    embers(u.px, u.py, 12);
    sfx.death();
    if (u.side === 'player') { G.stats.lost += 1; logEvent(`${u.name} has fallen!`, 'bad'); }
    else { G.stats.kills += 1; logEvent(`${u.name} is destroyed.`, 'good'); }
  }
  return remaining;
}

export function healUnit(u, amount, sourceName) {
  const healed = Math.min(u.maxHp - u.hp, amount);
  u.hp += healed;
  if (u.side === 'player') G.stats.healed += healed;
  floater(u.px, u.py - 0.85, `+${healed}`, '#8aff9a', healed >= 12);
  burst(u.px, u.py - 0.2, '#8aff9a', 12, 1.6);
  logEvent(`${sourceName} mends ${u.name} for ${healed}.`, 'good');
  return healed;
}

// ------------------------------------------------------------ one attack
// Resolves attacker -> defender, splash, hex-slow, then a counterattack.
// Caller marks the attacker as acted and checks for mission end afterwards.
export async function performAttack(att, def, { counter = true } = {}) {
  const fc = forecast(att, def);
  const ranged = Math.abs(att.x - def.x) + Math.abs(att.y - def.y) >= 2;
  if (ranged) {
    if (att.kind === 'pyre' || att.kind === 'boss') sfx.fire(); else sfx.bow();
    await animateProjectile(att, def, att.kind === 'pyre' || att.kind === 'boss' ? 'fire' : 'arrow');
  } else {
    sfx.swing();
    await animateLunge(att, def);
  }
  if (!chance(fc.hit)) {
    floater(def.px, def.py - 0.85, 'MISS', '#cfd6e4');
    logEvent(`${att.name} attacks ${def.name} — miss (${fc.hit}%).`);
    sfx.miss();
  } else {
    const crit = chance(fc.crit);
    const dmg = crit ? fc.critDmg : fc.dmg;
    if (att.side === 'player') {
      G.stats.dealt += dmg;
      if (crit) G.stats.crits += 1;
    }
    damageUnit(def, dmg);
    floater(def.px, def.py - 0.9, crit ? `${dmg} CRIT!` : `${dmg}`,
      crit ? '#ffd23d' : '#ffffff', crit);
    burst(def.px, def.py - 0.2, crit ? '#ffd23d' : '#ff9a5c', crit ? 24 : 13, crit ? 3.4 : 2.3);
    if (crit) { G.shake = Math.max(G.shake, 7); sfx.crit(); } else sfx.hit();
    logEvent(
      `${att.name} hits ${def.name} for ${dmg}${crit ? ' — CRITICAL!' : ''}` +
      (def.hp > 0 ? ` (${def.hp} HP left)` : ''),
      att.side === 'player' ? 'good' : 'bad');
    // Splash: pyre blasts and the Tyrant scorch the neighbours too.
    if (att.splash > 0 && def.hp >= 0) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const other = unitAt(def.x + dx, def.y + dy);
        if (other && other.side !== att.side && other !== def) {
          damageUnit(other, att.splash);
          floater(other.px, other.py - 0.85, `${att.splash}`, '#ffb347');
          embers(other.px, other.py, 6);
        }
      }
    }
    // Hexers curse what they touch.
    if (att.hex && def.hp > 0) {
      def.slow = Math.max(def.slow, 2);
      floater(def.px, def.py - 1.15, 'SLOWED', '#c9a6ff');
      logEvent(`${def.name} is hex-slowed (−2 move).`, 'bad');
    }
  }
  await sleep(240);
  // Counterattack, once, at reduced strength.
  if (counter && def.hp > 0 && att.hp > 0 && fc.counter) {
    logEvent(`${def.name} counterattacks!`);
    const savedDmg = def.dmg;
    def.dmg = Math.max(1, Math.floor(savedDmg * 0.7));
    await performAttack(def, att, { counter: false });
    def.dmg = savedDmg;
  }
}

// ------------------------------------------------------------ abilities
export async function performAbility(unit, tx, ty) {
  const ab = unit.ability;
  if (!ab) return false;
  unit.cd = abilityCd(unit);
  logEvent(`${unit.name} uses ${ab.name}!`, 'gold');
  if (ab.id === 'shieldwall') {
    sfx.shield();
    const targets = [unit];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const u = unitAt(unit.x + dx, unit.y + dy);
      if (u && u.side === unit.side) targets.push(u);
    }
    for (const u of targets) {
      u.shield = Math.max(u.shield, 8);
      floater(u.px, u.py - 0.85, '⛨ SHIELD', '#9fd8ff');
      burst(u.px, u.py, '#9fd8ff', 10, 1.5);
    }
    await sleep(320);
  } else if (ab.id === 'dash') {
    sfx.confirm();
    unit.hasMoved = false;
    unit.moved = 0;
    unit.dashBonus = 3;
    floater(unit.px, unit.py - 0.9, '+3 MOVE', '#8ad8ff', true);
    embers(unit.px, unit.py, 10);
    await sleep(260);
    return 'dash'; // caller re-opens movement; unit has NOT acted yet
  } else if (ab.id === 'volley') {
    sfx.fire();
    const ghost = { px: unit.px, py: unit.py, x: unit.x, y: unit.y, kind: 'pyre' };
    await animateProjectile(ghost, { px: tx, py: ty }, 'fire');
    G.shake = Math.max(G.shake, 5);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (Math.abs(dx) + Math.abs(dy) > 1) continue;
        burst(tx + dx, ty + dy, '#ff8a3d', 12, 2.6);
        const u = unitAt(tx + dx, ty + dy);
        if (u && u.side !== unit.side) {
          damageUnit(u, 6);
          floater(u.px, u.py - 0.9, '6', '#ffb347', true);
          if (unit.side === 'player') G.stats.dealt += 6;
        }
      }
    }
    await sleep(340);
  } else if (ab.id === 'ignite') {
    sfx.fire();
    const centre = unitAt(tx, ty);
    const targets = centre ? [centre] : [];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const u = unitAt(tx + dx, ty + dy);
      if (u && u.side !== unit.side) targets.push(u);
    }
    for (const u of targets) {
      u.burn = Math.max(u.burn, 2);
      floater(u.px, u.py - 0.9, '🔥 BURNING', '#ff9a3d');
      embers(u.px, u.py, 14);
    }
    await sleep(360);
  } else if (ab.id === 'mend') {
    sfx.heal();
    const target = unitAt(tx, ty);
    if (target) {
      target.burn = 0; target.slow = 0;
      healUnit(target, 16, unit.name);
    }
    await sleep(340);
  }
  return true;
}

// Shrine damage (defend missions): enemies adjacent to a shrine tile may
// strike the flame itself instead of a warden.
export async function attackShrine(att) {
  sfx.fire();
  await animateLunge(att, { x: att.x + Math.sign(5.5 - att.x), y: att.y });
  const dmg = Math.max(2, Math.floor(att.dmg * 0.6));
  G.shrineHp = Math.max(0, G.shrineHp - dmg);
  G.shake = Math.max(G.shake, 6);
  floater(5.5, 3.5, `SHRINE −${dmg}`, '#ff6d6d', true);
  burst(5.5, 3.5, '#ff8a3d', 22, 3);
  logEvent(`${att.name} strikes the Ember Shrine for ${dmg}! (${G.shrineHp} HP)`, 'bad');
  await sleep(300);
}

export { randInt };
