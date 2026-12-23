// Complete UI & HUD rendering: Arcade HUD (rank badge, lap counter, timer, item slot
// with Canvas-drawn vector icons, minimap with 8 racer dots, speedometer, 3-tier drift bar),
// Title Screen, Track Select with live circuit previews, Pause, Controls, and Finish Podium.

import {
  CANVAS_H,
  CANVAS_W,
  clamp,
  DRIFT_TIERS,
  formatTime,
  gradeForRank,
  ITEM_TYPES,
  ordinalSuffix,
  PHYSICS,
  rankColor,
  speedToKmh,
  TOTAL_LAPS,
  TRACKS,
} from './constants.js';
import { drawKart } from './render.js';

const ITEM_KEYS = Object.keys(ITEM_TYPES);

// Shared custom Canvas vector icon artist for all 6 original items
export function drawItemIcon(ctx, itemId, cx, cy, r, animTime) {
  ctx.save();
  ctx.translate(cx, cy);

  if (itemId === 'turbo_juice') {
    // Glowing orange-gold racing turbo bottle + flame tip
    ctx.fillStyle = '#ff6b35';
    ctx.beginPath();
    ctx.roundRect(-r * 0.42, -r * 0.28, r * 0.84, r * 0.82, r * 0.24);
    ctx.fill();
    ctx.fillStyle = '#ffe066';
    ctx.fillRect(-r * 0.42, r * 0.04, r * 0.84, r * 0.2);
    // Bottle neck & cap
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-r * 0.2, -r * 0.56, r * 0.4, r * 0.3);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.roundRect(-r * 0.26, -r * 0.68, r * 0.52, r * 0.16, 3);
    ctx.fill();
    // Lightning bolt emblem
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(r * 0.06, -r * 0.16);
    ctx.lineTo(-r * 0.16, r * 0.16);
    ctx.lineTo(0, r * 0.16);
    ctx.lineTo(-r * 0.08, r * 0.44);
    ctx.lineTo(r * 0.18, r * 0.08);
    ctx.lineTo(0.02 * r, r * 0.08);
    ctx.closePath();
    ctx.fill();
  } else if (itemId === 'bubble_blast') {
    // Shimmering homing energy orb with crosshair rings
    const grad = ctx.createRadialGradient(-r * 0.22, -r * 0.22, r * 0.08, 0, 0, r * 0.68);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.4, '#7dd3fc');
    grad.addColorStop(1, '#0284c7');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.64, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    // Targeting ticks
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.5;
    for (let a = 0; a < 4; a++) {
      const ang = (a * Math.PI) / 2 + animTime * 1.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * r * 0.48, Math.sin(ang) * r * 0.48);
      ctx.lineTo(Math.cos(ang) * r * 0.78, Math.sin(ang) * r * 0.78);
      ctx.stroke();
    }
  } else if (itemId === 'oil_slick') {
    // Glossy rainbow oil puddle with drip droplets
    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.16, r * 0.72, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    const sheen = ctx.createLinearGradient(-r * 0.6, 0, r * 0.6, 0);
    sheen.addColorStop(0, '#a855f7');
    sheen.addColorStop(0.5, '#34d399');
    sheen.addColorStop(1, '#38bdf8');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.ellipse(-r * 0.06, r * 0.12, r * 0.52, r * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    // Falling drop
    ctx.fillStyle = '#c084fc';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.62);
    ctx.quadraticCurveTo(r * 0.26, -r * 0.22, 0, -r * 0.14);
    ctx.quadraticCurveTo(-r * 0.26, -r * 0.22, 0, -r * 0.62);
    ctx.fill();
  } else if (itemId === 'bubble_shield') {
    // Hexagonal/dome protective teal shield
    const grad = ctx.createRadialGradient(-r * 0.2, -r * 0.25, r * 0.1, 0, 0, r * 0.72);
    grad.addColorStop(0, 'rgba(204, 251, 241, 0.92)');
    grad.addColorStop(0.6, 'rgba(45, 212, 191, 0.55)');
    grad.addColorStop(1, 'rgba(13, 148, 136, 0.95)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.72);
    ctx.lineTo(r * 0.62, -r * 0.36);
    ctx.lineTo(r * 0.52, r * 0.28);
    ctx.lineTo(0, r * 0.72);
    ctx.lineTo(-r * 0.52, r * 0.28);
    ctx.lineTo(-r * 0.62, -r * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#99f6e4';
    ctx.lineWidth = 2.6;
    ctx.stroke();
  } else if (itemId === 'thunder_cloud') {
    // Storm cloud + bright golden lightning bolt
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(-r * 0.24, -r * 0.22, r * 0.32, 0, Math.PI * 2);
    ctx.arc(r * 0.22, -r * 0.2, r * 0.28, 0, Math.PI * 2);
    ctx.arc(0, -r * 0.34, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(r * 0.08, -r * 0.12);
    ctx.lineTo(-r * 0.24, r * 0.28);
    ctx.lineTo(-r * 0.02, r * 0.28);
    ctx.lineTo(-r * 0.14, r * 0.72);
    ctx.lineTo(r * 0.3, r * 0.14);
    ctx.lineTo(r * 0.06, r * 0.14);
    ctx.closePath();
    ctx.fill();
  } else if (itemId === 'rainbow_turbo') {
    // Prismatic 5-point turbo star
    const hue = (animTime * 220) % 360;
    ctx.fillStyle = `hsl(${hue}, 96%, 60%)`;
    ctx.strokeStyle = '#fef9c3';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = (i * Math.PI) / 5 - Math.PI / 2;
      const rad = i % 2 === 0 ? r * 0.74 : r * 0.34;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawButton(ctx, hitRegions, hoverId, id, x, y, w, h, label, opts = {}) {
  const hovered = hoverId === id || opts.selected;
  hitRegions.push({ id, x, y, w, h });

  ctx.save();
  const accent = opts.accent || '#ef233c';
  const accent2 = opts.accent2 || '#fb923c';

  if (opts.primary) {
    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, hovered ? '#ff4d6d' : accent);
    grad.addColorStop(1, hovered ? '#facc15' : accent2);
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = hovered ? 'rgba(56, 189, 248, 0.26)' : 'rgba(15, 23, 42, 0.82)';
  }

  ctx.beginPath();
  ctx.roundRect(x, y, w, h, opts.radius ?? 14);
  ctx.fill();

  ctx.strokeStyle = hovered ? '#ffffff' : opts.primary ? '#fef08a' : 'rgba(148, 163, 184, 0.55)';
  ctx.lineWidth = hovered ? 3 : 2;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${opts.fontSize || 20}px "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w * 0.5, y + h * 0.5 + (opts.sublabel ? -8 : 1));

  if (opts.sublabel) {
    ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
    ctx.font = '600 12px "Segoe UI", sans-serif';
    ctx.fillText(opts.sublabel, x + w * 0.5, y + h * 0.5 + 14);
  }
  ctx.restore();
}

// ============================================================================
// IN-RACE HUD (Countdown + Racing)
// ============================================================================
export function drawRaceHUD(ctx, track, state, hitRegions, hoverId) {
  const player = state.player;
  const t = state.animTime;

  // 1. TOP-LEFT: Position Badge + Lap Counter & Race Clock
  ctx.save();
  // Glass card
  ctx.fillStyle = 'rgba(11, 15, 28, 0.82)';
  ctx.beginPath();
  ctx.roundRect(22, 18, 326, 98, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Rank Medal Box
  const rCol = rankColor(player.rank);
  ctx.fillStyle = 'rgba(30, 41, 59, 0.92)';
  ctx.beginPath();
  ctx.roundRect(32, 28, 96, 78, 12);
  ctx.fill();
  ctx.strokeStyle = rCol;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = rCol;
  ctx.font = '900 44px "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(String(player.rank), 44, 78);

  ctx.font = '800 17px "Segoe UI", sans-serif';
  ctx.fillText(ordinalSuffix(player.rank), 74, 58);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 13px "Segoe UI", sans-serif';
  ctx.fillText('/ 8', 94, 96);

  // Lap Counter & Timers
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 24px "Segoe UI", sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap, TOTAL_LAPS)} / ${TOTAL_LAPS}`, 144, 52);

  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 18px "Segoe UI", monospace';
  ctx.fillText(`TIME  ${formatTime(state.raceTime)}`, 144, 78);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 12px "Segoe UI", sans-serif';
  const bestText = Number.isFinite(player.bestLap) ? `BEST ${formatTime(player.bestLap)}` : track.config.name.toUpperCase();
  ctx.fillText(bestText, 144, 100);
  ctx.restore();

  // 2. TOP-CENTER: Glowing Item Slot (hidden during starting-grid countdown so countdown pill sits cleanly at top!)
  if (state.mode !== 'countdown') {
    drawItemSlotHUD(ctx, player, t);
  }

  // 3. TOP-RIGHT: Track Minimap with all 8 racers + Audio/Pause pills
  drawMinimapHUD(ctx, track, state);
  drawTopUtilityButtons(ctx, hitRegions, hoverId, state.audioMuted);

  // 4. BOTTOM-RIGHT: Speedometer & 3-Tier Drift Charge Bar
  drawSpeedAndDriftHUD(ctx, player, t);

  // 5. BOTTOM-LEFT: Compact Controls Bar + On-Screen Touch Controls
  ctx.save();
  ctx.fillStyle = 'rgba(11, 15, 28, 0.72)';
  ctx.beginPath();
  ctx.roundRect(22, CANVAS_H - 40, 478, 26, 9);
  ctx.fill();
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 12px "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('WASD/Arrows: Drive  •  Shift/Space: Drift  •  E: Item  •  R: Reset  •  P: Pause', 34, CANVAS_H - 27);
  ctx.restore();

  if (state.mode === 'racing') {
    drawTouchControls(ctx, state, hitRegions, hoverId);
  }

  // 6. Active Status Badges (Shield / Star / Shrunk) above touch controls
  drawStatusPills(ctx, player);

  // 7. Rear Threat Warning Indicator
  if (state.rearWarning) {
    const wx = CANVAS_W * 0.5 + state.rearWarning.x * 260;
    const pulse = 0.65 + 0.35 * Math.sin(t * 22);
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.roundRect(wx - 62, CANVAS_H - 64, 124, 30, 15);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 13px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚠ INCOMING!', wx, CANVAS_H - 49);
    ctx.restore();
  }

  // 8. Center Callout Banners (Mini-Turbo, Final Lap, Shield Blocked, etc.)
  if (state.banner && state.banner.timer > 0) {
    const alpha = clamp(state.banner.timer * 2.2, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    const text = state.banner.text;
    ctx.font = '900 28px "Segoe UI", sans-serif';
    const tw = ctx.measureText(text).width + 44;
    ctx.fillStyle = 'rgba(11, 15, 28, 0.84)';
    ctx.beginPath();
    ctx.roundRect(CANVAS_W * 0.5 - tw * 0.5, 146, tw, 44, 22);
    ctx.fill();
    ctx.strokeStyle = state.banner.color;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = state.banner.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, CANVAS_W * 0.5, 169);
    ctx.restore();
  }

  // 9. Starting Grid Countdown Overlay ("3", "2", "1", "GO!")
  if (state.mode === 'countdown') {
    drawCountdownOverlay(ctx, state);
  }
}

function drawItemSlotHUD(ctx, player, animTime) {
  const cx = CANVAS_W * 0.5;
  const topY = 16;
  const size = 94;

  ctx.save();
  // Outer glow when holding an item
  const activeItem = player.item;
  const isSpinning = player.itemRouletteTimer > 0;
  const displayId = isSpinning
    ? ITEM_KEYS[Math.floor(animTime * 16) % ITEM_KEYS.length]
    : activeItem;

  const borderCol = displayId ? ITEM_TYPES[displayId].color : 'rgba(148, 163, 184, 0.45)';

  ctx.fillStyle = 'rgba(11, 15, 28, 0.86)';
  ctx.beginPath();
  ctx.roundRect(cx - size * 0.5, topY, size, size, 18);
  ctx.fill();
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = displayId ? 3.5 : 2;
  ctx.stroke();

  if (displayId) {
    drawItemIcon(ctx, displayId, cx, topY + size * 0.47, 32, animTime);
    const def = ITEM_TYPES[displayId];
    // Name pill under item box
    ctx.fillStyle = 'rgba(11, 15, 28, 0.88)';
    ctx.beginPath();
    ctx.roundRect(cx - 64, topY + size + 5, 128, 22, 11);
    ctx.fill();
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 12px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${def.short}  [E]`, cx, topY + size + 16);
  } else {
    ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.font = '800 13px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ITEM', cx, topY + size * 0.45);
    ctx.font = '700 11px "Segoe UI", sans-serif';
    ctx.fillText('[E]', cx, topY + size * 0.68);
  }
  ctx.restore();
}

