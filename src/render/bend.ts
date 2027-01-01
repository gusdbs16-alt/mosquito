// 누운 몸의 메시를 관절에서 휜다. 식은 core/bend.ts의 bend와 같다
import * as THREE from 'three';
import { Bones, along, bones, dragShoulder, pivots } from '../core/bend';
import type { Pose } from '../core/bend';
import { Chain, Limb } from '../core/hosts';
import { v } from '../core/vec';

const V = (n: number) => Array.from({ length: n }, () => new THREE.Vector3());
/** 팔다리 하나의 뼈대 값. 이름 끝에 k를 붙여 한 셰이더에서 여럿을 쓴다 */
export class Rig {
  on = false; bones: Bones | null = null;
  readonly u = { q: { value: Array.from({ length: 5 }, () => new THREE.Vector4(0, 0, 0, 1)) }, a: { value: V(4) }, b: { value: V(4) }, s: { value: new THREE.Vector3() }, on: { value: 0 }, /** 이불을 누르는 정도. 누운 자리에서 떠난 만큼 */ press: { value: 0 } };
  /** 이불을 누르는 팔과 받치는 다리: 어깨, 팔꿈치, 손목 */
  readonly bar = V(3);
  constructor(readonly limb: Limb, readonly chain: Chain) { chain.p.slice(0, 3).forEach((p, i) => this.bar[i].set(p.x, p.y, p.z)); pivots(chain).forEach((p, i) => { this.u.a.value[i].set(p.x, p.y, p.z); this.u.b.value[i].set(p.x, p.y, p.z); }); }
  set(p: Pose | null) {
    this.on = !!p; this.u.on.value = p ? 1 : 0; this.bones = p && bones(this.chain, p); if (!p) { this.chain.p.slice(0, 3).forEach((q, i) => this.bar[i].set(q.x, q.y, q.z)); return; }
    const b = this.bones!, S = this.chain.p[0]; b.q.forEach((q, i) => this.u.q.value[i].set(...q)); b.at.forEach((q, i) => this.u.b.value[i].set(q.x, q.y, q.z));
    this.u.s.value.set(p.shift.x, p.shift.y, p.shift.z); this.bar[0].set(S.x + p.shift.x, S.y + p.shift.y, S.z + p.shift.z); this.bar[1].copy(this.u.b.value[0]); this.bar[2].copy(this.u.b.value[2]);
    const go = this.bar[1].distanceTo(this.u.a.value[0]) + this.bar[2].distanceTo(this.u.a.value[2]); this.u.press.value = Math.min(1, go / 8);
  }
  uniforms(k: string) { const { q, a, b, s, on } = this.u; return { [`uQ${k}`]: q, [`uA${k}`]: a, [`uB${k}`]: b, [`uS${k}`]: s, [`uOn${k}`]: on }; }
}
const ROT = 'vec3 rot(vec4 q, vec3 p){ return p+2.*cross(q.xyz,cross(q.xyz,p)+q.w*p); }\n';
const RIG = (k: string) => /* glsl */ `uniform vec4 uQ${k}[5]; uniform vec3 uA${k}[4], uB${k}[4], uS${k}; uniform float uOn${k};
vec4 bone${k}(float s, out int i){ i=int(min(3.,floor(s))); vec4 a=uQ${k}[i], b=uQ${k}[i+1]; if(dot(a,b)<0.) b=-b; return normalize(mix(a,b,s-float(i))); }
vec3 bend${k}(vec3 p, float s){ int i; vec4 q=bone${k}(s,i); return uB${k}[i]+rot(q,p-uA${k}[i]); }
`;
export type Patch = { key: string; uniforms: Record<string, THREE.IUniform>; head: string; normal: string; place: string };
/** 재질의 점 셰이더에 움직임을 끼운다 */
export function patch<T extends THREE.Material>(m: T, o: Patch): T {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r); Object.assign(s.uniforms, o.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${ROT}${o.head}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${o.normal}`).replace('#include <project_vertex>', `${o.place}\n#include <project_vertex>`);
  };
  m.customProgramCacheKey = () => `${key()}|${o.key}`;
  return m;
}
function dress(mesh: THREE.Mesh, m: THREE.Material, o: Patch) {
  mesh.material = patch(m, o); mesh.frustumCulled = false; mesh.customDepthMaterial = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), { ...o, normal: '' });
}
const each = (g: THREE.BufferGeometry, name: string, n: number, f: (p: ReturnType<typeof v>) => number[]) => {
  const P = g.getAttribute('position'), out = new Float32Array(P.count * n); for (let i = 0; i < P.count; i++) out.set(f(v(P.getX(i), P.getY(i), P.getZ(i))), i * n); g.setAttribute(name, new THREE.BufferAttribute(out, n)); };

