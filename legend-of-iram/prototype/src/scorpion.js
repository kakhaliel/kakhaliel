// Giant sand scorpion: wanders, chases the player, telegraphs its sting, then strikes.
import { SCORPION, FONT, COLORS, clampToMap, groundDist, rand, randInt } from './config.js?v=4';
import { floatText, sparks } from './fx.js?v=4';

// Sheets: row 0 = three-quarter front view facing down-left, row 1 = side view facing left.
// Facing right is the same art mirrored. Death has the front view only.
const VIEWS = ['front', 'side'];
const SCALE = 0.6;
const ORIGIN = { 'scorpion-walk': [0.528, 0.972], 'scorpion-attack': [0.538, 0.955], 'scorpion-death': [0.53, 0.909] };
const WALK_FPS = 12;
const STRIDE_SPEED = 78; // ground px/s at which the legs play at WALK_FPS
const STING_FRAME = 4;   // stinger hits on the 5th attack frame

function makeAnims(scene) {
  if (scene.anims.exists('scorp-walk-front')) return;
  VIEWS.forEach((v, row) => {
    scene.anims.create({ key: 'scorp-walk-' + v, frameRate: WALK_FPS, repeat: -1,
      frames: scene.anims.generateFrameNumbers('scorpion-walk', { start: row * 8, end: row * 8 + 7 }) });
    scene.anims.create({ key: 'scorp-attack-' + v, frameRate: STING_FRAME / SCORPION.windup, repeat: 0,
      frames: scene.anims.generateFrameNumbers('scorpion-attack', { start: row * 8, end: row * 8 + 7 }) });
  });
  scene.anims.create({ key: 'scorp-death', frameRate: 9, repeat: 0,
    frames: scene.anims.generateFrameNumbers('scorpion-death', { start: 0, end: 5 }) });
}

