import * as THREE from 'three';
import { Limb, HOSTS, limbPieces } from '../core/hosts';
import { rng } from '../core/vec';
import type { Sim, Strike } from '../core/sim';
import { mat } from './detail';
import { meshGroup } from './nets';

interface HairSpec { n: number; long: number; wide: number; lift: number; w: 0 | 2; colors: number[]; heat: number }
const HAIR: Record<string, HairSpec> = {
  armL: { n: 900, long: 1.1, wide: 0.022, lift: 0.5, w: 0, colors: [0x1c1310], heat: 0.5 }, armR: { n: 900, long: 1.1, wide: 0.022, lift: 0.5, w: 0, colors: [0x1c1310], heat: 0.5 },
  legL: { n: 1500, long: 1.4, wide: 0.028, lift: 0.55, w: 0, colors: [0x1c1310], heat: 0.5 }, legR: { n: 1500, long: 1.4, wide: 0.028, lift: 0.55, w: 0, colors: [0x1c1310], heat: 0.5 },
  head: { n: 1400, long: 0.35, wide: 0.012, lift: 0.8, w: 0, colors: [0x5a3b2e], heat: 0.7 },
  hair: { n: 14000, long: 5.5, wide: 0.07, lift: 0.16, w: 2, colors: [0x0d0a0a, 0x17110f, 0x201713], heat: 0.35 },
  body: { n: 30000, long: 2.8, wide: 0.14, lift: 0.3, w: 2, colors: [0xa8733c, 0xc08a4c, 0x8d5c2c, 0xd0a266], heat: 0.6 },
  dogHead: { n: 9000, long: 1.3, wide: 0.09, lift: 0.28, w: 2, colors: [0xa8733c, 0xc08a4c, 0x8d5c2c, 0xd0a266], heat: 0.7 },
  pawL: { n: 3000, long: 1.4, wide: 0.1, lift: 0.3, w: 2, colors: [0xa8733c, 0xc08a4c, 0xd0a266], heat: 0.7 }, pawR: { n: 3000, long: 1.4, wide: 0.1, lift: 0.3, w: 2, colors: [0xa8733c, 0xc08a4c, 0xd0a266], heat: 0.7 },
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
    flow.set(s.long > 5 ? -1 : 1, -0.35, (r() - 0.5) * 0.7).addScaledVector(n, -flow.dot(n)).normalize();
    flow.addScaledVector(n, s.lift * (0.7 + r() * 0.7)).normalize();
    q.setFromUnitVectors(up, flow);
    const l = s.long * (0.6 + r() * 0.6);
    m.setMatrixAt(k, M.compose(a, q, c.set(s.wide, l, s.wide)));
    m.setColorAt(k, col.setHex(s.colors[Math.floor(r() * s.colors.length)]));
  }
  m.receiveShadow = true; m.computeBoundingSphere();
  return m;
}

interface Rig { limb: Limb; rest: THREE.Object3D; root: THREE.Group; upper: THREE.Mesh; lower: THREE.Mesh; end: THREE.Mesh; strike: Strike | null }

export class HostsView {
  root = new THREE.Group();
  private rigs: Rig[] = [];
  private breath: { m: THREE.Object3D; k: number }[] = [];
  private skin = mat('body', { vertexColors: true, roughness: 0.62, heat: 1 });

  constructor() {
    let seed = 11;
    for (const h of HOSTS) {
      const by: Record<string, THREE.Object3D> = {};
      for (const g of h.groups) {
        const o = new THREE.Group(), geo = meshGroup(g), m = new THREE.Mesh(geo, this.skin);
        m.castShadow = m.receiveShadow = true; o.add(m);
        if (HAIR[g.id]) o.add(hairs(geo, HAIR[g.id], seed++));
        by[g.id] = o; this.root.add(o);
        if (g.id === 'blanket' || g.id === 'torso' || g.id === 'body') this.breath.push({ m: o, k: h.heart });
      }
      for (const limb of h.limbs) {
        const p = limbPieces(limb), root = new THREE.Group(), mk = (g: typeof p.upper) => { const m = new THREE.Mesh(meshGroup(g), this.skin); m.castShadow = true; root.add(m); return m; };
        root.visible = false; this.root.add(root);
        this.rigs.push({ limb, rest: by[limb.group], root, upper: mk(p.upper), lower: mk(p.lower), end: mk(p.end), strike: null });
      }
    }
  }

  /** 팔이 움직이는 중이면 true (그림자를 다시 그려야 한다) */
  update(sim: Sim, t: number): boolean {
    for (const b of this.breath) b.m.scale.y = 1 + 0.004 * Math.sin(t * (b.k > 60 ? 2.2 : 1.5));
    let moving = false;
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
