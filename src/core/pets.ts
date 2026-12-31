// 매니, 짭담이, 우유, 호빵이의 몸. 뼈대와 거리장은 94.Many_the_cat의 dune/src/cat.ts에서 가져왔다.
// 여기에는 모양과 자세, 무는 자리만 있다. 색과 털은 render/pets.ts에 있다.
import { C, ZoneId } from './config';
import { Box3 } from './sdf';
import { V3 as P3 } from './vec';

type V3 = [number, number, number];
export interface Prim { a: V3; b: V3; ra: number; rb: number; bone: number }
export type Build = 'cat' | 'dog' | 'bichon';
export type PetId = 'many' | 'jjabdam' | 'milk' | 'hoppang';

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const fract = (v: number) => v - Math.floor(v);
const hash = (x: number, z: number) => fract(Math.sin(x * 127.1 + z * 311.7) * 43758.5453);
export function noise2(x: number, z: number): number {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(
    lerp(hash(xi, zi), hash(xi + 1, zi), u),
    lerp(hash(xi, zi + 1), hash(xi + 1, zi + 1), u), v);
}

export const len = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);
export function capsule(x: number, y: number, z: number, p: Prim): number {
  const bx = p.b[0] - p.a[0], by = p.b[1] - p.a[1], bz = p.b[2] - p.a[2];
  const px = x - p.a[0], py = y - p.a[1], pz = z - p.a[2];
  const l = bx * bx + by * by + bz * bz;
  const t = l < 1e-9 ? 0 : clamp((px * bx + py * by + pz * bz) / l, 0, 1);
  return len(px - bx * t, py - by * t, pz - bz * t) - lerp(p.ra, p.rb, t);
}
export const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

// ── 뼈대 (기준 자세의 절대 좌표) ──
const B = { hips: 0, spine: 1, chest: 2, neck: 3, tail: 4, leg: 10 };
const TAIL_N = 6;
const JOINTS: { p: V3; parent: number }[] = [
  { p: [0, 0.5, -0.27], parent: -1 },
  { p: [0, 0.52, -0.02], parent: 0 },
  { p: [0, 0.5, 0.22], parent: 1 },
  { p: [0, 0.6, 0.36], parent: 2 },
];
for (let i = 0; i < TAIL_N; i++)
  JOINTS.push({ p: [0, 0.55 + i * 0.012, -0.44 - i * 0.115], parent: i ? B.tail + i - 1 : B.hips });
// 앞왼, 앞오, 뒤왼, 뒤오 — 각각 위, 아래, 발
for (const [front, sx] of [[1, 1], [1, -1], [0, 1], [0, -1]]) {
  const b = JOINTS.length;
  if (front) JOINTS.push({ p: [sx * 0.125, 0.42, 0.25], parent: B.chest }, { p: [sx * 0.13, 0.22, 0.24], parent: b }, { p: [sx * 0.13, 0.055, 0.265], parent: b + 1 });
  else JOINTS.push({ p: [sx * 0.14, 0.42, -0.28], parent: B.hips }, { p: [sx * 0.155, 0.21, -0.33], parent: b }, { p: [sx * 0.15, 0.055, -0.27], parent: b + 1 });
}
const legBone = (l: number, seg: number) => B.leg + l * 3 + seg;
/** 강아지는 같은 뼈대에 꼬리만 짧다. 움직임을 고양이와 함께 쓴다 */
const DOG_JOINTS = JOINTS.map((j, i) => (i >= B.tail && i < B.tail + TAIL_N ? { ...j, p: [0, 0.58 + (i - B.tail) * 0.008, -0.42 - (i - B.tail) * 0.082] as V3 } : j));
/** 우유는 날씬한 몸에 꼬리가 깃털처럼 부풀고, 호빵이는 짧게 깎은 몸에 다리와 꼬리가 풍성하다 */
function dogPrims(puff: boolean): Prim[] {
  const P: Prim[] = puff ? [
    { a: [0, 0.475, -0.27], b: [0, 0.47, -0.14], ra: 0.172, rb: 0.17, bone: B.hips },
    { a: [0, 0.47, -0.1], b: [0, 0.47, 0.06], ra: 0.17, rb: 0.175, bone: B.spine },
    { a: [0, 0.47, 0.12], b: [0, 0.48, 0.24], ra: 0.18, rb: 0.176, bone: B.chest },
    { a: [0, 0.53, 0.27], b: [0, 0.71, 0.38], ra: 0.155, rb: 0.14, bone: B.neck },
  ] : [
    { a: [0, 0.47, -0.28], b: [0, 0.465, -0.14], ra: 0.178, rb: 0.186, bone: B.hips },
    { a: [0, 0.46, -0.1], b: [0, 0.46, 0.06], ra: 0.19, rb: 0.198, bone: B.spine },
    { a: [0, 0.465, 0.12], b: [0, 0.48, 0.24], ra: 0.203, rb: 0.19, bone: B.chest },
    { a: [0, 0.53, 0.27], b: [0, 0.71, 0.38], ra: 0.17, rb: 0.145, bone: B.neck },
  ];
  const tail = puff ? [0.045, 0.062, 0.08, 0.09, 0.09, 0.075, 0.045] : [0.036, 0.036, 0.06, 0.092, 0.106, 0.1, 0.058];
  for (let i = 0; i < TAIL_N; i++) { const a = DOG_JOINTS[B.tail + i].p; P.push({ a, b: [0, a[1] + 0.008, a[2] - 0.082], ra: tail[i], rb: tail[i + 1], bone: B.tail + i }); }
  const [thigh, arm, shin, foot] = puff ? [0.138, 0.094, 0.096, 0.093] : [0.112, 0.08, 0.064, 0.066];
  for (let l = 0; l < 4; l++) {
    const [u, m, f] = [0, 1, 2].map((s) => JOINTS[legBone(l, s)].p), front = l < 2;
    P.push({ a: u, b: m, ra: front ? arm : thigh, rb: front ? shin : shin * 1.06, bone: legBone(l, 0) }, { a: m, b: f, ra: shin, rb: foot, bone: legBone(l, 1) }, { a: [f[0], foot - 0.006, f[2]], b: [f[0], foot - 0.012, f[2] + 0.05], ra: foot, rb: foot * 0.95, bone: legBone(l, 2) });
  }
  return P;
}

