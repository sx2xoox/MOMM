/**
 * C3 벼락 패 12장 (docs/plan/cards.md §7). 패마다 작은 싸움을 세워 설계서가 적은 동작이 실제로 나는지 본다.
 * 게임 콘텐츠의 닭 · 밤손님은 다른 묶음이 고쳐 쓰는 중이라, 수가 단순한 시험용 밤손님 · 연장 · 닭을 여기서 따로 세운다(id 는 'c3t.').
 * 시험 밤손님은 치명타 확률이 0 이다. 치명타가 필요한 시험은 보정 'test' 로 1 을 더한다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import type { ChickenLook } from '@/render/look';
import { P } from '@/render/palette';
import { Cards, defineCharacter, defineEnemy, defineWeapon } from '@/sim/registry';
import type { SimPlayer } from '@/sim/internal';
import { countFx, enemyCtx, giveCard, holdStill, makeTestWorld, playerCtx, runTicks, spawnTestEnemy, spawnTestFlock } from '@/sim/testkit';
import type { Enemy, Player, PlayerCtx } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';

// ── 시험용 밤손님 · 연장 · 닭 ─────────────────────────────────────────────
const T = (ko: string): { ko: string } => ({ ko });
const LOOK: ChickenLook = { body: 'hen', size: 28, palette: { body: '#c8b79a' } };
const ICON = { motif: 'question' };

defineWeapon({
  id: 'c3t.poke',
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
  id: 'c3t.char',
  name: T('시험 손님'),
  epithet: T('시험용'),
  blurb: [T('시험한다.')],
  rig: 'jokjebi',
  base: { maxHp: 1000, moveSpeed: 200, critChance: 0 },
  weapon: 'c3t.poke',
  passive: { name: T('없음'), desc: T('없다.') },
  active: { name: T('없음'), desc: T('없다.'), cooldown: 99, icon: ICON, cast() {} },
  dash: { dist: 120, time: 0.2, iframes: 0.3, cooldown: 1, charges: 2 },
});

const BASE = { blurb: T('시험용 닭이다.'), look: LOOK, radius: 12, xp: 1, speed: 0, touch: 0, move: { kind: 'static' as const } };
defineEnemy({ ...BASE, id: 'c3t.dummy', name: T('허수'), tier: 'grunt', hp: 100 });
// 오래 우는 닭: 8초를 모은다(같은 닭에게 6초 뒤 한 번 더 떨어지는지 볼 수 있게)
defineEnemy({
  ...BASE,
  id: 'c3t.crier',
  name: T('우는 닭'),
  tier: 'grunt',
  hp: 80,
  attacks: [{ kind: 'crow', cooldown: 30, windup: 0.4, charge: 8, radius: 200, damage: 20, buff: 0.5 }],
});

function shockWorld(): { world: World; player: Player } {
  const { world, player } = makeTestWorld({ charId: 'c3t.char' });
  // 길목 첫 지연이 지나게 조금 돌린다
  runTicks(world, 30);
  return { world, player };
}

function dummy(world: World, x: number, y: number, hpMul = 1000): Enemy {
  const e = spawnTestEnemy(world, 'c3t.dummy', x, y, { hpMul });
  holdStill(e);
  return e;
}

const ticks = (s: number): number => Math.round(s / DT);
const sim = (p: Player): SimPlayer => p as SimPlayer;
/** 치명타를 늘 낸다(true) · 다시 끈다(false) */
const crits = (p: Player, on: boolean): void => p.stats.setMods('test', on ? [{ stat: 'critChance', add: 1 }] : []);
/** 쥔 패 하나의 손잡이(출처가 그 패다) */
const cardCtx = (p: Player, id: string): PlayerCtx => {
  const s = sim(p).build.sources.find((x) => x.kind === 'card' && x.id === id);
  if (s === undefined) throw new Error(`패 ${id} 를 쥐지 않았다`);
  return s.ctx;
};
const stunT = (e: Enemy): number => Math.max(0, e.statuses.stun?.t ?? 0);
const shockOf = (e: Enemy): { t: number; power: number; stacks: number } => {
  const s = e.statuses.shock;
  return s !== undefined && s.t > 0 ? { t: s.t, power: s.power, stacks: s.stacks } : { t: 0, power: 0, stacks: 0 };
};
const sfx = (world: World, name: string): number => world.fx.filter((f) => f.kind === 'sfx' && f.str === name).length;
const violet = (world: World, kind: string): number => world.fx.filter((f) => f.kind === kind && f.c === P.violet).length;

