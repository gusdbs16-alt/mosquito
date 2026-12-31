import { describe, expect, test } from 'vitest';
import { C } from '../src/core/config';
import { MAPS, MAP_IDS } from '../src/core/maps';
import { Sim, SimOptions, idle } from '../src/core/sim';
import { enter } from '../src/core/stage';
import { dist, dot, facing, len, sub, v } from '../src/core/vec';
import { distance } from '../src/core/world';
import { Bot } from '../src/dev/bot';

const COMPANY = { wild: 3, daughters: 1, gravid: 1 };
const make = (seed: number, o: SimOptions = {}) => new Sim(seed, { company: COMPANY, ...o });
const wait = (s: Sim, sec: number, each?: () => void) => { const at = v(MAPS[s.map.id].size.x - 8, s.map.size.y - 8, s.map.size.z - 8); for (let i = 0; i < sec * 120 && !s.end; i++) { s.pos = { ...at }; s.vel = v(); s.step(idle()); each?.(); s.events.length = 0; } };

describe.each(MAP_IDS)('%s', (map) => {
  test('봇이 다른 모기들과 함께 시드 10개에서 모두 이긴다', () => {
    for (let seed = 1; seed <= 10; seed++) { const s = make(seed, { map }), b = new Bot(); while (!s.end) { s.step(b.input(s, C.dt)); s.events.length = 0; } expect(s.end, `시드 ${seed}`).toBe('eggs'); expect(s.t).toBeLessThan(C.round * 0.9); }
  });
  test('다른 모기는 물고, 쫓기고, 때로 죽으며, 표면을 뚫지 않는다', () => {
    const n: Record<string, number> = {}; let worst = 9, deepest = '';
    for (let seed = 1; seed <= 4; seed++) { const s = make(seed, { map }); wait(s, 150, () => {
      for (const e of s.events) if (e.type === 'kin') n[e.note] = (n[e.note] ?? 0) + 1;
      if (Math.round(s.t * 120) % 7 === 0) for (const k of s.flock.all) { const d = distance(k.pos); if (d < worst && !(k.host && s.night.moves(k.host.def.id, k.group))) { worst = d; deepest = `${k.mode} ${k.task} ${JSON.stringify(k.pos)}`; } }
    }); }
    console.log(map, JSON.stringify(n), worst.toFixed(2));
    expect(n.bite).toBeGreaterThan(14); expect(n.chased).toBeGreaterThan(2); expect(n.dead ?? 0).toBeGreaterThan(0); expect(n.dead).toBeLessThan(12); expect(n.raft).toBeGreaterThan(1); expect(worst, deepest).toBeGreaterThan(-0.1);
  });
  test('밤이 시작될 때 다른 모기는 내 눈앞에 떠 있다', () => {
    enter(MAPS[map]); const f = facing(MAPS[map].yaw, 0), all = make(1, { map, company: { wild: 5, daughters: 3, gravid: 1 } }).flock.all;
    let front = 0; for (const k of all) { const d = sub(k.pos, MAPS[map].spawn); expect(distance(k.pos), k.name).toBeGreaterThan(3); if (dot(d, f) > 0.75 * len(d)) front++; } expect(front).toBeGreaterThanOrEqual(all.length - 1);
  });
  test('수컷 무리는 트인 곳에 있고, 그 안을 날면 짝을 만난다', () => {
    enter(MAPS[map]); for (let i = 0; i < 14; i++) for (let t = 0; t < 40; t += 0.7) expect(distance(make(1, { map }).flock.male(i, t)), `${i} ${t}`).toBeGreaterThan(3);
    const s = make(1, { map, mated: false, calm: true }), b = new Bot(); let at = 0; s.blood = 80; expect(s.canLay).toBe(false);
    for (let i = 0; i < 120 * 40 && !s.mated; i++) s.step(b.input(s, C.dt)); at = s.t; expect(s.mated).toBe(true); expect(at).toBeLessThan(35); expect(s.canLay).toBe(true);
    const q = make(1, { map, mated: false, calm: true }); wait(q, 20); expect(q.mated).toBe(false);
  });
});
test('같은 시드는 같은 밤이다', () => {
  const run = () => { const s = make(6), b = new Bot(); for (let i = 0; i < 9000; i++) s.step(b.input(s, C.dt)); return [s.pos, s.blood, s.flock.all.map((k) => [k.pos, k.load, k.mode])]; }; expect(run()).toEqual(run());
});
test('상대가 다른 모기를 쫓는 동안에는 나를 때리지 않는다', () => {
  const s = make(2, { calm: true }), h = s.hosts[0]; let k; for (let i = 0; i < 120 * 200 && !(k = s.flock.all.find((q) => q.mode === 'sit' && q.host === h)); i++) { s.pos = v(220, 240, 180); s.vel = v(); s.step(idle()); } expect(k).toBeTruthy();
  expect(s.swat(h, k!)).toBeGreaterThan(0.5); expect(s.strikes[0].prey).toBe(k); expect(s.swat(h, k!)).toBe(0);
  h.itch = 1.2; h.coolIn = 1; s.step(idle()); expect(s.strikes.length).toBe(1);
  k!.dodge = 99; for (let i = 0; i < 200; i++) { s.pos = v(220, 240, 180); s.step(idle()); } expect(k!.mode).toBe('dead'); expect(s.end).toBeNull();
});
test('맞은 자리에 가까이 있으면 나도 맞는다', () => {
  const s = make(2, { calm: true }), h = s.hosts[0]; let k; for (let i = 0; i < 120 * 200 && !(k = s.flock.all.find((q) => q.mode === 'sit' && q.host === h)); i++) { s.pos = v(220, 240, 180); s.vel = v(); s.step(idle()); }
  s.swat(h, k!); for (let i = 0; i < 200 && !s.end; i++) { s.pos = { ...s.strikes[0]?.target ?? s.pos }; s.pos.y += 2; s.vel = v(); s.step(idle()); } expect(s.end).toBe('human'); expect(dist(s.pos, h.def.head)).toBeGreaterThan(0);
});
test('같은 상대를 함께 물면 더 빨리 가려워한다', () => {
  expect(C.crowd).toBeGreaterThan(0); const s = make(3); expect(s.flock.on(s.hosts[0])).toBe(0); s.flock.all[0].mode = 'sit'; s.flock.all[0].host = s.hosts[0]; expect(s.flock.on(s.hosts[0])).toBe(1);
});
