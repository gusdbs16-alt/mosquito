// 사람을 그린다. 메시와 무늬는 scripts/human이 구운 실제 인체이고, 동물의 그림체와는 따로 간다.
// 모든 점은 누운 자리(LAID) 좌표이며 고개는 위를 보고 있다. 고개 돌리기, 눈 뜨기, 입 벌리기, 팔다리의 움직임은 셰이더가 한다
import * as THREE from 'three';
import { along, bend, poseOf } from '../core/bend';
import { BODY, EYES0, NECK, turned, unpack } from '../core/body';
import { HEAD, HOSTS, LAID, headAngle } from '../core/hosts';
import type { Sim } from '../core/sim';
import { rng, toLocal, toWorld, v } from '../core/vec';
import browsUrl from '../assets/human/brows.webp';
import eyesUrl from '../assets/human/eyes.webp';
import foldsUrl from '../assets/human/folds.webp';
import hairUrl from '../assets/human/hair.webp';
import lashesUrl from '../assets/human/lashes.webp';
import meshUrl from '../assets/human/mesh.bin?url';
import skinUrl from '../assets/human/skin.webp';
import { Rig, bendHairs, bendLimb, drape, patch, wear } from './bend';
import { COMMON, addSense, mat, shared } from './detail';
import { WELTS, WELT_GLSL, placed } from './welts';

// ---- 불러오기 ----
type Q16 = { at: number; lo: number[]; s: number[]; size?: number };
type Part = { n: number; tri: number; index: number; normal: { at: number } } & Record<string, Q16>;
const geo: Record<string, THREE.BufferGeometry> = {}, tex: Record<string, THREE.Texture> = {};
let ground = { n: [0, 0], lo: [0, 0], h: 1 };
export const unzip = async (url: string) => new Response((await fetch(url)).body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
/** 열마다 앞의 값과의 차이를, 낮은 바이트부터 나눠 적은 것을 푼다 */
function thick(b: Uint8Array, rows: number, cols: number, size: 1 | 2 | 4): Int32Array {
  const m = rows * cols, out = new Int32Array(m), mask = size === 4 ? -1 : (1 << (8 * size)) - 1;
  for (let c = 0; c < cols; c++) for (let r = 0, was = 0, i = c * rows; r < rows; r++, i++) { let d = 0; for (let k = 0; k < size; k++) d |= b[i + k * m] << (8 * k); was = (was + d) & mask; out[r * cols + c] = was; }
  return out;
}
/** 부딪힘의 거리장과 화면의 메시를 불러온다. 화면을 만들기 전에 한 번 */
export async function loadHuman() {
  const load = async (k: string, url: string, color = true) => { const t = await new THREE.TextureLoader().loadAsync(url); t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; tex[k] = t; };
  const [raw] = await Promise.all([unzip(meshUrl), load('skin', skinUrl), load('hair', hairUrl), load('brows', browsUrl), load('lashes', lashesUrl), load('eyes', eyesUrl), load('folds', foldsUrl, false)]);
  const { head, at } = unpack(raw);
  for (const [name, p] of Object.entries(head as unknown as Record<string, Part>)) {
    if (name === 'ground') { const q = p as unknown as { at: number; n: number[]; lo: number[]; h: number }, [a, b] = q.n, t = new THREE.DataTexture(new Uint8Array(thick(at(q.at, a * b * 4), a * b, 4, 1)), b, a); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; tex.ground = t; ground = q; continue; }
    const g = new THREE.BufferGeometry(), real = (q: Q16, k: number) => { const d = thick(at(q.at, p.n * k * 2), p.n, k, 2), o = new Float32Array(d.length); for (let i = 0; i < d.length; i++) o[i] = q.lo[i % k] + d[i] * q.s[i % k]; return new THREE.BufferAttribute(o, k); };
    g.setAttribute('position', real(p.position, 3)); g.setAttribute('uv', real(p.uv, 2));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(thick(at(p.normal.at, p.n * 3), p.n, 3, 1)), 3, true));
    for (const [k, q] of Object.entries(p as unknown as Record<string, Q16>)) if (q.size) g.setAttribute(k, real(q, q.size));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(thick(at(p.index, p.tri * 12), p.tri * 3, 1, 4)), 1)); geo[name] = g;
  }
}

