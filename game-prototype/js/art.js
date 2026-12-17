// Stand-in art, drawn with code. Every function draws in world pixels.
// Swap any of it for a PNG later: an image is drawn with its bottom centre on the tile centre.
const ART = (() => {
  // Heights are written for small figures; HS scales every height to real-world size
  // next to a 1.75 m adult (one tile is about 1 m).
  const HS = 1.6;
  const P = (x, y, z = 0) => {
    const s = ISO.toScreen(x, y);
    return [s.x, s.y - z * HS];
  };
  const poly = (ctx, pts, fill, stroke) => {
    ctx.beginPath();
    pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
  };

  // A box standing on tiles: x, y, footprint w×d in tiles, height h, raised by z.
  // c = [top, left side, right side].
  function box(ctx, x, y, w, d, h, c, z = 0) {
    const A = P(x, y, z), B = P(x + w, y, z), C = P(x + w, y + d, z), D = P(x, y + d, z);
    const up = ([px, py]) => [px, py - h * HS];
    poly(ctx, [D, C, up(C), up(D)], c[1]);
    poly(ctx, [C, B, up(B), up(C)], c[2]);
    poly(ctx, [up(A), up(B), up(C), up(D)], c[0]);
  }

  const shadow = (ctx, x, y, rx, ry, a = 0.22) => {
    const [sx, sy] = P(x, y);
    ctx.fillStyle = `rgba(20,30,20,${a})`;
    ctx.beginPath();
    ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  const WOOD = ['#c98d5a', '#9a6238', '#b5774a'];
  const DARK_WOOD = ['#8d5634', '#5e3520', '#74432a'];
  const STONE = ['#d9d2c5', '#9d968a', '#bab3a6'];
  const CORAL = ['#c8553d', '#8f3a28', '#ab4732'];

  // ---------- Ground, drawn once into its own canvas ----------
  function groundCanvas() {
    const { TW, TH, N } = ISO;
    const cv = document.createElement('canvas');
    const cliff = 70;
    cv.width = N * TW;
    cv.height = N * TH + cliff;
    const g = cv.getContext('2d');
    g.translate(N * TW / 2, 0);

    // Cliff under the island's two front edges.
    poly(g, [P(0, N), P(N, N), [P(N, N)[0], P(N, N)[1] + cliff], [P(0, N)[0], P(0, N)[1] + cliff]], '#7a5236');
    poly(g, [P(N, 0), P(N, N), [P(N, N)[0], P(N, N)[1] + cliff], [P(N, 0)[0], P(N, 0)[1] + cliff]], '#9a6a45');
    for (let k = 0; k < 6; k++) {
      g.strokeStyle = 'rgba(60,35,20,.35)';
      g.lineWidth = 3;
      g.beginPath();
      const yy = 14 + k * 10;
      g.moveTo(P(0, N)[0], P(0, N)[1] + yy); g.lineTo(P(N, N)[0], P(N, N)[1] + yy); g.lineTo(P(N, 0)[0], P(N, 0)[1] + yy);
      g.stroke();
    }

    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const t = WORLD.ground[j][i], s = WORLD.shade[j][i];
        let fill, line = null;
        if (t === 'G') fill = `hsl(${78 + s * 10},${20 + s * 6}%,${38 + s * 5}%)`;
        else if (t === 'S') { fill = `hsl(36,${10 + s * 6}%,${70 + s * 5}%)`; line = 'rgba(90,80,70,.35)'; }
        else if (t === 'P') { fill = `hsl(34,${22 + s * 6}%,${58 + s * 4}%)`; }
        else if (t === 'C') { fill = (i + j) % 2 ? '#8c6a52' : '#7d5d47'; line = 'rgba(40,25,15,.3)'; }
        else { fill = (i + j) % 2 ? '#2a2c33' : '#32353d'; line = 'rgba(200,85,61,.5)'; }
        poly(g, [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], fill, line);
        if (t === 'G' && s > 0.45) {
          // Grass tufts.
          const [cx, cy] = P(i + 0.5, j + 0.5);
          g.strokeStyle = 'rgba(40,90,30,.5)';
          g.lineWidth = 2;
          for (let k = 0; k < 3; k++) {
            const ox = (k - 1) * 14 + s * 10, oy = ((k * 7) % 11) - 4;
            g.beginPath();
            g.moveTo(cx + ox - 4, cy + oy); g.lineTo(cx + ox - 2, cy + oy - 9);
            g.moveTo(cx + ox, cy + oy); g.lineTo(cx + ox + 1, cy + oy - 11);
            g.moveTo(cx + ox + 4, cy + oy); g.lineTo(cx + ox + 5, cy + oy - 8);
            g.stroke();
          }
        }
      }
    }
    for (const f of WORLD.flowers) {
      for (let k = 0; k < 6; k++) {
        const [cx, cy] = P(f.i + 0.2 + ((k * 37 + f.seed * 100) % 60) / 100, f.j + 0.2 + ((k * 53 + f.seed * 70) % 60) / 100);
        g.fillStyle = `hsl(${f.hue},35%,${55 + (k % 2) * 10}%)`;
        g.beginPath(); g.arc(cx, cy - 3, 4.5, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffe9a8';
        g.beginPath(); g.arc(cx, cy - 3, 1.6, 0, Math.PI * 2); g.fill();
      }
    }
    return cv;
  }

  // ---------- Objects ----------
  const draw = {
    tree(ctx, o, t) {
      const s = o.size, cx = o.x + 0.5, cy = o.y + 0.5;
      shadow(ctx, cx, cy, 40 * s, 17 * s);
      box(ctx, cx - 0.07, cy - 0.07, 0.14, 0.14, 46 * s, ['#7a4e2e', '#5d3a22', '#6d4528']);
      const [sx, sy] = P(cx, cy);
      const sway = Math.sin(t * 1.3 + o.x) * 2;
      const hue = 100 + o.tone * 30;
      const blobs = [[0, -78, 36], [-22, -62, 26], [22, -60, 27], [4, -104, 26]];
      for (const [k, light] of [[0, 30], [1, 38]]) {
        for (const [bx, by, r] of blobs) {
          ctx.fillStyle = `hsl(${hue - 15},28%,${light - 4}%)`;
          ctx.beginPath();
          ctx.arc(sx + bx * s * 1.3 + sway - k * 4, (sy + by * s * HS) - k * 5, r * s * 1.3 - k * 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
    table(ctx, o) {
      shadow(ctx, o.x + 0.5, o.y + 0.5, 34, 14);
      box(ctx, o.x + 0.44, o.y + 0.44, 0.12, 0.12, 28, DARK_WOOD);
      box(ctx, o.x + 0.15, o.y + 0.15, 0.7, 0.7, 7, ['#f2e6d6', '#cdb89e', '#dfccb3'], 28);
      const [sx, sy] = P(o.x + 0.5, o.y + 0.5, 35);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(sx + 6, sy - 3, 7, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6b3a1f'; ctx.beginPath(); ctx.ellipse(sx + 6, sy - 4, 4.5, 2.4, 0, 0, Math.PI * 2); ctx.fill();
    },
    chair(ctx, o) {
      const back = o.face === 'r' ? o.x + 0.27 : o.x + 0.67;
      if (o.face === 'l') box(ctx, o.x + 0.3, o.y + 0.3, 0.4, 0.4, 18, CORAL);
      box(ctx, back, o.y + 0.3, 0.06, 0.4, 30, CORAL, 18);
      if (o.face === 'r') box(ctx, o.x + 0.3, o.y + 0.3, 0.4, 0.4, 18, CORAL);
    },
    counter(ctx, o) {
      box(ctx, o.x + 0.05, o.y + 0.2, o.w - 0.1, 0.6, 44, DARK_WOOD);
      box(ctx, o.x, o.y + 0.15, o.w, 0.7, 6, ['#f2e6d6', '#cdb89e', '#dfccb3'], 44);
      for (let k = 0; k < 3; k++) {
        const [sx, sy] = P(o.x + 0.6 + k * 0.9, o.y + 0.5, 50);
        ctx.fillStyle = ['#ffd27a', '#ff9fb0', '#9fdcff'][k];
        ctx.beginPath(); ctx.arc(sx, sy - 6, 9, Math.PI, 0); ctx.fill();
      }
    },
    coffee(ctx, o, t) {
      box(ctx, o.x + 0.2, o.y + 0.2, 0.6, 0.6, 60, ['#d9dde2', '#8b939c', '#aab2ba']);
      const [sx, sy] = P(o.x + 0.5, o.y + 0.8, 40);
      ctx.fillStyle = Math.sin(t * 3) > 0 ? '#ff5d4a' : '#7a2a22';
      ctx.beginPath(); ctx.arc(sx - 8, sy, 4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 2.5;
      const [tx, ty] = P(o.x + 0.5, o.y + 0.5, 64);
      ctx.beginPath();
      for (let k = 0; k < 14; k++) ctx.lineTo(tx + Math.sin(t * 2 + k * 0.6) * 4, ty - k * 3);
      ctx.stroke();
    },
    plant(ctx, o) {
      box(ctx, o.x + 0.32, o.y + 0.32, 0.36, 0.36, 24, CORAL);
      const [sx, sy] = P(o.x + 0.5, o.y + 0.5, 24);
      for (const [dx, dy, r, l] of [[0, -22, 16, 32], [-12, -10, 12, 38], [12, -12, 12, 36], [0, -34, 10, 42]]) {
        ctx.fillStyle = `hsl(120,40%,${l}%)`;
        ctx.beginPath(); ctx.arc(sx + dx, sy + dy, r, 0, Math.PI * 2); ctx.fill();
      }
    },
    bench(ctx, o) {
      shadow(ctx, o.x + 0.5, o.y + 0.5, 40, 14, 0.15);
      if (o.face === 'a') {
        box(ctx, o.x + 0.1, o.y + 0.22, 0.8, 0.07, 26, WOOD, 22);
        box(ctx, o.x + 0.1, o.y + 0.3, 0.8, 0.4, 6, WOOD, 18);
        box(ctx, o.x + 0.15, o.y + 0.6, 0.06, 0.06, 18, DARK_WOOD);
        box(ctx, o.x + 0.8, o.y + 0.6, 0.06, 0.06, 18, DARK_WOOD);
      } else {
        box(ctx, o.x + 0.22, o.y + 0.1, 0.07, 0.8, 26, WOOD, 22);
        box(ctx, o.x + 0.3, o.y + 0.1, 0.4, 0.8, 6, WOOD, 18);
        box(ctx, o.x + 0.6, o.y + 0.15, 0.06, 0.06, 18, DARK_WOOD);
        box(ctx, o.x + 0.6, o.y + 0.8, 0.06, 0.06, 18, DARK_WOOD);
      }
    },
    lamp(ctx, o, t) {
      const cx = o.x + 0.5, cy = o.y + 0.5;
      const [gx, gy] = P(cx, cy);
      const pool = ctx.createRadialGradient(gx, gy, 0, gx, gy, 90);
      pool.addColorStop(0, 'rgba(255,214,140,.35)');
      pool.addColorStop(1, 'rgba(255,214,140,0)');
      ctx.fillStyle = pool;
      ctx.beginPath(); ctx.ellipse(gx, gy, 90, 45, 0, 0, Math.PI * 2); ctx.fill();
      box(ctx, cx - 0.12, cy - 0.12, 0.24, 0.24, 10, ['#4a4f58', '#2c3036', '#3a3f46']);
      box(ctx, cx - 0.04, cy - 0.04, 0.08, 0.08, 120, ['#4a4f58', '#2c3036', '#3a3f46']);
      const [lx, ly] = P(cx, cy, 128);
      const flick = 0.85 + Math.sin(t * 9 + o.x) * 0.04;
      const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 46);
      glow.addColorStop(0, `rgba(255,230,170,${flick})`);
      glow.addColorStop(1, 'rgba(255,200,120,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(lx, ly, 46, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff4d6';
      ctx.beginPath(); ctx.arc(lx, ly, 9, 0, Math.PI * 2); ctx.fill();
    },
    board(ctx, o) {
      box(ctx, o.x + 0.2, o.y + 0.45, 0.08, 0.1, 70, DARK_WOOD);
      box(ctx, o.x + 0.72, o.y + 0.45, 0.08, 0.1, 70, DARK_WOOD);
      box(ctx, o.x + 0.12, o.y + 0.47, 0.76, 0.06, 48, ['#ffe9c2', '#d9b98a', '#c9a676'], 32);
      for (let k = 0; k < 3; k++) {
        const a = P(o.x + 0.22 + k * 0.22, o.y + 0.53, 70), b = P(o.x + 0.36 + k * 0.22, o.y + 0.53, 70);
        poly(ctx, [a, b, [b[0], b[1] + 22], [a[0], a[1] + 22]], ['#fff', '#ffd27a', '#ffb3a6'][k]);
      }
    },
    stall(ctx, o) {
      shadow(ctx, o.x + 1, o.y + 0.5, 80, 26, 0.15);
      for (const [px, py] of [[0.1, 0.1], [1.84, 0.1], [0.1, 0.84], [1.84, 0.84]])
        box(ctx, o.x + px, o.y + py, 0.06, 0.06, 112, DARK_WOOD);
      box(ctx, o.x + 0.15, o.y + 0.3, 1.7, 0.55, 40, WOOD);
      const colours = ['#c8553d', '#e6ddd0'];
      for (let k = 0; k < 5; k++) {
        const c = colours[k % 2];
        box(ctx, o.x + k * 0.4, o.y, 0.4, 1, 8, [c, k % 2 ? '#c9bfb1' : '#8f3a28', k % 2 ? '#d8cebf' : '#ab4732'], 112);
      }
      // Folded shirts on the counter.
      for (let k = 0; k < 3; k++) box(ctx, o.x + 0.35 + k * 0.5, o.y + 0.45, 0.3, 0.25, 8, [['#ffd166', '#c99a2e', '#e0b23f'], ['#4ecdc4', '#2a9d8f', '#38b2a8'], ['#ff7a66', '#d24f3f', '#ec6352']][k], 40);
    },
    gate(ctx, o, t) {
      const x = o.x, y = o.y;
      box(ctx, x + 0.25, y + 0.02, 0.5, 0.3, 150, ['#a8a297', '#6f6a62', '#8a857c']);
      // Portal between the pillars.
      const a = P(x + 0.5, y + 0.32), b = P(x + 0.5, y + 1.68);
      const g = ctx.createLinearGradient(0, a[1] - 150, 0, b[1]);
      g.addColorStop(0, 'rgba(255,122,102,.85)');
      g.addColorStop(0.5, 'rgba(255,209,102,.7)');
      g.addColorStop(1, 'rgba(78,205,196,.85)');
      poly(ctx, [a, b, [b[0], b[1] - 150], [a[0], a[1] - 150]], g);
      ctx.strokeStyle = 'rgba(255,255,255,.55)';
      ctx.lineWidth = 2;
      for (let k = 0; k < 5; k++) {
        const f = (t * 0.6 + k / 5) % 1;
        const ya = a[1] - f * 150, yb = b[1] - f * 150;
        ctx.beginPath(); ctx.moveTo(a[0], ya); ctx.lineTo(b[0], yb); ctx.stroke();
      }
      box(ctx, x + 0.25, y + 1.68, 0.5, 0.3, 150, ['#a8a297', '#6f6a62', '#8a857c']);
      box(ctx, x + 0.2, y, 0.6, 2, 24, CORAL, 150);
    },
    cabinet(ctx, o, t) {
      box(ctx, o.x + 0.2, o.y + 0.2, 0.6, 0.6, 96, ['#2b2d33', '#17181c', '#212328']);
      const s = [P(o.x + 0.28, o.y + 0.8, 52), P(o.x + 0.72, o.y + 0.8, 52), P(o.x + 0.72, o.y + 0.8, 82), P(o.x + 0.28, o.y + 0.8, 82)];
      poly(ctx, s, `hsl(${(t * 60 + o.x * 40 + o.y * 20) % 360},80%,62%)`);
      box(ctx, o.x + 0.2, o.y + 0.2, 0.6, 0.6, 8, CORAL, 96);
    },
    fountain(ctx, o, t) {
      const x = o.x, y = o.y;
      box(ctx, x + 0.08, y + 0.08, 1.84, 1.84, 26, STONE);
      poly(ctx, [P(x + 0.25, y + 0.25, 26), P(x + 1.75, y + 0.25, 26), P(x + 1.75, y + 1.75, 26), P(x + 0.25, y + 1.75, 26)], '#4f8a92');
      ctx.strokeStyle = 'rgba(255,255,255,.55)';
      ctx.lineWidth = 2;
      const [cx, cy] = P(x + 1, y + 1, 26);
      for (let k = 0; k < 3; k++) {
        const r = ((t * 0.5 + k / 3) % 1) * 90;
        ctx.globalAlpha = 1 - r / 90;
        ctx.beginPath(); ctx.ellipse(cx, cy, r, r / 2, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      box(ctx, x + 0.86, y + 0.86, 0.28, 0.28, 72, STONE, 20);
      box(ctx, x + 0.62, y + 0.62, 0.76, 0.76, 9, STONE, 90);
      const [tx, ty] = P(x + 1, y + 1, 104);
      ctx.fillStyle = 'rgba(200,240,250,.9)';
      for (let k = 0; k < 28; k++) {
        const ang = (k / 28) * Math.PI * 2;
        const f = (t * 0.9 + (k % 7) / 7) % 1;
        const r = f * 70;
        ctx.beginPath();
        ctx.arc(tx + Math.cos(ang) * r, ty + Math.sin(ang) * r * 0.5 - 40 * f * (1 - f) * 4 + f * 56, 3.2 * (1 - f * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
    },
    img(ctx, o) {
      const [sx, sy] = P(o.x + 0.5, o.y + 0.5);
      const w = ISO.TW * o.scale, h = w * o.image.naturalHeight / o.image.naturalWidth;
      // The bottom of the image is the front corner of the footprint: a quarter of its width below the centre.
      ctx.drawImage(o.image, sx - w / 2, sy - h + w * 0.25, w, h);
    },
  };

  // ---------- Coins ----------
  function coin(ctx, c, t) {
    const [sx, sy] = P(c.i + 0.5, c.j + 0.5);
    shadow(ctx, c.i + 0.5, c.j + 0.5, 12, 5, 0.18);
    const bob = Math.sin(t * 3 + c.i) * 5;
    const w = Math.abs(Math.cos(t * 2.5 + c.j)) * 14 + 2;
    ctx.fillStyle = '#d99a1e';
    ctx.beginPath(); ctx.ellipse(sx, sy - 34 + bob, w, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.ellipse(sx, sy - 34 + bob, Math.max(1, w - 3), 12, 0, 0, Math.PI * 2); ctx.fill();
  }

  // ---------- Characters ----------
  const rr = (ctx, x, y, w, h, r, fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  };

  // Accessories. Ids stay the same as in old saves: flower is the beanie, crown the sunglasses.
  function hat(ctx, kind, front) {
    if (kind === 'cap') {
      ctx.fillStyle = '#23252b';
      ctx.beginPath(); ctx.ellipse(0, -141, 12, 8, 0, Math.PI, 0); ctx.fill();
      ctx.fillRect(-12, -142, 24, 4);
      if (front) rr(ctx, 2, -141, 15, 3.5, 2, '#1a1c21');
    } else if (kind === 'flower') {
      rr(ctx, -12, -152, 24, 15, 7, '#6b7f4a');
      ctx.fillStyle = 'rgba(0,0,0,.15)';
      for (let k = -9; k <= 9; k += 4) ctx.fillRect(k, -151, 1.5, 13);
    } else if (kind === 'phones') {
      ctx.strokeStyle = '#2b2d33'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(0, -134, 13, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
      rr(ctx, -15, -140, 6, 12, 3, '#3a3d45');
      rr(ctx, 9, -140, 6, 12, 3, '#3a3d45');
    } else if (kind === 'crown' && front) {
      rr(ctx, 0, -138, 8, 5, 2, '#1d1f24');
      rr(ctx, 9, -138, 8, 5, 2, '#1d1f24');
      ctx.fillStyle = '#b08d57'; ctx.fillRect(-6, -137, 23, 1.2);
    }
  }

  const WALK_CYCLE = 1.5; // tiles walked in one full cycle (two steps)

  // Adult proportions: about 7.5 heads tall, 148 px from feet to the top of the head.
  function character(ctx, c, t) {
    const p = ISO.toScreen(c.x, c.y);
    const L = c.look;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = 'rgba(15,20,20,.28)';
    ctx.beginPath(); ctx.ellipse(0, 0, 20, 8, 0, 0, Math.PI * 2); ctx.fill();

    const moving = c.path.length > 0 || c.moving;
    const ph = c.phase;
    let lift = moving ? Math.abs(Math.sin(ph)) * 3 : 0;
    let tilt = 0;
    const em = c.emote && t - c.emote.at < c.emote.len ? c.emote.type : null;
    const et = em ? t - c.emote.at : 0;
    if (em === 'jump') lift = Math.abs(Math.sin(et * 6)) * 30;
    if (em === 'dance') { lift = Math.abs(Math.sin(et * 8)) * 6; tilt = Math.sin(et * 8) * 0.08; }
    ctx.translate(0, -lift);
    ctx.rotate(tilt);
    if (!c.right) ctx.scale(-1, 1);

    // Pictures from the art pipeline: front and back views, both facing right; left is mirrored.
    // While walking, a walk sheet (if there is one) plays one frame per eighth of a stride cycle,
    // driven by distance walked so the feet don't slide.
    const walk = moving && (c.front ? c.walkFront : c.walkBack);
    const still = !c.front && c.spriteBack ? c.spriteBack : c.sprite;
    const pic = walk ? walk[Math.floor((c.dist / WALK_CYCLE) * walk.length) % walk.length] : still;
    if (pic) {
      if (walk) ctx.translate(0, lift); // the frames carry their own bob
      const pw = pic.naturalWidth || pic.width, ph2 = pic.naturalHeight || pic.height;
      const h = 150, w = h * pw / ph2;
      ctx.drawImage(pic, -w / 2, -h, w, h);
      ctx.restore();
      return;
    }

    const swing = moving ? Math.sin(ph) : 0;
    // Legs, each swinging from the hip.
    for (const [x, sw] of [[-5, swing], [5, -swing]]) {
      ctx.save(); ctx.translate(x, -70); ctx.rotate(sw * 0.35);
      rr(ctx, -5, 0, 10, 66, 4, L.pants);
      rr(ctx, -6, 63, 14, 6, 2.5, '#e9e4da');
      ctx.restore();
    }
    const wave = em === 'wave' ? Math.sin(et * 12) * 0.35 : 0;
    const arm = (side, rot) => {
      ctx.save(); ctx.translate(side * 15, -114); ctx.rotate(rot);
      rr(ctx, -4, 0, 8, 46, 4, L.shirt);
      rr(ctx, -3.5, 42, 7, 9, 3, L.skin);
      ctx.restore();
    };
    arm(-1, 0.06 - swing * 0.3);
    // Torso, slightly wider at the shoulders.
    ctx.fillStyle = L.shirt;
    ctx.beginPath();
    ctx.moveTo(-16, -116); ctx.lineTo(16, -116); ctx.lineTo(13, -66); ctx.lineTo(-13, -66); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.1)';
    ctx.fillRect(-13, -72, 26, 6);
    if (em === 'wave') arm(1, -2.7 + wave);
    else if (em === 'dance') arm(1, -1.4 + Math.sin(et * 8) * 0.6);
    else arm(1, -0.06 + swing * 0.3);
    // Neck and head.
    rr(ctx, -3.5, -125, 7, 10, 2, L.skin);
    ctx.fillStyle = L.skin;
    ctx.beginPath(); ctx.ellipse(c.front ? 1 : 0, -134, 10, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = L.hair;
    if (c.front) {
      ctx.beginPath(); ctx.ellipse(0, -138, 11, 9, 0, Math.PI, 0); ctx.fill();
      ctx.fillRect(-11, -139, 5, 9);
      if (L.long) rr(ctx, -12, -140, 6, 24, 3, L.hair);
      ctx.fillStyle = '#1d1f24';
      ctx.beginPath(); ctx.arc(4, -134, 1.3, 0, Math.PI * 2); ctx.arc(9.5, -134, 1.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(4.5, -127.5, 5, 1.2);
    } else {
      ctx.beginPath(); ctx.ellipse(0, -135, 11, 12, 0, 0, Math.PI * 2); ctx.fill();
      if (L.long) rr(ctx, -10, -138, 20, 26, 6, L.hair);
    }
    if (L.hat) hat(ctx, L.hat, c.front);
    ctx.restore();
  }

  return { groundCanvas, draw, coin, character, box, P };
})();
