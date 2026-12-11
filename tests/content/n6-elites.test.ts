/**
 * N6 정예 열과 탄 eb.wisp (docs/plan/enemies.md 2장 · 8장).
 * 정예마다 "글로 읽는 공격"을 엔진 위에서 돌려, 바닥에 깔리는 꼴 · 터지는 차례 · 탄의 수와 박자가 설계서대로인지 보고,
 * 읽은 대로 서 있으면 살고 잘못 서 있으면 맞는지(전조가 먼저인지)까지 본다.
 *
 * 다른 묶음이 만든 닭과 탄(반숙 · 학동 · 뒷소리 · 살깃 · 꼬치 · 기름방울)은 진짜 것을 그대로 쓴다.
 * 끝의 두 묶음은 정예를 다른 콘텐츠와 함께 돌린다: 부른 닭과의 짝(뒷소리 · 학동 · 반숙)과, 봇이 싸우는 진짜 사냥 길목.
 */
import '@/content';
import { describe, expect, it, vi } from 'vitest';
import { allProblems, checkContent } from '@/content/_lib/gate';
import type { InputFrame } from '@/input/types';
import { headNumberOf } from '@/render/hud/marks';
import { P } from '@/render/palette';
import { ST_EXEC } from '@/sim/internal';
import type { SimEnemy } from '@/sim/internal';
import { Enemies, Projectiles } from '@/sim/registry';
import { countFx, enemyCtx, holdStill, makeTestWorld, playerCtx, runTicks, spawnTestEnemy, spawnTestFlock } from '@/sim/testkit';
import type { Enemy, Player, Zone } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';
import { botInputs } from '../../tools/bot/bot';
import { gateEnv } from './_gate';

const MINE = ['ijang', 'oebari', 'jubangjang', 'jeongigui', 'gambyeolsa', 'ssangnan', 'hunjang', 'geumgwejigi', 'paru', 'samjokgye'];
const SOURCES = import.meta.glob(
  [
    '/src/content/enemies/ijang.ts',
    '/src/content/enemies/oebari.ts',
    '/src/content/enemies/jubangjang.ts',
    '/src/content/enemies/jeongigui.ts',
    '/src/content/enemies/gambyeolsa.ts',
    '/src/content/enemies/ssangnan.ts',
    '/src/content/enemies/hunjang.ts',
    '/src/content/enemies/geumgwejigi.ts',
    '/src/content/enemies/paru.ts',
    '/src/content/enemies/samjokgye.ts',
    '/src/content/projectiles/eb-wisp.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

const sim = (e: Enemy): SimEnemy => e as SimEnemy;
const ad = (a: number, b: number): number => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const near = (a: number, b: number, tol: number): boolean => Math.abs(a - b) <= tol;

/** k 번째 공격만 쓰게 한다: 다른 공격은 막고, 이 공격은 기다림 없이 바로 */
function only(e: Enemy, k: number): void {
  const s = sim(e);
  for (let i = 0; i < s.cds.length; i++) s.cds[i] = i === k ? 0 : 1e9;
}

/** 공격이 실행 단계에 들 때까지 돌린다. 그때까지 'windup' 몸짓이던 틱 수를 돌려준다 */
function untilExec(world: World, e: Enemy, max = 900): number {
  // 앞서 하던 공격이 아직 실행 중이면 그것이 끝나기를 먼저 기다린다
  if (sim(e).state === ST_EXEC) runTicks(world, max, {}, () => sim(e).state !== ST_EXEC);
  let windup = 0;
  runTicks(world, max, {}, () => {
    if (e.anim === 'windup') windup++;
    return sim(e).state === ST_EXEC;
  });
  expect(sim(e).state, `${e.defId} 가 ${max} 틱 안에 공격하지 않았다`).toBe(ST_EXEC);
  return windup;
}

interface Shot {
  id: number;
  defId: string;
  t: number;
  x: number;
  y: number;
  angle: number;
  speed: number;
  life: number;
  args: number[];
  tx: number;
  ty: number;
}

interface Laid {
  z: Zone;
  t: number;
  /** 깔린 틱에 주인이 선 자리 */
  ex: number;
  ey: number;
}

/** 틱을 돌리며 이 닭이 새로 쏜 탄과 새로 깐 장판을 처음 본 때와 함께 모은다 */
function watch(world: World, owner: Enemy, ticks: number, each?: () => void): { shots: Shot[]; zones: Laid[] } {
  const shots = new Map<number, Shot>();
  const zones = new Map<number, Laid>();
  // 보기 시작할 때 이미 있던 것(앞선 공격의 탄 · 장판)은 빼고 본다. 이번 틱에 막 나온 것(엔진의 shoot 는 실행 틱에 쏜다)은 넣는다
  const old = new Set<number>([
    ...world.projectiles.filter((p) => p.age > 2 * DT).map((p) => p.id),
    ...world.zones.filter((z) => z.age > 2 * DT).map((z) => z.id),
  ]);
  const look = (): void => {
    for (const p of world.projectiles) {
      if (p.team !== 1 || p.ownerId !== owner.id || shots.has(p.id) || old.has(p.id)) continue;
      shots.set(p.id, { id: p.id, defId: p.defId, t: world.time, x: p.x, y: p.y, angle: p.angle, speed: p.speed, life: p.life, args: [...p.args], tx: p.tx, ty: p.ty });
    }
    for (const z of world.zones) {
      if (z.team !== 1 || z.ownerId !== owner.id || zones.has(z.id) || old.has(z.id)) continue;
      zones.set(z.id, { z, t: world.time, ex: owner.x, ey: owner.y });
    }
  };
  look();
  runTicks(world, ticks, {}, () => {
    look();
    each?.();
    return false;
  });
  return { shots: [...shots.values()], zones: [...zones.values()] };
}

/** 같은 틱에 나온 것끼리 묶어 때 순서로 */
function byTime<T extends { t: number }>(xs: T[]): T[][] {
  const m = new Map<number, T[]>();
  for (const x of xs) {
    const k = Math.round(x.t / DT);
    const g = m.get(k);
    if (g) g.push(x);
    else m.set(k, [x]);
  }
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([, g]) => g);
}

/** 선 장판의 가운데 */
function lineMid(z: Zone): { x: number; y: number } {
  const len = z.shape.kind === 'line' ? z.shape.len : 0;
  return { x: z.x + (Math.cos(z.angle) * len) / 2, y: z.y + (Math.sin(z.angle) * len) / 2 };
}

/** 밤손님이 처음 맞은 때(world.time). 끝까지 안 맞으면 Infinity */
function firstHurt(world: World, player: Player, ticks: number): number {
  const before = player.damageTaken;
  let at = Infinity;
  runTicks(world, ticks, {}, () => {
    if (at === Infinity && player.damageTaken > before) at = world.time;
    return false;
  });
  return at;
}

function arena(): { world: World; player: Player } {
  const { world, player } = makeTestWorld();
  player.iframes = 0;
  return { world, player };
}

describe('N6 정예: 문지기', () => {
  it('정의와 소스가 문지기를 지난다', () => {
    const check = { enemies: MINE.map((id) => Enemies.get(id)), projectiles: [Projectiles.get('eb.wisp')] };
    expect(Object.keys(SOURCES).length).toBe(11);
    const problems = allProblems(checkContent(check, gateEnv({ sources: SOURCES })));
    expect(problems, problems.join('\n')).toEqual([]);
  });

  it('정예는 전부 tier elite · 낟알 40 · 글로 읽는 공격(script) 하나 이상', () => {
    for (const id of MINE) {
      const d = Enemies.get(id);
      expect(d.tier, id).toBe('elite');
      expect(d.xp, id).toBe(40);
      expect(d.attacks?.some((a) => a.kind === 'script'), id).toBe(true);
      for (const a of d.attacks ?? []) expect(a.windup, `${id} ${a.kind}`).toBeGreaterThanOrEqual(0.35);
    }
  });
});

describe('eb.wisp 혼불', () => {
  it('0.5초 뒤부터 가장 가까운 밤손님 쪽으로 초당 1.5 rad 씩 돌아 든다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'amtak', player.x + 300, player.y);
    holdStill(e);
    enemyCtx(world).shoot(e, { proj: 'eb.wisp', angle: -Math.PI / 2, speed: 120, damage: 8, life: 4.5 });
    const p = world.projectiles.find((q) => q.defId === 'eb.wisp')!;
    expect(p.life).toBeCloseTo(4.5);
    expect(p.def.ghost).not.toBe(true);
    // 처음 0.5초는 곧게 간다
    runTicks(world, Math.round(0.45 / DT));
    expect(p.angle).toBeCloseTo(-Math.PI / 2, 5);
    const off0 = Math.abs(ad(p.angle, Math.atan2(player.y - p.y, player.x - p.x)));
    // 1초 더: 1.5 rad 가까이 돈다
    const a0 = p.angle;
    runTicks(world, Math.round(1 / DT));
    expect(Math.abs(ad(p.angle, a0))).toBeGreaterThan(1.3);
    expect(Math.abs(ad(p.angle, a0))).toBeLessThan(1.6);
    const off1 = Math.abs(ad(p.angle, Math.atan2(player.y - p.y, player.x - p.x)));
    expect(off1).toBeLessThan(off0 - 1);
  });
});

