/**
 * 되돌아오면 안 되는 결함들. 하나하나가 실제로 고친 버그다 — 이름에 무엇이 틀렸었는지를 적는다.
 * 여기서만 쓰는 콘텐츠의 id 는 전부 'r.' 으로 시작한다.
 */
import { describe, expect, it } from 'vitest';
import { defineCard, defineEnemy, defineProjectile, Props } from '@/sim/registry';
import { giveCard, removeCard, World } from '@/sim';
import { damageEnemy, hurtPlayer, SRC_ENV } from '@/sim/damage';
import { findSpawnPoint } from '@/sim/director';
import { ST_EXEC } from '@/sim/internal';
import type { SimEnemy, SimPlayer, SimProjectile, SimProp } from '@/sim/internal';
import type { Enemy } from '@/sim/types';
import { countFx, enemyCtx, holdStill, playerCtx, runTicks, spawnTestEnemy, testSpec } from '@/sim/testkit';
import { simWorld, trace } from './_defs';

const sim = (e: unknown): SimEnemy => e as SimEnemy;
const T = (ko: string): { ko: string } => ({ ko });
const ICON = { motif: 'test' };

defineProjectile({ id: 'r.hover', look: { shape: 'orb' }, radius: 6, motion: { kind: 'orbit', radius: 0, angVel: 0 }, ghost: true, onHit: () => false });
defineProjectile({ id: 'r.fast', look: { shape: 'orb' }, radius: 3, motion: { kind: 'linear' } });

const calls = { blast: 0, leech: 0, flat: 0 };
defineCard({
  id: 'r.blast',
  name: T('되울림'),
  desc: T('맞히면 둘레를 친다.'),
  suit: 'shock',
  rank: 'pi',
  icon: ICON,
  hooks: {
    onHit(ctx, ev) {
      calls.blast++;
      // 일부러 noProc 를 끈다: 제 훅을 다시 부르면 닭 수의 거듭제곱으로 불어난다
      ctx.hitCircle(ev.x, ev.y, 400, { damage: 1, raw: true, noProc: false });
    },
  },
});
defineCard({
  id: 'r.leech',
  name: T('되새김'),
  desc: T('회복하면 둘레를 친다.'),
  suit: 'moon',
  rank: 'pi',
  icon: ICON,
  hooks: {
    onHeal(ctx) {
      calls.leech++;
      ctx.hitCircle(ctx.player.x, ctx.player.y, 400, { damage: 4 });
    },
  },
});
defineCard({
  id: 'r.flat',
  name: T('덧셈'),
  desc: T('모든 타격에 피해를 얹는다.'),
  suit: 'moon',
  rank: 'pi',
  icon: ICON,
  hooks: {
    modifyHit(_ctx, spec) {
      calls.flat++;
      spec.damage += 5;
    },
  },
});
defineCard({
  id: 'r.thick',
  name: T('덧칠'),
  desc: T('독이 한 겹 더 쌓인다.'),
  suit: 'poison',
  rank: 'pi',
  icon: ICON,
  hooks: {
    modifyHit(_ctx, spec) {
      // 일부러 제자리에서 고친다: 엔진의 목록이 다음 번까지 더럽혀지지 않는지 본다
      const list = spec.status;
      if (!list) return;
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        if (a.id === 'poison') list[i] = { ...a, stacks: (a.stacks ?? 1) + 1 };
      }
      if (list.some((a) => a.id === 'poison')) list.push({ id: 'curse', power: 0.1, duration: 1 });
    },
  },
});
defineCard({
  id: 'r.venge',
  name: T('앙갚음'),
  desc: T('맞으면 가까운 닭을 느리게 한다.'),
  suit: 'frost',
  rank: 'pi',
  icon: ICON,
  hooks: {
    onHurt(ctx) {
      const e = ctx.nearestEnemy();
      if (e !== null) ctx.hit(e, { damage: 1, raw: true, status: [{ id: 'slow', power: 0.5, duration: 5 }] });
    },
  },
});
defineCard({
  id: 'r.rush',
  name: T('달음박질'),
  desc: T('회피하면 잠깐 빨라진다.'),
  suit: 'wind',
  rank: 'pi',
  icon: ICON,
  hooks: {
    onDash(ctx) {
      ctx.buff('rush', [{ stat: 'moveSpeed', pct: 0.5 }], 1);
    },
  },
});
defineEnemy({
  id: 'r.spiky',
  name: T('가시닭'),
  blurb: T('맞으면 되받아친다.'),
  look: { body: 'hen', size: 28, palette: { body: '#c8b79a' } },
  tier: 'grunt',
  hp: 100,
  speed: 0,
  radius: 12,
  touch: 0,
  xp: 1,
  move: { kind: 'static' },
  onHurt(e, ctx) {
    ctx.hurtPlayersIn(e, e.x, e.y, 600, 3);
  },
});

