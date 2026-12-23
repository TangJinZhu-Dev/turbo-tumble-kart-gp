// Turbo Tumble Kart GP — Main entry point, game loop, input handler,
// deterministic ?shot= staging, window.__kart API, and fast ?autotest=1 suite.

import { computeAiInput, computeAutopilotInput } from './ai.js';
import { AudioEngine } from './audio.js';
import {
  CANVAS_H,
  CANVAS_W,
  clamp,
  createRng,
  PHYSICS,
  SEG_LEN,
  TOTAL_LAPS,
  TRACKS,
} from './constants.js';
import { updateItemBoxes, updateWorldItems, useKartItem } from './items.js';
import {
  createKarts,
  resolveKartCollisions,
  resetKartToTrack,
  stepKartPhysics,
  triggerBoost,
  updateRankings,
} from './kart.js';
import { renderWorld } from './render.js';
import { createTrack } from './track.js';
import {
  drawControlsModal,
  drawFinishScreen,
  drawPauseModal,
  drawRaceHUD,
  drawTitleScreen,
  drawTrackSelectScreen,
} from './ui.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const shotParam = params.get('shot');
const autotestParam = params.get('autotest') === '1';
const seedParam = Math.max(1, parseInt(params.get('seed') || '1', 10) || 1);

const audio = new AudioEngine();

// Pre-build lightweight track preview splines for the Track Select screen
const previewTracks = TRACKS.map((_, idx) => createTrack(idx, seedParam));

const keys = new Set();
const touchPointers = new Map();
let mousePos = { x: -1, y: -1 };
let hoverId = null;
let hitRegions = [];

const state = {
  mode: 'title', // title | select | controls | countdown | racing | paused | finish
  shotMode: shotParam || null,
  seed: seedParam,
  selectedTrack: 0,
  track: null,
  karts: [],
  player: null,
  rng: createRng(seedParam),
  touchInput: { left: false, right: false, drift: false },

  // Timing & animation
  animTime: 0,
  raceTime: 0,
  countdownTimer: 3.4,
  countdownValue: 3,
  lastCountdownBeep: 4,
  earlyThrottleTime: 0,
  goWindowThrottle: false,
  bgOffset: 0,
  lightningFlash: 0,
  finishAnchorTime: 0,
  finalStandings: null,

  // Active world items & VFX
  oilSlicks: [],
  projectiles: [],
  particles: [],
  confetti: [],
  rearWarning: null,
  banner: null,
  audioMuted: false,

  // Autotest telemetry
  countdownCompleted: false,

  addBanner(text, color = '#facc15', duration = 1.4) {
    this.banner = { text, color, timer: duration };
  },

  spawnBurst(x, z, color, count = 12) {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      this.particles.push({
        screenSpace: false,
        x: x + Math.cos(angle) * 0.06,
        y: 0.4 + (i % 3) * 0.25,
        z: (z + Math.sin(angle) * 60 + this.track.trackLength) % this.track.trackLength,
        vx: Math.cos(angle) * 0.85,
        vy: 1.5 + (i % 4) * 0.55,
        vz: Math.sin(angle) * 280,
        size: 5 + (i % 3) * 2.5,
        color,
        life: 0.45,
        maxLife: 0.45,
      });
    }
    if (this.particles.length > 220) {
      this.particles.splice(0, this.particles.length - 220);
    }
  },

  spawnDriftParticle(kart, color, hasSpark) {
    if (!kart.isPlayer) return;
    const baseX = CANVAS_W * 0.5 + kart.visualTilt * 24;
    const baseY = CANVAS_H - 96;
    for (const side of [-1, 1]) {
      this.particles.push({
        screenSpace: true,
        x: baseX + side * 50 + (this.rng() - 0.5) * 14,
        y: baseY + (this.rng() - 0.5) * 8,
        vx: -kart.driftDir * (90 + this.rng() * 140) + side * 35,
        vy: -(45 + this.rng() * 95),
        size: hasSpark ? 4.5 + this.rng() * 3.5 : 8 + this.rng() * 6,
        color: hasSpark ? color : 'rgba(226, 232, 240, 0.65)',
        life: hasSpark ? 0.26 : 0.36,
        maxLife: hasSpark ? 0.26 : 0.36,
      });
    }
    if (this.particles.length > 220) {
      this.particles.splice(0, this.particles.length - 220);
    }
  },

  spawnDustParticle(kart, color) {
    if (!kart.isPlayer) return;
    const baseX = CANVAS_W * 0.5 + kart.visualTilt * 24;
    const baseY = CANVAS_H - 92;
    this.particles.push({
      screenSpace: true,
      x: baseX + (this.rng() - 0.5) * 90,
      y: baseY,
      vx: (this.rng() - 0.5) * 110,
      vy: -(30 + this.rng() * 65),
      size: 9 + this.rng() * 7,
      color,
      life: 0.38,
      maxLife: 0.38,
    });
  },

  onPlayerFinish(playerKart) {
    this.finishAnchorTime = this.raceTime;
    this.finalStandings = updateRankings(this.karts);
    this.mode = 'finish';
    spawnConfettiBurst(110);
    announceStatus(`Race finished in rank ${playerKart.rank} of 8 in ${this.raceTime.toFixed(2)}s`);
  },
};

