/**
 * C7 바람 패 12장 (docs/plan/cards.md §11). 장마다 엔진 위에서 그 패가 하는 일이 실제로 일어나는지 본다.
 * 출발 재주(쥐불놀이)는 걷어 내고, 운에 맡기는 치명타는 끄고, 밤손님은 맞지 않게 둔다. 닭은 대개 과녁으로 세워 둔다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { Cards } from '@/sim/registry';
import { countFx, giveCard, holdStill, makeTestWorld, playerCtx, removeSkill, runTicks, spawnTestEnemy, spawnTestFlock } from '@/sim/testkit';
import type { TestWorldOpts } from '@/sim/testkit';
import type { Element, Enemy, Player } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';

const MINE = ['jipsin', 'kijil', 'galdae', 'baleomneunmal', 'naneunnom', 'yeonjul', 'saeudeung', 'pungbibaksan', 'sinbaram', 'yeongmasal', 'solgae', 'pungbaek'];

function windWorld(opts: TestWorldOpts = {}): ReturnType<typeof makeTestWorld> {
  const t = makeTestWorld(opts);
  for (const s of [...t.player.skills]) removeSkill(t.player, s.defId);
  t.player.stats.setMods('test', [{ stat: 'critChance', mult: 0 }]);
  t.player.iframes = 1e9;
  return t;
}

/** 밤손님 자리에서 (dx, dy) 떨어진 곳에 과녁을 세운다 */
function target(world: World, player: Player, id: string, dx: number, dy: number, hpMul = 50): Enemy {
  const e = spawnTestEnemy(world, id, player.x + dx, player.y + dy, { hpMul });
  holdStill(e);
  return e;
}

const lost = (e: Enemy): number => e.maxHp - e.hp;
const res = (e: Enemy, el: Element): number => e.def.resist?.[el] ?? 1;
const ticks = (s: number): number => Math.round(s / DT);
const stunned = (e: Enemy): boolean => (e.statuses.stun?.t ?? 0) > 0;

/** 연장의 손잡이로 한 대 치고 들어간 피해를 돌려준다 */
function dealt(player: Player, e: Enemy, damage: number, el: Element = 'phys'): number {
  const hp0 = e.hp;
  playerCtx(player).hit(e, { damage, element: el });
  return hp0 - e.hp;
}

/**
 * 대장 하나와 암탉 넷인 무리를 세우고 대장을 쓰러뜨린 뒤 0.5초 기다린다.
 * moved = 무리 닭마다 대장이 쓰러진 자리에서 멀어진 거리. ring · leaf = 쓰러뜨린 틱의 연출 수
 */
function usurp(cards: string[]): { player: Player; mates: Enemy[]; moved: number[]; ring: number; leaf: number } {
  const { world, player } = windWorld();
  for (const id of cards) giveCard(player, id);
  const fl = spawnTestFlock(world, [{ enemy: 'amtak', count: 1 }, { enemy: 'amtak', count: 4 }], player.x + 320, player.y);
  for (const e of fl) holdStill(e);
  const lead = fl[0]!;
  const mates = fl.slice(1);
  const ox = lead.x;
  const oy = lead.y;
  const away = (e: Enemy): number => Math.hypot(e.x - ox, e.y - oy);
  const d0 = mates.map(away);
  const ring0 = countFx(world, 'ring');
  const leaf0 = countFx(world, 'leaf');
  playerCtx(player).hit(lead, { damage: 1e6, raw: true });
  expect(lead.dead).toBe(true);
  const ring = countFx(world, 'ring') - ring0;
  const leaf = countFx(world, 'leaf') - leaf0;
  runTicks(world, 30);
  return { player, mates, moved: mates.map((e, i) => away(e) - d0[i]!), ring, leaf };
}

/** 새총으로 조약돌 한 알만 쏘고(걸음 mx 는 그대로) 그 알이 과녁에 든 피해를 돌려준다 */
function oneShot(world: World, e: Enemy, aim: number, mx = 0): number {
  const hp0 = e.hp;
  fireOnce(world, aim, mx);
  runTicks(world, 120, { aim, mx }, () => e.hp < hp0);
  return hp0 - e.hp;
}

