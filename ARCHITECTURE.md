# 구조

```
src/core/      게임 규칙. 화면을 모른다
  config.ts    조절하는 숫자 전부
  vec.ts       벡터와 시드 난수
  sdf.ts       모양까지의 거리 (공, 타원체, 캡슐, 상자, 원기둥)
  world.ts     방의 가구, 물그릇, 선풍기 바람, 충돌 질의
  hosts.ts     사람의 몸, 상대 목록, 무는 자리(zone), 때리는 팔다리(limb)
  pets.ts      매니, 짭담이, 우유, 호빵이의 뼈대와 자세, 털 길이, 부딪히는 몸
  sim.ts       한 걸음(step) 진행: 비행, 착지, 흡혈, 가려움, 때리기, 알 낳기
src/dev/bot.ts 자동 플레이. 시험과 ?bot 화면이 함께 쓴다
src/render/    three.js 화면. core의 상태를 읽기만 한다 (hosts.ts 사람, pets.ts 동물의 털과 옷)
src/audio/     WebAudio로 만드는 소리
src/ui/        HUD와 시작·끝 화면
src/main.ts    입력 → core → 화면 연결
tests/         단위 시험(*.test.ts)과 브라우저 시험(play.mjs)
scripts/lint_harness.mjs  위 규칙을 어긴 곳을 찾는다
```

의존 방향은 `core ← dev ← render/audio/ui ← main` 한쪽이다.

core는 1/120초 고정 간격으로 진행한다. 화면이 알아야 할 순간(착지, 때리기, 끝)은 `sim.events`에 쌓이고 main이 매 프레임 비운다.

## 동물 추가 순서

1. `features.json`에 합격 기준을 적는다.
2. `config.ts`의 `HostId`와 성격 숫자(TEMPER)를 넣는다.
3. 고양이나 개라면 `core/pets.ts`의 `PETS`에 자리와 자세를, `render/pets.ts`의 `COATS`에 무늬를 넣고 `core/hosts.ts`의 `HOSTS`에 이름을 올린다. 다른 몸이면 사람처럼 `hosts.ts`에 group, zone, limb를 적는다.
4. 봇이 그 동물의 피를 빨 수 있는지 시험하고, `node tests/play.mjs cast`로 보이는 몸과 부딪히는 몸이 같은지 확인한다.
