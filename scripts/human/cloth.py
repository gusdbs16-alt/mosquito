"""천 시뮬레이션 (XPBD). 몸의 거리장과 요 위에 천을 떨어뜨리고, 천끼리도 겹치지 않게 한다"""
import numpy as np
from numba import njit, prange
from mh import tris


def links(f):
    """늘어남을 막는 변과, 접힘을 막는 마주 보는 점의 쌍"""
    t = tris(f); e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); opp = np.concatenate([t[:, 2], t[:, 0], t[:, 1]])
    u, inv, c = np.unique(e, axis=0, return_inverse=True, return_counts=True); inv = inv.reshape(-1); o = np.argsort(inv, kind='stable'); s = np.concatenate([[0], np.cumsum(c)])[:-1]; two = c == 2
    return u, np.stack([opp[o[s[two]]], opp[o[s[two] + 1]]], 1)


def color(e, n):
    """같은 색의 변은 점을 나누지 않으므로 함께 풀 수 있다"""
    used = [set() for _ in range(n)]; c = np.zeros(len(e), int)
    for i, (a, b) in enumerate(e.tolist()):
        k = 0
        while k in used[a] or k in used[b]: k += 1
        used[a].add(k); used[b].add(k); c[i] = k
    o = np.argsort(c, kind='stable'); return o, np.concatenate([[0], np.cumsum(np.bincount(c))])


@njit(cache=True, parallel=True)
def _pull(x, w, e, r, k, cut):
    for c in range(len(cut) - 1):
        for i in prange(cut[c], cut[c + 1]):
            a, b = e[i, 0], e[i, 1]; s = w[a] + w[b]
            if s == 0: continue
            dx, dy, dz = x[a, 0] - x[b, 0], x[a, 1] - x[b, 1], x[a, 2] - x[b, 2]; l = (dx*dx + dy*dy + dz*dz) ** .5
            if l < 1e-9: continue
            g = (l - r[i]) / l / (s + k[i]); x[a, 0] -= w[a]*g*dx; x[a, 1] -= w[a]*g*dy; x[a, 2] -= w[a]*g*dz; x[b, 0] += w[b]*g*dx; x[b, 1] += w[b]*g*dy; x[b, 2] += w[b]*g*dz


@njit(cache=True)
def _at(D, lo, h, x, y, z):
    a, b, c = (x - lo[0]) / h, (y - lo[1]) / h, (z - lo[2]) / h
    if a < 0 or b < 0 or c < 0 or a >= D.shape[0] - 1 or b >= D.shape[1] - 1 or c >= D.shape[2] - 1: return 9.
    i, j, k = int(a), int(b), int(c); a -= i; b -= j; c -= k
    return ((D[i,j,k]*(1-a)+D[i+1,j,k]*a)*(1-b)+(D[i,j+1,k]*(1-a)+D[i+1,j+1,k]*a)*b)*(1-c)+((D[i,j,k+1]*(1-a)+D[i+1,j,k+1]*a)*(1-b)+(D[i,j+1,k+1]*(1-a)+D[i+1,j+1,k+1]*a)*b)*c


@njit(cache=True, parallel=True)
def _hit(x, p, w, D, lo, h, gap, floor, mu, wall):
    for i in prange(len(x)):
        if w[i] == 0: continue
        d = _at(D, lo, h, x[i, 0], x[i, 1], x[i, 2]) - gap
        if d < 0:
            e = .3; n0 = _at(D, lo, h, x[i,0]+e, x[i,1], x[i,2]) - _at(D, lo, h, x[i,0]-e, x[i,1], x[i,2]); n1 = _at(D, lo, h, x[i,0], x[i,1]+e, x[i,2]) - _at(D, lo, h, x[i,0], x[i,1]-e, x[i,2]); n2 = _at(D, lo, h, x[i,0], x[i,1], x[i,2]+e) - _at(D, lo, h, x[i,0], x[i,1], x[i,2]-e)
            l = max((n0*n0 + n1*n1 + n2*n2) ** .5, 1e-9); n0 /= l; n1 /= l; n2 /= l; d = max(d, -1.); x[i, 0] -= d*n0; x[i, 1] -= d*n1; x[i, 2] -= d*n2
            m0, m1, m2 = x[i,0]-p[i,0], x[i,1]-p[i,1], x[i,2]-p[i,2]; s = m0*n0 + m1*n1 + m2*n2; m0 -= s*n0; m1 -= s*n1; m2 -= s*n2; t = (m0*m0 + m1*m1 + m2*m2) ** .5
            f = 1. if t < mu * -d else min(1., mu * -d / max(t, 1e-9)); x[i, 0] -= f*m0; x[i, 1] -= f*m1; x[i, 2] -= f*m2
        if x[i, 1] < floor:
            d = floor - x[i, 1]; x[i, 1] = floor; m0, m2 = x[i,0]-p[i,0], x[i,2]-p[i,2]; t = (m0*m0 + m2*m2) ** .5; f = min(1., mu * d * 1.5 / max(t, 1e-9)); x[i, 0] -= f*m0; x[i, 2] -= f*m2
        if x[i, 2] > wall[1]: x[i, 2] = wall[1]
        if x[i, 2] < wall[0]: x[i, 2] = wall[0]


