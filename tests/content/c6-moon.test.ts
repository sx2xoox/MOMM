/**
 * C6 달 패 12장 (docs/plan/cards.md §2 · §10). 패마다 엔진 위에서 설계서가 적은 대로 도는지 본다.
 * 재주의 재사용을 다루는 패가 많아서, 이 파일 안에서만 쓰는 밤손님 · 연장 · 재주를 둔다(id 는 c6t- 로 시작한다).
 * 시험 세상은 연출가가 쉬어 길목 시간(world.combat.time)이 흐르지 않는다. 달을 보는 시험은 moonTicks 로 시간을 함께 민다.
 * 마지막 묶음은 연출가가 도는 진짜 싸움과 본보기 콘텐츠(족제비 · 쥐불놀이) 위에서 패 여럿을 함께 돌린다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { ar, hasStatus, lv } from '@/content/cards/_lib';
import { hurtPlayer } from '@/sim/damage';
import { dawnBreaks } from '@/sim/director';
import type { SimEnemy, SimPlayer, SimZone } from '@/sim/internal';
import { Achievements, Cards, defineCharacter, defineSkill, defineWeapon } from '@/sim/registry';
import { giveCard, giveSkill, holdStill, makeTestWorld, playerCtx, runTicks, spawnTestEnemy, spawnTestFlock, testSpec } from '@/sim/testkit';
import type { InputFrame } from '@/input/types';
import type { Enemy, Player, SkillInstance, WeaponLevel } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';
import { P } from '@/render/palette';

// ── 시험 전용 정의 ──────────────────────────────────────────────────────────

const FOUR: [WeaponLevel, WeaponLevel, WeaponLevel, WeaponLevel] = [{ desc: { ko: '하나' } }, { desc: { ko: '둘' } }, { desc: { ko: '셋' } }, { desc: { ko: '넷' } }];

/** 재주가 나간 틱을 적는다 */
const casts: Record<string, number[]> = { 'c6t-a': [], 'c6t-b': [] };
let actives = 0;

defineWeapon({
  id: 'c6t-w',
  name: { ko: '시험 연장' },
  desc: { ko: '시험에만 쓴다.' },
  element: 'phys',
  icon: { motif: 'saechong' },
  held: 'saechong',
  rate: 0.01,
  levels: FOUR,
  fire() {},
});

/** c6t-a: 재사용 6초. 가장 가까운 닭에게 달 피해 10. c6t-b: 재사용 10초. 아무것도 치지 않는다(우는 닭을 건드리지 않게) */
for (const [id, cooldown] of [
  ['c6t-a', 6],
  ['c6t-b', 10],
] as const) {
  defineSkill({
    id,
    name: { ko: '시험 재주' },
    desc: { ko: '시험에만 쓴다.' },
    element: 'moon',
    suit: 'moon',
    icon: { motif: 'rabbit' },
    cooldown,
    levels: FOUR,
    cast(ctx) {
      casts[id]!.push(ctx.world.tick);
      if (id !== 'c6t-a') return;
      const e = ctx.nearestEnemy(ctx.player.x, ctx.player.y, 2000);
      if (e !== null) ctx.hit(e, { damage: 10, element: 'moon' });
    },
  });
}

defineCharacter({
  id: 'c6t-char',
  name: { ko: '시험 손님' },
  epithet: { ko: '시험에만' },
  blurb: [{ ko: '시험에만 쓴다.' }],
  rig: 'jokjebi',
  weapon: 'c6t-w',
  passive: { name: { ko: '없음' }, desc: { ko: '시험에만 쓴다.' } },
  active: {
    name: { ko: '시험 고유' },
    desc: { ko: '시험에만 쓴다.' },
    cooldown: 30,
    icon: { motif: 'rabbit' },
    cast() {
      actives++;
    },
  },
  dash: { dist: 100, time: 0.2, iframes: 0.2, cooldown: 1.5, charges: 2 },
});

// ── 손잡이 ──────────────────────────────────────────────────────────────────

function moonWorld(): { world: World; player: Player } {
  casts['c6t-a']!.length = 0;
  casts['c6t-b']!.length = 0;
  actives = 0;
  const { world, player } = makeTestWorld({ charId: 'c6t-char' });
  // 운에 맡기는 치명타를 꺼서 피해를 바로 잰다
  player.stats.setMods('test', [{ stat: 'critChance', mult: 0 }]);
  return { world, player };
}

