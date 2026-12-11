/**
 * N5 오경 닭 여덟과 닭 탄 둘(docs/plan/enemies.md 2장 · 7장)이 엔진 위에서 뜻대로 도는지 본다.
 * 닭마다 정의를 가르는 한 가지를 실제로 돌려 확인한다: 전조가 먼저 보이고, 그 뒤에 맞는다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { P } from '@/render/palette';
import { countFx, enemyCtx, holdStill, makeTestWorld, playerCtx, removeSkill, runTicks, spawnTestEnemy, spawnTestFlock } from '@/sim/testkit';
import type { Enemy, Player, Zone } from '@/sim/types';

type World = ReturnType<typeof makeTestWorld>['world'];

/** 시험 세상: 시작 재주를 걷어 내 닭이 재주에 맞지 않게 하고, 처음의 무적을 끈다 */
function quiet(): ReturnType<typeof makeTestWorld> {
  const t = makeTestWorld();
  for (const s of [...t.player.skills]) removeSkill(t.player, s.defId);
  t.player.iframes = 0;
  return t;
}

const sec = (s: number): number => Math.round(s * 60);
const kill = (player: Player, e: Enemy): void => {
  playerCtx(player).hit(e, { damage: 1e6, raw: true });
};
const zonesOf = (world: World, pick: (z: Zone) => boolean): Zone[] => world.zones.filter((z) => !z.dead && z.team === 1 && pick(z));
const isFire = (r: number) => (z: Zone): boolean => z.visual === 'fire' && z.shape.kind === 'circle' && z.shape.r === r;
const echoes = (world: World): Zone[] => zonesOf(world, (z) => z.visual === 'dawn' && z.color === P.dawnHot);
const crows = (world: World): Zone[] => zonesOf(world, (z) => z.visual === 'dawn' && z.color !== P.dawnHot);
const hasBurn = (p: Player): boolean => p.statuses.some((s) => s.id === 'burn');
const fxs = (world: World, kind: string) => world.fx.filter((f) => f.kind === kind);

describe('닭 탄', () => {
  it('eb.oil: 날아가는 동안은 맞지 않고, 떨어진 자리를 친 뒤 불 장판이 3.5초 남는다', () => {
    const { world, player } = quiet();
    const thrower = spawnTestEnemy(world, 'amtak', 300, 0);
    holdStill(thrower);
    enemyCtx(world).shoot(thrower, { proj: 'eb.oil', angle: Math.PI, speed: 300, damage: 10, tx: 0, ty: 0 });
    runTicks(world, sec(0.75));
    expect(player.damageTaken).toBe(0);
    expect(zonesOf(world, isFire(56)).length).toBe(0);
    const t = runTicks(world, 30, {}, () => player.damageTaken > 0);
    expect(t).toBeLessThan(15);
    expect(player.damageTaken).toBeCloseTo(10);
    const [fire] = zonesOf(world, isFire(56));
    expect(fire).toBeDefined();
    expect(fire.delay).toBeCloseTo(0.45);
    expect(fire.duration).toBeCloseTo(3.5);
    expect(Math.hypot(fire.x, fire.y)).toBeLessThan(1);
    // 불 위에 서 있으면 화상이 든다(맞은 뒤 무적이 풀린 다음 틱에)
    runTicks(world, sec(2), {}, () => hasBurn(player));
    expect(hasBurn(player)).toBe(true);
    runTicks(world, sec(3.6));
    expect(zonesOf(world, isFire(56)).length).toBe(0);
  });

  it('eb.oil: 던진 닭이 떨어지기 전에 쓰러져도 불은 붙는다', () => {
    const { world, player } = quiet();
    const thrower = spawnTestEnemy(world, 'amtak', 300, 0);
    holdStill(thrower);
    enemyCtx(world).shoot(thrower, { proj: 'eb.oil', angle: Math.PI, speed: 300, damage: 10, tx: -200, ty: 100 });
    kill(player, thrower);
    runTicks(world, sec(1));
    const [fire] = zonesOf(world, isFire(56));
    expect(fire).toBeDefined();
    expect(fire.x).toBeCloseTo(-200);
    expect(fire.y).toBeCloseTo(100);
  });

  it('eb.halo: 쏜 닭 둘레 84 를 초당 2 rad 로 돌고, 주인이 쓰러지면 다 꺼진다', () => {
    const { world, player } = quiet();
    const owner = spawnTestEnemy(world, 'amtak', 400, 0);
    holdStill(owner);
    for (let i = 0; i < 2; i++) enemyCtx(world).shoot(owner, { proj: 'eb.halo', angle: 0, speed: 0, damage: 8, life: 6, args: [i * Math.PI] });
    runTicks(world, 30);
    const halos = world.projectiles.filter((p) => p.defId === 'eb.halo');
    expect(halos.length).toBe(2);
    for (const h of halos) expect(Math.hypot(h.x - owner.x, h.y - owner.y)).toBeCloseTo(84, 0);
    const a0 = Math.atan2(halos[0].y - owner.y, halos[0].x - owner.x);
    runTicks(world, 15);
    const a1 = Math.atan2(halos[0].y - owner.y, halos[0].x - owner.x);
    expect(a1 - a0).toBeCloseTo(0.5, 1);
    kill(player, owner);
    runTicks(world, 2);
    expect(world.projectiles.filter((p) => p.defId === 'eb.halo').length).toBe(0);
  });
});

