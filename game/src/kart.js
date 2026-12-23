// Kart state creation, driving physics, 3-tier drift/mini-turbo mechanics,
// collisions, off-road handling, lap timing, and real-time race rankings.

import {
  clamp,
  DRIFT_TIERS,
  PHYSICS,
  RACERS,
  SEG_LEN,
  TOTAL_LAPS,
} from './constants.js';

export function createKarts(track, rng) {
  const karts = [];
  // Grid layout: 8 racers arranged in 2 columns x 4 rows just behind the checkered start/finish line.
  // Player starts in slot 6 (Row 4 Left, P7 on grid) so 6 rivals are right ahead on the grid boxes
  // and 1 rival (P8) sits right alongside in Row 4 Right — awesome drama & clear 8-kart visibility!
  const gridOrder = [
    RACERS[1], // P1 Nova
    RACERS[3], // P2 Bolt
    RACERS[2], // P3 Mochi
    RACERS[4], // P4 Viper
    RACERS[5], // P5 Kuma
    RACERS[6], // P6 Luna
    RACERS[0], // P7 Blaze (Player)
    RACERS[7], // P8 Frost
  ];

  for (let slot = 0; slot < gridOrder.length; slot++) {
    const profile = gridOrder[slot];
    const row = Math.floor(slot / 2);      // 0..3
    const col = slot % 2;                  // 0 = left, 1 = right
    const staggerZ = (row * 3.5 + col * 1.2 + 3.4) * SEG_LEN;
    const z = track.trackLength - staggerZ;
    const x = col === 0 ? -0.36 : 0.36;

    karts.push({
      id: profile.id,
      profile,
      isPlayer: profile.isPlayer,
      gridSlot: slot + 1,

      // Position & motion
      x,
      z,
      speed: 0,
      steer: 0,
      visualTilt: 0,
      hopY: 0,
      hopVy: 0,
      wheelSpin: 0,

      // Drift state
      drifting: false,
      driftDir: 0,           // -1 left, +1 right
      driftCharge: 0,
      driftTier: 0,          // 0 none, 1 blue, 2 orange, 3 magenta
      driftCount: 0,         // stats/autotest tracking
      miniTurboCount: 0,

      // Active boosts & status timers
      boostTimer: 0,
      boostPower: 1.0,
      starTimer: 0,
      shieldTimer: 0,
      spinTimer: 0,
      spinAngle: 0,
      hitGraceTimer: 0,
      lightningTimer: 0,
      resetTimer: 0,
      bumpCooldown: 0,
      shortcutCooldown: 0,
      shortcutsTaken: 0,
      offroad: false,
      overRevTimer: 0,

      // Items
      item: null,
      itemRouletteTimer: 0,
      pendingItem: null,
      itemsPicked: 0,
      itemsUsed: 0,

      // Lap & progress tracking
      lap: 1,
      maxProgress: -staggerZ,
      totalProgress: -staggerZ,
      passedMidpoint: false,
      lapStartTime: 0,
      lapTimes: [],
      bestLap: Infinity,
      finished: false,
      finishTime: 0,
      rank: slot + 1,

      // AI runtime memory
      aiTargetX: x,
      aiLaneTimer: 0.4 + rng() * 1.4,
      aiItemDelay: 1.2 + rng() * 2.0,
      aiWantsDrift: false,
      aiDriftHold: 0,
      aiBias: (rng() - 0.5) * 0.22,
    });
  }

  return karts;
}

export function triggerBoost(kart, duration, power, audio, isPlayer) {
  if (duration > kart.boostTimer || power > kart.boostPower) {
    kart.boostTimer = Math.max(kart.boostTimer, duration);
    kart.boostPower = Math.max(kart.boostPower, power);
  }
  // Immediate punchy speed surge so mini-turbos & shortcut boosts read right away
  const surgeTarget = PHYSICS.maxSpeed * Math.min(1.48, power);
  kart.speed = Math.min(surgeTarget, Math.max(kart.speed, kart.speed + 1350));
  if (isPlayer && audio) {
    audio.playBoost(power > 1.32);
  }
}

