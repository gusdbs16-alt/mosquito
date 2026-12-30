import { ZoneId } from './config';
import { Box3, Shape, ball, bounds, box, cap, sd, smin } from './sdf';
import { V3, v } from './vec';

export type Skin = 'skin' | 'hair' | 'cloth' | 'blanket' | 'fur' | 'nose' | 'lip';
export interface Part { s: Shape; zone: ZoneId; skin: Skin; k: number }
/** 한 덩어리로 이어 그리는 몸의 일부 */
export interface Group { id: string; parts: Part[]; res: number; box: Box3; extra?: (p: V3, d: number) => number }
/** 때리는 팔다리. guards: 이 자리를 물면 이 팔다리가 온다. reach는 공중을 때릴 때 닿는 거리 */
export interface Limb { id: string; group: string; from: V3; l1: number; l2: number; r: [number, number, number]; end: 'hand' | 'foot' | 'paw'; guards: string[]; reach: number; rest: V3 }
export interface HostDef { id: 'human' | 'dog'; name: string; head: V3; mouth: V3; heart: number; groups: Group[]; limbs: Limb[] }

const part = (s: Shape, zone: ZoneId, skin: Skin, k = 2): Part => ({ s, zone, skin, k });
const group = (id: string, res: number, parts: Part[], extra?: Group['extra']): Group =>
  ({ id, res, parts, extra, box: bounds(parts.map((p) => p.s), 2) });

export function sdGroup(g: Group, p: V3): number {
  let d = Infinity;
  for (const q of g.parts) d = d === Infinity ? sd(q.s, p) : smin(d, sd(q.s, p), q.k);
  return g.extra ? g.extra(p, d) : d;
}
export function nearestPart(g: Group, p: V3): Part {
  let best = g.parts[0], bd = Infinity;
  for (const q of g.parts) { const d = sd(q.s, p); if (d < bd) { bd = d; best = q; } }
  return best;
}

// ---- 사람: 침대 위에 바로 누워 있다. 머리는 -x, 발은 +x ----
const Z = -130;
const hand = (w: V3, dx: number, dz: number, side: number): Part[] => {
  const palm = v(w.x + dx * 5, w.y - 0.3, w.z + dz * 5);
  const out: Part[] = [part(cap(v(w.x + dx * 1.5, w.y, w.z + dz * 1.5), palm, 2.7, 3.3), 'hand', 'skin', 2)];
  for (let i = 0; i < 4; i++) {
    const o = (i - 1.5) * 1.75, a = v(palm.x + dx * 2.6 - dz * o, palm.y + 0.1, palm.z + dz * 2.6 + dx * o);
    const l = [5, 6.2, 5.8, 4.4][i], m = v(a.x + dx * l * 0.55, a.y + 0.7, a.z + dz * l * 0.55);
    out.push(part(cap(a, m, 0.95, 0.85), 'hand', 'skin', 0.7), part(cap(m, v(a.x + dx * l, a.y - 0.9, a.z + dz * l), 0.85, 0.7), 'hand', 'skin', 0.4));
  }
  const t = v(palm.x - dz * 2.5 * side, palm.y + 0.4, palm.z + dx * 2.5 * side);
  out.push(part(cap(t, v(t.x + dx * 3.6 - dz * 2.4 * side, t.y - 0.2, t.z + dz * 3.6 + dx * 2.4 * side), 1.2, 0.85), 'hand', 'skin', 1));
  return out;
};
const foot = (a: V3, dz: number): Part[] => [
  part(cap(v(a.x + 2, a.y - 0.5, a.z), v(a.x + 5, a.y + 11, a.z + dz * 5), 4, 3.2), 'foot', 'skin', 3),
  ...[0, 1, 2, 3, 4].map((i) => part(ball(v(a.x + 5.5, a.y + 14 - i * 0.55, a.z + dz * 5 + (i - 1.6) * 1.75 * Math.sign(dz)), 1.45 - i * 0.13), 'foot', 'skin', 0.9)),
];

