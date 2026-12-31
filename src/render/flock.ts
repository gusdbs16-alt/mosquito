import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { C } from '../core/config';
import type { Sim } from '../core/sim';
import { Mosquito } from './mosquito';
import { lift } from './welts';

/** 모기는 1cm도 안 되어 방 건너에서는 점보다 작다. 멀수록 크게 그려 모습이 보이게 한다 */
export const grown = (d: number) => Math.max(1, (d / C.kinNear) ** C.kinGrow);
const TAG = 260;   // 이름표가 보이는 거리
/** 이름표. 거리와 상관없이 같은 크기로 보인다 */
function tag(text: string, color: string) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d')!;
  x.font = "600 46px 'IBM Plex Sans KR', sans-serif"; x.textAlign = 'center'; x.lineWidth = 9; x.lineJoin = 'round'; x.strokeStyle = 'rgba(8,11,18,.85)'; x.fillStyle = color; x.strokeText(text, 256, 52); x.fillText(text, 256, 52);
  x.beginPath(); x.arc(256, 100, 9, 0, 7); x.stroke(); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, toneMapped: false })); s.scale.set(0.46, 0.115, 1); s.center.set(0.5, 0.22); s.renderOrder = 20; s.visible = false; return s;
}
/** 같은 밤을 나는 다른 모기와 수컷 무리 */
export class FlockView {
  root = new THREE.Group();
  private kin: { bug: Mosquito; tag: THREE.Sprite; name: string }[] = [];
  private males: THREE.InstancedMesh[] = []; private herd = tag('수컷 무리', '#dba04e'); private far: THREE.Points;
  private of: Sim['flock'] | null = null; private up = new THREE.Vector3();

  constructor() {
    // 수컷은 여럿이 함께 보이므로 재질마다 한 덩어리로 합쳐 한 번에 그린다
    const one = new Mosquito({ male: true, layer: 0 }); one.update({ pos: { x: 0, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 }, mode: 'fly', load: 0.05, feeding: false }, Math.PI, 0.3, false); one.root.updateMatrixWorld(true);
    const by = new Map<THREE.Material, THREE.BufferGeometry[]>();
    one.root.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; for (let q: THREE.Object3D | null = m; q; q = q.parent) if (!q.visible) return; const g = m.geometry.clone().applyMatrix4(m.matrixWorld), k = m.material as THREE.Material; (by.get(k) ?? by.set(k, []).get(k)!).push(g); });
    for (const [m, g] of by) { const i = new THREE.InstancedMesh(mergeGeometries(g)!, m, 14); i.frustumCulled = false; this.males.push(i); this.root.add(i); }
    const p = new THREE.BufferGeometry(); p.setAttribute('position', new THREE.BufferAttribute(new Float32Array(14 * 3), 3));
    this.far = new THREE.Points(p, new THREE.PointsMaterial({ color: 0x0b0a0a, size: 2.2, sizeAttenuation: false })); this.far.frustumCulled = false; this.root.add(this.far, this.herd);
  }
  private set(sim: Sim) {
    this.of = sim.flock; for (const k of this.kin) { this.root.remove(k.bug.root, k.tag); k.tag.material.map?.dispose(); k.tag.material.dispose(); }
    this.kin = sim.flock.all.map((k) => { const bug = new Mosquito({ layer: 0 }), name = k.kind === 'daughter' ? `딸 ${k.name}` : k.name, t = tag(name, k.kind === 'daughter' ? '#ffd9a0' : '#ece6d8'); this.root.add(bug.root, t); return { bug, tag: t, name }; });
  }
  update(sim: Sim, t: number, sense: number, eye: THREE.Vector3) {
    if (this.of !== sim.flock) this.set(sim);
    sim.flock.all.forEach((k, i) => {
      const { bug, tag: T } = this.kin[i], d = eye.distanceTo(T.position.set(k.pos.x, k.pos.y, k.pos.z)), big = grown(d), sit = k.mode !== 'fly'; this.up.set(0, 1, 0); if (sit) this.up.set(k.up.x, k.up.y, k.up.z);
      bug.update(k, k.yaw, t + i * 0.37, false); if (k.mode === 'sit') bug.root.position.addScaledVector(this.up, lift(k.pos)); bug.far(big, this.up, !sit || !k.host || k.host.def.id === 'many', k.load); T.position.copy(bug.root.position); T.position.y += 0.5 + 0.55 * (big - 1);
      const near = k.mode === 'dead' ? 0 : Math.min(1, Math.max(0, (TAG - d) / 80)), m = T.material; m.opacity = Math.max(near * 0.8, k.mode === 'dead' ? 0 : sense); T.visible = m.opacity > 0.02; m.depthTest = sense < 0.05 && d > 30; const w = 1 - 0.35 * Math.min(1, Math.max(0, (d - 30) / 120)) * (1 - sense); T.scale.set(0.46 * w, 0.115 * w, 1);
    });
    const F = sim.flock, on = F.males > 0, W = sim.map.swarm, d = Math.hypot(eye.x - W.x, eye.y - W.y, eye.z - W.z), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), P = this.far.geometry.getAttribute('position') as THREE.BufferAttribute;
    this.far.visible = on; for (const m of this.males) m.visible = on;
    if (on) for (let i = 0; i < F.males; i++) { const a = F.male(i, t), b = F.male(i, t + 0.05); P.setXYZ(i, a.x, a.y, a.z); M.compose(new THREE.Vector3(a.x, a.y, a.z), q.setFromAxisAngle(up, Math.atan2(b.x - a.x, b.z - a.z)), one.setScalar(Math.min(C.maleGrow, grown(d)))); for (const m of this.males) m.setMatrixAt(i, M); }
    P.needsUpdate = true; for (const m of this.males) m.instanceMatrix.needsUpdate = true;
    this.herd.position.set(W.x, W.y + C.swarmR * 0.7, W.z); this.herd.material.opacity = on ? Math.max(sense, sim.mated ? 0 : 0.9) : 0; this.herd.visible = this.herd.material.opacity > 0.02;
  }
}
