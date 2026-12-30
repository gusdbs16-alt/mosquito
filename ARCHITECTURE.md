# 구조

```
src/core/      게임 규칙. 화면을 모른다
  config.ts    조절하는 숫자 전부
  vec.ts       벡터와 시드 난수
  sdf.ts       모양까지의 거리 (공, 타원체, 캡슐, 상자, 원기둥)
  world.ts     방의 가구, 물그릇, 선풍기 바람, 충돌 질의
  hosts.ts     사람의 몸, 상대 목록, 무는 자리(zone), 때리는 팔다리(limb)
  pets.ts      매니, 짭담이, 우유, 호빵이의 뼈대와 자세, 털 길이, 부딪히는 몸
  stage.ts     몸의 지금 자세(걷는 동물, 고개)와 몸에 붙은 점(pin)
  night.ts     밤에 일어나는 일 아홉 가지의 순서와 규칙
  sim.ts       한 걸음(step) 진행: 비행, 착지, 흡혈, 가려움, 때리기, 알 낳기
src/dev/bot.ts 자동 플레이. 시험과 ?bot 화면이 함께 쓴다
src/render/    three.js 화면. core의 상태를 읽기만 한다 (hosts.ts 사람, pets.ts 동물의 털과 옷, weather.ts 비·차 불빛·연기)
src/audio/     WebAudio로 만드는 소리
src/ui/        HUD와 시작·끝 화면
src/main.ts    입력 → core → 화면 연결
tests/         단위 시험(*.test.ts)과 브라우저 시험(play.mjs)
scripts/lint_harness.mjs  위 규칙을 어긴 곳을 찾는다
```

의존 방향은 `core ← dev ← render/audio/ui ← main` 한쪽이다.

core는 1/120초 고정 간격으로 진행한다. 화면이 알아야 할 순간(착지, 때리기, 끝)은 `sim.events`에 쌓이고 main이 매 프레임 비운다.

몸이 움직이므로 부딪힘과 화면은 모두 `stage.ts`의 같은 자세를 읽는다. 자세를 화면에서만 바꾸면 안 된다.

## 밤의 일 추가 순서

1. `features.json`에 합격 기준을, `tests/night.test.ts`에 규칙이 바뀌는 시험을 적는다.
2. `core/night.ts`에 이름과 길이(`DURATION`), 규칙을 넣고 숫자는 `config.ts`에 둔다.
3. 화면은 `render/weather.ts`나 `render/room.ts`, 소리는 `audio/sound.ts`, 문구는 `ui/hud.ts`에 넣는다.
4. `play.mjs`의 `night`에 그림을 추가해 직접 보고, 봇이 여전히 이기는지 시험한다.

## 동물 추가 순서

1. `features.json`에 합격 기준을 적는다.
2. `config.ts`의 `HostId`와 성격 숫자(TEMPER)를 넣는다.
3. 고양이나 개라면 `core/pets.ts`의 `PETS`에 자리와 자세를, `render/pets.ts`의 `COATS`에 무늬를 넣고 `core/hosts.ts`의 `HOSTS`에 이름을 올린다. 다른 몸이면 사람처럼 `hosts.ts`에 group, zone, limb를 적는다.
4. 봇이 그 동물의 피를 빨 수 있는지 시험하고, `node tests/play.mjs cast`로 보이는 몸과 부딪히는 몸이 같은지 확인한다.
