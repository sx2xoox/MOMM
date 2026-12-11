/**
 * 우두머리 다듬기: 쓰러진 뒤에도 남는 자리(outlive), 쓰러질 때 걷히는 곁닭(expire), 계룡 꼬리 채찍의 대신 무늬,
 * 첫닭의 단계 빠르기, 단계마다 다른 생김새(BossPhase.look)와 덧그림 신호(돌진 전조 · 쓰러짐), 알 몸의 땅 닿음,
 * 우두머리의 옅은 맞은 번쩍임, 쓰러진 몸이 눕고 가라앉는 그림.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/content';
import { tailOf } from '@/content/bosses/gyeryong';
import { EGG_LEGS_GAIT, eggGeo } from '@/render/rigs/chicken/odd';
import { BIG_EGG, SIT_SINK_AT, animFrame, downSink, poseOf, spawnStyleOf } from '@/render/rigs/chicken/pose';
import { BOSS_FLASH, COMPANION_FLASH, hitFlash, resolveColours } from '@/render/rigs/chicken/rc';
import { beginBossDeath, bossLookMark, isBossLook, isCompanionLook } from '@/sim/boss';
import type { SimEnemy, SimZone } from '@/sim/internal';
import { Bosses, Enemies } from '@/sim/registry';
import { countFx, makeTestWorld, removeSkill, runTicks, spawnTestEnemy } from '@/sim/testkit';
import type { Anim } from '@/render/look';
import type { BossCtx, BossDef, Enemy, Player } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';

const M_REST = 2;
const M_PATTERN = 3;

interface Run {
  def: BossDef;
  ctx: BossCtx;
  mode: number;
  script: Generator<number, unknown, void> | null;
  scriptWait: number;
  scriptT: number;
  current: number;
  cds: number[];
}

const runOf = (boss: Enemy): Run => (boss as SimEnemy).bossRun as unknown as Run;
const sec = (s: number): number => Math.round(s / DT);
const alive = (world: World, id: string): Enemy[] => world.enemies.filter((e) => !e.dead && e.defId === id);
const ownZones = (world: World, boss: Enemy): SimZone[] => world.zones.filter((z) => !z.dead && z.team === 1 && z.ownerId === boss.id) as SimZone[];

function bossWorld(bossId: string, act: number, seed = 7): { world: World; player: Player; boss: Enemy } {
  const { world, player } = makeTestWorld({ seed, players: 1, spec: { objective: 'boss', kind: 'boss', bossId, act } });
  for (const p of world.players) {
    for (const s of [...p.skills]) removeSkill(p, s.defId);
    p.iframes = 1e9;
  }
  const boss = world.getEnemy(world.combat.bossId)!;
  expect(boss.defId).toBe(bossId);
  runTicks(world, sec(10), {}, () => !boss.boss!.invuln && runOf(boss).mode === M_REST);
  expect(runOf(boss).mode).toBe(M_REST);
  return { world, player, boss };
}

function force(boss: Enemy, id: string): void {
  const r = runOf(boss);
  const ph = r.def.phases[boss.boss!.phase]!;
  const k = ph.patterns.findIndex((p) => p.id === id);
  expect(k, `무늬 ${id}`).toBeGreaterThanOrEqual(0);
  boss.data.kit_first = boss.boss!.phase;
  r.cds.fill(999);
  r.current = k;
  r.script = ph.patterns[k]!.run(r.ctx);
  r.scriptWait = 0;
  r.scriptT = 0;
  r.mode = M_PATTERN;
}

function toPhase(world: World, boss: Enemy, phase: number, each?: () => void): void {
  const until = runOf(boss).def.phases[phase - 1]!.until;
  const b = boss as SimEnemy;
  b.boss!.invuln = false;
  b.hp = boss.maxHp * until - 5;
  runTicks(world, sec(12), {}, () => {
    each?.();
    return boss.boss!.phase === phase && runOf(boss).mode === M_REST;
  });
  expect(boss.boss!.phase).toBe(phase);
}

function pin(player: Player, x: number, y: number): void {
  player.x = x;
  player.y = y;
  player.vx = 0;
  player.vy = 0;
}

function hold(world: World, player: Player, x: number, y: number, n: number, until?: () => boolean): number {
  return runTicks(world, n, {}, () => {
    pin(player, x, y);
    return until?.() ?? false;
  });
}

const die = (world: World, boss: Enemy): void => beginBossDeath(world, boss as SimEnemy, 0, { kind: 'weapon', id: 'test' });

describe('쓰러진 뒤에도 남는 자리(ZoneSpec.outlive)', () => {
  it('힘이 선 자리는 힘만 멎고 제 수명대로 걷힌다. 전조 중인 자리와 보통 자리는 바로 걷힌다', () => {
    const { world, boss } = bossWorld('mujeongran', 3);
    const ctx = runOf(boss).ctx;
    const armed = ctx.zone(boss, { x: 300, y: 0, shape: { kind: 'circle', r: 60 }, visual: 'wind', delay: 0.45, duration: 3, damage: 9, slow: 0.4, outlive: true });
    const plain = ctx.zone(boss, { x: -300, y: 0, shape: { kind: 'circle', r: 60 }, visual: 'wind', delay: 0.45, duration: 3, damage: 9 });
    runTicks(world, sec(0.6));
    const telling = ctx.zone(boss, { x: 0, y: 300, shape: { kind: 'circle', r: 60 }, visual: 'wind', delay: 2, duration: 3, damage: 9, outlive: true });
    die(world, boss);
    runTicks(world, 1);
    const a = armed as SimZone;
    expect(a.dead).toBe(false);
    expect(a.damage).toBe(0);
    expect(a.slow ?? 0).toBe(0);
    expect(plain.dead).toBe(true);
    expect(telling.dead).toBe(true);
    runTicks(world, sec(3), {}, () => a.dead);
    expect(a.dead).toBe(true);
  });

  it('흰닭의 바람 띠는 쓰러져도 남았다가 제 수명 안에 걷힌다', () => {
    const { world, boss } = bossWorld('huindak', 4);
    force(boss, 'gitbora');
    runTicks(world, sec(1.7));
    const bands = ownZones(world, boss).filter((z) => z.visual === 'wind' && z.age >= z.delay);
    expect(bands.length).toBeGreaterThan(0);
    const life = Math.max(...bands.map((z) => z.duration + z.delay - z.age));
    die(world, boss);
    runTicks(world, 1);
    for (const z of bands) {
      expect(z.dead).toBe(false);
      expect(z.damage).toBe(0);
    }
    runTicks(world, sec(life + 0.2));
    for (const z of bands) expect(z.dead).toBe(true);
  });
});

describe('쓰러질 때 걷히는 곁닭(ctx.expire)', () => {
  it('무정란: 곁알이 0.3초 간격으로 걷힌다. 처치 연출은 없다', () => {
    const { world, boss } = bossWorld('mujeongran', 3);
    const n = alive(world, 'gyeotal').length;
    expect(n).toBeGreaterThan(2);
    const kills = countFx(world, 'kill');
    die(world, boss);
    runTicks(world, sec(0.35));
    const after1 = alive(world, 'gyeotal').length;
    expect(after1).toBeLessThan(n);
    expect(after1).toBeGreaterThan(0);
    runTicks(world, sec(0.3 * n));
    expect(alive(world, 'gyeotal').length).toBe(0);
    expect(countFx(world, 'kill')).toBe(kills);
    expect(runOf(boss).mode).toBe(4);
  });

  it('달걀귀신: 쪼개진 뒤 헛것이 가까운 것부터 꺼진다', () => {
    const { world, boss } = bossWorld('dalgyalgwisin', 3);
    const near = spawnTestEnemy(world, 'heotgeot', boss.x + 120, boss.y);
    const far = spawnTestEnemy(world, 'heotgeot', boss.x + 420, boss.y);
    const kills = countFx(world, 'kill');
    die(world, boss);
    runTicks(world, sec(1.3));
    expect(near.dead).toBe(false);
    runTicks(world, sec(1.6), {}, () => near.dead);
    expect(near.dead).toBe(true);
    expect(far.dead).toBe(false);
    runTicks(world, sec(0.5), {}, () => far.dead);
    expect(far.dead).toBe(true);
    expect(countFx(world, 'kill')).toBe(kills);
  });
});

describe('계룡 꼬리 채찍', () => {
  it('꼬리가 멀면 차례를 돌며 흘리지 않고 다른 무늬를 친다', () => {
    const { world, player, boss } = bossWorld('gyeryong', 5);
    const tail = tailOf(world)!;
    expect(tail).not.toBeNull();
    const hw = world.arena.w / 2 - 80;
    const hh = world.arena.h / 2 - 80;
    const spot = { x: tail.x > 0 ? -hw : hw, y: tail.y > 0 ? -hh : hh };
    pin(player, spot.x, spot.y);
    expect(Math.hypot(tail.x - spot.x, tail.y - spot.y)).toBeGreaterThan(800);
    const before = new Set(world.zones.map((z) => z.id));
    const shotsBefore = new Set(world.projectiles.map((p) => p.id));
    force(boss, 'kkorichaejjik');
    let acted = false;
    hold(world, player, spot.x, spot.y, sec(3), () => {
      acted =
        world.zones.some((z) => !z.dead && z.team === 1 && z.ownerId === boss.id && !before.has(z.id)) ||
        world.projectiles.some((p) => !p.dead && p.team === 1 && !shotsBefore.has(p.id));
      return acted;
    });
    expect(acted).toBe(true);
  });
});

describe('첫닭의 단계 빠르기', () => {
  /** 가지 옮기기를 돌려 뛰어내릴 자리의 전조 시간(= 체공)을 잰다 */
  function hopAirtime(world: World, boss: Enemy): number {
    const before = new Set(world.zones.map((z) => z.id));
    force(boss, 'gajiomgigi');
    let delay = -1;
    runTicks(world, sec(1), {}, () => {
      const z = world.zones.find((q) => !q.dead && q.ownerId === boss.id && q.visual === 'telegraph' && q.shape.kind === 'circle' && !before.has(q.id));
      if (z) delay = (z as SimZone).delay;
      return delay > 0;
    });
    return delay;
  }

  it('단계가 오를수록 홰 사이를 빨리 뛴다(걷지 않으니 speedMul 대신 박자가 빨라진다)', () => {
    const { world, boss } = bossWorld('cheotdak', 5);
    const early = hopAirtime(world, boss);
    expect(early).toBeCloseTo(0.8, 5);
    runTicks(world, sec(6), {}, () => runOf(boss).mode === M_REST);
    toPhase(world, boss, 1);
    toPhase(world, boss, 2);
    toPhase(world, boss, 3);
    runTicks(world, sec(20), {}, () => runOf(boss).mode === M_REST);
    const late = hopAirtime(world, boss);
    const def = Bosses.get('cheotdak')!;
    expect(late).toBeCloseTo(0.8 / def.phases[3]!.speedMul!, 5);
    expect(late).toBeLessThan(early);
  });
});

