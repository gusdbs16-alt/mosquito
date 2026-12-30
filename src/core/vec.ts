export interface V3 { x: number; y: number; z: number }
export const v = (x = 0, y = 0, z = 0): V3 => ({ x, y, z });
export const add = (a: V3, b: V3, s = 1): V3 => v(a.x + b.x * s, a.y + b.y * s, a.z + b.z * s);
export const sub = (a: V3, b: V3): V3 => v(a.x - b.x, a.y - b.y, a.z - b.z);
export const mul = (a: V3, s: number): V3 => v(a.x * s, a.y * s, a.z * s);
export const dot = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z;
export const len = (a: V3) => Math.hypot(a.x, a.y, a.z);
export const dist = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const norm = (a: V3): V3 => { const l = len(a) || 1; return v(a.x / l, a.y / l, a.z / l); };
export const mix = (a: V3, b: V3, t: number): V3 => v(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** 보는 방향. yaw 0이면 -z, pitch 양수면 위쪽 */
export const facing = (yaw: number, pitch: number): V3 =>
  v(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));

/** 옮기고 돌린 좌표계. x, y, z는 서로 수직인 단위벡터 */
export interface Frame { o: V3; x: V3; y: V3; z: V3 }
export const toLocal = (f: Frame, p: V3): V3 => { const q = sub(p, f.o); return v(dot(q, f.x), dot(q, f.y), dot(q, f.z)); };
export const toWorld = (f: Frame, p: V3): V3 => add(add(add(f.o, f.x, p.x), f.y, p.y), f.z, p.z);

/** 시드 난수 (mulberry32) */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