@njit(cache=True)
def _self(x, x0, w, r):
    n = len(x); H = 1 << 16; head = np.full(H, -1, np.int64); nxt = np.full(n, -1, np.int64); cx = np.floor(x / r).astype(np.int64)
    for i in range(n): k = ((cx[i,0]*73856093) ^ (cx[i,1]*19349663) ^ (cx[i,2]*83492791)) & (H - 1); nxt[i] = head[k]; head[k] = i
    for i in range(n):
        for a in range(-1, 2):
            for b in range(-1, 2):
                for c in range(-1, 2):
                    j = head[(((cx[i,0]+a)*73856093) ^ ((cx[i,1]+b)*19349663) ^ ((cx[i,2]+c)*83492791)) & (H - 1)]
                    while j >= 0:
                        if j > i and w[i] + w[j] > 0:
                            dx, dy, dz = x[i,0]-x[j,0], x[i,1]-x[j,1], x[i,2]-x[j,2]; d = dx*dx + dy*dy + dz*dz
                            if 1e-12 < d < r*r:
                                ex, ey, ez = x0[i,0]-x0[j,0], x0[i,1]-x0[j,1], x0[i,2]-x0[j,2]; lim = min(r, (ex*ex + ey*ey + ez*ez) ** .5); d = d ** .5
                                if d < lim: g = (lim - d) / d / (w[i] + w[j]); x[i,0] += w[i]*g*dx; x[i,1] += w[i]*g*dy; x[i,2] += w[i]*g*dz; x[j,0] -= w[j]*g*dx; x[j,1] -= w[j]*g*dy; x[j,2] -= w[j]*g*dz
                        j = nxt[j]


class Cloth:
    def __init__(self, x, f, rest=None, bend=.02, stretch=1e-6, thick=.8):
        rest = x if rest is None else rest; self.x, self.f, self.rest, self.thick = x.copy(), f, rest.copy(), thick; self.v = np.zeros_like(x); self.w = np.ones(len(x)); s, b = links(f); e = np.concatenate([s, b])
        k = np.concatenate([np.full(len(s), stretch), np.full(len(b), bend)]); o, self.cut = color(e, len(x)); self.e, self.k = e[o], k[o]; self.r = np.linalg.norm(rest[self.e[:, 0]] - rest[self.e[:, 1]], axis=1)

    def run(self, n, D, gap=.45, floor=45.2, dt=1/60, sub=8, mu=.5, g=981., damp=.98, wall=(-1e9, 1e9), hook=None, selfhit=True):
        h = dt / sub; k = self.k / (h * h) * 1e-4
        for i in range(n):
            if hook: hook(self, i)
            for _ in range(sub):
                p = self.x.copy(); m = self.w > 0; self.v[m, 1] -= g * h; self.v *= damp ** (1 / sub); s = np.linalg.norm(self.v, axis=1); self.v *= np.minimum(1, 250 / np.maximum(s, 1e-9))[:, None]; self.x[m] += self.v[m] * h
                _pull(self.x, self.w, self.e, self.r, k, self.cut)
                if selfhit: _self(self.x, self.rest, self.w, self.thick)
                _hit(self.x, p, self.w, D.d, D.lo, D.h, gap, floor + gap * .5, mu, np.array(wall, float)); self.v = (self.x - p) / h; self.v[~m] = 0
        return self
