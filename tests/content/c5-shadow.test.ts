/**
 * 묶음 C5 그림자 패 12장 (docs/plan/cards.md §9).
 * 이 묶음의 패와 그 패를 여는 업적 넷, 시험용 밤손님 · 무대 · 닭 · 연장 · 재주(_guide), 본보기 패 봉화(_verify),
 * 그리고 이 파일이 세우는 시험 전용 닭 둘(우는 닭, 그림자를 덜 타는 닭)만 싣는다. 다른 묶음이 쓰는 중이어도 흔들리지 않는다.
 * 앞쪽은 패마다 수를 맞춰 보고, "실제 싸움" 은 조작(쏘기 · 회피)만 넣어 엔진이 돌리는 싸움에서 패가 일하는지 본다.
 */
import { describe, expect, it } from 'vitest';
import type { InputFrame } from '@/input/types';
import { allProblems, checkContent } from '@/content/_lib/gate';
import { P } from '@/render/palette';
import { Cards, Enemies, defineEnemy } from '@/sim/registry';
import { countFx, enemyCtx, giveCard, giveSkill, holdStill, makeTestWorld, playerCtx, runTicks, spawnTestEnemy, spawnTestFlock } from '@/sim/testkit';
import type { TestWorldOpts } from '@/sim/testkit';
import type { CardDef, Enemy, FxEvent, Player } from '@/sim/types';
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
// 본보기 패 봉화(대장을 잃은 무리에 불): 서열 패끼리 함께 돌려 본다
import.meta.glob('./_verify/cards/bonghwa.ts', { eager: true });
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
  // 운에 맡기는 치명타와 고슴도치의 가시를 끄고 패가 낸 것만 본다
  t.player.stats.setMods('test', [
    { stat: 'critChance', mult: 0 },
    { stat: 'thorns', mult: 0 },
  ]);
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

// ── 실제 싸움 ────────────────────────────────────────────────────────────────
// 위의 시험은 타격을 손으로 넣어 수를 맞춘다. 여기서는 조작(쏘기 · 회피)만 넣고 엔진이 돌리는 싸움에서 패가 일하는지 본다.
// 돌팔매(guide-dolpalmae)는 물리 9, 1초에 2.4발. 방아닭(guide-bangadak)은 쫓아와 전조 0.6초 뒤 찧는다(12).

const BANGA = Enemies.get(HEN);
/** 시험 전용: 제자리에서 6초 동안 울음을 모으는 방아닭(전조 0.5초) */
defineEnemy({ ...BANGA, id: 'c5-ureumdak', speed: 0, attacks: [{ kind: 'crow', cooldown: 30, warmup: 0.6, windup: 0.5, charge: 6, radius: 120, damage: 5 }] });
/** 시험 전용: 그림자를 덜 타는 방아닭(오골계 ogolgye 의 resist.shadow 0.5 를 본떴다) */
defineEnemy({ ...BANGA, id: 'c5-ogol', resist: { shadow: 0.5 } });

type Inp = Partial<InputFrame>;

/** 한 틱씩 돌리며 그 틱에 난 연출을 each 에 넘긴다(연출 더미는 틱마다 비운다). each 가 true 면 멈춘다. 돌린 틱 수 */
function play(world: World, ticks: number, inp: Inp | ((i: number) => Inp), each?: (fx: readonly FxEvent[], i: number) => boolean | void): number {
  for (let i = 0; i < ticks; i++) {
    world.fx.length = 0;
    runTicks(world, 1, typeof inp === 'function' ? inp(i) : inp);
    if (each?.(world.fx, i) === true) return i + 1;
  }
  return ticks;
}

/** 그 닭이 이 틱에 맞은 타격들의 피해. 상태이상 틱과 감전 연쇄(s 0.5)는 뺀다 */
const hitsOn = (fx: readonly FxEvent[], e: Enemy): number[] =>
  fx.filter((f) => (f.kind === 'hit' || f.kind === 'crit') && f.id === e.id && f.s !== 0.5).map((f) => f.n ?? 0);
