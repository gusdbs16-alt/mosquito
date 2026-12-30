import * as THREE from 'three';
import { Group, Skin, sdGroup } from '../core/hosts';
import { sd } from '../core/sdf';
import { v } from '../core/vec';

const COLOR: Record<Skin, [number, number, number]> = {
  skin: [0.74, 0.45, 0.32], lip: [0.6, 0.27, 0.24], hair: [0.035, 0.028, 0.026], cloth: [0.2, 0.3, 0.42],
  blanket: [0.52, 0.34, 0.13], fur: [0.62, 0.4, 0.2], nose: [0.05, 0.042, 0.045],
};
const DOG_SKIN: [number, number, number] = [0.6, 0.38, 0.27];
const WEIGHT: Record<Skin, [number, number, number]> = {
  skin: [1, 0, 0], lip: [1, 0, 0], hair: [0, 0, 1], cloth: [0, 1, 0], blanket: [0, 1, 0], fur: [0, 0, 1], nose: [1, 0, 0],
};

/** 거리장을 표면 메시로 바꾼다 (surface nets) */
export function meshGroup(g: Group): THREE.BufferGeometry {
  const { lo, hi } = g.box, h = g.res;
  const nx = Math.ceil((hi.x - lo.x) / h) + 1, ny = Math.ceil((hi.y - lo.y) / h) + 1, nz = Math.ceil((hi.z - lo.z) / h) + 1;
  const f = new Float32Array(nx * ny * nz), id = (x: number, y: number, z: number) => x + nx * (y + ny * z);
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) f[id(x, y, z)] = sdGroup(g, v(lo.x + x * h, lo.y + y * h, lo.z + z * h));
  const cell = new Int32Array(nx * ny * nz).fill(-1), pos: number[] = [], nor: number[] = [], col: number[] = [], wei: number[] = [], idx: number[] = [];
  const corner = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1, (i >> 1) & 1, (i >> 2) & 1]);
  const edges = corner.flatMap((_, a) => [1, 2, 4].filter((b) => !(a & b)).map((b) => [a, a | b]));
  const e = 0.04;
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const q = corner.map(([a, b, c]) => f[id(x + a, y + b, z + c)]);
    let n = 0, sx = 0, sy = 0, sz = 0;
    for (const [a, b] of edges) {
      if (q[a] < 0 === q[b] < 0) continue;
      const t = q[a] / (q[a] - q[b]), A = corner[a], B = corner[b];
      sx += A[0] + (B[0] - A[0]) * t; sy += A[1] + (B[1] - A[1]) * t; sz += A[2] + (B[2] - A[2]) * t; n++;
    }
    if (!n) continue;
    const p = v(lo.x + (x + sx / n) * h, lo.y + (y + sy / n) * h, lo.z + (z + sz / n) * h);
    let N = v();
    // 참 표면으로 한 번 당긴다
    for (let k = 0; k < 2; k++) {
      N = v(sdGroup(g, v(p.x + e, p.y, p.z)) - sdGroup(g, v(p.x - e, p.y, p.z)), sdGroup(g, v(p.x, p.y + e, p.z)) - sdGroup(g, v(p.x, p.y - e, p.z)), sdGroup(g, v(p.x, p.y, p.z + e)) - sdGroup(g, v(p.x, p.y, p.z - e)));
      const l = Math.hypot(N.x, N.y, N.z) || 1; N = v(N.x / l, N.y / l, N.z / l);
      if (k === 0) { const d = Math.max(-h * 0.6, Math.min(h * 0.6, sdGroup(g, p))); p.x -= N.x * d; p.y -= N.y * d; p.z -= N.z * d; }
    }
    let r = 0, gg = 0, b = 0, w = 0, m0 = 0, m1 = 0, m2 = 0;
    const ds = g.parts.map((s) => sd(s.s, p)), dm = Math.min(...ds);
    g.parts.forEach((s, i) => {
      const k = Math.exp(-(ds[i] - dm) * 6); if (k < 0.01) return;
      const c = s.zone.startsWith('dog') && s.skin === 'skin' ? DOG_SKIN : COLOR[s.skin], m = WEIGHT[s.skin];
      r += c[0] * k; gg += c[1] * k; b += c[2] * k; m0 += m[0] * k; m1 += m[1] * k; m2 += m[2] * k; w += k;
    });
    cell[id(x, y, z)] = pos.length / 3;
    pos.push(p.x, p.y, p.z); nor.push(N.x, N.y, N.z); col.push(r / w, gg / w, b / w); wei.push(m0 / w, m1 / w, m2 / w);
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (Math.min(a, b, c, d) < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const s = f[id(x, y, z)] < 0;
    if (s !== f[id(x + 1, y, z)] < 0) quad(cell[id(x, y - 1, z - 1)], cell[id(x, y, z - 1)], cell[id(x, y, z)], cell[id(x, y - 1, z)], !s);
    if (s !== f[id(x, y + 1, z)] < 0) quad(cell[id(x - 1, y, z - 1)], cell[id(x - 1, y, z)], cell[id(x, y, z)], cell[id(x, y, z - 1)], !s);
    if (s !== f[id(x, y, z + 1)] < 0) quad(cell[id(x - 1, y - 1, z)], cell[id(x, y - 1, z)], cell[id(x, y, z)], cell[id(x - 1, y, z)], !s);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setAttribute('aMat', new THREE.Float32BufferAttribute(wei, 3));
  geo.setIndex(idx);
  return geo;
}
