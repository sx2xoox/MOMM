/** 피해가 지나는 길: 스탯 → 치명타 → 저항 → 상태이상 → 넉백 → 쓰러짐, 그리고 밤손님이 맞는 쪽 */
import { describe, expect, it } from 'vitest';
import { giveCard } from '@/sim';
import { applyStatus, hurtPlayer } from '@/sim/damage';
import { SB_BURN, SB_CHILL, SB_FREEZE, SB_POISON, SB_SLOW, SB_STUN } from '@/sim/internal';
import type { SimEnemy, SimPlayer } from '@/sim/internal';
import { countFx, enemyCtx, playerCtx, runTicks, spawnTestEnemy } from '@/sim/testkit';
import { simWorld, trace } from './_defs';

const sim = (e: unknown): SimEnemy => e as SimEnemy;

describe('밤손님 → 닭', () => {
  it('기본 피해는 스탯을 곱해 들어간다', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.dummy', 100, 0);
    const ctx = playerCtx(player);
    ctx.hit(e, { damage: 10 });
    expect(e.hp).toBe(90);
    player.stats.setMods('t', [
      { stat: 'damage', pct: 0.5 },
      { stat: 'dmgFire', pct: 1 },
    ]);
    ctx.hit(e, { damage: 10, element: 'fire' });
    expect(e.hp).toBeCloseTo(60);
    ctx.hit(e, { damage: 10, element: 'frost' });
    expect(e.hp).toBeCloseTo(45);
    // raw 는 스탯도 치명타도 없다
    ctx.hit(e, { damage: 10, raw: true });
    expect(e.hp).toBeCloseTo(35);
    expect(player.damageDealt).toBeCloseTo(65);
  });

  it('치명타: 확률 1 이면 늘 터지고 critMult 가 곱해진다', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.dummy', 100, 0);
    const ctx = playerCtx(player);
    ctx.hit(e, { damage: 10 });
    expect(countFx(world, 'crit')).toBe(0);
    player.stats.setMods('t', [
      { stat: 'critChance', add: 1 },
      { stat: 'critMult', add: 1.5 },
    ]);
    ctx.hit(e, { damage: 10 });
    expect(e.hp).toBeCloseTo(60);
    expect(countFx(world, 'crit')).toBe(1);
    // critAdd 만으로도
    player.stats.clearMods('t');
    ctx.hit(e, { damage: 10, critAdd: 1 });
    expect(e.hp).toBeCloseTo(45);
  });

  it('치명타 확률 0.3 은 길게 보면 0.3 이다', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.tank', 100, 0);
    player.stats.setMods('t', [{ stat: 'critChance', add: 0.3 }]);
    const ctx = playerCtx(player);
    for (let i = 0; i < 2000; i++) ctx.hit(e, { damage: 1 });
    world.fx.length = 0;
    let crits = 0;
    for (let i = 0; i < 2000; i++) {
      ctx.hit(e, { damage: 1 });
      crits += countFx(world, 'crit');
      world.fx.length = 0;
    }
    expect(crits / 2000).toBeGreaterThan(0.26);
    expect(crits / 2000).toBeLessThan(0.34);
  });

  it('저항과 약점', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.tough', 100, 0);
    const ctx = playerCtx(player);
    ctx.hit(e, { damage: 20, element: 'fire' });
    expect(e.hp).toBe(90);
    ctx.hit(e, { damage: 20, element: 'frost' });
    expect(e.hp).toBe(60);
    ctx.hit(e, { damage: 20 });
    expect(e.hp).toBe(40);
  });

  it('대장닭·상태이상 걸린 닭에게 주는 피해 배율', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.dummy', 100, 0);
    player.stats.setMods('t', [
      { stat: 'dmgVsLeader', pct: 1 },
      { stat: 'dmgVsAfflicted', pct: 0.5 },
    ]);
    const ctx = playerCtx(player);
    ctx.hit(e, { damage: 10 });
    expect(e.hp).toBe(90);
    e.leader = true;
    ctx.hit(e, { damage: 10 });
    expect(e.hp).toBe(70);
    e.leader = false;
    ctx.applyStatus(e, { id: 'slow', power: 0.3, duration: 5 });
    ctx.hit(e, { damage: 10 });
    expect(e.hp).toBe(55);
  });

  it('넉백은 무게로 나뉘고, 방향을 주면 그쪽으로 민다', () => {
    const { world, player } = simWorld();
    const a = spawnTestEnemy(world, 't.dummy', 100, 0);
    const b = spawnTestEnemy(world, 't.tank', 100, 200);
    const ctx = playerCtx(player);
    ctx.hit(a, { damage: 1, knockback: 300 });
    ctx.hit(b, { damage: 1, knockback: 300, dirX: 0, dirY: -1 });
    expect(sim(a).kx).toBeCloseTo(300);
    expect(sim(a).ky).toBeCloseTo(0);
    expect(sim(b).kx).toBeCloseTo(0);
    expect(sim(b).ky).toBeCloseTo(-60);
    runTicks(world, 30);
    expect(a.x).toBeGreaterThan(110);
    ctx.knock(a, -1, 0, 600);
    expect(sim(a).kx).toBeLessThan(0);
  });

  it('쓰러뜨리면 처치가 기록되고 훅과 판 진행 층에 알린다', () => {
    const { world, player, log } = simWorld();
    giveCard(player, 't.echo');
    const e = spawnTestEnemy(world, 't.dummy', 100, 0);
    playerCtx(player).hit(e, { damage: 500 });
    expect(e.dead).toBe(true);
    expect(e.hp).toBe(0);
    expect(player.kills).toBe(1);
    expect(log.kills).toHaveLength(1);
    expect(log.kills[0]).toMatchObject({ defId: 't.dummy', usurp: 0, boss: false, source: { kind: 'weapon', id: 't.gun' } });
    expect(trace.count('echo.onKill')).toBe(1);
    expect(countFx(world, 'kill')).toBe(1);
    runTicks(world, 1);
    expect(world.enemies).toHaveLength(0);
    expect(world.getEnemy(e.id)).toBeNull();
    // 낟알이 떨어졌다
    expect(world.pickups.some((p) => p.kind === 'xp')).toBe(true);
  });

  it('등장 중인 닭은 맞지 않는다', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.dummy', 100, 0, { spawnT: 0.5 });
    playerCtx(player).hit(e, { damage: 50 });
    expect(e.hp).toBe(100);
    expect(playerCtx(player).hitCircle(100, 0, 50, { damage: 50 })).toBe(0);
    runTicks(world, 40);
    playerCtx(player).hit(e, { damage: 50 });
    expect(e.hp).toBe(50);
  });

  it('피 빨기는 준 피해만큼 회복한다', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.dummy', 100, 0);
    player.hp = 50;
    player.stats.setMods('t', [{ stat: 'lifesteal', add: 0.5 }]);
    playerCtx(player).hit(e, { damage: 20 });
    expect(player.hp).toBe(60);
  });
});

