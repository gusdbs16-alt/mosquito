import { ball, box, cap, cyl } from '../sdf';
import { v } from '../vec';
import { BED, GameMap, PILLOW, bedside, lay, legs, sprout } from './kit';

const human = { at: BED, turn: 0 as const }, phone = v(-201, 51.2, -52), coil = v(-226, 51.4, -29), fan = v(-52, 96, 160), many = { at: v(141, 45.6, -114), yaw: -0.35 }, milk = { at: v(62, 0.8, 58), yaw: -1.25 }, hoppang = { at: v(116, 0.8, 92), yaw: -0.45 };
export const bedroom: GameMap = {
  id: 'bedroom', name: '침실', intro: '새벽 두 시, 찢어진 방충망으로 들어왔습니다. 선풍기 바람에 밀리지 않게 조심하세요.',
  waterName: '창가 책상의 화분 받침 물', waterOn: '화분 받침', tableName: '협탁',
  size: v(240, 260, 200), open: false, spawn: v(226, 152, -112), yaw: Math.PI / 2 - 0.25,
  swarm: v(60, 178, 60), nursery: { rate: 0.05, why: '물이 얕아 마르기 쉽습니다' },
  water: v(200, 76.6, -52), phone, coil, lamp: v(-214, 78, -42),
  breeze: { at: fan, aim: Math.atan2(-60, -290), tilt: -0.12 },
  window: { z0: -170, z1: -50, y0: 100, y1: 210 }, gust: { from: v(240, 155, -110), dir: v(-1, 0, 0) },
  car: { a: v(-239, 128, 175), b: v(-239, 128, -175) },
  human, pets: { many, jjabdam: { at: v(-153, 9, 30), yaw: 1.15 }, milk, hoppang },
  // 매니는 의자 뒤로 돌아가 앞을 보고 뛰어오른다 (의자 위에서 돌면 등받이에 걸린다)
  walks: {
    many: [{ path: [v(138, 0, -54), v(70, 0, -30), v(10, 0, -26)], yaw: 0.7 }, { path: [v(76, 0, -44), v(84, 0, -140), v(131, 0, -172), many.at], yaw: many.yaw }],
    milk: [{ path: [v(20, 0, 48), v(-60, 0, 40), v(-90, 0, 38)], yaw: -1.5 }, { path: [v(-55, 0, 46), v(20, 0, 56), milk.at], yaw: milk.yaw }],
    hoppang: [{ path: [v(88, 0, 126), v(24, 0, 158)], yaw: -2.2 }, { path: [v(80, 0, 130), hoppang.at], yaw: hoppang.yaw }],
  },
  events: ['snore', 'turn', 'phone', 'gust', 'storm', 'car', 'coil', 'stroll', 'dream'], trap: null,
  solids: [
    // 침대
    { s: box(v(-126, 17, -130), v(108, 11, 62), 1.5), look: 'darkwood' }, { s: lay(human, v(-126, 36, -130), v(106, 9.2, 60), 5), look: 'mattress' },
    { s: box(v(-236, 45, -130), v(3.5, 45, 62), 2), look: 'darkwood' }, { s: lay(human, ...PILLOW), look: 'pillow' },
    // 협탁과 등
    { s: box(v(-214, 25, -42), v(20, 25, 19), 1.5), look: 'wood' },
    { s: cyl(v(-214, 51.5, -42), 7, 1.5), look: 'metal' }, { s: cap(v(-214, 53, -42), v(-214, 68, -42), 0.9), look: 'metal' }, { s: cyl(v(-214, 78, -42), 12, 10), look: 'shade' },
    ...bedside(phone, coil),
    // 책상
    { s: box(v(204, 73, -110), v(35, 2, 72), 0.8), look: 'wood' }, ...legs(204, -110, 31, 68, 71, 2.5),
    { s: box(v(212, 77.2, -158), v(13, 2.2, 10), 0.3), look: 'book', tint: 0x5b3a36 }, { s: box(v(211, 80.9, -157), v(12, 1.5, 9.5), 0.3), look: 'book', tint: 0x39506a },
    { s: box(v(213, 83.9, -159), v(11, 1.5, 8.5), 0.3), look: 'book', tint: 0x8a7a4e }, { s: cyl(v(186, 80, -142), 4.2, 5), look: 'clay', tint: 0xb9c0c2 },
    // 화분과 물 고인 받침
    { s: cyl(v(200, 75.6, -52), 15, 0.6), look: 'clay' }, { s: cyl(v(200, 76.4, -52), 13.6, 0.2), look: 'water' }, { s: cyl(v(208, 84, -49), 5.6, 8), look: 'clay' },
    ...sprout(v(208, 92, -49), 0.42, [[0, 26], [1.1, 22], [2.3, 25], [3.4, 20], [4.4, 24], [5.4, 21]]),
    // 의자
    { s: box(v(140, 43, -112), v(21, 2.5, 21), 1.5), look: 'cushion' }, { s: box(v(121, 70, -112), v(1.8, 22, 20), 1.4), look: 'wood' }, ...legs(140, -112, 18, 18, 41, 1.7),
    // 짭담이의 방석
    { s: cyl(v(-150, 4, 34), 34, 4), look: 'cushion' },
    // 옷장, 선풍기
    { s: box(v(-190, 100, 164), v(48, 100, 34), 1), look: 'darkwood' },
    { s: cyl(v(-52, 2, 160), 19, 2), look: 'plastic' }, { s: cap(v(-52, 4, 160), v(-52, 90, 160), 1.6), look: 'plastic' }, { s: ball(fan, 15), look: 'plastic' },
  ],
};
