/**
 * N7 수식어 일곱 (docs/plan/enemies.md 9장): 날쌘 · 단단한 · 커다란 · 끈질긴 · 성난 · 불붙은 · 약삭빠른.
 * 수식어마다 "이 닭을 어떻게 달리 잡아야 하는가"가 엔진 위에서 실제로 달라지는지 본다:
 * 걸음의 빠르기, 쓰러뜨리는 데 드는 피해, 맞는 피해, 아무는 체력, 달려드는 걸음, 남는 불씨, 옆으로 뛰는 거리.
 *
 * 시험용 과녁 닭(n7-…)은 이 파일 안에서만 있다. 공격도 몸 피해도 없어서, 수식어가 한 일만 보인다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { allProblems, checkContent } from '@/content/_lib/gate';
import { P } from '@/render/palette';
import type { SimEnemy } from '@/sim/internal';
import { Affixes, defineEnemy } from '@/sim/registry';
import { countFx, holdStill, makeTestWorld, playerCtx, runTicks, spawnTestEnemy } from '@/sim/testkit';
import type { Enemy, EnemyDef, MoveSpec, Player } from '@/sim/types';
import type { World } from '@/sim/world';
import { gateEnv } from './_gate';

const MINE = ['nalssaen', 'dandanhan', 'keodaran', 'kkeunjilgin', 'seongnan', 'bulbuteun', 'yaksakppareun'];
const SOURCES = import.meta.glob(
  [
    '/src/content/affixes/nalssaen.ts',
    '/src/content/affixes/dandanhan.ts',
    '/src/content/affixes/keodaran.ts',
    '/src/content/affixes/kkeunjilgin.ts',
    '/src/content/affixes/seongnan.ts',
    '/src/content/affixes/bulbuteun.ts',
    '/src/content/affixes/yaksakppareun.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

// ── 과녁 닭 ──────────────────────────────────────────────────────────────────

function dummy(id: string, move: MoveSpec, over: Partial<EnemyDef> = {}): void {
  defineEnemy({
    id,
    name: { ko: '과녁' },
    blurb: { ko: '시험에서만 선다.' },
    tier: 'grunt',
    look: { body: 'hen', size: 30, palette: { body: P.henCream } },
    hp: 100,
    speed: 60,
    radius: 14,
    touch: 0,
    xp: 3,
    move,
    noLeader: true,
    ...over,
  });
}

/** 쫓아오기만 한다 */
dummy('n7-walker', { kind: 'chase' });
/** 거리를 벌린다: 가까이 있으면 뒷걸음친다 */
dummy('n7-backer', { kind: 'keepRange', min: 260, max: 360 });
/** 제자리에 선다 */
dummy('n7-post', { kind: 'static' });
/** 다가와 제자리에서 내려찍는다 (몸으로는 밀지 않는다) */
dummy('n7-slammer', { kind: 'chase' }, { attacks: [{ kind: 'slam', cooldown: 9, warmup: 0.2, windup: 0.5, radius: 70, damage: 10, recover: 0.5 }] });

// ── 도우미 ───────────────────────────────────────────────────────────────────

const sim = (e: Enemy): SimEnemy => e as SimEnemy;

function arena(): { world: World; player: Player } {
  const { world, player } = makeTestWorld();
  player.iframes = 0;
  return { world, player };
}

/** 같은 n 틱 동안 닭마다 간 거리 (곧은 걸음이면 직선 거리와 같다) */
function travel(world: World, es: Enemy[], ticks: number): number[] {
  const at = es.map((e) => [e.x, e.y] as const);
  runTicks(world, ticks);
  return es.map((e, i) => Math.hypot(e.x - at[i]![0], e.y - at[i]![1]));
}

/** 밤손님의 손으로 한 방 (넉백 없이) */
function strike(player: Player, e: Enemy, damage: number): void {
  playerCtx(player).hit(e, { damage, knockback: 0, raw: true, noProc: true });
}

/** 이 닭이 깐 장판 */
const zonesOf = (world: World, e: Enemy) => world.zones.filter((z) => z.team === 1 && z.ownerId === e.id);

// ── 시험 ─────────────────────────────────────────────────────────────────────