export function discoverShortcut(kart, shortcutRamp, state, audio) {
  if (!shortcutRamp || kart.shortcutCooldown > 0) return false;
  kart.shortcutCooldown = 2.6;
  kart.shortcutsTaken++;
  kart.hopVy = Math.max(kart.hopVy, 310);
  triggerBoost(kart, 1.35, 1.38, audio, false);
  state.spawnBurst(kart.x, kart.z, '#facc15', 18);
  state.spawnBurst(kart.x, kart.z, '#22d3ee', 12);
  if (kart.isPlayer) {
    if (audio) audio.playShortcut();
    state.addBanner('SHORTCUT! +TURBO', '#facc15', 1.45);
  }
  return true;
}

export function updateSpinOut(kart, dt) {
  kart.spinTimer = Math.max(0, kart.spinTimer - dt);
  // Spin exactly one full 360° rotation (0 -> 2π) over PHYSICS.spinDuration
  const spinProgress = clamp(1 - kart.spinTimer / PHYSICS.spinDuration, 0, 1);
  kart.spinAngle = spinProgress * Math.PI * 2;
  kart.speed = Math.max(1800, kart.speed - PHYSICS.coastDecel * 1.15 * dt);
  kart.visualTilt = Math.sin(kart.spinAngle) * 0.42;
  if (kart.spinTimer === 0) {
    kart.spinAngle = 0;
    kart.visualTilt = 0;
    kart.hitGraceTimer = PHYSICS.spinGraceDuration;
  }
}

export function hitKart(kart, reason, state, audio) {
  if (kart.finished || kart.resetTimer > 0 || kart.spinTimer > 0 || kart.hitGraceTimer > 0) return false;

  // Invincible under Rainbow Turbo
  if (kart.starTimer > 0) {
    return false;
  }

  // Bubble Shield absorbs one hit!
  if (kart.shieldTimer > 0) {
    kart.shieldTimer = 0;
    if (kart.isPlayer && audio) audio.playShieldBreak();
    if (kart.isPlayer) {
      state.addBanner('SHIELD BLOCKED!', '#2dd4bf', 1.3);
    }
    state.spawnBurst(kart.x, kart.z, '#2dd4bf', 14);
    return false;
  }

  if (reason === 'lightning') {
    kart.lightningTimer = PHYSICS.lightningDuration;
    kart.speed *= 0.56;
    kart.drifting = false;
    kart.driftCharge = 0;
    kart.driftTier = 0;
    if (kart.isPlayer && audio) audio.playLightning();
    state.spawnBurst(kart.x, kart.z, '#facc15', 16);
    return true;
  }

  // Spin out (exact 1x 360-degree spin, quick recovery)
  kart.spinTimer = PHYSICS.spinDuration;
  kart.spinAngle = 0;
  kart.speed *= 0.52;
  kart.drifting = false;
  kart.driftCharge = 0;
  kart.driftTier = 0;
  kart.boostTimer = 0;
  kart.hopVy = 250;

  if (kart.isPlayer && audio) audio.playSpinOut();
  state.spawnBurst(kart.x, kart.z, '#fb7185', 18);
  if (kart.isPlayer) {
    const msg = reason === 'oil' ? 'SLIPPED ON OIL!' : reason === 'bubble' ? 'HIT BY BUBBLE BLAST!' : 'KNOCKED OUT!';
    state.addBanner(msg, '#fb7185', 1.5);
  }
  return true;
}

export function resetKartToTrack(kart, audio) {
  if (kart.resetTimer > 0 || kart.finished) return;
  kart.resetTimer = PHYSICS.resetDuration;
  kart.speed = Math.min(kart.speed, PHYSICS.maxSpeed * 0.25);
  kart.drifting = false;
  kart.driftCharge = 0;
  kart.driftTier = 0;
  kart.spinTimer = 0;
  kart.hopVy = 320;
  if (kart.isPlayer && audio) audio.playReset();
}

