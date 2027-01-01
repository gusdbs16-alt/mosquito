import { V3, add, clamp, dot, len, mul, norm, v } from './vec';

/** 회전 [x, y, z, w] */
export type Q = [number, number, number, number];
export const ONE: Q = [0, 0, 0, 1];
export const cross = (a: V3, b: V3): V3 => v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
/** b만큼 돌린 다음 a만큼 돌린다 */
export const qmul = (a: Q, b: Q): Q => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const qinv = (q: Q): Q => [-q[0], -q[1], -q[2], q[3]];
const unit = (q: Q): Q => { const l = Math.hypot(...q) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
export const spin = (q: Q, p: V3): V3 => { const u = v(q[0], q[1], q[2]), t = add(cross(u, p), p, q[3]); return add(p, cross(u, t), 2); };
export const about = (axis: V3, a: number): Q => { const n = norm(axis), s = Math.sin(a / 2); return [n.x * s, n.y * s, n.z * s, Math.cos(a / 2)]; };
/** a를 b로 돌리는 가장 짧은 회전 (둘 다 단위벡터) */
export function swing(a: V3, b: V3): Q {
  const d = dot(a, b); if (d < -0.9999) return about(Math.abs(a.y) < 0.9 ? cross(a, v(0, 1, 0)) : v(1, 0, 0), Math.PI);
  const c = cross(a, b); return unit([c.x, c.y, c.z, 1 + d]);
}
export const angle = (q: Q) => 2 * Math.acos(clamp(Math.abs(q[3]), 0, 1));
/** 회전을 max 라디안까지만 남긴다 */
export const limit = (q: Q, max: number): Q => { const a = angle(q); return a <= max ? q : slerp(ONE, q, max / a); };
/** 도는 쪽. 보통은 가까운 쪽이고, 시간에 따라 변하는 회전을 섞을 때는 처음에 정한 쪽을 지켜야 튀지 않는다 */
export const way = (a: Q, b: Q) => (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1);
export function slerp(a: Q, b: Q, t: number, s = way(a, b)): Q {
  const d = clamp((a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]) * s, -0.999, 1);
  const h = Math.acos(d), n = Math.sin(h), x = n < 1e-4 ? 1 - t : Math.sin((1 - t) * h) / n, y = (n < 1e-4 ? t : Math.sin(t * h) / n) * s;
  return unit([a[0] * x + b[0] * y, a[1] * x + b[1] * y, a[2] * x + b[2] * y, a[3] * x + b[3] * y]);
}
/** axis 둘레의 비틀림만 뽑는다 */
export function twist(q: Q, axis: V3): Q { const k = q[0] * axis.x + q[1] * axis.y + q[2] * axis.z, p = mul(axis, k); return len(p) < 1e-6 && Math.abs(q[3]) < 1e-6 ? ONE : unit([p.x, p.y, p.z, q[3]]); }
/** 서로 수직인 두 방향 (a, b)를 (c, d)로 옮기는 회전 */
export function turnTo(a: V3, b: V3, c: V3, d: V3): Q { const q = swing(a, c), e = spin(q, b), s = Math.atan2(dot(cross(e, d), c), dot(e, d)); return qmul(about(c, s), q); }
