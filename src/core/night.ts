// 밤에 일어나는 일. 시드로 순서를 정하고, 동물의 걸음과 사람의 뒤척임, 바람과 소리를 만든다
import { C, HostId } from './config';
import { HEAD, LAID, headTurn } from './hosts';
import { PETS, PetId, PetState } from './pets';
import type { Sim } from './sim';
import { Stage, restStage } from './stage';
import { V3, clamp, dist, dot, len, mix, mul, rng, sub, toLocal, v } from './vec';
import { MAP, underSky } from './world';

export type HappenId = 'snore' | 'turn' | 'phone' | 'gust' | 'storm' | 'car' | 'coil' | 'stroll' | 'dream' | 'chorus';
export interface Happening { id: HappenId; t: number; dur: number; pet?: PetId; step: number }
export const DURATION: Record<HappenId, number> = { snore: 13, turn: 4.5, phone: 7, gust: 5, storm: 24, car: 5.5, coil: 20, stroll: 60, dream: 7, chorus: 16 };
/** 천둥이 치는 때 */
export const THUNDER = [2.5, 9.5, 17];

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** 자동차 불빛이 닿는 곳. 창에서 들어와 맞은편 벽을 훑는다 */
export const carSpot = (t: number): V3 => { const { a, b } = MAP.car!; return mix(a, b, t / DURATION.car); };

export class Night {
  stage: Stage = restStage();
  now: Happening[] = [];
  private rand: () => number;
  private next: number = C.firstEvent;
  private bag: HappenId[] = [];
  private stop: Partial<Record<PetId, number>> = {};  // 다음에 걸을 길의 번호
  private leg: { id: PetId; i: number; hop: number; from: V3 } | null = null;

  constructor(seed: number, private calm = false) { this.rand = rng(seed * 7919 + 13); }

  get(id: HappenId) { return this.now.find((h) => h.id === id); }
  /** 이번 걸음에 이 몸이 움직이는가 */
  moves(id: HostId, group?: string): boolean { return id !== 'human' && this.looking.has(id) ? true : id === 'human' ? (group === 'head' || group === 'hair') && (!!this.get('turn') || this.nod) : this.now.some((h) => h.pet === id); }
  walking(id: HostId) { return this.now.some((h) => h.id === 'stroll' && h.pet === id); }

  /** 시험과 화면 확인에서 바로 일으킬 때도 쓴다 */
  begin(sim: Sim, id: HappenId, pet?: PetId): boolean {
    const free = (p: PetId) => !this.now.some((h) => h.pet === p) && sim.hosts.find((h) => h.def.id === p)!.awake <= 0;
    if (this.get(id) || (id === 'car' && !MAP.car) || (['snore', 'turn', 'phone'].includes(id) && (sim.hosts[0].awake > 0 || sim.strikes.some((s) => s.host === sim.hosts[0])))) return false;
    if (id === 'stroll' || id === 'dream') {
      const can = (id === 'stroll' ? (['many', 'milk', 'hoppang'] as PetId[]) : (['jjabdam', 'milk', 'hoppang'] as PetId[])).filter((p) => free(p) && (!pet || p === pet));
      if (!can.length) return false;
      pet = can[Math.floor(this.rand() * can.length)];
      const s = this.stage.pets[pet]; this.stage.pets[pet] = { ...s, at: { ...s.at }, rev: s.rev + 1 };
      if (id === 'stroll') this.leg = { id: pet, i: 0, hop: -1, from: { ...s.at } };
    } else pet = undefined;
    const h: Happening = { id, t: 0, dur: DURATION[id], pet, step: 0 };
    if (id === 'turn') this.turnFrom = this.stage.head.a;
    this.now.push(h); sim.events.push({ type: 'happen', h });
    return true;
  }
  private turnFrom = 0;
  private looking = new Set<PetId>();
  /** 깬 사람의 고개가 움직이는 중인가, 잠들면 돌아갈 자리 */
  nod = false; private home = 0;
  /** 깬 사람은 날아다니는 모기 쪽으로 고개를 돌린다 */
  private follow(sim: Sim, dt: number) {
    const up = sim.hosts[0].awake > 0; if (this.get('turn') || (!up && !this.nod)) { if (this.get('turn')) this.nod = false; return; }
    if (!this.nod) { this.home = this.stage.head.a; this.nod = true; }
    const seen = up && sim.mode === 'fly', p = toLocal(LAID, sim.pos), h = toLocal(LAID, HEAD.o), want = seen ? clamp(Math.atan2(p.z - h.z, Math.max(p.y - h.y, 1)), -C.headTurn, C.headTurn) : this.home, a = this.stage.head.a;
    if (!up && Math.abs(want - a) < 2e-3) { this.stage.head = { a: this.home }; this.nod = false; return; }
    this.stage.head = { a: a + clamp((want - a) * 5, -C.headSpeed, C.headSpeed) * dt };
  }
  /** 깨어 있는 동물은 날아다니는 모기를 눈으로 쫓는다 */
  private gaze(sim: Sim, dt: number) {
    for (const h of sim.hosts) {
      const id = h.def.id; if (id === 'human' || PETS[id].pose !== 'loaf') continue;
      const s = this.stage.pets[id], seen = h.awake > 0 && sim.mode === 'fly', want = seen ? h.def.groups[0].pet!.gaze(sim.pos) : [0, 0], k = 1 - Math.exp(-6 * dt);
      if (!seen && !s.look[0] && !s.look[1]) { this.looking.delete(id); continue; }
      const look = s.look.map((c, i) => { const n = c + (want[i] - c) * k; return !seen && Math.abs(n) < 1e-3 ? 0 : n; }) as [number, number];
      this.stage.pets[id] = { ...s, look, rev: s.rev + 1 }; this.looking.add(id);
    }
  }

