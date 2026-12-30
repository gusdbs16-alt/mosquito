import { C, ZoneId } from './config';
import { HOSTS, HostDef, sdGroup, zoneOf } from './hosts';
import { Shape, ball, box, cap, cyl, sd, sdBox3 } from './sdf';
import { V3, add, dot, len, mul, norm, sub, v } from './vec';

export const ROOM = { x: 240, y: 260, z: 200 };
export type Look = 'wood' | 'darkwood' | 'mattress' | 'pillow' | 'metal' | 'clay' | 'leaf' | 'water' | 'book' | 'shade' | 'wall' | 'plastic' | 'cushion';
export interface Solid { s: Shape; look: Look; tint?: number }

export const WINDOW = { z0: -170, z1: -50, y0: 100, y1: 210 };
export const SPAWN = v(226, 152, -112);
export const WATER = v(200, 76.6, -52);
export const FAN = v(-52, 96, 160);
export const LAMP = v(-214, 78, -42);
export const PHONE = v(-201, 51.2, -52);
export const COIL = v(-226, 51.4, -29);

export const SOLIDS: Solid[] = [
  // 침대
  { s: box(v(-126, 17, -130), v(108, 11, 62), 1.5), look: 'darkwood' },
  { s: box(v(-126, 36, -130), v(106, 9.2, 60), 5), look: 'mattress' },
  { s: box(v(-236, 45, -130), v(3.5, 45, 62), 2), look: 'darkwood' },
  { s: box(v(-196, 48.6, -130), v(20, 5.4, 33), 5.2), look: 'pillow' },
  // 협탁과 등
  { s: box(v(-214, 25, -42), v(20, 25, 19), 1.5), look: 'wood' },
  { s: cyl(v(-214, 51.5, -42), 7, 1.5), look: 'metal' }, { s: cap(v(-214, 53, -42), v(-214, 68, -42), 0.9), look: 'metal' }, { s: cyl(v(-214, 78, -42), 12, 10), look: 'shade' },
  { s: box(PHONE, v(3.8, 0.5, 7.5), 0.4), look: 'plastic' }, { s: cyl(v(COIL.x, 50.7, COIL.z), 5, 0.7), look: 'clay' }, // 전화기, 모기향 접시
  // 책상
  { s: box(v(204, 73, -110), v(35, 2, 72), 0.8), look: 'wood' },
  ...[[173, -178], [173, -42], [235, -178], [235, -42]].map(([x, z]) => ({ s: box(v(x, 35.5, z), v(2.5, 35.5, 2.5), 0.5), look: 'wood' as Look })),
  { s: box(v(212, 77.2, -158), v(13, 2.2, 10), 0.3), look: 'book', tint: 0x5b3a36 }, { s: box(v(211, 80.9, -157), v(12, 1.5, 9.5), 0.3), look: 'book', tint: 0x39506a },
  { s: box(v(213, 83.9, -159), v(11, 1.5, 8.5), 0.3), look: 'book', tint: 0x8a7a4e }, { s: cyl(v(186, 80, -142), 4.2, 5), look: 'clay', tint: 0xb9c0c2 },
  // 화분과 물 고인 받침
  { s: cyl(v(200, 75.6, -52), 15, 0.6), look: 'clay' }, { s: cyl(v(200, 76.4, -52), 13.6, 0.2), look: 'water' }, { s: cyl(v(208, 84, -49), 5.6, 8), look: 'clay' },
  ...[[0, 26], [1.1, 22], [2.3, 25], [3.4, 20], [4.4, 24], [5.4, 21]].map(([a, l]) => ({ s: cap(v(208, 92, -49), v(208 + Math.cos(a) * l * 0.42, 92 + l, -49 + Math.sin(a) * l * 0.42), 0.6, 1.5), look: 'leaf' as Look })),
  // 의자
  { s: box(v(140, 43, -112), v(21, 2.5, 21), 1.5), look: 'cushion' }, { s: box(v(121, 70, -112), v(1.8, 22, 20), 1.4), look: 'wood' },
  ...[[122, -130], [122, -94], [158, -130], [158, -94]].map(([x, z]) => ({ s: box(v(x, 20.5, z), v(1.7, 20.5, 1.7), 0.4), look: 'wood' as Look })),
  // 짭담이의 방석
  { s: cyl(v(-150, 4, 34), 34, 4), look: 'cushion' },
  // 옷장, 선풍기
  { s: box(v(-190, 100, 164), v(48, 100, 34), 1), look: 'darkwood' },
  { s: cyl(v(-52, 2, 160), 19, 2), look: 'plastic' }, { s: cap(v(-52, 4, 160), v(-52, 90, 160), 1.6), look: 'plastic' }, { s: ball(FAN, 15), look: 'plastic' },
];

export interface Hit { d: number; look?: Look; host?: HostDef; group?: string; zone?: ZoneId }
const sdRoom = (p: V3) => Math.min(ROOM.x - Math.abs(p.x), p.y, ROOM.y - p.y, ROOM.z - Math.abs(p.z));

/** 가장 가까운 표면까지의 거리만 */
export function distance(p: V3): number {
  let d = sdRoom(p);
  for (const o of SOLIDS) d = Math.min(d, sd(o.s, p));
  for (const h of HOSTS) for (const g of h.groups) { if (sdBox3(g.box, p) < d) d = Math.min(d, sdGroup(g, p)); }
  return d;
}
/** 가장 가까운 표면과 그 정체 */
export function probe(p: V3): Hit {
  let hit: Hit = { d: sdRoom(p), look: 'wall' };
  for (const o of SOLIDS) { const d = sd(o.s, p); if (d < hit.d) hit = { d, look: o.look }; }
  for (const h of HOSTS) for (const g of h.groups) {
    if (sdBox3(g.box, p) >= hit.d) continue;
    const d = sdGroup(g, p);
    if (d < hit.d) hit = { d, host: h, group: g.id, zone: zoneOf(g, p) };
  }
  return hit;
}
export function normal(p: V3): V3 {
  const e = 0.05;
  return norm(v(distance(v(p.x + e, p.y, p.z)) - distance(v(p.x - e, p.y, p.z)),
    distance(v(p.x, p.y + e, p.z)) - distance(v(p.x, p.y - e, p.z)), distance(v(p.x, p.y, p.z + e)) - distance(v(p.x, p.y, p.z - e))));
}

/** 선풍기가 향하는 방향. 침대를 가운데 두고 좌우로 돈다 */
export function fanDir(t: number): V3 {
  const base = Math.atan2(-60, -290) + Math.sin((t / C.fanPeriod) * Math.PI * 2) * C.fanSwing;
  return norm(v(Math.sin(base), -0.12, Math.cos(base)));
}
export function windAt(p: V3, t: number): V3 {
  const dir = fanDir(t), r = sub(p, FAN), along = dot(r, dir);
  if (along < 4 || along > C.fanReach) return v();
  const off = len(add(r, dir, -along)), half = 18 + along * Math.tan(C.fanSpread);
  if (off > half) return v();
  const edge = 1 - (off / half) ** 2;
  return mul(dir, C.fanWind * edge * (1 - along / C.fanReach));
}
