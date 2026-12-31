import * as THREE from 'three';
import { Group, HAIR_LONG, HEAD, HOSTS, LAID, Limb, limbPieces, sdLocal } from '../core/hosts';
import { PetId } from '../core/pets';
import { rng, toLocal, v } from '../core/vec';
import type { Sim, Strike } from '../core/sim';
import { mat } from './detail';
import { meshGroup } from './nets';
import { Pet, furMaterial } from './pets';
import { Strands } from './strands';
import { ARM_WELTS, fill, placed } from './welts';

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
interface Rig { limb: Limb; rest: THREE.Object3D; root: THREE.Group; upper: THREE.Mesh; lower: THREE.Mesh; end: THREE.Mesh; strike: Strike | null; /** 움직이는 팔에 옮겨 붙인 자국 */ welts: { o: THREE.Mesh; at: THREE.Vector3; size: number }[] }

export class HostsView {
  root = new THREE.Group();
  /** 움직이는 팔에 붙은 자국의 자리 (시험에서도 본다) */
  carried: { p: THREE.Vector3; size: number }[] = [];
  private rigs: Rig[] = [];
  private breath: THREE.Object3D[] = [];
  private face!: Face;
  private turning: THREE.Object3D[] = [];
  private bed = new THREE.Group(); private pose0 = '';
  private fuzz: { m: THREE.Object3D; g: Group }[] = [];
  readonly pets: Pet[] = [];
  private loud = 0;
  private locks!: Strands;
  private skin = mat('body', { vertexColors: true, roughness: 0.62, heat: 1 });
  private armSkin = mat('body', { vertexColors: true, roughness: 0.62, heat: 1, welts: ARM_WELTS });

  constructor() {
    let seed = 11; this.bed.matrixAutoUpdate = false; this.root.add(this.bed);
    for (const h of HOSTS) {
      if (h.id !== 'human') { const p = new Pet(h.id as PetId); this.pets.push(p); this.root.add(p.root); continue; }
      const by: Record<string, THREE.Object3D> = {};
      for (const g of h.groups) {
        const o = new THREE.Group(), geo = meshGroup(g), m = new THREE.Mesh(geo, g.id === 'blanket' ? mat('quilt', { heat: 0.45 }) : g.id === 'hair' ? furMaterial(0, HAIR_LONG, 0.2) : g.id === 'head' ? mat('body', { vertexColors: true, roughness: 0.62, heat: 1, vein: 0 }) : this.skin);
        m.castShadow = m.receiveShadow = true; o.add(m);
        if (HAIR[g.id]) { const f = hairs(geo, HAIR[g.id], seed++); o.add(f); this.fuzz.push({ m: f, g }); }
        if (g.id === 'head') { this.face = new Face(g); o.add(this.face.root); }
        if (g.id === 'hair') { // 매니네 털과 같은 방법으로 머리카락을 심는다
          geo.setAttribute('aFur', new THREE.BufferAttribute(new Float32Array(geo.getAttribute('position').count).fill(1), 1));
          for (let i = 1; i <= HAIR_SHELLS; i++) { const f = new THREE.Mesh(geo, furMaterial(i, HAIR_LONG, 0.2, { value: 0 }, HAIR_SHELLS)); f.receiveShadow = true; o.add(f); }
          this.locks = new Strands(m, { count: 26000, tall: HAIR_LONG, wide: 0.034, curl: true, seed: 5, comb: [0, -0.1, 0], cell: 7, parent: o });
        }
        const own = g.frame === HEAD; if (own) { o.matrixAutoUpdate = false; this.turning.push(o); }
        by[g.id] = o; (own ? this.root : this.bed).add(o);
        if (g.id === 'blanket' || g.id === 'torso') this.breath.push(o);
      }
      for (const limb of h.limbs) {
        const p = limbPieces(limb), root = new THREE.Group(), mk = (g: typeof p.upper) => { const m = new THREE.Mesh(meshGroup(g), this.armSkin); m.castShadow = true; root.add(m); return m; };
        root.visible = false; this.root.add(root);
        this.rigs.push({ limb, rest: by[limb.group], root, upper: mk(p.upper), lower: mk(p.lower), end: mk(p.end), strike: null, welts: [] });
      }
    }
  }

