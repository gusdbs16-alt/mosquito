import { C, ZoneId } from './config';
import { HOSTS, HostDef, sdGroup, zoneOf } from './hosts';
import { GameMap, Look, MAPS } from './maps';
import { bounds, sd, sdBox3 } from './sdf';
import { V3, add, dot, len, mul, norm, sub, v } from './vec';

/** 지금 있는 맵. 바꾸는 일은 stage.ts의 enter가 한다 */
export let MAP: GameMap = MAPS.bedroom;
export const setMap = (m: GameMap) => { MAP = m; };
/** 물건마다 감싸는 공. 공보다 가까운 것이 이미 있으면 그 물건은 재지 않는다 */
const balls = new Map(Object.values(MAPS).map((m) => [m, m.solids.map(({ s }) => { const { lo, hi } = bounds([s], 0); return { x: (lo.x + hi.x) / 2, y: (lo.y + hi.y) / 2, z: (lo.z + hi.z) / 2, r: Math.hypot(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z) / 2 }; })]));
const beyond = (b: { x: number; y: number; z: number; r: number }, p: V3, d: number) => { const q = d + b.r, x = p.x - b.x, y = p.y - b.y, z = p.z - b.z; return q <= 0 || x * x + y * y + z * z >= q * q; };

export interface Hit { d: number; look?: Look; host?: HostDef; group?: string; zone?: ZoneId }
const sdRoom = (p: V3) => { const R = MAP.size; return Math.min(R.x - Math.abs(p.x), p.y, R.y - p.y, R.z - Math.abs(p.z)); };

/** 가장 가까운 표면까지의 거리만 */
export function distance(p: V3): number {
  let d = sdRoom(p);
  const B = balls.get(MAP)!; for (let i = 0; i < B.length; i++) if (!beyond(B[i], p, d)) d = Math.min(d, sd(MAP.solids[i].s, p));
  for (const h of HOSTS) for (const g of h.groups) { if (sdBox3(g.box, p) < d) d = Math.min(d, sdGroup(g, p)); }
  return d;
}
/** 가장 가까운 표면과 그 정체 */
export function probe(p: V3): Hit {
  const edge = sdRoom(p); let hit: Hit = { d: edge, look: MAP.open && edge < p.y ? 'air' : 'wall' };
  const B = balls.get(MAP)!; for (let i = 0; i < B.length; i++) { if (beyond(B[i], p, hit.d)) continue; const o = MAP.solids[i], d = sd(o.s, p); if (d < hit.d) hit = { d, look: o.look }; }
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

/** 선풍기나 에어컨이 향하는 방향. 가운데를 두고 좌우로 돈다 */
export function fanDir(t: number): V3 {
  const b = MAP.breeze; if (!b) return v(0, 0, 1);
  const a = b.aim + Math.sin((t / C.fanPeriod) * Math.PI * 2) * C.fanSwing;
  return norm(v(Math.sin(a), b.tilt, Math.cos(a)));
}
export function windAt(p: V3, t: number): V3 {
  if (!MAP.breeze) return v();
  const dir = fanDir(t), r = sub(p, MAP.breeze.at), along = dot(r, dir);
  if (along < 4 || along > C.fanReach) return v();
  const off = len(add(r, dir, -along)), half = 18 + along * Math.tan(C.fanSpread);
  if (off > half) return v();
  const edge = 1 - (off / half) ** 2;
  return mul(dir, C.fanWind * edge * (1 - along / C.fanReach));
}
/** 비를 맞는 곳인가 */
export const underSky = (p: V3) => MAP.open && !(MAP.cover && p.y < MAP.cover.y && p.x > MAP.cover.x0 && p.x < MAP.cover.x1 && p.z > MAP.cover.z0 && p.z < MAP.cover.z1);
