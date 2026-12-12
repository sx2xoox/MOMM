# 닭과 싸움터 — 구현 명세

닭 마흔 종, 정예 열, 수식어 열넷, 경 다섯, 소품 열아홉을 적는다. 겨눈 것은 하나다. 무리를 볼 때마다
"누구부터 쏠까"의 답이 달라지게 한다. 그래서 닭 한 종에는 생각을 하나만 넣었고, 그 생각의 절반쯤은
**서열**(대장이 서 있는가, 쓰러졌는가, 누가 물려받는가)이나 **울음**에 걸어 두었다. 대장부터 잡으면 편해지는
무리와 대장부터 잡으면 사나워지는 무리가 같은 밤에 섞여 나온다. 수치는 전부 초경 기준(경 배율·깊이 적용 전)이고,
화면에 나가는 글은 「 」 안에 최종본으로 적었다.

## 0. 읽는 법과 공통 약속

- 단위: 거리는 월드 단위, 시간은 초, 각도는 rad. 체력·피해는 초경 기준이다(엔진이 경마다 곱한다).
- 색은 `src/render/palette.ts` 의 이름으로 적는다(`henWhite` = `P.henWhite`). 닭 쪽에는 찬 색
  (jade, celadon, wisp, ice, moon, violet, venom, shade)과 치자(gardenia)를 쓰지 않는다.
- `look` 에서 적지 않은 항목은 기본값이다(extras 없음, aura 없음, wattle 없음).
- 전조: AttackSpec 의 `windup` 은 0.35 이상, 닭의 장판 `delay` 는 0.45 이상. onTick / onDeath 에서 직접 까는
  장판·탄도 같은 기준으로 적었다. 명세에 적힌 delay 가 곧 전조다.
- 역할 낱말: 떼 · 추격 · 돌진 · 사격 · 투척 · 부름 · 지원 · 장판 · 매복 · 비행 · 방패 · 자폭.
- 단계 기준(초경 수치): fodder 체력 8–16 · 낟알 1 · cost 1 / grunt 24–45 · 3 · 3 / heavy 60–120 · 7 · 6–8 /
  elite 380–560 · 40. 여기서 벗어난 값에는 까닭을 적었다.

### 서열 도우미 (`src/content/enemies/_flock.ts`, 자동 등록 대상 아님)

닭 여럿이 같은 판단을 하므로 한곳에 둔다. 전부 `EnemyCtx` 와 `e.data` 만 쓴다.

- `leaderOf(e, world)` — `e.flockId ≥ 0` 일 때, 같은 flockId 이고 `leader` 이며 살아 있는 닭. 없으면 null.
  자기 자신일 수 있다.
- `flockWatch(e, ctx)` — 0.2초마다 한 번 대장을 다시 찾는다(`e.data.fw_t` 시계, `e.data.fw_lid` 마지막으로 본 대장 id,
  없으면 −1). 돌려주는 값: `led`(대장이 그대로 있다) · `lost`(방금 대장이 사라졌다. 이때 `e.data.fw_lost = ctx.time`) ·
  `none`(계속 없다) · `crowned`(새 대장이 섰다). 무리가 없는 닭(`flockId < 0`)은 늘 `led` 로 친다(따로 적지 않은 한).
- `sinceLost(e, ctx)` — 대장을 잃은 뒤 흐른 시간. 잃은 적이 없으면 Infinity.
- `flockmates(e, world, r)` — 같은 무리의 살아 있는 다른 닭 가운데 r 안에 있는 것.
- `free(e)` — 지금 걸음을 덮어써도 되는가: `e.anim` 이 `walk` 나 `idle` 이다. `e.flying` 인 닭은 `fly` 와 `burrow` 도 친다
  (엔진은 날짐승이 움직이면 `fly` 로 두고, 땅닭은 그것을 `burrow` 로 바꿔 둔다). 전조·공격·울음 중에는 거짓이다.
  기절·빙결·등장 중에는 onTick 자체가 불리지 않으므로 따로 볼 것이 없다.
- 때맞춤: onTick 은 기절한 닭에게는 불리지 않는다. 그래서 `lost` 는 대장이 쓰러진 틱이 아니라 **기절 0.8초가 풀리는 틱**에
  나온다(기절 면역인 통닭만 0.2초 안에 안다). 이 문서의 "잃은 뒤 N초"는 전부 `lost` 를 본 때부터 센다.

엔진이 주는 것(다시 만들지 않는다. `src/sim/flocks.ts`, `enemies.ts` 에서 확인했다):
- 대장이 쓰러지면 무리 전체 기절 0.8초 + 밖으로 튕김. 그 뒤 새 대장이 설 때까지(쓰러진 지 1.6초) 졸개는 걸음새 대신
  느리게 헤매고(속도 ×0.45) **공격을 고르지 않는다**. onTick 의 `moveToward / moveAway` 는 이 헤맴도 덮어쓴다.
- 1.6초 뒤 살아 있는 다음 서열이 물려받는다: 체력 ×1.5 · 크기 ×1.12 · 수식어 하나. 서열은 무리에 들어온 순서이고,
  감독은 대장 → 첫째 졸개 종류 전부 → 둘째 졸개 종류 전부 순으로 넣는다. `noLeader` 인 닭은 건너뛴다.
  남은 닭이 하나뿐이면 물려받지 않는다.
- 무리 하나는 대장 하나에 졸개 한두 종류다(남은 예산이 8 이상일 때 두 종류). 부름(`summon`)으로 나온 닭은 부른 닭의
  무리에 들고, 낳기(`lay`)로 나온 닭은 무리가 없다.

### 엔진과 맞춘 것

1. `def.onTick` 은 걸음새(move)·공격 판단 뒤, 자리 옮기기 앞에 불린다(확인함). 그래서 onTick 안의
   `moveToward / moveAway / stop` 이 그 틱의 의도를 덮어쓴다. 덮어쓰기는 `free(e)` 일 때만 한다.
   다른 닭에게 건 `moveToward` 는 먹지 않는다(그 닭의 차례에 지워진다). 다른 닭을 움직이려면 `impulse` 를 쓴다.
   `impulse(속력 v)` 는 초당 e⁻⁵ 로 줄어 모두 v / 5 만큼 간다(360 을 보내려면 1800).
2. **덜 맞기는 `guard` 로 한다.** `EnemyDef.guard` · `AffixDef.guard` 가 들어오는 피해를 고쳐 돌려준다. 직접 맞은 피해에만 돌고
   상태이상 틱(화상 · 중독 · 저주로 는 몫)은 지나간다. 손님 기기의 복제본에서도 돌므로 `e.anim` · `e.hp` · `e.maxHp` 처럼
   복제되는 값만 읽고, `e.data` 는 읽지 않는다. 피해 숫자도 고친 값으로 뜬다(반숙, 무더기 뼈닭, 껍질 쓴).
3. 닭이 스스로 쓰러지는 길은 `burst` 공격뿐이다.
4. `follow: true` 인 닭의 장판은 주인이 쓰러지면 같이 사라진다. 그렇지 않은 장판은 남는다.
5. 장판 모양: `line` 은 (x, y)에서 angle 쪽으로 len 만큼 뻗는다. `rect` 는 (x, y)가 중심, w 가 angle 방향.
   `cone` 은 (x, y)가 꼭짓점, arc 가 전체 벌어짐.
6. 던지는 탄(lob)을 표적 자리에 떨구려면 `ctx.shoot` 에 `tx, ty` 를 준다. PatternSpec 으로 쏘면 `range` 거리만큼 간다.
7. 수식어의 `onSpawn` 은 수식어가 붙는 순간(등장 때든 승계 때든) 불린다.
8. 스크립트 공격 안에서 제 몸을 움직일 때는 `yield 0` 으로 틱마다 돌며 `moveToward(e, 먼 점, 배율)` 을 부른다
   (배율 = 바라는 속력 ÷ `def.speed`). 같은 틱에 `hurtPlayersIn(e, e.x, e.y, e.radius + 4, 피해)` 를 부르면 몸통 박치기가 된다.
9. 울음(`crow`) 공격에는 전부 `range [0, 620]` 을 준다. 화면 밖에서 울기 시작하지 않게 하려는 것이다
   (아래 닭마다 다시 적지 않았다).
10. 등장 중(`spawnT > 0`)인 닭은 맞지 않고 움직이지 않는다. 낳은 알의 부화 시간이 곧 이 등장 시간이다.

## 1. 한눈에

서열 칸: ◆ = 서열을 읽고 움직인다 · ◇ = 대장 자리에 있을 때 뜻이 생긴다. 울음 칸: ● = 운다 · ○ = 울음에 얹힌다.

| # | id | 이름 | 경 | tier | 역할 | 한 생각 | 서열 | 울음 |
|---|---|---|---|---|---|---|---|---|
| 1 | byeongari | 병아리 | 1 | fodder | 떼 | 대장을 잃으면 흩어진다 | ◆ | |
| 2 | amtak | 암탉 | 1 | grunt | 추격 | 걸어와서 쫀다 | | |
| 3 | jangdak | 장닭 | 1 | grunt | 돌진 | 멀리서 달려든다 | | |
| 4 | moijumeoni | 모이주머니 | 1 | grunt | 사격 | 모이알 세 발을 뱉는다 | | |
| 5 | ureumdak | 울음닭 | 1 | grunt | 지원 | 서서 운다 | | ● |
| 6 | ssiamtak | 씨암탉 | 1 | heavy | 방패·부름 | 병아리를 불러낸다 | ◇ | |
| 7 | ssaumdak | 싸움닭 | 1 | grunt | 추격(도약) | 대장이 쓰러지면 빨라진다 | ◆ | |
| 8 | tojongdak | 토종닭 | 1 | grunt | 비행 | 소품을 날아 넘는다 | | |
| 9 | dakbal | 닭발 | 2 | fodder | 떼 | 갈지자로 몰려온다 | | |
| 10 | tongdak | 통닭 | 2 | grunt | 추격 | 대장이 쓰러지면 날뛴다 | ◆ | |
| 11 | dakdaegari | 닭대가리 | 2 | grunt | 비행·사격 | 떠서 침을 뱉는다 | ◇ | |
| 12 | alba | 알바 | 2 | grunt | 사격 | 대장이 없으면 쉰다 | ◆ | |
| 13 | huraideu | 후라이드 | 2 | heavy | 방패 | 둘레에 끓는 기름을 턴다 | | |
| 14 | yangnyeom | 양념 | 2 | grunt | 투척 | 끈적한 양념을 던진다 | | |
| 15 | buldak | 불닭 | 2 | fodder | 자폭 | 달려와 터진다 | | |
| 16 | hogaekkun | 호객꾼 | 2 | grunt | 지원 | 옆걸음 치며 운다 | | ● |
| 17 | naldalgyal | 날달걀 | 3 | fodder | 떼 | 깨지면 미끄러운 자리가 남는다 | | |
| 18 | goreunal | 곯은알 | 3 | fodder | 자폭 | 터져도 쏴도 독이 남는다 | | |
| 19 | hugyeran | 후계란 | 3 | grunt | 돌진 | 대장이 쓰러지면 깨어난다 | ◆ | |
| 20 | bansuk | 반숙 | 3 | heavy | 방패·사격 | 쏠 때만 맞는다 | | |
| 21 | mineolgul | 민얼굴 | 3 | grunt | 비행·지원 | 떠다니며 운다 | | ● |
| 22 | ppyeodak | 뼈닭 | 3 | grunt | 추격 | 대장이 있으면 다시 선다 | ◆ | |
| 23 | ttangdak | 땅닭 | 3 | grunt | 매복 | 땅속으로 와서 솟는다 | | |
| 24 | aljigi | 알지기 | 3 | heavy | 부름 | 알을 낳는다 | ◇ | |
| 25 | hakdong | 학동 | 4 | fodder | 떼 | 대장 뒤에 줄을 선다 | ◆ | |
| 26 | yangbandak | 양반닭 | 4 | heavy | 지원 | 헛기침으로 무리를 날린다 | ◆ | |
| 27 | seoja | 서자 | 4 | grunt | 사격 | 물려받으면 사나워진다 | ◆ | |
| 28 | howi | 호위 | 4 | heavy | 방패 | 대장 앞을 막아선다 | ◆ | |
| 29 | ginkkori | 긴꼬리 | 4 | grunt | 사격 | 멈췄다 오는 깃을 쏜다 | | |
| 30 | ogolgye | 오골계 | 4 | grunt | 매복 | 가까이 오면 벤다 | | |
| 31 | baekbong | 백봉 | 4 | grunt | 장판 | 솜털 안개를 깐다 | | |
| 32 | hwaechigi | 홰치기 | 4 | grunt | 비행·지원 | 날아다니며 빨리 운다 | | ● |
| 33 | bulti | 불티 | 5 | fodder | 떼 | 쓰러진 자리에 불씨가 남는다 | | |
| 34 | seonsori | 선소리 | 5 | grunt | 지원 | 대장 자리에서 빨리 운다 | ◇ | ● |
| 35 | dwitsori | 뒷소리 | 5 | fodder | 지원(장판) | 남의 울음을 받아 운다 | ◆ | ○ |
| 36 | deoldoenyong | 덜된용 | 5 | heavy | 장판 | 부채꼴로 불을 뿜는다 | | |
| 37 | hwaetbuldak | 횃불닭 | 5 | grunt | 돌진 | 달린 자리에 불길이 남는다 | | |
| 38 | saetbyeol | 샛별 | 5 | grunt | 비행·투척 | 날면서 불덩이를 떨군다 | | |
| 39 | haemuri | 해무리 | 5 | heavy | 방패·장판 | 둘레에 불티가 돈다 | | |
| 40 | sunjangdak | 순장닭 | 5 | grunt | 자폭 | 대장이 쓰러지면 달려와 터진다 | ◆ | |

정예(사냥 길목의 표적): 초경 `ijang` 이장 · `oebari` 외발이 / 이경 `jubangjang` 주방장 · `jeongigui` 전기구이 /
삼경 `gambyeolsa` 감별사 · `ssangnan` 쌍란 / 사경 `hunjang` 훈장 · `geumgwejigi` 금궤지기 /
오경 `paru` 파루 · `samjokgye` 삼족계.

## 2. 닭의 탄

### 명단에 있는 것 (roster.md) — 이 문서가 기대하는 꼴

| id | 생김새 | 움직임 | 쓰는 닭 |
|---|---|---|---|
| eb.pellet | pellet · vermilion · 반지름 5 | linear | 모이주머니, 이장, 쌍란 |
| eb.egg | egg · henCream · 반지름 8 | lob 0.9초, 떨어진 자리 반지름 46 피해 | (우두머리 몫) |
| eb.feather | feather · persimmon · 반지름 5 · trail line | linear, 빠른 탄 | 서자, 외발이, 삼족계 |
| eb.seed | seed · persimmon · 반지름 4 | curve (args[0] = 휘는 정도 rad/초) | 이장 |
| eb.bone | bone · dawnHot · 반지름 7 · spin 9 | linear | 파루 |
| eb.ember | flame · vermilion · 반지름 6 · glow 0.6 | linear, 느린 탄 | 전기구이, 해무리, 삼족계 |
| eb.kernel | kernel · dawn · 반지름 3.5 | linear, 작고 많다 | 파루 |
| eb.shard | shard · dawnHot · 반지름 5 | linear | 반숙, 감별사 |
| eb.ink | ink · cinnabar · 반지름 6 | linear, 쏘는 쪽이 둔화를 건다 | 닭대가리 |

### 새로 더하는 것 (6)

| id | 이름 | 생김새 (BulletLook) | 반지름 | 움직임 | 사라질 때 (`onExpireEnemy`) |
|---|---|---|---|---|---|
| eb.oil | 기름방울 | orb · color persimmon · core dawnHot · trail ember · glow 0.5 | 8 | lob, airtime 0.85 | 떨어진 자리 반지름 44 안 밤손님에게 `p.damage`. 이어서 불 장판: circle 56 · delay 0.45 · 3.5초 · tick 0.5 · 피해 4 · 화상(초당 3, 2초) · visual fire |
| eb.sauce | 양념 덩이 | ink · color glaze · core persimmon · trail dots | 9 | lob, airtime 0.9 | 떨어진 자리 반지름 40 안에 `p.damage`. 이어서 끈적한 자리: circle 64 · delay 0.45 · 5초 · 피해 0 · slow 0.4 · visual web · color glaze |
| eb.skewer | 꼬치 | needle · scale 1.6 · color dawn · core dawnHot · trail line | 5 | linear | — |
| eb.quill | 살깃 | feather · scale 1.3 · color dawnHot · core white · trail line · glow 0.2 | 6 | hang, hold 0.8, then 560 | — |
| eb.wisp | 혼불 | wisp · color persimmon · core dawnHot · trail ember · glow 0.7 | 9 | homing, turn 1.5, delay 0.5, range 600 | — |
| eb.halo | 해무리 불티 | flame · color vermilion · core dawn · trail spark · glow 0.6 | 8 | orbit, radius 84, angVel 2.0 · ghost | — |

- `eb.quill`: 쏜 속도로 나가다 0.4초에 멈추고, 0.8초까지 떠 있다가 560 으로 곧게 간다. 떠 있는 동안이 전조다.
- `eb.wisp`: 가장 가까운 밤손님 쪽으로 초당 1.5 rad 씩 돈다. 느리다(쏘는 쪽이 120 안팎으로 쏜다). 소품에 막힌다.
- `eb.halo`: 쏜 닭 둘레를 돈다(`args[0]` = 시작 각도). 밤손님에게 닿으면 그 한 알은 꺼진다. 주인이 쓰러지면 전부 사라진다.

