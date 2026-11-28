// characters/player.js — Player character for DEAD HOURS v3
// Depends on: core/registry.js, core/rig.js, core/animator.js, palette.js

(function () {
  'use strict';

  /* ── build ────────────────────────────────────────────────────────── */
  function build() {
    const P = window.PALETTE;
    const { makeChar, box, flat, basicMat } = window.RIG;
    const { Animator, makePlayerWalkClip, makePlayerShootClip, makePlayerDashClip, makePlayerIdleClip } = window.ANIMATOR;

    const rig = makeChar({
      skin:  P.playerSkin,
      shirt: P.playerJacket,
      pants: P.playerPants,
      boots: P.playerBoots,
      eyes:  false,         // player has no zombie eyes
    });

    // two-handed rifle grip pose
    rig.aR.rotation.set(-1.15, -0.32, -0.15);
    rig.aL.rotation.set(-1.18,  0.58,  0.18);

    // yellow bandana strip on head
    rig.g.add(box(0.64, 0.14, 0.64, P.playerBandana, 0, 2.15, 0));

    // backpack
    rig.g.add(box(0.60, 0.70, 0.30, P.playerPack, 0, 1.30, -0.40));
    rig.g.add(box(0.30, 0.20, 0.14, P.playerPack, 0, 0.90, -0.40));  // bottom strap

    // rifle (mounted at chest/shoulder height, held by both hands)
    const gun = new THREE.Group();
    gun.position.set(0.14, 1.32, 0.42);
    gun.add(
      box(0.11, 0.16, 0.40, P.wood,        0, -0.02, -0.30), // stock
      box(0.13, 0.16, 0.56, P.metal,       0,  0.02,  0.08), // receiver
      box(0.09, 0.20, 0.10, P.nightBlack,  0, -0.14, -0.04), // pistol grip
      box(0.08, 0.24, 0.12, P.metal,       0, -0.16,  0.18), // magazine
      box(0.11, 0.13, 0.44, P.asphaltDark, 0,  0.01,  0.48), // handguard
      box(0.06, 0.06, 0.56, P.nightBlack,  0,  0.04,  0.88), // barrel
      box(0.07, 0.08, 0.26, P.nightBlack,  0,  0.13,  0.08)  // sight rail
    );
    rig.g.add(gun);

    // muzzle flash at barrel tip (hidden by default)
    const muzzleFlash = flat(0.32, 0.32, 0.32, P.muzzle, 0.14, 1.36, 1.62);
    muzzleFlash.visible = false;
    rig.g.add(muzzleFlash);

    // shadow (flat ellipse on floor)
    const shadow = flat(0.80, 0.02, 0.60, P.nightBlack, 0, 0.01, 0);
    shadow.material = basicMat(P.nightBlack);
    shadow.material.transparent = true;
    shadow.material.opacity = 0.35;
    rig.g.add(shadow);

    // set up animator
    const anim = new Animator(rig);
    anim.addClip(makePlayerWalkClip(1.2));
    anim.addClip(makePlayerShootClip());
    anim.addClip(makePlayerDashClip());
    anim.addClip(makePlayerIdleClip());
    anim.play('idle');

    return { rig, anim, muzzleFlash, gun };
  }

  /**
   * updateAnim(entity, dt, isMoving, isShooting, isDashing)
   * entity.anim is the Animator. Called each frame from game.js.
   */
  function updateAnim(entity, dt, isMoving, isShooting, isDashing) {
    const anim = entity.anim;
    if (isDashing) {
      anim.forcePlay('dash');
    } else if (isShooting) {
      // shoot clip is non-looping and very short; let it play then resume
      if (!anim.isPlaying('shoot')) anim.forcePlay('shoot');
    } else if (isMoving) {
      anim.play('walk');
    } else {
      anim.play('idle');
    }
    anim.update(dt);
  }

  /* ── register ─────────────────────────────────────────────────────── */
  window.REGISTRY.chars.player = { build, updateAnim };

}());
