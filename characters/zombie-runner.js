// characters/zombie-runner.js — Runner zombie for DEAD HOURS v3
// Depends on: core/registry.js, core/rig.js, core/animator.js, palette.js

(function () {
  'use strict';

  const P = window.PALETTE;

  const STATS = {
    id:      'runner',
    hp:      2,
    speed:   4.3,
    dmg:     8,
    scale:   0.85,
    cost:    1,
    from:    2,
    pts:     15,
    radius:  0.43,
  };

  const INFO = {
    name:    'RUNNER',
    role:    'FAST RUSHER',
    desc:    'Sprints straight at you the moment it spots you.',
    tip:     'Shoot it first. It dies in two hits.',
    speed:   5,
    health:  1,
    danger:  3,
    colors:  { body: P.runner, head: P.runner, eyes: P.zombieEyes },
  };

  function build() {
    const P = window.PALETTE;
    const { makeChar } = window.RIG;
    const { Animator, makeRunClip, makeIdleClip, makeHitClip, makeDeathClip, makeGroundRiseClip } = window.ANIMATOR;

    const rig = makeChar({
      skin:  P.runner,
      shirt: P.clothes[0],
      pants: P.darkGreen,
      w:     0.80,
      lh:    1.20,     // longer legs
      eyes:  true,
    });

    // runners lean forward by default
    rig.torso.rotation.x = 0.22;

    const anim = new Animator(rig);
    anim.addClip(makeRunClip(1.8));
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
      ux = flowVec.x;
      uz = flowVec.z;
    } else {
      const d = Math.hypot(dx, dz) || 1;
      ux = dx / d;
      uz = dz / d;
    }
    return { ux, uz, speed: state.sp, moving: true };
  }

  function updateAnim(state, dt, moving) {
    const anim = state.anim;
    if (state.rising) { anim.play('ground_rise'); anim.update(dt); return; }
    if (state.dead)   { anim.forcePlay('death');  anim.update(dt); return; }
    if (state.hitFlash > 0) {
      anim.play('hit');
    } else if (moving) {
      anim.play('walk');   // 'walk' clip is the run clip we registered
    } else {
      anim.play('idle');
    }
    anim.update(dt);
  }

  window.REGISTRY.chars.runner = { build, updateAI, updateAnim, stats: STATS, info: INFO };

}());
