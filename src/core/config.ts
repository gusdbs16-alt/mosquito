/** 게임의 모든 조절값. 단위는 cm와 초 */
export const C = {
  dt: 1 / 120,
  round: 300,

  body: 0.45,          // 모기 충돌 반지름
  speed: 90,           // 빈 배의 최고 속도
  loadSlow: 0.42,      // 배가 가득 찼을 때 줄어드는 비율
  response: 4.5,       // 원하는 속도를 따라가는 빠르기 (1/s)
  boost: 1.8,
  staminaUse: 0.45,    // 1초에 쓰는 기력
  staminaRest: 0.22,   // 날면서 회복
  staminaSit: 0.6,     // 앉아서 회복

  landReach: 6,
  sitHeight: 0.35,
  settle: 0.35,        // 앉은 뒤 침을 꽂기까지
  walk: 5,
  jump: 130,

  maxBlood: 100,
  eggBlood: 60,
  layTime: 3,
  eggsPerBlood: 1.6,
  bothHostsBonus: 1.25,

  itchRamp: 0.25,      // 한 번에 오래 빨수록 더 가렵다
  itchCool: 0.13,
  itchAfterStrike: 0.4,
  itchCoolDelay: 0.3,

  awakeItch: 2,
  awakeFor: 12,

  fanWind: 170,        // 선풍기 바로 앞 바람 속도
  fanReach: 330,
  fanSpread: 0.26,     // 바람 원뿔 (라디안)
  fanSwing: 0.55,
  fanPeriod: 11,
} as const;

export interface Temper {
  supply: number;      // 이 상대에게서 얻을 수 있는 피
  hearing: number;     // 머리에서 날개 소리가 들리는 거리
  annoy: number;       // 머리 바로 옆에서 1초에 쌓이는 경계
  calm: number;        // 1초에 풀리는 경계
  strikeAlert: number; // 한 번 때릴 때 오르는 경계
  warn: number;        // 때리기 예고 시간
  hitR: number;        // 맞는 거리
  swatEvery: number;   // 깬 뒤 공중을 때리는 간격
}
export const TEMPER: Record<'human' | 'dog', Temper> = {
  human: { supply: 60, hearing: 40, annoy: 0.22, calm: 0.03, strikeAlert: 0.38, warn: 0.95, hitR: 9, swatEvery: 1.7 },
  dog: { supply: 60, hearing: 32, annoy: 0.14, calm: 0.05, strikeAlert: 0.3, warn: 0.7, hitR: 6.5, swatEvery: 1.4 },
};

/** 무는 자리. flow: 1초에 차는 피, itch: 1초에 쌓이는 가려움 */
export const ZONES = {
  face: { name: '얼굴', flow: 3.6, itch: 0.36 },
  ear: { name: '귀', flow: 3.2, itch: 0.42 },
  neck: { name: '목', flow: 5.0, itch: 0.32 },
  arm: { name: '팔뚝', flow: 3.6, itch: 0.21 },
  hand: { name: '손', flow: 2.8, itch: 0.22 },
  calf: { name: '종아리', flow: 2.8, itch: 0.15 },
  foot: { name: '발', flow: 2.2, itch: 0.12 },
  dogNose: { name: '개의 코', flow: 5.0, itch: 0.38 },
  dogEar: { name: '개의 귀', flow: 3.4, itch: 0.2 },
  dogPaw: { name: '개의 앞발', flow: 2.4, itch: 0.13 },
  hair: { name: '머리카락', flow: 0, itch: 0 },
  cloth: { name: '잠옷', flow: 0, itch: 0 },
  blanket: { name: '이불', flow: 0, itch: 0 },
  fur: { name: '털', flow: 0, itch: 0 },
} as const;
export type ZoneId = keyof typeof ZONES;
