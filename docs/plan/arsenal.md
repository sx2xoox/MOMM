# 밤손님과 연장

밤손님 8과 연장 24, 그리고 그들이 쏘는 탄 26개의 구현 명세다. 밤손님은 회피의 꼴부터 다르고, 저마다 싸우는 버릇 하나(패시브)와
기다려지는 단추 하나(고유 재주)를 가진다. 연장은 스물네 가지 손맛이다. 같은 손맛에 수만 바꾼 것은 없다.
연장의 단계는 수를 올리는 대신 쏘는 법을 바꾸고, 각성은 패 한 장을 열쇠로 새 동작 하나를 더한다.
서열을 건드리는 연장이 6(넷은 대장닭을 바로, 둘은 대장을 잃고 굳은 무리를), 울음을 건드리는 연장이 4, 둘 중 하나를 건드리는 밤손님이 3이다.
「 」 안의 글이 화면에 나가는 최종 글이다.

## 0. 읽는 법과 공통 약속

**파일**
- 밤손님 하나 = `src/content/characters/<id>.ts` 에 `defineCharacter` 하나. `rig` 은 id 와 같다.
- 연장 하나 = `src/content/weapons/<id>.ts` 에 `defineWeapon` 하나. `held` · `icon.motif` · 발사음(`sound` 생략) 모두 id 와 같다.
- 탄 하나 = `src/content/projectiles/p-<이름>.ts` 에 `defineProjectile` 하나. id 는 `p.<이름>` (§6).
- 연장끼리 같이 쓰는 도우미는 `src/content/weapons/_lib.ts` (§1). 밤손님과 연장은 패의 도우미 `src/content/cards/_lib.ts` 도 그대로 가져다 쓴다(`lv` · `ar` · `clamp` · `hasStatus` · `crowing` · `gate` · `flock`). 밤손님의 고유 재주 몇은 연장 도우미의 `aimAt` · `massOf` 를 빌린다.
- 본보기로 들어 있는 `jokjebi.ts` · `saechong.ts` · `p-pebble.ts` 는 이 문서의 내용으로 고쳐 쓴다. 새총의 각성 열쇠는 `bulssi` 에서 `janggu` 로 바뀐다.

**항목의 칸**
- `desc`: 마우스를 올렸을 때 보이는 한 줄. `detail`: "더 보기" 뒤의 줄들(1~3줄). 단계 줄: `levels[i].desc`.
- 동작: `PlayerCtx` 메서드와 훅 이름으로 적은 구현. 여기 적힌 수가 기준이고 `detail` 의 수와 같다. 수는 전부 스탯 적용 전 기본값이다.
- 도안: 그림의 생각을 말로 적은 것. 연장 24개의 `motif` 는 연장 id 와 같은 이름을 쓴다.
- `unlock`: 업적 id 와 그 조건. `docs/plan/meta.md` §5.1 이 기준이고 이 문서는 그것을 옮겨 적었다. 어긋나면 meta 가 이긴다.

**연장의 수 읽는 법**
- `L` = `ctx.level` (1~5), `A` = `ctx.awakened`. 단계는 쌓인다. "3단계부터"라고 적지 않아도 앞 단계의 것은 남는다.
- "혼자 있는 닭에게 1초에 얼마"는 치명타 없이 다 맞았을 때의 값이다. 1단계 20~30, 5단계는 그 2.2배 안팎, 각성은 거기에 +70% 어치의 새 동작이다(§8 표).
- 덤 피해 `bonus(e, x)`: 이미 스탯이 곱해진 `p.damage` 에서 나온 덧피해다. `raw: true, noProc: true` 로 준다(스탯·치명타·패를 다시 타지 않는다).
- 던지는 연장(먹물통 · 호리병 · 떡메 · 등잔)의 탄은 날아가는 동안 맞지 않는다. 떨어진 자리의 타격은 `p.damage` 를 쓰지 않고 단계별 기본 피해를 `ctx.hitCircle` · `ctx.hit` 에 그대로 넘긴다(스탯은 그때 한 번 붙는다).
- 둥근 범위는 `ar(r)` = `r × ctx.stat('area')`. `ctx.zone` 은 엔진이 곱한다.
- 다발(`multishot`) 스탯: 탄을 쏘는 연장은 `ctx.volley` 가 더한다. 던지는 연장은 덤 발을 겨눈 자리 둘레 60 에 흩어 던진다. 탄이 없는 연장(방울 · 북 · 거문고 · 꽹과리)과 여우구슬은 다발 하나에 피해 +15% 로 바꿔 받는다(`ms = 1 + 0.15 × round(stat('multishot'))`).
- 연장은 스탯 보정을 걸지 않는다. 연장의 수는 단계 줄에서 읽혀야 하고, 스탯으로 숨기면 패와 섞여 읽히지 않는다. 필요한 수는 전부 `fire` · `update` · `hooks` 안에서 셈한다.
- 밤손님의 고정 피해는 `lv(x)` 로 적는다(밤손님 레벨과 `ctx.hpMul` 을 따라 자란다. 패 설계서 §1). 연장의 피해는 `lv` 를 쓰지 않는다. 연장은 단계와 스탯으로 자란다.

**글자 수**: 이름 10자 · `desc` 34자 · `detail` 줄당 34자 3줄까지 · 한 마디(`epithet`) 14자 · 소개(`blurb`) 34자 두 줄 · 단계 줄 34자 · 각성 이름 10자 · 각성 `desc` 34자. 공백을 넣어 센다. 이 문서의 「 」 글은 전부 세어 확인했다.

**화면에 뜨는 한마디(`ctx.say`)**: 여우 「아홉.」 · 호랑이 「어흥.」 둘뿐이다.

## 1. 도우미 `src/content/weapons/_lib.ts`

본문에서는 `ctx` 를 줄여 `mem.x` (= `ctx.mem.x`), `player`, `world`, `time` (= `ctx.time`) 으로 적는다.

- `bonus(ctx, e, x, element)` = `ctx.hit(e, { damage: x, element, raw: true, noProc: true })`. `e.dead` 면 부르지 않는다.
- `aimAt(ctx, min, max)`: 겨눈 자리. `d = clamp(player.aimDist, min, max × ctx.stat('range'))`; `{ x: player.x + cos(player.aim) × d, y: player.y + sin(player.aim) × d, d }`.
- `heldFor(ctx)`: 쉬지 않고 쏜 시간. 연장 `update` 에서 `mem.held = player.input.fire ? (mem.held ?? 0) + ctx.dt : 0`.
- `stillFor(ctx)`: 서 있던 시간. `hypot(player.vx, player.vy) < 20` 이면 `mem.still += ctx.dt`, 아니면 0.
- `mine(ctx, projId)`: 내가 쏜 산 탄들. `world.projectiles` 에서 `!dead && team === 0 && ownerId === player.slot && defId === projId`.
- `massOf(e)` = `e.def.mass ?? 1`.
- `capped(ctx, key, n)`: 1초에 n 번까지만 참. `mem[key]` 에 최근 n 번의 시각을 둔다. 쓰러뜨림에서 피는 각성(도깨비불 등 · 먹물통 · 부싯돌)이 떼 속에서 끝없이 불어나지 않게 묶는다.
- 예약: `mem.q` 에 `{ at, … }` 를 넣고 `update` 에서 `at ≤ time` 인 것을 처리한다(뒤따르는 두 번째 발, 메아리, 마르는 웅덩이).
- 한도: `world.enemies` · `world.projectiles` 를 통째로 훑는 일은 0.1초에 한 번을 넘기지 않는다. `ctx.enemiesIn` 이 돌려주는 배열은 다음 호출 때 다시 쓰이므로 돌면서 또 부를 때는 먼저 복사한다.

## 2. 엔진과 맞춘 것

지금의 `src/sim` 과 `src/sim/types.ts` 를 읽고 맞춘 것이다. 엔진에 새로 바라는 것은 `docs/plan/INDEX.md` 의 「엔진에 더할 것」에만 적는다.

- **연장의 훅.** `WeaponDef.hooks` 를 쓴다. 연장을 들고 있는 동안만 돌고 `ctx` 는 `fire` · `update` 와 같다(`mem` · `level` 을 함께 쓴다). 탄이 아닌 죽음(화상 · 저주)으로 피는 각성은 `hooks.onKill` 에서 `ev.statuses` 를 본다(도깨비불 등 · 먹물통 · 부싯돌). 재주가 나간 때는 `hooks.onSkill`(여우구슬), 회피의 처음과 끝은 `hooks.onDash` · `hooks.onDashEnd`(등잔)로 안다. 훅이 도는 순서는 밤손님 → 연장 → 재주 → 패 → 족보다.
- **단계마다 빠르기.** `WeaponDef.rateAt(level, awakened)` 이 있다. 이 문서의 연장은 `rate` 를 굳혀 두고 빨라지는 느낌을 덤 발(딱총 5단계, 화승총 4단계)이나 한 번에 나가는 수(솔잎 다발)로 낸다. 손맛을 위해 고른 것이다. 간격이 달라져야 하는 연장이 생기면 그때 `rateAt` 을 쓴다.
- **탄이 치명타였는지 `ProjectileDef.onHit` 은 모른다.** 그래서 "치명타가 나면"으로 갈리는 연장 동작은 없다. 조건은 전부 거리 · 횟수 · 상태이상처럼 탄이 읽을 수 있는 것이다.
- **닭에서 닭으로 튀는 탄이 없다.** 엔진의 `bounce` 는 벽에만 튄다. 엽전은 `onHit` 에서 맞은 닭의 가장자리 바깥에 새 탄을 쏘아 잇는다(`ctx.shoot`, 남은 횟수는 `args`). 연장이 쏜 탄의 `onHit` 은 훅 안이 아니므로 새 탄도 패를 부른다.
- **닭을 끌고 가는 길이 없다.** 말뚝은 0.05초마다 `ctx.knock` 으로 꿰인 닭을 말뚝 끝에 붙여 둔다. 밀어내기는 `exp(−8·dt)` 로 줄기 때문에 힘을 `v × 무게 × 0.33` 으로 주면 속도 v 를 얼추 따라간다. 우두머리는 밀리지 않는다.
- **장판은 움직이지 않고, 깐 뒤에는 고치거나 치울 수 없다.** 움직이는 것은 탄으로 만들고 지나간 자리에 작은 장판을 흘린다(담뱃대 각성, 여우구슬 3단계). 끝나는 때에 맞춘 일(먹물통 5단계, 호리병 2단계, 담뱃대 5단계)은 깐 자리와 끝나는 시각을 `mem` 에 적어 두고 `update` 가 한다. 끝나는 시각 = `time + duration × stat('duration')`.
- **같은 닭을 다시 맞히기.** `ProjectileDef.rehit` 을 쓴다. 여우구슬과 그 짝 구슬은 `rehit: 0.25` 이고 `motion` 을 적지 않는다(자리는 `update` 가 정한다).
- **`update` 가 탄을 고치는 범위.** `p.angle` · `p.speed` · `p.x` · `p.y` · `p.radius` · `p.life` · `p.args` 를 고친다. 전부 `p` 와 `world` 에서만 읽어 정한다. 여우구슬과 반딧불은 주인의 `aim` · `aimDist` · `input.fire` 를 읽는다. 남의 기기에서는 이 값이 한 박자 늦을 수 있다. 판정은 주인 기기가 하므로 겉모습만 조금 어긋난다.
- **`onHit` 은 피해가 들어간 뒤에 불린다.** 탄에 실린 상태이상도 이미 걸려 있다. "이미 불타던 닭인가"를 가려야 하는 화승총 각성은 탄에 화상을 싣지 않고 `onHit` 에서 본 뒤 직접 건다. `onHit` 안에서 `p.damage` 를 고치면 그 탄의 다음 타격부터 듣는다(활 3단계, 도깨비불 등 5단계).
- **`pierce` 스탯은 엔진이 탄에 더한다.** 제 손으로 꿰뚫기를 다루는 탄(말뚝)은 멈춰야 할 때 `p.pierce = 0` 으로 적고 `onHit` 을 끝낸다. 늘 지나가는 탄(부채 · 낫 · 부싯돌 · 연기)은 `onHit` 이 `false` 를 돌려준다.
- **밤손님을 옮길 수 없다.** `PlayerCtx` 에 자리를 바꾸는 메서드가 없다. 순간이동 · 도약 고유 재주는 만들지 않았다. 회피의 꼴은 `dash` 의 수 다섯으로만 정하고, 회피에 붙는 일(두꺼비의 착지, 도깨비의 어깨, 너구리의 덫)은 패시브의 `onDash` · `onDashEnd` · `onTick`(`player.dashT > 0`) 이 한다. 회피 방향은 `atan2(player.vy, player.vx)` 로 읽는다.
- **닭의 탄 지우기.** `ctx.clearBullets(x, y, r)` 을 쓴다. 부채 4단계의 뒤 바람과 북 2단계의 세 번째 북이 탄을 쓴다. 둘 다 한 번에 지우는 범위가 좁고 박자가 있어, 탄막을 통째로 없애지는 못한다.
- **스탯 보정.** 밤손님은 `ctx.setMods`(판 내내) · `ctx.buff`(잠깐)를 쓴다. 연장은 여전히 보정을 걸지 않는다(아래).
- **패시브와 고유 재주는 `mem` 이 따로다.** 둘 다 출처는 `char:<id>` 지만 손잡이가 둘이다. 고유 재주 뒤에 이어지는 일(삵의 여섯 번 할퀴기, 여우의 6초)은 패시브의 `onActive` 가 받아 `onTick` 으로 이어 간다. `refund` 는 `cast` 안에서 불러도 듣는다.
- **늦게 터지는 타격.** 고유 재주에는 틱이 없다. 도깨비의 메치기는 `ctx.zone({ delay: 0.35, duration: 0 })` 으로 착지를 늦춘다.
- **회피 직후의 "첫 발".** 탄은 쏠 때 피해가 굳고 치명타는 맞을 때 굴린다. 족제비와 부엉이의 "다음 한 발"은 `modifyHit` 에서 처음 닿는 연장 타격에 0.15초 창을 여는 식으로 만들었다(등잔 밑과 같은 꼴). 앞서 쏜 탄이나 깔아 둔 장판이 먼저 닿으면 그것이 덤을 가져간다. 그대로 둔다.
- **`ctx.hitCircle` 의 미는 방향은 밤손님 → 닭이다.** 한 점에서 바깥으로 밀어야 하면(호리병이 내뱉을 때, 떡메) 닭마다 `ctx.hit` 에 `dirX` · `dirY` 를 준다.
- **`ctx.hitLine` 은 벽을 가리지 않는다.** 거문고의 줄은 벽과 소품을 지나간다. 그 연장의 맛으로 둔다.
- **피해 0 인 장판.** 떡메 3단계의 눌어붙은 떡은 `damage: 0` 에 `slow` 만 건다. 엔진이 피해 0 틱을 조용히 넘긴다(패 설계서 §3).
- **우두머리 기절.** 엔진은 우두머리 기절을 한 번에 0.35초로 자른다. 다듬이 방망이 · 말뚝 · 부채의 기절은 잡닭에게 값이 있고 우두머리에게는 박자 하나다. 기절 뒤 2초 동안 새 기절을 받지 않게 하는 것은 엔진에 바란다(INDEX).
- **아군 정의.** 이 문서는 아군 셋(`heosuabi` · `geurimja` · `dukkeobi_saekki`)을 부르고, 그 정의는 §7 의 것이다. 재주 설계서(`docs/plan/skills.md` §12)는 `geurimja` · `dukkeobi_saekki` 의 그림만 빌리고 id 는 따로 둔다(`sumeunbunsin` · `deungdukkeobi`). `AllyDef` 하나에 `brain` 이 하나뿐이라, 하는 일이 다르면 id 도 달라야 한다.
- **시작 재주.** 여덟 밤손님의 `startSkill` 은 재주 설계서(`docs/plan/skills.md` §14)가 처음부터 열린 재주 열 개 가운데서 골라 준 것이다(§3). 여덟이 다 다르고 잠긴 재주는 없다. 코드에 지금 있는 재주는 `jwibulnori` 하나라, 나머지 일곱의 `startSkill` 은 그 재주 파일이 생긴 뒤에 적는다(없는 id 를 적으면 검사가 막는다).
- **늘 켜진 재주.** 재사용이 0 인 재주는 `cast` 가 없고 `onSkill` 도 내지 않는다(엔진). 여우의 꼬리는 그런 재주로는 서지 않고, 재주넘기와 부엉이의 `refund` 도 그런 재주에는 닿을 것이 없다.
- **함께하기.** 연장과 패시브는 제 주인의 기기에서만 돈다. 손님 쪽에서는 타격과 밀어내기를 방장에 알리므로 말뚝(0.05초마다 꿰인 닭 수만큼)과 부채 각성이 가장 무겁다. 문제가 되면 말뚝의 간격을 0.1초로, 힘을 `v × 무게 × 0.55` 로 바꾼다.

## 3. 한눈에

**밤손님 8** (체력 · 걸음 · 회피는 스탯 적용 전 값)

| id | 이름 | 한 마디 | 체력 | 걸음 | 회피 | 버릇(패시브) | 고유 재주 | 연장 | 표시 |
|---|---|---|---|---|---|---|---|---|---|
| `jokjebi` | 족제비 | 닭장 단골 | 100 | 200 | 짧게 두 번 | 회피 뒤 첫 발 | 구린내 | 새총 |  |
| `yeou` | 여우 | 구슬 가진 것 | 85 | 195 | 깜빡, 분신을 남긴다 | 재주를 쓸수록 꼬리 | 재주넘기 | 여우구슬 |  |
| `bueongi` | 부엉이 | 소리 없는 것 | 80 | 185 | 길고 조용한 활공 | 참았다 쏘는 한 발 | 밤 사냥 | 활 | 서열 |
| `sak` | 삵 | 발톱 | 95 | 205 | 덮치고 할퀸다 | 가까이서 세고 피를 빤다 | 피바람 | 딱총 |  |
| `dokkaebi` | 도깨비 | 씨름꾼 | 150 | 172 | 어깨로 민다 | 둘러싸일수록 단단하다 | 메치기 | 북 | 서열 |
| `neoguri` | 너구리 | 덫 놓는 것 | 95 | 188 | 뒷걸음 두 번, 덫을 남긴다 | 덫 | 허수아비 | 등잔 |  |
| `dukkeobi` | 두꺼비 | 독 품은 것 | 125 | 165 | 길게 한 번 뛰고 튄다 | 지나간 자리에 독 | 새끼 풀기 | 먹물통 |  |
| `horangi` | 호랑이 | 담배 피우던 것 | 130 | 180 | 지나가면 닭이 굳는다 | 뜸 들인 한 방 | 어흥 | 담뱃대 | 울음 |

시작 재주와 숙련으로 열리는 연장(`altWeapons`, 숙련 3 · 6). 숙련 9 의 셋째 칸은 다른 밤손님의 시작 연장이고, 짝은 `docs/plan/meta.md` §5.3 이 정한다(`altWeaponSlots(level) = floor(level / 3)`):

| id | `startSkill` | `altWeapons` | 풀리는 업적 (meta §5.1) |
|---|---|---|---|
| `jokjebi` | `jwibulnori` | `dadeumi` · `yeopjeon` | 처음부터 |
| `yeou` | `sumbakkokjil` | `banditbul` · `bangul` | `ach.munteok` (`bossKills ≥ 1`, 어림 0:45) |
| `sak` | `ganggangsullae` | `busitdol` · `nat` | `ach.bamchamgeori` (`kills ≥ 5000`, 어림 2:00) |
| `bueongi` | `yeonnalligi` | `hwaseung` · `geomungo` | `ach.gwibalgeun` (`crowCuts ≥ 200`, 어림 5:00) |
| `dokkaebi` | `ttakjichigi` | `tteokme` · `malttuk` | `ach.satba` (`usurps ≥ 1000`, 어림 3:20) |
| `neoguri` | `paengichigi` | `horibyeong` · `kkwaenggwari` | `ach.samgyeong` (`max:act ≥ 3`, 어림 2:30) |
| `dukkeobi` | `gonggi` | `solip` · `buchae` | `ach.bamjigi` (`wins ≥ 1`, 어림 10:00) |
| `horangi` | `bulkkonnori` | `dokkaebibul` · `godeureum` | `ach.ilgopsonnim` (`max:roster ≥ 7`, 어림 50:00) |

