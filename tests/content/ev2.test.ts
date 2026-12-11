/**
 * 사건 ㄴ EV2 (story.md §3.1-13 ~ §3.3-24): gutmadang · sowon · jwigumeong · dubujangsu · pumneundak · heosuabi ·
 * hwakseonggi · ssaumpan · gae · pojangmacha · baedaltong · chwigaek.
 *
 * 게임 콘텐츠를 다 싣고 진짜 판(Run)을 세운다. 사건마다 나올 수 있는 경까지 지도를 건너뛰고(쉼터로 바꿔 지나간다),
 * testkit 의 openEvent 로 그 사건을 연 뒤 말을 하나씩 골라 밤손님에게 실제로 일어난 일을 잰다:
 * 체력 · 최대 체력 · 엽전 · 쥔 패의 급과 기운 · 재주 단계 · 도감 카운터 · 깃털 · 판 끝까지 가는 보정 · 붙는 싸움.
 * 노름(chance)은 판의 씨앗을 바꿔 가며 같은 말을 골라 두 갈래가 다 나오고, 갈래마다 셈이 맞는지 본다.
 * 그다음 고른 것이 다음 싸움에서 실제로 일을 하는지(대장닭 피해 · 흘리기 · 재주 단계 · 최대 체력 · 붙는 싸움의 닭),
 * 판이 끝나면 깃털과 도감 조각이 굴로 가는지, 다른 콘텐츠(패 · 족보 · 다른 사건)와 함께 맞물리는지 본다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { Rng } from '@/core/rng';
import { freshSave } from '@/meta/defaults';
import { applyResult, runInfoFrom } from '@/meta/runs';
import { spawnBoss } from '@/sim/boss';
import { hurtPlayer } from '@/sim/damage';
import { Biomes, Cards, Enemies, Events, Lores } from '@/sim/registry';
import { baseAct, eventPool, pilotStep, rollOutcomes, Run } from '@/sim/run';
import type { PlainOutcome } from '@/sim/run';
import { giveCard, holdStill, killAll, openEvent, playerCtx, spawnTestFlock, upgradeSkill } from '@/sim/testkit';
import type { Enemy, EventOutcome, Offer, Player, RunConfig, RunGain, RunResult } from '@/sim/types';

// ── 설계서의 표 (story.md §3) ───────────────────────────────────────────────

interface ChoiceSpec {
  label: string;
  hint: string;
  cost?: number;
  outcome: EventOutcome[];
  after: string;
}

interface EventSpec {
  id: string;
  title: string;
  acts: number[];
  weight: number;
  icon: { motif: string; variant: number };
  body: string[];
  choices: [ChoiceSpec, ChoiceSpec, ChoiceSpec];
}

const SPECS: EventSpec[] = [
  {
    id: 'gutmadang',
    title: '하다 만 굿',
    acts: [3, 4, 5],
    weight: 1,
    icon: { motif: 'bangul', variant: 1 },
    body: ['굿을 하다 만 자리다. 방울과 부채가 놓여 있다.', '무당은 닭 소리에 날이 샌 줄 알고 돌아갔다.', '부르다 만 것이 아직 근처에 있다.'],
    choices: [
      {
        label: '방울을 흔든다',
        hint: '재주가 오른다. 몸이 축난다.',
        outcome: [{ type: 'skillUp' }, { type: 'hurt', pct: 0.12 }],
        after: '무언가 들렀다 갔다. 재주 하나가 손에 익었다.',
      },
      {
        label: '굿을 마저 한다',
        hint: '재주가 둘 오르거나 크게 앓는다.',
        outcome: [{ type: 'chance', p: 0.45, win: [{ type: 'skillUp' }, { type: 'skillUp' }], lose: [{ type: 'hurt', pct: 0.25 }] }],
        after: '춤은 엉망이었다. 정성은 봐 준다는 말이 있다.',
      },
      { label: '상에 남은 떡을 먹는다', hint: '체력을 조금 되찾는다.', outcome: [{ type: 'heal', pct: 0.2 }], after: '떡은 식었다. 그래도 떡이다.' },
    ],
  },
  {
    id: 'sowon',
    title: '지는 달',
    acts: [4, 5],
    weight: 1,
    icon: { motif: 'fullmoon', variant: 2 },
    body: ['달이 서쪽 산에 걸렸다. 곧 넘어간다.', '넘어가기 전에 하나는 들어준다고 한다.', '대신 하나를 가져간다.'],
    choices: [
      {
        label: '오래 버티게 해 달라',
        hint: '체력이 는다. 엽전을 가져간다.',
        outcome: [
          { type: 'maxHp', add: 15 },
          { type: 'coins', add: -25 },
        ],
        after: '달이 주머니를 조금 가볍게 하고 몸을 조금 무겁게 했다.',
      },
      {
        label: '손이 늘게 해 달라',
        hint: '재주가 오른다. 체력을 가져간다.',
        outcome: [{ type: 'skillUp' }, { type: 'hurt', pct: 0.15 }],
        after: '달이 체력을 조금 덜어 가고 재주를 하나 얹었다.',
      },
      {
        label: '닭을 조용히 시켜 달라',
        hint: '달이 대답을 한다.',
        outcome: [
          { type: 'lore', id: 'l.33.dal' },
          { type: 'feathers', add: 5 },
        ],
        after: '달은 한참 말이 없었다. 깃털 하나를 떨구고 넘어갔다.',
      },
    ],
  },
  {
    id: 'jwigumeong',
    title: '볕 든 쥐구멍',
    acts: [1, 2, 3],
    weight: 1,
    icon: { motif: 'den', variant: 0 },
    body: ['쥐구멍에 볕이 들었다. 자정에 든 볕이다.', '쥐들이 이삿짐을 싼다.', '볕 들 날을 기다린 적은 없다고 한다.'],
    choices: [
      { label: '짐을 날라 준다', hint: '쥐가 삯을 치른다.', outcome: [{ type: 'coins', add: 30 }], after: '쥐가 삯을 치렀다. 볕 안 드는 데로 간다고 했다.' },
      {
        label: '쥐를 잡는다',
        hint: '배가 찬다. 엽전이 달아난다.',
        outcome: [
          { type: 'heal', pct: 0.3 },
          { type: 'coins', add: -15 },
        ],
        after: '한 마리를 잡았다. 나머지가 엽전을 물고 달아났다.',
      },
      {
        label: '빈 구멍을 뒤진다',
        hint: '패가 남았거나 덫이 남았다.',
        outcome: [{ type: 'chance', p: 0.6, win: [{ type: 'card', rank: 'tti' }], lose: [{ type: 'hurt', pct: 0.1 }] }],
        after: '구멍은 생각보다 깊었다.',
      },
    ],
  },
  {
    id: 'dubujangsu',
    title: '자정의 두부 장수',
    acts: [1, 2],
    weight: 1,
    icon: { motif: 'bell', variant: 1 },
    body: ['두부 장수가 종을 치며 골목을 돈다.', '닭이 울기에 새벽인 줄 알고 나왔다고 한다.', '아직 자정이다. 두부는 따끈하다.'],
    choices: [
      { label: '두부를 산다', hint: '체력을 되찾는다.', cost: 15, outcome: [{ type: 'heal', pct: 0.3 }], after: '따끈한 두부다. 새벽에 먹을 것을 자정에 먹었다.' },
      {
        label: '아직 밤이라고 일러 준다',
        hint: '고맙다며 패를 준다.',
        outcome: [{ type: 'card', rank: 'pi' }],
        after: '두부 장수는 하늘을 보더니 욕을 했다. 닭에게 한 욕이다.',
      },
      {
        label: '두부 판을 들고 뛴다',
        hint: '실컷 먹는다. 종소리에 닭이 깬다.',
        outcome: [{ type: 'heal', pct: 0.5 }, { type: 'fight' }],
        after: '두부 장수가 종을 마구 쳤다. 닭이 그 소리에 깼다.',
      },
    ],
  },
  {
    id: 'pumneundak',
    title: '덤비지 않는 암탉',
    acts: [1, 3, 4],
    weight: 0.8,
    icon: { motif: 'nest', variant: 0 },
    body: ['암탉 한 마리가 둥지에 앉아 있다.', '밤손님을 보고도 일어나지 않는다. 덤비지도 않는다.', '눈만 따라온다.'],
    choices: [
      {
        label: '알을 빼 간다',
        hint: '엽전이 된다. 암탉이 일어선다.',
        outcome: [{ type: 'coins', add: 40 }, { type: 'fight' }],
        after: '암탉이 일어섰다. 일어서니 부를 닭이 많았다.',
      },
      {
        label: '곁에 앉았다 간다',
        hint: '조금 쉰다. 뭔가 알 것도 같다.',
        outcome: [
          { type: 'heal', pct: 0.2 },
          { type: 'lore', id: 'l.10.pumneundak' },
        ],
        after: '한참 앉아 있었다. 암탉은 끝까지 안 일어났다.',
      },
      {
        label: '꽁지깃을 하나 뽑는다',
        hint: '깃털을 얻는다. 쪼인다.',
        outcome: [
          { type: 'feathers', add: 8 },
          { type: 'hurt', pct: 0.08 },
        ],
        after: '암탉은 쪼기만 하고 일어나지 않았다. 알이 식을까 봐서다.',
      },
    ],
  },
  {
    id: 'heosuabi',
    title: '삿갓 쓴 허수아비',
    acts: [1],
    weight: 1,
    icon: { motif: 'silhouette', variant: 0 },
    body: ['밭 가운데 허수아비가 삿갓을 쓰고 서 있다.', '눈에 익은 삿갓이다. 어젯밤에 쓰고 나간 것이다.', '어젯밤 일은 잘 기억나지 않는다.'],
    choices: [
      { label: '삿갓을 도로 쓴다', hint: '삿갓 패를 얻는다.', outcome: [{ type: 'card', id: 'satgat' }], after: '머리에 꼭 맞는다. 어젯밤의 임자도 이 머리였다.' },
      { label: '씌워 두고 간다', hint: '깃털을 받는다.', outcome: [{ type: 'feathers', add: 8 }], after: '허수아비 소매에서 깃털이 떨어졌다. 삿갓 삯인 모양이다.' },
      {
        label: '짚 속을 뒤진다',
        hint: '패가 나오거나 닭이 든다.',
        outcome: [{ type: 'chance', p: 0.5, win: [{ type: 'card', rank: 'tti' }], lose: [{ type: 'fight' }] }],
        after: '짚을 한 줌 뽑았다. 허수아비가 기울었다.',
      },
    ],
  },
  {
    id: 'hwakseonggi',
    title: '이장네 확성기',
    acts: [1],
    weight: 0.8,
    icon: { motif: 'scroll', variant: 1 },
    body: ['이장네 지붕에 확성기가 달려 있다.', '자정 방송이 나오는 곳이다.', '마루에 원고가 펼쳐져 있다.'],
    choices: [
      {
        label: '원고를 읽는다',
        hint: '닭 쪽 사정을 알게 된다.',
        outcome: [
          { type: 'lore', id: 'l.11.minwon' },
          { type: 'feathers', add: 4 },
        ],
        after: '원고는 민원이었다. 밤이 길어 손님이 든다고 적혀 있다.',
      },
      {
        label: '방송을 한다',
        hint: '열끗 패. 이름난 닭이 온다.',
        // 설계서는 { type: 'fight', elite: true }. 이제 엔진이 닭을 집어 부를 수 있어 이장(ijang)을 부른다(§6-3 · §7 이 바란 것)
        outcome: [
          { type: 'card', rank: 'kkut' },
          { type: 'fight', elite: true, enemy: 'ijang' },
        ],
        after: '아아, 하고 말했다. 마을의 닭이 전부 이쪽을 보았다.',
      },
      { label: '줄을 끊는다', hint: '조용한 데서 쉰다.', outcome: [{ type: 'heal', pct: 0.25 }], after: '줄을 끊었다. 조용해서 잠깐 눈을 붙였다.' },
    ],
  },
  {
    id: 'ssaumpan',
    title: '닭싸움판 터',
    acts: [1, 2],
    weight: 1,
    icon: { motif: 'footprint', variant: 1 },
    body: ['닭싸움을 붙이던 자리다. 멍석이 그대로 깔려 있다.', '늙은 싸움닭 하나가 판돈 통을 깔고 앉았다.', '이쪽을 보지만 일어날 생각은 없다.'],
    choices: [
      {
        label: '한 수 가르쳐 달란다',
        hint: '대장닭을 더 세게 친다.',
        cost: 25,
        outcome: [{ type: 'mods', mods: [{ stat: 'dmgVsLeader', pct: 0.12 }], note: { ko: '싸움닭의 한 수. 대장닭·우두머리 피해 +12%' } }],
        after: '대장의 급소를 일러 주었다. 쌓인 것이 많은 닭이다.',
      },
      {
        label: '판돈 통을 뺏는다',
        hint: '엽전을 얻는다. 닭이 덤빈다.',
        outcome: [{ type: 'coins', add: 45 }, { type: 'fight' }],
        after: '싸움닭이 일어섰다. 은퇴는 오늘까지였다.',
      },
      { label: '멍석에 앉아 쉰다', hint: '체력을 조금 되찾는다.', outcome: [{ type: 'heal', pct: 0.2 }], after: '나란히 앉았다. 서로 볼일이 없으니 편하다.' },
    ],
  },
  {
    id: 'gae',
    title: '닭 쫓던 개',
    acts: [1],
    weight: 1,
    icon: { motif: 'trail', variant: 1 },
    body: ['개가 지붕을 쳐다보고 있다.', '닭은 지붕 위에서 내려다보고 있다.', '둘 다 오래 그러고 있었던 얼굴이다.'],
    choices: [
      {
        label: '개를 지붕에 올려 준다',
        hint: '띠 패 한 장. 닭이 내려온다.',
        outcome: [{ type: 'card', rank: 'tti' }, { type: 'fight' }],
        after: '개가 묻어 둔 패를 파 주고 지붕에 올랐다. 닭이 내려온다.',
      },
      { label: '같이 쳐다본다', hint: '체력을 조금 되찾는다.', outcome: [{ type: 'heal', pct: 0.2 }], after: '한참 쳐다보았다. 목은 아프고 마음은 편하다.' },
      {
        label: '닭에게 돌을 던진다',
        hint: '깃털이 떨어지거나 돌이 온다.',
        outcome: [{ type: 'chance', p: 0.5, win: [{ type: 'feathers', add: 10 }], lose: [{ type: 'hurt', pct: 0.08 }] }],
        after: '돌을 던졌다. 개가 이쪽을 한번 쳐다보았다.',
      },
    ],
  },
  {
    id: 'pojangmacha',
    title: '주인 없는 포장마차',
    acts: [2],
    weight: 1,
    icon: { motif: 'drumstick', variant: 1 },
    body: ['포장마차에 주인이 없다. 솥의 불은 그대로다.', '건져 놓은 것이 한 접시 있다.', '솥 안에서 무언가 뒤척인다.'],
    choices: [
      {
        label: '접시를 비운다',
        hint: '배가 찬다. 솥이 수상하다.',
        outcome: [
          { type: 'heal', pct: 0.35 },
          { type: 'chance', p: 0.6, win: [], lose: [{ type: 'fight' }] },
        ],
        after: '접시를 비웠다. 솥뚜껑이 들썩였다.',
      },
      {
        label: '기름을 덜어 간다',
        hint: '불 패 한 장. 손을 덴다.',
        outcome: [
          { type: 'card', rank: 'tti', suit: 'fire' },
          { type: 'hurt', pct: 0.1 },
        ],
        after: '끓는 기름을 병에 담았다. 손등이 익었다.',
      },
      {
        label: '돈통을 연다',
        hint: '엽전을 얻는다. 임자가 있다.',
        outcome: [{ type: 'coins', add: 50 }, { type: 'fight' }],
        after: '돈통을 열자 솥에서 임자가 일어섰다.',
      },
    ],
  },
  {
    id: 'baedaltong',
    title: '길에 놓인 배달통',
    acts: [2],
    weight: 1,
    icon: { motif: 'bundle', variant: 0 },
    body: ['길 한가운데 배달통이 놓여 있다.', '받는 곳에 굴이라고 적혀 있다.', '누가 시켰는지는 서로 묻지 않기로 한다.'],
    choices: [
      {
        label: '열어 본다',
        hint: '따뜻한 것이거나 성난 것이다.',
        outcome: [{ type: 'chance', p: 0.55, win: [{ type: 'heal', pct: 0.35 }], lose: [{ type: 'fight' }] }],
        after: '뚜껑을 열었다. 아직 따뜻하다. 그게 문제일 때도 있다.',
      },
      { label: '쿠폰만 챙긴다', hint: '굴에서 깃털로 쳐 준다.', outcome: [{ type: 'feathers', add: 9 }], after: '쿠폰이 아홉 장이다. 열 장이면 한 마리라고 적혀 있다.' },
      { label: '무만 꺼내 먹는다', hint: '체력을 조금 되찾는다.', outcome: [{ type: 'heal', pct: 0.15 }], after: '무는 시원했다. 나머지는 도로 덮어 두었다.' },
    ],
  },
  {
    id: 'chwigaek',
    title: '골목의 취객',
    acts: [2],
    weight: 1,
    icon: { motif: 'gourdflask', variant: 2 },
    body: ['취객이 밤손님을 붙잡고 묻는다.', '자네 닭인가.', '대답에 따라 볼일이 달라질 눈치다.'],
    choices: [
      {
        label: '닭이라고 한다',
        hint: '선불을 받는다. 한 입 물린다.',
        outcome: [
          { type: 'coins', add: 40 },
          { type: 'hurt', pct: 0.1 },
        ],
        after: '선불을 받았다. 맛보기라며 귀를 한 입 물렸다.',
      },
      {
        label: '닭이 아니라고 한다',
        hint: '사과로 패 한 장을 받는다.',
        outcome: [{ type: 'card', rank: 'pi' }],
        after: '취객이 정중히 사과했다. 사과하며 패 한 장을 쥐여 주었다.',
      },
      { label: '집까지 부축한다', hint: '베개에서 깃털이 나온다.', outcome: [{ type: 'feathers', add: 8 }], after: '대문 앞에 눕혔다. 취객이 베던 깃털 베개는 들고 나왔다.' },
    ],
  },
];

// ── 판 세우기 ───────────────────────────────────────────────────────────────

const CHAR = 'jokjebi';

function config(seed: string, mode: RunConfig['mode'] = 'story'): RunConfig {
  return {
    seed,
    mode,
    depth: 0,
    whims: [],
    players: [{ slot: 0, name: '시험', charId: CHAR, local: true }],
    metaMods: [[]],
    perks: [[]],
    unlocked: [],
  };
}

/** 경의 끝 길목을 쉼터로 바꿔 지나간다: 싸우지 않고 그 경까지 간다 (src/game/dev.ts 의 jumpAct 와 같은 길) */
function jumpAct(run: Run, act: number): void {
  for (let guard = 0; guard < 400 && run.act < act && run.phase !== 'ended'; guard++) {
    if (run.phase === 'map') {
      const nodes = run.map.nodes;
      const last = nodes.find((n) => n.kind === 'boss' && n.next.length === 0) ?? nodes[nodes.length - 1]!;
      last.kind = 'rest';
      const parent = nodes.find((n) => n.next.includes(last.id));
      if (parent) run.map.at = parent.id;
      run.pickNode(last.id);
    } else pilotStep(run);
  }
}

