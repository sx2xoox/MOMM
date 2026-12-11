/**
 * N3 삼경 닭: naldalgyal · goreunal · hugyeran · bansuk · mineolgul · ppyeodak · ttangdak · aljigi.
 * 닭마다 그 닭의 한 생각이 엔진 위에서 실제로 일어나는지 본다(docs/plan/enemies.md 5장).
 * 공격은 전조가 먼저 보이고, 전조가 끝난 뒤에 맞는다. 끝의 묶음은 밤손님이 실제 연장으로 쏘며 여럿을 함께 잡는다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { P } from '@/render/palette';
import { Enemies } from '@/sim/registry';
import { countFx, holdStill, input, makeTestWorld, playerCtx, removeSkill, runTicks, spawnTestEnemy, spawnTestFlock } from '@/sim/testkit';
import { DT } from '@/sim/types';
import type { Enemy, Player, Projectile, Zone } from '@/sim/types';

type World = ReturnType<typeof makeTestWorld>['world'];

const IDS = ['naldalgyal', 'goreunal', 'hugyeran', 'bansuk', 'mineolgul', 'ppyeodak', 'ttangdak', 'aljigi'] as const;

/** 시험 세상: 시작 재주를 걷어 내 닭이 재주에 맞지 않게 하고, 밤손님은 쉽게 쓰러지지 않는다 */
function quiet(seed = 7): ReturnType<typeof makeTestWorld> {
  const t = makeTestWorld({ seed });
  for (const s of [...t.player.skills]) removeSkill(t.player, s.defId);
  t.player.maxHp = 1e6;
  t.player.hp = 1e6;
  t.player.iframes = 0;
  return t;
}

const sec = (s: number): number => Math.round(s / DT);
const hit = (player: Player, e: Enemy, damage: number, element: 'phys' | 'poison' | 'moon' = 'phys'): void => {
  playerCtx(player).hit(e, { damage, element, raw: true });
};
const kill = (player: Player, e: Enemy): void => hit(player, e, 1e7);
const zonesOf = (world: World, pick: (z: Zone) => boolean): Zone[] => world.zones.filter((z) => !z.dead && z.team === 1 && pick(z));
const statusOf = (p: Player, id: string): { power: number } | undefined => p.statuses.find((s) => s.id === id);
/** 밤손님이 받는 장판 둔화(엔진 안쪽 값) */
const zoneSlow = (p: Player): number => (p as unknown as { zoneSlow: number }).zoneSlow;
const shotsOf = (world: World, e: Enemy, proj: string): Projectile[] =>
  world.projectiles.filter((p) => !p.dead && p.team === 1 && p.ownerId === e.id && p.defId === proj);
const live = (world: World, id: string): Enemy[] => world.enemies.filter((e) => !e.dead && e.defId === id);
/** 낳은 알: 나올 닭과 id 가 같지만 정의는 엔진이 뽑은 알의 것이다 */
const isEgg = (e: Enemy): boolean => e.def !== Enemies.get(e.defId);
/** 밤손님이 제 연장으로 t 를 겨눠 쏜다(틱마다 다시 겨눈다) */
const shootAt = (player: Player, t: Enemy) => () => [
  input({ fire: true, aim: Math.atan2(t.y - player.y, t.x - player.x), aimDist: Math.hypot(t.x - player.x, t.y - player.y) }),
];
/** 이 닭이 깐 전조 선이 지금 보이는가 */
const lineOf = (world: World, e: Enemy): Zone | undefined => zonesOf(world, (z) => z.ownerId === e.id && z.visual === 'telegraph')[0];

describe('N3 삼경 닭: 등록과 수치', () => {
  it('여덟 닭이 명세의 수치로 등록되어 있다', () => {
    for (const id of IDS) expect(Enemies.find(id)).toBeDefined();
    const n = Enemies.get('naldalgyal');
    expect([n.tier, n.hp, n.speed, n.radius, n.mass, n.touch, n.xp, n.noLeader]).toEqual(['fodder', 10, 98, 9, 0.5, 6, 1, true]);
    expect(n.move).toEqual({ kind: 'swarm', jitter: 0.4 });
    const g = Enemies.get('goreunal');
    expect([g.tier, g.hp, g.speed, g.touch, g.noLeader, g.resist]).toEqual(['fodder', 14, 74, 0, true, { poison: 0.5 }]);
    const h = Enemies.get('hugyeran');
    expect([h.tier, h.hp, h.speed, h.radius, h.mass, h.touch, h.xp]).toEqual(['grunt', 45, 120, 16, 2, 0, 3]);
    expect(h.noLeader).toBeUndefined();
    expect(h.look.extras).toEqual([{ kind: 'crownGold', color: P.ochre, amount: 0.3 }]);
    const b = Enemies.get('bansuk');
    expect([b.tier, b.hp, b.speed, b.radius, b.mass, b.touch, b.xp, b.noLeader]).toEqual(['heavy', 80, 30, 18, 3, 8, 7, true]);
    const m = Enemies.get('mineolgul');
    expect([m.tier, m.hp, m.flying, m.resist]).toEqual(['grunt', 30, true, { phys: 0.85, moon: 1.3 }]);
    expect(m.move).toEqual({ kind: 'keepRange', min: 300, max: 440 });
    const p = Enemies.get('ppyeodak');
    expect([p.tier, p.hp, p.speed, p.touch, p.resist]).toEqual(['grunt', 28, 84, 9, { poison: 0.5 }]);
    const t = Enemies.get('ttangdak');
    expect([t.tier, t.hp, t.speed, t.touch, t.flying]).toEqual(['grunt', 32, 124, 8, true]);
    const a = Enemies.get('aljigi');
    expect([a.tier, a.hp, a.speed, a.radius, a.mass, a.touch, a.xp]).toEqual(['heavy', 100, 40, 21, 2.8, 10, 7]);
    expect(a.look.wattle).toBe(true);
    expect(a.move).toEqual({ kind: 'keepRange', min: 260, max: 420 });
  });

  it('공격마다 전조가 0.35초 이상이고, 울음은 620 안에서만 시작한다', () => {
    for (const id of IDS) for (const atk of Enemies.get(id).attacks ?? []) expect(atk.windup).toBeGreaterThanOrEqual(0.35);
    const crow = Enemies.get('mineolgul').attacks!.find((a) => a.kind === 'crow');
    expect(crow?.range).toEqual([0, 620]);
  });
});

