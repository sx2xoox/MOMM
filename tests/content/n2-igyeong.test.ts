/**
 * N2 이경 닭: dakbal · tongdak · dakdaegari · alba · huraideu · yangnyeom · buldak · hogaekkun, 탄 eb.skewer · eb.sauce.
 * 닭마다 그 닭의 한 생각이 실제로 일어나는지 본다(docs/plan/enemies.md 4장).
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { Enemies, Projectiles } from '@/sim/registry';
import { countFx, enemyCtx, holdStill, input, makeTestWorld, playerCtx, runTicks, spawnTestEnemy, spawnTestFlock } from '@/sim/testkit';
import { DT } from '@/sim/types';
import type { Enemy, Player, Projectile, Zone } from '@/sim/types';

const IDS = ['dakbal', 'tongdak', 'dakdaegari', 'alba', 'huraideu', 'yangnyeom', 'buldak', 'hogaekkun'] as const;

/** 싸움 하나. 밤손님은 (0, 0) 에 서서 쉽게 쓰러지지 않는다 */
function arena(seed = 7): ReturnType<typeof makeTestWorld> {
  const t = makeTestWorld({ seed });
  tough(t.player);
  return t;
}

function tough(p: Player): void {
  p.maxHp = 1e6;
  p.hp = 1e6;
  p.iframes = 0;
}

function speed(e: Enemy): number {
  return Math.hypot(e.vx, e.vy);
}

/** 이 닭이 쏜 탄 */
function shotsOf(world: { projectiles: readonly Projectile[] }, e: Enemy, proj: string): Projectile[] {
  return world.projectiles.filter((p) => p.team === 1 && p.ownerId === e.id && p.defId === proj);
}

/** 지금 날고 있는 proj 탄의 id 를 seen 에 쌓고, 지금까지 나온 수를 돌려준다(틱마다 불러야 빠짐없이 센다) */
function tally(world: { projectiles: readonly Projectile[] }, proj: string, seen: Set<number>, owners?: readonly Enemy[]): number {
  for (const p of world.projectiles) {
    if (p.team === 1 && p.defId === proj && (owners === undefined || owners.some((e) => e.id === p.ownerId))) seen.add(p.id);
  }
  return seen.size;
}

/** 밤손님이 받는 장판 둔화(엔진 안쪽 값) */
function zoneSlow(p: Player): number {
  return (p as unknown as { zoneSlow: number }).zoneSlow;
}

/** 쓴 닭의 공격 상태(엔진 안쪽 값): 울음 뒤 북돋움 배율 */
function buffMul(e: Enemy): number {
  return (e as unknown as { buffMul: number }).buffMul;
}

describe('N2 이경 닭: 등록과 생김새', () => {
  it('여덟 닭과 두 탄이 명세의 수치로 등록되어 있다', () => {
    for (const id of IDS) expect(Enemies.find(id)).toBeDefined();
    expect(Enemies.get('dakbal').look.body).toBe('feet');
    expect(Enemies.get('tongdak').immune).toContain('stun');
    expect(Enemies.get('dakdaegari').flying).toBe(true);
    expect(Enemies.get('huraideu').resist).toEqual({ phys: 0.7, fire: 0.6, frost: 1.3 });
    expect(Enemies.get('buldak').resist).toEqual({ fire: 0.5, frost: 1.5 });
    expect(Projectiles.get('eb.skewer').look.shape).toBe('needle');
    expect(Projectiles.get('eb.sauce').motion).toEqual({ kind: 'lob', airtime: 0.9 });
  });
});