/** 쏘기를 누른 채 그 닭을 겨눈다 */
const shootAt = (pl: Player, e: Enemy, over: Inp = {}): Inp => ({ fire: true, aim: Math.atan2(e.y - pl.y, e.x - pl.x), ...over });
/** 그 닭에게 처음 들어간 돌 하나의 피해 */
function firstStone(world: World, player: Player, e: Enemy): number {
  let d = 0;
  play(world, 180, () => shootAt(player, e), (fx) => {
    const h = hitsOn(fx, e);
    if (h.length > 0) d = h[0]!;
    return h.length > 0;
  });
  return d;
}
/** 무리의 졸개를 돌이 지나는 줄 밖으로 비켜 세운다 */
function aside(mates: Enemy[]): void {
  mates.forEach((m, i) => {
    holdStill(m);
    (m as { y: number }).y += (i % 2 === 0 ? 1 : -1) * (160 + 40 * i);
  });
}

/** 말뚝 과녁: 서서 공격하지 않고, 돌에 밀려나지도 않는다(오래 쏘아도 사거리 480 안에 남는다) */
function post(world: World, x: number, y: number): Enemy {
  const e = spawnTestEnemy(world, HEN, x, y, { hpMul: 100 });
  holdStill(e);
  // 엔진 쪽 몸무게(SimEnemy.mass): 넉백은 몸무게로 나눈다
  (e as unknown as { mass: number }).mass = 1e9;
  return e;
}