시작 재주는 버릇과 맞물리는 것으로 골랐다. 여우의 숨바꼭질은 회피가 남기는 분신과 같은 결이고, 재사용이 14초라 꼬리는 처음에 더디 서다가 재주가 늘수록 빨라진다. 삵의 강강술래는 닭 속으로 들어갈 때 춤꾼이 탄을 대신 맞는다(춤꾼이 도는 둘레 70 은 피 맛의 120 안쪽이다). 부엉이의 연날리기는 물러나며 쏘는 길 뒤에 줄을 놓고, 연장을 쏘지 않으니 숨죽이기를 깨지 않는다. 도깨비의 딱지치기는 뒤집어 놓고 북으로 치게 한다. 너구리의 팽이치기는 덫 옆에 풀어 두는 또 하나의 손이다. 두꺼비의 공기놀이는 진 자리에 독 구름을 보탠다. 호랑이의 불꽃놀이는 뜸을 들이는 6초 동안 멀리서 일한다.

`startCards` 는 아무도 갖지 않는다. 밤손님의 색은 버릇과 회피가 낸다. 잠긴 연장 16개는 저마다 한 밤손님의 `altWeapons` 에 한 번씩 들어 있다. 숙련으로 열린 연장은 그 밤손님의 시작 연장으로만 고를 수 있고, 판 안의 고르기에 나오려면 연장의 잠금이 따로 풀려야 한다고 본다.

**연장 24** (`O` 열쇠는 처음부터 열린 패, `△` 는 잠긴 패)

| id | 이름 | 기운 | 손맛 | `rate` | 각성 열쇠 | 각성 이름 | 표시 | 잠금 |
|---|---|---|---|---|---|---|---|---|
| `saechong` | 새총 | phys | 톡톡 끊어 맞히는 한 알 | 3.2 | O `janggu` | 장단 새총 |  |  |
| `hwal` | 활 | phys | 모았다 놓는다 | 2.5 (모으기 0.8초) | O `solgae` | 솔개 활 |  |  |
| `ttakchong` | 딱총 | phys | 바짝 붙어 퍼붓는다 | 1.2 | O `hwayak` | 화약 딱총 |  |  |
| `hwaseung` | 화승총 | fire | 느리고 무거운 한 발 | 0.55 | △ `dalgunindu` | 달군 화승총 | 서열 | 잠김 |
| `buchae` | 부채 | wind | 넓은 물결로 민다 | 1.6 | △ `saeudeung` | 파초선 |  | 잠김 |
| `bangul` | 방울 | moon | 제 둘레로 퍼지는 고리 | 1.1 | △ `gutpan` | 칠성 방울 | 울음 | 잠김 |
| `yeopjeon` | 엽전 꾸러미 | phys | 닭에서 닭으로 튄다 | 2.0 | O `pandon` | 판돈 꾸러미 | 서열 | 잠김 |
| `solip` | 솔잎 다발 | poison | 쏟아붓는 줄기 | 9 | △ `hwimori` | 솔잎 소나기 |  | 잠김 |
| `dokkaebibul` | 도깨비불 등 | fire | 놓아 보내면 쫓아간다 | 1.3 | △ `honbul` | 혼불 등 | 울음 | 잠김 |
| `buk` | 북 | phys | 코앞을 후려친다 | 1.2 | O `pungbibaksan` | 신문고 | 서열 |  |
| `meokmul` | 먹물통 | shadow | 바닥에 웅덩이를 칠한다 | 1.4 | O `sal` | 부적 먹물 |  |  |
| `godeureum` | 고드름 | frost | 줄 세워 꿰뚫는 창 | 1.5 | O `eoreumkkeul` | 처마 고드름 |  | 잠김 |
| `banditbul` | 반딧불 호롱 | moon | 곁에 모았다가 풀어놓는 떼 | 4 | O `saebyeokdal` | 꺼지지 않는 호롱 | 울음 | 잠김 |
| `horibyeong` | 호리병 | wind | 던진 자리로 빨아들인다 | 0.5 | △ `byeongjugo` | 약 든 호리병 |  | 잠김 |
| `dambaetdae` | 담뱃대 | poison | 머무는 구름을 깐다 | 0.9 | O `sseogeundalgyal` | 연기 범 |  |  |
| `busitdol` | 부싯돌 | fire | 짧은 불줄기를 뿜는다 | 10 | O `deulbul` | 들불 부싯돌 |  | 잠김 |
| `tteokme` | 떡메 | moon | 던져 올려 내리찍는다 | 0.75 | O `oktokki` | 달 방아 | 서열 | 잠김 |
| `nat` | 낫 | wind | 나갔다 돌아오며 벤다 | 0.8 | O `jeoseungmyeongbu` | 저승 낫 |  | 잠김 |
| `geomungo` | 거문고 | shock | 누르는 순간 닿는 줄 | 1.0 | O `byeorangnom` | 벼락 거문고 | 서열 | 잠김 |
| `dadeumi` | 다듬이 방망이 | phys | 좌우 번갈아, 맞추면 기절 | 2.4 | △ `jwidosaedo` | 홍두깨 | 서열 | 잠김 |
| `malttuk` | 말뚝 | phys | 꿰어서 끌고 가 박는다 | 0.8 | O `yeonjul` | 닭꼬치 |  | 잠김 |
| `kkwaenggwari` | 꽹과리 | shock | 겨누지 않아도 건너뛰는 벼락 | 1.6 | O `nalbyeorak` | 상쇠 | 울음 | 잠김 |
| `yeouguseul` | 여우구슬 | shadow | 누르는 동안 끌고 다니는 구슬 | 0.7 | O `dalmaji` | 보름 구슬 |  |  |
| `deungjan` | 등잔 | fire | 던져서 불바다를 깐다 | 0.8 | O `deungjanmit` | 밑 빠진 등잔 |  |  |

처음부터 열린 연장 8개는 밤손님 여덟의 시작 연장이고, 그 각성 열쇠는 전부 처음부터 열린 패(`O`)다. 한 패는 연장 하나의 열쇠로만 썼다(O 17 · △ 7). 패 설계서의 규칙대로 한 패는 재주 하나의 열쇠도 될 수 있고, 재주 설계서가 이 24장 가운데 13장을 함께 쓴다(§9).

△ 열쇠의 연장 일곱 가운데 여섯(화승총 · 방울 · 솔잎 다발 · 도깨비불 등 · 호리병 · 다듬이 방망이)은 열쇠 패와 같은 업적으로 열린다(meta §5.1). 연장을 쥔 날부터 각성이 보이는 목표가 된다. 부채만 일찍(이경) 열리고 그 열쇠 새우 등은 바람잡이 족보로 늦게 열린다. 부채는 각성 없이도 서는 연장이라 그대로 둔다.

## 4. 밤손님

회피의 수는 `dash: { dist, time, iframes, cooldown, charges }` 다. 견줄 바탕은 족제비(132 · 0.18초 · 무적 0.26초 · 재충전 1.6초 · 2번)다.

### 족제비 `jokjebi`
- 이름 「족제비」 · 한 마디 「닭장 단골」 · 처음부터
- 소개: 「닭장 가는 길은 눈 감고도 안다.」 「빠르고, 두 번 연달아 피한다.」
- 바탕: `base: { maxHp: 100, moveSpeed: 200 }` · 연장 `saechong` · `startSkill: 'jwibulnori'`
- 회피: `{ dist: 132, time: 0.18, iframes: 0.26, cooldown: 1.6, charges: 2 }`. 짧고 빠르게 두 번. 한 번은 들어가는 데, 한 번은 나오는 데 쓴다.
- 버릇 「단골 솜씨」
  - `desc`: 「회피 뒤 첫 발이 꿰뚫는다.」
  - `detail`: 「회피 뒤 2초 안의 첫 발」 「피해 +50% · 꿰뚫기 +2」
  - `onDash`: `mem.keen = time + 2`.
  - `modifyShot(spec)`: `spec.source?.kind === 'weapon'` 이고 `mem.keen > time` 이면 `spec.pierce = (spec.pierce ?? 0) + 2`.
  - `onFire`: `mem.keen > time` 이면 `mem.arm = time + 1.5; mem.keen = 0` (탄이 날아가 닿을 때까지 기다린다).
  - `modifyHit(spec, target)`: 연장 타격일 때만. `mem.keen > time` 이면(탄 없이 바로 치는 연장) `mem.win = time + 0.15; mem.keen = 0`. 아니고 `mem.arm > time` 이면 `mem.win = time + 0.15; mem.arm = 0`. `mem.win > time` 이면 `spec.damage *= 1.5`.
  - 0.15초 창이라 딱총의 한 방, 꿰뚫는 화살 한 대가 통째로 "첫 발"이다. 등잔 밑(패)과 같은 박자로 겹친다.
- 고유 재주 「구린내」 · 재사용 14초
  - `desc`: 「둘레의 닭을 밀치고 기절시킨다.」
  - `detail`: 「둘레 150 · 기절 1.2초」 「독 구름이 1.6초 남는다」 「재사용 14초」
  - `cast`: `ctx.hitCircle(player.x, player.y, ar(150), { damage: lv(6), element: 'poison', knockback: 460, status: [{ id: 'stun', power: 1, duration: 1.2 }] })`.
  - 이어서 `ctx.zone({ x, y, shape: { kind: 'circle', r: 150 }, visual: 'poison', color: P.venom, duration: 1.6, tick: 0.4, damage: lv(2), element: 'poison', slow: 0.35 })`.
  - fx: `ring`(s 150, c `P.venom`) + `smoke`. 둘러싸였을 때 누르는 단추다. 누르고 나면 회피 두 번으로 빠져나갈 길이 난다.
  - 도안: 꼬리를 치켜든 족제비 뒤로 퍼지는 물결 세 줄.
- 싸우는 꼴: 들어가서 한 발, 나와서 한 발. 회피가 곧 장전이다.

### 여우 `yeou`
- 이름 「여우」 · 한 마디 「구슬 가진 것」
- 소개: 「꼬리가 몇인지 세어 본 닭은 없다.」 「연장은 거들 뿐이다. 재주로 잡는다.」
- 바탕: `base: { maxHp: 85, moveSpeed: 195 }` · 연장 `yeouguseul` · `startSkill: 'sumbakkokjil'`
- 회피: `{ dist: 150, time: 0.1, iframes: 0.3, cooldown: 2.4, charges: 1 }`. 걷지 않고 깜빡 사라졌다 나타난다. 떠난 자리에 분신이 1.5초 선다: 패시브 `onDash` 에서 `ctx.summon('geurimja', player.x, player.y, 1.5)`. 닭은 분신을 쫀다.
- 버릇 「아홉 꼬리」
  - `desc`: 「재주를 쓸수록 꼬리가 는다. 맞으면 준다.」
  - `detail`: 「꼬리 하나에 재주 피해 +5%. 아홉까지」 「4초에 하나씩 는다. 맞으면 셋을 잃는다」 「회피한 자리에 분신이 잠깐 남는다」
  - 꼬리 수 `n` = `ctx.counter('tails')` (판 내내 남는다. 0~9).
  - `onSkill`: `time ≥ (mem.next ?? 0)` 이고 `n < 9` 이면 `ctx.counter('tails', 1)`; `mem.next = time + 4`; `ctx.setMods('tails', [{ stat: 'skillPower', pct: 0.05 × n }])`; fx `text`(str 는 꼬리 수 숫자, c `P.shade`). 아홉이 되는 때에 `ctx.say` 「아홉.」.
  - `onHurt`: `ctx.counter('tails', −min(3, n))`; 같은 식으로 `ctx.setMods('tails', …)` 를 다시 건다. fx `ink`.
  - 아홉을 채우면 재주 피해 +45%. 맞지 않는 사람의 것이다. 화면 부탁(HUD): 초상 옆에 꼬리 수를 작은 점으로.
- 고유 재주 「재주넘기」 · 재사용 20초
  - `desc`: 「한 바퀴 넘는다. 재주가 전부 빨리 돈다.」
  - `detail`: 「6초 동안 재주 재사용이 3배로 흐른다」 「넘는 0.6초 동안은 맞지 않는다」 「재사용 20초」
  - `cast`: `ctx.addIframes(0.6)`; fx `ring`(s 90, c `P.shade`) + `ink`.
  - 패시브 `onActive`: `mem.flip = time + 6`. `onTick`: `mem.flip > time` 이면 `for (s of player.skills) ctx.refund(2 × ctx.dt, s.defId)` (재주 id 를 꼭 준다. 주지 않으면 고유 재주까지 당겨진다).
  - 6초 동안 재주 넷이 세 배로 나가고, 나갈 때마다 꼬리가 선다. 굿판(패)을 쥐면 누르는 순간 넷이 한꺼번에 나가고 이어서 세 배로 돈다.
  - 도안: 공중제비를 도는 여우의 옆모습, 꼬리가 원을 그린다.
- 싸우는 꼴: 구슬을 내보내 놓고 재주가 일하게 둔다. 맞지 않는 것이 곧 피해량이다.

### 부엉이 `bueongi`
- 이름 「부엉이」 · 한 마디 「소리 없는 것」
- 소개: 「날개 소리가 없다. 닭은 맞고서야 안다.」 「멀리서, 한 발로, 대장닭부터.」
- 바탕: `base: { maxHp: 80, moveSpeed: 185, critChance: 0.12 }` · 연장 `hwal` · `startSkill: 'yeonnalligi'`
- 회피: `{ dist: 230, time: 0.42, iframes: 0.5, cooldown: 2.6, charges: 1 }`. 길고 느린 활공이다. 날아가는 0.42초 내내 맞지 않고, 그동안 활을 모을 수 있다.
- 버릇 「숨죽이기」 · 표시: 서열
  - `desc`: 「쏘지 않고 참으면 다음 한 발이 세다.」
  - `detail`: 「1.5초 쏘지 않으면 다음 한 발 피해 +70%」 「그 한 발이 대장닭에 맞으면 +120%」 「대장닭을 잡으면 재사용이 4초씩 준다」
  - `onNodeEnter`: `mem.last = time`.
  - `onTick`: `!mem.ready` 이고 `time − mem.last ≥ 1.5` 이면 `mem.ready = true`; fx `spark`(밤손님 자리, c `P.moon`) + 작은 `sfx`.
  - `onFire`: `mem.last = time`; `mem.ready` 면 `mem.ready = false; mem.arm = time + 1.5`.
  - `modifyHit(spec, target)`: 연장 타격일 때만. `mem.ready` 면(탄 없이 바로 치는 연장) `mem.win = time + 0.15; mem.ready = false; mem.last = time`. 아니고 `mem.arm > time` 이면 `mem.win = time + 0.15; mem.arm = 0`. `mem.win > time` 이면 `spec.damage *= (target.leader && !target.boss) ? 2.7 : 1.7`.
  - `onUsurp`: `ctx.refund(4)` (재주 전부와 고유 재주).
  - 활은 모으는 0.8초에 0.7초만 더 참으면 늘 숨죽인 한 발이다. 빠른 연장을 들면 쏘다 쉬다 하는 박자가 생긴다.
- 고유 재주 「밤 사냥」 · 재사용 13초 · 표시: 서열
  - `desc`: 「겨눈 쪽의 대장닭 하나를 멀리서 꿰뚫는다.」
  - `detail`: 「피해 120 · 벽도 닭도 가리지 않는다」 「대장닭이 없으면 가장 큰 닭을 고른다」 「재사용 13초」
  - `cast`: 거리 1000 안의 `leader || boss` 인 닭 가운데 조준선과 각도 차가 가장 작은 것(0.7 rad 안). 없으면 그 가운데 가장 가까운 것. 그것도 없으면 `ctx.enemiesIn(player.x, player.y, 700)` 에서 `maxHp` 가 가장 큰 닭.
  - `ctx.hit(pick, { damage: lv(120), element: 'phys', critAdd: 0.25, knockback: 200 })`. fx: 밤손님에서 닭까지 가는 `beam`(c `P.white`) + 맞은 자리에 `feathers`.
  - 닭이 하나도 없으면 깃털만 날린다(재사용은 돈다).
  - 대장닭을 잡으면 버릇이 재사용 4초를 돌려준다. 후계자가 서는 1.6초 뒤에 또 겨눌 수 있다. 서열을 위에서부터 허무는 밤손님이다.
  - 도안: 위에서 내려다보는 부엉이 눈 둘과 그 사이의 화살 한 대.
- 싸우는 꼴: 멀리 떨어져 참았다가 한 발. 무리가 오면 활공으로 넘는다.

### 삵 `sak`
- 이름 「삵」 · 한 마디 「발톱」
- 소개: 「가까이 온 닭은 운이 없다.」 「멀리 있는 닭에게는 제가 간다.」
- 바탕: `base: { maxHp: 95, moveSpeed: 205 }` · 연장 `ttakchong` · `startSkill: 'ganggangsullae'`
- 회피: `{ dist: 150, time: 0.14, iframes: 0.22, cooldown: 1.9, charges: 1 }`. 가장 빠른 회피다. 피하는 데보다 덮치는 데 쓴다. 끝난 자리에서 앞을 할퀴고, 그걸로 닭을 잡으면 회피가 곧 다시 찬다.
- 버릇 「피 맛」
  - `desc`: 「가까이서 맞히면 더 아프고, 피를 빤다.」
  - `detail`: 「거리 120 안의 닭에게 피해 +25%」 「그 피해의 4%만큼 회복. 1초에 3까지」 「회피 끝에 할퀸다. 잡으면 2.5초에 한 번 또 뛴다」
  - 가까운가: `hypot(target.x − player.x, target.y − player.y) − target.radius ≤ 120`. 연장과 밤손님 자신의 타격(`source.kind` 가 `weapon` · `char`)에만 붙는다.
  - `modifyHit(spec, target)`: 가까우면 `spec.damage *= 1.25`.
  - `onHit(ev)`: 가까우면 `mem.acc += ev.damage × 0.04`. 1초마다 새로 여는 창에서 3 까지만 `ctx.heal`.
  - `onDashEnd`: `a = atan2(player.vy, player.vx)`; `mem.pounce = time`; `ctx.hitCone(player.x, player.y, a, 2.2, ar(70), { damage: lv(14), element: 'phys', knockback: 160 })`; fx `slash`(a, s 70).
  - `onKill(ev)`: `ev.source.kind === 'char'` 이고 `time − mem.pounce < 0.1` 이고 `time ≥ (mem.re ?? 0)` 이면 `mem.re = time + 2.5`; `ctx.buff('re', [{ stat: 'dashCooldown', mult: 0.05 }], 0.1)` (회피가 곧 찬다).
  - 2.5초에 한 번이다. 무적 0.22초짜리 회피가 병아리 떼에서 끝없이 이어지면 맞을 일이 없어진다. 2.5초면 덮치기를 세 번에 한 번 꼴로 공짜로 받는다.
- 고유 재주 「피바람」 · 재사용 16초
  - `desc`: 「둘레를 여섯 번 할퀸다. 잡은 만큼 낫는다.」
  - `detail`: 「1초 동안 둘레 110에 피해 9씩 6번」 「닭이 쓰러질 때마다 체력 +2. 12까지」 「재사용 16초」
  - `cast`: fx `ring`(s 110, c `P.celadon`) + `sfx`.
  - 패시브 `onActive`: `mem.cuts = 6; mem.next = time; mem.fed = 0`. `onTick`: `mem.cuts > 0` 이고 `time ≥ mem.next` 인 동안 `ctx.hitCircle(player.x, player.y, ar(110), { damage: lv(9), element: 'phys', knockback: 60 })`; fx `slash`(무작위 각, s 110); `mem.cuts −= 1; mem.next += 0.16; mem.cutAt = time`.
  - `onKill`: `time − (mem.cutAt ?? −9) < 0.3` 이고 `mem.fed < 12` 이면 `ctx.heal(2); mem.fed += 2`.
  - 할퀴는 타격은 훅 안이라 패를 다시 부르지 않는다. 가까운 타격이므로 버릇의 +25%는 붙는다.
  - 도안: 비스듬히 그은 발톱 자국 넷.
- 싸우는 꼴: 덮치고, 코앞에서 딱총을 비우고, 잡으면 또 덮친다. 체력은 닭에게서 돌려받는다.

