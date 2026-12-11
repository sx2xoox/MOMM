/**
 * A2 시작 연장 8 과 그 탄 (docs/plan/arsenal.md §5 · §6). 연장마다 작은 싸움을 세워 설계서가 적은 동작이 실제로 나는지 본다.
 * 밤손님은 다른 묶음이 고쳐 쓰는 중이라, 버릇 없는 시험용 밤손님과 과녁 닭을 여기서 따로 세운다(id 는 'a2t.').
 * 피해는 world.fx 의 'hit' 연출(n = 들어간 피해, id = 맞은 닭)로 한 대씩 읽는다. 지속 피해(화상 · 중독)는 s = 0.5 라 따로 갈린다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import type { InputFrame } from '@/input/types';
import type { ChickenLook } from '@/render/look';
import { P } from '@/render/palette';
import { defineCharacter, defineEnemy, defineSkill, Weapons } from '@/sim/registry';
import {
  awakenWeapon,
  chargeShot,
  countFx,
  enemyCtx,
  giveCard,
  giveSkill,
  holdStill,
  makeTestWorld,
  playerCtx,
  runTicks,
  spawnTestEnemy,
  spawnTestFlock,
  swapWeapon,
  upgradeWeapon,
} from '@/sim/testkit';
import type { TestLog } from '@/sim/testkit';
import type { Enemy, Player, Projectile, Zone } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';
import { botInputs } from '../../tools/bot/bot';
import { makeRig } from '../net/rig';

// ── 시험용 밤손님 · 재주 · 닭 ─────────────────────────────────────────────
const T = (ko: string): { ko: string } => ({ ko });
const LOOK: ChickenLook = { body: 'hen', size: 28, palette: { body: '#c8b79a' } };
const ICON = { motif: 'question' };

defineCharacter({
  id: 'a2t.char',
  name: T('시험 손님'),
  epithet: T('시험용'),
  blurb: [T('시험한다.')],
  rig: 'jokjebi',
  base: { maxHp: 5000, moveSpeed: 200, critChance: 0 },
  weapon: 'saechong',
  passive: { name: T('없음'), desc: T('없다.') },
  active: { name: T('없음'), desc: T('없다.'), cooldown: 99, icon: ICON, cast() {} },
  dash: { dist: 160, time: 0.2, iframes: 0.3, cooldown: 1, charges: 2 },
});

/** 1초마다 나가기만 하는 재주(여우구슬 각성 · 2단계 시험용) */
defineSkill({
  id: 'a2t.tick',
  name: T('똑딱'),
  desc: T('나가기만 한다.'),
  element: 'phys',
  icon: ICON,
  cooldown: 1,
  levels: [{ desc: T('둘') }, { desc: T('셋') }, { desc: T('넷') }, { desc: T('다섯') }],
  cast() {},
});

const BASE = { blurb: T('시험용 닭이다.'), look: LOOK, radius: 12, xp: 1, speed: 0, touch: 0, move: { kind: 'static' as const } };
/** 밀리지 않는 과녁 */
defineEnemy({ ...BASE, id: 'a2t.post', name: T('말뚝'), tier: 'grunt', hp: 100, mass: 1000 });
/** 잘 밀리는 과녁 */
defineEnemy({ ...BASE, id: 'a2t.dummy', name: T('허수'), tier: 'grunt', hp: 100, mass: 1 });

// ── 도우미 ────────────────────────────────────────────────────────────────
/** 그 연장을 든 시험 세상. 먼 구석에 닻 과녁 하나를 세워 두어 싸움이 끝나지 않게 한다 */
function arm(weaponId: string, level = 1, awake = false): { world: World; player: Player } {
  const { world, player } = makeTestWorld({ charId: 'a2t.char', weaponId });
  for (let i = 1; i < level; i++) upgradeWeapon(player);
  if (awake) player.weapon.awakened = true;
  post(world, -700, -480);
  runTicks(world, 20);
  world.fx.length = 0;
  return { world, player };
}

function post(world: World, x: number, y: number, hpMul = 1000): Enemy {
  const e = spawnTestEnemy(world, 'a2t.post', x, y, { hpMul });
  holdStill(e);
  return e;
}

function dummy(world: World, x: number, y: number, hpMul = 1000): Enemy {
  const e = spawnTestEnemy(world, 'a2t.dummy', x, y, { hpMul });
  holdStill(e);
  return e;
}

/** 손을 떼고 연장이 쏠 수 있을 때까지 기다린다 */
function ready(world: World, player: Player): void {
  runTicks(world, 600, { fire: false }, () => player.weapon.cd <= 0);
}

/** 쏠 수 있을 때 한 틱 누른다. 새로 나간 밤손님의 탄을 돌려준다 */
function pull(world: World, player: Player, aim = 0, aimDist = 200): Projectile[] {
  ready(world, player);
  const before = new Set(world.projectiles.map((p) => p.id));
  runTicks(world, 1, { fire: true, aim, aimDist });
  return world.projectiles.filter((p) => p.team === 0 && !before.has(p.id));
}

/** 손을 뗀 채 흘려보낸다 */
function idle(world: World, seconds: number, aim = 0, aimDist = 200): void {
  runTicks(world, Math.round(seconds / DT), { fire: false, aim, aimDist });
}

/** 그 닭에게 들어간 바로 맞은 피해들(지속 피해는 빼고), 들어간 차례대로 */
function hits(world: World, e: Enemy): number[] {
  return world.fx.filter((f) => (f.kind === 'hit' || f.kind === 'crit') && f.id === e.id && f.s === undefined).map((f) => f.n ?? 0);
}

const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);
const live = (world: World, id: string): Projectile[] => world.projectiles.filter((p) => !p.dead && p.defId === id);
const zonesOf = (world: World, visual: string): Zone[] => world.zones.filter((z) => !z.dead && z.visual === visual);
const radiusOf = (z: Zone): number => (z.shape.kind === 'circle' ? z.shape.r : -1);
const sfx = (world: World, name: string): number => world.fx.filter((f) => f.kind === 'sfx' && f.str === name).length;
const stacksOf = (e: Enemy): number => {
  const s = e.statuses.poison;
  return s !== undefined && s.t > 0 ? s.stacks : 0;
};
const has = (e: Enemy, id: 'burn' | 'curse' | 'stun' | 'poison'): boolean => {
  const s = e.statuses[id];
  return s !== undefined && s.t > 0;
};

// ── 각성 열쇠 ─────────────────────────────────────────────────────────────
describe('A2 시작 연장: 각성 열쇠', () => {
  const KEYS: Array<[string, string]> = [
    ['saechong', 'janggu'],
    ['hwal', 'solgae'],
    ['ttakchong', 'hwayak'],
    ['buk', 'pungbibaksan'],
    ['meokmul', 'sal'],
    ['dambaetdae', 'sseogeundalgyal'],
    ['yeouguseul', 'dalmaji'],
    ['deungjan', 'deungjanmit'],
  ];
  it.each(KEYS)('%s 는 5단계에 %s 패를 쥐면 각성한다', (weaponId, key) => {
    expect(Weapons.get(weaponId).awaken?.requires).toBe(key);
    const { player } = arm(weaponId, 5);
    expect(awakenWeapon(player)).toBe(false);
    giveCard(player, key);
    expect(awakenWeapon(player)).toBe(true);
    expect(player.weapon.awakened).toBe(true);
  });
});