function announceStatus(msg) {
  if (statusEl) statusEl.textContent = msg;
}

function spawnConfettiBurst(count) {
  const palette = ['#facc15', '#ef233c', '#38bdf8', '#4ade80', '#f472b6', '#fb923c', '#ffffff'];
  state.confetti = [];
  for (let i = 0; i < count; i++) {
    state.confetti.push({
      x: state.rng() * CANVAS_W,
      y: -20 - state.rng() * 480,
      vx: (state.rng() - 0.5) * 75,
      vy: 95 + state.rng() * 140,
      rot: state.rng() * Math.PI * 2,
      vrot: (state.rng() - 0.5) * 6,
      w: 8 + state.rng() * 8,
      h: 5 + state.rng() * 5,
      color: palette[i % palette.length],
    });
  }
}

function initRace(trackIndex = state.selectedTrack, nextMode = 'countdown') {
  state.selectedTrack = ((trackIndex % TRACKS.length) + TRACKS.length) % TRACKS.length;
  state.rng = createRng(state.seed + state.selectedTrack * 97);
  state.track = createTrack(state.selectedTrack, state.seed);
  state.karts = createKarts(state.track, state.rng);
  state.player = state.karts.find((k) => k.isPlayer);
  state.mode = nextMode;

  state.raceTime = 0;
  state.countdownTimer = 3.35;
  state.countdownValue = 3;
  state.lastCountdownBeep = 4;
  state.earlyThrottleTime = 0;
  state.goWindowThrottle = false;
  state.bgOffset = 0;
  state.lightningFlash = 0;
  state.finishAnchorTime = 0;
  state.finalStandings = null;
  state.countdownCompleted = false;

  state.oilSlicks = [];
  state.projectiles = [];
  state.particles = [];
  state.confetti = [];
  state.rearWarning = null;
  state.banner = null;

  audio.setMusicState(nextMode === 'countdown' || nextMode === 'racing', state.track.config.musicKey);
  announceStatus(`Loaded ${state.track.config.name} in mode ${nextMode}`);
}

function readPlayerKeyboardInput() {
  const touchActive = state.touchInput.left || state.touchInput.right || state.touchInput.drift;
  const throttle = keys.has('ArrowUp') || keys.has('KeyW') || touchActive ? 1 : 0;
  const brake = keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0;
  let steer = 0;
  if (keys.has('ArrowLeft') || keys.has('KeyA') || state.touchInput.left) steer -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD') || state.touchInput.right) steer += 1;
  const drift = keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Space') || state.touchInput.drift;
  return { throttle, brake, steer, drift, useItem: false, reset: false };
}

function updateParticlesAndConfetti(dt) {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.life -= dt;
    if (pt.life <= 0) {
      state.particles.splice(i, 1);
      continue;
    }
    if (pt.screenSpace) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 260 * dt;
    } else {
      pt.x += pt.vx * dt;
      pt.y = Math.max(0, pt.y + pt.vy * dt);
      pt.vy -= 4.2 * dt;
      pt.z = (pt.z + pt.vz * dt + state.track.trackLength) % state.track.trackLength;
    }
  }

  for (const c of state.confetti) {
    c.x += (c.vx + Math.sin(state.animTime * 3 + c.rot) * 25) * dt;
    c.y += c.vy * dt;
    c.rot += c.vrot * dt;
    if (c.y > CANVAS_H + 20) {
      c.y = -15;
      c.x = state.rng() * CANVAS_W;
    }
  }
}

