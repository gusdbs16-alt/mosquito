import { ball, box, cap, cyl, ell } from '../sdf';
import { v } from '../vec';
import { GameMap, Lying, PILLOW, Solid, bedside, lay, legs } from './kit';

const human: Lying = { at: v(70, 45.2, 40), turn: 1 }, phone = v(-8, 40.2, -28), coil = v(-12, 40.4, 6), many = { at: v(-34, 42.1, -190), yaw: 0 }, milk = { at: v(-92, 0.6, 38), yaw: -1.25 }, hoppang = { at: v(-64, 0.6, 94), yaw: -0.45 };
/** 뚜껑 덮은 장독. [x, z, 반지름, 높이] */
const jar = ([x, z, r, h]: number[]): Solid[] => [{ s: ell(v(x, 14 + h * 0.46, z), v(r, h * 0.54, r)), look: 'clay', tint: 0x5a3322 }, { s: cyl(v(x, 14 + h * 0.96, z), r * 0.62, 2), look: 'clay', tint: 0x4a2a1c }];
/** 한옥 마당: 평상에서 자는 사람. 돌확이 물가이고 그 옆에 개구리가 산다 */
export const yard: GameMap = {
  id: 'yard', name: '한옥 마당', intro: '한여름 밤, 담장을 넘어 마당에 들어왔습니다. 돌확 옆 개구리는 날아다니는 것만 봅니다. 앉아 있으면 혀가 오지 않습니다.',
  waterName: '마당 구석 돌확', waterOn: '돌확', tableName: '평상 가',
  size: v(300, 300, 260), open: true, spawn: v(270, 165, 190), yaw: 0.98,
  swarm: v(218, 190, -140), nursery: { rate: 0.1, why: '고인 물이라 장구벌레가 잘 자랍니다' },
  water: v(-190, 44.6, 120), phone, coil, lamp: v(-40, 128, -64),
  breeze: null, gust: { from: v(300, 140, 40), dir: v(-1, 0, 0) },
  human, pets: { many, jjabdam: { at: v(-153, 9, -24), yaw: 1.15 }, milk, hoppang },
  walks: {
    many: [{ path: [v(-86, 0, -104), v(-20, 0, -108), v(48, 0, -116)], yaw: 0.6 }, { path: [v(-10, 0, -110), v(-70, 0, -106), many.at], yaw: many.yaw }],
    milk: [{ path: [v(-78, 0, -8), v(-82, 0, -58)], yaw: 1.1 }, { path: [v(-78, 0, -10), milk.at], yaw: milk.yaw }],
    hoppang: [{ path: [v(-66, 0, 150), v(-44, 0, 204)], yaw: -2.4 }, { path: [v(-66, 0, 150), hoppang.at], yaw: hoppang.yaw }],
  },
  events: ['snore', 'turn', 'phone', 'gust', 'coil', 'chorus', 'stroll', 'dream'],
  trap: { kind: 'frog', at: v(-126, 27, 150) },
  solids: [
    // 평상과 요
    { s: box(v(60, 34, 40), v(84, 5, 118), 1), look: 'wood' }, ...legs(60, 40, 74, 106, 29, 5, 'darkwood'), ...legs(60, 40, 74, 0, 29, 5, 'darkwood').slice(1, 3),
    { s: lay(human, v(-126, 42, -130), v(106, 3.2, 60), 3), look: 'mattress' }, { s: lay(human, ...PILLOW), look: 'pillow' }, ...bedside(phone, coil),
    // 청사초롱
    { s: cap(v(-40, 0, -64), v(-40, 114, -64), 2.2, 1.6), look: 'darkwood' }, { s: cyl(v(-40, 128, -64), 11, 14), look: 'shade' },
    // 대청마루: 마루, 기둥, 벽, 지붕, 댓돌
    { s: box(v(-40, 21, -205), v(182, 21, 45), 1), look: 'darkwood' }, ...[-214, -104, 24, 134].map((x) => ({ s: cyl(v(x, 137, -166), 7, 95), look: 'darkwood' as const })),
    { s: box(v(-40, 137, -253), v(186, 95, 6), 0.5), look: 'plaster' }, ...[-229, 149].map((x) => ({ s: box(v(x, 137, -252), v(6, 95, 8), 0.8), look: 'darkwood' as const })), { s: box(v(-40, 240, -194), v(228, 9, 88), 3), look: 'tile' }, { s: box(v(-34, 8, -140), v(32, 8, 13), 4), look: 'stone' },
    // 돌확과 디딤돌
    { s: cyl(v(-190, 22, 120), 34, 22), look: 'stone' }, { s: cyl(v(-190, 44.2, 120), 28, 0.3), look: 'water' }, { s: box(v(-126, 10, 150), v(16, 10, 14), 7), look: 'stone' }, { s: ball(v(-126, 25, 150), 6), look: 'frog' },
    // 장독대
    { s: box(v(218, 7, -150), v(66, 7, 54), 3), look: 'stone' }, ...[[186, -166, 27, 64], [240, -170, 32, 78], [182, -122, 17, 36], [222, -122, 19, 42], [262, -126, 17, 34]].flatMap(jar),
    // 짭담이의 방석
    { s: cyl(v(-150, 4, -20), 34, 4), look: 'cushion', tint: 0x7d6a3e },
    // 감나무
    { s: cap(v(-246, 0, -70), v(-232, 160, -84), 13, 8), look: 'bark' }, { s: cap(v(-234, 130, -82), v(-198, 196, -62), 5, 3), look: 'bark' }, { s: ell(v(-236, 226, -84), v(56, 34, 54)), look: 'leaf' }, { s: ell(v(-196, 218, -52), v(38, 26, 38)), look: 'leaf' },
    // 담장과 기와
    ...[-294, 294].flatMap((x): Solid[] => [{ s: box(v(x, 62, 0), v(6, 62, 260), 0.5), look: 'stone', tint: 0x8d8371 }, { s: box(v(x, 128, 0), v(12, 5, 260), 3), look: 'tile' }]),
    { s: box(v(0, 62, 254), v(300, 62, 6), 0.5), look: 'stone', tint: 0x8d8371 }, { s: box(v(0, 128, 254), v(300, 5, 12), 3), look: 'tile' }, { s: box(v(150, 70, 247), v(46, 70, 4), 1), look: 'darkwood' },
  ],
};