const hc = v(-196, 63, Z);
const torso: Shape[] = [
  cap(v(-166, 57, Z - 15), v(-166, 57, Z + 15), 8.5), cap(v(-160, 57, Z), v(-122, 55, Z), 13, 12), cap(v(-122, 54, Z - 8), v(-122, 54, Z + 8), 11),
];
const legR: [V3, V3, V3] = [v(-118, 54, Z - 9), v(-80, 58, Z - 14), v(-40, 52, Z - 18)];
const legL: [V3, V3, V3] = [v(-118, 54, Z + 9), v(-80, 58, Z + 20), v(-44, 52, Z + 34)];
const legParts = (l: [V3, V3, V3], dz: number): Part[] => [
  part(cap(l[0], l[1], 8.5, 6.2), 'calf', 'skin', 3), part(cap(l[1], v((l[1].x * 2 + l[2].x) / 3, l[1].y - 1.5, (l[1].z * 2 + l[2].z) / 3), 5.8, 6), 'calf', 'skin', 4),
  part(cap(v((l[1].x * 2 + l[2].x) / 3, l[1].y - 1.5, (l[1].z * 2 + l[2].z) / 3), l[2], 6, 3.6), 'calf', 'skin', 4), ...foot(l[2], dz),
];
const armParts = (s: V3, e: V3, w: V3, side: number): Part[] => {
  const l = Math.hypot(w.x - e.x, w.z - e.z), dx = (w.x - e.x) / l, dz = (w.z - e.z) / l;
  return [
    part(cap(s, v((s.x + e.x) / 2, (s.y + e.y) / 2, (s.z + e.z) / 2), 6.6, 6), 'cloth', 'cloth', 2),
    part(cap(v((s.x + e.x) / 2, (s.y + e.y) / 2, (s.z + e.z) / 2), e, 4.7, 4.2), 'arm', 'skin', 0.6),
    part(cap(e, v(e.x + dx * 9, e.y, e.z + dz * 9), 4.2, 4.4), 'arm', 'skin', 3), part(cap(v(e.x + dx * 9, e.y, e.z + dz * 9), w, 4.4, 2.8), 'arm', 'skin', 3),
    ...hand(w, dx, dz, side),
  ];
};
const shR = v(-164, 58, Z - 21), elR = v(-138, 54, Z - 27), wrR = v(-113, 53, Z - 24);
const shL = v(-164, 58, Z + 21), elL = v(-140, 54, Z + 35), wrL = v(-116, 53, Z + 44);

