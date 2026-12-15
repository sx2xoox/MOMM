/**
 * 싸움 규칙 묶음(E1)과 엔진 손질: 기절 틈 · 우두머리 막기와 온 자리 · 몸날리기 칸 · 조용한 쓰러짐 · 우두머리 울음 셈 ·
 * 터지는 소품 · 서열 1 후계 · 머리 위 숫자 · 재주 칸 · 부축 · 돌진과 몸통 박치기 · 알 · 제 재사용 줄이기 · 눈금 ·
 * 단계별 모으는 시간 · 스크립트 감시 · 개발판 경고.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyStatus, hurtPlayer, REVIVE_SHARE } from '@/sim/damage';
import { isDev, devWarn } from '@/sim/dev';
import { composeFlock, spawnFlock } from '@/sim/director';
import { layEgg, SCRIPT_CAP } from '@/sim/enemies';
import { applyAffix } from '@/sim/flocks';
import { SB_FREEZE, SB_SLOW, SB_STUN } from '@/sim/internal';
import type { SimEnemy, SimPlayer, SimProp } from '@/sim/internal';
import type { NetEnemyState } from '@/sim/net';
import { Affixes, Props } from '@/sim/registry';
import { flatBaseHp } from '@/sim/run/scaling';
import { DT } from '@/sim/types';
import type { BossCtx, Script } from '@/sim/types';
import { World } from '@/sim/world';
import { ENTER_MAX } from '@/sim/boss';
import {
  countFx,
  enemyCtx,
  giveCard,
  giveSkill,
  holdStill,
  input,
  playerCtx,
  removeCard,
  runTicks,
  spawnTestEnemy,
  testSpec,
  upgradeWeapon,
  swapWeapon,
} from '@/sim/testkit';
import { simWorld } from './_defs';
import { rules } from './_rules';

const sim = (e: unknown): SimEnemy => e as SimEnemy;
const simP = (p: unknown): SimPlayer => p as SimPlayer;
type W = ReturnType<typeof simWorld>;

beforeEach(() => rules.reset());

/** 우두머리 싸움을 세운다. 등장 연출이 끝나 무늬를 고르기 시작할 때까지 돌린다 */
function bossFight(bossId: string): W & { boss: SimEnemy } {
  const t = simWorld({ idle: false, spec: { objective: 'boss', kind: 'boss', bossId } });
  const boss = sim(t.world.getEnemy(t.world.combat.bossId));
  return { ...t, boss };
}

/** 문지기에게 무늬 하나를 시키고 그 무늬가 시작될 때까지 돌린다 */
function warden(run: (ctx: BossCtx) => Script): W & { boss: SimEnemy } {
  const t = bossFight('t.r.warden');
  rules.bossRun = function* (ctx) {
    rules.events.push('warden.start');
    yield* run(ctx);
  };
  runTicks(t.world, 400, undefined, () => rules.events.indexOf('warden.start') >= 0);
  expect(rules.events).toContain('warden.start');
  return t;
}

function barrelAt(world: World, x: number, y: number, id: number): SimProp {
  const def = Props.get('t.r.barrel');
  const prop: SimProp = {
    id,
    defId: def.id,
    x,
    y,
    r: def.r!,
    w: 0,
    h: 0,
    solid: true,
    hp: def.hp!,
    shake: 0,
    dead: false,
    def,
    rect: false,
    destructible: true,
  };
  world.props.push(prop);
  world.propGrid.build(world.arena, world.props);
  world.breakables++;
  return prop;
}

