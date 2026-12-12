/** 길목의 목표 다섯 가지가 "이겼다"까지 가는지, 그리고 우두머리의 흐름과 손잡이(BossCtx) */
import { describe, expect, it } from 'vitest';
import { giveCard } from '@/sim';
import type { SimEnemy, SimPlayer } from '@/sim/internal';
import type { BossCtx, PlayerCtx, Script } from '@/sim/types';
import { countFx, killAll, playerCtx, runTicks } from '@/sim/testkit';
import type { TestWorldOpts } from '@/sim/testkit';
import { bossScript, simWorld, trace } from './_defs';

const sim = (e: unknown): SimEnemy => e as SimEnemy;
type T = ReturnType<typeof simWorld>;

/** 연출가가 도는 싸움을 세운다. 밤손님은 맞지 않게 해 둔다 (목표의 흐름만 본다) */
function fight(spec: TestWorldOpts['spec'], opts: TestWorldOpts = {}): T {
  const t = simWorld({ idle: false, ...opts, spec });
  (t.player as SimPlayer).iframes = 1e9;
  return t;
}

describe('섬멸', () => {
  it('무리를 차례로 다 잡으면 이긴다. 남은 것은 날아와 주워진다', () => {
    const { world, player, log } = fight({ objective: 'purge', budget: 6 });
    giveCard(player, 't.echo');
    expect(world.combat).toMatchObject({ objective: 'purge', goal: 4, count: 0, cleared: false });
    runTicks(world, 50);
    expect(world.enemies.length).toBe(0);
    runTicks(world, 20);
    // 1초 뒤 첫 무리: 대장 하나에 졸개들
    expect(world.enemies.length).toBeGreaterThan(1);
    expect(world.enemies.filter((e) => e.leader).length).toBe(1);
    expect(world.enemies[0].spawnT).toBeGreaterThan(0);
    expect(world.combat.flocks).toBe(1);

    let spawned = world.enemies.length;
    const seen = new Set(world.enemies.map((e) => e.id));
    const counts: number[] = [];
    runTicks(world, 3000, undefined, () => {
      for (const e of world.enemies) {
        if (!seen.has(e.id)) {
          seen.add(e.id);
          spawned++;
        }
      }
      if (world.targets > 0 && world.targets === world.enemies.length) {
        killAll(world);
        counts.push(world.director!.beaten);
      }
      return world.combat.cleared;
    });
    // 무리를 다 잡을 때마다 하나씩 오른다
    expect(counts).toEqual([1, 2, 3, 4]);
    expect(world.combat.cleared).toBe(true);
    expect(world.combat.progress).toBe(1);
    expect(world.combat.count).toBe(4);
    expect(log.kills.length).toBe(spawned);
    expect(log.cleared).toBe(false);
    expect(world.pickups.length).toBeGreaterThan(0);
    expect(countFx(world, 'objective')).toBe(1);

    runTicks(world, 80);
    expect(log.cleared).toBe(true);
    expect(world.inCombat).toBe(false);
    expect(world.pickups.length).toBe(0);
    expect(log.xp).toBeGreaterThanOrEqual(spawned);
    expect(trace.count('echo.onNodeClear')).toBe(1);
    expect(log.wiped).toBe(false);
  });

  it('잡지 않고 있으면 다음 무리는 14초 뒤에 온다', () => {
    const { world } = fight({ objective: 'purge', budget: 6 });
    runTicks(world, 120);
    const first = world.enemies.length;
    runTicks(world, 600);
    expect(world.enemies.length).toBe(first);
    runTicks(world, 300);
    expect(world.enemies.length).toBeGreaterThan(first);
    expect(world.combat.flocks).toBe(2);
  });
});

describe('버티기', () => {
  it('시간을 채우면 이긴다. 남은 닭은 달아나 사라진다', () => {
    const { world, log } = fight({ objective: 'survive', budget: 6 });
    // 50 + 5 × 막
    expect(world.combat.goal).toBe(55);
    runTicks(world, 600);
    expect(world.combat.count).toBe(45);
    expect(world.combat.progress).toBeCloseTo(10 / 55, 2);
    expect(world.enemies.length).toBeGreaterThan(3);
    const took = runTicks(world, 3600, undefined, () => world.combat.cleared);
    expect(took).toBeGreaterThan(2690);
    expect(took).toBeLessThan(2710);
    const left = world.enemies.length;
    expect(left).toBeGreaterThan(10);
    // 달아나는 닭은 겨눌 수 없고, 잡은 것으로 치지 않는다
    runTicks(world, 1);
    expect(world.targets).toBe(0);
    for (const e of world.enemies) expect(sim(e).fleeT).toBeGreaterThan(0);
    runTicks(world, 80);
    expect(log.cleared).toBe(true);
    expect(world.enemies.length).toBe(0);
    expect(log.kills.length).toBe(0);
  });
});

