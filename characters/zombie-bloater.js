// characters/zombie-bloater.js — Bloater zombie for DEAD HOURS v3
// Depends on: core/registry.js, core/rig.js, core/animator.js, palette.js

(function () {
  'use strict';

  const P = window.PALETTE;

  const STATS = {
    id:      'bloater',
    hp:      8,
    speed:   1.2,
    dmg:     30,          // explosion damage
    scale:   1.3,
    cost:    4,
    from:    7,
    pts:     40,
    radius:  0.65,
    // bloater-specific
    explodeDelay: 0.5,    // seconds after death before explosion
    explodeRadius: 3.2,
  };

  const INFO = {
    name:    'BLOATER',
    role:    'WALKING BOMB',
    desc:    'Explodes a moment after it dies, hurting everything nearby.',
    tip:     'Shoot it from far away, or run when it swells.',
    speed:   1,
    health:  4,
    danger:  4,
    colors:  { body: P.bloaterPatch, head: P.bloater, eyes: P.zombieEyes },
  };

  function build() {
    const P = window.PALETTE;
    const { makeChar, box } = window.RIG;
    const { Animator, makeWalkClip, makeIdleClip, makeHitClip, makeDeathClip,
            makeGroundRiseClip, makeBloaterSwellClip } = window.ANIMATOR;

    const rig = makeChar({
      skin:  P.bloater,
      shirt: P.bloater,
      pants: P.darkGreen,
      w:     1.8,
      eyes:  true,
    });

    // pink-red pustule patches on torso
    rig.g.add(box(0.50, 0.50, 0.32, P.bloaterPatch,  0.35, 1.30, 0.28));
    rig.g.add(box(0.35, 0.35, 0.28, P.bloaterPatch, -0.40, 1.60, 0.24));
    rig.g.add(box(0.28, 0.28, 0.20, P.bloaterPatch,  0.10, 1.00, 0.30));

    const anim = new Animator(rig);
    anim.addClip(makeWalkClip(0.5));     // lumbering
    anim.addClip(makeIdleClip());
    anim.addClip(makeHitClip());
    anim.addClip(makeDeathClip());
    anim.addClip(makeGroundRiseClip());
    anim.addClip(makeBloaterSwellClip());
    anim.play('idle');

    return { rig, anim };
  }

  /**
   * updateAI — walks straight toward player.
   * When killed, game.js drives the swell animation and explosion timer.
   */
  function updateAI(state, dt, pp, flowVec) {
    const dx = pp.x - state.x;
    const dz = pp.z - state.z;
    let ux, uz;
    if (flowVec && (Math.abs(flowVec.x) > 0.01 || Math.abs(flowVec.z) > 0.01)) {
      ux = flowVec.x; uz = flowVec.z;
    } else {
      const d = Math.hypot(dx, dz) || 1;
      ux = dx / d; uz = dz / d;
    }
    return { ux, uz, speed: state.sp, moving: true };
  }

  function updateAnim(state, dt, moving) {
    const anim = state.anim;
    if (state.rising)   { anim.play('ground_rise'); anim.update(dt); return; }
    if (state.swelling) { anim.forcePlay('swell');  anim.update(dt); return; }
    if (state.dead)     { anim.forcePlay('death');  anim.update(dt); return; }
    anim.play(state.hitFlash > 0 ? 'hit' : moving ? 'walk' : 'idle');
    anim.update(dt);
  }

  window.REGISTRY.chars.bloater = { build, updateAI, updateAnim, stats: STATS, info: INFO };

}());
