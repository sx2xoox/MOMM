/**
 * N4 사경 닭: hakdong · yangbandak · seoja · howi · ginkkori · ogolgye · baekbong · hwaechigi, 탄 eb.quill.
 * 닭마다 그 닭의 한 생각이 엔진 위에서 실제로 일어나는지, 전조가 먼저 보이는지 본다(docs/plan/enemies.md 6장).
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { allProblems, checkContent } from '@/content/_lib/gate';
import { P } from '@/render/palette';
import { Enemies, Projectiles } from '@/sim/registry';
import { countFx, holdStill, makeTestWorld, playerCtx, runTicks, spawnTestEnemy, spawnTestFlock } from '@/sim/testkit';
import { DT } from '@/sim/types';
import type { Enemy, Player, Zone } from '@/sim/types';
import type { SimZone } from '@/sim/internal';
import type { World } from '@/sim/world';
import { gateEnv } from './_gate';

const IDS = ['hakdong', 'yangbandak', 'seoja', 'howi', 'ginkkori', 'ogolgye', 'baekbong', 'hwaechigi'] as const;
const SOURCES = import.meta.glob(
  [
    '/src/content/enemies/hakdong.ts',
    '/src/content/enemies/yangbandak.ts',
    '/src/content/enemies/seoja.ts',
    '/src/content/enemies/howi.ts',
    '/src/content/enemies/ginkkori.ts',
    '/src/content/enemies/ogolgye.ts',
    '/src/content/enemies/baekbong.ts',
    '/src/content/enemies/hwaechigi.ts',
    '/src/content/projectiles/eb-quill.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

/** 싸움 하나. 밤손님은 (0, 0) 에 서서 쉽게 쓰러지지 않는다 */
function arena(seed = 7): { world: World; player: Player } {
  const t = makeTestWorld({ seed });
  tough(t.player);
  return t;
}

function tough(p: Player): void {
  p.maxHp = 1e6;
  p.hp = 1e6;
  p.iframes = 0;
}

/** n 초 돌린다. 밤손님은 내내 무적 없이 버틴다 */
function hold(world: World, player: Player, sec: number): void {
  runTicks(world, Math.round(sec / DT), {}, () => {
    tough(player);
    return false;
  });
}

const dist = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);
const speed = (e: Enemy): number => Math.hypot(e.vx, e.vy);
const ad = (a: number, b: number): number => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** 밤손님이 받는 장판 둔화(엔진 안쪽 값) */
function zoneSlow(p: Player): number {
  return (p as unknown as { zoneSlow: number }).zoneSlow;
}

interface Shot {
  id: number;
  t: number;
  x: number;
  y: number;
  angle: number;
  speed: number;
  damage: number;
  life: number;
}

/** 틱을 돌리며 그 닭이 새로 쏜 그 탄을 처음 본 때와 함께 모은다 */
function collect(world: World, owner: Enemy, proj: string, ticks: number, each?: () => void): Shot[] {
  const seen = new Map<number, Shot>();
  runTicks(world, ticks, {}, () => {
    for (const p of world.projectiles) {
      if (p.team !== 1 || p.ownerId !== owner.id || p.defId !== proj || seen.has(p.id)) continue;
      seen.set(p.id, { id: p.id, t: world.time, x: p.x, y: p.y, angle: p.angle, speed: p.speed, damage: p.damage, life: p.life });
    }
    each?.();
    return false;
  });
  return [...seen.values()];
}

/** 쏜 때로 묶는다 (같은 틱에 나온 탄끼리) */
function volleys(shots: Shot[]): Shot[][] {
  const out: Shot[][] = [];
  for (const s of [...shots].sort((a, b) => a.t - b.t)) {
    const last = out[out.length - 1];
    if (last !== undefined && Math.abs(last[0]!.t - s.t) < DT / 2) last.push(s);
    else out.push([s]);
  }
  return out;
}