describe('N7 수식어: 문지기', () => {
  it('정의와 소스가 문지기를 지난다', () => {
    expect(Object.keys(SOURCES).length).toBe(MINE.length);
    const check = { affixes: MINE.map((id) => Affixes.get(id)) };
    const problems = allProblems(checkContent(check, gateEnv({ sources: SOURCES })));
    expect(problems, problems.join('\n')).toEqual([]);
  });

  it('설계서의 표대로: 이름 · 곱 · 기운 · 나오는 깊이', () => {
    const table: Record<string, { name: string; hp?: number; speed?: number; damage?: number; scale?: number; aura?: [string, string]; depth: number }> = {
      nalssaen: { name: '날쌘', speed: 1.35, depth: 0 },
      dandanhan: { name: '단단한', hp: 1.7, scale: 1.05, depth: 0 },
      keodaran: { name: '커다란', hp: 1.5, speed: 0.9, damage: 1.3, scale: 1.3, depth: 2 },
      kkeunjilgin: { name: '끈질긴', aura: ['glow', P.henCream], depth: 5 },
      seongnan: { name: '성난', aura: ['flame', P.vermilion], depth: 8 },
      bulbuteun: { name: '불붙은', aura: ['flame', P.persimmon], depth: 10 },
      yaksakppareun: { name: '약삭빠른', depth: 12 },
    };
    for (const id of MINE) {
      const d = Affixes.get(id);
      const t = table[id]!;
      expect(d.name.ko, id).toBe(t.name);
      expect(d.hpMul, id).toBe(t.hp);
      expect(d.speedMul, id).toBe(t.speed);
      expect(d.damageMul, id).toBe(t.damage);
      expect(d.scaleMul, id).toBe(t.scale);
      expect(d.aura === undefined ? undefined : [d.aura.kind, d.aura.color], id).toEqual(t.aura);
      expect(d.minDepth ?? 0, id).toBe(t.depth);
    }
  });
});

describe('날쌘 nalssaen', () => {
  it('걸음이 1.35 배 빠르고, 걷는 동안 발밑에 먼지를 남긴다', () => {
    const { world } = arena();
    const plain = spawnTestEnemy(world, 'n7-walker', 420, 0);
    const fast = spawnTestEnemy(world, 'n7-walker', -420, 0, { affixes: ['nalssaen'] });
    runTicks(world, 20);
    const dust0 = countFx(world, 'dust');
    const [a, b] = travel(world, [plain, fast], 60);
    expect(a).toBeGreaterThan(40);
    expect(b / a).toBeCloseTo(1.35, 1);
    // 1초에 0.25초마다 한 번: 넷 안팎 (먼지는 날쌘 닭만 낸다)
    const dust = countFx(world, 'dust') - dust0;
    expect(dust).toBeGreaterThanOrEqual(3);
    expect(dust).toBeLessThanOrEqual(5);
  });

  it('서 있는 날쌘 닭은 먼지를 내지 않는다', () => {
    const { world } = arena();
    const e = spawnTestEnemy(world, 'n7-walker', 300, 0, { affixes: ['nalssaen'] });
    holdStill(e);
    runTicks(world, 120);
    expect(countFx(world, 'dust')).toBe(0);
  });
});

describe('단단한 dandanhan', () => {
  it('체력 1.7 배, 몸 1.05 배. 맨닭을 쓰러뜨리는 피해로는 쓰러지지 않는다', () => {
    const { world, player } = arena();
    const plain = spawnTestEnemy(world, 'n7-post', 200, 0);
    const hard = spawnTestEnemy(world, 'n7-post', -200, 0, { affixes: ['dandanhan'] });
    expect(hard.maxHp).toBeCloseTo(plain.maxHp * 1.7);
    expect(hard.scale).toBeCloseTo(1.05);
    expect(hard.radius).toBeCloseTo(plain.radius * 1.05);
    strike(player, plain, plain.maxHp);
    strike(player, hard, plain.maxHp);
    runTicks(world, 2);
    expect(plain.dead).toBe(true);
    expect(hard.dead).toBe(false);
    expect(hard.hp).toBeCloseTo(plain.maxHp * 0.7);
  });
});

describe('커다란 keodaran', () => {
  it('몸 1.3 배(판정도), 체력 1.5 배, 걸음 0.9 배', () => {
    const { world } = arena();
    const plain = spawnTestEnemy(world, 'n7-walker', 420, 0);
    const big = spawnTestEnemy(world, 'n7-walker', -420, 0, { affixes: ['keodaran'] });
    expect(big.scale).toBeCloseTo(1.3);
    expect(big.radius).toBeCloseTo(plain.radius * 1.3);
    expect(big.maxHp).toBeCloseTo(plain.maxHp * 1.5);
    runTicks(world, 20);
    const [a, b] = travel(world, [plain, big], 60);
    expect(b / a).toBeCloseTo(0.9, 1);
  });

  it('치는 것도 1.3 배: 같은 내려찍기에 더 아프다 (전조가 먼저)', () => {
    const hurt = (affixes: string[]): number => {
      const { world, player } = arena();
      const e = spawnTestEnemy(world, 'n7-slammer', 40, 0, { affixes });
      const t = runTicks(world, 240, {}, () => e.anim === 'windup');
      expect(e.anim, '전조가 없다').toBe('windup');
      expect(player.damageTaken, '전조 중에 맞았다').toBe(0);
      expect(t).toBeLessThan(240);
      runTicks(world, 120, {}, () => player.damageTaken > 0);
      return player.damageTaken;
    };
    const a = hurt([]);
    const b = hurt(['keodaran']);
    expect(a).toBeGreaterThan(0);
    expect(b / a).toBeCloseTo(1.3, 2);
  });
});

