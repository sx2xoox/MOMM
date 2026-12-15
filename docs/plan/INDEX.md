# 콘텐츠 설계서 길잡이

`docs/plan/` 의 설계서를 한곳에서 보는 쪽지다. 숫자, 문서마다의 한눈 요약, 엔진이 받아 주어야 할 이름 전부, 그리고 여럿이 나눠 만드는 차례를 적는다.
id 와 화면 글은 각 설계서가 기준이다. 이 쪽지와 설계서가 다르면 설계서를 따르고 이 쪽지를 고친다.

## 0. 숫자

전부 설계서에서 센 값이고, 목표와 같다. 같은 종류 안에서 겹치는 id 는 없다.

| 종류 | 수 | 문서 | 짜임 |
|---|---|---|---|
| 밤손님 | 8 | arsenal §4 | 처음부터 1(족제비) · 잠김 7 |
| 연장 | 24 | arsenal §5 | 시작 연장 8 · 잠김 16. 단계 4 + 각성 1 |
| 재주 | 24 | skills §4–11 | 기운 8 × 3. 열림 10 · 잠김 14. 단계 5 + 비기 1 |
| 패 | 96 | cards §5–12 | 기운 8 × 12(피 5 · 띠 4 · 열끗 2 · 광 1). 잠김 30 |
| 족보 | 24 | cards §13–14 | 기운 족보 16(기운마다 3장 · 6장) · 이름 족보 8 |
| 닭 | 40 | enemies §3–7 | 경마다 8 |
| 정예 | 10 | enemies §8 | 경마다 2 |
| 수식어 | 14 | enemies §9 | |
| 경 | 5 | enemies §10 | 초경 닭장 마을 · 이경 통닭 골목 · 삼경 알무덤 · 사경 계림 · 오경 부상 |
| 소품 | 19 | enemies §11 | 그림(`src/render/rigs/props`)은 19개 다 있다 |
| 밤손님 쪽 아군 | 11 | arsenal §7 · skills §12 | 연장 쪽 3 · 재주 쪽 8 |
| 우두머리 | 12 | bosses §2–13 | 경마다 2 · 끝 `cheotdak` · 숨은 `eomi`(경 0) |
| 곁닭 | 13 | bosses §14.3 | 우두머리가 부르는 닭. 경의 무리 표에는 없다 |
| 탄 | 65 | arsenal §6 · skills §13 · cards §15 · enemies §2 · bosses §14.1 | 밤손님 쪽 40(`p.*` 39 · `cp.shard`. `p.pebble` · `p.firecan` 은 파일이 있어 고쳐 쓴다) · 닭 쪽 25(있는 9 · 새것 16) |
| 깊이 | 20 | meta §1 | `gipi01`–`gipi20` |
| 변덕 | 18 | meta §2 | 어려움 · 비킴 · 너그러움. 전부 업적으로 열린다 |
| 살림 | 32 | meta §3 | 다섯 줄: 몸 7 · 손 8 · 발 5 · 셈 7 · 꾀 5 |
| 업적 | 90 | meta §4 | 숨김 23. 54개가 잠긴 것 86을 연다(meta §5.1) |
| 이야기 토막 | 38 | story §2 | intro 1 · char 8 · act 5 · boss 12 · dawn 8 · win 4 |
| 길목의 사건 | 36 | story §3 | 길 위 17 · 초경 4 · 이경 4 · 삼경 4 · 사경 3 · 오경 4 |
| 도감 이야기 | 60 | story §4 | `l.01`–`l.60` |
| 이야기꾼의 화면 글 | 40 | story §5 | 진 판 12 · 이긴 판 6 · 여는 화면 10 · 경 이름표 5 + 1 · 길잡이 6 |

글자 수: 설계서의 「 」 글 3천여 개를 코드포인트로 세어 `tests/content/rules.test.ts` 의 한도(이름 10, 한 줄 34, detail 34 × 3, 한 마디 14, 닭 소개 34,
우두머리 칭호 16 · 등장 24 × 2, 사건 고를 말 16 · 귀띔 20 · 본문 40 × 3, 토막 · 도감 줄 40)와 맞춰 보았다. 넘는 글은 없다.

## 1. 문서마다 한눈에

**`roster.md` — 고정 명단.** 밤손님 8 · 연장 24 · 경 5 · 소품 19 · 아군 그림 8 · 닭 탄 9 · 우두머리 12 의 id 와 이름. 그림이 먼저 이 id 로 그려졌다.
id 는 바꾸지 않는다. 다른 설계서의 id 는 전부 이 명단과 맞는다. 명단의 아군 그림 가운데 `jangseung` · `wisp` · `saekki` · `banditbul` 은 아직 부르는 콘텐츠가 없다.

**`motifs.md` — 도안 목록.** 아이콘 도안 156개(변주까지 393장)와 다른 이름. 패 · 연장 · 재주 · 살림 · 업적 · 사건의 `icon.motif` 는 여기서 고른다.
설계서가 이름으로 적은 도안(살림 · 사건 등)과 연장 24 · 재주 24 의 id 는 전부 이 목록에 있다(본이름이거나 다른 이름).
재주 `bulkkonnori` 만 다른 이름(`bulkkotnori`)과 철자가 달라 본이름 `bulkkot` 을 적는다. 패의 도안은 말로 적혀 있어 만드는 사람이 표에서 고른다.

**`arsenal.md` — 밤손님과 연장.** 밤손님 8(회피의 꼴 · 버릇 · 고유 재주 · 시작 재주 · 숙련 연장 3 · 칭호는 meta §5.3), 연장 24(4단계마다 쏘는 법이 바뀌고,
각성은 패 한 장이 열쇠), 탄 26(`p.*`), 아군 3(`heosuabi` · `geurimja` · `dukkeobi_saekki`). 도우미 `src/content/weapons/_lib.ts`(§1).
각성 열쇠: 처음부터 있는 패 17 · 잠긴 패 7. 열쇠 13장은 연장 하나와 재주 하나를 함께 연다(§9). §8 은 초당 피해 어림과 조율할 곳.

**`skills.md` — 재주.** 옛 놀이 24개. 기운마다 셋, 열린 것 10 · 잠긴 것 14. 단계 5와 비기 하나(열쇠 패 24장은 전부 다르다).
아군 8(`paengi` · `sumeunbunsin` · `deungdukkeobi` · `chumkkun` · `dongchae` · `yeon` · `gulleongsoe` · `sajatal`), 탄 13. 도우미 `src/content/skills/_lib.ts`(§1:
`again` · `soon` 은 `refund` 로 재사용을 돌려주는 것이라 그대로 쓴다). §14 는 잠금, §16 은 조율할 곳.

**`cards.md` — 패와 족보.** 패 96과 족보 24. 기운마다 굴러가는 길이 하나다(불 번짐 · 서리 깨기 · 벼락 건너뛰기 · 독 쌓기 · 그림자 저주 · 달 재주 돌리기 ·
바람 밀기 · 복 엽전). 서열 패 14 · 울음 패 10 · 손해 패 6. 도우미 `src/content/cards/_lib.ts`(§1, 달의 식은 §2)를 연장 · 재주도 함께 쓴다.
탄 하나 `cp.shard`(§15). §16 은 각성 열쇠 후보(O 28 · △ 13 · × 7), §17 은 잠긴 30장.

