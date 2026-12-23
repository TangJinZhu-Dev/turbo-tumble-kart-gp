// Core game constants, themes, racers, items, physics parameters, and deterministic PRNG.

export const CANVAS_W = 1280;
export const CANVAS_H = 720;

export const TOTAL_LAPS = 3;
export const SEG_LEN = 200;
export const ROAD_WIDTH = 2750;
export const RUMBLE_LENGTH = 3;
export const DRAW_DISTANCE = 195;
export const FIELD_OF_VIEW = 102;
export const CAMERA_HEIGHT = 1080;
export const CAMERA_DEPTH = 1 / Math.tan(((FIELD_OF_VIEW / 2) * Math.PI) / 180);

export const PHYSICS = {
  maxSpeed: 13600,          // ~180 km/h display
  boostMaxSpeed: 17800,     // ~235 km/h with turbo
  starMaxSpeed: 17200,      // ~228 km/h with Rainbow Turbo
  offroadMaxSpeed: 7600,
  reverseMaxSpeed: -3600,
  accel: 5400,
  brakeDecel: 11200,
  coastDecel: 2600,
  offroadDecel: 7200,
  steerRate: 2.05,
  driftSteerBase: 1.38,
  driftSteerMod: 0.92,
  centrifugal: 0.34,
  driftCentrifugal: 0.24,
  roadEdge: 1.04,
  offroadLimit: 2.35,
  kartRadiusX: 0.25,
  kartRadiusZ: 280,
  spinDuration: 0.72,
  spinGraceDuration: 0.65,
  lightningDuration: 3.6,
  shieldDuration: 11.0,
  starDuration: 5.5,
  resetDuration: 0.7,
};

export const DRIFT_TIERS = [
  { threshold: 0.58, boostTime: 0.92, boostPower: 1.28, color: '#38bdf8', glow: '#bae6fd', label: 'MINI TURBO' },
  { threshold: 1.38, boostTime: 1.50, boostPower: 1.38, color: '#fb923c', glow: '#fef08a', label: 'SUPER TURBO' },
  { threshold: 2.25, boostTime: 2.15, boostPower: 1.48, color: '#f472b6', glow: '#f5d0fe', label: 'ULTRA TURBO' },
];

export const ITEM_TYPES = {
  turbo_juice: {
    id: 'turbo_juice',
    name: 'Turbo Juice',
    zh: '涡轮果汁',
    short: 'TURBO',
    color: '#ff6b35',
    accent: '#ffe066',
    desc: 'Instant flame speed burst & off-road immunity',
  },
  bubble_blast: {
    id: 'bubble_blast',
    name: 'Bubble Blast',
    zh: '泡泡弹',
    short: 'BUBBLE',
    color: '#38bdf8',
    accent: '#e0f2fe',
    desc: 'Homing energy bubble that spins out rivals ahead',
  },
  oil_slick: {
    id: 'oil_slick',
    name: 'Oil Slick',
    zh: '油渍贴',
    short: 'OIL',
    color: '#8b5cf6',
    accent: '#34d399',
    desc: 'Drops a slippery rainbow oil hazard behind you',
  },
  bubble_shield: {
    id: 'bubble_shield',
    name: 'Bubble Shield',
    zh: '泡泡护盾',
    short: 'SHIELD',
    color: '#2dd4bf',
    accent: '#ccfbf1',
    desc: 'Protective dome that blocks one attack or hazard',
  },
  thunder_cloud: {
    id: 'thunder_cloud',
    name: 'Thunder Cloud',
    zh: '雷云',
    short: 'ZAP!',
    color: '#facc15',
    accent: '#fef08a',
    desc: 'Strikes all rivals ahead with slowing lightning',
  },
  rainbow_turbo: {
    id: 'rainbow_turbo',
    name: 'Rainbow Turbo',
    zh: '彩虹涡轮',
    short: 'STAR!',
    color: '#ec4899',
    accent: '#fde047',
    desc: 'Invincible high-speed surge that bumps rivals aside',
  },
};

// Position-weighted item roll tables (index 0 = 1st place ... index 7 = 8th place)
export const ITEM_WEIGHTS_BY_RANK = [
  // 1st
  { oil_slick: 42, bubble_shield: 36, turbo_juice: 14, bubble_blast: 8, thunder_cloud: 0, rainbow_turbo: 0 },
  // 2nd
  { oil_slick: 24, bubble_shield: 24, turbo_juice: 28, bubble_blast: 24, thunder_cloud: 0, rainbow_turbo: 0 },
  // 3rd
  { oil_slick: 14, bubble_shield: 18, turbo_juice: 34, bubble_blast: 30, thunder_cloud: 0, rainbow_turbo: 4 },
  // 4th
  { oil_slick: 8, bubble_shield: 14, turbo_juice: 34, bubble_blast: 30, thunder_cloud: 4, rainbow_turbo: 10 },
  // 5th
  { oil_slick: 4, bubble_shield: 10, turbo_juice: 30, bubble_blast: 28, thunder_cloud: 12, rainbow_turbo: 16 },
  // 6th
  { oil_slick: 0, bubble_shield: 8, turbo_juice: 26, bubble_blast: 24, thunder_cloud: 18, rainbow_turbo: 24 },
  // 7th
  { oil_slick: 0, bubble_shield: 6, turbo_juice: 22, bubble_blast: 18, thunder_cloud: 24, rainbow_turbo: 30 },
  // 8th
  { oil_slick: 0, bubble_shield: 4, turbo_juice: 18, bubble_blast: 14, thunder_cloud: 28, rainbow_turbo: 36 },
];