describe('N4 사경 닭: 등록과 문지기', () => {
  it('여덟 닭과 살깃이 명세의 수치로 등록되어 있다', () => {
    for (const id of IDS) expect(Enemies.find(id), id).toBeDefined();
    expect(Enemies.get('hakdong').noLeader).toBe(true);
    expect(Enemies.get('hakdong').tier).toBe('fodder');
    expect(Enemies.get('yangbandak').tier).toBe('heavy');
    expect(Enemies.get('howi').resist).toEqual({ phys: 0.75 });
    expect(Enemies.get('ogolgye').resist).toEqual({ shadow: 0.5, moon: 1.3 });
    // 매복은 onTick 이 낸다(걷는 그림이 멈추지 않게). 숨어 있는 닭은 벨 채비가 늘 되어 있다
    expect(Enemies.get('ogolgye').move).toEqual({ kind: 'chase' });
    expect(Enemies.get('ogolgye').attacks?.[0]?.warmup).toBe(0);
    expect(Enemies.get('hwaechigi').flying).toBe(true);
    const q = Projectiles.get('eb.quill');
    expect(q.motion).toEqual({ kind: 'hang', hold: 0.8, then: 560 });
    expect(q.look).toEqual({ shape: 'feather', scale: 1.75, color: P.persimmon, core: P.dawnHot, trail: 'line', glow: 0.25 });
    expect(q.radius).toBe(6);
  });

  it('정의와 소스가 문지기를 지나고, 공격마다 전조가 있다', () => {
    expect(Object.keys(SOURCES).length).toBe(9);
    const check = { enemies: IDS.map((id) => Enemies.get(id)), projectiles: [Projectiles.get('eb.quill')] };
    const problems = allProblems(checkContent(check, gateEnv({ sources: SOURCES })));
    expect(problems, problems.join('\n')).toEqual([]);
    for (const id of IDS) for (const a of Enemies.get(id).attacks ?? []) expect(a.windup, `${id} ${a.kind}`).toBeGreaterThanOrEqual(0.35);
  });
});

describe('학동 hakdong', () => {
  it('대장이 서 있으면 대장 둘레 60 의 제자리에 가서 선다. 표적에게는 오지 않는다', () => {
    const { world, player } = arena();
    const flock = spawnTestFlock(world, [{ enemy: 'amtak', count: 1 }, { enemy: 'hakdong', count: 4 }], 600, 0);
    const lead = flock[0]!;
    holdStill(lead);
    const kids = flock.slice(1);
    hold(world, player, 3);
    for (const k of kids) {
      expect(dist(k, lead)).toBeGreaterThan(48);
      expect(dist(k, lead)).toBeLessThan(72);
      expect(speed(k)).toBeLessThan(25);
      expect(dist(k, player)).toBeGreaterThan(450);
    }
    // 저마다 다른 자리(제 번호로 정한 각)에 선다
    const angles = kids.map((k) => Math.atan2(k.y - lead.y, k.x - lead.x));
    for (let i = 0; i < angles.length; i++) for (let j = i + 1; j < angles.length; j++) expect(Math.abs(ad(angles[i]!, angles[j]!))).toBeGreaterThan(0.4);
  });

  it('표적이 150 안에 들어오면 그때는 덤빈다', () => {
    const { world, player } = arena();
    const flock = spawnTestFlock(world, [{ enemy: 'amtak', count: 1 }, { enemy: 'hakdong', count: 3 }], 600, 0);
    holdStill(flock[0]!);
    hold(world, player, 2.5);
    const k = flock[1]!;
    player.x = k.x - 110;
    player.y = k.y;
    const d0 = dist(k, player);
    hold(world, player, 0.5);
    expect(dist(k, player)).toBeLessThan(d0 - 35);
  });

  it('대장을 잃으면 줄도 없어진다: 떼로 몰려든다', () => {
    const { world, player } = arena();
    const flock = spawnTestFlock(world, [{ enemy: 'amtak', count: 1 }, { enemy: 'hakdong', count: 4 }], 600, 0);
    const lead = flock[0]!;
    holdStill(lead);
    const kids = flock.slice(1);
    hold(world, player, 2);
    const before = kids.map((k) => dist(k, player));
    playerCtx(player).hit(lead, { damage: 1e7, raw: true });
    // 굳음 0.8초(밖으로 튕긴다) · 물려받을 닭을 찾는 1.6초(학동은 물려받지 않는다) 동안은 헤매고, 그 뒤로는 곧장 몰려든다
    hold(world, player, 2);
    const lost = kids.map((k) => dist(k, player));
    hold(world, player, 2.5);
    kids.forEach((k, i) => {
      expect(dist(k, player)).toBeLessThan(before[i]! - 180);
      // 한 번 몰려들기 시작하면 2.5초 동안 200 넘게 다가온다(걸음 100)
      expect(dist(k, player)).toBeLessThan(lost[i]! - 200);
    });
  });
});

