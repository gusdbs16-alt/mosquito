"""만드는 도중에 눈으로 보는 작은 그림"""
import numpy as np
from numba import njit
from PIL import Image


@njit(cache=True)
def _draw(z, rgb, S, T, C):
    h, w = z.shape
    for t in range(len(T)):
        a, b, c = S[T[t, 0]], S[T[t, 1]], S[T[t, 2]]
        if a[2] <= 1 or b[2] <= 1 or c[2] <= 1: continue
        x0, x1 = max(0, int(min(a[0], b[0], c[0]))), min(w - 1, int(max(a[0], b[0], c[0])) + 1)
        y0, y1 = max(0, int(min(a[1], b[1], c[1]))), min(h - 1, int(max(a[1], b[1], c[1])) + 1)
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9: continue
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d; q = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d
                if u < 0 or q < 0 or u + q > 1: continue
                k = a[2] + u * (b[2] - a[2]) + q * (c[2] - a[2])
                if k < z[y, x]:
                    z[y, x] = k
                    for i in range(3): rgb[y, x, i] = C[T[t, 0], i] * (1 - u - q) + C[T[t, 1], i] * u + C[T[t, 2], i] * q


def shot(parts, eye, at, size=(900, 600), fov=40, up=(0, 1, 0), light=(.4, .8, .5)):
    """parts: (점, 삼각형, 법선, 색)"""
    eye, at, up, L = (np.asarray(q, float) for q in (eye, at, up, light)); L = L / np.linalg.norm(L)
    f = at - eye; f /= np.linalg.norm(f); r = np.cross(f, up); r /= np.linalg.norm(r); u = np.cross(r, f); w, h = size; k = h / 2 / np.tan(np.radians(fov / 2))
    z = np.full((h, w), 1e9); rgb = np.full((h, w, 3), .32)
    for v, t, n, c in parts:
        d = v - eye; S = np.stack([d @ r, d @ u, d @ f], 1); S[:, 0] = w / 2 + S[:, 0] / np.maximum(S[:, 2], .01) * k; S[:, 1] = h / 2 - S[:, 1] / np.maximum(S[:, 2], .01) * k
        C = np.broadcast_to(np.asarray(c, float), v.shape) * (.25 + .75 * np.clip(n @ L, 0, 1) + .15 * np.clip(-(n @ f), 0, 1))[:, None]
        _draw(z, rgb, S, t.astype(np.int64), np.ascontiguousarray(C))
    return Image.fromarray((np.clip(rgb, 0, 1) ** (1 / 1.5) * 255).astype(np.uint8))


def sheet(path, shots, cols=2):
    w, h = shots[0].size; o = Image.new('RGB', (w * cols, h * -(-len(shots) // cols)))
    for i, s in enumerate(shots): o.paste(s, (i % cols * w, i // cols * h))
    o.save(path)
