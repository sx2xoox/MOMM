/**
 * 묶음 C5 그림자 패 12장 (docs/plan/cards.md §9).
 * 이 묶음의 패와 그 패를 여는 업적 넷, 그리고 시험용 밤손님 · 무대 · 닭(_guide)만 싣는다.
 * 다른 묶음이 같은 폴더에 쓰는 중이어도 이 시험은 제 것만 본다.
 * 패마다 엔진 위에서 설계서가 적은 일을 실제로 하는지 본다(타격 · 상태이상 · 스탯 · 회피).
 */
import { describe, expect, it } from 'vitest';
import { allProblems, checkContent } from '@/content/_lib/gate';
import { Cards } from '@/sim/registry';
import { countFx, enemyCtx, giveCard, holdStill, makeTestWorld, playerCtx, runTicks, spawnTestEnemy, spawnTestFlock } from '@/sim/testkit';
import type { TestWorldOpts } from '@/sim/testkit';
import type { CardDef, Enemy, Player } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';
import { gateEnv } from './_gate';

const IDS = [
  'bamiseul',
  'kkamagwi',
  'satgat',
  'gaegumeong',
  'jaegal',
  'sal',
  'jeoseungmyeongbu',
  'jwidosaedo',
  'deungjanmit',
  'dokkaebigamtu',
  'byeotkkureomi',
  'eoduksini',
] as const;

