// ui.js — every screen and HUD element: title menu, mission select, battle
// HUD (objective bar, unit card, combat forecast, buttons, combat log, turn
// order rail), help/pause overlays, victory/defeat, upgrade draft, finale.
// Buttons are registered into G.buttons each frame for input.js to hit-test.

import { CLASSES, ENEMIES, MISSIONS, SQUAD, TITLE, SUBTITLE, DOCTRINES,
         BOARD_X, BOARD_Y, COLS, ROWS, TILE, missionGoalText } from './data.js';
import { G, save, players, enemies, unitAt, terrainAt, totalStars } from './state.js';
import { forecast } from './combat.js';
import { paintBackdrop, paintBoard, roundRect } from './render.js';
import { isMuted } from './audio.js';

const INK = '#f3e5c3';
const DIM = 'rgba(243,229,195,0.62)';
const GOLD = '#ffb347';

export function button(ctx, x, y, w, h, id, label, opts = {}) {
  const hover = G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
  const disabled = !!opts.disabled;
  G.buttons.push({ x, y, w, h, id, disabled });
  ctx.save();
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  if (disabled) { grad.addColorStop(0, '#33303c'); grad.addColorStop(1, '#26232e'); }
  else if (opts.primary) {
    grad.addColorStop(0, hover ? '#ffc266' : '#f0a13e');
    grad.addColorStop(1, hover ? '#e07f22' : '#c96a18');
  } else {
    grad.addColorStop(0, hover ? '#4a4066' : '#38304e');
    grad.addColorStop(1, hover ? '#372e52' : '#2a243e');
  }
  ctx.fillStyle = grad;
  roundRect(ctx, x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = disabled ? 'rgba(255,255,255,0.12)'
    : opts.primary ? 'rgba(255,230,180,0.9)' : 'rgba(255,190,100,0.45)';
  ctx.lineWidth = hover && !disabled ? 2.2 : 1.4;
  roundRect(ctx, x, y, w, h, 9); ctx.stroke();
  ctx.fillStyle = disabled ? 'rgba(240,235,220,0.35)' : opts.primary ? '#2a1602' : INK;
  ctx.font = `bold ${opts.font || 17}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.restore();
  return hover;
}

function panel(ctx, x, y, w, h, alpha = 0.82) {
  ctx.save();
  ctx.fillStyle = `rgba(18,14,30,${alpha})`;
  roundRect(ctx, x, y, w, h, 13); ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,100,0.38)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, x, y, w, h, 13); ctx.stroke();
  ctx.restore();
}

function text(ctx, str, x, y, size, color = INK, align = 'left', bold = false) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.font = `${bold ? 'bold ' : ''}${size}px Georgia, serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
  ctx.restore();
}

function wrap(ctx, str, x, y, maxW, size, color = INK, lineH = null, align = 'left') {
  ctx.save();
  ctx.font = `${size}px Georgia, serif`;
  const words = str.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const trial = line ? `${line} ${w}` : w;
    if (ctx.measureText(trial).width > maxW && line) { lines.push(line); line = w; }
    else line = trial;
  }
  if (line) lines.push(line);
  ctx.restore();
  lines.forEach((l, i) => text(ctx, l, x, y + i * (lineH || size * 1.35), size, color, align));
  return lines.length * (lineH || size * 1.35);
}

