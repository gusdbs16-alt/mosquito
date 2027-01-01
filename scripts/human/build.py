"""사람을 만든다: 몸 → 옷 → 이불 → 굽기. 단계마다 tmp/human에 남겨 두고, 바뀐 단계부터 다시 한다.
쓰는 법: python scripts/human/build.py [body|wear|quilt|settle|bake|paint] [끝 단계]"""
import os, pickle, sys, time
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from cloth import Cloth
from field import Field, field
from mh import Fit, Obj, normals, subdivide, tris
from pose import ARMS, BED, Body, Z

MH, SYS, OUT = 'tmp/mh/src/makehuman/data', 'tmp/mh/sys', 'tmp/human'
CLOSED = [('expression/units/asian/eye-left-closure', 1), ('expression/units/asian/eye-right-closure', 1)]
save = lambda k, x: pickle.dump(x, open(f'{OUT}/{k}.pkl', 'wb'))
load = lambda k: pickle.load(open(f'{OUT}/{k}.pkl', 'rb'))


def body():
    B = Body(MH); B.solve(ARMS); shut = sum(B.delta(p) * k for p, k in CLOSED); f = B.obj.f[B.obj.g == 'body']
    v = B.skin(B.v + shut); arm = sum(B.W[:, j] for j, b in enumerate(B.rig.order) if b[:5] in ('upper', 'lower', 'wrist', 'finge', 'metac') and 'leg' not in b)
    lo, hi = [-215, 40, -172], [-28, 88, -72]
    save('body', dict(B=B, shut=shut, v=v, f=f, arm=arm, whole=field(v, f, .7, lo=lo, hi=hi), trunk=field(v, f[arm[f].max(1) < .5], .7, lo=lo, hi=hi, hollow=False)))


def pieces(q):
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    e = np.concatenate([q.f[:, [i, (i + 1) % 4]] for i in range(4)]); return connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(q.v),) * 2), False)[1]


def cut(f, keep): f = f[keep]; u, i = np.unique(f, return_inverse=True); return u, i.reshape(f.shape)


def wear():
    S = load('body'); B = S['B']; d = f'{SYS}/clothes/male_casualsuit06'; F = Fit(f'{d}/male_casualsuit06.mhclo'); q = Obj(f'{d}/{F.obj}'); l = pieces(q); flat = F.place(B.v); W = F.skin(B.W); out = {}
    for name, piece in [('shirt', 0), ('shorts', 1)]:
        rest = flat.copy(); hem = -113.
        if name == 'shorts':  # 청바지를 무릎 위에서 잘라 헐렁한 반바지로 만든다
            keep = (l[q.f].min(1) == piece) & (flat[q.f][:, :, 1].max(1) > hem)
            for s in (-1, 1):
                leg = (l == piece) & (np.sign(flat[:, 0]) == s) & (flat[:, 1] < -84); c = np.array([s * 13., 0, .5]); k = np.clip((-84 - flat[leg, 1]) / 28, 0, 1)[:, None]; rest[leg] = flat[leg] + (flat[leg] - c) * [1, 0, 1] * k * -.07
        else: keep = l[q.f].min(1) == piece
        if name == 'shorts':  # 밑단을 가지런히
            e = np.sort(np.stack([q.f[keep], np.roll(q.f[keep], -1, 1)], 2).reshape(-1, 2), 1); g, n = np.unique(e, axis=0, return_counts=True); rim = np.unique(g[n == 1]); rim = rim[rest[rim, 1] < -95]; rest[rim, 1] = hem - 1
        u, f = cut(q.f, keep); uv, ft = cut(q.ft, keep); x, r, w = B.skin(rest, W)[u], rest[u], W[u]
        t = q.vt[uv]
        for _ in range(2 if name == 'shorts' else 1): r1, f1 = subdivide(r, f)[:2]; x = subdivide(x, f)[0]; t, ft = subdivide(t, ft, smooth=False)[:2]; r, f = r1, f1
        c = Cloth(x, f, r * (1.035 if name == 'shirt' else 1.), bend=.012 if name == 'shirt' else .1, thick=.35); D = S['whole']
        if name == 'shorts': belt = r[:, 1] > r[:, 1].max() - 5; c.w[belt] = 0
        else: belt = r[:, 1] > -27.5; c.w[belt] = 0
        t0 = time.time(); c.run(110, D, gap=.3, mu=.35, floor=BED - 2.6, selfhit=False); print(name, len(c.x), '점', round(time.time() - t0, 1), '초, 가장 깊이 파고든 곳', D(c.x).min().round(2))
        if name == 'shirt':  # 겨드랑이처럼 눌려 구겨진 곳을 편다
            e = np.unique(np.sort(np.concatenate([f[:, [i, (i + 1) % 4]] for i in range(4)]), 1), axis=0); n = np.bincount(e.ravel(), minlength=len(c.x))[:, None]
            for _ in range(5): s = np.zeros_like(c.x); np.add.at(s, e[:, 0], c.x[e[:, 1]]); np.add.at(s, e[:, 1], c.x[e[:, 0]]); c.x = np.where(belt[:, None], c.x, c.x * .5 + s / n * .5)
        out[name] = dict(v=c.x, f=f, t=t, ft=ft, rest=r)
    save('wear', out)


