# 첫닭

닭 괴물을 상대하는 탑다운 슈팅 로그라이크. TypeScript · Vite · Preact · Canvas 2D. 솔로가 중심이고 함께하기(최대 4명)를 지원한다.

## 먼저 읽을 것
- `docs/DESIGN.md` — 세계, 용어, 말투, 그림 규칙. 화면에 나오는 글과 그림은 전부 이 기준을 따른다.
- `docs/ARCHITECTURE.md` — 폴더, 의존 방향, 권한 규칙.
- `docs/CONTENT_GUIDE.md` — 연장·재주·패·닭·우두머리를 더하는 법.
- `src/sim/types.ts` — 콘텐츠 규격. 여기 타입이 약속이다.

## 명령
- `npm run typecheck` · `npm test` · `npm run build` (셋 다 통과해야 끝난 것이다)
- `npm run dev` 개발 서버 · `npm run serve` 빌드 + 함께하기 중계 서버

## 지킬 것
- 콘텐츠는 `src/content/<종류>/` 에 파일 하나를 더해 `defineXxx` 를 부른다. 목록 파일을 따로 고치지 않는다.
- `src/sim`, `src/content` 는 DOM·캔버스·`Math.random`·`Date.now` 를 쓰지 않는다. 난수는 `Rng`, 시간은 `world.time`.
- 콘텐츠는 엔티티를 직접 고치지 않고 `PlayerCtx` / `EnemyCtx` / `BossCtx` 를 쓴다(함께하기 권한 처리가 거기 있다).
- 수치는 스탯 적용 전 기본값으로 적는다.
- 화면 글은 한국어, `{ ko: '…' }` 꼴. 용어는 DESIGN.md 3장 표의 말만 쓴다. 길이 제한(이름 10자, 한 줄 34자)은 테스트가 검사한다.
- 색의 뜻: 더운 색 = 닭, 찬 색 = 밤손님, 치자색 = 주울 것. 색은 `src/render/palette.ts` 에서 고른다.
- 마우스를 올렸을 때는 이름과 한 줄만 보인다. 자세한 수치는 "더 보기"(Tab) 뒤에 둔다.
- 닭의 공격에는 반드시 전조가 있다.
- 이모지, 범용 아이콘 세트, 그라데이션 배경, 유리 효과를 쓰지 않는다.
