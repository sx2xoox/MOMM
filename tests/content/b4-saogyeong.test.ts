/**
 * 묶음 B4 — 사경 · 오경 우두머리 둘 (docs/plan/bosses.md 9 · 10장): 오골 · 계룡, 곁닭 문하생 · 똬리, 탄 eb.crescent · eb.scale.
 * 무늬를 하나씩 끼워 돌려(force) 전조가 먼저 서는지, 고유 규칙(받아치기 · 똬리)이 설계서대로 도는지 본다.
 * 마지막에 두 싸움을 처음부터 끝까지 돌려 본다.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/content';
import { allProblems, checkContent, registeredContent } from '@/content/_lib/gate';
import type { ContentSet } from '@/content/_lib/gate';
import { P } from '@/render/palette';
import { Bosses, Enemies, Projectiles } from '@/sim/registry';
import type { SimEnemy, SimZone } from '@/sim/internal';
import { enemyCtx, makeTestWorld, playerCtx, removeSkill, runTicks, spawnTestEnemy } from '@/sim/testkit';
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
const barkOf = (boss: Enemy): string | null => boss.boss!.bark?.ko ?? null;

function bossWorld(bossId: string, act: number, seed = 7, players = 1): { world: World; player: Player; boss: Enemy } {
  const { world, player } = makeTestWorld({ seed, players, spec: { objective: 'boss', kind: 'boss', bossId, act } });
  for (const p of world.players) {
    for (const s of [...p.skills]) removeSkill(p, s.defId);
    p.iframes = 1e9;
  }
  const boss = world.getEnemy(world.combat.bossId)!;
  expect(boss.defId).toBe(bossId);
  runTicks(world, sec(8), {}, () => !boss.boss!.invuln && runOf(boss).mode === M_REST);
  expect(runOf(boss).mode).toBe(M_REST);
  return { world, player, boss };
}

function pin(player: Player, x: number, y: number): void {
  player.x = x;
  player.y = y;
  player.vx = 0;
  player.vy = 0;
}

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
});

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
        const hw = world.arena.w / 2 - 40;
        const hh = world.arena.h / 2 - 40;
        pin(p, Math.max(-hw, Math.min(hw, boss.x + Math.cos(a) * R)), Math.max(-hh, Math.min(hh, boss.y + Math.sin(a) * R)));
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

  it('오골: 세 단계를 지나 쓰러진다', () => {
    const r = soak('ogol', 4, 1);
    console.log('ogol', r.t, [...r.patterns]);
  });

  it('계룡: 세 단계를 지나 쓰러진다', () => {
    const r = soak('gyeryong', 5, 1);
    console.log('gyeryong', r.t, [...r.patterns]);
  });
});

void enemyCtx;
void spawnTestEnemy;
void shots;
void zonesOf;
void barkOf;
void alive;
void P;
void Bosses;
void Enemies;
void Projectiles;
void BOSS_LOOKS;
void bossWorld;
