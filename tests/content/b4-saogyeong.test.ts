/**
 * 묶음 B4 — 사경 · 오경 우두머리 둘 (docs/plan/bosses.md 9 · 10장): 오골 · 계룡, 곁닭 문하생 · 똬리, 탄 eb.crescent · eb.scale.
 * 무늬를 하나씩 끼워 돌려(force) 전조가 먼저 서는지, 고유 규칙(받아치기 · 서열 · 똬리)이 설계서대로 도는지 본다.
 * 마지막에 두 싸움을 처음부터 끝까지 돌려 본다.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/content';
import { allProblems, checkContent, registeredContent } from '@/content/_lib/gate';
import type { ContentSet } from '@/content/_lib/gate';
import { BAND, BITE, CROSS, D, FIRE, LOOP, WHIP, WRAP, iMax, loopAt, loopOf, nearestS, segments, tailOf } from '@/content/bosses/gyeryong';
import { DRAW, GAP_CUT, HASTE, LATE, ONE, SCARS, SCAR_LINE, STANCE, THREE, THRUST, WALL, stanceZone } from '@/content/bosses/ogol';
import { CUT, MH, seatAt } from '@/content/enemies/munhasaeng';
import { BODY, TT, pathAt, segDist } from '@/content/enemies/ttari';
import { P } from '@/render/palette';
import { Bosses, Enemies, Projectiles } from '@/sim/registry';
import type { SimEnemy, SimZone } from '@/sim/internal';
import { countFx, enemyCtx, input, makeTestWorld, playerCtx, removeSkill, runTicks, spawnTestEnemy } from '@/sim/testkit';
import type { BossCtx, BossDef, Enemy, Player, Projectile } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';
import { BOSS_LOOKS } from '../../tools/gallery/sections/boss-art-b';
import { gateEnv } from './_gate';

const BOSS_IDS = ['ogol', 'gyeryong'];
const ENEMY_IDS = ['munhasaeng', 'ttari'];
const PROJ_IDS = ['eb.crescent', 'eb.scale'];
const SOURCES = import.meta.glob(
  [
    '/src/content/bosses/ogol.ts',
    '/src/content/bosses/gyeryong.ts',
    '/src/content/enemies/munhasaeng.ts',
    '/src/content/enemies/ttari.ts',
    '/src/content/projectiles/eb-crescent.ts',
    '/src/content/projectiles/eb-scale.ts',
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
const shots = (world: World, id: string): Projectile[] => world.projectiles.filter((p) => !p.dead && p.defId === id);
const zonesOf = (world: World, visual: string, kind?: string): SimZone[] =>
  world.zones.filter((z) => !z.dead && z.team === 1 && z.visual === visual && (kind === undefined || z.shape.kind === kind)) as SimZone[];
/** 우두머리가 깐 장판만 */
const own = (world: World, boss: Enemy, visual: string, kind?: string): SimZone[] => zonesOf(world, visual, kind).filter((z) => z.ownerId === boss.id);
const barkOf = (boss: Enemy): string | null => boss.boss!.bark?.ko ?? null;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const near = (a: number, b: number, eps: number): boolean => Math.abs(wrap(a - b)) <= eps;

/**
 * 우두머리 싸움 한 판. 밤손님은 맞지 않고(iframes) 재주도 없다. 등장 연출이 끝나 쉬는 때까지 돌린다.
 * 지형지물은 testkit 이 걷어 둔다(탄이 장독에 막히지 않게)
 */