/** (cx, cy) 둘레에 허수 n 마리를 촘촘히 세운다 */
function cluster(world: World, n: number, cx: number, cy: number, gap = 14): Enemy[] {
  const out: Enemy[] = [];
  const cols = Math.ceil(Math.sqrt(n));
  for (let i = 0; i < n; i++) {
    const e = spawnTestEnemy(world, 't.dummy', cx + ((i % cols) - (cols - 1) / 2) * gap, cy + (Math.floor(i / cols) - (cols - 1) / 2) * gap);
    holdStill(e);
    out.push(e);
  }
  return out;
}

describe('투사체의 맞힌 기록', () => {
  it('꿰뚫는 탄이 닭 열여섯을 넘게 겹쳐도 같은 닭을 두 번 치지 않는다', () => {
    const { world } = simWorld();
    const flock = cluster(world, 40, 200, 0);
    const ctx = playerCtx(world.players[0]);
    // 큰 탄이 무리 한가운데 반 초 머문다
    ctx.shoot({ proj: 't.shot', x: 200, y: 0, angle: 0, speed: 0, damage: 10, life: 0.5, pierce: 999, size: 30, raw: true });
    runTicks(world, 40);
    expect(flock.map((e) => e.hp)).toEqual(flock.map(() => 90));
  });

  it('도는 탄은 닭이 많아도 0.25초에 한 번씩만 다시 친다', () => {
    const { world, player } = simWorld();
    (player as SimPlayer).iframes = 1e9;
    const flock = cluster(world, 40, 0, 0);
    const ctx = playerCtx(player);
    ctx.shoot({ proj: 'r.hover', angle: 0, speed: 0, damage: 10, life: 0.6, size: 20, raw: true });
    // 0.5초 남짓: 처음, 0.25초, 0.5초 — 세 번
    runTicks(world, 32);
    expect(flock.map((e) => e.hp)).toEqual(flock.map(() => 70));
  });

  it('아주 빠른 탄도 벽에 붙은 닭을 건너뛰지 않는다', () => {
    const { world } = simWorld();
    const hw = world.arena.w / 2;
    const ctx = playerCtx(world.players[0]);
    let hits = 0;
    // 출발점을 조금씩 옮겨 가며: 탄이 닭 바로 앞에서 벽 너머로 한 틱에 넘어가는 경우를 반드시 만든다
    for (let k = 0; k < 12; k++) {
      const e = spawnTestEnemy(world, 't.chick', hw - 7, 0);
      holdStill(e);
      ctx.shoot({ proj: 'r.fast', x: hw - 300 - k * 3.7, y: 0, angle: 0, speed: 2400, damage: 50, life: 1, raw: true });
      runTicks(world, 12);
      if (e.dead) hits++;
      else sim(e).dead = true;
      runTicks(world, 2);
    }
    expect(hits).toBe(12);
  });

  it('소품에 튕긴 탄은 그 소품 안에 남아 튕김을 거듭 쓰지 않는다', () => {
    const { world } = simWorld({ props: true, spec: { biomeId: 't.cluttered', seed: 5 } });
    const crate = world.props.find((p) => p.defId === 't.crate') as SimProp;
    const wall = world.props.find((p) => p.defId === 't.wall') as SimProp;
    crate.hp = 1e9;
    const ctx = playerCtx(world.players[0]);
    /** 한 발을 쏘고, 두 틱 안에 튕김이 연달아 줄어든 횟수를 센다 (같은 소품에 다시 닿았다는 뜻) */
    const rebounces = (x: number, y: number, angle: number, speed: number): number => {
      const p = ctx.shoot({ proj: 't.shot', x, y, angle, speed, damage: 10, life: 0.3, bounce: 9, raw: true }) as SimProjectile;
      let last = 9;
      let lastTick = -99;
      let again = 0;
      let tick = 0;
      runTicks(world, 20, undefined, () => {
        tick++;
        if (!p.dead && p.bounce < last) {
          if (tick - lastTick <= 2) again++;
          lastTick = tick;
          last = p.bounce;
        }
        return p.dead;
      });
      if (!p.dead) p.life = 0.001;
      runTicks(world, 3);
      return again;
    };
    let bad = 0;
    // 담의 긴 변을 스치는 길 (예전에는 담 안에서 튕김 아홉 번을 다 썼다), 담 모서리, 둥근 궤짝의 가장자리
    for (const speed of [420, 640, 960]) {
      for (const oy of [-14, -13, 13, 14]) bad += rebounces(wall.x - 104, wall.y + oy, 0, speed);
      for (let k = 0; k <= 16; k++) {
        const ang = -1.2 + (k / 16) * 2.4;
        bad += rebounces(wall.x - 44 - 60 * Math.cos(ang), wall.y + 9 - 60 * Math.sin(ang), ang, speed);
        bad += rebounces(crate.x - 60, crate.y + (k / 16) * (crate.r + 4), 0, speed);
      }
    }
    expect(bad).toBe(0);
  });
});

