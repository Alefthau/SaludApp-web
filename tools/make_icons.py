#!/usr/bin/env python3
"""Genera icon-192.png e icon-512.png sin dependencias (solo stdlib).
Se ejecuta al publicar; los PNG no se guardan en el repositorio."""
import math
import os
import struct
import sys
import zlib

BG = (11, 110, 79)       # verde SaludApp
FG = (255, 255, 255)     # corazón blanco
LINE = (11, 110, 79)     # línea de pulso


def heart(x, y):
    # Corazón implícito clásico, coordenadas normalizadas [-1.3, 1.3]
    a = x * x + y * y - 1
    return a * a * a - x * x * y * y * y <= 0


def pulse(x, y):
    # Polilínea de electrocardiograma en coordenadas del corazón
    pts = [(-0.75, 0.0), (-0.3, 0.0), (-0.15, 0.35), (0.05, -0.4), (0.2, 0.0), (0.75, 0.0)]
    best = 1e9
    for (x1, y1), (x2, y2) in zip(pts, pts[1:]):
        dx, dy = x2 - x1, y2 - y1
        t = max(0.0, min(1.0, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)))
        px, py = x1 + t * dx, y1 + t * dy
        best = min(best, math.hypot(x - px, y - py))
    return best < 0.09


def render(size):
    rows = []
    radius = size * 0.19
    for j in range(size):
        row = bytearray()
        for i in range(size):
            # Esquinas redondeadas con transparencia
            cx = min(i, size - 1 - i)
            cy = min(j, size - 1 - j)
            if cx < radius and cy < radius and math.hypot(radius - cx, radius - cy) > radius:
                row += bytes((0, 0, 0, 0))
                continue
            x = (i / size - 0.5) * 2.6
            y = (0.5 - j / size) * 2.6 - 0.12
            if heart(x, y):
                color = LINE if pulse(x, y) else FG
            else:
                color = BG
            row += bytes((*color, 255))
        rows.append(b"\x00" + bytes(row))
    raw = b"".join(rows)

    def chunk(kind, data):
        c = struct.pack(">I", len(data)) + kind + data
        return c + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(raw, 9))
    png += chunk(b"IEND", b"")
    return png


def main():
    out_dir = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "icons")
    os.makedirs(out_dir, exist_ok=True)
    for size in (192, 512):
        path = os.path.join(out_dir, f"icon-{size}.png")
        with open(path, "wb") as fh:
            fh.write(render(size))
        print("escrito", path)


if __name__ == "__main__":
    main()
