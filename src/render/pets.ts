// 매니, 짭담이, 우유, 호빵이의 모습. 94.Many_the_cat의 dune/src/cat.ts에서 가져와 이 게임에 필요한 것만 남겼다.
// 거리장(SDF)으로 몸을 빚고, 뼈대에 자동으로 붙인 뒤, 껍질을 겹쳐 털을 만든다. 모양과 자세는 core/pets.ts에 있다.
import * as THREE from 'three';

import { HOSTS } from '../core/hosts';
import { B, Build, FUR, Face, HOP_FACE, JOINTS, MILK_FACE, PETS, PetDef, PetId, TAIL_N, bareFace, bichonHeadSdf, bodyFur, capsule, clamp, clipped, dogHeadSdf, headColor, headFur, headSdf, joints as jointsOf, legBone, len, lerp, noise2, PetBody, prims as primsOf, smin, smoothstep } from '../core/pets';
import { rng } from '../core/vec';
import type { HostState, Strike } from '../core/sim';
import { addSense } from './detail';
import { STRAND_FAR, Strands } from './strands';
import { addWelts } from './welts';

type V3 = [number, number, number];
/** Surface nets: 거리장에서 매끈한 메시를 뽑는다. */
export function surfaceNets(f: (x: number, y: number, z: number) => number, min: V3, max: V3, cell: number) {
  const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / cell) + 1);
  const at = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k);
  const val = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++)
    val[at(i, j, k)] = f(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);
  const id = new Int32Array(val.length).fill(-1), pos: number[] = [], idx: number[] = [];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let sx = 0, sy = 0, sz = 0, c = 0;
    const edge = (i0: number, j0: number, k0: number, ax: number) => {
      const a = val[at(i + i0, j + j0, k + k0)];
      const b = val[at(i + i0 + (ax === 0 ? 1 : 0), j + j0 + (ax === 1 ? 1 : 0), k + k0 + (ax === 2 ? 1 : 0))];
      if (a < 0 === b < 0) return;
      const t = a / (a - b);
      sx += i0 + (ax === 0 ? t : 0); sy += j0 + (ax === 1 ? t : 0); sz += k0 + (ax === 2 ? t : 0); c++;
    };
    for (let u = 0; u < 2; u++) for (let v = 0; v < 2; v++) { edge(0, u, v, 0); edge(u, 0, v, 1); edge(u, v, 0, 2); }
    if (!c) continue;
    id[at(i, j, k)] = pos.length / 3;
    pos.push(min[0] + (i + sx / c) * cell, min[1] + (j + sy / c) * cell, min[2] + (k + sz / c) * cell);
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) =>
    flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d);
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const s = val[at(i, j, k)] < 0;
    if (s !== val[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
    if (s !== val[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
    if (s !== val[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
  }
  const nor = new Float32Array(pos.length), e = cell * 0.6;
  for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]];
    const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e);
    const l = len(a, b, c) || 1;
    nor[i] = a / l; nor[i + 1] = b / l; nor[i + 2] = c / l;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

const BLACK = new THREE.Color(0x17141a), WHITE = new THREE.Color(0xf6efe6), SKIN = new THREE.Color(0xeab4ab);

/** 오른쪽 등의 흰 줄. 어깨에서 뒤로 넓게 이어지다가 끝이 바깥으로 꺾인다 (x, z, 반너비) */
const HOOK = [[-0.1, 0.16, 0.062], [-0.088, 0.02, 0.05], [-0.1, -0.11, 0.04], [-0.185, -0.185, 0.03]];

/**
 * 사진 속 매니의 무늬: 목과 어깨는 빙 둘러 희고, 어깨 뒤부터 검은 안장이 얹혀 있다.
 * 옆구리의 흰 털은 아래로 갈수록 뒤까지 번진다. 왼쪽 뒷다리는 엉덩이까지 희고 오른쪽은 허벅지까지 검다. 꼬리는 모두 검다.
 */
function bodyBlack(x: number, y: number, z: number): number {
  if (z < -0.47) return 1;
  const tuft = (noise2(x * 24 + 3, z * 24 + y * 17) - 0.5) * 0.05, slow = (noise2(z * 7 + 4, x * 6 + 2) - 0.5) * 0.07;
  const right = smoothstep(-0.07, -0.15, x), up = smoothstep(lerp(0.34, 0.28, right), lerp(0.68, 0.6, right), y);
  const front = lerp(lerp(-0.2, -0.17, right), lerp(0.13, 0.03, right), up) + slow * 0.7 + tuft;
  const hind = smoothstep(-0.12, -0.24, z);
  const low = lerp(lerp(0.42, 0.3, right), x > 0 ? 0.47 : 0.23, hind) + slow + tuft;
  let b = (1 - smoothstep(front - 0.012, front + 0.012, z)) * smoothstep(low - 0.012, low + 0.012, y);
  if (y > 0.45) {
    let d = 1;
    for (let i = 0; i < 3; i++) {
      const [p, q] = [HOOK[i], HOOK[i + 1]], vx = q[0] - p[0], vz = q[1] - p[1], t = clamp(((x - p[0]) * vx + (z - p[1]) * vz) / (vx * vx + vz * vz), 0, 1);
      d = Math.min(d, Math.hypot(x - p[0] - vx * t, z - p[1] - vz * t) - lerp(p[2], q[2], t));
    }
    b *= smoothstep(-0.008, 0.008, d + tuft * 0.6);
  }
  return b;
}

/** 고양이마다 다른 털. 몸의 골격은 모두 같다. */
export interface Coat {
  body(x: number, y: number, z: number): THREE.Color;
  head(x: number, y: number, z: number, nz: number): { c: THREE.Color; pink: number };
  /** 털 길이 배율. 0이면 털이 없다 */
  fur: number;
  lid: THREE.Color; eye: Iris;
  /** 털 껍질 수. 조연은 적게 그린다 */
  shells?: number;
  /** 눈을 가늘게 뜬 정도와 볼의 너비 */
  squint?: number; jowl?: number;
  /** 눈가의 색, 눈 크기 */
  rim?: THREE.Color; eyes?: number;
  /** 몸통이 옆으로 불어난 정도 */
  girth?: number;
  /** 수컷 얼굴: 눈 아래 중안부가 길어진 정도와 볼살 */
  tom?: [number, number];
  /** 밝은 데서처럼 가는 눈동자 */
  slit?: boolean;
  /** 강아지의 몸과 얼굴을 쓴다 */
  dog?: boolean;
  /** 강아지 가운데 비숑. 옷 대신 하네스를 매고 머리가 공처럼 둥글다 */
  bichon?: boolean;
  /** 털이 뭉쳐 곱슬거리는 정도 0~1과 그 촘촘함 */
  curl?: [number, number];
}
type Iris = [string, string, string];
const GREEN: Iris = ['#b9bf9e', '#8b977a', '#4b5646'];
const C = (h: number) => new THREE.Color(h);

export const MANY: Coat = {
  body: (x, y, z) => WHITE.clone().lerp(BLACK, bodyBlack(x, y, z)),
  head: (x, y, z, nz) => { const [b, pink] = headColor(x, y, z, nz); return { c: WHITE.clone().lerp(BLACK, b), pink }; },
  fur: 1, lid: WHITE, eye: GREEN, rim: C(0x4b3a35), girth: 0.13,
};
/** 우유: 사진 속 모습 그대로, 눈처럼 흰 곱슬털에 큰 솜방울 귀가 턱까지 내려오고, 민트색에 갈색 줄이 든 옷을 입은 강아지 */
export const MILK: Coat = {
  body: (x, y, z) => C(0xfffdf9).lerp(C(0xf1e8da), 0.45 * noise2(x * 13 + 2, z * 13 + y * 9) * smoothstep(0.5, 0.1, y)).lerp(C(0xd9c4a4), 0.5 * smoothstep(0.1, 0.02, y)),
  head: (x, y, z) => ({ c: C(0xfffefb).lerp(C(0xd2ad7a), 0.6 * smoothstep(0.17, 0.23, z) * smoothstep(-0.06, -0.085, y) * smoothstep(0.3, 0.7, noise2(x * 46 + 3, y * 30) + 0.25 * smoothstep(0.05, 0.02, Math.abs(x)))).lerp(C(0xf5ecdd), 0.5 * smoothstep(0.12, 0.2, z) * smoothstep(0.03, -0.04, y)), pink: 0 }),
  fur: 1, lid: C(0xfaf5ec), eye: ['#2c1a11', '#170e09', '#0a0604'], shells: 24, dog: true, curl: [1, 96], squint: 0.05,
};
/** 호빵이: 사진 속 모습 그대로, 머리가 몸통보다 큰 솜사탕 같고 눈이 동그란 비숑. 자주색 하네스에 분홍 체크 턱받이를 했다 */
export const HOPPANG: Coat = {
  body: (x, y, z) => C(0xfdfbf7).lerp(C(0xefe3d3), 0.45 * noise2(x * 12 + 5, z * 12 + y * 8) * smoothstep(0.45, 0.08, y)).lerp(C(0xaaa5a3), clipped(x, y, z) * lerp(0.62, 0.95, noise2(x * 19 + 2, z * 19 + y * 14)) * lerp(1, 0.45, smoothstep(0.24, 0.38, z))),
  head: (x, y, z) => ({ c: C(0xfffdf9).lerp(C(0xcfc6c0), 0.4 * smoothstep(0.14, 0.19, z) * smoothstep(0.075, 0.03, Math.abs(x)) * smoothstep(0.0, 0.035, y) * smoothstep(0.12, 0.06, y)).lerp(C(0xecdcc8), 0.35 * smoothstep(0.2, 0.26, z) * smoothstep(-0.03, -0.07, y)), pink: 0 }),
  fur: 1.3, lid: C(0xf8f2e8), eye: ['#38241a', '#1d120d', '#0b0706'], shells: 24, squint: 0.08, dog: true, bichon: true, curl: [0.3, 74],
};
/** 짭담이: 사진 속 모습 그대로, 등은 연한 치즈색이고 얼굴 가운데와 가슴, 배, 다리는 흰 수고양이. 중안부가 길고 볼이 빵빵하다 */
const CHEESE = C(0xecc292), CHEESE_DARK = C(0xd09c68);
export const JJABDAM: Coat = {
  body: (x, y, z) => {
    const n = (noise2(x * 22 + 7, z * 22 + y * 15) - 0.5) * 0.06, w = noise2(x * 8 + 1, z * 8 + y * 5) * 2.2;
    if (z < -0.46) { // 꼬리: 밑동은 등과 같은 색, 끝으로 갈수록 고리가 또렷하고, 끝은 희다
      const ring = smoothstep(0.0, 0.7, Math.sin(z * 66 + w)), far = smoothstep(-0.55, -0.9, z);
      return CHEESE.clone().lerp(WHITE, (1 - ring) * 0.5 * far).lerp(CHEESE_DARK, ring * lerp(0.45, 0.85, far)).lerp(WHITE, smoothstep(-1.01, -1.04, z + n * 0.4));
    }
    // 등을 덮은 치즈색의 아래 끝. 뒷다리 앞에서 흰 물결이 뒤쪽 위로 비스듬히 올라온다
    const wave = Math.exp(-(((z + 0.1 + (y - 0.4) * 0.55) / 0.055) ** 2));
    const low = 0.39 + 0.19 * wave + 0.06 * smoothstep(0.06, 0.2, z) - 0.07 * smoothstep(-0.2, -0.34, z) + n;
    const nape = smoothstep(0.02, -0.02, z - 0.23 - (y - 0.55) * 0.62 + n);
    const stripe = smoothstep(0.0, 0.9, Math.sin(z * 74 + y * 7 + w * 0.8)) * lerp(0.62, 0.22, smoothstep(0.5, 0.66, y)) + 0.35 * smoothstep(0.05, 0.02, Math.abs(x)) * smoothstep(0.6, 0.66, y);
    return WHITE.clone().lerp(CHEESE.clone().lerp(CHEESE_DARK, stripe), smoothstep(low - 0.014, low + 0.014, y) * nape);
  },
  head: (x0, y, z, nz) => {
    const x = Math.abs(x0), n = (noise2(x0 * 32 + 9, y * 24 + z * 16) - 0.5) * 0.03, pink = headColor(x0, y, z, nz)[1], front = smoothstep(0.0, 0.05, z);
    const blaze = lerp(0.07, 0.004, smoothstep(0.0, 0.15, y)) + n * 0.7; // 코에서 이마로 좁아지는 흰 세모
    const chin = lerp(0.0, -0.07, smoothstep(0.075, 0.165, x)) + n;
    const white = Math.max((1 - smoothstep(blaze - 0.007, blaze + 0.007, x)) * front * (y < 0.16 ? 1 : 0), 1 - smoothstep(chin - 0.01, chin + 0.01, y));
    const stripe = smoothstep(0.3, 0.85, Math.sin(x * 88 + noise2(x0 * 12, y * 12) * 2)) * smoothstep(0.06, 0.11, y) * 0.5 + smoothstep(0.55, 0.95, Math.sin((y - x * 0.35) * 105)) * smoothstep(0.12, 0.15, x) * 0.4;
    return { c: CHEESE.clone().lerp(CHEESE_DARK, clamp(stripe, 0, 1)).lerp(WHITE, white), pink };
  },
  fur: 1, lid: C(0xffdcae), eye: ['#cfd3b0', '#98a283', '#535c46'], shells: 20, squint: 0.3, slit: true,
  rim: C(0xa98464), eyes: 0.9, girth: 0.09, tom: [0.032, 0.22],
};

/** 우유의 옷이 덮는 부위. 목은 둥글게 파이고, 앞다리는 소매 없이 드러나고, 배 쪽 단은 엉덩이로 갈수록 올라간다 */
const KNIT = /* glsl */ `
float neckGap(vec3 p){ return .655-p.y-.6*(p.z-.15); }
float armGap(vec3 p){ float leg=max(length(vec2(abs(p.x)-.13,p.z-.255))-.098,p.y-.285); return min((length(vec3((abs(p.x)-.185)/.12,(p.y-.285)/.13,(p.z-.255)/.112))-1.)*.115,leg); }
float hemGap(vec3 p){ return min(p.z+.355,p.y-.2-.24*smoothstep(-.08,-.34,p.z)-.003*sin(p.x*60.)); }
float knitGap(vec3 p){ return min(min(neckGap(p),armGap(p)),hemGap(p)); }
float suitMask(vec3 p){ return step(0.,knitGap(p)); }`;

/** 호빵이의 하네스: 목과 가슴을 두르는 띠, 등의 이음 띠, 목 앞의 턱받이 */
const HARNESS = /* glsl */ `
float neckLine(vec3 p){ return p.y+.37*(p.z-.42)-.535; }
vec2 bibUv(vec3 p){ return vec2(atan(p.x,p.z-.22)/2.3+.5,1.+(neckLine(p)+.012)/.175); }
float strapMask(vec3 p){ return max(max(step(abs(neckLine(p)),.021),step(abs(p.z-.055),.02)),step(abs(p.x),.02)*step(.5,p.y)*step(.05,p.z)*step(neckLine(p),0.)*step(p.z,.24)); }
float bibMask(vec3 p){ vec2 b=bibUv(p); return step(.24,p.z)*step(b.y,1.)*step(length(vec2((b.x-.5)*2.08,(1.-b.y)*1.04)),1.); }
float suitMask(vec3 p){ return max(strapMask(p),bibMask(p)); }`;
/** 위의 KNIT, HARNESS와 같은 식. 털을 심지 않을 자리를 고를 때 쓴다 */
const knitGap = (x: number, y: number, z: number) => Math.min(0.655 - y - 0.6 * (z - 0.15), z + 0.355, y - 0.2 - 0.24 * smoothstep(-0.08, -0.34, z), (len((Math.abs(x) - 0.185) / 0.12, (y - 0.285) / 0.13, (z - 0.255) / 0.112) - 1) * 0.115);
const strapped = (x: number, y: number, z: number) => {
  const n = y + 0.37 * (z - 0.42) - 0.535, b = [Math.atan2(x, z - 0.22) / 2.3, 1 + (n + 0.012) / 0.175];
  return Math.abs(n) < 0.027 || Math.abs(z - 0.055) < 0.026 || (Math.abs(x) < 0.026 && y > 0.5 && z > 0.05 && z < 0.24 && n < 0) || (z > 0.24 && b[1] < 1 && Math.hypot(b[0] * 2.08, (1 - b[1]) * 1.04) < 1.02);
};
const SHELLS = 28;
/** 껍질 사이가 눈에 벌어져 보이는 정도(라디안). 이보다 벌어지면 껍질을 걷고 한 올씩 심은 털(strands.ts)이 대신한다 */
const GAP = /* glsl */ 'float bare=smoothstep(.0042,.0095,vGap);';
const MASK: Record<Build, string> = { cat: 'float suitMask(vec3 p){ return 0.; }', dog: KNIT, bichon: HARNESS };
export function furMaterial(shell: number, height: number, skinCell: number, uSuit = { value: 0 }, of = SHELLS, build: Build = 'cat', [clump, fine]: [number, number] = [0, 100], head = false) {
  const curl = build !== 'cat';
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, envMapIntensity: 0.9, alphaToCoverage: shell > 0 });
  const k = shell / of;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uK: { value: k }, uSuit });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float aFur; varying vec3 vRest; varying float vFur,vGap; uniform float uK;`)
      .replace('#include <project_vertex>', `#include <project_vertex>\nvGap=aFur*${(height / of).toFixed(6)}*length(modelMatrix[1].xyz)/max(.2,-mvPosition.z);`)
      .replace('#include <begin_vertex>', `vRest=position; vFur=aFur;
        vec3 comb=normalize(normal+vec3(0.,${build === 'dog' ? '-.2,0.' : curl ? '-.35,-.1' : '-.35,-.75'})*uK);
        vec3 transformed=position+comb*(uK*aFur*${height.toFixed(4)});`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vRest; varying float vFur,vGap; uniform float uK,uSuit; ${MASK[build]}
        float curls(vec3 p){ p+=.013*vec3(sin(p.y*41.),sin(p.z*37.),sin(p.x*43.)); vec3 q=p*${fine.toFixed(1)}; return clamp(.5+.36*dot(sin(q),cos(q.zxy)),0.,1.); }
        float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 q=(vRest${curl ? `+uK*${build === 'dog' ? '.019' : '.011'}*vec3(sin(vRest.y*105.+vRest.z*40.),sin(vRest.z*115.+vRest.x*50.),sin(vRest.x*110.+vRest.y*45.))` : ''})*${(1 / skinCell).toFixed(1)}; vec3 c=floor(q); float r=h31(c);
          if(uSuit>.5&&${head ? '' : 'uK>0.&&'}suitMask(vRest)>.5${build === 'dog' && !head ? '&&suitMask(vRest+vec3(0.,.026,0.))>.5' : ''}) discard;
          float lock=${clump ? `mix(1.,curls(vRest),${clump.toFixed(2)})` : '1.'}, k=uK/mix(.5,1.,lock);
          ${GAP} if(uK>0.){ if(uK>1.05-bare*1.05) discard; float d=length(fract(q)-.5); float rad=.74-k*.46; if(vFur<.05||r<k*.9||d>rad) discard; diffuseColor.a=smoothstep(rad,rad-.22,d); }
          r=mix(r,.35+.3*curls(vRest*2.3+vRest.zxy*.7),bare); float lum=dot(diffuseColor.rgb,vec3(.33));
          diffuseColor.rgb*=mix(mix(.62,.8,lum),1.08,uK)*(.88+.24*r)*mix(1.,.72+.3*curls(vRest*vec3(9.,9.,2.2)),bare)${clump ? `*mix(vec3(${build === 'dog' ? '.85,.835,.82' : '.78,.745,.70'}),vec3(1.05),lock)` : ''}; }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float fr=pow(1.-clamp(dot(normalize(vViewPosition),normalize(vNormal)),0.,1.),3.);
          totalEmissiveRadiance+=(diffuseColor.rgb+.05)*vec3(.55,.7,1.)*fr*.1*uK; }`);
  };
  m.customProgramCacheKey = () => `fur-${height}-${skinCell}-${build}-${clump}-${fine}-${head}`;
  addSense(m, `mix(.98,.56,smoothstep(.24,.5,vFur${head ? '' : '*.9'}))`);
  addWelts(m, true); return m;
}

function paint(g: THREE.BufferGeometry, f: (x: number, y: number, z: number, nz: number) => { c: THREE.Color; fur: number }) {
  const p = g.attributes.position, n = g.attributes.normal;
  const col = new Float32Array(p.count * 3), fur = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const r = f(p.getX(i), p.getY(i), p.getZ(i), n.getZ(i));
    r.c.toArray(col, i * 3); fur[i] = r.fur;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aFur', new THREE.BufferAttribute(fur, 1));
}

/** 우유의 옷: 민트와 갈색 줄무늬의 보송한 뜨개. 겹(k)을 쌓아 가장자리까지 보풀이 일게 한다 */
const KNIT_SHELLS = 5;
function knitMaterial(k = 0) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, alphaToCoverage: k > 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uK = { value: k };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; varying float vGap; uniform float uK;').replace('#include <begin_vertex>', 'vRest=position; vec3 transformed=position+normal*(.022+uK*.02)-vec3(0.,.005,0.)*uK;').replace('#include <project_vertex>', '#include <project_vertex>\nvGap=.004*length(modelMatrix[1].xyz)/max(.2,-mvPosition.z);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRest; varying float vGap; uniform float uK; ${KNIT}
        float kh(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
        float kn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(kh(i),kh(i+vec3(1,0,0)),f.x),mix(kh(i+vec3(0,1,0)),kh(i+vec3(1,1,0)),f.x),f.y),mix(mix(kh(i+vec3(0,0,1)),kh(i+vec3(1,0,1)),f.x),mix(kh(i+vec3(0,1,1)),kh(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float wob=(kn(vRest*70.)-.5)*.009+(kn(vRest*24.)-.5)*.008, gap=knitGap(vRest)+wob*uK; if(gap<0.) discard;
          vec3 q=vRest*240., c=floor(q); float r=kh(c); ${GAP} if(uK>0.&&uK>1.05-bare*1.05) discard;
          // 코앞에서는 보풀 대신 뜨개코가 보인다: V자로 맞물린 실
          float sa=atan(vRest.x,vRest.y-.46)*34., sb=vRest.z*190., side=fract(sa)-.5, row=fract(sb+abs(side)*1.5), yarn=1.-smoothstep(.18,.5,abs(row-.5)), ply=.5+.5*sin((row*2.+sa*1.5+sb)*6.283+sign(side)*1.2), stitch=(.42+.7*yarn*smoothstep(.5,.4,abs(side))*smoothstep(0.,.07,abs(side)))*(.86+.2*ply)*(.92+.16*kn(vRest*400.));
          if(uK>0.){ float d=length(fract(q)-.5), rad=.78-uK*.42; if(r<uK*.75||d>rad) discard; diffuseColor.a=smoothstep(rad,rad-.22,d); }
          // 줄은 목둘레와 나란히 시작해 등과 배를 돌며 조금씩 곧게 선다
          float w=.5+.5*sin(atan(vRest.z+.55,1.075-vRest.y)*92.+wob*90.+1.2);
          float brown=smoothstep(.66,.8,w);
          float line=min(neckGap(vRest),min(armGap(vRest),hemGap(vRest)))+wob*.7; brown*=smoothstep(.05,.056,line); // 단마다 민트색 테와 갈색 줄을 두른다
          brown=mix(brown,smoothstep(.021,.025,line),1.-smoothstep(.034,.038,line));
          vec3 col=mix(vec3(.58,.85,.87),vec3(.27,.155,.085),brown);
          diffuseColor.rgb=col*mix(mix(.72,1.12,uK)*(.86+.28*r),stitch,bare); }`);
  };
  m.customProgramCacheKey = () => 'knit';
  return m;
}
/** 호빵이의 턱받이: 분홍 체크에 하얀 레이스, 이름을 수놓았다 */
function bibTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 400; const x = c.getContext('2d')!;
  const edge = (grow: number, wave: number) => { x.beginPath(); x.moveTo(512 - 470 - grow, 0); for (let i = 0; i <= 240; i++) { const a = Math.PI * (1 - i / 240), w = wave * Math.abs(Math.sin(i / 240 * Math.PI * 13)); x.lineTo(512 + Math.cos(a) * (462 + grow + w), Math.sin(a) * (350 + grow + w)); } x.closePath(); };
  x.fillStyle = '#fffaf4'; edge(0, 34); x.fill(); x.save(); edge(-14, 0); x.clip(); x.fillStyle = '#fbeee8'; x.fillRect(0, 0, 1024, 400);
  x.fillStyle = 'rgba(222,92,88,.46)'; for (let i = 0; i < 1024; i += 64) { x.fillRect(i, 0, 32, 400); x.fillRect(0, i, 1024, 32); }
  x.restore(); x.font = '700 124px "IBM Plex Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  x.strokeStyle = '#c9474c'; x.lineWidth = 16; x.strokeText('호빵', 512, 196); x.fillStyle = '#fffdf8'; x.fillText('호빵', 512, 196);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** 호빵이의 하네스: 자주색 띠와 파랑, 노랑 버클, 턱받이 */
function harnessMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 }), bib = { value: bibTexture() };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBib = bib;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', 'vRest=position; vec3 transformed=position+normal*.027;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRest; uniform sampler2D uBib; ${HARNESS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float strap=strapMask(vRest); vec2 b=bibUv(vRest); vec4 cloth=texture2D(uBib,b);
          if(strap<.5&&(bibMask(vRest)<.5||cloth.a<.5)) discard;
          float n=neckLine(vRest), a=atan(vRest.x,vRest.z-.22), weave=.9+.1*sin((vRest.x+vRest.y+vRest.z)*900.);
          vec3 s=vec3(.21,.012,.035)*weave*(abs(n)<.021?mix(1.,.6,smoothstep(.013,.019,abs(n))):1.);
          if(abs(n)<.021&&a<-.62&&a>-1.12) s=a<-.86?vec3(.95,.62,.03):vec3(.02,.16,.62);
          diffuseColor.rgb=strap>.5?s:cloth.rgb; }`);
  };
  m.customProgramCacheKey = () => 'harness';
  return m;
}
/** 우유의 빨간 체크 목도리 */
let plaid: THREE.CanvasTexture | null = null;
function plaidTexture() {
  if (plaid) return plaid;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!;
  x.fillStyle = '#a5121f'; x.fillRect(0, 0, 128, 128);
  for (const [at, w, col] of [[14, 26, 'rgba(24,40,30,.62)'], [74, 10, 'rgba(24,40,30,.5)'], [54, 3, 'rgba(238,214,150,.8)'], [100, 3, 'rgba(245,240,232,.75)']] as const) { x.fillStyle = col; x.fillRect(at, 0, w, 128); x.fillRect(0, at, 128, w); }
  x.fillStyle = 'rgba(255,250,244,.92)'; for (const [a, b] of [[62, 24], [112, 66], [66, 92], [24, 112], [92, 8]]) { x.beginPath(); x.arc(a, b, 4, 0, 7); x.fill(); }
  plaid = new THREE.CanvasTexture(c); plaid.colorSpace = THREE.SRGBColorSpace; plaid.wrapS = plaid.wrapT = THREE.RepeatWrapping; plaid.repeat.set(8, 2); plaid.anisotropy = 8; return plaid;
}

function eyeTexture([a, b, d]: Iris, slit = false) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  x.fillStyle = '#0b0a08'; x.fillRect(0, 0, 256, 256);
  const g = x.createRadialGradient(128, 128, 40, 128, 128, 112);
  g.addColorStop(0, a); g.addColorStop(0.62, b); g.addColorStop(0.9, d); g.addColorStop(1, '#14170a');
  x.fillStyle = g; x.beginPath(); x.arc(128, 128, 112, 0, 7); x.fill();
  x.globalAlpha = 0.25;
  for (let i = 0; i < 90; i++) {
    const a = i / 90 * 6.283; x.strokeStyle = i % 2 ? '#ffffd8' : d; x.lineWidth = 2;
    x.beginPath(); x.moveTo(128 + Math.cos(a) * 52, 128 + Math.sin(a) * 52); x.lineTo(128 + Math.cos(a) * 104, 128 + Math.sin(a) * 104); x.stroke();
  }
  x.globalAlpha = 1;
  x.fillStyle = '#050406'; x.beginPath(); x.ellipse(128, 128, slit ? 40 : 82, 84, 0, 0, 7); x.fill();
  x.fillStyle = 'rgba(255,255,255,.96)'; x.beginPath(); x.arc(98, 88, 19, 0, 7); x.fill();
  x.fillStyle = 'rgba(255,255,255,.5)'; x.beginPath(); x.arc(158, 164, 9, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 몸과 머리의 모양은 한 번만 빚어 모든 고양이가 나눠 쓴다 */
const shapes: Record<Build, { body?: THREE.BufferGeometry; head?: THREE.BufferGeometry }> = { cat: {}, dog: {}, bichon: {} };
const copy = (g: THREE.BufferGeometry) => { const o = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) o.setAttribute(k, g.attributes[k]); o.setIndex(g.index); return o; };

/** 나눠 쓰는 모양은 두고 이 고양이의 꼭짓점만 옮긴다 */
function warp(g: THREE.BufferGeometry, f: (v: THREE.Vector3) => void) {
  const p = g.attributes.position.clone() as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { f(v.fromBufferAttribute(p, i)); p.setXYZ(i, v.x, v.y, v.z); }
  g.setAttribute('position', p);
}

/** 때리는 앞발: +x로 뻗은 짧은 팔. 자는 몸에서 하나가 더 튀어나온 것처럼 보이지 않게 발끝만 크다 */
function armGeometry(def: PetDef, coat: Coat) {
  const R = def.build === 'cat' ? 0.06 : 0.08;
  const g = surfaceNets((x, y, z) => smin(capsule(x, y, z, { a: [0, 0, 0], b: [0.4, 0, 0], ra: R * 1.15, rb: R * 0.95, bone: 0 }), capsule(x, y, z, { a: [0.42, 0, 0], b: [0.47, -0.01, 0], ra: R * 1.2, rb: R * 1.15, bone: 0 }), 0.04), [-0.15, -0.18, -0.18], [0.65, 0.18, 0.18], 0.016);
  paint(g, (x) => ({ c: coat.body(0.13, lerp(0.4, 0.04, clamp(x / 0.45, 0, 1)), 0.26), fur: def.build === 'cat' ? 0.4 : 0.6 }));
  return g;
}
const COATS: Record<PetId, Coat> = { many: MANY, jjabdam: JJABDAM, milk: MILK, hoppang: HOPPANG };

export class Pet {
  readonly root = new THREE.Group();
  private bones: THREE.Bone[] = [];
  private rest: THREE.Vector3[] = [];
  private head = new THREE.Group();
  private lids: THREE.Group[] = [];
  /** 매니 말고는 눈을 감으면 눈알과 눈꺼풀 대신 웃는 눈 선을 보인다 */
  private eyes: THREE.Object3D[] = [];
  private naps: THREE.Object3D[] = [];
  private maw = new THREE.Group();
  private tongue!: THREE.Mesh;
  private uSuit = { value: 0 };
  private suit!: THREE.SkinnedMesh;
  private build: Build;
  private coat: Coat;
  private def: PetDef;
  private shells: THREE.Mesh[] = [];
  private hair: Strands[] = [];
  private paw!: Strands;
  private arm = new THREE.Group();
  private rev = -1;
  private body: PetBody;
  private at = new THREE.Vector3();

  constructor(readonly id: PetId) {
    this.def = PETS[id]; this.coat = COATS[id]; this.build = this.def.build; this.body = HOSTS.find((h) => h.id === id)!.groups[0].pet!;
    this.uSuit.value = this.build === 'cat' ? 0 : 1;
    this.buildBody();
    this.buildHead();
    if (this.build === 'dog') this.buildScarf();
    this.root.scale.setScalar(this.def.scale); this.stand();
    this.head.rotation.set(...this.def.head); this.applyPose(0, 0); for (const l of this.lids) l.rotation.x = 0.95;
    this.root.updateMatrixWorld(true);
    this.plant();
    const g = armGeometry(this.def, this.coat); for (let i = 0; i <= 20; i++) { const m = new THREE.Mesh(g, furMaterial(i, FUR.body(this.build), 0.0046, { value: 0 }, 20, this.build, this.coat.curl, true)); m.castShadow = i === 0; this.arm.add(m); }
    this.arm.visible = false; this.root.add(this.arm);
    this.paw = new Strands(this.arm.children[0] as THREE.Mesh, { count: 9000, tall: FUR.body(this.build), wide: 0.001, curl: this.build !== 'cat', seed: 77, comb: [0.5, 0, 0], cell: 0.2, parent: this.arm });
  }

  /** 자다가 가끔 고개를 까딱인다 */
  private flick(t: number) { const p = (t + this.id.length * 2.3) % (7 + (this.id.length & 3)); return p < 0.5 ? Math.sin(p * 25) * 0.035 * (1 - p * 2) : 0; }
  /** 코어가 정한 자리로 옮긴다 */
  private stand() { const { at, yaw } = this.body.state; this.at.set(at.x, at.y + 8, at.z); this.root.position.set(at.x, at.y, at.z); this.root.rotation.y = yaw; }
  private applyPose(t: number, wag: number) {
    const b = this.bones, P = this.body.pose.joints, breath = Math.sin(t * (this.build === 'cat' ? 1.7 : 1.35) + this.id.length) * 0.006;
    b.forEach((o, i) => { const j = P[i]; o.position.copy(this.rest[i]); o.rotation.set(...j.r); o.scale.setScalar(j.s); });
    b[B.hips].position.y = this.body.pose.hipY; b[B.spine].scale.setScalar(1 + breath);
    for (let i = 0; i < TAIL_N; i++) b[B.tail + i].rotation.y += Math.sin(t * lerp(0.9, 9, wag) - i * 0.4) * lerp(0.025, 0.16, wag);
  }

  /** 가까이에서 보이는 한 올 한 올의 털. 멀리서는 껍질이 털을 대신한다 */
  private plant() {
    const { build } = this, curl = build !== 'cat', head = this.shells.find((q) => q.parent === this.head)!, seed = this.id.length * 97 + 5, wide = curl ? 0.0011 : 0.0009;
    const suit = (x: number, y: number, z: number) => (build === 'dog' ? knitGap(x, y, z) > -0.012 : build === 'bichon' ? strapped(x, y, z) : false);
    this.hair.push(new Strands(this.shells[0], { count: 95000, tall: FUR.body(build), wide, curl, seed, comb: curl ? [0, -0.2, 0] : [0, -0.25, -0.65], cell: 0.17, bones: this.bones, parent: this.root, skip: (x, y, z) => suit(x, y, z) || (y < 0.012 && !curl) }));
    this.hair.push(new Strands(head, { count: 42000, tall: FUR.head(build), wide, curl, seed: seed + 1, comb: curl ? [0, -0.15, 0] : [0, -0.15, -0.35], cell: 0.13, parent: this.head }));
  }

  private buildBody() {
    const dog = !!this.coat.dog, build = this.build, shape = shapes[build], joints = jointsOf(build), prims = primsOf(build);
    const torso = prims.slice(0, 4), limbs = prims.slice(4);
    const sdf = (x: number, y: number, z: number) => {
      let d = 9;
      for (const p of torso) d = smin(d, capsule(x, y, z, p), 0.09);
      for (const p of limbs) d = smin(d, capsule(x, y, z, p), 0.045);
      return d;
    };
    const first = !shape.body, g = copy(shape.body ??= surfaceNets(sdf, [-0.36, -0.05, -1.24], [0.36, 0.92, 0.64], 0.0175));
    const paws = [0, 1, 2, 3].map((l) => JOINTS[legBone(l, 2)].p);
    const bean = (x: number, y: number, z: number) => y < 0.012 && paws.some((p) => {
      const dx = x - p[0], dz = z - p[2] - 0.02;
      return Math.hypot(dx, dz) < 0.026 || [-0.03, 0, 0.03].some((o) => Math.hypot(dx - o, dz - 0.05 + Math.abs(o) * 0.4) < 0.013);
    });
    paint(g, (x, y, z) => ({
      c: bean(x, y, z) ? SKIN : this.coat.body(x, y, z),
      fur: bean(x, y, z) ? 0 : bodyFur(this.def, x, y, z),
    }));
    const fat = this.coat.girth;
    if (first) {
    const p = g.attributes.position, si = new Uint16Array(p.count * 4), sw = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) {
      const ds = prims.map((q) => ({ d: capsule(p.getX(i), p.getY(i), p.getZ(i), q), b: q.bone })).sort((a, b) => a.d - b.d).slice(0, 4);
      let sum = 0;
      const ws = ds.map((q) => { const v = Math.exp(-(q.d - ds[0].d) / 0.03); sum += v; return v; });
      ds.forEach((q, k) => { si[i * 4 + k] = q.b; sw[i * 4 + k] = ws[k] / sum; });
    }
    for (const o of [g, shape.body]) { o.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); o.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); }
    }
    if (fat) warp(g, (v) => { // 옆구리는 벌어지고 배는 처진다. 목 테가 닿는 곳과 다리는 그대로 둔다
      const w = smoothstep(0.2, 0.36, v.y) * smoothstep(0.7, 0.55, v.y) * smoothstep(-0.5, -0.36, v.z);
      v.y -= fat * 0.3 * smoothstep(0.42, 0.26, v.y) * smoothstep(0.16, 0.08, Math.abs(v.x)) * smoothstep(-0.4, -0.2, v.z) * smoothstep(0.42, 0.25, v.z) * smoothstep(0.12, 0.2, v.y); v.x *= 1 + fat * w;
    });

    joints.forEach((j, i) => {
      const b = new THREE.Bone(), v = new THREE.Vector3(...j.p);
      if (j.parent >= 0) v.sub(new THREE.Vector3(...joints[j.parent].p));
      b.position.copy(v);
      this.bones[i] = b; this.rest[i] = v.clone();
      (j.parent < 0 ? this.root : this.bones[j.parent]).add(b);
    });
    this.root.updateMatrixWorld(true);
    const sk = new THREE.Skeleton(this.bones);
    const all = this.coat.shells ?? SHELLS, shells = this.coat.fur ? all : 0;
    for (let s = 0; s <= shells; s++) {
      const m = new THREE.SkinnedMesh(g, furMaterial(s, FUR.body(build), 0.0046, this.uSuit, all, build, this.coat.curl));
      m.bind(sk, new THREE.Matrix4());
      m.frustumCulled = false;
      m.castShadow = s === 0; m.userData.shell = s;
      m.receiveShadow = true;
      this.root.add(m); this.shells.push(m);
    }
    if (!dog) return;
    this.suit = new THREE.SkinnedMesh(g, build === 'bichon' ? harnessMaterial() : knitMaterial());
    this.suit.bind(sk, new THREE.Matrix4());
    this.suit.frustumCulled = false; this.suit.castShadow = this.suit.receiveShadow = true;
    if (build === 'dog') for (let i = 1; i <= KNIT_SHELLS; i++) { const m = new THREE.SkinnedMesh(g, knitMaterial(i / KNIT_SHELLS)); m.bind(sk, new THREE.Matrix4()); m.frustumCulled = false; m.receiveShadow = true; m.userData.shell = i; this.suit.add(m); }
    this.root.add(this.suit);
  }

  private buildHead() {
    const H = this.head;
    this.bones[B.neck].add(H);
    H.position.set(0, 0.2, 0.13); H.scale.x = this.coat.jowl ?? 1;
    const dog = !!this.coat.dog, puff = !!this.coat.bichon, shape = shapes[this.build], { eye: [ex, ey, ez], es, nose: big, dz }: Face = puff ? HOP_FACE : dog ? MILK_FACE : { eye: [0.081, 0.021, 0.131], es: this.coat.eyes ?? 1, nose: 1, dz: 0 };
    // 코, 입, 수염은 한 덩어리로 묶어 중안부 길이만큼 내린다
    const [mid, cheek] = this.coat.tom ?? [0, 0], face = new THREE.Group(), edge = this.id === 'many' ? this.coat.rim! : this.coat.lid; face.position.y = -mid; H.add(face);
    const g = copy(shape.head ??= dog ? surfaceNets(puff ? bichonHeadSdf() : dogHeadSdf(), [-0.42, -0.26, -0.3], [0.42, 0.36, 0.34], 0.0088) : surfaceNets(headSdf(), [-0.26, -0.2, -0.24], [0.26, 0.35, 0.27], 0.0085)), len0 = this.coat.fur;
    paint(g, (x, y, z, nz) => {
      const { c: base, pink } = this.coat.head(x, y, z, nz);
      const eye = z > 0.08 ? Math.hypot(Math.abs(x) - (dog ? ex : 0.083), y - ey) / es : 1;
      const thin = bareFace(this.def, x, y, z), c = base.lerp(SKIN, Math.max(pink * 0.85, dog ? thin.ear * 0.55 : 0, thin.lip * 0.22));
      if (eye < 0.05) c.lerp(edge, 1 - smoothstep(0.034, 0.041, eye));
      return { c, fur: headFur(this.def, x, y, z, pink) };
    });
    if (mid || cheek) warp(g, (v) => {
      const side = Math.exp(-(((v.y + 0.075) / 0.07) ** 2)) * smoothstep(-0.16, -0.02, v.z), snout = smoothstep(0.09, 0.03, Math.abs(v.x)) * smoothstep(0.12, 0.17, v.z) * smoothstep(0.03, -0.04, v.y);
      v.x *= 1 + cheek * side * smoothstep(0.03, 0.12, Math.abs(v.x)) + 0.12 * snout; v.z += cheek * 0.1 * side * smoothstep(0.05, 0.11, Math.abs(v.x)); v.y -= mid * smoothstep(0.0, -0.03, v.y);
    });
    const all = this.coat.shells ?? SHELLS;
    for (let s = 0; s <= (len0 ? all : 0); s++) {
      const m = new THREE.Mesh(g, furMaterial(s, dog ? 0.05 : 0.025, dog ? 0.0043 : 0.0037, { value: 0 }, all, this.build, this.coat.curl, true));
      m.castShadow = s === 0; m.receiveShadow = true; m.userData.shell = s;
      H.add(m); this.shells.push(m);
    }
    const iris = eyeTexture(this.coat.eye, this.coat.slit);
    const eyeMat = new THREE.MeshPhysicalMaterial({ map: iris, roughness: 0.3, clearcoat: 0.25, clearcoatRoughness: 0.2, emissive: 0xffffff, emissiveMap: iris, emissiveIntensity: 0.16 });
    const lidGeo = new THREE.SphereGeometry(0.0455, 40, 20, 0, Math.PI * 2, 0, 1.31);
    paint(lidGeo, () => ({ c: this.coat.lid, fur: 0.32 * len0 }));
    const lidMats = (len0 ? [0, 3, 6, 9, 12] : [0]).map((i) => furMaterial(i, 0.025, 0.0037));
    const rimMat = new THREE.MeshStandardMaterial({ color: this.coat.rim ?? 0x2a1f1d, roughness: 0.8 });
    for (const s of [1, -1]) {
      const geo = new THREE.SphereGeometry(0.043, 32, 24);
      const p = geo.attributes.position, uv = geo.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const back = p.getZ(i) < 0 ? 3 : 1;
        uv.setXY(i, 0.5 + p.getX(i) / 0.08 * back, 0.5 + p.getY(i) / 0.08 * back);
      }
      const e = new THREE.Mesh(geo, eyeMat);
      e.position.set(s * ex, ey, ez);
      e.scale.set(es, es, 0.72 * es);
      e.rotation.set(-0.05, s * 0.3, 0);
      H.add(e);
      // 윗눈꺼풀. 바깥이 처져서 시무룩해 보인다
      const lid = new THREE.Group();
      for (const m of lidMats) lid.add(new THREE.Mesh(lidGeo, m));
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.0452, 0.0024, 8, 36).rotateX(Math.PI / 2), rimMat);
      rim.position.y = 0.0465 * Math.cos(1.31);
      lid.add(rim);
      const tilt = new THREE.Group();
      tilt.position.copy(e.position); tilt.rotation.set(0, s * 0.3, puff ? -s * 0.06 : dog ? -s * 0.16 : -s * 0.24, 'YZX'); tilt.scale.set(es, es, 0.76 * es);
      tilt.add(lid); H.add(tilt); this.lids.push(lid);
      if (this.id !== 'many') { // 매니는 눈꺼풀이 그대로 예쁘게 감긴다
        const nap = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.0052, 10, 28, 2.3).rotateZ(Math.PI + 0.42), new THREE.MeshStandardMaterial({ color: 0x1d1412, roughness: 0.7 }));
        nap.position.set(s * ex * 1.02, ey + 0.012, ez + (dog ? 0.036 : 0.03)); if (!dog) nap.scale.setScalar(1.12); nap.rotation.set(-0.12, s * 0.42, 0); H.add(nap); this.naps.push(nap); this.eyes.push(e, tilt);
      }
    }
    const noseShape = new THREE.Shape();
    noseShape.moveTo(-0.02, 0.011); noseShape.quadraticCurveTo(0, 0.017, 0.02, 0.011);
    noseShape.quadraticCurveTo(0.017, -0.004, 0, -0.014); noseShape.quadraticCurveTo(-0.017, -0.004, -0.02, 0.011);
    const nose = new THREE.Mesh(new THREE.ExtrudeGeometry(noseShape, { depth: 0.006, bevelSize: 0.005, bevelThickness: 0.006, bevelSegments: 4, curveSegments: 12 }),
      addWelts(new THREE.MeshPhysicalMaterial({ color: 0xe59a9c, roughness: 0.45, clearcoat: 0.3 })));
    nose.position.set(0, -0.032, 0.206); nose.rotation.x = -0.2;
    face.add(dog ? new THREE.Mesh(new THREE.SphereGeometry(0.031, 28, 20).scale(1.08 * big, 0.82 * big, 0.72 * big).translate(0, -0.024, 0.262 + dz), addWelts(new THREE.MeshPhysicalMaterial({ color: puff ? 0x100e10 : 0x241c1f, roughness: puff ? 0.42 : 0.55, clearcoat: puff ? 0.6 : 0.3, clearcoatRoughness: puff ? 0.3 : 0.45 }), false, 0.28)) : nose);
    if (dog && !puff) {
      warp((face.children[face.children.length - 1] as THREE.Mesh).geometry, (v) => { // 아래로 좁아지고 앞이 납작하다
        const y = v.y + 0.024; v.x *= 1 + 7 * clamp(y, -0.03, 0.012); v.z = Math.min(v.z, 0.262 + dz + 0.0235 + y * 0.12) - 0.003 * Math.exp(-((v.x / 0.004) ** 2)) * smoothstep(0.012, -0.006, y);
      });
      const hole = new THREE.MeshStandardMaterial({ color: 0x050405, roughness: 1 });
      for (const s of [1, -1]) { const h = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 14, 10).scale(1, 0.78, 0.5), hole); h.position.set(s * 0.0165, -0.03, 0.262 + dz + 0.0205); h.rotation.set(0.15, s * 0.5, s * 0.5); face.add(h); }
    }
    const dark = new THREE.MeshStandardMaterial({ color: 0x8a5a55, roughness: 1 });
    const line = (pts: V3[], r: number, mat: THREE.Material) => face.add(new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 14, r, 5), mat));
    for (const s of [1, -1])
      if (puff) line([[0, -0.046, 0.268 + dz], [0, -0.07, 0.262 + dz], [s * 0.018, -0.084, 0.25 + dz], [s * 0.046, -0.076, 0.228 + dz]], 0.0032, rimMat);
      else if (dog) line([[0, -0.046, 0.274 + dz], [0, -0.066, 0.272 + dz], [s * 0.014, -0.079, 0.268 + dz], [s * 0.032, -0.081, 0.256 + dz]], 0.0032, rimMat); // 수염에 묻히지 않게 조금 앞에 그린다
      else line([[0, -0.045, 0.216], [0, -0.066, 0.214], [s * 0.017, -0.082, 0.211], [s * 0.042, -0.077, 0.203]], 0.0024, dark);
    const inside = new THREE.Mesh(new THREE.SphereGeometry(0.03, 20, 14).scale(1, 1.05, 0.5), new THREE.MeshStandardMaterial({ color: 0x4a1218, roughness: 0.6 }));
    const pink = new THREE.MeshStandardMaterial({ color: 0xe0707a, roughness: 0.45 });
    const lower = new THREE.Mesh(new THREE.SphereGeometry(0.02, 16, 10).scale(1, 0.7, 0.5), pink);
    inside.position.y = -0.026; lower.position.set(0, -0.043, 0.008);
    this.maw.add(inside, lower);
    const fang = new THREE.MeshStandardMaterial({ color: 0xfff8ec, roughness: 0.35 });
    for (const s of [1, -1]) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.0042, 0.016, 8).rotateX(Math.PI), fang);
      f.position.set(s * 0.016, -0.012, 0.014); this.maw.add(f);
    }
    this.maw.visible = false; this.maw.position.set(0, dog ? -0.082 : -0.07, dog ? 0.234 + dz : 0.205); face.add(this.maw);
    this.tongue = new THREE.Mesh(new THREE.SphereGeometry(0.021, 20, 14).scale(0.85, 1.35, 0.42), pink);
    this.tongue.visible = false; face.add(this.tongue);
    const wm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, emissive: 0x554a40 });
    if (!dog) for (const s of [1, -1]) for (let i = 0; i < 5; i++)
      line([[s * 0.055, -0.052 - i * 0.007, 0.196], [s * 0.15, -0.036 - i * 0.022, 0.22], [s * (0.262 - i * 0.017), -0.058 - i * 0.043, 0.18]], 0.0013, wm);
  }

  private buildScarf() {
    const mat = new THREE.MeshStandardMaterial({ map: plaidTexture(), roughness: 0.95, side: THREE.DoubleSide });
    const ring = new THREE.TorusGeometry(0.172, 0.034, 28, 120);
    const p = ring.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getY(i), p.getX(i));
      const rr = Math.hypot(p.getX(i), p.getY(i)), th = Math.atan2(p.getZ(i), rr - 0.172);
      const f = 1 + 0.17 * Math.sin(th * 5 + a * 2.5) + 0.1 * Math.sin(a * 9 + th * 2), q = 0.172 + (rr - 0.172) * f * 0.75;
      p.setXYZ(i, Math.cos(a) * q, Math.sin(a) * q, p.getZ(i) * f * 1.45 + Math.sin(a * 3) * 0.008);
    }
    ring.computeVertexNormals();
    const loop = new THREE.Mesh(ring, mat);
    loop.position.set(0, 0.035, 0.035); loop.rotation.x = -0.85;
    loop.castShadow = true; if (this.coat.dog) { loop.scale.set(1.2, 1.2, 1.35); loop.position.set(0, 0.03, 0.03); }
    this.bones[B.neck].add(loop);
  }

  /** 그림자를 다시 그려야 하면 true */
  update(h: HostState, strike: Strike | undefined, t: number, dt: number, eye: THREE.Vector3): boolean {
    const awake = h.awake > 0, far = eye.distanceTo(this.at);
    const st = this.body.state, moving = st.rev !== this.rev; this.rev = st.rev;
    this.stand(); this.applyPose(t, Math.max(awake ? 0.8 : 0, st.dream)); 
    // 멀리 있을수록 껍질을 드문드문 그린다. 코앞에서는 한 올씩 심은 털이 껍질을 대신한다
    const skip = far < 85 ? 1 : far < 170 ? 2 : 4; for (const m of this.shells) m.visible = (m.userData.shell as number) % skip === 0;
    this.root.updateMatrixWorld(); for (const q of this.hair) q.update(eye, far < STRAND_FAR + 45);
    const [rx, ry, rz] = this.body.pose.head; this.head.rotation.set(rx, ry, rz + (awake ? 0 : this.flick(t)));
    const open = this.build === 'cat' ? -0.42 : -0.8, lid = awake ? open : h.alert > 0.45 ? lerp(0.95, open, 0.45) : 0.95;
    for (const l of this.lids) l.rotation.x += (lid - l.rotation.x) * Math.min(1, dt * 14);
    const shut = !awake && h.alert <= 0.45; for (const o of this.naps) o.visible = shut; for (const o of this.eyes) o.visible = !shut;
    const was = this.arm.visible; this.arm.visible = !!strike;
    if (strike) { this.punch(strike); this.arm.updateMatrixWorld(); this.paw.update(eye, true); }
    return was || !!strike || moving;
  }
  private punch(s: Strike) {
    const inv = this.root.matrixWorld.clone().invert(), S = new THREE.Vector3(s.limb.from.x, s.limb.from.y, s.limb.from.z), T = new THREE.Vector3(s.target.x, s.target.y, s.target.z);
    const lift = Math.min(1, s.t / (s.warn * 0.55)), hit = clamp((s.t - s.warn + 0.12) / 0.12, 0, 1), back = clamp((s.t - s.warn - 0.2) / 0.4, 0, 1);
    const up = T.clone().add(new THREE.Vector3(0, 15, 0)).lerp(S, 0.3), to = S.clone().lerp(up, lift * lift * (3 - 2 * lift)).lerp(T, hit * hit).lerp(S, back);
    S.applyMatrix4(inv); to.applyMatrix4(inv);
    const d = to.sub(S), l = Math.max(0.02, d.length()); this.arm.position.copy(S); this.arm.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.divideScalar(l)); this.arm.scale.set(Math.max(0.15, l / 0.5), 1, 1);
  }
  /** 시험용: 밖에서 쏜 광선이 처음 닿는 몸 표면의 점들 (털 없는 살갗) */
  samples(n: number): { p: THREE.Vector3; fur: number }[] {
    const out: { p: THREE.Vector3; fur: number }[] = [], r = rng(3), ray = new THREE.Raycaster(); this.root.updateMatrixWorld(true);
    const skins = [this.shells[0], this.shells.find((q) => q.parent === this.head)!], { x, y, z } = this.body.state.at, S = this.def.scale;
    for (const m of skins) if (m instanceof THREE.SkinnedMesh) m.computeBoundingSphere();
    for (let k = 0; k < n; k++) {
      const a = r() * 6.28, up = r() * 0.9 + 0.1, q = Math.sqrt(1 - up * up), aim = new THREE.Vector3(x + (r() - 0.5) * 0.7 * S, y + (0.1 + r() * 0.45) * S, z + (r() - 0.5) * 0.7 * S), from = aim.clone().add(new THREE.Vector3(Math.cos(a) * q, up, Math.sin(a) * q).multiplyScalar(90));
      ray.set(from, aim.sub(from).normalize()); const hit = ray.intersectObjects(skins, false)[0]; if (!hit) continue;
      const m = hit.object as THREE.Mesh; out.push({ p: hit.point, fur: m.geometry.getAttribute('aFur').getX(hit.face!.a) * (m === skins[0] ? FUR.body(this.build) : FUR.head(this.build)) * S });
    }
    return out;
  }
}