describe('울음의 전조 고리', () => {
  it('우는 닭이 굳어 있는 동안에도 고리가 사라지지 않는다', () => {
    const { world, player } = simWorld();
    (player as SimPlayer).iframes = 1e9;
    const e = sim(spawnTestEnemy(world, 't.crier', 300, 0));
    runTicks(world, 600, undefined, () => e.crow > 0.4);
    expect(e.crowing).toBe(true);
    const ring = e.teleZone!;
    expect(ring).not.toBeNull();
    const r0 = ring.shape.kind === 'ring' ? ring.shape.r : 0;
    playerCtx(player).applyStatus(e, { id: 'stun', power: 1, duration: 3 });
    const crow = e.crow;
    runTicks(world, 150);
    // 굳은 동안 게이지는 멈춰 있고, 고리는 그대로 남아 있다
    expect(e.crow).toBeCloseTo(crow, 6);
    expect(ring.dead).toBe(false);
    expect(world.zones).toContain(ring);
    expect(ring.age).toBeLessThan(ring.delay);
    expect(ring.shape.kind === 'ring' ? ring.shape.r : 0).toBeCloseTo(r0, 3);
    // 풀리면 마저 운다
    runTicks(world, 400, undefined, () => !e.crowing);
    expect(e.crowing).toBe(false);
    expect(ring.dead).toBe(true);
  });
});

describe('우두머리가 쓰러지는 동안', () => {
  it('밤손님은 다치지 않고, 남은 닭은 굳는다', () => {
    const { world, player } = simWorld({ idle: false, spec: { objective: 'boss', kind: 'boss', bossId: 't.puppet' } });
    const boss = sim(world.getEnemy(world.combat.bossId));
    runTicks(world, 200);
    expect(boss.boss!.invuln).toBe(false);
    const add = sim(spawnTestEnemy(world, 't.walker', player.x + 2, player.y));
    damageEnemy(world, boss, boss.hp + 1, 0, SRC_ENV, 'phys', false, 0, 0, null, 0, false);
    expect(boss.dead).toBe(false);
    expect(boss.hp).toBe(0);
    const hp = player.hp;
    expect(hurtPlayer(world, player as SimPlayer, 30, add.id, add.defId, add.x, add.y, null, false)).toBe(false);
    runTicks(world, 60);
    expect(player.hp).toBe(hp);
    expect(add.anim).toBe('stun');
    runTicks(world, 60);
    expect(boss.dead).toBe(true);
    expect(world.combat.cleared).toBe(true);
  });
});