export function stepKartPhysics(kart, input, dt, track, state, audio) {
  const seg = track.getSegmentByZ(kart.z);
  const isStar = kart.starTimer > 0;
  const isShrunk = kart.lightningTimer > 0;
  const isBoost = kart.boostTimer > 0;

  // Decrement timers
  if (kart.boostTimer > 0) {
    kart.boostTimer = Math.max(0, kart.boostTimer - dt);
    if (kart.boostTimer === 0) kart.boostPower = 1.0;
  }
  if (kart.starTimer > 0) kart.starTimer = Math.max(0, kart.starTimer - dt);
  if (kart.shieldTimer > 0) kart.shieldTimer = Math.max(0, kart.shieldTimer - dt);
  if (kart.lightningTimer > 0) kart.lightningTimer = Math.max(0, kart.lightningTimer - dt);
  if (kart.hitGraceTimer > 0) kart.hitGraceTimer = Math.max(0, kart.hitGraceTimer - dt);
  if (kart.bumpCooldown > 0) kart.bumpCooldown = Math.max(0, kart.bumpCooldown - dt);
  if (kart.shortcutCooldown > 0) kart.shortcutCooldown = Math.max(0, kart.shortcutCooldown - dt);
  if (kart.overRevTimer > 0) kart.overRevTimer = Math.max(0, kart.overRevTimer - dt);

  // Hop vertical physics
  if (kart.hopY > 0 || kart.hopVy !== 0) {
    kart.hopY += kart.hopVy * dt;
    kart.hopVy -= 1950 * dt;
    if (kart.hopY <= 0) {
      kart.hopY = 0;
      kart.hopVy = 0;
    }
  }

  // Track rescue reset animation
  if (kart.resetTimer > 0) {
    kart.resetTimer = Math.max(0, kart.resetTimer - dt);
    kart.x += (0 - kart.x) * Math.min(1, dt * 8);
    kart.speed = Math.max(0, kart.speed - PHYSICS.coastDecel * dt);
    kart.steer *= 0.85;
    kart.visualTilt *= 0.85;
    advanceTrackPosition(kart, dt, track, state, audio);
    return;
  }

  // Spin-out animation (spins exactly once: 0 -> 2π)
  if (kart.spinTimer > 0) {
    updateSpinOut(kart, dt);
    advanceTrackPosition(kart, dt, track, state, audio);
    return;
  }

  const speedRatio = clamp(kart.speed / PHYSICS.maxSpeed, 0, 1.35);
  const steerInput = clamp(input.steer, -1, 1);

  // Manual reset button
  if (input.reset) {
    resetKartToTrack(kart, audio);
    return;
  }

  // Check if kart is riding a discoverable inside-apex shortcut ramp (off-road immune!)
  const onShortcut = Boolean(
    seg.shortcutRamp &&
      kart.x >= seg.shortcutRamp.xMin &&
      kart.x <= seg.shortcutRamp.xMax,
  );
  if (onShortcut) {
    discoverShortcut(kart, seg.shortcutRamp, state, audio);
  }

  // Determine effective top speed
  kart.offroad = Math.abs(kart.x) > PHYSICS.roadEdge && !onShortcut;
  let topSpeed = PHYSICS.maxSpeed * kart.profile.baseSpeedMul;
  if (kart.isPlayer) topSpeed = PHYSICS.maxSpeed;
  if (input.speedMul) topSpeed *= input.speedMul;

  if (isStar) {
    topSpeed = Math.max(topSpeed, PHYSICS.starMaxSpeed);
  } else if (isBoost) {
    topSpeed = Math.max(topSpeed, PHYSICS.maxSpeed * kart.boostPower);
  } else if (kart.offroad) {
    topSpeed = Math.min(topSpeed, PHYSICS.offroadMaxSpeed);
  }
  if (isShrunk && !isStar) {
    topSpeed *= 0.72;
  }
  if (kart.overRevTimer > 0) {
    topSpeed *= 0.35;
  }

  // Longitudinal acceleration / braking / reverse (strictly bounded by topSpeed)
  if (input.throttle > 0 && kart.overRevTimer <= 0) {
    if (kart.speed < topSpeed) {
      const boostAccel = isBoost || isStar ? 2.25 : 1.0;
      const hillFactor = 1 - clamp((seg.p2.world.y - seg.p1.world.y) / 90, -0.18, 0.18);
      kart.speed = Math.min(topSpeed, kart.speed + PHYSICS.accel * input.throttle * boostAccel * hillFactor * dt);
    }
  } else if (input.brake > 0) {
    if (kart.speed > 400) {
      kart.speed -= PHYSICS.brakeDecel * input.brake * dt;
    } else {
      kart.speed = Math.max(PHYSICS.reverseMaxSpeed, kart.speed - PHYSICS.accel * 0.65 * input.brake * dt);
    }
  } else {
    if (kart.speed > 0) {
      kart.speed = Math.max(0, kart.speed - PHYSICS.coastDecel * dt);
    } else if (kart.speed < 0) {
      kart.speed = Math.min(0, kart.speed + PHYSICS.coastDecel * 1.6 * dt);
    }
  }

  // Smoothly decelerate back down to topSpeed after boost ends or when entering off-road
  if (kart.speed > topSpeed) {
    const decel = kart.offroad && !isBoost && !isStar ? PHYSICS.offroadDecel : PHYSICS.coastDecel * 2.4;
    kart.speed = Math.max(topSpeed, kart.speed - decel * dt);
  }

  // Drift Initiation, Holding & Mini-Turbo Release
  const canDrift = kart.speed > PHYSICS.maxSpeed * 0.44 && !kart.offroad;
  if (input.drift && canDrift) {
    if (!kart.drifting) {
      if (Math.abs(steerInput) > 0.12) {
        kart.drifting = true;
        kart.driftDir = steerInput > 0 ? 1 : -1;
        kart.driftCharge = 0;
        kart.driftTier = 0;
        kart.hopVy = 210; // signature kart drift hop!
        kart.driftCount++;
        if (kart.isPlayer && audio) audio.playHop();
      }
    } else {
      // Charge builds faster when leaning into the turn
      const leaningIn = steerInput * kart.driftDir > 0 ? 1.28 : 0.72;
      const curveBonus = Math.abs(seg.curve) > 1.5 ? 1.18 : 1.0;
      kart.driftCharge += dt * leaningIn * curveBonus;

      let newTier = 0;
      for (let t = 0; t < DRIFT_TIERS.length; t++) {
        if (kart.driftCharge >= DRIFT_TIERS[t].threshold) {
          newTier = t + 1;
        }
      }
      if (newTier > kart.driftTier) {
        kart.driftTier = newTier;
        if (kart.isPlayer && audio) audio.playDriftTier(newTier);
      }
    }
  } else if (kart.drifting) {
    // Release drift -> fire Mini-Turbo if charged!
    if (kart.driftTier > 0) {
      const tier = DRIFT_TIERS[kart.driftTier - 1];
      triggerBoost(kart, tier.boostTime, tier.boostPower, audio, kart.isPlayer);
      kart.miniTurboCount++;
      if (kart.isPlayer) {
        state.addBanner(`${tier.label}!`, tier.color, 1.0);
      }
    }
    kart.drifting = false;
    kart.driftDir = 0;
    kart.driftCharge = 0;
    kart.driftTier = 0;
  }

  // Lateral Steering & Centrifugal Curve Drift
  const steerSpeedScale = 0.25 + clamp(Math.abs(kart.speed) / PHYSICS.maxSpeed, 0, 1.15) * 0.9;
  const reverseSign = kart.speed < -50 ? -1 : 1;

  if (kart.drifting) {
    const lateral = (kart.driftDir * PHYSICS.driftSteerBase + steerInput * PHYSICS.driftSteerMod) * steerSpeedScale;
    kart.x += lateral * dt;
    kart.steer = clamp(kart.driftDir * 0.85 + steerInput * 0.35, -1.2, 1.2);
  } else {
    kart.x += steerInput * PHYSICS.steerRate * steerSpeedScale * reverseSign * dt;
    kart.steer = steerInput;
  }

  // Centrifugal force pushes kart toward outside of curved road
  const centFactor = kart.drifting ? PHYSICS.driftCentrifugal : PHYSICS.centrifugal;
  const curvePush = seg.curve * speedRatio * speedRatio * centFactor * dt;
  kart.x -= curvePush;

  // Visual kart lean/tilt
  const targetTilt = kart.drifting
    ? kart.driftDir * 0.72 + steerInput * 0.22
    : steerInput * 0.48;
  kart.visualTilt += (targetTilt - kart.visualTilt) * Math.min(1, dt * 11);

  // Outer track boundary bounce
  if (Math.abs(kart.x) > PHYSICS.offroadLimit) {
    kart.x = Math.sign(kart.x) * PHYSICS.offroadLimit;
    kart.speed *= 0.84;
    if (kart.isPlayer && audio && kart.bumpCooldown <= 0) {
      audio.playBump();
      kart.bumpCooldown = 0.35;
    }
  }

  // Wheel rotation
  kart.wheelSpin += (kart.speed / 1200) * dt;

  // Boost pad detection
  if (seg.boostPad && kart.x >= seg.boostPad.xMin && kart.x <= seg.boostPad.xMax) {
    if (kart.boostTimer < 0.75) {
      triggerBoost(kart, 1.15, 1.32, audio, kart.isPlayer);
      if (kart.isPlayer) state.addBanner('BOOST PAD!', '#38bdf8', 0.85);
    }
  }

  // Collidable roadside hazards (tire walls / cones)
  if (seg.hazards.length > 0 && kart.bumpCooldown <= 0) {
    for (const haz of seg.hazards) {
      if (Math.abs(kart.x - haz.x) < PHYSICS.kartRadiusX + haz.radiusX) {
        if (!isStar) {
          if (kart.shieldTimer > 0) {
            kart.shieldTimer = 0;
            if (kart.isPlayer && audio) audio.playShieldBreak();
          } else {
            kart.speed *= 0.54;
            kart.x += (kart.x < haz.x ? -0.32 : 0.32);
            kart.hopVy = 180;
            if (kart.isPlayer && audio) audio.playBump();
            if (kart.isPlayer) state.addBanner('TIRE WALL!', '#f97316', 0.9);
          }
        }
        state.spawnBurst(haz.x, kart.z, '#fb923c', 10);
        kart.bumpCooldown = 0.45;
      }
    }
  }

  // Emit drift sparks & offroad dust particles for player & nearby karts
  if (state.particles) {
    if (kart.drifting && kart.speed > 5500) {
      const sparkColor =
        kart.driftTier === 3
          ? '#f472b6'
          : kart.driftTier === 2
            ? '#fb923c'
            : kart.driftTier === 1
              ? '#38bdf8'
              : '#cbd5e1';
      state.spawnDriftParticle(kart, sparkColor, kart.driftTier > 0);
    } else if (kart.offroad && kart.speed > 3200) {
      state.spawnDustParticle(kart, track.palette.offroadDust);
    }
  }

  advanceTrackPosition(kart, dt, track, state, audio);
}