## 3. 초경 — 닭장 마을

평범한 마당 닭이 조금씩 어긋나 있다. 여기서 두 규칙을 다 가르친다. 첫 길목은 암탉 하나와 병아리 떼뿐이라,
암탉을 쏘면 병아리가 흩어지는 것을 누구나 한 번은 본다.

### 1. 병아리 `byeongari`
- 이름: 「병아리」
- blurb: 「혼자서는 아무것도 아니다. 혼자 오는 일이 없다.」
- lore: 「어미 뒤를 따라 걷는 것 말고는 배운 게 없다.」 / 「어미가 쓰러지면 그것마저 잊는다.」
- tier fodder · 역할 떼
- look: body chick · size 16 · palette body chick, beak beak, leg leg · comb none · tail none · eye dot · beak short · pattern solid · gait 1.0
- 수치: hp 9 · speed 104 · radius 8 · mass 0.4 · touch 6 · xp 1 · cost 1
- move: swarm (jitter 0.6)
- attacks: 없음
- 서열 — 겁쟁이: `flockWatch` 가 `lost` 를 내면(기절이 풀리는 틱이다) 그때부터 2.2초 동안 표적에게서 달아난다
  (`moveAway`, 속도 ×1.3). 시작할 때 `fx feathers`(n 2). 대장이 쓰러진 때부터 치면 3초다. 그 뒤에는 새 대장이
  있든 없든 다시 몰려든다(끝까지 달아나게 두면 섬멸이 술래잡기가 된다). 무리 없이 나온 병아리는 달아나지 않는다.
- 그 밖: noLeader · resist 없음 · flying 아님

### 2. 암탉 `amtak`
- 이름: 「암탉」
- blurb: 「곧장 걸어와서 쫀다. 다른 생각은 없다.」
- lore: 「마당에서 가장 흔한 닭이다.」 / 「흔하다는 것은 많다는 뜻이기도 하다.」
- tier grunt · 역할 추격
- look: body hen · size 28 · palette body henBrown, wing henRust, mark henCream · comb single · wattle · tail stub · eye dot · beak short · pattern speckled · gait 0.3
- 수치: hp 30 · speed 78 · radius 13 · mass 1 · touch 8 · xp 3 · cost 3
- move: chase
- attacks: **쪼기** — charge · cooldown 2.6 · range [0, 110] · windup 0.4 · speed 340 · dist 90 · damage 9 · recover 0.4.
  짧게 한 번 내지른다. 붙어서 도는 밤손님만 걸린다.
- 그 밖: 대장이 될 수 있다. 첫 길목의 대장은 늘 암탉이다.

### 3. 장닭 `jangdak`
- 이름: 「장닭」
- blurb: 「가슴부터 내민다. 그다음에 달려온다.」
- lore: 「달리기 전에 꼭 발로 땅을 긁는다.」 / 「그 버릇 덕에 살아남은 밤손님이 많다.」
- tier grunt · 역할 돌진
- look: body rooster · size 38 · palette body henRust, wing henBlack, tail henBlack, mark henBlack · comb single · wattle · tail sickle · eye angry · beak hook · pattern laced · extras spurs(0.5) · gait 0.6
- 수치: hp 44 · speed 72 · radius 16 · mass 1.6 · touch 10 · xp 3 · cost 4 (돌진 값으로 1 더)
- move: chase
- attacks: **돌진** — charge · cooldown 4.2 · warmup 1.5 · range [150, 420] · windup 0.7 · speed 520 · dist 380 · damage 14 · recover 0.7.
  recover 0.7초가 되받아칠 틈이다.
- 그 밖: 대장이 될 수 있다. 뒤 경의 표에도 대장감으로 다시 나온다.

### 4. 모이주머니 `moijumeoni`
- 이름: 「모이주머니」
- blurb: 「멱이 불룩하다. 삼킨 것을 도로 뱉는다.」
- lore: 「모이를 아껴 먹는 줄 알았다.」 / 「아껴 둔 것은 던질 몫이었다.」
- tier grunt · 역할 사격
- look: body hen · size 30 · palette body henCream, wing paperAged · comb rose · tail stub · eye sleepy · beak short · pattern solid · extras sack(0.8) · gait 0.2
- 수치: hp 26 · speed 64 · radius 13 · mass 1 · touch 6 · xp 3 · cost 3
- move: keepRange (min 240, max 360, strafe)
- attacks: **뱉기** — shoot · cooldown 2.8 · warmup 1.2 · range [160, 460] · windup 0.55 · recover 0.3 ·
  pattern aimed · proj eb.pellet · count 3 · spread 0.36 · speed 210 · damage 7.

### 5. 울음닭 `ureumdak`
- 이름: 「울음닭」
- blurb: 「목을 빼고 숨을 들이쉰다. 그 전에 잡는다.」
- lore: 「울음이 끝나면 날이 밝는다고 믿는다.」 / 「아직까지는 믿는 대로 되었다.」
- tier grunt · 역할 지원
- look: body rooster · size 34 · palette body henWhite, tail henGrey · comb crown · wattle · tail fan · eye closed · beak long · pattern solid · extras sack(0.4) · aura dawn(dawn) · gait 0.4
- 수치: hp 34 · speed 58 · radius 14 · mass 1 · touch 6 · xp 3 · cost 3
- move: keepRange (min 300, max 460) — 옆걸음 없이 뒷걸음만 친다. 울음의 기본형이라 쫓기 쉽게 둔다.
- attacks: **울음** — crow · cooldown 9 · warmup 2.5 · windup 0.6 · charge 6.0 · radius 300 · damage 16 · buff 0.3.
- 울음: 초경의 울음 끊기 길목에 서는 닭이다(표의 첫 울음닭). 체력이 낮아 몇 발이면 게이지가 다 깎인다(우는 닭의 체력 상한 `CROWER_HP`, §여정 쪽 수).

### 6. 씨암탉 `ssiamtak`
- 이름: 「씨암탉」
- blurb: 「사위가 와도 못 잡았다. 그래서 이만큼 컸다.」
- lore: 「날개 밑에 병아리가 몇인지 본인도 모른다.」 / 「부르면 나온다. 부를 때마다 나온다.」
- tier heavy · 역할 방패·부름
- look: body fat · size 44 · palette body henBrown, mark henRust · comb droop · wattle · tail stub · eye sleepy · beak short · pattern barred · gait 0.0
- 수치: hp 110 · speed 44 · radius 22 · mass 3 · touch 12 · xp 7 · cost 7
- move: chase
- attacks: **꼬꼬댁** — summon · enemy byeongari · count 3 · max 9 · cooldown 7 · warmup 2 · windup 0.8 · recover 0.5.
  부른 병아리는 씨암탉의 무리에 든다.
- 서열: 표에서 대장으로만 나온다. 씨암탉이 쓰러지면 병아리가 한꺼번에 흩어진다. 큰 것을 먼저 잡을 값이 여기서 나온다.

### 7. 싸움닭 `ssaumdak`
- 이름: 「싸움닭」
- blurb: 「대장이 쓰러지면 잠깐 굳는다. 그다음이 문제다.」
- lore: 「싸움판에서 구르던 닭이다.」 / 「판돈은 주인이 챙겼고 화는 닭이 챙겼다.」
- tier grunt · 역할 추격(도약)
- look: body tall · size 40 · palette body henBlack, wing henRust · comb spike · tail sickle · eye angry · beak hook · pattern patchy · extras spurs(0.9), bandana(vermilion) · gait 0.8
- 수치: hp 38 · speed 86 · radius 14 · mass 1.2 · touch 10 · xp 3 · cost 3
- move: chase
- attacks: **날아차기** — leap · cooldown 3.6 · range [120, 300] · windup 0.5 · airtime 0.55 · radius 56 · damage 12 · maxDist 280 · recover 0.5.
- 서열 — 원수 갚기: `flockWatch` 가 `lost` 를 내면 기절 0.8초를 다른 닭처럼 받는다(이 굳는 시간이 전조다).
  풀리는 순간 `fx ring`(c vermilion, s 40) + `fx feathers`(n 3), 그 뒤 6초 동안 `free(e)` 일 때마다
  `moveToward(표적, 1.7)` 로 달린다(86 → 146). 그동안 0.35초마다 발밑에 `fx ember`. 날아차기는 새 대장이 선 뒤부터
  (풀리고 0.8초 뒤) 평소대로 섞여 나온다.
  6초가 지나면 가라앉는다. 무리에 싸움닭이 둘 이상이면 대장을 잡는 일이 쉬는 틈이 아니게 된다.

### 8. 토종닭 `tojongdak`
- 이름: 「토종닭」
- blurb: 「울타리를 넘는다. 넘으라고 친 울타리가 아니다.」
- lore: 「나무 위에서 자던 닭이다.」 / 「수레든 장독이든 앞에 있으면 넘고 본다.」
- tier grunt · 역할 비행
- look: body hen · size 26 · palette body henBlack, wing henRust, mark henBrown · comb single · tail fan · eye crazed · beak short · pattern laced · gait 0.9
- 수치: hp 24 · speed 92 · radius 12 · mass 0.8 · touch 8 · xp 3 · cost 2 (공격이 없어 1 싸다)
- move: hop (interval 0.9, dist 150)
- attacks: 없음. 뛰어 내려앉는 몸이 곧 공격이다.
- 그 밖: flying. 수레와 울타리 뒤로 닭을 끌고 도는 밤손님에게 곧장 넘어온다.

## 4. 이경 — 통닭 골목

밤 장터다. 튀기고, 바르고, 꿰고, 굽는다. 머리와 몸통이 따로 다니고, 기름과 불이 바닥에 남는다.
서열 쪽 농담은 "머리 잃은 닭"과 "대장 없으면 쉬는 알바"다.

### 9. 닭발 `dakbal`
- 이름: 「닭발」
- blurb: 「몸은 팔렸고 발만 남았다. 그 발이 온다.」
- lore: 「골목에서 가장 싼 안주였다.」 / 「싼 것들은 떼로 다닌다.」
- tier fodder · 역할 떼
- look: body feet · size 14 · palette body leg, mark glaze · pattern glaze · gait 1.0
- 수치: hp 8 · speed 112 · radius 7 · mass 0.3 · touch 6 · xp 1 · cost 1
- move: zigzag (period 0.8, width 46) — 병아리보다 빠르고 겨누기 어렵다.
- attacks: 없음
- 그 밖: noLeader

### 10. 통닭 `tongdak`
- 이름: 「통닭」
- blurb: 「머리가 없다. 그래서 겁도 없다.」
- lore: 「대장이 서 있는 동안은 줄을 맞춰 걷는다.」 / 「대장이 쓰러지면 머리 잃은 닭처럼 뛴다.」 / 「원래 머리가 없었으니 틀린 말은 아니다.」
- tier grunt · 역할 추격
- look: body roast · size 30 · palette body batter, shade henBrown · comb none · tail none · eye none · beak none · pattern solid · gait 0.5
- 수치: hp 36 · speed 82 · radius 14 · mass 1.2 · touch 9 · xp 3 · cost 3
- move: chase
- attacks: 없음
- 서열 — 날뛰기: `flockWatch` 가 `lost` 를 내면 곧바로(기절 면역이라 굳지 않는다) 5초 동안 날뛴다.
  0.55초마다 방향을 새로 잡는다 — 절반은 표적 쪽 ±0.6 rad, 절반은 아무 쪽(`ctx.rng`). 그 방향으로 속도 ×2.1(172).
  방향을 바꿀 때마다 `fx dust`. 벽에 닿으면 바로 다시 잡는다. 겨누고 오는 것이 아니라 마구 뛰는 것이라, 굳어 있는
  다른 닭들 사이로 통닭만 튀어 다닌다. 5초 뒤 다시 줄을 맞춘다.
- 그 밖: immune stun(머리가 없다) · noLeader

### 11. 닭대가리 `dakdaegari`
- 이름: 「닭대가리」
- blurb: 「침을 뱉는다. 예의는 몸통에 두고 왔다.」
- lore: 「통닭 무리 위에 떠서 이래라저래라 한다.」 / 「몸통들은 귀가 없는데도 말을 듣는다.」
- tier grunt · 역할 비행·사격
- look: body head · size 22 · palette body henWhite · comb single · wattle · eye crazed · beak hook · gait 0.5
- 수치: hp 24 · speed 88 · radius 11 · mass 0.6 · touch 8 · xp 3 · cost 3
- move: orbit (radius 240)
- attacks: **침** — shoot · cooldown 2.8 · warmup 1 · range [120, 400] · windup 0.45 · recover 0.25 ·
  pattern random · proj eb.ink · count 3 · spread 0.5 · speed 240 · damage 7 · status 둔화(power 0.3, 1.5초).
  겨눈 쪽 둘레로 세 방울이 제멋대로 튄다. 알바의 꼬치와 달리 똑바로 오지 않는다. 맞으면 발이 느려져 통닭에게 따라잡힌다.
- 서열: 표에서 주로 대장으로 나온다(통닭·닭발 무리의 머리). 체력이 낮아 금방 떨어지는데, 떨어뜨리는 순간 통닭이 날뛴다.
- 그 밖: flying

### 12. 알바 `alba`
- 이름: 「알바」
- blurb: 「대장이 보면 꼬치를 던진다. 안 보면 쉰다.」
- lore: 「시급이 얼마인지는 아무도 모른다.」 / 「대장이 바뀌면 한동안 눈치부터 본다.」
- tier grunt · 역할 사격
- look: body hen · size 28 · palette body henCream · comb single · tail stub · eye sleepy · beak short · pattern solid · extras bandana(paperAged), skewer(0.6) · gait 0.5
- 수치: hp 26 · speed 70 · radius 13 · mass 1 · touch 6 · xp 3 · cost 3
- move: keepRange (min 220, max 340, strafe)
- attacks: **꼬치 던지기** — script · cooldown 1.5 · range [140, 440] · windup 0.45 · recover 0.2.
  run: 쉬는 중이면 아무것도 쏘지 않고 끝낸다(던지려다 마는 꼴이 된다). 아니면 pattern aimed · proj eb.skewer ·
  count 1 · speed 380 · damage 9. 재사용이 짧아 대장이 보는 동안은 부지런하다.
- 서열 — 눈치: "쉬는 중" = 무리에 대장이 없거나(`none`), 대장을 잃은 지 5초가 안 됐다(새 대장이 서도 5초는 눈치를 본다).
  쉬는 동안 `free(e)` 면 `ctx.stop` + `setAnim idle`. 대장부터 잡으면 알바는 서 있는 과녁이 된다.
  무리 없이 나온 알바는 쉬지 않는다.

### 13. 후라이드 `huraideu`
- 이름: 「후라이드」
- blurb: 「튀김옷이 두껍다. 웬만한 건 옷에서 끝난다.」
- lore: 「기름에서 막 나와 아직 뜨겁다.」 / 「식으면 눅눅해진다. 본인도 그걸 싫어한다.」
- tier heavy · 역할 방패
- look: body fat · size 42 · palette body batter, mark paperAged · comb none · tail stub · eye hollow · beak short · pattern batter · gait 0.2
- 수치: hp 105 · speed 50 · radius 20 · mass 2.6 · touch 12 · xp 7 · cost 7
- move: chase
- attacks: **기름 털기** — zone · at self · cooldown 5.5 · range [0, 120] · windup 0.5 · recover 0.6 ·
  zone: circle 96 · visual web · color glaze · delay 0.6 · duration 3 · tick 0.5 · damage 2 · slow 0.4.
  몸 둘레에 미끄러운 기름이 3초 남는다. 가까이서 싸우는 밤손님은 발이 느려진 채 박치기(닿는 피해 12)를 받는다. 물러났다 다시 들어가야 한다.
- 그 밖: resist phys 0.7 · fire 0.6 · frost 1.3 (식으면 약하다)

### 14. 양념 `yangnyeom`
- 이름: 「양념」
- blurb: 「양념을 던진다. 밟으면 발이 안 떨어진다.」
- lore: 「후라이드와는 한 솥에서 나왔다.」 / 「사이가 좋은지는 반반이다.」
- tier grunt · 역할 투척
- look: body hen · size 30 · palette body glaze, mark persimmon · comb single · tail fan · eye angry · beak short · pattern glaze · gait 0.4
- 수치: hp 32 · speed 66 · radius 13 · mass 1 · touch 8 · xp 3 · cost 3
- move: keepRange (min 260, max 400)
- attacks: **양념 던지기** — script · cooldown 3.8 · warmup 1.5 · range [180, 480] · windup 0.6 · recover 0.4.
  run: 떨어질 자리 둘을 잡는다. A = 표적이 선 자리. B = A + 표적 속도 × 0.8초(A 에서 160 넘게 벗어나지 않게 자른다).
  두 자리에 전조 원(circle 44 · visual telegraph · delay 0.9 · duration 0 · 피해 0)을 깔고, 같은 순간
  `ctx.shoot` 으로 eb.sauce 를 하나씩 던진다(tx, ty = 그 자리 · damage 6). 하나는 선 자리에, 하나는 가는 길에 떨어진다.
  끈적한 자리(반지름 64, 5초, 둔화 40%)는 피해가 없다. 다른 닭이 값을 받아 간다.

