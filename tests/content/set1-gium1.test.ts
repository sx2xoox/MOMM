/**
 * SET1 기운 족보 ㄱ 8 (docs/plan/cards.md §13 의 앞 여덟). 족보마다 작은 싸움을 세워 설계서가 적은 동작이 실제로 나는지 본다.
 * 앞쪽은 수를 재려고 시험용 밤손님 · 연장 · 닭(id 'set1t.')으로 직접 친다. 패는 족보를 세우는 데만 쓴다: 타격을 건드리지
 * 않는 패(스탯만 · 맞는 쪽만)를 골라 족보의 몫만 잴 수 있게 한다.
 * 「진짜 싸움」은 게임의 족제비 · 새총 · 쥐불놀이와 초경의 닭, 게임의 패(§18 의 조합)로 족보가 싸움에서 실제로 하는 일을 본다.
 * 거기서는 한 장 모자라 족보가 서지 않는 판을 같은 씨앗으로 함께 돌려, 족보가 아무 일도 안 하면 떨어지게 한다.
 * 「판과 굴」은 진짜 판(Run)에서 족보를 세우고 굴에 결과를 들여 업적과 잠긴 것이 실제로 풀리는지 본다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import type { ChickenLook } from '@/render/look';
import { P, SUIT_COLOR } from '@/render/palette';
import { createMeta, freshSave } from '@/meta';
import { settle, unlockedBy } from '@/meta/progress';
import { Achievements, Cards, defineCharacter, defineEnemy, defineWeapon, Sets, Weapons } from '@/sim/registry';
import { isOpen, Run } from '@/sim/run';
import type { SimPlayer } from '@/sim/internal';
import {
  countFx,
  enemyCtx,
  giveCard,
  holdStill,
  makeTestWorld,
  playerCtx,
  removeCard,
  removeSkill,
  runTicks,
  spawnTestEnemy,
  spawnTestFlock,
  testSpec,
} from '@/sim/testkit';
import type { TestLog } from '@/sim/testkit';
import type { CardRank, Enemy, FxEvent, Player, StatusApply } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';

// ── 시험용 밤손님 · 연장 · 닭 ─────────────────────────────────────────────
const T = (ko: string): { ko: string } => ({ ko });
const LOOK: ChickenLook = { body: 'hen', size: 28, palette: { body: '#c8b79a' } };
const ICON = { motif: 'question' };

defineWeapon({
  id: 'set1t.poke',
  name: T('찌르개'),
  desc: T('가까운 닭을 찌른다.'),
  element: 'phys',
  icon: ICON,
  held: 'saechong',
  rate: 4,
  levels: [{ desc: T('둘') }, { desc: T('셋') }, { desc: T('넷') }, { desc: T('다섯') }],
  fire(ctx) {
    const e = ctx.nearestEnemy(ctx.player.x, ctx.player.y, 900);
    if (e !== null) ctx.hit(e, { damage: 10 });
  },
});

defineCharacter({
  id: 'set1t.char',
  name: T('시험 손님'),
  epithet: T('시험용'),
  blurb: [T('시험한다.')],
  rig: 'jokjebi',
  base: { maxHp: 1000, moveSpeed: 200, critChance: 0 },
  weapon: 'set1t.poke',
  passive: { name: T('없음'), desc: T('없다.') },
  active: { name: T('없음'), desc: T('없다.'), cooldown: 99, icon: ICON, cast() {} },
  dash: { dist: 120, time: 0.2, iframes: 0.3, cooldown: 1, charges: 2 },
});

/** 길목에 들어설 때 패 · 족보보다 먼저 보호막을 두르는 시험용 밤손님(엔진은 길목마다 보호막을 0 으로 비운다) */
const WARDEN = { give: 0 };
defineCharacter({
  id: 'set1t.warden',
  name: T('방패 손님'),
  epithet: T('시험용'),
  blurb: [T('시험한다.')],
  rig: 'jokjebi',
  base: { maxHp: 1000, moveSpeed: 200, critChance: 0 },
  weapon: 'set1t.poke',
  passive: {
    name: T('방패'),
    desc: T('길목마다 보호막을 두른다.'),
    hooks: {
      onNodeEnter(ctx) {
        if (WARDEN.give > 0) ctx.addShield(WARDEN.give);
      },
    },
  },
  active: { name: T('없음'), desc: T('없다.'), cooldown: 99, icon: ICON, cast() {} },
  dash: { dist: 120, time: 0.2, iframes: 0.3, cooldown: 1, charges: 2 },
});

defineEnemy({
  id: 'set1t.dummy',
  name: T('허수'),
  blurb: T('시험용 닭이다.'),
  look: LOOK,
  tier: 'grunt',
  hp: 100,
  radius: 12,
  xp: 1,
  speed: 0,
  touch: 0,
  move: { kind: 'static' },
});

const ticks = (s: number): number => Math.round(s / DT);
const sim = (p: Player): SimPlayer => p as SimPlayer;

function setWorld(): { world: World; player: Player; log: TestLog } {
  const made = makeTestWorld({ charId: 'set1t.char' });
  // 길목 첫 지연이 지나게 조금 돌린다
  runTicks(made.world, 30);
  return made;
}

function dummy(world: World, x: number, y: number, hpMul = 1000, elite = false): Enemy {
  const e = spawnTestEnemy(world, 'set1t.dummy', x, y, { hpMul, elite });
  holdStill(e);
  return e;
}

/** 패를 몇 장씩 준다 */
function give(player: Player, cards: Array<[string, number]>): void {
  for (const [id, n] of cards) for (let i = 0; i < n; i++) giveCard(player, id);
}

/** 족보가 선 알림(다음 틱에 난다)을 흘려보내고 연출을 비운다 */
function settled(world: World): void {
  runTicks(world, 1);
  world.fx.length = 0;
}

/** 연출 가운데 그 꼴의 것들 */
const fxOf = (world: World, kind: string): FxEvent[] => world.fx.filter((f) => f.kind === kind);
/** 머리 위에 뜬 글 */
const texts = (world: World): string[] => fxOf(world, 'text').map((f) => f.str ?? '');
/** 울린 소리 */
const sounds = (world: World): string[] => fxOf(world, 'sfx').map((f) => f.str ?? '');

/** 한 대 쳐서 들어간 피해 */
function dealt(world: World, player: Player, e: Enemy, damage = 10): number {
  const hp = e.hp;
  playerCtx(player).hit(e, { damage });
  return hp - e.hp;
}

const burnT = (e: Enemy): number => {
  const s = e.statuses.burn;
  return s !== undefined && s.t > 0 ? s.t : 0;
};
const freezeT = (e: Enemy): number => {
  const s = e.statuses.freeze;
  return s !== undefined && s.t > 0 ? s.t : 0;
};
const poisonStacks = (e: Enemy): number => {
  const s = e.statuses.poison;
  return s !== undefined && s.t > 0 ? s.stacks : 0;
};

// 기운을 채우는 패: 타격에 끼어들지 않는다
const FIRE_FILL = 'maeunyeongi'; // 불 피. 맞는 피해만 줄인다
const FROST_FILL = 'eoreumjang'; // 서리 피. 서리 피해 스탯
const SHOCK_FILL = 'meokgureum'; // 벼락 피. 벼락 피해 스탯
const POISON_FILL = 'dokbeoseot'; // 독 피. 독 피해 스탯