function bodyPrims(): Prim[] {
  const P: Prim[] = [
    { a: [0, 0.455, -0.29], b: [0, 0.455, -0.14], ra: 0.235, rb: 0.248, bone: B.hips },
    { a: [0, 0.45, -0.1], b: [0, 0.45, 0.06], ra: 0.25, rb: 0.24, bone: B.spine },
    { a: [0, 0.455, 0.12], b: [0, 0.47, 0.25], ra: 0.232, rb: 0.205, bone: B.chest },
    { a: [0, 0.52, 0.27], b: [0, 0.68, 0.4], ra: 0.195, rb: 0.155, bone: B.neck },
  ];
  for (let i = 0; i < TAIL_N; i++) {
    const a = JOINTS[B.tail + i].p;
    P.push({ a, b: [0, a[1] + 0.012, a[2] - 0.115], ra: 0.055 - i * 0.001, rb: 0.054 - i * 0.001, bone: B.tail + i });
  }
  for (let l = 0; l < 4; l++) {
    const [u, m, f] = [0, 1, 2].map((s) => JOINTS[legBone(l, s)].p), front = l < 2;
    P.push({ a: u, b: m, ra: front ? 0.088 : 0.125, rb: front ? 0.064 : 0.07, bone: legBone(l, 0) });
    P.push({ a: m, b: f, ra: 0.061, rb: 0.055, bone: legBone(l, 1) });
    P.push({ a: [f[0], 0.05, f[2]], b: [f[0], 0.045, f[2] + 0.06], ra: 0.062, rb: 0.06, bone: legBone(l, 2) });
  }
  return P;
}
export { B, TAIL_N, JOINTS, DOG_JOINTS, legBone };
export const joints = (b: Build) => (b === 'cat' ? JOINTS : DOG_JOINTS);
const CAT_PRIMS = bodyPrims(), DOG_PRIMS = dogPrims(false), BICHON_PRIMS = dogPrims(true);
export const prims = (b: Build): Prim[] => (b === 'cat' ? CAT_PRIMS : b === 'dog' ? DOG_PRIMS : BICHON_PRIMS);

export function headSdf() {
  const S = (x: number, y: number, z: number, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number) => {
    const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz;
    const k = len(a, b, c);
    return (k - 1) * Math.min(rx, ry, rz);
  };
  return (x0: number, y: number, z: number) => {
    const x = Math.abs(x0);
    let d = S(x, y, z, 0, 0.005, -0.015, 0.205, 0.163, 0.178);
    d = smin(d, S(x, y, z, 0.1, -0.06, 0.055, 0.113, 0.1, 0.105), 0.07);
    d = smin(d, S(x, y, z, 0.034, -0.062, 0.168, 0.05, 0.042, 0.046), 0.035);
    d = smin(d, S(x, y, z, 0, -0.1, 0.14, 0.05, 0.036, 0.045), 0.03);
    d = smin(d, S(x, y, z, 0, 0.0, 0.15, 0.036, 0.06, 0.055), 0.05);
    // 눈이 들어갈 자리
    d = -smin(-d, S(x, y, z, 0.083, 0.02, 0.19, 0.036, 0.031, 0.05), 0.016);
    // 귀: 납작한 원뿔을 앞쪽에서 파낸다
    const ear = (r0: number, r1: number, dz: number, up: number) => {
      const ax = 0.122, ay = 0.095, bx = 0.198, by = 0.238 + up;
      const vx = bx - ax, vy = by - ay, t = clamp(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy), 0, 1);
      return len(x - ax - vx * t, y - ay - vy * t, (z + 0.02 - dz) * 1.9) - lerp(r0, r1, t);
    };
    const e = Math.max(ear(0.09, 0.019, 0, 0), -ear(0.069, 0.007, 0.036, -0.018));
    return smin(d, e, 0.022);
  };
}