describe('양반닭 yangbandak', () => {
  function cough(): { world: World; player: Player; lord: Enemy; kids: Enemy[]; laid: Zone[]; windup: number } {
    const { world, player } = arena();
    const flock = spawnTestFlock(world, [{ enemy: 'yangbandak', count: 1 }, { enemy: 'hakdong', count: 4 }], 340, 0);
    const lord = flock[0]!;
    expect(lord.leader).toBe(true);
    const lines = (): Zone[] => world.zones.filter((z) => !z.dead && z.team === 1 && z.ownerId === lord.id && z.shape.kind === 'line');
    let windup = 0;
    runTicks(world, Math.round(6 / DT), {}, () => {
      tough(player);
      if (lord.anim === 'windup') windup++;
      return lines().length > 0;
    });
    return { world, player, lord, kids: flock.slice(1), laid: lines(), windup };
  }

  it('헛기침: 0.9초 전조 뒤 무리 닭마다 표적이 선 자리로 선(380 · 26 · 0.7초)을 깔고, 터질 때 닭을 그 선으로 날려 보낸다', () => {
    const { world, player, kids, laid, windup } = cough();
    expect(windup).toBeGreaterThanOrEqual(Math.round(0.9 / DT) - 1);
    expect(laid.length).toBe(4);
    for (const z of laid) {
      expect(z.shape).toEqual({ kind: 'line', len: 380, width: 26 });
      expect(z.visual).toBe('slam');
      expect(z.delay).toBeCloseTo(0.7, 5);
      expect(z.duration).toBe(0);
      expect((z as SimZone).damage).toBeCloseTo(10);
      // 선은 전부 표적이 선 자리로 향한다
      expect(ad(z.angle, Math.atan2(player.y - z.y, player.x - z.x))).toBeCloseTo(0, 5);
    }
    // 선은 아직 전조다. 가만히 서 있으면 터질 때 한 번 맞는다(열 줄이 겹쳐도 한 번)
    const from = kids.map((k) => ({ x: k.x, y: k.y }));
    expect(player.damageTaken).toBe(0);
    runTicks(world, Math.round(0.75 / DT));
    expect(player.damageTaken).toBeCloseTo(10);
    runTicks(world, Math.round(0.2 / DT));
    kids.forEach((k, i) => {
      const f = from[i]!;
      expect(dist(k, f)).toBeGreaterThan(230);
      // 표적 쪽으로 날아갔다
      expect(dist(k, player)).toBeLessThan(dist(f, player) - 150);
    });
  });

  it('선은 한 점으로 모인다: 전조 동안 옆으로 비켜서면 다 빗나간다', () => {
    const { world, player } = cough();
    runTicks(world, Math.round(0.4 / DT), { my: 1 });
    expect(player.y).toBeGreaterThan(60);
    runTicks(world, Math.round(0.4 / DT));
    expect(player.damageTaken).toBe(0);
  });

  it('무리가 없으면 헛기침도 없다(선을 깔지 않는다)', () => {
    const { world, player } = arena();
    const lord = spawnTestEnemy(world, 'yangbandak', 380, 0);
    hold(world, player, 8);
    expect(world.zones.filter((z) => z.ownerId === lord.id && z.shape.kind === 'line')).toHaveLength(0);
    expect(player.damageTaken).toBe(0);
  });
});

