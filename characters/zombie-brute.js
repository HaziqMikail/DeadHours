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
    const { Animator, makeStompClip, makeIdleClip, makeHitClip, makeDeathCrumpleClip, makeGroundRiseClip, makeAttackClip } = window.ANIMATOR;
    const { flat } = window.RIG;

    const rig = makeChar({
      skin:  P.brute,
      shirt: P.clothes[2],
      pants: P.darkGreen,
      w:     1.5,
      eyes:  true,
    });

    // Shoulder pads move with the torso now (they used to float in place), with rusty spikes
    rig.torso.add(
      box(0.55, 0.38, 0.45, P.metal, -0.78, 0.55, 0),
      box(0.55, 0.38, 0.45, P.metal,  0.78, 0.55, 0),
      box(0.14, 0.30, 0.14, P.rust, -0.78, 0.90, 0, false),
      box(0.14, 0.30, 0.14, P.rust,  0.78, 0.90, 0, false),
      box(0.70, 0.40, 0.08, P.metal, 0, 0.1, 0.30),                // chest plate
      box(0.80, 0.12, 0.54, P.nightBlack, 0, -0.40, 0, false)       // belt
    );
    // Oversized fists and a scarred brow
    rig.aL.add(box(0.42, 0.40, 0.42, P.brute, 0, -0.92, 0));
    rig.aR.add(box(0.42, 0.40, 0.42, P.brute, 0, -0.92, 0));
    rig.head.add(box(0.66, 0.10, 0.12, P.nightBlack, 0, 0.14, 0.30, false));

    const anim = new Animator(rig);
    anim.addClip(makeStompClip(0.65));
    anim.addClip(makeIdleClip());
    anim.addClip(makeHitClip());
    anim.addClip(makeDeathCrumpleClip());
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
    if (state.dead)   { anim.play('death');  anim.update(dt); return; }
    anim.play(state.attackT > 0 ? 'attack' : state.hitFlash > 0 ? 'hit' : moving ? 'walk' : 'idle');
    anim.update(dt);
  }

  window.REGISTRY.chars.brute = { build, updateAI, updateAnim, stats: STATS, info: INFO };

}());
