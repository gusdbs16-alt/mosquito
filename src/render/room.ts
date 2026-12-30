import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Sim } from '../core/sim';
import { carSpot } from '../core/night';
import { COIL, FAN, LAMP, Look, PHONE, ROOM, SOLIDS, SPAWN, WATER, WINDOW, fanDir } from '../core/world';
import { rng } from '../core/vec';
import { mat } from './detail';
import { Weather } from './weather';

const canvas = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
  const e = document.createElement('canvas'); e.width = w; e.height = h; draw(e.getContext('2d')!);
  const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
};

export class Room {
  root = new THREE.Group();
  water: THREE.Mesh;
  private fan = new THREE.Group();
  private blades = new THREE.Group();
  private lamp = new THREE.PointLight(0xffc98a, 0, 0, 2);
  private shade: THREE.MeshStandardMaterial;
  private moon = new THREE.DirectionalLight(0xa9c4ff, 4.2);
  private hemi = new THREE.HemisphereLight(0xa2adc6, 0x6a6462, 2);
  private sky: THREE.MeshBasicMaterial;
  private lampOn = 0;
  private curtains: THREE.Group[] = [];
  private weather = new Weather();
  private screen!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private ember!: THREE.MeshBasicMaterial;
  private flashing = 0;

  constructor() {
    const M: Record<Look, THREE.MeshStandardMaterial> = {
      wood: mat('wood', { color: 0x9a6b42, roughness: 0.6 }), darkwood: mat('wood', { color: 0x4d3527, roughness: 0.55 }), mattress: mat('cloth', { color: 0xb9b5aa }), pillow: mat('cloth', { color: 0xc9c6bd, heat: 0.2 }),
      metal: mat('plain', { color: 0x8d8576, metalness: 0.8, roughness: 0.35 }), clay: mat('plaster', { color: 0xa65f40 }), leaf: mat('plain', { color: 0x3f6b3a, roughness: 0.5 }),
      water: mat('plain', { color: 0x16303c, roughness: 0.05, metalness: 0.3, heat: 0.02 }), book: mat('plain', { color: 0xffffff }), shade: mat('cloth', { color: 0xc7b79a, emissive: 0xffb36b, emissiveIntensity: 0 }),
      wall: mat('plaster', { color: 0x7f8b8c }), plastic: mat('plain', { color: 0xc4c9c6, roughness: 0.4 }), cushion: mat('cloth', { color: 0x7a4a3c }),
    };
    this.shade = M.shade;
    M.wall.shadowSide = THREE.DoubleSide;  // 구석에서 달빛이 새지 않게
    this.water = new THREE.Mesh();
    for (const o of SOLIDS) {
      let g: THREE.BufferGeometry; const s = o.s;
      if (s.k === 'cap' && s.a === FAN) continue;
      let m = M[o.look]; if (o.tint) { m = mat(o.look === 'clay' ? 'plaster' : 'plain', { color: o.tint }); }
      const mesh = new THREE.Mesh(undefined, m);
      if (s.k === 'box') { g = new RoundedBoxGeometry(s.h.x * 2, s.h.y * 2, s.h.z * 2, 4, Math.max(0.05, s.r)); mesh.position.set(s.c.x, s.c.y, s.c.z); }
      else if (s.k === 'cyl') { g = o.look === 'cushion' ? new THREE.LatheGeometry([[0, -s.h], [s.r - 1, -s.h], [s.r, 1 - s.h], [s.r, s.h - 3], [s.r - 1, s.h - 0.8], [s.r - 3, s.h], [0, s.h]].map(([a, b]) => new THREE.Vector2(a, b)), 56) : new THREE.CylinderGeometry(s.r, s.r, s.h * 2, 56); mesh.position.set(s.c.x, s.c.y, s.c.z); }
      else if (s.k === 'ell') continue;
      else {
        const a = new THREE.Vector3(s.a.x, s.a.y, s.a.z), b = new THREE.Vector3(s.b.x, s.b.y, s.b.z), l = a.distanceTo(b);
        g = new THREE.CylinderGeometry(s.rb, s.ra, l, 14); mesh.position.copy(a).lerp(b, 0.5); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
        const tip = new THREE.Mesh(new THREE.SphereGeometry(s.rb, 14, 10), m); tip.position.set(s.b.x, s.b.y, s.b.z); this.root.add(tip);
      }
      mesh.geometry = g; mesh.castShadow = o.look !== 'water'; mesh.receiveShadow = true; this.root.add(mesh);
      if (o.look === 'water') this.water = mesh;
    }
    this.shell(M.wall);
    this.window();
    this.makeFan(M.plastic, M.metal);
    this.props(); this.root.add(this.weather.root);

    this.moon.position.set(430, 285, -150); this.moon.target.position.set(-40, 40, -90); this.moon.castShadow = true;
    const c = this.moon.shadow.camera; c.left = -380; c.right = 380; c.top = 370; c.bottom = -370; c.near = 20; c.far = 1000;
    this.moon.shadow.mapSize.set(4096, 4096); this.moon.shadow.bias = -0.0006; this.moon.shadow.normalBias = 0.35;
    this.lamp.position.set(LAMP.x, LAMP.y + 4, LAMP.z);
    const night = new THREE.PointLight(0xff9c55, 11000, 0, 2); night.position.set(168, 24, 190);
    this.root.add(this.moon, this.moon.target, this.hemi, this.lamp, night);
    this.sky = (this.root.getObjectByName('sky') as THREE.Mesh).material as THREE.MeshBasicMaterial;
  }

