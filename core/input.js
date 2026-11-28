// core/input.js — Keyboard & mouse input handler for DEAD HOURS v3
// Depends on: core/renderer.js (canvas, cam)
// Exposes window.INPUT

(function () {
  'use strict';

  const keys = {};
  let mouseDown = false;
  let ndcX = 0;
  let ndcY = 0;

  const raycaster = new THREE.Raycaster();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPt = new THREE.Vector3();

  const callbacks = {
    onPauseToggle: null,
    onMuteToggle: null,
    onDash: null,
    onUpgradePick: null,
    onIntroDebug: null,
    onFirstInteract: null,
  };

  window.addEventListener('keydown', function (e) {
    keys[e.code] = true;
    if (e.code.startsWith('Arrow') || e.code === 'Space') {
      e.preventDefault();
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (callbacks.onPauseToggle) callbacks.onPauseToggle();
    } else if (e.code === 'KeyM') {
      if (callbacks.onMuteToggle) callbacks.onMuteToggle();
    } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (callbacks.onDash) callbacks.onDash();
    } else if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
      if (callbacks.onUpgradePick) callbacks.onUpgradePick(Number(e.code[5]) - 1);
    } else if (e.code === 'KeyI') {
      if (callbacks.onIntroDebug) callbacks.onIntroDebug();
    }
  });

  window.addEventListener('keyup', function (e) {
    keys[e.code] = false;
  });

  window.addEventListener('blur', function () {
    for (const k in keys) keys[k] = false;
    mouseDown = false;
  });

  function bindCanvas(canvas) {
    canvas.addEventListener('mousedown', function (e) {
      if (e.button === 0) {
        mouseDown = true;
        if (callbacks.onFirstInteract) callbacks.onFirstInteract();
      }
    });
  }

  window.addEventListener('mouseup', function () {
    mouseDown = false;
  });

  window.addEventListener('mousemove', function (e) {
    const canvas = window.RENDERER && window.RENDERER.canvas;
    if (!canvas) return;
    const r = canvas.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    ndcX = ((e.clientX - r.left) / r.width) * 2 - 1;
    ndcY = -((e.clientY - r.top) / r.height) * 2 + 1;
  });

  function getMoveVector() {
    let ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    let iz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
    const len = Math.hypot(ix, iz);
    if (len > 1) {
      ix /= len;
      iz /= len;
    }
    return { x: ix, z: iz, len: Math.min(1, len) };
  }

  function getAimVector(px, pz, cam) {
    raycaster.setFromCamera({ x: ndcX, y: ndcY }, cam);
    if (raycaster.ray.intersectPlane(groundPlane, hitPt)) {
      const ax = hitPt.x - px;
      const az = hitPt.z - pz;
      const al = Math.hypot(ax, az) || 1;
      return { x: ax / al, z: az / al };
    }
    return null;
  }

  function isFiring() {
    return mouseDown || !!keys.Space;
  }

  window.INPUT = {
    bindCanvas,
    callbacks,
    getMoveVector,
    getAimVector,
    isFiring,
  };
}());
