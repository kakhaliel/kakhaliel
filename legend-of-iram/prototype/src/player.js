// The knight the player controls.
import { PLAYER, COLORS, xpNeed, clampToMap, groundDist, rand } from './config.js';
import { floatText, slash, ring, sparks } from './fx.js';

const ART_FACING = -1; // the knight art looks toward the left of the screen
const SCALE = 0.48;
const IDLE_FRAME = 2; // the 'passing' pose, both feet under the body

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
    this.facing = 1;
    this.dead = false;
    this.cd = { attack: 0, spin: 0, dash: 0, potion: 0 };
    this.dash = null;
    this.walkT = 0;
    this.swing = 0;

    this.shadow = scene.add.ellipse(x, y, 70, 24, 0x000000, 0.28);
    if (!scene.anims.exists('knight-walk')) {
      scene.anims.create({ key: 'knight-walk', frames: scene.anims.generateFrameNumbers('knight-walk', { start: 0, end: 7 }), frameRate: 11, repeat: -1 });
    }
    this.sprite = scene.add.sprite(x, y, 'knight-walk', IDLE_FRAME).setOrigin(0.5, 0.93).setScale(SCALE);
    this.ring = scene.add.ellipse(x, y, 92, 34).setStrokeStyle(3, COLORS.teal, 0.55);
  }

  get alive() { return !this.dead; }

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
      this.walkT += dt * 11;
    } else {
      this.walkT += dt * 2.2;
    }
    this.draw(vx || vy);
  }

  draw(moving) {
    const s = this.sprite;
    // walking uses the painted frames; standing still breathes a little
    if (moving && !this.dash) {
      if (s.anims.currentAnim?.key !== 'knight-walk' || !s.anims.isPlaying) s.play('knight-walk', true);
    } else if (s.anims.isPlaying) {
      s.stop(); s.setFrame(IDLE_FRAME);
    }
    s.setPosition(this.x, this.y);
    s.setFlipX(this.facing !== ART_FACING);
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
    this.sprite.stop().setFrame(IDLE_FRAME).setTint(0x555555);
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