describe('기절 틈 (lockImmune)', () => {
  it('정예: 기절이 풀리면 2초 동안 새 기절을 버티고, 피해·둔화·넉백은 그대로 든다', () => {
    const { world, player } = simWorld();
    const e = sim(spawnTestEnemy(world, 't.elite', 300, 0));
    holdStill(e);
    applyStatus(world, e, 'stun', 1, 0.5, 0, -1);
    expect(e.afflicted & SB_STUN).not.toBe(0);
    expect(e.lockImmune).toBe(0);
    runTicks(world, 31);
    expect(e.afflicted & SB_STUN).toBe(0);
    expect(e.lockImmune).toBeGreaterThan(1.95);
    // 틈 동안: 기절은 들지 않고 버팀 표시만 난다
    applyStatus(world, e, 'stun', 1, 1, 0, -1);
    expect(e.afflicted & SB_STUN).toBe(0);
    expect(countFx(world, 'resist')).toBe(1);
    // 0.3초 안에 다시 버티면 표시는 한 번만
    applyStatus(world, e, 'freeze', 1, 1, 0, -1);
    expect(e.afflicted & SB_FREEZE).toBe(0);
    expect(countFx(world, 'resist')).toBe(1);
    // 피해 · 둔화 · 넉백은 든다
    const hp = e.hp;
    playerCtx(player).hit(e, { damage: 10, knockback: 200, raw: true });
    expect(e.hp).toBe(hp - 10);
    expect(Math.hypot(e.kx, e.ky)).toBeGreaterThan(0);
    applyStatus(world, e, 'slow', 0.5, 1, 0, -1);
    expect(e.afflicted & SB_SLOW).not.toBe(0);
    // 2초가 지나면 다시 든다
    runTicks(world, 120);
    expect(e.lockImmune).toBe(0);
    applyStatus(world, e, 'stun', 1, 0.5, 0, -1);
    expect(e.afflicted & SB_STUN).not.toBe(0);
  });

  it('우두머리: 빙결이 풀린 뒤 틈 동안 냉기는 얼음이 되지 못한다', () => {
    const { world, boss } = bossFight('t.r.warden');
    applyStatus(world, boss, 'freeze', 1, 1, 0, -1);
    expect(boss.afflicted & SB_FREEZE).not.toBe(0);
    runTicks(world, 120, undefined, () => (boss.afflicted & SB_FREEZE) === 0);
    expect(boss.lockImmune).toBeGreaterThan(1.9);
    // 빙결 뒤의 냉기 면역(3초)을 지나 보낼 수는 없으니, 냉기 면역만 걷고 본다
    boss.chillImmune = 0;
    applyStatus(world, boss, 'chill', 0.6, 2, 0, -1);
    applyStatus(world, boss, 'chill', 0.6, 2, 0, -1);
    expect(boss.afflicted & SB_FREEZE).toBe(0);
    expect(boss.statuses.chill!.power).toBeLessThan(1);
    expect(countFx(world, 'resist')).toBeGreaterThanOrEqual(1);
  });

  it('보통 닭에게는 틈이 없다', () => {
    const { world } = simWorld();
    const e = sim(spawnTestEnemy(world, 't.dummy', 300, 0));
    applyStatus(world, e, 'stun', 1, 0.2, 0, -1);
    runTicks(world, 13);
    expect(e.afflicted & SB_STUN).toBe(0);
    expect(e.lockImmune).toBe(0);
    applyStatus(world, e, 'stun', 1, 0.2, 0, -1);
    expect(e.afflicted & SB_STUN).not.toBe(0);
    expect(countFx(world, 'resist')).toBe(0);
  });
});

describe('막기의 차례와 온 자리', () => {
  it('우두머리의 막기가 수식어의 막기보다 먼저, 직접 맞은 피해에만 돈다', () => {
    const { world, player, boss } = warden(function* () {
      yield 30;
    });
    applyAffix(world, boss, Affixes.get('t.r.shell'));
    rules.bossGuardMul = 0.5;
    const hp = boss.hp;
    playerCtx(player).hit(boss, { damage: 100, raw: true });
    expect(boss.hp).toBe(hp - 50);
    expect(rules.guards.map((g) => g.who)).toEqual(['boss', 'affix']);
    // 맞은 자리: 밤손님의 자리, 방향은 밤손님 → 우두머리
    const from = rules.guards[0].from!;
    expect(from.x).toBe(player.x);
    expect(from.y).toBe(player.y);
    expect(from.dir).toBeCloseTo(Math.atan2(boss.y - player.y, boss.x - player.x));
    expect(rules.guards[1].from).toEqual(from);
    // 상태이상의 피해는 막기를 거치지 않는다
    rules.guards.length = 0;
    applyStatus(world, boss, 'burn', 5, 1, 0, 0);
    runTicks(world, 40);
    expect(rules.guards.length).toBe(0);
  });

  it('막기가 0 을 돌려주면 우두머리는 다치지 않는다', () => {
    const { player, boss } = warden(function* () {
      yield 30;
    });
    rules.bossGuardMul = 0;
    const hp = boss.hp;
    playerCtx(player).hit(boss, { damage: 100, raw: true });
    expect(boss.hp).toBe(hp);
  });

  it('탄은 제 자리와 진행 방향을, 광선은 뻗기 시작한 자리와 각도를 넘긴다', () => {
    const { world, player } = simWorld();
    const e = spawnTestEnemy(world, 't.r.shield', 200, 0);
    playerCtx(player).shoot({ proj: 't.shot', angle: 0, speed: 600, damage: 5, raw: true });
    runTicks(world, 40, undefined, () => rules.guards.length > 0);
    const shot = rules.guards[0].from!;
    expect(shot.dir).toBeCloseTo(0);
    expect(shot.x).toBeGreaterThan(150);
    expect(shot.x).toBeLessThan(200);
    rules.guards.length = 0;
    playerCtx(player).hitLine(-50, 30, -0.1, 400, 80, { damage: 5, raw: true });
    expect(rules.guards[0].from).toEqual({ x: -50, y: 30, dir: -0.1 });
    // 범위 피해는 범위의 한가운데
    rules.guards.length = 0;
    playerCtx(player).hitCircle(e.x - 20, e.y, 60, { damage: 5, raw: true });
    const c = rules.guards[0].from!;
    expect(c.x).toBe(e.x - 20);
    expect(c.dir).toBeCloseTo(0);
  });
});