describe('SET1 기운 족보 ㄱ: 정의', () => {
  const PLAN: Array<{ id: string; suit: string; count: number; name: string; desc: string; detail: string[] }> = [
    { id: 'heundeulgi', suit: 'fire', count: 3, name: '흔들기', desc: '불타는 닭이 더 아프게 맞는다.', detail: ['화상 걸린 닭에게 피해 +12%'] },
    {
      id: 'poktan',
      suit: 'fire',
      count: 6,
      name: '폭탄',
      desc: '불타는 닭이 열 마리가 되면 한꺼번에 터진다.',
      detail: ['닭마다 둘레 80에 최대 체력의 20%', '정예와 우두머리는 다섯 마리로 센다', '8초에 한 번'],
    },
    {
      id: 'gudeunja',
      suit: 'frost',
      count: 3,
      name: '굳은자',
      desc: '길목에 들어설 때 보호막을 두른다.',
      detail: ['보호막은 최대 체력의 20%', '남아 있던 보호막이 더 크면 그대로 둔다'],
    },
    { id: 'seutop', suit: 'frost', count: 6, name: '스톱', desc: '맞으면 둘레의 닭이 전부 얼어붙는다.', detail: ['둘레 500의 닭이 1.6초 언다', '12초에 한 번'] },
    { id: 'ttadak', suit: 'shock', count: 3, name: '따닥', desc: '치명타가 가끔 한 번 더 들어간다.', detail: ['25% 확률로 그 피해의 절반을 한 번 더'] },
    {
      id: 'sseurigo',
      suit: 'shock',
      count: 6,
      name: '쓰리고',
      desc: '닭을 쓰러뜨릴수록 손이 빨라진다.',
      detail: ['한 마리에 쏘는 속도 +2%, +40%까지', '3초 동안 못 쓰러뜨리면 처음부터'],
    },
    { id: 'ssangpi', suit: 'poison', count: 3, name: '쌍피', desc: '중독이 한 겹씩 더 쌓인다.', detail: ['중독을 걸 때마다 +1겹', '독 구름과 패가 거는 중독도 같다'] },
    { id: 'dokbak', suit: 'poison', count: 6, name: '독박', desc: '중독이 깊은 닭일수록 더 아프게 맞는다.', detail: ['중독 한 겹마다 받는 피해 +2%', '20겹이면 +40%'] },
  ];

  it('여덟이 설계서의 조건과 글 그대로 등록되어 있다', () => {
    for (const p of PLAN) {
      const d = Sets.get(p.id);
      expect(d.need, p.id).toEqual({ suit: p.suit, count: p.count });
      expect(d.name.ko, p.id).toBe(p.name);
      expect(d.desc.ko, p.id).toBe(p.desc);
      expect((d.detail ?? []).map((l) => l.ko), p.id).toEqual(p.detail);
    }
  });

  it('처음 여는 판에서도 설 수 있다: 잠기지 않은 그 기운의 패만으로 장수가 찬다', () => {
    const cap: Record<CardRank, number> = { pi: 5, tti: 3, kkut: 2, gwang: 1 };
    for (const p of PLAN) {
      const open = Cards.all().filter((c) => c.suit === p.suit && c.unlock === undefined && c.special !== true);
      const most = open.reduce((n, c) => n + (c.maxStacks ?? cap[c.rank]), 0);
      expect(most, p.id).toBeGreaterThanOrEqual(p.count);
    }
  });

  it('족보를 세운 판은 set:<id> 가 한 번 오르고, 그 수로 업적과 잠긴 것이 풀린다', () => {
    const { player, log } = setWorld();
    give(player, [[FIRE_FILL, 3]]);
    expect(player.sets).toContain('heundeulgi');
    expect(log.counters['set:heundeulgi']).toBe(1);
    // 깨졌다 다시 서도 한 판에서는 한 번이다
    removeCard(player, FIRE_FILL);
    expect(player.sets).not.toContain('heundeulgi');
    giveCard(player, FIRE_FILL);
    expect(player.sets).toContain('heundeulgi');
    expect(log.counters['set:heundeulgi']).toBe(1);

    // 업적이 보는 수: 흔들기 · 굳은자는 세 판, 쌍피 · 독박은 한 판
    const cases: Array<[string, string, number, string[]]> = [
      ['set:heundeulgi', 'ach.heundeulgi', 3, ['hwaseung', 'dalgunindu']],
      ['set:gudeunja', 'ach.gudeunja', 3, ['seokbinggo']],
      ['set:ssangpi', 'ach.ssangpi', 1, ['mogitbul']],
      ['set:dokbak', 'ach.dokbak', 1, ['sonnimmama']],
    ];
    for (const [counter, ach, runs, opens] of cases) {
      for (const id of opens) expect(unlockedBy(ach), ach).toContain(id);
      const d = freshSave(0);
      if (runs > 1) {
        d.counters[counter] = runs - 1;
        expect(settle(d, 1).achievements, ach).not.toContain(ach);
      }
      d.counters[counter] = runs;
      const got = settle(d, 2);
      expect(got.achievements, ach).toContain(ach);
      for (const id of opens) expect(got.unlocks, ach).toContain(id);
    }
  });
});

describe('SET1 기운 족보 ㄱ: 서는 순간', () => {
  it('셋째 패를 쥔 뒤 첫 틱에 기운 색 고리 · 박 · 족보 이름이 난다(고르기 창이 걷힌 뒤). 다시 서지 않으면 다시 나지 않는다', () => {
    const { world, player } = setWorld();
    give(player, [[FIRE_FILL, 2]]);
    world.fx.length = 0;
    giveCard(player, FIRE_FILL);
    expect(player.sets).toEqual(['heundeulgi']);
    // 패를 쥐는 그 자리(창이 떠 있는 동안)에는 아무것도 내지 않는다
    expect(texts(world)).toEqual([]);
    runTicks(world, 1);
    expect(texts(world)).toEqual(['흔들기']);
    expect(sounds(world)).toEqual(['bak']);
    const rings = fxOf(world, 'ring');
    expect(rings.length).toBe(1);
    expect(rings[0].c).toBe(SUIT_COLOR.fire);
    expect(Math.hypot(rings[0].x - player.x, rings[0].y - player.y)).toBeLessThan(1);
    // 넷째 장은 이미 선 족보라 조용하다
    world.fx.length = 0;
    giveCard(player, FIRE_FILL);
    runTicks(world, ticks(0.5));
    expect(texts(world)).toEqual([]);
  });

  it('6장 족보는 고리 둘에 징이 함께 운다. 깨졌다 다시 서면 다시 알린다', () => {
    const { world, player } = setWorld();
    give(player, [[FROST_FILL, 5]]);
    world.fx.length = 0;
    runTicks(world, 1);
    expect(texts(world)).toEqual(['굳은자']);
    world.fx.length = 0;
    giveCard(player, 'somibul');
    expect(player.sets).toEqual(['gudeunja', 'seutop']);
    runTicks(world, 1);
    expect(texts(world)).toEqual(['스톱']);
    expect(sounds(world).sort()).toEqual(['bak', 'jing_soft']);
    expect(fxOf(world, 'ring').map((f) => f.s)).toEqual([140, 240]);
    for (const f of fxOf(world, 'ring')) expect(f.c).toBe(SUIT_COLOR.frost);
    // 한 장 덜어 깨고 다시 쥐면 다시 선 것이다
    world.fx.length = 0;
    removeCard(player, 'somibul');
    expect(player.sets).toEqual(['gudeunja']);
    giveCard(player, 'somibul');
    runTicks(world, 1);
    expect(texts(world)).toEqual(['스톱']);
  });

  it('족보의 이름 · 기운 색이 여덟 모두에 맞게 난다', () => {
    const cases: Array<[string, number, string, string]> = [
      [FIRE_FILL, 3, '흔들기', SUIT_COLOR.fire],
      [SHOCK_FILL, 3, '따닥', SUIT_COLOR.shock],
      [POISON_FILL, 3, '쌍피', SUIT_COLOR.poison],
    ];
    for (const [card, n, name, color] of cases) {
      const { world, player } = setWorld();
      world.fx.length = 0;
      give(player, [[card, n]]);
      runTicks(world, 1);
      expect(texts(world), name).toEqual([name]);
      expect(fxOf(world, 'ring')[0].c, name).toBe(color);
    }
    const six: Array<[Array<[string, number]>, string[], string]> = [
      [[[FIRE_FILL, 5], ['bamcham', 1]], ['흔들기', '폭탄'], SUIT_COLOR.fire],
      [[[SHOCK_FILL, 5], ['notjeotgarak', 1]], ['따닥', '쓰리고'], SUIT_COLOR.shock],
      [[[POISON_FILL, 5], ['ssuktteum', 1]], ['쌍피', '독박'], SUIT_COLOR.poison],
    ];
    for (const [cards, names, color] of six) {
      const { world, player } = setWorld();
      world.fx.length = 0;
      give(player, cards);
      runTicks(world, 1);
      expect(texts(world).sort(), names.join()).toEqual([...names].sort());
      for (const f of fxOf(world, 'ring')) expect(f.c, names.join()).toBe(color);
      expect(fxOf(world, 'ring').length, names.join()).toBe(3);
    }
  });
});

