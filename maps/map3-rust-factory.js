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

  // Section ownership: 1 = Loading Bay, 2 = Assembly Floor, 3 = Furnace Room
  const SECTIONS = [
    '111111111111222222222222233333333333',
    '111111111111222222222222233333333333',
    '111111111111222222222222233333333333',
    '111111111111222222222222233333333333',
    '111111111111222222222222233333333333',
    '111111111111222222222222233333333333',
    '111111111111222222222222233333333333',
    '111111111111222222222222233333333333',
    '111111111111222222222222233333333333',
    '111111111111222222222222233333333333',
    '111111111111222222222222233333333333',
    '111111111111222222222222233333333333',
    '111111111111222222222222233333333333',
    '111111111111222222222222233333333333',
    '111111111111222222222222233333333333',
    '111111111111222222222222233333333333',
    '111111111111222222222222233333333333',
    '111111111111222222222222233333333333',
    '111111111111222222222222233333333333',
    '111111111111222222222222233333333333',
    '111111111111222222222222233333333333',
    '111111111111222222222222233333333333',
    '111111111111222222222222233333333333',
    '111111111111222222222222233333333333',
  ];

  function decorate(ctx) {
    const { group, width, depth, cellX, flat, rnd, P: pal } = ctx;

    // Industrial conveyor / walkway track down the center
    group.add(flat(width - 8, 0.012, 2.2, pal.nightBlack, 0, 0.01, 0));
    for (let x = -width / 2 + 5; x < width / 2 - 5; x += 2.0) {
      group.add(flat(0.35, 0.016, 2.0, pal.burntOrange, x, 0.014, 0));
    }

    // Slag / molten grate glow in Section 3 (Furnace Room)
    const furnX = cellX(30);
    group.add(flat(6, 0.015, 6, pal.rust, furnX, 0.012, 0));

    // Oil, rust, and blood stains across factory floor
    for (let i = 0; i < 30; i++) {
      const sx = (rnd() - 0.5) * (width - 6);
      const sz = (rnd() - 0.5) * (depth - 6);
      const col = i % 3 === 0 ? pal.blood : i % 3 === 1 ? pal.rust : pal.nightBlack;
      group.add(flat(0.6 + rnd() * 1.0, 0.02, 0.5 + rnd() * 1.0, col, sx, 0.018, sz));
    }
  }

  window.REGISTRY.maps.map3 = {
    id: 'map3',
    name: 'RUST FACTORY',
    bossId: 'butcher',
    grid: GRID,
    sections: SECTIONS,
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