import.meta.glob('./_guide/**/*.ts', { eager: true });
import.meta.glob(
  [
    '/src/content/cards/bamiseul.ts',
    '/src/content/cards/kkamagwi.ts',
    '/src/content/cards/satgat.ts',
    '/src/content/cards/gaegumeong.ts',
    '/src/content/cards/jaegal.ts',
    '/src/content/cards/sal.ts',
    '/src/content/cards/jeoseungmyeongbu.ts',
    '/src/content/cards/jwidosaedo.ts',
    '/src/content/cards/deungjanmit.ts',
    '/src/content/cards/dokkaebigamtu.ts',
    '/src/content/cards/byeotkkureomi.ts',
    '/src/content/cards/eoduksini.ts',
    '/src/content/achievements/ach-mokcheong.ts',
    '/src/content/achievements/ach-sedaejjae.ts',
    '/src/content/achievements/ach-byeotsujip.ts',
    '/src/content/achievements/ach-teolkkeut.ts',
  ],
  { eager: true },
);
const SOURCES = import.meta.glob(
  [
    '/src/content/cards/bamiseul.ts',
    '/src/content/cards/kkamagwi.ts',
    '/src/content/cards/satgat.ts',
    '/src/content/cards/gaegumeong.ts',
    '/src/content/cards/jaegal.ts',
    '/src/content/cards/sal.ts',
    '/src/content/cards/jeoseungmyeongbu.ts',
    '/src/content/cards/jwidosaedo.ts',
    '/src/content/cards/deungjanmit.ts',
    '/src/content/cards/dokkaebigamtu.ts',
    '/src/content/cards/byeotkkureomi.ts',
    '/src/content/cards/eoduksini.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

const HEN = 'guide-bangadak';

function testWorld(over: TestWorldOpts = {}): ReturnType<typeof makeTestWorld> {
  const t = makeTestWorld({ charId: 'guide-gosumdochi', ...over, spec: { biomeId: 'guide-jangteo', ...over.spec } });
  // 운에 맡기는 치명타를 끄고 패가 낸 것만 본다
  t.player.stats.setMods('test', [{ stat: 'critChance', mult: 0 }]);
  return t;
}

/** 과녁 닭. 체력을 넉넉히 줘서 여러 번 맞혀도 쓰러지지 않는다 */
function target(world: World, x: number, y: number, hpMul = 100): Enemy {
  const e = spawnTestEnemy(world, HEN, x, y, { hpMul });
  holdStill(e);
  return e;
}

/** 한 번 맞혀 들어간 피해 */
function dealt(player: Player, e: Enemy, damage: number, element?: 'shadow'): number {
  const before = e.hp;
  playerCtx(player).hit(e, element === undefined ? { damage } : { damage, element });
  return before - e.hp;
}

/** 오른쪽(+x)으로 한 번 회피하고 회피가 끝날 때까지 돌린다. 회피 거리는 110 */
function dashRight(world: World, player: Player): void {
  runTicks(world, 1, { dash: true, mx: 1 });
  runTicks(world, 60, { mx: 1 }, () => player.dashT <= 0);
}

const curse = (e: Enemy): number => ((e.statuses.curse?.t ?? 0) > 0 ? (e.statuses.curse?.power ?? 0) : 0);

describe('C5 그림자 패: 정의와 문지기', () => {
  it('열두 장이 설계서의 급 · 잠금대로 서고 문지기를 지난다', () => {
    const defs = IDS.map((id) => Cards.get(id));
    expect(defs.every((d) => d.suit === 'shadow')).toBe(true);
    const rank = (r: CardDef['rank']): string[] => defs.filter((d) => d.rank === r).map((d) => d.id);
    expect(rank('pi')).toEqual(['bamiseul', 'kkamagwi', 'satgat', 'gaegumeong', 'jaegal']);
    expect(rank('tti')).toEqual(['sal', 'jeoseungmyeongbu', 'jwidosaedo', 'deungjanmit']);
    expect(rank('kkut')).toEqual(['dokkaebigamtu', 'byeotkkureomi']);
    expect(rank('gwang')).toEqual(['eoduksini']);
    const locks = Object.fromEntries(defs.filter((d) => d.unlock !== undefined).map((d) => [d.id, d.unlock]));
    expect(locks).toEqual({
      jaegal: 'ach.mokcheong',
      jwidosaedo: 'ach.sedaejjae',
      byeotkkureomi: 'ach.byeotsujip',
      eoduksini: 'ach.teolkkeut',
    });
    expect(Object.keys(SOURCES).length).toBe(12);
    const report = checkContent({ cards: defs }, gateEnv({ sources: SOURCES }));
    const problems = allProblems(report);
    expect(problems, problems.join('\n')).toEqual([]);
  });
});

describe('C5 그림자 패: 피', () => {
  it('밤이슬: 회피로 스친 닭에 저주 5%(장마다 +5%) 5초. 한 회피에 한 번, 비켜 선 닭은 안 걸린다', () => {
    const { world, player } = testWorld();
    giveCard(player, 'bamiseul');
    giveCard(player, 'bamiseul');
    runTicks(world, 30);
    const x0 = player.x;
    const y0 = player.y;
    const mid = target(world, x0 + 55, y0);
    const end = target(world, x0 + 115, y0 + 20);
    // 회피가 끝난 자리에서만 닿는 닭: 마지막 틱은 onDashEnd 가 본다
    const edge = target(world, x0 + 168, y0);
    const off = target(world, x0 + 55, y0 + 160);
    dashRight(world, player);
    expect(player.x - x0).toBeCloseTo(110, 0);
    expect(curse(mid)).toBeCloseTo(0.1, 5);
    expect(curse(end)).toBeCloseTo(0.1, 5);
    expect(curse(edge)).toBeCloseTo(0.1, 5);
    expect(curse(off)).toBe(0);
    expect(mid.statuses.curse!.t).toBeGreaterThan(4.5);
    // 저주는 모든 피해를 늘린다
    expect(dealt(player, mid, 10)).toBeCloseTo(11, 5);
    // 회피하지 않으면 붙지 않는다
    const near = target(world, player.x + 20, player.y);
    runTicks(world, 30);
    expect(curse(near)).toBe(0);
  });

  it('까마귀: 그림자 피해 +10% 씩. 다른 기운의 피해는 그대로', () => {
    const { world, player } = testWorld();
    const e = target(world, 200, 0);
    expect(dealt(player, e, 10, 'shadow')).toBeCloseTo(10, 5);
    giveCard(player, 'kkamagwi');
    expect(player.stats.get('dmgShadow')).toBeCloseTo(1.1, 5);
    expect(dealt(player, e, 10, 'shadow')).toBeCloseTo(11, 5);
    expect(dealt(player, e, 10)).toBeCloseTo(10, 5);
    for (let i = 0; i < 4; i++) giveCard(player, 'kkamagwi');
    expect(dealt(player, e, 10, 'shadow')).toBeCloseTo(15, 5);
  });

  it('삿갓: 흘릴 확률 +3%p 씩. 다섯 장이면 닭의 공격 열에 하나 넘게 흘린다', () => {
    const slips = (cards: number): number => {
      const { world, player } = testWorld({ seed: 11 });
      for (let i = 0; i < cards; i++) giveCard(player, 'satgat');
      expect(player.stats.get('evade')).toBeCloseTo(0.03 * cards, 5);
      runTicks(world, 2);
      const ectx = enemyCtx(world);
      let n = 0;
      for (let i = 0; i < 400; i++) {
        player.iframes = 0;
        player.hp = player.maxHp;
        ectx.hurtPlayersIn(null, player.x, player.y, 40, 5);
        if (player.hp === player.maxHp) n++;
      }
      return n;
    };
    expect(slips(0)).toBe(0);
    const n = slips(5);
    // 400 번에 15% 면 60 번 언저리
    expect(n).toBeGreaterThan(35);
    expect(n).toBeLessThan(90);
  });

  it('개구멍: 회피가 6% 씩 빨리 돌아온다 (다섯 장이면 1.8초가 1.26초)', () => {
    const recharge = (cards: number): number => {
      const { world, player } = testWorld();
      for (let i = 0; i < cards; i++) giveCard(player, 'gaegumeong');
      runTicks(world, 10);
      expect(player.dashCharges).toBe(1);
      runTicks(world, 1, { dash: true, mx: 1 });
      expect(player.dashCharges).toBe(0);
      return runTicks(world, 400, {}, () => player.dashCharges === 1) * DT;
    };
    expect(recharge(0)).toBeCloseTo(1.8, 1);
    expect(recharge(5)).toBeCloseTo(1.26, 1);
  });

  it('재갈: 우는 닭에게 피해 +15% 씩. 울지 않는 닭은 그대로', () => {
    const { world, player } = testWorld();
    const loud = target(world, 200, 0);
    const calm = target(world, -200, 0);
    giveCard(player, 'jaegal');
    (loud as { crow: number }).crow = 0.5;
    expect(dealt(player, loud, 10)).toBeCloseTo(11.5, 5);
    expect(dealt(player, calm, 10)).toBeCloseTo(10, 5);
    giveCard(player, 'jaegal');
    giveCard(player, 'jaegal');
    expect(dealt(player, loud, 10)).toBeCloseTo(14.5, 5);
  });
});

describe('C5 그림자 패: 띠', () => {
  it('살: 맞힌 닭에 저주 12%(장마다 +6%) 5초, 같은 닭에게는 6초에 한 번', () => {
    const { world, player } = testWorld();
    giveCard(player, 'sal');
    const e = target(world, 200, 0);
    const w = playerCtx(player);
    const ink0 = countFx(world, 'ink');
    w.hit(e, { damage: 1 });
    expect(curse(e)).toBeCloseTo(0.12, 5);
    expect(countFx(world, 'ink')).toBe(ink0 + 1);
    runTicks(world, Math.round(5.5 / DT));
    w.hit(e, { damage: 1 });
    expect(curse(e)).toBe(0);
    runTicks(world, Math.round(0.6 / DT));
    w.hit(e, { damage: 1 });
    expect(e.statuses.curse!.t).toBeGreaterThan(4);
    const f = target(world, -200, 0);
    giveCard(player, 'sal');
    w.hit(f, { damage: 1 });
    expect(curse(f)).toBeCloseTo(0.18, 5);
  });

  it('저승 명부: 체력 15% 아래 대장닭을 맞히면 끝낸다. 정예는 절반, 졸개와 우두머리는 안 된다', () => {
    const { world, player, log } = testWorld();
    giveCard(player, 'jeoseungmyeongbu');
    const w = playerCtx(player);
    const flock = spawnTestFlock(world, [{ enemy: HEN, count: 1 }, { enemy: HEN, count: 3 }], 300, 0);
    for (const e of flock) holdStill(e);
    const lead = flock[0]!;
    const mate = flock[1]!;
    expect(lead.leader).toBe(true);
    // 20% 까지 깎아도 남는다
    w.hit(lead, { damage: lead.maxHp * 0.8, raw: true });
    expect(lead.dead).toBe(false);
    const slash0 = countFx(world, 'slash');
    // 14% 가 되는 타격이 곧바로 끝낸다
    w.hit(lead, { damage: lead.maxHp * 0.06, raw: true });
    expect(lead.dead).toBe(true);
    expect(countFx(world, 'slash')).toBe(slash0 + 1);
    expect(log.counters.usurps).toBe(1);
    // 졸개는 아무리 숨이 얕아도 끝내지 않는다 (새 대장이 서기 전)
    w.hit(mate, { damage: mate.maxHp * 0.95, raw: true });
    expect(mate.dead).toBe(false);

    // 정예 대장: 문턱이 절반(7.5%)
    const elite = spawnTestFlock(world, [{ enemy: HEN, count: 1 }, { enemy: HEN, count: 2 }], -300, 0);
    for (const e of elite) holdStill(e);
    const el = elite[0]!;
    (el as { elite: boolean }).elite = true;
    w.hit(el, { damage: el.maxHp * 0.9, raw: true });
    expect(el.dead).toBe(false);
    w.hit(el, { damage: el.maxHp * 0.03, raw: true });
    expect(el.dead).toBe(true);

    // 장마다 +5%: 석 장이면 25%
    giveCard(player, 'jeoseungmyeongbu');
    giveCard(player, 'jeoseungmyeongbu');
    const more = spawnTestFlock(world, [{ enemy: HEN, count: 1 }, { enemy: HEN, count: 2 }], 0, 300);
    for (const e of more) holdStill(e);
    const m0 = more[0]!;
    w.hit(m0, { damage: m0.maxHp * 0.76, raw: true });
    expect(m0.dead).toBe(true);
  });

  it('저승 명부: 우두머리는 대장이어도 끝내지 않는다', () => {
    const { world, player } = testWorld({ idle: false, spec: { objective: 'boss', kind: 'boss', bossId: 'guide-kkokkodaegam' } });
    player.iframes = 1e9;
    giveCard(player, 'jeoseungmyeongbu');
    giveCard(player, 'jeoseungmyeongbu');
    giveCard(player, 'jeoseungmyeongbu');
    const b = world.getEnemy(world.combat.bossId)!;
    expect(b.boss).not.toBeNull();
    runTicks(world, 600, {}, () => !b.boss!.invuln);
    const w = playerCtx(player);
    // 꼬꼬대감은 절반에서 한 번 멈춘다. 2단계로 넘어간 뒤 20% 까지 깎는다
    w.hit(b, { damage: 1e7, raw: true });
    runTicks(world, 600, {}, () => b.boss!.phase === 1 && !b.boss!.invuln);
    (b as { leader: boolean }).leader = true;
    w.hit(b, { damage: b.maxHp * 0.3, raw: true });
    expect(b.hp / b.maxHp).toBeCloseTo(0.2, 5);
    w.hit(b, { damage: 1 });
    expect(b.dead).toBe(false);
    expect(b.hp / b.maxHp).toBeGreaterThan(0.19);
  });

  it('쥐도 새도 모르게: 기절한 닭에게 피해 +30% 씩. 대장을 잃고 멈춘 무리가 그렇다', () => {
    const { world, player } = testWorld();
    giveCard(player, 'jwidosaedo');
    const flock = spawnTestFlock(world, [{ enemy: HEN, count: 1 }, { enemy: HEN, count: 3 }], 300, 0);
    for (const e of flock) holdStill(e);
    const mate = flock[1]!;
    expect(dealt(player, mate, 5)).toBeCloseTo(5, 5);
    playerCtx(player).hit(flock[0]!, { damage: 1e6, raw: true });
    runTicks(world, 1);
    expect(mate.statuses.stun?.t ?? 0).toBeGreaterThan(0);
    expect(dealt(player, mate, 5)).toBeCloseTo(6.5, 5);
    giveCard(player, 'jwidosaedo');
    giveCard(player, 'jwidosaedo');
    expect(dealt(player, flock[2]!, 5)).toBeCloseTo(9.5, 5);
    // 멈춤이 풀리면 그대로
    runTicks(world, Math.round(1 / DT));
    expect(dealt(player, flock[3]!, 5)).toBeCloseTo(5, 5);
  });

  it('등잔 밑: 회피가 끝나고 1.5초 안의 첫 발은 치명타이고 피해 +30% 씩. 0.15초가 지나면 보통 발', () => {
    const { world, player } = testWorld();
    giveCard(player, 'deungjanmit');
    const e = target(world, 400, 0);
    runTicks(world, 30);
    // 회피 전에는 보통 발
    expect(countFx(world, 'crit')).toBe(0);
    expect(dealt(player, e, 10)).toBeCloseTo(10, 5);
    dashRight(world, player);
    runTicks(world, Math.round(0.5 / DT));
    const slash0 = countFx(world, 'slash');
    // 치명타 배율 1.5 × 피해 1.3
    expect(dealt(player, e, 10)).toBeCloseTo(19.5, 5);
    expect(countFx(world, 'crit')).toBe(1);
    expect(countFx(world, 'slash')).toBe(slash0 + 1);
    // 같은 틱의 두 번째 알(딱총의 한 방)도 첫 발이다
    expect(dealt(player, e, 10)).toBeCloseTo(19.5, 5);
    runTicks(world, Math.round(0.2 / DT));
    expect(dealt(player, e, 10)).toBeCloseTo(10, 5);
    // 1.5초 안에 쏘지 않으면 지나간다
    runTicks(world, Math.round(2.2 / DT));
    dashRight(world, player);
    runTicks(world, Math.round(1.7 / DT));
    expect(dealt(player, e, 10)).toBeCloseTo(10, 5);
    // 석 장: +90%
    giveCard(player, 'deungjanmit');
    giveCard(player, 'deungjanmit');
    runTicks(world, Math.round(1 / DT));
    dashRight(world, player);
    expect(dealt(player, e, 10)).toBeCloseTo(10 * 1.9 * 1.5, 5);
  });
});

describe('C5 그림자 패: 열끗과 광', () => {
  it('도깨비 감투: 회피가 끝나면 1.2초(2장 2초) 흘리기 +0.6, 그동안 0.2초마다 먹 한 방울', () => {
    const { world, player } = testWorld();
    giveCard(player, 'dokkaebigamtu');
    const base = player.stats.get('evade');
    runTicks(world, 30);
    dashRight(world, player);
    runTicks(world, 1);
    expect(player.stats.get('evade')).toBeCloseTo(base + 0.6, 5);
    const drip0 = countFx(world, 'ink');
    runTicks(world, Math.round(1.0 / DT));
    expect(countFx(world, 'ink') - drip0).toBeGreaterThanOrEqual(4);
    runTicks(world, Math.round(0.3 / DT));
    expect(player.stats.get('evade')).toBeCloseTo(base, 5);
    const after = countFx(world, 'ink');
    runTicks(world, 60);
    expect(countFx(world, 'ink')).toBe(after);

    giveCard(player, 'dokkaebigamtu');
    runTicks(world, 120);
    dashRight(world, player);
    runTicks(world, Math.round(1.8 / DT));
    expect(player.stats.get('evade')).toBeCloseTo(base + 0.6, 5);
    runTicks(world, Math.round(0.3 / DT));
    expect(player.stats.get('evade')).toBeCloseTo(base, 5);
  });

  it('볏 꾸러미: 얻은 뒤 쓰러뜨린 대장닭마다 피해 +0.5%. 한 장 +30%, 두 장 +50% 까지', () => {
    const { world, player } = testWorld();
    const w = playerCtx(player);
    const usurp = (): void => {
      const f = spawnTestFlock(world, [{ enemy: HEN, count: 1 }, { enemy: HEN, count: 1 }], 300, 0);
      w.hit(f[0]!, { damage: 1e6, raw: true });
      w.hit(f[1]!, { damage: 1e6, raw: true });
    };
    // 얻기 전의 대장은 세지 않는다
    usurp();
    giveCard(player, 'byeotkkureomi');
    expect(player.stats.get('damage')).toBeCloseTo(1, 5);
    for (let i = 0; i < 3; i++) usurp();
    expect(player.stats.get('damage')).toBeCloseTo(1.015, 5);
    // 대장을 잡을수록 더 아프게 친다
    const e = target(world, -200, 0);
    expect(dealt(player, e, 100)).toBeCloseTo(101.5, 5);
    for (let i = 0; i < 61; i++) usurp();
    // 64마리: 0.32 → 한 장의 한도 0.3
    expect(player.stats.get('damage')).toBeCloseTo(1.3, 5);
    giveCard(player, 'byeotkkureomi');
    expect(player.stats.get('damage')).toBeCloseTo(1.32, 5);
    for (let i = 0; i < 50; i++) usurp();
    expect(player.stats.get('damage')).toBeCloseTo(1.5, 5);
  });

  it('어둑시니: 회피로 스친 닭에 그림자 피해 45 와 저주 20% 4초. 한 회피에 한 번씩', () => {
    const { world, player } = testWorld();
    giveCard(player, 'eoduksini');
    runTicks(world, 30);
    const x0 = player.x;
    const y0 = player.y;
    const a = target(world, x0 + 50, y0);
    const b = target(world, x0 + 110, y0 - 15);
    const edge = target(world, x0 + 166, y0);
    const off = target(world, x0 + 50, y0 + 150);
    const slash0 = countFx(world, 'slash');
    dashRight(world, player);
    for (const e of [a, b, edge]) {
      expect(e.maxHp - e.hp).toBeCloseTo(45, 5);
      expect(curse(e)).toBeCloseTo(0.2, 5);
      expect(e.statuses.curse!.t).toBeGreaterThan(3.5);
    }
    expect(off.hp).toBe(off.maxHp);
    expect(countFx(world, 'slash')).toBe(slash0 + 3);
    // 다음 회피는 새로 벤다
    runTicks(world, 200, {}, () => player.dashCharges === 1);
    const back = target(world, player.x + 60, player.y);
    dashRight(world, player);
    expect(back.maxHp - back.hp).toBeCloseTo(45, 5);
  });

  it('어둑시니: 베어 쓰러뜨리면 회피가 곧바로 돌아온다. 1.5초에 한 번', () => {
    const { world, player } = testWorld();
    giveCard(player, 'eoduksini');
    runTicks(world, 30);
    const weak = (dx: number): Enemy => {
      const e = spawnTestEnemy(world, HEN, player.x + dx, player.y, { hpMul: 0.5 });
      holdStill(e);
      return e;
    };
    // 베어도 쓰러지지 않으면 돌아오지 않는다
    target(world, player.x + 60, player.y);
    dashRight(world, player);
    expect(player.dashCharges).toBe(0);
    runTicks(world, 200, {}, () => player.dashCharges === 1);
    // 쓰러뜨리면 회피가 끝나기 전에 한 칸이 찬다(다시 차는 데 1.8초 걸리는 칸)
    const k1 = weak(60);
    dashRight(world, player);
    expect(k1.dead).toBe(true);
    expect(player.dashCharges).toBe(1);
    // 곧바로 또 베어 쓰러뜨려도 1.5초 안이면 돌아오지 않는다
    const k2 = weak(60);
    dashRight(world, player);
    expect(k2.dead).toBe(true);
    expect(player.dashCharges).toBe(0);
    // 다시 차기를 기다린 뒤(1.5초가 지났다) 또 쓰러뜨리면 돌아온다
    runTicks(world, 200, {}, () => player.dashCharges === 1);
    const k3 = weak(60);
    dashRight(world, player);
    expect(k3.dead).toBe(true);
    expect(player.dashCharges).toBe(1);
  });
});