// ------------------------------------------------------------ title menu
function paintMenu(ctx) {
  paintBackdrop(ctx, null);
  // A painted battlefield vignette behind the title: shrine flame centre.
  const glow = ctx.createRadialGradient(640, 300, 10, 640, 300, 420);
  glow.addColorStop(0, 'rgba(255,160,70,0.34)');
  glow.addColorStop(1, 'rgba(255,120,50,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(180, 0, 920, 640);
  text(ctx, '✦  A TURN-BASED TACTICS CAMPAIGN  ✦', 640, 92, 17, GOLD, 'center', true);
  ctx.save();
  ctx.shadowColor = 'rgba(255,130,40,0.65)';
  ctx.shadowBlur = 34;
  text(ctx, 'EMBERFALL', 640, 168, 92, '#ffe9b0', 'center', true);
  text(ctx, 'TACTICS', 640, 248, 92, '#ffb347', 'center', true);
  ctx.restore();
  text(ctx, SUBTITLE, 640, 312, 21, INK, 'center');
  wrap(ctx, 'Lead six wardens through eight missions. Hold shrines, run the Dawn Gates, ' +
    'flank in the ashwood — and put out the Ember Tyrant.',
    640, 348, 760, 17, DIM, 24, 'center');
  // The company, as class cards.
  SQUAD.forEach((s, i) => {
    const cls = CLASSES[s.cls];
    const x = 196 + i * 150, y = 404;
    panel(ctx, x, y, 136, 104, 0.78);
    ctx.fillStyle = cls.color;
    ctx.beginPath(); ctx.arc(x + 68, y + 34, 21, 0, Math.PI * 2); ctx.fill();
    text(ctx, cls.icon, x + 68, y + 35, 24, '#1c1408', 'center', true);
    text(ctx, s.name, x + 68, y + 68, 18, INK, 'center', true);
    text(ctx, cls.name.toUpperCase(), x + 68, y + 89, 12, DIM, 'center');
  });
  const nextMission = Math.min(save.unlocked - 1, MISSIONS.length - 1);
  button(ctx, 440, 536, 400, 56, 'play',
    save.unlocked > 1 || totalStars() > 0
      ? `▶  CONTINUE — MISSION ${nextMission + 1} OF 8`
      : '▶  BEGIN THE CAMPAIGN', { primary: true, font: 20 });
  button(ctx, 440, 606, 190, 44, 'missions', '☰  MISSIONS');
  button(ctx, 650, 606, 190, 44, 'help', '？  HOW TO PLAY');
  text(ctx, `★ ${totalStars()} / 24 stars · ${save.upgrades.length} upgrades earned · ` +
    `${isMuted() ? 'sound off (M)' : 'sound on (M)'} · progress saves automatically`,
    640, 682, 15, DIM, 'center');
}

// ------------------------------------------------------------ mission select
function paintMissions(ctx) {
  paintBackdrop(ctx, null);
  text(ctx, 'THE CAMPAIGN', 640, 56, 42, '#ffe9b0', 'center', true);
  text(ctx, `${SUBTITLE}   ·   ★ ${totalStars()} / 24`, 640, 96, 17, DIM, 'center');
  MISSIONS.forEach((m, i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const x = 52 + col * 300, y = 128 + row * 232, w = 282, h = 212;
    const locked = i >= save.unlocked;
    const stars = save.stars[i] || 0;
    panel(ctx, x, y, w, h, locked ? 0.55 : 0.86);
    // Theme strip.
    const strip = ctx.createLinearGradient(x, y, x + w, y);
    strip.addColorStop(0, m.sky[0]); strip.addColorStop(1, m.sky[1]);
    ctx.fillStyle = strip;
    roundRect(ctx, x + 3, y + 3, w - 6, 34, 10); ctx.fill();
    text(ctx, locked ? '🔒 LOCKED' : m.objective.toUpperCase(), x + 16, y + 21, 14,
      locked ? DIM : '#ffe9b0', 'left', true);
    text(ctx, '★'.repeat(stars) + '☆'.repeat(3 - stars), x + w - 16, y + 21, 17, GOLD, 'right');
    wrap(ctx, m.name, x + 16, y + 62, w - 32, 19, locked ? DIM : INK, 23);
    wrap(ctx, locked ? 'Win the previous mission to unlock this field.'
      : m.goal, x + 16, y + 108, w - 32, 14.5, DIM, 20);
    text(ctx, `Doctrine: ${DOCTRINES[m.doctrine].name} · ${m.foes.length} enemies · par ${m.par} rounds`,
      x + 16, y + h - 48, 12, 'rgba(255,190,120,0.85)');
    button(ctx, x + 16, y + h - 40, w - 32, 32, `mission-${i}`,
      locked ? 'LOCKED' : stars ? '↻  REPLAY MISSION' : '▶  TO BATTLE',
      { primary: !locked, disabled: locked, font: 15 });
  });
  button(ctx, 52, 612, 190, 46, 'menu', '←  TITLE');
  text(ctx, 'Stars: win · lose no warden · finish within par. Upgrades draft after every victory.',
    740, 636, 15, DIM, 'center');
}

// ------------------------------------------------------------ battle HUD
function paintTopBar(ctx) {
  const m = G.mission;
  panel(ctx, 16, 12, 1248, 76, 0.86);
  text(ctx, m.name, 36, 36, 23, '#ffe9b0', 'left', true);
  text(ctx, missionGoalText(m, G), 36, 66, 15.5, DIM);
  // Round / phase medallion.
  const cx = 640;
  ctx.fillStyle = G.phase === 'enemy' ? '#5e1f24' : '#274b3a';
  ctx.beginPath(); ctx.arc(cx, 50, 33, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, 50, 33, 0, Math.PI * 2); ctx.stroke();
  text(ctx, `ROUND`, cx, 38, 11, DIM, 'center', true);
  text(ctx, `${G.round}`, cx, 58, 26, '#fff', 'center', true);
  text(ctx, G.phase === 'enemy' ? 'ENEMY PHASE' : G.phase === 'over' ? 'MISSION OVER' : 'YOUR MOVE',
    cx + 52, 50, 18, G.phase === 'enemy' ? '#ff9a8a' : '#8affab', 'left', true);
  text(ctx, `Wardens ${players().length}/6   ·   Enemies ${enemies().length}   ·   Doctrine ${DOCTRINES[m.doctrine].name}`,
    1244, 36, 16, INK, 'right');
  text(ctx, `Damage dealt ${G.stats.dealt} · kills ${G.stats.kills} · crits ${G.stats.crits}`,
    1244, 66, 14.5, DIM, 'right');
}

function unitCard(ctx, u, x, y, w) {
  const clsName = u.side === 'player' ? CLASSES[u.kind].name : ENEMIES[u.kind].name;
  // Portrait medallion.
  ctx.fillStyle = u.cloak;
  ctx.beginPath(); ctx.arc(x + 34, y + 34, 30, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = u.color; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x + 34, y + 34, 30, 0, Math.PI * 2); ctx.stroke();
  text(ctx, u.icon, x + 34, y + 36, 34, u.color, 'center', true);
  text(ctx, u.name, x + 76, y + 22, 22, '#fff', 'left', true);
  text(ctx, `${clsName} · ${u.side === 'player' ? 'WARDEN' : 'ENEMY'}` +
    (u.done && u.side === 'player' ? ' · DONE' : ''), x + 76, y + 46, 13, DIM);
  // HP bar.
  const bw = w - 24;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x + 12, y + 72, bw, 17, 5); ctx.fill();
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#5ad06e' : frac > 0.28 ? '#ffb347' : '#ff5a4d';
  if (frac > 0) { roundRect(ctx, x + 13, y + 73, (bw - 2) * frac, 15, 4); ctx.fill(); }
  text(ctx, `HP ${u.hp} / ${u.maxHp}${u.shield ? `   ⛨ shield ${u.shield}` : ''}`,
    x + w / 2, y + 81, 14, '#fff', 'center', true);
  const stats = [
    [`⚔ DMG ${u.dmg}`, `◎ HIT ${u.hit}%`],
    [`✦ CRIT ${u.crit}%`, `➤ MOVE ${u.move}`],
    [`⌖ RANGE ${u.range[0]}–${u.range[1]}`, u.heal ? `✚ HEAL ${u.heal}` : `⛨ ${terrainAt(u.x, u.y)?.name || ''}`],
  ];
  stats.forEach((row, r) => {
    text(ctx, row[0], x + 14, y + 108 + r * 22, 15, INK);
    text(ctx, row[1], x + w / 2 + 8, y + 108 + r * 22, 15, INK);
  });
  const status = [];
  if (u.burn > 0) status.push(`🔥 burning ${u.burn}`);
  if (u.slow > 0) status.push(`❄ slowed ${u.slow}`);
  if (status.length) text(ctx, status.join('   '), x + 14, y + 178, 14, '#ffb347');
  wrap(ctx, u.role, x + 14, y + (status.length ? 200 : 182), w - 28, 13.5, DIM, 18);
}