/** 판 하나를 그 경의 지도에 세운다 */
function mapRun(act: number, seed: string, mode: RunConfig['mode'] = 'story'): Run {
  const run = Run.create(config(seed, mode), { seenStory: () => true });
  jumpAct(run, act);
  expect(run.act).toBe(act);
  expect(run.phase).toBe('map');
  return run;
}

/** 사건이 준 깃털 (판의 속 칸. serialize() 는 지도에서만 떠지고, 판 결과는 길목 깃털과 섞여 나온다) */
const feathersOf = (run: Run): number => {
  const n = (run as unknown as { bonusFeathers?: unknown }).bonusFeathers;
  if (typeof n !== 'number') throw new Error('판의 bonusFeathers 를 찾지 못했다 (Run 의 속이 바뀌었다)');
  return n;
};

/** 지도에서 다음 길목을 싸움 길목으로 바꿔 들어간다 */
function enterFight(run: Run): void {
  expect(run.phase).toBe('map');
  const node = run.choices()[0]!;
  node.kind = 'fight';
  run.pickNode(node.id);
  expect(run.phase).toBe('combat');
}

/** 견줄 판: 같은 씨앗으로 같은 경까지 와서 사건 없이 싸움에 든 밤손님 */
function control(act: number, seed: string): Run {
  const run = mapRun(act, seed);
  enterFight(run);
  return run;
}

