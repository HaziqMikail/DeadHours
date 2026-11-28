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
            makeGroundRiseClip, makeLeaperCrouchClip, makeLeaperLeapClip, makeProwlClip,
            makeDeathForwardClip, makeAttackClip } = window.ANIMATOR;
    const { box } = window.RIG;

    const rig = makeChar({
      skin:  P.leaper,
      shirt: P.clothes[1],
      pants: P.leaper,
      lh:    1.60,          // long legs
      eyes:  true,
    });

    // Predator build: clawed forearms, spine ridge, glowing brow band
    const claws = function (arm) {
      arm.add(
        box(0.30, 0.50, 0.30, P.leaper, 0, -0.92, 0),
        box(0.06, 0.28, 0.06, P.pickup, -0.08, -1.25, 0.1, false),
        box(0.06, 0.28, 0.06, P.pickup,  0.08, -1.25, 0.1, false)
      );
    };
    claws(rig.aL);
    claws(rig.aR);
    for (let i = 0; i < 4; i++) {
      rig.torso.add(box(0.10, 0.18, 0.10, P.darkGreen, 0, 0.35 - i * 0.22, -0.30, false));
    }
    rig.head.add(box(0.5, 0.08, 0.06, P.muzzle, 0, 0.18, 0.31, false));

    const anim = new Animator(rig);
    anim.addClip(makeProwlClip(1.3));
    anim.addClip(makeIdleClip());
    anim.addClip(makeHitClip());
    anim.addClip(makeDeathForwardClip());
    anim.addClip(makeGroundRiseClip());
    anim.addClip(makeAttackClip());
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
    if (state.dead)   { anim.play('death');  anim.update(dt); return; }

    const g = state.rig.g;
    const base = state.sc || 1;
    if (phaseName === 'crouch') {
      anim.play('crouch');
      // Coil: squash down and shake, telegraphing the pounce
      const f = 1 - Math.max(0, state.phaseT) / STATS.crouchTime;
      anim.update(dt);
      g.scale.set(base * (1 + 0.12 * f), base * (1 - 0.22 * f), base * (1 + 0.12 * f));
      return;
    } else if (phaseName === 'leap') {
      anim.play('leap');
      // Arc through the air, stretched along the jump
      const u = 1 - Math.max(0, state.phaseT) / STATS.leapDuration;
      anim.update(dt);
      g.position.y = Math.sin(Math.max(0, Math.min(1, u)) * Math.PI) * 1.6;
      g.scale.set(base * 0.9, base * 1.12, base * 1.15);
      return;
    } else if (state.attackT > 0) {
      anim.play('attack');
    } else if (state.hitFlash > 0) {
      anim.play('hit');
    } else if (moving) {
      anim.play('walk');
    } else {
      anim.play('idle');
    }
    g.position.y = 0;
    anim.update(dt);
  }

  window.REGISTRY.chars.leaper = { build, updateAI, updateAnim, stats: STATS, info: INFO };

}());
