import { describe, expect, test } from 'vitest';
import { C } from '../src/core/config';
import { HOSTS } from '../src/core/hosts';
import { Sim, idle } from '../src/core/sim';
import { pinned } from '../src/core/stage';
import { add, dist, v } from '../src/core/vec';
import { coreOf, heightAt } from '../src/core/welts';
import { distance } from '../src/core/world';
import { NEAR, spot } from '../src/dev/bot';

const wait = (s: Sim, sec: number, act = false, jump = false) => { for (let i = 0; i < sec * 120 && !s.end; i++) s.step({ ...idle(), act, jump }); };
const sit = (s: Sim, name: string) => { const q = spot(name); s.mode = 'fly'; s.on = null; s.pos = add(q.p, q.n, NEAR); s.vel = v(); s.step(idle()); s.step({ ...idle(), act: true }); expect(s.mode).toBe('sit'); };
const bite = (name: string, sec: number) => { const s = new Sim(1, { calm: true }); sit(s, name); wait(s, sec, true); return s; };

describe('물린 자국', () => {
  test('사람과 네 마리 모두 문 자리의 표면에 자국이 생긴다', () => {
    for (const n of ['human:arm:armL', 'human:calf:legL', 'many:petEar', 'jjabdam:petBelly', 'milk:petNose', 'hoppang:petBack']) {
      const s = bite(n, 2), w = s.welts.all; expect(w.length, n).toBe(1); expect(w[0].host).toBe(n.split(':')[0]); expect(w[0].mine).toBe(true); expect(Math.abs(distance(pinned(w[0].pin).p)), n).toBeLessThan(0.1);
    }
  });
  test('앉기만 하면 생기지 않는다', () => { const s = new Sim(1, { calm: true }); sit(s, 'human:arm:armL'); wait(s, 3); expect(s.welts.all.length).toBe(0); });
  test('떠난 뒤에도 더 붓고 밤새 남는다', () => {
    const s = bite('human:arm:armL', 3), w = s.welts.all[0], then = w.size; s.step({ ...idle(), jump: true }); expect(s.mode).toBe('fly'); const at = v(200, 200, 150);
    for (let i = 0; i < 120 * 60; i++) { s.pos = { ...at }; s.vel = v(); s.step(idle()); } expect(w.size).toBeGreaterThan(then * 1.3); expect(s.welts.all).toContain(w);
  });
  test('많이 빨릴수록 크고, 같은 곳을 또 물면 새로 생기지 않고 커진다', () => {
    const end = (sec: number) => { const s = bite('human:arm:armL', sec); s.hosts.forEach((h) => { h.itch = 0; }); s.step({ ...idle(), jump: true }); for (let i = 0; i < 3600; i++) { s.pos = v(200, 200, 150); s.vel = v(); s.step(idle()); } return s; };
    const a = end(1.2), b = end(4); expect(b.welts.all[0].size).toBeGreaterThan(a.welts.all[0].size + 0.15);
    const was = a.welts.all[0].dose; sit(a, 'human:arm:armL'); wait(a, 1.5, true); expect(a.welts.all.length).toBe(1); expect(a.welts.all[0].dose).toBeGreaterThan(was);
  });
  test('걷는 동물의 자국은 몸에 붙어 간다', () => {
    const s = bite('many:petEar', 2), w = s.welts.all[0], from = pinned(w.pin).p; s.step({ ...idle(), jump: true }); s.night.begin(s, 'stroll', 'many'); let far = 0, off = 0;
    for (let i = 0; i < 120 * 8; i++) { s.pos = v(200, 200, 150); s.vel = v(); s.step(idle()); const p = pinned(w.pin).p; far = Math.max(far, dist(p, from)); off = Math.max(off, distance(p)); } expect(far).toBeGreaterThan(20); expect(off).toBeLessThan(1);
  });
  test('다른 모기가 문 자리에도 생기고, 수가 넘치면 내가 문 자국을 남긴다', () => {
    const s = new Sim(2, { company: { wild: 4, daughters: 0, gravid: 0 } }); for (let i = 0; i < 120 * 90 && !s.end; i++) { s.pos = v(200, 200, 150); s.vel = v(); s.step(idle()); } expect(s.welts.all.filter((w) => !w.mine).length).toBeGreaterThan(3);
    const g = HOSTS[0].groups.find((q) => q.id === 'armL')!, q = spot('human:arm:armL'), mine = s.welts.open('human', g, add(q.p, q.n, C.sitHeight), q.n, true); for (let i = 0; i < 40; i++) s.welts.open('human', g, v(i * 5, 300, 0), v(0, 1, 0), false); expect(s.welts.all.length).toBe(C.welts); expect(s.welts.all).toContain(mine);
  });
  test('가운데가 가장 높고 가장자리는 평평하다', () => { expect(heightAt(1, 0)).toBeCloseTo(C.weltH); expect(heightAt(1, coreOf(1))).toBe(0); expect(heightAt(0.5, 0)).toBeLessThan(heightAt(1, 0)); });
});
