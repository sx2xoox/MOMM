/**
 * C8 복 패 12장 (docs/plan/cards.md §12). 패마다 작은 싸움을 세워 설계서가 적은 동작이 엔진 위에서 실제로 나는지 본다.
 * 수가 단순한 시험용 밤손님 · 연장 · 닭 · 패를 이 파일 안에 따로 둔다(id 는 'c8t.' 로 시작한다).
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import type { ChickenLook } from '@/render/look';
import { P } from '@/render/palette';
import { roll } from '@/content/cards/_lib';
import type { SimPlayer } from '@/sim/internal';
import { spawnPickup } from '@/sim/pickups';
import { Cards, defineCard, defineCharacter, defineEnemy, defineWeapon } from '@/sim/registry';
import { Rng } from '@/core/rng';
import { baseRunMods } from '@/sim/mods';
import { ODDS_BASE, rankWeights, rollCard, Run } from '@/sim/run';
import type { OfferCtx } from '@/sim/run';
import { countFx, enemyCtx, giveCard, holdStill, makeTestWorld, playerCtx, runTicks, spawnTestEnemy, spawnTestFlock, testSpec } from '@/sim/testkit';
import type { TestLog, TestWorldOpts } from '@/sim/testkit';
import type { Enemy, Player, RunConfig, StatId } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';

// ── 시험용 밤손님 · 연장 · 닭 · 패 ──────────────────────────────────────────
const T = (ko: string): { ko: string } => ({ ko });
const LOOK: ChickenLook = { body: 'hen', size: 28, palette: { body: '#c8b79a' } };
const ICON = { motif: 'question' };

defineWeapon({
  id: 'c8t.poke',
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
  id: 'c8t.char',
  name: T('시험 손님'),
  epithet: T('시험용'),
  blurb: [T('시험한다.')],
  rig: 'jokjebi',
  base: { maxHp: 1000, moveSpeed: 200, critChance: 0.1 },
  weapon: 'c8t.poke',
  passive: { name: T('없음'), desc: T('없다.') },
  active: { name: T('없음'), desc: T('없다.'), cooldown: 99, icon: ICON, cast() {} },
  dash: { dist: 120, time: 0.2, iframes: 0.3, cooldown: 1, charges: 2 },
});

const BASE = { blurb: T('시험용 닭이다.'), look: LOOK, radius: 12, xp: 1, speed: 0, touch: 0, move: { kind: 'static' as const } };
defineEnemy({ ...BASE, id: 'c8t.dummy', name: T('허수'), tier: 'grunt', hp: 100 });
defineEnemy({
  ...BASE,
  id: 'c8t.crier',
  name: T('우는 닭'),
  tier: 'grunt',
  hp: 80,
  attacks: [{ kind: 'crow', cooldown: 30, windup: 0.4, charge: 2, radius: 200, damage: 20, buff: 0.5 }],
});

/** 쌍륙의 modifyLast 를 보려고, 얻은 차례로는 쌍륙 뒤에 도는 패: 치명타 확률 +30% */
defineCard({
  id: 'c8t.keen',
  name: T('날 선 눈'),
  desc: T('치명타가 잘 난다.'),
  suit: 'shadow',
  rank: 'pi',
  icon: ICON,
  hooks: {
    modifyHit(_ctx, spec) {
      spec.critAdd = (spec.critAdd ?? 0) + 0.3;
    },
  },
});

function luckWorld(over: TestWorldOpts = {}): { world: World; player: Player; log: TestLog } {
  const made = makeTestWorld({ charId: 'c8t.char', ...over });
  // 길목 첫 지연이 지나게 조금 돌린다
  runTicks(made.world, 30);
  return made;
}

function dummy(world: World, x: number, y: number, hpMul = 1000): Enemy {
  const e = spawnTestEnemy(world, 'c8t.dummy', x, y, { hpMul });
  holdStill(e);
  return e;
}

