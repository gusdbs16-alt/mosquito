import { C, HostId, TEMPER, ZONES, ZoneId } from './config';
import { HOSTS, HostDef, LAID, Limb } from './hosts';
import { Pose, poseOf, shakes, swivel } from './bend';
import { Company, Flock, Kin, KinNote } from './flock';
import type { Brood } from './life';
import { V3, add, clamp, dist, dot, facing, len, mul, norm, rng, sub, toWorld, v } from './vec';
import { GameMap, MAPS, MapId } from './maps';
import { Happening, Night } from './night';
import { Pin, enter, pin, pinned, setStage } from './stage';
import { Trap, TrapNote } from './traps';
import { Welt, Welts } from './welts';
import { Hit, distance, normal, probe, windAt } from './world';

export interface Input {
  x: number; z: number; y: number;   // 오른쪽, 앞, 위 (-1~1)
  yaw: number; pitch: number;
  boost: boolean; act: boolean;      // act: 앉기, 빨기, 알 낳기
  jump: boolean;                     // 앉아 있을 때 날아오르기
}
export const idle = (): Input => ({ x: 0, z: 0, y: 0, yaw: Math.PI / 2, pitch: 0, boost: false, act: false, jump: false });

export interface Strike { host: HostState; limb: Limb; target: V3; t: number; warn: number; air: boolean; done: boolean; /** 맞는 표면의 바깥 방향, 팔꿈치를 내는 쪽, 시작하는 자세 */ n: V3; sw: number; from?: Pose; /** 내가 아니라 다른 모기를 노린다 */ prey?: Kin }
export interface HostState { def: HostDef; itch: number; alert: number; awake: number; left: number; taken: number; coolIn: number; swatIn: number; /** 전에 물려서 조심하는 정도 0~2 */ wary: number }
/** calm: 밤에 아무 일도 일어나지 않는다 (규칙 하나씩 시험할 때). 나머지는 생애(life.ts)가 정한다 */
export interface SimOptions { calm?: boolean; map?: MapId; company?: Company; mated?: boolean; blood?: number; afloat?: boolean; brood?: Brood; wary?: Partial<Record<HostId, number>> }
export type Event =
  | { type: 'land'; hit: Hit } | { type: 'takeoff' } | { type: 'warn'; strike: Strike } | { type: 'slap'; strike: Strike; near: boolean }
  | { type: 'wake' | 'sleep' | 'drained'; host: HostState } | { type: 'full' } | { type: 'end'; won: boolean }
  | { type: 'happen'; h: Happening } | { type: 'thunder' } | { type: 'toss'; host: HostDef } | { type: 'trap'; note: TrapNote }
  | { type: 'kin'; note: KinNote; kin?: Kin; host?: HostState };
export type End = 'eggs' | HostId | 'dawn' | 'spider' | 'frog' | 'zap';

export class Sim {
  t = 0;
  pos: V3;
  vel: V3;
  mode: 'fly' | 'sit' = 'fly';
  up = v(0, 1, 0);
  on: Hit | null = null;
  sitT = 0;
  suck = 0;             // 이번에 쉬지 않고 빤 시간
  feeding = false;
  blood = 0;
  stamina = 1;
  laying = 0;
  eggs = 0;
  end: End | null = null;
  hosts: HostState[];
  /** 짝짓기를 했는가. 평생 한 번이면 된다 */
  mated: boolean;
  /** 짝을 찾는 밤은 해 질 무렵에 시작한다 */
  readonly dusk: boolean;
  strikes: Strike[] = [];
  events: Event[] = [];
  private rand: () => number;
  private actHeld = false;

  readonly map: GameMap;
  readonly night: Night;
  readonly trap: Trap;
  readonly flock: Flock;
  readonly brood: Brood;
  /** 물린 자국. 규칙에는 쓰이지 않고 화면이 그린다 */
  readonly welts = new Welts();
  private welt: Welt | null = null;
  /** 사람이 마지막으로 물린 자리 */
  private bite: Pin | null = null;