/** 싸움터의 과녁: 서 있기만 하고 쓰러지지 않는다 */
function target(e: Enemy): Enemy {
  holdStill(e);
  e.maxHp = 1e6;
  e.hp = 1e6;
  return e;
}

/** 연장 손잡이로 기본 피해 10을 한 번 넣고 들어간 피해를 잰다 (치명타 없이, 덧효과 없이) */
function strike(p: Player, e: Enemy): number {
  const hp = e.hp;
  playerCtx(p).hit(e, { damage: 10, noProc: true, critAdd: -10 });
  return hp - e.hp;
}

/** 싸움터에서 대장닭이 졸개보다 몇 배 아프게 맞는가 */
function leaderRatio(run: Run): number {
  const p = run.world.players[0]!;
  const flock = spawnTestFlock(run.world, [{ enemy: 'tojongdak', count: 3 }], p.x + 300, p.y);
  const head = flock.find((e) => e.leader);
  const tail = flock.find((e) => !e.leader);
  if (head === undefined || tail === undefined) throw new Error('대장과 졸개가 갈리지 않았다');
  return strike(p, target(head)) / strike(p, target(tail));
}

/** 싸움터에 세운 우두머리(새벽잡이)에게 들어가는 피해 */
function bossHit(run: Run): number {
  const p = run.world.players[0]!;
  const b = spawnBoss(run.world, 'saebyeokjabi', p.x + 300, p.y);
  if (b.boss === null) throw new Error('우두머리가 서지 않았다');
  b.boss.invuln = false;
  return strike(p, target(b));
}

