/**
 * 묶음 B2 — 이경 우두머리 둘 (docs/plan/bosses.md 4 · 5장): 반반 · 가마솥, 곁닭 튀긴 쪽 · 벗은 쪽 · 뚜껑잡이,
 * 탄 eb.lid · eb.broth · eb.garlic · eb.clove.
 * 무늬를 하나씩 끼워 돌려(force) 전조가 먼저 서는지, 설계서가 적은 틈 · 단계 신호 · 곁닭과의 주고받기가 실제로 나오는지 본다.
 * 마지막에 두 싸움을 처음부터 끝까지 돌려 본다.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/content';
import { allProblems, checkContent, registeredContent } from '@/content/_lib/gate';
import type { ContentSet } from '@/content/_lib/gate';
import { BB, ORDER_GUARD, ORDER_HUNT, ORDER_TEND } from '@/content/enemies/twiginjjok';
import { LID, LID_DUCK, LID_FLUNG, LID_FRONT } from '@/content/enemies/ttukkeongjabi';
import { P } from '@/render/palette';
import { Bosses, Enemies } from '@/sim/registry';
import type { SimEnemy, SimZone } from '@/sim/internal';
import { countFx, enemyCtx, makeTestWorld, playerCtx, removeSkill, runTicks, spawnTestEnemy } from '@/sim/testkit';
import type { BossCtx, BossDef, Enemy, Player, Projectile } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';
import { BOSS_LOOKS } from '../../tools/gallery/sections/boss-art-a';
import { gateEnv } from './_gate';

const BOSS_IDS = ['banban', 'gamasot'];
const ENEMY_IDS = ['twiginjjok', 'beoseunjjok', 'ttukkeongjabi'];
const PROJ_IDS = ['eb.lid', 'eb.broth', 'eb.garlic', 'eb.clove'];
const SOURCES = import.meta.glob(
  [
    '/src/content/bosses/banban.ts',
    '/src/content/bosses/gamasot.ts',
    '/src/content/enemies/twiginjjok.ts',
    '/src/content/enemies/beoseunjjok.ts',
    '/src/content/enemies/ttukkeongjabi.ts',
    '/src/content/projectiles/eb-lid.ts',
    '/src/content/projectiles/eb-broth.ts',
    '/src/content/projectiles/eb-garlic.ts',
    '/src/content/projectiles/eb-clove.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

// ── 시험 손잡이 ─────────────────────────────────────────────────────────────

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
const one = (world: World, id: string): Enemy => {
  const e = alive(world, id)[0];
  expect(e, id).toBeDefined();
  return e!;
};
const shots = (world: World, id: string): Projectile[] => world.projectiles.filter((p) => !p.dead && p.defId === id);
const zonesOf = (world: World, visual: string, kind?: string): SimZone[] =>
  world.zones.filter((z) => !z.dead && z.team === 1 && z.visual === visual && (kind === undefined || z.shape.kind === kind)) as SimZone[];
const barkOf = (boss: Enemy): string | null => boss.boss!.bark?.ko ?? null;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** 우두머리 싸움 한 판. 밤손님은 맞지 않고(iframes) 재주도 없다. 등장 연출이 끝나 쉬는 때까지 돌린다 */
function bossWorld(bossId: string, seed = 7): { world: World; player: Player; boss: Enemy } {
  const { world, player } = makeTestWorld({ seed, spec: { objective: 'boss', kind: 'boss', bossId, act: 2 } });
  for (const s of [...player.skills]) removeSkill(player, s.defId);
  player.iframes = 1e9;
  const boss = world.getEnemy(world.combat.bossId)!;
  expect(boss.defId).toBe(bossId);
  runTicks(world, sec(8), {}, () => !boss.boss!.invuln && runOf(boss).mode === M_REST);
  expect(boss.boss!.invuln).toBe(false);
  return { world, player, boss };
}

/** 그 단계의 무늬 하나를 지금 돌린다(감싼 것 그대로). 다른 무늬는 재사용을 걸어 둔다 */
function force(boss: Enemy, id: string): void {
  const r = runOf(boss);
  const ph = r.def.phases[boss.boss!.phase]!;
  const k = ph.patterns.findIndex((p) => p.id === id);
  expect(k, `무늬 ${id}`).toBeGreaterThanOrEqual(0);
  r.cds.fill(999);
  r.current = k;
  r.script = ph.patterns[k]!.run(r.ctx);
  r.scriptWait = 0;
  r.scriptT = 0;
  r.mode = M_PATTERN;
}

/** 우두머리를 그 자리에 세워 둔다(무늬를 고르지 않는다) */
function park(boss: Enemy): void {
  const r = runOf(boss);
  r.current = -1;
  r.script = (function* () {
    for (;;) yield 0;
  })();
  r.scriptWait = 0;
  r.scriptT = -1e9;
  r.mode = M_PATTERN;
}

/** 단계 경계 바로 아래까지 깎고, 들어서는 연출(enter)이 끝날 때까지 돌린다. 지나간 몸짓을 돌려준다 */
function toPhase(world: World, player: Player, boss: Enemy, phase: number, each?: () => void): string[] {
  const until = runOf(boss).def.phases[phase - 1]!.until;
  playerCtx(player).hit(boss, { damage: boss.hp - boss.maxHp * until + 5, raw: true });
  const anims: string[] = [];
  runTicks(world, sec(6), {}, () => {
    if (anims[anims.length - 1] !== boss.anim) anims.push(boss.anim);
    each?.();
    return boss.boss!.phase === phase && runOf(boss).mode === M_REST;
  });
  expect(boss.boss!.phase).toBe(phase);
  expect(runOf(boss).mode).toBe(M_REST);
  return anims;
}

/** 닭 하나를 엔진 길로 쓰러뜨린다(onDeath 가 돈다) */
function smash(player: Player, e: Enemy): void {
  playerCtx(player).hit(e, { damage: e.hp * 10 + 1000, raw: true });
}

/** 밤손님을 한 자리에 붙들어 둔다 */
function pin(player: Player, x: number, y: number): void {
  player.x = x;
  player.y = y;
  player.vx = 0;
  player.vy = 0;
}

// ── 문지기 ─────────────────────────────────────────────────────────────────

describe('B2 이경 우두머리: 문지기', () => {
  it('아홉이 다 등록되고 검사를 지난다', () => {
    const all = registeredContent();
    const bosses = all.bosses.filter((d) => BOSS_IDS.includes(d.id));
    const enemies = all.enemies.filter((d) => ENEMY_IDS.includes(d.id));
    const projectiles = all.projectiles.filter((d) => PROJ_IDS.includes(d.id));
    expect(bosses.map((d) => d.id).sort()).toEqual([...BOSS_IDS].sort());
    expect(enemies.map((d) => d.id).sort()).toEqual([...ENEMY_IDS].sort());
    expect(projectiles.map((d) => d.id).sort()).toEqual([...PROJ_IDS].sort());
    const report = checkContent({ bosses, enemies, projectiles } as Partial<ContentSet>, gateEnv({ sources: SOURCES }));
    const problems = allProblems(report);
    expect(problems, problems.join('\n')).toEqual([]);
  });

  it('모습은 갤러리의 BOSS_LOOKS 그대로이고, 덧그림 · 띠 · 단계 경계가 설계서대로다', () => {
    for (const id of BOSS_IDS) {
      const def = Bosses.get(id);
      expect(def.look).toEqual(BOSS_LOOKS[id as keyof typeof BOSS_LOOKS]);
      expect(def.overlay).toBe(id);
      expect(def.act).toBe(2);
    }
    expect(Bosses.get('banban').bar).toEqual({ paper: P.batter, ink: P.glaze, seal: '반', edge: 'ink' });
    expect(Bosses.get('gamasot').bar).toEqual({ paper: P.ash, ink: P.persimmon, seal: '솥', edge: 'ember' });
    expect(Bosses.get('banban').phases.map((p) => p.until)).toEqual([0.6, 0.25, 0]);
    expect(Bosses.get('gamasot').phases.map((p) => p.until)).toEqual([0.5, 0]);
    expect(Bosses.get('banban')).toMatchObject({ hp: 2900, speed: 120, radius: 38, touch: 10, resist: { fire: 0.7, frost: 1.2 }, theme: 0 });
    expect(Bosses.get('gamasot')).toMatchObject({ hp: 3000, speed: 58, radius: 62, touch: 14, resist: { fire: 0.5, frost: 1.3 }, theme: 1 });
  });

  it('곁닭은 낟알이 없고 대장이 되지 않는다', () => {
    for (const id of ENEMY_IDS) {
      const def = Enemies.get(id);
      expect(def.xp).toBe(0);
      expect(def.noLeader).toBe(true);
    }
    expect(Enemies.get('twiginjjok')).toMatchObject({ hp: 176, speed: 100, radius: 40, mass: 60, touch: 12, tier: 'heavy' });
    expect(Enemies.get('beoseunjjok')).toMatchObject({ hp: 1, speed: 0, radius: 40, touch: 0 });
    expect(Enemies.get('ttukkeongjabi')).toMatchObject({ hp: 120, speed: 260, radius: 44, mass: 40, touch: 6, resist: { phys: 0.8 } });
  });
});