describe('날달걀 naldalgyal', () => {
  it('흔들리며 몰려와 닿으면 6을 준다', () => {
    const { world, player } = quiet();
    const e = spawnTestEnemy(world, 'naldalgyal', 260, 0);
    runTicks(world, sec(0.5));
    expect(e.x).toBeLessThan(260 - 30);
    runTicks(world, sec(5), {}, () => player.damageTaken > 0);
    expect(player.damageTaken).toBeCloseTo(6);
  });

  it('깨진 자리에 노른자가 2.5초 남는다: 0.45초 예고 뒤 발만 묶고 다치게 하지는 않는다', () => {
    const { world, player } = quiet();
    const e = spawnTestEnemy(world, 'naldalgyal', 200, 0);
    holdStill(e);
    kill(player, e);
    runTicks(world, 1);
    const yolks = zonesOf(world, (z) => z.visual === 'web');
    expect(yolks.length).toBe(1);
    const [yolk] = yolks;
    expect(yolk.shape).toEqual({ kind: 'circle', r: 36 });
    expect(yolk.color).toBe(P.dawn);
    expect(yolk.delay).toBeCloseTo(0.45);
    expect(yolk.duration).toBeCloseTo(2.5);
    expect([yolk.x, yolk.y]).toEqual([200, 0]);
    // 멀리서 깨면 아무 일도 아니다
    runTicks(world, sec(0.6));
    expect(zoneSlow(player)).toBe(0);
    // 노른자를 밟으면 발이 묶인다
    player.x = 200;
    player.y = 0;
    // 장판은 0.15초마다 발을 붙든다
    runTicks(world, sec(0.2));
    expect(zoneSlow(player)).toBeCloseTo(0.35);
    runTicks(world, sec(1));
    expect(player.damageTaken).toBe(0);
    runTicks(world, sec(1.2));
    expect(zonesOf(world, (z) => z.visual === 'web').length).toBe(0);
  });

  it('예고가 끝나기 전에는 노른자 위에 서도 발이 묶이지 않는다', () => {
    const { world, player } = quiet();
    const e = spawnTestEnemy(world, 'naldalgyal', 0, 0);
    holdStill(e);
    kill(player, e);
    runTicks(world, sec(0.35));
    expect(zoneSlow(player)).toBe(0);
    runTicks(world, sec(0.2));
    expect(zoneSlow(player)).toBeCloseTo(0.35);
  });
});

describe('곯은알 goreunal', () => {
  it('굴러와 1.1초 전조 뒤 터진다: 12 와 중독, 그리고 그 자리에 냄새가 남는다', () => {
    const { world, player } = quiet();
    const e = spawnTestEnemy(world, 'goreunal', 220, 0);
    runTicks(world, sec(6), {}, () => e.anim === 'windup');
    expect(e.anim).toBe('windup');
    const tele = zonesOf(world, (z) => z.visual === 'telegraph' && z.ownerId === e.id);
    expect(tele[0]?.shape).toEqual({ kind: 'circle', r: 96 });
    expect(tele[0]!.delay).toBeCloseTo(1.1);
    expect(player.damageTaken).toBe(0);
    const wait = runTicks(world, sec(2), {}, () => player.damageTaken > 0);
    expect(wait).toBeGreaterThanOrEqual(sec(1.1) - 2);
    expect(player.damageTaken).toBeCloseTo(12);
    expect(statusOf(player, 'poison')?.power).toBeCloseTo(3);
    expect(e.dead).toBe(true);
    const smell = zonesOf(world, (z) => z.visual === 'poison');
    expect(smell.length).toBe(1);
    expect(smell[0].shape).toEqual({ kind: 'circle', r: 90 });
    expect(smell[0].color).toBe(P.ochre);
    expect(smell[0].delay).toBeCloseTo(0.45);
    expect(smell[0].duration).toBeCloseTo(4);
  });

  it('쏴서 먼저 깨도 냄새는 남는다: 밟으면 2 와 중독(초당 2), 4초 뒤 걷힌다', () => {
    const { world, player } = quiet();
    const e = spawnTestEnemy(world, 'goreunal', 300, 0);
    holdStill(e);
    kill(player, e);
    runTicks(world, sec(1));
    expect(player.damageTaken).toBe(0);
    const [smell] = zonesOf(world, (z) => z.visual === 'poison');
    expect([smell.x, smell.y]).toEqual([300, 0]);
    player.x = 300;
    player.y = 0;
    runTicks(world, sec(1), {}, () => player.damageTaken > 0);
    expect(player.damageTaken).toBeCloseTo(2);
    expect(statusOf(player, 'poison')?.power).toBeCloseTo(2);
    runTicks(world, sec(3.2));
    expect(zonesOf(world, (z) => z.visual === 'poison').length).toBe(0);
  });

  it('독에는 절반만 든다', () => {
    const { world, player } = quiet();
    const e = spawnTestEnemy(world, 'goreunal', 300, 0, { hpMul: 100 });
    holdStill(e);
    hit(player, e, 10, 'poison');
    expect(e.maxHp - e.hp).toBeCloseTo(5);
  });
});

