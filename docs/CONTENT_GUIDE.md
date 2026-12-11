# 콘텐츠 더하기

연장·재주·패·닭·우두머리를 비롯해 게임에 들어가는 것을 더하는 법. 규격은 `src/sim/types.ts` 가 정하고, 이 문서는 그 규격을 쓰는 법과 엔진이 실제로 하는 일을 적는다.

이 문서의 코드는 전부 돈다. `tests/content/guide.test.ts` 가 두 가지를 본다.
- `src/content/…` 라고 이름이 붙은 코드는 `tests/content/_guide/…` 의 예시 파일과 글자 하나까지 같다. 예시 파일은 id 앞에 `guide-` 를 붙여 시험에서만 등록한다(게임에는 없다). 이 문서에는 `guide-` 를 뗀 모습으로 싣는다.
- 이름이 붙지 않은 코드는 그 시험 파일에서 그대로 옮긴 것이다. 예시마다 엔진 위에서 실제로 돌려 본다.

예시를 고치면 이 문서도 같이 고친다. 어긋나면 시험이 어느 줄인지 알려 준다. 시험 전용 정의를 따로 두고 돌리는 법은 2.1 에 있다.

## 1. 5분 길

1. `src/content/<종류>/<id>.ts` 파일을 하나 만든다.
2. 그 안에서 `defineXxx({ … })` 를 불러 `export default` 한다.
3. 세 명령이 다 통과하면 끝이다.

```sh
npm run typecheck
npm test
npm run build
```

목록 파일은 없다. `src/content/index.ts` 가 폴더 아래 `.ts` 를 전부 읽는다. 이름이 `_` 로 시작하는 파일과 폴더(`enemies/_flock.ts`, `_lib/` 같은 도우미)는 읽지 않으니, 쓰는 쪽에서 직접 `import` 한다. 도우미 목록은 3.19. 폴더 이름은 등록과 상관없지만 아래 약속을 따른다.

| 종류 | 폴더 | 부르는 것 | 이 문서 |
|---|---|---|---|
| 탄 | `projectiles/` (`p-이름.ts` · `eb-이름.ts`) | `defineProjectile` | 3.1 |
| 연장 | `weapons/` | `defineWeapon` | 3.2 |
| 재주 | `skills/` | `defineSkill` | 3.3 |
| 패 | `cards/` | `defineCard` | 3.5 |
| 족보 | `sets/` | `defineSet` | 3.6 |
| 밤손님 | `characters/` | `defineCharacter` | 3.7 |
| 아군 | `allies/` | `defineAlly` | 3.8 |
| 닭 | `enemies/` | `defineEnemy` | 3.9 |
| 수식어 | `affixes/` | `defineAffix` | 3.10 |
| 우두머리 | `bosses/` | `defineBoss` | 3.11 |
| 소품 | `props/` | `defineProp` | 3.12 |
| 경 | `biomes/` | `defineBiome` | 3.13 |
| 사건 | `events/` | `defineEvent` | 3.14 |
| 이야기 · 도감 | `story/` · `lore/` | `defineStory` · `defineLore` | 3.15 |
| 변덕 | `mutators/` | `defineMutator` | 3.16 |
| 살림 | `upgrades/` | `defineMetaUpgrade` | 3.17 |
| 업적 | `achievements/` | `defineAchievement` | 3.18 |

지킬 것 넷.
- `src/content` 는 `Math.random` · `Date.now` · `performance.now` 를 쓰지 않는다. 난수는 `ctx.rng`, 시간은 `ctx.time`.
- 엔티티를 직접 고치지 않는다. `PlayerCtx` · `EnemyCtx` · `BossCtx` 의 메서드를 부른다(함께하기의 권한 처리가 거기 있다). 아군의 위치와 `data`, 닭의 `data`(콘텐츠가 쓰라고 둔 숫자 칸)는 예외다.
- 수치는 스탯 적용 전, 초경 기준의 기본값으로 적는다. 경·깊이·인원 배율은 엔진이 곱한다(4장).
- 모듈 맨 위에서 `Weapons.get(…)` 같은 등록소 읽기를 하지 않는다. 다른 파일이 아직 등록되지 않았을 수 있다. 함수 안에서 읽는다.

## 2. 검사가 보는 것

`tests/content/rules.test.ts` 가 등록된 콘텐츠 전부를 훑는다. 검사 본체는 `src/content/_lib/gate.ts` 의 `checkContent` 이고, `rules.test.ts` 는 그것을 `src/content` 전부에 돌려 절(탄 · 연장 · 재주 · 패 · 족보 · 아군 · 밤손님 · 닭 · 수식어 · 우두머리 · 소품 · 경 · 사건 · 이야기 · 굴 · 도안 · 소스)마다 시험 하나씩 낸다. 그림 · 소리 · 연출 · 글꼴처럼 콘텐츠가 import 할 수 없는 이름은 `tests/content/_gate.ts` 의 `gateEnv()` 가 모아 넘긴다. 틀린 것을 한꺼번에 모아 보여 주고, 한 줄에 하나씩 `[종류 id] 무엇이 어떻게 틀렸는가` 꼴로 적는다. 함수 안의 글과 id 는 소스 글자를 직접 읽어 `[파일:줄] …` 로 적는다.

```text
[수식어 bad] name 가 9자다 (최대 5자): "너무 긴 이름이다"
[수식어 bad] desc: 쓰지 않는 말 "버프": "스킬 버프"
[weapons/foo.ts:12] proj 가 가리키는 탄 "p.nope" 이(가) 없다
```

**id** 는 `/^[a-z][a-zA-Z0-9_.-]*$/` 를 따른다. 어기면 등록할 때 바로 던진다. 같은 id 를 두 번 정의하면 시험에서는 던지고, 게임에서는 뒤의 것이 앞의 것을 덮는다. 없는 id 를 `Registry.get` 하면 `[weapon] 그런 것은 없다: id` 로 던진다.

**글 길이** (글자는 코드 포인트로 센다. 앞뒤 빈칸과 글 안의 줄바꿈 · 탭도 잡는다. 여러 줄은 줄마다 따로 적는다)

| 무엇 | 최대 |
|---|---|
| `name` · 각성 이름 | 10자 |
| `desc` · 단계 줄 · 각성 `desc` · `detail` 한 줄 | 34자 (`detail` 은 3줄까지) |
| 밤손님 `epithet` · `blurb` | 14자 · 34자 2줄 |
| 수식어 `name` | 5자 |
| 우두머리 `title` · `intro` · `outro` | 16자 · 24자 2줄 · 34자 |
| 경 `place` | 16자 |
| 사건 `title` · `body` · `label` · `hint` · `after` | 16자 · 40자 3줄 · 16자 · 20자 · 40자 |
| 이야기 `lines` · 도감 `title` · `lines` · 닭 · 우두머리의 `lore` | 40자 5줄 · 16자 · 40자 5줄 · 40자 3줄 |

**쓰지 않는 말**: 버프 · 디버프 · 스택 · 쿨타임 · 쿨다운 · HP · 강력한 · 압도적 · 궁극 · 전설의 · 당신 · 놀라운 · 진정한 · 경험하세요 · 지금 바로 · 스킬 · 아이템 · 시너지 · 경험치 · 엘리트 · 뮤테이터 · 스테이지 · 크리티컬 · 포션 · 캐릭터 · 레벨 · 골드 · 코인 · 호스트 · 클라이언트 · 게임 오버. 이모지, 줄표(—), 말줄임표(… · ...)도 안 된다. 느낌표는 정의 하나에 한 번까지. 용어와 말투는 `docs/DESIGN.md` 3·4장을 따른다.

**꼴**
- 연장 · 재주: `levels` 는 2~5단계 설명 4줄. `awaken.requires` 는 있는 패이고, 고르기에 나오지 않는 패(`special`)는 열쇠가 될 수 없다. 패 하나는 연장 하나와 재주 하나까지만 열쇠가 된다(연장 둘이 같은 패를 쓰면 둘 다 적힌다). 연장은 `rate > 0` 이고, `rateAt` 이 있으면 `rateAt(1, false) === rate`. `mode: 'charge'` 면 `chargeTime`(`chargeTimeAt` 이 있으면 단계 · 각성마다 0 보다 크고 `chargeTimeAt(1, false) === chargeTime`). 연장의 `held` 는 `src/render/rigs/weapons/` 에 있는 이름, `sound` 를 적었으면 등록된 소리. 재주는 `cooldown > 0` 이면 `cast`, `0` 이면 `update`.
- 밤손님 `rig` 은 `rigs/creatures/`, 아군 `rig` 은 `rigs/allies/`, 소품 `rig` 은 `rigs/props/` 에 있는 이름. 밤손님 `titles` 를 적으면 칭호 3줄(14자).
- 패는 `mods` 나 `hooks` 가 있어야 한다. 족보의 `need.cards` 는 2장 이상, `need.count` 는 2 이상의 정수.
- `unlock` 은 있는 업적이어야 한다(업적이 하나라도 등록된 뒤부터 본다).
- 닭: 공격마다 `windup >= 0.35`, `range` 는 `[최소, 최대]`, 가리킨 탄·닭이 있어야 하고, `mass > 0`.
- 우두머리: `until` 은 단계마다 줄고 [0, 1) 안, 마지막은 0. 한 단계 안의 무늬 id 는 겹치지 않는다. 어느 거리(0~1000)에 서 있어도 쓸 무늬가 하나는 있다. `rest` 는 `[최소, 최대]`. `bar.seal` 은 한글 한 음절(가~힣)이고 표제 글꼴(`public/fonts/manifest.json`)에 든 글자다. 한자는 글꼴에 없다. `overlay` 를 적었으면 `rigs/bosses/` 에 있는 이름.
- 소품: `burst` 와 `onBreak` 는 부서지는 소품(`hp`)에만 둔다. `burst` 의 반지름은 0 보다 크다.
- 경: 가리킨 소품·닭·우두머리가 있어야 하고, 첫 길목(nodes 0)에 졸개로 나올 닭이 있고, `elites` 는 tier `elite`, `bosses` 는 비지 않고, 싸움터는 600 이상, `jangdan` 은 0~4. `spawns[].rank` 는 `'heir'` 만.
- 사건: 싸움 결과의 `enemy` 는 있는 닭, 내기의 `winAfter` · `loseAfter` 는 40자, `choices[].needs` 는 `'card'` 만.
- 이야기 `when` 은 `intro` · `act:N` · `dawn:N` · `win:N` · `boss:<id>` · `char:<id>`. 도감 · 업적의 조건은 `{ counter, gte > 0 }` 이고, `counter` 는 누가 적는 이름이어야 한다: 6장 표의 이름(`gate.ts` 의 `COUNTERS`), 앞붙이 갈래(`kill:` · `boss:` · `char:` · `win:` · `set:` · `weapon:` · `lore:` · `lostTo:` · `max:mastery:`) 뒤에 있는 id, 또는 콘텐츠 소스가 `ctx.count('…')` 로 올리는 이름. 아직 들어오지 않은 콘텐츠를 가리키면 그것이 들어올 때까지 실패한다.
- 변덕 `depth` 는 1~20, `whim` 은 `bounty` 가 있어야 한다. `apply` 가 쓰는 `flags.<이름>` 은 `RUN_FLAGS` 에 있는 이름(검사가 `apply` 를 실제로 돌려 쓰는 이름을 모은다. `mods.flags` 를 통째로 바꿔 끼워도 남은 이름을 다 본다). 살림은 `mods` 나 `perk`, 그리고 `cost(n) > 0`. `perk` 는 `PERKS` 의 이름 또는 `이름:<양의 정수>`.
- 도안(`icon.motif`)은 그려 둔 이름이어야 한다. 없는 이름은 물음표로 그려진다.
- 소스 글자: 함수 안의 `ko:` 글(쓰지 않는 말, 줄바꿈, 길이: `ctx.bark` · `ctx.say` 의 대사는 34자, 그 밖은 40자), `proj:` · `enemy:` · `.spawn('…')` · `.summon('…')` · `affixes: [...]` 가 가리키는 id, `ctx.fx('sfx', x, y, { str: '…' })` 의 소리 이름, `ctx.fx('<kind>', …)` 의 연출 이름(`CORE_FX` 나 `src/render/fx` 에 등록된 것), 그리고 `Math.random` · `Date.now`. id · 소리 이름을 같은 파일의 `const SHOT = 'p.x'` 에 담아 이름으로 넘겨도 풀어서 본다. 탄 id 꼴(`p.…` · `eb.…` · `cp.…`)의 글자는 배열이나 표 안에 있어도 있는 탄이어야 한다.
- import: 콘텐츠 파일은 상대 경로 · `@/content/…` · `@/sim/registry` · `@/sim/types` · `@/core/…` · `@/render/palette` 와 `import type` 의 `@/render/look` 만 부른다. 화면 · 소리 · 저장 쪽과 엔진 속(`@/sim/internal` · `@/sim/damage` 같은 것)은 부르지 않는다. 엔진에는 ctx 로만 닿는다.

리그(`rig` · `held` · `overlay`)는 그 폴더(5장)에 파일이 있어야 지난다. 그림이 늦게 붙는 콘텐츠는 그림과 함께 들어온다.

### 2.1 시험 전용 콘텐츠

게임에 넣지 않을 정의(예시, 시험 과녁)는 `tests/content/_<이름>/<종류>/<id>.ts` 에 두고 id 앞에 `<이름>-` 을 붙인다. 그 폴더는 시험 파일이 직접 등록한다. 이 문서의 예시가 그렇게 돈다.

```ts
// 예시를 전부 등록한다 (파일을 두면 실리는 src/content 와 같은 방식)
import.meta.glob('./_guide/**/*.ts', { eager: true });
```

- `import '@/content'` 를 함께 두지 않으면 그 폴더의 것만 등록된다. 그러면 `makeTestWorld` 의 기본 밤손님(`jokjebi`)과 기본 무대(`chogyeong`)도 없으니, 밤손님 하나와 경 하나를 같이 만들어 `charId` · `spec.biomeId` 로 넘긴다(3장의 `guideWorld`).
- 한 시험 파일에 게임 콘텐츠와 함께 싣으면, 판이 경 · 수식어 · 사건을 고를 때 시험용 것도 후보가 된다(셋 다 등록된 것 전부에서 고른다). 판(`Run`)을 돌리는 시험은 시험 전용 폴더만 싣는다.
- 검사(`rules.test.ts`)는 `src/content` 를 싣고 그것만 본다. 시험 전용 폴더를 검사하려면 그 시험 파일에서 `checkContent(볼 것, 바깥 이름, 가리킬 수 있는 것)` 를 직접 부른다. 셋째 인자를 빼면 등록된 것 전부와 볼 것을 가리킬 수 있는 것으로 친다. 소스 검사는 `sources` 로 넘긴 글만 읽는다. `tests/content/gate.test.ts` 가 이 문서의 예시(`_guide` · `_follow`)를 그렇게 검사한다.

```text
import.meta.glob('./_<이름>/**/*.ts', { eager: true });
const SOURCES = import.meta.glob('./_<이름>/**/*.ts', { query: '?raw', import: 'default', eager: true });
const report = checkContent(registeredContent(), gateEnv({ sources: SOURCES }));
expect(allProblems(report)).toEqual([]);
```

- `checkContent` 는 `src/content/_lib/gate.ts`, `gateEnv` 는 `tests/content/_gate.ts` 에 있다. 시험 콘텐츠가 아직 그리지 않은 리그 이름을 쓰면 `gateEnv({ rigs: {} })` 로 리그 검사만 끈다(빠진 폴더는 보지 않는다). 특전 · 깃발 · 카운터를 시험용으로 더 받으려면 `perks` · `flags` · `counters` 를 넘긴다. 시험 예시가 각성 열쇠 패 하나를 일부러 연장 여럿에 쓰면 `sharedKeys: true` 로 그 검사만 끈다(이 문서의 각궁 · 돌팔매).

## 3. 종류별

시험은 `@/sim/testkit` 하나로 쓴다.

| 손잡이 | 하는 일 |
|---|---|
| `makeTestWorld(opts)` | 작은 싸움 하나를 세운다. 밤손님은 (0, 0) 둘레. `{ world, player, log }` 를 돌려준다. `log` 는 낟알 · 엽전 · 처치 · 통계 카운터 · 목표를 모은 장부다. `opts`: `charId` · `weaponId` · `players`(인원) · `seed` · `spec`(싸움 주문서: `biomeId` · `objective` · `kind` · `bossId` · `hpMul` …) · `idle`(`false` 면 닭이 저절로 나오고 목표가 돈다) · `props`(`true` 면 소품을 남긴다) |
| `spawnTestEnemy(world, id, x, y, opts)` | 닭 하나를 등장 연출 없이 세운다. `opts` 는 `hpMul` · `affixes` · `elite` · `spawnT` · `flockId` |
| `spawnTestFlock(world, members, x, y)` | 무리 하나를 세운다. 첫 항목이 대장이다. 혼자 선 닭은 대장이 되지 않으니 대장닭 · `onUsurp` 시험은 이것으로 한다 |
| `holdStill(e)` | 닭을 과녁으로 세워 둔다(걷지도 치지도 않는다) |
| `placeTestProp(world, id, x, y)` | 소품 하나를 그 자리에 세우고 돌려준다(부서지는 것이면 `world.breakables` 에도 센다). `makeTestWorld` 는 `props` 를 주지 않으면 소품을 걷으니, 소품 시험은 이것으로 필요한 것만 세운다. 겹침은 따지지 않는다 |
| `runTicks(world, n, input, until)` | n 틱(1초 = 60틱) 돌린다. `input` 은 `{ fire, aim, skill, dash, mx, my }` 가운데 필요한 것. `until` 이 참이면 멈추고, 돌린 틱 수를 돌려준다 |
| `playerCtx(player)` · `enemyCtx(world)` | 밤손님의 손잡이(출처는 들고 있는 연장) · 닭 쪽 손잡이 |
| `killAll(world, slot)` | 겨눌 수 있는 닭을 다 쓰러뜨린다(그 밤손님이 잡은 것으로 친다) |
| `countFx(world, kind)` | 그 연출이 몇 번 났는가 |
| `chargeShot(world, player, 초, aim)` | 모아 쏘는 연장으로 한 발 쏜다(3.2) |
| `openEventNode(run)` | 판의 다음 길목을 사건으로 바꿔 들어간다(3.14) |
| `openEvent(run, id)` | 판의 다음 길목을 그 사건으로 연다. 지금 경에 나올 수 없는 사건이면 던진다 |
| `giveCard` · `giveSkill` · `upgradeWeapon` · `upgradeSkill` · `awakenWeapon` · `awakenSkill` · `swapWeapon` · `removeCard` · `removeSkill` | 구성을 바꾼다(`@/sim` 의 것을 다시 내보냈다) |

