/** 닭: 걸음새 기본형, 공격 기본형(전조가 먼저다), 탄막 무늬, 수식어, 닭 쪽 손잡이(EnemyCtx) */
import { describe, expect, it } from 'vitest';
import { MIN_WINDUP } from '@/sim';
import { applyStatus } from '@/sim/damage';
import { SB_STUN, ST_EXEC, ST_MOVE, ST_RECOVER, ST_WINDUP } from '@/sim/internal';
import type { SimEnemy, SimPlayer } from '@/sim/internal';
import type { Enemy, PatternSpec } from '@/sim/types';
import { countFx, enemyCtx, holdStill, killAll, playerCtx, runTicks, spawnTestEnemy } from '@/sim/testkit';
import type { TestWorldOpts } from '@/sim/testkit';
import { simWorld, trace } from './_defs';

const sim = (e: unknown): SimEnemy => e as SimEnemy;
const dist = (e: { x: number; y: number }, x = 0, y = 0): number => Math.hypot(e.x - x, e.y - y);

/** 싸움을 세우고, 시작할 때의 무적을 걷는다 (맞는지 바로 볼 수 있게) */
function fresh(opts?: TestWorldOpts): ReturnType<typeof simWorld> {
  const t = simWorld(opts);
  (t.player as SimPlayer).iframes = 0;
  return t;
}

/** 첫 공격을 바로 쓸 수 있게 하고, 전조가 시작될 때까지 돌린다. 걸린 틱 수를 돌려준다 */
function untilWindup(world: ReturnType<typeof simWorld>['world'], e: Enemy, max = 40): number {
  const s = sim(e);
  s.cds[0] = 0;
  const n = runTicks(world, max, undefined, () => s.state === ST_WINDUP);
  expect(s.state).toBe(ST_WINDUP);
  return n;
}

const enemyShots = (world: ReturnType<typeof simWorld>['world']): number => world.projectiles.filter((p) => p.team === 1 && !p.dead).length;
const telegraphs = (world: ReturnType<typeof simWorld>['world']): number => world.zones.filter((z) => z.visual === 'telegraph' && !z.dead).length;