function forecastPanel(ctx, x, y, w) {
  const sel = G.selected;
  const hoverUnit = unitAt(G.hover.x, G.hover.y);
  if (!sel || !hoverUnit || hoverUnit.side !== 'enemy' || G.phase !== 'player') return false;
  if (!G.targetTiles.has(`${hoverUnit.x},${hoverUnit.y}`) && !G.abilityMode) return false;
  const fc = forecast(sel, hoverUnit);
  panel(ctx, x, y, w, 140, 0.92);
  text(ctx, '⚔ COMBAT FORECAST', x + 16, y + 22, 16, GOLD, 'left', true);
  text(ctx, `${sel.name} → ${hoverUnit.name}`, x + w - 16, y + 22, 15, INK, 'right', true);
  const rows = [
    [`Hit chance`, `${fc.hit}%`, fc.hit >= 75 ? '#8affab' : fc.hit >= 55 ? '#ffd23d' : '#ff9a8a'],
    [`Damage`, `${fc.dmg}${fc.dmg >= hoverUnit.hp ? '  — LETHAL' : ''}`, '#fff'],
    [`Critical ${fc.crit}%`, `${fc.critDmg} dmg`, '#ffd23d'],
    [`Counter`, fc.counter ? `${fc.counter.dmg} dmg @ ${fc.counter.hit}%` : 'none', '#ff9a8a'],
  ];
  rows.forEach(([label, value, color], i) => {
    text(ctx, label, x + 16, y + 50 + i * 23, 15, DIM);
    text(ctx, value, x + w - 16, y + 50 + i * 23, 16, color, 'right', true);
  });
  if (fc.notes.length) {
    text(ctx, fc.notes.join(' · '), x + 16, y + 131, 12.5, 'rgba(255,200,140,0.9)');
  }
  return true;
}

