// 사람의 팔다리가 움직이는 자세. 누운 몸을 관절에서 휘어 만든다. 좌표는 모두 누운 자리(LAID)를 기준으로 한다
import { C } from './config';
import { Chain, HOSTS, LAID, Limb, sdGroup } from './hosts';
import { ONE, Q, about, angle, cross, limit, qinv, qmul, slerp, spin, swing, turnTo, twist, way } from './quat';
import type { Strike } from './sim';
import { V3, add, clamp, dist, dot, len, mix, mul, norm, sub, toLocal, toWorld, v } from './vec';

/** 누운 자세에서 얼마나 돌았는가. 뼈는 위 마디, 아래 마디, 비틀린 아래 마디, 손, 손가락 (다리도 같다). shift: 어깨가 나온 만큼 */
export interface Pose { q: [Q, Q, Q, Q, Q]; shift: V3 }
export const REST: Pose = { q: [ONE, ONE, ONE, ONE, ONE], shift: v() };
/** 뼈 i와 i+1은 rest[i]에서 이어지고, 그 점은 at[i]로 옮겨 간다 */
export interface Bones { q: Pose['q']; at: [V3, V3, V3, V3] }

const step = (x: number) => clamp(x, 0, 1);
/** 몸의 점이 몇 번째 뼈에 붙어 있는가 (0~4). 관절 가까이에서는 두 뼈의 사이 값이다 */
export function along({ p: [S, E, W, K], f, zone: [a, b, k] }: Chain, p: V3): number {
  const d1 = norm(sub(E, S)), d2 = norm(sub(W, E)), l2 = dist(E, W), s = (o: V3, n: V3, w: number) => step(0.5 + dot(sub(p, o), n) / (2 * w));
  const e = s(E, norm(add(d1, d2)), a); if (e < 1) return e;
  return 1 + step((dot(sub(p, E), d2) - a) / (l2 - a - b)) + s(W, norm(add(d2, f)), b) + s(K, f, k);
}
export const pivots = ({ p: [, E, W, K] }: Chain): Bones['at'] => [E, mix(E, W, 0.5), W, K];
export function bones(c: Chain, { q, shift }: Pose): Bones {
  const [E, M, W, K] = pivots(c), e = add(add(c.p[0], shift), spin(q[0], sub(E, c.p[0])));
  const w = add(e, spin(q[1], sub(W, E))); return { q, at: [e, add(e, spin(q[1], sub(M, E))), w, add(w, spin(q[3], sub(K, W)))] };
}
/** 누운 몸의 점 p가 옮겨 간 곳. 화면의 셰이더(render/bend.ts)도 같은 식이다 */
export function bend(c: Chain, b: Bones, p: V3, s = along(c, p)): V3 { const i = Math.min(3, Math.floor(s)); return add(b.at[i], spin(slerp(b.q[i], b.q[i + 1], s - i), sub(p, pivots(c)[i]))); }