function bossWorld(bossId: string, act: number, seed = 7, players = 1): { world: World; player: Player; boss: Enemy } {
  const { world, player } = makeTestWorld({ seed, players, spec: { objective: 'boss', kind: 'boss', bossId, act } });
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

/** 그 단계의 무늬 하나를 지금 돌린다(감싼 것 그대로). 다른 무늬는 재사용을 걸어 둔다. "단계의 첫 무늬"는 이미 쓴 것으로 친다 */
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

/** 단계 경계 바로 아래까지 깎고, 들어서는 연출(enter)이 끝날 때까지 돌린다. 지나간 몸짓과 말을 돌려준다 */
function toPhase(world: World, boss: Enemy, phase: number, each?: () => void): { anims: string[]; barks: Set<string> } {
  const until = runOf(boss).def.phases[phase - 1]!.until;
  const b = boss as SimEnemy;
  b.boss!.invuln = false;
  b.hp = boss.maxHp * until - 5;
  const anims: string[] = [];
  const barks = new Set<string>();
  runTicks(world, sec(10), {}, () => {
    if (anims[anims.length - 1] !== boss.anim) anims.push(boss.anim);
    const bk = barkOf(boss);
    if (bk !== null) barks.add(bk);
    each?.();
    return boss.boss!.phase === phase && runOf(boss).mode === M_REST;
  });
  expect(boss.boss!.phase).toBe(phase);
  expect(runOf(boss).mode).toBe(M_REST);
  return { anims, barks };
}

/** 닭 하나를 엔진 길로 쓰러뜨린다(onDeath 가 돈다) */
function smash(player: Player, e: Enemy): void {
  playerCtx(player).hit(e, { damage: e.hp * 10 + 1000, raw: true });
}

function pin(player: Player, x: number, y: number): void {
  player.x = x;
  player.y = y;
  player.vx = 0;
  player.vy = 0;
}

/** 밤손님을 붙든 채 n 틱 돌린다. until 이 참이면 멈춘다. 돌린 틱 수 */
function hold(world: World, player: Player, x: number, y: number, n: number, until?: () => boolean): number {
  return runTicks(world, n, {}, () => {
    pin(player, x, y);
    return until?.() ?? false;
  });
}

/** 싸움터 안쪽으로 당긴 점 */
function inside(world: World, x: number, y: number, m = 60): { x: number; y: number } {
  const hw = world.arena.w / 2 - m;
  const hh = world.arena.h / 2 - m;
  return { x: Math.max(-hw, Math.min(hw, x)), y: Math.max(-hh, Math.min(hh, y)) };
}

// ── 문지기 ─────────────────────────────────────────────────────────────────

describe('B4 사경 · 오경 우두머리: 문지기', () => {
  it('여섯이 다 등록되고 검사를 지난다', () => {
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

  it('모습은 갤러리의 BOSS_LOOKS 그대로이고, 덧그림 · 띠 · 단계 경계 · 수치가 설계서대로다', () => {
    const ogol = Bosses.get('ogol');
    const gy = Bosses.get('gyeryong');
    expect(ogol.look).toEqual(BOSS_LOOKS.ogol);
    expect(gy.look).toEqual(BOSS_LOOKS.gyeryong);
    for (const id of BOSS_IDS) expect(Bosses.get(id).overlay).toBe(id);
    expect(ogol.bar).toEqual({ paper: P.ink, ink: P.bone, seal: '검', edge: 'shadow' });
    expect(gy.bar).toEqual({ paper: P.paperShade, ink: P.henRust, seal: '용', edge: 'ink' });
    expect(ogol.phases.map((p) => p.until)).toEqual([0.6, 0.25, 0]);
    expect(gy.phases.map((p) => p.until)).toEqual([0.66, 0.33, 0]);
    expect(ogol).toMatchObject({ act: 4, hp: 4600, speed: 130, radius: 36, touch: 8, resist: { shadow: 0.5, moon: 1.3 }, theme: 2 });
    expect(gy).toMatchObject({ act: 5, hp: 5600, speed: 120, radius: 40, touch: 16, resist: { fire: 0.6, frost: 1.3 }, theme: 3 });
    // 조율 5차: 쉬는 틈을 줄였다(1.2–1.8 · 1.0–1.5 · 0.7–1.1 → 아래)
    expect(ogol.phases.map((p) => p.rest)).toEqual([
      [1.0, 1.5],
      [0.8, 1.2],
      [0.5, 0.8],
    ]);
    expect(ogol.phases[2]!.speedMul).toBe(1.2);
    for (const p of ogol.phases) expect(p.move).toEqual({ kind: 'orbit', radius: 240 });
    for (const p of gy.phases) {
      expect(p.rest).toEqual([0.05, 0.05]);
      expect(p.move).toEqual({ kind: 'static' });
    }
    expect(gy.phases.map((p) => p.speedMul ?? 1)).toEqual([1, 1.15, 1.25]);
    // 무늬 목록: 단계 0 은 넷(다섯), 뒤로 갈수록 는다
    const ids = (d: BossDef, k: number): string[] => d.phases[k]!.patterns.map((p) => p.id).sort();
    // 되받기(doebatgi, 조율 4차)는 표에 자리만 둔다(가중치 0.01): 서두른 손일 때만 나온다
    expect(ids(ogol, 0)).toEqual(['batachigi', 'doebatgi', 'hankal', 'neujeunkal', 'sekal']);
    expect(ids(ogol, 1)).toEqual(['baldo', 'batachigi', 'doebatgi', 'geomgi', 'hankal', 'neujeunkal', 'sekal']);
    expect(ids(ogol, 2)).toEqual(['baldo', 'batachigi', 'doebatgi', 'geomgi', 'hankal', 'neujeunkal', 'sekal']);
    for (const ph of ogol.phases) expect(ph.patterns.find((p) => p.id === 'doebatgi')).toMatchObject({ weight: 0.01 });
    expect(ogol.phases[2]!.patterns.find((p) => p.id === 'batachigi')).toMatchObject({ weight: 3, cooldown: 4 });
    expect(ogol.phases[0]!.patterns.find((p) => p.id === 'batachigi')).toMatchObject({ weight: 2, cooldown: 6, range: [0, 1100] });
    const five = ['binulbi', 'bulppumgi', 'dulle', 'garojireugi', 'kkorichaejjik', 'yongureum'];
    expect(ids(gy, 0)).toEqual(five);
    expect(ids(gy, 1)).toEqual([...five, 'olgamaegi'].sort());
    expect(ids(gy, 2)).toEqual([...five, 'olgamaegi'].sort());
    expect(gy.phases[0]!.patterns.find((p) => p.id === 'yongureum')).toMatchObject({ weight: 1, cooldown: 18 });
    expect(gy.phases[2]!.patterns.find((p) => p.id === 'yongureum')).toMatchObject({ weight: 1, cooldown: 14 });
  });

  it('곁닭 둘과 탄 둘의 생김새 · 수치가 설계서대로다. 곁닭은 낟알이 없다', () => {
    const m = Enemies.get('munhasaeng');
    expect(m).toMatchObject({ tier: 'grunt', hp: 60, speed: 110, radius: 14, mass: 1, touch: 8, xp: 0 });
    expect(m.look).toEqual({
      body: 'rooster',
      size: 34,
      palette: { body: P.henBlack, comb: P.cinnabar },
      comb: 'rose',
      tail: 'sickle',
      eye: 'glow',
      beak: 'hook',
      pattern: 'solid',
      extras: [
        { kind: 'wingBlade', color: P.ash },
        { kind: 'bandana', color: P.white },
      ],
      aura: { kind: 'shadow', color: P.inkSoft },
      gait: 0.8,
    });
    expect(m.attacks).toHaveLength(1);
    expect(m.attacks![0]).toMatchObject({ kind: 'script', cooldown: 2.6, range: [90, 240], windup: 0.55, recover: 0.5 });
    const t = Enemies.get('ttari');
    expect(t).toMatchObject({ tier: 'heavy', hp: 60, speed: 360, radius: 30, mass: 1000000, touch: 12, xp: 0, noLeader: true });
    // 땅에 엎드린 몸이다(그림이 뜨지 않는다)
    expect(t.flying).not.toBe(true);
    expect([...(t.immune ?? [])].sort()).toEqual(['freeze', 'slow', 'stun']);
    expect(t.look).toEqual({ body: 'egg', size: 96, palette: { body: P.henRust, mark: P.persimmon }, pattern: 'laced', gait: 0 });
    const cr = Projectiles.get('eb.crescent');
    expect(cr.radius).toBe(40);
    expect(cr.motion).toEqual({ kind: 'linear' });
    expect(cr.look).toMatchObject({ shape: 'blade', color: P.cinnabar });
    const sc = Projectiles.get('eb.scale');
    expect(sc.radius).toBe(10);
    expect(sc.motion).toEqual({ kind: 'linear' });
    expect(sc.look).toMatchObject({ shape: 'shard', color: P.henRust, core: P.persimmon });
  });
});

// ── 탄 ─────────────────────────────────────────────────────────────────────

describe('eb.crescent · eb.scale', () => {
  it('곧게 날아간다(초승달 420, 비늘 190)', () => {
    const { world } = makeTestWorld({ seed: 3 });
    const e = spawnTestEnemy(world, 'munhasaeng', -700, -400);
    const ctx = enemyCtx(world);
    ctx.shoot(e, { proj: 'eb.crescent', x: -400, y: 0, angle: 0, speed: 420, damage: 14 });
    ctx.shoot(e, { proj: 'eb.scale', x: -400, y: 200, angle: 0, speed: 190, damage: 8 });
    const c = shots(world, 'eb.crescent')[0]!;
    const s = shots(world, 'eb.scale')[0]!;
    runTicks(world, sec(1));
    expect(c.x).toBeCloseTo(-400 + 420, -1);
    expect(c.y).toBeCloseTo(0, 3);
    expect(s.x).toBeCloseTo(-400 + 190, -1);
    expect(s.y).toBeCloseTo(200, 3);
  });
});

// ── 오골 ───────────────────────────────────────────────────────────────────

describe('오골: 한 칼씩 길게 보여 주고 벤다', () => {
  it('한 칼: 전조 선(540 · 40)이 1.1초 선 뒤 베고, 등을 보인 틈이 0.9초다', () => {
    const { world, player, boss } = bossWorld('ogol', 4, 3);
    const p = inside(world, boss.x + 320, boss.y);
    pin(player, p.x, p.y);
    force(boss, 'hankal');
    hold(world, player, p.x, p.y, 1);
    expect(boss.anim).toBe('windup');
    const tele = own(world, boss, 'telegraph', 'line');
    expect(tele).toHaveLength(1);
    expect(tele[0]!.shape).toMatchObject({ len: ONE.dist, width: ONE.width });
    expect(tele[0]!.delay).toBeCloseTo(ONE.windup, 5);
    expect(near(tele[0]!.angle, Math.atan2(p.y - boss.y, p.x - boss.x), 0.05)).toBe(true);
    player.iframes = 0;
    const hp0 = player.hp;
    hold(world, player, p.x, p.y, sec(ONE.windup) - 3);
    expect(boss.anim).toBe('windup');
    expect(player.hp).toBe(hp0);
    hold(world, player, p.x, p.y, sec(1), () => boss.anim === 'stun');
    expect(player.hp).toBeLessThan(hp0);
    player.iframes = 1e9;
    expect(boss.anim).toBe('stun');
    const n = hold(world, player, p.x, p.y, sec(3), () => boss.anim !== 'stun');
    expect(n * DT).toBeCloseTo(ONE.gap, 1);
    // 단계 0 에는 벤 자리가 남지 않는다
    expect(own(world, boss, 'ink', 'line')).toHaveLength(0);
  });

  it('늦은 칼: 주홍 선(0.9초) → spark 와 함께 표적의 지금 자리로 선이 다시 놓인다(1.0초) → 벤다 → 틈 0.9초', () => {
    const { world, player, boss } = bossWorld('ogol', 4, 4);
    const p1 = inside(world, boss.x + 300, boss.y);
    pin(player, p1.x, p1.y);
    force(boss, 'neujeunkal');
    hold(world, player, p1.x, p1.y, 1);
    const red = own(world, boss, 'telegraph', 'line');
    expect(red).toHaveLength(1);
    expect(red[0]!.color).toBe(P.cinnabar);
    expect(red[0]!.shape).toMatchObject({ len: 540, width: 40 });
    expect(red[0]!.delay).toBeCloseTo(0.9, 5);
    // 처음 선을 보고 일찍 비켰다
    const p2 = inside(world, boss.x, boss.y + 300);
    const sparks = countFx(world, 'spark');
    const n = hold(world, player, p2.x, p2.y, sec(2), () => own(world, boss, 'telegraph', 'line').some((z) => z.color === null));
    expect(n * DT).toBeCloseTo(0.9, 1);
    expect(countFx(world, 'spark')).toBeGreaterThan(sparks);
    const again = own(world, boss, 'telegraph', 'line').find((z) => z.color === null)!;
    // 다시 놓인 선의 전조(조율 4차: 0.8 → 1.0, 단계 2 는 0.7 → 0.85. 길어지기만 했다)
    expect(LATE.windup).toBeGreaterThanOrEqual(0.8);
    expect(LATE.windup2).toBeGreaterThanOrEqual(0.7);
    expect(again.delay).toBeCloseTo(LATE.windup, 5);
    expect(near(again.angle, Math.atan2(p2.y - boss.y, p2.x - boss.x), 0.05)).toBe(true);
    hold(world, player, p2.x, p2.y, sec(2), () => boss.anim === 'stun');
    expect(boss.anim).toBe('stun');
  });

  it('세 칼: 부채꼴 둘(둘째는 +0.8) → 0.7초 멈춤 → 다시 겨눠 찌른다(480 · 36) → 틈 0.8초', () => {
    const { world, player, boss } = bossWorld('ogol', 4, 5);
    const p = inside(world, boss.x + 160, boss.y);
    pin(player, p.x, p.y);
    force(boss, 'sekal');
    hold(world, player, p.x, p.y, 1);
    const c1 = own(world, boss, 'slam', 'cone');
    expect(c1).toHaveLength(1);
    expect(c1[0]!.shape).toMatchObject({ r: THREE.r, arc: THREE.arc });
    expect(c1[0]!.delay).toBeCloseTo(THREE.delay, 5);
    const a1 = c1[0]!.angle;
    hold(world, player, p.x, p.y, sec(1), () => own(world, boss, 'slam', 'cone').some((z) => z.id !== c1[0]!.id));
    const c2 = own(world, boss, 'slam', 'cone').find((z) => z.id !== c1[0]!.id)!;
    expect(c2.delay).toBeCloseTo(THREE.next, 5);
    expect(wrap(c2.angle - a1)).toBeCloseTo(THREE.turn, 5);
    // 멈춤: 찌르기의 선은 0.45 + 0.7 초 뒤에 선다
    const n = hold(world, player, p.x, p.y, sec(3), () => own(world, boss, 'telegraph', 'line').length > 0);
    expect(n * DT).toBeCloseTo(THREE.next + THREE.pause, 1);
    const thrust = own(world, boss, 'telegraph', 'line')[0]!;
    expect(thrust.shape).toMatchObject({ len: THRUST.dist, width: THRUST.width });
    expect(thrust.delay).toBeCloseTo(THRUST.windup, 5);
    hold(world, player, p.x, p.y, sec(2), () => boss.anim === 'stun');
    const m = hold(world, player, p.x, p.y, sec(3), () => boss.anim !== 'stun');
    expect(m * DT).toBeCloseTo(THRUST.gap, 1);
  });
});

describe('오골: 받아치기', () => {
  function stance(seed: number): { world: World; player: Player; boss: Enemy; front: { x: number; y: number } } {
    const { world, player, boss } = bossWorld('ogol', 4, seed);
    const front = inside(world, boss.x + 300, boss.y);
    pin(player, front.x, front.y);
    force(boss, 'batachigi');
    hold(world, player, front.x, front.y, sec(STANCE.draw) + 2);
    return { world, player, boss, front };
  }

  it('먹 부채꼴(640 · 1.6 · inkSoft)이 0.45초에 그려지고, 칼 앞에서 친 피해는 0 · 옆과 뒤에서 친 피해는 그대로 든다', () => {
    const { world, player, boss, front } = stance(9);
    const z = own(world, boss, 'ink', 'cone');
    expect(z).toHaveLength(1);
    expect(z[0]!.shape).toMatchObject({ r: STANCE.r, arc: STANCE.arc });
    expect(z[0]!.color).toBe(P.inkSoft);
    expect(z[0]!.delay).toBeCloseTo(STANCE.draw, 5);
    expect(z[0]!.duration).toBeCloseTo(STANCE.hold, 5);
    expect(stanceZone(boss, world)).not.toBeNull();
    expect(boss.anim).toBe('windup');
    const hp0 = boss.hp;
    const sparks = countFx(world, 'spark');
    playerCtx(player).hit(boss, { damage: 40, raw: true });
    expect(boss.hp).toBe(hp0);
    expect(countFx(world, 'spark')).toBeGreaterThan(sparks);
    // 칼 옆
    pin(player, boss.x, boss.y + 300);
    playerCtx(player).hit(boss, { damage: 40, raw: true });
    expect(boss.hp).toBeLessThan(hp0);
    const hp1 = boss.hp;
    // 등 뒤
    pin(player, boss.x - 300, boss.y);
    playerCtx(player).hit(boss, { damage: 40, raw: true });
    expect(boss.hp).toBeLessThan(hp1);
    pin(player, front.x, front.y);
  });

  it('자세가 끝날 때 표적이 칼 앞이면 「서둘렀다.」 + 표적까지 + 160 을 받아친다', () => {
    const { world, player, boss, front } = stance(10);
    const n = hold(world, player, front.x, front.y, sec(3), () => own(world, boss, 'telegraph', 'line').length > 0);
    expect(n * DT).toBeCloseTo(STANCE.hold, 1);
    expect(barkOf(boss)).toBe('서둘렀다.');
    const line = own(world, boss, 'telegraph', 'line')[0]!;
    const d = Math.hypot(front.x - boss.x, front.y - boss.y);
    expect(line.shape).toMatchObject({ width: 44 });
    expect(line.shape.kind === 'line' ? line.shape.len : 0).toBeCloseTo(d + 160, 0);
    expect(line.delay).toBeCloseTo(0.45, 5);
  });

  it('칼 앞을 벗어나 있으면 등을 잡힌다: hurt 1.2초, 받아치지 않는다', () => {
    const { world, player, boss } = stance(11);
    const side = inside(world, boss.x - 40, boss.y + 300);
    const w = hold(world, player, side.x, side.y, sec(3), () => boss.anim === 'hurt');
    expect(w * DT).toBeCloseTo(STANCE.hold, 1);
    expect(barkOf(boss)).not.toBe('서둘렀다.');
    const n = hold(world, player, side.x, side.y, sec(3), () => boss.anim !== 'hurt');
    expect(n * DT).toBeCloseTo(1.2, 1);
    expect(own(world, boss, 'telegraph', 'line')).toHaveLength(0);
  });
});

describe('오골: 단계 1 — 문하생 서열 · 발도 · 검기', () => {
  it('칼을 꽂고(stun → hurt) 문하생 셋이 들어온다. 맏제자만 싸우고 둘은 제 자리에 앉는다', () => {
    const { world, player, boss } = bossWorld('ogol', 4, 12);
    const { anims, barks } = toPhase(world, boss, 1);
    expect(anims).toContain('stun');
    expect(anims).toContain('hurt');
    expect(barks.has('차례를 지켜라.')).toBe(true);
    const ms = alive(world, 'munhasaeng');
    expect(ms).toHaveLength(3);
    expect(new Set(ms.map((e) => e.flockId)).size).toBe(1);
    const lead = ms.filter((e) => e.leader);
    expect(lead).toHaveLength(1);
    // 밤손님은 한가운데. 앉은 둘은 벽 쪽 제 자리에서 idle
    hold(world, player, 0, 0, sec(3));
    for (const e of ms.filter((m) => !m.leader)) {
      const s = seatAt(world, e.rank);
      expect(Math.hypot(e.x - s.x, e.y - s.y), `rank ${e.rank}`).toBeLessThan(12);
      expect(e.anim).toBe('idle');
    }
    // 앉은 제자를 건드리면 일어나 덤빈다(세지지는 않는다)
    const sitter = ms.find((m) => !m.leader)!;
    const hp0 = sitter.maxHp;
    playerCtx(player).hit(sitter, { damage: 1, raw: true });
    expect(sitter.data[MH.hit]).toBe(1);
    const s0 = seatAt(world, sitter.rank);
    hold(world, player, 0, 0, sec(1.5));
    expect(Math.hypot(sitter.x - s0.x, sitter.y - s0.y)).toBeGreaterThan(40);
    expect(sitter.maxHp).toBe(hp0);
  });

  it('맏제자가 쓰러지면 다음 제자가 물려받아(체력 ×1.5) 일어난다', () => {
    const { world, player, boss } = bossWorld('ogol', 4, 13);
    toPhase(world, boss, 1);
    hold(world, player, 0, 0, sec(2));
    const ms = alive(world, 'munhasaeng');
    const base = ms[0]!.maxHp;
    smash(player, ms.find((m) => m.leader)!);
    hold(world, player, 0, 0, sec(3));
    const left = alive(world, 'munhasaeng');
    expect(left).toHaveLength(2);
    const heir = left.filter((m) => m.leader);
    expect(heir).toHaveLength(1);
    // 엔진의 물려받기: 체력 ×1.5 에 수식어 하나(수식어가 체력을 더 올릴 수도 있다)
    expect(heir[0]!.maxHp).toBeGreaterThanOrEqual(base * 1.5 - 1e-6);
    // 물려받은 제자는 자리를 떠나 싸우고, 남은 하나는 앉아 있다
    const other = left.find((m) => !m.leader)!;
    const s = seatAt(world, other.rank);
    expect(Math.hypot(other.x - s.x, other.y - s.y)).toBeLessThan(12);
  });

  it('문하생의 베기: 전조 선(260 · 30)을 깔고 그 선을 따라 260 을 간다', () => {
    const { world, player } = makeTestWorld({ seed: 21 });
    player.iframes = 1e9;
    const e = spawnTestEnemy(world, 'munhasaeng', 0, 0);
    hold(world, player, 180, 0, sec(4), () => e.anim === 'windup');
    expect(e.anim).toBe('windup');
    const line = zonesOf(world, 'telegraph', 'line').filter((z) => z.ownerId === e.id);
    expect(line).toHaveLength(1);
    expect(line[0]!.shape).toMatchObject({ len: CUT.len, width: CUT.width });
    const x0 = e.x;
    const y0 = e.y;
    hold(world, player, 180, 0, sec(CUT.windup + CUT.len / CUT.speed + 0.3));
    expect(Math.hypot(e.x - x0, e.y - y0)).toBeGreaterThan(CUT.len - 30);
  });

  it('발도: 넓은 선(1200 · 70) 1.0초 → 좁은 선(44) 1.5초 → 벤다 → 0.5초 뒤 수직 흉터 셋 → 무릎 1.4초', () => {
    const { world, player, boss } = bossWorld('ogol', 4, 14);
    toPhase(world, boss, 1);
    const p = inside(world, boss.x + 600, boss.y);
    pin(player, p.x, p.y);
    force(boss, 'baldo');
    hold(world, player, p.x, p.y, 1);
    const lines = own(world, boss, 'telegraph', 'line');
    const wide = lines.filter((z) => z.shape.kind === 'line' && z.shape.width === DRAW.wide);
    expect(wide).toHaveLength(1);
    expect(wide[0]!.shape).toMatchObject({ len: DRAW.dist, width: DRAW.wide });
    expect(wide[0]!.delay).toBeCloseTo(DRAW.first, 5);
    const a = wide[0]!.angle;
    // 조율 5차(단계 DRAW.wallFrom 부터): 넓은 선과 함께 칼바람 벽이 지날 줄 둘(주사)을 긋고, 넓은 선이 끝날 때 벽이 나간다
    expect(DRAW.wallFrom).toBe(1);
    const lanes = lines.filter((z) => z.shape.kind === 'line' && z.shape.len === WALL.lane);
    expect(lanes.length).toBeGreaterThanOrEqual(1);
    expect(lanes.length).toBeLessThanOrEqual(2);
    for (const z of lanes) {
      expect(z.color).toBe(P.cinnabar);
      expect(z.delay).toBeCloseTo(DRAW.first, 5);
      expect(near(z.angle, a, 1e-6)).toBe(true);
    }
    let walled = -1;
    hold(world, player, p.x, p.y, sec(2), () => {
      if (shots(world, 'eb.crescent').length > 0) walled = world.time;
      return walled >= 0;
    });
    expect(shots(world, 'eb.crescent')).toHaveLength(WALL.count - WALL.gap);
    const n = hold(world, player, p.x, p.y, sec(2), () => own(world, boss, 'telegraph', 'line').some((z) => z.shape.kind === 'line' && z.shape.width === DRAW.width));
    expect(n * DT).toBeLessThanOrEqual(2 * DT);
    const narrow = own(world, boss, 'telegraph', 'line').find((z) => z.shape.kind === 'line' && z.shape.width === DRAW.width)!;
    expect(narrow.delay).toBeCloseTo(DRAW.windup, 5);
    expect(near(narrow.angle, a, 1e-6)).toBe(true);
    hold(world, player, p.x, p.y, sec(4), () => own(world, boss, 'ink', 'line').length >= 3);
    const scars = own(world, boss, 'ink', 'line');
    expect(scars).toHaveLength(3);
    for (const z of scars) {
      expect(z.shape).toMatchObject({ len: SCARS.len, width: SCARS.width });
      expect(z.delay).toBeCloseTo(SCARS.delay, 5);
      expect(near(z.angle, a + Math.PI / 2, 1e-6)).toBe(true);
    }
    expect(boss.anim).toBe('stun');
    const m = hold(world, player, p.x, p.y, sec(3), () => boss.anim !== 'stun');
    expect(m * DT).toBeCloseTo(SCARS.gap, 1);
  });

  it('검기: 칼날개를 들고(0.9초) 칼바람 둘 — 단계 1 부터 하나가 셋으로 갈라진다. 단계 2 는 셋 + 줄을 그은 칼바람 벽', () => {
    const { world, player, boss } = bossWorld('ogol', 4, 15);
    toPhase(world, boss, 1);
    const count = (): number => {
      const seen = new Set<number>();
      const p = inside(world, boss.x + 500, boss.y + 100);
      pin(player, p.x, p.y);
      // 단계를 건너뛰며 깎인 체력을 서두른 손으로 읽지 않게 시계를 지금에 맞춘다
      boss.data.og_rh = boss.hp;
      boss.data.og_rt = world.time;
      force(boss, 'geomgi');
      hold(world, player, p.x, p.y, sec(5), () => {
        for (const s of shots(world, 'eb.crescent')) seen.add(s.id);
        return runOf(boss).mode !== M_PATTERN;
      });
      return seen.size;
    };
    expect(count()).toBe(2 * 3);
    toPhase(world, boss, 2);
    expect(count()).toBe(3 * 3 + (WALL.count - WALL.gap));
  });

  it('서두른 손(조율 5차): 1초에 최대 체력의 1.8% 넘게 깎이면 「서둘렀다.」 → 벽이 지날 줄과 빈자리를 먼저 긋고(0.8초) 칼바람 벽(아홉 자리에 하나 빈다) 셋 → 빈자리 베기', () => {
    const { world, player, boss } = bossWorld('ogol', 4, 17);
    const p = inside(world, boss.x + 420, boss.y);
    pin(player, p.x, p.y);
    expect(HASTE.rate).toBe(0.018);
    expect(HASTE).toMatchObject({ rest: 4, chain: 2 });
    expect(HASTE.walls).toEqual([3, 3, 4]);
    // 전조는 줄이지 않는다(조율 4차 0.5초 → 0.8초)
    expect(WALL.raise).toBeGreaterThanOrEqual(0.8);
    // 지난번 고를 때보다 3초 사이에 체력의 9% 가 깎였다
    boss.data.og_rh = boss.hp + boss.maxHp * 0.09;
    boss.data.og_rt = world.time - 3;
    force(boss, 'hankal');
    const seen = new Map<number, { x: number; y: number; t: number }>();
    let raised = false;
    let lanes: SimZone[] = [];
    let laneAt = Infinity;
    let cutLine = false;
    let bark: string | null = null;
    hold(world, player, p.x, p.y, sec(4.5), () => {
      if (boss.anim === 'windup') raised = true;
      bark ??= barkOf(boss);
      if (lanes.length === 0) {
        lanes = own(world, boss, 'telegraph', 'line').filter((z) => z.shape.kind === 'line' && z.shape.len === WALL.lane);
        if (lanes.length > 0) laneAt = world.time;
      }
      for (const s of shots(world, 'eb.crescent')) if (!seen.has(s.id)) seen.set(s.id, { x: s.x, y: s.y, t: world.time });
      if (seen.size >= HASTE.walls[0] * (WALL.count - WALL.gap) && own(world, boss, 'telegraph', 'line').some((z) => z.shape.kind === 'line' && z.shape.width === GAP_CUT.width)) cutLine = true;
      return false;
    });
    expect(bark).toBe('서둘렀다.');
    expect(raised).toBe(true);
    // 줄 둘(빈자리 양쪽 묶음, 주사): 벽보다 raise 초 먼저 선다
    expect(lanes.length).toBeGreaterThanOrEqual(1);
    for (const z of lanes) {
      expect(z.color).toBe(P.cinnabar);
      expect(z.delay).toBeCloseTo(WALL.raise, 5);
    }
    const first = Math.min(...[...seen.values()].map((v) => v.t));
    expect(first - laneAt).toBeGreaterThanOrEqual(WALL.raise - 2 * DT);
    // 첫 벽의 초승달은 모두 줄 안에서 나간다(빈자리에는 줄도 초승달도 없다)
    const wall1 = [...seen.values()].filter((v) => v.t - first < DT / 2);
    expect(wall1).toHaveLength(WALL.count - WALL.gap);
    for (const v of wall1) {
      const inLane = lanes.some((z) => {
        if (z.shape.kind !== 'line') return false;
        const side = -(v.x - z.x) * Math.sin(z.angle) + (v.y - z.y) * Math.cos(z.angle);
        return Math.abs(side) <= z.shape.width / 2;
      });
      expect(inLane).toBe(true);
    }
    // 벽 셋(단계 0): 한 벽에 아홉 자리 가운데 하나가 빈다. 그다음 빈자리 베기의 전조 선
    expect(seen.size).toBe(HASTE.walls[0] * (WALL.count - WALL.gap));
    expect(cutLine).toBe(true);
    // 같은 걸 천천히 깎으면(3초에 3%) 하던 차례대로 간다
    const w2 = bossWorld('ogol', 4, 17);
    const p2 = inside(w2.world, w2.boss.x + 420, w2.boss.y);
    pin(w2.player, p2.x, p2.y);
    w2.boss.data.og_rh = w2.boss.hp + w2.boss.maxHp * 0.03;
    w2.boss.data.og_rt = w2.world.time - 3;
    force(w2.boss, 'hankal');
    const seen2 = new Set<number>();
    hold(w2.world, w2.player, p2.x, p2.y, sec(2.5), () => {
      for (const s of shots(w2.world, 'eb.crescent')) seen2.add(s.id);
      return false;
    });
    expect(seen2.size).toBe(0);
  });
});

describe('오골: 단계 2 — 눈가리개를 푼다', () => {
  it('「이제 보고 벤다.」 → 첫 무늬는 발도. 한 칼 · 늦은 칼 · 발도의 선만 먹 자국(2.5초 · 5)으로 남는다', () => {
    const { world, player, boss } = bossWorld('ogol', 4, 16);
    toPhase(world, boss, 1);
    const { anims, barks } = toPhase(world, boss, 2);
    expect(barks.has('이제 보고 벤다.')).toBe(true);
    expect(anims).toContain('hurt');
    // 첫 무늬: 넓은 선
    const p = inside(world, boss.x + 600, boss.y);
    const n = hold(world, player, p.x, p.y, sec(3), () => own(world, boss, 'telegraph', 'line').length > 0);
    expect(n).toBeLessThan(sec(3));
    expect(own(world, boss, 'telegraph', 'line')[0]!.shape).toMatchObject({ width: DRAW.wide });
    hold(world, player, p.x, p.y, sec(8), () => runOf(boss).mode === M_REST);
    // 한 칼: 전조 0.9초, 지나온 선이 남는다
    for (const z of world.zones) z.dead = true;
    const q = inside(world, boss.x + 320, boss.y);
    pin(player, q.x, q.y);
    force(boss, 'hankal');
    hold(world, player, q.x, q.y, 1);
    expect(own(world, boss, 'telegraph', 'line')[0]!.delay).toBeCloseTo(ONE.windup2, 5);
    hold(world, player, q.x, q.y, sec(2), () => own(world, boss, 'ink', 'line').length > 0);
    const scar = own(world, boss, 'ink', 'line');
    expect(scar).toHaveLength(1);
    expect(scar[0]!.duration).toBeCloseTo(SCAR_LINE.duration, 5);
    hold(world, player, q.x, q.y, sec(2), () => runOf(boss).mode === M_REST);
    // 세 칼의 찌르기는 남기지 않는다
    for (const z of world.zones) z.dead = true;
    const r = inside(world, boss.x + 160, boss.y);
    pin(player, r.x, r.y);
    force(boss, 'sekal');
    hold(world, player, r.x, r.y, sec(4), () => runOf(boss).mode === M_REST);
    expect(own(world, boss, 'ink', 'line')).toHaveLength(0);
    // 자세는 1.1초
    force(boss, 'batachigi');
    hold(world, player, r.x, r.y, 2);
    expect(own(world, boss, 'ink', 'cone')[0]!.duration).toBeCloseTo(STANCE.hold2, 5);
  });

  it('쓰러짐: 칼을 꽂고 기댔다가(hurt) 눕는다(stun). 앉아 있던 문하생도 고개를 숙인다', () => {
    const { world, player, boss } = bossWorld('ogol', 4, 17);
    toPhase(world, boss, 1);
    hold(world, player, 0, 0, sec(2));
    toPhase(world, boss, 2);
    const ms = alive(world, 'munhasaeng');
    expect(ms.length).toBeGreaterThan(0);
    smash(player, boss);
    hold(world, player, 0, 0, 3);
    expect(boss.anim).toBe('hurt');
    hold(world, player, 0, 0, sec(0.5));
    for (const m of ms) expect(m.anim).toBe('hurt');
    hold(world, player, 0, 0, sec(0.7));
    expect(boss.anim).toBe('stun');
    hold(world, player, 0, 0, sec(4), () => boss.dead);
    expect(boss.dead).toBe(true);
  });
});

// ── 계룡 ───────────────────────────────────────────────────────────────────

describe('계룡: 똬리', () => {
  it('둘레 길에 들어가 마디 스물넷이 머리 뒤 76 + 62k 에 돋고, 조인 땅 네 장을 전조 1.5초로 처음 깐다', () => {
    const { world, player, boss } = bossWorld('gyeryong', 5, 3);
    hold(world, player, 0, 0, 1);
    const segs = segments(world);
    expect(segs).toHaveLength(BODY.count);
    expect(segs.map((e) => e.data[TT.k]).sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual([...Array(BODY.count).keys()]);
    for (const e of segs) {
      const p = pathAt(boss, segDist(e.data[TT.k] ?? 0));
      expect(Math.hypot(e.x - p.x, e.y - p.y), `마디 ${e.data[TT.k]}`).toBeLessThan(30);
    }
    expect(boss.data[D.I]).toBe(LOOP.start);
    const band = zonesOf(world, 'shadow', 'rect');
    expect(band).toHaveLength(4);
    for (const z of band) {
      expect(z.ownerId).not.toBe(boss.id);
      expect(z.delay).toBeCloseTo(BAND.first, 5);
    }
    const T = LOOP.start - BAND.inner;
    const top = band.find((z) => z.y < -world.arena.h / 2 + T)!;
    expect(top.shape).toMatchObject({ w: world.arena.w, h: T });
  });

  it.each([4, 5, 6])('조인 땅은 무늬 사이의 쉼에도 끊기지 않고 1초마다 이어 깔린다 (씨앗 %i)', (seed) => {
    const { world, player, boss } = bossWorld('gyeryong', 5, seed);
    // 울음은 I 를 바꾸므로(새 띠는 일부러 1.5초 비운다) 이 시험에서는 빼 둔다
    const r = runOf(boss);
    const crow = r.def.phases[0]!.patterns.findIndex((p) => p.id === 'yongureum');
    const wall = { x: 0, y: -world.arena.h / 2 + 10 };
    hold(world, player, 0, 0, sec(BAND.first) + 1);
    let gaps = 0;
    let twice = 0;
    const laid = new Set<number>();
    hold(world, player, 0, 0, sec(24), () => {
      r.cds[crow] = 999;
      let on = 0;
      for (const z of zonesOf(world, 'shadow', 'rect')) {
        laid.add(z.id);
        if (z.age < z.delay || z.shape.kind !== 'rect') continue;
        if (Math.abs(wall.y - z.y) <= z.shape.h / 2 && Math.abs(wall.x - z.x) <= z.shape.w / 2) on++;
      }
      if (on === 0) gaps++;
      if (on > 1) twice++;
      return false;
    });
    // 비는 틱도, 두 장이 겹쳐 두 번 긁는 틱도 없다
    expect(gaps).toBe(0);
    expect(twice).toBe(0);
    // 1초에 네 장
    expect(laid.size).toBeGreaterThanOrEqual(4 * 23);
    expect(laid.size).toBeLessThanOrEqual(4 * 26);
  });

  it('쉼마다 머리가 둘레 길을 시곗바늘 반대로 240 으로 돈다', () => {
    const { world, player, boss } = bossWorld('gyeryong', 5, 5);
    force(boss, 'dulle');
    hold(world, player, 0, 0, 2);
    const lp = loopOf(world.arena, LOOP.start);
    const s0 = nearestS(lp, boss.x, boss.y);
    const x0 = boss.x;
    const y0 = boss.y;
    hold(world, player, 0, 0, sec(0.8));
    const s1 = nearestS(lp, boss.x, boss.y);
    const ds = ((s1 - s0 + lp.L * 1.5) % lp.L) - lp.L / 2;
    expect(ds).toBeGreaterThan(0);
    expect(Math.hypot(boss.x - x0, boss.y - y0) / 0.8).toBeGreaterThan(240 * 0.8);
    expect(Math.hypot(boss.x - x0, boss.y - y0) / 0.8).toBeLessThan(240 * 1.15);
    const on = loopAt(lp, s1);
    expect(Math.hypot(boss.x - on.x, boss.y - on.y)).toBeLessThan(30);
  });

  it('마디는 나는 닭이라 다리를 접고(fly) 떠 있고, 끊기면 그 자리가 빈다(뒤의 마디는 제 번호 자리에 남는다)', () => {
    const { world, player, boss } = bossWorld('gyeryong', 5, 6);
    // 마지막 마디는 enter 가 끝날 즈음 돋아 0.6초 동안 땅에서 솟는다
    hold(world, player, 0, 0, sec(0.8));
    const segs = segments(world);
    for (const e of segs) expect(['idle', 'windup', 'attack']).toContain(e.anim);
    const cut = segs.find((e) => e.data[TT.k] === 8)!;
    smash(player, cut);
    force(boss, 'dulle');
    hold(world, player, 0, 0, sec(1));
    const left = segments(world);
    expect(left).toHaveLength(BODY.count - 1);
    expect(left.some((e) => e.data[TT.k] === 8)).toBe(false);
    const nine = left.find((e) => e.data[TT.k] === 9)!;
    const p = pathAt(boss, segDist(9));
    expect(Math.hypot(nine.x - p.x, nine.y - p.y)).toBeLessThan(30);
  });
});

describe('계룡: 무늬', () => {
  it('불 뿜기: windup 0.7초 → 부채꼴 불(560 · 0.8 · 전조 0.8). 단계 1 은 셋, 단계 2 는 넷을 0.45 씩 민다', () => {
    const { world, player, boss } = bossWorld('gyeryong', 5, 7);
    const fire = (): number[] => {
      for (const z of world.zones) z.dead = true;
      force(boss, 'bulppumgi');
      hold(world, player, 0, 0, 2);
      expect(boss.anim).toBe('windup');
      const n = hold(world, player, 0, 0, sec(2), () => own(world, boss, 'fire', 'cone').length > 0);
      expect(n * DT).toBeCloseTo(FIRE.windup, 1);
      const angles: number[] = [];
      const seen = new Set<number>();
      hold(world, player, 0, 0, sec(2), () => {
        for (const z of own(world, boss, 'fire', 'cone')) {
          if (seen.has(z.id)) continue;
          seen.add(z.id);
          expect(z.shape).toMatchObject({ r: FIRE.r, arc: FIRE.arc });
          expect(z.delay).toBeCloseTo(FIRE.delay, 5);
          angles.push(z.angle);
        }
        return false;
      });
      hold(world, player, 0, 0, sec(3), () => runOf(boss).mode === M_REST);
      return angles;
    };
    expect(fire()).toHaveLength(1);
    toPhase(world, boss, 1);
    const a1 = fire();
    expect(a1).toHaveLength(3);
    expect(Math.abs(wrap(a1[1]! - a1[0]!))).toBeCloseTo(FIRE.sweep, 5);
    expect(wrap(a1[2]! - a1[1]!)).toBeCloseTo(wrap(a1[1]! - a1[0]!), 5);
    toPhase(world, boss, 2);
    expect(fire()).toHaveLength(4);
  });

  it('비늘 비: 짝수 마디가 0.5초, 홀수 마디가 1.2초에 한가운데로 한 발씩. 단계 2 는 표적을 겨눈다', () => {
    const { world, player, boss } = bossWorld('gyeryong', 5, 8);
    const rain = (px: number, py: number): Array<{ t: number; p: Projectile; from: { x: number; y: number } }> => {
      const out: Array<{ t: number; p: Projectile; from: { x: number; y: number } }> = [];
      const seen = new Set<number>();
      const t0 = world.time;
      pin(player, px, py);
      force(boss, 'binulbi');
      hold(world, player, px, py, sec(1.6), () => {
        for (const p of shots(world, 'eb.scale')) {
          if (seen.has(p.id)) continue;
          seen.add(p.id);
          out.push({ t: world.time - t0, p, from: { x: p.x, y: p.y } });
        }
        return false;
      });
      return out;
    };
    const r0 = rain(0, 300);
    expect(r0).toHaveLength(BODY.count);
    expect(r0.filter((s) => s.t < 0.6 + 1e-6)).toHaveLength(BODY.count / 2);
    for (const s of r0) expect(s.t < 0.6 ? Math.abs(s.t - 0.5) : Math.abs(s.t - 1.2)).toBeLessThan(0.05);
    // 한가운데로
    for (const s of r0) expect(near(s.p.angle, Math.atan2(-s.from.y, -s.from.x), 0.1)).toBe(true);
    hold(world, player, 0, 300, sec(3), () => runOf(boss).mode === M_REST);
    toPhase(world, boss, 1);
    toPhase(world, boss, 2);
    const px = 300;
    const py = 200;
    const r2 = rain(px, py);
    expect(r2.length).toBe(BODY.count);
    for (const s of r2) expect(near(s.p.angle, Math.atan2(py - s.from.y, px - s.from.x), 0.15 + 0.1)).toBe(true);
  });

  it('꼬리 채찍: 꼬리에서 표적 쪽으로 선 셋(−0.3 / 0 / +0.3 · 650 · 56 · 전조 0.8), 단계 2 는 다섯', () => {
    const { world, player, boss } = bossWorld('gyeryong', 5, 9);
    hold(world, player, 0, 0, sec(0.8));
    const whip = (): number[] => {
      for (const z of world.zones) z.dead = true;
      const tail = tailOf(world)!;
      const p = inside(world, tail.x * 0.6, tail.y * 0.6, 200);
      pin(player, p.x, p.y);
      force(boss, 'kkorichaejjik');
      hold(world, player, p.x, p.y, 1);
      const lines = own(world, boss, 'slam', 'line');
      for (const z of lines) {
        expect(z.shape).toMatchObject({ len: WHIP.len, width: WHIP.width });
        expect(z.delay).toBeCloseTo(WHIP.delay, 5);
        expect(Math.hypot(z.x - tail.x, z.y - tail.y)).toBeLessThan(1);
      }
      const mid = Math.atan2(p.y - tail.y, p.x - tail.x);
      hold(world, player, p.x, p.y, 2);
      expect(tail.anim).toBe('windup');
      hold(world, player, p.x, p.y, sec(3), () => runOf(boss).mode === M_REST);
      return lines.map((z) => wrap(z.angle - mid)).sort((a, b) => a - b);
    };
    const w0 = whip();
    expect(w0).toHaveLength(3);
    w0.forEach((a, i) => expect(a).toBeCloseTo([-0.3, 0, 0.3][i]!, 3));
    toPhase(world, boss, 1);
    toPhase(world, boss, 2);
    const w2 = whip();
    expect(w2).toHaveLength(5);
    w2.forEach((a, i) => expect(a).toBeCloseTo([-0.6, -0.3, 0, 0.3, 0.6][i]!, 3));
  });

  it('가로지르기: 표적을 지나 맞은편 둘레 길까지 간다(선 90). 제 몸(번호 5 이상)을 물면 끊고 「꼬리가 왜 거기 있나.」 + 틈 2.0초', () => {
    const { world, player, boss } = bossWorld('gyeryong', 5, 10);
    force(boss, 'garojireugi');
    hold(world, player, 0, 0, 1);
    const line = own(world, boss, 'telegraph', 'line')[0]!;
    expect(line.shape).toMatchObject({ width: CROSS.width });
    expect(line.delay).toBeCloseTo(CROSS.windup, 5);
    const x0 = boss.x;
    const y0 = boss.y;
    hold(world, player, 0, 0, sec(5), () => boss.anim === 'attack');
    hold(world, player, 0, 0, sec(5), () => boss.anim !== 'attack');
    // 물지 않았다: 한가운데를 지나 맞은편까지
    expect(barkOf(boss)).not.toBe('꼬리가 왜 거기 있나.');
    expect(Math.hypot(boss.x - x0, boss.y - y0)).toBeGreaterThan(Math.min(world.arena.w, world.arena.h) / 2);
    hold(world, player, 0, 0, sec(3), () => runOf(boss).mode === M_REST);
    // 이번에는 마디 하나를 돌진 앞에 끼운다
    force(boss, 'garojireugi');
    const k10 = segments(world).find((e) => e.data[TT.k] === 10)!;
    let bitAt = -1;
    hold(world, player, 0, 0, sec(5), () => {
      if (boss.anim === 'attack' && bitAt < 0) {
        const a = Math.atan2(-boss.y, -boss.x);
        k10.x = boss.x + Math.cos(a) * 50;
        k10.y = boss.y + Math.sin(a) * 50;
      }
      if (barkOf(boss) === '꼬리가 왜 거기 있나.' && bitAt < 0) bitAt = world.time;
      return bitAt >= 0;
    });
    expect(bitAt).toBeGreaterThan(0);
    expect(boss.anim).toBe('stun');
    const n = hold(world, player, 0, 0, sec(4), () => boss.anim !== 'stun');
    expect(n * DT).toBeCloseTo(2.0, 1);
  });

  it('번호 4 아래의 마디는 물지 않는다(목 바로 뒤는 늘 붙어 있다)', () => {
    const { world, player, boss } = bossWorld('gyeryong', 5, 11);
    force(boss, 'garojireugi');
    const k3 = segments(world).find((e) => e.data[TT.k] === 3)!;
    let bit = false;
    hold(world, player, 0, 0, sec(5), () => {
      if (boss.anim === 'attack') {
        const a = Math.atan2(-boss.y, -boss.x);
        k3.x = boss.x + Math.cos(a) * 50;
        k3.y = boss.y + Math.sin(a) * 50;
      }
      if (barkOf(boss) === '꼬리가 왜 거기 있나.') bit = true;
      return runOf(boss).mode === M_REST;
    });
    expect(bit).toBe(false);
  });

  it('용울음: 다 울면 I +120 + 「한 칸 더 조인다.」, 3.0초에 꼬리 채찍. 끊기면 그 틱에 I −120 + 「목에 비늘이 걸렸다.」 + 틈', () => {
    const { world, player, boss } = bossWorld('gyeryong', 5, 12);
    const tail = tailOf(world)!;
    const p = inside(world, tail.x * 0.7, tail.y * 0.7, 200);
    pin(player, p.x, p.y);
    force(boss, 'yongureum');
    hold(world, player, p.x, p.y, 2);
    expect(barkOf(boss)).toBe('감아라.');
    expect(boss.anim).toBe('crow');
    const n = hold(world, player, p.x, p.y, sec(5), () => own(world, boss, 'slam', 'line').length > 0);
    expect(n * DT).toBeCloseTo(3.0, 1);
    expect(own(world, boss, 'slam', 'line')).toHaveLength(3);
    hold(world, player, p.x, p.y, sec(6), () => barkOf(boss) === '한 칸 더 조인다.');
    expect(boss.data[D.I]).toBe(LOOP.start + LOOP.crow);
    // 새 띠는 전조 1.5초
    hold(world, player, p.x, p.y, 2);
    expect(zonesOf(world, 'shadow', 'rect').some((z) => Math.abs(z.delay - BAND.first) < 1e-6)).toBe(true);
    hold(world, player, p.x, p.y, sec(3), () => runOf(boss).mode === M_REST);
    // 이번에는 끊는다
    force(boss, 'yongureum');
    hold(world, player, p.x, p.y, sec(1));
    expect(boss.anim).toBe('crow');
    playerCtx(player).hit(boss, { damage: boss.maxHp * 0.05, raw: true });
    hold(world, player, p.x, p.y, 1);
    expect(boss.anim).toBe('stun');
    expect(barkOf(boss)).toBe('목에 비늘이 걸렸다.');
    expect(boss.data[D.I]).toBe(LOOP.start);
    // 엔진의 1.4초 + 틈 1.2초
    const m = hold(world, player, p.x, p.y, sec(4), () => boss.anim !== 'stun');
    expect(m * DT).toBeCloseTo(2.6, 1);
  });

  it('I 는 160 아래로도, min(W, H)/2 − 300 위로도 가지 않는다', () => {
    const { world, player, boss } = bossWorld('gyeryong', 5, 13);
    const top = iMax(world.arena);
    expect(top).toBeCloseTo(Math.min(world.arena.w, world.arena.h) / 2 - 300, 5);
    boss.data[D.I] = top;
    force(boss, 'yongureum');
    hold(world, player, 0, 0, sec(9), () => barkOf(boss) === '한 칸 더 조인다.');
    expect(boss.data[D.I]).toBe(top);
  });

  it('옭아매기(단계 1 첫 무늬): 고리 전조(330 · 60) → 한 바퀴(5.2초) → 조여 든다(2.0초) → 「어지럽다.」 틈 2.0초', () => {
    const { world, player, boss } = bossWorld('gyeryong', 5, 14);
    const { barks } = toPhase(world, boss, 1);
    expect(barks.has('한 칸 더 조인다.')).toBe(true);
    expect(boss.data[D.I]).toBe(LOOP.start + LOOP.phase);
    const n = hold(world, player, 0, 0, sec(1), () => own(world, boss, 'telegraph', 'ring').length > 0);
    expect(n).toBeLessThan(sec(1));
    const ring = own(world, boss, 'telegraph', 'ring')[0]!;
    expect(ring.shape).toMatchObject({ r: WRAP.ringR, width: WRAP.ringW });
    expect(ring.delay).toBeGreaterThan(WRAP.loop + 0.6);
    expect(ring.delay).toBeLessThanOrEqual(WRAP.approachMax + WRAP.loop + 0.6 + 1e-6);
    // 머리가 고리 둘레(300)를 돈다
    hold(world, player, 0, 0, sec(ring.delay - 0.6 - 2.6));
    expect(Math.abs(Math.hypot(boss.x - ring.x, boss.y - ring.y) - WRAP.r)).toBeLessThan(40);
    const m = hold(world, player, 0, 0, sec(8), () => barkOf(boss) === '어지럽다.');
    expect(m).toBeLessThan(sec(8));
    expect(Math.hypot(boss.x - ring.x, boss.y - ring.y)).toBeLessThan(WRAP.inner + 40);
    expect(boss.anim).toBe('stun');
    const k = hold(world, player, 0, 0, sec(4), () => boss.anim !== 'stun');
    expect(k * DT).toBeCloseTo(WRAP.gap, 1);
  });

  it('단계에 들면 고개를 쳐들고 빈 마디가 다시 돋으며 I += 80. 단계 2 의 첫 무늬는 용울음이다', () => {
    const { world, player, boss } = bossWorld('gyeryong', 5, 15);
    hold(world, player, 0, 0, sec(0.8));
    for (const e of segments(world).filter((s) => [3, 7, 11, 19].includes(s.data[TT.k] ?? -1))) smash(player, e);
    expect(segments(world)).toHaveLength(BODY.count - 4);
    const { anims } = toPhase(world, boss, 1);
    expect(anims).toContain('hurt');
    expect(segments(world)).toHaveLength(BODY.count);
    expect(new Set(segments(world).map((e) => e.data[TT.k])).size).toBe(BODY.count);
    // 단계가 바뀌어도 조인 땅(주인 없는 장판)은 이어진다
    expect(zonesOf(world, 'shadow', 'rect').length).toBeGreaterThan(0);
    hold(world, player, 0, 0, sec(14), () => runOf(boss).mode === M_REST && own(world, boss, 'telegraph', 'ring').length === 0 && boss.anim !== 'stun' && world.time > 0);
    const I1 = boss.data[D.I]!;
    toPhase(world, boss, 2);
    expect(boss.data[D.I]).toBe(Math.min(iMax(world.arena), I1 + LOOP.phase));
    const n = hold(world, player, 0, 0, sec(1), () => boss.anim === 'crow');
    expect(n).toBeLessThan(sec(1));
  });

  it('쓰러짐: 머리가 늘어지고 마디가 모두 내려앉는다(stun)', () => {
    const { world, player, boss } = bossWorld('gyeryong', 5, 16);
    toPhase(world, boss, 1);
    toPhase(world, boss, 2);
    smash(player, boss);
    hold(world, player, 0, 0, 3);
    expect(boss.anim).toBe('stun');
    for (const e of segments(world)) expect(e.anim).toBe('stun');
    hold(world, player, 0, 0, sec(5), () => boss.dead);
    expect(boss.dead).toBe(true);
  });
});

// ── 처음부터 끝까지 ────────────────────────────────────────────────────────

describe('B4: 싸움을 처음부터 끝까지', () => {
  let warn: { mock: { calls: unknown[][] }; mockRestore(): void };
  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {}) as unknown as typeof warn;
  });
  afterEach(() => {
    warn.mockRestore();
  });

  function soak(bossId: string, act: number, seed: number, players = 1): { phases: Set<number>; patterns: Set<string>; t: number } {
    const { world } = makeTestWorld({ seed, players, spec: { objective: 'boss', kind: 'boss', bossId, act } });
    for (const p of world.players) p.iframes = 1e9;
    const boss = world.getEnemy(world.combat.bossId)!;
    const phases = new Set<number>();
    const patterns = new Set<string>();
    let k = 0;
    runTicks(world, sec(600), {}, () => {
      k++;
      const r = runOf(boss);
      phases.add(boss.boss!.phase);
      if (r.mode === M_PATTERN && r.current >= 0) patterns.add(r.def.phases[boss.boss!.phase]!.patterns[r.current]!.id);
      world.players.forEach((p, i) => {
        const a = world.time * 0.35 + i * 2.1;
        const R = 220 + 250 * (0.5 + 0.5 * Math.sin(world.time * 0.23 + i));
        const q = inside(world, boss.x + Math.cos(a) * R, boss.y + Math.sin(a) * R, 40);
        pin(p, q.x, q.y);
      });
      const me = world.players[0]!;
      if (!boss.dead && !boss.boss!.invuln && k % 15 === 0) playerCtx(me).hit(boss, { damage: boss.maxHp / 300, raw: true });
      return boss.dead;
    });
    expect(boss.dead, `${bossId} seed ${seed}`).toBe(true);
    const mine = warn.mock.calls.map((c) => String(c[0])).filter((m) => [...BOSS_IDS, ...ENEMY_IDS].some((id) => m.includes(id)));
    expect(mine, mine.join('\n')).toEqual([]);
    return { phases, patterns, t: world.time };
  }

  it.each([
    [1, 1],
    [2, 2],
  ])('오골 (씨앗 %i · %i 명): 세 단계를 지나 쓰러진다', (seed, players) => {
    const r = soak('ogol', 4, seed, players);
    expect([...r.phases].sort()).toEqual([0, 1, 2]);
    for (const id of ['hankal', 'neujeunkal', 'batachigi']) expect(r.patterns.has(id), id).toBe(true);
  });

  it.each([
    [1, 1],
    [2, 2],
  ])('계룡 (씨앗 %i · %i 명): 세 단계를 지나 쓰러진다', (seed, players) => {
    const r = soak('gyeryong', 5, seed, players);
    expect([...r.phases].sort()).toEqual([0, 1, 2]);
    for (const id of ['bulppumgi', 'garojireugi', 'binulbi', 'kkorichaejjik']) expect(r.patterns.has(id), `${id} ${[...r.patterns].join(',')} t=${r.t}`).toBe(true);
  });
});

// ── 맞는가: 피해가 실제로 드는지 (밤손님이 맞는다) ───────────────────────────

/** 밤손님을 붙든 채 to() 쪽으로 새총을 쏘며 n 틱 돌린다 */
function fireAt(world: World, player: Player, x: number, y: number, n: number, to: () => { x: number; y: number }): void {
  runTicks(world, n, () => {
    pin(player, x, y);
    const t = to();
    return [input({ aim: Math.atan2(t.y - y, t.x - x), aimDist: Math.hypot(t.x - x, t.y - y), fire: true })];
  });
}

/** 단계 무늬 하나만 계속 돌린다(끝나면 다시 건다) */
function only(boss: Enemy, id: string): void {
  const r = runOf(boss);
  const ph = r.def.phases[boss.boss!.phase]!;
  if (r.mode !== M_PATTERN || ph.patterns[r.current]?.id !== id) force(boss, id);
}

describe('B4: 맞으면 든다', () => {
  it.each([
    ['eb.crescent', 30, 70],
    ['eb.scale', 8, 25],
  ])('%s: 곁 %i 을 지나면 맞고, 곁 %i 은 비켜 간다', (id, hitOff, missOff) => {
    for (const [off, hits] of [
      [hitOff, true],
      [missOff, false],
    ] as const) {
      const { world, player } = makeTestWorld({ seed: 3 });
      player.iframes = 0;
      const e = spawnTestEnemy(world, 'munhasaeng', -700, -400);
      pin(player, 0, off);
      const hp0 = player.hp;
      enemyCtx(world).shoot(e, { proj: id, x: -300, y: 0, angle: 0, speed: 400, damage: 10 });
      hold(world, player, 0, off, sec(1.2));
      if (hits) expect(player.hp, `${id} 곁 ${off}`).toBeLessThan(hp0);
      else expect(player.hp, `${id} 곁 ${off}`).toBe(hp0);
    }
  });

  it('오골의 받아치는 칼은 칼 앞에 선 밤손님을 베고, 옆으로 돈 밤손님은 베지 않는다', () => {
    for (const [seed, front] of [
      [10, true],
      [11, false],
    ] as const) {
      const { world, player, boss } = bossWorld('ogol', 4, seed);
      const face = inside(world, boss.x + 300, boss.y);
      pin(player, face.x, face.y);
      force(boss, 'batachigi');
      hold(world, player, face.x, face.y, sec(STANCE.draw) + 2);
      // 자세는 들 때의 표적 쪽을 본다. 그 뒤 옆으로 돌아 들어간다
      const at = front ? face : inside(world, boss.x - 40, boss.y + 300);
      player.iframes = 0;
      const hp0 = player.hp;
      hold(world, player, at.x, at.y, sec(STANCE.hold + 0.45 + 0.4));
      if (front) expect(player.hp).toBeLessThan(hp0);
      else expect(player.hp).toBe(hp0);
    }
  });

  it('받아치기와 새총: 칼 앞에서 쏜 돌은 막히고(spark), 옆에서 쏜 돌은 든다. 화상은 칼 앞에서도 든다', () => {
    const { world, player, boss } = bossWorld('ogol', 4, 9);
    const front = inside(world, boss.x + 300, boss.y);
    pin(player, front.x, front.y);
    force(boss, 'batachigi');
    hold(world, player, front.x, front.y, sec(STANCE.draw) + 2);
    expect(stanceZone(boss, world)).not.toBeNull();
    let hp0 = boss.hp;
    const sparks = countFx(world, 'spark');
    fireAt(world, player, front.x, front.y, sec(0.5), () => boss);
    expect(boss.hp).toBe(hp0);
    expect(countFx(world, 'spark')).toBeGreaterThan(sparks);
    // 칼 옆에서 쏘면 든다
    const side = inside(world, boss.x, boss.y + 300);
    hp0 = boss.hp;
    fireAt(world, player, side.x, side.y, sec(0.4), () => boss);
    expect(boss.hp).toBeLessThan(hp0);
    // 칼 앞으로 돌아와 화상을 건다: 맞은 피해는 막히지만 화상의 틱은 든다
    hold(world, player, front.x, front.y, 1);
    expect(boss.anim).toBe('windup');
    hp0 = boss.hp;
    playerCtx(player).hit(boss, { damage: 1, raw: true, status: [{ id: 'burn', power: 40, duration: 3 }] });
    expect(boss.hp).toBe(hp0);
    hold(world, player, front.x, front.y, sec(0.6));
    expect(boss.anim).toBe('windup');
    expect(boss.hp).toBeLessThan(hp0);
  });

  it('문하생의 베기는 전조 동안 들지 않고, 그 선 위의 밤손님을 벤다', () => {
    const { world, player } = makeTestWorld({ seed: 21 });
    player.iframes = 0;
    pin(player, 180, 0);
    const e = spawnTestEnemy(world, 'munhasaeng', 0, 0);
    const hp0 = player.hp;
    hold(world, player, 180, 0, sec(4), () => e.anim === 'windup');
    hold(world, player, 180, 0, sec(CUT.windup) - 2);
    expect(player.hp).toBe(hp0);
    hold(world, player, 180, 0, sec(0.5));
    // 몸통 박치기(8)보다 칼(12)이 먼저 닿는다
    expect(hp0 - player.hp).toBeCloseTo(CUT.damage * world.threat, 5);
  });

  it('앉은 문하생은 곁에 선 밤손님에게도 칼을 들지 않는다', () => {
    const { world, player, boss } = bossWorld('ogol', 4, 12);
    toPhase(world, boss, 1);
    hold(world, player, 0, 0, sec(2));
    const sitter = alive(world, 'munhasaeng').find((m) => !m.leader)!;
    const s = seatAt(world, sitter.rank);
    const p = inside(world, s.x + (s.x > 0 ? -150 : 150), s.y, 40);
    let lines = 0;
    hold(world, player, p.x, p.y, sec(4), () => {
      lines += zonesOf(world, 'telegraph', 'line').filter((z) => z.ownerId === sitter.id).length;
      return false;
    });
    expect(lines).toBe(0);
    expect(Math.hypot(sitter.x - s.x, sitter.y - s.y)).toBeLessThan(12);
  });

  it('조인 땅: 벽 쪽에 선 밤손님은 0.5초마다 긁히고 느려진다. 한가운데는 아무 일 없다', () => {
    for (const wall of [true, false]) {
      const { world, player, boss } = bossWorld('gyeryong', 5, 4);
      hold(world, player, 0, 0, sec(BAND.first), () => {
        only(boss, 'dulle');
        return false;
      });
      const at = wall ? { x: 0, y: -world.arena.h / 2 + 30 } : { x: 0, y: 0 };
      player.iframes = 0;
      const hp0 = player.hp;
      let slow = 0;
      hold(world, player, at.x, at.y, sec(1.6), () => {
        only(boss, 'dulle');
        slow = Math.max(slow, (player as unknown as { zoneSlow: number }).zoneSlow);
        return false;
      });
      if (wall) {
        expect(player.hp).toBeLessThan(hp0);
        expect(slow).toBeCloseTo(BAND.slow, 5);
      } else {
        expect(player.hp).toBe(hp0);
        expect(slow).toBe(0);
      }
    }
  });

  it('똬리: 마디에 닿으면 맞고, 마디는 몸 너머로 쏜 돌을 막는다(머리는 다치지 않는다)', () => {
    const { world, player, boss } = bossWorld('gyeryong', 5, 5);
    // 마디에 닿는다
    const k12 = segments(world).find((e) => e.data[TT.k] === 12)!;
    player.iframes = 0;
    const hp0 = player.hp;
    runTicks(world, sec(1), {}, () => {
      only(boss, 'dulle');
      pin(player, k12.x, k12.y);
      return false;
    });
    expect(player.hp).toBeLessThan(hp0);
    player.iframes = 1e9;
    // 울음 동안 머리와 몸은 선다. 위 벽 쪽 마디 바깥에서 마당 한가운데로 쏘면 마디가 돌을 막는다
    force(boss, 'yongureum');
    hold(world, player, 0, 0, sec(0.6));
    expect(boss.anim).toBe('crow');
    const top = -world.arena.h / 2;
    const seg = segments(world)
      .filter((e) => e.y < top + 200 && Math.abs(e.x) < world.arena.w / 2 - 300)
      .sort((p, q) => Math.abs(p.x) - Math.abs(q.x))[0]!;
    expect(seg).toBeDefined();
    const at = { x: seg.x, y: top + 40 };
    const bh = boss.hp;
    const sh = seg.hp;
    let past = 0;
    runTicks(world, sec(0.8), () => {
      pin(player, at.x, at.y);
      return [input({ aim: Math.PI / 2, aimDist: 400, fire: true })];
    }, () => {
      past += shots(world, 'p.pebble').filter((q) => q.y > seg.y + seg.radius + 10).length;
      return false;
    });
    expect(seg.dead || seg.hp < sh).toBe(true);
    expect(past).toBe(0);
    expect(boss.hp).toBe(bh);
    expect(boss.anim).toBe('crow');
  });

  it('단계 2 의 가로지르기는 두 번 간다. 되돌아오는 길에 누운 제 몸을 물면 「꼬리가 왜 거기 있나.」 + 틈 2.0초', () => {
    const { world, player, boss } = bossWorld('gyeryong', 5, 10);
    toPhase(world, boss, 1);
    toPhase(world, boss, 2);
    hold(world, player, 0, 0, sec(14), () => runOf(boss).mode === M_REST && boss.anim !== 'stun' && boss.anim !== 'crow');
    force(boss, 'garojireugi');
    let charges = 0;
    let last = boss.anim;
    const n = hold(world, player, 0, 0, sec(8), () => {
      if (boss.anim === 'attack' && last !== 'attack') charges++;
      last = boss.anim;
      return barkOf(boss) === '꼬리가 왜 거기 있나.';
    });
    expect(n).toBeLessThan(sec(8));
    expect(charges).toBe(2);
    expect(boss.anim).toBe('stun');
    const m = hold(world, player, 0, 0, sec(4), () => boss.anim !== 'stun');
    expect(m * DT).toBeCloseTo(BITE.gap, 1);
  });

  it('옭아매기: 한 바퀴를 다 돌면 머리와 마디가 표적을 둘러싼다(빈 쪽이 120도 아래)', () => {
    const { world, player, boss } = bossWorld('gyeryong', 5, 14);
    toPhase(world, boss, 1);
    hold(world, player, 0, 0, sec(1), () => own(world, boss, 'telegraph', 'ring').length > 0);
    const ring = own(world, boss, 'telegraph', 'ring')[0]!;
    hold(world, player, 0, 0, sec(ring.delay) - 1);
    const as = [boss, ...segments(world)]
      .filter((e) => Math.hypot(e.x - ring.x, e.y - ring.y) < WRAP.r + 80)
      .map((e) => Math.atan2(e.y - ring.y, e.x - ring.x))
      .sort((p, q) => p - q);
    expect(as.length).toBeGreaterThan(BODY.count * 0.7);
    let gap = as[0]! + 2 * Math.PI - as[as.length - 1]!;
    for (let i = 1; i < as.length; i++) gap = Math.max(gap, as[i]! - as[i - 1]!);
    expect(gap).toBeLessThan((120 * Math.PI) / 180);
  });
});
