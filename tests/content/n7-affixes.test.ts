/**
 * N7 수식어 일곱 (docs/plan/enemies.md 9장): 날쌘 · 단단한 · 커다란 · 끈질긴 · 성난 · 불붙은 · 약삭빠른.
 * 수식어마다 "이 닭을 어떻게 달리 잡아야 하는가"가 엔진 위에서 실제로 달라지는지 본다:
 * 걸음의 빠르기, 쓰러뜨리는 데 드는 피해, 맞는 피해, 아무는 체력, 달려드는 걸음, 남는 불씨, 옆으로 뛰는 거리.
 *
 * 시험용 과녁 닭(n7-…)은 이 파일 안에서만 있다. 공격도 몸 피해도 없어서, 수식어가 한 일만 보인다.
 * 끝의 "실전" 묶음은 참고 닭(장닭 · 양념)에 둘셋을 함께 붙여, 진짜 새총 · 진짜 돌진 · 진짜 걸음새와 맞물리는지 본다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { allProblems, checkContent } from '@/content/_lib/gate';
import { P } from '@/render/palette';
import type { SimEnemy } from '@/sim/internal';
import { Affixes, defineEnemy } from '@/sim/registry';
import type { InputFrame } from '@/input/types';
import { countFx, holdStill, input, makeTestWorld, playerCtx, runTicks, spawnTestEnemy } from '@/sim/testkit';
import type { Enemy, EnemyDef, MoveSpec, Player, Zone } from '@/sim/types';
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
/** 아주 느리게 기어 온다 (초속 9) */
dummy('n7-crawler', { kind: 'chase' }, { speed: 9 });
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

/** n 틱 동안 이 닭이 깐 불씨를 전부 모은다 (꺼진 것도). each 는 틱마다 조작을 돌려준다 */
function embersOver(world: World, e: Enemy, ticks: number, each?: (i: number) => InputFrame): Zone[] {
  const seen = new Map<number, Zone>();
  runTicks(world, ticks, (i) => {
    for (const z of zonesOf(world, e)) if (z.visual === 'fire') seen.set(z.id, z);
    return [each !== undefined ? each(i) : input()];
  });
  for (const z of zonesOf(world, e)) if (z.visual === 'fire') seen.set(z.id, z);
  return [...seen.values()].sort((a, b) => a.id - b.id);
}

