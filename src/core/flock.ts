// 같은 밤을 나는 다른 모기들. 암컷은 저마다 피를 빨다가 맞기도 하고, 수컷은 한곳에 떼 지어 짝을 기다린다
import { C, TEMPER, ZONES, ZoneId } from './config';
import { shakes } from './bend';
import { Group, Limb, sdGroup, zoneOf } from './hosts';
import type { HostState, Sim } from './sim';
import { Pin, pin, pinned } from './stage';
import { V3, add, dist, dot, facing, len, mul, rng, sub, v } from './vec';
import type { Welt } from './welts';
import { MAP, distance, normal, probe } from './world';

export type KinKind = 'wild' | 'daughter';
/** 화면과 소리가 모기 한 마리를 그릴 때 읽는 것. 내 모기(Sim)도 같은 꼴이다 */
export interface Bug { pos: V3; up: V3; mode: 'fly' | 'sit' | 'dead'; load: number; feeding: boolean }
export interface Kin extends Bug {
  name: string; kind: KinKind; vel: V3; yaw: number;
  /** 지금 하려는 일: 피 찾기, 알 낳기, 벽에서 쉬기 */
  task: 'blood' | 'water' | 'rest';
  host: HostState | null; group: string; zone: ZoneId | null; itch: number;
  goal: { p: V3; n: V3; pin: Pin | null } | null;
  pin: Pin | null; bold: number; full: number; t: number; lost: number; dodge: number; pause: number;
  /** 표면까지 남은 거리의 어림. 멀면 재지 않는다 */
  room: number;
  /** 지금 빨고 있는 자리의 자국 */
  welt: Welt | null;
}
export type KinNote = 'bite' | 'chased' | 'dead' | 'raft' | 'mated';
const NAMES = ['앵이', '왱이', '붕이', '윙이', '잉이', '웽이', '봉이', '엥이'];
const HUMAN = ['armL', 'armR', 'legL', 'legR', 'head'], PET: ZoneId[] = ['petEar', 'petEar', 'petNose', 'petLip', 'petPaw', 'petPad', 'petBelly', 'petBack'];
const HIGH = 172, NEAR = 1.1, MALES = 14;

export interface Company { wild: number; daughters: number; gravid: number }
export class Flock {
  all: Kin[] = [];
  /** 이 밤에 다른 암컷이 낳은 알 더미의 수 */
  rafts = 0;
  readonly males: number;
  private rand: () => number;
  private tick = 0;
  private met = 0;

  constructor(seed: number, o: Company | null) {
    this.rand = rng(seed * 31337 + 5); this.males = o ? MALES : 0; if (!o) return;
    const first = Math.floor(this.rand() * NAMES.length);
    for (let i = 0; i < o.wild + o.daughters; i++) {
      const daughter = i >= o.wild, pos = this.start(i);
      this.all.push({ name: NAMES[(first + i) % NAMES.length], kind: daughter ? 'daughter' : 'wild', pos, vel: v(), up: v(0, 1, 0), yaw: 0, mode: 'fly', load: 0, feeding: false, task: i < o.gravid ? 'water' : 'blood', host: null, group: '', zone: null, itch: 0, goal: null, pin: null,
        bold: 0.62 + this.rand() * 0.62, full: 0.45 + this.rand() * 0.4, t: 0, lost: 0, dodge: Infinity, pause: i * 5 + this.rand() * 6, room: 0, welt: null });
      if (i < o.gravid) this.all[i].load = 0.6;
    }
  }
  /** 밤이 시작되는 자리: 내 눈앞에 부채꼴로 떠 있다 */
  private start(i: number): V3 {
    const s = MAP.spawn, f = facing(MAP.yaw, 0), side = (i % 2 ? 1 : -1) * (9 + i * 5), at = (k: number) => v(s.x + (f.x * (42 + i * 13) - f.z * side) * k, s.y + (4 + (i % 3) * 6) * k, s.z + (f.z * (42 + i * 13) + f.x * side) * k);
    for (let k = 1; k > 0.1; k -= 0.15) if (distance(at(k)) > 4) return at(k); return v(s.x, s.y + 6 + i * 4, s.z);
  }
  /** i번째 수컷이 t초에 있는 곳. 서로 엇갈려 위아래로 춤춘다 */
  male(i: number, t: number): V3 {
    const a = i * 2.4, w = 1.1 + (i % 5) * 0.23, q = C.swarmR * (0.25 + 0.6 * ((i * 0.37) % 1)), c = MAP.swarm;
    return v(c.x + Math.sin(t * w + a) * q + Math.sin(t * 5.1 + a) * 1.6, c.y + Math.sin(t * w * 1.7 + a * 1.3) * C.swarmR * 0.6, c.z + Math.cos(t * w * 0.9 + a) * q + Math.cos(t * 4.3 + a) * 1.6);
  }
  /** 같은 상대를 물고 있는 다른 모기의 수 */
  on(h: HostState) { return this.all.filter((k) => k.mode === 'sit' && k.host === h).length; }

