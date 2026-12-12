/**
 * 무정란의 쏟아지기: 탄이 나갈 자리에 바닥 전조가 먼저 깔린다. 고리는 단계 2 에서 돌다 멈추고 거꾸로 돌므로
 * 전조는 나선의 각과 고리의 셈을 앞질러 따라가야 한다. 나간 탄은 모두 그보다 먼저 다 찬 전조 안에 들고,
 * 전조마다 탄이 하나 이상 지나간다. 쏟는 동안 새로 열린 칸도 전조 없이 쏟지 않는다. 떨기(1.0초)와 나선의 때는 그대로다.
 */
import { describe, expect, it } from 'vitest';
import '@/content';
import { GA, SLOT_ARC, phiOf, shellOf } from '@/content/enemies/gyeotal';
import type { SimEnemy, SimZone } from '@/sim/internal';
import { makeTestWorld, playerCtx, removeSkill, runTicks } from '@/sim/testkit';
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
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

function eggWorld(seed: number): { world: World; player: Player; boss: Enemy } {
  const { world, player } = makeTestWorld({ seed, spec: { objective: 'boss', kind: 'boss', bossId: 'mujeongran', act: 3 } });
  world.props.length = 0;
  world.propGrid.build(world.arena, world.props);
  for (const s of [...player.skills]) removeSkill(player, s.defId);
  player.iframes = 1e9;
  const boss = world.getEnemy(world.combat.bossId)!;
  runTicks(world, sec(8), {}, () => runOf(boss).mode === M_REST);
  expect(runOf(boss).mode).toBe(M_REST);
  return { world, player, boss };
}

function toPhase(world: World, boss: Enemy, phase: number): void {
  const until = runOf(boss).def.phases[phase - 1]!.until;
  const b = boss as SimEnemy;
  b.boss!.invuln = false;
  b.hp = boss.maxHp * until - 5;
  runTicks(world, sec(8), {}, () => boss.boss!.phase === phase && runOf(boss).mode === M_REST);
  expect(boss.boss!.phase).toBe(phase);
}

function force(boss: Enemy, id: string): void {
  const r = runOf(boss);
  const ph = r.def.phases[boss.boss!.phase]!;
  const k = ph.patterns.findIndex((p) => p.id === id);
  expect(k).toBeGreaterThanOrEqual(0);
  for (const key of Object.keys(boss.data)) if (key.startsWith('mj_cd')) delete boss.data[key];
  boss.data.kit_first = boss.boss!.phase;
  r.cds.fill(999);
  r.current = k;
  r.script = ph.patterns[k]!.run(r.ctx);
  r.scriptWait = 0;
  r.scriptT = 0;
  r.mode = M_PATTERN;
}

const smash = (player: Player, e: Enemy): void => void playerCtx(player).hit(e, { damage: e.hp * 10 + 1000, raw: true });

interface Mark {
  id: number;
  angle: number;
  arc: number;
  laid: number;
  due: number;
  hits: number;
}

interface Shot {
  a: number;
  t: number;
  /** 나올 때 그 각이 열린 칸 안이었나(고리의 실제 각으로 잰다) */
  gap: boolean;
}

/**
 * 쏟아지기 한 번을 지켜본다: 깔린 전조(부채꼴 telegraph)와 나온 깨진 껍질 탄을 처음 본 때로 적는다.
 * mid 가 있으면 쏟기 시작 mid 초 뒤에 그 칸을 깬다
 */
function watchPour(world: World, player: Player, boss: Enemy, mid?: { at: number; slot: number }): { marks: Mark[]; shots: Shot[]; t0: number } {
  for (const p of world.projectiles) p.dead = true;
  const known = new Set(world.zones.map((z) => z.id));
  const seenP = new Set(world.projectiles.map((p) => p.id));
  const marks: Mark[] = [];
  const shots: Shot[] = [];
  force(boss, 'ssodajigi');
  const t0 = world.time;
  let smashed = false;
  runTicks(world, sec(3.6), {}, () => {
    player.x = boss.x;
    player.y = boss.y + 600;
    for (const z of world.zones as SimZone[]) {
      if (known.has(z.id) || z.team !== 1 || z.ownerId !== boss.id) continue;
      known.add(z.id);
      if (z.visual !== 'telegraph' || z.shape.kind !== 'cone') continue;
      marks.push({ id: z.id, angle: z.angle, arc: z.shape.arc, laid: world.time - z.age, due: world.time - z.age + z.delay, hits: 0 });
    }
    for (const p of world.projectiles) {
      if (seenP.has(p.id) || p.team !== 1) continue;
      seenP.add(p.id);
      if (p.defId !== 'eb.shard') continue;
      const a = Math.atan2(p.y - boss.y, p.x - boss.x);
      const shell = shellOf(world, 0);
      const phi = phiOf(boss.data, 0, world.time);
      const gap = shell.some((g, i) => g === null && Math.abs(wrap(a - (i * SLOT_ARC + phi))) <= SLOT_ARC / 2 + 0.02);
      shots.push({ a, t: world.time, gap });
    }
    if (mid && !smashed && world.time - t0 >= 1.0 + mid.at) {
      smashed = true;
      const g = shellOf(world, 0)[mid.slot];
      if (g) smash(player, g);
    }
    return false;
  });
  return { marks, shots, t0 };
}

