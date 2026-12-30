import * as THREE from 'three';
import { fanDir } from '../../core/world';
import { mat } from '../detail';
import { B, Kit, canvas } from './kit';

/** 선풍기 머리: 살망, 날개 */
function fan(k: Kit) {
  const F = k.map.breeze!.at, head = new THREE.Group(), blades = new THREE.Group(), metal = mat('plain', { color: 0x8d8576, metalness: 0.8, roughness: 0.35 }), plastic = mat('plain', { color: 0xc4c9c6, roughness: 0.4 }); head.position.set(F.x, F.y, F.z);
  for (const z of [-4, 4]) for (const r of [4, 8, 11.5, 15]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r * (z > 0 ? 1 : 0.98), 0.22, 6, 48), metal); t.position.z = z * (1 - (r / 15) ** 2 * 0.7); head.add(t); }
  for (let i = 0; i < 20; i++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 13, 5), metal), a = (i / 20) * Math.PI * 2; s.position.set(Math.cos(a) * 8.6, Math.sin(a) * 8.6, 3); s.rotation.z = a - Math.PI / 2; head.add(s); }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 13, 24), plastic); hub.rotation.x = Math.PI / 2; hub.position.z = -4; head.add(hub);
  const blade = new THREE.MeshStandardMaterial({ color: 0x5d8791, transparent: true, opacity: 0.6, side: THREE.DoubleSide, roughness: 0.4 });
  for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.CircleGeometry(13, 14, 0, 1.05), blade); b.rotation.z = (i * Math.PI) / 2; blades.add(b); }
  head.add(blades); k.root.add(head); head.traverse((o) => { o.castShadow = true; });
  k.tick((t) => { const d = fanDir(t); head.lookAt(F.x + d.x, F.y + d.y, F.z + d.z); blades.rotation.z = t * 23; });
}
export function bedroom(k: Kit) {
  k.indoor({ wall: 0x7f8b8c, floor: 0x8a5f3c, curtain: 0x4f6660, net: true }); fan(k);
  for (const [w, h, d, y, c] of [[92, 0.6, 62, 0.25, 0x6b3d3a], [80, 0.7, 51, 0.3, 0xa28a62], [76, 0.8, 47, 0.35, 0x74443e]]) k.add(new THREE.CylinderGeometry(1, 1, h, 72), mat('cloth', { color: c }), 88, y, 72, false).scale.set(w, 1, d);
  // 문, 액자, 콘센트 등, 옷장 문
  const door = mat('panel', { color: 0x8c7a63 }), brass = mat('plain', { color: 0xb59a5a, metalness: 0.8, roughness: 0.3 });
  k.add(B(88, 205, 2), door, 60, 102, 199); k.add(B(64, 70, 1), door, 60, 155, 197.8); k.add(B(64, 80, 1), door, 60, 62, 197.8);
  k.add(new THREE.SphereGeometry(2.6, 18, 12), brass, 24, 98, 195.5);
  k.add(B(1.5, 54, 74), mat('wood', { color: 0x2c211b }), -239, 160, 40);
  const art = new THREE.Mesh(new THREE.PlaneGeometry(68, 48), mat('plain', { color: 0x9a9a9a, map: canvas(680, 480, (c) => { c.fillStyle = '#cfc3a4'; c.fillRect(0, 0, 680, 480); c.fillStyle = '#6f8f86'; c.fillRect(0, 285, 680, 195); c.fillStyle = '#c9683f'; c.beginPath(); c.arc(470, 190, 62, 0, 7); c.fill(); c.fillStyle = '#39525a'; c.beginPath(); c.moveTo(0, 330); c.lineTo(190, 160); c.lineTo(330, 300); c.lineTo(420, 240); c.lineTo(560, 330); c.fill(); }) }));
  art.position.set(-237.5, 160, 40); art.rotation.y = Math.PI / 2; k.root.add(art);
  k.add(B(4, 6, 1.5), new THREE.MeshBasicMaterial({ color: 0xffb873 }), 168, 24, 198.6, false);
  k.add(B(1, 188, 0.6), mat('plain', { color: 0x17100c }), -190, 100, 129.8, false);
  for (const x of [-194, -186]) k.add(B(1.2, 16, 2), brass, x, 100, 129, false);
  // 침대 옆 슬리퍼
  for (const x of [-60, -48]) { const s = k.add(new THREE.CapsuleGeometry(4.4, 15, 6, 16), mat('cloth', { color: 0x59636e }), x, 1.6, -48); s.rotation.set(Math.PI / 2, 0, x === -48 ? 0.18 : 0); s.scale.z = 0.36; }
}
