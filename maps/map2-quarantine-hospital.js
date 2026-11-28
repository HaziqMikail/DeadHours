// maps/map2-quarantine-hospital.js — Map 2: Quarantine Hospital (Lobby -> Ward Corridor -> Courtyard)
// Boss: Spore Matron (Round 10)
// Depends on: core/registry.js, core/map-builder.js, palette.js

(function () {
  'use strict';

  const P = window.PALETTE;

  // 36 cols x 24 rows (72 x 48 world units)
  // a = hospital bed, b = sandbag, c = gurney/IV, d = reception desk, e = bio barrel, f = crate, g = pillar
  const GRID = [
    '####################################',
    '#L..,....L..#L...a.....a.#L....g..L#',
    '#..d...d....#............#..e......#',
    '#.....V.....#..c.....e...#.....b...#',
    '#..b.....,..#.....V......#..C.....,#',
    '#.....c.....#..a.....a...#.....f...#',
    '#..e.....b..#.....,......#..V......#',
    '#.....,.....#..b.....c...#.....e...#',
    '#..g.....g..#.....M......#..g.....g#',
    '#...........D............D.........#',
    '#..c..,.....D............D..,..V...#',
    '#.....P..V..D..,..C..,..D.....B..L.#',
    '#..b........D............D.........#',
    '#...........#..a.....a...#..c.....,#',
    '#..g.....g..#.....V......#.....e...#',
    '#.....,.....#..e.....c...#..g.....g#',
    '#..d.....e..#.....,......#.....b...#',
    '#.....C.....#..a.....a...#..M......#',
    '#..b.....,..#.....e......#.....f...#',
    '#.....V.....#..c.....b...#..C.....,#',
    '#..c.....f..#.....,......#.....e...#',
    '#.....,.....#..V.....M...#..b......#',
    '#L.........L#L..........L#L.......L#',
    '####################################',
  ];

  function decorate(ctx) {
    const { group, width, depth, cellX, cellZ, flat, box, decal, grid, rnd, spot, skyline, P: pal } = ctx;

    // ── Floor features (lit decals: props cast shadows onto them) ──
    for (let x = -width / 2 + 4; x < width / 2 - 4; x += 2.2) {
      group.add(decal(1.2, 0.18, pal.playerBandana, x, 0, 0.016)); // quarantine stripe down the corridor
    }
    group.add(decal(16, 24, pal.dirt, cellX(30), 0, 0.009));       // courtyard dirt
    // Red cross painted in the lobby
    group.add(decal(3.4, 3.4, pal.pickup, cellX(5), -4, 0.012));
    group.add(decal(2.6, 0.8, pal.danger, cellX(5), -4, 0.017), decal(0.8, 2.6, pal.danger, cellX(5), -4, 0.017));

    // Medical papers, blood and bio-sludge decals
    for (let i = 0; i < 32; i++) {
      const sx = (rnd() - 0.5) * (width - 6);
      const sz = (rnd() - 0.5) * (depth - 6);
      const r = rnd();
      const col = r < 0.35 ? pal.blood : r < 0.65 ? pal.acid : pal.pickup;
      const w = r < 0.65 ? 0.6 + rnd() * 0.9 : 0.35;
      const d = r < 0.65 ? 0.5 + rnd() * 0.9 : 0.45;
      group.add(flat(w, 0.02, d, col, sx, 0.018, sz));
    }

    // ── Clutter (visual only: no collision, no pathing impact) ──
    function placed(x, z, build) {
      const g = new THREE.Group();
      build(g);
      g.rotation.y = rnd() * 6.28;
      g.position.set(x, 0, z);
      group.add(g);
    }

    // Overturned wheelchairs
    spot(7, function (x, z) {
      placed(x, z, function (g) {
        g.add(
          box(0.6, 0.12, 0.6, pal.metal, 0, 0.45, 0),
          box(0.6, 0.6, 0.1, pal.metal, 0, 0.8, -0.3),
          box(0.1, 0.55, 0.55, pal.nightBlack, -0.38, 0.28, 0, false),
          box(0.1, 0.55, 0.55, pal.nightBlack, 0.38, 0.28, 0, false)
        );
      });
    });
    // Medical carts
    spot(6, function (x, z) {
      placed(x, z, function (g) {
        g.add(
          box(0.95, 0.55, 0.6, pal.pickup, 0, 0.4, 0),
          box(1.0, 0.1, 0.65, pal.smog, 0, 0.72, 0),
          box(0.25, 0.2, 0.25, pal.acid, -0.25, 0.87, 0, false),
          box(0.25, 0.14, 0.2, pal.danger, 0.2, 0.84, 0.05, false)
        );
      });
    });
    // Body bags
    spot(8, function (x, z) {
      placed(x, z, function (g) {
        g.add(
          box(1.5, 0.22, 0.55, 0x2a3036, 0, 0.12, 0),
          flat(0.9, 0.02, 0.7, pal.blood, 0.2, 0.015, 0.05)
        );
      });
    });
    // Fallen patients in gowns
    spot(5, function (x, z) {
      placed(x, z, function (g) {
        g.add(
          box(0.55, 0.28, 0.35, pal.pickup, 0, 0.15, 0),
          box(0.28, 0.26, 0.28, pal.playerSkin, 0.42, 0.15, 0),
          box(0.4, 0.2, 0.22, pal.smog, -0.46, 0.12, 0.05),
          flat(1.0, 0.02, 0.8, pal.blood, 0, 0.015, 0.05)
        );
      });
    });
    // Biohazard signs on posts
    spot(5, function (x, z) {
      placed(x, z, function (g) {
        g.add(box(0.12, 1.6, 0.12, pal.metal, 0, 0.8, 0), box(0.7, 0.7, 0.08, pal.muzzle, 0, 1.6, 0),
              box(0.3, 0.3, 0.1, pal.nightBlack, 0, 1.6, 0.02, false));
      });
    });
    // Toppled IV stands
    spot(6, function (x, z) {
      placed(x, z, function (g) {
        g.add(
          box(0.08, 1.5, 0.08, pal.concrete, 0, 0.12, 0),
          box(0.45, 0.08, 0.45, pal.metal, 0.7, 0.08, 0),
          box(0.2, 0.28, 0.1, pal.acid, -0.7, 0.14, 0, false)
        );
        g.rotation.z = 0;
      });
    });
    // Glowing spore pods (bright so they read on pale tile)
    spot(7, function (x, z) {
      group.add(flat(1.0, 0.03, 1.0, pal.map2Spore, x, 0.02, z));
      for (let i = 0; i < 3; i++) {
        const s = 0.22 + rnd() * 0.22;
        group.add(box(s, s * 1.4, s, pal.map2Spore, x + (rnd() - 0.5) * 0.7, s * 0.7, z + (rnd() - 0.5) * 0.7, false));
      }
    });
    // Bloody footprint trails
    spot(6, function (x, z) {
      placed(x, z, function (g) {
        for (let i = 0; i < 5; i++) {
          g.add(flat(0.16, 0.02, 0.3, pal.blood, (i % 2 ? 0.12 : -0.12), 0.016, i * 0.5 - 1.0));
        }
      });
    });

    // ── Wall dressing on the north wall ──
    for (let c = 2; c < grid[0].length - 2; c += 3) {
      group.add(box(1.0, 0.8, 0.1, rnd() < 0.4 ? pal.map2Lamp : pal.deepTeal, cellX(c), 1.5, cellZ(0) + 1.02, false));
    }
    const sx = cellX(6), sz = cellZ(0) + 1.03;
    group.add(flat(1.1, 0.34, 0.05, pal.danger, sx, 0.8, sz), flat(0.34, 1.1, 0.05, pal.danger, sx, 0.8, sz));
    group.add(flat(width - 6, 0.22, 0.05, pal.muzzle, 0, 0.35, sz)); // quarantine hazard band

    // ── Skyline ──
    skyline({ colors: [0x5a6a6a, 0x4a5a5c, 0x405055], lit: pal.map2Lamp, off: pal.deepTeal, litChance: 0.12 });
  }

  window.REGISTRY.maps.map2 = {
    id: 'map2',
    name: 'QUARANTINE HOSPITAL',
    bossId: 'spore_matron',
    grid: GRID,
    propMap: {
      a: 'bed',
      b: 'sandbag',
      c: 'gurney',
      d: 'desk',
      e: 'bio_barrel',
      f: 'crate',
      g: 'pillar',
    },
    wallColor: P.pickup,
    wallTrimColor: P.deepTeal,
    lampLightColor: P.map2Lamp,
    flickerLamps: true,
    floorOpts: {
      baseColor: P.concrete,
      altColor: P.smog,
      lineColor: P.deepTeal,
      pattern: 'tile',
      texSeed: 202,
    },
    lighting: {
      sunColor: P.map2Sun,
      sunIntensity: 0.85,
      ambientColor: 0x5a8a88,
      ambientIntensity: 0.70,
      fogColor: P.map2Fog,
      bgColor: P.nightBlack,
    },
    particles: {
      type: 'spore',
      color: P.map2Spore,
      count: 45,
    },
    decorate,
  };
}());