describe('후계란 hugyeran', () => {
  it('잠든 알은 대장이 서 있는 동안 움직이지도 치지도 않고, 피해는 그대로 받는다', () => {
    const { world, player } = quiet();
    const [head, egg] = spawnTestFlock(world, [{ enemy: 'jangdak', count: 1 }, { enemy: 'hugyeran', count: 1 }], 300, 0);
    holdStill(head);
    const x0 = egg.x;
    const y0 = egg.y;
    let shown = 0;
    runTicks(world, sec(6), {}, () => {
      if (egg.anim !== 'idle') shown++;
      return false;
    });
    expect(shown).toBe(0);
    expect(Math.hypot(egg.x - x0, egg.y - y0)).toBeLessThan(1);
    expect(zonesOf(world, (z) => z.ownerId === egg.id).length).toBe(0);
    expect(player.damageTaken).toBe(0);
    expect(egg.data.hg_state).toBe(0);
    hit(player, egg, 10);
    expect(egg.maxHp - egg.hp).toBeCloseTo(10);
  });

  it('대장이 쓰러지면 굳었다 풀린 뒤 1초 동안 깨어나 체력을 가득 채우고, 굴러 와 들이받는다', () => {
    const { world, player } = quiet();
    const [head, egg] = spawnTestFlock(world, [{ enemy: 'jangdak', count: 1 }, { enemy: 'hugyeran', count: 1 }], 300, 0);
    holdStill(head);
    runTicks(world, 5);
    hit(player, egg, 20);
    world.fx.length = 0;
    kill(player, head);
    const t0 = world.time;
    runTicks(world, sec(2), {}, () => egg.data.hg_state === 1);
    // 기절 0.8초가 풀리는 틱에 안다(서열 도우미는 0.2초마다 본다)
    expect(world.time - t0).toBeGreaterThan(0.79);
    expect(world.time - t0).toBeLessThan(1.05);
    expect(countFx(world, 'shell')).toBe(1);
    expect(world.fx.some((f) => f.kind === 'ring' && f.c === P.dawn && f.s === 50)).toBe(true);
    const t1 = world.time;
    runTicks(world, 2);
    expect(egg.anim).toBe('windup');
    expect(egg.hp).toBeCloseTo(egg.maxHp - 20);
    runTicks(world, sec(1.2), {}, () => egg.data.hg_state === 2);
    expect(world.time - t1).toBeCloseTo(1, 1);
    expect(egg.hp).toBeCloseTo(egg.maxHp);

    // 깬 알: 표적 쪽으로 굴러 다가오다가, 몸짓 0.55초 뒤 선을 깔고 0.45초 뒤에 구른다.
    // (깨어나는 몸짓과 겹쳐 시작된 첫 공격은 건너뛰고, 걷다가 새로 고른 공격을 잰다)
    runTicks(world, sec(4), {}, () => egg.anim === 'walk');
    expect(egg.anim).toBe('walk');
    runTicks(world, sec(4), {}, () => egg.anim === 'windup');
    expect(egg.anim).toBe('windup');
    const d0 = player.damageTaken;
    const lined = (): boolean => zonesOf(world, (z) => z.ownerId === egg.id && z.visual === 'telegraph').length > 0;
    const w0 = runTicks(world, sec(1), {}, lined);
    expect(w0).toBeGreaterThanOrEqual(sec(0.55) - 1);
    const [line] = zonesOf(world, (z) => z.ownerId === egg.id && z.visual === 'telegraph');
    expect(line.shape).toEqual({ kind: 'line', len: 420, width: 36 });
    expect(line.delay).toBeCloseTo(0.45);
    expect(player.damageTaken).toBe(d0);
    const w1 = runTicks(world, sec(1.5), {}, () => player.damageTaken > d0);
    expect(w1).toBeGreaterThanOrEqual(sec(0.45));
    expect(player.damageTaken - d0).toBeCloseTo(13);
  });

  it('구르는 방향은 선을 깔 때 굳는다: 비켜서면 선을 따라 400 남짓 굴러가고 끝난다', () => {
    const { world, player } = quiet();
    const egg = spawnTestEnemy(world, 'hugyeran', 300, 0);
    runTicks(world, sec(5), {}, () => zonesOf(world, (z) => z.ownerId === egg.id && z.visual === 'telegraph').length > 0);
    const [line] = zonesOf(world, (z) => z.ownerId === egg.id && z.visual === 'telegraph');
    expect(line).toBeDefined();
    const x0 = egg.x;
    const y0 = egg.y;
    // 선에서 옆으로 비켜선다
    player.x = x0 - Math.cos(line.angle) * 200 - Math.sin(line.angle) * 260;
    player.y = y0 - Math.sin(line.angle) * 200 + Math.cos(line.angle) * 260;
    let rolled = 0;
    runTicks(world, sec(2), {}, () => {
      if (egg.anim === 'attack') rolled++;
      return rolled > 0 && egg.anim !== 'attack';
    });
    const dx = egg.x - x0;
    const dy = egg.y - y0;
    const along = dx * Math.cos(line.angle) + dy * Math.sin(line.angle);
    const across = -dx * Math.sin(line.angle) + dy * Math.cos(line.angle);
    expect(along).toBeGreaterThan(380);
    expect(along).toBeLessThanOrEqual(400);
    expect(Math.abs(across)).toBeLessThan(2);
    expect(rolled).toBeLessThanOrEqual(sec(0.56) + 2);
    expect(player.damageTaken).toBe(0);
  });

  it('벽에 부딪히면 거기서 멈춘다', () => {
    const { world, player } = quiet();
    const wall = world.arena.w / 2;
    player.x = wall - 60;
    const egg = spawnTestEnemy(world, 'hugyeran', wall - 260, 0);
    const lined = (): boolean => zonesOf(world, (z) => z.ownerId === egg.id && z.visual === 'telegraph').length > 0;
    runTicks(world, sec(6), {}, () => {
      player.x = wall - 60;
      player.y = 0;
      return lined();
    });
    expect(lined()).toBe(true);
    world.fx.length = 0;
    let rolled = 0;
    runTicks(world, sec(2), {}, () => {
      if (egg.anim === 'attack') rolled++;
      return rolled > 0 && egg.anim !== 'attack';
    });
    expect(rolled).toBeGreaterThan(0);
    expect(rolled).toBeLessThan(sec(0.4));
    expect(egg.x).toBeGreaterThan(wall - egg.radius - 24);
    expect(countFx(world, 'dust')).toBeGreaterThan(0);
  });

  it('무리 없이 나온 후계란은 처음부터 깨어 있고 절반 빠르기(60)로 굴러 온다', () => {
    const { world } = quiet();
    const egg = spawnTestEnemy(world, 'hugyeran', 300, 0);
    runTicks(world, 2);
    expect(egg.data.hg_state).toBe(2);
    const x0 = egg.x;
    runTicks(world, sec(0.5));
    expect(x0 - egg.x).toBeGreaterThan(25);
    expect(x0 - egg.x).toBeLessThan(35);
    expect(egg.anim).toBe('walk');
  });

  it('무리를 물려받으면 관까지 쓴다: 깨어나며 더 커진 체력을 가득 채운다', () => {
    const { world, player } = quiet();
    const [head, egg] = spawnTestFlock(
      world,
      [
        { enemy: 'jangdak', count: 1 },
        { enemy: 'hugyeran', count: 1 },
        { enemy: 'ppyeodak', count: 1 },
      ],
      300,
      0,
    );
    holdStill(head);
    runTicks(world, 5);
    kill(player, head);
    runTicks(world, sec(3), {}, () => egg.data.hg_state === 2);
    expect(egg.leader).toBe(true);
    // 체력 ×1.5 에 수식어의 몫이 더 곱해질 수 있다
    expect(egg.maxHp).toBeGreaterThanOrEqual(45 * 1.5 - 1e-6);
    expect(egg.scale).toBeGreaterThanOrEqual(1.12 - 1e-6);
    expect(egg.hp).toBeCloseTo(egg.maxHp);
    expect(egg.affixes.length).toBeGreaterThanOrEqual(1);
  });

  it('선을 깐 뒤 기다리다 굳으면, 풀린 뒤 선을 새로 깔고 0.45초를 다 보여 주고서야 구른다', () => {
    const { world, player } = quiet();
    const egg = spawnTestEnemy(world, 'hugyeran', 300, 0);
    runTicks(world, sec(5), {}, () => lineOf(world, egg) !== undefined);
    expect(lineOf(world, egg)).toBeDefined();
    runTicks(world, sec(0.2));
    playerCtx(player).applyStatus(egg, { id: 'stun', power: 1, duration: 1.2 });
    const freed = world.time + 1.2;
    // 틱마다 가장 늦게 깔린 선의 시각을 적고, 처음 구르는 틱에 견준다
    let laid = -Infinity;
    let rolledAt = -1;
    runTicks(world, sec(3), {}, () => {
      const z = lineOf(world, egg);
      if (z !== undefined) laid = Math.max(laid, world.time - z.age);
      if (egg.anim === 'attack') rolledAt = world.time;
      return rolledAt >= 0;
    });
    expect(rolledAt).toBeGreaterThan(freed);
    expect(laid).toBeGreaterThanOrEqual(freed - DT);
    expect(rolledAt - laid).toBeGreaterThanOrEqual(0.45 - 1e-6);
    // 굴러서 맞기 전에 선이 먼저 보였다
    expect(player.damageTaken).toBe(0);
  });

  it('구르다 굳으면 거기서 멈춘다: 풀린 뒤 선 없이 마저 구르지 않는다', () => {
    const { world, player } = quiet();
    const egg = spawnTestEnemy(world, 'hugyeran', 330, 0);
    runTicks(world, sec(6), {}, () => egg.anim === 'attack');
    expect(egg.anim).toBe('attack');
    runTicks(world, sec(0.1));
    const x0 = egg.x;
    playerCtx(player).applyStatus(egg, { id: 'stun', power: 1, duration: 1 });
    runTicks(world, sec(1) + 1);
    expect(egg.x).toBeCloseTo(x0, 0);
    let rolled = 0;
    const x1 = egg.x;
    runTicks(world, sec(0.4), {}, () => {
      if (egg.anim === 'attack') rolled++;
      return false;
    });
    expect(rolled).toBe(0);
    // 남은 구르기(약 330)를 마저 갔다면 밤손님에 닿았다. 걸어서(60) 온 만큼만 다가온다
    expect(x1 - egg.x).toBeLessThan(30);
    expect(player.damageTaken).toBe(0);
  });

  it('잠든 채로 깨지면 껍데기만 흩어진다', () => {
    const { world, player } = quiet();
    const [head, egg] = spawnTestFlock(world, [{ enemy: 'jangdak', count: 1 }, { enemy: 'hugyeran', count: 1 }], 300, 0);
    holdStill(head);
    runTicks(world, 5);
    world.fx.length = 0;
    kill(player, egg);
    expect(egg.dead).toBe(true);
    expect(countFx(world, 'shell')).toBe(1);
    runTicks(world, sec(2));
    expect(player.damageTaken).toBe(0);
  });
});