// Core deterministic simulation step (used by both live RAF loop & synchronous autotest!)
function stepSimulation(dt, autopilot = false) {
  state.animTime += dt;
  if (state.lightningFlash > 0) {
    state.lightningFlash = Math.max(0, state.lightningFlash - dt * 2.2);
  }
  if (state.banner && state.banner.timer > 0) {
    state.banner.timer = Math.max(0, state.banner.timer - dt);
  }

  // Title / Select / Controls: scenic live background demo cruise!
  if (state.mode === 'title' || state.mode === 'select' || state.mode === 'controls') {
    const seg = state.track.getSegmentByZ(state.player.z);
    state.player.speed = PHYSICS.maxSpeed * 0.62;
    state.player.z = (state.player.z + state.player.speed * dt) % state.track.trackLength;
    state.bgOffset += seg.curve * (state.player.speed / PHYSICS.maxSpeed) * dt * 0.45;
    for (const k of state.karts) {
      if (k.isPlayer) continue;
      k.speed = PHYSICS.maxSpeed * (0.58 + (k.gridSlot % 3) * 0.04);
      k.z = (k.z + k.speed * dt) % state.track.trackLength;
      k.wheelSpin += (k.speed / 1200) * dt;
    }
    return;
  }

  if (state.mode === 'paused') {
    audio.update(dt, state.player, 'paused');
    return;
  }

  // Starting Grid 3-2-1-GO Countdown
  if (state.mode === 'countdown') {
    state.countdownTimer -= dt;
    const rawStep = Math.ceil(state.countdownTimer - 0.35);
    state.countdownValue = Math.max(0, Math.min(3, rawStep));

    if (state.countdownValue < state.lastCountdownBeep) {
      state.lastCountdownBeep = state.countdownValue;
      audio.playCountdown(state.countdownValue);
    }

    // Track throttle timing for Launch Boost / Over-rev
    const pInput = autopilot ? { throttle: state.countdownTimer < 0.75 ? 1 : 0 } : readPlayerKeyboardInput();
    if (pInput.throttle > 0) {
      if (state.countdownTimer > 1.25) state.earlyThrottleTime += dt;
      else if (state.countdownTimer <= 0.8) state.goWindowThrottle = true;
    }

    if (state.countdownTimer <= 0) {
      state.mode = 'racing';
      state.countdownCompleted = true;
      for (const k of state.karts) {
        k.lapStartTime = 0;
      }
      if (state.earlyThrottleTime > 0.9 && !autopilot) {
        state.player.overRevTimer = 0.75;
        state.addBanner('OVER-REV! ENGINE STALL!', '#fb7185', 1.2);
      } else if (state.goWindowThrottle) {
        triggerBoost(state.player, 1.05, 1.30, audio, true);
        state.addBanner('PERFECT START BOOST!', '#4ade80', 1.3);
      } else {
        state.addBanner('GO! GO! GO!', '#22c55e', 1.0);
      }
    }

    audio.update(dt, state.player, 'countdown');
    return;
  }

  // Active Racing OR Post-Finish Victory Cruise
  if (state.mode === 'racing' || state.mode === 'finish') {
    if (state.mode === 'racing') {
      state.raceTime += dt;
    }

    for (const kart of state.karts) {
      let input;
      if (kart.isPlayer) {
        if (state.mode === 'finish' || autopilot) {
          input = computeAutopilotInput(kart, state.track, state, dt);
        } else {
          input = readPlayerKeyboardInput();
        }
      } else {
        input = computeAiInput(kart, state.player, state.track, state, dt, state.rng);
      }

      if (input.useItem) {
        useKartItem(kart, state.track, state, audio);
      }
      stepKartPhysics(kart, input, dt, state.track, state, audio);
    }

    resolveKartCollisions(state.karts, state.track, state, audio);
    updateItemBoxes(state.track, state.karts, dt, state.rng, state, audio);
    updateWorldItems(state.track, state.karts, state, dt, audio);
    updateRankings(state.karts);

    // Parallax sky shift tracks player road curve
    const pSeg = state.track.getSegmentByZ(state.player.z);
    state.bgOffset += pSeg.curve * (state.player.speed / PHYSICS.maxSpeed) * dt * 0.48;

    updateParticlesAndConfetti(dt);
    audio.update(dt, state.player, state.mode);
  }
}

