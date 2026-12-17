// The map: ground tiles and the objects that stand on them.
// Ground: G grass, S plaza stone, P sand path, C café floor, A arcade floor.
const WORLD = (() => {
  const N = ISO.N;
  const rng = makeRng(7);
  const ground = [];
  const solid = [];
  for (let j = 0; j < N; j++) {
    ground.push(new Array(N).fill('G'));
    solid.push(new Array(N).fill(false));
  }
  const set = (i, j, t) => ISO.inside(i, j) && (ground[j][i] = t);

  // Round plaza around the fountain.
  const cx = 13, cy = 13;
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++)
      if (Math.hypot(i + 0.5 - cx, j + 0.5 - cy) < 6.3) set(i, j, 'S');

  // Paths out of the plaza, two tiles wide.
  for (let k = 0; k < N; k++) {
    for (const w of [12, 13]) {
      if (ground[w][k] === 'G') set(k, w, 'P');
      if (ground[k][w] === 'G') set(w, k, 'P');
    }
  }

  // Café corner and arcade corner.
  for (let j = 2; j <= 8; j++) for (let i = 2; i <= 9; i++) set(i, j, 'C');
  for (let j = 10; j <= 16; j++) for (let i = 21; i <= 24; i++) set(i, j, 'A');

  const objects = [];
  const add = (type, x, y, w = 1, d = 1, extra = {}) => {
    const o = { type, x, y, w, d, solid: true, ...extra };
    objects.push(o);
    if (o.solid) for (let j = y; j < y + d; j++) for (let i = x; i < x + w; i++) solid[j][i] = true;
    return o;
  };

  add('fountain', 12, 12, 2, 2);

  // Café: counter, tables with chairs.
  add('counter', 2, 2, 3, 1);
  add('coffee', 5, 2, 1, 1);
  for (const [tx, ty] of [[4, 5], [7, 5], [4, 7], [7, 7]]) {
    add('table', tx, ty);
    add('chair', tx - 1, ty, 1, 1, { face: 'r' });
    add('chair', tx + 1, ty, 1, 1, { face: 'l' });
  }
  add('plant', 9, 2); add('plant', 2, 8);

  // Plaza furniture.
  for (const [bx, by, face] of [[9, 9, 'a'], [17, 9, 'b'], [9, 17, 'b'], [17, 17, 'a']]) add('bench', bx, by, 1, 1, { face });
  for (const [lx, ly] of [[10, 11], [16, 11], [10, 15], [16, 15]]) add('lamp', lx, ly);
  add('board', 15, 8, 1, 1, { interact: 'quests' });
  add('stall', 9, 19, 2, 1, { interact: 'shop' });

  // Arcade gate: three tiles across, the tile in front of it is the trigger.
  add('gate', 24, 12, 1, 2, { interact: 'arcade' });
  add('cabinet', 22, 10); add('cabinet', 23, 10); add('cabinet', 22, 16); add('cabinet', 23, 16);

  // Flower beds that can be walked through.
  const flowers = [];
  for (let k = 0; k < 40; k++) {
    const i = Math.floor(rng() * N), j = Math.floor(rng() * N);
    if (ground[j][i] === 'G' && !solid[j][i]) flowers.push({ i, j, hue: [350, 45, 200, 15][k % 4], seed: rng() });
  }

  // Trees on the grass, kept away from paths so the map stays open.
  for (let k = 0; k < 140; k++) {
    const i = Math.floor(rng() * N), j = Math.floor(rng() * N);
    if (ground[j][i] !== 'G' || solid[j][i]) continue;
    let nearWay = false;
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++)
        if (ISO.inside(i + di, j + dj) && ground[j + dj][i + di] !== 'G') nearWay = true;
    const edge = i < 2 || j < 2 || i > N - 3 || j > N - 3;
    if (nearWay || (!edge && rng() < 0.55)) continue;
    add('tree', i, j, 1, 1, { size: 0.8 + rng() * 0.45, tone: rng() });
  }

  // Each ground tile gets a small fixed variation so it doesn't look flat.
  const shade = [];
  for (let j = 0; j < N; j++) {
    shade.push([]);
    for (let i = 0; i < N; i++) shade[j].push(rng());
  }

  const blocked = (i, j) => !ISO.inside(i, j) || solid[j][i];
  const walkable = () => {
    const out = [];
    for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) if (!solid[j][i]) out.push({ i, j });
    return out;
  };

  return { ground, solid, objects, flowers, shade, blocked, walkable, add, arcadeTile: { i: 23, j: 13 } };
})();
