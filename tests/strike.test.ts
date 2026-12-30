import { expect, test } from 'vitest';
import { Sim, idle } from '../src/core/sim';
import { add, v } from '../src/core/vec';
import { SPOTS as spots, NEAR, spot } from '../src/dev/bot';

const calm = (seed = 1) => new Sim(seed, { calm: true });
const provoke = (id: string, blood = 0) => {
  const s = calm(3), { p, n } = spot(id); s.pos = add(p, n, NEAR); s.vel = v(); s.blood = blood;
  s.step({ ...idle(), act: true });
  s.hosts.forEach((h) => { h.itch = 1.01; h.coolIn = 1; });
  s.step(idle());
  expect(s.strikes.length, id).toBe(1);
  return s;
};
test('가만히 있으면 죽고, 예고는 0.5초 이상', () => {
  for (const id of spots) {
    const s = provoke(id); expect(s.strikes[0].warn, id).toBeGreaterThan(0.5);
    for (let i = 0; i < 300; i++) s.step(idle());
    expect(s.end, id).toBe(id.split(':')[0]);
  }
});
test('예고 뒤 0.35초에 날아오르면 배가 불러도 산다', () => {
  for (const id of spots) for (const blood of [0, 95]) {
    const s = provoke(id, blood);
    for (let i = 0; i < 240; i++) s.step({ ...idle(), jump: i === 42, y: i > 42 ? 1 : 0 });
    expect(s.end, `${id} ${blood}`).toBeNull();
  }
});
test('머리 근처를 맴돌면 깨고, 숨으면 다시 잔다', () => {
  for (const k of [0, 1, 2, 3, 4]) {
    const s = calm(), h = s.hosts[k]; let woke = false;
    for (let i = 0; i < 120 * 20 && !woke; i++) { s.pos = v(h.def.head.x, h.def.head.y + 21, h.def.head.z); s.vel = v(); s.step(idle()); woke = h.awake > 0; }
    expect(woke).toBe(true);
    s.pos = v(220, 200, 150); s.vel = v();
    for (let i = 0; i < 120 * 20; i++) s.step(idle());
    expect(h.awake).toBe(0); expect(s.end).toBeNull();
  }
});
test('깬 사람 곁에서 가만히 떠 있으면 맞는다', () => {
  const s = calm(), h = s.hosts[0]; h.alert = 1.1;
  s.pos = v(-150, 90, -110); s.vel = v();
  for (let i = 0; i < 120 * 8 && !s.end; i++) { if (s.strikes.length === 0) s.pos = v(-150, 90, -110); s.vel = v(); s.step(idle()); }
  expect(s.end).toBe('human');
});
