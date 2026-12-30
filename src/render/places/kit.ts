import * as THREE from 'three';
import type { GameMap } from '../../core/maps';
import type { Sim } from '../../core/sim';
import { rng } from '../../core/vec';
import { mat } from '../detail';

export const canvas = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
  const e = document.createElement('canvas'); e.width = w; e.height = h; draw(e.getContext('2d')!);
  const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
};
export const B = (a: number, b: number, c: number) => new THREE.BoxGeometry(a, b, c);
/** 등이 켜질 때 함께 밝아지는 재질 */
export interface Lit { m: THREE.MeshStandardMaterial; k: number; base: number }

/** 맵을 꾸미는 도구. 여기서 놓는 것은 보이기만 하고 부딪히지 않으므로, 몸이 닿을 만한 것은 core/maps에 적는다 */
export class Kit {
  root = new THREE.Group();
  lit: Lit[] = [];
  curtains: THREE.Group[] = [];
  /** 밤하늘. 번개와 새벽빛을 받는다 */
  sky!: THREE.MeshBasicMaterial;
  ticks: ((t: number, dt: number, sim: Sim, eye: THREE.Vector3) => void)[] = [];
  /** 늘 켜져 있는 작은 빛 */
  lamp = { at: new THREE.Vector3(168, 24, 190), color: 0xff9c55, power: 11000, flicker: 0 };
  constructor(readonly map: GameMap) {}

  add(g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, shadow = true) {
    const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; this.root.add(o); return o;
  }
  tick(f: Kit['ticks'][number]) { this.ticks.push(f); }

