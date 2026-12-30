import { expect, test } from 'vitest';
import { C } from '../src/core/config';
import { Sim, idle } from '../src/core/sim';
import { dist, len, rng, v } from '../src/core/vec';
import { MAPS } from '../src/core/maps';
import { distance, fanDir, windAt } from '../src/core/world';

const FAN = MAPS.bedroom.breeze!.at;

const calm = (seed = 1) => new Sim(seed, { calm: true });
const cruise = (blood: number) => {
  const s = calm(); s.blood = blood; s.pos = v(200, 190, 60);
  for (let i = 0; i < 240; i++) s.step({ ...idle(), z: 1 });
  return len(s.vel);
};
test('빈 배 속도와 가득 찬 배 속도', () => {
  const empty = cruise(0), full = cruise(100);
  expect(empty).toBeGreaterThan(60); expect(empty).toBeLessThan(120);
  expect(full / empty).toBeGreaterThan(0.45); expect(full / empty).toBeLessThan(0.75);
});
test('아무렇게나 날아도 표면을 뚫지 않는다', () => {
  let worst = Infinity;
  for (let seed = 1; seed <= 12; seed++) {
    const s = new Sim(seed), r = rng(seed * 77), inp = idle();
    for (let i = 0; i < 120 * 60 && !s.end; i++) {
      if (i % 50 === 0) { inp.yaw = r() * 6.28; inp.pitch = r() * 2.6 - 1.5; inp.z = 1; inp.x = r() * 2 - 1; inp.y = r() * 2 - 1.2; inp.boost = r() < 0.6; }
      s.step(inp);
      worst = Math.min(worst, distance(s.pos));
    }
  }
  expect(worst).toBeGreaterThan(0);
});
test('선풍기 바람', () => {
  const d = fanDir(0), s = calm();
  s.vel = v(); s.pos = v(FAN.x + d.x * 90, FAN.y + d.y * 90, FAN.z + d.z * 90);
  const a = { ...s.pos };
  for (let i = 0; i < 120; i++) s.step(idle());
  expect(dist(a, s.pos)).toBeGreaterThan(20);
  const q = calm(); q.vel = v(); q.pos = v(150, 200, 100);
  const b = { ...q.pos };
  expect(len(windAt(b, 0))).toBe(0);
  for (let i = 0; i < 120; i++) q.step(idle());
  expect(dist(b, q.pos)).toBeLessThan(1);
});
test('기력이 떨어지면 빨리 날 수 없다', () => {
  const s = calm(); s.pos = v(200, 190, 150); s.stamina = 0;
  for (let i = 0; i < 60; i++) s.step({ ...idle(), z: 1, boost: true });
  expect(len(s.vel)).toBeLessThan(C.speed * 1.35);
});