describe('정1 이장', () => {
  it('확성: 일곱 발 부채, 0.55초 뒤 아홉 발 부채, 다시 0.55초 뒤 서로 반대로 휘는 씨앗 부채 둘', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'ijang', player.x + 300, player.y);
    only(e, 2);
    expect(untilExec(world, e)).toBeGreaterThanOrEqual(Math.round(0.6 / DT) - 1);
    const { shots } = watch(world, e, Math.round(2.4 / DT));
    const g = byTime(shots);
    expect(g.map((s) => s.length)).toEqual([7, 9, 10]);
    expect(g[0]!.every((s) => s.defId === 'eb.pellet' && near(s.speed, 190, 1e-6))).toBe(true);
    expect(g[1]!.every((s) => s.defId === 'eb.pellet' && near(s.speed, 210, 1e-6))).toBe(true);
    expect(g[1]![0]!.t - g[0]![0]!.t).toBeCloseTo(0.55, 1);
    expect(g[2]![0]!.t - g[1]![0]!.t).toBeCloseTo(0.55, 1);
    const seeds = g[2]!;
    expect(seeds.every((s) => s.defId === 'eb.seed')).toBe(true);
    expect(seeds.filter((s) => s.args[0] === 0.9).length).toBe(5);
    expect(seeds.filter((s) => s.args[0] === -0.9).length).toBe(5);
    // 부채가 넓어진다
    const width = (xs: Shot[]): number => Math.max(...xs.map((s) => Math.abs(ad(s.angle, Math.PI))));
    expect(width(g[1]!)).toBeGreaterThan(width(g[0]!));
    expect(countFx(world, 'ring')).toBeGreaterThanOrEqual(3);
  });

  it('소집: 병아리 다섯이 이장의 무리에 든다', () => {
    const { world, player } = arena();
    const flock = spawnTestFlock(world, [{ enemy: 'ijang', count: 1 }, { enemy: 'byeongari', count: 2 }], player.x + 300, player.y);
    const e = flock[0]!;
    expect(e.defId).toBe('ijang');
    expect(e.leader).toBe(true);
    const chicks = (): number => world.enemies.filter((o) => !o.dead && o.defId === 'byeongari' && o.flockId === e.flockId).length;
    only(e, 1);
    runTicks(world, 300, {}, () => chicks() >= 7);
    expect(chicks()).toBe(7);
  });

  it('아침 방송: 380 고리의 울음이 5초에 다 차면 안에 선 밤손님이 타고 둘레 병아리가 북돋는다', () => {
    const { world, player } = arena();
    const flock = spawnTestFlock(world, [{ enemy: 'ijang', count: 1 }, { enemy: 'byeongari', count: 2 }], player.x + 300, player.y);
    const e = flock[0]!;
    for (const c of flock.slice(1)) holdStill(c);
    only(e, 0);
    runTicks(world, 300, {}, () => e.crow > 0);
    expect(e.anim).toBe('crow');
    expect(sim(e).crowRadius).toBe(380);
    const t0 = world.time;
    runTicks(world, Math.round(6.5 / DT), {}, () => player.damageTaken > 0);
    expect(world.time - t0).toBeGreaterThanOrEqual(5 - 0.05);
    expect(player.damageTaken).toBeCloseTo(20);
    expect(sim(flock[1]!).buffMul).toBeCloseTo(1.4);
  });
});