describe('훅의 되부름', () => {
  it('훅은 제가 낸 피해로 저를 다시 부르지 않는다 (noProc 를 꺼도)', () => {
    const { world, player } = simWorld();
    giveCard(player, 'r.blast');
    const flock = cluster(world, 6, 200, 0);
    calls.blast = 0;
    playerCtx(player).hit(flock[0], { damage: 10, raw: true });
    expect(calls.blast).toBe(1);
    // 둘레를 한 번씩만 쳤다
    expect(flock.map((e) => e.hp)).toEqual([89, 99, 99, 99, 99, 99]);
  });

  it('피 빨기 → onHeal → 피해 → 피 빨기 로 불어나지 않는다', () => {
    const { world, player } = simWorld();
    player.stats.setMods('t', [{ stat: 'lifesteal', add: 0.5 }]);
    giveCard(player, 'r.leech');
    cluster(world, 6, 0, 0);
    player.hp = 10;
    calls.leech = 0;
    playerCtx(player).heal(1);
    expect(calls.leech).toBe(1);
  });

  it('상태이상만 거는 것(applyStatus)은 modifyHit 을 거쳐도 피해가 되지 않고, 밀치기(knock)는 거치지 않는다', () => {
    const { world, player } = simWorld();
    giveCard(player, 'r.flat');
    giveCard(player, 'r.thick');
    const e = spawnTestEnemy(world, 't.dummy', 100, 0);
    const ctx = playerCtx(player);
    calls.flat = 0;
    ctx.applyStatus(e, { id: 'poison', power: 1, duration: 5, stacks: 1 });
    // 훅은 돌았다: 겹을 더하는 패가 듣는다. 그러나 피해를 얹는 패가 있어도 닭은 다치지 않는다
    expect(calls.flat).toBe(1);
    expect(e.statuses.poison?.stacks).toBe(2);
    expect(e.hp).toBe(100);
    expect(player.damageDealt).toBe(0);
    // 훅이 제자리에서 목록을 늘려도 다음 번 걸기에 묻어가지 않는다
    ctx.applyStatus(e, { id: 'slow', power: 0.3, duration: 2 });
    expect(e.statuses.slow).toBeDefined();
    expect(e.statuses.poison?.stacks).toBe(2);
    expect(e.hp).toBe(100);
    calls.flat = 0;
    ctx.knock(e, 1, 0, 100);
    expect(calls.flat).toBe(0);
    expect(e.hp).toBe(100);
    ctx.hit(e, { damage: 10, raw: false });
    expect(calls.flat).toBe(1);
    expect(e.hp).toBeLessThan(100);
  });

  it('겹쳐 들어간 타격이 바깥 타격의 상태이상을 덮어쓰지 않는다', () => {
    const { world, player } = simWorld();
    giveCard(player, 'r.venge');
    // 싸움을 시작할 때 받는 무적 시간을 걷어 낸다: 가시닭의 되받아치기가 실제로 들어가야 한다
    (player as SimPlayer).iframes = 0;
    const e = spawnTestEnemy(world, 'r.spiky', 100, 0);
    playerCtx(player).hit(e, { damage: 5, raw: true, status: [{ id: 'burn', power: 3, duration: 4 }] });
    expect(player.hp).toBeLessThan(player.maxHp);
    expect(e.statuses.burn?.t ?? 0).toBeGreaterThan(0);
    expect(e.statuses.slow?.t ?? 0).toBeGreaterThan(0);
  });

  it('남의 기기가 움직이는 밤손님에게는 훅이 불리지 않는다', () => {
    trace.reset();
    const world = new World({ seed: 3, isHost: true, hooks: {} });
    const mine = world.addPlayer({ slot: 0, name: '나', charId: 't.char', local: true, metaMods: [], perks: [] });
    const theirs = world.addPlayer({ slot: 1, name: '남', charId: 't.char', local: false, metaMods: [], perks: [] });
    world.beginCombat(testSpec({ biomeId: 't.yard' }));
    giveCard(theirs, 't.echo');
    giveCard(theirs, 't.fire1');
    giveCard(theirs, 't.fire2');
    giveCard(theirs, 't.fire1');
    expect(theirs.sets).toContain('t.blaze');
    expect(trace.count('echo.acquire')).toBe(0);
    expect(trace.count('blaze.acquire')).toBe(0);
    giveCard(mine, 't.echo');
    expect(trace.count('echo.acquire')).toBe(1);
  });
});

