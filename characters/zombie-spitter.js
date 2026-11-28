// characters/zombie-spitter.js — Spitter zombie for DEAD HOURS v3
// Depends on: core/registry.js, core/rig.js, core/animator.js, palette.js

(function () {
  'use strict';

  const P = window.PALETTE;

  const STATS = {
    id:      'spitter',
    hp:      4,
    speed:   1.8,
    dmg:     5,          // acid DoT per second, applied by hazard system
    scale:   1.0,
    cost:    3,
    from:    6,
    pts:     30,
    radius:  0.50,
    // spitter-specific
    prefRange:   8.0,   // tries to stay at this distance
    spitRange:   16.0,  // max range to spit
    spitCooldown: 3.0,  // seconds between spits
    spitWarnTime: 0.5,  // floor mark warn before acid lands
  };

  const INFO = {
    name:    'SPITTER',
    role:    'RANGED ACID',
    desc:    'Spits acid from a distance and leaves a toxic puddle.',
    tip:     'Watch the red circle. Move before it lands.',
    speed:   2,
    health:  2,
    danger:  3,
    colors:  { body: P.walker, head: P.spitter, eyes: P.darkGreen },   // darker body/eyes so the acid sac reads in the portrait
  };

  function build() {
    const P = window.PALETTE;
    const { makeChar, box, flat } = window.RIG;
    const { Animator, makeWalkClip, makeIdleClip, makeHitClip, makeDeathClip,
            makeGroundRiseClip, makeSpitterSpitClip, makeHunchClip, makeDeathCrumpleClip, makeAttackClip } = window.ANIMATOR;

    const rig = makeChar({
      skin:  P.spitter,
      shirt: P.walker,
      pants: P.darkGreen,
      eyes:  true,
      eyeColor: P.acid,
    });

    // Throat sac + drool are children of the head, so they heave with the spit animation
    const sac = box(0.34, 0.30, 0.16, P.acid, 0, -0.28, 0.30, false);
    rig.head.add(sac);
    rig.head.add(box(0.30, 0.34, 0.10, P.acid, 0, -0.42, 0.34, false));   // dripping chin
    rig.head.add(box(0.08, 0.20, 0.06, P.acid, 0.10, -0.62, 0.33, false)); // drool string
    // Acid pustules on the torso and a bloated back sac
    rig.torso.add(
      flat(0.12, 0.12, 0.06, P.acid, -0.25, 0.20, 0.27),
      flat(0.12, 0.12, 0.06, P.acid,  0.20, 0.32, 0.27),
      flat(0.10, 0.10, 0.06, P.acid,  0.00, -0.10, 0.27),
      box(0.50, 0.50, 0.28, P.darkGreen, 0, 0.10, -0.38),
      box(0.32, 0.32, 0.18, P.acid, 0, 0.10, -0.54, false)
    );
    rig.sac = sac;

    const anim = new Animator(rig);
    anim.addClip(makeHunchClip(0.8));
    anim.addClip(makeIdleClip());
    anim.addClip(makeHitClip());
    anim.addClip(makeDeathCrumpleClip());
    anim.addClip(makeGroundRiseClip());
    anim.addClip(makeSpitterSpitClip());
    anim.addClip(makeAttackClip());
    anim.play('idle');

    return { rig, anim };
  }

  /**
   * updateAI — keep preferred range from player; spit when cooldown expires.
   * Returns { ux, uz, speed, moving, didSpit }
   * Caller is responsible for creating the acid hazard when didSpit is true.
   */
  function updateAI(state, dt, pp, flowVec) {
    const dx = pp.x - state.x;
    const dz = pp.z - state.z;
    const dist = Math.hypot(dx, dz) || 1;
    const ux0 = dx / dist;
    const uz0 = dz / dist;

    // cooldown & spit animation lock
    state.spitT = (state.spitT || 0) - dt;
    state.spitAnimT = Math.max(0, (state.spitAnimT || 0) - dt);

    let ux, uz, moving, didSpit = false;

    if (state.spitAnimT > 0) {
      ux = ux0; uz = uz0; moving = false;
    } else if (dist < STATS.prefRange) {
      // too close — back away
      ux = -ux0; uz = -uz0; moving = true;
    } else if (dist < STATS.prefRange * 1.3) {
      // in sweet spot — strafe sideways
      ux = -uz0; uz = ux0; moving = true;
    } else {
      // too far — approach using flow field
      if (flowVec && (Math.abs(flowVec.x) > 0.01 || Math.abs(flowVec.z) > 0.01)) {
        ux = flowVec.x; uz = flowVec.z;
      } else {
        ux = ux0; uz = uz0;
      }
      moving = true;
    }

    // spit
    if (state.spitT <= 0 && dist < STATS.spitRange) {
      state.spitT = STATS.spitCooldown;
      state.spitAnimT = 0.55;
      didSpit = true;
      moving = false;
    }

    return { ux, uz, speed: state.sp, moving, didSpit };
  }

  function updateAnim(state, dt, moving, spitting) {
    const anim = state.anim;
    // Telegraph: the throat sac swells as the next spit comes due
    if (state.rig && state.rig.sac && !state.rising && !state.dead) {
      const ready = 1 - Math.max(0, Math.min(1, (state.spitT || 0) / STATS.spitCooldown));
      const sc = 1 + ready * 0.55 + Math.sin((state.spitT || 0) * 18) * 0.06 * ready;
      state.rig.sac.scale.set(sc, sc, sc);
    }
    if (state.rising) { anim.play('ground_rise'); anim.update(dt); return; }
    if (state.dead)   { anim.play('death');  anim.update(dt); return; }
    if (spitting && !anim.isPlaying('spit')) {
      anim.forcePlay('spit');
    } else if (!anim.isPlaying('spit')) {
      anim.play(state.attackT > 0 ? 'attack' : state.hitFlash > 0 ? 'hit' : moving ? 'walk' : 'idle');
    }
    anim.update(dt);
  }

  window.REGISTRY.chars.spitter = { build, updateAI, updateAnim, stats: STATS, info: INFO };

}());
