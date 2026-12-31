import { box, cap, cyl } from '../sdf';
import { v } from '../vec';
import { GameMap, Lying, PILLOW, bedside, fronds, lay, legs } from './kit';

const human: Lying = { at: v(40, 45.2, 135), turn: 2 }, phone = v(108, 43.2, 48), coil = v(60, 43.4, 36), many = { at: v(-184, 63.3, -140), yaw: 0.6 }, milk = { at: v(-146, 0.8, 14), yaw: -1.25 }, hoppang = { at: v(-94, 0.8, 42), yaw: -0.45 };
/** 거실: 펼친 소파에서 텔레비전을 보다 잠든 사람. 어항이 물가이고, 그 옆 구석에 거미줄이 있다 */
export const living: GameMap = {
  id: 'living', name: '거실', intro: '베란다 문이 한 뼘 열려 있습니다. 어항 옆 구석의 거미줄에 걸리면 거미가 오기 전에 버둥거려 빠져나오세요.',
  waterName: '장식장 위 어항', waterOn: '어항', tableName: '탁자',
  size: v(290, 245, 210), open: false, spawn: v(276, 150, -60), yaw: Math.PI / 2 + 0.1,
  swarm: v(-60, 180, -20), nursery: { rate: 0.02, why: '금붕어가 장구벌레를 먹습니다' },
  water: v(-262, 95.6, 62), phone, coil, lamp: v(190, 150, 172),
  breeze: { at: v(-240, 152, -60), aim: Math.PI / 2, tilt: -0.14 },
  window: { z0: -112, z1: 62, y0: 5, y1: 214 }, gust: { from: v(290, 120, -25), dir: v(-1, 0, 0) },
  car: { a: v(-289, 140, 185), b: v(-289, 140, -185) },
  human, pets: { many, jjabdam: { at: v(-65, 9, -86), yaw: 1.15 }, milk, hoppang },
  walks: {
    many: [{ path: [v(-138, 0, -78), v(-126, 0, -34), v(-14, 0, -26), v(22, 0, -92)], yaw: -0.5 }, { path: [v(-14, 0, -28), v(-126, 0, -34), v(-136, 0, -76), many.at], yaw: many.yaw }],
    milk: [{ path: [v(-172, 0, 12), v(-200, 0, 6)], yaw: 0.9 }, { path: [v(-168, 0, 8), milk.at], yaw: milk.yaw }],
    hoppang: [{ path: [v(-50, 0, 40), v(-18, 0, 30)], yaw: 2.4 }, { path: [v(-54, 0, 44), hoppang.at], yaw: hoppang.yaw }],
  },
  events: ['snore', 'turn', 'phone', 'gust', 'storm', 'car', 'coil', 'stroll', 'dream'],
  trap: { kind: 'web', at: v(-262, 130, 122), n: v(0, 0, 1), r: 27 },
  solids: [
    // 펼친 소파
    { s: box(v(40, 16, 135), v(112, 12, 62), 2), look: 'sofa' }, { s: lay(human, v(-126, 36, -130), v(106, 9.2, 60), 6), look: 'sofa' }, { s: box(v(40, 52, 203), v(118, 40, 7), 5), look: 'sofa' },
    ...[-82, 162].map((x) => ({ s: box(v(x, 30, 140), v(9, 28, 62), 6), look: 'sofa' as const })), { s: lay(human, ...PILLOW), look: 'pillow' },
    // 낮은 탁자
    { s: box(v(86, 40, 36), v(52, 2, 24), 1.2), look: 'wood' }, ...legs(86, 36, 46, 19, 38, 2.2), ...bedside(phone, coil), { s: cyl(v(76, 46.5, 24), 4, 4.5), look: 'clay', tint: 0xd8d2c4 },
    // 키 큰 등
    { s: cyl(v(190, 1.5, 172), 14, 1.5), look: 'metal' }, { s: cap(v(190, 3, 172), v(190, 138, 172), 1), look: 'metal' }, { s: cyl(v(190, 150, 172), 19, 13), look: 'shade' },
    // 텔레비전과 받침
    { s: box(v(40, 21, -188), v(92, 21, 19), 1.5), look: 'darkwood' }, { s: box(v(40, 44, -192), v(18, 2, 9), 0.6), look: 'metal' }, { s: box(v(40, 85, -195), v(68, 39, 2.4), 0.8), look: 'screen' },
    // 캣타워
    { s: box(v(-192, 3, -152), v(36, 3, 32), 1.5), look: 'cushion', tint: 0x8c7a62 }, ...[[-172, -134], [-172, -170]].map(([x, z]) => ({ s: cyl(v(x, 32, z), 4.5, 27), look: 'rope' as const })), { s: cyl(v(-216, 62, -172), 5, 57), look: 'rope' },
    { s: box(v(-190, 61, -150), v(27, 2.2, 23), 2), look: 'cushion', tint: 0x8c7a62 }, { s: box(v(-218, 121, -174), v(17, 2.2, 17), 2), look: 'cushion', tint: 0x8c7a62 },
    // 에어컨
    { s: box(v(-262, 92, -60), v(18, 92, 21), 4), look: 'plastic' },
    // 장식장과 어항
    { s: box(v(-264, 38, 70), v(24, 38, 60), 1.5), look: 'wood' }, { s: cyl(v(-262, 85.5, 62), 16, 9.5), look: 'glass' }, { s: cyl(v(-262, 95.2, 62), 14.4, 0.3), look: 'water' },
    { s: box(v(-266, 82, 108), v(9, 6, 12), 0.4), look: 'book', tint: 0x6b4a3a },
    // 큰 화분
    { s: cyl(v(-252, 16, 166), 17, 16), look: 'clay', tint: 0xb8b2a4 }, { s: cap(v(-252, 30, 166), v(-250, 96, 164), 2.6, 1.8), look: 'bark' }, ...fronds(v(-250, 94, 164), [[0.2, 32], [0.85, 26], [1.5, 34], [2.2, 27], [2.8, 31], [3.5, 28], [4.2, 25], [4.8, 28], [5.4, 27], [5.9, 24]]),
    // 책장
    { s: box(v(258, 92, -178), v(30, 92, 30), 1), look: 'darkwood' },
    // 짭담이의 방석
    { s: cyl(v(-62, 4, -82), 34, 4), look: 'cushion' },
  ],
};
