// characters/zombie-leaper.js — Leaper zombie for DEAD HOURS v3
// Depends on: core/registry.js, core/rig.js, core/animator.js, palette.js

(function () {
  'use strict';

  const P = window.PALETTE;

  const STATS = {
    id:      'leaper',
    hp:      3,
    speed:   3.0,
    dmg:     15,
    scale:   0.95,
    cost:    2,
    from:    8,
    pts:     25,
    radius:  0.48,
    // leaper-specific
    leapRange:   7.0,     // max range to trigger leap
    leapMinRange: 2.5,    // must be farther than this to leap
    crouchTime:  0.5,     // seconds in crouch before leap
    leapSpeed:   17.0,    // move speed during leap
    leapDuration: 0.45,   // seconds of leap travel
    leapCooldown: 3.0,    // cooldown after landing
  };

  const INFO = {
    name:    'LEAPER',
    role:    'AMBUSHER',
    desc:    'Crouches, then pounces from a distance.',
    tip:     'When it crouches, sidestep or hop.',
    speed:   4,
    health:  2,
    danger:  4,
    colors:  { body: P.leaper, head: P.leaper, eyes: P.zombieEyes },
  };

  // Leaper phase enum stored on state
  const PHASE = { CHASE: 0, CROUCH: 1, LEAP: 2, COOLDOWN: 3 };

  function build() {
    const P = window.PALETTE;
    const { makeChar } = window.RIG;
    const { Animator, makeWalkClip, makeIdleClip, makeHitClip, makeDeathClip,
            makeGroundRiseClip, makeLeaperCrouchClip, makeLeaperLeapClip } = window.ANIMATOR;

    const rig = makeChar({
      skin:  P.leaper,
      shirt: P.clothes[1],
      pants: P.leaper,
      lh:    1.60,          // long legs
      eyes:  true,
    });

    const anim = new Animator(rig);
    anim.addClip(makeWalkClip(1.3));
    anim.addClip(makeIdleClip());
    anim.addClip(makeHitClip());
    anim.addClip(makeDeathClip());
    anim.addClip(makeGroundRiseClip());
    anim.addClip(makeLeaperCrouchClip());
    anim.addClip(makeLeaperLeapClip());
    anim.play('idle');

    return { rig, anim };
  }

  /**
   * updateAI — 3-phase: chase → crouch (windup) → leap.
   * State fields used: phase, phaseT, leapDirX, leapDirZ.
   * Returns { ux, uz, speed, moving, phaseName }
   */
  function updateAI(state, dt, pp, flowVec) {
    if (!state.phase) state.phase = PHASE.CHASE;
    if (state.phaseT === undefined) state.phaseT = 0;

    const dx = pp.x - state.x;
    const dz = pp.z - state.z;
    const dist = Math.hypot(dx, dz) || 1;

    state.phaseT -= dt;

    switch (state.phase) {
      case PHASE.CHASE:
      case PHASE.COOLDOWN: {
        // chase using flow field or direct
        let ux, uz;
        if (flowVec && (Math.abs(flowVec.x) > 0.01 || Math.abs(flowVec.z) > 0.01)) {
          ux = flowVec.x; uz = flowVec.z;
        } else {
          ux = dx / dist; uz = dz / dist;
        }
        // try to leap when in range and cooldown expired
        if (state.phase === PHASE.CHASE &&
            state.phaseT <= 0 &&
            dist < STATS.leapRange &&
            dist > STATS.leapMinRange) {
          state.phase = PHASE.CROUCH;
          state.phaseT = STATS.crouchTime;
          // store leap direction at moment of decision
          state.leapDirX = dx / dist;
          state.leapDirZ = dz / dist;
        }
        return { ux, uz, speed: state.sp, moving: true, phaseName: 'chase' };
      }

      case PHASE.CROUCH: {
        // rooted — crouch windup
        if (state.phaseT <= 0) {
          state.phase = PHASE.LEAP;
          state.phaseT = STATS.leapDuration;
        }
        return { ux: 0, uz: 0, speed: 0, moving: false, phaseName: 'crouch' };
      }

      case PHASE.LEAP: {
        if (state.phaseT <= 0) {
          state.phase = PHASE.COOLDOWN;
          state.phaseT = STATS.leapCooldown;
          return { ux: 0, uz: 0, speed: 0, moving: false, phaseName: 'landed' };
        }
        return {
          ux: state.leapDirX || 0,
          uz: state.leapDirZ || 0,
          speed: STATS.leapSpeed,
          moving: true,
          phaseName: 'leap',
        };
      }

      default:
        return { ux: 0, uz: 0, speed: 0, moving: false, phaseName: 'idle' };
    }
  }

  function updateAnim(state, dt, moving, phaseName) {
    const anim = state.anim;
    if (state.rising) { anim.play('ground_rise'); anim.update(dt); return; }
    if (state.dead)   { anim.forcePlay('death');  anim.update(dt); return; }

    if (phaseName === 'crouch') {
      anim.play('crouch');
    } else if (phaseName === 'leap') {
      anim.play('leap');
    } else if (state.hitFlash > 0) {
      anim.play('hit');
    } else if (moving) {
      anim.play('walk');
    } else {
      anim.play('idle');
    }
    anim.update(dt);
  }

  window.REGISTRY.chars.leaper = { build, updateAI, updateAnim, stats: STATS, info: INFO };

}());
