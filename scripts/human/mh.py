"""MakeHuman 자료(CC0)를 읽는다: 몸 메시, 체형 타깃, 뼈대와 무게, 옷과 머리카락 맞추기. 길이는 MakeHuman의 dm이다"""
import json
import numpy as np


class Obj:
    """v: 점, vt: 무늬 좌표, f/ft: 사각형마다 점과 무늬 좌표의 번호(삼각형은 마지막을 되풀이한다), g: 면의 묶음 이름"""
    def __init__(self, path):
        v, vt, f, ft, g, name = [], [], [], [], [], ''
        for line in open(path, errors='ignore'):
            w = line.split()
            if not w: continue
            if w[0] == 'v': v.append([float(x) for x in w[1:4]])
            elif w[0] == 'vt': vt.append([float(x) for x in w[1:3]])
            elif w[0] in 'go' and len(w) > 1: name = w[1]
            elif w[0] == 'f':
                q = [c.split('/') for c in w[1:]]
                if len(q) == 3: q.append(q[2])
                f.append([int(c[0]) - 1 for c in q[:4]]); ft.append([int(c[1]) - 1 if len(c) > 1 and c[1] else 0 for c in q[:4]]); g.append(name)
        self.v, self.vt, self.f, self.ft, self.g = np.array(v), np.array(vt), np.array(f), np.array(ft), np.array(g)


def target(path, n):
    d = np.zeros((n, 3))
    for line in open(path):
        w = line.split()
        if len(w) == 4 and w[0] != '#': d[int(w[0])] = [float(x) for x in w[1:]]
    return d


class Rig:
    def __init__(self, data):
        s = json.load(open(f'{data}/rigs/default.mhskel')); self.bones, self.joints = s['bones'], s['joints']
        self.weights = json.load(open(f'{data}/rigs/default_weights.mhw'))['weights']
        self.order = []
        def put(b):
            if b in self.order: return
            p = self.bones[b]['parent']
            if p: put(p)
            self.order.append(b)
        for b in self.bones: put(b)

    def matrix(self, n):
        """점마다 뼈의 무게. 합은 1"""
        W = np.zeros((n, len(self.order)))
        for b, l in self.weights.items():
            j = self.order.index(b)
            for i, w in l: W[i, j] += w
        s = W.sum(1); W[s == 0, self.order.index('root')] = 1; s[s == 0] = 1
        return W / s[:, None]

    def heads(self, v):
        at = lambda k: v[self.joints[k]].mean(0)
        return {b: (at(q['head']), at(q['tail'])) for b, q in self.bones.items()}


class Fit:
    """.mhclo: 옷의 점을 몸의 세 점에 매단다"""
    def __init__(self, path):
        self.ref, self.w, self.d, self.scale, self.hide, self.obj, mode = [], [], [], {}, [], None, ''
        for line in open(path, errors='ignore'):
            q = line.split()
            if not q or q[0].startswith('#'): continue
            if q[0] in ('x_scale', 'y_scale', 'z_scale'): self.scale[q[0][0]] = (int(q[1]), int(q[2]), float(q[3]))
            elif q[0] == 'obj_file': self.obj = q[1]
            elif q[0] == 'verts': mode = 'v'
            elif q[0] == 'delete_verts': mode = 'd'
            elif q[0][0].isalpha(): mode = ''
            elif mode == 'v':
                if len(q) == 1: self.ref.append([int(q[0])] * 3); self.w.append([1, 0, 0]); self.d.append([0, 0, 0])
                else: self.ref.append([int(x) for x in q[:3]]); self.w.append([float(x) for x in q[3:6]]); self.d.append([float(x) for x in q[6:9]] if len(q) >= 9 else [0, 0, 0])
            elif mode == 'd':
                i = 0
                while i < len(q):
                    if i + 2 < len(q) and q[i + 1] == '-': self.hide += range(int(q[i]), int(q[i + 2]) + 1); i += 3
                    else: self.hide.append(int(q[i])); i += 1
        self.ref, self.w, self.d = np.array(self.ref), np.array(self.w), np.array(self.d)

    def place(self, body):
        s = np.array([abs(body[self.scale[k][0], i] - body[self.scale[k][1], i]) / self.scale[k][2] if k in self.scale else 1 for i, k in enumerate('xyz')])
        return (body[self.ref] * self.w[..., None]).sum(1) + self.d * s

    def skin(self, W): return (W[self.ref] * self.w[..., None]).sum(1)


