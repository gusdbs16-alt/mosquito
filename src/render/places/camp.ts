import * as THREE from 'three';
import { rng } from '../../core/vec';
import { mat } from '../detail';
import { B, Kit } from './kit';

/** 모닥불: 일렁이는 불꽃과 불티 */
function fire(k: Kit, x: number, z: number) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float t; varying vec2 u; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec2 p=vec2(u.x*2.-1.,u.y); float w=n(vec2(p.x*2.4,p.y*3.-t*2.6))*.6+n(vec2(p.x*5.,p.y*6.-t*4.4))*.4; float body=1.-abs(p.x+(w-.5)*.75*p.y)/(.62*(1.-p.y*.82)+.02); float f=body*1.25-p.y*.75-(1.-w)*.75+.18; float a=smoothstep(0.,.35,f)*smoothstep(0.,.08,p.y); vec3 c=mix(vec3(.95,.2,.03),mix(vec3(1.,.55,.1),vec3(1.,.9,.5),smoothstep(.45,.95,f)),smoothstep(.08,.5,f)); gl_FragColor=vec4(c*a*1.25,a); }` });
  const g = new THREE.PlaneGeometry(38, 58).translate(0, 29, 0), planes = [0, 1.05, 2.1].map((a) => { const o = k.add(g, m, x, 5, z, false); o.rotation.y = a; return o; }); planes.forEach((o) => { o.renderOrder = 3; });
  const r = rng(2), n = 40, seed = new Float32Array(n * 3).map(() => r()), e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); e.setAttribute('seed', new THREE.BufferAttribute(seed, 3));
  const em = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: m.uniforms, vertexShader: 'attribute vec3 seed; uniform float t; varying float a; void main(){ float l=fract(seed.x+t*(.16+.14*seed.y)), q=seed.z*6.28+t*(1.+seed.y); vec3 p=vec3(cos(q)*(6.+l*16.),12.+l*130.,sin(q)*(6.+l*16.)); a=(1.-l)*smoothstep(0.,.06,l); vec4 v=modelViewMatrix*vec4(p,1.); gl_PointSize=clamp(420./-v.z,1.5,12.); gl_Position=projectionMatrix*v; }', fragmentShader: 'varying float a; void main(){ gl_FragColor=vec4(1.,.55,.18,1.)*a*smoothstep(.5,.15,length(gl_PointCoord-.5)); }' });
  const pts = new THREE.Points(e, em); pts.position.set(x, 0, z); pts.frustumCulled = false; k.root.add(pts); const ash = k.add(new THREE.CylinderGeometry(19, 21, 1.6, 28), mat('earth', { color: 0x2a221d, emissive: 0xff4a12, emissiveIntensity: 0.25 }), x, 0.8, z, false); void ash;
  k.tick((t) => { m.uniforms.t.value = t; }); k.lamp = { at: new THREE.Vector3(x, 34, z), color: 0xff8f3f, power: 26000, flicker: 0.3 };
}
/** 푸른 포충등: 가까이 가면 더 세게 웅웅거린다 */
function zapper(k: Kit) {
  const T = k.map.trap!; if (T.kind !== 'zapper') return; const { x, y, z } = T.at, tube = new THREE.MeshBasicMaterial({ color: 0x9f8bff }), wire = mat('plain', { color: 0x9aa2a8, metalness: 0.9, roughness: 0.3 }), cap = mat('plain', { color: 0x1f2327, roughness: 0.4 });
  for (const a of [0, 2.1, 4.2]) k.add(new THREE.CapsuleGeometry(1.15, 16, 6, 14), tube, x + Math.cos(a) * 2.2, y, z + Math.sin(a) * 2.2, false);
  for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283; k.add(new THREE.CylinderGeometry(0.16, 0.16, 22, 6), wire, x + Math.cos(a) * 5.5, y, z + Math.sin(a) * 5.5, false); } for (const s of [-1, 1]) k.add(new THREE.CylinderGeometry(s > 0 ? 5 : 7, 7, 3, 32), cap, x, y + s * 12, z);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 1 } }, vertexShader: 'varying vec2 u; void main(){ u=uv-.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform float k; varying vec2 u; void main(){ float d=length(u)*2.; gl_FragColor=vec4(.5,.42,1.,1.)*k*(.42*pow(max(0.,1.-d),2.6)+.3*pow(max(0.,1.-d*2.6),2.)); }' }));
  halo.position.set(x, y, z); halo.scale.setScalar(170); k.root.add(halo);
  k.tick((t, _dt, sim, eye) => { halo.lookAt(eye); const s = sim.trap.level, buzz = sim.end === 'zap' ? 2.6 * Math.abs(Math.sin(t * 60)) : 1 + 0.05 * Math.sin(t * 90) + s * 0.4; halo.material.uniforms.k.value = buzz; tube.color.setRGB(0.62 * buzz, 0.54 * buzz, buzz); });
}
export function camp(k: Kit) {
  k.outdoor({ ground: mat('earth', { color: 0x4f5a34, roughness: 0.95, vertexColors: true }), hills: '#070d14', glow: '#23365a', trees: 'cone' });
  fire(k, 120, 62); zapper(k); k.fireflies(60, [12, 150]); k.foliage('needle', 1700, [0x2f5236, 0x274a35, 0x3a5f3c]);
  k.grass(42000, (x, z) => x < 226 && Math.hypot(x - 120, z - 62) > 36 && !(x > -122 && x < 2 && z > -168 && z < 48) && !(x > -122 && x < 34 && z > 84 && z < 208) && Math.hypot((x + 228) / 92, (z + 150) / 88) > 0.99 && Math.hypot(x - 72, z - 150) > 35 && Math.abs(x - 180) + Math.abs(z + 10) > 42, [2, 9], [0x4f7034, 0x5f7f3a, 0x3d5c2c, 0x6d8440]);
  // 돗자리
  k.add(B(150, 0.5, 118), mat('cloth', { color: 0x8c3f38 }), -44, 0.35, 146, false); for (let i = 0; i < 7; i++) k.add(B(150, 0.55, 5), mat('cloth', { color: 0xc9b88f }), -44, 0.4, 95 + i * 17, false);
  // 텐트의 문과 폴
  const T = [-228, 0, -150], pole = mat('plain', { color: 0x2b2f35, roughness: 0.4 });
  for (const a of [0.7, 2.44]) { const c = new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => { const u = (i / 24) * Math.PI; return new THREE.Vector3(T[0] + Math.cos(u) * Math.cos(a) * 92.6, Math.sin(u) * 112.8, T[2] + Math.cos(u) * Math.sin(a) * 88.6); })); k.add(new THREE.TubeGeometry(c, 60, 0.9, 8), pole, 0, 0, 0); }
  const flap = new THREE.SphereGeometry(1, 40, 24, -0.36 + Math.PI / 2 + Math.PI / 4, 0.72, 0.92, 0.65), f = k.add(flap, mat('cloth', { color: 0x1a120f, side: THREE.DoubleSide }), T[0], T[1], T[2], false); f.scale.set(92.8, 113, 88.8);
  // 그늘막의 늘어진 천과 당김줄
  const cloth = mat('cloth', { color: 0xa88d5e, side: THREE.DoubleSide }); for (const [x, z, w, turn] of [[-60, 72.4, 224, 0], [-60, -192.4, 224, 0], [-172.4, -60, 264, 1], [52.4, -60, 264, 1]]) { const g = new THREE.PlaneGeometry(w, 9, 60, 2), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, p.getY(i) + 3 * Math.abs(Math.cos((p.getX(i) / w) * Math.PI * 8))); g.computeVertexNormals(); k.add(g, cloth, x, 210, z).rotation.y = turn ? Math.PI / 2 : 0; }
  for (const [x, z, a, b] of [[-168, -188, -210, -230], [-168, 68, -214, 110], [48, -188, 90, -228], [48, 68, 92, 108]]) { const u = new THREE.Vector3(x, 214, z), w = new THREE.Vector3(a, 0, b), o = k.add(new THREE.CylinderGeometry(0.25, 0.25, u.distanceTo(w), 6), mat('plain', { color: 0xd8c9a0 }), (x + a) / 2, 107, (z + b) / 2, false); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), u.sub(w).normalize()); }
  // 아이스박스 뚜껑, 컵, 개울가 자갈
  k.add(B(57.5, 5, 43.5), mat('plain', { color: 0xd9dcd6, roughness: 0.5 }), 180, 36.2, -10); k.add(new THREE.CylinderGeometry(3.4, 2.9, 7, 24), mat('plain', { color: 0x9c4334, roughness: 0.4 }), 26, 31.7, 30);
  const r = rng(12), im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), mat('stone', { color: 0x8a8880 }), 900), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); for (let i = 0; i < 900; i++) { const s = 0.8 + r() ** 3 * 5; im.setMatrixAt(i, M.compose(new THREE.Vector3(231 + (r() - 0.5) * 20 * r(), s * 0.2, (r() * 2 - 1) * 258), q.setFromEuler(e.set(r() * 6, r() * 6, 0)), new THREE.Vector3(s, s * 0.6, s * 0.9))); } im.receiveShadow = true; im.frustumCulled = false; k.root.add(im);
}
