# 모기

새벽 두 시, 찢어진 방충망으로 모기 한 마리가 들어왔습니다. 그 모기가 당신입니다.
해가 뜨기 전에 잠든 방에서 피를 모아 물가에 알을 낳는 1인칭 3D 웹 게임입니다.

**[바로 하기](https://gusdbs16-alt.github.io/mosquito/)** · 설치 없이 열립니다. 컴퓨터의 Chrome을 권하고, 마우스와 키보드가 필요합니다. 휴대폰에서는 할 수 없습니다.

![팔뚝에 앉아 배가 빨개지도록 피를 빤 모기](docs/images/bite.jpg)

## 하는 법

1. **찾기**: Q를 누르면 숨과 체온이 보입니다.
2. **앉기**: 맨살 가까이에서 클릭합니다. 털, 옷, 이불 위에서는 피를 빨 수 없습니다.
3. **빨기**: 누르고 있으면 피가 찹니다. 오래 빨수록 가려워지니 끊어서 빱니다.
4. **피하기**: 화면 가장자리가 빨개지면 손이나 앞발이 오는 중입니다. Space로 바로 날아오릅니다.
5. **알 낳기**: 피를 60 넘게 모아 창가 책상의 화분 받침 물에 앉습니다.

한 판은 길어야 5분입니다. 피가 찰수록 몸이 무거워져 느려집니다. 여러 상대를 물수록 알을 많이 낳습니다.

| 키 | 하는 일 |
|---|---|
| 마우스 | 보는 방향 |
| W A S D | 날기, 앉아서는 걷기 |
| Space, C | 위로, 아래로 |
| Shift | 빠르게 (소리가 커짐) |
| 클릭 또는 E | 앉기, 누르고 있으면 빨기 |
| Q | 숨과 체온, 물기 느끼기 |
| V | 1인칭, 3인칭 바꾸기 |
| M | 소리 끄기 |
| Esc | 멈추기 |

| 숨과 체온 보기 | 손이 올 때 |
|---|---|
| ![보라색 어둠 속에서 사람과 고양이의 체온이 밝게 보이는 화면](docs/images/sense.jpg) | ![붉은 테두리와 함께 손이 올라온 화면](docs/images/slap.jpg) |

## 방 안의 상대

| 매니 | 짭담이 | 우유와 호빵이 |
|---|---|---|
| ![의자 위에서 자는 매니](docs/images/many.jpg) | ![방석에 드러누워 자는 짭담이](docs/images/jjabdam.jpg) | ![러그 위에서 자는 우유와 호빵이](docs/images/milk-hoppang.jpg) |
| 잠귀가 밝고 앞발이 빠릅니다 | 배를 내놓고 깊이 잡니다 | 우유는 뜨개옷을 입었고, 호빵이는 등 털이 짧습니다 |

침대에서는 사람이 이불을 덮고 잡니다. 사람에게서는 피를 60, 동물에게서는 35까지 얻을 수 있습니다.

## 내 컴퓨터에서 실행

[Node.js](https://nodejs.org)가 필요합니다.

```sh
git clone https://github.com/gusdbs16-alt/mosquito.git
cd mosquito
npm install
npm run dev
```

http://localhost:5197 을 엽니다. 주소 끝에 `?bot`을 붙이면 봇이 대신 플레이합니다.

## 개발

TypeScript와 [three.js](https://threejs.org)로 만들었습니다. 모델, 무늬, 소리는 외부 파일 없이 모두 코드로 만듭니다.

```sh
npm run check       # 규칙 검사, 타입 검사, 단위 시험
npm run test:play   # 설치된 Chrome으로 실제 게임을 돌려 보는 시험
```

main에 올리면 `check`를 통과한 것만 웹사이트에 배포됩니다.

- [AGENTS.md](AGENTS.md): 작업 규칙
- [ARCHITECTURE.md](ARCHITECTURE.md): 코드 구조와 동물 추가하는 법
- [docs/progress.md](docs/progress.md): 진행 기록과 남은 문제
- [docs/assets.md](docs/assets.md): 글꼴과 라이브러리의 출처와 라이선스