**`enemies.md` — 닭과 싸움터.** 닭 40(경마다 8), 정예 10, 수식어 14, 경 5(무리 표 · 정예 · 우두머리 · 소품 · 싸움터 크기), 소품 19, 새 닭 탄 6.
닭 한 종에 생각 하나, 그 절반은 서열이나 울음에 걸었다. 도우미 `src/content/enemies/_flock.ts`. §12 는 무리가 섞일 때의 물음,
§13 은 에둘러 간 것과 바라는 것(바라는 것은 아래 2장에 옮겼다).

**`bosses.md` — 우두머리.** 열둘, 싸움마다 다른 일 하나(소싸움 · 솎아내기 · 둘 갈라 치기 · 뚜껑 벗기기 · 야바위 · 틈 내기 · 길 읽기 · 맞수 겨루기 ·
좁아지는 마당 · 속임수 연극 · 새벽과의 줄다리기 · 그늘 싸움). 단계 · 전조 · 틈 · 띠(`bar`, 도장은 한 글자) · 등장 두 줄 · 퇴장 · 소개 · 도감 · 혼잣말.
§13 은 숨은 어미가 나오는 조건, §14 는 새 탄 10 · 덧그림 리그 12 · 곁닭 13. 도우미 `src/content/bosses/_kit.ts`.

**`meta.md` — 굴.** 깊이 20(겹쳐 켜진다), 변덕 18, 살림 32(다섯 줄 나무), 업적 90, 풀림 지도(§5.1 이 잠금의 기준 표: 밤손님 7 · 연장 16 · 재주 14 ·
패 30 · 어미 1 · 변덕 18), 숙련(§5.3: 숙련 3 · 6 · 9 에 시작 연장, 12 · 15 · 20 에 칭호). 셈의 바탕(§0)은 판 한 시간 · 살림 180시간 안팎.

**`story.md` — 이야기와 사건.** 밑에 깔린 물음 하나(닭이 울어서 새벽이 오는가, 새벽이 와서 닭이 우는가). 토막 38(`when` 은 intro · char · act · boss · dawn · win),
사건 36(고를 말마다 얻는 것과 치르는 것), 도감 60(`{ counter, gte }` 로 열린다. 줄기 12개를 조각으로 따라간다), 이야기꾼의 화면 글 40.
id 의 숫자가 도감 순서다(§0). §6 은 엔진과 맞춘 것.

## 2. 엔진에 더할 것 (engine requests)

설계서(`arsenal` · `bosses` · `cards` · `enemies` · `meta` · `skills` · `story`)가 부르는데 지금 `src/sim/types.ts` 와 판 진행 층에 없는 것을 한곳에 모았다.
전부 덧붙이기다. 있는 필드의 뜻은 바꾸지 않는다. 줄마다 이름 · 꼴 · 뜻 · 부르는 곳을 적었다. 이것이 들기 전에 설계서가 쓰는 대신할 길도 함께 적었다.
1–4 는 새로 넣을 것, 5 는 콘텐츠가 부르는 새 id 전부(탄 · 덧그림 리그 · 아군 · 곁닭), 6 은 이미 있어서 설계서가 그대로 기대는 것, 7 은 엔진이 하지 않는 것이다.

### 1. 싸움 규칙 (`src/sim`)

1. **우두머리 · 정예의 기절 틈.** `damage.ts` 의 `applyStatus` 에서, 우두머리(`boss`)나 정예(`tier: 'elite'`)에게 걸린 기절(`STUN_CAP_BOSS` 로 자른 것)이나
   빙결(`FREEZE_TIME_BOSS`)이 풀리면 2.0초 동안 새 기절 · 빙결을 받지 않는다. `chillImmune` 과 같은 꼴의 칸 하나(`lockImmune`)를 둔다.
   받지 않는 동안은 상태이상 고리 대신 작은 버팀 표시를 낸다. 피해 · 둔화 · 넉백은 그대로 든다.
   까닭: 0.35초 기절도 여럿이 번갈아 걸면 우두머리 스크립트가 영영 멈춘다(쥐 난 다리 · 날벼락 · 청단 · 옥토끼 · 딱지치기 · 널뛰기 · 자치기 · 다듬이 방망이 · 말뚝 · 부채).
   함께하기 넷이면 거의 늘 그렇게 된다. 우두머리 문서의 틈과 전조 길이는 이 틈을 바탕으로 잡았다. 들기 전에는 패마다 우두머리 재사용을 따로 둔다(cards §3).
2. **`BossDef.guard?(b: Enemy, damage: number, by: Player | null, element: Element, world: WorldView): number`.** `EnemyDef.guard` 와 같은 약속이다.
   곧바로 맞은 타격에만 돌고, 순수 함수이고, `b.data` 를 읽지 않는다(손님 기기의 복제본에서도 돈다). 돌려준 값이 실제 피해다. 수식어의 `guard` 보다 앞에 돈다.
   쓰는 곳: 오골의 받아치기(bosses §9). 칼끝 앞 ±0.8 rad 안에 선 밤손님이 친 것만 0 으로 막는다. 들기 전에는 bosses §9 의 체력 문턱 대안을 쓴다.
3. **`PlayerCtx.addDash(n?: number)`.** 회피 칸을 n(기본 1)만큼 곧바로 채운다. 최대를 넘지 않는다. 쓰는 곳: 어둑시니(cards), 삵의 덮치기(arsenal), 숨바꼭질 5단계(skills).
   들기 전에는 `ctx.buff(key, [{ stat: 'dashCooldown', mult: 0.05 }], 0.1)` 로 대신하고, 무적이 이어 붙지 않게 셋 다 1.5~2.5초에 한 번으로 묶었다.
4. **회피 끄기.** 회피 횟수(밤손님 값 + `dashCharges`)가 0 이하면 회피 단추는 아무 일도 하지 않고 회피 칸도 그리지 않는다(묶인 발목, meta §2).
5. **`EnemyDef.quietDeath?: boolean`.** 켜진 닭은 쓰러질 때 kill fx 를 내지 않는다(`burst` 로 스스로 쓰러질 때도, 우두머리가 쓰러진 뒤 엔진이 걷을 때도).
   해알 · 해 껍데기 · 벗은 쪽 · 똬리 · 헛첫닭에 단다(bosses §15 2).
6. **우두머리가 다 운 울음 세기.** `BossCtx.crow` 가 crowRelease 를 낸 뒤 `bossRun.crowsDone += 1`. 우두머리의 `crow` 가 끊기면 카운터 `bossCrowCuts` +1(`crowCuts` 를 올리는 바로 그 자리).
7. **`PropDef` 가 부서질 때.** `onBreak?(prop, ctx: EnemyCtx)` 나 `burst?: { radius: number; enemyDamage: number; playerDamage: number; zone?: ZoneSpec }`.
   기름통이 이것 하나를 기다린다. 닭에게는 곧바로, 밤손님에게는 전조 0.45초짜리 원으로 들어간다(수치는 enemies §11 의 기름통 · §13-11).
8. **`SpawnEntry.rank?: 'heir'`.** 무리를 꾸릴 때 이 닭을 서열 1(물려받을 자리)에 둔다. 후계란 · 서자가 쓴다(enemies §13-12).
9. **사냥 길목의 정예 고르기.** 판 진행 층이 biome 의 `elites` 에서 씨앗으로 하나를 골라 `spec.eliteId` 에 넣는다. 지금은 늘 `elites[0]` 이다(enemies §13-13).
10. **정예의 머리표 숫자.** `EnemyDef.headNumber?: string` — `e.data` 의 이 열쇠 값을 머리 위 작은 숫자로 그린다(파루, enemies §13-14).
11. **재주 칸이 줄 때.** 재주 칸(`skillSlots`)이 줄어 든 재주 수보다 적어지면 든 재주를 떨구지 않는다. 그 판이 끝날 때까지 두고, 새로 들지만 못 한다(멍텅구리, cards §3).
12. **되살아나기와 부축의 회복.** `healing` 을 곱하지 않고 정해진 몫(50%)으로 일으킨다(굶는 밤, meta §2).