엔진에는 시작 지연이 있다. 길목에 들어선 뒤 연장은 0.25초, 재주는 0.7초 + 칸마다 0.35초 뒤에 처음 나간다. 한 틱만 돌려서는 아무것도 보이지 않으니 `until` 로 기다린다.

이 문서의 시험이 가져오는 것은 이것이 전부다. 등록소(`Characters.get(…)` 같은 것)는 `@/sim/registry` 에서 가져온다.

```ts
import { describe, expect, it } from 'vitest';
import { Rng } from '@/core/rng';
import { enemyEvery } from '@/content/_lib/clock';
import { freshSave } from '@/meta/defaults';
import { settle } from '@/meta/progress';
import { upgradeMods, upgradePerks } from '@/meta/upgrades';
import { composeFlock } from '@/sim/director';
import { buildRunMods, isOpen, rollOutcomes, Run, storyDue } from '@/sim/run';
import {
  chargeShot,
  countFx,
  enemyCtx,
  giveCard,
  giveSkill,
  holdStill,
  makeTestWorld,
  openEventNode,
  playerCtx,
  runTicks,
  spawnTestEnemy,
  upgradeWeapon,
} from '@/sim/testkit';
import type { TestWorldOpts } from '@/sim/testkit';
import type { RunConfig } from '@/sim/types';
```

게임 콘텐츠와 함께 시험하려면 파일 맨 위에 `import '@/content'` 를 두고 `makeTestWorld()` 를 그대로 부른다(기본 밤손님 `jokjebi`, 기본 무대 `chogyeong`, 닭은 저절로 나오지 않고 소품은 걷힌다). 이 문서의 시험은 예시만 등록한 세상에서 돌아서(2.1), 예시 밤손님과 무대를 넣은 도우미를 쓴다.

```ts
/** 시험 세상: 예시 밤손님이 예시 무대에 선다 */
function guideWorld(over: TestWorldOpts = {}): ReturnType<typeof makeTestWorld> {
  return makeTestWorld({ charId: 'gosumdochi', ...over, spec: { biomeId: 'jangteo', ...over.spec } });
}
```

### 3.1 탄

탄은 따로 정의하고 연장·재주·닭이 id 로 가리킨다. 밤손님의 탄은 `p.<이름>`, 닭의 탄은 `eb.<이름>`.

`src/content/projectiles/p-dol.ts`

```ts
import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 돌팔매의 돌. 곧게 날아간다. 밤손님의 탄이라 찬 색이다. */
export default defineProjectile({
  id: 'p.dol',
  look: { shape: 'stone', color: P.celadon, core: P.white, trail: 'line' },
  radius: 6,
  motion: { kind: 'linear' },
});
```

`src/content/projectiles/p-seokjeon.ts`

```ts
import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

const BLAST = 56;

/**
 * 석전의 돌. 던져서 떨어진다(0.7초). 날아가는 동안은 맞지 않고, 떨어진 자리 둘레를 친다.
 * args[0] = 기본 피해, args[1] = 범위 배율. 쏠 때의 damage 는 0 이다: 날아가며 맞히지 않으니 쓸 데가 없다.
 */
export default defineProjectile({
  id: 'p.seokjeon',
  look: { shape: 'stone', scale: 1.4, color: P.celadon, core: P.white },
  radius: 8,
  motion: { kind: 'lob', airtime: 0.7 },
  onExpire(p, ctx) {
    // hitCircle 은 area 스탯을 모른다: 반지름에 직접 곱한다
    const r = BLAST * (p.args[1] ?? 1) * ctx.stat('area');
    ctx.hitCircle(p.x, p.y, r, { damage: p.args[0] ?? 0, knockback: 120 });
    ctx.fx('dust', p.x, p.y, { s: r / 40 });
  },
});
```

`src/content/projectiles/eb-gamssi.ts`

```ts
import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 감씨. 휘어 날아온다. args[0] 을 주면 그 값만큼 휜다(좌우 번갈아 휘게 할 때). 닭의 탄이라 더운 색이다. */
export default defineProjectile({
  id: 'eb.gamssi',
  look: { shape: 'seed', color: P.persimmon, core: P.dawn },
  radius: 6,
  motion: { kind: 'curve', turn: 0.9 },
});
```

**필드**: `look`(생김새, 5장) · `radius`(맞는 반지름) · `motion`(생략하면 곧게) · `ghost`(벽·소품을 지난다) · `rehit`(같은 닭을 다시 맞히는 간격) · `update` · `onHit` · `onExpire` · `onExpireEnemy`.

**놀라는 것**
- 밤손님 탄의 `p.damage` 는 쏠 때 스탯(피해 · 기운 · 재주 위력)을 이미 곱한 값이다. `onExpire` 에서 `p.damage` 를 `ctx.hitCircle` 에 넘기면 두 번 곱해진다. 기본 피해를 `args` 에 실어 넘기거나(`p-seokjeon.ts`), `raw: true` 로 준다. `raw` 는 패의 `modifyHit` · 치명타 · 대장닭 배율 · 상태이상 위력까지 다 건너뛴다.
- 수명 = 사거리(`range`, 기본 480) × range 스탯 ÷ 속도. `life` 를 주면 그 값 × range 스탯. 탄 크기는 × √area, 관통·튕김에는 스탯이 더해진다.
- `lob` 은 날아가는 동안 맞지 않는다. `airtime` 이 곧 수명이고, `tx` · `ty` 에 떨어진다(없으면 사거리만큼 앞). 떨어진 판정은 `onExpire` 에서 한다.
- **닭이 던지는 탄의 전조.** 탄 정의에 `lobTell: <반지름>` 을 적으면 닭이 `lob` 탄을 던질 때 엔진이 떨어질 자리에 전조 원을 깔고, 원은 체공 시간 동안 차오른다. 탄이 걷히면 원도 걷히고, 던진 닭이 쓰러져도 원은 남는다(탄은 그래도 떨어진다). 쏘는 쪽은 한 발마다 `ctx.shoot(e, { …, tell, airtime })` 로 바꾼다: `tell` 은 원의 반지름(0 이면 깔지 않는다), `airtime` 은 그 한 발의 체공 시간(원도 그 시간에 맞춘다). 둘 다 없으면 예전처럼 쏘는 쪽이 원을 직접 깐다.
- **총구 안쪽.** 밤손님의 곧은 탄은 첫 틱에 쏜 이에게서 탄이 나온 자리까지의 길도 본다. 총구(18) 안쪽에 바싹 붙은 작은 닭도 맞는다. 부채꼴 · 옆으로 비킨 탄도 같고, 총구보다 멀리서 내놓은 탄 · 도는 탄 · 던지는 탄은 그러지 않는다. `ctx.hitLine` 은 이 길을 보지 않으니 줄 판정은 쏜 이의 자리에서 시작한다.
- `onHit` 이 `false` 를 돌려주면 관통 수를 쓰지 않는다. `rehit` 을 생략하면 한 닭을 한 번만 맞힌다. `orbit` · `boomerang` 은 생략해도 0.25초마다 다시 맞힌다.
- `update` 와 움직임은 손님 기기의 복제본에서도 돈다. `p` 와 `world` 만 읽고, 난수는 `p.seed` 로만 만들고, 피해를 내지 않는다. `args` 는 4개까지 복제된다.
- 닭의 탄의 `p.damage` 는 적은 값 그대로이고 위협 배율은 따로 곱해진다. `onExpireEnemy` 에서 `ctx.hurtPlayersIn(…, p.damage)` 로 그대로 넘긴다. 닭 탄의 기본 사거리는 900, `lob` 은 300.
- `curve` 는 `args[0]` 이 있으면 그 값으로 휜다.

**확인**: 탄은 쏘는 쪽의 시험으로 본다. 닭의 탄은 `enemyCtx` 로 직접 쏴 볼 수 있다.

```ts
const ectx = enemyCtx(world);
ectx.shoot(e, { proj: 'eb.gamssi', angle: 0, speed: 200, damage: 8 });
ectx.shoot(e, { proj: 'eb.gamssi', angle: 0, speed: 200, damage: 8, args: [-0.9] });
runTicks(world, 30);
const [a, b] = world.projectiles.filter((p) => p.defId === 'eb.gamssi');
expect(a.angle).toBeGreaterThan(0.3);
expect(b.angle).toBeLessThan(-0.3);
```

### 3.2 연장

`src/content/weapons/dolpalmae.ts`

```ts
import { defineWeapon } from '@/sim/registry';

/** 돌팔매. 단계가 오르면 세지고 빨라지고 두 알을 던진다. 각성하면 꿰뚫는다. */
export default defineWeapon({
  id: 'dolpalmae',
  name: { ko: '돌팔매' },
  desc: { ko: '돌을 휘둘러 던진다. 맞은 닭이 밀려난다.' },
  detail: [{ ko: '피해 9 · 1초에 2.4발' }, { ko: '사거리 480' }],
  element: 'phys',
  icon: { motif: 'gonggi' },
  held: 'dolpalmae',
  rate: 2.4,
  levels: [
    { desc: { ko: '피해가 는다.' } },
    { desc: { ko: '더 빨리 던진다.' } },
    { desc: { ko: '돌 두 알이 나란히 나간다.' } },
    { desc: { ko: '피해가 더 늘고 더 멀리 민다.' } },
  ],
  awaken: {
    requires: 'mo',
    name: { ko: '차돌팔매' },
    desc: { ko: '차돌이 닭 둘을 더 꿰뚫는다.' },
  },
  // 1단계 값은 rate 와 같아야 한다 (고르기 화면은 rate 를 보여 준다)
  rateAt: (level) => (level >= 3 ? 3 : 2.4),
  fire(ctx, ev) {
    const lv = ctx.level;
    ctx.volley({
      proj: 'p.dol',
      angle: ev.angle,
      speed: 560,
      damage: lv >= 5 ? 14 : lv >= 2 ? 11 : 9,
      range: 480,
      knockback: lv >= 5 ? 160 : 110,
      pierce: ctx.awakened ? 2 : 0,
      count: lv >= 4 ? 2 : 1,
      spread: 0,
    });
  },
});
```

**필드**: `element` · `icon` · `held`(손에 든 그림) · `rate`(1단계의 초당 발사 수) · `mode`(`'auto'` | `'charge'`) · `chargeTime` · `chargeTimeAt` · `levels` · `awaken` · `unlock` · `fire` · `update`(매 틱, 광선·회전 연장) · `rateAt` · `hooks` · `sound`.

**놀라는 것**
- 쿨다운은 `1 / ((rateAt?.(단계, 각성) ?? rate) × fireRate 스탯)`. `rate` 는 고르기 화면에 보이는 값이라 `rateAt(1, false)` 와 같아야 한다.
- `ctx.level` 은 단계(1~5), `ctx.awakened` 는 각성. `ev.shot` 은 이번 길목에서 몇 번째 발인가(1부터 센다. 길목마다 다시 센다). `player.weapon.shots` 도 같은 수다.
- 길목에 들어서면 첫 발까지 0.25초를 쉰다.
- `fire` 가 `false` 를 돌려주면 그 발은 없던 일이다: 발사음 · 발 수(`shots`) · 반동 · `onFire` 훅이 모두 없다. 재사용은 그대로 돈다. 구슬이 아직 나가 있는 여우구슬처럼 "지금은 못 쏜다"를 말할 때 쓴다.
- 모아 쏘는 연장(`mode: 'charge'`)은 아래 "모아 쏘기"에 따로 적었다.
- `ctx.volley` 는 다발(multishot) 스탯을 발 수에 더한다(`fixedCount: true` 면 안 더한다). `spread: 0` 이면 나란히 나간다.
- 연장의 `hooks` 는 내 모든 타격에 온다. 연장으로 낸 것만 보려면 `ev.source.kind === 'weapon'`.
- 연장이 `ctx.setMods` 로 건 보정은 다른 연장으로 바꿔 들면 걷힌다.
- 발사음은 `sound ?? id` 라는 이름의 소리다. 없으면 기본 소리(`shot`)가 난다. 소리 이름은 `/^[a-z][a-z0-9_]*$/` 라서 id 에 `.` 이나 `-` 가 있으면 `sound` 를 따로 적는다.
- `unlock` 은 보상 고르기의 "다른 연장 바꿔 들기"에 나오는 것만 막는다. 밤손님의 `weapon` 은 `unlock` 과 상관없이 늘 들고 나선다(밤손님 자신이 `unlock` 으로 잠긴다). `altWeapons` 는 숙련으로 풀린다.

**확인**

```ts
const { world, player } = guideWorld();
const e = spawnTestEnemy(world, 'bangadak', 200, 0);
holdStill(e);
runTicks(world, 60, { fire: true, aim: 0 });
expect(player.weapon.shots).toBeGreaterThanOrEqual(2);
expect(e.hp).toBeLessThan(e.maxHp);
```

단계와 각성은 `upgradeWeapon(player)` · `player.weapon.awakened = true` 로 올려 본다. 다른 연장을 들려 보려면 `guideWorld({ weaponId: … })`.

**모아 쏘기** (`mode: 'charge'`)

`src/content/weapons/gakgung.ts`

```ts
import { defineWeapon } from '@/sim/registry';

/**
 * 각궁. 누르고 있으면 시위를 당기고, 떼면 쏜다. 모아 쏘는 연장의 기본형.
 * fire 안에서 ctx.player.weapon.charge 가 당긴 정도다(0.15~1). 단계의 맛은 fire 와 rateAt 에 둔다(모으는 시간을 단계로 바꾸려면 chargeTimeAt).
 */
export default defineWeapon({
  id: 'gakgung',
  name: { ko: '각궁' },
  desc: { ko: '시위를 당겼다 놓는다. 다 당기면 꿰뚫는다.' },
  detail: [{ ko: '다 당기면 피해 30 · 닭 둘을 꿰뚫는다' }, { ko: '당기는 데 0.8초 · 쏜 뒤 0.4초 쉰다' }],
  element: 'phys',
  icon: { motif: 'hwal' },
  held: 'gakgung',
  mode: 'charge',
  // 다 당기는 데 걸리는 시간(초)
  chargeTime: 0.8,
  // 모아 쏘는 연장의 rate 는 쏜 뒤 쉬는 시간을 정한다. 1 / 2.5 = 0.4초 동안은 눌러도 당겨지지 않는다
  rate: 2.5,
  rateAt: (level) => (level >= 3 ? 4 : 2.5),
  levels: [
    { desc: { ko: '피해가 는다.' } },
    { desc: { ko: '쏜 뒤 덜 쉰다.' } },
    { desc: { ko: '다 당긴 살이 닭 넷을 꿰뚫는다.' } },
    { desc: { ko: '피해가 더 는다.' } },
  ],
  awaken: {
    requires: 'mo',
    name: { ko: '명궁' },
    desc: { ko: '반만 당겨도 꿰뚫는다.' },
  },
  fire(ctx, ev) {
    const lv = ctx.level;
    const c = ctx.player.weapon.charge;
    // 틱마다 더해 차오르니 1 에 조금 못 미칠 수 있다
    const full = c >= 0.98;
    const pierce = full || (ctx.awakened && c >= 0.5) ? (lv >= 4 ? 4 : 2) : 0;
    ctx.volley({
      proj: 'p.sal',
      angle: ev.angle,
      speed: 520 + 480 * c,
      damage: (lv >= 5 ? 12 : lv >= 2 ? 10 : 8) + 22 * c,
      range: 380 + 340 * c,
      pierce,
      knockback: 60 + 140 * c,
    });
  },
});
```

`src/content/projectiles/p-sal.ts`

```ts
import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 각궁의 살. 곧게 빨리 날아간다. */
export default defineProjectile({
  id: 'p.sal',
  look: { shape: 'arrow', color: P.celadon, core: P.white, trail: 'line' },
  radius: 5,
});
```

- 누르고 있는 동안 `player.weapon.charge` 가 틱마다 `1/60 ÷ 모으는 시간` 씩 차서 1 에서 멈춘다. 모으는 시간은 `chargeTimeAt(단계, 각성)` 이 있으면 그 값, 없으면 `chargeTime`. 떼는 틱에 `fire` 가 한 번 불리고(0.15 아래면 0.15 로 올려 쏜다), 그 뒤 `charge` 는 0 이다.
- 모이는 것은 `weapon.cd` 가 0 이하일 때뿐이다. 길목 첫 0.25초와 쏜 뒤의 `1 / rate` 초에는 눌러도 모이지 않고, 그동안 눌렀다 떼면 아무것도 나가지 않는다. `rate` 를 크게 잡을수록 쉬는 틈이 짧다(`rate: 1.2` 면 0.83초나 쉰다). `fireRate` 스탯은 이 쉬는 틈만 줄이고 `chargeTime` 은 줄이지 않는다.
- 모으는 시간을 단계 · 각성으로 바꾸려면 `chargeTimeAt(level, awakened)` 을 적는다(`chargeTimeAt(1, false)` 는 `chargeTime` 과 같게). 쏜 뒤 쉬는 틈은 그대로 `1 / (rate × fireRate)` 다.
- 다 모은 채 쥐고 있어도 저절로 나가지 않는다. 떼야 나간다.

