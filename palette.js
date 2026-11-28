// DEAD HOURS v3: palette and base config.
// Every color in the game comes from PALETTE. Every tunable number comes from CONFIG.
// Loaded with a plain <script> tag before all game code (no ES modules).

const PALETTE = {
  // ── Environment ────────────────────────────────────────────────────
  nightBlack:    0x0e141a,   // outlines, deepest shadow
  deepTeal:      0x1d2b33,   // scene background
  smog:          0x7d8a8f,   // fog and sky
  asphaltDark:   0x3b3a3f,
  asphaltLight:  0x4d4b50,
  concrete:      0x8c8c86,
  metal:         0x5a6068,
  dirt:          0x6b5a45,
  dust:          0xb89b6a,
  rust:          0xb8572a,
  burntOrange:   0xe07a35,
  wood:          0x7a5c3a,

  // ── Per-map accent colors ───────────────────────────────────────────
  map1Sun:       0xffc890,   // Dead Street — warm dusk
  map1Fog:       0x8a7a6a,
  map2Sun:       0x88c8c8,   // Quarantine Hospital — cold teal
  map2Fog:       0x4a7a6a,
  map2Lamp:      0xaaeecc,   // flickering lamp color
  map2Spore:     0x3aff6a,   // spore haze particles
  map3Sun:       0xff6030,   // Rust Factory — furnace red
  map3Fog:       0x7a3a2a,
  map3Ember:     0xff9930,   // ember/spark particles
  map3Furnace:   0xff5500,   // furnace PointLight color

  // ── Player ─────────────────────────────────────────────────────────
  playerJacket:  0x3aa0a8,   // teal — never on zombies
  playerBandana: 0xe8c547,   // yellow — never on zombies
  playerSkin:    0xd9a77a,
  playerPants:   0x3a3f55,
  playerPack:    0x7a5c3a,
  playerBoots:   0x2a2530,

  // ── Zombie base colors ──────────────────────────────────────────────
  walker:        0x6f9a4a,
  darkGreen:     0x3f6b3a,
  runner:        0xb5c24a,
  brute:         0x4f5a3a,
  spitter:       0x9bff3a,
  bloater:       0x8a9a5a,
  bloaterPatch:  0xc26a6a,
  leaper:        0x6a7f8f,
  zombieEyes:    0xff3b2f,   // glowing red eyes
  clothes: [0x5a4a3a, 0x4a3a4f, 0x6a6a5a],  // torn clothes variation

  // ── Effects and UI ──────────────────────────────────────────────────
  blood:         0x8e1b1b,
  danger:        0xd63a2f,   // bright red — warnings, hurt flash
  muzzle:        0xffd75e,   // muzzle flash / bullets
  acid:          0x9bff3a,
  pickup:        0xe8e0c8,
  uiText:       '#f2e6c9',
  uiAccent:     '#e07a35',
  uiDanger:     '#d63a2f',
  uiPanel:      'rgba(14,20,26,0.8)',
};

const CONFIG = {
  // ── Render ─────────────────────────────────────────────────────────
  renderWidth:    1280,        // HD render buffer
  renderHeight:   720,         // HD render buffer
  cameraViewWidth: 40,         // world units visible horizontally (wider for bigger maps)
  cameraTiltDeg:  45,
  cameraFollow:   0.12,

  // ── Maps & Sections ────────────────────────────────────────────────
  mapsCount:      3,
  roundsPerMap:   5,           // rounds 1–5 on map 1, 6–10 on map 2, 11–15 on map 3

  // ── Player ─────────────────────────────────────────────────────────
  playerHP:       100,
  playerSpeed:    6.5,
  bulletSpeed:    30,
  bulletLife:     1.0,
  dashSpeed:      18.0,
  dashDuration:   0.25,        // seconds of dash travel
  dashCooldown:   1.2,
  dashIframes:    0.25,        // invincibility seconds during/after dash

  // ── Rounds ─────────────────────────────────────────────────────────
  roundStartDelay:    2,
  maxZombies:         60,
  roundBudgetStart:   8,
  roundBudgetGrowth:  4,
  zombieSpeedGrowth:  0.03,
  zombieSpeedCap:     0.40,
  pickupChance:       0.10,
  pickupLife:         10,

  // ── Weapons ────────────────────────────────────────────────────────
  weapons: {
    pistol:  { delay: 0.45, damage: 1.0, pellets: 1, spread: 0, knockback: 0.005 },
    smg:     { delay: 0.12, damage: 0.6, pellets: 1, spread: 0.08, knockback: 0.003 },
    shotgun: { delay: 0.95, damage: 1.0, pellets: 6, spread: 0.22, knockback: 0.012 },
  },

  // ── Zombie type definitions ─────────────────────────────────────────
  // cost = spawn budget cost, from = first global round it can appear
  zombies: {
    walker:  { hp: 3,  speed: 2.2, dmg: 10, scale: 1.00, cost: 1, from: 1,  pts: 10 },
    runner:  { hp: 2,  speed: 4.3, dmg: 10, scale: 0.85, cost: 1, from: 2,  pts: 15 },
    brute:   { hp: 12, speed: 1.5, dmg: 20, scale: 1.50, cost: 4, from: 4,  pts: 40 },
    spitter: { hp: 4,  speed: 1.8, dmg: 10, scale: 1.00, cost: 3, from: 6,  pts: 30 },
    bloater: { hp: 8,  speed: 1.2, dmg: 20, scale: 1.30, cost: 4, from: 7,  pts: 40 },
    leaper:  { hp: 3,  speed: 3.0, dmg: 10, scale: 0.95, cost: 2, from: 8,  pts: 25 },
  },

  // ── Bosses — one per map ────────────────────────────────────────────
  bosses: [
    { charId: 'juggernaut',  round: 5,  name: 'JUGGERNAUT',   hp: 120, scale: 2.5 },
    { charId: 'spore_matron',round: 10, name: 'SPORE MATRON', hp: 150, scale: 2.0 },
    { charId: 'butcher',     round: 15, name: 'THE BUTCHER',  hp: 200, scale: 2.2 },
  ],
  bossScalePerCycle: 0.35,   // extra HP fraction per repeat cycle in endless mode

  // ── Zombie spawn (ground emergence) ────────────────────────────────
  maxSimultaneousRises: 2,   // max zombies rising at same time per section
  riseMinDistFromPlayer: 12,
  spawnRateStart: 1.3,       // seconds between spawns in round 1
  spawnRateMin:   0.35,

  // ── Game feel ──────────────────────────────────────────────────────
  hitstopDuration: 0.04,     // freeze duration on brute/boss/bloater kill
  shakeDecay:      0.88,     // per-frame shake multiplier
  bloodSplatCap:   60,
  particleCap:     160,

  // ── Flow field ─────────────────────────────────────────────────────
  flowFieldRefreshRate: 4,   // times per second

  // ── Surround behavior ───────────────────────────────────────────────
  surroundSlots:   8,
  surroundRadius:  1.8,

  // ── Boss health scaling (endless mode after map 3) ─────────────────
  endlessBossHpScale: 1.5,   // extra multiplier per endless cycle

  // ── Zombie Intro Cards ─────────────────────────────────────────────
  INTRO: {
    enabled: true,
    duration: 4,
    gap: 0.5,
  },
};

window.PALETTE = PALETTE;
window.CONFIG = CONFIG;