// ============================================================================
// DETERMINISTIC SCREENSHOT STAGING (?shot=cover|grid|items|finish|start|race)
// ============================================================================
function setupShotState(shotName) {
  state.shotMode = shotName;

  if (shotName === 'cover') {
    // 1-cover.jpg: Hero full-action race cover on Sunset Coast GP!
    // Shows wide vibrant track, red/white curbs, lush coastal scenery, inside-apex SHORTCUT ramp
    // & sign, glowing '?' Item Box row, distant Start/Finish Gantry, 6 colorful karts battling,
    // Blaze mid-drift with Tier 3 sparks + twin boost flames + speed lines, and complete HUD!
    initRace(0, 'racing');
    state.animTime = 3.85;
    state.raceTime = 46.18;
    state.bgOffset = 0.85;

    const finalShortcut = state.track.shortcuts[1];
    const startSeg = finalShortcut ? finalShortcut.startSeg : state.track.segCount - 98;
    const p = state.player;
    p.lap = 2;
    p.z = ((startSeg - 11) * SEG_LEN + state.track.trackLength) % state.track.trackLength;
    p.x = -0.16;
    p.speed = PHYSICS.maxSpeed * 1.18;
    p.drifting = true;
    p.driftDir = 1;
    p.driftCharge = 2.30;
    p.driftTier = 3;
    p.visualTilt = 0.72;
    p.boostTimer = 0.9;
    p.boostPower = 1.38;
    p.miniTurboCount = 5;
    p.shortcutsTaken = 1;
    p.item = 'turbo_juice';
    p.bestLap = 23.84;
    p.totalProgress = state.track.trackLength + p.z;

    // Rich drift sparks & tire smoke around foreground player kart
    for (let i = 0; i < 18; i++) {
      state.spawnDriftParticle(p, i % 2 === 0 ? '#f472b6' : '#fde047', i % 3 !== 0);
    }

    // Place 5 rivals cleanly separated across lanes & shortcut (zero nameplate overlap!)
    const aiPlacements = [
      { aheadSeg: 14, x: 0.42, lap: 2, drift: true, boost: true, shield: false },   // Nova (cyan) 1st right-center
      { aheadSeg: 16, x: -0.56, lap: 2, drift: true, boost: false, shield: false }, // Bolt (yellow) left
      { aheadSeg: 20, x: 1.02, lap: 2, drift: false, boost: true, shield: false },  // Viper (green) blazing through SHORTCUT!
      { aheadSeg: 26, x: -0.14, lap: 2, drift: true, boost: false, shield: true },  // Mochi (pink) center w/ shield
      { aheadSeg: 36, x: -0.42, lap: 2, drift: false, boost: false, shield: false }, // Kuma (orange) left-ahead
      { aheadSeg: -20, x: -0.32, lap: 2, drift: false, boost: false, shield: false },
      { aheadSeg: -140, x: 0.20, lap: 2, drift: false, boost: false, shield: false },
    ];
    let aiIdx = 0;
    for (const k of state.karts) {
      if (k.isPlayer) continue;
      const pl = aiPlacements[aiIdx++];
      k.lap = pl.lap;
      k.z = ((p.z + pl.aheadSeg * SEG_LEN) % state.track.trackLength + state.track.trackLength) % state.track.trackLength;
      k.x = pl.x;
      k.speed = PHYSICS.maxSpeed * (pl.boost ? 1.12 : 0.96);
      k.drifting = pl.drift;
      k.driftDir = pl.drift ? 1 : 0;
      k.driftTier = pl.drift ? 2 : 0;
      k.visualTilt = pl.drift ? 0.62 : 0.14;
      k.boostTimer = pl.boost ? 0.8 : 0;
      k.boostPower = pl.boost ? 1.34 : 1.0;
      k.shieldTimer = pl.shield ? 6.0 : 0;
      k.totalProgress = (k.lap - 1) * state.track.trackLength + p.z + pl.aheadSeg * SEG_LEN;
    }
    const nova = state.karts.find((k) => k.id === 'nova');
    if (nova) nova.totalProgress = p.totalProgress + 1600;
    for (const k of state.karts) {
      if (!k.isPlayer && k.id !== 'nova') {
        k.totalProgress = Math.min(k.totalProgress, p.totalProgress - 500 - k.gridSlot * 420);
      }
    }
    updateRankings(state.karts);

    // Ensure the late-lap item box row sits visibly right ahead on the curve!
    const lateRow = state.track.itemBoxes.slice(-4);
    const boxSeg = (startSeg + 6) % state.track.segCount;
    const laneXs = [-0.60, -0.20, 0.20, 0.60];
    lateRow.forEach((box, idx) => {
      box.segIndex = boxSeg;
      box.z = boxSeg * SEG_LEN + SEG_LEN * 0.5;
      box.x = laneXs[idx];
      box.active = true;
    });

    state.addBanner('ULTRA TURBO! SHORTCUT AHEAD!', '#facc15', 1.5);
    return;
  }

  if (shotName === 'start') {
    initRace(0, 'title');
    state.animTime = 1.65;
    state.bgOffset = 0.35;
    state.player.z = 52 * SEG_LEN;
    state.player.x = 0.08;
    const offsets = [
      [14, -0.45], [22, 0.38], [30, -0.15], [39, 0.52],
      [48, -0.42], [58, 0.25], [68, -0.1],
    ];
    let idx = 0;
    for (const k of state.karts) {
      if (k.isPlayer) continue;
      const [segAhead, lx] = offsets[idx++];
      k.z = (state.player.z + segAhead * SEG_LEN) % state.track.trackLength;
      k.x = lx;
      k.speed = PHYSICS.maxSpeed * 0.85;
      k.visualTilt = lx * 0.4;
    }
    return;
  }

  if (shotName === 'grid') {
    // 2-grid.jpg: All 8 vivid karts on staggered starting grid boxes, Alpine Pine Peak
    // aurora mountains, Start/Finish Gantry & 5 glowing red countdown lights!
    initRace(2, 'countdown');
    state.animTime = 2.1;
    state.countdownTimer = 1.05;
    state.countdownValue = 1;
    state.bgOffset = 0;
    return;
  }

  if (shotName === 'items' || shotName === 'race') {
    // 3-items.jpg: Item Comeback showcase on upgraded Neon Metro Circuit!
    // Player Blaze activates Rainbow Turbo + holds Thunder Cloud while Bubble Blast spins out
    // Nova ahead (exact 1x spin + dizzy stars), Bolt shields with Bubble Dome, Mochi gets zapped,
    // oil slick shimmers on track, and glowing '?' Item Boxes sit ahead!
    initRace(1, 'racing');
    state.animTime = 4.25;
    state.raceTime = 58.40;
    state.bgOffset = 1.35;

    const targetBoxRow = state.track.itemBoxes[8];
    const rowSeg = targetBoxRow.segIndex;

    const p = state.player;
    p.lap = 3;
    p.z = ((rowSeg - 21) * SEG_LEN + state.track.trackLength) % state.track.trackLength;
    p.x = -0.14;
    p.speed = PHYSICS.starMaxSpeed * 0.98;
    p.drifting = true;
    p.driftDir = 1;
    p.driftCharge = 1.65;
    p.driftTier = 2;
    p.visualTilt = 0.62;
    p.starTimer = 4.2;
    p.boostTimer = 1.6;
    p.boostPower = 1.36;
    p.miniTurboCount = 6;
    p.item = 'thunder_cloud';
    p.bestLap = 24.42;
    p.totalProgress = 2 * state.track.trackLength + p.z;

    for (let i = 0; i < 16; i++) {
      state.spawnDriftParticle(p, i % 2 === 0 ? '#f472b6' : '#38bdf8', true);
    }

    const aiPlacements = [
      { aheadSeg: 13, x: 0.44, lap: 3, spin: true, shield: false, zapped: false },   // Nova spinning out from Bubble Blast!
      { aheadSeg: 15, x: -0.52, lap: 3, spin: false, shield: true, zapped: false },  // Bolt protected by Bubble Shield!
      { aheadSeg: 26, x: 0.06, lap: 3, spin: false, shield: false, zapped: true },   // Mochi zapped by Thunder Cloud!
      { aheadSeg: 33, x: 0.46, lap: 3, spin: false, shield: false, zapped: false },  // Viper ahead
      { aheadSeg: -25, x: -0.25, lap: 3, spin: false, shield: false, zapped: false },
      { aheadSeg: -110, x: 0.18, lap: 3, spin: false, shield: false, zapped: false },
      { aheadSeg: -240, x: -0.3, lap: 2, spin: false, shield: false, zapped: false },
    ];
    let aiIdx = 0;
    for (const k of state.karts) {
      if (k.isPlayer) continue;
      const pl = aiPlacements[aiIdx++];
      k.lap = pl.lap;
      k.z = ((p.z + pl.aheadSeg * SEG_LEN) % state.track.trackLength + state.track.trackLength) % state.track.trackLength;
      k.x = pl.x;
      k.speed = PHYSICS.maxSpeed * (pl.spin ? 0.48 : pl.zapped ? 0.65 : 0.96);
      k.spinTimer = pl.spin ? 0.38 : 0;
      k.spinAngle = pl.spin ? Math.PI * 0.92 : 0;
      k.shieldTimer = pl.shield ? 6.5 : 0;
      k.lightningTimer = pl.zapped ? 2.6 : 0;
      k.visualTilt = pl.spin ? 0.35 : 0.15;
      k.totalProgress = (k.lap - 1) * state.track.trackLength + p.z + pl.aheadSeg * SEG_LEN;
    }

    // Put player 4th making an exciting comeback!
    const aheadIds = ['nova', 'bolt', 'mochi'];
    aheadIds.forEach((id, i) => {
      const rival = state.karts.find((k) => k.id === id);
      if (rival) rival.totalProgress = p.totalProgress + (3 - i) * 1400;
    });
    for (const k of state.karts) {
      if (!k.isPlayer && !aheadIds.includes(k.id)) {
        k.totalProgress = Math.min(k.totalProgress, p.totalProgress - 700 - k.gridSlot * 450);
      }
    }
    updateRankings(state.karts);

    // Impact burst on spinning Nova + streaking Bubble Blast + shimmering Oil Slick
    const nova = state.karts.find((k) => k.id === 'nova');
    if (nova) {
      state.spawnBurst(nova.x, nova.z, '#38bdf8', 20);
      state.spawnBurst(nova.x, nova.z, '#fde047', 12);
    }
    state.projectiles.push({
      type: 'bubble_blast',
      ownerId: 'blaze',
      targetId: 'nova',
      x: 0.36,
      z: (p.z + 10.5 * SEG_LEN) % state.track.trackLength,
      speed: PHYSICS.maxSpeed * 1.6,
      life: 4,
      pulse: 2.2,
    });
    state.oilSlicks.push({
      ownerId: 'mochi',
      x: -0.68,
      z: (p.z + 9.5 * SEG_LEN) % state.track.trackLength,
      life: 16,
      graceTimer: 0,
    });
    state.addBanner('RAINBOW TURBO COMEBACK!', '#f472b6', 1.5);
    return;
  }

  if (shotName === 'finish') {
    // 4-finish.jpg: Victory crossing the checkered Finish Line & Gantry with confetti & Podium!
    initRace(0, 'finish');
    state.animTime = 5.4;
    state.raceTime = 75.42;
    state.finishAnchorTime = 75.42;
    state.bgOffset = 0.1;

    const p = state.player;
    p.lap = TOTAL_LAPS;
    // Positioned right behind the checkered line & gantry so both frame the victory screen!
    p.z = state.track.trackLength - 5.5 * SEG_LEN;
    p.x = 0.0;
    p.speed = PHYSICS.maxSpeed * 0.95;
    p.finished = true;
    p.finishTime = 75.42;
    p.bestLap = 24.18;
    p.miniTurboCount = 9;
    p.shortcutsTaken = 3;
    p.itemsUsed = 5;
    p.totalProgress = TOTAL_LAPS * state.track.trackLength + 500;

    let offset = 1;
    for (const k of state.karts) {
      if (k.isPlayer) continue;
      k.lap = TOTAL_LAPS;
      k.finished = true;
      k.finishTime = 75.42 + offset * 0.84 + (offset % 2) * 0.17;
      k.bestLap = 24.5 + offset * 0.29;
      k.z = (state.track.trackLength - (offset * 3 + 7) * SEG_LEN) % state.track.trackLength;
      k.totalProgress = TOTAL_LAPS * state.track.trackLength - offset * 400;
      offset++;
    }
    state.finalStandings = updateRankings(state.karts);

    spawnConfettiBurst(135);
    for (const c of state.confetti) {
      c.y = state.rng() * CANVAS_H;
    }
  }
}

