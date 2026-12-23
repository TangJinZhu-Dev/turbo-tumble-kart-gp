// AI controller for 7 personality-driven rival karts (with subtle rubber-banding,
// curve drifting, item/boost seeking, hazard dodging, and tactical item use)
// plus an Autopilot driver used by ?autotest=1 and post-finish victory cruise.

import { clamp, PHYSICS, SEG_LEN, TOTAL_LAPS } from './constants.js';

function wrappedAheadDelta(fromZ, toZ, trackLength) {
  let d = toZ - fromZ;
  if (d < 0) d += trackLength;
  return d;
}

export function computeAiInput(kart, player, track, state, dt, rng) {
  const segIndex = Math.floor(kart.z / SEG_LEN) % track.segCount;
  const lookNear = track.segments[(segIndex + 4) % track.segCount];
  const lookMid = track.segments[(segIndex + 10) % track.segCount];
  const lookFar = track.segments[(segIndex + 18) % track.segCount];

  const avgCurve = (lookNear.curve * 0.4 + lookMid.curve * 0.4 + lookFar.curve * 0.2);

  // Periodic racing-line variation
  kart.aiLaneTimer -= dt;
  if (kart.aiLaneTimer <= 0) {
    kart.aiLaneTimer = 0.7 + rng() * 1.4;
    let preferredX = kart.aiBias;

    // Apex hugging on curves based on personality
    if (Math.abs(avgCurve) > 1.8) {
      const apexSide = avgCurve > 0 ? 0.48 : -0.48;
      const apexStrength = kart.profile.personality === 'apex' ? 1.0 : 0.72;
      preferredX = apexSide * apexStrength + (rng() - 0.5) * 0.16;
    } else {
      preferredX = (rng() - 0.5) * 1.05;
    }
    kart.aiTargetX = clamp(preferredX, -0.78, 0.78);
  }

  let targetX = kart.aiTargetX;
  let aimingShortcut = false;

  // Occasionally dive into discoverable inside-apex shortcuts for racing depth!
  for (let step = 1; step <= 16; step++) {
    const seg = track.segments[(segIndex + step) % track.segCount];
    if (seg.shortcutRamp) {
      const wantsShortcut =
        kart.profile.personality === 'apex' ||
        kart.profile.personality === 'overtaker' ||
        (kart.profile.personality === 'booster' && kart.lap >= 2);
      if (wantsShortcut && Math.abs(kart.x - seg.shortcutRamp.xCenter) < 1.15) {
        targetX = seg.shortcutRamp.xCenter;
        aimingShortcut = true;
        break;
      }
    }
  }

  // Seek boost pads ahead
  if (!aimingShortcut) {
    for (let step = 2; step <= 14; step++) {
      const seg = track.segments[(segIndex + step) % track.segCount];
      if (seg.boostPad) {
        if (kart.profile.personality === 'booster' || Math.abs(kart.x - seg.boostPad.xCenter) < 0.65) {
          targetX = seg.boostPad.xCenter;
          break;
        }
      }
    }
  }

  // Seek active item boxes when slot is empty
  if (!kart.item && kart.itemRouletteTimer <= 0) {
    let bestBox = null;
    let bestDist = 14 * SEG_LEN;
    for (const box of track.itemBoxes) {
      if (!box.active) continue;
      const dz = wrappedAheadDelta(kart.z, box.z, track.trackLength);
      if (dz > 120 && dz < bestDist) {
        const lateralCost = Math.abs(box.x - kart.x);
        if (lateralCost < (kart.profile.personality === 'tactician' ? 1.1 : 0.75)) {
          bestDist = dz;
          bestBox = box;
        }
      }
    }
    if (bestBox) targetX = bestBox.x;
  }

  // Dodge roadside hazards & oil slicks directly ahead
  for (let step = 1; step <= 9; step++) {
    const seg = track.segments[(segIndex + step) % track.segCount];
    for (const haz of seg.hazards) {
      if (Math.abs(targetX - haz.x) < 0.36) {
        targetX = haz.x > 0 ? haz.x - 0.55 : haz.x + 0.55;
      }
    }
  }
  if (state.oilSlicks) {
    for (const oil of state.oilSlicks) {
      const dz = wrappedAheadDelta(kart.z, oil.z, track.trackLength);
      if (dz > 80 && dz < 1600 && Math.abs(targetX - oil.x) < 0.36) {
        targetX = oil.x > 0 ? oil.x - 0.62 : oil.x + 0.62;
      }
    }
  }

  // Overtake slower kart immediately ahead
  for (const other of state.karts) {
    if (other === kart) continue;
    const dz = wrappedAheadDelta(kart.z, other.z, track.trackLength);
    if (dz > 150 && dz < 1200 && Math.abs(other.x - kart.x) < 0.38) {
      if (other.speed < kart.speed + 500 || kart.profile.personality === 'overtaker') {
        targetX = other.x > 0 ? clamp(other.x - 0.56, -0.82, 0.82) : clamp(other.x + 0.56, -0.82, 0.82);
        break;
      }
    }
  }

  targetX = aimingShortcut ? clamp(targetX, -1.16, 1.16) : clamp(targetX, -0.84, 0.84);

  // Proportional steering + curve feedforward
  const xError = targetX - kart.x;
  let steer = clamp(xError * 2.15 + avgCurve * 0.16, -1, 1);

  // AI corner drifting for visual spectacle & realistic mini-turbo bursts
  let drift = false;
  if (!kart.drifting) {
    if (
      Math.abs(avgCurve) >= 2.65 &&
      kart.speed > PHYSICS.maxSpeed * 0.68 &&
      Math.abs(kart.x) < 0.82 &&
      rng() < kart.profile.driftSkill * dt * 2.4
    ) {
      kart.aiDriftHold = 0.75 + rng() * 0.85;
      steer = avgCurve > 0 ? 0.75 : -0.75;
      drift = true;
    }
  } else {
    kart.aiDriftHold -= dt;
    if (kart.aiDriftHold > 0 && Math.abs(kart.x) < 0.92 && Math.abs(avgCurve) > 1.0) {
      drift = true;
      // Modulate drift line toward targetX
      steer = clamp(xError * 1.6, -1, 1);
    } else {
      drift = false; // release for mini-turbo!
    }
  }

  // Subtle rubber-banding relative to player progress (keeps pack competitive without feeling fake)
  let speedMul = 1.0;
  if (player && !player.finished && !kart.finished) {
    const gap = kart.totalProgress - player.totalProgress;
    if (gap > 16000) {
      // Far ahead of player: ease off gently (max -7.5%)
      speedMul -= clamp((gap - 16000) / 140000, 0, 0.075);
    } else if (gap < -12000) {
      // Behind player: gentle catch-up boost (max +8.5%)
      speedMul += clamp((-gap - 12000) / 110000, 0, 0.085);
    }
  }

  // Frost ("closer" personality) surges on final lap
  if (kart.profile.personality === 'closer' && kart.lap === TOTAL_LAPS) {
    speedMul += 0.035;
  }

  // Decide when AI uses held item
  let useItem = false;
  if (kart.item && kart.itemRouletteTimer <= 0 && !kart.finished) {
    kart.aiItemDelay -= dt;
    if (kart.aiItemDelay <= 0) {
      const id = kart.item;
      if (id === 'turbo_juice' || id === 'rainbow_turbo' || id === 'bubble_shield' || id === 'thunder_cloud') {
        useItem = true;
      } else if (id === 'oil_slick') {
        // Drop when someone is close behind, or on straight
        useItem = rng() < 0.65;
      } else if (id === 'bubble_blast') {
        // Fire if a rival is ahead within 4500 units
        const hasTarget = state.karts.some((o) => {
          if (o === kart) return false;
          const dz = wrappedAheadDelta(kart.z, o.z, track.trackLength);
          return dz > 300 && dz < 4800;
        });
        useItem = hasTarget || rng() < 0.25;
      }
      if (useItem) {
        kart.aiItemDelay = 1.5 + rng() * 2.2;
      } else {
        kart.aiItemDelay = 0.5;
      }
    }
  }

  return {
    throttle: 1.0,
    brake: 0,
    steer,
    drift,
    useItem,
    reset: false,
    speedMul,
  };
}

