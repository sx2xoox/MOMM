/**
 * N8 수식어 일곱 (docs/plan/enemies.md 9장): 거느린 · 독오른 · 서리 낀 · 한 맺힌 · 벼락 맞은 · 해 품은 · 껍질 쓴.
 * 수식어마다 "이 닭을 어떻게 달리 잡아야 하는가"가 엔진 위에서 실제로 달라지는지 본다:
 * 불려 오는 졸개, 쓰러진 자리의 독과 마지막 울음, 둘레의 서리, 발밑의 벼락, 둘레를 낫게 하는 해, 한 방의 한도.
 *
 * 시험용 과녁 닭(n8-…)은 이 파일 안에서만 있다. 공격도 몸 피해도 없어서, 수식어가 한 일만 보인다.
 * 밤손님의 재주는 걷어 낸다(둘레를 도는 불 깡통이 과녁을 건드리지 않게).
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { allProblems, checkContent } from '@/content/_lib/gate';
import { P } from '@/render/palette';
import type { SimZone } from '@/sim/internal';
import { Affixes, defineEnemy, Enemies } from '@/sim/registry';
import { countFx, enemyCtx, holdStill, makeTestWorld, playerCtx, removeSkill, runTicks, spawnTestEnemy, spawnTestFlock } from '@/sim/testkit';
import type { Enemy, EnemyDef, MoveSpec, Player } from '@/sim/types';
import type { World } from '@/sim/world';
import { gateEnv } from './_gate';

const MINE = ['geoneurin', 'dogoreun', 'seorikkin', 'hanmaechin', 'byeorakmajeun', 'haepumeun', 'kkeopjilsseun'];
const SOURCES = import.meta.glob(
  [
    '/src/content/affixes/geoneurin.ts',
    '/src/content/affixes/dogoreun.ts',
    '/src/content/affixes/seorikkin.ts',
    '/src/content/affixes/hanmaechin.ts',
    '/src/content/affixes/byeorakmajeun.ts',
    '/src/content/affixes/haepumeun.ts',
    '/src/content/affixes/kkeopjilsseun.ts',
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
    ...over,
  });
}

/** 제자리에 선다 */
dummy('n8-post', { kind: 'static' });
/** 쫓아오기만 한다 */
dummy('n8-walker', { kind: 'chase' });

// ── 도우미 ───────────────────────────────────────────────────────────────────

const sec = (s: number): number => Math.round(s * 60);

function arena(): { world: World; player: Player } {
  const { world, player } = makeTestWorld();
  for (const s of [...player.skills]) removeSkill(player, s.defId);
  player.iframes = 0;
  return { world, player };
}

/** 밤손님의 손으로 한 방 (넉백 없이, 스탯 없이) */
function strike(player: Player, e: Enemy, damage: number): void {
  playerCtx(player).hit(e, { damage, knockback: 0, raw: true, noProc: true });
}

/** 이 닭이 깐 장판 (쓰러진 뒤에도 주인 id 로 남는다) */
const zonesOf = (world: World, e: Enemy): SimZone[] => world.zones.filter((z) => z.team === 1 && z.ownerId === e.id && !z.dead) as SimZone[];

/** 살아 있는, 이 닭 말고 그 id 의 닭 */
const others = (world: World, id: string, but: Enemy | null = null): Enemy[] => world.enemies.filter((m) => !m.dead && m.defId === id && m !== but);

/** 밤손님이 지금 이 연출을 몇 번 보았는가, 이 색으로 */
const fxOf = (world: World, kind: string, c?: string): number => world.fx.filter((f) => f.kind === kind && (c === undefined || f.c === c)).length;

// ── 시험 ─────────────────────────────────────────────────────────────────────

