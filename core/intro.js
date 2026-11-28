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
    'width: 320px',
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
    '  <canvas id="intro-portrait-cvs" width="16" height="16" style="width:64px;height:64px;image-rendering:pixelated;image-rendering:crisp-edges;border:2px solid #b8572a;background:#070a0d;flex-shrink:0;"></canvas>',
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

  /* ── 2. Procedural 16x16 Pixel Portrait ──────────────────────────── */
  function renderPortrait(canvas, colors) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 16, 16);

    const headCol = toHex(colors.head || 0x6f9a4a);
    const bodyCol = toHex(colors.body || 0x3f6b3a);
    const eyeCol = toHex(colors.eyes || 0xff3b2f);

    // Torso / shoulders
    ctx.fillStyle = bodyCol;
    ctx.fillRect(3, 9, 10, 7);

    // Head
    ctx.fillStyle = headCol;
    ctx.fillRect(4, 2, 8, 7);

    // Brow shadow / hairline
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(4, 2, 8, 2);

    // Glowing eyes
    ctx.fillStyle = eyeCol;
    ctx.fillRect(5, 5, 2, 1);
    ctx.fillRect(9, 5, 2, 1);

    // Mouth / jaw detail
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(6, 7, 4, 1);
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

    renderPortrait(elPortrait, info.colors || {});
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
