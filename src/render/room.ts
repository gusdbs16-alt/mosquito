import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { GameMap, Look } from '../core/maps';
import { carSpot } from '../core/night';
import type { Sim } from '../core/sim';
import { MOVING, mat } from './detail';
import { bedroom } from './places/bedroom';
import { camp } from './places/camp';
import { Kit } from './places/kit';
import { living } from './places/living';
import { yard } from './places/yard';
import { Weather } from './weather';

const DRESS = { bedroom, living, yard, camp };
const materials = (): Record<Look, THREE.Material> => ({
  wood: mat('wood', { color: 0x9a6b42, roughness: 0.6 }), darkwood: mat('wood', { color: 0x4d3527, roughness: 0.55 }), mattress: mat('cloth', { color: 0xb9b5aa }),
  metal: mat('plain', { color: 0x8d8576, metalness: 0.8, roughness: 0.35 }), clay: mat('plaster', { color: 0xa65f40 }), leaf: mat('plain', { color: 0x3f6b3a, roughness: 0.5 }),
  water: mat('water', { color: 0x16303c, roughness: 0.05, metalness: 0.3, heat: 0.02 }), book: mat('plain', { color: 0xffffff }), shade: mat('cloth', { color: 0xc7b79a, emissive: 0xffb36b, emissiveIntensity: 0 }),
  wall: mat('plaster', { color: 0x7f8b8c }), plastic: mat('plain', { color: 0xc4c9c6, roughness: 0.4 }), cushion: mat('cloth', { color: 0x7a4a3c }),
  sofa: mat('cloth', { color: 0x4f6a66 }), glass: new THREE.MeshPhysicalMaterial({ color: 0xcfe4ea, transparent: true, opacity: 0.2, roughness: 0.04, clearcoat: 1, depthWrite: false }), screen: mat('plain', { color: 0x0c0d10, roughness: 0.25 }),
  rope: mat('rope', { color: 0xb79a68 }), stone: mat('stone', { color: 0x85837c }), tile: mat('stone', { color: 0x2c323a }), plaster: mat('plaster', { color: 0xcabfa6 }), canvas: mat('cloth', { color: 0xb59a6a }), bark: mat('bark', { color: 0x5d4532 }), frog: mat('plain'), zapper: mat('plain'), air: mat('plain'),
});
/** 재질이 같은 무늬를 쓰도록, 색만 바꾼 물건의 무늬 */
const KIND: Partial<Record<Look, Parameters<typeof mat>[0]>> = { clay: 'plaster', cushion: 'cloth', mattress: 'cloth', canvas: 'cloth', stone: 'rubble', tile: 'stone' };

/** 맵 하나의 화면: core의 물건을 그대로 그리고, 맵마다의 꾸밈과 빛을 더한다 */
export class Room {
  root: THREE.Group;
  private kit: Kit;
  private lamp = new THREE.PointLight(0xffc98a, 0, 0, 2); private small = new THREE.PointLight(0xff9c55, 11000, 0, 2);
  private moon = new THREE.DirectionalLight(0xa9c4ff, 4.2); private hemi: THREE.HemisphereLight;
  private lampOn = 0; private flashing = 0; private weather: Weather;
  private screen: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private ember: THREE.MeshBasicMaterial; private dim: number;