describe('걸음새', () => {
  it('chase: 곧장 다가온다 (길목의 속도 배율이 곱해진다)', () => {
    const a = simWorld();
    const e = spawnTestEnemy(a.world, 't.move.chase', 400, 0);
    runTicks(a.world, 66);
    // 초당 80. 표적을 잡기까지 몇 틱은 헤맨다
    expect(400 - dist(e)).toBeGreaterThan(68);
    expect(400 - dist(e)).toBeLessThan(90);
    expect(Math.abs(e.y)).toBeLessThan(6);
    expect(e.anim).toBe('walk');

    const b = simWorld({ spec: { speedMul: 2 } });
    const f = spawnTestEnemy(b.world, 't.move.chase', 400, 0);
    runTicks(b.world, 66);
    expect(400 - dist(f)).toBeGreaterThan(140);
  });

  it('swarm: 흔들리며 다가온다', () => {
    const { world } = simWorld();
    const e = spawnTestEnemy(world, 't.move.swarm', 400, 0);
    let side = 0;
    for (let i = 0; i < 12; i++) {
      runTicks(world, 10);
      side = Math.max(side, Math.abs(e.y));
    }
    expect(dist(e)).toBeLessThan(330);
    expect(side).toBeGreaterThan(2);
  });

  it('wander: 표적 없이 절반 속도로 어슬렁거린다', () => {
    const { world } = simWorld();
    const e = spawnTestEnemy(world, 't.move.wander', 300, 200);
    runTicks(world, 30);
    expect(Math.hypot(e.vx, e.vy)).toBeCloseTo(40, 0);
    runTicks(world, 200);
    expect(dist(e, 300, 200)).toBeGreaterThan(5);
  });

  it('flee: 달아난다 · static: 서 있는다', () => {
    const { world } = simWorld();
    const runner = spawnTestEnemy(world, 't.move.flee', 200, 0);
    const post = spawnTestEnemy(world, 't.move.static', -200, 0);
    runTicks(world, 90);
    expect(dist(runner)).toBeGreaterThan(290);
    expect(post.x).toBe(-200);
    expect(post.anim).toBe('idle');
  });

  it('keepRange: 가까우면 물러나고 멀면 다가와, 사이에서 옆으로 돈다', () => {
    const { world } = simWorld();
    const near = spawnTestEnemy(world, 't.move.keepRange', 80, 0);
    const far = spawnTestEnemy(world, 't.move.keepRange', -600, 0);
    runTicks(world, 420);
    expect(dist(near)).toBeGreaterThan(190);
    expect(dist(near)).toBeLessThan(320);
    expect(dist(far)).toBeGreaterThan(190);
    expect(dist(far)).toBeLessThan(320);
    // 사이에서는 멈춰 있지 않고 옆걸음을 친다
    const at = Math.atan2(near.y, near.x);
    runTicks(world, 120);
    expect(Math.abs(Math.atan2(near.y, near.x) - at)).toBeGreaterThan(0.2);
  });

  it('orbit: 정해진 거리에서 둘레를 돈다', () => {
    const { world } = simWorld();
    const e = spawnTestEnemy(world, 't.move.orbit', 400, 0);
    runTicks(world, 480);
    expect(dist(e)).toBeGreaterThan(120);
    expect(dist(e)).toBeLessThan(190);
    const at = Math.atan2(e.y, e.x);
    runTicks(world, 60);
    expect(Math.abs(Math.atan2(e.y, e.x) - at)).toBeGreaterThan(0.2);
  });

  it('hop: 멈췄다 뛰었다 하며 다가온다', () => {
    const { world } = simWorld();
    const e = spawnTestEnemy(world, 't.move.hop', 400, 0);
    let still = 0;
    let fast = 0;
    for (let i = 0; i < 240; i++) {
      runTicks(world, 1);
      const v = Math.hypot(e.vx, e.vy);
      if (v < 1) still++;
      if (v > 150) fast++;
    }
    expect(still).toBeGreaterThan(60);
    expect(fast).toBeGreaterThan(40);
    // 4초에 여섯 번쯤, 한 번에 60
    expect(400 - dist(e)).toBeGreaterThan(200);
    expect(400 - dist(e)).toBeLessThan(420);
  });

  it('zigzag: 갈지자로 다가온다', () => {
    const { world } = simWorld();
    const e = spawnTestEnemy(world, 't.move.zigzag', 400, 0);
    let up = 0;
    let down = 0;
    for (let i = 0; i < 180; i++) {
      runTicks(world, 1);
      if (e.vy > 20) up++;
      if (e.vy < -20) down++;
    }
    expect(up).toBeGreaterThan(30);
    expect(down).toBeGreaterThan(30);
    expect(dist(e)).toBeLessThan(330);
    expect(Math.hypot(e.vx, e.vy)).toBeCloseTo(80, 0);
  });

  it('ambush: 가까이 올 때까지 숨죽이다가 덮친다', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.move.ambush', 300, 0);
    runTicks(world, 90);
    expect(e.x).toBe(300);
    player.x = 180;
    runTicks(world, 60);
    expect(e.x).toBeLessThan(250);
    // 깨어나면 1.25배로 달린다
    expect(Math.hypot(e.vx, e.vy)).toBeCloseTo(100, 0);
    // 한 번 깨면 멀어져도 쫓는다
    player.x = -600;
    runTicks(world, 60);
    expect(e.x).toBeLessThan(160);
  });

  it('겹친 닭은 서로 밀어낸다', () => {
    const { world } = simWorld();
    const a = spawnTestEnemy(world, 't.dummy', 300, 0);
    const b = spawnTestEnemy(world, 't.dummy', 300, 0);
    runTicks(world, 60);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(12);
  });

  it('닿으면 아프다: 닭마다 0.5초에 한 번, 맞은 뒤의 무적도 지킨다', () => {
    const { world, player } = fresh();
    const e = spawnTestEnemy(world, 't.walker', 14, 0);
    runTicks(world, 1);
    expect(player.hp).toBe(90);
    expect((player as SimPlayer).lastAttacker).toBe('t.walker');
    runTicks(world, 30);
    expect(player.hp).toBe(90);
    runTicks(world, 90);
    expect(player.hp).toBeLessThanOrEqual(70);
    expect(player.hp).toBeGreaterThanOrEqual(60);
    // 기절한 닭은 닿아도 아프지 않다
    const hp = player.hp;
    applyStatus(world, sim(e), 'stun', 1, 5, 0, 0);
    runTicks(world, 120);
    expect(player.hp).toBe(hp);
  });
});

