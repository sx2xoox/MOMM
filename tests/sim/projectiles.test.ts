/** 투사체: 움직임 기본형 하나하나, 관통·튕김·벽·소품, 닭의 탄 */
import { describe, expect, it } from 'vitest';
import { DT } from '@/sim/types';
import type { Projectile } from '@/sim/types';
import type { SimProjectile, SimProp } from '@/sim/internal';
import { countFx, enemyCtx, playerCtx, runTicks, spawnTestEnemy } from '@/sim/testkit';
import type { World } from '@/sim';
import { simWorld, trace } from './_defs';

/** (0, 0) 에서 오른쪽으로 한 발 */
function fire(world: World, proj: string, over: Record<string, unknown> = {}): Projectile {
  const ctx = playerCtx(world.players[0]);
  const p = ctx.shoot({ proj, x: 0, y: 0, angle: 0, speed: 200, damage: 10, life: 5, ...over });
  if (p === null) throw new Error('탄이 나오지 않았다');
  return p;
}

describe('움직임 기본형', () => {
  it('linear (motion 을 적지 않아도 곧게 간다)', () => {
    const { world } = simWorld();
    const a = fire(world, 't.shot');
    const b = fire(world, 't.plain', { angle: Math.PI / 2 });
    runTicks(world, 60);
    expect(a.x).toBeCloseTo(200, 3);
    expect(a.y).toBeCloseTo(0, 6);
    expect(b.x).toBeCloseTo(0, 6);
    expect(b.y).toBeCloseTo(200, 3);
    expect(a.age).toBeCloseTo(1, 6);
    expect(a.px).toBeCloseTo(a.x - 200 * DT, 6);
  });

  it('accel: 빨라지다 max 에서 멈추고, 느려지다 min 에서 멈춘다', () => {
    const { world } = simWorld();
    const a = fire(world, 't.accel', { speed: 100 });
    const b = fire(world, 't.brake', { speed: 300, angle: Math.PI });
    runTicks(world, 30);
    expect(a.speed).toBeCloseTo(400, 3);
    runTicks(world, 30);
    expect(a.speed).toBe(500);
    expect(b.speed).toBe(50);
    expect(a.x).toBeGreaterThan(100);
    expect(b.x).toBeLessThan(-50);
  });

  it('curve: 초당 turn 만큼 휜다. args[0] 이 있으면 그 값으로', () => {
    const { world } = simWorld();
    const a = fire(world, 't.curve');
    const b = fire(world, 't.curve', { args: [-1] });
    runTicks(world, 30);
    expect(a.angle).toBeCloseTo(1, 6);
    expect(b.angle).toBeCloseTo(-0.5, 6);
    expect(a.y).toBeGreaterThan(0);
    expect(b.y).toBeLessThan(0);
  });

  it('sine: 기준선을 따라가며 amp 만큼 좌우로 흔들린다', () => {
    const { world } = simWorld();
    const p = fire(world, 't.sine');
    let min = 0;
    let max = 0;
    for (let i = 0; i < 60; i++) {
      runTicks(world, 1);
      min = Math.min(min, p.y);
      max = Math.max(max, p.y);
    }
    expect(p.x).toBeCloseTo(200, 3);
    expect(max).toBeGreaterThan(28);
    expect(max).toBeLessThanOrEqual(30.001);
    expect(min).toBeLessThan(-28);
  });

  it('homing: delay 뒤부터 가까운 닭 쪽으로 돌아 맞힌다', () => {
    const { world } = simWorld();
    const e = spawnTestEnemy(world, 't.dummy', 150, 200);
    const p = fire(world, 't.homing');
    runTicks(world, 5);
    expect(p.angle).toBe(0);
    runTicks(world, 120);
    expect(e.hp).toBe(90);
    expect(p.dead).toBe(true);
  });

  it('lob: airtime 뒤 (tx, ty) 에 떨어지고, 날아가는 동안은 맞지 않는다', () => {
    const { world } = simWorld();
    const mid = spawnTestEnemy(world, 't.dummy', 100, 0);
    const far = spawnTestEnemy(world, 't.dummy', 200, 0);
    const p = fire(world, 't.lob', { tx: 200, ty: 0 });
    runTicks(world, 24);
    expect(p.z).toBeGreaterThan(20);
    expect(p.x).toBeCloseTo(100, 0);
    expect(mid.hp).toBe(100);
    runTicks(world, 30);
    expect(trace.count('lob.land')).toBe(1);
    expect(far.hp).toBe(90);
    expect(mid.hp).toBe(100);
    expect(world.projectiles).toHaveLength(0);
  });

  it('lob: 떨어질 자리를 안 주면 range 만큼 앞에 떨어진다', () => {
    const { world } = simWorld();
    const p = fire(world, 't.lob', { range: 300, life: undefined });
    expect(p.tx).toBeCloseTo(300);
    expect(p.ty).toBeCloseTo(0);
  });

  it('orbit: 주인 둘레를 돈다. 주인이 움직이면 따라간다', () => {
    const { world, player } = simWorld();
    const p = fire(world, 't.orbit', { args: [Math.PI] });
    runTicks(world, 1);
    expect(Math.hypot(p.x - player.x, p.y - player.y)).toBeCloseTo(60, 6);
    expect(p.x).toBeLessThan(-55);
    runTicks(world, 60, { mx: 1 });
    expect(player.x).toBeGreaterThan(150);
    expect(Math.hypot(p.x - player.x, p.y - player.y)).toBeCloseTo(60, 6);
  });

  it('orbit: 같은 닭을 0.25초마다 다시 때리고, 관통 수를 쓰지 않는다', () => {
    const { world } = simWorld();
    const e = spawnTestEnemy(world, 't.tank', 60, 0);
    const p = fire(world, 't.orbit', { life: 10 });
    // 닭이 궤도 위에 있으니 한 바퀴(약 1.57초)에 한 번 지나간다
    runTicks(world, 60 * 5);
    expect(p.dead).toBe(false);
    const hits = (100000 - e.hp) / 10;
    expect(hits).toBeGreaterThanOrEqual(3);
    expect(hits).toBeLessThanOrEqual(8);
  });

  it('boomerang: 나갔다가 주인에게 돌아와 사라진다', () => {
    const { world } = simWorld();
    const p = fire(world, 't.boomerang', { speed: 400, life: 0.5 });
    let far = 0;
    for (let i = 0; i < 40; i++) {
      runTicks(world, 1);
      far = Math.max(far, p.x);
    }
    expect(far).toBeGreaterThan(60);
    runTicks(world, 80);
    expect(p.dead).toBe(true);
    expect(world.projectiles).toHaveLength(0);
  });

  it('hang: hold 초 동안 멎었다가 then 속도로 간다', () => {
    const { world } = simWorld();
    const p = fire(world, 't.hang');
    runTicks(world, 16);
    expect(p.speed).toBe(0);
    const x = p.x;
    runTicks(world, 3);
    expect(p.speed).toBe(400);
    expect(p.x).toBeGreaterThan(x);
  });

  it('drag: 느려지다 멈추고, 수명이 다할 때까지 남는다', () => {
    const { world } = simWorld();
    const p = fire(world, 't.drag', { life: 4 });
    runTicks(world, 180);
    expect(p.speed).toBe(0);
    expect(p.dead).toBe(false);
    // 200 / 3 ≈ 66 쯤에서 멈춘다
    expect(p.x).toBeGreaterThan(55);
    expect(p.x).toBeLessThan(70);
    runTicks(world, 70);
    expect(world.projectiles).toHaveLength(0);
  });

  it('update: 정의가 직접 방향을 고칠 수 있다', () => {
    const { world } = simWorld();
    const p = fire(world, 't.custom');
    runTicks(world, 60);
    // 0.5초쯤(한 틱 오차) 오른쪽으로 가다 아래로 꺾었다
    expect(p.x).toBeGreaterThan(99);
    expect(p.x).toBeLessThan(105);
    expect(p.y).toBeGreaterThan(95);
    expect(p.y).toBeLessThan(101);
  });
});