describe('서자 seoja', () => {
  it('대장이 아니면 무리 뒤에서 거리를 재며 마지못해 깃 한 발(300 · 7)', () => {
    const { world, player } = arena();
    const flock = spawnTestFlock(world, [{ enemy: 'amtak', count: 1 }, { enemy: 'seoja', count: 1 }], 260, 0);
    holdStill(flock[0]!);
    const s = flock[1]!;
    expect(s.leader).toBe(false);
    const d0 = dist(s, player);
    const shots = collect(world, s, 'eb.feather', Math.round(4.2 / DT), () => tough(player));
    expect(shots.length).toBe(1);
    expect(shots[0]!.speed).toBeCloseTo(300);
    expect(shots[0]!.damage).toBeCloseTo(7);
    // 200 ~ 320 안이라 다가오지 않는다
    expect(Math.abs(dist(s, player) - d0)).toBeLessThan(40);
  });

  it('대장이면 곧장 걸어오고(70 × 1.35), 깃 다섯 발 부채 셋을 0.28초 간격으로 돌려 가며 쏜다(320 · 9)', () => {
    const { world, player } = arena();
    const flock = spawnTestFlock(world, [{ enemy: 'seoja', count: 1 }, { enemy: 'hakdong', count: 2 }], 280, 0);
    const s = flock[0]!;
    expect(s.leader).toBe(true);
    const d0 = dist(s, player);
    hold(world, player, 1);
    expect(dist(s, player)).toBeLessThan(d0 - 60);
    expect(speed(s)).toBeGreaterThan(80);
    expect(speed(s)).toBeLessThan(110);

    let pos: { x: number; y: number } | null = null;
    let moved = 0;
    const shots = collect(world, s, 'eb.feather', Math.round(2.4 / DT), () => {
      tough(player);
      if (s.anim === 'attack') {
        if (pos === null) pos = { x: s.x, y: s.y };
        else moved = Math.max(moved, dist(s, pos));
      }
    });
    const v = volleys(shots);
    expect(v.map((g) => g.length)).toEqual([5, 5, 5]);
    expect(v[1]![0]!.t - v[0]![0]!.t).toBeCloseTo(0.28, 1);
    expect(v[2]![0]!.t - v[1]![0]!.t).toBeCloseTo(0.28, 1);
    for (const g of v) {
      const as = g.map((q) => q.angle).sort((a, b) => a - b);
      expect(as[4]! - as[0]!).toBeCloseTo(0.7, 5);
      for (const q of g) {
        expect(q.speed).toBeCloseTo(320);
        expect(q.damage).toBeCloseTo(9);
      }
    }
    // 부채마다 0.12 씩 돈다(밤손님이 가만히 서 있으니 겨눔은 거의 같다)
    const mid = (g: Shot[]): number => [...g].sort((a, b) => a.angle - b.angle)[2]!.angle;
    expect(ad(mid(v[1]!), mid(v[0]!))).toBeCloseTo(0.12, 1);
    expect(ad(mid(v[2]!), mid(v[1]!))).toBeCloseTo(0.12, 1);
    // 다 쏠 때까지 서 있는다
    expect(moved).toBeLessThan(3);
  });

  it('대장이면 부채를 다 쏜 뒤 0.4초는 선 채로 숨을 돌리고 다시 걸어온다', () => {
    const { world, player } = arena();
    const flock = spawnTestFlock(world, [{ enemy: 'seoja', count: 1 }, { enemy: 'hakdong', count: 1 }], 420, 0);
    holdStill(flock[1]!);
    const s = flock[0]!;
    runTicks(world, 600, {}, () => {
      tough(player);
      return s.anim === 'attack';
    });
    runTicks(world, 120, {}, () => s.anim !== 'attack');
    const at = { x: s.x, y: s.y };
    hold(world, player, 0.3);
    expect(dist(s, at)).toBeLessThan(4);
    hold(world, player, 0.6);
    expect(dist(s, at)).toBeGreaterThan(20);
  });

  it('대장이 쓰러지면 서자가 물려받아 탄막을 편다', () => {
    const { world, player } = arena();
    const flock = spawnTestFlock(world, [{ enemy: 'amtak', count: 1 }, { enemy: 'seoja', count: 2 }], 300, 0);
    holdStill(flock[0]!);
    hold(world, player, 0.5);
    playerCtx(player).hit(flock[0]!, { damage: 1e7, raw: true });
    hold(world, player, 2.6);
    const heir = flock.slice(1).find((e) => e.leader);
    expect(heir).toBeDefined();
    expect(heir!.affixes.length).toBeGreaterThan(0);
    const shots = collect(world, heir!, 'eb.feather', Math.round(5 / DT), () => tough(player));
    expect(volleys(shots).some((g) => g.length === 5)).toBe(true);
  });
});

