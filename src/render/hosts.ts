import * as THREE from 'three';
import { along, bend, poseOf } from '../core/bend';
import { Group, HAIR_LONG, HEAD, HOSTS, LAID, sdLocal } from '../core/hosts';
import { PetId } from '../core/pets';
import { rng, toLocal, toWorld, v } from '../core/vec';
import type { Sim } from '../core/sim';
import { Rig, bendHairs, bendLimb, dragCloth } from './bend';
import { mat } from './detail';
import { meshGroup } from './nets';
import { Pet, furMaterial } from './pets';
import { Strands } from './strands';
import { placed } from './welts';

interface HairSpec { n: number; long: number; wide: number; lift: number; w: 0 | 2; colors: number[]; heat: number }
const ARM: HairSpec = { n: 420, long: 0.8, wide: 0.012, lift: 0.4, w: 0, colors: [0x4a2f22, 0x5d3d2c], heat: 0.5 }, LEG: HairSpec = { ...ARM, n: 700, long: 0.95 };
const HAIR: Record<string, HairSpec> = {
  armL: ARM, armR: ARM, legL: LEG, legR: LEG,
};

/** 메시 표면에 고르게 털을 심는다 */
function hairs(geo: THREE.BufferGeometry, s: HairSpec, seed: number): THREE.InstancedMesh {
  const r = rng(seed), P = geo.getAttribute('position'), N = geo.getAttribute('normal'), W = geo.getAttribute('aMat'), I = geo.getIndex()!;
  const area: number[] = []; let sum = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < I.count; i += 3) {
    a.fromBufferAttribute(P, I.getX(i)); b.fromBufferAttribute(P, I.getX(i + 1)); c.fromBufferAttribute(P, I.getX(i + 2));
    const ok = W.getComponent(I.getX(i), s.w) > 0.7;
    sum += ok ? b.clone().sub(a).cross(c.clone().sub(a)).length() : 0; area.push(sum);
  }
  const cone = new THREE.ConeGeometry(1, 1, 3, 1, true); cone.translate(0, 0.5, 0);
  const m = new THREE.InstancedMesh(cone, mat('plain', { roughness: 0.6, heat: s.heat }), s.n);
  const n = new THREE.Vector3(), flow = new THREE.Vector3(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), col = new THREE.Color();
  for (let k = 0; k < s.n; k++) {
    const x = r() * sum; let lo = 0, hi = area.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (area[mid] < x) lo = mid + 1; else hi = mid; }
    const i = lo * 3, u = Math.sqrt(r()), w = r();
    a.fromBufferAttribute(P, I.getX(i)); b.fromBufferAttribute(P, I.getX(i + 1)); c.fromBufferAttribute(P, I.getX(i + 2));
    a.multiplyScalar(1 - u).addScaledVector(b, u * (1 - w)).addScaledVector(c, u * w);
    n.fromBufferAttribute(N, I.getX(i));
    flow.set(1, -0.35, (r() - 0.5) * 0.7).addScaledVector(n, -flow.dot(n)).normalize();
    flow.addScaledVector(n, s.lift * (0.7 + r() * 0.7)).normalize();
    q.setFromUnitVectors(up, flow);
    const l = s.long * (0.6 + r() * 0.6);
    m.setMatrixAt(k, M.compose(a, q, c.set(s.wide, l, s.wide)));
    m.setColorAt(k, col.setHex(s.colors[Math.floor(r() * s.colors.length)]));
  }
  m.receiveShadow = true; m.computeBoundingSphere();
  return m;
}