describe('울음 끊기', () => {
  it('울음닭을 다 잡으면 이긴다', () => {
    const { world, player, log } = fight({ objective: 'silence', budget: 6, biomeId: 't.criers' });
    const criers = world.enemies.filter((e) => sim(e).crier);
    expect(criers.length).toBe(3);
    expect(world.combat.goal).toBe(3);
    for (const c of criers) expect(c.defId).toBe('t.crier');
    // 호위가 붙어 있다
    expect(world.enemies.length).toBeGreaterThan(3);
    runTicks(world, 100);
    const ctx = playerCtx(player);
    ctx.hit(criers[0], { damage: 9999 });
    runTicks(world, 1);
    expect(world.combat.count).toBe(1);
    expect(world.combat.progress).toBeCloseTo(1 / 3);
    ctx.hit(criers[1], { damage: 9999 });
    ctx.hit(criers[2], { damage: 9999 });
    runTicks(world, 1);
    expect(world.combat.cleared).toBe(true);
    runTicks(world, 80);
    expect(log.cleared).toBe(true);
    expect(world.enemies.length).toBe(0);
    expect(log.kills.length).toBe(3);
  });

  it('울음이 세 번 끝까지 울리면 거짓 새벽: 체력의 25% 를 잃고 닭이 내달린다', () => {
    const { world, player } = fight({ objective: 'silence', budget: 6, biomeId: 't.criers' });
    const dawns: number[] = [];
    let last = 0;
    const took = runTicks(world, 1500, undefined, () => {
      const d = world.combat.dawn;
      if (d !== last) {
        dawns.push(+d.toFixed(2));
        last = d;
      }
      return player.hp < 100;
    });
    // 울 때마다 1/3 씩 차고, 다 차면 비워진다
    expect(dawns).toEqual([0.33, 0.67, 0]);
    expect(took).toBeLessThan(1500);
    expect(player.hp).toBe(75);
    expect(world.rushMul).toBe(1.3);
    expect(world.fx.some((f) => f.kind === 'sfx' && f.str === 'crow_full')).toBe(true);
    // 내달리기는 10초. (울음닭 둘을 잡아 둔다: 그사이 새벽이 또 오지 않게)
    const criers = world.enemies.filter((e) => sim(e).crier);
    playerCtx(player).hit(criers[0], { damage: 9999 });
    playerCtx(player).hit(criers[1], { damage: 9999 });
    runTicks(world, 590);
    expect(world.rushMul).toBe(1.3);
    expect(world.speedOf(sim(criers[2]))).toBe(0);
    const runner = sim(world.enemies.find((e) => e.defId === 't.minion'));
    expect(world.speedOf(runner) / (runner.baseSpeed * runner.buffMul)).toBeCloseTo(1.3);
    runTicks(world, 20);
    expect(world.rushMul).toBe(1);
    expect(world.combat.cleared).toBe(false);
  });
});

describe('사냥', () => {
  it('사냥감(수식어 붙은 큰 닭)을 잡으면 이긴다. 길어지면 졸개가 거든다', () => {
    const { world, player, log } = fight({ objective: 'hunt', kind: 'hunt', budget: 6 });
    const mark = world.enemies[0];
    expect(mark.defId).toBe('t.elite');
    expect(mark.elite).toBe(true);
    expect(mark.leader).toBe(true);
    expect(mark.affixes.length).toBeGreaterThan(0);
    expect(world.combat.goal).toBe(1);
    const escort = world.enemies.length;
    expect(escort).toBeGreaterThan(1);
    runTicks(world, 100);
    const ctx = playerCtx(player);
    ctx.hit(mark, { damage: mark.maxHp / 4, raw: true });
    runTicks(world, 1);
    expect(world.combat.progress).toBeCloseTo(0.25);
    runTicks(world, 900);
    expect(world.enemies.length).toBeGreaterThan(escort);
    ctx.hit(mark, { damage: 99999 });
    runTicks(world, 1);
    expect(world.combat.cleared).toBe(true);
    expect(world.combat.count).toBe(1);
    runTicks(world, 80);
    expect(log.cleared).toBe(true);
    expect(log.kills.length).toBe(1);
    expect(log.kills[0]).toMatchObject({ defId: 't.elite', elite: true });
    expect(world.enemies.length).toBe(0);
  });
});