// ── 새총 ─────────────────────────────────────────────────────────────────
describe('새총', () => {
  it('1단계: 곧고 빠른 조약돌 한 알. 피해 7 · 빠르기 640 · 사거리 520, 맞힌 닭에서 멈춘다', () => {
    const { world, player } = arm('saechong');
    const a = post(world, 150, 0);
    const b = post(world, 220, 0);
    const shot = pull(world, player);
    expect(shot.map((p) => p.defId)).toEqual(['p.pebble']);
    expect(shot[0]!.damage).toBeCloseTo(7);
    expect(shot[0]!.speed).toBeCloseTo(640);
    expect((shot[0]!.life + shot[0]!.age) * shot[0]!.speed).toBeCloseTo(520, 0);
    idle(world, 0.6);
    expect(hits(world, a)).toEqual([7]);
    expect(hits(world, b)).toEqual([]);
    // 1초에 3.2발
    world.fx.length = 0;
    const s0 = player.weapon.shots;
    runTicks(world, 120, { fire: true, aim: 0 });
    expect(player.weapon.shots - s0).toBeGreaterThanOrEqual(6);
    expect(player.weapon.shots - s0).toBeLessThanOrEqual(7);
  });

  it('2단계: 조약돌이 닭 하나를 꿰뚫는다. 피해 8', () => {
    const { world, player } = arm('saechong', 2);
    const line = [150, 220, 290].map((x) => post(world, x, 0));
    pull(world, player);
    idle(world, 0.6);
    expect(line.map((e) => hits(world, e))).toEqual([[8], [8], []]);
  });

  it('3단계: 세 번째 발마다 두 알이 나란히 나간다', () => {
    const { world, player } = arm('saechong', 3);
    const counts = [1, 2, 3, 4, 5, 6].map(() => pull(world, player).filter((p) => p.defId === 'p.pebble').length);
    expect(counts).toEqual([1, 1, 2, 1, 1, 2]);
  });

  it('4단계: 같은 닭을 거푸 맞히면 탄마다 +10%, 셋째부터 +30% 로 굳는다. 딴 닭을 맞히면 처음부터', () => {
    const streak = (level: number): number[][] => {
      const { world, player } = arm('saechong', level);
      const a = post(world, 150, 0);
      const b = post(world, 0, 150);
      const ctx = playerCtx(player);
      const at = (e: Enemy): number => {
        world.fx.length = 0;
        ctx.shoot({ proj: 'p.pebble', x: player.x, y: player.y, angle: Math.atan2(e.y - player.y, e.x - player.x), speed: 640, damage: 10, range: 520, args: [0, 0] });
        idle(world, 0.5);
        return sum(hits(world, e));
      };
      return [[a, a, a, a, a].map(at), [b, a].map(at)];
    };
    const [same, other] = streak(4);
    expect(same.map((x) => Math.round(x * 100) / 100)).toEqual([10, 11, 12, 13, 13]);
    expect(other).toEqual([10, 10]);
    // 3단계에서는 거푸 맞혀도 그대로다
    expect(streak(3)[0]).toEqual([10, 10, 10, 10, 10]);
  });

  it('4단계: 꿰뚫는 조약돌은 첫 닭만 센다', () => {
    const { world, player } = arm('saechong', 4);
    const a = post(world, 150, 0);
    const b = post(world, 220, 0);
    for (let i = 0; i < 2; i++) {
      pull(world, player);
      idle(world, 0.5);
    }
    // 둘째 발: a 는 거푸 맞아 +10%(덤은 따로 한 대로 들어간다), b 는 센 적이 없어 그대로
    expect(hits(world, a)).toEqual([8, 8, expect.closeTo(0.8, 6)]);
    expect(hits(world, b)).toEqual([8, 8]);
  });

  it('5단계: 피해 9 · 빠르기 760, 벽에 한 번 튕긴다', () => {
    const { world, player } = arm('saechong', 5);
    (player as { x: number }).x = -world.arena.w / 2 + 90;
    const [p] = pull(world, player, Math.PI);
    expect(p!.damage).toBeCloseTo(9);
    expect(p!.speed).toBeCloseTo(760);
    expect(p!.bounce).toBe(1);
    runTicks(world, 20, {}, () => p!.dead || Math.cos(p!.angle) > 0.9);
    expect(p!.dead).toBe(false);
    expect(Math.cos(p!.angle)).toBeGreaterThan(0.9);
    expect(p!.bounce).toBe(0);
  });

  it('각성(장단 새총): 네 번째 발은 굵은 돌. 피해 ×3.4 · 크기 ×1.8 · 넷을 더 꿰뚫고 기절시킨다', () => {
    const { world, player } = arm('saechong', 5, true);
    // 탄은 풀에서 다시 쓰이므로 쏜 그 자리에서 값을 베껴 둔다
    const shots = [1, 2, 3, 4].map(() => pull(world, player, -1).map((p) => ({ damage: p.damage, radius: p.radius, pierce: p.pierce, args: [...p.args] })));
    for (const s of shots.slice(0, 3)) for (const p of s) expect(p.damage).toBeCloseTo(9);
    expect(countFx(world, 'shake')).toBe(1);
    const [big] = shots[3]!;
    expect(big!.damage).toBeCloseTo(9 * 3.4);
    expect(big!.radius).toBeCloseTo(5 * 1.8);
    expect(big!.pierce).toBe(5);
    expect(big!.args[1]).toBe(1);
    // 굵은 돌이 닭을 기절시킨다
    const { world: w2, player: p2 } = arm('saechong', 5, true);
    const e = post(w2, 160, 0);
    for (let i = 0; i < 3; i++) pull(w2, p2, -1);
    idle(w2, 0.3);
    pull(w2, p2, 0);
    runTicks(w2, 30, {}, () => has(e, 'stun'));
    expect(has(e, 'stun')).toBe(true);
    expect(hits(w2, e)).toContain(9 * 3.4);
  });
});

// ── 활 ───────────────────────────────────────────────────────────────────
describe('활', () => {
  it('1단계: 살짝 놓으면 11.3 에 꿰뚫지 못하고, 다 모으면 30 에 닭 둘을 꿰뚫는다. 덜 모으면 가깝다', () => {
    const { world, player } = arm('hwal');
    const [tap] = chargeShot(world, player, 0);
    expect(tap!.defId).toBe('p.arrow');
    expect(tap!.damage).toBeCloseTo(8 + 22 * 0.15);
    expect(tap!.pierce).toBe(0);
    expect((tap!.life + tap!.age) * tap!.speed).toBeCloseTo(380 + 340 * 0.15, 0);
    const [full] = chargeShot(world, player, 1.3);
    expect(full!.damage).toBeCloseTo(30);
    expect(full!.pierce).toBe(2);
    expect(full!.speed).toBeCloseTo(1000);
    expect((full!.life + full!.age) * full!.speed).toBeCloseTo(720, 0);
  });

  it('다 모인 틱에 한 번 번쩍이고 작게 운다', () => {
    const { world, player } = arm('hwal');
    runTicks(world, 47, { fire: true, aim: 0 });
    expect(sfx(world, 'buk_tak')).toBe(0);
    runTicks(world, 60, { fire: true, aim: 0 });
    expect(sfx(world, 'buk_tak')).toBe(1);
    expect(countFx(world, 'spark')).toBe(1);
    expect(player.weapon.charge).toBe(1);
  });

  it('2단계: 다 모은 화살이 닭 넷을 꿰뚫는다(피해 34). 덜 모은 것도 그 비율로 자란다', () => {
    const { world, player } = arm('hwal', 2);
    const [tap] = chargeShot(world, player, 0);
    expect(tap!.damage).toBeCloseTo((34 * (8 + 22 * 0.15)) / 30);
    const [full] = chargeShot(world, player, 1.3);
    expect(full!.damage).toBeCloseTo(34);
    expect(full!.pierce).toBe(4);
  });

  it('3단계: 꿰뚫을 때마다 화살이 ×1.2 씩 아파진다(네 번까지)', () => {
    const { world, player } = arm('hwal', 3);
    const line = [140, 190, 240, 290, 340, 390].map((x) => post(world, x, 0));
    chargeShot(world, player, 1.3);
    idle(world, 0.6);
    const got = line.map((e) => sum(hits(world, e)));
    expect(got[0]).toBeCloseTo(40);
    expect(got[1]).toBeCloseTo(48);
    expect(got[2]).toBeCloseTo(57.6);
    expect(got[3]).toBeCloseTo(69.12);
    expect(got[4]).toBeCloseTo(82.944);
    // 넷을 꿰뚫고 다섯째에서 멈춘다
    expect(got[5]).toBe(0);
  });

  it('4단계: 다 모인 순간(0.2초 안)에 놓으면 ×1.3, 늦게 놓으면 그대로', () => {
    const { world, player } = arm('hwal', 4);
    const flashes = countFx(world, 'flash');
    const [timed] = chargeShot(world, player, 0.85);
    expect(timed!.damage).toBeCloseTo(40 * 1.3);
    expect(countFx(world, 'flash')).toBe(flashes + 1);
    expect(sfx(world, 'hit_hard')).toBe(1);
    const [late] = chargeShot(world, player, 1.3);
    expect(late!.damage).toBeCloseTo(40);
    const [half] = chargeShot(world, player, 0.4);
    expect(half!.damage).toBeLessThan(40 * 0.8);
  });

  it('5단계: 다 모은 화살은 끝까지 다 꿰뚫고(피해 50) 920 을 난다', () => {
    const { world, player } = arm('hwal', 5);
    const [full] = chargeShot(world, player, 1.3);
    expect(full!.damage).toBeCloseTo(50);
    expect(full!.pierce).toBeGreaterThanOrEqual(99);
    expect((full!.life + full!.age) * full!.speed).toBeCloseTo(920, 0);
    const [timed] = chargeShot(world, player, 0.85);
    expect(timed!.damage).toBeCloseTo(65);
  });

  it('각성(솔개 활): 다 모은 화살은 멀리 날수록 굵어지고 덤 피해가 붙는다(+15% / 100, 끝 +90%)', () => {
    const { world, player } = arm('hwal', 5, true);
    const near = post(world, 90, 0);
    const far = post(world, -560, 0);
    const [a] = chargeShot(world, player, 1.3, 0);
    expect(a!.args[1]).toBe(1);
    const r0 = a!.radius;
    idle(world, 0.5);
    const [b] = chargeShot(world, player, 1.3, Math.PI);
    runTicks(world, 60, { fire: false, aim: Math.PI }, () => b!.dead || b!.age * b!.speed > 600);
    expect(b!.dead).toBe(false);
    expect(b!.radius).toBeGreaterThan(r0 * 1.9);
    idle(world, 0.4);
    const n = sum(hits(world, near));
    const f = sum(hits(world, far));
    // 가까운 닭: 거의 덤이 없다. 먼 닭: +60% 넘게
    expect(n).toBeGreaterThan(50);
    expect(n).toBeLessThan(50 * 1.2);
    expect(f).toBeGreaterThan(50 * 1.6);
    expect(f).toBeLessThanOrEqual(50 * 1.9 + 1e-6);
    // 덜 모은 화살에는 붙지 않는다
    const [tap] = chargeShot(world, player, 0);
    expect(tap!.args[1]).toBe(0);
  });
});

