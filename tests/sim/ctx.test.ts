/** 손잡이(PlayerCtx)의 나머지: 범위 타격·찾기·아군·주머니, 그리고 줍는 것 */
import { describe, expect, it } from 'vitest';
import { baseRunMods, giveCard } from '@/sim';
import { MAX_ALLIES_PER_KIND } from '@/sim/allies';
import { hurtPlayer } from '@/sim/damage';
import { dropXp } from '@/sim/pickups';
import type { SimAlly, SimEnemy, SimPlayer } from '@/sim/internal';
import { DT } from '@/sim/types';
import { countFx, enemyCtx, holdStill, killAll, playerCtx, runTicks, spawnTestEnemy } from '@/sim/testkit';
import { simWorld, trace } from './_defs';

const sim = (e: unknown): SimEnemy => e as SimEnemy;

describe('범위 타격', () => {
  it('hitCone: 부채꼴 안의 닭만 (몸이 걸쳐도 맞는다)', () => {
    const { world, player } = simWorld();
    const front = spawnTestEnemy(world, 't.dummy', 80, 0);
    const edge = spawnTestEnemy(world, 't.dummy', 60, 66);
    const side = spawnTestEnemy(world, 't.dummy', 20, 80);
    const back = spawnTestEnemy(world, 't.dummy', -80, 0);
    const far = spawnTestEnemy(world, 't.dummy', 300, 0);
    const n = playerCtx(player).hitCone(0, 0, 0, Math.PI / 2, 120, { damage: 10 });
    expect(n).toBe(2);
    expect(front.hp).toBe(90);
    expect(edge.hp).toBe(90);
    expect(side.hp).toBe(100);
    expect(back.hp).toBe(100);
    expect(far.hp).toBe(100);
  });

  it('hitLine: 선분 굵기 안의 닭만, 넉백은 선이 뻗는 쪽으로', () => {
    const { world, player } = simWorld();
    const on = spawnTestEnemy(world, 't.dummy', 100, 5);
    const off = spawnTestEnemy(world, 't.dummy', 100, 40);
    const beyond = spawnTestEnemy(world, 't.dummy', 260, 0);
    const behind = spawnTestEnemy(world, 't.dummy', -30, 0);
    const n = playerCtx(player).hitLine(0, 0, 0, 200, 20, { damage: 10, knockback: 100 });
    expect(n).toBe(1);
    expect(on.hp).toBe(90);
    expect(sim(on).kx).toBeGreaterThan(0);
    expect(Math.abs(sim(on).ky)).toBeLessThan(1e-6);
    expect(off.hp).toBe(100);
    expect(beyond.hp).toBe(100);
    expect(behind.hp).toBe(100);
  });

  it('hitCircle 의 반지름에는 area 스탯이 저절로 곱해지지 않는다', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.dummy', 90, 0);
    player.stats.setMods('t', [{ stat: 'area', pct: 1 }]);
    const ctx = playerCtx(player);
    expect(ctx.hitCircle(0, 0, 50, { damage: 10 })).toBe(0);
    expect(ctx.hitCircle(0, 0, 50 * ctx.stat('area'), { damage: 10 })).toBe(1);
    expect(e.hp).toBe(90);
  });

  it('applyStatus · knock: 피해 없이 상태이상만, 밀치기만', () => {
    const { world, player } = simWorld();
    giveCard(player, 't.echo');
    const e = spawnTestEnemy(world, 't.dummy', 80, 0);
    const ctx = playerCtx(player);
    ctx.applyStatus(e, { id: 'slow', power: 0.5, duration: 2 });
    expect(e.statuses.slow?.power).toBe(0.5);
    ctx.knock(e, 0, 1, 200);
    expect(sim(e).ky).toBeGreaterThan(0);
    expect(e.hp).toBe(100);
    expect(trace.count('echo.onHit')).toBe(0);
  });
});

