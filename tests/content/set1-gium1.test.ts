/**
 * SET1 기운 족보 ㄱ 8 (docs/plan/cards.md §13 의 앞 여덟). 족보마다 작은 싸움을 세워 설계서가 적은 동작이 실제로 나는지 본다.
 * 패는 족보를 세우는 데만 쓴다: 타격을 건드리지 않는 패(스탯만 · 맞는 쪽만)를 골라 족보의 몫만 잴 수 있게 한다.
 * 밤손님 · 연장 · 닭은 다른 묶음이 고쳐 쓰는 중이라 수가 단순한 시험용을 여기서 따로 세운다(id 는 'set1t.').
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import type { ChickenLook } from '@/render/look';
import { P, SUIT_COLOR } from '@/render/palette';
import { freshSave } from '@/meta';
import { settle, unlockedBy } from '@/meta/progress';
import { Cards, defineCharacter, defineEnemy, defineWeapon, Sets } from '@/sim/registry';
import type { SimPlayer } from '@/sim/internal';
import { countFx, enemyCtx, giveCard, holdStill, makeTestWorld, playerCtx, removeCard, runTicks, spawnTestEnemy, testSpec } from '@/sim/testkit';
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