  constructor(seed = 1, o: SimOptions = {}) {
    this.map = MAPS[o.map ?? 'bedroom']; enter(this.map); this.rand = rng(seed); this.night = new Night(seed, o.calm); this.trap = new Trap(this.map.trap);
    this.hosts = HOSTS.map((def) => ({ def, itch: 0, alert: 0, awake: 0, left: TEMPER[def.id].supply, taken: 0, coolIn: 0, swatIn: 0, wary: o.wary?.[def.id] ?? 0 }));
    this.flock = new Flock(seed, o.company ?? null); this.brood = o.brood ?? { rafts: 0, larvae: 0, pupae: 0, grow: 0, adults: 0 }; this.mated = o.mated ?? true; this.dusk = !this.mated; this.blood = o.blood ?? 0;
    this.pos = { ...this.map.spawn }; this.vel = mul(facing(this.map.yaw, 0), 40);
    if (o.afloat) { const w = this.map.water; this.pos = v(w.x - 7, w.y + 1, w.z - 6); this.land(probe(this.pos)); this.events.length = 0; }
  }

  get load() { return this.blood / C.maxBlood; }
  get topSpeed() { return C.speed * (1 - C.loadSlow * this.load); }
  /** 물어 본 상대의 수 */
  get tasted() { return this.hosts.filter((h) => h.taken >= C.tasted).length; }
  get canLay() { return this.mated && this.blood >= C.eggBlood; }

  step(inp: Input, dt = C.dt) {
    if (this.end) return;
    enter(this.map);
    this.t += dt;
    // 몸이 움직이면 앉은 모기도 함께 움직인다
    setStage(this.night.stage);
    const on = this.mode === 'sit' ? this.on : null, hold = on?.host && this.night.moves(on.host.id, on.group) ? pin(on.host.groups.find((g) => g.id === on.group)!, this.pos, this.up) : null;
    this.night.step(this, dt);
    setStage(this.night.stage);
    if (hold && this.mode === 'sit') this.ride(hold);
    this.flock.step(this, dt); this.welts.step(dt);
    this.trap.step(this, inp, dt);
    if (this.end) return;
    if (this.trap.stuck) this.feeding = false; else if (this.mode === 'fly') this.fly(inp, dt); else this.sit(inp, dt);
    for (const h of this.hosts) this.mood(h, inp, dt);
    this.strike(dt);
    this.actHeld = inp.act;
    if (!this.end && this.t >= C.round) this.finish('dawn');
  }

  private fly(inp: Input, dt: number) {
    const f = facing(inp.yaw, inp.pitch), r = v(Math.cos(inp.yaw), 0, -Math.sin(inp.yaw));
    let want = add(add(mul(f, inp.z), r, inp.x), v(0, 1, 0), inp.y);
    const l = len(want);
    if (l > 1) want = mul(want, 1 / l);
    const boost = inp.boost && this.stamina > 0 && l > 0.1;
    this.stamina = clamp(this.stamina + (boost ? -C.staminaUse : C.staminaRest) * dt, 0, 1);
    want = add(mul(want, this.topSpeed * (boost ? C.boost : 1) * (1 - C.hazeSlow * this.night.haze(this.pos))), add(add(windAt(this.pos, this.t), this.night.gust(this.pos)), add(this.night.rain(this.pos), this.trap.pull(this.pos))));
    this.vel = add(this.vel, sub(want, this.vel), 1 - Math.exp(-C.response * dt));
    this.move(dt);
    if (inp.act && !this.actHeld) {
      const hit = probe(this.pos);
      if (hit.d <= C.landReach && hit.look !== 'air') this.land(hit);
    }
  }

