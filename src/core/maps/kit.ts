// 맵 하나에 들어가는 것. 맵을 더하는 법은 ARCHITECTURE.md에 있다
import type { HappenId } from '../night';
import type { PetId } from '../pets';
import { Shape, box, cap, cyl } from '../sdf';
import { V3, v } from '../vec';

export type Look = 'wood' | 'darkwood' | 'mattress' | 'pillow' | 'metal' | 'clay' | 'leaf' | 'water' | 'book' | 'shade' | 'wall' | 'plastic' | 'cushion'
  | 'sofa' | 'glass' | 'screen' | 'rope' | 'stone' | 'tile' | 'plaster' | 'canvas' | 'bark' | 'frog' | 'zapper' | 'air';
export interface Solid { s: Shape; look: Look; tint?: number }
export type MapId = 'bedroom' | 'living' | 'yard' | 'camp';

/** 산책 길. 마지막 점에 눕는다. y가 크게 다르면 뛰어오르거나 내린다. 내려갈 때와 올라갈 때 모두 가는 쪽을 본다 */
export interface Walk { path: V3[]; yaw: number }
export type TrapDef =
  | { kind: 'web'; at: V3; n: V3; r: number }  // 벽 사이에 친 거미줄. n: 줄이 보는 쪽
  | { kind: 'frog'; at: V3 }
  | { kind: 'zapper'; at: V3; r: number };     // r: 이 안에 닿으면 끝

export interface GameMap {
  id: MapId; name: string;
  /** 시작 화면에서 들려주는 이야기 */
  intro: string;
  /** 물 이름: '…에 알을 낳으세요', '…의 물 위에 알이 떠 있습니다', 전화와 모기향이 놓인 곳 */
  waterName: string; waterOn: string; tableName: string;
  /** 반 너비, 높이, 반 깊이 */
  size: V3;
  /** 하늘이 열린 곳. 벽과 천장이 없고, 끝에서는 더 나아가지 못한다 */
  open: boolean;
  solids: Solid[];
  spawn: V3; yaw: number;
  water: V3;
  /** 수컷들이 떼 지어 나는 자리 */
  swarm: V3;
  /** 알이 어른까지 자라는 비율과 까닭. 자연에서는 훨씬 낮다 */
  nursery: { rate: number; why: string };
  /** 좌우로 도는 바람. aim은 가운데 방향, tilt는 아래로 기운 정도 */
  breeze: { at: V3; aim: number; tilt: number } | null;
  /** 돌풍이 들어오는 곳과 방향 */
  gust: { from: V3; dir: V3 };
  /** 창문이 난 +x 벽의 구멍 */
  window?: { z0: number; z1: number; y0: number; y1: number };
  /** 자동차 불빛이 훑는 두 끝 */
  car?: { a: V3; b: V3 };
  phone: V3; coil: V3; lamp: V3;
  /** 비를 막는 천장 */
  cover?: { x0: number; x1: number; z0: number; z1: number; y: number };
  human: Lying;
  pets: Record<PetId, { at: V3; yaw: number }>;
  /** 번갈아 걷는 길. 마지막 길은 처음 자리로 돌아온다 */
  walks: Partial<Record<PetId, Walk[]>>;
  events: HappenId[];
  trap: TrapDef | null;
}

/** 사람이 누운 자리: 요의 한가운데(윗면)와 90도씩 돌린 수. turn 0이면 머리가 -x, 얼굴이 +z를 본다 */
export interface Lying { at: V3; turn: 0 | 1 | 2 | 3 }
/** 사람의 몸을 적은 좌표에서 요의 한가운데 */
export const BED = v(-126, 45.2, -130);
export const TURN: [V3, V3][] = [[v(1, 0, 0), v(0, 0, 1)], [v(0, 0, 1), v(-1, 0, 0)], [v(-1, 0, 0), v(0, 0, -1)], [v(0, 0, -1), v(1, 0, 0)]];
/** 침대 좌표로 적은 상자를 누운 자리로 옮긴다 */
export function lay({ at, turn }: Lying, c: V3, h: V3, r: number): Shape {
  const [X, Z] = TURN[turn], a = c.x - BED.x, b = c.z - BED.z, side = turn % 2 === 1;
  return box(v(at.x + X.x * a + Z.x * b, at.y + c.y - BED.y, at.z + X.z * a + Z.z * b), side ? v(h.z, h.y, h.x) : h, r);
}
export const PILLOW: [V3, V3, number] = [v(-196, 48.6, -130), v(20, 5.4, 33), 5.2];

/** 네 다리 */
export const legs = (cx: number, cz: number, dx: number, dz: number, top: number, r: number, look: Look = 'wood'): Solid[] =>
  [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => ({ s: box(v(cx + a * dx, top / 2, cz + b * dz), v(r, top / 2, r), r * 0.2), look }));
/** 탁자 위 전화기와 모기향 접시 */
export const bedside = (phone: V3, coil: V3): Solid[] => [{ s: box(phone, v(3.8, 0.5, 7.5), 0.4), look: 'plastic' }, { s: cyl(v(coil.x, coil.y - 0.7, coil.z), 5, 0.7), look: 'clay' }];
/** 한 점에서 퍼지는 잎. [방향, 길이] */
export const sprout = (o: V3, spread: number, blades: [number, number][], r = 0.6, tip = 1.5): Solid[] =>
  blades.map(([a, l]) => ({ s: cap(o, v(o.x + Math.cos(a) * l * spread, o.y + l, o.z + Math.sin(a) * l * spread), r, tip), look: 'leaf' }));
/** 활처럼 휘어 늘어지는 야자 잎. [방향, 길이] */
export const fronds = (o: V3, blades: [number, number][]): Solid[] => blades.flatMap(([a, l]) => {
  const p = [[0, 0, 1], [0.24, 0.6, 0.8], [0.6, 0.86, 0.6], [1, 0.7, 0.35]].map(([out, up, r]) => ({ at: v(o.x + Math.cos(a) * l * out, o.y + l * up, o.z + Math.sin(a) * l * out), r }));
  return [0, 1, 2].map((i) => ({ s: cap(p[i].at, p[i + 1].at, p[i].r, p[i + 1].r), look: 'leaf' as const }));
});