**확인**: `chargeShot(world, player, 초)` 가 쏠 수 있을 때까지 손을 떼고 기다렸다가, 그만큼 누르고, 한 틱 떼서 쏜다. 새로 나간 탄을 돌려준다.

```ts
const { world, player } = guideWorld({ weaponId: 'gakgung' });
// 살짝 눌렀다 떼도 0.15 만큼은 당긴 것으로 친다
const [tap] = chargeShot(world, player, 0);
expect(tap.damage).toBeCloseTo(8 + 22 * 0.15);
expect(tap.pierce).toBe(0);
const [full] = chargeShot(world, player, 0.8);
expect(full.damage).toBeCloseTo(30);
expect(full.pierce).toBe(2);
expect(player.weapon.shots).toBe(2);
// 쏜 뒤 0.4초(1 / rate) 동안은 눌러도 당겨지지 않는다
runTicks(world, 20, { fire: true, aim: 0 });
expect(player.weapon.charge).toBe(0);
runTicks(world, 10, { fire: true, aim: 0 });
expect(player.weapon.charge).toBeGreaterThan(0);
// 다 당긴 채 쥐고 있어도 저절로 나가지 않는다
runTicks(world, 120, { fire: true, aim: 0 });
expect(player.weapon.charge).toBe(1);
expect(player.weapon.shots).toBe(2);
```

### 3.3 재주

`src/content/skills/seokjeon.ts`

```ts
import { defineSkill } from '@/sim/registry';

const REACH = 420;

/** 석전. 가장 가까운 닭 둘레에 돌을 던져 떨군다. 떨어질 자리를 쏠 때 정하는 재주의 기본형. */
export default defineSkill({
  id: 'seokjeon',
  name: { ko: '석전' },
  desc: { ko: '가까운 닭 둘레에 돌을 던져 떨군다.' },
  detail: [{ ko: '돌 2알 · 한 알에 피해 14' }, { ko: '사거리 420 · 재사용 5초' }],
  element: 'phys',
  icon: { motif: 'biseokchigi' },
  cooldown: 5,
  levels: [
    { desc: { ko: '피해가 는다.' } },
    { desc: { ko: '돌이 3알이 된다.' } },
    { desc: { ko: '더 넓게 친다.' } },
    { desc: { ko: '돌이 5알이 된다.' } },
  ],
  cast(ctx) {
    const t = ctx.nearestEnemy(undefined, undefined, REACH);
    // 재사용은 cast 를 부르기 전에 이미 걸렸다. 닿을 닭이 없으면 4초를 돌려받아 1초 뒤에 다시 본다.
    // refund 에는 이 재주의 id 를 준다. 생략하면 다른 재주와 고유 재주까지 다 돌려받는다
    if (t === null) {
      ctx.refund(4, ctx.source.id);
      return;
    }
    const lv = ctx.level;
    const stones = lv >= 5 ? 5 : lv >= 3 ? 3 : 2;
    const pl = ctx.player;
    for (let i = 0; i < stones; i++) {
      // 첫 알은 닭 위에, 나머지는 둘레에
      const a = ctx.rng.angle();
      const d = i === 0 ? 0 : ctx.rng.range(30, 70);
      const tx = t.x + Math.cos(a) * d;
      const ty = t.y + Math.sin(a) * d;
      ctx.shoot({
        proj: 'p.seokjeon',
        angle: Math.atan2(ty - pl.y, tx - pl.x),
        speed: 0,
        damage: 0,
        tx,
        ty,
        args: [lv >= 2 ? 18 : 14, lv >= 4 ? 1.4 : 1],
      });
    }
  },
});
```

**필드**: `element` · `suit`(선택. 족보 셈에는 들지 않는다) · `icon` · `cooldown` · `levels` · `awaken` · `unlock` · `cast` · `update` · `onEnter` · `hooks`.

**놀라는 것**
- 싸움 중이고, 겨눌 닭이 싸움터 어딘가에 있고, 목표를 아직 이루지 않았을 때만 나간다. 닭이 없으면 쿨다운이 0 에서 기다린다. 닭이 있기만 하면 사거리 밖이어도 `cast` 는 불린다.
- 재사용(`cooldown / (1 + skillHaste)`)은 `cast` 를 부르기 **전에** 걸린다. 그래서 `cast` 안의 `ctx.refund` 가 듣는다. 아무것도 못 했으면 직접 돌려준다.
- `ctx.refund(초, id)` 는 그 id 의 재주만 돌려준다. id 를 생략하면 **모든** 재주와 고유 재주를 돌려준다. 제 것만 돌려받으려면 `ctx.refundSelf(초)`: 재주의 손잡이면 그 재주의, 고유 재주의 손잡이면 고유 재주의 재사용 대기를 줄인다(패 · 족보 · 연장의 손잡이에서는 아무것도 하지 않는다).
- 새로 얻은 재주는 0.8초 안에 나간다. 길목에 들어서면 칸마다 0.7초 + 0.35초씩 늦게 시작한다.
- `cooldown: 0` 이면 `cast` 는 불리지 않고 `update` 만 매 틱 돈다(늘 켜진 재주).
- `ctx.hitCircle` · `hitCone` · `hitLine` 은 area 스탯을 모른다. 반지름에 `ctx.stat('area')` 를 직접 곱한다. `ctx.zone` 은 엔진이 area · duration 을 곱한다(`raw: true` 면 안 곱한다). 엔진이 범위 피해에 area 를 곱지 않는 것은 일부러다: 이미 쓴 연장 · 재주가 다 직접 곱하고 있어서, 엔진이 곱하면 두 번 곱해진다. 그리는 원과 맞는 원이 같도록 한 번 구한 반지름을 둘 다에 쓴다.
- 재주가 낸 피해에는 재주 위력(skillPower)이 붙는다.

**확인**

```ts
const { world, player } = guideWorld();
giveSkill(player, 'seokjeon');
runTicks(world, 120);
expect(world.projectiles.length).toBe(0);
const e = spawnTestEnemy(world, 'bangadak', 250, 0);
holdStill(e);
let thrown = 0;
runTicks(world, 180, {}, () => {
  thrown = Math.max(thrown, world.projectiles.filter((p) => p.defId === 'p.seokjeon').length);
  return e.hp < e.maxHp;
});
expect(thrown).toBe(2);
expect(e.hp).toBeLessThan(e.maxHp);
```

닿을 닭이 없을 때 제 재사용만 돌려받는지도 본다.

```ts
giveSkill(player, 'seokjeon');
const e = spawnTestEnemy(world, 'bangadak', 600, 0);
holdStill(e);
// 고유 재주를 먼저 써 둔다(재사용 10초). refund 에 id 를 주었으니 이쪽은 줄지 않는다
runTicks(world, 1, { skill: true });
let top = 0;
runTicks(world, 120, {}, () => {
  top = Math.max(top, player.skills[0].cd);
  return false;
});
expect(top).toBeCloseTo(1, 1);
expect(world.projectiles.length).toBe(0);
expect(player.activeCd).toBeGreaterThan(7);
```

### 3.4 훅과 손잡이

패 · 족보 · 밤손님의 `passive` · 연장 · 재주는 `hooks` 로 사건에 끼어든다. 훅이 받는 `ctx`(`PlayerCtx`)는 그 출처 하나의 것이다.

| 훅 | 언제 |
|---|---|
| `onAcquire` | 얻을 때. 패는 한 장 겹칠 때마다, 족보는 설 때, 연장은 바꿔 들 때 |
| `onNodeEnter` · `onNodeClear` | 길목에 들어설 때(`mem` 이 비워진 뒤) · 목표를 이뤘을 때 |
| `onTick` | 매 틱. 주기 효과는 `ctx.every` 로 |
| `onFire` · `onHit` · `onCrit` · `onKill` · `onUsurp` · `onCrowCut` | 쐈다 · 맞혔다 · 치명타 · 쓰러뜨렸다 · 대장닭을 잡았다 · 울음을 끊었다 |
| `onDash` · `onDashEnd` · `onHurt` · `onHeal` · `onLevelUp` · `onPickup` · `onSkill` · `onActive` | 이름 그대로 |
| `modifyHit` · `modifyShot` · `modifyHurt` | 피해·발사·받을 피해를 들어가기 직전에 고친다 |

**놀라는 것**
- 훅은 이 기기의 밤손님에게만 돈다. 순서는 밤손님 → 연장 → 재주 → 패(얻은 순서) → 족보. `modifyLast: true` 인 패·족보는 `modify*` 를 맨 뒤에 돈다.
- 훅 안에서 낸 피해는 `onHit` · `onCrit` 을 다시 부르지 않는다(끝없는 연쇄를 막는다). 같은 훅이 저 자신을 다시 부르지도 않는다. 겹쳐 부르기는 6겹까지.
- `ctx.mem` 은 길목마다 비워진다. `ctx.counter(key, n)` 는 판이 끝날 때까지 남지만 이 출처만의 것이다(업적의 카운터가 아니다). `ctx.every(key, s)` 는 처음 부를 때 `false` 다(닭 쪽 손잡이에는 `every` 가 없다. `enemyEvery`, 3.9).
- `ctx.setMods(key, mods)` 는 판 끝까지 남고 저장에 실리며, 출처(패·족보·재주·연장)를 내려놓으면 걷힌다. `ctx.buff(key, mods, s)` 는 s초 동안만 들고 길목이 바뀌면 풀린다.
- `modifyHit` 은 `raw: true` 인 타격에는 돌지 않는다. `ctx.applyStatus` 에는 돈다(피해는 0).
- 패의 `ctx.level` 은 겹친 장수다.
- `ctx.addDash(n = 1)` 는 몸날리기를 n 번 채운다(최대를 넘지 않고, 다 차면 다시 차는 시계를 비운다).
- `ctx.gauge(key, { value, max, style })` 는 화면(연장 칸 위)에 이 출처의 눈금을 띄운다(`style`: `'pips'` 기본 · `'bar'`). 값은 0..max 로 잘린다. `ctx.gauge(key, null)` 로 내린다. 출처를 내려놓으면 함께 내려간다. 화면은 세 줄까지 띄운다: 연장의 눈금 → 밤손님(고유 재주 · `passive`)의 눈금 → 나머지(재주 · 패 · 족보, 출처 이름 순). 저장에는 실리지 않으니 값은 `ctx.mem` · `ctx.counter` 에 두고, 바뀔 때와 `onNodeEnter` 에서 다시 띄운다. 그리는 것은 화면의 몫이다.
- `ctx.count(key, n = 1)` 은 업적 · 도감이 읽는 판의 통계 카운터에 더한다(`ctx.counter` 는 이 출처만의 것). key 는 제 이름을 넣어 겹치지 않게 한다.
- `ctx.hit(e, spec)` 은 돌려주는 것이 없다. 그 한 대로 닭이 쓰러졌는지 알려면 `ctx.hitKilled(e, spec)`(쓰러뜨렸으면 `true`. 우두머리는 쓰러지는 연출에 들어갔으면). 들어간 피해가 필요하면 부르기 전후의 `e.hp` 를 견준다.
- `modifyHurt(ctx, damage, attackerId, kind, through)`: `through` 가 `true` 면 무적 · 흘리기 · 방어를 넘는 피해다(새벽이 싸움터를 덮을 때). `damage` 는 방어를 빼기 전 값이라, 방어를 셈에 넣는 패는 `through` 일 때 방어를 0 으로 본다(`dongjitdal.ts`).
- 피해가 0 인 판정(피해 0 인 자폭 · 장판 따위)은 밤손님을 맞힌 것이 아니다: `modifyHurt` · `onHurt` · 흘리기 글 · 무적 시간이 다 없다.

### 3.5 패

`src/content/cards/mo.ts`

```ts
import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

const EVERY = 5;

/** 모. 훅으로 타격을 고쳐 쓰고, 겹친 장수만큼 보정을 거는 패의 기본형. */
export default defineCard({
  id: 'mo',
  name: { ko: '모' },
  desc: { ko: '연장의 다섯 번째 타격마다 치명타가 난다.' },
  detail: [{ ko: '길목마다 처음부터 센다' }, { ko: '겹칠 때마다 치명타 배율 +0.1' }],
  suit: 'luck',
  rank: 'tti',
  icon: { motif: 'yut', tint: P.gardenia },
  mods: (stacks) => [{ stat: 'critMult', add: 0.1 * stacks }],
  hooks: {
    modifyHit(ctx, spec) {
      if (spec.source?.kind !== 'weapon') return;
      // mem 은 이 패만의 기억이고 길목이 바뀌면 비워진다
      const m = ctx.mem as { n?: number };
      m.n = (m.n ?? 0) + 1;
      if (m.n % EVERY === 0) spec.critAdd = (spec.critAdd ?? 0) + 1;
    },
  },
});
```

**필드**: `suit`(기운) · `rank`(`pi` · `tti` · `kkut` · `gwang`) · `icon`(tint 는 기운 색, 5장) · `maxStacks`(기본 피 5 · 띠 3 · 열끗 2 · 광 1) · `mods(stacks)` · `hooks` · `modifyLast` · `unlock` · `special`(고르기에 나오지 않는다. 사건·우두머리 전용).

**놀라는 것**
- `mods` 는 겹친 장수를 받아 **그 장수의 합계**를 돌려준다. 엔진은 출처 `card:<id>` 로 덮어쓴다.
- 패의 훅은 연장·재주·다른 패가 낸 타격에도 온다. `spec.source?.kind` 로 가른다.

**확인**

```ts
const { world, player } = guideWorld();
giveCard(player, 'mo');
expect(player.stats.get('critMult')).toBeCloseTo(1.6);
// 운에 맡기는 치명타를 끄고 패가 낸 것만 센다
player.stats.setMods('test', [{ stat: 'critChance', mult: 0 }]);
const e = spawnTestEnemy(world, 'bangadak', 100, 0, { hpMul: 100 });
const ctx = playerCtx(player);
for (let i = 0; i < 4; i++) ctx.hit(e, { damage: 1 });
expect(countFx(world, 'crit')).toBe(0);
ctx.hit(e, { damage: 1 });
expect(countFx(world, 'crit')).toBe(1);
```

### 3.6 족보

`src/content/sets/yutpan.ts`

```ts
import { defineSet } from '@/sim/registry';

/** 윷판. 복 기운 패 3장이면 선다(같은 패를 겹친 것도 센다). 족보의 기본형: 조건, 보정, 훅. */
export default defineSet({
  id: 'yutpan',
  name: { ko: '윷판' },
  desc: { ko: '치명타가 날 때마다 엽전 1닢을 얻는다.' },
  detail: [{ ko: '복 기운 패 3장' }, { ko: '치명타 확률 +5%' }],
  need: { suit: 'luck', count: 3 },
  mods: [{ stat: 'critChance', add: 0.05 }],
  hooks: {
    onCrit(ctx) {
      ctx.addCoins(1);
    },
  },
});
```

**필드**: `need`(`{ suit, count }` 또는 `{ cards: [...] }`) · `mods` · `hooks` · `modifyLast`.

**놀라는 것**
- 기운으로 세는 족보는 패의 **장수**를 센다. 같은 패를 세 장 겹쳐도 3장이다.
- 조건이 깨지면(패를 잃으면) 족보도 걷힌다. 처음 설 때 카운터 `set:<id>` 가 1 오른다.

**확인**

```ts
const { world, player, log } = guideWorld();
for (let i = 0; i < 3; i++) giveCard(player, 'mo');
expect(player.sets).toContain('yutpan');
expect(log.counters['set:yutpan']).toBe(1);
```

### 3.7 밤손님

`src/content/characters/gosumdochi.ts`

```ts
import { P } from '@/render/palette';
import { defineCharacter } from '@/sim/registry';

const CURL_RADIUS = 110;

/** 고슴도치. 느리고 회피가 한 번뿐이지만, 맞을수록 단단해진다. 방아닭 100마리를 잡으면 풀린다. */
export default defineCharacter({
  id: 'gosumdochi',
  name: { ko: '고슴도치' },
  epithet: { ko: '가시 돋친 것' },
  blurb: [{ ko: '느리지만 웬만해서는 물러서지 않는다.' }, { ko: '맞을수록 단단해진다.' }],
  rig: 'gosumdochi',
  base: { maxHp: 120, moveSpeed: 175 },
  weapon: 'dolpalmae',
  unlock: 'ach.bangadak',
  passive: {
    name: { ko: '바늘방석' },
    desc: { ko: '맞으면 잠깐 단단해진다.' },
    detail: [{ ko: '때린 닭에게 가시 피해 4' }, { ko: '맞은 뒤 2초 동안 받는 피해 -3' }],
    mods: [{ stat: 'thorns', add: 4 }],
    hooks: {
      onHurt(ctx) {
        // 같은 key 로 다시 걸면 시간이 새로 잡힌다
        ctx.buff('curl', [{ stat: 'armor', add: 3 }], 2);
      },
    },
  },
  active: {
    name: { ko: '몸 말기' },
    desc: { ko: '몸을 말아 둘레의 닭을 밀어낸다.' },
    detail: [{ ko: '반지름 110 · 피해 10' }, { ko: '1초 동안 맞지 않는다 · 재사용 10초' }],
    cooldown: 10,
    icon: { motif: 'thornvine', tint: P.celadon },
    cast(ctx) {
      const pl = ctx.player;
      const r = CURL_RADIUS * ctx.stat('area');
      ctx.addIframes(1);
      ctx.hitCircle(pl.x, pl.y, r, { damage: 10, knockback: 420 });
      ctx.fx('ring', pl.x, pl.y, { s: r, c: P.celadon });
    },
  },
  dash: { dist: 110, time: 0.2, iframes: 0.24, cooldown: 1.8, charges: 1 },
});
```

