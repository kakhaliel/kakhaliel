// Isometric math, random numbers and path finding.
// One tile is 128×64 world pixels (2:1), the size the art spec uses.
const ISO = {
  TW: 128,
  TH: 64,
  N: 26, // the map is N×N tiles

  // Tile coordinates (floats; a tile's centre is i+0.5, j+0.5) to world pixels.
  toScreen(x, y) {
    return { x: (x - y) * this.TW / 2, y: (x + y) * this.TH / 2 };
  },

  // World pixels back to tile coordinates.
  toTile(sx, sy) {
    const a = sx / (this.TW / 2), b = sy / (this.TH / 2);
    return { x: (a + b) / 2, y: (b - a) / 2 };
  },

  inside(i, j) {
    return i >= 0 && j >= 0 && i < this.N && j < this.N;
  },
};

// Small seeded random generator, so the map is the same on every load.
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A* on the tile grid, 8 directions, no cutting across blocked corners.
// blocked(i, j) says whether a tile can be walked on. Returns tiles after the start.
function findPath(start, goal, blocked) {
  const N = ISO.N;
  const key = (i, j) => j * N + i;
  if (!ISO.inside(goal.i, goal.j) || blocked(goal.i, goal.j)) return null;
  const open = [{ i: start.i, j: start.j, g: 0, f: 0 }];
  const came = new Map();
  const cost = new Map([[key(start.i, start.j), 0]]);
  const h = (i, j) => {
    const dx = Math.abs(i - goal.i), dy = Math.abs(j - goal.j);
    return Math.max(dx, dy) + 0.414 * Math.min(dx, dy);
  };
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  let guard = 0;
  while (open.length && guard++ < 5000) {
    let best = 0;
    for (let k = 1; k < open.length; k++) if (open[k].f < open[best].f) best = k;
    const cur = open.splice(best, 1)[0];
    if (cur.i === goal.i && cur.j === goal.j) {
      const path = [];
      let k = key(cur.i, cur.j);
      while (k !== key(start.i, start.j)) {
        path.unshift({ i: k % N, j: Math.floor(k / N) });
        k = came.get(k);
      }
      return path;
    }
    for (const [dx, dy] of dirs) {
      const ni = cur.i + dx, nj = cur.j + dy;
      if (!ISO.inside(ni, nj) || blocked(ni, nj)) continue;
      if (dx && dy && (blocked(cur.i + dx, cur.j) || blocked(cur.i, cur.j + dy))) continue;
      const g = cur.g + (dx && dy ? 1.414 : 1);
      const nk = key(ni, nj);
      if (cost.has(nk) && cost.get(nk) <= g) continue;
      cost.set(nk, g);
      came.set(nk, key(cur.i, cur.j));
      open.push({ i: ni, j: nj, g, f: g + h(ni, nj) });
    }
  }
  return null;
}
