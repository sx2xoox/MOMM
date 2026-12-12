/**
 * 묶음 A3 잠긴 연장 ㄱ 8 + 탄 8 (docs/plan/arsenal.md §5 · §6).
 * 이 묶음의 연장 · 탄과 그 각성 열쇠 패 · 잠금 업적, 그리고 시험용 밤손님 · 무대(_guide)만 싣는다.
 * 연장마다 엔진 위에서 쏘아 보고, 단계와 각성이 설계서가 적은 일을 실제로 하는지 본다.
 */
import { describe, expect, it } from 'vitest';
import { allProblems, checkContent } from '@/content/_lib/gate';
import type { ChickenLook } from '@/render/look';
import { P } from '@/render/palette';
import { defineEnemy, Projectiles, Props, Weapons } from '@/sim/registry';
import { countFx, enemyCtx, giveCard, giveSkill, holdStill, makeTestWorld, playerCtx, runTicks, spawnTestEnemy, spawnTestFlock } from '@/sim/testkit';
import type { TestWorldOpts } from '@/sim/testkit';
import type { SimProp } from '@/sim/internal';
import type { Enemy, Player, Projectile } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';
import { gateEnv } from './_gate';

const WEAPONS = ['hwaseung', 'buchae', 'bangul', 'yeopjeon', 'solip', 'dokkaebibul', 'godeureum', 'banditbul'] as const;
const SHOTS = ['p.slug', 'p.gust', 'p.coin', 'p.cointoss', 'p.needle', 'p.wisp', 'p.icicle', 'p.firefly'] as const;

