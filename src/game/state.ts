/**
 * 판 안 화면(DOM 덧판)이 읽는 신호. 덧판은 Run · World 를 직접 만지지 않는다 — 여기 신호를 읽고,
 * `session`(src/game/session.ts)의 메서드를 부른다. 신호 값은 전부 새 객체로 갈아 끼운다(제자리에서 고치지 않는다).
 * 덧판도 값을 고치지 않는다(읽기만 한다).
 *
 * ┌ 신호 ──────────────┬ 타입 ──────────────────────────┬ 언제 바뀌나 ───────────────────────────────────┐
 * │ phase              │ RunPhase | null                │ 판의 국면. null = 판이 없다(제목·굴)               │
 * │ offer              │ Offer | null                   │ 이 기기의 밤손님이 지금 고를 것 (levelup · offer)  │
 * │ offerKey           │ number                         │ 새 고르기가 열릴 때마다 +1 (다시 뽑기·사기는 그대로)│
 * │ offerSlot          │ number                         │ offer 가 누구의 것인가 (자리 번호, 없으면 -1)      │
 * │ map                │ MapView | null                 │ 지도를 고를 때 (phase 'map'), 그 밖에는 마지막 값    │
 * │ hudTick            │ HudTick | null                 │ 초당 12번쯤. 값이 같으면 갈지 않는다               │
 * │ results            │ ResultsView | null             │ 판이 끝나고 굴에 결과를 넣은 뒤                    │
 * │ story              │ StoryView | null               │ 이야기 토막을 보여 줄 때 (판 중 · 판 끝)            │
 * │ bossIntro          │ BossIntroView | null           │ 우두머리 싸움이 막 열렸을 때. 1.8초 뒤 저절로 null │
 * │ paused             │ boolean                        │ 멈춤 창이 열려 있다                               │
 * │ toast              │ ToastNote | null               │ 짧은 알림 하나 (id 가 바뀌면 새 알림)              │
 * │ guide              │ GuideHint | null               │ 첫 판의 안내 한 줄                                │
 * │ waitingOn          │ readonly number[]              │ 아직 고르는 중인 남의 기기 밤손님 (혼자면 늘 [])    │
 * │ crash              │ CrashInfo | null               │ 틱·그림·덧판이 던졌다. 쪽지를 띄운다               │
 * └────────────────────┴────────────────────────────────┴───────────────────────────────────────────────┘
 *
 * 국면과 덧판 (어느 신호를 보면 되는가):
 *   phase 'map'                          → map
 *   phase 'levelup'                      → offer (kind 'levelup')
 *   phase 'offer'                        → offer (kind 'reward' · 'shop' · 'event' · 'rest')
 *   phase 'story' 또는 판 끝의 이야기     → story
 *   phase 'combat' 이고 bossIntro ≠ null → bossIntro (그동안 세계는 멈춰 있다)
 *   phase 'ended'                        → results (그 위에 story 가 먼저 올 수 있다)
 *   paused                               → 멈춤 창 (어느 국면에서든)
 *
 * 고르기(offer)의 갈래마다 읽을 것 → 부를 것 (session 은 src/game/session.ts 의 `session`, 전부 받아들였으면 true):
 *   levelup  options[i] · rerolls · banishes · pending(뒤에 더 남은 단계 올림 수)
 *            → choose(i) · reroll() · banish(i) · skipOffer()
 *   reward   options[i] · coins(이미 받은 엽전, 보이기만) · from('chest' = 상자, 'boss' = 우두머리, …) · heal? · eggs?
 *            · skipCoins?(넘기면 받는 엽전, 배율 적용 뒤)
 *            → choose(i) · skipOffer()
 *   shop     items[i] = { option, price, sold } · rerollPrice · 가진 엽전은 hudTick.coins
 *            → buy(i) · buy(i, cardId)(option.kind 'removeCard': 버릴 패는 hudTick.build.cards 에서) · reroll() · leaveOffer()
 *   event    eventId(Events.get(eventId) → title · body · choices[label · hint · cost]) · resolved(null = 아직) · after · gains?
 *            → eventChoose(i) · (resolved ≠ null 이면) eventDone() · (canLeaveEvent() 이면) leaveOffer()
 *   rest     canHeal · canTrain · train?(단련하면 오르는 것, null = 올릴 것이 없다) · heal?(쉬면 찰 체력)
 *            → restChoose('heal' | 'train') · leaveOffer()
 *   UpgradeOption { kind, id, level }: card → Cards(id), level = 고른 뒤 장수 · skill → Skills(id) 새 재주 ·
 *     skillUp → Skills(id), level = 오른 뒤 단계 · weaponUp → Weapons(id), 오른 뒤 단계 · awakenWeapon · awakenSkill ·
 *     weaponSwap → Weapons(id) 로 바꾼다 · skillSwap → from 재주를 내려놓고 Skills(id) 를 그 단계로 든다 ·
 *     boon → id 'heal' | 'coins' | 'maxHp' (패가 바닥났을 때의 덤)
 *
 * 덧판을 띄워 보려면 (개발 서버): ?force=<map|combat|hunt|levelup|reward|chest|shop|rest|event|story|bossintro|boss|
 *   pause|guide|results|victory|crash> — 그 국면까지 몰고 가서 멈춘다. ?coins=<n> 엽전, ?act=<n> 경, ?guide=1 안내도.
 *   콘솔: window.__cheotdak.force(kind) · .ui(=session) · .state() · .pilot(ms) · .bot(care) · .coins(n). 자세한 것은 src/game/dev.ts.
 */