  /** 벽, 바닥, 천장, 걸레받이, 창밖 하늘과 커튼 */
  indoor(o: { wall: number; floor: number; curtain: number; net: boolean }) {
    const { x, y, z } = this.map.size, W = this.map.window!, T = 12, wall = mat('plaster', { color: o.wall, shadowSide: THREE.DoubleSide }); // 구석에서 달빛이 새지 않게
    this.add(B(x * 2 + 40, T, z * 2 + 40), mat('floor', { color: o.floor, roughness: 0.5 }), 0, -T / 2, 0);
    this.add(B(x * 2 + 40, T, z * 2 + 40), mat('plaster', { color: 0x8f9392, shadowSide: THREE.DoubleSide }), 0, y + T / 2, 0);
    // 이음새로 달빛이 새지 않게 서로 겹친다
    this.add(B(T, y + 20, z * 2 + 24), wall, -x - T / 2, y / 2, 0); this.add(B(x * 2 + 24, y + 20, T), wall, 0, y / 2, -z - T / 2); this.add(B(x * 2 + 24, y + 20, T), wall, 0, y / 2, z + T / 2);
    const wx = x + T / 2, zm = (W.z0 + W.z1) / 2, zw = W.z1 - W.z0, h = W.y1 - W.y0, ym = (W.y0 + W.y1) / 2;
    this.add(B(T, W.y0, z * 2), wall, wx, W.y0 / 2, 0); this.add(B(T, y - W.y1, z * 2), wall, wx, (y + W.y1) / 2, 0);
    this.add(B(T, h, W.z0 + z), wall, wx, ym, (-z + W.z0) / 2); this.add(B(T, h, z - W.z1), wall, wx, ym, (z + W.z1) / 2);
    const trim = mat('wood', { color: 0xb5aa98 });
    for (const dy of [W.y0, W.y1]) this.add(B(T + 3, 4, zw + 8), trim, wx, dy, zm);
    for (const dz of [W.z0, W.z1]) this.add(B(T + 3, h, 4), trim, wx, ym, dz);
    this.add(B(3, h, 4), trim, wx + 3, ym, zm);
    for (const [w, d, px, pz] of [[x * 2, 1.4, 0, -z + 0.7], [x * 2, 1.4, 0, z - 0.7], [1.4, z * 2, -x + 0.7, 0], [1.4, z * 2, x - 0.7, 0]]) if (W.y0 > 9 || px <= 0) this.add(B(w, 9, d), trim, px, 4.5, pz, false);
    const r = rng(5);
    this.sky = new THREE.MeshBasicMaterial({ fog: false, map: canvas(1800, 1040, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 1040); g.addColorStop(0, '#0b1326'); g.addColorStop(0.55, '#1d2c4a'); g.addColorStop(1, '#33425c'); c.fillStyle = g; c.fillRect(0, 0, 1800, 1040);
      for (let i = 0; i < 220; i++) { c.fillStyle = `rgba(225,232,255,${0.2 + r() * 0.6})`; c.fillRect(r() * 1800, r() * 560, 1.6, 1.6); }
      c.fillStyle = '#f1ead6'; c.beginPath(); c.arc(760, 300, 38, 0, 7); c.fill(); c.fillStyle = 'rgba(190,180,160,.5)'; for (const [a, b, s] of [[748, 290, 9], [774, 312, 7], [764, 280, 5]]) { c.beginPath(); c.arc(a, b, s, 0, 7); c.fill(); }
      for (let a = 0; a < 1800;) { const w = 60 + r() * 130, q = 200 + r() * 240; c.fillStyle = '#0c121d'; c.fillRect(a, 1040 - q, w, q);
        for (let i = a + 12; i < a + w - 14; i += 22) for (let b = 1040 - q + 16; b < 1030; b += 28) if (r() < 0.09) { c.fillStyle = r() < 0.7 ? '#d9a860' : '#9db6c9'; c.fillRect(i, b, 9, 13); } a += w + 4; }
    }) });
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(1000, 577), this.sky); sky.position.set(x + 380, 190, zm); sky.rotation.y = -Math.PI / 2; this.root.add(sky);
    if (o.net) { // 방충망. 들어온 구멍이 찢어져 있다
      const S = this.map.spawn, H = Math.round((2048 * h) / zw), net = canvas(2048, H, (c) => {
        c.strokeStyle = 'rgba(150,160,165,.5)'; c.lineWidth = 1.3; c.beginPath();
        for (let i = 0; i < 2048; i += 11) { c.moveTo(i, 0); c.lineTo(i, H); } for (let i = 0; i < H; i += 11) { c.moveTo(0, i); c.lineTo(2048, i); } c.stroke();
        const cx = ((S.z - W.z0) / zw) * 2048, cy = ((W.y1 - S.y) / h) * H; c.globalCompositeOperation = 'destination-out'; c.beginPath();
        for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.28, q = 62 + r() * 46; c.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } c.fill();
      });
      const s = new THREE.Mesh(new THREE.PlaneGeometry(zw, h), new THREE.MeshBasicMaterial({ map: net, transparent: true, side: THREE.DoubleSide, depthWrite: false, color: 0x8892a0 })); s.position.set(x + 1, ym, zm); s.rotation.y = -Math.PI / 2; this.root.add(s);
    }
    const cloth = mat('cloth', { color: o.curtain, side: THREE.DoubleSide }), top = W.y1 + 15, long = Math.min(165, top - 4) + (W.y0 < 20 ? 55 : 0);
    for (const [z0, dir] of [[W.z0 - 22, 1], [W.z1 + 22, -1]]) {
      const g = new THREE.PlaneGeometry(34, long, 90, 1), p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 0.95) * 2.1); g.computeVertexNormals();
      const m = this.add(g, cloth, 0, -long / 2 - 1.5, 0), hang = new THREE.Group(); m.rotation.y = -Math.PI / 2; hang.position.set(x - 5, top, z0 + dir * 8); hang.add(m); this.root.add(hang); this.curtains.push(hang);
    }
    const rod = this.add(new THREE.CylinderGeometry(1, 1, zw + 70, 12), mat('plain', { color: 0x6d6557, metalness: 0.6, roughness: 0.4 }), x - 5, top, zm); rod.rotation.x = Math.PI / 2;
  }

  /** 별과 달, 멀리 산등성이, 땅 */
  outdoor(o: { ground: THREE.Material; hills: string; glow: string; trees: 'cone' | 'round' }) {
    const r = rng(9);
    this.sky = new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, map: canvas(4096, 2048, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 1024); g.addColorStop(0, '#060a18'); g.addColorStop(0.6, '#101b36'); g.addColorStop(1, o.glow); c.fillStyle = g; c.fillRect(0, 0, 4096, 2048);
      for (let i = 0; i < 2600; i++) { const u = r(), y = Math.sqrt(r()) * 1000, a = 0.15 + r() ** 3 * 0.85, s = 0.55 + r() ** 5 * 1.25; c.fillStyle = `rgba(${215 + r() * 40},${225 + r() * 25},255,${a})`; c.beginPath(); c.arc(u * 4096, y, s, 0, 7); c.fill(); }
      c.filter = 'blur(26px)'; for (let i = 0; i < 150; i++) { const u = i / 150; c.fillStyle = `rgba(150,170,220,${0.05 + 0.05 * r()})`; const y = 420 + Math.sin(u * 6.2832 + 1) * 260 + (r() - 0.5) * 120, s = 40 + r() * 60; for (const w of [-4096, 0, 4096]) { c.beginPath(); c.arc(u * 4096 + w, y, s, 0, 7); c.fill(); } } c.filter = 'none'; // 은하수
      for (const [y, h, k] of [[985, 90, 1], [1005, 60, 0.6]]) { c.fillStyle = o.hills; c.globalAlpha = 1.6 - k; c.beginPath(); c.moveTo(0, 2048); for (let x = 0; x <= 4096; x += 16) { const a = (x / 4096) * 6.283; c.lineTo(x, y - h * (0.5 + 0.28 * Math.sin(a * 3 + k * 9) + 0.16 * Math.sin(a * 7 + k * 4) + 0.06 * Math.sin(a * 23))); } c.lineTo(4096, 2048); c.fill(); } c.globalAlpha = 1;
    }) });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(980, 48, 32), this.sky); this.root.add(dome);
    const moon = new THREE.Mesh(new THREE.CircleGeometry(30, 40), new THREE.MeshBasicMaterial({ color: 0xfff6dc, fog: false })); moon.position.set(760, 500, -265).multiplyScalar(1); moon.lookAt(0, 60, 0); this.root.add(moon);
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, map: canvas(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 10, 64, 64, 64); g.addColorStop(0, 'rgba(210,220,255,.5)'); g.addColorStop(1, 'rgba(160,180,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }) })); halo.position.copy(moon.position).multiplyScalar(0.995); halo.lookAt(0, 60, 0); this.root.add(halo);
    // 땅은 멀어질수록 어둠에 묻힌다
    const g = new THREE.RingGeometry(0, 970, 72, 40), p = g.getAttribute('position'), c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const q = Math.min(1, Math.max(0, (Math.hypot(p.getX(i), p.getY(i)) - 330) / 260)), k = 1 - 0.86 * q * q * (3 - 2 * q); c.set([k * (1 - 0.3 * q), k, k * (1 + 0.2 * q)], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const ground = this.add(g, o.ground, 0, 0, 0, false); ground.rotation.x = -Math.PI / 2; this.woods(o.trees);
  }
  /** 멀리 둘러선 나무의 그림자 */
  private woods(kind: 'cone' | 'round') {
    const r = rng(17), n = 260, m = new THREE.InstancedMesh(kind === 'cone' ? new THREE.ConeGeometry(1, 3.4, 9, 1).translate(0, 1.7, 0) : new THREE.IcosahedronGeometry(1, 2).translate(0, 0.8, 0), mat('plain', { color: 0x1a2a20, roughness: 1 }), n), M = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < n; i++) { const a = r() * 6.283, d = 520 + r() * 340, s = 26 + r() * 34; m.setMatrixAt(i, M.compose(new THREE.Vector3(Math.cos(a) * d, -4, Math.sin(a) * d), q, new THREE.Vector3(s, s * (0.9 + r() * 0.5), s))); } m.frustumCulled = false; this.root.add(m);
  }
  /** 풀. keep이 거짓인 곳에는 심지 않는다 */
  grass(n: number, keep: (x: number, z: number) => boolean, tall: [number, number], colors: number[]) {
    const r = rng(21), { x, z } = this.map.size, g = new THREE.ConeGeometry(1, 1, 3, 3, true).translate(0, 0.5, 0), p = g.getAttribute('position'), c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, p.getZ(i) * 0.4 + y * y * 9); c.fill(0.45 + 0.65 * y, i * 3, i * 3 + 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals();
    const m = new THREE.InstancedMesh(g, mat('plain', { roughness: 0.8, vertexColors: true, side: THREE.DoubleSide }), n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color(); let k = 0;
    for (let i = 0; i < n * 3 && k < n; i++) { const a = (r() * 2 - 1) * x, b = (r() * 2 - 1) * z; if (!keep(a, b)) continue; const h = tall[0] + r() ** 2 * (tall[1] - tall[0]), w = 0.16 + r() * 0.14; m.setMatrixAt(k, M.compose(new THREE.Vector3(a, 0, b), q.setFromEuler(e.set((r() - 0.5) * 0.7, r() * 6.28, (r() - 0.5) * 0.7)), new THREE.Vector3(w, h, w))); m.setColorAt(k++, col.setHex(colors[Math.floor(r() * colors.length)]).multiplyScalar(0.8 + r() * 0.4)); }
    m.count = k; m.receiveShadow = true; m.frustumCulled = false; this.root.add(m);
  }
  /** 나무의 잎덩이에 잎을 붙인다 */
  foliage(kind: 'broad' | 'needle', per: number, colors: number[]) {
    const r = rng(33), blobs = this.map.solids.flatMap((o) => (o.look === 'leaf' && o.s.k === 'ell' ? [o.s] : [])), n = blobs.length * per;
    const g = kind === 'broad' ? new THREE.CircleGeometry(1, 6).scale(0.62, 1, 1) : new THREE.ConeGeometry(0.34, 2, 4, 1, true);
    const m = new THREE.InstancedMesh(g, mat('plain', { roughness: 0.75, side: THREE.DoubleSide }), n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, kind === 'broad' ? 0 : 1, kind === 'broad' ? 1 : 0), d = new THREE.Vector3(), col = new THREE.Color(); let k = 0;
    for (const s of blobs) for (let i = 0; i < per; i++) {
      const a = r() * 6.283, u = r() * 2 - 1, w = Math.sqrt(1 - u * u); d.set(Math.cos(a) * w, u, Math.sin(a) * w); const lift = kind === 'broad' ? 0.94 + r() * 0.12 : 0.97 + r() * 0.1;
      const at = new THREE.Vector3(s.c.x + d.x * s.r.x * lift, s.c.y + d.y * s.r.y * lift, s.c.z + d.z * s.r.z * lift); d.x += (r() - 0.5) * 1.1; d.y += (r() - 0.5) * 0.9 - 0.45; d.z += (r() - 0.5) * 1.1; q.setFromUnitVectors(up, d.normalize());
      const h = kind === 'broad' ? 5 + r() * 4 : 5 + r() * 5; m.setMatrixAt(k, M.compose(at, q, new THREE.Vector3(h * 0.8, h, h * 0.8))); m.setColorAt(k++, col.setHex(colors[Math.floor(r() * colors.length)]).multiplyScalar(0.7 + r() * 0.6));
    }
    m.castShadow = kind === 'broad'; m.receiveShadow = true; m.frustumCulled = false; this.root.add(m);
  }
  /** 잎줄기 양옆에 달린 갸름한 잎 */
  leaflets(color: number) {
    const stems = this.map.solids.flatMap((o) => (o.look === 'leaf' && o.s.k === 'cap' ? [o.s] : [])), per = 9, r = rng(12), g = new THREE.CircleGeometry(1, 10).translate(0, 1, 0);
    const m = new THREE.InstancedMesh(g, mat('plain', { color, roughness: 0.5, side: THREE.DoubleSide }), stems.length * per * 2), M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0); let k = 0;
    stems.forEach((s, j) => { const a = new THREE.Vector3(s.a.x, s.a.y, s.a.z), d = new THREE.Vector3(s.b.x, s.b.y, s.b.z).sub(a), along = d.clone().normalize(), side = new THREE.Vector3().crossVectors(along, up).normalize();
      for (let i = 0; i < per; i++) for (const w of [-1, 1]) { const u = ((j % 3) + (i + 0.5) / per) / 3, l = (0.35 + Math.sin(Math.min(1, u * 1.15) * Math.PI) * 0.65) * (u < 0.16 ? 0 : 5.2) * (0.9 + r() * 0.2);
        Y.copy(side).multiplyScalar(w).addScaledVector(along, 0.75).addScaledVector(up, -0.3 - r() * 0.15).normalize(); X.crossVectors(Y, up).normalize(); Z.crossVectors(X, Y); M.makeBasis(X.multiplyScalar(0.62), Y.multiplyScalar(l), Z).setPosition(a.clone().addScaledVector(d, (i + 0.5) / per)); m.setMatrixAt(k++, M); } });
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.root.add(m);
  }
  /** 반딧불이 */
  fireflies(n: number, y: [number, number]) {
    const r = rng(44), { x, z } = this.map.size, p = new Float32Array(n * 3), s = new Float32Array(n * 2).map(() => r());
    for (let i = 0; i < n; i++) p.set([(r() * 2 - 1) * x * 0.95, y[0] + r() * (y[1] - y[0]), (r() * 2 - 1) * z * 0.95], i * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(s, 2));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } },
      vertexShader: 'attribute vec2 seed; uniform float t; varying float a; void main(){ float q=t*(.25+.2*seed.x)+seed.y*30.; vec3 p=position+vec3(sin(q)*26.+sin(q*2.3)*9.,sin(q*1.7+seed.x*9.)*13.,cos(q*.9)*26.); a=pow(max(0.,sin(t*(.9+seed.x)+seed.y*40.)),3.); vec4 v=modelViewMatrix*vec4(p,1.); gl_PointSize=clamp(1500./-v.z,3.,70.); gl_Position=projectionMatrix*v; }',
      fragmentShader: 'varying float a; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(.78,1.,.32,1.)*a*(smoothstep(.5,0.,d)*.35+smoothstep(.12,.04,d)); }' });
    const o = new THREE.Points(g, m); o.frustumCulled = false; this.root.add(o); this.tick((t) => { m.uniforms.t.value = t; });
  }
}
