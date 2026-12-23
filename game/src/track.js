// Procedural pseudo-3D track generator for all 3 circuits, with hills, curves,
// boost pads, item box rows, roadside hazards, props, and closed-loop 2D minimap geometry.

import {
  createRng,
  easeInOut,
  RUMBLE_LENGTH,
  SEG_LEN,
  TRACKS,
} from './constants.js';

function makeSegment(index, y1, y2, curve, palette) {
  const alt = Math.floor(index / RUMBLE_LENGTH) % 2;
  return {
    index,
    p1: { world: { x: 0, y: y1, z: index * SEG_LEN }, camera: {}, screen: {} },
    p2: { world: { x: 0, y: y2, z: (index + 1) * SEG_LEN }, camera: {}, screen: {} },
    curve,
    color: {
      road: alt ? palette.roadDark : palette.roadLight,
      verge: alt ? palette.vergeDark : palette.vergeLight,
      grass: alt ? palette.grassDark : palette.grassLight,
      curb: alt ? palette.curbDark : palette.curbLight,
      lane: alt ? null : palette.lane,
    },
    isStartFinish: false,
    isGridZone: false,
    boostPad: null,     // { xMin, xMax, xCenter }
    shortcutRamp: null, // { id, side, xMin, xMax, xCenter, isEntry, isExit, label }
    props: [],          // Static decorative roadside sprites
    hazards: [],        // Collidable tire walls & traffic cones
    clip: 0,
  };
}

function addRoadSection(segments, palette, enter, hold, leave, curve, yDelta) {
  const startY = segments.length > 0 ? segments[segments.length - 1].p2.world.y : 0;
  const endY = startY + yDelta * SEG_LEN;
  const total = enter + hold + leave;

  for (let n = 0; n < enter; n++) {
    const t = n / enter;
    const prevY = segments.length > 0 ? segments[segments.length - 1].p2.world.y : 0;
    const nextY = easeInOut(startY, endY, (n + 1) / total);
    segments.push(makeSegment(segments.length, prevY, nextY, easeInOut(0, curve, t), palette));
  }
  for (let n = 0; n < hold; n++) {
    const prevY = segments.length > 0 ? segments[segments.length - 1].p2.world.y : 0;
    const nextY = easeInOut(startY, endY, (enter + n + 1) / total);
    segments.push(makeSegment(segments.length, prevY, nextY, curve, palette));
  }
  for (let n = 0; n < leave; n++) {
    const t = n / leave;
    const prevY = segments.length > 0 ? segments[segments.length - 1].p2.world.y : 0;
    const nextY = easeInOut(startY, endY, (enter + hold + n + 1) / total);
    segments.push(makeSegment(segments.length, prevY, nextY, easeInOut(curve, 0, t), palette));
  }
}