### 15. 불닭 `buldak`
- 이름: 「불닭」
- blurb: 「맵다. 얼마나 매운지는 터져 봐야 안다.」
- lore: 「달려오는 동안에도 계속 타고 있다.」 / 「찬 것을 끼얹으면 금방 풀이 죽는다.」
- tier fodder · 역할 자폭
- look: body hen · size 24 · palette body henRust, mark henBlack · comb flame · tail flame · eye crazed · beak short · pattern charred · aura flame(vermilion) · gait 1.0
- 수치: hp 16 · speed 118 · radius 11 · mass 0.7 · touch 0 · xp 1 · cost 2 (위험 값으로 1 더)
- move: chase
- attacks: **터지기** — burst · range [0, 70] · windup 0.35 · fuse 0.6 · radius 84 · damage 18 · status 화상(초당 4, 3초) · cooldown 1.
  전조는 windup + fuse = 0.95초, 반지름 84 의 원. 터지기 전에 쏘아 잡으면 아무 일도 없다.
- 그 밖: noLeader · resist fire 0.5 · frost 1.5

### 16. 호객꾼 `hogaekkun`
- 이름: 「호객꾼」
- blurb: 「목청이 좋다. 손님은 안 오고 새벽이 온다.」
- lore: 「한자리에 서서 부르는 법이 없다.」 / 「쫓아가면 옆걸음으로 빠진다.」
- tier grunt · 역할 지원
- look: body rooster · size 34 · palette body henRust, tail henBlack · comb rose · wattle · tail fan · eye angry · beak long · pattern solid · extras scarf(persimmon), sack(0.5) · aura dawn(dawn) · gait 0.7
- 수치: hp 40 · speed 84 · radius 14 · mass 1 · touch 6 · xp 3 · cost 4 (울음 값으로 1 더)
- move: keepRange (min 320, max 480, strafe)
- attacks: **호객** — crow · cooldown 8 · warmup 2 · windup 0.5 · charge 4.6 · radius 280 · damage 16 · buff 0.35.
- 울음: 이경의 울음 끊기 길목에 선다. 울음닭보다 빨리 차고(4.6초), 우는 사이사이 옆으로 달아나 앞질러 쏴야 한다.

## 5. 삼경 — 알무덤

부화장이 굴이 된 곳이다. 알이 걷고, 덜 깬 것이 쏘고, 뼈가 다시 선다. 이 경의 물음은 "대장을 살려 둔 채 버틸 수 있는가"다.
뼈닭은 대장이 서 있는 한 다시 일어나고, 후계란은 대장이 쓰러지는 순간 깨어난다. 둘이 한 무리에 있으면 답이 없는 것처럼
보이지만, 알부터 깨면 풀린다.

### 17. 날달걀 `naldalgyal`
- 이름: 「날달걀」
- blurb: 「굴러온다. 깨지면 바닥이 미끄럽다.」
- lore: 「다리가 먼저 났다. 나머지는 아직이다.」 / 「깨져도 아까워하는 닭이 없다. 많으니까.」
- tier fodder · 역할 떼
- look: body egg · size 18 · palette body henWhite · comb none · tail none · eye dot · beak none · pattern solid · gait 1.0
- 수치: hp 10 · speed 98 · radius 9 · mass 0.5 · touch 6 · xp 1 · cost 1
- move: swarm (jitter 0.4)
- attacks: 없음
- onDeath: 노른자 자리 — circle 36 · visual web · color dawn · delay 0.45 · duration 2.5 · 피해 0 · slow 0.35.
  발밑에서 깨뜨릴수록 발이 묶인다. 멀리서 깨면 아무 일도 아니다.
- 그 밖: noLeader

### 18. 곯은알 `goreunal`
- 이름: 「곯은알」
- blurb: 「냄새가 먼저 온다. 알은 그다음에 온다.」
- lore: 「품다가 잊어버린 알이다.」 / 「터뜨려도 냄새는 한동안 그 자리에 남는다.」
- tier fodder · 역할 자폭
- look: body egg · size 22 · palette body ash, mark ashDark · comb none · tail none · eye cross · beak none · pattern speckled · extras crack(0.6) · aura poison(ochre) · gait 0.3
- 수치: hp 14 · speed 74 · radius 11 · mass 0.8 · touch 0 · xp 1 · cost 2
- move: chase (느리게 굴러온다)
- attacks: **터지기** — burst · range [0, 80] · windup 0.4 · fuse 0.7 · radius 96 · damage 12 · status 중독(초당 3, 4초) · cooldown 1.
- onDeath: 냄새 — circle 90 · visual poison · color ochre · delay 0.45 · duration 4 · tick 0.5 · damage 2 · status 중독(초당 2, 3초).
  터져서 쓰러지든 맞아서 쓰러지든 남는다. 불닭과 다른 점이 이것이다: 쏴서 막을 수는 있어도 자리는 내줘야 한다.
- 그 밖: noLeader · resist poison 0.5

### 19. 후계란 `hugyeran`
- 이름: 「후계란」
- blurb: 「대장이 쓰러지면 깨어난다. 먼저 깨 두면 좋다.」
- lore: 「무리가 품고 다니는 알이다. 다음 대장감이다.」 / 「대장감이라는 말은 알이 가장 먼저 듣는다.」
- tier grunt · 역할 돌진
- look: body egg · size 34 · palette body henCream, mark henBrown · comb none · tail none · eye closed · beak none · pattern speckled · extras crownGold(ochre, 0.3) · gait 0.2
- 수치: hp 45 · speed 120 · radius 16 · mass 2 · touch 0 · xp 3 · cost 4 (숨은 위험 값으로 1 더)
- move: static
- 상태 둘 (`e.data.awake`):
  - **잠든 알**(0): 움직이지도 치지도 않는다. 피해는 그대로 받는다. 작은 관이 얹혀 있어 무엇인지 알아볼 수 있다.
  - **깨어남**: `flockWatch` 가 `lost` 를 내거나 `e.leader` 가 참이 되면 시작. 1.0초 동안 `setAnim spawn`,
    `fx shell` 과 `fx ring`(c dawn, s 50), 끝나면 `ctx.heal(e, e.maxHp)` 로 가득 채우고 `awake = 1`.
  - **깬 알**(1): `free(e)` 일 때 `moveToward(표적, 0.5)` + `setAnim walk` 로 굴러 다가간다(60). 아래 굴러 박기를 쓴다.
- attacks: **굴러 박기** — script · cooldown 2.4 · range [0, 480] · windup 0.55 · recover 0.5.
  run: 잠든 알이면 바로 끝낸다. 잠든 동안에는 onTick 이 `e.anim` 을 `idle` 로 붙들어 둔다(공격 판단이 헛돌아도
  겉으로는 가만히 있다). 깬 알이면
  ① a = `ctx.aim(e)` 를 굳히고 전조 선(line · len 420 · width 36 · visual telegraph · delay 0.45 · duration 0 · 피해 0)을 깐다
  ② 0.45초 기다린다 ③ 0.56초 동안 틱마다 `moveToward(e, a 방향 먼 점, 6)`(속력 720, 모두 약 400) +
  `hurtPlayersIn(e, e.x, e.y, 20, 13)`. 소품에 부딪히면 거기서 멈춘다 ④ 끝.
  전조는 windup 0.55 + 선 0.45 = 1.0초다. 방향은 선을 깔 때 굳는다.
- 서열: 물려받을 닭이다. 승계는 무리에 들어온 순서를 따르므로, 후계란이 첫째 졸개 종류로 뽑힌 무리에서는 관까지 쓴다
  (체력 ×1.5 · 수식어 하나). 순서가 밀려도 깨어나는 것은 같다. 무리 하나에 알이 둘셋 든 때도 있다(전부 깨어난다).
  판단은 하나다. 대장을 잡기 전에 이 알부터 깰 것인가.
- 그 밖: 잠든 채로 깨지면 아무 일도 없다(`fx shell`). 깨어나는 1.0초는 새 대장이 서기 전(공격을 고르지 않는 때)과 겹친다.
  무리 없이 나온 후계란은 처음부터 깨어 있다.

### 20. 반숙 `bansuk`
- 이름: 「반숙」
- blurb: 「덜 깼다. 쏠 때만 고개를 내민다.」
- lore: 「껍데기 안이 편하다고 한다.」 / 「나올 때는 쏠 때뿐이다. 그때 쏘면 된다.」
- tier heavy · 역할 방패·사격
- look: body egg · size 40 · palette body henWhite · comb single · tail none · eye sleepy · beak short · pattern solid · extras crack(0.7) · gait 0.1
- 수치: hp 80 · speed 30 · radius 18 · mass 3 · touch 8 · xp 7 · cost 6
- move: chase (속도 30 — 기어 오는 포대)
- 껍데기: 열림 = `e.anim` 이 `windup` 이나 `attack` 인 동안(머리가 나온다. 이것이 전조이자 틈이다). 그 밖에는 닫힘.
  `guard(e, d)`: 닫혀 있으면 `d × 0.25`, 열려 있으면 `d`. 닫힌 껍데기에 맞을 때 `onHurt` 에서 `fx shell`(0.3초에 한 번까지, `e.data.fxT`).
  화상 · 중독은 껍데기를 지난다. 열릴 때를 못 기다리는 밤손님은 불이나 독으로 굽는다.
- attacks: **내밀고 쏘기** — script · cooldown 4.4 · warmup 2 · range [0, 480] · windup 0.6.
  run: ① pattern ring · proj eb.shard · count 10 · speed 170 · damage 8 · repeat 2 · interval 0.5 · rotate 0.314
  (두 번째 고리는 첫 고리의 틈으로 간다) ② 0.5초 뒤 두 번째 고리가 나가고, 거기서 1.0초 더 머리를 내놓고 있는다(`yield 1.5`) ③ 끝.
  틈은 한 번에 windup 0.6 + 0.5 + 1.0 = 2.1초. 6.5초마다 한 번 온다.
- 그 밖: noLeader

### 21. 민얼굴 `mineolgul`
- 이름: 「민얼굴」
- blurb: 「부리가 없다. 그런데 운다.」
- lore: 「달걀귀신의 먼 친척이다. 얼굴은 집안 내력이다.」 / 「곡을 하러 왔다가 눌러앉았다는 말도 있다.」
- tier grunt · 역할 비행·지원
- look: body ghost · size 30 · palette body henWhite · comb none · tail none · eye none · beak none · pattern solid · aura dawn(dawn) · gait 0.0
- 수치: hp 30 · speed 62 · radius 13 · mass 0.6 · touch 6 · xp 3 · cost 4
- move: keepRange (min 300, max 440)
- attacks: **곡** — crow · cooldown 8.5 · warmup 2 · windup 0.6 · charge 5.2 · radius 300 · damage 16 · buff 0.3.
- 울음: 삼경의 울음 끊기 길목에 선다. 석순과 알 더미 위를 떠서 넘으므로 구석에 몰리지 않는다.
- 그 밖: flying · resist phys 0.85 · moon 1.3

### 22. 뼈닭 `ppyeodak`
- 이름: 「뼈닭」
- blurb: 「대장이 서 있으면 다시 선다. 살은 없다.」
- lore: 「일으켜 세우는 쪽이 대장이라는 것만 안다.」 / 「크게 한 번 맞으면 일어날 틈도 없다.」
- tier grunt · 역할 추격
- look: body bone · size 32 · palette body bone, comb cinnabar · comb single · tail bone · eye hollow · beak broken · pattern bone · gait 0.7
- 수치: hp 28 · speed 84 · radius 13 · mass 0.8 · touch 9 · xp 3 · cost 3
- move: chase
- attacks: 없음
- 서열 — 다시 서기 (`e.data.down`, `e.data.risen`):
  - 무너짐: `onHurt` 뒤에 `e.hp > 0` 이고 `e.hp ≤ maxHp × 0.4` 이고 `down = 0`, `risen < 2` 이며 `leaderOf(e)` 가
    자기가 아닌 산 닭이면 → `down = 1`, 무너진 시각을 적는다. `fx dust`.
  - 무더기(2.6초): `ctx.stop` + `setAnim burrow`. `guard(e, d)`: `e.anim === 'burrow'` 면 `d × 0.2`(무더기는 잘 안 부서진다). 독은 덜 들고(저항 0.5) 불은 그대로 든다.
  - 일어남: 2.6초 뒤에도 대장이 살아 있으면 `ctx.heal(e, e.maxHp)`, `risen += 1`, `setAnim spawn`,
    `fx ring`(c dawnHot, s 30). 그 전에 대장이 쓰러졌으면(`lost`) 그 자리에서 회복 없이 일어난다(체력 40% 이하 그대로).
  - 대장인 뼈닭은 무너지지 않는다(제 손으로는 못 일으킨다). 무리 없는 뼈닭도 무너지지 않는다.
- 읽는 법: 대장을 먼저 잡거나, 체력 40% 위에서 한 방에 보내면 일어나지 못한다. 한 마리가 많아야 두 번 일어난다.
- 그 밖: resist poison 0.5 (썩을 살이 없다)

### 23. 땅닭 `ttangdak`
- 이름: 「땅닭」
- blurb: 「땅속으로 온다. 솟기 전에 흙이 들썩인다.」
- lore: 「알을 묻을 자리를 파다가 버릇이 됐다.」 / 「솟고 나면 한동안 숨을 고른다.」
- tier grunt · 역할 매복
- look: body hen · size 28 · palette body henBrown, mark inkSoft · comb droop · tail stub · eye crazed · beak long · pattern patchy · gait 0.6
- 수치: hp 32 · speed 124 · radius 13 · mass 1 · touch 8 · xp 3 · cost 3
- move: chase. onTick 에서 `e.anim` 이 `fly` 면(flying 이라 엔진이 걷는 동안 `fly` 로 둔다) `setAnim burrow` 로 바꿔 둔다.
  흙 두둑만 움직인다.
- attacks: **솟기** — slam · cooldown 4 · range [0, 70] · windup 0.6 · radius 64 · damage 13 · recover 1.6.
  windup 동안 발밑에 반지름 64 의 원이 뜬다. 솟은 뒤 1.6초는 땅 위에 서서 숨을 고른다. 잡을 틈이다.
- 그 밖: flying 으로 둔다(땅 밑으로 지나간다는 뜻으로, 소품을 돌아가지 않게 하려는 것이다). 두둑일 때도 피해는 그대로 받는다.

### 24. 알지기 `aljigi`
- 이름: 「알지기」
- blurb: 「알을 낳는다. 알에서는 또 알이 나온다.」
- lore: 「닭이 먼저인지 알이 먼저인지 묻지 않는다.」 / 「물을 틈 없이 낳는다.」
- tier heavy · 역할 부름
- look: body fat · size 44 · palette body henGrey, mark ashDark · comb rose · wattle · tail stub · eye closed · beak short · pattern laced · extras eggBelt(0.8) · gait 0.1
- 수치: hp 100 · speed 40 · radius 21 · mass 2.8 · touch 10 · xp 7 · cost 7
- move: keepRange (min 260, max 420)
- attacks: **낳기** — lay · enemy naldalgyal · hatch 2.4 · max 8 · cooldown 3.6 · warmup 1.5 · windup 0.5 · recover 0.4.
  알은 알지기 등 뒤에 놓이고 2.4초 뒤 날달걀이 된다. 엔진에서 알은 등장 중인 날달걀이라 깨기 전에는 맞지 않는다.
  낳은 날달걀은 무리가 없다(대장을 잃어도 굳지 않는다). 한 번에 하나씩, 여덟까지. 줄이려면 알지기를 잡는 수밖에 없다.
  날달걀이 깨진 자리마다 미끄러운 노른자가 남으므로, 오래 둘수록 알지기 둘레가 발 디딜 곳 없는 바닥이 된다.
- 서열: 표에서 대장으로만 나온다. 뼈닭 무리의 대장이 알지기면, 멀찍이 물러나 알을 낳는 대장을 쫓아가 잡아야 뼈가 눕는다.

## 6. 사경 — 계림

안개 낀 흰 숲이다. 닭이 양반 행세를 한다. 서열이 가장 또렷한 경이라, 한 무리 안에 명령하는 닭, 막아서는 닭,
줄 서는 닭, 차례를 기다리는 닭이 다 있다.

### 25. 학동 `hakdong`
- 이름: 「학동」
- blurb: 「대장 뒤에 줄을 선다. 배운 대로만 한다.」
- lore: 「대장이 가는 데까지만 간다.」 / 「대장이 없어지면 줄도 없어진다.」
- tier fodder · 역할 떼
- look: body chick · size 17 · palette body henWhite · comb none · tail none · eye dot · beak short · pattern solid · extras bandana(henBlack) · gait 1.0
- 수치: hp 11 · speed 100 · radius 8 · mass 0.4 · touch 6 · xp 1 · cost 1
- move: swarm (jitter 0.15)
- attacks: 없음
- 서열 — 줄 서기: 대장 L 이 자기가 아닌 산 닭이면(0.2초마다 확인) `free(e)` 일 때
  ① 표적이 150 안에 들어왔으면 프리셋대로 덤빈다(제 몸은 지킨다)
  ② 아니면 L 둘레의 제자리(L 에서 60 떨어진 점, 각도는 `e.id` 로 정한다)로 `moveToward(…, 1.2)`. 닿으면 선다.
  대장이 없으면 프리셋대로 몰려든다. 그래서 양반닭 무리의 학동은 양반닭 곁에 탄환처럼 쌓여 있다가 헛기침에 날아온다.
- 그 밖: noLeader

