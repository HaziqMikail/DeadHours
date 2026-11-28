// game.js — Main loop, state machine, flow-field AI, ground emergence & combat for DEAD HOURS v3
// Pistol-only main weapon. Upgrades only after beating a boss.
// Depends on: three.min.js, palette.js, core/*, characters/*, maps/*

(function () {
  'use strict';

  const P = window.PALETTE;
  const CF = window.CONFIG;
  const REG = window.REGISTRY;
  const REN = window.RENDERER;
  const INP = window.INPUT;
  const AUD = window.AUDIO;
  const UI = window.UI;
  const RIG = window.RIG;
  const MB = window.MAP_BUILDER;

  const scene = REN.scene;
  const cam = REN.cam;

  /* ── GamePix SDK v3 hooks (single place; all safe if SDK is absent) ─ */
  const GPX = () => window.GamePix;
  let sdkPaused = false;
  let sdkLoaded = false;

  function gpxCall(fn) {
    try { fn(GPX()); } catch (e) {}
  }
  function gpxLoaded() {
    if (sdkLoaded) return;
    sdkLoaded = true;
    gpxCall(function (g) {
      if (!g || !g.lifecycle) return;
      g.lifecycle.loading(100);
      const p = g.lifecycle.loaded();
      if (p && p.catch) p.catch(function () {});
    });
  }
  function gpxGameStart() {
    gpxCall(function (g) { if (g && g.lifecycle) g.lifecycle.gameStart(); });
  }
  function gpxHappy(type) {
    gpxCall(function (g) { if (sdkLoaded && g && g.happyMoment) g.happyMoment(type); });
  }
  function gpxSad(type) {
    gpxCall(function (g) { if (sdkLoaded && g && g.sadMoment) g.sadMoment(type); });
  }
  function gpxScore(n) {
    gpxCall(function (g) { if (sdkLoaded && g && g.updateScore) g.updateScore(n); });
  }
  function gpxLevel(n) {
    gpxCall(function (g) { if (sdkLoaded && g && g.updateLevel) g.updateLevel(n); });
  }
  // GamePix sends pause/resume around ads and Player overlays. Idempotent.
  function onSdkPause() {
    if (sdkPaused) return;
    sdkPaused = true;
    AUD.suspend();
  }
  function onSdkResume() {
    if (!sdkPaused) return;
    sdkPaused = false;
    clock.getDelta(); // discard the time spent paused
    if (st !== 'paused') AUD.resume();
  }
  gpxCall(function (g) {
    if (g && g.events && g.events.on) {
      g.events.on('pause', onSdkPause);
      g.events.on('resume', onSdkResume);
    }
  });

  /* ── Helpers ─────────────────────────────────────────────────────── */
  const R = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pick = arr => arr[(Math.random() * arr.length) | 0];

  /* ── State ───────────────────────────────────────────────────────── */
  let st = 'title'; // 'title' | 'play' | 'upgrade' | 'paused' | 'over' | 'win'
  let round = 1;
  let mapIdx = 0;   // 0=map1, 1=map2, 2=map3
  let endless = false;
  let score = 0;
  let kills = 0;
  let combo = 0;
  let comboT = 0;
  let hp = CF.playerHP;
  let T = 0;
  let fireCd = 0;
  let iframes = 0;
  let shake = 0;
  let hurtFlash = 0;
  let hitstop = 0;
  let bannerT = 0;
  let mapTitleT = 0;
  let waveWait = 0;
  let spawnT = 0;
  let mfT = 0;
  let groanT = 2;
  let hi = 0;
  let offered = [];
  let dashT = 0;
  let dashCd = 0;
  let dashDirX = 0;
  let dashDirZ = 0;

  try { hi = Number(localStorage.getItem('dh3_hi')) || 0; } catch (e) {}

  let S = {}; // Run stats & upgrades
  let currentMap = null;
  let zombies = [];
  let bullets = [];
  let parts = [];
  let ambParts = [];
  let splats = [];
  let picks = [];
  let hazards = [];
  let spitShots = [];
  let queue = [];
  let dying = [];   // killed zombies still playing their death animation

  const pp = { x: 0, z: 0 };
  const aim = { x: 0, z: -1 };
  const camTarget = { x: 0, z: 0 };

  /* ── Player Setup ────────────────────────────────────────────────── */
  const playerEnt = REG.chars.player.build();
  const plRig = playerEnt.rig;
  scene.add(plRig.g);

  /* ── Laser Sight ─────────────────────────────────────────────────── */
  const laserMat = new THREE.MeshBasicMaterial({ color: 0xff2b2b, transparent: true, opacity: 0.65, depthWrite: false });
  const laserBeam = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 1), laserMat);
  const laserDot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), new THREE.MeshBasicMaterial({ color: 0xff5544 }));
  laserBeam.visible = false;
  laserDot.visible = false;
  scene.add(laserBeam, laserDot);

  function updateLaserSight() {
    if (st !== 'play') {
      laserBeam.visible = false;
      laserDot.visible = false;
      return;
    }
    const sx = pp.x + aim.x * 1.55;
    const sz = pp.z + aim.z * 1.55;
    const maxDist = 28;
    const step = 0.5;
    let dist = maxDist;
    let hit = false;

    for (let d = step; d <= maxDist; d += step) {
      if (pointHitsWall(sx + aim.x * d, sz + aim.z * d)) {
        dist = d;
        hit = true;
        break;
      }
    }
    // Nearest zombie along the ray (analytic ray-vs-circle)
    for (let i = 0; i < zombies.length; i++) {
      const z = zombies[i];
      if (z.dead || z.rising) continue;
      const ox = z.x - sx;
      const oz = z.z - sz;
      const t = ox * aim.x + oz * aim.z;
      if (t <= 0 || t >= dist) continue;
      const rr = z.r + 0.18;
      const perp2 = ox * ox + oz * oz - t * t;
      if (perp2 < rr * rr) {
        dist = Math.max(0.1, t - Math.sqrt(rr * rr - perp2));
        hit = true;
      }
    }

    laserBeam.visible = true;
    laserBeam.position.set(sx + aim.x * (dist * 0.5), 1.35, sz + aim.z * (dist * 0.5));
    laserBeam.scale.set(1, 1, Math.max(0.1, dist));
    laserBeam.rotation.y = Math.atan2(aim.x, aim.z);

    laserDot.visible = hit;
    if (hit) {
      laserDot.position.set(sx + aim.x * dist, 1.35, sz + aim.z * dist);
    }
  }

  /* ── Flow-Field Pathfinding ──────────────────────────────────────── */
  let flowDist = [];
  let flowTimer = 0;
  let lastPlayerCol = -1;
  let lastPlayerRow = -1;

  function worldToCell(wx, wz) {
    if (!currentMap) return { col: 0, row: 0 };
    const col = clamp(Math.floor((wx + currentMap.width / 2) / currentMap.cellSize), 0, currentMap.cols - 1);
    const row = clamp(Math.floor((wz + currentMap.depth / 2) / currentMap.cellSize), 0, currentMap.rows - 1);
    return { col, row };
  }

  function rebuildFlowField() {
    if (!currentMap) return;
    const cols = currentMap.cols;
    const rows = currentMap.rows;
    const nav = currentMap.navGrid;

    if (flowDist.length !== cols) {
      flowDist = [];
      for (let c = 0; c < cols; c++) flowDist.push(new Int16Array(rows));
    }
    for (let c = 0; c < cols; c++) flowDist[c].fill(30000);

    const pCell = worldToCell(pp.x, pp.z);
    lastPlayerCol = pCell.col;
    lastPlayerRow = pCell.row;

    const qCol = [pCell.col];
    const qRow = [pCell.row];
    flowDist[pCell.col][pCell.row] = 0;

    let head = 0;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (head < qCol.length) {
      const c = qCol[head];
      const r = qRow[head];
      head++;
      const nextD = flowDist[c][r] + 1;
      for (let i = 0; i < 4; i++) {
        const nc = c + dirs[i][0];
        const nr = r + dirs[i][1];
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
        if (nav[nc][nr] === 1) continue;
        if (flowDist[nc][nr] <= nextD) continue;
        flowDist[nc][nr] = nextD;
        qCol.push(nc);
        qRow.push(nr);
      }
    }
  }

  function getFlowVec(wx, wz) {
    if (!currentMap || !flowDist.length) return null;
    const cell = worldToCell(wx, wz);
    const cols = currentMap.cols;
    const rows = currentMap.rows;
    let bestD = flowDist[cell.col][cell.row];
    let bestCol = cell.col;
    let bestRow = cell.row;

    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    for (let i = 0; i < dirs.length; i++) {
      const nc = cell.col + dirs[i][0];
      const nr = cell.row + dirs[i][1];
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      if (currentMap.navGrid[nc][nr] === 1) continue;
      // Prevent diagonal corner clipping
      if (i >= 4 && (currentMap.navGrid[cell.col + dirs[i][0]][cell.row] === 1 || currentMap.navGrid[cell.col][cell.row + dirs[i][1]] === 1)) {
        continue;
      }
      const d = flowDist[nc][nr];
      if (d < bestD) {
        bestD = d;
        bestCol = nc;
        bestRow = nr;
      }
    }

    if (bestCol !== cell.col || bestRow !== cell.row) {
      // Steer toward the world center of the target walkable cell to clear obstacle corners
      const tx = -currentMap.width / 2 + (bestCol + 0.5) * currentMap.cellSize;
      const tz = -currentMap.depth / 2 + (bestRow + 0.5) * currentMap.cellSize;
      const dx = tx - wx;
      const dz = tz - wz;
      const len = Math.hypot(dx, dz);
      if (len > 0.01) return { x: dx / len, z: dz / len };
    }
    return null;
  }

  /* ── Collision ───────────────────────────────────────────────────── */
  function pushOut(pos, r) {
    if (!currentMap) return;
    const hw = currentMap.width / 2;
    const hd = currentMap.depth / 2;
    pos.x = clamp(pos.x, -hw + r, hw - r);
    pos.z = clamp(pos.z, -hd + r, hd - r);

    const cols = currentMap.colliders;
    for (let i = 0; i < cols.length; i++) {
      const b = cols[i];
      if (b.open) continue;
      const cx = clamp(pos.x, b.x - b.hw, b.x + b.hw);
      const cz = clamp(pos.z, b.z - b.hd, b.z + b.hd);
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const d = Math.hypot(dx, dz);
      if (d < r) {
        if (d < 1e-4) {
          pos.x += r;
        } else {
          pos.x += (dx / d) * (r - d);
          pos.z += (dz / d) * (r - d);
        }
      }
    }
  }

  function pointHitsWall(px, pz) {
    if (!currentMap) return false;
    if (Math.abs(px) > currentMap.width / 2 || Math.abs(pz) > currentMap.depth / 2) return true;
    const cols = currentMap.colliders;
    for (let i = 0; i < cols.length; i++) {
      const b = cols[i];
      if (b.open) continue;
      if (Math.abs(px - b.x) < b.hw && Math.abs(pz - b.z) < b.hd) return true;
    }
    return false;
  }

  /* ── Map Loading ─────────────────────────────────── */
  const MAP_IDS = ['map1', 'map2', 'map3'];

  function getMapLocalRound(globalRound) {
    return ((globalRound - 1) % CF.roundsPerMap) + 1;
  }

  // Free per-map GPU resources (floor texture/geometry/material). Shared RIG caches are kept.
  function disposeMap(map) {
    map.group.traverse(function (o) {
      if (o.geometry && o.geometry.type === 'PlaneGeometry') o.geometry.dispose();
      if (o.material && o.material.map) {
        o.material.map.dispose();
        o.material.dispose();
      }
    });
  }

  function loadMap(idx, seed) {
    if (currentMap) {
      scene.remove(currentMap.group);
      disposeMap(currentMap);
    }
    clearAmbParticles();

    const mapId = MAP_IDS[idx % MAP_IDS.length];
    const mapDef = REG.maps[mapId];

    currentMap = MB.buildMap(mapDef, seed);
    scene.add(currentMap.group);
    REN.applyMapLighting(currentMap.lighting);

    // Spawn ambient particles (ash / spore / ember)
    initAmbParticles(currentMap.particles);

    // Whole map is open from the start; the player is never teleported afterwards.
    pp.x = currentMap.playerStart.x;
    pp.z = currentMap.playerStart.z;
    pushOut(pp, 0.45);
    camTarget.x = pp.x;
    camTarget.z = pp.z;
    rebuildFlowField();
  }

  /* ── Effects & Particles ─────────────────────────────────────────── */
  const fxGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
  const splatGeo = new THREE.BoxGeometry(1, 0.02, 1);

  function burst(x, y, z, colorHex, count) {
    const mat = RIG.basicMat(colorHex);
    for (let i = 0; i < count && parts.length < CF.particleCap; i++) {
      const m = new THREE.Mesh(fxGeo, mat);
      m.position.set(x, y, z);
      scene.add(m);
      parts.push({
        m,
        vx: R(-4.5, 4.5),
        vy: R(2.0, 6.0),
        vz: R(-4.5, 4.5),
        life: R(0.28, 0.65),
      });
    }
  }

  function addBloodSplat(x, z) {
    if (splats.length >= CF.bloodSplatCap) {
      const old = splats.shift();
      scene.remove(old.m);
    }
    const m = new THREE.Mesh(splatGeo, RIG.basicMat(P.blood));
    const sz = R(0.5, 1.1);
    m.scale.set(sz, 1, sz * R(0.7, 1.3));
    m.position.set(x + R(-0.3, 0.3), 0.025, z + R(-0.3, 0.3));
    scene.add(m);
    splats.push({ m, life: 14 });
  }

  function initAmbParticles(cfg) {
    if (!cfg || !currentMap) return;
    const mat = RIG.basicMat(cfg.color);
    for (let i = 0; i < cfg.count; i++) {
      const m = new THREE.Mesh(fxGeo, mat);
      m.scale.setScalar(0.55);
      m.position.set(
        R(-currentMap.width / 2, currentMap.width / 2),
        R(0.4, 4.5),
        R(-currentMap.depth / 2, currentMap.depth / 2)
      );
      scene.add(m);
      ambParts.push({
        m,
        type: cfg.type,
        vx: cfg.type === 'ash' ? R(0.4, 1.2) : R(-0.4, 0.4),
        vy: cfg.type === 'ember' ? R(0.8, 2.0) : cfg.type === 'ash' ? R(-0.6, -0.2) : R(-0.15, 0.25),
        vz: R(-0.3, 0.3),
      });
    }
  }

  function clearAmbParticles() {
    for (const p of ambParts) scene.remove(p.m);
    ambParts.length = 0;
  }

  /* ── Hazards (acid puddles, boss slams, bloater explosions, charge lanes) ── */
  const hzGeo = new THREE.CircleGeometry(1, 20);
  const laneGeo = new THREE.PlaneGeometry(1, 1);
  const warnMat = new THREE.MeshBasicMaterial({ color: P.danger, transparent: true, opacity: 0.35, depthWrite: false });
  const acidMat = new THREE.MeshBasicMaterial({ color: P.acid, transparent: true, opacity: 0.58, depthWrite: false });

  function addHazard(x, z, r, warn, type, dmg, zdmg) {
    const m = new THREE.Mesh(hzGeo, warnMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.06, z);
    m.scale.set(r, r, r);
    scene.add(m);
    hazards.push({ x, z, r, warn, maxWarn: warn, type, dmg, zdmg: zdmg || 0, life: 4.0, m });
  }

  function spawnSpitShot(sx, sz, tx, tz) {
    const m = RIG.flat(0.28, 0.28, 0.28, P.acid, sx, 1.8, sz);
    scene.add(m);
    spitShots.push({ m, sx, sz, tx, tz, t: 0, dur: 0.65 });
  }

  function addAcid(x, z, sx, sz) {
    if (!currentMap) return;
    const cx = clamp(x, -currentMap.width / 2 + 1.5, currentMap.width / 2 - 1.5);
    const cz = clamp(z, -currentMap.depth / 2 + 1.5, currentMap.depth / 2 - 1.5);
    addHazard(cx, cz, 1.75, 0.65, 'acid', 5, 0);
    if (sx !== undefined && sz !== undefined) {
      spawnSpitShot(sx, sz, cx, cz);
    }
  }

  function addChargeLane(x, z, dirX, dirZ, length, width, dur) {
    const m = new THREE.Mesh(laneGeo, warnMat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = -Math.atan2(dirX, dirZ);
    m.scale.set(width, length, 1);
    m.position.set(x + dirX * (length / 2), 0.06, z + dirZ * (length / 2));
    scene.add(m);
    hazards.push({ x, z, r: 0, warn: dur, maxWarn: dur, type: 'lane', dmg: 0, zdmg: 0, life: 0, m });
  }

  // Play a zombie voice, attenuated and panned by where the zombie is relative to the player
  function zvoice(z, ev) {
    AUD.zombie(z.id, ev, Math.hypot(z.x - pp.x, z.z - pp.z), z.x - pp.x);
  }

  /* ── Health Bars & Zombies ───────────────────────────────────────── */
  const barBgGeo = new THREE.PlaneGeometry(1, 0.16);
  const barFgGeo = new THREE.PlaneGeometry(1, 0.16).translate(0.5, 0, 0);
  const barBgMat = new THREE.MeshBasicMaterial({ color: P.nightBlack, depthTest: false });
  const barFgMat = new THREE.MeshBasicMaterial({ color: P.danger, depthTest: false });

  function spawnZombie(charId, x, z, isRising) {
    const def = REG.chars[charId];
    if (!def) return null;
    const stats = def.stats;
    const built = def.build();
    const rig = built.rig;
    const anim = built.anim;

    const isBoss = (charId === 'juggernaut' || charId === 'spore_matron' || charId === 'butcher');
    let maxHp = stats.hp;
    if (isBoss && endless) {
      const cycle = Math.floor((round - 1) / (CF.roundsPerMap * CF.mapsCount));
      maxHp = Math.round(stats.hp * (1 + cycle * CF.bossScalePerCycle));
    }

    rig.baseScale = stats.scale;   // the animator restores this on every clip change
    rig.g.scale.setScalar(stats.scale);
    rig.g.position.set(x, 0, z);
    scene.add(rig.g);

    const bg = new THREE.Mesh(barBgGeo, barBgMat);
    const fg = new THREE.Mesh(barFgGeo, barFgMat);
    bg.visible = fg.visible = false;
    bg.renderOrder = 10;
    fg.renderOrder = 11;
    scene.add(bg, fg);

    const spd = stats.speed * (1 + Math.min(round * CF.zombieSpeedGrowth, CF.zombieSpeedCap));
    const ent = {
      id: charId,
      def,
      rig,
      anim,
      isBoss,
      x,
      z,
      hp: maxHp,
      maxHp,
      sp: spd,
      dmg: stats.dmg,
      sc: stats.scale,
      r: stats.radius,
      pts: stats.pts,
      cd: 0,
      hitFlash: 0,
      barT: 0,
      bg,
      fg,
      bw: Math.max(1, stats.scale * 0.8) * 1.1,
      top: rig.top * stats.scale + 0.5,
      rising: !!isRising,
      riseT: isRising ? 1.2 : 0,
      swelling: false,
      swellT: 0,
      dead: false,
      slotIdx: zombies.length % CF.surroundSlots,
    };

    if (isBoss) {
      UI.showBossBar(stats.name, 100);
    } else if (isRising && window.INTRO) {
      window.INTRO.showZombieIntro(charId, ent);
    }

    zombies.push(ent);
    return ent;
  }

  function damageZombie(z, dmg, kx, kz) {
    if (z.dead || z.swelling) return;
    z.hp -= dmg;
    z.hitFlash = 0.08;
    RIG.setFlash(z.rig, true);
    z.barT = 3.0;
    if (!z.isBoss && !z.rising) {
      z.x += kx;
      z.z += kz;
      pushOut(z, z.r);
    }
    burst(z.x, 1.2, z.z, P.blood, 3);
    UI.spawnFloat(z.x, z.top, z.z, Math.round(dmg * 10) / 10, P.uiText);
    AUD.playHit();
    if (z.hp > 0 && (z.hurtVoiceT || 0) <= T) {
      z.hurtVoiceT = T + 0.45;
      zvoice(z, 'hurt');
    }

    if (z.hp <= 0) {
      if (z.id === 'bloater') {
        // Bloater swells for 0.5s with red warning circle before exploding
        z.swelling = true;
        AUD.playSwell();
        z.swellT = z.def.stats.explodeDelay;
        addHazard(z.x, z.z, z.def.stats.explodeRadius, z.def.stats.explodeDelay, 'slam', z.dmg, 10);
      } else {
        killZombie(z);
      }
    }
  }

  function killZombie(z) {
    if (z.dead) return;
    z.dead = true;
    scene.remove(z.bg, z.fg);
    const idx = zombies.indexOf(z);
    if (idx !== -1) zombies.splice(idx, 1);
    // Bloaters burst into nothing; everyone else collapses with their own death clip
    if (z.id === 'bloater') {
      scene.remove(z.rig.g);
    } else {
      z.deadT = z.isBoss ? 1.6 : 0.9;
      z.rig.g.position.y = 0;
      RIG.setFlash(z.rig, false);
      dying.push(z);
    }

    kills++;
    combo = comboT > 0 ? Math.min(5, combo + 1) : 1;
    comboT = 2.2;
    const gained = z.pts * combo;
    score += gained;

    UI.spawnFloat(z.x, z.top + 0.3, z.z, '+' + gained, '#ffd75e');
    addBloodSplat(z.x, z.z);
    burst(z.x, 1.1, z.z, P.blood, 8);
    burst(z.x, 1.1, z.z, P.walker, 5);
    AUD.playKill();
    if (z.id !== 'bloater') zvoice(z, 'death');

    if (z.id === 'brute' || z.id === 'bloater' || z.isBoss) {
      hitstop = CF.hitstopDuration;
    }
    shake = Math.max(shake, z.isBoss ? 0.9 : 0.14);

    if (z.isBoss) {
      UI.hideBossBar();
      gpxHappy('boss_defeated');
    }

    if (Math.random() < CF.pickupChance) {
      const g = new THREE.Group();
      // 3D voxel heart pickup
      g.add(
        RIG.box(0.24, 0.22, 0.24, P.danger, -0.14, 0.66, 0),
        RIG.box(0.24, 0.22, 0.24, P.danger,  0.14, 0.66, 0),
        RIG.box(0.52, 0.22, 0.24, P.danger,  0.00, 0.50, 0),
        RIG.box(0.32, 0.18, 0.24, P.danger,  0.00, 0.34, 0),
        RIG.box(0.14, 0.14, 0.24, P.danger,  0.00, 0.22, 0)
      );
      g.position.set(z.x, 0, z.z);
      scene.add(g);
      picks.push({ m: g, life: CF.pickupLife });
    }
  }

  // dot=true: continuous damage (acid) — amount is already scaled by dt, no i-frames/sound spam.
  function hurtPlayer(dmg, dot) {
    if (iframes > 0 || st !== 'play') return;
    hp -= dmg;
    combo = 0;
    if (dot) {
      hurtFlash = Math.max(hurtFlash, 0.25);
    } else {
      iframes = 0.4;
      hurtFlash = 1.0;
      shake = Math.max(shake, 0.45);
      AUD.playHurt();
    }
    if (hp <= 0) {
      hp = 0;
      gameOver();
    }
  }

  /* ── Spawn Queue & Ground Emergence ──────────────────────────────── */
  function makeQueue(globalRound) {
    const localR = getMapLocalRound(globalRound);
    const isBoss = (localR === CF.roundsPerMap);
    if (isBoss) {
      const bossId = currentMap.bossId;
      // Boss + small escort of walkers
      return [bossId, 'walker', 'walker', 'walker', 'walker'];
    }

    const allowed = Object.keys(CF.zombies).filter(k => CF.zombies[k].from <= globalRound);
    let budget = CF.roundBudgetStart + CF.roundBudgetGrowth * (globalRound - 1);
    const q = [];
    while (budget > 0) {
      const ok = allowed.filter(k => CF.zombies[k].cost <= budget);
      if (!ok.length) break;
      const t = pick(ok);
      q.push(t);
      budget -= CF.zombies[t].cost;
    }
    return q;
  }

  function pickHotspot() {
    if (!currentMap || !currentMap.hotspots.length) return { x: pp.x + 14, z: pp.z };
    const pool = currentMap.hotspots;

    const far = pool.filter(h => Math.hypot(h.x - pp.x, h.z - pp.z) >= CF.riseMinDistFromPlayer);
    return pick(far.length ? far : pool);
  }

  /* ── Boss Rewards ────────────────────────────────────────────────── */
  // Guaranteed reward for every boss: score bonus, +BOSS_MAXHP_BONUS max HP, full heal, plus 1 of 3 upgrades.
  const BOSS_SCORE_BONUS = 1000;   // x map number
  const BOSS_MAXHP_BONUS = 20;

  const UPGRADES = [
    { id: 'rate',    title: 'RAPID FIRE',    desc: '+25% pistol fire rate',           rare: false, apply: () => { S.rate *= 1.25; } },
    { id: 'dmg',     title: 'HEAVY ROUNDS',  desc: '+40% pistol bullet damage',       rare: false, apply: () => { S.dmg *= 1.40; } },
    { id: 'vital',   title: 'VITALITY',      desc: '+30 max HP and full heal',        rare: false, apply: () => { S.maxHp += 30; hp = S.maxHp; } },
    { id: 'boots',   title: 'COMBAT BOOTS',  desc: '+15% movement speed',             rare: false, apply: () => { S.speed *= 1.15; } },
    { id: 'magnet',  title: 'PICKUP MAGNET', desc: '2x health pickup pull range',     rare: false, apply: () => { S.magnet *= 2.0; } },
    { id: 'pierce',  title: 'PIERCING SHOT', desc: 'Bullets pierce +1 extra zombie',  rare: true,  apply: () => { S.pierce += 1; } },
    { id: 'adren',   title: 'ADRENALINE',    desc: '-35% dash cooldown & +20% speed', rare: true,  apply: () => { S.dashCdMult *= 0.65; S.speed *= 1.2; } },
    { id: 'twin',    title: 'TWIN SHOT',     desc: 'Fire +1 extra bullet per shot',   rare: true,  apply: () => { S.shots += 1; } },
  ];

  function offerBossUpgrades() {
    st = 'upgrade';
    // Guaranteed rewards first
    const bonus = BOSS_SCORE_BONUS * (mapIdx + 1);
    score += bonus;
    S.maxHp += BOSS_MAXHP_BONUS;
    hp = S.maxHp;

    // 2 common + 1 rare, preferring upgrades not yet taken
    const fresh = u => !S.taken[u.id];
    const shuffle = arr => arr.sort(() => Math.random() - 0.5);
    let commons = shuffle(UPGRADES.filter(u => !u.rare && fresh(u)));
    let rares = shuffle(UPGRADES.filter(u => u.rare && fresh(u)));
    if (commons.length < 2) commons = commons.concat(shuffle(UPGRADES.filter(u => !u.rare && !fresh(u))));
    if (!rares.length) rares = shuffle(UPGRADES.filter(u => u.rare));
    offered = shuffle([commons[0], commons[1], rares[0]]);

    UI.showUpgrades(offered, takeUpgrade, {
      title: 'BOSS DEFEATED',
      rewards: ['+' + bonus + ' SCORE', '+' + BOSS_MAXHP_BONUS + ' MAX HP', 'FULL HEAL'],
    });
  }

  function takeUpgrade(idx) {
    if (st !== 'upgrade' || !offered[idx]) return;
    offered[idx].apply();
    S.taken[offered[idx].id] = true;
    AUD.playUpgrade();

    // Check if player just beat Map 3 (Round 15) and hasn't entered endless yet
    if (round === CF.roundsPerMap * CF.mapsCount && !endless) {
      showWinScreen();
      return;
    }

    // Advance to next map
    round++;
    mapIdx = (mapIdx + 1) % MAP_IDS.length;
    startRound(true);
  }

  /* ── Round & Game Flow ───────────────────────────────────────────── */
  function clearEntities() {
    for (const z of zombies) scene.remove(z.rig.g, z.bg, z.fg);
    for (const z of dying) scene.remove(z.rig.g);
    dying = [];
    for (const b of bullets) scene.remove(b.m);
    for (const p of parts) scene.remove(p.m);
    for (const s of splats) scene.remove(s.m);
    for (const k of picks) scene.remove(k.m);
    for (const h of hazards) scene.remove(h.m);
    for (const s of spitShots) scene.remove(s.m);
    zombies = [];
    bullets = [];
    parts = [];
    splats = [];
    picks = [];
    hazards = [];
    spitShots = [];
    UI.hideBossBar();
    UI.clearFloats();
  }

  function startRound(isNewMap) {
    clearEntities();
    const localR = getMapLocalRound(round);
    const isBoss = (localR === CF.roundsPerMap);

    if (isNewMap || !currentMap) {
      loadMap(mapIdx, S.seed + mapIdx * 100 + round);
      UI.setMapTitle('MAP ' + (mapIdx + 1) + ' — ' + currentMap.name);
      mapTitleT = 2.6;
    }

    queue = makeQueue(round);
    waveWait = CF.roundStartDelay;
    spawnT = 0;
    bannerT = 2.4;

    if (isBoss) {
      const bossName = REG.chars[currentMap.bossId].stats.name;
      UI.setBanner('BOSS INCOMING', bossName + ' · CENTRE OF THE MAP', 'boss');
      AUD.playBossWarn();
    } else {
      UI.setBanner('ROUND ' + round, currentMap.name + ' · ' + queue.length + ' ZOMBIES');
      AUD.playRoundStart();
    }

    st = 'play';
    UI.hideOverlay();
  }

  function startNewRun() {
    S = {
      rate: 1,
      dmg: 1,
      speed: 1,
      pierce: 0,
      shots: 1,
      taken: {},
      magnet: 1,
      dashCdMult: 1,
      maxHp: CF.playerHP,
      seed: (Math.random() * 1e6) | 0,
    };
    round = 1;
    mapIdx = 0;
    endless = false;
    score = 0;
    kills = 0;
    combo = 0;
    comboT = 0;
    hp = S.maxHp;
    iframes = 0;
    dashT = 0;
    dashCd = 0;
    if (window.INTRO) window.INTRO.reset();
    gpxGameStart();
    startRound(true);
  }

  function gameOver() {
    st = 'over';
    const isNewBest = score > hi;
    if (score > hi) {
      hi = score;
      try { localStorage.setItem('dh3_hi', String(hi)); } catch (e) {}
    }
    AUD.playGameOver();
    gpxScore(score);
    if (isNewBest) gpxHappy('high_score');
    gpxSad('game_over');
    UI.showPanel(
      'YOU DIED',
      UI.statsHtml([
        ['SCORE', score, 'gold', true],
        ['BEST', hi],
        ['KILLS', kills],
        ['REACHED', 'ROUND ' + round + (currentMap ? ' &middot; ' + currentMap.name : ''), '', true],
      ], isNewBest),
      'RESTART',
      startNewRun,
      'danger-theme'
    );
    UI.showExtraButton('MAIN MENU', showTitle);
  }

  function showWinScreen() {
    st = 'win';
    const isNewBest = score > hi;
    gpxScore(score);
    gpxHappy('city_cleared');
    if (score > hi) {
      hi = score;
      try { localStorage.setItem('dh3_hi', String(hi)); } catch (e) {}
    }
    UI.showPanel(
      'CITY CLEARED',
      '<div style="margin-bottom:10px;">You survived all 3 maps!</div>' +
      UI.statsHtml([
        ['SCORE', score, 'gold', true],
        ['BEST', hi],
        ['KILLS', kills],
      ], isNewBest),
      'RESTART',
      startNewRun
    );
    UI.showExtraButton('PLAY ENDLESS', function () {
      endless = true;
      round++;
      mapIdx = 0;
      startRound(true);
    });
  }

  function pauseGame() {
    if (window.INTRO && window.INTRO.isPaused()) return;
    if (st === 'play') {
      st = 'paused';
      AUD.suspend();
      UI.showPanel('PAUSED', 'WASD move &middot; Mouse aim &middot; LMB shoot &middot; Shift dash &middot; M mute', 'RESUME', resumeGame);
    }
  }

  function resumeGame() {
    if (st === 'paused') {
      st = 'play';
      if (!sdkPaused) AUD.resume();
      UI.hideOverlay();
    }
  }

  window.addEventListener('blur', pauseGame);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) pauseGame();
  });

  /* ── Input Bindings ──────────────────────────────────────────────── */
  INP.bindCanvas(REN.canvas);
  INP.callbacks.onFirstInteract = function () { AUD.init(); };
  INP.callbacks.onPauseToggle = function () {
    if (st === 'play') pauseGame();
    else if (st === 'paused') resumeGame();
  };
  INP.callbacks.onMuteToggle = function () { AUD.toggleMute(); };
  INP.callbacks.onUpgradePick = function (idx) {
    if (st === 'upgrade') takeUpgrade(idx);
  };
  INP.callbacks.onIntroDebug = function () {
    if (window.INTRO) window.INTRO.debugNext({ x: pp.x, z: pp.z, dead: false });
  };
  INP.callbacks.onDash = function () {
    if (st !== 'play' || dashT > 0 || dashCd > 0) return;
    const mv = INP.getMoveVector();
    const dx = mv.len > 0.1 ? mv.x : aim.x;
    const dz = mv.len > 0.1 ? mv.z : aim.z;
    const len = Math.hypot(dx, dz) || 1;
    dashDirX = dx / len;
    dashDirZ = dz / len;
    dashT = CF.dashDuration;
    dashCd = CF.dashCooldown * (S.dashCdMult || 1);
    iframes = Math.max(iframes, CF.dashIframes);
    AUD.playDash();
    burst(pp.x, 0.3, pp.z, P.dust, 6);
  };

  /* ── Main Update ─────────────────────────────────────────────────── */
  function update(dt) {
    T += dt;
    iframes = Math.max(0, iframes - dt);
    comboT = Math.max(0, comboT - dt);
    if (comboT <= 0) combo = 0;

    if (hitstop > 0) {
      hitstop -= dt;
      return;
    }

    // 1. Player movement & dash
    dashCd = Math.max(0, dashCd - dt);
    const mv = INP.getMoveVector();
    let isDashing = false;

    if (dashT > 0) {
      dashT -= dt;
      isDashing = true;
      pp.x += dashDirX * CF.dashSpeed * dt;
      pp.z += dashDirZ * CF.dashSpeed * dt;
    } else {
      const spd = CF.playerSpeed * S.speed;
      pp.x += mv.x * spd * dt;
      pp.z += mv.z * spd * dt;
    }
    pushOut(pp, 0.45);

    const aimVec = INP.getAimVector(pp.x, pp.z, cam);
    if (aimVec) {
      aim.x = aimVec.x;
      aim.z = aimVec.z;
    }

    plRig.g.position.set(pp.x, isDashing ? 0.25 : 0, pp.z);
    plRig.g.rotation.y = Math.atan2(aim.x, aim.z);

    // 2. Pistol firing
    mfT = Math.max(0, mfT - dt);
    playerEnt.muzzleFlash.visible = mfT > 0;
    fireCd = Math.max(0, fireCd - dt);

    let firedThisFrame = false;
    const w = CF.weapons.pistol;
    if (INP.isFiring() && fireCd <= 0) {
      fireCd = w.delay / S.rate;
      mfT = 0.05;
      firedThisFrame = true;
      shake = Math.max(shake, 0.05);

      const baseAngle = Math.atan2(aim.x, aim.z);
      for (let n = 0; n < S.shots; n++) {
        // Extra bullets fan out symmetrically around the aim direction
        const fan = (n - (S.shots - 1) / 2) * 0.12;
        const angle = baseAngle + fan + R(-w.spread, w.spread);
        const bm = RIG.flat(0.14, 0.14, 0.55, P.muzzle, pp.x + aim.x * 1.55, 1.36, pp.z + aim.z * 1.55);
        bm.rotation.y = angle;
        scene.add(bm);
        bullets.push({
          m: bm,
          vx: Math.sin(angle) * CF.bulletSpeed,
          vz: Math.cos(angle) * CF.bulletSpeed,
          life: CF.bulletLife,
          dmg: w.damage * S.dmg,
          pierce: S.pierce,
          hit: [],
        });
      }
      AUD.playShoot();
    }

    REG.chars.player.updateAnim(playerEnt, dt, mv.len > 0.05, firedThisFrame, isDashing);

    // 3. Flow field periodic refresh
    flowTimer -= dt;
    const pCell = worldToCell(pp.x, pp.z);
    if (flowTimer <= 0 || pCell.col !== lastPlayerCol || pCell.row !== lastPlayerRow) {
      flowTimer = 1 / CF.flowFieldRefreshRate;
      rebuildFlowField();
    }

    // 4. Spawning via ground emergence
    waveWait -= dt;
    spawnT -= dt;
    let risingCount = 0;
    for (let i = 0; i < zombies.length; i++) if (zombies[i].rising) risingCount++;

    if (waveWait <= 0 && queue.length && spawnT <= 0 && zombies.length < CF.maxZombies && risingCount < CF.maxSimultaneousRises) {
      spawnT = Math.max(CF.spawnRateMin, CF.spawnRateStart - round * 0.05);
      const nextId = queue.shift();
      const isBoss = (nextId === 'juggernaut' || nextId === 'spore_matron' || nextId === 'butcher');
      if (isBoss) {
        const boss = spawnZombie(nextId, currentMap.bossStart.x, currentMap.bossStart.z, false);
        if (boss) zvoice(boss, 'roar');
      } else {
        const hs = pickHotspot();
        burst(hs.x, 0.2, hs.z, P.dust, 8);
        AUD.playRise();
        spawnZombie(nextId, hs.x + R(-0.4, 0.4), hs.z + R(-0.4, 0.4), true);
      }
    }

    // Idle groans: a random living zombie moans every so often (quieter, fewer voices)
    groanT -= dt;
    if (groanT <= 0) {
      groanT = R(1.6, 3.4);
      if (zombies.length) {
        const gz = zombies[(Math.random() * zombies.length) | 0];
        if (!gz.rising && !gz.swelling) zvoice(gz, 'idle');
      }
    }

    // 5. Bullets update
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      const bp = b.m.position;
      b.life -= dt;
      let dead = b.life <= 0;
      const stepN = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vz) * dt / 0.4));
      const sdt = dt / stepN;

      for (let n = 0; n < stepN && !dead; n++) {
        bp.x += b.vx * sdt;
        bp.z += b.vz * sdt;
        if (pointHitsWall(bp.x, bp.z)) {
          dead = true;
          burst(bp.x, 1.1, bp.z, P.muzzle, 3);
          break;
        }
        for (let zi = zombies.length - 1; zi >= 0; zi--) {
          const z = zombies[zi];
          if (z.dead || z.rising) continue;
          if (b.hit.indexOf(z) !== -1) continue;
          if (Math.hypot(z.x - bp.x, z.z - bp.z) < z.r + 0.25) {
            b.hit.push(z);
            damageZombie(z, b.dmg, b.vx * w.knockback, b.vz * w.knockback);
            if (b.pierce-- <= 0) {
              dead = true;
              break;
            }
          }
        }
      }

      if (dead) {
        scene.remove(b.m);
        bullets.splice(i, 1);
      }
    }

    // 6. Zombies update
    for (const z of zombies.slice()) {
      if (z.dead) continue;

      if (z.hitFlash > 0) {
        z.hitFlash -= dt;
        if (z.hitFlash <= 0) RIG.setFlash(z.rig, false);
      }

      // Ground emergence phase
      if (z.rising) {
        z.riseT -= dt;
        z.def.updateAnim(z, dt, false);
        if (z.riseT <= 0) {
          z.rising = false;
          zvoice(z, z.isBoss ? 'roar' : 'rise');
          z.rig.g.rotation.x = 0;
        }
        continue;
      }

      // Bloater pre-explosion swell phase
      if (z.swelling) {
        z.swellT -= dt;
        z.def.updateAnim(z, dt, false);
        if (z.swellT <= 0) {
          killZombie(z);
        }
        continue;
      }

      const dx = pp.x - z.x;
      const dz = pp.z - z.z;
      const dist = Math.hypot(dx, dz) || 1;
      z.cd = Math.max(0, z.cd - dt);
      z.attackT = Math.max(0, (z.attackT || 0) - dt);

      const flowVec = getFlowVec(z.x, z.z);
      const ai = z.def.updateAI(z, dt, pp, flowVec);

      // Handle special AI events
      if (ai.didSpit) {
        AUD.playSpit();
        if (z.id === 'spore_matron') {
          for (let k = 0; k < 3; k++) addAcid(pp.x + R(-3.2, 3.2), pp.z + R(-3.2, 3.2), z.x, z.z);
        } else {
          addAcid(pp.x, pp.z, z.x, z.z);
        }
      }
      if (ai.didSpawn) {
        zvoice(z, 'roar');
        for (let k = 0; k < 4 && zombies.length < CF.maxZombies; k++) {
          const sx = z.x + R(-1.8, 1.8);
          const sz = z.z + R(-1.8, 1.8);
          const spawned = spawnZombie('walker', sx, sz, true);
          if (spawned) {
            pushOut(spawned, spawned.r);
            spawned.rig.g.position.set(spawned.x, 0, spawned.z);
          }
        }
      }
      if (ai.didSlam) {
        AUD.playSlam();
        addHazard(z.x, z.z, z.def.stats.slamRadius, 0.35, 'slam', z.def.stats.slamDamage, 0);
      }
      if (z.id === 'juggernaut' && ai.phaseName === 'windup' && !z.laneShown) {
        z.laneShown = true;
        zvoice(z, 'roar');
        addChargeLane(z.x, z.z, z.chargeDirX, z.chargeDirZ, 16, 2.6, 0.9);
      }
      if (ai.phaseName !== 'windup') {
        z.laneShown = false;
      }
      if (z.id === 'leaper') {
        if (ai.phaseName === 'leap' && !z.leapSnd) { z.leapSnd = true; AUD.playLeap(); zvoice(z, 'attack'); }
        if (ai.phaseName !== 'leap') z.leapSnd = false;
      }

      // Surround offset for close melee zombies
      let ux = ai.ux;
      let uz = ai.uz;
      if (!z.isBoss && dist < 4.5 && dist > 1.2 && ai.moving) {
        const slotAngle = (z.slotIdx / CF.surroundSlots) * Math.PI * 2;
        const tx = pp.x + Math.cos(slotAngle) * CF.surroundRadius;
        const tz = pp.z + Math.sin(slotAngle) * CF.surroundRadius;
        const sdx = tx - z.x;
        const sdz = tz - z.z;
        const sl = Math.hypot(sdx, sdz) || 1;
        ux = ux * 0.65 + (sdx / sl) * 0.35;
        uz = uz * 0.65 + (sdz / sl) * 0.35;
      }

      // Separation push-apart
      let sepX = 0, sepZ = 0;
      for (let j = 0; j < zombies.length; j++) {
        const o = zombies[j];
        if (o === z || o.rising) continue;
        const ex = z.x - o.x;
        const ez = z.z - o.z;
        const d2 = ex * ex + ez * ez;
        const mr = z.r + o.r;
        if (d2 < mr * mr && d2 > 1e-4) {
          const q = Math.sqrt(d2);
          sepX += ex / q;
          sepZ += ez / q;
        }
      }

      const ox = z.x;
      const oz = z.z;
      if (ai.moving) {
        z.x += (ux * ai.speed + sepX * 2.0) * dt;
        z.z += (uz * ai.speed + sepZ * 2.0) * dt;
      } else if (sepX !== 0 || sepZ !== 0) {
        z.x += sepX * 1.5 * dt;
        z.z += sepZ * 1.5 * dt;
      }
      pushOut(z, z.r);

      // Wall-slide fallback if blocked by an obstacle
      if (ai.moving && Math.hypot(z.x - ox, z.z - oz) < ai.speed * dt * 0.25) {
        const s1x = z.x - uz * ai.speed * dt;
        const s1z = z.z + ux * ai.speed * dt;
        const s2x = z.x + uz * ai.speed * dt;
        const s2z = z.z - ux * ai.speed * dt;
        const d1 = Math.hypot(pp.x - s1x, pp.z - s1z);
        const d2 = Math.hypot(pp.x - s2x, pp.z - s2z);
        z.x = d1 < d2 ? s1x : s2x;
        z.z = d1 < d2 ? s1z : s2z;
        pushOut(z, z.r);
      }

      // Juggernaut wall crash -> stun
      if (z.id === 'juggernaut' && ai.phaseName === 'charge') {
        const moved = Math.hypot(z.x - ox, z.z - oz);
        if (moved < ai.speed * dt * 0.25) {
          z.phase = 3; // STUN
          z.phaseT = z.def.stats.stunTime;
          shake = Math.max(shake, 0.55);
          AUD.playExplosion();
        }
      }

      z.rig.g.position.set(z.x, 0, z.z);
      z.rig.g.rotation.y = Math.atan2(dx, dz);
      z.def.updateAnim(z, dt, ai.moving, ai.phaseName || ai.didSpit, ai.didSpit);

      // Health bar update
      if (z.barT > 0) z.barT -= dt;
      const showBar = !z.isBoss && z.barT > 0;
      z.bg.visible = z.fg.visible = showBar;
      if (showBar) {
        z.bg.position.set(z.x, z.top, z.z);
        z.fg.position.set(z.x - z.bw / 2, z.top, z.z);
        z.bg.scale.set(z.bw + 0.06, 1.3, 1);
        z.fg.scale.set(z.bw * Math.max(0, z.hp) / z.maxHp, 1, 1);
        z.bg.quaternion.copy(cam.quaternion);
        z.fg.quaternion.copy(cam.quaternion);
      }

      if (z.isBoss) {
        UI.showBossBar(z.def.stats.name, (z.hp / z.maxHp) * 100);
      }

      // Melee contact damage
      if (z.cd <= 0 && dist < z.r + 0.55) {
        z.cd = 0.85;
        z.attackT = 0.3;   // plays the lunge clip
        hurtPlayer(z.dmg);
        AUD.playZombieAttack();
        zvoice(z, 'attack');
        if (st !== 'play') return;
      }
    }

    // 7. Hazards update
    for (let i = hazards.length - 1; i >= 0; i--) {
      const h = hazards[i];
      const dp = Math.hypot(pp.x - h.x, pp.z - h.z);
      if (h.warn > 0) {
        h.warn -= dt;
        if (h.type === 'slam' && h.maxWarn > 0) {
          const pScale = h.r * (0.4 + 0.6 * (1 - h.warn / h.maxWarn));
          h.m.scale.set(pScale, pScale, pScale);
        }
        if (h.warn <= 0) {
          if (h.type === 'slam') {
            if (dp < h.r) hurtPlayer(h.dmg);
            if (h.zdmg > 0) {
              for (const z of zombies.slice()) {
                if (Math.hypot(z.x - h.x, z.z - h.z) < h.r) damageZombie(z, h.zdmg, 0, 0);
              }
            }
            burst(h.x, 0.5, h.z, P.burntOrange, 14);
            shake = Math.max(shake, 0.6);
            AUD.playExplosion();
            scene.remove(h.m);
            hazards.splice(i, 1);
            if (st !== 'play') return;
          } else if (h.type === 'lane') {
            scene.remove(h.m);
            hazards.splice(i, 1);
          } else {
            h.m.material = acidMat;
          }
        }
      } else {
        h.life -= dt;
        if (dp < h.r) {
          hurtPlayer(h.dmg * dt, true);
          if (st !== 'play') return;
        }
        if (h.life <= 0) {
          scene.remove(h.m);
          hazards.splice(i, 1);
        }
      }
    }

    // 7b. Arcing acid spit projectiles
    for (let i = spitShots.length - 1; i >= 0; i--) {
      const s = spitShots[i];
      s.t += dt;
      const u = Math.min(1, s.t / s.dur);
      s.m.position.x = s.sx + (s.tx - s.sx) * u;
      s.m.position.z = s.sz + (s.tz - s.sz) * u;
      s.m.position.y = 1.8 * (1 - u) + 3.2 * 4 * u * (1 - u) + 0.1 * u;
      s.m.rotation.x += dt * 10;
      s.m.rotation.y += dt * 8;
      if (u >= 1) {
        burst(s.tx, 0.25, s.tz, P.acid, 7);
        AUD.playAcidSplat();
        scene.remove(s.m);
        spitShots.splice(i, 1);
      }
    }

    // 8. Pickups update
    const pullR = 1.2 * S.magnet;
    for (let i = picks.length - 1; i >= 0; i--) {
      const k = picks[i];
      k.life -= dt;
      k.m.rotation.y += dt * 2.2;
      k.m.visible = k.life > 3 || Math.floor(T * 8) % 2 === 0;
      const dx = pp.x - k.m.position.x;
      const dz = pp.z - k.m.position.z;
      const d = Math.hypot(dx, dz);
      if (d < pullR && d > 0.1) {
        k.m.position.x += (dx / d) * 8 * dt;
        k.m.position.z += (dz / d) * 8 * dt;
      }
      if (d < 1.1) {
        const healAmt = S.maxHp / 5; // 1 full heart
        hp = Math.min(S.maxHp, hp + healAmt);
        AUD.playPickup();
        UI.spawnFloat(pp.x, 2.0, pp.z, '+1 HEART', '#3aff6a');
        k.life = 0;
      }
      if (k.life <= 0) {
        scene.remove(k.m);
        picks.splice(i, 1);
      }
    }

    // 8b. Death animations (corpses fall, then fade by sinking)
    for (let i = dying.length - 1; i >= 0; i--) {
      const z = dying[i];
      z.deadT -= dt;
      z.def.updateAnim(z, dt, false);
      if (z.deadT < 0.35) z.rig.g.position.y = -(0.35 - z.deadT) * 1.4;
      if (z.deadT <= 0) {
        scene.remove(z.rig.g);
        dying.splice(i, 1);
      }
    }

    // 9. Particles & splats fade
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.vy -= 14 * dt;
      p.m.position.x += p.vx * dt;
      p.m.position.y = Math.max(0.08, p.m.position.y + p.vy * dt);
      p.m.position.z += p.vz * dt;
      p.life -= dt;
      if (p.life <= 0) {
        scene.remove(p.m);
        parts.splice(i, 1);
      }
    }

    for (let i = splats.length - 1; i >= 0; i--) {
      splats[i].life -= dt;
      if (splats[i].life <= 0) {
        scene.remove(splats[i].m);
        splats.splice(i, 1);
      }
    }

    // 10. Dynamic map lights & ambient particles
    if (currentMap) {
      for (const dl of currentMap.dynamicLights) {
        if (dl.flicker) {
          dl.light.intensity = dl.baseIntensity * (Math.sin(T * 24 + dl.phase) > -0.6 ? 1.0 : 0.25);
        } else if (dl.pulse) {
          dl.light.intensity = dl.baseIntensity * (0.8 + 0.35 * Math.sin(T * 5 + dl.phase));
        }
      }
      for (const ap of ambParts) {
        ap.m.position.x += ap.vx * dt;
        ap.m.position.y += ap.vy * dt;
        ap.m.position.z += ap.vz * dt;
        if (ap.m.position.y < 0.1) ap.m.position.y = 4.5;
        if (ap.m.position.y > 4.6) ap.m.position.y = 0.2;
        if (ap.m.position.x > currentMap.width / 2) ap.m.position.x = -currentMap.width / 2;
      }
    }

    // 11. Round end check — upgrades ONLY after beating boss!
    if (!queue.length && !zombies.length && waveWait <= 0) {
      score += 50 * round;
      const isBossRound = (getMapLocalRound(round) === CF.roundsPerMap);
      if (isBossRound) {
        hp = S.maxHp;
        offerBossUpgrades();
      } else {
        gpxLevel(round);
        round++;
        startRound(false);
      }
    }
  }

  /* ── Main Loop ───────────────────────────────────────────────────── */
  const clock = new THREE.Clock();

  function loop() {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, clock.getDelta());

    const isIntroPaused = window.INTRO && window.INTRO.isPaused();
    if (st === 'play' && !isIntroPaused && !sdkPaused) {
      update(dt);
    }
    if (!isIntroPaused) {
      updateLaserSight();
    }
    if (window.INTRO) {
      window.INTRO.update(dt, st === 'play');
    }

    const k = 1 - Math.exp(-8 * dt);
    camTarget.x += (pp.x - camTarget.x) * k;
    camTarget.z += (pp.z - camTarget.z) * k;

    shake *= CF.shakeDecay;
    bannerT = Math.max(0, bannerT - dt);
    mapTitleT = Math.max(0, mapTitleT - dt);
    hurtFlash = Math.max(0, hurtFlash - dt * 2.2);

    const mw = currentMap ? currentMap.width : 72;
    const md = currentMap ? currentMap.depth : 48;
    REN.updateCamera(camTarget.x, camTarget.z, mw, md, shake, pp.x, pp.z, aim.x, aim.z);

    UI.updateFloats(dt, cam);
    UI.updateHUD({
      score,
      combo,
      round,
      totalRounds: endless ? null : CF.mapsCount * CF.roundsPerMap,
      mapName: currentMap ? currentMap.name : '',
      hp,
      maxHp: S.maxHp || CF.playerHP,
      hi,
      foes: queue.length + zombies.length,
      comboRatio: comboT / 2.2,
      dashRatio: 1 - dashCd / (CF.dashCooldown * (S.dashCdMult || 1)),
      dashReady: dashCd <= 0,
      muted: AUD.isMuted(),
      bannerT,
      mapTitleT,
      hurtOpacity: hurtFlash * 0.4 + (hp < 25 && st === 'play' ? 0.12 + 0.08 * Math.sin(T * 8) : 0),
    });

    REN.render();
  }

  /* ── Boot ────────────────────────────────────────────────────────── */
  S = { rate: 1, dmg: 1, speed: 1, pierce: 0, shots: 1, taken: {}, magnet: 1, dashCdMult: 1, maxHp: CF.playerHP, seed: 1 };
  loadMap(0, 1, 1);

  // Home screen: its own night scene covers the canvas, so the map is never visible behind it
  function showTitle() {
    UI.hideOverlay();
    if (window.TITLE) {
      window.TITLE.show({
        best: hi,
        onStart: function () {
          window.TITLE.hide();
          startNewRun();
        },
      });
    } else {
      startNewRun();
    }
  }
  showTitle();

  loop();
  gpxLoaded();
}());