/** 얼굴. 매니네와 같이 굵고 부드러운 선으로 그린다. 자면 감은 눈, 깨면 뜬 눈 */
class Face {
  root = new THREE.Group();
  private shut = new THREE.Group(); private open = new THREE.Group(); private pupils: THREE.Object3D[] = [];
  private smile: THREE.Group; private mouth: THREE.Mesh; private bubble: THREE.Mesh; private brows: THREE.Group[] = [];
  constructor(g: Group) {
    const ink = new THREE.MeshStandardMaterial({ color: 0x1d1412, roughness: 0.7 }), hair = new THREE.MeshStandardMaterial({ color: 0x3d2517, roughness: 0.95 }), rose = new THREE.MeshStandardMaterial({ color: 0x7a2f28, roughness: 0.8 });
    const on = (x: number, y: number, up: number) => { let z = 20; for (let i = 0; i < 60; i++) { const d = sdLocal(g, v(x, y, z)); if (d < 0.01) break; z -= d * 0.8; } return new THREE.Vector3(x, y, z + up); };
    /** 끝이 둥근 굵은 선 */
    const line = (pts: THREE.Vector3[], r: number, m: THREE.Material, to: THREE.Object3D) => {
      const c = new THREE.CatmullRomCurve3(pts), mesh = new THREE.Group(); mesh.add(new THREE.Mesh(new THREE.TubeGeometry(c, 30, r, 10), m)); to.add(mesh);
      for (const p of [pts[0], pts[pts.length - 1]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), m); b.position.copy(p); mesh.add(b); }
      return mesh;
    };
    const steps = (n: number) => Array.from({ length: n }, (_, i) => i / (n - 1));
    for (const s of [-1, 1]) {
      line(steps(11).map((t) => on(s * (4.9 + (t - 0.5) * 4.6), 1.25 - 1.15 * Math.sin(Math.PI * (0.06 + t * 0.88)), 0.05)), 0.33, ink, this.shut);
      const at = on(s * 4.9, 0.9, -0.25), eye = new THREE.Group(); eye.position.copy(at); eye.rotation.y = s * 0.32;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), new THREE.MeshPhysicalMaterial({ color: 0x1a1210, roughness: 0.25, clearcoat: 0.6 })); ball.scale.set(1.25, 1.75, 0.62); eye.add(ball);
      const spark = new THREE.Mesh(new THREE.SphereGeometry(0.4, 14, 10), new THREE.MeshBasicMaterial({ color: 0xfff6e8 })); spark.position.set(-0.35, 0.65, 0.5); spark.scale.z = 0.5; eye.add(spark);
      this.open.add(eye); this.pupils.push(eye);
      const brow = new THREE.Group(), mid = on(s * 4.9, 4.7, 0.1); brow.position.copy(mid);
      line([-1.7, -0.6, 0.6, 1.7].map((x, i) => on(s * 4.9 + x, 4.7 + [0, 0.4, 0.4, 0][i], 0.1).sub(mid)), 0.42, hair, brow); brow.userData.s = s; this.brows.push(brow); this.root.add(brow);
    }
    this.smile = line(steps(9).map((t) => { const x = (t - 0.5) * 4; return on(x, -5.7 + 0.2 * x * x, 0.02); }), 0.21, rose, this.shut);
    this.mouth = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshStandardMaterial({ color: 0x5a1c1a, roughness: 0.8 })); this.mouth.position.copy(on(0, -5.7, -0.12)); this.root.add(this.mouth);
    const nose = on(1.5, -1.9, 0.1);
    this.bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20).translate(0.35, -0.2, 0.95), new THREE.MeshPhysicalMaterial({ color: 0xcfe9f5, transparent: true, opacity: 0.42, roughness: 0.08, clearcoat: 1, depthWrite: false })); this.bubble.position.copy(nose);
    this.root.add(this.shut, this.open, this.bubble);
  }
  /** snore: 0~1, look: 머리 좌표계에서 본 모기 */
  update(t: number, dt: number, awake: boolean, snore: number, look: THREE.Vector3) {
    this.shut.visible = !awake; this.open.visible = awake;
    const breath = 0.5 + 0.5 * Math.sin(t * 1.5), o = awake ? 0.75 : snore * (0.35 + 0.65 * breath);
    this.smile.visible = o < 0.1; this.mouth.visible = o >= 0.1; this.mouth.scale.set(0.8 + o * 0.5, 0.25 + o * 1.05, 0.35);
    const b = awake ? 0.001 : 0.6 + breath * (0.6 + snore * 2.8); this.bubble.scale.setScalar(b); this.bubble.visible = !awake;
    const k = Math.min(1, dt * 8), x = THREE.MathUtils.clamp(look.x / 40, -1, 1), y = THREE.MathUtils.clamp(look.y / 40, -1, 1);
    for (const e of this.pupils) { e.children[0].position.x += (x * 0.35 - e.children[0].position.x) * k; e.children[0].position.y += (y * 0.35 - e.children[0].position.y) * k; }
    for (const w of this.brows) { const want = awake ? w.userData.s * 0.32 : -w.userData.s * 0.08; w.rotation.z += (want - w.rotation.z) * k; }
  }
}

const HAIR_SHELLS = 14;
export class HostsView {
  root = new THREE.Group();
  private rigs: Rig[] = [];
  private breath: THREE.Object3D[] = [];
  private face!: Face;
  private turning: THREE.Object3D[] = [];
  private bed = new THREE.Group(); private pose0 = '';
  private fuzz: { m: THREE.Object3D; r: Rig }[] = [];
  readonly pets: Pet[] = [];
  private loud = 0;
  private locks!: Strands;