describe('불티', () => {
  it('쓰러진 자리에 불씨가 남는다: 0.45초 전조 뒤 타고 화상을 건다', () => {
    const { world, player } = quiet();
    const e = spawnTestEnemy(world, 'bulti', 0, 0);
    kill(player, e);
    runTicks(world, 1);
    expect(e.dead).toBe(true);
    const [ember] = zonesOf(world, isFire(26));
    expect(ember).toBeDefined();
    expect(ember.delay).toBeCloseTo(0.45);
    expect(ember.duration).toBeCloseTo(1.6);
    runTicks(world, sec(0.4));
    expect(player.damageTaken).toBe(0);
    const t = runTicks(world, sec(1), {}, () => player.damageTaken > 0);
    expect(t).toBeLessThan(sec(0.2));
    expect(player.damageTaken).toBeCloseTo(3);
    expect(hasBurn(player)).toBe(true);
    runTicks(world, sec(1.8));
    expect(zonesOf(world, isFire(26)).length).toBe(0);
  });

  it('불에 덜 타고 서리에 더 탄다', () => {
    const { world, player } = quiet();
    const a = spawnTestEnemy(world, 'bulti', 300, 0, { hpMul: 100 });
    const b = spawnTestEnemy(world, 'bulti', -300, 0, { hpMul: 100 });
    holdStill(a);
    holdStill(b);
    const ctx = playerCtx(player);
    ctx.hit(a, { damage: 10, element: 'fire', raw: true });
    ctx.hit(b, { damage: 10, element: 'frost', raw: true });
    runTicks(world, 1);
    expect(a.maxHp - a.hp).toBeCloseTo(5);
    expect(b.maxHp - b.hp).toBeCloseTo(14);
  });
});

describe('선소리', () => {
  it('전조 뒤 울음을 모으고, 3.6초 만에 다 울면 거짓 새벽이 퍼진다', () => {
    const { world } = quiet();
    const e = spawnTestEnemy(world, 'seonsori', 360, 0);
    const before = runTicks(world, sec(6), {}, () => e.anim === 'windup');
    expect(before).toBeGreaterThanOrEqual(sec(1.8));
    runTicks(world, sec(1), {}, () => e.crow > 0);
    expect(e.anim).toBe('crow');
    const ring = zonesOf(world, (z) => z.visual === 'telegraph' && z.shape.kind === 'ring');
    expect(ring.length).toBe(1);
    const t = runTicks(world, sec(5), {}, () => crows(world).length > 0);
    expect(t / 60).toBeGreaterThan(3.4);
    expect(t / 60).toBeLessThan(3.8);
    expect(countFx(world, 'crowRelease')).toBe(1);
  });

  it('우는 동안 잡으면 울음이 끊긴다', () => {
    const { world, player } = quiet();
    const e = spawnTestEnemy(world, 'seonsori', 360, 0);
    runTicks(world, sec(6), {}, () => e.crow > 0);
    runTicks(world, sec(1));
    kill(player, e);
    runTicks(world, sec(4));
    expect(crows(world).length).toBe(0);
    expect(countFx(world, 'crowCut')).toBe(1);
    expect(countFx(world, 'crowRelease')).toBe(0);
  });
});