describe('훅과 noProc', () => {
  it('훅 안에서 낸 피해는 onHit 을 다시 부르지 않는다', () => {
    const { world, player } = simWorld();
    giveCard(player, 't.echo');
    const e = spawnTestEnemy(world, 't.dummy', 100, 0);
    playerCtx(player).hit(e, { damage: 10 });
    // 본 타격 10 + 메아리 1, onHit 은 한 번
    expect(e.hp).toBe(89);
    expect(trace.count('echo.onHit')).toBe(1);
  });

  it('noProc: true 면 onHit·onCrit 을 부르지 않는다', () => {
    const { world, player } = simWorld();
    giveCard(player, 't.echo');
    const e = spawnTestEnemy(world, 't.dummy', 100, 0);
    playerCtx(player).hit(e, { damage: 10, noProc: true, critAdd: 1 });
    expect(trace.count('echo.onHit')).toBe(0);
    expect(trace.count('echo.onCrit')).toBe(0);
    playerCtx(player).hit(e, { damage: 10, critAdd: 1 });
    expect(trace.count('echo.onHit')).toBe(1);
    expect(trace.count('echo.onCrit')).toBe(1);
  });

  it('modifyHit · modifyShot · modifyHurt 가 셈을 고친다', () => {
    const { world, player } = simWorld();
    giveCard(player, 't.tweak');
    const e = spawnTestEnemy(world, 't.dummy', 100, 0);
    playerCtx(player).hit(e, { damage: 10 });
    expect(e.hp).toBe(85);
    const shot = playerCtx(player).shoot({ proj: 't.shot', angle: 0, speed: 100, damage: 1 });
    expect(shot?.pierce).toBe(1);
    // raw 는 고치지 않는다
    const rawShot = playerCtx(player).shoot({ proj: 't.shot', angle: 0, speed: 100, damage: 1, raw: true });
    expect(rawShot?.pierce).toBe(0);
    player.iframes = 0;
    enemyCtx(world).hurtPlayersIn(null, player.x, player.y, 30, 20);
    expect(player.hp).toBe(90);
  });

  it('타격 사건에는 들어간 피해·치명타·쓰러짐이 적힌다', () => {
    const { world, player, log } = simWorld();
    const e = spawnTestEnemy(world, 't.dummy', 100, 0);
    playerCtx(player).hitCircle(100, 0, 40, { damage: 1000 });
    expect(log.kills).toHaveLength(1);
    expect(log.kills[0].maxHp).toBe(100);
    expect(player.damageDealt).toBe(100);
    expect(e.dead).toBe(true);
  });
});

