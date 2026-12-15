/**
 * 사건 ㄷ EV3 (story.md §3.3-25 ~ §3.6-36): twigimot · ttatteuthanal · jultak · gambyeoldae · geoul · geumgwe · seodang ·
 * jokbo · uljul · ppuriteum · haejogak · keungit.
 *
 * 게임 콘텐츠를 다 싣고 진짜 판(Run)을 세운다. 사건이 나오는 경까지 지도를 건너뛰고(끝 길목을 쉼터로 바꿔 지나간다),
 * testkit 의 openEvent 로 그 사건을 연 뒤 말을 하나씩 골라 밤손님에게 실제로 일어난 일을 잰다:
 * 체력 · 최대 체력 · 엽전 · 쥔 패의 급과 기운 · 연장과 재주의 단계 · 판 끝까지 가는 덤(스탯을 셈식대로 다시 셈한다) ·
 * 도감 카운터 · 깃털 · 붙는 싸움(무리 · 정예 · 집어 부른 닭). 노름(chance)은 씨앗을 바꿔 가며 두 갈래를 다 들인다.
 * 덤은 싸움에서도 일을 하는지 본다: 튀김옷은 맞는 피해를 덜고, 품은 알은 체력을 채우고, 집어 부른 닭은 싸움터에 실제로 선다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { Rng } from '@/core/rng';
import { P } from '@/render/palette';
import { hurtPlayer } from '@/sim/damage';
import { baseRunMods } from '@/sim/mods';
import { Biomes, Cards, Enemies, Events, Lores } from '@/sim/registry';
import type { Stats } from '@/sim/stats';
import { eventPool, ODDS_HUNT, pilotStep, rollCard, rollOutcomes, Run } from '@/sim/run';
import type { PlainOutcome } from '@/sim/run';
import { giveCard, holdStill, input, killAll, openEvent, playerCtx, spawnTestEnemy, spawnTestFlock } from '@/sim/testkit';
import type { Enemy, EventOutcome, Offer, Player, RunConfig, RunGain, StatId } from '@/sim/types';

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
  icon: { motif: string; variant: number; tint?: string };
  body: string[];
  choices: [ChoiceSpec, ChoiceSpec, ChoiceSpec];
}

const SPECS: EventSpec[] = [
  {
    id: 'twigimot',
    title: '튀김옷 가게',
    acts: [2],
    weight: 1,
    icon: { motif: 'potlid', variant: 1 },
    body: ['닭들이 줄을 서서 튀김옷을 입고 나온다.', '갑옷인 줄 안다.', '줄 끝에 한 자리가 비어 있다.'],
    choices: [
      {
        label: '줄을 서서 입는다',
        hint: '덜 아프게 맞는다. 굼떠진다.',
        outcome: [
          {
            type: 'mods',
            mods: [
              { stat: 'armor', add: 1.5 },
              { stat: 'moveSpeed', pct: -0.04 },
            ],
            note: { ko: '튀김옷. 받는 피해 -1.5, 이동 속도 -4%' },
          },
        ],
        after: '바삭하고 따뜻하다. 닭들이 이쪽을 다시 본다.',
      },
      { label: '부스러기를 줍는다', hint: '체력을 조금 되찾는다.', outcome: [{ type: 'heal', pct: 0.2 }], after: '고소하다. 무슨 부스러기인지는 생각하지 않기로 한다.' },
      {
        label: '기름 솥을 걷어찬다',
        hint: '불 패 두 장. 줄이 덤빈다.',
        outcome: [
          { type: 'card', rank: 'pi', suit: 'fire' },
          { type: 'card', rank: 'pi', suit: 'fire' },
          { type: 'fight' },
        ],
        after: '기름이 골목에 번졌다. 불도 번졌다. 줄도 번졌다.',
      },
    ],
  },
  {
    id: 'ttatteuthanal',
    title: '따뜻한 알',
    acts: [3],
    weight: 1,
    icon: { motif: 'egg', variant: 0 },
    body: ['식은 알 무더기 가운데 하나가 따뜻하다.', '품던 닭은 보이지 않는다.', '손을 대니 안에서 한 번 두드린다.'],
    choices: [
      {
        label: '품에 넣고 간다',
        hint: '체력이 천천히 돈다. 굼떠진다.',
        outcome: [
          {
            type: 'mods',
            mods: [
              { stat: 'regen', add: 0.3 },
              { stat: 'moveSpeed', pct: -0.03 },
            ],
            note: { ko: '품은 알. 1초에 체력 +0.3, 이동 속도 -3%' },
          },
        ],
        after: '품속이 따뜻하다. 깨질까 봐 덜 뛰게 된다.',
      },
      { label: '깨서 먹는다', hint: '체력을 넉넉히 되찾는다.', outcome: [{ type: 'heal', pct: 0.45 }], after: '따뜻한 것은 맛이 좋다. 두드리던 소리는 그쳤다.' },
      {
        label: '식은 알 틈에 도로 둔다',
        hint: '굴에 가져갈 얘기가 생긴다.',
        outcome: [
          { type: 'lore', id: 'l.26.ttatteuthanal' },
          { type: 'feathers', add: 6 },
        ],
        after: '도로 두었다. 왜 그랬는지는 밤손님도 모른다.',
      },
    ],
  },
  {
    id: 'jultak',
    title: '깨다 만 병아리',
    acts: [3],
    weight: 0.8,
    icon: { motif: 'crackedegg', variant: 1 },
    body: ['알에서 부리만 나와 있다. 더는 못 깨고 있다.', '밖에서 쪼아 줄 어미가 없다.', '부리가 이쪽을 향한다.'],
    choices: [
      {
        label: '밖에서 쪼아 준다',
        hint: '병아리가 따라온다.',
        outcome: [
          { type: 'feathers', add: 10 },
          { type: 'lore', id: 'l.27.jultak' },
        ],
        after: '병아리가 나왔다. 밤손님을 어미로 안다. 곤란하다.',
      },
      { label: '껍데기를 덮어 준다', hint: '곁에서 쉬어 간다.', outcome: [{ type: 'heal', pct: 0.25 }], after: '껍데기를 덮어 주고 옆에 앉았다. 안에서 숨소리가 난다.' },
      { label: '알째로 들고 간다', hint: '밤참이다. 체력이 는다.', outcome: [{ type: 'maxHp', add: 12 }], after: '밤참으로 삼았다. 밤손님은 원래 그러려고 닭장에 다닌다.' },
    ],
  },
  {
    id: 'gambyeoldae',
    title: '감별대의 갈림길',
    acts: [3],
    weight: 1,
    icon: { motif: 'chick', variant: 1 },
    body: ['굴이 둘로 갈린다. 가운데 낡은 감별대가 있다.', '왼쪽 팻말은 수, 오른쪽 팻말은 암이다.', '기준은 적혀 있지 않다.'],
    choices: [
      {
        label: '수 쪽으로 간다',
        hint: '연장이 오른다. 길이 험하다.',
        outcome: [{ type: 'weaponUp' }, { type: 'hurt', pct: 0.15 }],
        after: '수 쪽 길은 싸움닭들이 닦았다. 바닥이 전부 발톱 자국이다.',
      },
      {
        label: '암 쪽으로 간다',
        hint: '체력이 는다. 알 값을 문다.',
        outcome: [
          { type: 'maxHp', add: 12 },
          { type: 'coins', add: -20 },
        ],
        after: '암 쪽 길은 둥지투성이다. 밟은 알은 값을 치렀다.',
      },
      {
        label: '감별대를 넘어간다',
        hint: '띠 패 한 장. 닭이 덤빈다.',
        outcome: [{ type: 'card', rank: 'tti' }, { type: 'fight' }],
        after: '가운데 길에는 어느 쪽으로도 못 간 것들이 모여 있다.',
      },
    ],
  },
  {
    id: 'geoul',
    title: '얼굴 없는 거울',
    acts: [3],
    weight: 1,
    icon: { motif: 'mirror', variant: 1 },
    body: ['굴 벽에 거울이 걸려 있다.', '비친 얼굴에 눈도 코도 입도 없다.', '곁에 붓과 먹이 놓여 있다.'],
    choices: [
      {
        label: '웃는 얼굴을 그린다',
        hint: '운이 붙는다.',
        outcome: [{ type: 'mods', mods: [{ stat: 'luck', add: 0.3 }], note: { ko: '웃는 얼굴. 운 +0.3' } }],
        after: '거울 속 얼굴이 웃는다. 그린 것보다 조금 더 웃는다.',
      },
      {
        label: '성난 얼굴을 그린다',
        hint: '피해가 는다. 체력이 준다.',
        outcome: [
          {
            type: 'mods',
            mods: [
              { stat: 'damage', pct: 0.1 },
              { stat: 'maxHp', add: -10 },
            ],
            note: { ko: '성난 얼굴. 모든 피해 +10%, 최대 체력 -10' },
          },
        ],
        after: '거울 속 얼굴이 노려본다. 그린 것보다 조금 더 성났다.',
      },
      {
        label: '거울을 돌려놓는다',
        hint: '그림자 패 한 장.',
        outcome: [{ type: 'card', rank: 'tti', suit: 'shadow' }],
        after: '거울 뒤에 패 한 장이 붙어 있다. 누가 숨겨 둔 것이다.',
      },
    ],
  },
  {
    id: 'geumgwe',
    title: '가지에 걸린 금궤',
    acts: [4],
    weight: 0.6,
    icon: { motif: 'lock', variant: 0 },
    body: ['나뭇가지에 금빛 궤가 걸려 있다.', '밑에서 흰 닭이 울어 임금감을 알렸다는 그 궤다.', '지키는 닭이 잠깐 자리를 비웠다.'],
    choices: [
      {
        label: '뚜껑을 연다',
        hint: '광이 들었거나 이름난 닭이 온다.',
        // 설계서는 lose: [{ type: 'fight', elite: true }]. 엔진이 닭을 집어 부를 수 있어 금궤지기를 부른다(§6-3 · INDEX §3.4)
        outcome: [{ type: 'chance', p: 0.35, win: [{ type: 'card', rank: 'gwang' }], lose: [{ type: 'fight', elite: true, enemy: 'geumgwejigi' }] }],
        after: '뚜껑에 손을 댔다. 숲이 조용해졌다.',
      },
      { label: '금가루를 긁는다', hint: '엽전이 된다.', outcome: [{ type: 'coins', add: 55 }], after: '손톱으로 긁었다. 궤가 조금 덜 반짝인다.' },
      {
        label: '두드려 본다',
        hint: '안에서 대답이 온다.',
        outcome: [
          { type: 'lore', id: 'l.31.geumgwe' },
          { type: 'heal', pct: 0.15 },
        ],
        after: '두드리니 안에서도 두드렸다. 아직이라고 한다.',
      },
    ],
  },
  {
    id: 'seodang',
    title: '닭 서당',
    acts: [4],
    weight: 1,
    icon: { motif: 'brush', variant: 1 },
    body: ['숲속 서당에서 글 읽는 소리가 난다.', '하늘 천 따 지 다음이 꼬끼오다.', '훈장은 졸고 있다.'],
    choices: [
      {
        label: '담 너머로 배운다',
        hint: '재주가 오른다. 들키면 맞는다.',
        outcome: [{ type: 'skillUp' }, { type: 'chance', p: 0.6, win: [], lose: [{ type: 'hurt', pct: 0.12 }] }],
        after: '천자문은 금방 뗐다. 닭도 떼는 책이다.',
      },
      {
        label: '회초리를 훔친다',
        // 설계서는 { type: 'fight' } · 「연장이 오른다. 닭이 덤빈다.」. 서당의 훈장(정예)을 집어 부르므로(§6-3 · INDEX §3.4)
        // 귀띔은 §0 의 표대로 「이름난 닭이 온다」로 바꿨다
        hint: '연장이 오른다. 이름난 닭이 온다.',
        outcome: [{ type: 'weaponUp' }, { type: 'fight', elite: true, enemy: 'hunjang' }],
        after: '회초리는 손에 잘 붙는다. 학동들이 책을 덮고 일어섰다.',
      },
      { label: '맨 뒤에서 같이 존다', hint: '체력을 되찾는다.', outcome: [{ type: 'heal', pct: 0.3 }], after: '맨 뒷자리에서 졸았다. 서당은 원래 조는 데다.' },
    ],
  },
  {
    id: 'jokbo',
    title: '족보 파는 양반닭',
    acts: [4],
    weight: 1,
    icon: { motif: 'seal', variant: 0 },
    body: ['양반닭이 좌판에 족보를 펴 놓았다.', '맨 위에 첫닭이 있고 그 밑으로 줄이 길다.', '끝자리는 비어 있다. 값을 내면 적어 준다고 한다.'],
    choices: [
      {
        label: '끝자리에 이름을 올린다',
        hint: '대장닭을 더 세게 친다.',
        cost: 35,
        outcome: [{ type: 'mods', mods: [{ stat: 'dmgVsLeader', pct: 0.15 }], note: { ko: '서열 끝자리. 대장닭·우두머리 피해 +15%' } }],
        after: '서열 맨 끝에 올랐다. 위가 전부 대장이다.',
      },
      {
        label: '족보를 읽어 본다',
        hint: '줄의 맨 위를 알게 된다.',
        outcome: [
          { type: 'lore', id: 'l.32.jokbo' },
          { type: 'feathers', add: 4 },
        ],
        after: '맨 윗줄은 여러 번 고쳐 쓴 자국으로 까맣다.',
      },
      {
        label: '족보를 들고 뛴다',
        hint: '열끗 패. 이름난 닭이 온다.',
        outcome: [
          { type: 'card', rank: 'kkut' },
          { type: 'fight', elite: true },
        ],
        after: '양반닭이 헛기침을 했다. 숲이 한꺼번에 달려온다.',
      },
    ],
  },
  {
    id: 'uljul',
    title: '울 차례를 기다리는 줄',
    acts: [5],
    weight: 1,
    icon: { motif: 'rooster', variant: 0 },
    body: ['닭들이 뿌리를 따라 줄을 서 있다.', '울 차례를 기다리는 줄이다.', '맨 뒤의 닭이 돌아보더니 자리를 조금 내준다.'],
    choices: [
      { label: '맨 뒤에 선다', hint: '차례를 기다리며 쉰다.', outcome: [{ type: 'heal', pct: 0.3 }], after: '줄은 줄이다. 닭들은 줄 선 것을 쫓아내지 않는다.' },
      {
        label: '새치기한다',
        hint: '열끗 패. 이름난 닭이 온다.',
        outcome: [
          { type: 'card', rank: 'kkut' },
          { type: 'fight', elite: true },
        ],
        after: '새치기는 닭도 못 참는다.',
      },
      {
        label: '줄을 따라 세어 본다',
        hint: '줄이 어디로 가는지 안다.',
        outcome: [
          { type: 'lore', id: 'l.34.megigo' },
          { type: 'feathers', add: 5 },
        ],
        after: '세다가 그만두었다. 줄은 나무 밑에서 서쪽 끝까지 간다.',
      },
    ],
  },
  {
    id: 'ppuriteum',
    title: '뿌리 밑의 틈',
    acts: [5],
    weight: 1,
    icon: { motif: 'sunegg', variant: 0 },
    body: ['뿌리 밑 틈으로 누런 빛이 샌다.', '따뜻한 바람이 들고 난다. 숨소리 같다.'],
    choices: [
      { label: '몸을 녹인다', hint: '체력을 되찾는다.', outcome: [{ type: 'heal', pct: 0.35 }], after: '따뜻하다. 밤손님이 싫어할 빛인데 이건 싫지가 않다.' },
      {
        label: '들여다본다',
        hint: '눈이 부시다. 본 것은 남는다.',
        outcome: [
          { type: 'hurt', pct: 0.1 },
          { type: 'lore', id: 'l.35.dwicheogim' },
          { type: 'feathers', add: 6 },
        ],
        after: '큰 깃털이 보였다. 오르락내리락한다. 숨을 쉰다.',
      },
      {
        label: '빛을 덜어 간다',
        hint: '피해가 는다. 닭이 덤빈다.',
        outcome: [{ type: 'mods', mods: [{ stat: 'damage', pct: 0.1 }], note: { ko: '덜어 온 빛. 모든 피해 +10%' } }, { type: 'fight' }],
        after: '등잔에 빛을 옮겨 담았다. 틈 안에서 무언가 뒤척였다.',
      },
    ],
  },
  {
    id: 'haejogak',
    title: '떨어진 해 조각',
    acts: [5],
    weight: 1,
    // 설계서는 tint 없이 도안의 제 색을 쓴다고 적었다. 숯덩이 도안의 제 색은 도깨비불(찬 색 = 밤손님)이라 거짓 새벽의 빛으로 물들였다
    icon: { motif: 'ember', variant: 0, tint: P.dawn },
    body: ['뿌리 사이에 빛나는 조각이 박혀 있다.', '뜨겁고 얇다. 알껍데기 같다.', '위를 보아도 떨어져 나온 자리는 안 보인다.'],
    choices: [
      {
        label: '쥐고 간다',
        hint: '치명타가 는다. 손을 덴다.',
        outcome: [
          { type: 'mods', mods: [{ stat: 'critChance', add: 0.06 }], note: { ko: '해 껍데기를 쥐었다. 치명타 확률 +6%' } },
          { type: 'hurt', pct: 0.12 },
        ],
        after: '손바닥이 익는다. 놓고 싶은데 손이 안 놓는다.',
      },
      { label: '식혀서 챙긴다', hint: '엽전으로 쳐 준다.', outcome: [{ type: 'coins', add: 60 }], after: '식으니 엽전 빛이 난다. 엽전으로 쳐 주는 데가 있다.' },
      {
        label: '제자리를 찾아 본다',
        hint: '어디서 떨어졌는지 안다.',
        outcome: [
          { type: 'lore', id: 'l.36.haekkeopdegi' },
          { type: 'feathers', add: 6 },
        ],
        after: '맞는 자리는 없었다. 이만한 알이 근처에 있다는 뜻이다.',
      },
    ],
  },
  {
    id: 'keungit',
    title: '큰 깃털 하나',
    acts: [5],
    weight: 1,
    icon: { motif: 'feather', variant: 0 },
    body: ['뿌리에 깃털 하나가 걸려 있다.', '길이가 밤손님 키의 세 배다.', '아직 따뜻하다.'],
    choices: [
      { label: '덮고 쉰다', hint: '체력을 넉넉히 되찾는다.', outcome: [{ type: 'heal', pct: 0.45 }], after: '이불로 쓰니 넉넉하다. 품에 든 것 같다는 생각을 잠깐 했다.' },
      {
        label: '끌고 간다',
        hint: '깃털이 크게 는다. 굼떠진다.',
        outcome: [
          { type: 'feathers', add: 20 },
          { type: 'mods', mods: [{ stat: 'moveSpeed', pct: -0.05 }], note: { ko: '큰 깃털을 끈다. 이동 속도 -5%' } },
        ],
        after: '굴 문에 들어갈지는 가서 생각하기로 한다.',
      },
      {
        label: '깃대를 깎아 쓴다',
        hint: '연장이 오른다. 손을 벤다.',
        outcome: [{ type: 'weaponUp' }, { type: 'hurt', pct: 0.1 }],
        after: '깃대가 대들보만 하다. 깎는 데 한참 걸렸다.',
      },
    ],
  },
];

const spec = (id: string): EventSpec => {
  const s = SPECS.find((x) => x.id === id);
  if (s === undefined) throw new Error(`표에 없는 사건: ${id}`);
  return s;
};

// ── 판 세우기 ───────────────────────────────────────────────────────────────

const CHAR = 'jokjebi';

function config(seed: string): RunConfig {
  return {
    seed,
    mode: 'story',
    depth: 0,
    whims: [],
    players: [{ slot: 0, name: '시험', charId: CHAR, local: true }],
    metaMods: [[]],
    perks: [[]],
    unlocked: [],
  };
}

/**
 * 경의 끝 길목을 쉼터로 바꿔 지나간다: 싸우지 않고 그 경까지 간다 (src/game/dev.ts 의 jumpAct 와 같은 길).
 * 쉼터에서는 단련하지 않고 쉰다: 연장이 1단계로 남아야 오경에서도 weaponUp 이 연장을 올린다.
 */
