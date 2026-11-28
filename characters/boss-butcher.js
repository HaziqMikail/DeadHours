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
    const { Animator, makeWalkClip, makeIdleClip, makeHitClip, makeDeathClip,
            makeBossWindupClip, makeBossChargeClip, makeBossStunClip,
            makeBossSlamWindupClip, makeBossSlamClip } = window.ANIMATOR;

    const rig = makeChar({
      skin:  P.walker,
      shirt: P.dirt,
      pants: P.nightBlack,
      w:     1.3,
      lh:    1.2,
      eyes:  true,
      eyeColor: P.danger,
    });

    // blood-stained apron
    rig.g.add(box(0.95, 1.40, 0.14, P.dust,   0, 1.15, 0.26));
    rig.g.add(box(0.80, 0.90, 0.12, P.blood,  0, 1.00, 0.28));  // blood stains

    // hook arm (right arm replacement — mounted on aR group anchor)
    // We add a hook as a child of the right arm limb after build
    const hookShaft = box(0.10, 0.90, 0.10, P.metal, 0, -0.45, 0);
    const hookCurve = box(0.35, 0.10, 0.10, P.metal, 0.17, -0.90, 0);
    const hookTip   = box(0.10, 0.25, 0.10, P.metal, 0.34, -0.80, 0);
    rig.aR.add(hookShaft, hookCurve, hookTip);

    // remove the forearm skin box from aR — replace with hook
    // (The limb function already added the box; we simply add hook on top,
    //  which is visually fine at game resolution)

    // spine ridge bumps
    rig.g.add(box(0.14, 0.14, 0.14, P.concrete, 0, 2.00, -0.26));
    rig.g.add(box(0.12, 0.12, 0.12, P.concrete, 0, 1.70, -0.24));
    rig.g.add(box(0.10, 0.10, 0.10, P.concrete, 0, 1.40, -0.22));

    const anim = new Animator(rig);
    anim.addClip(makeWalkClip(0.65));
    anim.addClip(makeIdleClip());
    anim.addClip(makeHitClip());
    anim.addClip(makeDeathClip());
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
    if (state.dead) { anim.forcePlay('death'); anim.update(dt); return; }

    if (phaseName === 'slam_windup') {
      anim.play('slam_windup');
    } else if (phaseName === 'slam' || phaseName === 'slam_recover') {
      anim.play('slam');
    } else if (phaseName === 'dash_windup') {
      anim.play('windup');
    } else if (phaseName === 'dash') {
      anim.play('charge');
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