describe('SET1 기운 족보 ㄱ: 동작', () => {
  it('흔들기: 화상 걸린 닭에게만 피해 +12%. 족보가 깨지면 걷힌다', () => {
    const { world, player } = setWorld();
    const cold = dummy(world, 200, 0);
    const hot = dummy(world, -200, 0);
    playerCtx(player).applyStatus(hot, { id: 'burn', power: 0.001, duration: 100 });
    expect(dealt(world, player, hot)).toBeCloseTo(10, 6);
    give(player, [[FIRE_FILL, 2]]);
    expect(dealt(world, player, hot)).toBeCloseTo(10, 6);
    giveCard(player, FIRE_FILL);
    expect(dealt(world, player, hot)).toBeCloseTo(11.2, 6);
    expect(dealt(world, player, cold)).toBeCloseTo(10, 6);
    // 불 피해든 그림자 피해든 똑같이 곱한다
    const hp = hot.hp;
    playerCtx(player).hit(hot, { damage: 10, element: 'shadow' });
    expect(hp - hot.hp).toBeCloseTo(11.2, 6);
    // 화상이 꺼지면 그대로
    hot.statuses.burn!.t = 0;
    expect(dealt(world, player, hot)).toBeCloseTo(10, 6);
    playerCtx(player).applyStatus(hot, { id: 'burn', power: 0.001, duration: 100 });
    removeCard(player, FIRE_FILL);
    expect(player.sets).not.toContain('heundeulgi');
    expect(dealt(world, player, hot)).toBeCloseTo(10, 6);
  });

  it('폭탄: 내 화상이 걸린 닭이 열이 되면 가까운 닭부터 0.05초마다 여섯씩 터진다. 「폭탄.」 · 흔들림 · 8초에 한 번', () => {
    const { world, player } = setWorld();
    give(player, [[FIRE_FILL, 5], ['bamcham', 1]]);
    expect(player.sets).toEqual(['heundeulgi', 'poktan']);
    settled(world);
    const w = playerCtx(player);
    // 거리가 모두 다르고(150 … 420), 서로 한 폭발 안에 들지 않게 흩어 둔다
    const all = Array.from({ length: 10 }, (_, i) => {
      const a = (i * Math.PI * 2) / 10;
      const r = 150 + 30 * i;
      return dummy(world, Math.cos(a) * r, Math.sin(a) * r);
    });
    for (let i = 0; i < 9; i++) w.applyStatus(all[i], { id: 'burn', power: 0.001, duration: 100 });
    runTicks(world, ticks(1));
    expect(countFx(world, 'explode')).toBe(0);
    // 아홉이면 눈금 아홉 칸
    const gauge = (): { value: number; max: number } | undefined => sim(player).gauges['set:poktan#lit'];
    expect(gauge()).toMatchObject({ value: 9, max: 10, style: 'pips' });
    // 남이 건 화상은 세지 않는다
    w.applyStatus(all[9], { id: 'burn', power: 0.001, duration: 100 });
    all[9].statuses.burn!.by = 1;
    runTicks(world, ticks(0.6));
    expect(countFx(world, 'explode')).toBe(0);

    all[9].statuses.burn!.by = player.slot;
    const hp0 = all.map((e) => e.hp);
    world.fx.length = 0;
    runTicks(world, ticks(0.5), undefined, () => countFx(world, 'explode') > 0);
    // 첫 차례: 가까운 여섯
    expect(countFx(world, 'explode')).toBe(6);
    // 화상 틱(초당 0.001)은 빼고 본다
    const hitNow = all.map((e, i) => hp0[i] - e.hp > 1);
    expect(hitNow).toEqual([true, true, true, true, true, true, false, false, false, false]);
    expect(texts(world)).toEqual(['폭탄.']);
    expect(countFx(world, 'shake')).toBe(1);
    expect(gauge()).toBeUndefined();
    runTicks(world, ticks(0.06));
    expect(countFx(world, 'explode')).toBe(10);
    expect(texts(world)).toEqual(['폭탄.']);
    for (const f of fxOf(world, 'explode')) {
      expect(f.s).toBeCloseTo(80, 6);
      expect(f.c).toBe(P.wisp);
    }
    // 닭마다 min(최대 체력의 20%, lv(60)) = 60. 흔들기가 불타는 닭에 +12%
    for (let i = 0; i < 10; i++) expect(hp0[i] - all[i].hp, `닭 ${i}`).toBeCloseTo(60 * 1.12, 1);
    // 화상은 꺼지지 않는다
    for (const e of all) expect(burnT(e)).toBeGreaterThan(90);

    // 8초 동안은 다시 터지지 않고, 그 뒤 다시 센다
    const t0 = world.time;
    runTicks(world, ticks(7.7));
    expect(countFx(world, 'explode')).toBe(10);
    runTicks(world, ticks(1), undefined, () => countFx(world, 'explode') > 10);
    expect(world.time - t0).toBeGreaterThanOrEqual(8 - 0.3);
    runTicks(world, ticks(0.2));
    expect(countFx(world, 'explode')).toBe(20);
    expect(texts(world)).toEqual(['폭탄.', '폭탄.']);
  });

  it('폭탄: 정예는 다섯으로 센다. 작은 닭은 최대 체력의 20% 를 맞고, 넓이 스탯이 둘레를 키운다', () => {
    const { world, player } = setWorld();
    give(player, [[FIRE_FILL, 5], ['bamcham', 1]]);
    const w = playerCtx(player);
    const e1 = dummy(world, 300, 0, 1000, true);
    const small = dummy(world, -300, 0, 1);
    const near = dummy(world, -300, 95, 1000);
    player.stats.setMods('test', [{ stat: 'area', mult: 1.25 }]);
    w.applyStatus(e1, { id: 'burn', power: 0.001, duration: 100 });
    w.applyStatus(small, { id: 'burn', power: 0.001, duration: 100 });
    runTicks(world, ticks(1));
    expect(countFx(world, 'explode')).toBe(0);
    const e2 = dummy(world, 0, 300, 1000, true);
    w.applyStatus(e2, { id: 'burn', power: 0.001, duration: 100 });
    const hpNear = near.hp;
    const hpSmall = small.hp;
    runTicks(world, ticks(0.6), undefined, () => countFx(world, 'explode') >= 3);
    expect(countFx(world, 'explode')).toBe(3);
    for (const f of fxOf(world, 'explode')) expect(f.s).toBeCloseTo(100, 6);
    // 작은 닭(최대 체력 100): 20 × 1.12
    expect(hpSmall - small.hp).toBeCloseTo(20 * 1.12, 1);
    // 95 떨어진 이웃은 넓어진 둘레(100)에 들고, 불타지 않으니 흔들기 없이 그 작은 닭의 20
    expect(hpNear - near.hp).toBeCloseTo(20, 1);
  });

  it('굳은자: 길목에 들어설 때 보호막을 최대 체력의 20% 까지 채운다. 먼저 두른 것이 더 크면 그대로 둔다', () => {
    const made = makeTestWorld({ charId: 'set1t.warden' });
    const { world, player } = made;
    WARDEN.give = 0;
    give(player, [[FROST_FILL, 3]]);
    expect(player.sets).toContain('gudeunja');
    // 선 길목에서는 두르지 않는다
    expect(player.shield).toBe(0);
    const next = (seed: number): void => {
      world.endCombat();
      world.beginCombat(testSpec({ seed, biomeId: 'chogyeong' }));
    };
    next(8);
    expect(player.shield).toBeCloseTo(200, 6);
    const ring = fxOf(world, 'ring').at(-1);
    expect(ring?.c).toBe(SUIT_COLOR.frost);
    // 먼저 두른 50 은 200 까지 채운다(더하지 않는다)
    WARDEN.give = 50;
    next(9);
    expect(player.shield).toBeCloseTo(200, 6);
    // 먼저 두른 것이 더 크면 그대로
    WARDEN.give = 320;
    next(10);
    expect(player.shield).toBeCloseTo(320, 6);
    // 최대 체력을 따라간다 (솜이불 +10)
    WARDEN.give = 0;
    giveCard(player, 'somibul');
    next(11);
    expect(player.stats.get('maxHp')).toBeCloseTo(1010, 6);
    expect(player.shield).toBeCloseTo(202, 6);
    // 보호막이 먼저 깎인다
    const p = sim(player);
    p.iframes = 0;
    enemyCtx(world).hurtPlayersIn(null, p.x, p.y, 40, 30);
    expect(player.hp).toBe(player.maxHp);
    expect(player.shield).toBeLessThan(202);
    // 족보가 깨지면 두르지 않는다
    removeCard(player, 'somibul');
    removeCard(player, FROST_FILL);
    expect(player.sets).not.toContain('gudeunja');
    next(12);
    expect(player.shield).toBe(0);
  });

  it('스톱: 맞으면 둘레 500 의 닭이 1.6초 언다. 「스톱.」 12초에 한 번, 길목마다 처음부터', () => {
    const { world, player } = setWorld();
    give(player, [[FROST_FILL, 5], ['somibul', 1]]);
    expect(player.sets).toContain('seutop');
    settled(world);
    const inside = [dummy(world, 200, 0), dummy(world, -350, 300), dummy(world, 0, -480)];
    const outside = dummy(world, 560, 0);
    const p = sim(player);
    const hurt = (): void => {
      p.iframes = 0;
      enemyCtx(world).hurtPlayersIn(null, p.x, p.y, 40, 5);
    };
    world.fx.length = 0;
    hurt();
    for (const e of inside) expect(freezeT(e)).toBeCloseTo(1.6, 6);
    expect(freezeT(outside)).toBe(0);
    expect(texts(world)).toEqual(['스톱.']);
    const ring = fxOf(world, 'ring').find((f) => f.s === 500);
    expect(ring?.c).toBe(P.ice);
    expect(countFx(world, 'snow')).toBe(1);
    // 1.6초 뒤 풀린다
    runTicks(world, ticks(1.7));
    for (const e of inside) expect(freezeT(e)).toBe(0);
    // 12초 안에는 맞아도 아무 일 없다
    runTicks(world, ticks(3.5));
    hurt();
    for (const e of inside) expect(freezeT(e)).toBe(0);
    expect(texts(world)).toEqual(['스톱.']);
    runTicks(world, ticks(7));
    hurt();
    for (const e of inside) expect(freezeT(e)).toBeGreaterThan(1.5);
    expect(texts(world)).toEqual(['스톱.', '스톱.']);
    // 맞지 않으면(무적) 얼지 않는다: 피해가 들어가야 신호다
    world.endCombat();
    world.beginCombat(testSpec({ seed: 8, biomeId: 'chogyeong' }));
    runTicks(world, 30);
    const fresh = dummy(world, 150, 0);
    p.iframes = 5;
    enemyCtx(world).hurtPlayersIn(null, p.x, p.y, 40, 5);
    expect(freezeT(fresh)).toBe(0);
    // 새 길목에서는 곧바로 다시 된다
    hurt();
    expect(freezeT(fresh)).toBeCloseTo(1.6, 6);
  });

  it('따닥: 치명타의 25% 가 그 피해의 절반을 한 번 더 넣는다(스탯을 다시 타지 않는다). 쌍륙이면 44%', () => {
    const { world, player } = setWorld();
    give(player, [[SHOCK_FILL, 3]]);
    expect(player.sets).toContain('ttadak');
    settled(world);
    const e = dummy(world, 200, 0, 1e5);
    const w = playerCtx(player);
    // 치명타가 나지 않으면 아무 일 없다
    world.fx.length = 0;
    for (let i = 0; i < 200; i++) w.hit(e, { damage: 10 });
    expect(countFx(world, 'spark')).toBe(0);
    player.stats.setMods('test', [{ stat: 'critChance', add: 1 }]);
    const rate = (n: number): number => {
      world.fx.length = 0;
      const hp = e.hp;
      for (let i = 0; i < n; i++) w.hit(e, { damage: 10, element: 'shock' });
      const extra = countFx(world, 'spark');
      // 치명타 하나: 10 × 벼락 피해 1.3 × 1.5. 덧타격은 그 절반을 그대로
      const one = 10 * 1.3 * 1.5;
      expect(hp - e.hp).toBeCloseTo(n * one + extra * one * 0.5, 3);
      for (const f of fxOf(world, 'spark')) expect(f.c).toBe(P.violet);
      return extra / n;
    };
    const base = rate(2000);
    expect(base).toBeGreaterThan(0.21);
    expect(base).toBeLessThan(0.29);
    giveCard(player, 'ssangnyuk');
    const lucky = rate(2000);
    expect(lucky).toBeGreaterThan(0.39);
    expect(lucky).toBeLessThan(0.49);
    // 그 치명타에 쓰러진 닭에게는 나가지 않는다
    world.fx.length = 0;
    for (let i = 0; i < 40; i++) {
      const small = dummy(world, -200, 0, 0.01);
      w.hit(small, { damage: 10 });
      expect(small.dead).toBe(true);
    }
    expect(countFx(world, 'spark')).toBe(0);
  });

  it('쓰리고: 닭 하나에 쏘는 속도 +2%, 20마리 +40% 까지. 5 · 10 · 20마리째 한마디. 3초 끊기면 처음부터', () => {
    const { world, player, log } = setWorld();
    give(player, [[SHOCK_FILL, 5], ['notjeotgarak', 1]]);
    expect(player.sets).toEqual(['ttadak', 'sseurigo']);
    settled(world);
    const w = playerCtx(player);
    const fell = (): void => {
      const e = dummy(world, 300, 0, 0.01);
      w.hit(e, { damage: 1e6, raw: true });
    };
    const rate = (): number => player.stats.get('fireRate');
    const gauge = (): { value: number; max: number } | undefined => sim(player).gauges['set:sseurigo#go'];
    expect(rate()).toBeCloseTo(1, 9);
    world.fx.length = 0;
    fell();
    expect(rate()).toBeCloseTo(1.02, 9);
    expect(gauge()).toMatchObject({ value: 1, max: 20, style: 'bar' });
    for (let i = 0; i < 3; i++) fell();
    expect(texts(world)).toEqual([]);
    fell();
    expect(rate()).toBeCloseTo(1.1, 9);
    expect(texts(world)).toEqual(['고.']);
    for (let i = 0; i < 5; i++) fell();
    expect(texts(world)).toEqual(['고.', '투고.']);
    // 2.5초씩 띄워 잡아도 이어진다
    runTicks(world, ticks(2.5));
    fell();
    expect(rate()).toBeCloseTo(1.22, 9);
    for (let i = 0; i < 12; i++) fell();
    expect(rate()).toBeCloseTo(1.4, 9);
    expect(gauge()).toMatchObject({ value: 20, max: 20 });
    expect(texts(world)).toEqual(['고.', '투고.', '쓰리고.']);
    expect(log.kills.length).toBe(23);
    // 한도에서는 더 오르지 않고 말도 하지 않는다
    fell();
    expect(rate()).toBeCloseTo(1.4, 9);
    expect(texts(world).length).toBe(3);
    // 3초 동안 못 쓰러뜨리면 처음부터
    runTicks(world, ticks(3.1));
    expect(rate()).toBeCloseTo(1, 9);
    expect(gauge()).toBeUndefined();
    fell();
    expect(rate()).toBeCloseTo(1.02, 9);
    // 쏘는 속도는 연장이 실제로 쓴다: 쓰리고가 오른 동안 더 자주 쏜다
    const shots = (s: number): number => {
      const n0 = player.weapon.shots;
      runTicks(world, ticks(s), { fire: true, aim: 0 });
      return player.weapon.shots - n0;
    };
    dummy(world, 150, 0, 1e5);
    runTicks(world, ticks(3.1));
    const calm = shots(2);
    for (let i = 0; i < 20; i++) fell();
    const hot = shots(2);
    expect(hot).toBeGreaterThan(calm);
  });

  it('쌍피: 중독을 걸 때마다 한 겹 더. 타격 · 장판 · applyStatus 모두. 손님마마가 옮기는 겹은 빼고, 원래 목록은 고치지 않는다', () => {
    const { world, player } = setWorld();
    const w = playerCtx(player);
    const e = dummy(world, 200, 0);
    w.applyStatus(e, { id: 'poison', power: 0.001, duration: 5 });
    expect(poisonStacks(e)).toBe(1);
    give(player, [[POISON_FILL, 3]]);
    expect(player.sets).toContain('ssangpi');
    w.applyStatus(e, { id: 'poison', power: 0.001, duration: 5 });
    expect(poisonStacks(e)).toBe(3);
    // 겹을 여럿 거는 타격은 그 겹 + 1
    const shot: StatusApply[] = [
      { id: 'burn', power: 0.001, duration: 3 },
      { id: 'poison', power: 0.001, duration: 5, stacks: 2 },
    ];
    w.hit(e, { damage: 1, status: shot });
    expect(poisonStacks(e)).toBe(6);
    expect(shot[1].stacks).toBe(2);
    expect(shot.length).toBe(2);
    expect(burnT(e)).toBeGreaterThan(2.9);
    // 독 구름: 한 번 물 때마다 두 겹
    const f = dummy(world, -200, 0);
    w.zone({ x: -200, y: 0, shape: { kind: 'circle', r: 60 }, visual: 'poison', duration: 1.2, tick: 0.5, damage: 0, status: [{ id: 'poison', power: 0.001, duration: 5 }] });
    runTicks(world, ticks(0.7), undefined, () => poisonStacks(f) > 0);
    expect(poisonStacks(f)).toBe(2);
    // 중독이 없는 타격은 그대로 둔다
    const g = dummy(world, 0, 250);
    w.hit(g, { damage: 1, status: [{ id: 'chill', power: 0.1, duration: 2 }] });
    expect(poisonStacks(g)).toBe(0);

    // 손님마마가 옮기는 한 겹은 한 겹 그대로
    giveCard(player, 'sonnimmama');
    const sick = dummy(world, 0, -300);
    const next = dummy(world, 50, -300);
    w.applyStatus(sick, { id: 'poison', power: 0.001, duration: 30, stacks: 2 });
    expect(poisonStacks(sick)).toBe(3);
    runTicks(world, ticks(1.1), undefined, () => poisonStacks(next) > 0);
    expect(poisonStacks(next)).toBe(1);
  });

  it('독박: 중독 한 겹마다 받는 피해 +2%, 20겹이면 +40%. 누가 건 중독이든 센다', () => {
    const { world, player } = setWorld();
    give(player, [[POISON_FILL, 5], ['ssuktteum', 1]]);
    expect(player.sets).toEqual(['ssangpi', 'dokbak']);
    const e = dummy(world, 200, 0);
    expect(dealt(world, player, e)).toBeCloseTo(10, 6);
    // 쌍피가 서 있어 한 번에 두 겹
    playerCtx(player).applyStatus(e, { id: 'poison', power: 0.0001, duration: 30, stacks: 4 });
    expect(poisonStacks(e)).toBe(5);
    expect(dealt(world, player, e)).toBeCloseTo(11, 6);
    for (let i = 0; i < 5; i++) playerCtx(player).applyStatus(e, { id: 'poison', power: 0.0001, duration: 30, stacks: 4 });
    expect(poisonStacks(e)).toBe(20);
    expect(dealt(world, player, e)).toBeCloseTo(14, 6);
    // 독 피해도 같은 배율에 독 피해 스탯(+50%)이 곱해진다
    const hp = e.hp;
    playerCtx(player).hit(e, { damage: 10, element: 'poison' });
    expect(hp - e.hp).toBeCloseTo(10 * 1.5 * 1.4, 6);
    // 남이 건 중독도 센다
    e.statuses.poison!.by = 1;
    expect(dealt(world, player, e)).toBeCloseTo(14, 6);
    // 중독이 끝나면 그대로
    e.statuses.poison!.t = 0;
    expect(dealt(world, player, e)).toBeCloseTo(10, 6);
  });
});