function paintSidePanel(ctx) {
  const x = 816, y = BOARD_Y - 6, w = 440, h = ROWS * TILE + 16;
  panel(ctx, x, y, w, h, 0.88);
  const hoverUnit = unitAt(G.hover.x, G.hover.y);
  const focus = (G.selected && G.phase === 'player') ? G.selected : (hoverUnit || G.selected);
  if (focus) unitCard(ctx, focus, x + 8, y + 10, w - 16);
  else {
    text(ctx, 'No warden selected', x + w / 2, y + 60, 20, DIM, 'center', true);
    wrap(ctx, 'Click a warden (blue ring) to see its movement. Blue tiles are reachable, ' +
      'red brackets are targets. Forest and crags give cover; flanking grants +15 hit.',
      x + 24, y + 96, w - 48, 15, DIM, 21);
  }
  if (focus && focus.ability) {
    text(ctx, `✦ ${focus.ability.name}${focus.cd > 0 ? ` (ready in ${focus.cd})` : ''} — ${focus.ability.text}`,
      x + 20, y + 230, 11, 'rgba(255,217,138,0.92)');
  }
  // Hovered terrain line.
  const terr = terrainAt(G.hover.x, G.hover.y);
  if (terr) {
    text(ctx, `⌖ ${terr.name}` +
      (terr.cost === Infinity ? ' — impassable'
        : ` — move cost ${terr.cost}${terr.cover ? `, cover −${terr.cover}` : ''}${terr.def ? `, defence ${terr.def}` : ''}`),
      x + 20, y + 248, 14, 'rgba(180,220,255,0.9)');
  }
  const showedForecast = forecastPanel(ctx, x + 14, y + 262, w - 28);
  if (!showedForecast) {
    // Doctrine + objective reminder fills the same slot.
    panel(ctx, x + 14, y + 262, w - 28, 104, 0.6);
    text(ctx, `Enemy doctrine — ${DOCTRINES[G.mission.doctrine].name}`, x + 30, y + 284, 15, GOLD, 'left', true);
    wrap(ctx, DOCTRINES[G.mission.doctrine].text, x + 30, y + 308, w - 60, 14.5, DIM, 20);
    wrap(ctx, G.mission.intro, x + 30, y + 344, w - 60, 13.5, 'rgba(243,229,195,0.5)', 18);
  }
  // Action buttons.
  const sel = G.selected;
  const canAct = sel && G.phase === 'player' && !G.busy && !sel.done;
  const abilityLabel = sel && sel.ability
    ? (sel.cd > 0 ? `✦ ${sel.ability.name} (${sel.cd})` : `✦ ${sel.ability.name}`)
    : '✦ Ability';
  button(ctx, x + 14, y + h - 118, 200, 46, 'ability', abilityLabel,
    { disabled: !canAct || !sel.ability || sel.cd > 0 || sel.hasActed, font: 15.5 });
  button(ctx, x + 226, y + h - 118, 200, 46, 'wait', '⧗ WAIT',
    { disabled: !canAct, font: 15.5 });
  button(ctx, x + 14, y + h - 62, 412, 50, 'endturn',
    G.phase === 'enemy' ? 'ENEMY PHASE…' : '▶ END TURN  (E)',
    { primary: G.phase === 'player' && !G.busy, disabled: G.phase !== 'player' || G.busy, font: 19 });
  if (sel && sel.ability && canAct && G.abilityMode) {
    text(ctx, 'Choose a target tile — Esc cancels.',
      x + w / 2, y + h - 132, 13.5, '#ffd23d', 'center', true);
  }
}