// ============================================================================
// FAST DETERMINISTIC AUTOTEST (?autotest=1)
// ============================================================================
function runAutotest() {
  const startWall = performance.now();
  initRace(0, 'countdown');

  const dt = 1 / 60;
  const maxSteps = 9600; // up to 160 simulated seconds (3 laps typically takes ~75s = 4500 steps)
  let steps = 0;

  while (steps < maxSteps && state.mode !== 'finish') {
    stepSimulation(dt, true);
    steps++;
  }

  // Run 30 extra frames after finish so confetti & standings settle cleanly
  for (let i = 0; i < 30; i++) {
    stepSimulation(dt, true);
  }

  const elapsedMs = Math.round(performance.now() - startWall);
  const p = state.player;
  const aiKarts = state.karts.filter((k) => !k.isPlayer);
  const rankSet = new Set(state.karts.map((k) => k.rank));

  const assertions = {
    countdownCompleted: state.countdownCompleted === true,
    reachedLap3: p.lap === TOTAL_LAPS,
    finishedRace: p.finished === true && state.mode === 'finish',
    validPlayerRank: Number.isInteger(p.rank) && p.rank >= 1 && p.rank <= 8,
    uniqueAll8Ranks: rankSet.size === 8,
    pickedItem: p.itemsPicked >= 1,
    usedItem: p.itemsUsed >= 1,
    driftTriggered: p.driftCount >= 1,
    miniTurboTriggered: p.miniTurboCount >= 1,
    allAiProgressed: aiKarts.length === 7 && aiKarts.every((k) => k.totalProgress > state.track.trackLength * 1.5),
    finishStandingsReady: Array.isArray(state.finalStandings) && state.finalStandings.length === 8,
  };

  const failed = Object.entries(assertions)
    .filter(([, ok]) => !ok)
    .map(([name]) => name);

  const result = {
    pass: failed.length === 0,
    failed,
    assertions,
    metrics: {
      simulatedSeconds: Number(state.raceTime.toFixed(2)),
      simulatedSteps: steps,
      wallMs: elapsedMs,
      playerRank: p.rank,
      playerLap: p.lap,
      playerItemsPicked: p.itemsPicked,
      playerItemsUsed: p.itemsUsed,
      playerDrifts: p.driftCount,
      playerMiniTurbos: p.miniTurboCount,
      playerShortcuts: p.shortcutsTaken,
      minAiProgressLaps: Number((Math.min(...aiKarts.map((k) => k.totalProgress)) / state.track.trackLength).toFixed(2)),
    },
  };

  window.__autotestResult = result;
  const statusLine = `AUTOTEST ${result.pass ? 'PASS' : 'FAIL'} | ${JSON.stringify(result.metrics)}${failed.length ? ` | FAILED: ${failed.join(', ')}` : ''}`;
  console.log(statusLine);
  if (statusEl) {
    statusEl.setAttribute('data-autotest', result.pass ? 'PASS' : 'FAIL');
    statusEl.textContent = statusLine;
  }
  return result;
}