  step(sim: Sim, dt: number) {
    this.tick++;
    this.all.forEach((k, i) => { if (k.mode === 'dead') this.fall(k, dt); else if (k.mode === 'sit') this.sit(sim, k, dt); else this.fly(sim, k, dt, (this.tick + i) % 4 === 0); });
    if (this.males && !sim.mated && sim.mode === 'fly') {
      this.met = dist(sim.pos, MAP.swarm) < C.swarmR ? this.met + dt : Math.max(0, this.met - dt);
      if (this.met >= C.mateTime) { sim.mated = true; sim.events.push({ type: 'kin', note: 'mated' }); }
    }
  }
  /** 짝을 만나기까지 남은 정도 0~1 */
  get courting() { return this.met / C.mateTime; }

  private fall(k: Kin, dt: number) {
    const d = distance(k.pos); if (d <= 0.35) return;
    k.pos = add(k.pos, v(0, -1, 0), Math.min(110 * dt, d - 0.3)); const e = distance(k.pos); if (e < 0.3) k.pos = add(k.pos, normal(k.pos), 0.3 - e); // 둥근 몸에서는 거리가 어림이라 지나칠 수 있다
  }

  private leave(k: Kin) { k.mode = 'fly'; k.vel = add(mul(k.up, 95), v(0, 55, 0)); k.host = null; k.zone = null; k.pin = null; k.goal = null; k.feeding = false; k.itch = 0; k.dodge = Infinity; k.pause = 0.7; k.room = 0; k.lost = 0; k.t = 0; }

  private sit(sim: Sim, k: Kin, dt: number) {
    k.t += dt;
    if (k.pin && k.host && sim.night.moves(k.host.def.id, k.group)) { const q = pinned(k.pin); k.up = q.n; k.pos = add(q.p, q.n, C.sitHeight); if (distance(k.pos) < -0.5) { this.leave(k); return; } }
    if (k.task === 'water') { if (k.t > 9) { this.rafts++; k.load = 0; k.task = 'blood'; sim.events.push({ type: 'kin', note: 'raft', kin: k }); this.leave(k); } return; }
    if (k.task === 'rest' || !k.host || !k.zone) return;
    k.dodge -= dt; if (k.dodge <= 0) { this.leave(k); return; }
    const z = ZONES[k.zone]; k.feeding = k.t > C.settle && k.dodge === Infinity;
    if (!k.feeding) return;
    k.welt ??= sim.welts.open(k.host.def.id, k.host.def.groups.find((g) => g.id === k.group)!, k.pos, k.up, false); k.welt.dose += z.flow * dt;
    k.load = Math.min(1, k.load + (z.flow * dt) / C.maxBlood); k.itch += z.itch * (1 + C.itchRamp * k.t) * C.kinItch * (1 + C.crowd * (this.on(k.host) - 1)) * dt;
    if (k.load >= k.full) { k.task = 'rest'; this.leave(k); return; }
    if (k.itch >= Math.min(1, k.bold)) {
      if (k.bold < 1) { this.leave(k); return; } // 눈치 빠른 모기는 손이 오기 전에 뜬다
      const warn = sim.swat(k.host, k); if (!warn) return;
      k.dodge = this.rand() < C.kinDodge ? warn * (0.45 + this.rand() * 0.25) : 99; k.itch = 0;
      sim.events.push({ type: 'kin', note: 'chased', kin: k, host: k.host });
    }
  }

