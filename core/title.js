// core/title.js — Main menu / home screen for DEAD HOURS v3
// A self-contained night-time scene (moon, skyline, zombie silhouettes, fog, embers) drawn with DOM/CSS,
// so the 3D map is never visible behind the menu. Styles live in index.html under "Title screen".
// Depends on: core/audio.js (optional). Exposes window.TITLE = { show, hide, isVisible }.

(function () {
  'use strict';

  const R = function (a, b) { return a + Math.random() * (b - a); };
  const pick = function (arr) { return arr[(Math.random() * arr.length) | 0]; };

  const SPLASHES = [
    "Don't stop moving!", 'They rise at night!', 'Aim for the head!', 'Mind the green puddles!',
    'Bosses wait in the middle!', 'Shift to dash!', 'Never run out of hearts!', 'Now with bloaters!',
    'Keep your distance!', "It's quiet... too quiet.", 'Survive the dead hours!',
  ];

  const root = document.createElement('div');
  root.id = 'title';
  root.innerHTML = [
    '<div id="t-moon"></div>',
    '<div id="t-stars"></div>',
    '<div id="t-city"></div>',
    '<div class="t-fog" id="t-fog1"></div>',
    '<div id="t-horde"></div>',
    '<div class="t-fog" id="t-fog2"></div>',
    '<div id="t-embers"></div>',
    '<div id="t-menu">',
    '  <div id="t-logo">',
    '    <span class="t-word w1">DEAD</span>',
    '    <span class="t-word w2">HOURS</span>',
    '    <div id="t-splash"></div>',
    '  </div>',
    '  <p id="t-desc">The dead are climbing out of the ground. Survive 15 rounds across three ruined zones, ' +
    'bring down the boss waiting at the end of each, then see how long you can last in endless mode.</p>',
    '  <div id="t-best"></div>',
    '  <button class="mc-btn big" id="t-start">START GAME</button>',
    '  <div class="t-row">',
    '    <button class="mc-btn half" id="t-how">HOW TO PLAY</button>',
    '    <button class="mc-btn half" id="t-snd">SOUND: ON</button>',
    '  </div>',
    '  <div id="t-help">',
    '    <div><b>WASD</b> Move</div><div><b>MOUSE</b> Aim</div>',
    '    <div><b>LMB / SPACE</b> Shoot</div><div><b>SHIFT</b> Dash</div>',
    '    <div><b>P</b> Pause</div><div><b>M</b> Mute</div>',
    '    <div class="wide">Bosses spawn in the middle of the map. Beat one for a big reward and an upgrade.</div>',
    '  </div>',
    '</div>',
    '<div id="t-foot">XSOLLA GAME JAM</div>',
    '<div id="t-vig"></div>',
  ].join('');
  document.body.appendChild(root);

  const $ = function (id) { return document.getElementById(id); };
  const elStart = $('t-start');
  const elHow = $('t-how');
  const elSnd = $('t-snd');
  const elHelp = $('t-help');
  const elBest = $('t-best');
  const elSplash = $('t-splash');

  /* ── Scenery (built once) ─────────────────────────────────────────── */
  (function buildScenery() {
    // Stars
    let html = '';
    for (let i = 0; i < 70; i++) {
      html += '<i style="left:' + R(0, 100).toFixed(1) + '%;top:' + R(0, 62).toFixed(1) + '%;' +
        'width:' + (Math.random() < 0.2 ? 3 : 2) + 'px;height:' + (Math.random() < 0.2 ? 3 : 2) + 'px;' +
        'animation-delay:-' + R(0, 5).toFixed(1) + 's;animation-duration:' + R(2.5, 6).toFixed(1) + 's"></i>';
    }
    $('t-stars').innerHTML = html;

    // Skyline: blocky buildings with a few lit windows
    html = '';
    let x = -2;
    while (x < 102) {
      const w = R(5, 10);
      const h = R(16, 46);
      html += '<div class="bld" style="left:' + x.toFixed(1) + '%;width:' + w.toFixed(1) + '%;height:' + h.toFixed(0) + '%">';
      for (let r = 0; r < 9; r++) {
        for (let c = 0; c < 3; c++) {
          if (Math.random() < 0.16) {
            html += '<b' + (Math.random() < 0.25 ? ' class="fl"' : '') + ' style="left:' + (10 + c * 30) + '%;top:' + (6 + r * 10) + '%;' +
              'animation-delay:-' + R(0, 6).toFixed(1) + 's"></b>';
          }
        }
      }
      html += '</div>';
      x += w * R(0.55, 0.95);
    }
    $('t-city').innerHTML = html;

    // Zombie silhouettes standing in the fog, swaying, red eyes
    html = '';
    const n = 9;
    for (let i = 0; i < n; i++) {
      const left = (i + R(0.1, 0.9)) * (100 / n);
      const sc = R(0.8, 1.5);
      html += '<div class="zb" style="left:' + left.toFixed(1) + '%;transform:scale(' + sc.toFixed(2) + ');' +
        'animation-delay:-' + R(0, 5).toFixed(1) + 's;animation-duration:' + R(3.5, 6).toFixed(1) + 's">' +
        '<u class="zh"></u><u class="zt"></u><u class="za"></u><u class="zl l1"></u><u class="zl l2"></u></div>';
    }
    $('t-horde').innerHTML = html;

    // Embers
    html = '';
    for (let i = 0; i < 26; i++) {
      html += '<i style="left:' + R(0, 100).toFixed(1) + '%;' +
        'animation-duration:' + R(7, 14).toFixed(1) + 's;animation-delay:-' + R(0, 14).toFixed(1) + 's;' +
        'width:' + (Math.random() < 0.3 ? 4 : 3) + 'px;height:' + (Math.random() < 0.3 ? 4 : 3) + 'px"></i>';
    }
    $('t-embers').innerHTML = html;
  }());

  /* ── Behaviour ────────────────────────────────────────────────────── */
  let visible = false;
  let startCb = null;

  function refreshSound() {
    const muted = window.AUDIO && window.AUDIO.isMuted && window.AUDIO.isMuted();
    elSnd.textContent = 'SOUND: ' + (muted ? 'OFF' : 'ON');
  }

  function doStart() {
    if (!visible) return;
    if (window.AUDIO) {
      window.AUDIO.init();
      if (window.AUDIO.playUI) window.AUDIO.playUI();
    }
    if (startCb) startCb();
  }

  elStart.onclick = doStart;
  elHow.onclick = function () {
    if (window.AUDIO) { window.AUDIO.init(); if (window.AUDIO.playUI) window.AUDIO.playUI(); }
    root.classList.toggle('help');
    elHow.textContent = root.classList.contains('help') ? 'BACK' : 'HOW TO PLAY';
  };
  elSnd.onclick = function () {
    if (window.AUDIO) {
      window.AUDIO.init();
      window.AUDIO.toggleMute();
      if (window.AUDIO.playUI) window.AUDIO.playUI();
    }
    refreshSound();
  };

  window.addEventListener('keydown', function (e) {
    if (!visible) return;
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      doStart();
    } else if (e.code === 'Escape' && root.classList.contains('help')) {
      root.classList.remove('help');
      elHow.textContent = 'HOW TO PLAY';
    }
  });

  /**
   * show({ best, onStart })
   *   best    — best score so far (hidden when 0)
   *   onStart — called when the player presses START / Enter / Space
   */
  function show(opts) {
    opts = opts || {};
    startCb = opts.onStart || null;
    visible = true;
    elBest.textContent = opts.best ? 'BEST SCORE  ' + opts.best : '';
    elSplash.textContent = pick(SPLASHES);
    root.classList.remove('help');
    elHow.textContent = 'HOW TO PLAY';
    refreshSound();
    document.body.classList.add('on-title');
    // restart the entrance animation
    root.classList.remove('enter');
    root.style.display = 'block';
    void root.offsetWidth;
    root.classList.add('enter');
  }

  function hide() {
    visible = false;
    root.style.display = 'none';
    document.body.classList.remove('on-title');
  }

  window.TITLE = {
    show: show,
    hide: hide,
    isVisible: function () { return visible; },
  };
}());
