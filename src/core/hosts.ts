import { HostId, ZoneId } from './config';
import { PETS, PetBody, PetId, petBody } from './pets';
import { Box3, Shape, ball, bounds, cap, box, ell, sd, smin } from './sdf';
import { Frame, V3, add, mul, norm, toLocal, toWorld, v } from './vec';

export type Skin = 'skin' | 'lip' | 'hair' | 'cloth' | 'trim' | 'blanket' | 'sheet';
export interface Part { s: Shape; zone: ZoneId; skin: Skin; k: number }
/** 한 덩어리로 이어 그리는 몸의 일부. frame이 있으면 parts는 그 좌표계에서 적은 것이다 */
export interface Group { id: string; parts: Part[]; res: number; box: Box3; frame?: Frame; extra?: (p: V3, d: number) => number; pet?: PetBody }
/** 때리는 팔다리. guards: 이 자리를 물면 이 팔다리가 온다. reach는 공중을 때릴 때 닿는 거리 */
export interface Limb { id: string; group: string; from: V3; l1: number; l2: number; r: [number, number, number]; end: 'hand' | 'foot' | 'paw'; guards: string[]; reach: number; rest: V3 }
export interface HostDef { id: HostId; name: string; subject: string; head: V3; mouth: V3; heart: number; groups: Group[]; limbs: Limb[] }

const part = (s: Shape, zone: ZoneId, skin: Skin, k = 2): Part => ({ s, zone, skin, k });
/** 부드럽게 이은 곳은 원래 모양보다 부푼다 */
const pad = (parts: Part[]) => 2 + Math.max(...parts.map((p) => p.k)) * 0.5;
/** 좌표계 안의 상자를 바깥에서 감싸는 상자 */
function around(b: Box3, f?: Frame): Box3 {
  if (!f) return b;
  const lo = v(Infinity, Infinity, Infinity), hi = v(-Infinity, -Infinity, -Infinity);
  for (const x of [b.lo.x, b.hi.x]) for (const y of [b.lo.y, b.hi.y]) for (const z of [b.lo.z, b.hi.z]) {
    const p = toWorld(f, v(x, y, z));
    for (const k of ['x', 'y', 'z'] as const) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
  }
  return { lo, hi };
}
const group = (id: string, res: number, parts: Part[], o: { frame?: Frame; extra?: Group['extra'] } = {}): Group =>
  ({ id, res, parts, ...o, box: around(bounds(parts.map((p) => p.s), pad(parts)), o.frame) });
/** 메시를 뽑을 상자 (좌표계 안) */
export const meshBox = (g: Group) => bounds(g.parts.map((p) => p.s), pad(g.parts));

/** 좌표계 안에서의 거리 */
export function sdLocal(g: Group, p: V3): number {
  let d = Infinity;
  for (const q of g.parts) d = d === Infinity ? sd(q.s, p) : smin(d, sd(q.s, p), q.k);
  return g.extra ? g.extra(p, d) : d;
}
export const sdGroup = (g: Group, p: V3): number => (g.pet ? g.pet.sd(p) : sdLocal(g, g.frame ? toLocal(g.frame, p) : p));
export function zoneOf(g: Group, w: V3): ZoneId {
  if (g.pet) return g.pet.zone(w);
  const p = g.frame ? toLocal(g.frame, w) : w;
  let best = g.parts[0], bd = Infinity;
  for (const q of g.parts) { const d = sd(q.s, p); if (d < bd) { bd = d; best = q; } }
  return best.zone;
}