describe('닭발 dakbal', () => {
  it('갈지자로 좌우를 오가며 다가와 닿으면 6을 준다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'dakbal', 420, 0);
    let minY = Infinity;
    let maxY = -Infinity;
    let turns = 0;
    let side = 0;
    const start = Math.hypot(e.x, e.y);
    runTicks(world, 90, {}, () => {
      minY = Math.min(minY, e.y);
      maxY = Math.max(maxY, e.y);
      const s = Math.sign(e.vy);
      if (s !== 0 && s !== side) {
        if (side !== 0) turns++;
        side = s;
      }
      return false;
    });
    // 곧장 오지 않고 0.4초마다 옆으로 꺾으며 온다
    expect(maxY - minY).toBeGreaterThan(20);
    expect(turns).toBeGreaterThanOrEqual(3);
    expect(Math.hypot(e.x, e.y)).toBeLessThan(start - 100);
    player.iframes = 0;
    runTicks(world, 300, {}, () => player.damageTaken > 0);
    expect(player.damageTaken).toBeCloseTo(6);
  });
});

describe('통닭 tongdak', () => {
  it('대장(닭대가리)이 쓰러지면 굳지 않고 5초 동안 ×2.1 로 날뛰다가 가라앉는다', () => {
    const { world, player } = arena();
    const flock = spawnTestFlock(world, [{ enemy: 'dakdaegari', count: 1 }, { enemy: 'tongdak', count: 2 }], 0, -380);
    const head = flock[0]!;
    const t = flock[1]!;
    holdStill(head);
    expect(head.leader).toBe(true);
    runTicks(world, 40);
    const calm = speed(t);
    expect(calm).toBeLessThan(100);

    const dust0 = countFx(world, 'dust');
    playerCtx(player).hit(head, { damage: 1e7, raw: true });
    // 기절하지 않으니 0.2초 남짓에 안다
    const knew = runTicks(world, 30, {}, () => t.data.tg_until !== undefined);
    expect(knew).toBeLessThanOrEqual(15);
    expect(t.statuses.stun === undefined || t.statuses.stun.t <= 0).toBe(true);

    let fast = 0;
    let n = 0;
    const heads: number[] = [];
    runTicks(world, Math.round(4.2 / DT), {}, () => {
      tough(player);
      n++;
      if (n > 18 && speed(t) > 150) fast++;
      const a = t.data.tg_a;
      if (a !== undefined && heads[heads.length - 1] !== a) heads.push(a);
      return false;
    });
    // 대부분의 틱을 172 남짓으로 뛴다 (몸 비비기 · 밀림이 조금 섞인다)
    expect(fast / n).toBeGreaterThan(0.6);
    // 0.55초마다 방향을 새로 잡고, 그때마다 먼지가 인다
    expect(heads.length).toBeGreaterThanOrEqual(7);
    expect(countFx(world, 'dust') - dust0).toBeGreaterThanOrEqual(7);

    // 5초가 지나면 다시 평소 걸음 (대장 없는 통닭 무리는 그냥 쫓아온다)
    runTicks(world, Math.round(1.5 / DT), {}, () => {
      tough(player);
      return false;
    });
    let slow = 0;
    runTicks(world, 30, {}, () => {
      tough(player);
      slow = Math.max(slow, speed(t));
      return false;
    });
    expect(slow).toBeLessThan(110);
  });

  it('날뛰다 벽에 닿으면 그 틱에 막히지 않은 쪽으로 다시 잡는다', () => {
    const { world, player } = arena();
    const hw = world.arena.w / 2;
    const flock = spawnTestFlock(world, [{ enemy: 'dakdaegari', count: 1 }, { enemy: 'tongdak', count: 1 }], hw - 160, 0);
    const head = flock[0]!;
    const t = flock[1]!;
    holdStill(head);
    runTicks(world, 20);
    playerCtx(player).hit(head, { damage: 1e7, raw: true });
    runTicks(world, 30, {}, () => t.data.tg_until !== undefined);
    expect(t.data.tg_until).toBeDefined();
    // 오른쪽 벽에 몸을 붙이고 벽 쪽을 보게 한 뒤, 다음 방향 잡기는 한참 뒤로 미룬다
    t.x = hw - t.radius - 1;
    t.y = 0;
    t.data.tg_a = 0;
    t.data.tg_next = world.time + 10;
    const dust0 = countFx(world, 'dust');
    runTicks(world, 2, {}, () => {
      tough(player);
      return false;
    });
    const a = t.data.tg_a!;
    expect(a).not.toBe(0);
    expect(world.blocked(t.x + Math.cos(a) * 6, t.y + Math.sin(a) * 6, t.radius)).toBe(false);
    expect(countFx(world, 'dust')).toBeGreaterThan(dust0);
    // 벽에 붙어 서지 않고 계속 뛴다
    let fast = 0;
    runTicks(world, 20, {}, () => {
      tough(player);
      if (speed(t) > 140) fast++;
      return false;
    });
    expect(fast).toBeGreaterThanOrEqual(15);
  });

  it('무리 없이 나온 통닭은 날뛰지 않는다', () => {
    const { world, player } = arena();
    const t = spawnTestEnemy(world, 'tongdak', 0, -380);
    runTicks(world, 180, {}, () => {
      tough(player);
      return false;
    });
    expect(t.data.tg_until).toBeUndefined();
    expect(speed(t)).toBeLessThan(100);
  });
});