function jumpAct(run: Run, act: number): void {
  for (let guard = 0; guard < 400 && run.act < act && run.phase !== 'ended'; guard++) {
    const o = run.offer;
    if (run.phase === 'map') {
      const nodes = run.map.nodes;
      const last = nodes.find((n) => n.kind === 'boss' && n.next.length === 0) ?? nodes[nodes.length - 1]!;
      last.kind = 'rest';
      const parent = nodes.find((n) => n.next.includes(last.id));
      if (parent) run.map.at = parent.id;
      run.pickNode(last.id);
    } else if (o !== null && o.kind === 'rest') {
      if (!run.restChoose('heal')) run.leaveOffer();
    } else pilotStep(run);
  }
}

/** 판 하나를 그 경의 지도에 세운다 */
function mapRun(act: number, seed: string): Run {
  const run = Run.create(config(seed), { seenStory: () => true });
  jumpAct(run, act);
  expect(run.act).toBe(act);
  expect(run.phase).toBe('map');
  return run;
}

/** 지도에서 다음 길목을 싸움 길목으로 바꿔 들어간다 */
function enterFight(run: Run): void {
  expect(run.phase).toBe('map');
  const node = run.choices()[0]!;
  node.kind = 'fight';
  run.pickNode(node.id);
  expect(run.phase).toBe('combat');
}