function paintBottomRail(ctx) {
  const y = BOARD_Y + ROWS * TILE + 20;
  panel(ctx, 16, y, 784, 84, 0.86);
  // Turn-order rail: wardens first, then the enemy force, HP under each.
  text(ctx, 'TURN ORDER', 32, y + 18, 12, GOLD, 'left', true);
  const order = [...players(), ...enemies()];
  order.forEach((u, i) => {
    const cx = 152 + i * 50;
    if (cx > 770) return;
    ctx.fillStyle = u.cloak;
    ctx.beginPath(); ctx.arc(cx, y + 30, 17, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = G.selected === u ? '#ffd23d'
      : u.side === 'player' ? 'rgba(110,190,255,0.9)' : 'rgba(255,90,80,0.9)';
    ctx.lineWidth = G.selected === u ? 3 : 1.8;
    ctx.beginPath(); ctx.arc(cx, y + 30, 17, 0, Math.PI * 2); ctx.stroke();
    text(ctx, u.icon, cx, y + 31, 17, u.done && u.side === 'player' ? DIM : u.color, 'center', true);
    text(ctx, `${u.hp}`, cx, y + 58, 12, DIM, 'center');
    if (u.side === 'player' && !u.done && G.phase === 'player') {
      ctx.fillStyle = '#ffd23d';
      ctx.beginPath(); ctx.arc(cx + 13, y + 16, 3.4, 0, Math.PI * 2); ctx.fill();
    }
  });
  text(ctx, 'Click warden → blue tile moves → red target attacks · Tab next · E end turn · H help · M mute',
    32, y + 73, 12.5, DIM);
  // Combat log.
  const lx = 816;
  panel(ctx, lx, y, 440, 84, 0.86);
  text(ctx, '⚔ COMBAT LOG', lx + 16, y + 16, 12.5, GOLD, 'left', true);
  const lines = G.log.slice(-3);
  lines.forEach((entry, i) => {
    const color = entry.kind === 'good' ? '#8affab'
      : entry.kind === 'bad' ? '#ff9a8a'
      : entry.kind === 'gold' ? '#ffd98a' : 'rgba(243,229,195,0.85)';
    let s = entry.text;
    ctx.save(); ctx.font = '13.5px Georgia, serif';
    while (ctx.measureText(s).width > 404 && s.length > 8) s = s.slice(0, -2);
    ctx.restore();
    if (s !== entry.text) s += '…';
    text(ctx, s, lx + 16, y + 38 + i * 17, 13.5, color);
  });
}

function paintBanner(ctx) {
  if (G.bannerT <= 0 || !G.banner) return;
  const t = Math.min(1, G.bannerT / 0.35) * Math.min(1, (1.6 - G.bannerT) / 0.25 + 0.2);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, t));
  const w = 560, x = (1280 - w) / 2, y = 318;
  const grad = ctx.createLinearGradient(x, y, x + w, y);
  grad.addColorStop(0, 'rgba(20,14,30,0)');
  grad.addColorStop(0.18, 'rgba(20,14,30,0.92)');
  grad.addColorStop(0.82, 'rgba(20,14,30,0.92)');
  grad.addColorStop(1, 'rgba(20,14,30,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, 64);
  ctx.fillStyle = GOLD;
  ctx.fillRect(x + 70, y + 4, w - 140, 2);
  ctx.fillRect(x + 70, y + 58, w - 140, 2);
  text(ctx, G.banner, 640, y + 33, 30, '#ffe9b0', 'center', true);
  ctx.restore();
}