describe('정2 외발이', () => {
  it('삼단뛰기: 작은 원 둘 · 큰 원 하나에 차례로 내려앉고, 셋째 뒤 깃 고리 열둘. 340 넘는 자리는 340 에서 자른다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'oebari', player.x + 500, player.y);
    expect(e.flying).toBe(true);
    only(e, 2);
    untilExec(world, e);
    const start = { x: e.x, y: e.y };
    const { shots, zones } = watch(world, e, Math.round(2.4 / DT));
    const hops = zones.filter((l) => l.z.visual === 'slam');
    expect(hops.map((l) => (l.z.shape.kind === 'circle' ? l.z.shape.r : 0))).toEqual([64, 76, 112]);
    expect(hops.map((l) => l.z.delay)).toEqual([0.55, 0.5, 0.8]);
    // 첫 뛰기: 표적이 500 떨어져 있으니 340 에서 자른 자리
    const T0 = hops[0]!.z;
    expect(Math.hypot(T0.x - start.x, T0.y - start.y)).toBeCloseTo(340, 0);
    // 둘째 원이 깔린 틱에 외발이는 첫 원 가운데에 내려앉아 있다
    expect(Math.hypot(hops[1]!.ex - T0.x, hops[1]!.ey - T0.y)).toBeLessThan(10);
    // 둘째 · 셋째는 밤손님이 선 자리
    expect(Math.hypot(hops[1]!.z.x - player.x, hops[1]!.z.y - player.y)).toBeLessThan(1);
    const ring = shots.filter((s) => s.defId === 'eb.feather');
    expect(ring.length).toBe(12);
    expect(ring[0]!.t).toBeGreaterThanOrEqual(hops[2]!.t + 0.8 - DT);
    expect(countFx(world, 'shake')).toBeGreaterThanOrEqual(3);
  });

  it('내려앉는 원이 먼저 뜨고, 맞는 것은 그 뒤다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'oebari', player.x + 300, player.y);
    only(e, 2);
    untilExec(world, e);
    const t0 = world.time;
    const hurt = firstHurt(world, player, Math.round(1.2 / DT));
    expect(hurt).toBeLessThan(Infinity);
    expect(hurt - t0).toBeGreaterThanOrEqual(0.35);
  });
});

describe('정3 주방장', () => {
  it('기름 끼얹기: 전조 원 셋(56, 0.85초)과 그 자리로 떨어지는 기름방울 셋, 0.2초 간격. 떨어진 자리에 불이 남는다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'jubangjang', player.x + 300, player.y);
    only(e, 1);
    untilExec(world, e);
    const { shots, zones } = watch(world, e, Math.round(1.4 / DT));
    const tele = zones.filter((l) => l.z.visual === 'telegraph' && l.z.shape.kind === 'circle' && l.z.shape.r === 56);
    const oil = shots.filter((s) => s.defId === 'eb.oil');
    expect(tele.length).toBe(3);
    expect(oil.length).toBe(3);
    expect(tele.every((l) => l.z.delay === 0.85)).toBe(true);
    for (let i = 0; i < 3; i++) {
      expect(Math.hypot(oil[i]!.tx - tele[i]!.z.x, oil[i]!.ty - tele[i]!.z.y)).toBeLessThan(1e-6);
    }
    expect(oil[1]!.t - oil[0]!.t).toBeCloseTo(0.2, 1);
    expect(oil[2]!.t - oil[1]!.t).toBeCloseTo(0.2, 1);
    // A = 밤손님 자리 · 가만히 서 있으니 B = A · C 는 A 에서 110
    expect(Math.hypot(tele[0]!.z.x - player.x, tele[0]!.z.y - player.y)).toBeLessThan(1);
    expect(Math.hypot(tele[1]!.z.x - tele[0]!.z.x, tele[1]!.z.y - tele[0]!.z.y)).toBeLessThan(1);
    expect(Math.hypot(tele[2]!.z.x - tele[0]!.z.x, tele[2]!.z.y - tele[0]!.z.y)).toBeCloseTo(110, 3);
    expect(world.zones.filter((z) => !z.dead && z.team === 1 && z.visual === 'fire').length).toBe(3);
  });

  it('기름 끼얹기: 걷고 있으면 둘째 방울은 가는 쪽으로 앞질러 떨어진다(140 안)', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'jubangjang', player.x + 300, player.y + 200);
    only(e, 1);
    // 오른쪽으로 걷는다
    runTicks(world, 900, { mx: 1 }, () => sim(e).state === ST_EXEC);
    const tele: Zone[] = [];
    runTicks(world, Math.round(0.6 / DT), { mx: 1 }, () => {
      for (const z of world.zones) if (z.ownerId === e.id && z.visual === 'telegraph' && !tele.includes(z)) tele.push(z);
      return false;
    });
    expect(tele.length).toBe(3);
    const lead = tele[1]!.x - tele[0]!.x;
    expect(lead).toBeGreaterThan(40);
    expect(Math.hypot(tele[1]!.x - tele[0]!.x, tele[1]!.y - tele[0]!.y)).toBeLessThanOrEqual(140 + 1e-6);
  });

  it('도마질: 칼금 다섯이 주방장 쪽부터 차례로, 1.24초에 그 사이사이 넷. 빈 띠에 서 있으면 첫 판은 산다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'jubangjang', player.x + 300, player.y);
    only(e, 2);
    expect(untilExec(world, e)).toBeGreaterThanOrEqual(Math.round(0.8 / DT) - 1);
    const C = { x: player.x, y: player.y };
    const ex = e.x;
    const ey = e.y;
    const a = Math.atan2(C.y - ey, C.x - ex);
    const { zones } = watch(world, e, Math.round(2.3 / DT));
    const cuts = zones.filter((l) => l.z.visual === 'slam' && l.z.shape.kind === 'line');
    const g = byTime(cuts);
    expect(g.map((x) => x.length)).toEqual([5, 4]);
    expect(g[1]![0]!.t - g[0]![0]!.t).toBeCloseTo(1.24, 1);
    // 칼금은 겨눈 쪽에 수직, 길이 360 · 너비 30
    for (const l of cuts) {
      expect(Math.abs(Math.cos(ad(l.z.angle, a)))).toBeLessThan(1e-6);
      expect(l.z.shape).toEqual({ kind: 'line', len: 360, width: 30 });
    }
    const along = (l: Laid): number => {
      const m = lineMid(l.z);
      return (m.x - C.x) * Math.cos(a) + (m.y - C.y) * Math.sin(a);
    };
    expect(g[0]!.map(along).map(Math.round)).toEqual([-168, -84, 0, 84, 168]);
    expect(g[1]!.map(along).map(Math.round)).toEqual([-126, -42, 42, 126]);
    // 주방장 쪽(앞쪽 -168)부터 터진다
    expect(g[0]!.map((l) => l.z.delay)).toEqual([0.6, 0.76, 0.92, 1.08, 1.24].map((d) => expect.closeTo(d, 6)));
    expect(e.x).toBeCloseTo(ex, 0);
    expect(e.y).toBeCloseTo(ey, 0);
  });

  it('도마질: 밤손님이 선 자리(가운데 칼금)는 0.92초에 맞고, 둘째 판의 칼금은 그 자리를 비껴간다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'jubangjang', player.x + 300, player.y);
    only(e, 2);
    untilExec(world, e);
    const t0 = world.time;
    const at = firstHurt(world, player, Math.round(2.4 / DT));
    expect(at - t0).toBeGreaterThanOrEqual(0.9);
    expect(at - t0).toBeLessThan(1.1);
    expect(player.damageTaken).toBeCloseTo(12);
  });
});

