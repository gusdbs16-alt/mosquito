import { expect, test } from 'vitest';
import { C } from '../src/core/config';
import { Life, ageOf, aliveIn, broodAt, companyAt, goTo, grownFrom, heir, isOld, newLife, nightOf, rest, stageOf } from '../src/core/life';
import { MAPS, MapId } from '../src/core/maps';
import { Sim, idle } from '../src/core/sim';
import { Bot } from '../src/dev/bot';

const over = (l: Life, end: 'eggs' | 'dawn' | 'human', eggs = 160) => { const s = new Sim(1, nightOf(l)); if (end === 'eggs') s.eggs = eggs; s.finish(end); return s; };
const lay = (l: Life, eggs = 160) => rest(l, over(l, 'eggs', eggs))!;

test('알은 이틀 안에 깨고, 여드레에 번데기, 열흘에 어른이 된다', () => {
  const c = { map: 'yard' as MapId, day: 5, eggs: 160 };
  expect([0, 1, 2, 7, 8, 9, 10, 23, 24].map((a) => stageOf(c, 5 + a))).toEqual(['egg', 'egg', 'larva', 'larva', 'pupa', 'pupa', 'adult', 'adult', 'gone']);
  let was = 999; for (let d = 5; d <= 15; d++) { const n = aliveIn(c, d); expect(n).toBeLessThanOrEqual(was); was = n; } expect(was).toBe(grownFrom(c));
  expect(grownFrom({ ...c, map: 'living' })).toBeLessThan(grownFrom(c)); // 금붕어가 먹는다
});
test('알을 낳으면 사흘 뒤 물 위에서 이어지고, 못 낳으면 하루가 지난다', () => {
  const a = newLife('yard'), b = lay(a); expect(b).toMatchObject({ day: a.day + 3, night: 2, afloat: true, blood: 0, eggs: 160 }); expect(broodAt(b, 'yard').rafts).toBe(1); expect(broodAt(b, 'camp').rafts).toBe(0);
  const s = new Sim(1, nightOf(b)); expect(s.mode).toBe('sit'); expect(s.on?.look).toBe('water'); expect(s.blood).toBe(0);
  const q = over(a, 'dawn'); q.blood = 44; expect(rest(a, q)).toMatchObject({ day: a.day + 1, afloat: false, blood: 44 }); expect(rest(a, over(a, 'human'))).toBeNull();
});
test('물에서 자손이 자라고, 다 자란 딸이 함께 난다', () => {
  let l = newLife('yard'); const seen: string[] = [];
  for (let i = 0; i < 6; i++) { const b = broodAt(l, 'yard'); seen.push([b.rafts && 'egg', b.larvae && 'larva', b.pupae && 'pupa', b.adults && 'adult'].filter(Boolean).join('+')); l = i === 0 ? lay(l) : lay(goTo(l, 'yard'), 100); }
  console.log(seen); expect(seen.join()).toContain('larva'); expect(seen.join()).toContain('pupa'); expect(seen.join()).toContain('adult'); expect(companyAt(l, 'yard').daughters).toBeGreaterThan(0); expect(companyAt(l, 'yard').wild + companyAt(l, 'yard').daughters).toBeLessThanOrEqual(5);
  const b = lay(newLife('yard')); expect(companyAt(b, 'yard').wild).toBeGreaterThan(companyAt(b, 'camp').wild); // 알 더미의 냄새가 다른 암컷을 부른다
  for (const m of ['yard', 'camp'] as const) { const c = companyAt(b, m); expect(c.wild + c.daughters).toBeGreaterThan(2); }
});
test('수명이 있고, 딸이 대를 잇는다', () => {
  let l = newLife('bedroom'), n = 0; expect(heir(l)).toBeNull(); while (!isOld(l)) { l = lay(l); n++; } expect(n).toBeGreaterThan(4); expect(n).toBeLessThan(9);
  const d = heir(l)!; expect(d).toMatchObject({ gen: 2, night: 1, mated: false, afloat: true, eggs: 0, line: l.line }); expect(ageOf(d)).toBe(0); expect(broodAt(d, d.map).adults).toBeGreaterThan(0);
  const young = lay(newLife('camp')), w = heir(young)!; expect(w.day).toBe(young.clutches[0].day + C.grown); // 물속에서 다 자랄 때까지 기다린다
  expect(heir(lay(newLife('living'), 40))).toBeNull(); // 살아남은 자손이 없다
});
test('물린 상대는 다음 밤에 더 조심하고, 다른 곳에 가면 잊는다', () => {
  const a = newLife('bedroom'), s = over(a, 'eggs'); s.hosts[1].taken = 20; const b = rest(a, s)!; expect(b.wary.bedroom?.many).toBe(1); expect(b.wary.bedroom?.milk).toBeUndefined(); expect(new Sim(1, nightOf(b)).hosts[1].wary).toBe(1);
  const c = lay(goTo(b, 'camp')); expect(c.wary.bedroom?.many).toBeUndefined(); expect(goTo(b, 'camp').afloat).toBe(false); expect(new Sim(1, nightOf(goTo(b, 'camp'))).pos).toEqual(MAPS.camp.spawn);
});
test('저장했다가 다시 읽어도 같은 밤이다', () => { const l = lay(lay(newLife('camp'))), r = JSON.parse(JSON.stringify(l)) as Life; expect(r).toEqual(l); const a = new Sim(3, nightOf(l)), b = new Sim(3, nightOf(r)); for (let i = 0; i < 600; i++) { a.step(idle()); b.step(idle()); } expect(a.flock.all.map((k) => k.pos)).toEqual(b.flock.all.map((k) => k.pos)); });
test('봇이 세 대를 잇는다', () => {
  let l: Life = newLife('yard'), nights = 0, deaths = 0; const maps: MapId[] = ['yard', 'camp', 'bedroom'];
  while (l.gen < 4 && nights < 40) {
    const s = new Sim(100 + nights++, nightOf(l)), b = new Bot(); while (!s.end) { s.step(b.input(s, C.dt)); s.events.length = 0; }
    const next = rest(l, s); if (!next) deaths++;
    if (next && !isOld(next)) l = goTo(next, maps[nights % 3]); else { const d = heir(next ?? l); expect(d, `${l.gen}대 ${nights}번째 밤 ${s.end}`).not.toBeNull(); l = d!; }
  }
  console.log(`세 대: ${nights}밤, 죽음 ${deaths}, 알 ${l.line}`); expect(l.gen).toBe(4);
});