describe('상태이상', () => {
  it('화상: 초당 피해, 다시 걸면 더 센 쪽', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.dummy', 100, 0);
    const ctx = playerCtx(player);
    ctx.applyStatus(e, { id: 'burn', power: 10, duration: 2 });
    expect(sim(e).afflicted & SB_BURN).toBeTruthy();
    expect(e.statuses.burn).toMatchObject({ power: 10, by: 0 });
    runTicks(world, 60);
    expect(e.hp).toBeCloseTo(90, 0);
    ctx.applyStatus(e, { id: 'burn', power: 4, duration: 3 });
    expect(e.statuses.burn?.power).toBe(10);
    runTicks(world, 200);
    expect(sim(e).afflicted & SB_BURN).toBe(0);
    // 3초쯤 탔다
    expect(e.hp).toBeGreaterThan(55);
    expect(e.hp).toBeLessThan(75);
    expect(countFx(world, 'statusBurn')).toBe(1);
  });

  it('중독: 중첩이 쌓인다 (최대 20)', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.tank', 100, 0);
    const ctx = playerCtx(player);
    for (let i = 0; i < 3; i++) ctx.applyStatus(e, { id: 'poison', power: 2, duration: 4 });
    expect(e.statuses.poison?.stacks).toBe(3);
    ctx.applyStatus(e, { id: 'poison', power: 2, duration: 4, stacks: 30 });
    expect(e.statuses.poison?.stacks).toBe(20);
    const hp = e.hp;
    runTicks(world, 60);
    // 2 × 20중첩 = 초당 40
    expect(hp - e.hp).toBeCloseTo(40, 0);
    expect(sim(e).afflicted & SB_POISON).toBeTruthy();
  });

  it('서리가 1 이 차면 빙결이 되고, 풀린 뒤 잠깐 서리에 면역이다', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.walker', 300, 0);
    const ctx = playerCtx(player);
    ctx.applyStatus(e, { id: 'chill', power: 0.5, duration: 4 });
    expect(sim(e).afflicted & SB_CHILL).toBeTruthy();
    // 서리는 느리게 한다
    expect(world.speedOf(sim(e))).toBeCloseTo(60 * 0.75);
    ctx.applyStatus(e, { id: 'chill', power: 0.5, duration: 4 });
    expect(sim(e).afflicted & SB_FREEZE).toBeTruthy();
    expect(sim(e).afflicted & SB_CHILL).toBe(0);
    const x = e.x;
    runTicks(world, 30);
    expect(e.x).toBe(x);
    expect(e.anim).toBe('stun');
    runTicks(world, 200);
    expect(sim(e).afflicted & SB_FREEZE).toBe(0);
    expect(e.x).toBeLessThan(x);
    ctx.applyStatus(e, { id: 'chill', power: 0.9, duration: 4 });
    expect(sim(e).afflicted & SB_CHILL).toBe(0);
  });

  it('감전: 맞을 때마다 가까운 닭에게 번진다 (남은 횟수만큼)', () => {
    const { world, player } = simWorld();
    const a = spawnTestEnemy(world, 't.dummy', 100, 0);
    const b = spawnTestEnemy(world, 't.dummy', 150, 0);
    const ctx = playerCtx(player);
    ctx.applyStatus(a, { id: 'shock', power: 0.5, duration: 5, stacks: 2 });
    runTicks(world, 1);
    ctx.hit(a, { damage: 20 });
    expect(a.hp).toBe(80);
    expect(b.hp).toBe(90);
    ctx.hit(a, { damage: 20 });
    expect(b.hp).toBe(80);
    // 횟수를 다 썼다
    ctx.hit(a, { damage: 20 });
    expect(b.hp).toBe(80);
    expect(countFx(world, 'chain')).toBe(2);
  });

  it('저주: 받는 피해가 는다', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.dummy', 100, 0);
    const ctx = playerCtx(player);
    ctx.applyStatus(e, { id: 'curse', power: 0.5, duration: 5 });
    ctx.hit(e, { damage: 10 });
    expect(e.hp).toBe(85);
  });

  it('기절: 움직이지도 공격하지도 못한다. 면역인 닭에게는 걸리지 않는다', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.walker', 300, 0);
    const tough = spawnTestEnemy(world, 't.tough', -300, 0);
    const ctx = playerCtx(player);
    ctx.applyStatus(e, { id: 'stun', power: 1, duration: 1 });
    ctx.applyStatus(tough, { id: 'stun', power: 1, duration: 1 });
    expect(sim(e).afflicted & SB_STUN).toBeTruthy();
    expect(sim(tough).afflicted).toBe(0);
    const x = e.x;
    runTicks(world, 50);
    expect(e.x).toBe(x);
    runTicks(world, 30);
    expect(e.x).toBeLessThan(x);
  });

  it('둔화: 속도가 준다 (최대 90%)', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.walker', 300, 0);
    const ctx = playerCtx(player);
    ctx.applyStatus(e, { id: 'slow', power: 0.5, duration: 2 });
    expect(sim(e).afflicted & SB_SLOW).toBeTruthy();
    expect(world.speedOf(sim(e))).toBeCloseTo(30);
    ctx.applyStatus(e, { id: 'slow', power: 5, duration: 2 });
    expect(world.speedOf(sim(e))).toBeCloseTo(6);
    runTicks(world, 130);
    expect(world.speedOf(sim(e))).toBeCloseTo(60);
  });

  it('확률: chance 0 은 걸리지 않고, statusChance 스탯이 더해진다. 위력과 지속에도 스탯이 곱해진다', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.tank', 100, 0);
    const ctx = playerCtx(player);
    for (let i = 0; i < 50; i++) ctx.hit(e, { damage: 1, status: [{ id: 'burn', power: 1, duration: 1, chance: 0 }] });
    expect(sim(e).afflicted).toBe(0);
    player.stats.setMods('t', [
      { stat: 'statusChance', add: 1 },
      { stat: 'statusPower', pct: 1 },
      { stat: 'duration', pct: 0.5 },
    ]);
    ctx.hit(e, { damage: 1, status: [{ id: 'burn', power: 3, duration: 2, chance: 0 }] });
    expect(e.statuses.burn?.power).toBe(6);
    expect(e.statuses.burn?.t).toBeCloseTo(3);
  });

  it('쓰러질 때 걸려 있던 상태이상이 처치 기록에 남는다', () => {
    const { world, player, log } = simWorld();
    const e = spawnTestEnemy(world, 't.dummy', 100, 0);
    applyStatus(world, sim(e), 'burn', 1, 5, 0, 0);
    applyStatus(world, sim(e), 'slow', 0.2, 5, 0, 0);
    playerCtx(player).hit(e, { damage: 999 });
    expect(log.kills[0].statuses).toEqual(['burn', 'slow']);
  });

  it('지속 피해로 쓰러뜨려도 건 사람의 처치다', () => {
    const { world, player, log } = simWorld();
    const e = spawnTestEnemy(world, 't.dummy', 100, 0);
    e.hp = 3;
    playerCtx(player).applyStatus(e, { id: 'burn', power: 20, duration: 3 });
    runTicks(world, 30);
    expect(e.dead).toBe(true);
    expect(log.kills).toHaveLength(1);
    expect(log.kills[0].source).toEqual({ kind: 'status', id: 'burn' });
    expect(player.kills).toBe(1);
  });
});

