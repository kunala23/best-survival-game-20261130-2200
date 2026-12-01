// Emberfall Vale — tuning and shared constants.
// One clear job: every number the game balances on lives here, so a balance
// change is one edit and no other file hard-codes a magic number.

export const VIEW_W = 1280;
export const VIEW_H = 720;

export const WORLD_W = 2400;
export const WORLD_H = 1800;

// A full day is 150 s: 90 s of daylight, 60 s of night. Survive 5 days.
export const DAY_LENGTH = 150;
export const DAYLIGHT = 90;
export const DAYS_TO_WIN = 5;

export const PLAYER = {
  radius: 16,
  speed: 175,
  sprintMultiplier: 1.55,
  hpMax: 100,
  hungerMax: 100,
  warmthMax: 100,
  // Hunger drains 100 points over 240 s of walking; sprinting triples it.
  hungerDrain: 100 / 240,
  sprintHungerMultiplier: 3,
  // Warmth drains at night away from fire; rain makes it drain faster.
  warmthDrainNight: 1.1,
  warmthDrainRain: 2.0,
  warmthRestoreFire: 6,
  warmthRestoreDay: 1.5,
  // Health regrows only while fed, warm and unhurt for a while.
  healthRegen: 1.6,
  regenHungerGate: 60,
  regenWarmthGate: 40,
  regenDelayAfterHurt: 4,
  starveDamage: 2.5,
  freezeDamage: 3,
  gatherRange: 62,
  interactRange: 70,
  swingCooldown: 0.35,
  swingArc: 1.9,
  swingReach: 48,
  swingReachSpear: 82,
  damageFists: 10,
  damageAxe: 16,
  damageSpear: 26,
};

export const GATHER = {
  chopSeconds: 0.55,
  chopSecondsAxe: 0.3,
  mineSeconds: 0.6,
  pickSeconds: 0.4,
  treeHits: 3,
  rockHits: 3,
  woodPerHit: 1,
  stonePerHit: 1,
  berriesPerBush: 2,
  fiberPerTuft: 2,
};

export const WOLF = {
  radius: 15,
  hp: 30,
  speed: 118,
  speedNightLate: 132,
  damage: 8,
  damagePerDay: 1,
  attackRange: 36,
  attackCooldown: 1.1,
  knockback: 260,
  // How many hunt on each night: 2 on night 1, one more each night, capped.
  spawnBase: 1,
  spawnPerDay: 1,
  spawnCap: 6,
  // A wolf will not step inside a campfire's glow; a torch keeps it at arm's length.
  fireAvoidRadius: 150,
  torchKeepAway: 64,
};

export const FIRE = {
  fuelMax: 150,
  fuelStart: 120,
  refuelSeconds: 60,
  lightRadius: 190,
  warmthRadius: 230,
  cookRange: 90,
};

export const TORCH_LIGHT_RADIUS = 170;
export const PLAYER_LIGHT_RADIUS = 90;

export const FOOD = {
  berryHunger: 18,
  rawMeatHunger: 10,
  rawMeatDamage: 3,
  cookedMeatHunger: 45,
  cookedMeatHeal: 6,
  bandageHeal: 25,
};

export const SCORE = {
  perGather: 2,
  perCraft: 10,
  perWolf: 25,
  perDaySurvived: 100,
  perWallBuilt: 8,
};

export const COLORS = {
  grass: '#5d8a4a',
  grassDark: '#527c40',
  meadow: '#6d9a52',
  dirt: '#8a6b48',
  sand: '#c2a878',
  water: '#3f7fa8',
  waterDeep: '#2f6b92',
  pine: '#2e5d33',
  pineTrunk: '#6b4a2f',
  oak: '#4d7a35',
  oakTrunk: '#7a5a38',
  rock: '#8d8d94',
  rockDark: '#6f6f76',
  berry: '#c94f6d',
  fiber: '#b7c25a',
  wall: '#9a7b4f',
  hudPanel: 'rgba(24, 20, 14, 0.72)',
  hudPanelLight: 'rgba(246, 232, 196, 0.92)',
  parchment: '#f6e8c4',
  ink: '#2c2417',
  accent: '#e8a33d',
  danger: '#d84a3a',
  ok: '#7fc95a',
};
