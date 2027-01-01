"""게임이 읽는 파일로 굽는다.
src/assets/human/mesh.bin  화면의 메시들   src/assets/human/field.bin  부딪힘의 거리장과 부위
src/core/human.json        뼈대의 자리, 거리장의 크기
두 bin은 gzip이고, 앞 4바이트가 목차(JSON)의 길이다"""
import gzip, json, os, struct
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
from field import Field, points, sample
from mh import Fit, Obj, normals, subdivide, tris
from pose import BED, Z, unit
from shade import Scene, even, ground

OUT = 'src/assets/human'
ZONE = ['face', 'ear', 'neck', 'arm', 'hand', 'calf', 'foot', 'hair', 'cloth', 'blanket']


def rims(f):
    """열린 가장자리의 고리들 (방향 있는 변)"""
    e = np.stack([f, np.roll(f, -1, 1)], 2).reshape(-1, 2); e = e[e[:, 0] != e[:, 1]]; n = int(f.max()) + 1; k = e[:, 0] * n + e[:, 1]; open_ = e[~np.isin(k, e[:, 1] * n + e[:, 0])]
    nxt = {a: b for a, b in open_.tolist()}; out = []
    while nxt:
        a = next(iter(nxt)); l = []
        while a in nxt: l.append(a); a = nxt.pop(a)
        out.append(l)
    return out


def capped(v, f):
    """뚫린 곳을 막아 속이 찬 덩어리로 만든다"""
    v, f = v.copy(), [f]
    for l in rims(f[0]):
        if len(l) < 3: continue
        c = len(v); v = np.concatenate([v, v[l].mean(0)[None]]); b = np.roll(l, -1); f.append(np.stack([b, l, np.full(len(l), c), np.full(len(l), c)], 1))
    return v, np.concatenate(f)


def solid(parts, h, pad=1.6):
    """덩어리들을 합친 거리장과, 칸마다 가장 가까운 부위. parts: (점, 면, 면마다의 부위)"""
    got = []
    for v, f, z in parts:
        m = len(f); w, g = capped(v, f); zz = np.concatenate([z, np.full(len(g) - m, ZONE.index('cloth'))]); P, N, T = sample(w, g, h / 1.8, face_normals(w, g)); t2 = np.concatenate([np.arange(len(g)), np.nonzero(g[:, 2] != g[:, 3])[0]]); got.append((P, N, zz[t2[T]]))
    A = np.concatenate([p for p, _, _ in got]); lo = A.min(0) - pad; n = np.ceil((A.max(0) + pad - lo) / h).astype(int) + 1; X = points(lo, n, h); d = np.full(len(X), 99.); zone = np.zeros(len(X), np.uint8)
    for P, N, z in got:
        q = np.ones(n, bool); q[tuple(np.clip(np.round((P - lo) / h).astype(int), 0, n - 1).T)] = False; e = ndimage.distance_transform_edt(q); near = e < 4; i = np.nonzero(near.ravel())[0]
        t, j = cKDTree(P).query(X[i], workers=8); s = np.einsum('ij,ij->i', X[i] - P[j], N[j]); c = np.abs(s) / np.maximum(t, 1e-9); s = np.where((t < .6 * h) & (c < .3), s, np.copysign(t, s))
        # 부호: 겉면에 바짝 붙은 칸은 법선으로, 나머지는 판의 가장자리에서 번져 닿는 칸만 밖이다
        b = np.full(n, 99.); b[near] = s; wall = np.abs(b) < .87 * h; lab, _ = ndimage.label(~wall); edge = np.unique(np.concatenate([np.take(lab, k, a).ravel() for a in range(3) for k in (0, -1)])); out = np.isin(lab, edge[edge > 0]); at = ndimage.distance_transform_edt(~near, return_distances=False, return_indices=True)
        b = np.where(near, np.abs(b), e * h); b = np.where(wall, 0, np.where(out, b, -b)); i = np.zeros(n); i[near] = s; b = np.where(wall, i, b)
        zn = np.zeros(n, np.uint8); zn[near] = z[j]; zn = zn[tuple(at)]; b = b.ravel(); k = b < d; d[k] = b[k]; zone[k] = zn.ravel()[k]
    return Field(lo, d.reshape(n), h), zone.reshape(n)


