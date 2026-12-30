import * as THREE from 'three';

/** 모든 재질이 함께 쓰는 값 */
export const shared = {
  uSense: { value: 0 },
  uBites: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -999, 0, 0)) },
};

const COMMON = /* glsl */ `
uniform float uSense; uniform float uHeat; uniform vec4 uBites[8];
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
export type Kind = 'body' | 'wood' | 'floor' | 'cloth' | 'plain' | 'plaster';
const HEIGHT: Record<Kind, string> = {
  body: `float hS=0.,hC=0.,hF=0.;
    if(vMat.x>.02){ hS=cells(vObj*8.+vn(vObj*3.)*1.2)*.0045*seen(.125,px)+vn(vObj*24.)*.0025*seen(.04,px)+vn(vObj*1.3)*.05*seen(.8,px); }
    if(vMat.y>.02){ vec3 q=vObj*22.; hC=(sin(q.x+q.y*.6)*sin(q.z+q.y*.6))*.006*seen(.28,px)+vn(vObj*.8)*.12*seen(1.2,px); }
    if(vMat.z>.02){ hF=vn(vObj*vec3(1.2,5.,5.))*.16*seen(.3,px)+vn(vObj*vec3(.4,1.6,1.6))*.3*seen(.8,px); }
    float hh=hS*vMat.x+hC*vMat.y+hF*vMat.z;`,
  wood: `float hh=vn(vObj*vec3(.35,.6,6.))*.03*seen(.25,px);`,
  floor: `float gap=min(abs(fract(vObj.z/13.)-.5),.5); float hh=smoothstep(.5,.475,gap)*.12+vn(vObj*vec3(.35,1.,7.))*.02*seen(.2,px);`,
  cloth: `vec3 q=vObj*9.; float hh=sin(q.x)*sin(q.z+q.y)*.03*seen(.6,px)+vn(vObj*.5)*.2;`,
  plain: `float hh=0.;`,
  plaster: `float hh=fbm(vObj*.9)*.07*seen(1.,px);`,
};
const TINT: Record<Kind, string> = {
  body: `float mot=fbm(vObj*.55); vec3 c=diffuseColor.rgb;
    c=mix(c,c*vec3(1.08,.84,.8),vMat.x*smoothstep(.35,.7,mot)*.6);
    float vein=1.-smoothstep(.0,.035,abs(vn(vObj*vec3(.16,.3,.3)+7.)-.5)); c=mix(c,c*vec3(.72,.84,.98),vMat.x*vein*.35);
    c*=mix(1.,.93+.07*cells(vObj*8.+vn(vObj*3.)*1.2),vMat.x*seen(.125,px)); c*=mix(1.,.9+.2*vn(vObj*5.),vMat.x);
    c*=mix(1.,.7+.6*vn(vObj*vec3(.8,4.,4.)),vMat.z);
    for(int i=0;i<8;i++){ float d=distance(vObj,uBites[i].xyz); float r=uBites[i].w; c=mix(c,vec3(.62,.13,.11),vMat.x*r*.75*exp(-d*d/(.35+r*1.3))); }
    diffuseColor.rgb=c;`,
  wood: `diffuseColor.rgb*=.72+.5*vn(vObj*vec3(.12,.12,1.4)+vn(vObj*.1)*2.);`,
  floor: `float id=floor(vObj.z/13.); float cut=floor((vObj.x+h13(vec3(id,1.,2.))*90.)/90.); diffuseColor.rgb*=(.68+.5*h13(vec3(id,cut,3.)))*(.8+.35*vn(vObj*vec3(.06,1.,.9)));`,
  cloth: `diffuseColor.rgb*=.88+.2*vn(vObj*.35);`, plain: ``, plaster: `diffuseColor.rgb*=.93+.12*fbm(vObj*.05);`,
};

export function mat(kind: Kind, p: THREE.MeshStandardMaterialParameters & { heat?: number } = {}): THREE.MeshStandardMaterial {
  const { heat = 0.06, ...rest } = p, m = new THREE.MeshStandardMaterial({ roughness: 0.85, ...rest });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, { uHeat: { value: heat } });
    const at = kind === 'body' ? 'attribute vec3 aMat; varying vec3 vMat;' : '';
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${at} varying vec3 vObj;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${kind === 'body' ? 'vObj=position; vMat=aMat;' : 'vObj=(modelMatrix*vec4(position,1.)).xyz;'}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${kind === 'body' ? 'varying vec3 vMat;' : ''}\n${COMMON}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n float px=length(fwidth(vObj));\n ${TINT[kind]}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n { ${HEIGHT[kind]} ${kind === 'plain' ? '' : 'normal=bump(normal,-vViewPosition,hh,1.);'} }`)
      .replace('#include <tonemapping_fragment>', `
        float rim=pow(clamp(dot(normalize(normal),normalize(vViewPosition)),0.,1.),.8);
        float ht=uHeat${kind === 'body' ? '*(vMat.x+vMat.y*.5+vMat.z*.62)' : ''}*(.62+.38*rim);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,heatRamp(ht)+gl_FragColor.rgb*.25,uSense);
        #include <tonemapping_fragment>`);
  };
  m.customProgramCacheKey = () => kind;
  return m;
}
