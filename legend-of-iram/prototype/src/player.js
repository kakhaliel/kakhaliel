// The knight the player controls.
import { PLAYER, COLORS, xpNeed, clampToMap, groundDist, rand } from './config.js';
import { floatText, slash, ring, sparks } from './fx.js';

const SCALE = 0.48;
const IDLE_FRAME = 2; // the 'passing' pose, both feet under the body
// Rows of assets/knight-walk.webp, 8 frames each. The art covers the five
// directions from down to up on the left side; the right side is mirrored.
const ROWS = ['s', 'sw', 'w', 'nw', 'n'];
// 8 screen directions, clockwise from right, as [row, mirrored]
const DIR8 = [['w', true], ['sw', true], ['s', false], ['sw', false], ['w', false], ['nw', false], ['n', false], ['nw', true]];

export class Player {
  constructor(scene, x, y, save = {}) {
    this.scene = scene;
    this.x = x; this.y = y;
    this.home = { x, y };
    this.level = save.level || 1;
    this.xp = save.xp || 0;
    this.maxHp = PLAYER.baseHp + (this.level - 1) * PLAYER.hpPerLevel;
    this.hp = save.hp ? Math.min(save.hp, this.maxHp) : this.maxHp;
    this.potions = save.potions ?? PLAYER.potions;
    this.facing = -1;
    this.dead = false;
    this.cd = { attack: 0, spin: 0, dash: 0, potion: 0 };
    this.dash = null;
    this.walkT = 0;
    this.swing = 0;

    this.shadow = scene.add.ellipse(x, y, 70, 24, 0x000000, 0.28);
    ROWS.forEach((d, r) => {
      if (!scene.anims.exists('walk-' + d)) {
        scene.anims.create({ key: 'walk-' + d, frames: scene.anims.generateFrameNumbers('knight-walk', { start: r * 8, end: r * 8 + 7 }), frameRate: 11, repeat: -1 });
      }
    });
    this.dir = 1; // index into DIR8; starts facing down-left
    this.sprite = scene.add.sprite(x, y, 'knight-walk', this.idleFrame()).setOrigin(0.5, 0.93).setScale(SCALE);
    this.ring = scene.add.ellipse(x, y, 92, 34).setStrokeStyle(3, COLORS.teal, 0.55);
  }

  get alive() { return !this.dead; }

  idleFrame() { return ROWS.indexOf(DIR8[this.dir][0]) * 8 + IDLE_FRAME; }

  // Pick one of 8 directions from the stick, with a little stickiness at the
  // sector edges so the art does not flicker between two rows.
  aim(mx, my) {
    const a = (Math.atan2(my, mx) * 180 / Math.PI + 360) % 360;
    const centre = this.dir * 45;
    const off = Math.abs(((a - centre + 540) % 360) - 180);
    if (off > 22.5 + 8) this.dir = Math.round(a / 45) % 8;
  }

  damage() {
    const lvlBonus = 1 + (this.level - 1) * 0.12;
    const crit = Math.random() < PLAYER.critChance;
    const base = rand(PLAYER.dmgMin, PLAYER.dmgMax) * lvlBonus;
    return { amount: Math.round(base * (crit ? PLAYER.critMult : 1)), crit };
  }

  update(dt, move) {
    for (const k in this.cd) this.cd[k] = Math.max(0, this.cd[k] - dt);
    if (this.dead) return;

    let vx = 0, vy = 0;
    if (this.dash) {
      const d = this.dash;
      d.t -= dt;
      vx = d.vx; vy = d.vy;
      if (d.t <= 0) this.dash = null;
      if (Math.random() < 0.6) sparks(this.scene, this.x, this.y - 30, COLORS.teal, 1, this.y - 1);
    } else if (move.x || move.y) {
      vx = move.x * PLAYER.speed;
      vy = move.y * PLAYER.speed * 0.75;
    }

    if (vx || vy) {
      const nx = this.x + vx * dt, ny = this.y + vy * dt;
      const p = this.scene.resolveCollision(nx, ny, 22);
      const c = clampToMap(p.x, p.y, 1.2);
      this.x = c.x; this.y = c.y;
      if (Math.abs(vx) > 5) this.facing = Math.sign(vx);
      if (!this.dash) this.aim(move.x, move.y);
      this.walkT += dt * 11;
    } else {
      this.walkT += dt * 2.2;
    }
    this.draw(vx || vy);
  }

  draw(moving) {
    const s = this.sprite;
    // walking uses the painted frames; standing still breathes a little
    const [row, mirrored] = DIR8[this.dir];
    if (moving && !this.dash) {
      const key = 'walk-' + row;
      if (s.anims.currentAnim?.key !== key || !s.anims.isPlaying) {
        // keep the step going when turning, so the legs do not restart
        const prog = s.anims.isPlaying ? s.anims.currentFrame.index - 1 : 0;
        s.play({ key, startFrame: prog });
      }
    } else if (s.anims.isPlaying || s.frame.name !== this.idleFrame()) {
      s.stop(); s.setFrame(this.idleFrame());
    }
    s.setPosition(this.x, this.y);
    s.setFlipX(mirrored);
    s.setAngle(this.swing * this.facing);
    s.setScale(SCALE, SCALE * (moving ? 1 : 1 + Math.sin(this.walkT) * 0.01));
    s.setDepth(this.y);
    this.shadow.setPosition(this.x, this.y - 2).setDepth(this.y - 3);
    this.ring.setPosition(this.x, this.y - 2).setDepth(this.y - 2);
  }