### 2. 판 진행 (`src/sim/run`)

1. **어미 길목**(bosses §13 · §15 1). `pickBosses` 는 어미를 지도에 미리 넣지 않는다. 첫닭 길목을 이겼을 때 `unlocked.has('eomi')` 이고 그 싸움의 `crowsDone` 이 0 이면
   그 자리에 어미 길목 하나를 이어 붙이고 이야기꾼 두 줄을 띄운다. 아니면 지금처럼 이긴 판으로 끝낸다.
   어미 길목에서 지면 판은 `won: true` 로 끝나고 `killedBy: 'eomi'` 가 남는다. 이것 없이 돌리면 어미는 풀린 뒤 늘 첫닭 뒤에 나온다.
2. **깃발** (`RunMods.flags`, `RUN_FLAGS` 에 이름을 더한다. 뜻은 meta §1 · §2)
   - `crowStubborn` (깊이 8): 맞은 울음닭의 울음 깎기 1.5 → 0.75. `damage.ts`.
   - `bossEscort` (깊이 10): 우두머리 싸움에 15초부터 30초마다 대장 있는 무리(길목 3 예산). 단계 바뀜 · 쓰러짐 연출 중엔 쉬고, 우두머리가 쓰러지면 낟알 없이 흩어진다. 어미 싸움 빼고. `director.ts`.
   - `dawnLingers` (깊이 12): `crowRelease` 뒤 그 자리에 원 110(우두머리 160) · 4초 · 초당 8 · 0.4초 전조 장판, 색 `P.dawn`. `enemies.ts`.
   - `eliteRaid` (깊이 13): `fight` 싸움, `nodeIndex ≥ 2`, 진행 0.4(버티기는 남은 시간 60%)에 biome 정예 무리, 수식어 하나, `eliteKills` 셈. `director.ts`.
   - `bossCrows` (깊이 15): 25초 동안 울지 않은 우두머리가 무늬 뒤에 `crow({ charge: 3, damage: 16, radius: 380 })`. `enter` · 죽음 연출 · 첫닭 · 어미 빼고. `boss.ts`.
   - `quickHeir` (깊이 16): `LEADER_DOWN_STUN` 0.4, `PROMOTE_DELAY` 0.9. `flocks.ts`.
   - `dawnQuick` (깊이 18): `DAWN_STEP` 1/2. `director.ts`.
   - `skillEcho` (한 우물): `cast` 가 나간 0.3초 뒤 같은 `cast` 를 한 번 더(같은 ctx · mem). 재사용은 다시 돌리지 않고 알림 훅은 한 번. `cast` 없는 재주면 판의 보정 `skillPower +0.6`.
   - `twoLeaders` (두 대장): 넷 이상 무리의 서열 0 · 1 이 대장. 살아 있는 닭이 셋 이상이면 대장 둘로 채운다. `flocks.ts`.
   - `noFodderXp` (알곡만): fodder 낟알 0, 다른 급 ×1.3. `pickups.ts`.
   - `allSilence` (울음 장): `fight` 길목의 목표를 늘 `silence`. `run.ts`.
   - `doubleBoss` (우두머리 둘): 경의 두 우두머리를 같은 싸움터에서 잇달아. 사이에 회복 · 보상 없음, 보상 고르기는 끝에 한 번. `run.ts`.
   - `lowestLeads` (뒤집힌 서열): 서열을 (급, 최대 체력) 낮은 순으로. `flocks.ts` · `director.ts`.
   - `blindCards` (엎어 둔 패): 고르기 · 보상의 패를 피 → 띠, 띠 → 열끗으로 올린다. 열끗과 광은 그대로. 올린 급에 남은 패가 없으면 그대로. 뒷면에 기운 색과 급 테두리만 보인다. 장은 그대로. `offers.ts` · 화면.
   - `quickNight` (빠른 밤): 싸움 동안 게임 고리가 화면 한 장에 1.5틱. 함께하기는 방장을 따른다. 게임 고리(`src/game/loop.ts`).
   - `heavyPurse` (무거운 전대): 판의 보정 `'purse'` = 걸음 −1% × floor(엽전 / 20), −30% 까지.
   - `noShops` (장 없는 밤): 장 길목 → 쉼터. 엽전 줍기 → 낟알 값 × 2. `map.ts` · `pickups.ts`.
   - `shortActs` (짧은 경): 우두머리 앞 열 7 → 4. `map.ts`.
   - `crowBounty` (울음 잔치): 울음이 끊길 때마다 그 자리에 엽전 3 · 낟알 5. `damage.ts` · `ctx.ts`.
3. **특전** (`PERKS` 에 이름을 더한다. meta §3)
   - `actHeal:n` (약탕기): 우두머리 뒤 회복 0.5 + 0.15n.
   - `scout:n` (망루): 1 우두머리를 지도에, 2 사냥 정예와 사건 이름도 지도에(지도를 만들 때 씨앗으로 미리 정한다).
   - `startSkill:n` (글방): 시작 재주가 1 + n 단계로.
   - `startWeapon` (대장간): 시작 연장이 2단계로.
   - `interest:n` (곗돈): 장에 들 때 엽전 `min(floor(coins × 0.1n), 15n)`.
   - `startKkut` (반닫이): 판을 열 때 열끗 셋 가운데 하나 고르기.
4. **카운터** (`MetaSave.counters`. 적는 곳과 때는 meta §4 표)
   - `quietCheotdak` (판 진행): 첫닭이 한 번도 다 울지 못한 채 쓰러질 때 +1. 어미 길목의 조건과 같은 때다(bosses §15 1).
   - `bossCrowCuts` (시뮬레이션): 우두머리의 `crow` 가 끊길 때 +1. `crowCuts` 를 올리는 바로 그 자리.
   - `max:roster` (굴): 판 결과를 반영한 뒤, `mastery[id].wins ≥ 1` 인 밤손님의 수.
   - `max:setKinds` (굴): 판 결과를 반영한 뒤, 값이 1 이상인 `set:<id>` 카운터의 수.
   - `max:awakensRun` (판 진행): 판이 끝날 때, 그 판에서 연 각성 · 비기의 수.
   - `max:dailyStreak` (굴): 오늘 밤 판을 마칠 때, 오늘까지 하루도 빠짐없이 오늘 밤 판을 한 날의 수(`daily` 기록의 날짜로 센다. 이기지 않아도 센다).
   - `max:whimsWon` (판 진행): 이긴 판이 끝날 때 켠 변덕의 수.
   - `lostTo:<id>` (굴): 진 판의 `killedBy` 가 그 id 이면 +1(`ach.byeongari` 가 `lostTo:byeongari` 를 본다).
   - `coopWins` (판 진행): 밤손님 둘 이상으로 이긴 판이 끝날 때 +1.
5. **오늘 밤의 변덕** (제안, meta §2). 오늘 밤 판은 날짜 씨앗으로 어려운 변덕 하나와 비킨 변덕 하나를 켠다. 잠긴 변덕도 나온다(맛보기). 이겨도 열리지는 않는다.