const human: HostDef = {
  id: 'human', name: '사람', head: hc, mouth: v(-190, 74, Z), heart: 56,
  groups: [
    group('head', 0.55, [
      part(cap(v(-198, 62.5, Z), v(-193, 63, Z), 9.6, 8.6), 'face', 'skin', 3),
      part(cap(v(-188, 63.5, Z), v(-185, 64, Z), 6.4, 5), 'face', 'skin', 4),                 // 턱
      part(cap(v(-184, 60, Z), v(-172, 58, Z), 5.6, 6.4), 'neck', 'skin', 3),
      part(cap(v(-197.5, 71.6, Z), v(-192.8, 74.4, Z), 0.9, 1.35), 'face', 'skin', 1.4),       // 코
      part(ball(v(-192.6, 73.3, Z - 1.3), 0.9), 'face', 'skin', 0.8), part(ball(v(-192.6, 73.3, Z + 1.3), 0.9), 'face', 'skin', 0.8),
      part(cap(v(-189.9, 71.2, Z - 1.9), v(-189.9, 71.2, Z + 1.9), 0.75), 'face', 'lip', 0.7),
      part(cap(v(-188.7, 70.9, Z - 1.6), v(-188.7, 70.9, Z + 1.6), 0.85), 'face', 'lip', 0.5),
      part(cap(v(-197.6, 70.6, Z - 4.3), v(-197.4, 70.9, Z - 2.6), 1.35), 'face', 'skin', 0.8), // 감은 눈
      part(cap(v(-197.6, 70.6, Z + 4.3), v(-197.4, 70.9, Z + 2.6), 1.35), 'face', 'skin', 0.8),
      part(cap(v(-200, 71.3, Z - 5), v(-199.8, 72, Z - 2.2), 0.6), 'hair', 'hair', 0.5), part(cap(v(-200, 71.3, Z + 5), v(-199.8, 72, Z + 2.2), 0.6), 'hair', 'hair', 0.5),
      ...[-1, 1].flatMap((s) => [
        part(cap(v(-197.5, 63, Z + s * 9.6), v(-194, 61.8, Z + s * 9.4), 1.5, 1.1), 'ear', 'skin', 0.9),
        part(cap(v(-198.5, 64.6, Z + s * 10.2), v(-195.5, 65.2, Z + s * 9.9), 0.7), 'ear', 'skin', 0.6),
      ]),
    ]),
    group('hair', 0.8, [part(cap(v(-201.5, 60, Z), v(-198, 57, Z), 9.8, 9.6), 'hair', 'hair', 2), part(cap(v(-205, 66, Z - 4), v(-205, 66, Z + 4), 5), 'hair', 'hair', 3)]),
    group('torso', 1.2, torso.map((s) => part(s, 'cloth', 'cloth', 5))),
    group('armR', 0.5, armParts(shR, elR, wrR, 1)),
    group('armL', 0.5, armParts(shL, elL, wrL, -1)),
    group('legR', 0.7, legParts(legR, -1)),
    group('legL', 0.7, legParts(legL, 1)),
    group('blanket', 1.3, [
      part(box(v(-104, 46.4, Z), v(46, 1.3, 55), 1.2), 'blanket', 'blanket', 0),
      ...[torso[1], torso[2], cap(legR[0], legR[1], 8.5, 6.4), cap(legL[0], legL[1], 8.5, 6.4), cap(legR[1], legR[2], 6.6), cap(legL[1], legL[2], 6.6)]
        .map((s) => part(s.k === 'cap' ? cap(s.a, s.b, s.ra + 2, s.rb + 2) : s, 'blanket', 'blanket', 16)),
      // 다리 사이에 걸쳐진 천
      part(cap(v(-116, 54, Z), v(-60, 51, Z + 8), 10.5, 8), 'blanket', 'blanket', 16), part(cap(v(-84, 50, Z - 4), v(-84, 50, Z + 12), 11), 'blanket', 'blanket', 16),
    ], (p, d) => {
      const fold = 0.35 * Math.sin(p.x * 0.33 + Math.sin(p.z * 0.17) * 2.2) + 0.25 * Math.sin(p.z * 0.41 + p.x * 0.12);
      return Math.max(d + fold, -148 + Math.sin(p.z * 0.13) * 1.6 - p.x, p.x + 62 + Math.sin(p.z * 0.1) * 2.5, Math.abs(p.z - Z) - 55);
    }),
  ],
  limbs: [
    { id: 'armR', group: 'armR', from: shR, l1: 30, l2: 28, r: [6, 4.6, 3], end: 'hand', guards: ['armL'], reach: 64, rest: wrR },
    { id: 'armL', group: 'armL', from: shL, l1: 32, l2: 30, r: [6, 4.6, 3], end: 'hand', guards: ['armR', 'head', 'hair', 'torso', 'blanket'], reach: 68, rest: wrL },
    { id: 'legR', group: 'legR', from: legR[1], l1: 20, l2: 24, r: [6, 5.6, 3.6], end: 'foot', guards: ['legL'], reach: 0, rest: legR[2] },
    { id: 'legL', group: 'legL', from: legL[1], l1: 20, l2: 24, r: [6, 5.6, 3.6], end: 'foot', guards: ['legR'], reach: 0, rest: legL[2] },
  ],
};

