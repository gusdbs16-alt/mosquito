import { expect, test } from 'vitest';
import { C } from '../src/core/config';
import { MAPS, MapId } from '../src/core/maps';
import { Sim, idle } from '../src/core/sim';
import { add, dist, facing, len, v } from '../src/core/vec';
import { probe } from '../src/core/world';
import { Bot } from '../src/dev/bot';

const make = (map: MapId, seed = 1) => new Sim(seed, { calm: true, map });
const run = (s: Sim, sec: number, each?: () => void) => { for (let i = 0; i < sec * 120 && !s.end; i++) { s.step(idle()); each?.(); } };

test('하늘이 열린 곳의 끝에는 앉을 수 없다', () => {
  for (const map of ['yard', 'camp'] as MapId[]) { const s = make(map); s.pos = v(0, MAPS[map].size.y - 1, 60); s.vel = v(); expect(probe(s.pos).look).toBe('air'); s.step({ ...idle(), act: true }); expect(s.mode).toBe('fly'); }
});
test('거미줄: 가만히 있으면 지고, 버둥거리면 풀린다', () => {
  const T = MAPS.living.trap!, into = (blood = 0) => { const s = make('living'); s.blood = blood; s.pos = add(T.at, v(8, 5, 0), 1); s.pos.z -= 6; s.vel = v(0, 0, 60); for (let i = 0; i < 120 && !s.trap.stuck; i++) s.step({ ...idle(), yaw: Math.PI, z: 1 }); expect(s.trap.stuck).toBe(true); return s; };
  const a = into(); run(a, 6); expect(a.end).toBe('spider');
  for (const blood of [0, 100]) { const s = into(blood); for (let i = 0; i < 120 * 6; i++) s.step({ ...idle(), yaw: 0, z: 1 }); expect(s.end).toBeNull(); expect(s.trap.stuck).toBe(false); expect(Math.abs(s.pos.z - T.at.z)).toBeGreaterThan(5); }
});
test('개구리: 가까이서 떠 있으면 혀에 맞고, 예고 뒤에 피하거나 앉으면 산다', () => {
  const T = MAPS.yard.trap!, by = () => { const s = make('yard'); s.pos = add(T.at, v(-22, 14, 0)); s.vel = v(); return s; };
  const a = by(); let warned = 0; for (let i = 0; i < 1200 && !a.end; i++) { a.pos = add(T.at, v(-22, 14, 0)); a.vel = v(); a.step(idle()); if (!warned && a.trap.tongue) warned = a.t; } expect(a.end).toBe('frog'); expect(a.t - warned).toBeGreaterThan(0.5);
  for (const blood of [0, 100]) { const s = by(); s.blood = blood; while (!s.trap.tongue) { s.pos = add(T.at, v(-22, 14, 0)); s.vel = v(); s.step(idle()); } run(s, 0.3); for (let i = 0; i < 90; i++) s.step({ ...idle(), y: 1 }); expect(s.end, `피 ${blood}`).toBeNull(); }
  const q = make('yard'); q.pos = v(MAPS.yard.water.x + 26, 46, MAPS.yard.water.z + 8); q.vel = v(); q.step({ ...idle(), act: true }); expect(q.mode).toBe('sit'); run(q, 20); expect(q.end).toBeNull();
});
test('포충등: 멀리서는 끌리지 않고, 가까이서는 끌려가고, 힘껏 날면 벗어난다', () => {
  const T = MAPS.camp.trap!, at = (d: number, blood = 0) => { const s = make('camp'); s.blood = blood; s.pos = add(T.at, v(-d, 0, 0)); s.vel = v(); return s; };
  const far = at(C.zapReach + 10), p = { ...far.pos }; run(far, 2); expect(dist(p, far.pos)).toBeLessThan(1);
  const near = at(60); run(near, 6); expect(near.end).toBe('zap');
  const away = (d: number, blood: number, boost: boolean) => { const s = at(d, blood), yaw = Math.PI / 2; expect(facing(yaw, 0).x).toBeCloseTo(-1, 5); for (let i = 0; i < 240 && !s.end; i++) s.step({ ...idle(), yaw, z: 1, boost }); return s; };
  expect(away(25, 0, false).end).toBeNull(); expect(dist(away(25, 0, false).pos, T.at)).toBeGreaterThan(50); expect(dist(away(40, 100, true).pos, T.at)).toBeGreaterThan(60);
});
test('비는 지붕 없는 곳에서만 누른다', () => {
  const fall = (x: number, z: number) => { const s = make('camp'); s.night.begin(s, 'storm'); s.pos = v(x, 190, z); s.vel = v(); run(s, 4); return 190 - s.pos.y; };
  expect(fall(120, -40)).toBeGreaterThan(40); expect(fall(-60, 0)).toBeLessThan(5);
});
test('개구리 합창에는 날개 소리가 묻힌다', () => { const s = make('yard'); expect(s.night.hearing('many')).toBe(1); s.night.begin(s, 'chorus'); expect(s.night.hearing('many')).toBeLessThan(0.7); });
test('맵을 섞어 진행해도 서로 영향을 주지 않는다', () => {
  const alone = new Sim(5, { map: 'yard' }), a = new Bot(); for (let i = 0; i < 6000; i++) alone.step(a.input(alone, C.dt));
  const x = new Sim(5, { map: 'yard' }), y = new Sim(5, { map: 'camp' }), b = new Bot(), c = new Bot(); for (let i = 0, n = 1; i < 6000; i += n, n = 1 + (i * 7) % 23) for (const [s, bot] of [[x, b], [y, c]] as const) for (let j = i; j < Math.min(6000, i + n); j++) s.step(bot.input(s, C.dt)); // 1~23걸음씩 번갈아
  expect([x.pos, x.blood]).toEqual([alone.pos, alone.blood]); expect(len(x.vel)).toBe(len(alone.vel));
});
