#!/usr/bin/env python3
"""Turn a walk-in-place video on a flat green background into an 8:1 walk sheet.

  python3 video_to_sheet.py walk_front.mp4 char_base_walk_front.png

Steps: read every frame with ffmpeg, key out the green, find the length of one
walk cycle (two steps) by comparing frames, pick the cycle that loops best,
take 8 evenly spaced frames from it, line them up (same body centre, feet on
one ground line) and save them side by side in square cells.
"""
import argparse
import subprocess
import sys

import numpy as np
from PIL import Image


def read_frames(path):
    probe = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
         "stream=width,height", "-of", "csv=p=0", path],
        capture_output=True, text=True, check=True).stdout.strip().split(",")
    w, h = int(probe[0]), int(probe[1])
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", path, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
        capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, h, w, 3)


def key_green(rgb):
    """Alpha from how much greener than red and blue a pixel is; then remove green spill."""
    f = rgb.astype(np.float32)
    r, g, b = f[..., 0], f[..., 1], f[..., 2]
    excess = g - np.maximum(r, b)
    alpha = np.clip(1 - (excess - 25) / 45, 0, 1)
    g2 = np.where(excess > 0, np.maximum(r, b) + np.clip(excess, 0, 12), g)
    out = np.dstack([r, g2, b, alpha * 255]).clip(0, 255).astype(np.uint8)
    return out


def body_box(alpha):
    ys, xs = np.nonzero(alpha > 128)
    return xs.min(), ys.min(), xs.max(), ys.max()


def torso_centre_x(alpha):
    x0, y0, x1, y1 = body_box(alpha)
    h = y1 - y0
    band = alpha[y0 + int(h * 0.18): y0 + int(h * 0.45)] > 128
    xs = np.nonzero(band)[1]
    return xs.mean()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("out")
    ap.add_argument("--frames", type=int, default=8)
    ap.add_argument("--cell", type=int, default=512)
    ap.add_argument("--min-cycle", type=float, default=0.8, help="seconds")
    ap.add_argument("--max-cycle", type=float, default=2.6, help="seconds")
    ap.add_argument("--fps", type=float, default=24)
    ap.add_argument("--from", dest="t0", type=float, default=0.5,
                    help="ignore the video before this second (the model eases in, or the pose settles)")
    a = ap.parse_args()

    frames = read_frames(a.video)
    keyed = [key_green(f) for f in frames]
    alphas = [k[..., 3] for k in keyed]
    n = len(keyed)

    # Small legs-only masks, centred on the torso, to compare poses.
    def legs(k):
        al = alphas[k]
        x0, y0, x1, y1 = body_box(al)
        cx = int(torso_centre_x(al))
        h = y1 - y0
        top = y0 + int(h * 0.5)
        half = int(h * 0.3)
        crop = al[top:y1 + 1, max(0, cx - half): cx + half]
        return np.asarray(Image.fromarray(crop).resize((48, 64))).astype(np.float32) / 255

    L = [legs(k) for k in range(n)]
    lo, hi = int(a.min_cycle * a.fps), int(a.max_cycle * a.fps)
    best = None
    first = int(a.fps * a.t0)
    for p in range(lo, min(hi, n - first - 2) + 1):
        d = np.mean([np.abs(L[i] - L[i + p]).mean() for i in range(first, n - p)])
        if best is None or d < best[0]:
            best = (d, p)
    period = best[1]
    # The start whose cycle closes on itself best, away from the first second
    # (the model eases in from the still picture).
    starts = range(min(int(a.fps * a.t0), n - period - 1), n - period)
    start = min(starts, key=lambda s: np.abs(L[s] - L[s + period]).mean())
    picks = [start + round(i * period / a.frames) for i in range(a.frames)]
    print(f"cycle {period} frames ({period / a.fps:.2f}s), start frame {start}, picks {picks}")

    # Line up: torso centre on the cell centre, lowest foot on one ground line.
    cut = []
    for k in picks:
        al = alphas[k]
        x0, y0, x1, y1 = body_box(al)
        cut.append((keyed[k], torso_centre_x(al), y1, y1 - y0))
    tallest = max(c[3] for c in cut)
    half_w = 0
    for (img, cx, _, _), k in zip(cut, picks):
        x0, _, x1, _ = body_box(alphas[k])
        half_w = max(half_w, cx - x0, x1 - cx)
    scale = (a.cell * 0.9) / max(tallest, 2 * half_w)
    ground = int(a.cell * 0.96)
    sheet = Image.new("RGBA", (a.cell * a.frames, a.cell), (0, 0, 0, 0))
    for i, (img, cx, bottom, _) in enumerate(cut):
        im = Image.fromarray(img)
        im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
        cell = Image.new("RGBA", (a.cell, a.cell), (0, 0, 0, 0))  # anything outside the cell is cut off
        cell.paste(im, (a.cell // 2 - round(cx * scale), ground - round(bottom * scale)))
        sheet.paste(cell, (i * a.cell, 0))
    sheet.save(a.out)
    print("saved", a.out, sheet.size)


if __name__ == "__main__":
    sys.exit(main())