describe('N8 수식어: 문지기', () => {
  it('정의와 소스가 문지기를 지난다', () => {
    expect(Object.keys(SOURCES).length).toBe(MINE.length);
    const check = { affixes: MINE.map((id) => Affixes.get(id)) };
    const problems = allProblems(checkContent(check, gateEnv({ sources: SOURCES })));
    expect(problems, problems.join('\n')).toEqual([]);
  });

  it('설계서의 표대로: 이름 · 한 줄 · 기운 · 나오는 깊이 · 곱 없음', () => {
    const table: Record<string, { name: string; desc: string; aura?: [string, string]; depth: number }> = {
      geoneurin: { name: '거느린', desc: '졸개를 불러 모은다.', aura: ['glow', P.dawn], depth: 14 },
      dogoreun: { name: '독오른', desc: '쓰러진 자리에 독이 퍼진다.', aura: ['poison', P.ochre], depth: 16 },
      seorikkin: { name: '서리 낀', desc: '가까이 가면 발이 느려진다.', aura: ['frost', P.white], depth: 18 },
      hanmaechin: { name: '한 맺힌', desc: '쓰러지면서 마지막으로 운다.', aura: ['dawn', P.dawnHot], depth: 20 },
      byeorakmajeun: { name: '벼락 맞은', desc: '밤손님 발밑에 벼락을 부른다.', aura: ['spark', P.dawn], depth: 24 },
      haepumeun: { name: '해 품은', desc: '곁에 있는 닭의 상처가 아문다.', aura: ['dawn', P.dawn], depth: 28 },
      kkeopjilsseun: { name: '껍질 쓴', desc: '한 번에 크게 다치지 않는다.', depth: 32 },
    };
    for (const id of MINE) {
      const d = Affixes.get(id);
      const t = table[id]!;
      expect(d.name.ko, id).toBe(t.name);
      expect(d.desc.ko, id).toBe(t.desc);
      expect(d.aura === undefined ? undefined : [d.aura.kind, d.aura.color], id).toEqual(t.aura);
      expect(d.minDepth, id).toBe(t.depth);
      expect([d.hpMul, d.speedMul, d.damageMul, d.scaleMul], id).toEqual([undefined, undefined, undefined, undefined]);
    }
  });
});