/** 과녁: 움직이지도 치지도 않는 튼튼한 닭 */
function dummy(world: World, x: number, y: number, id = 'amtak'): Enemy {
  const e = spawnTestEnemy(world, id, x, y, { hpMul: 100 });
  holdStill(e);
  return e;
}

/** 길목 시간을 틱과 함께 민다 (시험 세상에서는 연출가가 쉬어 저절로 흐르지 않는다) */
function moonTicks(world: World, n: number, inp?: Partial<InputFrame>): void {
  for (let i = 0; i < n; i++) {
    world.combat.time += DT;
    runTicks(world, 1, inp);
  }
}

const ticks = (sec: number): number => Math.round(sec / DT);
const skill = (player: Player, id: string): SkillInstance => player.skills.find((s) => s.defId === id)!;
const said = (world: World, text: string): number => world.fx.filter((f) => f.kind === 'text' && f.str === text).length;
const fxOf = (world: World, kind: string, pred: (s: number | undefined) => boolean = () => true): number =>
  world.fx.filter((f) => f.kind === kind && pred(f.s)).length;
const moonZones = (world: World): SimZone[] => (world.zones as SimZone[]).filter((z) => !z.dead && z.team === 0 && z.visual === 'moon');

function give(player: Player, id: string, n: number): void {
  for (let i = 0; i < n; i++) giveCard(player, id);
}

/**
 * 같은 기운이 3장을 넘으면 족보(팔땡: 재주 재사용 가속 · 범위)가 선다. 패 하나만 재는 시험은 선 족보의 스탯 보정을 걷는다.
 * 팔땡은 훅이 없는 스탯 족보라 보정만 걷으면 패만 남는다. 족보 쪽은 tests/content/set2-gium2.test.ts 가 잰다.
 */
function noSetMods(player: Player): void {
  for (const id of player.sets) player.stats.clearMods(`set:${id}`);
}

/** 무기 쪽 손잡이로 친 한 대의 피해 (재주 피해 배율은 타지 않는다) */
function weaponHit(player: Player, e: Enemy, damage: number, element: 'moon' | 'fire'): number {
  const hp = e.hp;
  playerCtx(player).hit(e, { damage, element });
  return hp - e.hp;
}

// ── 시험 ────────────────────────────────────────────────────────────────────