/** 조약돌 한 알이 나갈 때까지만 쏘기를 누른다 */
function fireOnce(world: World, aim: number, mx = 0): void {
  const pebbles = (): number => world.projectiles.filter((p) => p.defId === 'p.pebble' && !p.dead).length;
  runTicks(world, 60, { fire: true, aim, mx }, () => pebbles() > 0);
  expect(pebbles()).toBe(1);
}

describe('C7 바람 패: 정의', () => {
  it('12장이 바람 기운으로 설계서의 급 · 잠금 그대로 등록되어 있다', () => {
    const got = MINE.map((id) => {
      const d = Cards.get(id);
      expect(d.suit, id).toBe('wind');
      expect(d.icon.tint, id).toBeDefined();
      return [id, d.rank, d.unlock ?? null];
    });
    expect(got).toEqual([
      ['jipsin', 'pi', null],
      ['kijil', 'pi', null],
      ['galdae', 'pi', null],
      ['baleomneunmal', 'pi', null],
      ['naneunnom', 'pi', 'ach.ogyeong'],
      ['yeonjul', 'tti', null],
      ['saeudeung', 'tti', 'ach.baramjabi'],
      ['pungbibaksan', 'tti', null],
      ['sinbaram', 'tti', null],
      ['yeongmasal', 'kkut', 'ach.yeokma'],
      ['solgae', 'kkut', null],
      ['pungbaek', 'gwang', 'ach.ogyeong'],
    ]);
    expect(Cards.all().filter((c) => c.suit === 'wind').length).toBe(12);
  });
});