describe('C3 벼락 패: 정의', () => {
  const PLAN: Array<[string, string, string?]> = [
    ['mareunbeongae', 'pi'],
    ['notjeotgarak', 'pi'],
    ['beongaetbulkong', 'pi'],
    ['meokgureum', 'pi'],
    ['jwinandari', 'pi', 'ach.jeongye'],
    ['janggu', 'tti'],
    ['monandol', 'tti', 'ach.jeongmatneun'],
    ['nalbyeorak', 'tti'],
    ['byeorangnom', 'tti'],
    ['byeokjomok', 'kkut'],
    ['hwimori', 'kkut', 'ach.seoreungogae'],
    ['bigwang', 'gwang', 'ach.bamjigi'],
  ];
  it('12장이 벼락 기운으로 설계서의 급 · 잠금 그대로 등록되어 있다', () => {
    for (const [id, rank, unlock] of PLAN) {
      const d = Cards.get(id);
      expect(d.suit, id).toBe('shock');
      expect(d.rank, id).toBe(rank);
      expect(d.unlock, id).toBe(unlock);
      expect(d.icon.tint, id).toBe(P.violet);
      expect(d.maxStacks, id).toBeUndefined();
    }
    expect(Cards.all().filter((c) => c.suit === 'shock').length).toBe(12);
  });
});

describe('C3 벼락 패: 스탯', () => {
  it('놋젓가락: 장마다 치명타 확률 +5%', () => {
    const { player } = shockWorld();
    giveCard(player, 'notjeotgarak');
    expect(player.stats.get('critChance')).toBeCloseTo(0.05, 9);
    for (let i = 0; i < 4; i++) giveCard(player, 'notjeotgarak');
    expect(player.stats.get('critChance')).toBeCloseTo(0.25, 9);
  });

  it('번갯불 콩: 장마다 쏘는 속도 +6%', () => {
    const { player } = shockWorld();
    giveCard(player, 'beongaetbulkong');
    expect(player.stats.get('fireRate')).toBeCloseTo(1.06, 9);
    for (let i = 0; i < 4; i++) giveCard(player, 'beongaetbulkong');
    expect(player.stats.get('fireRate')).toBeCloseTo(1.3, 9);
  });

  it('먹구름: 장마다 벼락 피해 +10%. 감전이 넘기는 피해는 이 스탯을 다시 타지 않는다', () => {
    const { world, player } = shockWorld();
    const e = dummy(world, 200, 0);
    const w = playerCtx(player);
    const dealt = (spec: { damage: number; element?: 'shock' | 'phys' }): number => {
      const h = e.hp;
      w.hit(e, spec);
      return h - e.hp;
    };
    expect(dealt({ damage: 10, element: 'shock' })).toBeCloseTo(10, 6);
    giveCard(player, 'meokgureum');
    expect(dealt({ damage: 10, element: 'shock' })).toBeCloseTo(11, 6);
    giveCard(player, 'meokgureum');
    expect(dealt({ damage: 10, element: 'shock' })).toBeCloseTo(12, 6);
    expect(dealt({ damage: 10, element: 'phys' })).toBeCloseTo(10, 6);
    // 감전 연쇄: 맞은 피해(12)의 30% 그대로, 1.2 를 다시 곱하지 않는다
    const n = dummy(world, 300, 0);
    w.applyStatus(e, { id: 'shock', power: 0.3, stacks: 2, duration: 4 });
    const hn = n.hp;
    w.hit(e, { damage: 10, element: 'shock' });
    expect(hn - n.hp).toBeCloseTo(12 * 0.3, 6);
  });
});