/** 이 닭이 한 번 맞을 때마다 1 씩 센다 (체력이 준 틱) */
function hitsOver(world: World, e: Enemy, ticks: number, each: (i: number) => InputFrame): number {
  let n = 0;
  let last = e.hp;
  runTicks(world, ticks, (i) => {
    if (e.hp < last - 1e-9) n++;
    last = e.hp;
    return [each(i)];
  });
  return n;
}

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
  it('마지막 불씨에서 48 을 벗어날 때마다 발자리에 불씨 장판(전조 0.45초 · 화상)을 남긴다', () => {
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

  it('무리 속에서 떠밀려 흔들리기만 하면 남기지 않고, 아주 느린 닭도 걸은 만큼 남긴다', () => {
    const { world } = arena();
    const jostled = spawnTestEnemy(world, 'n7-post', -300, 0, { affixes: ['bulbuteun'] });
    // 틱마다 ±2 씩 이리저리 밀린다: 12초면 1440 을 오갔지만 제자리다
    const shaken = embersOver(world, jostled, 12 * 60, (i) => {
      jostled.x += i % 2 === 0 ? 2 : -2;
      return input();
    });
    expect(shaken.length).toBe(0);

    // 초속 9 로 기는 닭: 12초에 108 을 와서 불씨 둘
    const { world: w2 } = arena();
    const crawler = spawnTestEnemy(w2, 'n7-crawler', 420, 0, { affixes: ['bulbuteun'] });
    const x0 = crawler.x;
    const laid = embersOver(w2, crawler, 12 * 60);
    expect(x0 - crawler.x).toBeGreaterThan(96);
    expect(laid.length).toBe(2);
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

// ── 실전: 참고 닭(장닭 · 양념)에 붙여 진짜 연장 · 진짜 공격과 함께 ───────────────────────

describe('실전: 참고 닭과 함께', () => {
  it('약삭빠른 장닭: 다가오는 줄로 새총을 쏘아 대면 첫 발 뒤로 줄을 벗어난다', () => {
    // 밤손님은 제자리에서 오른쪽(장닭이 오는 줄)으로 새총만 쏜다. 장닭은 1.5초 동안 걸어온다(돌진 전)
    const hits = (affixes: string[]): number => {
      const { world, player } = arena();
      player.iframes = 1e9;
      const e = spawnTestEnemy(world, 'jangdak', 320, 0, { affixes });
      return hitsOver(world, e, 90, () => input({ fire: true, aim: 0 }));
    };
    const plain = hits([]);
    const sly = hits(['yaksakppareun']);
    expect(plain).toBeGreaterThanOrEqual(4);
    expect(sly).toBeLessThanOrEqual(2);
  });

  it('성난 · 끈질긴 양념: 절반 아래에서 달려들고, 아물어 절반을 넘으면 다시 거리를 둔다', () => {
    const { world, player } = arena();
    player.iframes = 1e9;
    const e = spawnTestEnemy(world, 'yangnyeom', 200, 0, { affixes: ['seongnan', 'kkeunjilgin'] });
    const dist = (): number => Math.hypot(e.x - player.x, e.y - player.y);
    // 처음엔 걸음새대로 물러난다
    runTicks(world, 30);
    const d0 = dist();
    expect(d0).toBeGreaterThan(205);
    // 한 방에 절반 아래로: 성난 고리 한 번, 곧장 다가온다
    strike(player, e, e.maxHp * 0.55);
    runTicks(world, 60);
    expect(countFx(world, 'ring')).toBe(1);
    expect(dist()).toBeLessThan(d0 - 60);
    // 2.5초는 아물지 않는다. 그 뒤 초당 4%: 45% → 50% 에 1.25초 남짓
    expect(e.hp / e.maxHp).toBeCloseTo(0.45, 3);
    const hurtAt = world.time - 1;
    runTicks(world, 240, {}, () => e.hp >= e.maxHp * 0.5);
    expect(e.hp / e.maxHp).toBeGreaterThanOrEqual(0.5);
    expect(world.time - hurtAt).toBeCloseTo(2.5 + 0.05 / 0.04, 1);
    // 성이 가라앉으면 양념의 걸음새(거리 두기)로 돌아간다. 고리는 다시 뜨지 않는다
    const near = dist();
    runTicks(world, 90);
    expect(dist()).toBeGreaterThan(near + 60);
    expect(countFx(world, 'ring')).toBe(1);
  });

  it('날쌘 · 성난 장닭: 성나면 1.35 × 1.5 배로 달려든다', () => {
    const closed = (affixes: string[]): number => {
      const { world, player } = arena();
      player.iframes = 1e9;
      const e = spawnTestEnemy(world, 'jangdak', 600, 0, { affixes });
      strike(player, e, e.maxHp * 0.6);
      runTicks(world, 2);
      const x0 = e.x;
      runTicks(world, 30);
      return x0 - e.x;
    };
    const calm = closed([]);
    const mad = closed(['nalssaen', 'seongnan']);
    expect(calm).toBeGreaterThan(30);
    expect(mad / calm).toBeCloseTo(1.35 * 1.5, 1);
  });

  it('커다란 · 단단한 장닭의 돌진: 전조 선이 몸만큼 넓고, 전조가 끝난 뒤 1.3 배로 아프다', () => {
    const charge = (affixes: string[]) => {
      const { world, player } = arena();
      const e = spawnTestEnemy(world, 'jangdak', 300, 0, { affixes });
      runTicks(world, 400, {}, () => e.anim === 'windup');
      expect(e.anim, '전조가 없다').toBe('windup');
      const tele = world.zones.find((z) => z.team === 1 && z.visual === 'telegraph' && z.ownerId === e.id);
      expect(tele?.shape.kind).toBe('line');
      const width = tele?.shape.kind === 'line' ? tele.shape.width : 0;
      expect(player.damageTaken, '전조 중에 맞았다').toBe(0);
      const wait = runTicks(world, 120, {}, () => player.damageTaken > 0);
      expect(wait).toBeGreaterThanOrEqual(Math.floor(0.35 * 60));
      return { width, hurt: player.damageTaken, hp: e.maxHp, r: e.radius };
    };
    const a = charge([]);
    const b = charge(['keodaran', 'dandanhan']);
    expect(b.hp / a.hp).toBeCloseTo(1.5 * 1.7, 5);
    expect(b.r / a.r).toBeCloseTo(1.3 * 1.05, 5);
    expect(b.width).toBeGreaterThan(a.width * 1.25);
    expect(b.hurt / a.hurt).toBeCloseTo(1.3, 2);
  });

  it('불붙은 장닭: 걸어온 길과 돌진한 줄에 48 마다 불씨가 남는다', () => {
    const { world, player } = arena();
    player.iframes = 1e9;
    const e = spawnTestEnemy(world, 'jangdak', 320, 0, { affixes: ['bulbuteun'] });
    let charged = false;
    const laid = embersOver(world, e, 4 * 60, () => {
      if (e.anim === 'attack') charged = true;
      return input();
    });
    expect(charged, '돌진하지 않았다').toBe(true);
    // 걸어온 1.5초 남짓 (100 남짓) + 돌진 380 → 불씨 여덟 이상
    expect(laid.length).toBeGreaterThanOrEqual(8);
    for (let i = 0; i < laid.length; i++) {
      const z = laid[i]!;
      expect(z.delay).toBeGreaterThanOrEqual(0.45);
      expect(Math.abs(z.y)).toBeLessThan(40);
      if (i > 0) expect(Math.hypot(z.x - laid[i - 1]!.x, z.y - laid[i - 1]!.y)).toBeGreaterThanOrEqual(48);
    }
  });
});
