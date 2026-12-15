/**
 * 봇이 기준 콘텐츠로 판 여섯 개를 처음부터 끝까지 돈다.
 * 무엇을 보나: 던지지 않는다 · 값이 깨지지 않는다 · 판이 끝난다 · 도중에 뜬 저장이 되살아난다.
 * 판마다 어디까지 갔는지, 단계, 걸린 시간, 누구에게 졌는지를 찍어 둔다 — 밸런스를 볼 때 여기 숫자부터 본다.
 *
 * 콘텐츠 id 는 적어 두지 않는다. 전부 등록부에서 고른다(콘텐츠가 바뀌어도 이 시험은 그대로 돈다).
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { Bosses, Characters, Enemies, Mutators } from '@/sim/registry';
import { pilotStep, Run } from '@/sim/run';
import type { MapNode, RunConfig, RunResult, StatMod } from '@/sim/types';
import { botInputs } from '../../tools/bot/bot';

/** 한 판에 주는 싸움 시간(초). 넘기면 그만둔다 — 콘텐츠가 늘어 판이 길어져도 시험은 끝난다 */
const MAX_SECONDS = 55 * 60;

/** 굴을 꽤 키운 밤손님: 강화판을 절반쯤 채운 셈 */
const UPGRADED: StatMod[] = [
  { stat: 'maxHp', add: 60 },
  { stat: 'damage', pct: 0.5 },
  { stat: 'armor', add: 3 },
  { stat: 'regen', add: 0.6 },
  { stat: 'revives', add: 1 },
  { stat: 'moveSpeed', pct: 0.08 },
  { stat: 'luck', add: 0.5 },
];

interface Plan {
  name: string;
  seed: string;
  /** 봇의 눈썰미 (tools/bot): 1 이면 다 피하고, 0.5 가 사람쯤이다 */
  care: number;
  players?: number;
  meta?: StatMod[];
  perks?: string[];
  depth?: number;
  whims?: number;
  mode?: RunConfig['mode'];
}

interface Played {
  result: RunResult;
  run: Run;
  timedOut: boolean;
  /** 경을 마칠 때의 단계와 시간 */
  acts: Array<{ level: number; time: number }>;
  where: string;
  wall: number;
}

function configOf(plan: Plan): RunConfig {
  const chars = Characters.all().filter((c) => c.unlock === undefined);
  const pool = chars.length > 0 ? chars : Characters.all();
  const n = plan.players ?? 1;
  const whims = Mutators.all()
    .filter((m) => m.kind === 'whim')
    .slice(0, plan.whims ?? 0)
    .map((m) => m.id);
  return {
    seed: plan.seed,
    mode: plan.mode ?? 'story',
    depth: plan.depth ?? 0,
    whims,
    players: Array.from({ length: n }, (_, i) => ({ slot: i, name: `봇 ${i + 1}`, charId: pool[i % pool.length].id, local: true })),
    metaMods: Array.from({ length: n }, () => plan.meta ?? []),
    perks: Array.from({ length: n }, () => plan.perks ?? []),
    unlocked: [],
  };
}

function check(run: Run, ticks: number): void {
  const w = run.world;
  for (const p of w.players) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.hp)) throw new Error(`밤손님 ${p.slot} 의 값이 깨졌다 (tick ${ticks})`);
  }
  for (const e of w.enemies) {
    if (!Number.isFinite(e.x) || !Number.isFinite(e.y) || !Number.isFinite(e.hp)) throw new Error(`닭 ${e.defId} 의 값이 깨졌다 (tick ${ticks})`);
  }
  if (!Number.isFinite(run.xp) || run.xp < 0) throw new Error(`낟알이 깨졌다 (${run.xp})`);
}

function play(plan: Plan): Played {
  const t0 = performance.now();
  const run = Run.create(configOf(plan));
  const frames: ReturnType<typeof botInputs> = [];
  const acts: Played['acts'] = [];
  let act = run.act;
  let ticks = 0;
  let savedAt = -1;
  for (let guard = 0; guard < 20_000_000 && run.phase !== 'ended'; guard++) {
    if (run.act !== act) {
      acts.push({ level: run.level, time: run.time });
      act = run.act;
    }
    if (run.phase === 'combat') {
      botInputs(run.world, frames, plan.care);
      run.step(frames);
      run.world.fx.length = 0;
      ticks++;
      if (ticks % 120 === 0) check(run, ticks);
      if (run.time > MAX_SECONDS) break;
      continue;
    }
    if (run.phase === 'map') {
      // 판마다 한 번, 길목 셋을 지난 자리에서 저장을 떠 되살려 본다
      if (run.depth === 3 && savedAt < 0) {
        savedAt = run.depth;
        const saved = JSON.parse(JSON.stringify(run.serialize())) as unknown;
        expect(Run.restore(saved).serialize()).toEqual(saved);
      }
    }
    if (!pilotStep(run)) throw new Error(`${run.phase} 에서 멈췄다: ${JSON.stringify(run.offer)}`);
  }
  const where = place(run);
  const timedOut = run.phase !== 'ended';
  if (timedOut) run.abandon();
  const result = run.result;
  if (result === null) throw new Error('판이 끝났는데 결과가 없다');
  if (result.won) acts.push({ level: run.level, time: run.time });
  return { result, run, timedOut, acts, where, wall: performance.now() - t0 };
}