describe('반숙 bansuk', () => {
  it('닫힌 껍데기는 피해를 4분의 1만 들이고 파편이 튄다(0.3초에 한 번까지)', () => {
    const { world, player } = quiet();
    const e = spawnTestEnemy(world, 'bansuk', 600, 0);
    runTicks(world, 2);
    world.fx.length = 0;
    hit(player, e, 40);
    expect(e.maxHp - e.hp).toBeCloseTo(10);
    hit(player, e, 40);
    expect(e.maxHp - e.hp).toBeCloseTo(20);
    expect(countFx(world, 'shell')).toBe(1);
    runTicks(world, sec(0.35));
    hit(player, e, 4);
    expect(countFx(world, 'shell')).toBe(2);
  });

  it('화상과 중독은 껍데기를 지난다', () => {
    const { world, player } = quiet();
    const e = spawnTestEnemy(world, 'bansuk', 600, 0, { hpMul: 10 });
    holdStill(e);
    playerCtx(player).applyStatus(e, { id: 'burn', power: 10, duration: 1 });
    runTicks(world, sec(1.2));
    expect(e.maxHp - e.hp).toBeGreaterThan(8);
  });

  it('머리를 내밀고 파편 고리 둘을 0.5초 사이로 쏜다. 내민 동안(2.1초)은 다 받는다', () => {
    const { world, player } = quiet();
    const e = spawnTestEnemy(world, 'bansuk', 360, 0, { hpMul: 10 });
    runTicks(world, sec(6), {}, () => e.anim === 'windup');
    expect(e.anim).toBe('windup');
    expect(shotsOf(world, e, 'eb.shard').length).toBe(0);
    const hp0 = e.hp;
    hit(player, e, 40);
    expect(hp0 - e.hp).toBeCloseTo(40);
    const w = runTicks(world, sec(1), {}, () => shotsOf(world, e, 'eb.shard').length > 0);
    expect(w).toBeGreaterThanOrEqual(sec(0.6) - 2);
    const first = shotsOf(world, e, 'eb.shard');
    expect(first.length).toBe(10);
    const a0 = first.map((p) => p.angle);
    runTicks(world, sec(0.5) + 1);
    const all = shotsOf(world, e, 'eb.shard');
    expect(all.length).toBe(20);
    // 두 번째 고리는 첫 고리의 틈(0.314 rad 돌린 자리)으로 간다
    const second = all.filter((p) => !first.includes(p));
    const gap = (a: number): number => Math.min(...a0.map((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))));
    for (const p of second) expect(gap(p.angle)).toBeGreaterThan(0.25);
    expect(e.anim).toBe('attack');
    const hp1 = e.hp;
    hit(player, e, 40);
    expect(hp1 - e.hp).toBeCloseTo(40);
    // 1초 더 내놓고 있다가 들어간다
    const out = runTicks(world, sec(2), {}, () => e.anim !== 'attack');
    expect(out).toBeGreaterThanOrEqual(sec(0.9));
    expect(out).toBeLessThanOrEqual(sec(1.1));
    const hp2 = e.hp;
    hit(player, e, 40);
    expect(hp2 - e.hp).toBeCloseTo(10);
  });
});