**필드**: `epithet` · `blurb` · `rig`(몸 그림) · `base`(기본 스탯 덮어쓰기) · `weapon` · `altWeapons`(셋까지. 숙련 3 · 6 · 9 에 하나씩 풀린다: `altWeaponSlots`) · `titles`(숙련 12 · 15 · 20 에 붙는 칭호 세 줄, 14자 안. 떠나기 화면의 별호 밑에 선다) · `startSkill` · `startCards` · `passive`(`Described` + `mods` · `hooks`) · `active`(고유 재주: `cooldown` · `icon` · `cast`) · `dash` · `unlock`.

**놀라는 것**
- 고유 재주는 누르고 있는 동안 재사용이 돌 때마다 다시 나간다. 재사용은 `cooldown / (1 + skillHaste)`.
- `base` 는 `BASE_STATS`(`src/sim/types.ts`)를 덮는다. 회피 횟수 · 거리 · 무적은 `dash` 에 적고, `dashCharges` 스탯은 거기에 더해진다. 합이 0 이하면 몸날리기를 못 한다(칸이 0 이면 화면도 몸날리기 칸을 감춘다).
- 쓰러진 동료를 일으키는 부축과 `revives` 스탯의 되살아나기는 최대 체력의 50% 로 정해져 있다. 회복 배율(`healing`)을 곱하지 않는다. 쓰러진 채 길목을 마쳤으면 다음 길목에서 30% 로 일어선다.
- 밤손님은 화면에 늘 보이는 것이라 `rig` 이 없으면 바로 티가 난다(5장).

**확인**

```ts
const e = spawnTestEnemy(world, 'bangadak', 60, 0);
holdStill(e);
runTicks(world, 1, { skill: true });
expect(e.hp).toBeLessThan(e.maxHp);
expect(player.iframes).toBeGreaterThan(0.9);
expect(player.activeCd).toBeGreaterThan(9);
```

### 3.8 아군

`src/content/allies/dalttokki.ts`

```ts
import { defineAlly } from '@/sim/registry';

const REACH = 220;
const SPEED = 170;
const POUND = 0.8;

/**
 * 달토끼. 가까운 닭에게 뛰어가 절굿공이로 찧는다. 닭이 없으면 주인 곁으로 돌아온다.
 * 재사용 시계는 ally.data 에 둔다: brain 의 ctx 는 부른 쪽의 것이라 ctx.mem · ctx.every 를 같이 부른 아군끼리 나눠 쓴다.
 */
export default defineAlly({
  id: 'dalttokki',
  name: { ko: '달토끼' },
  rig: 'dalttokki',
  radius: 12,
  life: 8,
  brain(ally, ctx) {
    const pl = ctx.player;
    const t = ctx.nearestEnemy(ally.x, ally.y, REACH);
    const gx = t !== null ? t.x : pl.x;
    const gy = t !== null ? t.y : pl.y;
    const stop = t !== null ? t.radius + ally.radius : 40;
    const dx = gx - ally.x;
    const dy = gy - ally.y;
    const d = Math.hypot(dx, dy);
    // 위치는 직접 고친다 (아군은 주인 기기에서만 돈다)
    if (d > stop) {
      const step = Math.min(d - stop, SPEED * ctx.dt);
      ally.x += (dx / d) * step;
      ally.y += (dy / d) * step;
    }
    ally.data.cd = (ally.data.cd ?? 0) - ctx.dt;
    if (t === null || d > stop + 16 || ally.data.cd > 0) return;
    ally.data.cd = POUND;
    ctx.hit(t, { damage: 6, element: 'moon', knockback: 60 });
    ctx.fx('dust', t.x, t.y, { s: 0.6 });
  },
});
```

부르는 쪽은 재주·패·고유 재주다. `ctx.summon('dalttokki', ctx.player.x, ctx.player.y)` 처럼 부른다.

**필드**: `rig` · `radius` · `life`(기본 수명, duration 스탯이 곱해진다) · `hp`(있으면 닭의 몸과 탄을 막아 주며 닳는다) · `taunt` · `tauntRange`(기본 260) · `tauntFilter` · `brain`.

**놀라는 것**
- `brain` 의 `ctx` 는 부른 쪽의 손잡이다. 피해의 출처도 부른 쪽이고, `ctx.mem` · `ctx.every` 를 같은 쪽이 부른 아군끼리 나눠 쓴다. 아군 하나의 기억은 `ally.data` 에 둔다.
- 위치는 `ally.x` · `ally.y` 를 직접 고친다. 싸움터 밖으로 나가면 엔진이 안으로 넣는다.
- 한 밤손님이 한 종류를 8마리까지 세운다. 넘으면 가장 오래된 것이 물러난다. 훅 안에서 부른 아군의 피해는 다른 훅을 부르지 않는다.

**확인**

```ts
const ally = playerCtx(player).summon('dalttokki', 0, 0);
expect(ally).not.toBeNull();
runTicks(world, 120);
expect(ally!.x).toBeGreaterThan(100);
expect(e.hp).toBeLessThan(e.maxHp);
```

### 3.9 닭

`src/content/enemies/bangadak.ts`

```ts
import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/** 방아닭. 다가와 제자리에서 방아를 찧는다. 몸으로는 밀지 않는다. 전조 원이 보이면 비켜서면 된다. */
export default defineEnemy({
  id: 'bangadak',
  name: { ko: '방아닭' },
  blurb: { ko: '하루 종일 방아만 찧는다. 무엇을 찧든 상관없다.' },
  lore: [{ ko: '방앗간에서 쫓겨난 뒤로 버릇만 남았다.' }],
  tier: 'grunt',
  look: {
    body: 'hen',
    size: 30,
    palette: { body: P.henBrown, wing: P.henRust, mark: P.henCream },
    comb: 'single',
    eye: 'angry',
    beak: 'long',
    pattern: 'speckled',
    gait: 0.4,
  },
  hp: 40,
  speed: 66,
  radius: 15,
  touch: 0,
  xp: 3,
  move: { kind: 'chase' },
  attacks: [{ kind: 'slam', cooldown: 2.6, warmup: 0.8, windup: 0.6, radius: 70, damage: 12, recover: 0.5 }],
});
```

**필드**: `blurb` · `lore` · `tier`(`fodder` · `grunt` · `heavy` · `elite`) · `look` · `hp` · `speed` · `radius` · `mass` · `touch`(0 이면 몸은 무해) · `xp` · `move` · `attacks` · `flying` · `resist` · `immune` · `noLeader` · `quietDeath` · `headNumber` · `onSpawn` · `onDeath` · `onHurt` · `onTick` · `guard`.

**공격**(`attacks`): 엔진이 전조·판정·연출을 맡는다. 공통 칸은 `cooldown` · `windup` · `range` · `recover` · `weight` · `warmup`.

| kind | 하는 일 | 바닥 전조 | `range` 를 안 적으면 |
|---|---|---|---|
| `shoot` | 탄막 무늬(`pattern`) | 없음(`windup` 몸짓만) | 640 안 |
| `charge` | 돌진. 벽에 박히면 0.6초 기절. `width` 로 판정 폭(기본 몸 지름) | 선(그 폭) | 70 넘고 `dist × 0.9` 안 |
| `leap` | 뛰어올라 내려찍기 | 떨어질 자리의 원 | 80 넘고 `maxDist`(320) 안 |
| `slam` | 제자리 충격 | 원 | `radius × 0.8` 안 |
| `burst` | 다가와 `fuse` 초 뒤 자폭 | 원 | `radius × 0.7` 안 |
| `summon` · `lay` | 닭을 부른다 · 맞혀 깰 수 있는 알을 낳는다(아래) | 없음 | 언제나. 다만 부른 수 + `count` 가 `max`(8) 이하 · 낳은 수(알 포함)가 `max`(4) 아래 |
| `crow` | 울음을 모은다 | 자라는 고리 | 언제나 |
| `zone` | 장판 | 장판의 `delay`(0.45초 이상) | 언제나 |
| `script` | 직접 쓴다 | 직접 깐다 | 언제나 |

**놀라는 것**
- 닭의 공격에는 반드시 전조가 있다. `windup` 은 0.35초보다 짧게 적어도 0.35초로 늘어나고, 그동안 `anim` 이 `'windup'` 이다. `script` 는 엔진이 전조를 깔지 않으니 `ctx.setAnim(e, 'windup')` 과 `visual: 'telegraph'` 장판을 직접 둔다.
- 첫 공격은 `warmup` 뒤다(생략하면 0.8~2.4초 사이 아무 때). 기절·빙결은 준비 중인 공격을 끊는다.
- `onTick` 은 닭이 공격과 걸음을 정한 뒤, 움직이기 전에 돈다. 등장 중·도망 중·기절·빙결 중에는 돌지 않는다. 닭 쪽 코드는 방장에서만 돈다(`guard` 만 손님에서도 돌아서, `e`·`by`·`world` 만 읽고 부작용이 없어야 한다).
- 체력은 `hp × 길목의 체력 배율`, 피해(몸·공격·탄)는 × 위협 배율이다. 숫자는 초경 기준으로 적는다(4장).
- 무리: 대장닭이 쓰러지면 졸개가 0.8초 기절하고 흩어지고, 1.6초 뒤 다음 서열이 대장이 된다(체력 ×1.5 로 채우고, 몸 ×1.12, 수식어 하나 이상). `noLeader` 인 닭은 건너뛴다. 혼자 남은 닭은 대장이 되지 않는다. 서열을 읽는 도우미는 `src/content/enemies/_flock.ts`.
- **돌진과 몸.** 돌진(`charge`)과 자폭(`burst`)이 도는 동안은 그 닭의 몸통 박치기(`touch`)가 쉰다. 몸이 곧 그 공격의 판정이라, 몸이 먼저 닿아 무적 시간에 공격이 묻히지 않는다. 돌진 판정의 반지름은 `width / 2 + 4`(기본 `width` 는 몸 지름)이고, 바닥의 전조 선도 그 폭으로 그려진다. 우두머리의 `ctx.charge` 도 같다(3.11).
- **`lay` 는 알을 낳는다.** 낳은 닭의 뒤쪽에 알(`'egg'` 몸)이 놓인다. 알은 0.2초 뒤부터 맞고, 체력은 `eggHp`(기본 나올 닭 체력의 30%) × 길목 체력 배율이다. 움직이지 않고 몸도 닿지 않는다. `hatch` 초(0.6초 이상)를 버티면 깨지기 0.5초 전부터 `'windup'` 몸짓으로 흔들리다가 그 자리에서 `enemy` 가 나온다. 기절 · 빙결 중에는 깨어나는 시계가 멈춘다. 깨진 알은 낟알도 엽전도 떨구지 않고 처치 연출 대신 `'shell'` 이 난다. 처치 기록(`KillEvent`)에는 `egg: true` 가 붙는다(알의 `defId` 는 나올 닭의 id 다). 길목을 이기면 남은 알은 걷힌다.
- **조용한 쓰러짐.** `quietDeath: true` 면 쓰러질 때 엔진이 `'kill'` · `'killBig'` 연출을 내지 않는다(자폭 뒤, 우두머리가 쓰러지며 함께 쓰러뜨릴 때도). 스스로 연출을 내는 닭(`onDeath` 의 `ctx.fx`)에 쓴다.
- **머리 위 숫자.** `headNumber: '<key>'` 면 화면이 `e.data[key]` 를 머리 위에 작은 숫자로 그린다(내림, 0 이하면 안 그린다). 손님 기기에도 그 값만 실려 간다. 숫자를 읽는 규칙은 엔진에 없다 — 보여 주기만 한다.
- **정면 방패.** `guard` 의 여섯째 인자 `from` 은 피해가 온 자리와 방향이다: `{ x, y, dir }`(`dir` 은 피해가 날아간 방향, 라디안). 탄이면 탄의 자리와 진행 방향, `hitLine` 은 뻗기 시작한 자리와 각도, `hitCircle` · `hitCone` · 장판은 그 한가운데와 한가운데 → 닭, `ctx.hit` 은 밤손님 → 닭. 뒤에서 맞았는가는 `Math.cos(from.dir) * e.facing > 0` 처럼 `from.dir` 과 `e.facing` 을 견줘 가른다(앞에서 날아오는 탄은 닭 쪽을 향하니 `cos(dir) * facing < 0`). 상태이상 피해에는 `from` 이 없고 막기도 돌지 않는다. `e.facing` 은 왼쪽 −1 · 오른쪽 1 뿐이라 위아래를 가리는 방패는 지금도 만들 수 없다.
- **몸짓 붙잡기 · 바라보는 쪽 굳히기.** 엔진의 걸음 판단이 틱마다 `anim` 을 걷기 · 서기로 덮으니 `onTick` 의 `ctx.setAnim` 은 첫 장면에 멈춰 보인다. 한동안 보일 몸짓은 `ctx.holdAnim(e, anim, 초)` 로 한 번 건다(같은 몸짓으로 다시 불러도 처음부터 돌리지 않는다. 공격의 전조 · 기절 · 울음은 그대로 앞선다. 0 이하면 푼다). 각도가 굳은 공격(서서 뿜는 불) 동안은 `ctx.lockFacing(e, 초, facing?)` 로 몸이 표적 쪽으로 돌지 않게 한다(`facing` 을 주면 그쪽으로 돌려 세운다).
- **장판 걷기.** `ctx.zone` 이 돌려준 장판은 `ctx.endZone(z)`(또는 `z.id`)로 일찍 걷는다. 손님 기기의 복제본도 걷힌다. 밤손님의 `PlayerCtx.endZone` 도 같다(제 장판만).
- **스스로 끝나기.** `ctx.expire(e)` 는 닭을 처치 없이 거둔다: `onDeath` 는 돌고, `'kill'` · `'explode'` 연출 · 낟알 · 처치 셈 · 맞는 판정은 없다(우두머리에는 듣지 않는다. 연출은 부른 쪽이 `ctx.fx` 로 낸다). 자폭의 원만 시계로 빌려 쓸 때는 `burst` 에 `quiet: true` 를 적는다: 다 차도 치지 않고 `'explode'` 도 없이 쓰러지기만 한다. `ctx.hatchNow(e)` 는 엔진이 낳은 알(`lay`)을 지금 깨운다.
- **닭의 기억.** `EnemyCtx` 에는 `mem` · `every` 가 없다. 닭마다의 숫자는 `e.data` 에 두고(닭의 것과 수식어의 것이 한 칸을 같이 쓰니 key 에 제 이름을 넣는다), 주기 효과는 `enemyEvery`(`src/content/_lib/clock.ts`)로 낸다. `PlayerCtx.every` 와 같이 처음 부를 때는 `false` 다.

**확인**: 전조가 먼저 보이고, 전조가 끝난 뒤에 맞는다.

```ts
const { world, player } = guideWorld();
player.iframes = 0;
const e = spawnTestEnemy(world, 'bangadak', 45, 0);
const start = runTicks(world, 300, {}, () => e.anim === 'windup');
expect(e.anim).toBe('windup');
const tele = world.zones.find((z) => z.team === 1 && z.visual === 'telegraph');
expect(tele?.shape).toEqual({ kind: 'circle', r: 70 });
expect(player.damageTaken).toBe(0);
const wait = runTicks(world, 120, {}, () => player.damageTaken > 0);
expect(wait).toBeGreaterThanOrEqual(Math.floor(0.6 * 60));
expect(player.damageTaken).toBeCloseTo(12);
```

### 3.10 수식어

`src/content/affixes/baebureun.ts`

```ts
import { P } from '@/render/palette';
import { defineAffix } from '@/sim/registry';

/** 배부른. 질기고 크지만 굼뜨다. 넷째 길목부터 붙는다. */
export default defineAffix({
  id: 'baebureun',
  name: { ko: '배부른' },
  desc: { ko: '질기고 크지만 굼뜨다.' },
  hpMul: 1.6,
  speedMul: 0.8,
  scaleMul: 1.15,
  aura: { kind: 'glow', color: P.persimmon },
  minDepth: 4,
});
```

대장을 물려받은 닭과 정예에게 붙는다. 이름 앞에 붙어 "배부른 방아닭" 이 된다.

**놀라는 것**
- 등록된 수식어는 전부 후보다. `minDepth`(판 전체에서 지나온 길목 수)로만 늦춘다.
- 붙는 차례는 `hpMul` → `speedMul` → `damageMul` → `scaleMul` → `onSpawn`. `guard` 는 우두머리의 것(`BossDef.guard`) → 닭의 것 → 수식어가 붙은 순서대로 돌고, 앞에서 0 이 되면 뒤는 돌지 않는다. 모두 같은 `from` 을 받는다.
- 주기 효과(1초마다 둘레를 낫게 한다 같은 것)는 `onTick` 에서 `enemyEvery(e, ctx, '<수식어 id>', 초)` 로 낸다. 닭의 것과 같은 `e.data` 를 쓰니 key 에 수식어 id 를 넣는다.

**확인**

```ts
const e = spawnTestEnemy(world, 'bangadak', 300, 0, { affixes: ['baebureun'] });
expect(e.affixes).toEqual(['baebureun']);
expect(e.maxHp).toBeCloseTo(40 * 1.6);
expect(e.scale).toBeCloseTo(1.15);
```