describe('닭대가리 dakdaegari', () => {
  it('전조 뒤 겨눈 쪽 둘레로 침 세 방울을 제멋대로 뱉고, 맞으면 발이 느려진다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'dakdaegari', 260, 0);
    runTicks(world, 300, {}, () => e.anim === 'windup');
    expect(e.anim).toBe('windup');
    expect(shotsOf(world, e, 'eb.ink')).toHaveLength(0);
    const waited = runTicks(world, 60, {}, () => shotsOf(world, e, 'eb.ink').length > 0);
    expect(waited).toBeGreaterThanOrEqual(Math.floor(0.45 / DT) - 1);
    const ink = shotsOf(world, e, 'eb.ink');
    expect(ink).toHaveLength(3);
    const aim = Math.atan2(player.y - e.y, player.x - e.x);
    for (const p of ink) {
      const off = Math.atan2(Math.sin(p.angle - aim), Math.cos(p.angle - aim));
      expect(Math.abs(off)).toBeLessThanOrEqual(0.25 + 1e-6);
      expect(p.status).toEqual([{ id: 'slow', power: 0.3, duration: 1.5 }]);
    }
    // 같은 각으로 나란히 오지 않는다
    expect(new Set(ink.map((p) => p.angle.toFixed(4))).size).toBe(3);

    runTicks(world, 60 * 15, {}, () => player.damageTaken > 0);
    expect(player.damageTaken).toBeGreaterThan(0);
    expect(player.statuses.find((s) => s.id === 'slow')?.power).toBeCloseTo(0.3);
  });
});

describe('닭대가리 dakdaegari: 맴돌기', () => {
  it('떠서 밤손님 둘레 240 남짓을 맴돈다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'dakdaegari', 520, 0);
    runTicks(world, Math.round(4 / DT), {}, () => {
      tough(player);
      return false;
    });
    const ds: number[] = [];
    const a0 = Math.atan2(e.y, e.x);
    let swept = 0;
    let last = a0;
    runTicks(world, Math.round(4 / DT), {}, () => {
      tough(player);
      ds.push(Math.hypot(e.x - player.x, e.y - player.y));
      const a = Math.atan2(e.y, e.x);
      swept += Math.abs(Math.atan2(Math.sin(a - last), Math.cos(a - last)));
      last = a;
      return false;
    });
    const mean = ds.reduce((n, d) => n + d, 0) / ds.length;
    expect(mean).toBeGreaterThan(195);
    expect(mean).toBeLessThan(290);
    // 다가오지 않고 둘레를 돈다
    expect(swept).toBeGreaterThan(0.8);
    expect(e.flying).toBe(true);
  });
});

