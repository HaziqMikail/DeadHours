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
            makeGroundRiseClip, makeBloaterSwellClip, makeWaddleClip, makeAttackClip } = window.ANIMATOR;
    const { flat } = window.RIG;

    const rig = makeChar({
      skin:  P.bloater,
      shirt: P.bloater,
      pants: P.darkGreen,
      w:     1.8,
      eyes:  true,
    });

    // Pustules are children of the torso, so they stretch with the belly when it swells
    rig.torso.add(
      box(0.50, 0.50, 0.32, P.bloaterPatch,  0.30,  0.10, 0.28),
      box(0.35, 0.35, 0.28, P.bloaterPatch, -0.36,  0.30, 0.24),
      box(0.28, 0.28, 0.20, P.bloaterPatch,  0.10, -0.25, 0.30),
      box(0.22, 0.22, 0.18, P.bloaterPatch, -0.30, -0.20, 0.28),
      box(0.18, 0.30, 0.18, P.metal, -0.55, 0.50, 0.1),   // gas-venting valves
      box(0.18, 0.30, 0.18, P.metal,  0.55, 0.50, 0.1)
    );
    // Hot red core visible through the belly; strobes during the swell
    const core = flat(0.55, 0.55, 0.10, P.danger, 0, 0.05, 0.34);
    core.visible = false;
    rig.torso.add(core);
    rig.core = core;

    const anim = new Animator(rig);
    anim.addClip(makeWaddleClip(0.55));
    anim.addClip(makeIdleClip());
    anim.addClip(makeHitClip());
    anim.addClip(makeDeathClip());
    anim.addClip(makeGroundRiseClip());
    anim.addClip(makeBloaterSwellClip());
    anim.addClip(makeAttackClip());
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
    if (state.swelling) {
      // Violent shaking + a strobing red core: the telegraph for the blast
      const f = 1 - Math.max(0, state.swellT) / STATS.explodeDelay;
      const rig = state.rig;
      anim.play('swell');
      anim.update(dt);
      const k = 0.05 + 0.10 * f;
      rig.g.position.x = state.x + (Math.random() - 0.5) * k;
      rig.g.position.z = state.z + (Math.random() - 0.5) * k;
      if (rig.core) {
        rig.core.visible = Math.floor(state.swellT * 20) % 2 === 0;
        const s2 = 0.8 + f * 1.1;
        rig.core.scale.set(s2, s2, 1);
      }
      return;
    }
    if (state.dead)     { anim.play('death');  anim.update(dt); return; }
    anim.play(state.attackT > 0 ? 'attack' : state.hitFlash > 0 ? 'hit' : moving ? 'walk' : 'idle');
    anim.update(dt);
  }

  window.REGISTRY.chars.bloater = { build, updateAI, updateAnim, stats: STATS, info: INFO };

}());
