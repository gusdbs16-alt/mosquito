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
  varietyBonus: 0.12,  // 서로 다른 상대를 문 만큼 알이 늘어난다
  tasted: 8,           // 물었다고 치는 피의 양

  itchRamp: 0.25,      // 한 번에 오래 빨수록 더 가렵다
  itchCool: 0.13,
  itchAfterStrike: 0.4,
  itchCoolDelay: 0.3,

  awakeItch: 2,
  awakeFor: 12,

  // 밤에 일어나는 일
  firstEvent: 13,      // 첫 일까지의 시간
  eventGap: [13, 20],  // 다음 일까지의 간격
  lastEvent: 18,       // 해 뜨기 전 이 시간부터는 새 일이 없다
  gustWind: 130,       // 창문으로 들이치는 바람
  hazeReach: 105,      // 모기향이 퍼지는 거리
  hazeSlow: 0.45,      // 연기 속에서 줄어드는 속도와 빠는 양
  thunder: 0.3,        // 천둥에 놀라 오르는 경계
  petWalk: 38,         // 동물이 걷는 속도
  petTurn: 3,          // 도는 속도 (라디안)

  // 야외의 비와 맵마다 다른 위험
  rainPush: 42,        // 지붕 없는 곳에서 빗방울이 내리누르는 속도
  chorus: 0.5,         // 개구리 합창에 날개 소리가 묻히는 정도
  webStruggle: 2.2,    // 버둥거려 거미줄에서 풀리는 시간
  webSpider: 5,        // 거미가 오는 시간
  frogReach: 55,
  frogSee: 1.1,        // 개구리가 알아채는 빠르기 (1/s)
  frogWarn: 0.75,      // 혀를 내밀기까지
  frogLock: 0.25,      // 이때부터는 겨눈 곳을 바꾸지 못한다
  frogHit: 5,
  zapReach: 90,
  zapPull: 62,         // 포충등 바로 앞에서 끌리는 속도

  // 다른 모기와 한 생애. 자연의 값: 알은 이틀 안에 깨고 7~10일이면 어른이 된다. 암컷은 사흘쯤마다 피를 찾는다
  kinItch: 0.55,       // 다른 모기가 물 때 쌓이는 가려움
  kinDodge: 0.6,       // 다른 모기가 손을 피할 확률
  crowd: 0.2,          // 같은 상대를 무는 모기 한 마리마다 더 가려워하는 정도
  swarmR: 16,          // 수컷 무리의 크기
  mateTime: 2.5,       // 무리 속에서 짝을 만나기까지
  eggDays: 3,          // 피가 알이 되는 날수
  hatch: 2, pupa: 8, grown: 10,
  lifeDays: 21,        // 암컷의 수명
  old: 14,             // 어른이 된 자손이 곁에 남는 날수
  waryMax: 2,
  kinNear: 6,          // 다른 모기는 이 거리(cm)보다 멀면 조금씩 크게 그린다
  maleGrow: 4.5,       // 수컷은 무리 안에서 서로 겹치지 않게 이만큼까지만 크게 그린다
  kinGrow: 0.77,       // 멀수록 커지는 정도. 1이면 늘 같은 크기로 보인다

  /** 침이 닿는 털 길이(cm). 털은 누워 있어 길이보다 얇다 */
  snout: 0.65,

  // 물린 자국. 실제의 부기는 지름 1cm까지이고 20~30분이면 가장 크다. 게임에서는 1초가 42초다. 크기와 높이는 눈에 띄게 키웠다
  weltRed: 0.55,       // 붉은 기의 진하기 0~1
  welts: 24,           // 함께 남는 자국의 수
  weltR: 1.3,          // 다 부은 살의 반지름. 붉은 기는 이보다 두 배 안으로 번진다
  weltH: 0.55,         // 다 부은 살의 높이
  weltDose: 14,        // 이만큼 빨리면 끝까지 붓는다
  weltTime: 6,         // 붓는 빠르기 (클수록 천천히)

  // 사람의 팔다리가 움직이는 모양
  handLift: 22,        // 내리치기 전에 손을 드는 높이
  footLift: 7,
  slam: 0.16,          // 내리치는 시간. 예고의 마지막이다
  armHold: 0.28,       // 때린 곳에 머무는 시간
  armBack: 1.5,        // 때린 뒤 제자리에 놓기까지
  busy: 0.7,           // 때린 뒤 다시 때릴 수 있기까지
  headTurn: 0.85,      // 깬 사람이 모기를 쫓아 고개를 돌리는 범위와 빠르기 (라디안)
  headSpeed: 1.6,
  fold: 0.6,           // 가장 굽힌 팔꿈치의 각 (라디안)

  fanWind: 170,        // 선풍기 바로 앞 바람 속도
  fanReach: 330,
  fanSpread: 0.26,     // 바람 원뿔 (라디안)
  fanSwing: 0.55,
  fanPeriod: 11,
} as const;

export type HostId = 'human' | 'many' | 'jjabdam' | 'milk' | 'hoppang';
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
export const TEMPER: Record<HostId, Temper> = {
  human: { supply: 60, hearing: 40, annoy: 0.22, calm: 0.03, strikeAlert: 0.38, warn: 0.95, hitR: 9, swatEvery: 1.7 },
  // 매니는 잠귀가 밝고 앞발이 빠르다. 짭담이는 배를 내놓고 깊이 잔다
  many: { supply: 35, hearing: 55, annoy: 0.3, calm: 0.03, strikeAlert: 0.4, warn: 0.62, hitR: 6, swatEvery: 1.1 },
  jjabdam: { supply: 35, hearing: 36, annoy: 0.13, calm: 0.06, strikeAlert: 0.25, warn: 0.95, hitR: 6, swatEvery: 1.7 },
  milk: { supply: 35, hearing: 34, annoy: 0.15, calm: 0.05, strikeAlert: 0.3, warn: 0.8, hitR: 6.5, swatEvery: 1.5 },
  hoppang: { supply: 35, hearing: 34, annoy: 0.15, calm: 0.05, strikeAlert: 0.3, warn: 0.8, hitR: 6.5, swatEvery: 1.5 },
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
  petNose: { name: '코', flow: 4.6, itch: 0.36 },
  petEar: { name: '귀', flow: 3.4, itch: 0.22 },
  petLid: { name: '눈꺼풀', flow: 3.0, itch: 0.34 },
  petLip: { name: '입가', flow: 3.8, itch: 0.27 },
  petPaw: { name: '발', flow: 2.4, itch: 0.14 },
  petPad: { name: '발바닥', flow: 3.2, itch: 0.2 },
  petBelly: { name: '배', flow: 3.6, itch: 0.17 },
  petBack: { name: '짧게 깎은 등', flow: 3.0, itch: 0.18 },
  hair: { name: '머리카락', flow: 0, itch: 0 },
  cloth: { name: '잠옷', flow: 0, itch: 0 },
  blanket: { name: '이불', flow: 0, itch: 0 },
  knit: { name: '뜨개옷', flow: 0, itch: 0 },
  fur: { name: '털', flow: 0, itch: 0 },
} as const;
export type ZoneId = keyof typeof ZONES;