### 도깨비 `dokkaebi`
- 이름 「도깨비」 · 한 마디 「씨름꾼」
- 소개: 「맞아도 웃는다. 때리면 더 웃는다.」 「씨름에서 진 적이 없다고 한다.」
- 바탕: `base: { maxHp: 150, moveSpeed: 172, armor: 1 }` · 연장 `buk` · `startSkill: 'ttakjichigi'`
- 회피: `{ dist: 170, time: 0.3, iframes: 0.34, cooldown: 3.0, charges: 1 }`. 피하지 않고 어깨로 밀고 간다. 길에 있던 닭은 날아간다.
- 버릇 「배짱」
  - `desc`: 「닭에 둘러싸일수록 덜 아프게 맞는다.」
  - `detail`: 「둘레 150 안의 닭 하나에 받는 피해 -6%」 「다섯 마리, -30%까지」 「회피는 어깨로 민다. 닿은 닭은 날아간다」
  - `modifyHurt(damage)`: `n = min(5, ctx.enemiesIn(player.x, player.y, 150).length)`; `damage × (1 − 0.06 × n)` 을 돌려준다.
  - `onDash`: `mem.ram = {}`. `onTick`: `player.dashT > 0` 이고 `ctx.every('ram', 0.05)` 이면 `ctx.enemiesIn(player.x, player.y, 46)` 가운데 `mem.ram` 에 없는 닭마다 `mem.ram[e.id] = 1; ctx.hit(e, { damage: lv(10), element: 'phys', knockback: 520, dirX, dirY })`. 방향은 회피 방향에 "밤손님 → 닭"을 반씩 섞는다. fx `dust`.
  - 물러설 까닭이 줄어드는 버릇이다. 무리 한가운데가 가장 안전한 자리가 된다.
- 고유 재주 「메치기」 · 재사용 11초 · 표시: 서열
  - `desc`: 「가까운 닭을 잡아 겨눈 쪽으로 메친다.」
  - `detail`: 「던진 닭에 피해 40 · 떨어진 둘레에 30」 「대장닭을 메치면 그 무리가 1초 굳는다」 「재사용 11초」
  - `cast`: `ctx.enemiesIn(player.x, player.y, 140)` 가운데 조준 방향과 각도 차가 가장 작은 닭 `t`. 없으면 헛손질(fx `dust`).
  - 우두머리면 들지 못한다: `ctx.hit(t, { damage: lv(60), element: 'phys', status: [{ id: 'stun', power: 1, duration: 0.35 }] })`; fx `shake`(s 0.3). 끝.
  - 아니면 `ctx.hit(t, { damage: lv(40), element: 'phys' })`; `ctx.knock(t, cos(aim), sin(aim), 1200 × min(4, massOf(t)))` (150쯤 날아간다).
  - 떨어질 자리 `(t.x + cos(aim) × 150, t.y + sin(aim) × 150)` 에 `ctx.zone({ shape: { kind: 'circle', r: 110 }, visual: 'slam', color: P.celadon, delay: 0.35, duration: 0, damage: lv(30), element: 'phys', knockback: 200, status: [{ id: 'stun', power: 1, duration: 0.8 }] })`.
  - `t.leader` 면 `world.enemies` 에서 `flockId === t.flockId` 인 산 닭(40마리까지)에게 `ctx.applyStatus(e, { id: 'stun', power: 1, duration: 1 })`. 대장이 날아가는 꼴을 본 무리는 굳는다.
  - 도안: 닭 한 마리를 머리 위로 든 팔 둘.
- 싸우는 꼴: 걸어 들어가 북을 친다. 둘러싸이면 하나를 집어 나머지에게 던진다.

### 너구리 `neoguri`
- 이름 「너구리」 · 한 마디 「덫 놓는 것」
- 소개: 「싸움은 덫과 동무들이 한다.」 「저는 뒤에서 등잔을 든다.」
- 바탕: `base: { maxHp: 95, moveSpeed: 188 }` · 연장 `deungjan` · `startSkill: 'paengichigi'`
- 회피: `{ dist: 120, time: 0.2, iframes: 0.26, cooldown: 2.2, charges: 2 }`. 짧은 뒷걸음이 두 번. 떠난 자리마다 덫이 남는다. 회피가 달아나는 길이자 덫 놓는 손이다.
- 버릇 「덫 놓기」
  - `desc`: 「회피한 자리에 덫이 남는다.」
  - `detail`: 「밟은 닭은 피해 18과 기절 1.2초」 「덫은 셋까지, 20초 동안 남는다」 「걸린 닭은 4초 동안 더 아프게 맞는다」
  - `onDash`: `ctx.shoot({ proj: 'p.trap', x: player.x, y: player.y, angle: 0, speed: 0, damage: lv(18), element: 'phys', life: 20, status: [{ id: 'stun', power: 1, duration: 1.2 }, { id: 'curse', power: 0.15, duration: 4 }] })`.
  - `p.trap`(§6): 가만히 있는 탄이다. 닭이 닿으면 물고 사라진다. `onHit` 에서 둘레 `ar(50)` 의 다른 닭에게 `ctx.applyStatus(o, { id: 'stun', power: 1, duration: 0.6 })`; fx `dust`. 같은 주인의 더 새 덫이 셋 이상이면 `update` 가 `p.life = 0` 으로 거둔다.
  - 꿰뚫기 스탯이 붙으면 덫이 그만큼 더 문다(연줄 한 장이면 두 번).
- 고유 재주 「허수아비」 · 재사용 15초
  - `desc`: 「허수아비를 세운다. 닭이 그쪽을 쫀다.」
  - `detail`: 「8초 동안 둘레 260의 닭을 끈다」 「쓰러지거나 때가 되면 터진다. 피해 40」 「재사용 15초」
  - `cast`: `pt = aimAt(ctx, 40, 300)`; `ctx.summon('heosuabi', pt.x, pt.y, 8)`. 터지는 일은 허수아비의 `brain` 이 한다(§7).
  - 도안: 팔을 벌린 허수아비, 어깨에 닭 한 마리.
- 싸우는 꼴: 허수아비 둘레에 등잔을 던지고 덫을 깔아 둔다. 닭이 제 발로 들어온다.

### 두꺼비 `dukkeobi`
- 이름 「두꺼비」 · 한 마디 「독 품은 것」
- 소개: 「느리다. 지나간 자리가 남는다.」 「삼키면 안 되는 것을 닭이 삼킨다.」
- 바탕: `base: { maxHp: 125, moveSpeed: 165 }` · 연장 `meokmul` · `startSkill: 'gonggi'`
- 회피: `{ dist: 260, time: 0.46, iframes: 0.52, cooldown: 3.4, charges: 1 }`. 가장 길고 가장 드문 회피다. 한 번 크게 뛰고, 떨어진 자리에 독이 튄다. 뛰는 내내 맞지 않는다.
- 버릇 「진 자리」
  - `desc`: 「지나간 자리에 독이 고인다.」
  - `detail`: 「1.2초마다 발밑에 독 웅덩이가 3.5초」 「웅덩이의 닭은 0.5초마다 중독 +1겹」 「뛰어내린 자리에는 크게 튄다」
  - `onTick`: `ctx.every('ooze', 1.2)` 이고 산 닭이 하나라도 있으면 `ctx.zone({ x: player.x, y: player.y, shape: { kind: 'circle', r: 44 }, visual: 'poison', color: P.venom, duration: 3.5, tick: 0.5, damage: lv(1), element: 'poison', status: [{ id: 'poison', power: lv(0.8), stacks: 1, duration: 4 }] })`. 살아 있는 웅덩이는 셋쯤이다.
  - `onDashEnd`: `ctx.hitCircle(player.x, player.y, ar(110), { damage: lv(16), element: 'poison', knockback: 260, status: [{ id: 'poison', power: lv(0.8), stacks: 3, duration: 4 }] })`; 같은 자리에 반지름 90 · 3초짜리 같은 웅덩이; fx `ring`(s 110, c `P.venom`) + `shake`(s 0.2).
- 고유 재주 「새끼 풀기」 · 재사용 12초
  - `desc`: 「새끼 두꺼비 셋이 닭에게 뛰어가 독으로 터진다.」
  - `detail`: 「새끼는 닭에게 뛰어가 터진다」 「둘레 70에 피해 14와 중독 5겹」 「재사용 12초」
  - `cast`: `i = −1, 0, 1` 에 대해 `ctx.summon('dukkeobi_saekki', player.x + cos(aim + 0.6 × i) × 30, player.y + sin(aim + 0.6 × i) × 30, 6)`. 뛰어가 터지는 일은 새끼의 `brain` 이 한다(§7).
  - 도안: 줄지어 뛰는 작은 두꺼비 셋.
- 싸우는 꼴: 천천히 돌며 바닥을 독과 먹물로 덮는다. 닭이 쫓아오는 길이 곧 싸움터다.

### 호랑이 `horangi`
- 이름 「호랑이」 · 한 마디 「담배 피우던 것」
- 소개: 「옛날 얘기에 나오는 그 호랑이다.」 「한 대 피우고 나면 한 방이 나온다.」
- 바탕: `base: { maxHp: 130, moveSpeed: 180 }` · 연장 `dambaetdae` · `startSkill: 'bulkkonnori'`
- 회피: `{ dist: 190, time: 0.24, iframes: 0.34, cooldown: 2.8, charges: 1 }`. 피한다기보다 지나간다. 지나간 길 둘레의 닭은 겁을 먹고 0.5초 굳는다: 패시브 `onDash` 에서 `mem.seen = {}`, `onTick` 에서 `player.dashT > 0` 이고 `ctx.every('awe', 0.05)` 이면 `ctx.enemiesIn(player.x, player.y, 130)` 가운데 처음 닿는 닭마다 `ctx.applyStatus(e, { id: 'stun', power: 1, duration: 0.5 })`. 피해는 없다.
- 버릇 「한 대」
  - `desc`: 「뜸을 들였다가 크게 한 방 친다.」
  - `detail`: 「6초마다 한 방이 찬다」 「찬 뒤 연장을 쏘면 앞발이 나간다. 피해 55」 「맞으면 2초 늦어진다」
  - `onNodeEnter`: `mem.g = 0`. `onTick`: `mem.g < 6` 이면 `mem.g += ctx.dt`. 6 에 닿는 틱에 `sfx`. 차 있는 동안 0.5초마다 fx `smoke`(밤손님 머리 위)로 알린다.
  - `onHurt`: `mem.g < 6` 이면 `mem.g = max(0, mem.g − 2)`. 다 찬 한 방은 맞아도 꺼지지 않는다.
  - `onFire(ev)`: `mem.g ≥ 6` 이면 `mem.g = 0`; `ctx.hitCone(player.x, player.y, ev.angle, 1.4, ar(190), { damage: lv(55), element: 'phys', knockback: 500, status: [{ id: 'stun', power: 1, duration: 0.6 }] })`; fx `slash`(a `ev.angle`, s 190, c `P.white`) + `shake`(s 0.35).
  - 앞발은 연장이 무엇이든 같은 꼴로 나간다. 담뱃대의 느린 구름 사이에 6초마다 큰 박자 하나가 들어온다.
- 고유 재주 「어흥」 · 재사용 18초 · 표시: 울음
  - `desc`: 「크게 운다. 둘레 닭이 굳고, 우는 닭은 네 배로 맞는다.」
  - `detail`: 「둘레 420의 닭이 1.5초 굳는다. 피해 20」 「우는 닭은 네 배로 맞는다」 「한 방이 바로 찬다 · 재사용 18초」
  - `cast`: `ctx.enemiesIn(player.x, player.y, ar(420))` 의 닭마다 `ctx.hit(e, { damage: lv(20) × (crowing(e) ? 4 : 1), element: 'phys', status: [{ id: 'stun', power: 1, duration: 1.5 }] })`. fx `ring`(s 420, c `P.white`) 두 겹 + `shake`(s 0.5) + `sfx`. `ctx.say` 「어흥.」.
  - 패시브 `onActive`: `mem.g = 6`.
  - 피해가 울음 게이지를 깎고 기절이 게이지를 멈춘다. 우는 닭이 여럿인 길목에서 한 번에 다 끊는 단추다. 누른 다음 쏘는 첫 발에 앞발이 따라 나간다.
  - 도안: 크게 벌린 호랑이 입, 그 앞에 물결 세 줄.
- 싸우는 꼴: 연기를 깔고 기다린다. 6초마다 한 방, 닭이 울면 어흥.

## 5. 연장

항목마다 1단계의 `fire` 를 먼저 적고, 2~5단계는 달라지는 것만 적는다. 탄의 생김새와 움직임은 §6 에 모았다.

### 새총 `saechong`
- 기운 `phys` · `auto` · `rate: 3.2` · 처음부터(족제비의 연장) · 손맛: 톡톡 끊어 맞히는 한 알
- `desc`: 「조약돌 한 발. 빠르고 곧다.」
- `detail`: 「피해 7 · 1초에 3.2발」 「사거리 520」
- 1단계 `fire`: `ctx.volley({ proj: 'p.pebble', angle: ev.angle, speed: 640, damage: 7, range: 520, pierce: 0, knockback: 70, count: 1, args: [0, 0] })`.
- 단계
  - 2 「조약돌이 닭 하나를 꿰뚫는다.」: `pierce: 1`, 피해 8.
  - 3 「세 번째 발마다 두 알이 나간다.」: `ev.shot % 3 === 0` 이면 `count: 2` (나란히).
  - 4 「같은 닭을 거푸 맞히면 더 아프다.」: `p.pebble.onHit` 에서 탄마다 첫 타격만 센다(`p.args[0]` 을 1 로). `mem.last === target.id` 면 `mem.streak = min(3, streak + 1)`, 아니면 `mem.last = target.id; mem.streak = 0`. `bonus(target, p.damage × 0.1 × mem.streak)`. 넷째 발부터 +30% 로 굳는다. 딴 닭을 맞히면 처음부터다.
  - 5 「더 세고 빠르다. 벽에 한 번 튕긴다.」: 피해 9, `speed: 760`, `bounce: 1`.
- 각성: 열쇠 `janggu` · 이름 「장단 새총」 · `desc` 「네 번째 발은 굵은 돌이 나간다.」
  - `ev.shot % 4 === 0` 인 발: 피해 ×3.4, `size: 1.8`, `pierce` +4, `knockback: 260`, `status: [{ id: 'stun', power: 1, duration: 0.35 }]`, `args: [0, 1]`. fx `shake`(s 0.12).
  - 톡, 톡, 톡, 쿵. 셋째 발의 두 알과 넷째 발의 굵은 돌이 엇박으로 돈다. 장구(패)는 타격을 세므로 박자가 또 따로 논다. 굵은 돌을 대장닭에게 맞추는 것이 솜씨다.
- 도안: Y 자 나뭇가지와 당겨진 줄, 조약돌 한 알.
- 혼자 있는 닭에게: 22.4 → 25.6 → 34.1 → 44.4 → 49.9. 각성 뒤 굵은 돌이 평균 +60% 와 기절을 얹는다.

### 활 `hwal`
- 기운 `phys` · `charge` · `rate: 2.5` · `chargeTime: 0.8` · 처음부터(부엉이의 연장) · 손맛: 모았다 놓는다
- `desc`: 「모아서 쏜다. 꿰뚫는다.」
- `detail`: 「다 모으면 피해 30 · 닭 둘을 꿰뚫는다」 「모으는 데 0.8초」 「덜 모으면 약하고 가깝다」
- 1단계 `fire`: `c = player.weapon.charge` (0.15~1), `full = c ≥ 0.98`.
  - `ctx.volley({ proj: 'p.arrow', angle: ev.angle, speed: 520 + 480 × c, damage: 8 + 22 × c, range: 380 + 340 × c, pierce: full ? 2 : 0, knockback: 60 + 140 × c, args: [0, 0, 0] })`.
  - 한 바퀴는 모으기 0.8초 + 쉬기 0.4초 = 1.2초다. 톡톡 끊어 쏘면(0.15만 모으면) 한 발 11에 0.52초라 조금 밑지고 꿰뚫지도 못한다.
  - `update`: 모으기가 1 에 닿는 틱에 `mem.fullAt = time`; fx `spark`(밤손님 자리, c `P.white`) + 작은 `sfx`. 다 모였다는 신호다.
- 단계 (다 모았을 때의 피해 30 → 34 → 40 → 40 → 50)
  - 2 「다 모은 화살이 닭 넷을 꿰뚫는다.」: `full` 일 때 `pierce: 4`, 피해 34.
  - 3 「꿰뚫을 때마다 화살이 더 아파진다.」: `args[0] = 1`. `p.arrow.onHit` 에서 `p.args[2] < 4` 이면 `p.damage *= 1.2; p.args[2] += 1` (네 번까지, ×2.07). 피해 40.
  - 4 「다 모인 순간에 놓으면 훨씬 아프다.」: `full` 이고 `time − mem.fullAt ≤ 0.2` 면 피해 ×1.3, `knockback` ×1.5, fx `flash`(s 0.2) + 다른 발사음.
  - 5 「다 모은 화살은 끝까지 다 꿰뚫는다.」: `full` 일 때 `pierce: 99`, `range: 920`, 피해 50.
- 각성: 열쇠 `solgae` · 이름 「솔개 활」 · `desc` 「화살이 멀리 날수록 굵고 아파진다.」
  - `full` 인 화살에 `args[1] = 1`. `onHit`: 날아온 거리 `d = p.age × p.speed`; `bonus(target, p.damage × min(0.9, 0.15 × d / 100))`. `update`: `p.radius = 5 × (1 + min(1, d / 600))`.
  - 600 을 날면 +90%. 솔개(패)는 밤손님과 닭 사이의 거리를 보고, 이 활은 화살이 난 거리를 본다. 둘은 곱해진다. 물러서서 쏠 까닭이 둘이 된다.
- 도안: 시위를 메긴 활과 화살 한 대, 옆에서 본 꼴.
- 혼자 있는 닭에게: 25.0 → 28.3 → 33.3 → 43.3 → 54.2 (제때 놓았을 때. 놓치면 5단계 41.7).

### 딱총 `ttakchong`
- 기운 `phys` · `auto` · `rate: 1.2` · 처음부터(삵의 연장) · 손맛: 바짝 붙어 퍼붓는다
- `desc`: 「가까이서 여러 알이 퍼진다.」
- `detail`: 「한 번에 6알 · 알마다 피해 4」 「1초에 1.2번 · 사거리 230」
- 1단계 `fire`: `ctx.volley({ proj: 'p.cap', angle: ev.angle, speed: 700, damage: 4, range: 230, knockback: 110, count: 6, spread: 0.56, jitter: 0.05, args: [L, A ? 1 : 0] })`. fx `shake`(s 0.1).
- 단계
  - 2 「바짝 붙어 쏘면 닭이 나가떨어진다.」: `p.cap.onHit` 에서 `p.age × p.speed ≤ 100` 이면 `bonus(target, p.damage × 0.25)` 와 `ctx.knock(target, cos(p.angle), sin(p.angle), 165)`.
  - 3 「한 번에 8알이 나간다.」: `count: 8`.
  - 4 「닭을 쓰러뜨린 알은 뚫고 나간다.」: `onHit` 에서 `target.dead` 면 `false` 를 돌려준다.
  - 5 「한 번 당기면 두 번 터진다.」: `fire` 가 `mem.again = time + 0.14` 를 적고, `update` 가 그때 `player.aim` 쪽으로 `count: 5, spread: 0.3` 인 같은 알을 한 번 더 쏜다(발사 횟수에는 넣지 않는다. `ctx.fx('sfx', …, { str: 'ttakchong' })`).
- 각성: 열쇠 `hwayak` · 이름 「화약 딱총」 · `desc` 「알이 터지며 닭에 불을 붙인다.」
  - `p.cap.onExpire`: `ctx.hitCircle(p.x, p.y, ar(38), { damage: 3, element: 'fire', status: [{ id: 'burn', power: 3, duration: 2.5 }], noProc: true })`; fx `explode`(s 38, c `P.wisp`). 맞아서 사라질 때도, 사거리 끝에서도 터진다.
  - 열세 알이 열세 번 터진다. 코앞의 닭 하나는 한 번 당길 때 39 를 더 받고, 둘레의 닭은 전부 불이 붙는다. 화약 주머니(패)의 심지를 제 손으로 까는 연장이 된다.
- 도안: 짧고 굵은 총열, 총구에서 튀는 점 다섯.
- 혼자 있는 닭에게(다 맞았을 때): 28.8 → 28.8(붙으면 36) → 38.4 → 38.4 → 62.4(붙으면 78).