describe('몸날리기 칸', () => {
  it('addDash 는 최대를 넘지 않고, 다 차면 다시 차는 시계를 비운다', () => {
    const { world, player } = simWorld();
    const p = simP(player);
    expect(p.dashMax).toBe(2);
    p.dashCharges = 0;
    p.dashRecharge = 0.7;
    const ctx = playerCtx(player);
    ctx.addDash();
    expect(p.dashCharges).toBe(1);
    expect(p.dashRecharge).toBe(0.7);
    ctx.addDash(5);
    expect(p.dashCharges).toBe(2);
    expect(p.dashRecharge).toBe(0);
    ctx.addDash(-1);
    ctx.addDash(0.5);
    expect(p.dashCharges).toBe(2);
    runTicks(world, 1);
    expect(p.dashCharges).toBe(2);
  });

  it('칸이 0 이하로 줄면 몸날리기를 못 한다', () => {
    const { world, player } = simWorld();
    const p = simP(player);
    p.stats.setMods('test', [{ stat: 'dashCharges', add: -9 }]);
    runTicks(world, 1);
    expect(p.dashMax).toBe(0);
    expect(p.dashCharges).toBe(0);
    runTicks(world, 30, { mx: 1, dash: true });
    expect(p.dashT).toBe(0);
    expect(countFx(world, 'dash')).toBe(0);
    // 다시 차지도 않는다
    runTicks(world, 120);
    expect(p.dashCharges).toBe(0);
    playerCtx(player).addDash(1);
    expect(p.dashCharges).toBe(0);
  });
});

describe('조용한 쓰러짐 (quietDeath)', () => {
  it('처치 연출을 내지 않는다 — 맞아서도, 자폭해서도', () => {
    const { world, player, log } = simWorld();
    const q = spawnTestEnemy(world, 't.r.quiet', 200, 0);
    playerCtx(player).hit(q, { damage: 99, raw: true });
    runTicks(world, 1);
    expect(q.dead).toBe(true);
    expect(log.kills.length).toBe(1);
    expect(countFx(world, 'kill')).toBe(0);
    const b = spawnTestEnemy(world, 't.r.quietBurster', 120, 0, { spawnT: 0 });
    simP(player).iframes = 1e9;
    runTicks(world, 300, undefined, () => b.dead);
    expect(b.dead).toBe(true);
    expect(countFx(world, 'explode')).toBe(1);
    expect(countFx(world, 'kill') + countFx(world, 'killBig')).toBe(0);
  });

  it('우두머리가 쓰러지며 함께 쓰러뜨리는 닭도 조용하다', () => {
    const { world, player, boss } = warden(function* () {
      yield 30;
    });
    const q = spawnTestEnemy(world, 't.r.quiet', 300, 200);
    playerCtx(player).hit(boss, { damage: 1e9, raw: true });
    runTicks(world, 600, undefined, () => q.dead && boss.dead);
    expect(q.dead).toBe(true);
    expect(boss.dead).toBe(true);
    expect(countFx(world, 'kill')).toBe(0);
  });
});