function drawMinimapHUD(ctx, track, state) {
  const x = CANVAS_W - 216;
  const y = 18;
  const w = 194;
  const h = 176;
  const cx = x + w * 0.5;
  const cy = y + h * 0.54;
  const mapScale = 128;

  ctx.save();
  ctx.fillStyle = 'rgba(11, 15, 28, 0.82)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Header label
  ctx.fillStyle = '#94a3b8';
  ctx.font = '800 11px "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CIRCUIT MAP', x + 14, y + 18);
  ctx.fillStyle = track.palette.gantryAccent;
  ctx.textAlign = 'right';
  ctx.fillText(track.config.diffLabel, x + w - 14, y + 18);

  // Draw track loop spline
  const outline = track.minimap.outline;
  ctx.beginPath();
  for (let i = 0; i < outline.length; i++) {
    const px = cx + outline[i].x * mapScale;
    const py = cy + outline[i].y * mapScale;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
  ctx.lineWidth = 10;
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4.5;
  ctx.stroke();

  // Start/finish checkered marker on minimap
  const startPt = track.minimap.points[0];
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx + startPt.x * mapScale - 5, cy + startPt.y * mapScale - 5, 10, 10);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(cx + startPt.x * mapScale - 5, cy + startPt.y * mapScale - 5, 5, 5);
  ctx.fillRect(cx + startPt.x * mapScale, cy + startPt.y * mapScale, 5, 5);

  // Draw all 7 AI dots first, then player dot on top
  for (const kart of state.karts) {
    if (kart.isPlayer) continue;
    const pt = track.getMinimapPos(kart.z);
    const kx = cx + pt.x * mapScale;
    const ky = cy + pt.y * mapScale;
    ctx.fillStyle = kart.profile.body;
    ctx.beginPath();
    ctx.arc(kx, ky, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // Highlighted player dot with pulsing ring
  const pPt = track.getMinimapPos(state.player.z);
  const px = cx + pPt.x * mapScale;
  const py = cy + pPt.y * mapScale;
  const pulseR = 9 + Math.sin(state.animTime * 8) * 2.2;
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(px, py, pulseR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ef233c';
  ctx.beginPath();
  ctx.arc(px, py, 6.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.restore();
}

function drawTopUtilityButtons(ctx, hitRegions, hoverId, muted) {
  const y = 202;
  drawButton(ctx, hitRegions, hoverId, 'hud_mute', CANVAS_W - 216, y, 92, 30, muted ? 'MUTED' : 'SFX ON', {
    fontSize: 12,
    radius: 10,
  });
  drawButton(ctx, hitRegions, hoverId, 'hud_pause', CANVAS_W - 114, y, 92, 30, 'PAUSE [P]', {
    fontSize: 12,
    radius: 10,
  });
}

function drawSpeedAndDriftHUD(ctx, player, animTime) {
  const x = CANVAS_W - 274;
  const y = CANVAS_H - 146;
  const w = 252;
  const h = 128;

  ctx.save();
  ctx.fillStyle = 'rgba(11, 15, 28, 0.84)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = player.boostTimer > 0 || player.starTimer > 0 ? '#facc15' : 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Semicircular Speedometer Dial
  const dialCx = x + 70;
  const dialCy = y + 72;
  const dialR = 46;
  const startA = Math.PI * 0.85;
  const endA = Math.PI * 2.15;
  const kmh = speedToKmh(player.speed);
  const frac = clamp(kmh / 240, 0, 1);

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(dialCx, dialCy, dialR, startA, endA);
  ctx.stroke();

  const arcGrad = ctx.createLinearGradient(dialCx - dialR, dialCy, dialCx + dialR, dialCy);
  arcGrad.addColorStop(0, '#38bdf8');
  arcGrad.addColorStop(0.6, '#facc15');
  arcGrad.addColorStop(1, '#ef4444');
  ctx.strokeStyle = arcGrad;
  ctx.beginPath();
  ctx.arc(dialCx, dialCy, dialR, startA, startA + (endA - startA) * frac);
  ctx.stroke();

  // Digital KM/H inside dial
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 28px "Segoe UI", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(kmh), dialCx, dialCy - 2);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 10px "Segoe UI", sans-serif';
  ctx.fillText('KM/H', dialCx, dialCy + 20);

  // Right side: Drift Boost Gauge + Active Boost readout
  const gx = x + 132;
  const gy = y + 26;
  const gw = 106;

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '800 11px "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('DRIFT CHARGE', gx, gy);

  const chargeMax = DRIFT_TIERS[2].threshold;
  const chargeFrac = clamp(player.driftCharge / chargeMax, 0, 1);
  const tierInfo = player.driftTier > 0 ? DRIFT_TIERS[player.driftTier - 1] : null;

  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.roundRect(gx, gy + 12, gw, 18, 9);
  ctx.fill();

  if (chargeFrac > 0.01) {
    ctx.fillStyle = tierInfo ? tierInfo.color : '#94a3b8';
    ctx.beginPath();
    ctx.roundRect(gx, gy + 12, Math.max(8, gw * chargeFrac), 18, 9);
    ctx.fill();
  }

  // Tier notch dividers
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  for (let i = 0; i < 2; i++) {
    const nx = gx + (DRIFT_TIERS[i].threshold / chargeMax) * gw;
    ctx.beginPath();
    ctx.moveTo(nx, gy + 12);
    ctx.lineTo(nx, gy + 30);
    ctx.stroke();
  }

  // Drift Tier / Boost status text
  let statusText = 'READY TO DRIFT';
  let statusColor = '#94a3b8';
  if (player.starTimer > 0) {
    statusText = 'RAINBOW TURBO!';
    statusColor = `hsl(${(animTime * 360) % 360}, 95%, 65%)`;
  } else if (player.boostTimer > 0) {
    statusText = 'TURBO BOOST!';
    statusColor = '#facc15';
  } else if (tierInfo) {
    statusText = tierInfo.label;
    statusColor = tierInfo.color;
  } else if (player.drifting) {
    statusText = 'CHARGING...';
    statusColor = '#e2e8f0';
  }

  ctx.fillStyle = statusColor;
  ctx.font = '800 12px "Segoe UI", sans-serif';
  ctx.fillText(statusText, gx, gy + 48);

  // Mini Drift Counter
  ctx.fillStyle = '#64748b';
  ctx.font = '700 11px "Segoe UI", sans-serif';
  ctx.fillText(`TURBOS: ${player.miniTurboCount}`, gx, gy + 72);

  ctx.restore();
}

function drawTouchControls(ctx, state, hitRegions, hoverId) {
  const touch = state.touchInput || {};
  const y = CANVAS_H - 96;
  const btns = [
    { id: 'touch_left', x: 22, y, w: 62, h: 46, label: '◀', active: touch.left, accent: '#38bdf8' },
    { id: 'touch_right', x: 94, y, w: 62, h: 46, label: '▶', active: touch.right, accent: '#38bdf8' },
    { id: 'touch_drift', x: CANVAS_W - 442, y, w: 74, h: 46, label: 'DRIFT', active: touch.drift, accent: '#fb923c' },
    {
      id: 'touch_item',
      x: CANVAS_W - 358,
      y,
      w: 74,
      h: 46,
      label: 'ITEM',
      active: Boolean(state.player && state.player.item),
      accent: '#facc15',
    },
  ];

  ctx.save();
  for (const b of btns) {
    hitRegions.push({ id: b.id, x: b.x, y: b.y, w: b.w, h: b.h });
    const hot = b.active || hoverId === b.id;
    ctx.fillStyle = hot ? 'rgba(30, 41, 59, 0.82)' : 'rgba(11, 15, 28, 0.56)';
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 12);
    ctx.fill();
    ctx.strokeStyle = hot ? b.accent : 'rgba(148, 163, 184, 0.42)';
    ctx.lineWidth = hot ? 2.4 : 1.6;
    ctx.stroke();

    ctx.fillStyle = hot ? '#ffffff' : 'rgba(226, 232, 240, 0.88)';
    ctx.font = b.label.length === 1 ? '900 20px "Segoe UI", sans-serif' : '800 13px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.label, b.x + b.w * 0.5, b.y + b.h * 0.5 + 1);
  }
  ctx.restore();
}

function drawStatusPills(ctx, player) {
  let py = CANVAS_H - 134;
  const pills = [];
  if (player.shieldTimer > 0) pills.push({ text: `SHIELD ${player.shieldTimer.toFixed(1)}s`, color: '#2dd4bf' });
  if (player.starTimer > 0) pills.push({ text: `RAINBOW ${player.starTimer.toFixed(1)}s`, color: '#ec4899' });
  if (player.lightningTimer > 0) pills.push({ text: `ZAPPED ${player.lightningTimer.toFixed(1)}s`, color: '#facc15' });
  if (player.offroad && player.boostTimer <= 0 && player.starTimer <= 0) pills.push({ text: 'OFF-ROAD', color: '#fb923c' });

  ctx.save();
  for (const pill of pills) {
    ctx.fillStyle = 'rgba(11, 15, 28, 0.84)';
    ctx.beginPath();
    ctx.roundRect(22, py, 146, 26, 13);
    ctx.fill();
    ctx.strokeStyle = pill.color;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = pill.color;
    ctx.font = '800 12px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pill.text, 95, py + 13);
    py -= 32;
  }
  ctx.restore();
}

function drawCountdownOverlay(ctx, state) {
  const val = state.countdownValue;
  const label = val > 0 ? String(val) : 'GO!';
  const col = val === 3 ? '#ef4444' : val === 2 ? '#fb923c' : val === 1 ? '#facc15' : '#22c55e';
  const sub = val > 0 ? 'GET READY ON THE GRID — HOLD THROTTLE AT GO!' : 'FLOOR IT! DRIFT CORNERS FOR MINI-TURBO!';

  ctx.save();
  // Positioned cleanly at top-center (y=18..102) so the gantry banner, 5 race lights & all 8 karts are 100% unobstructed!
  ctx.fillStyle = 'rgba(11, 15, 28, 0.88)';
  ctx.beginPath();
  ctx.roundRect(CANVAS_W * 0.5 - 215, 18, 430, 84, 20);
  ctx.fill();
  ctx.strokeStyle = col;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.font = '900 54px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 6;
  ctx.strokeText(label, CANVAS_W * 0.5, 52);
  ctx.fillStyle = col;
  ctx.fillText(label, CANVAS_W * 0.5, 52);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 12px "Segoe UI", sans-serif';
  ctx.fillText(sub, CANVAS_W * 0.5, 86);
  ctx.restore();
}

// ============================================================================
// TITLE SCREEN (?shot=start)
// ============================================================================
export function drawTitleScreen(ctx, track, state, hitRegions, hoverId) {
  const t = state.animTime;

  // Soft cinematic vignette so logo & menu pop effortlessly over live 3D race vista
  const vig = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  vig.addColorStop(0, 'rgba(9, 13, 28, 0.72)');
  vig.addColorStop(0.42, 'rgba(9, 13, 28, 0.25)');
  vig.addColorStop(1, 'rgba(9, 13, 28, 0.78)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Racing checkered accent stripes top & bottom
  const sq = 16;
  for (let i = 0; i < Math.ceil(CANVAS_W / sq); i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.85)' : 'rgba(15,23,42,0.85)';
    ctx.fillRect(i * sq, 0, sq, 10);
    ctx.fillRect(i * sq, CANVAS_H - 10, sq, 10);
  }

  // Stylized Arcade Game Logo
  ctx.save();
  const titleY = 124;

  // Emblem backplate
  const badgeGrad = ctx.createLinearGradient(180, 42, 1100, 198);
  badgeGrad.addColorStop(0, 'rgba(15, 23, 42, 0.90)');
  badgeGrad.addColorStop(1, 'rgba(30, 27, 75, 0.90)');
  ctx.fillStyle = badgeGrad;
  ctx.beginPath();
  ctx.roundRect(180, 38, 920, 166, 26);
  ctx.fill();
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Main English Title with bold gold/sunset gradient
  const titleGrad = ctx.createLinearGradient(0, 56, 0, 140);
  titleGrad.addColorStop(0, '#fef08a');
  titleGrad.addColorStop(0.5, '#fb923c');
  titleGrad.addColorStop(1, '#ef233c');
  ctx.font = 'italic 900 58px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 9;
  ctx.strokeText('TURBO TUMBLE KART GP', CANVAS_W * 0.5, titleY - 12);
  ctx.fillStyle = titleGrad;
  ctx.fillText('TURBO TUMBLE KART GP', CANVAS_W * 0.5, titleY - 12);

  // Chinese subtitle pill
  ctx.fillStyle = '#38bdf8';
  ctx.font = '800 24px "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif';
  ctx.fillText('霓虹漂移卡丁大奖赛', CANVAS_W * 0.5, titleY + 46);
  ctx.restore();

  // Hero Foreground Showcase Kart (left-center)
  const showcaseKart = {
    ...state.player,
    visualTilt: Math.sin(t * 1.4) * 0.28,
    drifting: true,
    driftTier: 2,
    boostTimer: 1.0,
    boostPower: 1.35,
    speed: PHYSICS.maxSpeed,
    hopY: 0,
    spinTimer: 0,
    shieldTimer: 0,
    starTimer: 0,
    lightningTimer: 0,
    resetTimer: 0,
  };
  drawKart(ctx, showcaseKart, 345, 578, 2.15, CANVAS_H, t, false);

  // Selected Track Preview Pill under hero kart
  const curTrack = TRACKS[state.selectedTrack];
  ctx.save();
  ctx.fillStyle = 'rgba(11, 15, 28, 0.86)';
  ctx.beginPath();
  ctx.roundRect(146, 616, 400, 62, 16);
  ctx.fill();
  ctx.strokeStyle = curTrack.palette.gantryAccent;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 12px "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SELECTED CIRCUIT', 168, 637);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 18px "Segoe UI", sans-serif';
  ctx.fillText(`${curTrack.name}  (${curTrack.zh})`, 168, 661);
  ctx.fillStyle = '#facc15';
  ctx.textAlign = 'right';
  ctx.font = '800 16px "Segoe UI", sans-serif';
  ctx.fillText(curTrack.stars, 526, 646);
  ctx.restore();

  // Right-side Main Menu Panel
  const menuX = 720;
  const menuY = 264;
  ctx.save();
  ctx.fillStyle = 'rgba(11, 15, 28, 0.82)';
  ctx.beginPath();
  ctx.roundRect(menuX - 24, menuY - 24, 428, 396, 22);
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  drawButton(ctx, hitRegions, hoverId, 'title_start', menuX, menuY, 380, 74, 'START GRAND PRIX', {
    primary: true,
    fontSize: 24,
    sublabel: 'Press ENTER to race 8 karts • 3 Laps',
  });

  drawButton(ctx, hitRegions, hoverId, 'title_tracks', menuX, menuY + 94, 380, 66, 'SELECT CIRCUIT', {
    fontSize: 20,
    sublabel: '3 Original Tracks: Sunset • Neon • Alpine',
  });

  drawButton(ctx, hitRegions, hoverId, 'title_controls', menuX, menuY + 180, 380, 62, 'HOW TO PLAY & ITEMS', {
    fontSize: 19,
    sublabel: 'Drift Mini-Turbo tiers & 6 Item Guide',
  });

  drawButton(ctx, hitRegions, hoverId, 'title_mute', menuX, menuY + 262, 380, 52, state.audioMuted ? 'AUDIO: MUTED  [M]' : 'AUDIO: ON (SYNTH & SFX)  [M]', {
    fontSize: 16,
  });

  // Feature highlights footer inside panel
  ctx.save();
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 13px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('8 Racers • 3-Tier Drift Sparks • 6 Items • Pure Canvas & WebAudio', menuX + 190, menuY + 344);
  ctx.restore();
}

// ============================================================================
// TRACK SELECT SCREEN
// ============================================================================
export function drawTrackSelectScreen(ctx, previewTracks, state, hitRegions, hoverId) {
  ctx.fillStyle = 'rgba(9, 13, 28, 0.84)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  ctx.save();
  ctx.fillStyle = '#facc15';
  ctx.font = 'italic 900 44px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SELECT YOUR CIRCUIT', CANVAS_W * 0.5, 68);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 16px "Segoe UI", sans-serif';
  ctx.fillText('Choose one of 3 original Grand Prix tracks — use ← / → or click a card, then press ENTER', CANVAS_W * 0.5, 104);
  ctx.restore();

  const cardW = 368;
  const cardH = 430;
  const gap = 32;
  const startX = (CANVAS_W - (cardW * 3 + gap * 2)) * 0.5;
  const cardY = 138;

  for (let i = 0; i < TRACKS.length; i++) {
    const tr = TRACKS[i];
    const preview = previewTracks[i];
    const cx = startX + i * (cardW + gap);
    const selected = state.selectedTrack === i;
    const hovered = hoverId === `track_${i}`;
    hitRegions.push({ id: `track_${i}`, x: cx, y: cardY, w: cardW, h: cardH });

    ctx.save();
    ctx.fillStyle = selected ? 'rgba(30, 41, 59, 0.96)' : 'rgba(15, 23, 42, 0.88)';
    ctx.beginPath();
    ctx.roundRect(cx, cardY, cardW, cardH, 20);
    ctx.fill();
    ctx.strokeStyle = selected ? '#facc15' : hovered ? '#38bdf8' : 'rgba(148, 163, 184, 0.4)';
    ctx.lineWidth = selected ? 4 : 2;
    ctx.stroke();

    // Mini Scenic Banner Preview (top half of card)
    const bannerH = 190;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cx + 12, cardY + 12, cardW - 24, bannerH, 14);
    ctx.clip();
    const grad = ctx.createLinearGradient(0, cardY + 12, 0, cardY + 12 + bannerH);
    grad.addColorStop(0, tr.palette.skyTop);
    grad.addColorStop(0.55, tr.palette.skyMid);
    grad.addColorStop(1, tr.palette.skyLow);
    ctx.fillStyle = grad;
    ctx.fillRect(cx + 12, cardY + 12, cardW - 24, bannerH);

    // Draw actual circuit minimap spline inside preview!
    const mcx = cx + cardW * 0.5;
    const mcy = cardY + 12 + bannerH * 0.52;
    const outline = preview.minimap.outline;
    ctx.beginPath();
    for (let k = 0; k < outline.length; k++) {
      const px = mcx + outline[k].x * 130;
      const py = mcy + outline[k].y * 130;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
    ctx.lineWidth = 14;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = tr.palette.gantryAccent;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    // Difficulty badge
    ctx.fillStyle = 'rgba(11, 15, 28, 0.85)';
    ctx.beginPath();
    ctx.roundRect(cx + 24, cardY + 24, 118, 28, 14);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.font = '800 13px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${tr.stars} ${tr.diffLabel}`, cx + 83, cardY + 42);

    // Track title & Chinese name
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 24px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(tr.name, cx + 22, cardY + 236);

    ctx.fillStyle = tr.palette.gantryAccent;
    ctx.font = '700 16px "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif';
    ctx.fillText(tr.zh, cx + 22, cardY + 264);

    // Description
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 14px "Segoe UI", sans-serif';
    ctx.fillText(tr.tagline, cx + 22, cardY + 298, cardW - 44);

    // Track specs pills
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 13px "Segoe UI", sans-serif';
    ctx.fillText(`• 3 Laps   • 8 Racers   • ${preview.itemBoxes.length} Item Boxes`, cx + 22, cardY + 334);
    ctx.fillText(`• Boost Pads   • Hazards & Apex Shortcuts`, cx + 22, cardY + 358);

    // Selected badge
    ctx.fillStyle = selected ? '#facc15' : '#334155';
    ctx.beginPath();
    ctx.roundRect(cx + 22, cardY + 378, cardW - 44, 34, 10);
    ctx.fill();
    ctx.fillStyle = selected ? '#0f172a' : '#cbd5e1';
    ctx.font = '900 14px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(selected ? '✓ SELECTED — CLICK AGAIN OR START' : 'CLICK TO SELECT', cx + cardW * 0.5, cardY + 400);
    ctx.restore();
  }

  drawButton(ctx, hitRegions, hoverId, 'select_back', 340, 604, 240, 62, '← BACK TO TITLE', { fontSize: 18 });
  drawButton(ctx, hitRegions, hoverId, 'select_go', 620, 604, 320, 62, 'RACE THIS CIRCUIT!', {
    primary: true,
    fontSize: 21,
  });
}