describe('밤손님의 탄', () => {
  it('스탯이 곱해진다: 피해·속도·사거리·관통·튕김·크기', () => {
    const { world, player } = simWorld();
    player.stats.setMods('t', [
      { stat: 'damage', pct: 1 },
      { stat: 'projSpeed', pct: 0.5 },
      { stat: 'range', pct: 1 },
      { stat: 'pierce', add: 2 },
      { stat: 'bounce', add: 1 },
      { stat: 'area', pct: 3 },
    ]);
    const p = playerCtx(player).shoot({ proj: 't.shot', angle: 0, speed: 200, damage: 10, range: 300 })!;
    expect(p.damage).toBe(20);
    expect(p.speed).toBe(300);
    expect(p.life).toBeCloseTo(2);
    expect(p.pierce).toBe(2);
    expect(p.bounce).toBe(1);
    expect(p.radius).toBeCloseTo(8);
    const raw = playerCtx(player).shoot({ proj: 't.shot', angle: 0, speed: 200, damage: 10, range: 300, raw: true })!;
    expect(raw.damage).toBe(10);
    expect(raw.speed).toBe(200);
    expect(raw.pierce).toBe(0);
  });

  it('맞히면 사라지고, 관통 수만큼 더 꿰뚫는다', () => {
    const { world } = simWorld();
    const es = [100, 140, 180].map((x) => spawnTestEnemy(world, 't.dummy', x, 0));
    fire(world, 't.shot', { pierce: 1 });
    runTicks(world, 90);
    expect(es.map((e) => e.hp)).toEqual([90, 90, 100]);
    expect(world.projectiles).toHaveLength(0);
  });

  it('같은 닭을 두 번 때리지 않는다', () => {
    const { world } = simWorld();
    const e = spawnTestEnemy(world, 't.dummy', 100, 0);
    fire(world, 't.shot', { pierce: 5, speed: 60 });
    runTicks(world, 180);
    expect(e.hp).toBe(90);
  });

  it('빠른 탄도 작은 닭을 건너뛰지 않는다', () => {
    const { world } = simWorld();
    const e = spawnTestEnemy(world, 't.chick', 203, 0);
    fire(world, 't.shot', { speed: 1800, damage: 1 });
    runTicks(world, 20);
    expect(e.hp).toBe(4);
  });

  it('벽에 닿으면 사라지고, 튕김이 있으면 튕긴다', () => {
    const { world } = simWorld();
    const a = fire(world, 't.shot', { speed: 800 });
    const b = fire(world, 't.shot', { speed: 800, bounce: 1, angle: 0.3 });
    runTicks(world, 55);
    expect(a.dead).toBe(true);
    expect(b.dead).toBe(false);
    expect(Math.cos(b.angle)).toBeLessThan(0);
    expect(b.bounce).toBe(0);
    expect(countFx(world, 'wallHit')).toBeGreaterThanOrEqual(2);
    runTicks(world, 200);
    expect(world.projectiles).toHaveLength(0);
  });

  it('수명이 다하면 onExpire, 맞히면 onHit 이 불린다', () => {
    const { world } = simWorld();
    spawnTestEnemy(world, 't.dummy', 60, 0);
    fire(world, 't.custom', { life: 2 });
    fire(world, 't.custom', { life: 0.3, angle: Math.PI });
    runTicks(world, 40);
    expect(trace.count('custom.hit')).toBe(1);
    expect(trace.count('custom.expire')).toBe(2);
  });

  it('단단한 소품에 막히고, 부서지는 소품은 부순다', () => {
    const { world, log } = simWorld({ props: true, spec: { biomeId: 't.cluttered', seed: 5 } });
    const crate = world.props.find((p) => p.defId === 't.crate') as SimProp;
    const wall = world.props.find((p) => p.defId === 't.wall') as SimProp;
    expect(crate).toBeDefined();
    expect(wall).toBeDefined();
    const ctx = playerCtx(world.players[0]);
    const at = (t: SimProp, d: number): { x: number; y: number; angle: number } => ({ x: t.x - d, y: t.y, angle: 0 });
    ctx.shoot({ proj: 't.shot', ...at(wall, 70), speed: 300, damage: 50, life: 2, raw: true });
    runTicks(world, 30);
    expect(world.projectiles).toHaveLength(0);
    expect(wall.dead).toBe(false);
    ctx.shoot({ proj: 't.shot', ...at(crate, 40), speed: 300, damage: 50, life: 2, raw: true });
    runTicks(world, 30);
    expect(crate.dead).toBe(true);
    expect(countFx(world, 'propBreak')).toBe(1);
    // 엽전이 떨어졌다 (drop chance 1)
    runTicks(world, 5);
    expect(world.pickups.some((p) => p.kind === 'coin') || log.coins > 0).toBe(true);
  });

  it('volley: 부채꼴로 퍼지고 multishot 이 더해진다', () => {
    const { world, player } = simWorld();
    player.stats.setMods('t', [{ stat: 'multishot', add: 2 }]);
    const ctx = playerCtx(player);
    ctx.volley({ proj: 't.shot', angle: 0, speed: 200, damage: 1, count: 3, spread: 1 });
    expect(world.projectiles).toHaveLength(5);
    const angles = world.projectiles.map((p) => p.angle).sort((a, b) => a - b);
    expect(angles[0]).toBeCloseTo(-0.5);
    expect(angles[4]).toBeCloseTo(0.5);
    ctx.volley({ proj: 't.shot', angle: 0, speed: 200, damage: 1, count: 2, fixedCount: true });
    expect(world.projectiles).toHaveLength(7);
    // spread 가 없으면 나란히
    const pair = world.projectiles.slice(5);
    expect(pair[0].angle).toBe(0);
    expect(Math.abs(pair[0].y - pair[1].y)).toBeCloseTo(9);
    expect(countFx(world, 'muzzle')).toBe(2);
  });

  it('탄 객체는 풀에서 다시 쓴다', () => {
    const { world } = simWorld();
    const a = fire(world, 't.shot', { life: 0.1 });
    runTicks(world, 10);
    expect(world.projectiles).toHaveLength(0);
    const b = fire(world, 't.shot');
    expect(b).toBe(a);
    expect(b.age).toBe(0);
    expect(b.dead).toBe(false);
    expect((b as SimProjectile).hitIds).toHaveLength(0);
  });

  it('한도를 넘으면 가장 오래된 닭의 탄부터 치운다', () => {
    const { world } = simWorld();
    world.maxProjectiles = 10;
    const e = spawnTestEnemy(world, 't.dummy', 300, 0);
    for (let i = 0; i < 6; i++) enemyCtx(world).shoot(e, { proj: 't.eb', angle: Math.PI / 2, speed: 10, damage: 1, life: 9 });
    for (let i = 0; i < 8; i++) fire(world, 't.shot', { angle: -Math.PI / 2, speed: 10 });
    expect(world.liveProjectiles).toBe(10);
    expect(world.projectiles.filter((p) => !p.dead && p.team === 0)).toHaveLength(8);
  });
});

