import { V3, clamp } from './vec';

export type Shape =
  | { k: 'cap'; a: V3; b: V3; ra: number; rb: number }   // 양 끝 굵기가 다른 캡슐 (a=b면 공)
  | { k: 'box'; c: V3; h: V3; r: number }                // h: 반 길이, r: 모서리 둥글기
  | { k: 'ell'; c: V3; r: V3 }                           // 타원체
  | { k: 'cyl'; c: V3; r: number; h: number };           // 세운 원기둥, h: 반 높이

export const cap = (a: V3, b: V3, ra: number, rb = ra): Shape => ({ k: 'cap', a, b, ra, rb });
export const ball = (a: V3, r: number): Shape => ({ k: 'cap', a, b: a, ra: r, rb: r });
export const box = (c: V3, h: V3, r = 0): Shape => ({ k: 'box', c, h, r });
export const ell = (c: V3, r: V3): Shape => ({ k: 'ell', c, r });
export const cyl = (c: V3, r: number, h: number): Shape => ({ k: 'cyl', c, r, h });

export function sd(s: Shape, p: V3): number {
  if (s.k === 'cap') {
    const bx = s.b.x - s.a.x, by = s.b.y - s.a.y, bz = s.b.z - s.a.z;
    const px = p.x - s.a.x, py = p.y - s.a.y, pz = p.z - s.a.z;
    const bb = bx * bx + by * by + bz * bz;
    const t = bb > 0 ? clamp((px * bx + py * by + pz * bz) / bb, 0, 1) : 0;
    return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (s.ra + (s.rb - s.ra) * t);
  }
  if (s.k === 'box') {
    const x = Math.abs(p.x - s.c.x) - s.h.x + s.r, y = Math.abs(p.y - s.c.y) - s.h.y + s.r, z = Math.abs(p.z - s.c.z) - s.h.z + s.r;
    return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0) - s.r;
  }
  if (s.k === 'ell') {
    const x = p.x - s.c.x, y = p.y - s.c.y, z = p.z - s.c.z, k0 = Math.hypot(x / s.r.x, y / s.r.y, z / s.r.z);
    if (k0 < 1e-4) return -Math.min(s.r.x, s.r.y, s.r.z);
    return (k0 * (k0 - 1)) / Math.hypot(x / (s.r.x * s.r.x), y / (s.r.y * s.r.y), z / (s.r.z * s.r.z));
  }
  const q = Math.hypot(p.x - s.c.x, p.z - s.c.z) - s.r, y = Math.abs(p.y - s.c.y) - s.h;
  return Math.hypot(Math.max(q, 0), Math.max(y, 0)) + Math.min(Math.max(q, y), 0);
}

/** 두 모양을 부드럽게 잇는 최솟값. k: 잇는 폭 */
export function smin(a: number, b: number, k: number): number {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

export interface Box3 { lo: V3; hi: V3 }
export function bounds(shapes: Shape[], pad: number): Box3 {
  const lo = { x: Infinity, y: Infinity, z: Infinity }, hi = { x: -Infinity, y: -Infinity, z: -Infinity };
  const put = (c: V3, r: V3) => {
    for (const k of ['x', 'y', 'z'] as const) {
      lo[k] = Math.min(lo[k], c[k] - r[k] - pad);
      hi[k] = Math.max(hi[k], c[k] + r[k] + pad);
    }
  };
  for (const s of shapes) {
    if (s.k === 'cap') { put(s.a, { x: s.ra, y: s.ra, z: s.ra }); put(s.b, { x: s.rb, y: s.rb, z: s.rb }); }
    else if (s.k === 'box') put(s.c, s.h);
    else if (s.k === 'ell') put(s.c, s.r);
    else put(s.c, { x: s.r, y: s.h, z: s.r });
  }
  return { lo, hi };
}
export function sdBox3(b: Box3, p: V3): number {
  const x = Math.max(b.lo.x - p.x, p.x - b.hi.x, 0), y = Math.max(b.lo.y - p.y, p.y - b.hi.y, 0), z = Math.max(b.lo.z - p.z, p.z - b.hi.z, 0);
  return Math.hypot(x, y, z);
}
