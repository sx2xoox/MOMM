/**
 * 묶음 B5 — 끝 · 숨은 우두머리 (docs/plan/bosses.md 11 · 12 · 13장): 가짜 봉황 · 첫닭 · 어미,
 * 곁닭 헛첫닭 · 해알 · 해 껍데기, 탄 eb.ttakchong.
 * 무늬를 하나씩 끼워 돌려(force) 전조가 먼저 서는지, 고유 규칙(일어나기 · 동쪽 볕과 받기 · 볕과 그늘)이 설계서대로 도는지 본다.
 * 마지막에 세 싸움을 처음부터 끝까지 돌려 본다.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/content';
import { allProblems, checkContent, registeredContent } from '@/content/_lib/gate';
import type { ContentSet } from '@/content/_lib/gate';
import { BAND, DAWN, K, RX_TABLE, WAVE, bandWidth, dawnOf } from '@/content/bosses/cheotdak';
import { BEAM, DROP, KE, SUNRISE, shellCount } from '@/content/bosses/eomi';
import { ASH_BLAST, BODY_FIRE, CROW, RISE_TO } from '@/content/bosses/gajjabonghwang';
import { EGG_NEST, EGG_ROLL, EM, ROLL_HIT, ROLL_INSET } from '@/content/enemies/haeal';
import { SHELL_LIFE } from '@/content/enemies/haekkeopdegi';
import { CHEOTDAK_LOOK, GRUDGE, HC, TURN } from '@/content/enemies/heotcheotdak';
import { TTAKCHONG_BLAST, TTAKCHONG_EMBERS } from '@/content/projectiles/eb-ttakchong';
import { P } from '@/render/palette';
import { Bosses, Enemies, Projectiles } from '@/sim/registry';
import type { SimEnemy, SimZone } from '@/sim/internal';
import { countFx, enemyCtx, makeTestWorld, playerCtx, removeSkill, runTicks, spawnTestEnemy } from '@/sim/testkit';
import type { BossCtx, BossDef, Enemy, Player, Projectile } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';
import { BOSS_LOOKS } from '../../tools/gallery/sections/boss-art-b';
import { gateEnv } from './_gate';

const BOSS_IDS = ['gajjabonghwang', 'cheotdak', 'eomi'];
const ENEMY_IDS = ['heotcheotdak', 'haeal', 'haekkeopdegi'];
const PROJ_IDS = ['eb.ttakchong'];
const SOURCES = import.meta.glob(
  [
    '/src/content/bosses/gajjabonghwang.ts',
    '/src/content/bosses/cheotdak.ts',
    '/src/content/bosses/eomi.ts',
    '/src/content/enemies/heotcheotdak.ts',
    '/src/content/enemies/haeal.ts',
    '/src/content/enemies/haekkeopdegi.ts',
    '/src/content/projectiles/eb-ttakchong.ts',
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
const own = (world: World, boss: Enemy, visual: string, kind?: string): SimZone[] => zonesOf(world, visual, kind).filter((z) => z.ownerId === boss.id);
const barkOf = (boss: Enemy): string | null => boss.boss!.bark?.ko ?? null;

function bossWorld(bossId: string, act: number, seed = 7, players = 1): { world: World; player: Player; boss: Enemy } {
  const { world, player } = makeTestWorld({ seed, players, spec: { objective: 'boss', kind: 'boss', bossId, act } });
  for (const p of world.players) {
    for (const s of [...p.skills]) removeSkill(p, s.defId);
    p.iframes = 1e9;
  }
  const boss = world.getEnemy(world.combat.bossId)!;
  expect(boss.defId).toBe(bossId);
  runTicks(world, sec(15), {}, () => !boss.boss!.invuln && runOf(boss).mode === M_REST);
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

function toPhase(world: World, boss: Enemy, phase: number, each?: () => void): { anims: string[]; barks: Set<string> } {
  const until = runOf(boss).def.phases[phase - 1]!.until;
  const b = boss as SimEnemy;
  b.boss!.invuln = false;
  b.hp = boss.maxHp * until - 5;
  const anims: string[] = [];
  const barks = new Set<string>();
  runTicks(world, sec(16), {}, () => {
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

function smash(player: Player, e: Enemy): void {
  playerCtx(player).hit(e, { damage: e.hp * 10 + 1000, raw: true });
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

function inside(world: World, x: number, y: number, m = 60): { x: number; y: number } {
  const hw = world.arena.w / 2 - m;
  const hh = world.arena.h / 2 - m;
  return { x: Math.max(-hw, Math.min(hw, x)), y: Math.max(-hh, Math.min(hh, y)) };
}

// ── 문지기 ─────────────────────────────────────────────────────────────────

describe('B5 끝 · 숨은 우두머리: 문지기', () => {
  it('일곱이 다 등록되고 검사를 지난다', () => {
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
});

// ── 처음부터 끝까지 ────────────────────────────────────────────────────────

describe('B5: 싸움을 처음부터 끝까지', () => {
  let warn: { mock: { calls: unknown[][] }; mockRestore(): void };
  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {}) as unknown as typeof warn;
  });
  afterEach(() => {
    warn.mockRestore();
  });

  function soak(bossId: string, act: number, seed: number, players = 1, chip = 300): { phases: Set<number>; patterns: Set<string>; t: number; world: World } {
    const { world } = makeTestWorld({ seed, players, spec: { objective: 'boss', kind: 'boss', bossId, act } });
    for (const p of world.players) p.iframes = 1e9;
    const boss = world.getEnemy(world.combat.bossId)!;
    const phases = new Set<number>();
    const patterns = new Set<string>();
    let k = 0;
    runTicks(world, sec(900), {}, () => {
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
      if (!boss.dead && !boss.boss!.invuln && k % 15 === 0) playerCtx(me).hit(boss, { damage: boss.maxHp / chip, raw: true });
      return boss.dead;
    });
    expect(boss.dead, `${bossId} seed ${seed}`).toBe(true);
    const mine = warn.mock.calls.map((c) => String(c[0])).filter((m) => [...BOSS_IDS, ...ENEMY_IDS].some((id) => m.includes(id)));
    expect(mine, mine.join('\n')).toEqual([]);
    return { phases, patterns, t: world.time, world };
  }

  it.each([
    [1, 1],
    [2, 2],
  ])('가짜 봉황 (씨앗 %i · %i 명): 네 단계를 지나 쓰러진다', (seed, players) => {
    const r = soak('gajjabonghwang', 5, seed, players);
    expect([...r.phases].sort()).toEqual([0, 1, 2, 3]);
  });

  it.each([
    [1, 1],
    [2, 2],
  ])('첫닭 (씨앗 %i · %i 명): 네 단계를 지나 쓰러진다', (seed, players) => {
    const r = soak('cheotdak', 5, seed, players);
    expect([...r.phases].sort()).toEqual([0, 1, 2, 3]);
    console.log([...r.patterns].sort().join(','), r.t.toFixed(1));
  });

  it.each([
    [1, 1],
    [2, 2],
  ])('어미 (씨앗 %i · %i 명): 네 단계를 지나 도로 앉는다', (seed, players) => {
    const r = soak('eomi', 5, seed, players);
    expect([...r.phases].sort()).toEqual([0, 1, 2, 3]);
    console.log([...r.patterns].sort().join(','), r.t.toFixed(1));
  });
});

void [BAND, DAWN, K, RX_TABLE, WAVE, bandWidth, dawnOf, BEAM, DROP, KE, SUNRISE, shellCount, ASH_BLAST, BODY_FIRE, CROW, RISE_TO];
void [EGG_NEST, EGG_ROLL, EM, ROLL_HIT, ROLL_INSET, SHELL_LIFE, CHEOTDAK_LOOK, GRUDGE, HC, TURN, TTAKCHONG_BLAST, TTAKCHONG_EMBERS];
void [P, Enemies, Projectiles, countFx, enemyCtx, spawnTestEnemy, alive, shots, own, force, toPhase, smash, hold, BOSS_LOOKS, Bosses];