def face_normals(v, f):
    """각진 곳에서도 안팎이 맞도록 모서리 각으로 무게를 준 법선"""
    t = tris(f); out = np.zeros_like(v); n = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); n /= np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]
    for i in range(3):
        a, b = v[t[:, (i + 1) % 3]] - v[t[:, i]], v[t[:, (i + 2) % 3]] - v[t[:, i]]; w = np.arccos(np.clip((a * b).sum(1) / np.maximum(np.linalg.norm(a, axis=1) * np.linalg.norm(b, axis=1), 1e-12), -1, 1)); np.add.at(out, t[:, i], n * w[:, None])
    return out / np.maximum(np.linalg.norm(out, axis=1), 1e-12)[:, None]


class Pack:
    def __init__(self): self.head, self.data, self.n = {}, [], 0
    def put(self, a):
        b = np.ascontiguousarray(a).tobytes(); at = self.n; b += b'\0' * (-len(b) % 4); self.data.append(b); self.n += len(b); return at
    def write(self, path):
        h = json.dumps(self.head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); raw = struct.pack('<I', len(h)) + h + b''.join(self.data); z = gzip.compress(raw, 9, mtime=0); open(path, 'wb').write(z); print(path, len(raw) // 1024, 'KB →', len(z) // 1024, 'KB')


def weld(f, ft):
    """점과 무늬 좌표의 짝마다 한 점"""
    k = np.stack([f.reshape(-1), ft.reshape(-1)], 1); u, i = np.unique(k, axis=0, return_inverse=True); return u[:, 0], u[:, 1], i.reshape(f.shape)


def thin(x, size):
    """열마다 앞의 값과의 차이를 적고, 낮은 바이트와 높은 바이트를 나눠 모은다"""
    d = np.diff(x, axis=0, prepend=0).T.reshape(-1); b = (d % (1 << 8 * size)).astype({1: 'u1', 2: '<u2', 4: '<u4'}[size]); return b.view(np.uint8).reshape(-1, size).T


def mesh(pack, name, v, f, uv, ft, N, **extra):
    """extra: 점마다의 값. 정수 16비트로 줄이고 눈금을 적는다"""
    a, b, g = weld(f, ft); t = tris(g).astype(np.uint32); o = {'n': len(a), 'tri': len(t)}
    _, first = np.unique(g[:, [0, 1, 2, 3]].reshape(-1), return_index=True); o2 = np.argsort(first); back = np.empty_like(o2); back[o2] = np.arange(len(o2)); a, b, g = a[o2], b[o2], back[g]; t = tris(g).astype(np.int64)  # 나오는 차례로 적으면 잘 줄어든다
    def q16(x): lo, hi = x.min(0), x.max(0); s = np.maximum((hi - lo) / 65535, 1e-9); return {'at': pack.put(thin(np.round((x - lo) / s).astype(np.int64), 2)), 'lo': lo.round(6).tolist(), 's': s.tolist()}
    o['position'] = q16(v[a]); o['uv'] = q16(uv[b]); o['normal'] = {'at': pack.put(thin(np.round(N[a] * 127).astype(np.int64), 1))}; o['index'] = pack.put(thin(t.reshape(-1, 1), 4))
    for k, x in extra.items(): x = x[a]; o[k] = {**q16(x.reshape(len(a), -1)), 'size': x.reshape(len(a), -1).shape[1]}
    pack.head[name] = o; print(f'  {name}: 점 {len(a)}, 삼각형 {len(t)}')


def regions(B, rest, f):
    """맨살이 보이는 곳: 머리와 네 팔다리"""
    W, J = B.W, B.rig.order; yf, xf = rest[f][:, :, 1].mean(1), rest[f][:, :, 0].mean(1); grp = lambda *k: W[:, [j for j, b in enumerate(J) if any(b.startswith(x) for x in k)]].sum(1)
    side = lambda s, *k: W[:, [j for j, b in enumerate(J) if b.endswith('.' + s) and any(b.startswith(x) for x in k)]].sum(1)
    parts = {'head': (yf > -36) & (np.abs(xf) < 13) & (grp('upperarm')[f].max(1) < .02)}
    for s, k in (('R', 'armL'), ('L', 'armR')): a0, a1 = B.H[f'upperarm01.{s}'][0], B.H[f'lowerarm01.{s}'][0]; d = unit(a1 - a0); parts[k] = (side(s, 'upperarm', 'lowerarm', 'wrist', 'finger', 'metacarpal')[f].min(1) > .5) & (((rest[f].mean(1) - a0) @ d) > 9)
    for s, k in (('R', 'legL'), ('L', 'legR')): parts[k] = (yf < -102) & (np.sign(xf) == (1 if s == 'L' else -1))
    return parts


def paint(load, SYS):
    os.makedirs(OUT, exist_ok=True); B = load('body')['B']; f, ft = B.obj.f[B.obj.g == 'body'], B.obj.ft[B.obj.g == 'body']; parts = regions(B, B.v, f)
    def tex(src, name, size=None, q=86, mode=None):
        i = Image.open(f'{SYS}/{src}'); i = i.convert(mode) if mode else i; i = i.resize((size, size), Image.LANCZOS) if size and size != i.size[0] else i; i.save(f'{OUT}/{name}.webp', quality=q, method=6, exact=True); print(f'  {name}.webp', os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB')
    pick = lambda *k: ft[np.any([parts[q] for q in k], 0)]; even(f'{SYS}/skins/young_asian_male/young_lightskinned_male_diffuse3.png', B.obj, {'arm': pick('armL', 'armR'), 'leg': pick('legL', 'legR'), 'head': pick('head')}).save(f'{OUT}/skin.webp', quality=90, method=6); tex('hair/short01/short01_diffuse.png', 'hair', 1024); tex('eyebrows/eyebrow009/eyebrow009.png', 'brows', 256); tex('eyelashes/eyelashes01/eyelashes01.png', 'lashes', 256); tex('eyes/materials/brown_eye.png', 'eyes', 512); tex('clothes/male_casualsuit06/male_casualsuit06_normal.png', 'folds', 1024, 88)


def bake(load, SYS):
    os.makedirs(OUT, exist_ok=True); S, C, Q = load('settled'), load('wear'), load('quilt'); B, shut = S['B'], S['shut']; J = B.rig.order; n0 = 13380; rest = B.v; W = B.W
    grp = lambda *k: W[:, [j for j, b in enumerate(J) if any(b.startswith(x) for x in k)]].sum(1)
    side = lambda s, *k: W[:, [j for j, b in enumerate(J) if b.endswith('.' + s) and any(b.startswith(x) for x in k)]].sum(1)
    f, ft = B.obj.f[B.obj.g == 'body'], B.obj.ft[B.obj.g == 'body']; pos = S['v']; yf, xf = rest[f][:, :, 1].mean(1), rest[f][:, :, 0].mean(1)
    awake = B.skin(rest + B.delta('expression/units/asian/eyebrows-left-down') * .7 + B.delta('expression/units/asian/eyebrows-right-down') * .7) - B.skin(rest + shut); snore = B.skin(rest + shut + B.delta('expression/units/asian/mouth-open') * .42) - B.skin(rest + shut)
    joint, tail = B.joint, B.tail; real, field, core = Pack(), Pack(), {}; later = []; pack = type('Later', (), {'head': real.head})()  # 메시는 그늘을 잰 다음에 적는다
    def mesh(_, name, v, f, uv, ft, N, **extra): later.append((name, v, f, uv, ft, N, extra))

    # ---- 살 ----
    ear = np.zeros(len(pos), bool)
    for s in ('l', 'r'): ear |= np.linalg.norm(B.T(f'ears/{s}-ear-scale-incr'), axis=1) > .004
    parts = regions(B, rest, f)
    skin = {}
    for name, m in parts.items():
        u, g = np.unique(f[m], return_inverse=True); g = g.reshape(-1, 4); tu, tg = np.unique(ft[m], return_inverse=True); tg = tg.reshape(-1, 4); x, ex = pos[u], [awake[u], snore[u], ear[u][:, None].astype(float)]; t = B.obj.vt[tu]
        for _ in range(1 if name == 'head' else 2):
            x2, g2, ex, _ = subdivide(x, g, ex); t, tg, _, _ = subdivide(t, tg, smooth=False); x, g = x2, g2
        N = normals(x, g); skin[name] = (x, g, ex)
        if name == 'head':
            x1 = normals(x + ex[0], g) - N; x2 = normals(x + ex[1], g) - N
            mesh(pack, name, x, g, t, tg, N, awake=ex[0], snore=ex[1], awakeN=x1, snoreN=x2)
        else: mesh(pack, name, x, g, t, tg, N)

    m = (yf < -72) & (yf > -104) & (np.abs(xf) < 24); u, g = np.unique(f[m], return_inverse=True); tu, tg = np.unique(ft[m], return_inverse=True); x = pos[u]; g, tg = g.reshape(-1, 4), tg.reshape(-1, 4); N = normals(x, g)
    mesh(pack, 'waist', x - N * .15, g, B.obj.vt[tu], tg, N)  # 웃옷 밑단이 들린 사이로 보이는 허리춤. 바지의 천으로 그린다

    # ---- 얼굴에 붙는 것 ----
    def card(name, path, levels=0, off=0.):
        F = Fit(f'{path}.mhclo'); q = Obj(f'{os.path.dirname(path)}/{F.obj}'); w = F.skin(W); v = B.skin(F.place(rest + shut), w); up = B.skin(F.place(rest + B.delta('expression/units/asian/eyebrows-left-down') * .7 + B.delta('expression/units/asian/eyebrows-right-down') * .7), w) - v; g, tg, t = q.f, q.ft, q.vt
        for _ in range(levels): v2, g2, (up,), _ = subdivide(v, g, [up]); t, tg, _, _ = subdivide(t, tg, smooth=False); v, g = v2, g2
        N = normals(v, g); mesh(pack, name, v + N * off, g, t, tg, N, **({} if name in ('hair', 'eyes') else {'awake': up})); return v, g, N
    hair = card('hair', f'{SYS}/hair/short01/short01', 1); card('brows', f'{SYS}/eyebrows/eyebrow009/eyebrow009', 1, .03); card('lashes', f'{SYS}/eyelashes/eyelashes01/eyelashes01', 1)
    F = Fit(f'{SYS}/eyes/high-poly/high-poly.mhclo'); q = Obj(f'{SYS}/eyes/high-poly/{F.obj}'); ev = B.skin(F.place(rest), F.skin(W)); mesh(pack, 'eyes', ev, q.f, q.vt, q.ft, normals(ev, q.f)); mid = ev[:, 2] > Z
    core['eyes'] = [ev[mid == s].mean(0).round(3).tolist() for s in (False, True)]

    # ---- 옷: 팔다리를 따라가는 정도를 함께 적는다 ----
    F = Fit(f'{SYS}/clothes/male_casualsuit06/male_casualsuit06.mhclo'); raw = F.place(rest); K = cKDTree(raw); cw = F.skin(W); near = lambda r: (lambda d, i: (cw[i] * (1 / (d + .05))[..., None]).sum(1) / (1 / (d + .05)).sum(1)[:, None])(*K.query(r, k=4))
    cloth = {}
    for name, keys, (a, b) in (('shirt', ('upperarm', 'lowerarm'), ('R', 'L')), ('shorts', ('upperleg', 'lowerleg'), ('R', 'L'))):
        c = C[name]; w = near(c['rest']); pick = lambda s: w[:, [j for j, q in enumerate(J) if q.endswith('.' + s) and any(q.startswith(k) for k in keys)]].sum(1).clip(0, 1); pull = np.stack([pick(a), pick(b)], 1)
        N = normals(c['v'], c['f']); mesh(pack, name, c['v'], c['f'], c['t'], c['ft'], N, pull=pull); cloth[name] = (c['v'], c['f'], pull)

    # ---- 이불: 두께가 있는 천 ----
    v, g = Q['v'], Q['f']; N = normals(v, g); flip = 1 if N[:, 1].mean() > 0 else -1
    if flip < 0: g = g[:, ::-1]; N = -N
    m = len(v); r = np.array(rims(g)[0]); b = np.roll(r, -1); two = np.concatenate([v + N * .28, v - N * .28]); f2 = np.concatenate([g, g[:, ::-1] + m, np.stack([b, r, r + m, b + m], 1)]); uv = np.concatenate([Q['rest'][:, [0, 2]]] * 2); N2 = np.concatenate([N, -N])
    hem = np.minimum.reduce([uv[:, 0], uv[:, 0].max() - uv[:, 0], uv[:, 1], uv[:, 1].max() - uv[:, 1]]); mesh(pack, 'blanket', two, f2, uv, f2, N2, hem=np.clip(1 - hem / 12, 0, 1))
    top = heights(v + N * .28, g)

    # ---- 베개: 머리에 눌린 자리 ----
    h = 1.; gx, gz = np.meshgrid(np.arange(-225, -183.9, h), np.arange(Z - 34, Z + 34.1, h), indexing='ij'); ux, uz = np.abs((gx + 204.5) / 20.5), np.abs((gz - Z) / 34); k = (1 - ux ** 3.2).clip(0) * (1 - uz ** 4).clip(0); rng = np.random.default_rng(2); wrinkle = ndimage.gaussian_filter(rng.standard_normal(gx.shape), (1.3, 3.2)) * 2.2
    y = BED + 11.5 * k ** .42 + wrinkle * k ** .5 * .5; P = np.concatenate([pos[np.unique(f[parts['head']])], S['v'][np.unique(f[(yf < -30) & (yf > -45)])]])
    for a in np.linspace(-.85, .85, 9):  # 고개를 돌려도 파묻히지 않게 지나는 자리를 모두 누른다
        R = P - [0, 58., Z]; R = np.stack([R[:, 0], R[:, 1] * np.cos(a) - R[:, 2] * np.sin(a), R[:, 1] * np.sin(a) + R[:, 2] * np.cos(a)], 1) + [0, 58., Z]; low = R[R[:, 1] < 60]; d, i = cKDTree(low[:, [0, 2]]).query(np.stack([gx, gz], -1).reshape(-1, 2)); cap = np.where(d < 1.6, low[i, 1] + .7, 99).reshape(gx.shape); y = np.minimum(y, cap)
    y = np.minimum(y, ndimage.gaussian_filter(y, 1.6) + .25); y = np.maximum(ndimage.gaussian_filter(y, .7), BED + .05); a, b = gx.shape; i = np.arange(a * b).reshape(a, b); pf = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); pv = np.stack([gx, y, gz], -1).reshape(-1, 3)
    out = (k.reshape(-1)[pf].max(1) > 0); pf = pf[out]; pv, pf, _, _ = subdivide(pv, pf); pn = normals(pv, pf)
    if pn[:, 1].mean() < 0: pf = pf[:, ::-1]; pn = -pn
    mesh(pack, 'pillow', pv, pf, pv[:, [0, 2]], pf, pn)

    # ---- 부딪힘 ----
    zid = {k: i for i, k in enumerate(ZONE)}; groups = {}
    def part(name, zones): x, g, _ = skin[name]; return x, g, zones(x[g].mean(1), skin[name][2])
    jaw = lambda c: np.einsum('ij,j->i', c - joint['head'], unit(joint['head'] - joint['neck01']))
    def face(c, ex): e = ex[2][skin['head'][1]].max(1)[:, 0] > .5; return np.where(e, zid['ear'], np.where((jaw(c) < .5) & (c[:, 1] < pos[:, 1].max()), zid['neck'], zid['face']))
    def limb(a, b, over, cut, near_, far_): d = unit(b - a); return lambda c, ex: np.where((c - a) @ d > cut, far_, near_)
    groups['head'] = solid([part('head', face)], .45)
    hv, hg, hn = hair; P, _, _ = sample(hv, hg, .3); hull = head_shell(P, pos[np.unique(f[parts['head']])]); groups['hair'] = hull
    groups['torso'] = solid([cutout(cloth['shirt'], lambda p: p.sum(1) <= .55, zid), cutout(cloth['shorts'], lambda p: p.sum(1) <= .6, zid)], .8)
    for i, (k, s) in enumerate((('armL', 'R'), ('armR', 'L'))):
        w = joint[f'wrist.{s}']; d = unit(w - joint[f'lowerarm01.{s}']); groups[k] = solid([part(k, lambda c, ex: np.where((c - w) @ d > .3, zid['hand'], zid['arm'])), cutout(cloth['shirt'], lambda p: p[:, i] > .55, zid)], .5)
    for i, (k, s) in enumerate((('legL', 'R'), ('legR', 'L'))):
        w = joint[f'foot.{s}']; d = unit(w - joint[f'lowerleg01.{s}']); groups[k] = solid([part(k, lambda c, ex: np.where((c - w) @ d > -2.5, zid['foot'], zid['calf'])), cutout(cloth['shorts'], lambda p: p[:, i] > .6, zid)], .6)
    groups['blanket'] = under(v + N * .28, g, top, .7, zid['blanket']); groups['pillow'] = under(pv, pf, heights(pv, pf), .8, zid['blanket'])

    # ---- 그늘: ao의 첫 값은 모두 있을 때, 둘째는 팔(또는 제 몸 말고 다른 것)이 떠났을 때 ----
    sc = Scene({**groups, 'blanket': (sheet(v, g, .7), None)}); arms = ('armL', 'armR')
    for name, v_, f_, uv_, ft_, N_, extra in later:
        own = name in parts; free = dict(only=(name,)) if own and name != 'head' else dict(only=(name,) if name in ('blanket', 'pillow') else ('torso',) if name in ('shirt', 'shorts', 'waist') else tuple(k for k in groups if k not in arms)); soft = .9 if name in ('hair', 'brows', 'lashes', 'eyes') else .5; skip = ('hair',) if name in ('hair', 'brows', 'lashes', 'eyes') else ()
        full = sc.open(v_, N_, skip=skip, start=soft); less = sc.open(v_, N_, start=soft, floor=-99. if own or name in ('shirt', 'shorts', 'blanket') else None, **free)
        if 'pull' in extra: less = np.maximum(less, .85 * extra['pull'].max(1))  # 소매와 바짓단은 팔다리와 함께 몸에서 떨어진다
        globals()['mesh'](real, name, v_, f_, uv_, ft_, N_, ao=np.stack([full, np.maximum(full, less)], 1), **extra)
    shade, lo2, h2 = ground(sc); real.head['ground'] = {'at': real.put(thin(shade.reshape(-1, 4).astype(np.int64), 1)), 'n': list(shade.shape[:2]), 'lo': lo2, 'h': h2}; real.write(f'{OUT}/mesh.bin')
    core['groups'] = {}
    for k, (F, zn) in groups.items():
        d = np.clip(np.round(F.d * 200), -1200, 1600).astype(np.int16); e = np.diff(d, axis=2, prepend=0); z = zn[::2, ::2, ::2]; lo, hi = F.lo, F.hi
        field.head[k] = {'d': field.put((e % 65536).astype('<u2').view(np.uint8).reshape(-1, 2).T), 'z': field.put(z)}; core['groups'][k] = {'lo': lo.round(3).tolist(), 'n': list(F.d.shape), 'h': F.h, 'zones': [ZONE[i] for i in np.unique(zn[np.abs(F.d) < 1])]}; print(f'  {k}: 칸 {F.d.size // 1000}천')
    field.write(f'{OUT}/field.bin')

    # ---- 뼈대 ----
    R3 = lambda p: np.round(p, 3).tolist(); core['zones'] = ZONE
    def chain(s, k): 
        if k == 'hand': a = [joint[f'upperarm01.{s}'], joint[f'lowerarm01.{s}'], joint[f'wrist.{s}'], joint[f'finger3-1.{s}']]; f = unit(a[3] - a[2]); k2, k5 = joint[f'finger2-1.{s}'], joint[f'finger5-1.{s}']; u = np.cross(f, k2 - k5); u = unit(u * np.sign(u[1]))
        else: a = [joint[f'upperleg01.{s}'], joint[f'lowerleg01.{s}'], joint[f'foot.{s}'], joint[f'toe2-1.{s}']]; f = unit(a[3] - a[2]); u = unit(np.array([-1., 0, 0]) - f * -f[0])
        return {'p': [R3(x) for x in a], 'f': R3(f), 'u': R3(u)}
    core['chains'] = {'armL': chain('R', 'hand'), 'armR': chain('L', 'hand'), 'legL': chain('R', 'foot'), 'legR': chain('L', 'foot')}
    core['neck'] = {'from': R3(joint['neck01']), 'to': R3(joint['head'] + unit(joint['head'] - joint['neck01']) * .5), 'axis': [round(float(joint['neck03'][0]), 3), 58.0, Z]}
    core['mouth'] = R3(pos[np.linalg.norm(snore, axis=1).argmax()]); core['crown'] = R3(pos[np.unique(f[parts['head']])][:, 0].min()); json.dump(core, open('src/core/human.json', 'w'), separators=(',', ':'))


def cutout(c, keep, zid):
    v, g, pull = c; m = keep(pull[g].mean(1)); u, q = np.unique(g[m], return_inverse=True); return v[u], q.reshape(-1, 4), np.full(m.sum(), zid['cloth'])


def head_shell(P, skull, h=.6):
    """머리카락: 머리에서 머리카락이 덮은 높이까지를 찬 덩어리로 본다"""
    lo = P.min(0) - 2; n = np.ceil((P.max(0) + 2 - lo) / h).astype(int) + 1; q = np.zeros(n, bool); q[tuple(np.round((P - lo) / h).astype(int).T)] = True; q = ndimage.binary_closing(q, iterations=2)
    d = ndimage.distance_transform_edt(~q) * h - ndimage.distance_transform_edt(q) * h; d = ndimage.gaussian_filter(d, .8) + .15; return Field(lo, d, h), np.full(n, ZONE.index('hair'), np.uint8)


def heights(v, f, h=.4):
    """위에서 내려다본 높이 지도. 접힌 천에서는 가장 위"""
    P, _, _ = sample(v, f, h / 2); lo = P[:, [0, 2]].min(0) - h; n = np.ceil((P[:, [0, 2]].max(0) - lo) / h).astype(int) + 2; i = np.round((P[:, [0, 2]] - lo) / h).astype(int); y = np.full(n, -99.); np.maximum.at(y, tuple(i.T), P[:, 1])
    hole = ndimage.binary_closing(y > 0, iterations=2) & (y < 0); at = ndimage.distance_transform_edt(y < 0, return_distances=False, return_indices=True); y = np.where(hole, y[tuple(at)], y)
    def top(x, z): q = np.stack([(np.ravel(x) - lo[0]) / h, (np.ravel(z) - lo[1]) / h]); on = ndimage.map_coordinates((y > 0).astype(float), q, order=1) > .5; near = y[tuple(at)]; return np.where(on, ndimage.map_coordinates(near, q, order=1, mode='nearest'), -99).reshape(np.shape(x))
    return top


def sheet(v, f, h, thick=.3):
    """속이 빈 천 한 장의 거리장. 이불 밑의 그늘을 잴 때 쓴다"""
    lo = v.min(0) - 6; n = np.ceil((v.max(0) + 6 - lo) / h).astype(int) + 1; P, _, _ = sample(v, f, h / 2); d, _ = cKDTree(P, balanced_tree=False).query(points(lo, n, h), workers=8, distance_upper_bound=8.); return Field(lo, np.minimum(d, 8.).reshape(n) - thick, h)


def under(v, f, top, h, zone):
    """윗면 아래로 요까지 찬 덩어리"""
    lo = np.array([v[:, 0].min() - 2, BED - 1.5, v[:, 2].min() - 2]); n = np.ceil((np.array([v[:, 0].max() + 2, v[:, 1].max() + 2, v[:, 2].max() + 2]) - lo) / h).astype(int) + 1; X = points(lo, n, h); P, _, _ = sample(v, f, h / 2)
    side = []
    for l in rims(f):
        for p in v[l]: k = max(1, int((p[1] - BED) / (h / 2))); side.append(np.stack([np.full(k, p[0]), BED + np.arange(k) * h / 2, np.full(k, p[2])], 1))
    P = np.concatenate([P] + side); P = P[np.unique(np.round(P / (h * .4)).astype(int), axis=0, return_index=True)[1]]; d, _ = cKDTree(P, balanced_tree=False).query(X, workers=8, distance_upper_bound=8.); d = np.minimum(d, 8.); g = X.reshape(*n, 3); H = top(g[:, 0, :, 0], g[:, 0, :, 2]); inside = (X[:, 1].reshape(n) < H[:, None, :]); return Field(lo, np.where(inside, -d.reshape(n), d.reshape(n)), h), np.full(n, zone, np.uint8)