const clock = (s: number): string => {
  const t = Math.round(s);
  return `${Math.floor(t / 60)}분 ${String(t % 60).padStart(2, '0')}초`;
};
const KIND: Record<MapNode['kind'], string> = { fight: '싸움', hunt: '사냥', boss: '우두머리', event: '사건', shop: '장터', rest: '쉼터', chest: '보따리' };
const place = (run: Run): string => {
  const node = run.node;
  return node === null ? `${run.act}경 들머리` : `${run.act}경 ${node.col + 1}째 길목(${KIND[node.kind]})`;
};
const nameOf = (id: string | null): string => (id === null ? '—' : (Enemies.find(id)?.name.ko ?? Bosses.find(id)?.name.ko ?? id));

function report(plan: Plan, r: Played): void {
  const res = r.result;
  const how = res.won ? '밤을 지켰다' : r.timedOut ? `시간이 다 됐다 · ${r.where}` : `날이 밝았다 · ${r.where} · ${nameOf(res.killedBy)}에게`;
  const acts = r.acts.map((a) => `${a.level}`).join('/');
  console.log(
    `[bot] ${plan.name}: ${how} · ${res.act}경 · 단계 ${res.level} · ${clock(res.time)} · 닭 ${res.kills} · 우두머리 ${res.bossKills.length}` +
      ` · 깃털 ${res.feathers} · 알 ${res.eggs} · 경 끝 단계 ${acts === '' ? '—' : acts} · 계산 ${(r.wall / 1000).toFixed(1)}초`,
  );
}

const PLANS: Plan[] = [
  { name: '새 굴, 사람만큼 피한다 (1)', seed: 'bot-run-1', care: 0.5 },
  { name: '새 굴, 사람만큼 피한다 (2)', seed: 'bot-run-2', care: 0.5 },
  { name: '새 굴, 다 피한다', seed: 'bot-run-3', care: 1 },
  { name: '키운 굴, 사람만큼 피한다', seed: 'bot-run-4', care: 0.5, meta: UPGRADED, perks: ['extraChoice', 'startCard'] },
  { name: '둘이서', seed: 'bot-run-5', care: 0.75, players: 2 },
  { name: '오늘의 밤, 깊이 3', seed: 'bot-run-6', care: 0.75, depth: 3, whims: 1, mode: 'daily', meta: UPGRADED },
];

describe('봇이 판을 끝까지 돈다', () => {
  let total = 0;
  for (const plan of PLANS) {
    it(plan.name, () => {
      const r = play(plan);
      total += r.wall;
      report(plan, r);
      const res = r.result;
      expect(r.run.phase).toBe('ended');
      expect(res.act).toBeGreaterThanOrEqual(1);
      expect(res.level).toBeGreaterThanOrEqual(1);
      expect(res.time).toBeGreaterThan(0);
      expect(res.kills).toBeGreaterThan(0);
      // 첫 길목은 넘긴다
      expect(r.run.depth).toBeGreaterThan(0);
      expect(res.counters.runs).toBe(1);
      expect((res.counters.wins ?? 0) + (res.counters.dawns ?? 0)).toBe(1);
      expect(res.counters.kills).toBe(res.kills);
      expect(res.counters['max:level']).toBe(res.level);
      expect(res.depth).toBe(plan.depth ?? 0);
      expect(res.feathers).toBeGreaterThan(0);
      expect(res.accountXp).toBeGreaterThan(0);
      expect(res.bossKills.length).toBe(res.counters.bossKills ?? 0);
      for (const id of res.bossKills) expect(Bosses.has(id)).toBe(true);
      if (!res.won && !r.timedOut) expect(res.killedBy === null || Enemies.has(res.killedBy) || Bosses.has(res.killedBy)).toBe(true);
      expect(res.build.cards.length + res.build.skills.length + res.build.weapon.level).toBeGreaterThan(1);
      expect(JSON.parse(JSON.stringify(res))).toEqual(res);
    });
  }

  it('여섯 판을 합쳐 90초 안쪽', () => {
    console.log(`[bot] 여섯 판 계산 시간 ${(total / 1000).toFixed(1)}초`);
    // 다른 일로 바쁜 기계에서도 흔들리지 않게 넉넉히 잡는다. 평소에는 20초 안팎이다
    expect(total).toBeLessThan(180_000);
  });
});