// ============================================================================
// RENDER DISPATCH
// ============================================================================
function renderFrame() {
  hitRegions = [];

  const isGridShot = state.shotMode === 'grid' || state.mode === 'countdown';
  const hidePlayer = state.mode === 'title' || state.mode === 'select' || state.mode === 'controls';

  renderWorld(ctx, state.track, state, {
    drawPlayerInWorld: isGridShot,
    hidePlayer,
    cameraBack: isGridShot ? 1920 : 880,
    cameraHeight: isGridShot ? 1380 : undefined,
    cameraX: isGridShot ? 0 : undefined,
  });

  if (state.mode === 'title') {
    drawTitleScreen(ctx, state.track, state, hitRegions, hoverId);
  } else if (state.mode === 'select') {
    drawTrackSelectScreen(ctx, previewTracks, state, hitRegions, hoverId);
  } else if (state.mode === 'controls') {
    drawControlsModal(ctx, state, hitRegions, hoverId);
  } else if (state.mode === 'countdown' || state.mode === 'racing') {
    drawRaceHUD(ctx, state.track, state, hitRegions, hoverId);
  } else if (state.mode === 'paused') {
    drawRaceHUD(ctx, state.track, state, hitRegions, hoverId);
    drawPauseModal(ctx, state, hitRegions, hoverId);
  } else if (state.mode === 'finish') {
    drawFinishScreen(ctx, state.track, state, hitRegions, hoverId);
  }
}

