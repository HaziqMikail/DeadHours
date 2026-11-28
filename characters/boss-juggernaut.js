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
    const { Animator, makeBossPlodClip, makeIdleClip, makeHitClip, makeBossDeathClip,
            makeBossWindupClip, makeBossChargeClip, makeBossStunClip, makeAttackClip } = window.ANIMATOR;

    const rig = makeChar({
      skin:  P.brute,
      shirt: P.rust,
      pants: P.darkGreen,
      w:     1.5,
      eyes:  true,
      eyeColor: P.danger,
    });

    // Armour is attached to the body parts so it moves with them (it used to float in place)
    rig.torso.add(
      box(1.30, 0.55, 0.80, P.metal, 0, 0.30, 0.08),         // chest plate
      box(0.30, 0.55, 0.12, P.rust, -0.40, 0.30, 0.46),      // rust streaks down the plate
      box(0.30, 0.55, 0.12, P.rust,  0.40, 0.30, 0.46),
      box(0.90, 0.30, 0.60, P.metal, 0, -0.55, 0),           // waist plate
      box(0.20, 0.50, 0.20, P.rust, -0.50, 0.85, -0.25),     // exhaust pipes on the back
      box(0.20, 0.50, 0.20, P.rust,  0.50, 0.85, -0.25)
    );
    // Heavy pauldrons with spikes, riveted gauntlets
    rig.aL.add(box(0.60, 0.50, 0.60, P.rust, 0, 0.05, 0), box(0.14, 0.34, 0.14, P.metal, 0, 0.42, 0, false),
               box(0.42, 0.34, 0.42, P.metal, 0, -0.80, 0));
    rig.aR.add(box(0.60, 0.50, 0.60, P.rust, 0, 0.05, 0), box(0.14, 0.34, 0.14, P.metal, 0, 0.42, 0, false),
               box(0.42, 0.34, 0.42, P.metal, 0, -0.80, 0));
    // Horned helmet with a glowing visor slit; the whole head piece nods with the head
    rig.head.add(
      box(0.70, 0.30, 0.70, P.metal, 0, 0.30, 0),
      box(0.12, 0.36, 0.12, P.concrete, -0.36, 0.52, 0, false),
      box(0.12, 0.36, 0.12, P.concrete,  0.36, 0.52, 0, false),
      flat(0.46, 0.08, 0.04, P.danger, 0, 0.06, 0.32)
    );
    // Glowing furnace core in the chest that flares while winding up a charge
    const core = flat(0.34, 0.30, 0.06, P.burntOrange, 0, 0.32, 0.50);
    rig.torso.add(core);
    rig.core = core;

    const anim = new Animator(rig);
    anim.addClip(makeBossPlodClip(0.7));
    anim.addClip(makeIdleClip());
    anim.addClip(makeHitClip());
    anim.addClip(makeBossDeathClip());
    anim.addClip(makeAttackClip());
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

  // Cached glow materials for the chest core
  let _hotMat = null, _warmMat = null;
  function RIG_DANGER() { return _hotMat || (_hotMat = window.RIG.basicMat(window.PALETTE.danger)); }
  function RIG_ORANGE() { return _warmMat || (_warmMat = window.RIG.basicMat(window.PALETTE.burntOrange)); }

  function updateAnim(state, dt, moving, phaseName) {
    const anim = state.anim;
    if (state.dead)   { anim.play('death'); anim.update(dt); return; }

    const rig = state.rig;
    // Chest core: dim while chasing, blazing during windup/charge, dark while stunned
    if (rig.core) {
      const hot = phaseName === 'windup' || phaseName === 'charge' || phaseName === 'charge_end';
      rig.core.material = hot ? RIG_DANGER() : RIG_ORANGE();
      rig.core.visible = phaseName !== 'stun' || Math.floor(state.phaseT * 6) % 2 === 0;
      const k = hot ? 1.4 + Math.sin(state.phaseT * 30) * 0.25 : 1;
      rig.core.scale.set(k, k, 1);
    }
    // Windup: paw the ground and shake the whole body; charge: stretch forward
    if (phaseName === 'windup') {
      anim.play('windup');
      rig.g.position.x = state.x + (Math.random() - 0.5) * 0.08;
    } else if (phaseName === 'charge' || phaseName === 'charge_end') {
      anim.play('charge');
    } else if (phaseName === 'stun') {
      anim.play('stun');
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

  window.REGISTRY.chars.juggernaut = { build, updateAI, updateAnim, stats: STATS };

}());