/** 팔다리의 메시. m은 이 메시만 쓰는 재질이어야 한다 */
export function bendLimb(mesh: THREE.Mesh, m: THREE.Material, r: Rig) {
  each(mesh.geometry, 'aBone', 1, (p) => [along(r.chain, p)]);
  dress(mesh, m, { key: 'limb', uniforms: r.uniforms('A'), head: `attribute float aBone; ${RIG('A')}`, normal: 'if(uOnA>.5){ int bi; objectNormal=rot(boneA(aBone,bi),objectNormal); }', place: 'if(uOnA>.5) transformed=bendA(transformed,aBone);' });
}
/** 살갗의 솜털. 뿌리가 붙은 자리를 따라간다 */
export function bendHairs(m: THREE.InstancedMesh, r: Rig) {
  const M = new THREE.Matrix4(), s = new Float32Array(m.count); for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); s[i] = along(r.chain, v(M.elements[12], M.elements[13], M.elements[14])); }
  m.geometry.setAttribute('aBone', new THREE.InstancedBufferAttribute(s, 1)); m.frustumCulled = false;
  const h = patch(m.material as THREE.Material, { key: 'hairs', uniforms: r.uniforms('A'), head: `attribute float aBone; ${RIG('A')}`, normal: '', place: '' }), before = h.onBeforeCompile;
  h.onBeforeCompile = (q, g) => { before.call(h, q, g); q.vertexShader = q.vertexShader.replace('#include <project_vertex>', 'vec3 hp=(instanceMatrix*vec4(transformed,1.)).xyz; if(uOnA>.5) hp=bendA(hp,aBone); vec4 mvPosition=modelViewMatrix*vec4(hp,1.); gl_Position=projectionMatrix*mvPosition;'); };
}
const BREATH = 'uniform float uBreath; float swell(vec3 p){ vec2 d=(p.xz-vec2(-162.,-130.))/vec2(17.,16.); return uBreath*exp(-dot(d,d))*smoothstep(50.,63.,p.y); }\n';
/** 이불을 받치는 다리 위의 높이. 다리에서 멀어지면 천막처럼 비스듬히 내려온다 */
const TENT = /* glsl */ `
uniform vec3 uBar[6], uProp[6], uLain[6]; attribute vec2 aTop;
float prop(vec2 q, vec3 a, vec3 b, float ra, float rb){ vec2 d=b.xz-a.xz; float t=clamp(dot(q-a.xz,d)/max(dot(d,d),.01),0.,1.), r=mix(ra,rb,t)+1.4, y=mix(a.y,b.y,t)+r-46., h=distance(q,mix(a.xz,b.xz,t)); return y*(1.-smoothstep(r*.55,r*1.1+y*.75,h)); }
float leg(vec2 q, vec3 a, vec3 b, vec3 c){ float x=prop(q,a,b,13.5,6.8), y=prop(q,b,c,6.8,4.4), k=max(5.-abs(x-y),0.)/5.; return max(x,y)+k*k*1.25; }
// 높이 y가 달라지는 만큼. 윗면은 다리 위로 들리거나 다리가 떠난 자리에서 꺼지고, 끝단(top.y)은 드나드는 다리 위로 걷힌다
float raise(vec2 q, float y, vec2 top){ float c0=leg(q,uLain[0],uLain[1],uLain[2]), d0=leg(q,uLain[3],uLain[4],uLain[5]), c=leg(q,uProp[0],uProp[1],uProp[2]), d=leg(q,uProp[3],uProp[4],uProp[5]), was=max(c0,d0), now=max(c,d), t=max(top.x-46.,1.5);
  float up=mix(t,max(t,now),smoothstep(0.,1.2,now-was))-t*.55*clamp((was-now)/t,0.,1.)*smoothstep(-128.,-104.,q.x), low=min(top.y*max(0.,max(c-c0,d-d0)-1.),max(0.,up-1.)); return mix(low,up,clamp((y-46.)/t,0.,1.))-clamp(y-46.,0.,t); }
// 팔이 지나는 곳은 팔 밑으로 눌린다
vec3 press(vec3 p, vec3 a, vec3 b, float r, float on){ if(on<=0.) return p; vec2 d=b.xz-a.xz; float t=clamp(dot(p.xz-a.xz,d)/max(dot(d,d),.01),0.,1.); vec3 c=mix(a,b,t); float h=distance(p.xz,c.xz), under=c.y-sqrt(max(0.,r*r-h*h)), k=smoothstep(r*2.4,r*.8,h); p.y=mix(p.y,min(p.y,max(under,46.)),k*step(under-14.,p.y)*smoothstep(-20.,-4.,under-p.y)*on); return p; }
`;
/** 잠옷. 소매와 바짓단은 팔다리와 함께 휘고(pull), 나머지는 나온 어깨에 끌려간다 */
export function wear(mesh: THREE.Mesh, [l, r]: Rig[], breath?: THREE.IUniform) {
  const drag = l.chain.kind === 'hand' ? dragShoulder : () => 0; each(mesh.geometry, 'aOn', 4, (p) => [along(l.chain, p), along(r.chain, p), drag(l.chain, p), drag(r.chain, p)]);
  const one = (k: string, c: string, d: string) => `if(uOn${k}>.5) transformed+=mix(uS${k}*aOn.${d},bend${k}(was,aOn.${c})-was,pull.${c});`, tilt = (k: string, c: string) => `if(uOn${k}>.5){ int i; objectNormal=normalize(mix(objectNormal,rot(bone${k}(aOn.${c},i),objectNormal),pull.${c})); }`;
  dress(mesh, mesh.material as THREE.Material, { key: `worn${!!breath}`, uniforms: { ...l.uniforms('L'), ...r.uniforms('R'), ...(breath ? { uBreath: breath } : {}) }, head: `attribute vec4 aOn; attribute vec2 pull; ${breath ? BREATH : ''}${RIG('L')}${RIG('R')}`, normal: tilt('L', 'x') + tilt('R', 'y'), place: `{ vec3 was=transformed; ${one('L', 'x', 'z')}${one('R', 'y', 'w')} ${breath ? 'transformed.y+=swell(was);' : ''} }` });
}
/** 이불. 움직이는 다리 위에 걸쳐지고 팔에 눌린다. top: 그 자리에서 이불의 윗면 높이 */
export function drape(mesh: THREE.Mesh, arms: Rig[], legs: Rig[], breath: THREE.IUniform, top: (x: number, z: number) => number) {
  const [l, r] = arms, [c, d] = legs, H = mesh.geometry.getAttribute('hem'); let i = 0;
  each(mesh.geometry, 'aTop', 2, (p) => [Math.max(top(p.x, p.z), p.y), H.getX(i++)]);
  const uniforms: Patch['uniforms'] = { uBar: { value: [...l.bar, ...r.bar] }, uProp: { value: [...c.bar, ...d.bar] }, uLain: { value: [c, d].flatMap((q) => q.bar.map((b) => b.clone())) }, uOnC: c.u.on, uOnD: d.u.on, uPressL: l.u.press, uPressR: r.u.press, uBreath: breath };
  dress(mesh, mesh.material as THREE.Material, { key: 'quilted', uniforms, head: `${BREATH} uniform float uOnC, uOnD, uPressL, uPressR; ${TENT}`,
    normal: 'if(uOnC+uOnD>.5){ float f=raise(position.xz,position.y,aTop); objectNormal=normalize(objectNormal-objectNormal.y*vec3(raise(position.xz+vec2(.5,0.),position.y,aTop)-f,0.,raise(position.xz+vec2(0.,.5),position.y,aTop)-f)*2.); }',
    place: `transformed.y+=swell(transformed); if(uOnC+uOnD>.5) transformed.y+=raise(position.xz,position.y,aTop);
      transformed=press(transformed,uBar[0],uBar[1],4.9,uPressL); transformed=press(transformed,uBar[1],uBar[2],4.1,uPressL); transformed=press(transformed,uBar[3],uBar[4],4.9,uPressR); transformed=press(transformed,uBar[4],uBar[5],4.1,uPressR);` });
}