describe('공격 기본형', () => {
  it('shoot: 전조 뒤에 탄막이 나간다', () => {
    const { world, player } = fresh();
    const e = spawnTestEnemy(world, 't.shooter', 300, 0);
    untilWindup(world, e);
    expect(e.anim).toBe('windup');
    runTicks(world, 27);
    expect(enemyShots(world)).toBe(0);
    runTicks(world, 5);
    expect(enemyShots(world)).toBe(3);
    expect(e.anim).toBe('attack');
    const angles = world.projectiles.map((p) => p.angle).sort((a, b) => a - b);
    // 겨눈 쪽(왼쪽)을 가운데 두고 0.4 로 벌어진다
    expect(Math.abs(Math.abs(angles[1]) - Math.PI)).toBeLessThan(0.02);
    expect(Math.cos(angles[0])).toBeCloseTo(Math.cos(Math.PI - 0.2), 2);
    runTicks(world, 100);
    expect(player.hp).toBe(90);
    // 쉬는 시간(2초)이 지나야 다시 쏜다
    expect(sim(e).cds[0]).toBeGreaterThan(0);
  });

  it('전조는 적어도 0.35초다', () => {
    const { world, player } = fresh();
    const e = spawnTestEnemy(world, 't.hasty', 60, 0);
    untilWindup(world, e);
    const need = Math.round(MIN_WINDUP * 60);
    runTicks(world, need - 2);
    expect(player.hp).toBe(100);
    expect(telegraphs(world)).toBe(1);
    runTicks(world, 4);
    expect(player.hp).toBe(95);
  });

  it('charge: 선 전조 뒤에 곧게 내달리고, 스친 밤손님을 한 번만 친다', () => {
    const { world, player } = fresh();
    const e = spawnTestEnemy(world, 't.charger', 300, 0);
    untilWindup(world, e);
    const tele = world.zones.find((z) => z.visual === 'telegraph')!;
    expect(tele.shape).toMatchObject({ kind: 'line', len: 400 });
    expect(Math.cos(tele.angle)).toBeCloseTo(-1);
    runTicks(world, 28);
    expect(e.x).toBe(300);
    expect(player.hp).toBe(100);
    runTicks(world, 60);
    // 400 을 달려 밤손님을 지나친다
    expect(e.x).toBeLessThan(-80);
    expect(e.x).toBeGreaterThan(-120);
    expect(player.hp).toBe(85);
    expect(countFx(world, 'dust')).toBeGreaterThan(0);
  });

  it('charge: 전조를 보고 비켜서면 맞지 않는다', () => {
    const { world, player } = fresh();
    const e = spawnTestEnemy(world, 't.charger', 300, 0);
    untilWindup(world, e);
    runTicks(world, 28, { my: 1 });
    expect(player.y).toBeGreaterThan(60);
    runTicks(world, 60);
    expect(player.hp).toBe(100);
    expect(Math.abs(e.y)).toBeLessThan(1);
  });

  it('charge: 벽을 들이받으면 제풀에 기절한다', () => {
    const { world, player } = fresh();
    player.x = world.arena.w / 2 - 30;
    const e = spawnTestEnemy(world, 't.charger', world.arena.w / 2 - 250, 300);
    player.y = 300;
    untilWindup(world, e);
    player.y = -300;
    let stunned = false;
    runTicks(world, 90, undefined, () => {
      stunned = (sim(e).afflicted & SB_STUN) !== 0;
      return stunned;
    });
    expect(stunned).toBe(true);
    expect(e.x).toBeCloseTo(world.arena.w / 2 - e.radius, 0);
    expect(sim(e).state).toBe(ST_RECOVER);
  });

  it('leap: 떨어질 자리를 먼저 보여 주고, 날아가 찍는다', () => {
    const { world, player } = fresh();
    const e = spawnTestEnemy(world, 't.leaper', 300, 0);
    untilWindup(world, e);
    const tele = world.zones.find((z) => z.visual === 'telegraph')!;
    expect(tele.shape).toMatchObject({ kind: 'circle', r: 50 });
    expect(tele.x).toBeCloseTo(0);
    // 전조 0.4 + 체공 0.5
    expect(tele.delay).toBeCloseTo(0.9);
    runTicks(world, 36);
    expect(sim(e).airborne).toBe(true);
    expect(e.x).toBeLessThan(300);
    expect(e.x).toBeGreaterThan(0);
    expect(player.hp).toBe(100);
    runTicks(world, 24);
    expect(e.x).toBeCloseTo(0);
    expect(sim(e).airborne).toBe(false);
    expect(player.hp).toBe(88);
    expect(world.zones.some((z) => z.visual === 'slam') || countFx(world, 'shake') > 0).toBe(true);
  });

  it('leap: 자리를 뜨면 맞지 않는다', () => {
    const { world, player } = fresh();
    const e = spawnTestEnemy(world, 't.leaper', 300, 0);
    untilWindup(world, e);
    runTicks(world, 60, { my: 1 });
    expect(e.x).toBeCloseTo(0);
    expect(e.y).toBeCloseTo(0);
    expect(player.hp).toBe(100);
  });

  it('slam: 제자리 둘레를 찍고 상태이상을 건다. 멀면 쓰지 않는다', () => {
    const { world, player } = fresh();
    const e = spawnTestEnemy(world, 't.slammer', 60, 0);
    const idle = spawnTestEnemy(world, 't.slammer', 500, 300);
    sim(idle).cds[0] = 0;
    untilWindup(world, e);
    expect(telegraphs(world)).toBe(1);
    runTicks(world, 34);
    expect(player.hp).toBe(86);
    expect(player.statuses.some((s) => s.id === 'slow' && s.power === 0.4)).toBe(true);
    runTicks(world, 120);
    expect(sim(idle).state).toBe(ST_MOVE);
  });

  it('summon: 닭을 부르되 max 를 넘기지 않는다', () => {
    const { world } = simWorld();
    const e = spawnTestEnemy(world, 't.summoner', 500, 300);
    untilWindup(world, e);
    runTicks(world, 30);
    const mine = (): Enemy[] => world.enemies.filter((o) => sim(o).summonerId === e.id && !o.dead);
    expect(mine().length).toBe(2);
    expect(mine()[0].defId).toBe('t.chick');
    for (const c of mine()) holdStill(c);
    runTicks(world, 200);
    for (const c of mine()) holdStill(c);
    expect(mine().length).toBe(4);
    runTicks(world, 400);
    expect(mine().length).toBe(4);
    // 줄어들면 다시 부른다
    killAll(world);
    expect(e.dead).toBe(true);
  });

  it('lay: 맞힐 수 있는 알을 낳고, 버티면 hatch 초 뒤에 깨어난다', () => {
    const { world } = simWorld();
    const e = spawnTestEnemy(world, 't.layer', 500, 300);
    untilWindup(world, e);
    runTicks(world, 40);
    const egg = world.enemies.find((o) => sim(o).summonerId === e.id)!;
    expect(egg.defId).toBe('t.chick');
    expect(sim(egg).hatchId).toBe('t.chick');
    expect(egg.def.look.body).toBe('egg');
    expect(egg.def.touch).toBe(0);
    // 알은 금방 맞을 수 있게 된다 (예전처럼 깨기까지 숨어 있지 않다)
    expect(egg.spawnT).toBe(0);
    expect(egg.maxHp).toBeCloseTo(5 * 0.3);
    expect(sim(egg).hatchT).toBeGreaterThan(0.4);
    runTicks(world, 200, undefined, () => egg.dead);
    expect(egg.dead).toBe(true);
    const chick = world.enemies.find((o) => !o.dead && sim(o).summonerId === e.id && sim(o).hatchId === null)!;
    expect(chick).toBeDefined();
    expect(chick.def.look.body).not.toBe('egg');
    expect(chick.maxHp).toBe(5);
    // 깨어날 때는 처치가 아니다: 보상·처치 연출 없이 껍질만 흩어진다
    expect(countFx(world, 'shell')).toBeGreaterThanOrEqual(1);
  });

  it('lay: 알을 깨면 보상 없이 껍질만 남고, 처치 기록에 egg 표시가 붙는다', () => {
    const { world, log } = simWorld();
    const e = spawnTestEnemy(world, 't.layer', 500, 300);
    untilWindup(world, e);
    runTicks(world, 40);
    const egg = world.enemies.find((o) => sim(o).summonerId === e.id)!;
    const kills = countFx(world, 'kill');
    const pickups = world.pickups.length;
    playerCtx(world.players[0]).hit(egg, { damage: 99 });
    runTicks(world, 1);
    expect(egg.dead).toBe(true);
    expect(countFx(world, 'kill')).toBe(kills);
    expect(countFx(world, 'shell')).toBe(1);
    expect(world.pickups.length).toBe(pickups);
    const ev = log.kills.find((k) => k.enemyId === egg.id)!;
    expect(ev.egg).toBe(true);
    // 깨진 알에서는 닭이 나오지 않는다
    runTicks(world, 120);
    expect(world.enemies.filter((o) => !o.dead && sim(o).summonerId === e.id && sim(o).hatchId === null).length).toBe(0);
  });

  it('lay: 기절한 알은 깨어나는 시계가 멈춘다', () => {
    const { world } = simWorld();
    const e = spawnTestEnemy(world, 't.layer', 500, 300);
    untilWindup(world, e);
    runTicks(world, 40);
    holdStill(e);
    const egg = sim(world.enemies.find((o) => sim(o).summonerId === e.id)!);
    const t0 = egg.hatchT;
    applyStatus(world, egg, 'stun', 1, 0.5, 0, -1);
    runTicks(world, 20);
    expect(egg.hatchT).toBeCloseTo(t0, 5);
  });

  it('burst: 달라붙어 터지고 제 몸도 사라진다', () => {
    const { world, player, log } = fresh();
    const e = spawnTestEnemy(world, 't.burster', 50, 0);
    untilWindup(world, e);
    const tele = world.zones.find((z) => z.visual === 'telegraph')!;
    // 전조 0.4 + 심지 0.6
    expect(tele.delay).toBeCloseTo(1.0);
    runTicks(world, 50);
    expect(player.hp).toBe(100);
    expect(e.dead).toBe(false);
    runTicks(world, 14);
    expect(e.dead).toBe(true);
    expect(player.hp).toBe(82);
    expect(countFx(world, 'explode')).toBe(1);
    // 제풀에 터진 닭은 누구의 처치도 아니다
    expect(log.kills.length).toBe(0);
    expect(player.kills).toBe(0);
  });

  it('zone: 겨눈 자리에 장판을 깐다 (전조는 엔진이 지킨다)', () => {
    const { world, player } = fresh();
    const e = spawnTestEnemy(world, 't.zoner', 300, 0);
    untilWindup(world, e);
    runTicks(world, 26);
    const z = world.zones.find((q) => q.visual === 'fire')!;
    expect(z.x).toBeCloseTo(0);
    expect(z.delay).toBeCloseTo(0.45);
    expect(player.hp).toBe(100);
    runTicks(world, 30);
    expect(player.hp).toBe(91);
  });

  it('script: 제너레이터가 틱을 넘겨 가며 돈다', () => {
    const { world } = simWorld();
    const e = spawnTestEnemy(world, 't.scripter', 300, 0);
    untilWindup(world, e);
    runTicks(world, 26);
    expect(trace.count('script.start')).toBe(1);
    expect(enemyShots(world)).toBe(1);
    expect(e.anim).toBe('attack');
    expect(sim(e).state).toBe(ST_EXEC);
    runTicks(world, 20);
    expect(enemyShots(world)).toBe(7);
    expect(trace.count('script.end')).toBe(0);
    runTicks(world, 14);
    expect(trace.count('script.end')).toBe(1);
    expect(sim(e).state).not.toBe(ST_EXEC);
  });

  it('기절하면 돌진이 끊긴다', () => {
    const { world, player } = fresh();
    player.y = 300;
    const e = spawnTestEnemy(world, 't.charger', 300, 0);
    player.y = 0;
    untilWindup(world, e);
    player.y = 300;
    runTicks(world, 36);
    expect(sim(e).state).toBe(ST_EXEC);
    applyStatus(world, sim(e), 'stun', 1, 1, 0, 0);
    const at = e.x;
    runTicks(world, 30);
    expect(sim(e).state).toBe(ST_RECOVER);
    expect(Math.abs(e.x - at)).toBeLessThan(12);
  });
});