  /** 움직이고 표면에서 밀어낸다. 좁은 구석에서 밀어내기가 안 풀리면 직전 위치로 돌아간다 */
  private move(dt: number) {
    const from = this.pos;
    this.pos = add(this.pos, this.vel, dt);
    let d = distance(this.pos);
    for (let i = 0; i < 4 && d < C.body; i++) {
      const n = normal(this.pos);
      this.pos = add(this.pos, n, C.body - d);
      const into = dot(this.vel, n);
      if (into < 0) this.vel = add(this.vel, n, -into);
      d = distance(this.pos);
    }
    if (d < C.body * 0.5 && distance(from) > d) { this.pos = from; this.vel = mul(this.vel, 0.5); }
    if ((this.night.now.length || this.night.nod) && distance(this.pos) < C.body * 0.3) this.escape();
  }
  /** 움직이는 몸과 가구 사이에 끼면 빠져나온다 */
  private escape() {
    for (let i = 0; i < 40; i++) { const d = distance(this.pos); if (d >= C.body) return; this.pos = add(this.pos, normal(this.pos), Math.max(0.1, C.body - d)); }
    for (let i = 0; i < 400 && distance(this.pos) < C.body; i++) this.pos = add(this.pos, v(0, 1, 0), 0.5);
  }
  /** 움직이는 몸에 앉은 채 따라간다. 바닥이나 베개에 눌리면 떨어져 나온다 */
  private ride(hold: Pin) {
    this.pos = pinned(hold).p;
    if (distance(this.pos) < 0.05) { this.toss(); return; }
    this.stick();
    if (distance(this.pos) < 0.05) { this.toss(); return; }
    this.on = probe(this.pos);
  }
  /** 몸을 털어 모기를 날려 보낸다 */
  toss() {
    if (this.mode !== 'sit') return;
    const host = this.on?.host; this.escape();
    this.mode = 'fly'; this.vel = add(mul(this.up, 90), v(0, 60, 0)); this.on = null; this.feeding = false; this.suck = 0; this.laying = 0;
    if (host) this.events.push({ type: 'toss', host });
  }
  /** 물린 자리를 긁는다. 물린 적이 없으면 배를 긁는다 */
  scratch(h: HostState) {
    const p = this.bite ? pinned(this.bite).p : toWorld(LAID, v(-124, 67, -126)), g = this.bite?.g.id ?? 'blanket', limb = h.def.limbs.find((l) => l.guards.includes(g)) ?? h.def.limbs[0];
    this.launch(h, limb, false, p);
  }
  /** 팔을 뻗어 물건을 짚는다 */
  reach(h: HostState, limb: string, p: V3) { this.launch(h, h.def.limbs.find((l) => l.id === limb)!, false, v(p.x, p.y + 1, p.z)); }

  private land(hit: Hit) {
    this.mode = 'sit';
    this.sitT = 0;
    this.vel = v();
    this.stick();
    this.on = probe(this.pos);
    this.events.push({ type: 'land', hit: this.on ?? hit });
  }
  /** 지금 위치에서 가장 가까운 표면 위로 붙인다 */
  private stick() {
    for (let i = 0; i < 6; i++) {
      this.up = normal(this.pos);
      this.pos = add(this.pos, this.up, C.sitHeight - distance(this.pos));
    }
  }