// Track geometry blueprints: [enter, hold, leave, curve, hillDelta]
// Hill deltas always sum to 0 so elevation loops seamlessly!
const BLUEPRINTS = {
  sunset: [
    // Opening straight + start/finish showcase
    [12, 48, 12, 0, 0],
    // Gentle ocean right sweep + slight climb
    [22, 65, 22, 2.2, 18],
    // Coastal crest straight
    [14, 34, 14, 0, -6],
    // Flowing left curve downhill
    [24, 72, 24, -2.9, -20],
    // Beachfront chicane S-bend
    [16, 32, 16, 2.4, 8],
    [16, 36, 16, -2.2, 10],
    // Lighthouse hill climb + wide right hairpin
    [24, 78, 24, 3.6, 22],
    // Fast downhill straight with boost strips
    [15, 58, 15, 0, -24],
    // Twin palm sweep left
    [22, 66, 22, -3.1, 14],
    // Rolling sea-breeze ridge
    [18, 42, 18, 1.8, -14],
    // Sweeping final right turn onto home straight
    [24, 68, 24, 3.0, -8],
    // Home straight into checkered flag
    [14, 52, 14, 0, 0],
  ],
  neon: [
    // Neon grid straight
    [10, 44, 10, 0, 0],
    // Sharp cyber right turn + overpass ramp up
    [18, 56, 18, 3.8, 30],
    // Elevated skyway S-bend
    [14, 36, 14, -3.4, -10],
    [14, 38, 14, 3.5, 12],
    // Plunging tunnel straight
    [12, 50, 12, 0, -36],
    // Hard neon left hairpin
    [20, 68, 20, -4.4, 14],
    // High-speed metro straight
    [12, 46, 12, 0.7, 18],
    // Technical double-apex chicane
    [14, 34, 14, 4.1, -12],
    [14, 38, 14, -4.2, -16],
    // Uptown sweeping right climb
    [20, 64, 20, 3.6, 26],
    // Final downhill neon chute + left bend
    [18, 50, 18, -3.0, -26],
    // Home straight
    [12, 50, 12, 0, 0],
  ],
  alpine: [
    // Alpine lodge straight
    [10, 42, 10, 0, 0],
    // Steep mountain climb + left sweep
    [20, 62, 20, -3.6, 36],
    // Ridge rollercoaster right hairpin
    [18, 58, 18, 4.8, -18],
    // Glacier dip straight
    [12, 38, 12, 0, -28],
    // Fast frosted pine S-curves
    [16, 38, 16, -4.2, 24],
    [16, 42, 16, 4.4, 20],
    // Summit crest drop
    [14, 44, 14, -1.6, -42],
    // Hairpin switchback left
    [20, 66, 20, -5.0, 18],
    // High-altitude right sweeper
    [20, 62, 20, 4.5, 14],
    // Avalanche chute downhill
    [14, 52, 14, -2.2, -32],
    // Final tight right + climb to lodge
    [18, 52, 18, 3.8, 8],
    // Home straight
    [12, 48, 12, 0, 0],
  ],
};