### 화승총 `hwaseung`
- 기운 `fire` · `auto` · `rate: 0.55` · 잠김 · 손맛: 느리고 무거운 한 발 · 표시: 서열
- `desc`: 「느리다. 한 발이 아주 세다.」
- `detail`: 「피해 40 · 화상 3초」 「1.8초에 한 발 · 사거리 900」
- 1단계 `fire`: `ctx.volley({ proj: 'p.slug', angle: ev.angle, speed: 1500, damage: 40, element: 'fire', range: 900, pierce: 0, knockback: 320, status: [{ id: 'burn', power: 3, duration: 3 }], args: [L, A ? 1 : 0, 0] })`. fx `shake`(s 0.25) + 총구에 `smoke`.
- 단계
  - 2 「대장닭이 맞으면 훨씬 아프다.」: `p.slug.onHit` 에서 `target.leader && !target.boss` 면 `bonus(target, p.damage × 0.6, 'fire')`.
  - 3 「탄이 닭 둘을 더 꿰뚫는다.」: `pierce: 2`, 피해 48.
  - 4 「한 발에 쓰러뜨리면 곧 한 발 더 쏜다.」: `onHit` 에서 `target.dead` 면 `mem.free = time + 0.35`. `update`: 그때가 되면 `mem.free = 0`, `player.input.fire` 가 눌려 있을 때 같은 탄을 `player.aim` 쪽으로 한 발 쏜다. 덤 발이 또 쓰러뜨리면 또 나간다. 원래의 재사용은 건드리지 않는다.
  - 5 「맞은 자리가 터진다.」: 탄마다 첫 타격에서 한 번(`p.args[2]`). `ctx.hitCircle(target.x, target.y, ar(70), { damage: 20, element: 'fire', knockback: 160, status: [{ id: 'burn', power: 5, duration: 3 }], noProc: true })`. 피해 56, 화상 세기 5.
- 각성: 열쇠 `dalgunindu` · 이름 「달군 화승총」 · `desc` 「불타는 닭을 맞히면 화상이 터져 나온다.」
  - 각성 뒤에는 탄에 `status` 를 싣지 않는다. `onHit` 에서 `b = target.statuses.burn` 을 먼저 본다.
  - `b` 가 살아 있으면 `ctx.hitCircle(target.x, target.y, ar(90), { damage: b.power × b.t × 1.5, element: 'fire', raw: true, noProc: true })`; fx `explode`(s 90, c `P.wisp`).
  - 그 뒤 `ctx.applyStatus(target, { id: 'burn', power: b ? 10 : 5, duration: 3 })`. 터뜨린 닭에는 두 배로 굵은 불이 다시 붙는다.
  - 첫 발로 붙이고 둘째 발로 터뜨린다. 남이 붙인 불(등잔, 불똥, 봉화)도 터진다. 달군 인두(패)는 맞힐 때마다 화상을 한 번 더 물리므로 둘이 같은 닭을 두고 겹친다.
- 도안: 긴 총열과 타들어 가는 심지.
- `unlock`: `ach.heundeulgi` (`set:heundeulgi ≥ 3`, 어림 8:00)
- 혼자 있는 닭에게(화상 포함): 26.9 → 26.9(대장닭 40) → 31.3 → 31.3 → 50.0(대장닭 68). 4단계의 덤 발은 병아리 떼에서 0.35초에 한 발이 된다.

### 부채 `buchae`
- 기운 `wind` · `auto` · `rate: 1.6` · 잠김 · 손맛: 넓은 물결로 민다
- `desc`: 「칼바람이 넓게 나가 밀어낸다.」
- `detail`: 「피해 12 · 닭을 모두 지나간다」 「1초에 1.6번 · 사거리 300」
- 1단계 `fire`: `ctx.volley({ proj: 'p.gust', angle: ev.angle, speed: 420, damage: 12, element: 'wind', range: 300, knockback: 260, args: [0] })`. `p.gust` 는 반지름 30 의 넓은 탄이고 `onHit` 이 늘 `false` 다.
- 단계
  - 2 「바람이 갈수록 넓어진다.」: `args[0] = 1`. `p.gust.update` 가 `p.radius = 30 × (1 + min(1, p.age / 0.6))` 로 60 까지 키운다. 피해 14.
  - 3 「밀려나 벽에 닿은 닭은 기절한다.」: `onHit` 에서 `mem.fly[target.id] = { until: time + 0.5 }` (24마리까지). `update`(0.05초마다): 밀려나는 중(`hypot(e.kx, e.ky) ≥ 120`)인 닭의 진행 방향 `e.radius + 8` 앞이 `world.blocked` 면 `ctx.hit(e, { damage: 10, element: 'wind', status: [{ id: 'stun', power: 1, duration: 0.8 }], noProc: true })`; fx `dust`; 목록에서 뺀다.
  - 4 「바람이 두 겹이다. 뒤의 것은 닭의 탄을 쓴다.」: `mem.q` 에 0.15초 뒤를 예약해 같은 각도로 피해 60% 짜리를 한 번 더 보낸다(`args[1] = 1`). `update`(0.1초마다): `mine(ctx, 'p.gust')` 가운데 `args[1] === 1` 인 것마다 `ctx.clearBullets(p.x, p.y, p.radius)`. 바람이 지나간 길의 닭 탄이 사라진다. 1초에 1.6번, 폭 60~120 의 길이라 탄막을 다 지우지는 못하고 앞길을 튼다.
  - 5 「바람 맞은 닭이 한동안 굼뜨다.」: `status: [{ id: 'slow', power: 0.4, duration: 1.5 }]`, 피해 17.
- 각성: 열쇠 `saeudeung` · 이름 「파초선」 · `desc` 「밀려난 닭이 다른 닭까지 쓸고 간다.」
  - `knockback: 520`. `update`(0.05초마다): `mem.fly` 의 밀려나는 닭마다 `ctx.enemiesIn(e.x, e.y, e.radius + 16)` 의 다른 닭(닭 하나가 여섯까지)에게 `ctx.hit(o, { damage: 8, element: 'wind', knockback: 260, dirX: e.kx, dirY: e.ky, noProc: true })`. 맞은 닭도 `mem.fly` 에 들어가 한 번 더 이어진다(두 다리까지).
  - 닭이 닭을 친다. 새우 등(패)은 부딪칠 때 둘 다 다치게 하므로, 빽빽한 무리에 한 번 부치면 줄줄이 넘어간다.
- 도안: 반쯤 편 쥘부채와 바람결 세 줄.
- `unlock`: `ach.igyeong` (`max:act ≥ 2`, 어림 0:30)
- 혼자 있는 닭에게: 19.2 → 22.4 → 22.4(벽에 몰면 +10과 기절) → 35.8 → 43.5. 지나간 길의 닭이 다 맞는 연장이라 한 마리 값은 낮게 잡았다.

### 방울 `bangul`
- 기운 `moon` · `auto` · `rate: 1.1` · 잠김 · 손맛: 제 둘레로 퍼지는 고리 · 표시: 울음
- `desc`: 「울리면 고리가 퍼진다.」
- `detail`: 「둘레 170에 피해 18」 「1초에 1.1번」
- 1단계 `fire`: 탄이 없다. `mem.n += 1`; `mem.rings` 에 `{ x: player.x, y: player.y, t0: time, R: ar(170), dmg: 18 × ms, hit: {} }` 를 넣는다. fx `ring`(s R, c `P.moon`).
  - `update`: 고리마다 반지름 `r = R × min(1, (time − t0) / 0.3)`. 중심에서 `r` 안에 들어온 닭 가운데 아직 안 맞은 닭에게 `ctx.hit(e, { damage: dmg, element: 'moon', knockback: 90, dirX: e.x − x, dirY: e.y − y })`. 0.3초에 다 퍼진다. 가까운 닭이 먼저 맞는다. 고리의 중심은 울린 자리에 남는다.
- 단계
  - 2 「우는 닭은 고리에 두 배로 맞는다.」: `crowing(e)` 면 피해 ×2. 울음은 받은 피해만큼 깎이므로 고리 한 번이 두 번 몫을 한다.
  - 3 「세 번째 울림은 멀리 퍼진다.」: `mem.n % 3 === 0` 이면 `R` ×1.65, 피해 ×1.5. 기본 피해 21.
  - 4 「고리가 돌아오며 한 번 더 친다.」: 다 퍼진 뒤 0.3초 동안 `r` 이 `R` 에서 0 으로 줄어든다. 줄어드는 고리가 닭의 거리를 지나칠 때 피해 40% 를 한 번 더 준다(밀지 않는다).
  - 5 「가만히 서서 울리면 고리가 넓고 세다.」: `stillFor(ctx) ≥ 0.4` 면 `R` ×1.4, 피해 ×1.25. 기본 피해 24.
- 각성: 열쇠 `gutpan` · 이름 「칠성 방울」 · `desc` 「일곱 번째 울림에 크게 굿이 난다.」
  - `mem.n % 7 === 0` 인 울림: `R` ×2.5(세 번째 울림의 몫은 치지 않는다), 피해 ×3, `status: [{ id: 'stun', power: 1, duration: 0.6 }]`, 그리고 `ctx.refund(1.5)` (재주 전부와 고유 재주). fx `flash`(c `P.moon`, s 0.3) + `shake`(s 0.3).
  - 여섯 번을 세며 기다리는 연장이 된다. 굿판(패)은 고유 재주에 재주를 묶고, 칠성 방울은 6.4초마다 그 고유 재주를 1.5초씩 당긴다.
- 도안: 손잡이에 방울 일곱이 달린 무당 방울.
- `unlock`: `ach.gutpan` (`awakens ≥ 5`, 어림 18:00)
- 혼자 있는 닭에게: 19.8 → 19.8(우는 닭 39.6) → 27.0 → 37.7 → 43.1(서서 53.9).

### 엽전 꾸러미 `yeopjeon`
- 기운 `phys` · `auto` · `rate: 2.0` · 잠김 · 손맛: 닭에서 닭으로 튄다 · 표시: 서열
- `desc`: 「던진 엽전이 튕겨 다닌다.」
- `detail`: 「피해 7 · 닭 둘에게 더 튄다」 「튈 때마다 피해 80%」 「1초에 2번 · 사거리 460」
- 1단계 `fire`: `ctx.volley({ proj: 'p.coin', angle: ev.angle, speed: 760, damage: 7, range: 460, knockback: 50, args: [2, −1, −1, 0] })`. `args` = [남은 튐, 바로 앞 닭, 그 앞 닭, 튄 횟수].
  - `p.coin.onHit(p, target, ctx)`: 남은 튐이 0 이면 끝. 아니면 `ctx.enemiesIn(target.x, target.y, 180)` 에서 맞은 닭과 `args[1]` · `args[2]` 의 닭을 뺀 가장 가까운 닭 `next` 를 고른다.
  - `next` 가 있으면 `a` = 그쪽 각도, 맞은 닭의 가장자리 바깥 `(target.x + cos a × (target.radius + 8), …)` 에서 `ctx.shoot({ proj: 'p.coin', angle: a, speed: 760, damage: 기본 × f^(i + 1), range: 220, knockback: 50, args: [남은 튐 − 1, target.id, p.args[1], i + 1] })`. `i` = 튄 횟수, `f` = 0.8. 기본 피해에서 다시 셈하므로 스탯은 토막마다 한 번만 붙는다.
  - `next` 가 없고 맞은 닭이 살아 있으면 제자리 되튐: `ctx.shoot({ proj: 'p.cointoss', x: target.x, y: target.y, tx: target.x, ty: target.y, angle: 0, speed: 1, damage: 0, args: [기본 × f^(i + 1)] })`. 엽전이 위로 튀었다가 0.3초 뒤 그 닭 머리에 떨어진다. `p.cointoss.onExpire`: `ctx.hitCircle(p.x, p.y, 24, { damage: p.args[0], element: 'phys' })`. 되튐은 한 번 던질 때 한 번뿐이다.
- 단계
  - 2 「엽전이 대장닭을 먼저 찾아 튄다.」: `next` 를 고를 때 180 안에 `leader` 가 있으면 그 닭이 먼저다. 대장닭에게 튀는 토막은 피해 ×1.3.
  - 3 「두 번 더 튄다.」: 남은 튐 4, 피해 8.
  - 4 「튈수록 엽전이 더 아파진다.」: `f` = 1.15. 약해지던 것이 거꾸로 된다. 다섯째 닭은 첫 닭의 1.75배를 맞는다.
  - 5 「세 번째에는 엽전 셋을 한꺼번에 던진다.」: `ev.shot % 3 === 0` 이면 `count: 3, spread: 0.24`.
- 각성: 열쇠 `pandon` · 이름 「판돈 꾸러미」 · `desc` 「엽전에 쓰러진 닭에서 엽전이 흩어진다.」
  - `onHit` 에서 `target.dead` 면 그 자리에서 무작위 세 방향으로 `p.coin` 셋(기본 피해, 남은 튐 2, `range: 200`). 1초에 여섯 번까지. 흩어진 엽전이 또 쓰러뜨리면 또 흩어진다.
  - 대장닭과 우두머리는 두 번 맞을 때마다(`mem.lb[target.id]`) 제자리 되튐 하나를 덤으로 받는다. 잡을 닭이 없는 우두머리전에서도 값이 난다.
  - 판돈(패)은 대장닭이 쓰러질 때 엽전을 준다. 이 꾸러미는 대장닭부터 찾아가므로 둘이 같은 닭을 노린다.
- 탄의 색: 엽전 탄은 청자색이다. 치자색은 주울 것의 색이라 쓰지 않는다.
- 도안: 끈에 꿴 엽전 한 줄, 끝의 한 닢이 떨어져 나간다.
- `unlock`: `ach.gugyeong` (`events ≥ 20`, 어림 2:30)
- 혼자 있는 닭에게(되튐 포함): 25.2 → 25.2 → 28.8 → 34.4 → 57.3. 닭 다섯이 모여 있으면 4단계의 한 닢이 53.9 를 나눠 준다.

### 솔잎 다발 `solip`
- 기운 `poison` · `auto` · `rate: 9` · 잠김 · 손맛: 쏟아붓는 줄기
- `desc`: 「아주 빠르게 쏟아지는 바늘.」
- `detail`: 「피해 2 · 1초에 9발」 「맞을 때마다 중독 1겹. 20겹까지」 「사거리 400」
- 1단계 `fire`: `ctx.volley({ proj: 'p.needle', angle: ev.angle, speed: 820, damage: 2, element: 'poison', range: 400, knockback: 10, jitter: 0.09, count: 1, status: [{ id: 'poison', power: 0.4, stacks: 1, duration: 3 }], args: [L] })`.
  - 겹이 다 차는 데 2.2초. 다 차면 중독만 1초에 8 이다. 줄기를 한 닭에 대고 있어야 값이 난다.
- 단계
  - 2 「쏠수록 바늘이 한 줄로 모인다.」: `jitter = max(0.02, 0.09 − 0.07 × min(1, heldFor / 1.5))`. 중독 세기 0.5.
  - 3 「두 번에 한 번은 바늘이 둘씩 나간다.」: `ev.shot % 2 === 0` 이면 `count: 2`.
  - 4 「중독이 스무 겹 찬 닭은 독이 터진다.」: `p.needle.onHit` 에서 `target.statuses.poison.stacks ≥ 20` 이고 `gate(ctx, 'pop', target.id, 3)` 이면 `ctx.hitCircle(target.x, target.y, ar(90), { damage: 16, element: 'poison', status: [{ id: 'poison', power: 0.5, stacks: 6, duration: 3 }], noProc: true })`; fx `ring`(s 90, c `P.venom`).
  - 5 「바늘이 늘 둘씩 나간다.」: `count: 2`. 중독 세기 0.6.
- 각성: 열쇠 `hwimori` · 이름 「솔잎 소나기」 · `desc` 「쉬지 않고 쏘면 바늘 줄이 늘어난다.」
  - `count += min(3, floor(heldFor / 1.5))`. 1.5초마다 한 줄씩, 다섯 줄까지. 손을 떼면 두 줄로 돌아간다.
  - 휘모리(패)는 쉬지 않고 쏘면 손이 빨라진다. 같은 버릇에 값이 둘 붙는다. 맞으면 휘모리는 끊기지만 줄 수는 남는다.
- 도안: 묶은 솔잎 다발, 끝에서 바늘 셋이 빠져나간다.
- `unlock`: `ach.seoreungogae` (`max:level ≥ 30`, 어림 7:00)
- 혼자 있는 닭에게(겹이 다 찬 뒤): 26 → 28 → 37 → 42 → 53.

### 도깨비불 등 `dokkaebibul`
- 기운 `fire` · `auto` · `rate: 1.3` · 잠김 · 손맛: 놓아 보내면 쫓아간다 · 표시: 울음
- `desc`: 「느린 불덩이가 닭을 쫓아간다.」
- `detail`: 「피해 16 · 화상 3초」 「1초에 1.3개 · 2.6초 동안 쫓는다」 「벽과 소품을 지나간다」
- 1단계 `fire`: `ctx.volley({ proj: 'p.wisp', angle: ev.angle, speed: 250, damage: 16, element: 'fire', life: 2.6, pierce: 0, knockback: 30, count: 1, status: [{ id: 'burn', power: 2, duration: 3 }], args: [L, A ? 1 : 0, 0, −1] })`. `p.wisp` 는 `ghost` 다. 모퉁이 뒤로 쏘아 보낼 수 있다.
- 단계
  - 2 「불덩이가 닭 하나를 지나 다음 닭도 친다.」: `pierce: 1`, 피해 18.
  - 3 「불덩이가 둘씩 나간다.」: `count: 2, spread: 0.5`, 하나에 피해 12.
  - 4 「우는 닭이 있으면 그 닭부터 쫓는다.」: `p.wisp.update` 가 0.2초마다 700 안의 `crowing(e)` 인 닭 가운데 가장 가까운 것을 `p.args[3]` 에 적고, 있으면 그쪽으로 초당 4.5 rad 씩 돈다(없으면 `homing` 이 하던 대로). `onHit` 에서 우는 닭이면 `bonus(target, p.damage × 0.5, 'fire')`.
  - 5 「닭을 쓰러뜨린 불덩이는 커져서 또 간다.」: `onHit` 에서 `target.dead` 이고 `p.args[2] < 3` 이면 `p.damage *= 1.4; p.radius *= 1.2; p.life += 1; p.args[2] += 1` 하고 `false` 를 돌려준다. 하나에 피해 15, 화상 세기 4.
- 각성: 열쇠 `honbul` · 이름 「혼불 등」 · `desc` 「불타다 쓰러진 닭에서 도깨비불이 나온다.」
  - `hooks.onKill(ev)`: `ev.statuses.includes('burn')` 이고 `capped(ctx, 'lit', 6)` 이면 (ev.x, ev.y) 에서 무작위 방향으로 `p.wisp` 하나(피해 9, `life: 2.6`, 화상 세기 4).
  - 불타다 쓰러진 닭이 다음 불덩이가 된다. 누가 붙인 불이든 듣는다(들불 · 봉화와 묶인다). 1초에 여섯이 한도다. 혼불(패)은 울음을 끊은 자리에 불을 퍼뜨리고, 이 등은 우는 닭부터 찾아간다.
- 도안: 손잡이 달린 등, 안에서 빠져나오는 불꽃 하나.
- `unlock`: `ach.moksuin` (`crowCuts ≥ 500`, 어림 12:30)
- 혼자 있는 닭에게(화상 포함): 22.8 → 25.4 → 33.2 → 33.2(우는 닭 48.8) → 43.0.