def quilt():
    S, C = load('body'), load('wear'); T = S['trunk']; h = .8; nx, nz = 126, 112; r = np.random.default_rng(4)
    from field import points
    X = points(T.lo, T.d.shape, T.h); d = T.d.copy()
    for k in ('shirt', 'shorts'): # 옷 입은 몸
        from field import sample
        from scipy.spatial import cKDTree
        P, _, _ = sample(C[k]['v'], C[k]['f'], .5); q, _ = cKDTree(P).query(X, workers=8, distance_upper_bound=2.); d = np.minimum(d, np.where(np.isfinite(q), q - .15, 9).reshape(d.shape))
    D = Field(T.lo, d, T.h)
    from scipy.ndimage import gaussian_filter
    u, w = np.meshgrid(np.arange(nx) * h, np.arange(nz) * h, indexing='ij'); rest = np.stack([u, 0 * u, w], -1).reshape(-1, 3)
    bump = sum(gaussian_filter(r.standard_normal((nx, nz)), q) * np.array(q).max() * k for q, k in [((3, 6), 2.6), ((9, 4), 3.5), ((3, 9), 2.4), ((7, 7), 4.)]); edge = np.minimum(np.minimum(i := np.arange(nx)[:, None], nx - 1 - i), np.minimum(j := np.arange(nz)[None], nz - 1 - j)); bump = (bump * np.clip(edge / 22, 0, 1)).reshape(-1)  # 가장자리는 반듯하게
    a = .13; x = rest * [.95, 1, .95]; cs, sn = np.cos(a), np.sin(a); z = x[:, 2] - h * nz * .94
    x = np.stack([-151 + x[:, 0] * cs + z * sn, 79 + bump, -101 - x[:, 0] * sn + z * cs], 1)
    i = np.arange(nx * nz).reshape(nx, nz); f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    c = Cloth(x, f, rest, bend=.015, thick=.72); t0 = time.time()
    def tug(c, n):  # 자다가 끌어당긴 자리: 몇 군데를 살짝 모은다
        if n == 70:
            for px, pz in [(-120, -118), (-76, -128), (-88, -112), (-136, -134)]:
                d = np.hypot(c.x[:, 0] - px, c.x[:, 2] - pz); k = np.exp(-(d / 11) ** 2)[:, None]; c.v += k * np.stack([(px - c.x[:, 0]) * 3, 0 * d + 45, (pz - c.x[:, 2]) * 9], 1)
    c.run(170, D, gap=.5, mu=.75, wall=(-189, -72), hook=tug); c.run(50, D, gap=.5, mu=.95, damp=.88, wall=(-189, -72)); print('이불', len(x), '점', round(time.time() - t0, 1), '초')
    save('quilt', dict(v=c.x, f=f, rest=rest, clothed=D))


