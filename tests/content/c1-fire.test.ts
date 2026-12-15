/**
 * C1 불 패 12장 (docs/plan/cards.md §5). 패마다 작은 싸움을 세워 설계서가 적은 동작이 실제로 나는지 본다.
 * 게임 콘텐츠의 닭 · 밤손님은 다른 묶음이 고쳐 쓰는 중이라, 수가 단순한 시험용 밤손님 · 연장 · 닭을 여기서 따로 세운다(id 는 'c1t.').
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import type { ChickenLook } from '@/render/look';
import { P } from '@/render/palette';
import { Cards, defineCharacter, defineEnemy, defineWeapon, Skills, Weapons } from '@/sim/registry';
import type { SimEnemy, SimPlayer } from '@/sim/internal';
import {
  awakenSkill,
  countFx,
  enemyCtx,
  giveCard,
  holdStill,
  input,
  makeTestWorld,
  playerCtx,
  removeCard,
  removeSkill,
  runTicks,
  spawnTestEnemy,
  spawnTestFlock,
  upgradeSkill,
  upgradeWeapon,
} from '@/sim/testkit';
import type { TestLog } from '@/sim/testkit';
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
  it('도안은 저마다의 그림이다: 다른 패와 같은 그림이 아니고, 연장의 도안(연장 id)을 빌리지 않는다', () => {
    const pic = (m: string, v?: number): string => `${m}:${v ?? 0}`;
    const weapons = new Set(Weapons.all().map((w) => w.icon.motif));
    for (const [id] of PLAN) {
      const d = Cards.get(id);
      expect(weapons.has(d.icon.motif), id).toBe(false);
      const same = Cards.all().filter((c) => c.id !== id && pic(c.icon.motif, c.icon.variant) === pic(d.icon.motif, d.icon.variant));
      expect(same.map((c) => c.id), id).toEqual([]);
    }
  });
  it('본보기 패가 빠지고 열쇠가 C1 · C3 의 패로 옮겨졌다', () => {
    for (const id of ['bulssi', 'sutbul', 'bokjumeoni']) expect(Cards.find(id)).toBeUndefined();
    expect(Skills.get('jwibulnori').awaken?.requires).toBe('deulbul');
    // 새총의 열쇠는 설계서(arsenal.md) 대로 장구다. 봉화는 한때 임시 열쇠였다
    expect(Weapons.get('saechong').awaken?.requires).toBe('janggu');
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

  it('화약 주머니: 불타던 닭이 쓰러지면 0.12초 뒤 둘레 90 에 최대 체력의 25%. 불타는 닭끼리 이어 터진다', () => {
    const { world, player } = fireWorld();
    giveCard(player, 'hwayak');
    const w = playerCtx(player);
    const a = dummy(world, 200, 0, 1); // 최대 체력 100 → 25
    const b = dummy(world, 260, 0, 0.2); // 체력 20: 터지면 쓰러지고 또 터진다 → 20 × 0.25 × 0.6 = 3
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
    expect(coldHp - cold.hp).toBeCloseTo(25, 6);
    expect(b.dead).toBe(true);
    expect(c.hp).toBe(c.maxHp);
    // b 가 터지며 c 를 친다. b 는 주머니에 쓰러졌으니 한 고리 바깥이다: 20 × 0.25 × 0.6
    runTicks(world, ticks(0.12) + 1);
    expect(countFx(world, 'explode')).toBe(boom0 + 2);
    expect(c.maxHp - c.hp).toBeCloseTo(3, 6);
    // 불타지 않던 닭이 쓰러지면 터지지 않는다
    w.hit(cold, { damage: 1e6, raw: true });
    runTicks(world, ticks(0.5));
    expect(countFx(world, 'explode')).toBe(boom0 + 2);

    // 2장: 35%, 둘레 110
    giveCard(player, 'hwayak');
    const d = dummy(world, -200, 0, 1);
    const e = dummy(world, -300, 0); // d 에서 100
    w.applyStatus(d, { id: 'burn', power: 1, duration: 30 });
    w.hit(d, { damage: 1e6, raw: true });
    runTicks(world, ticks(0.12) + 2);
    expect(e.maxHp - e.hp).toBeCloseTo(35, 6);
  });

  it('화약 주머니: 한 닭은 0.6초에 한 번만 맞고, 주머니에 쓰러진 닭의 주머니는 세 고리 바깥까지만 터진다', () => {
    const { world, player } = fireWorld();
    giveCard(player, 'hwayak');
    const w = playerCtx(player);
    // 겹침: 붙어 선 둘이 한꺼번에 쓰러져도 옆의 닭은 한 번(25)만 맞는다
    const a1 = dummy(world, 200, -200, 1);
    const a2 = dummy(world, 200, -160, 1);
    const t = dummy(world, 250, -180);
    for (const e of [a1, a2]) w.applyStatus(e, { id: 'burn', power: 1e-9, duration: 30 });
    w.hit(a1, { damage: 1e6, raw: true });
    w.hit(a2, { damage: 1e6, raw: true });
    runTicks(world, ticks(0.12) + 2);
    expect(t.maxHp - t.hp).toBeCloseTo(25, 6);
    // 잠금이 풀리면 다시 맞는다
    runTicks(world, ticks(0.6));
    const a3 = dummy(world, 200, -200, 1);
    w.applyStatus(a3, { id: 'burn', power: 1e-9, duration: 30 });
    w.hit(a3, { damage: 1e6, raw: true });
    runTicks(world, ticks(0.12) + 2);
    expect(t.maxHp - t.hp).toBeCloseTo(50, 6);

    // 고리: 한 줄로 선 닭(간격 60, 둘 건너는 120 이라 닿지 않는다). 체력은 앞 닭의 폭발에 겨우 쓰러질 만큼
    const line: Enemy[] = [];
    let hp = 1;
    for (let k = 0; k < 6; k++) {
      line.push(dummy(world, -400 + k * 60, 200, hp));
      hp *= 0.2 * 0.6 ** k;
    }
    for (const e of line) w.applyStatus(e, { id: 'burn', power: 1e-9, duration: 30 });
    const boom0 = countFx(world, 'explode');
    w.hit(line[0], { damage: 1e6, raw: true });
    runTicks(world, ticks(1.5));
    // 고리 0 · 1 · 2 · 3 의 넷만 터지고, 고리 3 에 쓰러진 다섯째는 터지지 않는다
    expect(line.slice(0, 5).every((e) => e.dead)).toBe(true);
    expect(countFx(world, 'explode') - boom0).toBe(4);
    expect(line[5].dead).toBe(false);
    expect(line[5].hp).toBeGreaterThan(line[5].maxHp * 0.99);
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

// ── 진짜 싸움: 게임의 족제비 · 새총 · 닭으로 ─────────────────────────────────
// 위의 시험은 수를 재려고 시험용 연장으로 직접 친다. 여기서는 새총이 실제로 쏜 조약돌, 실제 화상 틱, 실제 무리와 울음으로
// 패가 제 일을 하는지 본다. 패가 아무 일도 안 하면 떨어지도록, 패 없는 판(control)을 같은 씨앗으로 함께 돌린다.

/** 족제비 · 새총. 쥐불놀이 깡통은 둘레 62 를 돌며 따로 불을 붙이므로, 쓰는 시험에서만 둔다 */
function realWorld(keepSkill = false): { world: World; player: Player; log: TestLog } {
  const r = makeTestWorld({ seed: 11 });
  if (!keepSkill) removeSkill(r.player, 'jwibulnori');
  runTicks(r.world, 30);
  return r;
}