/** 사건이 준 깃털 (판의 속 칸. 판 결과에서는 길목 깃털과 섞여 나온다) */
const feathersOf = (run: Run): number => {
  const n = (run as unknown as { bonusFeathers?: unknown }).bonusFeathers;
  if (typeof n !== 'number') throw new Error('판의 bonusFeathers 를 찾지 못했다 (Run 의 속이 바뀌었다)');
  return n;
};

/** 스탯 하나의 셈식 재료: 최종값 = (기본 + Σadd) × (1 + Σpct) × Πmult (src/sim/stats.ts) */
interface StatParts {
  base: number;
  add: number;
  pct: number;
  mult: number;
}

/** 판의 스탯 묶음은 src/sim/stats.ts 의 Stats 다 (계약의 StatSheet 는 재료를 내보이지 않는다) */
const sheet = (p: Player): Stats => p.stats as Stats;

function partsOf(p: Player, id: StatId): StatParts {
  const st = sheet(p);
  const parts: StatParts = { base: st.getBase(id), add: 0, pct: 0, mult: 1 };
  for (const src of st.sourceIds()) {
    for (const m of st.modsOf(src)) {
      if (m.stat !== id) continue;
      parts.add += m.add ?? 0;
      parts.pct += m.pct ?? 0;
      parts.mult *= m.mult ?? 1;
    }
  }
  // 재료로 다시 셈한 값이 엔진의 값과 같아야 이 시험의 셈을 믿을 수 있다
  expect((parts.base + parts.add) * (1 + parts.pct) * parts.mult).toBeCloseTo(p.stats.get(id), 9);
  return parts;
}