// ---- 개: 깔개 위에 엎드려 앞발에 턱을 괴고 있다. 머리는 -x ----
const D = 72;
const dog: HostDef = {
  id: 'dog', name: '개', head: v(50, 12, D), mouth: v(35, 7, D), heart: 78,
  groups: [
    group('body', 0.9, [
      part(cap(v(74, 14, D), v(112, 13, D + 3), 13.5, 11.5), 'fur', 'fur', 4),
      part(cap(v(72, 18, D), v(56, 13, D), 9.5, 7.8), 'fur', 'fur', 5),
      part(ball(v(112, 10.5, D - 10), 8.5), 'fur', 'fur', 5), part(ball(v(112, 10.5, D + 15), 8.5), 'fur', 'fur', 5),
      part(cap(v(110, 4, D - 17), v(94, 3.2, D - 17), 3.6, 3), 'fur', 'fur', 3), part(cap(v(110, 4, D + 21), v(94, 3.2, D + 21), 3.6, 3), 'fur', 'fur', 3),
      part(cap(v(122, 10, D + 4), v(140, 4, D - 6), 3.6, 2.2), 'fur', 'fur', 4), part(cap(v(140, 4, D - 6), v(146, 3, D - 18), 2.4, 1.4), 'fur', 'fur', 3),
    ]),
    group('dogHead', 0.55, [
      part(ball(v(50, 12.5, D), 7.8), 'fur', 'fur', 3), part(cap(v(45, 10, D), v(36.5, 8.4, D), 5, 3.3), 'fur', 'fur', 3),
      part(cap(v(38.5, 11.4, D), v(35.6, 10.4, D), 1.5, 1.4), 'dogNose', 'nose', 1.6), part(cap(v(33.4, 9.6, D - 0.7), v(33.4, 9.6, D + 0.7), 1.7), 'dogNose', 'nose', 0.6),
      part(cap(v(44.4, 15.4, D - 3.6), v(44, 15.1, D - 2.6), 1.1), 'fur', 'fur', 0.6), part(cap(v(44.4, 15.4, D + 3.6), v(44, 15.1, D + 2.6), 1.1), 'fur', 'fur', 0.6),
      ...[-1, 1].flatMap((s) => [
        part(cap(v(53, 18, D + s * 5.5), v(54, 14, D + s * 9.6), 2, 2.4), 'dogEar', 'skin', 1.5), part(cap(v(54, 14, D + s * 9.6), v(53, 8.6, D + s * 10.4), 2.4, 1.5), 'dogEar', 'skin', 1.5),
      ]),
    ]),
    group('pawR', 0.6, [part(cap(v(66, 6, D - 11), v(42, 3.2, D - 8.5), 4.4, 3), 'fur', 'fur', 3), part(ball(v(36, 3, D - 8.5), 3.3), 'dogPaw', 'skin', 2),
      ...[-1, 0, 1].map((i) => part(ball(v(33.4, 2.4, D - 8.5 + i * 2), 1.5), 'dogPaw', 'skin', 0.8))]),
    group('pawL', 0.6, [part(cap(v(66, 6, D + 11), v(42, 3.2, D + 8.5), 4.4, 3), 'fur', 'fur', 3), part(ball(v(36, 3, D + 8.5), 3.3), 'dogPaw', 'skin', 2),
      ...[-1, 0, 1].map((i) => part(ball(v(33.4, 2.4, D + 8.5 + i * 2), 1.5), 'dogPaw', 'skin', 0.8))]),
  ],
  limbs: [
    { id: 'pawR', group: 'pawR', from: v(66, 9, D - 11), l1: 19, l2: 19, r: [4.4, 3.4, 2.8], end: 'paw', guards: ['pawL'], reach: 40, rest: v(40, 3.2, D - 8.5) },
    { id: 'pawL', group: 'pawL', from: v(66, 9, D + 11), l1: 19, l2: 19, r: [4.4, 3.4, 2.8], end: 'paw', guards: ['pawR', 'dogHead', 'body'], reach: 40, rest: v(40, 3.2, D + 8.5) },
  ],
};

/** 때릴 때 움직이는 팔다리 조각. +x로 뻗은 모양 */
export function limbPieces(l: Limb): { upper: Group; lower: Group; end: Group } {
  const o = v(), fur = l.end === 'paw', z: ZoneId = fur ? 'fur' : 'arm', sk: Skin = fur ? 'fur' : 'skin';
  const end = l.end === 'hand' ? hand(o, 1, 0, 1) : l.end === 'foot'
    ? [part(cap(o, v(12, -1, 0), 3.6, 3.2), 'foot', 'skin', 3), ...[-2, -1, 0, 1, 2].map((i) => part(ball(v(15, -1.4, i * 1.6), 1.3), 'foot', 'skin', 0.9))]
    : [part(ball(v(3, 0, 0), 3.3), 'dogPaw', 'skin', 2), ...[-1, 0, 1].map((i) => part(ball(v(5.8, -0.5, i * 2), 1.5), 'dogPaw', 'skin', 0.8))];
  return {
    upper: group('u', 0.8, [part(cap(o, v(l.l1, 0, 0), l.r[0], l.r[1]), l.end === 'hand' ? 'cloth' : z, l.end === 'hand' ? 'cloth' : sk, 0)]),
    lower: group('l', 0.6, [part(cap(o, v(l.l2, 0, 0), l.r[1] * 0.95, l.r[2]), z, sk, 0)]),
    end: group('e', 0.5, end),
  };
}

export const HOSTS: HostDef[] = [human, dog];