  constructor() {
    let seed = 11; this.bed.matrixAutoUpdate = false; this.root.add(this.bed);
    for (const h of HOSTS) {
      if (h.id !== 'human') { const p = new Pet(h.id as PetId); this.pets.push(p); this.root.add(p.root); continue; }
      this.rigs = h.limbs.map((l) => new Rig(l, l.chain!)); const rig = (id: string) => this.rigs.find((r) => r.limb.id === id)!, arms = [rig('armL'), rig('armR')], legs = [rig('legL'), rig('legR')];
      for (const g of h.groups) {
        const o = new THREE.Group(), geo = meshGroup(g), m = new THREE.Mesh(geo, g.id === 'blanket' ? mat('quilt', { heat: 0.45 }) : g.id === 'hair' ? furMaterial(0, HAIR_LONG, 0.2) : mat('body', { vertexColors: true, roughness: 0.62, heat: 1, vein: g.id === 'head' ? 0 : 1 }));
        m.castShadow = m.receiveShadow = true; o.add(m);
        const own = m.material as THREE.Material, r = this.rigs.find((q) => q.limb.group === g.id);
        if (r) { const f = hairs(geo, HAIR[g.id], seed++); bendLimb(m, own, r); bendHairs(f, r); o.add(f); this.fuzz.push({ m: f, r }); }
        else if (g.id === 'torso' || g.id === 'blanket') dragCloth(m, own, arms, legs, g.id === 'blanket' ? (x, z) => { let y = 90; for (let i = 0; i < 40; i++) { const d = sdLocal(g, v(x, y, z)); if (d < 0.05 || y < 46) break; y -= d; } return y; } : undefined);
        if (g.id === 'head') { this.face = new Face(g); o.add(this.face.root); }
        if (g.id === 'hair') { // 매니네 털과 같은 방법으로 머리카락을 심는다
          geo.setAttribute('aFur', new THREE.BufferAttribute(new Float32Array(geo.getAttribute('position').count).fill(1), 1));
          for (let i = 1; i <= HAIR_SHELLS; i++) { const f = new THREE.Mesh(geo, furMaterial(i, HAIR_LONG, 0.2, { value: 0 }, HAIR_SHELLS)); f.receiveShadow = true; o.add(f); }
          this.locks = new Strands(m, { count: 26000, tall: HAIR_LONG, wide: 0.034, curl: true, seed: 5, comb: [0, -0.1, 0], cell: 7, parent: o });
        }
        const turns = g.frame === HEAD; if (turns) { o.matrixAutoUpdate = false; this.turning.push(o); }
        (turns ? this.root : this.bed).add(o);
        if (g.id === 'blanket' || g.id === 'torso') this.breath.push(o);
      }
    }
  }

  /** 팔이 움직이는 중이면 true (그림자를 다시 그려야 한다) */
  update(sim: Sim, t: number, dt: number, eye: THREE.Vector3): boolean {
    const snore = sim.night.get('snore'), loud = snore ? Math.min(1, snore.t, snore.dur - snore.t) : 0; this.loud += (loud - this.loud) * Math.min(1, dt * 4);
    for (const b of this.breath) b.scale.y = 1 + (0.006 + 0.012 * this.loud) * Math.sin(t * 1.5);
    // 솜털은 팔꿈치나 무릎이 가까울 때만 그린다
    for (const { m, r } of this.fuzz) { const b = r.on ? r.u.b.value[0] : r.u.a.value[0], c = toWorld(LAID, v(b.x, b.y, b.z)); m.visible = Math.hypot(c.x - eye.x, c.y - eye.y, c.z - eye.z) < 45; }
    this.locks.update(eye, Math.hypot(HEAD.o.x - eye.x, HEAD.o.y - eye.y, HEAD.o.z - eye.z) < 90);
    let moving = false;
    const pose = `${sim.map.id}${HEAD.z.y}`;
    if (pose !== this.pose0) { // 고개를 돌리거나 다른 맵에 눕는다
      this.pose0 = pose; moving = true;
      for (const [o, { o: p, x, y, z }] of [[this.bed, LAID], ...this.turning.map((q) => [q, HEAD])] as [THREE.Object3D, typeof HEAD][]) { o.matrix.makeBasis(new THREE.Vector3(x.x, x.y, x.z), new THREE.Vector3(y.x, y.y, y.z), new THREE.Vector3(z.x, z.y, z.z)).setPosition(p.x, p.y, p.z); o.matrixWorldNeedsUpdate = true; }
    }
    const look = toLocal(HEAD, sim.pos); this.face.update(t, dt, sim.hosts[0].awake > 0, this.loud, X.set(look.x, look.y, look.z));
    for (const p of this.pets) { const h = sim.hosts.find((q) => q.def.id === p.id)!; if (p.update(h, sim.strikes.find((q) => q.host === h), t, dt, eye)) moving = true; }
    for (const r of this.rigs) { const k = sim.strikes.find((q) => q.limb === r.limb); if (k || r.on) { moving = true; r.set(k ? poseOf(k) : null); } }
    return moving;
  }

  /** 움직이는 팔다리에 붙은 자국의 지금 자리 (시험에서 본다) */
  get carried() { return this.rigs.flatMap((r) => (r.bones ? placed().filter(({ w }) => w.host === 'human' && w.group === r.limb.group).map(({ p, size }) => ({ p: toWorld(LAID, bend(r.chain, r.bones!, toLocal(LAID, p), along(r.chain, toLocal(LAID, p)))), size })) : [])); }
}
const X = new THREE.Vector3();
