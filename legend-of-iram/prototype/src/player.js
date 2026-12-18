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
// assets/knight-attack.webp has the same rows; its cells are bigger so the
// sword fits, so its ground point sits at a different height in the frame
const ORIGIN = { 'knight-walk': 0.93, 'knight-idle': 0.93, 'knight-attack': 0.937, 'knight-death': 0.937 };
// assets/knight-death.webp: same 5 rows, 6 frames each, wide cells for the fall
// assets/knight-idle.webp: same rows and cell as the walk. Only the frames
// where the head stays level are used, played forward and back.
const IDLE_SEQ = { s: [0, 2, 4, 6, 7], sw: [0, 1, 2, 3, 4, 5, 6, 7], w: [0, 2, 4, 6, 7], nw: [0, 2, 3, 6, 7], n: [0, 1, 3, 5, 7] };
const ATTACK_FPS = 18;
// The walk art covers about 92 px of ground per cycle (two steps, measured on
// the side view) at 11 frames a second, so the legs match a ground speed of:
const STRIDE_SPEED = 92 * 11 / 8;

// The stick gives a direction on the screen. On the ground, up and down the
// screen count double (the isometric view squashes depth by half), so work in
// ground terms: the same speed every way, and art picked by ground direction.
function screenDirToGround(x, y) {
  const gx = x, gy = y * 2, l = Math.hypot(gx, gy) || 1;
  return { x: gx / l, y: gy / l };
}
const IMPACT_FRAME = 4; // 0-based frame where the blade lands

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

    this.shadow = scene.add.image(x, y, 'soft-shadow').setDisplaySize(92, 32);
    ROWS.forEach((d, r) => {
      if (!scene.anims.exists('walk-' + d)) {
        scene.anims.create({ key: 'walk-' + d, frames: scene.anims.generateFrameNumbers('knight-walk', { start: r * 8, end: r * 8 + 7 }), frameRate: 11, repeat: -1 });
      }
    });
    ROWS.forEach((d, r) => {
      if (!scene.anims.exists('attack-' + d)) {
        scene.anims.create({ key: 'attack-' + d, frames: scene.anims.generateFrameNumbers('knight-attack', { start: r * 8, end: r * 8 + 7 }), frameRate: ATTACK_FPS, repeat: 0 });
      }
    });
    ROWS.forEach((d, r) => {
      if (!scene.anims.exists('idle-' + d)) {
        scene.anims.create({ key: 'idle-' + d, frames: scene.anims.generateFrameNumbers('knight-idle', { frames: IDLE_SEQ[d].map((i) => r * 8 + i) }), frameRate: 5, repeat: -1, yoyo: true });
      }
    });
    ROWS.forEach((d, r) => {
      if (!scene.anims.exists('death-' + d)) {
        scene.anims.create({ key: 'death-' + d, frames: scene.anims.generateFrameNumbers('knight-death', { start: r * 6, end: r * 6 + 5 }), frameRate: 8, repeat: 0 });
      }
    });
    this.attacking = false;
    this.dir = 1; // index into DIR8; starts facing down-right
    this.sprite = scene.add.sprite(x, y, 'knight-walk', this.idleFrame()).setOrigin(0.5, 0.93).setScale(SCALE);
    this.ring = scene.add.ellipse(x, y, 92, 34).setStrokeStyle(3, COLORS.teal, 0.55);
  }

  get alive() { return !this.dead; }

  idleFrame() { return ROWS.indexOf(DIR8[this.dir][0]) * 8 + IDLE_FRAME; }

  // Pick one of 8 directions from a ground direction, with a little stickiness
  // at the sector edges so the art does not flicker between two rows.
  aim(mx, my) {
    const a = (Math.atan2(my, mx) * 180 / Math.PI + 360) % 360;
    const centre = this.dir * 45;
    const off = Math.abs(((a - centre + 540) % 360) - 180);
    if (off > 22.5 + 5) this.dir = Math.round(a / 45) % 8;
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
    } else if (this.attacking) {
      // planted while the sword swings
    } else if (move.x || move.y) {
      const mag = Math.min(1, Math.hypot(move.x, move.y));
      const g = screenDirToGround(move.x, move.y);
      vx = g.x * mag * PLAYER.speed;
      vy = (g.y * mag * PLAYER.speed) / 2;
      this.groundSpeed = mag * PLAYER.speed;
      this.aim(g.x, g.y);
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
    const [row, mirrored] = DIR8[this.dir];
    if (this.attacking) {
      // the attack animation runs by itself until it ends
    } else if (moving && !this.dash) {
      const key = 'walk-' + row;
      if (s.anims.currentAnim?.key !== key || !s.anims.isPlaying) {
        // keep the step going when turning, so the legs do not restart
        const prog = s.anims.isPlaying ? s.anims.currentFrame.index - 1 : 0;
        s.play({ key, startFrame: prog });
      }
      // legs keep pace with the ground: no sliding at any stick strength
      s.anims.timeScale = Phaser.Math.Clamp((this.groundSpeed || PLAYER.speed) / STRIDE_SPEED, 0.5, 2);
    } else if (this.dash) {
      if (s.anims.isPlaying || s.texture.key !== 'knight-walk') { s.stop(); s.setTexture('knight-walk', this.idleFrame()); }
    } else {
      // standing still: breathe, the cape moves in the wind
      const key = 'idle-' + row;
      if (s.anims.currentAnim?.key !== key || !s.anims.isPlaying) { s.anims.timeScale = 1; s.play(key); }
    }
    s.setOrigin(0.5, ORIGIN[s.texture.key]);
    s.setPosition(this.x, this.y);
    s.setFlipX(mirrored);
    s.setAngle(this.swing * this.facing);
    s.setScale(SCALE);
    s.setDepth(this.y);
    this.shadow.setPosition(this.x, this.y - 2).setDepth(this.y - 3);
    this.ring.setPosition(this.x, this.y - 2).setDepth(this.y - 2);
  }

  tryAttack(targets) {
    if (this.dead || this.cd.attack > 0) return;
    this.cd.attack = PLAYER.attackCd;
    // turn toward the nearest enemy in reach, so a tap on a phone just works
    let near = null, nd = PLAYER.attackRange * 1.4;
    for (const t of targets) {
      const d = t.alive && groundDist(this.x, this.y, t.x, t.y);
      if (d && d < nd) { nd = d; near = t; }
    }
    if (near) {
      const dx = near.x - this.x, dy = near.y - this.y;
      this.dir = Math.round(((Math.atan2(dy * 2, dx) * 180 / Math.PI + 360) % 360) / 45) % 8;
      if (Math.abs(dx) > 5) this.facing = Math.sign(dx);
    }
    this.attacking = true;
    const s = this.sprite;
    s.anims.timeScale = 1;
    s.play('attack-' + DIR8[this.dir][0]);
    s.setFlipX(DIR8[this.dir][1]);
    s.once('animationcomplete', () => { this.attacking = false; });
    // damage lands with the blade, not with the button press
    const dirA = this.dir * Math.PI / 4;
    this.scene.time.delayedCall(IMPACT_FRAME / ATTACK_FPS * 1000, () => {
      if (this.dead) return;
      slash(this.scene, this.x, this.y, Math.cos(dirA) >= 0 ? 1 : -1);
      let hit = false;
      for (const t of targets) {
        if (!t.alive) continue;
        const dx = t.x - this.x, dy = t.y - this.y;
        const d = groundDist(this.x, this.y, t.x, t.y);
        const inFront = dx * Math.cos(dirA) + dy * 2 * Math.sin(dirA) > -20 || d < 45;
        if (d < PLAYER.attackRange && inFront) {
          t.hurt(this.damage(), this);
          hit = true;
        }
      }
      if (hit) this.scene.cameras.main.shake(70, 0.003);
    });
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
    this.attacking = false; // a dash cancels the swing
    this.cd.dash = PLAYER.dashCd;
    let dx = move.x, dy = move.y;
    if (!dx && !dy) dx = this.facing;
    const len = Math.hypot(dx, dy) || 1;
    const dur = 0.18;
    const g = screenDirToGround(dx / len, dy / len);
    this.dash = { t: dur, vx: g.x * PLAYER.dashDist / dur, vy: (g.y * PLAYER.dashDist / dur) / 2 };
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
    this.attacking = false;
    this.swing = 0;
    const [row, mirrored] = DIR8[this.dir];
    // falls in the direction he was facing and stays down on the last frame
    this.sprite.anims.timeScale = 1;
    this.sprite.setAngle(0).setFlipX(mirrored).setOrigin(0.5, ORIGIN['knight-death']).play('death-' + row);
    this.scene.time.delayedCall(1600, () => { if (this.dead) this.scene.tweens.add({ targets: this.sprite, alpha: 0.55, duration: 700 }); });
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
