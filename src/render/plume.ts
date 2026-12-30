import * as THREE from 'three';
import { HOSTS } from '../core/hosts';
import { MAP, windAt } from '../core/world';
import { V3, add } from '../core/vec';

/** 냄새 감각: 숨에 섞인 이산화탄소(주황)와 물의 습기(푸른색)가 흘러가는 모습 */
export class Plume {
  points: THREE.Points;
  private n = 1400; private pos: Float32Array; private vel: Float32Array; private life: Float32Array; private m: THREE.ShaderMaterial;
  constructor() {
    this.pos = new Float32Array(this.n * 3); this.vel = new Float32Array(this.n * 3); this.life = new Float32Array(this.n).map(() => Math.random() * 9);
    const g = new THREE.BufferGeometry(), kind = new Float32Array(this.n).map((_, i) => (i % 5 === 0 ? 1 : 0));
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('life', new THREE.BufferAttribute(this.life, 1)); g.setAttribute('kind', new THREE.BufferAttribute(kind, 1));
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 0 } },
      vertexShader: `attribute float life,kind; varying float a,c; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); a=smoothstep(0.,1.5,life)*smoothstep(9.,6.,life); c=kind; gl_PointSize=clamp(900./-p.z,2.,26.); gl_Position=projectionMatrix*p; }`,
      fragmentShader: `uniform float k; varying float a,c; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(mix(vec3(1.,.62,.3),vec3(.45,.78,.95),c),a*k*.55*smoothstep(.5,.1,d)); }` });
    this.points = new THREE.Points(g, this.m); this.points.frustumCulled = false;
  }
  update(t: number, dt: number, sense: number, gust: (p: V3) => V3) {
    this.m.uniforms.k.value = sense; this.points.visible = sense > 0.01;
    for (let i = 0; i < this.n; i++) {
      const j = i * 3; this.life[i] -= dt;
      if (this.life[i] <= 0) {
        const src = i % 5 === 0 ? MAP.water : HOSTS[Math.floor(i / 5) % HOSTS.length].mouth, q = i % 5 === 0 ? 12 : 1.5; this.life[i] = 8 + Math.random();
        this.pos[j] = src.x + (Math.random() - 0.5) * q; this.pos[j + 1] = src.y + 1; this.pos[j + 2] = src.z + (Math.random() - 0.5) * q;
        this.vel[j] = (Math.random() - 0.5) * 9; this.vel[j + 1] = 9 + Math.random() * 9; this.vel[j + 2] = (Math.random() - 0.5) * 9;
      }
      const at = { x: this.pos[j], y: this.pos[j + 1], z: this.pos[j + 2] }, w = sense > 0.01 ? add(windAt(at, t), gust(at)) : at;
      this.pos[j] += (this.vel[j] + w.x * 0.5 + Math.sin(this.pos[j + 1] * 0.07 + i) * 4) * dt; this.pos[j + 1] = Math.min(MAP.size.y - 4, this.pos[j + 1] + (this.vel[j + 1] + w.y * 0.5) * dt); this.pos[j + 2] += (this.vel[j + 2] + w.z * 0.5 + Math.cos(this.pos[j + 1] * 0.06 + i) * 4) * dt;
    }
    this.points.geometry.getAttribute('position').needsUpdate = true; this.points.geometry.getAttribute('life').needsUpdate = true;
  }
}