// ── 진짜 싸움: 게임의 족제비 · 새총 · 쥐불놀이, 초경의 닭, 게임의 패 ─────────────────
/** 족제비 · 새총(1단계 조약돌 7). 치명타는 끈다(따닥은 따로 켠다). 쥐불놀이 깡통은 쓰는 시험에서만 둔다 */
function realWorld(keepSkill = false, seed = 11): { world: World; player: Player; log: TestLog } {
  const r = makeTestWorld({ seed });
  if (!keepSkill) removeSkill(r.player, 'jwibulnori');
  r.player.stats.setMods('test', [{ stat: 'critChance', mult: 0 }]);
  sim(r.player).iframes = 1e9;
  runTicks(r.world, 30);
  return r;
}

/** 과녁으로 세운 진짜 닭 */
function still(world: World, id: string, x: number, y: number, hpMul = 1): Enemy {
  const e = spawnTestEnemy(world, id, x, y, { hpMul });
  holdStill(e);
  return e;
}

const aimAt = (player: Player, e: Enemy): number => Math.atan2(e.y - player.y, e.x - player.x);

/**
 * 싸운다: 틱마다 aim() 쪽으로 쏘고(null 이면 쏘지 않는다), 그 틱의 연출을 each 로 넘긴 뒤 비운다.
 * until 이 참이면 멈춘다. 흐른 초를 돌려준다
 */