describe('거느린 geoneurin', () => {
  it('붙는 순간 그 경의 떼 닭 넷을 둘레 40–70 에 불러 제 무리에 넣는다', () => {
    const { world } = arena();
    const flock = spawnTestFlock(world, [{ enemy: 'n8-post', count: 2 }], 400, 300);
    const f = flock[0]!.flockId;
    expect(f).toBeGreaterThanOrEqual(0);
    const e = spawnTestEnemy(world, 'n8-post', 300, 0, { flockId: f, affixes: ['geoneurin'] });
    const called = others(world, 'byeongari');
    expect(called.length).toBe(4);
    for (const m of called) {
      expect(m.flockId).toBe(f);
      const d = Math.hypot(m.x - e.x, m.y - e.y);
      expect(d).toBeGreaterThanOrEqual(39);
      expect(d).toBeLessThanOrEqual(71);
      // 등장 연출을 거쳐 나온다
      expect(m.spawnT).toBeGreaterThan(0);
    }
    expect(e.data.gn_n).toBe(4);
  });

  it('물려받은 대장에게 붙으면 새 대장이 서자마자 졸개가 다시 찬다 (엔진의 승계 길)', () => {
    // 승계 때 붙는 수식어는 씨앗으로 고른다: 거느린이 붙는 씨앗을 찾아 그 판을 본다
    let seen = 0;
    for (let seed = 1; seed <= 80 && seen === 0; seed++) {
      const { world, player } = makeTestWorld({ seed, spec: { depth: 14 } });
      for (const s of [...player.skills]) removeSkill(player, s.defId);
      const flock = spawnTestFlock(world, [{ enemy: 'n8-post', count: 3 }], 400, 0);
      const [head, heir] = [flock[0]!, flock[1]!];
      expect(head.leader).toBe(true);
      strike(player, head, head.hp + 1);
      runTicks(world, sec(2), {}, () => heir.leader);
      expect(heir.leader).toBe(true);
      if (!heir.affixes.includes('geoneurin')) continue;
      seen = seed;
      const called = others(world, 'byeongari');
      expect(called.length).toBe(4);
      for (const m of called) {
        expect(m.flockId).toBe(heir.flockId);
        expect(Math.hypot(m.x - heir.x, m.y - heir.y)).toBeLessThanOrEqual(71);
      }
    }
    expect(seen, '80 개 씨앗 가운데 거느린이 붙은 승계가 없다').toBeGreaterThan(0);
  });

  it('무리 없는 닭에게 붙어도 부른다(부른 닭도 무리가 없다)', () => {
    const { world } = arena();
    spawnTestEnemy(world, 'n8-post', 300, 0, { affixes: ['geoneurin'] });
    const called = others(world, 'byeongari');
    expect(called.length).toBe(4);
    for (const m of called) expect(m.flockId).toBe(-1);
  });

  it('14초마다 둘 더, 부르기 0.6초 전에 새벽빛 고리. 모두 열이 되면 그친다', () => {
    const { world } = arena();
    const e = spawnTestEnemy(world, 'n8-post', 300, 0, { affixes: ['geoneurin'] });
    // 불려 온 병아리는 과녁으로 세운다(밤손님을 쫓아 쪼지 않게)
    const tame = (): void => {
      for (const m of others(world, 'byeongari')) holdStill(m);
    };
    tame();
    const count = (): number => others(world, 'byeongari').length;
    const rings = (): number => fxOf(world, 'ring', P.dawn);
    expect(count()).toBe(4);

    // 13초: 아직 그대로, 고리도 없다
    runTicks(world, sec(13), {}, () => {
      tame();
      return false;
    });
    expect(count()).toBe(4);
    expect(rings()).toBe(0);

    // 고리가 먼저, 그 0.6초 뒤에 둘
    const toRing = runTicks(world, sec(2), {}, () => rings() > 0);
    expect(rings()).toBe(1);
    expect(world.time).toBeGreaterThan(13.3);
    expect(world.time).toBeLessThan(13.5);
    expect(world.fx.find((x) => x.kind === 'ring' && x.c === P.dawn)?.s).toBe(50);
    expect(count()).toBe(4);
    const toCall = runTicks(world, sec(2), {}, () => count() > 4);
    expect(toRing).toBeGreaterThan(0);
    expect(toCall).toBeGreaterThanOrEqual(sec(0.6) - 1);
    expect(toCall).toBeLessThanOrEqual(sec(0.6) + 1);
    expect(count()).toBe(6);
    tame();

    // 28초에 여덟, 42초에 열. 그 뒤로는 더 부르지 않고 고리도 내지 않는다
    runTicks(world, sec(42 - 14.2 + 0.5), {}, () => {
      tame();
      return false;
    });
    expect(count()).toBe(10);
    expect(rings()).toBe(3);
    runTicks(world, sec(30), {}, () => {
      tame();
      return false;
    });
    expect(count()).toBe(10);
    expect(rings()).toBe(3);
    expect(e.data.gn_n).toBe(10);
  });

  it('부른 졸개가 쓰러져도 다시 채우지 않는다(이 닭이 부른 수가 열이면 끝)', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'n8-post', 300, 0, { affixes: ['geoneurin'] });
    const cull = (): void => {
      for (const m of others(world, 'byeongari')) if (m.spawnT <= 0) strike(player, m, m.hp + 1);
    };
    runTicks(world, sec(60), {}, () => {
      cull();
      return false;
    });
    expect(e.data.gn_n).toBe(10);
    expect(others(world, 'byeongari').length).toBe(0);
  });

  it('경마다 그 경의 떼 닭을 부른다(그 밖의 경은 병아리)', () => {
    const want: Record<string, string> = {
      chogyeong: 'byeongari',
      igyeong: 'dakbal',
      samgyeong: 'naldalgyal',
      sagyeong: 'hakdong',
      ogyeong: 'bulti',
      nowhere: 'byeongari',
    };
    for (const [biome, id] of Object.entries(want)) {
      const { world } = arena();
      (world.arena as { biomeId: string }).biomeId = biome;
      // 그 경의 떼 닭이 아직 들어오지 않았으면(다른 묶음) 병아리로 대신한다
      const expected = Enemies.has(id) ? id : 'byeongari';
      const e = spawnTestEnemy(world, 'n8-post', 300, 0, { affixes: ['geoneurin'] });
      const called = world.enemies.filter((m) => m !== e && !m.dead);
      expect(called.length, biome).toBe(4);
      for (const m of called) expect(m.defId, biome).toBe(expected);
    }
  });
});

