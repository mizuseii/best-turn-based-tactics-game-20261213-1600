// render.js — all canvas painting of the battlefield: themed sky, textured
// terrain, move/attack highlights, path preview, class-silhouette units,
// HP/status pips, particles, projectiles and floating combat numbers.

import { COLS, ROWS, TILE, BOARD_X, BOARD_Y, TERRAIN } from './data.js';
import { G, tileHash, unitAt } from './state.js';
import { key } from './path.js';

export const tileToPx = (x, y) => ({
  x: BOARD_X + x * TILE + TILE / 2,
  y: BOARD_Y + y * TILE + TILE / 2,
});

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
export { roundRect };

// ------------------------------------------------------------ backdrop
export function paintBackdrop(ctx, theme) {
  const sky = ctx.createLinearGradient(0, 0, 0, 720);
  sky.addColorStop(0, theme ? theme.sky[0] : '#241d3d');
  sky.addColorStop(0.55, theme ? theme.sky[1] : '#5e3428');
  sky.addColorStop(1, '#120d18');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1280, 720);
  // Distant ember moon + drifting ash motes.
  const moon = ctx.createRadialGradient(1120, 92, 6, 1120, 92, 130);
  moon.addColorStop(0, 'rgba(255,214,150,0.95)');
  moon.addColorStop(0.25, 'rgba(255,170,90,0.45)');
  moon.addColorStop(1, 'rgba(255,150,70,0)');
  ctx.fillStyle = moon;
  ctx.fillRect(960, 0, 320, 260);
  ctx.fillStyle = '#ffe3b0';
  ctx.beginPath(); ctx.arc(1120, 92, 26, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(230,190,140,0.5)';
  ctx.beginPath(); ctx.arc(1110, 84, 5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(1132, 100, 4, 0, Math.PI * 2); ctx.fill();
  // Silhouetted crags along the horizon.
  ctx.fillStyle = 'rgba(16,12,28,0.75)';
  ctx.beginPath();
  ctx.moveTo(0, 720);
  for (let x = 0; x <= 1280; x += 80) {
    const h = 34 + tileHash(x / 80, 7, 3) * 66;
    ctx.lineTo(x + 40, 720 - h);
    ctx.lineTo(x + 80, 720 - h * 0.45);
  }
  ctx.lineTo(1280, 720);
  ctx.closePath(); ctx.fill();
  // Rising embers.
  for (let i = 0; i < 42; i++) {
    const seed = tileHash(i, 11, 5);
    const x = (seed * 1280 + Math.sin(G.time * 0.4 + i) * 14) % 1280;
    const y = 720 - ((G.time * (9 + seed * 16) + seed * 720) % 720);
    ctx.fillStyle = `rgba(255,${150 + Math.floor(seed * 70)},70,${0.25 + seed * 0.5})`;
    ctx.beginPath(); ctx.arc(x, y, 1 + seed * 2.1, 0, Math.PI * 2); ctx.fill();
  }
  const vig = ctx.createRadialGradient(640, 360, 380, 640, 360, 860);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, 1280, 720);
}

