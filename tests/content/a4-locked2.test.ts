/**
 * 묶음 A4 잠긴 연장 ㄴ 8 + 탄 6 (docs/plan/arsenal.md §5 · §6).
 * 연장마다 엔진 위에서 쏘아 보고, 단계와 각성이 설계서가 적은 일을 실제로 하는지 본다(시험용 밤손님 · 무대는 _guide).
 * 끝의 두 묶음은 콘텐츠 전부(@/content)를 싣고 진짜 닭 떼와 싸우거나, 열쇠 패 · 다른 밤손님의 연장과 함께 돌려 본다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { allProblems, checkContent } from '@/content/_lib/gate';
import type { InputFrame } from '@/input/types';
import type { ChickenLook } from '@/render/look';
import { P } from '@/render/palette';
import { spawnBoss } from '@/sim/boss';
import { defineEnemy, Projectiles, Weapons } from '@/sim/registry';
import {
  awakenWeapon,
  countFx,
  giveCard,
  holdStill,
  input,
  makeTestWorld,
  playerCtx,
  runTicks,
  spawnTestEnemy,
  spawnTestFlock,
  swapWeapon,
  upgradeWeapon,
} from '@/sim/testkit';
import type { TestLog, TestWorldOpts } from '@/sim/testkit';
import type { Enemy, FxEvent, Player, Projectile } from '@/sim/types';
import { DT } from '@/sim/types';
import type { SimZone } from '@/sim/internal';
import type { World } from '@/sim/world';
import { botInputs } from '../../tools/bot/bot';
import { gateEnv } from './_gate';

const WEAPONS = ['horibyeong', 'busitdol', 'tteokme', 'nat', 'geomungo', 'dadeumi', 'malttuk', 'kkwaenggwari'] as const;
const SHOTS = ['p.gourd', 'p.spark', 'p.tteok', 'p.sickle', 'p.club', 'p.stake'] as const;

import.meta.glob('./_guide/**/*.ts', { eager: true });
import.meta.glob(
  [
    '/src/content/weapons/horibyeong.ts',
    '/src/content/weapons/busitdol.ts',
    '/src/content/weapons/tteokme.ts',
    '/src/content/weapons/nat.ts',
    '/src/content/weapons/geomungo.ts',
    '/src/content/weapons/dadeumi.ts',
    '/src/content/weapons/malttuk.ts',
    '/src/content/weapons/kkwaenggwari.ts',
    '/src/content/projectiles/p-gourd.ts',
    '/src/content/projectiles/p-spark.ts',
    '/src/content/projectiles/p-tteok.ts',
    '/src/content/projectiles/p-sickle.ts',
    '/src/content/projectiles/p-club.ts',
    '/src/content/projectiles/p-stake.ts',
    '/src/content/cards/byeongjugo.ts',
    '/src/content/cards/deulbul.ts',
    '/src/content/cards/oktokki.ts',
    '/src/content/cards/jeoseungmyeongbu.ts',
    '/src/content/cards/byeorangnom.ts',
    '/src/content/cards/jwidosaedo.ts',
    '/src/content/cards/yeonjul.ts',
    '/src/content/cards/nalbyeorak.ts',
    '/src/content/achievements/ach-win-dukkeobi.ts',
    '/src/content/achievements/ach-bujeok.ts',
    '/src/content/achievements/ach-seumugogae.ts',
    '/src/content/achievements/ach-natjil.ts',
    '/src/content/achievements/ach-teolkkeut.ts',
    '/src/content/achievements/ach-sedaejjae.ts',
    '/src/content/achievements/ach-win-dokkaebi.ts',
    '/src/content/achievements/ach-nuntteugi.ts',
  ],
  { eager: true },
);
const SOURCES = import.meta.glob(
  [
    '/src/content/weapons/horibyeong.ts',
    '/src/content/weapons/busitdol.ts',
    '/src/content/weapons/tteokme.ts',
    '/src/content/weapons/nat.ts',
    '/src/content/weapons/geomungo.ts',
    '/src/content/weapons/dadeumi.ts',
    '/src/content/weapons/malttuk.ts',
    '/src/content/weapons/kkwaenggwari.ts',
    '/src/content/projectiles/p-gourd.ts',
    '/src/content/projectiles/p-spark.ts',
    '/src/content/projectiles/p-tteok.ts',
    '/src/content/projectiles/p-sickle.ts',
    '/src/content/projectiles/p-club.ts',
    '/src/content/projectiles/p-stake.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

// ── 시험용 닭 ─────────────────────────────────────────────────────────────
const T = (ko: string): { ko: string } => ({ ko });
const LOOK: ChickenLook = { body: 'hen', size: 28, palette: { body: '#c8b79a' } };
const BASE = { blurb: T('시험용 닭이다.'), look: LOOK, xp: 1, speed: 0, touch: 0, move: { kind: 'static' as const } };
/** 무거워서 거의 밀리지 않는 과녁(무게 20: 말뚝이 끌지 못하는 큰 닭) */
defineEnemy({ ...BASE, id: 'a4t.post', name: T('말뚝닭'), tier: 'grunt', hp: 100, radius: 15, mass: 20 });
/** 보통 무게라 끌리고 밀리는 과녁 */
defineEnemy({ ...BASE, id: 'a4t.sack', name: T('짚닭'), tier: 'grunt', hp: 100, radius: 15, mass: 1 });
/** 가볍고 약한 병아리 */
defineEnemy({ ...BASE, id: 'a4t.chick', name: T('병아리'), tier: 'fodder', hp: 10, radius: 10, mass: 0.3 });
/** 곧바로 울기 시작해서 30초 동안 운다 */
defineEnemy({
  ...BASE,
  id: 'a4t.crier',
  name: T('우는 닭'),
  tier: 'grunt',
  hp: 100,
  radius: 15,
  mass: 20,
  attacks: [{ kind: 'crow', cooldown: 60, warmup: 0.05, windup: 0.4, charge: 30, radius: 200, damage: 20 }],
});

// ── 도구 ─────────────────────────────────────────────────────────────────
const ticks = (s: number): number => Math.round(s / DT);
const FIRE = { fire: true, aim: 0, aimDist: 300 };
const IDLE = { fire: false, aim: 0, aimDist: 300 };

/** 시험 밤손님(고슴도치)이 그 연장을 그 단계로 든다. 치명타는 끄고 맞지 않게 한다 */
function arm(weaponId: string, level = 1, awakened = false, over: TestWorldOpts = {}): { world: World; player: Player } {
  const t = makeTestWorld({ charId: 'guide-gosumdochi', weaponId, ...over, spec: { biomeId: 'guide-jangteo', ...over.spec } });
  t.player.stats.setMods('test', [{ stat: 'critChance', mult: 0 }]);
  t.player.iframes = 1e9;
  t.player.weapon.level = level;
  t.player.weapon.awakened = awakened;
  return t;
}

/** 과녁 하나. 체력을 넉넉히(hpMul) 줘서 여러 번 맞혀도 쓰러지지 않는다 */
function post(world: World, x: number, y: number, id = 'a4t.post', hpMul = 10): Enemy {
  const e = spawnTestEnemy(world, id, x, y, { hpMul });
  holdStill(e);
  return e;
}

/** 울기 시작할 때까지 기다린 우는 닭 */
function crier(world: World, x: number, y: number): Enemy {
  const e = spawnTestEnemy(world, 'a4t.crier', x, y, { hpMul: 10 });
  runTicks(world, ticks(3), IDLE, () => e.crow > 0);
  expect(e.crow).toBeGreaterThan(0);
  return e;
}

const lost = (e: Enemy): number => e.maxHp - e.hp;
const dist = (e: { x: number; y: number }, x: number, y: number): number => Math.hypot(e.x - x, e.y - y);

function place(e: Enemy, x: number, y: number): void {
  const m = e as { x: number; y: number };
  m.x = x;
  m.y = y;
}

const live = (world: World, projId: string): Projectile[] => world.projectiles.filter((p) => !p.dead && p.team === 0 && p.defId === projId);
const zones = (world: World, visual: string): SimZone[] =>
  (world.zones as SimZone[]).filter((z) => !z.dead && z.team === 0 && z.visual === visual);

/** 한 발만 쏘고 손을 뗀 채 s 초를 더 돌린다 */
function oneShot(world: World, player: Player, s: number, inp: Partial<typeof FIRE> = {}, watch?: () => boolean): void {
  const n = player.weapon.shots;
  runTicks(world, ticks(2), { ...FIRE, ...inp }, () => {
    watch?.();
    return player.weapon.shots > n;
  });
  runTicks(world, ticks(s), { ...IDLE, ...inp }, watch);
}

/** 새로 나오는 그 탄을 지켜본다. look 을 틱마다 부른다(runTicks 의 until 자리에 넣는다) */
function spy(world: World, projId: string): { shots: Projectile[]; seen: Map<number, { x: number; y: number; t: number }[]>; look: () => boolean } {
  const known = new Set<number>(world.projectiles.filter((p) => p.defId === projId).map((p) => p.id));
  const shots: Projectile[] = [];
  const seen = new Map<number, { x: number; y: number; t: number }[]>();
  const look = (): boolean => {
    for (const p of world.projectiles) {
      if (p.dead || p.defId !== projId) continue;
      if (!known.has(p.id)) {
        known.add(p.id);
        shots.push({ ...p, args: p.args.slice() });
        seen.set(p.id, []);
      }
      seen.get(p.id)?.push({ x: p.x, y: p.y, t: world.time });
    }
    return false;
  };
  return { shots, seen, look };
}

// ── 문지기 ───────────────────────────────────────────────────────────────
describe('A4 잠긴 연장 ㄴ: 정의와 문지기', () => {
  it('여덟 연장과 여섯 탄이 설계서대로 서고 문지기를 지난다', () => {
    const weapons = WEAPONS.map((id) => Weapons.get(id));
    const projectiles = SHOTS.map((id) => Projectiles.get(id));
    expect(weapons.map((d) => [d.id, d.element, d.rate, d.awaken?.requires, d.unlock])).toEqual([
      ['horibyeong', 'wind', 0.5, 'byeongjugo', 'ach.win.dukkeobi'],
      ['busitdol', 'fire', 10, 'deulbul', 'ach.bujeok'],
      ['tteokme', 'moon', 0.75, 'oktokki', 'ach.seumugogae'],
      ['nat', 'wind', 0.8, 'jeoseungmyeongbu', 'ach.natjil'],
      ['geomungo', 'shock', 1, 'byeorangnom', 'ach.teolkkeut'],
      ['dadeumi', 'phys', 2.4, 'jwidosaedo', 'ach.sedaejjae'],
      ['malttuk', 'phys', 0.8, 'yeonjul', 'ach.win.dokkaebi'],
      ['kkwaenggwari', 'shock', 1.6, 'nalbyeorak', 'ach.nuntteugi'],
    ]);
    for (const d of weapons) {
      expect(d.held, d.id).toBe(d.id);
      expect(d.icon.motif, d.id).toBe(d.id);
      expect(d.mode ?? 'auto', d.id).toBe('auto');
    }
    expect(Object.keys(SOURCES).length).toBe(14);
    const report = checkContent({ weapons, projectiles }, gateEnv({ sources: SOURCES }));
    const problems = allProblems(report);
    expect(problems, problems.join('\n')).toEqual([]);
  });

  it('탄은 전부 찬 색이다(밤손님의 것)', () => {
    const cool = new Set<string>([P.jade, P.celadon, P.wisp, P.ice, P.moon, P.venom, P.shade, P.white]);
    for (const id of SHOTS) {
      const look = Projectiles.get(id).look;
      expect(cool.has(look.color ?? ''), `${id} color`).toBe(true);
      if (look.core !== undefined) expect(cool.has(look.core), `${id} core`).toBe(true);
    }
  });
});

// ── 호리병 ───────────────────────────────────────────────────────────────
describe('호리병', () => {
  it('1단계: 겨눈 자리에 0.5초 뒤 떨어져 둘레 130 의 회오리를 2.6초 연다. 가벼운 닭은 한가운데로 끌려오고 0.4초마다 6 을 맞는다', () => {
    const { world, player } = arm('horibyeong');
    const sack = post(world, 300, 90, 'a4t.sack');
    const heavy = post(world, 300, -100);
    const s = spy(world, 'p.gourd');
    oneShot(world, player, 0.3, {}, s.look);
    expect(s.shots).toHaveLength(1);
    expect(s.shots[0]!.tx).toBeCloseTo(300, 0);
    expect(lost(sack)).toBe(0);
    let vortex: SimZone | undefined;
    runTicks(world, ticks(0.5), IDLE, () => {
      vortex = zones(world, 'wind')[0];
      return vortex !== undefined;
    });
    expect(vortex).toBeDefined();
    expect(vortex!.x).toBeCloseTo(300, 0);
    expect(vortex!.shape).toEqual({ kind: 'circle', r: 130 });
    expect(vortex!.duration).toBeCloseTo(2.6, 5);
    runTicks(world, ticks(1.5), IDLE);
    // 가벼운 닭은 한가운데로, 무거운 닭은 거의 그대로
    expect(dist(sack, 300, 0)).toBeLessThan(30);
    expect(dist(heavy, 300, 0)).toBeGreaterThan(85);
    runTicks(world, ticks(1.5), IDLE);
    expect(zones(world, 'wind')).toHaveLength(0);
    // 0, 0.4, … 2.4 초의 일곱 틱
    expect(lost(heavy)).toBeCloseTo(42, 0);
    expect(lost(sack)).toBeCloseTo(42, 0);
  });

  it('다발 하나에 병 하나를 겨눈 자리 둘레에 더 던진다', () => {
    const { world, player } = arm('horibyeong');
    player.stats.setMods('ms', [{ stat: 'multishot', add: 1 }]);
    const s = spy(world, 'p.gourd');
    oneShot(world, player, 0.1, {}, s.look);
    expect(s.shots).toHaveLength(2);
    expect(Math.hypot(s.shots[1]!.tx - 300, s.shots[1]!.ty)).toBeLessThanOrEqual(60);
  });

  it('2단계: 회오리가 끝날 때 안의 닭을 바깥으로 내뱉는다(피해 18, 밀어냄)', () => {
    const run = (level: number): { e: Enemy; world: World } => {
      const { world, player } = arm('horibyeong', level);
      const e = post(world, 300, 100);
      oneShot(world, player, 3.4);
      return { e, world };
    };
    expect(lost(run(1).e)).toBeCloseTo(42, 0);
    const { e, world } = run(2);
    expect(lost(e)).toBeCloseTo(42 + 18, 0);
    expect(countFx(world, 'leaf')).toBeGreaterThanOrEqual(2);
    // 가벼운 닭은 한가운데에서 멀리 내뱉어진다
    const t = arm('horibyeong', 2);
    const sack = post(t.world, 300, 60, 'a4t.sack');
    oneShot(t.world, t.player, 2.9);
    const before = dist(sack, 300, 0);
    runTicks(t.world, ticks(0.6), IDLE);
    // 밀어내기 380: 무게 1 의 닭은 50 쯤 날아간다
    expect(dist(sack, 300, 0)).toBeGreaterThan(before + 40);
  });

  it('3단계: 회오리 안의 닭끼리 부딪쳐 다친다(모인 수 − 1, 여섯까지). 틱 피해는 7', () => {
    const run = (level: number): number[] => {
      const { world, player } = arm('horibyeong', level);
      const posts = [post(world, 260, 0), post(world, 340, 0), post(world, 300, 60)];
      oneShot(world, player, 2.9);
      return posts.map(lost);
    };
    const l2 = run(2);
    const l3 = run(3);
    for (let i = 0; i < 3; i++) {
      // 틱 피해 +1 이 일곱 번, 부딪침 2 가 2.6초 동안 여섯 번 남짓
      expect(l3[i]! - l2[i]!).toBeGreaterThanOrEqual(7 + 2 * 5);
      expect(l3[i]! - l2[i]!).toBeLessThanOrEqual(7 + 2 * 7);
    }
  });

  it('4단계: 내뱉은 자리에 작은 회오리(80, 1.2초)가 남고, 그것도 끝날 때 8 로 내뱉는다', () => {
    const run = (level: number): number => {
      const { world, player } = arm('horibyeong', level);
      const e = post(world, 300, 60);
      oneShot(world, player, 3.2);
      const small = zones(world, 'wind');
      expect(small).toHaveLength(level >= 4 ? 1 : 0);
      if (level >= 4) {
        expect(small[0]!.shape).toEqual({ kind: 'circle', r: 80 });
        expect(small[0]!.duration).toBeCloseTo(1.2, 5);
      }
      runTicks(world, ticks(1.4), IDLE);
      expect(zones(world, 'wind')).toHaveLength(0);
      return lost(e);
    };
    // 작은 회오리의 틱 4 × 3 과 내뱉기 8
    expect(run(4) - run(3)).toBeCloseTo(4 * 3 + 8, 0);
  });

  it('5단계: 한가운데(36 안)까지 끌려온 닭은 피해 10 과 기절 0.8초(같은 닭은 2.5초에 한 번)', () => {
    const { world, player } = arm('horibyeong', 5);
    const sack = post(world, 300, 70, 'a4t.sack');
    const far = post(world, 300, -110);
    let stuns = 0;
    let was = false;
    let top = 0;
    oneShot(world, player, 3, {}, () => {
      const t = sack.statuses.stun?.t ?? 0;
      if (t > 0 && !was) stuns++;
      was = t > 0;
      top = Math.max(top, t);
      return false;
    });
    // 회오리 하나(2.6초) 동안 같은 닭은 한 번
    expect(stuns).toBe(1);
    expect(top).toBeCloseTo(0.8, 1);
    expect(far.statuses.stun?.t ?? 0).toBe(0);
    // 무거운 닭(가운데로 끌려오지 않는다)과 비교하면 한가운데 덤 10 이 더 있다
    expect(lost(sack) - lost(far)).toBeGreaterThanOrEqual(10);
  });

  it('각성: 회오리가 커지고(170), 끝날 때 다 죽어 가는 닭을 삼켜 회복한다. 내뱉는 피해는 삼킨 닭 하나에 +20%', () => {
    const { world, player } = arm('horibyeong', 5, true);
    player.hp = 50;
    const weak = post(world, 300, 140);
    (weak as { hp: number }).hp = weak.maxHp * 0.1;
    const full = post(world, 300, -140);
    let vortex: SimZone | undefined;
    oneShot(world, player, 0.6, {}, () => {
      vortex ??= zones(world, 'wind')[0];
      return false;
    });
    expect(vortex!.shape).toEqual({ kind: 'circle', r: 170 });
    expect(vortex!.pull).toBeCloseTo(195, 5);
    const hp0 = player.hp;
    const before = lost(full);
    runTicks(world, ticks(2.5), IDLE);
    expect(weak.dead).toBe(true);
    expect(player.hp).toBeGreaterThan(hp0);
    // 틱 7 이 여섯 번 남짓에 내뱉기 18 × 1.2
    expect(lost(full) - before).toBeGreaterThan(18 * 1.2 + 7 * 5);
    expect(lost(full) - before).toBeLessThan(18 * 1.2 + 7 * 7 + 1);
  });
});

// ── 부싯돌 ───────────────────────────────────────────────────────────────
describe('부싯돌', () => {
  it('1단계: 1초에 열 번 불꽃을 뿜는다. 160 안의 닭은 모두 맞고 불탄다. 불꽃은 닭을 지나간다', () => {
    const { world, player } = arm('busitdol');
    const a = post(world, 80, 0);
    const b = post(world, 130, 20);
    const far = post(world, 260, 0);
    let alive = 0;
    let grew = 0;
    runTicks(world, ticks(1.25), FIRE, () => {
      const sparks = live(world, 'p.spark');
      alive = Math.max(alive, sparks.length);
      for (const p of sparks) grew = Math.max(grew, p.radius);
      return false;
    });
    expect(player.weapon.shots).toBe(10);
    expect(alive).toBeLessThanOrEqual(6);
    // 날며 6 → 18 로 커진다
    expect(grew).toBeGreaterThan(14);
    expect(grew).toBeLessThanOrEqual(18.01);
    expect(lost(a)).toBeGreaterThan(10);
    expect(lost(b)).toBeGreaterThan(4);
    expect(a.statuses.burn?.t ?? 0).toBeGreaterThan(1.5);
    expect(lost(far)).toBe(0);
  });

  it('2단계: 쉬지 않고 1.5초 뿜으면 불줄기가 240 까지 나간다', () => {
    const run = (level: number): number => {
      const { world } = arm('busitdol', level);
      const e = post(world, 230, 0);
      runTicks(world, ticks(2.5), FIRE);
      return lost(e);
    };
    expect(run(1)).toBe(0);
    expect(run(2)).toBeGreaterThan(5);
  });

  it('3단계: 0.5초마다 불줄기 끝에 불씨(둘레 40, 2초)가 남아 탄다', () => {
    const { world } = arm('busitdol', 3);
    let embers = 0;
    runTicks(world, ticks(1.8), FIRE, () => {
      embers = Math.max(embers, zones(world, 'fire').length);
      return false;
    });
    expect(embers).toBeGreaterThanOrEqual(2);
    const z = zones(world, 'fire')[0]!;
    expect(z.shape).toEqual({ kind: 'circle', r: 40 });
    // 불줄기 끝의 0.9. 2단계가 들어 있어 뿜는 동안 끝이 160 에서 240 으로 자란다
    expect(z.x).toBeGreaterThan(140);
    expect(z.x).toBeLessThanOrEqual(216.01);
  });

  it('4단계: 이미 불타는 닭은 불꽃마다 절반을 더 맞는다. 첫 불꽃은 붙이기만 한다', () => {
    const { world } = arm('busitdol', 4);
    const e = post(world, 70, 0);
    runTicks(world, ticks(1), FIRE, () => lost(e) > 0);
    expect(lost(e)).toBeCloseTo(2, 5);
    expect(e.statuses.burn?.t ?? 0).toBeGreaterThan(1.9);
    const run = (level: number): number => {
      const t = arm('busitdol', level);
      const p = post(t.world, 70, 0);
      runTicks(t.world, ticks(1.25), FIRE);
      return lost(p);
    };
    const l3 = run(3);
    const l4 = run(4);
    // 열 번 남짓 맞은 가운데 첫 번을 뺀 나머지가 1 씩 더
    expect(l4 - l3).toBeGreaterThanOrEqual(7);
    expect(l4 - l3).toBeLessThanOrEqual(10);
  });

  it('5단계: 뿜는 동안 열이 쌓이고(눈금), 손을 떼면 앞쪽 부채꼴 220 의 닭이 40 × 열 을 맞는다', () => {
    const { world, player } = arm('busitdol', 5);
    // 불꽃이 닿지 않는 비스듬한 자리(0.5 rad), 터지는 부채꼴(±0.6) 안
    const e = post(world, Math.cos(0.5) * 200, Math.sin(0.5) * 200);
    runTicks(world, ticks(2.7), FIRE);
    expect(lost(e)).toBe(0);
    const gauge = Object.entries(player.gauges).find(([k]) => k.includes('heat'));
    expect(gauge?.[1].value).toBeCloseTo(1, 5);
    runTicks(world, 2, IDLE);
    expect(lost(e)).toBeCloseTo(40, 0);
    expect(e.statuses.burn?.power).toBeCloseTo(6, 5);
    expect(countFx(world, 'explode')).toBe(1);
    expect(Object.keys(player.gauges).some((k) => k.includes('heat'))).toBe(false);
    // 짧게 눌렀다 떼면(열 0.3 아래) 터지지 않는다
    runTicks(world, ticks(0.5), FIRE);
    runTicks(world, 2, IDLE);
    expect(countFx(world, 'explode')).toBe(1);
  });

  it('각성: 불탄 채 쓰러진 닭 자리에 불기둥(둘레 50, 1.5초)이 솟는다. 한꺼번에 여덟까지', () => {
    const { world, player } = arm('busitdol', 5, true);
    const ctx = playerCtx(player);
    const chicks: Enemy[] = [];
    for (let i = 0; i < 12; i++) chicks.push(post(world, -300 + (i % 4) * 120, -200 + Math.floor(i / 4) * 160, 'a4t.chick', 1));
    const cold = post(world, 300, 300, 'a4t.chick', 1);
    ctx.hit(cold, { damage: 100 });
    expect(zones(world, 'fire')).toHaveLength(0);
    for (const c of chicks) {
      ctx.applyStatus(c, { id: 'burn', power: 1, duration: 5 });
      ctx.hit(c, { damage: 100 });
    }
    runTicks(world, 1, IDLE);
    const pillars = zones(world, 'fire');
    expect(pillars).toHaveLength(8);
    expect(pillars[0]!.shape).toEqual({ kind: 'circle', r: 50 });
    expect(pillars[0]!.x).toBeCloseTo(chicks[0]!.x, 0);
  });
});

// ── 떡메 ─────────────────────────────────────────────────────────────────
describe('떡메', () => {
  it('1단계: 겨눈 자리에 0.6초 뒤 떨어져 둘레 80 의 닭에 30 을 준다. 떨어질 자리를 고리로 먼저 보인다', () => {
    const { world, player } = arm('tteokme');
    const mid = post(world, 300, 0);
    const side = post(world, 300, 70);
    const out = post(world, 300, 130);
    let landed = 0;
    oneShot(world, player, 0, {}, () => false);
    const rings = countFx(world, 'ring');
    expect(rings).toBe(1);
    const t0 = world.time;
    runTicks(world, ticks(1), IDLE, () => {
      if (lost(mid) > 0 && landed === 0) landed = world.time - t0;
      return false;
    });
    expect(landed).toBeGreaterThan(0.5);
    expect(landed).toBeLessThan(0.7);
    expect(lost(mid)).toBeCloseTo(30, 5);
    expect(lost(side)).toBeCloseTo(30, 5);
    expect(lost(out)).toBe(0);
  });

  it('2단계: 한가운데(30 안)를 맞은 닭은 ×1.3 과 기절 0.7초', () => {
    const { world, player } = arm('tteokme', 2);
    const mid = post(world, 300, 0);
    const side = post(world, 300, 60);
    oneShot(world, player, 0.7);
    expect(lost(mid)).toBeCloseTo(39, 5);
    expect(mid.statuses.stun?.t ?? 0).toBeGreaterThan(0.5);
    expect(lost(side)).toBeCloseTo(30, 5);
    expect(side.statuses.stun?.t ?? 0).toBe(0);
  });

  it('3단계: 떡이 눌어붙어(피해 없이) 2.5초 동안 닭 발을 잡는다(둔화 0.6)', () => {
    const { world, player } = arm('tteokme', 3);
    const sack = post(world, 300, 60, 'a4t.sack');
    oneShot(world, player, 0.75);
    const web = zones(world, 'web');
    expect(web).toHaveLength(1);
    expect(web[0]!.damage).toBe(0);
    expect(web[0]!.slow).toBeCloseTo(0.6, 5);
    const hit = lost(sack);
    runTicks(world, ticks(0.4), IDLE);
    expect(sack.statuses.slow?.power).toBeCloseTo(0.6, 5);
    expect(lost(sack)).toBe(hit);
  });

  it('4단계: 떨어진 떡이 한 번 튀어 0.6초 뒤 같은 자리를 다시 찧는다(반지름 60, 피해 40%)', () => {
    const { world, player } = arm('tteokme', 4);
    const mid = post(world, 300, 0);
    const rim = post(world, 300, 78);
    oneShot(world, player, 0.7);
    expect(lost(mid)).toBeCloseTo(39, 5);
    expect(live(world, 'p.tteok')).toHaveLength(1);
    runTicks(world, ticks(0.6), IDLE);
    // 튄 떡도 한가운데 덤은 받는다. 기절한 닭이 풀리기 앞에 한 번 더 맞는다
    expect(lost(mid)).toBeCloseTo(39 + 12 * 1.3, 5);
    expect(lost(rim)).toBeCloseTo(30, 5);
    // 튄 떡은 또 튀지 않는다
    expect(live(world, 'p.tteok')).toHaveLength(0);
    expect(zones(world, 'web')).toHaveLength(1);
  });

  it('5단계: 잇달아 맞히면 떡이 커진다(다섯 번에 피해 +30% · 반지름 +15%). 빗나가면 처음부터', () => {
    const { world, player } = arm('tteokme', 5);
    post(world, 300, 0);
    runTicks(world, ticks(7.2), FIRE);
    const mem = playerCtx(player).mem as { combo?: number };
    expect(mem.combo).toBe(5);
    const rings = world.fx.filter((f) => f.kind === 'ring' && Math.abs(f.x - 300) < 1);
    // 던질 때의 그림자 고리가 잇단 수만큼 커진다
    expect(Math.max(...rings.map((f) => f.s ?? 0))).toBeCloseTo(80 * 1.15, 3);
    runTicks(world, ticks(2.4), { ...FIRE, aim: Math.PI });
    expect(mem.combo).toBe(0);
  });

  it('각성: 찧기 앞에 둘레에 기절한 닭이 있으면 찧은 뒤 둘레 200 에 달빛(40)이 퍼진다', () => {
    const run = (stunned: boolean): Enemy => {
      const { world, player } = arm('tteokme', 1, true);
      const mid = post(world, 300, 0);
      const far = post(world, 300, 150);
      if (stunned) playerCtx(player).applyStatus(mid, { id: 'stun', power: 1, duration: 3 });
      oneShot(world, player, 0.7);
      expect(lost(mid)).toBeCloseTo(stunned ? 70 : 30, 5);
      return far;
    };
    expect(lost(run(false))).toBe(0);
    expect(lost(run(true))).toBeCloseTo(40, 5);
  });
});

// ── 낫 ───────────────────────────────────────────────────────────────────
describe('낫', () => {
  it('1단계: 330쯤 나갔다 돌아온다. 오가며 닭을 지나가고, 끝에 걸친 닭은 세 번 베인다(11씩)', () => {
    const { world, player } = arm('nat');
    const near = post(world, 150, 0);
    const end = post(world, 310, 0);
    const s = spy(world, 'p.sickle');
    let reach = 0;
    oneShot(world, player, 1.6, {}, () => {
      s.look();
      for (const p of live(world, 'p.sickle')) reach = Math.max(reach, dist(p, player.x, player.y));
      return false;
    });
    expect(s.shots).toHaveLength(1);
    expect(reach).toBeGreaterThan(330);
    expect(reach).toBeLessThan(370);
    expect(live(world, 'p.sickle')).toHaveLength(0);
    expect(lost(near)).toBeCloseTo(22, 5);
    expect(lost(end)).toBeCloseTo(33, 5);
  });

  it('2단계: 돌아오는 낫은 60% 를 더 벤다', () => {
    const { world, player } = arm('nat', 2);
    const near = post(world, 150, 0);
    oneShot(world, player, 1.6);
    expect(lost(near)).toBeCloseTo(11 + 11 * 1.6, 5);
  });

  it('3단계: 낫이 끝에서 0.25초 머물며 돈다. 머무는 동안 한 번 더 벤다', () => {
    const still = (level: number): { held: number; end: number } => {
      const { world, player } = arm('nat', level);
      const end = post(world, 340, 0);
      const s = spy(world, 'p.sickle');
      oneShot(world, player, 1.8, {}, s.look);
      const track = s.seen.get(s.shots[0]!.id)!;
      let held = 0;
      for (let i = 1; i < track.length; i++) if (Math.hypot(track[i]!.x - track[i - 1]!.x, track[i]!.y - track[i - 1]!.y) < 0.01) held++;
      return { held, end: lost(end) };
    };
    const l2 = still(2);
    const l3 = still(3);
    expect(l2.end).toBeGreaterThan(0);
    expect(l2.held).toBe(0);
    expect(l3.held * DT).toBeGreaterThan(0.2);
    expect(l3.held * DT).toBeLessThan(0.3);
    // 머무는 자리의 닭: 돌아오며 한 번(11 + 덤 6.6) 베이던 것이 머무는 동안 두 번(11 · 11)으로. 한 번 더다
    expect(l2.end).toBeCloseTo(11 + 11 * 1.6, 5);
    expect(l3.end).toBeCloseTo(11 * 3, 5);
  });

  it('3단계: 낫이 서는 자리에 닭을 두고 던지면 1초에 36 남짓(설계서 §8 의 36.1). 머무는 동안 거푸 베어 크게 넘지 않는다', () => {
    const per = (level: number): number => {
      const { world } = arm('nat', level);
      const e = post(world, 320, 0, 'a4t.post', 100);
      runTicks(world, ticks(1), IDLE);
      const before = lost(e);
      runTicks(world, ticks(10), FIRE);
      return (lost(e) - before) / 10;
    };
    expect(per(3)).toBeGreaterThan(30);
    expect(per(3)).toBeLessThan(42);
    expect(per(5)).toBeLessThan(56);
  });

  it('4단계: 돌아오는 낫에 걸린 닭이 주인 쪽으로 끌려온다(피해 13)', () => {
    const run = (level: number): Enemy => {
      const { world, player } = arm('nat', level);
      const e = post(world, 200, 0, 'a4t.sack');
      oneShot(world, player, 1.8);
      return e;
    };
    expect(run(3).x).toBeGreaterThan(190);
    expect(run(4).x).toBeLessThan(170);
  });

  it('5단계: 낫이 1.5배 커지고 피해 15', () => {
    const { world, player } = arm('nat', 5);
    const s = spy(world, 'p.sickle');
    oneShot(world, player, 0.1, {}, s.look);
    expect(s.shots[0]!.radius).toBeCloseTo(24, 5);
    expect(s.shots[0]!.damage).toBeCloseTo(15, 5);
  });

  it('각성: 돌아오는 낫이 다 죽어 가는 닭(18% 아래)을 거두고, 거둘 때마다 그 낫이 10% 세진다', () => {
    const { world, player } = arm('nat', 5, true);
    const weak = post(world, 220, 0);
    (weak as { hp: number }).hp = weak.maxHp * 0.15 + 15;
    const next = post(world, 120, 0);
    oneShot(world, player, 1.8);
    expect(weak.dead).toBe(true);
    expect(countFx(world, 'slash')).toBeGreaterThanOrEqual(1);
    // 나갈 때 15, 돌아올 때 15 × 1.1 과 덤 60%
    expect(lost(next)).toBeCloseTo(15 + 16.5 * 1.6, 3);
  });
});

// ── 거문고 ───────────────────────────────────────────────────────────────
describe('거문고', () => {
  it('1단계: 누르는 틱에 길이 560 의 줄 위의 닭이 모두 22 를 맞는다. 줄 밖은 맞지 않는다. 벽을 지난다', () => {
    const { world, player } = arm('geomungo');
    const on = [post(world, 100, 0), post(world, 300, 10), post(world, 540, -10)];
    const off = post(world, 300, 40);
    const beyond = post(world, 620, 0);
    runTicks(world, ticks(1), FIRE, () => player.weapon.shots > 0);
    for (const e of on) expect(lost(e)).toBeCloseTo(22, 5);
    expect(lost(off)).toBe(0);
    expect(lost(beyond)).toBe(0);
    expect(countFx(world, 'beam')).toBe(1);
  });

  it('2단계: 튕긴 줄이 0.18초 뒤 그 자리에서 한 번 더 떤다(40%). 밤손님이 움직여도 줄은 남는다', () => {
    const { world, player } = arm('geomungo', 2);
    const e = post(world, 300, 0);
    runTicks(world, ticks(1), FIRE, () => player.weapon.shots > 0);
    expect(lost(e)).toBeCloseTo(22, 5);
    runTicks(world, ticks(0.25), { ...IDLE, my: 1 });
    expect(player.y).toBeGreaterThan(20);
    expect(lost(e)).toBeCloseTo(22 * 1.4, 5);
  });

  it('3단계: 여섯 번째 줄은 굵다(폭 40, ×2.5, 기절 0.4)', () => {
    const { world, player } = arm('geomungo', 3);
    const edge = post(world, 300, 28);
    let stunned = false;
    runTicks(world, ticks(5.5), FIRE, () => {
      stunned ||= (edge.statuses.stun?.t ?? 0) > 0;
      return false;
    });
    expect(player.weapon.shots).toBe(6);
    // 굵은 줄 55 와 굵게 떠는 줄 22
    expect(lost(edge)).toBeCloseTo(77, 5);
    expect(stunned).toBe(true);
  });

  it('4단계: 줄이 지나간 자리에 벼락(선 장판)이 1.2초 남아 0.3초마다 4 를 준다', () => {
    const { world, player } = arm('geomungo', 4);
    const e = post(world, 300, 0);
    runTicks(world, ticks(1), FIRE, () => player.weapon.shots > 0);
    const line = zones(world, 'shock');
    expect(line).toHaveLength(1);
    expect(line[0]!.shape).toEqual({ kind: 'line', len: 560, width: 18 });
    expect(line[0]!.angle).toBeCloseTo(0, 5);
    runTicks(world, ticks(1.4), IDLE);
    // 줄 22, 떠는 줄 8.8, 장판 네 틱
    expect(lost(e)).toBeCloseTo(22 * 1.4 + 4 * 4, 3);
  });

  it('5단계: 피해 26, 줄에 걸린 닭이 감전된다(4초, 맞을 때마다 둘레로 번진다)', () => {
    const { world, player } = arm('geomungo', 5);
    const e = post(world, 300, 0);
    const near = post(world, 300, 70);
    runTicks(world, ticks(1), FIRE, () => player.weapon.shots > 0);
    // 줄 26 과 4단계 벼락 장판의 첫 틱 4
    expect(lost(e)).toBeCloseTo(26 + 4, 5);
    expect(e.statuses.shock?.power).toBeCloseTo(0.3, 5);
    expect(e.statuses.shock!.t).toBeGreaterThan(3.9);
    // 줄 밖의 이웃은 감전이 번져서만 다친다
    expect(lost(near)).toBeGreaterThan(0);
    const t = arm('geomungo', 4);
    post(t.world, 300, 0);
    const calm = post(t.world, 300, 70);
    runTicks(t.world, ticks(1), FIRE, () => t.player.weapon.shots > 0);
    expect(lost(calm)).toBe(0);
  });

  it('각성: 줄에 걸린 대장닭에게 위에서 벼락(30, 기절)이 내리꽂히고 둘레 170 의 셋에게 번진다(15)', () => {
    const { world, player } = arm('geomungo', 1, true);
    const flock = spawnTestFlock(world, [{ enemy: 'a4t.post', count: 5 }], 0, -400);
    const [lead, ...mates] = flock as [Enemy, ...Enemy[]];
    expect(lead.leader).toBe(true);
    for (const e of flock) holdStill(e);
    place(lead, 300, 0);
    const spots: Array<[number, number]> = [
      [300, 60],
      [300, -70],
      [380, 80],
      [300, 200],
    ];
    mates.forEach((e, i) => place(e, spots[i]![0], spots[i]![1]));
    world.grid.rebuild(world.enemies);
    runTicks(world, ticks(1), FIRE, () => player.weapon.shots > 0);
    expect(lost(lead)).toBeCloseTo(22 + 30, 5);
    expect(lead.statuses.stun?.t ?? 0).toBeGreaterThan(0);
    expect(mates.slice(0, 3).map(lost)).toEqual([15, 15, 15].map((v) => expect.closeTo(v, 5)));
    expect(lost(mates[3]!)).toBe(0);
    // 대장닭이 없으면 벼락도 없다
    const t = arm('geomungo', 1, true);
    const lone = post(t.world, 300, 0);
    const side = post(t.world, 300, 60);
    runTicks(t.world, ticks(1), FIRE, () => t.player.weapon.shots > 0);
    expect(lost(lone)).toBeCloseTo(22, 5);
    expect(lost(side)).toBe(0);
  });
});

// ── 다듬이 방망이 ────────────────────────────────────────────────────────
describe('다듬이 방망이', () => {
  it('1단계: 왼손 · 오른손을 번갈아 던진다. 방망이는 바깥으로 벌어졌다 휘어 260쯤에서 조준선을 가로지른다', () => {
    const { world } = arm('dadeumi');
    const s = spy(world, 'p.club');
    runTicks(world, ticks(1.1), FIRE, s.look);
    runTicks(world, ticks(0.8), IDLE, s.look);
    expect(s.shots.length).toBeGreaterThanOrEqual(3);
    expect(s.shots.map((p) => p.args[1]).slice(0, 3)).toEqual([-1, 1, -1]);
    for (const p of s.shots.slice(0, 2)) {
      const track = s.seen.get(p.id)!;
      const side = p.args[1]!;
      // 처음에는 바깥(그 손 쪽)으로 벌어진다
      expect(track[0]!.y * side).toBeGreaterThan(8);
      const cross = track.find((q, i) => i > 0 && q.y * side <= 0);
      expect(cross).toBeDefined();
      expect(cross!.x).toBeGreaterThan(230);
      expect(cross!.x).toBeLessThan(290);
    }
  });

  it('좌우를 0.6초 안에 잇달아 맞은 닭은 기절 0.4초(같은 닭은 2.5초에 한 번)', () => {
    const { world } = arm('dadeumi');
    const e = post(world, 260, 0);
    let stuns = 0;
    let was = false;
    let top = 0;
    runTicks(world, ticks(4.4), FIRE, () => {
      const t = e.statuses.stun?.t ?? 0;
      if (t > 0 && !was) stuns++;
      was = t > 0;
      top = Math.max(top, t);
      return false;
    });
    expect(stuns).toBe(2);
    expect(top).toBeCloseTo(0.4, 1);
    expect(lost(e) % 9).toBeCloseTo(0, 5);
    // 한 손만 맞으면 기절하지 않는다
    const t = arm('dadeumi');
    const one = post(t.world, 260, 0);
    oneShot(t.world, t.player, 1);
    expect(lost(one)).toBeCloseTo(9, 5);
    expect(one.statuses.stun?.t ?? 0).toBe(0);
    // 빨리 던져 같은 손이 0.6초 안에 거푸 맞혀도(왼손 길에만 선 닭) 기절하지 않는다
    const u = arm('dadeumi');
    u.player.stats.setMods('fast', [{ stat: 'fireRate', mult: 1.6 }]);
    const left = post(u.world, 140, -24);
    let hits = 0;
    let last = 0;
    runTicks(u.world, ticks(2.2), FIRE, () => {
      if (lost(left) !== last) {
        last = lost(left);
        hits++;
      }
      expect(left.statuses.stun?.t ?? 0).toBe(0);
      return false;
    });
    expect(hits).toBeGreaterThanOrEqual(3);
  });

  it('2단계: 기절한 닭은 방망이에 40% 를 더 맞는다', () => {
    const { world, player } = arm('dadeumi', 2);
    const e = post(world, 260, 0);
    playerCtx(player).applyStatus(e, { id: 'stun', power: 1, duration: 5 });
    oneShot(world, player, 1);
    expect(lost(e)).toBeCloseTo(9 * 1.4, 5);
  });

  it('3단계: 방망이가 닭 하나를 지나 뒤의 닭도 친다(피해 10)', () => {
    const run = (level: number): number[] => {
      const { world, player } = arm('dadeumi', level);
      const a = post(world, 260, 0);
      const b = post(world, 300, 0);
      oneShot(world, player, 1);
      return [lost(a), lost(b)];
    };
    expect(run(2)).toEqual([expect.closeTo(9, 5), 0]);
    expect(run(3)).toEqual([expect.closeTo(10, 5), expect.closeTo(10, 5)]);
  });

  it('4단계: 기절이 0.7초로 길고, 같은 닭은 1.8초에 한 번', () => {
    const { world } = arm('dadeumi', 4);
    const e = post(world, 260, 0);
    let stuns = 0;
    let was = false;
    let top = 0;
    runTicks(world, ticks(3.2), FIRE, () => {
      const t = e.statuses.stun?.t ?? 0;
      if (t > 0 && !was) stuns++;
      was = t > 0;
      top = Math.max(top, t);
      return false;
    });
    expect(top).toBeCloseTo(0.7, 1);
    expect(stuns).toBeGreaterThanOrEqual(2);
  });

  it('5단계: 기절한 닭을 때리면 둘레 70 의 다른 닭이 함께 울린다(10)', () => {
    const { world, player } = arm('dadeumi', 5);
    const e = post(world, 260, 0);
    const n = post(world, 260, 55);
    playerCtx(player).applyStatus(e, { id: 'stun', power: 1, duration: 5 });
    oneShot(world, player, 1);
    expect(lost(n)).toBeCloseTo(10, 5);
  });

  it('각성: 기절한 닭이 쓰러지면 둘레 110 의 닭이 기절한다(피해 12)', () => {
    const { world, player } = arm('dadeumi', 1, true);
    const e = post(world, 260, 0, 'a4t.chick', 1);
    (e as { hp: number }).hp = 5;
    const n = post(world, 260, 90);
    playerCtx(player).applyStatus(e, { id: 'stun', power: 1, duration: 5 });
    oneShot(world, player, 0.8);
    expect(e.dead).toBe(true);
    expect(lost(n)).toBeCloseTo(12, 5);
    expect(n.statuses.stun?.t ?? 0).toBeGreaterThan(0);
  });
});

// ── 말뚝 ─────────────────────────────────────────────────────────────────
describe('말뚝', () => {
  it('1단계: 가벼운 닭 둘을 꿰어 밀고 간다. 셋째는 맞기만 한다. 사거리 끝에서는 잠깐 굳혀 내려놓는다', () => {
    const { world, player } = arm('malttuk');
    const a = post(world, 150, 0, 'a4t.sack');
    const b = post(world, 200, 0, 'a4t.sack');
    const c = post(world, 250, 0, 'a4t.sack');
    let stunned = 0;
    oneShot(world, player, 1.2, {}, () => {
      for (const e of [a, b]) if ((e.statuses.stun?.t ?? 0) > 0) stunned |= e === a ? 1 : 2;
      return false;
    });
    expect(live(world, 'p.stake')).toHaveLength(0);
    expect(lost(a)).toBeCloseTo(20, 5);
    expect(lost(b)).toBeCloseTo(20, 5);
    expect(lost(c)).toBeCloseTo(20, 5);
    expect(a.x).toBeGreaterThan(420);
    expect(b.x).toBeGreaterThan(420);
    expect(c.x).toBeLessThan(300);
    expect(stunned).toBe(3);
  });

  it('벽에 박으면 꿰인 닭이 피해 24 와 기절 1초를 받는다', () => {
    const { world, player } = arm('malttuk');
    const wall = world.arena.w / 2;
    player.x = wall - 420;
    const e = post(world, player.x + 120, 0, 'a4t.sack');
    let top = 0;
    oneShot(world, player, 1, {}, () => {
      top = Math.max(top, e.statuses.stun?.t ?? 0);
      return false;
    });
    expect(lost(e)).toBeCloseTo(44, 5);
    expect(top).toBeCloseTo(1, 1);
    expect(countFx(world, 'feathers')).toBeGreaterThanOrEqual(1);
    expect(e.x).toBeGreaterThan(wall - 120);
  });

  it('큰 닭(무게 2 넘게)에게는 박힌다: 덧피해 10, 말뚝은 거기서 멈춘다', () => {
    const { world, player } = arm('malttuk');
    const big = post(world, 200, 0);
    const behind = post(world, 300, 0, 'a4t.sack');
    oneShot(world, player, 1);
    expect(lost(big)).toBeCloseTo(30, 5);
    expect(lost(behind)).toBe(0);
    expect(big.x).toBeCloseTo(200, 0);
  });

  it('2단계: 닭 셋을 꿴다. 둘째부터 꿸 때마다 꿰인 닭끼리 부딪친다(8)', () => {
    const { world, player } = arm('malttuk', 2);
    const s = [150, 200, 250, 300].map((x) => post(world, x, 0, 'a4t.sack'));
    oneShot(world, player, 1.2);
    expect(s.map(lost)).toEqual([36, 36, 28, 20].map((v) => expect.closeTo(v, 5)));
  });

  it('3단계: 큰 닭에 박힌 말뚝이 발을 묶는다(덧피해 18, 둔화 0.4 · 2.5초)', () => {
    const { world, player } = arm('malttuk', 3);
    const big = post(world, 200, 0);
    oneShot(world, player, 0.6);
    expect(lost(big)).toBeCloseTo(24 + 18, 5);
    expect(big.statuses.slow?.power).toBeCloseTo(0.4, 5);
    expect(big.statuses.slow!.t).toBeGreaterThan(2);
  });

  it('4단계: 끌려가는 닭이 길 위의 닭을 옆으로 밀친다(10)', () => {
    const { world, player } = arm('malttuk', 4);
    const a = post(world, 150, 0, 'a4t.sack');
    const by = post(world, 320, 27, 'a4t.sack');
    oneShot(world, player, 1.2);
    expect(lost(by)).toBeCloseTo(10, 5);
    expect(by.y).toBeGreaterThan(60);
    expect(a.x).toBeGreaterThan(420);
  });

  it('5단계: 넷을 꿰고, 벽에 박힐 때 둘레 90 이 꿰인 수 × 12 로 터진다', () => {
    const { world, player } = arm('malttuk', 5);
    const wall = world.arena.w / 2;
    player.x = wall - 420;
    const s = [120, 170].map((d) => post(world, player.x + d, 0, 'a4t.sack'));
    const by = post(world, wall - 40, 66);
    let top = 0;
    oneShot(world, player, 1, {}, () => {
      top = Math.max(top, s[0]!.statuses.stun?.t ?? 0);
      return false;
    });
    expect(lost(by)).toBeCloseTo(24, 5);
    expect(top).toBeCloseTo(1.6, 1);
    // 말뚝 28, 부딪침 8, 박기 24, 터짐 24
    for (const e of s) expect(lost(e)).toBeCloseTo(28 + 8 + 24 + 24, 5);
  });

  it('각성: 무거운 닭도 끌고 간다. 우두머리 아닌 큰 닭이 벽까지 간다', () => {
    const run = (awakened: boolean): Enemy => {
      const { world, player } = arm('malttuk', 5, awakened);
      const big = post(world, 150, 0);
      oneShot(world, player, 1.2);
      return big;
    };
    expect(run(false).x).toBeCloseTo(150, 0);
    expect(run(true).x).toBeGreaterThan(420);
  });

  it('각성: 꿰는 수에 끝이 없다. 벽에서 터질 때는 꿰인 수를 여덟까지 센다(12 × 8)', () => {
    const { world, player } = arm('malttuk', 5, true);
    const wall = world.arena.w / 2;
    player.x = wall - 420;
    const row = Array.from({ length: 10 }, (_, i) => post(world, player.x + 60 + i * 32, 0, 'a4t.sack', 100));
    const by = post(world, wall - 40, 66);
    let most = 0;
    oneShot(world, player, 1.2, {}, () => {
      const sk = (playerCtx(player).mem as { sk?: Record<number, { ids: number[] }> }).sk ?? {};
      for (const k in sk) most = Math.max(most, sk[k]!.ids.length);
      return false;
    });
    expect(most).toBe(10);
    // 둘레 90 의 터짐: 꿰인 열을 여덟으로 센다(12 × 8). 벽에 몰린 꼬치가 옆으로 밀치는 10(4단계)이 더해질 수 있다.
    // 여덟으로 자르지 않으면 120 을 넘는다
    expect(lost(by)).toBeGreaterThanOrEqual(12 * 8 - 0.01);
    expect(lost(by)).toBeLessThanOrEqual(12 * 8 + 10 + 0.01);
    for (const e of row) expect(e.statuses.stun?.t ?? 0).toBeGreaterThan(0);
  });

  it('각성: 우두머리는 끌리지 않지만 말뚝이 멈추지 않고 지나가 뒤의 닭을 꿴다(덧피해 30)', () => {
    const run = (awakened: boolean): { boss: number; sack: number } => {
      const { world, player } = arm('malttuk', 5, awakened);
      const boss = spawnBoss(world, 'guide-kkokkodaegam', player.x + 200, player.y);
      runTicks(world, ticks(15), IDLE, () => !boss.boss!.invuln);
      expect(boss.boss!.invuln).toBe(false);
      place(boss, player.x + 200, player.y);
      holdStill(boss);
      const sack = post(world, player.x + 330, player.y, 'a4t.sack');
      world.grid.rebuild(world.enemies);
      const b0 = lost(boss);
      oneShot(world, player, 0.6);
      return { boss: lost(boss) - b0, sack: lost(sack) };
    };
    const plain = run(false);
    const awake = run(true);
    // 말뚝 28 과 박히는 덧피해 30 은 둘 다 준다
    expect(plain.boss).toBeGreaterThanOrEqual(28 + 30 - 0.01);
    expect(awake.boss).toBeGreaterThanOrEqual(28 + 30 - 0.01);
    // 각성 전에는 우두머리에 박혀 멈추고, 각성 뒤에는 지나가 뒤의 닭을 꿰어 간다
    expect(plain.sack).toBe(0);
    expect(awake.sack).toBeGreaterThanOrEqual(28);
  });
});

// ── 꽹과리 ───────────────────────────────────────────────────────────────
describe('꽹과리', () => {
  it('1단계: 겨눈 쪽의 가까운 닭에서 벼락이 일어 170 안의 닭으로 셋을 더 건너뛴다(13, 걸음마다 85%)', () => {
    const { world, player } = arm('kkwaenggwari');
    const row = [150, 280, 410, 540, 670].map((x) => post(world, x, 0));
    oneShot(world, player, 0.4);
    expect(row.map(lost)).toEqual([13, 13 * 0.85, 13 * 0.85 ** 2, 13 * 0.85 ** 3, 0].map((v) => expect.closeTo(v, 5)));
    expect(countFx(world, 'chain')).toBe(4);
  });

  it('겨눈 쪽에 닭이 없으면 둘레 160 의 닭을, 그것도 없으면 헛친다', () => {
    const { world, player } = arm('kkwaenggwari');
    const back = post(world, -140, 0);
    oneShot(world, player, 0.3);
    expect(lost(back)).toBeCloseTo(13, 5);
    const t = arm('kkwaenggwari');
    const far = post(t.world, -220, 0);
    oneShot(t.world, t.player, 0.3);
    expect(lost(far)).toBe(0);
    expect(countFx(t.world, 'spark')).toBe(1);
  });

  it('2단계: 우는 닭이 있으면 방향을 보지 않고 그 닭부터 친다(×1.5)', () => {
    const { world, player } = arm('kkwaenggwari', 2);
    const c = crier(world, -300, 0);
    const ahead = post(world, 150, 0);
    oneShot(world, player, 0.4);
    expect(lost(c)).toBeCloseTo(13 * 1.5, 5);
    expect(lost(ahead)).toBe(0);
  });

  it('3단계: 첫 걸음 15, 다섯 번 건너뛴다', () => {
    const { world, player } = arm('kkwaenggwari', 3);
    const row = [80, 175, 270, 365, 460, 555, 650].map((x) => post(world, x, 0));
    oneShot(world, player, 0.6);
    expect(row.map((e) => lost(e) > 0)).toEqual([true, true, true, true, true, true, false]);
    expect(lost(row[0]!)).toBeCloseTo(15, 5);
  });

  it('4단계: 건너뛸 닭이 없으면 남은 걸음을 묶어(걸음마다 기본의 12%) 그 닭을 다시 친다', () => {
    const { world, player } = arm('kkwaenggwari', 4);
    const e = post(world, 200, 0);
    oneShot(world, player, 0.3);
    expect(lost(e)).toBeCloseTo(15 + 5 * 0.12 * 15, 5);
  });

  it('5단계: 첫 닭에서 두 갈래로 갈라진다. 둘째 갈래는 60% 로 시작한다', () => {
    const { world, player } = arm('kkwaenggwari', 5);
    const head = post(world, 150, 0);
    const up = post(world, 250, -45);
    const down = post(world, 250, 50);
    oneShot(world, player, 0.4);
    expect(lost(head)).toBeGreaterThanOrEqual(18);
    // 가까운 쪽이 본 갈래(18 × 0.85), 먼 쪽이 둘째 갈래(그 60%). 남은 걸음은 각자 묶어 다시 친다
    const main = 18 * 0.85;
    const leftover = 4 * 0.12 * 18;
    expect(lost(up)).toBeCloseTo(main + leftover, 5);
    expect(lost(down)).toBeCloseTo(main * 0.6 + leftover, 5);
  });

  it('각성: 벼락 맞은 닭에 2초 동안 표가 남고, 다음 채에 표가 남은 닭이 가까운 닭에게 벼락(기본의 40%)을 낸다', () => {
    const run = (awakened: boolean): number[] => {
      const { world } = arm('kkwaenggwari', 1, awakened);
      const a = post(world, 150, 0);
      const b = post(world, 250, 0);
      runTicks(world, ticks(1), FIRE);
      runTicks(world, ticks(0.3), IDLE);
      return [lost(a), lost(b)];
    };
    const [a0, b0] = run(false);
    expect(a0).toBeCloseTo(26, 5);
    expect(b0).toBeCloseTo(13 * 0.85 * 2, 5);
    const [a1, b1] = run(true);
    // 둘째 채에서 표가 남은 b 가 a 에게 13 × 0.4
    expect(a1).toBeCloseTo(26 + 13 * 0.4, 5);
    expect(b1).toBeCloseTo(b0, 5);
  });
});

// ── 진짜 싸움 ─────────────────────────────────────────────────────────────
/** 연장과 그 각성 열쇠 */
const KEYS: Array<[string, string]> = [
  ['horibyeong', 'byeongjugo'],
  ['busitdol', 'deulbul'],
  ['tteokme', 'oktokki'],
  ['nat', 'jeoseungmyeongbu'],
  ['geomungo', 'byeorangnom'],
  ['dadeumi', 'jwidosaedo'],
  ['malttuk', 'yeonjul'],
  ['kkwaenggwari', 'nalbyeorak'],
];

/** 틱마다 새로 나온 연출만 본다(world.fx 는 차면 앞쪽 절반을 버리니 자리 대신 객체로 기억한다) */
function fxWatch(world: World): (each: (f: FxEvent) => void) => void {
  const seen = new WeakSet<FxEvent>();
  return (each) => {
    for (let i = world.fx.length - 1; i >= 0; i--) {
      const f = world.fx[i]!;
      if (seen.has(f)) break;
      seen.add(f);
      each(f);
    }
  };
}

/**
 * 연장마다 싸움 속에서 그 연장다운 일이 몇 번 일어났는가를 센다(틱마다 부른다).
 * 연장이 아무 일도 하지 않으면 0 에 머문다.
 */
type Sign = { seen: Set<number>; n: number; fx: (each: (f: FxEvent) => void) => void };
const once = (s: Sign, id: number): void => {
  if (s.seen.has(id)) return;
  s.seen.add(id);
  s.n++;
};
const SIGN: Record<string, (world: World, s: Sign) => void> = {
  // 회오리(밤손님의 바람 장판)가 열렸다
  horibyeong: (w, s) => {
    for (const z of w.zones as SimZone[]) if (!z.dead && z.team === 0 && z.visual === 'wind') once(s, z.id);
  },
  // 불꽃이 화상을 붙인 닭
  busitdol: (w, s) => {
    for (const e of w.enemies) if (!e.dead && (e.statuses.burn?.t ?? 0) > 0) once(s, e.id);
  },
  // 떡이 눌어붙었다(3단계부터)
  tteokme: (w, s) => {
    for (const z of w.zones as SimZone[]) if (!z.dead && z.team === 0 && z.visual === 'web') once(s, z.id);
  },
  // 돌아오는 낫
  nat: (w, s) => {
    for (const p of w.projectiles) if (!p.dead && p.defId === 'p.sickle' && p.age > 0.9) once(s, p.id);
  },
  // 튕긴 줄(보랏빛 beam)
  geomungo: (_w, s) =>
    s.fx((f) => {
      if (f.kind === 'beam' && f.c === P.violet) s.n++;
    }),
  // 좌우를 잇달아 맞아 기절한 때(방망이의 불똥)
  dadeumi: (_w, s) =>
    s.fx((f) => {
      if (f.kind === 'spark' && f.c === P.celadon) s.n++;
    }),
  // 꿰인 닭이 말뚝과 함께 끌려가는 틱
  malttuk: (w, s) => {
    for (const p of w.projectiles) {
      if (p.dead || p.defId !== 'p.stake') continue;
      for (const e of w.enemies) if (!e.dead && Math.hypot(e.x - p.x, e.y - p.y) < e.radius + p.radius + 6 && Math.hypot(e.kx, e.ky) > 150) s.n++;
    }
  },
  // 닭에서 닭으로 건너뛰는 벼락
  kkwaenggwari: (_w, s) =>
    s.fx((f) => {
      if (f.kind === 'chain' && f.c === P.violet) s.n++;
    }),
};

/**
 * 참고 밤손님 족제비(버릇 · 시작 재주 쥐불놀이 그대로)가 연출가가 내보내는 진짜 닭 떼와 싸운다. 조작은 봇(tools/bot)이 한다.
 * 매 틱 탄 · 장판 · 닭의 자리가 수인지 본다.
 */
function brawl(
  weaponId: string,
  opts: { level?: number; cards?: string[]; awake?: boolean; seconds?: number; seed?: number } = {},
): { world: World; player: Player; log: TestLog; sign: number } {
  const { world, player, log } = makeTestWorld({ charId: 'jokjebi', weaponId, idle: false, seed: opts.seed ?? 11 });
  for (let i = 1; i < (opts.level ?? 1); i++) upgradeWeapon(player);
  for (const c of opts.cards ?? []) expect(giveCard(player, c)).toBe(true);
  if (opts.awake === true) expect(awakenWeapon(player)).toBe(true);
  const frames: Array<InputFrame | null> = [];
  const sign: Sign = { seen: new Set(), n: 0, fx: fxWatch(world) };
  let bad = 0;
  runTicks(
    world,
    ticks(opts.seconds ?? 30),
    () => botInputs(world, frames, 1),
    () => {
      for (const p of world.projectiles) if (!p.dead && !(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.radius))) bad++;
      for (const e of world.enemies) if (!e.dead && !(Number.isFinite(e.x) && Number.isFinite(e.y) && Number.isFinite(e.hp))) bad++;
      SIGN[weaponId]?.(world, sign);
      return log.wiped || world.combat.cleared;
    },
  );
  expect(bad).toBe(0);
  return { world, player, log, sign: sign.n };
}

const killsBy = (log: TestLog, id: string): number => log.kills.filter((k) => k.source.kind === 'weapon' && k.source.id === id).length;

describe('A4 잠긴 연장 ㄴ: 진짜 싸움', () => {
  it.each(KEYS.map(([w]) => w))('%s 3단계: 족제비 손에서 30초 동안 몰려오는 닭 떼를 잡는다', (weaponId) => {
    const { log, sign } = brawl(weaponId, { level: 3 });
    expect(log.wiped).toBe(false);
    // 30초에 스물 남짓이 나온다. 연장이 아무 일도 하지 않으면 0 이다.
    // 봇은 닭과 190~330 을 두고 싸워서 불줄기가 160~240 인 부싯돌은 반쯤만 닿는다(그래도 열은 넘는다)
    expect(killsBy(log, weaponId)).toBeGreaterThanOrEqual(8);
    expect(sign).toBeGreaterThanOrEqual(3);
  });

  it.each(KEYS)('%s 5단계 각성(열쇠 %s 를 쥔 채): 싸움이 수로 남고 그 연장다운 일이 일어난다', (weaponId, key) => {
    const { log, player, sign } = brawl(weaponId, { level: 5, cards: [key], awake: true });
    expect(log.wiped).toBe(false);
    expect(player.weapon.awakened).toBe(true);
    expect(killsBy(log, weaponId)).toBeGreaterThanOrEqual(8);
    expect(sign).toBeGreaterThanOrEqual(3);
  });
});

// ── 함께 돌려 보기 ───────────────────────────────────────────────────────────
describe('A4 잠긴 연장 ㄴ: 다른 것과 함께', () => {
  it('함께하기: 한 손님의 호리병이 닭을 모으면 다른 손님의 떡메가 한 번에 더 많이 찧는다', () => {
    /** 둘레 115 에 흩어진 짚닭 여섯. 떡(둘레 80)은 가운데에 떨어진다 */
    const run = (gourd: boolean, cake: boolean): number => {
      const { world } = makeTestWorld({ charId: 'guide-gosumdochi', players: 2, weaponId: 'horibyeong', spec: { biomeId: 'guide-jangteo' } });
      const a = world.players[0]!;
      const b = world.players[1]!;
      swapWeapon(b, 'tteokme', false);
      for (const p of [a, b]) {
        p.stats.setMods('test', [{ stat: 'critChance', mult: 0 }]);
        p.iframes = 1e9;
      }
      const sacks: Enemy[] = [];
      for (let i = 0; i < 6; i++) {
        const t = (i / 6) * Math.PI * 2;
        sacks.push(post(world, a.x + 300 + Math.cos(t) * 115, a.y + Math.sin(t) * 115, 'a4t.sack'));
      }
      const tx = a.x + 300;
      runTicks(world, ticks(3), () => [
        input({ fire: gourd, aim: 0, aimDist: 300 }),
        input({ fire: cake, aim: Math.atan2(a.y - b.y, tx - b.x), aimDist: Math.hypot(tx - b.x, a.y - b.y) }),
      ]);
      return sacks.reduce((n, e) => n + lost(e), 0);
    };
    const both = run(true, true);
    const gourdOnly = run(true, false);
    const cakeOnly = run(false, true);
    // 흩어진 채로는 떡이 거의 닿지 않는다
    expect(cakeOnly).toBeLessThan(30 * 6 * 0.5);
    // 회오리가 끌어 모은 뒤에 떨어진 떡은 여섯을 거의 다 찧는다
    expect(both - gourdOnly).toBeGreaterThan(cakeOnly + 30 * 4);
  });

  it('호리병 각성 + 병 주고 약 주고: 삼킨 닭이 약이 되고, 그 회복이 둘레의 닭을 중독시킨다', () => {
    const run = (card: boolean): { weak: Enemy[]; full: Enemy; hp: number } => {
      const { world, player } = arm('horibyeong', 5, true);
      if (card) expect(giveCard(player, 'byeongjugo')).toBe(true);
      player.hp = 50;
      // 회오리 안에서 2.6초를 버티고, 끝날 때 12% 아래에 있는 닭 여섯
      const weak: Enemy[] = [];
      for (let i = 0; i < 6; i++) {
        const e = post(world, 150 + (i % 3) * 30, -30 + Math.floor(i / 3) * 60, 'a4t.post', 100);
        (e as { hp: number }).hp = e.maxHp * 0.11;
        weak.push(e);
      }
      const full = post(world, 60, 120);
      oneShot(world, player, 3.4, { aimDist: 150 });
      return { weak, full, hp: player.hp };
    };
    const withCard = run(true);
    expect(withCard.weak.every((e) => e.dead)).toBe(true);
    // 삼킨 수만큼(다섯까지) 회복한다. 다섯이 차면 패가 한 번 돈다
    expect(withCard.hp).toBeCloseTo(55, 5);
    expect(withCard.full.statuses.poison?.t ?? 0).toBeGreaterThan(0);
    // 패 없이 같은 일을 하면 회복만 있고 중독은 없다
    const plain = run(false);
    expect(plain.hp).toBeCloseTo(55, 5);
    expect(plain.full.statuses.poison?.t ?? 0).toBe(0);
  });

  it('부싯돌 각성 + 들불: 들불이 옮긴 화상으로 쓰러진 닭이 또 불기둥이 되어 불이 줄을 타고 간다', () => {
    const chain = (deulbul: boolean): number => {
      const { world, player } = arm('busitdol', 5, true);
      if (deulbul) expect(giveCard(player, 'deulbul')).toBe(true);
      // 불기둥(둘레 50)은 닿지 않고 들불(둘레 120)은 닿는 사이
      const chicks = [0, 1, 2, 3].map((i) => post(world, 200 + i * 100, 200, 'a4t.chick', 1));
      const ctx = playerCtx(player);
      ctx.applyStatus(chicks[0]!, { id: 'burn', power: 1, duration: 5 });
      ctx.hit(chicks[0]!, { damage: 100 });
      const pillars = new Set<number>();
      runTicks(world, ticks(10), IDLE, () => {
        for (const z of zones(world, 'fire')) pillars.add(z.id);
        return false;
      });
      return pillars.size;
    };
    expect(chain(false)).toBe(1);
    expect(chain(true)).toBeGreaterThanOrEqual(3);
  });

  it('말뚝 + 연줄: 꿰뚫기 한 장이 꿰는 수를 하나 늘린다(1단계 둘 → 셋)', () => {
    const skewered = (card: boolean): number => {
      const { world, player } = arm('malttuk', 1);
      if (card) expect(giveCard(player, 'yeonjul')).toBe(true);
      const sacks = [120, 160, 200, 240].map((x) => post(world, x, 0, 'a4t.sack'));
      let most = 0;
      oneShot(world, player, 0.4, {}, () => {
        const sk = (playerCtx(player).mem as { sk?: Record<number, { ids: number[] }> }).sk ?? {};
        for (const k in sk) most = Math.max(most, sk[k]!.ids.length);
        return false;
      });
      expect(sacks.every((e) => !e.dead)).toBe(true);
      return most;
    };
    expect(skewered(false)).toBe(2);
    expect(skewered(true)).toBe(3);
  });
});