describe('민얼굴 mineolgul', () => {
  it('떠다니며 300~440 사이를 잰다', () => {
    const { world } = quiet();
    const e = spawnTestEnemy(world, 'mineolgul', 540, 0);
    runTicks(world, sec(0.3));
    expect(e.anim).toBe('fly');
    // 빠르기 62 로 다가온다
    expect(540 - e.x).toBeCloseTo(62 * 0.3, -1);
    runTicks(world, sec(1.6), {}, () => e.anim === 'windup');
    const d = Math.hypot(e.x, e.y);
    expect(d).toBeGreaterThan(290);
    expect(d).toBeLessThan(460);
  });

  it('몸으로 맞는 것은 0.85, 달빛은 1.3 배로 받는다', () => {
    const { world, player } = quiet();
    const a = spawnTestEnemy(world, 'mineolgul', 400, 0, { hpMul: 100 });
    const b = spawnTestEnemy(world, 'mineolgul', -400, 0, { hpMul: 100 });
    holdStill(a);
    holdStill(b);
    hit(player, a, 100, 'phys');
    hit(player, b, 100, 'moon');
    expect(a.maxHp - a.hp).toBeCloseTo(85);
    expect(b.maxHp - b.hp).toBeCloseTo(130);
  });

  it('곡: 전조 뒤 5.2초를 모아 울면 300 안의 밤손님이 16 을 받는다', () => {
    const { world, player } = quiet();
    const e = spawnTestEnemy(world, 'mineolgul', 380, 0);
    runTicks(world, sec(6), {}, () => e.anim === 'windup');
    expect(e.anim).toBe('windup');
    const w0 = runTicks(world, sec(1), {}, () => e.anim === 'crow');
    expect(w0).toBeGreaterThanOrEqual(sec(0.6) - 2);
    expect(countFx(world, 'crowCharge')).toBe(1);
    const t0 = world.time;
    runTicks(world, sec(6), {}, () => {
      player.iframes = 0;
      player.x = e.x - 150;
      player.y = e.y;
      return countFx(world, 'crowRelease') > 0;
    });
    expect(world.time - t0).toBeGreaterThan(5);
    expect(world.time - t0).toBeLessThan(5.4);
    runTicks(world, 40, {}, () => player.damageTaken > 0);
    expect(player.damageTaken).toBeCloseTo(16);
  });
});

