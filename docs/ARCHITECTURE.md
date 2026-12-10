# 첫닭 — 구조

## 한눈에

```
src/
  core/       난수(Rng), 수학. 어디서나 쓴다.
  sim/        시뮬레이션. DOM 을 모른다. Node 에서도 돈다(봇·테스트).
              types.ts 가 규격, registry.ts 가 등록소.
  content/    콘텐츠. 파일을 두면 자동 등록된다(index.ts 의 glob).
              characters/ weapons/ skills/ cards/ sets/ allies/ projectiles/
              enemies/ affixes/ bosses/ props/ biomes/ events/ story/ lore/
              mutators/ meta/ achievements/
  render/     캔버스 그림. look.ts(생김새 규격), palette.ts(색), rigs/(닭·밤손님·연장·소품 그림),
              fx/(연출), ground/(바닥), hud/(싸움 화면 표시·우두머리 체력바), icons/(도안)
  audio/      합성 소리와 장단.
  input/      키보드·마우스·패드·터치 → InputFrame.
  meta/       저장, 밤눈, 살림, 해금, 업적, 오늘 밤.
  net/        함께하기: 전송, 부호화, 방.
  game/       접착제. 프레임 루프, 화면 전환, sim ↔ render/audio/ui/net 연결.
  ui/         Preact 화면(굴, 고르기, 길목 지도, 장터, 결과, 도감, 설정…)과 디자인 토큰.
  i18n/       글 도우미. 화면 문구 사전.
server/       함께하기 중계 서버(Node). cloudflare/ 는 같은 규약의 Workers 판.
tests/        vitest. content/(규격·글 길이 검사) sim/ bot/(봇이 판을 돈다) net/
tools/        gallery(그림 미리보기), fonts(글꼴 부분집합), bot
docs/         DESIGN(세계·말투·그림) · ARCHITECTURE(이 문서) · CONTENT_GUIDE(콘텐츠 더하는 법)
```

## 의존 방향

```
core ← sim ← content
        ↑        ↑
      render   (content 는 render/look.ts 의 "타입"만 import 한다)
        ↑
      game → ui, audio, input, meta, net
```

- `sim/` 과 `content/` 는 `window`, `document`, 캔버스를 쓰지 않는다. 그림은 이름(rig, motif, fx kind)으로만 가리킨다.
- `render/` 는 sim 의 상태를 읽기만 한다. 고치지 않는다.
- 시뮬레이션 안에서는 `Math.random()` 과 `Date.now()` 를 쓰지 않는다. `Rng` 와 `world.time` 을 쓴다.

## 한 프레임

1. `input` 이 장치를 읽어 `InputFrame` 을 만든다.
2. `game` 이 쌓인 시간만큼 `sim` 을 60Hz 고정 간격으로 전진시킨다(`world.step(input)`).
3. `sim` 은 연출 이벤트(`FxEvent`)를 쌓는다. 화면·소리를 직접 부르지 않는다.
4. `render` 가 직전 틱과 현재 틱 사이를 보간해 그린다. `FxEvent` 를 가져가 입자·흔들림으로 바꾼다. `audio` 도 같은 이벤트로 소리를 낸다.
5. `game` 이 `ui` 가 읽는 신호(signals)를 갱신한다. 숫자는 초당 10~20번만.

## 권한 (함께하기)

솔로는 "혼자 있는 방장"이다. 코드 경로가 같다.

| 무엇 | 누가 시뮬레이션하나 |
|---|---|
| 밤손님, 그 탄·장판·아군, 구성(연장·재주·패) | 그 밤손님의 기기 |
| 닭, 닭의 탄·장판, 줍는 것, 길목 목표, 판 진행 | 방장 |
| 내 탄이 닭에 맞았는가 | 탄의 주인이 판정 → 방장에 통보 → 방장이 체력을 깎는다 |
| 닭의 탄이 나에게 맞았는가 | 맞는 쪽이 판정 (보이는 대로 맞는다) |

- 방장 → 손님: 닭 상태 스냅숏(초당 12~15회, 손님은 100ms 늦게 보간), 생성·소멸 이벤트(닭, 닭의 탄, 장판, 줍는 것), 판 진행.
- 손님 → 방장: 자기 밤손님 상태, 자기 탄 생성(겉모습용), 타격 통보(피해·상태이상·넉백), 줍기 요청.
- 복제본에서도 도는 코드(투사체 움직임)는 결정적이어야 한다. 난수는 `p.seed` 에서만.
- 낟알과 레벨은 팀이 함께 쓴다. 레벨이 오르면 방 전체가 잠깐 멈추고 각자 고른다(시간 제한).
- 방장이 나가면 손님은 지금 길목부터 혼자 이어 간다.

## 콘텐츠가 엔진과 만나는 곳

- 정의: `defineWeapon / defineSkill / defineCard / defineSet / defineCharacter / defineEnemy / defineAffix / defineBoss / defineProjectile / …`
- 밤손님 쪽 코드는 `PlayerCtx` 만, 닭 쪽 코드는 `EnemyCtx` / `BossCtx` 만 쓴다. 엔티티를 직접 고치지 않는다(권한 처리가 ctx 에 있다).
- 수치는 전부 "스탯 적용 전" 기본값으로 적는다. 엔진이 한 번만 스탯을 곱한다.
- 닭의 공격은 반드시 전조가 있다. 엔진이 최소 전조 시간을 강제한다.

## 명령

```
npm run dev        개발 서버
npm run build      dist/ 로 빌드 (상대 경로라 어디에 올려도 된다)
npm run typecheck  타입 검사
npm test           단위 테스트 + 콘텐츠 규격 검사 + 짧은 봇 판
npm run serve      빌드 후 중계 서버와 함께 띄운다 (함께하기 포함)
npm run fonts      쓰인 글자만 담은 글꼴 파일 다시 만들기
```
