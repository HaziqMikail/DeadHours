// core/animator.js — clip-based pose/easing animation for DEAD HOURS v3
// Depends on: nothing (pure JS). Loaded before character files.
// Exposes window.ANIMATOR = { Animator, Clip }.

(function () {
  'use strict';

  /* ─────────────────────────────────────────────────────────────────
     Clip  — a named sequence of keyframes applied to a character rig.

     Each keyframe is { t, joints }  where joints is an object:
       { lL: { rx, ry, rz }, aR: { rx }, head: { ry }, ... }
     Only the axes you list are touched; others hold their current value.

     Usage:
       const clip = new Clip('walk', [...frames], { loop: true, speed: 1 });
   ───────────────────────────────────────────────────────────────── */
  function Clip(name, frames, opts) {
    this.name = name;
    this.frames = frames;        // [{ t, joints:{partName:{rx?,ry?,rz?}} }]
    this.loop = (opts && opts.loop !== false);
    this.speed = (opts && opts.speed) || 1.0;
    this.duration = frames.length ? frames[frames.length - 1].t : 0;
  }

  /* ─────────────────────────────────────────────────────────────────
     Animator  — drives one Clip at a time on a character rig.

     rig must have { lL, lR, aL, aR, head, torso, g } groups.

     Usage:
       const anim = new Animator(rig);
       anim.play('walk');
       anim.update(dt);  // call each frame while game is running
   ───────────────────────────────────────────────────────────────── */
  function Animator(rig, clips) {
    this.rig = rig;
    this.clips = clips || {};   // { clipName: Clip }
    this._current = null;
    this._t = 0;
    this._frameIdx = 0;
    this._done = false;
    this._onDone = null;
  }

  Animator.prototype.addClip = function (clip) {
    this.clips[clip.name] = clip;
  };

  Animator.prototype._resetNeutral = function () {
    const rig = this.rig;
    const parts = ['head', 'torso', 'lL', 'lR', 'aL', 'aR'];
    for (let i = 0; i < parts.length; i++) {
      const obj = rig[parts[i]];
      if (!obj) continue;
      obj.rotation.set(0, 0, 0);
      obj.scale.set(1, 1, 1);
    }
    if (rig.g) {
      rig.g.rotation.x = 0;
      rig.g.rotation.z = 0;
      rig.g.scale.set(1, 1, 1);
    }
  };

  Animator.prototype.play = function (name, onDone) {
    if (this._current && this._current.name === name) return;
    const clip = this.clips[name];
    if (!clip) return;
    this._resetNeutral();
    this._current = clip;
    this._t = 0;
    this._frameIdx = 0;
    this._done = false;
    this._onDone = onDone || null;
  };

  Animator.prototype.forcePlay = function (name, onDone) {
    const clip = this.clips[name];
    if (!clip) return;
    this._resetNeutral();
    this._current = clip;
    this._t = 0;
    this._frameIdx = 0;
    this._done = false;
    this._onDone = onDone || null;
  };

  Animator.prototype.isPlaying = function (name) {
    return this._current && this._current.name === name && !this._done;
  };

  Animator.prototype.update = function (dt) {
    const clip = this._current;
    if (!clip || this._done) return;

    this._t += dt * clip.speed;

    if (clip.loop && this._t > clip.duration) {
      this._t = this._t % clip.duration;
      this._frameIdx = 0;
    }

    // find current and next keyframe
    const frames = clip.frames;
    while (this._frameIdx < frames.length - 1 && frames[this._frameIdx + 1].t <= this._t) {
      this._frameIdx++;
    }

    const fi = this._frameIdx;
    const fA = frames[fi];
    const fB = frames[fi + 1];

    if (!fB) {
      // at or past last frame
      this._applyJoints(fA.joints, 1);
      if (!clip.loop) {
        this._done = true;
        if (this._onDone) this._onDone();
      }
      return;
    }

    const seg = fB.t - fA.t;
    const raw = seg > 0 ? (this._t - fA.t) / seg : 1;
    const alpha = raw * raw * (3 - 2 * raw); // smoothstep easing
    this._blendJoints(fA.joints, fB.joints, alpha);
  };

  Animator.prototype._applyJoints = function (joints, alpha) {
    const rig = this.rig;
    for (const part in joints) {
      const obj = rig[part];
      if (!obj) continue;
      const j = joints[part];
      if (j.rx !== undefined) obj.rotation.x = j.rx;
      if (j.ry !== undefined) obj.rotation.y = j.ry;
      if (j.rz !== undefined) obj.rotation.z = j.rz;
      if (j.sy !== undefined) obj.scale.y = j.sy;
    }
  };

  Animator.prototype._blendJoints = function (jA, jB, alpha) {
    const rig = this.rig;
    // gather all part names from both frames
    const parts = new Set(Object.keys(jA).concat(Object.keys(jB)));
    parts.forEach(function (part) {
      const obj = rig[part];
      if (!obj) return;
      const a = jA[part] || {};
      const b = jB[part] || {};
      const axes = new Set(Object.keys(a).concat(Object.keys(b)));
      axes.forEach(function (ax) {
        const va = a[ax] !== undefined ? a[ax] : (obj.rotation[ax.slice(1)] || 0);
        const vb = b[ax] !== undefined ? b[ax] : va;
        const lerped = va + (vb - va) * alpha;
        if (ax === 'sy') {
          obj.scale.y = lerped;
        } else {
          obj.rotation[ax.slice(1)] = lerped;
        }
      });
    });
  };

  /* ─────────────────────────────────────────────────────────────────
     Pre-built shared clip library
     Call ANIMATOR.makeWalkClip(speed) etc. to get a ready Clip.
   ───────────────────────────────────────────────────────────────── */

  /**
   * Standard bipedal walk: legs swing forward/back, arms counter-swing.
   * speed: animation playback speed multiplier (use zombie speed / 2.5 as a guide)
   */
  function makeWalkClip(speed) {
    const s = speed || 1.0;
    const A = 0.55;   // leg swing amplitude (radians)
    const AA = 0.35;  // arm swing amplitude
    return new Clip('walk', [
      { t: 0.0,  joints: { lL: { rx:  A }, lR: { rx: -A }, aL: { rx: -AA - 1.4 }, aR: { rx:  AA - 1.4 } } },
      { t: 0.25, joints: { lL: { rx:  0 }, lR: { rx:  0 }, aL: { rx:      -1.4  }, aR: { rx:       -1.4  } } },
      { t: 0.5,  joints: { lL: { rx: -A }, lR: { rx:  A }, aL: { rx:  AA - 1.4 }, aR: { rx: -AA - 1.4 } } },
      { t: 0.75, joints: { lL: { rx:  0 }, lR: { rx:  0 }, aL: { rx:      -1.4  }, aR: { rx:       -1.4  } } },
      { t: 1.0,  joints: { lL: { rx:  A }, lR: { rx: -A }, aL: { rx: -AA - 1.4 }, aR: { rx:  AA - 1.4 } } },
    ], { loop: true, speed: s });
  }

  /**
   * Runner walk: faster, more aggressive lean.
   */
  function makeRunClip(speed) {
    const s = speed || 1.8;
    const A = 0.75;
    return new Clip('walk', [
      { t: 0.0,  joints: { lL: { rx:  A }, lR: { rx: -A }, aL: { rx: -0.5 - 1.4 }, aR: { rx:  0.5 - 1.4 }, torso: { rx: 0.25 } } },
      { t: 0.25, joints: { lL: { rx:  0 }, lR: { rx:  0 }, aL: { rx: -1.4 },        aR: { rx: -1.4 },        torso: { rx: 0.20 } } },
      { t: 0.5,  joints: { lL: { rx: -A }, lR: { rx:  A }, aL: { rx:  0.5 - 1.4 }, aR: { rx: -0.5 - 1.4 }, torso: { rx: 0.25 } } },
      { t: 0.75, joints: { lL: { rx:  0 }, lR: { rx:  0 }, aL: { rx: -1.4 },        aR: { rx: -1.4 },        torso: { rx: 0.20 } } },
      { t: 1.0,  joints: { lL: { rx:  A }, lR: { rx: -A }, aL: { rx: -0.5 - 1.4 }, aR: { rx:  0.5 - 1.4 }, torso: { rx: 0.25 } } },
    ], { loop: true, speed: s });
  }

  /**
   * Idle: subtle breathing sway.
   */
  function makeIdleClip() {
    return new Clip('idle', [
      { t: 0.0, joints: { torso: { rz:  0.05, sy: 1.00 }, head: { rx:  0.04 } } },
      { t: 1.0, joints: { torso: { rz: -0.05, sy: 1.04 }, head: { rx: -0.04 } } },
      { t: 2.0, joints: { torso: { rz:  0.05, sy: 1.00 }, head: { rx:  0.04 } } },
    ], { loop: true, speed: 1 });
  }

  /**
   * Hit stagger: quick backward jolt.
   */
  function makeHitClip() {
    return new Clip('hit', [
      { t: 0.0,  joints: { torso: { rx: -0.30 } } },
      { t: 0.08, joints: { torso: { rx: -0.30 } } },
      { t: 0.20, joints: { torso: { rx:  0.00 } } },
    ], { loop: false, speed: 1 });
  }

  /**
   * Death fall: entity falls backward and flattens.
   */
  function makeDeathClip() {
    return new Clip('death', [
      { t: 0.0,  joints: { g: { rx: 0.0,  sy: 1.0 } } },
      { t: 0.25, joints: { g: { rx: -0.8, sy: 0.8 } } },
      { t: 0.5,  joints: { g: { rx: -1.57,sy: 0.2 } } },
    ], { loop: false, speed: 1 });
  }

  /**
   * Ground rise: zombie crawls up from underground.
   * starts flat, rises to standing over 1.2 s.
   */
  function makeGroundRiseClip() {
    return new Clip('ground_rise', [
      { t: 0.0,  joints: { g: { rx: -1.57 }, lL: { rx: 0 }, lR: { rx: 0 }, aL: { rx: -0.3 }, aR: { rx: -0.3 } } },
      { t: 0.4,  joints: { g: { rx: -0.8  }, lL: { rx: 0.4 }, lR: { rx: -0.4 }, aL: { rx: -0.8 }, aR: { rx: -0.8 } } },
      { t: 0.9,  joints: { g: { rx: -0.2  }, lL: { rx: 0 }, lR: { rx: 0 }, aL: { rx: -1.4 }, aR: { rx: -1.4 } } },
      { t: 1.2,  joints: { g: { rx:  0.0  }, lL: { rx: 0 }, lR: { rx: 0 }, aL: { rx: -1.4 }, aR: { rx: -1.4 } } },
    ], { loop: false, speed: 1 });
  }

  /**
   * Leaper crouch windup.
   */
  function makeLeaperCrouchClip() {
    return new Clip('crouch', [
      { t: 0.0, joints: { lL: { rx: 0.5 }, lR: { rx: 0.5 }, torso: { rx: 0.3 }, aL: { rx: -0.9 }, aR: { rx: -0.9 } } },
      { t: 0.25,joints: { lL: { rx: 0.7 }, lR: { rx: 0.7 }, torso: { rx: 0.4 }, aL: { rx: -0.7 }, aR: { rx: -0.7 } } },
      { t: 0.5, joints: { lL: { rx: 0.5 }, lR: { rx: 0.5 }, torso: { rx: 0.3 }, aL: { rx: -0.9 }, aR: { rx: -0.9 } } },
    ], { loop: true, speed: 1 });
  }

  /**
   * Leaper leap extension — body stretches forward.
   */
  function makeLeaperLeapClip() {
    return new Clip('leap', [
      { t: 0.0,  joints: { lL: { rx: -0.8 }, lR: { rx: -0.8 }, aL: { rx:  0.3 }, aR: { rx:  0.3 }, torso: { rx: -0.2 } } },
      { t: 0.45, joints: { lL: { rx: -0.8 }, lR: { rx: -0.8 }, aL: { rx:  0.3 }, aR: { rx:  0.3 }, torso: { rx: -0.2 } } },
    ], { loop: false, speed: 1 });
  }

  /**
   * Spitter spit windup — deep inhale (head back, arms flared), then violent forward heave.
   */
  function makeSpitterSpitClip() {
    return new Clip('spit', [
      { t: 0.0,  joints: { head: { rx: -0.25, sy: 1.05 }, torso: { rx: -0.15 }, aL: { rx: -1.1, rz:  0.15 }, aR: { rx: -1.1, rz: -0.15 } } },
      { t: 0.22, joints: { head: { rx: -0.68, sy: 1.18 }, torso: { rx: -0.35 }, aL: { rx: -0.6, rz:  0.40 }, aR: { rx: -0.6, rz: -0.40 } } },
      { t: 0.34, joints: { head: { rx:  0.58, sy: 0.95 }, torso: { rx:  0.42 }, aL: { rx: -1.7, rz:  0.05 }, aR: { rx: -1.7, rz: -0.05 } } },
      { t: 0.58, joints: { head: { rx:  0.00, sy: 1.00 }, torso: { rx:  0.00 }, aL: { rx: -1.4, rz:  0.00 }, aR: { rx: -1.4, rz:  0.00 } } },
    ], { loop: false, speed: 1 });
  }

  /**
   * Bloater swell — body puffs up before exploding.
   */
  function makeBloaterSwellClip() {
    return new Clip('swell', [
      { t: 0.0,  joints: { torso: { sy: 1.0 }, head: { sy: 1.0 } } },
      { t: 0.2,  joints: { torso: { sy: 1.2 }, head: { sy: 1.1 } } },
      { t: 0.35, joints: { torso: { sy: 1.4 }, head: { sy: 1.2 } } },
      { t: 0.5,  joints: { torso: { sy: 1.5 }, head: { sy: 1.3 } } },
    ], { loop: false, speed: 1 });
  }

  /**
   * Boss charge windup — stomp/paw-ground pose.
   */
  function makeBossWindupClip() {
    return new Clip('windup', [
      { t: 0.0, joints: { lL: { rx: -0.4 }, torso: { rx: 0.1 }, head: { rx: -0.2 } } },
      { t: 0.4, joints: { lL: { rx:  0.3 }, torso: { rx: 0.2 }, head: { rx: -0.1 } } },
      { t: 0.8, joints: { lL: { rx: -0.4 }, torso: { rx: 0.1 }, head: { rx: -0.2 } } },
    ], { loop: true, speed: 1 });
  }

  /**
   * Boss charge — body leans hard forward.
   */
  function makeBossChargeClip() {
    return new Clip('charge', [
      { t: 0.0,  joints: { torso: { rx: 0.5 }, head: { rx: -0.3 }, aL: { rx: -0.4 }, aR: { rx: -0.4 } } },
      { t: 1.2,  joints: { torso: { rx: 0.5 }, head: { rx: -0.3 }, aL: { rx: -0.4 }, aR: { rx: -0.4 } } },
    ], { loop: false, speed: 1 });
  }

  /**
   * Boss stunned — slumped, arms flopped.
   */
  function makeBossStunClip() {
    return new Clip('stun', [
      { t: 0.0, joints: { torso: { rx: -0.5 }, head: { rx: 0.4 }, aL: { rx: 0.8 }, aR: { rx: 0.8 } } },
      { t: 2.0, joints: { torso: { rx: -0.5 }, head: { rx: 0.4 }, aL: { rx: 0.8 }, aR: { rx: 0.8 } } },
    ], { loop: false, speed: 1 });
  }

  /**
   * Boss slam windup — raises arms, preparing ground slam.
   */
  function makeBossSlamWindupClip() {
    return new Clip('slam_windup', [
      { t: 0.0, joints: { aL: { rx: 1.2 }, aR: { rx: 1.2 }, torso: { rx: -0.2 } } },
      { t: 0.5, joints: { aL: { rx: 1.4 }, aR: { rx: 1.4 }, torso: { rx: -0.3 } } },
    ], { loop: false, speed: 1 });
  }

  /**
   * Boss slam — arms slam down.
   */
  function makeBossSlamClip() {
    return new Clip('slam', [
      { t: 0.0,  joints: { aL: { rx: -1.8 }, aR: { rx: -1.8 }, torso: { rx: 0.4 } } },
      { t: 0.25, joints: { aL: { rx: -1.8 }, aR: { rx: -1.8 }, torso: { rx: 0.4 } } },
      { t: 0.5,  joints: { aL: { rx: -1.4 }, aR: { rx: -1.4 }, torso: { rx: 0.0 } } },
    ], { loop: false, speed: 1 });
  }

  /**
   * Player idle — two-handed rifle ready stance with subtle breathing.
   */
  function makePlayerIdleClip() {
    const grip = {
      aR: { rx: -1.15, ry: -0.32, rz: -0.15 },
      aL: { rx: -1.18, ry:  0.58, rz:  0.18 },
    };
    return new Clip('idle', [
      { t: 0.0, joints: { aR: grip.aR, aL: grip.aL, torso: { rx: 0.04, sy: 1.00 } } },
      { t: 1.0, joints: { aR: grip.aR, aL: grip.aL, torso: { rx: 0.07, sy: 1.03 } } },
      { t: 2.0, joints: { aR: grip.aR, aL: grip.aL, torso: { rx: 0.04, sy: 1.00 } } },
    ], { loop: true, speed: 1 });
  }

  /**
   * Player shoot recoil — both arms and torso kick back slightly while holding rifle.
   */
  function makePlayerShootClip() {
    return new Clip('shoot', [
      { t: 0.0,  joints: { aR: { rx: -1.15, ry: -0.32, rz: -0.15 }, aL: { rx: -1.18, ry: 0.58, rz: 0.18 }, torso: { rx:  0.04 } } },
      { t: 0.04, joints: { aR: { rx: -1.32, ry: -0.32, rz: -0.15 }, aL: { rx: -1.32, ry: 0.58, rz: 0.18 }, torso: { rx: -0.06 } } },
      { t: 0.12, joints: { aR: { rx: -1.15, ry: -0.32, rz: -0.15 }, aL: { rx: -1.18, ry: 0.58, rz: 0.18 }, torso: { rx:  0.04 } } },
    ], { loop: false, speed: 1 });
  }

  /**
   * Player walk — natural leg stride while keeping two-handed rifle grip steady.
   */
  function makePlayerWalkClip(speed) {
    const s = speed || 1.2;
    const A = 0.45;
    const gripR = { rx: -1.15, ry: -0.32, rz: -0.15 };
    const gripL = { rx: -1.18, ry:  0.58, rz:  0.18 };
    return new Clip('walk', [
      { t: 0.0,  joints: { lL: { rx:  A }, lR: { rx: -A }, aL: gripL, aR: gripR, torso: { rx: 0.08, rz:  0.03 } } },
      { t: 0.25, joints: { lL: { rx:  0 }, lR: { rx:  0 }, aL: gripL, aR: gripR, torso: { rx: 0.06, rz:  0.00 } } },
      { t: 0.5,  joints: { lL: { rx: -A }, lR: { rx:  A }, aL: gripL, aR: gripR, torso: { rx: 0.08, rz: -0.03 } } },
      { t: 0.75, joints: { lL: { rx:  0 }, lR: { rx:  0 }, aL: gripL, aR: gripR, torso: { rx: 0.06, rz:  0.00 } } },
      { t: 1.0,  joints: { lL: { rx:  A }, lR: { rx: -A }, aL: gripL, aR: gripR, torso: { rx: 0.08, rz:  0.03 } } },
    ], { loop: true, speed: s });
  }

  /**
   * Player dash hop — brief body tilt forward while holding rifle.
   */
  function makePlayerDashClip() {
    const gripR = { rx: -1.15, ry: -0.32, rz: -0.15 };
    const gripL = { rx: -1.18, ry:  0.58, rz:  0.18 };
    return new Clip('dash', [
      { t: 0.0,  joints: { torso: { rx: 0.4 }, lL: { rx: -0.4 }, lR: { rx:  0.5 }, aL: gripL, aR: gripR } },
      { t: 0.15, joints: { torso: { rx: 0.4 }, lL: { rx: -0.4 }, lR: { rx:  0.5 }, aL: gripL, aR: gripR } },
      { t: 0.30, joints: { torso: { rx: 0.0 }, lL: { rx:  0.0 }, lR: { rx:  0.0 }, aL: gripL, aR: gripR } },
    ], { loop: false, speed: 1 });
  }

  /* ── expose ───────────────────────────────────────────────────────── */
  window.ANIMATOR = {
    Clip,
    Animator,
    // clip factories
    makeWalkClip,
    makeRunClip,
    makeIdleClip,
    makeHitClip,
    makeDeathClip,
    makeGroundRiseClip,
    makeLeaperCrouchClip,
    makeLeaperLeapClip,
    makeSpitterSpitClip,
    makeBloaterSwellClip,
    makeBossWindupClip,
    makeBossChargeClip,
    makeBossStunClip,
    makeBossSlamWindupClip,
    makeBossSlamClip,
    makePlayerWalkClip,
    makePlayerShootClip,
    makePlayerDashClip,
    makePlayerIdleClip,
  };

}());