`enemyEvery` 는 닭마다, key 마다 따로 돈다(`import { enemyEvery } from '@/content/_lib/clock'`).

```ts
const a = spawnTestEnemy(world, 'bangadak', 300, 0);
const b = spawnTestEnemy(world, 'bangadak', -300, 0);
const ectx = enemyCtx(world);
let na = 0;
let nb = 0;
// 닭의 onTick 에서 쓰는 꼴: if (enemyEvery(e, ctx, 'peck', 1)) { … }
runTicks(world, 125, {}, () => {
  if (enemyEvery(a, ectx, 'peck', 1)) na++;
  if (enemyEvery(b, ectx, 'peck', 0.5)) nb++;
  return false;
});
expect(na).toBe(2);
expect(nb).toBe(4);
```

### 3.11 우두머리

`src/content/bosses/kkokkodaegam.ts`

```ts
import { P } from '@/render/palette';
import { defineBoss } from '@/sim/registry';
import type { BossCtx, Script } from '@/sim/types';

/**
 * 꼬꼬대감. 장터의 우두머리, 갓 쓴 늙은 장닭.
 *  1단계: 감씨를 좌우로 휘게 뿌리고, 멀어지면 달려든다.
 *  2단계(체력 절반): 방아닭을 부르고, 뛰어올라 내려찍는다.
 * 무늬는 제너레이터다. yield 한 숫자만큼(초) 기다린다. 전조는 BossCtx 의 charge · leap 가 알아서 깐다.
 */

function* seeds(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.setAnim(b, 'windup');
  yield 0.5;
  for (let i = 0; i < 3; i++) {
    // args[0] 이 휘는 세기: 부호를 바꿔 좌우 번갈아 휜다
    ctx.pattern(b, { shape: 'aimed', proj: 'eb.gamssi', count: 5, spread: 0.9, speed: 210, damage: 8, args: [i % 2 === 0 ? 0.9 : -0.9] });
    ctx.setAnim(b, 'attack');
    yield 0.45;
  }
  yield 0.3;
}

function* rush(ctx: BossCtx): Script {
  // width 는 돌진 판정의 폭이다(기본 몸 지름 84). 돌진하는 동안 몸(touch 12)은 닿지 않고 돌진(16)만 든다
  yield* ctx.charge(ctx.aim(ctx.boss), { windup: 0.7, speed: 600, dist: 520, damage: 16, width: 104 });
  yield 0.6;
}

function* scold(ctx: BossCtx): Script {
  ctx.bark({ ko: '어허, 예가 어디라고.' }, 2.5);
  ctx.setAnim(ctx.boss, 'crow');
  yield 0.8;
  ctx.summonFlock([{ enemy: 'bangadak', count: 3 }]);
  yield 0.5;
}

function* stomp(ctx: BossCtx): Script {
  const at = ctx.pointNearTarget(0);
  yield* ctx.leap(at.x, at.y, { airtime: 0.8, radius: 110, damage: 18 });
  yield 0.7;
}

export default defineBoss({
  id: 'kkokkodaegam',
  name: { ko: '꼬꼬대감' },
  title: { ko: '장터의 어르신' },
  act: 2,
  look: {
    body: 'rooster',
    size: 120,
    palette: { body: P.henWhite, wing: P.henGrey, tail: P.henBlack, comb: P.comb },
    comb: 'droop',
    wattle: true,
    tail: 'long',
    eye: 'sleepy',
    beak: 'hook',
    extras: [{ kind: 'gat', color: P.henBlack }],
    gait: 0.3,
  },
  hp: 2200,
  speed: 70,
  radius: 42,
  touch: 12,
  bar: { paper: P.paperAged, ink: P.cinnabar, seal: '장', edge: 'ink' },
  phases: [
    {
      until: 0.5,
      patterns: [
        { id: 'seeds', weight: 3, run: seeds },
        { id: 'rush', weight: 2, cooldown: 4, range: [200, 900], run: rush },
      ],
      rest: [1, 1.6],
      move: { kind: 'keepRange', min: 200, max: 340, strafe: true },
    },
    {
      until: 0,
      enter: scold,
      patterns: [
        { id: 'seeds', weight: 2, run: seeds },
        { id: 'stomp', weight: 2, cooldown: 5, run: stomp },
      ],
      rest: [0.8, 1.3],
      move: { kind: 'chase' },
      speedMul: 1.1,
    },
  ],
  intro: [{ ko: '장터 끝에 갓 쓴 장닭이 앉아 있다.' }, { ko: '자리를 내줄 생각이 없다.' }],
  outro: { ko: '갓이 바닥에 굴렀다.' },
  blurb: { ko: '장터에서 자릿세를 받던 늙은 장닭이다.' },
  lore: [{ ko: '자릿세는 낟알로 받았다. 셈은 늘 틀렸다.' }],
  theme: 1,
});
```

**필드**: `title` · `act`(0 이면 숨은 우두머리) · `look` · `overlay` · `hp` · `speed` · `radius` · `touch` · `bar`(체력 띠: 종이 · 먹 · 도장 한 글자 · 가장자리) · `phases` · `intro` · `outro` · `blurb` · `lore` · `resist` · `guard` · `death` · `unlock` · `theme`(음악 변주 0~3).

**단계**: `until`(이 체력 비율 아래로 가면 다음 단계) · `enter`(들어설 때 한 번) · `patterns` · `rest`(무늬 사이 쉬는 시간) · `move` · `speedMul`. **무늬**: `id` · `weight` · `cooldown` · `range` · `run`.

**놀라는 것**
- 등장 2.2초 동안은 맞지 않는다. 첫 단계에 `enter` 가 있으면 그것도 맞지 않는 채로 돈다. 기절은 0.35초로 줄고, 밀려나지 않는다. 기절·빙결이 무늬를 끊지도 않는다.
- **기절 틈.** 우두머리와 정예는 기절 · 빙결이 풀린 뒤 2초(`e.lockImmune`) 동안 새 기절 · 빙결을 받지 않는다. 그동안 걸면 작은 `'resist'` 연출만 나고(0.3초에 한 번), 냉기는 얼음이 되지 못한 채 서리로 남는다. 피해 · 둔화 · 넉백은 그대로 든다. 걸려 있는 기절 · 빙결은 다시 걸어도 늘지 않는다(여럿이 번갈아 걸어 묶어 둘 수 없다: 우두머리는 한 번에 많아야 0.35초 · 0.4초, 정예는 처음 건 길이까지). 기절로 묶는 패 · 재주는 이 틈을 셈에 넣는다. 닭이 제풀에 걸린 기절(돌진하다 벽에 박힌 어지럼, 대장을 잃은 무리의 굳음)은 이 틈을 세우지도 않고 틈에 막히지도 않는다.
- `guard(b, damage, by, element, world, from)` 은 직접 맞은 피해에만, 닭 · 수식어의 막기보다 먼저 돈다(3.9 의 정면 방패와 같은 규칙: 손님 기기에서도 돌아서 읽기만 한다).
- 한 방에 단계를 건너뛰지 못한다. 체력은 다음 경계(`until × 최대 체력`)에서 멈추고, 우두머리의 다음 틱에 단계가 바뀐다. 바뀔 때 돌던 무늬·울음·그 우두머리의 장판이 다 걷히고 `bossPhase` 연출이 난다. 그 뒤 `enter` 가 맞지 않는 채로 돌거나, 없으면 1초 멈춘다.
- `enter` 는 단계가 바뀐 틱에는 아직 한 줄도 돌지 않는다(제너레이터는 다음 틱부터 돈다). 그래서 `bark` 같은 첫 줄의 일은 한 틱 뒤에 보인다.
- `ctx.charge` 의 판정 폭은 `width / 2 + 4`(기본 `width` 는 몸 지름)이고, 몸이 움직이기 전 자리에서 본다. 돌진하는 동안은 몸통 박치기(`touch`)가 쉰다(3.9). 전조의 선도 그 폭으로 그려진다.
- 무늬는 재사용 · 거리 · 가중치로 고르고, 바로 앞의 무늬는 되도록 다시 고르지 않는다.
- 무늬는 제너레이터다. `yield 초` 로 기다리고, `yield* ctx.charge(…)` · `ctx.leap` · `ctx.crow` · `ctx.patternAndWait` · `ctx.moveTo` 로 끝날 때까지 기다린다. `charge` 는 선 전조(0.35초 이상), `leap` 은 떨어질 자리 원(공중 0.45초 이상)을 알아서 깐다. `crow` 는 모으는 동안 최대 체력의 5%(`cut`)를 맞으면 끊기고, 끊기면 1.4초 비틀거린다. 끊기면 통계 `crowCuts` 와 `bossCrowCuts` 가 함께 오르고, 끝까지 울면 그 우두머리의 울음 셈(`world.bossCrowsDone`, 싸움마다 0 부터)이 오른다.
- `enter` 와 무늬는 끝나야 한다. 엔진은 끝나지 않는 `enter` 를 15초, 무늬를 30초에서 끊고(개발판에서는 콘솔에 알린다) 다음으로 넘어간다. 끊긴 무늬가 울음을 모으던 중이면 울음도 함께 걷힌다(다 운 것으로 치지 않고, 새벽 띠도 비운다). 던지는 `enter` · 무늬 · `death` 도 개발판에서 알리고 끝난 것으로 친다 — 싸움은 멈추지 않지만 그 무늬는 빠진 것이니 고친다. 쓰러질 때는 `death` 를 돌리거나(8초가 넘으면 엔진이 끝낸다) 1.5초 멈춘 뒤, 남은 닭을 다 쓰러뜨린다. 그때 엔진이 낳은 알(`lay`)은 껍데기만 흩어지고 처치 · 낟알로 치지 않는다(알처럼 생긴 보통 닭은 다른 닭처럼 쓰러진다).
- `ctx.summonFlock(members, around?)` 는 부른 무리의 닭을 서열 차례로 돌려준다(맨 앞이 서열 0, 대장이 될 수 있는 닭이면 대장). 하나도 못 불렀으면 빈 배열이다.
- 어느 경에 나오는지는 경의 `bosses` 가 정한다. `act` 는 그 목록이 빌 때 쓰인다.
- 깊이가 우두머리 싸움에 얹는 것(6장의 깃발). 무늬를 짤 때 셈에 넣는다.
  - `bossCrows`(깊이 15): 25초 동안 울지 않은 우두머리는 무늬 하나를 마치고 숨을 고르기 전에 `ctx.crow({ charge: 3, damage: 16, radius: 380 })` 를 한 번 끼워 운다. 시계는 우두머리가 선 때, 그리고 `ctx.crow` 가 시작한 때와 끝난 때(다 울었든 끊겼든)에 다시 잰다. 제 무늬에 울음이 있으면 그만큼 덜 끼운다. `enter` 와 쓰러지는 연출 중에는 끼우지 않는다. id 가 `cheotdak` · `eomi` 인 우두머리는 끼우지 않는다.
  - `bossEscort`(깊이 10): 싸움 15초에 첫 무리, 그 뒤 30초마다 그 경의 무리 하나(길목 3 기준 예산, 대장 있음)가 온다. 우두머리가 맞지 않는 동안(등장 · `enter` · `setInvuln(true)` · 쓰러지는 연출)은 기다렸다가 풀리면 보낸다. 호위의 체력은 우두머리 싸움의 배율이 아니라 그 경 길목 3 의 닭 체력 배율(인원 · 깊이 포함)을 따른다. 우두머리가 쓰러지면 호위는 낟알 없이 흩어져 사라지고, 우두머리가 부른 닭(`summonFlock`)은 지금처럼 함께 쓰러진다. `eomi` 싸움에는 보내지 않는다.
  - `dawnLingers`(깊이 12): 다 운 자리에 원 110(우두머리는 160)의 불길이 5초 남는다(3.9).

**확인**

```ts
const { world, player } = guideWorld({ idle: false, spec: { objective: 'boss', kind: 'boss', bossId: 'kkokkodaegam' } });
player.iframes = 1e9;
const boss = world.getEnemy(world.combat.bossId)!;
expect(boss.defId).toBe('kkokkodaegam');
runTicks(world, 600, {}, () => !boss.boss!.invuln);
// 한 방에 단계를 건너뛰지 못한다: 경계(50%)에서 멈춘다
playerCtx(player).hit(boss, { damage: 1e7, raw: true });
expect(boss.hp).toBeCloseTo(boss.maxHp * 0.5);
runTicks(world, 1);
expect(boss.boss!.phase).toBe(1);
expect(countFx(world, 'bossPhase')).toBe(1);
// enter 는 다음 틱부터 돈다: 단계가 바뀐 틱에는 아직 대사가 없다
expect(boss.boss!.bark).toBeNull();
runTicks(world, 1);
expect(boss.boss!.bark?.ko).toBe('어허, 예가 어디라고.');
runTicks(world, 120);
expect(world.enemies.filter((x) => x.defId === 'bangadak').length).toBe(3);
```

돌진이 몸보다 먼저 닿는지는 맞은 피해를 하나씩 적어 본다.

```ts
// 맞을 때마다 받은 피해를 그대로 적으려고 바늘방석의 단단해지기를 끈다
player.stats.setMods('test', [{ stat: 'armor', mult: 0 }]);
runTicks(world, 600, {}, () => !boss.boss!.invuln);
const hits: number[] = [];
let seen = 0;
runTicks(world, 20 * 60, {}, () => {
  if (player.damageTaken > seen) hits.push(Math.round(player.damageTaken - seen));
  seen = player.damageTaken;
  player.hp = player.maxHp;
  return false;
});
expect(hits).toContain(16);
expect(hits).not.toContain(12);
```

### 3.12 소품

`src/content/props/jangjakdeomi.ts`

```ts
import { defineProp } from '@/sim/registry';

/** 장작더미. 길과 탄을 막는다. 부수면 엽전이나 홍시가 나오기도 한다. */
export default defineProp({
  id: 'jangjakdeomi',
  name: { ko: '장작더미' },
  rig: 'jangjakdeomi',
  rect: { w: 56, h: 30 },
  solid: true,
  hp: 24,
  drop: [
    { kind: 'coin', chance: 0.4, value: 2 },
    { kind: 'heal', chance: 0.08 },
  ],
});
```

**필드**: `rig` · `r`(원) 또는 `rect`(사각) · `solid`(길과 탄을 막는다) · `hp`(있으면 부서진다) · `drop`(부서질 때 굴리는 것) · `burst`(부서지면 터진다) · `onBreak`(부서진 뒤 한 번, 방장에서).

**놀라는 것**: 소품은 밤손님의 탄과 장판(`ctx.zone`)에 부서진다(`ctx.hitCircle` 같은 범위 피해는 소품을 치지 않는다). 닭의 탄은 막기만 한다.
`burst: { radius, enemyDamage, playerDamage, element?, status?, zone? }` 면 부서질 때 터진다: 둘레의 닭은 곧바로 `enemyDamage` × 길목 체력 배율을 맞고(스탯 없음, 밀려난다, 막기는 돈다), 밤손님은 0.45초 전조 원이 찬 뒤 `playerDamage` × 위협 배율을 맞는다. 둘레의 부서지는 소품도 `enemyDamage` 를 맞아 이어 터질 수 있다. `zone` 이 있으면 그 자리에 닭의 장판을 남긴다(`x` · `y` 는 무시). 그 장판은 밤손님만 친다. `zone.enemyDamage` 를 적으면 닭도 틱마다 그만큼(× 길목 체력 배율, 스탯 없음, 기운은 `zone.element`) 맞는다(`gireumtong.ts` 의 불길). 밤손님이 이 터짐 · 장판에 쓰러지면 진 까닭(`killedBy`)은 그 소품의 id 다. 터져서 쓰러진 닭은 소품을 부순 밤손님이 잡은 것으로 친다(출처 `{ kind: 'env', id: <소품 id> }`). `onBreak(prop, ctx)` 는 떨어뜨리기와 터짐 뒤에 돈다 — 그래서 이어 터진 통의 `onBreak` 가 먼저 불린다. `density` 는 백만 px² 당 개수다. 우두머리 싸움에서는 40%만 놓인다. 밤손님이 서는 자리 둘레 280, 우두머리 싸움이면 우두머리 자리 둘레 300 은 비워 둔다.

### 3.13 경

`src/content/biomes/jangteo.ts`

```ts
import { P } from '@/render/palette';
import { defineBiome } from '@/sim/registry';

/**
 * 장터. 파장한 장마당. 이경에 하나 더 둔 무대다: 같은 경의 무대가 여럿이면 판마다 하나를 고른다.
 * props 의 density 는 싸움터 넓이 백만 제곱 단위당 개수다. elites 가 비면 이 경에는 사냥 길목이 없다.
 */
export default defineBiome({
  id: 'jangteo',
  act: 2,
  name: { ko: '장터' },
  place: { ko: '파장한 장마당' },
  ground: 'alley',
  ambient: { night: P.night, fog: P.indigo, light: P.dawn },
  props: [{ prop: 'jangjakdeomi', density: 3 }],
  spawns: [{ enemy: 'bangadak', cost: 3, weight: 1 }],
  elites: [],
  bosses: ['kkokkodaegam'],
  arena: { w: [1400, 1700], h: [1000, 1200] },
  jangdan: 1,
});
```

**필드**: `act` · `place` · `ground`(바닥 그림) · `ambient`(밤 · 안개 · 빛의 색. `night` 는 어둠의 빛깔만 정하고 깊이는 모든 경이 같다. `depth`(0.3~0.62, 기본 0.44, 클수록 어둡다)를 적으면 그 경만 더 가라앉거나 밝아진다: 가장 어두운 삼경이 0.54) · `props` · `spawns`(`enemy` · `cost` · `weight` · `nodes` · `role` · `rank`) · `elites` · `bosses` · `arena`(가로 · 세로 범위) · `jangdan`(장단 0~4) · `line`(지도의 경 이름표 아래 한 줄. 34자 안. 없으면 경마다 정해 둔 줄).