  /** 팔이 움직이는 중이면 true (그림자를 다시 그려야 한다) */
  update(sim: Sim, t: number, dt: number, eye: THREE.Vector3): boolean {
    const snore = sim.night.get('snore'), loud = snore ? Math.min(1, snore.t, snore.dur - snore.t) : 0; this.loud += (loud - this.loud) * Math.min(1, dt * 4);
    for (const b of this.breath) b.scale.y = 1 + (0.006 + 0.012 * this.loud) * Math.sin(t * 1.5);
    for (const { m, g: { box: { lo, hi } } } of this.fuzz) m.visible = Math.hypot((lo.x + hi.x) / 2 - eye.x, hi.y - eye.y, (lo.z + hi.z) / 2 - eye.z) < 55;
    this.locks.update(eye, Math.hypot(HEAD.o.x - eye.x, HEAD.o.y - eye.y, HEAD.o.z - eye.z) < 90);
    let moving = false;
    const pose = `${sim.map.id}${HEAD.z.y}`;
    if (pose !== this.pose0) { // 고개를 돌리거나 다른 맵에 눕는다
      this.pose0 = pose; moving = true;
      for (const [o, { o: p, x, y, z }] of [[this.bed, LAID], ...this.turning.map((q) => [q, HEAD])] as [THREE.Object3D, typeof HEAD][]) { o.matrix.makeBasis(new THREE.Vector3(x.x, x.y, x.z), new THREE.Vector3(y.x, y.y, y.z), new THREE.Vector3(z.x, z.y, z.z)).setPosition(p.x, p.y, p.z); o.matrixWorldNeedsUpdate = true; }
    }
    const look = toLocal(HEAD, sim.pos); this.face.update(t, dt, sim.hosts[0].awake > 0, this.loud, X.set(look.x, look.y, look.z));
    for (const p of this.pets) { const h = sim.hosts.find((q) => q.def.id === p.id)!; if (p.update(h, sim.strikes.find((q) => q.host === h), t, dt, eye)) moving = true; }
    for (const r of this.rigs) {
      const s = sim.strikes.find((q) => q.limb === r.limb) ?? null;
      if (!!s !== r.root.visible) moving = true;
      r.root.visible = !!s; r.rest.visible = !s;
      if (s) { moving = true; if (r.strike !== s) this.carry(r, s); this.pose(r, s); } r.strike = s;
    }
    this.carried = this.rigs.flatMap((r) => (r.strike ? r.welts.map((w) => { w.o.updateMatrix(); return { p: w.at.clone().applyMatrix4(w.o.matrix), size: w.size }; }) : [])); fill(ARM_WELTS, this.carried);
    return moving;
  }

  /** 누운 팔의 자국을 때리는 팔의 같은 자리로 옮긴다 */
  private carry(r: Rig, s: Strike) {
    this.pose(r, { ...s, t: 0 }); const g = limbPieces(r.limb), P = [[r.upper, g.upper, r.limb.l1], [r.lower, g.lower, r.limb.l2], [r.end, g.end, 12]] as const;
    r.welts = placed().filter(({ w }) => w.host === 'human' && w.group === r.limb.group).map(({ p, size }) => {
      const best = P.map(([o, q, l]) => { o.updateMatrix(); const at = new THREE.Vector3(p.x, p.y, p.z).applyMatrix4(o.matrix.clone().invert()); return { o, q, at, d: Math.hypot(at.x - THREE.MathUtils.clamp(at.x, 0, l), at.y, at.z) }; }).reduce((a, b) => (b.d < a.d ? b : a)), { at } = best, l = Math.hypot(at.y, at.z) || 1;
      for (let i = 0; i < 4; i++) { const d = sdLocal(best.q, v(at.x, at.y, at.z)); at.y -= (at.y / l) * d; at.z -= (at.z / l) * d; } return { o: best.o, at, size }; });
  }
  private pose(r: Rig, s: Strike) {
    const l = r.limb, from = new THREE.Vector3(l.from.x, l.from.y, l.from.z), rest = new THREE.Vector3(l.rest.x, l.rest.y, l.rest.z), T = new THREE.Vector3(s.target.x, s.target.y, s.target.z);
    const flat = new THREE.Vector3(T.x - from.x, 0, T.z - from.z).normalize(), palm = l.end === 'hand' ? 6.5 : l.end === 'foot' ? 8 : 3;
    const hit = T.clone().addScaledVector(flat, -palm).add(new THREE.Vector3(0, s.air ? 0 : 2.6, 0));
    const lift = l.end === 'hand' ? 26 : 15, hover = hit.clone().add(new THREE.Vector3(0, lift, 0)).addScaledVector(flat, -6);
    const slam = 0.13, w = new THREE.Vector3(), ease = (x: number) => x * x * (3 - 2 * x);
    if (s.t < s.warn - slam) w.lerpVectors(rest, hover, ease(Math.min(1, s.t / (s.warn * 0.6))));
    else if (s.t < s.warn) w.lerpVectors(hover, hit, ((s.t - s.warn + slam) / slam) ** 2);
    else w.lerpVectors(hit, rest, ease(Math.max(0, (s.t - s.warn - 0.25) / 0.45)));
    // 두 마디 역기구학. 조금 모자라면 아래 마디를 늘인다
    const d = w.clone().sub(from), D = Math.max(1, d.length()), max = l.l1 + l.l2, k = D > max * 0.99 ? D / (max * 0.99) : 1, a = l.l1 * k, b = l.l2 * k;
    const cos = THREE.MathUtils.clamp((a * a + D * D - b * b) / (2 * a * D), -1, 1), dir = d.divideScalar(D);
    const side = new THREE.Vector3(0, 1, 0).addScaledVector(dir, -dir.y).normalize();
    const elbow = from.clone().addScaledVector(dir, a * cos).addScaledVector(side, a * Math.sqrt(1 - cos * cos));
    aim(r.upper, from, elbow, k); aim(r.lower, elbow, w, k);
    const tilt = s.t < s.warn - slam ? 0.5 : 0;
    aim(r.end, w, w.clone().add(flat).add(new THREE.Vector3(0, tilt, 0)), 1);
  }
}
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();
function aim(o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, stretch: number) {
  X.subVectors(b, a).normalize(); Z.crossVectors(X, Y.set(0, 1, 0));
  if (Z.lengthSq() < 1e-4) Z.set(0, 0, 1); Z.normalize(); Y.crossVectors(Z, X);
  o.position.copy(a); o.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z)); o.scale.set(stretch, 1, 1);
}