/** 닭의 몸통 박치기 n 번 가운데 흘린 몫 (매번 체력을 채우고 무적 틈을 지운다) */
function evadeRate(run: Run, n = 4000): number {
  const p = run.world.players[0]!;
  let slipped = 0;
  for (let k = 0; k < n; k++) {
    p.hp = p.maxHp;
    p.iframes = 0;
    if (!hurtPlayer(run.world, p, 1, -1, null, p.x + 10, p.y, null, false, 'touch')) slipped++;
  }
  p.hp = p.maxHp;
  return slipped / n;
}

/** 싸움터에 그 닭이 실제로 서는가 (20초 안에) */
function appears(run: Run, pred: (e: Enemy) => boolean): Enemy | null {
  for (let t = 0; t < 60 * 20; t++) {
    run.step([null]);
    const e = run.world.enemies.find((x) => !x.dead && x.spawnT <= 0 && pred(x));
    if (e !== undefined) return e;
  }
  return null;
}

/** 사냥을 끝까지 이긴다: 선 닭을 다 쓰러뜨리고 단계 올림은 대신 고른다. 뜬 보상을 돌려준다 */
function winFight(run: Run): Offer {
  for (let t = 0; t < 60 * 60 && run.phase !== 'offer'; t++) {
    if (run.phase === 'combat') {
      killAll(run.world);
      run.step([null]);
    } else if (run.phase === 'levelup') pilotStep(run);
    else break;
  }
  const o = run.offer;
  if (o === null || o.kind !== 'reward') throw new Error(`보상이 뜨지 않았다: ${run.phase}`);
  return o;
}

/** 재주 쥐불놀이가 한 번 돌릴 때 나오는 깡통 수 (싸움을 돌려 처음 던진 틱에 센다) */
function cansPerCast(run: Run): number {
  for (let t = 0; t < 60 * 15; t++) {
    run.step([null]);
    const cans = run.world.projectiles.filter((pr) => pr.team === 0 && pr.defId === 'p.firecan').length;
    if (cans > 0) return cans;
  }
  throw new Error('15초 동안 쥐불놀이가 돌지 않았다');
}

const specOf = (id: string): EventSpec => {
  const s = SPECS.find((x) => x.id === id);
  if (s === undefined) throw new Error(`표에 없는 사건: ${id}`);
  return s;
};

interface Before {
  hp: number;
  maxHp: number;
  coins: number;
  cards: Map<string, number>;
  skills: Map<string, number>;
  weapon: number;
  feathers: number;
}

function snapshot(run: Run): Before {
  const p = run.world.players[0]!;
  return {
    hp: p.hp,
    maxHp: p.maxHp,
    coins: p.coins,
    cards: new Map(p.cards.map((c) => [c.defId, c.stacks])),
    skills: new Map(p.skills.map((s) => [s.defId, s.level])),
    weapon: p.weapon.level,
    feathers: feathersOf(run),
  };
}

/** 사건을 열고, 밤손님을 반쯤 다친 몸에 엽전 100닢으로 세운 뒤 i 번째 말을 고른다 */
function pick(spec: EventSpec, i: number, seed: string, act = spec.acts[0]!): { run: Run; before: Before; gains: RunGain[]; after: string | null } {
  const run = mapRun(act, seed);
  openEvent(run, spec.id);
  const p = run.world.players[0]!;
  p.hp = Math.round(p.maxHp / 2);
  p.coins = 100;
  const before = snapshot(run);
  expect(run.eventChoose(i)).toBe(true);
  const o = run.offer;
  if (o === null || o.kind !== 'event') throw new Error('사건 고르기가 아니다');
  expect(o.resolved).toBe(i);
  return { run, before, gains: o.gains ?? [], after: o.after?.ko ?? null };
}

