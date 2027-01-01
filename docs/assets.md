# 외부 자료

| 자료 | 출처 | 라이선스 |
|---|---|---|
| IBM Plex Sans KR | npm `@fontsource/ibm-plex-sans-kr` | OFL-1.1 |
| three.js | npm `three` | MIT |
| 사람의 몸, 뼈대, 표정 (`src/assets/human/mesh.bin`, `field.bin`, `src/core/human.json`) | [MakeHuman](https://github.com/makehumancommunity/makehuman)의 `base.obj`, `targets`, `rigs`를 눕히고 구움 | CC0 1.0 (자료만. AGPL인 프로그램 코드는 쓰지 않음) |
| 사람의 살 무늬, 머리카락, 눈썹, 속눈썹, 눈, 티셔츠와 반바지의 본 (`src/assets/human/*.webp`, `mesh.bin`) | [MakeHuman system assets](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html): `young_asian_male`, `short01`, `eyebrow009`, `eyelashes01`, `high-poly`, `male_casualsuit06` | CC0 1.0 |
| 매니, 짭담이, 우유, 호빵이의 모양과 무늬 코드 | 사용자의 94.Many_the_cat, `dune/src/cat.ts`에서 옮김 | 사용자 소유 |

사람을 뺀 모델, 무늬, 소리는 모두 코드로 만든다. 사람을 다시 구울 때는 MakeHuman 저장소를 `tmp/mh/src`에, 자료 묶음을 `tmp/mh/sys`에 푼다(git에 넣지 않는다). 새로 넣는 자료는 이 표에 먼저 적는다.
