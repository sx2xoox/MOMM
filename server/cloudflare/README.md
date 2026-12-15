# 첫닭 — Cloudflare 에 올리기

게임(`dist/`)과 함께하기 중계를 Worker 하나로 내준다. 방마다 Durable Object 가 하나 생기고, 조용한 방은 잠든다(웹소켓 휴면 API).
`npm run serve` 의 Node 중계(`server/relay.ts`)와 같은 규약을 쓰므로 게임 쪽은 아무것도 바꾸지 않는다.

```
브라우저 ──https──▶ Worker ──(정적 파일)──▶ dist/
         ──wss /relay?room=…──▶ Worker ──▶ Durable Object "방 번호"
```

## 필요한 것

- Node 20 이상, Cloudflare 계정(무료 요금제로 된다: SQLite 바탕 Durable Object 를 쓴다).
- wrangler 는 저장소에 넣지 않았다. `npx --yes wrangler@4 …` 로 그때그때 받는다.

## 집에서 돌려 보기

```sh
npm run build                    # 저장소 뿌리에서. dist/ 를 만든다
cd server/cloudflare
npx --yes wrangler@4 dev         # http://localhost:8787
```

브라우저 두 개로 `http://localhost:8787` 을 열고 굴의 **함께하기** 장에서 한쪽은 방을 열고, 다른 쪽은 방 번호를 적는다.
중계 주소는 비워 두면 페이지 주소의 `/relay` 를 쓰므로 따로 적을 것이 없다.

`wrangler dev` 는 이 폴더에 `.wrangler/` 를 만든다(`.gitignore` 에 있다).

## 올리기

```sh
npm run build
cd server/cloudflare
npx --yes wrangler@4 login
npx --yes wrangler@4 deploy
```

처음 올리면 `cheotdak.<계정>.workers.dev` 주소가 나온다. 그 주소를 동무에게 알리면 된다.
이름을 바꾸려면 `wrangler.toml` 의 `name` 을 고친다.

### 정적 파일 올리기가 막힐 때: 묶어 올리기

`wrangler deploy` 는 정적 파일을 따로 올리는데, 이 단계는 Cloudflare 가 내준 일회용 키(`Authorization: Bearer <jwt>`)를 쓴다.
요청의 `Authorization` 을 계정 토큰으로 바꿔 끼우는 프록시 뒤에서는 이 단계가 `401 Unauthorized` 로 실패한다.
그때는 `dist/` 를 Worker 코드 안에 묶어 올린다. 이름(`cheotdak`)과 Durable Object(`RelayRoom`, 이주 `v1`)가 같아서 두 길을 오가도 된다.

```sh
npm run build
node server/cloudflare/bundle.mjs                     # server/cloudflare/.bundle/ 을 만든다 (.gitignore 에 있다)
cd server/cloudflare
npx --yes wrangler@4 deploy -c .bundle/wrangler.toml
```

묶은 판의 크기는 압축해 1.2 MB 남짓이다(무료 요금제 한도 3 MB). 해시가 붙은 `assets/` 는 한 해 동안 캐시하고, 나머지는 매번 묻는다.
토큰에는 **계정 › Workers Scripts › 편집** 권한이 있어야 한다.

## 지금 올라가 있는 곳

`https://cheotdak.pixlab.workers.dev` (묶어 올리기로 올렸다). 같은 주소의 `/relay` 가 함께하기 중계다.

## 무엇이 어디서 도는가

| 길 | 하는 일 |
| --- | --- |
| `/relay` (웹소켓) | 주소의 `?room=create` 면 새 방 번호를 뽑아 그 번호의 Durable Object 로, `?room=번호` 면 그 번호의 것으로 넘긴다 |
| `/health` | `{"ok":true,"relay":"cloudflare"}` |
| 그 밖 | `dist/` 의 파일. 없는 길은 `index.html` (Worker 를 거치지 않는다) |

## Node 중계와 다른 점

- 게임은 첫 편지(`{op:'create'}` · `{op:'join', room}`)와 함께 주소에도 `?room=` 을 붙인다(`src/net/transport.ts` 의 `withRoomHint`). Node 중계는 이것을 보지 않는다.
- 웹소켓 ping 을 서버가 보낼 수 없어 15초마다 `{op:'beat'}` 를 보낸다. 게임은 모르는 op 를 지나친다.
  `{op:'ping'}` 에는 방을 깨우지 않고 `{op:'pong'}` 이 간다.
- "20초 소식 없으면 끊기" 대신, 보내지 못한 연결과 Cloudflare 가 닫았다고 알린 연결을 나간 것으로 친다.
- `/health` 는 방 수를 세지 않는다(방이 Durable Object 마다 흩어져 있다).

그 밖(방 번호 글자, 넷까지, 방장 1번, 편지 64 KiB, 1초 120통, 방장이 나가면 방이 닫힘)은 같다.