/** 나간 탄마다: 그 각을 덮고 이미 다 찬(그 탄보다 늦지 않게 찬) 전조가 있다. 전조마다 지나간 탄 수를 센다 */
function checkCovered(marks: Mark[], shots: Shot[], label: string): void {
  const eps = DT * 1.5;
  for (const s of shots) {
    expect(s.gap, `${label}: 닫힌 칸으로 나갔다 ${s.a.toFixed(3)} @ ${s.t.toFixed(3)}`).toBe(true);
    const by = marks.filter((m) => Math.abs(wrap(s.a - m.angle)) <= m.arc / 2 + 1e-6 && m.due <= s.t + eps && m.laid <= s.t - 0.45 + eps);
    expect(by.length, `${label}: ${s.a.toFixed(3)} @ ${s.t.toFixed(3)}`).toBeGreaterThan(0);
    for (const m of by) if (Math.abs(m.due - s.t) <= 2.5 + eps) m.hits++;
  }
}

describe('무정란 쏟아지기: 탄이 나갈 자리에 먼저 바닥 전조', () => {
  it('여러 판: 탄은 모두 먼저 찬 전조 안에, 전조마다 탄이 지나가고, 전조는 떨기 첫 틱에 깔린다', () => {
    let total = 0;
    for (const seed of [3, 11, 23, 41]) {
      const { world, player, boss } = eggWorld(seed);
      toPhase(world, boss, 1);
      toPhase(world, boss, 2);
      const shell = shellOf(world, 0);
      // 칸 둘 · 셋 · 넷을 연다(씨앗마다 다르게)
      const n = 2 + (seed % 3);
      for (let i = 0; i < n; i++) smash(player, shell[(i * 3 + seed) % 8]!);
      runTicks(world, 2);
      const { marks, shots, t0 } = watchPour(world, player, boss);
      expect(marks.length, `seed ${seed}`).toBeGreaterThan(0);
      expect(shots.length, `seed ${seed}`).toBeGreaterThan(0);
      // 전조는 떨기 첫 틱에 깔리고, 첫 탄까지 적어도 떨기(1.0초)만큼 남아 있다
      for (const m of marks) {
        expect(m.laid - t0, `seed ${seed}`).toBeLessThanOrEqual(DT * 1.5);
        expect(m.due - m.laid, `seed ${seed}`).toBeGreaterThanOrEqual(1.0 - DT * 1.5);
      }
      // 첫 탄은 떨기 1.0초 뒤 (때는 그대로)
      const first = Math.min(...shots.map((s) => s.t));
      expect(first - t0).toBeGreaterThanOrEqual(1.0 - DT * 1.5);
      expect(first - t0).toBeLessThanOrEqual(1.0 + 0.12 * 3 + DT * 2);
      checkCovered(marks, shots, `seed ${seed}`);
      for (const m of marks) expect(m.hits, `seed ${seed} mark ${m.id}`).toBeGreaterThan(0);
      total += shots.length;
    }
    expect(total).toBeGreaterThan(20);
  });

  it('고리가 멈추고 거꾸로 도는 사이에 쏟아도 전조가 탄을 따라간다', () => {
    const { world, player, boss } = eggWorld(17);
    toPhase(world, boss, 1);
    toPhase(world, boss, 2);
    const shell = shellOf(world, 0);
    for (const i of [0, 2, 5]) smash(player, shell[i]!);
    // 다음 바뀜(멈춤)이 쏟는 한가운데에 오게 한다: 떨기 1.0초 + 0.6초 뒤에 멈추고, 0.8초 뒤 거꾸로 돈다
    const d = boss.data;
    runTicks(world, sec(6), {}, () => runOf(boss).mode === M_REST);
    d.mj_pause = 0;
    d.mj_next = world.time + 1.6;
    const w0 = d[GA.w(0)]!;
    expect(Math.abs(w0)).toBeGreaterThan(0);
    const phiStart = phiOf(d, 0, world.time);
    const { marks, shots } = watchPour(world, player, boss);
    // 쏟는 동안 멈췄다가 거꾸로 돌았다
    expect(Math.sign(d[GA.w(0)] ?? 0)).toBe(-Math.sign(w0));
    expect(Math.abs(phiOf(d, 0, world.time) - phiStart)).toBeLessThan(0.4 * 3.6);
    expect(shots.length).toBeGreaterThan(0);
    checkCovered(marks, shots, 'pause');
    for (const m of marks) expect(m.hits, `mark ${m.id}`).toBeGreaterThan(0);
  });

  it('쏟는 동안 새로 연 칸: 그때 전조를 깔고(0.45초 넘게), 전조가 차기 전에는 그 칸으로 쏟지 않는다', () => {
    const { world, player, boss } = eggWorld(29);
    toPhase(world, boss, 1);
    toPhase(world, boss, 2);
    const shell = shellOf(world, 0);
    smash(player, shell[1]!);
    smash(player, shell[5]!);
    runTicks(world, 2);
    const { marks, shots, t0 } = watchPour(world, player, boss, { at: 0.3, slot: 3 });
    const late = marks.filter((m) => m.laid > t0 + 0.5);
    expect(late.length).toBeGreaterThan(0);
    for (const m of late) expect(m.due - m.laid).toBeGreaterThanOrEqual(0.45 - DT * 1.5);
    checkCovered(marks, shots, 'mid');
    // 새 칸 쪽으로 나간 탄이 있다(새 전조가 헛것이 아니다)
    expect(late.some((m) => m.hits > 0)).toBe(true);
    expect(SLOT_ARC).toBeCloseTo(Math.PI / 4, 6);
  });
});