describe('C5 그림자 패: 실제 싸움', () => {
  it('밤이슬: 쫓아오는 방아닭 사이로 회피하면 저주가 붙고, 그 닭은 돌을 10% 더 아프게 맞는다', () => {
    const { world, player } = testWorld();
    giveCard(player, 'bamiseul');
    giveCard(player, 'bamiseul');
    runTicks(world, 30);
    const hens = [0, 1, 2].map((i) => spawnTestEnemy(world, HEN, player.x + 60 + i * 25, player.y + (i - 1) * 18, { hpMul: 100 }));
    const fresh = spawnTestEnemy(world, HEN, player.x - 40, player.y - 240, { hpMul: 100 });
    dashRight(world, player);
    for (const e of hens) expect(curse(e)).toBeCloseTo(0.1, 5);
    expect(curse(fresh)).toBe(0);
    expect(firstStone(world, player, fresh)).toBeCloseTo(9, 5);
    expect(firstStone(world, player, hens[2]!)).toBeCloseTo(9.9, 5);
  });

  it('까마귀 + 어둑시니: 회피로 벤 그림자 피해가 장마다 10% 크다. 물리인 돌은 벤 자리의 저주 20% 만 얹힌다', () => {
    const { world, player } = testWorld();
    giveCard(player, 'eoduksini');
    giveCard(player, 'kkamagwi');
    giveCard(player, 'kkamagwi');
    runTicks(world, 30);
    const hens = [0, 1].map((i) => spawnTestEnemy(world, HEN, player.x + 60 + i * 40, player.y, { hpMul: 100 }));
    const cuts: number[] = [];
    const take = (fx: readonly FxEvent[]): void => {
      for (const e of hens) cuts.push(...hitsOn(fx, e));
    };
    play(world, 1, { dash: true, mx: 1 }, take);
    play(world, 60, { mx: 1 }, (fx) => {
      take(fx);
      return player.dashT <= 0;
    });
    expect(cuts.length).toBe(2);
    for (const c of cuts) expect(c).toBeCloseTo(45 * 1.2, 5);
    expect(firstStone(world, player, hens[0]!)).toBeCloseTo(9 * 1.2, 5);
  });

  it('삿갓: 둘러싼 방아닭의 찧기를 다섯 장이면 열에 하나 넘게 흘린다. 패가 없으면 하나도 못 흘린다', () => {
    const fight = (cards: number): { slip: number; hurt: number } => {
      const { world, player } = testWorld({ seed: 5 });
      for (let i = 0; i < cards; i++) giveCard(player, 'satgat');
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        spawnTestEnemy(world, HEN, player.x + Math.cos(a) * 90, player.y + Math.sin(a) * 90, { hpMul: 100 });
      }
      let slip = 0;
      let hurt = 0;
      play(world, Math.round(120 / DT), {}, (fx) => {
        player.hp = player.maxHp;
        for (const f of fx) {
          if (f.kind === 'hurt') hurt++;
          if (f.kind === 'text' && f.str === '흘렸다') slip++;
        }
      });
      return { slip, hurt };
    };
    const none = fight(0);
    expect(none.slip).toBe(0);
    expect(none.hurt).toBeGreaterThan(25);
    const five = fight(5);
    const rate = five.slip / (five.slip + five.hurt);
    expect(rate).toBeGreaterThan(0.07);
    expect(rate).toBeLessThan(0.3);
  });

  it('재갈: 울음을 모으는 닭에게만 돌이 15% 더 들고, 그만큼 울음을 일찍 끊는다', () => {
    const fight = (cards: number): { calm: number[]; loud: number[]; cutAt: number } => {
      const { world, player, log } = testWorld();
      for (let i = 0; i < cards; i++) giveCard(player, 'jaegal');
      const e = spawnTestEnemy(world, 'c5-ureumdak', player.x + 200, player.y, { hpMul: 3 });
      const calm: number[] = [];
      const loud: number[] = [];
      let was = false;
      const at = play(world, Math.round(12 / DT), () => shootAt(player, e), (fx) => {
        const now = e.crow > 0;
        if (!e.dead && was === now) (now ? loud : calm).push(...hitsOn(fx, e));
        was = now;
        return (log.counters.crowCuts ?? 0) > 0;
      });
      return { calm, loud, cutAt: at * DT };
    };
    const plain = fight(0);
    const one = fight(1);
    for (const r of [plain, one]) {
      expect(r.calm.length).toBeGreaterThan(0);
      expect(r.loud.length).toBeGreaterThan(3);
      for (const d of r.calm) expect(d).toBeCloseTo(9, 5);
    }
    for (const d of plain.loud) expect(d).toBeCloseTo(9, 5);
    for (const d of one.loud) expect(d).toBeCloseTo(10.35, 5);
    // 울음이 다 차기(6초) 전에 쓰러뜨려 끊는다. 석 장이면 더 일찍
    expect(plain.cutAt).toBeLessThan(7.5);
    const three = fight(3);
    expect(three.cutAt).toBeLessThan(plain.cutAt - 0.8);
  });

  it('살: 돌에 맞은 닭에 저주 12% 가 붙어 다음 돌부터 더 아프다. 5초 뒤 풀리고 6초가 지나야 다시 붙는다', () => {
    const { world, player } = testWorld();
    giveCard(player, 'sal');
    const e = post(world, player.x + 160, player.y);
    const seq: Array<{ t: number; d: number }> = [];
    let inks = 0;
    play(world, Math.round(8 / DT), () => shootAt(player, e), (fx, i) => {
      for (const d of hitsOn(fx, e)) seq.push({ t: i * DT, d });
      inks += fx.filter((f) => f.kind === 'ink' && f.c === P.shade).length;
    });
    const t0 = seq[0]!.t;
    expect(seq[0]!.d).toBeCloseTo(9, 5);
    const cursed = seq.filter((h) => h.t > t0 && h.t < t0 + 4.9);
    expect(cursed.length).toBeGreaterThan(8);
    for (const h of cursed) expect(h.d).toBeCloseTo(10.08, 5);
    const gap = seq.filter((h) => h.t > t0 + 5.05 && h.t < t0 + 5.95);
    expect(gap.length).toBeGreaterThan(0);
    for (const h of gap) expect(h.d).toBeCloseTo(9, 5);
    const again = seq.filter((h) => h.t > t0 + 6.6);
    expect(again.length).toBeGreaterThan(0);
    for (const h of again) expect(h.d).toBeCloseTo(10.08, 5);
    expect(inks).toBe(2);
  });

  it('살 + 석전(본보기 재주): 재주가 맞힌 닭에도 저주가 붙는다', () => {
    const { world, player } = testWorld();
    giveCard(player, 'sal');
    expect(giveSkill(player, 'guide-seokjeon')).toBe(true);
    const e = spawnTestEnemy(world, HEN, player.x + 200, player.y, { hpMul: 100 });
    holdStill(e);
    play(world, Math.round(8 / DT), {}, () => curse(e) > 0);
    expect(e.hp).toBeLessThan(e.maxHp);
    expect(curse(e)).toBeCloseTo(0.12, 5);
  });

  it('저승 명부: 돌로 깎여 15% 아래가 된 대장닭이 그 자리에서 쓰러진다. 그림자를 덜 타는 닭도 같다', () => {
    const fell = (cards: number, lead: string): { stones: number; slashes: number; usurps: number } => {
      const { world, player, log } = testWorld();
      for (let i = 0; i < cards; i++) giveCard(player, 'jeoseungmyeongbu');
      const f = spawnTestFlock(world, [{ enemy: lead, count: 1 }, { enemy: HEN, count: 2 }], player.x + 200, player.y);
      const l = f[0]!;
      holdStill(l);
      aside(f.slice(1));
      let stones = 0;
      let slashes = 0;
      play(world, Math.round(10 / DT), () => shootAt(player, l), (fx) => {
        // 끝내는 타격은 돌과 같은 틱에 든다. 돌은 맞은 틱으로 센다
        if (hitsOn(fx, l).length > 0) stones++;
        slashes += fx.filter((x) => x.kind === 'slash' && x.c === P.shade).length;
        return l.dead;
      });
      expect(l.dead).toBe(true);
      return { stones, slashes, usurps: log.counters.usurps ?? 0 };
    };
    // 체력 40: 돌 넷이면 4(10%) 가 남는다. 패가 없으면 한 대 더 든다
    expect(fell(0, HEN)).toEqual({ stones: 5, slashes: 0, usurps: 1 });
    expect(fell(1, HEN)).toEqual({ stones: 4, slashes: 1, usurps: 1 });
    expect(fell(1, 'c5-ogol')).toEqual({ stones: 4, slashes: 1, usurps: 1 });
  });

  it('저승 명부 + 쥐도 새도 모르게 + 봉화(본보기): 끝낸 대장도 잡은 대장이라 무리가 멈추고 불이 붙는다. 멈춘 닭은 돌을 30% 더 맞는다', () => {
    const { world, player, log } = testWorld();
    giveCard(player, 'jeoseungmyeongbu');
    giveCard(player, 'jwidosaedo');
    giveCard(player, 'verify-bonghwa');
    const f = spawnTestFlock(world, [{ enemy: HEN, count: 1 }, { enemy: HEN, count: 3 }], player.x + 160, player.y);
    for (const e of f) holdStill(e);
    const [l, ...mates] = f as [Enemy, ...Enemy[]];
    play(world, Math.round(6 / DT), () => shootAt(player, l), () => l.dead);
    expect(log.counters.usurps).toBe(1);
    for (const m of mates) expect(m.statuses.burn?.t ?? 0).toBeGreaterThan(0);
    // 멈춘 동안 한 마리를 쏘고, 풀린 뒤 다른 한 마리를 쏜다
    const stunned: number[] = [];
    const m = mates[0]!;
    let was = (m.statuses.stun?.t ?? 0) > 0;
    expect(was).toBe(true);
    play(world, Math.round(1.2 / DT), () => shootAt(player, m), (fx) => {
      const now = (m.statuses.stun?.t ?? 0) > 0;
      // 쓰러뜨린 돌은 남은 체력만큼만 들어가니 뺀다
      if (was && now && !m.dead) stunned.push(...hitsOn(fx, m));
      was = now;
      return !now;
    });
    expect(stunned.length).toBeGreaterThan(0);
    for (const d of stunned) expect(d).toBeCloseTo(11.7, 5);
    const n = mates[2]!;
    expect((n.statuses.stun?.t ?? 0) > 0).toBe(false);
    expect(firstStone(world, player, n)).toBeCloseTo(9, 5);
  });

  it('등잔 밑: 회피가 끝나고 처음 맞은 돌만 치명타(9 × 1.3 × 1.5)다. 회피 둘이면 치명타 둘', () => {
    const { world, player } = testWorld();
    giveCard(player, 'deungjanmit');
    const e = post(world, player.x + 260, player.y);
    const crits: Array<{ t: number; d: number }> = [];
    const plain: number[] = [];
    const ends: number[] = [];
    play(
      world,
      Math.round(7 / DT),
      (i) => shootAt(player, e, i === 60 ? { dash: true, my: 1 } : i === 240 ? { dash: true, my: -1 } : {}),
      (fx, i) => {
        if (fx.some((f) => f.kind === 'dashEnd')) ends.push(i * DT);
        for (const f of fx) {
          if (f.id !== e.id) continue;
          if (f.kind === 'crit') crits.push({ t: i * DT, d: f.n ?? 0 });
          if (f.kind === 'hit') plain.push(f.n ?? 0);
        }
      },
    );
    expect(ends.length).toBe(2);
    expect(crits.length).toBe(2);
    crits.forEach((c, k) => {
      expect(c.d).toBeCloseTo(9 * 1.3 * 1.5, 5);
      expect(c.t - ends[k]!).toBeGreaterThan(0);
      expect(c.t - ends[k]!).toBeLessThan(1.5);
    });
    expect(plain.length).toBeGreaterThan(8);
    for (const d of plain) expect(d).toBeCloseTo(9, 5);
  });

  it('등잔 밑 + 석전(본보기 재주): 재주가 맞힌 것은 첫 발이 아니다. 회피 창 안에 떨어진 돌도 치명타가 아니다', () => {
    const { world, player } = testWorld();
    giveCard(player, 'deungjanmit');
    giveSkill(player, 'guide-seokjeon');
    const e = post(world, player.x + 200, player.y);
    // 쏘지 않고 2초마다 위아래로 회피만 한다. 석전은 5초마다 알아서 떨어진다
    let skillHits = 0;
    let crits = 0;
    play(
      world,
      Math.round(24 / DT),
      (i) => (i % 120 === 0 ? { dash: true, my: (i / 120) % 2 === 0 ? 1 : -1 } : {}),
      (fx) => {
        skillHits += hitsOn(fx, e).length;
        crits += fx.filter((f) => f.kind === 'crit').length;
      },
    );
    expect(skillHits).toBeGreaterThan(3);
    expect(crits).toBe(0);
    // 연장의 돌은 그대로 첫 발이다
    runTicks(world, 1, { dash: true, my: 1 });
    runTicks(world, 30);
    expect(firstStone(world, player, e)).toBeCloseTo(9 * 1.3 * 1.5, 5);
  });

  it('개구멍 + 등잔 밑: 회피가 빨리 돌아오니 같은 시간에 치명타 첫 발이 더 잦다', () => {
    const fight = (holes: number): { dashes: number; crits: number } => {
      const { world, player } = testWorld();
      giveCard(player, 'deungjanmit');
      for (let i = 0; i < holes; i++) giveCard(player, 'gaegumeong');
      const e = post(world, player.x + 260, player.y);
      let dashes = 0;
      let crits = 0;
      let flip = 1;
      // 회피가 차는 대로 위아래로 번갈아 회피하며 쉬지 않고 쏜다
      play(
        world,
        Math.round(15 / DT),
        () => {
          if (player.dashCharges > 0 && player.dashT <= 0) {
            flip = -flip;
            return shootAt(player, e, { dash: true, my: flip });
          }
          return shootAt(player, e);
        },
        (fx) => {
          dashes += fx.filter((f) => f.kind === 'dash').length;
          crits += fx.filter((f) => f.kind === 'crit' && f.id === e.id).length;
        },
      );
      return { dashes, crits };
    };
    const base = fight(0);
    const five = fight(5);
    // 1.8초 → 1.26초: 15초에 8번 남짓에서 12번 남짓으로
    expect(base.dashes).toBeGreaterThanOrEqual(8);
    expect(five.dashes).toBeGreaterThanOrEqual(base.dashes + 3);
    expect(base.crits).toBeGreaterThanOrEqual(base.dashes - 1);
    expect(five.crits).toBeGreaterThan(base.crits);
  });

  it('도깨비 감투: 둘러싼 방아닭 사이에서 회피를 거듭하면, 회피가 끝난 뒤 1.2초 동안만 찧기를 흘린다', () => {
    const fight = (cards: number): { slip: number; late: number; hurt: number; drips: number } => {
      const { world, player } = testWorld({ seed: 3 });
      for (let i = 0; i < cards; i++) giveCard(player, 'dokkaebigamtu');
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        spawnTestEnemy(world, HEN, player.x + Math.cos(a) * 90, player.y + Math.sin(a) * 90, { hpMul: 100 });
      }
      let end = -1e9;
      let slip = 0;
      let late = 0;
      let hurt = 0;
      let drips = 0;
      const every = 120;
      play(
        world,
        Math.round(60 / DT),
        (i) => (i % every === 0 ? { dash: true, mx: (i / every) % 2 === 0 ? 1 : -1 } : {}),
        (fx, i) => {
          player.hp = player.maxHp;
          for (const f of fx) {
            if (f.kind === 'dashEnd') end = i;
            if (f.kind === 'hurt') hurt++;
            if (f.kind === 'ink' && f.c === P.shade && f.n === 1) drips++;
            if (f.kind === 'text' && f.str === '흘렸다') {
              slip++;
              if ((i - end) * DT > 1.2 + DT) late++;
            }
          }
        },
      );
      return { slip, late, hurt, drips };
    };
    const none = fight(0);
    expect(none.slip).toBe(0);
    const cap = fight(1);
    expect(cap.slip).toBeGreaterThan(5);
    expect(cap.late).toBe(0);
    expect(cap.hurt).toBeGreaterThan(5);
    // 30번 회피 × 1.2초 동안 0.2초마다 한 방울
    expect(cap.drips).toBeGreaterThan(30 * 4);
  });

  it('볏 꾸러미: 돌로 대장닭을 잡을 때마다 피해가 0.5% 씩 오른다', () => {
    const { world, player, log } = testWorld();
    giveCard(player, 'byeotkkureomi');
    for (let k = 1; k <= 3; k++) {
      const f = spawnTestFlock(world, [{ enemy: HEN, count: 1 }, { enemy: HEN, count: 1 }], player.x + 160, player.y);
      const l = f[0]!;
      holdStill(l);
      aside(f.slice(1));
      play(world, Math.round(6 / DT), () => shootAt(player, l), () => l.dead);
      expect(log.counters.usurps).toBe(k);
      expect(player.stats.get('damage')).toBeCloseTo(1 + 0.005 * k, 5);
      // 남은 졸개는 물려받기 전에 치운다
      for (const m of f.slice(1)) playerCtx(player).hit(m, { damage: 1e6, raw: true });
    }
    expect(log.counters.usurps).toBe(3);
    const e = spawnTestEnemy(world, HEN, player.x + 160, player.y, { hpMul: 100 });
    holdStill(e);
    expect(firstStone(world, player, e)).toBeCloseTo(9 * 1.015, 5);
  });

  it('어둑시니: 쫓아오는 약한 닭 무리 속으로 회피하면 베어 쓰러뜨리고, 회피가 곧바로 돌아온다', () => {
    const { world, player, log } = testWorld();
    giveCard(player, 'eoduksini');
    runTicks(world, 30);
    const hens = [0, 1, 2].map((i) => spawnTestEnemy(world, HEN, player.x + 60 + i * 22, player.y + (i - 1) * 20, { hpMul: 0.5 }));
    dashRight(world, player);
    for (const e of hens) expect(e.dead).toBe(true);
    const mine = log.kills.filter((k) => k.source.kind === 'card' && k.source.id === 'eoduksini');
    expect(mine.length).toBe(3);
    // 셋을 베었어도 돌아오는 것은 한 번(1.5초에 한 번)
    expect(player.dashCharges).toBe(1);
  });

  it('밤이슬 + 살 + 어둑시니: 저주는 겹치지 않고 가장 센 것이 남는다', () => {
    const { world, player } = testWorld();
    giveCard(player, 'bamiseul');
    giveCard(player, 'sal');
    giveCard(player, 'eoduksini');
    runTicks(world, 30);
    const cut = spawnTestEnemy(world, HEN, player.x + 70, player.y, { hpMul: 100 });
    const shot = spawnTestEnemy(world, HEN, player.x + 40, player.y - 260, { hpMul: 100 });
    holdStill(cut);
    holdStill(shot);
    dashRight(world, player);
    expect(curse(cut)).toBeCloseTo(0.2, 5);
    // 살(12%)이 걸려도 더 센 어둑시니의 20% 가 남는다
    firstStone(world, player, cut);
    expect(curse(cut)).toBeCloseTo(0.2, 5);
    firstStone(world, player, shot);
    expect(curse(shot)).toBeCloseTo(0.12, 5);
  });
});