### 3. 정의에 더할 칸 (`src/sim/types.ts`)

1. **`MutatorDef.unlock?: string`.** 업적 id. 풀리기 전에는 굴의 변덕 고르기에 자물쇠로 보인다. `kind: 'depth'` 는 쓰지 않는다(깊이는 `max:depthWon` 으로 연다).
   변덕 18 의 여는 업적은 meta §5.1 의 변덕 표. 지금의 "`wins ≥ 1` 뒤에 변덕 화면이 열린다" 는 이것으로 바뀐다.
2. **`CharacterDef.titles?: [LText, LText, LText]`.** 숙련 12 · 15 · 20 의 칭호. 콘텐츠 검사는 `epithet` 처럼 14자.
3. **`CharacterDef.altWeapons` 를 셋으로.** 셋째(숙련 9)는 meta §5.3 표. `altWeaponSlots(level) = floor(level / 3)`.
4. **사건** (story §6)
   - `chance` 에 `winAfter?: LText` · `loseAfter?: LText`. 없으면 지금의 `after` 하나.
   - `EventChoice.needs?: 'card'`. 패가 없으면 그 고를 말을 흐리게 한다.
   - `{ type: 'fight'; elite?: boolean; enemy?: string }`. 금궤의 지기 · 서당의 훈장을 집어 부른다.
5. **도감** (story §6)
   - `StoryDef.order?: number` · `LoreDef.order?: number`. 들면 id 의 순번 숫자를 뗀다.
   - 이름표 `tale.bossEomi` 「어미, 도로 앉은 뒤」. `boss:eomi` 만 이것을 쓴다.
   - `BiomeDef.line?: LText`. 경 이름표 아래 한 줄. 들기 전에는 `ko.ts` 에 두고 `baseAct` 로 고른다.

### 4. 그림 · 화면 (`src/render` · `src/ui`)

1. `ZoneVisual` 에 `'gonu'`(고누판 무늬). 들기 전에는 `'web'` 을 `P.ice` 로 쓴다(skills §2).
2. `BulletShape` 에 `'ttakji'`(네모난 딱지). 들기 전에는 가까운 꼴로(skills, 딱지치기).
3. 아군 그림 `yeon` 이 주인까지 연줄을 긋는다(skills, 연날리기).
4. `Player.z`(뛴 높이)는 바라는 것일 뿐이다. 없으면 널뛰기는 그림자를 키웠다 줄이는 fx 로 보인다.
5. 화면 부탁(HUD): 달 패를 쥐면 재주 줄 옆 작은 달(cards §2) · 모으기 고리가 차는 틱의 번쩍임(활 4단계) · 여우의 꼬리 점 · 각성 칸의 잠긴 열쇠 표시 ·
   호랑이 한 방 눈금 · 부싯돌 열 눈금(arsenal §9) · 우두머리 · 정예의 기절 틈 표시(위 1-1).

### 5. 새 이름: 엔진과 그림이 받아야 하는 id

콘텐츠 파일이 이 이름을 부른다. 시험(`tests/content/rules.test.ts` 의 소스 검사)은 `proj:` · `spawn(` · `summon(` 에 적은 id 가 등록돼 있는지 본다.

**5.1 밤손님 쪽 탄** (`src/content/projectiles/p-<이름>.ts` · `cp-shard.ts`, `defineProjectile`)
- 연장 · 밤손님 26 (arsenal §6): `p.pebble`(있음, 고쳐 쓴다) · `p.arrow` · `p.cap` · `p.slug` · `p.gust` · `p.coin` · `p.cointoss` · `p.needle` · `p.wisp` · `p.boom` ·
  `p.inkblob` · `p.icicle` · `p.firefly` · `p.gourd` · `p.puff` · `p.smokering` · `p.smokecat` · `p.spark` · `p.tteok` · `p.sickle` · `p.club` · `p.stake` ·
  `p.foxorb` · `p.foxtwin` · `p.lamp` · `p.trap`(너구리의 덫).
- 재주 13 (skills §13): `p.firecan`(있음, 고쳐 쓴다) · `p.firetoss` · `p.bulkkot` · `p.bulti` · `p.go` · `p.iceshard` · `p.ttakji` · `p.gonggi` · `p.tuhosal` ·
  `p.biseok` · `p.yeon` · `p.yut` · `p.jegi`.
- 패 1 (cards §15): `cp.shard`.

**5.2 닭 쪽 탄** (`src/content/projectiles/eb-<이름>.ts`)
- 있는 것 9 (roster): `eb.pellet` · `eb.egg` · `eb.feather` · `eb.seed` · `eb.bone` · `eb.ember` · `eb.kernel` · `eb.shard` · `eb.ink`.
- 닭이 새로 쓰는 것 6 (enemies §2): `eb.oil` · `eb.sauce` · `eb.skewer` · `eb.quill` · `eb.wisp` · `eb.halo`.
- 우두머리가 새로 쓰는 것 10 (bosses §14.1): `eb.roll` · `eb.layegg` · `eb.lid` · `eb.broth` · `eb.garlic` · `eb.clove` · `eb.gust` · `eb.crescent` · `eb.scale` · `eb.ttakchong`.

**5.3 우두머리 덧그림 리그 12** (`src/render/rigs/bosses/<id>.ts`, `BossDef.overlay` 에 같은 이름. 폴더는 아직 없다. 그리는 것은 bosses §14.2)
`saebyeokjabi` · `alhalmeom` · `banban` · `gamasot` · `dalgyalgwisin` · `mujeongran` · `huindak` · `ogol` · `gyeryong` · `gajjabonghwang` · `cheotdak` · `eomi`.

**5.4 아군 11** (`src/content/allies/<id>.ts`, `defineAlly`. 그림은 `src/render/rigs/allies/<rig>.ts`)

| 아군 id | 그림(`rig`) | 부르는 것 | 그림 |
|---|---|---|---|
| `heosuabi` | `heosuabi` | 너구리의 고유 재주 | 있다 |
| `geurimja` | `geurimja` | 여우의 회피 | 있다 |
| `dukkeobi_saekki` | `dukkeobi_saekki` | 두꺼비의 고유 재주 | 있다 |
| `paengi` | `paengi` | 팽이치기 | 있다 |
| `sumeunbunsin` | `geurimja` | 숨바꼭질 | 빌린다 |
| `deungdukkeobi` | `dukkeobi_saekki` | 말뚝박기 | 빌린다 |
| `chumkkun` | `chumkkun` | 강강술래 | **새로** |
| `dongchae` | `dongchae` | 차전놀이 | **새로** |
| `yeon` | `yeon` | 연날리기 | **새로**(주인까지 연줄을 긋는다) |
| `gulleongsoe` | `gulleongsoe` | 굴렁쇠 | **새로** |
| `sajatal` | `sajatal` | 탈춤 비기 | **새로** |

명단의 아군 그림 `jangseung` · `wisp` · `saekki` · `banditbul` 은 부르는 콘텐츠가 아직 없다(지우지 않는다).

**5.5 곁닭 13** (`src/content/enemies/<id>.ts`, `defineEnemy`. 경의 무리 표에 올리지 않는다. xp 0. bosses §14.3)
`pumeunal` · `majial` · `wangnan` · `twiginjjok` · `beoseunjjok` · `ttukkeongjabi` · `heotgeot` · `gyeotal` · `munhasaeng` · `ttari` · `heotcheotdak` · `haeal` · `haekkeopdegi`.
우두머리가 빌려 쓰는 닭: `amtak` · `byeongari` · `ssiamtak` · `hwaechigi` · `baekbong` · `seonsori` · `dwitsori`.