// ── 딱총 ─────────────────────────────────────────────────────────────────
describe('딱총', () => {
  it('1단계: 한 번 당기면 알 6 개가 0.56 rad 부채꼴로 퍼진다. 알마다 피해 4, 사거리 230', () => {
    const { world, player } = arm('ttakchong');
    const e = post(world, 70, 0);
    const shot = pull(world, player);
    expect(shot).toHaveLength(6);
    for (const p of shot) {
      expect(p.defId).toBe('p.cap');
      expect(p.damage).toBeCloseTo(4);
      expect(Math.abs(p.angle)).toBeLessThanOrEqual(0.28 + 0.05 + 1e-9);
      expect((p.life + p.age) * p.speed).toBeCloseTo(230, 0);
    }
    expect(countFx(world, 'shake')).toBe(1);
    idle(world, 0.4);
    const got = hits(world, e);
    expect(got.length).toBeGreaterThanOrEqual(3);
    for (const x of got) expect(x).toBeCloseTo(4);
  });

  it('2단계: 100 안에서 맞히면 덤 +25% 와 더 센 밀어내기', () => {
    const shotAt = (x: number, level: number): { dmg: number; moved: number } => {
      const { world, player } = arm('ttakchong', level);
      const e = dummy(world, x, 0);
      const x0 = e.x;
      playerCtx(player).shoot({ proj: 'p.cap', x: player.x, y: player.y, angle: 0, speed: 700, damage: 4, range: 230, knockback: 110, args: [level, 0] });
      idle(world, 0.6);
      return { dmg: sum(hits(world, e)), moved: e.x - x0 };
    };
    const close = shotAt(60, 2);
    const far = shotAt(180, 2);
    const plain = shotAt(60, 1);
    expect(close.dmg).toBeCloseTo(5);
    expect(far.dmg).toBeCloseTo(4);
    expect(plain.dmg).toBeCloseTo(4);
    expect(close.moved).toBeGreaterThan(plain.moved * 1.5);
  });

  it('3단계: 한 번에 8알', () => {
    const { world, player } = arm('ttakchong', 3);
    expect(pull(world, player).filter((p) => p.defId === 'p.cap')).toHaveLength(8);
  });

  it('4단계: 닭을 쓰러뜨린 알은 뚫고 나간다', () => {
    const through = (level: number): number => {
      const { world, player } = arm('ttakchong', level);
      const weak = post(world, 60, 0, 0.01);
      const back = post(world, 120, 0);
      playerCtx(player).shoot({ proj: 'p.cap', x: player.x, y: player.y, angle: 0, speed: 700, damage: 4, range: 230, args: [level, 0] });
      idle(world, 0.5);
      expect(weak.dead).toBe(true);
      return sum(hits(world, back));
    };
    expect(through(4)).toBeGreaterThan(0);
    expect(through(3)).toBe(0);
  });

  it('5단계: 한 번 당기면 0.14초 뒤 5알이 한 번 더 터진다. 발사 횟수에는 넣지 않는다', () => {
    const { world, player } = arm('ttakchong', 5);
    const first = pull(world, player);
    expect(first).toHaveLength(8);
    const before = new Set(world.projectiles.map((p) => p.id));
    runTicks(world, Math.round(0.14 / DT) - 2, { fire: false });
    expect(world.projectiles.filter((p) => !before.has(p.id))).toHaveLength(0);
    runTicks(world, 4, { fire: false });
    const again = world.projectiles.filter((p) => !before.has(p.id) && p.defId === 'p.cap');
    expect(again).toHaveLength(5);
    expect(player.weapon.shots).toBe(1);
    // 엔진의 발사음 하나 + 두 번째 터짐의 소리 하나
    expect(sfx(world, 'ttakchong')).toBe(2);
  });

  it('각성(화약 딱총): 알이 사라지는 자리마다 터지며 불을 붙인다', () => {
    const { world, player } = arm('ttakchong', 5, true);
    // 닭을 조금 비껴 세워 몇 알은 맞고 몇 알은 사거리 끝까지 간다
    const e = post(world, 70, 18);
    pull(world, player);
    idle(world, 0.6);
    // 알 열셋(8 + 0.14초 뒤 5)이 저마다 한 번 터진다: 푸른 고리 하나씩, 바닥에 그을음은 남기지 않는다
    const blasts = world.fx.filter((f) => f.kind === 'ring' && f.c === P.wisp);
    expect(blasts).toHaveLength(13);
    for (const b of blasts) expect(b.s).toBeCloseTo(38);
    expect(countFx(world, 'explode')).toBe(0);
    // 닭에 맞아 사라진 알도, 닭을 비껴 사거리 끝까지 간 알도 터진다
    const reach = blasts.map((b) => Math.hypot(b.x - player.x, b.y - player.y));
    expect(reach.some((d) => d < 90)).toBe(true);
    expect(reach.some((d) => d > 200)).toBe(true);
    expect(has(e, 'burn')).toBe(true);
    expect(hits(world, e).filter((x) => Math.abs(x - 3) < 1e-6).length).toBeGreaterThan(0);
    // 각성 전에는 터지지 않는다
    const { world: w2, player: p2 } = arm('ttakchong', 5);
    const e2 = post(w2, 70, 0);
    pull(w2, p2);
    idle(w2, 0.6);
    expect(w2.fx.filter((f) => f.kind === 'ring' && f.c === P.wisp)).toHaveLength(0);
    expect(has(e2, 'burn')).toBe(false);
  });
});