describe('알바 alba', () => {
  it('대장이 보는 동안은 꼬치를 던진다', () => {
    const { world, player } = arena();
    const flock = spawnTestFlock(world, [{ enemy: 'dakdaegari', count: 1 }, { enemy: 'alba', count: 1 }], 300, 0);
    holdStill(flock[0]!);
    const alba = flock[1]!;
    runTicks(world, 60 * 5, {}, () => {
      tough(player);
      return shotsOf(world, alba, 'eb.skewer').length > 0;
    });
    const [s] = shotsOf(world, alba, 'eb.skewer');
    expect(s).toBeDefined();
    expect(s!.speed).toBeCloseTo(380);
    expect(s!.damage).toBeCloseTo(9);
    // 곧장 밤손님 쪽으로
    const aim = Math.atan2(player.y - alba.y, player.x - alba.x);
    expect(Math.abs(Math.atan2(Math.sin(s!.angle - aim), Math.cos(s!.angle - aim)))).toBeLessThan(0.2);
  });

  it('꼬치(eb.skewer)는 곧게 날아와 맞으면 9를 주고 사라진다', () => {
    const { world, player } = arena();
    const alba = spawnTestEnemy(world, 'alba', 300, 0);
    runTicks(world, 60 * 5, {}, () => shotsOf(world, alba, 'eb.skewer').length > 0);
    const s = shotsOf(world, alba, 'eb.skewer')[0]!;
    expect(s).toBeDefined();
    const a0 = s.angle;
    runTicks(world, 60 * 2, {}, () => {
      // 날아가는 동안 꺾이지 않는다
      if (!s.dead) expect(s.angle).toBeCloseTo(a0);
      return player.damageTaken > 0;
    });
    expect(player.damageTaken).toBeCloseTo(9);
    expect(s.dead).toBe(true);
  });

  it('대장을 잃으면 5초 동안 눈치를 보며 서 있고, 새 대장이 선 뒤에야 다시 던진다', () => {
    const { world, player } = arena();
    const flock = spawnTestFlock(world, [{ enemy: 'dakdaegari', count: 1 }, { enemy: 'alba', count: 3 }], 300, 0);
    const head = flock[0]!;
    holdStill(head);
    const albas = flock.slice(1);
    const early = new Set<number>();
    runTicks(world, 60 * 3, {}, () => {
      tough(player);
      tally(world, 'eb.skewer', early, albas);
      return false;
    });
    // 대장이 보는 동안은 셋이 부지런히 던진다
    expect(early.size).toBeGreaterThanOrEqual(3);

    playerCtx(player).hit(head, { damage: 1e7, raw: true });
    // 굳음(0.8초)이 풀리고 조금 지나 날아가던 꼬치가 다 떨어질 때까지
    runTicks(world, 60 * 1.6, {}, () => {
      tough(player);
      return false;
    });
    const before = world.projectiles.filter((p) => p.defId === 'eb.skewer').length;
    expect(before).toBe(0);
    const watch = albas.filter((a) => !a.leader)[0]!;
    const x0 = watch.x;
    const y0 = watch.y;
    let idle = 0;
    let n = 0;
    // 잃은 때(쓰러진 지 0.8초)부터 5초: 쓰러진 지 5.8초까지 아무도 던지지 않는다
    runTicks(world, Math.round(4 / DT), {}, () => {
      tough(player);
      n++;
      if (watch.anim === 'idle') idle++;
      return world.projectiles.some((p) => p.defId === 'eb.skewer');
    });
    expect(world.projectiles.filter((p) => p.defId === 'eb.skewer')).toHaveLength(0);
    // 걷지 않고 서 있다 (전조 몸짓 동안 말고는 쉬는 모습)
    expect(Math.hypot(watch.x - x0, watch.y - y0)).toBeLessThan(12);
    expect(idle / n).toBeGreaterThan(0.6);
    // 새 대장이 섰다
    expect(albas.some((a) => a.leader)).toBe(true);

    // 눈치가 끝나면 다시 던진다
    const back = runTicks(world, 60 * 5, {}, () => {
      tough(player);
      return world.projectiles.some((p) => p.defId === 'eb.skewer');
    });
    expect(back).toBeLessThan(60 * 5);
  });

  it('홀로 남은 알바는 대장이 없으니 내내 쉰다', () => {
    const { world, player } = arena();
    const flock = spawnTestFlock(world, [{ enemy: 'dakdaegari', count: 1 }, { enemy: 'alba', count: 1 }], 300, 0);
    holdStill(flock[0]!);
    runTicks(world, 20);
    playerCtx(player).hit(flock[0]!, { damage: 1e7, raw: true });
    const seen = new Set<number>();
    let windups = 0;
    runTicks(world, 60 * 10, {}, () => {
      tough(player);
      if (flock[1]!.anim === 'windup') windups++;
      tally(world, 'eb.skewer', seen);
      return false;
    });
    expect(seen.size).toBe(0);
    // 던지려다 만다: 전조 몸짓은 한다
    expect(windups).toBeGreaterThan(0);
  });

  it('무리 없이 나온 알바는 쉬지 않는다', () => {
    const { world, player } = arena();
    const alba = spawnTestEnemy(world, 'alba', 300, 0);
    runTicks(world, 60 * 4, {}, () => {
      tough(player);
      return shotsOf(world, alba, 'eb.skewer').length > 0;
    });
    expect(shotsOf(world, alba, 'eb.skewer').length).toBeGreaterThan(0);
  });
});

