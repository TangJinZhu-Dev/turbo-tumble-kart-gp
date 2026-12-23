// Item box pickups, position-weighted roulette, item activation,
// homing Bubble Blast projectiles, Oil Slick traps, and hazard threat alerts.

import {
  clamp,
  ITEM_TYPES,
  ITEM_WEIGHTS_BY_RANK,
  PHYSICS,
} from './constants.js';
import { hitKart, triggerBoost } from './kart.js';

function rollItemForRank(rank, rng) {
  const idx = clamp(rank - 1, 0, ITEM_WEIGHTS_BY_RANK.length - 1);
  const weights = ITEM_WEIGHTS_BY_RANK[idx];
  const entries = Object.entries(weights);
  let total = 0;
  for (const [, w] of entries) total += w;
  let pick = rng() * total;
  for (const [id, w] of entries) {
    pick -= w;
    if (pick <= 0) return id;
  }
  return 'turbo_juice';
}

function forwardDelta(fromZ, toZ, trackLength) {
  let dz = toZ - fromZ;
  if (dz < 0) dz += trackLength;
  return dz;
}

export function updateItemBoxes(track, karts, dt, rng, state, audio) {
  const halfLen = track.trackLength * 0.5;

  for (const box of track.itemBoxes) {
    box.bobPhase += dt * 3.1;
    if (!box.active) {
      box.respawnTimer -= dt;
      if (box.respawnTimer <= 0) {
        box.active = true;
        box.respawnTimer = 0;
      }
      continue;
    }

    // Check pickup collision with each kart
    for (const kart of karts) {
      if (kart.finished || kart.resetTimer > 0) continue;
      let dz = kart.z - box.z;
      if (dz > halfLen) dz -= track.trackLength;
      if (dz < -halfLen) dz += track.trackLength;

      if (Math.abs(dz) < 260 && Math.abs(kart.x - box.x) < 0.34) {
        box.active = false;
        box.respawnTimer = 5.0;
        state.spawnBurst(box.x, box.z, '#fde047', 16);

        if (!kart.item && kart.itemRouletteTimer <= 0) {
          kart.pendingItem = rollItemForRank(kart.rank, rng);
          kart.itemRouletteTimer = kart.isPlayer ? 1.05 : 0.45;
          kart.itemsPicked++;
          if (kart.isPlayer && audio) audio.playItemPickup();
        }
        break;
      }
    }
  }

  // Advance roulette timers for karts
  for (const kart of karts) {
    if (kart.itemRouletteTimer > 0) {
      const prevTick = Math.floor(kart.itemRouletteTimer * 12);
      kart.itemRouletteTimer = Math.max(0, kart.itemRouletteTimer - dt);
      const nextTick = Math.floor(kart.itemRouletteTimer * 12);
      if (kart.isPlayer && audio && prevTick !== nextTick && kart.itemRouletteTimer > 0) {
        audio.playRouletteTick();
      }
      if (kart.itemRouletteTimer === 0 && kart.pendingItem) {
        kart.item = kart.pendingItem;
        kart.pendingItem = null;
        if (kart.isPlayer) {
          const def = ITEM_TYPES[kart.item];
          if (audio) audio.playItemReady();
          state.addBanner(`${def.name.toUpperCase()} READY!`, def.color, 1.35);
        }
      }
    }
  }
}