describe('C6 달 패: 스탯 패', () => {
  it('책력: 장마다 재주 재사용 가속 +6%, 다섯 장이면 재주가 10초 → 7.7초마다 나간다', () => {
    const { world, player } = moonWorld();
    dummy(world, 300, 0);
    give(player, 'chaengnyeok', 5);
    // 달 5장이면 팔땡(재주 재사용 가속 +10%)이 함께 선다. 이 시험은 책력만 재므로 족보의 보정은 걷는다
    expect(player.sets).toContain('palttaeng');
    expect(player.stats.get('skillHaste')).toBeCloseTo(0.4, 6);
    noSetMods(player);
    expect(player.stats.get('skillHaste')).toBeCloseTo(0.3, 6);
    giveSkill(player, 'c6t-b');
    runTicks(world, ticks(20), undefined, () => casts['c6t-b']!.length >= 3);
    const b = casts['c6t-b']!;
    expect(b.length).toBe(3);
    // 재사용 = 10 ÷ 1.3
    expect((b[2]! - b[1]!) * DT).toBeCloseTo(10 / 1.3, 1);

    // 책력이 없으면 10초
    const w2 = moonWorld();
    dummy(w2.world, 300, 0);
    giveSkill(w2.player, 'c6t-b');
    runTicks(w2.world, ticks(25), undefined, () => casts['c6t-b']!.length >= 3);
    const b2 = casts['c6t-b']!;
    expect((b2[2]! - b2[1]!) * DT).toBeCloseTo(10, 1);
  });

  it('절굿공이: 장마다 재주 피해 +8%. 재주의 타격만 세지고 연장의 타격은 그대로다', () => {
    const { world, player } = moonWorld();
    const e = dummy(world, 300, 0);
    giveSkill(player, 'c6t-a');
    let hp = e.hp;
    runTicks(world, ticks(2), undefined, () => casts['c6t-a']!.length >= 1);
    const plain = hp - e.hp;
    expect(plain).toBeGreaterThan(0);
    give(player, 'jeolgutgongi', 3);
    expect(player.stats.get('skillPower')).toBeCloseTo(1.24, 6);
    hp = e.hp;
    runTicks(world, ticks(8), undefined, () => casts['c6t-a']!.length >= 2);
    expect(casts['c6t-a']!.length).toBe(2);
    expect((hp - e.hp) / plain).toBeCloseTo(1.24, 4);
    // 연장의 타격은 재주 피해 배율을 타지 않는다
    expect(weaponHit(player, e, 10, 'moon') / (plain / 10)).toBeCloseTo(10, 4);
  });

  it('달무리: 장마다 범위 +8%. 장판과 패의 범위(ar)가 함께 넓어진다', () => {
    const { player } = moonWorld();
    give(player, 'dalmuri', 2);
    const ctx = playerCtx(player);
    expect(player.stats.get('area')).toBeCloseTo(1.16, 6);
    expect(ar(ctx, 100)).toBeCloseTo(116, 6);
    const z = ctx.zone({ x: 0, y: 0, shape: { kind: 'circle', r: 100 }, visual: 'moon', duration: 1, damage: 0 });
    expect(z.shape.kind === 'circle' ? z.shape.r : 0).toBeCloseTo(116, 6);
  });

  it('달무리: 싸움에서 옥토끼의 원이 넓어져 무리 곁에 떨어져 선 닭까지 덮는다', () => {
    const outlierHit = (cards: number): boolean => {
      const { world, player } = moonWorld();
      giveCard(player, 'oktokki');
      give(player, 'dalmuri', cards);
      // 무리 셋이 한 자리에, 하나는 175~185 떨어져 섰다(둘레 150 밖, 150 × 1.4 = 210 안)
      for (const [x, y] of [
        [300, 0],
        [305, 5],
        [295, -5],
      ] as const)
        dummy(world, x, y);
      const out = dummy(world, 480, 0);
      const hp = out.hp;
      world.combat.time = 11.5;
      moonTicks(world, ticks(1.5));
      return out.hp < hp;
    };
    expect(outlierHit(0)).toBe(false);
    expect(outlierHit(5)).toBe(true);
  });

  it('정화수: 장마다 달 피해 +10%. 다른 기운의 피해는 그대로다', () => {
    const { world, player } = moonWorld();
    const e = dummy(world, 300, 0);
    const moon0 = weaponHit(player, e, 10, 'moon');
    const fire0 = weaponHit(player, e, 10, 'fire');
    give(player, 'jeonghwasu', 2);
    expect(player.stats.get('dmgMoon')).toBeCloseTo(1.2, 6);
    expect(weaponHit(player, e, 10, 'moon') / moon0).toBeCloseTo(1.2, 4);
    expect(weaponHit(player, e, 10, 'fire') / fire0).toBeCloseTo(1, 4);
  });

  it('정화수: 싸움에서 재주가 낸 달 피해도 는다', () => {
    const firstCast = (cards: number): number => {
      const { world, player } = moonWorld();
      give(player, 'jeonghwasu', cards);
      const e = dummy(world, 300, 0);
      giveSkill(player, 'c6t-a');
      const hp = e.hp;
      runTicks(world, ticks(2), undefined, () => casts['c6t-a']!.length >= 1);
      return hp - e.hp;
    };
    expect(firstCast(2) / firstCast(0)).toBeCloseTo(1.2, 4);
  });

  it('공산명월: 재주 피해 +25%, 범위 +15%. 달이 늘 보름이다', () => {
    const { world, player } = moonWorld();
    giveCard(player, 'gongsanmyeongwol');
    expect(player.stats.get('skillPower')).toBeCloseTo(1.25, 6);
    expect(player.stats.get('area')).toBeCloseTo(1.15, 6);
    // 그믐(길목 시간 0)에도 송편은 가득 찬다
    giveCard(player, 'songpyeon');
    runTicks(world, ticks(0.6));
    expect(player.stats.get('damage')).toBeCloseTo(1.12, 6);
  });
});