describe('탄막 무늬', () => {
  const base = { proj: 't.eb', speed: 100, damage: 1 };
  function emit(spec: PatternSpec, ticks = 1): number[] {
    const { world } = simWorld();
    const e = spawnTestEnemy(world, 't.dummy', 400, 0);
    holdStill(e);
    runTicks(world, 6);
    enemyCtx(world).pattern(e, spec);
    runTicks(world, ticks);
    return world.projectiles.filter((p) => p.team === 1).map((p) => p.angle);
  }
  const norm = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

  it('aimed: 표적을 가운데 두고 spread 로 벌린다', () => {
    const a = emit({ ...base, shape: 'aimed', count: 5, spread: 1 });
    expect(a.length).toBe(5);
    const off = a.map((x) => norm(x - Math.PI)).sort((p, q) => p - q);
    expect(off[0]).toBeCloseTo(-0.5);
    expect(off[2]).toBeCloseTo(0);
    expect(off[4]).toBeCloseTo(0.5);
  });

  it('fan: 정해 준 각도에 고정된 부채꼴', () => {
    const a = emit({ ...base, shape: 'fan', count: 3, spread: 0.6, angle: 1 });
    expect(a.map((x) => +x.toFixed(3)).sort()).toEqual([0.7, 1, 1.3]);
  });

  it('ring: 사방으로 고르게, 표적 쪽은 탄 사이로 비워 둔다', () => {
    const a = emit({ ...base, shape: 'ring', count: 8 });
    expect(a.length).toBe(8);
    const off = a.map((x) => Math.abs(norm(x - Math.PI))).sort((p, q) => p - q);
    // 가장 가까운 두 발이 반 칸(π/8)씩 비켜 있다
    expect(off[0]).toBeCloseTo(Math.PI / 8);
    expect(off[1]).toBeCloseTo(Math.PI / 8);
  });

  it('spiral: 반복마다 rotate 만큼 돌고, speedStep 만큼 빨라진다', () => {
    const { world } = simWorld();
    const e = spawnTestEnemy(world, 't.dummy', 400, 0);
    holdStill(e);
    enemyCtx(world).pattern(e, { ...base, shape: 'spiral', count: 2, angle: 0, repeat: 3, interval: 0.1, rotate: 0.5, speedStep: 20 });
    expect(sim(e).emitting).toBe(1);
    runTicks(world, 20);
    expect(sim(e).emitting).toBe(0);
    const shots = world.projectiles.filter((p) => p.team === 1);
    expect(shots.length).toBe(6);
    expect(shots.map((p) => +norm(p.angle).toFixed(2)).filter((x) => x >= 0 && x < 3).sort()).toEqual([0, 0.5, 1]);
    expect(shots.map((p) => p.speed).sort((p, q) => p - q)).toEqual([100, 100, 120, 120, 140, 140]);
  });

  it('random: spread 안에서 흩뿌린다', () => {
    const a = emit({ ...base, shape: 'random', count: 40, spread: 1, angle: 0 });
    expect(a.length).toBe(40);
    for (const x of a) expect(Math.abs(norm(x))).toBeLessThanOrEqual(0.5);
    expect(new Set(a.map((x) => x.toFixed(3))).size).toBeGreaterThan(30);
  });

  it('wall: 나란히 가는 벽에 gap 칸만큼 빈틈이 난다', () => {
    const { world } = simWorld();
    const e = spawnTestEnemy(world, 't.dummy', 400, 0);
    holdStill(e);
    enemyCtx(world).pattern(e, { ...base, shape: 'wall', count: 9, gap: 2, angle: Math.PI });
    const shots = world.projectiles.filter((p) => p.team === 1);
    expect(shots.length).toBe(7);
    for (const p of shots) expect(norm(p.angle - Math.PI)).toBeCloseTo(0);
    // 탄 지름 10 + 틈 6 = 16 간격으로 늘어서고, 두 칸이 이어서 빈다
    const ys = shots.map((p) => Math.round(p.y)).sort((p, q) => p - q);
    const gaps = ys.slice(1).map((y, i) => y - ys[i]);
    expect(gaps.filter((g) => g === 16).length).toBe(gaps.length - (gaps.includes(48) ? 1 : 0));
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThanOrEqual(128);
  });

  it('쏘던 닭이 쓰러지면 무늬도 끊긴다', () => {
    const { world } = simWorld();
    const e = spawnTestEnemy(world, 't.dummy', 400, 0);
    holdStill(e);
    enemyCtx(world).pattern(e, { ...base, shape: 'ring', count: 4, repeat: 10, interval: 0.2 });
    runTicks(world, 20);
    const before = enemyShots(world);
    killAll(world);
    runTicks(world, 60);
    expect(world.patterns.length).toBe(0);
    expect(world.projectiles.filter((p) => p.team === 1).length).toBeLessThanOrEqual(before);
  });
});

