/**
 * 도우미를 설계서 그대로의 콘텐츠로 써 본다(_verify). 패 넷 · 연장 하나(탄 하나) · 재주 하나(탄 하나) · 닭 둘 · 우두머리 조각 하나 · 변덕 하나.
 * 정의마다 엔진 위에서 설계서가 적은 대로 도는지 보고, 문지기도 지나는지 본다.
 * _verify 는 _guide 처럼 이 시험만 싣는다. 게임 콘텐츠(@/content)는 싣지 않는다.
 */
import { describe, expect, it } from 'vitest';
import { allProblems, checkContent, registeredContent } from '@/content/_lib/gate';
import type { ContentSet } from '@/content/_lib/gate';
import { bossOf } from '@/content/bosses/_kit';
import { buildRunMods } from '@/sim/run';
import {
  awakenWeapon,
  countFx,
  giveCard,
  giveSkill,
  holdStill,
  makeTestWorld,
  playerCtx,
  runTicks,
  spawnTestEnemy,
  spawnTestFlock,
  upgradeSkill,
  upgradeWeapon,
} from '@/sim/testkit';
import type { TestWorldOpts } from '@/sim/testkit';
import type { Enemy, Player, Zone } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';
import { gateEnv, rigNames } from './_gate';

const MODS = import.meta.glob(['./_guide/**/*.ts', './_verify/**/*.ts'], { eager: true });
const SOURCES = import.meta.glob('./_verify/**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

function testWorld(over: TestWorldOpts = {}): ReturnType<typeof makeTestWorld> {
  return makeTestWorld({ charId: 'guide-gosumdochi', ...over, spec: { biomeId: 'guide-jangteo', ...over.spec } });
}

const myZones = (world: World, visual: string): Zone[] => world.zones.filter((z) => !z.dead && z.team === 0 && z.visual === visual);

describe('_verify 정의가 문지기를 지난다', () => {
  it('정의와 소스 (연장 그림은 게임의 것)', () => {
    const all = registeredContent();
    const mine = <K extends keyof ContentSet>(k: K): ContentSet[K] => (all[k] as unknown as Array<{ id: string }>).filter((d) => d.id.startsWith('verify-')) as unknown as ContentSet[K];
    const check: Partial<ContentSet> = {
      projectiles: mine('projectiles'),
      weapons: mine('weapons'),
      skills: mine('skills'),
      cards: mine('cards'),
      enemies: mine('enemies'),
      bosses: mine('bosses'),
      mutators: mine('mutators'),
    };
    expect(Object.values(check).flat().length).toBe(12);
    expect(Object.keys(MODS).length).toBeGreaterThan(12);
    const report = checkContent(check, gateEnv({ rigs: { weapons: rigNames('weapons'), bosses: rigNames('bosses') }, sources: SOURCES }));
    const problems = allProblems(report);
    expect(problems, problems.join('\n')).toEqual([]);
  });
});

describe('패', () => {
  it('도깨비 감투: 회피가 끝나면 1.2초(2장 2초) 흘리기 +0.6, 그동안 0.2초마다 먹 한 방울', () => {
    const { world, player } = testWorld();
    giveCard(player, 'verify-dokkaebigamtu');
    const base = player.stats.get('evade');
    runTicks(world, 30);
    const ink0 = countFx(world, 'ink');
    runTicks(world, 1, { dash: true, mx: 1 });
    runTicks(world, 120, { mx: 1 }, () => player.dashT <= 0);
    runTicks(world, 1);
    expect(player.stats.get('evade')).toBeCloseTo(base + 0.6, 5);
    expect(countFx(world, 'ink')).toBeGreaterThan(ink0);
    const drip0 = countFx(world, 'ink');
    runTicks(world, Math.round(1.0 / DT));
    // 켜진 1.2초 동안 0.2초마다 한 방울
    expect(countFx(world, 'ink') - drip0).toBeGreaterThanOrEqual(4);
    runTicks(world, Math.round(0.3 / DT));
    expect(player.stats.get('evade')).toBeCloseTo(base, 5);
    const after = countFx(world, 'ink');
    runTicks(world, 60);
    expect(countFx(world, 'ink')).toBe(after);

    giveCard(player, 'verify-dokkaebigamtu');
    runTicks(world, 120);
    runTicks(world, 1, { dash: true, mx: -1 });
    runTicks(world, 120, { mx: -1 }, () => player.dashT <= 0);
    runTicks(world, Math.round(1.8 / DT));
    expect(player.stats.get('evade')).toBeCloseTo(base + 0.6, 5);
    runTicks(world, Math.round(0.3 / DT));
    expect(player.stats.get('evade')).toBeCloseTo(base, 5);
  });

  it('봉화: 대장닭을 잡으면 남은 무리 전원에 화상 3초 (대장 최대 체력의 8%, lv(4) ~ lv(36))', () => {
    const { world, player } = testWorld();
    giveCard(player, 'verify-bonghwa');
    const flock = spawnTestFlock(world, [{ enemy: 'guide-bangadak', count: 1 }, { enemy: 'guide-bangadak', count: 4 }], 300, 0);
    for (const e of flock) holdStill(e);
    const lead = flock[0]!;
    expect(lead.leader).toBe(true);
    const ring0 = countFx(world, 'ring');
    playerCtx(player).hit(lead, { damage: 1e6, raw: true });
    runTicks(world, 1);
    const rest = flock.slice(1);
    for (const e of rest) {
      expect(e.statuses.burn?.t ?? 0).toBeGreaterThan(2.5);
      // 방아닭(40)의 8% = 3.2 는 lv(4) = 4 아래라 4 로 올린다
      expect(e.statuses.burn?.power).toBeCloseTo(4, 5);
    }
    expect(countFx(world, 'ring')).toBeGreaterThan(ring0);
    // 대장이 아닌 닭은 불을 붙이지 않는다
    const other = spawnTestFlock(world, [{ enemy: 'guide-bangadak', count: 1 }, { enemy: 'guide-bangadak', count: 2 }], -300, 0);
    playerCtx(player).hit(other[1]!, { damage: 1e6, raw: true });
    runTicks(world, 1);
    expect(other[0]!.statuses.burn?.t ?? 0).toBeLessThanOrEqual(0);
  });

  it('살: 맞힌 닭에 저주 12%(장마다 +6%) 5초, 같은 닭에게는 6초에 한 번', () => {
    const { world, player } = testWorld();
    giveCard(player, 'verify-sal');
    const e = spawnTestEnemy(world, 'guide-bangadak', 200, 0, { hpMul: 100 });
    holdStill(e);
    const w = playerCtx(player);
    w.hit(e, { damage: 1 });
    expect(e.statuses.curse?.power).toBeCloseTo(0.12, 5);
    runTicks(world, Math.round(5.5 / DT));
    w.hit(e, { damage: 1 });
    expect(e.statuses.curse?.t ?? 0).toBeLessThanOrEqual(0);
    runTicks(world, Math.round(0.6 / DT));
    w.hit(e, { damage: 1 });
    expect(e.statuses.curse?.t ?? 0).toBeGreaterThan(4);
    // 다른 닭은 제 시계를 쓴다
    const f = spawnTestEnemy(world, 'guide-bangadak', -200, 0, { hpMul: 100 });
    holdStill(f);
    giveCard(player, 'verify-sal');
    w.hit(f, { damage: 1 });
    expect(f.statuses.curse?.power).toBeCloseTo(0.18, 5);
  });

  it('썩은 달걀: 중독된 채 쓰러진 자리에 구름. 산 구름은 10개까지, 40 안에는 하나', () => {
    const { world, player } = testWorld();
    giveCard(player, 'verify-sseogeundalgyal');
    const w = playerCtx(player);
    const kill = (x: number, y: number, poisoned: boolean): void => {
      const e = spawnTestEnemy(world, 'guide-bangadak', x, y);
      holdStill(e);
      if (poisoned) w.applyStatus(e, { id: 'poison', power: 1, duration: 5 });
      w.hit(e, { damage: 1e6, raw: true });
      runTicks(world, 1);
    };
    kill(100, 0, false);
    expect(myZones(world, 'poison').length).toBe(0);
    kill(100, 0, true);
    const z = myZones(world, 'poison');
    expect(z.length).toBe(1);
    expect(z[0]!.shape).toEqual({ kind: 'circle', r: 70 });
    kill(120, 10, true);
    expect(myZones(world, 'poison').length).toBe(1);
    for (let i = 0; i < 12; i++) kill(-500 + i * 90, 300, true);
    expect(myZones(world, 'poison').length).toBe(10);
    // 구름이 걷히면 다시 깐다 (4초 × 지속 스탯)
    runTicks(world, Math.round((4 * player.stats.get('duration') + 0.1) / DT));
    expect(myZones(world, 'poison').length).toBe(0);
    kill(0, -300, true);
    expect(myZones(world, 'poison').length).toBe(1);
  });
});

describe('연장: 먹물통', () => {
  /** 조준 거리 200 으로 n 번 던지고 떨어질 때까지 기다린다 */
  function throwAt(world: World, n: number): void {
    for (let i = 0; i < n; i++) {
      const before = world.projectiles.length;
      runTicks(world, 120, { fire: true, aim: 0, aimDist: 200 }, () => world.projectiles.length > before);
      runTicks(world, 1);
    }
    runTicks(world, Math.round(0.5 / DT));
  }

  it('1 · 2 · 3단계: 떨어지면 친 자리에 웅덩이(52 · 3초 → 64 · 4초), 3단계부터 저주', () => {
    const { world, player } = testWorld({ weaponId: 'verify-meokmul' });
    const e = spawnTestEnemy(world, 'guide-bangadak', 200, 0, { hpMul: 100 });
    holdStill(e);
    const hp0 = e.hp;
    throwAt(world, 1);
    expect(e.hp).toBeLessThan(hp0);
    let pud = myZones(world, 'ink');
    expect(pud.length).toBe(1);
    expect(pud[0]!.shape).toEqual({ kind: 'circle', r: 52 });
    expect(Math.hypot(pud[0]!.x - 200, pud[0]!.y)).toBeLessThan(5);
    expect(pud[0]!.duration).toBeCloseTo(3 * player.stats.get('duration'), 5);
    upgradeWeapon(player);
    upgradeWeapon(player);
    runTicks(world, Math.round(3.2 / DT));
    throwAt(world, 1);
    pud = myZones(world, 'ink');
    expect(pud.at(-1)!.shape).toEqual({ kind: 'circle', r: 64 });
    runTicks(world, Math.round(0.6 / DT));
    expect(e.statuses.curse?.power).toBeCloseTo(0.1 * player.stats.get('statusPower'), 5);
  });

  it('4단계: 산 웅덩이 위에 또 떨어지면 두 배로 치고 작은 먹물 넷이 튄다. 5단계: 마를 때 솟구친다', () => {
    const { world, player } = testWorld({ weaponId: 'verify-meokmul' });
    for (let i = 0; i < 3; i++) upgradeWeapon(player);
    const e = spawnTestEnemy(world, 'guide-bangadak', 200, 0, { hpMul: 100 });
    holdStill(e);
    throwAt(world, 1);
    const once = myZones(world, 'ink').length;
    expect(once).toBe(1);
    const hp1 = e.hp;
    throwAt(world, 1);
    runTicks(world, Math.round(0.5 / DT));
    const small = myZones(world, 'ink').filter((z) => z.shape.kind === 'circle' && z.shape.r === 30);
    expect(small.length).toBe(4);
    for (const z of small) expect(Math.hypot(z.x - 200, z.y)).toBeGreaterThan(60);
    expect(hp1 - e.hp).toBeGreaterThan(0);

    upgradeWeapon(player);
    runTicks(world, Math.round(6 / DT));
    expect(myZones(world, 'ink').length).toBe(0);
    const f = spawnTestEnemy(world, 'guide-bangadak', 200, 0, { hpMul: 100 });
    holdStill(f);
    throwAt(world, 1);
    const pud = myZones(world, 'ink')[0]!;
    const end = pud.delay + pud.duration - pud.age;
    // 웅덩이가 꺼지기 바로 전과 바로 뒤의 피해를 견줘 솟구침(20)을 본다
    runTicks(world, Math.max(1, Math.round(end / DT) - 3));
    const before = f.hp;
    const ink0 = countFx(world, 'ink');
    runTicks(world, 8);
    expect(before - f.hp).toBeGreaterThan(15);
    expect(countFx(world, 'ink')).toBeGreaterThan(ink0);
  });

  it('각성 「부적 먹물」: 살을 쥐고 각성하면 저주 걸린 닭이 쓰러진 자리에 웅덩이 (1초에 여섯까지)', () => {
    const { world, player } = testWorld({ weaponId: 'verify-meokmul' });
    for (let i = 0; i < 4; i++) upgradeWeapon(player);
    expect(awakenWeapon(player)).toBe(false);
    giveCard(player, 'verify-sal');
    expect(awakenWeapon(player)).toBe(true);
    const w = playerCtx(player);
    for (let i = 0; i < 8; i++) {
      const e = spawnTestEnemy(world, 'guide-bangadak', -400 + i * 100, 300);
      holdStill(e);
      w.applyStatus(e, { id: 'curse', power: 0.1, duration: 3 });
      w.hit(e, { damage: 1e6, raw: true });
    }
    runTicks(world, 1);
    expect(myZones(world, 'ink').length).toBe(6);
    const plain = spawnTestEnemy(world, 'guide-bangadak', 0, -300);
    holdStill(plain);
    runTicks(world, 70);
    w.hit(plain, { damage: 1e6, raw: true });
    runTicks(world, 1);
    expect(myZones(world, 'ink').some((z) => Math.hypot(z.x, z.y + 300) < 1)).toBe(false);
  });
});

describe('재주: 공기놀이', () => {
  /** 재주가 다음에 나가는 틱까지 돌린다(재사용이 다시 차오르는 틱) */
  const castNext = (world: World, s: { cd: number }): void => {
    let last = s.cd;
    runTicks(world, Math.round(8 / DT), {}, () => {
      const cast = s.cd > last + 0.5;
      last = s.cd;
      return cast;
    });
  };
  const stones = (world: World): number => world.projectiles.filter((p) => !p.dead && p.defId === 'verify-p.gonggi').length;

  it('한 알 · 두 알 · 세 알 · 네 알 · 꺾기 차례, 닭이 없으면 0.5초 뒤에 다시 본다', () => {
    const { world, player } = testWorld();
    giveSkill(player, 'verify-gonggi');
    const s = player.skills.find((k) => k.defId === 'verify-gonggi')!;
    runTicks(world, 60);
    // 340 안에 닭이 없다: 재사용 5초 대신 0.5초
    expect(s.cd).toBeLessThan(0.6);
    expect(stones(world)).toBe(0);
    const foes: Enemy[] = [];
    for (let i = 0; i < 3; i++) {
      const e = spawnTestEnemy(world, 'guide-bangadak', 150 + i * 40, i * 30, { hpMul: 100 });
      holdStill(e);
      foes.push(e);
    }
    const thrown: number[] = [];
    let sizes: number[] = [];
    for (let round = 0; round < 5; round++) {
      castNext(world, s);
      runTicks(world, Math.round(0.4 / DT));
      const live = world.projectiles.filter((p) => !p.dead && p.defId === 'verify-p.gonggi');
      thrown.push(live.length);
      sizes = live.map((p) => p.radius);
      runTicks(world, Math.round(0.6 / DT));
    }
    // 낱알 넷째 차례는 닭 셋 가운데 하나를 다시 쓴다
    expect(thrown).toEqual([1, 2, 3, 4, 1]);
    // 꺾기는 크기 2
    expect(sizes).toEqual([12]);
    expect(myZones(world, 'poison').length).toBeGreaterThan(0);
    for (const e of foes) expect(e.statuses.poison?.stacks ?? 0).toBeGreaterThan(0);
  });

  it('5단계는 두 알부터 세고, 비기 「탁한 공기」는 꺾기 때 몸에 붙는 구름을 깐다', () => {
    const { world, player } = testWorld();
    giveSkill(player, 'verify-gonggi');
    for (let i = 0; i < 4; i++) upgradeSkill(player, 'verify-gonggi');
    giveCard(player, 'verify-sseogeundalgyal');
    const s = player.skills.find((k) => k.defId === 'verify-gonggi')!;
    s.awakened = true;
    const e = spawnTestEnemy(world, 'guide-bangadak', 200, 0, { hpMul: 100 });
    holdStill(e);
    const thrown: number[] = [];
    for (let round = 0; round < 4; round++) {
      castNext(world, s);
      runTicks(world, Math.round(0.4 / DT));
      thrown.push(stones(world));
      runTicks(world, Math.round(0.6 / DT));
    }
    // 2 · 3 · 4 · 꺾기(1). 4단계부터 떨어진 돌이 다시 튀니 낱알 차례는 셈이 그보다 적지 않다
    expect(thrown[0]).toBeGreaterThanOrEqual(2);
    expect(thrown[3]).toBe(1);
    const follow = world.zones.find((z) => !z.dead && z.team === 0 && z.shape.kind === 'circle' && z.shape.r === 90 * player.stats.get('area'));
    expect(follow).toBeDefined();
  });
});

describe('닭', () => {
  it('싸움닭: 대장을 잃으면 굳었다가 6초 동안 1.7배로 달린다', () => {
    const { world, player } = testWorld();
    player.iframes = 1e9;
    const flock = spawnTestFlock(world, [{ enemy: 'guide-bangadak', count: 1 }, { enemy: 'verify-ssaumdak', count: 2 }], 700, 0);
    holdStill(flock[0]!);
    const fighters = flock.slice(1);
    // 표적과 멀리 두어 날아차기(120 ~ 300)가 끼지 않게 한다
    const speed = (e: Enemy): number => Math.hypot(e.vx, e.vy);
    runTicks(world, 30);
    const calm = fighters.map(speed);
    for (const v of calm) expect(v).toBeGreaterThan(40);
    const ring0 = countFx(world, 'ring');
    for (const e of fighters) {
      e.x = 900;
      e.y = (e.y > 0 ? 1 : -1) * 40;
    }
    playerCtx(player).hit(flock[0]!, { damage: 1e6, raw: true });
    runTicks(world, Math.round(1.2 / DT));
    expect(countFx(world, 'ring')).toBeGreaterThan(ring0);
    const rage = fighters.map(speed);
    for (let i = 0; i < fighters.length; i++) {
      if (fighters[i]!.dead) continue;
      expect(rage[i]! / calm[i]!).toBeGreaterThan(1.4);
    }
    const ember0 = countFx(world, 'ember');
    runTicks(world, 30);
    expect(countFx(world, 'ember')).toBeGreaterThan(ember0);
    for (const e of fighters) {
      e.x = 900;
      e.y = (e.y > 0 ? 1 : -1) * 40;
    }
    runTicks(world, Math.round(6 / DT));
    for (const e of fighters) {
      e.x = 900;
      e.y = (e.y > 0 ? 1 : -1) * 40;
    }
    runTicks(world, 20);
    const ember1 = countFx(world, 'ember');
    runTicks(world, 40);
    expect(countFx(world, 'ember')).toBe(ember1);
  });

  it('양반닭: 헛기침에 무리가 선 장판을 따라 표적이 섰던 자리로 날아간다', () => {
    const { world, player } = testWorld();
    player.iframes = 1e9;
    const flock = spawnTestFlock(world, [{ enemy: 'verify-yangbandak', count: 1 }, { enemy: 'guide-bangadak', count: 3 }], 420, 0);
    const lord = flock[0]!;
    expect(lord.leader).toBe(true);
    const lines = (): Zone[] => world.zones.filter((z) => !z.dead && z.team === 1 && z.shape.kind === 'line');
    runTicks(world, Math.round(6 / DT), {}, () => lines().length > 0);
    const laid = lines();
    expect(laid.length).toBe(3);
    for (const z of laid) {
      expect(z.shape).toEqual({ kind: 'line', len: 380, width: 26 });
      expect(z.delay).toBeCloseTo(0.7, 5);
    }
    // 선은 전부 표적이 섰던 자리로 모인다. 날아간 닭은 그 자리를 지나 선 끝 쪽까지 간다
    const from = flock.slice(1).map((m) => ({ x: m.x, y: m.y }));
    runTicks(world, Math.round(0.95 / DT));
    flock.slice(1).forEach((m, i) => {
      const f = from[i]!;
      expect(Math.hypot(m.x - f.x, m.y - f.y)).toBeGreaterThan(250);
      // 표적 쪽으로 갔다: 처음 자리보다 표적의 저편에 가깝다
      expect(m.x).toBeLessThan(f.x - 200);
    });
  });
});

describe('우두머리 조각: 새벽잡이', () => {
  function bossWorld(seed: number): { world: World; player: Player; boss: Enemy } {
    const { world, player } = testWorld({ seed, idle: false, spec: { objective: 'boss', kind: 'boss', bossId: 'verify-saebyeokjabi' } });
    player.iframes = 1e9;
    const boss = bossOf(world)!;
    return { world, player, boss };
  }

  it('땅 긁기: 전조 0.9초 동안 세 번 긁고, 벽에 박히면 2.2초 비틀거린다', () => {
    const { world, player, boss } = bossWorld(3);
    // 벽 쪽으로 달리게 한다: 밤손님이 벽 가까이, 우두머리는 반대편
    const hw = world.arena.w / 2;
    player.x = hw - 60;
    player.y = 0;
    boss.x = hw - 700;
    boss.y = 0;
    let dust = -1;
    let windT = -1;
    runTicks(world, Math.round(20 / DT), { mx: 0 }, () => {
      player.x = hw - 60;
      player.y = 0;
      if (boss.anim === 'windup' && windT < 0) {
        windT = world.time;
        dust = countFx(world, 'dust');
      }
      return windT >= 0 && world.time - windT > 0.95;
    });
    expect(windT).toBeGreaterThanOrEqual(0);
    expect(countFx(world, 'dust') - dust).toBe(3);
    runTicks(world, Math.round(3 / DT), {}, () => boss.anim === 'stun');
    expect(boss.anim).toBe('stun');
    const stunAt = world.time;
    runTicks(world, Math.round(4 / DT), {}, () => boss.anim !== 'stun');
    expect(world.time - stunAt).toBeGreaterThan(2.0);
    expect(world.time - stunAt).toBeLessThan(2.4);
  });

  it('단계 1 의 첫 무늬는 첫울음이고, 그 뒤 첫울음은 16초 안에 다시 나오지 않는다 (씨앗 여럿)', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { world, player, boss } = bossWorld(seed);
      runTicks(world, Math.round(5 / DT), {}, () => boss.boss?.invuln === false);
      playerCtx(player).hit(boss, { damage: boss.maxHp * 0.5, raw: true });
      const starts: number[] = [];
      const ends: number[] = [];
      let was = false;
      runTicks(world, Math.round(45 / DT), {}, () => {
        // 표적 곁에 붙여 둔다: 첫울음의 사거리(700) 안
        player.x = boss.x - 150;
        player.y = boss.y;
        const now = boss.crow > 0;
        if (now && !was) starts.push(world.time);
        if (!now && was) ends.push(world.time);
        was = now;
        return false;
      });
      expect(boss.boss?.phase, `seed ${seed}`).toBe(1);
      expect(starts.length, `seed ${seed}`).toBeGreaterThanOrEqual(1);
      for (let i = 1; i < starts.length; i++) expect(starts[i]! - ends[i - 1]!, `seed ${seed}`).toBeGreaterThanOrEqual(16 - 0.05);
    }
  });

  it('첫울음을 끊으면 「목이 잠겼다.」와 함께 비틀거린다', () => {
    const { world, player, boss } = bossWorld(2);
    runTicks(world, Math.round(5 / DT), {}, () => boss.boss?.invuln === false);
    playerCtx(player).hit(boss, { damage: boss.maxHp * 0.5, raw: true });
    runTicks(world, Math.round(10 / DT), {}, () => boss.crow > 0);
    expect(boss.crow).toBeGreaterThan(0);
    playerCtx(player).hit(boss, { damage: boss.maxHp * 0.06, raw: true });
    runTicks(world, Math.round(4 / DT), {}, () => boss.anim === 'stun' && boss.crow <= 0);
    expect(boss.crow).toBeLessThanOrEqual(0);
    runTicks(world, Math.round(1.6 / DT));
    expect(boss.anim).toBe('stun');
  });
});

describe('변덕: 굶는 밤', () => {
  it('회복 0 · 최대 체력 +50% · 깃털 +0.3', () => {
    const { mods, bounty } = buildRunMods(0, ['verify-gulmeunbam']);
    expect(mods.healing).toBe(0);
    expect(mods.playerMods).toContainEqual({ stat: 'maxHp', pct: 0.5 });
    expect(bounty).toBeCloseTo(0.3, 5);
  });
});