describe('정4 전기구이', () => {
  it('돌려 굽기: 전조 0.7초(뒤 절반은 도는 쪽으로 미리 도는 빛살 셋), 불씨 팔 셋 × 18번, 쓸 때마다 도는 쪽이 바뀐다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'jeongigui', player.x + 240, player.y);
    for (const dir of [1, -1]) {
      only(e, 0);
      untilExec(world, e);
      // 엔진 몫 0.35초 뒤 스크립트가 0.35초 더 전조를 보인다
      let wind = 0;
      const pos = { x: e.x, y: e.y };
      let moved = 0;
      const spokes: Array<{ t: number; a: number; c: string | undefined }> = [];
      world.fx.length = 0;
      const { shots } = watch(world, e, Math.round(3.1 / DT), () => {
        if (e.anim === 'windup') wind++;
        moved = Math.max(moved, Math.hypot(e.x - pos.x, e.y - pos.y));
        for (const f of world.fx) if (f.kind === 'beam') spokes.push({ t: world.time, a: f.a ?? NaN, c: f.c });
        world.fx.length = 0;
      });
      expect(wind).toBeGreaterThanOrEqual(Math.round(0.35 / DT) - 1);
      const embers = shots.filter((s) => s.defId === 'eb.ember');
      // 빛살 셋이 0.05초마다 일곱 번, 도는 쪽으로 0.55 rad 씩 먼저 돈다. 다 돈 뒤에 첫 불씨가 나간다
      expect(spokes.length).toBe(21);
      expect(spokes.every((f) => f.c === P.dawn)).toBe(true);
      for (let k = 1; k < 7; k++) expect(ad(spokes[3 * k]!.a, spokes[3 * (k - 1)]!.a)).toBeCloseTo(dir * 0.55, 6);
      expect(spokes[20]!.t).toBeLessThan(embers[0]!.t);
      expect(embers[0]!.t - spokes[0]!.t).toBeGreaterThanOrEqual(0.35 - 1e-6);
      expect(embers.length).toBe(54);
      const g = byTime(embers);
      expect(g.length).toBe(18);
      expect(g.every((v) => v.length === 3)).toBe(true);
      // 팔 사이 120°, 한 번에 0.24 rad 씩 dir 쪽으로 돈다
      const first = (v: Shot[]): number => v.reduce((m, s) => (ad(s.angle, v[0]!.angle) < ad(m, v[0]!.angle) ? s.angle : m), v[0]!.angle);
      for (let i = 1; i < g.length; i++) {
        const turn = ad(first(g[i]!), first(g[i - 1]!));
        // 세 팔 가운데 어느 것과 견줘도 dir × 0.24 (2π/3 마다 같은 자리)
        const k = Math.round((turn - dir * 0.24) / ((2 * Math.PI) / 3));
        expect(turn - k * ((2 * Math.PI) / 3)).toBeCloseTo(dir * 0.24, 6);
      }
      // 0.14초 간격은 틱(1/60초)에 맞춰 9틱 안팎이다: 열여덟 번이 2.4 ~ 2.55초에 걸친다(그동안 서 있는 2.6초 안)
      const span = g[17]![0]!.t - g[0]![0]!.t;
      expect(span).toBeGreaterThanOrEqual(17 * 0.14 - 1e-6);
      expect(span).toBeLessThanOrEqual(17 * 0.15 + 1e-6);
      // 굽는 동안 제자리에 선다
      expect(moved).toBeLessThan(2);
      expect(e.data.jg_dir).toBe(-dir);
    }
  });

  it('머리가 없어 기절하지 않는다 · 기름 흘리기는 밤손님 자리에 느려지는 기름(100)을 깐다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'jeongigui', player.x + 240, player.y);
    playerCtx(player).hit(e, { damage: 1, raw: true, status: [{ id: 'stun', power: 1, duration: 1 }] });
    expect(e.statuses.stun === undefined || e.statuses.stun.t <= 0).toBe(true);
    only(e, 2);
    let oil: Zone | undefined;
    runTicks(world, 600, {}, () => (oil = world.zones.find((z) => z.ownerId === e.id && z.visual === 'web')) !== undefined);
    expect(oil).toBeDefined();
    expect(oil!.shape).toEqual({ kind: 'circle', r: 100 });
    expect(oil!.color).toBe(P.glaze);
    expect(oil!.delay).toBeCloseTo(0.8);
    expect(Math.hypot(oil!.x - player.x, oil!.y - player.y)).toBeLessThan(1);
  });
});