/** 강아지 얼굴의 자리: 눈, 눈 크기, 코 크기, 코와 입을 앞으로 내민 정도 */
export interface Face { eye: V3; es: number; nose: number; dz: number }
export const MILK_FACE: Face = { eye: [0.083, 0.02, 0.156], es: 0.64, nose: 1.36, dz: 0.008 }, HOP_FACE: Face = { eye: [0.08, 0.02, 0.196], es: 0.72, nose: 1.14, dz: 0.012 };
const ball = (x: number, y: number, z: number, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number) => (len((x - cx) / rx, (y - cy) / ry, (z - cz) / rz) - 1) * Math.min(rx, ry, rz);
/** 우유의 머리: 둥글게 부푼 정수리, 눈 위에서 턱까지 내려오는 큰 솜방울 귀, 수염이 덥수룩한 주둥이 */
export function dogHeadSdf() {
  const S = ball, [ex, ey] = MILK_FACE.eye;
  return (x0: number, y: number, z: number) => {
    const x = Math.abs(x0);
    let d = S(x, y, z, 0, 0.08, -0.02, 0.205, 0.198, 0.178);
    d = smin(d, S(x, y, z, 0.08, -0.05, 0.045, 0.105, 0.095, 0.11), 0.08);
    d = smin(d, S(x, y, z, 0.04, -0.07, 0.172, 0.074, 0.058, 0.082), 0.045);
    d = smin(d, S(x, y, z, 0, -0.018, 0.182, 0.05, 0.045, 0.074), 0.04);
    d = smin(d, S(x, y, z, 0, -0.115, 0.14, 0.072, 0.05, 0.078), 0.04);
    d = -smin(-d, S(x, y, z, ex, ey, 0.195, 0.031, 0.028, 0.042), 0.02);
    // 귀: 정수리 옆에서 갈라져 턱까지 내려오며 넓게 부푼다
    d = smin(d, S(x, y, z, 0.195, 0.055, -0.035, 0.075, 0.075, 0.08), 0.03);
    d = smin(d, S(x, y, z, 0.264, -0.045, -0.025, 0.114, 0.14, 0.11), 0.03);
    return d - 0.007 * Math.sin(x0 * 58 + y * 20) * Math.sin(y * 54 + 1) * Math.sin(z * 56 + x0 * 18) * smoothstep(0.2, 0.1, z);
  };
}

/** 비숑의 머리: 귀까지 한 덩어리로 다듬은 솜사탕 */
export function bichonHeadSdf() {
  const S = ball, [ex, ey] = HOP_FACE.eye;
  return (x0: number, y: number, z: number) => {
    const x = Math.abs(x0);
    let d = S(x, y, z, 0, 0.062, -0.03, 0.29, 0.262, 0.236);
    d = smin(d, S(x, y, z, 0.15, -0.035, -0.005, 0.145, 0.145, 0.15), 0.1);
    d = smin(d, S(x, y, z, 0, -0.09, 0.075, 0.16, 0.1, 0.135), 0.08);
    d = smin(d, S(x, y, z, 0, -0.048, 0.2, 0.066, 0.052, 0.08), 0.04);
    d = -smin(-d, S(x, y, z, ex, ey, 0.232, 0.032, 0.03, 0.04), 0.022);
    return d - 0.005 * Math.sin(x0 * 48 + y * 18) * Math.sin(y * 46 + 1) * Math.sin(z * 50 + x0 * 16) * smoothstep(0.2, 0.08, z);
  };
}

/** [검정 비율, 귀 속살 비율]. 검은 모자는 눈 위에서 끝나고, 바깥쪽만 눈썹처럼 내려온다. */
export function headColor(x0: number, y: number, z: number, nz: number): [number, number] {
  const x = Math.abs(x0), w = (noise2(x0 * 34 + 5, y * 22 + z * 18) - 0.5) * 0.034;
  const t = clamp((y - 0.095) / 0.145, 0, 1), cx = 0.122 + t * 0.076;
  if (y > 0.135 && x > 0.06 + (y - 0.135) * 0.2) {
    if (nz > 0.2 && z > -0.045 && Math.abs(x - cx) < 0.084 * (1 - t) + 0.018)
      return [0, smoothstep(0.066 * (1 - t) + 0.004, 0.044 * (1 - t), Math.abs(x - cx))];
    return [1 - smoothstep(0.5, 0.74, t + (x - cx) * 3 + w * 4), 0]; // 귀 끝과 바깥 가장자리는 희다
  }
  const front = smoothstep(-0.03, 0.06, z);
  const brow = lerp(0.074, 0.03, smoothstep(0.11, 0.165, x)); // 눈썹선
  const low = lerp(-0.075, brow, front) + w;
  const blaze = lerp(0.05, 0, smoothstep(0.055, 0.135, y)) + w * 0.5; // 이마의 짧은 흰 V
  const v = (1 - smoothstep(blaze - 0.008, blaze + 0.008, x)) * front * (y < 0.14 ? 1 : 0);
  return [smoothstep(low - 0.009, low + 0.009, y) * (1 - v), 0];
}
/** 호빵이의 몸에서 짧게 깎은 자리. 등과 어깨는 짧아서 속살이 회색으로 비치고, 다리와 엉덩이는 풍성하다 */
export const clipped = (x: number, y: number, z: number) => smoothstep(0.37, 0.45, y + 0.02 * Math.sin(z * 17)) * smoothstep(-0.44, -0.38, z) * (1 - smoothstep(0.1, 0.15, Math.abs(x)) * smoothstep(-0.14, -0.24, z) * smoothstep(0.56, 0.48, y));