// ── 탄 ─────────────────────────────────────────────────────────────────────

describe('이경의 탄', () => {
  /** 탄 하나를 닭 쪽에서 쏜다. 쏜 닭(움직이지 않는 벗은 쪽)을 돌려준다 */
  function fire(world: World, proj: string, spec: { tx?: number; ty?: number; angle?: number; speed?: number; damage: number; life?: number }): Enemy {
    const e = spawnTestEnemy(world, 'beoseunjjok', -500, -300);
    enemyCtx(world).shoot(e, { proj, x: e.x, y: e.y, angle: spec.angle ?? Math.atan2((spec.ty ?? 0) - e.y, (spec.tx ?? 0) - e.x), speed: spec.speed ?? 300, damage: spec.damage, life: spec.life, tx: spec.tx, ty: spec.ty });
    return e;
  }

  it('eb.broth: 1.0초를 날아 떨어져야 맞고, 그 자리가 4초 끓는다(감빛 불, 반지름 56)', () => {
    const { world, player } = makeTestWorld({ seed: 3 });
    player.iframes = 0;
    pin(player, 0, 0);
    const hp0 = player.hp;
    fire(world, 'eb.broth', { tx: 0, ty: 0, damage: 9 });
    runTicks(world, sec(0.9), {}, () => {
      pin(player, 0, 0);
      return false;
    });
    expect(player.hp).toBe(hp0);
    runTicks(world, sec(0.2));
    expect(player.hp).toBeLessThan(hp0);
    const pools = zonesOf(world, 'fire', 'circle').filter((z) => z.color === P.persimmon);
    expect(pools.length).toBe(1);
    expect(pools[0]!.shape).toEqual({ kind: 'circle', r: 56 });
    expect(pools[0]!.duration).toBeCloseTo(4, 5);
    expect(pools[0]!.delay).toBeCloseTo(0.45, 5);
    expect(pools[0]!.damage).toBeGreaterThan(0);
  });

  it('eb.lid: 돌며 0.9초 날아 떨어지고 둘레 70 을 친다. 흙먼지와 흔들림', () => {
    const { world, player } = makeTestWorld({ seed: 3 });
    player.iframes = 0;
    pin(player, 60, 0);
    const hp0 = player.hp;
    const shake0 = countFx(world, 'shake');
    fire(world, 'eb.lid', { tx: 0, ty: 0, damage: 14 });
    expect(shots(world, 'eb.lid')[0]!.def.look.spin).toBe(9);
    runTicks(world, sec(0.8), {}, () => {
      pin(player, 60, 0);
      return false;
    });
    expect(player.hp).toBe(hp0);
    runTicks(world, sec(0.2), {}, () => {
      pin(player, 60, 0);
      return false;
    });
    expect(player.hp).toBeLessThan(hp0);
    expect(countFx(world, 'shake')).toBeGreaterThan(shake0);
  });

  it('eb.garlic: 300 으로 나가 1.1초쯤에 멈추고(165 남짓), 1.5초에 여섯 쪽으로 갈라져 230 으로 튄다', () => {
    const { world, player } = makeTestWorld({ seed: 3 });
    pin(player, 500, 400);
    fire(world, 'eb.garlic', { angle: 0, speed: 300, damage: 9, life: 1.5 });
    const g = shots(world, 'eb.garlic')[0]!;
    const x0 = g.x;
    runTicks(world, sec(1.2));
    expect(g.speed).toBe(0);
    expect(g.x - x0).toBeGreaterThan(150);
    expect(g.x - x0).toBeLessThan(180);
    expect(shots(world, 'eb.clove').length).toBe(0);
    runTicks(world, sec(0.35));
    const cloves = shots(world, 'eb.clove');
    expect(cloves.length).toBe(6);
    for (const c of cloves) {
      expect(c.speed).toBeCloseTo(230, 3);
      expect(c.life).toBeLessThanOrEqual(1.6);
    }
    const angles = cloves.map((c) => wrap(c.angle)).sort((a, b) => a - b);
    for (let i = 1; i < angles.length; i++) expect(angles[i]! - angles[i - 1]!).toBeCloseTo(Math.PI / 3, 3);
  });

  it('eb.garlic: 쏜 닭이 그사이 쓰러졌으면 갈라지지 않는다', () => {
    const { world, player } = makeTestWorld({ seed: 3 });
    pin(player, 500, 400);
    const e = fire(world, 'eb.garlic', { angle: 0, speed: 300, damage: 9, life: 1.5 });
    (e as SimEnemy).dead = true;
    runTicks(world, sec(1.7));
    expect(shots(world, 'eb.clove').length).toBe(0);
  });

  it('eb.clove: 곧게 같은 빠르기로 난다', () => {
    const { world, player } = makeTestWorld({ seed: 3 });
    pin(player, 500, 400);
    fire(world, 'eb.clove', { angle: 0, speed: 230, damage: 7, life: 1.6 });
    const c = shots(world, 'eb.clove')[0]!;
    const x0 = c.x;
    const y0 = c.y;
    runTicks(world, sec(0.5));
    expect(c.speed).toBeCloseTo(230, 5);
    expect(c.y).toBeCloseTo(y0, 5);
    expect(c.x - x0).toBeCloseTo(115, -1);
    (c as { dead: boolean }).dead = true;
    // 길 위의 밤손님을 7 로 친다
    player.iframes = 0;
    pin(player, x0 + 200, y0);
    const hp0 = player.hp;
    fire(world, 'eb.clove', { angle: 0, speed: 230, damage: 7, life: 1.6 });
    runTicks(world, sec(1.2), {}, () => {
      pin(player, x0 + 200, y0);
      return false;
    });
    expect(hp0 - player.hp).toBeGreaterThan(0);
    expect(hp0 - player.hp).toBeLessThanOrEqual(7);
  });
});

// ── 반반 ───────────────────────────────────────────────────────────────────

