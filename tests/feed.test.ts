import { expect, test } from 'vitest';
import { ZONES } from '../src/core/config';
import { Sim, idle } from '../src/core/sim';
import { V3, v } from '../src/core/vec';
import { SPOTS, above } from '../src/dev/bot';

export const sitOn = (p: V3) => {
  const s = new Sim(), g = above(p); s.pos = v(g.x, g.y + 2, g.z); s.vel = v();
  s.step({ ...idle(), act: true });
  return s;
};
test('이불과 털에서는 피가 차지 않는다', () => {
  for (const [p, zone] of [[v(-100, 0, -130), 'blanket'], [v(92, 0, 72), 'fur']] as const) {
    const s = sitOn(p); expect(s.on?.zone).toBe(zone);
    for (let i = 0; i < 600; i++) s.step({ ...idle(), act: true });
    expect(s.blood).toBe(0);
  }
});
test('맨살 자리 이름', () => {
  expect(sitOn(SPOTS.armL).on?.zone).toBe('arm'); expect(sitOn(SPOTS.calf).on?.zone).toBe('calf');
  expect(sitOn(SPOTS.neck).on?.zone).toBe('neck'); expect(sitOn(SPOTS.dogEar).on?.zone).toBe('dogEar'); expect(sitOn(SPOTS.dogPaw).on?.zone).toBe('dogPaw');
});
test('쉬지 않고 빨면 맞는다', () => {
  for (const id of ['armL', 'calf', 'neck', 'dogEar', 'dogPaw']) {
    const s = sitOn(SPOTS[id]);
    for (let i = 0; i < 120 * 30 && !s.end; i++) s.step({ ...idle(), act: true });
    expect(s.end, id).toMatch(/human|dog/); expect(s.blood, id).toBeLessThan(60);
  }
});
test('끊어 빨면 한 자리에서 60까지 맞지 않고 채운다', () => {
  for (const id of ['armL', 'calf', 'neck', 'dogEar', 'dogPaw']) {
    const s = sitOn(SPOTS[id]); let act = true, strikes = 0;
    for (let i = 0; i < 120 * 200 && s.hosts.every((h) => h.left > 0); i++) {
      const itch = Math.max(...s.hosts.map((h) => h.itch));
      if (itch > 0.7) act = false; if (itch < 0.2) act = true;
      s.step({ ...idle(), act }); strikes += s.strikes.length;
    }
    expect(s.blood, id).toBeCloseTo(60, 3); expect(strikes, id).toBe(0);
  }
});
test('위험한 자리일수록 빨리 찬다', () => {
  expect(ZONES.neck.flow).toBeGreaterThan(ZONES.calf.flow); expect(ZONES.neck.itch).toBeGreaterThan(ZONES.calf.itch);
});