  step(sim: Sim, dt: number) {
    if (!this.calm && sim.t >= this.next && sim.t < C.round - C.lastEvent) {
      if (!this.bag.length) { this.bag = [...MAP.events]; for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; } }
      const k = this.bag.findIndex((id) => this.begin(sim, id));
      if (k >= 0) { this.bag.splice(k, 1); this.next = sim.t + C.eventGap[0] + this.rand() * (C.eventGap[1] - C.eventGap[0]); } else this.next = sim.t + 2;
    }
    this.gaze(sim, dt); this.follow(sim, dt);
    for (const h of this.now) { h.t += dt; this.run(sim, h, dt); }
    if (this.now.some((h) => h.t >= h.dur)) this.now = this.now.filter((h) => h.t < h.dur);
  }

  private run(sim: Sim, h: Happening, dt: number) {
    const at = (t: number) => h.t >= t && h.t - dt < t, human = sim.hosts[0];
    if (h.id === 'turn') {
      const k = clamp(h.t / 1.8, 0, 1), to = this.turnFrom > 0 ? headTurn.away : headTurn.rest.a;
      this.stage.head = { a: this.turnFrom + (to - this.turnFrom) * k * k * (3 - 2 * k) };
      if (at(2)) sim.scratch(human);
    } else if (h.id === 'phone') {
      human.alert = Math.min(0.9, human.alert + 0.12 * dt);
      if (at(3.6)) sim.reach(human, 'armL', MAP.phone);
    } else if (h.id === 'storm') {
      THUNDER.forEach((t) => { if (at(t)) { sim.events.push({ type: 'thunder' }); for (const q of sim.hosts) if (q.awake <= 0) q.alert += C.thunder * (q.def.id === 'milk' || q.def.id === 'hoppang' ? 1 : 0.5); } });
    } else if (h.id === 'car') {
      if (sim.mode === 'fly' && this.lit(sim.pos)) for (const q of sim.hosts) if (q.def.id === 'many' && q.awake <= 0) q.alert += 0.8 * dt;
    } else if (h.id === 'dream') {
      const s = this.stage.pets[h.pet!]; s.dream = clamp(h.t / 1.5, 0, 1) * clamp((h.dur - h.t) / 0.8, 0, 1); s.phase += dt * 15; s.rev++;
      if (h.t + dt >= h.dur) { s.dream = 0; s.phase = 0; }
      if (at(2.2) && sim.on?.host?.id === h.pet) sim.toss();
    } else if (h.id === 'stroll') this.stroll(sim, h, dt);
  }

  private stroll(sim: Sim, h: Happening, dt: number) {
    const id = h.pet!, leg = this.leg!, s = this.stage.pets[id], n = this.stop[id] ?? 0, walk = MAP.walks[id]![n], S = PETS[id].scale, host = sim.hosts.find((q) => q.def.id === id)!;
    s.rev++;
    if (h.step < 2) { if (host.awake <= 0) host.swatIn = 1.4; host.awake = Math.max(host.awake, 2.5); }
    const face = (yaw: number) => { const e = wrap(yaw - s.yaw); s.yaw = wrap(s.yaw + clamp(e, -C.petTurn * dt, C.petTurn * dt)); return Math.abs(e); };
    if (h.step === 0) { s.lie = Math.max(0, s.lie - dt / 0.9); if (s.lie <= 0) h.step = 1; return; }
    if (h.step === 1) {
      const to = walk.path[leg.i], dx = to.x - s.at.x, dz = to.z - s.at.z, far = Math.hypot(dx, dz), last = leg.i === walk.path.length - 1;
      if (leg.hop < 0 && Math.abs(to.y - s.at.y) > 10) { // 몸을 돌린 다음 뛴다
        s.go = Math.max(0, s.go - dt * 5);
        if (face(Math.atan2(dx, dz)) < 0.12) { leg.hop = 0; leg.from = { ...s.at }; }
        return;
      }
      if (leg.hop >= 0) {
        leg.hop = Math.min(1, leg.hop + dt / 0.6); const u = leg.hop, f = leg.from;
        s.at = v(f.x + (to.x - f.x) * u, f.y + (to.y - f.y) * u + 26 * 4 * u * (1 - u) * 0.8, f.z + (to.z - f.z) * u); s.go = Math.sin(Math.PI * u) * 0.8; s.phase = 1.2 + u * 1.5;
        if (u >= 1) { leg.hop = -1; leg.i++; }
      } else {
        const off = face(Math.atan2(dx, dz)), v0 = C.petWalk * Math.max(0, Math.cos(Math.min(off, 1.57))) ** 2 * (last ? clamp(far / 14, 0.25, 1) : 1), d = Math.min(far, v0 * dt);
        if (far > 1e-6) { const f = off < 0.4 && far > 8 ? v(Math.sin(s.yaw), 0, Math.cos(s.yaw)) : v(dx / far, 0, dz / far); s.at = v(s.at.x + f.x * d, s.at.y + (to.y - s.at.y) * Math.min(1, dt * 3), s.at.z + f.z * d); }
        s.go += (clamp(v0 / C.petWalk + (off > 0.15 ? 0.35 : 0), 0, 1) - s.go) * Math.min(1, dt * 8); s.phase += ((Math.max(v0, off > 0.15 ? 14 : 0) * dt) / S) * 7.2;
        if (far < (last ? 0.8 : 7)) leg.i++;
      }
      if (leg.i >= walk.path.length) h.step = 2;
      return;
    }
    s.go = Math.max(0, s.go - dt * 4);
    const off = face(walk.yaw); if (off > 0.02) { s.phase += dt * 5; s.go = Math.max(s.go, 0.3); return; }
    s.lie = Math.min(1, s.lie + dt / 1.1);
    if (s.lie >= 1) { Object.assign(s, { yaw: walk.yaw, go: 0, phase: 0, at: { ...walk.path[walk.path.length - 1] } }); this.stop[id] = (n + 1) % MAP.walks[id]!.length; h.t = h.dur; }
    else h.dur = Math.max(h.dur, h.t + 1);
  }

  /** 소리가 묻히는 정도. 1이면 평소처럼 들린다 */
  hearing(id: HostId): number { return (id === 'human' && this.get('snore') ? 0.3 : 1) * (this.get('storm') ? 0.55 : 1) * (this.get('chorus') ? C.chorus : 1); }
  /** 창문으로 들이치는 바람 */
  gust(p: V3): V3 {
    const h = this.get('gust'); if (!h) return v();
    const { from, dir } = MAP.gust, r = sub(p, from), along = dot(r, dir), side = Math.hypot(r.x - dir.x * along, r.z - dir.z * along);
    const e = Math.sqrt(Math.sin(Math.PI * clamp(h.t / h.dur, 0, 1))), k = C.gustWind * e * clamp(1 - along / 560, 0, 1) * (1 - 0.6 * clamp(side / 220, 0, 1)), g = mul(dir, k), w = k * 0.35 * Math.sin(h.t * 2.6);
    return v(g.x + dir.z * w, k * 0.12 * Math.sin(h.t * 5), g.z - dir.x * w);
  }
  /** 빗방울이 내리누르는 속도. 지붕 아래에서는 0 */
  rain(p: V3): V3 {
    const h = this.get('storm'); if (!h || !underSky(p)) return v();
    const k = C.rainPush * clamp(h.t / 2, 0, 1) * clamp((h.dur - h.t) / 2, 0, 1); return v(k * 0.4 * Math.sin(h.t * 17), -k * (1 + 0.4 * Math.sin(h.t * 23)), k * 0.4 * Math.cos(h.t * 13));
  }
  /** 모기향 연기의 진하기 0~1 */
  haze(p: V3): number {
    const h = this.get('coil'); if (!h) return 0;
    const reach = C.hazeReach * clamp((h.t - 1) / 5, 0, 1); if (reach <= 0) return 0;
    return clamp((1 - dist(p, MAP.coil) / reach) * 3, 0, 1) * clamp((h.dur - h.t) / 2, 0, 1);
  }
  /** 자동차 불빛 안에 있는가 */
  lit(p: V3): boolean {
    const h = this.get('car'); if (!h) return false;
    const o = MAP.gust.from, d = sub(carSpot(h.t), o), r = sub(p, o), k = clamp(dot(r, d) / dot(d, d), 0, 1);
    return len(v(r.x - d.x * k, r.y - d.y * k, r.z - d.z * k)) < 38;
  }
}
export type { PetState };