describe('반반: 튀긴 쪽과 벗은 쪽', () => {
  it('첫 단계에 들면 튀긴 쪽이 서서 바른 쪽과 표적 사이(바른 쪽에서 110)를 막는다', () => {
    const { world, player, boss } = bossWorld('banban');
    const tw = one(world, 'twiginjjok');
    park(boss);
    boss.x = -200;
    boss.y = 0;
    runTicks(world, sec(2.5), {}, () => {
      pin(player, 300, 100);
      return false;
    });
    const a = Math.atan2(100 - boss.y, 300 - boss.x);
    expect(Math.hypot(tw.x - (boss.x + Math.cos(a) * 110), tw.y - (boss.y + Math.sin(a) * 110))).toBeLessThan(20);
    expect(boss.data[BB.order]).toBe(ORDER_GUARD);
  });

  it('양념 길: 바른 쪽이 40 을 움직일 때마다 불 붙는 양념(반지름 34, 화상)이 남고, 튀긴 쪽이 없으면 끊긴다', () => {
    const { world, player, boss } = bossWorld('banban');
    park(boss);
    pin(player, 600, 300);
    const trails = (): SimZone[] => zonesOf(world, 'fire', 'circle').filter((z) => z.color === P.glaze && z.shape.kind === 'circle' && z.shape.r === 34);
    const before = trails().length;
    for (let i = 0; i < 30; i++) {
      boss.x += 8;
      runTicks(world, 1);
    }
    const laid = trails().length - before;
    expect(laid).toBeGreaterThanOrEqual(5);
    expect(laid).toBeLessThanOrEqual(7);
    const z = trails()[trails().length - 1]!;
    expect(z.delay).toBeCloseTo(0.45, 5);
    expect(z.slow).toBeCloseTo(0.35, 5);
    expect(z.status?.[0]).toMatchObject({ id: 'burn', power: 2, duration: 2 });
    // 튀긴 쪽이 쓰러지면 길이 끊긴다(벗은 쪽은 바르지 않는다)
    smash(player, one(world, 'twiginjjok'));
    const n = trails().length;
    for (let i = 0; i < 30; i++) {
      boss.x -= 8;
      runTicks(world, 1);
    }
    expect(trails().length).toBe(n);
  });

  it('돌진 명령: 전조 선(700 · 84 · 0.9초)이 먼저 서고, 그 뒤 560 으로 달려 길 위의 밤손님을 친다', () => {
    const { world, player, boss } = bossWorld('banban');
    park(boss);
    boss.x = -600;
    boss.y = -350;
    const tw = one(world, 'twiginjjok');
    tw.x = -300;
    tw.y = 200;
    player.iframes = 0;
    runTicks(world, sec(0.3), {}, () => {
      pin(player, 100, 200);
      return false;
    });
    tw.x = -300;
    tw.y = 200;
    const hp0 = player.hp;
    const d = boss.data;
    d[BB.ramSeq] = (d[BB.ramSeq] ?? 0) + 1;
    d[BB.ramT] = world.time;
    d[BB.ramAim] = 0;
    d[BB.ramA] = 0;
    d[BB.ramLen] = 700;
    d[BB.ramDelay] = 0.9;
    runTicks(world, 2);
    const line = zonesOf(world, 'telegraph', 'line').find((z) => z.ownerId === tw.id);
    expect(line).toBeDefined();
    expect(line!.shape).toEqual({ kind: 'line', len: 700, width: 84 });
    expect(tw.anim).toBe('windup');
    const x0 = tw.x;
    runTicks(world, sec(0.8), {}, () => {
      pin(player, 100, 200);
      return false;
    });
    expect(Math.abs(tw.x - x0)).toBeLessThan(5);
    expect(player.hp).toBe(hp0);
    let fastest = 0;
    let px = tw.x;
    runTicks(world, sec(1.0), {}, () => {
      pin(player, 100, 200);
      fastest = Math.max(fastest, (tw.x - px) / DT);
      px = tw.x;
      return false;
    });
    expect(fastest).toBeGreaterThan(500);
    expect(player.hp).toBeLessThan(hp0);
  });

  it('벽에 박힌 돌진은 혼자 1.2초 비틀거린다', () => {
    const { world, boss } = bossWorld('banban');
    park(boss);
    const hw = world.arena.w / 2;
    const tw = one(world, 'twiginjjok');
    tw.x = hw - 260;
    tw.y = 0;
    const d = boss.data;
    d[BB.ramSeq] = (d[BB.ramSeq] ?? 0) + 1;
    d[BB.ramT] = world.time;
    d[BB.ramAim] = 0;
    d[BB.ramA] = 0;
    d[BB.ramLen] = 700;
    d[BB.ramDelay] = 0.9;
    const anims: string[] = [];
    runTicks(world, sec(3.5), {}, () => {
      anims.push(tw.anim);
      return false;
    });
    let run = 0;
    let best = 0;
    for (const a of anims) {
      run = a === 'stun' ? run + 1 : 0;
      best = Math.max(best, run);
    }
    expect(best * DT).toBeCloseTo(1.2, 1);
  });

  it('돌진 준비 중에 얼면, 풀린 뒤 전조 선을 다시 깔고 0.45초 넘게 기다렸다가 달린다(표시 없이 치지 않는다)', () => {
    const { world, player, boss } = bossWorld('banban');
    park(boss);
    boss.x = -600;
    boss.y = -350;
    const tw = one(world, 'twiginjjok');
    player.iframes = 0;
    runTicks(world, sec(0.3), {}, () => {
      pin(player, 100, 200);
      return false;
    });
    tw.x = -300;
    tw.y = 200;
    const d = boss.data;
    d[BB.ramSeq] = (d[BB.ramSeq] ?? 0) + 1;
    d[BB.ramT] = world.time;
    d[BB.ramAim] = 0;
    d[BB.ramA] = 0;
    d[BB.ramLen] = 700;
    d[BB.ramDelay] = 0.9;
    runTicks(world, sec(0.3));
    expect(tw.anim).toBe('windup');
    playerCtx(player).applyStatus(tw, { id: 'freeze', power: 1, duration: 2 });
    expect(tw.statuses.freeze?.t ?? 0).toBeGreaterThan(1.5);
    const hp0 = player.hp;
    const lineOf = (): SimZone | undefined =>
      zonesOf(world, 'telegraph', 'line').find((z) => z.ownerId === tw.id && z.age < z.delay);
    // 얼어 있는 동안 처음 선은 꺼진다
    runTicks(world, sec(1.2), {}, () => {
      pin(player, 100, 200);
      return false;
    });
    expect(lineOf()).toBeUndefined();
    let thaw = -1;
    let lineFrom = -1;
    let lineSeen = -1;
    let start = -1;
    runTicks(world, sec(3), {}, () => {
      pin(player, 100, 200);
      if (thaw < 0 && (tw.statuses.freeze?.t ?? 0) <= 0) thaw = world.time;
      if (lineOf() !== undefined) {
        if (lineFrom < 0) lineFrom = world.time;
        lineSeen = world.time;
      }
      if (start < 0 && tw.anim === 'attack') start = world.time;
      if (start < 0) expect(player.hp).toBe(hp0);
      return false;
    });
    expect(thaw).toBeGreaterThan(0);
    // 풀리자마자 새 선이 서고, 그 선이 0.45초 넘게 선 뒤 꺼지는 바로 그때 달린다
    expect(lineFrom - thaw).toBeLessThanOrEqual(DT * 1.5);
    expect(start - lineFrom).toBeGreaterThanOrEqual(0.45 - DT * 1.5);
    expect(start - lineSeen).toBeLessThanOrEqual(DT * 2.5);
    expect(player.hp).toBeLessThan(hp0);
  });

  it('옷: 맞을 때마다 부스러기, 2/3 · 1/3 에서 금 가는 흔들림. 다 깨지면 그 자리에 벗은 쪽이 주저앉는다', () => {
    const { world, player, boss } = bossWorld('banban');
    park(boss);
    const tw = one(world, 'twiginjjok');
    const shell0 = countFx(world, 'shell');
    const shake0 = countFx(world, 'shake');
    playerCtx(player).hit(tw, { damage: tw.maxHp * 0.2, raw: true });
    expect(countFx(world, 'shell')).toBe(shell0 + 1);
    expect(countFx(world, 'shake')).toBe(shake0);
    playerCtx(player).hit(tw, { damage: tw.maxHp * 0.2, raw: true });
    expect(countFx(world, 'shake')).toBe(shake0 + 1);
    playerCtx(player).hit(tw, { damage: tw.maxHp * 0.3, raw: true });
    expect(countFx(world, 'shake')).toBe(shake0 + 2);
    const x = tw.x;
    const y = tw.y;
    const kills = countFx(world, 'kill') + countFx(world, 'killBig');
    smash(player, tw);
    expect(tw.dead).toBe(true);
    expect(countFx(world, 'kill') + countFx(world, 'killBig')).toBe(kills);
    const n = one(world, 'beoseunjjok');
    expect(Math.hypot(n.x - x, n.y - y)).toBeLessThan(1);
    expect(boss.data[BB.naked]).toBe(1);
    expect(boss.data[BB.nakedId]).toBe(n.id);
  });

  it('벗은 쪽: 맞을 데가 없고(guard 0), 6초쯤 시계가 차면 발을 굴러(150) 그 자리에 튀긴 쪽이 다시 선다', () => {
    const { world, player, boss } = bossWorld('banban');
    park(boss);
    boss.x = -600;
    boss.y = -350;
    const full = one(world, 'twiginjjok').maxHp;
    smash(player, one(world, 'twiginjjok'));
    const n = one(world, 'beoseunjjok');
    const born = world.time;
    // 등장(0.2초)이 끝난 뒤에 친다
    runTicks(world, sec(0.3));
    expect(n.spawnT).toBeLessThanOrEqual(0);
    playerCtx(player).hit(n, { damage: 500 });
    expect(n.dead).toBe(false);
    expect(n.hp).toBe(1);
    runTicks(world, sec(0.7));
    expect(n.anim).toBe('stun');
    const clock = zonesOf(world, 'telegraph', 'circle').find((z) => z.ownerId === n.id);
    expect(clock).toBeDefined();
    expect(clock!.shape).toEqual({ kind: 'circle', r: 150 });
    player.iframes = 0;
    const hp0 = player.hp;
    let rose = -1;
    runTicks(world, sec(7), {}, () => {
      pin(player, n.x + 100, n.y);
      if (rose < 0 && n.anim === 'windup') rose = world.time;
      return n.dead;
    });
    expect(n.dead).toBe(true);
    const took = world.time - born;
    expect(took).toBeGreaterThan(5.9);
    expect(took).toBeLessThan(6.5);
    expect(world.time - rose).toBeGreaterThan(1.0);
    expect(player.hp).toBeLessThan(hp0);
    const tw = one(world, 'twiginjjok');
    expect(Math.hypot(tw.x - n.x, tw.y - n.y)).toBeLessThan(1);
    // 단계 0 에 다시 입은 옷은 처음 옷과 같다
    expect(tw.maxHp).toBeCloseTo(full, 5);
    expect(boss.data[BB.naked]).toBe(0);
  });
});