// ============================================================================
// CONTROLS & ITEMS GUIDE OVERLAY
// ============================================================================
export function drawControlsModal(ctx, state, hitRegions, hoverId) {
  ctx.fillStyle = 'rgba(9, 13, 28, 0.88)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.96)';
  ctx.beginPath();
  ctx.roundRect(110, 48, 1060, 624, 24);
  ctx.fill();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#facc15';
  ctx.font = '900 34px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HOW TO PLAY & ITEM GUIDE', CANVAS_W * 0.5, 96);

  // Left Column: Driving Controls & Drift Tiers
  ctx.textAlign = 'left';
  ctx.fillStyle = '#38bdf8';
  ctx.font = '800 20px "Segoe UI", sans-serif';
  ctx.fillText('CONTROLS', 156, 146);

  const controls = [
    ['↑ / W', 'Accelerate'],
    ['↓ / S', 'Brake / Reverse'],
    ['← → / A D', 'Steer Kart'],
    ['Shift / Space + Steer', 'Drift & Charge Mini-Turbo'],
    ['E / Ctrl', 'Use Held Item'],
    ['R', 'Reset Kart to Track'],
    ['P / Esc', 'Pause Menu'],
    ['M', 'Toggle Audio Mute'],
  ];

  let cy = 182;
  for (const [key, desc] of controls) {
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(156, cy - 16, 174, 28, 7);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.font = '800 13px "Segoe UI", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(key, 243, cy + 2);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f1f5f9';
    ctx.font = '600 15px "Segoe UI", sans-serif';
    ctx.fillText(desc, 344, cy + 3);
    cy += 38;
  }

  // Drift Tier Callout
  ctx.fillStyle = '#fb923c';
  ctx.font = '800 17px "Segoe UI", sans-serif';
  ctx.fillText('3-TIER DRIFT MINI-TURBO', 156, 510);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 14px "Segoe UI", sans-serif';
  ctx.fillText('Hold Shift/Space while turning at speed. Release when sparks glow:', 156, 536);
  ctx.fillStyle = '#38bdf8';
  ctx.fillText('● Tier 1 BLUE: Mini-Turbo', 156, 562);
  ctx.fillStyle = '#fb923c';
  ctx.fillText('● Tier 2 ORANGE: Super Turbo', 350, 562);
  ctx.fillStyle = '#f472b6';
  ctx.fillText('● Tier 3 MAGENTA: Ultra Turbo!', 156, 588);

  // Right Column: 6 Original Items
  ctx.fillStyle = '#38bdf8';
  ctx.font = '800 20px "Segoe UI", sans-serif';
  ctx.fillText('6 PICKUP ITEMS (STRONGER WHEN BEHIND)', 626, 146);

  let iy = 186;
  for (const key of ITEM_KEYS) {
    const def = ITEM_TYPES[key];
    ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
    ctx.beginPath();
    ctx.roundRect(626, iy - 24, 504, 58, 12);
    ctx.fill();
    drawItemIcon(ctx, key, 662, iy + 5, 22, state.animTime);
    ctx.fillStyle = def.color;
    ctx.font = '800 16px "Segoe UI", sans-serif';
    ctx.fillText(`${def.name} (${def.zh})`, 702, iy - 2);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 13px "Segoe UI", sans-serif';
    ctx.fillText(def.desc, 702, iy + 20);
    iy += 68;
  }

  ctx.restore();

  drawButton(ctx, hitRegions, hoverId, 'controls_close', CANVAS_W * 0.5 - 140, 604, 280, 52, 'BACK TO MENU', {
    primary: true,
    fontSize: 18,
  });
}