describe('호위 howi', () => {
  it('대장에서 표적 쪽으로 70 나간 자리에 가서 막아서고, 대장을 겨눈 탄을 대신 받는다', () => {
    const { world, player } = arena();
    const flock = spawnTestFlock(world, [{ enemy: 'amtak', count: 1 }, { enemy: 'howi', count: 1 }], 420, 120);
    const lead = flock[0]!;
    holdStill(lead);
    const h = flock[1]!;
    hold(world, player, 5);
    const a = Math.atan2(player.y - lead.y, player.x - lead.x);
    const g = { x: lead.x + Math.cos(a) * 70, y: lead.y + Math.sin(a) * 70 };
    expect(dist(h, g)).toBeLessThan(14);
    expect(speed(h)).toBeLessThan(10);
    // 대장을 겨눈 탄은 앞에 선 호위에서 멈춘다
    const hp = h.hp;
    playerCtx(player).shoot({ proj: 'p.pebble', angle: a + Math.PI, speed: 700, damage: 10, range: 900 });
    hold(world, player, 1);
    expect(h.hp).toBeLessThan(hp);
    expect(lead.hp).toBe(lead.maxHp);
  });

  it('대장이 없으면 제 발로 곧장 온다(62 × 1.25)', () => {
    const { world, player } = arena();
    const flock = spawnTestFlock(world, [{ enemy: 'amtak', count: 1 }, { enemy: 'howi', count: 1 }], 520, 0);
    const lead = flock[0]!;
    holdStill(lead);
    const h = flock[1]!;
    hold(world, player, 3);
    const d0 = dist(h, player);
    playerCtx(player).hit(lead, { damage: 1e7, raw: true });
    hold(world, player, 1.2);
    let top = 0;
    runTicks(world, 30, {}, () => {
      tough(player);
      top = Math.max(top, speed(h));
      return false;
    });
    expect(top).toBeGreaterThan(70);
    expect(top).toBeLessThan(86);
    expect(dist(h, player)).toBeLessThan(d0 - 60);
  });

  it('가까이 오면 0.55초 전조(원 70) 뒤 밀쳐낸다(12) · 몸으로 맞는 피해는 0.75 배', () => {
    const { world, player } = arena();
    const h = spawnTestEnemy(world, 'howi', 60, 0);
    // 다가오는 동안 몸으로 닿는 것은 보지 않는다. 전조가 뜨면 몸에 닿지 않는 50 에 선다
    player.iframes = 1e9;
    runTicks(world, 300, {}, () => h.anim === 'windup');
    expect(h.anim).toBe('windup');
    player.x = h.x - 50;
    player.y = h.y;
    player.iframes = 0;
    const tele = world.zones.find((z) => z.team === 1 && z.ownerId === h.id && z.visual === 'telegraph');
    expect(tele?.shape).toEqual({ kind: 'circle', r: 70 });
    expect(player.damageTaken).toBe(0);
    const wait = runTicks(world, 120, {}, () => player.damageTaken > 0);
    expect(wait).toBeGreaterThanOrEqual(Math.floor(0.55 / DT) - 1);
    expect(player.damageTaken).toBeCloseTo(12);

    const t = spawnTestEnemy(world, 'howi', -400, 300);
    holdStill(t);
    playerCtx(player).hit(t, { damage: 100, element: 'phys', raw: true });
    expect(t.maxHp - t.hp).toBeCloseTo(75);
  });
});

describe('긴꼬리 ginkkori', () => {
  it('살깃 셋을 부채(0.5)로 쏜다. 깃은 60쯤 나가 멈추고 0.8초까지 떠 있다가 560 으로 곧게 온다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'ginkkori', 360, 0);
    let windup = 0;
    runTicks(world, 600, {}, () => {
      tough(player);
      if (e.anim === 'windup') windup++;
      return world.projectiles.some((p) => p.ownerId === e.id && p.defId === 'eb.quill');
    });
    expect(windup).toBeGreaterThanOrEqual(Math.round(0.6 / DT) - 1);
    const qs = world.projectiles.filter((p) => p.ownerId === e.id && p.defId === 'eb.quill');
    expect(qs).toHaveLength(3);
    const aim = Math.atan2(player.y - e.y, player.x - e.x);
    const as = qs.map((p) => p.angle).sort((a, b) => a - b);
    expect(as[2]! - as[0]!).toBeCloseTo(0.5, 5);
    expect(ad(as[1]!, aim)).toBeCloseTo(0, 1);
    for (const p of qs) {
      expect(p.damage).toBeCloseTo(9);
      expect(p.life).toBeCloseTo(2.2, 1);
    }
    const q = qs.find((p) => p.angle === as[1])!;
    const start = { x: q.x, y: q.y };
    runTicks(world, Math.round(0.5 / DT));
    expect(q.speed).toBe(0);
    const hang = { x: q.x, y: q.y };
    expect(dist(hang, start)).toBeGreaterThan(50);
    expect(dist(hang, start)).toBeLessThan(75);
    runTicks(world, Math.round(0.25 / DT));
    expect(dist(q, hang)).toBeLessThan(0.5);
    runTicks(world, Math.round(0.1 / DT));
    expect(q.speed).toBeCloseTo(560);
    // 가만히 서 있으면 가운데 깃에 맞는다
    runTicks(world, Math.round(1 / DT), {}, () => player.damageTaken > 0);
    expect(player.damageTaken).toBeCloseTo(9);
  });

  it('깃이 떠 있는 동안 옆으로 비켜서면 맞지 않는다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'ginkkori', 360, 0);
    runTicks(world, 600, {}, () => {
      tough(player);
      return world.projectiles.some((p) => p.ownerId === e.id && p.defId === 'eb.quill');
    });
    // 깃 사이(가운데와 옆 깃의 한가운데)로 비킨다
    runTicks(world, Math.round(0.24 / DT), { my: -1 });
    runTicks(world, Math.round(1.3 / DT));
    expect(player.damageTaken).toBe(0);
  });
});

