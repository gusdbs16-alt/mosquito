import * as THREE from 'three';
import { rng } from '../core/vec';
import { mat } from './detail';
import { WELTS, WELT_GLSL } from './welts';

/** 털 가닥이 보이는 거리. 이보다 멀면 껍질(furMaterial)만으로 충분하다 */
export const STRAND_FAR = 60;
const FULL = 20;  // 이 안에서는 심은 것을 모두 그리고, 밖에서는 절반만 그린다

/** 눈앞을 스치는 한 올이 화면을 가리지 않도록 아주 가까우면 가늘어지고, 멀어지면 짧아져 사라진다 */
function strandMaterial() {
  const m = mat('plain', { roughness: 0.85, heat: 0.6, vertexColors: true }), before = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    Object.assign(s.uniforms, WELTS); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${WELT_GLSL}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normalize(normal*.55+vec3(0.,1.,0.));') // 원뿔의 면이 아니라 털이 뻗은 쪽으로 빛을 받는다
      .replace('#include <project_vertex>', `{ float far=length((modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz); if(uWeltN>0){ vec3 q=weltAt((modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz); transformed*=1.-.85*q.x; vColor.rgb=mix(vColor.rgb,vColor.rgb*vec3(1.,.2,.17),q.y*.85); }
        transformed*=smoothstep(.7,2.2,far)*(1.-smoothstep(${(STRAND_FAR * 0.7).toFixed(1)},${STRAND_FAR.toFixed(1)},far)); }
        #include <project_vertex>`);
  };
  m.customProgramCacheKey = () => 'strand';
  return m;
}
const cones = new Map<boolean, THREE.BufferGeometry>();
function cone(curl: boolean) {
  const old = cones.get(curl); if (old) return old;
  const g = new THREE.ConeGeometry(1, 1, 3, 4, true).translate(0, 0.5, 0), p = g.getAttribute('position'), c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, p.getZ(i) + y * y * (curl ? 14 : 9)); c.fill(0.5 + 0.55 * Math.min(1, y * 1.6), i * 3, i * 3 + 3); } // 속은 어둡고 끝은 밝다
  g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); cones.set(curl, g); return g;
}

export interface Planting {
  count: number; tall: number; wide: number; curl: boolean; seed: number; /** 털이 눕는 쪽 */ comb: [number, number, number]; /** 덩이의 크기 */ cell: number;
  /** 심지 않을 곳 (기준 자세) */ skip?: (x: number, y: number, z: number) => boolean; bones?: THREE.Bone[]; /** 덩이를 다는 물건 */ parent: THREE.Object3D;
}
interface Tuft { m: THREE.InstancedMesh; at: THREE.Vector3; r: number; n: number }