### 6. 엔진에 이미 있는 것 (설계서가 그대로 기댄다)

엔진 손질(engine pass)로 들어온 칸이다. 설계서는 이것으로 적었고 예전의 에움길(`keep` · `boost` · `timed` · `flockOf` · `isDawnHit` · `watch` · `fallen` · `dashEdge` ·
체력을 되돌리는 보호막)은 남아 있지 않다. 고치지 않는다.
- `PlayerCtx.setMods(key, mods)`(판 내내, 저장에 실림) · `buff(key, mods, seconds)`(잠깐, 길목이 바뀌면 풀림) · `clearBullets(x, y, r)` · `act` · `hpMul`.
- `WeaponDef.hooks` · `SkillDef.hooks`(든 동안만 돈다. 순서는 밤손님 → 연장 → 재주 → 패 → 족보) · `WeaponDef.rateAt(level, awakened)`.
- `CardDef.modifyLast` · `SetDef.modifyLast`(남이 고친 값을 본 뒤에 돈다: 쌍륙 · 동짓달 긴 밤).
- `ProjectileDef.rehit`(같은 닭을 다시 맞히는 간격: 여우구슬).
- `KillEvent.enemyId` · `KillEvent.flockId`, `HurtEvent.kind` 와 `modifyHurt` 의 넷째 인자 `kind`(`'touch'` · `'bullet'` · `'zone'` · `'strike'` · `'dawn'` · `'env'`).
- `EnemyDef.guard` · `AffixDef.guard`(곧바로 맞은 타격의 피해를 고친다. 순수 함수).
- `AllyDef.tauntRange` · `AllyDef.tauntFilter`.
- 판 진행의 특전 `extraChoice` · `startCard[:n]` · `startCoins[:n]` · `shopDiscount[:n]` · `restBoost`, 깃발 `fewerChoices` · `noRestHeal` · `costlyShop` · `extraHunt`.
- 카운터 `runs` · `wins` · `dawns` · `kills` · `playSeconds` · `daily` · `coins` · `cards` · `chests` · `events` · `awakens` · `bossKills` · `eliteKills` · `usurps` · `crowCuts` ·
  `revives` · `boss:<id>` · `kill:<id>` · `lore:<id>` · `set:<id>` · `win:<charId>` · `char:<id>` · `max:level` · `max:act` · `max:endless` · `max:cardsHeld` ·
  `max:noHitBoss` · `max:usurpChain` · `max:depthWon`, 굴의 `earned:feathers` · `earned:eggs` · `max:account` · `max:mastery` · `max:mastery:<charId>` ·
  `max:upgrades` · `max:seen`.
- 토막의 `when`: `intro` · `char:<id>` · `act:<n>` · `boss:<id>` · `dawn:<n>` · `win:<n>`. 끝 우두머리 id 는 `cheotdak`, 숨은 우두머리는 경 0.
- `altWeaponSlots(level) = floor(level / 3)` (`src/meta/mastery.ts`). 정의의 `altWeapons` 가 셋을 담으면 숙련 9 가 셋째를 연다(3장 3).

### 7. 엔진이 하지 않는 것 (설계서가 에둘러 간 것)

바라지 않는다. 설계서는 아래를 쓰지 않고 적었다. 새 콘텐츠도 이것에 기대지 않는다.
- 뛴 높이 `Player.z`: 널뛰기의 뜀은 무적과 그림자 fx 로 보인다(위 4-4).
- 콘텐츠가 밤손님을 옮기기: 순간이동 · 도약 고유 재주는 없다. 회피에 붙는 일은 `onDash` · `onDashEnd` 가 한다.
- 줍는 것과 낟알 떨구기: 복 기운은 `addCoins` 와 스탯으로만 판을 굴린다.
- 울음 게이지와 자리 물려받기를 직접 고치기: 피해 · 기절 · 빙결과 대장 쓰러뜨리기로만 건드린다.
- `ProjectileDef.onHit` 에서 치명타였는지 알기: "치명타가 나면" 으로 갈리는 연장 동작은 없다.
- 닭에서 닭으로 튀는 탄: 엽전 · 제기 · 공기는 맞은 자리에서 새 탄을 쏘아 잇는다. `bounce` 는 벽과 소품에만.
- 닭 쪽 콘텐츠가 울음을 시작하기(`EnemyCtx` 에 `crow` 가 없다): 뒷소리의 받아 울기는 `dawnHot` 장판으로 흉내 낸다(enemies §13-1).

## 3. 나눠 만들기

한 묶음은 6~12개이고, 한 사람이 한 묶음을 맡는다. 글과 수만 옮기면 되는 묶음(업적 · 도감 · 토막 · 깊이 · 변덕 · 살림)은 가벼워서 한 사람이 둘셋을 맡아도 된다.
묶음 안의 파일은 서로만 기대고, 묶음 밖으로는 "먼저" 칸에 적은 것만 기댄다. 각 묶음은 `npm run typecheck` · `npm test` · `npm run build` 를 지나야 끝난 것이다.

### 3.0 차례와 시험의 문

시험이 등록부를 맞춰 보므로 합치는 차례가 정해진다.
- **업적이 하나라도 들면** 모든 `unlock` 이 있는 업적을 가리켜야 한다. 업적 90은 AC1–AC8 이 따로 쓰되 한 번에 합치고, 그 뒤에 `unlock` 을 단 콘텐츠를 합친다.
  그 전에 합치는 콘텐츠는 `unlock` 을 적어 두어도 검사되지 않는다.
- `awaken.requires`(연장 · 재주)는 패가 있어야 한다 → 패 다음.
- 밤손님의 `weapon` · `altWeapons` · `startSkill` 은 연장 · 재주가 있어야 한다 → 맨 뒤.
- 족보의 `need.cards` 는 패가 있어야 한다. 경의 `spawns` · `elites` · `bosses` · `props` 는 닭 · 우두머리 · 소품이 있어야 한다.
- 토막의 `boss:<id>` · `char:<id>` 는 우두머리 · 밤손님이 있어야 한다. 사건의 `card` · `lore` 결과는 패 · 도감이 있어야 한다.
- 소스 검사: `proj:` · `spawn(` · `summon(` 에 적은 id 는 같은 합치기 안에 있거나 먼저 있어야 한다.
- 살림의 `requires.id` 는 다른 살림을 가리킨다 → 살림 32는 U1–U3 이 따로 쓰되 한 번에 합친다.

물결: **0** 엔진 · 그림 · 도우미 → **1** 패 · 업적 · 도감 · 깊이 · 변덕 · 살림 · 닭 · 소품 → **2** 족보 · 연장 · 재주 · 우두머리 · 사건 → **3** 밤손님 · 경 · 토막.
물결 안의 묶음은 서로 기다리지 않는다.

### 3.1 엔진 · 그림 (물결 0, `src/sim` · `src/meta` · `src/render` · `src/ui`)

