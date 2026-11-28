// characters/boss-juggernaut.js — Juggernaut boss for DEAD HOURS v3
// Map 1 boss (Round 5). Classic charge-and-stun pattern.
// Depends on: core/registry.js, core/rig.js, core/animator.js, palette.js

(function () {
  'use strict';

  const STATS = {
    id:       'juggernaut',
    name:     'JUGGERNAUT',
    hp:       120,
    speed:    2.4,
    dmg:      20,
    scale:    2.5,
    pts:      250,
    radius:   1.25,
    // attack phases
    windupTime:  1.0,     // pawing ground (rooted)
    chargeSpeed: 15.0,    // during charge
    chargeDuration: 1.2,  // seconds of travel
    stunTime:    2.0,     // stunned after hitting wall
    idleTime:   4.0,      // pause between cycles
  };

  // phase enum
  const PH = { CHASE: 0, WINDUP: 1, CHARGE: 2, STUN: 3 };

  function build() {
    const P = window.PALETTE;
    const { makeChar, box, flat } = window.RIG;
    const { Animator, makeWalkClip, makeIdleClip, makeHitClip, makeDeathClip,
            makeBossWindupClip, makeBossChargeClip, makeBossStunClip } = window.ANIMATOR;

    const rig = makeChar({
      skin:  P.brute,
      shirt: P.rust,
      pants: P.darkGreen,
      w:     1.5,
      eyes:  true,
      eyeColor: P.danger,
    });

    // rust-orange armor plates
    rig.g.add(box(1.30, 0.50, 0.80, P.metal,  0,     1.90, 0.10));   // chest plate
    rig.g.add(box(0.50, 0.50, 0.50, P.rust,  -0.90,  2.00, 0.00));   // left shoulder
    rig.g.add(box(0.50, 0.50, 0.50, P.rust,   0.90,  2.00, 0.00));   // right shoulder
    rig.g.add(box(0.90, 0.30, 0.60, P.metal,  0,     0.60, 0.00));   // waist plate
    // glowing eye sockets (extra glow)
    rig.g.add(flat(0.18, 0.14, 0.04, P.danger, -0.14, 2.60, 0.32));
    rig.g.add(flat(0.18, 0.14, 0.04, P.danger,  0.14, 2.60, 0.32));

    const anim = new Animator(rig);
    anim.addClip(makeWalkClip(0.55));
    anim.addClip(makeIdleClip());
    anim.addClip(makeHitClip());
    anim.addClip(makeDeathClip());
    anim.addClip(makeBossWindupClip());
    anim.addClip(makeBossChargeClip());
    anim.addClip(makeBossStunClip());
    anim.play('idle');

    return { rig, anim };
  }

  /**
   * updateAI — 4-phase: chase → windup → charge → stun → chase …
   * state fields: phase, phaseT, chargeDirX, chargeDirZ, idleT
   * Returns { ux, uz, speed, moving, phaseName, startCharge (bool) }
   *   startCharge: true on the frame the charge phase begins (caller should:
   *     - bake chargeDirX/Z into the state
   *     - draw floor lane warning before this)
   */
  function updateAI(state, dt, pp, flowVec) {
    if (state.phase === undefined) { state.phase = PH.CHASE; state.phaseT = STATS.idleTime; state.idleT = 0; }

    const dx = pp.x - state.x;
    const dz = pp.z - state.z;
    const dist = Math.hypot(dx, dz) || 1;

    state.phaseT -= dt;

    switch (state.phase) {
      case PH.CHASE: {
        let ux, uz;
        if (flowVec && (Math.abs(flowVec.x) > 0.01 || Math.abs(flowVec.z) > 0.01)) {
          ux = flowVec.x; uz = flowVec.z;
        } else {
          ux = dx / dist; uz = dz / dist;
        }
        // start windup when close enough and idle time expired
        if (state.phaseT <= 0) {
          state.phase = PH.WINDUP;
          state.phaseT = STATS.windupTime;
          state.chargeDirX = dx / dist;
          state.chargeDirZ = dz / dist;
        }
        return { ux, uz, speed: state.sp, moving: true, phaseName: 'chase' };
      }

      case PH.WINDUP: {
        if (state.phaseT <= 0) {
          state.phase = PH.CHARGE;
          state.phaseT = STATS.chargeDuration;
          return { ux: 0, uz: 0, speed: 0, moving: false, phaseName: 'windup', startCharge: true };
        }
        return { ux: 0, uz: 0, speed: 0, moving: false, phaseName: 'windup' };
      }

      case PH.CHARGE: {
        if (state.phaseT <= 0) {
          // hit wall / time out → stun
          state.phase = PH.STUN;
          state.phaseT = STATS.stunTime;
          return { ux: 0, uz: 0, speed: 0, moving: false, phaseName: 'charge_end' };
        }
        return {
          ux: state.chargeDirX || 0,
          uz: state.chargeDirZ || 0,
          speed: STATS.chargeSpeed,
          moving: true,
          phaseName: 'charge',
        };
      }

      case PH.STUN: {
        if (state.phaseT <= 0) {
          state.phase = PH.CHASE;
          state.phaseT = STATS.idleTime;
        }
        return { ux: 0, uz: 0, speed: 0, moving: false, phaseName: 'stun' };
      }

      default:
        return { ux: 0, uz: 0, speed: 0, moving: false, phaseName: 'idle' };
    }
  }

  function updateAnim(state, dt, moving, phaseName) {
    const anim = state.anim;
    if (state.dead)   { anim.forcePlay('death'); anim.update(dt); return; }

    if (phaseName === 'windup') {
      anim.play('windup');
    } else if (phaseName === 'charge' || phaseName === 'charge_end') {
      anim.play('charge');
    } else if (phaseName === 'stun') {
      anim.play('stun');
    } else if (state.hitFlash > 0) {
      anim.play('hit');
    } else if (moving) {
      anim.play('walk');
    } else {
      anim.play('idle');
    }
    anim.update(dt);
  }

  window.REGISTRY.chars.juggernaut = { build, updateAI, updateAnim, stats: STATS };

}());