function advanceTrackPosition(kart, dt, track, state, audio) {
  const prevZ = kart.z;
  const dz = kart.speed * dt;
  kart.z += dz;

  // Wrap z into [0, trackLength)
  let crossedFinishForward = false;
  let crossedFinishBackward = false;

  if (kart.z >= track.trackLength) {
    kart.z -= track.trackLength;
    crossedFinishForward = true;
  } else if (kart.z < 0) {
    kart.z += track.trackLength;
    crossedFinishBackward = true;
  }

  // Track midpoint checkpoint (prevents reverse-crossing lap exploits)
  const mid = track.trackLength * 0.5;
  if (prevZ < mid && kart.z >= mid && !crossedFinishBackward) {
    kart.passedMidpoint = true;
  }

  // Continuous progress accumulator for accurate 1st-8th ranking
  kart.totalProgress += dz;
  if (kart.totalProgress > kart.maxProgress) {
    kart.maxProgress = kart.totalProgress;
  }

  if (crossedFinishForward && kart.passedMidpoint && !kart.finished) {
    const lapTime = state.raceTime - kart.lapStartTime;
    kart.lapTimes.push(lapTime);
    if (lapTime < kart.bestLap) kart.bestLap = lapTime;
    kart.lapStartTime = state.raceTime;
    kart.passedMidpoint = false;

    if (kart.lap >= TOTAL_LAPS) {
      kart.finished = true;
      kart.finishTime = state.raceTime;
      kart.drifting = false;
      kart.driftTier = 0;
      if (kart.isPlayer) {
        if (audio) audio.playFinish(kart.rank);
        state.onPlayerFinish(kart);
      }
    } else {
      kart.lap += 1;
      if (kart.isPlayer) {
        const isFinal = kart.lap === TOTAL_LAPS;
        if (audio) audio.playLap(isFinal);
        state.addBanner(isFinal ? 'FINAL LAP!' : `LAP ${kart.lap} / ${TOTAL_LAPS}`, isFinal ? '#facc15' : '#38bdf8', 1.9);
      }
    }
  }
}