// Skilled autopilot for ?autotest=1 and post-finish player cruise.
// Deliberately drifts corners for mini-turbos, collects item boxes, and uses items.
export function computeAutopilotInput(kart, track, state, dt) {
  const segIndex = Math.floor(kart.z / SEG_LEN) % track.segCount;
  const lookNear = track.segments[(segIndex + 3) % track.segCount];
  const lookMid = track.segments[(segIndex + 9) % track.segCount];
  const lookFar = track.segments[(segIndex + 16) % track.segCount];
  const avgCurve = lookNear.curve * 0.45 + lookMid.curve * 0.35 + lookFar.curve * 0.2;

  let targetX = 0;
  let aimingShortcut = false;

  // Take discoverable apex shortcut ramps when approaching
  for (let step = 0; step <= 24; step++) {
    const seg = track.segments[(segIndex + step) % track.segCount];
    if (seg.shortcutRamp) {
      targetX = seg.shortcutRamp.xCenter;
      aimingShortcut = true;
      break;
    }
  }

  // Seek active item box when empty
  if (!aimingShortcut && !kart.item && kart.itemRouletteTimer <= 0) {
    let bestBox = null;
    let bestDist = 18 * SEG_LEN;
    for (const box of track.itemBoxes) {
      if (!box.active) continue;
      const dz = wrappedAheadDelta(kart.z, box.z, track.trackLength);
      if (dz > 120 && dz < bestDist) {
        bestDist = dz;
        bestBox = box;
      }
    }
    if (bestBox) targetX = bestBox.x;
  } else if (!aimingShortcut) {
    // Seek boost pads
    for (let step = 2; step <= 14; step++) {
      const seg = track.segments[(segIndex + step) % track.segCount];
      if (seg.boostPad) {
        targetX = seg.boostPad.xCenter;
        break;
      }
    }
  }

  // Dodge oil slicks and roadside hazards
  for (let step = 1; step <= 8; step++) {
    const seg = track.segments[(segIndex + step) % track.segCount];
    for (const haz of seg.hazards) {
      if (Math.abs(targetX - haz.x) < 0.38) {
        targetX = haz.x > 0 ? haz.x - 0.55 : haz.x + 0.55;
      }
    }
  }
  if (state.oilSlicks) {
    for (const oil of state.oilSlicks) {
      const dz = wrappedAheadDelta(kart.z, oil.z, track.trackLength);
      if (dz > 80 && dz < 1500 && Math.abs(targetX - oil.x) < 0.38) {
        targetX = oil.x > 0 ? oil.x - 0.62 : oil.x + 0.62;
      }
    }
  }

  targetX = aimingShortcut ? clamp(targetX, -1.12, 1.12) : clamp(targetX, -0.76, 0.76);
  const xError = targetX - kart.x;
  let steer = clamp(xError * 2.3 + avgCurve * 0.17, -1, 1);

  // Actively drift on curves until at least Tier 1/2 charges, then release for mini-turbo
  let drift = false;
  if (aimingShortcut) {
    drift = false; // clean direct line into shortcut ramp
  } else if (!kart.drifting) {
    if (Math.abs(avgCurve) >= 2.0 && kart.speed > PHYSICS.maxSpeed * 0.58 && Math.abs(kart.x) < 0.65) {
      drift = true;
      steer = avgCurve > 0 ? 0.85 : -0.85;
    }
  } else {
    if (kart.driftTier >= 1 && (Math.abs(avgCurve) < 1.5 || kart.driftCharge > 1.15 || Math.abs(kart.x) > 0.78)) {
      drift = false; // release to trigger mini-turbo!
    } else if (Math.abs(kart.x) > 0.88) {
      drift = false;
    } else {
      drift = true;
      steer = clamp(xError * 1.5 + kart.driftDir * 0.35, -1, 1);
    }
  }

  // Use collected items promptly once roulette completes
  const useItem = Boolean(kart.item && kart.itemRouletteTimer <= 0 && !kart.finished);

  return {
    throttle: 1.0,
    brake: 0,
    steer,
    drift,
    useItem,
    reset: false,
    speedMul: 1.02,
  };
}