// ── 이 게임에서의 자리와 자세 ──
export interface PetDef {
  id: PetId; build: Build;
  /** 한 단위의 길이(cm). 자리와 방향은 맵(core/maps)이 정한다 */
  scale: number;
  pose: 'loaf' | 'side';  // 식빵 굽기, 옆으로 누워 배 내놓기
  /** 목과 머리를 숙인 정도 */
  neck: number; head: V3;
  girth: number; tom: [number, number]; fur: number;
}
export const PETS: Record<PetId, PetDef> = {
  many: { id: 'many', build: 'cat', scale: 43, pose: 'loaf', neck: 0.1, head: [0.1, 0.15, 0.05], girth: 0.13, tom: [0, 0], fur: 1 },
  jjabdam: { id: 'jjabdam', build: 'cat', scale: 45, pose: 'side', neck: 0.42, head: [0.22, 0.05, -0.75], girth: 0.09, tom: [0.032, 0.22], fur: 1 },
  milk: { id: 'milk', build: 'dog', scale: 47, pose: 'loaf', neck: 0.42, head: [-0.22, 0.1, 0.1], girth: 0, tom: [0, 0], fur: 1 },
  hoppang: { id: 'hoppang', build: 'bichon', scale: 43, pose: 'loaf', neck: 0.36, head: [-0.2, -0.1, -0.08], girth: 0, tom: [0, 0], fur: 1.3 },
};

/** 뼈마다의 회전(XYZ 오일러), 배율. 화면의 뼈대도 이 값을 그대로 쓴다 */
export interface Joint { r: V3; s: number }
/** 지금 있는 곳과 자세. lie: 1 누움 ~ 0 일어섬, go: 걷는 정도, phase: 걸음의 위상, dream: 꿈꾸며 버둥거리는 정도, look: 모기를 보느라 고개를 더 돌린 각도 [끄덕, 옆]. 바꾸면 rev를 올린다 */
export interface PetState { at: P3; yaw: number; lie: number; go: number; phase: number; dream: number; look: [number, number]; rev: number }
export const petRest = (spot: { at: P3; yaw: number } = { at: { x: 0, y: 0, z: 0 }, yaw: 0 }): PetState => ({ at: { ...spot.at }, yaw: spot.yaw, lie: 1, go: 0, phase: 0, dream: 0, look: [0, 0], rev: 0 });
export interface Pose { hipY: number; joints: Joint[]; head: V3 }
type Body = Omit<Pose, 'head'>;
function lying(d: PetDef): Body {
  const j: Joint[] = JOINTS.map(() => ({ r: [0, 0, 0], s: 1 })), loaf = d.pose === 'loaf';
  // 옆으로 누우면 기준 자세의 +x가 위, 배 쪽(-y)이 앞이 된다. x축 회전은 등을 마는 것, 다리의 z축 회전은 바닥으로 늘어뜨리는 것이다
  if (loaf) j[B.spine].r = [0.05, 0, 0]; else { j[B.hips].r = [0, -0.6, 1.68]; j[B.spine].r = [0.52, 0, 0]; j[B.chest].r = [0.52, 0, 0]; }
  j[B.neck].r = [d.neck, 0, 0];
  for (let l = 0; l < 4; l++) {
    const front = l < 2, [u, m, f] = [0, 1, 2].map((q) => j[legBone(l, q)]);
    if (loaf) { u.r = [front ? 0.35 : 0, 0, 0]; m.r = [front ? -1.75 : 0.5, 0, 0]; f.r = [front ? 1.4 : 0, 0, front ? (l ? 0.5 : -0.5) : 0]; u.s = front ? 0.62 : 0.3; }
    else { const top = l % 2 === 0; u.r = [front ? (top ? 0.1 : -0.35) : top ? -0.75 : -0.45, 0, top ? -0.42 : 0.02]; m.r = [front ? (top ? -1.0 : -0.6) : top ? 1.15 : 0.85, 0, 0]; f.r = [front ? 0.8 : -0.5, 0, top ? 0.25 : 0]; }
  }
  for (let i = 0; i < TAIL_N; i++) j[B.tail + i].r = d.build !== 'cat' ? [(i ? 0.4 : 0.95) * 0.65, 0.12, 0] : loaf ? [i ? 0.12 : -0.55, 0.42, 0] : [i ? -0.5 : -0.6, [0.75, 0.1, -0.45, -0.3, 0, 0][i], 0];
  return { hipY: loaf ? 0.275 : 0.245, joints: j };
}
/** 네 발로 서서 걷는 자세. 걸음은 94의 살금살금 걷기와 같다 */
function standing(d: PetDef, go: number, ph: number): Body {
  const j: Joint[] = JOINTS.map(() => ({ r: [0, 0, 0], s: 1 })), crouch = go * 0.055, w = Math.sin(ph) * go, off = [0, Math.PI, Math.PI * 1.5, Math.PI * 0.5];
  j[B.hips].r = [0, w * 0.05, w * 0.04]; j[B.spine].r = [0, -w * 0.05, 0]; j[B.chest].r = [0, -w * 0.06, 0]; j[B.neck].r = [0.16 * go, 0, 0];
  for (let l = 0; l < 4; l++) {
    const front = l < 2, p = ph + off[l], sw = Math.sin(p) * go * 0.42, bend = Math.max(0, Math.cos(p)) * go * 0.75 + crouch * 5, [u, m, f] = [0, 1, 2].map((q) => j[legBone(l, q)]);
    u.r = [-sw + (front ? 0.3 : -0.4) * bend, 0, 0]; m.r = [(front ? -0.85 : 0.9) * bend, 0, 0]; f.r = [sw * 0.5 + (front ? 0.45 : -0.5) * bend, 0, 0];
  }
  for (let i = 0; i < TAIL_N; i++) j[B.tail + i].r = d.build !== 'cat' ? [i ? 0.4 : 0.95, 0, 0] : [lerp(0.2, 0.07, go) * (i < 2 ? 1.4 : 1), 0, 0];
  return { hipY: 0.5 - crouch + Math.sin(ph * 2) * 0.008 * go, joints: j };
}
export function petPose(d: PetDef, s: PetState): Pose {
  const L = lying(d), head: V3 = [d.head[0] * s.lie + s.look[0], d.head[1] * s.lie + s.look[1], d.head[2] * s.lie];
  if (s.dream > 0) { // 꿈속에서 달린다
    for (let l = 0; l < 4; l++) { const k = Math.sin(s.phase + l * 1.9) * s.dream; j3(L, legBone(l, 0), 0.22 * k); j3(L, legBone(l, 1), -0.3 * k); }
    j3(L, B.neck, 0.05 * Math.sin(s.phase * 0.7) * s.dream); j3(L, B.spine, 0.03 * Math.sin(s.phase * 1.3) * s.dream);
  }
  if (s.lie >= 1) return { ...L, head };
  const S = standing(d, s.go, s.phase), t = smoothstep(0, 1, s.lie);
  return { hipY: lerp(S.hipY, L.hipY, t), joints: S.joints.map((q, i) => ({ r: q.r.map((c, k) => lerp(c, L.joints[i].r[k], t)) as V3, s: lerp(q.s, L.joints[i].s, t) })), head };
}
const j3 = (p: Body, b: number, x: number) => { const r = p.joints[b].r; p.joints[b].r = [r[0] + x, r[1], r[2]]; };

