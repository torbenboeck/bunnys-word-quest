#!/usr/bin/env python3
"""split-sheet.py — split a grid contact-sheet of sprites (on a near-black background)
into individual transparent PNGs named by id, sized for the concept catalog.

Usage:
  python3 scripts/split-sheet.py <sheet.png> <cols> <rows> <id1,id2,...> [--out assets/concepts] [--size 1024] [--tol 48]

The ids are listed in row-major order (left→right, top→bottom). The background is keyed
to transparency by flood-filling near-black from the four corners, so dark pixels INSIDE
a sprite are preserved. Each sprite is trimmed to its content and centered on a square
transparent canvas.
"""
import sys, os
from collections import deque
from PIL import Image


def key_black_bg(im, tol):
    """Flood-fill near-black from the borders → transparent (keeps interior darks)."""
    im = im.convert("RGBA")
    px = im.load()
    W, H = im.size
    seen = bytearray(W * H)
    dq = deque()
    for x in range(W):
        dq.append((x, 0)); dq.append((x, H - 1))
    for y in range(H):
        dq.append((0, y)); dq.append((W - 1, y))
    while dq:
        x, y = dq.popleft()
        if x < 0 or y < 0 or x >= W or y >= H:
            continue
        i = y * W + x
        if seen[i]:
            continue
        seen[i] = 1
        r, g, b, a = px[x, y]
        if r > tol or g > tol or b > tol:
            continue
        px[x, y] = (r, g, b, 0)
        dq.extend([(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)])
    return im


def main():
    a = sys.argv[1:]
    sheet, cols, rows, ids = a[0], int(a[1]), int(a[2]), a[3].split(",")
    out, size, tol = "assets/concepts", 1024, 48
    i = 4
    while i < len(a):
        if a[i] == "--out": out = a[i + 1]; i += 2
        elif a[i] == "--size": size = int(a[i + 1]); i += 2
        elif a[i] == "--tol": tol = int(a[i + 1]); i += 2
        else: i += 1

    os.makedirs(out, exist_ok=True)
    img = Image.open(sheet).convert("RGBA")
    W, H = img.size
    cw, ch = W // cols, H // rows
    margin = int(size * 0.06)
    inner = size - 2 * margin

    n = 0
    for r in range(rows):
        for c in range(cols):
            if n >= len(ids):
                break
            cell = img.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch))
            cell = key_black_bg(cell, tol)
            bbox = cell.getbbox()
            if bbox:
                cell = cell.crop(bbox)
            w2, h2 = cell.size
            scale = min(inner / w2, inner / h2)
            if scale < 1.0:  # only shrink, never upscale (keep crisp pixels)
                cell = cell.resize((max(1, int(w2 * scale)), max(1, int(h2 * scale))), Image.NEAREST)
            canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
            canvas.paste(cell, ((size - cell.size[0]) // 2, (size - cell.size[1]) // 2), cell)
            path = os.path.join(out, ids[n] + ".png")
            canvas.save(path)
            print("wrote", path, "from cell", (r, c), "content", cell.size)
            n += 1
    print(f"done: {n} sprites → {out}")


if __name__ == "__main__":
    main()