describe('후라이드 huraideu', () => {
  it('전조 뒤 몸 둘레에 기름을 턴다: 0.6초 예고 뒤 3초 동안 발이 느려진다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'huraideu', 90, 0);
    const oil = (): Zone | undefined => world.zones.find((z) => z.team === 1 && z.visual === 'web' && z.ownerId === e.id);
    runTicks(world, 600, {}, () => {
      tough(player);
      return e.anim === 'windup';
    });
    expect(e.anim).toBe('windup');
    expect(oil()).toBeUndefined();
    runTicks(world, 60, {}, () => oil() !== undefined);
    const z = oil()!;
    expect(z.shape).toEqual({ kind: 'circle', r: 96 });
    expect(z.delay).toBeCloseTo(0.6);
    expect(z.duration).toBeCloseTo(3);
    expect(Math.hypot(z.x - e.x, z.y - e.y)).toBeLessThan(5);
    // 예고 동안은 발이 멀쩡하다
    expect(zoneSlow(player)).toBe(0);
    runTicks(world, Math.round(0.7 / DT), {}, () => {
      tough(player);
      return false;
    });
    expect(zoneSlow(player)).toBeCloseTo(0.4);
  });

  it('튀김옷: 물리 0.7 · 불 0.6 · 얼음 1.3 배로 받는다', () => {
    const { world, player } = arena();
    const ctx = playerCtx(player);
    const took = (element: 'phys' | 'fire' | 'frost'): number => {
      const e = spawnTestEnemy(world, 'huraideu', 300, 200);
      holdStill(e);
      ctx.hit(e, { damage: 10, element, raw: true });
      return e.maxHp - e.hp;
    };
    expect(took('phys')).toBeCloseTo(7);
    expect(took('fire')).toBeCloseTo(6);
    expect(took('frost')).toBeCloseTo(13);
  });
});

