import { box, cap, cyl, ell } from '../sdf';
import { v } from '../vec';
import { GameMap, Lying, PILLOW, Solid, bedside, lay, legs } from './kit';

const human: Lying = { at: v(-60, 26, -60), turn: 3 }, phone = v(16, 29.4, 20), coil = v(40, 29.6, 8), many = { at: v(180, 40.1, -10), yaw: -0.5 }, milk = { at: v(-76, 0.8, 128), yaw: -1.25 }, hoppang = { at: v(-24, 0.8, 166), yaw: -0.45 };
/** 침엽수. [x, z, 밑동 굵기, 잎의 반 너비] */
const pine = ([x, z, r, w]: number[]): Solid[] => [{ s: cap(v(x, 0, z), v(x, 110, z), r, r * 0.7), look: 'bark' }, { s: ell(v(x, 118, z), v(w, 46, w)), look: 'leaf' }, { s: ell(v(x, 178, z), v(w * 0.76, 50, w * 0.76)), look: 'leaf' }, { s: ell(v(x, 236, z), v(w * 0.48, 52, w * 0.48)), look: 'leaf' }];
/** 캠핑장: 그늘막 아래 에어매트에서 자는 사람. 개울이 물가이고, 물가로 가는 길에 포충등이 걸려 있다 */
export const camp: GameMap = {
  id: 'camp', name: '캠핑장', intro: '모닥불 연기 너머로 숨 냄새가 납니다. 푸른 포충등은 모기를 끌어당깁니다. 힘껏 반대로 날고, 닿지 마세요.',
  waterName: '동쪽 개울', waterOn: '개울', tableName: '탁자',
  size: v(320, 300, 260), open: true, spawn: v(150, 150, 225), yaw: 0.72,
  swarm: v(150, 175, 60), nursery: { rate: 0.06, why: '물살이 없는 가장자리에서만 자랍니다' },
  water: v(262, 1.2, 70), phone, coil, lamp: v(38, 39, 34),
  breeze: null, gust: { from: v(320, 130, 0), dir: v(-1, 0, 0) }, cover: { x0: -172, x1: 52, z0: -192, z1: 72, y: 214 },
  human, pets: { many, jjabdam: { at: v(69, 9, 146), yaw: 1.15 }, milk, hoppang },
  walks: {
    many: [{ path: [v(136, 0, -50), v(76, 0, -72)], yaw: -1.9 }, { path: [v(126, 0, -52), many.at], yaw: many.yaw }],
    milk: [{ path: [v(-132, 0, 124), v(-178, 0, 96)], yaw: -0.8 }, { path: [v(-130, 0, 124), milk.at], yaw: milk.yaw }],
    hoppang: [{ path: [v(6, 0, 196), v(30, 0, 218)], yaw: 2.8 }, { path: [v(4, 0, 198), hoppang.at], yaw: hoppang.yaw }],
  },
  events: ['snore', 'turn', 'phone', 'gust', 'storm', 'coil', 'chorus', 'stroll', 'dream'],
  trap: { kind: 'zapper', at: v(214, 150, -126), r: 6.4 },
  solids: [
    // 에어매트, 그늘막
    { s: lay(human, v(-126, 32.4, -130), v(106, 12.8, 60), 7), look: 'mattress', tint: 0x5b6f86 }, { s: lay(human, ...PILLOW), look: 'pillow' },
    { s: box(v(-60, 214, -60), v(112, 0.8, 132), 0.4), look: 'canvas', tint: 0xb59a6a }, ...[[-168, -188], [-168, 68], [48, -188], [48, 68]].map(([x, z]) => ({ s: cyl(v(x, 107, z), 1.6, 107), look: 'metal' as const })),
    // 탁자와 등
    { s: box(v(28, 27, 20), v(25, 1.2, 22), 0.5), look: 'wood' }, ...legs(28, 20, 21, 18, 25.8, 1.2, 'metal'), ...bedside(phone, coil), { s: cyl(v(38, 39, 34), 4.6, 8), look: 'shade' }, { s: cyl(v(38, 29.6, 34), 5.6, 1.4), look: 'metal' },
    // 텐트
    { s: ell(v(-228, 0, -150), v(92, 112, 88)), look: 'canvas', tint: 0x9c5b3c },
    // 모닥불: 돌과 장작
    ...Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * 6.283, r = 5.5 + (i % 3) * 0.8; return { s: ell(v(120 + Math.cos(a) * 24, 3.4, 62 + Math.sin(a) * 24), v(r, r * 0.72, r)), look: 'stone' as const }; }),
    ...[[0.3, 0], [1.4, 1], [2.5, 2]].map(([a, i]) => ({ s: cap(v(120 - Math.cos(a) * 16, 3 + i, 62 - Math.sin(a) * 16), v(120 + Math.cos(a) * 14, 9 + i, 62 + Math.sin(a) * 14), 2.8, 2.4), look: 'bark' as const })),
    // 매니의 아이스박스, 통나무 의자, 방석
    { s: box(v(180, 20, -10), v(28, 20, 21), 4), look: 'plastic', tint: 0x41738c }, { s: cap(v(120, 9, 118), v(168, 9, 104), 9), look: 'bark' }, { s: cyl(v(72, 4, 150), 34, 4), look: 'cushion', tint: 0x5f6b4a },
    // 개울과 돌
    { s: box(v(278, 0.4, 0), v(44, 0.7, 262), 0.2), look: 'water' }, ...[[238, -190, 15], [244, -60, 11], [240, 10, 9], [246, 128, 14], [300, 40, 12], [296, -120, 16]].map(([x, z, r]) => ({ s: ell(v(x, r * 0.25, z), v(r, r * 0.6, r * 0.85)), look: 'stone' as const })),
    // 포충등
    { s: cap(v(214, 0, -126), v(214, 138, -126), 2, 1.4), look: 'metal' }, { s: cyl(v(214, 150, -126), 5.6, 11), look: 'zapper' },
    ...[[-286, 60, 11, 50], [-250, 214, 12, 54], [-120, 236, 10, 44], [90, -226, 12, 52], [170, -232, 9, 42], [-70, -236, 10, 40]].flatMap(pine),
  ],
};
