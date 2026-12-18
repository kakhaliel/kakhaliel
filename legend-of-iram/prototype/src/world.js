// The playable area: "Anbara outskirts" with sand, a caravan road, palms, rocks and scorpions.
import { MAP, COLORS, SCORPION, isoToWorld, worldToIso, groundDist, rand } from './config.js';
import { Player } from './player.js';
import { Scorpion } from './scorpion.js';

export class WorldScene extends Phaser.Scene {
  constructor() { super('world'); }

  init(data) { this.saveData = data.save || {}; }

  create() {
    this.input.addPointer(3);
    this.solids = [];
    this.drawGround();
    this.placeProps();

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
    this.scale.on('resize', this.fitZoom, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.fitZoom, this));

    // Keyboard for computers
    this.keys = this.input.keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE,J,K,L,H');
    this.keys.SPACE.on('down', () => this.action('attack'));
    this.keys.J.on('down', () => this.action('attack'));
    this.keys.K.on('down', () => this.action('spin'));
    this.keys.L.on('down', () => this.action('dash'));
    this.keys.H.on('down', () => this.action('potion'));
    this.attackHeld = false;

    this.scene.launch('hud', { world: this });
    this.saveTimer = 0;
  }

  fitZoom() {
    const { width, height } = this.scale;
    this.cameras.main.setZoom(Phaser.Math.Clamp(Math.min(width, height) / 520, 0.62, 1.3));
  }

  drawGround() {
    const g = this.add.graphics().setDepth(-10);
    const { n, tw, th } = MAP;
    const rng = new Phaser.Math.RandomDataGenerator(['iram']);
    const mix = (c1, c2, t) => Phaser.Display.Color.GetColor(
      ...[16, 8, 0].map((s) => Math.round(((c1 >> s) & 255) * (1 - t) + ((c2 >> s) & 255) * t)));
    this.road = (a, b) => Math.abs(a - b) < 1.6 || Math.abs(a + b - n) < 1.2;
    for (let a = 0; a < n; a++) {
      for (let b = 0; b < n; b++) {
        const c = isoToWorld(a + 0.5, b + 0.5);
        const onRoad = this.road(a + 0.5, b + 0.5);
        // tiles are drawn a little larger than the grid so no seams show
        const pts = [
          { x: c.x, y: c.y - th / 2 - 1 }, { x: c.x + tw / 2 + 2, y: c.y },
          { x: c.x, y: c.y + th / 2 + 1 }, { x: c.x - tw / 2 - 2, y: c.y },
        ];
        // soft dunes: slow waves blend between dark and light sand, with a little grain
        const wave = (Math.sin(a * 0.33) + Math.sin(b * 0.27 + 1.3) + Math.sin((a - b) * 0.21 + 0.4)) / 3;
        const t = Phaser.Math.Clamp(0.5 + wave * 0.45 + rng.realInRange(-0.05, 0.05), 0, 1);
        const base = onRoad ? mix(0xb08a62, 0xc6a37a, rng.frac()) : mix(COLORS.sandDark, COLORS.sandLight, t);
        g.fillStyle(base, 1).fillPoints(pts, true);
        if (onRoad) {
          g.lineStyle(2, COLORS.stoneEdge, 0.35).strokePoints(pts, true);
          g.fillStyle(0xffffff, 0.05).fillEllipse(c.x - 12, c.y - 6, 40, 14);
        } else if (rng.frac() < 0.3) {
          g.fillStyle(0x9a6a38, 0.3).fillEllipse(c.x + rng.between(-30, 30), c.y + rng.between(-10, 10), rng.between(4, 9), rng.between(2, 5));
        }
      }
    }
    // darker edge so the map has a border
    const top = isoToWorld(0, 0), right = isoToWorld(n, 0), bottom = isoToWorld(n, n), left = isoToWorld(0, n);
    g.lineStyle(26, 0x6b4325, 0.9).strokePoints([top, right, bottom, left], true);
  }

  placeProps() {
    const rng = new Phaser.Math.RandomDataGenerator(['palms']);
    const center = isoToWorld(MAP.n / 2, MAP.n / 2);
    const place = (key, count, scale, radius) => {
      let made = 0, tries = 0;
      while (made < count && tries++ < 400) {
        const a = rng.realInRange(2, MAP.n - 2), b = rng.realInRange(2, MAP.n - 2);
        if (this.road(a, b) || Math.abs(a - b) < 3) continue;
        const p = isoToWorld(a, b);
        if (groundDist(p.x, p.y, center.x, center.y) < 320) continue;
        if (this.solids.some((s) => groundDist(s.x, s.y, p.x, p.y) < s.r + radius + 60)) continue;
        const img = this.add.image(p.x, p.y, key).setOrigin(0.5, 0.92).setScale(scale).setDepth(p.y);
        if (rng.frac() < 0.5) img.setFlipX(true);
        this.add.ellipse(p.x, p.y - 2, radius * 2.6, radius * 1.1, 0x000000, 0.22).setDepth(p.y - 3);
        this.solids.push({ x: p.x, y: p.y, r: radius });
        made++;
      }
    };
    place('rocks', 9, 0.62, 62);
    place('palm', 16, 0.62, 18);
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
    if (name === 'dash') p.tryDash(move);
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
    const dt = Math.min(deltaMs / 1000, 0.05);
    const move = this.moveVector();
    this.player.update(dt, move);
    if (this.registry.get('attackHeld')) this.player.tryAttack(this.enemies);
    for (const e of this.enemies) e.update(dt, this.player);
    this.camTarget.x = this.player.x;
    this.camTarget.y = this.player.y - 60;

    this.saveTimer -= dt;
    if (this.saveTimer <= 0) {
      this.saveTimer = 2;
      const s = this.player.save();
      this.registry.set('save', s);
      try { localStorage.setItem('iram-proto-save', JSON.stringify(s)); } catch (e) { /* storage may be off */ }
    }
  }

  // Positions for the minimap, in 0..1 of the map diamond.
  mapPos(x, y) {
    const { a, b } = worldToIso(x, y);
    return { a: a / MAP.n, b: b / MAP.n };
  }
}
