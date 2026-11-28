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
    const { Animator, makeWaddleClip, makeIdleClip, makeHitClip, makeBossDeathClip,
            makeBossWindupClip, makeBossStunClip, makeSummonClip, makeAttackClip } = window.ANIMATOR;

    const rig = makeChar({
      skin:  P.bloater,
      shirt: P.bloater,
      pants: P.darkGreen,
      w:     1.7,
      eyes:  true,
      eyeColor: P.acid,
    });

    // Everything is attached to body parts so it sways and heaves with the animation.
    // Fixed (not random) layout so the boss always looks the same.
    const pods = [];
    const podSpots = [[-0.40, 0.35, 0.28, 0.34], [0.30, 0.15, 0.30, 0.28], [0.00, -0.25, 0.30, 0.38],
                      [-0.35, -0.30, 0.28, 0.24], [0.40, 0.45, 0.26, 0.22], [0.05, 0.55, 0.26, 0.20]];
    podSpots.forEach(function (sp) {
      const pod = box(sp[3], sp[3], sp[3] * 0.7, P.bloaterPatch, sp[0], sp[1], sp[2]);
      rig.torso.add(pod);
      pods.push(pod);
    });
    // Glowing spore sacs on the back that pulse with each volley
    const sacs = [
      box(0.40, 0.46, 0.30, P.acid, -0.30, 0.30, -0.36, false),
      box(0.34, 0.40, 0.28, P.acid,  0.30, 0.10, -0.36, false),
      box(0.28, 0.34, 0.24, P.acid,  0.00, 0.55, -0.34, false),
    ];
    sacs.forEach(function (m) { rig.torso.add(m); });
    rig.sacs = sacs;

    // Mushroom-crown on the head: stalks + caps, glowing underneath
    rig.head.add(
      box(0.14, 0.30, 0.14, P.darkGreen, -0.22, 0.45, 0, false),
      box(0.14, 0.40, 0.14, P.darkGreen,  0.20, 0.50, 0.05, false),
      box(0.40, 0.14, 0.40, P.bloaterPatch, -0.22, 0.66, 0),
      box(0.50, 0.16, 0.50, P.bloaterPatch,  0.20, 0.78, 0.05),
      flat(0.30, 0.04, 0.30, P.acid, -0.22, 0.58, 0),
      flat(0.40, 0.04, 0.40, P.acid,  0.20, 0.69, 0.05)
    );
    // Gaping, acid-dripping maw
    rig.head.add(
      box(0.38, 0.18, 0.08, P.nightBlack, 0, -0.14, 0.31, false),
      box(0.08, 0.30, 0.06, P.acid, -0.10, -0.32, 0.32, false),
      box(0.08, 0.22, 0.06, P.acid,  0.10, -0.28, 0.32, false)
    );
    // Long tendril arms: oversized fingers hanging from each hand
    rig.aL.add(box(0.14, 0.50, 0.14, P.darkGreen, -0.10, -1.05, 0, false), box(0.14, 0.40, 0.14, P.darkGreen, 0.10, -1.00, 0, false));
    rig.aR.add(box(0.14, 0.50, 0.14, P.darkGreen, -0.10, -1.05, 0, false), box(0.14, 0.40, 0.14, P.darkGreen, 0.10, -1.00, 0, false));

    const anim = new Animator(rig);
    anim.addClip(makeWaddleClip(0.5));
    anim.addClip(makeIdleClip());
    anim.addClip(makeHitClip());
    anim.addClip(makeBossDeathClip());
    anim.addClip(makeSummonClip());
    anim.addClip(makeAttackClip());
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
      state.summonT = 1.0;
      didSpawn = true;
      moving = false;
    }

    return { ux, uz, speed: state.sp, moving, phaseName: 'chase', didSpit, didSpawn };
  }

  function updateAnim(state, dt, moving, phaseName, spitting) {
    const anim = state.anim;
    if (state.dead) { anim.play('death'); anim.update(dt); return; }

    const rig = state.rig;
    // Spore sacs breathe constantly and flare during a volley or a summon
    if (rig.sacs) {
      const flare = (spitting || (state.summonT > 0)) ? 0.5 : 0;
      for (let i = 0; i < rig.sacs.length; i++) {
        const k = 1 + Math.sin((state.x + i * 2) + performance.now() * 0.004 + i) * 0.08 + flare;
        rig.sacs[i].scale.set(k, k, k);
      }
    }
    state.summonT = Math.max(0, (state.summonT || 0) - dt);

    if (state.summonT > 0) {
      anim.play('summon');
    } else if (spitting) {
      anim.play('windup');
    } else if (state.attackT > 0) {
      anim.play('attack');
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
