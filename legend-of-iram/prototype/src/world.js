// The playable area: "Anbara outskirts" with sand, a caravan road, palms, rocks and scorpions.
import { MAP, MINIMAP, COLORS, SCORPION, isoToWorld, worldToIso, groundDist, rand } from './config.js';
import { Player } from './player.js';
import { Scorpion } from './scorpion.js';

export class WorldScene extends Phaser.Scene {
  constructor() { super('world'); }

  init(data) { this.saveData = data.save || {}; }

  create() {
    this.input.addPointer(3);
    this.solids = [];
    this.makeShadowTexture();
    this.drawGround();
    this.placeProps();
    this.buildMinimap();

    const start = isoToWorld(MAP.n / 2, MAP.n / 2);
    this.player = new Player(this, start.x, start.y + 40, this.saveData);
    this.enemies = [];
    for (let i = 0; i < SCORPION.count; i++) {
      const p = this.randomSpawnPoint();
      this.enemies.push(new Scorpion(this, p.x, p.y));
    }

    const cam = this.cameras.main;
    cam.setBackgroundColor('#1b1410');
    this.camTarget = { x: this.player.x, y: this.player.y - 60 };
    cam.startFollow(this.camTarget, true, 0.12, 0.12);
    this.fitZoom();
    this.addLighting();
    this.scale.on('resize', this.fitZoom, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.fitZoom, this));

    // Keyboard for computers
    this.keys = this.input.keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE,J,K,L,H,U,I');
    this.keys.SPACE.on('down', () => this.action('attack'));
    this.keys.J.on('down', () => this.action('attack'));
    this.keys.K.on('down', () => this.action('spin'));
    this.keys.L.on('down', () => this.action('dash'));
    this.keys.U.on('down', () => this.action('slam'));
    this.keys.I.on('down', () => this.action('shield'));
    this.keys.H.on('down', () => this.action('potion'));
    this.attackHeld = false;