describe('C3 벼락 패: 동작', () => {
  it('마른번개: 치명타 맞은 닭이 감전된다(세기 0.3, 4초, 2번 · 장마다 +1번). 감전된 닭이 맞으면 옆 닭이 30% 맞는다', () => {
    const { world, player } = shockWorld();
    giveCard(player, 'mareunbeongae');
    const a = dummy(world, 200, 0);
    const b = dummy(world, 300, 0); // a 에서 100: 감전이 닿는 140 안
    const w = playerCtx(player);
    w.hit(a, { damage: 10 });
    expect(shockOf(a).t).toBe(0); // 치명타가 아니면 아무 일도 없다
    crits(player, true);
    w.hit(a, { damage: 10 });
    crits(player, false);
    expect(shockOf(a).t).toBeCloseTo(4, 1);
    expect(shockOf(a).power).toBeCloseTo(0.3, 9);
    expect(shockOf(a).stacks).toBe(2);
    // 번진다: 두 번 넘기고 끝난다
    const got: number[] = [];
    for (let i = 0; i < 3; i++) {
      const hb = b.hp;
      w.hit(a, { damage: 100 });
      got.push(hb - b.hp);
    }
    expect(got[0]).toBeCloseTo(30, 6);
    expect(got[1]).toBeCloseTo(30, 6);
    expect(got[2]).toBe(0);
    // 패가 낸 피해에도 번진다
    const hb = b.hp;
    crits(player, true);
    w.hit(a, { damage: 10 }); // 다시 감전
    crits(player, false);
    cardCtx(player, 'mareunbeongae').hit(a, { damage: 50, raw: true });
    expect(hb - b.hp).toBeCloseTo(15, 6);
    // 5장: 6번
    for (let i = 0; i < 4; i++) giveCard(player, 'mareunbeongae');
    const c = dummy(world, -200, 0);
    crits(player, true);
    w.hit(c, { damage: 10 });
    expect(shockOf(c).stacks).toBe(6);
  });

  it('쥐 난 다리: 감전된 닭을 맞히면 4%(장마다 +4%)로 0.4초 기절. 같은 닭은 1.5초에 한 번', () => {
    const rate = (cards: number): number => {
      const { world, player } = shockWorld();
      for (let i = 0; i < cards; i++) giveCard(player, 'jwinandari');
      const e = dummy(world, 200, 0);
      const w = playerCtx(player);
      // 감전되지 않은 닭은 쥐가 나지 않는다
      for (let i = 0; i < 300; i++) w.hit(e, { damage: 1 });
      expect(stunT(e)).toBe(0);
      let tries = 0;
      let stuns = 0;
      while (stuns < 200 && tries < 20000) {
        w.applyStatus(e, { id: 'shock', power: 0.3, stacks: 50, duration: 30 });
        w.hit(e, { damage: 1 });
        tries++;
        if (stunT(e) > 0) {
          expect(stunT(e)).toBeCloseTo(0.4, 6);
          stuns++;
          // 기절이 풀리고 그 닭의 재사용(1.5초)이 지나게 기다린다
          runTicks(world, ticks(1.55));
        }
      }
      return stuns / tries;
    };
    const one = rate(1);
    expect(one).toBeGreaterThan(0.03);
    expect(one).toBeLessThan(0.05);
    const five = rate(5);
    expect(five).toBeGreaterThan(0.16);
    expect(five).toBeLessThan(0.24);

    // 재사용: 기절한 닭은 1.5초 안에 다시 쥐가 나지 않는다
    const { world, player } = shockWorld();
    for (let i = 0; i < 5; i++) giveCard(player, 'jwinandari');
    const e = dummy(world, 200, 0);
    const w = playerCtx(player);
    const hammer = (n: number): boolean => {
      for (let i = 0; i < n; i++) {
        w.applyStatus(e, { id: 'shock', power: 0.3, stacks: 50, duration: 30 });
        w.hit(e, { damage: 1 });
        if (stunT(e) > 0) return true;
      }
      return false;
    };
    expect(hammer(200)).toBe(true);
    runTicks(world, ticks(0.5)); // 기절(0.4초)은 풀렸고 재사용은 남았다
    expect(stunT(e)).toBe(0);
    expect(hammer(200)).toBe(false);
    runTicks(world, ticks(1.1));
    expect(hammer(200)).toBe(true);
  });

  it('장구: 연장의 네 번째 타격마다 피해 +50%(장마다 +50%)와 감전. 패의 타격 · 상태이상만 거는 손짓은 세지 않는다', () => {
    const { world, player } = shockWorld();
    giveCard(player, 'janggu');
    const e = dummy(world, 200, 0);
    const w = playerCtx(player);
    const dealt = (ctx: PlayerCtx): number => {
      const h = e.hp;
      ctx.hit(e, { damage: 10 });
      return h - e.hp;
    };
    const spark0 = violet(world, 'spark');
    const deong0 = sfx(world, 'jg_kung');
    expect([dealt(w), dealt(w), dealt(w)]).toEqual([10, 10, 10]);
    expect(shockOf(e).t).toBe(0);
    expect(dealt(w)).toBeCloseTo(15, 6);
    // 맞은 닭이 감전된다(세기 0.4, 4초. 그 타격으로 벌써 한 번 번졌다)
    expect(shockOf(e).power).toBeCloseTo(0.4, 9);
    expect(shockOf(e).t).toBeCloseTo(4, 1);
    expect(shockOf(e).stacks).toBeGreaterThanOrEqual(2);
    expect(violet(world, 'spark')).toBe(spark0 + 1);
    expect(sfx(world, 'jg_kung')).toBe(deong0 + 1);
    expect(sfx(world, 'jg_deok')).toBeGreaterThan(0);
    // 패가 낸 타격과 상태이상만 거는 손짓은 박자에 들지 않는다
    const own = cardCtx(player, 'janggu');
    for (let i = 0; i < 8; i++) expect(dealt(own)).toBeCloseTo(10, 6);
    for (let i = 0; i < 8; i++) w.applyStatus(e, { id: 'slow', power: 0.1, duration: 1 });
    expect([dealt(w), dealt(w), dealt(w)]).toEqual([10, 10, 10]);
    expect(dealt(w)).toBeCloseTo(15, 6);
    // 3장: +150%
    giveCard(player, 'janggu');
    giveCard(player, 'janggu');
    expect([dealt(w), dealt(w), dealt(w)]).toEqual([10, 10, 10]);
    expect(dealt(w)).toBeCloseTo(25, 6);
  });

  it('장구: 연장이 실제로 쏘아 맞힐 때도 넷째 타격마다 실린다', () => {
    const { world, player } = shockWorld();
    giveCard(player, 'janggu');
    const e = dummy(world, 200, 0);
    const hits: number[] = [];
    let last = e.hp;
    runTicks(world, ticks(3), { fire: true, aim: 0 }, () => {
      if (e.hp < last) {
        hits.push(Math.round((last - e.hp) * 100) / 100);
        last = e.hp;
      }
      return hits.length >= 8;
    });
    expect(hits).toEqual([10, 10, 10, 15, 10, 10, 10, 15]);
  });

  it('모난 돌: 새로 선 대장닭이 최대 체력의 25%(장마다 +10%) 벼락과 기절 1초를 맞는다. 처음부터 대장인 닭은 맞지 않는다', () => {
    const strike = (cards: number): { lead: Enemy; heir: Enemy; beams: number; world: World } => {
      const { world, player } = shockWorld();
      for (let i = 0; i < cards; i++) giveCard(player, 'monandol');
      const flock = spawnTestFlock(world, [{ enemy: 'c3t.dummy', count: 1 }, { enemy: 'c3t.dummy', count: 3 }], 300, 0);
      for (const m of flock) holdStill(m);
      const [lead, heir] = flock as [Enemy, Enemy];
      expect(lead.leader).toBe(true);
      runTicks(world, ticks(1));
      expect(lead.hp).toBe(lead.maxHp); // 처음부터 대장(promotions 0)은 맞지 않는다
      const beams = violet(world, 'beam');
      playerCtx(player).hit(lead, { damage: 1e9, raw: true });
      runTicks(world, ticks(3), undefined, () => heir.leader && heir.hp < heir.maxHp);
      return { lead, heir, beams, world };
    };
    const one = strike(1);
    expect(one.lead.dead).toBe(true);
    expect(one.heir.leader).toBe(true);
    expect(one.heir.promotions).toBe(1);
    expect((one.heir.maxHp - one.heir.hp) / one.heir.maxHp).toBeCloseTo(0.25, 6);
    expect(stunT(one.heir)).toBeGreaterThan(0.75);
    expect(violet(one.world, 'beam')).toBe(one.beams + 1);
    // 같은 자리 물려받기는 한 번만 맞는다
    const hp = one.heir.hp;
    runTicks(one.world, ticks(2));
    expect(one.heir.hp).toBe(hp);
    const three = strike(3);
    expect((three.heir.maxHp - three.heir.hp) / three.heir.maxHp).toBeCloseTo(0.45, 6);
  });

  it('모난 돌: 패를 쥐기 전에 이미 물려받아 서 있던 대장닭은 새로 선 닭이 아니다', () => {
    const { world, player } = shockWorld();
    const flock = spawnTestFlock(world, [{ enemy: 'c3t.dummy', count: 1 }, { enemy: 'c3t.dummy', count: 3 }], 300, 0);
    for (const m of flock) holdStill(m);
    const [lead, heir, third] = flock as [Enemy, Enemy, Enemy];
    playerCtx(player).hit(lead, { damage: 1e9, raw: true });
    runTicks(world, ticks(3), undefined, () => heir.leader);
    expect(heir.promotions).toBe(1);
    giveCard(player, 'monandol');
    runTicks(world, ticks(1));
    expect(heir.hp).toBe(heir.maxHp);
    // 그 뒤에 새로 서는 닭은 맞는다
    playerCtx(player).hit(heir, { damage: 1e9, raw: true });
    runTicks(world, ticks(3), undefined, () => third.leader && third.hp < third.maxHp);
    expect((third.maxHp - third.hp) / third.maxHp).toBeCloseTo(0.25, 6);
  });

  it('날벼락: 울기 시작한 닭에게 벼락 피해 30(장마다 +30)과 기절 0.6초. 같은 닭에게는 6초에 한 번', () => {
    const { world, player } = shockWorld();
    sim(player).iframes = 1e9;
    giveCard(player, 'nalbyeorak');
    const crier = spawnTestEnemy(world, 'c3t.crier', 300, 0, { hpMul: 100 });
    const quiet = dummy(world, 300, 120);
    const beams0 = violet(world, 'beam');
    runTicks(world, ticks(5), undefined, () => crier.crow > 0);
    expect(crier.crow).toBeGreaterThan(0);
    const hp0 = crier.hp;
    const n = runTicks(world, ticks(0.5), undefined, () => crier.hp < hp0);
    expect(n).toBeLessThanOrEqual(ticks(0.12)); // 0.1초마다 훑는다
    expect(hp0 - crier.hp).toBeCloseTo(30, 6);
    expect(stunT(crier)).toBeGreaterThan(0.5);
    expect(violet(world, 'beam')).toBe(beams0 + 1);
    // 기절하는 동안 울음 게이지가 멈춘다
    const crow = crier.crow;
    runTicks(world, ticks(0.4));
    expect(crier.crow).toBeCloseTo(crow, 9);
    // 우는 동안에도 6초 안에는 다시 떨어지지 않고, 6초가 지나면 또 떨어진다
    const hp1 = crier.hp;
    runTicks(world, ticks(5));
    expect(crier.crow).toBeGreaterThan(0);
    expect(crier.hp).toBe(hp1);
    runTicks(world, ticks(1.2), undefined, () => crier.hp < hp1);
    expect(hp1 - crier.hp).toBeCloseTo(30, 6);
    expect(violet(world, 'beam')).toBe(beams0 + 2);
    // 울지 않는 닭은 맞지 않는다
    expect(quiet.hp).toBe(quiet.maxHp);
  });

  it('날벼락: 2장이면 피해 60', () => {
    const { world, player } = shockWorld();
    sim(player).iframes = 1e9;
    giveCard(player, 'nalbyeorak');
    giveCard(player, 'nalbyeorak');
    const crier = spawnTestEnemy(world, 'c3t.crier', 300, 0, { hpMul: 100 });
    runTicks(world, ticks(5), undefined, () => crier.crow > 0);
    const hp0 = crier.hp;
    runTicks(world, ticks(0.5), undefined, () => crier.hp < hp0);
    expect(hp0 - crier.hp).toBeCloseTo(60, 6);
  });

  it('벼락 맞을 놈: 대장닭에게 치명타 확률 +10%(장마다 +10%). 대장이 아닌 닭에게는 그대로', () => {
    const rates = (cards: number): { lead: number; mate: number } => {
      const { world, player } = shockWorld();
      for (let i = 0; i < cards; i++) giveCard(player, 'byeorangnom');
      const flock = spawnTestFlock(world, [{ enemy: 'c3t.dummy', count: 1 }, { enemy: 'c3t.dummy', count: 1 }], 300, 0);
      for (const m of flock) holdStill(m);
      const [lead, mate] = flock as [Enemy, Enemy];
      const w = playerCtx(player);
      const crit = (e: Enemy, n: number): number => {
        const c0 = countFx(world, 'crit');
        for (let i = 0; i < n; i++) w.hit(e, { damage: 0.01 });
        return (countFx(world, 'crit') - c0) / n;
      };
      return { lead: crit(lead, 1000), mate: crit(mate, 1000) };
    };
    const none = rates(0);
    expect(none.lead).toBe(0);
    const one = rates(1);
    expect(one.lead).toBeGreaterThan(0.07);
    expect(one.lead).toBeLessThan(0.13);
    expect(one.mate).toBe(0);
    const three = rates(3);
    expect(three.lead).toBeGreaterThan(0.25);
    expect(three.lead).toBeLessThan(0.35);
  });

  it('벼락 대추나무: 치명타가 160 안의 닭으로 3번(2장: 5번) 건너뛰며 그 피해의 50%씩. 1초에 6번까지', () => {
    const { world, player } = shockWorld();
    giveCard(player, 'byeokjomok');
    // 130 간격으로 한 줄. 끝의 하나는 250 떨어져 닿지 않는다
    const xs = [200, 330, 460, 590, 720, 850, 1100];
    const line = xs.map((x) => dummy(world, x, 0));
    const [a] = line as [Enemy];
    const w = playerCtx(player);
    const before = (): number[] => line.map((e) => e.hp);
    const lost = (hp: number[]): number[] => line.map((e, i) => Math.round(((hp[i] ?? 0) - e.hp) * 1000) / 1000);
    // 치명타가 아니면 건너뛰지 않는다
    let hp = before();
    w.hit(a, { damage: 10 });
    expect(lost(hp)).toEqual([10, 0, 0, 0, 0, 0, 0]);
    crits(player, true);
    const chain0 = violet(world, 'chain');
    hp = before();
    w.hit(a, { damage: 10 }); // 치명타 15 → 7.5 씩
    expect(lost(hp)).toEqual([15, 7.5, 7.5, 7.5, 0, 0, 0]);
    expect(violet(world, 'chain')).toBe(chain0 + 3);
    giveCard(player, 'byeokjomok');
    hp = before();
    w.hit(a, { damage: 10 });
    expect(lost(hp)).toEqual([15, 7.5, 7.5, 7.5, 7.5, 7.5, 0]);

    // 1초에 6번까지: 1초가 지나게 기다린 뒤 한 틱에 열 번
    runTicks(world, ticks(1.1));
    const c0 = violet(world, 'chain');
    for (let i = 0; i < 10; i++) w.hit(a, { damage: 10 });
    expect(violet(world, 'chain') - c0).toBe(6 * 5);
    runTicks(world, ticks(1.05));
    const c1 = violet(world, 'chain');
    w.hit(a, { damage: 10 });
    expect(violet(world, 'chain') - c1).toBe(5);
  });

  it('벼락 대추나무: 감전된 닭이 벼락을 맞으면 감전도 번진다', () => {
    const { world, player } = shockWorld();
    giveCard(player, 'byeokjomok');
    const a = dummy(world, 200, 0);
    const b = dummy(world, 330, 0);
    const c = dummy(world, 330, 120); // b 에서 120: 감전이 닿는다. a 에서 175: 벼락은 a 에서 c 로 바로 가지 않는다
    const w = playerCtx(player);
    w.applyStatus(b, { id: 'shock', power: 0.3, stacks: 1, duration: 4 });
    crits(player, true);
    const hc = c.hp;
    w.hit(a, { damage: 10 });
    // b 가 벼락 7.5 를 맞고 감전으로 c 에게 2.25, 벼락이 c 로 건너뛰어 7.5
    expect(hc - c.hp).toBeCloseTo(7.5 + 2.25, 6);
  });

  it('휘모리: 쏘는 동안 1초마다 쏘는 속도 +5%, +40%까지(2장 +70%). 1초 쉬거나 맞으면 처음부터', () => {
    const { world, player } = shockWorld();
    giveCard(player, 'hwimori');
    const rate = (): number => player.stats.get('fireRate');
    runTicks(world, ticks(3.75), { fire: true, aim: 0 });
    expect(rate()).toBeCloseTo(1.15, 9);
    runTicks(world, ticks(6), { fire: true, aim: 0 });
    expect(rate()).toBeCloseTo(1.4, 9);
    runTicks(world, ticks(4), { fire: true, aim: 0 });
    expect(rate()).toBeCloseTo(1.4, 9); // 1장: +40% 에서 멈춘다
    // 잠깐(1초 안) 쉬는 것은 괜찮다
    runTicks(world, ticks(0.8), { fire: false });
    runTicks(world, ticks(0.6), { fire: true, aim: 0 });
    expect(rate()).toBeCloseTo(1.4, 9);
    // 1초 쉬면 처음부터
    runTicks(world, ticks(1.6), { fire: false });
    expect(rate()).toBeCloseTo(1, 9);
    // 맞으면 처음부터 (그 자리에서 걷힌다)
    runTicks(world, ticks(3.75), { fire: true, aim: 0 });
    expect(rate()).toBeCloseTo(1.15, 9);
    enemyCtx(world).hurtPlayersIn(null, player.x, player.y, 40, 5);
    expect(rate()).toBeCloseTo(1, 9);
    // 2장: +70% 까지
    giveCard(player, 'hwimori');
    runTicks(world, ticks(1), { fire: false }); // 맞은 뒤 무적이 지나게
    runTicks(world, ticks(15.6), { fire: true, aim: 0 });
    expect(rate()).toBeCloseTo(1.7, 9);
  });

  it('비광: 내 타격마다 0.8초 뒤 그 자리 둘레 70에 그 피해의 35% 천둥', () => {
    const { world, player } = shockWorld();
    giveCard(player, 'bigwang');
    const a = dummy(world, 200, 0);
    const b = dummy(world, 250, 0); // a 에서 50: 천둥 안
    const c = dummy(world, 300, 0); // a 에서 100: 천둥 밖
    const w = playerCtx(player);
    const ring0 = violet(world, 'ring');
    w.hit(a, { damage: 100 });
    const ha = a.hp;
    const hb = b.hp;
    runTicks(world, ticks(0.7));
    expect(b.hp).toBe(hb); // 번개가 먼저, 천둥은 나중
    runTicks(world, ticks(0.15));
    expect(ha - a.hp).toBeCloseTo(35, 6);
    expect(hb - b.hp).toBeCloseTo(35, 6);
    expect(c.hp).toBe(c.maxHp);
    expect(violet(world, 'ring')).toBe(ring0 + 1);
    expect(sfx(world, 'kk_gaeng')).toBe(1);
    // 천둥은 다시 천둥을 부르지 않는다
    const hb2 = b.hp;
    runTicks(world, ticks(2));
    expect(b.hp).toBe(hb2);
    // 범위 스탯을 탄다: 범위 ×1.5 면 105 까지 닿는다
    player.stats.setMods('test', [{ stat: 'area', mult: 1.5 }]);
    w.hit(a, { damage: 100 });
    const hc = c.hp;
    runTicks(world, ticks(0.85));
    expect(hc - c.hp).toBeCloseTo(35, 6);
  });

  it('비광: 기다리는 천둥은 80개까지, 넘치면 가까운 천둥에 피해를 더한다(잃지 않는다). 소리는 1초에 8번까지', () => {
    const { world, player } = shockWorld();
    giveCard(player, 'bigwang');
    const a = dummy(world, 200, 0);
    const b = dummy(world, 240, 0);
    const w = playerCtx(player);
    const ring0 = violet(world, 'ring');
    const snd0 = sfx(world, 'kk_gaeng');
    for (let i = 0; i < 100; i++) w.hit(a, { damage: 1 });
    const hb = b.hp;
    runTicks(world, ticks(0.85));
    expect(violet(world, 'ring') - ring0).toBe(80);
    expect(hb - b.hp).toBeCloseTo(100 * 0.35, 6);
    expect(sfx(world, 'kk_gaeng') - snd0).toBe(8);
  });
});