describe('정5 감별사', () => {
  it('감별: 금 하나를 사이에 둔 반쪽 둘(640 × 300)이 0.9초 · 1.6초에 터진다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'gambyeolsa', player.x + 320, player.y);
    only(e, 0);
    expect(untilExec(world, e)).toBeGreaterThanOrEqual(Math.round(0.8 / DT) - 1);
    const E = { x: e.x, y: e.y };
    const a = Math.atan2(player.y - E.y, player.x - E.x);
    const { zones } = watch(world, e, Math.round(1.8 / DT));
    const halves = zones.filter((l) => l.z.shape.kind === 'rect');
    expect(halves.length).toBe(2);
    expect(halves[0]!.t).toBe(halves[1]!.t);
    const [early, late] = [...halves].sort((p, q) => p.z.delay - q.z.delay);
    expect(early!.z.delay).toBeCloseTo(0.9);
    expect(late!.z.delay).toBeCloseTo(1.6);
    for (const l of halves) {
      expect(l.z.shape).toEqual({ kind: 'rect', w: 640, h: 300 });
      expect(ad(l.z.angle, a)).toBeCloseTo(0, 6);
    }
    // 둘의 한가운데가 감별사에서 표적 쪽으로 200, 둘은 금을 사이에 두고 150 씩
    const mx = (early!.z.x + late!.z.x) / 2;
    const my = (early!.z.y + late!.z.y) / 2;
    expect(Math.hypot(mx - (E.x + Math.cos(a) * 200), my - (E.y + Math.sin(a) * 200))).toBeLessThan(1e-6);
    expect(Math.hypot(early!.z.x - late!.z.x, early!.z.y - late!.z.y)).toBeCloseTo(300, 6);
  });

  it('감별: 늦는 쪽에 섰다가 먼저 쪽이 터진 뒤 금을 넘으면 산다. 그대로 서 있으면 1.6초에 맞는다', () => {
    for (const cross of [true, false]) {
      const { world, player } = arena();
      const e = spawnTestEnemy(world, 'gambyeolsa', player.x + 320, player.y);
      only(e, 0);
      untilExec(world, e);
      const t0 = world.time;
      runTicks(world, 3);
      const halves = world.zones.filter((z) => z.ownerId === e.id && z.shape.kind === 'rect');
      const [early, late] = [...halves].sort((p, q) => p.delay - q.delay);
      player.x = late!.x;
      player.y = late!.y;
      let at = Infinity;
      runTicks(world, Math.round(1.9 / DT), {}, () => {
        if (cross && early!.dead && player.x !== early!.x) {
          player.x = early!.x;
          player.y = early!.y;
        }
        if (at === Infinity && player.damageTaken > 0) at = world.time - t0;
        return false;
      });
      if (cross) expect(player.damageTaken).toBe(0);
      else {
        expect(at).toBeGreaterThanOrEqual(1.55);
        expect(player.damageTaken).toBeCloseTo(16);
      }
    }
  });

  it('소집은 병아리 여섯 · 껍데기 벽은 틈 셋인 벽(여덟 조각) 셋이 0.7초 간격으로', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'gambyeolsa', player.x + 320, player.y);
    only(e, 1);
    const chicks = (): number => world.enemies.filter((o) => !o.dead && o.defId === 'byeongari').length;
    runTicks(world, 300, {}, () => chicks() >= 6);
    expect(chicks()).toBe(6);
    only(e, 2);
    untilExec(world, e);
    const { shots } = watch(world, e, Math.round(1.6 / DT));
    const g = byTime(shots.filter((s) => s.defId === 'eb.shard'));
    expect(g.map((v) => v.length)).toEqual([8, 8, 8]);
    expect(g[2]![0]!.t - g[1]![0]!.t).toBeCloseTo(0.7, 1);
  });
});

describe('정6 쌍란', () => {
  it('엇박: 빠른 세 발을 0.4초마다 다섯 번, 혼불은 0.2 · 1.0 · 1.8초에 겨눈 쪽 ±1.2 로', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'ssangnan', player.x + 300, player.y);
    only(e, 0);
    untilExec(world, e);
    const { shots } = watch(world, e, Math.round(2.2 / DT));
    const pel = byTime(shots.filter((s) => s.defId === 'eb.pellet'));
    const wisps = shots.filter((s) => s.defId === 'eb.wisp');
    expect(pel.map((v) => v.length)).toEqual([3, 3, 3, 3, 3]);
    expect(pel[4]![0]!.t - pel[0]![0]!.t).toBeCloseTo(1.6, 1);
    expect(wisps.length).toBe(3);
    const t0 = pel[0]![0]!.t;
    expect(wisps.map((w) => Math.round((w.t - t0) * 10) / 10)).toEqual([0.2, 1, 1.8]);
    const side = [1.2, -1.2, 1.2];
    wisps.forEach((w, i) => {
      const aim = Math.atan2(player.y - e.y, player.x - e.x);
      expect(ad(w.angle, aim)).toBeCloseTo(side[i]!, 1);
      expect(w.speed).toBeCloseTo(120);
      expect(w.life).toBeCloseTo(4.5, 1);
    });
  });

  it('갈라짐: 체력이 절반 아래로 처음 내려가면 반숙 둘(0.6 배)이 ±60 자리에 나와 무리에 든다. 한 번뿐이다', () => {
    const { world, player } = arena();
    const flock = spawnTestFlock(world, [{ enemy: 'ssangnan', count: 1 }, { enemy: 'byeongari', count: 2 }], player.x + 300, player.y);
    const e = flock[0]!;
    holdStill(e);
    const ctx = playerCtx(player);
    const halves = (): Enemy[] => world.enemies.filter((o) => !o.dead && o.defId === 'bansuk');
    ctx.hit(e, { damage: e.maxHp * 0.4, raw: true });
    expect(halves().length).toBe(0);
    const shells = countFx(world, 'shell');
    ctx.hit(e, { damage: e.maxHp * 0.15, raw: true });
    const two = halves();
    expect(two.length).toBe(2);
    expect(countFx(world, 'shell')).toBe(shells + 1);
    for (const b of two) {
      expect(b.flockId).toBe(e.flockId);
      expect(b.maxHp).toBeCloseTo(Enemies.get('bansuk').hp * 0.6);
      expect(Math.hypot(b.x - e.x, b.y - e.y)).toBeCloseTo(60, 0);
    }
    // 둘은 쌍란을 사이에 두고 마주 선다
    expect(Math.hypot(two[0]!.x - two[1]!.x, two[0]!.y - two[1]!.y)).toBeCloseTo(120, 0);
    ctx.hit(e, { damage: e.maxHp * 0.2, raw: true });
    expect(halves().length).toBe(2);
  });
});