/** 배와 사타구니의 성긴 자리 0~1 */
const under = (d: PetDef, x: number, y: number, z: number) => smoothstep(0.17, 0.12, Math.abs(x)) * smoothstep(0.17, 0.2, y) * (d.build === 'cat' ? smoothstep(0.42, 0.34, y) : smoothstep(0.43, 0.36, y)) * smoothstep(-0.43, -0.37, z) * smoothstep(0.2, 0.12, z);
/** 얼굴에서 털이 짧은 자리 0~1. 실제로도 귓바퀴, 눈꺼풀, 입가는 모기가 잘 문다 */
export function bareFace(d: PetDef, x: number, y: number, z: number): { ear: number; lid: number; lip: number } {
  const ax = Math.abs(x), cat = d.build === 'cat', F = d.build === 'bichon' ? HOP_FACE : MILK_FACE;
  const eye = z > 0.08 ? (cat ? Math.hypot(ax - 0.083, y - 0.021) : Math.hypot(ax - F.eye[0], y - F.eye[1]) / F.es) : 1;
  return {
    ear: cat ? (ax > 0.07 + (y - 0.135) * 0.2 ? smoothstep(0.128, 0.15, y) : 0) : d.build === 'dog' ? smoothstep(-0.02, -0.07, y) * smoothstep(0.17, 0.2, ax) // 늘어진 귀의 끝
      : 1 - smoothstep(0.72, 1, len((ax - 0.29) / 0.12, (y + 0.06) / 0.105, z / 0.1)), // 솜털 사이로 늘어진 귀 끝
    lid: smoothstep(0.072, 0.056, eye),
    lip: cat ? smoothstep(0.13, 0.17, z) * smoothstep(0.06, 0.02, y) * smoothstep(0.1, 0.08, ax) : smoothstep(0.17, 0.205, z) * smoothstep(0.075, 0.055, ax) * smoothstep(0.035, 0.005, y),
  };
}
/** 털 길이(껍질 높이에 곱하는 값). 화면과 부딪히는 몸이 함께 쓴다 */
export function bodyFur(d: PetDef, x: number, y: number, z: number): number { return lerp(lerp(coat(d, x, y, z), 0.28, under(d, x, y, z)), 0.28, d.build === 'cat' ? 0 : smoothstep(0.16, 0.1, y)); }
function coat(d: PetDef, x: number, y: number, z: number): number {
  if (d.build === 'dog') return z < -0.44 ? lerp(0.4, 1.5, smoothstep(-0.5, -0.66, z)) : lerp(0.5, 0.62, smoothstep(0.3, 0.45, y));
  if (d.build === 'bichon') return 1.3 * (z < -0.46 ? lerp(0.9, 1.9, smoothstep(-0.48, -0.62, z)) : lerp(lerp(0.75, 1.05, smoothstep(0.03, 0.2, y)), 0.24, clipped(x, y, z)));
  return y < 0.12 ? 0.3 : lerp(0.45, 1, smoothstep(0.12, 0.4, y));
}
export const FUR = { body: (b: Build) => (b === 'cat' ? 0.036 : 0.044), head: (b: Build) => (b === 'cat' ? 0.025 : 0.05) };
export function headFur(d: PetDef, x: number, y: number, z: number, pink: number): number {
  const b = bareFace(d, x, y, z), full = headCoat(d, x, y, z, pink); return Math.min(full, lerp(full, d.build === 'cat' ? 0.34 : 0.24, Math.max(b.ear, b.lid, b.lip)));
}
function headCoat(d: PetDef, x: number, y: number, z: number, pink: number): number {
  const ax = Math.abs(x);
  if (d.build === 'cat') {
    const eye = z > 0.08 ? Math.hypot(ax - 0.083, y - 0.021) / (d.tom[0] ? 0.9 : 1) : 1, muzzle = smoothstep(0.13, 0.19, z) * smoothstep(0.05, -0.02, y);
    const base = lerp(lerp(1, 0.22, Math.max(muzzle, smoothstep(0.1, 0.16, z) * 0.6)), 0.35, smoothstep(0.125, 0.17, y));
    return lerp(base, 0.2, smoothstep(0.1, 0.5, pink)) * smoothstep(0.034, 0.044, eye) * smoothstep(0.022, 0.032, len(x, y + 0.033, (z - 0.205) * 0.6));
  }
  const puff = d.build === 'bichon', { eye: [ex, ey], es, nose, dz } = puff ? HOP_FACE : MILK_FACE, eye = z > 0.08 ? Math.hypot(ax - ex, y - ey) / es : 1;
  const bare = (puff ? 0.034 : 0.03) * nose, hole = smoothstep(0.036, 0.052, eye) * smoothstep(bare * 0.92, bare * 1.25, len(x, y + 0.03, (z - 0.25 - dz) * 0.8));
  return hole * ((puff ? 0 : 0.42 * smoothstep(0.1, 0.18, z) * smoothstep(-0.03, -0.075, y + 0.5 * Math.max(0, 0.045 - ax)))
    + lerp(puff ? 1.4 : 1.15, puff ? 0.3 : 0.5, Math.max(smoothstep(0.12, 0.2, z) * (puff ? smoothstep(0.17, 0.1, ax) * smoothstep(0.14, 0.07, y) : 1), 0.8 * smoothstep(0.085, 0.045, eye * es))));
}
/** 우유의 옷 가장자리까지의 거리. 화면의 KNIT과 같은 식 */
const knit = (x: number, y: number, z: number) => Math.min(0.655 - y - 0.6 * (z - 0.15), z + 0.355, y - 0.2 - 0.24 * smoothstep(-0.08, -0.34, z),
  (len((Math.abs(x) - 0.185) / 0.12, (y - 0.285) / 0.13, (z - 0.255) / 0.112) - 1) * 0.115);