### 26. 양반닭 `yangbandak`
- 이름: 「양반닭」
- blurb: 「직접 하는 일이 없다. 헛기침은 한다.」
- lore: 「헛기침 한 번에 무리가 한꺼번에 달려든다.」 / 「양반닭이 쓰러지면 달려들 까닭도 없어진다.」
- tier heavy · 역할 지원
- look: body rooster · size 40 · palette body henWhite, tail henGrey · comb single · wattle · tail long · eye closed · beak long · pattern solid · extras gat(henBlack, 0.7), scarf(paperAged) · gait 0.1
- 수치: hp 70 · speed 46 · radius 16 · mass 1.8 · touch 8 · xp 7 · cost 6
- move: keepRange (min 320, max 460)
- attacks: **헛기침** — script · cooldown 6.5 · warmup 2.5 · range [0, 640] · windup 0.9.
  run: ① `flockmates(e, world, 520)` 가운데 `free(m)` 인 닭을 표적에 가까운 순으로 10마리까지 고른다.
  없으면 끝낸다. ② 고른 닭마다 그 닭에서 표적이 지금 선 자리 쪽으로 선 장판을 깐다(주인은 양반닭. line · len 380 ·
  width 26 · visual slam · delay 0.7 · duration 0 · damage 10). `fx ring`(양반닭 자리, c dawn, s 60). ③ 0.7초 기다린다.
  ④ 선이 터지는 틱에, 아직 살아 있고 기절하지 않은 닭마다 `ctx.impulse(m, 선 방향, 1800)` — 선을 따라 360 을 날아간다
  (0.2초에 230). 맞는 판정은 선 장판이 하고, 날아가는 닭은 그 그림이다. `fx dust` 를 닭마다. ⑤ 끝.
  날아간 닭은 그 자리에서 제 걸음새로 돌아간다. 선은 전부 한 점(표적이 서 있던 자리)으로 모인다. 옆으로 60만 비켜도
  다 빗나간다. 밤손님은 한 번 맞으면 0.6초 동안 다시 맞지 않으므로 열 줄이 겹쳐도 피해는 한 번이다.
  양반닭이 그 0.7초 사이에 쓰러지면 깔아 둔 선은 그대로 터지고 닭은 날아가지 않는다(드문 일이라 그대로 둔다).
- 서열: 표에서 대장으로만 나온다. 무리 뒤에 서 있고, 앞에는 호위가 막아선다. 사경의 싸움은 양반닭까지 가는 길이다.

### 27. 서자 `seoja`
- 이름: 「서자」
- blurb: 「대장을 대장이라 부르지 못한다. 아직은.」
- lore: 「무리 뒤쪽에서 조용히 걷는다.」 / 「차례가 오면 걸음부터 달라진다.」
- tier grunt · 역할 사격
- look: body rooster · size 32 · palette body henGrey, tail henBlack · comb single · tail sickle · eye dot · beak short · pattern solid · extras scarf(ash) · gait 0.5
- 수치: hp 34 · speed 70 · radius 14 · mass 1 · touch 8 · xp 3 · cost 4 (숨은 위험 값으로 1 더)
- move: keepRange (min 200, max 320). `e.leader` 가 참이면 onTick 에서 `free(e)` 일 때 `moveToward(표적, 1.35)` 로 바꾼다(70 → 95).
- attacks: **한풀이** — script · cooldown 3.4 · warmup 1.5 · range [0, 480] · windup 0.6 · recover 0.4.
  run: 대장이 아니면 — pattern aimed · proj eb.feather · count 1 · speed 300 · damage 7. 마지못해 한 발이다.
  대장이면 — pattern aimed · proj eb.feather · count 5 · spread 0.7 · speed 320 · damage 9 · repeat 3 · interval 0.28 · rotate 0.12.
  부채 셋이 조금씩 돌며 훑는다. 다 쏠 때까지 0.56초 서 있는다.
- 서열: 물려받는 순간 엔진이 체력 ×1.5 와 수식어를 주고, 서자는 걸음과 탄막을 바꾼다. 뒤에 서 있는 약한 닭이라
  대장보다 먼저 잡기 쉽다. 잡아 두느냐 마느냐가 판단이다.

### 28. 호위 `howi`
- 이름: 「호위」
- blurb: 「대장 앞을 막아선다. 비키라고 해도 안 비킨다.」
- lore: 「방패는 솥뚜껑이다. 계림에도 솥은 있다.」 / 「막을 대장이 없으면 제 발로 걸어온다.」
- tier heavy · 역할 방패
- look: body tall · size 44 · palette body henGrey, wing ashDark · comb spike · tail stub · eye angry · beak hook · pattern solid · extras armor(ash), helmet(ashDark), lidShield(henBlack, 0.8) · gait 0.3
- 수치: hp 120 · speed 62 · radius 18 · mass 3.2 · touch 12 · xp 7 · cost 7
- move: chase (아래 서열 규칙이 덮어쓴다)
- attacks: **밀쳐내기** — slam · cooldown 4 · range [0, 80] · windup 0.55 · radius 70 · damage 12 · recover 0.5.
- 서열 — 막아서기: 대장 L 이 자기가 아닌 산 닭이면 `free(e)` 일 때 G = L 의 자리에서 표적 쪽으로 70 나간 점으로
  `moveToward(G, 1.3)`. G 에서 12 안이면 선다. 탄은 처음 닿는 닭에서 멈추므로 대장을 겨눈 탄을 호위가 받는다.
  꿰뚫는 연장(활, 말뚝)과 돌아 들어가는 걸음이 답이다. 대장이 없으면(`none`) `moveToward(표적, 1.25)` 로 직접 온다.
- 그 밖: resist phys 0.75

### 29. 긴꼬리 `ginkkori`
- 이름: 「긴꼬리」
- blurb: 「깃을 쏜다. 깃은 한 번 멈췄다가 온다.」
- lore: 「꼬리가 석 자가 넘는다. 밟으면 화낸다.」 / 「쏘는 깃은 꼬리에서 뽑지 않는다. 아끼는 것이다.」
- tier grunt · 역할 사격
- look: body rooster · size 36 · palette body henWhite, tail henWhite, mark henGrey · comb single · wattle · tail long · eye dot · beak long · pattern laced · gait 0.6
- 수치: hp 28 · speed 68 · radius 13 · mass 1 · touch 6 · xp 3 · cost 3
- move: keepRange (min 300, max 440)
- attacks: **살깃** — shoot · cooldown 3.4 · warmup 1.2 · range [220, 480] · windup 0.6 · recover 0.4 ·
  pattern aimed · proj eb.quill · count 3 · spread 0.5 · speed 320 · damage 9 · life 2.2.
  깃 셋이 60쯤 나가 멈추고, 0.4초 떠 있다가 560 으로 곧게 온다. 떠 있는 동안 비켜서면 된다. 안개 속에서 흰 깃이 멈춰 있는 것이 보인다.

### 30. 오골계 `ogolgye`
- 이름: 「오골계」
- blurb: 「뼈까지 검다. 어두운 데 서 있으면 안 보인다.」
- lore: 「가까이 갈 때까지 꼼짝도 않는다.」 / 「볏과 눈만 붉다. 그걸 보고 피하면 된다.」
- tier grunt · 역할 매복
- look: body rooster · size 32 · palette body henBlack, shade black, comb cinnabar, eye vermilion · comb rose · wattle · tail sickle · eye glow · beak hook · pattern solid · extras wingBlade(ash) · aura shadow(inkSoft) · gait 0.8
- 수치: hp 30 · speed 96 · radius 13 · mass 0.9 · touch 8 · xp 3 · cost 3
- move: ambush (wake 220). 엔진이 깨우는 때 — 밤손님이 220 안에 들어온다 · 맞는다. 깬 뒤에는 엔진이 속도 ×1.25(120)로
  끝까지 쫓게 한다. 여기에 onTick 이 둘을 더한다: 등장한 지 10초가 지났거나 `flockWatch` 가 `lost` 를 냈으면
  `e.data.awake = 1` 로 적고, 그 뒤 `free(e)` 일 때 `moveToward(표적, 1.25)`. 숨은 닭을 찾아다니게 두지 않는다.
- attacks: **베기** — charge · cooldown 2.8 · range [90, 220] · windup 0.5 · speed 640 · dist 250 · damage 14 · recover 0.5.
  220 안에 들어서는 순간 깨면서 곧바로 벤다(가만히 선 채로 전조에 들어간다). 어두운 데서 깨는 닭이라 전조는 0.5초를 지킨다.
  0.4초는 안개 낀 사경에서 화면 가장자리의 닭을 보고 피하기에 모자라다. 선이 뜨고, 볏과 눈이 붉다.
- 그 밖: resist shadow 0.5 · moon 1.3

### 31. 백봉 `baekbong`
- 이름: 「백봉」
- blurb: 「털이 날린다. 일부러 날리는 것이다.」
- lore: 「솜털이 눈처럼 내려앉는다.」 / 「그 안에서는 걸음이 굼떠진다. 보기에만 곱다.」
- tier grunt · 역할 장판
- look: body fat · size 34 · palette body white, comb cinnabar · comb rose · tail fan · eye sleepy · beak short · pattern solid · aura glow(white) · gait 0.2
- 수치: hp 40 · speed 54 · radius 15 · mass 1.2 · touch 6 · xp 3 · cost 4 (장판 값으로 1 더)
- move: keepRange (min 240, max 380)
- attacks: **솜털** — zone · at target · cooldown 5.5 · warmup 1.5 · range [0, 480] · windup 0.6 · recover 0.4 ·
  zone: circle 120 · visual frost · color white · delay 0.8 · duration 6 · tick 0.5 · damage 2 · slow 0.35.
  피해는 거의 없다. 그 안에서 살깃과 헛기침을 맞게 되는 것이 문제다.

### 32. 홰치기 `hwaechigi`
- 이름: 「홰치기」
- blurb: 「홰를 치고 나서 운다. 순서는 꼭 지킨다.」
- lore: 「계림의 흰 닭이 울던 가지를 탐낸다.」 / 「자리가 나지 않아 옆 가지에서 운다.」
- tier grunt · 역할 비행·지원
- look: body rooster · size 34 · palette body white, tail white · comb crown · wattle · tail long · eye closed · beak long · pattern solid · aura dawn(dawn) · gait 0.5
- 수치: hp 32 · speed 90 · radius 13 · mass 0.8 · touch 6 · xp 3 · cost 4
- move: keepRange (min 340, max 480, strafe)
- attacks: **홰치고 울기** — crow · cooldown 7 · warmup 2 · windup 0.8 · charge 4.2 · radius 320 · damage 18 · buff 0.4.
  windup 0.8초가 홰치는 시간이다. 날개를 크게 세 번 친다.
- 울음: 사경의 울음 끊기 길목에 선다. 날아서 자작나무를 넘고, 4.2초면 다 찬다. 호위가 앞을 막고 있을 때가 가장 고약하다.
- 그 밖: flying

## 7. 오경 — 부상

해 뜨는 나무의 뿌리다. 불이 흔하고 울음이 흔하다. 한 닭이 메기면 여럿이 받는다. 서열 쪽은 마지막 비틀기다 —
대장을 잡으면 터지러 오는 닭이 있다.

### 33. 불티 `bulti`
- 이름: 「불티」
- blurb: 「해에서 떨어진 부스러기다. 아직 뜨겁다.」
- lore: 「쓰러진 자리에 불씨가 잠깐 남는다.」 / 「밟지 않으면 그만이다.」
- tier fodder · 역할 떼
- look: body chick · size 15 · palette body henRust, mark henBlack · comb flame · tail none · eye dot · beak short · pattern charred · aura flame(persimmon) · gait 1.0
- 수치: hp 10 · speed 110 · radius 8 · mass 0.4 · touch 6 · xp 1 · cost 1
- move: swarm (jitter 0.8)
- attacks: 없음
- onDeath: 불씨 — circle 26 · visual fire · delay 0.45 · duration 1.6 · tick 0.4 · damage 3 · status 화상(초당 2, 2초).
- 그 밖: noLeader · resist fire 0.5 · frost 1.4

### 34. 선소리 `seonsori`
- 이름: 「선소리」
- blurb: 「먼저 메긴다. 받을 닭은 얼마든지 있다.」
- lore: 「부상에서는 울음도 메기고 받는다.」 / 「메기는 닭을 먼저 잡으면 받을 소리도 없다.」
- tier grunt · 역할 지원
- look: body rooster · size 38 · palette body henCream, tail persimmon, eye dawn · comb crown · wattle · tail flame · eye glow · beak long · pattern solid · extras sack(0.6) · aura dawn(dawn) · gait 0.6
- 수치: hp 44 · speed 76 · radius 15 · mass 1.2 · touch 8 · xp 3 · cost 5 (대장 + 울음 값)
- move: keepRange (min 300, max 440, strafe)
- attacks: **메기기** — crow · cooldown 6.5 · warmup 1.8 · windup 0.5 · charge 3.6 · radius 340 · damage 18 · buff 0.4.
- 서열·울음: 표에서 대장으로만 나온다(오경의 울음 끊기 길목에도 선다). 울음이 가장 빨리 차는 닭이 대장 표식을 달고 있으니
  두 규칙이 한 표적에 겹친다. 잡으면 울음이 끊기고, 무리가 굳고, 뒷소리가 입을 다문다.

### 35. 뒷소리 `dwitsori`
- 이름: 「뒷소리」
- blurb: 「제 울음은 없다. 남이 울면 받아 운다.」
- lore: 「메기는 닭이 없으면 입을 다문다.」 / 「혼자 우는 법은 배운 적이 없다.」
- tier fodder · 역할 지원(장판)
- look: body hen · size 26 · palette body henCream · comb single · wattle · tail stub · eye closed · beak short · pattern solid · extras sack(0.3) · gait 0.6
- 수치: hp 16 · speed 80 · radius 12 · mass 0.8 · touch 7 · xp 1 · cost 2 (받아 우는 값으로 1 더)
- move: chase
- attacks: 없음 (아래는 onTick 이 한다)
- 울음·서열 — 받아 울기 (`e.data.cd`): 0.15초마다 `world.zones` 를 본다. 조건이 다 맞으면 받아 운다.
  - 닭의 장판이고(team 1) visual 이 `dawn` 이고 color 가 `dawnHot` 이 아니다(= 진짜 울음. 아래 약속 참고)
  - 막 퍼진 것이다(`age − delay` 가 0 이상 0.3 미만)
  - 그 중심이 460 안이다
  - 제 무리에 산 대장이 있다(`leaderOf(e)` 가 null 이 아니다. 무리 없는 뒷소리는 이 조건을 건너뛴다)
  - `cd ≤ 0` 이고 기절·빙결이 아니다
  받아 울기: `ctx.stop` + `setAnim crow`, 0~0.25초(`ctx.rng`) 어긋나게 제자리에 장판 — circle 170 · visual dawn ·
  color dawnHot · delay 0.7 · duration 0 · damage 10. `cd = 3.5`. 전조 0.7초 동안 원이 차오른다.
- 약속: 닭 쪽 콘텐츠가 까는 "울음 아닌 새벽빛"(뒷소리의 받아 울기, 수식어 한 맺힌)은 color 를 `dawnHot` 으로 둔다.
  그래야 받아 운 소리를 또 받아 울지 않는다. 엔진의 거짓 새벽 고리와 파루의 서른세 번째 북은 `dawnHot` 이 아니라서 받는다.
- 읽는 법: 선소리 하나가 다 울면 둘레의 뒷소리가 물결처럼 터진다. 울음을 끊으면 하나도 안 터진다. 대장을 잡아도 안 터진다.

### 36. 덜된용 `deoldoenyong`
- 이름: 「덜된용」
- blurb: 「여의주 대신 모이를 물었다. 불은 뿜는다.」
- lore: 「계룡이 되려다 만 것이다.」 / 「왜 못 됐느냐고 물으면 불부터 뿜는다.」
- tier heavy · 역할 장판
- look: body serpent · size 48 · palette body henRust, mark henBlack · comb spike · wattle · tail long · eye angry · beak hook · pattern barred · extras horn(0.5) · gait 0.5
- 수치: hp 115 · speed 58 · radius 20 · mass 2.8 · touch 12 · xp 7 · cost 8
- move: zigzag (period 1.6, width 70)
- attacks: **불 뿜기** — zone · at self · cooldown 5 · warmup 2 · range [0, 320] · windup 0.5 · recover 2.2 ·
  zone: cone r 300 · arc 0.9 · visual fire · delay 0.8 · duration 1.4 · tick 0.35 · damage 6 · status 화상(초당 3, 3초) · follow.
  각도는 엔진이 전조를 시작할 때 겨눈 쪽으로 굳힌다. recover 2.2초 동안 덜된용은 서서 뿜는다(장판의 전조 0.8 + 불 1.4).
  방향은 처음 잡은 대로다. 옆이나 뒤로 돌아가면 2초 넘게 등을 내준다.
- 그 밖: resist fire 0.4 · frost 1.3

### 37. 횃불닭 `hwaetbuldak`
- 이름: 「횃불닭」
- blurb: 「달린 자리에 불길이 남는다. 꼬리 탓이다.」
- lore: 「꼬리에 붙은 불을 끄려고 달린다는 말이 있다.」 / 「달릴수록 더 탄다.」
- tier grunt · 역할 돌진
- look: body rooster · size 36 · palette body henBlack, tail persimmon, mark inkSoft · comb flame · tail flame · eye angry · beak hook · pattern charred · extras spurs(0.5) · aura flame(vermilion) · gait 0.9
- 수치: hp 40 · speed 82 · radius 14 · mass 1.3 · touch 10 · xp 3 · cost 4
- move: chase
- attacks: **불길 달리기** — charge · cooldown 4.4 · warmup 1.5 · range [160, 460] · windup 0.65 · speed 560 · dist 420 · damage 13 · recover 0.6.
- onTick — 불길: `e.anim` 이 `attack` 이고 속력이 300 을 넘는 동안, 마지막으로 불을 놓은 자리에서 40 넘게 움직일 때마다
  그 자리에 장판 — circle 30 · visual fire · delay 0.45 · duration 2.5 · tick 0.5 · damage 4 · status 화상(초당 2, 2초).
  돌진 한 번에 열 개쯤, 길이 420 의 불길이 2.5초 남는다. 싸움터가 불길로 잘린다.
