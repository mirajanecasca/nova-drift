// NOVA DRIFT — configuration: every tunable number of the game in one place.
// The arena is a fixed 1280x720 stage; the canvas scales to the window.
export const FIELD = { width: 1280, height: 720 };

export const STEP = 1 / 60;

export const BEST_KEY = 'nova-drift-best';

export const PLAYER = {
  radius: 13,
  accel: 1500,
  maxSpeed: 430,
  drag: 0.86, // per-second velocity retention applied as Math.pow(drag, dt*60)
  fireInterval: 0.13,
  overdriveInterval: 0.06,
  bulletSpeed: 760,
  bulletLife: 0.85,
  bulletRadius: 4,
  lives: 3,
  maxLives: 4,
  respawnInvuln: 2.5,
  hitInvuln: 2.0,
  dashSpeed: 980,
  dashTime: 0.16,
  dashCooldown: 1.4,
  dashInvuln: 0.38,
};

export const ENEMY = {
  mote:    { radius: 14, hp: 1, speed: 95,  score: 50,  color: '#ff5d73' },
  dart:    { radius: 11, hp: 1, speed: 150, score: 100, color: '#ffb02e' },
  weaver:  { radius: 18, hp: 3, speed: 52,  score: 150, color: '#b678ff' },
  splitter:{ radius: 22, hp: 2, speed: 62,  score: 100, color: '#3ee6c4' },
  moteChild: { radius: 10, hp: 1, speed: 130, score: 25, color: '#ff5d73' },
};

export const ORB = { radius: 7, speed: 165, life: 6 };

export const PICKUP = {
  radius: 13,
  magnetRadius: 130,
  dropChance: 0.12,
  heartChance: 0.18, // of drops, when a life is missing
  shieldSeconds: 20,
  overdriveSeconds: 8,
};

export const SCORING = {
  waveClearBonus: 250,
  riskDistance: 150, // a kill closer than this pays double: risk pays
  comboStep: 4,      // every 4 chained kills raises the multiplier
  comboMax: 5,
  comboWindow: 4,    // seconds without a kill before the chain resets
};

export const WAVES = {
  spawnInterval: (wave) => Math.max(0.35, 0.95 - wave * 0.045),
  maxAlive: (wave) => Math.min(10 + wave, 22),
  // How many of each enemy a wave fields. Darts arrive at wave 2, weavers at 3, splitters at 4.
  composition: (wave) => ({
    mote: 4 + wave,
    dart: wave >= 2 ? 1 + Math.floor(wave / 2) : 0,
    weaver: wave >= 3 ? Math.floor(wave / 2) : 0,
    splitter: wave >= 4 ? Math.floor((wave - 2) / 2) : 0,
  }),
};

export const PALETTE = {
  background: '#070a1a',
  nebula: ['#1b2a6b', '#5b1b6b', '#0b4a5e', '#3a1b5e'],
  star: '#cfe4ff',
  player: '#7df9ff',
  playerCore: '#ffffff',
  bullet: '#ffe45e',
  text: '#eaf2ff',
  dimText: '#8fa3c8',
  danger: '#ff4d6a',
  gold: '#ffd166',
};