describe('뒷소리', () => {
  it('대장 선소리가 다 울면 둘레의 뒷소리가 어긋나게 받아 운다', () => {
    const { world, player } = quiet();
    player.stats.setMods('test', [{ stat: 'maxHp', add: 900 }]);
    player.hp = player.maxHp;
    const flock = spawnTestFlock(world, [{ enemy: 'seonsori', count: 1 }, { enemy: 'dwitsori', count: 3 }], 380, 0);
    const [leader, ...backs] = flock;
    expect(leader.leader).toBe(true);
    runTicks(world, sec(10), {}, () => crows(world).length > 0);
    expect(crows(world).length).toBe(1);
    expect(echoes(world).length).toBe(0);
    const laidAt: number[] = [];
    runTicks(world, sec(0.6), {}, () => {
      const n = echoes(world).length;
      while (laidAt.length < n) laidAt.push(world.time);
      return false;
    });
    const got = echoes(world);
    expect(got.length).toBe(3);
    // 셋이 한꺼번에 받지 않고 0.25초 안에서 어긋난다
    expect(laidAt.length).toBe(3);
    expect(Math.max(...laidAt) - Math.min(...laidAt)).toBeGreaterThan(0);
    expect(Math.max(...laidAt) - Math.min(...laidAt)).toBeLessThanOrEqual(0.4);
    for (const z of got) {
      expect(z.shape).toEqual({ kind: 'circle', r: 170 });
      expect(z.delay).toBeCloseTo(0.7);
      expect(z.duration).toBe(0);
      // 받아 운 닭이 선 자리 (서로 밀치는 만큼은 비킨다)
      expect(backs.some((b) => Math.hypot(b.x - z.x, b.y - z.y) < 16)).toBe(true);
    }
    // 받아 우는 동안은 서서 목을 뺀다
    for (const b of backs) expect(b.anim).toBe('crow');
    const spots = backs.map((b) => [b.x, b.y]);
    runTicks(world, sec(0.2));
    backs.forEach((b, i) => expect(Math.hypot(b.x - spots[i][0], b.y - spots[i][1])).toBeLessThan(8));
    // 받아 운 소리는 받지 않는다: 3.5초 안에 더 늘지 않는다
    runTicks(world, sec(2));
    expect(echoes(world).length).toBe(0);
    expect(world.zones.filter((z) => z.visual === 'dawn' && z.color === P.dawnHot).length).toBe(0);
  });

  it('선소리의 울음을 끊으면 하나도 받아 울지 않는다', () => {
    const { world, player } = quiet();
    const [leader] = spawnTestFlock(world, [{ enemy: 'seonsori', count: 1 }, { enemy: 'dwitsori', count: 3 }], 380, 0);
    runTicks(world, sec(10), {}, () => leader.crow > 0);
    kill(player, leader);
    runTicks(world, sec(5));
    expect(crows(world).length).toBe(0);
    expect(countFx(world, 'crowRelease')).toBe(0);
    expect(world.zones.some((z) => z.visual === 'dawn')).toBe(false);
  });

  it('진짜 울음만 받는다. 새벽빛(dawnHot)이나 먼 울음, 대장 없는 무리는 받지 않는다', () => {
    const { world, player } = quiet();
    const ectx = enemyCtx(world);
    const lone = spawnTestEnemy(world, 'dwitsori', 300, 300);
    holdStill(lone);
    // 대장을 잃고 혼자 남은 뒷소리 (하나만 남으면 아무도 물려받지 않는다)
    const [boss, orphan] = spawnTestFlock(world, [{ enemy: 'amtak', count: 1 }, { enemy: 'dwitsori', count: 1 }], -300, 300);
    holdStill(boss);
    holdStill(orphan);
    kill(player, boss);
    runTicks(world, sec(2));
    expect(orphan.leader).toBe(false);
    const call = (x: number, y: number, color: string): void => {
      ectx.zone(null, { x, y, shape: { kind: 'circle', r: 100 }, visual: 'dawn', color, delay: 0.45, duration: 0, damage: 0 });
    };
    const echoedBy = (e: Enemy): boolean => echoes(world).some((z) => Math.hypot(z.x - e.x, z.y - e.y) < 1);
    call(300, 0, P.dawnHot);
    call(0, 300, P.dawnHot);
    expect(echoes(world).length).toBe(2);
    runTicks(world, sec(1.2));
    expect(echoes(world).length).toBe(0);
    expect(echoedBy(lone)).toBe(false);
    // 460 밖의 울음
    call(300, 300 + 500, P.dawn);
    runTicks(world, sec(1.2));
    expect(echoedBy(lone)).toBe(false);
    // 가까운 진짜 울음: 무리 없는 뒷소리는 받고, 대장 잃은 뒷소리는 받지 않는다
    call(0, 300, P.dawn);
    runTicks(world, sec(0.8), {}, () => echoedBy(lone));
    expect(echoedBy(lone)).toBe(true);
    expect(echoedBy(orphan)).toBe(false);
    expect(lone.anim).toBe('crow');
    // 받아 운 소리는 0.7초 차오른 뒤 한 번 친다(반지름 170)
    player.x = lone.x;
    player.y = lone.y - 120;
    const t = runTicks(world, sec(1), {}, () => player.damageTaken > 0);
    expect(t).toBeGreaterThan(sec(0.3));
    expect(player.damageTaken).toBeCloseTo(10);
  });
});

