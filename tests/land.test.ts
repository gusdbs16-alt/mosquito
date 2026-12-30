import { expect, test } from 'vitest';
import { Sim, idle } from '../src/core/sim';
import { add, v } from '../src/core/vec';
import { SPOTS as NAMES, Spot, NEAR, spot } from '../src/dev/bot';
import { distance } from '../src/core/world';

const calm = (seed = 1) => new Sim(seed, { calm: true });
const SPOTS: Record<string, Spot> = Object.fromEntries([...NAMES, 'water'].map((n) => [n, spot(n)]));
const at = (x: number, y: number, z: number) => { const s = calm(); s.pos = v(x, y, z); s.vel = v(); return s; };
test('6cm 밖에서는 앉지 못한다', () => {
  const { p: g } = SPOTS['human:arm:armL'];
  const far = at(g.x, g.y + 9, g.z); far.step({ ...idle(), act: true }); expect(far.mode).toBe('fly');
  const near = at(g.x, g.y + 4, g.z); near.step({ ...idle(), act: true }); expect(near.mode).toBe('sit');
});
test('앉은 자리와 걸은 자리는 표면 위', () => {
  for (const id of Object.keys(SPOTS)) {
    const { p, n } = SPOTS[id], g = add(p, n, NEAR), s = at(g.x, g.y, g.z);
    s.step({ ...idle(), act: true });
    expect(s.mode, id).toBe('sit');
    for (let i = 0; i < 360; i++) {
      s.step({ ...idle(), z: 1, yaw: i / 60 });
      const d = distance(s.pos);
      expect(d, id).toBeGreaterThan(0); expect(d, id).toBeLessThan(0.5);
    }
  }
});
test('벽과 천장에도 앉는다', () => {
  const w = at(0, 150, 197); w.step({ ...idle(), act: true }); expect(w.up.z).toBeCloseTo(-1, 1);
  const c = at(0, 257, 0); c.step({ ...idle(), act: true }); expect(c.up.y).toBeCloseTo(-1, 1);
});
