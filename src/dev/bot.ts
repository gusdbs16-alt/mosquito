import { C, TEMPER, ZONES } from '../core/config';
import { Input, Sim, idle } from '../core/sim';
import { V3, dist, v } from '../core/vec';
import { WATER, distance, probe } from '../core/world';

/** 위에서 내려와 앉을 자리 */
export const SPOTS: Record<string, V3> = {
  armL: v(-126, 0, -92), calf: v(-54, 0, -100), neck: v(-178, 0, -130), dogEar: v(54, 0, 62), dogPaw: v(35, 0, 63), water: v(WATER.x - 7, 0, WATER.z - 6),
};
/** 자리 바로 위에서 표면을 찾는다 */
export function above(s: V3, from = 175): V3 {
  let y = from;
  for (let i = 0; i < 200; i++) { const d = distance(v(s.x, y, s.z)); if (d < 0.05) break; y -= d; }
  return v(s.x, y, s.z);
}

/** 사람처럼 화면을 보고 치는 봇. 반응에 0.25초가 걸린다 */
export class Bot {
  private plan: string[];
  private away = 0;
  private resting = false;
  private react = 0;
  private yaw = Math.PI / 2;
  constructor(plan = ['armL', 'dogEar', 'water']) { this.plan = [...plan]; }

  input(sim: Sim, dt: number): Input {
    const inp = idle();
    inp.yaw = this.yaw;
    const threat = sim.strikes.some((s) => !s.done && dist(s.target, sim.pos) < TEMPER[s.host.def.id].hitR * 2);
    this.react = threat ? this.react + dt : 0;
    const spot = this.plan[0], goal = above(SPOTS[spot]);

    if (sim.mode === 'sit') {
      if (this.react > 0.25) { inp.jump = true; this.away = 2.5; return inp; }
      if (spot === 'water') { inp.act = sim.on?.look === 'water'; inp.jump = !inp.act; return inp; }
      const h = sim.hosts.find((q) => q.def === sim.on?.host);
      if (!h || !sim.on?.zone || ZONES[sim.on.zone].flow === 0) { inp.jump = true; return inp; }
      if (h.left <= 0 || sim.blood >= C.maxBlood) { this.plan.shift(); if (sim.blood >= C.maxBlood) this.plan = ['water']; inp.jump = true; return inp; }
      if (h.itch > 0.72) this.resting = true;
      if (h.itch < 0.2) this.resting = false;
      inp.act = !this.resting;
      return inp;
    }

    this.away -= dt;
    const p = sim.pos, flat = Math.hypot(goal.x - p.x, goal.z - p.z);
    if (this.away > 0) { inp.y = 1; return inp; }
    const cruise = 172;
    let to: V3;
    if (flat > 6) to = p.y < cruise - 12 && flat > 25 ? v(p.x, cruise, p.z) : v(goal.x, cruise, goal.z);
    else to = v(goal.x, goal.y, goal.z);
    const d = v(to.x - p.x, to.y - p.y, to.z - p.z), l = Math.hypot(d.x, d.y, d.z) || 1, s = Math.min(1, l / 18);
    if (flat > 4) this.yaw = Math.atan2(-(goal.x - p.x), -(goal.z - p.z));
    inp.yaw = this.yaw;
    const fx = -Math.sin(inp.yaw), fz = -Math.cos(inp.yaw), rx = Math.cos(inp.yaw), rz = -Math.sin(inp.yaw);
    inp.z = ((d.x * fx + d.z * fz) / l) * s; inp.x = ((d.x * rx + d.z * rz) / l) * s; inp.y = (d.y / l) * s;
    const hit = probe(p);
    inp.act = flat < 5 && hit.d < 3 && Math.floor(sim.t * 10) % 2 === 0;
    return inp;
  }
}
