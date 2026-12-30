// 움직이는 몸의 지금 자리. 몸(HOSTS)은 하나뿐이고 판(Sim)마다 자리가 다르므로, 판은 한 걸음마다 자기 자리로 맞춘 뒤 계산한다
import { Group, HOSTS, HeadTurn, headTurn, layHuman, turnHead } from './hosts';
import { GameMap } from './maps';
import { Anchor, PetId, PetState, petRest } from './pets';
import { V3, norm, sub, toLocal, toWorld, v } from './vec';
import { MAP, setMap } from './world';

export interface Stage { pets: Record<PetId, PetState>; head: HeadTurn }
const bodies = HOSTS.flatMap((h) => h.groups).flatMap((g) => (g.pet ? [g.pet] : []));
const restOf = (m: GameMap): Stage => ({ pets: Object.fromEntries(bodies.map((b) => [b.def.id, petRest(m.pets[b.def.id])])) as Record<PetId, PetState>, head: headTurn.rest });
let REST = restOf(MAP), now: Stage = REST;
export const restStage = (): Stage => ({ pets: { ...REST.pets }, head: REST.head });
/** 다른 맵으로 옮긴다: 가구, 사람, 동물의 처음 자리가 바뀐다 */
export function enter(m: GameMap) { if (m === MAP) return; setMap(m); layHuman(m.human); REST = restOf(m); setStage(REST); }
export function setStage(s: Stage) { now = s; for (const b of bodies) b.place(s.pets[b.def.id]); turnHead(s.head); }
/** 모두 처음 자리에 있을 때를 계산하고 돌아온다 */
export function atRest<T>(f: () => T): T { const was = now; setStage(REST); try { return f(); } finally { setStage(was); } }

/** 몸에 붙여 둔 점과 방향. 몸이 움직이면 따라간다 */
export interface Pin { g: Group; a: Anchor; n: Anchor }
export function pin(g: Group, p: V3, n: V3): Pin {
  const tip = v(p.x + n.x, p.y + n.y, p.z + n.z);
  if (g.pet) { const a = g.pet.anchor(p); return { g, a, n: { bone: a.bone, q: g.pet.local(a.bone, tip) } }; }
  const f = (q: V3): Anchor => { const l = g.frame ? toLocal(g.frame, q) : q; return { bone: 0, q: [l.x, l.y, l.z] }; };
  return { g, a: f(p), n: f(tip) };
}
export function pinned({ g, a, n }: Pin): { p: V3; n: V3 } {
  const f = (b: Anchor) => { if (g.pet) return g.pet.at(b); const q = v(...b.q); return g.frame ? toWorld(g.frame, q) : q; }, p = f(a);
  return { p, n: norm(sub(f(n), p)) };
}
setStage(REST);