function populateScenery(segments, trackConfig, rng) {
  const total = segments.length;
  const theme = trackConfig.theme;

  // Start / finish & grid markings
  for (let i = 0; i < 4; i++) {
    segments[i].isStartFinish = true;
  }
  for (let i = total - 24; i < total; i++) {
    segments[i].isGridZone = true;
  }

  // Grandstands & Race Gantry around start/finish (both sides!)
  segments[1].props.push({ type: 'gantry', x: 0, scale: 1.0 });
  for (let i = total - 26; i < total - 2; i += 6) {
    segments[i].props.push({ type: 'grandstand', x: -2.05, scale: 1.05, side: -1 });
    segments[i].props.push({ type: 'grandstand', x: 2.05, scale: 1.05, side: 1 });
  }
  for (let i = 6; i < 36; i += 7) {
    segments[i].props.push({ type: 'grandstand', x: -2.05, scale: 1.0, side: -1 });
    segments[i].props.push({ type: 'grandstand', x: 2.05, scale: 1.0, side: 1 });
  }

  // Trackside scenery every few segments
  const billboardTexts =
    theme === 'sunset'
      ? ['TURBO GP', 'SUNSET BAY', 'DRIFT PRO', 'NITRO JUICE', 'COAST CUP']
      : theme === 'neon'
        ? ['NEON METRO', 'CYBER DRIFT', 'HYPER BOOST', 'TURBO 2099', 'SYNTH GP']
        : ['ALPINE CUP', 'FROST PEAK', 'DRIFT KING', 'TURBO PINE', 'ICE NITRO'];

  for (let i = 10; i < total - 28; i++) {
    const seg = segments[i];
    const inGrandstand = i < 38;

    // Curve chevron signs on the outside of medium & sharp turns
    if (Math.abs(seg.curve) >= 2.0 && i % 7 === 0) {
      const outside = seg.curve > 0 ? -1.42 : 1.42;
      seg.props.push({
        type: 'chevron',
        x: outside,
        dir: seg.curve > 0 ? 1 : -1,
        scale: 1.15,
      });
    }

    // Neon overhead arches on neon track, banner bridges on others
    if (theme === 'neon' && i > 45 && i % 88 === 0) {
      seg.props.push({ type: 'neon_arch', x: 0, scale: 1.0 });
    } else if (theme !== 'neon' && i > 120 && i % 190 === 0) {
      seg.props.push({ type: 'banner_arch', x: 0, scale: 1.0, text: billboardTexts[i % billboardTexts.length] });
    }

    if (inGrandstand) continue;

    // Street lamps / glowing pylons
    if (i % 18 === 0) {
      seg.props.push({ type: 'lamp', x: -1.36, side: -1, scale: 0.96 });
      seg.props.push({ type: 'lamp', x: 1.36, side: 1, scale: 0.96 });
    }

    // Sponsor billboards
    if (i % 58 === 22) {
      const side = (Math.floor(i / 58) % 2 === 0) ? -1 : 1;
      seg.props.push({
        type: 'billboard',
        x: side * 1.78,
        scale: 1.08,
        text: billboardTexts[Math.floor(i / 58) % billboardTexts.length],
        accent: side < 0 ? trackConfig.palette.gantryPrimary : trackConfig.palette.gantryAccent,
      });
    }

    // Theme-specific grounded trees, buildings, umbrellas, chalets (less cluttered!)
    const propStep = theme === 'neon' ? 10 : 6;
    if (i % propStep === 0) {
      const sideL = -(1.68 + rng() * 1.55);
      const sideR = 1.68 + rng() * 1.55;
      if (theme === 'sunset') {
        seg.props.push({ type: rng() < 0.78 ? 'palm' : 'umbrella', x: sideL, scale: 0.92 + rng() * 0.42 });
        if (rng() < 0.85) {
          seg.props.push({ type: rng() < 0.72 ? 'palm' : 'bush', x: sideR, scale: 0.92 + rng() * 0.42 });
        }
        if (i % 96 === 0) {
          seg.props.push({ type: 'lighthouse', x: 2.85, scale: 1.3 });
        }
      } else if (theme === 'neon') {
        seg.props.push({ type: rng() < 0.72 ? 'tower' : 'holo_pillar', x: sideL * 1.15, scale: 1.0 + rng() * 0.45 });
        seg.props.push({ type: rng() < 0.72 ? 'tower' : 'holo_pillar', x: sideR * 1.15, scale: 1.0 + rng() * 0.45 });
      } else {
        seg.props.push({ type: rng() < 0.82 ? 'pine' : 'snowman', x: sideL, scale: 0.92 + rng() * 0.46 });
        seg.props.push({ type: rng() < 0.82 ? 'pine' : 'rock', x: sideR, scale: 0.92 + rng() * 0.46 });
        if (i % 108 === 0) {
          seg.props.push({ type: 'chalet', x: -2.65, scale: 1.2 });
        }
      }
    }

    // Collidable roadside hazards (tire walls & cones near road shoulder, never blocking center)
    if (i > 70 && i < total - 55 && i % 88 === 36) {
      const side = rng() < 0.5 ? -1 : 1;
      const hx = side * (0.94 + rng() * 0.14);
      seg.hazards.push({
        type: rng() < 0.55 ? 'tires' : 'cone',
        x: hx,
        radiusX: 0.15,
      });
    }
  }

  // Boost pads (including inner-apex shortcut boosts and straightaway chevrons)
  const boostCount = 8;
  for (let b = 0; b < boostCount; b++) {
    const startIdx = Math.floor(((b + 0.55) / boostCount) * (total - 90)) + 35;
    const segCurve = segments[startIdx].curve;
    // Place on inside apex if curved, else alternating lanes
    let centerX = 0;
    if (Math.abs(segCurve) > 1.8) {
      centerX = segCurve > 0 ? 0.45 : -0.45;
    } else {
      centerX = b % 2 === 0 ? -0.35 : 0.35;
    }
    for (let k = 0; k < 5; k++) {
      const idx = (startIdx + k) % total;
      segments[idx].boostPad = {
        xMin: centerX - 0.24,
        xMax: centerX + 0.24,
        xCenter: centerX,
      };
    }
  }
}