  private sit(inp: Input, dt: number) {
    this.sitT += dt;
    this.stamina = clamp(this.stamina + C.staminaSit * dt, 0, 1);
    if (inp.jump) {
      this.mode = 'fly';
      this.vel = add(mul(this.up, C.jump * (1 - C.loadSlow * this.load)), facing(inp.yaw, 0), 20);
      this.on = null; this.feeding = false; this.suck = 0; this.laying = 0;
      this.events.push({ type: 'takeoff' });
      return;
    }
    const ready = inp.act && this.sitT > C.settle;
    if (!ready && (inp.x || inp.z)) {
      const f = facing(inp.yaw, 0), r = v(Math.cos(inp.yaw), 0, -Math.sin(inp.yaw));
      let w = add(mul(f, inp.z), r, inp.x);
      // 벽에서는 앞이 위쪽이 된다
      if (Math.abs(this.up.y) < 0.6) w = add(w, v(0, 1, 0), inp.z * -Math.sign(dot(f, this.up) || -1));
      w = add(w, this.up, -dot(w, this.up));
      if (len(w) > 0.05) this.pos = add(this.pos, norm(w), C.walk * dt);
      this.stick();
      this.on = probe(this.pos);
    }
    const on = this.on!, host = this.hosts.find((h) => h.def === on.host), zone = on.zone && ZONES[on.zone];
    this.feeding = !!(ready && host && zone && zone.flow > 0 && host.left > 0 && this.blood < C.maxBlood);
    if (this.feeding && host && zone) {
      this.suck += dt; if (this.suck <= dt * 1.5 || !this.welt) this.welt = this.welts.open(host.def.id, host.def.groups.find((g) => g.id === on.group)!, this.pos, this.up, true);
      if (host.def.id === 'human' && this.suck <= dt * 1.5) this.bite = pin(host.def.groups.find((g) => g.id === on.group)!, this.pos, this.up);
      const q = Math.min(zone.flow * (1 - C.hazeSlow * this.night.haze(this.pos)) * dt, host.left, C.maxBlood - this.blood), before = this.blood;
      this.blood += q; host.left -= q; host.taken += q; this.welt.dose += q;
      if (before < C.eggBlood && this.blood >= C.eggBlood) this.events.push({ type: 'full' });
      if (host.left <= 1e-6) { host.left = 0; this.events.push({ type: 'drained', host }); }
      host.itch += zone.itch * (1 + C.itchRamp * this.suck) * (1 + C.crowd * this.flock.on(host)) * (host.awake > 0 ? C.awakeItch : 1) * dt;
      host.coolIn = C.itchCoolDelay;
    } else this.suck = 0;

    if (ready && on.look === 'water' && this.canLay) {
      this.laying += dt;
      if (this.laying >= C.layTime) {
        this.eggs = Math.round(this.blood * C.eggsPerBlood * (1 + C.varietyBonus * Math.max(0, this.tasted - 1)));
        this.finish('eggs');
      }
    } else this.laying = 0;
  }

  mood(h: HostState, inp: Input, dt: number) {
    const k = TEMPER[h.def.id], flying = this.mode === 'fly';
    h.coolIn -= dt;
    if (h.coolIn <= 0) h.itch = Math.max(0, h.itch - C.itchCool * dt);
    const near = dist(this.pos, h.def.head);
    const hear = k.hearing * this.night.hearing(h.def.id);
    if (flying && near < hear) h.alert += k.annoy * (1 + 0.15 * h.wary) * (1 - near / hear) * (inp.boost ? 2 : 1) * dt;
    else h.alert = Math.max(0, h.alert - k.calm * dt);

    const busy = this.busy(h);
    if (h.itch >= 1 && !busy && this.on?.host === h.def) {
      const limb = h.def.limbs.filter((l) => l.guards.includes(this.on!.group!)).sort((a, b) => dist(a.from, this.pos) - dist(b.from, this.pos))[0] ?? h.def.limbs[0];
      this.launch(h, limb, false);
      h.itch = C.itchAfterStrike;
      h.alert += k.strikeAlert;
    }
    if (h.awake <= 0 && h.alert >= 1) { h.awake = C.awakeFor; h.swatIn = 0.8; this.events.push({ type: 'wake', host: h }); }
    if (h.awake > 0) {
      const limb = h.def.limbs.filter((l) => l.reach > 0 && dist(l.from, this.pos) < l.reach).sort((a, b) => dist(a.from, this.pos) - dist(b.from, this.pos))[0];
      if (flying && limb) {
        h.awake = Math.max(h.awake, C.awakeFor * 0.6);
        h.swatIn -= dt;
        if (h.swatIn <= 0 && !busy) { this.launch(h, limb, true); h.swatIn = k.swatEvery; }
      } else h.awake -= dt;
      h.alert = 0.5;
      if (h.awake <= 0) { h.awake = 0; h.alert = 0.3; this.events.push({ type: 'sleep', host: h }); }
    }
  }