describe('양념 yangnyeom', () => {
  it('선 자리와 가는 길에 전조 원을 깔고 양념 덩이 둘을 던진다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'yangnyeom', 320, 0);
    // 밤손님은 아래로 걷는다
    runTicks(world, 600, { my: 1 }, () => {
      tough(player);
      if (player.y > 200) player.y = -200;
      return shotsOf(world, e, 'eb.sauce').length > 0;
    });
    const sauce = shotsOf(world, e, 'eb.sauce');
    expect(sauce).toHaveLength(2);
    const marks = world.zones.filter((z) => z.team === 1 && z.visual === 'telegraph' && z.shape.kind === 'circle' && z.shape.r === 44);
    expect(marks).toHaveLength(2);
    for (const m of marks) expect(m.delay).toBeCloseTo(0.9);
    const [a, b] = sauce as [Projectile, Projectile];
    for (const s of sauce) expect(marks.some((m) => Math.hypot(m.x - s.tx, m.y - s.ty) < 1)).toBe(true);
    // 하나는 선 자리, 하나는 그 앞(아래) — 0.8초 앞, 160 안
    const lead = Math.hypot(b.tx - a.tx, b.ty - a.ty);
    expect(lead).toBeGreaterThan(60);
    expect(lead).toBeLessThanOrEqual(160 + 1e-6);
    expect(b.ty).toBeGreaterThan(a.ty);
  });

  it('떨어진 자리를 치고, 피해 없이 5초 동안 발을 붙드는 끈적한 자리가 남는다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'yangnyeom', 320, 0);
    runTicks(world, 600, {}, () => {
      tough(player);
      return shotsOf(world, e, 'eb.sauce').length > 0;
    });
    holdStill(e);
    player.iframes = 0;
    const hp0 = player.damageTaken;
    // 떨어지기 전에는 맞지 않는다
    runTicks(world, Math.round(0.8 / DT));
    expect(player.damageTaken).toBe(hp0);
    runTicks(world, 20, {}, () => player.damageTaken > hp0);
    // 두 덩이가 한 자리에 떨어져도 한 번만 든다
    expect(player.damageTaken - hp0).toBeCloseTo(6);
    const puddles = world.zones.filter((z) => z.team === 1 && z.visual === 'web');
    expect(puddles.length).toBeGreaterThanOrEqual(1);
    for (const z of puddles) {
      expect(z.shape).toEqual({ kind: 'circle', r: 64 });
      expect(z.duration).toBeCloseTo(5);
    }
    const hit = player.damageTaken;
    runTicks(world, Math.round(1.5 / DT), {}, () => {
      player.iframes = 0;
      return false;
    });
    expect(zoneSlow(player)).toBeCloseTo(0.4);
    // 끈적한 자리는 피해가 없다
    expect(player.damageTaken).toBe(hit);
  });

  it('eb.sauce 를 직접 던지면 tx, ty 에 떨어진다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'yangnyeom', 300, 0);
    holdStill(e);
    enemyCtx(world).shoot(e, { proj: 'eb.sauce', angle: Math.PI, speed: 300, damage: 6, tx: 100, ty: 50 });
    runTicks(world, Math.round(1.0 / DT));
    const z = world.zones.find((q) => q.team === 1 && q.visual === 'web');
    expect(z).toBeDefined();
    expect(z!.x).toBeCloseTo(100);
    expect(z!.y).toBeCloseTo(50);
    // (100, 50) 은 밤손님에게서 40 넘게 떨어져 있다
    expect(player.damageTaken).toBe(0);
  });
});

describe('불닭 buldak', () => {
  it('달려와 0.95초 전조 뒤 터진다: 18 과 화상, 그리고 제풀에 쓰러진다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'buldak', 260, 0);
    runTicks(world, 300, {}, () => e.anim === 'windup');
    const tele = world.zones.find((z) => z.team === 1 && z.visual === 'telegraph' && z.ownerId === e.id);
    expect(tele?.shape).toEqual({ kind: 'circle', r: 84 });
    expect(tele!.delay).toBeCloseTo(0.95);
    expect(player.damageTaken).toBe(0);
    const wait = runTicks(world, 120, {}, () => player.damageTaken > 0);
    expect(wait).toBeGreaterThanOrEqual(Math.floor(0.9 / DT));
    expect(player.damageTaken).toBeCloseTo(18);
    expect(player.statuses.find((s) => s.id === 'burn')?.power).toBeCloseTo(4);
    expect(e.dead).toBe(true);
  });

  it('터지기 전에 잡으면 아무 일도 없다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'buldak', 260, 0);
    runTicks(world, 300, {}, () => e.anim === 'windup');
    playerCtx(player).hit(e, { damage: 1e4, raw: true });
    runTicks(world, 120);
    expect(e.dead).toBe(true);
    expect(player.damageTaken).toBe(0);
  });
});