describe('오골계 ogolgye', () => {
  it('매복: 멀리 있으면 꼼짝 않고, 220 안에 들어오면 선 채로 0.5초 전조(선 250) 뒤 벤다(14)', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'ogolgye', 420, 0);
    const at = { x: e.x, y: e.y };
    hold(world, player, 3);
    expect(dist(e, at)).toBeLessThan(1);
    // 다가간다
    runTicks(world, 300, { mx: 1 }, () => dist(e, player) < 215);
    player.iframes = 0;
    const wake = runTicks(world, 30, {}, () => e.anim === 'windup');
    expect(wake).toBeLessThan(15);
    const tele = world.zones.find((z) => z.team === 1 && z.ownerId === e.id && z.visual === 'telegraph');
    // 전조 선의 폭은 몸 지름 + 6
    expect(tele?.shape).toEqual({ kind: 'line', len: 250, width: 13 * 2 + 6 });
    expect(player.damageTaken).toBe(0);
    const still = { x: e.x, y: e.y };
    const wait = runTicks(world, 120, {}, () => player.damageTaken > 0);
    expect(wait).toBeGreaterThanOrEqual(Math.floor(0.5 / DT) - 1);
    expect(player.damageTaken).toBeCloseTo(14);
    expect(dist(e, still)).toBeGreaterThan(100);
  });

  it('나온 지 10초가 지나면 스스로 깨어 쫓아온다(96 × 1.25)', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'ogolgye', 700, 0);
    const at = { x: e.x, y: e.y };
    hold(world, player, 9.5);
    expect(dist(e, at)).toBeLessThan(1);
    hold(world, player, 1);
    expect(e.data.og_awake).toBe(1);
    expect(dist(e, at)).toBeGreaterThan(40);
    expect(speed(e)).toBeGreaterThan(110);
    expect(speed(e)).toBeLessThan(130);
  });

  it('대장을 잃으면 숨어 있던 오골계가 다 깬다', () => {
    const { world, player } = arena();
    const flock = spawnTestFlock(world, [{ enemy: 'amtak', count: 1 }, { enemy: 'ogolgye', count: 2 }], 700, 0);
    holdStill(flock[0]!);
    const birds = flock.slice(1);
    hold(world, player, 2);
    const at = birds.map((b) => ({ x: b.x, y: b.y }));
    hold(world, player, 1);
    birds.forEach((b, i) => expect(dist(b, at[i]!)).toBeLessThan(1));
    playerCtx(player).hit(flock[0]!, { damage: 1e7, raw: true });
    hold(world, player, 2);
    birds.forEach((b, i) => {
      expect(b.data.og_awake).toBe(1);
      expect(dist(b, player)).toBeLessThan(dist(at[i]!, player) - 80);
    });
  });

  it('그늘은 0.5 배, 달은 1.3 배로 받는다', () => {
    const { world, player } = arena();
    const ctx = playerCtx(player);
    const took = (element: 'shadow' | 'moon'): number => {
      const e = spawnTestEnemy(world, 'ogolgye', 600, 300);
      holdStill(e);
      ctx.hit(e, { damage: 10, element, raw: true });
      return e.maxHp - e.hp;
    };
    expect(took('shadow')).toBeCloseTo(5);
    expect(took('moon')).toBeCloseTo(13);
  });

  it('나온 직후에 220 안으로 들어서도 먼저 쫓아오지 않는다: 선 채로 곧바로 벤다', () => {
    // 첫 베기를 미루면(엔진의 기본 0.8~2.4초) 깨어서 먼저 달려들고, 90 안으로 붙어 버려 베지 못한다
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const { world, player } = arena(seed);
      const e = spawnTestEnemy(world, 'ogolgye', 300, 0);
      const at = { x: e.x, y: e.y };
      runTicks(world, 120, { mx: 1 }, () => dist(e, player) < 220);
      const t = runTicks(world, 30, {}, () => e.anim === 'windup');
      expect(e.anim, `seed ${seed}`).toBe('windup');
      expect(t, `seed ${seed}`).toBeLessThanOrEqual(7);
      expect(dist(e, at), `seed ${seed}`).toBeLessThan(16);
    }
  });

  it('숨어 있는 동안 맞으면 깨어 쫓아온다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'ogolgye', 600, 0);
    hold(world, player, 1);
    expect(dist(e, { x: 600, y: 0 })).toBeLessThan(1);
    playerCtx(player).hit(e, { damage: 1, raw: true });
    hold(world, player, 1.5);
    expect(dist(e, player)).toBeLessThan(600 - 150);
  });

  it('깬 뒤 걸을 때 걷는 그림이 돈다(몸짓이 틱마다 첫 장으로 돌아가지 않는다)', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'ogolgye', 900, 0);
    hold(world, player, 10.2);
    expect(e.data.og_awake).toBe(1);
    let walked = 0;
    runTicks(world, 60, {}, () => {
      tough(player);
      if (e.anim === 'walk') walked = Math.max(walked, e.animT);
      return false;
    });
    expect(walked).toBeGreaterThan(0.8);
  });

  it('베고 난 뒤 0.5초는 선 채로 숨을 돌린다(그 틈에 받아칠 수 있다)', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'ogolgye', 180, 0);
    runTicks(world, 300, {}, () => e.anim === 'attack');
    runTicks(world, 60, {}, () => e.anim !== 'attack');
    const at = { x: e.x, y: e.y };
    hold(world, player, 0.4);
    expect(dist(e, at)).toBeLessThan(8);
    hold(world, player, 0.6);
    expect(dist(e, at)).toBeGreaterThan(30);
  });
});

