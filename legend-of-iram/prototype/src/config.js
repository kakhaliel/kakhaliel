// Shared constants for the prototype.
// Build number: added to every file path so browsers fetch fresh copies after
// an update instead of reusing old ones from their cache. tools/bump.sh raises it.
export const BUILD = 4;
export const asset = (name) => 'assets/' + name + '.webp?v=' + BUILD;

export const FONT = 'Cairo, "Segoe UI", Tahoma, sans-serif';

// Isometric map: N x N tiles, each tile is a 128 x 64 diamond.
export const MAP = { n: 34, tw: 128, th: 64 };
MAP.width = MAP.n * MAP.tw;
MAP.height = MAP.n * MAP.th;

// The minimap's painted texture: the map plus a dark margin, shrunk by s.
export const MINIMAP = { pad: 600, s: 0.16, view: 720 }; // view: world px from the hero to the rim

export const COLORS = {
  sand: 0xd9a865,
  sandDark: 0xc48e4c,
  sandLight: 0xe8bd7c,
  stone: 0xb9946a,
  stoneEdge: 0x8c6a47,
  hp: 0xd8393a,
  hpBack: 0x3a1614,
  xp: 0xf1b93b,
  teal: 0x3fd6c9,
  amber: 0xffb648,
  ink: 0x1b1410,
  cream: 0xf6e3bd,
  bronze: 0xb8873f, // the aged metal of the HUD frames
  gold: 0xe9c46a,
};

export const PLAYER = {
  speed: 165, // ground px per second (screen px when walking sideways)
  baseHp: 120,
  hpPerLevel: 22,
  dmgMin: 18,
  dmgMax: 26,
  critChance: 0.15,
  critMult: 1.8,
  attackRange: 105,
  attackCd: 0.45,
  spinRange: 150,
  spinCd: 5,
  dashDist: 190,
  dashCd: 3,
  slamRange: 175,
  slamCd: 8,
  shieldCd: 14,
  shieldTime: 5,
  shieldCut: 0.6, // share of damage the sun shield stops
  potionCd: 2,
  potionHeal: 0.5,
  // damage of each skill as a share of the weapon hit
  attackMult: 1,
  spinMult: 1.4,
  dashMult: 1.3,
  slamMult: 1.8,
  potions: 3,
};

// keyboard: key -> action (movement is on the arrow keys)
export const KEYMAP = { SPACE: 'attack', Q: 'spin', W: 'dash', E: 'slam', R: 'shield', F: 'potion' };
export const KEY_LABEL = { attack: 'Space', spin: 'Q', dash: 'W', slam: 'E', shield: 'R', potion: 'F' };

export const SCORPION = {
  count: 7,
  speed: 78,
  aggro: 300,
  leash: 650,
  reach: 92,
  windup: 0.5,
  recover: 0.9,
  respawn: 8,
};

// XP needed to go from `lvl` to `lvl + 1`.
export const xpNeed = (lvl) => Math.round(80 * Math.pow(lvl, 1.4));

// Map coordinates (a, b in tiles) <-> world pixels.
export const isoToWorld = (a, b) => ({
  x: (a - b) * (MAP.tw / 2) + MAP.width / 2,
  y: (a + b) * (MAP.th / 2),
});
export const worldToIso = (x, y) => {
  const u = (x - MAP.width / 2) / (MAP.tw / 2);
  const v = y / (MAP.th / 2);
  return { a: (u + v) / 2, b: (v - u) / 2 };
};

// Keep a point inside the playable diamond.
export function clampToMap(x, y, margin = 1) {
  const { a, b } = worldToIso(x, y);
  const lo = margin, hi = MAP.n - margin;
  const ca = Math.min(hi, Math.max(lo, a));
  const cb = Math.min(hi, Math.max(lo, b));
  if (ca === a && cb === b) return { x, y };
  return isoToWorld(ca, cb);
}

// Distance on the ground plane: vertical gaps count double, since the iso view squashes them.
export const groundDist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, (y2 - y1) * 2);

export const rand = (min, max) => min + Math.random() * (max - min);
export const randInt = (min, max) => Math.floor(rand(min, max + 1));