describe('C7 바람 패: 스탯 패', () => {
  it('짚신: 장마다 이동 속도 +4%. 그만큼 더 걷는다', () => {
    const walk = (n: number): { d: number; v: number } => {
      const { world, player } = windWorld();
      for (let i = 0; i < n; i++) giveCard(player, 'jipsin');
      const x0 = player.x;
      runTicks(world, 60, { mx: 1 });
      return { d: player.x - x0, v: player.stats.get('moveSpeed') };
    };
    const bare = walk(0);
    const one = walk(1);
    const five = walk(5);
    expect(one.v / bare.v).toBeCloseTo(1.04, 5);
    expect(five.v / bare.v).toBeCloseTo(1.2, 5);
    expect(bare.d).toBeGreaterThan(100);
    expect(five.d / bare.d).toBeCloseTo(1.2, 2);
  });

  it('키질: 장마다 밀어내는 힘 +15%. 맞은 닭이 그만큼 더 밀려난다', () => {
    const push = (n: number): { k: number; moved: number } => {
      const { world, player } = windWorld();
      for (let i = 0; i < n; i++) giveCard(player, 'kijil');
      const e = target(world, player, 'amtak', 150, 0);
      const x0 = e.x;
      playerCtx(player).hit(e, { damage: 1, knockback: 100, dirX: 1, dirY: 0 });
      const k = e.kx;
      runTicks(world, 30);
      return { k, moved: e.x - x0 };
    };
    const bare = push(0);
    const one = push(1);
    const five = push(5);
    expect(bare.k).toBeGreaterThan(0);
    expect(one.k / bare.k).toBeCloseTo(1.15, 5);
    expect(five.k / bare.k).toBeCloseTo(1.75, 5);
    expect(five.moved / bare.moved).toBeCloseTo(1.75, 1);
  });

  it('갈대: 장마다 바람 피해 +10%. 다른 기운의 피해는 그대로', () => {
    const { world, player } = windWorld();
    const wind0 = player.stats.get('dmgWind');
    const phys0 = player.stats.get('dmgPhys');
    for (let i = 0; i < 3; i++) giveCard(player, 'galdae');
    expect(player.stats.get('dmgWind') / wind0).toBeCloseTo(1.3, 5);
    expect(player.stats.get('dmgPhys')).toBe(phys0);
    const a = target(world, player, 'amtak', 160, 60);
    const b = target(world, player, 'amtak', 160, -60);
    const w = dealt(player, a, 10, 'wind') / res(a, 'wind');
    const p = dealt(player, b, 10, 'phys') / res(b, 'phys');
    expect(w / p).toBeCloseTo((1.3 * wind0) / phys0, 4);
  });

  it('발 없는 말: 장마다 사거리 +8%. 조약돌이 그만큼 오래 난다', () => {
    const flight = (n: number): number => {
      const { world, player } = windWorld();
      for (let i = 0; i < n; i++) giveCard(player, 'baleomneunmal');
      runTicks(world, 120, { fire: true, aim: 0 }, () => world.projectiles.some((p) => p.defId === 'p.pebble'));
      const p = world.projectiles.find((q) => q.defId === 'p.pebble');
      expect(p).toBeDefined();
      return p!.life + p!.age;
    };
    const bare = flight(0);
    expect(flight(1) / bare).toBeCloseTo(1.08, 3);
    expect(flight(5) / bare).toBeCloseTo(1.4, 3);
  });

  it('나는 놈: 장마다 대장닭 · 우두머리에게 피해 +8%. 졸개에게는 그대로', () => {
    const { world, player } = windWorld();
    const fl = spawnTestFlock(world, [{ enemy: 'amtak', count: 1 }, { enemy: 'amtak', count: 2 }], player.x + 260, player.y);
    for (const e of fl) holdStill(e);
    const lead = fl[0]!;
    const mate = fl[1]!;
    expect(lead.leader).toBe(true);
    expect(mate.leader).toBe(false);
    const l0 = dealt(player, lead, 3);
    const m0 = dealt(player, mate, 3);
    giveCard(player, 'naneunnom');
    expect(dealt(player, lead, 3) / l0).toBeCloseTo(1.08, 5);
    for (let i = 0; i < 4; i++) giveCard(player, 'naneunnom');
    expect(dealt(player, lead, 3) / l0).toBeCloseTo(1.4, 5);
    expect(dealt(player, mate, 3) / m0).toBeCloseTo(1, 5);
  });

  it('나는 놈: 우두머리에게도 든다', () => {
    const { world, player } = windWorld({ idle: false, spec: { objective: 'boss', kind: 'boss', bossId: 'saebyeokjabi' } });
    const b = world.getEnemy(world.combat.bossId)!;
    expect(b.boss).not.toBeNull();
    runTicks(world, 900, {}, () => !b.boss!.invuln);
    expect(b.boss!.invuln).toBe(false);
    const b0 = dealt(player, b, 5);
    expect(b0).toBeGreaterThan(0);
    for (let i = 0; i < 5; i++) giveCard(player, 'naneunnom');
    expect(dealt(player, b, 5) / b0).toBeCloseTo(1.4, 4);
  });

  it('연줄: 장마다 조약돌이 닭을 하나 더 꿰뚫고, 날아가는 속도 +8%', () => {
    const shot = (n: number): { hit: number; speed: number } => {
      const { world, player } = windWorld();
      for (let i = 0; i < n; i++) giveCard(player, 'yeonjul');
      const line = [120, 190, 260, 330].map((x) => target(world, player, 'amtak', x, 0));
      runTicks(world, 120, { fire: true, aim: 0 }, () => world.projectiles.some((p) => p.defId === 'p.pebble'));
      const p = world.projectiles.find((q) => q.defId === 'p.pebble')!;
      const speed = p.speed;
      runTicks(world, 90, { fire: false, aim: 0 });
      return { hit: line.filter((e) => e.hp < e.maxHp).length, speed };
    };
    const bare = shot(0);
    expect(bare.hit).toBe(1);
    const one = shot(1);
    expect(one.hit).toBe(2);
    expect(one.speed / bare.speed).toBeCloseTo(1.08, 4);
    const two = shot(2);
    expect(two.hit).toBe(3);
    expect(two.speed / bare.speed).toBeCloseTo(1.16, 4);
  });
});