// ---- 사람: 침대 위에 바로 누워 고개를 방 쪽으로 돌리고 잔다. 머리는 -x, 발은 +x ----
// 매니네와 어울리도록 머리가 크고 선이 둥근 모습이다
const Z = -130;
const hand = (w: V3, dx: number, dz: number, side: number): Part[] => {
  const at = (f: number, s: number, y: number) => v(w.x + dx * f - dz * s, w.y + y, w.z + dz * f + dx * s);
  const out: Part[] = [part(cap(at(0.5, 0, 0), at(4.6, 0, 0.2), 2.7, 3.2), 'hand', 'skin', 2.5), part(cap(at(4.8, -1.6, 0), at(4.8, 1.6, 0), 2.5), 'hand', 'skin', 2)];
  for (let i = 0; i < 4; i++) {
    const s = (i - 1.5) * 1.75, l = [4.2, 5, 4.8, 3.7][i];
    out.push(part(cap(at(6.4, s, 0.3), at(6.4 + l * 0.6, s * 1.08, 0.7), 1.12, 1.05), 'hand', 'skin', 0.8), part(cap(at(6.4 + l * 0.6, s * 1.08, 0.7), at(6.4 + l, s * 1.1, -0.3), 1.05, 0.95), 'hand', 'skin', 0.7));
  }
  out.push(part(cap(at(2.6, side * 2.2, 0), at(5.6, side * 4.6, -0.2), 1.45, 1.1), 'hand', 'skin', 1.4));
  return out;
};
const foot = (a: V3, dz: number): Part[] => {
  const up = norm(v(0.32, 1, dz * 0.42)), sideV = norm(v(0, -dz * 0.42, 1)), at = (h: number, s: number, f: number) => add(add(add(a, up, h), sideV, s), v(1, 0, 0), f);
  return [part(ell(add(a, v(1.5, -0.6, 0)), v(3.9, 4, 3.9)), 'foot', 'skin', 3), part(cap(at(1, 0, 1.2), at(9.5, 0, 0.8), 3.1, 2.8), 'foot', 'skin', 3.5), part(cap(at(10, -2.4, 1), at(10.6, 2.4, 1), 2.1, 2.3), 'foot', 'skin', 2),
    ...[3.2, 0.7, -1.3, -3.1, -4.7].map((s, i) => part(cap(at(11.2 - i * 0.35, s * 0.92 * -dz, 1), at(14.3 - i * 0.62 + (i === 1 ? 0.3 : 0), s * -dz, 0.7), [1.5, 1.05, 1, 0.95, 0.9][i], [1.6, 1.1, 1.05, 1, 0.95][i]), 'foot', 'skin', 0.35))];
};

const turn = 0.5, sn = Math.sin(turn), cs = Math.cos(turn);
/** 머리의 좌표계: x 옆, y 정수리, z 얼굴 앞 */
export const HEAD: Frame = { o: v(-185, 63.5, Z + 1), x: v(0, sn, -cs), y: v(-1, 0, 0), z: v(0, cs, sn) };
const mirror = (f: (s: number) => Part[]) => [...f(-1), ...f(1)];
const headParts: Part[] = [
  part(ell(v(0, 3.2, -1), v(11.4, 11.4, 11.8)), 'face', 'skin', 0),
  part(ell(v(0, -3.8, 2.4), v(8.9, 7.7, 8.7)), 'face', 'skin', 6),
  ...mirror((s) => [part(ball(v(s * 5.2, -3.4, 6), 4.4), 'face', 'skin', 4)]),
  part(ball(v(0, -9, 7), 2.7), 'face', 'skin', 4),
  part(cap(v(0, 1.4, 11), v(0, -1.3, 12.5), 0.9, 1.65), 'face', 'skin', 1.8), ...mirror((s) => [part(ball(v(s * 1.35, -1.7, 11.9), 0.95), 'face', 'skin', 0.9)]),                                    // 코
  ...mirror((s) => [part(ell(v(s * 4.5, 1.5, 8.6), v(2.7, 2, 2)), 'face', 'skin', 1.6)]),                   // 감은 눈두덩
  part(ell(v(0, -5.6, 10.3), v(1.7, 0.6, 0.8)), 'face', 'lip', 0.8), part(ell(v(0, -6.6, 10.1), v(1.4, 0.65, 0.85)), 'face', 'lip', 0.7),
  ...mirror((s) => [part(ell(v(s * 11.7, -0.8, -0.4), v(1.6, 3.7, 2.8)), 'ear', 'skin', 1), part(ball(v(s * 11.2, -3.8, 0), 1.4), 'ear', 'skin', 0.8)]),
  part(cap(v(0, -8, 0), v(0, -19, -3.5), 5.8, 6.6), 'neck', 'skin', 4),
];
/** 앞머리는 가르마에서 양옆으로 흐르는 굵은 가닥들 */
const hairParts: Part[] = [
  part(ell(v(0, 5.1, -2.6), v(13.2, 13, 12.9)), 'hair', 'hair', 0),
  ...[[2.5, 14.4, 6.2, -4.5, 8.4, 11.2, 3.2, 1.3], [1, 15, 5, -9, 7.6, 8.4, 3.4, 1.2], [0, 15, 3, -12.2, 3.6, 3.6, 3.4, 1.1], [3.2, 14.6, 5.8, 4.8, 9.2, 10.8, 2.8, 1.1], [4, 14.8, 4.6, 9.4, 7.4, 7.8, 3.2, 1.1], [4, 14.8, 3, 12.2, 3.2, 3, 3.2, 1], [3, 15.4, 1, 6, 18.6, -1.5, 2.2, 0.6]]
    .map(([a, b, c, d, e, f, g, h]) => part(cap(v(a, b, c), v(d, e, f), g, h), 'hair', 'hair', 1.1)),
];
const shoulderY = 57;
const torso: Shape[] = [cap(v(-162, shoulderY, Z - 14), v(-162, shoulderY, Z + 14), 9), cap(v(-158, 57, Z), v(-120, 55, Z), 12.5, 12), cap(v(-120, 54, Z - 7), v(-120, 54, Z + 7), 11)];
const legR: [V3, V3, V3] = [v(-116, 54, Z - 9), v(-78, 57, Z - 13), v(-41, 51.5, Z - 17)];
const legL: [V3, V3, V3] = [v(-116, 54, Z + 9), v(-78, 57, Z + 18), v(-44, 51.5, Z + 31)];
const legParts = (l: [V3, V3, V3], dz: number): Part[] => {
  const calf = v(l[1].x * 0.68 + l[2].x * 0.32, l[1].y - 1.3, l[1].z * 0.68 + l[2].z * 0.32);
  return [part(cap(l[0], l[1], 8.5, 6.4), 'calf', 'skin', 3), part(cap(l[1], calf, 6, 6.2), 'calf', 'skin', 5), part(cap(calf, l[2], 6.2, 3.7), 'calf', 'skin', 5), ...foot(l[2], dz)];
};
const armParts = (s: V3, e: V3, w: V3, side: number): Part[] => {
  const l = Math.hypot(w.x - e.x, w.z - e.z), dx = (w.x - e.x) / l, dz = (w.z - e.z) / l, along = norm(v(e.x - s.x, e.y - s.y, e.z - s.z)), cuff = add(s, along, 20), mid = v(e.x + dx * 8, e.y + ((w.y - e.y) * 8) / l, e.z + dz * 8);
  return [
    part(cap(s, cuff, 7, 6.6), 'cloth', 'cloth', 3), part(cap(add(s, along, 19.4), add(s, along, 20.6), 6.9), 'cloth', 'trim', 0.4),
    part(cap(add(s, along, 16), e, 4.8, 4.5), 'arm', 'skin', 0.5), part(cap(e, mid, 4.5, 4.7), 'arm', 'skin', 4),
    part(cap(mid, w, 4.7, 3), 'arm', 'skin', 4), ...hand(w, dx, dz, side),
  ];
};
const shR = v(-160, 58, Z - 21), elR = v(-142, 62, Z - 29), wrR = v(-126, 73.5, Z - 14);
const shL = v(-160, 58, Z + 21), elL = v(-136, 55, Z + 34), wrL = v(-112, 55.5, Z + 39);
/** 이불 조각의 한 변 */
export const QUILT = 15;
const thick = (s: Shape, r: number): Shape => (s.k === 'cap' ? cap(s.a, s.b, s.ra + r, s.rb + r) : s);