def subdivide(v, f, extra=(), smooth=True):
    """Catmull-Clark 한 번. extra는 점마다의 값(무게 등)으로 v와 같은 식으로 나눈다. 새 면은 옛 면 i에서 4i..4i+3"""
    n, m = len(v), len(f); tri = f[:, 3] == f[:, 2]
    e = np.stack([f, np.roll(f, -1, 1)], 2).reshape(-1, 2); key = np.sort(e, 1)
    u, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1); k = len(u)
    bad = key[:, 0] == key[:, 1]
    count = np.bincount(inv[~bad], minlength=k)
    def go(x, soft):
        x = np.asarray(x, float); w = np.ones((m, 4)); w[tri, 3] = 0
        face = (x[f] * w[..., None]).sum(1) / w.sum(1)[:, None]; mid = x[u].mean(1)
        if not soft: return np.concatenate([x, mid, face])
        own = np.repeat(np.arange(m), 4); s = np.zeros((k, x.shape[1])); np.add.at(s, inv[~bad], face[own[~bad]])
        inner = count == 2; edge = mid.copy(); edge[inner] = (mid[inner] * 2 + s[inner]) / 4
        val = np.zeros(n); F = np.zeros_like(x); np.add.at(F, f[~tri].reshape(-1), np.repeat(face[~tri], 4, 0)); np.add.at(val, f[~tri].reshape(-1), 1)
        np.add.at(F, f[tri, :3].reshape(-1), np.repeat(face[tri], 3, 0)); np.add.at(val, f[tri, :3].reshape(-1), 1)
        ok = u[:, 0] != u[:, 1]; R = np.zeros_like(x); ev = np.zeros(n)
        for c in (0, 1): np.add.at(R, u[ok, c], mid[ok]); np.add.at(ev, u[ok, c], 1)
        val[val == 0] = 1; ev[ev == 0] = 1; N = val[:, None]
        new = (F / N + 2 * R / ev[:, None] + (N - 3) * x) / N
        rim = (count == 1) & ok; b = np.zeros(n, bool); b[u[rim].reshape(-1)] = True; B = np.zeros_like(x); bn = np.zeros(n)
        for c in (0, 1): np.add.at(B, u[rim, c], mid[rim]); np.add.at(bn, u[rim, c], 1)
        new[b] = x[b] * .5 + .5 * B[b] / bn[b, None]
        lone = np.ones(n, bool); lone[f.reshape(-1)] = False; new[lone] = x[lone]
        return np.concatenate([new, edge, face])
    E = inv.reshape(m, 4); P = n + k + np.arange(m)
    out = np.stack([np.stack([f[:, i], n + E[:, i], P, n + E[:, i - 1]], 1) for i in range(4)], 1).reshape(-1, 4)
    keep = np.ones(len(out), bool); ti = np.where(tri)[0]; keep[ti * 4 + 3] = False
    # 삼각형은 셋째 점의 옛 모서리가 둘째-셋째 모서리여야 한다
    for t in ti: out[t * 4] = [f[t, 0], n + E[t, 0], P[t], n + E[t, 3]]; out[t * 4 + 2] = [f[t, 2], n + E[t, 3], P[t], n + E[t, 1]]
    old = np.repeat(np.arange(m), 4)
    return go(v, smooth), out[keep], [go(x, False) for x in extra], old[keep]


def normals(v, f):
    a, b, c, d = (v[f[:, i]] for i in range(4)); n = np.cross(c - a, d - b); t = f[:, 2] == f[:, 3]; n[t] = np.cross(b[t] - a[t], c[t] - a[t])
    out = np.zeros_like(v)
    for i in range(4): np.add.at(out, f[:, i], n)
    return out / np.maximum(np.linalg.norm(out, axis=1), 1e-12)[:, None]


def tris(f): t = np.concatenate([f[:, [0, 1, 2]], f[f[:, 2] != f[:, 3]][:, [0, 2, 3]]]); return t