describe('백봉 baekbong', () => {
  it('표적이 선 자리에 솜털(원 120 · 전조 0.8초 · 6초)을 깔고, 그 안에서는 발이 0.35 느려진다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'baekbong', 300, 0);
    const fluff = (): Zone | undefined => world.zones.find((z) => z.team === 1 && z.ownerId === e.id && z.visual === 'frost');
    runTicks(world, 600, {}, () => {
      tough(player);
      return e.anim === 'windup';
    });
    expect(e.anim).toBe('windup');
    expect(fluff()).toBeUndefined();
    const windup = runTicks(world, 120, {}, () => fluff() !== undefined);
    expect(windup).toBeGreaterThanOrEqual(Math.floor(0.6 / DT) - 1);
    const z = fluff()!;
    expect(z.shape).toEqual({ kind: 'circle', r: 120 });
    // 솜털은 흰빛이어도 닭의 장판이다: 전조 테두리까지 더운 크림색으로 그려진다
    expect(z.color).toBe(P.henCream);
    expect(z.delay).toBeCloseTo(0.8);
    expect(z.duration).toBeCloseTo(6);
    expect((z as SimZone).damage).toBeCloseTo(2);
    expect((z as SimZone).slow).toBeCloseTo(0.35);
    expect(dist(z, player)).toBeLessThan(2);
    // 전조 동안은 발이 멀쩡하고 맞지도 않는다
    runTicks(world, Math.round(0.7 / DT));
    expect(zoneSlow(player)).toBe(0);
    expect(player.damageTaken).toBe(0);
    runTicks(world, Math.round(0.2 / DT));
    expect(zoneSlow(player)).toBeCloseTo(0.35);
    expect(player.damageTaken).toBeCloseTo(2);
  });
});

describe('홰치기 hwaechigi', () => {
  it('전조 0.8초 동안 날개를 세 번 치고, 4.2초 울어 거짓 새벽(320 · 18)을 낸다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'hwaechigi', 400, 0);
    runTicks(world, 600, {}, () => {
      tough(player);
      return e.anim === 'windup';
    });
    expect(e.anim).toBe('windup');
    const f0 = countFx(world, 'feathers') - 1;
    let windup = 0;
    runTicks(world, 120, {}, () => {
      tough(player);
      if (e.anim === 'windup') windup++;
      return e.anim === 'crow';
    });
    expect(windup).toBeGreaterThanOrEqual(Math.round(0.8 / DT) - 2);
    expect(countFx(world, 'feathers') - f0).toBe(3);
    expect(e.crow).toBeGreaterThan(0);
    // 우는 동안은 서 있으니 그 둘레 200 으로 간다
    player.x = e.x - 200;
    player.y = e.y;
    tough(player);
    const r0 = countFx(world, 'crowRelease');
    const sang = runTicks(world, Math.round(5 / DT), {}, () => countFx(world, 'crowRelease') > r0);
    expect(sang * DT).toBeGreaterThan(4.0);
    expect(sang * DT).toBeLessThan(4.4);
    runTicks(world, Math.round(0.6 / DT));
    expect(player.damageTaken).toBeCloseTo(18);
  });

  it('날아다니며 거리를 잰다(340 ~ 480, 옆걸음)', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'hwaechigi', 200, 0);
    hold(world, player, 1.5);
    expect(dist(e, player)).toBeGreaterThan(300);
    expect(e.anim === 'fly' || e.anim === 'idle').toBe(true);
  });
});

