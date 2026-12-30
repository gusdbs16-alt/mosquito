import * as THREE from 'three';
import { C } from '../core/config';
import { carSpot } from '../core/night';
import type { Sim } from '../core/sim';
import type { GameMap } from '../core/maps';
import { rng } from '../core/vec';

/** 비, 벽을 훑는 자동차 불빛, 모기향 연기 */
export class Weather {
  root = new THREE.Group();
  private rain: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private beam: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private smoke: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private wet = 0;

  constructor(map: GameMap) {
    const n = map.open ? 2600 : 900, S = map.size, r = rng(14), c0 = map.cover, W = map.window, zm = W ? (W.z0 + W.z1) / 2 : 0, p = new Float32Array(n * 6), end = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      let x = S.x + 14 + r() * 190, z = zm + (r() - 0.5) * 420; const y = r() * 320;
      if (map.open) do { x = (r() * 2 - 1) * (S.x + 120); z = (r() * 2 - 1) * (S.z + 120); } while (c0 && x > c0.x0 && x < c0.x1 && z > c0.z0 && z < c0.z1); // 그늘막 아래에는 오지 않는다
      p.set([x, y, z, x, y, z], i * 6); end[i * 2 + 1] = 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('end', new THREE.BufferAttribute(end, 1));
    this.rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, k: { value: 0 } },
      vertexShader: 'attribute float end; uniform float t; varying float a; void main(){ vec3 p=position; p.y=mod(position.y-t*620.,320.)-20.+end*13.; p.x-=end*2.; a=end; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }',
      fragmentShader: 'uniform float k; varying float a; void main(){ gl_FragColor=vec4(.62,.72,.86,k*(.12+.4*a)); }' }));
    // 창틀 그림자가 진 네모난 불빛
    const c = document.createElement('canvas'); c.width = 256; c.height = 192; const x = c.getContext('2d')!;
    x.filter = 'blur(5px)'; x.fillStyle = '#fff3d6'; x.fillRect(22, 20, 100, 152); x.fillRect(134, 20, 100, 152);
    this.beam = new THREE.Mesh(new THREE.PlaneGeometry(150, 105), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
    this.beam.rotation.y = Math.PI / 2;
    const m = 260, seed = new Float32Array(m * 4).map(() => Math.random()), s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m * 3), 3)); s.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    this.smoke = new THREE.Points(s, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, k: { value: 0 }, reach: { value: 1 } },
      vertexShader: `attribute vec4 seed; uniform float t,reach; varying float a; void main(){ float l=fract(seed.x+t*(.1+.05*seed.y)), q=6.283*seed.z+t*.25; float r=reach*.95*pow(l,.8)*(.35+.65*seed.w);
        vec3 p=vec3(cos(q)*r, 3.+sqrt(l)*reach*.75*(.4+.6*seed.y), sin(q)*r)+4.*l*vec3(sin(t*1.3+seed.w*30.),0.,cos(t*1.1+seed.y*30.)); a=smoothstep(0.,.08,l)*(1.-l);
        vec4 v=modelViewMatrix*vec4(p,1.); gl_PointSize=clamp((8.+l*46.)*640./-v.z,2.,340.); gl_Position=projectionMatrix*v; }`,
      fragmentShader: 'uniform float k; varying float a; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(.7,.74,.76,a*k*.17*smoothstep(.5,.05,d)); }' }));
    this.smoke.position.set(map.coil.x, map.coil.y, map.coil.z);
    this.rain.frustumCulled = this.smoke.frustumCulled = false; this.root.add(this.rain, this.beam, this.smoke);
  }
  update(sim: Sim, dt: number) {
    const N = sim.night, storm = N.get('storm'), car = N.get('car'), coil = N.get('coil');
    this.wet += ((storm && storm.dur - storm.t > 2 ? 1 : 0) - this.wet) * Math.min(1, dt * 1.5);
    this.rain.visible = this.wet > 0.02; this.rain.material.uniforms.k.value = this.wet; this.rain.material.uniforms.t.value = sim.t;
    this.beam.visible = !!car;
    if (car) { const p = carSpot(car.t); this.beam.position.set(p.x + 4, p.y, p.z); this.beam.material.opacity = 0.75 * Math.sin((Math.PI * car.t) / car.dur); }
    this.smoke.visible = !!coil;
    if (coil) { const u = this.smoke.material.uniforms; u.t.value = sim.t; u.reach.value = C.hazeReach * Math.min(1, Math.max(0.05, (coil.t - 0.5) / 5)); u.k.value = Math.min(1, coil.t / 5, (coil.dur - coil.t) / 2); }
  }
}