describe('잠깐 드는 보정 (ctx.buff)', () => {
  it('시간이 다하면 풀리고, 다시 걸면 시간이 새로 잡힌다', () => {
    const { world, player } = simWorld();
    giveCard(player, 'r.rush');
    const base = player.stats.get('moveSpeed');
    runTicks(world, 2, { mx: 1, dash: true });
    expect(player.stats.get('moveSpeed')).toBeCloseTo(base * 1.5, 6);
    runTicks(world, 40, { mx: 1 });
    expect(player.stats.get('moveSpeed')).toBeCloseTo(base * 1.5, 6);
    runTicks(world, 30, { mx: 1 });
    expect(player.stats.get('moveSpeed')).toBeCloseTo(base, 6);
  });

  it('패를 내려놓으면 그 패가 건 보정도 함께 풀린다', () => {
    const { world, player } = simWorld();
    giveCard(player, 'r.rush');
    const base = player.stats.get('moveSpeed');
    runTicks(world, 2, { mx: 1, dash: true });
    expect(player.stats.get('moveSpeed')).toBeGreaterThan(base);
    removeCard(player, 'r.rush', true);
    expect(player.stats.get('moveSpeed')).toBeCloseTo(base, 6);
  });
});

describe('닭이 설 자리', () => {
  it('둘레가 다 막혀 있어도 밤손님 발밑에는 세우지 않는다', () => {
    const { world, player } = simWorld();
    // 싸움터 전체를 덮는 담 하나: 어디를 골라도 막혀 있다
    const wall: SimProp = {
      id: world.newId(),
      defId: 't.wall',
      x: 0,
      y: 0,
      r: 0,
      w: world.arena.w,
      h: world.arena.h,
      solid: true,
      hp: Infinity,
      shake: 0,
      dead: false,
      def: Props.get('t.wall'),
      rect: true,
      destructible: false,
    };
    world.props.push(wall);
    world.propGrid.build(world.arena, world.props);
    for (let i = 0; i < 20; i++) {
      const at = findSpawnPoint(world, 12);
      expect(Math.hypot(at.x - player.x, at.y - player.y)).toBeGreaterThan(200);
      expect(Math.abs(at.x)).toBeLessThanOrEqual(world.arena.w / 2);
      expect(Math.abs(at.y)).toBeLessThanOrEqual(world.arena.h / 2);
    }
  });
});

describe('목표를 이룬 뒤', () => {
  it('등장하던 닭이 이긴 뒤에 뒤늦게 나오지 않는다', () => {
    const { world, log } = simWorld({ idle: false, spec: { objective: 'hunt', kind: 'hunt', eliteId: 't.elite' } });
    runTicks(world, 600, undefined, () => world.enemies.some((e) => e.elite && e.spawnT <= 0));
    const elite = world.enemies.find((e) => e.elite)!;
    // 사냥감이 쓰러지는 바로 그때 등장 연출 중인 닭이 있다
    const late = sim(spawnTestEnemy(world, 't.walker', 300, 300, { spawnT: 5 }));
    damageEnemy(world, sim(elite), elite.hp + 1, 0, SRC_ENV, 'phys', false, 0, 0, null, 0, false);
    runTicks(world, 600, undefined, () => log.cleared);
    expect(log.cleared).toBe(true);
    expect(late.dead).toBe(true);
    expect(world.enemies.filter((e) => !e.dead).length).toBe(0);
  });

  it('주울 밤손님이 이 기기에 없어도 남은 것이 버려지지 않는다', () => {
    const world = new World({ seed: 3, isHost: true, hooks: {} });
    let xp = 0;
    world.hooks.xp = (n) => {
      xp += n;
    };
    const mine = world.addPlayer({ slot: 0, name: '나', charId: 't.char', local: true, metaMods: [], perks: [] }) as SimPlayer;
    world.addPlayer({ slot: 1, name: '남', charId: 't.char', local: false, metaMods: [], perks: [] });
    world.beginCombat(testSpec({ biomeId: 't.yard', objective: 'hunt', kind: 'hunt', eliteId: 't.elite' }));
    world.outbox.enabled = true;
    runTicks(world, 600, undefined, () => world.enemies.some((e) => e.elite && e.spawnT <= 0));
    // 방장의 밤손님은 쓰러져 있고, 손님만 서 있다
    mine.hp = 0;
    mine.downed = true;
    const elite = sim(world.enemies.find((e) => e.elite));
    damageEnemy(world, elite, elite.hp + 1, 1, SRC_ENV, 'phys', false, 0, 0, null, 0, false);
    runTicks(world, 300, undefined, () => world.pickups.length === 0 && world.combat.cleared);
    expect(world.combat.cleared).toBe(true);
    expect(world.pickups.length).toBe(0);
    expect(xp).toBeGreaterThan(0);
  });
});