describe('우두머리', () => {
  it('등장 → 단계 → 쓰러짐 → 이김', () => {
    const { world, player, log } = fight({ objective: 'boss', kind: 'boss' });
    const boss = world.getEnemy(world.combat.bossId)!;
    const ctx = playerCtx(player);
    expect(boss.defId).toBe('t.boss');
    expect(boss.maxHp).toBe(1000);
    expect(boss.boss).toMatchObject({ defId: 't.boss', phase: 0, invuln: true, thresholds: [0.5] });
    expect(countFx(world, 'bossIntro')).toBe(1);
    // 밤손님은 아래쪽, 우두머리는 위쪽에 선다
    expect(player.y).toBeCloseTo(world.arena.h * 0.24);
    expect(boss.y).toBeCloseTo(-world.arena.h * 0.2);

    // 등장하는 동안은 맞지 않는다
    ctx.hit(boss, { damage: 100 });
    expect(boss.hp).toBe(1000);
    runTicks(world, 120);
    expect(trace.count('boss.enter0')).toBe(0);
    runTicks(world, 16);
    expect(trace.count('boss.enter0')).toBe(1);
    expect(boss.boss!.bark).toEqual({ ko: '왔느냐.' });
    expect(boss.boss!.invuln).toBe(true);
    runTicks(world, 20);
    expect(boss.boss!.invuln).toBe(false);
    runTicks(world, 60);
    expect(trace.count('boss.spray')).toBeGreaterThan(0);
    expect(world.projectiles.filter((p) => p.team === 1).length).toBeGreaterThanOrEqual(8);
    expect(boss.boss!.bark).toBeNull();

    // 한 방에 단계를 건너뛰지 못한다: 경계(50%)에서 멈춘다
    ctx.hit(boss, { damage: 99999 });
    expect(boss.hp).toBe(500);
    runTicks(world, 1);
    expect(world.combat.progress).toBeCloseTo(0.5);
    expect(boss.boss!.phase).toBe(1);
    expect(countFx(world, 'bossPhase')).toBe(1);
    expect(boss.boss!.invuln).toBe(true);
    runTicks(world, 2);
    expect(trace.events).toContain('boss.enter1:invuln=true');
    // 단계가 바뀌는 동안도 맞지 않고, 무리를 부른다
    ctx.hit(boss, { damage: 100 });
    expect(boss.hp).toBe(500);
    expect(world.enemies.length).toBe(4);
    expect(world.enemies.filter((e) => e.leader).length).toBe(1);
    runTicks(world, 120);
    expect(boss.boss!.invuln).toBe(false);
    expect(trace.events).toContain('boss.spray2:phase=1');

    // 기절은 짧게만 먹고, 밀리지 않는다
    ctx.applyStatus(boss, { id: 'stun', power: 1, duration: 5 });
    expect(boss.statuses.stun!.t).toBeLessThanOrEqual(0.35);
    ctx.knock(boss, 1, 0, 500);
    expect(Math.abs(sim(boss).kx)).toBeLessThan(0.01);

    // 쓰러지는 연출: 탄이 걷히고, 끝나면 남은 닭도 함께 쓰러진다
    ctx.hit(boss, { damage: 99999 });
    expect(boss.hp).toBe(0);
    expect(boss.dead).toBe(false);
    expect(boss.boss!.invuln).toBe(true);
    expect(countFx(world, 'bossDeath')).toBe(1);
    expect(world.projectiles.filter((p) => p.team === 1 && !p.dead).length).toBe(0);
    runTicks(world, 80);
    expect(boss.dead).toBe(false);
    expect(world.combat.cleared).toBe(false);
    runTicks(world, 14);
    expect(boss.dead).toBe(true);
    expect(world.combat.cleared).toBe(true);
    expect(log.kills.length).toBe(4);
    expect(log.kills.filter((k) => k.boss).length).toBe(1);
    runTicks(world, 80);
    expect(log.cleared).toBe(true);
    expect(world.enemies.length).toBe(0);
    expect(log.xp).toBeGreaterThanOrEqual(120);
    expect(player.coins).toBeGreaterThanOrEqual(24);
  });

  it('주문서의 bossId 와 체력 배율을 따른다', () => {
    const { world } = fight({ objective: 'boss', kind: 'boss', bossId: 't.puppet', hpMul: 2 });
    const boss = world.getEnemy(world.combat.bossId)!;
    expect(boss.defId).toBe('t.puppet');
    expect(boss.maxHp).toBe(10000);
    expect(boss.boss!.thresholds).toEqual([]);
  });
});

