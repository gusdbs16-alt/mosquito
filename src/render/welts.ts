import * as THREE from 'three';
import { C } from '../core/config';
import type { Sim } from '../core/sim';
import { pinned } from '../core/stage';
import { V3, dist } from '../core/vec';
import { Welt, heightAt } from '../core/welts';

const slots = () => ({ uWelt: { value: Array.from({ length: C.welts }, () => new THREE.Vector4(0, -999, 0, 0)) }, uWeltN: { value: 0 } });
export type WeltUniforms = ReturnType<typeof slots>;
/** 누워 있는 몸의 자국과, 때리느라 움직이는 팔의 자국 */
export const WELTS = slots(), ARM_WELTS = slots();
export const fill = (u: WeltUniforms, at: { p: V3; size: number }[]) => { u.uWeltN.value = Math.min(C.welts, at.length); for (let i = 0; i < u.uWeltN.value; i++) u.uWelt.value[i].set(at[i].p.x, at[i].p.y, at[i].p.z, at[i].size); };

/** 이 순간 자국들이 있는 곳 */
let now: { w: Welt; p: V3; size: number }[] = [];
export const placed = () => now;
export function placeWelts(sim: Sim) { now = sim.welts.all.map((w) => ({ w, p: pinned(w.pin).p, size: w.size })); fill(WELTS, now); }
/** 부은 살 위에 앉은 모기는 그만큼 높이 보인다 */
export const lift = (p: V3) => now.reduce((h, q) => Math.max(h, heightAt(q.size, Math.max(0, dist(p, q.p) - C.sitHeight))), 0);

/** 셰이더 조각. w는 부풀기 전 표면의 자리(cm) */
export const WELT_GLSL = /* glsl */ `
uniform vec4 uWelt[${C.welts}]; uniform int uWeltN;
float weltCore(float s){ return ${C.weltR.toFixed(3)}*(.4+.6*s); }
float weltH(vec3 w){ float h=0.; for(int i=0;i<uWeltN;i++){ float s=uWelt[i].w, x=min(1.,distance(w,uWelt[i].xyz)/weltCore(s)); h=max(h,${C.weltH.toFixed(3)}*s*(1.-x*x)*(1.-x*x)); } return h; }
// x: 솟은 살, y: 둘레의 붉은 기, z: 침 자국
vec3 weltAt(vec3 w){ vec3 o=vec3(0.); float n=.5+.25*sin(w.x*2.9+w.z*1.7)+.25*sin(w.z*3.7-w.y*2.3+1.);
  for(int i=0;i<uWeltN;i++){ float s=uWelt[i].w, d=distance(w,uWelt[i].xyz), a=weltCore(s), k=smoothstep(.02,.3,s);
    o=max(o,k*vec3(smoothstep(a*1.05,a*.55,d),smoothstep(a*(2.3+.7*n),a*.8,d),smoothstep(.13,.06,d))); } return o; }
vec3 weltTint(vec3 c, vec3 q){ c=mix(c,vec3(.74,.045,.04)*(.55+.6*dot(c,vec3(.33))),q.y*.86); c=mix(c,vec3(1.,.27,.2),q.x*.78); return mix(c,vec3(.2,.004,.006),q.z*.9); }
`;
/** 다른 재질에도 자국을 입힌다. 표면이 솟고 붉어지며, 털은 자국 위에서 눕는다. k: 붉은 정도 (검은 코는 덜 붉다) */
export function addWelts<T extends THREE.Material>(m: T, fur = false, k = 1): T {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r); Object.assign(s.uniforms, WELTS);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWelt; ${WELT_GLSL}`)
      .replace('#include <project_vertex>', 'if(uWeltN>0){ vWelt=(modelMatrix*vec4(transformed,1.)).xyz; transformed+=normalize(objectNormal)*weltH(vWelt)/length(modelMatrix[1].xyz); }\n#include <project_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWelt; ${WELT_GLSL}`)
      .replace('#include <roughnessmap_fragment>', `if(uWeltN>0){ vec3 q=weltAt(vWelt)*${k.toFixed(2)}; ${fur ? 'if(uK>0.&&uK>1.-q.x*1.1) discard;' : ''} diffuseColor.rgb=weltTint(diffuseColor.rgb,q); }\n#include <roughnessmap_fragment>`);
  };
  m.customProgramCacheKey = () => `${key()}|welt${fur}${k}`;
  return m;
}
