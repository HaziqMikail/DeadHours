// core/audio.js — Procedural Web Audio for DEAD HOURS v3 (no audio files)
// Signal chain: every sound -> master gain -> compressor -> speakers, with a shared reverb send.
// Gunshots are layered (transient + crack + blast + thump + casing); zombies get per-type
// formant "voices" (vowel-like filtered sawtooth + breath noise) with distance/pan falloff.
// Remembers mute state in localStorage (try/catch). Exposes window.AUDIO.

(function () {
  'use strict';

  /* ── Tuning knobs ─────────────────────────────────────────────────── */
  const SFX_VOL = 1.0;        // multiplies every effect
  const ZOMBIE_VOL = 1.0;     // multiplies zombie voices only
  const VOICE_RANGE = 26;     // world units at which a zombie voice fades to silence
  const MAX_VOICES = 9;       // simultaneous zombie voices (idle groans use fewer)

  const EPS = 0.0001;         // exponential ramps can't reach 0
  let ac = null;
  let master = null;
  let reverbIn = null;
  let noiseBuf = null;
  let driveCurve = null;
  let muted = false;
  const voices = [];          // end times of currently playing zombie voices

  try {
    muted = localStorage.getItem('dh3_mute') === '1';
  } catch (e) {}

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a);

  /* ── Setup ────────────────────────────────────────────────────────── */
  function makeImpulse(seconds, decay) {
    const len = Math.floor(ac.sampleRate * seconds);
    const buf = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  function init() {
    if (!ac) {
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();

        master = ac.createGain();
        master.gain.value = 0.85;
        const comp = ac.createDynamicsCompressor();
        comp.threshold.value = -16;
        comp.knee.value = 20;
        comp.ratio.value = 5;
        comp.attack.value = 0.002;
        comp.release.value = 0.2;
        master.connect(comp);
        comp.connect(ac.destination);

        // Shared reverb: gives gunshots and roars a sense of space
        reverbIn = ac.createGain();
        const lp = ac.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 4500;
        const conv = ac.createConvolver();
        conv.buffer = makeImpulse(1.3, 3);
        const wet = ac.createGain();
        wet.gain.value = 0.5;
        reverbIn.connect(lp);
        lp.connect(conv);
        conv.connect(wet);
        wet.connect(master);

        // 2 seconds of white noise, sliced at random offsets for every burst
        const len = Math.floor(ac.sampleRate * 4);   // longer than the longest voice (boss roar ~2.1s)
        noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

        // Soft-clip curve for growls
        driveCurve = new Float32Array(256);
        for (let i = 0; i < 256; i++) {
          const x = (i / 255) * 2 - 1;
          driveCurve[i] = Math.tanh(x * 3) / Math.tanh(3);
        }
      } catch (e) {
        ac = null;
      }
    }
    if (ac && ac.state === 'suspended') {
      ac.resume().catch(function () {});
    }
  }

  function suspend() {
    if (ac && ac.state === 'running') ac.suspend().catch(function () {});
  }

  function resume() {
    if (ac && ac.state === 'suspended') ac.resume().catch(function () {});
  }

  function isMuted() {
    return muted;
  }

  function toggleMute() {
    muted = !muted;
    try {
      localStorage.setItem('dh3_mute', muted ? '1' : '0');
    } catch (e) {}
    return muted;
  }

  /* ── Building blocks ──────────────────────────────────────────────── */
  // Attack/decay envelope. vol must be > 0.
  function env(g, t, att, vol, dur) {
    g.gain.setValueAtTime(EPS, t);
    g.gain.linearRampToValueAtTime(Math.max(EPS * 2, vol), t + att);
    g.gain.exponentialRampToValueAtTime(EPS, t + att + dur);
  }

  // Send a node to the speakers (optionally panned) and optionally to the reverb.
  function route(node, o) {
    let dest = master;
    if (o && o.pan && ac.createStereoPanner) {
      const p = ac.createStereoPanner();
      p.pan.value = clamp(o.pan, -1, 1);
      p.connect(master);
      dest = p;
    }
    node.connect(dest);
    if (o && o.wet) {
      const s = ac.createGain();
      s.gain.value = o.wet;
      node.connect(s);
      s.connect(reverbIn);
    }
  }

  // Random start point inside the noise buffer for a slice of `need` seconds. Never negative
  // (a negative offset makes start() throw), even if a sound is longer than the buffer.
  function noiseOffset(need) {
    return Math.max(0, Math.random() * (noiseBuf.duration - need));
  }

  // Filtered noise burst. o: dur, type, f0, f1?, q?, vol, att?, wet?, pan?
  function nz(t, o) {
    const att = o.att || 0.002;
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    const f = ac.createBiquadFilter();
    f.type = o.type;
    f.frequency.setValueAtTime(o.f0, t);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + att + o.dur);
    f.Q.value = o.q || 0.7;
    const g = ac.createGain();
    env(g, t, att, o.vol * SFX_VOL, o.dur);
    src.connect(f);
    f.connect(g);
    route(g, o);
    src.start(t, noiseOffset(o.dur + 0.2), att + o.dur + 0.05);
  }

  // Oscillator with pitch slide. o: type, f0, f1?, dur, vol, att?, wet?, pan?
  function osc(t, o) {
    const att = o.att || 0.003;
    const os = ac.createOscillator();
    os.type = o.type || 'sine';
    os.frequency.setValueAtTime(o.f0, t);
    if (o.f1) os.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + att + o.dur);
    const g = ac.createGain();
    env(g, t, att, o.vol * SFX_VOL, o.dur);
    os.connect(g);
    route(g, o);
    os.start(t);
    os.stop(t + att + o.dur + 0.03);
  }

  // Generic UI/pickup tone (used by the small chimes)
  function tone(freq, dur, type, vol, slide) {
    if (muted || !ac) return;
    osc(ac.currentTime, { type: type || 'square', f0: freq, f1: slide ? Math.max(30, freq + slide) : 0, dur: dur, vol: (vol || 0.05) * 2 });
  }

  /* ── Gunshot ──────────────────────────────────────────────────────── */
  // 9mm-style pistol: the layers decay at different rates, which is what makes it sound like a gun
  // instead of a "pew". Pitch varies a little per shot so rapid fire doesn't machine-gun.
  function playShoot() {
    if (muted || !ac) return;
    const t = ac.currentTime + 0.001;
    const k = rnd(0.92, 1.08);

    // 1. Sharp transient click (the first ~10ms)
    nz(t, { dur: 0.012, type: 'highpass', f0: 2500 * k, q: 0.5, vol: 0.55, att: 0.0005 });
    // 2. Supersonic crack
    nz(t, { dur: 0.10, type: 'bandpass', f0: 3200 * k, f1: 900 * k, q: 0.9, vol: 0.6, att: 0.001, wet: 0.35 });
    // 3. Muzzle blast body
    nz(t, { dur: 0.20, type: 'lowpass', f0: 1400 * k, f1: 220, q: 0.6, vol: 0.55, att: 0.002, wet: 0.5 });
    // 4. Chest-thump low end
    osc(t, { type: 'sine', f0: 170 * k, f1: 40, dur: 0.14, vol: 0.6, att: 0.002 });
    osc(t, { type: 'triangle', f0: 90 * k, f1: 32, dur: 0.22, vol: 0.25, att: 0.003, wet: 0.2 });
    // 5. Slide clack, then the brass casing pinging on the floor
    nz(t + 0.06, { dur: 0.02, type: 'bandpass', f0: 5200, q: 5, vol: 0.05 });
    const ct = t + 0.16 + Math.random() * 0.05;
    osc(ct, { type: 'sine', f0: 3000 + Math.random() * 900, f1: 2600, dur: 0.12, vol: 0.025 });
    osc(ct + 0.05, { type: 'sine', f0: 2300 + Math.random() * 600, f1: 2000, dur: 0.08, vol: 0.015 });
  }

  /* ── Combat feedback ──────────────────────────────────────────────── */
  function playHit() {
    if (muted || !ac) return;
    const t = ac.currentTime;
    nz(t, { dur: 0.08, type: 'lowpass', f0: 900, f1: 250, q: 0.7, vol: 0.35 });          // wet thud
    nz(t, { dur: 0.03, type: 'bandpass', f0: 2400, f1: 1200, q: 1, vol: 0.12 });         // impact click
    osc(t, { type: 'sine', f0: 140, f1: 70, dur: 0.07, vol: 0.25 });
  }

  function playKill() {
    if (muted || !ac) return;
    const t = ac.currentTime;
    nz(t, { dur: 0.20, type: 'lowpass', f0: 1800, f1: 300, q: 0.7, vol: 0.35, wet: 0.2 }); // squelch
    osc(t, { type: 'sine', f0: 120, f1: 45, dur: 0.18, vol: 0.35 });
  }

  function playHurt() {
    if (muted || !ac) return;
    const t = ac.currentTime;
    nz(t, { dur: 0.13, type: 'lowpass', f0: 1400, f1: 320, q: 0.7, vol: 0.3 });          // bite / flesh tear
    osc(t, { type: 'sawtooth', f0: 150, f1: 42, dur: 0.18, vol: 0.2 });                   // impact
    osc(t + 0.02, { type: 'triangle', f0: 130, f1: 75, dur: 0.22, vol: 0.16 });           // gasp
  }

  function playZombieAttack() {
    if (muted || !ac) return;
    const t = ac.currentTime;
    nz(t, { dur: 0.10, type: 'bandpass', f0: 700, f1: 1800, q: 1.2, vol: 0.12 });         // swipe
    nz(t + 0.05, { dur: 0.10, type: 'lowpass', f0: 1000, f1: 300, q: 0.7, vol: 0.2 });    // chomp
  }

  function playDash() {
    if (muted || !ac) return;
    const t = ac.currentTime;
    nz(t, { dur: 0.18, type: 'bandpass', f0: 600, f1: 2400, q: 1.1, vol: 0.16, att: 0.02 });
    osc(t, { type: 'triangle', f0: 200, f1: 420, dur: 0.12, vol: 0.06 });
  }

  function playExplosion() {
    if (muted || !ac) return;
    const t = ac.currentTime;
    nz(t, { dur: 0.7, type: 'lowpass', f0: 3000, f1: 120, q: 0.7, vol: 0.75, att: 0.003, wet: 0.5 });
    nz(t, { dur: 0.10, type: 'highpass', f0: 2000, q: 0.5, vol: 0.4, att: 0.001 });       // initial crack
    osc(t, { type: 'sine', f0: 95, f1: 26, dur: 0.6, vol: 0.8, att: 0.003, wet: 0.2 });
    osc(t, { type: 'triangle', f0: 60, f1: 24, dur: 0.8, vol: 0.4 });
  }

  function playSlam() {
    if (muted || !ac) return;
    const t = ac.currentTime;
    osc(t, { type: 'sine', f0: 80, f1: 28, dur: 0.45, vol: 0.8, att: 0.002, wet: 0.25 });
    nz(t, { dur: 0.30, type: 'lowpass', f0: 1200, f1: 150, q: 0.7, vol: 0.55, wet: 0.3 });
    nz(t, { dur: 0.05, type: 'highpass', f0: 1800, q: 0.6, vol: 0.3, att: 0.001 });
  }

  // Spitter: inhale hiss, then a wet hawk
  function playSpit() {
    if (muted || !ac) return;
    const t = ac.currentTime;
    nz(t, { dur: 0.25, type: 'bandpass', f0: 1200, f1: 2600, q: 1.2, vol: 0.14, att: 0.1 });
    nz(t + 0.3, { dur: 0.20, type: 'lowpass', f0: 1800, f1: 400, q: 0.8, vol: 0.3, wet: 0.2 });
    osc(t + 0.3, { type: 'sine', f0: 320, f1: 90, dur: 0.18, vol: 0.2 });
  }

  // Acid landing: wet splat plus a few bubbles
  function playAcidSplat() {
    if (muted || !ac) return;
    const t = ac.currentTime;
    nz(t, { dur: 0.18, type: 'bandpass', f0: 900, f1: 350, q: 0.8, vol: 0.3, wet: 0.15 });
    for (let i = 0; i < 3; i++) {
      const f = rnd(300, 800);
      osc(t + 0.05 + i * rnd(0.04, 0.09), { type: 'sine', f0: f, f1: f * 2, dur: 0.07, vol: 0.07 });
    }
  }

  // Bloater swelling: rising hiss with a rumble (matches the 0.5s swell)
  function playSwell() {
    if (muted || !ac) return;
    const t = ac.currentTime;
    nz(t, { dur: 0.5, type: 'bandpass', f0: 400, f1: 3000, q: 1.4, vol: 0.2, att: 0.15 });
    osc(t, { type: 'sine', f0: 50, f1: 95, dur: 0.5, vol: 0.3, att: 0.1 });
  }

  // Leaper pounce
  function playLeap() {
    if (muted || !ac) return;
    const t = ac.currentTime;
    nz(t, { dur: 0.3, type: 'bandpass', f0: 500, f1: 2200, q: 1, vol: 0.2, att: 0.05 });
  }

  // Dirt breaking as a zombie claws out of the ground
  function playRise() {
    if (muted || !ac) return;
    const t = ac.currentTime;
    osc(t, { type: 'sine', f0: 70, f1: 40, dur: 0.3, vol: 0.3 });
    for (let i = 0; i < 6; i++) {
      nz(t + Math.random() * 0.55, { dur: rnd(0.04, 0.1), type: 'bandpass', f0: rnd(300, 1200), q: 1.2, vol: rnd(0.08, 0.16) });
    }
  }

  /* ── Zombie voices ────────────────────────────────────────────────── */
  // f0->f1: pitch glide. F: vowel formants. vib: vibrato depth. trem/tremD: gurgle rate/depth.
  const VOICES = {
    walker:       { f0: 112, f1: 76, dur: 0.95, vol: 0.20, F: [520, 1050, 2450], vib: 0.035, vr: 5, drive: 0.4, breath: 0.5 },
    runner:       { f0: 300, f1: 200, dur: 0.55, vol: 0.18, F: [820, 1550, 2900], vib: 0.06, vr: 10, drive: 0.7, breath: 0.8 },
    brute:        { f0: 64, f1: 46, dur: 1.15, vol: 0.30, F: [340, 720, 1700], vib: 0.02, vr: 4, drive: 1.0, breath: 0.6, sub: true },
    spitter:      { f0: 155, f1: 105, dur: 0.8, vol: 0.18, F: [460, 1250, 2550], vib: 0.03, vr: 5, drive: 0.5, breath: 0.7, trem: 22, tremD: 0.55 },
    bloater:      { f0: 82, f1: 54, dur: 1.05, vol: 0.24, F: [300, 820, 1500], vib: 0.02, vr: 4, drive: 0.6, breath: 0.5, trem: 13, tremD: 0.5, sub: true },
    leaper:       { f0: 430, f1: 290, dur: 0.5, vol: 0.16, F: [1000, 2200, 3300], vib: 0.08, vr: 12, drive: 0.5, breath: 1.0 },
    juggernaut:   { f0: 56, f1: 38, dur: 1.6, vol: 0.38, F: [300, 650, 1400], vib: 0.015, vr: 3, drive: 1.4, breath: 0.8, sub: true },
    spore_matron: { f0: 190, f1: 92, dur: 1.4, vol: 0.26, F: [520, 950, 2100], vib: 0.05, vr: 7, drive: 0.6, breath: 0.9, trem: 9, tremD: 0.4 },
    butcher:      { f0: 72, f1: 44, dur: 1.3, vol: 0.32, F: [420, 820, 1750], vib: 0.02, vr: 4, drive: 1.2, breath: 0.7, sub: true },
  };
  // p: pitch multiplier, d: length multiplier, v: volume, drop: override end-pitch ratio
  const EVENTS = {
    idle:   { p: 1.0,  d: 0.9,  v: 0.45 },
    rise:   { p: 0.8,  d: 1.0,  v: 0.6 },
    attack: { p: 1.22, d: 0.5,  v: 1.0 },
    hurt:   { p: 1.3,  d: 0.28, v: 0.7 },
    death:  { p: 1.05, d: 1.1,  v: 0.9, drop: 0.4 },
    roar:   { p: 1.25, d: 1.3,  v: 1.1, drop: 0.55 },
  };

  /**
   * zombie(type, event, dist, dx)
   *   type  — walker | runner | brute | spitter | bloater | leaper | juggernaut | spore_matron | butcher
   *   event — idle | rise | attack | hurt | death | roar
   *   dist  — distance from the player (volume falls off to silence at VOICE_RANGE)
   *   dx    — zombie.x - player.x (stereo position)
   */
  function zombie(type, ev, dist, dx) {
    if (muted || !ac) return;
    const v = VOICES[type];
    const e = EVENTS[ev];
    if (!v || !e) return;

    let att = 1;
    if (dist !== undefined) att = Math.pow(Math.max(0, 1 - dist / VOICE_RANGE), 1.5);
    if (att < 0.04) return;

    const now = ac.currentTime;
    for (let i = voices.length - 1; i >= 0; i--) if (voices[i] <= now) voices.splice(i, 1);
    if (voices.length >= (ev === 'idle' ? Math.floor(MAX_VOICES / 2) : MAX_VOICES)) return;

    const t = now + 0.005;
    const dur = v.dur * e.d;
    const f0 = v.f0 * e.p * rnd(0.94, 1.06);
    const f1 = Math.max(24, f0 * (e.drop || v.f1 / v.f0));
    const pan = dx === undefined ? 0 : clamp(dx / 16, -1, 1) * 0.8;
    const vol = v.vol * e.v * att * ZOMBIE_VOL * SFX_VOL;
    voices.push(t + dur + 0.1);

    // Output stage: amplitude envelope, then pan + reverb
    const out = ac.createGain();
    env(out, t, Math.min(0.08, dur * 0.15), vol * 4, dur);
    route(out, { pan: pan, wet: 0.15 + (1 - att) * 0.2 });

    // Chain: sources -> formants -> soft clip -> (gurgle tremolo) -> out
    const bus = ac.createGain();
    const drive = ac.createGain();
    drive.gain.value = 0.5 + v.drive * 1.5;
    const shaper = ac.createWaveShaper();
    shaper.curve = driveCurve;
    bus.connect(drive);
    drive.connect(shaper);
    let tail = shaper;
    if (v.trem) {
      const tg = ac.createGain();
      tg.gain.value = 1 - v.tremD * 0.5;
      const lfo = ac.createOscillator();
      lfo.frequency.value = v.trem * rnd(0.9, 1.1);
      const lg = ac.createGain();
      lg.gain.value = v.tremD * 0.5;
      lfo.connect(lg);
      lg.connect(tg.gain);
      lfo.start(t);
      lfo.stop(t + dur + 0.2);
      shaper.connect(tg);
      tail = tg;
    }
    tail.connect(out);

    // Vocal-fold source: two slightly detuned saws + vibrato
    const src = ac.createGain();
    const o1 = ac.createOscillator();
    const o2 = ac.createOscillator();
    o1.type = o2.type = 'sawtooth';
    o2.detune.value = 18;
    o1.frequency.setValueAtTime(f0, t);
    o1.frequency.exponentialRampToValueAtTime(f1, t + dur);
    o2.frequency.setValueAtTime(f0, t);
    o2.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const vibLfo = ac.createOscillator();
    vibLfo.frequency.value = v.vr * rnd(0.85, 1.15);
    const vibGain = ac.createGain();
    vibGain.gain.value = f0 * v.vib;
    vibLfo.connect(vibGain);
    vibGain.connect(o1.frequency);
    vibGain.connect(o2.frequency);
    const g2 = ac.createGain();
    g2.gain.value = 0.6;
    o1.connect(src);
    o2.connect(g2);
    g2.connect(src);

    // Breath / rasp noise
    const nsrc = ac.createBufferSource();
    nsrc.buffer = noiseBuf;
    const nf = ac.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.value = 2200;
    nf.Q.value = 0.8;
    const ng = ac.createGain();
    ng.gain.value = v.breath * 0.5;
    nsrc.connect(nf);
    nf.connect(ng);
    ng.connect(src);

    // Vowel formants (parallel band-pass filters) + a dry low-passed copy for body
    const Q = [5, 8, 9];
    const G = [1, 0.7, 0.4];
    for (let i = 0; i < 3; i++) {
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = v.F[i] * rnd(0.95, 1.05);
      bp.Q.value = Q[i];
      const fg = ac.createGain();
      fg.gain.value = G[i] * 3;
      src.connect(bp);
      bp.connect(fg);
      fg.connect(bus);
    }
    const body = ac.createBiquadFilter();
    body.type = 'lowpass';
    body.frequency.value = 900;
    const bg = ac.createGain();
    bg.gain.value = 0.25;
    src.connect(body);
    body.connect(bg);
    bg.connect(bus);

    // Chest-rumble sub for the big ones
    if (v.sub) {
      const so = ac.createOscillator();
      so.type = 'sine';
      so.frequency.setValueAtTime(f0 * 0.5, t);
      so.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * 0.5), t + dur);
      const sg = ac.createGain();
      sg.gain.value = 0.7;
      so.connect(sg);
      sg.connect(bus);
      so.start(t);
      so.stop(t + dur + 0.1);
    }

    const end = t + dur + 0.1;
    o1.start(t); o2.start(t); vibLfo.start(t);
    o1.stop(end); o2.stop(end); vibLfo.stop(end);
    nsrc.start(t, noiseOffset(dur + 0.3), dur + 0.1);

    // Extras by event
    if (ev === 'death') {
      // Body hitting the floor
      const big = v.sub ? 1.6 : 1;
      osc(t + 0.35, { type: 'sine', f0: 90, f1: 40, dur: 0.18, vol: 0.3 * att * big, pan: pan });
      nz(t + 0.35, { dur: 0.12, type: 'lowpass', f0: 500, f1: 150, q: 0.7, vol: 0.22 * att * big, pan: pan });
    } else if (ev === 'rise') {
      nz(t, { dur: 0.35, type: 'lowpass', f0: 700, f1: 200, q: 0.8, vol: 0.18 * att, pan: pan });
    }
  }

  function playGroan() {
    zombie('walker', 'idle');
  }

  /* ── Jingles and UI ───────────────────────────────────────────────── */
  function playPickup() {
    tone(580, 0.14, 'sine', 0.055, 380);
  }

  function playUpgrade() {
    tone(420, 0.12, 'triangle', 0.06, 260);
    setTimeout(function () { tone(660, 0.18, 'triangle', 0.06, 220); }, 90);
  }

  function playRoundStart() {
    tone(300, 0.14, 'square', 0.045, 140);
  }

  function playBossWarn() {
    if (muted || !ac) return;
    const t = ac.currentTime;
    osc(t, { type: 'sawtooth', f0: 70, f1: 52, dur: 0.9, vol: 0.28, att: 0.05, wet: 0.4 });
    osc(t + 0.25, { type: 'sawtooth', f0: 55, f1: 40, dur: 0.9, vol: 0.28, att: 0.05, wet: 0.4 });
    nz(t, { dur: 1.0, type: 'lowpass', f0: 300, f1: 120, q: 0.7, vol: 0.2, att: 0.2 });
  }

  function playIntroCard() {
    tone(520, 0.08, 'triangle', 0.05, 260);
    setTimeout(function () { tone(780, 0.10, 'sine', 0.045, 120); }, 60);
  }

  function playGameOver() {
    tone(180, 0.30, 'sawtooth', 0.07, -110);
    setTimeout(function () { tone(110, 0.45, 'sawtooth', 0.07, -60); }, 260);
  }

  // Menu button click
  function playUI() {
    if (muted || !ac) return;
    const t = ac.currentTime;
    nz(t, { dur: 0.03, type: 'bandpass', f0: 1800, q: 2, vol: 0.2, att: 0.001 });
    osc(t, { type: 'triangle', f0: 260, f1: 180, dur: 0.06, vol: 0.12 });
  }

  window.AUDIO = {
    init,
    isMuted,
    toggleMute,
    suspend,
    resume,
    zombie,
    playShoot,
    playHit,
    playKill,
    playGroan,
    playRise,
    playHurt,
    playZombieAttack,
    playDash,
    playExplosion,
    playSlam,
    playSpit,
    playAcidSplat,
    playSwell,
    playLeap,
    playPickup,
    playUpgrade,
    playRoundStart,
    playBossWarn,
    playIntroCard,
    playGameOver,
    playUI,
  };
}());