function fight(world: World, seconds: number, aim: () => number | null, each?: (fx: readonly FxEvent[]) => void, until?: () => boolean): number {
  const n = ticks(seconds);
  for (let i = 0; i < n; i++) {
    const a = aim();
    runTicks(world, 1, a === null ? {} : { fire: true, aim: a });
    each?.(world.fx);
    world.fx.length = 0;
    if (until?.()) return (i + 1) * DT;
  }
  return n * DT;
}

/** 밤손님이 그 닭을 친 타격 하나('hit' · 'crit' 연출). 화상 · 중독 틱과 건너뛰는 벼락은 s = 0.5 를 달고 나와 뺀다 */
const struck = (f: FxEvent, e: Enemy): boolean => (f.kind === 'hit' || f.kind === 'crit') && f.id === e.id && f.s === undefined;

/** 그 닭을 겨눠 쏘는 동안 그 닭이 맞은 타격들 */
function pebbles(world: World, player: Player, e: Enemy, seconds: number): Array<{ n: number; crit: boolean }> {
  const got: Array<{ n: number; crit: boolean }> = [];
  fight(world, seconds, () => aimAt(player, e), (fx) => {
    for (const f of fx) if (struck(f, e)) got.push({ n: f.n ?? 0, crit: f.kind === 'crit' });
  });
  return got;
}
const values = (hits: Array<{ n: number }>): number[] => hits.map((h) => h.n);

