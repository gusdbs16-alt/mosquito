import { expect, test } from 'vitest';
import { C } from '../src/core/config';
import { Sim, idle } from '../src/core/sim';
import { v } from '../src/core/vec';
import { Bot, spot } from '../src/dev/bot';

const play = (seed: number, plan?: string[]) => {
  const s = new Sim(seed), b = new Bot(plan);
  while (!s.end) s.step(b.input(s, C.dt));
  return s;
};
test('봇이 시드 10개에서 모두 이긴다', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const s = play(seed);
    if (seed === 1) console.log(`봇: ${s.t.toFixed(0)}초, 피 ${s.blood.toFixed(0)}, 알 ${s.eggs}`);
    expect(s.end, `시드 ${seed}`).toBe('eggs'); expect(s.t).toBeLessThan(C.round * 0.9);
    expect(s.tasted).toBeGreaterThanOrEqual(3);
  }
});
test('위험한 자리만 골라도 이길 수 있다', () => { expect(play(1, ['human:neck', 'many:petNose', 'water']).end).toBe('eggs'); });
test('같은 시드는 같은 결과', () => {
  const a = play(4), b = play(4);
  expect([a.t, a.blood, a.pos]).toEqual([b.t, b.blood, b.pos]);
});
const onWater = (blood: number) => {
  const s = new Sim(), g = spot('water').p; s.pos = v(g.x, g.y + 2, g.z); s.vel = v(); s.blood = blood;
  for (let i = 0; i < 600 && !s.end; i++) s.step({ ...idle(), act: true });
  expect(s.on?.look).toBe('water');
  return s;
};
test('피 60부터 알을 낳는다', () => {
  expect(onWater(59).end).toBeNull();
  const s = onWater(60); expect(s.end).toBe('eggs'); expect(s.eggs).toBeGreaterThan(0);
});
test('해가 뜨면 진다', () => {
  const s = new Sim(); s.pos = v(220, 200, 150); s.t = C.round - 0.5;
  for (let i = 0; i < 120; i++) s.step(idle());
  expect(s.end).toBe('dawn');
});
test('여러 상대를 물수록 알이 많다', () => {
  const eggs = (n: number) => { const s = new Sim(), g = spot('water').p; s.pos = v(g.x, g.y + 2, g.z); s.vel = v(); s.blood = 80; s.hosts.slice(0, n).forEach((h) => { h.taken = 10; }); for (let i = 0; i < 600 && !s.end; i++) s.step({ ...idle(), act: true }); return s.eggs; };
  expect(eggs(2)).toBeGreaterThan(eggs(1)); expect(eggs(5)).toBeGreaterThan(eggs(2));
});