### 북 `buk`
- 기운 `phys` · `auto` · `rate: 1.2` · 처음부터(도깨비의 연장) · 손맛: 코앞을 후려친다 · 표시: 서열
- `desc`: 「앞을 크게 친다. 멀리 밀어낸다.」
- `detail`: 「앞쪽 부채꼴 120에 피해 25」 「1초에 1.2번 · 크게 밀어낸다」
- 1단계 `fire`: 탄이 없다. `ctx.enemiesIn(player.x, player.y, ar(120) + 40)` 가운데 거리가 `ar(120) + e.radius` 안이고 조준과의 각도 차가 0.95 rad 안인 닭마다 `ctx.hit(e, { damage: 25 × ms, element: 'phys', knockback: 420 })`. (맞은 닭을 알아야 하는 단계가 있어 `hitCone` 대신 손으로 돈다.) fx `slash`(a `ev.angle`, s 120) + `shake`(s 0.2).
- 단계
  - 2 「세 번째 북은 온 둘레를 치고 탄을 턴다.」: `ev.shot % 3 === 0` 이면 각도를 보지 않고 둘레 `ar(140)` 전부에 피해 ×1.2, 그리고 `ctx.clearBullets(player.x, player.y, ar(140))`. fx `ring`(s 140) + `shake`(s 0.35). 덩, 덩, 쿵. 2.5초에 한 번 제 둘레의 탄을 털어 내는 박자가 코앞에 서야 하는 연장의 숨구멍이다.
  - 3 「북에 맞은 닭마다 보호막이 쌓인다.」: 맞힌 수만큼(한 번에 4까지) `ctx.addShield`. `player.shield` 가 20 을 넘지 않게 준다. 피해 28.
  - 4 「바짝 붙은 닭일수록 더 아프게 맞는다.」: 거리 40 안이면 +40%, 100 에서 0 이 되게 곧게 줄인다.
  - 5 「북소리가 앞으로 한 번 더 울려 나간다.」: 친 뒤 `ctx.shoot({ proj: 'p.boom', x: player.x + cos × 96, y: player.y + sin × 96, angle: ev.angle, speed: 520, damage: 14, range: 260, knockback: 200 })`. `p.boom` 은 닭을 모두 지나간다.
- 각성: 열쇠 `pungbibaksan` · 이름 「신문고」 · `desc` 「무리의 닭을 치면 대장닭도 같이 맞는다.」
  - 북에 맞은 닭마다(한 번에 여섯까지) 메아리를 보낸다. 맞은 닭이 무리의 닭이면 700 안에 있는 그 무리(`flockId`)의 산 대장닭에게 `ctx.hit(leader, { damage: 28 × 0.4, element: 'phys', noProc: true })`.
  - 맞은 닭이 대장닭이면 거꾸로 그 무리의 닭 여섯까지에게 같은 메아리. 무리가 없는 닭과 우두머리는 제 몸에 한 번 더 받는다. fx `chain`(맞은 닭 → 받는 닭, c `P.celadon`).
  - 아래를 치면 위가 운다. 대장닭이 뒤에 숨어 있어도 무리를 두드리면 닳고, 쓰러지면 풍비박산(패)이 남은 무리를 날린다.
- 도안: 북 하나와 북채 하나, 북면에서 퍼지는 둥근 금.
- 혼자 있는 닭에게: 30.0 → 32.0 → 35.8 → 50.2(바짝 붙어서) → 67.0. 코앞에 서야 하는 값이다.

### 먹물통 `meokmul`
- 기운 `shadow` · `auto` · `rate: 1.4` · 처음부터(두꺼비의 연장) · 손맛: 바닥에 웅덩이를 칠한다
- `desc`: 「뿌린 자리에 먹물이 고인다.」
- `detail`: 「떨어질 때 피해 7 · 웅덩이는 3초」 「웅덩이는 1초에 피해 5 · 둔화」 「1초에 1.4번」
- 1단계 `fire`: `pt = aimAt(ctx, 60, 380)`; `ctx.shoot({ proj: 'p.inkblob', angle: ev.angle, speed: 1, damage: 0, element: 'shadow', tx: pt.x, ty: pt.y, args: [L, A ? 1 : 0, 0] })`. 0.45초 뒤에 떨어진다.
  - `p.inkblob.onExpire`: `ctx.hitCircle(p.x, p.y, ar(46), { damage: 7, element: 'shadow', knockback: 40 })`.
  - 이어서 `ctx.zone({ x: p.x, y: p.y, shape: { kind: 'circle', r: 52 }, visual: 'ink', color: P.shade, duration: 3, tick: 0.5, damage: 2.5, element: 'shadow', slow: 0.3 })`. `mem.pud` 에 `{ x, y, r, until }` 을 적어 둔다.
  - 살아 있는 웅덩이는 넷쯤. 겹쳐 뿌리면 겹친 만큼 아프고, 흩어 뿌리면 길이 막힌다.
- 단계
  - 2 「웅덩이가 넓어지고 오래 남는다.」: 반지름 64, 4초.
  - 3 「먹물에 젖은 닭은 저주에 걸린다.」: 웅덩이에 `status: [{ id: 'curse', power: 0.1, duration: 2 }]`. 저주는 누구의 피해든 키운다. 함께하기에서 값이 크다.
  - 4 「웅덩이 위에 또 뿌리면 먹물이 튄다.」: 떨어진 자리가 `mem.pud` 의 산 웅덩이 안이면 떨어지는 피해 ×2, 그리고 둘레 70~100 의 무작위 네 자리로 작은 먹물(`size: 0.6, args[2] = 1`)을 던진다. 작은 먹물은 피해 3 · 반지름 30 · 2초짜리 웅덩이를 남기고 더 튀지 않는다.
  - 5 「웅덩이가 마를 때 한 번 솟구친다.」: 웅덩이가 끝나는 시각에 `update` 가 `ctx.hitCircle(x, y, r, { damage: 20, element: 'shadow' })`; fx `ink`(n 8). 떨어지는 피해 9.
- 각성: 열쇠 `sal` · 이름 「부적 먹물」 · `desc` 「저주 걸린 닭이 쓰러지면 먹물이 고인다.」
  - `hooks.onKill(ev)`: `ev.statuses.includes('curse')` 이고 `capped(ctx, 'cur', 6)` 이면 (ev.x, ev.y) 에 지금 단계의 웅덩이 하나를 깐다(떨어지는 피해는 없다).
  - 웅덩이가 저주를 걸고, 저주 걸린 닭이 쓰러져 웅덩이가 된다. 살(패)은 맞히기만 해도 저주를 붙이므로 재주로 잡은 닭도 먹물이 된다.
- 도안: 기울어진 먹물통과 바닥의 얼룩 하나.
- 혼자 있는 닭에게(웅덩이 절반에 걸쳐 있을 때): 20 → 24 → 26 → 30 → 49. 닭이 가만히 서 있으면 훨씬 높다. 우두머리가 멈추는 때를 노리는 연장이다.

### 고드름 `godeureum`
- 기운 `frost` · `auto` · `rate: 1.5` · 잠김 · 손맛: 줄 세워 꿰뚫는 창
- `desc`: 「서리 창. 닭을 꿰뚫고, 거푸 맞으면 언다.」
- `detail`: 「피해 14 · 닭 셋을 꿰뚫는다」 「서리 34%. 다 차면 1.6초 빙결」 「1초에 1.5번 · 사거리 620」
- 1단계 `fire`: `ctx.volley({ proj: 'p.icicle', angle: ev.angle, speed: 900, damage: 14, element: 'frost', range: 620, pierce: 3, knockback: 40, count: 1, status: [{ id: 'chill', power: 0.34, duration: 3 }], args: [L, 0] })`. 세 번 맞으면 언다.
- 단계
  - 2 「얼어붙은 닭을 맞히면 훨씬 아프다.」: `p.icicle.onHit` 에서 `hasStatus(target, 'freeze')` 면 `bonus(target, p.damage × 0.8, 'frost')`. 얼린 그 창부터 듣는다.
  - 3 「창이 끝까지 꿰뚫고 벽에 서리를 남긴다.」: `pierce: 99`, `range: 820`, 피해 16. `onExpire` 에서 진행 방향 10 앞이 `world.blocked` 면 `ctx.zone({ x: p.x, y: p.y, shape: { kind: 'circle', r: 46 }, visual: 'frost', color: P.ice, duration: 2, tick: 0.5, damage: 2, element: 'frost', slow: 0.4, status: [{ id: 'chill', power: 0.15, duration: 3 }] })`.
  - 4 「언 닭을 꿰뚫은 창은 셋으로 갈라진다.」: 얼어붙은 닭을 맞힌 창은 한 번만(`p.args[1]`) 그 닭의 뒤쪽 가장자리에서 ±0.35 rad 로 `p.icicle` 둘을 더 쏜다(피해 60%, `range: 300, pierce: 2, args: [L, 1]`).
  - 5 「창이 두 줄로 나간다.」: `count: 2` (나란히), 하나에 피해 13.
- 각성: 열쇠 `eoreumkkeul` · 이름 「처마 고드름」 · `desc` 「언 닭 머리 위로 고드름이 떨어진다.」
  - `update`(0.1초마다): 800 안의 `hasStatus(e, 'freeze')` 인 닭 가운데 `gate(ctx, 'drop', e.id, 4)` 인 닭마다 `ctx.zone({ x: e.x, y: e.y, shape: { kind: 'circle', r: 50 }, visual: 'frost', color: P.ice, delay: 0.35, duration: 0, damage: 30, element: 'frost', status: [{ id: 'chill', power: 0.5, duration: 3 }] })`; fx `snow`.
  - 누가 얼렸든 떨어진다. 떨어진 고드름은 얼어붙은 닭을 맞힌 타격이라 얼음끌(패)이 그 자리에서 깬다. 둘레의 닭에는 서리가 반쯤 찬다.
- 도안: 처마 끝에 매달린 고드름 셋, 가운데 것이 길다.
- `unlock`: `ach.sagyeong` (`max:act ≥ 4`, 어림 5:00)
- 혼자 있는 닭에게: 21 → 25 → 29 → 31 → 50. 서리에 약한 이경과 오경의 닭에게는 이보다 높다.

### 반딧불 호롱 `banditbul`
- 기운 `moon` · `auto` · `rate: 4` · 잠김 · 손맛: 곁에 모았다가 풀어놓는 떼 · 표시: 울음
- `desc`: 「작은 불빛 여럿이 따라붙는다.」
- `detail`: 「불빛 하나에 피해 6 · 1초에 4마리」 「둘레 300 안의 닭에게 달려든다」 「닭이 없으면 곁에 10마리까지 모인다」
- 1단계 `fire`: `mine(ctx, 'p.firefly').length ≥ 10` 이면 내보내지 않는다. 아니면 `ctx.shoot({ proj: 'p.firefly', angle: ev.angle + ctx.rng.range(−0.6, 0.6), speed: 330, damage: 6, element: 'moon', life: 5, knockback: 20, args: [ctx.rng.range(0, 6.28), L, A ? 1 : 0, 0] })`. `args` = [맴도는 각, 단계, 각성, 쉬는 시간].
  - `p.firefly.update`: 주인에게서 300 안에 닭이 있으면 제게 가장 가까운 그 닭 쪽으로 초당 9 rad 씩 돌며 속도 520 으로 달려든다. 없으면 주인 곁을 맴돈다: 가야 할 자리 = 주인 + 반지름 46~62 의 원 위(각도 `args[0] + world.time × 2.2`), 속도 `min(600, 거리 × 8)`. `args[3] > 0` 이면 `args[3] −= dt` 하고 닭이 있어도 맴돌기만 한다.
  - 겨누는 연장이 아니다. 닭이 없을 때 눌러 두어 열 마리를 모으고, 무리 속으로 걸어 들어가면 한꺼번에 흩어진다. 싸움 중에는 나오는 대로 달려든다.
- 단계
  - 2 「곁에 16마리까지 모이고 오래 머문다.」: 한도 16, `life: 8`, 피해 7.
  - 3 「우는 닭에게는 멀리서도 날아간다.」: 주인에게서 900 안에 `crowing(e)` 인 닭이 있으면 거리를 따지지 않고 그 닭이 먼저다. `onHit` 에서 우는 닭이면 `bonus(target, p.damage × 0.5, 'moon')`.
  - 4 「불빛이 닿으면 번쩍여 둘레도 친다.」: `onHit` 에서 `ctx.hitCircle(target.x, target.y, ar(40), { damage: 3, element: 'moon', noProc: true })` (맞은 닭도 받는다). 피해 8.
  - 5 「불빛 다섯이 닿은 닭은 잠깐 멈춘다.」: 닭마다 2초 안의 타격을 세어(`mem.bite`) 다섯째에 `gate(ctx, 'st', target.id, 3)` 이면 `ctx.applyStatus(target, { id: 'stun', power: 1, duration: 0.6 })`. 피해 10.
- 각성: 열쇠 `saebyeokdal` · 이름 「꺼지지 않는 호롱」 · `desc` 「불빛이 꺼지지 않고 곁으로 돌아온다.」
  - `onHit` 에서 `p.life > 0.3` 이면 같은 자리에 새 불빛을 낸다: `ctx.shoot({ proj: 'p.firefly', x: p.x, y: p.y, angle: p.angle + π, speed: 330, damage: 기본, life: p.life, args: [p.args[0], L, 1, 2.4] })`. 쉬는 시간 2.4초 동안은 닭을 쫓지 않고 주인 곁으로 돌아와 맴돈다.
  - 불빛 하나가 제 수명 8초 동안 세 번쯤 문다. 한도 16은 그대로라 떼가 늘 차 있다. 새벽달(패)은 닭이 우는 동안 재주를 돌리고, 이 호롱은 우는 닭부터 찾아가 울음을 깎는다.
- 도안: 종이 호롱과 그 둘레의 작은 점 다섯.
- `unlock`: `ach.sijin` (`playSeconds ≥ 14400`, 어림 4:00)
- 혼자 있는 닭에게: 24 → 28 → 28(우는 닭 42) → 44 → 52. 모아 둔 16마리가 한꺼번에 닿으면 첫 순간에 160 이다.

### 호리병 `horibyeong`
- 기운 `wind` · `auto` · `rate: 0.5` · 잠김 · 손맛: 던진 자리로 빨아들인다
- `desc`: 「던진 자리에서 닭을 빨아들인다.」
- `detail`: 「둘레 130의 닭을 2.6초 끌어당긴다」 「0.4초마다 피해 6」 「2초에 하나」
- 1단계 `fire`: `pt = aimAt(ctx, 80, 420)`; `ctx.shoot({ proj: 'p.gourd', angle: ev.angle, speed: 1, damage: 0, element: 'wind', tx: pt.x, ty: pt.y, args: [L, A ? 1 : 0] })`. 0.5초 뒤에 떨어진다.
  - `p.gourd.onExpire`: `ctx.zone({ x: p.x, y: p.y, shape: { kind: 'circle', r: 130 }, visual: 'wind', color: P.jade, duration: 2.6, tick: 0.4, damage: 6, element: 'wind', pull: 150 })`. `mem.vx` 에 `{ x, y, r, until, small: false }` 를 적어 둔다.
  - 끄는 힘 150 은 무게 1 인 닭이 1초에 150 을 끌려오는 값이다. 병아리는 한가운데 뭉치고 큰 닭은 걸음이 느려지는 데 그친다.
- 단계
  - 2 「회오리가 끝날 때 닭을 내뱉는다.」: 끝나는 시각에 `update` 가 안의 닭마다 `ctx.hit(e, { damage: 18, element: 'wind', knockback: 380, dirX: e.x − x, dirY: e.y − y })`; fx `ring`(s r, c `P.jade`) + `leaf`.
  - 3 「회오리 안의 닭끼리 부딪쳐 다친다.」: `update`(0.4초마다): 안의 닭이 `n` 마리면 닭마다 `ctx.hit(e, { damage: min(6, n − 1), element: 'wind', noProc: true })`. 장판의 틱 피해 7.
  - 4 「끝난 자리에 작은 회오리가 남는다.」: 내뱉은 뒤 같은 자리에 반지름 80 · 1.2초 · `tick: 0.4` · 피해 4 · `pull: 110` 인 장판 하나(`small: true`). 작은 회오리는 끝날 때 피해 8 · `knockback: 200` 으로 내뱉고 더 남기지 않는다.
  - 5 「한가운데까지 끌려온 닭은 기절한다.」: `update`(0.2초마다): 중심에서 36 안의 닭 가운데 `gate(ctx, 'core', e.id, 2.5)` 인 닭마다 `ctx.hit(e, { damage: 10, element: 'wind', status: [{ id: 'stun', power: 1, duration: 0.8 }], noProc: true })`.
- 각성: 열쇠 `byeongjugo` · 이름 「약 든 호리병」 · `desc` 「다 죽어 가는 닭을 삼켜 약으로 내놓는다.」
  - 회오리 반지름 170, `pull: 195`.
  - 끝나는 시각, 내뱉기 앞에: 안의 닭 가운데 정예도 우두머리도 아니고 `hp ≤ maxHp × 0.12` 인 닭(여덟까지)을 `ctx.hit(e, { damage: e.hp + 1, element: 'wind', raw: true })` 로 삼킨다. 삼킨 수만큼(다섯까지) `ctx.heal`. 내뱉는 피해는 삼킨 닭 하나에 +20%.
  - 병 주고 약 주고(패)는 내가 회복할 때 둘레를 중독시킨다. 호리병이 약을 내놓을 때마다 그 패가 돈다. 이름 그대로다.
- 도안: 허리가 잘록한 호리병, 주둥이로 빨려 드는 소용돌이 한 줄.
- `unlock`: `ach.win.dukkeobi` (`win:dukkeobi ≥ 1`, 어림 18:00)
- 혼자 있는 닭에게(안에 머물 때): 19.5 → 28.5 → 31.8 → 37.8 → 44. 닭을 한데 모으는 값은 여기 들어 있지 않다. 모아 놓고 재주로 잡는 연장이다.

### 담뱃대 `dambaetdae`
- 기운 `poison` · `auto` · `rate: 0.9` · 처음부터(호랑이의 연장) · 손맛: 머무는 구름을 깐다
- `desc`: 「연기 뭉치가 퍼지며 머문다.」
- `detail`: 「연기는 4초 · 0.5초마다 피해 3」 「안의 닭은 중독이 겹친다」 「1초에 0.9번」
- 1단계 `fire`: `ctx.volley({ proj: 'p.puff', angle: ev.angle, speed: 420, damage: 5, element: 'poison', life: 0.8, knockback: 30, args: [L] })`. 연기 뭉치는 느려지며 160쯤 나아가다 멈춘다. 가는 동안 닿은 닭을 모두 지나가며 5 를 준다.
  - `p.puff.onExpire`: `ctx.zone({ x: p.x, y: p.y, shape: { kind: 'circle', r: 70 }, visual: 'poison', color: P.venom, duration: 4, tick: 0.5, damage: 3, element: 'poison', status: [{ id: 'poison', power: 0.6, stacks: 1, duration: 4 }] })`.
  - 살아 있는 연기는 서넛. 안에 선 닭은 1초에 두 겹씩 중독이 쌓인다(20겹이면 1초에 12).
- 단계
  - 2 「연기가 더 넓게 퍼진다.」: 반지름 88, `grow: 6`.
  - 3 「연기 속의 닭은 느려진다.」: `slow: 0.3`, 틱 피해 4.
  - 4 「세 번째는 고리 연기다. 멀리 지나간다.」: `ev.shot % 3 === 0` 이면 뭉치 대신 `ctx.volley({ proj: 'p.smokering', angle: ev.angle, speed: 300, damage: 14, element: 'poison', range: 460, knockback: 40, status: [{ id: 'poison', power: 0.6, stacks: 3, duration: 4 }] })`. 고리는 닭을 모두 지나가고 구름을 남기지 않는다.
  - 5 「연기가 걷힐 때 쌓인 독이 한 번에 문다.」: 구름을 깔 때 `mem.cl` 에 `{ x, y, r, until }` 을 적는다. 끝나는 시각에 `update` 가 안의 닭마다 `s = e.statuses.poison` 이 있으면 `ctx.hit(e, { damage: s.stacks, element: 'poison', noProc: true })`; fx `smoke`.
- 각성: 열쇠 `sseogeundalgyal` · 이름 「연기 범」 · `desc` 「네 번째 연기는 범이 되어 닭을 쫓는다.」
  - `ev.shot % 4 === 0` 이면(고리 차례와 겹치면 범이 먼저다) `ctx.shoot({ proj: 'p.smokecat', angle: ev.angle, speed: 150, damage: 12, element: 'poison', life: 5, knockback: 60, status: [{ id: 'poison', power: 0.6, stacks: 3, duration: 4 }] })`. `ghost` 에 `homing` 이라 벽을 지나 닭을 쫓는다. 닭 하나를 한 번씩 치고 지나간다.
  - `update`(0.5초마다): 산 `p.smokecat` 마다 그 자리에 반지름 54 · 2초짜리 같은 구름을 흘린다. 범이 5초 동안 걸어간 길이 구름 열 개로 남는다.
  - 썩은 달걀(패)은 중독된 닭이 쓰러진 자리에 구름을 남긴다. 범이 지나간 길에서 닭이 쓰러지면 구름이 구름을 잇는다.
