"""메시에서 부호 있는 거리장을 만든다"""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from mh import normals, tris


def sample(v, f, gap=.25, n=None):
    """면 위에 고르게 뿌린 점, 그 법선, 점이 놓인 삼각형"""
    N = normals(v, f) if n is None else n; t = tris(f); a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]
    k = np.ceil(np.maximum.reduce([np.linalg.norm(b - a, axis=1), np.linalg.norm(c - a, axis=1), np.linalg.norm(c - b, axis=1)]) / gap).astype(int).clip(1, 400)
    P, M, T = [], [], []
    for m in np.unique(k):
        i = np.nonzero(k == m)[0]; q = np.array([(x / m, y / m) for x in range(m + 1) for y in range(m + 1 - x)])
        w = np.stack([1 - q.sum(1), q[:, 0], q[:, 1]], 1)
        P.append(np.einsum('kj,ijd->ikd', w, v[t[i]]).reshape(-1, 3)); M.append(np.einsum('kj,ijd->ikd', w, N[t[i]]).reshape(-1, 3)); T.append(np.repeat(i, len(q)))
    P, M, T = np.concatenate(P), np.concatenate(M), np.concatenate(T); return P, M / np.maximum(np.linalg.norm(M, axis=1), 1e-9)[:, None], T


class Field:
    def __init__(self, lo, d, h): self.lo, self.d, self.h = np.asarray(lo, float), d, h
    @property
    def hi(self): return self.lo + (np.array(self.d.shape) - 1) * self.h
    def __call__(self, p):
        q = (np.asarray(p) - self.lo) / self.h; c = np.clip(q, 0, np.array(self.d.shape) - 1)
        return ndimage.map_coordinates(self.d, c.T, order=1, mode='nearest') + np.linalg.norm(q - c, axis=1) * self.h


def points(lo, n, h): return np.stack(np.meshgrid(*[lo[i] + np.arange(n[i]) * h for i in range(3)], indexing='ij'), -1).reshape(-1, 3)


def field(v, f, h, pad=3, lo=None, hi=None, hollow=True):
    """hollow: 밖과 이어지지 않은 빈 곳(입속)을 메운다"""
    P, N, _ = sample(v, f, h / 2); u = v[np.unique(f)]; lo = u.min(0) - pad if lo is None else np.asarray(lo, float); hi = u.max(0) + pad if hi is None else np.asarray(hi, float)
    n = np.ceil((hi - lo) / h).astype(int) + 1; X = points(lo, n, h)
    def go(P, N):
        q = np.ones(n, bool); q[tuple(np.clip(np.round((P - lo) / h).astype(int), 0, n - 1).T)] = False; e, at = ndimage.distance_transform_edt(q, return_indices=True)
        out = e * h; band = np.nonzero((e < 3.5).ravel())[0]; x = X[band]; d, i = cKDTree(P).query(x, workers=8); r = x - P[i]; s = np.einsum('ij,ij->i', r, N[i]); k = np.abs(s) / np.maximum(d, 1e-9)
        s = np.where(d < .6 * h, np.where(k > .2, np.copysign(d, s), s), np.copysign(d, s)); b = np.zeros(out.size); b[band] = s; b = b.reshape(n)
        return np.where(e < 3.5, b, np.copysign(out, b[tuple(ndimage.distance_transform_edt(e >= 3.5, return_distances=False, return_indices=True))])) # 먼 칸의 부호는 가까운 칸을 따른다
    d = go(P, N)
    if hollow:
        lab, _ = ndimage.label(d > 0); out = np.unique(np.concatenate([lab[0].ravel(), lab[-1].ravel(), lab[:, :, 0].ravel(), lab[:, :, -1].ravel(), lab[:, -1].ravel()])); big = np.isin(lab, out[out > 0])
        if (lab > 0).sum() > big.sum():
            near = ndimage.binary_dilation(big, iterations=2); i = np.clip(np.round((P - lo) / h).astype(int), 0, n - 1); keep = near[tuple(i.T)]; d = np.copysign(np.abs(go(P[keep], N[keep])), np.where(big, 1, -1))
    return Field(lo, d, h)