// ── 북 ───────────────────────────────────────────────────────────────────
describe('북', () => {
  it('1단계: 앞쪽 부채꼴 120 에 피해 25 · 크게 밀어낸다. 옆과 뒤는 맞지 않는다', () => {
    const { world, player } = arm('buk');
    const front = dummy(world, 80, 20);
    const side = post(world, 0, 90);
    const back = post(world, -80, 0);
    const far = post(world, 180, 0);
    const x0 = front.x;
    expect(pull(world, player)).toHaveLength(0);
    expect(countFx(world, 'slash')).toBe(1);
    idle(world, 0.4);
    expect(hits(world, front)).toEqual([25]);
    expect(hits(world, side)).toEqual([]);
    expect(hits(world, back)).toEqual([]);
    expect(hits(world, far)).toEqual([]);
    expect(front.x - x0).toBeGreaterThan(40);
  });

  it('다발 스탯은 피해로 받는다: 덤 발 하나에 +15%', () => {
    const { world, player } = arm('buk');
    player.stats.setMods('test', [{ stat: 'multishot', add: 2 }]);
    const e = post(world, 60, 0);
    pull(world, player);
    expect(hits(world, e)).toEqual([25 * 1.3]);
  });

  it('2단계: 세 번째 북은 온 둘레 140 을 ×1.2 로 치고 둘레의 닭 탄을 턴다', () => {
    const { world, player } = arm('buk', 2);
    const back = post(world, -100, 0);
    const shooter = post(world, 600, 400);
    const ectx = enemyCtx(world);
    ectx.shoot(shooter, { proj: 'eb.pellet', x: 70, y: 70, angle: 0, speed: 0, damage: 5, life: 60 });
    ectx.shoot(shooter, { proj: 'eb.pellet', x: 300, y: 0, angle: 0, speed: 0, damage: 5, life: 60 });
    const bullets = (): number => world.projectiles.filter((p) => !p.dead && p.team === 1).length;
    pull(world, player);
    pull(world, player);
    expect(hits(world, back)).toEqual([]);
    expect(bullets()).toBe(2);
    pull(world, player);
    expect(hits(world, back)).toEqual([25 * 1.2]);
    expect(bullets()).toBe(1);
    expect(countFx(world, 'ring')).toBe(1);
    expect(sfx(world, 'buk_dung')).toBe(1);
  });

  it('3단계: 맞힌 닭마다 보호막 1(한 번에 4 까지), 보호막은 20 을 넘지 않는다. 피해 28', () => {
    const { world, player } = arm('buk', 3);
    const row = [-30, -10, 10, 30, 50].map((y) => post(world, 70, y));
    pull(world, player);
    expect(player.shield).toBe(4);
    expect(hits(world, row[0]!)).toEqual([28]);
    for (let i = 0; i < 6; i++) pull(world, player);
    expect(player.shield).toBe(20);
  });

  it('4단계: 몸 가장자리까지 40 안이면 +40%, 100 에서 덤이 없다', () => {
    const { world, player } = arm('buk', 4);
    const near = post(world, 40, 0);
    const edge = post(world, 0, -112);
    pull(world, player, 0);
    pull(world, player, -Math.PI / 2);
    expect(hits(world, near)[0]).toBeCloseTo(28 * 1.4);
    expect(hits(world, edge)[0]).toBeCloseTo(28);
  });

  it('5단계: 북소리가 앞으로 한 번 더 굴러가며 닿는 닭을 모두 지나간다(피해 14)', () => {
    const { world, player } = arm('buk', 5);
    const line = [170, 230, 300].map((x) => post(world, x, 0));
    const shot = pull(world, player);
    expect(shot.map((p) => p.defId)).toEqual(['p.boom']);
    expect(shot[0]!.x).toBeGreaterThan(80);
    idle(world, 0.8);
    expect(line.map((e) => hits(world, e))).toEqual([[14], [14], [14]]);
  });

  it('각성(신문고): 무리의 닭을 치면 대장닭이, 대장닭을 치면 무리가, 무리 없는 닭은 제 몸이 메아리를 받는다', () => {
    const { world, player } = arm('buk', 5, true);
    const flock = spawnTestFlock(world, [{ enemy: 'a2t.post', count: 1 }, { enemy: 'a2t.post', count: 3 }], 0, 0);
    const [lead, ...mates] = flock;
    expect(lead!.leader).toBe(true);
    const put = (e: Enemy, x: number, y: number): void => {
      (e as { x: number }).x = x;
      (e as { y: number }).y = y;
      holdStill(e);
    };
    put(lead!, 0, 420);
    mates.forEach((m, i) => put(m, 70, -30 + i * 30));
    world.grid.rebuild(world.enemies);
    pull(world, player, 0);
    // 무리의 닭 셋이 북에 맞았다: 대장닭이 메아리 셋(북 피해 28 의 40%)
    expect(hits(world, lead!)).toEqual([11.2, 11.2, 11.2].map((x) => expect.closeTo(x, 6)));
    expect(countFx(world, 'chain')).toBe(3);
    // 대장닭을 치면 무리가 운다
    world.fx.length = 0;
    put(lead!, 0, -70);
    mates.forEach((m, i) => put(m, -300, 200 + i * 40));
    world.grid.rebuild(world.enemies);
    pull(world, player, -Math.PI / 2);
    for (const m of mates) expect(hits(world, m)).toEqual([expect.closeTo(11.2, 6)]);
    // 무리 없는 닭은 제 몸에 한 번 더(5단계 북소리 14 도 함께 지나간다)
    world.fx.length = 0;
    const solo = post(world, -70, 0);
    pull(world, player, Math.PI);
    const got = hits(world, solo);
    // 셋째 북(×1.2) · 가까이(×1.28)라 첫 대는 43.0, 제 몸의 메아리는 북의 바탕 피해 28 의 80%
    expect(got[0]).toBeCloseTo(28 * 1.2 * 1.28);
    expect(got.filter((x) => Math.abs(x - 22.4) < 1e-6)).toHaveLength(1);
  });
});

// ── 먹물통 ───────────────────────────────────────────────────────────────
describe('먹물통', () => {
  it('1단계: 겨눈 자리에 0.45초 뒤 떨어져 피해 7, 반지름 52 · 3초 웅덩이(1초에 5 · 둔화)를 칠한다', () => {
    const { world, player } = arm('meokmul');
    const e = post(world, 200, 0);
    const [blob] = pull(world, player, 0, 200);
    expect(blob!.defId).toBe('p.inkblob');
    expect(blob!.tx).toBeCloseTo(200);
    runTicks(world, Math.round(0.45 / DT) - 3, { fire: false });
    expect(hits(world, e)).toEqual([]);
    runTicks(world, 4, { fire: false });
    expect(hits(world, e)[0]).toBe(7);
    const [pud] = zonesOf(world, 'ink');
    expect(radiusOf(pud!)).toBeCloseTo(52);
    expect(pud!.duration).toBeCloseTo(3);
    idle(world, 3.2);
    const ticks = hits(world, e).slice(1);
    expect(ticks.length).toBeGreaterThanOrEqual(5);
    for (const t of ticks) expect(t).toBeCloseTo(2.5);
    expect(zonesOf(world, 'ink')).toHaveLength(0);
  });

  it('겨눈 거리는 60~380 으로 잘린다', () => {
    const { world, player } = arm('meokmul');
    expect(pull(world, player, 0, 1000)[0]!.tx).toBeCloseTo(380);
    expect(pull(world, player, 0, 10)[0]!.tx).toBeCloseTo(60);
  });

  it('2단계: 웅덩이가 반지름 64 · 4초가 된다. 3단계: 웅덩이에 선 닭은 저주에 걸린다', () => {
    const { world, player } = arm('meokmul', 2);
    const e = post(world, 200, 0);
    pull(world, player);
    idle(world, 1);
    const [pud] = zonesOf(world, 'ink');
    expect(radiusOf(pud!)).toBeCloseTo(64);
    expect(pud!.duration).toBeCloseTo(4);
    expect(has(e, 'curse')).toBe(false);
    const { world: w3, player: p3 } = arm('meokmul', 3);
    const e3 = post(w3, 200, 0);
    pull(w3, p3);
    idle(w3, 1);
    expect(has(e3, 'curse')).toBe(true);
  });

  it('4단계: 웅덩이 위에 또 뿌리면 떨어지는 피해가 두 배이고 작은 먹물 넷이 둘레로 튄다', () => {
    const { world, player } = arm('meokmul', 4);
    const e = post(world, 200, 0);
    pull(world, player);
    idle(world, 0.6);
    expect(hits(world, e)[0]).toBe(7);
    expect(live(world, 'p.inkblob')).toHaveLength(0);
    world.fx.length = 0;
    pull(world, player);
    idle(world, 0.5);
    // 3단계부터 웅덩이의 저주(받는 피해 +10%)가 묻어 있다
    expect(hits(world, e)).toContainEqual(expect.closeTo(7 * 2 * 1.1, 6));
    const small = live(world, 'p.inkblob');
    expect(small).toHaveLength(4);
    for (const s of small) {
      expect(s.args[2]).toBe(1);
      const d = Math.hypot(s.tx - 200, s.ty);
      expect(d).toBeGreaterThanOrEqual(70 - 1e-6);
      expect(d).toBeLessThanOrEqual(100 + 1e-6);
    }
    idle(world, 0.5);
    const smallPuds = zonesOf(world, 'ink').filter((z) => Math.abs(radiusOf(z) - 30) < 1e-6);
    expect(smallPuds).toHaveLength(4);
    for (const z of smallPuds) expect(z.duration).toBeCloseTo(2);
    // 작은 먹물은 더 튀지 않는다
    expect(live(world, 'p.inkblob')).toHaveLength(0);
  });

  it('5단계: 떨어지는 피해 9, 웅덩이가 마를 때 한 번 솟구친다(피해 20)', () => {
    const { world, player } = arm('meokmul', 5);
    const e = post(world, 200, 0);
    pull(world, player);
    idle(world, 0.6);
    expect(hits(world, e)[0]).toBe(9);
    world.fx.length = 0;
    idle(world, 3.2);
    const surge = expect.closeTo(20 * 1.1, 6);
    expect(hits(world, e)).not.toContainEqual(surge);
    idle(world, 1);
    expect(hits(world, e)).toContainEqual(surge);
    expect(countFx(world, 'ink')).toBeGreaterThanOrEqual(1);
  });

  it('각성(부적 먹물): 저주 걸린 닭이 쓰러지면 그 자리에 웅덩이가 고인다(1초에 여섯까지)', () => {
    const { world, player } = arm('meokmul', 5, true);
    const ctx = playerCtx(player);
    const victims = [0, 1, 2, 3, 4, 5, 6].map((i) => post(world, -300 + i * 60, 300, 0.05));
    const plain = post(world, 300, -300, 0.05);
    ctx.hit(plain, { damage: 999 });
    expect(zonesOf(world, 'ink')).toHaveLength(0);
    for (const v of victims) {
      ctx.applyStatus(v, { id: 'curse', power: 0.1, duration: 5 });
      ctx.hit(v, { damage: 999 });
    }
    const puds = zonesOf(world, 'ink');
    expect(puds).toHaveLength(6);
    expect(puds[0]!.x).toBeCloseTo(victims[0]!.x);
    expect(radiusOf(puds[0]!)).toBeCloseTo(64);
    // 각성 전에는 고이지 않는다
    const { world: w2, player: p2 } = arm('meokmul', 5);
    const v2 = post(w2, 0, 300, 0.05);
    const c2 = playerCtx(p2);
    c2.applyStatus(v2, { id: 'curse', power: 0.1, duration: 5 });
    c2.hit(v2, { damage: 999 });
    expect(zonesOf(w2, 'ink')).toHaveLength(0);
  });
});