function paintBattle(ctx) {
  paintBackdrop(ctx, G.mission);
  paintTopBar(ctx);
  paintBoard(ctx);
  paintSidePanel(ctx);
  paintBottomRail(ctx);
  paintBanner(ctx);
  // Small corner controls.
  button(ctx, 1136, 96, 52, 34, 'help', '？', { font: 16 });
  button(ctx, 1196, 96, 52, 34, 'mute', isMuted() ? '🔇' : '🔊', { font: 15 });
}

// ------------------------------------------------------------ overlays
function paintHelp(ctx) {
  ctx.fillStyle = 'rgba(6,4,12,0.78)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 240, 54, 800, 612, 0.96);
  text(ctx, 'HOW TO PLAY', 640, 96, 34, '#ffe9b0', 'center', true);
  const cols = [
    ['YOUR TURN', [
      'Click a warden, then a blue tile to move (terrain costs apply; entering an enemy zone of control stops you).',
      'Red brackets are attackable foes — hover for the forecast: hit %, damage, crit, counter.',
      'Each warden moves once and acts once: attack, heal (Mira), use an ability, or Wait. E ends the turn.',
    ]],
    ['COMBAT TRUTHS', [
      'Ashwood cover −20 hit, High Crag −10 and +1 range for shooters. Flanking (ally beside the foe) +15 hit, +2 damage.',
      'Defenders counterattack at 70% if you are in their range. Archers cannot shoot adjacent foes.',
      'Cass charges +4 after moving 3+; Ivo splashes; hexers slow; fire burns 4/round.',
    ]],
    ['THE CAMPAIGN', [
      '8 missions: rout, defend the shrine, run the Dawn Gate, slay the Tyrant. Stars for a clean, fast win.',
      'Draft 1 of 3 upgrades after each victory — they stack all campaign. Progress auto-saves.',
      'Enemy doctrines: AGGRESSIVE charges, DEFENSIVE holds the shrine, HUNTER flanks for Mira and retreats hurt.',
    ]],
  ];
  cols.forEach(([title, lines], i) => {
    const x = 276 + i * 256;
    text(ctx, title, x, 140, 16, GOLD, 'left', true);
    let y = 168;
    for (const line of lines) y += wrap(ctx, line, x, y, 232, 14, INK, 19) + 12;
  });
  text(ctx, 'KEYS — Arrows/WASD cursor · Enter/Space confirm · Tab next warden · E end turn · Esc cancel/pause · H help · M mute',
    640, 596, 15, DIM, 'center');
  button(ctx, 540, 616, 200, 42, 'close-help', 'CLOSE  (H)', { primary: true });
}

