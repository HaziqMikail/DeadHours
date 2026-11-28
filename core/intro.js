// core/intro.js — Zombie intro modal & pause controller for DEAD HOURS v3
// Depends on: palette.js, core/registry.js, core/audio.js
// Exposes window.INTRO

(function () {
  'use strict';

  const CF = window.CONFIG;

  function toHex(c) {
    if (typeof c === 'string') return c;
    return '#' + (c >>> 0).toString(16).padStart(6, '0');
  }

  /* ── 1. DOM Elements (Modal in Middle) ───────────────────────────── */
  const backdropEl = document.createElement('div');
  backdropEl.id = 'zombie-intro-backdrop';
  backdropEl.style.cssText = [
    'position: fixed',
    'inset: 0',
    'background: rgba(7, 10, 13, 0.70)',
    'z-index: 110',
    'display: none',
    'opacity: 0',
    'transition: opacity 0.2s ease',
  ].join(';');

  const cardEl = document.createElement('div');
  cardEl.id = 'zombie-intro-card';
  cardEl.style.cssText = [
    'position: fixed',
    'left: 50%',
    'top: 50%',
    'transform: translate(-50%, -50%) scale(0.92)',
    'width: 360px',
    'box-sizing: border-box',
    'background: rgba(14, 20, 26, 0.94)',
    'border: 3px solid #e07a35',
    'color: #f2e6c9',
    'font-family: Impact, "Arial Black", sans-serif',
    'user-select: none',
    'pointer-events: auto',
    'transition: transform 0.22s cubic-bezier(0.18, 0.89, 0.32, 1.25), opacity 0.22s ease',
    'opacity: 0',
    'z-index: 115',
    'padding: 16px 18px',
    'box-shadow: 0 16px 48px rgba(0, 0, 0, 0.85)',
    'display: none',
  ].join(';');

  cardEl.innerHTML = [
    '<div style="display:flex;gap:14px;align-items:center;">',
    '  <canvas id="intro-portrait-cvs" width="32" height="32" style="width:96px;height:96px;image-rendering:pixelated;image-rendering:crisp-edges;border:2px solid #b8572a;background:#070a0d;flex-shrink:0;"></canvas>',
    '  <div style="overflow:hidden;">',
    '    <div id="intro-card-name" style="font-size:24px;letter-spacing:2px;color:#f2e6c9;text-shadow:2px 2px 0 #0e141a;line-height:1.1;"></div>',
    '    <div id="intro-card-role" style="font-size:13px;letter-spacing:1.5px;color:#e8c547;margin-top:4px;text-shadow:1px 1px 0 #0e141a;"></div>',
    '  </div>',
    '</div>',
    '<div id="intro-card-desc" style="margin:12px 0 8px 0;font-family:Arial,sans-serif;font-size:13px;line-height:1.45;color:#c9bfa5;"></div>',
    '<div id="intro-card-tip" style="margin:0 0 12px 0;font-family:Arial,sans-serif;font-size:12px;line-height:1.4;color:#f2e6c9;background:rgba(224,122,53,0.12);padding:6px 8px;border-left:3px solid #e07a35;">',
    '  <span style="color:#e07a35;font-family:Impact,\'Arial Black\',sans-serif;letter-spacing:1px;font-size:13px;">TIP:</span> <span id="intro-card-tip-text"></span>',
    '</div>',
    '<div id="intro-card-stats" style="border-top:1px solid rgba(242,230,201,0.2);padding-top:8px;display:flex;flex-direction:column;gap:5px;">',
    '  <div class="intro-stat-row" style="display:flex;justify-content:space-between;align-items:center;font-size:12px;letter-spacing:1px;">',
    '    <span style="color:#c9bfa5;">SPEED</span>',
    '    <div id="intro-pips-speed" style="display:flex;gap:4px;"></div>',
    '  </div>',
    '  <div class="intro-stat-row" style="display:flex;justify-content:space-between;align-items:center;font-size:12px;letter-spacing:1px;">',
    '    <span style="color:#c9bfa5;">HEALTH</span>',
    '    <div id="intro-pips-health" style="display:flex;gap:4px;"></div>',
    '  </div>',
    '  <div class="intro-stat-row" style="display:flex;justify-content:space-between;align-items:center;font-size:12px;letter-spacing:1px;">',
    '    <span style="color:#c9bfa5;">DANGER</span>',
    '    <div id="intro-pips-danger" style="display:flex;gap:4px;"></div>',
    '  </div>',
    '</div>',
    '<button id="intro-close-btn" style="width:100%;font:inherit;font-size:18px;letter-spacing:2px;padding:9px 0;margin-top:14px;background:#e07a35;color:#f2e6c9;border:2px solid #0e141a;cursor:pointer;text-shadow:1px 1px 0 #0e141a;transition:background 0.15s ease;">CLOSE</button>',
  ].join('');

  document.body.appendChild(backdropEl);
  document.body.appendChild(cardEl);

  const elPortrait = document.getElementById('intro-portrait-cvs');
  const elName = document.getElementById('intro-card-name');
  const elRole = document.getElementById('intro-card-role');
  const elDesc = document.getElementById('intro-card-desc');
  const elTipText = document.getElementById('intro-card-tip-text');
  const elPipsSpeed = document.getElementById('intro-pips-speed');
  const elPipsHealth = document.getElementById('intro-pips-health');
  const elPipsDanger = document.getElementById('intro-pips-danger');
  const elCloseBtn = document.getElementById('intro-close-btn');

  elCloseBtn.onmouseover = function () { this.style.background = '#f29a45'; };
  elCloseBtn.onmouseout = function () { this.style.background = '#e07a35'; };
  elCloseBtn.onclick = function () {
    if (window.AUDIO && window.AUDIO.init) window.AUDIO.init();
    closeCard();
  };

  window.addEventListener('keydown', function (e) {
    if (activeCard && (e.code === 'Enter' || e.code === 'Space' || e.code === 'Escape')) {
      e.preventDefault();
      closeCard();
    }
  });

  /* ── 2. Procedural 32x32 pixel portraits, one design per zombie type ── */
  function renderPortrait(canvas, colors, type) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 32, 32);

    const head = toHex(colors.head || 0x6f9a4a);
    const body = toHex(colors.body || 0x3f6b3a);
    const eye = toHex(colors.eyes || 0xff3b2f);
    const DARK = '#0e141a';
    const px = function (x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };

    // Backdrop: faint vignette glow in the type's eye colour
    const grad = ctx.createRadialGradient(16, 14, 2, 16, 14, 20);
    grad.addColorStop(0, eye + '55');
    grad.addColorStop(1, 'rgba(7,10,13,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 32, 32);

    // Shared helpers: shoulders/torso then head (dark outline first for a chunky look)
    function torso(x, w, col) { px(x - 1, 21, w + 2, 11, DARK); px(x, 22, w, 10, col); }
    function skull(x, y, w, h, col) { px(x - 1, y - 1, w + 2, h + 2, DARK); px(x, y, w, h, col); px(x, y, w, 2, 'rgba(0,0,0,0.30)'); }

    switch (type) {
      case 'runner': {
        // gaunt, narrow, snarling with open jaw and teeth
        torso(8, 16, body);
        px(11, 22, 10, 1, '#d8cfae'); px(11, 24, 10, 1, '#d8cfae');          // ribs
        skull(9, 5, 14, 15, head);
        px(11, 10, 3, 2, eye); px(18, 10, 3, 2, eye);
        px(11, 15, 10, 4, DARK);                                              // open mouth
        px(12, 15, 1, 2, '#f2e6c9'); px(14, 15, 1, 2, '#f2e6c9'); px(17, 15, 1, 2, '#f2e6c9'); px(19, 15, 1, 2, '#f2e6c9');
        px(7, 8, 2, 8, DARK); px(23, 8, 2, 8, DARK);                          // motion streaks
        break;
      }
      case 'brute': {
        // huge, wide, armoured with spikes and heavy brow
        torso(2, 28, body);
        px(2, 21, 6, 5, '#5a6068'); px(24, 21, 6, 5, '#5a6068');              // pauldrons
        px(4, 17, 2, 4, '#b8572a'); px(26, 17, 2, 4, '#b8572a');              // spikes
        skull(7, 4, 18, 17, head);
        px(7, 9, 18, 3, DARK);                                                // heavy brow
        px(10, 11, 4, 2, eye); px(18, 11, 4, 2, eye);
        px(11, 17, 10, 2, DARK);
        px(13, 22, 6, 6, '#5a6068');                                          // chest plate
        break;
      }
      case 'spitter': {
        // hunched, swollen glowing throat sac and dripping chin
        torso(8, 16, body);
        px(10, 23, 3, 3, '#9bff3a'); px(18, 25, 3, 3, '#9bff3a');             // acid pustules
        skull(9, 4, 14, 13, head);
        px(11, 8, 3, 2, eye); px(18, 8, 3, 2, eye);
        px(12, 12, 8, 2, DARK);
        px(10, 17, 12, 5, '#1a2a12'); px(11, 17, 10, 4, '#9bff3a');           // throat sac
        px(15, 21, 2, 5, '#9bff3a'); px(15, 27, 2, 2, '#c8ff7a');             // drool
        break;
      }
      case 'bloater': {
        // fat, round, pink pustules, hot core, venting valves
        px(3, 17, 26, 15, DARK); px(4, 18, 24, 14, body);
        px(7, 21, 5, 5, '#c26a6a'); px(20, 20, 6, 6, '#c26a6a'); px(14, 26, 5, 5, '#c26a6a');
        px(13, 19, 6, 5, '#d63a2f');                                          // hot core
        px(5, 14, 3, 4, '#5a6068'); px(24, 14, 3, 4, '#5a6068');              // valves
        skull(10, 4, 12, 12, head);
        px(12, 8, 2, 2, eye); px(18, 8, 2, 2, eye);
        px(13, 12, 6, 2, DARK);
        break;
      }
      case 'leaper': {
        // lean predator: crouched, clawed, glowing brow band
        torso(9, 14, body);
        px(3, 20, 5, 4, DARK); px(24, 20, 5, 4, DARK);                        // reaching arms
        px(2, 24, 2, 5, '#d8cfae'); px(5, 24, 2, 5, '#d8cfae'); px(25, 24, 2, 5, '#d8cfae'); px(28, 24, 2, 5, '#d8cfae'); // claws
        skull(10, 6, 12, 13, head);
        px(10, 9, 12, 1, '#ffd75e');                                          // glowing brow
        px(12, 11, 3, 2, eye); px(18, 11, 3, 2, eye);
        px(13, 16, 6, 2, DARK);
        px(15, 19, 2, 2, '#d8cfae');
        for (let i = 0; i < 3; i++) px(15, 21 + i * 3, 2, 2, '#3f6b3a');      // spine ridge
        break;
      }
      default: {
        // walker: torn shirt, exposed ribs, head wound, lolling head
        torso(7, 18, body);
        px(11, 24, 10, 1, '#d8cfae'); px(11, 26, 10, 1, '#d8cfae');
        px(9, 22, 5, 5, '#8e1b1b');                                           // blood
        skull(9, 5, 14, 14, head);
        px(11, 10, 3, 2, eye); px(18, 10, 3, 2, eye);
        px(12, 15, 8, 2, DARK);
        px(19, 6, 4, 3, '#8e1b1b');                                           // head wound
      }
    }
  }

  function renderPips(container, count, filledColor) {
    let html = '';
    for (let i = 1; i <= 5; i++) {
      const isFilled = i <= count;
      const bg = isFilled ? filledColor : 'rgba(255,255,255,0.12)';
      const border = isFilled ? 'rgba(0,0,0,0.6)' : 'rgba(0,0,0,0.3)';
      html += '<div style="width:11px;height:11px;background:' + bg + ';border:1px solid ' + border + ';box-sizing:border-box;"></div>';
    }
    container.innerHTML = html;
  }

  /* ── 3. Intro State Machine & Queue ──────────────────────────────── */
  const seenTypes = new Set();
  const queue = [];
  let activeCard = null;
  let gamePlaying = true;

  const ALL_INTRO_TYPES = ['walker', 'runner', 'brute', 'spitter', 'bloater', 'leaper'];
  let debugIdx = 0;

  function showZombieIntro(type, zombie) {
    if (!CF.INTRO || !CF.INTRO.enabled) return;
    // Exactly once per zombie type per run
    if (seenTypes.has(type)) return;
    seenTypes.add(type);

    queue.push({ type, zombie });
    if (!activeCard) {
      showNextInQueue();
    }
  }

  function showNextInQueue() {
    if (!queue.length) {
      activeCard = null;
      hideModal();
      return;
    }

    const item = queue.shift();
    const def = window.REGISTRY && window.REGISTRY.chars && window.REGISTRY.chars[item.type];
    if (!def || !def.info) {
      showNextInQueue();
      return;
    }

    const info = def.info;
    elName.textContent = info.name;
    elRole.textContent = info.role;
    elDesc.textContent = info.desc;
    elTipText.textContent = info.tip;

    renderPortrait(elPortrait, info.colors || {}, item.type);
    renderPips(elPipsSpeed, info.speed || 1, '#e07a35');
    renderPips(elPipsHealth, info.health || 1, '#e07a35');
    renderPips(elPipsDanger, info.danger || 1, '#d63a2f');

    activeCard = item;

    if (window.AUDIO && window.AUDIO.playIntroCard) {
      window.AUDIO.playIntroCard();
    }

    showModal();
  }

  function showModal() {
    backdropEl.style.display = 'block';
    cardEl.style.display = 'block';
    // Trigger transition next frame
    requestAnimationFrame(function () {
      backdropEl.style.opacity = '1';
      cardEl.style.transform = 'translate(-50%, -50%) scale(1)';
      cardEl.style.opacity = '1';
    });
  }

  function hideModal() {
    backdropEl.style.opacity = '0';
    cardEl.style.transform = 'translate(-50%, -50%) scale(0.92)';
    cardEl.style.opacity = '0';
    setTimeout(function () {
      if (!activeCard) {
        backdropEl.style.display = 'none';
        cardEl.style.display = 'none';
      }
    }, 220);
  }

  function closeCard() {
    activeCard = null;
    if (queue.length > 0) {
      showNextInQueue();
    } else {
      hideModal();
    }
  }

  function isPaused() {
    return activeCard !== null;
  }

  function setOverlayState(isPlaying) {
    gamePlaying = isPlaying;
    if (!gamePlaying) {
      cardEl.style.display = 'none';
      backdropEl.style.display = 'none';
    } else if (activeCard) {
      cardEl.style.display = 'block';
      backdropEl.style.display = 'block';
      cardEl.style.opacity = '1';
      backdropEl.style.opacity = '1';
    }
  }

  function update(dt, isPlaying) {
    if (isPlaying !== undefined && isPlaying !== gamePlaying) {
      setOverlayState(isPlaying);
    }
  }

  function reset() {
    seenTypes.clear();
    queue.length = 0;
    activeCard = null;
    hideModal();
  }

  function debugNext(dummyTarget) {
    const type = ALL_INTRO_TYPES[debugIdx % ALL_INTRO_TYPES.length];
    debugIdx++;
    // In debug mode, push and show even if seen
    queue.push({ type, zombie: dummyTarget });
    if (!activeCard) {
      showNextInQueue();
    }
  }

  window.INTRO = {
    showZombieIntro,
    update,
    reset,
    debugNext,
    isPaused,
    setOverlayState,
  };
}());
