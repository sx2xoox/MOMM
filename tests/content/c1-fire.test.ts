/**
 * C1 불 패 12장 (docs/plan/cards.md §5). 패마다 작은 싸움을 세워 설계서가 적은 동작이 실제로 나는지 본다.
 * 게임 콘텐츠의 닭 · 밤손님은 다른 묶음이 고쳐 쓰는 중이라, 수가 단순한 시험용 밤손님 · 연장 · 닭을 여기서 따로 세운다(id 는 'c1t.').
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import type { ChickenLook } from '@/render/look';
import { Cards, defineCharacter, defineEnemy, defineWeapon, Skills, Weapons } from '@/sim/registry';
import type { SimEnemy, SimPlayer } from '@/sim/internal';
import { countFx, enemyCtx, giveCard, holdStill, makeTestWorld, playerCtx, removeCard, runTicks, spawnTestEnemy, spawnTestFlock } from '@/sim/testkit';
import type { Enemy, Player } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';

// ── 시험용 밤손님 · 연장 · 닭 ─────────────────────────────────────────────
const T = (ko: string): { ko: string } => ({ ko });
const LOOK: ChickenLook = { body: 'hen', size: 28, palette: { body: '#c8b79a' } };
const ICON = { motif: 'question' };

defineWeapon({
  id: 'c1t.poke',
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
  id: 'c1t.char',
  name: T('시험 손님'),
  epithet: T('시험용'),
  blurb: [T('시험한다.')],
  rig: 'jokjebi',
  base: { maxHp: 1000, moveSpeed: 200, critChance: 0 },
  weapon: 'c1t.poke',
  passive: { name: T('없음'), desc: T('없다.') },
  active: { name: T('없음'), desc: T('없다.'), cooldown: 99, icon: ICON, cast() {} },
  dash: { dist: 120, time: 0.2, iframes: 0.3, cooldown: 1, charges: 2 },
});

const BASE = { blurb: T('시험용 닭이다.'), look: LOOK, radius: 12, xp: 1, speed: 0, touch: 0, move: { kind: 'static' as const } };
defineEnemy({ ...BASE, id: 'c1t.dummy', name: T('허수'), tier: 'grunt', hp: 100 });
defineEnemy({
  ...BASE,
  id: 'c1t.crier',
  name: T('우는 닭'),
  tier: 'grunt',
  hp: 80,
  attacks: [{ kind: 'crow', cooldown: 6, windup: 0.4, charge: 2, radius: 200, damage: 20, buff: 0.5 }],
});

function fireWorld(): { world: World; player: Player } {
  const { world, player } = makeTestWorld({ charId: 'c1t.char' });
  // 길목 첫 지연이 지나게 조금 돌린다
  runTicks(world, 30);
  return { world, player };
}

function dummy(world: World, x: number, y: number, hpMul = 1000): Enemy {
  const e = spawnTestEnemy(world, 'c1t.dummy', x, y, { hpMul });
  holdStill(e);
  return e;
}

const burnOf = (e: Enemy): { t: number; power: number } => {
  const s = e.statuses.burn;
  return s !== undefined && s.t > 0 ? { t: s.t, power: s.power } : { t: 0, power: 0 };
};
const unburn = (e: Enemy): void => {
  const s = e.statuses.burn;
  if (s !== undefined) s.t = 0;
};
const sim = (p: Player): SimPlayer => p as SimPlayer;
const ticks = (s: number): number => Math.round(s / DT);

describe('C1 불 패: 정의', () => {
  const PLAN: Array<[string, string, string?]> = [
    ['bulttong', 'pi'],
    ['gwansol', 'pi'],
    ['bujikkaengi', 'pi'],
    ['maeunyeongi', 'pi'],
    ['bamcham', 'pi', 'ach.bamchamgeori'],
    ['deulbul', 'tti'],
    ['bonghwa', 'tti'],
    ['honbul', 'tti', 'ach.moksuin'],
    ['seopjigo', 'tti', 'ach.heotgeoreum'],
    ['hwayak', 'kkut'],
    ['dalgunindu', 'kkut', 'ach.heundeulgi'],
    ['bulssidanji', 'gwang'],
  ];
  it('12장이 불 기운으로 설계서의 급 · 잠금 그대로 등록되어 있다', () => {
    for (const [id, rank, unlock] of PLAN) {
      const d = Cards.get(id);
      expect(d.suit, id).toBe('fire');
      expect(d.rank, id).toBe(rank);
      expect(d.unlock, id).toBe(unlock);
      expect(d.icon.tint, id).toBeDefined();
    }
    expect(Cards.all().filter((c) => c.suit === 'fire').length).toBe(12);
  });
  it('본보기 패가 빠지고 열쇠가 C1 · C3 의 패로 옮겨졌다', () => {
    for (const id of ['bulssi', 'sutbul', 'bokjumeoni']) expect(Cards.find(id)).toBeUndefined();
    expect(Skills.get('jwibulnori').awaken?.requires).toBe('deulbul');
    expect(['janggu', 'bonghwa']).toContain(Weapons.get('saechong').awaken?.requires);
  });
});

describe('C1 불 패: 동작', () => {
  it('불똥: 맞힌 닭이 8%(장마다 +8%)로 3초 불탄다. 세기는 맞힌 피해의 절반, lv(4) ~ lv(14)', () => {
    const { world, player } = fireWorld();
    const e = dummy(world, 200, 0);
    const w = playerCtx(player);
    const rate = (n: number): number => {
      let got = 0;
      for (let i = 0; i < n; i++) {
        unburn(e);
        w.hit(e, { damage: 10 });
        if (burnOf(e).t > 0) got++;
      }
      return got / n;
    };
    expect(rate(100)).toBe(0);
    giveCard(player, 'bulttong');
    const one = rate(600);
    expect(one).toBeGreaterThan(0.04);
    expect(one).toBeLessThan(0.13);
    for (let i = 0; i < 4; i++) giveCard(player, 'bulttong');
    const five = rate(600);
    expect(five).toBeGreaterThan(0.32);
    expect(five).toBeLessThan(0.48);
    // 세기: 확률을 가득 채워 놓고 본다
    player.stats.setMods('test', [{ stat: 'statusChance', add: 1 }]);
    const powerAt = (damage: number): { t: number; power: number } => {
      unburn(e);
      w.hit(e, { damage });
      return burnOf(e);
    };
    expect(powerAt(10)).toEqual({ t: 3, power: 5 });
    expect(powerAt(100).power).toBeCloseTo(14, 6);
    expect(powerAt(2).power).toBeCloseTo(4, 6);
  });

  it('관솔: 장마다 불 피해 +10%', () => {
    const { world, player } = fireWorld();
    const e = dummy(world, 200, 0);
    const w = playerCtx(player);
    const fireHit = (): number => {
      const hp = e.hp;
      w.hit(e, { damage: 10, element: 'fire' });
      return hp - e.hp;
    };
    expect(fireHit()).toBeCloseTo(10, 6);
    giveCard(player, 'gwansol');
    expect(player.stats.get('dmgFire')).toBeCloseTo(1.1, 6);
    expect(fireHit()).toBeCloseTo(11, 6);
    for (let i = 0; i < 4; i++) giveCard(player, 'gwansol');
    expect(fireHit()).toBeCloseTo(15, 6);
    // 불이 아닌 피해는 그대로다
    const hp = e.hp;
    w.hit(e, { damage: 10 });
    expect(hp - e.hp).toBeCloseTo(10, 6);
  });

  it('부지깽이: 불타는 닭에게만 치명타 확률 +7%(장마다 +7%)', () => {
    const { world, player } = fireWorld();
    for (let i = 0; i < 5; i++) giveCard(player, 'bujikkaengi');
    const cold = dummy(world, 200, 0);
    const hot = dummy(world, -200, 0);
    const w = playerCtx(player);
    w.applyStatus(hot, { id: 'burn', power: 1, duration: 100 });
    const crits = (e: Enemy, n: number): number => {
      world.fx.length = 0;
      for (let i = 0; i < n; i++) w.hit(e, { damage: 1 });
      return countFx(world, 'crit') / n;
    };
    expect(crits(cold, 300)).toBe(0);
    const hotRate = crits(hot, 800);
    expect(hotRate).toBeGreaterThan(0.28);
    expect(hotRate).toBeLessThan(0.42);
  });

  it('매운 연기: 불타는 닭에게 받는 피해가 장마다 6% 준다', () => {
    const { world, player } = fireWorld();
    const p = sim(player);
    const calm = dummy(world, 300, 0);
    const smoky = dummy(world, -300, 0);
    playerCtx(player).applyStatus(smoky, { id: 'burn', power: 1, duration: 100 });
    const ectx = enemyCtx(world);
    const taken = (from: Enemy): number => {
      p.iframes = 0;
      p.hp = p.maxHp;
      ectx.hurtPlayersIn(from, p.x, p.y, 40, 20);
      return p.maxHp - p.hp;
    };
    const takenEnv = (): number => {
      p.iframes = 0;
      p.hp = p.maxHp;
      ectx.hurtPlayersIn(null, p.x, p.y, 40, 20);
      return p.maxHp - p.hp;
    };
    const plain = taken(smoky);
    const plainCalm = taken(calm);
    const plainEnv = takenEnv();
    expect(plain).toBeGreaterThan(0);
    for (let i = 0; i < 5; i++) giveCard(player, 'maeunyeongi');
    expect(taken(smoky)).toBeCloseTo(plain * 0.7, 6);
    // 불타지 않는 닭과 닭 없는 피해는 그대로다
    expect(taken(calm)).toBeCloseTo(plainCalm, 6);
    expect(takenEnv()).toBeCloseTo(plainEnv, 6);
    // 쏜 닭이 이미 쓰러졌으면 그대로 받는다
    const gone = smoky.id;
    playerCtx(player).hit(smoky, { damage: 1e6, raw: true });
    runTicks(world, 1);
    p.iframes = 0;
    p.hp = p.maxHp;
    expect(world.getEnemy(gone)).toBeNull();
    ectx.hurtPlayersIn(smoky, p.x, p.y, 40, 20);
    expect(p.maxHp - p.hp).toBeCloseTo(plain, 6);
  });

  it('밤참: 불타 쓰러진 닭 12마리마다 체력 +2(장마다 +2). 불타지 않은 닭은 세지 않는다', () => {
    const { world, player } = fireWorld();
    const p = sim(player);
    giveCard(player, 'bamcham');
    const w = playerCtx(player);
    const fell = (burning: boolean): void => {
      // 떨어진 홍시를 줍지 않게 멀리 세운다
      const e = dummy(world, 420, 0, 1);
      if (burning) w.applyStatus(e, { id: 'burn', power: 1, duration: 10 });
      w.hit(e, { damage: 1e6, raw: true });
      runTicks(world, 1);
    };
    p.hp = 500;
    for (let i = 0; i < 11; i++) fell(true);
    for (let i = 0; i < 5; i++) fell(false);
    expect(p.hp).toBe(500);
    fell(true);
    expect(p.hp).toBeCloseTo(502, 6);
    giveCard(player, 'bamcham');
    for (let i = 0; i < 12; i++) fell(true);
    expect(p.hp).toBeCloseTo(506, 6);
  });

  it('들불: 불타던 닭이 쓰러지면 둘레 120 안의 2마리(장마다 +1)에 화상 3초. 불타지 않는 닭부터', () => {
    const { world, player } = fireWorld();
    giveCard(player, 'deulbul');
    const w = playerCtx(player);
    const big = dummy(world, 200, 0, 10); // 최대 체력 1000 → 5% = 50 은 lv(30) 으로 잘린다
    const nearHot = dummy(world, 230, 0);
    const midHot = dummy(world, 200, 40);
    const farCold1 = dummy(world, 290, 0);
    const farCold2 = dummy(world, 200, -100);
    const farCold3 = dummy(world, 110, 50);
    const outside = dummy(world, 360, 0);
    w.applyStatus(nearHot, { id: 'burn', power: 1, duration: 30 });
    w.applyStatus(midHot, { id: 'burn', power: 1, duration: 30 });
    w.applyStatus(big, { id: 'burn', power: 1, duration: 30 });
    const ember0 = countFx(world, 'ember');
    w.hit(big, { damage: 1e6, raw: true });
    runTicks(world, 1);
    const caught = [farCold1, farCold2, farCold3].filter((e) => burnOf(e).t > 0);
    expect(caught.length).toBe(2);
    // 가까운 둘(90 · 100)이 먼저다
    expect(caught).toEqual([farCold1, farCold2]);
    for (const e of caught) {
      expect(burnOf(e).power).toBeCloseTo(30, 6);
      expect(burnOf(e).t).toBeGreaterThan(2.9);
    }
    // 이미 불타던 닭은 그대로, 범위 밖은 붙지 않는다
    expect(burnOf(nearHot).power).toBeCloseTo(1, 6);
    expect(burnOf(outside).t).toBe(0);
    expect(countFx(world, 'ember')).toBeGreaterThan(ember0);

    // 3장이면 넷. 작은 닭이 쓰러져도 lv(4) 는 붙는다
    giveCard(player, 'deulbul');
    giveCard(player, 'deulbul');
    const chick = dummy(world, -300, 0, 0.1);
    const ring = [0, 1, 2, 3, 4].map((i) => dummy(world, -300 + Math.cos(i * 1.2) * 60, Math.sin(i * 1.2) * 60));
    w.applyStatus(chick, { id: 'burn', power: 1, duration: 30 });
    w.hit(chick, { damage: 1e6, raw: true });
    runTicks(world, 1);
    const lit = ring.filter((e) => burnOf(e).t > 0);
    expect(lit.length).toBe(4);
    for (const e of lit) expect(burnOf(e).power).toBeCloseTo(4, 6);
  });

  it('들불: 떼 안에서 불이 이어 번진다 (병아리 하나를 태울 만큼)', () => {
    const { world, player } = fireWorld();
    giveCard(player, 'deulbul');
    const line = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => dummy(world, 150 + i * 50, 0, 0.1)); // 체력 10
    playerCtx(player).applyStatus(line[0], { id: 'burn', power: 4, duration: 3 });
    runTicks(world, ticks(20), undefined, () => line.every((e) => e.dead));
    expect(line.every((e) => e.dead)).toBe(true);
  });

  it('봉화: 대장닭이 쓰러지면 남은 무리 전원에 화상 3초 (대장 최대 체력의 8 · 11%)', () => {
    const { world, player } = fireWorld();
    giveCard(player, 'bonghwa');
    const flock = spawnTestFlock(world, [{ enemy: 'c1t.dummy', count: 1 }, { enemy: 'c1t.dummy', count: 4 }], 300, 0);
    for (const e of flock) holdStill(e);
    const lead = flock[0];
    expect(lead.leader).toBe(true);
    const ring0 = countFx(world, 'ring');
    playerCtx(player).hit(lead, { damage: 1e6, raw: true });
    runTicks(world, 1);
    for (const e of flock.slice(1)) {
      expect(burnOf(e).t).toBeGreaterThan(2.9);
      expect(burnOf(e).power).toBeCloseTo(lead.maxHp * 0.08, 6);
    }
    expect(countFx(world, 'ring')).toBeGreaterThan(ring0);
    // 대장이 아닌 닭이 쓰러지면 붙지 않는다
    const other = spawnTestFlock(world, [{ enemy: 'c1t.dummy', count: 1 }, { enemy: 'c1t.dummy', count: 2 }], -300, 0);
    for (const e of other) holdStill(e);
    playerCtx(player).hit(other[1], { damage: 1e6, raw: true });
    runTicks(world, 1);
    expect(burnOf(other[0]).t).toBe(0);
    expect(burnOf(other[2]).t).toBe(0);
    // 2장: 11%
    giveCard(player, 'bonghwa');
    playerCtx(player).hit(other[0], { damage: 1e6, raw: true });
    runTicks(world, 1);
    expect(burnOf(other[2]).power).toBeCloseTo(other[0].maxHp * 0.11, 6);
  });

  it('혼불: 울음을 끊으면 둘레 200 에 불 피해 30(장마다 +30)과 화상 4초', () => {
    const { world, player } = fireWorld();
    sim(player).iframes = 1e9;
    giveCard(player, 'honbul');
    const crier = spawnTestEnemy(world, 'c1t.crier', 300, 0, { hpMul: 1 });
    const near = dummy(world, 300, 150);
    const far = dummy(world, 300, -260);
    runTicks(world, ticks(5), undefined, () => crier.crow > 0.2);
    expect(crier.crow).toBeGreaterThan(0.2);
    const hp0 = near.hp;
    const ring0 = countFx(world, 'ring');
    playerCtx(player).hit(crier, { damage: 1e6, raw: true });
    runTicks(world, 1);
    expect(hp0 - near.hp).toBeGreaterThanOrEqual(30 - 1e-6);
    expect(hp0 - near.hp).toBeLessThan(32);
    expect(burnOf(near).power).toBeCloseTo(6, 6);
    expect(burnOf(near).t).toBeGreaterThan(3.9);
    expect(far.hp).toBe(far.maxHp);
    expect(countFx(world, 'ring')).toBeGreaterThan(ring0);
    // 울지 않는 닭을 잡으면 아무 일도 없다
    const quiet = dummy(world, 300, 60, 0.1);
    const hp1 = near.hp;
    playerCtx(player).hit(quiet, { damage: 1e6, raw: true });
    runTicks(world, 1);
    expect(hp1 - near.hp).toBeLessThan(2);
  });

  it('섶 지고 불로: 받는 피해 +15%, 맞을 때마다 둘레 150 에 불 피해 45 · 화상 · 밀치기', () => {
    const { world, player } = fireWorld();
    const p = sim(player);
    const near = dummy(world, p.x + 100, p.y);
    const far = dummy(world, p.x + 220, p.y);
    const ectx = enemyCtx(world);
    const taken = (): number => {
      p.iframes = 0;
      p.hp = p.maxHp;
      ectx.hurtPlayersIn(far, p.x, p.y, 40, 20);
      return p.maxHp - p.hp;
    };
    const plain = taken();
    expect(near.hp).toBe(near.maxHp);
    giveCard(player, 'seopjigo');
    const boom0 = countFx(world, 'explode');
    expect(taken()).toBeCloseTo(plain * 1.15, 6);
    expect(near.maxHp - near.hp).toBeCloseTo(45, 6);
    expect(burnOf(near).power).toBeCloseTo(8, 6);
    expect(burnOf(near).t).toBeGreaterThan(3.9);
    expect(Math.hypot(near.kx, near.ky)).toBeGreaterThan(0);
    expect(far.hp).toBe(far.maxHp);
    expect(countFx(world, 'explode')).toBe(boom0 + 1);
    giveCard(player, 'seopjigo');
    const hp1 = near.hp;
    expect(taken()).toBeCloseTo(plain * 1.3, 6);
    expect(hp1 - near.hp).toBeCloseTo(90, 6);
  });

  it('화약 주머니: 불타던 닭이 쓰러지면 0.12초 뒤 둘레 90 에 최대 체력의 40%. 불타는 닭끼리 이어 터진다', () => {
    const { world, player } = fireWorld();
    giveCard(player, 'hwayak');
    const w = playerCtx(player);
    const a = dummy(world, 200, 0, 1); // 최대 체력 100 → 40
    const b = dummy(world, 260, 0, 0.3); // 체력 30: 터지면 쓰러지고 또 터진다 → 30 × 0.4 = 12
    const c = dummy(world, 330, 0); // a 에서 130 이라 첫 폭발에는 닿지 않는다
    const cold = dummy(world, 160, 70); // 불타지 않는 닭 (a 에서 81, b 에서 122)
    w.applyStatus(a, { id: 'burn', power: 1, duration: 30 });
    w.applyStatus(b, { id: 'burn', power: 1, duration: 30 });
    const boom0 = countFx(world, 'explode');
    const coldHp = cold.hp;
    w.hit(a, { damage: 1e6, raw: true });
    runTicks(world, 1);
    // 아직 터지지 않았다
    expect(countFx(world, 'explode')).toBe(boom0);
    expect(cold.hp).toBe(coldHp);
    runTicks(world, ticks(0.12) + 1);
    expect(countFx(world, 'explode')).toBe(boom0 + 1);
    expect(coldHp - cold.hp).toBeCloseTo(40, 6);
    expect(b.dead).toBe(true);
    expect(c.hp).toBe(c.maxHp);
    // b 가 터지며 c 를 친다
    runTicks(world, ticks(0.12) + 1);
    expect(countFx(world, 'explode')).toBe(boom0 + 2);
    expect(c.maxHp - c.hp).toBeCloseTo(12, 6);
    // 불타지 않던 닭이 쓰러지면 터지지 않는다
    w.hit(cold, { damage: 1e6, raw: true });
    runTicks(world, ticks(0.5));
    expect(countFx(world, 'explode')).toBe(boom0 + 2);

    // 2장: 60%, 둘레 110
    giveCard(player, 'hwayak');
    const d = dummy(world, -200, 0, 1);
    const e = dummy(world, -300, 0); // d 에서 100
    w.applyStatus(d, { id: 'burn', power: 1, duration: 30 });
    w.hit(d, { damage: 1e6, raw: true });
    runTicks(world, ticks(0.12) + 2);
    expect(e.maxHp - e.hp).toBeCloseTo(60, 6);
  });

  it('달군 인두: 불타는 닭을 맞히면 화상 초당 피해의 35%(2장 60%)를 바로. 닭 하나에 0.25초에 한 번', () => {
    const { world, player } = fireWorld();
    giveCard(player, 'dalgunindu');
    const w = playerCtx(player);
    const hot = dummy(world, 200, 0);
    const cold = dummy(world, -200, 0);
    w.applyStatus(hot, { id: 'burn', power: 20, duration: 100 });
    const struck = (e: Enemy): number => {
      const hp = e.hp;
      w.hit(e, { damage: 1 });
      return hp - e.hp;
    };
    expect(struck(hot)).toBeCloseTo(1 + 7, 6);
    expect(struck(hot)).toBeCloseTo(1, 6);
    expect(struck(cold)).toBeCloseTo(1, 6);
    runTicks(world, ticks(0.26));
    expect(struck(hot)).toBeCloseTo(8, 6);
    giveCard(player, 'dalgunindu');
    runTicks(world, ticks(0.26));
    expect(struck(hot)).toBeCloseTo(1 + 12, 6);
  });

  it('달군 인두: 연장으로 쏘는 동안 1초에 4번까지 문다', () => {
    const { world, player } = fireWorld();
    giveCard(player, 'dalgunindu');
    player.stats.setMods('test', [{ stat: 'fireRate', mult: 4 }]); // 1초에 16번 찌른다
    const hot = dummy(world, 120, 0);
    playerCtx(player).applyStatus(hot, { id: 'burn', power: 40, duration: 100 });
    world.fx.length = 0;
    const hp = hot.hp;
    runTicks(world, ticks(2), { fire: true, aim: 0 });
    // 2초: 찌르기 32번 × 10, 화상 80, 인두 8번 × 14
    const lost = hp - hot.hp;
    expect(lost).toBeGreaterThan(32 * 10 + 80 + 7 * 14 - 30);
    expect(lost).toBeLessThan(32 * 10 + 80 + 9 * 14 + 30);
    expect(countFx(world, 'ember')).toBeGreaterThanOrEqual(7);
    expect(countFx(world, 'ember')).toBeLessThanOrEqual(9);
  });

  it('불씨 단지: 내 화상은 꺼지지 않고 0.5초마다 ×1.05, 처음 세기의 2배에서 멈춘다', () => {
    const { world, player } = fireWorld();
    giveCard(player, 'bulssidanji');
    const w = playerCtx(player);
    const e = dummy(world, 200, 0);
    const other = dummy(world, -200, 0);
    w.applyStatus(e, { id: 'burn', power: 10, duration: 3 });
    w.applyStatus(other, { id: 'burn', power: 10, duration: 3 });
    // 남이 붙인 불은 건드리지 않는다
    other.statuses.burn!.by = 3;
    runTicks(world, ticks(1.05));
    expect(burnOf(e).power).toBeGreaterThan(10.4);
    expect(burnOf(e).power).toBeLessThan(11.6);
    runTicks(world, ticks(9));
    expect(burnOf(e).t).toBeGreaterThan(1);
    expect(burnOf(e).power).toBeCloseTo(20, 6);
    expect(burnOf(other).t).toBe(0);
    // 더 센 불이 새로 붙으면 그 세기가 새 처음이 된다
    w.applyStatus(e, { id: 'burn', power: 50, duration: 1 });
    runTicks(world, ticks(16));
    expect(burnOf(e).power).toBeCloseTo(100, 6);
    expect(burnOf(e).t).toBeGreaterThan(1);
    // 단지를 놓으면 불은 다시 꺼진다
    removeCard(player, 'bulssidanji');
    runTicks(world, ticks(2.6));
    expect(burnOf(e).t).toBe(0);
  });
});