const valueOf = (s: StatParts): number => (s.base + s.add) * (1 + s.pct) * s.mult;

/** 이 묶음의 덤이 건드리는 스탯 */
const TOUCHED: StatId[] = ['maxHp', 'armor', 'moveSpeed', 'regen', 'luck', 'damage', 'dmgVsLeader', 'critChance'];

interface Before {
  hp: number;
  maxHp: number;
  coins: number;
  cards: Map<string, number>;
  skills: Map<string, number>;
  weapon: number;
  feathers: number;
  stats: Map<StatId, StatParts>;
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
    stats: new Map(TOUCHED.map((id) => [id, partsOf(p, id)])),
  };
}

interface PickOpts {
  act?: number;
  coins?: number;
  /** 고르기 전 체력 비율 (기본: 반) */
  hp?: number;
}

/** 사건을 열고, 밤손님을 반쯤 다친 몸에 엽전 100닢으로 세운 뒤 i 번째 말을 고른다 */
function pick(s: EventSpec, i: number, seed: string, o: PickOpts = {}): { run: Run; before: Before; gains: RunGain[]; after: string | null } {
  const run = mapRun(o.act ?? s.acts[0]!, seed);
  openEvent(run, s.id);
  const p = run.world.players[0]!;
  p.hp = Math.round(p.maxHp * (o.hp ?? 0.5));
  p.coins = o.coins ?? 100;
  const before = snapshot(run);
  expect(run.eventChoose(i)).toBe(true);
  const offer = run.offer;
  if (offer === null || offer.kind !== 'event') throw new Error('사건 고르기가 아니다');
  expect(offer.resolved).toBe(i);
  return { run, before, gains: offer.gains ?? [], after: offer.after?.ko ?? null };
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
 * 고른 뒤 밤손님과 판에 실제로 일어난 일이 펴진 결과(plain)와 맞는가. 결과는 적힌 차례대로 든다.
 * cost 는 고를 때 빠진다. 싸움은 사건을 닫은 뒤(eventDone) 선다.
 */
function expectApplied(run: Run, before: Before, cost: number, plain: PlainOutcome[], gains: RunGain[]): void {
  const p = run.world.players[0]!;
  // 펴진 결과가 그대로, 같은 차례로 들었다 (패가 떨어져 엽전으로 갈음되거나, 연장 대신 재주가 오르지 않았다)
  expect(gains.map((g) => g.type)).toEqual(plain.map((o) => o.type));

  // 밤손님의 몸을 결과의 차례대로 따라 셈한다
  let hp = before.hp;
  let maxHp = before.maxHp;
  let coins = before.coins - cost;
  let feathers = before.feathers;
  let skillUps = 0;
  let weaponUps = 0;
  let fight: { elite: boolean; enemy?: string } | null = null;
  const stats = new Map([...before.stats].map(([k, v]) => [k, { ...v }]));
  const gotCards = new Map<string, number>();
  const notes: string[] = [];
  /** 최대 체력이 바뀌면 엔진(syncStats)은 오른 만큼 지금 체력도 올리고, 줄면 넘치는 만큼만 깎는다 */
  const syncMax = (): void => {
    const max = Math.max(1, Math.round(valueOf(stats.get('maxHp')!)));
    if (max > maxHp) hp += max - maxHp;
    maxHp = max;
    if (hp > maxHp) hp = maxHp;
  };

  plain.forEach((o, k) => {
    const g = gains[k]!;
    switch (o.type) {
      case 'heal': {
        const n = Math.min(maxHp - hp, maxHp * o.pct);
        expect(g.type === 'heal' && g.n).toBe(Math.round(n));
        hp += n;
        break;
      }
      case 'hurt': {
        const n = Math.max(0, Math.min(Math.ceil(hp) - 1, Math.round(maxHp * o.pct)));
        expect(g.type === 'hurt' && g.n).toBe(n);
        hp -= n;
        break;
      }
      case 'maxHp':
        expect(g.type === 'maxHp' && g.n).toBe(o.add);
        stats.get('maxHp')!.add += o.add;
        syncMax();
        break;
      case 'coins': {
        const next = Math.max(0, coins + o.add);
        expect(g.type === 'coins' && g.n).toBe(next - coins);
        coins = next;
        break;
      }
      case 'feathers':
        expect(g.type === 'feathers' && g.n).toBe(o.add);
        feathers += o.add;
        break;
      case 'lore':
        expect(Lores.has(o.id)).toBe(true);
        expect(run.counter(`lore:${o.id}`)).toBe(1);
        break;
      case 'skillUp':
        expect(g.type).toBe('skillUp');
        skillUps++;
        break;
      case 'weaponUp':
        expect(g.type === 'weaponUp' && g.id).toBe(p.weapon.defId);
        weaponUps++;
        break;
      case 'card': {
        if (g.type !== 'card') throw new Error('패가 들지 않았다');
        const def = Cards.get(g.id);
        if (o.id !== undefined) expect(g.id).toBe(o.id);
        if (o.rank !== undefined) expect(def.rank).toBe(o.rank);
        if (o.suit !== undefined) expect(def.suit).toBe(o.suit);
        gotCards.set(g.id, (gotCards.get(g.id) ?? 0) + 1);
        break;
      }
      case 'mods':
        expect(g.type === 'mods' && g.note.ko).toBe(o.note.ko);
        for (const m of o.mods) {
          const s = stats.get(m.stat);
          if (s === undefined) throw new Error(`TOUCHED 에 없는 스탯: ${m.stat}`);
          s.add += m.add ?? 0;
          s.pct += m.pct ?? 0;
          s.mult *= m.mult ?? 1;
        }
        syncMax();
        notes.push(o.note.ko);
        break;
      case 'fight':
        expect(g.type === 'fight' && g.elite).toBe(o.elite === true || o.enemy !== undefined);
        fight = { elite: o.elite === true, enemy: o.enemy };
        break;
      default:
        throw new Error(`이 묶음이 쓰지 않는 결과: ${o.type}`);
    }
  });

  expect(p.maxHp).toBe(maxHp);
  expect(p.hp).toBeCloseTo(hp, 9);
  expect(p.coins).toBe(coins);
  expect(feathersOf(run)).toBe(feathers);
  // 덤은 셈식대로 스탯에 들었다
  for (const [id, s] of stats) expect(p.stats.get(id), id).toBeCloseTo(valueOf(s), 9);
  for (const n of notes) expect(run.notesOf(0).map((x) => x.ko)).toContain(n);
  if (notes.length === 0) expect(run.notesOf(0).length).toBe(0);
  // 받은 패는 받은 만큼 쌓였고, 받지 않은 패는 그대로다
  for (const [id, n] of gotCards) expect(p.cards.find((c) => c.defId === id)?.stacks ?? 0, id).toBe((before.cards.get(id) ?? 0) + n);
  if (gotCards.size === 0) expect(p.cards.length).toBe(before.cards.size);
  // 재주가 오른 만큼 재주 단계의 합이 늘고, 연장은 오른 만큼 오른다
  const sumBefore = [...before.skills.values()].reduce((a, b) => a + b, 0);
  const sumAfter = p.skills.reduce((a, sk) => a + sk.level, 0);
  expect(sumAfter - sumBefore).toBe(skillUps);
  expect(p.weapon.level).toBe(before.weapon + weaponUps);

  // 사건을 닫으면 싸움이 붙거나(그 경의 무리 · 정예 · 집어 부른 닭) 지도로 돌아간다
  expect(run.eventDone()).toBe(true);
  const f = fight as { elite: boolean; enemy?: string } | null;
  if (f === null) {
    expect(run.phase).toBe('map');
    return;
  }
  expect(run.phase).toBe('combat');
  const cs = run.world.spec!;
  if (f.enemy !== undefined || f.elite) {
    expect(cs.kind).toBe('hunt');
    if (f.enemy !== undefined) expect(cs.eliteId).toBe(f.enemy);
    else expect(Enemies.get(cs.eliteId!).tier).toBe('elite');
  } else {
    expect(cs.kind).toBe('fight');
    expect(cs.eliteId).toBeUndefined();
  }
}

/** 싸움터에 그 닭이 실제로 서는가 (20초 안에) */
function appears(run: Run, enemyId: string): boolean {
  for (let t = 0; t < 60 * 20; t++) {
    run.step([null]);
    if (run.world.enemies.some((e) => !e.dead && e.defId === enemyId)) return true;
  }
  return false;
}

/** 닭의 몸통 박치기 하나를 밤손님에게 넣고 깎인 체력을 잰다. 몸이 흘려 낼 수도 있으니(evade) 맞을 때까지 다시 친다 */
function landHit(run: Run, dmg: number): number {
  const p = run.world.players[0]!;
  for (let k = 0; k < 50; k++) {
    p.iframes = 0;
    const hp = p.hp;
    if (hurtPlayer(run.world, p, dmg, -1, null, p.x + 10, p.y, null, false, 'touch')) return hp - p.hp;
  }
  throw new Error('한 번도 맞지 않았다');
}

/** 싸움터의 과녁: 서 있기만 하고 쓰러지지 않는다 */
function target(e: Enemy): Enemy {
  holdStill(e);
  e.maxHp = 1e6;
  e.hp = 1e6;
  return e;
}

/** 연장 손잡이로 기본 피해 10을 한 번 넣고 들어간 피해를 잰다. critAdd 를 주지 않으면 치명타 없이 친다 */
function strike(p: Player, e: Enemy, critAdd = -10): number {
  const hp = e.hp;
  playerCtx(p).hit(e, { damage: 10, noProc: true, critAdd });
  return hp - e.hp;
}

/** 견줄 판: 같은 씨앗으로 같은 경까지 와서 사건 없이 싸움에 든 밤손님 */
function control(act: number, seed: string): Run {
  const run = mapRun(act, seed);
  enterFight(run);
  return run;
}

/** 사냥을 끝까지 이긴다: 선 닭을 다 쓰러뜨리고 단계 올림은 대신 고른다. 뜬 사냥 보상을 돌려준다 */
function winHunt(run: Run): Offer {
  for (let t = 0; t < 60 * 30 && run.phase !== 'offer'; t++) {
    if (run.phase === 'combat') {
      killAll(run.world);
      run.step([null]);
    } else if (run.phase === 'levelup') pilotStep(run);
    else break;
  }
  const o = run.offer;
  if (o === null || o.kind !== 'reward') throw new Error(`사냥 보상이 뜨지 않았다: ${run.phase}`);
  return o;
}

// ── 시험 ────────────────────────────────────────────────────────────────────

describe('사건 ㄷ (EV3)', () => {
  it('열두 사건이 다 있고, 글 · 도안 · 경 · 무게 · 결과가 설계서와 같다', () => {
    expect(SPECS.length).toBe(12);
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

  it('사건마다 엽전 없이 고를 말이 있고, 셋은 서로 다른 것을 주며, 귀띔에는 숫자가 없다 (story.md §0 · §3.0)', () => {
    for (const s of SPECS) {
      const d = Events.get(s.id);
      expect(d.choices.some((c) => (c.cost ?? 0) === 0), s.id).toBe(true);
      const kinds = d.choices.map((c) => JSON.stringify(c.outcome));
      expect(new Set(kinds).size, s.id).toBe(3);
      for (const c of d.choices) {
        expect(/[0-9]/.test(c.hint?.ko ?? ''), `${s.id} ${c.label.ko}`).toBe(false);
        // 고를 말은 마침표 없이, 귀띔과 뒷말은 마침표로 끝난다
        expect(c.label.ko.endsWith('.'), `${s.id} ${c.label.ko}`).toBe(false);
        expect(c.hint?.ko.endsWith('.'), `${s.id} ${c.label.ko}`).toBe(true);
        expect(c.after?.ko.endsWith('.'), `${s.id} ${c.label.ko}`).toBe(true);
      }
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

  it('가리키는 도감 · 닭이 등록되어 있고, 도감 조각은 그 사건의 카운터로 열린다', () => {
    for (const id of ['l.26.ttatteuthanal', 'l.27.jultak', 'l.31.geumgwe', 'l.32.jokbo', 'l.34.megigo', 'l.35.dwicheogim', 'l.36.haekkeopdegi']) {
      expect(Lores.has(id), id).toBe(true);
      expect(Lores.get(id).when, id).toEqual({ counter: `lore:${id}`, gte: 1 });
    }
    // 병아리를 세 번 쪼아 주면 굴에 병아리가 산다 (도감 「굴의 병아리」)
    expect(Lores.get('l.28.gulbyeongari').when).toEqual({ counter: 'lore:l.27.jultak', gte: 3 });
    // 집어 부르는 두 닭은 사경의 정예다
    expect(Enemies.get('geumgwejigi').tier).toBe('elite');
    expect(Enemies.get('hunjang').tier).toBe('elite');
  });

  it('광은 금궤에서만 나오고, 큰 깃털의 20닢이 사건이 주는 깃털 가운데 가장 크다 (§3.0 눈금)', () => {
    const flat = (outs: readonly EventOutcome[]): EventOutcome[] =>
      outs.flatMap((o) => (o.type === 'chance' ? [o, ...flat(o.win), ...flat(o.lose)] : [o]));
    let top = { id: '', n: 0 };
    for (const d of Events.all()) {
      for (const c of d.choices) {
        for (const o of flat(c.outcome)) {
          if (o.type === 'card' && o.rank === 'gwang') expect(d.id).toBe('geumgwe');
          if (o.type === 'feathers' && o.add >= top.n) top = top.n === o.add ? { id: `${top.id},${d.id}`, n: o.add } : { id: d.id, n: o.add };
        }
      }
    }
    expect(top).toEqual({ id: 'keungit', n: 20 });
    // 금궤는 드물다: 이 묶음에서 가장 낮은 무게
    for (const s of SPECS) if (s.id !== 'geumgwe') expect(Events.get(s.id).weight ?? 1).toBeGreaterThan(0.6);
  });

  it('노름의 확률이 설계서와 같다 (판 밖에서 4000번 굴린다)', () => {
    let seen = 0;
    for (const s of SPECS) {
      s.choices.forEach((c, i) => {
        const ch = c.outcome.find((o) => o.type === 'chance');
        if (ch === undefined || ch.type !== 'chance') return;
        seen++;
        const choice = Events.get(s.id).choices[i]!;
        const winTypes = expand(c.outcome, true)
          .map((o) => o.type)
          .join(',');
        let wins = 0;
        const N = 4000;
        for (let k = 0; k < N; k++) {
          if (
            rollOutcomes(choice.outcome, new Rng(`ev3/${s.id}/${k}`))
              .map((o) => o.type)
              .join(',') === winTypes
          )
            wins++;
        }
        expect(Math.abs(wins / N - ch.p), `${s.id}[${i}] ${wins / N}`).toBeLessThan(0.035);
      });
    }
    expect(seen).toBe(2);
  });

  for (const s of SPECS) {
    describe(`${s.id} 「${s.title}」`, () => {
      s.choices.forEach((c, i) => {
        if (!hasChance(c.outcome)) {
          it(`${i + 1}. ${c.label}`, () => {
            const { run, before, gains, after } = pick(s, i, `ev3/${s.id}/${i}`);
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
            const { run, before, gains, after } = pick(s, i, `ev3/${s.id}/${i}/${k}`);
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

  it('튀김옷을 입으면 싸움에서 맞는 피해가 실제로 1.5 준다 (최소 1은 들어온다)', () => {
    const { run } = pick(spec('twigimot'), 0, 'ev3/twigimot/armor');
    expect(run.eventDone()).toBe(true);
    enterFight(run);
    for (let t = 0; t < 10; t++) run.step([null]);
    const p = run.world.players[0]!;
    p.hp = p.maxHp;
    expect(landHit(run, 10)).toBeCloseTo(8.5, 9);
    expect(landHit(run, 2)).toBeCloseTo(1, 9);
  });

  it('품은 알은 싸움 동안 1초에 체력 0.3을 채운다', () => {
    const { run } = pick(spec('ttatteuthanal'), 0, 'ev3/ttatteuthanal/regen');
    expect(run.eventDone()).toBe(true);
    enterFight(run);
    const p = run.world.players[0]!;
    expect(p.stats.get('regen')).toBeCloseTo(sheet(p).getBase('regen') + 0.3, 9);
    p.hp = Math.round(p.maxHp / 2);
    const hp0 = p.hp;
    const taken0 = p.damageTaken;
    const t0 = run.world.time;
    for (let t = 0; t < 120; t++) run.step([null]);
    // 그동안 맞지 않았으니 오른 만큼이 전부 알의 몫이다
    expect(p.damageTaken).toBe(taken0);
    const dt = run.world.time - t0;
    expect(dt).toBeGreaterThan(1.5);
    expect(p.hp - hp0).toBeCloseTo(p.stats.get('regen') * dt, 3);
  });

  it('품은 알 · 튀김옷 · 큰 깃털은 다음 싸움에서 걸음을 실제로 무겁게 한다 (판 끝까지 가는 덤)', () => {
    for (const [id, i, pct] of [
      ['ttatteuthanal', 0, -0.03],
      ['twigimot', 0, -0.04],
      ['keungit', 1, -0.05],
    ] as const) {
      const s = spec(id);
      const run = mapRun(s.acts[0]!, `ev3/${id}/slow`);
      const speed0 = run.world.players[0]!.stats.get('moveSpeed');
      openEvent(run, id);
      expect(run.eventChoose(i)).toBe(true);
      expect(run.eventDone()).toBe(true);
      enterFight(run);
      // 새로 선 싸움터의 밤손님: 같은 밤손님의 걸음(덤 없이)에 비율만큼 준다
      const p = run.world.players[0]!;
      expect(p.stats.get('moveSpeed'), id).toBeCloseTo(speed0 * (1 + pct), 9);
      // 오른쪽으로 걸으면 걸음도 그만큼 준다 (발을 뗀 뒤 0.3초는 빼고 0.5초를 잰다)
      const right = input({ mx: 1, aim: 0 });
      for (let t = 0; t < 18; t++) run.step([right]);
      const x0 = p.x;
      const t0 = run.world.time;
      for (let t = 0; t < 30; t++) run.step([right]);
      const walked = (p.x - x0) / (run.world.time - t0);
      expect(walked / speed0, id).toBeCloseTo(1 + pct, 2);
    }
  });

  it('족보에 이름을 올리려면 엽전 35닢이 있어야 하고, 올리면 대장닭 피해가 판 끝까지 간다', () => {
    const run = mapRun(4, 'ev3/jokbo/cost');
    openEvent(run, 'jokbo');
    const p = run.world.players[0]!;
    p.coins = 34;
    expect(run.eventChoose(0)).toBe(false);
    p.coins = 35;
    expect(run.eventChoose(0)).toBe(true);
    expect(p.coins).toBe(0);
    expect(p.stats.get('dmgVsLeader')).toBeCloseTo(1.15, 9);
    expect(run.eventDone()).toBe(true);
    jumpAct(run, 5);
    expect(run.act).toBe(5);
    expect(run.world.players[0]!.stats.get('dmgVsLeader')).toBeCloseTo(1.15, 9);
    expect(run.notesOf(0).map((n) => n.ko)).toEqual(['서열 끝자리. 대장닭·우두머리 피해 +15%']);
  });

  it('성난 얼굴은 꽉 찬 몸에서도 최대 체력을 10 깎고, 깎인 채로 다음 경에 간다', () => {
    const { run, before } = pick(spec('geoul'), 1, 'ev3/geoul/full', { hp: 1 });
    const p = run.world.players[0]!;
    expect(p.maxHp).toBe(before.maxHp - 10);
    expect(p.hp).toBe(p.maxHp);
    const dmg = before.stats.get('damage')!;
    expect(p.stats.get('damage')).toBeCloseTo(valueOf({ ...dmg, pct: dmg.pct + 0.1 }), 9);
    expect(run.eventDone()).toBe(true);
    jumpAct(run, 4);
    expect(run.world.players[0]!.maxHp).toBe(before.maxHp - 10);
  });

  it('암 쪽 길의 알 값은 주머니가 비었으면 공짜다', () => {
    const { run, before, gains } = pick(spec('gambyeoldae'), 1, 'ev3/gambyeoldae/empty', { coins: 0 });
    const p = run.world.players[0]!;
    expect(p.coins).toBe(0);
    expect(p.maxHp).toBe(before.maxHp + 12);
    expect(gains).toEqual([
      { type: 'maxHp', n: 12 },
      { type: 'coins', n: 0 },
    ]);
  });

  it('금궤의 뚜껑: 광이 들었거나, 금궤지기가 싸움터에 선다', () => {
    const s = spec('geumgwe');
    let gwang = false;
    let keeper = false;
    for (let k = 0; k < 40 && !(gwang && keeper); k++) {
      const { run, gains } = pick(s, 0, `ev3/geumgwe/lid/${k}`);
      const g = gains[0]!;
      if (g.type === 'card') {
        expect(Cards.get(g.id).rank).toBe('gwang');
        expect(run.world.players[0]!.cards.some((c) => c.defId === g.id)).toBe(true);
        gwang = true;
        continue;
      }
      if (keeper) continue;
      expect(g).toEqual({ type: 'fight', elite: true });
      expect(run.eventDone()).toBe(true);
      expect(run.world.spec?.kind).toBe('hunt');
      expect(run.world.spec?.eliteId).toBe('geumgwejigi');
      expect(appears(run, 'geumgwejigi')).toBe(true);
      keeper = true;
    }
    expect({ gwang, keeper }).toEqual({ gwang: true, keeper: true });
  });

  it('회초리를 훔치면 훈장이 학동을 거느리고 싸움터에 선다', () => {
    const { run, gains } = pick(spec('seodang'), 1, 'ev3/seodang/hunjang');
    expect(gains.map((g) => g.type)).toEqual(['weaponUp', 'fight']);
    expect(run.eventDone()).toBe(true);
    expect(run.world.spec?.eliteId).toBe('hunjang');
    expect(appears(run, 'hunjang')).toBe(true);
  });

  it('병아리를 쪼아 줄 때마다 줄탁 카운터가 하나씩 오른다 (판 셋이면 굴의 병아리가 열릴 만큼)', () => {
    let total = 0;
    for (let k = 0; k < 3; k++) {
      const { run } = pick(spec('jultak'), 0, `ev3/jultak/thrice/${k}`);
      total += run.counter('lore:l.27.jultak');
    }
    expect(total).toBe(3);
    // 덮어 주거나 들고 가면 오르지 않는다
    for (const i of [1, 2]) expect(pick(spec('jultak'), i, `ev3/jultak/other/${i}`).run.counter('lore:l.27.jultak')).toBe(0);
  });

  it('기름 솥을 걷어차면 불 피 패 두 장을 쥔 채로 무리와 싸운다', () => {
    const { run, gains } = pick(spec('twigimot'), 2, 'ev3/twigimot/kick');
    const got = gains.filter((g): g is { type: 'card'; id: string } => g.type === 'card');
    expect(got.length).toBe(2);
    for (const g of got) {
      const d = Cards.get(g.id);
      expect([d.rank, d.suit]).toEqual(['pi', 'fire']);
    }
    expect(run.eventDone()).toBe(true);
    expect(run.world.spec?.kind).toBe('fight');
    // 받은 패를 바로 써 본다: 싸움이 서도 패는 쥐고 있다
    const p = run.world.players[0]!;
    for (const g of got) expect(p.cards.some((c) => c.defId === g.id)).toBe(true);
  });
});

describe('사건 ㄷ (EV3): 고른 것이 다음 싸움에서 일을 한다', () => {
  it('성난 얼굴 · 덜어 온 빛: 다음 싸움에서 같은 닭에게 들어가는 피해가 10% 는다', () => {
    const angry = pick(spec('geoul'), 1, 'ev3/fight/dmg').run;
    expect(angry.eventDone()).toBe(true);
    enterFight(angry);
    // 빛을 덜어 가면 닭이 깨서 싸움이 곧장 선다
    const light = pick(spec('ppuriteum'), 2, 'ev3/fight/dmg').run;
    expect(light.eventDone()).toBe(true);
    expect(light.phase).toBe('combat');
    for (const [run, act] of [
      [angry, 3],
      [light, 5],
    ] as const) {
      const base = control(act, 'ev3/fight/dmg');
      const p = run.world.players[0]!;
      const q = base.world.players[0]!;
      const got = strike(p, target(spawnTestEnemy(run.world, 'tojongdak', p.x + 300, p.y)));
      expect(got).toBeGreaterThan(0);
      expect(got / strike(q, target(spawnTestEnemy(base.world, 'tojongdak', q.x + 300, q.y)))).toBeCloseTo(1.1, 6);
    }
  });

  it('족보 끝자리: 다음 싸움에서 대장닭이 졸개보다 15% 더 아프게 맞는다 (이름을 올리지 않으면 같다)', () => {
    const run = mapRun(4, 'ev3/fight/leader');
    openEvent(run, 'jokbo');
    run.world.players[0]!.coins = 35;
    expect(run.eventChoose(0)).toBe(true);
    expect(run.eventDone()).toBe(true);
    enterFight(run);
    const ratio = (r: Run): number => {
      const p = r.world.players[0]!;
      const flock = spawnTestFlock(r.world, [{ enemy: 'tojongdak', count: 3 }], p.x + 300, p.y);
      const head = flock.find((e) => e.leader);
      const tail = flock.find((e) => !e.leader);
      if (head === undefined || tail === undefined) throw new Error('대장과 졸개가 갈리지 않았다');
      return strike(p, target(head)) / strike(p, target(tail));
    };
    expect(ratio(run)).toBeCloseTo(1.15, 6);
    expect(ratio(control(4, 'ev3/fight/leader'))).toBeCloseTo(1, 6);
  });

  it('해 껍데기를 쥐면 다음 싸움에서 치명타가 6%쯤 더 터진다', () => {
    const { run } = pick(spec('haejogak'), 0, 'ev3/fight/crit');
    expect(run.eventDone()).toBe(true);
    enterFight(run);
    const rate = (r: Run): number => {
      const p = r.world.players[0]!;
      const e = target(spawnTestEnemy(r.world, 'tojongdak', p.x + 300, p.y));
      const plain = strike(p, e);
      const N = 4000;
      let crits = 0;
      for (let k = 0; k < N; k++) if (strike(p, e, 0) > plain * 1.01) crits++;
      return crits / N;
    };
    const more = rate(run) - rate(control(5, 'ev3/fight/crit'));
    expect(more).toBeGreaterThan(0.04);
    expect(more).toBeLessThan(0.08);
  });

  it('웃는 얼굴의 운은 다음 고르기에서 높은 급 패를 더 끌어오고, 까치(패)의 운과 더해진다', () => {
    const { run } = pick(spec('geoul'), 0, 'ev3/fight/luck');
    expect(run.eventDone()).toBe(true);
    enterFight(run);
    const p = run.world.players[0]!;
    const q = control(3, 'ev3/fight/luck').world.players[0]!;
    /** 사냥 보상의 급 굴림을 3000번 해서 열끗 · 광이 나온 몫 */
    const high = (pl: Player): number => {
      const ctx = { rng: new Rng('ev3/luck'), unlocked: new Set<string>(), banished: new Set<string>(), act: 3, mods: baseRunMods() };
      const N = 3000;
      let n = 0;
      for (let k = 0; k < N; k++) {
        const c = rollCard(pl, ctx, ODDS_HUNT, new Set());
        if (c !== null && (c.rank === 'kkut' || c.rank === 'gwang')) n++;
      }
      return n / N;
    };
    expect(p.stats.get('luck')).toBeCloseTo(q.stats.get('luck') + 0.3, 9);
    const smile = high(p);
    expect(smile).toBeGreaterThan(high(q) + 0.015);
    expect(giveCard(p, 'kkachi')).toBe(true);
    expect(p.stats.get('luck')).toBeCloseTo(q.stats.get('luck') + 0.5, 9);
    expect(high(p)).toBeGreaterThan(smile);
  });

  it('족보를 들고 뛰거나 새치기하면 그 경의 이름난 닭이 서고, 잡으면 사냥 보상이 뜬다 (받은 열끗은 쥔 채로)', () => {
    for (const [id, i] of [
      ['jokbo', 2],
      ['uljul', 1],
    ] as const) {
      const { run, gains } = pick(spec(id), i, `ev3/fight/hunt/${id}`);
      const card = gains.find((g) => g.type === 'card');
      if (card === undefined || card.type !== 'card') throw new Error(`${id}: 패가 들지 않았다`);
      expect(Cards.get(card.id).rank).toBe('kkut');
      expect(run.eventDone()).toBe(true);
      const cs = run.world.spec!;
      expect(cs.kind, id).toBe('hunt');
      expect(Biomes.get(cs.biomeId).elites, id).toContain(cs.eliteId);
      run.world.players[0]!.hp = run.world.players[0]!.maxHp;
      expect(appears(run, cs.eliteId!), id).toBe(true);
      const o = winHunt(run);
      expect(o.kind === 'reward' && o.from, id).toBe('hunt');
      expect(
        run.world.players[0]!.cards.some((c) => c.defId === card.id),
        id,
      ).toBe(true);
    }
  });

  it('회초리를 훔치면 오른 연장으로 훈장과 싸우고, 잡으면 사냥 보상이 뜬다', () => {
    const { run, before } = pick(spec('seodang'), 1, 'ev3/fight/hunjang');
    expect(run.eventDone()).toBe(true);
    run.world.players[0]!.hp = run.world.players[0]!.maxHp;
    expect(appears(run, 'hunjang')).toBe(true);
    // 훈장 앞에 선 연장은 오른 단계다 (잡은 뒤의 단계 올림은 연장을 더 올릴 수도 있다)
    expect(run.world.players[0]!.weapon.level).toBe(before.weapon + 1);
    const o = winHunt(run);
    expect(o.kind === 'reward' && o.from).toBe('hunt');
  });

  it('손을 덴 체력과 깎은 깃대(연장)는 다음 싸움까지 그대로 간다', () => {
    const burnt = pick(spec('haejogak'), 0, 'ev3/fight/carry', { hp: 1 });
    const hp = burnt.run.world.players[0]!.hp;
    expect(hp).toBeLessThan(burnt.before.hp);
    expect(burnt.run.eventDone()).toBe(true);
    enterFight(burnt.run);
    expect(burnt.run.world.players[0]!.hp).toBe(hp);
    const shaft = pick(spec('keungit'), 2, 'ev3/fight/carry');
    expect(shaft.run.eventDone()).toBe(true);
    enterFight(shaft.run);
    expect(shaft.run.world.players[0]!.weapon.level).toBe(shaft.before.weapon + 1);
  });

  it('큰 깃털의 20닢과 줄탁 카운터는 판이 끝나면 판 결과에 실려 굴로 간다', () => {
    const drag = pick(spec('keungit'), 1, 'ev3/result').run;
    const rest = pick(spec('keungit'), 0, 'ev3/result').run;
    drag.abandon();
    rest.abandon();
    expect(drag.result!.feathers - rest.result!.feathers).toBe(20);
    const peck = pick(spec('jultak'), 0, 'ev3/result').run;
    peck.abandon();
    expect(peck.result!.counters['lore:l.27.jultak']).toBe(1);
    expect(rest.result!.counters['lore:l.27.jultak']).toBeUndefined();
  });
});

describe('사건 ㄷ (EV3): 다른 콘텐츠와 함께', () => {
  it('튀김옷은 핫바지(패)와 겹친다: 받는 피해 -3, 걸음 -9%, 그래도 최소 1은 들어온다', () => {
    const { run, before } = pick(spec('twigimot'), 0, 'ev3/mix/hatbaji');
    expect(run.eventDone()).toBe(true);
    enterFight(run);
    const p = run.world.players[0]!;
    expect(giveCard(p, 'hatbaji')).toBe(true);
    p.hp = p.maxHp;
    expect(landHit(run, 10)).toBeCloseTo(7, 9);
    expect(landHit(run, 3)).toBeCloseTo(1, 9);
    const ms = before.stats.get('moveSpeed')!;
    expect(p.stats.get('moveSpeed')).toBeCloseTo(valueOf({ ...ms, pct: ms.pct - 0.09 }), 9);
    expect(run.notesOf(0).map((n) => n.ko)).toEqual(['튀김옷. 받는 피해 -1.5, 이동 속도 -4%']);
  });

  it('이경의 튀김옷과 삼경의 품은 알을 한 판에 고르면 둘 다 판 끝까지 가고, 다음 싸움에서 함께 일한다', () => {
    const run = mapRun(2, 'ev3/mix/two');
    const base = sheet(run.world.players[0]!);
    const ms0 = partsOf(run.world.players[0]!, 'moveSpeed');
    openEvent(run, 'twigimot');
    expect(run.eventChoose(0)).toBe(true);
    expect(run.eventDone()).toBe(true);
    jumpAct(run, 3);
    expect(run.act).toBe(3);
    openEvent(run, 'ttatteuthanal');
    expect(run.eventChoose(0)).toBe(true);
    expect(run.eventDone()).toBe(true);
    enterFight(run);
    const p = run.world.players[0]!;
    expect(run.notesOf(0).map((n) => n.ko)).toEqual(['튀김옷. 받는 피해 -1.5, 이동 속도 -4%', '품은 알. 1초에 체력 +0.3, 이동 속도 -3%']);
    expect(p.stats.get('moveSpeed')).toBeCloseTo(valueOf({ ...ms0, pct: ms0.pct - 0.07 }), 9);
    expect(p.stats.get('regen')).toBeCloseTo(base.getBase('regen') + 0.3, 9);
    p.hp = Math.round(p.maxHp / 2);
    expect(landHit(run, 10)).toBeCloseTo(8.5, 9);
    const hp0 = p.hp;
    const t0 = run.world.time;
    const taken0 = p.damageTaken;
    for (let t = 0; t < 120; t++) run.step([null]);
    expect(p.damageTaken).toBe(taken0);
    expect(p.hp - hp0).toBeCloseTo(0.3 * (run.world.time - t0), 3);
  });
});
