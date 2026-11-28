// core/map-builder.js — Shared text-grid map builder, prop library & lighting
// Depends on: palette.js, core/rig.js, core/registry.js
// Exposes window.MAP_BUILDER

(function () {
  'use strict';

  const CELL = 2; // 2x2 world units per grid cell

  // Shared translucent ground materials: contact shadows under props, warm light pools under lamps
  const _contactMat = new THREE.MeshBasicMaterial({ color: 0x05080b, transparent: true, opacity: 0.42, depthWrite: false });
  const _poolMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.16, depthWrite: false });
  const _discGeo = new THREE.CircleGeometry(1, 24);
  function groundDisc(mat, r, x, z, y) {
    const m = new THREE.Mesh(_discGeo, mat);
    m.rotation.x = -Math.PI / 2;
    m.scale.set(r, r, r);
    m.position.set(x, y, z);
    return m;
  }

  function hexStr(c) {
    return '#' + (c >>> 0).toString(16).padStart(6, '0');
  }

  // Deterministic PRNG for map decoration variations
  function makeRng(seed) {
    let a = (seed | 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ── Canvas floor texture generator (128x128 high-res) ─────────── */
  function makeFloorTexture(opts, cols, rows) {
    const P = window.PALETTE;
    const S = 128;
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const ctx = c.getContext('2d');
    const rnd = makeRng(opts.texSeed || 42);

    ctx.fillStyle = hexStr(opts.baseColor);
    ctx.fillRect(0, 0, S, S);

    // Fine surface grain
    for (let i = 0; i < 420; i++) {
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = hexStr(i % 2 === 0 ? opts.altColor : P.nightBlack);
      ctx.fillRect((rnd() * S) | 0, (rnd() * S) | 0, 1 + ((rnd() * 3) | 0), 1 + ((rnd() * 2) | 0));
    }
    ctx.globalAlpha = 1;

    if (opts.pattern === 'asphalt') {
      // Cracks & worn speckles
      ctx.fillStyle = hexStr(P.nightBlack);
      ctx.fillRect(24, 20, 2, 28);
      ctx.fillRect(26, 48, 16, 2);
      ctx.fillRect(80, 88, 22, 2);
      ctx.fillRect(92, 32, 2, 18);
    } else if (opts.pattern === 'tile') {
      // Hospital grid tiles
      ctx.fillStyle = hexStr(opts.lineColor || P.deepTeal);
      ctx.globalAlpha = 0.45;
      ctx.fillRect(0, 0, S, 2);
      ctx.fillRect(0, 0, 2, S);
      ctx.fillRect(0, S / 2, S, 2);
      ctx.fillRect(S / 2, 0, 2, S);
      ctx.globalAlpha = 1;
    } else if (opts.pattern === 'factory') {
      // Metal plates & rivets
      ctx.fillStyle = hexStr(P.nightBlack);
      ctx.globalAlpha = 0.35;
      ctx.fillRect(0, 0, S, 2);
      ctx.fillRect(0, 0, 2, S);
      ctx.fillRect(0, S / 2, S, 2);
      ctx.fillRect(S / 2, 0, 2, S);
      ctx.globalAlpha = 0.6;
      const rPos = [8, S / 2 - 10, S / 2 + 8, S - 10];
      for (let rx = 0; rx < rPos.length; rx++) {
        for (let ry = 0; ry < rPos.length; ry++) {
          ctx.fillRect(rPos[rx], rPos[ry], 3, 3);
        }
      }
      ctx.globalAlpha = 1;
    }

    const tx = new THREE.CanvasTexture(c);
    tx.magFilter = THREE.LinearFilter;
    tx.minFilter = THREE.LinearMipmapLinearFilter;
    tx.wrapS = THREE.RepeatWrapping;
    tx.wrapT = THREE.RepeatWrapping;
    tx.repeat.set((cols * CELL) / 4, (rows * CELL) / 4);
    return tx;
  }

  /* ── Shared Prop Builders (all from outlined boxes) ────────────── */
  function buildProp(kind, rotFlag, rnd) {
    const P = window.PALETTE;
    const { box, flat } = window.RIG;
    const g = new THREE.Group();
    let hw = 0.85, hd = 0.85;

    switch (kind) {
      case 'car': {
        const bodyCol = [P.carRed, P.carBlue, P.carWhite, P.burntOrange, P.rust][(rnd() * 5) | 0];
        g.add(
          box(3.2, 0.75, 1.6, bodyCol, 0, 0.62, 0),
          box(1.5, 0.55, 1.38, P.nightBlack, -0.15, 1.22, 0),
          flat(1.3, 0.08, 1.3, P.concrete, -0.15, 1.50, 0), // roof highlight
          flat(0.2, 0.2, 0.3, P.muzzle, 1.6, 0.65, -0.5), // headlight
          flat(0.2, 0.2, 0.3, P.danger, -1.6, 0.65, 0.5)  // taillight
        );
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            g.add(box(0.55, 0.55, 0.25, P.nightBlack, sx * 1.0, 0.28, sz * 0.82, false));
          }
        }
        hw = 1.65; hd = 0.85;
        break;
      }
      case 'crate': {
        g.add(box(1.5, 1.3, 1.5, P.wood, 0, 0.65, 0));
        g.add(flat(1.52, 0.12, 1.52, P.dirt, 0, 0.65, 0));
        if (rnd() < 0.45) g.add(box(0.9, 0.8, 0.9, P.wood, 0.1, 1.7, -0.05));
        hw = 0.8; hd = 0.8;
        break;
      }
      case 'barrel': {
        const col = rnd() < 0.6 ? P.burntOrange : P.rust;
        g.add(
          box(0.85, 1.15, 0.85, col, 0, 0.58, 0),
          box(0.90, 0.12, 0.90, P.nightBlack, 0, 1.15, 0, false),
          box(0.88, 0.10, 0.88, P.metal, 0, 0.55, 0, false)
        );
        hw = 0.48; hd = 0.48;
        break;
      }
      case 'bio_barrel': {
        g.add(
          box(0.85, 1.15, 0.85, P.darkGreen, 0, 0.58, 0),
          box(0.90, 0.14, 0.90, P.acid, 0, 1.16, 0, false),
          flat(0.35, 0.35, 0.88, P.acid, 0, 0.62, 0)
        );
        hw = 0.48; hd = 0.48;
        break;
      }
      case 'sandbag': {
        g.add(
          box(1.85, 0.65, 0.85, P.dust, 0, 0.33, 0),
          box(1.50, 0.40, 0.72, P.dirt, 0, 0.85, 0)
        );
        hw = 0.95; hd = 0.48;
        break;
      }
      case 'barrier': {
        g.add(
          box(1.85, 0.95, 0.60, P.concrete, 0, 0.48, 0),
          flat(1.86, 0.18, 0.62, P.burntOrange, 0, 0.78, 0) // warning stripe
        );
        hw = 0.95; hd = 0.35;
        break;
      }
      case 'pillar': {
        g.add(
          box(1.3, 3.0, 1.3, P.concrete, 0, 1.5, 0),
          box(1.5, 0.35, 1.5, P.metal, 0, 0.18, 0)
        );
        hw = 0.72; hd = 0.72;
        break;
      }
      case 'gas_pump': {
        g.add(
          box(1.0, 1.9, 0.8, P.danger, 0, 0.95, 0),
          box(0.8, 0.5, 0.84, P.pickup, 0, 1.45, 0, false),
          box(1.2, 0.25, 1.0, P.concrete, 0, 0.12, 0)
        );
        hw = 0.6; hd = 0.5;
        break;
      }
      case 'bus_shelter': {
        g.add(
          box(3.4, 0.2, 1.5, P.metal, 0, 2.3, 0),
          box(3.2, 1.4, 0.16, P.deepTeal, 0, 1.1, -0.65),
          box(0.2, 2.3, 0.2, P.metal, -1.5, 1.15, -0.65),
          box(0.2, 2.3, 0.2, P.metal, 1.5, 1.15, -0.65),
          box(2.2, 0.45, 0.6, P.wood, 0, 0.45, -0.2) // bench
        );
        hw = 1.7; hd = 0.75;
        break;
      }
      case 'bed': {
        // Hospital bed
        g.add(
          box(1.8, 0.45, 1.0, P.metal, 0, 0.35, 0),
          box(1.65, 0.22, 0.88, P.pickup, 0, 0.65, 0),
          box(0.4, 0.16, 0.65, P.concrete, -0.55, 0.82, 0), // pillow
          box(0.14, 0.9, 1.0, P.metal, -0.88, 0.55, 0)      // headboard
        );
        hw = 0.92; hd = 0.55;
        break;
      }
      case 'gurney': {
        // Overturned / angled gurney + IV stand
        g.add(
          box(1.6, 0.35, 0.85, P.metal, 0, 0.45, 0),
          box(1.5, 0.15, 0.78, P.deepTeal, 0, 0.68, 0),
          box(0.10, 1.7, 0.10, P.concrete, 0.6, 0.85, -0.45), // IV pole
          box(0.22, 0.30, 0.10, P.acid, 0.6, 1.5, -0.45, false) // IV bag
        );
        hw = 0.85; hd = 0.55;
        break;
      }
      case 'desk': {
        // Reception desk / medical counter
        g.add(
          box(1.8, 1.05, 0.9, P.concrete, 0, 0.52, 0),
          box(1.9, 0.15, 1.0, P.wood, 0, 1.08, 0),
          flat(0.5, 0.4, 0.1, P.spitter, -0.3, 1.35, 0) // monitor
        );
        hw = 0.95; hd = 0.52;
        break;
      }
      case 'shelf': {
        g.add(
          box(1.85, 2.2, 0.85, P.metal, 0, 1.1, 0),
          box(0.7, 0.5, 0.65, P.wood, -0.45, 2.45, 0),
          box(0.6, 0.45, 0.65, P.rust, 0.45, 2.42, 0)
        );
        hw = 0.95; hd = 0.48;
        break;
      }
      case 'forklift': {
        g.add(
          box(1.6, 0.8, 1.2, P.burntOrange, -0.2, 0.5, 0),
          box(0.9, 1.1, 0.95, P.nightBlack, -0.25, 1.35, 0),
          box(0.2, 2.0, 0.9, P.metal, 0.75, 1.0, 0),        // mast
          box(0.9, 0.12, 0.2, P.metal, 1.2, 0.2, -0.3),     // fork L
          box(0.9, 0.12, 0.2, P.metal, 1.2, 0.2, 0.3)       // fork R
        );
        hw = 1.0; hd = 0.65;
        break;
      }
      case 'furnace': {
        g.add(
          box(1.9, 2.6, 1.9, P.metal, 0, 1.3, 0),
          box(1.5, 1.2, 0.2, P.nightBlack, 0, 0.9, 0.95),
          flat(1.1, 0.75, 0.1, P.map3Furnace, 0, 0.85, 1.06), // glowing core
          box(0.8, 1.2, 0.8, P.rust, 0, 3.0, 0)               // chimney
        );
        hw = 0.98; hd = 0.98;
        break;
      }
      case 'lamp': {
        // Street / area lamp post (small footprint)
        g.add(
          box(0.55, 0.3, 0.55, P.concrete, 0, 0.15, 0),
          box(0.25, 3.2, 0.25, P.metal, 0, 1.6, 0),
          box(0.9, 0.18, 0.45, P.metal, 0.3, 3.15, 0),
          flat(0.6, 0.1, 0.34, P.muzzle, 0.45, 3.04, 0)
        );
        hw = 0.25; hd = 0.25;
        break;
      }
      default: {
        g.add(box(1.2, 1.0, 1.2, P.concrete, 0, 0.5, 0));
        hw = 0.65; hd = 0.65;
      }
    }

    // Contact shadow so the prop reads against the floor from above
    g.add(groundDisc(_contactMat, Math.max(hw, hd) * 1.25, 0, 0, 0.012));

    if (rotFlag) {
      g.rotation.y = Math.PI / 2;
      const tmp = hw; hw = hd; hd = tmp;
    }
    return { g, hw, hd };
  }

  /* ── Build a complete map from its definition ─────────────────── */
  /**
   * mapDef: {
   *   id, name, bossId,
   *   grid: string[],          // rows of characters
   *   propMap: { a:'car', b:'barrier', ... },
   *   wallColor, floorOpts,
   *   lighting: { sunColor, sunIntensity, ambientColor, ambientIntensity, fogColor, bgColor },
   *   particles: { type: 'ash'|'spore'|'ember', color, count },
   *   decorate(ctx)            // optional extra non-colliding visuals
   * }
   */
  function buildMap(mapDef, seed) {
    const P = window.PALETTE;
    const { box, flat } = window.RIG;
    const rnd = makeRng(seed || 101);

    const rows = mapDef.grid.length;
    const cols = mapDef.grid[0].length;
    const width = cols * CELL;
    const depth = rows * CELL;

    const group = new THREE.Group();
    const colliders = [];     // { x, z, hw, hd, isDoor, doorGroup, open }
    const hotspots = [];      // { x, z, type, mesh }
    const navGrid = [];       // 2D array [col][row] = 0 (walkable) | 1 (blocked)
    const dynamicLights = []; // extra PointLights (flickering lamps, furnace)

    for (let c = 0; c < cols; c++) {
      navGrid.push(new Array(rows).fill(0));
    }

    const cellX = c => (c + 0.5) * CELL - width / 2;
    const cellZ = r => (r + 0.5) * CELL - depth / 2;

    // 1. Floor plane
    const floorTex = makeFloorTexture(mapDef.floorOpts, cols, rows);
    const floorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, depth),
      new THREE.MeshLambertMaterial({ map: floorTex })
    );
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    group.add(floorMesh);

    let playerStart = { x: 0, z: 0 };
    // Bosses always appear in the middle of the map
    const bossStart = { x: 0, z: 0 };

    // 2. Parse grid
    const wallCol = mapDef.wallColor || P.metal;
    const wallTrim = mapDef.wallTrimColor || P.nightBlack;

    for (let r = 0; r < rows; r++) {
      const rowStr = mapDef.grid[r];

      for (let c = 0; c < cols; c++) {
        const ch = rowStr[c];
        const wx = cellX(c);
        const wz = cellZ(r);

        if (ch === '#') {
          navGrid[c][r] = 1;
          // South perimeter wall shorter so camera can see over it
          const isSouthEdge = (r === rows - 1);
          const h = isSouthEdge ? 0.7 : 2.6;
          const wMesh = box(CELL, h, CELL, wallCol, wx, h / 2, wz);
          if (!isSouthEdge) {
            wMesh.add(flat(CELL + 0.04, 0.2, CELL + 0.04, wallTrim, 0, h / 2 - 0.1, 0));
          }
          // Light cap so wall tops stand out against the dark floor
          wMesh.add(flat(CELL * 0.98, 0.06, CELL * 0.98, P.concrete, 0, h / 2 + 0.03, 0));
          group.add(wMesh);
          colliders.push({ x: wx, z: wz, hw: CELL / 2, hd: CELL / 2, col: c, row: r });
        } else if (ch === 'P') {
          playerStart = { x: wx, z: wz };
        } else if (ch === 'V' || ch === 'M' || ch === 'C') {
          // Spawn hot spot (walkable!)
          const hMesh = new THREE.Group();
          hMesh.position.set(wx, 0.02, wz);
          if (ch === 'V') {
            hMesh.add(flat(1.3, 0.04, 1.3, P.nightBlack, 0, 0, 0));
            hMesh.add(flat(1.1, 0.05, 0.15, P.metal, 0, 0.01, -0.3));
            hMesh.add(flat(1.1, 0.05, 0.15, P.metal, 0, 0.01,  0.0));
            hMesh.add(flat(1.1, 0.05, 0.15, P.metal, 0, 0.01,  0.3));
          } else if (ch === 'M') {
            hMesh.add(flat(1.3, 0.04, 1.3, P.metal, 0, 0, 0));
            hMesh.add(flat(0.95, 0.05, 0.95, P.nightBlack, 0, 0.01, 0));
          } else {
            hMesh.add(flat(1.2, 0.03, 0.22, P.nightBlack, 0, 0, 0));
            hMesh.add(flat(0.22, 0.03, 1.0, P.nightBlack, 0.2, 0, 0.15));
          }
          group.add(hMesh);
          hotspots.push({ x: wx, z: wz, type: ch, mesh: hMesh });
        } else if (ch === 'L') {
          // Light post prop (small collider + optional PointLight)
          const prop = buildProp('lamp', false, rnd);
          prop.g.position.set(wx, 0, wz);
          group.add(prop.g);
          group.add(groundDisc(_poolMat, 3.6, wx + 0.4, wz, 0.02));
          navGrid[c][r] = 1;
          colliders.push({ x: wx, z: wz, hw: prop.hw, hd: prop.hd, col: c, row: r });

          if (mapDef.lampLightColor && dynamicLights.length < 3) {
            const pl = new THREE.PointLight(mapDef.lampLightColor, 1.2, 16, 1.5);
            pl.position.set(wx, 3.0, wz);
            group.add(pl);
            dynamicLights.push({
              light: pl,
              baseIntensity: 1.2,
              flicker: !!mapDef.flickerLamps,
              phase: rnd() * 10
            });
          }
        } else if (ch === ',') {
          // Non-colliding rubble / debris / paper / blood scatter
          const count = 2 + ((rnd() * 3) | 0);
          for (let i = 0; i < count; i++) {
            const dx = (rnd() - 0.5) * 1.4;
            const dz = (rnd() - 0.5) * 1.4;
            const sz = 0.2 + rnd() * 0.35;
            const col = [P.dirt, P.concrete, P.nightBlack, P.blood][(rnd() * 4) | 0];
            group.add(flat(sz, 0.04, sz * (0.6 + rnd() * 0.6), col, wx + dx, 0.02, wz + dz));
          }
        } else if (mapDef.propMap && mapDef.propMap[ch]) {
          const kind = mapDef.propMap[ch];
          const rot = (ch === ch.toUpperCase() && ch !== ch.toLowerCase()) || rnd() < 0.35;
          const prop = buildProp(kind, rot, rnd);
          prop.g.position.set(wx, 0, wz);
          group.add(prop.g);
          navGrid[c][r] = 1;
          colliders.push({ x: wx, z: wz, hw: prop.hw, hd: prop.hd, col: c, row: r });

          if (kind === 'furnace' && dynamicLights.length < 3) {
            const fl = new THREE.PointLight(P.map3Furnace, 2.2, 22, 1.4);
            fl.position.set(wx, 2.2, wz + 1.4);
            group.add(fl);
            dynamicLights.push({
              light: fl,
              baseIntensity: 2.2,
              pulse: true,
              phase: rnd() * 6
            });
          }
        }
      }
    }

    // 3. Map-specific extra non-colliding decoration (road stripes, puddles, etc.)
    if (mapDef.decorate) {
      // Empty floor cells available for visual-only clutter (each cell is used at most once)
      const free = [];
      for (let r = 2; r < rows - 2; r++) {
        for (let c = 1; c < cols - 1; c++) {
          if (mapDef.grid[r][c] === '.') free.push([c, r]);
        }
      }
      // spot(n, fn): call fn(x, z) for n random empty cells
      const spot = function (n, fn) {
        for (let i = 0; i < n && free.length; i++) {
          const cell = free.splice((rnd() * free.length) | 0, 1)[0];
          fn(cellX(cell[0]) + (rnd() - 0.5) * 0.8, cellZ(cell[1]) + (rnd() - 0.5) * 0.8);
        }
      };

      // skyline(opts): low-poly buildings behind the north/west/east walls, windows facing the map.
      //   opts = { colors[], lit, off, litChance, extra(x, z, w, d, h) }
      const skyline = function (opts) {
        const pickCol = () => opts.colors[(rnd() * opts.colors.length) | 0];
        function building(x, z, w, d, h, face) {
          group.add(box(w, h, d, pickCol(), x, h / 2, z));
          const span = face === 'n' ? w : d;
          for (let wy = 1.5; wy < h - 0.6; wy += 1.6) {
            for (let o = -span / 2 + 0.9; o < span / 2 - 0.5; o += 1.8) {
              if (rnd() > 0.7) continue;
              const col = rnd() < (opts.litChance || 0.18) ? opts.lit : opts.off;
              if (face === 'n') group.add(flat(0.7, 0.7, 0.05, col, x + o, wy, z + d / 2 + 0.03));
              else if (face === 'w') group.add(flat(0.05, 0.7, 0.7, col, x + w / 2 + 0.03, wy, z + o));
              else group.add(flat(0.05, 0.7, 0.7, col, x - w / 2 - 0.03, wy, z + o));
            }
          }
          if (opts.extra) opts.extra(x, z, w, d, h);
        }
        for (let x = -width / 2; x < width / 2; x += 9 + rnd() * 3) {
          building(x + 4, -depth / 2 - 5 - rnd() * 3, 7 + rnd() * 3, 5, 6 + rnd() * 6, 'n');
        }
        for (let z = -depth / 2; z < depth / 2; z += 10 + rnd() * 3) {
          building(-width / 2 - 5, z + 4, 5, 8 + rnd() * 3, 5 + rnd() * 5, 'w');
          building(width / 2 + 5, z + 4, 5, 8 + rnd() * 3, 5 + rnd() * 5, 'e');
        }
      };

      mapDef.decorate({
        group, width, depth, cols, rows, cellSize: CELL,
        cellX, cellZ, flat, box, decal: window.RIG.decal, groundDisc, grid: mapDef.grid,
        spot, skyline, rnd, P
      });
    }

    return {
      group,
      width,
      depth,
      cols,
      rows,
      cellSize: CELL,
      colliders,
      hotspots,
      navGrid,
      playerStart,
      bossStart,
      dynamicLights,
      lighting: mapDef.lighting,
      particles: mapDef.particles,
      name: mapDef.name,
      bossId: mapDef.bossId,
    };
  }

  window.MAP_BUILDER = {
    CELL,
    buildMap,
    buildProp,
    makeRng,
  };
}());