// ── 담뱃대 ───────────────────────────────────────────────────────────────
describe('담뱃대', () => {
  it('1단계: 연기 뭉치가 느려지며 160쯤 가다 멈추고 반지름 70 · 4초 구름을 남긴다. 지나는 길의 닭을 모두 친다', () => {
    const { world, player } = arm('dambaetdae');
    const passed = post(world, 120, 0);
    const [puff] = pull(world, player);
    expect(puff!.defId).toBe('p.puff');
    expect(puff!.damage).toBeCloseTo(5);
    const r0 = puff!.radius;
    let end = { x: 0, r: 0 };
    runTicks(world, 120, { fire: false }, () => {
      if (!puff!.dead) end = { x: puff!.x, r: puff!.radius };
      return zonesOf(world, 'poison').length > 0;
    });
    expect(end.x).toBeGreaterThan(140);
    expect(end.x).toBeLessThan(200);
    expect(end.r).toBeGreaterThan(r0 * 1.7);
    expect(hits(world, passed)[0]).toBeCloseTo(5);
    const [cloud] = zonesOf(world, 'poison');
    expect(radiusOf(cloud!)).toBeCloseTo(70);
    expect(cloud!.duration).toBeCloseTo(4);
    // 안에 선 닭은 0.5초마다 피해 3 과 중독 한 겹
    idle(world, 2);
    const ticks = hits(world, passed).slice(1);
    expect(ticks.length).toBeGreaterThanOrEqual(3);
    for (const t of ticks) expect(t).toBeCloseTo(3);
    expect(stacksOf(passed)).toBeGreaterThanOrEqual(3);
  });

  it('2단계: 구름이 반지름 88 에서 초당 6 씩 번진다. 3단계: 틱 피해 4 와 둔화 0.3', () => {
    const { world, player } = arm('dambaetdae', 2);
    pull(world, player);
    idle(world, 0.9);
    const [c2] = zonesOf(world, 'poison');
    const r = radiusOf(c2!);
    expect(r).toBeGreaterThan(87);
    expect(r).toBeLessThan(90);
    idle(world, 2);
    expect(radiusOf(c2!)).toBeCloseTo(r + 12, 0);
    const { world: w3, player: p3 } = arm('dambaetdae', 3);
    const e = post(w3, 170, 0);
    pull(w3, p3);
    idle(w3, 2);
    expect(hits(w3, e).filter((x) => Math.abs(x - 4) < 1e-6).length).toBeGreaterThanOrEqual(2);
    expect(zonesOf(w3, 'poison').some((z) => (z as { slow?: number }).slow === 0.3)).toBe(true);
  });

  it('4단계: 세 번째는 고리 연기. 멀리 지나가며 닭마다 14 와 중독 세 겹, 구름은 없다', () => {
    const { world, player } = arm('dambaetdae', 4);
    const line = [150, 260, 380].map((x) => post(world, x, 0));
    pull(world, player, 0.5);
    pull(world, player, 0.5);
    idle(world, 1);
    const clouds = zonesOf(world, 'poison').length;
    const third = pull(world, player, 0);
    expect(third.map((p) => p.defId)).toEqual(['p.smokering']);
    idle(world, 1.6);
    for (const e of line) {
      expect(hits(world, e)).toContain(14);
      expect(stacksOf(e)).toBeGreaterThanOrEqual(3);
    }
    expect(zonesOf(world, 'poison').length).toBeLessThanOrEqual(clouds);
  });

  it('5단계: 구름이 걷힐 때 안의 닭마다 쌓인 중독 겹 수만큼 한 번에 문다', () => {
    const { world, player } = arm('dambaetdae', 5);
    const e = post(world, 170, 0);
    pull(world, player);
    runTicks(world, 120, { fire: false }, () => zonesOf(world, 'poison').length > 0);
    let stacks = 0;
    runTicks(world, 300, { fire: false }, () => {
      if (zonesOf(world, 'poison').length === 0) return true;
      stacks = stacksOf(e);
      return false;
    });
    idle(world, 0.1);
    expect(stacks).toBeGreaterThanOrEqual(6);
    expect(hits(world, e)).toContainEqual(expect.closeTo(stacks, 6));
    expect(countFx(world, 'ring')).toBeGreaterThanOrEqual(1);
  });

  it('각성(연기 범): 네 번째 연기는 범이 되어 닭을 쫓고, 지나간 길에 작은 구름(54 · 2초)을 흘린다', () => {
    const { world, player } = arm('dambaetdae', 5, true);
    for (let i = 0; i < 3; i++) pull(world, player, Math.PI);
    idle(world, 0.2);
    const e = post(world, 260, 220);
    const shot = pull(world, player, 0);
    expect(shot.map((p) => p.defId)).toEqual(['p.smokecat']);
    const cat = shot[0]!;
    // 범이 흘린 작은 구름(틱 4)이 먼저 닿을 수 있다. 범의 이빨(12)을 기다린다
    const bit = (): boolean => hits(world, e).some((x) => Math.abs(x - 12) < 1e-6);
    runTicks(world, 300, { fire: false }, bit);
    expect(bit()).toBe(true);
    expect(stacksOf(e)).toBeGreaterThanOrEqual(3);
    idle(world, 0.6);
    const trail = zonesOf(world, 'poison').filter((z) => Math.abs(radiusOf(z) - 54) < 1e-6);
    expect(trail.length).toBeGreaterThanOrEqual(2);
    for (const z of trail) expect(z.duration).toBeCloseTo(2);
    expect(cat.dead || cat.age < 5.1).toBe(true);
  });
});

