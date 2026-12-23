// Rich Canvas 2D Pseudo-3D renderer: themed skies & skylines, road projection with
// hills/curves, curbs, boost strips, start/finish gantry, roadside props, rotating item
// boxes, projectiles, oil slicks, detailed vector karts, sparks, flames, and confetti.

import {
  CAMERA_DEPTH,
  CAMERA_HEIGHT,
  CANVAS_H,
  CANVAS_W,
  clamp,
  DRAW_DISTANCE,
  DRIFT_TIERS,
  PHYSICS,
  ROAD_WIDTH,
  SEG_LEN,
} from './constants.js';

function projectPoint(p, cameraX, cameraY, cameraZ, width, height, roadWidth, camDepth = CAMERA_DEPTH) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = (p.world.y || 0) - cameraY;
  p.camera.z = (p.world.z || 0) - cameraZ;
  const dz = Math.max(1, p.camera.z);
  p.screen.scale = camDepth / dz;
  p.screen.x = Math.round(width / 2 + p.screen.scale * p.camera.x * (width / 2));
  p.screen.y = Math.round(height / 2 - p.screen.scale * p.camera.y * (height / 2));
  p.screen.w = Math.round(p.screen.scale * roadWidth * (width / 2));
}

function drawQuad(ctx, x1, y1, w1, x2, y2, w2, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1 - w1, y1);
  ctx.lineTo(x2 - w2, y2);
  ctx.lineTo(x2 + w2, y2);
  ctx.lineTo(x1 + w1, y1);
  ctx.closePath();
  ctx.fill();
}