def settle():
    """손을 이불과 요 위에 내려놓는다"""
    from scipy.interpolate import LinearNDInterpolator
    S, C, q = load('body'), load('wear'), load('quilt'); B = S['B']; P = np.concatenate([q['v'] + [0, .5, 0], C['shirt']['v'], C['shorts']['v']]); top = LinearNDInterpolator(q['v'][:, [0, 2]], q['v'][:, 1], fill_value=BED); wt = B.skin(B.v)
    arms = {k: dict(a) for k, a in ARMS.items()}; J = B.rig.order
    bone = lambda s, *k: sum(B.W[:, j] for j, b in enumerate(J) if b.endswith('.' + s) and b.startswith(k))
    for s in 'LR':
        pick = lambda w, t: np.nonzero((w > t) & (np.arange(len(w)) < 13380))[0]; palm, fore = pick(bone(s, 'wrist', 'metac'), .7), pick(bone(s, 'lowerarm02'), .6)
        def gap(m, a): B.solve({**arms, s: a}); p = B.skin(B.v[m], B.W[m]); return p[:, 1] - np.maximum(top(p[:, [0, 2]]), BED) - .45
        f0, b0 = np.array(ARMS[s]['fingers'], float), np.array(ARMS[s]['back'], float); across = np.cross(f0, [0, 1, 0]); across /= np.linalg.norm(across); both, k = np.concatenate([palm, fore]), len(palm)
        def lay(q):  # 손바닥을 먼저 붙인다: 손목의 높이, 숙임, 기울임
            dy, pitch, roll = q; a = dict(ARMS[s]); a['wrist'] = a['wrist'] + [0, dy, 0]; a['fingers'] = f0 * [1, 0, 1] + [0, pitch, 0]; a['back'] = b0 + across * roll; g = gap(both, a); g, h = g[:k], g[k:]; low = np.sort(g)[:k // 3]
            return 7 * max(0, -g.min() - .25) + 3 * max(0, -h.min()) + 2 * low.mean() + .25 * max(h.min(), 0) + .3 * abs(roll) + 1.5 * abs(pitch - f0[1]), a, g.min(), low.mean(), h.min()
        first = min((lay((y, p, r))[0], (y, p, r)) for y in np.arange(-6, 5, 1.) for p in np.arange(-.48, .25, .16) for r in (-.3, 0, .3))[1]
        best = min((lay((first[0] + y, first[1] + p, first[2] + r)) for y in (-.5, 0, .5) for p in (-.08, 0, .08) for r in (-.15, 0, .15)), key=lambda q: q[0])
        a = best[1]; a['curl'] = list(a['curl'])
        for i in range(1, 6):  # 손가락은 저마다 닿을 때까지 늘어뜨린다
            m = pick(bone(s, f'finger{i}-'), .7); got = None
            for c in np.linspace(-.12, .3 if i == 1 else .75, 20):
                a['curl'][i - 1] = (c, max(c, 0) * .7 + .1 + .03 * i, max(c, 0) * .35 + .06); g = gap(m, a); t = np.sort(g)[:len(g) // 3]; cost = 8 * max(0, -g.min() - .1) + t.mean() + .7 * abs(c - .06)
                if got is None or cost < got[0]: got = (cost, a['curl'][i - 1], g.min())
            a['curl'][i - 1] = got[1]
        arms[s] = a; print(s, '손목', a['wrist'].round(1), '손가락', a['fingers'].round(2), '손등', a['back'].round(2), '틈: 손바닥', np.round(best[2:], 2), '굽힘', [round(float(c[0]), 2) for c in a['curl']])
    B.solve(arms); S['v'] = B.skin(B.v + S['shut']); save('settled', dict(B=B, v=S['v'], f=S['f'], shut=S['shut'], arm=S['arm']))


def look(path='tmp/k.png'):
    from look import sheet, shot
    S, C = load('settled' if os.path.exists(f'{OUT}/settled.pkl') else 'body'), load('wear'); Q = [(S['v'], tris(S['f']), normals(S['v'], S['f']), (.8, .6, .5))] + [(C[k]['v'], tris(C[k]['f']), normals(C[k]['v'], C[k]['f']), c) for k, c in (('shirt', (.75, .76, .78)), ('shorts', (.3, .36, .45)))]
    if os.path.exists(f'{OUT}/quilt.pkl'): q = load('quilt'); Q.append((q['v'], tris(q['f']), normals(q['v'], q['f']), (.55, .62, .6)))
    bed = np.array([[-232, BED, -190], [-20, BED, -190], [-20, BED, -70], [-232, BED, -70.]]); Q.append((bed, np.array([[0, 1, 2], [0, 2, 3]]), np.tile([0, 1., 0], (4, 1)), (.6, .6, .65)))
    sheet(path, [shot(Q, e, a, (900, 600), k) for e, a, k in [((-60, 150, 40), (-125, 50, -125), 40), ((-140, 110, -60), (-165, 58, -125), 40), ((-100, 100, -95), (-135, 62, -130), 45), ((-40, 100, -60), (-100, 50, -115), 45)]])


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); steps = ['body', 'wear', 'quilt', 'settle', 'bake', 'paint']; a = sys.argv[1] if len(sys.argv) > 1 else 'body'; end = sys.argv[2] if len(sys.argv) > 2 else 'paint'
    if a == 'look': look()
    else:
        for k in steps[steps.index(a):steps.index(end) + 1]:
            t = time.time()
            if k in ('bake', 'paint'): import bake as out; getattr(out, k)(load, SYS)
            else: globals()[k]()
            print(k, round(time.time() - t, 1), '초', flush=True)