describe('C6 달 패: 달을 따르는 패', () => {
  it('송편: 차오름만큼 피해가 는다(보름 +12% × 장수, 그믐 0). 길목에 들어서면 그믐부터 다시 센다', () => {
    const { world, player } = moonWorld();
    const e = dummy(world, 300, 0);
    giveCard(player, 'songpyeon');
    world.combat.time = 6; // 반달
    runTicks(world, ticks(0.6));
    expect(player.stats.get('damage')).toBeCloseTo(1.06, 6);
    world.combat.time = 12; // 보름
    runTicks(world, ticks(0.6));
    expect(player.stats.get('damage')).toBeCloseTo(1.12, 6);
    expect(weaponHit(player, e, 10, 'moon')).toBeCloseTo(11.2, 4);
    giveCard(player, 'songpyeon');
    runTicks(world, ticks(0.6));
    expect(player.stats.get('damage')).toBeCloseTo(1.24, 6);
    world.combat.time = 23; // 그믐께
    runTicks(world, ticks(0.6));
    expect(player.stats.get('damage')).toBeCloseTo(1 + 0.24 * (1 / 12), 6);
    // 다음 길목: 보정을 걷고 그믐에서 다시 시작한다
    world.combat.time = 12;
    runTicks(world, ticks(0.6));
    expect(player.stats.get('damage')).toBeCloseTo(1.24, 6);
    world.beginCombat(testSpec({ seed: 9 }));
    expect(player.stats.get('damage')).toBeCloseTo(1, 6);
  });

  it('송편: 보름이 되는 틱에 「보름.」 한마디', () => {
    const { world, player } = moonWorld();
    giveCard(player, 'songpyeon');
    world.combat.time = 11;
    moonTicks(world, ticks(2));
    expect(said(world, '보름.')).toBe(1);
    moonTicks(world, ticks(5));
    expect(said(world, '보름.')).toBe(1);
  });

  it('옥토끼: 보름에 닭이 가장 몰린 곳에 0.7초 전조 뒤 달 피해 70 × 장수와 기절 0.8초', () => {
    const { world, player } = moonWorld();
    giveCard(player, 'oktokki');
    const crowd = [dummy(world, 300, 0), dummy(world, 330, 25), dummy(world, 320, -30)];
    const lone = dummy(world, -420, 0);
    world.combat.time = 11.5;
    const hp0 = crowd.map((e) => e.hp);
    const lone0 = lone.hp;
    moonTicks(world, ticks(0.5) + 2);
    // 보름을 지났다: 달빛 원이 무리 위에 먼저 깔리고, 아직 아무도 맞지 않았다
    const zs = moonZones(world);
    expect(zs.length).toBe(1);
    const z = zs[0]!;
    expect(z.damage).toBeCloseTo(lv(playerCtx(player), 70), 6);
    expect(z.delay).toBeCloseTo(0.7, 6);
    expect(Math.hypot(z.x - 316, z.y)).toBeLessThan(40);
    expect(crowd.map((e) => e.hp)).toEqual(hp0);
    expect(said(world, '보름.')).toBe(1);
    const shakes = fxOf(world, 'shake', (s) => s === 0.3);
    moonTicks(world, ticks(0.8));
    // 떨어졌다: 무리 셋이 맞고 기절했다. 멀리 혼자 선 닭은 그대로다
    for (let i = 0; i < crowd.length; i++) {
      expect(hp0[i]! - crowd[i]!.hp).toBeGreaterThan(0);
      expect(hasStatus(crowd[i]!, 'stun')).toBe(true);
    }
    expect(lone.hp).toBe(lone0);
    expect(hasStatus(lone, 'stun')).toBe(false);
    // 들어간 피해는 같은 세기의 달 타격과 같다
    const control = weaponHit(player, lone, 70, 'moon');
    expect(hp0[0]! - crowd[0]!.hp).toBeCloseTo(control, 4);
    expect(fxOf(world, 'shake', (s) => s === 0.3)).toBe(shakes + 1);
    expect(fxOf(world, 'dust')).toBeGreaterThan(0);
    // 다음 보름까지는 떨어지지 않는다
    moonTicks(world, ticks(10));
    expect(moonZones(world).length).toBe(0);
  });

  it('옥토끼: 장마다 피해 +70, 닭이 없으면 건너뛴다', () => {
    const { world, player } = moonWorld();
    give(player, 'oktokki', 2);
    dummy(world, 200, 0);
    world.combat.time = 11.9;
    moonTicks(world, ticks(0.2));
    expect(moonZones(world)[0]!.damage).toBeCloseTo(140, 6);

    const w2 = moonWorld();
    giveCard(w2.player, 'oktokki');
    w2.world.combat.time = 11.9;
    moonTicks(w2.world, ticks(0.2));
    expect(moonZones(w2.world).length).toBe(0);
    // 닭이 없어도 보름은 보름이다
    expect(said(w2.world, '보름.')).toBe(1);
  });

  it('공산명월을 쥐면 옥토끼가 12초마다 떨어진다', () => {
    const count = (steady: boolean): number => {
      const { world, player } = moonWorld();
      giveCard(player, 'oktokki');
      if (steady) giveCard(player, 'gongsanmyeongwol');
      dummy(world, 200, 0);
      let n = 0;
      const seen = new Set<number>();
      for (let i = 0; i < ticks(25); i++) {
        moonTicks(world, 1);
        for (const z of moonZones(world)) {
          if (seen.has(z.id)) continue;
          seen.add(z.id);
          n++;
        }
      }
      return n;
    };
    expect(count(false)).toBe(1);
    expect(count(true)).toBe(2);
  });

  it('「보름.」은 쥔 달 패 가운데 차례가 가장 앞인 하나만 말한다', () => {
    const { world, player } = moonWorld();
    giveCard(player, 'songpyeon');
    giveCard(player, 'dalmaji');
    giveCard(player, 'oktokki');
    world.combat.time = 11.5;
    moonTicks(world, ticks(1));
    expect(said(world, '보름.')).toBe(1);
  });
});