describe('우두머리의 울음 셈', () => {
  it('울음을 끝까지 울면 crowsDone 이 오르고, 끊기면 bossCrowCuts 가 함께 오른다', () => {
    const { world, player, log, boss } = warden(function* (ctx) {
      yield* ctx.crow({ charge: 0.3, damage: 0 });
      rules.events.push('crow1');
      yield* ctx.crow({ charge: 3, damage: 0, cut: 0.01 });
      rules.events.push('crow2');
    });
    runTicks(world, 120, undefined, () => rules.events.indexOf('crow1') >= 0);
    expect(boss.bossRun!.crowsDone).toBe(1);
    expect(world.bossCrowsDone).toBe(1);
    expect(log.counters.bossCrowCuts).toBeUndefined();
    // 두 번째 울음은 끊는다
    runTicks(world, 10);
    expect(boss.crowing).toBe(true);
    playerCtx(player).hit(boss, { damage: boss.maxHp * 0.02, raw: true });
    runTicks(world, 120, undefined, () => rules.events.indexOf('crow2') >= 0);
    expect(log.counters.crowCuts).toBe(1);
    expect(log.counters.bossCrowCuts).toBe(1);
    expect(boss.bossRun!.crowsDone).toBe(1);
    expect(world.bossCrowsDone).toBe(1);
  });

  it('깊이 몫을 탄 우두머리도 울음을 끊는 데 드는 피해는 깊이 0 과 같다 (최대 체력 ÷ 깊이 몫)', () => {
    const share = 3;
    const t = simWorld({ idle: false, spec: { objective: 'boss', kind: 'boss', bossId: 't.r.warden', act: 1, hpMul: share, baseHpMul: flatBaseHp(1, true) * share } });
    const boss = sim(t.world.getEnemy(t.world.combat.bossId));
    rules.bossRun = function* (ctx) {
      rules.events.push('warden.start');
      yield* ctx.crow({ charge: 3, damage: 0, cut: 0.01 });
      rules.events.push('crow');
    };
    runTicks(t.world, 400, undefined, () => rules.events.indexOf('warden.start') >= 0);
    runTicks(t.world, 10);
    expect(boss.crowing).toBe(true);
    // 최대 체력의 0.4% 는 cut 0.01 에 못 미치지만, 깊이 몫 3 을 덜면 깊이 0 의 체력의 1.2% 다
    playerCtx(t.player).hit(boss, { damage: boss.maxHp * 0.004, raw: true });
    runTicks(t.world, 120, undefined, () => rules.events.indexOf('crow') >= 0);
    expect(t.log.counters.bossCrowCuts).toBe(1);
    expect(boss.bossRun!.crowsDone).toBe(0);
  });
});

describe('터지는 소품 (burst · onBreak)', () => {
  it('닭은 곧바로, 밤손님은 0.45초 전조 뒤에 맞고, 곁의 통도 터진다', () => {
    const { world, player, log } = simWorld();
    const p = simP(player);
    const barrel = barrelAt(world, 150, 0, 9001);
    const next = barrelAt(world, 230, 0, 9002);
    const near = sim(spawnTestEnemy(world, 't.dummy', 100, -60));
    const far = sim(spawnTestEnemy(world, 't.dummy', 450, 0));
    near.spawnT = 0;
    far.spawnT = 0;
    // 밤손님을 터질 자리 곁으로 옮긴다
    p.x = p.px = 100;
    p.y = p.py = 0;
    p.iframes = 0;
    playerCtx(player).shoot({ proj: 't.shot', angle: 0, speed: 600, damage: 50, life: 1, raw: true });
    runTicks(world, 20, undefined, () => barrel.dead);
    expect(barrel.dead).toBe(true);
    // 닭: 곧바로 40 (길목 배율 1)
    expect(near.hp).toBe(60);
    expect(far.hp).toBe(100);
    // 연쇄: 곁의 통도 터졌다
    expect(next.dead).toBe(true);
    // onBreak 는 터짐 뒤에 돈다: 연쇄로 먼저 터진 곁의 통이 먼저 적힌다
    expect(rules.events).toEqual(['break:t.r.barrel:9002', 'break:t.r.barrel:9001']);
    expect(world.breakables).toBe(0);
    // 밤손님: 아직 맞지 않았고 전조 원이 떠 있다
    expect(p.hp).toBe(100);
    const tele = world.zones.filter((z) => z.visual === 'telegraph' && z.team === 1);
    expect(tele.length).toBe(2);
    expect(tele[0].delay).toBeCloseTo(0.45);
    expect(tele[0].damage).toBe(20);
    runTicks(world, 30);
    expect(p.hp).toBe(80);
    // 불 장판이 남는다
    expect(world.zones.some((z) => z.visual === 'fire' && z.team === 1 && !z.dead)).toBe(true);
    // 닭이 터져 쓰러지면 부순 밤손님이 잡은 것이다
    const weak = spawnTestEnemy(world, 't.r.quiet', 150, -200, { spawnT: 0 });
    const third = barrelAt(world, 150, -220, 9003);
    playerCtx(player).shoot({ proj: 't.shot', x: 150, y: -300, angle: Math.PI / 2, speed: 600, damage: 50, life: 1, raw: true });
    runTicks(world, 20, undefined, () => third.dead);
    runTicks(world, 1);
    expect(weak.dead).toBe(true);
    const ev = log.kills.find((k) => k.enemyId === weak.id)!;
    expect(ev.source).toEqual({ kind: 'env', id: 't.r.barrel' });
  });
});