const sim = (p: Player): SimPlayer => p as SimPlayer;
const ticks = (s: number): number => Math.round(s / DT);
const kill = (player: Player, e: Enemy): void => playerCtx(player).hit(e, { damage: 1e9, raw: true });
const said = (world: World): string[] => world.fx.filter((f) => f.kind === 'text' && f.str !== undefined).map((f) => f.str!);
/** 닭에게 한 대 때려 들어간 피해 */
const dealt = (player: Player, e: Enemy, damage = 10): number => {
  const hp = e.hp;
  playerCtx(player).hit(e, { damage });
  return hp - e.hp;
};
/** 닭 하나와 대장이 아닌 졸개 하나로 된 무리. 대장이 첫째다 */
const pair = (world: World, x: number, y: number): Enemy[] => {
  const f = spawnTestFlock(world, [{ enemy: 'c8t.dummy', count: 1 }, { enemy: 'c8t.dummy', count: 1 }], x, y);
  for (const e of f) holdStill(e);
  return f;
};
/** 줍는 것을 밤손님 발밑에 놓고 주울 때까지 돌린다 */
const pickUp = (world: World, player: Player, kind: 'coin' | 'xp', value: number): void => {
  const pk = spawnPickup(world, kind, player.x, player.y, value, 0);
  runTicks(world, ticks(2), undefined, () => pk.dead);
  expect(pk.dead).toBe(true);
};
/** 우는 닭을 세우고 울음을 모으기 시작할 때까지 돌린다 */
const criers = (world: World, n: number): Enemy[] => {
  const list: Enemy[] = [];
  for (let i = 0; i < n; i++) list.push(spawnTestEnemy(world, 'c8t.crier', 260 + 40 * i, -120 + 120 * i, { hpMul: 1 }));
  runTicks(world, ticks(5), undefined, () => list.every((e) => e.crow > 0));
  for (const e of list) expect(e.crow).toBeGreaterThan(0);
  return list;
};
/** 모으던 울음이 다 울리고(새벽 장판이 깔리고 사라질 때까지) 조금 더 돌린다 */
const letCrow = (world: World, list: Enemy[]): void => {
  runTicks(world, ticks(4), undefined, () => list.every((e) => e.crow === 0));
  runTicks(world, ticks(0.8));
};

describe('C8 복 패: 정의', () => {
  const PLAN: Array<[string, string, string?]> = [
    ['kkachi', 'pi'],
    ['dwaejikkum', 'pi'],
    ['tteokgomul', 'pi'],
    ['gaepyeong', 'pi'],
    ['immageum', 'pi', 'ach.ipdansok'],
    ['pandon', 'tti'],
    ['motmeogeodogo', 'tti', 'ach.jongson'],
    ['uneunai', 'tti', 'ach.uneunai'],
    ['moanimyeondo', 'tti'],
    ['tikkeul', 'kkut'],
    ['yeotjangsu', 'kkut', 'ach.chamgyeon'],
    ['ssangnyuk', 'gwang', 'ach.paeyoksim'],
  ];
  it('12장이 복 기운으로 설계서의 급 · 잠금 · 기운 색 그대로 등록되어 있다', () => {
    for (const [id, rank, unlock] of PLAN) {
      const d = Cards.get(id);
      expect(d.suit, id).toBe('luck');
      expect(d.rank, id).toBe(rank);
      expect(d.unlock, id).toBe(unlock);
      expect(d.icon.tint, id).toBe(P.gardenia);
      expect(d.mods !== undefined || d.hooks !== undefined, id).toBe(true);
    }
    expect(Cards.all().filter((c) => c.suit === 'luck' && !c.id.startsWith('c8t.')).length).toBe(12);
    // 남이 고친 치명타 확률을 보는 패는 쌍륙 하나
    expect(Cards.get('ssangnyuk').modifyLast).toBe(true);
  });
});

