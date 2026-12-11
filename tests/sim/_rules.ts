/**
 * 엔진 규칙 시험(rules.test.ts) 전용 콘텐츠. _defs.ts 의 시험 콘텐츠 위에 얹는다. id 는 전부 't.r.' 으로 시작한다.
 * 다른 시험 파일은 이 파일을 싣지 않는다 — 등록소가 시험 파일마다 따로라 서로 흔들리지 않는다.
 */
import './_defs';
import { defineAffix, defineBiome, defineBoss, defineCard, defineEnemy, defineProp, defineSkill, defineWeapon } from '@/sim/registry';
import type { ChickenLook } from '@/render/look';
import type { BossCtx, HitFrom, Script } from '@/sim/types';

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
export const rules = {
  /** 막기가 불린 차례와 받은 온 자리 */
  guards: [] as Array<{ who: string; from: HitFrom | undefined }>,
  /** 우두머리 막기가 곱하는 배율 */
  bossGuardMul: 1,
  /** 꼭두각시 우두머리가 한 번 돌릴 무늬 */
  bossRun: null as ((ctx: BossCtx) => Script) | null,
  events: [] as string[],
  reset(): void {
    this.guards.length = 0;
    this.bossGuardMul = 1;
    this.bossRun = null;
    this.events.length = 0;
  },
};

const copyFrom = (from: HitFrom | undefined): HitFrom | undefined => (from === undefined ? undefined : { x: from.x, y: from.y, dir: from.dir });

// ── 연장 · 재주 · 패 ────────────────────────────────────────────────────────
defineWeapon({
  id: 't.r.bow',
  name: T('단계 활'),
  desc: T('단계가 오르면 빨리 모은다.'),
  element: 'phys',
  icon: ICON,
  held: 'test',
  rate: 2,
  mode: 'charge',
  chargeTime: 0.6,
  chargeTimeAt: (level) => 0.6 / level,
  levels: LEVELS,
  fire(ctx, ev) {
    rules.events.push(`bow.fire:${ctx.player.weapon.charge.toFixed(2)}`);
    ctx.shoot({ proj: 't.shot', angle: ev.angle, speed: 700, damage: 10 });
  },
});
defineSkill({
  id: 't.r.ready',
  name: T('되돌리기'),
  desc: T('제 재사용 대기를 줄인다.'),
  element: 'phys',
  icon: ICON,
  cooldown: 6,
  levels: LEVELS,
  cast() {
    rules.events.push('ready.cast');
  },
});
defineCard({
  id: 't.r.meter',
  name: T('눈금 패'),
  desc: T('머리 위에 눈금을 띄운다.'),
  suit: 'luck',
  rank: 'pi',
  icon: ICON,
  hooks: {
    onAcquire(ctx) {
      ctx.gauge('stack', { value: 1, max: 3 });
    },
  },
});

// ── 닭 ──────────────────────────────────────────────────────────────────────
const base = { blurb: T('시험용 닭이다.'), look: LOOK, radius: 12, xp: 1 };
defineEnemy({
  ...base,
  id: 't.r.rammer',
  name: T('들이받는 닭'),
  tier: 'grunt',
  hp: 200,
  speed: 0,
  touch: 10,
  move: { kind: 'static' },
  attacks: [{ kind: 'charge', cooldown: 30, warmup: 0, windup: 0.5, speed: 500, dist: 400, damage: 15, range: [0, 400] }],
});
defineEnemy({
  ...base,
  id: 't.r.wide',
  name: T('넓은 닭'),
  tier: 'grunt',
  hp: 200,
  speed: 0,
  touch: 0,
  move: { kind: 'static' },
  attacks: [{ kind: 'charge', cooldown: 30, warmup: 0, windup: 0.5, speed: 500, dist: 400, damage: 15, width: 80, range: [0, 400] }],
});
defineEnemy({ ...base, id: 't.r.quiet', name: T('조용한 닭'), tier: 'grunt', hp: 10, speed: 0, touch: 0, move: { kind: 'static' }, quietDeath: true });
defineEnemy({
  ...base,
  id: 't.r.quietBurster',
  name: T('조용한 폭탄'),
  tier: 'grunt',
  hp: 30,
  speed: 60,
  touch: 0,
  move: { kind: 'chase' },
  quietDeath: true,
  attacks: [{ kind: 'burst', cooldown: 1, windup: 0.4, fuse: 0.3, radius: 50, damage: 5 }],
});
defineEnemy({
  ...base,
  id: 't.r.counter',
  name: T('세는 닭'),
  tier: 'grunt',
  hp: 50,
  speed: 0,
  touch: 0,
  move: { kind: 'static' },
  headNumber: 'n',
  onSpawn(e) {
    e.data.n = 3;
  },
});
defineEnemy({
  ...base,
  id: 't.r.shield',
  name: T('막는 닭'),
  tier: 'grunt',
  hp: 500,
  speed: 0,
  touch: 0,
  move: { kind: 'static' },
  guard(_e, damage, _by, _el, _w, from) {
    rules.guards.push({ who: 'enemy', from: copyFrom(from) });
    return damage;
  },
});
defineEnemy({ ...base, id: 't.r.heir', name: T('물려받을 닭'), tier: 'fodder', hp: 20, speed: 40, touch: 5, radius: 9, move: { kind: 'chase' } });
defineEnemy({
  ...base,
  id: 't.r.badScript',
  name: T('던지는 닭'),
  tier: 'grunt',
  hp: 100,
  speed: 0,
  touch: 0,
  move: { kind: 'static' },
  attacks: [
    {
      kind: 'script',
      cooldown: 30,
      warmup: 0,
      windup: 0.35,
      *run() {
        rules.events.push('bad.start');
        yield 0.1;
        throw new Error('시험: 일부러 던진다');
      },
    },
  ],
});
defineEnemy({
  ...base,
  id: 't.r.loopScript',
  name: T('안 끝나는 닭'),
  tier: 'grunt',
  hp: 100,
  speed: 0,
  touch: 0,
  move: { kind: 'static' },
  attacks: [
    {
      kind: 'script',
      cooldown: 30,
      warmup: 0,
      windup: 0.35,
      *run() {
        for (;;) yield 1;
      },
    },
  ],
});
defineAffix({
  id: 't.r.shell',
  name: T('껍질'),
  desc: T('막기 차례를 적는다.'),
  guard(_e, damage, _by, _el, _w, from) {
    rules.guards.push({ who: 'affix', from: copyFrom(from) });
    return damage;
  },
});