import { signal } from '@preact/signals';
import type { RunRewards } from '@/meta/types';
import type { LText, MapNode, Offer, RunMode, RunPhase, RunResult } from '@/sim/types';

/** 지도 덧판이 그리는 것 */
export interface MapView {
  /** 몇 번째 경인가 (1..5, 끝없는 밤은 6 이상) */
  act: number;
  /** 이 경의 무대 (Biomes.get(biomeId) 로 이름·한 줄을 읽는다) */
  biomeId: string;
  /** 이 경의 길목 전부. node.next 가 이어진 길, node.visited 는 지나온 길목, boss 길목의 bossId 는 그 우두머리 */
  nodes: readonly MapNode[];
  /** 지금 서 있는 길목 id (-1 = 이 경에 막 들어섰다) */
  at: number;
  /** 지금 고를 수 있는 길목 id → session.pickNode(id) */
  choices: readonly number[];
  /** 판의 방식과 깊이(난이도) */
  mode: RunMode;
  depth: number;
  /** 지나온 길목 수 (판 전체) */
  steps: number;
  /** 망루(특전 scout) 단계: 1 이상이면 우두머리 길목에 그 우두머리를, 2 이상이면 사냥 · 사건 길목의 이름(eliteId · eventId)을 보인다 */
  scout?: number;
}

/** 이 기기 밤손님의 구성 (지도의 띠, 멈춤 창, 결과, 장터의 패 버리기 고르기에서 쓴다) */
export interface BuildView {
  charId: string;
  weapon: { id: string; level: number; awakened: boolean };
  skills: ReadonlyArray<{ id: string; level: number; awakened: boolean }>;
  /** 쥔 패 (id 와 겹침 수) */
  cards: ReadonlyArray<{ id: string; stacks: number }>;
  /** 완성한 족보 id */
  sets: readonly string[];
  /** 사건에서 받은, 판 끝까지 가는 보정의 설명 */
  notes: readonly LText[];
}

/** 덧판이 숫자로 보여 줄 것. 싸움 화면 자체의 HUD 는 캔버스가 그린다 */
export interface HudTick {
  /** 싸움터에서 흐른 시간(초, 판 전체) */
  time: number;
  act: number;
  /** 지나온 길목 수 */
  steps: number;
  level: number;
  xp: number;
  xpNext: number;
  hp: number;
  maxHp: number;
  coins: number;
  kills: number;
  /** 이 기기의 밤손님 자리 */
  slot: number;
  build: BuildView;
}