describe('끈질긴 kkeunjilgin', () => {
  it('2.5초 동안 맞지 않으면 초당 최대 체력의 4%씩 아문다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'n7-post', 250, 0, { affixes: ['kkeunjilgin'] });
    strike(player, e, e.maxHp * 0.5);
    const hurtAt = e.hp;
    expect(hurtAt).toBeCloseTo(e.maxHp * 0.5);
    // 2.4초: 아직 그대로
    runTicks(world, Math.round(2.4 * 60));
    expect(e.hp).toBeCloseTo(hurtAt, 5);
    expect(countFx(world, 'heal')).toBe(0);
    // 2.5초를 넘기고 1초 더: 4% 안팎이 아문다
    runTicks(world, 6 + 1);
    const start = e.hp;
    runTicks(world, 60);
    expect((e.hp - start) / e.maxHp).toBeCloseTo(0.04, 3);
    expect(countFx(world, 'heal')).toBeGreaterThanOrEqual(2);
  });

  it('쉬지 않고 치면 아물지 않고, 다 차면 멈춘다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'n7-post', 250, 0, { affixes: ['kkeunjilgin'] });
    let dealt = 0;
    // 2초마다 1 씩 (2.5초가 넘지 않게)
    for (let i = 0; i < 5; i++) {
      strike(player, e, 1);
      dealt += 1;
      runTicks(world, 120);
    }
    expect(e.hp).toBeCloseTo(e.maxHp - dealt, 5);
    expect(countFx(world, 'heal')).toBe(0);
    // 가만두면 끝내 가득 찬다. 넘치지 않는다
    runTicks(world, 6 * 60);
    expect(e.hp).toBe(e.maxHp);
  });
});

describe('성난 seongnan', () => {
  it('체력이 절반 아래면 뒷걸음치던 닭도 1.5 배 걸음으로 달려든다', () => {
    const { world } = arena();
    const calm = spawnTestEnemy(world, 'n7-backer', 150, 0, { affixes: ['seongnan'] });
    // 아직 성나지 않았다: 거리를 벌린다
    runTicks(world, 30);
    const d0 = Math.hypot(calm.x, calm.y);
    runTicks(world, 30);
    expect(Math.hypot(calm.x, calm.y)).toBeGreaterThan(d0 + 10);
    expect(countFx(world, 'ring')).toBe(0);

    // 절반 아래로: 고리 한 번, 그다음엔 곧장 온다
    calm.hp = calm.maxHp * 0.45;
    runTicks(world, 2);
    expect(countFx(world, 'ring')).toBe(1);
    const x0 = Math.hypot(calm.x, calm.y);
    runTicks(world, 30);
    const closed = x0 - Math.hypot(calm.x, calm.y);
    // 0.5초에 60 × 1.5 × 0.5 = 45 안팎
    expect(closed).toBeGreaterThan(38);
    expect(closed).toBeLessThan(50);
    runTicks(world, 60);
    expect(countFx(world, 'ring')).toBe(1);
  });

  it('제자리 닭은 성나도 걷지 않는다', () => {
    const { world } = arena();
    const e = spawnTestEnemy(world, 'n7-post', 200, 0, { affixes: ['seongnan'] });
    e.hp = e.maxHp * 0.3;
    runTicks(world, 60);
    expect(e.x).toBeCloseTo(200, 3);
    expect(countFx(world, 'ring')).toBe(1);
  });
});