const human: HostDef = {
  id: 'human', name: '사람', subject: '사람이', head: HEAD.o, mouth: toWorld(HEAD, v(0, -5, 13)), heart: 56,
  groups: [
    group('head', 0.55, headParts, { frame: HEAD }),
    group('hair', 0.6, hairParts, { frame: HEAD, extra: (p, d) => { // 얼굴과 목덜미를 비운다
      const face = sd(ell(v(0, -3, 11), v(10.6, 12.6, 9.5)), p), nape = p.y + 7 + p.z * 0.25;
      const open = d > -9 && p.z > 2 && p.y < 9 ? Math.max(d, -face) : d;
      return Math.max(open, -nape) + 0.16 * Math.sin(Math.atan2(p.x - 2, p.z + 3) * 26 + p.y * 0.25);
    } }),
    group('torso', 1, [...torso.map((s) => part(s, 'cloth', 'cloth', 6))]),
    group('armR', 0.5, armParts(shR, elR, wrR, 1)),
    group('armL', 0.5, armParts(shL, elL, wrL, -1)),
    group('legR', 0.5, legParts(legR, -1)),
    group('legL', 0.5, legParts(legL, 1)),
    group('blanket', 1.2, [
      part(box(v(-101, 47.6, Z), v(45, 2.6, 56), 2.4), 'blanket', 'blanket', 0),
      ...[torso[1], torso[2], cap(legR[0], legR[1], 8.5, 6.4), cap(legL[0], legL[1], 8.5, 6.4), cap(legR[1], legR[2], 6.4, 4), cap(legL[1], legL[2], 6.4, 4)].map((s) => part(thick(s, 3), 'blanket', 'blanket', 14)),
      part(cap(v(-114, 53, Z), v(-60, 50, Z + 8), 9, 7), 'blanket', 'blanket', 14),
      part(cap(v(-143, 50, Z - 52), v(-143, 50, Z - 24), 2.6), 'blanket', 'sheet', 5), part(cap(v(-143, 67, Z - 10), v(-143, 67, Z + 10), 5.4), 'blanket', 'sheet', 12), part(cap(v(-143, 50, Z + 24), v(-143, 50, Z + 52), 2.6), 'blanket', 'sheet', 5),
    ], { extra: (p, d) => { // 네모나게 누빈 솜이불
      const q = p.x < -138 ? 0 : 1.5 * (1 - Math.abs(Math.sin(((p.x + 138) * Math.PI) / QUILT) * Math.sin(((p.z - Z) * Math.PI) / QUILT)) ** 0.7);
      const lip = Math.max(-148.5 - p.x, p.x + 63 + Math.sin(p.z * 0.11) * 2, Math.abs(p.z - Z) - 57.5);
      return -smin(-(d + q + 0.25 * Math.sin(p.x * 0.21 + p.z * 0.16)), -lip, 3.5);
    } }),
  ],
  limbs: [
    { id: 'armR', group: 'armR', from: shR, l1: 30, l2: 28, r: [6.6, 4.8, 3], end: 'hand', guards: ['armL'], reach: 64, rest: wrR },
    { id: 'armL', group: 'armL', from: shL, l1: 32, l2: 30, r: [6.6, 4.8, 3], end: 'hand', guards: ['armR', 'head', 'hair', 'torso', 'blanket'], reach: 68, rest: wrL },
    { id: 'legR', group: 'legR', from: legR[1], l1: 20, l2: 24, r: [6, 5.8, 3.7], end: 'foot', guards: ['legL'], reach: 0, rest: legR[2] },
    { id: 'legL', group: 'legL', from: legL[1], l1: 20, l2: 24, r: [6, 5.8, 3.7], end: 'foot', guards: ['legR'], reach: 0, rest: legL[2] },
  ],
};