// ------------------------------------------------------------ terrain
function paintTile(ctx, x, y, ch, theme) {
  const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
  const h = tileHash(x, y, 1);
  const base = (x + y) % 2 === 0 ? theme.ground[0] : theme.ground[1];
  ctx.fillStyle = base;
  ctx.fillRect(px, py, TILE, TILE);
  // Warm checker tint so the grid reads at a glance over any theme.
  ctx.fillStyle = (x + y) % 2 === 0 ? 'rgba(255,196,120,0.10)' : 'rgba(20,16,40,0.13)';
  ctx.fillRect(px, py, TILE, TILE);
  if (ch === '.') {
    ctx.strokeStyle = 'rgba(255,220,170,0.16)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) {
      const gx = px + 10 + tileHash(x, y, 40 + i) * 42;
      const gy = py + TILE - 10 - tileHash(x, y, 50 + i) * 12;
      ctx.beginPath();
      ctx.moveTo(gx, gy); ctx.lineTo(gx - 2.5, gy - 7);
      ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 8);
      ctx.stroke();
    }
  }
  // Mottled ground texture: a few soft blotches per tile.
  for (let i = 0; i < 3; i++) {
    const bx = px + tileHash(x, y, 10 + i) * TILE;
    const by = py + tileHash(x, y, 20 + i) * TILE;
    ctx.fillStyle = i % 2 ? 'rgba(255,220,170,0.05)' : 'rgba(0,0,0,0.10)';
    ctx.beginPath();
    ctx.ellipse(bx, by, 7 + h * 12, 4 + h * 6, h * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  if (ch === 'F') paintForest(ctx, px, py, x, y);
  else if (ch === 'H') paintHill(ctx, px, py, x, y);
  else if (ch === '~') paintWater(ctx, px, py, x, y);
  else if (ch === '#') paintWall(ctx, px, py, x, y);
  else if (ch === 'S') paintShrine(ctx, px, py);
  else if (ch === 'E') paintGate(ctx, px, py);
  ctx.strokeStyle = 'rgba(10,8,18,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

function paintForest(ctx, px, py, x, y) {
  ctx.fillStyle = 'rgba(24,44,30,0.55)';
  ctx.fillRect(px, py, TILE, TILE);
  const spots = [[0.3, 0.62], [0.62, 0.4], [0.78, 0.72]];
  for (let i = 0; i < spots.length; i++) {
    const cx = px + spots[i][0] * TILE + (tileHash(x, y, i) - 0.5) * 8;
    const cy = py + spots[i][1] * TILE;
    const s = 0.8 + tileHash(x, y, 30 + i) * 0.45;
    ctx.fillStyle = '#3a2a1c';
    ctx.fillRect(cx - 2, cy - 4, 4, 9);
    for (let tier = 0; tier < 3; tier++) {
      const w = (17 - tier * 4.5) * s, top = cy - 8 - tier * 10 * s;
      ctx.fillStyle = ['#1e4030', '#27543c', '#32704c'][tier];
      ctx.beginPath();
      ctx.moveTo(cx - w / 2, top + 12 * s);
      ctx.lineTo(cx, top - 6 * s);
      ctx.lineTo(cx + w / 2, top + 12 * s);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,170,90,0.65)';
    ctx.beginPath(); ctx.arc(cx + 4 * s, cy - 16 * s, 1.6, 0, Math.PI * 2); ctx.fill();
  }
}

function paintHill(ctx, px, py, x, y) {
  const grad = ctx.createLinearGradient(px, py, px, py + TILE);
  grad.addColorStop(0, 'rgba(196,164,116,0.5)');
  grad.addColorStop(1, 'rgba(90,72,50,0.25)');
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, TILE, TILE);
  ctx.fillStyle = '#6e5a42';
  ctx.beginPath();
  ctx.moveTo(px + 6, py + TILE - 8);
  ctx.lineTo(px + TILE * 0.38, py + 14);
  ctx.lineTo(px + TILE * 0.55, py + 26);
  ctx.lineTo(px + TILE * 0.72, py + 10 + tileHash(x, y, 4) * 6);
  ctx.lineTo(px + TILE - 6, py + TILE - 8);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,240,210,0.75)';
  ctx.beginPath();
  ctx.moveTo(px + TILE * 0.66, py + 16);
  ctx.lineTo(px + TILE * 0.72, py + 10);
  ctx.lineTo(px + TILE * 0.79, py + 17);
  ctx.lineTo(px + TILE * 0.72, py + 20);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.moveTo(px + TILE * 0.38, py + 14);
  ctx.lineTo(px + TILE * 0.44, py + TILE - 10);
  ctx.stroke();
}

function paintWater(ctx, px, py, x, y) {
  const grad = ctx.createLinearGradient(px, py, px, py + TILE);
  grad.addColorStop(0, '#1d3a52');
  grad.addColorStop(1, '#122740');
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, TILE, TILE);
  ctx.strokeStyle = 'rgba(150,210,255,0.5)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 3; i++) {
    const wy = py + 14 + i * 18 + Math.sin(G.time * 1.6 + x + i * 2) * 2;
    const off = (tileHash(x, y, i) - 0.5) * 10;
    ctx.beginPath();
    ctx.moveTo(px + 8 + off, wy);
    ctx.quadraticCurveTo(px + TILE / 2, wy - 5, px + TILE - 8 + off, wy);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,190,110,0.35)';
  ctx.beginPath();
  ctx.ellipse(px + TILE * 0.65, py + TILE * 0.4, 9, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();
}

