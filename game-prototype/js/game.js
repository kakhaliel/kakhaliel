{
  const cv = document.getElementById('game');
  const ctx = cv.getContext('2d');
  const $ = (id) => document.getElementById(id);
  const { TW, TH, N } = ISO;
  const VOICE_R = 4; // voice range, in tiles
  const SPEED = 2.4; // tiles a second: a relaxed walk for a full-size adult

  // ---------- Catalogue ----------
  const SHOP = [
    { id: 'shirt-coral', kind: 'shirt', name: 'تيشيرت أبيض', color: '#e6e1d8', price: 0 },
    { id: 'shirt-teal', kind: 'shirt', name: 'تيشيرت أوفر سايز', color: '#1f6f78', price: 20 },
    { id: 'shirt-sun', kind: 'shirt', name: 'هودي رملي', color: '#c9b08a', price: 20 },
    { id: 'shirt-ink', kind: 'shirt', name: 'جاكيت بومبر', color: '#25272d', price: 50 },
    { id: 'cap', kind: 'hat', name: 'كاب', price: 30 },
    { id: 'flower', kind: 'hat', name: 'بيني', price: 40 },
    { id: 'phones', kind: 'hat', name: 'سماعات', price: 60 },
    { id: 'crown', kind: 'hat', name: 'نضارة شمس', price: 120 },
  ];
  const QUESTS = [
    { id: 'coins', title: 'اجمع 5 عملات من الأرض', goal: 5, reward: 20 },
    { id: 'hello', title: 'قول مرحبا في الشات', goal: 1, reward: 10 },
    { id: 'talk', title: 'اتكلم مع 3 لاعبين قريبين منك', goal: 3, reward: 25 },
    { id: 'dance', title: 'ارقص في الميدان', goal: 1, reward: 15 },
    { id: 'arcade', title: 'زور صالة الألعاب', goal: 1, reward: 10 },
  ];

  // ---------- Saved state ----------
  const fresh = () => ({
    x: 13.5, y: 16.5, coins: 15,
    owned: ['shirt-coral'], shirt: 'shirt-coral', hat: null,
    q: { coins: 0, hello: 0, talk: [], dance: 0, arcade: 0 }, claimed: [],
  });
  let S = fresh();

  // ---------- Characters ----------
  const SKINS = ['#e3bfa0', '#c99a78', '#a8774f', '#7d5538', '#d9ae8c'];
  const HAIRS = ['#2b2018', '#5a3825', '#1c1c24', '#b5652f', '#e0b45a'];
  const makeChar = (name, x, y, look, seed) => ({
    name, x, y, look, seed, path: [], phase: 0, dist: 0, front: true, right: true,
    emote: null, bubble: null, idle: 1 + seed * 3, nextLine: 4 + seed * 10,
  });
  const player = makeChar('انت', S.x, S.y, { skin: SKINS[1], hair: HAIRS[2], shirt: '#e6e1d8', pants: '#2f3a4a' }, 0.5);
  player.isPlayer = true;

  const rng = makeRng(42);
  const BOT_NAMES = ['سارة', 'عمر', 'ليلى', 'يوسف', 'نور', 'كريم'];
  const SHIRTS = ['#1f6f78', '#c9b08a', '#6b7f4a', '#25272d', '#8a5a44', '#4a5568'];
  const HATS = [null, 'cap', 'flower', null, 'phones', 'crown'];
  const bots = BOT_NAMES.map((name, k) => {
    const spots = [[11, 15], [15, 11], [6, 6], [20, 14], [10, 13], [16, 16]];
    return makeChar(name, spots[k][0] + 0.5, spots[k][1] + 0.5, {
      skin: SKINS[k % SKINS.length], hair: HAIRS[(k + 2) % HAIRS.length],
      shirt: SHIRTS[k], pants: ['#2f3a4a', '#3b3b3b', '#5b5446'][k % 3], hat: HATS[k], long: k % 2 === 0,
    }, rng());
  });
  const chars = [player, ...bots];

  const LINES = [
    'حد عايز يلعب سباق المتاهة؟', 'القهوة هنا تحفة', 'مين جاب التاج ده؟ شكله جامد',
    'أنا لسه جديد هنا', 'يلا نرقص جنب النافورة', 'المهام النهاردة سهلة',
    'فيه لبس جديد في المحل', 'حد فاضي يلعب ارسم وخمّن؟',
  ];
  const REPLIES = [
    'أهلاً! نورت الميدان', 'مرحبا، انت جديد هنا؟', 'هههه ماشي', 'تعالى نلعب سوا',
    'حلو اللبس ده', 'تمام الحمد لله، وانت؟', 'أيوه سامعك',
  ];

  // ---------- Coins and effects ----------
  let coins = [];
  const floats = []; // "+1" texts
  const tileFree = (i, j) => !WORLD.blocked(i, j) && !coins.some((c) => c.i === i && c.j === j);
  function spawnCoin() {
    const all = WORLD.walkable();
    for (let k = 0; k < 30; k++) {
      const t = all[Math.floor(Math.random() * all.length)];
      if (tileFree(t.i, t.j) && Math.hypot(t.i - player.x, t.j - player.y) > 2) { coins.push(t); return; }
    }
  }
  for (let k = 0; k < 7; k++) spawnCoin();

  // ---------- Camera ----------
  const cam = { x: 0, y: 0, zoom: innerWidth < 700 ? 0.42 : 0.6 };
  let W = 0, H = 0, dpr = 1;
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr;
  }
  addEventListener('resize', resize);
  const toView = (wx, wy) => ({ x: (wx - cam.x) * cam.zoom + W / 2, y: (wy - cam.y) * cam.zoom + H / 2 });
  const fromView = (vx, vy) => ({ x: (vx - W / 2) / cam.zoom + cam.x, y: (vy - H / 2) / cam.zoom + cam.y });

  // ---------- UI helpers ----------
  let toastTimer;
  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('on'), 2600);
  }
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function addLog(who, text, kind = '') {
    const row = document.createElement('p');
    row.className = kind;
    const b = document.createElement('b');
    b.textContent = who + ': ';
    row.append(b, document.createTextNode(text));
    const log = $('log');
    log.append(row);
    while (log.children.length > 30) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
  }

  function say(ch, text) {
    ch.bubble = { text, at: now };
    addLog(ch.name, text, ch.isPlayer ? 'me' : '');
  }

  const questProgress = (q) => (q.id === 'talk' ? S.q.talk.length : S.q[q.id]);
  function refreshHud() {
    $('coins').textContent = S.coins;
    const ready = QUESTS.filter((q) => !S.claimed.includes(q.id) && questProgress(q) >= q.goal).length;
    $('qbadge').textContent = ready;
    $('qbadge').hidden = !ready;
    save();
  }

  function renderQuests() {
    $('qlist').innerHTML = QUESTS.map((q) => {
      const p = Math.min(questProgress(q), q.goal), done = S.claimed.includes(q.id);
      const btn = done ? '<span class="done">اتاخدت</span>'
        : p >= q.goal ? `<button data-claim="${q.id}">خد ${q.reward}</button>`
        : `<span class="rew">+${q.reward}</span>`;
      return `<li class="${done ? 'is-done' : ''}"><div><strong>${esc(q.title)}</strong>
        <div class="bar"><i style="width:${(p / q.goal) * 100}%"></i></div><small>${p} من ${q.goal}</small></div>${btn}</li>`;
    }).join('');
  }

  function renderShop() {
    $('slist').innerHTML = SHOP.map((it) => {
      const owned = S.owned.includes(it.id);
      const worn = S.shirt === it.id || S.hat === it.id;
      const swatch = it.kind === 'shirt' ? `<span class="sw" style="background:${it.color}"></span>` : `<canvas class="sw" data-hat="${it.id}" width="88" height="88"></canvas>`;
      const btn = worn && it.kind === 'hat' ? `<button data-off="${it.id}" class="ghost">اقلعه</button>`
        : worn ? '<span class="done">لابسه</span>'
        : owned ? `<button data-wear="${it.id}">البس</button>`
        : `<button data-buy="${it.id}" ${S.coins < it.price ? 'disabled' : ''}>${it.price}</button>`;
      return `<li>${swatch}<strong>${esc(it.name)}</strong>${btn}</li>`;
    }).join('');
    // Draw a small preview of each hat on a head.
    document.querySelectorAll('canvas[data-hat]').forEach((c) => hatPreview(c.getContext('2d'), c.dataset.hat));
  }
  function hatPreview(g, kind) {
    const fake = { x: 0, y: 0, look: { skin: '#c99a78', hair: '#1c1c24', shirt: '#e6e1d8', pants: '#2f3a4a', hat: kind }, path: [], phase: 0, front: true, right: true, seed: 0 };
    g.translate(44, 196);
    g.scale(1.15, 1.15);
    ART.character(g, fake, 0);
  }

  function applyOutfit() {
    player.look.shirt = SHOP.find((s) => s.id === S.shirt).color;
    player.look.hat = S.hat;
    wearArt();
  }

  // ---------- Panels ----------
  let openPanel = null;
  function showPanel(id) {
    closePanel();
    if (id === 'quests') renderQuests();
    if (id === 'shop') renderShop();
    $('p-' + id).hidden = false;
    openPanel = id;
  }
  function closePanel() {
    if (openPanel) $('p-' + openPanel).hidden = true;
    openPanel = null;
  }
  document.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => showPanel(b.dataset.open)));
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closePanel));

  $('qlist').addEventListener('click', (e) => {
    const id = e.target.dataset.claim;
    if (!id) return;
    const q = QUESTS.find((x) => x.id === id);
    S.claimed.push(id);
    S.coins += q.reward;
    floats.push({ x: player.x, y: player.y, text: '+' + q.reward, at: now });
    toast(`خلصت المهمة وكسبت ${q.reward} عملة`);
    refreshHud(); renderQuests();
  });
  $('slist').addEventListener('click', (e) => {
    const d = e.target.dataset;
    const it = SHOP.find((s) => s.id === (d.buy || d.wear || d.off));
    if (!it) return;
    if (d.buy) {
      if (S.coins < it.price) return;
      S.coins -= it.price;
      S.owned.push(it.id);
      toast(`اشتريت ${it.name}`);
    }
    if (d.buy || d.wear) { if (it.kind === 'shirt') S.shirt = it.id; else S.hat = it.id; }
    if (d.off) S.hat = null;
    applyOutfit(); refreshHud(); renderShop();
  });

  // ---------- Developer tools (hidden from players) ----------
  // Only the game's maker uses this, to try new art in place. Open it with #dev or Ctrl+Shift+D.
  function setDev(on) {
    $('b-dev').hidden = !on;
    if (!on && openPanel === 'art') closePanel();
  }
  setDev(location.hash === '#dev');
  addEventListener('hashchange', () => setDev(location.hash === '#dev'));
  addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'd') { e.preventDefault(); setDev($('b-dev').hidden); }
  });

  // ---------- Your own images ----------
  let placing = null;
  // Load an image and cut away empty transparent margins, so size and anchor come from the art itself.
  const trim = (im) => {
    const c = document.createElement('canvas');
    c.width = im.naturalWidth; c.height = im.naturalHeight;
    const g = c.getContext('2d');
    g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y++)
      for (let x = 0; x < c.width; x++)
        if (d[(y * c.width + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return Promise.resolve(im);
    const out = document.createElement('canvas');
    out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
    out.getContext('2d').drawImage(c, -x0, -y0);
    return new Promise((res) => { const t = new Image(); t.onload = () => res(t); t.src = out.toDataURL(); });
  };
  const loadImg = (file) => new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(trim(im));
    im.onerror = rej;
    im.src = typeof file === 'string' ? file : URL.createObjectURL(file);
  });
  // A walk sheet: 8 equal frames in one row (8:1). Every frame is cut with the same box,
  // so the feet stay on one line and the character doesn't jitter.
  const loadSheet = (file, n = 8) => new Promise((res, rej) => {
    const im = new Image();
    im.onerror = rej;
    im.onload = () => {
      const fw = Math.floor(im.naturalWidth / n), fh = im.naturalHeight;
      const c = document.createElement('canvas');
      c.width = fw * n; c.height = fh;
      const g = c.getContext('2d');
      g.drawImage(im, 0, 0);
      const d = g.getImageData(0, 0, c.width, fh).data;
      let x0 = fw, y0 = fh, x1 = -1, y1 = -1;
      for (let y = 0; y < fh; y++)
        for (let x = 0; x < c.width; x++)
          if (d[(y * c.width + x) * 4 + 3] > 10) {
            const lx = x % fw;
            if (lx < x0) x0 = lx; if (lx > x1) x1 = lx; if (y < y0) y0 = y; if (y > y1) y1 = y;
          }
      if (x1 < 0) { rej(new Error('empty sheet')); return; }
      const frames = [];
      for (let k = 0; k < n; k++) {
        const f = document.createElement('canvas');
        f.width = x1 - x0 + 1; f.height = y1 - y0 + 1;
        f.getContext('2d').drawImage(c, -(k * fw + x0), -y0);
        frames.push(f);
      }
      res(frames);
    };
    im.src = typeof file === 'string' ? file : URL.createObjectURL(file);
  });

  // The main character's art, per outfit: front, back, then walk sheets if they exist.
  // An outfit with no pictures of its own wears the base ones.
  const OUTFIT_FILES = {
    base: ['char_base_front', 'char_base_back', 'char_base_walk_front', 'char_base_walk_back'],
    'shirt-ink': ['outfit_bomber_front', 'outfit_bomber_back'],
  };
  const outfitArt = {};
  for (const [id, [front, back, walkFront, walkBack]] of Object.entries(OUTFIT_FILES)) {
    const a = {};
    const sheet = (name, key) => name ? loadSheet(`assets/${name}.png`).then((x) => { a[key] = x; }).catch(() => {}) : null;
    Promise.all([
      loadImg(`assets/${front}.png`).then((x) => { a.front = x; }),
      loadImg(`assets/${back}.png`).then((x) => { a.back = x; }),
      sheet(walkFront, 'walkFront'), sheet(walkBack, 'walkBack'),
    ]).then(() => { outfitArt[id] = a; wearArt(); }).catch(() => {});
  }
  function wearArt() {
    const a = outfitArt[S.shirt] || outfitArt.base;
    if (!a) return;
    player.sprite = a.front; player.spriteBack = a.back;
    player.walkFront = a.walkFront; player.walkBack = a.walkBack;
    player.art = [a.front, a.back];
  }
  $('f-item').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    placing = await loadImg(f);
    e.target.value = '';
    closePanel();
    toast('دوس على أي بلاطة فاضية عشان تحط القطعة');
  });
  $('f-char').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    player.sprite = await loadImg(f);
    e.target.value = '';
    closePanel();
    toast('الشخصية اتغيرت، جرب تمشي بيها');
  });
  $('f-char-back').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    player.spriteBack = await loadImg(f);
    e.target.value = '';
    closePanel();
    toast('صورة الضهر اتحطت، امشي لفوق عشان تشوفها');
  });
  for (const [id, key, msg] of [['f-walk-front', 'walkFront', 'حركة المشي من قدام اتحطت'], ['f-walk-back', 'walkBack', 'حركة المشي من ضهرها اتحطت']]) {
    $(id).addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try { player[key] = await loadSheet(f); toast(msg + '، امشي وشوفها'); }
      catch (err) { toast('الصورة دي مش Sheet سليم'); }
      e.target.value = '';
      closePanel();
    });
  }
  $('b-reset-char').addEventListener('click', () => { [player.sprite, player.spriteBack] = player.art || [null, null]; toast('رجعت الشخصية الأصلية'); });

  // ---------- Movement ----------
  const tileOf = (c) => ({ i: Math.floor(c.x), j: Math.floor(c.y) });
  function walkTo(c, goal) {
    const start = tileOf(c);
    const path = findPath(start, goal, WORLD.blocked);
    if (!path) return false;
    // Keep moving to the current target tile centre first, so turns stay smooth.
    c.path = path;
    return true;
  }

  function step(c, dt) {
    if (!c.path.length) { c.moving = false; return; }
    const n = c.path[0];
    const tx = n.i + 0.5, ty = n.j + 0.5;
    const dx = tx - c.x, dy = ty - c.y;
    const d = Math.hypot(dx, dy);
    const sdx = dx - dy, sdy = dx + dy; // direction on screen
    if (Math.abs(sdx) > 0.01) c.right = sdx > 0;
    if (Math.abs(sdy) > 0.01) c.front = sdy > 0;
    const mv = SPEED * dt;
    c.moving = true;
    c.phase += dt * 11;
    c.dist += Math.min(d, mv);
    if (d <= mv) { c.x = tx; c.y = ty; c.path.shift(); }
    else { c.x += (dx / d) * mv; c.y += (dy / d) * mv; }
  }

  // ---------- Input ----------
  let hover = null, target = null, pending = null;
  const objAt = new Map();
  for (const o of WORLD.objects) for (let j = o.y; j < o.y + o.d; j++) for (let i = o.x; i < o.x + o.w; i++) objAt.set(j * N + i, o);

  function pickTile(e) {
    const r = cv.getBoundingClientRect();
    const w = fromView(e.clientX - r.left, e.clientY - r.top);
    const t = ISO.toTile(w.x, w.y);
    return { i: Math.floor(t.x), j: Math.floor(t.y) };
  }

  function nearestFreeAround(o) {
    let best = null, bd = 1e9;
    for (let j = o.y - 1; j <= o.y + o.d; j++)
      for (let i = o.x - 1; i <= o.x + o.w; i++) {
        if (WORLD.blocked(i, j)) continue;
        const d = Math.hypot(i + 0.5 - player.x, j + 0.5 - player.y);
        if (d < bd) { bd = d; best = { i, j }; }
      }
    return best;
  }

  cv.addEventListener('pointermove', (e) => { hover = pickTile(e); });
  cv.addEventListener('pointerleave', () => { hover = null; });
  cv.addEventListener('pointerdown', (e) => {
    $('msg').blur();
    const t = pickTile(e);
    if (!ISO.inside(t.i, t.j)) return;
    if (placing) {
      if (WORLD.blocked(t.i, t.j) || chars.some((c) => tileOf(c).i === t.i && tileOf(c).j === t.j)) { toast('البلاطة دي مش فاضية'); return; }
      const o = WORLD.add('img', t.i, t.j, 1, 1, { image: placing, scale: +$('f-scale').value });
      objAt.set(t.j * N + t.i, o);
      coins = coins.filter((c) => !(c.i === t.i && c.j === t.j));
      placing = null;
      toast('اتحطت. اللاعبين هيلفوا حواليها');
      return;
    }
    const o = objAt.get(t.j * N + t.i);
    pending = null;
    if (o && o.interact) {
      const goal = o.interact === 'arcade' ? WORLD.arcadeTile : nearestFreeAround(o);
      if (goal && walkTo(player, goal)) { pending = o; target = goal; }
      return;
    }
    if (walkTo(player, t)) target = t;
  });
  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1);
  }, { passive: false });
  const zoomBy = (f) => { cam.zoom = Math.min(1.4, Math.max(0.3, cam.zoom * f)); };
  $('z-in').addEventListener('click', () => zoomBy(1.2));
  $('z-out').addEventListener('click', () => zoomBy(1 / 1.2));

  // ---------- Chat and emotes ----------
  const near = () => bots.filter((b) => Math.hypot(b.x - player.x, b.y - player.y) <= VOICE_R);
  $('chat').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $('msg').value.trim().slice(0, 120);
    if (!text) return;
    $('msg').value = '';
    say(player, text);
    if (/مرحب|اهل|أهل|سلام|هاي|ازيك|إزيك|hi|hello|hey/i.test(text)) S.q.hello = 1;
    const list = near();
    list.forEach((b, k) => {
      setTimeout(() => {
        say(b, REPLIES[Math.floor(Math.random() * REPLIES.length)]);
        if (!S.q.talk.includes(b.name)) S.q.talk.push(b.name);
        refreshHud();
      }, 900 + k * 900 + Math.random() * 600);
    });
    if (!list.length) toast('مفيش حد قريب يسمعك، قرّب من حد');
    refreshHud();
  });

  function emote(type) {
    player.emote = { type, at: now, len: type === 'wave' ? 1.6 : type === 'dance' ? 3 : 1.1 };
    if (type === 'dance') {
      const t = tileOf(player);
      if (WORLD.ground[t.j][t.i] === 'S') { S.q.dance = 1; refreshHud(); }
      else toast('الرقص في الميدان بيحسب في المهمة');
    }
  }
  document.querySelectorAll('[data-emote]').forEach((b) => b.addEventListener('click', () => emote(b.dataset.emote)));

  addEventListener('keydown', (e) => {
    const typing = document.activeElement === $('msg');
    if (e.key === 'Escape') { closePanel(); placing = null; $('msg').blur(); return; }
    if (typing) return;
    if (e.key === 'Enter') { e.preventDefault(); $('msg').focus(); }
    if (e.key === '1') emote('wave');
    if (e.key === '2') emote('dance');
    if (e.key === '3') emote('jump');
  });

  // ---------- Bots ----------
  const spots = WORLD.walkable();
  function thinkBot(b, dt) {
    if (b.path.length) return;
    b.idle -= dt;
    b.nextLine -= dt;
    if (b.nextLine <= 0) {
      b.nextLine = 9 + Math.random() * 14;
      if (Math.random() < 0.7) say(b, LINES[Math.floor(Math.random() * LINES.length)]);
      else b.emote = { type: Math.random() < 0.5 ? 'dance' : 'wave', at: now, len: 2.5 };
    }
    if (b.idle <= 0) {
      b.idle = 2 + Math.random() * 5;
      for (let k = 0; k < 10; k++) {
        const s = spots[Math.floor(Math.random() * spots.length)];
        if (Math.hypot(s.i - b.x, s.j - b.y) < 9 && walkTo(b, s)) break;
      }
    }
  }

  // ---------- Loop ----------
  let now = 0, last = performance.now(), ground = null, lastTile = '';
  function update(dt) {
    for (const c of chars) step(c, dt);
    for (const b of bots) thinkBot(b, dt);

    const t = tileOf(player);
    const key = t.i + ',' + t.j;
    const ci = coins.findIndex((c) => c.i === t.i && c.j === t.j);
    if (ci >= 0) {
      coins.splice(ci, 1);
      S.coins++;
      S.q.coins++;
      floats.push({ x: player.x, y: player.y, text: '+1', at: now });
      setTimeout(spawnCoin, 4000);
      refreshHud();
    }
    if (key !== lastTile) {
      lastTile = key;
      if (t.i === WORLD.arcadeTile.i && t.j === WORLD.arcadeTile.j) {
        S.q.arcade = 1; refreshHud(); showPanel('arcade'); pending = null;
      }
    }
    if (!player.path.length) {
      target = null;
      if (pending) {
        showPanel(pending.interact);
        pending = null;
      }
    }

    const p = ISO.toScreen(player.x, player.y);
    const k = Math.min(1, dt * 5);
    cam.x += (p.x - cam.x) * k;
    cam.y += (p.y - 60 - cam.y) * k;
    S.x = player.x; S.y = player.y;

    const n = near().length;
    $('nearN').textContent = n;
  }

  function diamond(i, j, fill, stroke) {
    const pts = [ISO.toScreen(i, j), ISO.toScreen(i + 1, j), ISO.toScreen(i + 1, j + 1), ISO.toScreen(i, j + 1)];
    ctx.beginPath();
    pts.forEach((q, k) => (k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 3; ctx.stroke(); }
  }

  function wrap(text, max) {
    const words = text.split(/\s+/), lines = [];
    let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (ctx.measureText(t).width > max && cur) { lines.push(cur); cur = w; } else cur = t;
    }
    if (cur) lines.push(cur);
    return lines.slice(0, 3);
  }

  function render() {
    if (!ground) ground = ART.groundCanvas();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const z = cam.zoom * dpr;
    ctx.setTransform(z, 0, 0, z, dpr * (W / 2 - cam.x * cam.zoom), dpr * (H / 2 - cam.y * cam.zoom));
    ctx.drawImage(ground, -N * TW / 2, 0);

    // Voice range ring around the player.
    const pc = ISO.toScreen(player.x, player.y);
    ctx.setLineDash([10, 10]);
    ctx.strokeStyle = 'rgba(255,255,255,.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(pc.x, pc.y, VOICE_R * TW / 2 * Math.SQRT2, VOICE_R * TH / 2 * Math.SQRT2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (hover && ISO.inside(hover.i, hover.j)) {
      const bad = WORLD.blocked(hover.i, hover.j) && !(objAt.get(hover.j * N + hover.i) || {}).interact;
      diamond(hover.i, hover.j, placing ? 'rgba(255,209,102,.35)' : 'rgba(255,255,255,.18)', bad ? 'rgba(210,79,63,.8)' : 'rgba(255,255,255,.85)');
    }
    if (target) diamond(target.i, target.j, null, `rgba(255,122,102,${0.5 + Math.sin(now * 6) * 0.3})`);

    // Everything that stands up, sorted back to front.
    const list = [];
    for (const o of WORLD.objects) list.push({ d: o.x + o.y + o.w + o.d - 1, f: () => ART.draw[o.type](ctx, o, now) });
    for (const c of coins) list.push({ d: c.i + c.j + 1, f: () => ART.coin(ctx, c, now) });
    for (const c of chars) list.push({ d: c.x + c.y + 0.01, f: () => ART.character(ctx, c, now) });
    list.sort((a, b) => a.d - b.d);
    for (const it of list) it.f();

    // Text drawn at screen size, so it stays sharp at any zoom.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const inRange = new Set(near());

    for (const o of WORLD.objects) {
      if (!o.interact) continue;
      const label = { quests: 'المهام', shop: 'المحل', arcade: 'الألعاب' }[o.interact];
      const s = ISO.toScreen(o.x + o.w / 2, o.y + o.d / 2);
      const v = toView(s.x, s.y - (o.interact === 'arcade' ? 300 : 225) + Math.sin(now * 3) * 6);
      ctx.font = '700 14px "Baloo Bhaijaan 2", system-ui, sans-serif';
      const w = ctx.measureText(label).width + 22;
      ctx.fillStyle = '#c8553d';
      ctx.beginPath(); ctx.roundRect(v.x - w / 2, v.y - 14, w, 28, 14); ctx.fill();
      ctx.beginPath(); ctx.moveTo(v.x - 6, v.y + 13); ctx.lineTo(v.x + 6, v.y + 13); ctx.lineTo(v.x, v.y + 20); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(label, v.x, v.y + 1);
    }

    for (const c of chars) {
      const s = ISO.toScreen(c.x, c.y);
      const head = toView(s.x, s.y - 165);
      ctx.font = '600 13px "Baloo Bhaijaan 2", system-ui, sans-serif';
      const w = ctx.measureText(c.name).width + 16;
      ctx.fillStyle = c.isPlayer ? '#c8553d' : 'rgba(25,30,40,.62)';
      ctx.beginPath(); ctx.roundRect(head.x - w / 2, head.y - 10, w, 20, 10); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(c.name, head.x, head.y + 1);
      const talking = c.bubble && now - c.bubble.at < 5;
      if (inRange.has(c) && talking) {
        // Little sound waves: this player is in your voice range.
        ctx.strokeStyle = '#4ecdc4'; ctx.lineWidth = 2;
        for (let k = 1; k <= 2; k++) {
          ctx.globalAlpha = 0.5 + Math.sin(now * 10 + k) * 0.4;
          ctx.beginPath(); ctx.arc(head.x - w / 2 - 4, head.y, 4 + k * 4, Math.PI * 0.7, Math.PI * 1.3); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      if (talking) {
        const age = now - c.bubble.at;
        ctx.globalAlpha = Math.min(1, (5 - age) * 2);
        ctx.font = '500 14px "Baloo Bhaijaan 2", system-ui, sans-serif';
        const lines = wrap(c.bubble.text, 200);
        const bw = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 24;
        const bh = lines.length * 20 + 14;
        const by = head.y - 18 - bh;
        ctx.fillStyle = '#fffaf2';
        ctx.beginPath(); ctx.roundRect(head.x - bw / 2, by, bw, bh, 12); ctx.fill();
        ctx.beginPath(); ctx.moveTo(head.x - 7, by + bh - 1); ctx.lineTo(head.x + 7, by + bh - 1); ctx.lineTo(head.x, by + bh + 8); ctx.fill();
        ctx.fillStyle = '#2b2d42';
        lines.forEach((l, k) => ctx.fillText(l, head.x, by + 17 + k * 20));
        ctx.globalAlpha = 1;
      }
    }

    for (let k = floats.length - 1; k >= 0; k--) {
      const f = floats[k], age = now - f.at;
      if (age > 1.2) { floats.splice(k, 1); continue; }
      const s = ISO.toScreen(f.x, f.y);
      const v = toView(s.x, s.y - 120);
      ctx.globalAlpha = 1 - age / 1.2;
      ctx.font = '800 20px "Baloo Bhaijaan 2", system-ui, sans-serif';
      ctx.fillStyle = '#ffc93c';
      ctx.strokeStyle = '#7a4a00'; ctx.lineWidth = 4;
      ctx.strokeText(f.text, v.x, v.y - age * 50);
      ctx.fillText(f.text, v.x, v.y - age * 50);
      ctx.globalAlpha = 1;
    }
  }

  function frame(ts) {
    const dt = Math.min(0.05, (ts - last) / 1000);
    last = ts;
    now += dt;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  // ---------- Saving (kept across page updates) ----------
  function save() {
    try { localStorage.setItem('midan-save', JSON.stringify(S)); } catch (e) { /* storage off */ }
  }
  window.claude?.hot?.snapshot?.(() => S);

  function start(data) {
    let saved = data && data.q ? data : null;
    if (!saved) { try { saved = JSON.parse(localStorage.getItem('midan-save') || 'null'); } catch (e) { saved = null; } }
    if (saved && saved.q) {
      S = { ...fresh(), ...saved, q: { ...fresh().q, ...saved.q } };
      const t = { i: Math.floor(S.x), j: Math.floor(S.y) };
      if (!WORLD.blocked(t.i, t.j)) { player.x = S.x; player.y = S.y; }
    }
    applyOutfit();
    resize();
    const p = ISO.toScreen(player.x, player.y);
    cam.x = p.x; cam.y = p.y - 60;
    refreshHud();
    addLog('الميدان', 'أهلاً بيك! دوس على الأرض عشان تمشي، وEnter عشان تكتب.', 'sys');
    requestAnimationFrame((ts) => { last = ts; requestAnimationFrame(frame); });
  }
  window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