**놀라는 것**
- 판은 그 경에 맞는 무대 가운데 하나를 고른다. 맞는 것이 없으면 가장 가까운 경의 무대를 쓴다.
- 무리 하나는 예산(4장)을 `cost` 로 나눠 짠다: 대장 하나(`role: 'minion'` 이 아니고 `noLeader` 가 아닌 것) + 졸개. `nodes` 는 그 경 안의 몇 번째 길목부터 몇 번째까지.
- `rank: 'heir'` 인 줄의 닭이 졸개로 뽑히면 그 첫 마리가 서열 1(대장 바로 아래, 대장 곁)에 선다. 대장이 쓰러지면 그 닭이 대장을 물려받는다.
- `elites` 가 비면 그 경에는 사냥 길목이 없다. 깊이 13(`eliteRaid`)의 정예 마실도 `elites` 가운데 하나(씨앗으로)를 부른다. 비면 오지 않는다.
- 변덕이 무리를 바꾼다(6장의 깃발): `twoLeaders` 는 넷 이상 무리의 서열 0 · 1 을 둘 다 대장으로 세우고(서열 1 이 `noLeader` 면 그 아래 첫 닭을 올린다), `lowestLeads` 는 무리를 짤 때 급(`fodder` → `grunt` → `heavy` → `elite`)과 체력이 낮은 줄부터 세운다. `noLeader` 인 닭은 맨 뒤다. `summonFlock` 처럼 줄을 직접 적어 부른 무리는 그 차례 그대로다.

**확인**

```ts
const { world } = guideWorld({ props: true });
expect(world.arena.biomeId).toBe('jangteo');
expect(world.arena.ground).toBe('alley');
expect(world.props.length).toBeGreaterThan(0);
expect(world.props.every((p) => p.defId === 'jangjakdeomi' && p.hp === 24)).toBe(true);
```

무리를 짜 보려면 `composeFlock(world, 12)`(`@/sim/director`).

### 3.14 사건

`src/content/events/doltap.ts`

```ts
import { defineEvent } from '@/sim/registry';

/** 돌탑. 값을 치르는 말, 운에 맡기는 말, 그냥 가는 말. 사건의 기본형. */
export default defineEvent({
  id: 'doltap',
  title: { ko: '길가의 돌탑' },
  body: [{ ko: '누가 쌓았는지 모를 돌탑이 서 있다.' }, { ko: '돌을 하나 얹고 빌면 들어준다고들 한다.' }],
  icon: { motif: 'mountain' },
  acts: [1, 2],
  choices: [
    {
      label: { ko: '엽전을 얹고 빈다' },
      hint: { ko: '반쯤은 들어준다' },
      cost: 10,
      outcome: [{ type: 'chance', p: 0.5, win: [{ type: 'card', suit: 'luck' }], lose: [{ type: 'heal', pct: 0.1 }] }],
      after: { ko: '돌탑이 조금 높아졌다.' },
    },
    {
      label: { ko: '돌을 하나 빼 간다' },
      hint: { ko: '체력을 조금 잃는다' },
      outcome: [
        { type: 'coins', add: 15 },
        { type: 'hurt', pct: 0.1 },
      ],
      after: { ko: '돌탑이 기우뚱했다.' },
    },
    { label: { ko: '그냥 지나간다' }, outcome: [] },
  ],
});
```

**결과**(`outcome`): `heal` · `hurt`(체력 비율) · `maxHp` · `coins` · `card`(`rank` · `suit` · `id`) · `loseCard` · `skillUp` · `weaponUp` · `mods`(판 끝까지, `note` 가 화면에 남는다) · `feathers` · `lore` · `fight`(`elite` · `enemy`) · `chance`(`p` 로 `win` 또는 `lose`. `winAfter` · `loseAfter`).

**말의 필드**: `label` · `cost`(엽전) · `needs: 'card'`(패를 한 장이라도 쥐어야 고를 수 있다) · `outcome` · `after`(고른 뒤 남는 한 줄).

**놀라는 것**
- 한 판에 같은 사건은 한 번만 나온다. `acts` 로 경을 고르고 `weight` 로 자주 나오게 한다. 꺼낼 사건이 떨어지면 그 길목은 보따리가 된다.
- `cost` 는 고르면 빠진다. 엽전이 모자라면 고를 수 없다. `needs: 'card'` 는 쥔 패가 없으면 닫힌다(`loseCard` 처럼 패를 내놓는 말에 단다). 판은 말마다 열렸는지를 `offer.open` 에 적고, 열린 말이 하나도 없으면 그냥 지나갈 수 있다. `hurt` 로는 쓰러지지 않는다.
- `fight` 의 `enemy: '<닭 id>'` 는 그 닭을 사냥 길목처럼 부른다(정예가 아니어도 그 닭이 사냥감이다). `enemy` 가 없고 `elite: true` 면 그 경의 정예, 둘 다 없으면 여느 싸움.
- `chance` 의 `winAfter` · `loseAfter` 는 걸린 쪽의 한 줄이다. 있으면 그 말의 `after` 대신 남는다(여러 `chance` 를 굴리면 마지막 것).
- 사건 길목은 지도를 지을 때 어느 사건이 나올지 씨앗으로 정해 둔다(`MapNode.eventId`, 망루 특전이 미리 보인다). 그 사이 같은 사건을 다른 데서 보았으면 들어설 때 다시 고른다.
- `feathers` · `lore` · `fight` 는 무리 전체에 한 번, 나머지는 이 기기의 밤손님마다 든다. `lore` 는 카운터 `lore:<id>` 를 올린다.

- 고르기는 두 걸음이다. `run.eventChoose(i)` 가 결과를 굴려 들이고(`offer.resolved` · `after` · `gains` 에 남는다), `run.eventDone()` 이 읽고 넘어간다. `fight` 결과의 싸움은 `eventDone()` 뒤에 선다.
- 확률(`chance`)은 판의 씨앗 · 경 · 길목 · 고른 말 번호로 굴린다. 같은 판에서 같은 말을 고르면 늘 같은 쪽이 나온다. 양쪽을 다 보려면 `rollOutcomes` 에 씨앗을 바꿔 넣는다(아래).

**확인**: 판을 하나 세우고, 다음 길목을 사건으로 바꿔 들어간다(`openEventNode`). 판에는 사건을 골라 여는 문이 없어서, 나올 사건은 판이 고른다. 시험 전용 폴더에 사건을 하나만 두면 그것이 나온다.

```ts
const config: RunConfig = {
  seed: 'guide',
  mode: 'story',
  depth: 0,
  whims: [],
  players: [{ slot: 0, name: '시험', charId: 'gosumdochi', local: true }],
  metaMods: [[]],
  perks: [[]],
  unlocked: [],
};
```

```ts
const run = Run.create(config, { seenStory: () => true });
expect(run.phase).toBe('map');
```

```ts
// 다음 길목 하나를 사건으로 바꿔 들어간다. 등록된 사건이 돌탑 하나라 돌탑이 나온다
expect(openEventNode(run)).toBe('doltap');
const p = run.world.players[0];
p.hp = p.maxHp;
// 엽전이 10닢 없으면 첫 말은 고를 수 없다
expect(run.eventChoose(0)).toBe(false);
expect(run.eventChoose(1)).toBe(true);
expect(p.coins).toBe(15);
expect(p.hp).toBe(p.maxHp - 12);
const done = run.offer;
expect(done?.kind === 'event' && done.gains).toEqual([
  { type: 'coins', n: 15 },
  { type: 'hurt', n: 12 },
]);
// 결과를 읽고 넘어간다. 결과에 fight 가 있었다면 여기서 싸움이 선다
expect(run.eventDone()).toBe(true);
expect(run.phase).toBe('map');
```

```ts
const choice = Events.get('doltap').choices[0];
// 판 안의 굴림은 판의 씨앗 · 경 · 길목 · 말 번호로 정해진다. 양쪽을 다 보려면 씨앗을 바꿔 가며 직접 굴린다
const seen = new Set<string>();
for (let s = 0; s < 40; s++) for (const o of rollOutcomes(choice.outcome, new Rng(s))) seen.add(o.type);
expect([...seen].sort()).toEqual(['card', 'heal']);
```

### 3.15 이야기와 도감

`src/content/story/st-jangteo.ts`

```ts
import { defineStory } from '@/sim/registry';

/** 이경에 처음 들어설 때. 이야기꾼의 목소리로, 줄마다 40자 안, 다섯 줄까지. */
export default defineStory({
  id: 'st.jangteo',
  when: 'act:2',
  lines: [{ ko: '장이 파한 마당에 닭 발자국만 어지럽다.' }, { ko: '좌판 밑에서 누가 낮게 헛기침을 했다.' }],
});
```

`src/content/lore/lo-bangadak.ts`

```ts
import { defineLore } from '@/sim/registry';

/** 방아닭을 30마리 잡으면 도감에 열린다. 'kill:<닭 id>' 는 판 진행 층이 적는 카운터다. */
export default defineLore({
  id: 'lo.bangadak',
  title: { ko: '방앗간 소문' },
  lines: [{ ko: '방앗간 주인은 닭을 믿고 마실을 다녔다.' }, { ko: '돌아와 보니 쌀은 다 찧어져 있었다.' }, { ko: '쌀만 찧은 것은 아니었다.' }],
  when: { counter: 'kill:bangadak', gte: 30 },
});
```

**놀라는 것**
- `intro` · `act:N` · `boss:<id>` · `char:<id>` 토막은 판이 스스로 찾아 띄운다. `dawn:N` · `win:N` 은 판이 끝난 뒤 굴의 통계를 아는 게임 층이 `storyDue` 로 찾는다. 같은 때의 토막이 여럿이면 아직 안 본 첫 것이 나온다.
- 도감 조각은 카운터가 차면 굴에서 열린다(`settle`, `src/meta/progress.ts`). 사건의 `lore` 결과로 열려면 조건을 `{ counter: 'lore:<id>', gte: 1 }` 로 둔다.
- `order`(이야기 · 도감 조각 · 업적)는 도감과 업적 장에 늘어서는 차례다. 작은 수가 앞, 없으면 맨 뒤에 id 차례로 선다.
- `boss:eomi` 토막은 숨은 우두머리 어미를 넘긴 뒤다. 어미 길목이 열릴 때의 두 줄(`omen:eomi`)은 판 진행 층에 있다(`OMEN_LINES`).

**확인**

```ts
expect(storyDue('act:2', () => false)).toBe('st.jangteo');
```

```ts
const d = freshSave(0);
d.counters['kill:bangadak'] = 30;
// settle 의 둘째 값은 업적을 이룬 때로 적힐 시각(ms)이다. 시험에서는 아무 수나 준다
expect(settle(d, 1).lore).toEqual(['lo.bangadak']);
```

### 3.16 변덕

`src/content/mutators/baegopeun.ts`

```ts
import { defineMutator } from '@/sim/registry';

/** 배고픈 밤. 켜면 닭이 빨라지고 깃털을 더 받는다. 변덕(whim)의 기본형. */
export default defineMutator({
  id: 'baegopeun',
  kind: 'whim',
  name: { ko: '배고픈 밤' },
  desc: { ko: '닭이 빨라진다. 깃털을 더 받는다.' },
  detail: [{ ko: '닭의 걸음 +15%' }, { ko: '깃털 +15%' }],
  bounty: 0.15,
  apply(mods) {
    mods.enemySpeed *= 1.15;
  },
});
```

`kind: 'depth'` 는 깊이 `depth` 이상에서 저절로 켜지고(낮은 깊이부터 차례로 쌓인다), `kind: 'whim'` 은 고른 것만 켜진다. `apply` 는 `RunMods` 를 고친다.

**필드**: `kind` · `depth` · `bounty` · `detail` · `apply` · `unlock`(변덕만. 업적 id. 이루기 전에는 떠나기 화면에서 잠겨 있고 판에도 켜지지 않는다. 오늘 밤 판은 예외).

**놀라는 것**
- 엔진이 직접 읽는 것: `enemyDamage` · `enemySpeed` · `crowSpeed` · `xp` · `coins` · `healing` · `extraAffixes` · `eliteChance` · `playerMods`. 판 진행 층이 배율에 넣는 것: `enemyHp` · `bossHp` · `spawnRate`.
- `flags` 는 엔진이 아는 이름만 듣는다. 목록은 `RUN_FLAGS`(`src/sim/run/run.ts`)이고, 다른 이름은 아무도 읽지 않는다(검사가 막는다). 켜는 법은 `mods.flags.<이름> = true` 하나다. 무엇을 하는지는 6장의 표.
- 깃발은 판 진행 층이 싸움마다 `CombatSpec.mods` 로 싸움터에 넘기고, 엔진은 `world.mods.flags` 에서 읽는다. 시험에서는 `simWorld({ spec: { mods } })` · `guideWorld({ spec: { mods } })` 로 켠다.
- 수치 한쪽만 고치는 깃발이 많다. 짝이 되는 수치는 `apply` 에서 함께 고친다: 한 우물은 `skillSlots −3` 을, 무거운 전대는 `coins *= 2` 를, 울음 잔치는 `crowSpeed *= 1.4` 를 `apply` 가 넣는다.
- `bounty` 는 켠 변덕끼리 더해져 깃털 배율에 붙는다. 불리하면 +, 유리하면 −.
- 오늘 밤 판은 날짜 씨앗으로 `bounty > 0` 하나와 `bounty === 0` 하나를 저절로 켠다(`dailyWhims`, `src/meta/runs.ts`). 잠긴 변덕도 나올 수 있고, 그 판을 이겨도 풀리지 않는다.

**확인**

```ts
const { mods, bounty } = buildRunMods(0, ['baegopeun']);
expect(mods.enemySpeed).toBeCloseTo(1.15);
expect(bounty).toBeCloseTo(0.15);
```

깃발을 켠 싸움은 `buildRunMods` 가 낸 `mods` 를 그대로 `guideWorld({ spec: { mods } })` 에 넘겨 세운다. 깃발마다 켜고 끈 싸움을 견주는 본보기는 `tests/sim/flags.test.ts` 에 있다.

### 3.17 살림

`src/content/upgrades/jangdokdae.ts`

```ts
import { defineMetaUpgrade } from '@/sim/registry';

/** 장독대 · 몸 줄의 뿌리. 값은 round5(20 × 1.62^r) 를 표로 적었다(meta.md §3). 2시간이면 1~3단계를 든다. */
const COST = [20, 30, 50, 85, 140, 225, 360, 585, 950, 1535];

export default defineMetaUpgrade({
  id: 'jangdokdae',
  name: { ko: '장독대' },
  desc: { ko: '어느 밤손님으로 나가도 체력이 는다.' },
  detail: [{ ko: '단계마다 최대 체력 +5. 10단계까지' }],
  icon: { motif: 'moonjar' },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  mods: (n) => [{ stat: 'maxHp', add: 5 * n }],
  at: [0, 0],
});
```

**필드**: `maxRank` · `cost(rank)`(rank 0 부터, **다음 단계**의 값) · `currency`(`feathers` | `eggs`) · `mods(rank)`(지금 단계의 **합계**) · `perk` · `requires` · `at`(강화판의 열 · 행).

**놀라는 것**: `perk` 는 판 진행 층이 아는 이름만 듣는다(`PERKS`). 2단계부터는 `startCard:2` 처럼 단계가 붙어 넘어간다(`perk: 'scout'` 이고 rank 2 면 `scout:2`).

| 특전 | 하는 일 |
|---|---|
| `extraChoice` | 단계가 오를 때 고를 것 +1 |
| `startCard:n` | 판을 열 때 풀린 피 n 장 |
| `startCoins:n` | 판을 열 때 엽전 25 × n |
| `shopDiscount:n` | 장 값 −8% × n (40% 까지) |
| `restBoost` | 쉼터에서 채우는 몫이 는다 |
| `actHeal:n` | 우두머리를 넘긴 뒤 채우는 몫 +0.15 × n (`ACT_HEAL_STEP`, 바탕 `BOSS_HEAL` 0.5) |
| `scout:n` | 1: 지도의 우두머리 길목에 그 우두머리가 보인다. 2: 사냥 길목의 정예 · 사건 길목의 사건 이름까지 (`run.scout`) |
| `startSkill:n` | 밤손님의 `startSkill` 이 n 단계 올라 선다 (없으면 아무것도 안 한다) |
| `startWeapon` | 시작 연장이 2단계로 선다 |
| `interest:n` | 장에 들어설 때 가진 엽전의 10% × n, n × 15 닢까지 (`interestOn`, `INTEREST_RATE` · `INTEREST_CAP`). 장 고르기의 `gains` 에 적힌다 |
| `startKkut` | 판을 열면 풀린 열끗 셋 가운데 하나를 고르는 반닫이가 먼저 열린다. 넘길 수 있다 |

**확인**

```ts
expect(upgradeMods({ 'jangdokdae': 2 })).toEqual([{ stat: 'maxHp', add: 10 }]);
```

### 3.18 업적

`src/content/achievements/ach-bangadak.ts`

```ts
import { defineAchievement } from '@/sim/registry';

/** 방아닭 100마리. unlock 으로 이 업적을 가리킨 콘텐츠(고슴도치)가 함께 풀린다. */
export default defineAchievement({
  id: 'ach.bangadak',
  name: { ko: '방앗간 주인' },
  desc: { ko: '방아닭을 100마리 잡는다.' },
  goal: { counter: 'kill:bangadak', gte: 100 },
  reward: { feathers: 30 },
});
```

