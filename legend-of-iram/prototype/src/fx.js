// Visual effects: floating numbers, sword slashes, bursts.
import { FONT, COLORS, asset } from './config.js?v=4';

export function floatText(scene, x, y, text, opts = {}) {
  const t = scene.add.text(x, y, text, {
    fontFamily: FONT,
    fontSize: opts.size || 26,
    fontStyle: '800',
    color: opts.color || '#ffffff',
    stroke: '#2a120c',
    strokeThickness: 5,
    rtl: !!opts.rtl,
  }).setOrigin(0.5).setDepth(100000);
  scene.tweens.add({
    targets: t,
    y: y - (opts.rise || 60),
    alpha: { from: 1, to: 0 },
    scale: { from: opts.pop ? 1.4 : 1, to: 1 },
    duration: opts.duration || 900,
    ease: 'Cubic.easeOut',
    onComplete: () => t.destroy(),
  });
  return t;
}

// A crescent sword trail in front of the attacker. dir = -1 left, 1 right.
export function slash(scene, x, y, dir, color = COLORS.amber, radius = 80) {
  const g = scene.add.graphics().setDepth(y + 5).setBlendMode(Phaser.BlendModes.ADD);
  const cx = x + dir * 30, cy = y - 55;
  const start = dir > 0 ? -1.9 : Math.PI + 1.9;
  const end = dir > 0 ? 0.9 : Math.PI - 0.9;
  const o = { p: 0 };
  scene.tweens.add({
    targets: o, p: 1, duration: 200, ease: 'Quad.easeOut',
    onUpdate: () => {
      g.clear();
      const a1 = start + (end - start) * Math.max(0, o.p - 0.45);
      const a2 = start + (end - start) * o.p;
      for (let i = 0; i < 3; i++) {
        g.lineStyle(14 - i * 4, i === 2 ? 0xffffff : color, 0.9 - i * 0.2);
        g.beginPath();
        g.arc(cx, cy, radius - i * 3, Math.min(a1, a2), Math.max(a1, a2), false);
        g.strokePath();
      }
    },
    onComplete: () => scene.tweens.add({ targets: g, alpha: 0, duration: 120, onComplete: () => g.destroy() }),
  });
}

// A ring that grows on the ground, for the spin skill and level ups.
export function ring(scene, x, y, radius, color, depth = 1) {
  const g = scene.add.graphics().setDepth(depth).setBlendMode(Phaser.BlendModes.ADD);
  const o = { r: 10 };
  scene.tweens.add({
    targets: o, r: radius, duration: 380, ease: 'Cubic.easeOut',
    onUpdate: () => {
      g.clear();
      g.lineStyle(10, color, 0.8 * (1 - o.r / radius) + 0.2);
      g.strokeEllipse(x, y, o.r * 2, o.r);
    },
    onComplete: () => g.destroy(),
  });
}

export function sparks(scene, x, y, color, count = 10, depth = 99999) {
  for (let i = 0; i < count; i++) {
    const p = scene.add.circle(x, y, Phaser.Math.Between(2, 5), color).setDepth(depth)
      .setBlendMode(Phaser.BlendModes.ADD);
    const ang = Math.random() * Math.PI * 2, d = Phaser.Math.Between(25, 70);
    scene.tweens.add({
      targets: p, x: x + Math.cos(ang) * d, y: y + Math.sin(ang) * d * 0.6 - 20,
      alpha: 0, duration: Phaser.Math.Between(300, 600), ease: 'Quad.easeOut',
      onComplete: () => p.destroy(),
    });
  }
}

// Painted effect sheets (assets/fx-*.webp). Glow effects are drawn additive.
export const FX = {
  slash: { w: 195, h: 225, n: 6, fps: 24, add: true, origin: [0.5, 0.5] },
  impact: { w: 159, h: 158, n: 6, fps: 24, add: true, origin: [0.5, 0.5] },
  spin: { w: 393, h: 252, n: 4, fps: 12, add: true, origin: [0.5, 0.5] },
  slam: { w: 430, h: 352, n: 4, fps: 7, add: false, origin: [0.5, 0.56] },
  shield: { w: 268, h: 201, n: 4, fps: 12, add: true, origin: [0.5, 0.82] },
  dash: { w: 252, h: 103, n: 6, fps: 22, add: false, origin: [0.04, 0.7] },
  levelup: { w: 173, h: 348, n: 6, fps: 9, add: true, origin: [0.5, 0.81], seq: [0, 1, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 5, 5, 5] },
};

export function loadFx(scene) {
  for (const [k, f] of Object.entries(FX)) {
    scene.load.spritesheet('fx-' + k, asset('fx-' + k), { frameWidth: f.w, frameHeight: f.h });
  }
}

function fxAnim(scene, k) {
  const key = 'fx-' + k;
  if (!scene.anims.exists(key)) {
    const f = FX[k];
    // seq repeats frames so a beat can linger (the level-up pillar at full height)
    const frames = f.seq ? scene.anims.generateFrameNumbers(key, { frames: f.seq })
      : scene.anims.generateFrameNumbers(key, { start: 0, end: f.n - 1 });
    scene.anims.create({ key, frames, frameRate: f.fps, repeat: 0 });
  }
  return key;
}

// Play one effect once and remove it. opts: scale, depth, angle (deg), flipX, alpha, speed, keep, add
export function playFx(scene, k, x, y, opts = {}) {
  const f = FX[k];
  const s = scene.add.sprite(x, y, 'fx-' + k, 0)
    .setOrigin(opts.originX ?? f.origin[0], opts.originY ?? f.origin[1])
    .setScale(opts.scale ?? 1)
    .setDepth(opts.depth ?? y + 5)
    .setAngle(opts.angle || 0)
    .setFlipX(!!opts.flipX)
    .setAlpha(opts.alpha ?? 1);
  if (opts.scaleY) s.setScale(opts.scale ?? 1, opts.scaleY);
  if (opts.add ?? f.add) s.setBlendMode(Phaser.BlendModes.ADD);
  s.play(fxAnim(scene, k));
  if (opts.speed) s.anims.timeScale = opts.speed;
  if (!opts.keep) s.once('animationcomplete', () => s.destroy());
  return s;
}

// Freeze the action for a few hundredths of a second when a blow lands:
// the single cheapest trick for making hits feel heavy.
export function hitStop(scene, ms) {
  const until = scene.time.now + ms;
  if (scene.frozenUntil && scene.frozenUntil >= until) return;
  scene.frozenUntil = until;
  scene.anims.pauseAll();
  // the world scene lifts the freeze itself each frame (see WorldScene.update):
  // a timer could fire a hair early on a phone and leave every animation paused for good
}
