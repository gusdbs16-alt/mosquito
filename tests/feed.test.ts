import { expect, test } from 'vitest';
import { ZONES } from '../src/core/config';
import { Sim, idle } from '../src/core/sim';
import { add, v } from '../src/core/vec';
import { SPOTS, Spot, NEAR, spot } from '../src/dev/bot';

const calm = (seed = 1) => new Sim(seed, { calm: true });
const sitOn = ({ p, n }: Spot) => {
  const s = calm(); s.pos = add(p, n, NEAR); s.vel = v();
  s.step({ ...idle(), act: true });
  return s;
};
test('이불과 털에서는 피가 차지 않는다', () => {
  for (const n of ['human:blanket', 'human:cloth', 'human:hair', 'many:fur', 'milk:knit', 'milk:fur', 'hoppang:fur']) {
    const s = sitOn(spot(n)), zone = n.split(':')[1]; expect(s.on?.zone).toBe(zone);
    for (let i = 0; i < 600; i++) s.step({ ...idle(), act: true });
    expect(s.blood).toBe(0);
  }
});
test('맨살 자리 이름', () => {
  for (const n of SPOTS) { const on = sitOn(spot(n)).on; expect([on?.host?.id, on?.zone], n).toEqual(n.split(':').slice(0, 2)); }
});
test('쉬지 않고 빨면 맞는다', () => {
  for (const id of SPOTS) {
    const s = sitOn(spot(id));
    for (let i = 0; i < 120 * 30 && !s.end; i++) s.step({ ...idle(), act: true });
    expect(s.end, id).toBe(id.split(':')[0]);
  }
});
test('끊어 빨면 그 상대의 몫을 맞지 않고 모두 빤다', () => {
  for (const id of SPOTS) {
    const s = sitOn(spot(id)); let act = true, strikes = 0;
    for (let i = 0; i < 120 * 200 && s.hosts.every((h) => h.left > 0); i++) {
      const itch = Math.max(...s.hosts.map((h) => h.itch));
      if (itch > 0.7) act = false; if (itch < 0.2) act = true;
      s.step({ ...idle(), act }); strikes += s.strikes.length;
    }
    expect(s.blood, id).toBeCloseTo(id.startsWith('human') ? 60 : 35, 3); expect(strikes, id).toBe(0);
  }
});
test('위험한 자리일수록 빨리 찬다', () => {
  expect(ZONES.neck.flow).toBeGreaterThan(ZONES.calf.flow); expect(ZONES.neck.itch).toBeGreaterThan(ZONES.calf.itch);
});