describe('반반: 바른 쪽의 무늬', () => {
  it('다시 입히기: 옷이 깨지면 하던 무늬(양념 길)를 접고 달려가 벗은 쪽 80 앞에서 등을 돌리고 솔질한다. 그동안 길은 없다', () => {
    const { world, player, boss } = bossWorld('banban');
    pin(player, 400, 200);
    force(boss, 'yangnyeomgil');
    // 첫 귀에 닿아 ㄷ자를 그리기 시작할 때까지
    runTicks(world, sec(3.5), {}, () => {
      pin(player, 400, 200);
      return boss.data[BB.trail] === 5;
    });
    expect(boss.data[BB.trail]).toBe(5);
    smash(player, one(world, 'twiginjjok'));
    const n = one(world, 'beoseunjjok');
    let tidy = -1;
    runTicks(world, sec(3), {}, () => {
      pin(player, 400, 200);
      if (tidy < 0 && barkOf(boss) === '옷 좀 똑바로 입어라.') tidy = world.time;
      return tidy >= 0;
    });
    expect(tidy).toBeGreaterThan(0);
    // 무늬가 접히며 길 시간이 돌아왔다
    expect(boss.data[BB.trail]).toBe(3);
    expect(boss.data[BB.noTrail]).toBe(1);
    expect(Math.hypot(boss.x - n.x, boss.y - n.y)).toBeLessThan(95);
    // 벗은 쪽을 보고 선다(밤손님에게 등)
    expect(boss.facing).toBe(n.x >= boss.x ? 1 : -1);
    const anims: string[] = [];
    let dust = 0;
    const d0 = countFx(world, 'dust');
    runTicks(world, sec(2.5), {}, () => {
      pin(player, 400, 200);
      anims.push(boss.anim);
      return false;
    });
    dust = countFx(world, 'dust') - d0;
    expect(anims.every((a) => a === 'attack')).toBe(true);
    expect(dust).toBeGreaterThanOrEqual(4);
    runTicks(world, sec(5), {}, () => {
      pin(player, 400, 200);
      return n.dead && runOf(boss).mode === M_REST;
    });
    expect(boss.data[BB.noTrail]).toBe(0);
    expect(alive(world, 'twiginjjok').length).toBe(1);
  });

  it('양념 길(단계 0): 솔을 담갔다가 표적 둘레 ㄷ자를 그리고, 튀긴 쪽은 열린 쪽에서 기다렸다가 그 안으로 돌진한다', () => {
    const { world, player, boss } = bossWorld('banban');
    boss.x = -300;
    boss.y = 0;
    pin(player, 100, 0);
    force(boss, 'yangnyeomgil');
    const anims: string[] = [];
    let tend = false;
    let ux = 0;
    let uy = 0;
    let lastRam = boss.data[BB.ramSeq] ?? 0;
    let rams = 0;
    let ramA = 0;
    const xs: number[] = [];
    const ys: number[] = [];
    const trail = new Map<number, SimZone>();
    runTicks(world, sec(7), {}, () => {
      pin(player, 100, 0);
      anims.push(boss.anim);
      xs.push(boss.x);
      ys.push(boss.y);
      for (const z of zonesOf(world, 'fire', 'circle')) if (z.ownerId === boss.id) trail.set(z.id, z);
      if (boss.data[BB.order] === ORDER_TEND && !tend) {
        tend = true;
        const l = Math.hypot(boss.data[BB.tx]! - 100, boss.data[BB.ty]!);
        ux = (boss.data[BB.tx]! - 100) / l;
        uy = boss.data[BB.ty]! / l;
      }
      if ((boss.data[BB.ramSeq] ?? 0) > lastRam) {
        lastRam = boss.data[BB.ramSeq]!;
        rams++;
        ramA = boss.data[BB.ramA]!;
      }
      return runOf(boss).mode === M_REST;
    });
    expect(anims[0]).toBe('windup');
    expect(tend).toBe(true);
    expect(rams).toBe(1);
    // ㄷ자: 표적 둘레 ±150 을 세 변 지난다(표적에서 멀리 떨어진 세 귀)
    const far = xs.map((x, i) => Math.hypot(x - 100, ys[i]! - 0)).filter((r) => r > 190 && r < 230).length;
    expect(far).toBeGreaterThan(3);
    const tw = one(world, 'twiginjjok');
    // 돌진은 표적 쪽(열린 쪽에서 안으로)
    expect(Math.abs(wrap(ramA - Math.atan2(0 - tw.y, 100 - tw.x)))).toBeLessThan(Math.PI / 2);
    expect(boss.data[BB.order]).toBe(ORDER_GUARD);
    // 무늬의 길(5초)은 세 변에만 깔린다: 표적에서 ±150 네모 위, 튀긴 쪽이 선 열린 변(u = +150, 가운데)에는 없다
    const painted = [...trail.values()].filter((z) => z.duration === 5);
    expect(painted.length).toBeGreaterThanOrEqual(18);
    for (const z of painted) {
      const u = (z.x - 100) * ux + z.y * uy;
      const v = -(z.x - 100) * uy + z.y * ux;
      expect(Math.max(Math.abs(u), Math.abs(v))).toBeGreaterThan(110);
      expect(Math.max(Math.abs(u), Math.abs(v))).toBeLessThan(195);
      expect(u > 110 && Math.abs(v) < 100).toBe(false);
    }
    // 세 변 모두에 깔렸다
    expect(painted.some((z) => -((z.x - 100) * uy) + z.y * ux > 110)).toBe(true);
    expect(painted.some((z) => -((z.x - 100) * uy) + z.y * ux < -110)).toBe(true);
    expect(painted.some((z) => (z.x - 100) * ux + z.y * uy < -110)).toBe(true);
  });

  it('붓질: 표적 쪽 부채꼴(180 · 2.0 · 0.55초) → 0.9 rad 어긋난 두 번째(0.45초) → 두 자리에 끈적한 자국', () => {
    const { world, player, boss } = bossWorld('banban');
    boss.x = 0;
    boss.y = 0;
    pin(player, 150, 0);
    force(boss, 'butjil');
    runTicks(world, 2);
    const first = zonesOf(world, 'slam', 'cone').filter((z) => z.ownerId === boss.id);
    expect(first.length).toBe(1);
    expect(first[0]!.shape).toEqual({ kind: 'cone', r: 180, arc: 2.0 });
    expect(first[0]!.delay).toBeCloseTo(0.55, 5);
    expect(boss.anim).toBe('windup');
    const a1 = first[0]!.angle;
    runTicks(world, sec(1.1), {}, () => {
      pin(player, 150, 0);
      return false;
    });
    const second = zonesOf(world, 'slam', 'cone').filter((z) => z.ownerId === boss.id && Math.abs(wrap(z.angle - a1 - 0.9)) < 1e-6);
    expect(second.length).toBe(1);
    expect(second[0]!.delay).toBeCloseTo(0.45, 5);
    runTicks(world, sec(0.6), {}, () => {
      pin(player, 150, 0);
      return false;
    });
    const webs = zonesOf(world, 'web', 'cone').filter((z) => z.ownerId === boss.id);
    expect(webs.length).toBe(2);
    expect(webs[0]!.slow).toBeCloseTo(0.4, 5);
    expect(webs[0]!.damage).toBe(0);
  });

  it('소스 튀기기(단계 0): 담갔다가(0.5초) 표적이 달아나는 쪽에 다섯 덩이, 떨어질 자리마다 전조 원', () => {
    const { world, player, boss } = bossWorld('banban');
    boss.x = -500;
    boss.y = 0;
    pin(player, 0, 0);
    force(boss, 'soseutwigigi');
    runTicks(world, sec(0.45), {}, () => {
      pin(player, 0, 0);
      return false;
    });
    expect(boss.anim).toBe('windup');
    expect(shots(world, 'eb.sauce').length).toBe(0);
    runTicks(world, sec(0.1));
    const sauce = shots(world, 'eb.sauce');
    expect(sauce.length).toBe(5);
    const marks = zonesOf(world, 'telegraph', 'circle').filter((z) => z.shape.kind === 'circle' && z.shape.r === 44);
    expect(marks.length).toBe(5);
    // 서 있는 표적: 튀긴 쪽 반대편 호
    const tw = one(world, 'twiginjjok');
    const away = Math.atan2(0 - tw.y, 0 - tw.x);
    for (const p of sauce) expect(Math.abs(wrap(Math.atan2(p.ty, p.tx) - away))).toBeLessThan(1.4);
  });

  it('단계 1: 엉덩이를 맞부딪쳐 옷을 채우고 「이번엔 네가 나가라.」, 첫 무늬는 맞울음 — 우는 동안 튀긴 쪽이 1.8초마다 돌진한다', () => {
    const { world, player, boss } = bossWorld('banban');
    pin(player, 450, 0);
    const tw = one(world, 'twiginjjok');
    playerCtx(player).hit(tw, { damage: tw.maxHp * 0.6, raw: true });
    let youGo = false;
    let flash = 0;
    const f0 = countFx(world, 'flash');
    toPhase(world, player, boss, 1, () => {
      pin(player, 450, 0);
      if (barkOf(boss) === '이번엔 네가 나가라.') youGo = true;
    });
    flash = countFx(world, 'flash') - f0;
    expect(youGo).toBe(true);
    expect(flash).toBeGreaterThanOrEqual(1);
    expect(tw.hp).toBeCloseTo(tw.maxHp, 5);
    expect(boss.data[BB.order]).toBe(ORDER_HUNT);
    let together = false;
    let crowStart = -1;
    const seqs: number[] = [];
    let last = boss.data[BB.ramSeq] ?? 0;
    runTicks(world, sec(9), {}, () => {
      pin(player, boss.x + 300, boss.y);
      if (barkOf(boss) === '같이 울자.') together = true;
      if (crowStart < 0 && boss.crow > 0) crowStart = world.time;
      if ((boss.data[BB.ramSeq] ?? 0) > last) {
        last = boss.data[BB.ramSeq]!;
        seqs.push(world.time);
      }
      return crowStart >= 0 && boss.crow <= 0 && boss.anim !== 'crow';
    });
    expect(together).toBe(true);
    expect(crowStart).toBeGreaterThan(0);
    expect(seqs.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < seqs.length; i++) expect(seqs[i]! - seqs[i - 1]!).toBeCloseTo(1.8, 1);
  });

  it('맞울음을 끊으면 튀긴 쪽이 곁으로 달려오고 바른 쪽은 1.4초 + 2.2초 비틀거린다. 다 울면 양념 길이 10초 동안 2초 더 간다', () => {
    {
      const { world, player, boss } = bossWorld('banban');
      toPhase(world, player, boss, 1);
      runTicks(world, sec(4), {}, () => boss.crow > 0);
      expect(boss.crow).toBeGreaterThan(0);
      playerCtx(player).hit(boss, { damage: boss.maxHp * 0.05, raw: true });
      runTicks(world, sec(0.5), {}, () => boss.anim === 'stun');
      const at = world.time;
      runTicks(world, sec(6), {}, () => boss.anim !== 'stun');
      expect(world.time - at).toBeGreaterThan(3.4);
      expect(world.time - at).toBeLessThan(3.8);
    }
    {
      const { world, player, boss } = bossWorld('banban');
      toPhase(world, player, boss, 1);
      let tendSeen = false;
      runTicks(world, sec(10), {}, () => {
        pin(player, boss.x + 300, boss.y);
        if (boss.data[BB.order] === ORDER_TEND) tendSeen = true;
        return (boss.data[BB.boost] ?? 0) > 0;
      });
      expect(tendSeen).toBe(false);
      expect(boss.data[BB.boost]).toBeGreaterThan(world.time + 9);
    }
  });

  it('가위치기: 표적이 T 에서 비켜 있으면 둘이 부딪쳐 함께 1.8초 비틀거리며 「앞 좀 보고 다녀라.」, 남아 있으면 엇갈려 지나간다', () => {
    for (const stay of [false, true]) {
      const { world, player, boss } = bossWorld('banban', 11);
      toPhase(world, player, boss, 1);
      boss.data['kit_first'] = 1;
      boss.x = -450;
      boss.y = -250;
      const tw = one(world, 'twiginjjok');
      tw.x = -450;
      tw.y = 300;
      pin(player, 50, 0);
      force(boss, 'gawichigi');
      let look = false;
      let clashT = -1;
      let twStun = 0;
      runTicks(world, sec(6), {}, () => {
        // 선이 그어진 뒤 표적은 비키거나(위로 400) 그 자리에 남는다
        if (stay || boss.anim === 'windup') pin(player, 50, 0);
        else pin(player, 50, -420);
        if (barkOf(boss) === '앞 좀 보고 다녀라.') look = true;
        if (clashT < 0 && boss.anim === 'stun') clashT = world.time;
        if (tw.anim === 'stun') twStun++;
        return runOf(boss).mode === M_REST;
      });
      if (stay) {
        expect(look).toBe(false);
        expect(clashT).toBeLessThan(0);
      } else {
        expect(look).toBe(true);
        expect(clashT).toBeGreaterThan(0);
        expect(twStun * DT).toBeCloseTo(1.8, 1);
      }
    }
  });

  it('단계 2: 단지를 뒤집어쓰고(hurt) 「남기지 마라.」. 새로 입는 옷은 0.73배다', () => {
    const { world, player, boss } = bossWorld('banban');
    toPhase(world, player, boss, 1);
    let hurt = false;
    let said = false;
    toPhase(world, player, boss, 2, () => {
      if (boss.anim === 'hurt') hurt = true;
      if (barkOf(boss) === '남기지 마라.') said = true;
    });
    expect(hurt).toBe(true);
    expect(said).toBe(true);
    const old = one(world, 'twiginjjok');
    const full = old.maxHp;
    park(boss);
    smash(player, old);
    runTicks(world, sec(7), {}, () => alive(world, 'twiginjjok').length > 0);
    const fresh = one(world, 'twiginjjok');
    expect(fresh.maxHp / full).toBeCloseTo(0.73, 2);
  });

  it('쓰러지면 바른 쪽이 짝 곁에 가서 눕는다(stun). 곁닭도 낟알 없이 함께 쓰러진다', () => {
    const { world, player, boss } = bossWorld('banban');
    const tw = one(world, 'twiginjjok');
    tw.x = boss.x + 300;
    tw.y = boss.y;
    toPhase(world, player, boss, 1);
    toPhase(world, player, boss, 2);
    park(boss);
    tw.x = boss.x + 300;
    tw.y = boss.y;
    runTicks(world, 1);
    playerCtx(player).hit(boss, { damage: boss.hp + 10, raw: true });
    const anims: string[] = [];
    let gap = Infinity;
    runTicks(world, sec(3), {}, () => {
      anims.push(boss.anim);
      const mate = alive(world, 'twiginjjok')[0] ?? alive(world, 'beoseunjjok')[0];
      if (mate !== undefined) gap = Math.hypot(mate.x - boss.x, mate.y - boss.y);
      return boss.dead;
    });
    expect(anims, JSON.stringify(anims.filter((a, i) => a !== anims[i - 1]))).toContain('stun');
    // 300 떨어져 있던 짝 곁까지 가서 눕고, 누운 그림이 0.5초 넘게 남는다
    expect(gap).toBeLessThan(120);
    expect(anims.filter((a) => a === 'stun').length * DT).toBeGreaterThan(0.5);
    runTicks(world, sec(4), {}, () => boss.dead);
    expect(boss.dead).toBe(true);
    runTicks(world, 2);
    expect(alive(world, 'twiginjjok').length + alive(world, 'beoseunjjok').length).toBe(0);
  });
});