- 도안: 긴 담뱃대와 대통에서 오르는 연기 한 가닥.
- 혼자 있는 닭에게(구름 하나 반에 걸쳐, 10초 싸움 평균): 20 → 23 → 27 → 32 → 45.

### 부싯돌 `busitdol`
- 기운 `fire` · `auto` · `rate: 10` · 잠김 · 손맛: 짧은 불줄기를 뿜는다
- `desc`: 「짧고 넓은 불꽃을 계속 뿜는다.」
- `detail`: 「불꽃마다 피해 2 · 1초에 10번」 「닭을 모두 지나간다 · 화상 2초」 「사거리 160」
- 1단계 `fire`: `ctx.volley({ proj: 'p.spark', angle: ev.angle, speed: 380, damage: 2, element: 'fire', range: 160, knockback: 8, jitter: 0.3, status: [{ id: 'burn', power: 3, duration: 2 }], args: [L, A ? 1 : 0] })`. `p.spark` 는 날면서 커지고(반지름 6 → 18) `onHit` 이 늘 `false` 다. 부채꼴 안의 닭이 다 맞는다.
- 단계
  - 2 「뿜을수록 불꽃이 멀리 간다.」: `range: 160 + 80 × min(1, heldFor / 1.5)`.
  - 3 「불꽃 끝에 불씨가 남아 탄다.」: `fire` 에서 `ctx.every('ember', 0.5)` 이면 불줄기 끝(사거리의 0.9)에 `ctx.zone({ shape: { kind: 'circle', r: 40 }, visual: 'fire', color: P.wisp, duration: 2, tick: 0.5, damage: 1.5, element: 'fire', status: [{ id: 'burn', power: 3, duration: 2 }] })`.
  - 4 「불타는 닭은 불꽃에 더 아프게 맞는다.」: `p.spark.onHit` 에서 `hasStatus(target, 'burn')` 면 `bonus(target, p.damage × 0.5, 'fire')`. 첫 불꽃이 붙이고 다음 불꽃부터 듣는다.
  - 5 「손을 떼면 남은 열이 한꺼번에 터진다.」: `update` 가 쏘는 동안 `mem.heat = min(1, heat + ctx.dt / 2.5)` 를 쌓는다. 단추를 떼는 틱에 `heat ≥ 0.3` 이면 앞쪽 부채꼴(`ar(220)`, 각 1.2 rad)의 닭마다 `ctx.hit(e, { damage: 40 × heat, element: 'fire', knockback: 240, status: [{ id: 'burn', power: 6, duration: 3 }] })`; fx `explode`(s 120, c `P.wisp`); `heat = 0`. 불꽃 피해 2.4.
- 각성: 열쇠 `deulbul` · 이름 「들불 부싯돌」 · `desc` 「불꽃에 쓰러진 닭이 불기둥으로 솟는다.」
  - `hooks.onKill(ev)`: `ev.statuses.includes('burn')` 이고 산 불기둥(`mem.pillars` 의 끝나는 시각으로 센다)이 여덟보다 적으면 (ev.x, ev.y) 에 `ctx.zone({ shape: { kind: 'circle', r: 50 }, visual: 'fire', color: P.wisp, duration: 1.5, tick: 0.3, damage: 5, element: 'fire', status: [{ id: 'burn', power: 3, duration: 2 }] })`.
  - 불기둥에 쓰러진 닭이 또 불기둥이 된다. 들불(패)은 쓰러진 닭의 불을 옆으로 옮기므로 둘이 서로의 불쏘시개다.
- 도안: 부싯돌과 부시가 맞부딪는 자리, 튀는 불티 셋.
- `unlock`: `ach.bujeok` (`bossKills ≥ 5`, 어림 3:30)
- 혼자 있는 닭에게(화상 포함): 23 → 23 → 26 → 36 → 56(2.5초 뿜고 뗄 때).

### 떡메 `tteokme`
- 기운 `moon` · `auto` · `rate: 0.75` · 잠김 · 손맛: 던져 올려 내리찍는다 · 표시: 서열
- `desc`: 「떡을 던져 올려 내리찍는다.」
- `detail`: 「떨어진 둘레 80에 피해 30」 「1.3초에 한 번 · 겨눈 곳에 떨어진다」
- 1단계 `fire`: `pt = aimAt(ctx, 100, 420)`; `ctx.shoot({ proj: 'p.tteok', angle: ev.angle, speed: 1, damage: 0, element: 'moon', tx: pt.x, ty: pt.y, args: [L, A ? 1 : 0, 0] })`. 0.6초 뒤에 떨어진다. 떨어질 자리에 fx `ring`(s 80, c `P.moon`)으로 그림자를 먼저 보인다.
  - `p.tteok.onExpire`: 둘레 `ar(80)` 의 닭마다 `ctx.hit(e, { damage: 30, element: 'moon', knockback: 180, dirX: e.x − p.x, dirY: e.y − p.y })`. fx `shake`(s 0.3) + `dust`.
- 단계
  - 2 「한가운데 맞은 닭은 기절한다.」: 떨어진 자리에서 30 안의 닭은 피해 ×1.3 과 `status: [{ id: 'stun', power: 1, duration: 0.7 }]`.
  - 3 「떡이 눌어붙어 닭 발을 잡는다.」: 떨어진 자리에 `ctx.zone({ shape: { kind: 'circle', r: 80 }, visual: 'web', color: P.white, duration: 2.5, tick: 0.5, damage: 0, slow: 0.6 })`. 다음 떡을 맞히기 쉬워진다.
  - 4 「떨어진 떡이 한 번 튀어 다시 찧는다.」: 같은 자리로 `p.tteok` 을 한 번 더 던진다(`args[2] = 1`). 0.6초 뒤, 반지름 60, 피해 40%. 튄 떡은 눌어붙지도 또 튀지도 않는다. 가운데 맞은 닭은 기절 0.7초가 끝나기 앞에 한 번 더 맞는다.
  - 5 「잇달아 맞히면 떡이 커진다.」: 첫 타격이 닭을 하나라도 맞히면 `mem.combo = min(5, combo + 1)`, 못 맞히면 0. 다음 떡부터 피해 +6% · 반지름 +3% 씩(다섯 번에 +30% · +15%).
- 각성: 열쇠 `oktokki` · 이름 「달 방아」 · `desc` 「기절한 닭을 찧으면 달빛이 크게 퍼진다.」
  - 찧기 앞에 둘레의 닭 가운데 `hasStatus(e, 'stun')` 인 닭이 있었으면, 찧은 뒤 `ctx.hitCircle(p.x, p.y, ar(200), { damage: 40, element: 'moon', knockback: 120 })`; fx `ring`(s 200, c `P.moon`) + `flash`(s 0.2). 한 번 찧을 때 한 번.
  - 가운데를 맞혀 기절시키고, 튄 떡이 그 닭을 다시 찧으면 달빛이 퍼진다. 대장을 잃고 굳은 무리(0.8초), 옥토끼(패)의 절굿공이에 맞은 무리도 같은 방아에 걸린다.
- 도안: 떡메 하나와 떡판 위의 흰 떡 한 덩이.
- `unlock`: `ach.seumugogae` (`max:level ≥ 20`, 어림 1:30)
- 혼자 있는 닭에게: 22.5 → 22.5(가운데 29.3) → 22.5(29.3) → 31.5(41.0) → 41.0(53.2). 괄호는 가운데를 맞히고 잇달아 맞혔을 때다.

### 낫 `nat`
- 기운 `wind` · `auto` · `rate: 0.8` · 잠김 · 손맛: 나갔다 돌아오며 벤다
- `desc`: 「던지면 돌아온다. 오가며 벤다.」
- `detail`: 「스칠 때마다 피해 11 · 닭을 지나간다」 「330까지 나갔다 돌아온다」 「1.25초에 한 번」
- 1단계 `fire`: `ctx.volley({ proj: 'p.sickle', angle: ev.angle, speed: 900, damage: 11, element: 'wind', knockback: 40, args: [0, L, A ? 1 : 0, 0] })`. `p.sickle` 은 `boomerang`(out 0.64)이라 330쯤 나가며 느려지고, 끝에서 잠깐 머문 듯 돌아선다. 같은 닭을 0.25초마다 다시 벤다. `onHit` 은 늘 `false` 다.
  - 끝에 걸친 닭은 낫이 느려진 동안 두세 번 베인다. 낫이 서는 자리에 닭을 놓는 것이 이 연장의 겨눔이다. 나갔다 오는 데 1.25초쯤이라 손에 돌아오면 바로 다음 낫이 나간다.
- 단계
  - 2 「돌아오는 낫이 더 아프게 벤다.」: `onHit` 에서 돌아오는 중(`p.age ≥ 0.64 + p.args[0]`)이면 `bonus(target, p.damage × 0.6, 'wind')`.
  - 3 「낫이 끝에서 잠깐 머물며 돈다.」: `args[0] = 0.35`. `p.sickle.update` 가 `p.age` 가 0.64 에서 0.99 사이일 때 `p.x = p.px; p.y = p.py` 로 붙잡아 둔다. 머무는 동안 한 번 더 벤다.
  - 4 「돌아오는 낫에 걸린 닭이 끌려온다.」: 돌아오는 중의 타격마다 `ctx.knock(target, 주인 쪽 방향, 300)` (우두머리 제외). 피해 13.
  - 5 「낫이 훨씬 커진다.」: `size: 1.5`, 피해 15.
- 각성: 열쇠 `jeoseungmyeongbu` · 이름 「저승 낫」 · `desc` 「돌아오는 낫이 다 죽어 가는 닭을 거둔다.」
  - 돌아오는 중의 타격에서: 우두머리가 아니고 `hp ≤ maxHp × 0.18` (정예는 0.09)인 닭은 `ctx.hit(target, { damage: target.hp + 1, element: 'shadow', raw: true })`; fx `slash`(c `P.shade`). 거둘 때마다 `p.damage *= 1.1` (그 낫 한 번에 다섯까지).
  - 우두머리에게는 돌아오는 낫이 `bonus(target, p.damage × 0.6)` 을 한 번 더 준다.
  - 저승 명부(패)는 숨이 얼마 안 남은 대장닭을 맞히면 끝낸다. 낫은 대장닭이 아닌 닭까지 거둔다. 둘을 쥐면 문턱 아래의 닭이 남지 않는다.
- 도안: 자루 짧은 낫, 날이 바깥으로 휜다.
- `unlock`: `ach.natjil` (`kills ≥ 15000`, 어림 6:00)
- 혼자 있는 닭에게(끝에 걸쳤을 때): 22.0 → 27.3 → 36.1 → 42.6 → 49.2.

### 거문고 `geomungo`
- 기운 `shock` · `auto` · `rate: 1.0` · 잠김 · 손맛: 누르는 순간 닿는 줄 · 표시: 서열
- `desc`: 「줄을 튕기면 곧은 벼락이 지나간다.」
- `detail`: 「줄에 닿은 닭 모두에게 피해 22」 「1초에 한 번 · 길이 560」
- 1단계 `fire`: 탄이 없다. `len = 560 × ctx.stat('range')`; `ctx.hitLine(ev.x, ev.y, ev.angle, len, 14, { damage: 22 × ms, element: 'shock', knockback: 30 })`; fx `beam`(a `ev.angle`, s `len`, c `P.violet`). 누르는 틱에 줄 위의 닭이 다 맞는다. 날아가는 시간이 없다.
- 단계
  - 2 「튕긴 줄이 한 번 더 떤다.」: `mem.q` 에 0.18초 뒤를 예약한다. 같은 자리 · 같은 각도로 피해 40% 짜리 `hitLine` 한 번, 옅은 `beam`. 밤손님이 움직여도 줄은 튕긴 자리에 남아 있다.
  - 3 「여섯 번째 줄은 굵다.」: `ev.shot % 6 === 0` 이면 폭 40, 피해 ×2.5, `status: [{ id: 'stun', power: 1, duration: 0.4 }]`. 떠는 줄도 같이 굵다.
  - 4 「줄이 지나간 자리에 벼락이 잠깐 남는다.」: `ctx.zone({ x: ev.x, y: ev.y, angle: ev.angle, shape: { kind: 'line', len: 560, width: 18 }, visual: 'shock', color: P.violet, duration: 1.2, tick: 0.3, damage: 4, element: 'shock' })`. 선 장판은 (x, y) 에서 `angle` 쪽으로 뻗는다. 줄을 건너는 닭이 맞는다. 길목에 줄을 쳐 두는 연장이 된다.
  - 5 「줄에 걸린 닭이 감전된다.」: `status` 에 `{ id: 'shock', power: 0.3, stacks: 3, duration: 4 }`. 피해 26.
- 각성: 열쇠 `byeorangnom` · 이름 「벼락 거문고」 · `desc` 「대장닭이 줄에 걸리면 벼락이 내리꽂힌다.」
  - 튕길 때(떠는 줄은 빼고) 줄 위에 `leader || boss` 인 닭이 있으면 가장 가까운 하나에게 `ctx.hit(t, { damage: 30 × (굵은 줄이면 2.5), element: 'shock', status: [{ id: 'stun', power: 1, duration: 0.5 }] })`. 줄 위인가는 `hitLine` 과 같은 식(선분까지의 거리 ≤ 폭의 반 + 닭 반지름)으로 미리 본다.
  - 이어서 그 닭 둘레 170 의 가까운 닭 셋에게 `ctx.hit(o, { damage: 15, element: 'shock', noProc: true })`. fx: 위에서 내리꽂는 `beam`(a −π/2, s 320, c `P.violet`) + `chain`.
  - 벼락 맞을 놈(패)은 대장닭과 우두머리가 치명타를 잘 맞게 한다. 내리꽂는 벼락은 훅 밖의 타격이라 그 치명타를 그대로 탄다.
- 도안: 비스듬히 누운 거문고, 여섯 줄 가운데 한 줄이 떨린다.
- `unlock`: `ach.teolkkeut` (`max:noHitBoss ≥ 1`, 어림 6:00)
- 혼자 있는 닭에게: 22.0 → 30.8 → 38.5 → 46.5 → 53.5(감전이 옮겨 가는 몫은 빼고).

### 다듬이 방망이 `dadeumi`
- 기운 `phys` · `auto` · `rate: 2.4` · 잠김 · 손맛: 좌우 번갈아, 맞추면 기절 · 표시: 서열
- `desc`: 「방망이 둘을 번갈아 던진다.」
- `detail`: 「방망이 하나에 피해 9 · 1초에 2.4개」 「좌우를 잇달아 맞은 닭은 기절 0.4초」 「같은 닭은 2.5초에 한 번」
- 1단계 `fire`: `side = ev.shot % 2 === 0 ? 1 : −1` (오른손 · 왼손). 총구에서 옆으로 12 비킨 자리에서 `ctx.volley({ proj: 'p.club', x: ev.x − sin(ev.angle) × 12 × side, y: ev.y + cos(ev.angle) × 12 × side, angle: ev.angle + 0.16 × side, speed: 560, damage: 9, range: 380, pierce: 0, knockback: 90, args: [−0.9 × side, side, L, A ? 1 : 0] })`.
  - `p.club` 은 `curve` 다(`args[0]` 이 초당 도는 각). 바깥으로 벌어졌다가 안으로 휘어 260쯤에서 조준선을 가로지른다. 두 방망이의 길이 만나는 그 자리가 제 거리다.
  - `p.club.onHit`: `mem.lr[target.id]` 에 `{ side, t }` 를 적는다. 앞서 적힌 것이 반대 손이고 0.6초 안이며 `gate(ctx, 'st', target.id, 2.5)` 이면 `ctx.applyStatus(target, { id: 'stun', power: 1, duration: 0.4 })`; fx `spark`.
  - "가끔 기절"이 운이 아니다. 왼손 오른손을 한 닭에 잇달아 맞히면 반드시 기절한다.
- 단계
  - 2 「기절한 닭은 방망이에 더 아프게 맞는다.」: `onHit` 에서 `hasStatus(target, 'stun')` 면 `bonus(target, p.damage × 0.4)`.
  - 3 「방망이가 닭 하나를 지나 뒤의 닭도 친다.」: `pierce: 1`, 피해 10.
  - 4 「기절이 길어지고 더 자주 걸린다.」: 기절 0.7초, 같은 닭은 1.8초에 한 번.
  - 5 「기절한 닭을 때리면 둘레가 함께 울린다.」: 기절한 닭을 맞힐 때 둘레 `ar(70)` 의 다른 닭에게 `ctx.hit(o, { damage: 10, element: 'phys', noProc: true })`; fx `ring`(s 70). 피해 13.
- 각성: 열쇠 `jwidosaedo` · 이름 「홍두깨」 · `desc` 「기절한 닭이 쓰러지면 옆 닭도 기절한다.」
  - `onHit` 에서 `target.dead` 이고 `target.statuses.stun` 이 살아 있었으면 둘레 `ar(110)` 의 닭마다 `ctx.hit(o, { damage: 12, element: 'phys', status: [{ id: 'stun', power: 1, duration: 0.6 }], noProc: true })`.
  - 기절이 옆으로 번진다. 대장을 잃은 무리는 0.8초 굳는데, 그 가운데 하나를 방망이로 쓰러뜨리면 굳은 시간이 이어 붙는다. 쥐도 새도 모르게(패)는 기절한 닭에게 주는 피해를 올린다. 아닌 밤중에 홍두깨다.
- 도안: 엇갈려 놓인 방망이 둘.
- `unlock`: `ach.sedaejjae` (`max:usurpChain ≥ 3`, 어림 2:00)
- 혼자 있는 닭에게: 21.6 → 23.0 → 25.6 → 27.7 → 45.4. 우두머리는 기절이 짧아(0.35초) 이보다 낮다. 무리를 묶어 두는 값으로 드는 연장이다.

### 말뚝 `malttuk`
- 기운 `phys` · `auto` · `rate: 0.8` · 잠김 · 손맛: 꿰어서 끌고 가 박는다
- `desc`: 「굵은 말뚝이 닭을 꿰어 밀고 간다.」
- `detail`: 「피해 20 · 닭 둘까지 꿰어 간다」 「벽에 박으면 피해 24와 기절 1초」 「1.25초에 한 번 · 큰 닭은 못 끈다」
- 1단계 `fire`: `ctx.volley({ proj: 'p.stake', angle: ev.angle, speed: 520, damage: 20, range: 520, pierce: 0, knockback: 0, args: [2 + round(ctx.stat('pierce')), L, A ? 1 : 0, 0] })`. `args[0]` = 꿸 수 있는 수. 꿰뚫기 스탯이 그대로 더해진다(연줄 한 장에 +1).
  - `p.stake.onHit(p, target, ctx)`: 끌 수 있는 닭(`!boss && !elite && massOf ≤ 2`)이고 자리가 남았으면 `mem.sk[p.id]` 에 id 를 넣고 `false`. 끌 수 있지만 자리가 없으면 그냥 `false` (맞은 피해만).
  - 끌 수 없는 닭이면 박힌다: `ctx.hit(target, { damage: 10, element: 'phys', noProc: true })` 을 더 주고 `p.pierce = 0` 으로 적어 그 자리에서 끝낸다.
  - `update`(0.05초마다): 산 `p.stake` 마다 꿰인 닭을 말뚝 끝에 붙여 둔다. `lag` = 닭이 말뚝 끝보다 뒤처진 거리, `v = p.speed + 6 × max(0, lag)`, `ctx.knock(e, cos(p.angle), sin(p.angle), v × massOf(e) × 0.33)`.
  - `p.stake.onExpire`: 진행 방향 `p.radius + 10` 앞이 `world.blocked` 면 벽에 박힌 것이다. 꿰인 닭마다 `ctx.hit(e, { damage: 24, element: 'phys', status: [{ id: 'stun', power: 1, duration: 1 }] })`; fx `shake`(s 0.3) + `dust` + `feathers`. 벽이 아니면(사거리 끝) `ctx.applyStatus(e, { id: 'stun', power: 1, duration: 0.3 })` 만 주고 내려놓는다. `mem.sk[p.id]` 를 지운다.
  - 벽을 등진 닭을 쏘는 연장이다. 싸움터 가운데서는 닭을 떼어 내 멀리 보내는 데 쓴다.