  private add(g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, shadow = true) {
    const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; this.root.add(o); return o;
  }
  private shell(wall: THREE.Material) {
    const { x, y, z } = ROOM, W = WINDOW, T = 12, B = (a: number, b: number, c: number) => new THREE.BoxGeometry(a, b, c);
    this.add(B(x * 2 + 40, T, z * 2 + 40), mat('floor', { color: 0x8a5f3c, roughness: 0.5 }), 0, -T / 2, 0);
    this.add(B(x * 2 + 40, T, z * 2 + 40), mat('plaster', { color: 0x8f9392, shadowSide: THREE.DoubleSide }), 0, y + T / 2, 0);
    // 이음새로 달빛이 새지 않게 서로 겹친다
    this.add(B(T, y + 20, z * 2 + 24), wall, -x - T / 2, y / 2, 0); this.add(B(x * 2 + 24, y + 20, T), wall, 0, y / 2, -z - T / 2); this.add(B(x * 2 + 24, y + 20, T), wall, 0, y / 2, z + T / 2);
    const wx = x + T / 2, zm = (W.z0 + W.z1) / 2, zw = W.z1 - W.z0;
    this.add(B(T, W.y0, z * 2), wall, wx, W.y0 / 2, 0); this.add(B(T, y - W.y1, z * 2), wall, wx, (y + W.y1) / 2, 0);
    this.add(B(T, W.y1 - W.y0, W.z0 + z), wall, wx, (W.y0 + W.y1) / 2, (-z + W.z0) / 2); this.add(B(T, W.y1 - W.y0, z - W.z1), wall, wx, (W.y0 + W.y1) / 2, (z + W.z1) / 2);
    const trim = mat('wood', { color: 0xb5aa98 }), h = W.y1 - W.y0;
    for (const dy of [W.y0, W.y1]) this.add(B(T + 3, 4, zw + 8), trim, wx, dy, zm);
    for (const dz of [W.z0, W.z1]) this.add(B(T + 3, h, 4), trim, wx, (W.y0 + W.y1) / 2, dz);
    this.add(B(3, h, 4), trim, wx + 3, (W.y0 + W.y1) / 2, zm);
    for (const [w, d, px, pz] of [[x * 2, 1.4, 0, -z + 0.7], [x * 2, 1.4, 0, z - 0.7], [1.4, z * 2, -x + 0.7, 0], [1.4, z * 2, x - 0.7, 0]]) this.add(B(w, 9, d), trim, px, 4.5, pz, false);
  }
  private window() {
    const W = WINDOW, r = rng(5);
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(900, 520), new THREE.MeshBasicMaterial({ fog: false, map: canvas(1800, 1040, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 1040); g.addColorStop(0, '#0b1326'); g.addColorStop(0.55, '#1d2c4a'); g.addColorStop(1, '#33425c'); c.fillStyle = g; c.fillRect(0, 0, 1800, 1040);
      for (let i = 0; i < 220; i++) { c.fillStyle = `rgba(225,232,255,${0.2 + r() * 0.6})`; c.fillRect(r() * 1800, r() * 560, 1.6, 1.6); }
      c.fillStyle = '#f1ead6'; c.beginPath(); c.arc(760, 300, 38, 0, 7); c.fill(); c.fillStyle = 'rgba(190,180,160,.5)'; for (const [x, y, s] of [[748, 290, 9], [774, 312, 7], [764, 280, 5]]) { c.beginPath(); c.arc(x, y, s, 0, 7); c.fill(); }
      for (let x = 0; x < 1800;) { const w = 60 + r() * 130, h = 200 + r() * 240; c.fillStyle = '#0c121d'; c.fillRect(x, 1040 - h, w, h);
        for (let a = x + 12; a < x + w - 14; a += 22) for (let b = 1040 - h + 16; b < 1030; b += 28) if (r() < 0.09) { c.fillStyle = r() < 0.7 ? '#d9a860' : '#9db6c9'; c.fillRect(a, b, 9, 13); } x += w + 4; }
    }) }));
    sky.name = 'sky'; sky.position.set(620, 190, -110); sky.rotation.y = -Math.PI / 2; this.root.add(sky);
    // 방충망. 들어온 구멍이 찢어져 있다
    const zw = W.z1 - W.z0, h = W.y1 - W.y0, net = canvas(2048, 1878, (c) => {
      c.strokeStyle = 'rgba(150,160,165,.5)'; c.lineWidth = 1.3; c.beginPath();
      for (let i = 0; i < 2048; i += 11) { c.moveTo(i, 0); c.lineTo(i, 1878); } for (let i = 0; i < 1878; i += 11) { c.moveTo(0, i); c.lineTo(2048, i); } c.stroke();
      const cx = ((SPAWN.z - W.z0) / zw) * 2048, cy = ((W.y1 - SPAWN.y) / h) * 1878; c.globalCompositeOperation = 'destination-out'; c.beginPath();
      for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.28, q = 62 + r() * 46; c.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } c.fill();
    });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(zw, h), new THREE.MeshBasicMaterial({ map: net, transparent: true, side: THREE.DoubleSide, depthWrite: false, color: 0x8892a0 }));
    s.position.set(ROOM.x + 1, (W.y0 + W.y1) / 2, (W.z0 + W.z1) / 2); s.rotation.y = -Math.PI / 2; s.scale.x = 1; this.root.add(s);
    const cloth = mat('cloth', { color: 0x4f6660, side: THREE.DoubleSide });
    for (const [z0, dir] of [[W.z0 - 22, 1], [W.z1 + 22, -1]]) {
      const g = new THREE.PlaneGeometry(34, 165, 90, 1), p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 0.95) * 2.1); g.computeVertexNormals();
      const m = this.add(g, cloth, 0, -84, 0), top = new THREE.Group(); m.rotation.y = -Math.PI / 2; top.position.set(ROOM.x - 5, 225, z0 + dir * 8); top.add(m); this.root.add(top); this.curtains.push(top);
    }
    const rod = this.add(new THREE.CylinderGeometry(1, 1, 190, 12), mat('plain', { color: 0x6d6557, metalness: 0.6, roughness: 0.4 }), ROOM.x - 5, 225, (W.z0 + W.z1) / 2); rod.rotation.x = Math.PI / 2;
  }
  private makeFan(plastic: THREE.Material, metal: THREE.Material) {
    this.fan.position.set(FAN.x, FAN.y, FAN.z);
    for (const z of [-4, 4]) for (const r of [4, 8, 11.5, 15]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r * (z > 0 ? 1 : 0.98), 0.22, 6, 48), metal); t.position.z = z * (1 - (r / 15) ** 2 * 0.7); this.fan.add(t); }
    for (let i = 0; i < 20; i++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 13, 5), metal), a = (i / 20) * Math.PI * 2; s.position.set(Math.cos(a) * 8.6, Math.sin(a) * 8.6, 3); s.rotation.z = a - Math.PI / 2; s.rotation.x = 0; this.fan.add(s); }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 13, 24), plastic); hub.rotation.x = Math.PI / 2; hub.position.z = -4; this.fan.add(hub);
    const blade = new THREE.MeshStandardMaterial({ color: 0x5d8791, transparent: true, opacity: 0.6, side: THREE.DoubleSide, roughness: 0.4 });
    for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.CircleGeometry(13, 14, 0, 1.05), blade); b.rotation.z = (i * Math.PI) / 2; this.blades.add(b); }
    this.fan.add(this.blades); this.root.add(this.fan);
    this.fan.traverse((o) => { o.castShadow = true; });
  }
  private props() {
    const rug = this.add(new THREE.CylinderGeometry(1, 1, 0.6, 72), mat('cloth', { color: 0x6b3d3a }), 88, 0.25, 72, false); rug.scale.set(92, 1, 62);
    const in2 = this.add(new THREE.CylinderGeometry(1, 1, 0.7, 72), mat('cloth', { color: 0xa28a62 }), 88, 0.3, 72, false); in2.scale.set(80, 1, 51);
    const in3 = this.add(new THREE.CylinderGeometry(1, 1, 0.8, 72), mat('cloth', { color: 0x74443e }), 88, 0.35, 72, false); in3.scale.set(76, 1, 47);
    // 문, 액자, 콘센트 등, 옷장 문
    const door = mat('wood', { color: 0x8c7a63 }), B = (a: number, b: number, c: number) => new THREE.BoxGeometry(a, b, c);
    this.add(B(88, 205, 2), door, 60, 102, 199); this.add(B(64, 70, 1), door, 60, 155, 197.8); this.add(B(64, 80, 1), door, 60, 62, 197.8);
    this.add(new THREE.SphereGeometry(2.6, 18, 12), mat('plain', { color: 0xb59a5a, metalness: 0.8, roughness: 0.3 }), 24, 98, 195.5);
    this.add(B(1.5, 54, 74), mat('wood', { color: 0x2c211b }), -239, 160, 40);
    const art = new THREE.Mesh(new THREE.PlaneGeometry(68, 48), mat('plain', { color: 0x9a9a9a, map: canvas(680, 480, (c) => { c.fillStyle = '#cfc3a4'; c.fillRect(0, 0, 680, 480); c.fillStyle = '#6f8f86'; c.fillRect(0, 285, 680, 195); c.fillStyle = '#c9683f'; c.beginPath(); c.arc(470, 190, 62, 0, 7); c.fill(); c.fillStyle = '#39525a'; c.beginPath(); c.moveTo(0, 330); c.lineTo(190, 160); c.lineTo(330, 300); c.lineTo(420, 240); c.lineTo(560, 330); c.fill(); }) }));
    art.position.set(-237.5, 160, 40); art.rotation.y = Math.PI / 2; this.root.add(art);
    this.add(B(4, 6, 1.5), new THREE.MeshBasicMaterial({ color: 0xffb873 }), 168, 24, 198.6, false);
    this.add(B(1, 188, 0.6), mat('plain', { color: 0x17100c }), -190, 100, 129.8, false);
    for (const x of [-194, -186]) this.add(B(1.2, 16, 2), mat('plain', { color: 0xb59a5a, metalness: 0.8, roughness: 0.3 }), x, 100, 129, false);
    this.screen = this.add(new THREE.PlaneGeometry(6.2, 13), new THREE.MeshBasicMaterial({ color: 0x24303d }), PHONE.x, PHONE.y + 0.56, PHONE.z, false) as typeof this.screen; this.screen.rotation.x = -Math.PI / 2;
    // 접시 위에 돌돌 말린 모기향
    const roll = new THREE.CatmullRomCurve3(Array.from({ length: 60 }, (_, i) => { const a = i * 0.32, q = 0.5 + i * 0.058; return new THREE.Vector3(Math.cos(a) * q, 0, Math.sin(a) * q); }));
    this.add(new THREE.TubeGeometry(roll, 200, 0.24, 6), mat('plain', { color: 0x4d7a45, roughness: 0.9 }), COIL.x, COIL.y + 0.5, COIL.z);
    const tip = roll.getPoint(1); this.ember = new THREE.MeshBasicMaterial({ color: 0x2c3a26 }); this.add(new THREE.SphereGeometry(0.32, 12, 8), this.ember, COIL.x + tip.x, COIL.y + 0.5, COIL.z + tip.z, false);
    // 침대 옆 슬리퍼
    for (const x of [-60, -48]) { const s = this.add(new THREE.CapsuleGeometry(4.4, 15, 6, 16), mat('cloth', { color: 0x59636e }), x, 1.6, -48); s.rotation.set(Math.PI / 2, 0, x === -48 ? 0.18 : 0); s.scale.z = 0.36; }
    void WATER;
  }

  get glow() { return this.moon.intensity; }
  flash() { this.flashing = 1; }
  /** dawn: 0(한밤) ~ 1(해 뜰 때), lit: 사람이 깨어 불을 켰는가 */
  update(sim: Sim, dt: number, dawn: number, lit: boolean, sense: number) {
    const t = sim.t, N = sim.night;
    const d = fanDir(t); this.fan.lookAt(FAN.x + d.x, FAN.y + d.y, FAN.z + d.z); this.blades.rotation.z = t * 23;
    this.lampOn += ((lit ? 1 : 0) - this.lampOn) * Math.min(1, dt * (lit ? 14 : 3));
    this.lamp.intensity = 26000 * this.lampOn; this.shade.emissiveIntensity = 1.6 * this.lampOn;
    this.lamp.position.set(LAMP.x, LAMP.y + 4, LAMP.z); this.lamp.color.setHex(0xffc98a);
    // 등이 꺼져 있을 때는 같은 불빛을 전화와 자동차가 빌려 쓴다 (빛의 수를 늘리면 느려진다)
    const car = N.get('car'), phone = N.get('phone'), ring = phone && phone.t < 5.2 ? 0.5 + 0.5 * Math.sign(Math.sin(phone.t * 9)) : 0;
    this.screen.material.color.setHex(ring ? 0xbfe4ff : 0x24303d); this.screen.position.x = PHONE.x + (phone ? Math.sin(t * 90) * 0.12 * ring : 0);
    if (this.lampOn < 0.05) {
      if (car) { const p = carSpot(car.t); this.lamp.position.set(p.x + 45, p.y + 10, p.z); this.lamp.color.setHex(0xfff1d0); this.lamp.intensity = 15000 * Math.sin((Math.PI * car.t) / car.dur); }
      else if (phone) { this.lamp.position.set(PHONE.x, PHONE.y + 16, PHONE.z); this.lamp.color.setHex(0x9fd0ff); this.lamp.intensity = 5200 * ring; }
    }
    const coil = N.get('coil'); this.ember.color.setHex(coil ? 0xff6a2a : 0x2c3a26);
    const gust = N.get('gust'), blow = gust ? Math.sin((Math.PI * gust.t) / gust.dur) : 0;
    this.curtains.forEach((c, i) => { c.rotation.z = -blow * (0.62 + 0.12 * Math.sin(t * 9 + i)) + 0.012 * Math.sin(t * 0.9 + i * 2); c.rotation.x = blow * 0.1 * Math.sin(t * 7 + i * 2); });
    this.weather.update(sim, dt);
    this.flashing = Math.max(0, this.flashing - dt * 2.4); const storm = N.get('storm'), cloud = storm ? Math.min(1, storm.t / 2, (storm.dur - storm.t) / 2) : 0, fl = this.flashing * (Math.cos((1 - this.flashing) * 26) > -0.3 ? 1 : 0.2);
    const k = dawn * dawn * dawn;
    const sky = (1 - cloud * 0.55) * (1 + fl * 9); this.sky.color.setRGB((1 + k * 1.6) * sky, (1 + k * 0.9) * sky, (1 + k * 0.7) * sky);
    this.moon.color.setRGB(0.66 + k * 0.34, 0.77 + k * 0.02, 1 - k * 0.4); this.moon.intensity = (4.2 + k * 1.2) * (1 - cloud * 0.7) + fl * 22; this.hemi.intensity = (2 + k * 1.4 + this.lampOn * 0.6 + fl * 7) * (1 - sense * 0.6);
  }
}
