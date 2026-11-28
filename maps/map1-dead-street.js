// maps/map1-dead-street.js — Map 1: Dead Street (Crossroads -> Gas Station -> Bus Depot)
// Boss: Juggernaut (Round 5)
// Depends on: core/registry.js, core/map-builder.js, palette.js

(function () {
  'use strict';

  const P = window.PALETTE;

  // 36 cols x 24 rows (72 x 48 world units, 2 units per cell)
  // # = wall, . = floor, D = section gate, P = player start, B = boss start
  // V = vent, M = manhole, C = crack, L = street lamp, , = rubble/debris
  // a = burnt car, b = sandbag, c = barrier, d = gas pump, e = barrel, f = crate, g = bus shelter
  const GRID = [
    '####################################',
    '#L..M..,....#L...d...d..#L....g...L#',
    '#.....a.....#...........#..a.......#',
    '#..b.....,..,....e..e...#.....,....#',
    '#.....C.....#..C.....V..#..M....C..#',
    '#..c.....a..#.....f.....#.....b....#',
    '#.....,.....#..b.....,..,..c.......#',
    '#..M.....b..#.....a.....#.....e..e.#',
    '#.....a.....#..e.....M..#..C.......#',
    '#..L........D...........D.....a....#',
    '#.....,.....D...........D..,.......#',
    '#..c..P..C..D..,..V..,..D.....B..L.#',
    '#.....,.....D...........D..,.......#',
    '#..L........#.....f.....#.....c....#',
    '#.....b.....#..d.....d..#..M....b..#',
    '#..a.....,..#.....,.....#.....,....#',
    '#.....M.....#..c.....b..#..a.......#',
    '#..c.....e..#.....a.....#.....f..e.#',
    '#.....,.....#..M.....C..#..C.......#',
    '#..b.....a..#.....e.....#.....b....#',
    '#.....C.....#..,.....,..#..g.....M.#',
    '#..M.....,..#..f.....b..#.....c....#',
    '#L.........L#L.........L#L........L#',
    '####################################',
  ];

  // Section ownership: 1 = Crossroads, 2 = Gas Station, 3 = Bus Depot
  const SECTIONS = [
    '111111111111222222222222333333333333',
    '111111111111222222222222333333333333',
    '111111111111222222222222333333333333',
    '111111111111222222222222333333333333',
    '111111111111222222222222333333333333',
    '111111111111222222222222333333333333',
    '111111111111222222222222333333333333',
    '111111111111222222222222333333333333',
    '111111111111222222222222333333333333',
    '111111111111222222222222333333333333',
    '111111111111222222222222333333333333',
    '111111111111222222222222333333333333',
    '111111111111222222222222333333333333',
    '111111111111222222222222333333333333',
    '111111111111222222222222333333333333',
    '111111111111222222222222333333333333',
    '111111111111222222222222333333333333',
    '111111111111222222222222333333333333',
    '111111111111222222222222333333333333',
    '111111111111222222222222333333333333',
    '111111111111222222222222333333333333',
    '111111111111222222222222333333333333',
    '111111111111222222222222333333333333',
    '111111111111222222222222333333333333',
  ];

  function decorate(ctx) {
    const { group, width, depth, cellX, flat, rnd, P: pal } = ctx;

    // Road dashed center line running horizontally through the street
    for (let x = -width / 2 + 3; x < width / 2 - 3; x += 3.5) {
      group.add(flat(1.8, 0.02, 0.25, pal.dust, x, 0.015, -1.5));
    }

    // Crosswalk stripes in Section 1 (Crossroads)
    const cwX = cellX(9);
    for (let z = -6; z <= 6; z += 1.6) {
      group.add(flat(1.4, 0.02, 0.7, pal.concrete, cwX, 0.016, z));
    }

    // Gas Station concrete forecourt pad in Section 2
    const gasX = cellX(18);
    group.add(flat(14, 0.015, 16, pal.concrete, gasX, 0.008, 0));

    // Oil & blood stains scattered across asphalt
    for (let i = 0; i < 28; i++) {
      const sx = (rnd() - 0.5) * (width - 6);
      const sz = (rnd() - 0.5) * (depth - 6);
      const col = i % 3 === 0 ? pal.blood : pal.nightBlack;
      group.add(flat(0.6 + rnd() * 1.1, 0.02, 0.5 + rnd() * 1.0, col, sx, 0.018, sz));
    }
  }

  window.REGISTRY.maps.map1 = {
    id: 'map1',
    name: 'DEAD STREET',
    bossId: 'juggernaut',
    grid: GRID,
    sections: SECTIONS,
    propMap: {
      a: 'car',
      b: 'sandbag',
      c: 'barrier',
      d: 'gas_pump',
      e: 'barrel',
      f: 'crate',
      g: 'bus_shelter',
    },
    wallColor: P.concrete,
    wallTrimColor: P.rust,
    lampLightColor: P.muzzle,
    flickerLamps: false,
    floorOpts: {
      baseColor: P.asphaltDark,
      altColor: P.asphaltLight,
      pattern: 'asphalt',
      texSeed: 101,
    },
    lighting: {
      sunColor: P.map1Sun,
      sunIntensity: 1.15,
      ambientColor: 0x9aa6b0,
      ambientIntensity: 0.80,
      fogColor: P.map1Fog,
      bgColor: P.deepTeal,
    },
    particles: {
      type: 'ash',
      color: P.dust,
      count: 35,
    },
    decorate,
  };
}());
