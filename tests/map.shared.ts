import { describe, expect, test } from 'vitest';
import { C } from '../src/core/config';
import { HOSTS } from '../src/core/hosts';
import { MAPS, MapId } from '../src/core/maps';
import type { PetId } from '../src/core/pets';
import { sd } from '../src/core/sdf';
import { Sim, idle } from '../src/core/sim';
import { enter } from '../src/core/stage';
import { add, dist, rng, v } from '../src/core/vec';
import { distance } from '../src/core/world';
import { Bot, NEAR, SPOTS, spot } from '../src/dev/bot';

const make = (map: MapId, seed = 1) => new Sim(seed, { calm: true, map });
const bodyOf = (id: PetId) => HOSTS.find((h) => h.id === id)!.groups[0].pet!;
const run = (s: Sim, sec: number, each?: () => void) => { for (let i = 0; i < sec * 120 && !s.end; i++) { s.step(idle()); each?.(); } };

/** 맵마다 똑같이 거치는 시험. 맵별 파일(map-*.test.ts)로 나눠 동시에 돌린다 */
export const mapTests = (map: MapId) => describe(map, () => {
  test('봇이 시드 10개에서 모두 이긴다', () => {
    const times: number[] = [];
    for (let seed = 1; seed <= 10; seed++) {
      const s = new Sim(seed, { map }), b = new Bot(); while (!s.end) s.step(b.input(s, C.dt));
      expect(s.end, `시드 ${seed}`).toBe('eggs'); expect(s.t).toBeLessThan(C.round * 0.9); expect(s.tasted).toBeGreaterThanOrEqual(3); times.push(s.t);
    }
    console.log(`${map}: ${Math.min(...times).toFixed(0)}~${Math.max(...times).toFixed(0)}초`);
  });
  test('맨살 자리마다 앉을 수 있다', () => {
    enter(MAPS[map]);
    for (const n of SPOTS) { const q = spot(n), s = make(map); s.pos = add(q.p, q.n, NEAR); s.vel = v(); s.step({ ...idle(), act: true }); expect([s.on?.host?.id, s.on?.zone], n).toEqual(n.split(':').slice(0, 2)); }
  });
  test('아무렇게나 날아도 뚫지 않고 밖으로 나가지 않는다', () => {
    let worst = Infinity; const { size } = MAPS[map];
    for (let seed = 1; seed <= 6; seed++) {
      const s = new Sim(seed, { map }), r = rng(seed * 77), inp = idle();
      for (let i = 0; i < 120 * 60 && !s.end; i++) {
        if (i % 50 === 0) { inp.yaw = r() * 6.28; inp.pitch = r() * 2.6 - 1.5; inp.z = 1; inp.x = r() * 2 - 1; inp.y = r() * 2 - 1.2; inp.boost = r() < 0.6; }
        s.step(inp); worst = Math.min(worst, distance(s.pos), size.x - Math.abs(s.pos.x), size.z - Math.abs(s.pos.z));
      }
    }
    expect(worst).toBeGreaterThan(0);
  });
  test('동물은 가구를 뚫지 않고 걸어가 눕고 돌아온다', () => {
    const M = MAPS[map];
    for (const id of ['many', 'milk', 'hoppang'] as PetId[]) {
      const s = make(map), b = bodyOf(id); s.pos = v(0, 200, 0);
      const home = M.walks[id]![1].path.at(-1)!; expect(dist(home, M.pets[id].at)).toBe(0); // 두 번째 길은 처음 자리로 돌아온다
      for (const w of [...M.walks[id]!, M.walks[id]![0]]) {
        expect(s.night.begin(s, 'stroll', id)).toBe(true); let worst = 99, i = 0, where = '';
        run(s, 40, () => { s.pos = v(0, 200, 0); s.vel = v(); if (!s.night.walking(id) || i++ % 6) return; for (const bone of [0, 1, 2, 3]) { const p = b.at({ bone, q: [0, 0, 0] }); for (const o of M.solids) { const d = sd(o.s, p); if (d < worst) { worst = d; where = `${o.look} ${JSON.stringify(p)}`; } } } });
        expect(s.night.walking(id)).toBe(false); expect(dist(s.night.stage.pets[id].at, w.path.at(-1)!)).toBeLessThan(0.01); expect(worst, `${id}: ${where}`).toBeGreaterThan(5);
        s.hosts.forEach((h) => { h.awake = 0; h.alert = 0; });
      }
    }
  });
  test('전화를 짚는 손은 맵이 정한 자리로 온다', () => {
    const s = make(map); s.pos = v(0, 200, 0); s.night.begin(s, 'phone'); let near = 99;
    run(s, 6, () => { s.pos = v(0, 200, 0); for (const k of s.strikes) near = Math.min(near, dist(k.target, MAPS[map].phone)); }); expect(near).toBeLessThan(2);
    enter(MAPS[map]); const arm = HOSTS[0].limbs.find((l) => l.id === 'armL')!; expect(dist(arm.from, MAPS[map].phone)).toBeLessThan(76);
  });
  test('그 맵의 일이 모두 일어나고 숨어 있으면 살아남는다', () => {
    const seen = new Set<string>(), s = new Sim(3, { map }); s.pos = { ...MAPS[map].spawn }; const at = { ...s.pos };
    for (let i = 0; i < 120 * 299 && !s.end; i++) { s.pos = { ...at }; s.vel = v(); s.step(idle()); for (const e of s.events) if (e.type === 'happen') seen.add(e.h.id); s.events.length = 0; }
    expect([...seen].sort()).toEqual([...MAPS[map].events].sort());
  });
});
