# 구조

```
src/core/      게임 규칙. 화면을 모른다
  config.ts    조절하는 숫자 전부
  vec.ts       벡터와 시드 난수
  sdf.ts       모양까지의 거리 (공, 타원체, 캡슐, 상자, 원기둥)
  maps/        맵 네 곳의 가구, 잠자리, 물, 걷는 길, 일어나는 일 (kit.ts에 형식과 도구)
  world.ts     지금 맵(MAP)의 충돌 질의와 바람
  traps.ts     거미줄, 개구리, 포충등
  body.ts      사람의 부딪히는 몸. 구운 거리장(field.bin)을 읽고 고개가 돌아간 만큼 되돌려 잰다. 뼈와 자리는 human.json
  hosts.ts     상대 목록, 무는 자리(zone), 때리는 팔다리(limb)
  bend.ts      사람의 팔다리가 움직이는 자세. 관절에서 휘고, 이불과 어깨가 끌려가는 정도도 정한다 (quat.ts는 회전 계산)
  pets.ts      매니, 짭담이, 우유, 호빵이의 뼈대와 자세, 털 길이, 부딪히는 몸
  stage.ts     맵 바꾸기(enter), 몸의 지금 자세(걷는 동물, 고개)와 몸에 붙은 점(pin)
  night.ts     밤에 일어나는 일 열 가지의 순서와 규칙
  welts.ts     물린 자국. 몸에 붙어 있고 떠난 뒤에도 붓는다. 규칙에는 영향을 주지 않는다
  flock.ts     다른 모기들. 암컷의 할 일(피, 물, 쉬기)과 맞거나 피하기, 수컷 무리와 짝짓기
  life.ts      밤과 밤 사이. 며칠이 지나고, 알이 자라고, 딸이 대를 잇는다
  sim.ts       한 걸음(step) 진행: 비행, 착지, 흡혈, 가려움, 때리기, 알 낳기
src/dev/bot.ts 자동 플레이. 시험과 ?bot 화면이 함께 쓴다
src/render/    three.js 화면. core의 상태를 읽기만 한다 (human.ts 사람의 메시와 살·머리카락·천·그늘, hosts.ts 사람과 동물을 모음, pets.ts 동물의 털과 옷, strands.ts 가까이서 보이는 털 한 올, room.ts 맵의 물건과 빛, places/ 맵마다의 꾸밈, mosquito.ts 모기 한 마리, flock.ts 다른 모기와 이름표, brood.ts 물 위의 알과 장구벌레, welts.ts 물린 자국의 셰이더, bend.ts 사람의 몸과 이불을 휘는 셰이더, weather.ts 비·차 불빛·연기)
src/audio/     WebAudio로 만드는 소리
src/ui/        HUD와 시작·끝 화면
src/main.ts    입력 → core → 화면 연결
tests/         단위 시험(*.test.ts)과 브라우저 시험(play.mjs)
scripts/human/ 사람을 만드는 Python. 결과는 src/assets/human/과 src/core/human.json
scripts/lint_harness.mjs  위 규칙을 어긴 곳을 찾는다
```

의존 방향은 `core ← dev ← render/audio/ui ← main` 한쪽이다.

core는 1/120초 고정 간격으로 진행한다. 화면이 알아야 할 순간(착지, 때리기, 끝)은 `sim.events`에 쌓이고 main이 매 프레임 비운다.

맵은 `Sim`마다 하나이고, `sim.step`이 시작될 때 `stage.ts`의 `enter`가 그 맵으로 바꾼다. 사람의 몸은 침실 침대의 좌표로 적혀 있고 맵의 `human`(자리와 90도 돌린 수)으로 옮긴다.

`Sim`은 하룻밤만 안다. 밤이 끝나면 main이 `life.ts`의 `rest`(다음 밤)나 `heir`(딸)로 다음 생애를 만들고 `nightOf`로 새 `Sim`을 연다. 생애는 밤이 끝날 때마다 localStorage에 저장한다.

물린 자국은 화면에서만 솟는다. 부딪히는 표면은 그대로이고, 부은 자리에 앉은 모기는 `render/welts.ts`의 `lift`만큼 높이 그린다. 사람의 자국은 누운 자세의 자리로 적혀 있고, 팔다리가 움직이면 살과 함께 휜다.

다른 모기는 멀수록 크게 그린다(`render/flock.ts`의 `grown`, `config.ts`의 `kinNear`, `kinGrow`). 6cm 안에서는 실제 크기이고, 수컷은 서로 겹치지 않게 `maleGrow`배까지만 키운다. 부딪히거나 맞는 판정은 늘 실제 크기로 한다. 어두운 곳에서는 밝게, 살이나 흰 털 위에서는 어둡게 그린다(`render/mosquito.ts`의 `far`).

