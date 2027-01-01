import * as THREE from 'three';
import { HEAD, HOSTS } from '../core/hosts';
import { PetId } from '../core/pets';
import type { Sim } from '../core/sim';
import { Human } from './human';
import { Pet } from './pets';

/** 물 수 있는 상대들: 사람 하나와 동물 넷 */
export class HostsView {
  root = new THREE.Group();
  readonly human = new Human();
  readonly pets: Pet[] = [];
  private pose0 = '';
  constructor() { this.root.add(this.human.root); for (const h of HOSTS) if (h.id !== 'human') { const p = new Pet(h.id as PetId); this.pets.push(p); this.root.add(p.root); } }
  /** 몸이 움직이는 중이면 true (그림자를 다시 그려야 한다) */
  update(sim: Sim, t: number, dt: number, eye: THREE.Vector3): boolean {
    let moving = this.human.update(sim, t, dt, eye); const pose = `${sim.map.id}${HEAD.z.y}`; if (pose !== this.pose0) { this.pose0 = pose; moving = true; } // 고개를 돌리거나 다른 맵에 눕는다
    for (const p of this.pets) { const h = sim.hosts.find((q) => q.def.id === p.id)!; if (p.update(h, sim.strikes.find((q) => q.host === h), t, dt, eye)) moving = true; }
    return moving;
  }
  get rigs() { return this.human.rigs; }
  get carried() { return this.human.carried; }
}
