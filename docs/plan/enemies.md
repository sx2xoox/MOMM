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
- `free(e)` — 지금 걸음을 덮어써도 되는가: `e.anim` 이 `walk` 나 `idle` 이고, 기절·빙결이 아니고, `spawnT ≤ 0`.

엔진이 주는 것(다시 만들지 않는다): 대장이 쓰러지면 무리 전체 기절 0.8초 + 밖으로 튕김, 1.6초 뒤 살아 있는 다음 서열
(무리에 들어온 순서)이 물려받아 체력 ×1.5 · 크기 ×1.12 · 수식어 하나.

### 이 문서가 엔진에 기대는 가정

1. `def.onTick` 은 걸음새(move) 프리셋 뒤에 불린다. 그래서 onTick 안의 `moveToward / moveAway / stop` 이
   그 틱의 의도를 덮어쓴다. 덮어쓰기는 `free(e)` 일 때만 한다.
2. **되돌려 받기**: `onHurt` 에서 `ctx.heal(e, damage × k)` 로 받는 피해를 (1 − k)배로 줄인 셈 친다.
   반드시 `e.hp > 0` 일 때만 한다. 남은 체력보다 큰 한 방은 그대로 쓰러뜨린다(안 그러면 끝내 죽지 않는다).
3. 닭이 스스로 쓰러지는 길은 `burst` 공격뿐이다.
4. `follow: true` 인 닭의 장판은 주인이 쓰러지면 같이 사라진다. 그렇지 않은 장판은 남는다.
5. 장판 모양: `line` 은 (x, y)에서 angle 쪽으로 len 만큼 뻗는다. `rect` 는 (x, y)가 중심, w 가 angle 방향.
   `cone` 은 (x, y)가 꼭짓점, arc 가 전체 벌어짐.
6. 던지는 탄(lob)을 표적 자리에 떨구려면 `ctx.shoot` 에 `tx, ty` 를 준다. PatternSpec 으로 쏘면 `range` 거리만큼 간다.
7. 수식어의 `onSpawn` 은 수식어가 붙는 순간(등장 때든 승계 때든) 불린다.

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
- 서열 — 겁쟁이: `flockWatch` 가 `lost` 를 내면, 기절이 풀린 뒤부터 잃은 지 3.0초가 될 때까지 표적에게서 달아난다
  (`moveAway`, 속도 ×1.3). 시작할 때 `fx feathers`(n 2). 3초가 지나면 새 대장이 있든 없든 다시 몰려든다
  (끝까지 달아나게 두면 섬멸이 술래잡기가 된다). 무리 없이 불려 나온 병아리는 달아나지 않는다.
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
- 울음: 초경의 울음 끊기 길목에 서는 닭이다(표의 첫 울음닭). 체력이 낮아 몇 발이면 게이지가 다 깎인다.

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
- 서열: 표에서 대장으로만 나온다. 씨암탉이 쓰러지면 병아리가 한꺼번에 흩어진다 — 큰 것을 먼저 잡을 값이 여기서 나온다.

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
  `moveToward(표적, 1.7)` 로 달린다(86 → 146). 그동안 0.35초마다 발밑에 `fx ember`. 날아차기는 평소대로 섞여 나온다.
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
- attacks: **침** — shoot · cooldown 2.6 · warmup 1 · range [120, 400] · windup 0.45 · recover 0.25 ·
  pattern aimed · proj eb.ink · count 1 · speed 250 · damage 7 · status 둔화(power 0.3, 1.5초).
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
  zone: circle 96 · visual fire · delay 0.6 · duration 3 · tick 0.5 · damage 4 · status 화상(초당 3, 2초).
  몸 둘레에 불붙은 기름이 3초 남는다. 가까이서 싸우는 밤손님은 물러났다 다시 들어가야 한다.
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
- lore: 「무리마다 하나씩 품어 둔다. 다음 대장감이다.」 / 「대장감이라는 말은 알이 가장 먼저 듣는다.」
- tier grunt · 역할 돌진
- look: body egg · size 34 · palette body henCream, mark henBrown · comb none · tail none · eye closed · beak none · pattern speckled · extras crownGold(ochre, 0.3) · gait 0.2
- 수치: hp 45 · speed 120 · radius 16 · mass 2 · touch 0 · xp 3 · cost 4 (숨은 위험 값으로 1 더)
- move: static
- 상태 둘 (`e.data.awake`):
  - **잠든 알**(0): 움직이지도 치지도 않는다. 피해는 그대로 받는다. 작은 관이 얹혀 있어 무엇인지 알아볼 수 있다.
  - **깨어남**: `flockWatch` 가 `lost` 를 내거나 `e.leader` 가 참이 되면 시작. 1.0초 동안 `setAnim spawn`,
    `fx shell` 과 `fx ring`(c dawn, s 50), 끝나면 `ctx.heal(e, e.maxHp)` 로 가득 채우고 `awake = 1`.
  - **깬 알**(1): `free(e)` 일 때 `moveToward(표적, 0.5)` 로 굴러 다가간다(60). 아래 구르기를 쓴다.