describe('덜된용', () => {
  it('전조 뒤 부채꼴 불을 깔고, 서서 뿜는다. 각도는 처음 겨눈 대로다', () => {
    const { world, player } = quiet();
    const e = spawnTestEnemy(world, 'deoldoenyong', 220, 0);
    runTicks(world, sec(6), {}, () => e.anim === 'windup');
    expect(e.anim).toBe('windup');
    expect(player.damageTaken).toBe(0);
    runTicks(world, sec(1), {}, () => zonesOf(world, (z) => z.shape.kind === 'cone').length > 0);
    const [cone] = zonesOf(world, (z) => z.shape.kind === 'cone');
    expect(cone.shape).toEqual({ kind: 'cone', r: 300, arc: 0.9 });
    expect(cone.visual).toBe('fire');
    expect(cone.delay).toBeCloseTo(0.8);
    expect(cone.duration).toBeCloseTo(1.4);
    expect(Math.cos(cone.angle)).toBeLessThan(-0.95);
    const at = [e.x, e.y];
    runTicks(world, sec(0.7));
    expect(player.damageTaken).toBe(0);
    expect(e.anim).toBe('windup');
    runTicks(world, sec(0.4), {}, () => player.damageTaken > 0);
    expect(player.damageTaken).toBeCloseTo(6);
    expect(hasBurn(player)).toBe(true);
    expect(e.anim).toBe('attack');
    expect(cone.age).toBeGreaterThanOrEqual(cone.delay);
    runTicks(world, sec(1));
    expect(Math.hypot(e.x - at[0], e.y - at[1])).toBeLessThan(1);
  });

  it('뒤로 돌아간 밤손님은 불에 닿지 않는다', () => {
    const { world, player } = quiet();
    const e = spawnTestEnemy(world, 'deoldoenyong', 220, 0);
    runTicks(world, sec(6), {}, () => e.anim === 'windup');
    // 전조가 시작된 뒤 등 뒤로 돈다
    player.x = e.x + 120;
    player.y = e.y;
    runTicks(world, sec(1.5));
    const [cone] = zonesOf(world, (z) => z.shape.kind === 'cone');
    expect(cone.age).toBeGreaterThan(cone.delay);
    expect(Math.cos(cone.angle)).toBeLessThan(-0.95);
    runTicks(world, sec(1.4));
    expect(zonesOf(world, (z) => z.shape.kind === 'cone').length).toBe(0);
    expect(player.damageTaken).toBe(0);
  });
});

describe('횃불닭', () => {
  it('달린 자리에 40 마다 불길이 남는다', () => {
    const { world } = quiet();
    const e = spawnTestEnemy(world, 'hwaetbuldak', 420, 0);
    runTicks(world, sec(6), {}, () => e.anim === 'windup');
    const line = zonesOf(world, (z) => z.visual === 'telegraph' && z.shape.kind === 'line');
    expect(line.length).toBe(1);
    const x0 = e.x;
    expect(zonesOf(world, isFire(30)).length).toBe(0);
    runTicks(world, sec(1.6));
    const trail = zonesOf(world, isFire(30));
    expect(trail.length).toBeGreaterThanOrEqual(8);
    expect(trail.length).toBeLessThanOrEqual(11);
    for (const z of trail) {
      expect(z.delay).toBeCloseTo(0.45);
      expect(z.duration).toBeCloseTo(2.5);
      expect(z.x).toBeLessThan(x0);
      expect(Math.abs(z.y)).toBeLessThan(30);
    }
    const xs = trail.map((z) => z.x);
    for (let i = 1; i < xs.length; i++) expect(xs[i - 1] - xs[i]).toBeGreaterThan(39);
    // 걷는 동안에는 남기지 않는다
    runTicks(world, sec(3.2));
    expect(zonesOf(world, isFire(30)).length).toBe(0);
  });
});