describe('독오른 dogoreun', () => {
  it('쓰러진 자리에 독 장판: 반지름 90 · 0.6초 전조 · 4초 · 0.5초마다 2 와 중독', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'n8-post', 300, 0, { affixes: ['dogoreun'] });
    runTicks(world, 30);
    expect(zonesOf(world, e).length).toBe(0);
    strike(player, e, e.hp + 1);
    expect(e.dead).toBe(true);
    const z = zonesOf(world, e);
    expect(z.length).toBe(1);
    const pool = z[0]!;
    expect([pool.x, pool.y]).toEqual([300, 0]);
    expect(pool.shape).toEqual({ kind: 'circle', r: 90 });
    expect(pool.visual).toBe('poison');
    expect(pool.color).toBe(P.ochre);
    expect(pool.delay).toBeCloseTo(0.6);
    expect(pool.duration).toBeCloseTo(4);
    expect(pool.tickEvery).toBeCloseTo(0.5);
    expect(pool.damage).toBeCloseTo(2);
    expect(pool.status).toEqual([{ id: 'poison', power: 2, duration: 3 }]);
  });

  it('쓰러뜨린 뒤 0.6초 안에 비키지 않으면 맞고 중독된다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'n8-post', 300, 0, { affixes: ['dogoreun'] });
    strike(player, e, e.hp + 1);
    player.x = 330;
    player.y = 20;
    player.iframes = 0;
    runTicks(world, sec(0.55));
    expect(player.damageTaken).toBe(0);
    runTicks(world, sec(0.3), {}, () => player.damageTaken > 0);
    expect(player.damageTaken).toBeCloseTo(2);
    expect(player.statuses.some((s) => s.id === 'poison' && s.t > 0)).toBe(true);
  });

  it('비켜선 밤손님은 맞지 않는다. 4초 뒤 독이 걷힌다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'n8-post', 300, 0, { affixes: ['dogoreun'] });
    strike(player, e, e.hp + 1);
    player.x = 300 - 90 - player.radius - 6;
    player.y = 0;
    runTicks(world, sec(4.7));
    expect(player.damageTaken).toBe(0);
    expect(zonesOf(world, e).length).toBe(0);
  });
});

describe('서리 낀 seorikkin', () => {
  it('붙는 순간 닭을 따라다니는 서리 장판(반지름 110 · 둔화 25% · 피해 없음)을 두른다', () => {
    const { world } = arena();
    const e = spawnTestEnemy(world, 'n8-walker', 400, 0, { affixes: ['seorikkin'] });
    const z = zonesOf(world, e);
    expect(z.length).toBe(1);
    const frost = z[0]!;
    expect(frost.shape).toEqual({ kind: 'circle', r: 110 });
    expect(frost.visual).toBe('frost');
    expect(frost.color).toBe(P.white);
    expect(frost.delay).toBeGreaterThanOrEqual(0.45);
    expect(frost.follow).toBe(true);
    expect(frost.slow).toBeCloseTo(0.25);
    expect(frost.damage).toBe(0);
    // 닭이 걸으면 장판도 따라간다
    runTicks(world, 60);
    expect(e.x).toBeLessThan(380);
    expect(frost.x).toBeCloseTo(e.x, 5);
    expect(frost.y).toBeCloseTo(e.y, 5);
    expect(frost.dead).toBe(false);
  });

  it('가까이 선 밤손님의 걸음이 25% 느려진다. 피해는 없다', () => {
    const walk = (affixes: string[]): number => {
      const { world, player } = arena();
      spawnTestEnemy(world, 'n8-post', 300, 0, { affixes });
      runTicks(world, sec(0.6));
      player.x = 260;
      player.y = -50;
      runTicks(world, 5, { mx: 1 });
      const x0 = player.x;
      runTicks(world, 20, { mx: 1 });
      expect(player.damageTaken).toBe(0);
      // 내내 서리 안에 있었다
      expect(Math.hypot(player.x - 300, player.y)).toBeLessThan(110);
      return player.x - x0;
    };
    const plain = walk([]);
    const cold = walk(['seorikkin']);
    expect(plain).toBeGreaterThan(40);
    expect(cold / plain).toBeCloseTo(0.75, 1);
  });

  it('멀리 선 밤손님은 걸리지 않고, 닭이 쓰러지면 서리도 사라진다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'n8-post', 300, 0, { affixes: ['seorikkin'] });
    runTicks(world, sec(0.6));
    runTicks(world, 30, { mx: -1 });
    const sim = player as Player & { zoneSlow: number };
    expect(sim.zoneSlow).toBe(0);
    strike(player, e, e.hp + 1);
    runTicks(world, 2);
    expect(zonesOf(world, e).length).toBe(0);
  });
});