/** 결과 목록을 고른 갈래로 편다 (chance 는 win 이면 win, 아니면 lose) */
function expand(outs: readonly EventOutcome[], win: boolean): PlainOutcome[] {
  const out: PlainOutcome[] = [];
  for (const o of outs) {
    if (o.type === 'chance') out.push(...expand(win ? o.win : o.lose, win));
    else out.push(o);
  }
  return out;
}

const hasChance = (outs: readonly EventOutcome[]): boolean => outs.some((o) => o.type === 'chance');

/**
 * 고른 뒤 밤손님과 판에 실제로 일어난 일이 펴진 결과(plain)와 맞는가.
 * cost 는 고를 때 빠진다. 싸움은 사건을 닫은 뒤(eventDone) 선다.
 */
function expectApplied(run: Run, before: Before, cost: number, plain: PlainOutcome[], gains: RunGain[]): void {
  const p = run.world.players[0]!;
  // 펴진 결과가 그대로, 같은 차례로 들었다 (패가 떨어져 엽전으로 갈음되거나, 재주 대신 연장이 오르지 않았다)
  expect(gains.map((g) => g.type)).toEqual(plain.map((o) => o.type));

  let hp = 0;
  let maxHp = 0;
  let coins = -cost;
  let feathers = 0;
  let skillUps = 0;
  let fight: { elite: boolean; enemy?: string } | null = null;
  const newCards: string[] = [];
  plain.forEach((o, k) => {
    const g = gains[k]!;
    switch (o.type) {
      case 'heal':
        expect(g.type === 'heal' && g.n).toBe(Math.round(before.maxHp * o.pct));
        hp += Math.round(before.maxHp * o.pct);
        break;
      case 'hurt':
        expect(g.type === 'hurt' && g.n).toBe(Math.round(before.maxHp * o.pct));
        hp -= Math.round(before.maxHp * o.pct);
        break;
      case 'maxHp':
        // 최대 체력이 오르면 엔진(syncStats)이 지금 체력도 그만큼 올린다
        expect(g.type === 'maxHp' && g.n).toBe(o.add);
        maxHp += o.add;
        hp += o.add;
        break;
      case 'coins':
        coins += o.add;
        break;
      case 'feathers':
        expect(g.type === 'feathers' && g.n).toBe(o.add);
        feathers += o.add;
        break;
      case 'lore':
        expect(Lores.has(o.id)).toBe(true);
        expect(run.counter(`lore:${o.id}`)).toBe(1);
        break;
      case 'skillUp':
        skillUps++;
        break;
      case 'card': {
        if (g.type !== 'card') throw new Error('패가 들지 않았다');
        const def = Cards.get(g.id);
        if (o.id !== undefined) expect(g.id).toBe(o.id);
        if (o.rank !== undefined) expect(def.rank).toBe(o.rank);
        if (o.suit !== undefined) expect(def.suit).toBe(o.suit);
        newCards.push(g.id);
        break;
      }
      case 'mods':
        for (const m of o.mods) expect(p.stats.get(m.stat)).toBeCloseTo(1 + (m.pct ?? 0), 6);
        expect(run.notesOf(0).map((n) => n.ko)).toContain(o.note.ko);
        break;
      case 'fight':
        fight = { elite: o.elite === true, enemy: o.enemy };
        break;
      default:
        throw new Error(`이 묶음이 쓰지 않는 결과: ${o.type}`);
    }
  });

  expect(p.maxHp).toBe(before.maxHp + maxHp);
  expect(p.hp).toBe(before.hp + hp);
  expect(p.coins).toBe(before.coins + coins);
  expect(feathersOf(run)).toBe(before.feathers + feathers);
  for (const id of newCards) expect(p.cards.find((c) => c.defId === id)?.stacks ?? 0).toBe((before.cards.get(id) ?? 0) + 1);
  if (newCards.length === 0) expect(p.cards.length).toBe(before.cards.size);
  // 재주가 오른 만큼 재주 단계의 합이 늘고, 연장은 그대로다
  const sumBefore = [...before.skills.values()].reduce((a, b) => a + b, 0);
  const sumAfter = p.skills.reduce((a, s) => a + s.level, 0);
  expect(sumAfter - sumBefore).toBe(skillUps);
  expect(p.weapon.level).toBe(before.weapon);

  // 사건을 닫으면 싸움이 붙거나(그 경의 무리 · 집어 부른 닭) 지도로 돌아간다
  expect(run.eventDone()).toBe(true);
  const f = fight as { elite: boolean; enemy?: string } | null;
  if (f === null) {
    expect(run.phase).toBe('map');
    return;
  }
  expect(run.phase).toBe('combat');
  const spec = run.world.spec!;
  if (f.enemy !== undefined || f.elite) {
    expect(spec.kind).toBe('hunt');
    if (f.enemy !== undefined) expect(spec.eliteId).toBe(f.enemy);
  } else {
    expect(spec.kind).toBe('fight');
    expect(spec.eliteId).toBeUndefined();
  }
}

// ── 시험 ────────────────────────────────────────────────────────────────────