describe('뼈닭 ppyeodak', () => {
  /** 알지기 대장(멈춰 세운다)과 뼈닭 하나 */
  function bones(): { world: World; player: Player; head: Enemy; bone: Enemy } {
    const { world, player } = quiet();
    const [head, bone] = spawnTestFlock(world, [{ enemy: 'aljigi', count: 1 }, { enemy: 'ppyeodak', count: 1 }], 400, 0);
    holdStill(head);
    runTicks(world, 3);
    return { world, player, head, bone };
  }

  it('대장이 서 있으면 40% 아래에서 무더기로 눕고(5분의 1만 받는다), 2.6초 뒤 가득 차서 다시 선다', () => {
    const { world, player, bone } = bones();
    hit(player, bone, 20);
    expect(bone.dead).toBe(false);
    expect(bone.data.pd_down).toBe(1);
    expect(bone.anim).toBe('burrow');
    const t0 = world.time;
    const x0 = bone.x;
    const y0 = bone.y;
    runTicks(world, sec(1));
    expect(bone.anim).toBe('burrow');
    // 제 발로는 가지 않는다(다른 닭과 겹친 몸이 밀어내는 몫만 조금 움직인다)
    expect(Math.hypot(bone.x - x0, bone.y - y0)).toBeLessThan(5);
    const hp0 = bone.hp;
    hit(player, bone, 5);
    expect(hp0 - bone.hp).toBeCloseTo(1);
    world.fx.length = 0;
    runTicks(world, sec(3), {}, () => bone.data.pd_down === 0);
    expect(world.time - t0).toBeCloseTo(2.6, 1);
    expect(bone.hp).toBeCloseTo(bone.maxHp);
    expect(bone.data.pd_risen).toBe(1);
    expect(world.fx.some((f) => f.kind === 'ring' && f.c === P.dawnHot)).toBe(true);
    // 0.4초 동안 제자리에서 몸을 추스르고(spawn), 그 뒤 다시 걷고 다 받는다
    expect(bone.anim).toBe('spawn');
    const x1 = bone.x;
    runTicks(world, sec(0.3));
    expect(bone.anim).toBe('spawn');
    expect(Math.abs(bone.x - x1)).toBeLessThan(5);
    runTicks(world, sec(0.2));
    expect(bone.anim).not.toBe('spawn');
    expect(bone.anim).not.toBe('burrow');
    const hp1 = bone.hp;
    hit(player, bone, 5);
    expect(hp1 - bone.hp).toBeCloseTo(5);
  });

  it('많아야 두 번 일어난다. 세 번째에는 그냥 쓰러진다', () => {
    const { world, player, bone } = bones();
    for (let k = 1; k <= 2; k++) {
      hit(player, bone, bone.hp - 5);
      expect(bone.data.pd_down).toBe(1);
      runTicks(world, sec(3), {}, () => bone.data.pd_down === 0);
      expect(bone.data.pd_risen).toBe(k);
      expect(bone.hp).toBeCloseTo(bone.maxHp);
    }
    hit(player, bone, bone.hp - 5);
    expect(bone.data.pd_down).toBe(0);
    expect(bone.anim).not.toBe('burrow');
    kill(player, bone);
    expect(bone.dead).toBe(true);
  });

  it('40% 위에서 한 방에 보내면 눕지 못한다', () => {
    const { player, bone } = bones();
    hit(player, bone, 28);
    expect(bone.dead).toBe(true);
    expect(bone.data.pd_down).toBeUndefined();
  });

  it('누운 사이 대장이 쓰러지면 회복 없이 그 자리에서 일어난다', () => {
    const { world, player, head, bone } = bones();
    hit(player, bone, 20);
    expect(bone.data.pd_down).toBe(1);
    const hp0 = bone.hp;
    runTicks(world, sec(0.5));
    kill(player, head);
    const t0 = world.time;
    runTicks(world, sec(2), {}, () => bone.data.pd_down === 0);
    // 무리가 굳은 0.8초가 풀리는 틱에 일어난다(2.6초를 다 기다리지 않는다)
    expect(world.time - t0).toBeGreaterThanOrEqual(0.8);
    expect(world.time - t0).toBeLessThan(1);
    expect(bone.hp).toBeCloseTo(hp0);
    expect(bone.data.pd_risen ?? 0).toBe(0);
    runTicks(world, 2);
    expect(bone.anim).not.toBe('burrow');
  });

  it('대장인 뼈닭과 무리 없는 뼈닭은 눕지 않는다', () => {
    const { world, player } = quiet();
    const [lead] = spawnTestFlock(world, [{ enemy: 'ppyeodak', count: 1 }, { enemy: 'naldalgyal', count: 2 }], 400, 0);
    const lone = spawnTestEnemy(world, 'ppyeodak', -400, 0);
    runTicks(world, 3);
    expect(lead.leader).toBe(true);
    hit(player, lead, lead.hp - 5);
    hit(player, lone, 20);
    runTicks(world, 2);
    expect(lead.data.pd_down).toBeUndefined();
    expect(lone.data.pd_down).toBeUndefined();
    expect(lead.anim).not.toBe('burrow');
    expect(lone.anim).not.toBe('burrow');
  });

  it('독에는 절반만 든다', () => {
    const { world, player } = quiet();
    const e = spawnTestEnemy(world, 'ppyeodak', 300, 0, { hpMul: 100 });
    holdStill(e);
    hit(player, e, 10, 'poison');
    expect(e.maxHp - e.hp).toBeCloseTo(5);
  });
});

