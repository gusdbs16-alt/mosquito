// 사람의 몸. 모양은 scripts/human이 실제 인체 메시에서 구운 거리장이고, 화면의 메시도 같은 것에서 나온다.
// 좌표는 누운 자리(LAID)이고, 고개는 위를 보고 있다. 고개가 돌아간 만큼은 여기서 되돌려 잰다
import { ZoneId } from './config';
import spec from './human.json';
import type { Box3 } from './sdf';
import { V3, clamp, dot, len, norm, sub, v } from './vec';

type Triple = [number, number, number];
interface GroupSpec { lo: number[]; n: number[]; h: number; zones: string[] }
export interface ChainSpec { p: number[][]; f: number[]; u: number[] }
export const vec = (a: number[]) => v(a[0], a[1], a[2]);
const S = spec as unknown as { groups: Record<string, GroupSpec>; zones: ZoneId[]; chains: Record<string, ChainSpec>; neck: { from: number[]; to: number[]; axis: number[] }; mouth: number[]; eyes: number[][] };
export const BONES = S.chains, MOUTH0 = vec(S.mouth), EYES0 = S.eyes.map(vec);

/** 목. from에서 to까지 가는 동안 고개와 함께 돌고, axis를 지나는 x축 둘레로 돈다 */
export const NECK = { from: vec(S.neck.from), dir: norm(sub(vec(S.neck.to), vec(S.neck.from))), long: len(sub(vec(S.neck.to), vec(S.neck.from))), axis: vec(S.neck.axis) };
/** 이 점이 고개를 따라 도는 정도 0~1. 화면의 셰이더(render/human.ts)도 같은 식이다 */
export const turning = (p: V3) => { const t = clamp(dot(sub(p, NECK.from), NECK.dir) / NECK.long, 0, 1); return t * t * (3 - 2 * t); };
const roll = (p: V3, a: number): V3 => { const c = Math.cos(a), s = Math.sin(a), y = p.y - NECK.axis.y, z = p.z - NECK.axis.z; return v(p.x, NECK.axis.y + y * c - z * s, NECK.axis.z + y * s + z * c); };
/** 고개를 a만큼 돌렸을 때 p에 와 있는 살의 처음 자리 */
export function unturn(p: V3, a: number): V3 { let q = roll(p, -a * turning(p)); for (let i = 0; i < 3; i++) q = roll(p, -a * turning(q)); return q; }
export const turned = (p: V3, a: number) => roll(p, a * turning(p));

/** 칸마다 표면까지의 거리와 가장 가까운 부위를 적은 상자 */
export class Baked {
  readonly zones: ZoneId[]; readonly box: Box3;
  private d = new Int16Array(0); private z: Uint8Array = new Uint8Array(0); private readonly n: Triple; private readonly lo: V3; private readonly h: number; private readonly half: Triple;
  constructor(readonly id: string, s: GroupSpec) {
    this.zones = s.zones as ZoneId[]; this.n = s.n as Triple; this.lo = vec(s.lo); this.h = s.h; this.half = s.n.map((k) => Math.ceil(k / 2)) as Triple;
    this.box = { lo: this.lo, hi: v(this.lo.x + (s.n[0] - 1) * s.h, this.lo.y + (s.n[1] - 1) * s.h, this.lo.z + (s.n[2] - 1) * s.h) };
  }
  fill(d: Uint8Array, z: Uint8Array) { // 이웃과의 차이를 낮은 바이트와 높은 바이트로 나눠 적은 것을 푼다
    const k = d.length / 2, row = this.n[2], out = new Int16Array(k); for (let i = 0, was = 0; i < k; i++) { if (i % row === 0) was = 0; was = (was + (d[i] | (d[i + k] << 8))) << 16 >> 16; out[i] = was; }
    this.d = out; this.z = z;
  }
  get size() { return this.n[0] * this.n[1] * this.n[2]; }
  get cells() { return this.half[0] * this.half[1] * this.half[2]; }
  sd(p: V3): number { // 가장 자주 부르는 곳이라 풀어 적는다
    const n = this.n, ny = n[1], nz = n[2], D = this.d, h = this.h, a = (p.x - this.lo.x) / h, b = (p.y - this.lo.y) / h, c = (p.z - this.lo.z) / h, mx = n[0] - 1.001, my = ny - 1.001, mz = nz - 1.001;
    const x = a < 0 ? 0 : a > mx ? mx : a, y = b < 0 ? 0 : b > my ? my : b, z = c < 0 ? 0 : c > mz ? mz : c, i = x | 0, j = y | 0, k = z | 0, u = x - i, w = y - j, t = z - k, o = (i * ny + j) * nz + k, q = o + nz, O = o + ny * nz, Q = O + nz;
    const e = D[o] + (D[o + 1] - D[o]) * t, f = D[q] + (D[q + 1] - D[q]) * t, E = D[O] + (D[O + 1] - D[O]) * t, F = D[Q] + (D[Q + 1] - D[Q]) * t, l = e + (f - e) * w, d = (l + (E + (F - E) * w - l) * u) / 200;
    const X = a - x, Y = b - y, Z = c - z, s = X * X + Y * Y + Z * Z; if (s < 1e-4) return d;
    return Math.sqrt(s * h * h + (d > 0 ? d * d : 0)); // 상자 밖에서는 진짜보다 크지 않은 값
  }
  zone(p: V3): ZoneId {
    const [nx, ny, nz] = this.half, g = (q: number, o: number, n: number) => clamp(Math.round((q - o) / this.h / 2), 0, n - 1);
    return S.zones[this.z[(g(p.x, this.lo.x, nx) * ny + g(p.y, this.lo.y, ny)) * nz + g(p.z, this.lo.z, nz)]];
  }
}
export const BODY: Record<string, Baked> = Object.fromEntries(Object.entries(S.groups).map(([id, g]) => [id, new Baked(id, g)]));

/** 구운 파일은 앞 4바이트가 목차의 길이이고, 목차의 at은 그 뒤에서부터 센다 */
export function unpack(raw: ArrayBuffer): { head: Record<string, never>; at: (k: number, bytes: number) => Uint8Array } {
  const n = new DataView(raw).getUint32(0, true), start = 4 + n; return { head: JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))), at: (k, bytes) => new Uint8Array(raw, start + k, bytes) };
}
/** 처음에 한 번 부른다. 부르기 전에는 사람에 부딪힐 수 없다 */
export function loadBody(raw: ArrayBuffer) {
  const { head, at } = unpack(raw); for (const [id, g] of Object.entries(head as Record<string, { d: number; z: number }>)) { const b = BODY[id]; b.fill(at(g.d, b.size * 2), at(g.z, b.cells)); }
}