// ============================================================================
// PAUSE MENU OVERLAY
// ============================================================================
export function drawPauseModal(ctx, state, hitRegions, hoverId) {
  ctx.fillStyle = 'rgba(9, 13, 28, 0.72)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  const px = CANVAS_W * 0.5 - 210;
  const py = 178;
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.96)';
  ctx.beginPath();
  ctx.roundRect(px, py, 420, 364, 22);
  ctx.fill();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RACE PAUSED', CANVAS_W * 0.5, py + 54);
  ctx.restore();

  drawButton(ctx, hitRegions, hoverId, 'pause_resume', px + 40, py + 92, 340, 56, 'RESUME RACE  [P]', { primary: true, fontSize: 19 });
  drawButton(ctx, hitRegions, hoverId, 'pause_restart', px + 40, py + 162, 340, 52, 'RESTART CIRCUIT', { fontSize: 18 });
  drawButton(ctx, hitRegions, hoverId, 'pause_mute', px + 40, py + 228, 340, 48, state.audioMuted ? 'UNMUTE AUDIO  [M]' : 'MUTE AUDIO  [M]', { fontSize: 16 });
  drawButton(ctx, hitRegions, hoverId, 'pause_title', px + 40, py + 290, 340, 48, 'RETURN TO TITLE', { fontSize: 16 });
}