- attacks: **구르기** — script · cooldown 2.4 · range [0, 520] · windup 0.55 · recover 0.5.
  run: 잠든 알이면 바로 끝낸다. 깬 알이면 ① a = `ctx.aim(e)` 를 잡고 전조 선(line · len 420 · width 36 · visual telegraph ·
  delay 0.45 · duration 0 · 피해 0)을 깐다 ② 0.45초 기다린다 ③ `ctx.impulse` 로 a 방향으로 약 400 을 0.55초에 구른다
  (속도는 엔진의 감쇠에 맞춰 잡는다). 구르는 동안 매 틱 `hurtPlayersIn(e, e.x, e.y, 20, 13)`. ④ 끝.
- 서열: 물려받을 닭이다. 엔진의 승계는 무리에 들어온 순서를 따르므로, 후계란이 대장 바로 다음에 들어오면 관까지 쓴다
  (체력 ×1.5 · 수식어 하나). 순서가 밀려도 깨어나는 것은 같다. 판단은 하나다 — 대장을 잡기 전에 이 알부터 깰 것인가.
- 그 밖: 잠든 채로 깨지면 아무 일도 없다(`fx shell`).

### 20. 반숙 `bansuk`
- 이름: 「반숙」
- blurb: 「덜 깼다. 쏠 때만 고개를 내민다.」
- lore: 「껍데기 안이 편하다고 한다.」 / 「나올 때는 쏠 때뿐이다. 그때 쏘면 된다.」
- tier heavy · 역할 방패·사격
- look: body egg · size 40 · palette body henWhite · comb single · tail none · eye sleepy · beak short · pattern solid · extras crack(0.7) · gait 0.1
- 수치: hp 80 · speed 30 · radius 18 · mass 3 · touch 8 · xp 7 · cost 6
- move: chase (속도 30 — 기어 오는 포대)
- 껍데기 (`e.data.open`): 닫혀 있을 때(0) `onHurt` 에서 되돌려 받기 k = 0.75. 맞을 때 `fx shell`(0.3초에 한 번까지).
  `e.anim` 이 `windup` 이 되는 틱에 `open = 1`(머리가 나온다 — 이것이 전조이자 틈).
