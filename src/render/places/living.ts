import * as THREE from 'three';
import { C } from '../../core/config';
import { rng } from '../../core/vec';
import { mat } from '../detail';
import { B, Kit, canvas } from './kit';

/** 켜 둔 채 잠든 텔레비전 */
function television(k: Kit) {
  const m = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float t; varying vec2 u; float h(float x){ return fract(sin(x*91.7)*4371.); }
      void main(){ float shot=floor(t/5.), a=h(shot), hill=.34+.09*sin(u.x*5.+shot)+.05*sin(u.x*13.+shot*2.+t*.1); vec3 top=mix(vec3(.16,.3,.62),vec3(.75,.4,.24),a), c=mix(mix(top,vec3(.9,.8,.62),1.-u.y),mix(vec3(.05,.13,.12),vec3(.2,.13,.09),a),smoothstep(hill+.004,hill-.004,u.y));
        float d=length((u-vec2(.25+.5*h(shot+3.),.68))*vec2(1.75,1.)); c+=vec3(1.,.85,.55)*smoothstep(.1,.09,d); c*=.82+.18*sin(u.y*640.); gl_FragColor=vec4(c*.62,1.); }` });
  k.add(new THREE.PlaneGeometry(131, 73), m, 40, 85, -192.4, false); k.add(new THREE.SphereGeometry(0.5, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff3b30 }), 102, 48.5, -192, false);
  k.lamp = { at: new THREE.Vector3(40, 92, -168), color: 0x8fb4ff, power: 15000, flicker: 0.35 }; k.tick((t) => { m.uniforms.t.value = t; });
}
/** 어항 속 금붕어와 물풀 */
function bowl(k: Kit) {
  const { x, y, z } = k.map.water, fish: THREE.Group[] = [];
  k.add(new THREE.CylinderGeometry(15.2, 15.2, 16.5, 48), new THREE.MeshPhysicalMaterial({ color: 0x3d7f95, transparent: true, opacity: 0.35, roughness: 0.05, depthWrite: false }), x, y - 9.4, z, false);
  k.add(new THREE.CylinderGeometry(14.6, 14.6, 1.6, 40), mat('stone', { color: 0xa89a82 }), x, y - 18, z, false);
  for (let i = 0; i < 7; i++) { const s = k.add(new THREE.CapsuleGeometry(0.4, 9 + (i % 3) * 2, 4, 8), mat('plain', { color: 0x3f7d3f }), x - 7 + (i % 4) * 1.6, y - 12, z - 6 + (i % 3) * 2, false); k.tick((t) => { s.rotation.z = 0.16 * Math.sin(t * 0.9 + i); }); }
  for (const [i, c] of [0xf0702c, 0xf4b03c].entries()) {
    const f = new THREE.Group(), m = mat('plain', { color: c, roughness: 0.35, heat: 0.12 }), body = new THREE.Mesh(new THREE.SphereGeometry(1.5, 20, 14), m); body.scale.set(0.62, 0.85, 1.5); f.add(body);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.6, 10), m); tail.scale.x = 0.16; tail.rotation.x = Math.PI / 2; tail.position.z = -2.9; f.add(tail); for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), mat('plain', { color: 0x120c0a, roughness: 0.2 })); e.position.set(s * 0.72, 0.3, 1.35); f.add(e); }
    k.root.add(f); fish.push(f); k.tick((t) => { const a = t * (i ? -0.5 : 0.42) + i * 2, q = 8 - i * 2.5; f.position.set(x + Math.cos(a) * q, y - 9 + i * 3.4 + Math.sin(t * 0.7 + i) * 1.2, z + Math.sin(a) * q); f.rotation.y = Math.atan2(-Math.sin(a) * (i ? -1 : 1), Math.cos(a) * (i ? -1 : 1)); tail.rotation.y = 0.5 * Math.sin(t * 9 + i); });
  }
}
/** 벽과 화분 사이의 거미줄과 거미 */
function web(k: Kit) {
  const T = k.map.trap!; if (T.kind !== 'web') return; const r = rng(3), pts: [THREE.Vector3, THREE.Vector3, number][] = [], n = 15, c = new THREE.Vector3(T.at.x, T.at.y, T.at.z), spoke = Array.from({ length: n }, (_, i) => (i / n) * 6.283 + (r() - 0.5) * 0.16), at = (i: number, q: number) => new THREE.Vector3(c.x + Math.cos(spoke[i % n]) * q, c.y + Math.sin(spoke[i % n]) * q, c.z + (r() - 0.5) * 0.12);
  for (let i = 0; i < n; i++) pts.push([c.clone(), at(i, T.r * (1.06 + r() * 0.12)), 0.05]);
  for (let ring = 0; ring < 15; ring++) for (let i = 0; i < n; i++) { const q = T.r * (0.09 + ring * 0.064), a = at(i, q + (i / n) * 1.7), b = at(i + 1, q + ((i + 1) / n) * 1.7), m = a.clone().lerp(b, 0.5).lerp(c, 0.035); pts.push([a, m, 0.032], [m, b, 0.032]); }
  const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 5), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x9fb4cc, emissiveIntensity: 0.34, transparent: true, opacity: 0.75, roughness: 0.3 }), pts.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  pts.forEach(([a, b, w], i) => { const d = b.clone().sub(a), l = d.length(); im.setMatrixAt(i, M.compose(a.clone().add(b).multiplyScalar(0.5), q.setFromUnitVectors(up, d.divideScalar(l)), new THREE.Vector3(w, l, w))); }); im.frustumCulled = false; k.root.add(im);
  const spider = new THREE.Group(), dark = mat('plain', { color: 0x2a1c16, roughness: 0.6, heat: 0.15 }), belly = new THREE.Mesh(new THREE.SphereGeometry(1.5, 24, 18), dark), head = new THREE.Mesh(new THREE.SphereGeometry(0.85, 20, 14), dark), legs: THREE.Group[] = []; belly.scale.set(0.9, 1.15, 0.8); belly.position.y = 1.7; head.position.y = -0.2; spider.add(belly, head);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshStandardMaterial({ color: 0xf6efe0, roughness: 0.2, emissive: 0x554f44 })); e.position.set(s * 0.32, -0.75, 0.5); spider.add(e);
    for (let i = 0; i < 4; i++) { const g = new THREE.Group(), a = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 2.4, 4, 8), dark), b = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 2.8, 4, 8), dark); a.position.set(s * 1.1, 0.5, 0.5); a.rotation.z = s * -1.1; b.position.set(s * 2.9, 0.1, 0.4); b.rotation.z = s * 0.7; g.add(a, b); g.rotation.z = s * (0.75 - i * 0.5); spider.add(g); legs.push(g); } }
  const nest = new THREE.Vector3(c.x - 17, c.y + 17, c.z + 0.8), p = nest.clone(); k.root.add(spider);
  k.tick((t, dt, sim) => { const s = sim.trap.stuck, to = s ? new THREE.Vector3(sim.pos.x, sim.pos.y + 1, c.z + 0.8) : nest, left = Math.max(0.1, C.webSpider - sim.trap.held), step = s ? Math.min(1, dt / left) : Math.min(1, dt * 0.8), was = p.clone(); p.lerp(to, step); const go = p.distanceTo(was) / Math.max(dt, 1e-3); spider.position.copy(p); spider.scale.setScalar(1.25); if (go > 0.3) spider.rotation.z = Math.atan2(p.y - was.y, p.x - was.x) + Math.PI / 2; legs.forEach((g, i) => { g.rotation.x = Math.min(0.4, go * 0.05) * Math.sin(t * 22 + i * 1.9); }); });
}
export function living(k: Kit) {
  k.indoor({ wall: 0xa39b8a, floor: 0x9a754c, curtain: 0x6f5a4a, net: true }); television(k); bowl(k); web(k); k.leaflets(0x4a7c3e);
  const rug = k.add(B(210, 0.6, 128), mat('cloth', { color: 0x44565c }), -112, 0.3, 24, false); rug.receiveShadow = true; for (const [w, d, c] of [[196, 114, 0xb7a581], [188, 106, 0x4d6268]]) k.add(B(w, 0.7, d), mat('cloth', { color: c }), -112, 0.3 + (w === 188 ? 0.06 : 0), 24, false);
  // 책장의 칸과 책
  const r = rng(8), shelf = mat('panel', { color: 0x3a281d });
  for (let i = 0; i < 5; i++) { const y = 18 + i * 34; k.add(B(56, 32, 1), mat('plain', { color: 0x120c09 }), 258, y + 15, -147.6, false); k.add(B(60, 2.4, 6), shelf, 258, y - 1.5, -147, false);
    for (let x = 234; x < 280;) { const w = 2 + r() * 3.4, h = 17 + r() * 10; if (r() < 0.86) { const b = k.add(B(w, h, 2.5), mat('plain', { color: new THREE.Color().setHSL([0.04, 0.09, 0.55, 0.6, 0.3][Math.floor(r() * 5)], 0.32, 0.24 + r() * 0.2) }), x + w / 2, y + h / 2, -146.4, false); if (r() < 0.12) b.rotation.z = 0.16; } x += w + 0.3; } }
  // 텔레비전 받침의 서랍, 장식장의 문
  for (const x of [-20, 40, 100]) { k.add(B(56, 30, 0.8), mat('panel', { color: 0x5a4130 }), x, 22, -168.6, false); k.add(B(12, 1.4, 1.4), mat('plain', { color: 0xb59a5a, metalness: 0.8, roughness: 0.3 }), x, 32, -167.6, false); }
  for (const z of [40, 100]) k.add(B(0.8, 60, 54), mat('wood', { color: 0xa9784c }), -239.6, 38, z, false);
  // 에어컨의 바람 나오는 곳
  for (let i = 0; i < 6; i++) k.add(B(1.2, 1.6, 30), mat('plain', { color: 0x59605f }), -243.4, 158 - i * 5, -60, false); k.add(B(0.6, 1.2, 6), new THREE.MeshBasicMaterial({ color: 0x7ff0c0 }), -243.6, 120, -60, false);
  // 소파 뒤의 그림 두 점
  for (const [x, w, h, a, b] of [[-30, 62, 82, '#c9b68e', '#7c4a35'], [70, 90, 62, '#a9b3a4', '#2f4a4c']] as const) { k.add(B(w + 5, h + 5, 1.6), mat('wood', { color: 0x2c211b }), x, 158, 209, false); const p = k.add(new THREE.PlaneGeometry(w, h), mat('plain', { color: 0x9a9a9a, map: canvas(512, 512, (c) => { c.fillStyle = a; c.fillRect(0, 0, 512, 512); c.fillStyle = b; c.beginPath(); c.ellipse(256, 420, 250, 170, 0, 0, 7); c.fill(); c.fillStyle = '#d98f4a'; c.beginPath(); c.arc(340, 150, 52, 0, 7); c.fill(); }) }), x, 158, 208, false); p.rotation.y = Math.PI; }
  const door = mat('panel', { color: 0xa39580 }); k.add(B(84, 205, 2), door, 180, 102, -209); for (const [h, y] of [[72, 158], [84, 62]]) k.add(B(60, h, 1), door, 180, y, -207.6); k.add(new THREE.SphereGeometry(2.6, 18, 12), mat('plain', { color: 0xb59a5a, metalness: 0.8, roughness: 0.3 }), 146, 98, -206);
  // 탁자 위 리모컨, 바닥의 공
  const remote = k.add(B(4, 1.4, 14), mat('plain', { color: 0x1c1e22, roughness: 0.5 }), 92, 42.7, 28); remote.rotation.y = 0.5; k.add(new THREE.SphereGeometry(4, 24, 18), mat('cloth', { color: 0xb8502e }), -6, 4, -120);
}
