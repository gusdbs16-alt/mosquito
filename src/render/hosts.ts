import * as THREE from 'three';
import { Group, HEAD, HOSTS, Limb, limbPieces, sdLocal } from '../core/hosts';
import { PetId } from '../core/pets';
import { rng, v } from '../core/vec';
import type { Sim, Strike } from '../core/sim';
import { mat } from './detail';
import { meshGroup } from './nets';
import { Pet } from './pets';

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

/** 얼굴에 그리는 선: 감은 눈과 속눈썹, 눈썹, 입. 살갗 위에 얹는다 */
function faceLines(g: Group): THREE.Group {
  const out = new THREE.Group(), dark = new THREE.MeshStandardMaterial({ color: 0x2c1812, roughness: 0.8 }), brown = new THREE.MeshStandardMaterial({ color: 0x4a281a, roughness: 0.9 }), rose = new THREE.MeshStandardMaterial({ color: 0x7d2f2c, roughness: 0.7 });
  const on = (x: number, y: number, up: number) => { let z = 20; for (let i = 0; i < 60; i++) { const d = sdLocal(g, v(x, y, z)); if (d < 0.01) break; z -= d * 0.8; } return new THREE.Vector3(x, y, z + up); };
  /** 가운데가 굵고 끝이 가는 선 */
  const line = (pts: THREE.Vector3[], r: number, m: THREE.Material, tip = 0.25) => {
    const c = new THREE.CatmullRomCurve3(pts), n = 28, geo = new THREE.TubeGeometry(c, n, 1, 8), p = geo.getAttribute('position'), o = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { const t = Math.floor(i / 9) / n; c.getPointAt(Math.min(1, t), o); const k = r * (tip + (1 - tip) * Math.sin(Math.PI * Math.min(1, t)) ** 0.6); p.setXYZ(i, o.x + (p.getX(i) - o.x) * k, o.y + (p.getY(i) - o.y) * k, o.z + (p.getZ(i) - o.z) * k); }
    out.add(new THREE.Mesh(geo, m));
  };
  for (const s of [-1, 1]) {
    const lid = (t: number) => ({ x: s * (4.5 + (t - 0.5) * 5), y: 1.15 - 1.15 * Math.sin(Math.PI * (0.08 + t * 0.84)) });
    line(Array.from({ length: 9 }, (_, i) => { const q = lid(i / 8); return on(q.x, q.y, 0.06); }), 0.26, dark);
    for (const t of [0.62, 0.78, 0.94]) { const q = lid(t), a = on(q.x, q.y, 0.05), k = 0.55 + t * 0.7; line([a, new THREE.Vector3(a.x + s * 0.45 * k, a.y - 0.6 * k, a.z + 0.45), new THREE.Vector3(a.x + s * 1.05 * k, a.y - 0.75 * k, a.z + 0.55)], 0.12, dark, 0.2); }
    line([0, 0.25, 0.5, 0.75, 1].map((t) => on(s * (2.6 + t * 4.6), 5.3 + Math.sin(Math.PI * (0.15 + t * 0.7)) * 0.9 - t * 0.5, 0.05)), 0.42, brown, 0.35);
  }
  line([-1, -0.6, -0.25, 0, 0.25, 0.6, 1].map((t) => on(t * 2.7, -6.2 + 0.75 * t * t, 0.03)), 0.15, rose);
  return out;
}

interface Rig { limb: Limb; rest: THREE.Object3D; root: THREE.Group; upper: THREE.Mesh; lower: THREE.Mesh; end: THREE.Mesh; strike: Strike | null }

export class HostsView {
  root = new THREE.Group();
  private rigs: Rig[] = [];
  private breath: THREE.Object3D[] = [];
  private fuzz: { m: THREE.Object3D; at: THREE.Vector3 }[] = [];
  readonly pets: Pet[] = [];
  private skin = mat('body', { vertexColors: true, roughness: 0.62, heat: 1 });

  constructor() {
    let seed = 11;
    for (const h of HOSTS) {
      if (h.id !== 'human') { const p = new Pet(h.id as PetId); this.pets.push(p); this.root.add(p.root); continue; }
      const by: Record<string, THREE.Object3D> = {};
      for (const g of h.groups) {
        const o = new THREE.Group(), geo = meshGroup(g), m = new THREE.Mesh(geo, g.id === 'blanket' ? mat('quilt', { heat: 0.45 }) : this.skin);
        m.castShadow = m.receiveShadow = true; o.add(m);
        if (HAIR[g.id]) { const f = hairs(geo, HAIR[g.id], seed++); o.add(f); this.fuzz.push({ m: f, at: new THREE.Vector3((g.box.lo.x + g.box.hi.x) / 2, g.box.hi.y, (g.box.lo.z + g.box.hi.z) / 2) }); }
        if (g.id === 'head') o.add(faceLines(g));
        if (g.frame) { const { o: p, x, y, z } = HEAD; o.matrixAutoUpdate = false; o.matrix.makeBasis(new THREE.Vector3(x.x, x.y, x.z), new THREE.Vector3(y.x, y.y, y.z), new THREE.Vector3(z.x, z.y, z.z)).setPosition(p.x, p.y, p.z); }
        by[g.id] = o; this.root.add(o);
        if (g.id === 'blanket' || g.id === 'torso') this.breath.push(o);
      }
      for (const limb of h.limbs) {
        const p = limbPieces(limb), root = new THREE.Group(), mk = (g: typeof p.upper) => { const m = new THREE.Mesh(meshGroup(g), this.skin); m.castShadow = true; root.add(m); return m; };
        root.visible = false; this.root.add(root);
        this.rigs.push({ limb, rest: by[limb.group], root, upper: mk(p.upper), lower: mk(p.lower), end: mk(p.end), strike: null });
      }
    }
  }

  /** 팔이 움직이는 중이면 true (그림자를 다시 그려야 한다) */
  update(sim: Sim, t: number, dt: number, eye: THREE.Vector3): boolean {
    for (const b of this.breath) b.scale.y = 1 + 0.004 * Math.sin(t * 1.5);
    for (const f of this.fuzz) f.m.visible = f.at.distanceTo(eye) < 55;
    let moving = false;
    for (const p of this.pets) { const h = sim.hosts.find((q) => q.def.id === p.id)!; if (p.update(sim, h, sim.strikes.find((q) => q.host === h), t, dt, eye)) moving = true; }
    for (const r of this.rigs) {
      const s = sim.strikes.find((q) => q.limb === r.limb) ?? null;
      if (!!s !== r.root.visible) moving = true;
      r.root.visible = !!s; r.rest.visible = !s;
      if (s) { moving = true; this.pose(r, s); }
    }
    return moving;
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