// ---- 고개와 얼굴 ----
const f = (x: number) => x.toFixed(4), v3 = (p: { x: number; y: number; z: number }) => `vec3(${f(p.x)},${f(p.y)},${f(p.z)})`;
const face = { uTurn: { value: 0 }, uAwake: { value: 0 }, uSnore: { value: 0 }, uLook: { value: new THREE.Vector2() } };
/** core/body.ts의 turned와 같은 식 */
const TURN = /* glsl */ `uniform float uTurn, uAwake, uSnore; uniform vec2 uLook;
float turning(vec3 p){ float t=clamp(dot(p-${v3(NECK.from)},${v3(NECK.dir)})/${f(NECK.long)},0.,1.); return t*t*(3.-2.*t); }
vec3 rollX(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c); }
vec3 turnedP(vec3 p){ vec3 o=${v3(NECK.axis)}; return o+rollX(p-o,uTurn*turning(p)); }
`;
interface Morph { awake?: boolean; snore?: boolean; eye?: boolean }
const morphs = (m: Morph) => ({
  head: `${TURN}${m.awake ? 'attribute vec3 awake;' : ''}${m.snore ? 'attribute vec3 snore, awakeN, snoreN;' : ''}`,
  normal: `${m.snore ? 'objectNormal=normalize(objectNormal+awakeN*uAwake+snoreN*uSnore);' : ''} objectNormal=rollX(objectNormal,uTurn*turning(position));`,
  move: `${m.awake ? 'transformed+=awake*uAwake;' : ''}${m.snore ? 'transformed+=snore*uSnore;' : ''}${m.eye ? `{ vec3 c=position.z<${f(NECK.axis.z)}?${v3(EYES0[0])}:${v3(EYES0[1])}; vec3 q=rollX(transformed-c,uLook.x); float a=uLook.y, k=cos(a), s=sin(a); transformed=c+vec3(q.x*k-q.y*s,q.x*s+q.y*k,q.z); }` : ''} transformed=turnedP(transformed);`,
});
/** 머리에 붙은 것: 고개와 함께 돌고, 눈꺼풀과 입을 따라 움직인다 */
function onHead(mesh: THREE.Mesh, m: Morph, holes?: THREE.Texture) {
  const o = morphs(m), key = `head${JSON.stringify(m)}`; patch(mesh.material as THREE.Material, { key, uniforms: face, head: o.head, normal: o.normal, place: o.move });
  mesh.customDepthMaterial = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: holes ?? null, alphaTest: holes ? 0.5 : 0 }), { key, uniforms: face, head: o.head, normal: '', place: o.move }); mesh.frustumCulled = false;
}