export const RACERS = [
  {
    id: 'blaze',
    name: 'Blaze',
    tag: 'YOU',
    number: '01',
    isPlayer: true,
    body: '#ef233c',
    bodyDark: '#9b111e',
    stripe: '#ffd166',
    helmet: '#ffffff',
    visor: '#111827',
    suit: '#d90429',
    wheel: '#1e2430',
    rim: '#fbbf24',
    personality: 'player',
    baseSpeedMul: 1.0,
    driftSkill: 1.0,
    aggression: 0.5,
  },
  {
    id: 'nova',
    name: 'Nova',
    tag: 'AI',
    number: '07',
    isPlayer: false,
    body: '#06b6d4',
    bodyDark: '#0e7490',
    stripe: '#f0f9ff',
    helmet: '#cffafe',
    visor: '#0f172a',
    suit: '#0284c7',
    wheel: '#1e2430',
    rim: '#38bdf8',
    personality: 'apex',
    baseSpeedMul: 0.995,
    driftSkill: 0.92,
    aggression: 0.72,
  },
  {
    id: 'mochi',
    name: 'Mochi',
    tag: 'AI',
    number: '12',
    isPlayer: false,
    body: '#f472b6',
    bodyDark: '#be185d',
    stripe: '#fff1f2',
    helmet: '#fce7f3',
    visor: '#3b0764',
    suit: '#ec4899',
    wheel: '#1e2430',
    rim: '#fbcfe8',
    personality: 'tactician',
    baseSpeedMul: 0.975,
    driftSkill: 0.85,
    aggression: 0.55,
  },
  {
    id: 'bolt',
    name: 'Bolt',
    tag: 'AI',
    number: '24',
    isPlayer: false,
    body: '#facc15',
    bodyDark: '#ca8a04',
    stripe: '#1e3a8a',
    helmet: '#fef9c3',
    visor: '#1e1b4b',
    suit: '#eab308',
    wheel: '#1e2430',
    rim: '#fde047',
    personality: 'booster',
    baseSpeedMul: 0.985,
    driftSkill: 0.88,
    aggression: 0.68,
  },
  {
    id: 'viper',
    name: 'Viper',
    tag: 'AI',
    number: '33',
    isPlayer: false,
    body: '#10b981',
    bodyDark: '#047857',
    stripe: '#bef264',
    helmet: '#d1fae5',
    visor: '#022c22',
    suit: '#059669',
    wheel: '#1e2430',
    rim: '#4ade80',
    personality: 'overtaker',
    baseSpeedMul: 0.968,
    driftSkill: 0.84,
    aggression: 0.88,
  },
  {
    id: 'kuma',
    name: 'Kuma',
    tag: 'AI',
    number: '48',
    isPlayer: false,
    body: '#f97316',
    bodyDark: '#c2410c',
    stripe: '#fef3c7',
    helmet: '#ffedd5',
    visor: '#431407',
    suit: '#ea580c',
    wheel: '#1e2430',
    rim: '#fdba74',
    personality: 'bruiser',
    baseSpeedMul: 0.955,
    driftSkill: 0.76,
    aggression: 0.80,
  },
  {
    id: 'luna',
    name: 'Luna',
    tag: 'AI',
    number: '64',
    isPlayer: false,
    body: '#8b5cf6',
    bodyDark: '#5b21b6',
    stripe: '#e9d5ff',
    helmet: '#ede9fe',
    visor: '#1e1b4b',
    suit: '#7c3aed',
    wheel: '#1e2430',
    rim: '#c4b5fd',
    personality: 'cruiser',
    baseSpeedMul: 0.948,
    driftSkill: 0.82,
    aggression: 0.45,
  },
  {
    id: 'frost',
    name: 'Frost',
    tag: 'AI',
    number: '88',
    isPlayer: false,
    body: '#3b82f6',
    bodyDark: '#1d4ed8',
    stripe: '#e0f2fe',
    helmet: '#dbeafe',
    visor: '#0f172a',
    suit: '#2563eb',
    wheel: '#1e2430',
    rim: '#93c5fd',
    personality: 'closer',
    baseSpeedMul: 0.940,
    driftSkill: 0.90,
    aggression: 0.64,
  },
];