/** 새총(밤손님의 처음 연장)을 그 닭 쪽으로 쏘는 조작 */
function fireAt(world: World, player: Player, e: Enemy, sec: number): void {
  runTicks(
    world,
    Math.round(sec / DT),
    () => [{ mx: 0, my: 0, aim: Math.atan2(e.y - player.y, e.x - player.x), aimDist: 400, fire: true, dash: false, skill: false, interact: false }],
    () => {
      tough(player);
      return false;
    },
  );
}

describe('사경 무리를 섞어 싸운다', () => {
  it('양반닭 무리: 호위가 대장을 겨눈 새총을 받고, 대장이 쓰러지면 서자가 물려받아 앞장서며 부채를 편다', () => {
    const { world, player } = arena(11);
    const flock = spawnTestFlock(
      world,
      [
        { enemy: 'yangbandak', count: 1 },
        { enemy: 'seoja', count: 1 },
        { enemy: 'howi', count: 1 },
        { enemy: 'hakdong', count: 4 },
      ],
      420,
      0,
    );
    const [lord, seoja, howi] = flock as [Enemy, Enemy, Enemy];
    hold(world, player, 2.2);
    // 호위는 대장과 밤손님 사이에 서 있다
    expect(dist(howi, player)).toBeLessThan(dist(lord, player) - 40);
    fireAt(world, player, lord, 1);
    expect(lord.hp).toBe(lord.maxHp);
    expect(howi.hp).toBeLessThan(howi.maxHp);

    playerCtx(player).hit(lord, { damage: 1e7, raw: true });
    hold(world, player, 2.8);
    // 학동은 물려받지 않는다. 서열 둘째인 서자가 대장이 되어 곧장 걸어온다
    expect(seoja.leader).toBe(true);
    expect(howi.leader).toBe(false);
    const shots = collect(world, seoja, 'eb.feather', Math.round(5 / DT), () => tough(player));
    expect(volleys(shots).filter((g) => g.length === 5).length).toBeGreaterThanOrEqual(3);
    expect(dist(seoja, player)).toBeLessThan(120);
    // 호위는 새 대장을 따라와 그 곁에 있다
    expect(dist(howi, seoja)).toBeLessThan(100);
  });

  it('호위가 막아선 홰치기는 새총을 다 받아 주어 끝까지 운다. 호위가 없으면 울다가 쓰러진다', () => {
    const crow = (withHowi: boolean): { sang: boolean; crier: Enemy; howi: Enemy | undefined } => {
      const { world, player } = arena(3);
      const flock = withHowi
        ? spawnTestFlock(world, [{ enemy: 'hwaechigi', count: 1 }, { enemy: 'howi', count: 1 }], 400, 0)
        : [spawnTestEnemy(world, 'hwaechigi', 400, 0)];
      const crier = flock[0]!;
      runTicks(world, Math.round(15 / DT), {}, () => {
        tough(player);
        return crier.anim === 'crow';
      });
      expect(crier.anim).toBe('crow');
      const r0 = countFx(world, 'crowRelease');
      fireAt(world, player, crier, 4.6);
      return { sang: countFx(world, 'crowRelease') > r0, crier, howi: flock[1] };
    };
    const guarded = crow(true);
    expect(guarded.sang).toBe(true);
    expect(guarded.crier.hp).toBe(guarded.crier.maxHp);
    expect(guarded.howi!.hp).toBeLessThan(guarded.howi!.maxHp);
    const alone = crow(false);
    expect(alone.sang).toBe(false);
    expect(alone.crier.dead).toBe(true);
  });

  it('대장을 잃고 걸어온 호위도 밀쳐낸 뒤 0.5초는 선 채로 숨을 돌린다', () => {
    const { world, player } = arena();
    const flock = spawnTestFlock(world, [{ enemy: 'amtak', count: 1 }, { enemy: 'howi', count: 1 }], 300, 0);
    holdStill(flock[0]!);
    playerCtx(player).hit(flock[0]!, { damage: 1e7, raw: true });
    const h = flock[1]!;
    runTicks(world, 900, {}, () => {
      tough(player);
      return h.anim === 'attack';
    });
    runTicks(world, 60, {}, () => h.anim !== 'attack');
    const at = { x: h.x, y: h.y };
    hold(world, player, 0.4);
    expect(dist(h, at)).toBeLessThan(4);
  });
});
