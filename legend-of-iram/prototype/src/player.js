// The knight the player controls.
import { FONT, PLAYER, COLORS, xpNeed, clampToMap, groundDist, rand, asset } from './config.js?v=4';
import { floatText, ring, sparks, playFx, hitStop } from './fx.js?v=4';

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
// Skill sheets (assets/knight-<name>.webp): one row each, drawn facing down-left
// (thrust-w: facing left); the right side is the same art mirrored.
// [frame width, frame height, origin x, origin y, frames, frames per second]
const POSES = {
  spin: [265, 314, 0.499, 0.984, 8, 22],
  slam: [258, 340, 0.583, 0.984, 8, 13.3], // sword hits the ground on frame 5, at 0.3 s
  shield: [225, 357, 0.434, 0.986, 8, 12],  // shield blazes on frame 4
  'thrust-sw': [380, 313, 0.634, 0.984, 6, 20],
  'thrust-w': [368, 313, 0.652, 0.984, 6, 20],
};
export function loadPoses(scene) {
  for (const [k, p] of Object.entries(POSES)) {
    scene.load.spritesheet('knight-' + k, asset('knight-' + k), { frameWidth: p[0], frameHeight: p[1] });
  }
}

export class Player {
  constructor(scene, x, y, save = {}) {
    this.scene = scene;
    this.x = x; this.y = y;
    this.home = { x, y };
    this.name = save.name || 'فارس';
    this.level = save.level || 1;
    this.xp = save.xp || 0;
    this.maxHp = PLAYER.baseHp + (this.level - 1) * PLAYER.hpPerLevel;
    this.hp = save.hp ? Math.min(save.hp, this.maxHp) : this.maxHp;
    this.potions = save.potions ?? PLAYER.potions;
    this.facing = -1;
    this.dead = false;
    this.cd = { attack: 0, spin: 0, dash: 0, slam: 0, shield: 0, potion: 0 };
    this.dash = null;
    this.pose = null; // a skill animation playing: { key, flip }
    this.shieldT = 0;
    this.shieldFx = null;
    this.walkT = 0;
    this.swing = 0;

    this.shadow = scene.add.image(x, y, 'soft-shadow').setDisplaySize(92, 32);
    // the hero's name floats over the head, as in the old online RPGs
    this.nameTag = scene.add.text(x, y, this.name, {
      fontFamily: FONT, fontSize: 16, fontStyle: '800', color: '#fff0c8',
      stroke: '#1b1008', strokeThickness: 4, rtl: true,
    }).setOrigin(0.5, 1);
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
    this.ring = scene.add.ellipse(x, y, 92, 34).setStrokeStyle(2.5, COLORS.gold, 0.5);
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
    if (this.shieldT > 0) {
      this.shieldT -= dt;
      if (this.shieldT <= 0) this.dropShield();
    }

    // safety net: no skill animation lasts 2.5 s, so one that does was cut off; free the hero
    const now = this.scene.time.now;
    if (this.pose && now - this.pose.at > 2500) {
      this.pose = null;
      this.attacking = false;
    }
    if (this.attacking && !this.pose && now - (this.attackAt || 0) > 1500) this.attacking = false;

    let vx = 0, vy = 0;
    if (this.dash) {
      const d = this.dash;
      d.t -= dt;
      vx = d.vx; vy = d.vy;
      if (d.t <= 0) this.dash = null;
      // the thrust: every enemy the knight passes through takes one hit
      for (const t of d.targets) {
        if (t.alive && !d.hit.has(t) && groundDist(this.x, this.y, t.x, t.y) < 70) {
          d.hit.add(t);
          this.strike(t, PLAYER.dashMult, { knock: 26, stop: 70 });
        }
      }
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
    if (this.pose) {
      // a skill animation runs by itself until it ends
    } else if (this.attacking) {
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
    if (this.pose) {
      const p = POSES[this.pose.name];
      s.setOrigin(this.pose.flip ? 1 - p[2] : p[2], p[3]).setFlipX(this.pose.flip);
    } else {
      s.setOrigin(0.5, ORIGIN[s.texture.key]).setFlipX(mirrored);
    }
    s.setPosition(this.x, this.y);
    s.setAngle(0);
    s.setScale(SCALE);
    s.setDepth(this.y);
    if (this.shieldFx) this.shieldFx.setPosition(this.x, this.y).setDepth(this.y + 2);
    this.shadow.setPosition(this.x, this.y - 2).setDepth(this.y - 3);
    this.nameTag.setPosition(this.x, this.y - 158).setDepth(this.y + 4).setAlpha(this.dead ? 0.4 : 1);
    this.ring.setPosition(this.x, this.y - 2).setDepth(this.y - 2);
  }

  tryAttack(targets) {
    if (this.dead || this.pose || this.cd.attack > 0) return;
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
    this.attackAt = this.scene.time.now;
    const s = this.sprite;
    s.anims.timeScale = 1;
    s.play('attack-' + DIR8[this.dir][0]);
    s.setFlipX(DIR8[this.dir][1]);
    s.once('animationcomplete', () => { this.attacking = false; });
    // damage lands with the blade, not with the button press
    const dirA = this.dir * Math.PI / 4;
    this.scene.time.delayedCall(IMPACT_FRAME / ATTACK_FPS * 1000, () => {
      if (this.dead) return;
      // the painted crescent, bulging toward the swing, in front of the chest
      const sx = Math.cos(dirA), sy = Math.sin(dirA) / 2;
      const ang = Math.atan2(sy, sx) * 180 / Math.PI + 180;
      playFx(this.scene, 'slash', this.x + sx * 46, this.y - 58 + sy * 46, {
        scale: 0.72, scaleY: 0.6, angle: ang, depth: sy < -0.05 ? this.y - 1 : this.y + 5,
      });
      for (const t of targets) {
        if (!t.alive) continue;
        const dx = t.x - this.x, dy = t.y - this.y;
        const d = groundDist(this.x, this.y, t.x, t.y);
        const inFront = dx * Math.cos(dirA) + dy * 2 * Math.sin(dirA) > -20 || d < 45;
        if (d < PLAYER.attackRange && inFront) this.strike(t, PLAYER.attackMult, { knock: 14, stop: 55, shake: 0.003 });
      }
    });
  }

  trySpin(targets) {
    if (this.dead || this.pose || this.cd.spin > 0) return false;
    this.cd.spin = PLAYER.spinCd;
    this.playPose('spin');
    playFx(this.scene, 'spin', this.x, this.y - 34, { scale: 0.9, depth: this.y + 2 });
    for (const t of targets) {
      if (t.alive && groundDist(this.x, this.y, t.x, t.y) < PLAYER.spinRange) {
        this.strike(t, PLAYER.spinMult, { knock: 30, stop: 70, shake: 0.005 });
      }
    }
    return true;
  }

  // Play one of the skill animations; the knight is planted until it ends.
  playPose(name, opts = {}) {
    const s = this.sprite, key = 'knight-' + name;
    if (!this.scene.anims.exists(key)) {
      const p = POSES[name];
      this.scene.anims.create({ key, frames: this.scene.anims.generateFrameNumbers(key, { start: 0, end: p[4] - 1 }), frameRate: p[5], repeat: 0 });
    }
    // the art faces left: mirror it when the knight faces the right half
    const a = this.dir * Math.PI / 4;
    const flip = Math.cos(a) > 0.01 || (Math.abs(Math.cos(a)) <= 0.01 && this.facing > 0);
    const pose = { name, flip, at: this.scene.time.now };
    this.pose = pose;
    this.attacking = true;
    s.anims.timeScale = 1;
    s.play({ key, startFrame: opts.startFrame || 0 });
    s.once('animationcomplete-' + key, () => {
      if (this.pose !== pose) return; // a newer move took over
      this.pose = null;
      this.attacking = false;
    });
  }

  // One blow on one enemy: damage, painted impact, a push away, a short freeze.
  strike(t, mult, { knock = 14, stop = 55, shake = 0 } = {}) {
    const dmg = this.damage();
    dmg.amount = Math.round(dmg.amount * mult);
    const gx = t.x - this.x, gy = (t.y - this.y) * 2, l = Math.hypot(gx, gy) || 1;
    t.hurt(dmg, this, { x: gx / l * (dmg.crit ? knock * 1.6 : knock), y: gy / l * (dmg.crit ? knock * 1.6 : knock) / 2 });
    playFx(this.scene, 'impact', t.x + rand(-8, 8), t.y - 42 + rand(-8, 8), {
      scale: dmg.crit ? 1 : 0.7, angle: rand(0, 360), depth: t.y + 6,
    });
    hitStop(this.scene, dmg.crit ? stop + 35 : stop);
    if (shake || dmg.crit) this.scene.cameras.main.shake(dmg.crit ? 110 : 70, dmg.crit ? 0.006 : shake);
  }

  // Ground slam: a short jump, then the sword comes down and the sand cracks.
  trySlam(targets) {
    if (this.dead || this.pose || this.cd.slam > 0 || this.dash) return false;
    this.cd.slam = PLAYER.slamCd;
    const LAND = 0.3; // the painted jump lands on frame 5
    this.playPose('slam');
    this.scene.time.delayedCall(LAND * 1000, () => {
      if (this.dead) return;
      // the cracks stay on the ground a moment, then fade
      const crack = playFx(this.scene, 'slam', this.x, this.y, { scale: 0.82, depth: -12, keep: true });
      crack.once('animationcomplete', () => this.scene.tweens.add({ targets: crack, alpha: 0, delay: 900, duration: 900, onComplete: () => crack.destroy() }));
      sparks(this.scene, this.x, this.y - 10, COLORS.amber, 12, this.y + 3);
      this.scene.cameras.main.shake(220, 0.011);
      for (const t of targets) {
        if (t.alive && groundDist(this.x, this.y, t.x, t.y) < PLAYER.slamRange) {
          this.strike(t, PLAYER.slamMult, { knock: 44, stop: 110 });
        }
      }
      hitStop(this.scene, 90);
    });
    return true;
  }

  // Sun shield: a dome of light that stops most of the damage for a few seconds.
  tryShield() {
    if (this.dead || this.pose || this.cd.shield > 0) return false;
    this.cd.shield = PLAYER.shieldCd;
    this.dropShield(true);
    this.shieldT = PLAYER.shieldTime;
    this.playPose('shield');
    // the dome rises when the sun on the shield blazes (frame 4)
    this.scene.time.delayedCall(3 / POSES.shield[5] * 1000, () => {
      if (this.dead || this.shieldT <= 0 || this.shieldFx) return;
      // tall enough to close over the helmet: the art's dome is flatter than the knight
      const fx = playFx(this.scene, 'shield', this.x, this.y, { scale: 1.0, scaleY: 1.3, keep: true, depth: this.y + 2 });
      fx.once('animationcomplete', () => {
        if (this.shieldFx !== fx) return;
        fx.setFrame(3);
        this.shieldPulse = this.scene.tweens.add({ targets: fx, alpha: { from: 0.8, to: 0.5 }, duration: 600, yoyo: true, repeat: -1 });
      });
      this.shieldFx = fx;
    });
    return true;
  }

  dropShield(now = false) {
    const fx = this.shieldFx;
    this.shieldT = 0;
    if (!fx) return;
    this.shieldFx = null;
    if (this.shieldPulse) { this.shieldPulse.remove(); this.shieldPulse = null; }
    if (now) { fx.destroy(); return; }
    this.scene.tweens.add({ targets: fx, alpha: 0, scaleX: 0.9, scaleY: 1.15, duration: 250, onComplete: () => fx.destroy() });
  }

  tryDash(move, targets = []) {
    if (this.dead || this.cd.dash > 0) return false;
    this.attacking = false; // a dash cancels the swing
    this.cd.dash = PLAYER.dashCd;
    let dx = move.x, dy = move.y;
    if (!dx && !dy) { const a = this.dir * Math.PI / 4; dx = Math.cos(a); dy = Math.sin(a) / 2; }
    const len = Math.hypot(dx, dy) || 1;
    const dur = 0.18;
    const g = screenDirToGround(dx / len, dy / len);
    this.aim(g.x, g.y);
    // lunge: the front art going down, the side art going sideways or up
    const row = DIR8[this.dir][0];
    this.playPose(row === 's' || row === 'sw' ? 'thrust-sw' : 'thrust-w', { startFrame: 1 });
    this.dash = { t: dur, vx: g.x * PLAYER.dashDist / dur, vy: (g.y * PLAYER.dashDist / dur) / 2, targets, hit: new Set() };
    // dust kicked up behind: the art trails to the right of a body moving left
    const sx = g.x, sy = g.y / 2, phi = Math.atan2(sy, sx) * 180 / Math.PI;
    const right = sx > 0;
    const trail = { scale: 1.05, flipX: right, angle: right ? phi : phi - 180, originX: right ? 0.96 : 0.04, depth: this.y - 1 };
    playFx(this.scene, 'dash', this.x, this.y - 6, trail);
    // sand on sand hardly shows: a light copy on top makes the dust catch the sun
    playFx(this.scene, 'dash', this.x, this.y - 6, { ...trail, add: true, alpha: 0.55 });
    return true;
  }

  tryPotion() {
    if (this.dead || this.cd.potion > 0 || this.potions <= 0 || this.hp >= this.maxHp) return false;
    this.cd.potion = PLAYER.potionCd;
    this.potions -= 1;
    const heal = Math.round(this.maxHp * PLAYER.potionHeal);
    this.hp = Math.min(this.maxHp, this.hp + heal);
    floatText(this.scene, this.x, this.y - 140, '+' + heal, { color: '#7dff9a' });
    sparks(this.scene, this.x, this.y - 60, 0x7dff9a, 14);
    return true;
  }


  hurt(amount) {
    if (this.dead || this.dash) return; // dashing dodges hits
    if (this.shieldT > 0) {
      amount = Math.max(1, Math.round(amount * (1 - PLAYER.shieldCut)));
      if (this.shieldFx) { this.shieldFx.setTintFill(0xffffff); this.scene.time.delayedCall(60, () => this.shieldFx?.clearTint()); }
    }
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
    this.pose = null;
    this.dropShield(true);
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
      this.levelUpFx();
      this.scene.events.emit('level-up', this.level);
    }
  }

  // A pillar of gold light rises from a ring of runes under the hero's feet.
  levelUpFx() {
    const sc = this.scene, x = this.x, y = this.y;
    const pillar = playFx(sc, 'levelup', x, y, { scale: 1.15, depth: y + 3, alpha: 0.85 });
    pillar.on('animationupdate', () => pillar.setPosition(this.x, this.y).setDepth(this.y + 3));
    // a softer copy behind the hero, so the light wraps round him instead of only covering him
    const back = playFx(sc, 'levelup', x, y, { scale: 1.5, depth: y - 1, alpha: 0.4 });
    back.on('animationupdate', () => back.setPosition(this.x, this.y).setDepth(this.y - 1));
    sc.time.delayedCall(300, () => sparks(sc, this.x, this.y - 90, COLORS.gold, 30));
    this.sprite.setTint(0xfff1c0);
    sc.time.delayedCall(700, () => this.sprite.clearTint());
  }

  save() {
    return { name: this.name, level: this.level, xp: this.xp, hp: this.hp, potions: this.potions };
  }
}