  private fly(sim: Sim, k: Kin, dt: number, think: boolean) {
    k.pos = add(k.pos, k.vel, dt); if (k.pause > 0) { k.pause -= dt; if (k.t === 0 && k.lost === 0) { const w = sim.t * 2 + k.bold * 30; k.vel = add(mul(k.vel, 1 - 2.2 * dt), v(Math.cos(w) * 26, Math.cos(w * 1.7) * 18, Math.sin(w * 0.8) * 26), dt); if (!k.goal && len(k.vel) > 3) k.yaw = Math.atan2(-k.vel.x, -k.vel.z); } }
    k.room -= len(k.vel) * dt;
    if (k.room < C.body) { let d = distance(k.pos); for (let i = 0; i < 6 && d < C.body; i++) { const n = normal(k.pos), into = dot(k.vel, n); k.pos = add(k.pos, n, C.body - d + 0.01); if (into < 0) k.vel = add(k.vel, n, -into); d = distance(k.pos); } k.room = d; }
    if (!think) return; const step = dt * 4;
    if (k.pause > 0) return;
    if (!k.goal) { k.goal = this.seek(sim, k); k.lost = 0; if (!k.goal) { k.vel = mul(k.vel, 0.9); return; } }
    k.lost += step; if (k.lost > 24) { k.goal = null; return; }
    let g = k.goal; if (g.pin && k.host) {
      if (k.host.awake > 0 || sim.night.walking(k.host.def.id)) { k.goal = null; k.host = null; return; }
      if (sim.night.moves(k.host.def.id, k.group)) g = k.goal = { ...g, ...pinned(g.pin) };
    }
    const at = add(g.p, g.n, NEAR), flat = Math.hypot(at.x - k.pos.x, at.z - k.pos.z), high = Math.min(HIGH, Math.max(at.y + 30, 150));
    if (dist(k.pos, at) < 1.6) { this.land(sim, k, g); return; }
    const wall = Math.abs(g.n.y) < 0.4 && !g.pin, to = !wall && flat > 3 ? (k.pos.y < high - 12 && flat > 25 ? v(k.pos.x, high, k.pos.z) : v(at.x, flat > 25 ? high : Math.min(high, at.y + flat * 1.6), at.z)) : at;
    const r = sub(to, k.pos), l = len(r) || 1, want = mul(r, (C.speed * 0.78 * (1 - C.loadSlow * k.load) * Math.min(1, l / 12 + 0.12)) / l), sway = flat > 12 ? 16 : 0;
    want.x += Math.sin(sim.t * 2.3 + k.bold * 40) * sway; want.z += Math.cos(sim.t * 1.9 + k.bold * 70) * sway; k.vel = add(k.vel, sub(want, k.vel), 1 - Math.exp(-5 * step));
    if (Math.hypot(k.vel.x, k.vel.z) > 6) k.yaw = Math.atan2(-k.vel.x, -k.vel.z);
  }

  private land(sim: Sim, k: Kin, g: { p: V3; n: V3; pin: Pin | null }) {
    k.pos = add(g.p, g.n, C.sitHeight); k.up = g.n; for (let i = 0; i < 4; i++) { const d = distance(k.pos); if (d > C.sitHeight - 0.05) break; k.pos = add(k.pos, normal(k.pos), C.sitHeight - d); } k.vel = v(); k.mode = 'sit'; k.t = 0; k.itch = 0; k.pin = g.pin; k.goal = null; k.welt = null;
    if (k.task === 'blood') sim.events.push({ type: 'kin', note: 'bite', kin: k, host: k.host! });
  }