describe('찾기', () => {
  it('nearestEnemy: 가장 가까운 닭 (자리·거리·조건을 줄 수 있다)', () => {
    const { world, player } = simWorld();
    const a = spawnTestEnemy(world, 't.dummy', 50, 0);
    const b = spawnTestEnemy(world, 't.dummy', 150, 0);
    const c = spawnTestEnemy(world, 't.dummy', 500, 0);
    spawnTestEnemy(world, 't.dummy', 10, 0, { spawnT: 5 });
    const ctx = playerCtx(player);
    expect(ctx.nearestEnemy()).toBe(a);
    expect(ctx.nearestEnemy(480, 0)).toBe(c);
    expect(ctx.nearestEnemy(undefined, undefined, 30)).toBeNull();
    expect(ctx.nearestEnemy(0, 0, 600, (e) => e.x > 100)).toBe(b);
    expect(ctx.nearestEnemy(0, 0, 200, (e) => e.x > 100)).toBe(b);
    expect(ctx.nearestEnemy(0, 0, undefined, (e) => e.x > 1000)).toBeNull();
  });

  it('enemiesIn: 원 안의 닭. 등장 중인 닭은 빠진다', () => {
    const { world, player } = simWorld();
    spawnTestEnemy(world, 't.dummy', 50, 0);
    spawnTestEnemy(world, 't.dummy', 150, 0);
    spawnTestEnemy(world, 't.dummy', 500, 0);
    spawnTestEnemy(world, 't.dummy', 60, 60, { spawnT: 5 });
    const ctx = playerCtx(player);
    expect(ctx.enemiesIn(0, 0, 200).length).toBe(2);
    expect(ctx.enemiesIn(500, 0, 30).length).toBe(1);
    expect(ctx.enemiesIn(0, 300, 30).length).toBe(0);
  });

  it('randomEnemy: 고르게 뽑고, 거리 안에서만 뽑는다', () => {
    const { world, player } = simWorld();
    const ctx = playerCtx(player);
    expect(ctx.randomEnemy()).toBeNull();
    const a = spawnTestEnemy(world, 't.dummy', 50, 0);
    spawnTestEnemy(world, 't.dummy', 150, 0);
    spawnTestEnemy(world, 't.dummy', 500, 0);
    const seen = new Map<number, number>();
    for (let i = 0; i < 600; i++) {
      const e = ctx.randomEnemy()!;
      seen.set(e.id, (seen.get(e.id) ?? 0) + 1);
    }
    expect(seen.size).toBe(3);
    for (const n of seen.values()) expect(n).toBeGreaterThan(140);
    for (let i = 0; i < 20; i++) expect(ctx.randomEnemy(100)).toBe(a);
  });
});

describe('몸과 주머니', () => {
  it('heal 은 판의 회복 배율을 타고, 최대 체력을 넘지 않는다', () => {
    const mods = baseRunMods();
    mods.healing = 0.5;
    const { world, player } = simWorld({ spec: { mods } });
    player.hp = 40;
    const ctx = playerCtx(player);
    ctx.heal(20);
    expect(player.hp).toBe(50);
    expect(countFx(world, 'heal')).toBe(1);
    ctx.heal(1000);
    expect(player.hp).toBe(100);
    ctx.heal(-5);
    expect(player.hp).toBe(100);
  });

  it('addShield · addIframes', () => {
    const { world, player } = simWorld();
    const p = player as SimPlayer;
    const ctx = playerCtx(player);
    ctx.addShield(15);
    ctx.addShield(-5);
    expect(player.shield).toBe(15);
    p.iframes = 0;
    ctx.addIframes(0.5);
    expect(hurtPlayer(world, p, 10, -1, null, 0, 0, null, false)).toBe(false);
    // 더 긴 무적을 줄이지 않는다
    ctx.addIframes(0.1);
    expect(p.iframes).toBe(0.5);
    runTicks(world, 32);
    expect(hurtPlayer(world, p, 10, -1, null, 0, 0, null, false)).toBe(true);
    expect(player.shield).toBe(5);
    expect(player.hp).toBe(100);
  });

  it('addCoins: 주머니가 늘고 판 진행 층에 알린다. 0 아래로는 내려가지 않는다', () => {
    const { player, log } = simWorld();
    const ctx = playerCtx(player);
    ctx.addCoins(5);
    expect(player.coins).toBe(5);
    expect(log.coins).toBe(5);
    ctx.addCoins(-8);
    expect(player.coins).toBe(0);
    expect(log.coins).toBe(-3);
    ctx.addCoins(0);
    expect(log.coins).toBe(-3);
  });

  it('손잡이가 아는 것: 출처·단계·스탯·시간', () => {
    const { world, player } = simWorld();
    const ctx = playerCtx(player);
    expect(ctx.source).toEqual({ kind: 'weapon', id: 't.gun' });
    expect(ctx.level).toBe(1);
    expect(ctx.awakened).toBe(false);
    player.weapon.level = 3;
    expect(ctx.level).toBe(3);
    expect(ctx.stat('moveSpeed')).toBe(200);
    expect(ctx.dt).toBe(DT);
    runTicks(world, 30);
    expect(ctx.time).toBeCloseTo(0.5);
    expect(ctx.player).toBe(player);
    expect(ctx.world).toBe(world);
  });

  it('fx · say: 연출을 쌓는다', () => {
    const { world, player } = simWorld();
    const ctx = playerCtx(player);
    ctx.fx('spark', 10, 20, { n: 3, s: 0.5, str: 'x' });
    const fx = world.fx[world.fx.length - 1];
    expect(fx).toMatchObject({ kind: 'spark', x: 10, y: 20, n: 3, s: 0.5, str: 'x' });
    ctx.say({ ko: '잡았다.' });
    const said = world.fx[world.fx.length - 1];
    expect(said.kind).toBe('text');
    expect(said.str).toBe('잡았다.');
    expect(said.id).toBe(player.slot);
  });
});

