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

  // Section ownership: 1 = Lobby, 2 = Ward Corridor, 3 = Courtyard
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

    // Quarantine warning stripe down the main corridor
    for (let x = -width / 2 + 4; x < width / 2 - 4; x += 2.2) {
      group.add(flat(1.2, 0.015, 0.18, pal.playerBandana, x, 0.014, 0));
    }

    // Courtyard dark dirt patch in Section 3
    group.add(flat(16, 0.012, 24, pal.dirt, cellX(30), 0.008, 0));

    // Scattered medical papers, blood & bio-sludge decals
    for (let i = 0; i < 32; i++) {
      const sx = (rnd() - 0.5) * (width - 6);
      const sz = (rnd() - 0.5) * (depth - 6);
      const r = rnd();
      const col = r < 0.35 ? pal.blood : r < 0.65 ? pal.acid : pal.pickup;
      const w = r < 0.65 ? 0.6 + rnd() * 0.9 : 0.35;
      const d = r < 0.65 ? 0.5 + rnd() * 0.9 : 0.45;
      group.add(flat(w, 0.02, d, col, sx, 0.018, sz));
    }
  }

  window.REGISTRY.maps.map2 = {
    id: 'map2',
    name: 'QUARANTINE HOSPITAL',
    bossId: 'spore_matron',
    grid: GRID,
    sections: SECTIONS,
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