describe('샛별', () => {
  it('표적이 갈 자리에 전조 원을 깔고 기름방울을 떨군다. 떨어지면 불이 남는다', () => {
    const { world, player } = quiet();
    const e = spawnTestEnemy(world, 'saetbyeol', 260, 0);
    expect(e.flying).toBe(true);
    runTicks(world, sec(6), {}, () => e.anim === 'windup');
    // 전조 0.5초 동안 아래로 걷는다
    runTicks(world, sec(1), { my: 1 }, () => zonesOf(world, (z) => z.visual === 'telegraph' && z.shape.kind === 'circle').length > 0);
    const [mark] = zonesOf(world, (z) => z.visual === 'telegraph' && z.shape.kind === 'circle');
    expect(mark.shape).toEqual({ kind: 'circle', r: 60 });
    expect(mark.delay).toBeCloseTo(0.85);
    expect(player.vy).toBeGreaterThan(100);
    expect(mark.y - player.y).toBeCloseTo(player.vy * 0.4, -1);
    const [oil] = world.projectiles.filter((p) => p.defId === 'eb.oil');
    expect(oil).toBeDefined();
    expect(oil.tx).toBeCloseTo(mark.x);
    expect(oil.ty).toBeCloseTo(mark.y);
    // 0.4초를 더 걸어 멈추면 떨어질 자리에 선다(계속 걸으면 지나친다)
    runTicks(world, sec(0.4), { my: 1 });
    expect(Math.hypot(player.x - mark.x, player.y - mark.y)).toBeLessThan(40);
    expect(player.damageTaken).toBe(0);
    runTicks(world, sec(1), {}, () => oil.dead);
    expect(player.damageTaken).toBeCloseTo(10);
    const [fire] = zonesOf(world, isFire(56));
    expect(Math.hypot(fire.x - mark.x, fire.y - mark.y)).toBeLessThan(1);
  });
});