    this.scene.launch('hud', { world: this });
    this.saveTimer = 0;
  }

  fitZoom() {
    const { width, height } = this.scale;
    this.cameras.main.setZoom(Phaser.Math.Clamp(Math.min(width, height) / 520, 0.62, 1.3));
    // on a short landscape screen the HUD fills the top, so the hero is drawn a little lower
    this.camLift = height < 420 && width > height ? 110 : 60;
  }

  drawGround() {
    const { n } = MAP;
    this.road = (a, b) => Math.abs(a - b) < 1.5 || Math.abs(a + b - n) < 1.5;
    const top = isoToWorld(0, 0), right = isoToWorld(n, 0), bottom = isoToWorld(n, n), left = isoToWorld(0, n);
    const cx = top.x, cy = left.y, W = right.x - left.x, H = bottom.y - top.y;

    // painted sand: a top-down texture squashed 2:1 for the isometric view,
    // and it runs past the map edge so the edge reads as dunes, not a void
    const pad = 900;
    const sand = this.add.tileSprite(cx, cy, W + pad * 2, H + pad * 2, 'ground-sand').setDepth(-20);
    sand.setTileScale(0.68, 0.34);
    // big soft light and dark patches so the repeat does not show
    this.add.tileSprite(cx, cy, W + pad * 2, H + pad * 2, 'ground-patches').setDepth(-19).setTileScale(6, 3);

    // the caravan roads, with soft ragged edges baked into the strips
    const map = this.make.graphics({ add: false }).fillStyle(0xffffff).fillPoints([top, right, bottom, left], true);
    const inside = map.createGeometryMask();
    this.add.tileSprite(cx, cy, this.textures.get('ground-road-v').source[0].width, H, 'ground-road-v').setDepth(-18).setMask(inside);
    this.add.tileSprite(cx, cy, W, this.textures.get('ground-road-h').source[0].height, 'ground-road-h').setDepth(-18).setMask(inside);

    // outside the map: the sand darkens into the dunes, with a soft fade inward
    const edge = this.add.graphics().setDepth(-15);
    const out = [top, right, bottom, left].map((p) => ({ x: cx + (p.x - cx) * 3, y: cy + (p.y - cy) * 3 }));
    const ring = [top, right, bottom, left];
    edge.fillStyle(0x2a170a, 0.62);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      edge.fillPoints([ring[i], ring[j], out[j], out[i]], true);
    }
    for (let k = 0; k < 6; k++) edge.lineStyle(20 + k * 26, 0x2a170a, 0.07).strokePoints(ring, true);

    this.scatterDetails();
  }

  // small painted details on the sand: pebbles, grass, bones, pottery
  scatterDetails() {
    const rng = new Phaser.Math.RandomDataGenerator(['details']);
    // frames of ground-details: which lie flat, and which stand up and sort with characters
    const flat = [0, 1, 2, 5, 6, 7, 8, 10, 11, 12, 14, 15, 6, 7, 15, 0, 1, 14];
    const upright = [3, 4, 9, 13];
    const center = isoToWorld(MAP.n / 2, MAP.n / 2);
    for (let i = 0; i < 120; i++) {
      const a = rng.realInRange(1.2, MAP.n - 1.2), b = rng.realInRange(1.2, MAP.n - 1.2);
      if (this.road(a, b)) continue;
      const p = isoToWorld(a, b);
      const standing = rng.frac() < 0.14;
      if (standing && groundDist(p.x, p.y, center.x, center.y) < 260) continue;
      const frame = standing ? rng.pick(upright) : rng.pick(flat);
      // standing pieces stay small next to the knight; flat ones a bit larger
      const img = this.add.image(p.x, p.y, 'ground-details', frame)
        .setScale(standing ? rng.realInRange(0.42, 0.55) : rng.realInRange(0.5, 0.78)).setFlipX(rng.frac() < 0.5);
      if (standing) img.setOrigin(0.5, 0.62).setDepth(p.y);
      else img.setDepth(-14).setAlpha(0.95);
    }
  }

  // warm late-afternoon light: darker corners (WebGL only)
  addLighting() {
    const cam = this.cameras.main;
    if (cam.postFX) cam.postFX.addVignette(0.5, 0.5, 0.92, 0.32);
  }

  placeProps() {
    const rng = new Phaser.Math.RandomDataGenerator(['palms']);
    const center = isoToWorld(MAP.n / 2, MAP.n / 2);
    // where each picture touches the ground (the art has empty space below it)
    const FOOT = { 'rocks-a': 0.7, 'rocks-b': 0.7, palm: 0.935 };
    const place = (key, count, scale, radius, shadow) => {
      let made = 0, tries = 0;
      while (made < count && tries++ < 400) {
        const a = rng.realInRange(2, MAP.n - 2), b = rng.realInRange(2, MAP.n - 2);
        if (this.road(a, b) || Math.abs(a - b) < 3) continue;
        const p = isoToWorld(a, b);
        if (groundDist(p.x, p.y, center.x, center.y) < 320) continue;
        if (this.solids.some((s) => groundDist(s.x, s.y, p.x, p.y) < s.r + radius + 60)) continue;
        const k = Array.isArray(key) ? rng.pick(key) : key;
        const img = this.add.image(p.x, p.y, k).setOrigin(0.5, FOOT[k]).setScale(scale).setDepth(p.y);
        if (rng.frac() < 0.5) img.setFlipX(true);
        // the rock art has its own sand drifts at the base, so it needs no extra shadow
        if (shadow) this.groundShadow(p.x + shadow.dx, p.y + shadow.dy, shadow.w, shadow.h, p.y - 3);
        this.solids.push({ x: p.x, y: p.y, r: radius });
        made++;
      }
    };
    place(['rocks-a', 'rocks-b'], 9, 0.5, 62, null);
    place('palm', 16, 0.62, 18, { dx: 4, dy: -2, w: 70, h: 24 });
  }

  // one soft round shadow, darkest in the middle, fading to nothing at the edge;
  // everything that stands on the sand uses it, stretched to its footprint
  makeShadowTexture() {
    if (this.textures.exists('soft-shadow')) return;
    const t = this.textures.createCanvas('soft-shadow', 128, 128);
    const ctx = t.getContext();
    const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(40,22,8,0.75)');
    grad.addColorStop(0.45, 'rgba(40,22,8,0.5)');
    grad.addColorStop(1, 'rgba(40,22,8,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    t.refresh();
  }

  groundShadow(x, y, w, h, depth) {
    return this.add.image(x, y, 'soft-shadow').setDisplaySize(w, h).setDepth(depth);
  }

  // Push a circle of radius r out of rocks and palm trunks.
  resolveCollision(x, y, r) {
    for (const s of this.solids) {
      const dx = x - s.x, dy = (y - s.y) * 2;
      const d = Math.hypot(dx, dy), min = s.r + r;
      if (d < min && d > 0.001) {
        x = s.x + (dx / d) * min;
        y = s.y + ((dy / d) * min) / 2;
      }
    }
    return { x, y };
  }

  randomSpawnPoint() {
    for (let i = 0; i < 50; i++) {
      const a = rand(3, MAP.n - 3), b = rand(3, MAP.n - 3);
      const p = isoToWorld(a, b);
      const pl = this.player;
      if (pl && groundDist(p.x, p.y, pl.x, pl.y) < 420) continue;
      if (this.solids.some((s) => groundDist(s.x, s.y, p.x, p.y) < s.r + 50)) continue;
      return p;
    }
    return isoToWorld(4, 4);
  }

  // Called by the keyboard and by the on-screen buttons.
  action(name) {
    const p = this.player;
    const move = this.moveVector();
    if (name === 'attack') p.tryAttack(this.enemies);
    if (name === 'spin') p.trySpin(this.enemies);
    if (name === 'dash') p.tryDash(move, this.enemies);
    if (name === 'slam') p.trySlam(this.enemies);
    if (name === 'shield') p.tryShield();
    if (name === 'potion') p.tryPotion();
  }

  moveVector() {
    const k = this.keys;
    let x = 0, y = 0;
    if (k.A.isDown || k.LEFT.isDown) x -= 1;
    if (k.D.isDown || k.RIGHT.isDown) x += 1;
    if (k.W.isDown || k.UP.isDown) y -= 1;
    if (k.S.isDown || k.DOWN.isDown) y += 1;
    const stick = this.registry.get('stick');
    if (stick && (stick.x || stick.y)) { x = stick.x; y = stick.y; }
    const len = Math.hypot(x, y);
    return len > 1 ? { x: x / len, y: y / len } : { x, y };
  }

  update(_, deltaMs) {
    // hit-stop: the world holds still for a moment when a blow lands
    if (this.frozenUntil) {
      if (this.time.now < this.frozenUntil) return;
      this.frozenUntil = 0;
      this.anims.resumeAll();
    }
    const dt = Math.min(deltaMs / 1000, 0.05);
    const move = this.moveVector();
    this.player.update(dt, move);
    if (this.registry.get('attackHeld')) this.player.tryAttack(this.enemies);
    for (const e of this.enemies) e.update(dt, this.player);
    this.camTarget.x = this.player.x;
    this.camTarget.y = this.player.y - this.camLift;

    this.saveTimer -= dt;
    if (this.saveTimer <= 0) {
      this.saveTimer = 2;
      const s = this.player.save();
      this.registry.set('save', s);
      try { localStorage.setItem('iram-proto-save', JSON.stringify(s)); } catch (e) { /* storage may be off */ }
    }
  }

  // Paint the finished ground and props, small, into a texture the HUD minimap scrolls over.
  // Done before the player and scorpions exist, so only the land is in it.
  buildMinimap() {
    const { pad, s } = MINIMAP;
    const w = Math.round((MAP.width + pad * 2) * s), h = Math.round((MAP.height + pad * 2) * s);
    if (this.textures.exists('minimap-tex')) this.textures.remove('minimap-tex');
    const dt = this.textures.addDynamicTexture('minimap-tex', w, h);
    dt.camera.setOrigin(0, 0).setZoom(s).setScroll(-pad, -pad);
    dt.fill(0x2a170a);
    const list = this.children.list.slice().sort((a, b) => a.depth - b.depth);
    // masks do not carry into a texture draw; the road strips spill into the dark edge, which is fine
    const masks = list.map((o) => o.mask);
    list.forEach((o) => o.mask && o.clearMask());
    dt.draw(list);
    list.forEach((o, i) => masks[i] && o.setMask(masks[i]));
  }

  // Positions for the minimap, in 0..1 of the map diamond.
  mapPos(x, y) {
    const { a, b } = worldToIso(x, y);
    return { a: a / MAP.n, b: b / MAP.n };
  }
}