describe('단계마다의 생김새와 덧그림 신호', () => {
  it('첫닭 단계 3 은 볏이 작다. 그 단계의 spawn 동안에는 앞 단계 모습이다', () => {
    const { world, boss } = bossWorld('cheotdak', 5);
    const base = Bosses.get('cheotdak')!.look;
    expect(base.comb).not.toBe('rose');
    expect(boss.def.look.comb).toBe(base.comb);
    toPhase(world, boss, 1);
    toPhase(world, boss, 2);
    expect(boss.def.look.comb).toBe(base.comb);
    const spawnCombs = new Set<string | undefined>();
    toPhase(world, boss, 3, () => {
      if (boss.boss!.phase === 3 && boss.anim === 'spawn') spawnCombs.add(boss.def.look.comb);
    });
    expect(spawnCombs.size).toBeGreaterThan(0);
    expect([...spawnCombs]).toEqual([base.comb]);
    runTicks(world, 1);
    expect(boss.def.look.comb).toBe('rose');
    expect(boss.def.look.palette).toEqual(base.palette);
  });

  it('흰닭은 털갈이 뒤 작아진다', () => {
    const { world, boss } = bossWorld('huindak', 4);
    const base = Bosses.get('huindak')!;
    const k = base.phases.findIndex((p) => p.look?.size !== undefined);
    expect(k).toBeGreaterThan(0);
    expect(base.phases[k]!.look!.size!).toBeLessThan(base.look.size);
    for (let p = 1; p <= k; p++) toPhase(world, boss, p);
    runTicks(world, sec(4), {}, () => boss.anim !== 'spawn');
    expect(boss.def.look.size).toBe(base.phases[k]!.look!.size);
  });

  it('새벽잡이: 땅 긁기 돌진의 전조에만 charge 신호가 서고, 날개치기 전조에는 서지 않는다', () => {
    const { world, player, boss } = bossWorld('saebyeokjabi', 1);
    const seen = (id: string, dx: number): { windup: number; charge: number } => {
      runTicks(world, sec(6), {}, () => runOf(boss).mode === M_REST);
      pin(player, boss.x + dx, boss.y);
      force(boss, id);
      let windup = 0;
      let charge = 0;
      hold(world, player, boss.x + dx, boss.y, sec(2.5), () => {
        if (boss.anim === 'windup') windup++;
        if (bossLookMark(boss.def.look) === 'charge') {
          charge++;
          expect(boss.anim as Anim).toBe('windup');
        }
        return false;
      });
      return { windup, charge };
    };
    const rush = seen('ttanggeulgi', 520);
    expect(rush.windup).toBeGreaterThan(0);
    expect(rush.charge).toBeGreaterThan(0);
    const wing = seen('nalgaechigi', 140);
    expect(wing.windup).toBeGreaterThan(0);
    expect(wing.charge).toBe(0);
  });

  it('쓰러지면 down 신호가 선다(덧그림이 쓰러진 모습을 고른다)', () => {
    const { world, boss } = bossWorld('saebyeokjabi', 1);
    expect(bossLookMark(boss.def.look)).toBeNull();
    die(world, boss);
    runTicks(world, 1);
    expect(bossLookMark(boss.def.look)).toBe('down');
  });
});