describe('C8 복 패: 스탯 패', () => {
  it('까치: 장마다 운 +0.2. 운이 오르면 고르기에서 높은 급의 몫이 커진다', () => {
    const { player } = luckWorld();
    const luck0 = player.stats.get('luck');
    const w0 = rankWeights(ODDS_BASE, luck0);
    giveCard(player, 'kkachi');
    expect(player.stats.get('luck') - luck0).toBeCloseTo(0.2, 9);
    for (let i = 0; i < 4; i++) giveCard(player, 'kkachi');
    expect(player.stats.get('luck') - luck0).toBeCloseTo(1, 9);
    const w5 = rankWeights(ODDS_BASE, player.stats.get('luck'));
    const share = (w: number[], r: number): number => w[r]! / w.reduce((a, b) => a + b, 0);
    expect(share(w5, 3)).toBeGreaterThan(share(w0, 3) * 1.5);
    expect(share(w5, 0)).toBeLessThan(share(w0, 0));
  });

  it('까치: 판이 실제로 패를 뽑을 때(rollCard) 열끗 · 광이 더 자주 나온다. 5장이면 11% → 18%쯤', () => {
    const { player } = luckWorld();
    const high = (seed: number): number => {
      const ctx: OfferCtx = { rng: new Rng(seed), unlocked: new Set(), banished: new Set(), act: 1, mods: baseRunMods() };
      let n = 0;
      for (let i = 0; i < 4000; i++) {
        const c = rollCard(player, ctx, ODDS_BASE, new Set());
        if (c !== null && (c.rank === 'kkut' || c.rank === 'gwang')) n++;
      }
      return n / 4000;
    };
    const before = high(21);
    expect(before).toBeGreaterThan(0.09);
    expect(before).toBeLessThan(0.13);
    for (let i = 0; i < 5; i++) giveCard(player, 'kkachi');
    // 운 1: (9×2 + 2×2.5) / (62 + 27×1.5 + 9×2 + 2×2.5) = 23 / 125.5
    const after = high(21);
    expect(after).toBeGreaterThan(0.16);
    expect(after).toBeLessThan(0.21);
  });

  it('돼지꿈: 주운 엽전 +12%(장마다). 5장이면 +60%', () => {
    const { world, player } = luckWorld();
    const got = (): number => {
      const c0 = player.coins;
      pickUp(world, player, 'coin', 50);
      return player.coins - c0;
    };
    expect(got()).toBe(50);
    giveCard(player, 'dwaejikkum');
    expect(got()).toBe(56);
    for (let i = 0; i < 4; i++) giveCard(player, 'dwaejikkum');
    expect(got()).toBe(80);
  });

  it('떡고물: 주운 낟알 +5%(장마다). 5장이면 +25%', () => {
    const { world, player, log } = luckWorld();
    const got = (): number => {
      const x0 = log.xp;
      pickUp(world, player, 'xp', 40);
      return log.xp - x0;
    };
    expect(got()).toBeCloseTo(40, 9);
    giveCard(player, 'tteokgomul');
    expect(got()).toBeCloseTo(42, 9);
    for (let i = 0; i < 4; i++) giveCard(player, 'tteokgomul');
    expect(got()).toBeCloseTo(50, 9);
  });

  it('개평: 다시 뽑기 +1(장마다). 판의 단계 올림에서 그만큼 더 뽑는다', () => {
    const config = (seed: string): RunConfig => ({
      seed,
      mode: 'story',
      depth: 0,
      whims: [],
      players: [{ slot: 0, name: '시험', charId: 'c8t.char', local: true }],
      metaMods: [[]],
      perks: [[]],
      unlocked: [],
    });
    const offerRerolls = (cards: number): { left: number; run: Run } => {
      const run = Run.create(config('c8-gaepyeong'), { seenStory: () => true });
      expect(run.phase).toBe('map');
      run.pickNode(run.choices()[0]!.id);
      for (let i = 0; i < cards; i++) giveCard(run.world.players[0]!, 'gaepyeong');
      run.world.hooks.xp(run.xpNext);
      run.step([null]);
      const offer = run.offer!;
      expect(offer.kind).toBe('levelup');
      return { left: offer.kind === 'levelup' ? offer.rerolls : -1, run };
    };
    const plain = offerRerolls(0).left;
    const one = offerRerolls(1);
    expect(one.left).toBe(plain + 1);
    const three = offerRerolls(3);
    expect(three.left).toBe(plain + 3);
    // 실제로 세 번 더 뽑힌다
    for (let i = 0; i < plain + 3; i++) expect(three.run.reroll()).toBe(true);
    expect(three.run.reroll()).toBe(false);
  });

  it('모 아니면 도: 치명타 배율 +0.9 · 피해 ×0.88 (장마다 한 번씩 더)', () => {
    const { world, player } = luckWorld();
    const e = dummy(world, 200, 0);
    const p = sim(player);
    p.stats.setMods('test', [{ stat: 'critChance', mult: 0 }]);
    expect(dealt(player, e)).toBeCloseTo(10, 6);
    giveCard(player, 'moanimyeondo');
    expect(player.stats.get('critMult')).toBeCloseTo(1.5 + 0.9, 9);
    expect(dealt(player, e)).toBeCloseTo(8.8, 6);
    // 치명타는 10 × 0.88 × 2.4
    p.stats.setMods('test', [{ stat: 'critChance', add: 1 }]);
    expect(dealt(player, e)).toBeCloseTo(21.12, 6);
    giveCard(player, 'moanimyeondo');
    giveCard(player, 'moanimyeondo');
    expect(player.stats.get('critMult')).toBeCloseTo(1.5 + 2.7, 9);
    expect(dealt(player, e)).toBeCloseTo(10 * 0.88 ** 3 * 4.2, 6);
    p.stats.setMods('test', [{ stat: 'critChance', mult: 0 }]);
    expect(dealt(player, e)).toBeCloseTo(10 * 0.88 ** 3, 6);
  });
});

