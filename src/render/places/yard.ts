import * as THREE from 'three';
import { C } from '../../core/config';
import { rng } from '../../core/vec';
import { mat } from '../detail';
import { B, Kit, canvas } from './kit';

/** 한지 바른 띠살문. 안에서 새어 나오는 불빛 */
function doors(k: Kit) {
  const tex = canvas(512, 900, (c) => {
    c.fillStyle = '#ecd9ae'; c.fillRect(0, 0, 512, 900); const g = c.createRadialGradient(256, 500, 40, 256, 500, 560); g.addColorStop(0, 'rgba(255,214,140,.9)'); g.addColorStop(1, 'rgba(150,104,56,.75)'); c.fillStyle = g; c.fillRect(0, 0, 512, 900);
    c.fillStyle = '#2c1a10'; for (let i = 0; i <= 9; i++) c.fillRect(i * 55 + 4, 0, 9, 900); for (const [y, n] of [[60, 5], [400, 7], [780, 5]]) for (let i = 0; i < n; i++) c.fillRect(0, y + i * 22 - n * 11, 512, 8);
    c.lineWidth = 34; c.strokeStyle = '#2c1a10'; c.strokeRect(0, 0, 512, 900); c.fillRect(0, 800, 512, 100);
  });
  k.add(B(366, 142, 0.6), mat('wood', { color: 0x2a1a11 }), -40, 107, -246.9, false); // 문틀
  for (const x of [-190, -128, -72, -8, 48, 112]) k.add(new THREE.PlaneGeometry(56, 128), new THREE.MeshBasicMaterial({ map: tex, color: x === -72 || x === -8 ? 0xb08a58 : 0x3a3d48 }), x, 107, -246.4, false);
  for (const x of [-159, -40, 80]) k.add(new THREE.TorusGeometry(2.4, 0.4, 8, 24), mat('plain', { color: 0x2b2520, metalness: 0.7, roughness: 0.4 }), x + 4, 104, -245.6, false);
  k.lamp = { at: new THREE.Vector3(-40, 104, -222), color: 0xffb463, power: 9000, flicker: 0.05 };
}
/** 골과 등이 이어지는 기와 */
function tiles(k: Kit) {
  const m = mat('stone', { color: 0x363d46, roughness: 0.7 }), rows: [number, number, number, number, number, 'x' | 'z'][] = [];
  const g = new THREE.CylinderGeometry(4.6, 4.6, 1, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);
  for (let x = -262; x <= 182; x += 13) rows.push([x, 249, -194, 176, 4.6, 'z']);
  for (const x of [-294, 294]) for (let z = -254; z <= 254; z += 11) rows.push([x, 132, z, 27, 3.6, 'x']); for (let x = -290; x <= 290; x += 11) rows.push([x, 132, 254, 27, 3.6, 'z']);
  const im = new THREE.InstancedMesh(g, m, rows.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  rows.forEach(([x, y, z, l, r, a], i) => im.setMatrixAt(i, M.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, a === 'z' ? Math.PI / 2 : 0), new THREE.Vector3(l, r / 4.6, r / 4.6)))); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; k.root.add(im);
  const cap = new THREE.InstancedMesh(new THREE.CylinderGeometry(4.6, 4.6, 1.6, 18).rotateX(Math.PI / 2), mat('stone', { color: 0x474f59 }), 35); for (let i = 0; i < 35; i++) cap.setMatrixAt(i, M.makeTranslation(-262 + i * 13, 250, -105.4)); cap.frustumCulled = false; k.root.add(cap); // 수막새
  const rafter = new THREE.InstancedMesh(new THREE.CylinderGeometry(3, 3, 150, 10).rotateX(Math.PI / 2), mat('wood', { color: 0x4a3222 }), 22); for (let i = 0; i < 22; i++) rafter.setMatrixAt(i, M.makeTranslation(-250 + i * 20, 229, -186)); rafter.frustumCulled = false; k.root.add(rafter); // 서까래
  for (const y of [222, 60]) k.add(B(364, y > 100 ? 12 : 3, 9), mat('wood', { color: 0x4a3222 }), -40, y, -166);
}
/** 돌확 옆 개구리. 모기를 바라보다 혀를 내민다 */
function frog(k: Kit) {
  const T = k.map.trap!; if (T.kind !== 'frog') return; const g = new THREE.Group(), skin = mat('spotted', { color: 0x5f8a3a, roughness: 0.35, heat: 0.2 }), pale = mat('plain', { color: 0xcfd6a0, roughness: 0.4, heat: 0.2 }), dark = mat('plain', { color: 0x0f120a, roughness: 0.15, heat: 0.2 }), gold = mat('plain', { color: 0xd9a63a, roughness: 0.25, heat: 0.2 });
  const S = (r: number, m: THREE.Material, x: number, y: number, z: number, a = 1, b = 1, c = 1) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 22), m); o.position.set(x, y, z); o.scale.set(a, b, c); o.castShadow = true; g.add(o); return o; };
  S(5.4, skin, 0, -0.4, -1.2, 1.02, 0.82, 1.12); S(4.2, skin, 0, 1.4, 3, 1.18, 0.78, 1.02); S(4, pale, 0, -0.6, 3.2, 1.08, 0.72, 0.98); const throat = S(2.8, pale, 0, -1.4, 4.6, 1.1, 0.8, 0.8);
  for (const s of [-1, 1]) {
    S(1.75, skin, s * 2.7, 4.2, 3.4); S(1.42, gold, s * 3.05, 4.4, 4.05); S(0.9, dark, s * 3.35, 4.45, 4.85, 1.25, 0.62, 0.6);
    S(3, skin, s * 4.8, -2.4, -2.6, 0.72, 0.9, 1.35); S(1.1, skin, s * 5, -4.8, 1.6, 1, 0.55, 2.4); S(1, skin, s * 3.3, -3, 4.6, 0.9, 2.3, 0.9); for (let i = -1; i <= 1; i++) { S(0.55, skin, s * 3.6 + i * 0.95, -5.1, 6.4 - Math.abs(i) * 0.4, 0.8, 0.6, 1.8); S(0.5, skin, s * 5 + i * 0.95, -5.2, 4.4, 0.8, 0.6, 1.8); }
    S(0.22, dark, s * 0.75, 2.9, 7);
  }
  const lip = new THREE.Mesh(new THREE.TorusGeometry(4.1, 0.13, 8, 40, 2.3), dark); lip.position.set(0, 0.9, 3.15); lip.rotation.set(-Math.PI / 2 + 0.05, 0, Math.PI / 2 - 1.15 + Math.PI); lip.scale.set(1.14, 1.06, 1); g.add(lip);
  g.position.set(T.at.x, 25.4, T.at.z); g.rotation.y = -1.7; k.root.add(g);
  const tongue = new THREE.Group(), pink = mat('plain', { color: 0xe0707a, roughness: 0.3, heat: 0.3 }), rope = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.6, 1, 12).translate(0, 0.5, 0), pink), tip = new THREE.Mesh(new THREE.SphereGeometry(1.2, 18, 14), pink); tongue.add(rope, tip); tongue.visible = false; k.root.add(tongue);
  const mouth = new THREE.Vector3(), to = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  k.tick((t, dt, sim) => {
    const X = sim.trap.tongue, near = sim.trap.level > 0.05 || X, a = near ? Math.atan2(sim.pos.x - T.at.x, sim.pos.z - T.at.z) : -1.7, e = Math.atan2(Math.sin(a - g.rotation.y), Math.cos(a - g.rotation.y)); g.rotation.y += e * Math.min(1, dt * (X ? 9 : 3));
    const sing = sim.night.get('chorus') ? 1 : 0.12; throat.scale.setScalar(0.8 + 0.7 * sing * Math.max(0, Math.sin(t * (sing > 0.5 ? 7 : 2.4)))); g.scale.y = X && X.t < C.frogWarn ? 0.86 : 1;
    const u = X ? (X.t - C.frogWarn + 0.07) / 0.07 : -1, out = X ? (u < 1 ? Math.max(0, u) : Math.max(0, 1 - (X.t - C.frogWarn) / 0.22)) : 0; tongue.visible = out > 0.01;
    if (tongue.visible) { mouth.set(T.at.x + Math.sin(g.rotation.y) * 6.6, 26.3, T.at.z + Math.cos(g.rotation.y) * 6.6); to.set(X!.target.x, X!.target.y, X!.target.z).sub(mouth); const l = to.length() * out; to.normalize(); tongue.position.copy(mouth); tongue.quaternion.setFromUnitVectors(up, to); rope.scale.y = l; tip.position.y = l; }
  });
}
export function yard(k: Kit) {
  k.outdoor({ ground: mat('earth', { color: 0x87714f, roughness: 0.95, vertexColors: true }), hills: '#0a1220', glow: '#2a3a5c', trees: 'round' });
  doors(k); tiles(k); frog(k); k.fireflies(46, [25, 170]); k.foliage('broad', 1500, [0x4f7a35, 0x3f6a2c, 0x638a3e]);
  const P = k.map.human.at, edge = (x: number, z: number) => x > -255 || z > 232 ? Math.min(Math.abs(x + 285), Math.abs(x - 285), Math.abs(z - 246)) : 0;
  k.grass(15000, (x, z) => { const near = edge(x, z), jar = Math.max(Math.abs(x - 218) - 66, Math.abs(z + 150) - 54), basin = Math.hypot(x + 190, z - 120) - 34, tree = Math.hypot(x + 246, z + 70) - 13; return z > -150 && Math.hypot(x - P.x, (z - P.z) * 0.6) > 88 && jar > 0 && basin > 0 && tree > 0 && (near < 16 || jar < 7 || basin < 12 || tree < 26); }, [3, 15], [0x4d6e2f, 0x5f8038, 0x3f5a28]);
  // 주황 감
  const r = rng(6); for (let i = 0; i < 26; i++) { const a = r() * 6.28, b = 0.5 + r() * 0.6; const g = k.add(new THREE.SphereGeometry(3.4, 18, 14), mat('plain', { color: 0xd9772c, roughness: 0.4 }), -232 + Math.cos(a) * 54 * b, 200 + r() * 14 - 8 * b, -78 + Math.sin(a) * 50 * b); g.scale.y = 0.82; }
  // 청사초롱: 붉은 비단과 푸른 비단
  const L = k.map.lamp; for (const [y, c, e] of [[6.4, 0xa83a35, 0xff5a3a], [-7.4, 0x31518c, 0x5a86ff]]) { const m = mat('cloth', { color: c, emissive: e }); k.lit.push({ m, k: 0.9, base: 0.1 }); k.add(new THREE.CylinderGeometry(11.3, 11.3, 13.2, 40, 1, true), m, L.x, L.y + y, L.z); } for (const y of [-14.6, 14.6]) k.add(new THREE.CylinderGeometry(11.8, 11.8, 1.6, 40), mat('wood', { color: 0x3a2418 }), L.x, L.y + y, L.z);
  // 멍석, 고무신, 문고리와 대문 띠
  const straw = k.add(B(120, 0.5, 118), mat('cloth', { color: 0x8f7a50 }), -78, 0.3, 66, false); straw.rotation.y = 0.12;
  for (const x of [-42, -30]) { const s = k.add(new THREE.CapsuleGeometry(4, 13, 6, 16), mat('plain', { color: 0xd9d6cc, roughness: 0.35 }), x, 17.8, -138); s.rotation.set(Math.PI / 2, 0, x === -30 ? 0.15 : 0); s.scale.z = 0.5; }
  for (const x of [127, 173]) { k.add(B(43, 134, 1), mat('wood', { color: 0x5b3c27 }), x, 70, 242.4, false); for (const y of [30, 110]) k.add(B(40, 5, 1), mat('plain', { color: 0x231c18, metalness: 0.7, roughness: 0.45 }), x, y, 241.6, false); } for (const x of [143, 157]) k.add(new THREE.TorusGeometry(4, 0.7, 10, 28), mat('plain', { color: 0x231c18, metalness: 0.7, roughness: 0.4 }), x, 76, 241, false);
  // 돌확의 수련
  const W = k.map.water; for (const [a, q, s] of [[0.4, 16, 6], [2.2, 14, 5], [3.4, 20, 4.4]]) { const g = new THREE.CircleGeometry(s, 28, 0.25, 5.8), m = k.add(g, mat('plain', { color: 0x4a7d3c, side: THREE.DoubleSide, roughness: 0.4 }), W.x + Math.cos(a) * q, W.y + 0.12, W.z + Math.sin(a) * q, false); m.rotation.x = -Math.PI / 2; m.rotation.z = a; }
  for (let i = 0; i < 10; i++) { const p = k.add(new THREE.SphereGeometry(1, 14, 10).scale(0.5, 0.28, 1.5).translate(0, 0, 1.2), mat('plain', { color: 0xf0b6c4, roughness: 0.5 }), W.x + 15, W.y + 1, W.z + 8, false); p.rotation.set(-0.5 - (i % 2) * 0.45, i * 0.63, 0, 'YXZ'); }
}