- 그 밖: resist fire 0.5

### 38. 샛별 `saetbyeol`
- 이름: 「샛별」
- blurb: 「해보다 먼저 뜬다. 날면서 별똥을 떨군다.」
- lore: 「새벽이 온다는 소식을 맨 먼저 들고 온다.」 / 「반가운 소식은 아니다.」
- tier grunt · 역할 비행·투척
- look: body hen · size 24 · palette body henWhite, eye dawn · comb spike · tail fan · eye glow · beak short · pattern solid · extras halo(dawn, 0.5) · aura glow(dawn) · gait 0.9
- 수치: hp 26 · speed 100 · radius 12 · mass 0.6 · touch 6 · xp 3 · cost 3
- move: orbit (radius 260)
- attacks: **별똥** — script · cooldown 3.6 · warmup 1.5 · range [0, 420] · windup 0.5 · recover 0.3.
  run: 떨어질 자리 T = 표적이 선 자리 + 표적 속도 × 0.4초. T 에 전조 원(circle 60 · visual telegraph · delay 0.85 ·
  duration 0 · 피해 0)을 깔고 `ctx.shoot` 으로 eb.oil 한 알(tx, ty = T · damage 10). 떨어지면 불 장판이 3.5초 남는다.
- 그 밖: flying

### 39. 해무리 `haemuri`
- 이름: 「해무리」
- blurb: 「둘레에 불티가 돈다. 비 올 징조는 아니다.」
- lore: 「불티는 닿으면 꺼지고, 조금 있으면 다시 돈다.」 / 「그 틈에 파고드는 밤손님도 있다.」
- tier heavy · 역할 방패·장판
- look: body fat · size 46 · palette body henCream, mark ochre · comb rose · wattle · tail fan · eye closed · beak short · pattern laced · extras halo(dawn, 0.9) · aura dawn(dawn) · gait 0.1
- 수치: hp 120 · speed 48 · radius 22 · mass 3 · touch 12 · xp 7 · cost 8
- move: chase
- onTick — 해무리 (`e.data.haloT`): 등장이 끝나고 0.8초 뒤 처음, 그 뒤로 6초마다 불티 넷을 다시 돌린다.
  돌리기 0.5초 전에 `fx ring`(c dawn, s 84). `ctx.shoot` × 4 — proj eb.halo · speed 0 · damage 8 · life 6 ·
  args [시작 각도] (시작 각도는 π/2 간격, 매번 π/4 씩 어긋나게). 닿아서 꺼진 불티의 자리는 다음 차례까지 빈다.
- attacks: **불티 놓기** — shoot · cooldown 6.5 · warmup 3 · range [0, 480] · windup 0.7 · recover 0.5 ·
  pattern ring · proj eb.ember · count 8 · speed 130 · damage 7. 느린 불티 여덟이 고리로 퍼진다. 멀리서 맴도는 밤손님 몫이다.
- 그 밖: resist fire 0.5

### 40. 순장닭 `sunjangdak`
- 이름: 「순장닭」
- blurb: 「대장이 가면 따라간다. 혼자 가지는 않는다.」
- lore: 「평소에는 멀찍이 둘러서 있기만 한다.」 / 「대장이 쓰러지면 등에 진 것에 불을 붙인다.」
- tier grunt · 역할 자폭
- look: body hen · size 28 · palette body henWhite · comb single · tail stub · eye closed · beak short · pattern solid · extras bomb(cinnabar, 0.8), bandana(white) · gait 0.5
- 수치: hp 24 · speed 88 · radius 12 · mass 0.9 · touch 0 · xp 3 · cost 3
- move: orbit (radius 320) — 평소에는 멀찍이 둘러선다. 닿아도 다치지 않는다(touch 0).
- attacks: **터지기** — burst · range [0, 64] · windup 0.35 · fuse 0.6 · radius 92 · damage 20 · status 화상(초당 4, 3초) · cooldown 1.
  평소에는 밤손님이 제 발로 64 안에 들어갈 때만 터진다.
- 서열 — 따라가기: 대장이 쓰러지면 기절 0.8초를 받고(굳는 시간이 전조), 풀리는 틱에 `flockWatch` 가 `lost` 를 낸다.
  그때 `fx ring`(c vermilion, s 30), 그 뒤 5초 동안 `free(e)` 일 때 `moveToward(표적, 2.0)` 로 달려든다(176).
  달리는 동안 0.2초마다 `fx ember`. 새 대장이 서기 전 0.8초는 공격을 고르지 못하므로, 터지기는 대장이 쓰러진 지
  1.6초 뒤부터 나간다(거기에 windup 0.35 + fuse 0.6). 5초 안에 닿지 못하면 다시 둘러선다. 새 대장이 서도 달리던 닭은
  멈추지 않는다. 무리 없이 나온 순장닭은 처음부터 달려든다.
- 읽는 법: 순장닭이 둘러선 무리의 대장을 잡으면 사방에서 터지러 온다. 먼저 솎아 내거나, 멀리서 대장을 잡고 빠져나갈 길을
  봐 둔다. 대장을 잡고 2.5초쯤은 아무것도 터지지 않으니, 그 사이에 굳은 순장닭을 쏘는 것도 수다.
- 그 밖: noLeader · resist fire 0.6

## 8. 정예 (사냥 길목의 표적)

경마다 둘. 전부 tier elite · 낟알 40. 감독이 무리의 대장으로 세우고 수식어 둘을 붙이며, 졸개 무리를 딸려 보낸다.
정예는 저마다 "글로 읽는 공격"을 하나씩 가진다. 바닥에 그려지는 꼴을 읽으면 피할 자리가 정해지는 공격이다.
정예의 울음은 체력이 커서 쏘아 끊기 어렵다(게이지는 피해 ÷ 최대 체력 × 1.5 만큼 깎인다). 고리 밖으로 나가는 것이 기본이고,
세게 몰아쳐 끊는 것은 잘 풀린 밤의 몫이다.

### 정1. 이장 `ijang` — 초경
- 이름: 「이장」
- blurb: 「마을 일은 전부 이 닭을 거친다. 새벽도 그렇다.」
- lore: 「아침마다 방송을 한다. 듣는 쪽 사정은 묻지 않는다.」 / 「방송이 끝나면 날이 밝아 있다.」
- 한 생각: 병아리를 모으고, 떠들고, 운다. 초경에서 배운 것을 한 닭에게서 다 본다.
- look: body rooster · size 56 · palette body henRust, tail henBlack, mark henBlack · comb crown · wattle · tail sickle · eye angry · beak long · pattern laced · extras sack(0.7), scarf(paperAged) · aura dawn(dawn) · gait 0.4
- 수치: hp 420 · speed 64 · radius 24 · mass 4 · touch 12 · xp 40
- move: keepRange (min 220, max 360, strafe)
- attacks:
  1. **아침 방송** — crow · cooldown 14 · warmup 6 · range [0, 620] · windup 0.7 · charge 5.0 · radius 380 · damage 15 · buff 0.4. (조율: 20 → 15. 저울 fights 의 초심 손이 빈 굴로 이장 사냥을 1/5 만 이겼고, 받은 피해의 71% 가 이 울음이었다)
  2. **소집** — summon · enemy byeongari · count 5 · max 10 · cooldown 10 · warmup 2 · windup 0.6 · recover 0.4.
  3. **확성**(글로 읽는 공격) — script · cooldown 6.5 · warmup 1 · range [0, 560] · windup 0.6 · weight 2.
     ① pattern aimed · eb.pellet · count 7 · spread 0.9 · speed 190 · damage 7 → `yield 0.55`
     ② pattern aimed · eb.pellet · count 9 · spread 1.15 · speed 210 · damage 7 → `yield 0.55`
        (①의 탄 사이로 ②의 탄이 간다. 첫 부채의 틈에 서 있으면 둘째 부채에 맞는다)
     ③ pattern fan · eb.seed · count 5 · spread 1.3 · speed 200 · damage 7 · angle = `ctx.aim(e)` · args [0.9]
        같은 틱에 pattern fan · eb.seed · count 5 · spread 1.3 · speed 200 · damage 7 · angle = aim + 0.13 · args [−0.9]
        (두 부채가 서로 반대로 휘어 가위처럼 엇갈린다. 곧게 오는 탄이 하나도 없으니 탄을 보고 걷는다)
     ④ `yield 0.7`. 모두 2.4초. 소리가 세 번 커진다고 읽으면 된다 — 좁게, 넓게, 엇갈려서.
- 그 밖: 병아리는 이장의 무리에 든다. 이장이 쓰러지면 한꺼번에 흩어진다.

### 정2. 외발이 `oebari` — 초경
- 이름: 「외발이」
- blurb: 「다리 하나를 싸움판에 두고 왔다. 하나로 충분하다.」
- lore: 「판돈을 가장 많이 벌어 준 닭이다.」 / 「주인은 다리 값도 쳐 주지 않았다.」
- 한 생각: 쉬지 않고 뛴다. 내려앉는 자리만 보면 된다.
- look: body tall · size 58 · palette body henBlack, wing henRust, mark henRust · comb spike · tail sickle · eye angry · beak hook · pattern patchy · extras spurs(1.0), bandana(vermilion) · gait 1.0
- 수치: hp 400 · speed 90 · radius 22 · mass 3 · touch 13 · xp 40
- move: hop (interval 0.7, dist 120)
- attacks:
  1. **날아차기** — leap · cooldown 3.4 · range [140, 380] · windup 0.5 · airtime 0.6 · radius 70 · damage 14 · maxDist 360 · recover 0.35.
  2. **깃 날리기** — shoot · cooldown 4 · range [180, 520] · windup 0.5 · recover 0.3 ·
     pattern aimed · eb.feather · count 5 · spread 0.8 · speed 300 · damage 8.
  3. **삼단뛰기**(글로 읽는 공격) — script · cooldown 10 · warmup 5 · range [0, 560] · windup 0.7 · recover 1.0.
     k = 0, 1, 2 에 대해 차례로:
     ① T = 표적이 지금 선 자리(외발이에게서 340 넘으면 340 에서 자른다)
     ② T 에 장판 — circle r [64, 76, 112] · visual slam · delay [0.55, 0.5, 0.8] · duration 0 · damage [12, 12, 18]
     ③ `setAnim fly`, 그 delay 동안 틱마다 `moveToward(e, T, 거리 ÷ delay ÷ def.speed)` 로 T 까지 간다(`yield 0`).
        T 에서 8 안에 들면 `ctx.stop`(수식어로 빨라진 외발이는 조금 일찍 닿아 기다린다)
     ④ 내려앉는 틱에 `fx dust`(s 1.2) + `fx shake`(s 0.3). 장판이 같은 틱에 터진다
     ⑤ k = 2 면 pattern ring · eb.feather · count 12 · speed 220 · damage 8
     ⑥ `yield` [0.15, 0.15, 0] 뒤 다음 뛰기.
     둘은 작고 빠르고, 셋째는 크고 늦다. 셋째 원이 뜨면 0.8초 안에 112 밖으로 나가야 하고, 나간 뒤 깃 고리 틈에 선다.
     셋째 뒤 recover 1.0초가 가장 긴 틈이다.
- 그 밖: flying(한 발로 소품을 뛰어넘는다. 스크립트의 뛰기가 소품에 걸리지 않게 하려는 것이기도 하다).

### 정3. 주방장 `jubangjang` — 이경
- 이름: 「주방장」
- blurb: 「칼질이 빠르다. 도마가 누구인지는 곧 안다.」
- lore: 「골목의 솥은 전부 이 닭이 불을 넣었다.」 / 「동족을 튀긴다는 말에는 대꾸하지 않는다.」
- 한 생각: 바닥을 도마 삼아 썬다. 칼금 사이에 서면 산다.
- look: body fat · size 60 · palette body henWhite · comb droop · wattle · tail stub · eye angry · beak hook · pattern solid · extras bandana(paperLit), wingBlade(ash, 0.9), scarf(paperAged) · gait 0.2
- 수치: hp 520 · speed 56 · radius 26 · mass 5 · touch 13 · xp 40
- move: chase
- attacks:
  1. **꼬치 꿰기** — shoot · cooldown 3.6 · range [200, 520] · windup 0.7 · recover 0.3 ·
     pattern aimed · eb.skewer · count 3 · spread 0.24 · speed 340 · damage 9 · repeat 2 · interval 0.35.
     (조율 2차: windup 0.5 → 0.7, speed 400 → 340. 초심 손이 빈 굴로 주방장 사냥을 여덟에 하나 이겼고, 꼬치를 보고 피할 틈이 없었다.
     바꾼 뒤 여덟에 넷. 사람 손은 전에도 여덟을 다 이겼다)
  2. **기름 끼얹기** — script · cooldown 6 · warmup 2 · range [120, 480] · windup 0.6 · recover 0.4.
     떨어질 자리 셋: A = 표적이 선 자리 · B = A + 표적 속도 × 0.6초(A 에서 140 넘지 않게) · C = A 에서 110 떨어진 아무 쪽(`ctx.rng`).
     자리마다 전조 원(circle 56 · visual telegraph · delay 0.85 · duration 0 · 피해 0)을 깔고 `ctx.shoot` 으로 eb.oil 을
     하나씩 던진다(tx, ty = 그 자리 · damage 8). 0.2초 간격으로 A, B, C. 불 장판 셋이 3.5초 남는다.
  3. **도마질**(글로 읽는 공격) — script · cooldown 8 · warmup 3 · range [0, 520] · windup 0.8 · recover 0.9.
     a = `ctx.aim(e)`, u = (cos a, sin a), n = (−sin a, cos a), C = 표적이 선 자리. 전부 이때 굳힌다.
     ① 칼금 다섯(i = 0..4): 선 장판 — 시작점 C + u × (−168 + 84 i) − n × 180 · angle a + π/2 · len 360 · width 30 ·
        visual slam · delay 0.6 + 0.16 i · duration 0 · damage 10(조율 2차: 12 → 10). 다섯 줄을 한꺼번에 깔고, 터지는 것은 주방장 쪽부터 차례로다.
     ② 다섯째가 터지는 틱(1.24초)에 칼금 넷(j = 0..3)을 깐다: 시작점 C + u × (−126 + 84 j) − n × 180 · 그 밖은 같다 ·
        delay 0.5 + 0.16 j. 첫 다섯 줄의 사이사이를 썬다. `yield` 는 1.24 → 0.98, 모두 2.2초.
     칼금 사이 빈 띠는 너비 54 다. 첫 판에서 띠에 서 있었다면 둘째 판에서는 그 자리가 칼금이다. 반 칸(42) 옮기면 된다.
     주방장은 도마질 동안 서 있는다.

### 정4. 전기구이 `jeongigui` — 이경
- 이름: 「전기구이」
- blurb: 「돈다. 다 익어도 돈다.」
- lore: 「골목 어귀 트럭에서 내려온 뒤로 멈춘 적이 없다.」 / 「기름이 떨어지는 쪽이 앞이다.」
- 한 생각: 돌면서 불씨를 뿌린다. 도는 쪽으로 같이 돌면 된다.
- look: body roast · size 56 · palette body batter, mark glaze · comb none · tail none · eye none · beak none · pattern glaze · extras skewer(1.0) · aura flame(persimmon) · gait 0.5
- 수치: hp 460 · speed 70 · radius 24 · mass 4 · touch 13 · xp 40
- move: orbit (radius 240)
- attacks:
  1. **돌려 굽기**(글로 읽는 공격) — script · cooldown 7.5 · warmup 2 · range [0, 520] · windup 0.7 · recover 0.8.
     ① `e.data.dir` 를 뒤집는다(처음은 +1) ② pattern spiral · eb.ember · count 3 · repeat 18 · interval 0.14 ·
     rotate 0.24 × dir · speed 165 · damage 7 · range 460 ③ `yield 2.6`, 그동안 틱마다 `ctx.stop`.
     팔 셋(120° 간격)이 2.4초 동안 4.1 rad 를 돈다. 팔은 밤손님보다 빨리 돌아서 따라잡힌다. 도는 쪽으로 같이 걸으면
     팔을 한 번만 넘으면 되고, 거슬러 가면 세 번 넘어야 한다. 팔 안의 탄 사이는 240 거리에서 50쯤 벌어져 있다(멀수록 넓다).
     쓸 때마다 도는 쪽이 바뀐다. windup 동안 꼬치가 도는 쪽으로 먼저 돈다(`e.facing` 을 dir 로 맞춘다).
  2. **굴러 박기** — charge · cooldown 5 · range [160, 460] · windup 0.6 · speed 560 · dist 420 · damage 15 · recover 0.7.
  3. **기름 흘리기** — zone · at target · cooldown 6 · warmup 3 · range [0, 480] · windup 0.5 · recover 0.3 ·
     zone: circle 100 · visual web · color glaze · delay 0.8 · duration 5 · damage 0 · slow 0.45.
     불이 아니라 미끄러운 기름이다. 밟으면 발이 느려지고, 그 사이에 굴러 박기가 온다. 이경의 바닥은 끈적하고(양념) 미끄럽다(기름).
     불바닥은 오경의 것으로 아껴 둔다.
- 그 밖: immune stun(머리가 없다) · resist fire 0.5