// ---- 빛 ----
/** 사방에서 오는 밤빛을 구운 그늘만큼 줄이고, 창 쪽에서 오는 넓은 빛으로 굴곡을 드러낸다. free: 팔다리가 떠난 정도(0~1)만큼 그 그늘이 걷힌다 */
export const KEY = { value: new THREE.Vector3(0.6, 0.7, 0.3) };
function lit<T extends THREE.Material>(m: T, free: THREE.IUniform, o: { flesh?: boolean; shine?: number } = {}): T {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m), shine = o.shine ?? 0;
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r); s.uniforms.uKey = KEY; s.uniforms.uFree = free;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec2 ao; uniform float uFree; varying float vAO;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vAO=mix(ao.x,ao.y,uFree);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n uniform vec3 uKey; varying float vAO;').replace('#include <aomap_fragment>', /* glsl */ `{
      float ao=clamp(vAO*1.12,.1,1.); vec3 key=normalize((viewMatrix*vec4(uKey,0.)).xyz); float k=.5+.5*dot(normal,key); k*=k;
      vec3 lift=mix(vec3(.5,.49,.52),vec3(1.5,1.56,1.66),k); ${o.flesh ? 'vec3 shade=pow(vec3(ao),vec3(.72,1.05,1.12)); lift=mix(lift,vec3(1.02,.96,.94),.22);' : 'vec3 shade=vec3(pow(ao,1.15));'}
      reflectedLight.indirectDiffuse*=lift*shade; reflectedLight.directDiffuse*=.86*mix(1.,ao,.35);
      vec3 half_=normalize(key+normalize(vViewPosition)); float nh=max(dot(normal,half_),0.), fr=.25+.75*pow(1.-max(dot(normal,normalize(vViewPosition)),0.),3.);
      reflectedLight.indirectSpecular=reflectedLight.indirectSpecular*ao+vec3(.52,.6,.74)*${shine.toFixed(3)}*(pow(nh,mix(70.,9.,material.roughness))*fr)*ao*smoothstep(-.2,.3,dot(normal,key)); }`);
  };
  m.customProgramCacheKey = () => `${key()}|lit${!!o.flesh}${shine}`; return m;
}
/** 몸이 닿은 요 위의 그늘 */
function contact(free: THREE.IUniform[]): THREE.Mesh {
  const [a, b] = ground.n, h = ground.h, g = new THREE.PlaneGeometry(1, 1); g.setAttribute('position', new THREE.Float32BufferAttribute([[0, 0], [1, 0], [0, 1], [1, 1]].flatMap(([i, j]) => [ground.lo[0] + i * (a - 1) * h, 45.27, ground.lo[1] + j * (b - 1) * h]), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 0, 1, 1], 2)); g.setIndex([0, 2, 1, 1, 2, 3]);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, uniforms: { map: { value: tex.ground }, a: free[0], b: free[1], c: free[2] },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform sampler2D map; uniform float a,b,c; varying vec2 vUv; void main(){ vec4 t=texture2D(map,vUv); float o=mix(t.r,1.,max(.8*max(b,c),.45*a))*mix(t.g,1.,a)*mix(t.b,1.,b)*mix(t.a,1.,c); vec2 e=min(vUv,1.-vUv); gl_FragColor=vec4(.012,.012,.02,(1.-smoothstep(0.,.95,o))*.72*smoothstep(0.,.04,min(e.x,e.y))); }' }));
  m.renderOrder = -1; return m;
}

// ---- 피부 ----
/** 살 속으로 스민 빛: 그늘이 시작되는 곳이 붉고 부드럽다 */
const SOFT = THREE.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', /* glsl */ `vec3 irradiance = dotNL * directLight.color;
	float rawNL = dot( geometryNormal, directLight.direction ); vec3 wrapNL = vec3( .42, .16, .08 ); vec3 soft = clamp( ( rawNL + wrapNL ) / ( 1. + wrapNL ), 0., 1. ); vec3 seep = soft * soft * ( 3. - 2. * soft ) * .55 + soft * .45;`)
  .replace('reflectedLight.directDiffuse += irradiance *', 'reflectedLight.directDiffuse += seep * directLight.color *');
/** uVein: 핏줄과 얼룩의 정도 */
function skin(vein: number, head?: Morph): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ map: tex.skin, color: new THREE.Color(1.2, 1.15, 1.12), roughness: 0.5, specularIntensity: 0.55 }), h = head && morphs(head);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, WELTS, { uVein: { value: vein }, uTime: { value: 0 }, uHeat: { value: 1 } }, head ? face : {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n varying vec3 vObj, vW; ${WELT_GLSL} ${h?.head ?? ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${h?.normal ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vObj=position; ${h?.move ?? ''} vW=(modelMatrix*vec4(transformed,1.)).xyz; if(uWeltN>0) transformed+=objectNormal*weltH(vW);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying vec3 vW; ${WELT_GLSL} ${COMMON}`).replace('#include <lights_physical_pars_fragment>', SOFT)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float px=length(fwidth(vObj)), line=cells(vObj*7.+vn(vObj*3.)*1.1), fine=cells(vObj*19.); vec3 c=diffuseColor.rgb; float mot=vn(vObj*.45)*.65+vn(vObj*1.3)*.35;
        c*=mix(vec3(1.),vec3(1.07,.93,.9),smoothstep(.42,.72,mot)*.55*uVein); c*=mix(vec3(1.),vec3(.97,1.,.98),smoothstep(.5,.25,mot)*.5*uVein);
        float vein=1.-smoothstep(.0,.045,abs(vn(vObj*vec3(.14,.28,.28)+7.)-.5)); c*=mix(vec3(1.),vec3(.84,.92,1.),vein*.3*uVein*seen(1.2,px));
        c*=mix(1.,.95+.05*line,seen(.14,px)); c*=mix(1.,.95+.1*vn(vObj*34.),seen(.04,px));
        if(uWeltN>0) c=weltTint(c,weltAt(vW)); diffuseColor.rgb=c;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n roughnessFactor*=.9+.28*vn(vObj*.8); if(uWeltN>0) roughnessFactor*=1.-.5*weltAt(vW).x;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n { float hh=line*.0035*seen(.14,px)+fine*.0012*seen(.05,px)+vn(vObj*30.)*.002*seen(.035,px)+vn(vObj*2.1)*.012*seen(.5,px)+weltH(vW); normal=bump(normal,-vViewPosition,hh,1.); }`)
      .replace('#include <tonemapping_fragment>', `{ float rim=pow(clamp(dot(normalize(normal),normalize(vViewPosition)),0.,1.),.8); gl_FragColor.rgb=mix(gl_FragColor.rgb,heatRamp(.62+.38*rim)+gl_FragColor.rgb*.25,uSense); }\n#include <tonemapping_fragment>`);
  };
  m.customProgramCacheKey = () => `skin${JSON.stringify(head ?? 0)}`; return m;
}