// ============================================================================
// FINISH / PODIUM STANDINGS SCREEN (?shot=finish)
// ============================================================================
export function drawFinishScreen(ctx, track, state, hitRegions, hoverId) {
  const player = state.player;
  const rank = player.rank;
  const grade = gradeForRank(rank);
  const standings = state.finalStandings || state.karts;

  // Translucent celebratory backdrop so the checkered finish line, gantry & confetti shine behind!
  ctx.fillStyle = 'rgba(9, 13, 28, 0.44)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Checkered race flag header ribbons
  const sq = 16;
  for (let i = 0; i < Math.ceil(CANVAS_W / sq); i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.9)' : 'rgba(15,23,42,0.9)';
    ctx.fillRect(i * sq, 0, sq, 10);
  }

  // Top Victory Banner
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.beginPath();
  ctx.roundRect(126, 26, 1028, 108, 22);
  ctx.fill();
  ctx.strokeStyle = grade.color;
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Checkered flag emblems inside banner corners (generous margin from title text!)
  for (const sideX of [152, 1088]) {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#0f172a';
        ctx.fillRect(sideX + c * 10, 56 + r * 10, 10, 10);
      }
    }
  }

  ctx.fillStyle = grade.color;
  ctx.font = 'italic 900 40px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${rank}${ordinalSuffix(rank)} PLACE — ${grade.title}`, CANVAS_W * 0.5, 76);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 16px "Segoe UI", sans-serif';
  ctx.fillText(
    `${track.config.name} (${track.config.zh})   •   TOTAL ${formatTime(player.finishTime || state.raceTime)}   •   BEST LAP ${formatTime(Number.isFinite(player.bestLap) ? player.bestLap : state.raceTime / 3)}`,
    CANVAS_W * 0.5,
    112,
  );
  ctx.restore();

  // Left Panel: Podium Showcase + Grade Stamp
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.beginPath();
  ctx.roundRect(76, 156, 404, 448, 20);
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Top 3 Podium Blocks
  const podiumOrder = [
    { idx: 1, label: '2ND', x: 152, h: 108, col: '#94a3b8' },
    { idx: 0, label: '1ST', x: 278, h: 146, col: '#facc15' },
    { idx: 2, label: '3RD', x: 404, h: 86, col: '#fb923c' },
  ];
  const baseY = 474;

  for (const pod of podiumOrder) {
    const k = standings[pod.idx];
    if (!k) continue;
    // Podium pillar
    ctx.fillStyle = 'rgba(30, 41, 59, 0.95)';
    ctx.beginPath();
    ctx.roundRect(pod.x - 52, baseY - pod.h, 104, pod.h, [12, 12, 0, 0]);
    ctx.fill();
    ctx.strokeStyle = pod.col;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = pod.col;
    ctx.font = '900 24px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(pod.label, pod.x, baseY - pod.h + 32);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 15px "Segoe UI", sans-serif';
    ctx.fillText(k.profile.name, pod.x, baseY - pod.h + 56);

    // Mini showcase kart standing on podium!
    const podKart = {
      ...k,
      visualTilt: 0,
      drifting: false,
      boostTimer: pod.idx === 0 ? 1 : 0,
      boostPower: 1.3,
      hopY: 0,
      spinTimer: 0,
      shieldTimer: 0,
      starTimer: 0,
      lightningTimer: 0,
      resetTimer: 0,
    };
    drawKart(ctx, podKart, pod.x, baseY - pod.h - 4, 0.88, CANVAS_H, state.animTime, false);
  }

  // Player Rating Stamp & Race Stats
  ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
  ctx.beginPath();
  ctx.roundRect(98, 494, 360, 92, 14);
  ctx.fill();

  ctx.fillStyle = grade.color;
  ctx.font = '900 50px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(grade.grade, 152, 558);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 15px "Segoe UI", sans-serif';
  ctx.fillText(`RANK RATING: ${grade.grade}`, 206, 522);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 13px "Segoe UI", sans-serif';
  ctx.fillText(`Mini-Turbos: ${player.miniTurboCount}   •   Shortcuts: ${player.shortcutsTaken || 0}`, 206, 546);
  ctx.fillText(`Items Used: ${player.itemsUsed}`, 206, 568);
  ctx.restore();

  // Right Panel: Full 8-Racer Championship Standings Table
  ctx.save();
  const tx = 506;
  const ty = 156;
  const tw = 698;
  const th = 448;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.beginPath();
  ctx.roundRect(tx, ty, tw, th, 20);
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Column headers
  ctx.fillStyle = '#94a3b8';
  ctx.font = '800 13px "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('POS', tx + 24, ty + 32);
  ctx.fillText('RACER', tx + 96, ty + 32);
  ctx.fillText('STYLE', tx + 318, ty + 32);
  ctx.textAlign = 'right';
  ctx.fillText('BEST LAP', tx + 544, ty + 32);
  ctx.fillText('TOTAL TIME', tx + 672, ty + 32);

  for (let i = 0; i < standings.length; i++) {
    const k = standings[i];
    const rowY = ty + 48 + i * 48;
    const isP = k.isPlayer;

    ctx.fillStyle = isP ? 'rgba(239, 35, 60, 0.28)' : i % 2 === 0 ? 'rgba(30, 41, 59, 0.65)' : 'rgba(15, 23, 42, 0.45)';
    ctx.beginPath();
    ctx.roundRect(tx + 14, rowY, tw - 28, 40, 10);
    ctx.fill();
    if (isP) {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Rank
    ctx.fillStyle = rankColor(i + 1);
    ctx.font = '900 18px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}${ordinalSuffix(i + 1)}`, tx + 26, rowY + 26);

    // Color badge + racer name
    ctx.fillStyle = k.profile.body;
    ctx.beginPath();
    ctx.roundRect(tx + 96, rowY + 10, 26, 20, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 11px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(k.profile.number, tx + 109, rowY + 24);

    ctx.textAlign = 'left';
    ctx.fillStyle = isP ? '#fef08a' : '#f8fafc';
    ctx.font = isP ? '900 17px "Segoe UI", sans-serif' : '700 16px "Segoe UI", sans-serif';
    ctx.fillText(isP ? `${k.profile.name} (YOU)` : k.profile.name, tx + 134, rowY + 26);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 13px "Segoe UI", sans-serif';
    ctx.fillText(k.profile.personality.toUpperCase(), tx + 318, rowY + 25);

    // Best lap & Total time
    const estTotal = k.finished ? k.finishTime : (state.finishAnchorTime || state.raceTime) + (i + 1) * 0.72;
    const estBest = Number.isFinite(k.bestLap) ? k.bestLap : estTotal / TOTAL_LAPS;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 15px "Segoe UI", monospace';
    ctx.fillText(formatTime(estBest), tx + 544, rowY + 26);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 16px "Segoe UI", monospace';
    ctx.fillText(formatTime(estTotal), tx + 672, rowY + 26);
  }
  ctx.restore();

  // Bottom Action Buttons
  drawButton(ctx, hitRegions, hoverId, 'finish_rematch', 238, 626, 260, 58, 'RACE AGAIN  [ENTER]', {
    primary: true,
    fontSize: 19,
  });
  drawButton(ctx, hitRegions, hoverId, 'finish_track', 524, 626, 250, 58, 'CHANGE CIRCUIT', {
    fontSize: 18,
  });
  drawButton(ctx, hitRegions, hoverId, 'finish_title', 800, 626, 240, 58, 'TITLE SCREEN', {
    fontSize: 18,
  });
}