function paintPause(ctx) {
  ctx.fillStyle = 'rgba(6,4,12,0.72)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 440, 190, 400, 340, 0.96);
  text(ctx, 'PAUSED', 640, 244, 38, '#ffe9b0', 'center', true);
  text(ctx, G.mission ? G.mission.name : '', 640, 284, 16, DIM, 'center');
  button(ctx, 500, 312, 280, 48, 'resume', '▶  RESUME', { primary: true });
  button(ctx, 500, 372, 280, 48, 'restart', '↻  RESTART MISSION');
  button(ctx, 500, 432, 280, 48, 'missions', '☰  MISSION SELECT');
}

function statsLines(ctx, x, y) {
  const r = G.lastResult;
  const rows = [
    ['Rounds', `${r.rounds}`],
    ['Enemies destroyed', `${G.stats.kills}`],
    ['Wardens lost', `${G.stats.lost}`],
    ['Damage dealt', `${G.stats.dealt}`],
    ['Damage taken', `${G.stats.taken}`],
    ['Healing done', `${G.stats.healed}`],
    ['Critical hits', `${G.stats.crits}`],
  ];
  rows.forEach(([label, value], i) => {
    text(ctx, label, x, y + i * 26, 16, DIM);
    text(ctx, value, x + 300, y + i * 26, 16, '#fff', 'right', true);
  });
}