function buildShortcutRamps(segments, total) {
  // Place 2 discoverable inside-apex shortcut ramps per circuit:
  // 1) Mid-circuit sharp bend shortcut
  // 2) Final-bend shortcut opening onto the home straight toward the Start/Finish gantry!
  const shortcuts = [];
  const candidates = [
    { startSearch: Math.floor(total * 0.34), endSearch: Math.floor(total * 0.56), label: 'APEX SHORTCUT' },
    { startSearch: Math.floor(total * 0.80), endSearch: total - 92, label: 'FINAL SHORTCUT' },
  ];

  let shortcutId = 1;
  for (const cand of candidates) {
    let bestIdx = cand.startSearch;
    let bestCurveAbs = -1;
    for (let i = cand.startSearch; i < cand.endSearch; i++) {
      const cAbs = Math.abs(segments[i].curve);
      if (cAbs > bestCurveAbs) {
        bestCurveAbs = cAbs;
        bestIdx = i;
      }
    }

    const curve = segments[bestIdx].curve;
    const side = curve >= 0 ? 1 : -1; // inside apex of turn
    const xMin = side > 0 ? 0.72 : -1.36;
    const xMax = side > 0 ? 1.36 : -0.72;
    const xCenter = side > 0 ? 1.04 : -1.04;
    const lengthSegs = 12;

    // Clear colliding roadside props/hazards along the shortcut corridor
    for (let k = -3; k <= lengthSegs + 3; k++) {
      const idx = (bestIdx + k + total) % total;
      const seg = segments[idx];
      seg.hazards = seg.hazards.filter((h) => Math.sign(h.x) !== side);
      seg.props = seg.props.filter((p) => {
        if (p.type === 'gantry' || p.type === 'neon_arch' || p.type === 'banner_arch') return true;
        return Math.sign(p.x) !== side || Math.abs(p.x) > 1.75;
      });
    }

    // Place a vivid 'SHORTCUT >>' signpost just before the shortcut entrance
    const signSegIdx = (bestIdx - 3 + total) % total;
    segments[signSegIdx].props.push({
      type: 'shortcut_sign',
      x: side * 1.44,
      side,
      scale: 1.18,
    });

    for (let k = 0; k < lengthSegs; k++) {
      const idx = (bestIdx + k) % total;
      segments[idx].shortcutRamp = {
        id: shortcutId,
        side,
        xMin,
        xMax,
        xCenter,
        isEntry: k < 2,
        isExit: k >= lengthSegs - 2,
        label: cand.label,
      };
    }

    shortcuts.push({
      id: shortcutId,
      startSeg: bestIdx,
      endSeg: (bestIdx + lengthSegs) % total,
      side,
      xMin,
      xMax,
      xCenter,
      label: cand.label,
    });
    shortcutId++;
  }

  return shortcuts;
}

function buildItemBoxes(segments, total) {
  const boxes = [];
  const rowCount = 7;
  let idCounter = 1;

  for (let r = 0; r < rowCount; r++) {
    const segIndex = Math.floor(((r + 0.32) / rowCount) * (total - 95)) + 42;
    const z = segIndex * SEG_LEN + SEG_LEN * 0.5;
    const laneXs = [-0.62, -0.21, 0.21, 0.62];
    for (const x of laneXs) {
      boxes.push({
        id: idCounter++,
        segIndex,
        z,
        x,
        active: true,
        respawnTimer: 0,
        bobPhase: (idCounter * 0.85) % (Math.PI * 2),
      });
    }
  }
  // Bonus late-lap item row right before the home straight for dramatic finish-line comebacks!
  const finalRowSeg = total - 82;
  const finalRowZ = finalRowSeg * SEG_LEN + SEG_LEN * 0.5;
  for (const x of [-0.62, -0.21, 0.21, 0.62]) {
    boxes.push({
      id: idCounter++,
      segIndex: finalRowSeg,
      z: finalRowZ,
      x,
      active: true,
      respawnTimer: 0,
      bobPhase: (idCounter * 0.85) % (Math.PI * 2),
    });
  }
  return boxes;
}