  /** 앉을 자리를 찾는다. 한 번에 선 몇 개만 쏘고, 못 찾으면 다음에 다시 찾는다 */
  private seek(sim: Sim, k: Kin): Kin['goal'] {
    const r = this.rand;
    if (k.task === 'water') { const W = MAP.water, p = v(W.x - 6 + (r() - 0.5) * 9, W.y, W.z - 4 + (r() - 0.5) * 9), h = probe(add(p, v(0, 0.8, 0))); return h.look === 'water' ? { p, n: v(0, 1, 0), pin: null } : null; }
    if (k.task === 'rest') { // 배부른 모기는 어두운 벽에 앉아 쉰다
      const a = r() * 6.28, dir = v(Math.cos(a), (r() - 0.4) * 0.5, Math.sin(a)); let p = { ...k.pos }; for (let i = 0; i < 40; i++) { const d = distance(p); if (d < 0.05) break; p = add(p, dir, d); }
      const h = probe(p); return h.d < 0.1 && !h.host && h.look && !['air', 'water', 'frog', 'zapper', 'glass'].includes(h.look) && dist(p, k.pos) > 25 ? { p, n: normal(p), pin: null } : null;
    }
    const near = sim.hosts.filter((h) => h.awake <= 0 && !sim.night.walking(h.def.id)); if (!near.length) return null;
    const h = near[Math.floor(r() * near.length)], g: Group | undefined = h.def.id === 'human' ? h.def.groups.find((q) => q.id === HUMAN[Math.floor(r() * HUMAN.length)]) : h.def.groups[0]; if (!g) return null;
    const hints = g.pet?.hints(PET[Math.floor(r() * PET.length)]) ?? [], { lo, hi } = g.box;
    for (let i = 0; i < 3; i++) {
      const c = hints.length ? hints[Math.floor(r() * hints.length)] : null, q = (w: 'x' | 'y' | 'z') => (c ? c[w] + (r() - 0.5) * 5 : lo[w] + (hi[w] - lo[w]) * r()), a = r() * 6.283, up = 0.25 + r() * 0.75, s = Math.sqrt(1 - up * up), dir = v(Math.cos(a) * s, up, Math.sin(a) * s);
      let p = add(v(q('x'), q('y'), q('z')), dir, 40), d = 9; for (let n = 0; n < 30 && d > 0.05 && d < 70; n++) { d = sdGroup(g, p); p = add(p, dir, -Math.max(0.04, d)); }
      if (d > 0.06) continue; const zone = zoneOf(g, p); if (ZONES[zone].flow === 0) continue;
      const n = normal(p), at = add(p, n, NEAR); if (distance(at) < 0.5) continue;
      let clear = true; for (let y = at.y; y < 140 && clear; ) { const e = distance(v(at.x, y, at.z)); clear = e > 0.6; y += Math.max(1, e * 0.9); } if (!clear) continue;
      k.host = h; k.group = g.id; k.zone = zone; return { p, n, pin: pin(g, p, n) };
    }
    return null;
  }

  /** 움직이는 팔다리에 앉아 있던 모기는 날아오른다 */
  shake(h: HostState, l: Limb) { for (const k of this.all) if (k.mode === 'sit' && k.host === h && shakes(l, k.group, k.pos)) this.leave(k); }
  /** 손바닥이 닿은 모기는 죽는다 */
  slap(sim: Sim, h: HostState, at: V3) {
    for (const k of this.all) if (k.mode !== 'dead' && dist(k.pos, at) < TEMPER[h.def.id].hitR * 0.9) { k.mode = 'dead'; k.feeding = false; k.up = v(0, -1, 0); sim.events.push({ type: 'kin', note: 'dead', kin: k, host: h }); }
  }
}
