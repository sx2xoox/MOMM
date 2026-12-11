/** 밤손님: 걸음·회피·연장·재주·고유 재주·부축, 그리고 그때마다 불리는 훅 */
import { describe, expect, it } from 'vitest';
import { giveCard, giveSkill, MIN_CHARGE, upgradeSkill } from '@/sim';
import { addPlayerStatus, hurtPlayer } from '@/sim/damage';
import type { SimPlayer } from '@/sim/internal';
import { countFx, playerCtx, runTicks, spawnTestEnemy, testSpec } from '@/sim/testkit';
import { simWorld, trace } from './_defs';

const sim = (p: unknown): SimPlayer => p as SimPlayer;

describe('걸음', () => {
  it('0.08초 만에 제 속도가 붙고, 떼면 0.06초 만에 선다', () => {
    const { world, player } = simWorld();
    runTicks(world, 3, { mx: 1 });
    expect(player.vx).toBeGreaterThan(100);
    expect(player.vx).toBeLessThan(200);
    runTicks(world, 3, { mx: 1 });
    expect(player.vx).toBeCloseTo(200);
    runTicks(world, 54, { mx: 1 });
    // 1초에 200, 속도가 붙는 동안만큼 덜 간다
    expect(player.x).toBeGreaterThan(185);
    expect(player.x).toBeLessThanOrEqual(200);
    runTicks(world, 5);
    expect(player.vx).toBe(0);
    const stopped = player.x;
    runTicks(world, 30);
    expect(player.x).toBe(stopped);
  });

  it('대각선으로도 같은 속도다', () => {
    const { world, player } = simWorld();
    runTicks(world, 20, { mx: 1, my: 1 });
    expect(Math.hypot(player.vx, player.vy)).toBeCloseTo(200);
    expect(player.vx).toBeCloseTo(player.vy);
  });

  it('moveSpeed 스탯과 둔화가 곱해진다 (둔화는 80% 까지)', () => {
    const { world, player } = simWorld();
    player.stats.setMods('t', [{ stat: 'moveSpeed', pct: 0.5 }]);
    runTicks(world, 20, { mx: 1 });
    expect(player.vx).toBeCloseTo(300);
    addPlayerStatus(sim(player), 'slow', 0.5, 10);
    runTicks(world, 20, { mx: 1 });
    expect(player.vx).toBeCloseTo(150);
    addPlayerStatus(sim(player), 'slow', 0.99, 10);
    runTicks(world, 20, { mx: 1 });
    expect(player.vx).toBeCloseTo(60);
  });

  it('싸움터 밖으로 나가지 못한다', () => {
    const { world, player } = simWorld();
    runTicks(world, 400, { mx: 1, my: -1 });
    expect(player.x).toBeCloseTo(world.arena.w / 2 - player.radius);
    expect(player.y).toBeCloseTo(-world.arena.h / 2 + player.radius);
  });

  it('조준 각도를 따라 몸을 돌린다', () => {
    const { world, player } = simWorld();
    runTicks(world, 1, { aim: Math.PI });
    expect(player.aim).toBeCloseTo(Math.PI);
    expect(player.facing).toBe(-1);
    runTicks(world, 1, { aim: 0.3 });
    expect(player.facing).toBe(1);
  });
});