const UP = v(0, 1, 0), flat = (a: V3, n: V3) => add(a, n, -dot(a, n));
/** 손목(발목)을 W에 놓는 위아래 마디의 방향. 뼈는 늘어나지 않는다. sw: 팔꿈치를 축 둘레로 돌린 각 */
function solve(c: Chain, W: V3, sw: number): { U: Q; L: Q; shift: V3; arm: V3[] } {
  const [S0, E, w0] = c.p, a = dist(S0, E), b = dist(E, w0), far = (a + b) * 0.992, near = Math.sqrt(a * a + b * b - 2 * a * b * Math.cos(C.fold)), hand = c.kind === 'hand';
  const r0 = sub(W, S0), d0 = len(r0), across = hand ? step((-r0.z * c.side) / 45) : 0;
  // 멀리 뻗으면 어깨가 나오고, 몸 건너로 뻗으면 윗몸이 돌아 어깨가 들린다
  const shift = add(add(mul(r0, clamp(d0 - far * (hand ? 0.9 : 0.97), 0, hand ? 10 : 9) / d0), UP, 16 * across), v(0, 0, 1), -7 * across * c.side), S = add(S0, shift);
  const r = sub(W, S), dir = norm(r), D = clamp(len(r), near, far), x = (a * a + D * D - b * b) / (2 * D);
  const pole = spin(about(dir, sw * c.side), norm(flat(hand ? v(0.35, 0.45, 0.8 * c.side) : v(0.1, 1, 0.45 * c.side), dir)));
  const e = add(add(S, dir, x), pole, Math.sqrt(Math.max(0, a * a - x * x))), w = add(S, dir, D), U = swing(norm(sub(E, S0)), norm(sub(e, S)));
  return { U, L: qmul(swing(spin(U, norm(sub(w0, E))), norm(sub(w, e))), U), shift, arm: [S, e, w] };
}
/** 손바닥(뒤꿈치)을 p에 댄다. n: 표면의 바깥 방향, curl: 손가락을 굽힌 각 */
function touch(c: Chain, p: V3, n: V3, sw: number, curl: number): Pose & { arm: V3[]; off: number } {
  const d2 = norm(sub(c.p[2], c.p[1])), side = cross(c.f, mul(c.u, -1)), hand = c.kind === 'hand';
  let W = add(p, n, 5), fwd = c.f, far = hand ? 6 : 0, out!: Pose & { arm: V3[]; off: number };
  for (let i = 0; i < 8; i++) {
    const { U, L, shift, arm } = solve(c, W, sw), d = spin(L, d2); let T = L, H = qmul(L, about(side, 0.3));
    if (hand) {
      const g = flat(d, n); if (len(g) > 0.15) fwd = norm(g); else fwd = norm(flat(fwd, n));
      const rel = qmul(turnTo(c.f, c.u, fwd, n), qinv(L)), tw = limit(twist(rel, d), 1.75); T = qmul(tw, L); H = qmul(limit(qmul(rel, qinv(tw)), 1.15), T);
      far = clamp(far + dist(W, arm[2]), 6, 14); W = add(add(p, spin(H, c.u), 1.7 - 0.1 * (far - 6)), spin(H, c.f), -far); // 손바닥이 모자라면 손가락으로 친다
    } else { far = clamp(far + dist(W, arm[2]), 0, 13); W = add(add(p, n, 5), spin(H, c.f), -far); } // 닿지 않으면 발바닥 앞쪽을 댄다
    out = { q: [U, L, T, H, qmul(H, about(side, curl))], shift, arm, off: 0 };
  }
  out.off = dist(W, out.arm[2]); return out; // off: 닿지 못하고 남은 거리
}

const human = HOSTS[0];
const SOFT: Record<string, number> = { blanket: 0.3, torso: 1, pillow: 0.3 };
/** 팔이 몸과 매트리스를 뚫는 깊이의 합. 이불과 옷은 눌리므로 덜 친다 */
export function clash(l: Limb, [S, e, w]: V3[]): number {
  let sum = 0; for (const [p, r] of [[mix(S, e, 0.7), 4.2], [e, 3.9], [mix(e, w, 0.33), 4], [mix(e, w, 0.66), 3.3], [w, 2.6]] as [V3, number][]) {
    const q = toWorld(LAID, p); sum += Math.max(0, r - p.y + 45.2); for (const g of human.groups) if (g.id !== l.group) sum += Math.max(0, r - sdGroup(g, q)) * (SOFT[g.id] ?? 1); }
  return sum;
}
const goal = (l: Limb, target: V3, n: V3) => { const m = spin3(n); const up = norm(add(m, UP, l.end === 'hand' ? 0.35 : 2)); return { p: toLocal(LAID, target), n: l.end === 'hand' ? m : up, up }; };
const spin3 = (n: V3) => v(dot(n, LAID.x), dot(n, LAID.y), dot(n, LAID.z));
/** 때리기 시작할 때 팔꿈치를 어느 쪽으로 낼지 고른다: 몸을 가장 덜 뚫는 쪽 */
export function swivel(l: Limb, target: V3, n: V3): number {
  if (l.end !== 'hand') return 0; const c = l.chain!, g = goal(l, target, n); let best = 0, least = Infinity;
  for (const a of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4]) { const h = touch(c, g.p, g.n, a, 0), k = clash(l, h.arm) + h.off * 4 + 0.5 * clash(l, touch(c, add(g.p, g.up, C.handLift), g.n, a, 0).arm) + Math.abs(a) * 2; if (k < least) { least = k; best = a; } }
  return best;
}