export const TRACKS = [
  {
    id: 'sunset',
    name: 'Sunset Coast GP',
    zh: '海滨日落赛道',
    difficulty: 1,
    diffLabel: 'EASY',
    stars: '★☆☆',
    tagline: 'Golden beaches, sweeping palms & rolling ocean cliffs',
    theme: 'sunset',
    musicKey: 0,
    palette: {
      skyTop: '#1d2b64',
      skyMid: '#d96b6b',
      skyLow: '#ffbe76',
      sunColor: '#fff3b0',
      sunGlow: 'rgba(255, 190, 118, 0.52)',
      cloudColor: 'rgba(255, 236, 210, 0.78)',
      farMountain: '#523a68',
      nearMountain: '#844263',
      waterColor: '#1d709c',
      waterShimmer: '#ffcf86',
      roadLight: '#5a6375',
      roadDark: '#4d5566',
      vergeLight: '#f3d27a',
      vergeDark: '#e4be63',
      grassLight: '#49b65c',
      grassDark: '#3ba34f',
      curbLight: '#ef233c',
      curbDark: '#ffffff',
      lane: '#fff8e7',
      gridLine: null,
      gantryPrimary: '#ef233c',
      gantryAccent: '#facc15',
      offroadDust: '#f4d35e',
    },
  },
  {
    id: 'neon',
    name: 'Neon Metro Circuit',
    zh: '霓虹夜城赛道',
    difficulty: 2,
    diffLabel: 'MEDIUM',
    stars: '★★☆',
    tagline: 'Synthwave skyline, neon arches & technical S-curves',
    theme: 'neon',
    musicKey: 3,
    palette: {
      skyTop: '#07091a',
      skyMid: '#1a1140',
      skyLow: '#581c87',
      sunColor: '#ff4ecd',
      sunGlow: 'rgba(236, 72, 153, 0.45)',
      cloudColor: 'rgba(139, 92, 246, 0.35)',
      farMountain: '#141236',
      nearMountain: '#241b54',
      waterColor: '#0f172a',
      waterShimmer: '#22d3ee',
      roadLight: '#333b59',
      roadDark: '#29304a',
      vergeLight: '#342663',
      vergeDark: '#291e52',
      grassLight: '#211947',
      grassDark: '#191338',
      curbLight: '#00f5ff',
      curbDark: '#ff2ea6',
      lane: '#38bdf8',
      gridLine: 'rgba(56, 189, 248, 0.22)',
      gantryPrimary: '#ff2ea6',
      gantryAccent: '#00f5ff',
      offroadDust: '#c084fc',
    },
  },
  {
    id: 'alpine',
    name: 'Alpine Pine Peak',
    zh: '雪山松林赛道',
    difficulty: 3,
    diffLabel: 'HARD',
    stars: '★★★',
    tagline: 'Aurora peaks, frosted pines & rollercoaster hairpins',
    theme: 'alpine',
    musicKey: 5,
    palette: {
      skyTop: '#0b2545',
      skyMid: '#1e527a',
      skyLow: '#8ed1e8',
      sunColor: '#e0f7fa',
      sunGlow: 'rgba(110, 231, 183, 0.42)',
      cloudColor: 'rgba(236, 254, 255, 0.72)',
      farMountain: '#294c6f',
      nearMountain: '#426b91',
      waterColor: '#1d4d73',
      waterShimmer: '#a7f3d0',
      roadLight: '#55647a',
      roadDark: '#48566b',
      vergeLight: '#bae6fd',
      vergeDark: '#93c5fd',
      grassLight: '#e8f3ff',
      grassDark: '#d4e6fb',
      curbLight: '#e11d48',
      curbDark: '#ffffff',
      lane: '#e0f2fe',
      gridLine: null,
      gantryPrimary: '#0284c7',
      gantryAccent: '#34d399',
      offroadDust: '#e0f2fe',
    },
  },
];

// Deterministic Mulberry32 PRNG
export function createRng(seed = 1) {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(val, min, max) {
  return val < min ? min : val > max ? max : val;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function easeInOut(a, b, percent) {
  return a + (b - a) * (-Math.cos(percent * Math.PI) / 2 + 0.5);
}

export function formatTime(seconds) {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const hundredths = Math.floor((safe * 100) % 100);
  return `${mins}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

export function ordinalSuffix(rank) {
  if (rank === 1) return 'ST';
  if (rank === 2) return 'ND';
  if (rank === 3) return 'RD';
  return 'TH';
}

export function rankColor(rank) {
  if (rank === 1) return '#facc15';
  if (rank === 2) return '#e2e8f0';
  if (rank === 3) return '#fb923c';
  if (rank <= 5) return '#38bdf8';
  return '#f472b6';
}

export function speedToKmh(speed) {
  return Math.round((Math.abs(speed) / PHYSICS.maxSpeed) * 182);
}

export function gradeForRank(rank) {
  if (rank === 1) return { grade: 'S+', color: '#facc15', title: 'GRAND PRIX CHAMPION!' };
  if (rank === 2) return { grade: 'S', color: '#38bdf8', title: 'SILVER PODIUM!' };
  if (rank === 3) return { grade: 'A', color: '#fb923c', title: 'BRONZE PODIUM!' };
  if (rank <= 5) return { grade: 'B', color: '#4ade80', title: 'SOLID FINISH!' };
  return { grade: 'C', color: '#c084fc', title: 'KEEP DRIFTING!' };
}