- 단계
  - 2 「닭 셋을 꿴다. 꿰인 닭끼리 부딪친다.」: 꿸 수 있는 수 3. 둘째 닭부터 꿸 때마다 이미 꿰인 닭 전부와 새 닭에게 `ctx.hit(e, { damage: 8, element: 'phys', noProc: true })`.
  - 3 「큰 닭에 박힌 말뚝은 남아 발을 묶는다.」: 끌 수 없는 닭에 박힐 때 덧피해 18 과 `status: [{ id: 'slow', power: 0.4, duration: 2.5 }]`. 피해 24.
  - 4 「끌려가는 닭이 길 위의 닭을 밀친다.」: `update` 에서 꿰인 닭마다 `ctx.enemiesIn(e.x, e.y, e.radius + 14)` 의 꿰이지 않은 닭 가운데 `gate(ctx, 'plow', o.id, 0.5)` 인 닭에게 `ctx.hit(o, { damage: 10, element: 'phys', knockback: 300, noProc: true })` (말뚝이 가는 방향의 옆으로 민다).
  - 5 「벽에 박힌 닭들이 한꺼번에 터진다.」: 꿸 수 있는 수 4. 벽에 박힐 때 기절 1.6초, 그리고 `ctx.hitCircle(p.x, p.y, ar(90), { damage: 12 × 꿰인 수, element: 'phys', knockback: 200 })`. 피해 28, 박히는 덧피해 30.
- 각성: 열쇠 `yeonjul` · 이름 「닭꼬치」 · `desc` 「꿰는 수에 끝이 없다. 큰 닭도 끌고 간다.」
  - 꿸 수 있는 수 99. 정예와 무게 2 를 넘는 닭도 끈다. 우두머리는 끌리지 않지만 말뚝이 멈추지 않고 지나간다(피해와 덧피해는 준다. `onHit` 이 `false`).
  - 벽까지 가는 길의 닭이 전부 한 꼬치가 된다. 5단계의 터짐은 꿰인 수를 여덟까지 센다(96).
- 도안: 끝을 깎은 굵은 말뚝 하나, 깃털 둘이 걸려 있다.
- `unlock`: `ach.win.dokkaebi` (`win:dokkaebi ≥ 1`, 어림 15:00)
- 혼자 있는 닭에게: 벽에 박을 때 35.2 → 35.2 → 38.4 → 38.4 → 51.2. 맨땅에서는 16 → 22.4. 큰 닭과 우두머리에게는 24 → 46.4.

### 꽹과리 `kkwaenggwari`
- 기운 `shock` · `auto` · `rate: 1.6` · 잠김 · 손맛: 겨누지 않아도 건너뛰는 벼락 · 표시: 울음
- `desc`: 「칠 때마다 벼락이 닭 사이를 건너뛴다.」
- `detail`: 「첫 닭에 피해 13 · 셋을 더 건너뛴다」 「건너뛸 때마다 피해 85%」 「1초에 1.6번 · 겨눈 쪽 300 안」
- 1단계 `fire`: 탄이 없다. 첫 닭 = 조준 방향 ±0.6 rad, 거리 `300 × ctx.stat('range')` 안에서 가장 가까운 닭. 없으면 둘레 160 안의 가장 가까운 닭. 그것도 없으면 헛친다(총구에 fx `spark`).
  - 벼락의 걸음을 `mem.q` 에 0.06초 간격으로 예약한다. 걸음마다 `ctx.hit(e, { damage: d × ms, element: 'shock', knockback: 20 })`; fx `chain`(앞 닭 → 이 닭, c `P.violet`). 첫 걸음의 `d` 는 13, 걸음마다 ×0.85.
  - 다음 닭 = 방금 맞은 닭에서 170 안, 이번 채에 아직 안 맞은 닭 가운데 가장 가까운 것. 세 번 더 건너뛴다(모두 넷). 닭 넷이 모여 있으면 한 채에 41 을 나눠 준다.
- 단계
  - 2 「우는 닭이 있으면 그 닭부터 친다.」: 둘레 420 안에 `crowing(e)` 인 닭이 있으면 방향을 보지 않고 그 닭이 첫 닭이다. 건너뛸 때도 우는 닭이 먼저다. 우는 닭은 피해 ×1.5.
  - 3 「두 번 더 건너뛴다.」: 다섯 번(모두 여섯). 첫 걸음 15.
  - 4 「건너뛸 닭이 없으면 그 닭을 다시 친다.」: 다음 닭이 없는데 걸음이 남았으면 남은 걸음 하나에 `기본 × 0.12` 씩 묶어 마지막 닭에게 한 번에 준다(`noProc: true`); fx `spark`. 닭이 하나뿐이면 한 채가 1.6배가 된다.
  - 5 「첫 닭에서 벼락이 두 갈래로 갈라진다.」: 첫 닭 다음 걸음에서 가까운 닭 둘로 갈라진다. 둘째 갈래는 피해 60% 로 시작해 남은 걸음을 따로 이어 간다(맞은 닭 목록은 같이 쓴다). 첫 걸음 18.
- 각성: 열쇠 `nalbyeorak` · 이름 「상쇠」 · `desc` 「벼락 맞은 닭마다 다음 채에 벼락을 낸다.」
  - 벼락을 맞은 닭은 2초 동안 표가 남는다(`mem.rod[e.id] = time + 2`). 채를 칠 때마다 표가 남은 산 닭(다섯까지, 이번 첫 닭은 빼고)이 저마다 170 안의 가장 가까운 닭에게 `ctx.hit(o, { damage: 18 × 0.4, element: 'shock', noProc: true })` 를 낸다. 맞은 닭에도 표가 남는다. 둘레에 닭이 없으면 제 몸에 친다.
  - 한 번 번진 벼락이 채를 칠 때마다 다시 인다. 날벼락(패)은 울기 시작한 닭을 기절시키고, 꽹과리는 그 닭부터 찾아간다. 풍물패에서 꽹과리를 잡은 이가 상쇠다.
- 도안: 끈 달린 꽹과리와 채, 놋쇠 면에 번지는 금 셋.
- `unlock`: `ach.nuntteugi` (`awakens ≥ 3`, 어림 12:00)
- 혼자 있는 닭에게: 20.8 → 20.8(우는 닭 31.2) → 24.0 → 38.4 → 46.1.

### 여우구슬 `yeouguseul`
- 기운 `shadow` · `auto` · `rate: 0.7` · 처음부터(여우의 연장) · 손맛: 누르는 동안 끌고 다니는 구슬
- `desc`: 「누르면 구슬이 나가고, 놓으면 돌아온다.」
- `detail`: 「구슬은 겨눈 곳을 따라다닌다」 「스칠 때마다 피해 5 · 돌아올 때 2배」 「2.6초 뒤에는 알아서 돌아온다」
- 1단계 `fire`: `mine(ctx, 'p.foxorb').length > 0` 이면 아무것도 하지 않는다(구슬은 하나다). 아니면 `ctx.shoot({ proj: 'p.foxorb', angle: ev.angle, speed: 300, damage: 5 × ms, element: 'shadow', life: 30, knockback: 15, args: [0, 0, L, A ? 1 : 0] })`. `args` = [0 나가 있음 · 1 돌아옴, 나가 있던 시간, 단계, 각성].
  - `p.foxorb.update`: 나가 있는 동안 가야 할 자리 = 주인 + 조준 방향 × `clamp(aimDist, 60, 360)`. 그쪽으로 `min(300, 거리 × 6)` 의 속도로 간다. 마우스를 움직이면 구슬이 따라온다. 주인이 단추를 놓았거나 2.6초가 지나면 `args[0] = 1`.
  - 돌아오는 동안은 주인 쪽으로 속도 620. 주인에게서 20 안에 들면 `p.life = 0` (받았다).
  - 반지름 22, `rehit: 0.25` 로 같은 닭을 0.25초마다 다시 친다. `onHit` 은 늘 `false`. 돌아오는 중이면 `bonus(target, p.damage, 'shadow')` (2배).
  - 닭 위에 구슬을 올려 두면 1초에 20 이다. 일찍 놓아 닭을 가로질러 돌아오게 하면 한 번에 굵게 긋는다. 구슬이 나가 있는 동안 밤손님은 달아나는 데만 마음을 쓰면 된다.
- 단계
  - 2 「돌아온 구슬을 받으면 재주가 당겨진다.」: `p.foxorb.onExpire` 에서 주인 20 안이면 `for (s of player.skills) ctx.refund(0.5, s.defId)`; fx `spark`(c `P.shade`).
  - 3 「구슬이 지나간 자리에 여우불이 남는다.」: `update`(0.3초마다): 구슬이 지난번 자리에서 30 넘게 움직였으면 `ctx.zone({ x: orb.x, y: orb.y, shape: { kind: 'circle', r: 30 }, visual: 'shadow', color: P.shade, duration: 1.6, tick: 0.4, damage: 2, element: 'shadow' })`. 구슬로 바닥에 줄을 긋는다. 피해 6.
  - 4 「놓는 순간 구슬이 그 자리에서 터진다.」: `update` 가 `args[0]` 이 0 에서 1 로 바뀐 틱을 보고 `ctx.hitCircle(orb.x, orb.y, ar(90), { damage: 18, element: 'shadow', knockback: 140 })`; fx `explode`(s 90, c `P.shade`). 구슬을 무리 한가운데 올려 두었다가 놓는다.
  - 5 「구슬이 둘이 된다. 하나는 곁을 맴돈다.」: 같이 `p.foxtwin` 을 쏜다(피해 60%). 큰 구슬 둘레 50 을 초당 5 rad 로 돌고, 큰 구슬이 사라지면 같이 사라진다.
- 각성: 열쇠 `dalmaji` · 이름 「보름 구슬」 · `desc` 「재주가 나갈 때마다 구슬이 번쩍 터진다.」
  - `hooks.onSkill(skillId)`: 구슬이 나가 있고 `capped(ctx, 'moon', 5)` 이면 `ctx.hitCircle(orb.x, orb.y, ar(110), { damage: 22, element: 'shadow' })`; fx `ring`(s 110, c `P.moon`).
  - 재주 넷이 구슬 자리에서 한 번씩 더 터지는 셈이다. 달맞이(패)는 보름에 재주를 두 번씩 내보내므로 구슬도 두 번씩 터진다. 여우의 재주넘기 6초 동안은 구슬이 쉬지 않고 번쩍인다.
- 도안: 구슬 하나와 그 둘레를 감은 꼬리 끝.
- 혼자 있는 닭에게(구슬을 올려 둘 때): 21.7 → 21.7 → 26 → 32 → 47.

### 등잔 `deungjan`
- 기운 `fire` · `auto` · `rate: 0.8` · 처음부터(너구리의 연장) · 손맛: 던져서 불바다를 깐다
- `desc`: 「기름을 던져 불바다를 만든다.」
- `detail`: 「불바다는 3.5초 · 1초에 피해 8」 「닿은 닭은 화상. 불은 천천히 번진다」 「1.25초에 한 번」
- 1단계 `fire`: `pt = aimAt(ctx, 80, 400)`; `ctx.shoot({ proj: 'p.lamp', angle: ev.angle, speed: 1, damage: 0, element: 'fire', tx: pt.x, ty: pt.y, args: [L, 0] })`. 0.55초 뒤에 떨어진다.
  - `p.lamp.onExpire`: `ctx.hitCircle(p.x, p.y, ar(40), { damage: 6, element: 'fire', knockback: 80 })`.
  - 이어서 `ctx.zone({ x: p.x, y: p.y, shape: { kind: 'circle', r: 62 }, visual: 'fire', color: P.wisp, duration: 3.5, tick: 0.5, damage: 4, element: 'fire', grow: 10, status: [{ id: 'burn', power: 3, duration: 1.5 }] })`. 불바다는 3.5초 동안 62 에서 97 까지 번진다.
  - 먹물통이 작은 웅덩이 여럿을 칠한다면 등잔은 큰 불 두셋을 놓는다. 불은 바닥을 떠난 닭에게도 1.5초 따라간다.
- 단계
  - 2 「불이 더 넓게, 더 빨리 번진다.」: 반지름 70, `grow: 18` (끝에 133).
  - 3 「기름이 튀어 작은 불 셋이 더 붙는다.」: 떨어진 자리에서 둘레 70~110 의 무작위 세 자리로 작은 등잔(`size: 0.5, args[1] = 1`)을 던진다. 작은 불은 반지름 30 · 2초 · 번지지 않는다. 떨어지는 피해도 없다. 틱 피해 5.
  - 4 「불바다를 지나온 닭은 오래 탄다.」: 화상 세기 5, 4초.
  - 5 「등잔 둘을 던진다. 하나는 덜 간다.」: 겨눈 자리에서 밤손님 쪽으로 110 못 미친 자리(60 아래로는 내리지 않는다)에 하나를 더 던진다. 불이 줄지어 선다.
- 각성: 열쇠 `deungjanmit` · 이름 「밑 빠진 등잔」 · `desc` 「회피한 길에 기름이 흘러 불이 붙는다.」
  - `hooks.onDash`: `mem.d = { x: player.x, y: player.y }`. `hooks.onDashEnd`: `mem.d` 에서 지금 자리까지 `ctx.zone({ x: mem.d.x, y: mem.d.y, angle, shape: { kind: 'line', len: 거리, width: 44 }, visual: 'fire', color: P.wisp, duration: 3, tick: 0.5, damage: 5, element: 'fire', status: [{ id: 'burn', power: 5, duration: 4 }] })`; fx `ember`.
  - 회피할 때마다 지나온 길이 3초 동안 불길이 된다. 쫓아오던 닭이 그 위를 밟는다. 등잔 밑(패)은 회피 뒤 첫 발을 치명타로 만든다. 회피 한 번에 불길 하나와 굵은 등잔 하나가 같이 나온다. 등잔 밑이 어둡다더니 제 발밑에 불을 놓는다.
- 도안: 받침 달린 등잔과 심지 끝의 불꽃 하나.
- 혼자 있는 닭에게(불 하나 반에 걸쳐): 20 → 22 → 30 → 32 → 41. 회피가 잦은 밤손님(족제비, 너구리)이 들면 각성의 값이 가장 크다.

## 6. 탄 (`ProjectileDef`)

밤손님 쪽 탄 26개다. 색은 전부 찬 색이다(`P.celadon` 청자 · `P.jade` 옥 · `P.wisp` 도깨비불 · `P.ice` · `P.moon` · `P.venom` · `P.shade` · `P.white`). 불 기운도 주홍이 아니라 도깨비불의 푸른빛으로 그린다. 더운 색은 닭의 것이다.
`glow` 는 0~1, `spin` 은 초당 rad. 적지 않은 칸은 기본값이다. `onHit` · `onExpire` · `update` 의 속은 §4 · §5 의 각 항목에 있다.

| id | 쓰는 곳 | shape (scale) | color · core | trail | glow | spin | radius | motion | 덧붙임 |
|---|---|---|---|---|---|---|---|---|---|
| `p.pebble` | 새총 | `stone` | celadon · white | line |  |  | 5 | linear | `onHit`: 거푸 맞히기 |
| `p.arrow` | 활 | `arrow` (1.3) | celadon · white | line |  |  | 5 | linear | `onHit`: 꿰뚫을수록 세진다. `update`: 각성 때 굵어진다 |
| `p.cap` | 딱총 | `pellet` | celadon · white | spark |  |  | 4 | linear | `onHit`: 붙어 쏘기 · 뚫고 나가기. `onExpire`: 각성 때 터진다 |
| `p.slug` | 화승총 | `bead` (1.2) | wisp · white | smoke | 0.6 |  | 7 | linear | `onHit`: 대장닭 · 덤 발 · 터짐 · 화상 터뜨리기 |
| `p.gust` | 부채 | `blade` (2.2) | jade | line |  |  | 30 | linear | `onHit` 은 늘 `false`. `update`: 넓어진다 |
| `p.coin` | 엽전 꾸러미 | `coin` | celadon · white | spark |  | 14 | 6 | linear | `onHit`: 다음 닭으로 튄다 |
| `p.cointoss` | 엽전의 되튐 | `coin` | celadon · white | none |  | 20 | 6 | lob (airtime 0.3) | `onExpire`: 떨어진 자리 타격 |
| `p.needle` | 솔잎 다발 | `needle` | venom | none |  |  | 3 | linear | `onHit`: 스무 겹이면 터진다 |
| `p.wisp` | 도깨비불 등 | `wisp` | wisp · white | ember | 0.8 |  | 9 | homing (turn 3.2, delay 0.1, range 420) | `ghost`. `update`: 우는 닭 먼저. `onHit`: 커져서 또 간다 |
| `p.boom` | 북 5단계 | `ring` (1.4) | celadon | none | 0.3 |  | 40 | linear | `onHit` 은 늘 `false` |
| `p.inkblob` | 먹물통 | `ink` | shade | ink |  |  | 8 | lob (airtime 0.45) | `onExpire`: 타격과 웅덩이 |
| `p.icicle` | 고드름 | `shard` (1.4) | ice · white | frost | 0.3 |  | 5 | linear | `onHit`: 언 닭 · 갈라지기. `onExpire`: 벽의 서리 |
| `p.firefly` | 반딧불 호롱 | `bead` (0.7) | moon · white | dots | 0.9 |  | 4 | linear + `update` | `update`: 맴돌기와 달려들기 |
| `p.gourd` | 호리병 | `seed` (1.6) | jade · white | line |  | 6 | 8 | lob (airtime 0.5) | `onExpire`: 회오리 |
| `p.puff` | 담뱃대 | `smoke` | venom | smoke |  |  | 14 | drag (drag 2.2) | `onHit` 은 늘 `false`. `update`: 14 → 26 으로 부푼다. `onExpire`: 구름 |
| `p.smokering` | 담뱃대 4단계 | `ring` | venom | smoke |  |  | 26 | linear | `onHit` 은 늘 `false` |
| `p.smokecat` | 담뱃대 각성 | `smoke` (2.0) | venom · white | smoke | 0.4 |  | 24 | homing (turn 2.4, range 600) | `ghost`. `onHit` 은 늘 `false`. 범의 머리와 꼬리가 읽히게 연기 두 덩이로 |
| `p.spark` | 부싯돌 | `flame` | wisp · white | ember | 0.7 |  | 6 | linear | `onHit` 은 늘 `false`. `update`: 6 → 18 로 커진다 |
| `p.tteok` | 떡메 | `ricecake` (1.5) | white · moon | none |  | 4 | 10 | lob (airtime 0.6) | `onExpire`: 찧기 |
| `p.sickle` | 낫 | `blade` | jade · white | line |  | 18 | 16 | boomerang (out 0.64) | `onHit` 은 늘 `false`. `update`: 끝에서 머문다 |
| `p.club` | 다듬이 방망이 | `bone` (1.2) | celadon | line |  | 16 | 7 | curve (turn 0, `args[0]` 로 덮는다) | `onHit`: 좌우 기절 |
| `p.stake` | 말뚝 | `arrow` (2.2) | celadon · white | line |  |  | 9 | linear | `onHit`: 꿰기. `onExpire`: 박기 |
| `p.foxorb` | 여우구슬 | `orb` | shade · white | ink | 0.9 |  | 22 | `update` · `rehit: 0.25` | `onHit` 은 늘 `false`. `onExpire`: 받기 |
| `p.foxtwin` | 여우구슬 5단계 | `orb` (0.6) | shade · moon | none | 0.7 |  | 14 | `update` · `rehit: 0.25` | 큰 구슬 둘레를 돈다. `onHit` 은 늘 `false` |
| `p.lamp` | 등잔 | `bead` (1.2) | wisp · white | ember | 0.6 | 3 | 8 | lob (airtime 0.55) | `onExpire`: 타격과 불바다 |
| `p.trap` | 너구리의 덫 | `star` | celadon | none | 0.2 |  | 14 | drag (drag 6) | `update`: 넷째 덫부터 거둔다. `onHit`: 둘레 기절 |

- 방울 · 북(1~4단계) · 거문고 · 꽹과리는 탄을 쏘지 않는다. 그림은 fx 다: `ring`(c `P.moon`), `slash`, `beam`(c `P.violet`), `chain`(c `P.violet`).
- 던지는 탄 다섯(`p.cointoss` · `p.inkblob` · `p.gourd` · `p.tteok` · `p.lamp`)은 엔진이 `z` 를 올려 그림자와 떨어져 보이게 한다. 떨어질 자리가 읽혀야 하므로 떡메만은 fx `ring` 으로 자리를 먼저 보인다.
- `p.firefly` 는 한 화면에 열여섯까지, `p.spark` 는 다섯쯤 살아 있다. 나머지는 한 손에 꼽힌다. 가장 많이 떠 있는 것은 솔잎(각성 때 1초에 45발, 수명 0.5초)이다.