describe('회피', () => {
  it('정해진 거리를 정해진 시간에 가고, 그동안 맞지 않는다', () => {
    const { world, player } = simWorld();
    const p = sim(player);
    p.iframes = 0;
    runTicks(world, 1, { dash: true });
    expect(p.dashT).toBeGreaterThan(0);
    expect(p.iframes).toBeCloseTo(0.3);
    expect(p.dashCharges).toBe(1);
    expect(hurtPlayer(world, p, 10, -1, null, 0, 0, null, false)).toBe(false);
    runTicks(world, 11);
    // dist 120, time 0.2 → 열두 틱에 120
    expect(p.dashT).toBe(0);
    expect(p.x).toBeCloseTo(120, 3);
    expect(p.y).toBeCloseTo(0);
    expect(countFx(world, 'dash')).toBe(1);
    expect(countFx(world, 'dashEnd')).toBe(1);
    // 끝나면 걷던 속도에서 미끄러지다 선다
    runTicks(world, 8);
    expect(p.vx).toBe(0);
    expect(p.x).toBeLessThan(130);
  });

  it('걷던 쪽으로 구르고, 서 있으면 겨눈 쪽으로 구른다', () => {
    const a = simWorld();
    runTicks(a.world, 1, { dash: true, my: 1 });
    runTicks(a.world, 11, { my: 1 });
    expect(a.player.y).toBeCloseTo(120, 3);
    expect(a.player.x).toBeCloseTo(0);
    const b = simWorld();
    runTicks(b.world, 1, { dash: true, aim: Math.PI });
    runTicks(b.world, 11, { aim: Math.PI });
    expect(b.player.x).toBeCloseTo(-120, 3);
  });

  it('횟수만큼 쓰고, 하나씩 다시 찬다 (dashCooldown · dashCharges 스탯)', () => {
    const { world, player } = simWorld();
    const p = sim(player);
    expect(p.dashMax).toBe(2);
    runTicks(world, 1, { dash: true });
    runTicks(world, 13);
    runTicks(world, 1, { dash: true });
    expect(p.dashCharges).toBe(0);
    runTicks(world, 13);
    runTicks(world, 1, { dash: true });
    expect(countFx(world, 'dash')).toBe(2);
    // 첫 회피로부터 1초 남짓이면 하나, 2초 남짓이면 둘 다 찬다
    runTicks(world, 36);
    expect(p.dashCharges).toBe(1);
    runTicks(world, 62);
    expect(p.dashCharges).toBe(2);
    expect(p.dashRecharge).toBe(0);

    player.stats.setMods('t', [
      { stat: 'dashCooldown', pct: -0.5 },
      { stat: 'dashCharges', add: 1 },
    ]);
    runTicks(world, 1);
    expect(p.dashMax).toBe(3);
    // 늘어난 칸은 비어 있다가 0.5초 만에 찬다
    expect(p.dashCharges).toBe(2);
    runTicks(world, 32);
    expect(p.dashCharges).toBe(3);
  });
});

describe('연장', () => {
  it('누르고 있으면 rate 대로 나간다', () => {
    const { world, player } = simWorld();
    runTicks(world, 60);
    expect(player.weapon.shots).toBe(0);
    runTicks(world, 600, { fire: true });
    // 초당 4발 × 10초
    expect(player.weapon.shots).toBeGreaterThanOrEqual(39);
    expect(player.weapon.shots).toBeLessThanOrEqual(41);
    expect(trace.count('gun.fire')).toBe(player.weapon.shots);
    expect(world.fx.some((f) => f.kind === 'sfx' && f.str === 't.gun')).toBe(true);
  });

  it('fireRate 스탯이 곱해진다', () => {
    const { world, player } = simWorld();
    player.stats.setMods('t', [{ stat: 'fireRate', pct: 1 }]);
    runTicks(world, 600, { fire: true });
    expect(player.weapon.shots).toBeGreaterThanOrEqual(78);
    expect(player.weapon.shots).toBeLessThanOrEqual(80);
  });

  it('겨눈 쪽으로, 총구에서 나간다', () => {
    const { world, player } = simWorld();
    runTicks(world, 16, { fire: true, aim: Math.PI / 2 });
    expect(world.projectiles.length).toBe(1);
    const shot = world.projectiles[0];
    expect(shot.angle).toBeCloseTo(Math.PI / 2);
    expect(shot.y).toBeGreaterThan(player.y + 10);
    expect(shot.x).toBeCloseTo(player.x);
    // 시험총: 8 + 2 × 단계
    expect(shot.damage).toBe(10);
  });

  it('모으는 연장: 뗄 때 나가고, 모은 만큼이 weapon.charge 에 적힌다', () => {
    const { world, player } = simWorld({ weaponId: 't.bow' });
    const p = sim(player);
    p.weapon.cd = 0;
    runTicks(world, 15, { fire: true });
    expect(p.weapon.charge).toBeCloseTo(0.5);
    expect(p.weapon.shots).toBe(0);
    runTicks(world, 1);
    expect(trace.events).toContain('bow.fire:0.50');
    expect(p.weapon.charge).toBe(0);
    // 쏜 뒤에는 rate 만큼 쉰다: 그동안은 모이지 않는다
    runTicks(world, 10, { fire: true });
    expect(p.weapon.charge).toBe(0);
    runTicks(world, 20);
    // 끝까지 모으면 1 에서 멈춘다
    runTicks(world, 90, { fire: true });
    expect(p.weapon.charge).toBe(1);
    runTicks(world, 1);
    expect(trace.events).toContain('bow.fire:1.00');
    // 살짝만 눌러도 MIN_CHARGE 는 모인 것으로 친다
    runTicks(world, 40);
    runTicks(world, 1, { fire: true });
    runTicks(world, 1);
    expect(trace.events).toContain(`bow.fire:${MIN_CHARGE.toFixed(2)}`);
    expect(p.weapon.shots).toBe(3);
  });
});