describe('C7 바람 패: 훅 패', () => {
  it('새우 등: 벽으로 날아간 닭이 부딪치면 밀어낸 피해의 40%를 더 받고 0.3초 기절한다', () => {
    const run = (n: number): { first: number; extra: number; stun: boolean } => {
      const { world, player } = windWorld();
      for (let i = 0; i < n; i++) giveCard(player, 'saeudeung');
      const hw = world.arena.w / 2;
      const e = spawnTestEnemy(world, 'amtak', hw - 60, player.y, { hpMul: 50 });
      holdStill(e);
      playerCtx(player).hit(e, { damage: 10, knockback: 600, dirX: 1, dirY: 0 });
      const first = lost(e);
      let stun = false;
      runTicks(world, ticks(0.6), {}, () => {
        stun ||= stunned(e);
        return false;
      });
      return { first, extra: lost(e) - first, stun };
    };
    const bare = run(0);
    expect(bare.first).toBeGreaterThan(0);
    expect(bare.extra).toBe(0);
    expect(bare.stun).toBe(false);
    const one = run(1);
    expect(one.extra).toBeCloseTo(one.first * 0.4 * 1, 4);
    expect(one.stun).toBe(true);
    const three = run(3);
    expect(three.extra).toBeCloseTo(three.first * 1.2, 4);
  });

  it('새우 등: 날아간 닭이 앞의 닭에 부딪치면 둘 다 다친다. 등 뒤의 닭은 아니다', () => {
    const { world, player } = windWorld();
    giveCard(player, 'saeudeung');
    giveCard(player, 'saeudeung');
    const a = target(world, player, 'amtak', 200, 120);
    const gap = a.radius * 2 + 30;
    const b = target(world, player, 'amtak', 200 + gap, 120);
    const c = target(world, player, 'amtak', 200 - a.radius * 2 - 6, 120);
    const dust0 = countFx(world, 'dust');
    const feathers0 = countFx(world, 'feathers');
    playerCtx(player).hit(a, { damage: 10, knockback: 600, dirX: 1, dirY: 0 });
    const first = lost(a);
    runTicks(world, ticks(0.6), {}, () => b.hp < b.maxHp);
    expect(lost(b)).toBeCloseTo(first * 0.8 * res(b, 'wind'), 4);
    expect(lost(a) - first).toBeCloseTo(first * 0.8 * res(a, 'wind'), 4);
    expect(lost(c)).toBe(0);
    expect(countFx(world, 'dust')).toBeGreaterThan(dust0);
    expect(countFx(world, 'feathers')).toBeGreaterThan(feathers0);
    // 한 번 부딪치면 끝이다
    const after = lost(a);
    runTicks(world, ticks(0.5));
    expect(lost(a)).toBe(after);
  });

  it('새우 등: 살짝 밀린 닭(넉백 150 아래)은 따라가지 않는다', () => {
    const { world, player } = windWorld();
    giveCard(player, 'saeudeung');
    const hw = world.arena.w / 2;
    const e = spawnTestEnemy(world, 'amtak', hw - 30, player.y, { hpMul: 50 });
    holdStill(e);
    playerCtx(player).hit(e, { damage: 10, knockback: 100 * (e.def.mass ?? 1), dirX: 1, dirY: 0 });
    expect(Math.hypot(e.kx, e.ky)).toBeLessThan(150);
    const first = lost(e);
    runTicks(world, ticks(0.6));
    expect(lost(e)).toBe(first);
  });

  it('새우 등 + 발 없는 말, 새총: 사거리가 늘어 닿은 벽 앞의 병아리가 조약돌에 밀려 벽에 부딪친다', () => {
    const shoot = (range: number): { hit: number; extra: number; stun: boolean } => {
      const { world, player } = windWorld();
      giveCard(player, 'saeudeung');
      for (let i = 0; i < range; i++) giveCard(player, 'baleomneunmal');
      // 아래쪽 벽 바로 앞(밤손님에게서 595, 새총 사거리 520 밖). 밀치기 70 은 무게 0.4 인 병아리를 175 로 날린다
      const e = target(world, player, 'byeongari', 0, world.arena.h / 2 - 18, 200);
      const hp0 = e.hp;
      fireOnce(world, Math.PI / 2);
      runTicks(world, 90, {}, () => e.hp < hp0);
      const hit = hp0 - e.hp;
      if (hit > 0) expect(Math.hypot(e.kx, e.ky)).toBeGreaterThanOrEqual(150);
      let stun = false;
      runTicks(world, ticks(0.5), {}, () => {
        stun ||= stunned(e);
        return false;
      });
      return { hit, extra: hp0 - e.hp - hit, stun };
    };
    expect(shoot(0).hit).toBe(0);
    const far = shoot(3);
    expect(far.hit).toBeGreaterThan(0);
    expect(far.extra).toBeCloseTo(far.hit * 0.4, 4);
    expect(far.stun).toBe(true);
  });

  it('풍비박산: 대장닭이 쓰러지면 남은 무리가 바람 피해 12를 받고 사방으로 날려 간다', () => {
    // 엔진도 대장이 쓰러지면 무리를 조금 튕긴다(150). 패 없이는 0.5초에 20 도 못 간다
    expect(Math.max(...usurp([]).moved)).toBeLessThan(20);
    const { player, mates, moved, ring, leaf } = usurp(['pungbibaksan']);
    const per = 12 * player.stats.get('damage') * player.stats.get('dmgWind');
    for (const e of mates) expect(lost(e)).toBeCloseTo(per * res(e, 'wind'), 4);
    expect(ring).toBe(1);
    expect(leaf).toBe(1);
    for (const d of moved) expect(d).toBeGreaterThan(30);
  });

  it('풍비박산: 장마다 피해 +12. 대장이 아닌 닭이 쓰러질 때는 아무 일도 없다', () => {
    const { world, player } = windWorld();
    for (let i = 0; i < 3; i++) giveCard(player, 'pungbibaksan');
    // 피해 36 을 버티는 장닭(체력 44)으로 세운다
    const fl = spawnTestFlock(world, [{ enemy: 'jangdak', count: 1 }, { enemy: 'jangdak', count: 3 }], player.x + 320, player.y);
    for (const e of fl) holdStill(e);
    playerCtx(player).hit(fl[1]!, { damage: 1e6, raw: true });
    expect(lost(fl[2]!)).toBe(0);
    playerCtx(player).hit(fl[0]!, { damage: 1e6, raw: true });
    const per = 36 * player.stats.get('damage') * player.stats.get('dmgWind');
    expect(lost(fl[2]!)).toBeCloseTo(per * res(fl[2]!, 'wind'), 4);
  });

  it('신바람: 울음을 끊으면 5초 동안 이동 속도와 쏘는 속도 +12% (장마다 +12%)', () => {
    const { world, player } = windWorld();
    giveCard(player, 'sinbaram');
    const ms0 = player.stats.get('moveSpeed');
    const fr0 = player.stats.get('fireRate');
    // 울지 않는 닭을 잡으면 아무 일도 없다
    playerCtx(player).hit(target(world, player, 'amtak', 200, -200, 1), { damage: 1e6, raw: true });
    expect(player.stats.get('moveSpeed')).toBe(ms0);
    const crier = spawnTestEnemy(world, 'ureumdak', player.x + 380, player.y, { hpMul: 1 });
    runTicks(world, 900, {}, () => crier.crow > 0.05);
    expect(crier.crow).toBeGreaterThan(0.05);
    playerCtx(player).hit(crier, { damage: 1e6, raw: true });
    expect(player.stats.get('moveSpeed') / ms0).toBeCloseTo(1.12, 5);
    expect(player.stats.get('fireRate') / fr0).toBeCloseTo(1.12, 5);
    runTicks(world, ticks(4.8));
    expect(player.stats.get('fireRate') / fr0).toBeCloseTo(1.12, 5);
    runTicks(world, ticks(0.4));
    expect(player.stats.get('moveSpeed')).toBeCloseTo(ms0, 6);
    expect(player.stats.get('fireRate')).toBeCloseTo(fr0, 6);
    // 석 장: +36%
    giveCard(player, 'sinbaram');
    giveCard(player, 'sinbaram');
    const again = spawnTestEnemy(world, 'ureumdak', player.x - 380, player.y, { hpMul: 1 });
    runTicks(world, 900, {}, () => again.crow > 0.05);
    playerCtx(player).hit(again, { damage: 1e6, raw: true });
    expect(player.stats.get('moveSpeed') / ms0).toBeCloseTo(1.36, 5);
  });

  it('역마살: 움직이는 동안 피해 +25%, 0.4초 넘게 서 있으면 -25%, 그 사이는 그대로', () => {
    const { world, player } = windWorld();
    const base = player.stats.get('damage');
    giveCard(player, 'yeongmasal');
    const e = target(world, player, 'amtak', 200, 0, 100);
    runTicks(world, 5, { mx: 1 });
    expect(player.stats.get('damage') / base).toBeCloseTo(1.25, 5);
    const moving = dealt(player, e, 4);
    runTicks(world, ticks(0.2));
    expect(player.stats.get('damage') / base).toBeCloseTo(1, 5);
    runTicks(world, ticks(0.3));
    expect(player.stats.get('damage') / base).toBeCloseTo(0.75, 5);
    const still = dealt(player, e, 4);
    expect(moving / still).toBeCloseTo(1.25 / 0.75, 4);
    // 회피도 움직임이다
    runTicks(world, 1, { dash: true });
    expect(player.dashT).toBeGreaterThan(0);
    expect(player.stats.get('damage') / base).toBeCloseTo(1.25, 5);
    // 2장: 움직이면 +40%, 서 있으면 여전히 -25%
    giveCard(player, 'yeongmasal');
    runTicks(world, 3, { mx: 0, my: 1 });
    expect(player.stats.get('damage') / base).toBeCloseTo(1.4, 5);
    runTicks(world, ticks(0.8));
    expect(player.stats.get('damage') / base).toBeCloseTo(0.75, 5);
  });

  it('솔개: 거리 160 부터 피해가 늘어 520 에서 +40% (2장 +65%). raw 타격에는 듣지 않는다', () => {
    const { world, player } = windWorld();
    giveCard(player, 'solgae');
    const near = target(world, player, 'amtak', 100, 0);
    const mid = target(world, player, 'amtak', 0, 340);
    const far = target(world, player, 'amtak', -600, 0);
    const n = dealt(player, near, 5);
    expect(dealt(player, mid, 5) / n).toBeCloseTo(1.2, 4);
    expect(dealt(player, far, 5) / n).toBeCloseTo(1.4, 4);
    giveCard(player, 'solgae');
    expect(dealt(player, near, 5) / n).toBeCloseTo(1, 4);
    expect(dealt(player, mid, 5) / n).toBeCloseTo(1.325, 4);
    expect(dealt(player, far, 5) / n).toBeCloseTo(1.65, 4);
    const hp0 = far.hp;
    playerCtx(player).hit(far, { damage: 5, raw: true });
    expect(hp0 - far.hp).toBeCloseTo(5 * res(far, 'phys'), 6);
  });

  it('풍백: 겨눈 쪽 부채꼴 300 안의 닭만 겨눈 쪽으로 밀린다. 무거운 닭은 덜 밀린다', () => {
    const { world, player } = windWorld();
    giveCard(player, 'pungbaek');
    const light = target(world, player, 'byeongari', 150, -60, 20);
    const heavy = target(world, player, 'jangdak', 150, 60);
    const back = target(world, player, 'amtak', -150, 0);
    const side = target(world, player, 'amtak', 0, 160);
    const far = target(world, player, 'amtak', 360, 0);
    const pos = (e: Enemy): [number, number] => [e.x, e.y];
    const [lx, ly] = pos(light);
    const [hx] = pos(heavy);
    const still = [back, side, far].map(pos);
    const leaf0 = countFx(world, 'leaf');
    runTicks(world, 60, { aim: 0 });
    expect(light.x - lx).toBeGreaterThan(60);
    expect(Math.abs(light.y - ly)).toBeLessThan(2);
    expect(heavy.x - hx).toBeGreaterThan(15);
    expect((light.x - lx) / (heavy.x - hx)).toBeCloseTo((heavy.def.mass ?? 1) / (light.def.mass ?? 1), 0);
    [back, side, far].forEach((e, i) => {
      expect(e.x).toBeCloseTo(still[i]![0], 6);
      expect(e.y).toBeCloseTo(still[i]![1], 6);
    });
    // 바람 줄기는 닭이 없어도 보인다: 0.25초마다 잎
    expect(countFx(world, 'leaf') - leaf0).toBeGreaterThanOrEqual(3);
  });

  it('풍백: 겨누는 쪽이 곧 벽이다. 걸어 들어오는 병아리가 다가오지 못한다', () => {
    const walkIn = (card: boolean): number => {
      const { world, player } = windWorld();
      if (card) giveCard(player, 'pungbaek');
      const e = spawnTestEnemy(world, 'byeongari', player.x + 260, player.y, { hpMul: 20 });
      runTicks(world, ticks(2), { aim: 0 });
      return Math.hypot(e.x - player.x, e.y - player.y);
    };
    expect(walkIn(false)).toBeLessThan(80);
    expect(walkIn(true)).toBeGreaterThan(200);
  });

  it('풍백: 한 번에 가까운 24마리까지만 민다', () => {
    const { world, player } = windWorld();
    giveCard(player, 'pungbaek');
    const all: Enemy[] = [];
    for (let c = 0; c < 6; c++) for (let r = -2; r <= 2; r++) all.push(target(world, player, 'byeongari', 70 + c * 40, r * 22, 20));
    const d0 = new Map(all.map((e) => [e, Math.hypot(e.x - player.x, e.y - player.y)]));
    runTicks(world, 60, { aim: 0 }, () => all.some((e) => e.kx !== 0));
    const pushed = all.filter((e) => e.kx > 0);
    expect(pushed.length).toBe(24);
    const dist = (e: Enemy): number => d0.get(e)!;
    const farthestPushed = Math.max(...pushed.map(dist));
    const nearestLeft = Math.min(...all.filter((e) => e.kx === 0).map(dist));
    expect(farthestPushed).toBeLessThanOrEqual(nearestLeft + 1e-6);
  });
});