describe('맞은 번쩍임과 쓰러지는 그림', () => {
  it('우두머리는 맞아도 옅게만 번쩍이고, 전조 · 울음 동안은 번쩍이지 않는다(공격의 예고를 덮지 않는다)', () => {
    const { boss } = bossWorld('saebyeokjabi', 1);
    const look = boss.def.look;
    expect(isBossLook(look)).toBe(true);
    expect(hitFlash(look, 'idle', 1)).toBeCloseTo(BOSS_FLASH, 9);
    expect(hitFlash(look, 'walk', 0.5)).toBeCloseTo(0.5 * BOSS_FLASH, 9);
    expect(hitFlash(look, 'windup', 1)).toBe(0);
    expect(hitFlash(look, 'crow', 1)).toBe(0);
    const plain = { ...look };
    expect(isBossLook(plain)).toBe(false);
    expect(hitFlash(plain, 'windup', 1)).toBe(1);
  });

  it('쓰러진 몸은 누워 있고(stun), 가라앉는 동안(burrow) 그림 장이 앞으로만 가며 땅에 잠긴다', () => {
    const { world, boss } = bossWorld('saebyeokjabi', 1);
    const stand = poseOf(boss.def.look, 'stun', 0.6);
    die(world, boss);
    runTicks(world, 1);
    const look = boss.def.look;
    expect(bossLookMark(look)).toBe('down');
    const lying = poseOf(look, 'stun', 0.6);
    expect(lying.sink).toBeGreaterThan(stand.sink);
    expect(Math.abs(lying.rot) + Math.abs(lying.pitch)).toBeGreaterThan(Math.abs(stand.rot) + Math.abs(stand.pitch));
    let frame = -1;
    let sink = -1;
    for (let t = 0; t <= 1.2; t += 0.05) {
      const f = animFrame(look, 'burrow', t);
      expect(f, `t=${t}`).toBeGreaterThanOrEqual(frame);
      frame = f;
      const p = poseOf(look, 'burrow', t);
      expect(p.sink, `t=${t}`).toBeGreaterThanOrEqual(sink - 1e-9);
      sink = p.sink;
    }
    expect(sink).toBeGreaterThan(0.8);
  });

  const SINKERS: Array<[string, number]> = [
    ['saebyeokjabi', 1],
    ['alhalmeom', 1],
    ['banban', 2],
    ['gamasot', 2],
    ['huindak', 4],
    ['ogol', 4],
    ['gyeryong', 5],
    ['gajjabonghwang', 5],
    ['cheotdak', 5],
  ];
  for (const [id, act] of SINKERS) {
    it(`${id}: 쓰러진 몸은 걷히기 전에 땅에 가라앉는다(툭 사라지지 않는다)`, () => {
      const { world, boss } = bossWorld(id, act);
      die(world, boss);
      let last = boss.anim;
      let sinking = 0;
      runTicks(world, sec(14), {}, () => {
        if (!boss.dead) {
          last = boss.anim;
          sinking = last === 'burrow' ? sinking + DT : 0;
        }
        return boss.dead;
      });
      expect(boss.dead).toBe(true);
      expect(last).toBe('burrow');
      expect(sinking).toBeGreaterThanOrEqual(0.5);
    });
  }

  it('반반의 짝은 반반과 같은 틱에 나란히 땅에 잠기고, 걷힐 때 처치 연출이 없다(툭 사라지지 않는다)', () => {
    const { world, boss } = bossWorld('banban', 2);
    const mates = (): Enemy[] => [...alive(world, 'twiginjjok'), ...alive(world, 'beoseunjjok')];
    expect(mates().length).toBeGreaterThan(0);
    die(world, boss);
    runTicks(world, sec(6), {}, () => boss.anim === 'burrow');
    expect(boss.anim).toBe('burrow');
    runTicks(world, 1);
    const m = mates();
    expect(m.length).toBeGreaterThan(0);
    for (const e of m) {
      expect(e.anim).toBe('burrow');
      expect(bossLookMark(e.def.look)).toBe('down');
    }
    const kills = countFx(world, 'kill');
    runTicks(world, sec(3), {}, () => boss.dead);
    expect(boss.dead).toBe(true);
    expect(mates().length).toBe(0);
    expect(countFx(world, 'kill')).toBe(kills);
  });

  it('어미는 해알 위에 품고 앉은 그대로 땅에 잠긴다(눕지 않고, 툭 사라지지 않는다)', () => {
    const { world, boss } = bossWorld('eomi', 5);
    die(world, boss);
    let sat = -1;
    let t = 0;
    let down = boss.def.look;
    runTicks(world, sec(6), {}, () => {
      t += DT;
      if (!boss.dead && boss.anim === 'spawn' && sat < 0) {
        sat = t;
        down = boss.def.look;
      }
      return boss.dead;
    });
    expect(boss.dead).toBe(true);
    expect(sat).toBeGreaterThan(0);
    expect(t).toBeLessThan(4.0);
    // 품고 앉은 자세는 SIT_SINK_AT 까지 그대로, 그 뒤 앉은 채(눕지 않고) 잠긴다
    expect(bossLookMark(down)).toBe('down');
    const sit = poseOf(down, 'spawn', 0.8);
    const sunk = poseOf(down, 'spawn', SIT_SINK_AT + 1.0);
    expect(sunk.sink).toBeGreaterThan(0.8);
    expect(sit.sink).toBeLessThan(0.15);
    expect(sunk.pitch).toBeCloseTo(sit.pitch, 6);
    expect(sunk.puff).toBeCloseTo(sit.puff, 6);
    let frame = -1;
    for (let u = 0; u <= 2.5; u += 0.05) {
      const f = animFrame(down, 'spawn', u);
      expect(f, `t=${u}`).toBeGreaterThanOrEqual(frame);
      expect(f).toBeLessThan(5);
      frame = f;
    }
    expect(downSink(down, 'spawn', 0.8)).toBe(0);
    expect(downSink(down, 'spawn', SIT_SINK_AT + 1.0)).toBe(1);
  });

  it('오골은 쓰러질 때 먼저 꽂은 칼에 기대어 숙이고(hurt), 앉아 있던 문하생이 일어나 고개를 숙인다', () => {
    const { world, boss } = bossWorld('ogol', 4);
    // 문하생은 단계 2 에 든다: 셋을 앉혀 둔다
    for (let k = 0; k < 3; k++) spawnTestEnemy(world, 'munhasaeng', -200 + k * 120, 300);
    runTicks(world, 2);
    expect(alive(world, 'munhasaeng').length).toBe(3);
    die(world, boss);
    runTicks(world, sec(0.2));
    expect(boss.anim).toBe('hurt');
    const lean = poseOf(boss.def.look, 'hurt', 0.6);
    expect(lean.pitch).toBeGreaterThan(0.2);
    expect(lean.headRot).toBeGreaterThan(0.4);
    runTicks(world, sec(0.4));
    for (const m of alive(world, 'munhasaeng')) {
      expect(m.anim).toBe('hurt');
      expect(bossLookMark(m.def.look)).toBe('down');
    }
    runTicks(world, sec(0.8));
    expect(boss.anim).toBe('stun');
  });

  it('쓰러지기 시작하면 싸우던 중의 한마디가 걷힌다', () => {
    const { world, boss } = bossWorld('saebyeokjabi', 1);
    (boss as SimEnemy).boss!.bark = { ko: '울타리가 왜 거기 있나.' };
    (boss as SimEnemy).boss!.barkT = 3;
    die(world, boss);
    expect(boss.boss!.bark).toBeNull();
  });

  it('곁닭(짝 · 마디 · 곁알 · 뚜껑잡이)은 맞아도 흰 오림이 되지 않는다: 옅게 번쩍이고 먹선은 그대로', () => {
    for (const id of ['twiginjjok', 'beoseunjjok', 'ttari', 'gyeotal', 'ttukkeongjabi', 'munhasaeng']) {
      const look = Enemies.get(id).look;
      expect(isCompanionLook(look), id).toBe(true);
      expect(hitFlash(look, 'idle', 1), id).toBeCloseTo(COMPANION_FLASH, 9);
      expect(hitFlash(look, 'windup', 1), id).toBe(0);
      expect(resolveColours(look, hitFlash(look, 'idle', 1)).outline, id).toBe(resolveColours(look, 0).outline);
    }
    // 보통 닭은 그대로 흰 실루엣(먹선까지 희다)
    const plain = Enemies.get('ogolgye').look;
    expect(isCompanionLook(plain)).toBe(false);
    expect(hitFlash(plain, 'idle', 1)).toBe(1);
    expect(resolveColours(plain, 1).outline).not.toBe(resolveColours(plain, 0).outline);
  });
});

