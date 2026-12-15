/**
 * 규칙 깃발 시험(flags.test.ts) 전용 콘텐츠. _defs.ts 의 시험 콘텐츠 위에 얹는다. id 는 't.f.' 로 시작한다.
 * 첫닭 흉내 · 우두머리 호위가 건너뛰는 우두머리를 보려고 'cheotdak' · 'eomi' 라는 이름의 시험 우두머리도 여기 둔다
 * (등록소는 시험 파일마다 따로라 실제 콘텐츠와 부딪치지 않는다).
 */
import './_defs';
import { defineBiome, defineBoss, defineEnemy, defineSkill } from '@/sim/registry';
import type { ChickenLook } from '@/render/look';
import type { BossCtx, BossDef, Script } from '@/sim/types';

const LOOK: ChickenLook = { body: 'hen', size: 28, palette: { body: '#c8b79a' } };
const ICON = { motif: 'test' };
const T = (ko: string): { ko: string } => ({ ko });
const LEVELS = [{ desc: T('둘') }, { desc: T('셋') }, { desc: T('넷') }, { desc: T('다섯') }] as [
  { desc: { ko: string } },
  { desc: { ko: string } },
  { desc: { ko: string } },
  { desc: { ko: string } },
];

/** 시험이 들여다보는 장부 */
export const flags = {
  events: [] as string[],
  /** 꼭두각시 우두머리가 한 번 돌릴 무늬 */
  bossRun: null as ((ctx: BossCtx) => Script) | null,
  reset(): void {
    this.events.length = 0;
    this.bossRun = null;
  },
  count(name: string): number {
    return this.events.filter((e) => e === name).length;
  },
};

// ── 재주 ────────────────────────────────────────────────────────────────────
defineSkill({
  id: 't.f.bell',
  name: T('종'),
  desc: T('친 때를 적는다.'),
  element: 'moon',
  icon: ICON,
  cooldown: 3,
  levels: LEVELS,
  cast(ctx) {
    flags.events.push(`bell@${ctx.time.toFixed(2)}`);
  },
});

// ── 닭 ──────────────────────────────────────────────────────────────────────
const base = { blurb: T('시험용 닭이다.'), look: LOOK, radius: 12, xp: 1 };
/** 서자마자 우는 닭. 1초를 모아 둘레 200 에 20 */
defineEnemy({
  ...base,
  id: 't.f.crier',
  name: T('곧 우는 닭'),
  tier: 'grunt',
  hp: 80,
  speed: 0,
  touch: 0,
  move: { kind: 'static' },
  attacks: [{ kind: 'crow', cooldown: 30, warmup: 0, windup: 0.35, charge: 1, radius: 200, damage: 20, buff: 0 }],
});
defineEnemy({ ...base, id: 't.f.heavy', name: T('무거운 닭'), tier: 'heavy', hp: 150, speed: 30, touch: 5, move: { kind: 'chase' } });
defineEnemy({ ...base, id: 't.f.small', name: T('작은 졸개'), tier: 'fodder', hp: 10, speed: 40, touch: 5, radius: 8, move: { kind: 'chase' } });

// ── 우두머리 ────────────────────────────────────────────────────────────────
/** 아무것도 쏘지 않는 우두머리: 무늬 하나가 0.5초 동안 서 있기만 한다. flags.bossRun 이 있으면 그것을 한 번 돌린다 */
function idleBoss(id: string, name: string): BossDef {
  return {
    id,
    name: T(name),
    title: T('시험의 허수'),
    act: 0,
    look: { ...LOOK, size: 120 },
    hp: 5000,
    speed: 0,
    radius: 40,
    touch: 0,
    bar: { paper: '#eee', ink: '#a00', seal: '試', edge: 'ink' },
    phases: [
      {
        until: 0,
        patterns: [
          {
            id: 'stand',
            *run(ctx) {
              flags.events.push('stand');
              if (flags.bossRun !== null) {
                const run = flags.bossRun;
                flags.bossRun = null;
                yield* run(ctx);
              } else {
                yield 0.5;
              }
            },
          },
        ],
        rest: [0.2, 0.2],
        move: { kind: 'static' },
      },
    ],
    intro: [T('허수가 선다.')],
    blurb: T('서 있기만 한다.'),
  };
}
defineBoss(idleBoss('t.f.idle', '허수 우두머리'));
defineBoss(idleBoss('cheotdak', '시험 첫닭'));
defineBoss(idleBoss('eomi', '시험 어미'));

// ── 경 ──────────────────────────────────────────────────────────────────────
/** 급과 체력이 고루 섞인 마당: 뒤집힌 서열이 줄 세우는 것을 본다 */
defineBiome({
  id: 't.f.mixed',
  act: 1,
  name: T('섞인 마당'),
  place: T('시험장'),
  ground: 'test',
  ambient: { night: '#000', fog: '#111', light: '#fff' },
  props: [],
  spawns: [
    { enemy: 't.f.heavy', cost: 5, weight: 1, role: 'leader' },
    { enemy: 't.leader', cost: 3, weight: 1 },
    { enemy: 't.minion', cost: 1, weight: 1, role: 'minion' },
    { enemy: 't.f.small', cost: 1, weight: 1, role: 'minion' },
    { enemy: 't.chick', cost: 1, weight: 1, role: 'minion' },
  ],
  elites: ['t.elite'],
  bosses: ['t.f.idle'],
  arena: { w: [1400, 1400], h: [1000, 1000] },
  jangdan: 0,
});