describe('C8 복 패: 엽전 패', () => {
  it('입막음 값: 울음을 끊으면 엽전 +3(장마다 +3). 울지 않는 닭은 아무 일도 없다', () => {
    const { world, player } = luckWorld();
    sim(player).iframes = 1e9;
    giveCard(player, 'immageum');
    const [a, b] = criers(world, 2);
    const spark0 = countFx(world, 'spark');
    let c0 = player.coins;
    kill(player, a!);
    runTicks(world, 1);
    expect(player.coins - c0).toBe(3);
    expect(countFx(world, 'spark')).toBeGreaterThan(spark0);
    // 울지 않는 닭
    c0 = player.coins;
    kill(player, dummy(world, -200, 0, 0.1));
    runTicks(world, 1);
    expect(player.coins - c0).toBe(0);
    // 2장: 6
    giveCard(player, 'immageum');
    expect(b!.crow).toBeGreaterThan(0);
    c0 = player.coins;
    kill(player, b!);
    runTicks(world, 1);
    expect(player.coins - c0).toBe(6);
  });

  it('판돈: 대장닭이 쓰러지면 엽전 장수 × (1 + 거듭 횟수). 첫 대장 2 · 둘째 3, 대장 아닌 닭은 0', () => {
    const { world, player } = luckWorld();
    giveCard(player, 'pandon');
    const f = spawnTestFlock(world, [{ enemy: 'c8t.dummy', count: 1 }, { enemy: 'c8t.dummy', count: 3 }], 300, 0);
    for (const e of f) holdStill(e);
    expect(f[0]!.leader).toBe(true);
    let c0 = player.coins;
    kill(player, f[0]!);
    runTicks(world, 1);
    expect(player.coins - c0).toBe(2);
    // 대장이 아닌 닭
    c0 = player.coins;
    kill(player, f[3]!);
    runTicks(world, 1);
    expect(player.coins - c0).toBe(0);
    // 물려받은 대장: 둘째
    runTicks(world, ticks(4), undefined, () => f.some((e) => !e.dead && e.leader));
    const heir = f.find((e) => !e.dead && e.leader)!;
    expect(heir).toBeDefined();
    c0 = player.coins;
    kill(player, heir);
    runTicks(world, 1);
    expect(player.coins - c0).toBe(3);
    // 2장: 새 무리의 첫 대장 2 × 2
    giveCard(player, 'pandon');
    const g = pair(world, -300, 0);
    c0 = player.coins;
    kill(player, g[0]!);
    runTicks(world, 1);
    expect(player.coins - c0).toBe(4);
  });

  it('티끌 모아 태산: 가진 엽전 5닢마다 피해 +1%. 1장 +40% · 2장 +70%까지, 엽전이 줄면 함께 준다', () => {
    const { world, player } = luckWorld();
    const p = sim(player);
    p.stats.setMods('test', [{ stat: 'critChance', mult: 0 }]);
    const e = dummy(world, 200, 0);
    p.coins = 100;
    giveCard(player, 'tikkeul');
    // 얻는 즉시 센다
    expect(player.stats.get('damage')).toBeCloseTo(1.2, 9);
    expect(dealt(player, e)).toBeCloseTo(12, 6);
    p.coins = 37;
    runTicks(world, ticks(0.6));
    expect(player.stats.get('damage')).toBeCloseTo(1.07, 9);
    p.coins = 1000;
    runTicks(world, ticks(0.6));
    expect(player.stats.get('damage')).toBeCloseTo(1.4, 9);
    giveCard(player, 'tikkeul');
    expect(player.stats.get('damage')).toBeCloseTo(1.7, 9);
    expect(dealt(player, e)).toBeCloseTo(17, 6);
    // 장에서 다 쓰고 다음 길목에 들어서면 곧바로 맞춘다
    p.coins = 0;
    world.beginCombat(testSpec({ seed: 9 }));
    expect(player.stats.get('damage')).toBeCloseTo(1, 9);
  });

  it('못 먹어도 고: 대장닭마다 「고.」 피해 +6%, 5번까지. 맞으면 「판이 깨졌다.」 쌓은 번마다 엽전 -3', () => {
    const { world, player } = luckWorld();
    const p = sim(player);
    p.coins = 100;
    giveCard(player, 'motmeogeodogo');
    const go = (): void => {
      kill(player, pair(world, 300, 200 * Math.sin(world.tick))[0]!);
      runTicks(world, 1);
    };
    go();
    expect(player.stats.get('damage')).toBeCloseTo(1.06, 9);
    expect(said(world).filter((s) => s === '고.').length).toBe(1);
    // 쌓은 번이 눈금으로 보인다
    const gauge = (): unknown[] => Object.entries(player.gauges).filter(([k]) => k.includes('motmeogeodogo')).map(([, g]) => g);
    expect(gauge()).toEqual([{ value: 1, max: 5, style: 'pips' }]);
    for (let i = 0; i < 5; i++) go();
    // 다섯에서 멈춘다
    expect(player.stats.get('damage')).toBeCloseTo(1.3, 9);
    expect(said(world).filter((s) => s === '고.').length).toBe(6);
    expect(gauge()).toEqual([{ value: 5, max: 5, style: 'pips' }]);
    // 무적 중에 맞은 것은 맞은 것이 아니다
    const ectx = enemyCtx(world);
    p.iframes = 5;
    ectx.hurtPlayersIn(null, p.x, p.y, 40, 20);
    expect(player.stats.get('damage')).toBeCloseTo(1.3, 9);
    expect(p.coins).toBe(100);
    // 맞으면 날린다
    p.iframes = 0;
    const shell0 = countFx(world, 'shell');
    ectx.hurtPlayersIn(null, p.x, p.y, 40, 20);
    expect(p.hp).toBeLessThan(p.maxHp);
    expect(player.stats.get('damage')).toBeCloseTo(1, 9);
    expect(p.coins).toBe(85);
    expect(said(world)).toContain('판이 깨졌다.');
    expect(countFx(world, 'shell')).toBe(shell0 + 1);
    expect(gauge()).toEqual([]);
    // 쌓은 것이 없으면 맞아도 잃을 것이 없다
    p.iframes = 0;
    ectx.hurtPlayersIn(null, p.x, p.y, 40, 20);
    expect(p.coins).toBe(85);
    // 2장: 한 번에 +12%. 길목이 바뀌면 처음부터
    giveCard(player, 'motmeogeodogo');
    p.iframes = 1e9;
    go();
    go();
    expect(player.stats.get('damage')).toBeCloseTo(1.24, 9);
    world.beginCombat(testSpec({ seed: 9 }));
    expect(player.stats.get('damage')).toBeCloseTo(1, 9);
    expect(gauge()).toEqual([]);
  });

  it('우는 아이 젖 준다: 닭이 끝까지 울면 엽전 +6. 끊은 울음은 아무것도 없다. 길목마다 4번까지', () => {
    const { world, player } = luckWorld();
    sim(player).iframes = 1e9;
    giveCard(player, 'uneunai');
    // 끊으면 없다
    let c0 = player.coins;
    const cut = criers(world, 1);
    kill(player, cut[0]!);
    runTicks(world, ticks(1));
    expect(player.coins - c0).toBe(0);
    // 끝까지 울면 6
    c0 = player.coins;
    const spark0 = countFx(world, 'spark');
    const one = criers(world, 1);
    letCrow(world, one);
    expect(world.zones.some((z) => !z.dead && z.visual === 'dawn')).toBe(false);
    expect(player.coins - c0).toBe(6);
    expect(countFx(world, 'spark')).toBeGreaterThan(spark0);
    // 넷이 한꺼번에 울어도 길목에 4번까지: 앞의 1번 + 3번
    c0 = player.coins;
    letCrow(world, criers(world, 4));
    expect(player.coins - c0).toBe(18);
    // 다음 길목에서 다시 센다. 2장이면 12
    world.beginCombat(testSpec({ seed: 9 }));
    sim(player).iframes = 1e9;
    giveCard(player, 'uneunai');
    runTicks(world, 30);
    c0 = player.coins;
    letCrow(world, criers(world, 1));
    expect(player.coins - c0).toBe(12);
  });

  it('우는 아이 젖 준다: 울음 끊기 길목에서 싸움터의 새벽이 터지면 한 번 더 받는다', () => {
    const silent = luckWorld({ spec: { objective: 'silence' } });
    expect(silent.world.combat.objective).toBe('silence');
    const fight = luckWorld();
    const paidFor = (w: { world: World; player: Player }): number => {
      sim(w.player).iframes = 1e9;
      giveCard(w.player, 'uneunai');
      const c0 = w.player.coins;
      letCrow(w.world, criers(w.world, 3));
      return w.player.coins - c0;
    };
    // 섬멸 길목: 울음 셋 = 6 × 3
    expect(paidFor(fight)).toBe(18);
    // 울음 끊기 길목: 울음 셋에 싸움터의 새벽이 터져 하나 더 (거짓 새벽은 무적을 뚫고 아프다)
    const hp0 = silent.player.hp;
    expect(paidFor(silent)).toBe(24);
    expect(silent.player.hp).toBeLessThan(hp0);
    expect(silent.world.combat.dawn).toBe(0);
  });

  it('우는 아이 젖 준다: 전조를 두는 새벽(한 맺힌 닭의 마지막 울음)은 터질 때 받는다. 터지기 전에 걷히면 없다', () => {
    const { world, player } = luckWorld();
    sim(player).iframes = 1e9;
    giveCard(player, 'uneunai');
    // 한 맺힌(수식어): 쓰러지면 그 자리에 0.7초 전조 뒤 터지는 새벽 장판
    const grudge = spawnTestEnemy(world, 'c8t.dummy', 300, 0, { affixes: ['hanmaechin'], hpMul: 0.1 });
    holdStill(grudge);
    const c0 = player.coins;
    kill(player, grudge);
    runTicks(world, 1);
    const z = world.zones.find((q) => !q.dead && q.team === 1 && q.visual === 'dawn');
    expect(z).toBeDefined();
    expect(z!.delay).toBeGreaterThanOrEqual(0.45);
    runTicks(world, ticks(0.4));
    expect(player.coins).toBe(c0);
    runTicks(world, ticks(0.6));
    expect(player.coins - c0).toBe(6);
    // 같은 장판을 두 번 세지 않는다
    runTicks(world, ticks(1));
    expect(player.coins - c0).toBe(6);
    // 전조 중에 걷힌 장판(우두머리 단계가 바뀌거나 싸움을 넘기면 걷힌다)
    const other = spawnTestEnemy(world, 'c8t.dummy', -300, 0, { affixes: ['hanmaechin'], hpMul: 0.1 });
    holdStill(other);
    kill(player, other);
    runTicks(world, ticks(0.3));
    for (const q of world.zones) if (q.team === 1) q.dead = true;
    runTicks(world, ticks(1));
    expect(player.coins - c0).toBe(6);
  });

  it('엿장수 맘대로: 길목마다 솜씨 하나가 오르고 하나가 내린다. 2장이면 둘이 오른다. 뽑은 것을 한 줄로 말한다', () => {
    const { world, player } = luckWorld();
    const STATS: StatId[] = ['damage', 'fireRate', 'moveSpeed', 'skillHaste', 'area', 'critChance'];
    const UP = [0.3, 0.3, 0.2, 0.4, 0.3, 0.2];
    const DOWN = [-0.15, -0.15, -0.1, -0.2, -0.15, -0.05];
    const RISE = ['주먹이 맵고', '손이 빠르고', '발이 가볍고', '재주가 잘 돌고', '품이 넓고', '눈이 밝고'];
    const FALL = ['주먹이 무르다.', '손이 굼뜨다.', '발이 무겁다.', '재주가 더디다.', '품이 좁다.', '눈이 침침하다.'];
    const base = STATS.map((s) => player.stats.get(s));
    // 덧셈 스탯은 차이, 곱셈 스탯은 비율로 본다
    const delta = (i: number): number => {
      const v = player.stats.get(STATS[i]!);
      return STATS[i] === 'skillHaste' || STATS[i] === 'critChance' ? v - base[i]! : v / base[i]! - 1;
    };
    const look = (): { ups: number[]; downs: number[] } => {
      const ups: number[] = [];
      const downs: number[] = [];
      for (let i = 0; i < STATS.length; i++) {
        const d = delta(i);
        if (Math.abs(d) < 1e-9) continue;
        if (d > 0) {
          expect(d).toBeCloseTo(UP[i]!, 9);
          ups.push(i);
        } else {
          expect(d).toBeCloseTo(DOWN[i]!, 9);
          downs.push(i);
        }
      }
      return { ups, downs };
    };
    const seenUp = new Set<number>();
    const seenDown = new Set<number>();
    giveCard(player, 'yeotjangsu');
    for (let n = 0; n < 40; n++) {
      if (n > 0) world.beginCombat(testSpec({ seed: 100 + n }));
      const { ups, downs } = look();
      expect(ups.length).toBe(1);
      expect(downs.length).toBe(1);
      expect(ups[0]).not.toBe(downs[0]);
      seenUp.add(ups[0]!);
      seenDown.add(downs[0]!);
      const line = said(world).at(-1)!;
      expect(line).toBe(`${RISE[ups[0]!]} ${FALL[downs[0]!]}`);
    }
    // 여섯 갈래가 다 나온다
    expect(seenUp.size).toBe(6);
    expect(seenDown.size).toBe(6);
    // 2장: 얻는 자리에서 다시 뽑아 둘이 오른다
    giveCard(player, 'yeotjangsu');
    for (let n = 0; n < 10; n++) {
      if (n > 0) world.beginCombat(testSpec({ seed: 300 + n }));
      const { ups, downs } = look();
      expect(ups.length).toBe(2);
      expect(downs.length).toBe(1);
      expect(ups).not.toContain(downs[0]);
      // 오름말 둘(뽑힌 차례)과 내림말 하나
      const line = said(world).at(-1)!;
      const [a, b] = ups as [number, number];
      expect([`${RISE[a]} ${RISE[b]} ${FALL[downs[0]!]}`, `${RISE[b]} ${RISE[a]} ${FALL[downs[0]!]}`]).toContain(line);
      expect([...line].length).toBeLessThanOrEqual(34);
    }
  });
});