// ── 가마솥 ─────────────────────────────────────────────────────────────────

describe('가마솥: 뚜껑', () => {
  /** 가마솥 싸움. 끓어 넘침 시계는 멀리 미뤄 둔다(따로 볼 때만 쓴다) */
  function potWorld(seed = 7, boil = false): { world: World; player: Player; boss: Enemy } {
    const w = bossWorld('gamasot', seed);
    if (!boil) w.boss.data.gm_crowAt = 1e9;
    return w;
  }

  it('뚜껑잡이는 솥과 가장 가까운 밤손님 사이, 솥에서 108 에 선다. 표적이 돌면 초당 1.5 rad 까지만 따라 돈다', () => {
    const { world, player, boss } = potWorld();
    park(boss);
    boss.x = 0;
    boss.y = 0;
    const c = one(world, 'ttukkeongjabi');
    runTicks(world, sec(3), {}, () => {
      pin(player, 300, 0);
      return false;
    });
    expect(Math.hypot(c.x - 108, c.y)).toBeLessThan(12);
    // 표적이 반대편으로 건너가면 뚜껑잡이는 솥전을 따라 돌아온다: 1초에 1.5 rad 남짓
    const th0 = Math.atan2(c.y, c.x);
    runTicks(world, sec(1), {}, () => {
      pin(player, -300, 10);
      return false;
    });
    const turned = Math.abs(wrap(Math.atan2(c.y, c.x) - th0));
    expect(turned).toBeGreaterThan(1.1);
    expect(turned).toBeLessThan(1.75);
  });

  it('기본 연장(새총)으로 앞에서 쏘면 뚜껑잡이가 몸으로 받아 솥이 덜 맞는다. 뚜껑잡이가 없으면 다 들어간다', () => {
    const shoot = (bare: boolean): { pot: number; lid: number; alive: boolean } => {
      const { world, player, boss } = potWorld();
      expect(player.weapon.defId).toBe('saechong');
      park(boss);
      boss.x = 0;
      boss.y = 0;
      const c = one(world, 'ttukkeongjabi');
      if (bare) smash(player, c);
      runTicks(world, sec(2), {}, () => {
        pin(player, 400, 0);
        return false;
      });
      const pot0 = boss.hp;
      const lid0 = c.hp;
      runTicks(world, sec(3), { fire: true, aim: Math.PI }, () => {
        pin(player, 400, 0);
        return false;
      });
      return { pot: pot0 - boss.hp, lid: lid0 - c.hp, alive: !c.dead };
    };
    const front = shoot(false);
    const open = shoot(true);
    expect(front.alive).toBe(true);
    expect(front.lid).toBeGreaterThan(0);
    expect(open.pot).toBeGreaterThan(0);
    expect(front.pot, JSON.stringify({ front, open })).toBeLessThan(open.pot * 0.5);
  });

  it('국자: 뚜껑잡이가 솥 뒤로 숨고(duck), 표적 쪽 부채꼴(210 · 2.2 · 0.7초) 뒤 앞으로 돌아온다. 단계 1 은 뒤로 한 번 더', () => {
    for (const late of [false, true]) {
      const { world, player, boss } = potWorld();
      if (late) toPhase(world, player, boss, 1);
      boss.data.gm_crowAt = 1e9;
      boss.x = 0;
      boss.y = 0;
      pin(player, 180, 0);
      park(boss);
      runTicks(world, sec(2.5), {}, () => {
        pin(player, 180, 0);
        boss.x = 0;
        boss.y = 0;
        return false;
      });
      const c = one(world, 'ttukkeongjabi');
      expect(zonesOf(world, 'slam', 'cone').length).toBe(0);
      force(boss, 'gukja');
      runTicks(world, 2);
      expect(boss.data[LID.key]).toBe(LID_DUCK);
      expect(boss.anim).toBe('windup');
      const cones = zonesOf(world, 'slam', 'cone').filter((z) => z.ownerId === boss.id);
      expect(cones.length).toBe(1);
      expect(cones[0]!.shape).toEqual({ kind: 'cone', r: 210, arc: 2.2 });
      expect(cones[0]!.delay).toBeCloseTo(0.7, 5);
      let behind = false;
      let back = 0;
      runTicks(world, sec(3), {}, () => {
        pin(player, 180, 0);
        if (Math.abs(wrap(Math.atan2(c.y - boss.y, c.x - boss.x))) > 2.2) behind = true;
        back = Math.max(back, zonesOf(world, 'slam', 'cone').filter((z) => z.ownerId === boss.id && Math.abs(wrap(z.angle - Math.PI)) < 0.2).length);
        return runOf(boss).mode === M_REST;
      });
      expect(behind).toBe(true);
      expect(back).toBe(late ? 1 : 0);
      expect(boss.data[LID.key]).toBe(LID_FRONT);
    }
  });

  it('뚜껑잡이가 쓰러지면 뚜껑이 솥 반대쪽으로 날아가(전조 원 70) 바닥에 놓이고, 7초 뒤 솥이 주우러 가서 새로 세운다', () => {
    const { world, player, boss } = potWorld();
    park(boss);
    boss.x = 0;
    boss.y = 0;
    runTicks(world, sec(2), {}, () => {
      pin(player, 400, 0);
      return false;
    });
    const c = one(world, 'ttukkeongjabi');
    smash(player, c);
    const lid = shots(world, 'eb.lid');
    expect(lid.length).toBe(1);
    expect(lid[0]!.tx).toBeGreaterThan(200);
    expect(Math.hypot(lid[0]!.tx - boss.x, lid[0]!.ty - boss.y)).toBeCloseTo(280, 0);
    const mark = zonesOf(world, 'telegraph', 'circle').filter((z) => z.shape.kind === 'circle' && z.shape.r === 70);
    expect(mark.length).toBe(1);
    expect(boss.data[LID.off]).toBe(1);
    expect(boss.data[LID.atX]).toBeCloseTo(lid[0]!.tx, 5);
    runTicks(world, sec(1.2));
    expect(zonesOf(world, 'slam', 'circle').filter((z) => z.color === P.henBlack).length).toBeGreaterThanOrEqual(1);
    // 솥을 풀어 무늬를 고르게 한다. 7초가 지나기 전에는 줍지 않는다
    const r = runOf(boss);
    r.mode = M_REST;
    r.script = null;
    (r as unknown as { restT: number }).restT = 0.2;
    let cover = -1;
    const lidMarks = (): number => zonesOf(world, 'slam', 'circle').filter((z) => z.color === P.henBlack).length;
    let marksBefore = 0;
    runTicks(world, sec(16), {}, () => {
      pin(player, 400, 0);
      if (cover < 0 && barkOf(boss) === '뚜껑 덮어라.') cover = world.time;
      if (cover < 0) marksBefore = lidMarks();
      return alive(world, 'ttukkeongjabi').length > 0 && cover > 0;
    });
    expect(cover - boss.data[LID.offT]!).toBeGreaterThan(7);
    expect(alive(world, 'ttukkeongjabi').length).toBe(1);
    expect(boss.data[LID.off]).toBe(0);
    expect(boss.data[LID.key]).toBe(LID_FRONT);
    // 주울 때까지 바닥 표식이 이어져 있다가, 뚜껑잡이가 다시 서면 그 자리에서 걷힌다(제 수명까지 남지 않는다)
    expect(marksBefore).toBeGreaterThanOrEqual(1);
    expect(lidMarks()).toBe(0);
    runTicks(world, sec(5), {}, () => {
      pin(player, 400, 0);
      expect(lidMarks()).toBe(0);
      return alive(world, 'ttukkeongjabi').length === 0;
    });
  });

  it('국물 뿌리기: 국자를 들고(0.6초) 표적 자리 + 둘레 넷(뚜껑이 없으면 일곱)에 전조 원 56', () => {
    for (const bare of [false, true]) {
      const { world, player, boss } = potWorld();
      boss.x = -500;
      boss.y = 0;
      pin(player, 0, 0);
      if (bare) smash(player, one(world, 'ttukkeongjabi'));
      runTicks(world, 2);
      force(boss, 'gungmulppurigi');
      runTicks(world, sec(0.7), {}, () => {
        pin(player, 0, 0);
        return false;
      });
      expect(shots(world, 'eb.broth').length).toBe(bare ? 8 : 5);
      const marks = zonesOf(world, 'telegraph', 'circle').filter((z) => z.shape.kind === 'circle' && z.shape.r === 56);
      expect(marks.length).toBe(bare ? 8 : 5);
      const ring = shots(world, 'eb.broth').filter((p) => Math.abs(Math.hypot(p.tx, p.ty) - 150) < 1);
      expect(ring.length).toBe(bare ? 7 : 4);
    }
  });

  it('구르기: 옆으로 누운 채(attack) 1초 전조 → 벽까지 구르고 → 튕겨 나온 각으로 한 번 더 → 틈 1.6초. 뚜껑잡이는 못 따라온다', () => {
    const { world, player, boss } = potWorld();
    const hw = world.arena.w / 2;
    boss.x = hw - 700;
    boss.y = 0;
    pin(player, hw - 100, 0);
    force(boss, 'gureugi');
    const anims: string[] = [];
    runTicks(world, 1, {}, () => {
      anims.push(boss.anim);
      return false;
    });
    expect(boss.data[LID.key]).toBe(2);
    let lines = 0;
    let seen = new Set<number>();
    runTicks(world, sec(8), {}, () => {
      anims.push(boss.anim);
      for (const z of zonesOf(world, 'telegraph', 'line')) {
        if (z.ownerId === boss.id && !seen.has(z.id)) {
          seen.add(z.id);
          lines++;
          expect(z.shape).toMatchObject({ kind: 'line', width: 124 });
        }
      }
      return runOf(boss).mode === M_REST;
    });
    seen = new Set();
    expect(lines).toBe(2);
    const segs: Array<[string, number]> = [];
    for (const a of anims) {
      const l = segs[segs.length - 1];
      if (l !== undefined && l[0] === a) l[1]++;
      else segs.push([a, 1]);
    }
    // 처음은 누운 채(attack) 전조부터. 바로 서는 일은 없다(국자 팔 windup 은 구르기에 없다)
    expect(segs[0]![0]).toBe('attack');
    const stun = segs.find((s) => s[0] === 'stun');
    expect(stun, JSON.stringify(segs)).toBeDefined();
    expect(stun![1] * DT).toBeCloseTo(1.6, 1);
    expect(boss.data[LID.key]).toBe(LID_FRONT);
  });

  it('구르기(단계 1): 세 번 구르고 구른 자리 200 마다 끓는 국물(반지름 50)이 남는다', () => {
    const { world, player, boss } = potWorld();
    toPhase(world, player, boss, 1);
    boss.data.gm_crowAt = 1e9;
    const hw = world.arena.w / 2;
    boss.x = hw - 900;
    boss.y = 0;
    pin(player, hw - 100, 0);
    force(boss, 'gureugi');
    const seen = new Set<number>();
    runTicks(world, sec(10), {}, () => {
      for (const z of zonesOf(world, 'telegraph', 'line')) if (z.ownerId === boss.id) seen.add(z.id);
      return runOf(boss).mode === M_REST;
    });
    expect(seen.size).toBe(3);
    const pools = zonesOf(world, 'fire', 'circle').filter((z) => z.shape.kind === 'circle' && z.shape.r === 50);
    expect(pools.length).toBeGreaterThanOrEqual(3);
  });

  it('재료 넣기: 통마늘 셋(0.35 간격, 300). 단계 1 은 0.5초 뒤 반 칸 어긋난 셋을 더', () => {
    for (const late of [false, true]) {
      const { world, player, boss } = potWorld();
      if (late) toPhase(world, player, boss, 1);
      boss.data.gm_crowAt = 1e9;
      boss.x = -500;
      boss.y = 0;
      pin(player, 0, 0);
      force(boss, 'jaeryoneoki');
      runTicks(world, sec(0.55));
      expect(shots(world, 'eb.garlic').length).toBe(0);
      expect(boss.anim).toBe('windup');
      runTicks(world, sec(0.1));
      const first = shots(world, 'eb.garlic');
      expect(first.length).toBe(3);
      const a = first.map((p) => p.angle).sort((x, y) => x - y);
      expect(a[1]! - a[0]!).toBeCloseTo(0.35, 5);
      // 감속 270 으로 날아온 만큼을 되돌리면 처음 빠르기 300
      expect(first[0]!.speed + 270 * first[0]!.age).toBeCloseTo(300, 0);
      runTicks(world, sec(0.6));
      expect(shots(world, 'eb.garlic').length).toBe(late ? 6 : 3);
    }
  });

  it('김 뿜기: 뚜껑이 있으면 나오지 않고(다른 무늬로 바꿔 돈다), 없으면 세 갈래(380 · 0.5) → 1.05 rad 돌려 한 번 더', () => {
    {
      const { world, player, boss } = potWorld();
      boss.x = 0;
      boss.y = 0;
      pin(player, 200, 0);
      force(boss, 'kimppumgi');
      runTicks(world, sec(3), {}, () => {
        pin(player, 200, 0);
        return false;
      });
      expect(zonesOf(world, 'wind').length).toBe(0);
    }
    {
      const { world, player, boss } = potWorld();
      boss.x = 0;
      boss.y = 0;
      pin(player, 200, 0);
      smash(player, one(world, 'ttukkeongjabi'));
      runTicks(world, 2);
      force(boss, 'kimppumgi');
      runTicks(world, 2);
      const first = zonesOf(world, 'wind', 'cone').filter((z) => z.ownerId === boss.id);
      expect(first.length).toBe(3);
      expect(first[0]!.shape).toEqual({ kind: 'cone', r: 380, arc: 0.5 });
      expect(first[0]!.delay).toBeCloseTo(0.8, 5);
      expect(first[0]!.color).toBe(P.white);
      const a0 = first.map((z) => z.angle);
      runTicks(world, sec(1.3), {}, () => {
        pin(player, 200, 0);
        return false;
      });
      const all = zonesOf(world, 'wind', 'cone').filter((z) => z.ownerId === boss.id);
      const second = all.filter((z) => !a0.includes(z.angle));
      expect(second.length).toBe(3);
      for (const z of second) expect(a0.some((a) => Math.abs(wrap(z.angle - a - 1.05)) < 1e-6)).toBe(true);
    }
  });
});