interface Xf { m: number[]; t: V3; s: number }  // p = m*s*q + t
const mulM = (a: number[], b: number[]) => { const o: number[] = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]); return o; };
const app = (x: Xf, q: V3): V3 => { const [a, b, c] = [q[0] * x.s, q[1] * x.s, q[2] * x.s], m = x.m; return [m[0] * a + m[1] * b + m[2] * c + x.t[0], m[3] * a + m[4] * b + m[5] * c + x.t[1], m[6] * a + m[7] * b + m[8] * c + x.t[2]]; };
const inv = (x: Xf, p: V3): V3 => { const a = p[0] - x.t[0], b = p[1] - x.t[1], c = p[2] - x.t[2], m = x.m, k = 1 / x.s; return [(m[0] * a + m[3] * b + m[6] * c) * k, (m[1] * a + m[4] * b + m[7] * c) * k, (m[2] * a + m[5] * b + m[8] * c) * k]; };
/** three.js의 'XYZ' 오일러와 같은 회전 */
const euler = ([x, y, z]: V3): number[] => {
  const [a, b, c, d, e, f] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
  return [c * e, -c * f, d, a * f + b * e * d, a * e - b * f * d, -b * c, b * f - a * e * d, b * e + a * f * d, a * c];
};
const chain = (p: Xf, t: V3, r: V3, s: number): Xf => ({ m: mulM(p.m, euler(r)), t: app(p, t), s: p.s * s });