describe('호객꾼 hogaekkun', () => {
  it('옆걸음으로 거리를 재다가 전조 뒤 4.6초를 모아 운다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'hogaekkun', 400, 0);
    const mate = spawnTestEnemy(world, 'dakbal', 420, 60);
    holdStill(mate);
    // 옆걸음: 거리 안에 있으면 표적 둘레로 돈다
    runTicks(world, 90);
    expect(Math.abs(e.y)).toBeGreaterThan(20);
    const d = Math.hypot(e.x, e.y);
    expect(d).toBeGreaterThan(300);
    expect(d).toBeLessThan(500);

    runTicks(world, 600, {}, () => e.anim === 'windup');
    expect(e.anim).toBe('windup');
    const w0 = runTicks(world, 60, {}, () => e.anim === 'crow');
    expect(w0).toBeGreaterThanOrEqual(Math.floor(0.5 / DT) - 1);
    const t0 = world.time;
    // 밤손님을 울음 안으로 들인다
    player.x = e.x - 120;
    player.y = e.y;
    mate.x = e.x + 60;
    mate.y = e.y;
    runTicks(world, 60 * 6, {}, () => {
      player.iframes = 0;
      player.x = e.x - 120;
      player.y = e.y;
      return countFx(world, 'crowRelease') > 0;
    });
    expect(world.time - t0).toBeGreaterThan(4.4);
    expect(world.time - t0).toBeLessThan(4.8);
    runTicks(world, 40, {}, () => player.damageTaken > 0);
    expect(player.damageTaken).toBeCloseTo(16);
    expect(buffMul(mate)).toBeCloseTo(1.35);
  });

  it('620 밖에서는 울기 시작하지 않고, 들어오면 운다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'hogaekkun', 660, 0);
    const pin = (x: number): (() => boolean) => () => {
      tough(player);
      e.x = x;
      e.y = 0;
      return countFx(world, 'crowCharge') > 0;
    };
    runTicks(world, Math.round(8 / DT), {}, pin(660));
    expect(countFx(world, 'crowCharge')).toBe(0);
    expect(e.anim).not.toBe('crow');
    const n = runTicks(world, Math.round(8 / DT), {}, pin(560));
    expect(n).toBeLessThan(Math.round(8 / DT));
    expect(countFx(world, 'crowCharge')).toBeGreaterThan(0);
  });
});

/** 밤손님이 새총(본보기 연장)으로 target 을 겨눠 쏘는 조작 */
function fireAt(player: Player, target: Enemy): () => ReturnType<typeof input>[] {
  return () => [input({ fire: true, aim: Math.atan2(target.y - player.y, target.x - player.x), aimDist: 300 })];
}

