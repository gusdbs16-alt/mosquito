import { expect, test } from 'vitest';
import { ZONES } from '../src/core/config';
import { HOSTS, headTurn } from '../src/core/hosts';
import { MAPS } from '../src/core/maps';
import { HappenId, THUNDER } from '../src/core/night';
import { JOINTS, PETS, PetId, legBone, petRest } from '../src/core/pets';
import { sd } from '../src/core/sdf';
import { Sim, idle } from '../src/core/sim';
import { atRest } from '../src/core/stage';
import { add, dist, len, v } from '../src/core/vec';
import { distance } from '../src/core/world';
import { NEAR, spot } from '../src/dev/bot';

const { phone: PHONE, coil: COIL, solids: SOLIDS, walks: WALKS } = MAPS.bedroom;
const calm = (seed = 1) => new Sim(seed, { calm: true });
const FAR = v(-100, 257, 100);  // 천장 구석
const bodyOf = (id: PetId) => HOSTS.find((h) => h.id === id)!.groups[0].pet!;
const sitAt = (name: string) => { const s = calm(), q = spot(name); s.pos = add(q.p, q.n, NEAR); s.vel = v(); s.step({ ...idle(), act: true }); return s; };
const run = (s: Sim, sec: number, each?: () => void) => { for (let i = 0; i < sec * 120 && !s.end; i++) { s.step(idle()); each?.(); } };
const hide = () => { const s = calm(); s.pos = { ...FAR }; s.vel = v(); s.step({ ...idle(), act: true }); expect(s.mode).toBe('sit'); return s; };

test('네 발의 발바닥은 맨살이다', () => {
  expect(ZONES.petPad.flow).toBeGreaterThan(0);
  let seen = 0;
  atRest(() => { for (const id of Object.keys(PETS) as PetId[]) for (const lie of [1, 0]) {
    const b = bodyOf(id); b.place({ ...petRest(), lie, rev: 1 });
    for (let l = 0; l < 4; l++) for (const [x, z] of [[0, 0.02], [-0.03, 0.058], [0, 0.07], [0.03, 0.058]]) { // 화면의 분홍 젤리와 같은 자리
      const p = JOINTS[legBone(l, 2)].p, at = b.at({ bone: legBone(l, 2), q: [x, -0.004 - p[1], z] }); if (lie && b.sd(at) < -1) continue;  // 식빵을 구울 때 몸 밑에 접어 넣은 발
      expect(b.zone(at), `${id} ${lie} ${l}`).toBe('petPad'); seen++;
    }
    b.place(petRest());
  } });
  expect(seen).toBeGreaterThan(4 * 4 * 4);
});
test('발바닥에 앉아 빨 수 있다', () => { const s = sitAt('jjabdam:petPad'); expect(s.on?.zone).toBe('petPad'); for (let i = 0; i < 240; i++) s.step({ ...idle(), act: true }); expect(s.blood).toBeGreaterThan(3); });

test('한 밤에 여러 일이 일어나고 같은 시드는 같은 밤이다', () => {
  const night = (seed: number) => { const s = new Sim(seed), log: string[] = []; s.pos = { ...FAR }; s.vel = v(); s.step({ ...idle(), act: true }); run(s, 400, () => { for (const e of s.events) if (e.type === 'happen') log.push(`${s.t.toFixed(2)} ${e.h.id} ${e.h.pet ?? ''}`); s.events.length = 0; }); return { log, end: s.end }; };
  for (let seed = 1; seed <= 10; seed++) {
    const { log, end } = night(seed), kinds = new Set(log.map((l) => l.split(' ')[1]));
    expect(log.length, `시드 ${seed}`).toBeGreaterThan(12); expect(kinds.size, `시드 ${seed}`).toBeGreaterThan(7);
    expect(end).toBe('dawn');  // 천장에 숨으면 어떤 일에도 죽지 않는다
  }
  expect(night(4)).toEqual(night(4));
});