  tryAttack(targets) {
    if (this.dead || this.cd.attack > 0) return;
    this.cd.attack = PLAYER.attackCd;
    this.swingAnim(18);
    slash(this.scene, this.x, this.y, this.facing);
    let hit = false;
    for (const t of targets) {
      if (!t.alive) continue;
      const dx = t.x - this.x;
      const d = groundDist(this.x, this.y, t.x, t.y);
      const inFront = Math.sign(dx) === this.facing || Math.abs(dx) < 40;
      if (d < PLAYER.attackRange && inFront) {
        t.hurt(this.damage(), this);
        hit = true;
      }
    }
    if (hit) this.scene.cameras.main.shake(70, 0.003);
  }

  trySpin(targets) {
    if (this.dead || this.cd.spin > 0) return false;
    this.cd.spin = PLAYER.spinCd;
    ring(this.scene, this.x, this.y, PLAYER.spinRange, COLORS.amber, this.y - 1);
    slash(this.scene, this.x, this.y, 1, COLORS.amber, 95);
    slash(this.scene, this.x, this.y, -1, COLORS.amber, 95);
    this.scene.tweens.add({ targets: this, swing: { from: 0, to: 360 }, duration: 380, onComplete: () => { this.swing = 0; } });
    for (const t of targets) {
      if (t.alive && groundDist(this.x, this.y, t.x, t.y) < PLAYER.spinRange) {
        const dmg = this.damage();
        dmg.amount = Math.round(dmg.amount * 1.4);
        t.hurt(dmg, this);
      }
    }
    this.scene.cameras.main.shake(120, 0.004);
    return true;
  }

  tryDash(move) {
    if (this.dead || this.cd.dash > 0) return false;
    this.cd.dash = PLAYER.dashCd;
    let dx = move.x, dy = move.y;
    if (!dx && !dy) dx = this.facing;
    const len = Math.hypot(dx, dy) || 1;
    const dur = 0.18;
    this.dash = { t: dur, vx: (dx / len) * PLAYER.dashDist / dur, vy: (dy / len) * PLAYER.dashDist / dur * 0.75 };
    this.sprite.setAlpha(0.6);
    this.scene.time.delayedCall((dur + 0.1) * 1000, () => this.sprite.setAlpha(1));
    return true;
  }

  tryPotion() {
    if (this.dead || this.cd.potion > 0 || this.potions <= 0 || this.hp >= this.maxHp) return false;
    this.cd.potion = PLAYER.potionCd;
    this.potions -= 1;
    const heal = Math.round(this.maxHp * 0.5);
    this.hp = Math.min(this.maxHp, this.hp + heal);
    floatText(this.scene, this.x, this.y - 140, '+' + heal, { color: '#7dff9a' });
    sparks(this.scene, this.x, this.y - 60, 0x7dff9a, 14);
    return true;
  }

  swingAnim(deg) {
    this.scene.tweens.add({ targets: this, swing: { from: -deg, to: deg }, duration: 140, yoyo: true, onComplete: () => { this.swing = 0; } });
  }

  hurt(amount) {
    if (this.dead || this.dash) return; // dashing dodges hits
    this.hp = Math.max(0, this.hp - amount);
    floatText(this.scene, this.x, this.y - 150, '-' + amount, { color: '#ff6b5e', size: 24 });
    this.sprite.setTint(0xff7766);
    this.scene.time.delayedCall(120, () => this.sprite.clearTint());
    this.scene.cameras.main.shake(90, 0.004);
    if (this.hp <= 0) this.die();
  }

  die() {
    this.dead = true;
    this.sprite.stop().setFrame(this.idleFrame()).setTint(0x555555);
    this.scene.tweens.add({ targets: this.sprite, angle: 80 * this.facing, alpha: 0.5, duration: 400 });
    this.scene.events.emit('player-died');
    this.scene.time.delayedCall(3000, () => this.respawn());
  }

  respawn() {
    this.dead = false;
    this.hp = this.maxHp;
    this.x = this.home.x; this.y = this.home.y;
    this.sprite.clearTint().setAlpha(1).setAngle(0);
    ring(this.scene, this.x, this.y, 110, COLORS.teal, this.y - 1);
    this.scene.events.emit('player-respawned');
  }

  gainXp(n) {
    this.xp += n;
    floatText(this.scene, this.x + 40, this.y - 120, '+' + n + ' XP', { color: '#ffd76a', size: 20 });
    while (this.xp >= xpNeed(this.level)) {
      this.xp -= xpNeed(this.level);
      this.level += 1;
      this.maxHp += PLAYER.hpPerLevel;
      this.hp = this.maxHp;
      this.potions = PLAYER.potions;
      ring(this.scene, this.x, this.y, 170, COLORS.xp, this.y - 1);
      sparks(this.scene, this.x, this.y - 70, COLORS.xp, 26);
      floatText(this.scene, this.x, this.y - 190, 'لفل جديد! ' + this.level, { color: '#ffd76a', size: 34, rtl: true, pop: true, duration: 1600, rise: 80 });
      this.scene.events.emit('level-up', this.level);
    }
  }

  save() {
    return { level: this.level, xp: this.xp, hp: this.hp, potions: this.potions };
  }
}
