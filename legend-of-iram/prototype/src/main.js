// Entry point: loads the art, shows the title screen, then starts the world.
import { loadFx } from './fx.js';
import { loadPoses } from './player.js';
import { FONT, COLORS } from './config.js';
import { WorldScene } from './world.js';
import { HudScene } from './hud.js';

class BootScene extends Phaser.Scene {
  constructor() { super('boot'); }

  preload() {
    const { width: W, height: H } = this.scale;
    const bar = this.add.graphics();
    this.load.on('progress', (v) => {
      bar.clear().fillStyle(0x3a2a10).fillRect(W * 0.25, H / 2, W * 0.5, 8)
        .fillStyle(COLORS.amber).fillRect(W * 0.25, H / 2, W * 0.5 * v, 8);
    });
    for (const k of ['knight', 'palm', 'rocks-a', 'rocks-b', 'portrait', 'keyart']) {
      this.load.image(k, 'assets/' + k + '.webp');
    }
    // painted ground
    for (const k of ['ground-sand', 'ground-patches', 'ground-road-v', 'ground-road-h']) this.load.image(k, 'assets/' + k + '.webp');
    this.load.spritesheet('ground-details', 'assets/ground-details.webp', { frameWidth: 256, frameHeight: 256 });
    // the knight's walk: 5 directions (rows) x 8 frames
    this.load.spritesheet('knight-walk', 'assets/knight-walk.webp', { frameWidth: 201, frameHeight: 340 });
    // standing still: same 5 directions x 8 frames, same cell as the walk
    this.load.spritesheet('knight-idle', 'assets/knight-idle.webp', { frameWidth: 201, frameHeight: 340 });
    // the knight's death: 5 directions x 6 frames, wide cells for the fall
    this.load.spritesheet('knight-death', 'assets/knight-death.webp', { frameWidth: 494, frameHeight: 376 });
    // the knight's sword attack: same 5 directions x 8 frames, wider cells
    loadFx(this);
    loadPoses(this);
    this.load.spritesheet('scorpion-walk', 'assets/scorpion-walk.webp', { frameWidth: 257, frameHeight: 235 });
    this.load.spritesheet('scorpion-attack', 'assets/scorpion-attack.webp', { frameWidth: 261, frameHeight: 249 });
    this.load.spritesheet('scorpion-death', 'assets/scorpion-death.webp', { frameWidth: 255, frameHeight: 240 });
    this.load.spritesheet('skill-icons', 'assets/skill-icons.webp', { frameWidth: 128, frameHeight: 128 });
    this.load.spritesheet('knight-attack', 'assets/knight-attack.webp', { frameWidth: 366, frameHeight: 376 });
  }

  create() { this.scene.start('title'); }
}

class TitleScene extends Phaser.Scene {
  constructor() { super('title'); }

  create() {
    this.bg = this.add.image(0, 0, 'keyart').setOrigin(0.5);
    this.shade = this.add.graphics();
    const style = (size, color = '#f6e3bd') => ({
      fontFamily: FONT, fontSize: size, fontStyle: '800', color,
      stroke: '#1b1410', strokeThickness: Math.round(size / 6), rtl: true, align: 'center',
    });
    this.title = this.add.text(0, 0, 'أسطورة إرَم', style(64)).setOrigin(0.5);
    this.sub = this.add.text(0, 0, 'LEGEND OF IRAM', { ...style(20, '#ffcf7a'), rtl: false, letterSpacing: 6 }).setOrigin(0.5);
    this.note = this.add.text(0, 0, 'نموذج أولي: فارسٌ وحيد في ضواحي عنبرة', style(16)).setOrigin(0.5);

    this.btn = this.add.container(0, 0);
    const bg = this.add.graphics();
    bg.fillStyle(0x1b1410, 0.85).fillRoundedRect(-120, -30, 240, 60, 30)
      .lineStyle(3, COLORS.amber, 1).strokeRoundedRect(-120, -30, 240, 60, 30);
    const label = this.add.text(0, -2, 'ابدأ اللعب', style(26, '#ffd38a')).setOrigin(0.5);
    const hit = this.add.rectangle(0, 0, 240, 60, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
    this.btn.add([bg, label, hit]);
    this.tweens.add({ targets: this.btn, scale: 1.05, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    hit.on('pointerup', () => this.start());
    this.input.keyboard.once('keydown-ENTER', () => this.start());

    this.layout();
    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.layout, this));
  }

  layout() {
    const { width: W, height: H } = this.scale;
    const s = Math.max(W / this.bg.width, H / this.bg.height);
    this.bg.setPosition(W / 2, H / 2).setScale(s);
    this.shade.clear();
    for (let i = 0; i < 20; i++) {
      this.shade.fillStyle(0x1b1410, (i / 20) * 0.75).fillRect(0, H * 0.45 + (H * 0.55 * i) / 20, W, H * 0.55 / 20 + 1);
    }
    // stack title, subtitle and button from the bottom up so short phone screens fit
    const k = Math.min(1, W / 700, H / 520);
    this.note.setPosition(W / 2, H - 20 * Math.max(k, 0.8));
    this.btn.setPosition(W / 2, H - 80 * k - 20).setScale(Math.max(k, 0.8));
    this.sub.setPosition(W / 2, H - 150 * k - 20).setScale(k);
    this.title.setPosition(W / 2, H - 200 * k - 20).setScale(k);
  }

  start() {
    try {
      if (this.sys.game.device.input.touch && !this.scale.isFullscreen) this.scale.startFullscreen();
      screen.orientation?.lock?.('landscape').catch(() => {});
    } catch (e) { /* the frame may refuse fullscreen */ }
    let save = window.__iramHot || {};
    if (!save.level) {
      try { save = JSON.parse(localStorage.getItem('iram-proto-save') || '{}'); } catch (e) { save = {}; }
    }
    this.scene.start('world', { save });
  }
}

function boot() {
  document.getElementById('loading')?.remove();
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    backgroundColor: '#1b1410',
    scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
    render: { antialias: true, roundPixels: false },
    input: { activePointers: 4 },
    scene: [BootScene, TitleScene, WorldScene, HudScene],
  });
  window.claude?.hot?.snapshot?.(() => game.registry.get('save') || {});
  window.iramGame = game;
}

// Wait briefly for the Arabic font so text does not render in a fallback first.
const fontReady = document.fonts
  ? Promise.race([document.fonts.load('800 20px Cairo'), new Promise((r) => setTimeout(r, 1500))])
  : Promise.resolve();
fontReady.catch(() => {}).finally(() => {
  const hot = window.claude?.hot;
  if (hot?.ready) hot.ready((d) => { window.__iramHot = d || {}; boot(); });
  else boot();
});