**필드**: `goal`(`{ counter, gte }`) · `reward`(`feathers` · `eggs`) · `hidden` · `order`(업적 장의 차례. `docs/plan/meta.md` 4장의 무리 차례대로 1부터. 새 업적은 그 무리의 끝 번호 뒤에 끼우고 뒤의 것을 민다).

업적은 `unlock` 으로 그 업적을 가리킨 밤손님 · 연장 · 재주 · 패 · 우두머리를 함께 푼다(6장).

**확인**

```ts
d.counters['kill:bangadak'] = 100;
const gains = settle(d, 2);
expect(gains.achievements).toEqual(['ach.bangadak']);
expect(gains.unlocks).toEqual(['gosumdochi']);
expect(gains.feathers).toBe(30);
expect(isOpen(Characters.get('gosumdochi'), new Set(gains.unlocks))).toBe(true);
```

### 3.19 도우미

여러 파일이 같이 쓰는 작은 함수들. 이름이 `_` 로 시작해 등록되지 않으니 쓰는 파일에서 `import` 한다(`import { lv, roll } from './_lib';`). 어느 것도 엔티티를 직접 고치지 않고 `ctx` 의 메서드와 `ctx.mem` · `e.data` 만 쓴다. 돌아가는 예는 `tests/content/helpers.test.ts` 에 함수마다 있고, 설계서의 것을 그대로 옮긴 본보기(패 넷 · 먹물통 · 공기놀이 · 싸움닭 · 양반닭 · 새벽잡이 조각 · 굶는 밤)가 `tests/content/_verify/` 에 시험(`verify.test.ts`)과 함께 있다.

**모두**(`src/content/_lib/common.ts`. `cards` · `weapons` · `skills` 의 `_lib` 가 다시 내보낸다)

| 함수 | 하는 일 |
|---|---|
| `ar(ctx, r)` | 반지름에 `area` 스탯을 곱한다. `hitCircle` · `enemiesIn` 에 쓴다(`zone` 에는 쓰지 않는다) |
| `hasStatus(e, id)` · `crowing(e)` · `massOf(e)` | 상태이상이 걸렸나 · 울음을 모으는 중인가 · 정의의 무게 |
| `gate(ctx, key, id, 초)` | 닭 하나마다 따로 도는 재사용. 그 닭에게 초 안에 다시 부르면 `false` |
| `alive(ctx, id)` | id 로 적어 둔 닭을 다시 찾는다. 쓰러졌으면 `null`. 틱을 넘겨 닭을 기억할 때는 객체 대신 id 를 적는다 |
| `later(ctx, 초, fn)` · `due(ctx)` | 예약과 실행. 예약을 쓰면 `update`(또는 `onTick`) 첫 줄에서 `due(ctx)` 를 부른다. 길목이 바뀌면 예약도 사라진다 |
| `dashBack(ctx, 초, n = 1)` | 회피 칸을 n 채운다. 이 출처에서 초에 한 번까지. 칸이 가득이면 `false` 이고 시계도 쓰지 않는다 |
| `mark(ctx, key, zone)` · `marks(ctx, key)` · `markAt(ctx, key, x, y, pad?)` | 깐 장판을 적어 둔다 · 아직 켜진 것들(`{ x, y, r, until, id }`) · 그 자리를 덮는 것(`pad` 를 주면 가운데에서 `pad` 안). `r` 과 `until` 은 엔진이 `area` · `duration` 을 곱한 값이다. 「웅덩이 위에 또 뿌리면」 「구름은 10개까지, 40 안에는 하나」: `const s = mark(ctx, 'pud', ctx.zone({ … }))`, `if (marks(ctx, 'z').length >= 10 \|\| markAt(ctx, 'z', x, y, 40)) return` |
| `enemyEvery(e, ctx, key, 초)` | (`_lib/clock.ts`) 닭 하나의 주기 시계. 처음 부르면 `false` |

`hasStatus` · `crowing` · `massOf` · `clamp` 는 엔티티만 읽으니 닭 쪽(`EnemyCtx`)에서도 `@/content/_lib/common` 에서 가져다 쓴다. `ctx.buff` 는 남은 시간을 읽어 주지 않는다. 「켜진 동안」 무엇을 하려면 끝나는 시각을 `ctx.mem` 에 따로 적는다(`_verify/cards/dokkaebigamtu.ts`).

**패**(`src/content/cards/_lib.ts`)

| 함수 | 하는 일 |
|---|---|
| `lv(ctx, x)` | 고정 양(피해 · 보호막 · 회복)을 레벨 · 깊이 · 인원에 맞춰 키운다. 레벨 1 · 초경 · 혼자면 `x` 그대로 |
| `holds(player, cardId)` | 그 패를 한 장이라도 쥐었나 |
| `roll(ctx, p)` | 패가 굴리는 확률은 전부 이것으로. 쌍륙을 쥐면 두 번 굴린다 |
| `again(ctx, e, id, 세기, 길이, 겹?)` | 이미 계산된 세기로 상태이상을 다시 건다(스탯을 두 번 곱하지 않게 미리 나눈다) |
| `flock(ctx, ev)` | 방금 대장을 잃은 무리의 산 닭들(40마리까지, 새 배열) |
| `moonPhase(ctx)` · `moonBright(ctx, w)` · `fullMoon(ctx)` | 달 차오름 0..1 · 보름 앞뒤 w 초 안인가 · 보름이 되는 틱에 한 번 `true`(처음 부르면 `false`, 공산명월이면 12초마다) |
| `moonVoice(ctx)` · `MOON_VOICE` | 「보름.」을 말할 차례가 이 출처인가. 쥔 달 기운 가운데 차례가 가장 앞인 것만 `true` |

**연장**(`src/content/weapons/_lib.ts`. 위의 `lv` · `holds` · `roll` · `flock` 도 다시 내보낸다)

| 함수 | 하는 일 |
|---|---|
| `bonus(ctx, e, x, element)` | 덧붙는 피해. 다시 곱하지 않고(`raw`) 손잡이도 부르지 않는다(`noProc`) |
| `aimAt(ctx, 최소, 최대)` | 겨눈 자리 `{ x, y, d }`. 거리를 최소와 `최대 × range` 사이로 자른다 |
| `heldFor(ctx)` · `stillFor(ctx)` | 쏘기를 누르고 있은 초 · 서 있은 초. 한 틱에 여러 번 불러도 한 번만 센다 |
| `mine(ctx, projId)` | 이 밤손님이 쏜, 아직 날고 있는 그 탄들(새 배열. 0.1초에 한 번을 넘겨 부르지 않는다) |
| `capped(ctx, key, n)` | 1초 안에 n 번까지 `true`. 연쇄 효과의 상한 |
| `extraShots(ctx)` · `shotMul(ctx)` | 다발(`multishot`)을 반올림한 덤 발 수 · 탄이 없는 연장의 피해 배율 `1 + 0.15 × 덤 발`. `volley` 를 쓰지 않는 연장이 읽는다(던지는 연장은 덤 발을 겨눈 자리 둘레 60 에 흩어 던진다) |

**재주**(`src/content/skills/_lib.ts`. 달 셋도 다시 내보낸다)

| 함수 | 하는 일 |
|---|---|
| `lead(e, t)` | t 초 뒤 그 닭이 있을 자리 |
| `biggest(ctx, x, y, r, filter?)` · `densest(ctx, 사거리, r, skip?)` | 원 안에서 최대 체력이 가장 큰 닭 · 사거리 안 가까운 8마리 가운데 제 둘레 `ar(r)` 에 닭이 가장 많은 닭. 제 그릇을 써서, 부른 쪽이 들고 있는 `ctx.enemiesIn` 결과를 덮어쓰지 않는다 |
| `flockMates(ctx, flockId, x, y, r)` | 원 안의 그 무리 닭(24마리까지) |
| `mine(ctx, allyId)` · `moving(ctx)` | 이 밤손님의 그 아군들 · 밤손님이 걷고 있나 |
| `soon(ctx, 초, cooldown?)` | 이번 재사용을 초로 줄인다. `cooldown` 을 주면 그 값과 `skillHaste` 로 셈하고, 안 주면 남은 대기를 읽는다 |
| `again(ctx)` | 재사용을 통째로 돌려받는다(곧 다시 나간다) |

**우두머리**(`src/content/bosses/_kit.ts`)

| 함수 | 하는 일 |
|---|---|
| `daze(ctx, 초, bark?)` | 틈. 멈춰 서서 `'stun'` 몸짓으로 초 동안 비틀거린다. `yield* daze(…)` |
| `ahead(pick, patterns)` · `reserve(id)` · `first(ctx, key?)` | 첫 무늬 · 우선 무늬. 엔진이 무늬를 고를 때마다 `pick(ctx)` 를 먼저 묻고, 무늬(`BossPattern`)나 스크립트를 내면 그것을 돌린다. 끼어든 무늬도 제 `cooldown` 을 지킨다. 따로 무늬가 없는 우선 무늬의 자리는 `reserve(id)` 로 둔다. `first` 는 이 단계에서 처음 부를 때만 `true` |
| `hold(ctx, 초, each?)` · `step(gen, each)` · `beat(t, 주기)` | 기다리는 동안 틱마다 `each(t)` · 엔진 도우미(`ctx.crow` · `ctx.charge` 같은 것)를 한 틱씩 돌리며 `each(t)`. `t` 는 흐른 초(첫 틱 0) · `t` 가 주기의 배수를 막 넘은 틱에 `true`. 「전조 0.9초 동안 세 번 긁는다」: `step(ctx.charge(a, { windup: 0.9, … }), (t) => { if (t < 0.9 && beat(t, 0.3)) ctx.fx('dust', b.x, b.y); })` |
| `relay(ctx, key, 주기, lay)` · `relayReset(ctx, key)` | 이어 깔기. 처음 부르면 곧바로, 그 뒤 주기마다 `lay()` |
| `mound(ctx, x, y, 빠르기[, e])` | 흙무덤 걸음(`'burrow'` 몸짓으로 그쪽으로). 곁닭에게는 `EnemyCtx` 와 `e` 를 준다 |
| `stuck(x0, y0, b, 거리)` · `mates(world, defId)` · `bossOf(world)` | `ctx.charge` 뒤에 불러 `거리 − 40` 도 못 달렸으면 박힌 것 · 그 id 의 산 닭들 · 지금 우두머리(없으면 `null`) |
| `trail(b)` · `trailAt(b, d)` | 지나온 자취를 적고, 뒤로 d 만큼의 자리를 읽는다(꼬리 · 뒤따르는 곁닭) |
| `ray(world, sx, sy, 각, r0, 길이, 가림)` | 볕살이 가림(원 · 네모)이나 벽에 끊기는 길이 |
| `perches(world)` | 홰 다섯 자리. 소품 · 벽에서 80 떨어진 빈자리로 옮겨 준다 |

- 「단계 1 첫 무늬 첫울음, 그 뒤 w 1 · cd 16」은 무늬 하나로 쓴다: `const CROW = { id: 'cheotureum', weight: 1, cooldown: 16, run }`, `patterns: ahead((c) => (first(c) ? CROW : null), [TTANG, NALGAE, CROW])`. 감싼 무늬는 끝날 때 제 `cooldown` 을 `b.data` 에 적고, 엔진이 아직 재사용 중인 무늬를 고르면 쓸 수 있는 다른 무늬(자리 · 재사용 중 · 사거리 밖은 뺀다)로 바꿔 돌린다. 그래서 첫 무늬로 돈 첫울음도 16초 동안은 다시 나오지 않는다.
- 남는 어긋남: `ahead` 가 끼어든 차례의 원래 무늬(엔진이 고른 것)는 돌지 않았어도 엔진이 그 무늬에 `cooldown` 을 건다.
- 엔진은 방금 쓴 무늬를 거푸 고르지 않는다. 무늬가 하나뿐인 단계에서는 `reserve` 자리가 한 번 끼어든다(곧바로 끝난다).
- 도우미가 `b.data` 에 적는 칸은 `kit_` 로 시작한다. `data` 에는 숫자만 담긴다.

**서열**(`src/content/enemies/_flock.ts`)

| 함수 | 하는 일 |
|---|---|
| `leaderOf(e, world)` | 그 닭의 무리 대장(없으면 `null`) |
| `flockWatch(e, ctx)` | 0.2초마다 무리 소식: `'led'`(대장이 그대로 있다) · `'lost'`(방금 사라졌다) · `'none'`(계속 없다) · `'crowned'`(새 대장이 섰다). 처음 부르면 `'led'` 나 `'none'` |
| `sinceLost(e, ctx)` | 대장을 잃은 지 몇 초(잃은 적 없으면 `Infinity`) |
| `flockmates(e, world, r)` | 반지름 안의 같은 무리 닭 |
| `free(e)` | 지금 걸음을 덮어써도 되는가. 걷거나 서 있다(전조 · 공격 · 울음 · 등장 · 기절 · 빙결 중이면 `false`) |

## 4. 수가 자라는 법

콘텐츠에는 초경, 혼자, 깊이 0 기준의 수를 적는다. 엔진이 길목마다 곱한다. 값은 `src/sim/run/scaling.ts` 가 정본이다(아래는 그 사본).

| 경 | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| 길목 닭 체력 (`CHICKEN_HP`) | ×4 | ×12 | ×38 | ×110 | ×480 |
| 우는 닭 체력 상한 (`CROWER_HP`, 정예 빼고) | ×1.6 | ×2.5 | ×5 | ×12 | ×24 |
| 우두머리 · 곁닭 체력 (`ACT_HP` × `BOSS_HP`) | ×2 | ×3.4 | ×5.4 | ×6.72 | ×11.52 |
| 닭의 피해(위협, `ACT_DAMAGE`) | ×1 | ×1.4 | ×2.2 | ×4.4 | ×7 |
| 우두머리 싸움의 닭 피해 (위 값 × `BOSS_DAMAGE`) | ×1.3 | ×1.82 | ×2.86 | ×4.84 | ×5.6 |
| 닭의 걸음 | ×1 | ×1.035 | ×1.07 | ×1.105 | ×1.14 |
| 무리 예산(길목 0, `ACT_BUDGET`) | 10 | 19 | 28 | 39 | 52 |

- 닭 체력에는 길목마다 × (1 + 0.05 × 길목 번호), 무리 예산에는 + 3 × 길목 번호가 더 붙는다. 사냥 길목의 표적 정예는 체력에 경마다 `MARK_HP`(director.ts, ×0.4 · ×0.45 · ×0.6 · ×0.55 · ×0.4)를, 정예 마실의 정예는 `RAID_HP`(×0.4 · ×0.45 · ×1.5 · ×3 · ×4.5)를 더 곱한다.
- 우는 닭(울음 공격을 가진 정예 아닌 닭)은 싸움의 배율이 `CROWER_HP` 줄(길목 · 깊이 · 인원 몫 포함)을 넘으면 그 줄을 쓴다. 울음은 그 경의 구성이 몰아 쏘면 끊겨야 하기 때문이다(enemies.md).
- 함께하기: 한 명 늘 때마다 닭 체력 +55%, 우두머리 체력 +70%, 무리 예산 +40%.
- 끝없는 밤: 오경 뒤로 경마다 체력 ×1.5, 피해 +2.8, 무리 예산 +9.
- 섬멸 길목의 무리 수는 경마다 4 · 5 · 6 · 8 · 10 이다(director.ts `PURGE_WAVES`).
- 깊이·변덕은 `RunMods`(3.16)로 그 위에 곱한다.
- 콘텐츠가 고정 피해를 닭 체력에 맞춰 키워야 하면 `ctx.hpMul`(지금 길목의 체력 배율)을 읽는다. 닭이 설계 기준(`ACT_HP`)보다 더 질겨진 몫(깊이 · 변덕 · 인원 · 가팔라진 경 곡선)만 따라가려면 `ctx.hpMul / ctx.baseHpMul` 을 쓴다(패의 `lv` 가 그렇다).

**기준값** (초경)

| 무엇 | 값 |
|---|---|
| 밤손님 | 체력 100 · 걸음 190 · 치명타 5% × 1.5 · 줍는 범위 70 |
| 연장 | 1단계에 혼자 있는 닭에게 1초 20~30. 5단계는 그 2.2배 안팎 |
| fodder · grunt · heavy · elite | 체력 8–16 · 24–45 · 60–120 · 380–560 / 낟알 1 · 3 · 7 · 40 / 예산 `cost` 1 · 3 · 6–8 · (정예는 사냥 길목에 따로 나온다) |
| 우두머리 | 체력 2400–4600 (예시 꼬꼬대감은 2200) |
| 닭 몸집(`look.size`) | 병아리 14–18 · 암탉 26–32 · 장닭 34–42 · 정예 48–64 · 우두머리 110–220 |

더 자세한 표는 `docs/plan/` 의 설계서(`arsenal.md` · `skills.md` · `cards.md` · `enemies.md` · `bosses.md`)에 있다.

## 5. 그림과 소리 붙이기

콘텐츠는 그림을 이름으로만 가리킨다. 이름에 맞는 그림이 없어도 게임은 돌아간다.