// ============================================================================
// MENU ACTIONS & INPUT LISTENERS
// ============================================================================
function handleButtonAction(id) {
  audio.unlock();
  audio.playMenuClick();

  if (id === 'title_start' || id === 'select_go') {
    state.shotMode = null;
    initRace(state.selectedTrack, 'countdown');
  } else if (id === 'title_tracks' || id === 'finish_track') {
    state.shotMode = null;
    state.mode = 'select';
    audio.setMusicState(false);
  } else if (id === 'title_controls') {
    state.shotMode = null;
    state.mode = 'controls';
  } else if (id === 'controls_close' || id === 'select_back') {
    state.mode = 'title';
  } else if (id === 'title_mute' || id === 'hud_mute' || id === 'pause_mute') {
    state.audioMuted = audio.toggleMute();
  } else if (id === 'hud_pause') {
    if (state.mode === 'racing' || state.mode === 'countdown') {
      state.mode = 'paused';
      audio.setMusicState(false);
    }
  } else if (id === 'pause_resume') {
    state.mode = state.countdownCompleted ? 'racing' : 'countdown';
    audio.setMusicState(true, state.track.config.musicKey);
  } else if (id === 'pause_restart' || id === 'finish_rematch') {
    state.shotMode = null;
    initRace(state.selectedTrack, 'countdown');
  } else if (id === 'pause_title' || id === 'finish_title') {
    state.shotMode = null;
    initRace(state.selectedTrack, 'title');
  } else if (id && id.startsWith('track_')) {
    const idx = parseInt(id.slice(6), 10);
    if (!Number.isNaN(idx)) {
      if (state.selectedTrack === idx) {
        initRace(idx, 'countdown');
      } else {
        state.selectedTrack = idx;
        state.track = createTrack(idx, state.seed);
      }
    }
  }
}

function getCanvasCoords(evt) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((evt.clientX - rect.left) / rect.width) * CANVAS_W,
    y: ((evt.clientY - rect.top) / rect.height) * CANVAS_H,
  };
}

function findHitRegion(x, y) {
  for (let i = hitRegions.length - 1; i >= 0; i--) {
    const r = hitRegions[i];
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
      return r.id;
    }
  }
  return null;
}

function syncTouchFlags() {
  state.touchInput.left = false;
  state.touchInput.right = false;
  state.touchInput.drift = false;
  for (const id of touchPointers.values()) {
    if (id === 'touch_left') state.touchInput.left = true;
    else if (id === 'touch_right') state.touchInput.right = true;
    else if (id === 'touch_drift') state.touchInput.drift = true;
  }
}

canvas.addEventListener('mousemove', (evt) => {
  mousePos = getCanvasCoords(evt);
  hoverId = findHitRegion(mousePos.x, mousePos.y);
  canvas.style.cursor = hoverId ? 'pointer' : 'default';
});

canvas.addEventListener('pointerdown', (evt) => {
  audio.unlock();
  const pt = getCanvasCoords(evt);
  const hit = findHitRegion(pt.x, pt.y);
  if (!hit) return;
  if (hit === 'touch_left' || hit === 'touch_right' || hit === 'touch_drift') {
    touchPointers.set(evt.pointerId, hit);
    syncTouchFlags();
    try { canvas.setPointerCapture(evt.pointerId); } catch {}
  } else if (hit === 'touch_item') {
    if (state.mode === 'racing') useKartItem(state.player, state.track, state, audio);
  } else {
    handleButtonAction(hit);
  }
});

canvas.addEventListener('pointerup', (evt) => {
  if (touchPointers.delete(evt.pointerId)) syncTouchFlags();
});

canvas.addEventListener('pointercancel', (evt) => {
  if (touchPointers.delete(evt.pointerId)) syncTouchFlags();
});