  /** 다른 모기를 때리러 간다. 손이 바쁘면 0, 아니면 예고 시간 */
  swat(h: HostState, prey: Kin): number {
    if (this.busy(h)) return 0;
    const limb = h.def.limbs.filter((l) => l.guards.includes(prey.group)).sort((a, b) => dist(a.from, prey.pos) - dist(b.from, prey.pos))[0] ?? h.def.limbs[0];
    this.launch(h, limb, false, prey.pos); const s = this.strikes[this.strikes.length - 1]; s.prey = prey; h.alert += TEMPER[h.def.id].strikeAlert * 0.4; return s.warn;
  }
  private busy(h: HostState) { return this.strikes.some((s) => s.host === h && s.t < s.warn + C.busy); }
  private launch(host: HostState, limb: Limb, air: boolean, target = this.pos) {
    const s: Strike = { host, limb, target: { ...target }, t: 0, warn: TEMPER[host.def.id].warn * (0.95 + this.rand() * 0.25) * (1 - 0.05 * host.wary), air, done: false, n: v(0, 1, 0), sw: 0 };
    if (limb.chain) { // 허공은 바깥에서 안으로 쓸어 친다
      const n = air ? add(add(mul(LAID.z, 0.75 * limb.chain.side), LAID.x, 0.35), LAID.y, 0.55) : normal(target); s.n = norm(v(n.x, Math.max(n.y, 0.15), n.z)); s.sw = air ? 0 : swivel(limb, s.target, s.n);
      const old = this.strikes.find((q) => q.limb === limb); if (old) { s.from = poseOf(old); this.strikes = this.strikes.filter((q) => q !== old); }
      if (this.on?.host === host.def && shakes(limb, this.on.group!, this.pos)) this.toss(); this.flock.shake(host, limb);
    }
    this.strikes.push(s);
    this.events.push({ type: 'warn', strike: s });
  }

  private strike(dt: number) {
    for (const s of this.strikes) {
      s.t += dt;
      // 공중을 때릴 때는 마지막 0.3초 전까지 따라온다
      if (s.air && s.t < s.warn - 0.3 && dist(this.pos, s.limb.from) < s.limb.reach) s.target = { ...this.pos };
      // 움직이는 몸을 타고 있으면 몸과 함께 옮겨 간 자리를 때린다
      if (s.prey && !s.done && s.prey.host === s.host && s.prey.mode === 'sit') s.target = { ...s.prey.pos };
      else if (!s.air && !s.done && !s.prey && this.on?.host === s.host.def && this.night.moves(s.host.def.id, this.on.group) && dist(this.pos, s.target) < 12) s.target = { ...this.pos };
      if (s.done || s.t < s.warn) continue;
      s.done = true;
      const d = dist(this.pos, s.target), r = TEMPER[s.host.def.id].hitR;
      this.events.push({ type: 'slap', strike: s, near: d < r * 3 }); this.flock.slap(this, s.host, s.target);
      if (d < r) { this.finish(s.host.def.id); return; }
      if (d < r * 3 && this.mode === 'fly') this.vel = add(this.vel, norm(sub(this.pos, s.target)), 120 * (1 - d / (r * 3)));
    }
    this.strikes = this.strikes.filter((s) => s.t < s.warn + (s.limb.chain ? C.armBack : C.busy));
  }

  finish(end: End) {
    this.end = end;
    this.feeding = false;
    this.events.push({ type: 'end', won: end === 'eggs' });
  }
}
export type { ZoneId };