describe('닭의 탄', () => {
  it('밤손님의 피격 원에 닿으면 피해를 주고 사라진다. 피해에는 위협 배율이 곱해진다', () => {
    const { world, player } = simWorld({ spec: { damageMul: 1.5 } });
    const e = spawnTestEnemy(world, 't.dummy', 200, 0);
    runTicks(world, 61);
    enemyCtx(world).shoot(e, { proj: 't.eb', angle: Math.PI, speed: 300, damage: 10 });
    const b = world.projectiles[0];
    // 적은 그대로의 기본 피해가 남는다 (배율은 맞는 순간에)
    expect(b.damage).toBe(10);
    runTicks(world, 60);
    expect(player.hp).toBe(85);
    expect(world.projectiles).toHaveLength(0);
    expect((player as unknown as { lastAttacker: string }).lastAttacker).toBe('t.dummy');
  });

  it('몸에는 스쳐도 피격 원 밖이면 맞지 않는다', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.dummy', 200, 11);
    runTicks(world, 61);
    // 탄 반지름 5 + 피격 반지름 5 = 10 < 11
    enemyCtx(world).shoot(e, { proj: 't.eb', x: 200, y: 11, angle: Math.PI, speed: 300, damage: 10 });
    runTicks(world, 80);
    expect(player.hp).toBe(100);
  });

  it('회피 중(무적)에는 지나간다', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.dummy', 200, 0);
    runTicks(world, 61);
    enemyCtx(world).shoot(e, { proj: 't.eb', x: 60, y: 0, angle: Math.PI, speed: 300, damage: 10 });
    runTicks(world, 8);
    runTicks(world, 1, { dash: true, mx: 0, my: 1 });
    runTicks(world, 30);
    expect(player.hp).toBe(100);
  });

  it('던진 알은 떨어져서 터진다 (onExpireEnemy). 피해는 한 번만 배율을 탄다', () => {
    const { world, player } = simWorld({ spec: { damageMul: 2 } });
    const e = spawnTestEnemy(world, 't.dummy', 200, 0);
    runTicks(world, 61);
    enemyCtx(world).shoot(e, { proj: 't.eegg', angle: Math.PI, speed: 0, damage: 10, tx: player.x + 20, ty: player.y });
    runTicks(world, 30);
    expect(player.hp).toBe(100);
    runTicks(world, 10);
    expect(trace.count('eegg.land')).toBe(1);
    expect(player.hp).toBe(80);
  });

  it('목표를 이루면 닭의 탄은 사라진다', () => {
    const { world } = simWorld({ idle: false, spec: { objective: 'survive' } });
    const e = spawnTestEnemy(world, 't.dummy', 300, 0);
    enemyCtx(world).shoot(e, { proj: 't.eb', angle: 0, speed: 5, damage: 1, life: 99 });
    world.director!.surviveT = 0.5;
    runTicks(world, 40, {}, () => world.combat.cleared);
    expect(world.combat.cleared).toBe(true);
    expect(world.projectiles.filter((p) => !p.dead && p.team === 1)).toHaveLength(0);
  });
});