describe('재주', () => {
  it('겨눌 닭이 있을 때만 저절로 나가고, cooldown 마다 되풀이한다', () => {
    const { world, player } = simWorld();
    expect(giveSkill(player, 't.pulse')).toBe(true);
    expect(trace.count('pulse.enter')).toBe(1);
    runTicks(world, 300);
    expect(trace.count('pulse.cast')).toBe(0);
    const e = spawnTestEnemy(world, 't.dummy', 60, 0);
    runTicks(world, 2);
    expect(trace.count('pulse.cast')).toBe(1);
    expect(e.hp).toBe(95);
    runTicks(world, 110);
    expect(trace.count('pulse.cast')).toBe(1);
    runTicks(world, 15);
    expect(trace.count('pulse.cast')).toBe(2);
    // 단계가 오르면 ctx.level 이 따라 오른다
    upgradeSkill(player, 't.pulse');
    runTicks(world, 125);
    expect(trace.count('pulse.cast')).toBe(3);
    expect(e.hp).toBe(80);
  });

  it('skillHaste 는 재주와 고유 재주의 쉬는 시간을 줄인다', () => {
    const { world, player } = simWorld();
    player.stats.setMods('t', [{ stat: 'skillHaste', add: 1 }]);
    giveSkill(player, 't.pulse');
    spawnTestEnemy(world, 't.tank', 60, 0);
    runTicks(world, 60);
    const before = trace.count('pulse.cast');
    runTicks(world, 300);
    // 2초 → 1초
    expect(trace.count('pulse.cast') - before).toBeGreaterThanOrEqual(4);
    expect(trace.count('pulse.cast') - before).toBeLessThanOrEqual(5);
    expect(player.skills[0].maxCd).toBeCloseTo(1);
    runTicks(world, 1, { skill: true });
    expect(player.activeMaxCd).toBeCloseTo(2.5);
  });

  it('cooldown 0 인 재주는 update 만 돈다 (ctx.every 로 주기를 잰다)', () => {
    const { world, player } = simWorld();
    giveSkill(player, 't.aura');
    runTicks(world, 180);
    // 0.5초마다: 처음 불린 때부터 센다
    expect(trace.count('aura.tick')).toBe(5);
  });

  it('고유 재주: 누르면 나가고, 쉬는 동안은 눌러도 나가지 않는다', () => {
    const { world, player } = simWorld();
    runTicks(world, 1, { skill: true });
    expect(trace.count('char.active')).toBe(1);
    expect(player.shield).toBe(20);
    expect(player.activeCd).toBeCloseTo(5);
    runTicks(world, 200, { skill: true });
    expect(trace.count('char.active')).toBe(1);
    runTicks(world, 110, { skill: true });
    expect(trace.count('char.active')).toBe(2);
    expect(player.shield).toBe(40);
  });

  it('refund 는 쉬는 시간을 돌려준다', () => {
    const { world, player } = simWorld();
    giveSkill(player, 't.pulse');
    const ctx = playerCtx(player);
    runTicks(world, 1, { skill: true });
    const skill = player.skills[0];
    skill.cd = 1.5;
    ctx.refund(1, 't.pulse');
    expect(skill.cd).toBeCloseTo(0.5);
    expect(player.activeCd).toBeCloseTo(5);
    ctx.refund(2);
    expect(skill.cd).toBe(0);
    expect(player.activeCd).toBeCloseTo(3);
  });
});

