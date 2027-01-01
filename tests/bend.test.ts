import { expect, test } from 'vitest';
import { Pose, REST, bend, bones, jointAngle, poseOf, swivel, wristAngle } from '../src/core/bend';
import { C, ZONES } from '../src/core/config';
import { HOSTS, LAID, Limb, sdGroup, zoneOf } from '../src/core/hosts';
import { MAPS } from '../src/core/maps';
import { angle, qinv, qmul } from '../src/core/quat';
import { Sim, Strike, idle } from '../src/core/sim';
import { enter } from '../src/core/stage';
import { V3, add, dist, len, mix, norm, rng, sub, toLocal, toWorld, v } from '../src/core/vec';
import { distance, normal } from '../src/core/world';
import { NEAR, spot } from '../src/dev/bot';

const human = HOSTS[0], limb = (id: string) => human.limbs.find((l) => l.id === id)!;
/** 사방에서 쏘아 내려앉을 수 있는 살갗의 점들 */
function skin(id: string, n: number, seed = 3): V3[] {
  const g = human.groups.find((q) => q.id === id)!, r = rng(seed), out: V3[] = [], { lo, hi } = g.box;
  for (let i = 0; i < 4000 && out.length < n; i++) {
    const a = r() * 6.28, up = 0.3 + r() * 0.7, s = Math.sqrt(1 - up * up), dir = v(Math.cos(a) * s, up, Math.sin(a) * s); let p = add(v(lo.x + (hi.x - lo.x) * r(), lo.y + (hi.y - lo.y) * r(), lo.z + (hi.z - lo.z) * r()), dir, 45), d = 9;
    for (let k = 0; k < 50 && d > 0.05 && d < 90; k++) { d = sdGroup(g, p); p = add(p, dir, -Math.max(0.04, d)); }
    if (d < 0.06 && ZONES[zoneOf(g, p)].flow > 0 && distance(add(p, normal(p), 1)) > 0.6) out.push(p);
  }
  return out;
}
/** 진짜 판에서 때리게 한다 */
const strike = (l: Limb, at: V3, air = false): Strike => { const s = new Sim(1, { calm: true }) as unknown as { launch: (...a: unknown[]) => void; strikes: Strike[]; hosts: unknown[] }; s.launch(s.hosts[0], l, air, at); return s.strikes[0]; };
const at = (s: Strike, t: number) => poseOf({ ...s, t });
/** 손바닥에서 손끝까지(발은 뒤꿈치) 노린 곳에 가장 가까운 거리 */
const miss = (s: Strike, p: Pose) => { const c = s.limb.chain!, b = bones(c, p); return Math.min(...(c.kind === 'hand' ? [6, 8, 11, 14].map((f) => add(add(c.p[2], c.f, f), c.u, -1.7 + 0.1 * (f - 6))) : [0, 4, 8, 12].map((f) => add(add(c.p[2], v(0, -5, 0)), c.f, f))).map((q) => dist(toWorld(LAID, bend(c, b, q)), s.target))); };
const cases = (n: number) => human.limbs.flatMap((l) => l.guards.filter((g) => !['hair', 'blanket', 'torso'].includes(g)).flatMap((g) => skin(g, n).map((p) => ({ name: `${l.id}→${g} ${p.x.toFixed(0)},${p.y.toFixed(0)},${p.z.toFixed(0)}`, s: strike(l, p), g }))));
const turn = (a: Pose, b: Pose) => Math.max(...a.q.map((q, i) => angle(qmul(q, qinv(b.q[i])))), len(sub(a.shift, b.shift)) / 10);
const all = cases(8), tip = (l: Limb, p: Pose) => { const c = l.chain!; return bend(c, bones(c, p), add(c.p[2], c.f, c.kind === 'hand' ? 10 : 12)); };
const joints = (l: Limb, p: Pose) => { const b = bones(l.chain!, p); return [add(l.chain!.p[0], p.shift), b.at[0], b.at[2]]; };

