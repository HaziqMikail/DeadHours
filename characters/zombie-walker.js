// characters/zombie-walker.js — Walker zombie for DEAD HOURS v3
// Depends on: core/registry.js, core/rig.js, core/animator.js, palette.js
// Self-registers via window.REGISTRY.chars.walker

(function () {
  'use strict';

  /* ── stats ────────────────────────────────────────────────────────── */
  const P = window.PALETTE;

  const STATS = {
    id:      'walker',
    hp:      3,
    speed:   2.2,
    dmg:     10,
    scale:   1.0,
    cost:    1,
    from:    1,         // first round it appears
    pts:     10,
    radius:  0.50,
  };

  const INFO = {
    name:    'WALKER',
    role:    'THE HORDE',
    desc:    'Slow and sturdy in numbers. Rises from cracks in the ground.',
    tip:     "Keep moving. Don't get surrounded.",
    speed:   2,
    health:  2,
    danger:  2,
    colors:  { body: P.walker, head: P.walker, eyes: P.zombieEyes },
  };

  /* ── build ────────────────────────────────────────────────────────── */
  function build() {
    const P = window.PALETTE;
    const { makeChar } = window.RIG;
    const { Animator, makeShambleClip, makeIdleClip, makeHitClip, makeDeathForwardClip, makeGroundRiseClip, makeAttackClip } = window.ANIMATOR;
    const { box, flat } = window.RIG;

    // random torn-clothes color for variety
    const clothColor = P.clothes[Math.floor(Math.random() * P.clothes.length)];

    const rig = makeChar({
      skin:  P.walker,
      shirt: clothColor,
      pants: P.darkGreen,
      eyes:  true,
    });

    // Torn clothes + exposed ribs + one bloody sleeve, so walkers read as individuals
    rig.torso.add(
      box(0.50, 0.10, 0.06, P.pickup, 0, 0.12, 0.27, false),
      box(0.50, 0.10, 0.06, P.pickup, 0, -0.08, 0.27, false),
      box(0.40, 0.30, 0.04, P.blood, -0.14, 0.30, 0.26, false)
    );
    rig.aR.add(box(0.27, 0.34, 0.27, P.blood, 0, -0.25, 0, false));
    rig.head.add(box(0.2, 0.16, 0.05, P.blood, 0.15, 0.2, 0.31, false)); // head wound
    rig.head.rotation.z = 0.0;

    // set up animator
    const anim = new Animator(rig);
    anim.addClip(makeShambleClip(0.8));
    anim.addClip(makeIdleClip());
    anim.addClip(makeHitClip());
    anim.addClip(makeDeathForwardClip());
    anim.addClip(makeGroundRiseClip());
    anim.addClip(makeAttackClip());
    anim.play('idle');

    return { rig, anim };
  }

  /* ── behavior helpers (called by game.js each tick) ──────────────── */
  /**
   * updateAI(state, dt, pp, flowVec)
   *   state  — the zombie's runtime state object
   *   dt     — delta time
   *   pp     — { x, z } player position
   *   flowVec — { x, z } unit vector from flow field (or null to fall back to direct chase)
   *
   * Returns { ux, uz, speed, moving } for the caller to apply movement.
   */
  function updateAI(state, dt, pp, flowVec) {
    const dx = pp.x - state.x;
    const dz = pp.z - state.z;

    let ux, uz;
    if (flowVec && (Math.abs(flowVec.x) > 0.01 || Math.abs(flowVec.z) > 0.01)) {
      ux = flowVec.x;
      uz = flowVec.z;
    } else {
      const d = Math.hypot(dx, dz) || 1;
      ux = dx / d;
      uz = dz / d;
    }

    return { ux, uz, speed: state.sp, moving: true };
  }

  /**
   * updateAnim(state, dt, moving, T)
   *   Drives the animator based on movement state.
   */
  function updateAnim(state, dt, moving) {
    const anim = state.anim;
    if (state.rising) {
      anim.play('ground_rise');
      anim.update(dt);
      return;
    }
    if (state.dead) {
      anim.play('death');
      anim.update(dt);
      return;
    }
    if (state.attackT > 0) {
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

  /* ── register ─────────────────────────────────────────────────────── */
  window.REGISTRY.chars.walker = { build, updateAI, updateAnim, stats: STATS, info: INFO };

}());