// ── 여우구슬 ─────────────────────────────────────────────────────────────
describe('여우구슬', () => {
  it('1단계: 누르면 구슬이 겨눈 곳을 따라가 0.25초마다 피해 5, 놓으면 돌아오며 두 배로 긋고 받으면 사라진다. 구슬은 하나다', () => {
    const { world, player } = arm('yeouguseul');
    const mid = post(world, 150, 0);
    const shot = pull(world, player, 0, 330);
    expect(shot.map((p) => p.defId)).toEqual(['p.foxorb']);
    const orb = shot[0]!;
    expect(orb.damage).toBeCloseTo(5);
    let most = 0;
    runTicks(world, 90, { fire: true, aim: 0, aimDist: 330 }, () => {
      most = Math.max(most, live(world, 'p.foxorb').length);
      return false;
    });
    expect(most).toBe(1);
    // 겨눈 곳(330)에 가 있다
    expect(orb.x).toBeCloseTo(330, -1);
    expect(hits(world, mid)).toEqual([5]);
    // 놓으면 돌아오며 가운데 닭을 두 배로 긋는다
    runTicks(world, 60, { fire: false, aim: 0, aimDist: 330 }, () => orb.dead);
    expect(orb.args[0]).toBe(1);
    expect(orb.dead).toBe(true);
    expect(hits(world, mid)).toEqual([5, 5, 5]);
  });

  it('구슬을 닭 위에 올려 두면 0.25초마다 친다. 2.6초가 지나면 쥐고 있어도 돌아온다', () => {
    const { world, player } = arm('yeouguseul');
    const e = post(world, 200, 0);
    const [orb] = pull(world, player, 0, 200);
    runTicks(world, 60, { fire: true, aim: 0, aimDist: 200 });
    const n = hits(world, e).length;
    expect(n).toBeGreaterThanOrEqual(3);
    expect(n).toBeLessThanOrEqual(5);
    runTicks(world, 100, { fire: true, aim: 0, aimDist: 200 }, () => orb!.args[0] === 1);
    expect(orb!.args[0]).toBe(1);
    expect(orb!.age).toBeCloseTo(2.6, 1);
  });

  it('2단계: 돌아온 구슬을 받으면 재주마다 재사용이 0.5초 당겨진다', () => {
    const { world, player } = arm('yeouguseul', 2);
    post(world, 400, 300);
    giveSkill(player, 'a2t.tick');
    const s = player.skills[0]!;
    const [orb] = pull(world, player, 0, 200);
    runTicks(world, 20, { fire: true, aim: 0, aimDist: 200 });
    s.cd = 8;
    let before = 0;
    runTicks(world, 120, { fire: false, aim: 0, aimDist: 200 }, () => {
      if (!orb!.dead) before = s.cd;
      return orb!.dead;
    });
    expect(orb!.dead).toBe(true);
    expect(before - s.cd).toBeCloseTo(0.5 + DT, 3);
    expect(countFx(world, 'spark')).toBeGreaterThanOrEqual(1);
  });

  it('3단계: 구슬이 지나간 자리에 여우불(그림자 장판)이 남는다. 피해 6', () => {
    const { world, player } = arm('yeouguseul', 3);
    const [orb] = pull(world, player, -1.2, 250);
    expect(orb!.damage).toBeCloseTo(6);
    for (let i = 0; i < 90; i++) runTicks(world, 1, { fire: true, aim: -1.2 + (2.4 * i) / 90, aimDist: 250 });
    const fires = zonesOf(world, 'shadow');
    expect(fires.length).toBeGreaterThanOrEqual(3);
    for (const z of fires) {
      expect(radiusOf(z)).toBeCloseTo(30);
      expect(z.duration).toBeCloseTo(1.6);
    }
  });

  it('4단계: 놓는 순간 구슬이 그 자리에서 터진다(반지름 90 · 피해 18)', () => {
    const { world, player } = arm('yeouguseul', 4);
    const near = post(world, 260, 60);
    const far = post(world, 260, 200);
    pull(world, player, 0, 260);
    runTicks(world, 70, { fire: true, aim: 0, aimDist: 260 });
    // 쥐고 있는 동안은 터지지 않는다
    expect(hits(world, near)).not.toContain(18);
    world.fx.length = 0;
    runTicks(world, 2, { fire: false, aim: 0, aimDist: 260 });
    expect(hits(world, near)).toContain(18);
    expect(hits(world, far)).toEqual([]);
    // 그림자 빛의 고리 하나. 바닥에 그을음을 남기는 explode 는 쓰지 않는다
    const pops = world.fx.filter((f) => f.kind === 'ring' && f.c === P.shade);
    expect(pops).toHaveLength(1);
    expect(pops[0]!.s).toBeCloseTo(90);
    // 구슬이 쥐고 있던 자리(겨눈 곳 260)에서 터진다
    expect(Math.hypot(pops[0]!.x - (player.x + 260), pops[0]!.y - player.y)).toBeLessThan(20);
    expect(countFx(world, 'explode')).toBe(0);
  });

  it('5단계: 짝 구슬이 큰 구슬 둘레 50 을 돌며 60% 로 치고, 큰 구슬이 사라지면 같이 사라진다', () => {
    const { world, player } = arm('yeouguseul', 5);
    // 큰 구슬은 닿지 않고(가운데끼리 50) 짝 구슬만 도는 길에 걸리는 닭
    const ring = post(world, 250, 50);
    const shot = pull(world, player, 0, 250);
    expect(shot.map((p) => p.defId).sort()).toEqual(['p.foxorb', 'p.foxtwin']);
    const orb = shot.find((p) => p.defId === 'p.foxorb')!;
    const twin = shot.find((p) => p.defId === 'p.foxtwin')!;
    expect(twin.damage).toBeCloseTo(orb.damage * 0.6);
    const seen: number[] = [];
    runTicks(world, 60, { fire: true, aim: 0, aimDist: 250 }, () => {
      seen.push(Math.atan2(twin.y - orb.y, twin.x - orb.x));
      expect(Math.hypot(twin.x - orb.x, twin.y - orb.y)).toBeCloseTo(50, 3);
      return false;
    });
    runTicks(world, 60, { fire: true, aim: 0, aimDist: 250 });
    const got = hits(world, ring);
    expect(got.length).toBeGreaterThanOrEqual(1);
    for (const x of got) expect(x).toBeCloseTo(6 * 0.6);
    // 1초에 5 rad 를 돈다
    const turned = seen.slice(1).reduce((acc, a, i) => acc + Math.abs(Math.atan2(Math.sin(a - seen[i]!), Math.cos(a - seen[i]!))), 0);
    expect(turned).toBeCloseTo(5 * (59 / 60), 1);
    runTicks(world, 120, { fire: false, aim: 0, aimDist: 250 }, () => orb.dead);
    runTicks(world, 2, { fire: false });
    expect(orb.dead).toBe(true);
    expect(twin.dead).toBe(true);
  });

  it('각성(보름 구슬): 재주가 나갈 때마다 구슬 자리에서 번쩍 터진다(반지름 110 · 피해 22)', () => {
    const { world, player } = arm('yeouguseul', 5, true);
    const e = post(world, 230, 0);
    giveSkill(player, 'a2t.tick');
    player.skills[0]!.cd = 5;
    pull(world, player, 0, 300);
    runTicks(world, 60, { fire: true, aim: 0, aimDist: 300 });
    world.fx.length = 0;
    player.skills[0]!.cd = 0;
    runTicks(world, 2, { fire: true, aim: 0, aimDist: 300 });
    expect(hits(world, e)).toContain(22);
    expect(countFx(world, 'ring')).toBe(1);
    // 구슬이 없으면 터지지 않는다
    runTicks(world, 200, { fire: false }, () => live(world, 'p.foxorb').length === 0);
    world.fx.length = 0;
    player.skills[0]!.cd = 0;
    runTicks(world, 2, { fire: false });
    expect(hits(world, e)).not.toContain(22);
  });
});