describe('가마솥: 끓어 넘침', () => {
  it('싸움 4초쯤 「슬슬 끓는다.」, 12초쯤 끓기 시작한다(국물이 차는 crow 게이지)', () => {
    const { world: w0 } = makeTestWorld({ seed: 7, spec: { objective: 'boss', kind: 'boss', bossId: 'gamasot', act: 2 } });
    const world = w0;
    const player = world.players[0]!;
    player.iframes = 1e9;
    const boss = world.getEnemy(world.combat.bossId)!;
    const t0 = world.time;
    let simmer = -1;
    let boil = -1;
    runTicks(world, sec(20), {}, () => {
      pin(player, boss.x + 250, boss.y);
      if (simmer < 0 && barkOf(boss) === '슬슬 끓는다.') simmer = world.time - t0;
      if (boil < 0 && boss.crow > 0) boil = world.time - t0;
      return boil > 0;
    });
    expect(simmer).toBeGreaterThan(3.5);
    expect(simmer).toBeLessThan(6.5);
    expect(boil).toBeGreaterThan(11.9);
    expect(boil).toBeLessThan(16);
    expect(boil - simmer).toBeGreaterThan(7.5);
  });

  it('끊으면 김이 새며(흰 김 다섯) 1.4초 + 2.0초 비틀거리고 「김이 샜다.」, 뚜껑잡이가 3초 튕겨 나 있다', () => {
    const { world, player, boss } = bossWorld('gamasot');
    boss.data.gm_crowAt = world.time;
    boss.data.gm_said = 1;
    pin(player, boss.x + 250, boss.y);
    runTicks(world, sec(4), {}, () => {
      pin(player, boss.x + 250, boss.y);
      return boss.crow > 0;
    });
    expect(boss.crow).toBeGreaterThan(0);
    playerCtx(player).hit(boss, { damage: boss.maxHp * 0.055, raw: true });
    let leak = false;
    runTicks(world, sec(0.5), {}, () => boss.anim === 'stun');
    const at = world.time;
    runTicks(world, sec(5), {}, () => {
      if (barkOf(boss) === '김이 샜다.') leak = true;
      return boss.anim !== 'stun';
    });
    expect(world.time - at).toBeGreaterThan(3.2);
    expect(world.time - at).toBeLessThan(3.6);
    expect(leak).toBe(true);
    expect(boss.data[LID.key]).toBe(LID_FLUNG);
    expect(boss.data.gm_crowAt).toBeGreaterThan(world.time + 17);
  });

  it('다 끓으면 거짓 새벽 고리와 함께 국물 여덟이 둘레로 튀고, 솥은 구르는 그림(attack)을 쓰지 않는다', () => {
    const { world, player, boss } = bossWorld('gamasot');
    boss.data.gm_crowAt = world.time;
    boss.data.gm_said = 1;
    let rolled = false;
    let most = 0;
    runTicks(world, sec(12), {}, () => {
      pin(player, boss.x + 250, boss.y);
      if (boss.anim === 'attack') rolled = true;
      most = Math.max(most, shots(world, 'eb.broth').length);
      return boss.crow <= 0 && most > 0 && runOf(boss).mode === M_REST;
    });
    expect(rolled).toBe(false);
    expect(most).toBe(8);
    expect(boss.data[LID.key]).toBe(LID_FLUNG);
  });

  it('단계 1: 세 번 덜컹(흔들림) → 밑불 고리 → 「불 좀 더 때라.」, 뚜껑잡이가 없으면 새로 선다', () => {
    const { world, player, boss } = bossWorld('gamasot');
    boss.data.gm_crowAt = 1e9;
    smash(player, one(world, 'ttukkeongjabi'));
    const shake0 = countFx(world, 'shake');
    let stoke = false;
    toPhase(world, player, boss, 1, () => {
      if (barkOf(boss) === '불 좀 더 때라.') stoke = true;
    });
    expect(countFx(world, 'shake') - shake0).toBeGreaterThanOrEqual(3);
    expect(stoke).toBe(true);
    expect(alive(world, 'ttukkeongjabi').length).toBe(1);
    expect(boss.data[LID.off]).toBe(0);
  });

  it('쓰러지면 김이 빠지고(stun) 국물이 쏟아진다. 뚜껑잡이는 낟알 없이 함께 쓰러지고 뚜껑은 날지 않는다', () => {
    const { world, player, boss } = bossWorld('gamasot');
    boss.data.gm_crowAt = 1e9;
    toPhase(world, player, boss, 1);
    boss.data.gm_crowAt = 1e9;
    park(boss);
    playerCtx(player).hit(boss, { damage: boss.hp + 10, raw: true });
    const anims: string[] = [];
    runTicks(world, sec(4), {}, () => {
      anims.push(boss.anim);
      return boss.dead;
    });
    expect(boss.dead).toBe(true);
    expect(anims).toContain('stun');
    runTicks(world, 2);
    expect(alive(world, 'ttukkeongjabi').length).toBe(0);
    expect(shots(world, 'eb.lid').length).toBe(0);
  });
});