describe('닭 쪽 손잡이', () => {
  it('표적·겨냥·거리', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.dummy', 300, 0);
    const ctx = enemyCtx(world);
    // 아직 표적을 잡기 전: 바라보는 쪽
    expect(ctx.distToTarget(e)).toBe(Infinity);
    runTicks(world, 8);
    expect(ctx.target(e)).toBe(player);
    expect(Math.cos(ctx.aim(e))).toBeCloseTo(-1);
    expect(ctx.distToTarget(e)).toBeCloseTo(300);
    expect(ctx.time).toBe(world.time);
    expect(ctx.rng).toBe(world.rng);
  });

  it('threat 는 길목의 피해 배율 × 판의 닭 피해 배율이다', () => {
    const { world, player } = fresh({ spec: { damageMul: 2 } });
    world.mods.enemyDamage = 1.5;
    world.beginCombat(world.spec!);
    (player as SimPlayer).iframes = 0;
    const ctx = enemyCtx(world);
    expect(ctx.threat).toBe(3);
    ctx.hurtPlayersIn(null, 0, 0, 40, 10);
    expect(player.hp).toBe(70);
  });

  it('걸음 의도: moveToward · moveAway · strafe · stop · impulse', () => {
    const { world } = simWorld();
    const e = spawnTestEnemy(world, 't.move.static', 300, 0);
    const s = sim(e);
    const ctx = enemyCtx(world);
    runTicks(world, 8);
    ctx.moveToward(e, 300, 100);
    expect(s.wantX).toBeCloseTo(0);
    expect(s.wantY).toBeCloseTo(80);
    ctx.moveToward(e, 0, 0, 0.5);
    expect(s.wantX).toBeCloseTo(-40);
    ctx.moveAway(e, 0, 0);
    expect(s.wantX).toBeCloseTo(80);
    ctx.strafe(e, 1);
    expect(s.wantX).toBeCloseTo(0);
    expect(Math.abs(s.wantY)).toBeCloseTo(80);
    ctx.stop(e);
    expect(s.wantX).toBe(0);
    expect(s.wantY).toBe(0);
    ctx.impulse(e, 0, -2, 300);
    runTicks(world, 1);
    expect(e.y).toBeCloseTo(-5);
    runTicks(world, 120);
    // 밀친 힘은 잦아든다
    expect(s.iy).toBe(0);
    expect(e.y).toBeGreaterThan(-80);
  });

  it('shoot · spawn · heal · setAnim · fx · hurtPlayersIn', () => {
    const { world, player } = fresh();
    const e = spawnTestEnemy(world, 't.dummy', 300, 0);
    const ctx = enemyCtx(world);
    ctx.shoot(e, { proj: 't.eb', angle: Math.PI, speed: 200, damage: 4 });
    expect(enemyShots(world)).toBe(1);
    expect(world.projectiles[0].x).toBeCloseTo(300 - e.radius * 0.6);
    expect(world.projectiles[0].ownerId).toBe(e.id);

    const chick = ctx.spawn('t.chick', 100, 100)!;
    expect(chick.spawnT).toBeCloseTo(0.6);
    expect(chick.anim).toBe('spawn');
    expect(countFx(world, 'spawnPoof')).toBeGreaterThan(0);
    world.maxEnemies = world.enemies.length;
    expect(ctx.spawn('t.chick', 100, 100)).toBeNull();

    e.hp = 50;
    ctx.heal(e, 30);
    expect(e.hp).toBe(80);
    ctx.heal(e, 500);
    expect(e.hp).toBe(100);

    ctx.setAnim(e, 'crow');
    expect(e.anim).toBe('crow');
    expect(e.animT).toBe(0);
    ctx.fx('dust', 1, 2, { s: 2 });
    expect(world.fx[world.fx.length - 1]).toMatchObject({ kind: 'dust', x: 1, y: 2, s: 2 });

    ctx.hurtPlayersIn(e, 0, 0, 40, 12, [{ id: 'burn', power: 2, duration: 3 }]);
    expect(player.hp).toBe(88);
    expect(player.statuses.some((s) => s.id === 'burn')).toBe(true);
    expect((player as SimPlayer).lastAttacker).toBe('t.dummy');
    // 범위 밖이면 맞지 않는다
    (player as SimPlayer).iframes = 0;
    ctx.hurtPlayersIn(e, 200, 0, 40, 12);
    expect(player.hp).toBe(88);
  });
});