describe('C6 달 패: 재주를 돌리는 패', () => {
  it('달도 차면 기운다: 대장닭을 잡으면 재주와 고유 재주의 재사용이 1.5초 × 장수 준다', () => {
    const { world, player } = moonWorld();
    give(player, 'daldochamyeon', 2);
    const flockMembers = spawnTestFlock(world, [{ enemy: 'amtak', count: 1 }, { enemy: 'byeongari', count: 3 }], 300, 0);
    for (const e of flockMembers) holdStill(e);
    const leader = flockMembers[0]!;
    expect(leader.leader).toBe(true);
    giveSkill(player, 'c6t-b');
    runTicks(world, ticks(2), undefined, () => casts['c6t-b']!.length >= 1);
    runTicks(world, 1);
    player.activeCd = 20;
    const cd0 = skill(player, 'c6t-b').cd;
    const rings = fxOf(world, 'ring', (s) => s === 30);
    playerCtx(player).hit(leader, { damage: 1e7 });
    runTicks(world, 1);
    expect(leader.dead).toBe(true);
    expect(skill(player, 'c6t-b').cd).toBeCloseTo(cd0 - 3 - DT, 3);
    expect(player.activeCd).toBeCloseTo(20 - 3 - DT, 3);
    expect(fxOf(world, 'ring', (s) => s === 30)).toBe(rings + 1);
    // 대장이 아닌 닭을 잡으면 아무 일도 없다
    const cd1 = skill(player, 'c6t-b').cd;
    playerCtx(player).hit(flockMembers[1]!, { damage: 1e7 });
    runTicks(world, 1);
    expect(skill(player, 'c6t-b').cd).toBeCloseTo(cd1 - DT, 3);
  });

  it('낮달: 거짓 새벽에 받는 피해 -50% (장마다 -15% 더). 다른 피해는 그대로다', () => {
    const dawnLoss = (cards: number): number => {
      const { world, player } = moonWorld();
      give(player, 'natdal', cards);
      const hp = player.hp;
      dawnBreaks(world);
      return hp - player.hp;
    };
    expect(dawnLoss(0)).toBeCloseTo(25, 6);
    expect(dawnLoss(1)).toBeCloseTo(12.5, 6);
    expect(dawnLoss(3)).toBeCloseTo(5, 6);
    const { world, player } = moonWorld();
    give(player, 'natdal', 3);
    const hp = player.hp;
    hurtPlayer(world, player as SimPlayer, 10, -1, null, 0, 0, null, true, 'touch');
    expect(hp - player.hp).toBeCloseTo(10, 6);
  });

  it('낮달: 울음닭이 끝까지 울어 퍼진 거짓 새벽 고리도 덜 아프다', () => {
    const ringLoss = (cards: number): number => {
      const { world, player } = makeTestWorld();
      give(player, 'natdal', cards);
      // 울음닭을 제자리에 세운다(울음은 그대로 운다). 몸으로 부딪치지 않게 250 떨어뜨린다
      const e = spawnTestEnemy(world, 'ureumdak', 250, 0) as SimEnemy;
      e.baseSpeed = 0;
      const hp = player.hp;
      let rose = false;
      runTicks(world, ticks(15), undefined, () => {
        if (e.crow > 0) rose = true;
        return rose && e.crow === 0;
      });
      expect(rose).toBe(true);
      // 고리가 퍼져 밤손님에게 닿을 때까지
      runTicks(world, ticks(0.8));
      return hp - player.hp;
    };
    const plain = ringLoss(0);
    expect(plain).toBeGreaterThan(0);
    expect(ringLoss(1) / plain).toBeCloseTo(0.5, 6);
    expect(ringLoss(3) / plain).toBeCloseTo(0.2, 6);
  });

  it('새벽달: 우는 닭이 있으면 재주의 재사용이 (1 + 장수)배로 흐른다. 고유 재주는 빼고', () => {
    const flow = (cards: number, crier: boolean): { skill: number; active: number } => {
      const { world, player } = moonWorld();
      give(player, 'saebyeokdal', cards);
      giveSkill(player, 'c6t-b');
      const e = crier ? spawnTestEnemy(world, 'ureumdak', 320, 0) : dummy(world, 320, 0);
      runTicks(world, ticks(2), undefined, () => casts['c6t-b']!.length >= 1);
      if (crier) {
        runTicks(world, ticks(20), undefined, () => e.crow > 0);
        expect(e.crow).toBeGreaterThan(0);
      }
      // 우는 닭 찾기는 0.1초마다
      runTicks(world, ticks(0.15));
      player.activeCd = 20;
      const s0 = skill(player, 'c6t-b').cd;
      runTicks(world, ticks(0.5));
      if (crier) expect(e.crow).toBeGreaterThan(0);
      return { skill: s0 - skill(player, 'c6t-b').cd, active: 20 - player.activeCd };
    };
    const calm = flow(1, false);
    expect(calm.skill).toBeCloseTo(0.5, 3);
    const one = flow(1, true);
    expect(one.skill).toBeCloseTo(1.0, 3);
    expect(one.active).toBeCloseTo(0.5, 3);
    const two = flow(2, true);
    expect(two.skill).toBeCloseTo(1.5, 3);
  });

  it('달맞이: 보름 앞뒤 3초에 나간 재주는 다음 틱에 한 번 더 나간다. 메아리의 메아리는 없다', () => {
    const run = (cards: number, t: number, skills: string[], sec = 2): number[][] => {
      const { world, player } = moonWorld();
      give(player, 'dalmaji', cards);
      dummy(world, 300, 0);
      world.combat.time = t;
      for (const id of skills) giveSkill(player, id);
      moonTicks(world, ticks(sec));
      return skills.map((id) => [...casts[id]!]);
    };
    // 밝을 때(보름 1.2초 전): 두 번, 이어진 틱에
    const [bright] = run(1, 10, ['c6t-b']);
    expect(bright!.length).toBe(2);
    expect(bright![1]! - bright![0]!).toBe(1);
    // 그믐께: 한 번
    expect(run(1, 0, ['c6t-b'])[0]!.length).toBe(1);
    // 보름 4초 뒤: 한 장이면 창 밖, 두 장이면 창 안(앞뒤 4.5초)
    expect(run(1, 15.2, ['c6t-b'])[0]!.length).toBe(1);
    expect(run(2, 15.2, ['c6t-b'])[0]!.length).toBe(2);
    // 같은 틱에 나간 두 재주는 저마다 한 번씩만 메아리친다(밝은 동안 번갈아 끝없이 돌지 않는다)
    const both = run(1, 10, ['c6t-a', 'c6t-b'], 4.5);
    expect(both.map((c) => c.length)).toEqual([2, 2]);
    // 공산명월: 늘 밝다
    const { world, player } = moonWorld();
    giveCard(player, 'dalmaji');
    giveCard(player, 'gongsanmyeongwol');
    dummy(world, 300, 0);
    giveSkill(player, 'c6t-b');
    moonTicks(world, ticks(2));
    expect(casts['c6t-b']!.length).toBe(2);
  });

  it('굿판: 고유 재주를 쓰면 재주가 전부 그 자리에서 돌아와 한꺼번에 나간다. 고유 재주는 돌아오지 않는다', () => {
    const { world, player } = moonWorld();
    giveCard(player, 'gutpan');
    dummy(world, 300, 0);
    giveSkill(player, 'c6t-a');
    giveSkill(player, 'c6t-b');
    runTicks(world, ticks(2), undefined, () => casts['c6t-a']!.length >= 1 && casts['c6t-b']!.length >= 1);
    runTicks(world, ticks(1));
    expect(casts['c6t-a']!.length).toBe(1);
    expect(casts['c6t-b']!.length).toBe(1);
    const rings = fxOf(world, 'ring', (s) => s === 120);
    const gongs = world.fx.filter((f) => f.kind === 'sfx' && f.str === 'jing_soft').length;
    runTicks(world, 1, { skill: true });
    expect(actives).toBe(1);
    runTicks(world, 2);
    expect(casts['c6t-a']!.length).toBe(2);
    expect(casts['c6t-b']!.length).toBe(2);
    // 두 재주가 같은 틱에 나갔다
    expect(casts['c6t-a']![1]).toBe(casts['c6t-b']![1]);
    expect(player.activeCd).toBeGreaterThan(29);
    expect(fxOf(world, 'ring', (s) => s === 120)).toBe(rings + 1);
    expect(world.fx.filter((f) => f.kind === 'sfx' && f.str === 'jing_soft').length).toBe(gongs + 1);
    // 한 장이면 재주 피해는 그대로다
    expect(player.stats.get('skillPower')).toBeCloseTo(1, 6);
  });

  it('굿판 2장: 4초 동안 재주 피해 +30%', () => {
    const { world, player } = moonWorld();
    give(player, 'gutpan', 2);
    dummy(world, 300, 0);
    runTicks(world, 1, { skill: true });
    expect(player.stats.get('skillPower')).toBeCloseTo(1.3, 6);
    runTicks(world, ticks(3.8));
    expect(player.stats.get('skillPower')).toBeCloseTo(1.3, 6);
    runTicks(world, ticks(0.4));
    expect(player.stats.get('skillPower')).toBeCloseTo(1, 6);
  });
});

