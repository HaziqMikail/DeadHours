// characters/boss-spore-matron.js — Spore Matron boss for DEAD HOURS v3
// Map 2 boss (Round 10). Ranged + summoner pattern.
// Depends on: core/registry.js, core/rig.js, core/animator.js, palette.js

(function () {
  'use strict';

  const STATS = {
    id:       'spore_matron',
    name:     'SPORE MATRON',
    hp:       150,
    speed:    1.6,
    dmg:      10,          // acid DoT via hazards
    scale:    2.0,
    pts:      350,
    radius:   1.0,
    // attacks
    spitCount:     3,     // acid balls per spit volley
    spitSpread:    0.4,   // radians spread between balls
    spitCooldown:  4.0,
    spitRange:     20.0,
    spawnCooldown: 10.0,
    spawnCount:    4,     // walkers spawned
    prefRange:     10.0,  // tries to stay at this distance from player
  };

  function build() {
    const P = window.PALETTE;
    const { makeChar, box, flat } = window.RIG;
    const { Animator, makeWalkClip, makeIdleClip, makeHitClip, makeDeathClip,
            makeBossWindupClip, makeBossStunClip } = window.ANIMATOR;

    const rig = makeChar({
      skin:  P.bloater,
      shirt: P.bloater,
      pants: P.darkGreen,
      w:     1.7,
      eyes:  true,
      eyeColor: P.acid,
    });

    // pustule bumps
    for (let i = 0; i < 6; i++) {
      const px = (Math.random() - 0.5) * 1.0;
      const py = 0.9 + Math.random() * 0.9;
      const ps = 0.18 + Math.random() * 0.22;
      rig.g.add(box(ps, ps, ps * 0.7, P.bloaterPatch, px, py, 0.28));
    }

    // toxic crown pustules
    rig.g.add(box(0.28, 0.28, 0.20, P.acid, -0.35, 2.55, 0.0));
    rig.g.add(box(0.28, 0.28, 0.20, P.acid,  0.35, 2.55, 0.0));
    rig.g.add(box(0.22, 0.30, 0.18, P.acid,  0.00, 2.70, 0.0));

    // toxic glow skin patches
    rig.g.add(flat(0.12, 0.12, 0.08, P.acid,  0.50, 1.50, 0.30));
    rig.g.add(flat(0.12, 0.12, 0.08, P.acid, -0.45, 1.80, 0.30));

    const anim = new Animator(rig);
    anim.addClip(makeWalkClip(0.6));
    anim.addClip(makeIdleClip());
    anim.addClip(makeHitClip());
    anim.addClip(makeDeathClip());
    anim.addClip(makeBossWindupClip());
    anim.addClip(makeBossStunClip());
    anim.play('idle');

    return { rig, anim };
  }

  /**
   * updateAI — strafe, spit, spawn walkers.
   * Returns { ux, uz, speed, moving, phaseName, didSpit (bool), didSpawn (bool) }
   * Caller creates acid hazards and spawns walkers on those flags.
   */
  function updateAI(state, dt, pp, flowVec) {
    if (state.spitT   === undefined) state.spitT   = STATS.spitCooldown * 0.5;
    if (state.spawnT  === undefined) state.spawnT  = STATS.spawnCooldown;
    if (state.strafeT === undefined) state.strafeT = 2.0;
    if (state.strafeDir === undefined) state.strafeDir = 1;

    const dx = pp.x - state.x;
    const dz = pp.z - state.z;
    const dist = Math.hypot(dx, dz) || 1;
    const ux0 = dx / dist;
    const uz0 = dz / dist;

    state.spitT   -= dt;
    state.spawnT  -= dt;
    state.strafeT -= dt;

    if (state.strafeT <= 0) {
      state.strafeT = 1.5 + Math.random() * 1.5;
      state.strafeDir *= -1;
    }

    let ux, uz, moving = true;

    if (dist < STATS.prefRange * 0.8) {
      // back off
      ux = -ux0; uz = -uz0;
    } else if (dist > STATS.prefRange * 1.3) {
      // close in
      if (flowVec && (Math.abs(flowVec.x) > 0.01 || Math.abs(flowVec.z) > 0.01)) {
        ux = flowVec.x; uz = flowVec.z;
      } else {
        ux = ux0; uz = uz0;
      }
    } else {
      // strafe sideways
      ux = -uz0 * state.strafeDir;
      uz =  ux0 * state.strafeDir;
    }

    let didSpit = false, didSpawn = false;

    if (state.spitT <= 0 && dist < STATS.spitRange) {
      state.spitT = STATS.spitCooldown;
      didSpit = true;
      moving = false;
    }
    if (state.spawnT <= 0) {
      state.spawnT = STATS.spawnCooldown;
      didSpawn = true;
    }

    return { ux, uz, speed: state.sp, moving, phaseName: 'chase', didSpit, didSpawn };
  }

  function updateAnim(state, dt, moving, phaseName, spitting) {
    const anim = state.anim;
    if (state.dead) { anim.forcePlay('death'); anim.update(dt); return; }

    if (spitting) {
      anim.play('windup');
    } else if (state.hitFlash > 0) {
      anim.play('hit');
    } else if (moving) {
      anim.play('walk');
    } else {
      anim.play('idle');
    }
    anim.update(dt);
  }

  window.REGISTRY.chars.spore_matron = { build, updateAI, updateAnim, stats: STATS };

}());