describe('땅닭 ttangdak', () => {
  it('땅속으로 다가온다: 걷는 동안은 흙 두둑(burrow)이다', () => {
    const { world } = quiet();
    const e = spawnTestEnemy(world, 'ttangdak', 420, 0);
    let mound = 0;
    let ticks = 0;
    runTicks(world, sec(0.8), {}, () => {
      ticks++;
      if (e.anim === 'burrow') mound++;
      return false;
    });
    expect(mound).toBeGreaterThan(ticks - 3);
    expect(e.x).toBeLessThan(420 - 80);
  });

  it('소품을 돌아가지 않는다(땅 밑으로 지나간다)', () => {
    const { world } = makeTestWorld({ seed: 7, props: true });
    const prop = world.props.find((p) => p.solid && p.r >= 12);
    expect(prop).toBeDefined();
    const mole = spawnTestEnemy(world, 'ttangdak', prop!.x, prop!.y);
    const hen = spawnTestEnemy(world, 'amtak', prop!.x, prop!.y);
    holdStill(mole);
    holdStill(hen);
    runTicks(world, 2);
    expect(Math.hypot(mole.x - prop!.x, mole.y - prop!.y)).toBeLessThan(1);
    expect(Math.hypot(hen.x - prop!.x, hen.y - prop!.y)).toBeGreaterThan(prop!.r);
  });

  it('발밑에서 0.6초 전조 원(64) 뒤 솟아 13 을 주고, 1.6초 동안 땅 위에 서서 숨을 고른다', () => {
    const { world, player } = quiet();
    const e = spawnTestEnemy(world, 'ttangdak', 300, 0);
    runTicks(world, sec(6), {}, () => e.anim === 'windup');
    expect(e.anim).toBe('windup');
    const [tele] = zonesOf(world, (z) => z.ownerId === e.id && z.visual === 'telegraph');
    expect(tele.shape).toEqual({ kind: 'circle', r: 64 });
    expect(tele.delay).toBeCloseTo(0.6);
    expect(player.damageTaken).toBe(0);
    const w = runTicks(world, sec(1), {}, () => player.damageTaken > 0);
    expect(w).toBeGreaterThanOrEqual(sec(0.6) - 2);
    expect(player.damageTaken).toBeCloseTo(13);
    // 숨 고르기: 땅 위에 서서 움직이지 않는다
    runTicks(world, sec(0.2));
    const x0 = e.x;
    const y0 = e.y;
    let above = 0;
    runTicks(world, sec(1.3), {}, () => {
      if (e.anim !== 'burrow') above++;
      return false;
    });
    expect(above).toBe(sec(1.3));
    expect(Math.hypot(e.x - x0, e.y - y0)).toBeLessThan(1);
    // 그 뒤 다시 땅을 판다
    runTicks(world, sec(1), {}, () => e.anim === 'burrow');
    expect(e.anim).toBe('burrow');
  });
});

describe('알지기 aljigi', () => {
  it('전조 뒤 등 뒤에 알을 낳는다: 칠 수 있는 알이 2.4초 뒤 무리 없는 날달걀이 된다', () => {
    const { world } = quiet();
    const e = spawnTestEnemy(world, 'aljigi', 340, 0);
    runTicks(world, sec(4), {}, () => e.anim === 'windup');
    expect(e.anim).toBe('windup');
    const w = runTicks(world, sec(1), {}, () => live(world, 'naldalgyal').length > 0);
    expect(w).toBeGreaterThanOrEqual(sec(0.5) - 2);
    const [egg] = live(world, 'naldalgyal');
    expect(isEgg(egg)).toBe(true);
    expect(egg.def.look.body).toBe('egg');
    // 알지기는 밤손님(왼쪽)을 보고 있으니 등 뒤는 오른쪽이다
    expect(egg.x).toBeGreaterThan(e.x);
    const t0 = world.time;
    runTicks(world, sec(3), {}, () => live(world, 'naldalgyal').some((c) => !isEgg(c)));
    // 갓 낳은 알은 0.2초 동안 맞지 않고, 그 뒤 2.4초를 센다
    expect(world.time - t0).toBeGreaterThan(2.55);
    expect(world.time - t0).toBeLessThan(2.7);
    const chick = live(world, 'naldalgyal').find((c) => !isEgg(c))!;
    expect(chick.flockId).toBe(-1);
    expect(egg.dead).toBe(true);
  });

  it('깨어나기 전에 깬 알에서는 아무것도 나오지 않는다', () => {
    const { world, player } = quiet();
    const e = spawnTestEnemy(world, 'aljigi', 340, 0);
    runTicks(world, sec(5), {}, () => live(world, 'naldalgyal').length > 0);
    holdStill(e);
    runTicks(world, sec(0.3));
    const [egg] = live(world, 'naldalgyal');
    world.fx.length = 0;
    kill(player, egg);
    expect(egg.dead).toBe(true);
    expect(countFx(world, 'shell')).toBeGreaterThan(0);
    runTicks(world, sec(3));
    expect(live(world, 'naldalgyal').length).toBe(0);
  });

  it('여덟까지만 낳는다', () => {
    const { world } = quiet();
    const e = spawnTestEnemy(world, 'aljigi', 340, 0);
    let most = 0;
    runTicks(world, sec(50), {}, () => {
      most = Math.max(most, live(world, 'naldalgyal').length);
      return false;
    });
    expect(most).toBe(8);
    const n = live(world, 'naldalgyal').length;
    expect(n).toBe(8);
    runTicks(world, sec(8));
    expect(live(world, 'naldalgyal').length).toBe(8);
    expect(e.dead).toBe(false);
  });
});

