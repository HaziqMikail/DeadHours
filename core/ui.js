// core/ui.js — HUD, overlays, boss upgrade cards, floating damage numbers for DEAD HOURS v3
// Depends on: index.html DOM elements, core/renderer.js
// Exposes window.UI

(function () {
  'use strict';

  const $ = function (id) { return document.getElementById(id); };

  const elScore = $('score');
  const elCombo = $('combo');
  const elWeapon = $('weapon');
  const elBest = $('best');
  const elComboBar = $('combobar');
  const elComboFill = $('combofill');
  const elFoes = $('foes');
  const elHpNum = $('hpnum');
  const elHeartsBox = $('hearts');
  const elDashBar = $('dashbar');
  const elDashFill = $('dashfill');
  const elDashLabel = $('dashlabel');
  const elRound = $('round');
  const elMapName = $('mapname');
  const elHearts = document.querySelectorAll('#hearts .heart-fill');
  const elBoss = $('boss');
  const elBossName = $('bossn');
  const elBossBar = $('bossb');
  const elBanner = $('banner');
  const elMapTitle = $('maptitle');
  const elOverlay = $('ov');
  const elHurt = $('hurt');

  // Floating numbers pool (HTML overlay elements for crisp readable text)
  const floatContainer = document.createElement('div');
  floatContainer.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;';
  document.body.appendChild(floatContainer);
  const floats = [];
  const projVec = new THREE.Vector3();

  function spawnFloat(wx, wy, wz, text, color) {
    if (floats.length >= 24) return;
    const el = document.createElement('div');
    el.textContent = text;
    el.style.cssText =
      'position:fixed;font-size:16px;letter-spacing:1px;text-shadow:2px 2px 0 #0e141a;transform:translate(-50%,-50%);color:' +
      (color || '#e07a35') + ';';
    floatContainer.appendChild(el);
    floats.push({ el, wx, wy, wz, life: 0.65, maxLife: 0.65 });
  }

  function updateFloats(dt, cam) {
    const canvas = window.RENDERER && window.RENDERER.canvas;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();

    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i];
      f.life -= dt;
      f.wy += dt * 1.8;
      if (f.life <= 0) {
        f.el.remove();
        floats.splice(i, 1);
        continue;
      }
      projVec.set(f.wx, f.wy, f.wz).project(cam);
      const sx = rect.left + (projVec.x * 0.5 + 0.5) * rect.width;
      const sy = rect.top + (-projVec.y * 0.5 + 0.5) * rect.height;
      f.el.style.left = sx + 'px';
      f.el.style.top = sy + 'px';
      f.el.style.opacity = Math.min(1, f.life / 0.25);
    }
  }

  function clearFloats() {
    for (const f of floats) f.el.remove();
    floats.length = 0;
  }

  let shownScore = 0;
  let lastScore = 0;

  function updateHUD(d) {
    // Score counts up toward the real value and pops on every gain; resets instantly on a new run
    if (d.score < shownScore) shownScore = d.score;
    else shownScore += Math.ceil((d.score - shownScore) * 0.2);
    if (d.score > lastScore) {
      elScore.classList.remove('pop');
      void elScore.offsetWidth;
      elScore.classList.add('pop');
    }
    lastScore = d.score;
    elScore.textContent = shownScore;
    elBest.textContent = 'BEST ' + Math.max(d.hi || 0, d.score);

    elCombo.textContent = d.combo > 1 ? 'COMBO x' + d.combo : '';
    elComboBar.classList.toggle('on', d.combo > 1);
    elComboFill.style.width = Math.max(0, Math.min(1, d.comboRatio || 0)) * 100 + '%';

    elRound.textContent = 'ROUND ' + d.round + (d.totalRounds ? '/' + d.totalRounds : '');
    elFoes.textContent = d.foes > 0 ? 'ZOMBIES LEFT ' + d.foes : '';
    elMapName.textContent = d.mapName || '';

    const maxHp = d.maxHp || 100;
    const ratio = Math.max(0, Math.min(1, d.hp / maxHp));
    const heartCount = elHearts.length || 5;
    for (let i = 0; i < heartCount; i++) {
      const fill = Math.max(0, Math.min(1, ratio * heartCount - i));
      elHearts[i].style.width = (fill * 100) + '%';
    }
    elHpNum.textContent = Math.ceil(d.hp) + '/' + maxHp;
    elHeartsBox.classList.toggle('low', ratio < 0.25 && d.hp > 0);

    const dash = Math.max(0, Math.min(1, d.dashRatio === undefined ? 1 : d.dashRatio));
    elDashFill.style.width = dash * 100 + '%';
    elDashBar.classList.toggle('ready', !!d.dashReady);
    elDashLabel.textContent = d.dashReady ? 'DASH [SHIFT]' : 'DASH';
    elWeapon.textContent = 'PISTOL' + (d.muted ? ' · MUTED' : '');

    elHurt.style.opacity = d.hurtOpacity;
  }

  // Restart a CSS animation class from the start
  function replay(el, cls) {
    el.classList.remove('show', 'boss');
    void el.offsetWidth;
    el.classList.add('show');
    if (cls) el.classList.add(cls);
  }

  function setBanner(text, sub, kind) {
    elBanner.textContent = text;
    if (sub) {
      const small = document.createElement('small');
      small.textContent = sub;
      elBanner.appendChild(small);
    }
    replay(elBanner, kind);
  }

  function setMapTitle(text) {
    elMapTitle.textContent = text;
    replay(elMapTitle);
  }

  // items: [label, value, cssClass?, wide?]
  function statsHtml(items, newBest) {
    return (newBest ? '<div class="badge-new">NEW BEST!</div>' : '') +
      '<div class="stat-grid">' +
      items.map(function (it) {
        return '<div class="stat' + (it[3] ? ' wide' : '') + '"><span>' + it[0] + '</span><b' +
          (it[2] ? ' class="' + it[2] + '"' : '') + '>' + it[1] + '</b></div>';
      }).join('') + '</div>';
  }

  function showBossBar(name, pct) {
    elBoss.style.display = 'block';
    elBossName.textContent = name;
    elBossBar.style.width = Math.max(0, Math.min(100, pct)) + '%';
  }

  function hideBossBar() {
    elBoss.style.display = 'none';
  }

  function showPanel(title, bodyHtml, btnText, onBtnClick, theme) {
    const isOver = title.toLowerCase().includes('died') || title.toLowerCase().includes('game over');
    const isWin = title.toLowerCase().includes('survived') || title.toLowerCase().includes('victory') || title.toLowerCase().includes('win') || title.toLowerCase().includes('cleared');
    const themeClass = theme ? theme : (isOver ? 'danger-theme' : isWin ? 'win-theme' : 'start-theme');
    const titleColor = isOver ? '#d63a2f' : isWin ? '#ffd75e' : '#e07a35';

    elOverlay.innerHTML =
      '<div class="panel-box ' + themeClass + '">' +
      '  <h1 style="color:' + titleColor + ';margin:0;font-size:clamp(30px, 6vw, 54px);letter-spacing:4px;text-shadow:3px 3px 0 #0e141a;">' + title + '</h1>' +
      '  <div class="panel-divider"></div>' +
      '  <div class="panel-content">' + bodyHtml + '</div>' +
      '  <div class="panel-btn-row">' +
      '    <button id="ov-btn">' + btnText + '</button>' +
      '  </div>' +
      '</div>';
    elOverlay.style.display = 'flex';
    $('ov-btn').onclick = function () {
      if (window.AUDIO) window.AUDIO.init();
      if (onBtnClick) onBtnClick();
    };
  }

  function showExtraButton(label, onClick) {
    const btn = document.createElement('button');
    btn.textContent = label;
    btn.style.background = '#3aa0a8';
    btn.onclick = function () {
      if (window.AUDIO) window.AUDIO.init();
      if (onClick) onClick();
    };
    const row = elOverlay.querySelector('.panel-btn-row');
    if (row) {
      row.appendChild(btn);
    } else {
      const existing = $('ov-btn');
      if (existing && existing.parentNode) {
        existing.parentNode.appendChild(btn);
      }
    }
  }

  function showUpgrades(cards, onPick, info) {
    info = info || {};
    const rewardHtml = info.rewards
      ? '<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin:4px 0 14px;">' +
        info.rewards.map(function (r) {
          return '<span style="border:2px solid #ffd75e;color:#ffd75e;padding:4px 10px;font-size:14px;letter-spacing:1px;">' + r + '</span>';
        }).join('') + '</div><div style="color:#c9bfa5;font-size:14px;margin-bottom:8px;">Choose one upgrade:</div>'
      : '';
    elOverlay.innerHTML =
      '<div class="panel-box start-theme" style="max-width:740px;width:95%;padding:24px 26px;">' +
      '  <h1 style="color:#e07a35;margin:0;font-size:clamp(22px, 4vw, 36px);letter-spacing:3px;text-shadow:2px 2px 0 #0e141a;">' + (info.title || 'CHOOSE UPGRADE') + '</h1>' +
      '  <div class="panel-divider"></div>' +
      rewardHtml +
      '  <div id="cards">' +
      cards.map(function (u, i) {
        const badge = u.rare ? ' <span style="color:#ffd75e;font-size:13px;">[RARE]</span>' : '';
        return '<div class="card' + (u.rare ? ' rare' : '') + '" data-i="' + i + '">' +
          '<div class="num">KEY ' + (i + 1) + badge + '</div>' +
          '<b>' + u.title + '</b>' +
          '<span>' + u.desc + '</span>' +
          '</div>';
      }).join('') +
      '  </div>' +
      '</div>';
    elOverlay.style.display = 'flex';
    elOverlay.querySelectorAll('.card').forEach(function (el) {
      el.onclick = function () {
        if (window.AUDIO) window.AUDIO.init();
        onPick(Number(el.dataset.i));
      };
    });
  }

  function hideOverlay() {
    elOverlay.style.display = 'none';
  }

  window.UI = {
    updateHUD,
    setBanner,
    setMapTitle,
    showBossBar,
    hideBossBar,
    showPanel,
    statsHtml,
    showExtraButton,
    showUpgrades,
    hideOverlay,
    spawnFloat,
    updateFloats,
    clearFloats,
  };
}());