| 묶음 | 항목 | 곳 |
|---|---|---|
| E1 싸움 규칙 (11) | 2장 1의 1–8 · 10–12 (기절 틈 `lockImmune`, `BossDef.guard`, `addDash`, 회피 끄기, `quietDeath`, `crowsDone` · `bossCrowCuts`, `PropDef.onBreak`/`burst`, `SpawnEntry.rank`, `headNumber`, 재주 칸이 줄 때, 부축 회복) | `src/sim/damage.ts` · `ctx.ts` · `enemies.ts` · `boss.ts` · `arena.ts` · `world.ts` · `players.ts` · `flocks.ts` · `types.ts` |
| E2 깃발 · 싸움 쪽 (11) | `crowStubborn` · `bossEscort` · `dawnLingers` · `eliteRaid` · `bossCrows` · `quickHeir` · `dawnQuick` · `twoLeaders` · `lowestLeads` · `noFodderXp` · `crowBounty` | `src/sim/damage.ts` · `director.ts` · `enemies.ts` · `boss.ts` · `flocks.ts` · `pickups.ts` · `src/sim/run/run.ts`(`RUN_FLAGS`) |
| E3 깃발 · 판 쪽과 길목 (10) | 어미 길목, 사냥 길목의 정예 고르기(2장 1의 9), `skillEcho` · `allSilence` · `doubleBoss` · `blindCards` · `quickNight` · `heavyPurse` · `noShops` · `shortActs` | `src/sim/run/run.ts` · `map.ts` · `offers.ts` · `src/sim/run/scaling.ts` · 게임 고리(`src/game`) |
| E4 특전과 오늘 밤 (7) | `actHeal:n` · `scout:n` · `startSkill:n` · `startWeapon` · `interest:n` · `startKkut`, 오늘 밤의 변덕 | `src/sim/run/run.ts`(`PERKS`) · `src/meta` |
| E5 카운터 (9) | 2장 2의 4 에 적은 아홉 | `src/meta/runs.ts` · `progress.ts` · `src/sim/run/run.ts` |
| E6 정의 칸 (9) | `MutatorDef.unlock` · `CharacterDef.titles` · `altWeapons` 셋 · `winAfter`/`loseAfter` · `EventChoice.needs` · `fight` 의 `elite`/`enemy` · `StoryDef`/`LoreDef.order` · `tale.bossEomi` · `BiomeDef.line` | `src/sim/types.ts` · `src/sim/run` · `src/i18n/ko.ts` · 도감 화면 · `tests/content/rules.test.ts`(칭호 14자) |
| R1 그림 · 아군과 무늬 (7) | 아군 리그 `chumkkun` · `dongchae` · `yeon`(연줄) · `gulleongsoe` · `sajatal`, `ZoneVisual` `'gonu'`, `BulletShape` `'ttakji'` | `src/render/rigs/allies/` · `src/render/look.ts` · `src/render/layers/zones.ts` · `src/render/bullets.ts` |
| R2 화면 부탁 (7) | 2장 4의 5 에 적은 여섯과 기절 틈 표시 | `src/render/hud/` · `src/ui/screens/run/` |
| R3 덧그림 리그 A (6) | `saebyeokjabi` · `alhalmeom` · `banban` · `gamasot` · `dalgyalgwisin` · `mujeongran` | `src/render/rigs/bosses/` |
| R4 덧그림 리그 B (6) | `huindak` · `ogol` · `gyeryong` · `gajjabonghwang` · `cheotdak` · `eomi` | `src/render/rigs/bosses/` |

E1–E6 이 들기 전에도 콘텐츠는 설계서에 적힌 대신할 길로 먼저 만들 수 있다. 들고 나면 그 자리만 바꾼다.

### 3.2 도우미 (물결 0, 한 사람)

| 묶음 | 항목 | 파일 |
|---|---|---|
| H1 도우미와 본보기 갈음 (7) | 패 도우미(cards §1 · §2), 연장 도우미(arsenal §1), 재주 도우미(skills §1), 우두머리 도우미(bosses 0장), 서열 도우미 고쳐 쓰기(enemies 0장), `cp.shard`, 본보기 갈음 | `src/content/cards/_lib.ts` · `src/content/weapons/_lib.ts` · `src/content/skills/_lib.ts` · `src/content/bosses/_kit.ts` · `src/content/enemies/_flock.ts` · `src/content/projectiles/cp-shard.ts` |

본보기 갈음: 패 `bulssi` · `sutbul` · `bokjumeoni` 와 족보 `buljangnan` 은 C1 이 합쳐질 때 함께 지운다. 그때 `src/content/weapons/saechong.ts` 의 `awaken.requires` 를
`janggu`(C3) 로, `src/content/skills/jwibulnori.ts` 를 `deulbul`(C1) 로 옮기고, `tests/bot/combat.test.ts` 가 주는 `bulssi` · `sutbul` 을 C1 의 패로 바꾼다.
C3 이 늦으면 새총의 열쇠는 잠깐 C1 의 패로 둔다.

### 3.3 콘텐츠 묶음

파일은 전부 `src/content/<종류>/<id>.ts` 다. 탄은 `projectiles/p-<이름>.ts` · `eb-<이름>.ts`, 업적은 `achievements/ach-<id 의 점을 줄표로>.ts`,
토막 · 도감은 `story/st-<번호>-<이름>.ts` · `lore/l-<번호>-<이름>.ts`(id 의 점을 줄표로). 이미 있는 파일(아래 굵은 글씨)은 설계서의 값으로 고쳐 쓴다.

**물결 1**

