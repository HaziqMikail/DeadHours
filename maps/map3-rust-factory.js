// maps/map3-rust-factory.js — Map 3: Rust Factory (Loading Bay -> Assembly Floor -> Furnace Room)
// Boss: The Butcher (Round 15)
// Depends on: core/registry.js, core/map-builder.js, palette.js

(function () {
  'use strict';

  const P = window.PALETTE;

  // 36 cols x 24 rows (72 x 48 world units)
  // a = crate, b = barrel, c = metal shelf, d = forklift, e = pillar, f = furnace
  const GRID = [
    '####################################',
    '#L..,....L..#L...c.....c.#L..f....L#',
    '#..a...a....#............#.........#',
    '#.....V.....#..a.....b...#..e...b..#',
    '#..d.....,..#.....M......#.....V...#',
    '#.....b.....#..c.....c...#..b......#',
    '#..a.....a..#.....,......#.....C...#',
    '#.....,.....#..d.....b...#..a......#',
    '#..e.....e..#.....C......#.....f...#',
    '#...........D............D.........#',
    '#..b..,.....D............D..,..M...#',
    '#.....P..C..D..,..V..,..D.....B..L.#',
    '#..a........D............D.........#',
    '#...........#..c.....c...#..b.....,#',
    '#..e.....e..#.....M......#.....f...#',
    '#.....,.....#..b.....a...#..a......#',
    '#..b.....d..#.....,......#.....C...#',
    '#.....V.....#..c.....c...#..b......#',
    '#..a.....,..#.....b......#.....V...#',
    '#.....M.....#..a.....d...#..e...b..#',
    '#..c.....b..#.....,......#.........#',
    '#.....,.....#..V.....C...#..f......#',
    '#L.........L#L..........L#L.......L#',
    '####################################',
  ];

  function decorate(ctx) {
    const { group, width, depth, cellX, cellZ, flat, box, decal, grid, rnd, spot, skyline, P: pal } = ctx;

    // ── Floor features ──
    group.add(decal(width - 8, 2.2, pal.nightBlack, 0, 0, 0.012)); // conveyor track
    for (let x = -width / 2 + 5; x < width / 2 - 5; x += 2.0) {
      group.add(decal(0.35, 2.0, pal.burntOrange, x, 0, 0.017));
    }
    group.add(decal(width - 8, 0.14, pal.muzzle, 0, -1.5, 0.018));  // hazard lines either side of the belt
    group.add(decal(width - 8, 0.14, pal.muzzle, 0, 1.5, 0.018));
    group.add(decal(8, 8, pal.rust, cellX(30), 0, 0.011));          // furnace pad
    group.add(flat(4.5, 0.02, 4.5, pal.map3Furnace, cellX(30), 0.02, 0)); // glowing slag grate

    // Oil, rust and blood stains
    for (let i = 0; i < 30; i++) {
      const sx = (rnd() - 0.5) * (width - 6);
      const sz = (rnd() - 0.5) * (depth - 6);
      const col = i % 3 === 0 ? pal.blood : i % 3 === 1 ? pal.rust : pal.nightBlack;
      group.add(flat(0.6 + rnd() * 1.0, 0.02, 0.5 + rnd() * 1.0, col, sx, 0.018, sz));
    }

    // ── Clutter (visual only: no collision, no pathing impact) ──
    function placed(x, z, build) {
      const g = new THREE.Group();
      build(g);
      g.rotation.y = rnd() * 6.28;
      g.position.set(x, 0, z);
      group.add(g);
    }

    // Scrap metal piles
    spot(9, function (x, z) {
      for (let i = 0; i < 5; i++) {
        const sz = 0.3 + rnd() * 0.45;
        group.add(box(sz * 1.3, sz * 0.6, sz, [pal.metal, pal.rust, pal.dirt][i % 3],
          x + (rnd() - 0.5) * 1.0, sz * 0.3, z + (rnd() - 0.5) * 1.0));
      }
    });
    // Fallen pipes
    spot(7, function (x, z) {
      placed(x, z, function (g) {
        g.add(box(2.4, 0.3, 0.3, pal.metal, 0, 0.17, 0), box(0.12, 0.38, 0.38, pal.rust, -1.0, 0.19, 0, false),
              box(0.12, 0.38, 0.38, pal.rust, 1.0, 0.19, 0, false));
      });
    });
    // Tipped oil drums
    spot(7, function (x, z) {
      placed(x, z, function (g) {
        g.add(box(0.8, 0.5, 0.5, pal.burntOrange, 0, 0.25, 0), box(0.12, 0.45, 0.45, pal.nightBlack, 0.4, 0.25, 0, false),
              flat(1.0, 0.02, 0.8, pal.nightBlack, -0.7, 0.015, 0.1));
      });
    });
    // Gear wheels
    spot(5, function (x, z) {
      placed(x, z, function (g) {
        g.add(box(0.9, 0.2, 0.9, pal.metal, 0, 0.1, 0), box(0.3, 0.24, 0.3, pal.nightBlack, 0, 0.12, 0, false));
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2;
          g.add(box(0.26, 0.2, 0.26, pal.metal, Math.cos(a) * 0.55, 0.1, Math.sin(a) * 0.55, false));
        }
      });
    });
    // Fallen workers with hard hats
    spot(7, function (x, z) {
      placed(x, z, function (g) {
        g.add(
          box(0.55, 0.28, 0.35, pal.burntOrange, 0, 0.15, 0),
          box(0.28, 0.26, 0.28, pal.playerSkin, 0.42, 0.15, 0),
          box(0.32, 0.14, 0.32, pal.muzzle, 0.44, 0.34, 0, false),
          box(0.4, 0.2, 0.22, pal.nightBlack, -0.46, 0.12, 0.05),
          flat(1.0, 0.02, 0.8, pal.blood, 0, 0.015, 0.05)
        );
      });
    });
    // Molten slag puddles (bright, readable on dark metal)
    spot(6, function (x, z) {
      group.add(flat(1.2, 0.02, 0.9, pal.map3Furnace, x, 0.02, z));
      group.add(flat(0.6, 0.025, 0.45, pal.muzzle, x, 0.022, z));
    });
    // Warning signs on posts
    spot(4, function (x, z) {
      placed(x, z, function (g) {
        g.add(box(0.12, 1.6, 0.12, pal.metal, 0, 0.8, 0), box(0.7, 0.7, 0.08, pal.muzzle, 0, 1.6, 0),
              box(0.12, 0.4, 0.1, pal.nightBlack, 0, 1.6, 0.02, false));
      });
    });

    // ── Wall dressing on the north wall: pipes, vents, hazard band ──
    const wz = cellZ(0) + 1.12;
    for (let x = -width / 2 + 3; x < width / 2 - 2; x += 5) {
      group.add(box(4.4, 0.22, 0.22, pal.metal, x, 1.9, wz, false));
      group.add(box(0.3, 0.5, 0.3, pal.rust, x - 2.0, 1.9, wz, false));
    }
    for (let c = 3; c < grid[0].length - 2; c += 4) {
      group.add(flat(0.9, 0.5, 0.05, rnd() < 0.5 ? pal.burntOrange : pal.nightBlack, cellX(c), 1.2, cellZ(0) + 1.03));
    }
    group.add(flat(width - 6, 0.26, 0.05, pal.muzzle, 0, 0.4, cellZ(0) + 1.03));

    // ── Skyline: dark sheds with smokestacks ──
    skyline({
      colors: [0x4a3a35, 0x3a3033, 0x553a30],
      lit: pal.burntOrange, off: pal.nightBlack, litChance: 0.28,
      extra: function (x, z, w, d, h) {
        if (rnd() < 0.55) {
          const sx = x + (rnd() - 0.5) * w * 0.5;
          group.add(box(1.2, 4, 1.2, pal.rust, sx, h + 2, z));
          group.add(flat(1.0, 0.1, 1.0, pal.map3Furnace, sx, h + 4.06, z));
        }
      }
    });
  }

  window.REGISTRY.maps.map3 = {
    id: 'map3',
    name: 'RUST FACTORY',
    bossId: 'butcher',
    grid: GRID,
    propMap: {
      a: 'crate',
      b: 'barrel',
      c: 'shelf',
      d: 'forklift',
      e: 'pillar',
      f: 'furnace',
    },
    wallColor: P.rust,
    wallTrimColor: P.metal,
    lampLightColor: P.burntOrange,
    flickerLamps: false,
    floorOpts: {
      baseColor: P.metal,
      altColor: P.asphaltDark,
      pattern: 'factory',
      texSeed: 303,
    },
    lighting: {
      sunColor: P.map3Sun,
      sunIntensity: 1.05,
      ambientColor: 0x7a4a3a,
      ambientIntensity: 0.72,
      fogColor: P.map3Fog,
      bgColor: P.nightBlack,
    },
    particles: {
      type: 'ember',
      color: P.map3Ember,
      count: 45,
    },
    decorate,
  };
}());
