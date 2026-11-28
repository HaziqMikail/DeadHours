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
    const { Animator, makeSprintClip, makeIdleClip, makeHitClip, makeDeathForwardClip, makeGroundRiseClip, makeAttackClip } = window.ANIMATOR;
    const { box, flat } = window.RIG;

    const rig = makeChar({
      skin:  P.runner,
      shirt: P.clothes[0],
      pants: P.darkGreen,
      w:     0.80,
      lh:    1.20,     // longer legs
      eyes:  true,
    });

    // Gaunt: bare ribs, ragged shirt strips and a wild snarling jaw
    rig.torso.add(
      box(0.34, 0.12, 0.05, P.pickup, 0, 0.18, 0.27, false),
      box(0.34, 0.12, 0.05, P.pickup, 0, -0.02, 0.27, false)
    );
    rig.head.add(
      box(0.40, 0.10, 0.10, P.nightBlack, 0, -0.18, 0.28, false),   // open mouth
      box(0.06, 0.06, 0.04, P.pickup, -0.10, -0.12, 0.34, false),   // teeth
      box(0.06, 0.06, 0.04, P.pickup, 0.10, -0.12, 0.34, false)
    );

    const anim = new Animator(rig);
    anim.addClip(makeSprintClip(1.9));
    anim.addClip(makeIdleClip());
    anim.addClip(makeHitClip());
    anim.addClip(makeDeathForwardClip());
    anim.addClip(makeGroundRiseClip());
    anim.addClip(makeAttackClip());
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
    if (state.dead)   { anim.play('death');  anim.update(dt); return; }
    if (state.attackT > 0) {
      anim.play('attack');
    } else if (state.hitFlash > 0) {
      anim.play('hit');
    } else if (moving) {
      anim.play('walk');   // 'walk' clip is the sprint clip we registered
    } else {
      anim.play('idle');
    }
    anim.update(dt);
  }

  window.REGISTRY.chars.runner = { build, updateAI, updateAnim, stats: STATS, info: INFO };

}());