// ── 등잔 ─────────────────────────────────────────────────────────────────
describe('등잔', () => {
  it('1단계: 겨눈 자리에 0.55초 뒤 떨어져 피해 6, 62 에서 번지는 3.5초 불바다(0.5초마다 4 · 화상)', () => {
    const { world, player } = arm('deungjan');
    const e = post(world, 200, 0);
    const [lamp] = pull(world, player, 0, 200);
    expect(lamp!.defId).toBe('p.lamp');
    runTicks(world, Math.round(0.55 / DT) - 3, { fire: false });
    expect(hits(world, e)).toEqual([]);
    runTicks(world, 4, { fire: false });
    expect(hits(world, e)[0]).toBe(6);
    const [fire] = zonesOf(world, 'fire');
    expect(radiusOf(fire!)).toBeCloseTo(62, 0);
    expect(fire!.duration).toBeCloseTo(3.5);
    idle(world, 1);
    expect(radiusOf(fire!)).toBeCloseTo(72, 0);
    expect(has(e, 'burn')).toBe(true);
    expect(e.statuses.burn!.power).toBeCloseTo(3);
    for (const t of hits(world, e).slice(1)) expect(t).toBeCloseTo(4);
    // 겨눈 거리는 80~400 으로 잘린다
    expect(pull(world, player, 0, 1000)[0]!.tx).toBeCloseTo(400);
  });

  it('2단계: 반지름 70 에서 초당 18 씩 번진다', () => {
    const { world, player } = arm('deungjan', 2);
    pull(world, player);
    idle(world, 0.6);
    const [fire] = zonesOf(world, 'fire');
    const r = radiusOf(fire!);
    expect(r).toBeGreaterThan(69);
    expect(r).toBeLessThan(72);
    idle(world, 1);
    expect(radiusOf(fire!)).toBeCloseTo(r + 18, 0);
  });

  it('3단계: 기름이 튀어 작은 불 셋(반지름 30 · 2초 · 번지지 않는다)이 더 붙는다. 틱 피해 5', () => {
    const { world, player } = arm('deungjan', 3);
    const e = post(world, 200, 0);
    pull(world, player);
    idle(world, 0.6);
    const small = live(world, 'p.lamp');
    expect(small).toHaveLength(3);
    for (const s of small) {
      expect(s.args[1]).toBe(1);
      const d = Math.hypot(s.tx - 200, s.ty);
      expect(d).toBeGreaterThanOrEqual(70 - 1e-6);
      expect(d).toBeLessThanOrEqual(110 + 1e-6);
    }
    idle(world, 0.6);
    const fires = zonesOf(world, 'fire');
    const smallFires = fires.filter((z) => Math.abs(radiusOf(z) - 30) < 1e-6);
    expect(smallFires).toHaveLength(3);
    for (const z of smallFires) expect(z.duration).toBeCloseTo(2);
    expect(live(world, 'p.lamp')).toHaveLength(0);
    expect(hits(world, e).filter((x) => Math.abs(x - 5) < 1e-6).length).toBeGreaterThanOrEqual(1);
  });

  it('4단계: 불바다를 지나온 닭은 오래 탄다(화상 세기 5 · 4초)', () => {
    const { world, player } = arm('deungjan', 4);
    const e = post(world, 200, 0);
    pull(world, player);
    idle(world, 1);
    expect(e.statuses.burn!.power).toBeCloseTo(5);
    expect(e.statuses.burn!.t).toBeGreaterThan(3);
  });

  it('5단계: 등잔 둘을 던진다. 둘째는 110 못 미쳐(60 아래로는 내리지 않는다) 떨어진다', () => {
    const { world, player } = arm('deungjan', 5);
    const two = pull(world, player, 0, 300);
    expect(two.map((p) => p.tx).sort((a, b) => a - b)).toEqual([expect.closeTo(190, 6), expect.closeTo(300, 6)]);
    const close = pull(world, player, 0, 100);
    expect(close.map((p) => p.tx).sort((a, b) => a - b)).toEqual([expect.closeTo(60, 6), expect.closeTo(100, 6)]);
  });

  it('각성(밑 빠진 등잔): 회피한 길이 3초 동안 불길이 된다(0.5초마다 5 · 화상 5)', () => {
    const { world, player } = arm('deungjan', 5, true);
    const e = post(world, 80, 0);
    const x0 = player.x;
    runTicks(world, 1, { dash: true, mx: 1, my: 0 });
    runTicks(world, 30, { mx: 0, my: 0 });
    expect(player.x - x0).toBeGreaterThan(120);
    const trail = world.zones.filter((z) => !z.dead && z.shape.kind === 'line');
    expect(trail).toHaveLength(1);
    const z = trail[0]!;
    expect(z.visual).toBe('fire');
    expect(z.x).toBeCloseTo(x0, 0);
    expect(z.shape.kind === 'line' ? z.shape.len : 0).toBeCloseTo(player.x - x0, -1);
    expect(z.duration).toBeCloseTo(3);
    idle(world, 1);
    expect(hits(world, e)).toContain(5);
    expect(e.statuses.burn!.power).toBeCloseTo(5);
    // 각성 전에는 불길이 없다
    const { world: w2, player: p2 } = arm('deungjan', 5);
    runTicks(w2, 1, { dash: true, mx: 1, my: 0 });
    runTicks(w2, 30, { mx: 0, my: 0 });
    expect(w2.zones.filter((q) => !q.dead && q.shape.kind === 'line')).toHaveLength(0);
    expect(p2.x).toBeGreaterThan(100);
  });
});

// ── 진짜 싸움 · 다른 콘텐츠와 함께 ─────────────────────────────────────────
/** 연장과 그 각성 열쇠 */
const START: Array<[string, string]> = [
  ['saechong', 'janggu'],
  ['hwal', 'solgae'],
  ['ttakchong', 'hwayak'],
  ['buk', 'pungbibaksan'],
  ['meokmul', 'sal'],
  ['dambaetdae', 'sseogeundalgyal'],
  ['yeouguseul', 'dalmaji'],
  ['deungjan', 'deungjanmit'],
];

/**
 * 참고 밤손님 족제비(버릇 · 시작 재주 쥐불놀이 그대로)가 연출가가 내보내는 닭 떼와 싸운다. 조작은 봇(tools/bot)이 한다.
 * 모아 쏘는 연장은 0.9초 모았다 놓기를 되풀이하고, 북은 닭에게 다가간다. 매 틱 탄의 자리가 수인지 본다.
 */
function brawl(
  weaponId: string,
  opts: { level?: number; cards?: string[]; awake?: boolean; seconds?: number; seed?: number; each?: (world: World) => void } = {},
): { world: World; player: Player; log: TestLog } {
  const { world, player, log } = makeTestWorld({ charId: 'jokjebi', weaponId, idle: false, seed: opts.seed ?? 11 });
  for (let i = 1; i < (opts.level ?? 1); i++) upgradeWeapon(player);
  for (const c of opts.cards ?? []) giveCard(player, c);
  if (opts.awake === true) expect(awakenWeapon(player)).toBe(true);
  const charge = Weapons.get(weaponId).mode === 'charge';
  const melee = weaponId === 'buk';
  const frames: Array<InputFrame | null> = [];
  let bad = 0;
  runTicks(
    world,
    Math.round((opts.seconds ?? 30) / DT),
    (i) => {
      const f = botInputs(world, frames, 1);
      const me = f[player.slot];
      if (me && charge) me.fire = me.fire && i % 66 < 54;
      // 봇은 닭과 190 넘게 떨어져 싸운다. 코앞을 치는 북은 가장 가까운 닭에게 다가가 친다
      if (me && melee && !me.dash) {
        const t = world.nearestEnemy(player.x, player.y);
        if (t !== null) {
          const dx = t.x - player.x;
          const dy = t.y - player.y;
          const d = Math.hypot(dx, dy);
          me.aim = Math.atan2(dy, dx);
          me.aimDist = d;
          me.mx = d - t.radius > 60 ? dx / d : 0;
          me.my = d - t.radius > 60 ? dy / d : 0;
        }
      }
      return f;
    },
    () => {
      for (const p of world.projectiles) if (!p.dead && !(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.radius))) bad++;
      opts.each?.(world);
      return log.wiped || world.combat.cleared;
    },
  );
  expect(bad).toBe(0);
  return { world, player, log };
}

const killsBy = (log: TestLog, kind: string, id: string): number => log.kills.filter((k) => k.source.kind === kind && k.source.id === id).length;

describe('A2 시작 연장: 진짜 싸움', () => {
  it.each(START.map(([w]) => w))('%s 3단계: 족제비 손에서 몰려오는 닭 떼를 잡는다', (weaponId) => {
    const { log } = brawl(weaponId, { level: 3 });
    expect(log.wiped).toBe(false);
    expect(killsBy(log, 'weapon', weaponId)).toBeGreaterThanOrEqual(8);
  });

  it.each(START)('%s 5단계 각성(열쇠 %s 를 쥔 채): 패와 재주가 함께 도는 싸움에서도 연장이 닭을 잡는다', (weaponId, key) => {
    const { log, player } = brawl(weaponId, { level: 5, cards: [key], awake: true });
    expect(player.weapon.awakened).toBe(true);
    expect(log.wiped).toBe(false);
    expect(killsBy(log, 'weapon', weaponId)).toBeGreaterThanOrEqual(8);
  });
});