const killedBy = (log: TestLog, source: string): number => log.kills.filter((k) => `${k.source.kind}:${k.source.id}` === source).length;

describe('SET1 기운 족보 ㄱ: 진짜 싸움', () => {
  it('흔들기: 새총 조약돌이 불타는 암탉에게 12% 더 들어간다. 불 2장이면 서지 않는다', () => {
    const run = (fire: number): { sets: string[]; hot: number[]; cold: number[] } => {
      const { world, player } = realWorld();
      give(player, [[FIRE_FILL, fire]]);
      const hot = still(world, 'amtak', player.x + 260, player.y, 50);
      const cold = still(world, 'amtak', player.x - 260, player.y, 50);
      playerCtx(player).applyStatus(hot, { id: 'burn', power: 0.001, duration: 100 });
      return { sets: player.sets.slice(), hot: values(pebbles(world, player, hot, 2)), cold: values(pebbles(world, player, cold, 2)) };
    };
    const off = run(2);
    expect(off.sets).toEqual([]);
    expect(off.hot.length).toBeGreaterThanOrEqual(5);
    for (const n of off.hot) expect(n).toBeCloseTo(7, 6);
    const on = run(3);
    expect(on.sets).toEqual(['heundeulgi']);
    expect(on.hot.length).toBeGreaterThanOrEqual(5);
    for (const n of on.hot) expect(n).toBeCloseTo(7 * 1.12, 6);
    for (const n of on.cold) expect(n).toBeCloseTo(7, 6);
  });

  it('폭탄 · 흔들기 · 화약 주머니 · 쥐불놀이(§18 불놀이): 둘러싼 암탉 떼가 불붙어 한꺼번에 터지고, 폭탄에 쓰러진 닭이 화약으로 다시 터진다', () => {
    const run = (cards: Array<[string, number]>): { sets: string[]; log: TestLog; boom: number; said: string[]; chain: number; t: number } => {
      const { world, player, log } = realWorld(true);
      give(player, cards);
      // 불이 잘 붙게 한다: 불똥 · 깡통이 맞힐 때마다 붙인다
      player.stats.setMods('test', [{ stat: 'critChance', mult: 0 }, { stat: 'statusChance', add: 1 }]);
      // 질긴 암탉 떼(체력 ×8): 열 마리가 함께 불붙을 때까지 버틴다
      for (const e of spawnTestFlock(world, [{ enemy: 'amtak', count: 1 }, { enemy: 'amtak', count: 13 }], player.x + 200, player.y)) e.hp = e.maxHp = e.maxHp * 8;
      const said: string[] = [];
      const pokAt: Array<{ x: number; y: number; t: number }> = [];
      let boom = 0;
      let chain = 0;
      let over: number | undefined;
      const t = fight(
        world,
        15,
        () => {
          const e = world.nearestEnemy(player.x, player.y, 900);
          return e === null ? null : aimAt(player, e);
        },
        (fx) => {
          for (const f of fx) {
            if (f.kind === 'text' && f.str === '폭탄.') said.push(f.str);
            if (f.kind !== 'explode') continue;
            // 폭탄은 둘레 80, 화약 주머니는 90
            if (Math.abs((f.s ?? 0) - 80) < 1e-6) boom++;
            else if (Math.abs((f.s ?? 0) - 90) < 1e-6 && pokAt.some((k) => Math.hypot(k.x - f.x, k.y - f.y) < 1 && world.time - k.t < 0.3)) chain++;
          }
          for (const k of log.kills) if (k.source.id === 'poktan' && !pokAt.some((p) => p.x === k.x && p.y === k.y)) pokAt.push({ x: k.x, y: k.y, t: world.time });
        },
        // 다 쓰러진 뒤에도 0.5초 더 본다: 줄 선 폭탄과 화약 주머니는 조금 늦게 터진다
        () => world.enemies.every((e) => e.dead) && (over ??= world.time) + 0.5 < world.time,
      );
      return { sets: player.sets.slice(), log, boom, said, chain, t };
    };
    // 불 다섯: 흔들기만 선다. 아무리 불붙어도 한꺼번에 터지지 않는다
    const off = run([['bulttong', 4], ['hwayak', 1]]);
    expect(off.sets).toEqual(['heundeulgi']);
    expect(off.boom).toBe(0);
    expect(off.said).toEqual([]);
    expect(killedBy(off.log, 'set:poktan')).toBe(0);
    // 불 여섯: 폭탄이 서서 열 마리가 차면 터진다
    const on = run([['bulttong', 5], ['hwayak', 1]]);
    expect(on.sets).toEqual(['heundeulgi', 'poktan']);
    expect(on.said.length).toBeGreaterThanOrEqual(1);
    expect(on.boom).toBeGreaterThanOrEqual(10);
    expect(killedBy(on.log, 'set:poktan')).toBeGreaterThanOrEqual(1);
    // 폭탄에 쓰러진 불타는 닭 자리에서 0.12초 뒤 화약 주머니가 터진다
    expect(on.chain).toBeGreaterThanOrEqual(1);
    // 떼를 더 빨리 쓴다
    expect(on.t).toBeLessThan(off.t);
  });

  it('굳은자: 새 길목에서 암탉이 쪼면 보호막이 먼저 깎이고 체력은 그대로다. 서리 2장이면 바로 체력이 깎인다', () => {
    const run = (frost: number): { shield0: number; hp: number; max: number; shield: number; hurt: boolean } => {
      const { world, player } = realWorld();
      give(player, [[FROST_FILL, frost]]);
      world.endCombat();
      world.beginCombat(testSpec({ seed: 12, biomeId: 'chogyeong' }));
      if (world.director !== null) world.director.done = true;
      world.props.length = 0;
      world.propGrid.build(world.arena, world.props);
      runTicks(world, 30);
      const shield0 = player.shield;
      const p = sim(player);
      p.iframes = 0;
      spawnTestEnemy(world, 'amtak', player.x + 70, player.y);
      let hurt = false;
      fight(world, 6, () => null, (fx) => {
        if (fx.some((f) => f.kind === 'hurt')) hurt = true;
      }, () => hurt);
      return { shield0, hp: player.hp, max: player.maxHp, shield: player.shield, hurt };
    };
    const off = run(2);
    expect(off.shield0).toBe(0);
    expect(off.hurt).toBe(true);
    expect(off.hp).toBeLessThan(off.max);
    const on = run(3);
    expect(on.shield0).toBeCloseTo(on.max * 0.2, 6);
    expect(on.hurt).toBe(true);
    expect(on.hp).toBe(on.max);
    expect(on.shield).toBeLessThan(on.shield0);
  });

  it('스톱 · 굳은자 · 동태(§18 얼음 깨기): 암탉 떼에게 쪼이면 둘레 500 이 얼고, 언 암탉은 동태 덕에 새총에 15% 더 맞는다', () => {
    const run = (cards: Array<[string, number]>): { sets: string[]; said: string[]; frozen: number; far: number; pebble: number[] } => {
      const { world, player } = realWorld();
      give(player, cards);
      const p = sim(player);
      p.iframes = 0;
      // 보호막이 있어도 맞은 것이다(굳은자와 함께 쥐는 패라서)
      p.shield = 30;
      const pack = spawnTestFlock(world, [{ enemy: 'amtak', count: 1 }, { enemy: 'amtak', count: 5 }], player.x + 160, player.y);
      const far = still(world, 'amtak', player.x - 640, player.y, 50);
      const said: string[] = [];
      let hurt = false;
      fight(world, 6, () => null, (fx) => {
        for (const f of fx) {
          if (f.kind === 'hurt') hurt = true;
          if (f.kind === 'text' && f.str === '스톱.') said.push(f.str);
        }
      }, () => hurt);
      expect(hurt).toBe(true);
      const frozen = pack.filter((e) => freezeT(e) > 1.4).length;
      p.iframes = 1e9;
      // 언 암탉들을 쏜다. 언 동안 맞은 조약돌만 본다
      const got: number[] = [];
      fight(world, 1.2, () => {
        const t = world.nearestEnemy(player.x, player.y, 400);
        return t === null ? null : aimAt(player, t);
      }, (fx) => {
        for (const e of pack) for (const f of fx) if (struck(f, e) && freezeT(e) > 0) got.push(f.n ?? 0);
      });
      return { sets: player.sets.slice(), said, frozen, far: freezeT(far), pebble: got };
    };
    const off = run([[FROST_FILL, 4], ['dongtae', 1]]);
    expect(off.sets).toEqual(['gudeunja']);
    expect(off.said).toEqual([]);
    expect(off.frozen).toBe(0);
    const on = run([[FROST_FILL, 5], ['dongtae', 1]]);
    expect(on.sets).toEqual(['gudeunja', 'seutop']);
    expect(on.said).toEqual(['스톱.']);
    expect(on.frozen).toBe(6);
    expect(on.far).toBe(0);
    expect(on.pebble.length).toBeGreaterThanOrEqual(1);
    for (const n of on.pebble) expect(n).toBeCloseTo(7 * 1.15, 6);
  });

  it('따닥 · 벼락 대추나무(§18 노름꾼): 새총의 치명타 넷에 하나꼴로 그 절반이 한 번 더 들어간다. 벼락 2장이면 없다', () => {
    const run = (shock: number): { sets: string[]; plain: number; crit: number; extra: number; odd: number } => {
      const { world, player } = realWorld(false, 5);
      give(player, [['byeokjomok', 1], [SHOCK_FILL, shock - 1]]);
      player.stats.setMods('test', [{ stat: 'critChance', add: 0.5 }]);
      const e = still(world, 'amtak', player.x + 260, player.y, 400);
      const m = player.stats.get('critMult');
      const hits = pebbles(world, player, e, 10);
      const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;
      return {
        sets: player.sets.slice(),
        plain: hits.filter((h) => !h.crit && near(h.n, 7)).length,
        crit: hits.filter((h) => h.crit && near(h.n, 7 * m)).length,
        // 따닥의 덧타격은 치명타가 아니고 그 치명타 피해의 절반 그대로다(스탯을 다시 타지 않는다)
        extra: hits.filter((h) => !h.crit && near(h.n, 7 * m * 0.5)).length,
        odd: hits.filter((h) => !near(h.n, 7) && !near(h.n, 7 * m) && !near(h.n, 7 * m * 0.5)).length,
      };
    };
    const off = run(2);
    expect(off.sets).toEqual([]);
    expect(off.crit).toBeGreaterThanOrEqual(8);
    expect(off.extra).toBe(0);
    const on = run(3);
    expect(on.sets).toEqual(['ttadak']);
    expect(on.odd).toBe(0);
    expect(on.plain).toBeGreaterThanOrEqual(8);
    expect(on.crit).toBeGreaterThanOrEqual(8);
    expect(on.extra).toBeGreaterThanOrEqual(1);
    expect(on.extra).toBeLessThanOrEqual(Math.ceil(on.crit * 0.6));
  });

  it('쓰리고: 병아리 떼를 쏘아 잡으면 쏘는 속도가 오르고 「고.」「투고.」가 난다. 벼락 5장이면 그대로다', () => {
    const run = (cards: Array<[string, number]>): { sets: string[]; top: number; said: string[]; gauge: number; kills: number } => {
      const { world, player, log } = realWorld();
      give(player, cards);
      spawnTestFlock(world, [{ enemy: 'amtak', count: 1 }, { enemy: 'byeongari', count: 13 }], player.x + 240, player.y);
      let top = 1;
      let gauge = 0;
      const said: string[] = [];
      fight(
        world,
        20,
        () => {
          const e = world.nearestEnemy(player.x, player.y, 900);
          return e === null ? null : aimAt(player, e);
        },
        (fx) => {
          top = Math.max(top, player.stats.get('fireRate'));
          gauge = Math.max(gauge, sim(player).gauges['set:sseurigo#go']?.value ?? 0);
          for (const f of fx) if (f.kind === 'text' && (f.str === '고.' || f.str === '투고.' || f.str === '쓰리고.')) said.push(f.str);
        },
        () => world.enemies.every((e) => e.dead),
      );
      return { sets: player.sets.slice(), top, said, gauge, kills: log.kills.length };
    };
    const off = run([[SHOCK_FILL, 5]]);
    expect(off.sets).toEqual(['ttadak']);
    expect(off.kills).toBe(14);
    expect(off.top).toBeCloseTo(1, 9);
    expect(off.said).toEqual([]);
    const on = run([[SHOCK_FILL, 5], ['notjeotgarak', 1]]);
    expect(on.sets).toEqual(['ttadak', 'sseurigo']);
    expect(on.kills).toBe(14);
    expect(on.gauge).toBeGreaterThanOrEqual(10);
    expect(on.top).toBeCloseTo(1 + 0.02 * on.gauge, 9);
    expect(on.said.slice(0, 2)).toEqual(['고.', '투고.']);
  });

  it('쌍피 · 독박 · 옻 · 썩은 달걀(§18 독장수): 조약돌 한 알에 두 겹씩, 겹이 깊을수록 조약돌이 아프고, 독 구름도 두 겹씩 문다', () => {
    const run = (cards: Array<[string, number]>): { sets: string[]; first: number[]; deep: Array<[number, number]>; full: number; cloud: number } => {
      const { world, player } = realWorld();
      give(player, cards);
      // 옻이 맞힐 때마다 걸린다
      player.stats.setMods('test', [{ stat: 'critChance', mult: 0 }, { stat: 'statusChance', add: 1 }]);
      const e = still(world, 'amtak', player.x + 260, player.y, 400);
      // 처음 세 알: 겹이 몇씩 붙는가
      const first: number[] = [];
      let seen = 0;
      fight(world, 3, () => aimAt(player, e), (fx) => {
        if (fx.some((f) => struck(f, e))) first.push(poisonStacks(e));
      }, () => (seen = first.length) >= 3);
      expect(seen).toBe(3);
      // 겹이 더 쌓이는 동안의 조약돌: [맞기 전의 겹, 들어간 피해]
      const deep: Array<[number, number]> = [];
      let before = 0;
      fight(world, 3, () => {
        before = poisonStacks(e);
        return aimAt(player, e);
      }, (fx) => {
        for (const f of fx) if (struck(f, e)) deep.push([before, f.n ?? 0]);
      });
      const full = poisonStacks(e);
      // 중독된 병아리를 쓰러뜨려 구름을 깔고, 그 안에 선 다른 병아리가 얼마나 겹을 받는가
      const sick = still(world, 'byeongari', player.x, player.y + 300);
      const by = still(world, 'byeongari', player.x + 20, player.y + 300, 100);
      playerCtx(player).hit(sick, { damage: 1, status: [{ id: 'poison', power: 0.001, duration: 5 }] });
      playerCtx(player).hit(sick, { damage: 1e5, raw: true });
      let cloud = 0;
      fight(world, 1.2, () => null, () => {
        cloud = Math.max(cloud, poisonStacks(by));
      }, () => cloud > 0);
      return { sets: player.sets.slice(), first, deep, full, cloud };
    };
    // 독 다섯: 쌍피만 선다. 겹은 두 배로 쌓이지만 조약돌은 그대로 7
    const half = run([['ot', 3], ['sseogeundalgyal', 1], [POISON_FILL, 1]]);
    expect(half.sets).toEqual(['ssangpi']);
    expect(half.first).toEqual([2, 4, 6]);
    expect(half.full).toBe(20);
    expect(half.deep.at(-1)![0]).toBe(20);
    for (const [, n] of half.deep) expect(n).toBeCloseTo(7, 6);
    expect(half.cloud).toBe(2);
    // 독 둘: 아무것도 서지 않는다. 한 겹씩
    const none = run([['ot', 1], ['sseogeundalgyal', 1]]);
    expect(none.sets).toEqual([]);
    expect(none.first).toEqual([1, 2, 3]);
    expect(none.cloud).toBe(1);
    // 독 여섯: 독박까지. 스무 겹이면 조약돌이 +40%
    const full = run([['ot', 3], ['sseogeundalgyal', 1], [POISON_FILL, 2]]);
    expect(full.sets).toEqual(['ssangpi', 'dokbak']);
    expect(full.first).toEqual([2, 4, 6]);
    expect(full.full).toBe(20);
    expect(full.deep.length).toBeGreaterThanOrEqual(7);
    for (const [k, n] of full.deep) expect(n, `${k}겹`).toBeCloseTo(7 * (1 + 0.02 * k), 6);
    expect(full.deep.at(-1)).toEqual([20, expect.closeTo(7 * 1.4, 6)]);
  });
});