describe('우두머리의 무늬 고르기', () => {
  /** 고르는 닭과 마주 선다. 밤손님을 우두머리에게서 d 만큼 떨어진 곳에 세우는 손잡이를 함께 준다 */
  function chooser(): T & { boss: SimEnemy; stand(d: number): void; picks(ticks: number): Array<{ name: string; at: number }> } {
    const t = fight({ objective: 'boss', kind: 'boss', bossId: 't.chooser' });
    const boss = sim(t.world.getEnemy(t.world.combat.bossId));
    const stand = (d: number): void => {
      t.player.x = boss.x;
      t.player.y = boss.y + d;
    };
    /** ticks 동안 돌리며 새로 고른 무늬와 그때의 시각을 적는다 */
    const picks = (ticks: number): Array<{ name: string; at: number }> => {
      const out: Array<{ name: string; at: number }> = [];
      let seen = trace.events.length;
      runTicks(t.world, ticks, undefined, () => {
        for (; seen < trace.events.length; seen++) {
          const ev = trace.events[seen];
          if (ev.startsWith('pick.')) out.push({ name: ev.slice(5), at: t.world.time });
        }
        return false;
      });
      return out;
    };
    return { ...t, boss, stand, picks };
  }

  it('거리에 맞는 무늬만 고른다. 쓸 것이 하나뿐이면 그것을 되풀이한다', () => {
    const a = chooser();
    a.stand(60);
    const near = a.picks(600);
    expect(near.length).toBeGreaterThan(20);
    expect(new Set(near.map((p) => p.name))).toEqual(new Set(['near']));

    // 맞는 무늬가 없는 거리에서는 쉬면서 기다린다
    a.stand(320);
    a.picks(30);
    expect(a.picks(180)).toEqual([]);
    expect(a.boss.dead).toBe(false);

    a.stand(60);
    expect(a.picks(120).length).toBeGreaterThan(0);
  });

  it('무게가 큰 무늬를 더 자주 고르고, 같은 무늬를 잇달아 쓰지 않는다', () => {
    const a = chooser();
    a.stand(180);
    const list = a.picks(3000).map((p) => p.name);
    expect(list.length).toBeGreaterThan(150);
    const n = (name: string): number => list.filter((x) => x === name).length;
    expect(n('heavy') + n('lightA') + n('lightB')).toBe(list.length);
    // 무게가 0 인 무늬는 다른 것이 있는 한 나오지 않는다
    expect(n('never')).toBe(0);
    for (let i = 1; i < list.length; i++) expect(list[i], `${i}번째`).not.toBe(list[i - 1]);
    // 잇달아 쓰지 못하니 무거운 무늬도 절반을 넘지는 못한다: 무거운 것 47%, 가벼운 것 각 26% 쯤
    expect(n('heavy')).toBeGreaterThan(n('lightA') * 1.4);
    expect(n('heavy')).toBeGreaterThan(n('lightB') * 1.4);
    expect(n('heavy')).toBeLessThanOrEqual(Math.ceil(list.length / 2));
    expect(n('lightA')).toBeGreaterThan(0);
    expect(n('lightB')).toBeGreaterThan(0);
    // 가벼운 무늬 다음에는 여덟에 일곱 꼴 넘게 무거운 무늬가 온다 (8 : 1)
    let afterLight = 0;
    let heavyNext = 0;
    for (let i = 0; i + 1 < list.length; i++) {
      if (list[i] === 'heavy') continue;
      afterLight++;
      if (list[i + 1] === 'heavy') heavyNext++;
    }
    expect(heavyNext / afterLight).toBeGreaterThan(0.75);
  });

  it('재사용 대기가 있는 무늬는 그동안 다시 나오지 않는다', () => {
    const a = chooser();
    a.stand(440);
    const list = a.picks(900);
    expect(new Set(list.map((p) => p.name))).toEqual(new Set(['slow', 'filler']));
    const slow = list.filter((p) => p.name === 'slow');
    expect(slow.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < slow.length; i++) expect(slow[i].at - slow[i - 1].at).toBeGreaterThanOrEqual(2);
    // 기다리는 동안에는 남은 하나를 되풀이한다
    let repeats = 0;
    for (let i = 1; i < list.length; i++) if (list[i].name === 'filler' && list[i - 1].name === 'filler') repeats++;
    expect(repeats).toBeGreaterThan(10);
    // 대기가 끝나면 곧 다시 쓴다
    for (let i = 1; i < slow.length; i++) expect(slow[i].at - slow[i - 1].at).toBeLessThan(2.6);
  });

  it('손수 짠 쓰러지는 연출이 끝나야 쓰러진다. 알림은 똑같이 나간다', () => {
    const a = chooser();
    a.stand(440);
    a.picks(200);
    const ctx = playerCtx(a.player);
    ctx.hit(a.boss, { damage: 99999 });
    expect(a.boss.hp).toBe(0);
    expect(a.boss.dead).toBe(false);
    expect(a.boss.boss!.invuln).toBe(true);
    expect(countFx(a.world, 'bossDeath')).toBe(1);
    runTicks(a.world, 2);
    expect(trace.count('chooser.death')).toBe(1);
    expect(a.boss.boss!.bark).toEqual({ ko: '저울이 기운다.' });
    // 연출 중에는 무늬를 더 고르지 않는다
    expect(a.picks(24)).toEqual([]);
    expect(a.boss.dead).toBe(false);
    expect(a.world.combat.cleared).toBe(false);
    runTicks(a.world, 8);
    expect(trace.count('chooser.gone')).toBe(1);
    expect(a.boss.dead).toBe(true);
    expect(a.world.combat.cleared).toBe(true);
    expect(a.log.kills.filter((k) => k.boss).length).toBe(1);
  });
});

