"""그늘과 살빛. 점마다 둘레에 얼마나 가려졌는지 재고, 살 무늬의 얼룩덜룩한 색을 고른다"""
import numpy as np
from numba import njit, prange
from PIL import Image, ImageDraw
from scipy import ndimage
from skimage import color
from field import points
from pose import BED


@njit(cache=True, parallel=True)
def _open(P, N, D, lo, h, dirs, floor, far, start):
    out = np.zeros(len(P)); S = D.shape
    for i in prange(len(P)):
        nx, ny, nz = N[i]; sx = 1. if nz >= 0 else -1.; a = -1. / (sx + nz); b = nx * ny * a; tx, ty, tz = 1. + sx * nx * nx * a, sx * b, -sx * nx; bx, by, bz = b, sx + ny * ny * a, -ny; got = 0.
        for k in range(len(dirs)):
            u, v, w = dirs[k]; dx, dy, dz = tx*u + bx*v + nx*w, ty*u + by*v + ny*w, tz*u + bz*v + nz*w; t = start; vis = 1.; x0, y0, z0 = P[i, 0] + nx * .25, P[i, 1] + ny * .25, P[i, 2] + nz * .25
            while t < far:
                x, y, z = x0 + dx*t, y0 + dy*t, z0 + dz*t; d = y - floor; p, q, r = (x - lo[0]) / h, (y - lo[1]) / h, (z - lo[2]) / h
                if 0 <= p < S[0] - 1 and 0 <= q < S[1] - 1 and 0 <= r < S[2] - 1:
                    l, m, n = int(p), int(q), int(r); p -= l; q -= m; r -= n
                    e = ((D[l,m,n]*(1-p)+D[l+1,m,n]*p)*(1-q)+(D[l,m+1,n]*(1-p)+D[l+1,m+1,n]*p)*q)*(1-r)+((D[l,m,n+1]*(1-p)+D[l+1,m,n+1]*p)*(1-q)+(D[l,m+1,n+1]*(1-p)+D[l+1,m+1,n+1]*p)*q)*r; d = min(d, e)
                vis = min(vis, max(0., d / (.28 * t) + .15)); 
                if d < .04: vis = min(vis, t / far * .6); break
                t += max(d, .35)
            got += vis
        out[i] = got / len(dirs)
    return out


def rays(n=28):
    i = np.arange(n) + .5; r, a = np.sqrt(i / n), i * 2.399963; return np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1)


class Scene:
    """덩어리들의 거리장을 한 칸판에 모은다"""
    def __init__(self, groups, h=.7):
        self.h = h; self.lo = np.array([-222., 41., -194.]); self.n = np.ceil((np.array([-26., 92., -68.]) - self.lo) / h).astype(int) + 1; self.g = {k: self.put(F) for k, (F, _) in groups.items()}
    def put(self, F):
        out = np.full(self.n, 30., np.float32); pad = 8; a = np.clip(np.floor((F.lo - self.lo) / self.h).astype(int) - pad, 0, self.n); b = np.clip(np.ceil((F.hi - self.lo) / self.h).astype(int) + pad, 0, self.n); far = ndimage.distance_transform_edt(~self.box(a, b)) * self.h
        out[:] = far + pad * self.h * .8; s = tuple(slice(i, j) for i, j in zip(a, b)); out[s] = F(points(self.lo + a * self.h, b - a, self.h)).reshape(b - a); return out
    def box(self, a, b): m = np.zeros(self.n, bool); m[tuple(slice(i, j) for i, j in zip(a, b))] = True; return m
    def open(self, P, N, skip=(), only=None, far=26., start=.5, floor=None):
        d = np.minimum.reduce([v for k, v in self.g.items() if k not in skip and (only is None or k in only)]).astype(np.float64); return _open(P, N, d, self.lo, self.h, rays(), BED - .1 if floor is None else floor, far, start)


def ground(scene, h=1.):
    """요 위의 그늘: 늘 있는 것, 그리고 팔다리 하나가 있을 때 더해지는 몫"""
    x, z = np.arange(-222, -25, h), np.arange(-194, -67, h); g = np.stack(np.meshgrid(x, [BED + .05], z, indexing='ij'), -1).reshape(-1, 3); up = np.tile([0., 1, 0], (len(g), 1)); limbs = ('armL', 'legL', 'legR'); base = scene.open(g, up, skip=limbs, far=30.); out = [base]
    for k in limbs: out.append(np.clip(scene.open(g, up, skip=[q for q in limbs if q != k], far=30.) / np.maximum(base, .02), 0, 1))
    return np.round(np.stack(out, 1).reshape(len(x), len(z), 4) * 255).astype(np.uint8), [float(x[0]), float(z[0])], h


def even(path, obj, parts):
    """살 무늬: 다리를 팔의 빛깔에 맞추고, 입술과 눈가의 짙은 색을 눅인다. parts: 이름 → 무늬 좌표의 면"""
    im = Image.open(path).convert('RGB'); n = im.size[0]; lab = color.rgb2lab(np.asarray(im) / 255.); mask = {}
    for k, ft in parts.items():
        m = Image.new('L', (n, n)); d = ImageDraw.Draw(m)
        for q in obj.vt[ft]: d.polygon([(float(u) * n, (1 - float(v)) * n) for u, v in q], fill=255)
        mask[k] = np.asarray(m) > 0
    def low(m, s):  # 넓은 얼룩은 1/8 크기에서 잰다
        k = 8; c = lambda x: x.reshape(n // k, k, n // k, k).mean((1, 3)); g = lambda x: ndimage.gaussian_filter(c(x), s / k); w = np.maximum(g(m.astype(float)), 1e-4)
        return np.stack([np.asarray(Image.fromarray((g(lab[..., i] * m) / w).astype(np.float32)).resize((n, n), Image.BICUBIC)) for i in range(3)], -1)
    arm = np.median(lab[mask['arm']], 0); print('  살빛: 팔', arm.round(1), '다리', np.median(lab[mask['leg']], 0).round(1), '머리', np.median(lab[mask['head']], 0).round(1)); out = lab.copy()
    soft = lambda m: np.clip(ndimage.gaussian_filter(ndimage.binary_dilation(m, iterations=6).astype(float), 2), 0, 1)[..., None]
    L = low(mask['leg'], 45); leg = lab + (arm + [1., 0, 0] - L) * [.8, .85, .85]; out = out * (1 - soft(mask['leg'])) + leg * soft(mask['leg'])
    A = low(mask['arm'], 70); a = lab + (arm - A) * [.45, .6, .6]; out = out * (1 - soft(mask['arm'])) + a * soft(mask['arm'])
    H = low(mask['head'], 60); e = lab - H; e[..., 1] = np.where(e[..., 1] > 0, e[..., 1] * .62, e[..., 1]); e[..., 0] = np.where(e[..., 0] < -3, -3 + (e[..., 0] + 3) * .55, e[..., 0]); head = H + (np.median(H[mask['head']], 0) - H) * .3 + e; out = out * (1 - soft(mask['head'])) + head * soft(mask['head'])
    return Image.fromarray((np.clip(color.lab2rgb(out), 0, 1) * 255).round().astype(np.uint8))