### 정5. 감별사 `gambyeolsa` — 삼경
- 이름: 「감별사」
- blurb: 「병아리를 좌우로 가른다. 기준은 말해 주지 않는다.」
- lore: 「하루에 만 마리를 가렸다고 한다.」 / 「밤손님도 가른다. 왼쪽 아니면 오른쪽이다.」
- 한 생각: 싸움터를 반으로 가른다. 먼저 치는 쪽을 읽고 건너간다.
- look: body tall · size 58 · palette body henWhite · comb single · tail stub · eye hollow · beak short · pattern solid · extras mask(paperLit), scarf(white) · gait 0.5
- 수치: hp 440 · speed 60 · radius 22 · mass 4 · touch 12 · xp 40
- move: keepRange (min 260, max 400)
- attacks:
  1. **감별**(글로 읽는 공격) — script · cooldown 8 · warmup 3 · range [0, 600] · windup 0.8 · recover 0.8.
     a = `ctx.aim(e)`, u = (cos a, sin a), n = (−sin a, cos a), s = +1 이나 −1(`ctx.rng`). E = 감별사 자리.
     같은 틱에 장판 둘을 깐다.
     - 먼저 치는 반쪽: rect w 640 × h 300 · angle a · 중심 E + u × 200 + n × s × 150 · visual slam · delay 0.9 · duration 0 · damage 16
     - 나중 치는 반쪽: 같은 꼴 · 중심 E + u × 200 − n × s × 150 · delay 1.6
     `yield 1.6`. 감별사에서 표적 쪽으로 뻗은 금 하나를 사이에 두고 양쪽 반이 0.7초 차이로 터진다. 전조가 차오르는 빠르기가
     달라서 어느 쪽이 먼저인지 보인다. 늦는 쪽에 섰다가 먼저 쪽이 터지면 금을 넘는다. 금에서 130 안에 있으면 걸어서 넘는다.
     금에서 옆으로 300 넘게 벗어나 있거나 감별사 등 뒤(120 너머)에 있으면 어느 쪽에도 들지 않는다.
  2. **소집** — summon · enemy byeongari · count 6 · max 12 · cooldown 11 · warmup 1.5 · windup 0.6 · recover 0.4.
  3. **껍데기 벽** — shoot · cooldown 4.5 · range [160, 520] · windup 0.55 · recover 0.3 ·
     pattern wall · eb.shard · count 11 · gap 3 · speed 170 · damage 8 · repeat 3 · interval 0.7.
     벽 셋이 차례로 온다. 틈 자리는 벽마다 다르다.

### 정6. 쌍란 `ssangnan` — 삼경
- 이름: 「쌍란」
- blurb: 「노른자가 둘이다. 생각도 둘이라 손발이 안 맞는다.」
- lore: 「한 껍데기에서 둘이 깨려다 말았다.」 / 「금이 가면 덜 깬 것들이 따로 굴러 나온다.」
- 한 생각: 머리 둘이 박자를 달리해 쏜다. 반쯤 잡으면 갈라진다.
- look: body egg · size 60 · palette body henCream, mark henBrown · comb twin · tail none · eye crazed · beak short · pattern speckled · extras secondHead(0.8), crack(0.5) · gait 0.3
- 수치: hp 500 · speed 54 · radius 26 · mass 5 · touch 12 · xp 40
- move: chase
- attacks:
  1. **엇박**(글로 읽는 공격) — script · cooldown 6 · warmup 1.5 · range [0, 560] · windup 0.6 · recover 0.6.
     머리 하나: pattern aimed · eb.pellet · count 3 · spread 0.3 · speed 230 · damage 7 · repeat 5 · interval 0.4
     (0, 0.4, 0.8, 1.2, 1.6초에 세 발씩. 겨눔은 쏠 때마다 다시 잡는다).
     머리 둘: 0.2, 1.0, 1.8초에 `ctx.shoot` 으로 eb.wisp 한 알 — angle = aim + [+1.2, −1.2, +1.2] · speed 120 · damage 8 · life 4.5.
     `yield` 로 시간을 맞춘다(0.2 → 0.8 → 0.8 → 0.2). 빠른 세 발은 옆으로 걸으면 빗나가고, 느린 혼불은 옆에서 돌아 들어온다.
     혼불은 4.5초 뒤 꺼지고 소품에 막힌다. 석순을 사이에 두면 된다.
  2. **굴러 박기** — charge · cooldown 6 · range [160, 440] · windup 0.65 · speed 500 · dist 380 · damage 14 · recover 0.6.
- onHurt — 갈라짐(한 번, `e.data.split`): `e.hp > 0` 이고 `e.hp ≤ maxHp × 0.5` 가 처음 되는 때, 진행 방향에 수직으로 ±60 자리에
  `ctx.spawn('bansuk', …, { flockId: e.flockId, hpMul: 0.6 })` 둘. `fx shell`(n 10) + `fx ring`(c dawn, s 80).
  반숙은 등장 0.6초 뒤부터 움직인다. 쌍란은 그대로 싸운다(look 은 바꾸지 못한다. crack 이 처음부터 그려져 있다).
- 그 밖: 반숙은 쌍란의 무리에 든다(대장이 될 수 없는 닭이라 쌍란이 쓰러져도 물려받지 않는다).

### 정7. 훈장 `hunjang` — 사경
- 이름: 「훈장」
- blurb: 「글을 가르친다. 매로 가르친다.」
- lore: 「하늘 천, 따 지까지는 말로 한다.」 / 「그다음부터는 바닥에 쓴다. 비켜서 읽어야 한다.」
- 한 생각: 바닥에 一 二 三 을 쓴다. 획 사이에 서면 산다.
- look: body rooster · size 56 · palette body henWhite, tail henGrey · comb single · wattle · tail long · eye angry · beak long · pattern solid · extras gat(henBlack, 0.9), scarf(paperAged) · gait 0.2
- 수치: hp 430 · speed 58 · radius 22 · mass 4 · touch 12 · xp 40
- move: keepRange (min 240, max 380)
- attacks:
  1. **받아쓰기**(글로 읽는 공격) — script · cooldown 9 · warmup 3 · range [0, 560] · windup 0.8 · recover 0.6.
     획 하나 = 가로 선 장판: line · angle 0 · width 46 · visual ink · color cinnabar · duration 0 · damage 14.
     길이 L, 세로 어긋남 dy 인 획은 시작점 (Px − L / 2, Py + dy) 에 깐다. P = 그 글자를 쓰는 틱에 표적이 선 자리.
     ① 一: 획 (L 520, dy 0) · delay 0.75 → `yield 1.2`
     ② 二: 획 (L 380, dy −70), (L 520, dy +70) · delay 0.7 → `yield 1.15`
     ③ 三: 획 (L 440, dy −110), (L 360, dy 0), (L 520, dy +110) · delay 0.65 → `yield 0.65`
     글자마다 P 를 다시 잡는다. 一 은 밤손님을 지나가니 위아래로 35 넘게 비킨다. 二 는 밤손님을 사이에 두니 **가만히 서 있으면
     산다**(빈 띠 94). 三 은 가운데 획이 밤손님을 지나가니 55쯤 비켜 획 사이(빈 띠 64)에 선다. 움직이고, 멈추고, 조금 움직인다.
     훈장은 쓰는 동안 서 있는다.
  2. **소집** — summon · enemy hakdong · count 6 · max 12 · cooldown 10 · warmup 2 · windup 0.6 · recover 0.4.
     학동은 훈장 둘레에 줄을 선다(학동의 서열 규칙).
  3. **회초리** — zone · at self · cooldown 3.5 · range [0, 150] · windup 0.45 · recover 0.5 ·
     zone: cone r 150 · arc 1.6 · visual slam · delay 0.55 · duration 0 · damage 14(각도는 엔진이 겨눈 쪽으로 잡는다).

### 정8. 금궤지기 `geumgwejigi` — 사경
- 이름: 「금궤지기」
- blurb: 「금궤를 지킨다. 열어 본 적은 없다.」
- lore: 「나뭇가지에 걸린 궤 밑에서 평생을 섰다.」 / 「안에 든 것이 알인지 아이인지는 듣지 못했다.」
- 한 생각: 궤를 열면 빛살이 부채처럼 훑는다. 훑는 쪽을 거슬러 넘는다.
- look: body tall · size 62 · palette body white, tail white · comb spike · wattle · tail long · eye angry · beak hook · pattern solid · extras armor(ash), helmet(ash), lidShield(ochre, 0.8), drum(ochre, 0.7) · gait 0.3
  (drum 을 금궤로 그린다. 색 ochre)
- 수치: hp 560 · speed 52 · radius 26 · mass 6 · touch 14 · xp 40
- move: chase
- attacks:
  1. **내려찍기** — slam · cooldown 4.5 · range [0, 110] · windup 0.65 · radius 100 · damage 15 · recover 0.6.
  2. **살깃** — shoot · cooldown 5 · range [200, 520] · windup 0.6 · recover 0.4 ·
     pattern aimed · eb.quill · count 5 · spread 0.9 · speed 240 · damage 9 · life 2.4.
  3. **궤 열기**(글로 읽는 공격) — script · cooldown 11 · warmup 5 · range [0, 600] · windup 1.0 · recover 0.8.
     dir = +1 이나 −1(`ctx.rng`), a0 = `ctx.aim(e)` − dir × 1.17. E = 금궤지기 자리. 같은 틱에 빛살 여덟(k = 0..7)을 깐다:
     line · 시작점 E · angle a0 + dir × 0.39 k · len 560 · width 40 · visual beam · color dawn · delay 0.8 + 0.22 k ·
     duration 0 · damage 16. `yield 2.4`, 그동안 틱마다 `ctx.stop`.
     빛살이 0.22초 간격으로 한쪽에서 반대쪽으로 2.7 rad 를 훑는다. 넷째 빛살(1.46초)이 처음 겨눈 자리를 지난다.
     빛살 사이 틈은 300 거리에서 너비 77 이다. 훑어 오는 빛살이 터진 바로 뒤에 그 자리로 넘어 들어가면 된다(줄넘기다).
     가까울수록 틈이 좁고, 멀수록 넓다. 등 뒤 3.5 rad 는 처음부터 비어 있다.
- 그 밖: resist phys 0.8

### 정9. 파루 `paru` — 오경
- 이름: 「파루」
- blurb: 「서른세 번 치면 밤이 끝난다. 세고 있다.」
- lore: 「오경 삼점에 치는 북이다. 통금이 풀린다.」 / 「밤손님에게는 문이 닫히는 소리다.」
- 한 생각: 북을 서른세 번 치기 전에 잡는다.
- look: body fat · size 60 · palette body henBrown, mark henRust · comb rose · wattle · tail fan · eye closed · beak short · pattern barred · extras drum(cinnabar, 1.0), bandana(white) · aura dawn(dawn) · gait 0.2
- 수치: hp 540 · speed 46 · radius 26 · mass 5 · touch 12 · xp 40
- move: keepRange (min 280, max 420)
- attacks:
  1. **북**(글로 읽는 공격) — script · cooldown 2.6 · warmup 1.5 · range [0, 620] · windup 0.5 · recover 0.3 · weight 3.
     세 번 친다(0.45초 간격). 칠 때마다 `e.data.n += 1`, pattern ring · eb.kernel · count 12 · speed 170 · damage 7 · range 560
     (짝수 번째는 angle 을 π/12 돌린다), `fx ring`(c dawn, s 40). 세 번을 다 치면 `fx text`(str = n 의 숫자, c dawn).
     n 이 27 을 넘으면 글자를 크게(s 1.6) 띄운다.
     n 이 33 이 되는 틱(열한 번째 북)에는 고리 대신 **파루**: 제자리 장판 circle 440 · visual dawn · color dawn · delay 2.2 ·
     duration 0 · damage 22, `fx flash`(c dawn, s 0.3), 그리고 `n = 0`. `yield 2.2` 동안 서 있는다.
     북 한 번에 1.4초, 재사용 2.6초라 서른세 번까지 45초쯤 걸린다. 그 안에 잡으면 파루는 없다. 못 잡으면 2.2초 안에
     440 밖으로 나간다(파루가 제 거리를 지키므로 보통 140쯤 걸으면 된다). 이 장판은 `dawnHot` 이 아니라서 둘레의 뒷소리가 받아 운다.
  2. **소리꾼 부르기** — summon · enemy dwitsori · count 3 · max 6 · cooldown 12 · warmup 4 · windup 0.6 · recover 0.4.
  3. **북채** — shoot · cooldown 4 · range [220, 520] · windup 0.5 · recover 0.3 ·
     pattern aimed · eb.bone · count 2 · spread 0.2 · speed 260 · damage 9.
- 그 밖: 수를 세는 것이 화면에 보여야 한다. `fx text` 만으로 모자라면 머리표 숫자를 바란다(13장 14번).

### 정10. 삼족계 `samjokgye` — 오경
- 이름: 「삼족계」
- blurb: 「다리가 셋이다. 까마귀는 아니다.」
- lore: 「해 속에 산다는 세 발 까마귀를 흉내 낸다.」 / 「셋째 다리가 어디서 났는지는 말하지 않는다.」
- 한 생각: 발자국 셋을 찍는다. 셋 사이 한가운데는 비어 있다.
- look: body rooster · size 60 · palette body henBlack, tail persimmon, mark inkSoft, eye dawn · comb flame · wattle · tail flame · eye glow · beak hook · pattern charred · extras spurs(0.8), halo(dawn, 1.0) · aura dawn(dawn) · gait 0.7
- 수치: hp 480 · speed 78 · radius 24 · mass 4 · touch 13 · xp 40
- move: orbit (radius 260)
- attacks:
  1. **세 발**(글로 읽는 공격) — script · cooldown 6.5 · warmup 2 · range [0, 560] · windup 0.6 · recover 0.5.
     P = 표적이 선 자리, θ = 아무 각도(`ctx.rng`). 발자국 셋(k = 0, 1, 2): F_k = P + 100 × (cos(θ + 2πk/3), sin(θ + 2πk/3)).
     같은 틱에 장판 셋을 깐다 — circle 70 · visual slam · color dawn · delay [0.6, 0.85, 1.1] · duration 0 · damage 14.
     발자국이 터지는 틱마다 그 자리에서 `ctx.shoot` 셋(x, y = F_k · eb.ember · angle θ + 2πk/3 + [0, 2.09, 4.19] ·
     speed 140 · damage 7 · range 380). `yield` 0.6 → 0.25 → 0.25 로 맞춘다.
     원 셋의 중심은 P 에서 100, 반지름은 70 이라 P 둘레 반지름 30 은 어느 원에도 들지 않는다. **제자리에 서 있으면 산다.**
     불씨 아홉은 발자국에서 퍼지되 P 에서 86 안으로는 지나가지 않는다. 다 지나간 뒤 걸어 나간다. 놀라서 뛰면 발자국을 밟는다.
  2. **깃 날리기** — shoot · cooldown 3.2 · range [160, 520] · windup 0.45 · recover 0.3 ·
     pattern aimed · eb.feather · count 3 · spread 0.5 · speed 320 · damage 8 · repeat 3 · interval 0.3.
  3. **해 흉내** — crow · cooldown 16 · warmup 8 · range [0, 620] · windup 0.7 · charge 4.0 · radius 360 · damage 20 · buff 0.4.
- 그 밖: resist fire 0.4 · flying 아님(세 발로 걷는다)

## 9. 수식어 (AffixDef) 14

대장을 물려받은 닭, 사냥 길목의 정예(둘), 변덕이 고른 대장에게 붙는다. 한 닭에 넷까지, 같은 것은 겹치지 않는다(엔진).
이름은 닭 이름 앞에 붙는 관형어다: 「날쌘 싸움닭」. 수식어 하나는 "이 닭을 어떻게 달리 잡아야 하는가"를 하나만 바꾼다.
`minDepth` 는 지나온 길목 수다((경 − 1) × 8 + 길목 번호).

| id | 이름 | desc | 곱 | aura | minDepth |
|---|---|---|---|---|---|
| nalssaen | 「날쌘」 | 「걸음이 빠르다.」 | speed ×1.35 | — | 0 |
| dandanhan | 「단단한」 | 「잘 쓰러지지 않는다.」 | hp ×1.7 · scale ×1.05 | — | 0 |
| keodaran | 「커다란」 | 「몸이 크다. 치는 것도 크다.」 | scale ×1.3 · hp ×1.5 · damage ×1.3 · speed ×0.9 | — | 2 |
| kkeunjilgin | 「끈질긴」 | 「가만두면 상처가 아문다.」 | — | glow(henCream) | 5 |
| seongnan | 「성난」 | 「다치면 사납게 달려든다.」 | — | flame(vermilion) | 8 |
| bulbuteun | 「불붙은」 | 「지나간 자리에 불이 남는다.」 | — | flame(persimmon) | 10 |
| yaksakppareun | 「약삭빠른」 | 「맞으면 옆으로 뛴다.」 | — | — | 12 |
| geoneurin | 「거느린」 | 「졸개를 불러 모은다.」 | — | glow(dawn) | 14 |
| dogoreun | 「독오른」 | 「쓰러진 자리에 독이 퍼진다.」 | — | poison(ochre) | 16 |
| seorikkin | 「서리 낀」 | 「가까이 가면 발이 느려진다.」 | — | frost(white) | 18 |
| hanmaechin | 「한 맺힌」 | 「쓰러지면서 마지막으로 운다.」 | — | dawn(dawnHot) | 20 |
| byeorakmajeun | 「벼락 맞은」 | 「밤손님 발밑에 벼락을 부른다.」 | — | spark(dawn) | 24 |
| haepumeun | 「해 품은」 | 「곁에 있는 닭의 상처가 아문다.」 | — | dawn(dawn) | 28 |
| kkeopjilsseun | 「껍질 쓴」 | 「한 번에 크게 다치지 않는다.」 | — | — | 32 |