// ── 판과 굴: 진짜 판에서 족보를 세우고 결과를 굴에 들인다 ─────────────────────
describe('SET1 기운 족보 ㄱ: 판과 굴', () => {
  /** 판 하나: 첫 싸움 길목에 들어가 그 기운의 열린 패로 족보를 세우고 판을 접는다 */
  const oneRun = (meta: ReturnType<typeof createMeta>, cards: Array<[string, number]>, seed: number): string[] => {
    const cfg = meta.buildRunConfig({ charId: 'jokjebi', depth: 0, whims: [], mode: 'story' });
    const run = Run.create({ ...cfg, seed: `set1-${seed}` }, { seenStory: () => true });
    run.pickNode(run.choices()[0]!.id);
    const p = run.world.players[0]!;
    const open = new Set(cfg.unlocked);
    for (const [id] of cards) expect(isOpen(Cards.get(id), open), id).toBe(true);
    give(p, cards);
    const sets = p.sets.slice();
    run.abandon();
    meta.applyRunResult(run.result!, { mode: 'story', depth: 0 });
    return sets;
  };

  it('흔들기 · 굳은자는 세 판, 쌍피 · 독박은 한 판에 업적이 서고 잠긴 연장 · 패가 풀린다. 족보 가짓수도 오른다', () => {
    const meta = createMeta({ storage: null, page: null, host: () => null, now: () => 0 });
    const locked = ['dalgunindu', 'seokbinggo', 'mogitbul', 'sonnimmama'];
    for (const id of locked) expect(meta.isUnlocked(Cards.get(id)), id).toBe(false);
    expect(meta.isUnlocked(Weapons.get('hwaseung'))).toBe(false);
    // 한 판: 불 3 · 서리 6 · 벼락 6 · 독 6
    const all: Array<[string, number]> = [
      ['bulttong', 3],
      ['eoreumjang', 5],
      ['somibul', 1],
      ['meokgureum', 5],
      ['notjeotgarak', 1],
      ['dokbeoseot', 5],
      ['ssuktteum', 1],
    ];
    expect(oneRun(meta, all, 1)).toEqual(['heundeulgi', 'gudeunja', 'seutop', 'ttadak', 'sseurigo', 'ssangpi', 'dokbak']);
    expect(meta.achievementProgress('ach.ssangpi').done).toBe(true);
    expect(meta.achievementProgress('ach.dokbak').done).toBe(true);
    expect(meta.isUnlocked(Cards.get('mogitbul'))).toBe(true);
    expect(meta.isUnlocked(Cards.get('sonnimmama'))).toBe(true);
    expect(meta.achievementProgress('ach.heundeulgi')).toMatchObject({ value: 1, goal: 3, done: false });
    expect(meta.achievementProgress('ach.gudeunja')).toMatchObject({ value: 1, goal: 3, done: false });
    // 한 판에 여러 번 서도 한 번이다: 둘째 판에서 흔들기를 깼다 다시 세운다
    const cfg = meta.buildRunConfig({ charId: 'jokjebi', depth: 0, whims: [], mode: 'story' });
    const run = Run.create({ ...cfg, seed: 'set1-again' }, { seenStory: () => true });
    run.pickNode(run.choices()[0]!.id);
    const p = run.world.players[0]!;
    give(p, [['bulttong', 3], ['eoreumjang', 3]]);
    removeCard(p, 'bulttong');
    giveCard(p, 'bulttong');
    expect(run.counter('set:heundeulgi')).toBe(1);
    run.abandon();
    meta.applyRunResult(run.result!, { mode: 'story', depth: 0 });
    expect(meta.achievementProgress('ach.heundeulgi').value).toBe(2);
    expect(meta.isUnlocked(Cards.get('dalgunindu'))).toBe(false);
    // 셋째 판: 불 6 으로 폭탄까지
    expect(oneRun(meta, [['gwansol', 5], ['bujikkaengi', 1], ['seonge', 3]], 3)).toEqual(['heundeulgi', 'poktan', 'gudeunja']);
    expect(meta.achievementProgress('ach.heundeulgi').done).toBe(true);
    expect(meta.achievementProgress('ach.gudeunja').done).toBe(true);
    for (const id of locked) expect(meta.isUnlocked(Cards.get(id)), id).toBe(true);
    expect(meta.isUnlocked(Weapons.get('hwaseung'))).toBe(true);
    expect(Achievements.get('ach.jokbobaksa').goal).toEqual({ counter: 'max:setKinds', gte: 24 });
    expect(meta.achievementProgress('ach.jokbobaksa').value).toBeGreaterThanOrEqual(8);
  });
});