describe('C6 달 패: 정의', () => {
  const IDS = ['chaengnyeok', 'jeolgutgongi', 'dalmuri', 'jeonghwasu', 'songpyeon', 'oktokki', 'daldochamyeon', 'natdal', 'saebyeokdal', 'dalmaji', 'gutpan', 'gongsanmyeongwol'];

  it('12장 모두 달 기운이고 급과 잠금이 설계서대로다', () => {
    const rank = Object.fromEntries(IDS.map((id) => [id, Cards.get(id).rank]));
    expect(rank).toEqual({
      chaengnyeok: 'pi',
      jeolgutgongi: 'pi',
      dalmuri: 'pi',
      jeonghwasu: 'pi',
      songpyeon: 'pi',
      oktokki: 'tti',
      daldochamyeon: 'tti',
      natdal: 'tti',
      saebyeokdal: 'tti',
      dalmaji: 'kkut',
      gutpan: 'kkut',
      gongsanmyeongwol: 'gwang',
    });
    for (const id of IDS) {
      const c = Cards.get(id);
      expect(c.suit).toBe('moon');
      expect(c.icon.tint).toBe(P.moon);
    }
    const locked = IDS.filter((id) => Cards.get(id).unlock !== undefined).map((id) => [id, Cards.get(id).unlock]);
    expect(locked).toEqual([
      ['natdal', 'ach.samgyeong'],
      ['gutpan', 'ach.gutpan'],
    ]);
    for (const [, ach] of locked) expect(Achievements.find(ach!)).toBeTruthy();
  });
});

