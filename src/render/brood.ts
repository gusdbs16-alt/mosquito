import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { C } from '../core/config';
import type { Sim } from '../core/sim';
import { rng } from '../core/vec';
import { mat } from './detail';

/** 알 더미가 뜨는 자리. 물 한가운데에서 잰 [x, z, 돌린 각도] */
const PLACES = [[-3.4, -9.2, 0.4], [-10.6, -1.8, 1.9], [-4.6, 4.4, 2.8], [-10, -7.8, 0.9], [-1.2, 8.6, 1.2], [-6.8, 0.6, 2.2]];
const EGGS = 170, MANY = 30;
/** 물 표면 바로 아래 있는 것을 표면에 비쳐 보이게 그린다: 깊이만 1.4cm 앞으로 당긴다 */
function wet(m: THREE.MeshStandardMaterial, bend = '') {
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { before.call(m, s, r); s.uniforms.uT = clock; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT; attribute float seed;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${bend}`)
    .replace('#include <project_vertex>', '#include <project_vertex>\n{ float l=length(mvPosition.xyz); vec4 q=projectionMatrix*vec4(mvPosition.xyz*(1.-min(.4,1.4/l)),1.); gl_Position.z=q.z/q.w*gl_Position.w; }'); };
  m.customProgramCacheKey = () => `wet${bend.length}`; return m;
}
const clock = { value: 0 };
const paint = (g: THREE.BufferGeometry, hex: number) => { const c = new THREE.Color(hex), n = g.getAttribute('position').count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const ball = (r: number, z: number, s: [number, number, number], hex: number) => paint(new THREE.SphereGeometry(r, 14, 10).scale(...s).translate(0, 0, z), hex);

/** 물 위의 알 더미와 그 아래 매달린 장구벌레, 번데기 */
export class BroodView {
  root = new THREE.Group();
  private eggs: THREE.InstancedMesh; private larvae: THREE.InstancedMesh; private pupae: THREE.InstancedMesh; private fresh: THREE.InstancedMesh;
  private spots: { x: number; z: number; a: number; dive: number; r: number }[] = [];
  private of: Sim | null = null; private rafts = -1;

  constructor() {
    const egg = new THREE.CylinderGeometry(0.0075, 0.0125, 0.075, 7).translate(0, 0.03, 0);
    this.eggs = new THREE.InstancedMesh(egg, mat('plain', { color: 0x3a2a20, roughness: 0.45 }), EGGS * PLACES.length); this.fresh = new THREE.InstancedMesh(egg, mat('plain', { color: 0xd8cdb4, roughness: 0.4 }), EGGS);
    // 장구벌레: 꼬리의 숨관을 물 위로 내밀고 머리를 아래로 늘어뜨린다. z가 0이면 숨관 끝
    const body = [ball(0.075, 0.86, [1, 0.9, 0.9], 0x5a4430), ball(0.1, 0.72, [1, 0.85, 0.85], 0x8c7552), ...Array.from({ length: 7 }, (_, i) => ball(0.058 - i * 0.004, 0.58 - i * 0.075, [1, 0.9, 0.85], i % 2 ? 0x7d6848 : 0x94805a)), paint(new THREE.CylinderGeometry(0.014, 0.024, 0.16, 8).rotateX(Math.PI / 2).translate(0, 0.02, 0.06), 0x4a3726),
      ...[-1, 1].map((s) => ball(0.02, 0.88, [1, 1, 1], 0x100a08).translate(s * 0.055, 0.03, 0))];
    const seeds = (m: THREE.InstancedMesh) => { const r = rng(4), a = new Float32Array(MANY).map(() => r()); m.geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(a, 1)); m.frustumCulled = false; this.root.add(m); return m; };
    this.larvae = seeds(new THREE.InstancedMesh(mergeGeometries(body)!, wet(mat('plain', { vertexColors: true, roughness: 0.4 }), 'transformed.x+=.09*sin(uT*(5.+4.*seed)+position.z*5.)*(.25+position.z)*smoothstep(.35,.95,.5+.5*sin(uT*.7+seed*40.));'), MANY));
    // 번데기: 쉼표처럼 웅크린 몸과 두 개의 숨뿔
    const tail = paint(new THREE.TorusGeometry(0.17, 0.045, 10, 20, 2.9).rotateY(Math.PI / 2).translate(0, -0.06, 0.12), 0x5b452e), horn = [-1, 1].map((s) => paint(new THREE.CylinderGeometry(0.02, 0.01, 0.09, 8).translate(s * 0.05, 0.14, -0.02), 0x3a2a1c));
    this.pupae = seeds(new THREE.InstancedMesh(mergeGeometries([ball(0.15, 0, [0.85, 0.9, 1.05], 0x6b5236), ...[-1, 1].map((s) => ball(0.03, -0.1, [1, 1, 1], 0x140d0a).translate(s * 0.09, 0, 0)), tail, ...horn])!, wet(mat('plain', { vertexColors: true, roughness: 0.35 })), MANY));
    for (const m of [this.eggs, this.fresh]) { m.frustumCulled = false; this.root.add(m); }
    const r = rng(8); while (this.spots.length < MANY * 2) { const a = r() * 6.28, q = 3 + r() * 9.4, x = Math.cos(a) * q, z = Math.sin(a) * q; if (Math.hypot(x - 8, z - 3) > 7) this.spots.push({ x, z, a: r() * 6.28, dive: 0, r: r() }); }
  }
  /** 배 모양으로 세워 붙인 알. n개까지만 */
  private raft(m: THREE.InstancedMesh, from: number, x: number, z: number, a: number, n = EGGS) {
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), o = new THREE.Vector3(1, 1, 1); let k = 0;
    for (let row = -5; row <= 5; row++) for (let i = -14; i <= 14 && k < EGGS; i++) { const u = (i + (row & 1) * 0.5) * 0.0225, w = row * 0.0205; if ((u / 0.32) ** 2 + (w / 0.115) ** 2 > 1) continue; const X = Math.cos(a) * u - Math.sin(a) * w, Z = Math.sin(a) * u + Math.cos(a) * w, rise = u * u * 0.6 + w * w * 1.4;
      m.setMatrixAt(from + k, k < n ? M.compose(new THREE.Vector3(x + X, rise, z + Z), q.setFromEuler(e.set(w * 2.2, 0, -u * 0.9)), o) : M.makeScale(0, 0, 0)); k++; }
    for (; k < EGGS; k++) m.setMatrixAt(from + k, M.makeScale(0, 0, 0)); m.instanceMatrix.needsUpdate = true;
  }
  update(sim: Sim, t: number, dt: number) {
    clock.value = t; const W = sim.map.water, b = sim.brood, rafts = Math.min(PLACES.length, b.rafts + sim.flock.rafts); this.root.position.set(W.x, W.y + 0.05, W.z);
    if (this.of !== sim) { this.of = sim; this.rafts = -1; for (const s of this.spots) s.dive = 0; }
    if (this.rafts !== rafts) { this.rafts = rafts; this.eggs.count = rafts * EGGS; for (let i = 0; i < rafts; i++) this.raft(this.eggs, i * EGGS, ...(PLACES[i] as [number, number, number])); }
    this.fresh.visible = sim.laying > 0; if (this.fresh.visible) this.raft(this.fresh, 0, sim.pos.x - W.x, sim.pos.z - W.z + 0.42, 0.2, Math.floor((sim.laying / C.layTime) * EGGS));
    // 그림자가 지나가면 놀라 가라앉았다가 숨을 쉬러 올라온다
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), near = sim.mode === 'fly' && Math.abs(sim.pos.y - W.y) < 14;
    const place = (m: THREE.InstancedMesh, n: number, off: number, size: number, tilt: number) => {
      m.count = Math.min(MANY, n); for (let i = 0; i < m.count; i++) { const s = this.spots[off + i], x = s.x + Math.sin(t * 0.21 + s.r * 30) * 0.7, z = s.z + Math.cos(t * 0.17 + s.r * 50) * 0.7;
        if (near && Math.hypot(W.x + x - sim.pos.x, W.z + z - sim.pos.z) < 7) s.dive = 1.6 + s.r * 2.4; s.dive = Math.max(0, s.dive - dt); const k = Math.min(1, s.dive), g = size * (0.85 + s.r * 0.3) * (1 - 0.62 * k);
        m.setMatrixAt(i, M.compose(new THREE.Vector3(x, -0.05 - k * 0.6, z), q.setFromEuler(e.set(tilt + k * 0.5 * Math.sin(t * 13 + i), s.a + k * Math.sin(t * 9 + i), 0)), new THREE.Vector3(g, g, g))); }
      m.instanceMatrix.needsUpdate = true; };
    place(this.larvae, Math.ceil(b.larvae / 4), 0, 0.22 + 0.62 * b.grow, 0.75); place(this.pupae, Math.ceil(b.pupae / 2), MANY, 0.85, 0);
  }
}
