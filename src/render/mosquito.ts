import * as THREE from 'three';
import type { Bug } from '../core/flock';
import { facing } from '../core/vec';

/** 길이 0.6cm쯤의 모기. 앞은 +z, 위는 +y, 발끝 높이는 -0.33 */
export class Mosquito {
  root = new THREE.Group();
  /** 1인칭에서 눈앞에 보이는 침. 카메라에 붙어 움직인다 */
  own = new THREE.Group();
  private lit: [THREE.MeshStandardMaterial, number][] = []; private film: THREE.MeshStandardMaterial[] = [];
  private belly: THREE.Mesh; private bellyMat = new THREE.MeshStandardMaterial({ color: 0x3a2f2a, roughness: 0.35, transparent: true, opacity: 0.94 });
  private wings: THREE.Mesh[] = []; private legs = new THREE.Group(); private hang = new THREE.Group(); private snout = new THREE.Group(); private headBits = new THREE.Group(); private body: THREE.Object3D[] = []; private front = new THREE.Group();
  /** layer 1은 1인칭에서 따로 그리는 내 몸. 다른 모기는 방과 함께 0에 그린다 */
  constructor({ male = false, layer = 1 } = {}) {
    const dark = new THREE.MeshStandardMaterial({ color: 0x2b2320, roughness: 0.55 }), pale = new THREE.MeshStandardMaterial({ color: 0xc9bda8, roughness: 0.6 }), eye = new THREE.MeshStandardMaterial({ color: 0x1b3a33, roughness: 0.18, metalness: 0.5 });
    const ball = (m: THREE.Material, r: number, x: number, y: number, z: number, s: [number, number, number] = [1, 1, 1]) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), m); o.position.set(x, y, z); o.scale.set(...s); return o; };
    this.root.add(ball(dark, 0.085, 0, 0.03, 0, [0.85, 1, 1.15]));
    for (const x of [-0.03, 0.03]) this.root.add(ball(pale, 0.014, x, 0.112, 0.01, [0.5, 0.4, 4]));
    this.headBits.add(ball(dark, 0.045, 0, -0.005, 0.125), ball(eye, 0.036, 0.03, 0.008, 0.135), ball(eye, 0.036, -0.03, 0.008, 0.135));
    this.root.add(this.headBits);
    this.belly = ball(this.bellyMat, 0.06, 0, -0.03, -0.2, [0.75, 0.75, 2.6]); this.root.add(this.belly);
    for (let i = 0; i < 5; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.98 - Math.abs(i - 2) * 0.1, 0.05, 6, 24), pale); r.scale.set(0.06, 0.06, 0.02); r.position.set(0, 0, 0); r.position.z = 0; const w = new THREE.Group(); w.add(r); r.position.z = (i - 2) * 0.022; this.belly.add(w); }
    const tube = (pts: number[][], r: number, m: THREE.Material) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...(p as [number, number, number]))), false, 'catmullrom', 0.15), 24, r, 6), m);
    this.snout.position.set(0, -0.015, 0.16); this.snout.add(tube([[0, 0, 0], [0, -0.004, 0.17], [0, -0.01, 0.34]], 0.0065, dark)); this.root.add(this.snout);
    for (const s of [-1, 1]) {
      this.headBits.add(tube([[s * 0.018, 0.02, 0.165], [s * 0.05, 0.05, 0.24], [s * 0.1, 0.045, 0.31]], 0.0028, dark));
      // 수컷: 날개 소리를 듣는 깃털 같은 더듬이와 털 난 수염
      if (male) { for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { const u = 0.1 + i * 0.085, a = (j / 9) * 6.28, l = 0.075 * Math.sin(Math.min(1, u * 1.5) * 1.57) * (1.15 - u * 0.75), c = [s * (0.018 + 0.082 * u), 0.02 + 0.03 * Math.sin(u * 2.4), 0.165 + 0.145 * u]; this.headBits.add(tube([c, [c[0] + Math.cos(a) * l, c[1] + Math.sin(a) * l, c[2] + 0.035]], 0.0011, dark)); } this.headBits.add(tube([[s * 0.02, -0.01, 0.16], [s * 0.035, 0, 0.34], [s * 0.055, 0.03, 0.47]], 0.006, dark)); }
    }
    for (const s of [-1, 1]) for (const [z, reach, lift] of [[0.05, 0.27, 0.16], [0.0, 0.05, 0.19], [-0.05, -0.3, 0.27]]) {
      (reach > 0.1 ? this.front : this.legs).add(tube([[s * 0.05, -0.03, z], [s * 0.2, lift - 0.03, z + reach * 0.45], [s * 0.31, -0.2, z + reach * 0.85], [s * 0.37, -0.34, z + reach * 1.15]], 0.0078, dark));
      (reach > 0.1 ? this.front : this.legs).add(ball(pale, 0.012, s * 0.2, lift - 0.03, z + reach * 0.45));
      this.hang.add(tube([[s * 0.05, -0.03, z], [s * 0.13, 0.02, z + reach * 0.35], [s * 0.15, -0.16, z + reach * 0.5 - 0.06], [s * 0.13, -0.3, z + reach * 0.5 - 0.16]], 0.0078, dark));
    }
    this.body = [...this.root.children].filter((o) => o !== this.snout);
    this.root.add(this.legs, this.hang, this.front);
    const mine = tube([[0, 0, 0], [0, 0.004, -0.2], [0, 0, -0.42]], 0.005, dark); mine.position.set(0, -0.19, -0.08); this.own.add(mine);
    for (const o of [this.root, this.own]) o.traverse((c) => c.layers.set(layer));
    const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.bezierCurveTo(0.1, 0.075, 0.36, 0.08, 0.42, 0); shape.bezierCurveTo(0.38, -0.055, 0.12, -0.05, 0, 0);
    this.lit = [[dark, 0x8a7660], [pale, 0xe8dcc4]];
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.ShapeGeometry(shape, 12), new THREE.MeshStandardMaterial({ color: 0xcfe0e6, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false, roughness: 0.2 }));
      this.film.push(m.material as THREE.MeshStandardMaterial); m.position.set(s * 0.035, 0.095, 0); m.layers.set(layer); m.userData = { s, i }; m.rotation.order = 'YZX'; this.wings.push(m); this.root.add(m);
    }
  }
  /** 다른 모기: 멀면 k배로 크게 그리고 발끝은 제자리에 둔다. 어두운 곳에서는 밝게(light), 밝은 살과 털 위에서는 어둡게 그려 윤곽이 선다 */
  far(k: number, up: THREE.Vector3, light: boolean, load: number) {
    this.root.scale.setScalar(k); this.root.position.addScaledVector(up, 0.33 * (k - 1)); const g = light ? 0.3 + 0.5 * Math.min(1, (k - 1) / 2) : 0.02;
    for (const [m, c] of this.lit) { m.emissive.setHex(c); m.emissiveIntensity = g; } this.bellyMat.emissive.setRGB(0.1 + 0.35 * load, 0.07 * (1 - load), 0.05 * (1 - load)); this.bellyMat.emissiveIntensity = 1;
    for (const m of this.film) { m.emissive.setHex(0xbfd4e6); m.emissiveIntensity = 0.7; m.opacity = 0.34 + (light ? 0.26 : 0) * Math.min(1, (k - 1) / 6); }
  }
  update(sim: Bug, yaw: number, t: number, fp: boolean) {
    const f = facing(yaw, 0), up = new THREE.Vector3(0, 1, 0), F = new THREE.Vector3(f.x, f.y, f.z), sit = sim.mode !== 'fly';
    if (sit) up.set(sim.up.x, sim.up.y, sim.up.z);
    F.addScaledVector(up, -F.dot(up)); if (F.lengthSq() < 0.01) F.set(0, 1, 0).addScaledVector(up, -up.y); F.normalize();
    const X = new THREE.Vector3().crossVectors(up, F); this.root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, up, F));
    this.root.position.set(sim.pos.x, sim.pos.y, sim.pos.z);
    for (const o of this.body) o.visible = !fp;
    this.legs.visible = sit && !fp; this.front.visible = sit; this.hang.visible = !sit && !fp;
    const k = sim.load, g = 1 + k * 1.15; this.belly.scale.set(0.75 * g, 0.75 * g, 2.6 * (1 + k * 0.28)); this.belly.position.set(0, -0.03 - k * 0.035, -0.2 - k * 0.03);
    this.bellyMat.color.setRGB(0.05 + k * 0.42, 0.035 - k * 0.02, 0.028 - k * 0.012); this.bellyMat.emissive.setRGB(0.09 * k, 0, 0);
    const drink = sim.feeding ? 1 : 0; this.snout.rotation.x += ((sit ? 0.45 + drink * 0.8 : 0.12) - this.snout.rotation.x) * 0.15;
    this.snout.visible = !fp; this.own.visible = fp;
    const mine = this.own.children[0]; mine.rotation.x += ((sit ? (sim.feeding ? -0.12 : 0.1) : 0.3) - mine.rotation.x) * 0.15; mine.position.z = -0.08 - (sim.feeding ? 0.05 + 0.008 * Math.sin(t * 9) : 0);
    for (const w of this.wings) {
      const { s, i } = w.userData as { s: number; i: number };
      if (sit) { w.visible = i === 0 && !fp; w.rotation.set(Math.PI / 2, s > 0 ? 1.25 : Math.PI - 1.25, 0); }
      else { w.visible = !fp; const a = Math.sin(t * 95 + i * 1.6) * 0.75; w.rotation.set(Math.PI / 2, s > 0 ? 0.15 : Math.PI - 0.15, a * s * (s > 0 ? 1 : -1)); }
    }
  }
}