describe('C6 달 패: 진짜 싸움과 본보기 콘텐츠 위에서 함께', () => {
  it('연출가가 도는 싸움: 달이 저절로 차서 송편이 오르고, 12초에 옥토끼가 몰려든 닭 위에 떨어진다', () => {
    const { world, player } = makeTestWorld({ idle: false, seed: 3 });
    giveCard(player, 'oktokki');
    giveCard(player, 'songpyeon');
    runTicks(world, ticks(10), undefined, () => world.combat.time >= 6);
    expect(player.stats.get('damage')).toBeCloseTo(1.06, 2);
    runTicks(world, ticks(10), undefined, () => world.combat.time >= 11.95);
    expect(moonZones(world).length).toBe(0);
    runTicks(world, ticks(1), undefined, () => world.combat.time >= 12.1);
    const zs = moonZones(world);
    expect(zs.length).toBe(1);
    // 옥토끼가 송편보다 차례가 앞이라 「보름.」은 한 번이다
    expect(said(world, '보름.')).toBe(1);
    const z = zs[0]!;
    const under = world.enemies.filter((e) => !e.dead && Math.hypot(e.x - z.x, e.y - z.y) < 150);
    expect(under.length).toBeGreaterThanOrEqual(3);
    const hp = under.map((e) => e.hp);
    runTicks(world, ticks(1), undefined, () => world.combat.time >= 12.75);
    under.forEach((e, i) => expect(e.dead || e.hp < hp[i]! || hasStatus(e, 'stun')).toBe(true));
    expect(player.stats.get('damage')).toBeGreaterThan(1.11);
  });

  it('족제비의 쥐불놀이와 고유 재주: 굿판이 깡통을 다시 돌리고, 공산명월 아래 달맞이가 한 번씩 더 돌린다', () => {
    const cans = (cards: string[]): number[] => {
      const { world, player } = makeTestWorld();
      expect(player.skills.map((s) => s.defId)).toEqual(['jwibulnori']);
      for (const id of cards) giveCard(player, id);
      dummy(world, 260, 0);
      const seen = new Set<number>();
      const at: number[] = [];
      const step = (n: number, inp?: Partial<InputFrame>): void => {
        for (let i = 0; i < n; i++) {
          runTicks(world, 1, i === 0 ? inp : undefined);
          for (const p of world.projectiles) {
            if (p.team !== 0 || p.defId !== 'p.firecan' || seen.has(p.id)) continue;
            seen.add(p.id);
            at.push(world.tick);
          }
        }
      };
      step(ticks(1));
      const t0 = world.tick;
      step(ticks(2), { skill: true });
      // 고유 재주를 누른 뒤의 깡통만 t0 기준 틱으로 돌려준다
      return at.map((t) => t - t0);
    };
    // 굿판이 없으면 고유 재주를 눌러도 깡통은 나오지 않는다
    expect(cans([]).filter((t) => t > 0)).toEqual([]);
    // 굿판: 누른 다음 틱에 한 번
    expect(cans(['gutpan']).filter((t) => t > 0)).toEqual([2]);
    // 달맞이 + 공산명월: 처음 한 번과 고유 재주 뒤 한 번이 저마다 이어진 틱에 두 번씩. 그 뒤로 더 돌지 않는다
    const both = cans(['gutpan', 'dalmaji', 'gongsanmyeongwol']);
    expect(both.filter((t) => t <= 0).length).toBe(2);
    expect(both.filter((t) => t > 0)).toEqual([2, 3]);
  });

  it('옥토끼가 대장닭을 쓰러뜨리면 달도 차면 기운다가 쥐불놀이와 고유 재주를 3초씩 돌려준다', () => {
    const left = (cards: string[]): { skill: number; active: number; leaderDead: boolean } => {
      const { world, player } = makeTestWorld();
      for (const id of cards) giveCard(player, id);
      // 달 3장이면 팔땡이 선다. 재주 재사용 가속이 두 판의 차이에 끼지 않게 족보의 보정은 걷는다
      noSetMods(player);
      const members = [...spawnTestFlock(world, [{ enemy: 'amtak', count: 1 }, { enemy: 'byeongari', count: 4 }], 300, 0)];
      for (const e of members) holdStill(e);
      runTicks(world, ticks(0.5));
      player.activeCd = 10;
      world.combat.time = 11.5;
      moonTicks(world, ticks(1.4));
      return { skill: skill(player, 'jwibulnori').cd, active: player.activeCd, leaderDead: members[0]!.dead };
    };
    const only = left(['oktokki']);
    const both = left(['oktokki', 'daldochamyeon', 'daldochamyeon']);
    expect(only.leaderDead).toBe(true);
    expect(both.leaderDead).toBe(true);
    expect(only.skill - both.skill).toBeCloseTo(3, 3);
    expect(only.active - both.active).toBeCloseTo(3, 3);
  });
});