test('동물은 가구를 뚫지 않고 걸어가 눕고 돌아온다', () => {
  for (const id of ['many', 'milk', 'hoppang'] as PetId[]) {
    const s = hide(), b = bodyOf(id);
    for (const w of [...WALKS[id]!, WALKS[id]![0]]) {
      expect(s.night.begin(s, 'stroll', id)).toBe(true); let worst = 99, i = 0;
      run(s, 40, () => { if (!s.night.walking(id) || i++ % 6) return; for (const bone of [0, 1, 2, 3]) { const p = b.at({ bone, q: [0, 0, 0] }); for (const o of SOLIDS) worst = Math.min(worst, sd(o.s, p)); } });
      const st = s.night.stage.pets[id], end = w.path[w.path.length - 1];
      expect(s.night.walking(id)).toBe(false); expect(st.lie).toBe(1); expect(dist(st.at, end)).toBeLessThan(0.01); expect(st.yaw).toBeCloseTo(w.yaw, 5);
      expect(worst, id).toBeGreaterThan(5);
      s.hosts.forEach((h) => { h.awake = 0; h.alert = 0; });
    }
  }
});
test('등에 앉으면 함께 간다', () => {
  for (const [id, zone] of [['many', 'fur'], ['milk', 'knit'], ['hoppang', 'petBack']] as [PetId, string][]) {
    const s = sitAt(`${id}:${zone}`), from = { ...s.pos }; s.night.begin(s, 'stroll', id);
    run(s, 40, () => { expect(s.mode, `${id} ${s.t}`).toBe('sit'); expect(s.on?.host?.id).toBe(id); const d = distance(s.pos); expect(d).toBeGreaterThan(0); expect(d).toBeLessThan(0.7); });
    expect(dist(from, s.pos), id).toBeGreaterThan(80); expect(s.end).toBeNull();
  }
});
test('고개를 돌려도 얼굴 위의 모기는 표면에 있다', () => {
  const s = sitAt('human:face'); s.night.begin(s, 'turn');
  run(s, 3, () => { if (s.mode === 'sit') { expect(distance(s.pos)).toBeGreaterThan(0); expect(distance(s.pos)).toBeLessThan(0.7); } });
  expect(s.night.stage.head.a).toBeCloseTo(headTurn.away, 3);
});

test('코를 골거나 비가 오면 덜 깬다', () => {
  const after = (id?: HappenId) => { const s = calm(), h = s.hosts[0]; if (id) s.night.begin(s, id); for (let i = 0; i < 120; i++) { s.pos = v(h.def.head.x, h.def.head.y + 21, h.def.head.z); s.vel = v(); s.step(idle()); } return h.alert; };
  expect(after('snore')).toBeLessThan(after() * 0.6); expect(after('storm')).toBeLessThan(after() * 0.8);
});
test('천둥에 강아지가 놀란다', () => { const s = hide(); s.night.begin(s, 'storm'); run(s, THUNDER[0] + 0.1); expect(s.hosts[3].alert).toBeGreaterThan(0.25); });
test('전화를 짚는 손에 맞는다. 떨어져 있으면 산다', () => {
  const s = calm(); s.pos = v(PHONE.x, PHONE.y + 1.5, PHONE.z); s.vel = v(); s.step({ ...idle(), act: true }); s.night.begin(s, 'phone'); let warned = 0;
  run(s, 9, () => { if (!warned && s.strikes.length) warned = s.t; }); expect(s.end).toBe('human'); expect(s.t - warned).toBeGreaterThan(0.5);
  const q = hide(); q.night.begin(q, 'phone'); run(q, 9); expect(q.end).toBeNull();
});
test('뒤척이면 물린 자리를 긁는다', () => {
  const s = sitAt('human:arm:armL'); for (let i = 0; i < 120; i++) s.step({ ...idle(), act: true }); const at = { ...s.pos }; s.pos = { ...FAR }; s.mode = 'fly'; s.on = null;
  s.night.begin(s, 'turn'); let hit = 99; run(s, 4, () => { for (const k of s.strikes) hit = Math.min(hit, dist(k.target, at)); }); expect(hit).toBeLessThan(1);
});
test('돌풍은 날 때만 밀어낸다', () => {
  const s = calm(); s.pos = v(100, 200, -100); s.vel = v(); s.night.begin(s, 'gust'); const a = { ...s.pos }; run(s, 3); expect(a.x - s.pos.x).toBeGreaterThan(60);
  const q = hide(), b = { ...q.pos }; q.night.begin(q, 'gust'); run(q, 3); expect(dist(b, q.pos)).toBeLessThan(0.01);
});
test('자동차 불빛에 들어가면 매니가 깬다', () => {
  const woke = (inside: boolean) => { const s = calm(); s.night.begin(s, 'car'); let w = false; run(s, 5.4, () => { s.pos = inside ? v(150, 150, -70 - (s.night.get('car')?.t ?? 0) * 12) : v(-100, 230, 100); s.vel = v(); w ||= s.hosts[1].awake > 0; }); return w; };
  expect(woke(true)).toBe(true); expect(woke(false)).toBe(false);
});
test('모기향 연기 속에서는 느리다', () => {
  const speed = (coil: boolean, far = false) => { const s = calm(); if (coil) { s.night.begin(s, 'coil'); s.night.get('coil')!.t = 8; } for (let i = 0; i < 90; i++) { s.pos = far ? v(100, 200, 100) : v(COIL.x + 20, 90, COIL.z); s.step({ ...idle(), z: 1 }); } return len(s.vel); };
  expect(speed(true)).toBeLessThan(speed(false) * 0.7); expect(speed(true, true)).toBeCloseTo(speed(false, true), 5);
});
test('꿈꾸는 동물은 모기를 털어 낸다', () => { const s = sitAt('milk:knit'); s.night.begin(s, 'dream', 'milk'); run(s, 1.5); expect(s.mode).toBe('sit'); run(s, 1); expect(s.mode).toBe('fly'); expect(s.end).toBeNull(); });
