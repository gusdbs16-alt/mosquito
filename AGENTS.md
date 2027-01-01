# AGENTS.md — 97.Mosquito

모기가 되어 밤의 침실, 거실, 마당, 캠핑장을 날아다니며 피를 빨고 알을 낳는 1인칭 3D 웹 게임. 전체 계획은 `docs/plans/20261230_PLAN.md`, 폴더 구조는 `ARCHITECTURE.md`.

## 작업 순서

1. `docs/progress.md`의 맨 위 항목과 `docs/features.json`을 읽는다.
2. `npm run check`로 지금 상태가 정상인지 먼저 확인한다. 깨져 있으면 새 기능보다 그것부터 고친다.
3. `features.json`에서 `passes: false`인 기능을 **하나만** 고른다. 새 기능은 합격 기준(`accept`)과 검사(`verify`)를 먼저 적고 코드를 쓴다.
4. `npm run check`와 `npm run test:play`를 통과시키고, `tmp/play/`의 화면 그림을 **직접 열어 본다**.
5. 통과한 기능만 `passes: true`로 바꾸고 `docs/progress.md` 맨 위에 한 일, 확인한 것, 남은 문제를 적는다.

## 절대 규칙

- **검사를 통과시키려고 합격 기준을 바꾸지 않는다.** 기준이 잘못됐으면 이유를 progress.md에 적고 사용자에게 알린다.
- `src/core`는 three.js, DOM, `Math.random`, 현재 시각을 쓰지 않는다. 같은 시드와 입력이면 결과가 같아야 한다.
- 조절하는 숫자(속도, 가려움, 피의 양)는 `src/core/config.ts`에만 둔다. 고치면 봇이 끝까지 깨는 시험을 다시 돌린다.
- 부딪히는 모양과 보이는 모양은 같은 데이터(`src/core/maps/`, `hosts.ts`, `pets.ts`)에서 만든다. 화면에만 있는 물체에는 부딪힐 수 없다는 것을 기억한다.
- 단위는 cm와 초. y가 위쪽.
- 화면 문구는 한국어. 이모지를 쓰지 않는다.

## 공통 규칙

- 쓰기는 이 폴더 안에서만 한다. 다른 프로젝트 폴더는 읽기만 한다.
- 커밋, push, 공개는 사용자가 요청할 때만 한다.
- 외부 모델·소리·그림을 넣을 때는 라이선스와 출처를 `docs/assets.md`에 적는다. 사람만 MakeHuman(CC0) 자료이고 나머지는 코드로 만든다.
- 실제로 돌려 확인한 것과 추정한 것을 구분해 보고한다.

## 명령

| 명령 | 하는 일 |
|---|---|
| `npm run dev` | 개발 서버 (http://localhost:5197). `?bot`은 봇이 대신 플레이, `?calm`은 밤의 일 없이, `?map=bedroom\|living\|yard\|camp` |
| `npm run check` | 하네스 검사 + 타입 검사 + 단위 시험 |
| `node tests/play.mjs scenes` | 브라우저 시험의 일부만. `scenes`, `cast`(캐릭터), `bot`, `night`(밤의 일), `maps`(맵과 위험), `life`(생애와 다른 모기), `bites`(동물의 무는 자리), `welts`(물린 자국), `move`(사람의 움직임)는 셋까지 동시에 돌려도 되고 `fps`는 혼자 돌린다 |
| `conda run -n cli python scripts/sheet.py [첫 숫자]` | 그림을 네 장씩 묶어 한눈에 보기 |
| `/opt/homebrew/Caskroom/miniforge/base/envs/cli/bin/python scripts/human/build.py [단계] [끝 단계]` | 사람을 다시 만든다 (`body`, `wear`, `quilt`, `settle`, `bake`, `paint`. 모두 1분 반쯤). 먼저 `docs/assets.md`의 자료를 `tmp/mh/`에 받는다 |
| `npm run test:play` | 빌드한 게임을 설치된 Chrome으로 열어 키 입력과 봇 완주를 시험하고 그림을 `tmp/play/`에 저장 |
| `git push` (main) | GitHub Actions가 `check`를 통과한 판만 https://gusdbs16-alt.github.io/mosquito/ 에 배포 |