describe('정7 훈장', () => {
  it('받아쓰기: 一 二 三 을 차례로 쓴다. 가만히 서 있으면 一 과 三 에 맞고 二 는 지나간다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'hunjang', player.x + 300, player.y);
    only(e, 0);
    expect(untilExec(world, e)).toBeGreaterThanOrEqual(Math.round(0.8 / DT) - 1);
    const t0 = world.time;
    const hurtAt: number[] = [];
    let last = 0;
    const { zones } = watch(world, e, Math.round(3.2 / DT), () => {
      if (player.damageTaken > last) {
        last = player.damageTaken;
        hurtAt.push(world.time - t0);
      }
    });
    const strokes = zones.filter((l) => l.z.visual === 'ink');
    const g = byTime(strokes);
    expect(g.map((v) => v.length)).toEqual([1, 2, 3]);
    expect(g[1]![0]!.t - g[0]![0]!.t).toBeCloseTo(1.2, 1);
    expect(g[2]![0]!.t - g[1]![0]!.t).toBeCloseTo(1.15, 1);
    expect(g.map((v) => v[0]!.z.delay)).toEqual([0.75, 0.7, 0.65]);
    // 획은 가로, 너비 46, 밤손님 자리를 가운데로 둔다
    const want: Array<Array<[number, number]>> = [[[520, 0]], [[380, -70], [520, 70]], [[440, -110], [360, 0], [520, 110]]];
    g.forEach((v, i) =>
      v.forEach((l, j) => {
        const [len, dy] = want[i]![j]!;
        expect(l.z.angle).toBe(0);
        expect(l.z.color).toBe(P.cinnabar);
        expect(l.z.shape).toEqual({ kind: 'line', len, width: 46 });
        const m = lineMid(l.z);
        expect(m.x).toBeCloseTo(player.x, 6);
        expect(m.y).toBeCloseTo(player.y + dy, 6);
      }),
    );
    expect(hurtAt.length).toBe(2);
    expect(hurtAt[0]!).toBeGreaterThanOrEqual(0.75 - 1e-6);
    expect(hurtAt[1]!).toBeGreaterThanOrEqual(1.2 + 1.15 + 0.65 - DT);
    expect(player.damageTaken).toBeCloseTo(28);
  });

  it('회초리: 가까이 오면 겨눈 쪽으로 부채꼴(150, 1.6 rad)을 0.55초 전조 뒤 친다 · 소집은 학동 여섯', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'hunjang', player.x + 100, player.y);
    holdStill(e);
    sim(e).attacks = Enemies.get('hunjang').attacks!.slice();
    sim(e).baseSpeed = 0;
    for (let i = 0; i < 3; i++) sim(e).cds.push(0);
    only(e, 2);
    let cone: Zone | undefined;
    runTicks(world, 300, {}, () => (cone = world.zones.find((z) => z.ownerId === e.id && z.shape.kind === 'cone')) !== undefined);
    expect(cone!.shape).toEqual({ kind: 'cone', r: 150, arc: 1.6 });
    expect(cone!.delay).toBeCloseTo(0.55);
    expect(ad(cone!.angle, Math.PI)).toBeCloseTo(0, 1);
    const t0 = world.time;
    const at = firstHurt(world, player, Math.round(1 / DT));
    expect(at - t0).toBeGreaterThanOrEqual(0.5);
    expect(player.damageTaken).toBeCloseTo(14);
    only(e, 1);
    const kids = (): number => world.enemies.filter((o) => !o.dead && o.defId === 'hakdong').length;
    runTicks(world, 300, {}, () => kids() >= 6);
    expect(kids()).toBe(6);
  });
});

describe('정8 금궤지기', () => {
  it('궤 열기: 빛살 여덟이 0.22초 간격으로 2.7 rad 를 훑고, 넷째가 처음 겨눈 자리를 지난다. 그동안 서 있는다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'geumgwejigi', player.x + 300, player.y);
    only(e, 2);
    expect(untilExec(world, e)).toBeGreaterThanOrEqual(Math.round(1 / DT) - 1);
    const a = Math.atan2(player.y - e.y, player.x - e.x);
    const t0 = world.time;
    const pos = { x: e.x, y: e.y };
    let moved = 0;
    let at = Infinity;
    const { zones } = watch(world, e, Math.round(2.5 / DT), () => {
      moved = Math.max(moved, Math.hypot(e.x - pos.x, e.y - pos.y));
      if (at === Infinity && player.damageTaken > 0) at = world.time - t0;
    });
    const beams = zones.filter((l) => l.z.visual === 'beam');
    expect(beams.length).toBe(8);
    const dir = Math.sign(ad(beams[1]!.z.angle, beams[0]!.z.angle));
    beams.forEach((l, k) => {
      expect(l.z.shape).toEqual({ kind: 'line', len: 560, width: 40 });
      expect(l.z.color).toBe(P.dawn);
      expect(l.z.delay).toBeCloseTo(0.8 + 0.22 * k, 6);
      expect(ad(l.z.angle, beams[0]!.z.angle)).toBeCloseTo(ad(beams[0]!.z.angle + dir * 0.39 * k, beams[0]!.z.angle), 6);
      expect(Math.hypot(l.z.x - pos.x, l.z.y - pos.y)).toBeLessThan(1);
    });
    expect(ad(beams[3]!.z.angle, a)).toBeCloseTo(0, 6);
    // 가만히 서 있으면 넷째 빛살(1.46초)에 한 번 맞는다
    expect(at).toBeGreaterThanOrEqual(1.46 - DT);
    expect(at).toBeLessThan(1.6);
    expect(player.damageTaken).toBeCloseTo(16);
    expect(moved).toBeLessThan(2);
  });

  it('몸으로 맞는 피해를 덜 받는다(phys 0.8) · 살깃은 다섯 발(2.4초)', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'geumgwejigi', player.x + 300, player.y);
    const hp = e.hp;
    playerCtx(player).hit(e, { damage: 100, raw: true });
    expect(hp - e.hp).toBeCloseTo(80);
    only(e, 1);
    untilExec(world, e);
    const { shots } = watch(world, e, 20);
    const quills = shots.filter((s) => s.defId === 'eb.quill');
    expect(quills.length).toBe(5);
    expect(quills[0]!.life).toBeCloseTo(2.4, 1);
    // 살깃은 0.4초에 멈춰 0.8초까지 떠 있다가 곧게 간다: 2.4초 수명이면 떠난 뒤에도 밤손님 자리를 지난다
    const q = world.projectiles.find((p) => p.id === quills[0]!.id)!;
    runTicks(world, 120, {}, () => q.age >= 0.45);
    const hang = { x: q.x, y: q.y };
    runTicks(world, 120, {}, () => q.age >= 0.75);
    expect(Math.hypot(q.x - hang.x, q.y - hang.y)).toBeLessThan(1);
    runTicks(world, 120, {}, () => q.age >= 1.2);
    expect(q.dead).toBe(false);
    expect(Math.hypot(q.x - hang.x, q.y - hang.y)).toBeGreaterThan(150);
  });
});