describe('사건 ㄴ (EV2)', () => {
  it('열두 사건이 다 있고, 글 · 도안 · 경 · 무게가 설계서와 같다', () => {
    for (const s of SPECS) {
      const d = Events.get(s.id);
      expect(d.title.ko, s.id).toBe(s.title);
      expect(d.body.map((l) => l.ko), s.id).toEqual(s.body);
      expect(d.icon, s.id).toEqual(s.icon);
      expect(d.acts, s.id).toEqual(s.acts);
      expect(d.weight ?? 1, s.id).toBe(s.weight);
      expect(d.choices.length, s.id).toBe(3);
      d.choices.forEach((c, i) => {
        const want = s.choices[i]!;
        expect(c.label.ko, `${s.id}[${i}]`).toBe(want.label);
        expect(c.hint?.ko, `${s.id}[${i}]`).toBe(want.hint);
        expect(c.after?.ko, `${s.id}[${i}]`).toBe(want.after);
        expect(c.cost, `${s.id}[${i}]`).toBe(want.cost);
        expect(c.needs, `${s.id}[${i}]`).toBeUndefined();
        expect(c.outcome, `${s.id}[${i}]`).toEqual(want.outcome);
      });
    }
  });

  it('사건마다 엽전 없이 고를 말이 있고, 귀띔에는 숫자가 없다 (story.md §0 · §3.0)', () => {
    for (const s of SPECS) {
      const d = Events.get(s.id);
      expect(d.choices.some((c) => (c.cost ?? 0) === 0), s.id).toBe(true);
      for (const c of d.choices) expect(/[0-9]/.test(c.hint?.ko ?? ''), `${s.id} ${c.label.ko}`).toBe(false);
    }
  });

  it('적힌 경에서만 나온다', () => {
    for (const s of SPECS) {
      for (let act = 1; act <= 5; act++) {
        const inPool = eventPool(act, new Set()).some((e) => e.id === s.id);
        expect(inPool, `${s.id} ${act}경`).toBe(s.acts.includes(act));
      }
    }
  });

  it('가리키는 패 · 도감 · 닭이 등록되어 있다', () => {
    expect(Cards.get('satgat').suit).toBe('shadow');
    for (const id of ['l.33.dal', 'l.10.pumneundak', 'l.11.minwon']) expect(Lores.has(id), id).toBe(true);
    // 도감 조각은 그 사건의 카운터로 열린다
    expect(Lores.get('l.33.dal').when).toEqual({ counter: 'lore:l.33.dal', gte: 1 });
    expect(Lores.get('l.10.pumneundak').when).toEqual({ counter: 'lore:l.10.pumneundak', gte: 1 });
    expect(Lores.get('l.11.minwon').when).toEqual({ counter: 'lore:l.11.minwon', gte: 1 });
    expect(Enemies.get('ijang').tier).toBe('elite');
  });

  it('노름의 확률이 설계서와 같다 (판 밖에서 4000번 굴린다)', () => {
    for (const s of SPECS) {
      s.choices.forEach((c, i) => {
        const ch = c.outcome.find((o) => o.type === 'chance');
        if (ch === undefined || ch.type !== 'chance') return;
        const choice = Events.get(s.id).choices[i]!;
        const winTypes = expand(c.outcome, true).map((o) => o.type).join(',');
        let wins = 0;
        const N = 4000;
        for (let k = 0; k < N; k++) {
          if (rollOutcomes(choice.outcome, new Rng(`ev2/${s.id}/${k}`)).map((o) => o.type).join(',') === winTypes) wins++;
        }
        expect(Math.abs(wins / N - ch.p), `${s.id}[${i}] ${wins / N}`).toBeLessThan(0.035);
      });
    }
  });

  for (const s of SPECS) {
    describe(`${s.id} 「${s.title}」`, () => {
      s.choices.forEach((c, i) => {
        if (!hasChance(c.outcome)) {
          it(`${i + 1}. ${c.label}`, () => {
            const { run, before, gains, after } = pick(s, i, `ev2/${s.id}/${i}`);
            expect(after).toBe(c.after);
            expectApplied(run, before, c.cost ?? 0, expand(c.outcome, true), gains);
          });
          return;
        }
        it(`${i + 1}. ${c.label} (노름: 두 갈래 다)`, () => {
          const win = expand(c.outcome, true);
          const lose = expand(c.outcome, false);
          const winKey = win.map((o) => o.type).join(',');
          const seen = { win: false, lose: false };
          for (let k = 0; k < 40 && !(seen.win && seen.lose); k++) {
            const { run, before, gains, after } = pick(s, i, `ev2/${s.id}/${i}/${k}`);
            expect(after).toBe(c.after);
            const isWin = gains.map((g) => g.type).join(',') === winKey;
            seen[isWin ? 'win' : 'lose'] = true;
            expectApplied(run, before, c.cost ?? 0, isWin ? win : lose, gains);
          }
          expect(seen).toEqual({ win: true, lose: true });
        });
      });
    });
  }

  it('두부를 사려면 엽전 15닢이 있어야 하고, 판돈 없는 한 수는 고를 수 없다', () => {
    for (const [id, i, cost] of [
      ['dubujangsu', 0, 15],
      ['ssaumpan', 0, 25],
    ] as const) {
      const run = mapRun(1, `ev2/poor/${id}`);
      openEvent(run, id);
      const p = run.world.players[0]!;
      p.coins = cost - 1;
      expect(run.eventChoose(i), id).toBe(false);
      p.coins = cost;
      expect(run.eventChoose(i), id).toBe(true);
      expect(p.coins, id).toBe(0);
    }
  });

  it('달에게 엽전을 내줄 주머니가 비었으면 그 값은 공짜다', () => {
    const run = mapRun(4, 'ev2/sowon/empty');
    openEvent(run, 'sowon');
    const p = run.world.players[0]!;
    p.coins = 0;
    const maxHp = p.maxHp;
    expect(run.eventChoose(0)).toBe(true);
    expect(p.coins).toBe(0);
    expect(p.maxHp).toBe(maxHp + 15);
  });

  it('싸움닭의 한 수는 판 끝까지 간다 (다음 경에도 남고 까닭이 적힌다)', () => {
    const run = mapRun(1, 'ev2/ssaumpan/leader');
    openEvent(run, 'ssaumpan');
    const p = run.world.players[0]!;
    p.coins = 100;
    expect(p.stats.get('dmgVsLeader')).toBe(1);
    expect(run.eventChoose(0)).toBe(true);
    expect(p.stats.get('dmgVsLeader')).toBeCloseTo(1.12, 6);
    expect(run.eventDone()).toBe(true);
    // 판 끝까지 간다: 다음 경에 들어서도 남는다
    jumpAct(run, 2);
    expect(run.act).toBe(2);
    expect(run.world.players[0]!.stats.get('dmgVsLeader')).toBeCloseTo(1.12, 6);
    expect(run.notesOf(0).map((n) => n.ko)).toEqual(['싸움닭의 한 수. 대장닭·우두머리 피해 +12%']);
  });

  it('방송을 하면 그 판의 싸움에 이장이 사냥감으로 나온다', () => {
    const { run } = pick(SPECS.find((s) => s.id === 'hwakseonggi')!, 1, 'ev2/hwakseonggi/ijang');
    expect(run.eventDone()).toBe(true);
    expect(run.phase).toBe('combat');
    expect(run.world.spec?.eliteId).toBe('ijang');
    let found = false;
    for (let t = 0; t < 60 * 20 && !found; t++) {
      run.step([null]);
      found = run.world.enemies.some((e) => !e.dead && e.defId === 'ijang');
    }
    expect(found).toBe(true);
  });

  it('굿을 마저 해서 이기면 같은 재주가 두 단계 오른다 (재주가 하나뿐일 때)', () => {
    const s = SPECS.find((x) => x.id === 'gutmadang')!;
    for (let k = 0; k < 40; k++) {
      const { run, before, gains } = pick(s, 1, `ev2/gutmadang/two/${k}`);
      if (gains[0]?.type !== 'skillUp') continue;
      const p = run.world.players[0]!;
      expect(p.skills.length).toBe(1);
      const id = p.skills[0]!.defId;
      expect(p.skills[0]!.level).toBe((before.skills.get(id) ?? 0) + 2);
      return;
    }
    throw new Error('40 판에서 한 번도 이기지 않았다');
  });
});