// ── 한 판 내내 ─────────────────────────────────────────────────────────────

describe('B2: 싸움을 처음부터 끝까지', () => {
  let warn: { mock: { calls: unknown[][] }; mockRestore(): void };
  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {}) as unknown as typeof warn;
  });
  afterEach(() => {
    warn.mockRestore();
  });

  /**
   * 밤손님 둘레를 돌며 띠를 조금씩 깎고, 가끔 곁닭을 쓰러뜨린다. 우두머리가 쓰러질 때까지 돌린다.
   * 무늬가 던지거나 너무 길어 엔진이 끊으면(개발판 경고) 실패다.
   */
  function soak(bossId: string, seed: number, players = 1): { phases: Set<number>; time: number; patterns: Set<string> } {
    const { world } = makeTestWorld({ seed, players, spec: { objective: 'boss', kind: 'boss', bossId, act: 2 } });
    for (const p of world.players) p.iframes = 1e9;
    const boss = world.getEnemy(world.combat.bossId)!;
    const phases = new Set<number>();
    const patterns = new Set<string>();
    const t0 = world.time;
    let k = 0;
    runTicks(world, sec(400), {}, () => {
      k++;
      const r = runOf(boss);
      phases.add(boss.boss!.phase);
      if (r.mode === M_PATTERN && r.current >= 0) patterns.add(r.def.phases[boss.boss!.phase]!.patterns[r.current]!.id);
      world.players.forEach((p, i) => {
        const a = world.time * 0.35 + i * 2.1;
        const R = 200 + 250 * (0.5 + 0.5 * Math.sin(world.time * 0.23 + i));
        const hw = world.arena.w / 2 - 40;
        const hh = world.arena.h / 2 - 40;
        pin(p, Math.max(-hw, Math.min(hw, boss.x + Math.cos(a) * R)), Math.max(-hh, Math.min(hh, boss.y + Math.sin(a) * R)));
      });
      const me = world.players[0]!;
      if (!boss.dead && !boss.boss!.invuln && k % 15 === 0) playerCtx(me).hit(boss, { damage: boss.maxHp / 360, raw: true });
      if (k % sec(9) === 0) {
        const c = alive(world, 'twiginjjok')[0] ?? alive(world, 'ttukkeongjabi')[0];
        if (c !== undefined && c.spawnT <= 0) smash(me, c);
      }
      return boss.dead;
    });
    expect(boss.dead, `${bossId} seed ${seed}`).toBe(true);
    const mine = warn.mock.calls.map((c) => String(c[0])).filter((m) => m.includes(bossId) || ENEMY_IDS.some((id) => m.includes(id)));
    expect(mine, mine.join('\n')).toEqual([]);
    return { phases, time: world.time - t0, patterns };
  }

  it('반반: 세 단계를 지나 쓰러진다(씨앗 셋, 함께하기 둘)', () => {
    const seen = new Set<string>();
    for (const [seed, n] of [
      [1, 1],
      [2, 1],
      [3, 2],
    ] as const) {
      const r = soak('banban', seed, n);
      expect([...r.phases].sort()).toEqual([0, 1, 2]);
      for (const p of r.patterns) seen.add(p);
    }
    for (const id of ['yangnyeomgil', 'butjil', 'soseutwigigi', 'matureum', 'gawichigi']) expect(seen, id).toContain(id);
  });

  it('가마솥: 두 단계를 지나 쓰러진다(씨앗 셋, 함께하기 둘)', () => {
    const seen = new Set<string>();
    for (const [seed, n] of [
      [1, 1],
      [2, 1],
      [3, 2],
    ] as const) {
      const r = soak('gamasot', seed, n);
      expect([...r.phases].sort()).toEqual([0, 1]);
      for (const p of r.patterns) seen.add(p);
    }
    for (const id of ['gukja', 'gungmulppurigi', 'gureugi', 'jaeryoneoki', 'kimppumgi']) expect(seen, id).toContain(id);
  });
});
