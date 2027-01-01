import { C, TEMPER, ZONES, ZoneId } from '../core/config';
import { Input, Sim, idle } from '../core/sim';
import { V3, add, dist, rng, v } from '../core/vec';
import { HOSTS, sdGroup, zoneOf, zonesOf } from '../core/hosts';
import { Pin, atRest, enter, pin, pinned } from '../core/stage';
import { MAP, distance, normal, probe } from '../core/world';

/** 자리 바로 위에서 표면을 찾는다 */
export function above(s: V3, from = 175): V3 {
  let y = from;
  for (let i = 0; i < 200; i++) { const d = distance(v(s.x, y, s.z)); if (d < 0.05) break; y -= d; }
  return v(s.x, y, s.z);
}
/** 앉기 직전에 떠 있는 높이 */
export const NEAR = 1.1;
/** 앉을 자리: 표면의 점과 바깥 방향 */
export interface Spot { p: V3; n: V3; pin?: Pin }
const found = new Map<string, Spot>();
/** 'human:arm:armL'(상대:자리:몸의 부분)처럼 부르면 날아가 앉기 좋은 곳을 찾는다. 사방에서 선을 쏘아 닿은 점 가운데 같은 자리가 가장 넓게 모인 곳 */
export function spot(name: string): Spot { if (name === 'swarm') return { p: MAP.swarm, n: v() }; return found.get(`${MAP.id}/${name}`) ?? atRest(() => search(name)); }
/** 몸이 움직인 뒤의 자리 */
export const live = (s: Spot): Spot => (s.pin ? { ...s, ...pinned(s.pin) } : s);
function search(name: string): Spot {
  if (name === 'water') { const w = { p: above(v(MAP.water.x - 7, 0, MAP.water.z - 6)), n: v(0, 1, 0) }; found.set(`${MAP.id}/${name}`, w); return w; }
  const [id, zone, side] = name.split(':'), host = HOSTS.find((h) => h.id === id)!, r = rng(7), hits: Spot[] = [];
  for (const g of host.groups) {
    if (side ? g.id !== side : !g.pet && !zonesOf(g).includes(zone as ZoneId)) continue;
    const { lo, hi } = g.box, hints = g.pet?.hints(zone as ZoneId) ?? [];
    const pick = (k: 'x' | 'y' | 'z', i: number) => (hints.length ? hints[i % hints.length][k] + (r() - 0.5) * 6 : lo[k] + (hi[k] - lo[k]) * r());
    for (let i = 0; i < 2600 && hits.length < 260; i++) {
      const a = r() * 6.283, up = 0.15 + r() * 0.85, q = Math.sqrt(1 - up * up), dir = v(Math.cos(a) * q, up, Math.sin(a) * q);
      let p = add(v(pick('x', i), pick('y', i), pick('z', i)), dir, 45), d = 9;
      for (let k = 0; k < 40 && d > 0.05; k++) { d = sdGroup(g, p); p = add(p, dir, -Math.max(0.04, d)); if (d > 80) break; }
      if (d > 0.06 || zoneOf(g, p) !== zone) continue;
      const n = normal(p), at = add(p, n, NEAR);
      if (distance(at) < 0.5) continue;
      const s = new Sim(1, { calm: true, map: MAP.id }); s.pos = at; s.vel = v(); s.step({ ...idle(), act: true }); // 정말 그 자리에 앉게 되는지 본다
      if (s.on?.host !== host || s.on.zone !== zone) continue;
      let clear = true;
      for (let y = at.y; y < 170 && clear; ) { const e = distance(v(at.x, y, at.z)); clear = e > 0.7; y += Math.max(1, e * 0.9); }
      if (clear) hits.push({ p, n, pin: pin(g, p, n) });
    }
  }
  if (!hits.length) throw new Error(`앉을 자리가 없음: ${name}`);
  const score = (h: Spot) => hits.filter((q) => dist(h.p, q.p) < 3).length + h.n.y, best = hits.reduce((m, h) => (score(h) > score(m) ? h : m));
  found.set(`${MAP.id}/${name}`, best);
  return best;
}
export const SPOTS = ['human:arm:armL', 'human:calf:legL', 'human:neck', 'many:petEar', 'many:petNose', 'jjabdam:petBelly', 'milk:petNose', 'hoppang:petBack', 'jjabdam:petPad'];

/** 사람처럼 화면을 보고 치는 봇. 반응에 0.25초가 걸린다 */
export class Bot {
  private plan: string[];
  private away = 0;
  private resting = false;
  private react = 0;
  private yaw = Math.PI / 2;
  constructor(plan = ['jjabdam:petBelly', 'hoppang:petBack', 'human:arm:armL', 'water']) { this.plan = [...plan]; }

  input(sim: Sim, dt: number): Input {
    enter(sim.map);
    const inp = idle();
    inp.yaw = this.yaw;
    if (!sim.mated && this.plan[0] !== 'swarm') this.plan.unshift('swarm'); if (sim.mated && this.plan[0] === 'swarm') this.plan.shift(); // 짝짓기부터
    const threat = sim.strikes.some((s) => !s.done && dist(s.target, sim.pos) < TEMPER[s.host.def.id].hitR * 2);
    this.react = threat ? this.react + dt : 0;
    const name = this.plan[0], at = live(spot(name)), goal = add(at.p, at.n, NEAR);

    if (sim.mode === 'sit') {
      if (this.react > 0.25) { inp.jump = true; this.away = 2.5; return inp; }
      if (name === 'swarm') { inp.jump = true; return inp; }
      if (name === 'water') { inp.act = sim.on?.look === 'water'; inp.jump = !inp.act; return inp; }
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
    const cruise = name === 'swarm' ? goal.y : 172, aimed = sim.strikes.some((s) => !s.done && dist(s.target, at.p) < TEMPER[s.host.def.id].hitR * 2.5), busy = aimed || (at.pin?.g.pet && sim.night.walking(at.pin.g.pet.def.id)); // 손이 오는 자리와 걷는 동물은 위에서 기다린다
    let to: V3;
    if (flat > 2.5 || busy) to = p.y < cruise - 12 && flat > 25 ? v(p.x, cruise, p.z) : v(goal.x, cruise, goal.z);
    else to = v(goal.x, goal.y, goal.z);
    const d = v(to.x - p.x, to.y - p.y, to.z - p.z), l = Math.hypot(d.x, d.y, d.z) || 1, s = Math.min(1, l / 14);
    if (flat > 4) this.yaw = Math.atan2(-(goal.x - p.x), -(goal.z - p.z));
    inp.yaw = this.yaw;
    const fx = -Math.sin(inp.yaw), fz = -Math.cos(inp.yaw), rx = Math.cos(inp.yaw), rz = -Math.sin(inp.yaw);
    inp.z = ((d.x * fx + d.z * fz) / l) * s; inp.x = ((d.x * rx + d.z * rz) / l) * s; inp.y = (d.y / l) * s;
    const hit = probe(p);
    inp.act = name !== 'swarm' && dist(p, goal) < 0.9 && hit.d < 4 && Math.floor(sim.t * 10) % 2 === 0;
    return inp;
  }
}
