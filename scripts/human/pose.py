"""몸을 만들어 눕힌다. 결과는 게임의 LAID 좌표(cm): 머리 -x, 발 +x, 위 +y, 몸의 가운데 z=-130, 요의 윗면 y=45.2"""
import numpy as np
from mh import Obj, Rig, Fit, target

TALL, Z, BED = 172., -130., 45.2
G = np.array([[0, -1, 0], [0, 0, 1], [-1, 0, 0]], float)   # MakeHuman(x 왼쪽, y 위, z 앞) → 누운 좌표
MIX = [('macrodetails/asian-male-young', 1), ('macrodetails/universal-male-young-averagemuscle-averageweight', .8), ('macrodetails/universal-male-young-minmuscle-averageweight', .2),
       ('macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions', .35)]

unit = lambda a: np.asarray(a, float) / np.linalg.norm(a)
def about(axis, a):
    x, y, z = unit(axis); c, s = np.cos(a), np.sin(a); t = 1 - c
    return np.array([[t*x*x+c, t*x*y-s*z, t*x*z+s*y], [t*x*y+s*z, t*y*y+c, t*y*z-s*x], [t*x*z-s*y, t*y*z+s*x, t*z*z+c]])
def swing(a, b):
    a, b = unit(a), unit(b); c = np.cross(a, b); s = np.linalg.norm(c)
    return np.eye(3) if s < 1e-9 else about(c, np.arctan2(s, a @ b))
def frame(f, u): f = unit(f); u = unit(u - f * (u @ f)); return np.stack([f, u, np.cross(f, u)], 1)
def twist_of(R, axis):
    """R에서 axis 둘레로 비튼 각"""
    p = unit(np.cross(axis, [.3, .9, .2])); q = swing(R @ axis, axis) @ R @ p; return np.arctan2(np.cross(p, q) @ axis, p @ q)