describe('N3 삼경 닭: 실제 연장으로 여럿을 함께', () => {
  /** 알지기 대장 · 후계란 · 뼈닭 무리. 쏘는 줄에 서로 끼지 않게 셋을 갈라 세운다 */
  function hatchery(): { world: World; player: Player; head: Enemy; egg: Enemy; bone: Enemy } {
    const { world, player } = quiet();
    const [head, egg, bone] = spawnTestFlock(
      world,
      [
        { enemy: 'aljigi', count: 1 },
        { enemy: 'hugyeran', count: 1 },
        { enemy: 'ppyeodak', count: 1 },
      ],
      360,
      0,
    );
    [head.x, head.y] = [380, 0];
    [egg.x, egg.y] = [0, 280];
    [bone.x, bone.y] = [-340, 0];
    world.grid.rebuild(world.enemies);
    return { world, player, head, egg, bone };
  }

  it('알, 대장, 뼈 순서로 잡으면 알은 깨어나지 못하고 뼈는 눕지 못한다', () => {
    const { world, player, head, egg, bone } = hatchery();
    runTicks(world, sec(15), shootAt(player, egg), () => egg.dead);
    expect(egg.dead).toBe(true);
    expect(egg.data.hg_state).toBe(0);
    expect(head.dead).toBe(false);
    runTicks(world, sec(25), shootAt(player, head), () => head.dead);
    expect(head.dead).toBe(true);
    // 대장이 쓰러진 뒤로는 새로 눕지 않는다(누워 있던 것은 회복 없이 일어난다)
    let lay = 0;
    let was = bone.data.pd_down === 1;
    const risen = bone.data.pd_risen ?? 0;
    runTicks(world, sec(15), shootAt(player, bone), () => {
      const now = bone.data.pd_down === 1;
      if (now && !was) lay++;
      was = now;
      return bone.dead;
    });
    expect(bone.dead).toBe(true);
    expect(lay).toBe(0);
    expect(bone.data.pd_risen ?? 0).toBe(risen);
    expect(world.zones.filter((z) => z.ownerId === egg.id).length).toBe(0);
  });

  it('대장부터 쏘면 알이 깨어나 선을 깔고 구르며, 대장이 서 있는 동안 쏜 뼈는 눕고 가득 차서 일어난다', () => {
    const { world, player, head, egg, bone } = hatchery();
    holdStill(head);
    // 대장이 서 있을 때 뼈부터: 40% 아래에서 무더기로 눕는다
    runTicks(world, sec(10), shootAt(player, bone), () => bone.data.pd_down === 1 || bone.dead);
    expect(bone.dead).toBe(false);
    expect(bone.data.pd_down).toBe(1);
    runTicks(world, sec(4), {}, () => bone.data.pd_down === 0);
    expect(bone.hp).toBeCloseTo(bone.maxHp);
    expect(bone.data.pd_risen).toBe(1);
    // 이제 대장을 쏜다: 알이 깨어난다
    runTicks(world, sec(25), shootAt(player, head), () => head.dead);
    expect(head.dead).toBe(true);
    runTicks(world, sec(3), {}, () => egg.data.hg_state === 2);
    expect(egg.data.hg_state).toBe(2);
    expect(egg.hp).toBeCloseTo(egg.maxHp);
    // 선이 먼저 보이고, 그 뒤에 구른다
    let lined = false;
    runTicks(world, sec(8), {}, () => {
      if (lineOf(world, egg) !== undefined) lined = true;
      return lined && egg.anim === 'attack';
    });
    expect(lined).toBe(true);
    expect(egg.anim).toBe('attack');
  });

  it('날달걀 · 곯은알 떼를 쏴서 깨면, 깨진 자리마다 노른자와 냄새가 남는다', () => {
    const { world, player, log } = quiet();
    const eggs = [0, 1, 2, 3].map((i) => spawnTestEnemy(world, 'naldalgyal', 300 + i * 22, -40 + i * 26));
    const rotten = [spawnTestEnemy(world, 'goreunal', -300, 40), spawnTestEnemy(world, 'goreunal', -330, -40)];
    const seen = new Set<Zone>();
    const watch = (): void => {
      for (const z of zonesOf(world, (q) => q.visual === 'web' || q.visual === 'poison')) seen.add(z);
    };
    const nearest = (): Enemy | undefined =>
      [...eggs, ...rotten].filter((e) => !e.dead).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0];
    runTicks(
      world,
      sec(25),
      () => {
        watch();
        player.iframes = 0;
        const t = nearest();
        return t === undefined ? [input()] : shootAt(player, t)();
      },
      () => nearest() === undefined,
    );
    runTicks(world, 2, {}, () => (watch(), false));
    expect(nearest()).toBeUndefined();
    const yolks = [...seen].filter((z) => z.visual === 'web');
    const smells = [...seen].filter((z) => z.visual === 'poison');
    // 날달걀은 넷 다 쏴서 깼다(닿기만 하는 닭이라 스스로 쓰러지지 않는다)
    expect(log.kills.filter((k) => k.defId === 'naldalgyal').length).toBe(4);
    expect(yolks.length).toBe(4);
    // 곯은알은 쏴서 깼든 터졌든 둘 다 냄새를 남긴다
    expect(smells.length).toBe(2);
    for (const z of smells) expect(z.color).toBe(P.ochre);
  });

  it('반숙의 닫힌 껍데기는 같은 연장의 피해를 암탉의 4분의 1만 들인다', () => {
    const took = (id: string): number => {
      const { world, player } = quiet();
      const e = spawnTestEnemy(world, id, 260, 0, { hpMul: 50 });
      holdStill(e);
      runTicks(world, sec(3), shootAt(player, e));
      return e.maxHp - e.hp;
    };
    const hen = took('amtak');
    const shell = took('bansuk');
    expect(hen).toBeGreaterThan(20);
    expect(shell / hen).toBeCloseTo(0.25, 1);
  });
});
