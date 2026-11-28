// characters/zombie-brute.js — Brute zombie for DEAD HOURS v3
// Depends on: core/registry.js, core/rig.js, core/animator.js, palette.js

(function () {
  'use strict';

  const P = window.PALETTE;

  const STATS = {
    id:      'brute',
    hp:      12,
    speed:   1.5,
    dmg:     22,
    scale:   1.5,
    cost:    4,
    from:    4,
    pts:     40,
    radius:  0.75,
  };

  const INFO = {
    name:    'BRUTE',
    role:    'HEAVY TANK',
    desc:    'Soaks up bullets and hits like a truck.',
    tip:     'It is slow. Keep your distance and keep shooting.',
    speed:   1,
    health:  5,
    danger:  4,
    colors:  { body: P.brute, head: P.brute, eyes: P.zombieEyes },
  };

  function build() {
    const P = window.PALETTE;
    const { makeChar, box } = window.RIG;
    const { Animator, makeWalkClip, makeIdleClip, makeHitClip, makeDeathClip, makeGroundRiseClip } = window.ANIMATOR;

    const rig = makeChar({
      skin:  P.brute,
      shirt: P.clothes[2],
      pants: P.darkGreen,
      w:     1.5,
      eyes:  true,
    });

    // chunky shoulder pads
    rig.g.add(box(0.5, 0.35, 0.4, P.brute, -0.75, 2.05, 0));
    rig.g.add(box(0.5, 0.35, 0.4, P.brute,  0.75, 2.05, 0));

    const anim = new Animator(rig);
    anim.addClip(makeWalkClip(0.6));   // slower stomp
    anim.addClip(makeIdleClip());
    anim.addClip(makeHitClip());
    anim.addClip(makeDeathClip());
    anim.addClip(makeGroundRiseClip());
    anim.play('idle');

    return { rig, anim };
  }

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
    if (state.rising) { anim.play('ground_rise'); anim.update(dt); return; }
    if (state.dead)   { anim.forcePlay('death');  anim.update(dt); return; }
    anim.play(state.hitFlash > 0 ? 'hit' : moving ? 'walk' : 'idle');
    anim.update(dt);
  }

  window.REGISTRY.chars.brute = { build, updateAI, updateAnim, stats: STATS, info: INFO };

}());