| 묶음 | 항목 | 폴더 | 먼저 |
|---|---|---|---|
| C1 불 패 (12) | `bulttong` · `gwansol` · `bujikkaengi` · `maeunyeongi` · `bamcham` · `deulbul` · `bonghwa` · `honbul` · `seopjigo` · `hwayak` · `dalgunindu` · `bulssidanji` | `cards/` | H1 |
| C2 서리 패 (12) | `seonge` · `eoreumjang` · `jinnunkkaebi` · `somibul` · `dongtae` · `seoritbal` · `doenseori` · `goppul` · `hatbaji` · `eoreumkkeul` · `seokbinggo` · `dongjitdal` | `cards/` | H1 |
| C3 벼락 패 (12) | `mareunbeongae` · `notjeotgarak` · `beongaetbulkong` · `meokgureum` · `jwinandari` · `janggu` · `monandol` · `nalbyeorak` · `byeorangnom` · `byeokjomok` · `hwimori` · `bigwang` | `cards/` | H1 |
| C4 독 패 (12) | `ot` · `dokbeoseot` · `meju` · `dokjumeoni` · `ssuktteum` · `sseogeundalgyal` · `dokbuljanggun` · `boyak` · `mogitbul` · `ssiganjang` · `byeongjugo` · `sonnimmama` | `cards/` | H1 |
| C5 그림자 패 (12) | `bamiseul` · `kkamagwi` · `satgat` · `gaegumeong` · `jaegal` · `sal` · `jeoseungmyeongbu` · `jwidosaedo` · `deungjanmit` · `dokkaebigamtu` · `byeotkkureomi` · `eoduksini` | `cards/` | H1 |
| C6 달 패 (12) | `chaengnyeok` · `jeolgutgongi` · `dalmuri` · `jeonghwasu` · `songpyeon` · `oktokki` · `daldochamyeon` · `natdal` · `saebyeokdal` · `dalmaji` · `gutpan` · `gongsanmyeongwol` | `cards/` | H1 |
| C7 바람 패 (12) | `jipsin` · `kijil` · `galdae` · `baleomneunmal` · `naneunnom` · `yeonjul` · `saeudeung` · `pungbibaksan` · `sinbaram` · `yeongmasal` · `solgae` · `pungbaek` | `cards/` | H1 |
| C8 복 패 (12) | `kkachi` · `dwaejikkum` · `tteokgomul` · `gaepyeong` · `immageum` · `pandon` · `motmeogeodogo` · `uneunai` · `moanimyeondo` · `tikkeul` · `yeotjangsu` · `ssangnyuk` | `cards/` | H1 |
| AC1 업적 · 첫걸음과 끝없는 밤 (12) | meta §4 첫걸음 10 · 끝없는 밤 2 | `achievements/` | 없음 |
| AC2 업적 · 경과 깊이 (10) | 경 5 · 깊이 5 | `achievements/` | 없음 |
| AC3 업적 · 우두머리 ㄱ (9) | `ach.saebyeokjabi` · `ach.alhalmeom` · `ach.banban` · `ach.gamasot` · `ach.dalgyalgwisin` · `ach.mujeongran` · `ach.huindak` · `ach.ogol` · `ach.gyeryong` | `achievements/` | 없음 |
| AC4 업적 · 우두머리 ㄴ와 울음 (12) | `ach.gajjabonghwang` · `ach.ppurimit` · `ach.uljianeun` · `ach.eomi` · `ach.bujeok` · `ach.teolkkeut` · `ach.baramgateun` · `ach.keunmok`, 울음 4 | `achievements/` | 없음 |
| AC5 업적 · 밤손님과 각성 (12) | 밤손님 9 · 각성 3 | `achievements/` | 없음 |
| AC6 업적 · 서열과 한 판 (12) | 서열 9 · 한 판의 기록 3 | `achievements/` | 없음 |
| AC7 업적 · 족보와 날 (12) | 족보 7 · 오늘 밤 2 · 시간 3 | `achievements/` | 없음 |
| AC8 업적 · 엉뚱한 것 (11) | 엉뚱한 것 11 | `achievements/` | 없음 |
| L1–L5 도감 (12 × 5) | `l.01`–`l.12` · `l.13`–`l.24` · `l.25`–`l.36` · `l.37`–`l.48` · `l.49`–`l.60` | `lore/` | 없음(`order` 는 E6) |
| D1 깊이 ㄱ (10) | `gipi01`–`gipi10` | `mutators/` | 새 깃발은 E2 |
| D2 깊이 ㄴ (10) | `gipi11`–`gipi20` | `mutators/` | 새 깃발은 E2 |
| D3 변덕 ㄱ (9) | `hanumul` · `dudaejang` · `algokman` · `yurisonnim` · `mukkinbalmok` · `ureumjang` · `dumeori` · `gulmeunbam` · `dwijipeunseoyeol` | `mutators/` | E2 · E3 · E6(`unlock`) |
| D4 변덕 ㄴ (9) | `ppareunbam` · `mugeounjeondae` · `jangeomneun` · `jjalbeungyeong` · `ureumjanchi` · `neugeutan` · `neongneokan` · `boreumbam` · `eopeunpae` | `mutators/` | E2 · E3 · E6(`unlock`) |
| U1 살림 · 몸과 발 (12) | `jangdokdae` · `yaksuteo` · `toenmaru` · `sotttukkeong` · `doroni` · `yaktanggi` · `samsinsang` · `mituri` · `galkwi` · `daenim` · `mangnu` · `dwitmun` | `upgrades/` | 새 특전은 E4 |
| U2 살림 · 손 (8) | `sutdol` · `meokjul` · `kotturae` · `aguni` · `meongseok` · `sogo` · `geulbang` · `sarangbang` | `upgrades/` | E4 |
| U3 살림 · 셈과 꾀 (12) | `duiju` · `dongwe` · `ssamjitdon` · `bokjori` · `jupan` · `gyetdon` · `bandaji` · `che` · `bitjaru` · `botjim` · `daejanggan` · `darak` | `upgrades/` | E4 |
| N1 초경 닭 (8) | **`byeongari`** · **`amtak`** · **`jangdak`** · **`moijumeoni`** · **`ureumdak`** · `ssiamtak` · `ssaumdak` · `tojongdak` | `enemies/` | H1 |
| N2 이경 닭 (10) | `dakbal` · `tongdak` · `dakdaegari` · `alba` · `huraideu` · `yangnyeom` · `buldak` · `hogaekkun` · 탄 `eb.skewer` · `eb.sauce` | `enemies/` · `projectiles/` | H1 |
| N3 삼경 닭 (8) | `naldalgyal` · `goreunal` · `hugyeran` · `bansuk` · `mineolgul` · `ppyeodak` · `ttangdak` · `aljigi` | `enemies/` | H1 · E1(`rank`) |
| N4 사경 닭 (9) | `hakdong` · `yangbandak` · `seoja` · `howi` · `ginkkori` · `ogolgye` · `baekbong` · `hwaechigi` · 탄 `eb.quill` | `enemies/` · `projectiles/` | H1 |
| N5 오경 닭 (10) | `bulti` · `seonsori` · `dwitsori` · `deoldoenyong` · `hwaetbuldak` · `saetbyeol` · `haemuri` · `sunjangdak` · 탄 `eb.oil` · `eb.halo` | `enemies/` · `projectiles/` | H1 |
| N6 정예 (11) | **`ijang`** · `oebari` · `jubangjang` · `jeongigui` · `gambyeolsa` · `ssangnan` · `hunjang` · `geumgwejigi` · `paru` · `samjokgye` · 탄 `eb.wisp` | `enemies/` · `projectiles/` | N2 · N5(탄) · E1(`headNumber`) |
| N7 수식어 ㄱ (7) | **`nalssaen`** · **`dandanhan`** · `keodaran` · `kkeunjilgin` · `seongnan` · `bulbuteun` · `yaksakppareun` | `affixes/` | 없음 |
| N8 수식어 ㄴ (7) | `geoneurin` · `dogoreun` · `seorikkin` · `hanmaechin` · `byeorakmajeun` · `haepumeun` · `kkeopjilsseun` | `affixes/` | 없음 |
| W1 소품 ㄱ (10) | **`jangdok`** · **`jipdeomi`** · **`ultari`** · `moitong` · `sure` · `bawi` · `geuruteogi` · `pojangmacha` · `deungrong` · `gireumtong` | `props/` | E1(기름통의 `burst`) |
| W2 소품 ㄴ (9) | `dungji` · `aldeomi` · `seoksun` · `jajak` · `ppuri` · `hwaro` · `jangseungdol` · `sotdae` · `hwaetdae` | `props/` | 없음 |

**물결 2**