describe('닭의 손잡이', () => {
  it('우두머리의 뛰어내리기 전조는 단계가 바뀌면 걷힌다', () => {
    const t = simWorld({ idle: false, spec: { objective: 'boss', kind: 'boss' } });
    const boss = sim(t.world.getEnemy(t.world.combat.bossId));
    (t.player as SimPlayer).iframes = 1e9;
    runTicks(t.world, 200);
    const ctx = boss.bossRun!.ctx;
    const leap = ctx.leap(200, 200, { airtime: 1, radius: 80, damage: 10 });
    leap.next();
    const tele = t.world.zones.filter((z) => z.visual === 'telegraph' && z.shape.kind === 'circle');
    expect(tele.length).toBe(1);
    playerCtx(t.player).hit(boss, { damage: 99999, raw: true });
    runTicks(t.world, 2);
    expect(boss.boss!.phase).toBe(1);
    expect(tele[0].dead).toBe(true);
    expect(enemyCtx(t.world).world).toBe(t.world);
  });
});

describe('전조와 뒷정리', () => {
  it('터지려던 닭이 기절하면 전조도 같이 멈춘다 (풀린 뒤 전조 없이 터지지 않는다)', () => {
    const { world, player } = simWorld();
    (player as SimPlayer).iframes = 1e9;
    const e = sim(spawnTestEnemy(world, 't.burster', 30, 0));
    runTicks(world, 120, undefined, () => e.state === ST_EXEC && e.teleZone !== null);
    expect(e.state).toBe(ST_EXEC);
    const tele = e.teleZone!;
    const left = tele.delay - tele.age;
    expect(left).toBeGreaterThan(0.3);
    // 심지가 타는 0.6초보다 긴 기절
    playerCtx(player).hit(e, { damage: 0, raw: true, status: [{ id: 'stun', power: 1, duration: 1.2 }] });
    runTicks(world, 60);
    expect(e.dead).toBe(false);
    expect(tele.dead).toBe(false);
    expect(tele.delay - tele.age).toBeCloseTo(left, 1);
    // 기절이 풀리면 남은 심지만큼 전조가 보인 뒤에 터진다
    let shown = 0;
    runTicks(world, 120, undefined, () => {
      if (!tele.dead && !e.dead) shown++;
      return e.dead;
    });
    expect(e.dead).toBe(true);
    expect(shown).toBeGreaterThan(12);
    expect(countFx(world, 'explode')).toBe(1);
  });

  it('목표를 이루면 울던 닭의 울음도 그친다 (이긴 뒤에 거짓 새벽이 번지지 않는다)', () => {
    const { world, log } = simWorld({ idle: false, spec: { objective: 'survive' } });
    const crier = sim(spawnTestEnemy(world, 't.crier', 150, 0));
    runTicks(world, 200, undefined, () => crier.crowing && crier.crow > 0.3);
    expect(crier.crowing).toBe(true);
    const rings = world.zones.filter((z) => z.ownerId === crier.id);
    expect(rings.length).toBeGreaterThan(0);
    world.director!.surviveT = world.combat.time;
    world.fx.length = 0;
    runTicks(world, 300, undefined, () => log.cleared);
    expect(log.cleared).toBe(true);
    expect(crier.crowing).toBe(false);
    expect(countFx(world, 'crowRelease')).toBe(0);
    for (const z of rings) expect(z.dead).toBe(true);
  });

  it('주인이 쓰러지면 둘레를 돌던 탄도 사라진다', () => {
    const { world } = simWorld({ players: 2 });
    const p0 = world.players[0] as SimPlayer;
    playerCtx(p0).shoot({ proj: 'r.hover', angle: 0, speed: 0, damage: 1, life: 30, raw: true });
    runTicks(world, 5);
    expect(world.projectiles.filter((s) => s.team === 0 && !s.dead).length).toBe(1);
    p0.iframes = 0;
    hurtPlayer(world, p0, 99999, -1, null, p0.x + 1, p0.y, null, true);
    expect(p0.downed).toBe(true);
    runTicks(world, 3);
    expect(world.projectiles.filter((s) => s.team === 0 && !s.dead).length).toBe(0);
  });
});
