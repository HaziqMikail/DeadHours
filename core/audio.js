// core/audio.js — Procedural Web Audio API sound effects for DEAD HOURS v3
// No external audio files. Remembers mute state in localStorage (try/catch).
// Exposes window.AUDIO

(function () {
  'use strict';

  let ac = null;
  let muted = false;
  let noiseBuf = null;

  try {
    muted = localStorage.getItem('dh3_mute') === '1';
  } catch (e) {}

  function init() {
    if (!ac) {
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        const len = Math.floor(ac.sampleRate * 0.14);
        noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = Math.random() * 2 - 1;
        }
      } catch (e) {}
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

  function tone(freq, dur, type, vol, slide) {
    if (muted || !ac) return;
    const t = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t);
    if (slide) {
      o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    }
    g.gain.setValueAtTime(vol || 0.05, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(ac.destination);
    o.start(t);
    o.stop(t + dur);
  }

  function playShoot() {
    if (muted || !ac) return;
    const t = ac.currentTime;

    // 1. Filtered noise crack (gunpowder blast)
    if (noiseBuf) {
      const src = ac.createBufferSource();
      src.buffer = noiseBuf;
      const filter = ac.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2200, t);
      filter.frequency.exponentialRampToValueAtTime(360, t + 0.09);
      filter.Q.value = 0.8;

      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.22, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.10);

      src.connect(filter);
      filter.connect(ng);
      ng.connect(ac.destination);
      src.start(t);
      src.stop(t + 0.11);
    }

    // 2. Low-end punch / thump
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(185, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.065);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    o.connect(g);
    g.connect(ac.destination);
    o.start(t);
    o.stop(t + 0.075);
  }

  function playHit() {
    tone(160, 0.05, 'sawtooth', 0.03, -80);
  }

  function playKill() {
    tone(115, 0.16, 'sawtooth', 0.055, -65);
  }

  function playGroan() {
    const base = 95 + Math.random() * 45;
    tone(base, 0.25, 'sawtooth', 0.025, -25);
  }

  function playRise() {
    tone(75, 0.22, 'triangle', 0.04, 30);
  }

  function playHurt() {
    if (muted || !ac) return;
    const t = ac.currentTime;

    // 1. Flesh crunch / bite tear (filtered noise impact)
    if (noiseBuf) {
      const src = ac.createBufferSource();
      src.buffer = noiseBuf;
      const filter = ac.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, t);
      filter.frequency.exponentialRampToValueAtTime(320, t + 0.12);

      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.22, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.13);

      src.connect(filter);
      filter.connect(ng);
      ng.connect(ac.destination);
      src.start(t);
      src.stop(t + 0.14);
    }

    // 2. Heavy flesh impact punch
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.17);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(g);
    g.connect(ac.destination);
    o.start(t);
    o.stop(t + 0.19);

    // 3. Pained vocal gasp / grunt undertone
    const og = ac.createOscillator();
    const gg = ac.createGain();
    og.type = 'triangle';
    og.frequency.setValueAtTime(130, t + 0.02);
    og.frequency.exponentialRampToValueAtTime(75, t + 0.22);
    gg.gain.setValueAtTime(0.14, t + 0.02);
    gg.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    og.connect(gg);
    gg.connect(ac.destination);
    og.start(t + 0.02);
    og.stop(t + 0.23);
  }

  function playZombieAttack() {
    if (muted || !ac) return;
    const t = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(190 + Math.random() * 40, t);
    o.frequency.exponentialRampToValueAtTime(65, t + 0.15);
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g);
    g.connect(ac.destination);
    o.start(t);
    o.stop(t + 0.16);
  }

  function playDash() {
    tone(260, 0.12, 'triangle', 0.045, 220);
  }

  function playExplosion() {
    tone(70, 0.34, 'sawtooth', 0.10, -42);
  }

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
    tone(140, 0.38, 'sawtooth', 0.075, -50);
    setTimeout(function () { tone(110, 0.45, 'sawtooth', 0.08, -40); }, 220);
  }

  function playIntroCard() {
    tone(520, 0.08, 'triangle', 0.05, 260);
    setTimeout(function () { tone(780, 0.10, 'sine', 0.045, 120); }, 60);
  }

  function playGameOver() {
    tone(180, 0.30, 'sawtooth', 0.07, -110);
    setTimeout(function () { tone(110, 0.45, 'sawtooth', 0.07, -60); }, 260);
  }

  window.AUDIO = {
    init,
    isMuted,
    toggleMute,
    suspend,
    resume,
    playShoot,
    playHit,
    playKill,
    playGroan,
    playRise,
    playHurt,
    playZombieAttack,
    playDash,
    playExplosion,
    playPickup,
    playUpgrade,
    playRoundStart,
    playBossWarn,
    playIntroCard,
    playGameOver,
  };
}());