function paintWall(ctx, px, py, x, y) {
  ctx.fillStyle = '#2c2833';
  ctx.fillRect(px, py, TILE, TILE);
  const rows = 3;
  for (let r = 0; r < rows; r++) {
    const ry = py + 6 + r * 18;
    const offset = r % 2 ? 14 : 0;
    for (let c = -1; c < 3; c++) {
      const bx = px + 4 + offset + c * 28;
      const shade = 52 + Math.floor(tileHash(x + c, y + r, 8) * 26);
      ctx.fillStyle = `rgb(${shade},${shade - 4},${shade + 10})`;
      roundRect(ctx, bx, ry, 25, 15, 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(bx, ry, 25, 3);
    }
  }
  ctx.fillStyle = 'rgba(255,140,70,0.5)';
  if (tileHash(x, y, 9) > 0.55) {
    ctx.beginPath(); ctx.arc(px + 12 + tileHash(x, y, 12) * 40, py + 10, 2, 0, Math.PI * 2); ctx.fill();
  }
}

function paintShrine(ctx, px, py) {
  ctx.fillStyle = 'rgba(120,70,30,0.45)';
  ctx.fillRect(px, py, TILE, TILE);
  const cx = px + TILE / 2, base = py + TILE - 10;
  ctx.fillStyle = '#4a3b2c';
  ctx.fillRect(cx - 18, base - 6, 36, 7);
  ctx.fillRect(cx - 13, base - 13, 26, 7);
  ctx.fillStyle = '#5d4a36';
  ctx.fillRect(cx - 16, base - 34, 5, 22);
  ctx.fillRect(cx + 11, base - 34, 5, 22);
  ctx.fillRect(cx - 19, base - 40, 38, 6);
  // The living flame, flickering with time.
  const flick = Math.sin(G.time * 9 + px) * 2.2;
  const flame = ctx.createRadialGradient(cx, base - 22, 2, cx, base - 22, 30);
  flame.addColorStop(0, 'rgba(255,230,160,0.95)');
  flame.addColorStop(0.4, 'rgba(255,150,60,0.55)');
  flame.addColorStop(1, 'rgba(255,110,40,0)');
  ctx.fillStyle = flame;
  ctx.fillRect(cx - 32, base - 56, 64, 64);
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.moveTo(cx - 7, base - 14);
  ctx.quadraticCurveTo(cx - 9, base - 26, cx + flick, base - 38 - Math.abs(flick));
  ctx.quadraticCurveTo(cx + 9, base - 26, cx + 7, base - 14);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe9b0';
  ctx.beginPath();
  ctx.moveTo(cx - 3.5, base - 14);
  ctx.quadraticCurveTo(cx, base - 26, cx + flick * 0.6, base - 30);
  ctx.quadraticCurveTo(cx + 3.5, base - 22, cx + 3.5, base - 14);
  ctx.closePath(); ctx.fill();
}

function paintGate(ctx, px, py) {
  const pulse = 0.5 + Math.sin(G.time * 3) * 0.18;
  ctx.fillStyle = `rgba(90,200,160,${0.22 + pulse * 0.2})`;
  ctx.fillRect(px, py, TILE, TILE);
  const cx = px + TILE / 2;
  ctx.strokeStyle = '#a8ffd8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 15, py + TILE - 8);
  ctx.lineTo(cx - 15, py + 22);
  ctx.quadraticCurveTo(cx, py + 4, cx + 15, py + 22);
  ctx.lineTo(cx + 15, py + TILE - 8);
  ctx.stroke();
  ctx.fillStyle = '#d8ffe9';
  ctx.font = 'bold 20px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('➤', cx, py + TILE / 2 + 4);
}

// ------------------------------------------------------------ highlights
function paintHighlights(ctx) {
  const sel = G.selected;
  if (sel && G.phase === 'player' && !G.busy) {
    for (const tile of G.moveTiles.values()) {
      if (tile.x === sel.x && tile.y === sel.y) continue;
      const px = BOARD_X + tile.x * TILE, py = BOARD_Y + tile.y * TILE;
      ctx.fillStyle = 'rgba(70,150,255,0.30)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(140,200,255,0.65)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
      ctx.fillStyle = 'rgba(220,240,255,0.85)';
      ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    for (const k of G.targetTiles) {
      const [x, y] = k.split(',').map(Number);
      const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
      const occ = unitAt(x, y);
      const friendly = occ && occ.side === 'player';
      const pulse = 0.55 + Math.sin(G.time * 6) * 0.2;
      ctx.fillStyle = friendly ? 'rgba(90,255,150,0.30)' : `rgba(255,70,60,${0.30 + pulse * 0.12})`;
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = friendly ? '#7dffab' : '#ff7a6d';
      ctx.lineWidth = 2.4;
      // Corner brackets read as a targeting reticle.
      const c = 13, inset = 4;
      ctx.beginPath();
      for (const [cx, cy, sx, sy] of [
        [px + inset, py + inset, 1, 1], [px + TILE - inset, py + inset, -1, 1],
        [px + inset, py + TILE - inset, 1, -1], [px + TILE - inset, py + TILE - inset, -1, -1],
      ]) {
        ctx.moveTo(cx + sx * c, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + sy * c);
      }
      ctx.stroke();
    }
    // Path preview to the hovered move tile.
    const hoverTile = G.moveTiles.get(key(G.hover.x, G.hover.y));
    if (hoverTile && hoverTile.path.length > 1) {
      ctx.strokeStyle = 'rgba(255,230,160,0.95)';
      ctx.lineWidth = 3.4;
      ctx.setLineDash([2, 7]);
      ctx.lineCap = 'round';
      ctx.beginPath();
      hoverTile.path.forEach((p, i) => {
        const c = tileToPx(p.x, p.y);
        if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
      const end = tileToPx(G.hover.x, G.hover.y);
      ctx.fillStyle = '#ffe6a0';
      ctx.beginPath(); ctx.arc(end.x, end.y, 5, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Hover + keyboard cursor frames.
  for (const [pos, color, w] of [
    [G.hover, 'rgba(255,255,255,0.75)', 2],
    [G.cursor, 'rgba(255,210,110,0.9)', 2],
  ]) {
    if (pos.x < 0 || pos.y < 0 || pos.x >= COLS || pos.y >= ROWS) continue;
    if (pos === G.cursor && pos.x === G.hover.x && pos.y === G.hover.y) continue;
    ctx.strokeStyle = color; ctx.lineWidth = w;
    ctx.strokeRect(BOARD_X + pos.x * TILE + 1.5, BOARD_Y + pos.y * TILE + 1.5, TILE - 3, TILE - 3);
  }
}

// ------------------------------------------------------------ units
function paintUnit(ctx, u) {
  const c = tileToPx(u.px, u.py);
  let cx = c.x, cy = c.y;
  if (u.lunge > 0) {
    cx += u.lungeDir.x * u.lunge * 20;
    cy += u.lungeDir.y * u.lunge * 20;
  }
  const bob = Math.sin(G.time * 2.4 + u.id * 1.7) * 1.6;
  const alpha = u.dead ? Math.max(0, 1 - u.deathT * 1.6) : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  if (u.done && u.side === 'player' && G.phase === 'player') ctx.globalAlpha *= 0.55;
  // Team ring + shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 22, 19, 6.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = u.side === 'player' ? 'rgba(110,190,255,0.9)' : 'rgba(255,90,80,0.9)';
  ctx.lineWidth = G.selected === u ? 3.4 : 2;
  ctx.beginPath(); ctx.ellipse(cx, cy + 21, 20, 7.5, 0, 0, Math.PI * 2); ctx.stroke();
  if (G.selected === u) {
    const pulse = 24 + Math.sin(G.time * 6) * 2.5;
    ctx.strokeStyle = 'rgba(255,220,130,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(cx, cy + 21, pulse, pulse * 0.36, 0, 0, Math.PI * 2); ctx.stroke();
  }
  const boss = u.kind === 'boss';
  const s = boss ? 1.32 : u.kind === 'brute' ? 1.14 : 1;
  const flash = u.flash > 0;
  // Cloak / body: a tapered silhouette, colour-coded by class.
  const bodyGrad = ctx.createLinearGradient(cx, cy - 26 * s, cx, cy + 22);
  bodyGrad.addColorStop(0, flash ? '#ffffff' : u.color);
  bodyGrad.addColorStop(1, flash ? '#ffd9d9' : u.cloak);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 15 * s, cy + 21);
  ctx.quadraticCurveTo(cx - 16 * s, cy - 6 * s, cx - 8 * s, cy - 18 * s + bob * 0.3);
  ctx.lineTo(cx + 8 * s, cy - 18 * s + bob * 0.3);
  ctx.quadraticCurveTo(cx + 16 * s, cy - 6 * s, cx + 15 * s, cy + 21);
  ctx.quadraticCurveTo(cx, cy + 26, cx - 15 * s, cy + 21);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1.4; ctx.stroke();
  // Belt + chest emblem.
  ctx.fillStyle = 'rgba(20,14,8,0.55)';
  ctx.fillRect(cx - 11 * s, cy + 6 * s, 22 * s, 4);
  ctx.fillStyle = flash ? '#fff' : '#ffe9b0';
  ctx.font = `${Math.round(15 * s)}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(u.icon, cx, cy - 4 * s + bob * 0.3);
  // Head with hood/helm shading.
  const hy = cy - 26 * s + bob * 0.4;
  ctx.fillStyle = flash ? '#fff' : '#e8c39a';
  ctx.beginPath(); ctx.arc(cx, hy, 8.6 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = flash ? '#fff' : u.cloak;
  ctx.beginPath(); ctx.arc(cx, hy - 1.5 * s, 9.2 * s, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
  ctx.fillRect(cx - 9.2 * s, hy - 3 * s, 18.4 * s, 3.4 * s);
  // Eyes.
  ctx.fillStyle = u.side === 'enemy' ? '#ff5a4d' : '#241a12';
  ctx.beginPath(); ctx.arc(cx - 3 * s + u.facing * 1.6, hy + 1.6 * s, 1.35 * s, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 3 * s + u.facing * 1.6, hy + 1.6 * s, 1.35 * s, 0, Math.PI * 2); ctx.fill();
  paintWeapon(ctx, u, cx, cy, s, flash);
  ctx.restore();
  if (!u.dead) paintUnitBars(ctx, u, cx, cy, s);
}

function paintWeapon(ctx, u, cx, cy, s, flash) {
  const f = u.facing;
  ctx.save();
  ctx.strokeStyle = flash ? '#fff' : '#d8dee8';
  ctx.lineWidth = 2.6 * s;
  ctx.lineCap = 'round';
  const hx = cx + f * 13 * s, hy = cy - 2 * s;
  if (u.kind === 'blade' || u.kind === 'skirmisher') {
    ctx.beginPath(); ctx.moveTo(hx, hy + 8 * s); ctx.lineTo(hx + f * 13 * s, hy - 15 * s); ctx.stroke();
    ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 3.4 * s;
    ctx.beginPath(); ctx.moveTo(hx - f * 3 * s, hy + 11 * s); ctx.lineTo(hx + f * 2 * s, hy + 5 * s); ctx.stroke();
  } else if (u.kind === 'archer') {
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.arc(hx, hy - 4 * s, 15 * s, -1.15, 1.15, f < 0); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.8)'; ctx.lineWidth = 1.2;
    const a = 1.15;
    ctx.beginPath();
    ctx.moveTo(hx + Math.cos(-a) * 15 * s * (f < 0 ? -1 : 1), hy - 4 * s + Math.sin(-a) * 15 * s);
    ctx.lineTo(hx + Math.cos(a) * 15 * s * (f < 0 ? -1 : 1), hy - 4 * s + Math.sin(a) * 15 * s);
    ctx.stroke();
  } else if (u.kind === 'lancer') {
    ctx.strokeStyle = '#9a7a4a'; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.moveTo(hx - f * 8 * s, hy + 16 * s); ctx.lineTo(hx + f * 17 * s, hy - 24 * s); ctx.stroke();
    ctx.fillStyle = flash ? '#fff' : '#e8f2ff';
    ctx.beginPath();
    ctx.moveTo(hx + f * 17 * s, hy - 24 * s);
    ctx.lineTo(hx + f * 11 * s, hy - 19 * s);
    ctx.lineTo(hx + f * 15 * s, hy - 15 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6fb7e8';
    ctx.beginPath();
    ctx.moveTo(hx + f * 13 * s, hy - 18 * s);
    ctx.lineTo(hx + f * 4 * s, hy - 13 * s);
    ctx.lineTo(hx + f * 12 * s, hy - 10 * s);
    ctx.closePath(); ctx.fill();
  } else if (u.kind === 'pyre' || u.kind === 'hexer' || u.kind === 'mender' || u.kind === 'boss') {
    ctx.strokeStyle = '#5d4230'; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.moveTo(hx, hy + 17 * s); ctx.lineTo(hx + f * 3 * s, hy - 24 * s); ctx.stroke();
    const orbColor = u.kind === 'mender' ? '#b8ffb0' : u.kind === 'hexer' ? '#c9a6ff' : '#ffb347';
    const glow = ctx.createRadialGradient(hx + f * 3 * s, hy - 27 * s, 1, hx + f * 3 * s, hy - 27 * s, 13 * s);
    glow.addColorStop(0, orbColor);
    glow.addColorStop(1, 'rgba(255,160,70,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(hx + f * 3 * s, hy - 27 * s, 13 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff6dd';
    ctx.beginPath(); ctx.arc(hx + f * 3 * s, hy - 27 * s, 3.6 * s, 0, Math.PI * 2); ctx.fill();
  } else if (u.kind === 'brute') {
    ctx.strokeStyle = '#6e5a42'; ctx.lineWidth = 4.4 * s;
    ctx.beginPath(); ctx.moveTo(hx, hy + 12 * s); ctx.lineTo(hx + f * 9 * s, hy - 14 * s); ctx.stroke();
    ctx.fillStyle = flash ? '#fff' : '#4c4c58';
    ctx.beginPath(); ctx.arc(hx + f * 11 * s, hy - 17 * s, 7.5 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff8a5c';
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.4;
      ctx.beginPath();
      ctx.arc(hx + f * 11 * s + Math.cos(a) * 6 * s, hy - 17 * s + Math.sin(a) * 6 * s, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function paintUnitBars(ctx, u, cx, cy, s) {
  const w = 42 * s, x = cx - w / 2, y = cy - 44 * s;
  ctx.fillStyle = 'rgba(8,6,14,0.78)';
  roundRect(ctx, x - 1.5, y - 1.5, w + 3, 9, 3); ctx.fill();
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = u.side === 'player'
    ? (frac > 0.5 ? '#5ad06e' : frac > 0.28 ? '#ffb347' : '#ff5a4d')
    : (frac > 0.5 ? '#e86a5a' : frac > 0.28 ? '#ffb347' : '#ffd23d');
  if (frac > 0) { roundRect(ctx, x, y, Math.max(3, w * frac), 6, 2.5); ctx.fill(); }
  if (u.shield > 0) {
    ctx.fillStyle = '#9fd8ff';
    roundRect(ctx, x, y - 5.5, Math.min(w, u.shield * 2.2), 3.4, 1.6); ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 10px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(`${u.hp}`, cx, y + 3.2);
  // Status pips under the bar.
  const pips = [];
  if (u.burn > 0) pips.push(['🔥', '#ff9a3d']);
  if (u.slow > 0) pips.push(['❄', '#a8d8ff']);
  if (u.shield > 0) pips.push(['⛨', '#9fd8ff']);
  pips.forEach(([glyph], i) => {
    ctx.font = '11px Georgia, serif';
    ctx.fillText(glyph, cx + (i - (pips.length - 1) / 2) * 15, y + 15);
  });
  // Ready marker: a gold chevron over wardens who can still act.
  if (u.side === 'player' && !u.done && G.phase === 'player' && !G.busy) {
    const bounce = Math.sin(G.time * 5 + u.id) * 2;
    ctx.fillStyle = '#ffd23d';
    ctx.beginPath();
    ctx.moveTo(cx - 6, y - 13 + bounce);
    ctx.lineTo(cx + 6, y - 13 + bounce);
    ctx.lineTo(cx, y - 6 + bounce);
    ctx.closePath(); ctx.fill();
  }
}

// ------------------------------------------------------------ whole board
export function paintBoard(ctx) {
  const theme = G.mission;
  ctx.save();
  if (G.shake > 0) {
    ctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
  }
  // Board frame with a soft drop shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, BOARD_X - 8, BOARD_Y - 6, COLS * TILE + 16, ROWS * TILE + 16, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,100,0.4)';
  ctx.lineWidth = 2;
  roundRect(ctx, BOARD_X - 8, BOARD_Y - 6, COLS * TILE + 16, ROWS * TILE + 16, 14); ctx.stroke();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) paintTile(ctx, x, y, G.grid[y][x], theme);
  }
  paintHighlights(ctx);
  // Units sorted by row so southern units overlap northern ones.
  const sorted = G.units.slice().sort((a, b) => a.py - b.py);
  for (const u of sorted) if (u.hp > 0 || u.deathT > 0) paintUnit(ctx, u);
  paintProjectiles(ctx);
  paintParticles(ctx);
  paintFloaters(ctx);
  ctx.restore();
}

function paintProjectiles(ctx) {
  for (const p of G.projectiles) {
    const x = BOARD_X + (p.x + (p.tx - p.x) * p.t) * TILE + TILE / 2;
    const arc = Math.sin(p.t * Math.PI) * 46;
    const y = BOARD_Y + (p.y + (p.ty - p.y) * p.t) * TILE + TILE / 2 - arc;
    if (p.kind === 'fire') {
      const glow = ctx.createRadialGradient(x, y, 1, x, y, 17);
      glow.addColorStop(0, '#fff0c0');
      glow.addColorStop(0.4, '#ff9a3d');
      glow.addColorStop(1, 'rgba(255,90,30,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(x, y, 17, 0, Math.PI * 2); ctx.fill();
    } else {
      const angle = Math.atan2(
        (p.ty - p.y) * TILE - Math.cos(p.t * Math.PI) * 46 * Math.PI * 0.32,
        (p.tx - p.x) * TILE);
      ctx.save();
      ctx.translate(x, y); ctx.rotate(angle);
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(11, 0); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(8, -3.4); ctx.lineTo(8, 3.4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#7fd08a';
      ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(-19, -4.5); ctx.lineTo(-17, 0); ctx.lineTo(-19, 4.5); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
}

function paintParticles(ctx) {
  for (const p of G.particles) {
    const c = tileToPx(p.x, p.y);
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(c.x, c.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function paintFloaters(ctx) {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const f of G.floaters) {
    const c = tileToPx(f.x, f.y);
    const rise = (f.t / f.life) * 44;
    ctx.globalAlpha = Math.max(0, 1 - Math.pow(f.t / f.life, 2));
    ctx.font = `bold ${f.big ? 27 : 19}px Georgia, serif`;
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = 'rgba(10,6,4,0.85)';
    ctx.strokeText(f.text, c.x, c.y - rise);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, c.x, c.y - rise);
  }
  ctx.globalAlpha = 1;
}

export function updateFx(dt) {
  for (const p of G.particles) {
    p.t += dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += p.grav * dt;
  }
  G.particles = G.particles.filter(p => p.t < p.life);
  for (const f of G.floaters) f.t += dt;
  G.floaters = G.floaters.filter(f => f.t < f.life);
  for (const u of G.units) {
    if (u.flash > 0) u.flash -= dt;
    if (u.dead && u.deathT > 0) u.deathT += dt;
  }
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 26);
  if (G.bannerT > 0) G.bannerT -= dt;
}

export { TERRAIN };