/** 몸에 붙은 자리. bone이 -1이면 머리 */
export interface Anchor { bone: number; q: V3 }
export interface PetBody {
  /** 작은 자리가 있는 곳 */ hints(z: ZoneId): P3[]; sd(p: P3): number; zone(p: P3): ZoneId; def: PetDef;
  /** 자리를 옮긴다. box, head, mouth, shoulder는 같은 객체의 값만 바뀐다 */ place(s: PetState): void; pose: Pose; state: PetState;
  anchor(p: P3): Anchor; at(a: Anchor): P3; local(bone: number, p: P3): V3; /** 이 점을 보려면 돌릴 각도 */ gaze(p: P3): [number, number];
  box: Box3; head: P3; mouth: P3; shoulder: [P3, P3];
}
export function petBody(d: PetDef): PetBody {
  const J = joints(d.build), P = prims(d.build), S = d.scale;
  const X: Xf[] = []; let H!: Xf, pose!: Pose;
  const face = d.build === 'cat' ? headSdf() : d.build === 'dog' ? dogHeadSdf() : bichonHeadSdf();
  const [mid, cheek] = d.tom, dz = d.build === 'dog' ? MILK_FACE.dz : HOP_FACE.dz, big = d.build === 'dog' ? MILK_FACE.nose : HOP_FACE.nose;
  const nose = (x: number, y: number, z: number) => (d.build === 'cat' ? ball(x, y + mid, z, 0, -0.031, 0.21, 0.021, 0.015, 0.012) : ball(x, y, z, 0, -0.024, 0.262 + dz, 0.0335 * big, 0.0254 * big, 0.0223 * big));
  const skull = (x: number, y0: number, z: number) => {
    const y = y0 + mid * smoothstep(0, -0.03, y0), side = Math.exp(-(((y + 0.075) / 0.07) ** 2)) * smoothstep(-0.16, -0.02, z);
    return face(x / (1 + cheek * side * smoothstep(0.03, 0.12, Math.abs(x))), y, z);
  };
  const near = (f: (x: number, y: number, z: number) => number, x: number, y: number, z: number) => { // 표면 가까이에서는 기울기로 나눠 실제 거리에 맞춘다
    const v = f(x, y, z); if (Math.abs(v) > 0.09) return v;
    const e = 0.002, g = len(f(x + e, y, z) - v, f(x, y + e, z) - v, f(x, y, z + e) - v) / e; return v / clamp(g, 0.45, 1.6);
  };
  const rest = (b: number, p: V3): V3 => { const q = inv(X[b], p); return [q[0] + J[b].p[0], q[1] + J[b].p[1], q[2] + J[b].p[2]]; };
  const used = [...new Set(P.map((q) => q.bone))];
  /** 몸에서 가장 가까운 자리: [거리, 기준 자세에서의 위치, 뼈] */
  const body = (p: V3): { d: number; q: V3; bone: number } => {
    const at: V3[] = [];
    for (const b of used) { const q = rest(b, p); if (d.girth && b < 3) q[0] /= 1 + d.girth * smoothstep(0.2, 0.36, q[1]) * smoothstep(0.7, 0.55, q[1]) * smoothstep(-0.5, -0.36, q[2]); at[b] = q; }
    let v = 9, best = 9, bone = 0;
    P.forEach((c, i) => { const q = at[c.bone], k = X[c.bone].s / S, e = capsule(q[0], q[1], q[2], c) * k; if (e < best) { best = e; bone = c.bone; } v = smin(v, e, (i < 4 ? 0.09 : 0.045) * (i < 4 ? 1 : k)); });
    return { d: v, q: at[bone], bone };
  };
  const arr = (p: P3): V3 => [p.x, p.y, p.z], obj = (p: V3): P3 => ({ x: p[0], y: p[1], z: p[2] });
  const lo = { x: Infinity, y: Infinity, z: Infinity }, hi = { x: -Infinity, y: -Infinity, z: -Infinity };
  const spots = { head: obj([0, 0, 0]), mouth: obj([0, 0, 0]), shoulder: [obj([0, 0, 0]), obj([0, 0, 0])] as [P3, P3] };
  const grow = (c: V3, r: number) => (['x', 'y', 'z'] as const).forEach((k, i) => { lo[k] = Math.min(lo[k], c[i] - r); hi[k] = Math.max(hi[k], c[i] + r); });
  const place = (s: PetState) => {
    pose = petPose(d, s);
    const root: Xf = { m: euler([0, s.yaw, 0]), t: arr(s.at), s: S };
    J.forEach((j, i) => {
      const o = j.parent < 0 ? j.p : (j.p.map((c, k) => c - J[j.parent].p[k]) as V3), local: V3 = j.parent < 0 ? [o[0], pose.hipY, o[2]] : o;
      X[i] = chain(j.parent < 0 ? root : X[j.parent], local, pose.joints[i].r, pose.joints[i].s);
    });
    H = chain(X[B.neck], [0, 0.2, 0.13], pose.head, 1);
    lo.x = lo.y = lo.z = Infinity; hi.x = hi.y = hi.z = -Infinity;
    for (const c of P) for (const [e, r] of [[c.a, c.ra], [c.b, c.rb]] as const) grow(app(X[c.bone], e.map((q, k) => q - J[c.bone].p[k]) as V3), (r * 1.15 + 0.08) * X[c.bone].s);
    grow(app(H, [0, 0.02, 0]), 0.42 * S);
    Object.assign(spots.head, obj(app(H, [0, 0, 0]))); Object.assign(spots.mouth, obj(app(H, [0, -0.08, 0.32])));
    spots.shoulder.forEach((o, l) => Object.assign(o, obj(app(X[B.chest], [(l ? -1 : 1) * 0.13, -0.02, 0.09]))));
  };
  const rest0 = petRest(); place(rest0);
  let state = rest0, rev = 0;

  return {
    def: d, box: { lo, hi }, ...spots, get pose() { return pose; }, get state() { return state; },
    place(s) { if (s === state && s.rev === rev) return; state = s; rev = s.rev; place(s); },
    anchor(p) { const w = arr(p), b = body(w), h = inv(H, w); return near(skull, h[0], h[1], h[2]) < b.d ? { bone: -1, q: h } : { bone: b.bone, q: inv(X[b.bone], w) }; },
    at: (a) => obj(app(a.bone < 0 ? H : X[a.bone], a.q)), gaze(p) { const q = inv(X[B.neck], arr(p)), x = q[0], y = q[1] - 0.2, z = q[2] - 0.13; return [clamp(-Math.atan2(y, Math.hypot(x, z)), -0.45, 0.3) - d.head[0] * state.lie, clamp(Math.atan2(x, z), -0.6, 0.6) - d.head[1] * state.lie]; },
    local: (b, p) => inv(b < 0 ? H : X[b], arr(p)),
    hints(z) {
      const F = d.build === 'cat' ? { eye: [0.083, 0.021] } : d.build === 'dog' ? MILK_FACE : HOP_FACE, two = (x: number, y: number, z: number): V3[] => [[-x, y, z], [x, y, z]];
      const on: V3[] = z === 'petNose' ? [[0, -0.03 - mid, d.build === 'cat' ? 0.21 : 0.27]] : z === 'petLid' ? two(F.eye[0], F.eye[1] + 0.03, 0.18) : z === 'petLip' ? two(0.03, (d.build === 'cat' ? 0.01 : 0) - mid, 0.23)
        : z === 'petEar' ? (d.build === 'cat' ? [...two(0.165, 0.17, 0.01), ...two(0.18, 0.2, -0.03)] : d.build === 'dog' ? two(0.3, -0.12, 0) : two(0.29, -0.05, 0)) : [];
      const legs = z === 'petPad' ? [[0, -0.06, 0.03]] : z === 'petPaw' ? [[0.05, 0.02, 0.04], [-0.05, 0.02, 0.04], [0, 0.02, 0.09]] : [];
      return [...on.map((q) => obj(app(H, q))), ...legs.flatMap((q) => [0, 1, 2, 3].map((l) => obj(app(X[legBone(l, 2)], q as V3)))), ...(z === 'petBelly' ? [[0, -0.24, 0.06], [0, -0.24, -0.04]].map((q) => obj(app(X[B.hips], q as V3))) : [])];
    },
    sd(p) { // 몸을 말면 이어 붙인 곳이 겹쳐 조금 부푼다. 그만큼 줄인다
      const w = arr(p), b = body(w), h = inv(H, w), n = near(nose, h[0], h[1], h[2]);
      let v = b.d + (d.pose === 'side' ? 0.004 : 0) - 0.6 * FUR.body(d.build) * bodyFur(d, b.q[0], b.q[1], b.q[2]);
      const hd = near(skull, h[0], h[1], h[2]) - 0.6 * FUR.head(d.build) * headFur(d, h[0], h[1], h[2], pinkAt(d, h));
      v = Math.min(v, hd, n);
      return v * S;
    },
    zone(p) {
      const w = arr(p), b = body(w), h = inv(H, w);
      if (nose(h[0], h[1], h[2]) < 0.02) return 'petNose';
      // 털이 침보다 짧은 자리에서만 피부에 닿는다
      if (skull(h[0], h[1], h[2]) < b.d) {
        if (headFur(d, h[0], h[1], h[2], pinkAt(d, h)) * FUR.head(d.build) * S > C.snout) return 'fur';
        const f = bareFace(d, h[0], h[1], h[2]), most = Math.max(f.ear, f.lid, f.lip); return most < 0.3 ? 'fur' : most === f.ear ? 'petEar' : most === f.lid ? 'petLid' : 'petLip';
      }
      const [x, y, z] = b.q, short = bodyFur(d, x, y, z) * FUR.body(d.build) * S <= C.snout;
      if (b.bone >= B.leg && y < 0.03) return 'petPad';
      if (b.bone >= B.leg && y < 0.17 && short) return 'petPaw';
      if (d.build === 'dog' && knit(x, y, z) > 0 && b.bone < B.tail) return 'knit';
      if (d.build === 'bichon' && clipped(x, y, z) > 0.55 && b.bone < 3 && short) return 'petBack';
      if (short && under(d, x, y, z) > 0.3) return 'petBelly';
      return 'fur';
    },
  };
}
/** 고양이 귀 안쪽의 분홍 속살 */
const pinkAt = (d: PetDef, h: V3) => (d.build === 'cat' && h[1] > 0.135 && h[2] > -0.05 ? headColor(h[0], h[1], h[2], 1)[1] : 0);
