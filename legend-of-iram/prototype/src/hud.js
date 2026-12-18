// Screen overlay: portrait and bars, minimap, joystick, skill buttons.
import { FONT, COLORS, PLAYER, MAP, MINIMAP, KEY_LABEL, xpNeed } from './config.js?v=3';
import { SKILL_INFO, skillLines } from './skills.js?v=3';

const PF = 100; // portrait frame size on screen
const RING = 1.3; // bronze ring's outer radius over the icon's radius
const HOLD_MS = 350; // a press this long opens the skill's details instead of using it

const SKILLS = ['spin', 'dash', 'slam', 'shield', 'potion'].map((id) => ({ id, cd: SKILL_INFO[id].cd }));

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
    this.barFrame = this.add.image(0, 0, 'ui-bars').setOrigin(0, 0);
    this.portrait = this.add.image(0, 0, 'portrait').setDisplaySize(86, 86);
    const mask = this.make.graphics({ add: false });
    this.portraitMask = mask;
    this.portrait.setMask(mask.createGeometryMask());
    this.gFrame = this.add.graphics();
    this.portraitFrame = this.add.image(0, 0, 'ui-portrait').setDisplaySize(PF, PF);
    this.lvlText = this.text(0, 0, '1', 14).setOrigin(0.5).setStroke('#1b1410', 3);
    this.hpText = this.text(0, 0, '', 14).setOrigin(0, 0.5);
    this.nameText = this.text(0, 0, this.world.player.name, 16, true).setOrigin(0, 0.5);

    // Minimap
    // round minimap: the painted land scrolls under a circular window, hero in the middle
    this.mapBack = this.add.graphics();
    this.mapImg = this.add.image(0, 0, 'minimap-tex').setOrigin(0, 0);
    this.mapMaskG = this.make.graphics({ add: false });
    this.mapImg.setMask(this.mapMaskG.createGeometryMask());
    this.gMap = this.add.graphics();
    this.mapFrame = this.add.image(0, 0, 'ui-ring-big');
    this.mapN = this.text(0, 0, 'ش', 12, true).setOrigin(0.5).setColor('#ffe08a').setStroke('#1b1410', 3);
    this.zonePlate = this.add.graphics();
    this.zoneText = this.text(0, 0, 'ضواحي عنبرة', 13, true).setOrigin(0.5, 0.5).setStroke('#1b1410', 3);
    this.coordText = this.text(0, 0, '', 11).setOrigin(0.5, 0.5).setColor('#d6b47a').setStroke('#1b1410', 3);

    // Joystick
    this.gStick = this.add.graphics();

    // Buttons
    this.buttons = {};
    this.makeButton('attack', 47);
    for (const s of SKILLS) this.makeButton(s.id, 30);
    this.potionText = this.text(0, 0, '3', 15).setOrigin(0.5);
    this.press = null;
    this.makeTip();

    // Messages
    this.msg = this.text(0, 0, '', 30, true).setOrigin(0.5).setAlpha(0);
    this.hint = this.text(0, 0, this.touch ? '' : 'الحركة بالأسهم  ·  الضرب Space  ·  المهارات Q W E R  ·  الجرعة F  ·  مرّر المؤشر على أي مهارة لترى تفاصيلها', 14, true)
      .setOrigin(0.5, 1).setAlpha(0.85);

    this.input.addPointer(3);
    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.input.on('pointerupoutside', this.onUp, this);

    const w = this.world;
    w.events.on('player-died', () => this.flash('سقطتَ في المعركة… تُبعث بعد 3 ثوانٍ', '#ff8b7a'));
    w.events.on('level-up', (l) => this.flash('بلغتَ المستوى ' + l, '#ffd76a'));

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

  // A skill button: the painted icon in a ring. A quick tap uses the skill; holding it
  // opens the details panel instead (and hovering does on a computer).
  makeButton(id, r) {
    const c = this.add.container(0, 0);
    // painted icon inside an aged bronze ring; the ring's band overlaps the icon's edge
    const g = this.add.graphics().fillStyle(0x1b1410, 0.8).fillCircle(0, 0, r);
    const icon = this.add.image(0, 0, 'skill-icons', SKILL_INFO[id].icon).setDisplaySize(2 * r, 2 * r);
    const cd = this.add.graphics();
    const rim = this.add.image(0, 0, id === 'attack' ? 'ui-ring-big' : 'ui-ring').setDisplaySize(2 * r * RING, 2 * r * RING);
    const hit = this.add.circle(0, 0, r * RING, 0xffffff, 0.001).setInteractive();
    c.add([g, icon, cd, rim, hit]);
    // on a computer, the key for this button sits on its lower edge
    if (!this.touch) {
      const lbl = KEY_LABEL[id];
      const tag = this.text(0, r * 1.08, lbl, lbl.length > 1 ? 11 : 14).setOrigin(0.5).setColor('#ffe08a').setStroke('#1b1410', 4);
      const w = Math.max(20, tag.width + 8);
      const plate = this.add.graphics().fillStyle(0x16100c, 0.92).fillRoundedRect(-w / 2, r * 1.08 - 10, w, 20, 6)
        .lineStyle(1.5, COLORS.bronze, 1).strokeRoundedRect(-w / 2, r * 1.08 - 10, w, 20, 6);
      c.addAt(plate, c.length - 1);
      c.addAt(tag, c.length - 1);
    }
    hit.on('pointerdown', (p) => {
      p.event?.preventDefault?.();
      c.setScale(0.9);
      if (id === 'attack') {
        // the plain hit fires at once and repeats while held; its panel is on hover only
        this.registry.set('attackHeld', true);
        this.world.action(id);
        this.press = { id, pid: p.id };
        return;
      }
      this.press = { id, pid: p.id, timer: this.time.delayedCall(HOLD_MS, () => this.showTip(id)) };
    });
    hit.on('pointerover', (p) => { if (!this.press && !p.wasTouch) this.showTip(id); });
    hit.on('pointerout', () => { if (!this.press && this.tip.id === id) this.hideTip(); });
    this.buttons[id] = { c, cd, r };
  }

  // Finger or mouse let go: a short press uses the skill, a long one only closes the panel.
  endPress(p) {
    const pr = this.press;
    if (!pr || pr.pid !== p.id) return;
    this.press = null;
    this.buttons[pr.id].c.setScale(1);
    if (pr.id === 'attack') { this.registry.set('attackHeld', false); return; }
    pr.timer.remove();
    if (this.tip.id === pr.id && this.tip.byHold) this.hideTip();
    else { this.world.action(pr.id); if (p.wasTouch) this.hideTip(); }
  }

  makeTip() {
    const c = this.add.container(0, 0).setVisible(false).setDepth(50);
    const bg = this.add.graphics();
    const icon = this.add.image(0, 0, 'skill-icons', 6).setDisplaySize(60, 60).setOrigin(1, 0);
    const name = this.text(0, 0, '', 20, true).setColor('#ffcf6e').setOrigin(1, 0);
    const kind = this.text(0, 0, '', 13, true).setColor('#d6b47a').setOrigin(1, 0).setStroke('#1b1410', 3);
    const desc = this.text(0, 0, '', 14, true).setOrigin(1, 0).setStroke('#1b1410', 3).setFontStyle('600');
    const keys = this.text(0, 0, '', 13.5, true).setColor('#d9b98a').setOrigin(1, 0).setStroke('#1b1410', 3).setLineSpacing(5);
    const vals = this.text(0, 0, '', 13.5, true).setColor('#fff3da').setOrigin(1, 0).setStroke('#1b1410', 3).setLineSpacing(5);
    const extra = this.text(0, 0, '', 13, true).setColor('#9ee6a0').setOrigin(1, 0).setStroke('#1b1410', 3).setLineSpacing(4);
    const state = this.text(0, 0, '', 13, true).setOrigin(1, 0).setStroke('#1b1410', 3);
    c.add([bg, icon, name, kind, desc, keys, vals, extra, state]);
    this.tip = { c, bg, icon, name, kind, desc, keys, vals, extra, state, id: null };
  }

  showTip(id, byHold = true) {
    const t = this.tip, s = SKILL_INFO[id], pl = this.world.player;
    t.id = id; t.byHold = !!this.press;
    const W = Math.min(390, this.scale.width - 24), pad = 14, inner = W - pad * 2;
    t.icon.setFrame(6 + s.icon).setPosition(W - pad, pad);
    t.name.setText(s.name).setPosition(W - pad - 72, pad + 4);
    t.kind.setText(s.kind + '  ·  ' + s.tree).setPosition(W - pad - 72, pad + 34);
    let y = pad + 72;
    t.desc.setText(s.desc).setWordWrapWidth(inner, true).setPosition(W - pad, y);
    y += t.desc.height + 10;
    t.lineY = y;
    const lines = skillLines(id, pl);
    t.keys.setText(lines.map((l) => l[0]).join('\n')).setPosition(W - pad, y + 8);
    t.vals.setText(lines.map((l) => l[1]).join('\n')).setPosition(W - pad - 112, y + 8);
    y += 8 + t.keys.height + 8;
    t.extra.setText(s.extra.map((e) => '◆ ' + e).join('\n')).setPosition(W - pad, y);
    y += t.extra.height + 8;
    t.state.setPosition(W - pad, y);
    this.refreshTipState(true);
    t.h = y + t.state.height + pad - 2; t.w = W;
    t.bg.clear()
      .fillStyle(0x000000, 0.35).fillRoundedRect(4, 5, W, t.h, 12)
      .fillStyle(0x16100c, 0.94).fillRoundedRect(0, 0, W, t.h, 12)
      .lineStyle(3, COLORS.bronze, 1).strokeRoundedRect(0, 0, W, t.h, 12)
      .lineStyle(1, 0xffffff, 0.12).strokeRoundedRect(4, 4, W - 8, t.h - 8, 9)
      .lineStyle(1, COLORS.bronze, 0.55).lineBetween(pad, t.lineY, W - pad, t.lineY);
    // beside the button, towards the screen's middle, kept on screen
    const b = this.buttons[id];
    const { width: SW, height: SH } = this.scale;
    let x = b.c.x - b.r * RING - 10 - W, ty = b.c.y + b.r - t.h;
    if (x < 8) x = Math.min(SW - W - 8, b.c.x - W / 2), ty = b.c.y - b.r - 14 - t.h;
    t.c.setPosition(Math.max(8, x), Math.max(8, Math.min(SH - t.h - 8, ty))).setVisible(true).setAlpha(0).setScale(0.96);
    this.tweens.killTweensOf(t.c);
    this.tweens.add({ targets: t.c, alpha: 1, scale: 1, duration: 120, ease: 'Quad.easeOut' });
  }

  // The last line says whether the skill is ready, and updates while the panel is open.
  refreshTipState(force) {
    const t = this.tip, pl = this.world.player, left = pl.cd[t.id] || 0;
    let str, col;
    if (t.id === 'potion' && pl.potions <= 0) { str = 'نفدت الجرعات'; col = '#ff8b7a'; }
    else if (left > 0.05) { str = 'تتجدّد خلال ' + left.toFixed(1) + ' ث'; col = '#ffb27a'; }
    else { str = 'جاهزة للاستخدام'; col = '#7dff9a'; }
    if (force || str !== t.state.text) t.state.setText(str).setColor(col);
  }

  hideTip() {
    const t = this.tip;
    if (!t.id) return;
    t.id = null;
    this.tweens.killTweensOf(t.c);
    this.tweens.add({ targets: t.c, alpha: 0, duration: 100, onComplete: () => { if (!t.id) t.c.setVisible(false); } });
  }

  layout() {
    const { width: W, height: H } = this.scale;
    const pad = 14;
    // portrait
    const tall = H > W; // phone held upright
    const small = H < 500; // a phone on its side
    const pf = small || tall ? 80 : PF;
    this.portraitFrame.setDisplaySize(pf, pf);
    this.portrait.setDisplaySize(pf * 0.694, pf * 0.694);
    const k = pf / 608; // frame art: ring centre (304, 303), hole radius 217, level badge at (103, 512) r 67
    const px = pad + 2 + 304 * k, py = pad - 4 + 303 * k;
    this.portraitFrame.setPosition(px, py);
    this.portrait.setPosition(px, py);
    this.portraitMask.clear().fillStyle(0xffffff).fillCircle(px, py, 217 * k + 2);
    const bx = px + (103 - 304) * k, by = py + (512 - 303) * k;
    this.gFrame.clear().fillStyle(0x1b1410, 1).fillCircle(bx, by, 67 * k);
    this.lvlText.setPosition(bx, by);
    // bars: frame art 1792 x 347, health slot (213, 54, 1366, 141), experience slot (221, 236, 1350, 59)
    this.barX = px + 304 * k - 4;
    // upright, the bars share the top row with the minimap
    const mr = tall ? 40 : Phaser.Math.Clamp(Math.round(H * 0.102), 40, 74), mo = mr / 0.74;
    const bw = tall ? Math.min(200, W - pad - mo * 2 - 8 - this.barX) : (small ? 170 : 220), bk = bw / 1792;
    this.barY = py - 347 * bk * 0.42;
    this.nameText.setFontSize(small ? 13 : 15);
    this.hpText.setFontSize(small ? 10 : 12);
    this.lvlText.setFontSize(small ? 10 : 13);
    this.barFrame.setPosition(this.barX, this.barY).setDisplaySize(bw, 347 * bk);
    this.slots = { k: bk, hp: [213, 54, 1366, 141].map((v) => v * bk), xp: [221, 236, 1350, 59].map((v) => v * bk) };
    this.nameText.setPosition(this.barX + 213 * bk, this.barY - 8);
    this.hpText.setPosition(this.barX + 213 * bk + 5, this.barY + (54 + 72) * bk);

    // minimap
    // the frame art's hole is 0.72 of its outer radius; the land shows a little under the band
    this.mapR = mr;
    this.mapX = W - pad - mo;
    this.mapY = pad + mo - 4;
    // a short landscape phone: the skill arc fills the right edge, so the map sits right after the bars
    const skillTop = H - pad - 60 - 156 - 30 * RING;
    const beside = !tall && this.mapY + mo > skillTop - 4;
    if (beside) this.mapX = this.barX + bw + 14 + mo;
    this.mapFrame.setPosition(this.mapX, this.mapY).setDisplaySize(mo * 2, mo * 2);
    this.mapMaskG.clear().fillStyle(0xffffff).fillCircle(this.mapX, this.mapY, mr + 2);
    this.mapBack.clear().fillStyle(0x2a170a, 1).fillCircle(this.mapX, this.mapY, mr + 2);
    this.mapN.setPosition(this.mapX, this.mapY - mo + 9);
    // zone name and coordinates on a dark plate beside the map, toward the screen's middle
    const zx = tall ? this.mapX : (beside ? this.mapX + mo + 52 : this.mapX - mo - 52);
    const zy = tall ? this.mapY + mo + 22 : this.mapY - 6;
    this.zonePlate.clear().fillStyle(0x16100c, 0.82).fillRoundedRect(zx - 50, zy - 15, 100, 42, 9)
      .lineStyle(1.5, COLORS.bronze, 0.9).strokeRoundedRect(zx - 50, zy - 15, 100, 42, 9);
    this.zoneText.setPosition(zx, zy - 2);
    this.coordText.setPosition(zx, zy + 16);

    // buttons
    const ax = W - pad - 62, ay = H - pad - (tall ? 76 : 60);
    this.buttons.attack.c.setPosition(ax, ay);
    // four skills on an arc round the attack button; the potion beside them.
    // Upright, the arc turns upward so it leaves room for the thumb stick.
    const R = tall ? 162 : 156, angles = tall ? [165, 140, 115, 90] : [180, 150, 120, 90];
    const around = angles.map((d) => [Math.cos(d * Math.PI / 180) * R, -Math.sin(d * Math.PI / 180) * R]);
    around.push(tall ? [0, -R - 80] : [-246, 26]);
    SKILLS.forEach((s, i) => this.buttons[s.id].c.setPosition(ax + around[i][0], ay + around[i][1]));
    this.potionText.setPosition(ax + around[4][0] + 24, ay + around[4][1] + 24);

    this.stickHome = tall ? { x: pad + 86, y: H - pad - 250 } : { x: pad + 90, y: H - pad - 90 };
    this.msg.setPosition(W / 2, H * 0.19);
    this.hint.setPosition(Math.max(this.hint.width / 2 + pad, (W - 340) / 2), H - 8); // clear of the skill buttons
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
    this.endPress(p);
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
    const x = this.barX, y = this.barY, [hx, hy, hw, hh] = this.slots.hp, [xx, xy, xw, xh] = this.slots.xp;
    const hpw = Math.max(0.01, hw * pl.hp / pl.maxHp), xpw = Math.max(0.01, xw * pl.xp / xpNeed(pl.level));
    b.fillStyle(COLORS.hpBack, 0.95).fillRect(x + hx, y + hy, hw, hh);
    b.fillStyle(0x9e1f1c).fillRect(x + hx, y + hy, hpw, hh);
    b.fillStyle(0xd8393a).fillRect(x + hx, y + hy, hpw, hh * 0.55);
    b.fillStyle(0xffffff, 0.16).fillRect(x + hx, y + hy + 1, hpw, hh * 0.18);
    b.fillStyle(0x2a1d0c, 0.95).fillRect(x + xx, y + xy, xw, xh);
    b.fillStyle(0xd9a230).fillRect(x + xx, y + xy, xpw, xh);
    b.fillStyle(0xffe08a, 0.5).fillRect(x + xx, y + xy, xpw, xh * 0.4);
    this.hpText.setText(Math.ceil(pl.hp) + ' / ' + pl.maxHp);
    this.lvlText.setText(String(pl.level));

    // minimap: shift the painted land so the hero sits in the middle
    const m = this.gMap.clear();
    const cx = this.mapX, cy = this.mapY, mr = this.mapR, z = mr / (MINIMAP.view * MINIMAP.s);
    const toMap = (x, y) => ({ x: cx + (x - pl.x) * MINIMAP.s * z, y: cy + (y - pl.y) * MINIMAP.s * z });
    this.mapImg.setScale(z).setPosition(cx - (pl.x + MINIMAP.pad) * MINIMAP.s * z, cy - (pl.y + MINIMAP.pad) * MINIMAP.s * z);
    for (const e of this.world.enemies) {
      if (!e.alive) continue;
      const q = toMap(e.x, e.y);
      if (Math.hypot(q.x - cx, q.y - cy) > mr - 4) continue;
      m.fillStyle(0x1b0806, 0.9).fillCircle(q.x, q.y, 4.2).fillStyle(0xff4a3a).fillCircle(q.x, q.y, 3);
    }
    // the hero: a gold arrow pointing where he faces (ground angle squashed for the iso view)
    const ga = pl.dir * Math.PI / 4, fx = Math.cos(ga), fy = Math.sin(ga) / 2, fl = Math.hypot(fx, fy);
    const ux = fx / fl, uy = fy / fl;
    m.fillStyle(0x1b1410, 0.85).fillCircle(cx, cy, 7.5);
    m.fillStyle(0xffe08a).fillTriangle(cx + ux * 8, cy + uy * 8, cx - ux * 5 - uy * 5.5, cy - uy * 5 + ux * 5.5, cx - ux * 5 + uy * 5.5, cy - uy * 5 - ux * 5.5);
    const mp = this.world.mapPos(pl.x, pl.y);
    const coord = Math.round(mp.a * MAP.n) + ' , ' + Math.round(mp.b * MAP.n);
    if (coord !== this.coordText.text) this.coordText.setText(coord);

    // cooldowns
    for (const sk of SKILLS) {
      const btn = this.buttons[sk.id], left = pl.cd[sk.id] / sk.cd;
      btn.cd.clear();
      if (left > 0) {
        btn.cd.fillStyle(0x000000, 0.6).slice(0, 0, btn.r + 1, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left, false).fillPath();
      }
    }
    this.potionText.setText(String(pl.potions));
    this.buttons.potion.c.setAlpha(pl.potions > 0 ? 1 : 0.45);

    if (this.tip.id) this.refreshTipState();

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
      g.lineStyle(3, COLORS.bronze, 0.7).strokeCircle(bx, by, maxR + 10);
      g.fillStyle(0x3a2a18, 0.9).fillCircle(kx, ky, 26);
      g.lineStyle(4, COLORS.bronze, 1).strokeCircle(kx, ky, 26).lineStyle(1.5, COLORS.gold, 0.6).strokeCircle(kx, ky, 21);
    }
  }
}