function drawPoly(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

export function drawBackground(ctx, track, state, horizonY) {
  const pal = track.palette;
  const theme = track.config.theme;
  const t = state.animTime;
  const skyShift = state.bgOffset || 0;

  // 1. Multi-stop Sky Gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY + 18);
  skyGrad.addColorStop(0, pal.skyTop);
  skyGrad.addColorStop(0.55, pal.skyMid);
  skyGrad.addColorStop(1, pal.skyLow);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, CANVAS_W, horizonY + 24);

  // 2. Theme-specific celestial elements (Stars / Aurora / Sun / Synth Moon)
  if (theme === 'neon') {
    // Twinkling stars
    for (let i = 0; i < 65; i++) {
      const sx = ((i * 197.3 - skyShift * 20) % CANVAS_W + CANVAS_W) % CANVAS_W;
      const sy = (i * 53.7) % (horizonY * 0.62);
      const twinkle = 0.45 + 0.55 * Math.sin(t * 2.5 + i);
      ctx.fillStyle = `rgba(224, 242, 254, ${twinkle.toFixed(2)})`;
      ctx.fillRect(sx, sy, i % 5 === 0 ? 2.6 : 1.7, i % 5 === 0 ? 2.6 : 1.7);
    }
    // Giant retro synthwave sun with horizontal cutouts
    const sunX = ((CANVAS_W * 0.52 - skyShift * 35) % (CANVAS_W + 200) + (CANVAS_W + 200)) % (CANVAS_W + 200) - 100;
    const sunY = horizonY - 58;
    const sunR = 86;
    const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, sunR * 2.2);
    glow.addColorStop(0, 'rgba(255, 78, 205, 0.55)');
    glow.addColorStop(0.5, 'rgba(139, 92, 246, 0.22)');
    glow.addColorStop(1, 'rgba(139, 92, 246, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 2.2, 0, Math.PI * 2);
    ctx.fill();

    const sunGrad = ctx.createLinearGradient(sunX, sunY - sunR, sunX, sunY + sunR);
    sunGrad.addColorStop(0, '#fde047');
    sunGrad.addColorStop(0.45, '#fb7185');
    sunGrad.addColorStop(1, '#c026d3');
    ctx.save();
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = sunGrad;
    ctx.fillRect(sunX - sunR, sunY - sunR, sunR * 2, sunR * 2);
    ctx.fillStyle = pal.skyMid;
    for (let s = 0; s < 6; s++) {
      const sy = sunY + 6 + s * 13;
      ctx.fillRect(sunX - sunR, sy, sunR * 2, 2.5 + s * 1.1);
    }
    ctx.restore();
  } else if (theme === 'sunset') {
    const sunX = ((CANVAS_W * 0.66 - skyShift * 40) % (CANVAS_W + 240) + (CANVAS_W + 240)) % (CANVAS_W + 240) - 120;
    const sunY = horizonY - 62;
    const halo = ctx.createRadialGradient(sunX, sunY, 18, sunX, sunY, 210);
    halo.addColorStop(0, 'rgba(255, 243, 176, 0.92)');
    halo.addColorStop(0.32, 'rgba(255, 190, 118, 0.45)');
    halo.addColorStop(1, 'rgba(255, 190, 118, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 210, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = pal.sunColor;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 54, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Alpine aurora borealis ribbons
    ctx.save();
    for (let band = 0; band < 3; band++) {
      ctx.beginPath();
      const baseY = 58 + band * 34;
      ctx.moveTo(0, baseY);
      for (let x = 0; x <= CANVAS_W; x += 40) {
        const wave = Math.sin(x * 0.006 + t * 0.9 + band * 1.7 - skyShift * 0.8) * 22;
        ctx.lineTo(x, baseY + wave);
      }
      ctx.lineTo(CANVAS_W, baseY + 55);
      ctx.lineTo(0, baseY + 55);
      ctx.closePath();
      const aurGrad = ctx.createLinearGradient(0, baseY - 20, 0, baseY + 55);
      aurGrad.addColorStop(0, 'rgba(52, 211, 153, 0)');
      aurGrad.addColorStop(0.45, band === 1 ? 'rgba(56, 189, 248, 0.25)' : 'rgba(52, 211, 153, 0.28)');
      aurGrad.addColorStop(1, 'rgba(52, 211, 153, 0)');
      ctx.fillStyle = aurGrad;
      ctx.fill();
    }
    ctx.restore();
    // Crisp arctic moon
    const moonX = ((CANVAS_W * 0.76 - skyShift * 30) % CANVAS_W + CANVAS_W) % CANVAS_W;
    ctx.fillStyle = 'rgba(224, 247, 250, 0.9)';
    ctx.beginPath();
    ctx.arc(moonX, 82, 30, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Soft Drifting Clouds
  ctx.fillStyle = pal.cloudColor;
  for (let i = 0; i < 9; i++) {
    const cx = (((i * 210 + t * (8 + (i % 3) * 4) - skyShift * 65) % (CANVAS_W + 260)) + (CANVAS_W + 260)) % (CANVAS_W + 260) - 130;
    const cy = 48 + (i % 4) * 34;
    const w = 68 + (i % 3) * 28;
    const h = 18 + (i % 2) * 8;
    ctx.beginPath();
    ctx.ellipse(cx, cy, w, h, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - w * 0.42, cy + 5, w * 0.56, h * 0.72, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + w * 0.44, cy + 4, w * 0.52, h * 0.68, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Parallax Far & Near Skyline / Mountains
  if (theme === 'neon') {
    drawNeonSkyline(ctx, horizonY, skyShift, t);
  } else if (theme === 'alpine') {
    drawAlpinePeaks(ctx, horizonY, skyShift, pal);
  } else {
    drawSunsetCoastHorizon(ctx, horizonY, skyShift, pal, t);
  }

  // Ground fill below horizon so hills never reveal gaps
  ctx.fillStyle = pal.grassDark;
  ctx.fillRect(0, horizonY, CANVAS_W, CANVAS_H - horizonY);
}

function drawSunsetCoastHorizon(ctx, horizonY, skyShift, pal, t) {
  // Distant purple mountain range
  const offsetFar = ((skyShift * 95) % 640 + 640) % 640;
  ctx.fillStyle = pal.farMountain;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  for (let x = -640; x <= CANVAS_W + 640; x += 640) {
    const bx = x - offsetFar;
    ctx.lineTo(bx + 90, horizonY - 62);
    ctx.lineTo(bx + 190, horizonY - 34);
    ctx.lineTo(bx + 320, horizonY - 88);
    ctx.lineTo(bx + 440, horizonY - 40);
    ctx.lineTo(bx + 560, horizonY - 70);
    ctx.lineTo(bx + 640, horizonY - 22);
  }
  ctx.lineTo(CANVAS_W, horizonY);
  ctx.closePath();
  ctx.fill();

  // Closer warm silhouette hills
  const offsetNear = ((skyShift * 165) % 520 + 520) % 520;
  ctx.fillStyle = pal.nearMountain;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  for (let x = -520; x <= CANVAS_W + 520; x += 520) {
    const bx = x - offsetNear;
    ctx.lineTo(bx + 70, horizonY - 38);
    ctx.lineTo(bx + 170, horizonY - 16);
    ctx.lineTo(bx + 290, horizonY - 48);
    ctx.lineTo(bx + 410, horizonY - 20);
    ctx.lineTo(bx + 520, horizonY - 34);
  }
  ctx.lineTo(CANVAS_W, horizonY);
  ctx.closePath();
  ctx.fill();

  // Shimmering Ocean Strip right at the horizon
  const waterH = 18;
  ctx.fillStyle = pal.waterColor;
  ctx.fillRect(0, horizonY - waterH + 4, CANVAS_W, waterH);
  ctx.fillStyle = 'rgba(255, 207, 134, 0.55)';
  for (let i = 0; i < 24; i++) {
    const wx = ((i * 78 + Math.sin(t * 2 + i) * 14 - skyShift * 120) % CANVAS_W + CANVAS_W) % CANVAS_W;
    const wy = horizonY - waterH + 7 + (i % 3) * 4;
    ctx.fillRect(wx, wy, 28 + (i % 3) * 16, 2);
  }
}

function drawNeonSkyline(ctx, horizonY, skyShift, t) {
  // Back city layer
  const farSpan = 800;
  const offFar = ((skyShift * 110) % farSpan + farSpan) % farSpan;
  const farBuildings = [
    [10, 56, 94], [74, 48, 132], [130, 62, 82], [202, 54, 152],
    [266, 70, 108], [344, 46, 128], [400, 66, 90], [474, 58, 162],
    [542, 60, 110], [612, 52, 138], [674, 68, 96], [748, 44, 120],
  ];

  for (let rep = -1; rep <= 2; rep++) {
    for (const [bx, bw, bh] of farBuildings) {
      const x = rep * farSpan + bx - offFar;
      if (x + bw < -10 || x > CANVAS_W + 10) continue;
      ctx.fillStyle = '#141236';
      ctx.fillRect(x, horizonY - bh, bw, bh + 4);
      // Glowing roof trim
      ctx.fillStyle = bh > 130 ? '#22d3ee' : '#ec4899';
      ctx.fillRect(x, horizonY - bh, bw, 2.5);
    }
  }

  // Front detailed cyberpunk skyline with lit windows
  const nearSpan = 720;
  const offNear = ((skyShift * 190) % nearSpan + nearSpan) % nearSpan;
  const nearBuildings = [
    [0, 64, 78, '#22d3ee'], [72, 54, 112, '#f472b6'], [134, 76, 66, '#facc15'],
    [220, 58, 122, '#38bdf8'], [288, 68, 86, '#c084fc'], [366, 62, 104, '#22d3ee'],
    [438, 74, 72, '#fb7185'], [522, 56, 116, '#facc15'], [588, 66, 92, '#38bdf8'],
    [662, 52, 80, '#f472b6'],
  ];

  for (let rep = -1; rep <= 2; rep++) {
    for (let idx = 0; idx < nearBuildings.length; idx++) {
      const [bx, bw, bh, accent] = nearBuildings[idx];
      const x = rep * nearSpan + bx - offNear;
      if (x + bw < -10 || x > CANVAS_W + 10) continue;
      ctx.fillStyle = '#1c1642';
      ctx.fillRect(x, horizonY - bh, bw, bh + 4);
      ctx.fillStyle = accent;
      ctx.fillRect(x, horizonY - bh, bw, 3);
      // Lit window grid
      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.45 + 0.15 * Math.sin(t * 2 + idx);
      for (let wy = horizonY - bh + 12; wy < horizonY - 8; wy += 12) {
        for (let wx = x + 8; wx < x + bw - 10; wx += 12) {
          if (((wx + wy + idx) | 0) % 3 !== 0) {
            ctx.fillRect(wx, wy, 6, 5);
          }
        }
      }
      ctx.globalAlpha = 1;
    }
  }
}

function drawAlpinePeaks(ctx, horizonY, skyShift, pal) {
  const span = 760;
  const offFar = ((skyShift * 95) % span + span) % span;
  const peaks = [
    [0, 126, 180], [160, 96, 150], [290, 148, 210], [470, 108, 165], [610, 134, 185],
  ];

  for (let rep = -1; rep <= 2; rep++) {
    for (const [px, ph, pw] of peaks) {
      const x = rep * span + px - offFar;
      if (x + pw < -20 || x > CANVAS_W + 20) continue;
      const apexX = x + pw * 0.5;
      const apexY = horizonY - ph;
      // Shaded side
      ctx.fillStyle = pal.farMountain;
      ctx.beginPath();
      ctx.moveTo(x, horizonY + 4);
      ctx.lineTo(apexX, apexY);
      ctx.lineTo(x + pw, horizonY + 4);
      ctx.closePath();
      ctx.fill();
      // Sunlit left face
      ctx.fillStyle = pal.nearMountain;
      ctx.beginPath();
      ctx.moveTo(x, horizonY + 4);
      ctx.lineTo(apexX, apexY);
      ctx.lineTo(apexX + pw * 0.08, horizonY + 4);
      ctx.closePath();
      ctx.fill();
      // Crisp snow cap
      ctx.fillStyle = '#f0f9ff';
      ctx.beginPath();
      ctx.moveTo(apexX, apexY);
      ctx.lineTo(apexX - pw * 0.18, apexY + ph * 0.34);
      ctx.lineTo(apexX - pw * 0.04, apexY + ph * 0.28);
      ctx.lineTo(apexX + pw * 0.05, apexY + ph * 0.36);
      ctx.lineTo(apexX + pw * 0.19, apexY + ph * 0.31);
      ctx.closePath();
      ctx.fill();
    }
  }
}

// Render the complete 3D road, props, item boxes, hazards, projectiles, karts, and particles
export function renderWorld(ctx, track, state, opts = {}) {
  const player = state.player;
  const karts = state.karts;
  const segCount = track.segCount;
  const trackLen = track.trackLength;

  // Dynamic camera positioning (pulled slightly back on starting grid so all 8 karts shine!)
  const camBackDist = opts.cameraBack ?? (state.mode === 'countdown' || state.shotMode === 'grid' ? 1420 : 880);
  const camHeight = opts.cameraHeight ?? (state.mode === 'countdown' || state.shotMode === 'grid' ? 1240 : CAMERA_HEIGHT);
  const camZ = ((player.z - camBackDist) % trackLen + trackLen) % trackLen;
  const baseSegment = track.getSegmentByZ(camZ);
  const baseIndex = baseSegment.index;
  const basePercent = (camZ % SEG_LEN) / SEG_LEN;

  const playerSegment = track.getSegmentByZ(player.z);
  const playerPercent = (player.z % SEG_LEN) / SEG_LEN;
  const playerY =
    playerSegment.p1.world.y + (playerSegment.p2.world.y - playerSegment.p1.world.y) * playerPercent;

  const camX = (opts.cameraX !== undefined ? opts.cameraX : player.x * 0.88) * ROAD_WIDTH;
  const camY = playerY + camHeight;

  // Compute dynamic horizon height from road slope
  const slope = (playerSegment.p2.world.y - playerSegment.p1.world.y) / SEG_LEN;
  const horizonY = Math.round(CANVAS_H * 0.48 - clamp(slope * 42, -55, 55));

  // Draw themed sky, sun/aurora, clouds & parallax skyline
  drawBackground(ctx, track, state, horizonY);

  // Dynamic FOV widening during turbo/star boost for intense speed rush!
  const boostRatio = (player.boostTimer > 0 || player.starTimer > 0) && !opts.drawPlayerInWorld
    ? clamp((player.speed - PHYSICS.maxSpeed * 0.8) / (PHYSICS.maxSpeed * 0.7), 0, 1)
    : 0;
  const effectiveCamDepth = CAMERA_DEPTH * (1 - boostRatio * 0.085);

  // Project road segments front-to-back & render road geometry
  let maxy = CANVAS_H;
  let x = 0;
  let dx = -(baseSegment.curve * basePercent);

  const visibleSegments = [];

  for (let n = 0; n < DRAW_DISTANCE; n++) {
    const seg = track.segments[(baseIndex + n) % segCount];
    const looped = seg.index < baseIndex;
    const zOffset = looped ? trackLen : 0;

    projectPoint(seg.p1, camX - x, camY, camZ - zOffset, CANVAS_W, CANVAS_H, ROAD_WIDTH, effectiveCamDepth);
    projectPoint(seg.p2, camX - x - dx, camY, camZ - zOffset, CANVAS_W, CANVAS_H, ROAD_WIDTH, effectiveCamDepth);

    x += dx;
    dx += seg.curve;

    seg.clip = maxy;
    visibleSegments.push(seg);

    if (
      seg.p1.camera.z <= effectiveCamDepth ||
      seg.p2.screen.y >= seg.p1.screen.y ||
      seg.p2.screen.y >= maxy
    ) {
      continue;
    }

    drawRoadSegment(ctx, seg, track, state.animTime);
    maxy = seg.p2.screen.y;
  }

  // Bucket dynamic entities into visible segments for accurate back-to-front painter's sorting
  const segEntities = new Map();
  const pushEntity = (segIdx, item) => {
    let arr = segEntities.get(segIdx);
    if (!arr) {
      arr = [];
      segEntities.set(segIdx, arr);
    }
    arr.push(item);
  };

  // Item Boxes
  for (const box of track.itemBoxes) {
    if (!box.active) continue;
    pushEntity(box.segIndex, { kind: 'itemBox', data: box, zFrac: 0.5 });
  }
  // Oil Slicks
  for (const oil of state.oilSlicks) {
    const idx = Math.floor(oil.z / SEG_LEN) % segCount;
    pushEntity(idx, { kind: 'oil', data: oil, zFrac: (oil.z % SEG_LEN) / SEG_LEN });
  }
  // Bubble Blast Projectiles
  for (const proj of state.projectiles) {
    const idx = Math.floor(proj.z / SEG_LEN) % segCount;
    pushEntity(idx, { kind: 'projectile', data: proj, zFrac: (proj.z % SEG_LEN) / SEG_LEN });
  }
  // Karts (all AI karts, plus player kart when camera is pulled back or during grid/title showcase!)
  const drawPlayerInWorld = Boolean(opts.drawPlayerInWorld);
  for (const kart of karts) {
    if (kart.isPlayer && !drawPlayerInWorld) continue;
    const idx = Math.floor(kart.z / SEG_LEN) % segCount;
    pushEntity(idx, { kind: 'kart', data: kart, zFrac: (kart.z % SEG_LEN) / SEG_LEN });
  }
  // 3D World Particles
  for (const pt of state.particles) {
    if (pt.screenSpace) continue;
    const idx = Math.floor(((pt.z % trackLen) + trackLen) % trackLen / SEG_LEN) % segCount;
    pushEntity(idx, { kind: 'particle', data: pt, zFrac: (pt.z % SEG_LEN) / SEG_LEN });
  }

  // Back-to-front pass: props, hazards, oil, item boxes, projectiles, karts
  for (let n = visibleSegments.length - 1; n >= 0; n--) {
    const seg = visibleSegments[n];
    const p1 = seg.p1.screen;
    const p2 = seg.p2.screen;
    if (!p1.scale || p1.scale <= 0 || seg.p1.camera.z <= CAMERA_DEPTH) continue;

    const clipY = seg.clip;
    const scale = p1.scale;
    const roadW = p1.w;
    const roadX = p1.x;
    const roadY = p1.y;

    // Static props
    for (const prop of seg.props) {
      drawProp(ctx, prop, roadX, roadY, roadW, scale, clipY, track, state);
    }

    // Collidable hazards
    for (const haz of seg.hazards) {
      const hx = roadX + haz.x * roadW;
      drawHazard(ctx, haz, hx, roadY, scale, clipY);
    }

    // Dynamic entities on this segment
    const entities = segEntities.get(seg.index);
    if (entities) {
      // Draw far-to-near within segment
      entities.sort((a, b) => b.zFrac - a.zFrac);
      for (const ent of entities) {
        const t = ent.zFrac;
        const ex = p1.x + (p2.x - p1.x) * t;
        const ey = p1.y + (p2.y - p1.y) * t;
        const ew = p1.w + (p2.w - p1.w) * t;
        const es = p1.scale + (p2.scale - p1.scale) * t;

        if (ent.kind === 'oil') {
          drawOilSlick(ctx, ex + ent.data.x * ew, ey, Math.min(58, ew * 0.145), clipY, state.animTime);
        } else if (ent.kind === 'itemBox') {
          drawItemBox(ctx, ex + ent.data.x * ew, ey, es, clipY, ent.data.bobPhase, state.animTime);
        } else if (ent.kind === 'projectile') {
          drawBubbleProjectile(ctx, ex + ent.data.x * ew, ey, es, clipY, ent.data.pulse);
        } else if (ent.kind === 'kart') {
          const k = ent.data;
          const kx = ex + k.x * ew;
          const ky = ey - k.hopY * es * 280;
          const kartScale = es * 3050;
          if (kartScale > 0.06 && kartScale < 4.8 && ey <= clipY + 45) {
            drawKart(ctx, k, kx, ky, kartScale, clipY, state.animTime, !k.isPlayer && kartScale > 0.20);
          }
        } else if (ent.kind === 'particle') {
          const pt = ent.data;
          const px = ex + pt.x * ew;
          const py = ey - pt.y * es * 240;
          if (py <= clipY) {
            const pr = Math.max(1.5, pt.size * es * 1800);
            ctx.save();
            ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
            ctx.fillStyle = pt.color;
            ctx.beginPath();
            ctx.arc(px, py, pr, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }
    }
  }

  // Foreground Player Kart (when not rendered inside world grid pass)
  if (!drawPlayerInWorld && !opts.hidePlayer) {
    const bounce = Math.sin(state.animTime * 28) * (player.offroad ? 4.5 : 1.1) * clamp(player.speed / PHYSICS.maxSpeed, 0, 1);
    const px = CANVAS_W * 0.5 + player.visualTilt * 28;
    const py = CANVAS_H - 92 - player.hopY * 0.26 + bounce;
    drawKart(ctx, player, px, py, 1.56, CANVAS_H + 50, state.animTime, false);
  }

  // Screen-space drift/spark/smoke particles around player kart
  drawScreenParticles(ctx, state.particles);

  // Speed lines when boosting fast!
  if (state.mode === 'racing' && (player.boostTimer > 0 || player.starTimer > 0 || player.speed > PHYSICS.maxSpeed * 1.12)) {
    drawSpeedLines(ctx, state.animTime, player.starTimer > 0);
  }

  // Lightning flash overlay
  if (state.lightningFlash > 0) {
    ctx.fillStyle = `rgba(254, 249, 195, ${(state.lightningFlash * 0.55).toFixed(3)})`;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }

  // Celebratory finish confetti
  if (state.confetti && state.confetti.length > 0) {
    drawConfetti(ctx, state.confetti);
  }
}

function drawShortcutRamp(ctx, x1, y1, w1, x2, y2, w2, seg, animTime) {
  const sr = seg.shortcutRamp;
  const pulse = (Math.floor(animTime * 16) + seg.index) % 3;
  // Bright emerald/gold textured cut-through deck
  const baseCol = sr.isEntry || sr.isExit
    ? '#facc15'
    : pulse === 0 ? '#10b981' : pulse === 1 ? '#06b6d4' : '#34d399';
  drawPoly(
    ctx,
    x1 + w1 * sr.xMin, y1,
    x1 + w1 * sr.xMax, y1,
    x2 + w2 * sr.xMax, y2,
    x2 + w2 * sr.xMin, y2,
    baseCol,
  );
  // Crisp neon-gold border rails along shortcut edges
  const rail = 0.045;
  drawPoly(
    ctx,
    x1 + w1 * sr.xMin, y1,
    x1 + w1 * (sr.xMin + rail), y1,
    x2 + w2 * (sr.xMin + rail), y2,
    x2 + w2 * sr.xMin, y2,
    '#fef08a',
  );
  drawPoly(
    ctx,
    x1 + w1 * (sr.xMax - rail), y1,
    x1 + w1 * sr.xMax, y1,
    x2 + w2 * sr.xMax, y2,
    x2 + w2 * (sr.xMax - rail), y2,
    '#fef08a',
  );
  // Animated forward speed chevron inside shortcut
  const mid = sr.xCenter;
  const hw = (sr.xMax - sr.xMin) * 0.28;
  drawPoly(
    ctx,
    x1 + w1 * (mid - hw), y1,
    x1 + w1 * (mid + hw), y1,
    x2 + w2 * mid, y2,
    x2 + w2 * mid, y2,
    pulse === 0 ? '#ffffff' : '#fef08a',
  );
}

function drawRoadSegment(ctx, seg, track, animTime) {
  const p1 = seg.p1.screen;
  const p2 = seg.p2.screen;
  const x1 = p1.x;
  const y1 = p1.y + 1;
  const w1 = p1.w;
  const x2 = p2.x;
  const y2 = p2.y;
  const w2 = p2.w;
  const pal = track.palette;

  // 1. Outer landscape strip (grass / snow / cyber plaza)
  ctx.fillStyle = seg.color.grass;
  ctx.fillRect(0, y2 - 0.5, CANVAS_W, y1 - y2 + 2.5);

  // Subtle synthwave horizon gridlines on Neon Metro so ground reads cleanly (never an empty dark void)
  if (pal.gridLine && seg.index % 3 === 0) {
    ctx.fillStyle = pal.gridLine;
    ctx.fillRect(0, y2, CANVAS_W, Math.max(1, (y1 - y2) * 0.22));
  }

  // Overlap road/curb/verge quads slightly vertically so zero 1px subpixel grass seams ever peek through
  const ry1 = y1 + 1.5;
  const ry2 = y2 - 0.5;

  // 2. Structured roadside verge / shoulder apron (sand beach / cyber deck / ice bank)
  const v1 = w1 * 1.56;
  const v2 = w2 * 1.56;
  drawQuad(ctx, x1, ry1, v1, x2, ry2, v2, seg.color.verge || seg.color.grass);

  // 3. Bold high-contrast rumble curbs with crisp outer edge shadow
  const r1 = w1 * 0.19;
  const r2 = w2 * 0.19;
  const rim1 = w1 * 0.025;
  const rim2 = w2 * 0.025;
  drawPoly(ctx, x1 - w1 - r1 - rim1, ry1, x1 - w1 - r1, ry1, x2 - w2 - r2, ry2, x2 - w2 - r2 - rim2, ry2, 'rgba(15, 23, 42, 0.55)');
  drawPoly(ctx, x1 + w1 + r1, ry1, x1 + w1 + r1 + rim1, ry1, x2 + w2 + r2 + rim2, ry2, x2 + w2 + r2, ry2, 'rgba(15, 23, 42, 0.55)');
  drawPoly(ctx, x1 - w1 - r1, ry1, x1 - w1, ry1, x2 - w2, ry2, x2 - w2 - r2, ry2, seg.color.curb);
  drawPoly(ctx, x1 + w1, ry1, x1 + w1 + r1, ry1, x2 + w2 + r2, ry2, x2 + w2, ry2, seg.color.curb);

  // 4. Wide Main Asphalt Surface + subtle center racing groove for texture depth
  drawQuad(ctx, x1, ry1, w1, x2, ry2, w2, seg.color.road);
  drawQuad(ctx, x1, ry1, w1 * 0.56, x2, ry2, w2 * 0.56, 'rgba(255, 255, 255, 0.032)');

  // 5. Crisp bright road edge sidelines
  const e1 = w1 * 0.026;
  const e2 = w2 * 0.026;
  drawPoly(ctx, x1 - w1 + e1 * 0.6, ry1, x1 - w1 + e1 * 2.1, ry1, x2 - w2 + e2 * 2.1, ry2, x2 - w2 + e2 * 0.6, ry2, 'rgba(255,255,255,0.78)');
  drawPoly(ctx, x1 + w1 - e1 * 2.1, ry1, x1 + w1 - e1 * 0.6, ry1, x2 + w2 - e2 * 0.6, ry2, x2 + w2 - e2 * 2.1, ry2, 'rgba(255,255,255,0.78)');

  // 6. Dashed lane dividers
  if (seg.color.lane) {
    const lw1 = Math.max(1.2, w1 * 0.017);
    const lw2 = Math.max(1.2, w2 * 0.017);
    for (const laneFrac of [-0.33, 0.33]) {
      drawQuad(ctx, x1 + w1 * laneFrac, ry1, lw1, x2 + w2 * laneFrac, ry2, lw2, seg.color.lane);
    }
  }

  // 7. Discoverable Inside-Apex Shortcut Ramp
  if (seg.shortcutRamp) {
    drawShortcutRamp(ctx, x1, ry1, w1, x2, ry2, w2, seg, animTime);
  }

  // 8. Painted Starting Grid Brackets on grid zone
  if (seg.isGridZone) {
    const relFromStart = track.segCount - seg.index;
    const isLeftBox = relFromStart === 4 || relFromStart === 7 || relFromStart === 11 || relFromStart === 14;
    const isRightBox = relFromStart === 5 || relFromStart === 8 || relFromStart === 12 || relFromStart === 15;
    if (isLeftBox || isRightBox) {
      const gx = isLeftBox ? -0.36 : 0.36;
      const bw1 = w1 * 0.25;
      const bw2 = w2 * 0.25;
      drawQuad(ctx, x1 + w1 * gx, ry1, bw1, x2 + w2 * gx, ry2, bw2, 'rgba(255, 255, 255, 0.88)');
    }
  }

  // 9. Checkered Start / Finish Line
  if (seg.isStartFinish) {
    const squares = 12;
    const rowParity = seg.index % 2;
    for (let s = 0; s < squares; s++) {
      const fA = -1 + (s * 2) / squares;
      const fB = -1 + ((s + 1) * 2) / squares;
      const isWhite = (s + rowParity) % 2 === 0;
      drawPoly(
        ctx,
        x1 + w1 * fA, ry1,
        x1 + w1 * fB, ry1,
        x2 + w2 * fB, ry2,
        x2 + w2 * fA, ry2,
        isWhite ? '#f8fafc' : '#0f172a',
      );
    }
  }

  // 10. Animated Neon Boost Pad chevrons
  if (seg.boostPad) {
    const bp = seg.boostPad;
    const pulse = (Math.floor(animTime * 14) + seg.index) % 3;
    const col = pulse === 0 ? '#fde047' : pulse === 1 ? '#22d3ee' : '#38bdf8';
    drawPoly(
      ctx,
      x1 + w1 * bp.xMin, ry1,
      x1 + w1 * bp.xMax, ry1,
      x2 + w2 * bp.xMax, ry2,
      x2 + w2 * bp.xMin, ry2,
      col,
    );
    const mid = bp.xCenter;
    const hw = (bp.xMax - bp.xMin) * 0.30;
    drawPoly(
      ctx,
      x1 + w1 * (mid - hw), ry1,
      x1 + w1 * (mid + hw), ry1,
      x2 + w2 * mid, ry2,
      x2 + w2 * mid, ry2,
      '#ffffff',
    );
  }
}

function drawProp(ctx, prop, roadX, roadY, roadW, scale, clipY, track, state) {
  const px = roadX + prop.x * roadW;
  const s = scale * 2550 * (prop.scale || 1);
  if (s < 0.045 || s > 6.5) return;

  ctx.save();
  // Clip cleanly at hill crest!
  ctx.beginPath();
  ctx.rect(0, 0, CANVAS_W, clipY);
  ctx.clip();

  const pal = track.palette;

  if (prop.type === 'gantry') {
    const spanW = roadW * 2.38;
    const pillarW = Math.max(8, roadW * 0.13);
    const archH = roadW * 1.05;
    const topY = roadY - archH;
    const bannerH = Math.max(14, roadW * 0.27);

    // Left & right steel truss pillars
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(roadX - spanW * 0.5, topY, pillarW, archH);
    ctx.fillRect(roadX + spanW * 0.5 - pillarW, topY, pillarW, archH);
    // Accent stripes on pillars
    ctx.fillStyle = pal.gantryPrimary;
    ctx.fillRect(roadX - spanW * 0.5 + pillarW * 0.25, topY, pillarW * 0.3, archH);
    ctx.fillRect(roadX + spanW * 0.5 - pillarW * 0.55, topY, pillarW * 0.3, archH);

    // Overhead race banner box
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(roadX - spanW * 0.52, topY, spanW * 1.04, bannerH);
    ctx.fillStyle = pal.gantryPrimary;
    ctx.fillRect(roadX - spanW * 0.52, topY, spanW * 1.04, bannerH * 0.18);
    ctx.fillStyle = pal.gantryAccent;
    ctx.fillRect(roadX - spanW * 0.52, topY + bannerH * 0.84, spanW * 1.04, bannerH * 0.16);

    // Checkered endcaps
    const sq = Math.max(4, bannerH * 0.26);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#111827';
        ctx.fillRect(roadX - spanW * 0.49 + c * sq, topY + bannerH * 0.22 + r * sq, sq, sq);
        ctx.fillRect(roadX + spanW * 0.49 - (c + 1) * sq, topY + bannerH * 0.22 + r * sq, sq, sq);
      }
    }

    // Banner title
    if (bannerH > 16) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.round(bannerH * 0.48)}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TURBO TUMBLE KART GP', roadX, topY + bannerH * 0.52);
    }

    // Hanging 5-light F1/Kart Race Start Signal Pod!
    const podW = roadW * 0.72;
    const podH = Math.max(10, roadW * 0.14);
    const podY = topY + bannerH + 2;
    ctx.fillStyle = '#111827';
    ctx.fillRect(roadX - podW * 0.5, podY, podW, podH);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = Math.max(1, podH * 0.08);
    ctx.strokeRect(roadX - podW * 0.5, podY, podW, podH);

    const lightR = Math.max(2.5, podH * 0.31);
    const cdVal = state.countdownValue;
    for (let i = 0; i < 5; i++) {
      const lx = roadX - podW * 0.38 + (i * podW * 0.76) / 4;
      const ly = podY + podH * 0.5;
      let lightCol = '#334155';
      if (state.mode === 'countdown') {
        if (cdVal <= 0) lightCol = '#22c55e';
        else if (cdVal === 1 && i < 5) lightCol = '#ef4444';
        else if (cdVal === 2 && i < 3) lightCol = '#ef4444';
        else if (cdVal >= 3 && i < 1) lightCol = '#ef4444';
      } else {
        lightCol = '#22c55e';
      }
      ctx.fillStyle = lightCol;
      ctx.beginPath();
      ctx.arc(lx, ly, lightR, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (prop.type === 'grandstand') {
    const w = 185 * s;
    const h = 115 * s;
    const gx = px - w * 0.5;
    const gy = roadY - h;

    // Ground contact shadow + concrete plinth
    ctx.fillStyle = 'rgba(10, 14, 26, 0.36)';
    ctx.beginPath();
    ctx.ellipse(px, roadY + 2 * s, w * 0.56, 10 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#334155';
    ctx.fillRect(gx - w * 0.03, roadY - h * 0.08, w * 1.06, h * 0.08);

    // Back wall & roof canopy
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(gx, gy + h * 0.18, w, h * 0.76);
    ctx.fillStyle = pal.gantryPrimary;
    ctx.fillRect(gx - w * 0.04, gy, w * 1.08, h * 0.2);
    ctx.fillStyle = pal.gantryAccent;
    ctx.fillRect(gx - w * 0.04, gy + h * 0.16, w * 1.08, h * 0.05);

    // Bleacher tiers + colorful animated cheering crowd!
    const crowdColors = ['#facc15', '#38bdf8', '#f472b6', '#4ade80', '#fb923c', '#f8fafc'];
    const rows = 4;
    const cols = 10;
    for (let r = 0; r < rows; r++) {
      const ry = gy + h * (0.34 + r * 0.145);
      ctx.fillStyle = r % 2 === 0 ? '#334155' : '#475569';
      ctx.fillRect(gx + w * 0.04, ry, w * 0.92, h * 0.11);
      for (let c = 0; c < cols; c++) {
        const cx = gx + w * (0.09 + c * 0.09);
        const hop = Math.abs(Math.sin(state.animTime * 6 + r * 1.3 + c * 0.9)) * h * 0.05;
        ctx.fillStyle = crowdColors[(r * 3 + c) % crowdColors.length];
        ctx.beginPath();
        ctx.arc(cx, ry - hop, Math.max(1.4, w * 0.028), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (prop.type === 'neon_arch' || prop.type === 'banner_arch') {
    const spanW = roadW * 2.34;
    const archH = roadW * 0.96;
    const topY = roadY - archH;
    const colA = prop.type === 'neon_arch' ? '#00f5ff' : pal.gantryPrimary;
    const colB = prop.type === 'neon_arch' ? '#ff2ea6' : pal.gantryAccent;
    const footW = Math.max(6, roadW * 0.11);

    // Grounded concrete foot pads on both shoulders
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(roadX - spanW * 0.5 - footW * 0.5, roadY - footW * 0.6, footW, footW * 0.65);
    ctx.fillRect(roadX + spanW * 0.5 - footW * 0.5, roadY - footW * 0.6, footW, footW * 0.65);

    ctx.strokeStyle = colA;
    ctx.lineWidth = Math.max(2.5, roadW * 0.065);
    ctx.beginPath();
    ctx.moveTo(roadX - spanW * 0.5, roadY);
    ctx.lineTo(roadX - spanW * 0.44, topY + archH * 0.12);
    ctx.lineTo(roadX + spanW * 0.44, topY + archH * 0.12);
    ctx.lineTo(roadX + spanW * 0.5, roadY);
    ctx.stroke();

    ctx.strokeStyle = colB;
    ctx.lineWidth = Math.max(1.5, roadW * 0.028);
    ctx.beginPath();
    ctx.moveTo(roadX - spanW * 0.45, topY + archH * 0.22);
    ctx.lineTo(roadX + spanW * 0.45, topY + archH * 0.22);
    ctx.stroke();

    // Crisp sponsor header banner on non-neon arches
    if (prop.type === 'banner_arch' && roadW > 65) {
      const bh = Math.max(12, roadW * 0.16);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(roadX - spanW * 0.42, topY + archH * 0.06, spanW * 0.84, bh);
      ctx.strokeStyle = colB;
      ctx.lineWidth = Math.max(1.5, roadW * 0.018);
      ctx.strokeRect(roadX - spanW * 0.42, topY + archH * 0.06, spanW * 0.84, bh);
      if (bh > 13) {
        ctx.fillStyle = '#ffffff';
        ctx.font = `900 ${Math.round(bh * 0.56)}px "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(prop.text || 'TURBO GP', roadX, topY + archH * 0.06 + bh * 0.52);
      }
    }
  } else if (prop.type === 'palm') {
    const trunkH = 154 * s;
    const trunkW = 15 * s;
    const lean = (prop.x < 0 ? 1 : -1) * 18 * s;
    // Grounded shadow + sandy root mound
    ctx.fillStyle = 'rgba(10, 20, 15, 0.30)';
    ctx.beginPath();
    ctx.ellipse(px + lean * 0.3, roadY + 2 * s, 38 * s, 9 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#78350f';
    ctx.beginPath();
    ctx.ellipse(px, roadY, 13 * s, 5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // Trunk
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = trunkW;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px, roadY);
    ctx.quadraticCurveTo(px + lean * 0.4, roadY - trunkH * 0.55, px + lean, roadY - trunkH);
    ctx.stroke();
    // Fronds
    const topX = px + lean;
    const topY = roadY - trunkH;
    const angles = [-2.6, -2.0, -1.2, -0.5, 0.2, 0.7];
    for (let i = 0; i < angles.length; i++) {
      const a = angles[i];
      const len = (60 + (i % 2) * 15) * s;
      ctx.strokeStyle = i % 2 === 0 ? '#15803d' : '#22c55e';
      ctx.lineWidth = Math.max(2, 12 * s);
      ctx.beginPath();
      ctx.moveTo(topX, topY);
      ctx.quadraticCurveTo(
        topX + Math.cos(a) * len * 0.55,
        topY + Math.sin(a) * len * 0.55 - 12 * s,
        topX + Math.cos(a) * len,
        topY + Math.sin(a) * len + 18 * s,
      );
      ctx.stroke();
    }
  } else if (prop.type === 'pine') {
    const h = 158 * s;
    const w = 84 * s;
    // Ground shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.beginPath();
    ctx.ellipse(px, roadY + 2 * s, w * 0.46, 9 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // Trunk
    ctx.fillStyle = '#5c3a21';
    ctx.fillRect(px - w * 0.11, roadY - h * 0.22, w * 0.22, h * 0.22);
    // 3 frosted tiers
    for (let t = 0; t < 3; t++) {
      const ty = roadY - h * (0.2 + t * 0.24);
      const tw = w * (1 - t * 0.22);
      const th = h * 0.36;
      ctx.fillStyle = t === 0 ? '#0f4c3a' : t === 1 ? '#15604b' : '#1b7a5e';
      ctx.beginPath();
      ctx.moveTo(px, ty - th);
      ctx.lineTo(px - tw * 0.5, ty);
      ctx.lineTo(px + tw * 0.5, ty);
      ctx.closePath();
      ctx.fill();
      // Snow cap on tier tip
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.moveTo(px, ty - th);
      ctx.lineTo(px - tw * 0.22, ty - th * 0.52);
      ctx.lineTo(px + tw * 0.22, ty - th * 0.52);
      ctx.closePath();
      ctx.fill();
    }
  } else if (prop.type === 'tower' || prop.type === 'holo_pillar') {
    // Solid, grounded cyberpunk tower / light pylon with concrete plinth & ground shadow (zero floating fragments!)
    const isTower = prop.type === 'tower';
    const w = (isTower ? 92 : 48) * s;
    const h = (isTower ? 185 : 138) * s;
    const glowCol = prop.x < 0 ? '#00f5ff' : '#ff2ea6';

    // Grounded contact shadow & wide base plinth
    ctx.fillStyle = 'rgba(6, 8, 22, 0.55)';
    ctx.beginPath();
    ctx.ellipse(px, roadY + 3 * s, w * 0.72, 11 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(px - w * 0.58, roadY - h * 0.1, w * 1.16, h * 0.1);
    ctx.fillStyle = glowCol;
    ctx.fillRect(px - w * 0.58, roadY - h * 0.1, w * 1.16, Math.max(1.5, 3 * s));

    // Solid opaque building mass with subtle side shading
    ctx.fillStyle = '#171936';
    ctx.fillRect(px - w * 0.5, roadY - h, w, h * 0.92);
    ctx.fillStyle = '#252954';
    ctx.fillRect(px - w * 0.5, roadY - h, w * 0.32, h * 0.92);

    // Rooftop cap & spire
    ctx.fillStyle = glowCol;
    ctx.fillRect(px - w * 0.52, roadY - h, w * 1.04, Math.max(2, 5 * s));
    if (isTower) {
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(px - 2 * s, roadY - h - 22 * s, 4 * s, 22 * s);
      ctx.fillStyle = glowCol;
      ctx.beginPath();
      ctx.arc(px, roadY - h - 24 * s, Math.max(2, 5 * s), 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp recessed lit window bands
    ctx.fillStyle = glowCol;
    ctx.globalAlpha = 0.72;
    const rows = isTower ? 5 : 4;
    for (let row = 0; row < rows; row++) {
      const wy = roadY - h * (0.82 - row * 0.14);
      ctx.fillRect(px - w * 0.34, wy, w * 0.68, Math.max(1.5, h * 0.045));
    }
    ctx.globalAlpha = 1;
  } else if (prop.type === 'shortcut_sign') {
    // High-visibility 'SHORTCUT >>' directional signpost with twin grounded steel posts
    const w = 136 * s;
    const h = 58 * s;
    const lift = 36 * s;
    const dir = prop.side > 0 ? 1 : -1;

    ctx.fillStyle = 'rgba(10, 14, 26, 0.38)';
    ctx.beginPath();
    ctx.ellipse(px, roadY + 2 * s, w * 0.45, 8 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Twin grounded steel posts
    ctx.fillStyle = '#334155';
    ctx.fillRect(px - w * 0.34, roadY - lift, w * 0.09, lift);
    ctx.fillRect(px + w * 0.25, roadY - lift, w * 0.09, lift);

    // Sign backing board
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(px - w * 0.5, roadY - lift - h, w, h, 8 * s);
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = Math.max(2, 5 * s);
    ctx.stroke();

    // Glowing green/cyan header stripe
    ctx.fillStyle = '#10b981';
    ctx.fillRect(px - w * 0.46, roadY - lift - h * 0.9, w * 0.92, h * 0.2);

    if (h > 14) {
      ctx.fillStyle = '#facc15';
      ctx.font = `900 ${Math.round(h * 0.34)}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(dir > 0 ? 'SHORTCUT »' : '« SHORTCUT', px, roadY - lift - h * 0.42);
    }
  } else if (prop.type === 'billboard') {
    const w = 136 * s;
    const h = 64 * s;
    const lift = 34 * s;
    // Ground shadow
    ctx.fillStyle = 'rgba(10, 14, 26, 0.34)';
    ctx.beginPath();
    ctx.ellipse(px, roadY + 2 * s, w * 0.48, 8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // Support legs
    ctx.fillStyle = '#334155';
    ctx.fillRect(px - w * 0.36, roadY - lift, w * 0.09, lift);
    ctx.fillRect(px + w * 0.27, roadY - lift, w * 0.09, lift);
    // Board face
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(px - w * 0.5, roadY - lift - h, w, h);
    ctx.strokeStyle = prop.accent || '#38bdf8';
    ctx.lineWidth = Math.max(2, 5.5 * s);
    ctx.strokeRect(px - w * 0.5, roadY - lift - h, w, h);
    if (h > 14) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.round(h * 0.34)}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(prop.text || 'TURBO GP', px, roadY - lift - h * 0.5);
    }
  } else if (prop.type === 'chevron') {
    const w = 52 * s;
    const h = 48 * s;
    const lift = 22 * s;
    ctx.fillStyle = 'rgba(10, 14, 26, 0.34)';
    ctx.beginPath();
    ctx.ellipse(px, roadY + 2 * s, w * 0.44, 6 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // Twin grounded steel posts
    ctx.fillStyle = '#475569';
    ctx.fillRect(px - w * 0.32, roadY - lift, w * 0.12, lift);
    ctx.fillRect(px + w * 0.20, roadY - lift, w * 0.12, lift);
    ctx.fillStyle = track.config.theme === 'neon' ? '#0f172a' : '#facc15';
    ctx.fillRect(px - w * 0.5, roadY - lift - h, w, h);
    ctx.strokeStyle = track.config.theme === 'neon' ? '#00f5ff' : '#111827';
    ctx.lineWidth = Math.max(2, 4 * s);
    ctx.strokeRect(px - w * 0.5, roadY - lift - h, w, h);
    // Bold directional arrow chevron
    ctx.strokeStyle = track.config.theme === 'neon' ? '#00f5ff' : '#111827';
    ctx.lineWidth = Math.max(2.5, 6 * s);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const d = prop.dir || 1;
    ctx.moveTo(px - d * w * 0.18, roadY - lift - h * 0.78);
    ctx.lineTo(px + d * w * 0.22, roadY - lift - h * 0.5);
    ctx.lineTo(px - d * w * 0.18, roadY - lift - h * 0.22);
    ctx.stroke();
  } else if (prop.type === 'lamp') {
    const h = 118 * s;
    const arm = (prop.side < 0 ? 1 : -1) * 28 * s;
    // Base pedestal
    ctx.fillStyle = '#334155';
    ctx.fillRect(px - 6 * s, roadY - 12 * s, 12 * s, 12 * s);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = Math.max(1.8, 5.5 * s);
    ctx.beginPath();
    ctx.moveTo(px, roadY - 10 * s);
    ctx.lineTo(px, roadY - h);
    ctx.lineTo(px + arm, roadY - h + 6 * s);
    ctx.stroke();
    const bulbX = px + arm;
    const bulbY = roadY - h + 8 * s;
    ctx.fillStyle = track.config.theme === 'neon' ? '#00f5ff' : '#fef08a';
    ctx.beginPath();
    ctx.arc(bulbX, bulbY, Math.max(2.2, 7.5 * s), 0, Math.PI * 2);
    ctx.fill();
  } else if (prop.type === 'umbrella') {
    const h = 58 * s;
    const r = 42 * s;
    ctx.fillStyle = 'rgba(10, 14, 26, 0.28)';
    ctx.beginPath();
    ctx.ellipse(px, roadY + 2 * s, r * 0.72, 8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = Math.max(1.5, 4 * s);
    ctx.beginPath();
    ctx.moveTo(px, roadY);
    ctx.lineTo(px, roadY - h);
    ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(px, roadY - h + 6 * s, r, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px, roadY - h + 6 * s, r * 0.45, Math.PI, 0);
    ctx.fill();
  } else if (prop.type === 'bush' || prop.type === 'rock') {
    const r = 30 * s;
    ctx.fillStyle = 'rgba(10, 14, 26, 0.26)';
    ctx.beginPath();
    ctx.ellipse(px, roadY + 2 * s, r * 1.15, 7 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = prop.type === 'bush' ? '#15803d' : '#64748b';
    ctx.beginPath();
    ctx.arc(px, roadY - r * 0.6, r, 0, Math.PI * 2);
    ctx.arc(px - r * 0.6, roadY - r * 0.35, r * 0.72, 0, Math.PI * 2);
    ctx.arc(px + r * 0.6, roadY - r * 0.35, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
  } else if (prop.type === 'snowman') {
    const r = 22 * s;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
    ctx.beginPath();
    ctx.ellipse(px, roadY + 2 * s, r * 1.1, 6 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(px, roadY - r, r, 0, Math.PI * 2);
    ctx.arc(px, roadY - r * 2.4, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(px - r * 0.6, roadY - r * 1.9, r * 1.2, r * 0.25);
  } else if (prop.type === 'lighthouse') {
    const w = 48 * s;
    const h = 198 * s;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
    ctx.beginPath();
    ctx.ellipse(px, roadY + 2 * s, w * 0.75, 9 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(px - w * 0.5, roadY);
    ctx.lineTo(px - w * 0.28, roadY - h);
    ctx.lineTo(px + w * 0.28, roadY - h);
    ctx.lineTo(px + w * 0.5, roadY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(px - w * 0.42, roadY - h * 0.65, w * 0.84, h * 0.16);
    ctx.fillRect(px - w * 0.35, roadY - h * 0.32, w * 0.7, h * 0.16);
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(px, roadY - h - 8 * s, 14 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (prop.type === 'chalet') {
    const w = 142 * s;
    const h = 98 * s;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.beginPath();
    ctx.ellipse(px, roadY + 2 * s, w * 0.58, 9 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#78350f';
    ctx.fillRect(px - w * 0.45, roadY - h * 0.65, w * 0.9, h * 0.65);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(px, roadY - h);
    ctx.lineTo(px - w * 0.58, roadY - h * 0.58);
    ctx.lineTo(px + w * 0.58, roadY - h * 0.58);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.fillRect(px - w * 0.22, roadY - h * 0.45, w * 0.16, h * 0.18);
    ctx.fillRect(px + w * 0.08, roadY - h * 0.45, w * 0.16, h * 0.18);
  }

  ctx.restore();
}

function drawHazard(ctx, haz, x, y, scale, clipY) {
  const s = scale * 2550;
  if (s < 0.08 || y > clipY + 12) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, CANVAS_W, clipY);
  ctx.clip();

  if (haz.type === 'tires') {
    const w = 44 * s;
    const h = 15 * s;
    for (let i = 0; i < 3; i++) {
      const ty = y - h * (i + 1);
      ctx.fillStyle = i % 2 === 0 ? '#ef4444' : '#f8fafc';
      ctx.beginPath();
      ctx.roundRect(x - w * 0.5, ty, w, h * 0.95, 4 * s);
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = Math.max(1, 2 * s);
      ctx.stroke();
    }
  } else {
    // Bright orange safety cone
    const w = 28 * s;
    const h = 38 * s;
    ctx.fillStyle = '#f97316';
    ctx.fillRect(x - w * 0.55, y - h * 0.16, w * 1.1, h * 0.16);
    ctx.beginPath();
    ctx.moveTo(x, y - h);
    ctx.lineTo(x - w * 0.42, y - h * 0.14);
    ctx.lineTo(x + w * 0.42, y - h * 0.14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - w * 0.22, y - h * 0.58, w * 0.44, h * 0.14);
  }
  ctx.restore();
}

function drawOilSlick(ctx, x, y, radius, clipY, animTime) {
  if (radius < 4 || y > clipY) return;
  ctx.save();
  ctx.translate(x, y);
  // Dark shiny base puddle
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.ellipse(0, 0, radius, radius * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  // Iridescent rainbow sheen
  const hue = (animTime * 90) % 360;
  const sheen = ctx.createLinearGradient(-radius, 0, radius, 0);
  sheen.addColorStop(0, `hsla(${hue}, 90%, 60%, 0.55)`);
  sheen.addColorStop(0.5, `hsla(${(hue + 120) % 360}, 90%, 62%, 0.55)`);
  sheen.addColorStop(1, `hsla(${(hue + 240) % 360}, 90%, 60%, 0.55)`);
  ctx.fillStyle = sheen;
  ctx.beginPath();
  ctx.ellipse(-radius * 0.1, -radius * 0.03, radius * 0.72, radius * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawItemBox(ctx, x, y, scale, clipY, bobPhase, animTime) {
  const s = scale * 2850;
  if (s < 0.07 || y > clipY + 24) return;

  const size = 56 * s;
  const hover = (24 + Math.sin(bobPhase) * 9) * s;
  const cy = y - hover - size * 0.5;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, CANVAS_W, clipY);
  ctx.clip();

  // Ground shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
  ctx.beginPath();
  ctx.ellipse(x, y - 2 * s, size * 0.52, size * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bright radiant rainbow halo
  const hue = (animTime * 110 + bobPhase * 45) % 360;
  const halo = ctx.createRadialGradient(x, cy, size * 0.12, x, cy, size * 1.15);
  halo.addColorStop(0, `hsla(${hue}, 100%, 78%, 0.88)`);
  halo.addColorStop(0.5, `hsla(${(hue + 60) % 360}, 100%, 66%, 0.36)`);
  halo.addColorStop(1, `hsla(${hue}, 100%, 65%, 0)`);
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, cy, size * 1.15, 0, Math.PI * 2);
  ctx.fill();

  // Rotating faceted crystal cube
  ctx.translate(x, cy);
  ctx.rotate(Math.sin(bobPhase * 0.85) * 0.22);
  const grad = ctx.createLinearGradient(-size * 0.5, -size * 0.5, size * 0.5, size * 0.5);
  grad.addColorStop(0, `hsla(${hue}, 96%, 66%, 0.96)`);
  grad.addColorStop(0.5, `hsla(${(hue + 75) % 360}, 96%, 62%, 0.92)`);
  grad.addColorStop(1, `hsla(${(hue + 165) % 360}, 96%, 58%, 0.96)`);

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(-size * 0.5, -size * 0.5, size, size, size * 0.2);
  ctx.fill();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.8, 3.8 * s);
  ctx.stroke();

  // Gloss highlight triangle
  ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.beginPath();
  ctx.moveTo(-size * 0.42, -size * 0.42);
  ctx.lineTo(size * 0.34, -size * 0.42);
  ctx.lineTo(-size * 0.42, size * 0.26);
  ctx.closePath();
  ctx.fill();

  // Crisp '?' emblem
  if (size > 11) {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(1.8, 3.8 * s);
    ctx.font = `900 ${Math.round(size * 0.70)}px "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeText('?', 0, size * 0.04);
    ctx.fillText('?', 0, size * 0.04);
  }
  ctx.restore();
}

function drawBubbleProjectile(ctx, x, y, scale, clipY, pulse) {
  const s = scale * 2550;
  if (s < 0.08 || y > clipY + 15) return;
  const r = (24 + Math.sin(pulse) * 3.5) * s;
  const cy = y - r - 12 * s;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, CANVAS_W, clipY);
  ctx.clip();

  const grad = ctx.createRadialGradient(x - r * 0.3, cy - r * 0.3, r * 0.15, x, cy, r);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.35, '#7dd3fc');
  grad.addColorStop(0.75, '#0284c7');
  grad.addColorStop(1, '#38bdf8');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = Math.max(1.5, 3 * s);
  ctx.stroke();
  ctx.restore();
}

// Detailed multi-layered vector Kart artist (used for player, AI, and title showcase)
export function drawKart(ctx, kart, x, y, scale, clipY, animTime, showNameTag = false) {
  const shrinkMul = kart.lightningTimer > 0 ? 0.72 : 1.0;
  const s = scale * shrinkMul;
  const p = kart.profile;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, CANVAS_W, clipY);
  ctx.clip();

  // Blink gently during post-reset invulnerability
  if (kart.resetTimer > 0 && Math.floor(animTime * 16) % 2 === 0) {
    ctx.globalAlpha = 0.55;
  }

  // Grounded drop shadow (stronger so karts sit firmly on the track!)
  const shadowScale = clamp(1 - kart.hopY / 500, 0.52, 1.0);
  ctx.fillStyle = 'rgba(8, 12, 22, 0.54)';
  ctx.beginPath();
  ctx.ellipse(x, y + 6 * s, 58 * s * shadowScale, 17 * s * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(x, y);

  // Spin-out horizontal squash/rotation illusion (exact 1x 360° turn)
  const spinX = kart.spinTimer > 0 ? Math.cos(kart.spinAngle) : 1;
  const tilt = kart.visualTilt * 0.18;
  ctx.rotate(tilt);
  ctx.scale(spinX < 0 ? -Math.max(0.32, -spinX) : Math.max(0.32, spinX), 1);

  const steerPx = clamp(kart.visualTilt, -1, 1) * 9 * s;
  const starActive = kart.starTimer > 0;
  const bodyColor = starActive ? `hsl(${(animTime * 360) % 360}, 95%, 56%)` : p.body;
  const bodyDark = starActive ? `hsl(${(animTime * 360 + 40) % 360}, 85%, 38%)` : p.bodyDark;
  const outlineW = Math.max(1.2, 2.2 * s);

  // 1. Front tires (peeking from front corners, angled slightly by steer)
  ctx.fillStyle = p.wheel;
  ctx.beginPath();
  ctx.roundRect(-42 * s + steerPx * 0.6, -42 * s, 14 * s, 22 * s, 4 * s);
  ctx.roundRect(28 * s + steerPx * 0.6, -42 * s, 14 * s, 22 * s, 4 * s);
  ctx.fill();

  // 2. Main lower chassis deck & nose cowling
  ctx.fillStyle = bodyDark;
  ctx.beginPath();
  ctx.roundRect(-39 * s, -38 * s, 78 * s, 30 * s, 10 * s);
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = outlineW;
  ctx.stroke();

  // Sculpted upper body shell
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.moveTo(-34 * s, -12 * s);
  ctx.lineTo(-30 * s, -36 * s);
  ctx.quadraticCurveTo(0, -49 * s, 30 * s, -36 * s);
  ctx.lineTo(34 * s, -12 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = outlineW * 0.85;
  ctx.stroke();

  // Center racing stripe
  ctx.fillStyle = p.stripe;
  ctx.fillRect(-7 * s, -42 * s, 14 * s, 29 * s);

  // Metallic top highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0, -34 * s, 24 * s, 6 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // 3. Rear wide slick tires with animated tread ticks & metallic rims
  const wheelY = -26 * s;
  for (const side of [-1, 1]) {
    const wx = side < 0 ? -50 * s : 30 * s;
    ctx.fillStyle = p.wheel;
    ctx.beginPath();
    ctx.roundRect(wx, wheelY, 20 * s, 28 * s, 5 * s);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = outlineW * 0.8;
    ctx.stroke();
    // Tread motion bars
    const treadOff = ((kart.wheelSpin * 16) % 8 + 8) % 8;
    ctx.fillStyle = '#334155';
    for (let t = 0; t < 3; t++) {
      const ty = wheelY + 3 * s + ((t * 8 + treadOff) % 22) * s;
      ctx.fillRect(wx + 3 * s, ty, 14 * s, 2.5 * s);
    }
    // Outer metallic rim strip
    ctx.fillStyle = p.rim;
    ctx.fillRect(side < 0 ? wx + 2 * s : wx + 15 * s, wheelY + 5 * s, 3.2 * s, 18 * s);
  }

  // 4. Twin chrome exhaust pipes + dynamic Boost Flames!
  for (const ex of [-17 * s, 17 * s]) {
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.roundRect(ex - 4.8 * s, -22 * s, 9.6 * s, 14 * s, 2.5 * s);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = Math.max(1, 1.4 * s);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(ex, -11 * s, 3.4 * s, 0, Math.PI * 2);
    ctx.fill();

    if (kart.boostTimer > 0 || starActive) {
      const flameLen = (28 + Math.sin(animTime * 52 + ex) * 10) * s;
      const outerCol = starActive
        ? `hsl(${(animTime * 420) % 360}, 100%, 60%)`
        : kart.boostPower > 1.35
          ? '#38bdf8'
          : '#ff6b35';
      // Soft turbo exhaust glow
      ctx.fillStyle = starActive ? 'rgba(236, 72, 153, 0.35)' : 'rgba(251, 146, 60, 0.38)';
      ctx.beginPath();
      ctx.ellipse(ex, -6 * s + flameLen * 0.38, 10 * s, flameLen * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = outerCol;
      ctx.beginPath();
      ctx.moveTo(ex - 6.5 * s, -10 * s);
      ctx.lineTo(ex, -10 * s + flameLen);
      ctx.lineTo(ex + 6.5 * s, -10 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.moveTo(ex - 3.2 * s, -10 * s);
      ctx.lineTo(ex, -10 * s + flameLen * 0.66);
      ctx.lineTo(ex + 3.2 * s, -10 * s);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 5. Driver torso, shoulders & sleek Aerodynamic Racing Helmet
  const driverX = steerPx * 1.15;
  ctx.fillStyle = p.suit;
  ctx.beginPath();
  ctx.roundRect(driverX - 18 * s, -54 * s, 36 * s, 20 * s, 8 * s);
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = outlineW * 0.8;
  ctx.stroke();

  // Seat backrest
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.roundRect(driverX - 13 * s, -48 * s, 26 * s, 14 * s, 5 * s);
  ctx.fill();

  // Sleek Helmet Dome (no cross artifact — clean racing shell + curved back-side visor!)
  const helmY = -64 * s;
  ctx.fillStyle = p.helmet;
  ctx.beginPath();
  ctx.arc(driverX, helmY, 16.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = outlineW;
  ctx.stroke();

  // Sporty center crown crest (upper half only)
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.roundRect(driverX - 4 * s, helmY - 16 * s, 8 * s, 11 * s, 3 * s);
  ctx.fill();

  // Rear-angled sleek helmet band / wraparound visor accent
  ctx.fillStyle = p.visor;
  ctx.beginPath();
  ctx.roundRect(driverX - 14.5 * s + steerPx * 0.25, helmY - 4 * s, 29 * s, 8.5 * s, 4 * s);
  ctx.fill();
  // Tinted visor gloss strip
  ctx.fillStyle = p.rim;
  ctx.fillRect(driverX - 11 * s + steerPx * 0.25, helmY - 2 * s, 22 * s, 2.2 * s);

  // Glossy specular highlight on top-left of helmet
  ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
  ctx.beginPath();
  ctx.ellipse(driverX - 6 * s, helmY - 9 * s, 5.2 * s, 2.6 * s, -0.35, 0, Math.PI * 2);
  ctx.fill();

  // 6. Raised Rear Spoiler Wing + Racing Number Plate
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-23 * s, -43 * s, 4.5 * s, 15 * s);
  ctx.fillRect(18.5 * s, -43 * s, 4.5 * s, 15 * s);
  // Wing blade
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.roundRect(-38 * s, -48 * s, 76 * s, 11 * s, 3.5 * s);
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = outlineW * 0.85;
  ctx.stroke();
  ctx.fillStyle = p.stripe;
  ctx.fillRect(-38 * s, -48 * s, 6.5 * s, 11 * s);
  ctx.fillRect(31.5 * s, -48 * s, 6.5 * s, 11 * s);

  // Number plate on rear bumper
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(-12 * s, -24 * s, 24 * s, 13.5 * s, 3 * s);
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = Math.max(1, 1.4 * s);
  ctx.stroke();
  if (s > 0.35) {
    ctx.fillStyle = '#0f172a';
    ctx.font = `900 ${Math.round(9.8 * s)}px "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.number, 0, -17 * s);
  }

  // 7. Vivid 3-Tier Drift Sparks right at the rear wheels!
  if (kart.drifting && kart.speed > 4200) {
    const tierInfo = kart.driftTier > 0 ? DRIFT_TIERS[kart.driftTier - 1] : { color: '#e2e8f0', glow: '#ffffff' };
    for (const side of [-1, 1]) {
      const sx = side * 41 * s;
      const sy = -1 * s;
      // Glowing tire spark core
      const coreR = (9 + kart.driftTier * 5) * s;
      const coreGrad = ctx.createRadialGradient(sx, sy, 1 * s, sx, sy, coreR);
      coreGrad.addColorStop(0, '#ffffff');
      coreGrad.addColorStop(0.45, tierInfo.glow);
      coreGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(sx, sy, coreR, 0, Math.PI * 2);
      ctx.fill();

      for (let k = 0; k < 5; k++) {
        const ang = (side * 0.55 + (k - 2) * 0.32) + Math.sin(animTime * 44 + k) * 0.16;
        const len = (17 + kart.driftTier * 11 + (k % 2) * 9) * s;
        ctx.strokeStyle = k % 2 === 0 ? tierInfo.color : tierInfo.glow;
        ctx.lineWidth = Math.max(1.8, (2.6 + kart.driftTier * 1.1) * s);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + Math.sin(ang) * len * 1.45, sy - Math.cos(ang) * len * 0.72);
        ctx.stroke();
      }
    }
  }

  // 8. Bubble Shield Translucent Dome
  if (kart.shieldTimer > 0) {
    const shieldR = 60 * s;
    const shieldGrad = ctx.createRadialGradient(-16 * s, -48 * s, 8 * s, 0, -34 * s, shieldR);
    shieldGrad.addColorStop(0, 'rgba(255, 255, 255, 0.32)');
    shieldGrad.addColorStop(0.65, 'rgba(45, 212, 191, 0.16)');
    shieldGrad.addColorStop(1, 'rgba(45, 212, 191, 0.56)');
    ctx.fillStyle = shieldGrad;
    ctx.beginPath();
    ctx.arc(0, -34 * s, shieldR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5eead4';
    ctx.lineWidth = Math.max(1.5, 2.8 * s);
    ctx.stroke();
  }

  // 9. Rainbow Turbo Aura Ring
  if (starActive) {
    ctx.strokeStyle = `hsla(${(animTime * 480) % 360}, 100%, 68%, 0.85)`;
    ctx.lineWidth = Math.max(2, 4 * s);
    ctx.beginPath();
    ctx.arc(0, -34 * s, 64 * s, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 10. Spin-Out Dizzy Stars
  if (kart.spinTimer > 0) {
    for (let i = 0; i < 3; i++) {
      const a = animTime * 8 + (i * Math.PI * 2) / 3;
      const dx = Math.cos(a) * 26 * s;
      const dy = -88 * s + Math.sin(a) * 7 * s;
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(dx, dy, 4.5 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 11. Lightning Crackle when shrunk
  if (kart.lightningTimer > 0) {
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = Math.max(1.5, 2.5 * s);
    ctx.beginPath();
    ctx.moveTo(-20 * s, -82 * s);
    ctx.lineTo(-4 * s, -62 * s);
    ctx.lineTo(12 * s, -72 * s);
    ctx.lineTo(24 * s, -48 * s);
    ctx.stroke();
  }

  ctx.restore();

  // Crisp floating rival name pill above AI karts (color dot + readable name)
  if (showNameTag && y - 92 * s > 18 && y <= clipY) {
    const tagW = Math.max(66, 74 * Math.min(1.12, s));
    const tagH = 20;
    const tx = x - tagW * 0.5;
    const ty = y - 98 * s - tagH;
    ctx.save();
    ctx.fillStyle = 'rgba(11, 15, 28, 0.84)';
    ctx.beginPath();
    ctx.roundRect(tx, ty, tagW, tagH, 10);
    ctx.fill();
    ctx.strokeStyle = p.body;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = p.body;
    ctx.beginPath();
    ctx.arc(tx + 11, ty + tagH * 0.5, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 11.5px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.name, x + 5, ty + tagH * 0.5 + 0.5);
    ctx.restore();
  }
}

function drawScreenParticles(ctx, particles) {
  for (const pt of particles) {
    if (!pt.screenSpace) continue;
    const alpha = clamp(pt.life / pt.maxLife, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size * (0.5 + alpha * 0.6), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawSpeedLines(ctx, animTime, rainbow) {
  ctx.save();
  const cx = CANVAS_W * 0.5;
  const cy = CANVAS_H * 0.46;
  const count = 30;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.sin(animTime * 4 + i) * 0.035;
    const inner = 360 + ((animTime * 980 + i * 73) % 175);
    const outer = inner + 195;
    ctx.strokeStyle = rainbow
      ? `hsla(${(i * 18 + animTime * 320) % 360}, 100%, 72%, 0.58)`
      : 'rgba(224, 242, 254, 0.44)';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner * 0.62);
    ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer * 0.62);
    ctx.stroke();
  }
  ctx.restore();
}

function drawConfetti(ctx, confetti) {
  ctx.save();
  for (const c of confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.w * 0.5, -c.h * 0.5, c.w, c.h);
    ctx.restore();
  }
  ctx.restore();
}