| 묶음 | 항목 | 폴더 | 먼저 |
|---|---|---|---|
| SET1 기운 족보 ㄱ (8) | `heundeulgi` · `poktan` · `gudeunja` · `seutop` · `ttadak` · `sseurigo` · `ssangpi` · `dokbak` | `sets/` | C1–C4 |
| SET2 기운 족보 ㄴ (8) | `mitjangppaegi` · `nakjangburip` · `palttaeng` · `sampalgwangttaeng` · `baramjabi` · `ssaksseuri` · `kkeutbal` · `jangttaeng` | `sets/` | C5–C8 |
| SET3 이름 족보 (8) | `godori` · `hongdan` · `cheongdan` · `chodan` · `samgwang` · `meongteongguri` · `pibak` · `chongtong` | `sets/` | C1–C8 |
| A2 시작 연장 (8 + 탄 11) | **`saechong`**(`p.pebble`) · `yeouguseul`(`p.foxorb` · `p.foxtwin`) · `hwal`(`p.arrow`) · `ttakchong`(`p.cap`) · `buk`(`p.boom`) · `deungjan`(`p.lamp`) · `meokmul`(`p.inkblob`) · `dambaetdae`(`p.puff` · `p.smokering` · `p.smokecat`) | `weapons/` · `projectiles/` | H1 · 열쇠 패 |
| A3 잠긴 연장 ㄱ (8 + 탄 8) | `hwaseung`(`p.slug`) · `buchae`(`p.gust`) · `bangul` · `yeopjeon`(`p.coin` · `p.cointoss`) · `solip`(`p.needle`) · `dokkaebibul`(`p.wisp`) · `godeureum`(`p.icicle`) · `banditbul`(`p.firefly`) | `weapons/` · `projectiles/` | H1 · 열쇠 패 |
| A4 잠긴 연장 ㄴ (8 + 탄 6) | `horibyeong`(`p.gourd`) · `busitdol`(`p.spark`) · `tteokme`(`p.tteok`) · `nat`(`p.sickle`) · `geomungo` · `dadeumi`(`p.club`) · `malttuk`(`p.stake`) · `kkwaenggwari` | `weapons/` · `projectiles/` | H1 · 열쇠 패 |
| S1 불 · 서리 재주 (6 + 탄 5 + 아군 1) | **`jwibulnori`**(`p.firecan` · `p.firetoss`) · `bulkkonnori`(`p.bulkkot` · `p.bulti`) · `gossaum`(`p.go`) · `paengichigi`(`p.iceshard`, 아군 `paengi`) · `sseolmae` · `gonu` | `skills/` · `projectiles/` · `allies/` | H1 · 열쇠 패 · R1(`gonu` 무늬, 없으면 `'web'`) |
| S2 벼락 · 독 재주 (6 + 탄 3 + 아군 2) | `ttakjichigi`(`p.ttakji`) · `neolttwigi` · `gulleongsoe`(아군 `gulleongsoe`) · `gonggi`(`p.gonggi`) · `tuho`(`p.tuhosal`) · `malttukbakgi`(아군 `deungdukkeobi`) | `skills/` · `projectiles/` · `allies/` | H1 · 열쇠 패 · R1 |
| S3 그림자 · 달 재주 (6 + 탄 1 + 아군 4) | `sumbakkokjil`(아군 `sumeunbunsin`) · `talchum`(아군 `sajatal`) · `biseokchigi`(`p.biseok`) · `ganggangsullae`(아군 `chumkkun`) · `juldarigi` · `chajeon`(아군 `dongchae`) | `skills/` · `projectiles/` · `allies/` | H1 · 열쇠 패 · R1 |
| S4 바람 · 복 재주 (6 + 탄 3 + 아군 1) | `yeonnalligi`(`p.yeon`, 아군 `yeon`) · `geune` · `jachigi` · `yutnori`(`p.yut`) · `jegichagi`(`p.jegi`) · `ssireum` | `skills/` · `projectiles/` · `allies/` | H1 · 열쇠 패 · R1 |
| B1 초경 우두머리 (2 + 곁닭 3 + 탄 2) | **`saebyeokjabi`** · `alhalmeom`, `pumeunal` · `majial` · `wangnan`, `eb.roll` · `eb.layegg` | `bosses/` · `enemies/` · `projectiles/` | H1 · N1 · R3 |
| B2 이경 우두머리 (2 + 곁닭 3 + 탄 4) | `banban` · `gamasot`, `twiginjjok` · `beoseunjjok` · `ttukkeongjabi`, `eb.lid` · `eb.broth` · `eb.garlic` · `eb.clove` | `bosses/` · `enemies/` · `projectiles/` | H1 · E1(`quietDeath`) · R3 |
| B3 삼경 · 사경 우두머리 ㄱ (3 + 곁닭 2 + 탄 1) | `dalgyalgwisin` · `mujeongran` · `huindak`, `heotgeot` · `gyeotal`, `eb.gust` | `bosses/` · `enemies/` · `projectiles/` | H1 · N4 · R3 · R4 |
| B4 사경 · 오경 우두머리 ㄴ (2 + 곁닭 2 + 탄 2) | `ogol` · `gyeryong`, `munhasaeng` · `ttari`, `eb.crescent` · `eb.scale` | `bosses/` · `enemies/` · `projectiles/` | H1 · E1(`BossDef.guard`) · R4 |
| B5 끝의 셋 (3 + 곁닭 3 + 탄 1) | `gajjabonghwang` · `cheotdak` · `eomi`, `heotcheotdak` · `haeal` · `haekkeopdegi`, `eb.ttakchong` | `bosses/` · `enemies/` · `projectiles/` | B1–B3(곁닭) · N5 · E1 · E3(어미 길목) · R4 |
| EV1 사건 ㄱ (12) | `jangseung` · `bobusang` · `umul` · `seonangdang` · `dokkaebissireum` · `jeomjaengi` · `kkachipan` · `geowi` · `geumdokki` · `tteokhalmeom` · `jumak` · `bamyeot` | `events/` | 도감 · C8(`gaepyeong`) |
| EV2 사건 ㄴ (12) | `gutmadang` · `sowon` · `jwigumeong` · `dubujangsu` · `pumneundak` · `heosuabi` · `hwakseonggi` · `ssaumpan` · `gae` · `pojangmacha` · `baedaltong` · `chwigaek` | `events/` | 도감 · C5(`satgat`) |
| EV3 사건 ㄷ (12) | `twigimot` · `ttatteuthanal` · `jultak` · `gambyeoldae` · `geoul` · `geumgwe` · `seodang` · `jokbo` · `uljul` · `ppuriteum` · `haejogak` · `keungit` | `events/` | 도감 · N6(정예를 집어 부르는 것은 E6 뒤) |

**물결 3**

| 묶음 | 항목 | 폴더 | 먼저 |
|---|---|---|---|
| A1 밤손님 (8 + 아군 3 + 탄 1) | **`jokjebi`** · `yeou` · `bueongi` · `sak` · `dokkaebi` · `neoguri` · `dukkeobi` · `horangi`, 아군 `heosuabi` · `geurimja` · `dukkeobi_saekki`, `p.trap` | `characters/` · `allies/` · `projectiles/` | A2–A4 · S1–S4 · E6(칭호 · 셋째 연장) |
| W3 경 (5 + 끝없는 밤 이름표 1) | **`chogyeong`** · `igyeong` · `samgyeong` · `sagyeong` · `ogyeong`(경마다 story §5.4 의 한 줄), 끝없는 밤 여섯째 경부터의 한 줄(`ko.ts`) | `biomes/` | N1–N6 · W1 · W2 · B1–B5 · E6(`BiomeDef.line`) |
| T1 토막 · 시작과 밤손님 (9) | `st.100.intro`, `st.201`–`st.208` | `story/` | A1 |
| T2 토막 · 경과 이긴 밤 (9) | `st.301`–`st.305`, `st.601`–`st.604` | `story/` | 없음 |
| T3 토막 · 우두머리 (12) | `st.411`–`st.470` | `story/` | B1–B5 |
| T4 토막 · 새벽 (8) | `st.501`–`st.508` | `story/` | 없음 |
| T5 이야기꾼의 화면 글 (5 묶음) | story §5.1 · 5.2 · 5.3 · 5.5 (진 판 12 · 이긴 판 6 · 여는 화면 10 · 길잡이 6) | `src/i18n/ko.ts` · 결과 · 여는 화면 | 없음 |

T2 · T4 · T5 는 기댈 것이 없어 물결 1 에 당겨도 된다.
