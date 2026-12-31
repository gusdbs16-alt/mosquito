import { expect, test } from 'vitest';
import { C, ZONES, ZoneId } from '../src/core/config';
import { HOSTS } from '../src/core/hosts';
import { FUR, PETS, PetBody, PetId, bodyFur, headFur, petRest } from '../src/core/pets';
import { Sim, idle } from '../src/core/sim';
import { atRest } from '../src/core/stage';
import { V3, add, mul, rng, v } from '../src/core/vec';
import { normal, distance } from '../src/core/world';
import { NEAR } from '../src/dev/bot';

const IDS = Object.keys(PETS) as PetId[];
const bodyOf = (id: PetId) => HOSTS.find((h) => h.id === id)!.groups[0].pet!;
/** 밖에서 쏜 선이 처음 닿는 표면의 점 */
export function surface(b: PetBody, n: number, lie: number, spot = petRest() as { at: V3; yaw: number }): V3[] {
  b.place({ ...petRest(spot), lie, rev: 7 + lie }); const { lo, hi } = b.box, r = rng(5), out: V3[] = [];
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, u = r() * 2 - 1, q = Math.sqrt(1 - u * u), dir = v(Math.cos(a) * q, u, Math.sin(a) * q); let p = add(v(lo.x + (hi.x - lo.x) * r(), lo.y + (hi.y - lo.y) * r(), lo.z + (hi.z - lo.z) * r()), dir, 70), d = 9;
    for (let k = 0; k < 60 && d > 0.05; k++) { d = b.sd(p); p = add(p, mul(dir, -Math.max(0.04, d * 0.9))); if (d > 120) break; } if (d <= 0.06 && p.y > 0) out.push(p);
  }
  return out;
}
/** 귀와 얼굴. 발, 배와 짧게 깎은 등은 전부터 넓었다 */
export const ENDS: ZoneId[] = ['petEar', 'petNose', 'petLid', 'petLip'];
const share = (id: PetId, lie: number) => { const b = bodyOf(id), ps = surface(b, 5000, lie), n = ps.filter((p) => ENDS.includes(b.zone(p))).length / ps.length; return n * 100; };
/** 무는 자리를 넓히기 전에 같은 방법으로 잰 값(%): [누웠을 때, 서 있을 때] */
const BEFORE: Record<PetId, [number, number]> = { many: [0.8, 0.8], jjabdam: [0.9, 0.7], milk: [0.8, 0.7], hoppang: [0.3, 0.5] };

test('귀와 얼굴의 무는 자리가 전보다 다섯 배 넘게 넓다', () => {
  atRest(() => { for (const id of IDS) { const now = [share(id, 1), share(id, 0)]; console.log(id, now.map((x) => x.toFixed(1)), '전', BEFORE[id]); bodyOf(id).place(petRest()); expect(now[0] + now[1], id).toBeGreaterThan((BEFORE[id][0] + BEFORE[id][1]) * 5); } });
});
test('피가 나는 자리는 보이는 털이 침보다 짧다', () => {
  atRest(() => { for (const id of IDS) { const b = bodyOf(id), d = PETS[id]; let n = 0;
    for (const p of surface(b, 3000, 0)) { const z = b.zone(p); if (ZONES[z].flow === 0 || z === 'petPad' || z === 'petNose') continue; const a = b.anchor(p), q = a.q, long = a.bone < 0 ? headFur(d, q[0], q[1], q[2], 0) * FUR.head(d.build) * d.scale : 0; expect(long, `${id} ${z}`).toBeLessThanOrEqual(C.snout * 1.2); n++; }
    expect(n).toBeGreaterThan(20); b.place(petRest()); } });
  expect(bodyFur(PETS.many, 0.13, 0.08, 0.3) * FUR.body('cat') * PETS.many.scale).toBeLessThan(C.snout); expect(bodyFur(PETS.many, 0, 0.7, -0.1) * FUR.body('cat') * PETS.many.scale).toBeGreaterThan(C.snout);
});
test('네 마리 모두 귀, 코, 입가, 눈꺼풀, 발에서 빤다', () => {
  const few: string[] = [], m = new Sim(1).map;
  for (const id of IDS) for (const z of ['petEar', 'petNose', 'petLip', 'petLid', 'petPaw', 'petPad', 'petBelly'] as ZoneId[]) {
    let sat = 0, fed = 0;
    // 침대나 바닥에 붙어 누워 있을 때 닿지 않으면 일어나 걸을 때 닿아야 한다
    for (const lie of [1, 0]) { if (sat > 3) break;
      const pts = atRest(() => { const b = bodyOf(id), was = b.state, out = surface(b, 9000, lie, { ...m.pets[id], at: { ...m.pets[id].at } }).filter((p) => b.zone(p) === z).slice(0, 40); b.place(was); return out; });
      for (const p of pts) {
        const s = new Sim(1, { calm: true }); Object.assign(s.night.stage.pets[id], { lie, rev: 50 + lie }); s.step(idle()); const n = normal(p), at = add(p, n, NEAR); if (distance(at) < 0.5) continue;
        s.pos = at; s.vel = v(); s.step({ ...idle(), act: true }); if (s.on?.host?.id !== id || s.on.zone !== z) continue; sat++;
        for (let i = 0; i < 120; i++) s.step({ ...idle(), act: true }); if (s.blood > 1) fed++; if (sat > 3) break;
      }
      if (lie && !sat) few.push(`${id}:${z}`);
    }
    expect(sat, `${id}:${z}`).toBeGreaterThan(2); expect(fed, `${id}:${z}`).toBe(sat);
  }
  console.log('누워 있을 때는 닿지 않는 자리', few.join(' '));
});