describe('아군', () => {
  it('부르면 수명 동안 서 있고, 틱마다 brain 이 돈다. 수명에는 duration 스탯이 곱해진다', () => {
    const { world, player } = simWorld();
    const ctx = playerCtx(player);
    expect(ctx.summon('없는것', 0, 0)).toBeNull();
    const a = ctx.summon('t.scarecrow', 100, 0)!;
    expect(a.ownerId).toBe(0);
    expect(world.allies.length).toBe(1);
    runTicks(world, 60);
    expect(a.data.ticks).toBe(60);
    runTicks(world, 250);
    expect(a.dead).toBe(true);
    expect(world.allies.length).toBe(0);

    player.stats.setMods('t', [{ stat: 'duration', pct: 1 }]);
    const b = ctx.summon('t.scarecrow', 100, 0, 1)!;
    runTicks(world, 100);
    expect(b.dead).toBe(false);
    runTicks(world, 30);
    expect(b.dead).toBe(true);
  });

  it('한 종류는 여덟까지: 넘으면 가장 오래된 것이 물러난다', () => {
    const { world, player } = simWorld();
    const ctx = playerCtx(player);
    const first = ctx.summon('t.scarecrow', 0, 100)!;
    for (let i = 1; i < MAX_ALLIES_PER_KIND; i++) ctx.summon('t.scarecrow', i * 30, 100);
    expect(first.dead).toBe(false);
    ctx.summon('t.scarecrow', 0, -100);
    expect(first.dead).toBe(true);
    runTicks(world, 1);
    expect(world.allies.length).toBe(MAX_ALLIES_PER_KIND);
  });

  it('눈길을 끄는 아군에게 닭이 몰리고, 몸으로 받아 주다 쓰러진다', () => {
    const { world, player } = simWorld();
    const ally = playerCtx(player).summon('t.scarecrow', 0, 300)! as SimAlly;
    const e = spawnTestEnemy(world, 't.walker', 150, 300);
    runTicks(world, 60);
    // 밤손님(0, 0)이 아니라 허수아비 쪽으로 걷는다
    expect(e.x).toBeLessThan(110);
    expect(Math.abs(e.y - 300)).toBeLessThan(5);
    runTicks(world, 120);
    expect(ally.hp).toBeLessThan(30);
    expect(player.hp).toBe(100);
    runTicks(world, 120, undefined, () => ally.dead);
    expect(ally.dead).toBe(true);
    // 허수아비가 없어지면 밤손님에게 온다
    const y = e.y;
    runTicks(world, 90);
    expect(e.y).toBeLessThan(y - 20);
  });

  it('체력이 있는 아군은 닭의 탄을 막아 준다', () => {
    const { world, player } = simWorld();
    const ally = playerCtx(player).summon('t.scarecrow', 100, 0)! as SimAlly;
    const shooter = spawnTestEnemy(world, 't.dummy', 300, 0);
    holdStill(shooter);
    enemyCtx(world).shoot(shooter, { proj: 't.eb', angle: Math.PI, speed: 300, damage: 7 });
    runTicks(world, 60);
    expect(ally.hp).toBe(23);
    expect(world.projectiles.length).toBe(0);
    expect(player.hp).toBe(100);
  });
});