describe('정의의 훅과 수식어', () => {
  it('onSpawn · onHurt · onDeath, 그리고 onTick 은 등장 중·기절 중에는 돌지 않는다', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.elite', 400, 0, { spawnT: 0.5 });
    expect(trace.count('elite.onSpawn')).toBe(1);
    runTicks(world, 29);
    expect(trace.count('elite.onTick')).toBe(0);
    runTicks(world, 11);
    expect(trace.count('elite.onTick')).toBeGreaterThan(8);
    playerCtx(player).hit(e, { damage: 10 });
    expect(trace.count('elite.onHurt')).toBe(1);
    applyStatus(world, sim(e), 'stun', 1, 1, 0, 0);
    const ticks = trace.count('elite.onTick');
    runTicks(world, 30);
    expect(trace.count('elite.onTick')).toBe(ticks);
    killAll(world);
    expect(trace.count('elite.onDeath')).toBe(1);
  });

  it('수식어: 체력·속도·피해·크기 배율이 곱해지고, 제 훅이 돈다', () => {
    const { world } = simWorld();
    const e = spawnTestEnemy(world, 't.walker', 400, 0, { affixes: ['t.big', '없는수식어'] });
    const s = sim(e);
    expect(e.affixes).toEqual(['t.big']);
    expect(e.maxHp).toBe(80);
    expect(e.hp).toBe(80);
    expect(s.baseSpeed).toBeCloseTo(72);
    expect(s.dmgMul).toBe(1.5);
    expect(e.scale).toBe(1.25);
    expect(e.radius).toBe(15);
    expect(trace.count('affix.onSpawn')).toBe(1);
    killAll(world);
    expect(trace.count('affix.onDeath')).toBe(1);
  });

  it('체력에는 길목 배율과 부를 때 준 배율이 곱해진다', () => {
    const { world } = simWorld({ spec: { hpMul: 1.5 } });
    expect(spawnTestEnemy(world, 't.dummy', 400, 0).maxHp).toBe(150);
    expect(spawnTestEnemy(world, 't.dummy', 400, 100, { hpMul: 2 }).maxHp).toBe(300);
    expect(spawnTestEnemy(world, 't.elite', 400, 200).elite).toBe(true);
    expect(spawnTestEnemy(world, 't.dummy', 400, 300, { elite: true }).elite).toBe(true);
  });
});