export function resolveKartCollisions(karts, track, state, audio) {
  const halfLen = track.trackLength * 0.5;

  for (let i = 0; i < karts.length; i++) {
    const a = karts[i];
    for (let j = i + 1; j < karts.length; j++) {
      const b = karts[j];
      if (a.resetTimer > 0 || b.resetTimer > 0) continue;

      let dz = b.z - a.z;
      if (dz > halfLen) dz -= track.trackLength;
      if (dz < -halfLen) dz += track.trackLength;

      if (Math.abs(dz) > PHYSICS.kartRadiusZ) continue;

      const dx = b.x - a.x;
      const minDx = PHYSICS.kartRadiusX * 1.95;
      if (Math.abs(dx) >= minDx) continue;

      // Rainbow Turbo star knockout!
      if (a.starTimer > 0 && b.starTimer <= 0) {
        hitKart(b, 'star', state, audio);
        b.x += (dx >= 0 ? 0.35 : -0.35);
        continue;
      }
      if (b.starTimer > 0 && a.starTimer <= 0) {
        hitKart(a, 'star', state, audio);
        a.x += (dx >= 0 ? -0.35 : 0.35);
        continue;
      }

      // Elastic lateral push apart + slight speed transfer
      const pushDir = dx === 0 ? (i % 2 === 0 ? 1 : -1) : Math.sign(dx);
      const overlap = (minDx - Math.abs(dx)) * 0.55;
      a.x = clamp(a.x - pushDir * overlap, -PHYSICS.offroadLimit, PHYSICS.offroadLimit);
      b.x = clamp(b.x + pushDir * overlap, -PHYSICS.offroadLimit, PHYSICS.offroadLimit);

      const avgSpeed = (a.speed + b.speed) * 0.5;
      a.speed = a.speed * 0.72 + avgSpeed * 0.24;
      b.speed = b.speed * 0.72 + avgSpeed * 0.24;

      if ((a.isPlayer || b.isPlayer) && a.bumpCooldown <= 0 && b.bumpCooldown <= 0) {
        if (audio) audio.playBump();
        state.spawnBurst((a.x + b.x) * 0.5, a.z, '#fde047', 8);
        a.bumpCooldown = 0.28;
        b.bumpCooldown = 0.28;
      }
    }
  }
}

export function updateRankings(karts) {
  const sorted = [...karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  for (let i = 0; i < sorted.length; i++) {
    sorted[i].rank = i + 1;
  }
  return sorted;
}