describe('정9 파루', () => {
  it('북: 0.45초 간격으로 세 번 쳐서 옥수수알 고리 셋(짝수 번째는 π/12 돌린다), 친 수가 머리 위 도장에 뜬다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'paru', player.x + 320, player.y);
    expect(Enemies.get('paru').headNumber).toBe('paru_n');
    only(e, 0);
    expect(untilExec(world, e)).toBeGreaterThanOrEqual(Math.round(0.5 / DT) - 1);
    const texts0 = world.fx.filter((f) => f.kind === 'text').length;
    const { shots } = watch(world, e, Math.round(1.1 / DT));
    const g = byTime(shots.filter((s) => s.defId === 'eb.kernel'));
    expect(g.map((v) => v.length)).toEqual([12, 12, 12]);
    expect(g[1]![0]!.t - g[0]![0]!.t).toBeCloseTo(0.45, 1);
    expect(e.data.paru_n).toBe(3);
    // 둘째 고리는 첫 고리에서 반 칸(π/12) 돈다: 첫 고리의 어느 탄과도 π/12 떨어져 있다
    for (const s of g[1]!) {
      const gap = Math.min(...g[0]!.map((f) => Math.abs(ad(s.angle, f.angle))));
      expect(gap).toBeCloseTo(Math.PI / 12, 6);
    }
    // 친 수는 머리 위 도장으로 그린다. 같은 수를 글로 겹쳐 띄우지 않는다
    expect(headNumberOf(e)).toBe(3);
    expect(world.fx.filter((f) => f.kind === 'text').length).toBe(texts0);
  });

  it('서른셋째 북은 고리 대신 파루: 제자리 원 440 이 2.2초 뒤 터지고, 수는 0 으로 돌아간다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'paru', player.x + 320, player.y);
    e.data.paru_n = 30;
    only(e, 0);
    untilExec(world, e);
    const flashes = countFx(world, 'flash');
    const pos = { x: e.x, y: e.y };
    let moved = 0;
    const { shots, zones } = watch(world, e, Math.round(3.4 / DT), () => {
      moved = Math.max(moved, Math.hypot(e.x - pos.x, e.y - pos.y));
    });
    expect(shots.filter((s) => s.defId === 'eb.kernel').length).toBe(24);
    const paru = zones.filter((l) => l.z.visual === 'dawn');
    expect(paru.length).toBe(1);
    expect(paru[0]!.z.shape).toEqual({ kind: 'circle', r: 440 });
    expect(paru[0]!.z.color).toBe(P.dawn);
    expect(paru[0]!.z.delay).toBeCloseTo(2.2);
    expect(paru[0]!.z.duration).toBe(0);
    expect(countFx(world, 'flash')).toBe(flashes + 1);
    expect(e.data.paru_n).toBe(0);
    // 도장이 사라지는 틱에 33 을 글로 한 번 띄운다
    expect(headNumberOf(e)).toBe(0);
    expect(world.fx.filter((f) => f.kind === 'text').map((f) => f.str)).toEqual(['33']);
    expect(moved).toBeLessThan(2);
  });

  it('소리꾼 부르기: 뒷소리 셋이 파루의 무리에 든다', () => {
    const { world, player } = arena();
    const flock = spawnTestFlock(world, [{ enemy: 'paru', count: 1 }, { enemy: 'byeongari', count: 2 }], player.x + 320, player.y);
    const e = flock[0]!;
    only(e, 1);
    const callers = (): number => world.enemies.filter((o) => !o.dead && o.defId === 'dwitsori' && o.flockId === e.flockId).length;
    runTicks(world, 400, {}, () => callers() >= 3);
    expect(callers()).toBe(3);
  });
});

describe('정10 삼족계', () => {
  it('세 발: 표적 둘레 100 에 발자국 셋(70)이 0.6 · 0.85 · 1.1초에 터지고, 그때마다 불씨 셋. 가만히 서 있으면 산다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'samjokgye', player.x + 260, player.y);
    only(e, 0);
    untilExec(world, e);
    const t0 = world.time;
    const { shots, zones } = watch(world, e, Math.round(3.2 / DT));
    const feet = zones.filter((l) => l.z.visual === 'slam');
    expect(feet.length).toBe(3);
    expect(feet.map((l) => l.z.delay)).toEqual([0.6, 0.85, 1.1]);
    for (const l of feet) {
      expect(l.z.shape).toEqual({ kind: 'circle', r: 70 });
      expect(l.z.color).toBe(P.dawn);
      expect(Math.hypot(l.z.x - player.x, l.z.y - player.y)).toBeCloseTo(100, 6);
    }
    // 발자국끼리 120°
    const ang = feet.map((l) => Math.atan2(l.z.y - player.y, l.z.x - player.x));
    expect(Math.abs(ad(ang[1]!, ang[0]!))).toBeCloseTo((2 * Math.PI) / 3, 6);
    const embers = byTime(shots.filter((s) => s.defId === 'eb.ember'));
    expect(embers.map((v) => v.length)).toEqual([3, 3, 3]);
    embers.forEach((v, k) => {
      expect(v[0]!.t - t0).toBeCloseTo([0.6, 0.85, 1.1][k]!, 1);
      for (const s of v) expect(Math.hypot(s.x - feet[k]!.z.x, s.y - feet[k]!.z.y)).toBeLessThan(8);
    });
    expect(player.damageTaken).toBe(0);
  });

  it('세 발: 발자국을 밟고 있으면 맞는다(전조 0.6초 뒤)', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'samjokgye', player.x + 260, player.y);
    only(e, 0);
    untilExec(world, e);
    runTicks(world, 2);
    const t0 = world.time;
    const first = world.zones.find((z) => z.ownerId === e.id && z.visual === 'slam' && z.delay === 0.6)!;
    player.x = first.x;
    player.y = first.y;
    const at = firstHurt(world, player, Math.round(1 / DT));
    expect(at - t0).toBeGreaterThanOrEqual(0.55);
    expect(player.damageTaken).toBeGreaterThan(0);
  });

  it('해 흉내는 울음(360)이다 · 불에 덜 탄다 · 날지 않는다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'samjokgye', player.x + 260, player.y);
    expect(e.flying).toBe(false);
    expect(Enemies.get('samjokgye').resist?.fire).toBe(0.4);
    only(e, 2);
    runTicks(world, 600, {}, () => e.crow > 0);
    expect(e.anim).toBe('crow');
    expect(sim(e).crowRadius).toBe(360);
    // 다 차면(4초) 안에 선 밤손님이 탄다
    runTicks(world, Math.round(5 / DT), {}, () => player.damageTaken > 0);
    expect(player.damageTaken).toBeCloseTo(20);
  });
});