/** 싸움이 붙는 말: [사건, 고를 말, 노름이면 싸움이 걸린 갈래(lose)를 찾을 때까지 씨앗을 바꾼다] */
const FIGHTS: Array<[id: string, i: number]> = [
  ['dubujangsu', 2],
  ['pumneundak', 0],
  ['ssaumpan', 1],
  ['gae', 0],
  ['pojangmacha', 2],
  ['heosuabi', 2],
  ['pojangmacha', 0],
  ['baedaltong', 0],
];

describe('사건 ㄴ (EV2): 고른 것이 다음 싸움에서 일을 한다', () => {
  it('싸움닭의 한 수: 다음 싸움에서 대장닭은 졸개보다, 우두머리는 견줄 판보다 12% 더 아프게 맞는다', () => {
    const { run } = pick(specOf('ssaumpan'), 0, 'ev2/fight/leader');
    expect(run.eventDone()).toBe(true);
    enterFight(run);
    const base = control(1, 'ev2/fight/leader');
    expect(leaderRatio(run)).toBeCloseTo(1.12, 6);
    expect(leaderRatio(base)).toBeCloseTo(1, 6);
    const got = bossHit(run);
    expect(got).toBeGreaterThan(0);
    expect(got / bossHit(base)).toBeCloseTo(1.12, 6);
  });

  it('삿갓을 도로 쓰면 다음 싸움에서 닭의 박치기를 3%쯤 더 흘린다', () => {
    const { run, gains } = pick(specOf('heosuabi'), 0, 'ev2/fight/satgat');
    expect(gains).toEqual([{ type: 'card', id: 'satgat' }]);
    expect(run.eventDone()).toBe(true);
    enterFight(run);
    expect(run.world.players[0]!.cards.map((c) => c.defId)).toContain('satgat');
    const more = evadeRate(run) - evadeRate(control(1, 'ev2/fight/satgat'));
    expect(more).toBeGreaterThan(0.015);
    expect(more).toBeLessThan(0.045);
  });

  it('방울을 흔들거나 달에게 손을 빌면 다음 싸움에서 쥐불놀이가 2단계로 돈다: 깡통이 둘이다', () => {
    for (const [id, i, act] of [
      ['gutmadang', 0, 3],
      ['sowon', 1, 4],
    ] as const) {
      const { run, gains } = pick(specOf(id), i, `ev2/fight/can/${id}`);
      expect(gains[0], id).toEqual({ type: 'skillUp', id: 'jwibulnori' });
      expect(run.eventDone()).toBe(true);
      enterFight(run);
      expect(cansPerCast(run), id).toBe(2);
      expect(cansPerCast(control(act, `ev2/fight/can/${id}`)), id).toBe(1);
    }
  });

  it('오래 버티게 해 달라: 늘어난 최대 체력 15가 다음 경의 싸움까지 간다', () => {
    const { run } = pick(specOf('sowon'), 0, 'ev2/fight/maxhp', 4);
    expect(run.eventDone()).toBe(true);
    const base = mapRun(4, 'ev2/fight/maxhp');
    jumpAct(run, 5);
    jumpAct(base, 5);
    expect(run.act).toBe(5);
    enterFight(run);
    enterFight(base);
    expect(run.world.players[0]!.maxHp - base.world.players[0]!.maxHp).toBe(15);
  });

  it('싸움이 붙는 말은 그 경의 닭 무리와 맞붙이고, 사건에서 되찾은 체력을 들고 싸움에 든다', () => {
    for (const [id, i] of FIGHTS) {
      const s = specOf(id);
      const act = s.acts[0]!;
      let done = false;
      for (let k = 0; k < 40 && !done; k++) {
        const { run, gains } = pick(s, i, `ev2/fight/flock/${id}/${i}/${k}`);
        if (!gains.some((g) => g.type === 'fight')) continue;
        done = true;
        const hp = run.world.players[0]!.hp;
        expect(run.eventDone(), id).toBe(true);
        expect(run.phase, id).toBe('combat');
        const cs = run.world.spec!;
        expect(cs.kind, id).toBe('fight');
        expect(cs.objective, id).toBe('purge');
        const biome = Biomes.get(cs.biomeId);
        expect(biome.act, id).toBe(baseAct(act));
        const p = run.world.players[0]!;
        expect(p.hp, `${id} 싸움에 든 체력`).toBe(hp);
        const native = new Set(biome.spawns.map((x) => x.enemy));
        expect(appears(run, (e) => native.has(e.defId)), id).not.toBeNull();
      }
      expect(done, `${id}[${i}] 싸움이 한 번도 붙지 않았다`).toBe(true);
    }
  });

  it('두부 판을 들고 뛰면 체력 50%를 먼저 채우고 싸움에 든다', () => {
    const { run, before } = pick(specOf('dubujangsu'), 2, 'ev2/fight/tofu');
    expect(run.world.players[0]!.hp).toBe(before.hp + Math.round(before.maxHp * 0.5));
    expect(run.eventDone()).toBe(true);
    expect(run.phase).toBe('combat');
    expect(run.world.players[0]!.hp).toBe(before.hp + Math.round(before.maxHp * 0.5));
  });

  it('방송을 하면 이장이 병아리를 거느리고 서고, 받은 열끗을 쥔 채 잡으면 사냥 보상이 뜬다', () => {
    const { run, gains } = pick(specOf('hwakseonggi'), 1, 'ev2/fight/ijang');
    const card = gains.find((g) => g.type === 'card');
    if (card === undefined || card.type !== 'card') throw new Error('열끗이 들지 않았다');
    expect(Cards.get(card.id).rank).toBe('kkut');
    expect(run.eventDone()).toBe(true);
    expect(run.world.spec!.kind).toBe('hunt');
    expect(Biomes.get(run.world.spec!.biomeId).elites).toContain('ijang');
    run.world.players[0]!.hp = run.world.players[0]!.maxHp;
    const ijang = appears(run, (e) => e.defId === 'ijang');
    expect(ijang).not.toBeNull();
    expect(ijang!.leader).toBe(true);
    expect(run.world.players[0]!.cards.some((c) => c.defId === card.id)).toBe(true);
    const o = winFight(run);
    expect(o.kind === 'reward' && o.from).toBe('hunt');
  });
});