describe('함께 싸우기: 본보기 연장 · 본보기 닭과 섞어서', () => {
  it('새총으로 닭대가리를 떨구면 통닭은 날뛰고, 닭발은 대장을 물려받지 않는다. 졸개를 먼저 잡으면 아무 일도 없다', () => {
    const { world, player, log } = arena(11);
    expect(player.weapon.defId).toBe('saechong');
    const flock = spawnTestFlock(world, [{ enemy: 'dakdaegari', count: 1 }, { enemy: 'tongdak', count: 2 }, { enemy: 'dakbal', count: 3 }], 300, 0);
    const head = flock[0]!;
    holdStill(head);
    head.x = 300;
    head.y = 0;
    const tongs = flock.filter((e) => e.defId === 'tongdak');
    const feet = flock.filter((e) => e.defId === 'dakbal');
    expect(tongs).toHaveLength(2);
    expect(feet).toHaveLength(3);
    // 졸개는 왼쪽에서 오게 둔다(새총 탄이 오른쪽 대장에게 가는 길을 막지 않게)
    flock.slice(1).forEach((m, i) => {
      m.x = -280;
      m.y = -80 + i * 32;
    });

    // 졸개(닭발) 하나를 먼저 잡는다: 서열은 그대로라 통닭은 날뛰지 않는다
    playerCtx(player).hit(feet[0]!, { damage: 1e4, raw: true });
    runTicks(world, 30, {}, () => {
      tough(player);
      return false;
    });
    for (const t of tongs) expect(t.data.tg_until).toBeUndefined();

    // 새총으로 대장을 쏜다
    runTicks(world, 60 * 10, fireAt(player, head), () => {
      tough(player);
      return head.dead;
    });
    expect(head.dead).toBe(true);
    const kill = log.kills.find((k) => k.defId === 'dakdaegari');
    expect(kill?.leader).toBe(true);
    expect(kill?.source.kind).toBe('weapon');

    // 통닭은 굳지 않고 0.25초 안에 날뛰기 시작한다
    const knew = runTicks(world, 30, {}, () => {
      tough(player);
      return tongs.every((t) => t.data.tg_until !== undefined);
    });
    expect(knew).toBeLessThanOrEqual(15);
    let fast = 0;
    let n = 0;
    runTicks(world, Math.round(2 / DT), {}, () => {
      tough(player);
      for (const t of tongs) {
        n++;
        if (speed(t) > 150) fast++;
      }
      return false;
    });
    expect(fast / n).toBeGreaterThan(0.6);
    // 닭발은 굳었다가 다시 오고(noLeader), 무리에는 새 대장이 서지 않는다
    expect(flock.some((e) => !e.dead && e.leader)).toBe(false);
    const live = feet.filter((e) => !e.dead);
    expect(live.length).toBeGreaterThan(0);
    for (const f of live) expect(f.statuses.stun === undefined || f.statuses.stun.t <= 0).toBe(true);
  });

  it('호객꾼의 울음은 곁의 후라이드와 암탉(본보기)을 1.35배 빠르게 하고, 새총으로 쏘아 끊을 수 있다', () => {
    // 1) 끝까지 운다: 곁의 닭이 실제로 빨라진다
    {
      const { world, player } = arena(5);
      const h = spawnTestEnemy(world, 'hogaekkun', 420, 0);
      const fat = spawnTestEnemy(world, 'huraideu', 420, 90);
      const hen = spawnTestEnemy(world, 'amtak', 420, -90);
      const speedBefore = speed(fat);
      expect(speedBefore).toBeLessThan(1);
      // 울음이 터질 때까지 둘을 호객꾼 곁에 붙들어 둔다(걸음새는 그대로 돈다)
      runTicks(world, 60 * 14, {}, () => {
        tough(player);
        fat.x = h.x;
        fat.y = h.y + 90;
        hen.x = h.x;
        hen.y = h.y - 90;
        return countFx(world, 'crowRelease') > 0;
      });
      expect(countFx(world, 'crowRelease')).toBe(1);
      // 놓아준 뒤 쫓아오는 걸음을 잰다
      let fs = 0;
      let hs = 0;
      let k = 0;
      runTicks(world, 30, {}, () => {
        tough(player);
        if (fat.anim === 'walk' && hen.anim === 'walk') {
          fs += speed(fat);
          hs += speed(hen);
          k++;
        }
        return false;
      });
      expect(k).toBeGreaterThan(10);
      expect(fs / k).toBeCloseTo(50 * 1.35, 0);
      expect(hs / k).toBeCloseTo(78 * 1.35, 0);
    }
    // 2) 우는 동안 새총으로 쏜다: 울음이 터지지 않고 끊긴다
    {
      const { world, player, log } = arena(5);
      const h = spawnTestEnemy(world, 'hogaekkun', 420, 0);
      runTicks(world, 60 * 8, {}, () => {
        tough(player);
        return h.anim === 'crow';
      });
      expect(h.anim).toBe('crow');
      runTicks(world, 60 * 6, fireAt(player, h), () => {
        tough(player);
        return h.dead || countFx(world, 'crowRelease') > 0;
      });
      expect(countFx(world, 'crowRelease')).toBe(0);
      expect(h.dead).toBe(true);
      expect(log.counters.crowCuts).toBe(1);
    }
  });
});