describe('한 맺힌 hanmaechin', () => {
  it('쓰러진 자리에 새벽빛 원(반지름 150 · 전조 0.7초)이 차오르고 한 번 터진다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'n8-post', 300, 0, { affixes: ['hanmaechin'] });
    strike(player, e, e.hp + 1);
    const z = zonesOf(world, e);
    expect(z.length).toBe(1);
    const cry = z[0]!;
    expect([cry.x, cry.y]).toEqual([300, 0]);
    expect(cry.shape).toEqual({ kind: 'circle', r: 150 });
    expect(cry.visual).toBe('dawn');
    expect(cry.color).toBe(P.dawnHot);
    expect(cry.delay).toBeCloseTo(0.7);
    expect(cry.duration).toBe(0);
    expect(cry.damage).toBeCloseTo(12);
  });

  it('0.7초 안에 150 밖으로 나가지 못하면 12 를 맞는다. 나가면 맞지 않는다', () => {
    const hurt = (standX: number): number => {
      const { world, player } = arena();
      const e = spawnTestEnemy(world, 'n8-post', 300, 0, { affixes: ['hanmaechin'] });
      strike(player, e, e.hp + 1);
      player.x = standX;
      player.y = 0;
      player.iframes = 0;
      runTicks(world, sec(0.65));
      expect(player.damageTaken).toBe(0);
      runTicks(world, sec(0.6));
      return player.damageTaken;
    };
    expect(hurt(200)).toBeCloseTo(12);
    expect(hurt(300 - 150 - 30)).toBe(0);
  });

  it('진짜 울음이 아니라서 뒷소리가 받아 울지 않는다', () => {
    const { world, player } = arena();
    const echo = spawnTestEnemy(world, 'dwitsori', 300, 260);
    holdStill(echo);
    const e = spawnTestEnemy(world, 'n8-post', 300, 0, { affixes: ['hanmaechin'] });
    strike(player, e, e.hp + 1);
    runTicks(world, sec(2));
    expect(zonesOf(world, echo).length).toBe(0);
    // 견줌: 진짜 새벽빛(dawn)이 퍼지면 받아 운다
    enemyCtx(world).zone(null, { x: 300, y: 0, shape: { kind: 'circle', r: 150 }, visual: 'dawn', color: P.dawn, delay: 0.45, duration: 0, damage: 0 });
    runTicks(world, sec(1.2), {}, () => zonesOf(world, echo).length > 0);
    expect(zonesOf(world, echo).length).toBe(1);
  });
});