describe('C7 바람 패: 함께 쥐었을 때 (본보기 연장 · 다른 기운의 패와)', () => {
  it('솔개 + 발 없는 말, 새총: 사거리 밖이던 600 의 닭이 조약돌에 +40% 로 맞는다', () => {
    const { world, player } = windWorld();
    giveCard(player, 'solgae');
    const near = target(world, player, 'amtak', 150, 0);
    const far = target(world, player, 'amtak', -600, 0);
    const n = oneShot(world, near, 0);
    expect(n).toBeGreaterThan(0);
    // 새총 사거리 520: 패 없이는 닿지 않는다
    fireOnce(world, Math.PI);
    runTicks(world, 90);
    expect(lost(far)).toBe(0);
    for (let i = 0; i < 3; i++) giveCard(player, 'baleomneunmal');
    expect(oneShot(world, far, Math.PI) / n).toBeCloseTo(1.4, 4);
  });

  it('역마살, 새총: 걸으며 쏜 조약돌이 서서 쏜 것보다 세다(1.25 : 0.75)', () => {
    const { world, player } = windWorld();
    giveCard(player, 'yeongmasal');
    const e = target(world, player, 'amtak', 160, 0, 100);
    runTicks(world, 5, { mx: -1 });
    const walking = oneShot(world, e, 0, -1);
    runTicks(world, ticks(0.6));
    const standing = oneShot(world, e, 0);
    expect(walking / standing).toBeCloseTo(1.25 / 0.75, 4);
  });

  it('신바람, 새총: 우는 닭을 조약돌로 잡으면 5초 동안 조약돌이 더 자주 나간다', () => {
    const shots = (card: boolean): number => {
      const { world, player } = windWorld();
      if (card) giveCard(player, 'sinbaram');
      const crier = spawnTestEnemy(world, 'ureumdak', player.x + 300, player.y, { hpMul: 0.2 });
      runTicks(world, 900, {}, () => crier.crow > 0.05);
      expect(crier.crow).toBeGreaterThan(0.05);
      for (let i = 0; i < 120 && !crier.dead; i++) runTicks(world, 1, { fire: true, aim: Math.atan2(crier.y - player.y, crier.x - player.x) });
      expect(crier.dead).toBe(true);
      // 잡은 뒤 4초 동안 빈 쪽으로 쏜 조약돌 수
      const seen = new Set<number>();
      runTicks(world, ticks(4), { fire: true, aim: Math.PI }, () => {
        for (const p of world.projectiles) if (p.defId === 'p.pebble') seen.add(p.id);
        return false;
      });
      return seen.size;
    };
    const bare = shots(false);
    const sin = shots(true);
    expect(bare).toBeGreaterThan(10);
    expect(sin / bare).toBeGreaterThan(1.06);
  });

  it('키질 + 풍백: 맞바람도 밀어내는 힘을 탄다(5장이면 1.75배 밀린다)', () => {
    const push = (kijil: number): number => {
      const { world, player } = windWorld();
      giveCard(player, 'pungbaek');
      for (let i = 0; i < kijil; i++) giveCard(player, 'kijil');
      const e = target(world, player, 'jangdak', 150, 0);
      const x0 = e.x;
      runTicks(world, 60, { aim: 0 });
      return e.x - x0;
    };
    expect(push(5) / push(0)).toBeCloseTo(1.75, 1);
  });

  it('키질 + 풍비박산: 밀어내는 힘이 붙어 무리가 더 멀리 흩어진다', () => {
    const one = usurp(['pungbibaksan']).moved;
    const five = usurp(['pungbibaksan', 'kijil', 'kijil', 'kijil', 'kijil', 'kijil']).moved;
    five.forEach((d, i) => expect(d - one[i]!).toBeGreaterThan(30));
  });

  it('풍비박산 + 봉화: 대장이 쓰러지면 무리가 불붙은 채 흩어진다', () => {
    const { mates, moved, ring } = usurp(['pungbibaksan', 'bonghwa']);
    expect(ring).toBe(2);
    for (const e of mates) {
      expect(e.statuses.burn?.t ?? 0).toBeGreaterThan(0);
      expect(lost(e)).toBeGreaterThan(0);
    }
    for (const d of moved) expect(d).toBeGreaterThan(30);
  });

  it('연줄 + 서릿발: 얼어 쓰러진 닭에서 튄 얼음 조각도 꿰뚫는다', () => {
    const shards = (yeonjul: number): number[] => {
      const { world, player } = windWorld();
      giveCard(player, 'seoritbal');
      for (let i = 0; i < yeonjul; i++) giveCard(player, 'yeonjul');
      const e = target(world, player, 'amtak', 200, 0, 1);
      playerCtx(player).applyStatus(e, { id: 'chill', power: 1, duration: 3 });
      expect((e.statuses.freeze?.t ?? 0) > 0).toBe(true);
      playerCtx(player).hit(e, { damage: 1e6, raw: true });
      return world.projectiles.filter((p) => p.defId === 'cp.shard').map((p) => p.pierce);
    };
    const bare = shards(0);
    expect(bare.length).toBeGreaterThan(0);
    expect(bare.every((n) => n === 0)).toBe(true);
    expect(shards(2).every((n) => n === 2)).toBe(true);
  });
});
