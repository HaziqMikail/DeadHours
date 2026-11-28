// core/renderer.js — Pixel render pipeline, orthographic camera, per-map lighting & fog
// Depends on: three.min.js, palette.js
// Exposes window.RENDERER

(function () {
  'use strict';

  const CF = window.CONFIG;
  const P = window.PALETTE;

  const canvas = document.createElement('canvas');
  const wrap = document.getElementById('wrap');
  wrap.appendChild(canvas);

  const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(CF.renderWidth, CF.renderHeight, false);
  if (CF.shadows) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  function fit() {
    const s = Math.min(window.innerWidth / 16, window.innerHeight / 9);
    canvas.style.width = (s * 16) + 'px';
    canvas.style.height = (s * 9) + 'px';
  }
  window.addEventListener('resize', fit);
  fit();

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(P.deepTeal);

  const hw = CF.cameraViewWidth / 2;
  const hh = hw * (CF.renderHeight / CF.renderWidth);
  const cam = new THREE.OrthographicCamera(-hw, hw, hh, -hh, 0.1, 150);

  const tilt = (CF.cameraTiltDeg * Math.PI) / 180;
  const camDist = 45;
  const zClampPad = hh / Math.sin(tilt);

  // Base lights (per-map lighting updates their colors/intensities)
  const ambientLight = new THREE.AmbientLight(0x9aa6b0, 0.8);
  const sunLight = new THREE.DirectionalLight(0xffc890, 1.1);
  sunLight.position.set(-12, 24, 10);
  scene.add(ambientLight, sunLight, sunLight.target);

  // Sun shadow: a box around the player that follows them (cheap with an ortho view)
  const SUN_OFFSET = { x: -12, y: 24, z: 10 };
  if (CF.shadows) {
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(CF.shadowMapSize, CF.shadowMapSize);
    const sc = sunLight.shadow.camera;
    sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26;
    sc.near = 1; sc.far = 80;
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.03;
  }

  // Flashlight SpotLight attached above/behind player (subtle boost in dark maps)
  const flashLight = new THREE.SpotLight(0xffe8b0, 0.6, 20, Math.PI / 4, 0.5, 1.2);
  flashLight.position.set(0, 4, 0);
  const flashTarget = new THREE.Object3D();
  scene.add(flashLight, flashTarget);
  flashLight.target = flashTarget;

  // Pixel size in world units for camera snapping
  const pixelWorldX = CF.cameraViewWidth / CF.renderWidth;
  const pixelWorldZ = (hh * 2) / CF.renderHeight;

  function applyMapLighting(lighting) {
    if (!lighting) return;
    scene.background = new THREE.Color(lighting.bgColor !== undefined ? lighting.bgColor : P.deepTeal);
    if (lighting.fogColor !== undefined) {
      scene.fog = new THREE.Fog(lighting.fogColor, 26, 68);
    } else {
      scene.fog = null;
    }
    ambientLight.color.setHex(lighting.ambientColor !== undefined ? lighting.ambientColor : 0x9aa6b0);
    ambientLight.intensity = lighting.ambientIntensity !== undefined ? lighting.ambientIntensity : 0.8;
    sunLight.color.setHex(lighting.sunColor !== undefined ? lighting.sunColor : 0xffc890);
    sunLight.intensity = lighting.sunIntensity !== undefined ? lighting.sunIntensity : 1.1;
  }

  function updateCamera(targetX, targetZ, mapW, mapD, shake, playerX, playerZ, aimX, aimZ) {
    const minX = -mapW / 2 + hw;
    const maxX = mapW / 2 - hw;
    const minZ = -mapD / 2 + zClampPad;
    const maxZ = mapD / 2 - zClampPad;

    let cx = minX <= maxX ? Math.max(minX, Math.min(maxX, targetX)) : 0;
    let cz = minZ <= maxZ ? Math.max(minZ, Math.min(maxZ, targetZ)) : 0;

    // Pixel snap to prevent shimmering
    cx = Math.round(cx / pixelWorldX) * pixelWorldX;
    cz = Math.round(cz / pixelWorldZ) * pixelWorldZ;

    const sx = shake > 0.002 ? (Math.random() - 0.5) * shake : 0;
    const sz = shake > 0.002 ? (Math.random() - 0.5) * shake : 0;

    cam.position.set(cx + sx, Math.sin(tilt) * camDist, cz + Math.cos(tilt) * camDist + sz);
    cam.lookAt(cx, 0, cz);
    cam.updateMatrixWorld();

    // Sun + shadow box follow the player (snapped to texels to avoid shimmer)
    const snap = (2 * 26) / CF.shadowMapSize;
    const lx = Math.round(playerX / snap) * snap;
    const lz = Math.round(playerZ / snap) * snap;
    sunLight.position.set(lx + SUN_OFFSET.x, SUN_OFFSET.y, lz + SUN_OFFSET.z);
    sunLight.target.position.set(lx, 0, lz);

    // Update player flashlight
    flashLight.position.set(playerX, 3.2, playerZ);
    flashTarget.position.set(playerX + aimX * 6, 0, playerZ + aimZ * 6);
  }

  function render() {
    renderer.render(scene, cam);
  }

  window.RENDERER = {
    canvas,
    scene,
    cam,
    hw,
    hh,
    applyMapLighting,
    updateCamera,
    render,
  };
}());
