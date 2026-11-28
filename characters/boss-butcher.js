// characters/boss-butcher.js — Butcher boss for DEAD HOURS v3
// Map 3 boss (Round 15). Ground-slam AoE + dash strike pattern.
// Depends on: core/registry.js, core/rig.js, core/animator.js, palette.js

(function () {
  'use strict';

  const STATS = {
    id:       'butcher',
    name:     'THE BUTCHER',
    hp:       200,
    speed:    2.0,
    dmg:      20,
    scale:    2.2,
    pts:      500,
    radius:   1.1,
    // slam
    slamWindupTime:  0.8,
    slamRadius:      4.5,
    slamDamage:      20,
    slamCooldown:    5.0,
    slamWarnTime:    0.8,   // how long the shrinking circle shows
    // dash
    dashWindupTime:  0.4,
    dashSpeed:       14.0,
    dashDuration:    0.4,
    dashCooldown:    3.5,
  };

  // phase enum
  const PH = { CHASE: 0, SLAM_WINDUP: 1, SLAM: 2, DASH_WINDUP: 3, DASH: 4 };

  function build() {
    const P = window.PALETTE;
    const { makeChar, box, flat } = window.RIG;
    const { Animator, makeBossPlodClip, makeIdleClip, makeHitClip, makeBossDeathClip,
            makeBossWindupClip, makeBossChargeClip, makeBossStunClip,
            makeBossSlamWindupClip, makeBossSlamClip, makeAttackClip } = window.ANIMATOR;

    const rig = makeChar({
      skin:  P.walker,
      shirt: P.dirt,
      pants: P.nightBlack,
      w:     1.3,
      lh:    1.2,
      eyes:  true,
      eyeColor: P.danger,
    });

    // Blood-stained leather apron + straps, attached to the torso so it moves with the body
    rig.torso.add(
      box(0.95, 1.20, 0.14, P.dust,  0, -0.05, 0.28),
      box(0.80, 0.80, 0.12, P.blood, 0, -0.20, 0.30),
      box(0.12, 0.90, 0.10, P.nightBlack, -0.32, 0.20, 0.30, false),   // shoulder straps
      box(0.12, 0.90, 0.10, P.nightBlack,  0.32, 0.20, 0.30, false),
      box(0.14, 0.14, 0.14, P.concrete, 0, 0.50, -0.28),               // spine ridge
      box(0.12, 0.12, 0.12, P.concrete, 0, 0.20, -0.26),
      box(0.10, 0.10, 0.10, P.concrete, 0, -0.10, -0.24)
    );
    // Butcher's belt with hanging cleavers
    rig.torso.add(box(0.95, 0.14, 0.58, P.nightBlack, 0, -0.50, 0, false));
    for (let i = -1; i <= 1; i++) {
      rig.torso.add(box(0.10, 0.34, 0.06, P.metal, i * 0.32, -0.74, 0.30, false),
                    box(0.22, 0.20, 0.06, P.metal, i * 0.32, -0.95, 0.30, false));
    }
    // Hook arm: big meat hook + chain, on the right arm
    rig.aR.add(
      box(0.10, 0.90, 0.10, P.metal, 0, -0.45, 0),
      box(0.35, 0.10, 0.10, P.metal, 0.17, -0.90, 0),
      box(0.10, 0.25, 0.10, P.metal, 0.34, -0.80, 0),
      box(0.12, 0.12, 0.12, P.concrete, 0, -1.05, 0, false)
    );
    // Left hand: giant cleaver
    const cleaver = new THREE.Group();
    cleaver.add(
      box(0.10, 0.40, 0.10, P.wood, 0, -0.95, 0),
      box(0.14, 0.60, 0.70, P.metal, 0, -1.40, 0.20),
      flat(0.16, 0.50, 0.06, P.pickup, 0, -1.40, 0.56)       // bright edge
    );
    rig.aL.add(cleaver);
    // Sack mask with stitched eye holes and a bloody grin
    rig.head.add(
      box(0.68, 0.68, 0.68, P.dust, 0, 0.0, 0),
      box(0.16, 0.14, 0.06, P.nightBlack, -0.15, 0.08, 0.35, false),
      box(0.16, 0.14, 0.06, P.nightBlack,  0.15, 0.08, 0.35, false),
      flat(0.46, 0.08, 0.04, P.blood, 0, -0.18, 0.35),
      box(0.04, 0.16, 0.04, P.nightBlack, -0.16, -0.18, 0.36, false),
      box(0.04, 0.16, 0.04, P.nightBlack,  0.00, -0.18, 0.36, false),
      box(0.04, 0.16, 0.04, P.nightBlack,  0.16, -0.18, 0.36, false)
    );

    const anim = new Animator(rig);
    anim.addClip(makeBossPlodClip(0.85));
    anim.addClip(makeIdleClip());
    anim.addClip(makeHitClip());
    anim.addClip(makeBossDeathClip());
    anim.addClip(makeAttackClip());
    anim.addClip(makeBossWindupClip());
    anim.addClip(makeBossChargeClip());
    anim.addClip(makeBossStunClip());
    anim.addClip(makeBossSlamWindupClip());
    anim.addClip(makeBossSlamClip());
    anim.play('idle');

    return { rig, anim };
  }

  /**
   * updateAI — 2 attack types on independent cooldowns.
   * state fields: phase, phaseT, slamT, dashT, dashDirX, dashDirZ
   * Returns { ux, uz, speed, moving, phaseName, didSlam, didDash }
   *   didSlam: true on the frame the slam AoE should trigger (caller draws shrinking circle + deals damage)
   *   didDash:  true while dashing (caller should check player contact)
   */
  function updateAI(state, dt, pp, flowVec) {
    if (state.phase   === undefined) { state.phase = PH.CHASE; state.phaseT = 0; }
    if (state.slamT   === undefined) state.slamT  = STATS.slamCooldown * 0.4;
    if (state.dashT   === undefined) state.dashT  = STATS.dashCooldown * 0.7;

    const dx = pp.x - state.x;
    const dz = pp.z - state.z;
    const dist = Math.hypot(dx, dz) || 1;

    state.phaseT -= dt;
    state.slamT  -= dt;
    state.dashT  -= dt;

    // only pick new attack when in CHASE phase
    if (state.phase === PH.CHASE) {
      let ux, uz;
      if (flowVec && (Math.abs(flowVec.x) > 0.01 || Math.abs(flowVec.z) > 0.01)) {
        ux = flowVec.x; uz = flowVec.z;
      } else {
        ux = dx / dist; uz = dz / dist;
      }

      // prioritise slam if in range
      if (state.slamT <= 0 && dist < STATS.slamRadius * 2) {
        state.slamT  = STATS.slamCooldown;
        state.phase  = PH.SLAM_WINDUP;
        state.phaseT = STATS.slamWindupTime;
        return { ux: 0, uz: 0, speed: 0, moving: false, phaseName: 'slam_windup' };
      }

      // dash if in range
      if (state.dashT <= 0 && dist < 12) {
        state.dashT    = STATS.dashCooldown;
        state.phase    = PH.DASH_WINDUP;
        state.phaseT   = STATS.dashWindupTime;
        state.dashDirX = dx / dist;
        state.dashDirZ = dz / dist;
        return { ux: 0, uz: 0, speed: 0, moving: false, phaseName: 'dash_windup' };
      }

      return { ux, uz, speed: state.sp, moving: true, phaseName: 'chase' };
    }

    if (state.phase === PH.SLAM_WINDUP) {
      if (state.phaseT <= 0) {
        state.phase  = PH.SLAM;
        state.phaseT = 0.3; // brief slam hold
        return { ux: 0, uz: 0, speed: 0, moving: false, phaseName: 'slam', didSlam: true };
      }
      return { ux: 0, uz: 0, speed: 0, moving: false, phaseName: 'slam_windup' };
    }

    if (state.phase === PH.SLAM) {
      if (state.phaseT <= 0) {
        state.phase = PH.CHASE;
      }
      return { ux: 0, uz: 0, speed: 0, moving: false, phaseName: 'slam_recover' };
    }

    if (state.phase === PH.DASH_WINDUP) {
      if (state.phaseT <= 0) {
        state.phase  = PH.DASH;
        state.phaseT = STATS.dashDuration;
      }
      return { ux: 0, uz: 0, speed: 0, moving: false, phaseName: 'dash_windup' };
    }

    if (state.phase === PH.DASH) {
      if (state.phaseT <= 0) {
        state.phase = PH.CHASE;
        return { ux: 0, uz: 0, speed: 0, moving: false, phaseName: 'chase' };
      }
      return {
        ux: state.dashDirX || 0,
        uz: state.dashDirZ || 0,
        speed: STATS.dashSpeed,
        moving: true,
        phaseName: 'dash',
        didDash: true,
      };
    }

    return { ux: 0, uz: 0, speed: 0, moving: false, phaseName: 'idle' };
  }

  function updateAnim(state, dt, moving, phaseName) {
    const anim = state.anim;
    if (state.dead) { anim.play('death'); anim.update(dt); return; }

    if (phaseName === 'slam_windup') {
      anim.play('slam_windup');
    } else if (phaseName === 'slam' || phaseName === 'slam_recover') {
      anim.play('slam');
    } else if (phaseName === 'dash_windup') {
      anim.play('windup');
    } else if (phaseName === 'dash') {
      anim.play('charge');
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

  window.REGISTRY.chars.butcher = { build, updateAI, updateAnim, stats: STATS };

}());