describe('알 몸', () => {
  const ANIMS: Anim[] = ['idle', 'walk', 'windup', 'attack', 'hurt', 'stun', 'crow'];
  const look = { ...Bosses.get('mujeongran')!.look };

  it('다리 없는 알은 밑동이 땅에 붙는다(뜨면 위로만)', () => {
    const EGG_H = 0.84;
    const bottom = (0.84 / 2) * (1 - 0.66 * 0.08);
    for (const anim of ANIMS) {
      for (let i = 0; i < 12; i++) {
        const g = eggGeo(poseOf(look, anim, i * 0.11, 0.5), 0.5);
        expect(g.legs).toBe(false);
        const foot = g.cy + (g.h / EGG_H) * bottom;
        expect(foot, `${anim} ${i}`).toBeLessThanOrEqual(1e-9);
        expect(foot, `${anim} ${i}`).toBeGreaterThan(-0.2);
      }
    }
    const rest = eggGeo(poseOf(look, 'idle', 0), 0.5);
    expect(rest.cy + (rest.h / EGG_H) * bottom).toBeCloseTo(0, 2);
  });

  it('다리는 총총 걷는 알(gait ≥ 0.75)에만 난다', () => {
    const p = poseOf(look, 'walk', 0.2);
    expect(eggGeo(p, EGG_LEGS_GAIT).legs).toBe(true);
    expect(eggGeo(p, EGG_LEGS_GAIT - 0.01).legs).toBe(false);
  });

  it('우두머리만 한 알은 spawn 때 떨어지지 않고 제자리에서 떤다', () => {
    expect(spawnStyleOf({ body: 'egg', size: BIG_EGG })).toBe('still');
    expect(spawnStyleOf({ body: 'egg', size: BIG_EGG - 1 })).toBe('drop');
    expect(spawnStyleOf(look)).toBe('still');
  });
});

describe('경고 없이', () => {
  let warn: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    warn = vi.spyOn(console, 'warn');
  });
  afterEach(() => {
    warn.mockRestore();
  });
  it('계룡 똬리는 땅에 붙어 있다(날지 않는다)', () => {
    const { world } = bossWorld('gyeryong', 5);
    const segs = alive(world, 'ttari');
    expect(segs.length).toBeGreaterThan(0);
    for (const s of segs) expect(s.def.flying).not.toBe(true);
    expect(warn).not.toHaveBeenCalled();
  });
});
