/**
 * 묶음 C4 독 패 12장 (docs/plan/cards.md §8).
 * 앞쪽은 시험용 밤손님 · 무대 · 닭(_guide, c4t.)으로 수를 하나씩 재고, 「진짜 싸움」은 게임의 새총 · 솔잎 다발과
 * 병아리 · 암탉 · 호위 · 우는닭을 세워 패가 싸움에서 실제로 하는 일을 본다(다른 묶음의 쌍륙 · 보약과 함께 쥐는 것도).
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { allProblems, checkContent } from '@/content/_lib/gate';
import { lv } from '@/content/cards/_lib';
import type { ChickenLook } from '@/render/look';
import { P } from '@/render/palette';
import { Cards, defineEnemy } from '@/sim/registry';
import {
  giveCard,
  holdStill,
  input,
  makeTestWorld,
  playerCtx,
  removeSkill,
  runTicks,
  spawnTestEnemy,
  spawnTestFlock,
  testSpec,
} from '@/sim/testkit';
import type { TestLog, TestWorldOpts } from '@/sim/testkit';
import type { CardDef, Enemy, Player, Zone } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';
import { gateEnv } from './_gate';

const IDS = [
  'ot',
  'dokbeoseot',
  'meju',
  'dokjumeoni',
  'ssuktteum',
  'sseogeundalgyal',
  'dokbuljanggun',
  'boyak',
  'mogitbul',
  'ssiganjang',
  'byeongjugo',
  'sonnimmama',
] as const;

import.meta.glob('./_guide/**/*.ts', { eager: true });
const SOURCES = import.meta.glob(
  [
    '/src/content/cards/ot.ts',
    '/src/content/cards/dokbeoseot.ts',
    '/src/content/cards/meju.ts',
    '/src/content/cards/dokjumeoni.ts',
    '/src/content/cards/ssuktteum.ts',
    '/src/content/cards/sseogeundalgyal.ts',
    '/src/content/cards/dokbuljanggun.ts',
    '/src/content/cards/boyak.ts',
    '/src/content/cards/mogitbul.ts',
    '/src/content/cards/ssiganjang.ts',
    '/src/content/cards/byeongjugo.ts',
    '/src/content/cards/sonnimmama.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

// ── 시험용 닭: 우는 닭과 독이 듣지 않는 과녁 ─────────────────────────────
const T = (ko: string): { ko: string } => ({ ko });
const LOOK: ChickenLook = { body: 'hen', size: 28, palette: { body: '#c8b79a' } };
const BASE = { blurb: T('시험용 닭이다.'), look: LOOK, radius: 12, xp: 1, speed: 0, touch: 0, move: { kind: 'static' as const } };
defineEnemy({
  ...BASE,
  id: 'c4t.crier',
  name: T('우는 닭'),
  tier: 'grunt',
  hp: 80,
  attacks: [{ kind: 'crow', cooldown: 6, windup: 0.4, charge: 2, radius: 200, damage: 20, buff: 0.5 }],
});
/** 3초만 쉬고 다시 우는 닭 */
defineEnemy({
  ...BASE,
  id: 'c4t.chatter',
  name: T('잦은 닭'),
  tier: 'grunt',
  hp: 80,
  attacks: [{ kind: 'crow', cooldown: 3, windup: 0.4, charge: 2, radius: 200, damage: 20, buff: 0.5 }],
});
/** 중독이 듣지 않아 장판의 틱 피해만 깎인다 */
defineEnemy({ ...BASE, id: 'c4t.stone', name: T('돌닭'), tier: 'grunt', hp: 100, immune: ['poison'] });

const HEN = 'guide-bangadak';

function testWorld(over: TestWorldOpts = {}): ReturnType<typeof makeTestWorld> {
  const t = makeTestWorld({ charId: 'guide-gosumdochi', ...over, spec: { biomeId: 'guide-jangteo', ...over.spec } });
  // 운에 맡기는 치명타를 끄고 패가 낸 것만 본다
  t.player.stats.setMods('test', [{ stat: 'critChance', mult: 0 }]);
  t.player.iframes = 1e9;
  return t;
}

/** 과녁 닭. 체력을 넉넉히 줘서 여러 번 맞혀도 쓰러지지 않는다 */
function target(world: World, x: number, y: number, hpMul = 100, id = HEN): Enemy {
  const e = spawnTestEnemy(world, id, x, y, { hpMul });
  holdStill(e);
  return e;
}

const ticks = (s: number): number => Math.round(s / DT);
const stacks = (e: Enemy): number => ((e.statuses.poison?.t ?? 0) > 0 ? (e.statuses.poison?.stacks ?? 0) : 0);
const power = (e: Enemy): number => ((e.statuses.poison?.t ?? 0) > 0 ? (e.statuses.poison?.power ?? 0) : 0);
const cure = (e: Enemy): void => {
  const s = e.statuses.poison;
  if (s !== undefined) s.t = 0;
};
const kill = (player: Player, e: Enemy): void => playerCtx(player).hit(e, { damage: 1e7, raw: true });
/** 이 밤손님이 깐 독 장판 */
const clouds = (world: World): Zone[] => world.zones.filter((z) => !z.dead && z.team === 0 && z.visual === 'poison');
/** 이 묶음의 패를 쥐면 lv(x) 가 얼마인가 (레벨 · 경 · 깊이는 출처와 상관없다) */
const L = (player: Player, x: number): number => lv(playerCtx(player), x);

describe('C4 독 패: 정의와 문지기', () => {
  it('열두 장이 설계서의 급 · 잠금대로 서고 문지기를 지난다', () => {
    const defs = IDS.map((id) => Cards.get(id));
    expect(defs.every((d) => d.suit === 'poison')).toBe(true);
    const rank = (r: CardDef['rank']): string[] => defs.filter((d) => d.rank === r).map((d) => d.id);
    expect(rank('pi')).toEqual(['ot', 'dokbeoseot', 'meju', 'dokjumeoni', 'ssuktteum']);
    expect(rank('tti')).toEqual(['sseogeundalgyal', 'dokbuljanggun', 'boyak', 'mogitbul']);
    expect(rank('kkut')).toEqual(['ssiganjang', 'byeongjugo']);
    expect(rank('gwang')).toEqual(['sonnimmama']);
    const locks = Object.fromEntries(defs.filter((d) => d.unlock !== undefined).map((d) => [d.id, d.unlock]));
    expect(locks).toEqual({
      dokbuljanggun: 'ach.daejangsanyang',
      mogitbul: 'ach.ssangpi',
      byeongjugo: 'ach.win.dukkeobi',
      sonnimmama: 'ach.dokbak',
    });
    for (const d of defs) expect(d.icon.tint, d.id).toBe(defs[0]!.icon.tint);
    expect(Object.keys(SOURCES).length).toBe(12);
    const report = checkContent({ cards: defs }, gateEnv({ sources: SOURCES }));
    const problems = allProblems(report);
    expect(problems, problems.join('\n')).toEqual([]);
  });
});

describe('C4 독 패: 피', () => {
  it('옻: 맞힌 닭이 10%(장마다 +10%)로 중독 한 겹 5초. 세기는 맞힌 피해와 상관없이 lv(1.2)', () => {
    const { world, player } = testWorld({ seed: 3 });
    runTicks(world, 30);
    const e = target(world, 200, 0, 1000);
    const w = playerCtx(player);
    const rate = (n: number, damage = 5): number => {
      let got = 0;
      for (let i = 0; i < n; i++) {
        cure(e);
        w.hit(e, { damage });
        if (stacks(e) > 0) got++;
      }
      return got / n;
    };
    expect(rate(100)).toBe(0);
    giveCard(player, 'ot');
    const one = rate(800);
    expect(one).toBeGreaterThan(0.07);
    expect(one).toBeLessThan(0.13);
    for (let i = 0; i < 4; i++) giveCard(player, 'ot');
    const five = rate(800);
    expect(five).toBeGreaterThan(0.44);
    expect(five).toBeLessThan(0.56);
    // 세기와 겹: 약한 타격이든 센 타격이든 lv(1.2), 맞힐 때마다 한 겹씩 쌓이고 시간이 돌아온다
    cure(e);
    player.stats.setMods('sure', [{ stat: 'statusChance', add: 1 }]);
    w.hit(e, { damage: 1 });
    expect(stacks(e)).toBe(1);
    expect(power(e)).toBeCloseTo(L(player, 1.2), 6);
    expect(e.statuses.poison!.t).toBeCloseTo(5, 6);
    runTicks(world, ticks(2));
    w.hit(e, { damage: 300 });
    w.hit(e, { damage: 1 });
    expect(stacks(e)).toBe(3);
    expect(power(e)).toBeCloseTo(L(player, 1.2), 6);
    expect(e.statuses.poison!.t).toBeCloseTo(5, 6);
    // 중독은 겹 × 세기가 1초 피해다
    const hp0 = e.hp;
    runTicks(world, ticks(1));
    expect(hp0 - e.hp).toBeCloseTo(3 * L(player, 1.2), 1);
  });

  it('독버섯: 독 피해 +10% 씩. 다른 기운의 피해는 그대로', () => {
    const { world, player } = testWorld();
    const e = target(world, 200, 0);
    const dealt = (element?: 'poison'): number => {
      const before = e.hp;
      playerCtx(player).hit(e, element === undefined ? { damage: 10 } : { damage: 10, element });
      return before - e.hp;
    };
    expect(dealt('poison')).toBeCloseTo(10, 5);
    giveCard(player, 'dokbeoseot');
    expect(player.stats.get('dmgPoison')).toBeCloseTo(1.1, 5);
    expect(dealt('poison')).toBeCloseTo(11, 5);
    expect(dealt()).toBeCloseTo(10, 5);
    for (let i = 0; i < 4; i++) giveCard(player, 'dokbeoseot');
    expect(dealt('poison')).toBeCloseTo(15, 5);
  });

  it('메주: 지속 시간 +8% 씩. 중독도 장판도 오래 간다', () => {
    const { world, player } = testWorld();
    const e = target(world, 200, 0);
    const w = playerCtx(player);
    giveCard(player, 'meju');
    expect(player.stats.get('duration')).toBeCloseTo(1.08, 5);
    w.applyStatus(e, { id: 'poison', power: 1, duration: 5 });
    expect(e.statuses.poison!.t).toBeCloseTo(5.4, 5);
    for (let i = 0; i < 4; i++) giveCard(player, 'meju');
    expect(player.stats.get('duration')).toBeCloseTo(1.4, 5);
    w.applyStatus(e, { id: 'poison', power: 1, duration: 5 });
    expect(e.statuses.poison!.t).toBeCloseTo(7, 5);
    const z = w.zone({ x: 0, y: 300, shape: { kind: 'circle', r: 50 }, visual: 'poison', duration: 4, damage: 0 });
    expect(z.duration).toBeCloseTo(5.6, 5);
  });

  it('독주머니: 상태이상 세기 +8% 씩 (중독 · 화상 · 서리에 다 든다)', () => {
    const { world, player } = testWorld();
    const e = target(world, 200, 0);
    const w = playerCtx(player);
    giveCard(player, 'dokjumeoni');
    expect(player.stats.get('statusPower')).toBeCloseTo(1.08, 5);
    for (let i = 0; i < 4; i++) giveCard(player, 'dokjumeoni');
    w.applyStatus(e, { id: 'poison', power: 2, duration: 5 });
    expect(power(e)).toBeCloseTo(2.8, 5);
    w.applyStatus(e, { id: 'burn', power: 5, duration: 3 });
    expect(e.statuses.burn!.power).toBeCloseTo(7, 5);
    w.applyStatus(e, { id: 'chill', power: 0.5, duration: 3 });
    expect(e.statuses.chill!.power).toBeCloseTo(0.7, 5);
  });

  it('쑥뜸: 장마다 1초에 체력 +0.15. 다섯 장이면 10초에 7.5', () => {
    const regain = (cards: number): number => {
      const { world, player } = testWorld();
      for (let i = 0; i < cards; i++) giveCard(player, 'ssuktteum');
      player.hp = 50;
      runTicks(world, ticks(10));
      return player.hp - 50;
    };
    expect(regain(0)).toBeCloseTo(0, 5);
    expect(regain(1)).toBeCloseTo(1.5, 2);
    expect(regain(5)).toBeCloseTo(7.5, 2);
  });
});

describe('C4 독 패: 띠', () => {
  it('썩은 달걀: 중독된 닭이 쓰러진 자리에 독 구름 4초. 70 · 85 · 100, 열 개까지, 40 안에 겹쳐 깔지 않는다', () => {
    const { world, player } = testWorld();
    giveCard(player, 'sseogeundalgyal');
    const w = playerCtx(player);
    const fell = (x: number, y: number, poisoned: boolean): void => {
      const e = target(world, x, y, 1);
      if (poisoned) w.applyStatus(e, { id: 'poison', power: 1, duration: 5 });
      kill(player, e);
      runTicks(world, 1);
    };
    fell(100, 0, false);
    expect(clouds(world).length).toBe(0);
    fell(100, 0, true);
    expect(clouds(world).length).toBe(1);
    expect(clouds(world)[0]!.shape).toEqual({ kind: 'circle', r: 70 });
    fell(120, 10, true);
    expect(clouds(world).length).toBe(1);
    // 구름 안의 닭은 0.5초마다 독 피해와 중독 한 겹을 받는다
    const inside = target(world, 90, 20);
    const stone = target(world, 110, -20, 100, 'c4t.stone');
    const hp0 = stone.hp;
    runTicks(world, ticks(1.6));
    expect(stacks(inside)).toBeGreaterThanOrEqual(3);
    expect(power(inside)).toBeCloseTo(L(player, 1.2), 6);
    const hits = Math.round((hp0 - stone.hp) / L(player, 2));
    expect(hits).toBeGreaterThanOrEqual(3);
    expect(hp0 - stone.hp).toBeCloseTo(hits * L(player, 2), 4);
    for (let i = 0; i < 12; i++) fell(-600 + i * 100, 300, true);
    expect(clouds(world).length).toBe(10);
    runTicks(world, ticks(4.2));
    expect(clouds(world).length).toBe(0);
    // 장마다 넓어진다
    giveCard(player, 'sseogeundalgyal');
    giveCard(player, 'sseogeundalgyal');
    fell(0, -300, true);
    expect(clouds(world)[0]!.shape).toEqual({ kind: 'circle', r: 100 });
  });

  it('독불장군: 무리를 다 잃은 대장닭에 1초마다 중독 2겹(장마다 +2). 무리가 남았거나 대장이 아니면 듣지 않는다', () => {
    const { world, player } = testWorld();
    giveCard(player, 'dokbuljanggun');
    const flock = spawnTestFlock(world, [{ enemy: HEN, count: 3 }], 400, 0);
    for (const e of flock) holdStill(e);
    const [chief, a, b] = flock as [Enemy, Enemy, Enemy];
    expect(chief.leader).toBe(true);
    const lone = target(world, -400, 0);
    runTicks(world, ticks(2.2));
    expect(stacks(chief)).toBe(0);
    kill(player, a);
    runTicks(world, ticks(1.2));
    expect(stacks(chief)).toBe(0);
    kill(player, b);
    runTicks(world, 1);
    const at = world.time;
    runTicks(world, ticks(3), undefined, () => stacks(chief) >= 4);
    // 1초에 한 번, 2겹씩
    expect(stacks(chief)).toBe(4);
    expect(world.time - at).toBeGreaterThan(1);
    expect(world.time - at).toBeLessThanOrEqual(2 + 2 * DT);
    expect(power(chief)).toBeCloseTo(L(player, 1.5), 6);
    expect(stacks(lone)).toBe(0);
    // 3장이면 한 번에 6겹
    giveCard(player, 'dokbuljanggun');
    giveCard(player, 'dokbuljanggun');
    const before = stacks(chief);
    runTicks(world, ticks(1.05));
    expect(stacks(chief)).toBe(Math.min(20, before + 6));
  });

  it('독불장군: 우두머리는 혼자 선 대장이어도 걸리지 않는다', () => {
    const { world, player } = testWorld({ idle: false, spec: { objective: 'boss', kind: 'boss', bossId: 'guide-kkokkodaegam' } });
    for (let i = 0; i < 3; i++) giveCard(player, 'dokbuljanggun');
    const b = world.getEnemy(world.combat.bossId)!;
    expect(b.boss).not.toBeNull();
    // 엔진은 우두머리를 무리에 넣지 않는다. 넣었다 치고 혼자 남은 대장으로 세운다
    Object.assign(b, { leader: true, flockId: 9999 });
    // 같은 싸움터의 혼자 남은 대장닭은 걸린다(패가 돌고 있다는 대조)
    const flock = spawnTestFlock(world, [{ enemy: HEN, count: 2 }], -400, 300);
    for (const e of flock) holdStill(e);
    kill(player, flock[1]!);
    runTicks(world, ticks(2.2));
    expect(stacks(flock[0]!)).toBeGreaterThanOrEqual(6);
    expect(stacks(b)).toBe(0);
  });

  it('보약 한 첩: 대장닭을 잡으면 체력 +2, 같은 무리에서 거듭 잡으면 +1씩 더. 장마다 한 번 더', () => {
    const run = (cards: number): number[] => {
      const { world, player } = testWorld();
      for (let i = 0; i < cards; i++) giveCard(player, 'boyak');
      const flock = spawnTestFlock(world, [{ enemy: HEN, count: 5 }], 400, 0);
      for (const e of flock) holdStill(e);
      const gains: number[] = [];
      for (let k = 0; k < 3; k++) {
        const chief = world.enemies.find((e) => !e.dead && e.leader);
        expect(chief).toBeDefined();
        player.hp = 40;
        kill(player, chief!);
        gains.push(player.hp - 40);
        // 다음 서열이 물려받을 때까지
        runTicks(world, ticks(3), undefined, () => world.enemies.some((e) => !e.dead && e.leader));
      }
      // 대장이 아닌 닭을 잡으면 아무 일도 없다
      const plain = world.enemies.find((e) => !e.dead && !e.leader)!;
      player.hp = 40;
      kill(player, plain);
      gains.push(player.hp - 40);
      return gains;
    };
    expect(run(0)).toEqual([0, 0, 0, 0]);
    expect(run(1)).toEqual([2, 3, 4, 0]);
    expect(run(2)).toEqual([4, 6, 8, 0]);
  });

  it('모깃불: 울기 시작한 닭 발밑에 독 연기 90 · 5초. 0.5초마다 독 피해 3(장마다 +3)과 중독 한 겹, 같은 닭에 8초에 한 번', () => {
    const { world, player } = testWorld();
    giveCard(player, 'mogitbul');
    giveCard(player, 'mogitbul');
    const crier = spawnTestEnemy(world, 'c4t.crier', 300, 0, { hpMul: 100 });
    const quiet = target(world, -300, 0);
    const stone = target(world, 330, 30, 100, 'c4t.stone');
    const seen = new Map<number, Zone>();
    /** 새로 핀 연기를 적는다. 멈추지 않는다 */
    const watch = (): boolean => {
      for (const z of clouds(world)) seen.set(z.id, z);
      return false;
    };
    runTicks(world, ticks(5), undefined, () => {
      watch();
      return seen.size > 0;
    });
    expect(crier.crow).toBeGreaterThan(0);
    expect(seen.size).toBe(1);
    const z = [...seen.values()][0]!;
    expect(Math.hypot(z.x - crier.x, z.y - crier.y)).toBeLessThan(1);
    expect(z.shape).toEqual({ kind: 'circle', r: 90 });
    expect(z.duration).toBeCloseTo(5, 5);
    // 연기를 마신다: 0.5초마다 한 겹, 돌닭은 틱마다 lv(3) × 2
    const hp0 = stone.hp;
    runTicks(world, ticks(1.6), undefined, watch);
    expect(stacks(crier)).toBeGreaterThanOrEqual(3);
    expect(power(crier)).toBeCloseTo(L(player, 1.5), 6);
    const hits = Math.round((hp0 - stone.hp) / (L(player, 3) * 2));
    expect(hits).toBeGreaterThanOrEqual(3);
    expect(hp0 - stone.hp).toBeCloseTo(hits * L(player, 3) * 2, 4);
    expect(stacks(quiet)).toBe(0);
    // 우는 동안 다시 피우지 않는다
    runTicks(world, ticks(1), undefined, watch);
    expect(seen.size).toBe(1);
    // 다른 우는 닭에게는 따로 핀다
    spawnTestEnemy(world, 'c4t.crier', -200, 300, { hpMul: 100 });
    runTicks(world, ticks(3), undefined, () => {
      watch();
      return seen.size > 1;
    });
    expect(seen.size).toBe(2);
  });

  it('모깃불: 같은 닭이 8초 안에 다시 울면 연기가 피지 않고, 8초가 지난 뒤의 울음에는 다시 핀다', () => {
    const { world, player } = testWorld();
    giveCard(player, 'mogitbul');
    const crier = spawnTestEnemy(world, 'c4t.chatter', 300, 0, { hpMul: 100 });
    const starts: number[] = [];
    const zones: number[] = [];
    const ids = new Set<number>();
    let was = 0;
    runTicks(world, ticks(16), undefined, () => {
      if (crier.crow > 0 && was === 0) starts.push(world.time);
      was = crier.crow;
      for (const z of clouds(world)) {
        if (ids.has(z.id)) continue;
        ids.add(z.id);
        zones.push(world.time);
      }
      return false;
    });
    // 3초 쉬고 다시 우는 닭: 세 번 울었다
    expect(starts.length).toBeGreaterThanOrEqual(3);
    expect(starts[1]! - zones[0]!).toBeLessThan(8);
    expect(starts[2]! - zones[0]!).toBeGreaterThan(8);
    // 첫 울음과 셋째 울음에만 핀다
    expect(zones.length).toBe(2);
    expect(zones[0]! - starts[0]!).toBeLessThan(0.2);
    expect(zones[1]! - starts[2]!).toBeLessThan(0.2);
  });
});

describe('C4 독 패: 열끗과 광', () => {
  it('씨간장: 길목에서 1초마다 상태이상 세기 +2%, +60%까지(2장 +100%). 길목에 들어서면 처음부터', () => {
    const { world, player } = testWorld({ idle: false });
    giveCard(player, 'ssiganjang');
    const sp = (): number => player.stats.get('statusPower');
    expect(sp()).toBeCloseTo(1, 6);
    runTicks(world, ticks(20), undefined, () => world.combat.time >= 10.5);
    expect(world.combat.time).toBeGreaterThanOrEqual(10.5);
    expect(sp()).toBeCloseTo(1.2, 6);
    // 새로 거는 상태이상이 진해진다
    const e = target(world, 0, 600);
    playerCtx(player).applyStatus(e, { id: 'poison', power: 1, duration: 5 });
    expect(power(e)).toBeCloseTo(1.2, 6);
    runTicks(world, ticks(40), undefined, () => world.combat.time >= 40.5);
    expect(sp()).toBeCloseTo(1.6, 6);
    giveCard(player, 'ssiganjang');
    runTicks(world, ticks(15), undefined, () => world.combat.time >= 55.5);
    expect(sp()).toBeCloseTo(2, 6);
    // 다음 길목에 들어서면 다시 익는다
    world.beginCombat(testSpec({ seed: 9, biomeId: 'guide-jangteo' }));
    expect(sp()).toBeCloseTo(1, 6);
  });

  it('병 주고 약 주고: 체력 5를 회복할 때마다 둘레 220 의 닭에 중독 한 겹(2장 두 겹), 1초에 네 번까지', () => {
    const { world, player } = testWorld();
    giveCard(player, 'byeongjugo');
    const w = playerCtx(player);
    const x = player.x;
    const y = player.y;
    const near = target(world, x + 150, y);
    const near2 = target(world, x, y - 200);
    const far = target(world, x + 300, y);
    player.hp = 30;
    w.heal(4);
    expect(stacks(near)).toBe(0);
    w.heal(1);
    expect(stacks(near)).toBe(1);
    expect(stacks(near2)).toBe(1);
    expect(stacks(far)).toBe(0);
    expect(power(near)).toBeCloseTo(L(player, 1.5), 6);
    // 한꺼번에 30 을 채워도 1초에 네 번까지. 남은 것은 다음 칸에 이어서 퍼진다
    runTicks(world, ticks(1.05));
    w.heal(30);
    expect(stacks(near)).toBe(5);
    runTicks(world, ticks(1.05));
    expect(stacks(near)).toBe(7);
    // 체력이 가득하면 찬 만큼이 없으니 아무 일도 없다
    player.hp = player.maxHp;
    w.heal(50);
    runTicks(world, ticks(1.05));
    expect(stacks(near)).toBe(7);
    // 2장이면 한 번에 두 겹
    giveCard(player, 'byeongjugo');
    player.hp = 30;
    w.heal(5);
    expect(stacks(near)).toBe(9);
    expect(stacks(far)).toBe(0);
  });

  it('병 주고 약 주고: 쑥뜸(regen)은 방아쇠가 아니고, 보약 한 첩은 방아쇠다', () => {
    const { world, player } = testWorld();
    giveCard(player, 'byeongjugo');
    for (let i = 0; i < 5; i++) giveCard(player, 'ssuktteum');
    const near = target(world, player.x + 120, player.y);
    player.hp = 30;
    runTicks(world, ticks(10));
    expect(player.hp).toBeGreaterThan(36);
    expect(stacks(near)).toBe(0);
    // 보약 세 장: 첫 대장에 체력 6 → 한 번 퍼진다
    for (let i = 0; i < 3; i++) giveCard(player, 'boyak');
    const flock = spawnTestFlock(world, [{ enemy: HEN, count: 3 }], player.x - 150, player.y);
    for (const e of flock) holdStill(e);
    player.hp = 30;
    kill(player, flock[0]!);
    expect(stacks(near)).toBe(1);
    expect(stacks(flock[1]!)).toBe(1);
  });

  it('손님마마: 3겹 이상 앓는 닭이 1초마다 70 안에서 겹이 적은 가까운 닭에 같은 세기 한 겹을 옮긴다', () => {
    const { world, player } = testWorld();
    giveCard(player, 'sonnimmama');
    const w = playerCtx(player);
    // 50 간격으로 한 줄. 맨 끝 하나는 100 떨어져 닿지 않는다
    const row = [0, 50, 100, 150].map((dx) => target(world, 300 + dx, 200, 1000));
    const off = target(world, 550, 200, 1000);
    const [a, b, c, d] = row as [Enemy, Enemy, Enemy, Enemy];
    w.applyStatus(a, { id: 'poison', power: 2, duration: 5, stacks: 3 });
    w.applyStatus(c, { id: 'poison', power: 1, duration: 5, stacks: 2 });
    runTicks(world, ticks(1.05));
    // a(3겹) → b(0): 가장 가까운 닭 하나에만, a 의 세기 그대로
    expect(stacks(b)).toBe(1);
    expect(power(b)).toBeCloseTo(2, 6);
    expect(b.statuses.poison!.t).toBeGreaterThan(4.5);
    expect(stacks(c)).toBe(2);
    expect(stacks(d)).toBe(0);
    expect(stacks(a)).toBe(3);
    // 2겹뿐인 c 는 옮기지 않는다. b 가 3겹이 되면 b 도 옮긴다
    w.applyStatus(b, { id: 'poison', power: 2, duration: 5, stacks: 2 });
    expect(stacks(b)).toBe(3);
    runTicks(world, ticks(1));
    // a → b 는 겹이 같아져 막히고, b(3) → c(2) 로 옮는다
    expect(stacks(c)).toBe(3);
    runTicks(world, ticks(1));
    // c 가 3겹이 되어 d 로 옮긴다. 닿지 않는 닭은 앓지 않는다
    expect(stacks(d)).toBe(1);
    expect(stacks(off)).toBe(0);
    // 남이 건 중독은 옮기지 않는다(함께하기: 이 밤손님 몫만)
    const x = target(world, -300, -200, 1000);
    const y = target(world, -260, -200, 1000);
    w.applyStatus(x, { id: 'poison', power: 2, duration: 5, stacks: 5 });
    x.statuses.poison!.by = 1;
    runTicks(world, ticks(1.05));
    expect(stacks(y)).toBe(0);
  });

  it('손님마마: 아직 3겹이 안 된 닭부터, 옮기던 닭이 3겹이 될 때까지 이어서 옮긴다', () => {
    const { world, player } = testWorld();
    giveCard(player, 'sonnimmama');
    const w = playerCtx(player);
    const src = target(world, 300, 0, 1000);
    const sick = target(world, 340, 0, 1000);
    const fresh = target(world, 300, 60, 1000);
    w.applyStatus(src, { id: 'poison', power: 2, duration: 30, stacks: 8 });
    w.applyStatus(sick, { id: 'poison', power: 2, duration: 30, stacks: 4 });
    // sick 의 중독은 다른 밤손님 몫으로 둔다(겹은 세지만 이 패로는 옮기지 않는다)
    sick.statuses.poison!.by = 1;
    runTicks(world, ticks(1.05));
    // 더 가까운 sick(4겹)은 이미 앓는다. 아직 3겹이 안 된 fresh 가 받는다
    expect(stacks(fresh)).toBe(1);
    expect(stacks(sick)).toBe(4);
    // fresh 보다 가까운 새 닭이 와도 fresh 가 3겹이 될 때까지 fresh 에 잇는다
    const nearer = target(world, 300, -30, 1000);
    runTicks(world, ticks(2));
    expect(stacks(fresh)).toBe(3);
    expect(stacks(nearer)).toBe(0);
    runTicks(world, ticks(1));
    expect(stacks(nearer)).toBe(1);
  });

  it('손님마마: 선 무리에서 3초마다 앓는 닭이 곱절이 된다. 한 마리만 찔러도 열여섯 마리가 13초 안에 다 앓는다', () => {
    const spread = (seeds: number[], secs: number, card = true): number[] => {
      const { world, player } = testWorld();
      if (card) giveCard(player, 'sonnimmama');
      const w = playerCtx(player);
      const pack: Enemy[] = [];
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) pack.push(target(world, 200 + i * 45, -200 + j * 45, 1000));
      for (const k of seeds) w.applyStatus(pack[k]!, { id: 'poison', power: 1, duration: 5, stacks: 3 });
      const counts: number[] = [];
      for (let t = 0; t < secs; t++) {
        runTicks(world, ticks(1));
        // 밤손님이 찌른 닭은 계속 찌른다(1초에 한 겹)
        for (const k of seeds) w.applyStatus(pack[k]!, { id: 'poison', power: 1, duration: 5, stacks: 1 });
        counts.push(pack.filter((e) => stacks(e) > 0).length);
      }
      return counts;
    };
    expect(spread([0], 13, false)).toEqual(Array(13).fill(1));
    const four = spread([0, 5, 10, 15], 8);
    expect(four[1]).toBeGreaterThanOrEqual(6);
    expect(four[7]).toBe(16);
    const one = spread([0], 13);
    console.log(four.join(' '), '|', one.join(' '));
    for (let i = 1; i < one.length; i++) expect(one[i]).toBeGreaterThanOrEqual(one[i - 1]!);
    expect(one[5]).toBeGreaterThanOrEqual(4);
    expect(one[12]).toBe(16);
  });
});