describe('부축', () => {
  it('쓰러진 동료 곁에 3초 서 있으면 50% 체력으로 일어난다', () => {
    const { world, log } = simWorld({ players: 2 });
    const [a, b] = world.players;
    hurtPlayer(world, b, 9999, -1, null, b.x, b.y, null, true);
    expect(b.downed).toBe(true);
    expect(b.alive).toBe(true);
    expect(log.downed).toEqual([1]);
    runTicks(world, 30);
    expect(log.wiped).toBe(false);
    // 멀리 있으면 차지 않는다
    a.x = b.x + 200;
    runTicks(world, 60);
    expect(b.revive).toBe(0);
    a.x = b.x + 30;
    a.y = b.y;
    runTicks(world, 90);
    expect(b.revive).toBeCloseTo(0.5, 1);
    // 떠나면 도로 줄어든다
    a.x = b.x + 200;
    runTicks(world, 30);
    expect(b.revive).toBeLessThan(0.4);
    a.x = b.x + 30;
    const took = runTicks(world, 200, undefined, () => !b.downed);
    expect(took).toBeLessThan(180);
    expect(b.downed).toBe(false);
    expect(b.hp).toBe(50);
    expect(b.iframes).toBe(2);
    expect(countFx(world, 'revive')).toBe(1);
  });

  it('쓰러진 밤손님은 움직이지도 쏘지도 못하고, 모두 쓰러지면 판이 끝난다', () => {
    const { world, log } = simWorld({ players: 2 });
    const [a, b] = world.players;
    hurtPlayer(world, b, 9999, -1, 't.walker', b.x, b.y, null, true);
    const at = b.x;
    runTicks(world, 60, { mx: 1, fire: true });
    expect(b.x).toBe(at);
    expect(b.weapon.shots).toBe(0);
    expect(a.weapon.shots).toBeGreaterThan(0);
    hurtPlayer(world, a, 9999, -1, 't.walker', a.x, a.y, null, true);
    runTicks(world, 1);
    expect(log.wiped).toBe(true);
    expect(log.killedBy).toBe('t.walker');
    expect(world.inCombat).toBe(false);
  });
});

describe('훅', () => {
  it('회피·발사·재주·고유 재주·피격·회복·단계 오름에 맞춰 불린다', () => {
    const { world, player } = simWorld();
    const p = sim(player);
    giveCard(player, 't.echo');
    giveSkill(player, 't.pulse');
    expect(trace.count('echo.acquire')).toBe(1);
    spawnTestEnemy(world, 't.tank', 300, 300);
    p.iframes = 0;
    runTicks(world, 1, { dash: true, skill: true });
    expect(trace.count('echo.onDash')).toBe(1);
    expect(trace.count('echo.onActive')).toBe(1);
    runTicks(world, 12);
    expect(trace.count('echo.onDashEnd')).toBe(1);
    runTicks(world, 60, { fire: true });
    expect(trace.count('echo.onFire')).toBe(player.weapon.shots);
    expect(trace.count('echo.onFire')).toBeGreaterThan(0);
    expect(trace.count('echo.onSkill')).toBe(trace.count('pulse.cast'));
    expect(trace.count('echo.onSkill')).toBeGreaterThan(0);

    // 고유 재주가 두른 보호막 20 이 먼저 깎인다
    p.iframes = 0;
    hurtPlayer(world, p, 50, -1, null, 0, 0, null, false);
    expect(trace.count('echo.onHurt')).toBe(1);
    expect(player.hp).toBe(70);
    playerCtx(player).heal(10);
    expect(trace.count('echo.onHeal')).toBe(1);
    expect(player.hp).toBe(80);
    // 가득 찼으면 회복도, 훅도 없다
    playerCtx(player).heal(100);
    playerCtx(player).heal(100);
    expect(player.hp).toBe(100);
    expect(trace.count('echo.onHeal')).toBe(2);

    world.levelUp(4);
    expect(player.level).toBe(4);
    expect(trace.count('echo.onLevelUp')).toBe(1);
    expect(countFx(world, 'levelUp')).toBe(1);
  });

  it('길목에 들어설 때: onNodeEnter 가 불리고 mem 은 비워지고 counter 는 남는다', () => {
    const { world, player } = simWorld();
    giveCard(player, 't.echo');
    giveSkill(player, 't.pulse');
    const ctx = playerCtx(player);
    ctx.mem.seen = 3;
    expect(ctx.counter('shots', 2)).toBe(2);
    expect(ctx.counter('shots', 3)).toBe(5);
    expect(ctx.every('beat', 1)).toBe(false);
    trace.reset();
    world.beginCombat(testSpec({ biomeId: 't.yard', nodeIndex: 1, seed: 9 }));
    expect(trace.count('echo.enter')).toBe(1);
    expect(trace.count('pulse.enter')).toBe(1);
    expect(ctx.mem.seen).toBeUndefined();
    expect(ctx.counter('shots')).toBe(5);
    // 주기 시계도 새로 센다
    expect(ctx.every('beat', 1)).toBe(false);
    expect(world.time).toBe(0);
    expect(player.x).toBe(0);
  });
});
