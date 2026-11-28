// maps/map1-dead-street.js — Map 1: Dead Street (Crossroads -> Gas Station -> Bus Depot)
// Boss: Juggernaut (Round 5)
// Depends on: core/registry.js, core/map-builder.js, palette.js

(function () {
  'use strict';

  const P = window.PALETTE;

  // 36 cols x 24 rows (72 x 48 world units, 2 units per cell)
  // # = wall, . = floor, D = open gap in divider wall, P = player start, B = (unused marker; bosses spawn at map centre)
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

  function decorate(ctx) {
    const { group, width, depth, cellX, cellZ, flat, box, decal, grid, rnd, skyline, P: pal } = ctx;

    // ── Floor features (lit decals: props cast shadows onto them) ──
    for (let x = -width / 2 + 3; x < width / 2 - 3; x += 3.5) {
      group.add(decal(1.8, 0.25, pal.dust, x, -1.5, 0.016)); // dashed centre line
    }
    const cwX = cellX(9);
    for (let z = -6; z <= 6; z += 1.6) {
      group.add(decal(1.4, 0.7, pal.concrete, cwX, z, 0.017)); // crosswalk
    }
    group.add(decal(14, 16, pal.concrete, cellX(18), 0, 0.01)); // gas station forecourt
    group.add(decal(13.5, 0.2, pal.burntOrange, cellX(18), -8.1, 0.018)); // forecourt kerb stripe
    group.add(decal(13.5, 0.2, pal.burntOrange, cellX(18), 8.1, 0.018));

    // Oil & blood stains
    for (let i = 0; i < 28; i++) {
      const sx = (rnd() - 0.5) * (width - 6);
      const sz = (rnd() - 0.5) * (depth - 6);
      const col = i % 3 === 0 ? pal.blood : pal.nightBlack;
      group.add(flat(0.6 + rnd() * 1.1, 0.02, 0.5 + rnd() * 1.0, col, sx, 0.018, sz));
    }

    // ── Clutter on empty floor cells (visual only: no collision, no pathing impact) ──
    const free = [];
    for (let r = 2; r < grid.length - 2; r++) {
      for (let c = 1; c < grid[r].length - 1; c++) {
        if (grid[r][c] === '.') free.push([c, r]);
      }
    }
    function take() {
      if (!free.length) return null;
      const i = (rnd() * free.length) | 0;
      const cell = free.splice(i, 1)[0];
      return { x: cellX(cell[0]) + (rnd() - 0.5) * 0.8, z: cellZ(cell[1]) + (rnd() - 0.5) * 0.8 };
    }
    function spot(n, fn) {
      for (let i = 0; i < n; i++) { const p = take(); if (p) fn(p.x, p.z); }
    }

    // Tipped trash cans
    spot(9, function (x, z) {
      const g = new THREE.Group();
      g.add(box(0.8, 0.5, 0.5, pal.metal, 0, 0.25, 0), box(0.12, 0.45, 0.45, pal.nightBlack, 0.4, 0.25, 0, false));
      g.add(flat(0.25, 0.03, 0.2, pal.dirt, -0.7, 0.02, 0.2), flat(0.2, 0.03, 0.3, pal.concrete, -0.9, 0.02, -0.2));
      g.rotation.y = rnd() * 6.28;
      g.position.set(x, 0, z);
      group.add(g);
    });
    // Tire stacks
    spot(7, function (x, z) {
      group.add(box(0.7, 0.28, 0.7, pal.nightBlack, x, 0.14, z), box(0.7, 0.28, 0.7, pal.nightBlack, x + 0.05, 0.42, z));
    });
    // Fallen survivors (bodies)
    spot(8, function (x, z) {
      const g = new THREE.Group();
      g.add(
        box(0.55, 0.28, 0.35, [0x5a4a3a, 0x4a3a4f, 0x3a5a6a][(rnd() * 3) | 0], 0, 0.15, 0),
        box(0.28, 0.26, 0.28, pal.playerSkin, 0.42, 0.15, 0),
        box(0.4, 0.2, 0.22, 0x3a3f55, -0.46, 0.12, 0.05),
        flat(1.0, 0.02, 0.8, pal.blood, 0, 0.015, 0.05)
      );
      g.rotation.y = rnd() * 6.28;
      g.position.set(x, 0, z);
      group.add(g);
    });
    // Road signs on posts
    spot(5, function (x, z) {
      const g = new THREE.Group();
      g.add(box(0.12, 1.7, 0.12, pal.metal, 0, 0.85, 0), box(0.7, 0.7, 0.08, [pal.danger, pal.muzzle][(rnd() * 2) | 0], 0, 1.7, 0));
      g.rotation.y = rnd() * 6.28;
      g.position.set(x, 0, z);
      group.add(g);
    });
    // Rubble piles
    spot(8, function (x, z) {
      for (let i = 0; i < 4; i++) {
        const sz = 0.3 + rnd() * 0.4;
        group.add(box(sz, sz * 0.7, sz, [pal.concrete, pal.dirt, pal.asphaltLight][i % 3], x + (rnd() - 0.5) * 0.9, sz * 0.35, z + (rnd() - 0.5) * 0.9));
      }
    });
    // Pickup-style cones
    spot(6, function (x, z) {
      group.add(box(0.35, 0.55, 0.35, pal.burntOrange, x, 0.28, z), flat(0.37, 0.12, 0.37, pal.pickup, x, 0.3, z));
    });

    // ── Wall dressing: windows and graffiti on the north wall ──
    for (let c = 2; c < grid[0].length - 2; c += 3) {
      const wx = cellX(c);
      group.add(box(1.0, 0.8, 0.1, rnd() < 0.5 ? pal.nightBlack : pal.deepTeal, wx, 1.5, cellZ(0) + 1.02, false));
    }
    const gx = cellX(6), gz = cellZ(0) + 1.03;
    group.add(flat(1.8, 0.35, 0.05, pal.danger, gx, 0.7, gz), flat(1.2, 0.3, 0.05, pal.muzzle, gx + 0.2, 0.3, gz));

    // ── Skyline backdrop behind the walls ──
    skyline({ colors: [0x3a3f45, 0x4a4540, 0x35404a, 0x45403a], lit: pal.muzzle, off: pal.nightBlack, litChance: 0.18 });
  }

  window.REGISTRY.maps.map1 = {
    id: 'map1',
    name: 'DEAD STREET',
    bossId: 'juggernaut',
    grid: GRID,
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
