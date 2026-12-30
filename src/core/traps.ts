// 맵마다 하나씩 있는 위험: 거미줄, 개구리, 포충등
import { C } from './config';
import type { TrapDef } from './maps';
import type { Input, Sim } from './sim';
import { V3, add, clamp, dist, dot, len, mul, sub, v } from './vec';

export type TrapNote = 'web' | 'free' | 'croak' | 'lick' | 'pull' | 'zap';
export class Trap {
  /** 거미줄: 남은 끈적임. 개구리: 들킨 정도. 포충등: 끌리는 정도. 모두 0~1 */
  level = 0;
  /** 거미줄에 걸린 지 얼마나 됐는가 */
  held = 0;
  /** 개구리의 혀 */
  tongue: { t: number; target: V3; done: boolean } | null = null;
  private side = 1;
  private free = 0;
  private told = false;
  constructor(readonly def: TrapDef | null) {}

  get stuck() { return this.def?.kind === 'web' && this.level > 0; }
  /** 포충등이 끌어당기는 바람 */
  pull(p: V3): V3 {
    if (this.def?.kind !== 'zapper') return v();
    const to = sub(this.def.at, p), d = len(to); return d > C.zapReach || d < 0.1 ? v() : mul(to, (C.zapPull * (1 - d / C.zapReach) ** 0.6) / d);
  }
  step(sim: Sim, inp: Input, dt: number) {
    const D = this.def; if (!D) return; const fly = sim.mode === 'fly', say = (note: TrapNote) => sim.events.push({ type: 'trap', note });
    if (D.kind === 'web') {
      this.free -= dt;
      const r = sub(sim.pos, D.at), off = dot(r, D.n), reach = len(add(r, D.n, -off));
      if (this.level <= 0) { if (Math.abs(off) > 0.8) this.side = Math.sign(off); if (fly && this.free <= 0 && Math.abs(off) < 1 && reach < D.r) { this.level = 1; this.held = 0; say('web'); } }
      if (this.level <= 0) return;
      this.held += dt;
      if (Math.abs(inp.x) + Math.abs(inp.y) + Math.abs(inp.z) > 0.1) this.level -= dt / (C.webStruggle * (1 + 0.5 * sim.load));
      sim.vel = v();
      if (this.held >= C.webSpider) sim.finish('spider');
      else if (this.level <= 0) { this.level = 0; this.free = 1.5; sim.vel = mul(D.n, this.side * 90); say('free'); }
    } else if (D.kind === 'frog') {
      const d = dist(sim.pos, D.at), seen = fly && d < C.frogReach, T = this.tongue;
      if (!T) {
        this.level = clamp(this.level + (seen ? C.frogSee * (1.3 - d / C.frogReach) : -0.5) * dt, 0, 1);
        if (this.level >= 1) { this.tongue = { t: 0, target: { ...sim.pos }, done: false }; say('croak'); }
        return;
      }
      T.t += dt;
      if (T.t < C.frogWarn - C.frogLock) { if (!seen) { this.tongue = null; this.level = 0.3; return; } T.target = { ...sim.pos }; }
      else if (!T.done && T.t >= C.frogWarn) { T.done = true; say('lick'); if (dist(sim.pos, T.target) < C.frogHit) { sim.finish('frog'); return; } }
      if (T.t > C.frogWarn + 0.35) { this.tongue = null; this.level = 0.2; }
    } else {
      const d = dist(sim.pos, D.at); this.level = fly ? clamp(1 - d / C.zapReach, 0, 1) : 0;
      if (this.level > 0.12 && !this.told) { this.told = true; say('pull'); } if (this.level === 0) this.told = false;
      if (d < D.r) { say('zap'); sim.finish('zap'); }
    }
  }
}