describe('우두머리의 손잡이', () => {
  /** 꼭두각시 우두머리에게 무늬 하나를 시키고, 그 무늬가 시작된 틱에서 멈춘다 */
  function puppet(run: (ctx: BossCtx) => Script): T & { boss: SimEnemy; ctx: PlayerCtx } {
    const t = simWorld({ idle: false, spec: { objective: 'boss', kind: 'boss', bossId: 't.puppet' } });
    const boss = sim(t.world.getEnemy(t.world.combat.bossId));
    bossScript.run = function* (ctx) {
      trace.events.push('puppet.start');
      yield* run(ctx);
    };
    runTicks(t.world, 400, undefined, () => trace.count('puppet.start') > 0);
    expect(trace.count('puppet.start')).toBe(1);
    (t.player as SimPlayer).iframes = 0;
    return { ...t, boss, ctx: playerCtx(t.player) };
  }
  const done = (): boolean => trace.count('puppet.done') > 0;

  it('moveTo: 그 자리까지 걸어간다 (빠르기 배율 · 제한 시간)', () => {
    const a = puppet(function* (ctx) {
      yield* ctx.moveTo(200, 100);
    });
    runTicks(a.world, 120);
    expect(a.boss.anim).toBe('walk');
    // 초당 100
    expect(Math.hypot(a.boss.x, a.boss.y + 200)).toBeCloseTo(200, -1);
    const took = runTicks(a.world, 300, undefined, done);
    expect(took).toBeLessThan(110);
    expect(Math.hypot(a.boss.x - 200, a.boss.y - 100)).toBeLessThan(11);

    const b = puppet(function* (ctx) {
      yield* ctx.moveTo(200, 100, 2, 1);
    });
    runTicks(b.world, 300, undefined, done);
    // 두 배 빠르기로 1초만 걷고 그만둔다
    expect(Math.hypot(b.boss.x, b.boss.y + 200)).toBeCloseTo(200, -1);
  });

  it('charge: 선 전조 뒤에 내달려, 길 위의 밤손님을 한 번 친다', () => {
    const { world, player, boss } = puppet(function* (ctx) {
      yield* ctx.charge(Math.PI / 2, { windup: 0.1, speed: 600, dist: 500, damage: 20 });
    });
    const tele = world.zones.find((z) => z.visual === 'telegraph')!;
    expect(tele.shape).toMatchObject({ kind: 'line', len: 500, width: 80 });
    // 전조는 0.35초 아래로 내려가지 않는다
    expect(tele.delay).toBeCloseTo(0.35);
    expect(boss.anim).toBe('windup');
    runTicks(world, 18);
    expect(boss.y).toBeCloseTo(-200);
    expect(player.hp).toBe(100);
    runTicks(world, 80, undefined, done);
    expect(boss.y).toBeCloseTo(300, -1);
    expect(player.hp).toBe(80);
    expect(countFx(world, 'dust')).toBeGreaterThanOrEqual(2);
  });

  it('charge: 벽에 닿으면 멈춘다', () => {
    const { world, boss } = puppet(function* (ctx) {
      yield* ctx.charge(0, { windup: 0.4, speed: 800, dist: 5000, damage: 20 });
    });
    const took = runTicks(world, 300, undefined, done);
    expect(took).toBeLessThan(100);
    expect(boss.x).toBeCloseTo(world.arena.w / 2 - boss.radius);
    expect(countFx(world, 'shake')).toBeGreaterThan(0);
  });

  it('leap: 떨어질 자리를 보여 주고 날아가 찍는다', () => {
    const { world, player, boss } = puppet(function* (ctx) {
      yield* ctx.leap(40, 240, { airtime: 0.6, radius: 80, damage: 25 });
    });
    const tele = world.zones.find((z) => z.visual === 'telegraph')!;
    expect(tele.shape).toMatchObject({ kind: 'circle', r: 80 });
    expect(tele.x).toBe(40);
    expect(tele.y).toBe(240);
    expect(tele.delay).toBeCloseTo(0.6);
    runTicks(world, 20);
    expect(boss.airborne).toBe(true);
    expect(boss.anim).toBe('fly');
    expect(player.hp).toBe(100);
    runTicks(world, 60, undefined, done);
    expect(boss.x).toBeCloseTo(40);
    expect(boss.y).toBeCloseTo(240);
    expect(boss.airborne).toBe(false);
    expect(player.hp).toBe(75);
    expect(world.zones.some((z) => z.visual === 'slam')).toBe(true);
  });

  it('leap: 자리를 뜨면 맞지 않고, 싸움터 밖으로는 뛰지 않는다', () => {
    const { world, player, boss } = puppet(function* (ctx) {
      yield* ctx.leap(5000, 240, { airtime: 0.1, radius: 80, damage: 25 });
    });
    const tele = world.zones.find((z) => z.visual === 'telegraph')!;
    expect(tele.x).toBeCloseTo(world.arena.w / 2 - boss.radius);
    // 체공도 전조다: 0.45초 아래로 내려가지 않는다
    expect(tele.delay).toBeCloseTo(0.45);
    runTicks(world, 60, undefined, done);
    expect(boss.x).toBeCloseTo(world.arena.w / 2 - boss.radius);
    expect(player.hp).toBe(100);
  });

  it('crow: 다 차면 새벽 고리가 퍼지고 true 를 돌려준다', () => {
    let result: boolean | null = null;
    const { world, player, boss } = puppet(function* (ctx) {
      result = yield* ctx.crow({ charge: 2, damage: 30, radius: 300 });
    });
    expect(boss.crowing).toBe(true);
    expect(countFx(world, 'crowCharge')).toBe(1);
    runTicks(world, 60);
    expect(boss.crow).toBeCloseTo(0.5, 1);
    // 싸움터의 새벽 게이지가 우두머리의 울음을 따른다
    expect(world.combat.dawn).toBeCloseTo(boss.crow);
    player.y = 0;
    runTicks(world, 62);
    expect(countFx(world, 'crowRelease')).toBe(1);
    expect(world.combat.dawn).toBe(0);
    expect(result).toBeNull();
    runTicks(world, 50, undefined, done);
    expect(result).toBe(true);
    expect(player.hp).toBe(70);
  });

  it('crow: 모으는 동안 최대 체력의 5% 를 깎으면 끊기고, 우두머리가 비틀거린다', () => {
    let result: boolean | null = null;
    const { world, player, log, boss, ctx } = puppet(function* (bctx) {
      result = yield* bctx.crow({ charge: 2, damage: 30 });
    });
    giveCard(player, 't.echo');
    // 울기 전에 준 피해는 치지 않는다: 5000 의 5% = 250
    runTicks(world, 30);
    ctx.hit(boss, { damage: 200, raw: true, noProc: true });
    runTicks(world, 2);
    expect(countFx(world, 'crowCut')).toBe(0);
    ctx.hit(boss, { damage: 60, raw: true, noProc: true });
    runTicks(world, 2);
    expect(countFx(world, 'crowCut')).toBe(1);
    expect(log.counters.crowCuts).toBe(1);
    expect(trace.count('echo.onCrowCut')).toBe(1);
    expect(boss.crowing).toBe(false);
    expect(boss.anim).toBe('stun');
    expect(world.combat.dawn).toBe(0);
    expect(result).toBeNull();
    const took = runTicks(world, 200, undefined, done);
    // 1.4초 동안 틈이 난다
    expect(took).toBeGreaterThan(78);
    expect(took).toBeLessThan(92);
    expect(result).toBe(false);
    expect(countFx(world, 'crowRelease')).toBe(0);
    expect(player.hp).toBe(100);
  });

  it('patternAndWait: 무늬가 다 나갈 때까지 기다린다', () => {
    const { world } = puppet(function* (ctx) {
      yield* ctx.patternAndWait({ shape: 'ring', proj: 't.eb', count: 6, speed: 100, damage: 1, repeat: 3, interval: 0.25 });
      trace.events.push('after');
    });
    const shots = (): number => world.projectiles.filter((p) => p.team === 1).length;
    expect(shots()).toBe(6);
    runTicks(world, 25);
    expect(shots()).toBe(12);
    expect(trace.count('after')).toBe(0);
    runTicks(world, 10);
    expect(shots()).toBe(18);
    expect(trace.count('after')).toBe(1);
  });

  it('summonFlock · bark · setInvuln · 자리 고르기 · 읽을 수 있는 것', () => {
    const out: Record<string, unknown> = {};
    const points: Array<{ x: number; y: number }> = [];
    const near: Array<{ x: number; y: number }> = [];
    const { world, player, boss, ctx } = puppet(function* (bctx) {
      out.phase = bctx.phase;
      out.ratio = bctx.hpRatio;
      out.arena = bctx.arena;
      out.boss = bctx.boss;
      bctx.summonFlock(
        [
          { enemy: 't.leader', count: 1 },
          { enemy: 't.minion', count: 2 },
        ],
        { x: 300, y: 0, r: 50 },
      );
      bctx.summonFlock([{ enemy: 't.chick', count: 2 }]);
      bctx.bark({ ko: '물러가라.' }, 0.5);
      bctx.setInvuln(true);
      for (let i = 0; i < 200; i++) points.push(bctx.randomPoint(200));
      for (let i = 0; i < 50; i++) near.push(bctx.pointNearTarget(150));
      yield 1;
      bctx.setInvuln(false);
      yield 1;
    });
    expect(out.phase).toBe(0);
    expect(out.ratio).toBe(1);
    expect(out.arena).toBe(world.arena);
    expect(out.boss).toBe(boss);

    const flock = world.enemies.filter((e) => e.defId === 't.leader' || e.defId === 't.minion');
    expect(flock.length).toBe(3);
    expect(flock.filter((e) => e.leader).length).toBe(1);
    for (const e of flock) expect(Math.hypot(e.x - 300, e.y)).toBeLessThan(110);
    const chicks = world.enemies.filter((e) => e.defId === 't.chick');
    expect(chicks.length).toBe(2);
    // 자리를 주지 않으면 우두머리 곁에
    for (const e of chicks) expect(Math.hypot(e.x - boss.x, e.y - boss.y)).toBeLessThan(220);

    expect(boss.boss!.bark).toEqual({ ko: '물러가라.' });
    ctx.hit(boss, { damage: 100 });
    expect(boss.hp).toBe(5000);
    runTicks(world, 40);
    expect(boss.boss!.bark).toBeNull();
    runTicks(world, 30);
    ctx.hit(boss, { damage: 100 });
    expect(boss.hp).toBe(4900);

    for (const p of points) {
      expect(Math.abs(p.x)).toBeLessThanOrEqual(world.arena.w / 2 - 200);
      expect(Math.abs(p.y)).toBeLessThanOrEqual(world.arena.h / 2 - 200);
    }
    expect(new Set(points.map((p) => Math.round(p.x))).size).toBeGreaterThan(100);
    for (const p of near) {
      expect(Math.hypot(p.x - player.x, p.y - player.y)).toBeCloseTo(150, 0);
      // 우두머리가 있는 쪽(위)으로 치우쳐 있다
      expect(p.y).toBeLessThan(player.y);
    }
  });
});
