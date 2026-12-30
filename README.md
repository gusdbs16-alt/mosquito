# 모기

모기가 되어 밤의 방을 날아다니며 피를 빨고 알을 낳는 1인칭 3D 웹 게임. 잠든 사람과 매니, 짭담이, 우유, 호빵이가 상대다.

**바로 하기: https://gusdbs16-alt.github.io/mosquito/** (컴퓨터의 Chrome 권장. 마우스와 키보드가 필요하다)

## 내 컴퓨터에서 실행

```
npm install
npm run dev
```

http://localhost:5197 을 연다. 주소 끝에 `?bot`을 붙이면 봇이 대신 플레이한다.

## 조작

| 키 | 하는 일 |
|---|---|
| 마우스 | 보는 방향 |
| W A S D | 날기, 앉아서는 걷기 |
| Space, C | 위로, 아래로 |
| Shift | 빠르게 (소리가 커짐) |
| 클릭 또는 E | 앉기, 누르고 있으면 빨기 |
| Q | 숨과 체온, 물기 느끼기 |
| V, M | 시점 바꾸기, 소리 끄기 |

피를 60 이상 모아 창가 화분 받침의 물에 앉으면 알을 낳는다. 오래 빨면 가려워서 손이나 앞발이 온다.

## 개발

규칙은 [AGENTS.md](AGENTS.md), 구조는 [ARCHITECTURE.md](ARCHITECTURE.md), 진행 상황은 [docs/progress.md](docs/progress.md).

```
npm run check       # 규칙 검사, 타입 검사, 단위 시험
npm run test:play   # 설치된 Chrome으로 하는 시험
```