// ---- 솜털 ----
interface HairSpec { n: number; long: number; wide: number; lift: number; from: number; to: number }
const ARM: HairSpec = { n: 620, long: 0.62, wide: 0.0055, lift: 0.34, from: 0.5, to: 2.55 }, LEG: HairSpec = { n: 1300, long: 0.95, wide: 0.0065, lift: 0.38, from: 0.95, to: 2.5 };
/** 팔뚝과 정강이의 살갗에 고르게 심는다. from~to는 관절을 따라 잰 자리(along) */
function hairs(g: THREE.BufferGeometry, s: HairSpec, r: Rig, seed: number): THREE.InstancedMesh {
  const rand = rng(seed), P = g.getAttribute('position'), N = g.getAttribute('normal'), I = g.getIndex()!, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), S = r.chain.p[1], W = r.chain.p[2], down = new THREE.Vector3(W.x - S.x, W.y - S.y, W.z - S.z).normalize();
  const area: number[] = []; let sum = 0;
  for (let i = 0; i < I.count; i += 3) { a.fromBufferAttribute(P, I.getX(i)); const t = along(r.chain, v(a.x, a.y, a.z)); if (t > s.from && t < s.to) { b.fromBufferAttribute(P, I.getX(i + 1)); c.fromBufferAttribute(P, I.getX(i + 2)); sum += b.sub(a).cross(c.sub(a)).length(); } area.push(sum); }
  const cone = new THREE.ConeGeometry(1, 1, 3, 1, true); cone.translate(0, 0.5, 0);
  const m = new THREE.InstancedMesh(cone, mat('plain', { roughness: 0.5, heat: 0.5 }), s.n), flow = new THREE.Vector3(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), col = new THREE.Color();
  for (let k = 0; k < s.n; k++) {
    const x = rand() * sum; let lo = 0, hi = area.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (area[mid] < x) lo = mid + 1; else hi = mid; }
    const i = lo * 3, u = Math.sqrt(rand()), w = rand(); a.fromBufferAttribute(P, I.getX(i)); b.fromBufferAttribute(P, I.getX(i + 1)); c.fromBufferAttribute(P, I.getX(i + 2)); a.multiplyScalar(1 - u).addScaledVector(b, u * (1 - w)).addScaledVector(c, u * w);
    n.fromBufferAttribute(N, I.getX(i)).normalize(); flow.copy(down).add(c.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.7)); flow.addScaledVector(n, -flow.dot(n)).normalize().addScaledVector(n, s.lift * (0.6 + rand() * 0.9)).normalize();
    q.setFromUnitVectors(up, flow); m.setMatrixAt(k, M.compose(a, q, c.set(s.wide, s.long * (0.45 + rand() * 0.75), s.wide))); m.setColorAt(k, col.setHex(rand() < 0.5 ? 0x1c1410 : 0x2b1d15));
  }
  m.receiveShadow = true; return m;
}