window.addEventListener('keydown', (evt) => {
  audio.unlock();
  const code = evt.code;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
    evt.preventDefault();
  }

  const firstPress = !keys.has(code);
  keys.add(code);

  if (!firstPress) return;

  if (code === 'KeyM') {
    state.audioMuted = audio.toggleMute();
    return;
  }

  if (state.mode === 'title') {
    if (code === 'Enter' || code === 'Space') handleButtonAction('title_start');
    else if (code === 'ArrowRight' || code === 'KeyD') {
      state.selectedTrack = (state.selectedTrack + 1) % TRACKS.length;
      state.track = createTrack(state.selectedTrack, state.seed);
      audio.playMenuClick();
    } else if (code === 'ArrowLeft' || code === 'KeyA') {
      state.selectedTrack = (state.selectedTrack + TRACKS.length - 1) % TRACKS.length;
      state.track = createTrack(state.selectedTrack, state.seed);
      audio.playMenuClick();
    }
    return;
  }

  if (state.mode === 'select') {
    if (code === 'ArrowRight' || code === 'KeyD') {
      state.selectedTrack = (state.selectedTrack + 1) % TRACKS.length;
      state.track = createTrack(state.selectedTrack, state.seed);
      audio.playMenuClick();
    } else if (code === 'ArrowLeft' || code === 'KeyA') {
      state.selectedTrack = (state.selectedTrack + TRACKS.length - 1) % TRACKS.length;
      state.track = createTrack(state.selectedTrack, state.seed);
      audio.playMenuClick();
    } else if (code === 'Enter' || code === 'Space') {
      handleButtonAction('select_go');
    } else if (code === 'Escape') {
      handleButtonAction('select_back');
    }
    return;
  }

  if (state.mode === 'controls') {
    if (code === 'Escape' || code === 'Enter' || code === 'Space') {
      handleButtonAction('controls_close');
    }
    return;
  }

  if (state.mode === 'paused') {
    if (code === 'KeyP' || code === 'Escape' || code === 'Enter') {
      handleButtonAction('pause_resume');
    }
    return;
  }

  if (state.mode === 'finish') {
    if (code === 'Enter' || code === 'Space') {
      handleButtonAction('finish_rematch');
    } else if (code === 'Escape') {
      handleButtonAction('finish_title');
    }
    return;
  }

  // Active racing / countdown shortcuts
  if (code === 'KeyP' || code === 'Escape') {
    handleButtonAction('hud_pause');
  } else if (state.mode === 'racing') {
    if (code === 'KeyE' || code === 'ControlLeft' || code === 'ControlRight') {
      useKartItem(state.player, state.track, state, audio);
    } else if (code === 'KeyR') {
      resetKartToTrack(state.player, audio);
    }
  }
});

window.addEventListener('keyup', (evt) => {
  keys.delete(evt.code);
});

// ============================================================================
// PUBLIC DEBUG / TEST API (window.__kart)
// ============================================================================
window.__kart = {
  state,
  getSnapshot() {
    return {
      mode: state.mode,
      trackId: state.track?.config.id,
      raceTime: Number(state.raceTime.toFixed(2)),
      countdownValue: state.countdownValue,
      player: state.player
        ? {
            rank: state.player.rank,
            lap: state.player.lap,
            speed: Math.round(state.player.speed),
            x: Number(state.player.x.toFixed(2)),
            z: Math.round(state.player.z),
            drifting: state.player.drifting,
            driftTier: state.player.driftTier,
            item: state.player.item,
            finished: state.player.finished,
            itemsPicked: state.player.itemsPicked,
            itemsUsed: state.player.itemsUsed,
            miniTurboCount: state.player.miniTurboCount,
          }
        : null,
      karts: state.karts.map((k) => ({
        id: k.id,
        name: k.profile.name,
        rank: k.rank,
        lap: k.lap,
        finished: k.finished,
      })),
    };
  },
  actions: {
    startRace(trackIndex = state.selectedTrack) {
      state.shotMode = null;
      initRace(trackIndex, 'countdown');
    },
    selectTrack(trackIndex) {
      state.selectedTrack = ((trackIndex % TRACKS.length) + TRACKS.length) % TRACKS.length;
      state.track = createTrack(state.selectedTrack, state.seed);
    },
    pause() {
      if (state.mode === 'racing' || state.mode === 'countdown') state.mode = 'paused';
    },
    resume() {
      if (state.mode === 'paused') state.mode = state.countdownCompleted ? 'racing' : 'countdown';
    },
    restart() {
      state.shotMode = null;
      initRace(state.selectedTrack, 'countdown');
    },
    goTitle() {
      state.shotMode = null;
      initRace(state.selectedTrack, 'title');
    },
    useItem() {
      return useKartItem(state.player, state.track, state, audio);
    },
    resetKart() {
      resetKartToTrack(state.player, audio);
    },
    toggleMute() {
      state.audioMuted = audio.toggleMute();
      return state.audioMuted;
    },
    setShot(name) {
      setupShotState(name);
      renderFrame();
    },
    runAutotest,
  },
};

// ============================================================================
// BOOTSTRAP & MAIN LOOP
// ============================================================================
if (shotParam) {
  setupShotState(shotParam);
  renderFrame();
} else if (autotestParam) {
  runAutotest();
  renderFrame();
} else {
  initRace(0, 'title');
  renderFrame();
}

let lastTime = performance.now();
function loop(now) {
  const dt = clamp((now - lastTime) / 1000, 0, 0.05);
  lastTime = now;

  // Deterministic ?shot= stays frozen on exact posed frame unless user starts playing
  if (!state.shotMode && !autotestParam) {
    stepSimulation(dt, false);
    renderFrame();
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
