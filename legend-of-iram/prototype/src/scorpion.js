// Giant sand scorpion: wanders, chases the player, telegraphs its sting, then strikes.
import { SCORPION, FONT, COLORS, clampToMap, groundDist, rand, randInt } from './config.js';
import { floatText, sparks } from './fx.js';

const ART_FACING = 1; // the scorpion art looks toward the right of the screen

export class Scorpion {
  constructor(scene, x, y) {
    this.scene = scene;
    this.home = { x, y };
    this.shadow = scene.add.image(x, y, 'soft-shadow').setDisplaySize(130, 42);
    this.sprite = scene.add.image(x, y, 'scorpion').setOrigin(0.5, 0.86).setScale(0.42);
    this.label = scene.add.text(x, y, '', {
      fontFamily: FONT, fontSize: 15, fontStyle: '800', color: '#ffe2b0',
      stroke: '#2a120c', strokeThickness: 4, rtl: true,
    }).setOrigin(0.5, 1);
    this.bar = scene.add.graphics();
    this.spawn(x, y);
  }

  spawn(x, y) {
    this.x = x; this.y = y;
    this.home = { x, y };
    this.level = randInt(1, 3);
    this.maxHp = 50 + this.level * 25;
    this.hp = this.maxHp;
    this.alive = true;
    this.state = 'wander';
    this.t = rand(0.5, 2);
    this.target = { x, y };
    this.facing = Math.random() < 0.5 ? -1 : 1;
    this.walkT = Math.random() * 10;
    this.lastHit = -10;
    this.label.setText('عقرب الرمال  Lv.' + this.level);
    for (const o of [this.sprite, this.shadow, this.label]) o.setVisible(true).setAlpha(0);
    this.scene.tweens.add({ targets: [this.sprite, this.shadow, this.label], alpha: 1, duration: 500 });
    this.sprite.clearTint().setAngle(0);
  }

  update(dt, player) {
    if (!this.alive) return;
    this.t -= dt;
    const d = groundDist(this.x, this.y, player.x, player.y);
    const fromHome = groundDist(this.x, this.y, this.home.x, this.home.y);
    let speed = 0;

    switch (this.state) {
      case 'wander':
        if (player.alive && d < SCORPION.aggro) { this.state = 'chase'; break; }
        if (this.t <= 0) {
          this.t = rand(1.5, 3.5);
          const p = clampToMap(this.home.x + rand(-160, 160), this.home.y + rand(-80, 80), 1.5);
          this.target = p;
        }
        speed = SCORPION.speed * 0.45;
        break;
      case 'chase':
        if (!player.alive || fromHome > SCORPION.leash) { this.state = 'return'; break; }
        this.target = { x: player.x, y: player.y };
        if (d < SCORPION.reach * 0.85) {
          this.state = 'windup';
          this.t = SCORPION.windup;
          this.sprite.setTint(0xff9b5a);
        }
        speed = SCORPION.speed;
        break;
      case 'windup':
        this.sprite.x = this.x + Math.sin(this.scene.time.now / 25) * 3;
        if (this.t <= 0) {
          this.sprite.clearTint();
          this.lunge();
          if (player.alive && groundDist(this.x, this.y, player.x, player.y) < SCORPION.reach) {
            player.hurt(randInt(7, 11) + this.level * 3);
          }
          this.state = 'recover';
          this.t = SCORPION.recover;
        }
        break;
      case 'recover':
        if (this.t <= 0) this.state = 'chase';
        break;
      case 'return':
        this.target = this.home;
        speed = SCORPION.speed * 1.3;
        this.hp = Math.min(this.maxHp, this.hp + this.maxHp * dt * 0.5);
        if (fromHome < 20) this.state = 'wander';
        break;
    }

    if (speed) {
      const dx = this.target.x - this.x, dy = (this.target.y - this.y) * 2;
      const len = Math.hypot(dx, dy);
      if (len > 6) {
        const nx = this.x + (dx / len) * speed * dt;
        const ny = this.y + (dy / len) * speed * dt * 0.5;
        const p = this.scene.resolveCollision(nx, ny, 34);
        this.x = p.x; this.y = p.y;
        if (Math.abs(dx) > 4) this.facing = Math.sign(dx);
        this.walkT += dt * 14;
      }
    }
    this.draw(speed > 0);
  }

  lunge() {
    const s = this.sprite;
    this.scene.tweens.add({ targets: s, scaleX: 0.47, scaleY: 0.38, duration: 90, yoyo: true });
  }

  draw(moving) {
    const s = this.sprite;
    if (this.state !== 'windup') s.x = this.x;
    s.y = this.y - (moving ? Math.abs(Math.sin(this.walkT)) * 2 : 0);
    s.setFlipX(this.facing !== ART_FACING).setDepth(this.y);
    this.shadow.setPosition(this.x, this.y - 4).setDepth(this.y - 3);
    this.label.setPosition(this.x, this.y - 118).setDepth(this.y + 1);

    const b = this.bar.clear().setDepth(this.y + 1);
    if (this.hp < this.maxHp) {
      const w = 84, h = 9, x = this.x - w / 2, y = this.y - 112;
      b.fillStyle(0x000000, 0.6).fillRoundedRect(x - 2, y - 2, w + 4, h + 4, 4);
      b.fillStyle(COLORS.hp, 1).fillRoundedRect(x, y, w * (this.hp / this.maxHp), h, 3);
    }
  }

  hurt({ amount, crit }, player) {
    if (!this.alive) return;
    this.hp -= amount;
    if (this.state === 'wander' || this.state === 'return') this.state = 'chase';
    floatText(this.scene, this.x + rand(-15, 15), this.y - 130, (crit ? 'CRIT! ' : '') + amount, {
      color: crit ? '#ffd24a' : '#ffffff', size: crit ? 32 : 26, pop: crit,
    });
    sparks(this.scene, this.x, this.y - 40, crit ? COLORS.amber : 0xffffff, crit ? 14 : 7, this.y + 2);
    this.sprite.setTintFill(0xffffff);
    this.scene.time.delayedCall(70, () => this.alive && this.sprite.clearTint());
    // knock back a little
    const dir = Math.sign(this.x - player.x) || 1;
    const p = this.scene.resolveCollision(this.x + dir * 10, this.y, 34);
    this.x = p.x; this.y = p.y;
    if (this.hp <= 0) this.die(player);
  }

  die(player) {
    this.alive = false;
    this.bar.clear();
    this.sprite.setTint(0x6b4a33);
    sparks(this.scene, this.x, this.y - 40, COLORS.teal, 20, this.y + 2);
    this.scene.tweens.add({
      targets: [this.sprite, this.shadow, this.label], alpha: 0, duration: 700, delay: 200,
      onComplete: () => [this.sprite, this.shadow, this.label].forEach((o) => o.setVisible(false)),
    });
    this.scene.tweens.add({ targets: this.sprite, angle: 160 * this.facing, scaleY: 0.3, duration: 400 });
    player.gainXp(20 + this.level * 12);
    this.scene.events.emit('enemy-killed');
    this.scene.time.delayedCall(SCORPION.respawn * 1000, () => {
      const p = this.scene.randomSpawnPoint();
      this.spawn(p.x, p.y);
    });
  }
}
