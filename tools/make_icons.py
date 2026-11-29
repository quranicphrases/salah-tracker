#!/usr/bin/env python3
"""Draws the app icons (PNG) from the same design as icons/icon.svg. Standard library only.

Run from the repo root:  python3 tools/make_icons.py
"""
import math
import os
import struct
import zlib

BG = (15, 110, 86)        # deep green
WHITE = (255, 255, 255)
AMBER = (239, 159, 39)

# Design in a 0..100 box: 3 rows x 3 columns of shapes. circle, square, circle; last circle is amber (made up).
COLS = (28, 50, 72)
ROWS = (30, 50, 70)
HALF = 8.5


def shapes(scale):
    out = []
    for ri, y in enumerate(ROWS):
        for ci, x in enumerate(COLS):
            cx = 50 + (x - 50) * scale
            cy = 50 + (y - 50) * scale
            kind = 'square' if ci == 1 else 'circle'
            color = AMBER if (ri == 2 and ci == 2) else WHITE
            alpha = 1.0 if ci == 1 else 0.82
            out.append((kind, cx, cy, HALF * scale, color, alpha))
    return out


def rrect_sdf(px, py, cx, cy, half, r):
    qx = abs(px - cx) - half + r
    qy = abs(py - cy) - half + r
    return math.hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - r


def render(size, full_bleed, scale=1.0):
    k = size / 100.0
    items = shapes(scale)
    px_rows = []
    for y in range(size):
        row = bytearray([0])  # PNG filter type 0
        for x in range(size):
            fx, fy = (x + 0.5) / k, (y + 0.5) / k
            if full_bleed:
                bg_a = 1.0
            else:
                d = rrect_sdf(fx, fy, 50, 50, 50, 22) * k
                bg_a = max(0.0, min(1.0, 0.5 - d))
            r, g, b, a = BG[0], BG[1], BG[2], bg_a
            for kind, cx, cy, half, color, alpha in items:
                if abs(fx - cx) > half + 1 or abs(fy - cy) > half + 1:
                    continue
                if kind == 'circle':
                    d = (math.hypot(fx - cx, fy - cy) - half) * k
                else:
                    d = rrect_sdf(fx, fy, cx, cy, half, 2.4 * scale) * k
                cov = max(0.0, min(1.0, 0.5 - d)) * alpha
                if cov <= 0:
                    continue
                oa = cov + a * (1 - cov)
                r = (color[0] * cov + r * a * (1 - cov)) / oa
                g = (color[1] * cov + g * a * (1 - cov)) / oa
                b = (color[2] * cov + b * a * (1 - cov)) / oa
                a = oa
            row += bytes((int(r + 0.5), int(g + 0.5), int(b + 0.5), int(a * 255 + 0.5)))
        px_rows.append(bytes(row))
    return b''.join(px_rows)


def write_png(path, size, raw):
    def chunk(tag, data):
        c = struct.pack('>I', len(data)) + tag + data
        return c + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)
    png = b'\x89PNG\r\n\x1a\n'
    png += chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0))
    png += chunk(b'IDAT', zlib.compress(raw, 9))
    png += chunk(b'IEND', b'')
    with open(path, 'wb') as f:
        f.write(png)


def main():
    out = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'icons')
    os.makedirs(out, exist_ok=True)
    jobs = [
        ('icon-192.png', 192, False, 1.0),
        ('icon-512.png', 512, False, 1.0),
        ('icon-maskable-512.png', 512, True, 0.9),   # full bleed, content kept inside the safe zone
        ('apple-touch-icon.png', 180, True, 1.0),     # iOS rounds the corners itself
        ('favicon-32.png', 32, False, 1.0),
    ]
    for name, size, bleed, scale in jobs:
        write_png(os.path.join(out, name), size, render(size, bleed, scale))
        print('wrote', name)


if __name__ == '__main__':
    main()
