// core/rig.js  — shared geometry & character builder for DEAD HOURS v3
// Loaded before all character files. Registers helpers on window.RIG.
// No ES modules: plain script tag, UMD three.js already loaded.

(function () {
  'use strict';

  /* ── material caches ──────────────────────────────────────────────── */
  const _toonCache = {};
  const _basicCache = {};
  const _lambertCache = {};
  const _olMat = new THREE.MeshBasicMaterial({ color: 0x0e141a, side: THREE.BackSide });
  const _flashMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const _geoCache = {};

  // 3-step toon gradient (shared once)
  const _gradData = new Uint8Array([70, 160, 255]);
  const _gradTex = new THREE.DataTexture(_gradData, 3, 1, THREE.LuminanceFormat);
  _gradTex.minFilter = _gradTex.magFilter = THREE.NearestFilter;
  _gradTex.needsUpdate = true;

  function toonMat(hex) {
    if (!_toonCache[hex]) {
      _toonCache[hex] = new THREE.MeshToonMaterial({ color: hex, gradientMap: _gradTex });
    }
    return _toonCache[hex];
  }

  function basicMat(hex) {
    if (!_basicCache[hex]) {
      _basicCache[hex] = new THREE.MeshBasicMaterial({ color: hex });
    }
    return _basicCache[hex];
  }

  function boxGeo(w, h, d) {
    const k = w + ',' + h + ',' + d;
    if (!_geoCache[k]) _geoCache[k] = new THREE.BoxGeometry(w, h, d);
    return _geoCache[k];
  }

  /* ── primitive builders ───────────────────────────────────────────── */

  /**
   * box(w,h,d, colorHex, x,y,z [,outline=true])
   * Returns a THREE.Mesh with optional inverted-hull outline child.
   */
  function box(w, h, d, c, x, y, z, outline) {
    if (outline === undefined) outline = true;
    const geo = boxGeo(w, h, d);
    const mesh = new THREE.Mesh(geo, toonMat(c));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (outline) {
      const ol = new THREE.Mesh(geo, _olMat);
      ol.scale.setScalar(1.12);
      mesh.add(ol);
    }
    return mesh;
  }

  /**
   * flat(w,h,d, colorHex, x,y,z)
   * MeshBasicMaterial, no outline — for floors, decals, particles.
   */
  function flat(w, h, d, c, x, y, z) {
    const mesh = new THREE.Mesh(boxGeo(w, h, d), basicMat(c));
    mesh.position.set(x, y, z);
    return mesh;
  }

  /**
   * decal(w,d, colorHex, x,z [,y=0.015])
   * Thin lit slab lying on the floor. Unlike flat() it receives sun shadows,
   * so use it for big floor features (road lines, pads) that props cast onto.
   */
  function decal(w, d, c, x, z, y) {
    if (!_lambertCache[c]) _lambertCache[c] = new THREE.MeshLambertMaterial({ color: c });
    const mesh = new THREE.Mesh(boxGeo(w, 0.02, d), _lambertCache[c]);
    mesh.position.set(x, y === undefined ? 0.015 : y, z);
    mesh.receiveShadow = true;
    return mesh;
  }

  /* ── limb builder ─────────────────────────────────────────────────── */
  /**
   * limb(w,h,d, colorHex, px,py,pz)
   * Returns a Group whose pivot is at the TOP of the box (joint).
   * The box hangs downward from position (0, -h/2, 0).
   */
  function limb(w, h, d, c, px, py, pz) {
    const g = new THREE.Group();
    g.position.set(px, py, pz);
    g.add(box(w, h, d, c, 0, -h / 2, 0));
    return g;
  }

  /* ── character factory ────────────────────────────────────────────── */
  /**
   * makeChar(opts) → { g, head, torso, lL, lR, aL, aR, top }
   *
   * opts:
   *   skin        hex  – head + arm skin color
   *   shirt       hex  – torso color
   *   pants       hex  – leg color
   *   boots       hex  – foot color (optional, defaults to pants)
   *   w           num  – width scale (default 1)
   *   lh          num  – leg height scale (default 1)
   *   eyes        bool – add glowing red zombie eye dots
   *   eyeColor    hex  – eye color (default PALETTE.zombieEyes)
   *   outline     bool – outlines on body parts (default true)
   */
  function makeChar(opts) {
    const P = window.PALETTE;
    const o = opts || {};
    const w = o.w || 1;
    const lh = o.lh || 1;
    const ol = o.outline !== false;
    const tY = 0.8 * lh + 0.45;   // torso base Y

    const g = new THREE.Group();

    // legs – pivot at hip
    const lL = limb(0.30 * w, 0.80 * lh, 0.30 * w, o.pants || P.playerPants, -0.20 * w, 0.80 * lh, 0);
    const lR = limb(0.30 * w, 0.80 * lh, 0.30 * w, o.pants || P.playerPants,  0.20 * w, 0.80 * lh, 0);

    // optional boots
    if (o.boots) {
      lL.add(flat(0.32 * w, 0.18, 0.32 * w, o.boots, 0, -0.80 * lh - 0.09, 0));
      lR.add(flat(0.32 * w, 0.18, 0.32 * w, o.boots, 0, -0.80 * lh - 0.09, 0));
    }

    // arms – pivot at shoulder
    const aL = limb(0.25 * w, 0.80, 0.25 * w, o.skin, -0.55 * w, tY + 0.40, 0);
    const aR = limb(0.25 * w, 0.80, 0.25 * w, o.skin,  0.55 * w, tY + 0.40, 0);

    // torso
    const torso = box(0.80 * w, 0.90, 0.50 * w, o.shirt, 0, tY, 0, ol);

    // head
    const head = box(0.60, 0.60, 0.60, o.skin, 0, tY + 0.75, 0, ol);

    // eyes
    if (o.eyes) {
      const ec = o.eyeColor !== undefined ? o.eyeColor : (P ? P.zombieEyes : 0xff3b2f);
      head.add(flat(0.12, 0.10, 0.05, ec, -0.14, 0.05, 0.31));
      head.add(flat(0.12, 0.10, 0.05, ec,  0.14, 0.05, 0.31));
    }

    g.add(lL, lR, torso, head, aL, aR);

    // set arms in forward "zombie reach" pose by default for zombies
    aL.rotation.x = -1.4;
    aR.rotation.x = -1.4;

    return { g, head, torso, lL, lR, aL, aR, top: tY + 1.10 };
  }

  /* ── hit-flash utility ────────────────────────────────────────────── */
  function setFlash(rig, on) {
    rig.g.traverse(function (m) {
      if (!m.isMesh) return;
      if (m.material === _olMat) return;
      if (on) {
        if (!m.userData._origMat) m.userData._origMat = m.material;
        m.material = _flashMat;
      } else {
        if (m.userData._origMat) {
          m.material = m.userData._origMat;
          m.userData._origMat = null;
        }
      }
    });
  }

  /* ── expose ───────────────────────────────────────────────────────── */
  window.RIG = {
    box,
    flat,
    decal,
    limb,
    makeChar,
    setFlash,
    toonMat,
    basicMat,
    olMat: _olMat,
  };

}());