function paintVictory(ctx) {
  paintBackdrop(ctx, G.mission);
  panel(ctx, 390, 92, 500, 536, 0.94);
  const r = G.lastResult;
  text(ctx, '✦ VICTORY ✦', 640, 150, 46, '#ffe9b0', 'center', true);
  text(ctx, G.mission.name, 640, 192, 18, DIM, 'center');
  text(ctx, '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars), 640, 234, 44, GOLD, 'center');
  wrap(ctx, r.why, 640, 278, 430, 16, INK, 22, 'center');
  statsLines(ctx, 490, 330);
  const last = G.missionIndex >= MISSIONS.length - 1;
  button(ctx, 490, 528, 300, 54, last ? 'complete' : 'upgrade',
    last ? '✦  THE DAWN RETURNS' : '✦  CHOOSE AN UPGRADE', { primary: true, font: 18 });
  button(ctx, 490, 592, 300, 40, 'missions', '☰  MISSION SELECT', { font: 15 });
}

function paintDefeat(ctx) {
  paintBackdrop(ctx, G.mission);
  panel(ctx, 390, 110, 500, 500, 0.94);
  text(ctx, 'THE FLAME GUTTERS', 640, 172, 38, '#ff9a8a', 'center', true);
  text(ctx, G.mission.name, 640, 212, 18, DIM, 'center');
  wrap(ctx, G.lastResult.why, 640, 252, 430, 16, INK, 22, 'center');
  statsLines(ctx, 490, 306);
  button(ctx, 490, 506, 300, 54, 'retry', '↻  TRY AGAIN', { primary: true, font: 18 });
  button(ctx, 490, 570, 300, 40, 'missions', '☰  MISSION SELECT', { font: 15 });
}

function paintUpgrade(ctx) {
  paintBackdrop(ctx, G.mission);
  text(ctx, 'THE COMPANY GROWS STRONGER', 640, 96, 36, '#ffe9b0', 'center', true);
  text(ctx, 'Choose one blessing — it stacks for the rest of the campaign.', 640, 136, 17, DIM, 'center');
  G.upgradeOffer.forEach((u, i) => {
    const x = 172 + i * 322, y = 196, w = 292, h = 300;
    panel(ctx, x, y, w, h, 0.92);
    ctx.fillStyle = 'rgba(255,179,71,0.16)';
    ctx.beginPath(); ctx.arc(x + w / 2, y + 78, 46, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x + w / 2, y + 78, 46, 0, Math.PI * 2); ctx.stroke();
    text(ctx, u.icon, x + w / 2, y + 80, 46, GOLD, 'center', true);
    text(ctx, u.name, x + w / 2, y + 156, 23, '#fff', 'center', true);
    wrap(ctx, u.text, x + w / 2, y + 192, w - 48, 16, DIM, 22, 'center');
    const owned = save.upgrades.filter(id => id === u.id).length;
    if (owned) text(ctx, `already held ×${owned} — stacks`, x + w / 2, y + 238, 13, 'rgba(255,200,140,0.9)', 'center');
    button(ctx, x + 26, y + h - 58, w - 52, 42, `upgrade-${i}`, 'TAKE THIS', { primary: true });
  });
  text(ctx, `Next: ${MISSIONS[Math.min(G.missionIndex + 1, MISSIONS.length - 1)].name}`,
    640, 548, 17, DIM, 'center');
}

function paintComplete(ctx) {
  paintBackdrop(ctx, null);
  const glow = ctx.createRadialGradient(640, 320, 10, 640, 320, 520);
  glow.addColorStop(0, 'rgba(255,200,110,0.4)');
  glow.addColorStop(1, 'rgba(255,150,60,0)');
  ctx.fillStyle = glow; ctx.fillRect(80, 0, 1120, 720);
  text(ctx, '✦  CAMPAIGN COMPLETE  ✦', 640, 150, 48, '#ffe9b0', 'center', true);
  text(ctx, 'Vhal is ash. Every shrine burns. The wardens walk home at dawn.', 640, 204, 19, INK, 'center');
  text(ctx, '★'.repeat(Math.min(24, totalStars())), 640, 258, 26, GOLD, 'center');
  text(ctx, `${totalStars()} of 24 stars · ${save.upgrades.length} upgrades drafted`, 640, 300, 18, DIM, 'center');
  SQUAD.forEach((s, i) => {
    const cls = CLASSES[s.cls];
    const x = 196 + i * 150, y = 348;
    panel(ctx, x, y, 136, 104, 0.8);
    ctx.fillStyle = cls.color;
    ctx.beginPath(); ctx.arc(x + 68, y + 34, 21, 0, Math.PI * 2); ctx.fill();
    text(ctx, cls.icon, x + 68, y + 35, 24, '#1c1408', 'center', true);
    text(ctx, s.name, x + 68, y + 68, 18, INK, 'center', true);
    text(ctx, cls.name.toUpperCase(), x + 68, y + 89, 12, DIM, 'center');
  });
  button(ctx, 440, 496, 400, 54, 'missions', '☰  REPLAY MISSIONS FOR STARS', { primary: true, font: 18 });
  button(ctx, 520, 564, 240, 44, 'menu', '←  TITLE');
}

export function paintUI(ctx) {
  G.buttons = [];
  if (G.screen === 'menu') paintMenu(ctx);
  else if (G.screen === 'missions') paintMissions(ctx);
  else if (G.screen === 'battle') paintBattle(ctx);
  else if (G.screen === 'victory') paintVictory(ctx);
  else if (G.screen === 'defeat') paintDefeat(ctx);
  else if (G.screen === 'upgrade') paintUpgrade(ctx);
  else if (G.screen === 'complete') paintComplete(ctx);
  if (G.help) paintHelp(ctx);
  else if (G.paused && G.screen === 'battle') paintPause(ctx);
}

export { TITLE };