describe('불붙은 bulbuteun', () => {
  it('48 을 걸을 때마다 발자리에 불씨 장판(전조 0.45초 · 화상)을 남긴다', () => {
    const { world } = arena();
    const e = spawnTestEnemy(world, 'n7-walker', 420, 0, { affixes: ['bulbuteun'] });
    const x0 = e.x;
    runTicks(world, 150);
    const walked = x0 - e.x;
    const laid = zonesOf(world, e);
    expect(walked).toBeGreaterThan(140);
    // 불씨는 1.8초 뒤에 꺼지므로 2.5초 동안 깐 것은 아직 다 남아 있다
    expect(laid.length).toBe(Math.floor(walked / 48));
    for (const z of laid) {
      expect(z.visual).toBe('fire');
      expect(z.shape).toEqual({ kind: 'circle', r: 22 });
      expect(z.delay).toBeGreaterThanOrEqual(0.45);
      expect(z.duration).toBeCloseTo(1.8);
      // 지나온 자리에 깔린다 (닭은 왼쪽으로 걸었다)
      expect(Math.abs(z.y)).toBeLessThan(4);
      expect(z.x).toBeGreaterThan(e.x);
    }
  });

  it('불씨는 전조 뒤에 밟은 밤손님을 태운다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'n7-walker', 420, 0, { affixes: ['bulbuteun'] });
    runTicks(world, 600, {}, () => zonesOf(world, e).length > 0);
    const z = zonesOf(world, e)[0]!;
    holdStill(e);
    player.x = z.x;
    player.y = z.y;
    player.iframes = 0;
    // 전조(0.45초) 동안은 맞지 않는다
    runTicks(world, 20);
    expect(player.damageTaken).toBe(0);
    runTicks(world, 60, {}, () => player.damageTaken > 0);
    expect(player.damageTaken).toBeGreaterThan(0);
    expect(player.statuses.some((s) => s.id === 'burn' && s.t > 0)).toBe(true);
  });

  it('서 있는 닭은 아무것도 남기지 않는다', () => {
    const { world } = arena();
    const e = spawnTestEnemy(world, 'n7-post', 200, 0, { affixes: ['bulbuteun'] });
    runTicks(world, 300);
    expect(zonesOf(world, e).length).toBe(0);
  });
});

describe('약삭빠른 yaksakppareun', () => {
  it('맞으면 표적 방향에 수직으로 70 을 뛰고, 1.4초 안에는 다시 뛰지 않는다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'n7-walker', 300, 0, { affixes: ['yaksakppareun'] });
    holdStill(e);
    runTicks(world, 5);
    const f0 = countFx(world, 'feathers');
    strike(player, e, 1);
    runTicks(world, 60);
    // 표적은 왼쪽(x 축)에 있으니 위나 아래로 뛴다
    expect(Math.abs(e.x - 300)).toBeLessThan(3);
    expect(Math.abs(e.y)).toBeGreaterThan(62);
    expect(Math.abs(e.y)).toBeLessThan(74);
    expect(countFx(world, 'feathers') - f0).toBe(1);

    // 1초 뒤 (첫 방에서 1.4초 안): 맞아도 그대로
    const y1 = e.y;
    strike(player, e, 1);
    runTicks(world, 30);
    expect(e.y).toBeCloseTo(y1, 3);
    expect(countFx(world, 'feathers') - f0).toBe(1);

    // 1.4초가 지나면 다시 뛴다
    runTicks(world, 30);
    strike(player, e, 1);
    runTicks(world, 60);
    expect(Math.abs(e.y - y1)).toBeGreaterThan(62);
    expect(countFx(world, 'feathers') - f0).toBe(2);
  });

  it('연사의 둘째 발부터는 그 자리를 비켜 간다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'n7-walker', 260, 0, { affixes: ['yaksakppareun'] });
    holdStill(e);
    runTicks(world, 5);
    // 같은 자리에 0.1초마다 탄만 한 원(반지름 6)을 놓는다: 처음 한 번만 맞는다
    const ctx = playerCtx(player);
    let hits = 0;
    for (let i = 0; i < 8; i++) {
      const before = e.hp;
      ctx.hitCircle(260, 0, 6, { damage: 1, knockback: 0, raw: true, noProc: true });
      if (e.hp < before) hits++;
      runTicks(world, 6);
    }
    expect(hits).toBe(1);
  });

  it('전조 중에는 뛰지 않는다 (바닥의 전조가 제자리에 남는다)', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'n7-slammer', 40, 0, { affixes: ['yaksakppareun'] });
    runTicks(world, 240, {}, () => e.anim === 'windup');
    expect(e.anim).toBe('windup');
    const x = e.x;
    const y = e.y;
    strike(player, e, 1);
    runTicks(world, 10);
    expect(Math.hypot(e.x - x, e.y - y)).toBeLessThan(3);
    expect(sim(e).affixDefs.map((a) => a.id)).toEqual(['yaksakppareun']);
  });
});