describe('사건 ㄴ (EV2): 판이 끝나면 굴로 간다', () => {
  /** 판 하나를 사건 몇 개만 거치고 버린다. 굴로 가는 판 결과를 돌려준다 */
  function play(seed: string, steps: Array<[act: number, id: string, i: number]>): { result: RunResult; cfg: RunConfig } {
    const cfg = config(seed);
    let result: RunResult | null = null;
    const run = Run.create(cfg, {
      seenStory: () => true,
      ended: (r) => {
        result = r;
      },
    });
    for (const [act, id, i] of steps) {
      jumpAct(run, act);
      run.world.players[0]!.coins = 100;
      openEvent(run, id);
      expect(run.eventChoose(i), id).toBe(true);
      expect(run.eventDone(), id).toBe(true);
      if (run.phase === 'combat') winFight(run);
      while (run.phase !== 'map' && run.phase !== 'ended') pilotStep(run);
    }
    run.abandon();
    if (result === null) throw new Error('판이 끝나지 않았다');
    return { result, cfg };
  }

  it('원고 · 곁에 앉기 · 달의 대답: 도감 조각 셋이 굴에서 열리고, 깃털은 사건이 준 만큼만 더 든다', () => {
    const asked = play('ev2/home/lore', [
      [1, 'hwakseonggi', 0],
      [1, 'pumneundak', 1],
      [4, 'sowon', 2],
    ]);
    const not = play('ev2/home/lore', [
      [1, 'hwakseonggi', 2],
      [1, 'pumneundak', 2],
      [4, 'sowon', 1],
    ]);
    // 원고 +4 · 달 +5 를 받고, 꽁지깃 +8 은 받지 않았다
    expect(asked.result.feathers - not.result.feathers).toBe(4 + 5 - 8);
    const save = freshSave(0);
    applyResult(save, asked.result, runInfoFrom(asked.cfg)!, 0);
    const other = freshSave(0);
    applyResult(other, not.result, runInfoFrom(not.cfg)!, 0);
    for (const id of ['l.11.minwon', 'l.10.pumneundak', 'l.33.dal']) {
      expect(asked.result.counters[`lore:${id}`], id).toBe(1);
      expect(save.codex.lore[id], id).toBe(true);
      expect(other.codex.lore[id] === true, id).toBe(false);
    }
  });

  it('쿠폰 아홉 장과 깃털 베개는 판 결과의 깃털로 굴에 간다', () => {
    const took = play('ev2/home/feathers', [
      [2, 'baedaltong', 1],
      [2, 'chwigaek', 2],
    ]);
    const ate = play('ev2/home/feathers', [
      [2, 'baedaltong', 2],
      [2, 'chwigaek', 1],
    ]);
    expect(took.result.feathers - ate.result.feathers).toBe(9 + 8);
  });
});

describe('사건 ㄴ (EV2): 다른 콘텐츠와 함께', () => {
  it('싸움닭의 한 수는 패 「나는 놈」과 더해진다: 대장닭 피해 +20%', () => {
    const run = mapRun(1, 'ev2/mix/naneunnom');
    giveCard(run.world.players[0]!, 'naneunnom');
    openEvent(run, 'ssaumpan');
    run.world.players[0]!.coins = 100;
    expect(run.eventChoose(0)).toBe(true);
    expect(run.eventDone()).toBe(true);
    enterFight(run);
    expect(leaderRatio(run)).toBeCloseTo(1.2, 6);
  });

  it('포장마차의 불 띠 한 장과 튀김옷 가게의 불 피 두 장이 한 판에 모이면 족보 흔들기가 선다', () => {
    let stood = 0;
    for (let k = 0; k < 40 && stood === 0; k++) {
      const run = mapRun(2, `ev2/mix/heundeulgi/${k}`);
      const p = run.world.players[0]!;
      openEvent(run, 'pojangmacha');
      expect(run.eventChoose(1)).toBe(true);
      expect(run.eventDone()).toBe(true);
      expect(p.sets).not.toContain('heundeulgi');
      openEvent(run, 'twigimot');
      expect(run.eventChoose(2)).toBe(true);
      const fire = run.world.players[0]!.cards.filter((c) => Cards.get(c.defId).suit === 'fire').reduce((n, c) => n + c.stacks, 0);
      // 줄 패가 떨어져 엽전으로 갈음되었으면 건너뛴다
      if (fire < 3) continue;
      expect(run.eventDone()).toBe(true);
      expect(run.phase).toBe('combat');
      expect(run.world.players[0]!.sets).toContain('heundeulgi');
      stood++;
    }
    expect(stood).toBe(1);
  });

  it('재주가 다 올랐으면 방울과 굿은 연장을 올린다 (말이 헛되지 않다)', () => {
    for (const [i, ups] of [
      [0, 1],
      [1, 2],
    ] as const) {
      for (let k = 0; k < 40; k++) {
        const run = mapRun(3, `ev2/mix/maxed/${i}/${k}`);
        const p = run.world.players[0]!;
        for (const s of p.skills) for (let n = 0; n < 5; n++) upgradeSkill(p, s.defId);
        expect(p.skills.every((s) => s.level === 5)).toBe(true);
        openEvent(run, 'gutmadang');
        const weapon = p.weapon.level;
        expect(run.eventChoose(i)).toBe(true);
        const o = run.offer;
        if (o === null || o.kind !== 'event') throw new Error('사건 고르기가 아니다');
        if (i === 1 && !(o.gains ?? []).some((g) => g.type === 'weaponUp')) continue;
        expect((o.gains ?? []).filter((g) => g.type === 'weaponUp').length).toBe(ups);
        expect(p.weapon.level).toBe(weapon + ups);
        break;
      }
    }
  });

  it('끝없는 밤의 여섯째 경(초경 무대)에도 확성기가 나오고, 방송을 하면 그 경의 세기로 이장과 싸운다', () => {
    for (let act = 1; act <= 5; act++) expect(eventPool(act + 5, new Set()).map((e) => e.id)).toEqual(eventPool(act, new Set()).map((e) => e.id));
    const run = mapRun(6, 'ev2/mix/endless', 'endless');
    openEvent(run, 'hwakseonggi');
    expect(run.eventChoose(1)).toBe(true);
    expect(run.eventDone()).toBe(true);
    const cs = run.world.spec!;
    expect(cs.kind).toBe('hunt');
    expect(cs.eliteId).toBe('ijang');
    expect(cs.act).toBe(6);
    const early = mapRun(1, 'ev2/mix/endless', 'endless');
    openEvent(early, 'hwakseonggi');
    expect(early.eventChoose(1)).toBe(true);
    expect(early.eventDone()).toBe(true);
    expect(cs.hpMul).toBeGreaterThan(early.world.spec!.hpMul);
  });
});