- attacks: **내밀고 쏘기** — script · cooldown 4.4 · warmup 2 · range [0, 480] · windup 0.6.
  run: ① `open = 1` ② pattern ring · proj eb.shard · count 10 · speed 170 · damage 8 · repeat 2 · interval 0.5 · rotate 0.314
  (두 번째 고리는 첫 고리의 틈으로 간다) ③ 0.5초 뒤 두 번째 고리가 나가고, 거기서 1.0초 더 머리를 내놓고 있는다 ④ `open = 0`.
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
  - 무더기(2.6초): `ctx.stop` + `setAnim burrow`. 이 동안 `onHurt` 되돌려 받기 k = 0.8(무더기는 잘 안 부서진다).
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
- move: chase. onTick 에서 `e.anim` 이 `walk` 면 `setAnim burrow` 로 바꿔 둔다(흙 두둑만 움직인다).
- attacks: **솟기** — slam · cooldown 4 · range [0, 70] · windup 0.6 · radius 64 · damage 13 · recover 1.6.
  windup 동안 발밑에 반지름 64 의 원이 뜬다. 솟은 뒤 1.6초는 땅 위에 서서 숨을 고른다 — 잡을 틈이다.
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
  낳은 알은 2.4초 뒤 날달걀이 되어 알지기의 무리에 든다. 깨기 전의 알은 맞으면 부서진다(체력은 날달걀과 같게).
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
  run: ① `flockmates(e, world, 520)` 가운데 기절·빙결·전조 중이 아닌 닭을 표적에 가까운 순으로 10마리까지 고른다.
  없으면 끝낸다. ② 고른 닭마다 그 닭에서 표적이 지금 선 자리 쪽으로 전조 선을 깐다(line · len 380 · width 26 ·
  visual telegraph · delay 0.7 · duration 0 · 피해 0). `fx ring`(양반닭 자리, c dawn, s 60). ③ 0.7초 기다린다.
  ④ 고른 닭마다 `ctx.impulse` 로 선 방향으로 약 360 을 0.45초에 날린다. 그 0.45초 동안 매 틱, 날아가는 닭마다
  `hurtPlayersIn(m, m.x, m.y, m.radius + 6, 10)`. ⑤ 끝. 날아간 닭은 그 자리에서 제 걸음새로 돌아간다.
  선은 전부 한 점(표적이 서 있던 자리)으로 모인다. 옆으로 60만 비켜도 다 빗나간다.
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
  대장보다 먼저 잡기 쉽다 — 잡아 두느냐 마느냐가 판단이다.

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
- move: ambush (wake 210). 깨는 조건 셋 — 밤손님이 210 안에 들어온다 · 맞는다(엔진) · 등장한 지 10초가 지난다(onTick 에서 센다).
  깬 뒤에는(`e.data.awake = 1`) `free(e)` 일 때 `moveToward(표적, 1)` 로 끝까지 쫓는다. 숨은 닭을 찾아다니게 두지 않는다.
- attacks: **베기** — charge · cooldown 2.8 · range [90, 260] · windup 0.4 · speed 640 · dist 250 · damage 14 · recover 0.5.
  깨기 전에는 쓰지 않는다(range 밖이다). 전조가 0.4초로 이 문서에서 가장 짧다. 대신 선이 뜨고, 볏과 눈이 붉다.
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
- attacks: **불 뿜기** — script · cooldown 5 · warmup 2 · range [0, 320] · windup 0.5 · recover 0.5.
  run: ① a = `ctx.aim(e)` 로 방향을 굳힌다 ② 제자리에 부채꼴 장판 — cone r 300 · arc 0.9 · angle a · visual fire ·
  delay 0.8 · duration 1.4 · tick 0.35 · damage 6 · status 화상(초당 3, 3초) · follow ③ 2.2초 동안 `ctx.stop` 으로 서 있는다.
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
- 서열 — 따라가기: `flockWatch` 가 `lost` 를 내면 기절 0.8초를 받고(굳는 시간이 전조), 풀리는 순간 `fx ring`(c vermilion, s 30),
  그 뒤 5초 동안 `free(e)` 일 때 `moveToward(표적, 2.0)` 로 달려든다(176). 달리는 동안 0.2초마다 `fx ember`.
  64 안에 들면 터지기가 나간다. 5초 안에 닿지 못하면 다시 둘러선다. 새 대장이 서도 달리던 닭은 멈추지 않는다.
  무리 없이 나온 순장닭은 처음부터 달려든다.
- 읽는 법: 순장닭이 둘러선 무리의 대장을 잡으면 사방에서 터지러 온다. 먼저 솎아 내거나, 멀리서 대장을 잡고 빠져나갈 길을 봐 둔다.
  반대로, 굳어 있는 0.8초 사이에 한데 모인 순장닭을 지나가면 저희끼리 헛터진다.
- 그 밖: noLeader · resist fire 0.6