  constructor(readonly map: GameMap) {
    const k = (this.kit = new Kit(map)), M = materials(); this.root = k.root; this.dim = map.open ? 2.3 : 2; this.hemi = new THREE.HemisphereLight(0xa2adc6, 0x6a6462, this.dim);
    k.lit.push({ m: M.shade as THREE.MeshStandardMaterial, k: 1.6, base: 0 });
    for (const o of map.solids) {
      const s = o.s; if (o.look === 'frog' || o.look === 'zapper' || (s.k === 'cap' && s.a === map.breeze?.at)) continue; // 생김새는 places에서 따로 그린다
      const m = o.tint ? mat(KIND[o.look] ?? 'plain', { color: o.tint }) : M[o.look]; let g: THREE.BufferGeometry; const mesh = new THREE.Mesh(undefined, m);
      if (s.k === 'box') { g = new RoundedBoxGeometry(s.h.x * 2, s.h.y * 2, s.h.z * 2, 4, Math.max(0.05, s.r)); mesh.position.set(s.c.x, s.c.y, s.c.z); }
      else if (s.k === 'cyl') { g = o.look === 'cushion' ? new THREE.LatheGeometry([[0, -s.h], [s.r - 1, -s.h], [s.r, 1 - s.h], [s.r, s.h - 3], [s.r - 1, s.h - 0.8], [s.r - 3, s.h], [0, s.h]].map(([a, b]) => new THREE.Vector2(a, b)), 56) : new THREE.CylinderGeometry(s.r, s.r, s.h * 2, 56); mesh.position.set(s.c.x, s.c.y, s.c.z); }
      else if (s.k === 'ell') { g = new THREE.SphereGeometry(1, 48, 32); mesh.scale.set(s.r.x, s.r.y, s.r.z); mesh.position.set(s.c.x, s.c.y, s.c.z); }
      else {
        const a = new THREE.Vector3(s.a.x, s.a.y, s.a.z), b = new THREE.Vector3(s.b.x, s.b.y, s.b.z), l = a.distanceTo(b);
        g = new THREE.CylinderGeometry(s.rb, s.ra, l, 18); mesh.position.copy(a).lerp(b, 0.5); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
        for (const [c, r] of [[s.a, s.ra], [s.b, s.rb]] as const) { const tip = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), m); tip.position.set(c.x, c.y, c.z); tip.castShadow = tip.receiveShadow = true; this.root.add(tip); }
      }
      mesh.geometry = g; mesh.castShadow = o.look !== 'water' && o.look !== 'glass'; mesh.receiveShadow = true; this.root.add(mesh);
    }
    DRESS[map.id](k);
    // 전화 화면과 돌돌 말린 모기향
    const P = map.phone, Q = map.coil; this.screen = k.add(new THREE.PlaneGeometry(6.2, 13), new THREE.MeshBasicMaterial({ color: 0x24303d }), P.x, P.y + 0.56, P.z, false) as typeof this.screen; this.screen.rotation.x = -Math.PI / 2;
    const roll = new THREE.CatmullRomCurve3(Array.from({ length: 60 }, (_, i) => { const a = i * 0.32, q = 0.5 + i * 0.058; return new THREE.Vector3(Math.cos(a) * q, 0, Math.sin(a) * q); })), tip = roll.getPoint(1);
    k.add(new THREE.TubeGeometry(roll, 200, 0.24, 6), mat('plain', { color: 0x4d7a45, roughness: 0.9 }), Q.x, Q.y + 0.5, Q.z); this.ember = new THREE.MeshBasicMaterial({ color: 0x2c3a26 }); k.add(new THREE.SphereGeometry(0.32, 12, 8), this.ember, Q.x + tip.x, Q.y + 0.5, Q.z + tip.z, false);
    this.weather = new Weather(map); this.root.add(this.weather.root);

    this.moon.position.set(430, 285, -150); this.moon.target.position.set(-40, 40, -90); this.moon.castShadow = true;
    const c = this.moon.shadow.camera; c.left = -380; c.right = 380; c.top = 370; c.bottom = -370; c.near = 20; c.far = 1000;
    this.moon.shadow.mapSize.set(4096, 4096); this.moon.shadow.bias = -0.0006; this.moon.shadow.normalBias = 0.35;
    if (map.open) { this.moon.target.position.set(0, 0, 0); this.moon.position.set(400, 400, -140); c.left = c.bottom = -430; c.right = c.top = 430; c.far = 1200; }
    this.small.color.setHex(k.lamp.color); this.small.position.copy(k.lamp.at);
    this.root.add(this.moon, this.moon.target, this.hemi, this.lamp, this.small);
  }

  /** 창이나 하늘에서 넓게 들어오는 빛의 방향. 사람의 살과 천이 이 빛에 은은히 빚어진다 */
  get key() { return this.moon.position.clone().sub(this.moon.target.position).normalize().add(new THREE.Vector3(-0.1, 0.25, 0.45)).normalize(); }
  get glow() { return this.moon.intensity; }
  flash() { this.flashing = 1; }
  /** dawn: 0(한밤) ~ 1(해 뜰 때), lit: 사람이 깨어 불을 켰는가 */
  update(sim: Sim, dt: number, dawn: number, lit: boolean, sense: number, eye: THREE.Vector3) {
    const t = sim.t, N = sim.night, { lamp: L, phone: P } = this.map, K = this.kit; MOVING.uTime.value = t;
    for (const f of K.ticks) f(t, dt, sim, eye);
    this.lampOn += ((lit ? 1 : 0) - this.lampOn) * Math.min(1, dt * (lit ? 14 : 3));
    this.lamp.intensity = 26000 * this.lampOn; for (const q of K.lit) q.m.emissiveIntensity = q.base + q.k * this.lampOn;
    this.lamp.position.set(L.x, L.y + 4, L.z); this.lamp.color.setHex(0xffc98a);
    this.small.intensity = K.lamp.power * (1 - K.lamp.flicker * (0.5 + 0.28 * Math.sin(t * 9.1) + 0.22 * Math.sin(t * 23.7 + 1)));
    // 등이 꺼져 있을 때는 같은 불빛을 전화와 자동차가 빌려 쓴다 (빛의 수를 늘리면 느려진다)
    const car = N.get('car'), phone = N.get('phone'), ring = phone && phone.t < 5.2 ? 0.5 + 0.5 * Math.sign(Math.sin(phone.t * 9)) : 0;
    this.screen.material.color.setHex(ring ? 0xbfe4ff : 0x24303d); this.screen.position.x = P.x + (phone ? Math.sin(t * 90) * 0.12 * ring : 0);
    if (this.lampOn < 0.05) {
      if (car) { const p = carSpot(car.t); this.lamp.position.set(p.x + 45, p.y + 10, p.z); this.lamp.color.setHex(0xfff1d0); this.lamp.intensity = 15000 * Math.sin((Math.PI * car.t) / car.dur); }
      else if (phone) { this.lamp.position.set(P.x, P.y + 16, P.z); this.lamp.color.setHex(0x9fd0ff); this.lamp.intensity = 5200 * ring; }
    }
    const coil = N.get('coil'); this.ember.color.setHex(coil ? 0xff6a2a : 0x2c3a26);
    const gust = N.get('gust'), blow = gust ? Math.sin((Math.PI * gust.t) / gust.dur) : 0;
    K.curtains.forEach((c, i) => { c.rotation.z = -blow * (0.62 + 0.12 * Math.sin(t * 9 + i)) + 0.012 * Math.sin(t * 0.9 + i * 2); c.rotation.x = blow * 0.1 * Math.sin(t * 7 + i * 2); });
    this.weather.update(sim, dt);
    this.flashing = Math.max(0, this.flashing - dt * 2.4); const storm = N.get('storm'), cloud = storm ? Math.min(1, storm.t / 2, (storm.dur - storm.t) / 2) : 0, fl = this.flashing * (Math.cos((1 - this.flashing) * 26) > -0.3 ? 1 : 0.2);
    const k = dawn * dawn * dawn, sky = (1 - cloud * 0.55) * (1 + fl * 9); K.sky.color.setRGB((1 + k * 1.6) * sky, (1 + k * 0.9) * sky, (1 + k * 0.7) * sky);
    this.moon.color.setRGB(0.66 + k * 0.34, 0.77 + k * 0.02, 1 - k * 0.4); this.moon.intensity = (4.2 + k * 1.2) * (1 - cloud * 0.7) + fl * 22; this.hemi.intensity = (this.dim + k * 1.4 + this.lampOn * 0.6 + fl * 7) * (1 - sense * 0.6);
  }
}
