import * as THREE from 'three';

/** 모든 재질이 함께 쓰는 값 */
export const shared = {
  uSense: { value: 0 },
};

/** 흐르는 물의 시각 */
export const MOVING = { uTime: { value: 0 } };

export const COMMON = /* glsl */ `
uniform float uSense; uniform float uTime; uniform float uHeat; uniform float uVein;
varying vec3 vObj;
float h13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ return vn(p)*.5+vn(p*2.03)*.27+vn(p*4.1)*.15; }
// 피부의 잔금: 가까운 두 점 사이의 경계
float cells(vec3 p){ vec3 i=floor(p),f=fract(p); float a=9.,b=9.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec3 g=vec3(x,y,z); vec3 o=vec3(h13(i+g),h13(i+g+17.),h13(i+g+41.))*.85;
    float d=length(g+o-f); if(d<a){b=a;a=d;} else if(d<b) b=d; }
  return smoothstep(0.,.22,b-a); }
float seen(float period, float px){ return 1.-smoothstep(period*.18, period*.6, px); }
vec3 bump(vec3 n, vec3 vp, float h, float k){
  vec3 dx=dFdx(vp), dy=dFdy(vp); vec3 r1=cross(dy,n), r2=cross(n,dx); float det=dot(dx,r1);
  vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(det)*n-k*g); }
vec3 heatRamp(float t){ return mix(mix(vec3(.012,.016,.05),vec3(.32,.04,.22),smoothstep(0.,.45,t)),mix(vec3(.95,.3,.07),vec3(1.,.86,.5),smoothstep(.75,1.,t)),smoothstep(.4,.8,t)); }
`;
/** 다른 재질에도 감각 시야(체온)를 입힌다 */
export function addSense(m: THREE.Material, heat: number | string) {
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r); s.uniforms.uSense = shared.uSense;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uSense; vec3 heatOf(float t){ return mix(mix(vec3(.012,.016,.05),vec3(.32,.04,.22),smoothstep(0.,.45,t)),mix(vec3(.95,.3,.07),vec3(1.,.86,.5),smoothstep(.75,1.,t)),smoothstep(.4,.8,t)); }`)
      .replace('#include <tonemapping_fragment>', `{ float rim=pow(clamp(dot(normalize(normal),normalize(vViewPosition)),0.,1.),.8); gl_FragColor.rgb=mix(gl_FragColor.rgb,heatOf(${typeof heat === 'number' ? heat.toFixed(2) : heat}*(.62+.38*rim))+gl_FragColor.rgb*.25,uSense); }
      #include <tonemapping_fragment>`);
  };
}
export type Kind = 'jersey' | 'twill' | 'waffle' | 'linen' | 'wood' | 'floor' | 'cloth' | 'plain' | 'plaster' | 'water' | 'stone' | 'rubble' | 'earth' | 'bark' | 'rope' | 'spotted' | 'panel';
/** 몸에 걸친 천은 uv를 따라 짠다 (천 위의 cm) */
const WORN: Partial<Record<Kind, number>> = { jersey: 150, twill: 150, waffle: 1, linen: 1 };
const WAFFLE = 'vec2 wf=abs(fract(vCm/.95)-.5)*2.; float rib=max(wf.x,wf.y);';
const HEIGHT: Record<Kind, string> = {
  jersey: `float hh=(abs(sin(vCm.x*34.))*.6+.4*abs(sin(vCm.y*26.+sin(vCm.x*34.))))*.006*seen(.12,px)+vn(vObj*1.1)*.05*seen(1.,px);`,
  twill: `float hh=sin((vCm.x+vCm.y)*40.)*.005*seen(.12,px)+vn(vObj*.9)*.07*seen(1.,px);`,
  waffle: `${WAFFLE} float hh=smoothstep(.45,1.,rib)*.11*seen(.95,px)+sin(vCm.x*52.)*sin(vCm.y*52.)*.004*seen(.1,px)+vn(vObj*.5)*.1*seen(2.,px);`,
  linen: `float hh=(sin(vCm.x*40.)*sin(vCm.y*40.))*.004*seen(.14,px)+vn(vObj*vec3(.5,.5,.9))*.12*seen(1.4,px);`,
  wood: `float hh=vn(vObj*vec3(.35,.6,6.))*.03*seen(.25,px);`,
  floor: `float gap=min(abs(fract(vObj.z/13.)-.5),.5); float hh=smoothstep(.5,.475,gap)*.12+vn(vObj*vec3(.35,1.,7.))*.02*seen(.2,px);`,
  cloth: `vec3 q=vObj*9.; float hh=sin(q.x)*sin(q.z+q.y)*.03*seen(.6,px)+vn(vObj*.25)*.2;`,
  plain: `float hh=0.;`,
  plaster: `float hh=fbm(vObj*.9)*.07*seen(1.,px);`,
  water: `float hh=(vn(vObj*vec3(.16,0.,.09)+vec3(0.,uTime*.35,uTime*.25))+.5*vn(vObj*vec3(.4,0.,.3)-vec3(uTime*.3,uTime*.5,0.)))*.55;`,
  stone: `float hh=fbm(vObj*.35)*.5*seen(3.,px)+vn(vObj*2.6)*.05*seen(.5,px);`,
  rubble: `float hh=smoothstep(.0,.6,cells(vObj*.055+vn(vObj*.04)*.5))*1.6+fbm(vObj*.5)*.4*seen(2.,px);`,
  earth: `float hh=fbm(vObj*.22)*.9*seen(5.,px)+vn(vObj*1.5)*.14*seen(.8,px)+vn(vObj*6.)*.03*seen(.2,px);`,
  bark: `float hh=abs(vn(vObj*vec3(.55,.07,.55))-.5)*2.4+vn(vObj*vec3(2.4,.5,2.4))*.16*seen(.5,px);`,
  rope: `float hh=abs(sin(vObj.y*2.6+atan(vObj.x,vObj.z)*.5))*.22*seen(1.2,px)+vn(vObj*vec3(7.,3.,7.))*.04*seen(.2,px);`,
  panel: `float hh=vn(vObj*vec3(3.,.25,3.))*.03*seen(.3,px);`,
  spotted: `float hh=vn(vObj*2.2)*.09*seen(.5,px);`,
};
const TINT: Record<Kind, string> = {
  jersey: `diffuseColor.rgb*=.95+.06*vn(vObj*.4);`, twill: `diffuseColor.rgb*=(.9+.14*vn(vObj*.5))*(1.+.12*sin((vCm.x+vCm.y)*40.)*seen(.12,px));`,
  waffle: `${WAFFLE} diffuseColor.rgb*=mix(.9,.74+.3*smoothstep(.3,1.,rib),seen(.95,px))*(.94+.1*vn(vObj*.2));`, linen: `diffuseColor.rgb*=.95+.07*vn(vObj*.3);`,
  wood: `diffuseColor.rgb*=.72+.5*vn(vObj*vec3(.12,.12,1.4)+vn(vObj*.1)*2.);`,
  floor: `float id=floor(vObj.z/13.); float cut=floor((vObj.x+h13(vec3(id,1.,2.))*90.)/90.); diffuseColor.rgb*=(.68+.5*h13(vec3(id,cut,3.)))*(.8+.35*vn(vObj*vec3(.06,1.,.9)));`,
  cloth: `diffuseColor.rgb*=.95+.07*vn(vObj*.3);`, plain: ``, plaster: `diffuseColor.rgb*=.93+.12*fbm(vObj*.05);`,
  water: ``, stone: `diffuseColor.rgb*=.68+.55*fbm(vObj*.16)+.12*(h13(floor(vObj*3.))-.5)*seen(.33,px);`,
  rubble: `float st=cells(vObj*.055+vn(vObj*.04)*.5); diffuseColor.rgb*=mix(vec3(1.12,1.04,.92),vec3(.62,.63,.66)*(.75+.6*vn(vObj*.05)),smoothstep(.15,.5,st))*(.8+.35*fbm(vObj*.3));`,
  earth: `diffuseColor.rgb*=(.7+.55*fbm(vObj*.03))*(.84+.3*vn(vObj*.5))*(1.+.25*(step(.93,vn(vObj*1.3))));`,
  bark: `diffuseColor.rgb*=.5+1.1*abs(vn(vObj*vec3(.55,.07,.55))-.5)*2.+.2*vn(vObj*.2);`,
  rope: `diffuseColor.rgb*=.72+.34*abs(sin(vObj.y*2.6+atan(vObj.x,vObj.z)*.5));`,
  panel: `diffuseColor.rgb*=.74+.46*vn(vObj*vec3(.7,.035,.7)+vn(vObj*.06)*1.6);`,
  spotted: `diffuseColor.rgb*=mix(1.,.55,smoothstep(.62,.7,vn(vObj*.62)))*(.9+.2*vn(vObj*2.));`,
};