/** 표면에 털을 한 올씩 심는다. 뼈마다, 자리마다 덩이로 나눠 모기 가까이 있는 덩이만 그린다 */
export class Strands {
  private tufts: Tuft[] = [];
  constructor(src: THREE.Mesh, o: Planting) {
    const G = src.geometry, P = G.getAttribute('position'), N = G.getAttribute('normal'), F = G.getAttribute('aFur'), K = G.getAttribute('color'), I = G.getIndex()!, r = rng(o.seed);
    const sk = src instanceof THREE.SkinnedMesh ? src : null, SI = G.getAttribute('skinIndex'), V = new THREE.Vector3(), at = new Float32Array(P.count * 3);
    // 누운 자세의 피부 위 자리를 가장 가까운 뼈의 좌표로 옮겨 두면, 뼈가 움직일 때 털도 따라간다
    for (let i = 0; i < P.count; i++) { V.fromBufferAttribute(P, i); if (sk) sk.applyBoneTransform(i, V); V.toArray(at, i * 3); }
    const toBone = o.bones?.map((b) => b.matrixWorld.clone().invert().multiply(src.matrixWorld)), rest = sk?.skeleton.boneInverses;
    const lots = new Map<string, { bone: number; m: number[]; c: number[] }>(), n = new THREE.Vector3(), d = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), spin = new THREE.Quaternion(), S = new THREE.Vector3(), M = new THREE.Matrix4(), R = new THREE.Matrix3();
    const turns = rest?.map((m) => new THREE.Matrix3().setFromMatrix4(m));
    for (let k = 0, tries = 0; k < o.count && tries < o.count * 5; tries++) {
      const t = Math.floor((r() * I.count) / 3) * 3, a = I.getX(t), b = I.getX(t + 1), c = I.getX(t + 2), fur = F.getX(a);
      let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v;
      const x = P.getX(a) * w + P.getX(b) * u + P.getX(c) * v, y = P.getY(a) * w + P.getY(b) * u + P.getY(c) * v, z = P.getZ(a) * w + P.getZ(b) * u + P.getZ(c) * v;
      if (fur < 0.12 || r() > 0.6 + fur * 0.35 || o.skip?.(x, y, z)) continue; // 긴 털일수록 촘촘하게
      const bone = sk ? SI.getX(a) : -1, lay = o.curl ? 0.9 : 0.6;
      V.set(at[a * 3] * w + at[b * 3] * u + at[c * 3] * v, at[a * 3 + 1] * w + at[b * 3 + 1] * u + at[c * 3 + 1] * v, at[a * 3 + 2] * w + at[b * 3 + 2] * u + at[c * 3 + 2] * v);
      n.fromBufferAttribute(N, a); d.set(n.x + o.comb[0] + (r() - 0.5) * lay, n.y + o.comb[1] + (r() - 0.5) * lay, n.z + o.comb[2] + (r() - 0.5) * lay).normalize();
      if (d.dot(n) < 0.3) d.addScaledVector(n, 0.5).normalize();
      if (bone >= 0) { V.applyMatrix4(toBone![bone]); d.applyMatrix3(R.copy(turns![bone])).normalize(); }
      const key = `${bone},${Math.floor(x / o.cell)},${Math.floor(y / o.cell)},${Math.floor(z / o.cell)}`, lot = lots.get(key) ?? { bone, m: [], c: [] }; lots.set(key, lot);
      q.setFromUnitVectors(up, d).multiply(spin.setFromAxisAngle(up, r() * 6.28)); const wide = o.wide * (0.7 + r() * 0.6), l = fur * o.tall * (0.7 + r() * 0.55);
      M.compose(V, q, S.set(wide, l, wide)); lot.m.push(...M.elements); const s = 0.84 + r() * 0.26; lot.c.push(K.getX(a) * s, K.getY(a) * s, K.getZ(a) * s); k++;
    }
    const mt = strandMaterial(), g = cone(o.curl);
    for (const { bone, m, c } of lots.values()) {
      const count = m.length / 16, im = new THREE.InstancedMesh(g, mt, count); (im.instanceMatrix.array as Float32Array).set(m); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(c), 3);
      const mid = new THREE.Vector3(); for (let i = 0; i < count; i++) mid.add(V.set(m[i * 16 + 12], m[i * 16 + 13], m[i * 16 + 14])); mid.divideScalar(count);
      let far = 0; for (let i = 0; i < count; i++) far = Math.max(far, mid.distanceTo(V.set(m[i * 16 + 12], m[i * 16 + 13], m[i * 16 + 14])));
      im.frustumCulled = false; im.visible = false; im.receiveShadow = true; (bone >= 0 ? o.bones![bone] : o.parent).add(im); this.tufts.push({ m: im, at: mid, r: far, n: count });
    }
  }
  /** near가 거짓이면 모두 끈다 */
  update(eye: THREE.Vector3, near: boolean) {
    for (const t of this.tufts) {
      if (!near) { t.m.visible = false; continue; }
      const w = t.m.parent!.matrixWorld, d = at.copy(t.at).applyMatrix4(w).distanceTo(eye) - t.r * w.getMaxScaleOnAxis();
      t.m.visible = d < STRAND_FAR; t.m.count = d < FULL ? t.n : Math.ceil(t.n / 2);
    }
  }
}
const at = new THREE.Vector3();