describe('C8 복 패: 쌍륙', () => {
  /** n 번 때려 치명타가 난 몫 */
  const critRate = (world: World, player: Player, e: Enemy, n: number): number => {
    const c0 = countFx(world, 'crit');
    for (let i = 0; i < n; i++) playerCtx(player).hit(e, { damage: 1 });
    return (countFx(world, 'crit') - c0) / n;
  };

  it('치명타 확률을 두 번 굴린 것으로 올린다: 10% → 19%, 50% → 75%', () => {
    const { world, player } = luckWorld();
    const e = dummy(world, 200, 0, 1e6);
    world.fx.length = 0;
    expect(critRate(world, player, e, 3000)).toBeGreaterThan(0.08);
    giveCard(player, 'ssangnyuk');
    world.fx.length = 0;
    const r = critRate(world, player, e, 3000);
    expect(r).toBeGreaterThan(0.16);
    expect(r).toBeLessThan(0.22);
    sim(player).stats.setMods('test', [{ stat: 'critChance', add: 0.4 }]);
    world.fx.length = 0;
    const r2 = critRate(world, player, e, 3000);
    expect(r2).toBeGreaterThan(0.72);
    expect(r2).toBeLessThan(0.78);
  });

  it('남이 더한 치명타 확률까지 본 뒤에 굴린다(modifyLast): 쌍륙을 먼저 얻어도 10% + 30% → 64%', () => {
    const { world, player } = luckWorld();
    const e = dummy(world, 200, 0, 1e6);
    giveCard(player, 'ssangnyuk');
    giveCard(player, 'c8t.keen');
    world.fx.length = 0;
    const r = critRate(world, player, e, 4000);
    // 먼저 돌았다면 1 − 0.9² + 0.3 = 49%
    expect(r).toBeGreaterThan(0.6);
    expect(r).toBeLessThan(0.68);
  });

  it('확률이 붙은 상태이상도 두 번 굴린다. 넘겨준 목록은 고치지 않는다', () => {
    const { world, player } = luckWorld();
    const e = dummy(world, 200, 0, 1e6);
    const status = [{ id: 'slow' as const, power: 0.2, duration: 5, chance: 0.3 }];
    const rate = (n: number): number => {
      let got = 0;
      for (let i = 0; i < n; i++) {
        const s = e.statuses.slow;
        if (s !== undefined) s.t = 0;
        playerCtx(player).hit(e, { damage: 1, status });
        const t = e.statuses.slow;
        if (t !== undefined && t.t > 0) got++;
      }
      return got / n;
    };
    const plain = rate(3000);
    expect(plain).toBeGreaterThan(0.26);
    expect(plain).toBeLessThan(0.34);
    giveCard(player, 'ssangnyuk');
    const twice = rate(3000);
    expect(twice).toBeGreaterThan(0.47);
    expect(twice).toBeLessThan(0.55);
    expect(status[0]!.chance).toBe(0.3);
    // statusChance 가 있으면 그것까지 더한 확률을 두 번 굴린다: 0.3 + 0.2 → 75%
    sim(player).stats.setMods('test', [{ stat: 'statusChance', add: 0.2 }]);
    const both = rate(3000);
    expect(both).toBeGreaterThan(0.71);
    expect(both).toBeLessThan(0.79);
  });

  it('패가 굴리는 확률(_lib.roll)도 두 번 굴린다: 30% → 51%', () => {
    const { player } = luckWorld();
    const ctx = playerCtx(player);
    const rate = (n: number): number => {
      let got = 0;
      for (let i = 0; i < n; i++) if (roll(ctx, 0.3)) got++;
      return got / n;
    };
    expect(rate(4000)).toBeLessThan(0.34);
    giveCard(player, 'ssangnyuk');
    const r = rate(4000);
    expect(r).toBeGreaterThan(0.47);
    expect(r).toBeLessThan(0.55);
  });
});