describe('해무리', () => {
  it('등장 0.8초 뒤 불티 넷을 돌리고, 6초마다 π/4 어긋나게 다시 돌린다', () => {
    const { world } = quiet();
    const e = spawnTestEnemy(world, 'haemuri', 400, 0);
    holdStill(e);
    const halos = (): Array<{ a: number; d: number }> =>
      world.projectiles
        .filter((p) => !p.dead && p.defId === 'eb.halo')
        .map((p) => ({ a: Math.atan2(p.y - e.y, p.x - e.x), d: Math.hypot(p.x - e.x, p.y - e.y) }));
    runTicks(world, sec(0.25));
    expect(fxs(world, 'ring').length).toBe(0);
    runTicks(world, sec(0.1));
    const [ring] = fxs(world, 'ring');
    expect(ring?.c).toBe(P.dawn);
    expect(ring?.s).toBe(84);
    expect(halos().length).toBe(0);
    const t = runTicks(world, sec(1), {}, () => halos().length > 0);
    expect((t + sec(0.35)) / 60).toBeCloseTo(0.8, 1);
    const first = halos();
    expect(first.length).toBe(4);
    for (const h of first) expect(h.d).toBeCloseTo(84, 0);
    const turn = (a: number): number => ((a % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
    const phase1 = turn(first[0].a - 2 * (1 / 60));
    for (const h of first) expect(turn(h.a - first[0].a + 1e-6)).toBeLessThan(1e-3);
    runTicks(world, sec(6), {}, () => halos().length === 4 && world.projectiles.some((p) => p.defId === 'eb.halo' && p.age < 0.02 && !p.dead));
    const second = halos();
    expect(second.length).toBe(4);
    const phase2 = turn(second[0].a - 2 * (1 / 60));
    expect(Math.abs(phase2 - phase1)).toBeCloseTo(Math.PI / 4, 1);
  });

  it('닿은 불티는 꺼지고 다음 차례까지 그 자리가 빈다. 주인이 쓰러지면 다 꺼진다', () => {
    const { world, player } = quiet();
    const e = spawnTestEnemy(world, 'haemuri', 84, 0);
    holdStill(e);
    // 몸에서는 비켜 불티 길 위에 선다: 첫 불티(각도 0)가 0.5초 뒤에 닿는 자리
    player.x = e.x + 84 * Math.cos(1);
    player.y = e.y + 84 * Math.sin(1);
    const live = (): number => world.projectiles.filter((p) => !p.dead && p.defId === 'eb.halo').length;
    runTicks(world, sec(1.2), {}, () => live() === 4);
    expect(live()).toBe(4);
    runTicks(world, sec(1.5), {}, () => player.damageTaken > 0);
    expect(player.damageTaken).toBeCloseTo(8);
    expect(live()).toBe(3);
    // 맞은 뒤 무적이 풀려도 빈자리는 채워지지 않는다
    player.x = 600;
    runTicks(world, sec(3));
    expect(live()).toBe(3);
    runTicks(world, sec(4), {}, () => live() === 4);
    expect(live()).toBe(4);
    kill(player, e);
    runTicks(world, 2);
    expect(live()).toBe(0);
  });

  it('멀리서 맴도는 밤손님에게 느린 불티 여덟을 고리로 퍼뜨린다', () => {
    const { world } = quiet();
    const e = spawnTestEnemy(world, 'haemuri', 400, 0);
    const t = runTicks(world, sec(6), {}, () => e.anim === 'windup');
    expect(t).toBeGreaterThanOrEqual(sec(3));
    const embers = (): number => world.projectiles.filter((p) => !p.dead && p.defId === 'eb.ember').length;
    expect(embers()).toBe(0);
    const w = runTicks(world, sec(1), {}, () => embers() > 0);
    expect(w).toBeGreaterThanOrEqual(sec(0.65));
    expect(embers()).toBe(8);
  });
});

describe('순장닭', () => {
  it('평소에는 둘러서 있다가, 대장이 쓰러지면 굳었다 풀린 뒤 달려와 터진다', () => {
    const { world, player } = quiet();
    player.stats.setMods('test', [{ stat: 'maxHp', add: 900 }]);
    player.hp = player.maxHp;
    const [leader, ...wings] = spawnTestFlock(world, [{ enemy: 'amtak', count: 1 }, { enemy: 'sunjangdak', count: 3 }], 0, 320);
    holdStill(leader);
    runTicks(world, sec(4));
    for (const w of wings) {
      expect(w.dead).toBe(false);
      expect(Math.hypot(w.x - player.x, w.y - player.y)).toBeGreaterThan(200);
    }
    expect(player.damageTaken).toBe(0);
    const ringsBefore = fxs(world, 'ring').length;
    kill(player, leader);
    const down = world.time;
    // 0.8초 동안은 굳어 있다
    runTicks(world, sec(0.7));
    expect(fxs(world, 'ring').length).toBe(ringsBefore);
    runTicks(world, sec(0.3));
    const lit = fxs(world, 'ring').slice(ringsBefore);
    expect(lit.length).toBe(3);
    for (const f of lit) expect(f.c).toBe(P.vermilion);
    const gap = Math.min(...wings.map((w) => Math.hypot(w.x - player.x, w.y - player.y)));
    runTicks(world, sec(0.5));
    // 두 배 빠르기로 다가온다 (88 × 2 = 176 이면 0.5초에 88)
    const gap2 = Math.min(...wings.map((w) => Math.hypot(w.x - player.x, w.y - player.y)));
    expect(gap - gap2).toBeGreaterThan(60);
    expect(countFx(world, 'ember')).toBeGreaterThan(0);
    runTicks(world, sec(5), {}, () => player.damageTaken > 0);
    // 터지기는 새 대장 자리가 정해진 뒤(1.6초)부터, 전조 0.35 + 도화선 0.6 을 거친다
    expect(world.time - down).toBeGreaterThanOrEqual(1.6 + 0.35 + 0.6 - 0.02);
    expect(player.damageTaken).toBeCloseTo(20);
    expect(hasBurn(player)).toBe(true);
    expect(wings.some((w) => w.dead)).toBe(true);
    expect(countFx(world, 'explode')).toBeGreaterThan(0);
  });

  it('무리 없이 나온 순장닭은 처음부터 달려든다', () => {
    const { world, player } = quiet();
    const e = spawnTestEnemy(world, 'sunjangdak', 400, 0);
    const t = runTicks(world, sec(4), {}, () => Math.hypot(e.x - player.x, e.y - player.y) < 100);
    // 400 - 100 = 300 을 176 으로: 2초 안쪽
    expect(t).toBeLessThan(sec(2.2));
  });
});