describe('닭 → 밤손님', () => {
  const hit = (world: Parameters<typeof hurtPlayer>[0], p: unknown, dmg: number, through = false): boolean =>
    hurtPlayer(world, p as SimPlayer, dmg, -1, 't.dummy', 0, -10, null, through);

  it('맞으면 체력이 깎이고 잠깐 무적이 된다', () => {
    const { world, player } = simWorld();
    player.iframes = 0;
    expect(hit(world, player, 30)).toBe(true);
    expect(player.hp).toBe(70);
    expect(player.damageTaken).toBe(30);
    expect(player.iframes).toBeCloseTo(0.6);
    expect(hit(world, player, 30)).toBe(false);
    expect(player.hp).toBe(70);
    expect(countFx(world, 'hurt')).toBe(1);
  });

  it('방어는 고정값을 빼고(최소 1), 보호막이 먼저 깎인다', () => {
    const { world, player } = simWorld();
    player.stats.setMods('t', [{ stat: 'armor', add: 8 }]);
    player.iframes = 0;
    hit(world, player, 30);
    expect(player.hp).toBe(78);
    player.iframes = 0;
    hit(world, player, 3);
    expect(player.hp).toBe(77);
    player.stats.clearMods('t');
    playerCtx(player).addShield(25);
    player.iframes = 0;
    hit(world, player, 40);
    expect(player.shield).toBe(0);
    expect(player.hp).toBe(62);
    expect(countFx(world, 'shieldBreak')).toBe(1);
  });

  it('흘리기는 0.6 을 넘지 않는다', () => {
    const { world, player } = simWorld();
    player.stats.setMods('t', [{ stat: 'evade', add: 5 }]);
    let got = 0;
    for (let i = 0; i < 400; i++) {
      player.iframes = 0;
      player.hp = 100;
      if (hit(world, player, 1)) got++;
    }
    expect(got / 400).toBeGreaterThan(0.3);
    expect(got / 400).toBeLessThan(0.5);
  });

  it('through 는 무적과 방어를 무시한다', () => {
    const { world, player } = simWorld();
    player.iframes = 5;
    player.stats.setMods('t', [{ stat: 'armor', add: 50 }]);
    expect(hit(world, player, 25, true)).toBe(true);
    expect(player.hp).toBe(75);
  });

  it('가시는 때린 닭에게 되돌려준다', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.walker', 4, 0);
    player.stats.setMods('t', [{ stat: 'thorns', add: 7 }]);
    player.iframes = 0;
    runTicks(world, 2);
    expect(player.hp).toBe(90);
    expect(e.hp).toBe(33);
  });

  it('체력이 다하면 쓰러지고, 혼자면 판이 끝난다', () => {
    const { world, player, log } = simWorld();
    player.iframes = 0;
    hit(world, player, 500);
    expect(player.downed).toBe(true);
    expect(player.hp).toBe(0);
    expect(log.downed).toEqual([0]);
    runTicks(world, 1);
    expect(log.wiped).toBe(true);
    expect(log.killedBy).toBe('t.dummy');
    expect(player.alive).toBe(false);
  });

  it('되살아나기가 남아 있으면 절반 체력으로 일어나고 둘레의 닭을 밀친다', () => {
    const { world, player, log } = simWorld();
    const e = spawnTestEnemy(world, 't.dummy', 60, 0);
    player.stats.setMods('t', [{ stat: 'revives', add: 1 }]);
    runTicks(world, 1);
    player.iframes = 0;
    hit(world, player, 500);
    expect(player.downed).toBe(false);
    expect(player.hp).toBe(50);
    expect(player.iframes).toBe(2);
    expect(log.counters.revives).toBe(1);
    expect(sim(e).afflicted & SB_STUN).toBeTruthy();
    expect(player.stats.get('revives')).toBe(0);
    player.iframes = 0;
    hit(world, player, 500);
    expect(player.downed).toBe(true);
  });

  it('밤손님의 화상·중독은 체력 1 을 남기고, 얼음은 둔화로 바뀐다', () => {
    const { world, player } = simWorld();
    player.iframes = 0;
    hurtPlayer(world, player as SimPlayer, 1, -1, null, 0, 0, [{ id: 'burn', power: 400, duration: 2 }], false);
    runTicks(world, 120);
    expect(player.hp).toBe(1);
    expect(player.downed).toBe(false);
    player.iframes = 0;
    player.hp = 100;
    hurtPlayer(world, player as SimPlayer, 1, -1, null, 0, 0, [{ id: 'freeze', power: 1, duration: 2 }], false);
    expect(player.statuses.some((s) => s.id === 'slow' && s.power === 0.35)).toBe(true);
  });

  it('위협 배율과 수식어 배율이 닭의 피해에 곱해진다', () => {
    const { world, player } = simWorld({ spec: { damageMul: 2 } });
    const e = spawnTestEnemy(world, 't.walker', 300, 0, { affixes: ['t.big'] });
    expect(world.threat).toBe(2);
    player.iframes = 0;
    enemyCtx(world).hurtPlayersIn(e, player.x, player.y, 20, 10);
    // 10 × 위협 2 × 수식어 1.5
    expect(player.hp).toBe(70);
  });
});
