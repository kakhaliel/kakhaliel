# The side and back views were generated with a sword much shorter than the front
# views. Lengthen each frame's blade: keep its tip, slide it outward along the blade
# line, and fill the gap with the blade's own cross-section.
import sys, numpy as np
from PIL import Image, ImageOps
from scipy.ndimage import map_coordinates
SRC = '/home/user/kakhaliel/legend-of-iram/concept/animation/'
DBG = '/tmp/claude-0/s/994784133866/scratchpad/'
PADX = 420

def segs_of(A):
    cols = A.max(0) > 20; segs = []; s = None
    for x, c in enumerate(cols):
        if c and s is None: s = x
        if not c and s is not None:
            if x - s > 60: segs.append((s, x))
            s = None
    if s is not None: segs.append((s, len(cols)))
    return segs

def sample(img, ys, xs):
    return np.stack([map_coordinates(img[..., k], [ys, xs], order=1, mode='constant') for k in range(4)], -1)

def lengthen(f, D, band, back=85):
    """f: RGBA float frame (padded). D: extra length in px. Returns new frame, debug info."""
    a = f[..., 3]
    rows = np.where(a.max(1) > 20)[0]; top, bot = rows[0], rows[-1]; h = bot - top
    r0, r1 = int(top + band[0] * h), int(top + band[1] * h)
    mx = f[..., :3].max(-1); mn = f[..., :3].min(-1)
    steel = (a > 200) & (mx - mn < 40) & (mx > 140)
    steel[:r0] = False; steel[r1:] = False
    ys, xs = np.where(steel)
    i = np.argmin(xs); T0 = np.array([ys[i], xs[i]], float)
    # blade pixels near the tip -> axis
    near = (np.hypot(ys - T0[0], xs - T0[1]) < 200)
    P = np.stack([ys[near], xs[near]], 1).astype(float)
    c = P.mean(0); _, _, V = np.linalg.svd(P - c); u = V[0]
    if np.dot(T0 - c, u) < 0: u = -u          # point toward the tip
    n = np.array([-u[1], u[0]])
    # true tip and half width from all opaque pixels in a corridor
    Y, X = np.mgrid[0:f.shape[0], 0:f.shape[1]]
    s = (Y - c[0]) * u[0] + (X - c[1]) * u[1]
    t = (Y - c[0]) * n[0] + (X - c[1]) * n[1]
    corr = (np.abs(t) < 40) & (a > 60)
    pT = s[corr].max()
    # refine the axis from the blade's centre line just behind the tip
    for _ in range(2):
        pts = []
        for sv in np.arange(pT - min(back + 60, 220), pT - 50, 6):
            sl = corr & (np.abs(s - sv) < 2)
            if sl.sum() < 5: continue
            tv = t[sl]; pts.append((sv, (tv.min() + tv.max()) / 2))
        if len(pts) >= 6:
            pts = np.array(pts); k = np.polyfit(pts[:, 0], pts[:, 1], 1)[0]
            u = (u + k * n); u /= np.linalg.norm(u); n = np.array([-u[1], u[0]])
            s = (Y - c[0]) * u[0] + (X - c[1]) * u[1]
            t = (Y - c[0]) * n[0] + (X - c[1]) * n[1]
            corr = (np.abs(t) < 40) & (a > 60); pT = s[corr].max()
    pC = pT - back
    sec = corr & (np.abs(s - pC) < 3)
    tt = t[sec]; tc = (tt.min() + tt.max()) / 2; hw = (tt.max() - tt.min()) / 2
    W = hw + 12
    # profile across the blade at C
    ts = np.linspace(-W, W, 64) + tc
    Cp = c + pC * u
    prof = sample(f, Cp[0] + ts * n[0], Cp[1] + ts * n[1])
    out = f.copy()
    tq = t - tc
    reg = (np.abs(tq) <= W) & (s >= pC) & (s <= pT + D + 3)
    qy, qx = np.where(reg); sq = s[reg]; tr = tq[reg]
    col = np.zeros((len(qy), 4))
    mid = sq <= pC + D
    col[mid] = np.stack([np.interp(tr[mid], ts - tc, prof[:, k]) for k in range(4)], -1)
    tip = ~mid
    col[tip] = sample(f, qy[tip] - D * u[0], qx[tip] - D * u[1])
    base = out[qy, qx]
    aa = col[:, 3:4] / 255
    out[qy, qx, :3] = col[:, :3] * aa + base[:, :3] * (1 - aa)
    out[qy, qx, 3] = np.maximum(base[:, 3], col[:, 3])
    return out, (T0, u, pT, hw)

def run(name, src, D, band, mirror=False, back=85):
    im = Image.open(SRC + src).convert('RGBA')
    if mirror: im = ImageOps.mirror(im)
    A = np.array(im).astype(np.float32)
    segs = segs_of(A[..., 3]); assert len(segs) == 8, len(segs)
    slots = []
    for s0, e0 in segs:
        fr = np.zeros((A.shape[0], e0 - s0 + 2 * PADX, 4), np.float32)
        fr[:, PADX:PADX + e0 - s0] = A[:, s0:e0]
        nf, info = lengthen(fr, D, band, back)
        print(name, 'tip', info[0].astype(int), 'dir', np.round(info[1], 2), 'halfw', round(info[3], 1))
        slots.append(nf)
    out = np.concatenate(slots, 1)
    img = Image.fromarray(out.clip(0, 255).astype(np.uint8))
    if mirror: img = ImageOps.mirror(img)
    img.save(SRC + name + '-long.png')
    th = img.copy(); th.thumbnail((2400, 600))
    bg = Image.new('RGBA', th.size, (60, 60, 60, 255)); bg.alpha_composite(th)
    bg.convert('RGB').save(DBG + name + '-long-dbg.jpg')

for kind in ['walk', 'idle']:
    run(f'knight-{kind}-w', f'knight-{kind}-w-fixed.png', 270, (0.55, 0.9), back=200)
    run(f'knight-{kind}-nw', f'knight-{kind}-nw.png', 190, (0.64, 0.92))
    run(f'knight-{kind}-n', f'knight-{kind}-n.png', 190, (0.64, 0.92), mirror=True)