describe('벼락 맞은 byeorakmajeun', () => {
  it('붙고 2초 뒤 첫 벼락: 표적 발밑에 반지름 56 · 전조 0.8초, 머리 위에 불꽃. 그 뒤 4.5초마다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'n8-post', 300, 0, { affixes: ['byeorakmajeun'] });
    runTicks(world, sec(1.9));
    expect(zonesOf(world, e).length).toBe(0);
    runTicks(world, sec(0.3), {}, () => zonesOf(world, e).length > 0);
    expect(world.time).toBeGreaterThan(1.95);
    expect(world.time).toBeLessThan(2.1);
    const bolt = zonesOf(world, e)[0]!;
    expect([bolt.x, bolt.y]).toEqual([player.x, player.y]);
    expect(bolt.shape).toEqual({ kind: 'circle', r: 56 });
    expect(bolt.visual).toBe('shock');
    expect(bolt.color).toBe(P.dawn);
    expect(bolt.delay).toBeCloseTo(0.8);
    expect(bolt.duration).toBe(0);
    expect(bolt.damage).toBeCloseTo(12);
    const spark = world.fx.filter((f) => f.kind === 'spark' && f.c === P.dawn);
    expect(spark.length).toBe(1);
    expect(spark[0]!.y).toBeLessThan(e.y);

    // 서 있는 밤손님은 0.8초 뒤에 맞는다
    player.iframes = 0;
    runTicks(world, sec(0.75));
    expect(player.damageTaken).toBe(0);
    runTicks(world, sec(0.2), {}, () => player.damageTaken > 0);
    expect(player.damageTaken).toBeCloseTo(12);

    // 다음 벼락은 첫 벼락 4.5초 뒤
    const t0 = world.time;
    const before = fxOf(world, 'spark', P.dawn);
    runTicks(world, sec(5), {}, () => fxOf(world, 'spark', P.dawn) > before);
    expect(world.time - t0).toBeGreaterThan(4.5 - 0.8 - 0.25 - 0.05);
    expect(world.time - t0).toBeLessThan(4.5 - 0.8 - 0.25 + 0.3);
  });

  it('움직이는 밤손님은 맞지 않는다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'n8-post', 300, 0, { affixes: ['byeorakmajeun'] });
    runTicks(world, sec(3), {}, () => zonesOf(world, e).length > 0);
    expect(zonesOf(world, e).length).toBe(1);
    runTicks(world, sec(1.2), { my: 1 });
    expect(player.damageTaken).toBe(0);
  });

  it('표적이 520 밖이면 그 차례는 거른다', () => {
    const { world } = arena();
    const e = spawnTestEnemy(world, 'n8-post', 650, 0, { affixes: ['byeorakmajeun'] });
    runTicks(world, sec(10));
    expect(zonesOf(world, e).length).toBe(0);
    expect(fxOf(world, 'spark', P.dawn)).toBe(0);
  });
});

describe('해 품은 haepumeun', () => {
  it('반지름 200 안의 다른 닭이 초당 최대 체력의 2.5%씩 아문다. 제 상처와 먼 닭은 그대로', () => {
    const { world } = arena();
    const sun = spawnTestEnemy(world, 'n8-post', 300, 0, { affixes: ['haepumeun'] });
    const near = spawnTestEnemy(world, 'n8-post', 300, 150);
    const far = spawnTestEnemy(world, 'n8-post', 300, -320);
    for (const m of [sun, near, far]) m.hp = m.maxHp * 0.5;
    runTicks(world, sec(0.2));
    const h0 = near.hp;
    runTicks(world, sec(2));
    expect((near.hp - h0) / near.maxHp).toBeCloseTo(0.05, 3);
    expect(sun.hp).toBeCloseTo(sun.maxHp * 0.5, 5);
    expect(far.hp).toBeCloseTo(far.maxHp * 0.5, 5);
  });

  it('아문 닭에게 1초에 한 번까지 연출. 다 찬 닭은 더 아물지 않고 연출도 없다', () => {
    const { world } = arena();
    spawnTestEnemy(world, 'n8-post', 300, 0, { affixes: ['haepumeun'] });
    const hurt = spawnTestEnemy(world, 'n8-post', 300, 150);
    const whole = spawnTestEnemy(world, 'n8-post', 150, 0);
    hurt.hp = hurt.maxHp * 0.2;
    runTicks(world, sec(4.1));
    const near = (f: { x: number; y: number }, m: Enemy): boolean => Math.hypot(f.x - m.x, f.y - m.y) < 1;
    const healFx = world.fx.filter((f) => f.kind === 'heal');
    const onHurt = healFx.filter((f) => near(f, hurt)).length;
    expect(onHurt).toBeGreaterThanOrEqual(3);
    expect(onHurt).toBeLessThanOrEqual(5);
    expect(healFx.filter((f) => near(f, whole)).length).toBe(0);
    expect(whole.hp).toBe(whole.maxHp);
    // 다 차면 넘치지 않는다
    runTicks(world, sec(40));
    expect(hurt.hp).toBe(hurt.maxHp);
  });

  it('우두머리는 아물게 하지 않는다', () => {
    const { world, player } = makeTestWorld({ idle: false, spec: { objective: 'boss', kind: 'boss', bossId: 'saebyeokjabi' } });
    for (const s of [...player.skills]) removeSkill(player, s.defId);
    const b = world.getEnemy(world.combat.bossId)!;
    expect(b.boss).not.toBeNull();
    runTicks(world, 900, {}, () => !b.boss!.invuln);
    expect(b.boss!.invuln).toBe(false);
    strike(player, b, b.maxHp * 0.05);
    const sun = spawnTestEnemy(world, 'n8-post', b.x + 60, b.y, { affixes: ['haepumeun'] });
    const mate = spawnTestEnemy(world, 'n8-post', b.x - 60, b.y);
    mate.hp = mate.maxHp * 0.5;
    const h0 = b.hp;
    // 우두머리가 걸어도 해 품은 닭과 견줄 닭이 곁에 붙어 있게 한다
    runTicks(world, sec(2), {}, () => {
      sun.x = b.x + 60;
      sun.y = b.y;
      mate.x = b.x - 60;
      mate.y = b.y;
      return false;
    });
    expect(b.hp).toBeLessThanOrEqual(h0);
    expect(mate.hp).toBeGreaterThan(mate.maxHp * 0.5);
  });

  it('쉬지 않고 쳐도 둘레가 더디게 줄어든다: 해 품은 닭부터 잡는 까닭', () => {
    const drain = (affixes: string[]): number => {
      const { world, player } = arena();
      spawnTestEnemy(world, 'n8-post', 300, 0, { affixes });
      const m = spawnTestEnemy(world, 'n8-post', 300, 150);
      for (let i = 0; i < 6; i++) {
        strike(player, m, 10);
        runTicks(world, sec(1));
      }
      return m.maxHp - m.hp;
    };
    const plain = drain([]);
    const sunny = drain(['haepumeun']);
    expect(plain).toBeCloseTo(60);
    expect(plain - sunny).toBeGreaterThan(10);
  });
});