import.meta.glob('./_guide/**/*.ts', { eager: true });
import.meta.glob(
  [
    '/src/content/weapons/hwaseung.ts',
    '/src/content/weapons/buchae.ts',
    '/src/content/weapons/bangul.ts',
    '/src/content/weapons/yeopjeon.ts',
    '/src/content/weapons/solip.ts',
    '/src/content/weapons/dokkaebibul.ts',
    '/src/content/weapons/godeureum.ts',
    '/src/content/weapons/banditbul.ts',
    '/src/content/projectiles/p-slug.ts',
    '/src/content/projectiles/p-gust.ts',
    '/src/content/projectiles/p-coin.ts',
    '/src/content/projectiles/p-cointoss.ts',
    '/src/content/projectiles/p-needle.ts',
    '/src/content/projectiles/p-wisp.ts',
    '/src/content/projectiles/p-icicle.ts',
    '/src/content/projectiles/p-firefly.ts',
    '/src/content/cards/dalgunindu.ts',
    '/src/content/cards/saeudeung.ts',
    '/src/content/cards/gutpan.ts',
    '/src/content/cards/pandon.ts',
    '/src/content/cards/hwimori.ts',
    '/src/content/cards/honbul.ts',
    '/src/content/cards/eoreumkkeul.ts',
    '/src/content/cards/saebyeokdal.ts',
    '/src/content/achievements/ach-heundeulgi.ts',
    '/src/content/achievements/ach-igyeong.ts',
    '/src/content/achievements/ach-gutpan.ts',
    '/src/content/achievements/ach-gugyeong.ts',
    '/src/content/achievements/ach-seoreungogae.ts',
    '/src/content/achievements/ach-moksuin.ts',
    '/src/content/achievements/ach-sagyeong.ts',
    '/src/content/achievements/ach-sijin.ts',
    // 함께 돌려 보는 본보기 재주(쥐불놀이)와 그 탄
    '/src/content/skills/jwibulnori.ts',
    '/src/content/projectiles/p-firecan.ts',
    '/src/content/projectiles/p-firetoss.ts',
  ],
  { eager: true },
);
const SOURCES = import.meta.glob(
  [
    '/src/content/weapons/hwaseung.ts',
    '/src/content/weapons/buchae.ts',
    '/src/content/weapons/bangul.ts',
    '/src/content/weapons/yeopjeon.ts',
    '/src/content/weapons/solip.ts',
    '/src/content/weapons/dokkaebibul.ts',
    '/src/content/weapons/godeureum.ts',
    '/src/content/weapons/banditbul.ts',
    '/src/content/projectiles/p-slug.ts',
    '/src/content/projectiles/p-gust.ts',
    '/src/content/projectiles/p-coin.ts',
    '/src/content/projectiles/p-cointoss.ts',
    '/src/content/projectiles/p-needle.ts',
    '/src/content/projectiles/p-wisp.ts',
    '/src/content/projectiles/p-icicle.ts',
    '/src/content/projectiles/p-firefly.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

// ── 시험용 닭 ─────────────────────────────────────────────────────────────
const T = (ko: string): { ko: string } => ({ ko });
const LOOK: ChickenLook = { body: 'hen', size: 28, palette: { body: '#c8b79a' } };
const BASE = { blurb: T('시험용 닭이다.'), look: LOOK, xp: 1, speed: 0, touch: 0, move: { kind: 'static' as const } };
/** 무거워서 거의 밀리지 않는 과녁 */
defineEnemy({ ...BASE, id: 'a3t.post', name: T('말뚝닭'), tier: 'grunt', hp: 100, radius: 15, mass: 20 });
/** 보통 무게라 바람에 밀려나는 과녁 */
defineEnemy({ ...BASE, id: 'a3t.sack', name: T('짚닭'), tier: 'grunt', hp: 100, radius: 15, mass: 1 });
/** 가볍고 약한 병아리 */
defineEnemy({ ...BASE, id: 'a3t.chick', name: T('병아리'), tier: 'fodder', hp: 10, radius: 10, mass: 0.3 });
/** 곧바로 울기 시작해서 30초 동안 운다 */
defineEnemy({
  ...BASE,
  id: 'a3t.crier',
  name: T('우는 닭'),
  tier: 'grunt',
  hp: 100,
  radius: 15,
  mass: 20,
  attacks: [{ kind: 'crow', cooldown: 60, warmup: 0.05, windup: 0.4, charge: 30, radius: 200, damage: 20 }],
});

// ── 도구 ─────────────────────────────────────────────────────────────────
const ticks = (s: number): number => Math.round(s / DT);
const FIRE = { fire: true, aim: 0 };
const IDLE = { fire: false, aim: 0 };

/** 시험 밤손님(고슴도치)이 그 연장을 그 단계로 든다. 치명타는 끈다 */
function arm(weaponId: string, level = 1, awakened = false, over: TestWorldOpts = {}): { world: World; player: Player } {
  const t = makeTestWorld({ charId: 'guide-gosumdochi', weaponId, ...over, spec: { biomeId: 'guide-jangteo', ...over.spec } });
  t.player.stats.setMods('test', [{ stat: 'critChance', mult: 0 }]);
  t.player.iframes = 1e9;
  t.player.weapon.level = level;
  t.player.weapon.awakened = awakened;
  return t;
}

/** 과녁 하나. 체력을 넉넉히(hpMul) 줘서 여러 번 맞혀도 쓰러지지 않는다 */
function post(world: World, x: number, y: number, id = 'a3t.post', hpMul = 10): Enemy {
  const e = spawnTestEnemy(world, id, x, y, { hpMul });
  holdStill(e);
  return e;
}

/** 울기 시작할 때까지 기다린 우는 닭 */
function crier(world: World, x: number, y: number): Enemy {
  const e = spawnTestEnemy(world, 'a3t.crier', x, y, { hpMul: 10 });
  runTicks(world, ticks(3), IDLE, () => e.crow > 0);
  expect(e.crow).toBeGreaterThan(0);
  return e;
}

const lost = (e: Enemy): number => e.maxHp - e.hp;

/** 무리 하나를 세우고 대장닭만 (x, y) 에 둔다. 졸개는 멀리 치워 탄길을 막지 않게 한다 */
function leaderAt(world: World, x: number, y: number): { lead: Enemy; mates: Enemy[] } {
  const flock = spawnTestFlock(world, [{ enemy: 'a3t.post', count: 3 }], 0, -400);
  const [lead, ...mates] = flock as [Enemy, ...Enemy[]];
  expect(lead.leader).toBe(true);
  for (const e of flock) holdStill(e);
  place(lead, x, y);
  mates.forEach((e, i) => place(e, -500, -300 + i * 600));
  world.grid.rebuild(world.enemies);
  return { lead, mates };
}

function place(e: Enemy, x: number, y: number): void {
  const m = e as { x: number; y: number };
  m.x = x;
  m.y = y;
}

/** 처음 보았을 때의 탄 모습 */
interface Seen {
  id: number;
  t: number;
  x: number;
  y: number;
  angle: number;
  damage: number;
  radius: number;
  pierce: number;
  life: number;
  args: number[];
  hasStatus: boolean;
}

/** 새로 나오는 그 탄을 지켜본다. look 을 틱마다 부른다(runTicks 의 until 자리에 넣는다) */
function spy(world: World, projId: string): { shots: Seen[]; look: () => boolean } {
  const known = new Set<number>(world.projectiles.filter((p) => p.defId === projId).map((p) => p.id));
  const shots: Seen[] = [];
  const look = (): boolean => {
    for (const p of world.projectiles) {
      if (p.dead || p.defId !== projId || known.has(p.id)) continue;
      known.add(p.id);
      shots.push({
        id: p.id,
        t: world.time,
        x: p.x,
        y: p.y,
        angle: p.angle,
        damage: p.damage,
        radius: p.radius,
        pierce: p.pierce,
        life: p.life,
        args: p.args.slice(),
        hasStatus: p.status !== null && p.status.length > 0,
      });
    }
    return false;
  };
  return { shots, look };
}

const live = (world: World, projId: string): Projectile[] => world.projectiles.filter((p) => !p.dead && p.team === 0 && p.defId === projId);

/** 한 발만 쏘고 손을 뗀 채 s 초를 더 돌린다 */
function oneShot(world: World, player: Player, s: number, aim = 0, watch?: () => boolean): void {
  const n = player.weapon.shots;
  runTicks(world, ticks(2), { fire: true, aim }, () => {
    watch?.();
    return player.weapon.shots > n;
  });
  runTicks(world, ticks(s), { fire: false, aim }, watch);
}

// ── 문지기 ───────────────────────────────────────────────────────────────
describe('A3 잠긴 연장 ㄱ: 정의와 문지기', () => {
  it('여덟 연장과 여덟 탄이 설계서대로 서고 문지기를 지난다', () => {
    const weapons = WEAPONS.map((id) => Weapons.get(id));
    const projectiles = SHOTS.map((id) => Projectiles.get(id));
    expect(weapons.map((d) => [d.id, d.element, d.rate, d.awaken?.requires, d.unlock])).toEqual([
      ['hwaseung', 'fire', 0.55, 'dalgunindu', 'ach.heundeulgi'],
      ['buchae', 'wind', 1.6, 'saeudeung', 'ach.igyeong'],
      ['bangul', 'moon', 1.1, 'gutpan', 'ach.gutpan'],
      ['yeopjeon', 'phys', 2, 'pandon', 'ach.gugyeong'],
      ['solip', 'poison', 9, 'hwimori', 'ach.seoreungogae'],
      ['dokkaebibul', 'fire', 1.3, 'honbul', 'ach.moksuin'],
      ['godeureum', 'frost', 1.5, 'eoreumkkeul', 'ach.sagyeong'],
      ['banditbul', 'moon', 4, 'saebyeokdal', 'ach.sijin'],
    ]);
    for (const d of weapons) {
      expect(d.held, d.id).toBe(d.id);
      expect(d.icon.motif, d.id).toBe(d.id);
      expect(d.mode ?? 'auto', d.id).toBe('auto');
    }
    expect(Object.keys(SOURCES).length).toBe(16);
    const report = checkContent({ weapons, projectiles }, gateEnv({ sources: SOURCES }));
    const problems = allProblems(report);
    expect(problems, problems.join('\n')).toEqual([]);
  });

  it('탄은 전부 찬 색이다(밤손님의 것)', () => {
    const cool = new Set<string>([P.jade, P.celadon, P.wisp, P.ice, P.moon, P.venom, P.white]);
    for (const id of SHOTS) {
      const look = Projectiles.get(id).look;
      expect(cool.has(look.color ?? ''), `${id} color`).toBe(true);
      if (look.core !== undefined) expect(cool.has(look.core), `${id} core`).toBe(true);
    }
  });
});

// ── 화승총 ───────────────────────────────────────────────────────────────
describe('화승총', () => {
  it('1단계: 1.8초에 한 발, 피해 40 과 화상 3(3초), 총구 연기와 흔들림', () => {
    const { world, player } = arm('hwaseung');
    const e = post(world, 300, 0);
    runTicks(world, ticks(1), FIRE, () => lost(e) > 0);
    expect(lost(e)).toBeCloseTo(40, 0);
    expect(e.statuses.burn?.power).toBeCloseTo(3, 5);
    expect(e.statuses.burn!.t).toBeGreaterThan(2.8);
    expect(countFx(world, 'shake')).toBeGreaterThanOrEqual(1);
    expect(countFx(world, 'dust')).toBeGreaterThanOrEqual(1);
    runTicks(world, ticks(3.5), FIRE);
    // 0.25 · 2.07 · 3.89 초
    expect(player.weapon.shots).toBe(3);
  });

  it('2단계: 대장닭은 60% 를 더 맞는다(우두머리 아닌 대장닭)', () => {
    const { world } = arm('hwaseung', 2);
    const { lead } = leaderAt(world, 300, 0);
    runTicks(world, ticks(1), FIRE, () => lost(lead) > 0);
    expect(lost(lead)).toBeCloseTo(40 + 24, 0);
    const solo = arm('hwaseung', 2);
    const e = post(solo.world, 300, 0);
    runTicks(solo.world, ticks(1), FIRE, () => lost(e) > 0);
    expect(lost(e)).toBeCloseTo(40, 0);
  });

  it('3단계: 피해 48, 닭 셋까지 꿰뚫는다', () => {
    const { world, player } = arm('hwaseung', 3);
    const line = [200, 260, 320, 380].map((x) => post(world, x, 0));
    oneShot(world, player, 0.6);
    // 탄 피해 48 에 화상(3) 몇 틱이 붙는다
    for (const e of line.slice(0, 3)) {
      expect(lost(e)).toBeGreaterThanOrEqual(48);
      expect(lost(e)).toBeLessThan(48 + 3);
    }
    expect(lost(line[3]!)).toBe(0);
  });

  it('4단계: 한 발에 쓰러뜨리면 0.35초 뒤 한 발이 더 나간다(누르고 있을 때)', () => {
    const run = (level: number): Seen[] => {
      const { world } = arm('hwaseung', level);
      for (let i = 0; i < 6; i++) post(world, 150 + i * 40, 0, 'a3t.chick', 1);
      const s = spy(world, 'p.slug');
      runTicks(world, ticks(1.2), FIRE, s.look);
      return s.shots;
    };
    expect(run(3)).toHaveLength(1);
    const shots = run(4);
    expect(shots.length).toBeGreaterThanOrEqual(2);
    const gap = shots[1]!.t - shots[0]!.t;
    // 탄이 첫 병아리에 닿는 데 0.1초 남짓, 그 뒤 0.35초
    expect(gap).toBeGreaterThan(0.4);
    expect(gap).toBeLessThan(0.6);
    // 손을 떼면 덤 발은 나가지 않는다
    const { world } = arm('hwaseung', 4);
    for (let i = 0; i < 6; i++) post(world, 150 + i * 40, 0, 'a3t.chick', 1);
    const s = spy(world, 'p.slug');
    runTicks(world, ticks(0.3), FIRE, s.look);
    runTicks(world, ticks(1.7), IDLE, s.look);
    expect(s.shots).toHaveLength(1);
  });

  it('5단계: 첫 타격 자리가 둘레 70 으로 터져 피해 20 과 화상 5 를 준다(탄마다 한 번)', () => {
    const { world, player } = arm('hwaseung', 5);
    const a = post(world, 300, 0);
    const b = post(world, 440, 0);
    const side = post(world, 300, 50);
    const far = post(world, 440, 50);
    oneShot(world, player, 0.3);
    expect(lost(side)).toBeCloseTo(20, 0);
    expect(side.statuses.burn?.power).toBeCloseTo(5, 5);
    // 꿰뚫고 간 둘째 닭에서는 터지지 않는다
    expect(lost(far)).toBe(0);
    expect(lost(a)).toBeGreaterThanOrEqual(56 + 20);
    expect(lost(b)).toBeGreaterThanOrEqual(56);
    expect(lost(b)).toBeLessThan(56 + 3);
  });

  it('각성: 탄은 불을 싣지 않고, 불타는 닭을 맞히면 남은 화상을 둘레 90 에 터뜨린 뒤 굵은 불(10)을 다시 붙인다', () => {
    const { world, player } = arm('hwaseung', 5, true);
    const e = post(world, 300, 0);
    const n = post(world, 300, 60);
    playerCtx(player).applyStatus(e, { id: 'burn', power: 4, duration: 10 });
    const s = spy(world, 'p.slug');
    let t = 0;
    const before = countFx(world, 'explode');
    runTicks(world, ticks(1), FIRE, () => {
      s.look();
      if (lost(n) > 0) return true;
      t = e.statuses.burn!.t;
      return false;
    });
    expect(s.shots[0]!.hasStatus).toBe(false);
    // 둘레의 닭: 5단계 터짐 20 + 화상 터뜨림 4 × 남은 시간 × 2.5
    expect(lost(n)).toBeCloseTo(20 + 4 * t * 2.5, 0);
    expect(e.statuses.burn?.power).toBeCloseTo(10, 5);
    expect(countFx(world, 'explode') - before).toBeGreaterThanOrEqual(2);
    // 불이 없던 닭에는 5 를 붙인다
    const fresh = arm('hwaseung', 5, true);
    const c = post(fresh.world, 300, 0);
    runTicks(fresh.world, ticks(1), FIRE, () => lost(c) > 0);
    runTicks(fresh.world, 1, IDLE);
    expect(c.statuses.burn?.power).toBeCloseTo(5, 5);
  });
});

// ── 부채 ─────────────────────────────────────────────────────────────────
describe('부채', () => {
  it('1단계: 넓은 바람이 지나간 길의 닭을 모두 치고 민다(피해 12, 넓이 30 그대로)', () => {
    const { world, player } = arm('buchae');
    const line = [120, 180, 240].map((x) => post(world, x, 0, 'a3t.sack'));
    const x0 = line.map((e) => e.x);
    const s = spy(world, 'p.gust');
    oneShot(world, player, 0.8, 0, s.look);
    expect(line.map((e) => Math.round(lost(e)))).toEqual([12, 12, 12]);
    line.forEach((e, i) => expect(e.x - x0[i]!).toBeGreaterThan(15));
    expect(s.shots).toHaveLength(1);
    expect(s.shots[0]!.radius).toBeCloseTo(30, 5);
  });

  it('2단계: 바람이 0.6초에 두 배로 넓어진다. 피해 14', () => {
    const { world } = arm('buchae', 2);
    let r = 0;
    runTicks(world, ticks(1.2), FIRE, () => {
      for (const p of live(world, 'p.gust')) if (p.age >= 0.6) r = Math.max(r, p.radius);
      return false;
    });
    expect(r).toBeCloseTo(60, 0);
    const e = post(world, 150, 0);
    runTicks(world, ticks(1), FIRE, () => lost(e) > 0);
    expect(lost(e)).toBeCloseTo(14, 5);
  });

  it('3단계: 밀려나 벽에 닿은 닭은 피해 10 을 더 받고 기절한다', () => {
    const { world, player } = arm('buchae', 3);
    const wall = world.arena.w / 2;
    player.x = wall - 260;
    // 무게 1 인 닭은 밀린 힘이 120 아래로 줄기 전까지 17 남짓 미끄러진다
    const nearWall = post(world, wall - 25, 0, 'a3t.sack');
    const open = post(world, wall - 180, 0, 'a3t.sack');
    oneShot(world, player, 0.6);
    expect(lost(nearWall)).toBeCloseTo(14 + 10, 5);
    expect(nearWall.statuses.stun?.t ?? 0).toBeGreaterThan(0);
    expect(lost(open)).toBeCloseTo(14, 5);
    expect(open.statuses.stun?.t ?? 0).toBe(0);
  });

  it('4단계: 0.15초 뒤 60% 바람이 하나 더 나가고, 뒤 바람이 지나간 길의 닭 탄을 지운다', () => {
    const run = (level: number): { gusts: Seen[]; left: number } => {
      const { world, player } = arm('buchae', level);
      const shooter = post(world, -400, 300);
      const ectx = enemyCtx(world);
      for (const [x, y] of [
        [120, 0],
        [170, 12],
        [220, -12],
      ] as const) {
        ectx.shoot(shooter, { proj: 'guide-eb.gamssi', x, y, angle: Math.PI / 2, speed: 1, damage: 1, life: 30 });
      }
      const s = spy(world, 'p.gust');
      oneShot(world, player, 0.8, 0, s.look);
      const left = world.projectiles.filter((p) => !p.dead && p.team === 1).length;
      return { gusts: s.shots, left };
    };
    const three = run(3);
    expect(three.gusts).toHaveLength(1);
    expect(three.left).toBe(3);
    const four = run(4);
    expect(four.gusts).toHaveLength(2);
    expect(four.gusts[1]!.t - four.gusts[0]!.t).toBeCloseTo(0.15, 1);
    expect(four.gusts[1]!.damage).toBeCloseTo(14 * 0.6, 5);
    expect(four.gusts[1]!.args[1]).toBe(1);
    expect(four.left).toBe(0);
  });

  it('5단계: 피해 17, 맞은 닭이 1.5초 동안 40% 굼뜨다', () => {
    const { world } = arm('buchae', 5);
    const e = post(world, 150, 0);
    runTicks(world, ticks(1), FIRE, () => lost(e) > 0);
    expect(lost(e)).toBeCloseTo(17, 5);
    expect(e.statuses.slow?.power).toBeCloseTo(0.4, 5);
    expect(e.statuses.slow!.t).toBeGreaterThan(1.4);
  });

  it('각성: 밀려난 닭이 앞의 닭을 쓸고 가고(피해 8), 쓸린 닭도 한 다리 더 잇는다(두 다리까지)', () => {
    // 4단계의 뒤 바람이 끼지 않게 3단계에서 본다
    const run = (awakened: boolean): number[] => {
      const { world, player } = arm('buchae', 3, awakened);
      const chain = [250, 420, 530, 650].map((x) => post(world, x, 0, 'a3t.chick', 100));
      oneShot(world, player, 1.5);
      return chain.map((e) => Math.round(lost(e) * 10) / 10);
    };
    expect(run(false)).toEqual([14, 0, 0, 0]);
    // 셋째는 넷째에 닿을 만큼 밀리지만 두 다리에서 멈춘다
    expect(run(true)).toEqual([14, 8, 8, 0]);
  });
});

// ── 방울 ─────────────────────────────────────────────────────────────────
describe('방울', () => {
  it('1단계: 둘레 170 으로 0.3초에 퍼지는 고리. 가까운 닭이 먼저 맞고(피해 18), 밖의 닭은 맞지 않는다', () => {
    const { world, player } = arm('bangul');
    const near = post(world, 80, 0);
    const mid = post(world, 0, 160);
    const far = post(world, -250, 0);
    const when = new Map<Enemy, number>();
    const fired = countFx(world, 'ring');
    oneShot(world, player, 0.5, 0, () => {
      for (const e of [near, mid]) if (lost(e) > 0 && !when.has(e)) when.set(e, world.time);
      return false;
    });
    expect(countFx(world, 'ring') - fired).toBeGreaterThanOrEqual(1);
    expect(lost(near)).toBeCloseTo(18, 5);
    expect(lost(mid)).toBeCloseTo(18, 5);
    expect(lost(far)).toBe(0);
    expect(when.get(near)!).toBeLessThan(when.get(mid)!);
    expect(when.get(mid)! - when.get(near)!).toBeGreaterThan(0.1);
  });

  it('2단계: 우는 닭은 고리에 두 배로 맞는다', () => {
    const { world, player } = arm('bangul', 2);
    const c = crier(world, 120, 0);
    const p = post(world, -120, 0);
    const hp0 = c.hp;
    oneShot(world, player, 0.5);
    expect(hp0 - c.hp).toBeCloseTo(36, 5);
    expect(lost(p)).toBeCloseTo(18, 5);
  });

  it('3단계: 세 번째 울림은 1.65배 멀리, 1.5배 세게 퍼진다. 기본 피해 21', () => {
    const { world } = arm('bangul', 3);
    const near = post(world, 100, 0);
    const far = post(world, 0, 260);
    const got: number[] = [];
    let last = 0;
    runTicks(world, ticks(0.25 + 2 / 1.1 + 0.5), FIRE, () => {
      if (lost(far) > last) {
        got.push(lost(far) - last);
        last = lost(far);
      }
      return false;
    });
    expect(got).toHaveLength(1);
    expect(got[0]).toBeCloseTo(31.5, 5);
    expect(lost(near)).toBeCloseTo(21 + 21 + 31.5, 5);
  });

  it('4단계: 다 퍼진 고리가 돌아오며 40% 로 한 번 더 친다(밀지 않는다)', () => {
    const { world, player } = arm('bangul', 4);
    const e = post(world, 120, 0, 'a3t.sack');
    oneShot(world, player, 0.3);
    const x1 = e.x;
    expect(lost(e)).toBeCloseTo(21, 5);
    runTicks(world, ticks(0.5), IDLE);
    expect(lost(e)).toBeCloseTo(21 * 1.4, 5);
    // 돌아오는 고리는 밀지 않는다(밀린 뒤 남은 미끄러짐보다 더 가지 않는다)
    expect(Math.abs(e.x - x1)).toBeLessThan(15);
  });

  it('5단계: 0.4초 넘게 서서 울리면 고리가 1.4배 넓고 1.25배 세다(피해 24)', () => {
    const still = arm('bangul', 5);
    const a = post(still.world, 0, 120);
    const b = post(still.world, 0, -215);
    runTicks(still.world, ticks(0.6), IDLE);
    oneShot(still.world, still.player, 0.8);
    // 나가며 30, 돌아오며 40%
    expect(lost(a)).toBeCloseTo(30 * 1.4, 5);
    expect(lost(b)).toBeCloseTo(30 * 1.4, 5);
    const moving = arm('bangul', 5);
    const c = post(moving.world, 0, 120);
    const d = post(moving.world, 0, -215);
    runTicks(moving.world, ticks(0.6), { ...IDLE, mx: 1 });
    const n = moving.player.weapon.shots;
    runTicks(moving.world, ticks(1), { ...FIRE, mx: 1 }, () => moving.player.weapon.shots > n);
    runTicks(moving.world, ticks(0.8), { ...IDLE, mx: 1 });
    expect(lost(c)).toBeCloseTo(24 * 1.4, 5);
    expect(lost(d)).toBe(0);
  });

  it('각성: 일곱 번째 울림이 2.5배 넓고 일곱 배로 치며 기절 0.6초, 재주 · 고유 재주를 1.5초 당긴다', () => {
    const { world, player } = arm('bangul', 5, true);
    const far = post(world, 500, 0);
    player.activeCd = 60;
    let drop = 0;
    let prev = player.activeCd;
    let flashes = 0;
    const f0 = countFx(world, 'flash');
    let stunned = false;
    runTicks(world, ticks(0.25 + 6 / 1.1 + 0.4), FIRE, () => {
      drop = Math.max(drop, prev - player.activeCd);
      prev = player.activeCd;
      flashes = countFx(world, 'flash') - f0;
      if ((far.statuses.stun?.t ?? 0) > 0) stunned = true;
      return false;
    });
    expect(player.weapon.shots).toBe(7);
    expect(flashes).toBe(1);
    expect(drop).toBeGreaterThan(1.45);
    expect(stunned).toBe(true);
    // 서서 울린 일곱째: 24 × 7 × 1.25 = 210, 돌아오는 고리 40%
    expect(lost(far)).toBeCloseTo(210 * 1.4, 5);
  });
});

// ── 엽전 꾸러미 ───────────────────────────────────────────────────────────
describe('엽전 꾸러미', () => {
  /** 서로 180 안에 지그재그로 선 과녁들. 한 번 건너뛴 닭끼리는 180 밖이다 */
  const zig = (world: World): Enemy[] => [200, 320, 440, 560, 680].map((x, i) => post(world, x, i % 2 === 0 ? 0 : 50));

  it('1단계: 맞은 닭에서 180 안의 가장 가까운 닭으로 두 번 튀고, 튈 때마다 80%', () => {
    const { world, player } = arm('yeopjeon');
    const line = zig(world);
    oneShot(world, player, 1);
    expect(line.map((e) => Math.round(lost(e) * 100) / 100)).toEqual([7, 5.6, 4.48, 0, 0]);
  });

  it('1단계: 튈 닭이 없으면 그 닭 머리로 되튀어 0.3초 뒤 떨어진다', () => {
    const { world, player } = arm('yeopjeon');
    const e = post(world, 200, 0);
    const s = spy(world, 'p.cointoss');
    let first = 0;
    let second = 0;
    oneShot(world, player, 1, 0, () => {
      s.look();
      if (first === 0 && lost(e) > 0) first = world.time;
      if (second === 0 && lost(e) > 7.5) second = world.time;
      return false;
    });
    expect(s.shots).toHaveLength(1);
    expect(lost(e)).toBeCloseTo(7 + 5.6, 5);
    expect(second - first).toBeCloseTo(0.3, 1);
  });

  it('2단계: 둘레에 대장닭이 있으면 그쪽으로 먼저 튀고 1.3배', () => {
    const { world, player } = arm('yeopjeon', 2);
    const first = post(world, 200, 0);
    const { lead } = leaderAt(world, 330, 100);
    // 다른 닭이 더 가깝다. 그래도 대장닭에게 튄다
    const near = post(world, 290, -20);
    oneShot(world, player, 1);
    expect(lost(first)).toBeCloseTo(7, 5);
    expect(lost(lead)).toBeCloseTo(5.6 * 1.3, 5);
    // 가까운 닭은 대장닭 다음 차례로 맞는다(덤 없이 7 × 0.8 × 0.8)
    expect(lost(near)).toBeCloseTo(4.48, 5);
  });

  it('3단계: 네 번 튄다(피해 8). 4단계: 튈수록 1.15배씩 세진다', () => {
    const three = arm('yeopjeon', 3);
    const a = zig(three.world);
    oneShot(three.world, three.player, 1.5);
    expect(a.map((e) => Math.round(lost(e) * 1000) / 1000)).toEqual([8, 6.4, 5.12, 4.096, 3.277]);
    const four = arm('yeopjeon', 4);
    const b = zig(four.world);
    oneShot(four.world, four.player, 1.5);
    expect(b.map((e) => Math.round(lost(e) * 1000) / 1000)).toEqual([8, 9.2, 10.58, 12.167, 13.992]);
  });

  it('5단계: 세 번째 던짐마다 엽전 셋이 부채꼴로 나간다', () => {
    const { world, player } = arm('yeopjeon', 5);
    const per: number[] = [];
    let n = 0;
    runTicks(world, ticks(0.25 + 5 / 2 + 0.1), FIRE, () => {
      if (player.weapon.shots > n) {
        n = player.weapon.shots;
        per.push(live(world, 'p.coin').filter((p) => p.age <= DT * 1.5).length);
      }
      return false;
    });
    expect(per.slice(0, 6)).toEqual([1, 1, 3, 1, 1, 3]);
  });

  it('각성: 엽전에 쓰러진 닭에서 엽전 셋이 흩어지고, 대장닭은 두 번 맞을 때마다 되튐을 덤으로 받는다', () => {
    const { world, player } = arm('yeopjeon', 5, true);
    const chick = post(world, 200, 0, 'a3t.chick', 0.5);
    const s = spy(world, 'p.coin');
    oneShot(world, player, 0.3, 0, s.look);
    expect(chick.dead).toBe(true);
    const scattered = s.shots.filter((c) => Math.hypot(c.x - chick.x, c.y - chick.y) < chick.radius + 12);
    expect(scattered).toHaveLength(3);
    for (const c of scattered) expect(c.args[0]).toBe(2);

    const tossed = (awakened: boolean): number => {
      const t = arm('yeopjeon', 5, awakened);
      leaderAt(t.world, 250, 0);
      const toss = spy(t.world, 'p.cointoss');
      runTicks(t.world, ticks(0.25 + 1 / 2 + 0.1), FIRE, toss.look);
      expect(t.player.weapon.shots).toBe(2);
      runTicks(t.world, ticks(0.5), IDLE, toss.look);
      return toss.shots.length;
    };
    expect(tossed(false)).toBe(2);
    expect(tossed(true)).toBe(3);
  });
});

// ── 솔잎 다발 ─────────────────────────────────────────────────────────────
describe('솔잎 다발', () => {
  const poison = (e: Enemy): number => ((e.statuses.poison?.t ?? 0) > 0 ? (e.statuses.poison?.stacks ?? 0) : 0);

  it('1단계: 1초에 9발, 바늘 하나에 피해 2 와 중독 한 겹(세기 0.4). 2.4초면 스무 겹이 찬다', () => {
    const { world, player } = arm('solip');
    const e = post(world, 150, 0);
    runTicks(world, ticks(1), FIRE, () => lost(e) > 0);
    expect(lost(e)).toBeCloseTo(2, 1);
    expect(poison(e)).toBe(1);
    expect(e.statuses.poison?.power).toBeCloseTo(0.4, 5);
    runTicks(world, ticks(2.4), FIRE);
    expect(poison(e)).toBe(20);
    expect(player.weapon.shots).toBeGreaterThanOrEqual(23);
    expect(player.weapon.shots).toBeLessThanOrEqual(25);
  });

  it('2단계: 쉬지 않고 쏘면 1.5초에 걸쳐 흩어짐이 0.09 에서 0.02 로 준다. 중독 세기 0.5', () => {
    const spread = (level: number): number => {
      const { world } = arm('solip', level);
      const s = spy(world, 'p.needle');
      runTicks(world, ticks(3), FIRE, s.look);
      return Math.max(...s.shots.filter((x) => x.t > 1.8).map((x) => Math.abs(x.angle)));
    };
    expect(spread(1)).toBeGreaterThan(0.05);
    expect(spread(2)).toBeLessThanOrEqual(0.0201);
    const { world } = arm('solip', 2);
    const e = post(world, 150, 0);
    runTicks(world, ticks(1), FIRE, () => lost(e) > 0);
    expect(e.statuses.poison?.power).toBeCloseTo(0.5, 5);
  });

  it('3단계: 두 번에 한 번은 둘씩, 5단계는 늘 둘씩 나간다(중독 세기 0.6)', () => {
    const count = (level: number): number => {
      const { world, player } = arm('solip', level);
      const s = spy(world, 'p.needle');
      runTicks(world, ticks(2), FIRE, () => {
        s.look();
        return player.weapon.shots >= 10;
      });
      runTicks(world, 1, IDLE, s.look);
      return s.shots.length;
    };
    expect(count(1)).toBe(10);
    expect(count(3)).toBe(15);
    expect(count(5)).toBe(20);
    const { world } = arm('solip', 5);
    const e = post(world, 150, 0);
    runTicks(world, ticks(1), FIRE, () => lost(e) > 0);
    expect(e.statuses.poison?.power).toBeCloseTo(0.6, 5);
  });

  it('4단계: 스무 겹 찬 닭을 맞히면 독이 둘레 90 에 터진다(피해 16, 중독 여섯 겹). 같은 닭은 3초에 한 번', () => {
    const { world } = arm('solip', 4);
    const e = post(world, 150, 0);
    const side = post(world, 150, 70);
    let at = 0;
    let stacks = 0;
    const r0 = countFx(world, 'ring');
    runTicks(world, ticks(4), FIRE, () => {
      if (at === 0 && lost(side) > 0) {
        at = world.time;
        stacks = poison(e);
      }
      return false;
    });
    expect(at).toBeGreaterThan(0);
    // 스무 겹이 찬 뒤에야 터진다
    expect(stacks).toBe(20);
    expect(poison(side)).toBeGreaterThanOrEqual(6);
    expect(side.statuses.poison?.power).toBeCloseTo(0.5, 5);
    // 터짐은 3초에 한 번: 4초 동안 두 번까지
    const pops = countFx(world, 'ring') - r0;
    expect(pops).toBeGreaterThanOrEqual(1);
    expect(pops).toBeLessThanOrEqual(2);
    // 직접 맞은 피해 16(독 틱은 따로)
    expect(lost(side)).toBeGreaterThanOrEqual(16);
  });

  it('각성: 쉬지 않고 쏘면 1.5초마다 바늘 줄이 하나씩 늘어 다섯 줄까지', () => {
    const { world, player } = arm('solip', 5, true);
    const per: number[] = [];
    let n = 0;
    runTicks(world, ticks(5), FIRE, () => {
      if (player.weapon.shots > n) {
        n = player.weapon.shots;
        per.push(live(world, 'p.needle').filter((p) => p.age <= DT * 1.5).length);
      }
      return false;
    });
    expect(per[0]).toBe(2);
    expect(Math.max(...per)).toBe(5);
    expect(per[per.length - 1]).toBe(5);
  });
});

// ── 도깨비불 등 ───────────────────────────────────────────────────────────
describe('도깨비불 등', () => {
  it('1단계: 느린 불덩이(2.6초)가 옆의 닭을 쫓아가 친다(피해 16, 화상 2). 벽과 소품을 지난다', () => {
    expect(Projectiles.get('p.wisp').ghost).toBe(true);
    const { world, player } = arm('dokkaebibul');
    const e = post(world, 0, 200);
    const s = spy(world, 'p.wisp');
    oneShot(world, player, 2, 0, s.look);
    expect(s.shots).toHaveLength(1);
    expect(s.shots[0]!.life).toBeCloseTo(2.6, 1);
    expect(lost(e)).toBeGreaterThanOrEqual(16);
    expect(e.statuses.burn?.power).toBeCloseTo(2, 5);
  });

  it('2 · 3단계: 닭 하나를 지나 다음 닭도 치고(피해 18), 3단계부터 둘씩 나간다(하나에 12)', () => {
    const two = arm('dokkaebibul', 2);
    const a = post(two.world, 150, 0);
    const b = post(two.world, 260, 0);
    oneShot(two.world, two.player, 2);
    expect(lost(a)).toBeGreaterThanOrEqual(18);
    expect(lost(b)).toBeGreaterThanOrEqual(18);
    const three = arm('dokkaebibul', 3);
    const s = spy(three.world, 'p.wisp');
    oneShot(three.world, three.player, 0.1, 0, s.look);
    expect(s.shots).toHaveLength(2);
    expect(s.shots.map((x) => x.damage)).toEqual([12, 12]);
    expect(Math.abs(s.shots[0]!.angle - s.shots[1]!.angle)).toBeCloseTo(0.5, 1);
  });

  it('4단계: 700 안에 우는 닭이 있으면 가까운 닭을 두고 그 닭부터 쫓고, 우는 닭에게 50% 를 더 준다', () => {
    const { world, player } = arm('dokkaebibul', 4);
    const c = crier(world, -380, 0);
    const near = post(world, 160, 0);
    const hp0 = c.hp;
    oneShot(world, player, 2.4);
    expect(lost(near)).toBe(0);
    // 둘 다 우는 닭에게 간다: 하나에 12 + 6
    expect(hp0 - c.hp).toBeGreaterThanOrEqual(18 * 2 - 0.01);
  });

  it('5단계: 닭을 쓰러뜨린 불덩이는 피해 ×1.4 · 크기 ×1.2 · 수명 +1초로 커져서 또 간다(세 번까지)', () => {
    const { world, player } = arm('dokkaebibul', 5);
    post(world, 150, -40, 'a3t.chick', 1);
    post(world, 150, 40, 'a3t.chick', 1);
    const s = spy(world, 'p.wisp');
    let grown: { damage: number; radius: number; n: number } | null = null;
    oneShot(world, player, 1.5, 0, () => {
      s.look();
      for (const p of live(world, 'p.wisp')) if ((p.args[2] ?? 0) >= 1 && grown === null) grown = { damage: p.damage, radius: p.radius, n: p.args[2]! };
      return false;
    });
    expect(s.shots[0]!.damage).toBe(15);
    expect(grown).not.toBeNull();
    expect(grown!.n).toBe(1);
    expect(grown!.damage).toBeCloseTo(15 * 1.4, 5);
    expect(grown!.radius).toBeCloseTo(9 * 1.2, 5);
  });

  it('각성: 불타다 쓰러진 닭(누가 붙인 불이든)에서 불덩이(피해 9, 화상 4)가 나온다. 1초에 여섯까지', () => {
    const { world, player } = arm('dokkaebibul', 5, true);
    const w = playerCtx(player);
    const chicks = Array.from({ length: 9 }, (_, i) => post(world, -300 + i * 30, 300, 'a3t.chick', 1));
    const plain = post(world, 300, 300, 'a3t.chick', 1);
    for (const e of chicks) w.applyStatus(e, { id: 'burn', power: 1, duration: 5 });
    const s = spy(world, 'p.wisp');
    w.hit(plain, { damage: 1e6, raw: true });
    for (const e of chicks) w.hit(e, { damage: 1e6, raw: true });
    s.look();
    expect(s.shots).toHaveLength(6);
    for (const x of s.shots) {
      expect(x.damage).toBe(9);
      expect(x.hasStatus).toBe(true);
      expect(x.args[1]).toBe(1);
      expect(chicks.some((e) => Math.hypot(e.x - x.x, e.y - x.y) < 1)).toBe(true);
    }
    // 1초가 지나면 다시 나온다
    runTicks(world, ticks(1.05), IDLE);
    const more = post(world, 0, -300, 'a3t.chick', 1);
    w.applyStatus(more, { id: 'burn', power: 1, duration: 5 });
    w.hit(more, { damage: 1e6, raw: true });
    s.look();
    expect(s.shots).toHaveLength(7);
  });
});

// ── 고드름 ───────────────────────────────────────────────────────────────
describe('고드름', () => {
  it('1단계: 창이 닭 셋을 꿰뚫어 넷째까지 맞힌다(피해 14, 서리 34%). 세 번 맞으면 1.6초 언다', () => {
    const { world, player } = arm('godeureum');
    const line = [150, 200, 250, 300, 350].map((x) => post(world, x, 0));
    oneShot(world, player, 0.5);
    expect(line.map((e) => Math.round(lost(e)))).toEqual([14, 14, 14, 14, 0]);
    expect(line[0]!.statuses.chill?.power).toBeCloseTo(0.34, 5);
    runTicks(world, ticks(2), FIRE, () => (line[0]!.statuses.freeze?.t ?? 0) > 0);
    expect(line[0]!.statuses.freeze!.t).toBeGreaterThan(1.5);
    expect(player.weapon.shots).toBe(3);
  });

  it('2단계: 언 닭을 맞히면 80% 를 더 준다. 얼린 그 창부터 듣는다', () => {
    const { world, player } = arm('godeureum', 2);
    const e = post(world, 200, 0);
    playerCtx(player).applyStatus(e, { id: 'freeze', power: 1, duration: 5 });
    runTicks(world, ticks(1), FIRE, () => lost(e) > 0);
    expect(lost(e)).toBeCloseTo(14 * 1.8, 5);
    // 세 번째 창: 서리가 다 차서 언 그 창이 덤을 받는다
    const t = arm('godeureum', 2);
    const f = post(t.world, 200, 0);
    const hits: number[] = [];
    let last = 0;
    runTicks(t.world, ticks(2), FIRE, () => {
      if (lost(f) > last + 0.5) {
        hits.push(lost(f) - last);
        last = lost(f);
      }
      return hits.length >= 3;
    });
    expect(hits[0]).toBeCloseTo(14, 5);
    expect(hits[1]).toBeCloseTo(14, 5);
    expect(hits[2]).toBeCloseTo(14 * 1.8, 5);
  });

  it('3단계: 창이 끝까지 꿰뚫고(피해 16), 벽에 박히면 그 자리에 서리 장판을 남긴다', () => {
    const { world, player } = arm('godeureum', 3);
    const wall = world.arena.w / 2;
    player.x = wall - 500;
    const line = [100, 150, 200, 250, 300, 350].map((d) => post(world, player.x + d, 0));
    oneShot(world, player, 0.8);
    expect(line.every((e) => Math.abs(lost(e) - 16) < 0.01)).toBe(true);
    const frost = world.zones.filter((z) => !z.dead && z.team === 0 && z.visual === 'frost');
    expect(frost).toHaveLength(1);
    expect(frost[0]!.x).toBeGreaterThan(wall - 20);
    expect(frost[0]!.shape).toEqual({ kind: 'circle', r: 46 });
    // 벽에 닿지 않고 사거리가 다한 창은 서리를 남기지 않는다
    const open = arm('godeureum', 3);
    oneShot(open.world, open.player, 1.2, Math.PI / 2 - 0.0001);
    expect(open.world.zones.filter((z) => !z.dead && z.team === 0 && z.visual === 'frost').length).toBeLessThanOrEqual(1);
  });

  it('4단계: 언 닭을 꿰뚫은 창은 한 번 셋으로 갈라진다(±0.35, 피해 60%). 5단계는 두 줄로 나간다', () => {
    const { world, player } = arm('godeureum', 4);
    const e = post(world, 200, 0);
    playerCtx(player).applyStatus(e, { id: 'freeze', power: 1, duration: 5 });
    const s = spy(world, 'p.icicle');
    oneShot(world, player, 0.05, 0, s.look);
    runTicks(world, ticks(0.3), IDLE, s.look);
    const split = s.shots.filter((x) => x.args[1] === 1);
    expect(split).toHaveLength(2);
    expect(split.map((x) => Math.round(Math.abs(x.angle) * 100) / 100)).toEqual([0.35, 0.35]);
    for (const x of split) {
      expect(x.damage).toBeCloseTo(16 * 0.6, 5);
      expect(x.x).toBeGreaterThan(e.x + e.radius);
    }
    const five = arm('godeureum', 5);
    const s5 = spy(five.world, 'p.icicle');
    oneShot(five.world, five.player, 0.05, 0, s5.look);
    expect(s5.shots).toHaveLength(2);
    expect(s5.shots.map((x) => x.damage)).toEqual([13, 13]);
  });

  it('각성: 800 안의 언 닭 머리 위로 0.35초 전조 뒤 고드름이 떨어진다(둘레 50, 피해 30). 같은 닭은 4초에 한 번', () => {
    const { world, player } = arm('godeureum', 5, true);
    const e = post(world, 300, 0);
    const side = post(world, 300, 40);
    const away = post(world, 0, 400);
    playerCtx(player).applyStatus(e, { id: 'freeze', power: 1, duration: 5 });
    runTicks(world, ticks(0.15), IDLE);
    const drops = world.zones.filter((z) => !z.dead && z.team === 0 && z.visual === 'frost');
    expect(drops).toHaveLength(1);
    expect(drops[0]!.delay).toBeCloseTo(0.35, 5);
    expect(lost(side)).toBe(0);
    runTicks(world, ticks(0.4), IDLE);
    expect(lost(side)).toBeCloseTo(30, 5);
    expect(lost(e)).toBeCloseTo(30, 5);
    expect(lost(away)).toBe(0);
    expect(side.statuses.chill?.power).toBeCloseTo(0.5, 5);
    // 4초 안에는 같은 닭에 다시 떨어지지 않는다
    runTicks(world, ticks(2), IDLE);
    expect(lost(e)).toBeCloseTo(30, 5);
  });
});

// ── 반딧불 호롱 ───────────────────────────────────────────────────────────
describe('반딧불 호롱', () => {
  it('1단계: 닭이 없으면 1초에 넷씩 나와 곁에 열까지 모여 맴돈다(수명 5초)', () => {
    const { world, player } = arm('banditbul');
    runTicks(world, ticks(3.5), FIRE);
    const flies = live(world, 'p.firefly');
    expect(flies).toHaveLength(10);
    for (const p of flies) expect(Math.hypot(p.x - player.x, p.y - player.y)).toBeLessThan(80);
    // 수명이 다하면 꺼진다
    runTicks(world, ticks(5.5), IDLE);
    expect(live(world, 'p.firefly')).toHaveLength(0);
  });

  it('1단계: 둘레 300 안에 닭이 들어오면 모여 있던 불빛이 달려든다(하나에 피해 6). 밖의 닭에게는 가지 않는다', () => {
    const { world, player } = arm('banditbul');
    runTicks(world, ticks(3), FIRE);
    const e = post(world, 220, 0);
    const out = post(world, -420, 0);
    runTicks(world, ticks(1.5), IDLE);
    expect(lost(e)).toBeCloseTo(60, 5);
    expect(lost(out)).toBe(0);
    expect(live(world, 'p.firefly')).toHaveLength(0);
    expect(player.weapon.shots).toBeGreaterThanOrEqual(10);
  });

  it('2단계: 열여섯까지 모이고 8초 동안 머문다(피해 7)', () => {
    const { world } = arm('banditbul', 2);
    const s = spy(world, 'p.firefly');
    runTicks(world, ticks(5), FIRE, s.look);
    expect(live(world, 'p.firefly')).toHaveLength(16);
    expect(s.shots[0]!.life).toBeCloseTo(8, 1);
    expect(s.shots[0]!.damage).toBe(7);
  });

  it('3단계: 900 안에 우는 닭이 있으면 멀어도 그 닭이 먼저다(50% 덤)', () => {
    const { world } = arm('banditbul', 3);
    runTicks(world, ticks(3), FIRE);
    const c = crier(world, 0, 450);
    const hp0 = c.hp;
    runTicks(world, ticks(2), IDLE);
    // 우는 동안 모아 둔 열여섯이 달려간다: 하나에 7 + 3.5
    expect(hp0 - c.hp).toBeGreaterThanOrEqual(10.5 * 10 - 0.01);
  });

  it('4단계: 불빛이 닿으면 번쩍여 둘레 40 도 친다(피해 3). 5단계: 2초 안에 다섯 번 물린 닭은 0.6초 멈춘다', () => {
    const { world } = arm('banditbul', 4);
    runTicks(world, ticks(5), FIRE);
    const a = post(world, 290, 0);
    const b = post(world, 330, 0);
    runTicks(world, ticks(1.5), IDLE);
    const bites = Math.round(lost(a) / (8 + 3));
    expect(bites).toBeGreaterThanOrEqual(10);
    expect(lost(a)).toBeCloseTo(bites * 11, 5);
    expect(lost(b)).toBeCloseTo(bites * 3, 5);

    const five = arm('banditbul', 5);
    runTicks(five.world, ticks(5), FIRE);
    const c = post(five.world, 200, 0);
    let stunned = false;
    runTicks(five.world, ticks(1.5), IDLE, () => {
      if ((c.statuses.stun?.t ?? 0) > 0) stunned = true;
      return false;
    });
    expect(stunned).toBe(true);
  });

  it('각성: 문 불빛이 꺼지지 않고 2.4초 동안 곁으로 돌아와 맴돈다. 같은 닭은 2.4초에 한 번만 문다', () => {
    const { world, player } = arm('banditbul', 5, true);
    runTicks(world, ticks(5), FIRE);
    const flies = live(world, 'p.firefly');
    expect(flies).toHaveLength(16);
    const ids = new Set(flies.map((p) => p.id));
    const e = post(world, 200, 0);
    runTicks(world, ticks(0.5), IDLE);
    expect(lost(e)).toBeGreaterThan(0);
    // 같은 불빛들이 그대로 살아 있다(꺼지지도, 새로 나오지도 않았다)
    const now = live(world, 'p.firefly');
    expect(now.map((p) => p.id).sort()).toEqual([...ids].sort());
    const resting = now.filter((p) => (p.args[3] ?? 0) > 0);
    expect(resting.length).toBeGreaterThanOrEqual(8);
    // 쉬는 동안은 닭을 두고 곁에서 맴돈다
    runTicks(world, ticks(0.6), IDLE);
    for (const p of live(world, 'p.firefly').filter((q) => (q.args[3] ?? 0) > 0)) {
      expect(Math.hypot(p.x - player.x, p.y - player.y)).toBeLessThan(110);
    }
    // 한 번 물 때 10 + 번쩍임 3. 쉬고 나면 다시 물지만, 3초 안에 불빛 하나가 같은 닭을 두 번 넘게 물지 않는다
    const before = lost(e);
    runTicks(world, ticks(3), IDLE);
    const bites = (lost(e) - before) / 13;
    expect(bites).toBeGreaterThanOrEqual(8);
    expect(bites).toBeLessThanOrEqual(16 * 2 + 0.01);
  });
});

// ── 함께 돌려 보기 ───────────────────────────────────────────────────────
describe('A3 잠긴 연장 ㄱ: 다른 콘텐츠와 함께', () => {
  it('반딧불 호롱 각성 + 꿰뚫기 · 다발 스탯: 떼는 열여섯을 넘지 않고, 같은 닭은 2.4초에 한 번만 물린다', () => {
    const { world, player } = arm('banditbul', 5, true);
    player.stats.setMods('a3t', [
      { stat: 'critChance', mult: 0 },
      { stat: 'pierce', add: 2 },
      { stat: 'multishot', add: 2 },
    ]);
    runTicks(world, ticks(3), FIRE);
    const pack = Array.from({ length: 12 }, (_, i) => post(world, 150 + (i % 4) * 30, -45 + Math.floor(i / 4) * 30, 'a3t.post', 1000));
    let max = 0;
    runTicks(world, ticks(7), FIRE, () => {
      max = Math.max(max, live(world, 'p.firefly').length);
      return false;
    });
    expect(max).toBe(16);
    // 한 번 물면 10, 번쩍임은 둘레 40 의 닭에게 3씩. 불빛 하나가 7초 동안 한 닭을 세 번 넘게 물지 않는다
    const direct = pack.reduce((n, e) => n + lost(e), 0);
    expect(direct).toBeGreaterThan(0);
    expect(direct).toBeLessThan(16 * 12 * 3 * 10);
  });

  it('도깨비불 등 각성 + 쥐불놀이: 재주의 불로 쓰러진 닭에서도 불덩이가 나온다(연장은 쏘지 않는다)', () => {
    const { world, player } = arm('dokkaebibul', 5, true);
    expect(giveSkill(player, 'jwibulnori')).toBe(true);
    const ring = Array.from({ length: 10 }, (_, i) => post(world, Math.cos(i * 0.628) * 62, Math.sin(i * 0.628) * 62, 'a3t.chick', 1.5));
    const s = spy(world, 'p.wisp');
    runTicks(world, ticks(6), IDLE, s.look);
    expect(player.weapon.shots).toBe(0);
    expect(ring.filter((e) => e.dead).length).toBeGreaterThanOrEqual(3);
    expect(s.shots.length).toBeGreaterThanOrEqual(1);
    for (const x of s.shots) {
      expect(x.damage).toBe(9);
      expect(x.args[1]).toBe(1);
    }
  });

  it('화승총 각성 + 달군 인두: 첫 발이 붙인 불을 둘째 발이 터뜨리고, 패가 불타는 닭을 한 번 더 문다', () => {
    const fight = (card: boolean): { hit: number; side: number; pops: number } => {
      const { world, player } = arm('hwaseung', 5, true);
      if (card) expect(giveCard(player, 'dalgunindu')).toBe(true);
      const e = post(world, 300, 0);
      const side = post(world, 300, 60);
      const pops = countFx(world, 'explode');
      runTicks(world, ticks(0.25 + 1 / 0.55 + 0.2), FIRE);
      expect(player.weapon.shots).toBe(2);
      return { hit: lost(e), side: lost(side), pops: countFx(world, 'explode') - pops };
    };
    const alone = fight(false);
    const both = fight(true);
    // 두 발 모두 5단계 터짐, 둘째 발은 화상 터뜨림까지
    expect(alone.pops).toBe(3);
    // 화상 터뜨림이 곁의 닭에 닿았다: 5단계 터짐 둘(40)보다 크다
    expect(alone.side).toBeGreaterThan(40 + 5);
    expect(both.hit).toBeGreaterThan(alone.hit);
  });

  it('부채 각성 + 새우 등: 밀려난 닭이 쓸고 간 닭에 패의 부딪침이 더해진다', () => {
    const fight = (awakened: boolean, card: boolean): number => {
      const { world, player } = arm('buchae', 3, awakened);
      if (card) expect(giveCard(player, 'saeudeung')).toBe(true);
      const pack = Array.from({ length: 9 }, (_, i) => post(world, 170 + (i % 3) * 34, -34 + Math.floor(i / 3) * 34, 'a3t.chick', 100));
      oneShot(world, player, 1.2);
      return pack.reduce((n, e) => n + lost(e), 0);
    };
    const plain = fight(false, false);
    const swept = fight(true, false);
    const both = fight(true, true);
    expect(swept).toBeGreaterThan(plain + 8);
    expect(both).toBeGreaterThan(swept);
  });

  it('엽전 꾸러미 각성 + 판돈: 엽전에 쓰러진 대장닭이 엽전을 주고, 그 자리에서 엽전이 흩어진다', () => {
    const { world, player } = arm('yeopjeon', 5, true);
    expect(giveCard(player, 'pandon')).toBe(true);
    const flock = spawnTestFlock(world, [{ enemy: 'a3t.chick', count: 4 }], 0, -400);
    for (const e of flock) holdStill(e);
    const lead = flock.find((e) => e.leader)!;
    place(lead, 200, 0);
    flock.filter((e) => e !== lead).forEach((e, i) => place(e, 260 + i * 40, 120));
    world.grid.rebuild(world.enemies);
    const coins0 = player.coins;
    const s = spy(world, 'p.coin');
    runTicks(world, ticks(4), FIRE, () => {
      s.look();
      return lead.dead;
    });
    runTicks(world, 1, IDLE, s.look);
    expect(lead.dead).toBe(true);
    expect(player.coins).toBeGreaterThan(coins0);
    const scattered = s.shots.filter((c) => Math.hypot(c.x - lead.x, c.y - lead.y) < lead.radius + 12 && c.args[1] === lead.id && c.args[0] === 2);
    expect(scattered.length).toBeGreaterThanOrEqual(3);
  });

  it('도깨비불 등: 불덩이는 단단한 담을 지나 뒤의 닭을 친다(같은 자리의 고드름 창은 담에 막힌다)', () => {
    const behind = (weaponId: string): number => {
      const { world, player } = arm(weaponId, 1, false, { props: true });
      world.props.length = 0;
      const wall: SimProp = {
        id: world.newId(),
        defId: 'guide-jangjakdeomi',
        x: 130,
        y: 0,
        r: 0,
        w: 24,
        h: 240,
        solid: true,
        hp: Infinity,
        shake: 0,
        dead: false,
        def: Props.get('guide-jangjakdeomi'),
        rect: true,
        destructible: false,
      };
      world.props.push(wall);
      world.propGrid.build(world.arena, world.props);
      const e = post(world, 260, 0);
      oneShot(world, player, 1.6);
      return lost(e);
    };
    expect(behind('godeureum')).toBe(0);
    expect(behind('dokkaebibul')).toBeGreaterThanOrEqual(16);
  });
});