export class Human {
  root = new THREE.Group();
  readonly rigs: Rig[] = [];
  private fuzz: { m: THREE.Object3D; r: Rig }[] = [];
  private loud = 0; private blink = 3; private shut = 0; private breath = { value: 0 }; private free = { value: 0 }; private lifted = { value: 0 };

  constructor() {
    this.root.matrixAutoUpdate = false; const human = HOSTS[0]; for (const l of human.limbs) this.rigs.push(new Rig(l, l.chain!));
    const rig = (id: string) => this.rigs.find((r) => r.limb.id === id)!, arms = [rig('armL'), rig('armR')], legs = [rig('legL'), rig('legR')];
    const put = (name: string, m: THREE.Material) => { const o = new THREE.Mesh(geo[name], m); o.name = name; o.castShadow = o.receiveShadow = true; this.root.add(o); return o; };
    // 살
    const arm = this.free, mine = (r: Rig) => r.u.press, flesh = { flesh: true, shine: 0.34 };
    this.root.add(contact([mine(arms[0]), mine(legs[0]), mine(legs[1])]));
    const head = put('head', lit(skin(0.35, { awake: true, snore: true }), arm, flesh)), d = morphs({ awake: true, snore: true }); head.frustumCulled = false;
    head.customDepthMaterial = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), { key: 'headskin', uniforms: face, head: d.head, normal: '', place: d.move });
    this.rigs.forEach((r, i) => { const id = r.limb.id, m = put(id, lit(skin(1), mine(r), flesh)), fz = hairs(geo[id], r.limb.end === 'hand' ? ARM : LEG, r, 11 + i); bendLimb(m, m.material as THREE.Material, r); bendHairs(fz, r); this.root.add(fz); this.fuzz.push({ m: fz, r }); });
    // 얼굴에 붙은 것
    const card = (name: string, o: THREE.MeshPhysicalMaterialParameters, heat = 0.6) => { const m = new THREE.MeshPhysicalMaterial({ map: tex[name], side: THREE.DoubleSide, ...o }); addSense(m, heat); return lit(m, arm, { shine: name === 'eyes' ? 0.5 : name === 'hair' ? 0.16 : 0 }); };
    onHead(put('hair', card('hair', { alphaTest: 0.5, roughness: 0.62, color: new THREE.Color(2.1, 1.85, 1.7), specularIntensity: 0.6 })), {}, tex.hair);
    const soft = put('hair', card('hair', { transparent: true, depthWrite: false, roughness: 0.62, color: new THREE.Color(2.1, 1.85, 1.7), specularIntensity: 0.6 })); onHead(soft, {}); soft.castShadow = false; soft.renderOrder = 2;
    for (const k of ['brows', 'lashes']) { const o = put(k, card(k, { transparent: true, depthWrite: false, roughness: 0.8, color: 0x3a2c26, polygonOffset: true, polygonOffsetFactor: -2 })); onHead(o, { awake: true }); o.castShadow = false; o.renderOrder = 1; }
    const eyes = put('eyes', card('eyes', { alphaTest: 0.5, side: THREE.FrontSide, color: 0xcfc2bb, roughness: 0.3, specularIntensity: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.04 }, 1)); onHead(eyes, { eye: true }); eyes.castShadow = false;
    // 옷과 잠자리
    const shirt = put('shirt', lit(mat('jersey', { color: 0xd4d6d4, roughness: 0.92, side: THREE.DoubleSide, heat: 0.5, normalMap: tex.folds, normalScale: new THREE.Vector2(0.9, 0.9) }), arm)), shorts = put('shorts', lit(mat('twill', { color: 0x4a566b, roughness: 0.95, side: THREE.DoubleSide, heat: 0.5 }), arm));
    put('waist', lit(mat('twill', { color: 0x4a566b, roughness: 0.95, heat: 0.5 }), arm));
    wear(shirt, arms, this.breath); wear(shorts, legs);
    const quilt = put('blanket', lit(mat('waffle', { color: 0x9db0b2, roughness: 0.96, heat: 0.45 }), this.lifted));
    drape(quilt, arms, legs, this.breath, (x, z) => { let y = 90; for (let i = 0; i < 60; i++) { const q = BODY.blanket.sd(v(x, y, z)); if (q < 0.05 || y < 46) break; y -= q; } return y; });
    put('pillow', lit(mat('linen', { color: 0xd6d3cb, roughness: 0.95, heat: 0.2 }), arm));
  }

  /** 팔다리가 움직이는 중이면 true */
  update(sim: Sim, t: number, dt: number, eye: THREE.Vector3): boolean {
    const snore = sim.night.get('snore'), loud = snore ? Math.min(1, snore.t, snore.dur - snore.t) : 0, h = sim.hosts[0], up = h.awake > 0, near = (x: number, k: number) => x + (k - x) * Math.min(1, dt * 9); this.loud += (loud - this.loud) * Math.min(1, dt * 4);
    const b = Math.sin(t * 1.5); this.breath.value = (0.3 + 0.65 * this.loud) * (0.5 + 0.5 * b);
    { const { o, x, y, z } = LAID; this.root.matrix.makeBasis(new THREE.Vector3(x.x, x.y, x.z), new THREE.Vector3(y.x, y.y, y.z), new THREE.Vector3(z.x, z.y, z.z)).setPosition(o.x, o.y, o.z); this.root.matrixWorldNeedsUpdate = true; }
    // 깨면 눈을 뜨고 가끔 깜빡인다
    this.blink -= dt; if (this.blink < 0) { this.blink = 2.2 + ((t * 7.3) % 1) * 2.5; this.shut = 0.16; } this.shut = Math.max(0, this.shut - dt);
    const q = toLocal(HEAD, sim.pos); face.uTurn.value = headAngle(); face.uAwake.value = near(face.uAwake.value, up && this.shut <= 0 ? 1 : 0); face.uSnore.value = near(face.uSnore.value, up ? 0.12 : this.loud * (0.45 + 0.55 * (0.5 + 0.5 * b)));
    face.uLook.value.set(near(face.uLook.value.x, up ? THREE.MathUtils.clamp(-q.x / 60, -0.5, 0.5) : 0), near(face.uLook.value.y, up ? THREE.MathUtils.clamp(q.y / 80, -0.3, 0.3) : 0));
    // 솜털은 팔꿈치나 무릎이 가까울 때만 그린다
    for (const { m, r } of this.fuzz) { const c = toWorld(LAID, v(...(r.on ? r.u.b.value[1] : r.u.a.value[1]).toArray())); m.visible = Math.hypot(c.x - eye.x, c.y - eye.y, c.z - eye.z) < 48; }
    let moving = false; for (const r of this.rigs) { const k = sim.strikes.find((s) => s.limb === r.limb); if (k || r.on) { moving = true; r.set(k ? poseOf(k) : null); if (!k) r.u.press.value = 0; } } this.free.value = Math.max(this.rigs[0].u.press.value, this.rigs[1].u.press.value); this.lifted.value = Math.max(...this.rigs.map((r) => r.u.press.value)); return moving;
  }
  /** 보이는 살갗과 천의 점들 (시험에서 부딪히는 몸과 견준다). 그늘이 아주 짙은 점은 입속이나 옷 속이라 뺀다 */
  samples(n: number): THREE.Vector3[] {
    const r = rng(5), out: THREE.Vector3[] = [], names = ['head', 'armL', 'armR', 'legL', 'legR', 'shirt', 'blanket', 'pillow'];
    for (let k = 0; out.length < n && k < n * 60; k++) { const g = geo[names[k % names.length]], P = g.getAttribute('position'), i = Math.floor(r() * P.count); if (g.getAttribute('ao').getX(i) < 0.3) continue; const p = toWorld(LAID, turned(v(P.getX(i), P.getY(i), P.getZ(i)), names[k % names.length] === 'head' ? headAngle() : 0)); out.push(new THREE.Vector3(p.x, p.y, p.z)); }
    return out;
  }
  /** 움직이는 팔다리에 붙은 자국의 지금 자리 (시험에서 본다) */
  get carried() { return this.rigs.flatMap((r) => (r.bones ? placed().filter(({ w }) => w.host === 'human' && w.group === r.limb.group).map(({ p, size }) => ({ p: toWorld(LAID, bend(r.chain, r.bones!, toLocal(LAID, p), along(r.chain, toLocal(LAID, p)))), size })) : [])); }
}