행동(전부 `e.data` 에 수식어 머리글자를 붙인 키를 쓴다. 닭 정의의 키와 겹치지 않게):

- **날쌘** — 곱만. onTick 에서 움직이는 동안 0.25초마다 `fx dust`(s 0.5)를 남겨 눈에 띄게 한다.
- **단단한** — 곱만.
- **커다란** — 곱만. 반지름도 같이 커진다(엔진). 느려지는 대신 판정이 커지니 좁은 길에서 고약하다.
- **끈질긴** — onHurt: `e.data.kj_t = ctx.time`. onTick: 마지막으로 맞은 지 2.5초가 넘고 체력이 덜 찼으면
  `ctx.heal(e, maxHp × 0.04 × dt)`(초당 4%). 아무는 동안 0.5초마다 `fx heal`. 쉬지 않고 쏘면 없는 것과 같다.
- **성난** — onTick: `e.hp < maxHp × 0.5` 이고 `free(e)` 이고 걸음새가 static 이 아니면 `moveToward(표적, 1.5)`.
  걸음새를 버리고 달려든다(뒷걸음치던 닭도 온다). 절반을 처음 넘는 틱에 `fx ring`(c vermilion, s 40). 공격은 그대로다.
- **불붙은** — onTick: 움직인 거리를 `e.data.bb_d` 에 쌓아 48 마다 그 자리에 장판 — circle 22 · visual fire · delay 0.45 ·
  duration 1.8 · tick 0.4 · damage 3 · status 화상(초당 2, 2초). 서 있는 닭은 아무것도 남기지 않는다.
- **약삭빠른** — onHurt: `ctx.time − e.data.ys_t ≥ 1.4` 이면 표적 방향에 수직인 쪽(좌우는 `ctx.rng`)으로 `impulse(…, 350)`
  (70 을 뛴다), `fx feathers`(n 2), `ys_t = ctx.time`. 연사는 첫 발만 맞고 나머지가 빗나간다. 넓게 치는 연장이 답이다.
- **거느린** — onSpawn(붙는 순간 한 번, `e.data.gn_n`): 그 경의 떼 닭 넷을 둘레 40–70 에 `ctx.spawn(…, { flockId: e.flockId })`.
  onTick: 14초마다 둘 더(부르기 0.6초 전에 `fx ring` c dawn, s 50). 모두 열까지. 경별 떼 닭은
  chogyeong byeongari · igyeong dakbal · samgyeong naldalgyal · sagyeong hakdong · ogyeong bulti(그 밖의 경은 byeongari).
  물려받은 대장에게 붙으면 "새 대장이 서자마자 졸개가 다시 찬다"가 된다.
- **독오른** — onDeath: circle 90 · visual poison · color ochre · delay 0.6 · duration 4 · tick 0.5 · damage 2 · status 중독(초당 2, 3초).
- **서리 낀** — onSpawn: 따라다니는 장판 하나 — circle 110 · visual frost · color white · delay 0.45 · duration 9999 ·
  damage 0 · slow 0.25 · follow. 닭이 쓰러지면 같이 사라진다. 가까이서 싸우는 밤손님만 걸린다.
- **한 맺힌** — onDeath: circle 150 · visual dawn · color dawnHot · delay 0.7 · duration 0 · damage 12. 쓰러뜨린 자리에서
  0.7초 안에 150 밖으로 나간다. 받아 울지 않게 색은 `dawnHot` 이다.
- **벼락 맞은** — onTick: 4.5초마다(처음은 붙고 2초 뒤) 표적이 520 안에 있으면 표적이 선 자리에 장판 — circle 56 ·
  visual shock · color dawn · delay 0.8 · duration 0 · damage 12. 깔 때 닭 머리 위에 `fx spark`. 서 있지만 않으면 안 맞는다.
- **해 품은** — onTick: 0.5초마다 `enemiesInCircle(e.x, e.y, 200)` 의 다른 닭(우두머리 빼고)에게 `ctx.heal(m, m.maxHp × 0.0125)`
  (초당 2.5%). 아문 닭에게 `fx heal`(1초에 한 번까지). 제 상처는 아물지 않는다. 이 닭부터 잡는다.
- **껍질 쓴** — `guard(e, d)` = `min(d, e.maxHp × 0.12)`. 깎였으면 `onHurt` 에서 `fx shell`.
  한 방이 한도만큼만 먹히게 하는 것이 뜻이고, 맞을 때마다 한도만큼은 꼭 깎이므로 끝내 죽지 않는 일은 없다.
  큰 한 방 연장에게는 벽이고 연사 연장에게는 없는 것과 같다. 정예에 붙으면 한 방에 12%, 아홉 방이 든다.

## 10. 경 (BiomeDef) 5

소품의 density 는 넓이 1,000,000 당 개수다(우두머리 싸움터에서는 엔진이 ×0.4). 표의 "nodes" 는 그 경 안의 길목 번호(0–6),
"role" 이 빈 칸이면 대장으로도 졸개로도 나온다. 울음 끊기 길목의 닭은 표에서 처음 나오는 울음 가진 닭이라, 그 닭을 맨 위에 둔다.
뒤 경의 표에는 앞 경의 닭이 조금 섞인다. 배율이 올라 있으니 같은 닭이 아니다.

### 초경 `chogyeong`
- act 1 · name 「초경」 · place 「닭장 마을」 · ground yard · jangdan 0(굿거리)
- ambient: night `#0f1524`(night) · fog `#1d2b4a`(indigo) · light `#e9efff`(달빛)
- arena: w [1800, 2200] · h [1200, 1400]
- props: ultari 2.2 · jipdeomi 1.5 · jangdok 1.5 · moitong 0.6 · sure 0.4 · hwaetdae 0.6 · geuruteogi 0.5
- 싸움터: 트인 마당이다. 소품이 적고 작아서 탄이 잘 보인다. 두 규칙을 배우는 곳이라 가릴 것을 줄였다.
- elites: ijang, oebari · bosses: saebyeokjabi, alhalmeom

| enemy | cost | weight | nodes | role |
|---|---|---|---|---|
| ureumdak | 3 | 2 | [1, 6] | |
| byeongari | 1 | 10 | [0, 6] | minion |
| amtak | 3 | 6 | [0, 6] | |
| jangdak | 4 | 4 | [1, 6] | |
| moijumeoni | 3 | 4 | [1, 6] | minion |
| tojongdak | 2 | 3 | [2, 6] | minion |
| ssaumdak | 3 | 3 | [3, 6] | minion |
| ssiamtak | 7 | 2 | [3, 6] | leader |

첫 길목(0)에는 암탉과 병아리만 나온다. 대장은 반드시 암탉이다.

### 이경 `igyeong`
- act 2 · name 「이경」 · place 「통닭 골목」 · ground alley · jangdan 1(자진모리)
- ambient: night `#1e1824`(night 에 glaze 10%) · fog `#472d3d`(indigo 에 glaze 30%) · light `#f4dbbe`(paperLit 에 persimmon 18%)
- arena: w [2200, 2600] · h [1200, 1350] — 옆으로 긴 골목
- props: pojangmacha 0.9 · deungrong 1.6 · gireumtong 1.4 · hwaro 0.6 · jangdok 0.8 · sure 0.5
- 싸움터: 포장마차가 큰 벽 노릇을 해서 길이 갈린다. 기름통은 닭 무리 한가운데서 터뜨리라고 둔 것이다.
- elites: jubangjang, jeongigui · bosses: banban, gamasot

| enemy | cost | weight | nodes | role |
|---|---|---|---|---|
| hogaekkun | 4 | 2 | [1, 6] | |
| dakbal | 1 | 10 | [0, 6] | minion |
| tongdak | 3 | 6 | [0, 6] | minion |
| dakdaegari | 3 | 5 | [0, 6] | leader |
| dakdaegari | 3 | 1 | [2, 6] | minion |
| alba | 3 | 5 | [1, 6] | minion |
| yangnyeom | 3 | 3 | [2, 6] | |
| buldak | 2 | 3 | [2, 6] | minion |
| huraideu | 7 | 2 | [3, 6] | |
| jangdak | 4 | 2 | [0, 6] | leader |
| moijumeoni | 3 | 1 | [0, 3] | minion |
| ssaumdak | 3 | 1 | [3, 6] | minion |

### 삼경 `samgyeong`
- act 3 · name 「삼경」 · place 「알무덤」 · ground hatchery · jangdan 3(엇모리)
- ambient: night `#080b14`(nightDeep) · fog `#25262a`(nightDeep 에 ash 22%) · light `#eeedec`(달빛과 henWhite 반반)
- arena: w [1900, 2300] · h [1400, 1700] — 위아래로 깊은 굴
- props: seoksun 2.4 · aldeomi 1.5 · dungji 1.2 · bawi 0.9
- 싸움터: 가장 어둡다. 석순이 촘촘해서 혼불과 굴러오는 알을 막아 준다. 둥지는 밟고 지나갈 수 있다.
- elites: gambyeolsa, ssangnan · bosses: dalgyalgwisin, mujeongran

| enemy | cost | weight | nodes | role |
|---|---|---|---|---|
| mineolgul | 4 | 2 | [1, 6] | |
| naldalgyal | 1 | 10 | [0, 6] | minion |
| ppyeodak | 3 | 6 | [0, 6] | |
| goreunal | 2 | 3 | [1, 6] | minion |
| ttangdak | 3 | 3 | [1, 6] | |
| hugyeran | 4 | 2 | [2, 6] | minion |
| aljigi | 7 | 2 | [2, 6] | leader |
| bansuk | 6 | 2 | [3, 6] | minion |
| jangdak | 4 | 3 | [0, 6] | leader |
| dakdaegari | 3 | 2 | [0, 6] | leader |
| moijumeoni | 3 | 2 | [0, 6] | minion |
| tongdak | 3 | 1 | [2, 6] | minion |

### 사경 `sagyeong`
- act 4 · name 「사경」 · place 「계림」 · ground grove · jangdan 4(세마치)
- ambient: night `#18243b`(night 에 indigoLit 25%) · fog `#8e9bb1`(indigoLit 에 white 45%) · light `#fbf7ee`(white)
- arena: w [2200, 2600] · h [1400, 1700] — 가장 넓다
- props: jajak 3.2 · ppuri 0.9 · geuruteogi 0.8 · bawi 0.6 · jangseungdol 0.4 · sotdae 0.4
- 싸움터: 가는 자작나무가 많다. 탄은 막히고 걸음은 덜 막힌다. 안개가 옅은 색이라 흰 닭과 흰 깃이 묻힌다 —
  그래서 사경의 닭은 볏·눈·갓 같은 짙은 점을 하나씩 달고 있고, 전조는 다른 경과 같은 색으로 뜬다.
- elites: hunjang, geumgwejigi · bosses: huindak, ogol

| enemy | cost | weight | nodes | role |
|---|---|---|---|---|
| hwaechigi | 4 | 2 | [1, 6] | |
| hakdong | 1 | 10 | [0, 6] | minion |
| yangbandak | 6 | 5 | [0, 6] | leader |
| ginkkori | 3 | 5 | [0, 6] | |
| seoja | 4 | 3 | [1, 6] | minion |
| ogolgye | 3 | 3 | [1, 6] | minion |
| baekbong | 4 | 2 | [2, 6] | |
| howi | 7 | 2 | [2, 6] | minion |
| ssaumdak | 3 | 3 | [0, 6] | minion |
| jangdak | 4 | 2 | [0, 6] | |
| tojongdak | 2 | 2 | [0, 6] | minion |
| ppyeodak | 3 | 1 | [3, 6] | minion |

### 오경 `ogyeong`
- act 5 · name 「오경」 · place 「부상」 · ground sunroot · jangdan 2(휘모리)
- ambient: night `#230f15`(nightDeep 에 cinnabar 16%) · fog `#584343`(indigo 에 persimmon 28%) · light `#fff1c4`(dawnHot)
- arena: w [2000, 2400] · h [1300, 1600]
- props: ppuri 1.6 · hwaro 1.0 · sotdae 0.8 · jangseungdol 0.6 · bawi 0.6 · hwaetdae 0.6
- 싸움터: 큰 뿌리가 낮은 담처럼 누워 있다. 바닥에 불이 자주 깔리므로 소품은 적게, 길은 넓게 둔다.
- elites: paru, samjokgye · bosses: gyeryong, gajjabonghwang (cheotdak 과 eomi 는 여정 쪽에서 따로 잇는다)

| enemy | cost | weight | nodes | role |
|---|---|---|---|---|
| seonsori | 5 | 5 | [0, 6] | leader |
| bulti | 1 | 10 | [0, 6] | minion |
| dwitsori | 2 | 6 | [0, 6] | minion |
| hwaetbuldak | 4 | 4 | [0, 6] | |
| saetbyeol | 3 | 3 | [1, 6] | minion |
| sunjangdak | 3 | 3 | [1, 6] | minion |
| deoldoenyong | 8 | 2 | [2, 6] | |
| haemuri | 8 | 2 | [3, 6] | |
| buldak | 2 | 2 | [0, 6] | minion |
| ureumdak | 3 | 1 | [2, 6] | minion |
| hogaekkun | 4 | 1 | [2, 6] | minion |
| mineolgul | 4 | 1 | [2, 6] | minion |
| hwaechigi | 4 | 1 | [2, 6] | minion |
| seoja | 4 | 1 | [3, 6] | minion |
| ogolgye | 3 | 1 | [3, 6] | minion |

앞 경의 울음 가진 닭 넷이 졸개로 섞인다. 오경에서는 무리마다 누군가 울고 있다.

## 11. 소품 (PropDef) 19

`rig` 는 전부 id 와 같다. 크기는 부딪히는 크기다(그림은 더 커도 된다). 부서지는 소품의 hp 는 배율 없는 날것이다.
drop 은 항목마다 따로 굴린다. 낟알의 value 는 낟알 몇 알어치인지다.

| id | 이름 | solid | 크기 | hp | drop (kind 확률 · value) |
|---|---|---|---|---|---|
| jangdok | 「장독」 | 예 | r 18 | 30 | coin 0.45 · 3 / xp 0.4 · 3 / heal 0.05 |
| jipdeomi | 「짚더미」 | 예 | r 24 | 18 | xp 0.5 · 2 / feather 0.06 · 1 |
| ultari | 「울타리 기둥」 | 예 | r 9 | — | — |
| moitong | 「모이통」 | 예 | rect 56 × 24 | 40 | xp 1.0 · 5 / xp 0.7 · 5 / xp 0.4 · 5 |
| sure | 「수레」 | 예 | rect 96 × 54 | — | — |
| bawi | 「바위」 | 예 | r 34 | — | — |
| geuruteogi | 「그루터기」 | 예 | r 22 | — | — |
| pojangmacha | 「포장마차」 | 예 | rect 150 × 84 | — | — |
| deungrong | 「등롱」 | 예 | r 8 | — | — |
| gireumtong | 「기름통」 | 예 | r 16 | 14 | — (부서지며 터진다. 아래) |
| dungji | 「둥지」 | 아니오 | r 30 | 22 | xp 0.4 · 3 / feather 0.08 · 1 |
| aldeomi | 「알 더미」 | 예 | r 26 | 34 | xp 0.6 · 4 / coin 0.25 · 3 / heal 0.05 |
| seoksun | 「석순」 | 예 | r 20 | — | — |
| jajak | 「자작나무」 | 예 | r 14 | — | — |
| ppuri | 「큰 뿌리」 | 예 | rect 130 × 40 | — | — |
| hwaro | 「화로」 | 예 | r 18 | — | — |
| jangseungdol | 「돌장승」 | 예 | r 22 | — | — |
| sotdae | 「솟대」 | 예 | r 7 | — | — |
| hwaetdae | 「횃대」 | 예 | rect 90 × 14 | 26 | xp 0.4 · 2 / feather 0.1 · 1 |

- 모이통: 낟알 묶음이 하나는 꼭 나온다. 초경에서 "부술 만한 것"을 가르치는 소품이다.
- 둥지: 막지 않는다. 탄이 스치면 부서진다. 삼경에서 밟고 다니다 보면 저절로 낟알이 나온다.
- 등롱·솟대·울타리 기둥: 가늘어서 걸음은 거의 막지 않고 탄만 이따금 막는다. 싸움터의 눈금 노릇을 한다.
- 화로: 부서지지 않고 피해도 없다. 이경·오경의 빛 구실만 한다(불 장판과 헷갈리지 않게 바닥에는 아무것도 깔지 않는다).
- **기름통**: 부서지면 터진다. 지금 PropDef 에는 부서질 때 부를 것이 없어서 엔진에 필드 하나를 바란다(13장 11번).
  바라는 꼴: 부서진 자리 반지름 110 안의 닭에게 날것 피해 60(기운 fire, 화상 초당 4 · 3초)을 곧바로, 밤손님에게는
  전조 0.45초짜리 원(circle 110 · damage 14)으로. 이어서 불 장판 circle 80 · 3초 · tick 0.5 · 밤손님 피해 4, 닭 피해 6.
  옆 기름통은 이 불에 부서져 따라 터진다. 필드가 생기기 전에는 그냥 부서지는 통으로 둔다(drop 없음).

## 12. 무리가 섞일 때 생기는 물음

감독은 무리 하나를 대장 하나와 졸개 한두 종류로 짠다. 표의 가중치는 아래 짝이 자주 나오게 맞춘 것이다.
같은 대장이라도 졸개에 따라 답이 뒤집힌다. 닭 마흔 종을 이렇게 나눈 까닭이 이것이다.