export class Scorpion {
  constructor(scene, x, y) {
    this.scene = scene;
    this.home = { x, y };
    this.shadow = scene.add.image(x, y, 'soft-shadow').setDisplaySize(130, 42);
    makeAnims(scene);
    this.sprite = scene.add.sprite(x, y, 'scorpion-walk', 0).setScale(SCALE);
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
    this.view = 'front';
    this.speedNow = 0;
    this.lastHit = -10;
    this.label.setText('عقرب الرمال  Lv.' + this.level);
    for (const o of [this.sprite, this.shadow, this.label]) o.setVisible(true).setAlpha(0);
    this.scene.tweens.add({ targets: [this.sprite, this.shadow, this.label], alpha: 1, duration: 500 });
    this.sprite.clearTint().setAngle(0);
    this.sprite.anims.stop();
    this.sprite.setTexture('scorpion-walk', 0);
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
          this.face(player.x - this.x, player.y - this.y);
          this.sprite.setTint(0xffc9a0);
          this.sprite.anims.timeScale = 1;
          this.sprite.play('scorp-attack-' + this.view);
        }
        speed = SCORPION.speed;
        break;
      case 'windup':
        if (this.t <= 0) {
          this.sprite.clearTint();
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
        this.face(dx, dy / 2);
      } else speed = 0;
    }
    this.speedNow = speed;
    this.draw(speed > 0);
  }

  // pick the view from the ground-space direction; the art faces left, so right is mirrored
  face(dx, dy) {
    const gx = dx, gy = dy * 2;
    if (Math.abs(gx) > 4) this.facing = gx > 0 ? 1 : -1;
    const down = Math.atan2(gy, Math.abs(gx)) * 180 / Math.PI; // 90 = straight down the screen
    // hysteresis so the view does not flicker around the boundary
    const edge = this.view === 'front' ? 17 : 27;
    this.view = down > edge ? 'front' : 'side';
  }

  draw(moving) {
    const s = this.sprite;
    const attacking = this.state === 'windup' || (s.anims.isPlaying && s.anims.currentAnim?.key.startsWith('scorp-attack'));
    if (!attacking) {
      if (moving) {
        const key = 'scorp-walk-' + this.view;
        if (s.anims.currentAnim?.key !== key || !s.anims.isPlaying) s.play({ key, startFrame: Math.floor(Math.random() * 8) });
        s.anims.timeScale = Phaser.Math.Clamp(this.speedNow / STRIDE_SPEED, 0.5, 2);
      } else if (s.anims.isPlaying || s.texture.key !== 'scorpion-walk') {
        s.anims.stop();
        s.setTexture('scorpion-walk', this.view === 'front' ? 0 : 8);
      } else if (s.frame.name !== (this.view === 'front' ? 0 : 8)) {
        s.setFrame(this.view === 'front' ? 0 : 8);
      }
    }
    const o = ORIGIN[s.texture.key];
    s.setOrigin(o[0], o[1]);
    s.setPosition(this.x, this.y);
    s.setFlipX(this.facing > 0).setDepth(this.y);
    this.shadow.setPosition(this.x, this.y - 4).setDepth(this.y - 3);
    this.label.setPosition(this.x, this.y - 142).setDepth(this.y + 1);

    const b = this.bar.clear().setDepth(this.y + 1);
    if (this.hp < this.maxHp) {
      const w = 84, h = 9, x = this.x - w / 2, y = this.y - 136;
      b.fillStyle(0x000000, 0.6).fillRoundedRect(x - 2, y - 2, w + 4, h + 4, 4);
      b.fillStyle(COLORS.hp, 1).fillRoundedRect(x, y, w * (this.hp / this.maxHp), h, 3);
    }
  }

  hurt({ amount, crit }, player, knock = null) {
    if (!this.alive) return;
    this.hp -= amount;
    if (this.state === 'wander' || this.state === 'return') this.state = 'chase';
    floatText(this.scene, this.x + rand(-15, 15), this.y - 160, (crit ? 'CRIT! ' : '') + amount, {
      color: crit ? '#ffd24a' : '#ffffff', size: crit ? 32 : 26, pop: crit,
    });
    sparks(this.scene, this.x, this.y - 40, crit ? COLORS.amber : 0xffffff, crit ? 14 : 7, this.y + 2);
    this.sprite.setTintFill(0xffffff);
    this.scene.time.delayedCall(70, () => this.alive && this.sprite.clearTint());
    // pushed away from the blow, over a few frames
    const k = knock || { x: (Math.sign(this.x - player.x) || 1) * 10, y: 0 };
    const o = { t: 0 }, sx = this.x, sy = this.y;
    this.scene.tweens.add({ targets: o, t: 1, duration: 140, ease: 'Quad.easeOut', onUpdate: () => {
      const p = this.scene.resolveCollision(sx + k.x * o.t, sy + k.y * o.t, 34);
      this.x = p.x; this.y = p.y;
      if (this.alive) { this.draw(false); return; }
      // dead: slide the body without touching its death animation
      this.sprite.setPosition(this.x, this.y).setDepth(this.y);
      this.shadow.setPosition(this.x, this.y - 4);
    } });
    if (this.hp <= 0) this.die(player);
  }

  die(player) {
    this.alive = false;
    this.bar.clear();
    const s = this.sprite;
    s.clearTint();
    s.anims.timeScale = 1;
    s.play('scorp-death');
    const o = ORIGIN['scorpion-death'];
    s.setOrigin(o[0], o[1]).setFlipX(this.facing > 0);
    sparks(this.scene, this.x, this.y - 40, COLORS.teal, 20, this.y + 2);
    this.scene.tweens.add({ targets: this.label, alpha: 0, duration: 300 });
    this.scene.tweens.add({
      targets: [s, this.shadow], alpha: 0, duration: 900, delay: 1600,
      onComplete: () => [s, this.shadow, this.label].forEach((o) => o.setVisible(false)),
    });
    player.gainXp(20 + this.level * 12);
    this.scene.events.emit('enemy-killed');
    this.scene.time.delayedCall(SCORPION.respawn * 1000, () => {
      const p = this.scene.randomSpawnPoint();
      this.spawn(p.x, p.y);
    });
  }
}