describe('껍질 쓴 kkeopjilsseun', () => {
  it('한 방은 최대 체력의 12% 까지만 먹힌다. 한도에 걸린 방에는 껍질이 튄다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'n8-post', 300, 0, { affixes: ['kkeopjilsseun'] });
    const cap = e.maxHp * 0.12;
    strike(player, e, e.maxHp * 0.5);
    expect(e.maxHp - e.hp).toBeCloseTo(cap);
    expect(countFx(world, 'shell')).toBe(1);
    // 떠오르는 피해 숫자도 깎인 값이다
    const hit = world.fx.filter((f) => f.kind === 'hit' || f.kind === 'crit').pop();
    expect(hit?.n).toBeCloseTo(cap);
  });

  it('한도 아래의 방은 그대로 먹히고 껍질도 튀지 않는다', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'n8-post', 300, 0, { affixes: ['kkeopjilsseun'] });
    for (let i = 0; i < 10; i++) {
      strike(player, e, 5);
      runTicks(world, 2);
    }
    expect(e.maxHp - e.hp).toBeCloseTo(50);
    expect(countFx(world, 'shell')).toBe(0);
  });

  it('큰 한 방으로는 아홉 방이 든다(끝내 쓰러진다). 맨닭은 한 방', () => {
    const { world, player } = arena();
    const plain = spawnTestEnemy(world, 'n8-post', 300, 150);
    const shell = spawnTestEnemy(world, 'n8-post', 300, -150, { affixes: ['kkeopjilsseun'] });
    strike(player, plain, 1000);
    expect(plain.dead).toBe(true);
    let n = 0;
    while (!shell.dead && n < 20) {
      strike(player, shell, 1000);
      runTicks(world, 7);
      n++;
    }
    expect(shell.dead).toBe(true);
    expect(n).toBe(9);
    // 껍질은 0.1초에 한 번까지라 방마다 하나
    expect(countFx(world, 'shell')).toBeGreaterThanOrEqual(8);
  });

  it('산탄 여러 알이 한 틱에 걸려도 껍질 연출은 한 번', () => {
    const { world, player } = arena();
    const e = spawnTestEnemy(world, 'n8-post', 300, 0, { affixes: ['kkeopjilsseun'] });
    e.hp = e.maxHp;
    for (let i = 0; i < 3; i++) strike(player, e, e.maxHp * 0.2);
    expect(e.maxHp - e.hp).toBeCloseTo(e.maxHp * 0.36);
    expect(countFx(world, 'shell')).toBe(1);
  });
});