/** 과녁 쪽으로 겨누고 쏜다 (틱마다 겨눔을 고친다) */
function shootAt(world: World, player: Player, target: Enemy, seconds: number, until?: () => boolean): number {
  return runTicks(world, ticks(seconds), () => [input({ fire: true, aim: Math.atan2(target.y - player.y, target.x - player.x) })], until);
}

function still(world: World, id: string, x: number, y: number, hpMul = 1): Enemy {
  const e = spawnTestEnemy(world, id, x, y, { hpMul });
  holdStill(e);
  return e;
}

const killedBy = (log: TestLog, e: Enemy): string | undefined => {
  const k = log.kills.find((ev) => ev.enemyId === e.id);
  return k === undefined ? undefined : `${k.source.kind}:${k.source.id}`;
};
const firstHurt = (world: World): number => world.fx.find((f) => f.kind === 'hurt')?.n ?? 0;

describe('C1 불 패: 진짜 싸움', () => {
  it('불똥: 새총 조약돌이 암탉에 불을 붙인다. 센 조약돌(5단계)일수록 불이 굵다', () => {
    const hen = (cards: number, weaponLv = 1): { e: Enemy; pebble: number } => {
      const { world, player } = realWorld();
      for (let i = 1; i < weaponLv; i++) upgradeWeapon(player);
      for (let i = 0; i < cards; i++) giveCard(player, 'bulttong');
      const e = still(world, 'amtak', player.x + 260, player.y, 50);
      shootAt(world, player, e, 4, () => burnOf(e).t > 0);
      // 조약돌 한 알이 실제로 들어간 피해 (화상 틱은 1 아래라 빼고 센다)
      const pebble = Math.max(0, ...world.fx.filter((f) => f.kind === 'hit' && f.id === e.id && (f.n ?? 0) > 1).map((f) => f.n ?? 0));
      return { e, pebble };
    };
    expect(burnOf(hen(0).e).t).toBe(0);
    const one = hen(5);
    expect(burnOf(one.e).t).toBeGreaterThan(2.5);
    expect(one.e.statuses.burn!.by).toBe(0);
    // 세기 = 맞힌 피해의 절반, lv(4) ~ lv(14)
    expect(burnOf(one.e).power).toBeCloseTo(Math.min(14, Math.max(4, one.pebble * 0.5)), 6);
    const five = hen(5, 5);
    expect(five.pebble).toBeGreaterThan(one.pebble);
    expect(burnOf(five.e).power).toBeCloseTo(Math.min(14, Math.max(4, five.pebble * 0.5)), 6);
    expect(burnOf(five.e).power).toBeGreaterThan(4);
  });

  it('들불: 한 마리만 쏘아도 병아리 줄을 따라 화상으로 번져 쓰러진다', () => {
    const run = (deulbul: boolean): { head: Enemy; line: Enemy[]; log: TestLog } => {
      const { world, player, log } = realWorld();
      if (deulbul) giveCard(player, 'deulbul');
      const x = player.x + 260;
      const head = still(world, 'byeongari', x, player.y);
      // 조약돌이 지나는 줄(y = 0) 밖에 60 간격으로 세운다. 들불이 없으면 아무도 건드리지 않는다
      const line = [1, 2, 3, 4, 5].map((i) => still(world, 'byeongari', x, player.y - 60 * i));
      playerCtx(player).applyStatus(head, { id: 'burn', power: 1, duration: 30 });
      shootAt(world, player, head, 3, () => head.dead);
      runTicks(world, ticks(20), undefined, () => line.every((e) => e.dead));
      return { head, line, log };
    };
    const cold = run(false);
    expect(cold.head.dead).toBe(true);
    for (const e of cold.line) expect(e.hp).toBe(e.maxHp);
    const hot = run(true);
    expect(killedBy(hot.log, hot.head)).toBe('weapon:saechong');
    for (const e of hot.line) expect(killedBy(hot.log, e)).toBe('status:burn');
  });

  it('화약 주머니: 불타는 떼 한가운데의 호위를 쏘아 잡으면 암탉이 줄줄이 터지고, 그 바깥 고리는 약해 병아리는 다치기만 한다', () => {
    const { world, player, log } = realWorld();
    giveCard(player, 'hwayak');
    const cx = player.x + 300;
    const cy = player.y;
    const w = playerCtx(player);
    const boss = still(world, 'howi', cx, cy); // 체력 138 → 터지면 34.5
    const hens = [
      [0, 70],
      [0, -70],
      [50, 50],
      [50, -50],
    ].map(([dx, dy]) => still(world, 'amtak', cx + dx, cy + dy)); // 체력 34.5 → 한 고리 바깥이라 34.5 × 0.25 × 0.6 ≈ 5.2
    const chicks = [140, -140].map((dy) => still(world, 'byeongari', cx, cy + dy)); // 호위에서 140: 암탉이 터져야 닿는다
    const cold = still(world, 'byeongari', cx, cy + 200); // 불타지 않는 닭: 어느 폭발에도 닿지 않는다
    for (const e of [boss, ...hens, ...chicks]) w.applyStatus(e, { id: 'burn', power: 0.2, duration: 60 });
    const boom0 = countFx(world, 'explode');
    shootAt(world, player, boss, 9, () => boss.dead);
    expect(boss.dead).toBe(true);
    runTicks(world, ticks(1));
    expect(killedBy(log, boss)).toBe('weapon:saechong');
    for (const e of hens) expect(killedBy(log, e)).toBe('card:hwayak');
    // 암탉이 여럿 터져도 병아리는 0.6초에 한 번만 맞는다
    for (const e of chicks) {
      expect(e.dead).toBe(false);
      expect(e.hp).toBeLessThan(e.maxHp - 4);
    }
    expect(countFx(world, 'explode') - boom0).toBe(5);
    expect(cold.hp).toBe(cold.maxHp);
  });

  it('봉화: 새총으로 대장닭(호위)을 잡으면 남은 병아리 무리 전체가 대장 최대 체력의 8% 로 불탄다', () => {
    const { world, player } = realWorld();
    giveCard(player, 'bonghwa');
    const flock = [...spawnTestFlock(world, [{ enemy: 'howi', count: 1 }, { enemy: 'byeongari', count: 5 }], player.x + 320, player.y + 120)];
    for (const e of flock) holdStill(e);
    const lead = flock[0];
    expect(lead.leader).toBe(true);
    for (const e of flock.slice(1)) expect(burnOf(e).t).toBe(0);
    shootAt(world, player, lead, 10, () => lead.dead);
    expect(lead.dead).toBe(true);
    const rest = flock.slice(1).filter((e) => !e.dead);
    expect(rest.length).toBeGreaterThanOrEqual(3);
    const power = lead.maxHp * 0.08;
    expect(power).toBeGreaterThan(4);
    for (const e of rest) {
      expect(burnOf(e).t).toBeGreaterThan(2.5);
      expect(burnOf(e).power).toBeCloseTo(power, 6);
    }
  });

  it('혼불: 울기 시작한 우는닭을 새총으로 끊으면 그 자리에서 푸른 고리가 퍼져 둘레 닭을 태운다', () => {
    const run = (honbul: boolean): { crier: Enemy; near: Enemy; world: World; log: TestLog } => {
      const { world, player, log } = realWorld();
      sim(player).iframes = 1e9;
      if (honbul) giveCard(player, 'honbul');
      const crier = spawnTestEnemy(world, 'ureumdak', player.x + 380, player.y);
      (crier as SimEnemy).baseSpeed = 0; // 걷지만 않게 한다. 울음은 그대로 운다
      const near = still(world, 'amtak', player.x + 380, player.y + 150, 20);
      runTicks(world, ticks(8), undefined, () => crier.crow > 0.15);
      expect(crier.crow).toBeGreaterThan(0.15);
      shootAt(world, player, crier, 4, () => crier.dead);
      runTicks(world, 2);
      return { crier, near, world, log };
    };
    const cold = run(false);
    expect(cold.crier.dead).toBe(true);
    expect(cold.log.counters.crowCuts).toBe(1);
    expect(cold.near.hp).toBe(cold.near.maxHp);
    const hot = run(true);
    expect(hot.near.maxHp - hot.near.hp).toBeGreaterThanOrEqual(30 - 1e-6);
    expect(burnOf(hot.near).power).toBeCloseTo(6, 6);
    expect(hot.world.fx.some((f) => f.kind === 'ring' && f.c === P.wisp && Math.abs(f.x - hot.crier.x) < 1)).toBe(true);
  });

  it('섶 지고 불로: 달려든 암탉에 맞으면 15% 더 아프고, 그 자리가 터져 암탉이 불 피해로 쓰러진다', () => {
    const run = (cards: number): { world: World; hen: Enemy; log: TestLog } => {
      const { world, player, log } = realWorld();
      for (let i = 0; i < cards; i++) giveCard(player, 'seopjigo');
      const hen = spawnTestEnemy(world, 'amtak', player.x + 200, player.y);
      runTicks(world, ticks(6), undefined, () => world.fx.some((f) => f.kind === 'hurt'));
      runTicks(world, 2);
      return { world, hen, log };
    };
    const cold = run(0);
    const base = firstHurt(cold.world);
    expect(base).toBeGreaterThan(0);
    expect(cold.hen.dead).toBe(false);
    expect(countFx(cold.world, 'explode')).toBe(0);
    const hot = run(1);
    expect(firstHurt(hot.world)).toBeCloseTo(base * 1.15, 6);
    expect(countFx(hot.world, 'explode')).toBe(1);
    // 암탉 체력 34.5 < 불 피해 45
    expect(killedBy(hot.log, hot.hen)).toBe('card:seopjigo');
  });

  it('매운 연기: 불타는 암탉이 달려들면 5장에 30% 덜 아프다. 불타지 않는 암탉은 그대로다', () => {
    const run = (cards: number, burning: boolean): number => {
      const { world, player } = realWorld();
      for (let i = 0; i < cards; i++) giveCard(player, 'maeunyeongi');
      const hen = spawnTestEnemy(world, 'amtak', player.x + 200, player.y, { hpMul: 20 });
      if (burning) playerCtx(player).applyStatus(hen, { id: 'burn', power: 0.1, duration: 60 });
      runTicks(world, ticks(6), undefined, () => world.fx.some((f) => f.kind === 'hurt'));
      return firstHurt(world);
    };
    const base = run(0, true);
    expect(base).toBeGreaterThan(0);
    expect(run(5, true)).toBeCloseTo(base * 0.7, 6);
    expect(run(5, false)).toBeCloseTo(run(0, false), 6);
  });

  it('부지깽이: 불타는 암탉을 새총으로 쏘면 치명타가 잦아진다 (5장 +35%p)', () => {
    const rate = (cards: number): number => {
      const { world, player } = realWorld();
      for (let i = 0; i < cards; i++) giveCard(player, 'bujikkaengi');
      player.stats.setMods('test', [{ stat: 'fireRate', mult: 4 }]);
      const hen = still(world, 'amtak', player.x + 200, player.y, 500);
      playerCtx(player).applyStatus(hen, { id: 'burn', power: 0.1, duration: 60 });
      world.fx.length = 0;
      shootAt(world, player, hen, 8);
      // 조약돌이 들어간 수 (화상 틱의 'hit' 은 1 아래라 뺀다)
      const struck = world.fx.filter((f) => (f.kind === 'hit' || f.kind === 'crit') && f.id === hen.id && (f.n ?? 0) > 1);
      expect(struck.length).toBeGreaterThan(30);
      return struck.filter((f) => f.kind === 'crit').length / struck.length;
    };
    const cold = rate(0);
    const hot = rate(5);
    expect(cold).toBeLessThan(0.12);
    expect(hot).toBeGreaterThan(0.3);
    expect(hot).toBeLessThan(0.52);
  });

  it('밤참: 화상 틱으로 쓰러진 병아리 12마리에 체력 +2. 11마리면 그대로다', () => {
    const run = (n: number): number => {
      const { world, player } = realWorld();
      giveCard(player, 'bamcham');
      const p = sim(player);
      p.hp = 50;
      const w = playerCtx(player);
      for (let i = 0; i < n; i++) {
        const e = still(world, 'byeongari', player.x + 300 + (i % 4) * 40, player.y - 120 + Math.floor(i / 4) * 40);
        w.applyStatus(e, { id: 'burn', power: 20, duration: 3 });
      }
      runTicks(world, ticks(3));
      expect(world.enemies.filter((e) => !e.dead).length).toBe(0);
      return p.hp;
    };
    expect(run(11)).toBe(50);
    expect(run(12)).toBeCloseTo(52, 6);
  });

  it('불씨 단지 · 불똥 · 달군 인두: 새총이 붙인 불이 꺼지지 않고 2배로 굵어지며, 인두는 굵어진 불로 문다', () => {
    const run = (dan: boolean): { hen: Enemy; world: World; power0: number } => {
      const { world, player } = realWorld();
      for (let i = 0; i < 5; i++) giveCard(player, 'bulttong');
      giveCard(player, 'dalgunindu');
      if (dan) giveCard(player, 'bulssidanji');
      const hen = still(world, 'amtak', player.x + 260, player.y, 200);
      shootAt(world, player, hen, 4, () => burnOf(hen).t > 0);
      const power0 = burnOf(hen).power;
      // 손을 떼고 기다린다: 불똥이 다시 붙일 일이 없다
      runTicks(world, ticks(10));
      return { hen, world, power0 };
    };
    const cold = run(false);
    expect(cold.power0).toBeCloseTo(4, 6);
    expect(burnOf(cold.hen).t).toBe(0);
    const hot = run(true);
    expect(burnOf(hot.hen).t).toBeGreaterThan(1);
    expect(burnOf(hot.hen).power).toBeCloseTo(8, 6);
    // 다시 쏘면 인두가 굵어진 불(8)의 35% 로 문다
    const { world, hen } = hot;
    const player = world.players[0];
    world.fx.length = 0;
    shootAt(world, player, hen, 1);
    expect(world.fx.some((f) => f.kind === 'hit' && f.id === hen.id && Math.abs((f.n ?? 0) - 8 * 0.35) < 1e-6)).toBe(true);
    expect(world.fx.filter((f) => f.kind === 'ember' && f.c === P.wisp).length).toBeGreaterThanOrEqual(2);
  });

  it('관솔 · 쥐불놀이(본보기 재주): 깡통의 불 피해 5 가 5장에 7.5 가 된다', () => {
    const top = (cards: number): number => {
      const { world, player } = realWorld(true);
      for (let i = 0; i < cards; i++) giveCard(player, 'gwansol');
      const hen = still(world, 'amtak', player.x + 62, player.y, 100);
      world.fx.length = 0;
      runTicks(world, ticks(8));
      return Math.max(0, ...world.fx.filter((f) => f.kind === 'hit' && f.id === hen.id).map((f) => f.n ?? 0));
    };
    expect(top(0)).toBeCloseTo(5, 6);
    expect(top(2)).toBeCloseTo(6, 6);
    // 불 3장부터 족보 흔들기(화상 걸린 닭에게 피해 +12%)가 선다. 깡통이 붙인 불에 탄 암탉을 치는 타격이라 그 몫이 곱해진다
    expect(top(5)).toBeCloseTo(7.5 * 1.12, 6);
  });

  it('들불 · 화약 주머니 · 쥐불놀이: 들불이 쥐불놀이를 각성시키고, 몰려드는 병아리 떼에서 불이 옮고 터진다', () => {
    const { world, player, log } = realWorld(true);
    for (let i = 0; i < 4; i++) upgradeSkill(player, 'jwibulnori');
    expect(awakenSkill(player, 'jwibulnori')).toBe(false);
    giveCard(player, 'deulbul');
    giveCard(player, 'hwayak');
    expect(awakenSkill(player, 'jwibulnori')).toBe(true);
    sim(player).iframes = 1e9;
    world.fx.length = 0;
    // 무리의 members 는 다 쓰러지면 비워지니 베껴 둔다
    const pack = [...spawnTestFlock(world, [{ enemy: 'amtak', count: 1 }, { enemy: 'byeongari', count: 14 }], player.x + 260, player.y)];
    runTicks(world, ticks(12), undefined, () => pack.every((e) => e.dead));
    expect(pack.filter((e) => e.dead).length).toBeGreaterThanOrEqual(10);
    // 들불의 불똥(옮겨붙는 쪽으로 튄다)과 화약 주머니가 낸 처치
    expect(world.fx.some((f) => f.kind === 'spark' && f.c === P.wisp && f.a !== undefined)).toBe(true);
    expect(log.kills.some((k) => k.source.kind === 'card' && k.source.id === 'hwayak')).toBe(true);
    expect(log.kills.some((k) => k.statuses.includes('burn'))).toBe(true);
  });
});