| 무엇 | 필드 | 그리는 곳 | 이름이 없으면 |
|---|---|---|---|
| 닭 · 우두머리 몸 | `look: ChickenLook` | 부품을 조립해 그린다(`src/render/look.ts` 의 몸 · 볏 · 꼬리 · 눈 · 부리 · 무늬 · 장신구 · 기운) | 그림 파일이 따로 없다 |
| 밤손님 몸 | `CharacterDef.rig` | `src/render/rigs/creatures/<rig>.ts` | 두건 쓴 그림자로 그리고, 개발 서버 콘솔에 `[render] creature 리그가 없다: <rig>` 를 한 번 |
| 손에 든 연장 | `WeaponDef.held` | `src/render/rigs/weapons/<held>.ts` | 대신 그림 + `[render] held 리그가 없다` |
| 소품 | `PropDef.rig` | `src/render/rigs/props/<rig>.ts` | 대신 그림 + `[render] prop 리그가 없다` |
| 아군 | `AllyDef.rig` | `src/render/rigs/allies/<rig>.ts` | 대신 그림 + `[render] ally 리그가 없다` |
| 우두머리 덧그림 | `BossDef.overlay` | `src/render/rigs/bosses/<overlay>.ts` | 덧그림 없이 `look` 만(알리지 않는다) |
| 탄 | `ProjectileDef.look: BulletLook` | 모양(`shape`) · 색 · 심 · 꼬리(`trail`) · 빛 · 돌기 | 그림 파일이 따로 없다 |
| 장판 | `ZoneSpec.visual` | `telegraph`(순수 전조) · `fire` · `frost` · `poison` · `shock` · `shadow` · `moon` · `wind` · `ink` · `dawn` · `slam` · `beam` · `heal` · `web` | 타입이 막는다 |
| 연출 | `ctx.fx(kind, x, y, opts)` | 기본 목록은 `CORE_FX`(`src/sim/types.ts`). 새 연출은 `src/render/fx/<파일>.ts` 에서 `defineFx` | 대신 그림 + `[fx] 등록되지 않은 연출 '<kind>'` |
| 도안 | `icon: { motif, variant, tint }` | `src/render/icons/motifs/` 의 `defineMotif`. 이름 목록은 `docs/plan/motifs.md` | 물음표로 그리고, 검사가 실패한다 |
| 바닥 | `BiomeDef.ground` | `src/render/ground/` 의 `yard` · `alley` · `hatchery` · `grove` · `sunroot` | `yard` 로 그린다(알리지 않는다) |
| 발사음 | `WeaponDef.sound ?? id` | `src/audio/sounds/<파일>.ts` 의 `defineSound` | 기본 소리 `shot` |
| 그 밖의 소리 | `ctx.fx('sfx', x, y, { str: 이름 })` | 같은 곳 | 소리 없이 지나간다 |

- 리그 파일은 그 폴더에 두면 파일 이름으로 실린다. `export default` 하거나 `export const rig`.
- 색은 `src/render/palette.ts` 의 `P` 에서 고른다. 더운 색(주홍 · 감 · 새벽)은 닭의 것, 찬 색(청자 · 옥 · 도깨비불 · 얼음)은 밤손님의 것, 치자색은 주울 것. 밤손님의 탄은 찬 색, 닭의 탄은 더운 색만 쓴다.
- 패 · 재주 도안의 `tint` 는 기운 색(`SUIT_COLOR`): 불 `P.wisp` · 서리 `P.ice` · 벼락 `P.violet` · 독 `P.venom` · 그림자 `P.shade` · 달 `P.moon` · 바람 `P.jade` · 복 `P.gardenia`.
- 바닥마다 어울리는 `ambient` 는 `GROUND_AMBIENT`(`src/render/ground/index.ts`)에 있다.
- 몸이 어두운 닭(`palette.body` 가 `P.henBlack` 처럼 거의 검은 색)도 다른 닭처럼 먹선(`P.ink`)을 두른다. 몸의 윗면에 달빛 띠가 서고, 무늬에는 재를 조금만 섞는다. 잿빛 선을 따로 적을 까닭은 없다. 다른 선이 꼭 필요하면 `palette.outline` 을 적는다.
- 연출의 칸(`ctx.fx` 의 `opts`)은 연출마다 뜻이 다르다(`CORE_FX` 의 주석). 자주 쓰는 것: `'text'` 는 `str` · `s`(글 크기 배율, 기본 1, 0.6~2.2) · `c`(색) · `id`(따라다닐 밤손님의 자리), `'ember'` 는 `a` 를 주면 그쪽으로 불티가 날린다(없으면 제자리에서 피어오른다), `'resist'` 는 기절 틈에 막힌 자리의 작은 고리(`s` = 크기), `'explode'` 는 `s` = 반지름이고 `n: 0` 이면 바닥에 그을음을 남기지 않는다(잦은 작은 터짐에 쓴다). 화상 · 독의 틱 피해는 닭을 번쩍이게 하지 않고 큰 닭에만 옅게 비친다(작은 닭은 숫자만 뜬다).

## 6. 해금 · 카운터 · 특전 · 깃발

**해금**: `unlock: '<업적 id>'` 를 단 밤손님 · 연장 · 재주 · 패 · 우두머리는 그 업적을 이루기 전까지 고르기와 판에 나오지 않는다(`isOpen`, `src/sim/run/offers.ts`). 다른 종류는 잠글 수 없다. 업적을 이루면 굴의 `settle` 이 그 업적을 가리킨 것을 전부 푼다.

**카운터**: 업적 · 도감의 조건은 굴의 통계 카운터다. 이름이 `max:` 로 시작하면 가장 큰 값만 남고, 나머지는 판마다 더해진다. 한 번도 적힌 적 없는 `max:` 카운터는 조건을 채우지 못한다.

| 적는 곳 | 이름 |
|---|---|
| 엔진(`src/sim`) | `usurps` · `max:usurpChain` · `crowCuts` · `bossCrowCuts` · `revives` · `set:<족보 id>` |
| 판 진행 층(`src/sim/run/run.ts`) | `coins` · `cards` · `chests` · `events` · `awakens` · `bossKills` · `eliteKills` · `boss:<id>` · `kill:<닭 id>`(깨진 알은 세지 않는다) · `lore:<id>` · `max:level` · `max:act` · `max:endless` · `max:cardsHeld` · `max:noHitBoss` · `quietCheotdak` · `max:awakensRun` · `max:whimsWon` · `coopWins` |
| 굴(`src/meta`) | `runs` · `kills` · `wins` · `dawns` · `char:<id>` · `win:<밤손님 id>` · `weapon:<연장 id>`(그 연장으로 이긴 판) · `max:depthWon` · `daily` · `playSeconds` · `earned:feathers` · `earned:eggs` · `max:account` · `max:mastery` · `max:mastery:<id>` · `max:upgrades` · `max:seen` · `max:roster` · `max:setKinds` · `max:dailyStreak` · `lostTo:<닭 · 우두머리 id>` |

새로 더한 것의 뜻: `usurps` 잡은 대장닭의 수 · `max:usurpChain` 한 무리에서 잡은 대장의 가장 늦은 대(처음 선 대장이 1대, 그 자리를 물려받은 닭이 2대 …. `twoLeaders` 로 함께 선 두 대장은 같은 대라, 둘 다 잡아도 1대다. `onUsurp` 의 `ev.usurp` 도 이 값) · `quietCheotdak` 첫닭이 한 번도 다 울지 못한 채 쓰러진 판 +1 · `max:awakensRun` 한 판에서 연 각성 · 비기의 수 · `max:whimsWon` 이긴 판에 켠 변덕의 수 · `coopWins` 밤손님 둘 이상으로 이긴 판 +1 · `max:roster` 이겨 본 밤손님의 수 · `max:setKinds` 한 번이라도 맞춘 족보의 가짓수 · `max:dailyStreak` 오늘 밤 판을 하루도 빠짐없이 한 날 수(그 판의 씨앗에 적힌 날짜 = 판을 연 기기의 날짜로 센다, 지든 이기든) · `lostTo:<id>` 진 판의 `killedBy`. `playSeconds` 는 초로 쌓이고 업적 장은 시간으로 읽는다.

콘텐츠의 `ctx.counter` 는 이 통계가 아니다(3.4). 콘텐츠가 통계 카운터를 올리는 길은 `ctx.count(key, n)` 하나다(3.4). 그 이름도 업적 · 도감의 조건이 될 수 있다.

**특전**(`MetaUpgradeDef.perk`)과 **깃발**(`RunMods.flags`)은 엔진이 아는 이름만 듣는다. 목록은 `PERKS` · `RUN_FLAGS`(`src/sim/run/run.ts`). 새 이름이 필요하면 그 이름을 읽는 코드를 함께 더한다. 특전이 하는 일은 3.17 의 표.

**숨은 우두머리 어미**: 끝 우두머리 첫닭을 한 번도 다 울지 못하게 하고(`world.bossCrowsDone === 0`) 넘긴 판에서, `eomi` 가 풀려 있으면 오경 지도 끝에 어미 길목이 하나 더 붙는다(끝없는 밤에는 붙지 않는다). 이야기 `omen:eomi` 두 줄 뒤 곧장 싸움이 선다(함께하기는 이야기 없이 곧장). 거기서 쓰러져도 이긴 판이다(`won: true` · `killedBy: 'eomi'`).

깃발은 `apply(mods) { mods.flags.<이름> = true }` 로 켠다. 싸움 엔진이 읽는 것은 `COMBAT_FLAGS`(`src/sim/mods.ts`)에도 적혀 있다.

| 깃발 | 누가 | 하는 일 |
|---|---|---|
| `fewerChoices` | 판 진행 | 단계가 오를 때 고를 것 −1 (둘까지) |
| `noRestHeal` | 판 진행 | 쉼터에서 체력을 채울 수 없다 |
| `costlyShop` | 판 진행 | 장 값 ×1.5 |
| `extraHunt` | 판 진행 | 경마다 사냥 길목 +1 |
| `crowStubborn` | 싸움 | 우는 닭이 맞으면 울음이 (피해 / 최대 체력) × 0.75 깎인다(평소 1.5). 우두머리 `crow` 의 `cut` 문턱은 그대로 |
| `dawnLingers` | 싸움 | 울음이 다 울린 자리에 닭의 장판: 원 110(우두머리 160) · 0.45초 전조 · 4초 · 1초에 한 번 8(싸움의 피해 배율을 곱한다). 맞는 쪽 `kind` 는 `'zone'` |
| `bossEscort` | 싸움 | 우두머리 싸움 15초부터 30초마다 무리(3.11) |
| `eliteRaid` | 싸움 | `kind: 'fight'` · 길목 번호 2 이상에서 진행도가 처음 0.4 를 넘을 때(버티기는 남은 시간 60%) 경의 정예 하나가 수식어 하나를 달고 무리를 끌고 온다. 한 싸움에 한 번. 잡으면 `eliteKills` |
| `bossCrows` | 싸움 | 25초 동안 울지 않은 우두머리가 무늬 뒤에 운다(3.11) |
| `quickHeir` | 싸움 | 대장을 잃은 무리가 0.8 → 0.4초 굳고, 1.6 → 0.9초에 물려받는다(`QUICK_PROMOTE_DELAY`) |
| `dawnQuick` | 싸움 | 울음 끊기 길목의 거짓 새벽이 다 운 울음 3번 → 2번에 온다 |
| `twoLeaders` | 싸움 | 넷 이상 무리의 서열 0 · 1 이 대장. 어느 대장이 쓰러져도 무리가 굳고, 살아 있는 닭이 셋 이상이면 대장이 둘이 되게 다음 서열이 물려받는다. 대장 기질(`eliteChance`)은 대장마다 굴린다 |
| `lowestLeads` | 싸움 | 무리를 짤 때 급 · 체력이 낮은 줄부터 세운다(3.13) |
| `noFodderXp` | 싸움 | `tier: 'fodder'` 의 낟알 0, 다른 급 ×1.3 |
| `crowBounty` | 싸움 | 울음이 끊길 때마다(울던 닭이 쓰러질 때, 우두머리의 `crow` 가 끊길 때) 그 자리에 엽전 3 · 낟알 5 |
| `skillEcho` | 싸움 | 재주의 `cast` 가 나간 0.3초 뒤 같은 `cast` 를 한 번 더(같은 ctx · mem). 재사용은 다시 돌지 않고 `onSkill` 은 한 번. 그 사이 재주가 바뀌면 메아리는 흩어진다. 메아리의 `cast` 안에서는 `ctx.echo` 가 `true` 이고 `refund` · `refundSelf` · `addCoins` · `count` 가 아무 일도 하지 않는다(한 번만 할 `mem` 셈은 `ctx.echo` 를 보고 건너뛴다). `cast` 가 없는 재주(재사용 0)를 쥔 동안은 판의 보정 `'echo'` 로 `skillPower` +60% |
| `noShops` | 둘 다 | 싸움: 엽전을 주우면 엽전 대신 낟알(값 × 2 × `xpGain`)이 팀에 든다. 엽전 · `coins` 알림은 오르지 않는다. 지도: 장 길목이 모두 쉼터가 된다(판 진행. 지도 모양은 그대로) |
| `allSilence` | 판 진행 | 지도의 싸움 길목 목표가 모두 울음 끊기(`silence`) |
| `doubleBoss` | 둘 다 | 경의 우두머리 길목에 그 경의 다른 우두머리가 하나 더 정해진다(`MapNode.bossNext` · `CombatSpec.bossNext`). 첫째가 쓰러지고 `NEXT_BOSS_WAIT`(2초, `director`) 뒤 둘째가 같은 싸움터에 선다. 사이에 회복 · 보상은 없고, 보상(고르기 · 회복)은 끝에 한 번. 깃털 · 황금알은 우두머리마다 센다. 둘째에게 져도 첫째는 잡은 것으로 센다(`bossKills` · `boss:<id>` 도). 그 경에 우두머리가 하나뿐이면 아무것도 안 한다 |
| `blindCards` | 판 진행 | 단계 올림 · 보상 · 보따리의 패가 한 급 올라(피 → 띠, 띠 → 열끗, 풀린 것이 있을 때만) 뒷면으로 깔린다(`offer.blind`). 기운과 급만 보이고 고르면 뒤집힌다. 장은 엎지 않는다 |
| `quickNight` | 게임 | 싸움 동안 게임 고리가 화면 한 장에 1.5 틱(`QUICK_NIGHT_PACE`)을 민다. 시뮬레이션의 틱은 그대로라 같은 씨앗이면 같은 판이다. 함께하기에서는 방장의 싸움 주문서를 손님도 받는다 |
| `shortActs` | 판 진행 | 경마다 우두머리 앞 열이 7 → 4(`MAP_COLS` → `SHORT_MAP_COLS`). 마지막 열은 그대로 쉼터 · 장. 사냥 길목은 셋째 열 대신 둘째 열부터 하나만 선다(보통은 하나나 둘, `extraHunt` 면 하나 더) |
| `heavyPurse` | 싸움 | 가진 엽전 20 마다 판의 보정 `'purse'` 로 걸음 −1%, −30% 까지. 엽전이 어디서 바뀌든 다음 틱에 맞춘다 |

수는 엔진에서 이름 붙은 상수로 가져다 쓸 수 있다: `CROW_SHAVE_STUBBORN`(`damage`) · `DAWN_LINGER`(`enemies`) · `ESCORT_FIRST` · `ESCORT_EVERY` · `RAID_AT` · `RAID_FROM_NODE` · `TWO_LEADERS_MIN`(`director`) · `BOSS_CROW` · `BOSS_CROW_EVERY`(`boss`) · `QUICK_PROMOTE_DELAY`(`flocks`) · `NO_FODDER_XP_MUL` · `NO_SHOPS_XP_PER_COIN` · `CROW_BOUNTY_COINS` · `CROW_BOUNTY_XP`(`pickups`) · `PURSE_STEP` · `PURSE_MAX_STEPS` · `ECHO_DELAY` · `ECHO_POWER`(`players`).

## 7. 보내기 전에

- [ ] 파일 하나에 `defineXxx` 하나, `export default`. 목록 파일은 건드리지 않았다.
- [ ] id 는 영문 소문자로 시작하고, 가리킨 id(탄 · 닭 · 패 · 업적 · 소품 · 우두머리)가 다 있다.
- [ ] 화면 글은 `{ ko: '…' }`, 길이 제한 안, 쓰지 않는 말 · 이모지 · 줄표 · 말줄임표 없음. `desc` 는 하는 일만, 수치는 `detail` 에.
- [ ] `detail` 의 수와 코드의 수가 같다. 수는 스탯 적용 전, 초경 기준.
- [ ] 닭의 공격마다 전조가 있다(`windup >= 0.35`, `script` 는 직접 깐 전조).
- [ ] 돌진하는 닭은 `touch: 0`, `touch` 가 있는 우두머리의 `ctx.charge` 는 `width` ≥ 몸 지름 + `speed / 30`(3.9).
- [ ] 재주가 제 재사용을 돌려받을 때 `ctx.refundSelf(초)`(또는 `ctx.refund(초, ctx.source.id)`)를 불렀다. id 없는 `ctx.refund(초)` 는 모든 재주를 돌려준다.
- [ ] 범위 피해의 반지름에 `ctx.stat('area')` 를 곱했다. `p.damage` 를 두 번 곱하지 않았다.
- [ ] `Math.random` · `Date.now` 대신 `ctx.rng` · `ctx.time`. 탄의 `update` 는 `p.seed` 만.
- [ ] 엔티티를 직접 고치지 않고 `ctx` 의 메서드를 불렀다.
- [ ] 색은 `P` 에서, 더운 색은 닭 · 찬 색은 밤손님 · 치자색은 주울 것.
- [ ] 도안 이름이 `docs/plan/motifs.md` 에 있다. 리그 · 소리 · 연출 이름이 없으면 그 사실을 알려 두었다.
- [ ] `testkit` 으로 한 번 돌려 보았다(쏜다 · 맞는다 · 전조가 먼저 · 단계가 바뀐다). 시험 전용 정의는 `tests/content/_<이름>/` 에 두었다(2.1).
- [ ] `npm run typecheck` · `npm test` · `npm run build` 가 통과한다.
