// 한 마리의 생애와 그 집안. 밤과 밤 사이에 며칠이 지나고, 낳은 알은 물에서 자란다
import { C, HostId } from './config';
import type { Company } from './flock';
import { MAPS, MapId } from './maps';
import type { Sim, SimOptions } from './sim';

/** 한 번에 낳은 알 더미. day: 낳은 날 */
export interface Clutch { map: MapId; day: number; eggs: number }
export type Stage = 'egg' | 'larva' | 'pupa' | 'adult' | 'gone';
/** 물에 있는 자손. grow: 장구벌레가 자란 정도 0~1 */
export interface Brood { rafts: number; larvae: number; pupae: number; grow: number; adults: number }
export interface Life {
  gen: number; born: number; day: number; night: number;  // 대, 어른이 된 날, 오늘, 몇 번째 밤
  mated: boolean; map: MapId; afloat: boolean; blood: number; // afloat: 물 위에서 시작한다
  clutches: Clutch[]; eggs: number; line: number;          // 이 생애에 낳은 알, 집안이 낳은 알
  wary: Partial<Record<MapId, Partial<Record<HostId, number>>>>;
}
export const newLife = (map: MapId): Life => ({ gen: 1, born: 0, day: 2, night: 1, mated: true, map, afloat: false, blood: 0, clutches: [], eggs: 0, line: 0, wary: {} });
export const ageOf = (l: Life) => l.day - l.born;
export const isOld = (l: Life) => ageOf(l) >= C.lifeDays;

export const stageOf = (c: Clutch, day: number): Stage => { const a = day - c.day; return a < C.hatch ? 'egg' : a < C.pupa ? 'larva' : a < C.grown ? 'pupa' : a < C.grown + C.old ? 'adult' : 'gone'; };
/** 끝까지 자라는 수. 절반은 수컷이다 */
export const grownFrom = (c: Clutch) => Math.round(c.eggs * MAPS[c.map].nursery.rate);
/** 지금 살아 있는 수. 자라는 동안 조금씩 줄어든다 */
export function aliveIn(c: Clutch, day: number): number {
  const s = stageOf(c, day), end = grownFrom(c), k = Math.min(1, Math.max(0, (day - c.day - 1) / (C.grown - 1)));
  return s === 'gone' ? 0 : Math.round(c.eggs * (end / Math.max(1, c.eggs)) ** k);
}
export function broodAt(l: Life, map: MapId): Brood {
  const b: Brood = { rafts: 0, larvae: 0, pupae: 0, grow: 0, adults: 0 };
  for (const c of l.clutches) { if (c.map !== map) continue; const s = stageOf(c, l.day), n = aliveIn(c, l.day);
    if (s === 'egg') b.rafts++; if (s === 'larva') { b.larvae += n; b.grow = Math.max(b.grow, (l.day - c.day) / C.pupa); } if (s === 'pupa') b.pupae += n; if (s === 'adult') b.adults += n; }
  return b;
}
/** 밤을 함께 나는 모기. 알 더미의 냄새가 다른 암컷을 불러온다 */
export function companyAt(l: Life, map: MapId): Company {
  const b = broodAt(l, map), lure = b.rafts || b.larvae || b.pupae ? 1 : 0, daughters = Math.min(3, Math.floor(b.adults / 2));
  return { wild: Math.min(3 + lure, 5 - daughters), daughters, gravid: 1 };
}
export const nightOf = (l: Life): SimOptions => ({ map: l.map, company: companyAt(l, l.map), mated: l.mated, blood: l.blood, afloat: l.afloat, brood: broodAt(l, l.map), wary: l.wary[l.map] ?? {} });

/** 밤이 끝난 뒤. 알을 낳았으면 피가 알이 되는 사흘이 지났고, 아니면 하루가 지났다. 죽었으면 null */
export function rest(l: Life, s: Sim): Life | null {
  if (s.end !== 'eggs' && s.end !== 'dawn') return null;
  const laid = s.end === 'eggs', days = laid ? C.eggDays : 1, day = l.day + days, map = s.map.id, wary: Life['wary'] = {};
  // 물린 상대는 다음 밤에 더 조심한다. 찾아가지 않은 곳에서는 잊는다
  for (const m of Object.keys(MAPS) as MapId[]) { const w: Partial<Record<HostId, number>> = {}; for (const h of s.hosts) { const id = h.def.id, was = l.wary[m]?.[id] ?? 0, n = Math.min(C.waryMax, Math.max(0, m === map && h.taken >= C.tasted ? was + 1 : was - 1)); if (n) w[id] = n; } if (Object.keys(w).length) wary[m] = w; }
  const clutches = [...l.clutches, ...(laid ? [{ map, day, eggs: s.eggs }] : [])].filter((c) => stageOf(c, day) !== 'gone');
  return { ...l, day, night: l.night + 1, mated: s.mated, map, afloat: laid, blood: laid ? 0 : s.blood, clutches, eggs: l.eggs + s.eggs, line: l.line + s.eggs, wary };
}
/** 대를 이을 딸. 아직 물속에 있으면 자랄 때까지 기다린다 */
export function heir(l: Life): Life | null {
  const able = l.clutches.filter((c) => grownFrom(c) >= 2 && stageOf(c, l.day) !== 'gone'); if (!able.length) return null;
  const ready = (c: Clutch) => Math.max(l.day, c.day + C.grown), c = able.reduce((a, b) => (ready(b) < ready(a) || (ready(b) === ready(a) && grownFrom(b) > grownFrom(a)) ? b : a)), day = ready(c);
  return { ...l, gen: l.gen + 1, born: day, day, night: 1, mated: false, map: c.map, afloat: true, blood: 0, eggs: 0, clutches: l.clutches.filter((q) => stageOf(q, day) !== 'gone'), wary: {} };
}
/** 다른 곳으로 옮겨 가면 날아서 들어간다 */
export const goTo = (l: Life, map: MapId): Life => (map === l.map ? l : { ...l, map, afloat: false });