describe('C8 복 패: 다른 콘텐츠와 함께', () => {
  /** 한 틱씩 돌리며 그 닭이 맞은 타격(연출 hit · crit)을 모은다. 치명타는 음수로 적는다 */
  const hitsOn = (world: World, e: Enemy, seconds: number, inp: { fire: boolean; aim: number }, pin?: () => void): number[] => {
    const out: number[] = [];
    world.fx.length = 0;
    for (let i = 0; i < ticks(seconds); i++) {
      pin?.();
      runTicks(world, 1, inp);
      for (const f of world.fx) if ((f.kind === 'hit' || f.kind === 'crit') && f.id === e.id) out.push(f.kind === 'crit' ? -f.n! : f.n!);
      world.fx.length = 0;
    }
    return out;
  };
  const crits = (world: World, player: Player, e: Enemy, n: number): number => {
    world.fx.length = 0;
    for (let i = 0; i < n; i++) playerCtx(player).hit(e, { damage: 1 });
    return world.fx.filter((f) => f.kind === 'crit' && f.id === e.id).length / n;
  };

  it('노름꾼: 놋젓가락 · 벼락 맞을 놈(벼락)과 쌍륙 · 모 아니면 도. 새총의 조약돌이 실제로 그 확률과 배율로 들어간다', () => {
    const { world, player } = luckWorld({ weaponId: 'saechong' });
    // 쌍륙을 먼저 얻어도 벼락 맞을 놈이 대장에게 더한 확률까지 보고 굴린다
    for (const id of ['ssangnyuk', 'notjeotgarak', 'byeorangnom', 'moanimyeondo']) giveCard(player, id);
    const f = spawnTestFlock(world, [{ enemy: 'jangdak', count: 1 }, { enemy: 'jangdak', count: 1 }], 300, 0);
    for (const e of f) {
      holdStill(e);
      e.hp = e.maxHp = 1e9;
    }
    const [lead, mate] = f as [Enemy, Enemy];
    expect(lead.leader).toBe(true);
    mate.x = 0;
    mate.y = 320;
    const c = player.stats.get('critChance');
    expect(c).toBeCloseTo(0.15, 9);
    const twice = (p: number): number => 1 - (1 - p) ** 2;
    expect(Math.abs(crits(world, player, lead, 4000) - twice(c + 0.1))).toBeLessThan(0.035);
    expect(Math.abs(crits(world, player, mate, 4000) - twice(c))).toBeLessThan(0.035);
    // 새총 1단계 조약돌 7: 평타 7 × 0.88, 치명타는 거기에 배율 1.5 + 0.9
    const vals = hitsOn(world, lead, 40, { fire: true, aim: 0 }, () => {
      lead.x = 300;
      lead.y = 0;
    });
    expect(vals.length).toBeGreaterThan(100);
    const plain = 7 * 0.88;
    for (const v of vals) expect(Math.abs(v)).toBeCloseTo(v > 0 ? plain : plain * 2.4, 6);
    const share = vals.filter((v) => v < 0).length / vals.length;
    expect(share).toBeGreaterThan(twice(c + 0.1) - 0.12);
    expect(share).toBeLessThan(twice(c + 0.1) + 0.12);
  });

  it('대장 사냥: 판돈 · 못 먹어도 고 · 티끌 모아 태산이 함께 돈다. 장닭에게 들이받히면 판이 깨지고 엽전과 피해가 함께 준다', () => {
    const { world, player } = luckWorld();
    const p = sim(player);
    p.coins = 97;
    for (const id of ['tikkeul', 'pandon', 'motmeogeodogo']) giveCard(player, id);
    const dmg = (): number => player.stats.get('damage');
    expect(dmg()).toBeCloseTo(1.19, 9);
    p.iframes = 1e9;
    // 장닭이 이끄는 병아리 무리 셋의 대장을 잡는다
    for (let i = 0; i < 3; i++) {
      const f = spawnTestFlock(world, [{ enemy: 'jangdak', count: 1 }, { enemy: 'byeongari', count: 2 }], -420, -260 + 260 * i);
      for (const e of f) holdStill(e);
      expect(f[0]!.leader).toBe(true);
      kill(player, f[0]!);
      runTicks(world, 1);
    }
    // 판돈 2닢씩 → 103닢: 티끌 +20%, 못 먹어도 고 +6% × 3
    expect(p.coins).toBe(103);
    runTicks(world, ticks(0.6));
    expect(dmg()).toBeCloseTo(1 + 0.2 + 0.18, 9);
    // 장닭 하나를 풀어 둔다: 쫓아와 0.7초 움츠렸다 들이받는다
    const bull = spawnTestEnemy(world, 'jangdak', 320, 0, { hpMul: 100 });
    p.iframes = 0;
    const hp0 = p.hp;
    let wound = false;
    runTicks(world, ticks(15), undefined, () => {
      if (bull.anim === 'windup') wound = true;
      return p.hp < hp0;
    });
    expect(p.hp).toBeLessThan(hp0);
    expect(wound).toBe(true);
    expect(said(world)).toContain('판이 깨졌다.');
    expect(p.coins).toBe(103 - 9);
    runTicks(world, ticks(0.6));
    // 쌓은 것은 사라지고, 줄어든 엽전(94닢)만큼 티끌도 준다
    expect(dmg()).toBeCloseTo(1.18, 9);
  });

  it('울음: 날벼락(벼락)이 울음을 멈춰 세워도 끝까지 울면 우는 아이 젖 준다가, 울다 쓰러지면 입막음 값이 받는다', () => {
    const { world, player } = luckWorld();
    sim(player).iframes = 1e9;
    for (const id of ['nalbyeorak', 'immageum', 'uneunai']) giveCard(player, id);
    // 울음닭: 6초 동안 운다. 날벼락 30에 쓰러지지 않게 체력을 세 배로
    const a = spawnTestEnemy(world, 'ureumdak', 380, 0, { hpMul: 3 });
    let c0 = player.coins;
    runTicks(world, ticks(8), undefined, () => a.crow > 0);
    expect(a.crow).toBeGreaterThan(0);
    runTicks(world, ticks(0.5));
    expect(a.hp).toBeLessThan(a.maxHp);
    expect(a.statuses.stun).toBeDefined();
    runTicks(world, ticks(12), undefined, () => world.zones.some((z) => !z.dead && z.visual === 'dawn'));
    runTicks(world, ticks(0.3));
    expect(a.dead).toBe(false);
    expect(player.coins - c0).toBe(6);
    // 둘째는 울다 쓰러뜨린다
    const b = spawnTestEnemy(world, 'ureumdak', -380, 0, { hpMul: 3 });
    c0 = player.coins;
    runTicks(world, ticks(12), undefined, () => b.crow > 0.2);
    expect(b.crow).toBeGreaterThan(0.2);
    kill(player, b);
    runTicks(world, ticks(1));
    expect(player.coins - c0).toBe(3);
  });
});