describe('서열 1 후계 (SpawnEntry.rank)', () => {
  it('heir 로 적힌 닭이 대장 바로 아래에 서고, 대장이 쓰러지면 대장을 물려받는다', () => {
    const { world, player } = simWorld();
    const f = spawnFlock(
      world,
      [
        { enemy: 't.leader', count: 1 },
        { enemy: 't.minion', count: 4 },
        { enemy: 't.r.heir', count: 2, heir: true },
      ],
      300,
      0,
      false,
    )!;
    expect(f.members.map((m) => m.defId)).toEqual(['t.leader', 't.r.heir', 't.minion', 't.minion', 't.minion', 't.minion', 't.r.heir']);
    expect(f.members.map((m) => m.rank)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    // 대장 곁에 선다
    const lead = f.members[0];
    const heir = f.members[1];
    expect(Math.hypot(heir.x - lead.x, heir.y - lead.y)).toBeLessThan(40);
    runTicks(world, 90);
    playerCtx(player).hit(lead, { damage: 1e6, raw: true });
    runTicks(world, 240, undefined, () => heir.leader);
    expect(heir.leader).toBe(true);
  });

  it('경의 내보내기 목록에서 rank: heir 인 줄을 무리 짜기가 알아본다', () => {
    const { world } = simWorld({ spec: { biomeId: 't.r.heirs' } });
    const members = composeFlock(world, 8);
    expect(members[0]).toEqual({ enemy: 't.leader', count: 1 });
    expect(members[1]).toMatchObject({ enemy: 't.r.heir', heir: true });
  });
});

describe('머리 위 숫자 (headNumber)', () => {
  it('정의에 적은 키의 값이 스냅숏에 실려 손님의 복제본 data 로 간다', () => {
    const spec = testSpec({ seed: 3, biomeId: 't.yard' });
    const host = new World({ seed: 3, isHost: true });
    const guest = new World({ seed: 3, isHost: false });
    for (const [w, mine] of [
      [host, 0],
      [guest, 1],
    ] as Array<[World, number]>) {
      for (let slot = 0; slot < 2; slot++) w.addPlayer({ slot, name: `손님${slot}`, charId: 't.char', local: slot === mine, metaMods: [], perks: [] });
      w.outbox.enabled = true;
      w.beginCombat(spec);
    }
    const e = enemyCtx(host).spawn('t.r.counter', 200, 0, { spawnT: 0 })!;
    const plain = enemyCtx(host).spawn('t.dummy', 300, 0, { spawnT: 0 })!;
    for (const n of host.outbox.enemySpawns) guest.spawnReplicaEnemy(n);
    const snaps: NetEnemyState[] = host.snapshotEnemies();
    const s = snaps.find((x) => x.id === e.id)!;
    expect(s.head).toBe(3);
    expect(snaps.find((x) => x.id === plain.id)!.head).toBeUndefined();
    for (const x of snaps) guest.applyEnemyState(x);
    expect(guest.getEnemy(e.id)!.data.n).toBe(3);
    // 값이 사라지면 복제본에서도 지운다
    delete e.data.n;
    for (const x of host.snapshotEnemies(snaps)) guest.applyEnemyState(x);
    expect(guest.getEnemy(e.id)!.data.n).toBeUndefined();
    // 기절 틈도 함께 간다
    const el = sim(enemyCtx(host).spawn('t.elite', -200, 0, { spawnT: 0 })!);
    for (const n of host.outbox.enemySpawns) guest.spawnReplicaEnemy(n);
    el.lockImmune = 1.5;
    for (const x of host.snapshotEnemies(snaps)) guest.applyEnemyState(x);
    expect(guest.getEnemy(el.id)!.lockImmune).toBe(1.5);
  });
});

describe('재주 칸이 줄 때', () => {
  it('쥐고 있던 재주는 남고, 새 재주만 막힌다', () => {
    const { player } = simWorld();
    const p = simP(player);
    p.stats.setMods('test', [{ stat: 'skillSlots', add: -2 }]);
    expect(giveSkill(player, 't.pulse')).toBe(true);
    expect(giveSkill(player, 't.aura')).toBe(true);
    expect(giveSkill(player, 't.r.ready')).toBe(false);
    p.stats.setMods('test', [{ stat: 'skillSlots', add: -3 }]);
    expect(player.skills.map((s) => s.defId)).toEqual(['t.pulse', 't.aura']);
    expect(giveSkill(player, 't.r.ready')).toBe(false);
    p.stats.setMods('test', []);
    expect(giveSkill(player, 't.r.ready')).toBe(true);
  });
});

describe('부축과 되살아나기', () => {
  it('굶는 밤(healing 0)에도 정해진 50% 로 일어난다', () => {
    const { world } = simWorld({ players: 2 });
    world.mods.healing = 0;
    const [a, b] = world.players;
    hurtPlayer(world, simP(b), 9999, -1, null, b.x, b.y, null, true);
    expect(b.downed).toBe(true);
    a.x = b.x + 30;
    a.y = b.y;
    runTicks(world, 240, undefined, () => !b.downed);
    expect(b.downed).toBe(false);
    expect(b.hp).toBe(b.maxHp * REVIVE_SHARE);
  });

  it('되살아나기(revives)도 healing 을 곱하지 않는다', () => {
    const { world, player } = simWorld();
    world.mods.healing = 0;
    const p = simP(player);
    p.stats.setMods('test', [{ stat: 'revives', add: 1 }]);
    runTicks(world, 1);
    p.iframes = 0;
    const walker = spawnTestEnemy(world, 't.walker', 0, 0, { spawnT: 0 });
    holdStill(walker);
    p.hp = 1;
    runTicks(world, 60, undefined, () => p.hp > 1);
    expect(p.alive).toBe(true);
    expect(p.hp).toBe(p.maxHp * REVIVE_SHARE);
  });
});

describe('돌진과 몸통 박치기', () => {
  it('돌진하는 동안 몸통 박치기는 쉬고, 돌진의 피해가 든다', () => {
    const { world, player } = simWorld();
    simP(player).iframes = 0;
    const e = spawnTestEnemy(world, 't.r.rammer', 200, 0, { spawnT: 0 });
    runTicks(world, 120, undefined, () => player.hp < 100);
    expect(player.hp).toBe(85);
    expect(sim(e).touchCd).toBeGreaterThan(0);
    // 지나가며 두 번 맞히지 않는다
    runTicks(world, 60);
    expect(player.hp).toBe(85);
  });

  it('width 를 주면 판정과 전조 선이 그만큼 넓다', () => {
    const { world, player } = simWorld();
    const p = simP(player);
    p.iframes = 0;
    p.y = p.py = 30;
    const e = spawnTestEnemy(world, 't.r.wide', 200, 0, { spawnT: 0 });
    runTicks(world, 60, undefined, () => sim(e).teleZone !== null);
    const tele = sim(e).teleZone!;
    expect(tele.shape).toMatchObject({ kind: 'line', width: 80 });
    // 선은 겨눈 자리(0, 30)를 지난다. 밤손님을 선에서 35쯤 비켜 세운다 — 몸 지름(24) 폭이면 비껴가고, 80 폭이면 맞는다
    p.y = p.py = 65;
    runTicks(world, 120, undefined, () => player.hp < 100);
    expect(player.hp).toBe(85);
  });

  it('우두머리의 돌진(ctx.charge)도 몸통 박치기를 쉰다', () => {
    const { world, player, boss } = warden(function* (ctx) {
      yield* ctx.charge(Math.atan2(-ctx.boss.y, -ctx.boss.x), { windup: 0.4, speed: 600, dist: 500, damage: 25 });
    });
    simP(player).iframes = 0;
    runTicks(world, 120, undefined, () => player.hp < 100);
    expect(player.hp).toBe(75);
    expect(boss.touchCd).toBeGreaterThan(0);
  });

  it('손님 기기: touchOff 알림을 받은 닭은 잠시 몸통 박치기를 쉬고, r = 0 이면 아무도 맞지 않는다', () => {
    const spec = testSpec({ seed: 3, biomeId: 't.yard' });
    const guest = new World({ seed: 3, isHost: false });
    guest.addPlayer({ slot: 0, name: '방장', charId: 't.char', local: false, metaMods: [], perks: [] });
    guest.addPlayer({ slot: 1, name: '손님', charId: 't.char', local: true, metaMods: [], perks: [] });
    guest.beginCombat(spec);
    const r = sim(
      guest.spawnReplicaEnemy({
        id: 77,
        defId: 't.walker',
        boss: false,
        x: 0,
        y: 0,
        maxHp: 40,
        flockId: -1,
        rank: 0,
        leader: false,
        elite: false,
        affixes: [],
        scale: 1,
        spawnT: 0,
      }),
    );
    const me = guest.players[1];
    guest.applyEnemyStrikes([{ x: 0, y: 0, r: 0, damage: 0, status: null, attackerId: 77, attacker: 't.walker', touchOff: true }]);
    expect(r.touchCd).toBeGreaterThan(0);
    expect(me.hp).toBe(me.maxHp);
  });
});

describe('알 (lay)', () => {
  it('손님 기기는 알의 모습으로 복제본을 세운다', () => {
    const { world } = simWorld();
    world.outbox.enabled = true;
    const egg = layEgg(world, null, 't.chick', 100, 0, 2)!;
    const n = world.outbox.enemySpawns.find((x) => x.id === egg.id)!;
    expect(n.egg).toBe('t.chick');
    const guest = new World({ seed: 3, isHost: false });
    guest.addPlayer({ slot: 0, name: '손님', charId: 't.char', local: true, metaMods: [], perks: [] });
    guest.beginCombat(testSpec({ seed: 3, biomeId: 't.yard' }));
    const r = sim(guest.spawnReplicaEnemy(n));
    expect(r.def.look.body).toBe('egg');
    expect(r.hatchId).toBe('t.chick');
    expect(r.def).toBe(egg.def);
  });

  it('길목을 이기면 깨지 않은 알은 그 자리에서 걷힌다', () => {
    const { world } = simWorld({ idle: false, spec: { objective: 'hunt', kind: 'hunt', eliteId: 't.elite' } });
    const egg = layEgg(world, null, 't.chick', 100, 0, 5)!;
    runTicks(world, 600, undefined, () => world.enemies.some((e) => e.elite && e.spawnT <= 0));
    const elite = world.enemies.find((e) => e.elite)!;
    playerCtx(world.players[0]).hit(elite, { damage: 1e6, raw: true });
    runTicks(world, 2);
    expect(world.combat.cleared).toBe(true);
    expect(egg.dead).toBe(true);
    runTicks(world, 400);
    expect(world.enemies.filter((e) => !e.dead && e.defId === 't.chick').length).toBe(0);
  });
});

describe('제 재사용 줄이기 (refundSelf)', () => {
  it('재주는 제 재사용 대기를, 고유 재주는 고유 재주의 대기를 줄이고, 패는 아무것도 하지 않는다', () => {
    const { player } = simWorld();
    const p = simP(player);
    giveSkill(player, 't.r.ready');
    const inst = player.skills[0];
    inst.cd = 5;
    const skillCtx = p.build.skillCtx[0];
    skillCtx.refundSelf(2);
    expect(inst.cd).toBe(3);
    skillCtx.refundSelf(10);
    expect(inst.cd).toBe(0);
    skillCtx.refundSelf(-3);
    expect(inst.cd).toBe(0);
    p.activeCd = 4;
    p.build.activeCtx.refundSelf(1.5);
    expect(p.activeCd).toBe(2.5);
    // 연장의 손잡이는 아무것도 줄이지 않는다
    playerCtx(player).refundSelf(1);
    expect(p.activeCd).toBe(2.5);
    expect(inst.cd).toBe(0);
  });
});

describe('눈금 (gauge) 과 셈 (count)', () => {
  it('출처마다 따로 띄우고, 값은 0..max 로 자르고, 출처를 내려놓으면 함께 사라진다', () => {
    const { player, log } = simWorld();
    giveCard(player, 't.r.meter');
    expect(player.gauges['card:t.r.meter#stack']).toEqual({ value: 1, max: 3, style: 'pips' });
    const ctx = playerCtx(player);
    ctx.gauge('heat', { value: 9, max: 5, style: 'bar' });
    expect(player.gauges['weapon:t.gun#heat']).toEqual({ value: 5, max: 5, style: 'bar' });
    const held = player.gauges['weapon:t.gun#heat'];
    ctx.gauge('heat', { value: -2, max: 5, style: 'bar' });
    expect(player.gauges['weapon:t.gun#heat']).toBe(held);
    expect(held.value).toBe(0);
    ctx.gauge('heat', null);
    expect(player.gauges['weapon:t.gun#heat']).toBeUndefined();
    removeCard(player, 't.r.meter');
    expect(player.gauges['card:t.r.meter#stack']).toBeUndefined();
    // 연장을 바꾸면 옛 연장의 눈금도 내린다
    ctx.gauge('heat', { value: 1, max: 5 });
    swapWeapon(player, 't.bow');
    expect(Object.keys(player.gauges)).toEqual([]);
    // 셈
    ctx.count('t.r.thing', 2);
    ctx.count('t.r.thing');
    ctx.count('t.r.thing', 0);
    expect(log.counters['t.r.thing']).toBe(3);
  });
});

describe('단계별 모으는 시간 (chargeTimeAt)', () => {
  it('있으면 chargeTime 대신 쓴다', () => {
    const { world, player } = simWorld({ weaponId: 't.r.bow' });
    const p = simP(player);
    runTicks(world, 30);
    // 1단계: 0.6초에 다 찬다 → 9틱이면 0.25
    runTicks(world, 9, { fire: true });
    expect(p.weapon.charge).toBeCloseTo(0.25, 5);
    runTicks(world, 1, { fire: false });
    expect(rules.events.length).toBe(1);
    upgradeWeapon(player);
    runTicks(world, 60);
    // 2단계: 0.3초에 다 찬다 → 9틱이면 0.5
    runTicks(world, 9, { fire: true });
    expect(p.weapon.charge).toBeCloseTo(0.5, 5);
  });
});

describe('스크립트 감시', () => {
  let warn: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => warn.mockRestore());

  it('닭의 script 공격이 던지면 공격을 끊고 이어 간다', () => {
    const { world } = simWorld();
    const e = sim(spawnTestEnemy(world, 't.r.badScript', 200, 0, { spawnT: 0 }));
    expect(() => runTicks(world, 120)).not.toThrow();
    expect(rules.events).toContain('bad.start');
    expect(e.script).toBeNull();
    expect(e.state).not.toBe(2);
    if (isDev()) expect(warn).toHaveBeenCalled();
  });

  it('끝나지 않는 script 공격은 SCRIPT_CAP 초 뒤에 끊는다', () => {
    const { world } = simWorld();
    const e = sim(spawnTestEnemy(world, 't.r.loopScript', 200, 0, { spawnT: 0 }));
    runTicks(world, 60);
    expect(e.script).not.toBeNull();
    runTicks(world, Math.ceil(SCRIPT_CAP / DT) + 10);
    expect(e.script).toBeNull();
  });

  it('우두머리의 enter 가 던지면 무적을 풀고 무늬로 넘어간다', () => {
    const { world, boss } = bossFight('t.r.badEnter');
    expect(() => runTicks(world, 400, undefined, () => rules.events.indexOf('badEnter.pattern') >= 0)).not.toThrow();
    expect(rules.events).toEqual(expect.arrayContaining(['badEnter.start', 'badEnter.pattern']));
    expect(boss.boss!.invuln).toBe(false);
  });

  it('끝나지 않는 enter 는 ENTER_MAX 초 뒤에 끊는다', () => {
    const { world, boss } = bossFight('t.r.stuckEnter');
    runTicks(world, 300);
    expect(boss.boss!.invuln).toBe(true);
    runTicks(world, Math.ceil(ENTER_MAX / DT) + 30, undefined, () => rules.events.indexOf('stuckEnter.pattern') >= 0);
    expect(boss.boss!.invuln).toBe(false);
    expect(rules.events).toContain('stuckEnter.pattern');
  });

  it('개발판 경고는 같은 일에 한 번만 낸다', () => {
    devWarn('t.r.once', '시험 경고');
    devWarn('t.r.once', '시험 경고');
    expect(warn.mock.calls.length).toBe(isDev() ? 1 : 0);
  });
});