| 경 | 무리 | 대장을 먼저 잡으면 | 그래서 |
|---|---|---|---|
| 초경 | 암탉·씨암탉 + 병아리 | 병아리가 흩어진다 | 대장부터 |
| 초경 | 장닭 + 싸움닭 | 싸움닭이 6초 동안 사나워진다 | 싸움닭부터, 아니면 각오하고 |
| 이경 | 닭대가리 + 알바 | 알바가 쉰다 | 대장부터 |
| 이경 | 닭대가리 + 통닭 | 통닭이 5초 동안 날뛴다 | 통닭부터, 아니면 벽을 등지지 않고 |
| 삼경 | 알지기·장닭 + 뼈닭 | 뼈닭이 다시 못 일어난다 | 대장부터 |
| 삼경 | 아무 대장 + 후계란 | 알이 깨어나 굴러온다 | 알부터 |
| 삼경 | 대장 + 뼈닭 + 후계란 | 뼈는 눕고 알은 깬다 | 알, 대장, 뼈 순서 |
| 사경 | 양반닭 + 학동 | 헛기침이 그친다 | 대장부터. 그런데 호위가 막는다 |
| 사경 | 양반닭 + 서자 | 서자가 물려받아 탄막을 편다 | 서자부터 |
| 사경 | 아무 대장 + 오골계 | 숨어 있던 오골계가 다 깬다 | 오골계 자리를 먼저 본다 |
| 오경 | 선소리 + 뒷소리 | 받아 울 소리가 없어진다 | 대장부터(울음도 끊긴다) |
| 오경 | 선소리 + 순장닭 | 순장닭이 터지러 온다 | 순장닭부터, 아니면 빠질 길을 보고 |

수식어가 여기에 한 겹 더 얹힌다. 물려받은 닭은 수식어를 하나 받으므로, 같은 무리를 대장 → 다음 대장 → 그다음 대장 순으로
잡을수록 남은 닭이 사나워진다. 무리를 대장부터 차례로 잡는 것(물려받게 두는 것)과 졸개부터 쓸어 내는 것 사이의 저울질이
길목마다 새로 생긴다.

## 13. 엔진이 못 해서 에둘러 간 것, 엔진에 바라는 것

에둘러 간 것(지금 API 로 된다):
1. **닭 쪽 콘텐츠가 울음을 시작할 수 없다**(`EnemyCtx` 에 crow 가 없다). 뒷소리의 받아 울기는 제 장판으로 흉내 내고,
   "진짜 울음"은 장판의 visual `dawn` 과 색(`dawnHot` 이 아님)으로 가려낸다. 그래서 받아 운 소리는 울음 게이지가 없고 끊을 수 없다.
   대신 전조 0.7초와 좁은 반지름(170)을 줬다.
2. **공격에 조건을 걸 수 없다**(대장일 때만, 깨어 있을 때만). 스크립트 공격이 조건을 보고 그냥 끝나게 했다(후계란, 알바, 서자).
   잠든 후계란은 onTick 이 그림을 `idle` 로 붙들어 헛도는 전조를 가린다.
3. **닭이 스스로 쓰러질 길이 `burst` 뿐이다.** 순장닭은 burst 로, 뼈닭은 쓰러지는 대신 무더기로 눕는 것으로 풀었다.
4. **속도를 잠깐 바꿀 수 없다.** 빨라지는 것은 onTick 의 `moveToward(…, 배율)` 로 한다. 덜 맞는 것은 `guard` 가 있어 에둘러 가지 않는다.
5. **다른 닭을 직접 걷게 할 수 없다.** 양반닭의 헛기침은 `impulse` 로 날리고, 맞는 판정은 선 장판에 맡겼다.
6. **스크립트에서 엔진의 도약(공중 상태)을 못 쓴다.** 외발이의 삼단뛰기는 flying + 빠른 `moveToward` + 장판으로 했다.
   뛰는 동안에도 맞는다.
7. **공개된 닭 상태에 "지금 공격 중인가"가 없다.** `free(e)` 는 `e.anim` 으로 어림한다.
8. **땅닭과 외발이는 `flying: true`** 다(소품을 지나가게 하려는 것). 날짐승 판정을 따로 쓰는 재주·패가 있으면 어긋난다.
9. **낳은 알은 무리가 없고, 깨기 전에는 맞지 않는다**(등장 시간으로 구현돼 있다). 알지기의 설계를 거기에 맞췄다.
10. **주인이 쓰러져도 따라다니지 않는 장판은 남는다.** 정예가 글자를 쓰다 쓰러져도 이미 깐 획은 터진다. 그대로 둔다
    (전조가 떠 있으니 속는 일은 없다).

바라는 것(덧붙이기만 하면 되는 것):
11. **PropDef 에 부서질 때 부를 것** — `onBreak?(prop, ctx: EnemyCtx)` 나 `burst?: { radius, enemyDamage, playerDamage, zone? }`.
    기름통이 이것 하나를 기다린다. 없으면 기름통은 그냥 통이다.
12. **SpawnEntry 에 서열 자리 귀띔** — `rank?: 'heir'` 같은 것. 지금은 졸개로 뽑힌 순서가 곧 서열이라, 후계란과 서자가
    물려받는 자리에 설지는 운이다(둘 다 그 자리가 아니어도 제 구실은 한다).
13. **사냥 길목의 정예 고르기** — 감독은 `spec.eliteId` 가 없으면 늘 `elites[0]` 을 쓴다. 여정 쪽에서 둘 가운데 하나를
    골라 넣어 주어야 한다.
14. **정예의 머리 위 숫자**(파루) — 지금은 `fx text` 로만 보인다. 작은 머리표 숫자를 그릴 길이 있으면 `e.data.n` 을 거기에 건다.
15. **울음 끊기 길목의 닭**은 표의 첫 울음 가진 닭이다(nodes 와 상관없이). 표 순서를 바꾸면 길목의 닭이 바뀐다.
16. **엔진의 본보기 콘텐츠와 맞추기** — 엔진 쪽 계획에 있던 본보기 id(byeongari, amtak, jangdak, ureumdak, moijumeoni,
    nalssaen, dandanhan, chogyeong, jangdok, jipdeomi, ultari)는 이 문서의 수치로 만든다. 지금 `src/content` 에는 닭 탄 아홉만 있다.

## 14. cross-references (다른 문서·파일에 기대는 것)

- **roster.md**
  - 경 id / ground: chogyeong / yard · igyeong / alley · samgyeong / hatchery · sagyeong / grove · ogyeong / sunroot
  - 우두머리 id(경 표의 bosses): saebyeokjabi · alhalmeom · banban · gamasot · dalgyalgwisin · mujeongran · huindak · ogol ·
    gyeryong · gajjabonghwang (cheotdak · eomi 는 여정이 잇는다. 이 문서는 만들지 않는다)
  - 소품 id 19: jangdok · jipdeomi · ultari · moitong · sure · bawi · geuruteogi · pojangmacha · deungrong · gireumtong · dungji ·
    aldeomi · seoksun · jajak · ppuri · hwaro · jangseungdol · sotdae · hwaetdae (소품 그림 이름도 같다)
  - 닭 탄 9: eb.pellet · eb.egg · eb.feather · eb.seed · eb.bone · eb.ember · eb.kernel · eb.shard · eb.ink
    (`src/content/projectiles/eb-*.ts` 에 이미 있다. eb.egg 는 우두머리 몫으로 남겼다)
- **이 문서가 새로 내는 id**
  - 닭 40: 1장 표 · 정예 10: ijang · oebari · jubangjang · jeongigui · gambyeolsa · ssangnan · hunjang · geumgwejigi · paru · samjokgye
  - 닭 탄 6: eb.oil · eb.sauce · eb.skewer · eb.quill · eb.wisp · eb.halo (2장)
  - 수식어 14: 9장 표
  - 도우미: `src/content/enemies/_flock.ts` (leaderOf · flockWatch · sinceLost · flockmates · free)
- **src/sim/types.ts** — EnemyDef · AttackSpec · MoveSpec · PatternSpec · EnemyShootSpec · ZoneSpec · EnemyCtx · SpawnOpts · AffixDef ·
  BiomeDef · SpawnEntry · PropDef · PickupKind(xp · coin · heal · feather) · CORE_FX
  - 쓰는 연출 이름: ring · feathers · ember · dust · shell · shake · flash · text · spark · heal
  - 쓰는 상태 id: burn(화상) · poison(중독) · slow(둔화) · stun(기절, 면역 표기에만)
  - 쓰는 기운 이름(resist): phys · fire · frost · poison · shadow · moon
- **src/render/look.ts** — ChickenLook 의 body · comb · tail · eye · beak · pattern · extras · aura 이름 전부. 새 이름은 내지 않았다.
  Anim 은 idle · walk · windup · attack · crow · spawn · fly · burrow 를 쓴다. BulletShape: orb · ink · needle · feather · wisp · flame.
  ZoneVisual: telegraph · fire · frost · poison · shock · dawn · slam · beam · ink · web.
- **src/render/palette.ts** — 쓰는 색: henWhite · henCream · henBrown · henRust · henBlack · henGrey · chick · beak · leg · bone ·
  batter · glaze · white · black · ash · ashDark · inkSoft · paperLit · paperAged · ochre · vermilion · cinnabar · persimmon · dawn · dawnHot.
  경의 ambient 는 night · nightDeep · indigo · indigoLit · moon 을 섞은 값이다(moon 은 달빛으로만, 닭 몸에는 쓰지 않았다).
- **엔진 동작(확인한 파일)** — `src/sim/flocks.ts`(기절 0.8초, 승계 1.6초, 수식어 넷까지) · `enemies.ts`(onTick 순서, 공격 고르기,
  lay / summon / burst / crow) · `director.ts`(무리 짜기, 울음 끊기 닭, 사냥 표적) · `zones.ts`(장판 모양) ·
  `projectiles.ts`(lob · hang · homing · orbit) · `damage.ts`(onHurt 순서).
- **여정 쪽(run)에 기대는 수** — 길목 번호 0–6 · 무리 예산 10 + 3 × 길목 + `ACT_BUDGET` [0, 9, 18, 29, 42](끝없는 밤은 경마다 +9) · 길목 닭의 체력 배율 `CHICKEN_HP`
  [4, 12, 38, 110, 480] · 피해 배율 `ACT_DAMAGE` [1, 1.4, 2.2, 4, 6](끝없는 밤은 경마다 +2.2) · 걸음 경마다 +3.5% · `spec.eliteId`.
  조율에서 바꿨다(전에는 체력 [1, 1.7, 2.7, 4.2, 6.4] · 피해 1 + 0.22 × (경 − 1)): 공정한 구성이 섬멸 길목을 24–30초에 걷고
  판이 싸움 16분으로 끝났다. 이제 섬멸 길목이 경마다 60–95초, 이긴 판의 싸움이 30분 남짓이다. 밤손님의 힘이 경마다 크는 만큼 가파르다.
  우두머리와 그 곁닭은 [1, 1.7, 2.7, 4.2, 6.4] × [2, 2, 2, 1.6, 1.8] 을 따른다(bosses.md §0).
  사냥 길목의 표적 정예는 체력에 경마다 `MARK_HP` [0.4, 0.45, 0.6, 0.55, 0.4] 를, 정예 마실(깊이 13)의 정예는 `RAID_HP`
  [0.4, 0.45, 1.5, 3, 4.5] 를 더 곱한다(`director.ts`). 오경 표적을 더 올리면 끈질긴 파루가 오래 돌리기 시험의 480초를 넘겼다.
  처음에는 0.5 하나였다: 가팔라진 배율로 정예 하나가 170초를 버텨서다.
  조율 2차에서 앞뒤를 고쳤다(체력 [4, 13, 34, 80, 260] · 피해 [.., 1.9, 2.7, 3.6] · 표적 0.5 에서): 깊은 판이 거의 다 초경 · 이경에서
  졌고(이장 · 모이주머니 · 호객꾼), 사경 · 오경은 사람 손이 섬멸 43–64초 · 사냥 12초에 걸었으며 이긴 판의 싸움이 29분이었다.
  그래서 이경 체력과 앞 경 정예를 덜고, 삼경부터 체력 · 피해를 올렸다(우두머리 싸움의 피해는 `BOSS_DAMAGE` 를 경마다 덜어 전과 같게 두었다). 끝없는 밤의 피해 걸음도 +1 에서 +1.2 로 올려 오경보다 가파르게 두었다.
  오경 체력을 올려도 섬멸 길목은 짧았다(구성이 무리를 나오는 대로 쓸었다): 섬멸의 무리 수를 3 + 경(여덟에서 멈춤)에서
  경마다 4 · 5 · 6 · 8 · 10 으로 바꿨다(`director.ts` 의 `PURGE_WAVES`).
  조율 3차에서 늦은 경을 더 올렸다(피해 [.., 2.1, 3.3, 4.4] · 예산 9 × (경 − 1) · 걸음 +2% · 마실 정예 [.., 1, 1.5, 2] 에서): 130시간 · 깊이 15 가
  열여섯 판을 다 이겼고, 깊은 판의 진 판은 다 초경 · 이경에서 났다. 깊이가 초경을 더 세게 때리지 않게, 무는 몫을 사경 · 오경에 두었다.
  피해는 2.2 · 4 · 6 까지만 올렸다: 오경 7 까지 올려 보았으나 130시간의 살림(체력 400 남짓)에는 거의 듣지 않고 10시간의 구성(체력 130)을 한두 번에
  쓰러뜨렸다. 깊은 판은 무리 수와 마실 정예로 문다. 끝없는 밤의 피해 걸음은 오경보다 가파르게 +2.2 로 따라 올렸다.
  조율 4차에서 깊이 자체의 몫을 더했다(`scaling.ts` `DEPTH_*`, 수와 까닭은 meta.md §1 「깊이 자체의 몫」): 고른 깊이에 따라 삼경 · 사경 · 오경의
  길목 닭 · 우두머리 체력이 1.08^걸음, 닭 쪽 피해가 1 + 0.04 × 걸음으로 오른다(걸음은 깊이 2 에 5.6, 10 에 6.5, 20 에 20. 우두머리 싸움은 깊이 10 부터
  더 가파라 20 에 22.5. 경의 몫 [0, 0, 0.6, 1, 1]). 깊이 20 의 사경 · 오경은 길목 닭 체력 ×4.66 · 우두머리 ×5.65 · 피해 ×1.8 이다.
  이 몫은 싸움의 hpMul · damageMul 에만 들어가서, 우는 닭(아래 상한), 우두머리 호위, 패의 고정 수치는 따라가지 않는다.
  조율 5차에서 덜 타는 곳을 다듬었다: 체력 수식어(커다란 · 단단한)는 몫과 곱하지 않고 더하고(몫 D 위의 ×h 는 D + h − 1, `affixHpMul`),
  사냥 표적은 몫의 제곱근만, 마실 정예는 하나도 타지 않는다(`settleEliteDepth`, `MARK_HP` · `RAID_HP` 는 그 위에 곱한다).
  우두머리 울음을 끊는 데 드는 피해는 몫을 덜고 센다(`crowCutDepth`). 수와 까닭은 meta.md §1 「깊이 자체의 몫」.
  몫이 없을 때 130시간 · 깊이 15 와 200시간 · 깊이 20 이 91% 를 이겼다. 초경 · 이경은 타지 않아서 진 판이 앞 경으로 옮겨 가지 않는다.
  우는 닭(울음을 가진 졸개 · 대장. 정예는 빼고)은 경 배율이 `CROWER_HP` [1.6, 2.5, 5, 12, 24] 를 넘지 않는다(길목 · 깊이 걸음 · 인원 몫은 같이 탄다. 깊이 자체의 몫은 타지 않는다).
  `CHICKEN_HP` 를 그대로 타면 이경부터 울음이 거의 끊기지 않았다(호객꾼 598, 선소리 13156: 공정한 구성이 몰아 쏴도 울음이 다 찼다).
  울음 규칙(DESIGN.md 「울음」)이 서려면 우는 닭이 그 경의 공정한 구성에게 울음 시간의 절반쯤에 잡혀야 하므로, 이 곡선은 무리를 쓸어 내는 힘이 아니라
  한 마리에 몰아 넣는 피해를 따른다. 저울로 잰 값: 경마다 우는 닭 하나를 울기 시작한 때부터 겨눠 잡는 데 울음 시간의 35–60%, 울음 끊기 길목 11–26초.
  조율 3차: 초경은 2 → 1.6, 울음 끊기 길목의 첫 울음은 초경만 4초 · 3.5초 간격(이경부터 2.5초 · 2.2초, `director.ts` `CRIER_FIRST` · `CRIER_GAP`).
  처음 쥔 사람의 새총 1단계(초당 22)로는 세 마리가 10초 안에 잇달아 울어, 첫 판 둘째 길목의 울음 끊기에서 체력 40% 를 잃었다(이제 20%, 사람 손은 0%).
- **기록(meta)에 남는 수** — `kill:<닭 id>`(도감의 lore 열기), `usurps`(대장 자리를 물려받은 횟수), `crowCuts`(울음 끊기). 이 문서의 닭은 엔진이 세는 대로 둔다.
- **우두머리 문서** — 달걀귀신(dalgyalgwisin)과 민얼굴, 흰닭(huindak)과 홰치기, 계룡(gyeryong)과 덜된용, 오골(ogol)과 오골계,
  반반(banban)과 후라이드·양념, 알할멈(alhalmeom)과 씨암탉은 lore 가 서로를 가리킨다. 우두머리가 부르는 닭은 이 문서의 id 에서 고른다.