/** 판이 끝난 뒤 결과 덧판이 읽는 것 */
export interface ResultsView {
  /** true = "밤을 지켰다." · false = "날이 밝았다." */
  won: boolean;
  /** 엔진이 낸 판의 기록 (act · time · kills · bossKills · level · killedBy · build …) */
  result: RunResult;
  /** 굴에 들어간 것 (깃털 · 황금알 · 밤눈 전후 단계 · 새 업적 · 새로 풀린 것 · 숙련 전후) */
  rewards: RunRewards;
  /** 밤눈 단계가 오르며 붙은 것, 한 줄씩 (meta.accountGainLines) */
  gains: readonly string[];
  mode: RunMode;
  /** 깊이(난이도) */
  depth: number;
  /** 결과에 앞서(또는 위에) 보여 줄 이야기 토막 id ('dawn:N' · 'win:N'). 보여 주는 일은 story 신호가 한다 */
  storyId: string | null;
  /** 이 판의 씨앗 (같은 판의 결과는 같은 말을 고르게) */
  seed: string;
  /** 이 판의 결과를 넣기 전의 밤눈 경험치 (밤눈 막대가 여기서부터 찬다) */
  accountXpBefore: number;
}

/** 이야기 토막 */
export interface StoryView {
  id: string;
  /** 한 줄씩 차례로 보인다. 다 읽으면 session.ackStory() */
  lines: readonly LText[];
  /** 'run' = 판 중의 이야기(다 읽어야 판이 간다) · 'end' = 판이 끝난 뒤의 이야기(결과 위에 뜬다) */
  at: 'run' | 'end';
}

/** 우두머리 등장 */
export interface BossIntroView {
  bossId: string;
  name: LText;
  /** 이름 위에 작게 */
  title: LText;
  /** 두 줄까지 */
  lines: readonly LText[];
  /** 저절로 닫히기까지(초). 그 전에 session.skipBossIntro() 로 넘길 수 있다 */
  seconds: number;
}

export interface ToastNote {
  id: number;
  text: string;
  /** 인장에 새길 말 (없으면 인장 없이) */
  seal?: string;
}

/** 첫 판의 안내 여섯 가지 */
export type GuideId = 'move' | 'shoot' | 'dash' | 'leader' | 'crow' | 'pick';
export const GUIDE_IDS: readonly GuideId[] = ['move', 'shoot', 'dash', 'leader', 'crow', 'pick'];

export interface GuideHint {
  id: GuideId;
  /** 길잡이 한 줄 (docs/plan/story.md 5.5). 글쇠 이름은 없다: 누를 글쇠의 그림은 안내 띠가 기기에 맞춰 붙인다 */
  text: string;
  /** 몇 번째 안내인가 (1..total). 손에 익힐 셋(움직이기 · 쏘기 · 회피)만 번호가 있다 */
  index: number;
  /** 번호 단 안내의 수. 0 이면 번호 없이 보인다 (대장닭 · 울음 · 패 고르기) */
  total: number;
}

export interface CrashInfo {
  /** 오류의 첫 줄 (사람에게 보일 만큼만) */
  message: string;
  /** 어디서: 'tick' · 'draw' · 'overlay' · 'action' · 'start' */
  where: string;
}

export const phase = signal<RunPhase | null>(null);
export const offer = signal<Offer | null>(null);
export const offerKey = signal(0);
export const offerSlot = signal(-1);
export const map = signal<MapView | null>(null);
export const hudTick = signal<HudTick | null>(null);
export const results = signal<ResultsView | null>(null);
export const story = signal<StoryView | null>(null);
export const bossIntro = signal<BossIntroView | null>(null);
export const paused = signal(false);
export const toast = signal<ToastNote | null>(null);
export const guide = signal<GuideHint | null>(null);
export const waitingOn = signal<readonly number[]>([]);
export const crash = signal<CrashInfo | null>(null);

let toastSeq = 0;
/** 알림 하나를 띄운다 (덧판의 쪽지 자리가 보여 준다) */
export function notify(text: string, seal?: string): void {
  toast.value = seal === undefined ? { id: ++toastSeq, text } : { id: ++toastSeq, text, seal };
}

/** 판이 끝나 굴로 돌아갈 때: 판 안의 신호를 처음 값으로 */
export function clearRunSignals(): void {
  phase.value = null;
  offer.value = null;
  offerSlot.value = -1;
  map.value = null;
  hudTick.value = null;
  results.value = null;
  story.value = null;
  bossIntro.value = null;
  paused.value = false;
  guide.value = null;
  waitingOn.value = [];
}