// ── 우두머리 ────────────────────────────────────────────────────────────────
const bossBase = {
  title: T('시험의 우두머리'),
  act: 0 as const,
  look: { ...LOOK, size: 120 },
  hp: 5000,
  speed: 100,
  radius: 40,
  bar: { paper: '#eee', ink: '#a00', seal: '試', edge: 'ink' as const },
  intro: [T('시험이 선다.')],
  blurb: T('시험용 우두머리다.'),
};
defineBoss({
  ...bossBase,
  id: 't.r.warden',
  name: T('문지기'),
  touch: 10,
  guard(_b, damage, _by, _el, _w, from) {
    rules.guards.push({ who: 'boss', from: copyFrom(from) });
    return damage * rules.bossGuardMul;
  },
  phases: [
    {
      until: 0,
      patterns: [
        {
          id: 'puppet',
          *run(ctx) {
            if (rules.bossRun !== null) {
              const run = rules.bossRun;
              rules.bossRun = null;
              yield* run(ctx);
              rules.events.push('warden.done');
            } else {
              yield 0.05;
            }
          },
        },
      ],
      rest: [0, 0],
      move: { kind: 'static' },
    },
  ],
});
defineBoss({
  ...bossBase,
  id: 't.r.badEnter',
  name: T('던지는 문'),
  touch: 0,
  phases: [
    {
      until: 0,
      *enter() {
        rules.events.push('badEnter.start');
        yield 0.1;
        throw new Error('시험: 들어서다 던진다');
      },
      patterns: [
        {
          id: 'mark',
          *run() {
            rules.events.push('badEnter.pattern');
            yield 0.1;
          },
        },
      ],
      rest: [0, 0],
      move: { kind: 'static' },
    },
  ],
});
defineBoss({
  ...bossBase,
  id: 't.r.stuckEnter',
  name: T('멈춘 문'),
  touch: 0,
  phases: [
    {
      until: 0,
      *enter() {
        for (;;) yield 1;
      },
      patterns: [
        {
          id: 'mark',
          *run() {
            rules.events.push('stuckEnter.pattern');
            yield 0.1;
          },
        },
      ],
      rest: [0, 0],
      move: { kind: 'static' },
    },
  ],
});

// ── 소품 · 경 ───────────────────────────────────────────────────────────────
defineProp({
  id: 't.r.barrel',
  name: T('기름통'),
  rig: 'test',
  r: 14,
  solid: true,
  hp: 10,
  burst: {
    radius: 90,
    enemyDamage: 40,
    playerDamage: 20,
    element: 'fire',
    zone: { shape: { kind: 'circle', r: 40 }, visual: 'fire', delay: 0.5, duration: 2, tick: 0.5, damage: 3 },
  },
  onBreak(prop) {
    rules.events.push(`break:${prop.defId}:${prop.id}`);
  },
});
defineBiome({
  id: 't.r.heirs',
  act: 1,
  name: T('후계 마당'),
  place: T('시험장'),
  ground: 'test',
  ambient: { night: '#000', fog: '#111', light: '#fff' },
  props: [],
  spawns: [
    { enemy: 't.leader', cost: 3, weight: 1, role: 'leader' },
    { enemy: 't.r.heir', cost: 1, weight: 1, role: 'minion', rank: 'heir' },
  ],
  elites: ['t.elite'],
  bosses: ['t.r.warden'],
  arena: { w: [1400, 1400], h: [1000, 1000] },
  jangdan: 0,
});