const ease = (x: number) => { const t = step(x); return t * t * t * (t * (6 * t - 15) + 10); };
const inner = (q: Pose['q']) => q.map((r, i) => (i ? qmul(qinv(q[i - 1]), r) : r)) as Pose['q'];
/** 관절마다 굽은 각을 섞는다. 어깨가 먼저, 팔뚝과 손이 뒤따라 움직인다. k(lag): 늦는 정도를 넣으면 진행한 정도, start: 도는 쪽을 정하는 자세 */
const blend = (a: Pose, b: Pose, k: (lag: number) => number, start = a): Pose => {
  const A = inner(a.q), B = inner(b.q), S = inner(start.q), q = A.map((r, i) => slerp(r, B[i], k([0, 0.5, 0.6, 0.85, 1][i]), way(S[i], B[i]))) as Pose['q'];
  for (let i = 1; i < 5; i++) q[i] = qmul(q[i - 1], q[i]); return { q, shift: mix(a.shift, b.shift, k(0)) };
};
/** 이 순간의 자세 */
export function poseOf(s: Strike): Pose {
  const l = s.limb, c = l.chain!, g = goal(l, s.target, s.n), hand = l.end === 'hand', slam = s.warn - C.slam, from = s.from ?? REST;
  const hit = touch(c, g.p, g.n, s.sw, hand ? 0 : 0.2), hover = touch(c, add(g.p, g.up, hand ? C.handLift : C.footLift), g.n, s.sw, 0.4);
  if (s.t < slam) { const T = slam * 0.8; return blend(from, hover, (lag) => ease((s.t - lag * T * 0.22) / (T * 0.78))); }
  if (s.t < s.warn) { const k = ((s.t - slam) / C.slam) ** 2; return blend(hover, hit, () => k); }
  // 살짝 들었다가 느리게 내려놓는다
  const t = (s.t - s.warn - C.armHold) / (C.armBack - C.armHold), k = (lag: number) => ease((t - lag * 0.18) / 0.82);
  return blend(blend(hit, hover, (lag) => 0.7 * k(lag)), REST, k, hit);
}
/** 두 마디 사이의 각 (펴면 π) */
export const jointAngle = (c: Chain, p: Pose) => { const b = bones(c, p); return Math.acos(clamp(dot(norm(sub(add(c.p[0], p.shift), b.at[0])), norm(sub(b.at[2], b.at[0]))), -1, 1)); };
export const wristAngle = (p: Pose) => angle(qmul(p.q[3], qinv(p.q[2])));
/** 움직이는 다리가 이불을, 나온 어깨가 옷을 끌고 가는 정도 0~1 */
export const dragLeg = ({ p: [S, E, W] }: Chain, p: V3) => { const d = Math.min(seg(p, S, E), seg(p, E, W)), k = step((31 - d) / 18); return k * k * (3 - 2 * k); };
export const dragShoulder = ({ p: [S] }: Chain, p: V3) => { const k = step((25 - dist(p, S)) / 17); return k * k * (3 - 2 * k); };
const seg = (p: V3, a: V3, b: V3) => { const d = sub(b, a); return dist(p, add(a, d, step(dot(sub(p, a), d) / dot(d, d)))); };
/** 이 팔다리가 움직이면 그 위에 앉은 모기가 떨어지는가 */
export const shakes = (l: Limb, group: string, p: V3) => l.group === group || (l.end === 'foot' && group === 'blanket' && dragLeg(l.chain!, toLocal(LAID, p)) > 0.1);
