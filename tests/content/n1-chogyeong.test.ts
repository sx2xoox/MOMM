/**
 * 묶음 N1 — 초경 닭 여덟 (docs/plan/enemies.md §3).
 * 닭마다 설계서가 적은 한 생각이 실제 싸움에서 일어나는지 본다: 전조가 먼저 보이고, 전조가 끝난 뒤에 맞는다.
 * 서열을 읽는 닭(병아리 · 씨암탉 · 싸움닭)은 대장을 쓰러뜨려 본다.
 */
import { describe, expect, it } from 'vitest';
import '@/content';
import { allProblems, checkContent, registeredContent } from '@/content/_lib/gate';
import type { ContentSet } from '@/content/_lib/gate';
import { Props } from '@/sim/registry';
import { countFx, holdStill, input, makeTestWorld as baseWorld, playerCtx, removeSkill, runTicks, spawnTestEnemy, spawnTestFlock } from '@/sim/testkit';
import type { Enemy, Player } from '@/sim/types';
import { DT } from '@/sim/types';
import type { SimProp } from '@/sim/internal';
import type { World } from '@/sim/world';
import { gateEnv } from './_gate';

const IDS = ['byeongari', 'amtak', 'jangdak', 'moijumeoni', 'ureumdak', 'ssiamtak', 'ssaumdak', 'tojongdak'];
const SOURCES = import.meta.glob(
  [
    '/src/content/enemies/byeongari.ts',
    '/src/content/enemies/amtak.ts',
    '/src/content/enemies/jangdak.ts',
    '/src/content/enemies/moijumeoni.ts',
    '/src/content/enemies/ureumdak.ts',
    '/src/content/enemies/ssiamtak.ts',
    '/src/content/enemies/ssaumdak.ts',
    '/src/content/enemies/tojongdak.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

/** 시험 세상. 밤손님은 쏘지 않고, 처음 쥔 재주도 내려놓는다(닭을 건드리는 것은 시험만 한다) */
function makeTestWorld(): ReturnType<typeof baseWorld> {
  const w = baseWorld();
  for (const s of [...w.player.skills]) removeSkill(w.player, s.defId);
  expect(w.player.skills.length).toBe(0);
  return w;
}

const sec = (s: number): number => Math.round(s / DT);
const dist = (e: Enemy, p: Player): number => Math.hypot(e.x - p.x, e.y - p.y);
const meanDist = (list: Enemy[], p: Player): number => list.reduce((s, e) => s + dist(e, p), 0) / Math.max(1, list.length);
const speed = (e: Enemy): number => Math.hypot(e.vx, e.vy);
const enemyTele = (world: World): boolean => world.zones.some((z) => !z.dead && z.team === 1 && z.visual === 'telegraph');

/** 첫 피해까지: 전조가 먼저 섰는지, 전조에서 맞기까지 몇 초인지, 전조를 시작한 거리, 첫 피해가 얼마인지 */
function firstHit(
  world: World,
  player: Player,
  e: Enemy,
  limit: number,
): { windupAt: number; windupLen: number; windupDist: number; hitAt: number; tele: boolean; damage: number } {
  let windupAt = -1;
  let windupEnd = -1;
  let windupDist = -1;
  let tele = false;
  let tick = 0;
  const before = player.damageTaken;
  runTicks(world, sec(limit), {}, () => {
    tick++;
    if (windupAt < 0 && e.anim === 'windup') {
      windupAt = tick;
      windupDist = dist(e, player);
    }
    if (windupAt >= 0 && windupEnd < 0 && e.anim !== 'windup') windupEnd = tick;
    if (windupAt >= 0 && enemyTele(world)) tele = true;
    return player.damageTaken > before;
  });
  return { windupAt: windupAt * DT, windupLen: (windupEnd - windupAt) * DT, windupDist, hitAt: tick * DT, tele, damage: player.damageTaken - before };
}

/** seconds 동안 돌리며, e 가 걷는 틱의 평균 빠르기 (걸은 틱이 없으면 0) */
function walkSpeed(world: World, e: Enemy, seconds: number): number {
  let sum = 0;
  let n = 0;
  runTicks(world, sec(seconds), {}, () => {
    if (!e.dead && e.anim === 'walk') {
      sum += speed(e);
      n++;
    }
    return false;
  });
  return n > 0 ? sum / n : 0;
}

describe('N1 초경 닭: 문지기', () => {
  it('여덟이 다 등록되고 검사를 지난다', () => {
    const all = registeredContent();
    const enemies = all.enemies.filter((d) => IDS.includes(d.id));
    expect(enemies.map((d) => d.id).sort()).toEqual([...IDS].sort());
    const report = checkContent({ enemies } as Partial<ContentSet>, gateEnv({ sources: SOURCES }));
    const problems = allProblems(report);
    expect(problems, problems.join('\n')).toEqual([]);
  });
});

describe('N1 초경 닭: 하는 일', () => {
  it('병아리: 대장이 쓰러지면 기절이 풀린 뒤 2.2초 달아났다가 다시 몰려든다. 무리 없는 병아리는 달아나지 않는다', () => {
    const { world, player } = makeTestWorld();
    player.iframes = 1e9;
    const flock = spawnTestFlock(world, [{ enemy: 'amtak', count: 1 }, { enemy: 'byeongari', count: 5 }], 420, 0);
    const lone = spawnTestEnemy(world, 'byeongari', -420, 0);
    const hen = flock[0]!;
    expect(hen.leader).toBe(true);
    holdStill(hen);
    const chicks = flock.slice(1);
    for (const c of chicks) expect(c.def.noLeader).toBe(true);
    runTicks(world, sec(1));
    // 몰려든다
    const d0 = meanDist(chicks, player);
    expect(d0).toBeLessThan(400);
    const feathers0 = countFx(world, 'feathers');
    playerCtx(player).hit(hen, { damage: 1e6, raw: true });
    expect(hen.dead).toBe(true);
    // 기절 0.8초가 풀리는 틱에 안다
    runTicks(world, sec(1.1));
    expect(countFx(world, 'feathers') - feathers0).toBeGreaterThanOrEqual(chicks.length);
    const a = meanDist(chicks, player);
    const loneA = dist(lone, player);
    runTicks(world, sec(1.6));
    // 대장이 쓰러진 지 2.7초: 아직 달아나는 중
    expect(meanDist(chicks, player) - a).toBeGreaterThan(60);
    // 무리 없는 병아리는 그동안 줄곧 다가왔다
    expect(dist(lone, player)).toBeLessThan(loneA - 60);
    runTicks(world, sec(0.6));
    // 3.3초: 다시 몰려든다
    const b = meanDist(chicks, player);
    runTicks(world, sec(1));
    expect(meanDist(chicks, player)).toBeLessThan(b - 40);
  });

  it('암탉: 다가와 전조 0.4초 뒤 짧게 내지른다 (피해 9)', () => {
    const { world, player } = makeTestWorld();
    player.iframes = 0;
    const e = spawnTestEnemy(world, 'amtak', 400, 0);
    const r = firstHit(world, player, e, 12);
    expect(r.windupAt).toBeGreaterThan(0);
    expect(r.tele).toBe(true);
    expect(Math.abs(r.windupLen - 0.4)).toBeLessThanOrEqual(DT * 1.5);
    expect(r.hitAt - r.windupAt).toBeGreaterThanOrEqual(0.4 - DT);
    expect(r.damage).toBeCloseTo(9);
    // 붙어야 내지른다: 400 에서 걸어와 110 안에 들어서야 전조를 시작한다
    expect(r.windupDist).toBeGreaterThan(0);
    expect(r.windupDist).toBeLessThanOrEqual(112);
  });

  it('장닭: 1.5초 뒤부터 멀리서 전조 0.7초를 보이고 달려든다 (피해 14)', () => {
    const { world, player } = makeTestWorld();
    player.iframes = 0;
    const e = spawnTestEnemy(world, 'jangdak', 400, 0);
    const r = firstHit(world, player, e, 8);
    expect(r.windupAt).toBeGreaterThanOrEqual(1.5 - DT);
    expect(r.tele).toBe(true);
    expect(Math.abs(r.windupLen - 0.7)).toBeLessThanOrEqual(DT * 1.5);
    expect(r.hitAt - r.windupAt).toBeGreaterThanOrEqual(0.7 - DT);
    expect(r.damage).toBeCloseTo(14);
    // 돌진이 끝나면 0.7초 굳는다(되받아칠 틈): 그동안 걷지 않는다
    runTicks(world, sec(1), {}, () => e.anim !== 'attack');
    const x0 = e.x;
    const y0 = e.y;
    const still = runTicks(world, sec(2), {}, () => e.anim === 'walk' || e.anim === 'windup');
    expect(still * DT).toBeGreaterThanOrEqual(0.7 - 2 * DT);
    expect(Math.hypot(e.x - x0, e.y - y0)).toBeLessThan(20);
    // 너무 가까우면(150 안) 달려들지 않는다
    const near = makeTestWorld();
    const n = spawnTestEnemy(near.world, 'jangdak', 100, 0);
    near.player.iframes = 1e9;
    let wound = false;
    runTicks(near.world, sec(4), {}, () => {
      if (n.anim === 'windup' && dist(n, near.player) < 150) wound = true;
      // 붙어 있게 붙든다
      n.x = near.player.x + 100;
      n.y = near.player.y;
      return false;
    });
    expect(wound).toBe(false);
  });

  it('모이주머니: 거리를 재다 전조 0.55초 뒤 모이알 세 발을 부채로 뱉는다 (한 발 7)', () => {
    const { world, player } = makeTestWorld();
    player.iframes = 0;
    const e = spawnTestEnemy(world, 'moijumeoni', 120, 0);
    // 너무 가까우면 물러선다
    runTicks(world, sec(0.8));
    expect(dist(e, player)).toBeGreaterThan(150);
    let windupAt = -1;
    let tick = 0;
    runTicks(world, sec(8), {}, () => {
      tick++;
      if (windupAt < 0 && e.anim === 'windup') windupAt = tick;
      return world.projectiles.some((p) => p.defId === 'eb.pellet');
    });
    expect(windupAt).toBeGreaterThan(0);
    expect((tick - windupAt) * DT).toBeGreaterThanOrEqual(0.55 - DT);
    const pellets = world.projectiles.filter((p) => p.defId === 'eb.pellet' && p.team === 1);
    expect(pellets.length).toBe(3);
    const angles = pellets.map((p) => p.angle).sort((x, y) => x - y);
    expect(angles[2]! - angles[0]!).toBeCloseTo(0.36, 2);
    runTicks(world, sec(4), {}, () => player.damageTaken > 0);
    expect(player.damageTaken).toBeCloseTo(7);
  });

  it('울음닭: 2.5초 뒤 전조를 보이고 운다. 다 울면 거짓 새벽(16), 울다 쓰러지면 울음이 끊긴다', () => {
    // 다 울게 둔다
    {
      const { world, player } = makeTestWorld();
      player.iframes = 0;
      const e = spawnTestEnemy(world, 'ureumdak', 380, 0);
      let windup = false;
      const n = runTicks(world, sec(10), {}, () => {
        if (e.anim === 'windup') windup = true;
        return e.anim === 'crow';
      });
      expect(windup).toBe(true);
      expect(n * DT).toBeGreaterThanOrEqual(2.5);
      expect(countFx(world, 'crowCharge')).toBe(1);
      // 울음 고리 안으로 들어가 선다(게이지가 다 차기 전)
      player.x = e.x - 150;
      player.y = e.y;
      runTicks(world, sec(5.5));
      expect(countFx(world, 'crowRelease')).toBe(0);
      runTicks(world, sec(1.5), {}, () => player.damageTaken > 0);
      expect(countFx(world, 'crowRelease')).toBe(1);
      expect(player.damageTaken).toBeCloseTo(16);
    }
    // 울다 쓰러지면 끊긴다
    {
      const { world, player, log } = makeTestWorld();
      player.iframes = 1e9;
      const e = spawnTestEnemy(world, 'ureumdak', 380, 0);
      runTicks(world, sec(10), {}, () => e.anim === 'crow');
      runTicks(world, sec(2));
      const gauge = e.crow;
      expect(gauge).toBeGreaterThan(0.2);
      // 맞으면 게이지가 깎인다
      playerCtx(player).hit(e, { damage: 10, raw: true });
      expect(e.crow).toBeLessThan(gauge);
      playerCtx(player).hit(e, { damage: 1e6, raw: true });
      runTicks(world, 2);
      expect(countFx(world, 'crowCut')).toBe(1);
      expect(log.counters.crowCuts).toBe(1);
      runTicks(world, sec(6));
      expect(countFx(world, 'crowRelease')).toBe(0);
    }
  });

  it('울음닭: 620 밖에서는 울지 않는다. 사이 안에서는 옆걸음 없이 서고, 다가가면 뒷걸음친다', () => {
    // 멀리(900)서 나오면 다가오다가 620 안에 들어서야 전조를 시작한다 (warmup 2.5초는 그 전에 지난다)
    {
      const { world, player } = makeTestWorld();
      player.iframes = 1e9;
      const e = spawnTestEnemy(world, 'ureumdak', 900, 0);
      const n = runTicks(world, sec(12), {}, () => e.anim === 'windup');
      expect(e.anim).toBe('windup');
      expect(n * DT).toBeGreaterThan(3.5);
      expect(dist(e, player)).toBeLessThanOrEqual(621);
    }
    // 사이(300 ~ 460) 안: 서 있는다
    {
      const { world } = makeTestWorld();
      const e = spawnTestEnemy(world, 'ureumdak', 380, 0);
      runTicks(world, sec(2));
      expect(Math.hypot(e.x - 380, e.y)).toBeLessThan(8);
    }
    // 너무 가깝다(200): 곧게 뒷걸음친다
    {
      const { world } = makeTestWorld();
      const e = spawnTestEnemy(world, 'ureumdak', 200, 0);
      runTicks(world, sec(1.5));
      expect(e.x).toBeGreaterThan(260);
      expect(Math.abs(e.y)).toBeLessThan(5);
    }
  });

  it('울음닭: 다 울면 고리(300) 안의 닭이 북돋워져 1.3배로 걷는다', () => {
    const { world, player } = makeTestWorld();
    player.iframes = 1e9;
    const e = spawnTestEnemy(world, 'ureumdak', 380, 0);
    runTicks(world, sec(10), {}, () => e.anim === 'crow');
    runTicks(world, sec(5.2));
    const near = spawnTestEnemy(world, 'amtak', e.x, e.y + 60);
    const far = spawnTestEnemy(world, 'amtak', -380, -300);
    runTicks(world, sec(2), {}, () => countFx(world, 'crowRelease') > 0);
    expect(countFx(world, 'crowRelease')).toBe(1);
    expect(Math.hypot(near.x - e.x, near.y - e.y)).toBeLessThan(300);
    const a = { near: 0, far: 0, n: 0 };
    runTicks(world, sec(1), {}, () => {
      if (near.anim === 'walk' && far.anim === 'walk') {
        a.near += speed(near);
        a.far += speed(far);
        a.n++;
      }
      return false;
    });
    expect(a.n).toBeGreaterThan(30);
    expect(a.near / a.far).toBeCloseTo(1.3, 1);
  });

  it('씨암탉: 전조 0.8초 뒤 병아리 셋을 제 무리로 부른다. 아홉까지. 쓰러지면 부른 병아리가 흩어진다', () => {
    const { world, player } = makeTestWorld();
    player.iframes = 1e9;
    const [hen] = spawnTestFlock(world, [{ enemy: 'ssiamtak', count: 1 }], 420, 0);
    expect(hen!.leader).toBe(true);
    const mine = (): Enemy[] => world.enemies.filter((o) => !o.dead && o.defId === 'byeongari' && o.flockId === hen!.flockId);
    let windupAt = -1;
    let tick = 0;
    runTicks(world, sec(6), {}, () => {
      tick++;
      if (windupAt < 0 && hen!.anim === 'windup') windupAt = tick;
      return mine().length > 0;
    });
    expect(windupAt * DT).toBeGreaterThanOrEqual(2 - DT);
    expect((tick - windupAt) * DT).toBeGreaterThanOrEqual(0.8 - DT);
    expect(mine().length).toBe(3);
    // 7초마다 셋씩: 22초 안에 아홉이 차고, 그 뒤로는 더 부르지 않는다
    let most = 0;
    runTicks(world, sec(32), {}, () => {
      most = Math.max(most, mine().length);
      return false;
    });
    expect(most).toBe(9);
    // 크다: 잘 밀리지 않는다
    expect(hen!.def.mass).toBe(3);
    const chicks = mine();
    playerCtx(player).hit(hen!, { damage: 1e6, raw: true });
    runTicks(world, sec(1.1));
    const a = meanDist(chicks, player);
    runTicks(world, sec(1.4));
    expect(meanDist(chicks, player) - a).toBeGreaterThan(60);
  });

  it('싸움닭: 날아차기는 착지 원이 먼저 보이고 맞는다 (피해 12)', () => {
    const { world, player } = makeTestWorld();
    player.iframes = 0;
    const e = spawnTestEnemy(world, 'ssaumdak', 260, 0);
    const r = firstHit(world, player, e, 8);
    expect(r.windupAt).toBeGreaterThan(0);
    expect(r.tele).toBe(true);
    // 전조 0.5초 + 공중 0.55초
    expect(r.hitAt - r.windupAt).toBeGreaterThanOrEqual(0.5 + 0.55 - 2 * DT);
    expect(r.damage).toBeCloseTo(12);
  });

  it('싸움닭: 대장을 잃으면 굳었다가 6초 동안 1.7배로 달린다(불씨를 흘린다). 그 뒤 가라앉는다', () => {
    const { world, player } = makeTestWorld();
    player.iframes = 1e9;
    const flock = spawnTestFlock(world, [{ enemy: 'jangdak', count: 1 }, { enemy: 'ssaumdak', count: 2 }], 600, 0);
    holdStill(flock[0]!);
    const fighters = flock.slice(1);
    // 표적과 멀리 두어 날아차기(120 ~ 300)가 끼지 않게 한다
    const park = (): void => {
      for (const f of fighters) {
        f.x = 620;
        f.y = (f.y > 0 ? 1 : -1) * 40;
      }
    };
    runTicks(world, 30);
    const calm = fighters.map(speed);
    for (const v of calm) expect(v).toBeGreaterThan(60);
    const ring0 = countFx(world, 'ring');
    park();
    playerCtx(player).hit(flock[0]!, { damage: 1e6, raw: true });
    // 0.8초 굳는다
    runTicks(world, sec(0.5));
    for (const f of fighters) expect(speed(f)).toBeLessThan(calm[0]! * 0.5);
    expect(countFx(world, 'ring')).toBe(ring0);
    runTicks(world, sec(0.7));
    expect(countFx(world, 'ring')).toBeGreaterThan(ring0);
    for (const f of fighters) expect(speed(f) / calm[0]!).toBeGreaterThan(1.5);
    const ember0 = countFx(world, 'ember');
    park();
    runTicks(world, 30);
    expect(countFx(world, 'ember')).toBeGreaterThan(ember0);
    park();
    runTicks(world, sec(5.5));
    park();
    runTicks(world, 20);
    const ember1 = countFx(world, 'ember');
    runTicks(world, 40);
    expect(countFx(world, 'ember')).toBe(ember1);
    for (const f of fighters) if (f.anim === 'walk') expect(speed(f) / calm[0]!).toBeLessThan(1.25);
  });

  it('토종닭: 통통 뛰어 다가오고, 땅닭은 못 넘는 울타리를 날아 넘어 몸으로 친다 (8)', () => {
    const { world, player } = makeTestWorld();
    player.iframes = 0;
    // 싸움터를 가로지르는 울타리 하나 (밤손님과 닭 사이)
    const def = Props.get('ultari');
    const fence: SimProp = {
      id: world.newId(),
      defId: def.id,
      def,
      x: 220,
      y: 0,
      r: world.arena.h / 2,
      w: 30,
      h: world.arena.h,
      rect: true,
      solid: true,
      hp: Infinity,
      destructible: false,
      shake: 0,
      dead: false,
    };
    world.props.push(fence);
    world.propGrid.build(world.arena, world.props as SimProp[]);
    const hopper = spawnTestEnemy(world, 'tojongdak', 480, 0);
    const walker = spawnTestEnemy(world, 'amtak', 480, 260);
    expect(hopper.flying).toBe(true);
    // 뛰었다 쉬었다 한다
    let flips = 0;
    let last = hopper.anim;
    runTicks(world, sec(3), {}, () => {
      if (hopper.anim !== last && (hopper.anim === 'fly' || last === 'fly')) flips++;
      last = hopper.anim;
      return false;
    });
    expect(flips).toBeGreaterThanOrEqual(4);
    runTicks(world, sec(6), {}, () => player.damageTaken > 0);
    expect(hopper.x).toBeLessThan(fence.x - 15);
    expect(walker.x).toBeGreaterThan(fence.x + 15);
    expect(player.damageTaken).toBeCloseTo(8);
  });
});

describe('N1 초경 닭: 함께 섞일 때', () => {
  it('장닭이 이끄는 싸움닭 둘 · 병아리 넷: 대장을 잡으면 병아리는 흩어지고 싸움닭은 달려든다. 물려받은 싸움닭을 또 잡으면 남은 싸움닭이 다시 달려든다', () => {
    const { world, player } = makeTestWorld();
    player.iframes = 1e9;
    const flock = spawnTestFlock(world, [{ enemy: 'jangdak', count: 1 }, { enemy: 'ssaumdak', count: 2 }, { enemy: 'byeongari', count: 4 }], 560, 0);
    const [lead, first, second] = flock as [Enemy, Enemy, Enemy];
    const chicks = flock.slice(3);
    expect(lead.leader).toBe(true);
    holdStill(lead);
    const calm = walkSpeed(world, second, 0.5);
    expect(calm).toBeGreaterThan(60);

    // 첫 대장(장닭)이 쓰러진다
    const ring0 = countFx(world, 'ring');
    playerCtx(player).hit(lead, { damage: 1e6, raw: true });
    runTicks(world, sec(0.9));
    expect(countFx(world, 'ring') - ring0).toBe(2);
    const fleeFrom = meanDist(chicks, player);
    const rage = walkSpeed(world, second, 0.6);
    expect(rage / calm).toBeGreaterThan(1.5);
    expect(meanDist(chicks, player)).toBeGreaterThan(fleeFrom + 30);
    // 1.6초에 첫째 싸움닭이 물려받는다(수식어 하나 이상, 체력 ×1.5 에 수식어 배율). 물려받아도 원수 갚기는 이어진다
    runTicks(world, sec(0.2));
    expect(first.leader).toBe(true);
    expect(second.leader).toBe(false);
    expect(first.affixes.length).toBeGreaterThanOrEqual(1);
    expect(first.maxHp).toBeGreaterThan(38 * 1.4);
    expect(walkSpeed(world, second, 0.5) / calm).toBeGreaterThan(1.5);

    // 6초가 지나 가라앉은 뒤, 물려받은 대장을 또 잡는다 (남은 싸움닭은 밤손님에게 붙어 있지 않게 멀찍이 옮겨 둔다)
    runTicks(world, sec(6));
    second.x = 640;
    second.y = 40;
    expect(walkSpeed(world, second, 0.5) / calm).toBeLessThan(1.25);
    second.x = 640;
    second.y = 40;
    const ring1 = countFx(world, 'ring');
    playerCtx(player).hit(first, { damage: 1e6, raw: true });
    runTicks(world, sec(0.9));
    expect(countFx(world, 'ring') - ring1).toBe(1);
    expect(walkSpeed(world, second, 0.5) / calm).toBeGreaterThan(1.5);
  });

  it('울음닭과 새총: 울고 있는 울음닭을 기본 연장으로 쏘아 쓰러뜨리면 울음이 끊긴다', () => {
    const { world, player, log } = makeTestWorld();
    player.iframes = 1e9;
    expect(player.weapon.defId).toBe('saechong');
    const e = spawnTestEnemy(world, 'ureumdak', 380, 0);
    runTicks(world, sec(10), {}, () => e.anim === 'crow');
    const g0 = e.crow;
    expect(g0).toBeGreaterThan(0);
    const aim = Math.atan2(e.y - player.y, e.x - player.x);
    runTicks(world, sec(6), { fire: true, aim, aimDist: dist(e, player) }, () => e.dead);
    expect(e.dead).toBe(true);
    expect(log.counters.crowCuts).toBe(1);
    expect(countFx(world, 'crowCut')).toBe(1);
    runTicks(world, sec(1));
    expect(countFx(world, 'crowRelease')).toBe(0);
    expect(player.damageTaken).toBe(0);
  });

  it('씨암탉과 새총: 부른 병아리가 앞을 막아도, 씨암탉을 쏘아 쓰러뜨리면 병아리가 한꺼번에 흩어진다', () => {
    const { world, player } = makeTestWorld();
    player.iframes = 1e9;
    const [hen] = spawnTestFlock(world, [{ enemy: 'ssiamtak', count: 1 }], 360, 0) as [Enemy];
    const mine = (): Enemy[] => world.enemies.filter((o) => !o.dead && o.defId === 'byeongari' && o.flockId === hen.flockId);
    runTicks(world, sec(6), {}, () => mine().length >= 3);
    expect(mine().length).toBe(3);
    // 병아리(새로 부른 것까지)는 앞을 막기만 하고 쓰러지지 않는다: 새총이 병아리를 몇 마리 잡느냐(씨앗)에 시험이 흔들리지 않게
    const tough = (): void => {
      for (const c of mine()) if (c.maxHp < 1e7) c.hp = c.maxHp = 1e7;
    };
    tough();
    const hp0 = hen.hp;
    let shots = 0;
    runTicks(world, sec(20), (t) => {
      tough();
      if (t % 30 === 0) shots++;
      const aim = Math.atan2(hen.y - player.y, hen.x - player.x);
      return [input({ fire: true, aim, aimDist: dist(hen, player) })];
    }, () => hen.dead);
    expect(hen.hp).toBeLessThan(hp0);
    expect(hen.dead).toBe(true);
    const chicks = mine();
    expect(chicks.length).toBeGreaterThanOrEqual(3);
    // 병아리가 정말 앞을 막았다 (새총 알이 병아리에 맞았다)
    console.log('CHK', chicks.map((c) => [Math.round(c.hp), c.maxHp, Math.round(dist(c, player))].join('/')).join(' '), world.time.toFixed(1));
    expect(chicks.some((c) => c.hp < c.maxHp)).toBe(true);
    runTicks(world, sec(1));
    const a = meanDist(chicks, player);
    runTicks(world, sec(1.2));
    expect(meanDist(chicks, player) - a).toBeGreaterThan(40);
    expect(shots).toBeGreaterThan(0);
  });
});