export function mat(kind: Kind, p: THREE.MeshStandardMaterialParameters & { heat?: number; vein?: number } = {}): THREE.MeshStandardMaterial {
  const { heat = 0.06, vein = 1, ...rest } = p, m = new THREE.MeshStandardMaterial({ roughness: 0.85, ...rest });
  const cm = WORN[kind], own = cm ? 'varying vec2 vCm;' : '';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, MOVING, { uHeat: { value: heat }, uVein: { value: vein } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n varying vec3 vObj; ${own}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${cm ? `vObj=position; vCm=uv*${cm.toFixed(1)};` : 'vObj=(modelMatrix*vec4(position,1.)).xyz;'}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${own}\n${COMMON}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n float px=length(fwidth(vObj));\n ${TINT[kind]}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n { ${HEIGHT[kind]} ${kind === 'plain' ? '' : 'normal=bump(normal,-vViewPosition,hh,1.);'} }`)
      .replace('#include <tonemapping_fragment>', `
        float rim=pow(clamp(dot(normalize(normal),normalize(vViewPosition)),0.,1.),.8);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,heatRamp(uHeat*(.62+.38*rim))+gl_FragColor.rgb*.25,uSense);
        #include <tonemapping_fragment>`);
  };
  m.customProgramCacheKey = () => kind;
  return m;
}