describe('줍는 것', () => {
  it('가까이 가면 빨려 와서 주워진다. 낟알은 xpGain 을 곱해 팀에게 간다', () => {
    const { world, player, log } = simWorld();
    giveCard(player, 't.echo');
    player.stats.setMods('t', [{ stat: 'xpGain', pct: 0.5 }]);
    world.dropPickup('xp', 300, 0, 4);
    runTicks(world, 90);
    expect(world.pickups.length).toBe(1);
    expect(log.xp).toBe(0);
    player.x = 260;
    runTicks(world, 60);
    expect(world.pickups.length).toBe(0);
    expect(log.xp).toBe(6);
    expect(countFx(world, 'pickupXp')).toBe(1);
    expect(trace.count('echo.onPickup:xp')).toBe(1);
  });

  it('엽전은 주운 이의 주머니로 (coinGain × 판의 엽전 배율)', () => {
    const mods = baseRunMods();
    mods.coins = 2;
    const { world, player, log } = simWorld({ spec: { mods } });
    player.stats.setMods('t', [{ stat: 'coinGain', pct: 0.5 }]);
    world.dropPickup('coin', 20, 0, 3);
    runTicks(world, 60);
    expect(player.coins).toBe(9);
    expect(log.coins).toBe(9);
  });

  it('pickupRadius 스탯이 줍는 범위다', () => {
    const { world, player, log } = simWorld();
    world.dropPickup('xp', 200, 0, 1);
    runTicks(world, 60);
    expect(log.xp).toBe(0);
    player.stats.setMods('t', [{ stat: 'pickupRadius', add: 200 }]);
    runTicks(world, 60);
    expect(log.xp).toBe(1);
  });

  it('홍시는 최대 체력의 20% 를 채운다', () => {
    const { world, player } = simWorld();
    player.hp = 50;
    world.dropPickup('heal', 20, 0);
    runTicks(world, 60);
    expect(player.hp).toBe(70);
  });

  it('엿은 바닥의 낟알과 엽전을 전부 끌어온다', () => {
    const { world, player, log } = simWorld();
    world.dropPickup('xp', 500, 300, 2);
    world.dropPickup('xp', -500, -300, 3);
    world.dropPickup('coin', -400, 200, 1);
    world.dropPickup('magnet', 20, 0);
    runTicks(world, 240);
    expect(log.xp).toBe(5);
    expect(player.coins).toBe(1);
    expect(world.pickups.length).toBe(0);
  });

  it('폭죽은 둘레의 닭을 크게 때린다 (길목의 체력 배율을 따라간다)', () => {
    const { world, player, log } = simWorld({ spec: { hpMul: 2 } });
    const near = spawnTestEnemy(world, 't.dummy', 300, 0);
    const tank = spawnTestEnemy(world, 't.tank', -300, 0);
    expect(near.maxHp).toBe(200);
    world.dropPickup('bomb', 20, 0);
    runTicks(world, 60);
    expect(near.dead).toBe(true);
    expect(tank.maxHp - tank.hp).toBe(300);
    expect(log.kills.length).toBe(1);
    expect(log.kills[0].source).toEqual({ kind: 'env', id: 'bomb' });
    expect(player.kills).toBe(1);
  });

  it('보따리·황금알·깃털은 판 진행 층에 넘긴다', () => {
    const { world, log } = simWorld();
    world.dropPickup('chest', 20, 0, 2);
    world.dropPickup('egg', -20, 0, 1);
    world.dropPickup('feather', 0, 20, 3);
    runTicks(world, 60);
    expect(log.pickups.map((p) => `${p.kind}:${p.value}`).sort()).toEqual(['chest:2', 'egg:1', 'feather:3']);
    expect(countFx(world, 'chest')).toBe(1);
  });

  it('쓰러진 밤손님은 줍지 못한다', () => {
    const { world, log } = simWorld({ players: 2 });
    const [a, b] = world.players;
    a.x = -400;
    hurtPlayer(world, b, 9999, -1, null, b.x, b.y, null, true);
    world.dropPickup('xp', b.x + 10, b.y, 1);
    runTicks(world, 90);
    expect(log.xp).toBe(0);
    expect(world.pickups.length).toBe(1);
  });

  it('닭은 낟알을 떨어뜨리고(판의 낟알 배율), 큰 닭은 엽전 셋을 떨어뜨린다', () => {
    const mods = baseRunMods();
    mods.xp = 3;
    const { world } = simWorld({ spec: { mods } });
    spawnTestEnemy(world, 't.dummy', 400, 0);
    killAll(world);
    const xp = world.pickups.filter((p) => p.kind === 'xp');
    expect(xp.length).toBe(1);
    expect(xp[0].value).toBe(3);
    spawnTestEnemy(world, 't.elite', 400, 100, { elite: true });
    killAll(world);
    expect(world.pickups.filter((p) => p.kind === 'coin').length).toBeGreaterThanOrEqual(3);
  });

  it('바닥에 낟알이 너무 많으면 가까운 낟알에 합친다 (값은 그대로)', () => {
    const { world } = simWorld();
    for (let i = 0; i < 900; i++) dropXp(world, world.rng.range(-600, 600), world.rng.range(-400, 400), 1);
    const xp = world.pickups.filter((p) => p.kind === 'xp');
    expect(xp.length).toBeLessThanOrEqual(421);
    expect(xp.length).toBeGreaterThan(220);
    expect(xp.reduce((s, p) => s + p.value, 0)).toBe(900);
  });
});
