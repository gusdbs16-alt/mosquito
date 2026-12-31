import * as THREE from 'three';
import { C } from '../core/config';
import type { Sim } from '../core/sim';
import { add, facing, mul, v } from '../core/vec';
import type { GameMap, MapId } from '../core/maps';
import { distance } from '../core/world';
import { shared } from './detail';
import { HostsView } from './hosts';
import { Mosquito } from './mosquito';
import { BroodView } from './brood';
import { FlockView } from './flock';
import { Plume } from './plume';
import { Room } from './room';

export class View {
  renderer: THREE.WebGLRenderer;
  camera = new THREE.PerspectiveCamera(78, 1, 0.06, 1500);
  private near = new THREE.PerspectiveCamera(78, 1, 0.008, 60);
  third = false;
  /** 시험용: 아무 데서나 찍는 카메라 [위치, 볼 곳] */
  free: [THREE.Vector3Tuple, THREE.Vector3Tuple] | null = null;
  /** 시험용: 번개를 이 밝기로 붙잡아 둔다 */
  hold = 0;
  private scene = new THREE.Scene(); private room!: Room; private rooms = new Map<MapId, Room>(); readonly hosts = new HostsView(); private bug = new Mosquito(); private plume = new Plume(); readonly flock = new FlockView(); private brood = new BroodView();
  private eye = new THREE.PointLight(0xffe9d2, 0, 90, 1.6); private guide = new THREE.PointLight(0x7fd0ff, 0, 70, 2);
  private sense = 0; private roll = 0; private back = 0; private bite = 0; private shake = 0; private up = new THREE.Vector3(0, 1, 0);

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.25;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.shadowMap.autoUpdate = false; this.renderer.shadowMap.needsUpdate = true;
    this.scene.background = new THREE.Color(0x070a12);
    this.scene.add(this.hosts.root, this.bug.root, this.bug.own, this.plume.points, this.flock.root, this.brood.root, this.eye, this.guide);
    // 모기 몸은 layer 1. 빛은 두 층을 모두 비춘다
    this.scene.traverse((o) => { if ((o as THREE.Light).isLight) o.layers.enable(1); });
    addEventListener('resize', () => this.resize()); this.resize();
  }
  /** 맵을 바꾼다. 한 번 만든 맵은 다시 쓴다 */
  go(map: GameMap) {
    if (this.room?.map === map) return;
    if (this.room) this.room.root.visible = false;
    let r = this.rooms.get(map.id); if (!r) { r = new Room(map); this.rooms.set(map.id, r); this.scene.add(r.root); r.root.traverse((o) => { if ((o as THREE.Light).isLight) o.layers.enable(1); }); }
    this.room = r; r.root.visible = true; this.reset();
  }
  private resize() {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); this.near.aspect = this.camera.aspect; this.near.updateProjectionMatrix();
  }
  reset() { this.bite = 0; shared.uBites.value.forEach((b) => b.set(0, -999, 0, 0)); this.renderer.shadowMap.needsUpdate = true; }
  /** 새로 앉은 자리. 물린 자국은 여덟 개까지 남는다 */
  land() { this.bite = (this.bite + 1) % 8; }
  /** 달빛의 세기. 시험에서 번개가 남아 있는지 본다 */
  get glow() { return this.room.glow; }
  flash() { this.room.flash(); this.thump(0.25); }
  thump(k: number) { this.shake = Math.max(this.shake, k); }

  render(sim: Sim, yaw: number, pitch: number, sensing: boolean, dt: number) {
    this.go(sim.map); const t = sim.t, sit = sim.mode === 'sit';
    this.sense += ((sensing ? 1 : 0) - this.sense) * Math.min(1, dt * 7); shared.uSense.value = this.sense;
    if (sim.feeding && sim.on) { const b = shared.uBites.value[this.bite], q = add(sim.pos, sim.up, -C.sitHeight); b.set(q.x, q.y, q.z, Math.min(1, b.w + dt * 0.12)); }
    if (this.hold) this.room.flash();
    this.room.update(sim, dt, t / C.round, sim.hosts[0].awake > 0, this.sense, this.camera.position);
    if (this.hosts.update(sim, t, dt, this.camera.position)) this.renderer.shadowMap.needsUpdate = true;
    this.plume.update(t, dt, this.sense, (p) => sim.night.gust(p));
    this.eye.position.set(sim.pos.x + sim.up.x * 3, sim.pos.y + 3, sim.pos.z + sim.up.z * 3); this.eye.intensity = (sit ? 5 : 13) * (1 - this.sense * 0.7);
    this.brood.update(sim, t, dt);
    const G = sim.mated ? sim.map.water : sim.map.swarm; if (sim.mated) this.guide.position.set(G.x - 6, G.y + 9, G.z - 6); else this.guide.position.set(G.x, G.y, G.z);
    this.guide.intensity = sim.canLay || !sim.mated ? 260 + 150 * Math.sin(t * 2.4) : 0;

    this.back += ((this.third ? 1 : 0) - this.back) * Math.min(1, dt * 8);
    const f = facing(yaw, pitch), up = sit ? sim.up : v(0, 1, 0);
    let p = add(sim.pos, up, 0.2 + this.back * 0.5); p = add(p, facing(yaw, 0), 0.05);
    if (this.back > 0.01) { let l = 0; const want = 2.6 * this.back; while (l < want && distance(add(p, f, -l - 0.1)) > 0.12) l += 0.1; p = add(p, mul(f, -l)); }
    const buzz = sit ? 0 : 0.012, s = this.shake; this.shake = Math.max(0, this.shake - dt * 2.2);
    this.camera.position.set(p.x + Math.sin(t * 61) * (buzz + s * 0.5), p.y + Math.sin(t * 47 + 1) * (buzz + s * 0.5) + (sit ? 0 : Math.sin(t * 3.1) * 0.12), p.z + Math.sin(t * 53 + 2) * (buzz + s * 0.5));
    const side = (sim.vel.x * Math.cos(yaw) - sim.vel.z * Math.sin(yaw)) / C.speed; this.roll += (-side * 0.16 - this.roll) * Math.min(1, dt * 6);
    this.camera.up.copy(this.up).applyAxisAngle(new THREE.Vector3(f.x, f.y, f.z), -this.roll);
    this.camera.lookAt(this.camera.position.x + f.x, this.camera.position.y + f.y, this.camera.position.z + f.z);
    this.flock.update(sim, t, this.sense, this.free ? new THREE.Vector3(...this.free[0]) : this.camera.position);
    if (this.free) { this.camera.up.set(0, 1, 0); this.camera.position.set(...this.free[0]); this.camera.lookAt(...this.free[1]); this.camera.layers.set(0); this.renderer.autoClear = true; this.renderer.render(this.scene, this.camera); return; }
    const fp = this.back < 0.4; this.bug.update(sim, yaw, t, fp);
    this.bug.own.position.copy(this.camera.position); this.bug.own.quaternion.copy(this.camera.quaternion);
    // 1인칭의 내 몸은 눈에 너무 가까워 따로 그린다. 3인칭에서는 한 번에 그려 털과 이불에 가려지게 한다
    const r = this.renderer;
    if (fp) {
      this.camera.layers.set(0); r.autoClear = true; r.render(this.scene, this.camera);
      this.near.position.copy(this.camera.position); this.near.quaternion.copy(this.camera.quaternion); this.near.layers.set(1);
      const bg = this.scene.background; this.scene.background = null; r.autoClear = false; r.clearDepth(); r.render(this.scene, this.near); this.scene.background = bg;
    } else { this.camera.layers.set(0); this.camera.layers.enable(1); r.autoClear = true; r.render(this.scene, this.camera); }
  }
}