// Builds a closed 2D spline from segment curvature so the minimap accurately reflects the circuit shape!
function buildMinimapPath(segments) {
  const raw = [];
  let heading = -Math.PI / 2;
  let px = 0;
  let py = 0;

  // Step 1: Integrate open curve
  const totalCurvature = segments.reduce((sum, s) => sum + s.curve, 0);
  // Adjust constant curvature bias so total heading turns exactly 2*PI (or -2*PI) for a crisp closed loop
  const targetTurn = totalCurvature >= 0 ? Math.PI * 2 : -Math.PI * 2;
  const curveScale = 0.0026;
  const rawTurn = totalCurvature * curveScale;
  const turnCorrection = (targetTurn - rawTurn) / segments.length;

  for (let i = 0; i < segments.length; i++) {
    raw.push({ x: px, y: py });
    heading += segments[i].curve * curveScale + turnCorrection;
    px += Math.cos(heading) * 1.0;
    py += Math.sin(heading) * 1.0;
  }

  // Step 2: Distribute endpoint closure error linearly around loop so start == end seamlessly
  const errX = px - raw[0].x;
  const errY = py - raw[0].y;
  const n = raw.length;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < n; i++) {
    const frac = i / n;
    raw[i].x -= errX * frac;
    raw[i].y -= errY * frac;
    if (raw[i].x < minX) minX = raw[i].x;
    if (raw[i].x > maxX) maxX = raw[i].x;
    if (raw[i].y < minY) minY = raw[i].y;
    if (raw[i].y > maxY) maxY = raw[i].y;
  }

  // Normalize to [-0.5, 0.5] preserving aspect ratio
  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const scale = 1 / Math.max(spanX, spanY);
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;

  const points = raw.map((pt) => ({
    x: (pt.x - cx) * scale,
    y: (pt.y - cy) * scale,
  }));

  // Subsample for fast minimap stroke rendering
  const stride = Math.max(1, Math.floor(n / 180));
  const outline = [];
  for (let i = 0; i < n; i += stride) {
    outline.push(points[i]);
  }

  return { points, outline };
}

export function createTrack(trackIndex = 0, seed = 1) {
  const config = TRACKS[trackIndex % TRACKS.length];
  const blueprint = BLUEPRINTS[config.id] || BLUEPRINTS.sunset;
  const rng = createRng((seed * 7919) ^ ((trackIndex + 1) * 104729));

  const segments = [];
  for (const [enter, hold, leave, curve, yDelta] of blueprint) {
    addRoadSection(segments, config.palette, enter, hold, leave, curve, yDelta);
  }

  // Smoothly zero out any floating-point elevation residue at loop seam
  const endY = segments[segments.length - 1].p2.world.y;
  if (Math.abs(endY) > 1e-3) {
    const blend = Math.min(40, segments.length);
    for (let i = 0; i < blend; i++) {
      const seg = segments[segments.length - blend + i];
      const frac1 = i / blend;
      const frac2 = (i + 1) / blend;
      seg.p1.world.y -= endY * frac1;
      seg.p2.world.y -= endY * frac2;
    }
  }

  populateScenery(segments, config, rng);
  const shortcuts = buildShortcutRamps(segments, segments.length);
  const itemBoxes = buildItemBoxes(segments, segments.length);
  const minimap = buildMinimapPath(segments);

  const trackLength = segments.length * SEG_LEN;

  return {
    index: trackIndex % TRACKS.length,
    config,
    palette: config.palette,
    segments,
    segCount: segments.length,
    trackLength,
    shortcuts,
    itemBoxes,
    minimap,
    getSegmentByZ(z) {
      const wrapped = ((z % trackLength) + trackLength) % trackLength;
      return segments[Math.floor(wrapped / SEG_LEN) % segments.length];
    },
    getMinimapPos(z) {
      const wrapped = ((z % trackLength) + trackLength) % trackLength;
      const idx = Math.floor((wrapped / trackLength) * minimap.points.length) % minimap.points.length;
      return minimap.points[idx];
    },
  };
}