class Body:
    def __init__(self, data):
        self.data = data; o = self.obj = Obj(f'{data}/3dobjs/base.obj'); n = len(o.v)
        v = o.v + sum(self.T(p) * k for p, k in MIX); body = v[o.f[o.g == 'body']].reshape(-1, 3)
        self.k = TALL / (body[:, 1].max() - body[:, 1].min()); self.v = (v - [0, body[:, 1].max(), 0]) * self.k   # 정수리가 0
        self.rig = Rig(data); self.W = self.rig.matrix(n); self.H = self.rig.heads(self.v); self.R = {}; self.reach = {}

    def T(self, p): return target(f'{self.data}/targets/{p}.target', len(self.obj.v))
    def delta(self, p): return self.T(p) * self.k
    def head(self, b): return self.H[b][0]

    def solve(self, arms):
        """arms: 이불 위에 놓인 손의 자리. 뼈마다 돌린 행렬(MakeHuman 좌표)을 만든다"""
        R, H, par = {}, self.H, {b: q['parent'] for b, q in self.rig.bones.items()}; g = lambda d: G.T @ np.asarray(d, float)
        X = np.array([1., 0, 0])
        # 등과 목: 베개에 기대어 턱이 조금 당겨진다
        for b, a in [('spine03', .02), ('spine01', .03), ('neck01', .16), ('neck02', .3), ('neck03', .42), ('head', .5)]: R[b] = about(X, a)
        def limb(up, low, S, E, W, e, w):
            """위 마디와 아래 마디를 e, w 쪽으로. 관절이 접히는 방향에 맞게 위 마디를 비튼다"""
            a, b = unit(H[E][0] - H[S][0]), unit(H[W][0] - H[E][0]); e, w = unit(e), unit(w); base = swing(a, e); axis = np.cross(a, b); k = np.cross(e, w); q = base @ axis; t = np.linspace(-1.9, 1.9, 381)
            s = (np.cos(t) * (q @ k) + np.sin(t) * (np.cross(e, q) @ k) + (1 - np.cos(t)) * (e @ q) * (e @ k)) / np.linalg.norm(axis) / max(np.linalg.norm(k), 1e-6) - .05 * abs(t); U = about(e, t[s.argmax()]) @ base; L = swing(U @ b, w) @ U
            for n in up: R[n] = U
            for n in low: R[n] = L
            return U, L
        for s, side in [('L', -1), ('R', 1)]:   # L은 게임의 z가 작은 쪽
            spec = arms[s]; S = H[f'upperarm01.{s}'][0]; E0, W0 = H[f'lowerarm01.{s}'][0], H[f'wrist.{s}'][0]; A, B = np.linalg.norm(E0 - S), np.linalg.norm(W0 - E0)
            Sg = self.place(S); d = spec['wrist'] - Sg; D = min(np.linalg.norm(d), (A + B) * .995); d = unit(d); x = (A*A + D*D - B*B) / 2 / D; pole = np.asarray(spec['pole'], float); pole = unit(pole - d * (pole @ d))
            Eg = Sg + d * x + pole * np.sqrt(max(0, A*A - x*x)); Wg = Sg + d * D
            U, L = limb([f'upperarm01.{s}', f'upperarm02.{s}'], [f'lowerarm01.{s}', f'lowerarm02.{s}'], f'upperarm01.{s}', f'lowerarm01.{s}', f'wrist.{s}', g(Eg - Sg), g(Wg - Eg))
            # 손: 손가락이 향하는 쪽과 손등이 보는 쪽
            k1, k5, mid = H[f'finger2-1.{s}'][0], H[f'finger5-1.{s}'][0], H[f'finger3-1.{s}'][0]; f0 = unit(mid - W0); tip = H[f'finger3-3.{s}'][1]
            n0 = np.cross(f0, k1 - k5); n0 = unit(n0 * -np.sign(n0 @ (tip - mid - f0 * (f0 @ (tip - mid)))))   # 손등
            Hd = frame(g(spec['fingers']), g(spec['back'])) @ frame(f0, n0).T; low = unit(W0 - E0); tw = twist_of(L.T @ Hd, low)
            R[f'lowerarm01.{s}'] = L @ about(low, tw * .3); R[f'lowerarm02.{s}'] = L @ about(low, tw * .72); R[f'wrist.{s}'] = Hd
            hinge = np.cross(n0, f0)
            for i in range(1, 6):
                if i > 1: R[f'metacarpal{i-1}.{s}'] = Hd
                c = np.array(spec['curl'][i - 1]); ax = hinge
                if i == 1: ax = unit(np.cross(unit(H[f'finger1-3.{s}'][1] - H[f'finger1-1.{s}'][0]), unit(k5 - H[f'finger1-1.{s}'][0]) - n0 * .5)) 
                for j in range(3): R[f'finger{i}-{j+1}.{s}'] = Hd @ about(ax, c[:j + 1].sum())
            self.reach[s] = (Sg, Eg, Wg)
        for s, (e, w, ft, up) in {'L': ((40, -.5, -3.4), (40, -2.6, -3), (.62, .78, -.3), (-.8, .55, -.25)), 'R': ((36, .2, 21), (38, -2.2, 9), (.72, .52, .5), (-.5, .7, .62))}.items():
            U, L = limb([f'upperleg01.{s}', f'upperleg02.{s}'], [f'lowerleg01.{s}', f'lowerleg02.{s}'], f'upperleg01.{s}', f'lowerleg01.{s}', f'foot.{s}', g(e), g(w))
            a0, toe = H[f'foot.{s}'][0], H[f'toe2-1.{s}'][0]; f0 = unit(toe - a0); F = frame(g(ft), g(up)) @ frame(f0, np.array([0., 1, .2])).T; low = unit(H[f'foot.{s}'][0] - H[f'lowerleg01.{s}'][0]); tw = twist_of(L.T @ F, low)
            R[f'lowerleg02.{s}'] = L @ about(low, tw * .4); R[f'foot.{s}'] = F
            ax = unit(np.cross([0, 1, 0], f0))
            for i in range(1, 6):
                for j in range(1, 4):
                    if f'toe{i}-{j}.{s}' in H: R[f'toe{i}-{j}.{s}'] = F @ about(ax, -.12 + .1 * (j - 1) if i > 1 else -.1)
        M, at = {}, {}
        for b in self.rig.order:
            p = par[b]; M[b] = R.get(b, M[p] if p else np.eye(3)); h = H[b][0]
            at[b] = M[p] @ (h - H[p][0]) + at[p] if p else h
        self.M, self.at = M, at
        self.joint = {b: self.place(at[b]) for b in at}; self.tail = {b: self.place(M[b] @ (H[b][1] - H[b][0]) + at[b]) for b in at}

    def place(self, p): return np.asarray(p) @ G.T + [-211.5, BED + 9.6, Z]
    def skin(self, v, W=None):
        W = self.W if W is None else W; out = np.zeros_like(v)
        for j, b in enumerate(self.rig.order):
            w = W[:, j]; i = np.nonzero(w > 1e-5)[0]
            if len(i): out[i] += w[i, None] * ((v[i] - self.H[b][0]) @ self.M[b].T + self.at[b])
        return self.place(out)

CURL = [(.05, .1, .1), (.06, .16, .1), (.08, .2, .12), (.1, .24, .14), (.14, .28, .16)]
ARMS = {'L': dict(wrist=np.array([-141., 70.5, Z - 9]), pole=(.2, -.6, -1), fingers=(.5, -.16, .86), back=(.06, 1, .2), curl=[(0, .05, .1), (-.04, .1, .06), (-.02, .12, .08), (0, .16, .1), (.04, .2, .12)]),
        'R': dict(wrist=np.array([-127., 50.5, Z + 41]), pole=(.1, -.25, 1), fingers=(1, -.03, .12), back=(-.02, 1, .12), curl=CURL)}