describe('N6 정예: 다른 묶음의 닭과 함께', () => {
  it('파루가 깐 새벽(dawn 색)을 무리의 뒷소리가 받아 운다', () => {
    const { world, player } = arena();
    const flock = spawnTestFlock(world, [{ enemy: 'paru', count: 1 }, { enemy: 'dwitsori', count: 2 }], player.x + 320, player.y);
    const e = flock[0]!;
    const echoes = flock.slice(1);
    for (const d of echoes) holdStill(d);
    e.data.paru_n = 30;
    only(e, 0);
    untilExec(world, e);
    let burst = Infinity;
    let echo = Infinity;
    runTicks(world, Math.round(4 / DT), {}, () => {
      const paru = world.zones.find((z) => z.ownerId === e.id && z.visual === 'dawn');
      if (burst === Infinity && paru !== undefined && paru.age >= paru.delay) burst = world.time;
      if (echo === Infinity && world.zones.some((z) => echoes.some((d) => d.id === z.ownerId) && z.visual === 'dawn' && z.color === P.dawnHot)) echo = world.time;
      return echo < Infinity;
    });
    expect(burst).toBeLessThan(Infinity);
    expect(echo).toBeGreaterThanOrEqual(burst);
    expect(echo - burst).toBeLessThan(0.6);
  });

  it('훈장이 부른 학동은 훈장 둘레(60)에 줄을 선다. 밤손님에게 몰려가지 않는다', () => {
    const { world, player } = arena();
    const flock = spawnTestFlock(world, [{ enemy: 'hunjang', count: 1 }, { enemy: 'byeongari', count: 1 }], player.x + 320, player.y);
    const e = flock[0]!;
    holdStill(flock[1]!);
    only(e, 1);
    const kids = (): Enemy[] => world.enemies.filter((o) => !o.dead && o.defId === 'hakdong' && o.flockId === e.flockId);
    runTicks(world, 300, {}, () => kids().length >= 6);
    for (let i = 0; i < sim(e).cds.length; i++) sim(e).cds[i] = 1e9;
    runTicks(world, Math.round(3 / DT));
    expect(kids().length).toBe(6);
    for (const k of kids()) {
      expect(Math.hypot(k.x - e.x, k.y - e.y)).toBeLessThan(75);
      expect(Math.hypot(k.x - player.x, k.y - player.y)).toBeGreaterThan(150);
    }
  });

  it('쌍란에서 갈라진 반숙은 무리에 들지만, 쌍란이 쓰러져도 대장을 물려받지 않는다', () => {
    const { world, player } = arena();
    const flock = spawnTestFlock(world, [{ enemy: 'ssangnan', count: 1 }, { enemy: 'amtak', count: 1 }], player.x + 300, player.y);
    const e = flock[0]!;
    for (const m of flock) holdStill(m);
    const ctx = playerCtx(player);
    ctx.hit(e, { damage: e.maxHp * 0.6, raw: true });
    const halves = world.enemies.filter((o) => !o.dead && o.defId === 'bansuk');
    expect(halves.length).toBe(2);
    ctx.hit(e, { damage: e.maxHp, raw: true });
    expect(e.dead).toBe(true);
    runTicks(world, Math.round(2 / DT));
    const heir = world.enemies.find((o) => !o.dead && o.flockId === e.flockId && o.leader);
    expect(heir?.defId).toBe('amtak');
    for (const b of halves) expect(b.leader).toBe(false);
  });
});

describe('N6 정예: 봇이 싸우는 사냥 길목', () => {
  it.each(MINE)('%s: 대장으로 서서 수식어 둘을 달고, 글로 읽는 공격을 쓰다가 잡힌다', (id) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const { world, log } = makeTestWorld({ seed: 11, idle: false, spec: { kind: 'hunt', objective: 'hunt', eliteId: id } });
      const mark = world.enemies.find((e) => e.defId === id)!;
      expect(mark.leader).toBe(true);
      expect(mark.affixes.length).toBe(2);
      const frames: Array<InputFrame | null> = [];
      let scripted = 0;
      let laid = 0;
      const seen = new Set<number>();
      for (let t = 0; t < 120 / DT && !log.cleared && !log.wiped; t++) {
        botInputs(world, frames, 1);
        world.step(frames);
        const s = sim(mark);
        if (!mark.dead && s.state === ST_EXEC && s.attacks![s.atk]!.kind === 'script') scripted++;
        for (const z of world.zones) {
          if (z.ownerId !== mark.id || z.team !== 1 || seen.has(z.id)) continue;
          seen.add(z.id);
          laid++;
        }
        world.fx.length = 0;
      }
      // 정예마다 글로 읽는 공격을 여러 번 썼다(이장 · 쌍란 · 파루처럼 탄만 쏘는 것은 장판 대신 시간으로 본다)
      expect(scripted).toBeGreaterThan(60);
      if (!['ijang', 'ssangnan', 'paru'].includes(id)) expect(laid).toBeGreaterThan(2);
      expect(log.kills.some((k) => k.enemyId === mark.id)).toBe(true);
      expect(log.cleared).toBe(true);
      expect(log.wiped).toBe(false);
      expect(warn.mock.calls.map((c) => String(c[0]))).toEqual([]);
    } finally {
      warn.mockRestore();
    }
  });
});

describe('N6 정예: 여럿이 한 싸움에', () => {
  it.each([
    ['ijang', 'oebari'],
    ['jubangjang', 'jeongigui', 'ssangnan'],
    ['hunjang', 'geumgwejigi', 'paru', 'samjokgye', 'gambyeolsa'],
  ])('%s 들이 초경 무리와 섞여도 저마다 글로 읽는 공격을 쓰고, 봇이 다 잡는다', (...ids) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const { world, player, log } = makeTestWorld({ seed: 5, idle: false });
      const marks = ids.map((id, i) => {
        const a = (i / ids.length) * Math.PI * 2;
        const f = spawnTestFlock(world, [{ enemy: id, count: 1 }, { enemy: 'amtak', count: 2 }], player.x + Math.cos(a) * 420, player.y + Math.sin(a) * 420);
        return f[0]!;
      });
      const scripted = new Map<string, number>(ids.map((id) => [id, 0]));
      const frames: Array<InputFrame | null> = [];
      for (let t = 0; t < 240 / DT && !marks.every((m) => m.dead) && !log.wiped; t++) {
        botInputs(world, frames, 1);
        world.step(frames);
        for (const m of marks) {
          const s = sim(m);
          if (!m.dead && s.state === ST_EXEC && s.attacks![s.atk]!.kind === 'script') scripted.set(m.defId, scripted.get(m.defId)! + 1);
        }
        world.fx.length = 0;
      }
      for (const id of ids) expect(scripted.get(id), id).toBeGreaterThan(0);
      expect(marks.map((m) => m.dead)).toEqual(ids.map(() => true));
      expect(log.wiped).toBe(false);
      expect(warn.mock.calls.map((c) => String(c[0]))).toEqual([]);
    } finally {
      warn.mockRestore();
    }
  });
});