// ---- 매니, 짭담이, 우유, 호빵이 ----
const pet = (id: PetId, name: string, subject: string, heart: number): HostDef => {
  const b = petBody(PETS[id]);
  return { id, name, subject, head: b.head, mouth: b.mouth, heart, groups: [{ id: 'pet', parts: [], res: 1, box: b.box, pet: b }],
    limbs: b.shoulder.map((from, i): Limb => ({ id: `${id}${i}`, group: 'pet', from, l1: 11, l2: 11, r: [3, 2.6, 2.4], end: 'paw', guards: ['pet'], reach: id === 'many' ? 52 : 42, rest: add(from, mul(v(Math.sin(PETS[id].yaw), -0.4, Math.cos(PETS[id].yaw)), 8)) })) };
};
export const HOSTS: HostDef[] = [human, pet('many', '매니', '매니가', 150), pet('jjabdam', '짭담이', '짭담이가', 130), pet('milk', '우유', '우유가', 100), pet('hoppang', '호빵이', '호빵이가', 105)];

/** 때릴 때 움직이는 사람 팔다리 조각. +x로 뻗은 모양 */
export function limbPieces(l: Limb): { upper: Group; lower: Group; end: Group } {
  const o = v(), sleeve = l.end === 'hand';
  const end = sleeve ? hand(o, 1, 0, 1) : [part(cap(o, v(12, -1, 0), 3.7, 3.4), 'foot', 'skin', 3), ...[-2, -1, 0, 1, 2].map((i) => part(ball(v(15, -1.2, i * 1.55), 1.4), 'foot', 'skin', 0.9))];
  return {
    upper: group('u', 0.7, sleeve ? [part(cap(o, v(20, 0, 0), l.r[0], l.r[0]), 'cloth', 'cloth', 0), part(cap(v(19.6, 0, 0), v(20.4, 0, 0), l.r[0] + 0.3), 'cloth', 'trim', 0.4), part(cap(v(16, 0, 0), v(l.l1, 0, 0), l.r[1]), 'arm', 'skin', 0.5)] : [part(cap(o, v(l.l1, 0, 0), l.r[0], l.r[1]), 'arm', 'skin', 0)]),
    lower: group('l', 0.6, [part(cap(o, v(l.l2 + 1, 0, 0), l.r[1] * 0.96, l.r[2]), 'arm', 'skin', 0)]),
    end: group('e', 0.45, end),
  };
}