## 7. 이 문서가 부르는 아군 셋

이 셋의 `AllyDef` 는 이 문서의 것이다. 재주 설계서(`docs/plan/skills.md` §12)의 아군 여덟과 id 가 겹치지 않는다. 그쪽의 `sumeunbunsin` · `deungdukkeobi` 는 `geurimja` · `dukkeobi_saekki` 의 `rig` 만 빌려 쓴다. 파일은 `src/content/allies/<id>.ts`.

- `heosuabi` 허수아비 (너구리의 고유 재주): `taunt: true` · `hp: 60` · `radius: 16` · `life: 8`. 움직이지 않는다. `brain`: 남은 수명이 0.05 아래로 내려간 틱이나 체력이 12 아래로 내려간 틱에 한 번 `ctx.hitCircle(ally.x, ally.y, ar(120), { damage: lv(40), element: 'fire', knockback: 300 })`; fx `explode`(s 120, c `P.wisp`) + `feathers`; `ally.life = 0`. 쓰러지는 것을 알려 주는 훅이 없어서 바닥나기 앞에 스스로 터진다.
- `geurimja` 그림자 분신 (여우의 회피): `taunt: true` · 체력 없음(맞지 않는다) · `radius: 12` · 부를 때 준 수명 1.5초. 서 있기만 한다. 여우의 모습을 `P.shade` 한 색으로.
- `dukkeobi_saekki` 새끼 두꺼비 (두꺼비의 고유 재주): `taunt: false` · 체력 없음 · `radius: 9` · `life: 6`. `brain`: 420 안의 가장 가까운 닭 쪽으로 0.3초 뛰고(속도 250) 0.2초 쉰다. 닭에 닿거나(`거리 ≤ e.radius + 12`) 수명이 0.05 아래면 `ctx.hitCircle(ally.x, ally.y, ar(70), { damage: lv(14), element: 'poison', status: [{ id: 'poison', power: lv(0.8), stacks: 5, duration: 5 }] })`; fx `ring`(s 70, c `P.venom`); `ally.life = 0`.

## 8. 조율할 때 볼 수

혼자 있는 닭에게 1초에 주는 피해(치명타 없이, 다 맞았을 때). 범위 연장은 한 마리 값을 낮게, 가까이 서야 하는 연장은 높게 잡았다.

| 연장 | 1단계 | 5단계 | 배 | 값이 달린 곳 |
|---|---|---|---|---|
| 새총 | 22.4 | 49.9 | 2.2 | 같은 닭을 거푸 맞히기 |
| 활 | 25.0 | 54.2 | 2.2 | 다 모인 순간에 놓기(놓치면 41.7) |
| 딱총 | 28.8 | 62.4 | 2.2 | 알이 다 맞는 거리. 붙으면 +25% |
| 화승총 | 26.9 | 50.0 | 1.9 | 대장닭 +60%, 쓰러뜨리면 덤 발 |
| 부채 | 19.2 | 43.5 | 2.3 | 지나간 길의 닭 전부, 벽 |
| 방울 | 19.8 | 43.1 | 2.2 | 둘레의 닭 전부, 서서 울리면 +25% |
| 엽전 꾸러미 | 25.2 | 57.3 | 2.3 | 닭이 모여 있을수록 |
| 솔잎 다발 | 26 | 53 | 2.0 | 줄기를 한 닭에 대고 있기 |
| 도깨비불 등 | 22.8 | 43.0 | 1.9 | 빗나가지 않는다. 쓰러뜨리면 이어 간다 |
| 북 | 30.0 | 67.0 | 2.2 | 코앞 |
| 먹물통 | 20 | 49 | 2.4 | 닭이 웅덩이에 머무는 시간 |
| 고드름 | 21 | 50 | 2.4 | 줄 세우기, 빙결 |
| 반딧불 호롱 | 24 | 52 | 2.2 | 모아 두었다 풀기 |
| 호리병 | 19.5 | 44 | 2.3 | 모으는 값은 따로 |
| 담뱃대 | 20 | 45 | 2.2 | 중독이 쌓일 시간 |
| 부싯돌 | 23 | 56 | 2.4 | 2.5초 뿜고 떼기 |
| 떡메 | 22.5 | 41~53 | 1.8~2.4 | 가운데 맞히기, 잇달아 맞히기 |
| 낫 | 22.0 | 49.2 | 2.2 | 낫이 서는 자리에 닭 놓기 |
| 거문고 | 22.0 | 53.5 | 2.4 | 줄 위의 닭 전부 |
| 다듬이 방망이 | 21.6 | 36.4 | 1.7 | 기절로 묶어 두는 값은 따로 |
| 말뚝 | 16~35 | 22~51 | 1.4~1.5 | 벽. 5단계는 꿰는 수로 자란다 |
| 꽹과리 | 20.8 | 46.1 | 2.2 | 닭이 많을수록 |
| 여우구슬 | 21.7 | 47 | 2.2 | 구슬을 닭 위에 올려 두기 |
| 등잔 | 20 | 41 | 2.1 | 닭이 불에 머무는 시간 |

- 말뚝은 한 마리 값이 가장 덜 자란다. 5단계의 값은 닭 넷을 꿰어 박을 때의 48(터짐) + 넷 × 52 에 있다. 시험 판에서 벽 없는 싸움터의 우두머리전이 너무 답답하면 박히는 덧피해(10 · 18 · 30)를 먼저 올린다.
- 저울로 맞춘 수(과녁은 죽지 않고 움직이지 않는다). 연장마다의 서술보다 이것이 앞선다.
  - 다듬이 방망이 5단계 13 → 14. 서술의 45.4 는 제 단계 셈(4단계 27.7 에 피해 10 → 13)에서 나오지 않는다. 16 이면 45 에 닿지만 방망이가 좌우를 다 맞히기 전에 닭이 쓰러져 기절이 덜 걸린다. 그래서 5÷1 이 1.7 로 범위 아래다.
    - 설계 까닭: 다듬이는 무리를 묶어 두는 연장이다(위 서술). 5단계의 덧값(기절한 닭을 치면 둘레 70 이 함께 울린다)은 떼에 들어 떼 여덟에서 21.6 → 105(4.9배)로 자란다. 한 마리 값까지 2배로 키우면 "좌우를 맞혀 묶는다"가 "그냥 센 방망이"가 된다. 그래서 한 마리 5÷1 은 1.8–2.6 아래 1.7 로 둔다.
  - 거문고 4단계의 남는 벼락 0.3초마다 4 → 2. 장판이 줄마다 겹쳐 줄 위에 선 닭은 두 배로 맞았다. 줄을 건너는 닭이 한두 번 맞는 값이다.
  - 방울 각성(칠성 방울): 일곱째 울림 × 3 → × 7. 5단계의 1.25 배였다. 이제 1.43 배에 재주를 당기는 몫이 따로다.
  - 북 각성(신문고): 무리가 없는 닭과 우두머리가 제 몸에 받는 메아리 40% → 80%. 대장닭처럼 여럿에게서 모이지 않는다. 5단계의 1.21 배 → 1.41 배.
  - 화승총 각성: 터지는 불은 남은 화상 × 1.5 → × 2.5. 5단계의 1.31 배 → 1.45 배.
  - 고드름 각성(1.1 배)은 그대로다. 언 닭마다 4초에 한 번이라 한 마리에는 작고, 떼(얼린 닭 여럿)에서는 2.4 배다.
  - 담뱃대 4단계가 3단계보다 낮게 재인다(44.8 → 38.1). 서 있는 과녁에게는 고리 연기가 남는 구름 하나를 내주고 멀리 가는 것이라서다. 장판 연장이 이미 높게 재이니 그대로 둔다.
- 화승총과 도깨비불 등은 5단계가 2배에 조금 못 미친다. 화승총은 덤 발, 도깨비불 등은 이어 가는 불덩이가 그 틈을 메운다. 병아리 떼가 적은 우두머리전에서 밀리면 화승총 5단계 피해를 60 으로, 도깨비불 5단계를 하나에 16 으로.
- 장판을 까는 연장(먹물통 · 담뱃대 · 등잔 · 호리병)의 값은 닭이 그 안에 머무는 시간에 달렸다. 닭이 장판을 피해 돌아가는 꼴(겁쟁이, 날짐승)에게는 절반쯤으로 떨어진다. 이 넷의 1단계가 손에 힘이 없다 싶으면 떨어질 때의 타격(7 · 5 · 6 · 내뱉기)을 먼저 올린다.
- 기절을 거는 연장(다듬이 방망이 4단계, 떡메 2단계, 말뚝, 새총 각성)과 기절이 듣지 않는 닭(통닭, 전기구이)이 만나면 그 단계가 빈다. 우두머리의 기절은 0.35초로 깎인다. 다듬이 방망이가 우두머리에게 지나치게 약하면 기절 대신 "기절이 안 걸리는 닭에게는 덧피해 6"을 넣는다.
- 방울 5단계(서서 울리기)는 닭의 탄이 많은 길목에서 쓸 틈이 있는지 본다. 틈이 없으면 0.4초를 0.25초로.
- 활 4단계의 창(0.2초)은 넉넉하게 잡았다. 모으기 고리가 가득 차는 순간이 눈과 귀에 들어와야 한다(§9 의 화면 부탁).
- 여우의 꼬리는 4초에 하나다. 아홉을 모으는 데 36초, 한 번 맞으면 12초 어치를 잃는다. 깊은 깊이에서 꼬리가 늘 바닥이면 잃는 수를 둘로.
- 부엉이의 숨죽인 한 발(+70%, 대장닭 +120%)과 등잔 밑, 솔개, 활 각성이 한 화살에 곱해진다. 일부러 둔 대박이지만 대장닭이 한 발에 지워지는 깊이가 어디까지인지 본다. 대장닭 배수는 2.7 에서 2.2 로 내렸다(한 방 434 → 354, 숨죽인 한 발만은 165).
- 삵의 회복(가까운 피해의 4%, 1초에 3)은 딱총을 코앞에서 다 맞히면 늘 한도에 닿는다. 한도가 곧 값이다. 3이 많으면 2로.
- 도깨비의 배짱은 닭 다섯에 −30% 다. 보호막을 쌓는 북 3단계와 겹치면 병아리 떼 한가운데서는 거의 닳지 않는다. 그게 이 밤손님의 자리다. 정예의 한 방까지 30% 깎이는 것이 지나치면 정예와 우두머리의 타격에는 절반만.
- 호랑이의 한 방(55)과 어흥(20, 우는 닭 80)은 `lv` 로 자란다. 오경에서 간지러우면 패 쪽과 같이 `lv` 의 0.08 을 올린다.
- 밤손님의 고유 재주 재사용은 11~20초다. 재주 가속(`skillHaste`)이 고유 재주에도 듣는다. 굿판과 묶이는 여우 · 부엉이가 가장 덕을 본다.

## 9. cross-references

이 문서가 기대는 다른 곳의 이름이다.

**`src/sim/types.ts`**
- 정의: `CharacterDef`(`id` · `name` · `epithet` · `blurb` · `rig` · `base` · `weapon` · `altWeapons` · `startSkill` · `passive` · `active` · `dash` · `unlock`) · `WeaponDef`(`element` · `icon` · `held` · `rate` · `mode` · `chargeTime` · `levels` · `awaken` · `unlock` · `fire` · `update` · `hooks` · `sound`) · `ProjectileDef`(`look` · `radius` · `motion` · `ghost` · `rehit` · `update` · `onHit` · `onExpire`) · `AllyDef` · `Described` · `StatMod` · `StatusApply` · `MotionSpec` · `ShootSpec` · `VolleySpec` · `HitSpec` · `ZoneSpec` · `FireEvent` · `HitEvent` · `KillEvent` · `SourceRef`.
- 훅(`PlayerHooks`): `onNodeEnter` · `onTick` · `onFire` · `onHit` · `onKill` · `onUsurp` · `onDash` · `onDashEnd` · `onHurt` · `onSkill` · `onActive` · `modifyHit` · `modifyShot` · `modifyHurt`.
- `PlayerCtx`: `level` · `awakened` · `rng` · `time` · `dt` · `mem` · `stat` · `shoot` · `volley` · `zone` · `summon` · `hit` · `hitCircle` · `hitCone` · `hitLine` · `applyStatus` · `knock` · `heal` · `addShield` · `addIframes` · `refund` · `clearBullets` · `setMods` · `buff` · `hpMul` · `enemiesIn` · `counter` · `every` · `fx` · `say`.
- 읽는 값: `Player`(`x` · `y` · `vx` · `vy` · `aim` · `aimDist` · `dashT` · `shield` · `slot` · `skills[].cd` · `skills[].defId` · `weapon.charge` · `input.fire`), `Enemy`(`id` · `x` · `y` · `radius` · `hp` · `maxHp` · `kx` · `ky` · `leader` · `elite` · `boss` · `flockId` · `crow` · `statuses` · `dead` · `def.mass`), `Projectile`(`id` · `defId` · `ownerId` · `team` · `x` · `y` · `px` · `py` · `angle` · `speed` · `age` · `life` · `damage` · `radius` · `pierce` · `args`), `WorldView`(`time` · `enemies` · `projectiles` · `getEnemy` · `getPlayer` · `blocked`), `EnemyStatus`(`t` · `power` · `stacks`). `Enemy.boss` 는 `BossState | null` 이라 참 · 거짓으로만 읽는다.
- 스탯: `maxHp` · `moveSpeed` · `armor` · `critChance` · `skillPower` · `dashCooldown` · `area` · `range` · `duration` · `pierce` · `multishot`.

**`src/content/cards/_lib.ts` (패 설계서 §1)**: `lv` · `ar` · `clamp` · `hasStatus` · `crowing` · `gate` · `flock`.

**패 (`docs/plan/cards.md`)**
- 각성 열쇠 24장: `janggu` · `solgae` · `hwayak` · `dalgunindu` · `saeudeung` · `gutpan` · `pandon` · `hwimori` · `honbul` · `pungbibaksan` · `sal` · `eoreumkkeul` · `saebyeokdal` · `byeongjugo` · `sseogeundalgyal` · `deulbul` · `oktokki` · `jeoseungmyeongbu` · `byeorangnom` · `jwidosaedo` · `yeonjul` · `nalbyeorak` · `dalmaji` · `deungjanmit`.
- 연장이 쓰지 않은 열쇠: O `bonghwa` · `seoritbal` · `doenseori` · `goppul` · `byeokjomok` · `boyak` · `ssiganjang` · `dokkaebigamtu` · `daldochamyeon` · `sinbaram` · `tikkeul`, △ `seokbinggo` · `monandol` · `dokbuljanggun` · `mogitbul` · `byeotkkureomi` · `natdal`. 재주 설계서는 이 가운데 11장을 썼다.
- 연장과 재주가 함께 쓰는 열쇠 13장(패 하나에 연장 하나와 재주 하나): `deulbul`(부싯돌 · 쥐불놀이) · `hwayak`(딱총 · 불꽃놀이) · `eoreumkkeul`(고드름 · 고누) · `nalbyeorak`(꽹과리 · 널뛰기) · `sseogeundalgyal`(담뱃대 · 공기놀이) · `sal`(먹물통 · 탈춤) · `jeoseungmyeongbu`(낫 · 비석치기) · `dalmaji`(여우구슬 · 강강술래) · `saebyeokdal`(반딧불 호롱 · 줄다리기) · `yeonjul`(말뚝 · 연날리기) · `saeudeung`(부채 · 자치기) · `pandon`(엽전 꾸러미 · 윷놀이) · `pungbibaksan`(북 · 씨름). 이 패 한 장을 쥐면 연장과 재주가 함께 각성 길에 오른다.
- 글에서 짝으로 부른 패: `bulttong`(불똥) · `bonghwa`(봉화).
- 지우는 본보기: 새총이 가리키던 `bulssi`.

**재주 (`docs/plan/skills.md`)**
- 시작 재주 여덟(그 문서 §14 의 표): `jwibulnori` · `sumbakkokjil` · `ganggangsullae` · `yeonnalligi` · `ttakjichigi` · `paengichigi` · `gonggi` · `bulkkonnori`. 전부 처음부터 열린 재주다.
- 그 문서의 아군 `sumeunbunsin` · `deungdukkeobi` 가 이 문서의 `geurimja` · `dukkeobi_saekki` 그림을 빌린다.
- 손맛이 겹치지 않게 갈라 둔 짝: 말뚝(꿰어 밀기)과 말뚝박기(올라타기), 호리병(빨아들이기)과 줄다리기 · 고싸움, 북(밀어내기)과 자치기, 낫(돌아오기)과 그네뛰기.

**아군 (`docs/plan/roster.md`)**: `heosuabi` · `geurimja` · `dukkeobi_saekki` (§7). 정의는 이 문서의 것이다.

**닭 (`docs/plan/enemies.md`)**: 무게(`mass`. 병아리 0.3 ~ 정예 6)에 말뚝 · 호리병 · 메치기가 기댄다. 기절이 듣지 않는 닭(통닭 · 전기구이), 서리에 약한 닭(후라이드 · 불닭 · 오경의 닭), 날아다니는 닭(장판을 덜 밟는다)이 §8 의 조율과 얽힌다. 서열 규칙(대장닭이 쓰러지면 무리 기절 0.8초, 1.6초 뒤 후계)과 울음 규칙(받은 피해만큼 깎인다, 기절하면 멈춘다)은 엔진의 것이다.

**그림**
- `src/render/palette.ts`: `P.celadon` · `P.jade` · `P.wisp` · `P.ice` · `P.moon` · `P.violet` · `P.venom` · `P.shade` · `P.white`.
- `src/render/look.ts`: `BulletShape`(`stone` · `arrow` · `pellet` · `bead` · `blade` · `coin` · `needle` · `wisp` · `ring` · `ink` · `shard` · `seed` · `smoke` · `flame` · `ricecake` · `bone` · `orb` · `star`), `TrailKind`(`none` · `line` · `spark` · `smoke` · `ember` · `ink` · `frost` · `dots`), `ZoneVisual`(`poison` · `slam` · `ink` · `frost` · `wind` · `fire` · `web` · `shock` · `shadow`).
- fx: `ring` · `slash` · `beam` · `chain` · `spark` · `explode` · `flash` · `shake` · `dust` · `feathers` · `smoke` · `ink` · `ember` · `snow` · `leaf` · `text` · `sfx`.
- 리그: 밤손님 8의 `rig`, 연장 24의 `held`, 아군 셋의 `rig` 은 id 와 같은 이름이다. 도안 `motif` 는 연장 id 그대로. 고유 재주 8의 도안은 각 항목에 말로 적었다(`docs/plan/motifs.md` 가 나오면 가까운 것을 고른다).

**소리**: 발사음은 연장 id 24개. 그 밖에 바라는 소리: 활이 다 모였을 때, 활을 제때 놓았을 때, 부엉이의 숨이 찼을 때, 호랑이의 한 방이 찼을 때, 어흥, 여우의 꼬리가 설 때. 없으면 가까운 것을 `sfx` 로 쓴다.

**화면 부탁(HUD)**
- 모으기 연장: 모으기 고리가 가득 차는 틱에 한 번 번쩍인다(활 4단계가 여기 기댄다).
- 여우: 초상 옆에 꼬리 수(0~9)를 작은 점으로.
- 각성 칸: 열쇠 패가 아직 풀리지 않은 패면 그렇다고 보인다(△ 열쇠의 연장 일곱이 여기 기댄다).
- 호랑이: 고유 재주 칸 옆에 한 방이 차오르는 눈금(6초). 없어도 머리 위 연기로 읽히게 해 두었다.
- 부싯돌 5단계: 열이 차오르는 눈금. 없으면 총구의 불빛이 굵어지는 것으로.

**업적 · 저장 (`MetaSave.counters`)**: `kills` · `eliteKills` · `bossKills` · `crowCuts` · `usurps` · `wins` · `awakens` · `events` · `playSeconds` · `max:act` · `max:level` · `max:usurpChain` · `max:noHitBoss` · `max:depthWon` · `win:<밤손님 id>`. 잠긴 연장 16과 밤손님 7의 업적은 `docs/plan/meta.md` §5.1 이 기준이다. 숙련(밤손님마다 3 · 6 · 9)이 `altWeapons` 를 연다(9 는 meta §5.3 의 짝).
