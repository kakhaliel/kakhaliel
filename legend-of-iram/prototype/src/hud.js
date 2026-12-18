// Screen overlay: portrait and bars, minimap, joystick, skill buttons.
import { FONT, COLORS, PLAYER, xpNeed } from './config.js';

const SKILLS = [
  { id: 'spin', cd: PLAYER.spinCd, icon: 'spin' },
  { id: 'dash', cd: PLAYER.dashCd, icon: 'dash' },
  { id: 'slam', cd: PLAYER.slamCd, icon: 'slam' },
  { id: 'shield', cd: PLAYER.shieldCd, icon: 'shield' },
  { id: 'potion', cd: PLAYER.potionCd, icon: 'potion' },
];

export class HudScene extends Phaser.Scene {
  constructor() { super('hud'); }

  init(data) { this.world = data.world; }

  create() {
    this.touch = this.sys.game.device.input.touch;
    this.stick = { id: null, bx: 0, by: 0, x: 0, y: 0 };
    this.registry.set('stick', { x: 0, y: 0 });
    this.registry.set('attackHeld', false);

    // Portrait and bars
    this.gBars = this.add.graphics();
    this.portrait = this.add.image(0, 0, 'portrait').setDisplaySize(76, 76);
    const mask = this.make.graphics({ add: false });
    this.portraitMask = mask;
    this.portrait.setMask(mask.createGeometryMask());
    this.gFrame = this.add.graphics();
    this.lvlText = this.text(0, 0, '1', 18).setOrigin(0.5);
    this.hpText = this.text(0, 0, '', 14).setOrigin(0, 0.5);
    this.nameText = this.text(0, 0, 'حارس الرمال', 15, true).setOrigin(0, 0.5);

    // Minimap
    this.gMap = this.add.graphics();
    this.zoneText = this.text(0, 0, 'ضواحي عنبرة', 15, true).setOrigin(1, 0.5);

    // Joystick
    this.gStick = this.add.graphics();

    // Buttons
    this.buttons = {};
    this.makeButton('attack', 48);
    for (const s of SKILLS) this.makeButton(s.id, 31);
    this.potionText = this.text(0, 0, '3', 15).setOrigin(0.5);

    // Messages
    this.msg = this.text(0, 0, '', 30, true).setOrigin(0.5).setAlpha(0);
    this.hint = this.text(0, 0, this.touch ? '' : 'الحركة WASD  ·  الضرب Space  ·  الدوامة K  ·  الطعنة L  ·  ضربة الأرض U  ·  درع الشمس I  ·  الجرعة H', 14, true)
      .setOrigin(0.5, 1).setAlpha(0.85);
    this.rotate = this.text(0, 0, 'لف الموبايل بالعرض عشان تلعب أحسن', 16, true).setOrigin(0.5, 0).setVisible(false);

    this.input.addPointer(3);
    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.input.on('pointerupoutside', this.onUp, this);

    const w = this.world;
    w.events.on('player-died', () => this.flash('سقطت! هترجع بعد 3 ثواني', '#ff8b7a'));
    w.events.on('level-up', (l) => this.flash('وصلت لفل ' + l, '#ffd76a'));

    this.layout();
    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.layout, this));
  }

  text(x, y, str, size, rtl = false) {
    return this.add.text(x, y, str, {
      fontFamily: FONT, fontSize: size, fontStyle: '800', color: '#f6e3bd',
      stroke: '#1b1410', strokeThickness: 4, rtl,
    });
  }

  makeButton(id, r) {
    const c = this.add.container(0, 0);
    const g = this.add.graphics();
    const cd = this.add.graphics();
    c.add([g, cd]);
    const hit = this.add.circle(0, 0, r + 8, 0xffffff, 0.001).setInteractive();
    c.add(hit);
    hit.on('pointerdown', (p) => {
      p.event?.preventDefault?.();
      if (id === 'attack') this.registry.set('attackHeld', true);
      this.world.action(id);
      c.setScale(0.9);
    });
    const release = () => { if (id === 'attack') this.registry.set('attackHeld', false); c.setScale(1); };
    hit.on('pointerup', release);
    hit.on('pointerout', release);
    this.drawButton(g, id, r);
    this.buttons[id] = { c, cd, r };
  }

  drawButton(g, id, r) {
    const ring = id === 'attack' ? COLORS.amber : (id === 'potion' ? 0xe0574d : COLORS.teal);
    g.fillStyle(0x1b1410, 0.62).fillCircle(0, 0, r);
    g.lineStyle(4, ring, 0.95).strokeCircle(0, 0, r);
    g.lineStyle(2, 0xffffff, 0.15).strokeCircle(0, 0, r - 6);
    const s = r / 31;
    g.lineStyle(4 * s, 0xf6e3bd, 1);
    if (id === 'attack') {
      g.lineStyle(6, 0xe9eef2, 1).lineBetween(-16, 16, 18, -18);
      g.lineStyle(6, COLORS.amber, 1).lineBetween(-20, 4, -4, 20);
      g.lineStyle(7, 0x7a4a26, 1).lineBetween(-16, 16, -24, 24);
    } else if (id === 'spin') {
      g.beginPath(); g.arc(0, 0, 14, -2.6, 2.2); g.strokePath();
      g.fillStyle(0xf6e3bd).fillTriangle(9, 14, 20, 6, 15, 20);
    } else if (id === 'dash') {
      g.lineBetween(-12, -10, -2, 0); g.lineBetween(-2, 0, -12, 10);
      g.lineBetween(2, -10, 12, 0); g.lineBetween(12, 0, 2, 10);
    } else if (id === 'slam') {
      g.lineBetween(0, -16, 0, 4); g.fillStyle(0xf6e3bd).fillTriangle(-8, 0, 8, 0, 0, 10);
      g.lineBetween(-16, 14, 16, 14);
      g.lineStyle(2.5 * s, COLORS.amber, 1).lineBetween(-4, 14, -10, 20).lineBetween(5, 14, 11, 20);
    } else if (id === 'shield') {
      g.beginPath(); g.arc(0, 8, 16, Math.PI, 0); g.strokePath();
      g.lineBetween(-18, 8, 18, 8);
      g.fillStyle(COLORS.amber).fillCircle(0, -1, 5);
    } else if (id === 'potion') {
      g.fillStyle(0xd8393a).fillCircle(0, 4, 11);
      g.fillStyle(0xf6e3bd).fillRect(-4, -14, 8, 9);
      g.fillStyle(0xffffff, 0.5).fillCircle(-4, 0, 3);
    }
  }

  layout() {
    const { width: W, height: H } = this.scale;
    const pad = 14;
    // portrait
    const px = pad + 40, py = pad + 40;
    this.portrait.setPosition(px, py);
    this.portraitMask.clear().fillStyle(0xffffff).fillCircle(px, py, 37);
    this.gFrame.clear().lineStyle(4, COLORS.amber, 1).strokeCircle(px, py, 39)
      .fillStyle(0x1b1410, 1).fillCircle(px - 28, py + 28, 15)
      .lineStyle(3, COLORS.amber, 1).strokeCircle(px - 28, py + 28, 15);
    this.lvlText.setPosition(px - 28, py + 28);
    this.barX = px + 50; this.barY = py - 20;
    this.nameText.setPosition(this.barX, py - 30);
    this.hpText.setPosition(this.barX + 8, this.barY + 9);

    // minimap
    this.mapW = Math.min(170, W * 0.22); this.mapH = this.mapW / 2;
    this.mapX = W - pad - this.mapW / 2; this.mapY = pad + this.mapH / 2 + 6;
    this.zoneText.setPosition(this.mapX - this.mapW / 2 - 6, this.mapY);

    // buttons
    const ax = W - pad - 62, ay = H - pad - 62;
    this.buttons.attack.c.setPosition(ax, ay);
    // four skills on an arc round the attack button, the potion just outside it
    const around = [[-135, 0], [-117, -68], [-68, -117], [0, -135], [-205, 22]];
    SKILLS.forEach((s, i) => this.buttons[s.id].c.setPosition(ax + around[i][0], ay + around[i][1]));
    this.potionText.setPosition(ax - 205 + 20, ay + 22 + 20);

    this.stickHome = { x: pad + 90, y: H - pad - 90 };
    this.msg.setPosition(W / 2, H * 0.3);
    this.hint.setPosition(W / 2, H - 8);
    this.rotate.setPosition(W / 2, 110).setVisible(this.touch && H > W);
  }

  onDown(p, over) {
    if (over && over.length) return;
    if (this.stick.id !== null) return;
    if (p.x > this.scale.width * 0.55) {
      this.world.action('attack');
      return;
    }
    this.stick = { id: p.id, bx: p.x, by: p.y, x: p.x, y: p.y };
  }

  onMove(p) {
    if (p.id !== this.stick.id) return;
    this.stick.x = p.x; this.stick.y = p.y;
  }

  onUp(p) {
    if (p.id === this.stick.id) {
      this.stick.id = null;
      this.registry.set('stick', { x: 0, y: 0 });
    }
  }

  flash(str, color) {
    this.msg.setText(str).setColor(color).setAlpha(1).setScale(1.2);
    this.tweens.killTweensOf(this.msg);
    this.tweens.add({ targets: this.msg, scale: 1, duration: 250, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.msg, alpha: 0, delay: 1800, duration: 500 });
  }

  update() {
    const pl = this.world.player;
    // bars
    const b = this.gBars.clear();
    const bw = Math.min(230, this.scale.width * 0.3), x = this.barX, y = this.barY;
    b.fillStyle(0x000000, 0.55).fillRoundedRect(x - 3, y - 3, bw + 6, 36, 8);
    b.fillStyle(COLORS.hpBack).fillRoundedRect(x, y, bw, 18, 5);
    b.fillStyle(COLORS.hp).fillRoundedRect(x, y, Math.max(0.01, bw * pl.hp / pl.maxHp), 18, 5);
    b.fillStyle(0xffffff, 0.18).fillRoundedRect(x + 3, y + 2, Math.max(0.01, bw * pl.hp / pl.maxHp - 6), 5, 3);
    b.fillStyle(0x3a2a10).fillRoundedRect(x, y + 23, bw, 8, 4);
    b.fillStyle(COLORS.xp).fillRoundedRect(x, y + 23, Math.max(0.01, bw * pl.xp / xpNeed(pl.level)), 8, 4);
    this.hpText.setText(Math.ceil(pl.hp) + ' / ' + pl.maxHp);
    this.lvlText.setText(String(pl.level));

    // minimap
    const m = this.gMap.clear();
    const { mapX: cx, mapY: cy, mapW: mw, mapH: mh } = this;
    const pt = (a, bb) => ({ x: cx + (a - bb) * mw / 2, y: cy - mh / 2 + (a + bb) * mh / 2 });
    m.fillStyle(0x000000, 0.45).fillPoints([pt(0, 0), pt(1, 0), pt(1, 1), pt(0, 1)], true);
    m.lineStyle(2, COLORS.amber, 0.9).strokePoints([pt(0, 0), pt(1, 0), pt(1, 1), pt(0, 1)], true);
    for (const e of this.world.enemies) {
      if (!e.alive) continue;
      const q = this.world.mapPos(e.x, e.y), s = pt(q.a, q.b);
      m.fillStyle(0xff5a4a).fillCircle(s.x, s.y, 3);
    }
    const q = this.world.mapPos(pl.x, pl.y), s = pt(q.a, q.b);
    m.fillStyle(0xffffff).fillCircle(s.x, s.y, 4.5).lineStyle(2, COLORS.teal).strokeCircle(s.x, s.y, 6);

    // cooldowns
    for (const sk of SKILLS) {
      const btn = this.buttons[sk.id], left = pl.cd[sk.id] / sk.cd;
      btn.cd.clear();
      if (left > 0) {
        btn.cd.fillStyle(0x000000, 0.6).slice(0, 0, btn.r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left, false).fillPath();
      }
    }
    this.potionText.setText(String(pl.potions));
    this.buttons.potion.c.setAlpha(pl.potions > 0 ? 1 : 0.45);

    // joystick
    const g = this.gStick.clear();
    const st = this.stick, maxR = 58;
    let bx = this.stickHome.x, by = this.stickHome.y, kx = bx, ky = by;
    if (st.id !== null) {
      bx = st.bx; by = st.by;
      let dx = st.x - bx, dy = st.y - by;
      const d = Math.hypot(dx, dy);
      if (d > maxR) { dx = dx / d * maxR; dy = dy / d * maxR; }
      kx = bx + dx; ky = by + dy;
      const dead = 8;
      this.registry.set('stick', d < dead ? { x: 0, y: 0 } : { x: dx / maxR, y: dy / maxR });
    }
    if (this.touch || st.id !== null) {
      g.fillStyle(0x000000, 0.3).fillCircle(bx, by, maxR + 10);
      g.lineStyle(3, COLORS.cream, 0.5).strokeCircle(bx, by, maxR + 10);
      g.fillStyle(COLORS.cream, 0.85).fillCircle(kx, ky, 26);
      g.lineStyle(3, COLORS.amber, 1).strokeCircle(kx, ky, 26);
    }
  }
}