export function useKartItem(kart, track, state, audio) {
  if (!kart.item || kart.itemRouletteTimer > 0 || kart.finished || kart.spinTimer > 0) {
    return false;
  }

  const itemId = kart.item;
  kart.item = null;
  kart.itemsUsed++;

  if (itemId === 'turbo_juice') {
    triggerBoost(kart, 1.75, 1.38, audio, kart.isPlayer);
    state.spawnBurst(kart.x, kart.z, '#ff6b35', 18);
    if (kart.isPlayer) {
      state.addBanner('TURBO JUICE BOOST!', '#ff6b35', 1.2);
    }
    return true;
  }

  if (itemId === 'bubble_shield') {
    kart.shieldTimer = PHYSICS.shieldDuration;
    state.spawnBurst(kart.x, kart.z, '#2dd4bf', 18);
    if (kart.isPlayer && audio) audio.playShieldUp();
    if (kart.isPlayer) {
      state.addBanner('BUBBLE SHIELD ACTIVE!', '#2dd4bf', 1.25);
    }
    return true;
  }

  if (itemId === 'rainbow_turbo') {
    kart.starTimer = PHYSICS.starDuration;
    triggerBoost(kart, PHYSICS.starDuration, 1.34, audio, kart.isPlayer);
    state.spawnBurst(kart.x, kart.z, '#ec4899', 24);
    if (kart.isPlayer && audio) audio.playRainbowStar();
    if (kart.isPlayer) {
      state.addBanner('RAINBOW TURBO! INVINCIBLE!', '#f472b6', 1.7);
    }
    return true;
  }

  if (itemId === 'oil_slick') {
    const dropZ = (kart.z - 360 + track.trackLength) % track.trackLength;
    state.oilSlicks.push({
      ownerId: kart.id,
      x: clamp(kart.x, -0.92, 0.92),
      z: dropZ,
      life: 24.0,
      graceTimer: 0.4,
    });
    if (state.oilSlicks.length > 18) state.oilSlicks.shift();
    if (kart.isPlayer && audio) audio.playOilDrop();
    if (kart.isPlayer) {
      state.addBanner('OIL SLICK DROPPED!', '#a78bfa', 1.0);
    }
    return true;
  }

  if (itemId === 'bubble_blast') {
    // Pick nearest rival ahead as homing target
    let targetId = null;
    let minAhead = 22000;
    for (const other of state.karts) {
      if (other === kart || other.finished) continue;
      const dz = forwardDelta(kart.z, other.z, track.trackLength);
      if (dz > 200 && dz < minAhead) {
        minAhead = dz;
        targetId = other.id;
      }
    }
    state.projectiles.push({
      type: 'bubble_blast',
      ownerId: kart.id,
      targetId,
      x: kart.x,
      z: (kart.z + 320) % track.trackLength,
      speed: Math.max(kart.speed + 6800, PHYSICS.maxSpeed * 1.55),
      life: 6.5,
      pulse: 0,
    });
    if (kart.isPlayer && audio) audio.playBubbleFire();
    if (kart.isPlayer) {
      state.addBanner('BUBBLE BLAST FIRED!', '#38bdf8', 1.1);
    }
    return true;
  }

  if (itemId === 'thunder_cloud') {
    state.lightningFlash = 0.85;
    if (audio) audio.playLightning();
    let hitCount = 0;
    for (const other of state.karts) {
      if (other === kart || other.finished) continue;
      if (other.rank < kart.rank || kart.rank === 1) {
        if (hitKart(other, 'lightning', state, audio)) hitCount++;
      }
    }
    if (kart.isPlayer) {
      state.addBanner(`THUNDER CLOUD! ZAPPED ${hitCount} RIVALS!`, '#facc15', 1.6);
    } else {
      state.addBanner(`${kart.profile.name.toUpperCase()} CAST THUNDER CLOUD!`, '#facc15', 1.5);
    }
    return true;
  }

  return false;
}

export function updateWorldItems(track, karts, state, dt, audio) {
  const halfLen = track.trackLength * 0.5;

  // Update Oil Slick hazards
  for (let i = state.oilSlicks.length - 1; i >= 0; i--) {
    const oil = state.oilSlicks[i];
    oil.life -= dt;
    if (oil.graceTimer > 0) oil.graceTimer = Math.max(0, oil.graceTimer - dt);
    if (oil.life <= 0) {
      state.oilSlicks.splice(i, 1);
      continue;
    }

    let consumed = false;
    for (const kart of karts) {
      if (kart.finished || kart.resetTimer > 0 || kart.spinTimer > 0) continue;
      if (oil.graceTimer > 0 && kart.id === oil.ownerId) continue;

      let dz = kart.z - oil.z;
      if (dz > halfLen) dz -= track.trackLength;
      if (dz < -halfLen) dz += track.trackLength;

      if (Math.abs(dz) < 210 && Math.abs(kart.x - oil.x) < 0.30) {
        hitKart(kart, 'oil', state, audio);
        consumed = true;
        break;
      }
    }
    if (consumed) {
      state.oilSlicks.splice(i, 1);
    }
  }

  // Update Bubble Blast projectiles
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const proj = state.projectiles[i];
    proj.life -= dt;
    proj.pulse += dt * 10;
    if (proj.life <= 0) {
      state.projectiles.splice(i, 1);
      continue;
    }

    // Advance along track
    proj.z = (proj.z + proj.speed * dt) % track.trackLength;

    // Gentle homing toward target kart
    if (proj.targetId) {
      const target = karts.find((k) => k.id === proj.targetId);
      if (target && !target.finished) {
        const dz = forwardDelta(proj.z, target.z, track.trackLength);
        if (dz < 14000) {
          proj.x += clamp(target.x - proj.x, -1, 1) * dt * 2.6;
        }
      }
    }
    proj.x = clamp(proj.x, -1.05, 1.05);

    // Check hit against any kart except owner
    let hit = false;
    for (const kart of karts) {
      if (kart.id === proj.ownerId || kart.finished || kart.resetTimer > 0) continue;
      let dz = kart.z - proj.z;
      if (dz > halfLen) dz -= track.trackLength;
      if (dz < -halfLen) dz += track.trackLength;

      if (Math.abs(dz) < 260 && Math.abs(kart.x - proj.x) < 0.34) {
        hitKart(kart, 'bubble', state, audio);
        state.spawnBurst(proj.x, proj.z, '#38bdf8', 22);
        hit = true;
        break;
      }
    }
    if (hit) {
      state.projectiles.splice(i, 1);
    }
  }

  // Compute rear incoming projectile warning for player HUD
  state.rearWarning = null;
  const player = karts.find((k) => k.isPlayer);
  if (player && !player.finished) {
    for (const proj of state.projectiles) {
      if (proj.ownerId === player.id) continue;
      const distBehind = forwardDelta(proj.z, player.z, track.trackLength);
      if (distBehind > 100 && distBehind < 4200) {
        state.rearWarning = {
          x: clamp(proj.x - player.x, -1, 1),
          urgency: 1 - distBehind / 4200,
        };
        break;
      }
    }
  }
}