describe('A2 시작 연장: 다른 콘텐츠와 함께', () => {
  it('새총 · 장구 · 족제비: 회피 뒤의 굵은 돌은 족제비 버릇으로 둘을 더 꿰뚫고, 장구는 그 꿰뚫음을 타격마다 센다', () => {
    const { world, player } = makeTestWorld({ charId: 'jokjebi', weaponId: 'saechong' });
    for (let i = 1; i < 5; i++) upgradeWeapon(player);
    giveCard(player, 'janggu');
    expect(awakenWeapon(player)).toBe(true);
    post(world, -700, -480);
    runTicks(world, 20);
    // 셋은 허공에 쏜다
    for (let i = 0; i < 3; i++) pull(world, player, Math.PI / 2);
    idle(world, 0.4);
    // 회피하고, 선 자리 앞에 줄 세운 닭 아홉에게 넷째 발(굵은 돌)
    runTicks(world, 1, { dash: true, mx: 0, my: 1, aim: 0 });
    runTicks(world, 12, { aim: 0 });
    const line = [130, 175, 220, 265, 310, 355, 400, 445, 490].map((x) => post(world, player.x + x, player.y));
    world.fx.length = 0;
    const [big] = pull(world, player, 0);
    expect(big!.args[1]).toBe(1);
    // 꿰뚫기 = 2단계 1 + 굵은 돌 4 + 족제비 2
    expect(big!.pierce).toBe(7);
    expect(big!.damage).toBeCloseTo(9 * 3.4 * 1.5);
    // 기절은 0.35초라 맞는 틱마다 적어 둔다
    const stunned = new Set<number>();
    runTicks(world, 48, { aim: 0 }, () => {
      for (const e of line) if (has(e, 'stun')) stunned.add(e.id);
      return false;
    });
    const struck = line.filter((e) => hits(world, e).length > 0);
    expect(struck).toHaveLength(8);
    for (const e of struck) expect(stunned.has(e.id)).toBe(true);
    // 여덟 대 가운데 장구의 넷째 타격이 둘: 감전되고 그 대는 +50%
    const shocked = struck.filter((e) => e.statuses.shock !== undefined && e.statuses.shock.t > 0);
    expect(shocked).toHaveLength(2);
    for (const e of shocked) expect(hits(world, e)[0]).toBeCloseTo(9 * 3.4 * 1.5 * 1.5);
  });

  it('북 · 풍비박산: 앞의 무리를 두드리면 뒤에 숨은 대장닭이 메아리로 쓰러지고, 남은 무리는 바람에 날린다', () => {
    const { world, player, log } = makeTestWorld({ charId: 'jokjebi', weaponId: 'buk' });
    for (let i = 1; i < 5; i++) upgradeWeapon(player);
    giveCard(player, 'pungbibaksan');
    expect(awakenWeapon(player)).toBe(true);
    const flock = spawnTestFlock(world, [{ enemy: 'ttangdak', count: 1 }, { enemy: 'byeongari', count: 4 }], 0, 0);
    const [lead, ...mates] = flock;
    expect(lead!.leader).toBe(true);
    const put = (e: Enemy, x: number, y: number, hpMul: number): void => {
      Object.assign(e, { x, y, hp: e.hp * hpMul, maxHp: e.maxHp * hpMul });
      holdStill(e);
    };
    // 대장닭은 등 뒤 멀리, 병아리 넷은 코앞(북에 맞아 밀려도 버티게 단단히)
    put(lead!, -420, 0, 1);
    mates.forEach((m, i) => put(m, player.x + 60, player.y - 45 + i * 30, 60));
    world.grid.rebuild(world.enemies);
    const leadHp = lead!.hp;
    for (let i = 0; i < 12 && !lead!.dead; i++) {
      for (const m of mates) Object.assign(m, { x: player.x + 60 });
      pull(world, player, 0);
    }
    expect(leadHp).toBeGreaterThan(30);
    expect(lead!.dead).toBe(true);
    const kill = log.kills.find((k) => k.enemyId === lead!.id)!;
    expect(kill.source).toEqual({ kind: 'weapon', id: 'buk' });
    expect(kill.leader).toBe(true);
    // 풍비박산: 남은 무리가 바람 피해와 함께 날린다
    expect(countFx(world, 'leaf')).toBeGreaterThanOrEqual(1);
  });

  it('여우구슬 · 달맞이 · 쥐불놀이: 보름에는 재주가 두 번 나가 구슬도 두 번 번쩍인다', () => {
    const { world, player } = makeTestWorld({ charId: 'jokjebi', weaponId: 'yeouguseul' });
    for (let i = 1; i < 5; i++) upgradeWeapon(player);
    giveCard(player, 'dalmaji');
    expect(awakenWeapon(player)).toBe(true);
    const skill = player.skills.find((s) => s.defId === 'jwibulnori')!;
    expect(skill).toBeDefined();
    const e = post(world, 230, 0);
    const flares = (): number => world.fx.filter((f) => f.kind === 'ring' && f.c === P.moon).length;
    /** 달은 길목 시간(combat.time)으로 찬다. 연출가를 세워 둔 시험 판에서는 시간이 흐르지 않아 직접 옮긴다 */
    const castAt = (at: number): number => {
      skill.cd = 99;
      runTicks(world, 600, { fire: false }, () => live(world, 'p.foxorb').length === 0 && player.weapon.cd <= 0);
      world.combat.time = at;
      runTicks(world, 30, { fire: true, aim: 0, aimDist: 230 });
      expect(live(world, 'p.foxorb')).toHaveLength(1);
      world.fx.length = 0;
      skill.cd = 0;
      runTicks(world, 6, { fire: true, aim: 0, aimDist: 230 });
      return flares();
    };
    expect(castAt(3)).toBe(1);
    expect(castAt(11.5)).toBe(2);
    expect(castAt(20)).toBe(1);
    expect(hits(world, e)).toContain(22);
  });

  it('먹물통 · 살: 맞힌 닭에 붙은 저주가 쓰러질 때 웅덩이가 되고, 떼 속에서도 1초에 여섯을 넘지 않는다', () => {
    const born: Array<{ id: number; x: number; y: number; at: number }> = [];
    const seen = new Set<number>();
    const { world, log } = brawl('meokmul', {
      level: 5,
      cards: ['sal'],
      awake: true,
      seconds: 40,
      each: (w) => {
        for (const z of w.zones) {
          if (z.dead || z.visual !== 'ink' || seen.has(z.id)) continue;
          seen.add(z.id);
          born.push({ id: z.id, x: z.x, y: z.y, at: w.combat.time });
        }
      },
    });
    const cursed = log.kills.filter((k) => k.statuses.includes('curse'));
    expect(cursed.length).toBeGreaterThanOrEqual(5);
    // 쓰러진 자리에 바로 고인 웅덩이
    const fromKills = born.filter((z) => cursed.some((k) => Math.hypot(k.x - z.x, k.y - z.y) < 1e-6));
    expect(fromKills.length).toBeGreaterThanOrEqual(3);
    for (const z of fromKills) expect(fromKills.filter((o) => o.at > z.at - 1 && o.at <= z.at).length).toBeLessThanOrEqual(6);
    expect(world.zones.every((z) => Number.isFinite(z.x))).toBe(true);
  });

  it('담뱃대 · 썩은 달걀: 담뱃대의 중독으로 쓰러진 닭 자리에 패의 구름이 따로 선다', () => {
    let cardClouds = 0;
    let pipeClouds = 0;
    const seen = new Set<number>();
    const { log } = brawl('dambaetdae', {
      level: 5,
      cards: ['sseogeundalgyal'],
      awake: true,
      seconds: 40,
      each: (w) => {
        for (const z of w.zones as Array<Zone & { source?: { kind: string; id: string } }>) {
          if (z.dead || seen.has(z.id) || z.source === undefined) continue;
          seen.add(z.id);
          if (z.source.kind === 'card' && z.source.id === 'sseogeundalgyal') cardClouds++;
          if (z.source.kind === 'weapon' && z.source.id === 'dambaetdae') pipeClouds++;
        }
      },
    });
    expect(log.kills.filter((k) => k.statuses.includes('poison')).length).toBeGreaterThanOrEqual(5);
    expect(pipeClouds).toBeGreaterThanOrEqual(10);
    expect(cardClouds).toBeGreaterThanOrEqual(1);
  });
});

describe('A2 시작 연장: 함께하기', () => {
  it('여우구슬: 손님이 띄운 구슬이 방장 화면에도 떠 있다(복제본은 주인의 누름을 받지 못한다)', () => {
    const rig = makeRig({ players: 2, latencyMs: 60, seed: 'a2-orb' });
    const [host, guest] = rig.machines;
    const hr = host.coop.run;
    const gr = guest.coop.run;
    rig.until(() => hr.phase === 'combat' && gr.phase === 'combat', 600);
    for (const w of [hr.world, gr.world]) {
      const p = w.bySlot[1]!;
      swapWeapon(p, 'yeouguseul', false);
      for (let i = 1; i < 5; i++) upgradeWeapon(p);
    }
    const seen = (w: World, id: string) => {
      let age = 0;
      for (const p of w.projectiles) if (!p.dead && p.defId === id && p.ownerId === 1) age = Math.max(age, p.age);
      return age;
    };
    const most = { own: 0, replica: 0, twin: 0 };
    for (let i = 0; i < 60 * 15 && hr.phase === 'combat'; i++) {
      rig.tick();
      most.own = Math.max(most.own, seen(gr.world, 'p.foxorb'));
      most.replica = Math.max(most.replica, seen(hr.world, 'p.foxorb'));
      most.twin = Math.max(most.twin, seen(hr.world, 'p.foxtwin'));
    }
    expect(most.own).toBeGreaterThan(1);
    // 복제본은 2.6초를 채우고 돌아온다(주인보다 짧게 사라지지 않는다)
    expect(most.replica).toBeGreaterThan(2);
    expect(most.twin).toBeGreaterThan(2);
    // 피해는 주인 기기만 본다
    expect(host.kills.filter((k) => k.slot === 1 && k.ev.source.id === 'yeouguseul').length).toBeGreaterThan(0);
  });
});