test('누운 자세에서 시작해 누운 자세로 돌아오고, 그 사이에 튀지 않는다', () => {
  let most = 0;
  for (const { name, s } of all) {
    expect(turn(at(s, 0), REST), name).toBeLessThan(0.01); expect(turn(at(s, s.warn + C.armBack), REST), name).toBeLessThan(0.01);
    let was = tip(s.limb, at(s, 0)); for (let t = 0; t < s.warn + C.armBack; t += 1 / 240) { const now = tip(s.limb, at(s, t)); most = Math.max(most, dist(now, was)); was = now; }
  }
  expect(most * 240).toBeLessThan(850); // 손은 아무리 빨라도 초속 8.5m를 넘지 않는다. 튀면 훨씬 크다
});
test('뼈의 길이가 변하지 않고, 사람이 굽힐 수 있는 만큼만 굽는다', () => {
  for (const { name, s } of all) for (let k = 0; k <= 12; k++) {
    const p = at(s, ((s.warn + C.armBack) * k) / 12), [S, E, W] = joints(s.limb, p), [a, b, c] = s.limb.chain!.p, turnOf = jointAngle(s.limb.chain!, p);
    expect(dist(S, E), name).toBeCloseTo(dist(a, b), 4); expect(dist(E, W), name).toBeCloseTo(dist(b, c), 4); expect(turnOf, name).toBeGreaterThan(C.fold - 0.02); expect(wristAngle(p), name).toBeLessThan(1.3);
  }
});
test('때리는 순간 손이 노린 곳에 있다', () => { for (const { name, s } of all) expect(miss(s, at(s, s.warn)), name).toBeLessThan(6); });
test('팔이 머리와 매트리스와 몸통을 깊이 뚫지 않는다', () => {
  for (const { name, s } of all.filter((q) => q.s.limb.end === 'hand')) for (const t of [s.warn - C.slam, s.warn]) {
    const [, E, W] = joints(s.limb, at(s, t)); for (const f of [0, 0.35, 0.7, 1]) { const p = mix(E, W, f), q = toWorld(LAID, p), r = 4 - 1.4 * f;
      expect(p.y - r, name).toBeGreaterThan(45.2 - 3); for (const g of human.groups) if (['head', 'torso'].includes(g.id)) expect(sdGroup(g, q) - r, `${name} ${g.id}`).toBeGreaterThan(-4.5); } }
});
test('네 맵에서 누운 방향이 달라도 같은 자세다', () => {
  const l = limb('armL'), p = toLocal(LAID, skin('armR', 1)[0]), first = at(strike(l, toWorld(LAID, p)), 0.6);
  for (const m of ['living', 'yard', 'camp'] as const) { const s = new Sim(1, { calm: true, map: m }), q = toWorld(LAID, p); const e = normal(q), n = norm(v(e.x, Math.max(e.y, 0.15), e.z)), k = { ...strike(l, q), n }; enter(MAPS[m]); expect(s.map.id).toBe(m); const o = swivel(l, q, n); expect(turn(at({ ...k, sw: o }, 0.6), first), m).toBeLessThan(0.05); }
  enter(MAPS.bedroom);
});
test('돌아오던 팔이 다시 때려도 튀지 않는다', () => {
  const s = new Sim(1, { calm: true }), h = s.hosts[0], l = limb('armL'), p = skin('armR', 1)[0]; s.reach(h, 'armL', p); const a = s.strikes[0]; a.t = a.warn + 0.8; const was = poseOf(a);
  s.reach(h, 'armL', add(p, v(3, 0, 0))); expect(s.strikes.filter((q) => q.limb === l).length).toBe(1); expect(turn(poseOf(s.strikes[0]), was)).toBeLessThan(0.01);
});
test('움직이는 팔에 앉은 모기는 떨어지고, 다른 팔의 모기는 그대로다', () => {
  for (const [id, off] of [['human:arm:armL', true], ['human:arm:armR', false]] as const) {
    const s = new Sim(1, { calm: true }), { p, n } = spot(id); s.pos = add(p, n, NEAR); s.vel = v(); s.step({ ...idle(), act: true }); expect(s.mode).toBe('sit');
    s.reach(s.hosts[0], 'armL', toWorld(LAID, v(-150, 90, -90))); expect(s.mode).toBe(off ? 'fly' : 'sit');
  }
});
test('깬 사람은 고개로 모기를 쫓고, 다시 자면 제자리로 돌아온다', () => {
  const s = new Sim(1, { calm: true }), h = s.hosts[0], a0 = s.night.stage.head.a; h.awake = 3; s.mood = () => {}; const go = (z: number) => { for (let i = 0; i < 240; i++) { s.pos = toWorld(LAID, v(-185, 110, z)); s.vel = v(); s.step(idle()); } return s.night.stage.head.a; };
  expect(go(-80)).toBeGreaterThan(0.6); expect(go(-190)).toBeLessThan(-0.6); h.awake = 0; expect(go(-190)).toBeCloseTo(a0, 3); expect(s.night.nod).toBe(false);
});
