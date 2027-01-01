import { BODY, BONES, Baked, MOUTH0, NECK, turned, unturn, vec } from './body';
import { HostId, ZoneId } from './config';
import { PETS, PetBody, PetId, petBody } from './pets';
import type { Box3 } from './sdf';
import { BED as PIVOT, Lying, TURN } from './maps/kit';
import { Frame, V3, add, norm, toLocal, toWorld, v } from './vec';

/** 몸의 한 덩어리. 사람은 구운 거리장(body), 동물은 뼈대(pet)로 잰다 */
export interface Group { id: string; box: Box3; frame?: Frame; body?: Baked; pet?: PetBody }
/** 때리는 팔다리. guards: 이 자리를 물면 이 팔다리가 온다. reach는 공중을 때릴 때 닿는 거리 */
export interface Limb { id: string; group: string; from: V3; end: 'hand' | 'foot' | 'paw'; guards: string[]; reach: number; rest: V3; chain?: Chain }
/** 누운 팔다리의 뼈대 (LAID 좌표). p: 어깨, 팔꿈치, 손목, 손가락 뿌리. f: 손끝 쪽, u: 손등 쪽, zone: 관절이 휘는 폭의 반, side: 왼쪽 1 오른쪽 -1 */
export interface Chain { kind: 'hand' | 'foot'; p: [V3, V3, V3, V3]; f: V3; u: V3; zone: [number, number, number]; side: 1 | -1 }
export interface HostDef { id: HostId; name: string; subject: string; head: V3; mouth: V3; heart: number; groups: Group[]; limbs: Limb[] }

/** 이 덩어리에 있는 부위 */
export const zonesOf = (g: Group): ZoneId[] => g.body?.zones ?? [];
/** 구운 몸에서의 자리: 누운 자리로 옮기고, 머리는 돌아간 고개를 되돌린다 */
const still = (g: Group, p: V3) => { const q = toLocal(LAID, p); return g.frame === HEAD ? unturn(q, now) : q; };
export const sdGroup = (g: Group, p: V3): number => (g.pet ? g.pet.sd(p) : g.body!.sd(still(g, p)));
export const zoneOf = (g: Group, p: V3): ZoneId => (g.pet ? g.pet.zone(p) : g.body!.zone(still(g, p)));

// ---- 사람: 바로 누워 고개를 옆으로 돌리고 잔다. 침실의 침대를 기준으로 적고(머리는 -x, 발은 +x), 맵마다 LAID로 옮기고 돌린다 ----
/** 사람을 눕힌 좌표계 */
export const LAID: Frame = { o: v(), x: v(1, 0, 0), y: v(0, 1, 0), z: v(0, 0, 1) };
/** 머리의 좌표계: x 옆, y 정수리, z 얼굴 앞. 뒤척이면 돌아간다 */
export interface HeadTurn { a: number }
export const headTurn = { rest: { a: 0.5 } as HeadTurn, away: -0.42 };
export const HEAD: Frame = { o: v(), x: v(), y: v(), z: v() };
const MOUTH = v(), spin = (p: V3) => add(add(add(v(), LAID.x, p.x), LAID.y, p.y), LAID.z, p.z);
/** 지금 고개가 돌아간 각 */
let now = NaN;
export const headAngle = () => now;
export function turnHead({ a }: HeadTurn) {
  if (a === now) return;
  now = a; const sn = Math.sin(a), cs = Math.cos(a);
  Object.assign(HEAD.o, toWorld(LAID, NECK.axis)); Object.assign(HEAD.x, spin(v(0, sn, -cs))); Object.assign(HEAD.y, spin(v(-1, 0, 0))); Object.assign(HEAD.z, spin(v(0, cs, sn))); Object.assign(MOUTH, toWorld(LAID, turned(MOUTH0, a)));
}
turnHead(headTurn.rest);

const chain = (id: string, kind: Chain['kind'], side: 1 | -1): Chain => { const { p, f, u } = BONES[id]; return { kind, p: p.map(vec) as Chain['p'], f: norm(vec(f)), u: norm(vec(u)), zone: kind === 'hand' ? [4.2, 2, 1.3] : [6.5, 3, 2], side }; };
const limb = (id: string, kind: Chain['kind'], side: 1 | -1, guards: string[], reach: number): Limb => { const c = chain(id, kind, side); return { id, group: id, from: c.p[0], end: kind, guards, reach, rest: c.p[2], chain: c }; };
const human: HostDef = {
  id: 'human', name: '사람', subject: '사람이', head: HEAD.o, mouth: MOUTH, heart: 56,
  groups: Object.values(BODY).map((body) => ({ id: body.id, body, box: body.box, frame: body.id === 'head' || body.id === 'hair' ? HEAD : LAID })),
  limbs: [limb('armR', 'hand', -1, ['armL'], 64), limb('armL', 'hand', 1, ['armR', 'head', 'hair', 'torso', 'blanket', 'pillow'], 68), limb('legR', 'foot', -1, ['legL'], 0), limb('legL', 'foot', 1, ['legR'], 0)],
};
/** 맵이 정한 자리에 눕힌다. 상자와 팔다리도 함께 옮긴다 */
const laid = human.groups.map((g) => ({ g, box: g.box })), joints = human.limbs.map((l) => ({ l, from: l.from, rest: l.rest }));
export function layHuman({ at, turn }: Lying) {
  const [X, Zt] = TURN[turn], y = LAID.y; Object.assign(LAID.x, X); Object.assign(LAID.z, Zt);
  Object.assign(LAID.o, add(add(add(at, X, -PIVOT.x), y, -PIVOT.y), Zt, -PIVOT.z));
  for (const { l, from, rest } of joints) { l.from = toWorld(LAID, from); l.rest = toWorld(LAID, rest); }
  const a = now; now = NaN; turnHead({ a: Number.isNaN(a) ? headTurn.rest.a : a });
  for (const { g, box } of laid) {
    if (g.frame === HEAD) { g.box = { lo: add(HEAD.o, v(-26, -26, -26)), hi: add(HEAD.o, v(26, 26, 26)) }; continue; }
    const p = toWorld(LAID, box.lo), q = toWorld(LAID, box.hi); g.box = { lo: v(Math.min(p.x, q.x), p.y, Math.min(p.z, q.z)), hi: v(Math.max(p.x, q.x), q.y, Math.max(p.z, q.z)) };
  }
}
layHuman({ at: PIVOT, turn: 0 });

// ---- 매니, 짭담이, 우유, 호빵이 ----
const pet = (id: PetId, name: string, subject: string, heart: number): HostDef => {
  const b = petBody(PETS[id]);
  return { id, name, subject, head: b.head, mouth: b.mouth, heart, groups: [{ id: 'pet', box: b.box, pet: b }],
    limbs: b.shoulder.map((from, i): Limb => ({ id: `${id}${i}`, group: 'pet', from, end: 'paw', guards: ['pet'], reach: id === 'many' ? 52 : 42, rest: from })) };
};
export const HOSTS: HostDef[] = [human, pet('many', '매니', '매니가', 150), pet('jjabdam', '짭담이', '짭담이가', 130), pet('milk', '우유', '우유가', 100), pet('hoppang', '호빵이', '호빵이가', 105)];