사람이 움직일 때 다른 모형으로 바꾸지 않는다. 누워 있는 메시를 `core/bend.ts`의 자세로 휜다(셰이더도 같은 식). 뼈의 길이는 변하지 않고, 자세는 관절의 굽은 각끼리 섞는다. 때리는 동안의 팔다리는 부딪히지 않고, 그 위에 앉은 모기는 떨어진다(`shakes`). 이불은 `render/bend.ts`가 다리 위에 걸치고 팔 밑에서 누른다.

사람은 동물과 따로 만든다. `scripts/human/build.py`가 몸(body) → 옷(wear) → 이불(quilt) → 손 놓기(settle) → 굽기(bake) → 무늬(paint) 차례로 하고, 중간 결과는 `tmp/human/`에 남아 바뀐 단계부터 다시 할 수 있다. 보이는 메시와 부딪히는 거리장이 한 번에 나오므로 둘 중 하나만 고치지 않는다. 좌표는 누운 자리(LAID), 고개는 위를 본 자세다. 고개 돌리기는 `body.ts`의 `turned`와 `human.ts`의 `TURN`이 같은 식이다.

메시의 `ao`는 그늘이다. 첫 값은 모두 누워 있을 때, 둘째 값은 팔다리가 떠났을 때이고, 움직인 만큼 섞는다. main은 두 파일을 다 읽은 뒤에 게임을 만든다(시험은 `tests/setup.mjs`).

동물의 무는 자리는 `pets.ts`가 털 길이로 정한다. 털이 `C.snout`보다 짧은 곳에서만 피가 난다. 자리를 늘리려면 털을 짧게 한다.

털은 겹(shell)과 한 올(strand)로 그린다. 겹 사이가 보일 만큼 가까우면 겹은 사라지고 한 올씩 그린 털이 대신한다.

몸이 움직이므로 부딪힘과 화면은 모두 `stage.ts`의 같은 자세를 읽는다. 자세를 화면에서만 바꾸면 안 된다.

## 맵 추가 순서

1. `features.json`에 합격 기준을 적고, `tests/map-이름.test.ts`를 만들어 `mapTests('이름')`을 부른다.
2. `core/maps/이름.ts`에 `GameMap`을 적고 `kit.ts`의 `MapId`와 `index.ts`에 올린다. 몸이 닿을 만한 것은 모두 `solids`에 적는다.
   `swarm`(수컷이 모이는 빈 하늘)과 `nursery`(알이 살아남는 비율)도 적는다.
3. `render/places/이름.ts`에 부딪히지 않는 꾸밈과 작은 빛을 넣고 `room.ts`의 `DRESS`에 올린다. 빛의 수는 늘리지 않는다.
4. 바깥 소리는 `audio/sound.ts`, 새 위험은 `core/traps.ts`와 `ui/hud.ts`에 넣는다.
5. `play.mjs`의 `maps`와 `fps`에 더해 그림을 직접 보고, 봇이 이기는지 시험한다.

## 밤의 일 추가 순서

1. `features.json`에 합격 기준을, `tests/night.test.ts`에 규칙이 바뀌는 시험을 적는다.
2. `core/night.ts`에 이름과 길이(`DURATION`), 규칙을 넣고 일어날 맵의 `events`에 올린다. 숫자는 `config.ts`에 둔다.
3. 화면은 `render/weather.ts`나 `render/room.ts`, 소리는 `audio/sound.ts`, 문구는 `ui/hud.ts`에 넣는다.
4. `play.mjs`의 `night`에 그림을 추가해 직접 보고, 봇이 여전히 이기는지 시험한다.

## 동물 추가 순서

1. `features.json`에 합격 기준을 적는다.
2. `config.ts`의 `HostId`와 성격 숫자(TEMPER)를 넣는다.
3. 고양이나 개라면 `core/pets.ts`의 `PETS`에 자세를, 맵마다 `pets`와 `walks`에 자리와 길을, `render/pets.ts`의 `COATS`에 무늬를 넣고 `core/hosts.ts`의 `HOSTS`에 이름을 올린다. 다른 몸이면 사람처럼 `hosts.ts`에 group, zone, limb를 적는다.
4. 봇이 그 동물의 피를 빨 수 있는지 시험하고, `node tests/play.mjs cast`로 보이는 몸과 부딪히는 몸이 같은지 확인한다.
