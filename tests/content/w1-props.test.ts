/**
 * W1 소품 ㄱ 10 (docs/plan/enemies.md §11). 소품마다 작은 싸움터에 세워 설계서가 적은 꼴이 실제로 나는지 본다:
 * 걸음을 막는가 · 탄을 막는가 · 몇 발에 부서지는가 · 무엇을 얼마나 떨어뜨리는가 · 기름통은 어떻게 터지는가.
 * 소품 하나하나는 수가 단순한 시험용 밤손님·닭·경(id 는 'w1p.')으로 재고, 맨 끝 절은 진짜 콘텐츠(족제비 · 새총 ·
 * 초경 닭 · 초경 싸움터)와 함께 돌려 소품이 실제 싸움에서 제 구실을 하는지 본다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { hasStatus } from '@/content/_lib/common';
import type { ChickenLook } from '@/render/look';
import type { SimPlayer, SimProp } from '@/sim/internal';
import { hitProp, PROP_BURST_WARN } from '@/sim/projectiles';
import { defineBiome, defineCharacter, defineEnemy, defineWeapon, Props } from '@/sim/registry';
import { enemyCtx, holdStill, input, makeTestWorld, playerCtx, runTicks, spawnTestEnemy, spawnTestFlock } from '@/sim/testkit';
import type { Enemy, Player, PropDef, Zone } from '@/sim/types';
import type { World } from '@/sim/world';

// ── 시험용 밤손님 · 닭 · 경 ─────────────────────────────────────────────
const T = (ko: string): { ko: string } => ({ ko });
const ICON = { motif: 'question' };
const LOOK: ChickenLook = { body: 'hen', size: 28, palette: { body: '#c8b79a' } };

defineWeapon({
  id: 'w1p.none',
  name: T('빈손'),
  desc: T('아무것도 하지 않는다.'),
  element: 'phys',
  icon: ICON,
  held: 'saechong',
  rate: 1,
  levels: [{ desc: T('둘') }, { desc: T('셋') }, { desc: T('넷') }, { desc: T('다섯') }],
  fire() {},
});

defineCharacter({
  id: 'w1p.char',
  name: T('시험 손님'),
  epithet: T('시험용'),
  blurb: [T('시험한다.')],
  rig: 'jokjebi',
  base: { maxHp: 100, moveSpeed: 190, critChance: 0 },
  weapon: 'w1p.none',
  passive: { name: T('없음'), desc: T('없다.') },
  active: { name: T('없음'), desc: T('없다.'), cooldown: 99, icon: ICON, cast() {} },
  dash: { dist: 120, time: 0.2, iframes: 0.3, cooldown: 1, charges: 2 },
});

defineEnemy({
  id: 'w1p.walker',
  name: T('걷는 닭'),
  blurb: T('시험용 닭이다.'),
  tier: 'grunt',
  hp: 1000,
  look: LOOK,
  radius: 12,
  xp: 0,
  speed: 90,
  touch: 0,
  move: { kind: 'chase' },
});

defineEnemy({
  id: 'w1p.weak',
  name: T('여린 닭'),
  blurb: T('시험용 닭이다.'),
  tier: 'fodder',
  hp: 40,
  look: LOOK,
  radius: 10,
  xp: 0,
  speed: 90,
  touch: 0,
  move: { kind: 'chase' },
});

const MINE = ['jangdok', 'jipdeomi', 'ultari', 'moitong', 'sure', 'bawi', 'geuruteogi', 'pojangmacha', 'deungrong', 'gireumtong'] as const;
const HARD = ['ultari', 'sure', 'bawi', 'geuruteogi', 'pojangmacha', 'deungrong'] as const;

defineBiome({
  id: 'w1p.madang',
  act: 1,
  name: T('시험 마당'),
  place: T('소품만 있는 마당'),
  ground: 'yard',
  ambient: { night: '#101018', fog: '#202030', light: '#e0c080' },
  props: MINE.map((prop) => ({ prop, density: 1.1 })),
  spawns: [{ enemy: 'w1p.walker', cost: 3, weight: 1 }],
  elites: [],
  bosses: ['saebyeokjabi'],
  arena: { w: [3000, 3000], h: [2000, 2000] },
  jangdan: 0,
});

// ── 도우미 ─────────────────────────────────────────────────────────────
const sec = (s: number): number => Math.round(s * 60);
const sim = (p: Player): SimPlayer => p as SimPlayer;

function world(seed = 7, hpMul = 1): { world: World; player: Player; log: ReturnType<typeof makeTestWorld>['log'] } {
  const { world, player, log } = makeTestWorld({ charId: 'w1p.char', seed, spec: { hpMul } });
  sim(player).iframes = 0;
  return { world, player, log };
}

/** 싸움터가 까는 것과 같은 꼴로 소품 하나를 세운다(src/sim/arena.ts 의 배치와 같은 칸) */
function place(w: World, id: string, x: number, y: number): SimProp {
  const def = Props.get(id);
  const r = def.rect ? Math.max(def.rect.w, def.rect.h) / 2 : def.r!;
  const prop: SimProp = {
    id: w.newId(),
    defId: id,
    def,
    x,
    y,
    r,
    w: def.rect ? def.rect.w : r * 2,
    h: def.rect ? def.rect.h : r * 2,
    rect: def.rect !== undefined,
    solid: def.solid,
    hp: def.hp ?? Infinity,
    destructible: def.hp !== undefined,
    shake: 0,
    dead: false,
  };
  w.props.push(prop);
  w.propGrid.build(w.arena, w.props as SimProp[]);
  if (prop.destructible) w.breakables++;
  return prop;
}

/**
 * 밤손님의 조약돌 한 발을 (x, y) 에서 angle 로 쏘고 끝까지 지켜본다.
 * 탄이 간 가장 먼 거리(쏜 자리에서 진행 방향으로)와 살아남았는지를 돌려준다.
 */
function pebble(w: World, player: Player, x: number, y: number, angle: number, damage: number, range = 700): { reach: number; alive: boolean } {
  const p = playerCtx(player).shoot({ proj: 'p.pebble', x, y, angle, speed: 600, damage, range, raw: true });
  expect(p).not.toBeNull();
  const shot = p!;
  const cx = Math.cos(angle);
  const cy = Math.sin(angle);
  let reach = 0;
  runTicks(w, sec(range / 600) + 4, {}, () => {
    if (!shot.dead) reach = Math.max(reach, (shot.x - x) * cx + (shot.y - y) * cy);
    return shot.dead;
  });
  return { reach, alive: reach > range - 30 };
}

/** 닭의 탄 한 발. 쏜 닭은 저 멀리 세워 둔다 */
function enemyShot(w: World, shooter: Enemy, x: number, y: number, angle: number): { reach: number } {
  const before = new Set(w.projectiles.map((p) => p.id));
  enemyCtx(w).shoot(shooter, { proj: 'eb.pellet', x, y, angle, speed: 400, damage: 5, range: 500 });
  const shot = w.projectiles.find((p) => !before.has(p.id));
  expect(shot).toBeDefined();
  const s = shot!;
  const cx = Math.cos(angle);
  const cy = Math.sin(angle);
  let reach = 0;
  runTicks(w, sec(1.5), {}, () => {
    if (!s.dead) reach = Math.max(reach, (s.x - x) * cx + (s.y - y) * cy);
    return s.dead;
  });
  return { reach };
}

/** 밤손님을 mx·my 쪽으로 초만큼 걷게 한다 */
function walk(w: World, mx: number, my: number, seconds: number): void {
  runTicks(w, sec(seconds), { mx, my });
}

/**
 * 소품 n 개를 차례로 부숴 떨어진 것을 센다(틱을 돌리지 않으니 줍지 않는다).
 * 낟알이 220 알을 넘게 깔리면 엔진이 새 낟알을 곁의 것에 합치므로, 40 개마다 새 싸움터에서 깬다.
 */
function breakMany(id: string, n: number, seed: number): { count: Record<string, number>; values: Record<string, Set<number>>; perBreak: Array<Record<string, number>> } {
  const count: Record<string, number> = {};
  const values: Record<string, Set<number>> = {};
  const perBreak: Array<Record<string, number>> = [];
  let w = world(seed).world;
  for (let i = 0; i < n; i++) {
    if (i > 0 && i % 40 === 0) w = world(seed + i).world;
    const k = i % 40;
    const prop = place(w, id, 600 + (k % 5) * 4, -300 + Math.floor(k / 5) * 4);
    const before = w.pickups.length;
    hitProp(w, prop, Infinity, 0);
    expect(prop.dead).toBe(true);
    const one: Record<string, number> = {};
    for (const pk of w.pickups.slice(before)) {
      count[pk.kind] = (count[pk.kind] ?? 0) + 1;
      one[pk.kind] = (one[pk.kind] ?? 0) + 1;
      (values[pk.kind] ??= new Set()).add(pk.value);
    }
    perBreak.push(one);
  }
  return { count, values, perBreak };
}

/** 이항 분포의 4 표준편차 안인가 */
function near(k: number, n: number, p: number): boolean {
  const sd = Math.sqrt(n * p * (1 - p));
  return Math.abs(k - n * p) <= 4 * sd + 1;
}

/** 닭이 깐 장판 가운데 그 그림의 것 */
const enemyZones = (w: World, visual: string): Zone[] => w.zones.filter((z) => !z.dead && z.team === 1 && z.visual === visual);

// ── 시험 ───────────────────────────────────────────────────────────────

describe('W1 소품 ㄱ: 설계서의 꼴', () => {
  const PLAN: Record<(typeof MINE)[number], { name: string; r?: number; rect?: [number, number]; hp?: number }> = {
    jangdok: { name: '장독', r: 18, hp: 30 },
    jipdeomi: { name: '짚더미', r: 24, hp: 18 },
    ultari: { name: '울타리 기둥', r: 9 },
    moitong: { name: '모이통', rect: [56, 24], hp: 40 },
    sure: { name: '수레', rect: [96, 54] },
    bawi: { name: '바위', r: 34 },
    geuruteogi: { name: '그루터기', r: 22 },
    pojangmacha: { name: '포장마차', rect: [150, 84] },
    deungrong: { name: '등롱', r: 8 },
    gireumtong: { name: '기름통', r: 16, hp: 14 },
  };

  it('경에 깔면 열 다 설계서의 크기 · 막음 · 체력으로 놓인다', () => {
    const { world: w } = makeTestWorld({ charId: 'w1p.char', props: true, spec: { biomeId: 'w1p.madang' } });
    expect(w.arena.biomeId).toBe('w1p.madang');
    const props = w.props as SimProp[];
    for (const id of MINE) {
      const plan = PLAN[id];
      const def: PropDef = Props.get(id);
      expect(def.name.ko).toBe(plan.name);
      expect(def.rig).toBe(id);
      expect(def.solid, id).toBe(true);
      const mine = props.filter((p) => p.defId === id);
      expect(mine.length, id).toBeGreaterThan(0);
      for (const p of mine) {
        expect(p.solid, id).toBe(true);
        expect(p.hp, id).toBe(plan.hp ?? Infinity);
        expect(p.destructible, id).toBe(plan.hp !== undefined);
        if (plan.rect) {
          expect(p.rect, id).toBe(true);
          expect([p.w, p.h], id).toEqual(plan.rect);
        } else {
          expect(p.rect, id).toBe(false);
          expect(p.r, id).toBe(plan.r);
        }
      }
    }
    // 부서지는 것은 장독 · 짚더미 · 모이통 · 기름통 넷뿐이고, 터지는 것은 기름통 하나다
    const breakable = new Set(props.filter((p) => p.destructible).map((p) => p.defId));
    expect([...breakable].sort()).toEqual(['gireumtong', 'jangdok', 'jipdeomi', 'moitong']);
    expect(MINE.filter((id) => Props.get(id).burst !== undefined)).toEqual(['gireumtong']);
    expect(w.breakables).toBe(props.filter((p) => p.destructible).length);
  });
});

describe('장독 jangdok: 막고, 깨면 엽전 · 낟알 · 홍시', () => {
  it('걸음을 막는다. 깨진 뒤에는 지나간다', () => {
    const { world: w, player } = world();
    const jar = place(w, 'jangdok', 120, 0);
    walk(w, 1, 0, 1.2);
    expect(player.x).toBeLessThanOrEqual(jar.x - jar.r - 12 + 0.5);
    expect(Math.abs(player.y)).toBeLessThan(1);
    hitProp(w, jar, Infinity, 0);
    walk(w, 1, 0, 1.2);
    expect(player.x).toBeGreaterThan(jar.x + jar.r);
  });

  it('탄을 막고, 다섯 발째에 깨진다(30 = 7 × 5 − 5)', () => {
    const { world: w, player } = world();
    const jar = place(w, 'jangdok', 200, 0);
    for (let i = 1; i <= 4; i++) {
      const s = pebble(w, player, 0, 0, 0, 7, 500);
      expect(s.alive).toBe(false);
      expect(s.reach).toBeLessThan(jar.x);
      expect(jar.hp).toBe(30 - 7 * i);
    }
    expect(jar.dead).toBe(false);
    pebble(w, player, 0, 0, 0, 7, 500);
    expect(jar.dead).toBe(true);
    expect(pebble(w, player, 0, 0, 0, 7, 500).alive).toBe(true);
  });

  it('닭의 탄은 막기만 한다', () => {
    const { world: w } = world();
    const shooter = spawnTestEnemy(w, 'w1p.walker', 600, 500);
    holdStill(shooter);
    const jar = place(w, 'jangdok', 400, -200);
    const shot = enemyShot(w, shooter, 200, -200, 0);
    expect(shot.reach).toBeLessThan(jar.x - 200);
    expect(jar.hp).toBe(30);
  });
});

describe('짚더미 jipdeomi: 막지만 무르다', () => {
  it('걸음과 탄을 막고, 세 발째에 무너진다(18 < 7 × 3)', () => {
    const { world: w, player } = world();
    const straw = place(w, 'jipdeomi', 200, 0);
    for (let i = 1; i <= 2; i++) {
      const s = pebble(w, player, 0, 0, 0, 7, 500);
      expect(s.alive).toBe(false);
      expect(straw.hp).toBe(18 - 7 * i);
    }
    expect(straw.dead).toBe(false);
    walk(w, 1, 0, 1.2);
    expect(player.x).toBeLessThanOrEqual(straw.x - straw.r - 12 + 0.5);
    pebble(w, player, player.x, 0, 0, 7, 500);
    expect(straw.dead).toBe(true);
    walk(w, 1, 0, 1.2);
    expect(player.x).toBeGreaterThan(straw.x + straw.r);
  });

  it('장독보다 빨리 무너진다(같은 탄으로 장독은 다섯, 짚더미는 세 발)', () => {
    const shots = (id: string): number => {
      const { world: w, player } = world();
      const p = place(w, id, 200, 0);
      let n = 0;
      while (!p.dead && n < 20) {
        pebble(w, player, 0, 0, 0, 7, 500);
        n++;
      }
      return n;
    };
    expect(shots('jipdeomi')).toBe(3);
    expect(shots('jangdok')).toBe(5);
  });
});

describe('모이통 moitong: 부술 만한 것', () => {
  it('긴 쪽으로 걸음과 탄을 막는다(가로 56 · 세로 24)', () => {
    const { world: w, player } = world();
    const trough = place(w, 'moitong', 0, 100);
    // 가운데에서 24 비낀 자리로 내려와도 막힌다(가로 끝은 28)
    sim(player).x = sim(player).px = 24;
    walk(w, 0, 1, 1.2);
    expect(player.y).toBeLessThanOrEqual(trough.y - 12 - 12 + 0.5);
    // 위에서 내리꽂는 탄: 끝 안쪽 24 는 막히고, 바깥 34 는 지나간다
    expect(pebble(w, player, 24, -100, Math.PI / 2, 7, 400).alive).toBe(false);
    expect(trough.hp).toBe(33);
    expect(pebble(w, player, 34, -100, Math.PI / 2, 7, 400).alive).toBe(true);
    expect(trough.hp).toBe(33);
  });

  it('여섯 발째에 부서진다(40 > 7 × 5)', () => {
    const { world: w, player } = world();
    const trough = place(w, 'moitong', 200, 0);
    for (let i = 0; i < 5; i++) pebble(w, player, 0, 0, 0, 7, 500);
    expect(trough.hp).toBe(5);
    expect(trough.dead).toBe(false);
    pebble(w, player, 0, 0, 0, 7, 500);
    expect(trough.dead).toBe(true);
  });

  it('낟알 5 묶음이 하나는 꼭 나오고, 둘째는 70% · 셋째는 40% 로 더 나온다', () => {
    const N = 300;
    const { count, values, perBreak } = breakMany('moitong', N, 21);
    // 낟알만 나온다. 한 묶음은 5 알어치
    expect(Object.keys(count)).toEqual(['xp']);
    expect([...values.xp]).toEqual([5]);
    // 하나도 안 나온 적이 없다
    const per = perBreak.map((o) => o.xp ?? 0);
    expect(Math.min(...per)).toBe(1);
    expect(Math.max(...per)).toBe(3);
    // 둘째 · 셋째 묶음은 따로 굴린다: 셋이 다 나올 확률 0.28 · 하나만 나올 확률 0.18
    expect(near(per.filter((k) => k === 3).length, N, 0.7 * 0.4)).toBe(true);
    expect(near(per.filter((k) => k === 1).length, N, 0.3 * 0.6)).toBe(true);
    expect(near(count.xp - N, N * 2, (0.7 + 0.4) / 2)).toBe(true);
  });

  it('부수고 걸어가면 낟알을 줍는다(적어도 5)', () => {
    const { world: w, player, log } = world(4);
    const trough = place(w, 'moitong', 160, 0);
    hitProp(w, trough, Infinity, 0);
    expect(log.xp).toBe(0);
    walk(w, 1, 0, 1.5);
    expect(player.x).toBeGreaterThan(trough.x);
    expect(log.xp).toBeGreaterThanOrEqual(5);
    expect(log.xp % 5).toBe(0);
  });
});

describe('떨굼 표대로 떨어진다', () => {
  const N = 300;

  it('장독: 엽전 3 이 45% · 낟알 3 이 40% · 홍시가 5%', () => {
    const { count, values } = breakMany('jangdok', N, 11);
    expect(near(count.coin ?? 0, N, 0.45)).toBe(true);
    expect(near(count.xp ?? 0, N, 0.4)).toBe(true);
    expect(near(count.heal ?? 0, N, 0.05)).toBe(true);
    expect(count.heal ?? 0).toBeGreaterThan(0);
    expect([...values.coin]).toEqual([3]);
    expect([...values.xp]).toEqual([3]);
    expect(Object.keys(count).sort()).toEqual(['coin', 'heal', 'xp']);
  });

  it('짚더미: 낟알 2 가 50% · 깃털 1 이 6%', () => {
    const { count, values } = breakMany('jipdeomi', N, 12);
    expect(near(count.xp ?? 0, N, 0.5)).toBe(true);
    expect(near(count.feather ?? 0, N, 0.06)).toBe(true);
    expect(count.feather ?? 0).toBeGreaterThan(0);
    expect([...values.xp]).toEqual([2]);
    expect([...values.feather]).toEqual([1]);
    expect(Object.keys(count).sort()).toEqual(['feather', 'xp']);
  });

  it('부서지지 않는 것과 기름통은 아무것도 떨어뜨리지 않는다', () => {
    for (const id of [...HARD, 'gireumtong']) expect(Props.get(id).drop, id).toBeUndefined();
    const { count } = breakMany('gireumtong', 20, 13);
    expect(count).toEqual({});
  });
});

describe('부서지지 않는 여섯: 울타리 기둥 · 수레 · 바위 · 그루터기 · 포장마차 · 등롱', () => {
  it('아무리 세게 맞아도, 장판에 덮여도 그대로다', () => {
    const { world: w, player } = world();
    const props = HARD.map((id, i) => place(w, id, -600 + i * 240, -300));
    for (const p of props) {
      const s = pebble(w, player, p.x, p.y + 200, -Math.PI / 2, 9999, 400);
      expect(s.alive, p.defId).toBe(false);
      playerCtx(player).zone({ x: p.x, y: p.y, shape: { kind: 'circle', r: 80 }, visual: 'fire', duration: 0.5, tick: 0.1, damage: 9999, raw: true });
    }
    runTicks(w, sec(1));
    for (const p of props) {
      expect(p.dead, p.defId).toBe(false);
      expect(p.hp, p.defId).toBe(Infinity);
    }
    expect(w.breakables).toBe(0);
  });

  it('한가운데로 걸어 들어가면 겉에서 멈춘다', () => {
    for (const id of HARD) {
      const { world: w, player } = world();
      const p = place(w, id, 180, 0);
      const edge = p.rect ? p.w / 2 : p.r;
      walk(w, 1, 0, 1.5);
      expect(player.x, id).toBeLessThanOrEqual(p.x - edge - 12 + 0.5);
      expect(player.x, id).toBeGreaterThan(p.x - edge - 12 - 2);
    }
  });

  it('정통으로 오는 탄을 막는다', () => {
    for (const id of HARD) {
      const { world: w, player } = world();
      const p = place(w, id, 220, 0);
      const s = pebble(w, player, 0, 0, 0, 7, 500);
      expect(s.alive, id).toBe(false);
      expect(s.reach, id).toBeLessThan(p.x);
    }
  });

  it('울타리 기둥과 등롱은 가늘어서 비껴 걸으면 거의 막지 않고, 비껴 가는 탄도 지나간다', () => {
    // 같은 자리에 그루터기(r 22)와 가는 것(r 9 · r 8)을 따로 세워 본다. 조약돌은 반지름 5 라 16 비끼면 가는 것은 스친다
    const offset = 16;
    const pass = (id: string | null): { bullet: boolean; ticks: number; drift: number } => {
      const { world: w, player } = world();
      const p = id === null ? null : place(w, id, 150, offset);
      const s = pebble(w, player, 0, 0, 0, 7, 400);
      let drift = 0;
      const ticks = runTicks(w, sec(3), { mx: 1 }, () => {
        drift = Math.max(drift, Math.abs(player.y));
        return player.x > 190;
      });
      expect(player.x, id ?? 'none').toBeGreaterThan(190);
      expect(p === null || !p.dead).toBe(true);
      return { bullet: s.alive, ticks, drift };
    };
    const open = pass(null);
    const stump = pass('geuruteogi');
    expect(stump.bullet).toBe(false);
    for (const id of ['ultari', 'deungrong']) {
      const thin = pass(id);
      expect(thin.bullet, id).toBe(true);
      expect(thin.ticks - open.ticks, id).toBeLessThanOrEqual(6);
      expect(thin.drift, id).toBeLessThan(12);
      expect(stump.ticks, id).toBeGreaterThan(thin.ticks);
    }
  });

  it('바위는 그루터기보다 넓게 막는다(가운데에서 30 비낀 탄: 바위는 막고 그루터기는 지나간다)', () => {
    const through = (id: string): boolean => {
      const { world: w, player } = world();
      place(w, id, 200, 30);
      return pebble(w, player, 0, 0, 0, 7, 400).alive;
    };
    expect(through('bawi')).toBe(false);
    expect(through('geuruteogi')).toBe(true);
  });

  it('수레와 포장마차는 긴 네모다: 끝 안쪽을 지나는 탄은 막히고 바깥은 지나간다', () => {
    for (const [id, half] of [
      ['sure', 48],
      ['pojangmacha', 75],
    ] as const) {
      const { world: w, player } = world();
      // 탄은 아래(+y)로 내리꽂는다. 네모의 가로 반 폭이 half 다
      place(w, id, 0, 150);
      expect(pebble(w, player, half - 6, -100, Math.PI / 2, 7, 500).alive, id).toBe(false);
      expect(pebble(w, player, half + 8, -100, Math.PI / 2, 7, 500).alive, id).toBe(true);
    }
  });

  it('포장마차 뒤에 서면 닭의 탄이 닿지 않는다', () => {
    const { world: w, player } = world();
    const stall = place(w, 'pojangmacha', 120, 0);
    const shooter = spawnTestEnemy(w, 'w1p.walker', 700, 400);
    holdStill(shooter);
    // 밤손님은 (0,0). 닭의 탄이 포장마차 너머에서 밤손님 쪽으로 날아온다
    for (const dy of [-30, 0, 30]) {
      const shot = enemyShot(w, shooter, 400, dy, Math.PI);
      expect(shot.reach, `dy ${dy}`).toBeLessThan(400 - stall.x);
    }
    expect(player.damageTaken).toBe(0);
  });
});

describe('기름통 gireumtong: 부서지면 터진다', () => {
  it('두 발에 터지고, 둘레 110 안의 닭은 곧바로 불 60 을 맞아 탄다', () => {
    const { world: w, player } = world();
    const barrel = place(w, 'gireumtong', 300, 0);
    const inner = spawnTestEnemy(w, 'w1p.walker', 380, 40);
    const outer = spawnTestEnemy(w, 'w1p.walker', 440, 0);
    holdStill(inner);
    holdStill(outer);
    expect(pebble(w, player, 0, 0, 0, 7, 500).alive).toBe(false);
    expect(barrel.hp).toBe(7);
    expect(inner.hp).toBe(1000);
    pebble(w, player, 0, 0, 0, 7, 500);
    expect(barrel.dead).toBe(true);
    // 닭에게는 전조 없이 곧바로
    expect(1000 - inner.hp).toBeGreaterThanOrEqual(60);
    expect(1000 - inner.hp).toBeLessThan(61);
    expect(hasStatus(inner, 'burn')).toBe(true);
    // 110 밖의 닭은 멀쩡하다
    expect(outer.hp).toBe(1000);
    expect(hasStatus(outer, 'burn')).toBe(false);
    // 화상: 초당 4 · 3초
    const after = inner.hp;
    runTicks(w, sec(3.5));
    expect(after - inner.hp).toBeGreaterThanOrEqual(8);
    expect(after - inner.hp).toBeLessThanOrEqual(13);
    expect(hasStatus(inner, 'burn')).toBe(false);
  });

  it('닭이 맞는 몫은 길목의 체력 배율을 따라간다(×2 면 120)', () => {
    const { world: w } = world(7, 2);
    const barrel = place(w, 'gireumtong', 300, 0);
    const e = spawnTestEnemy(w, 'w1p.walker', 340, 0);
    holdStill(e);
    const hp0 = e.hp;
    hitProp(w, barrel, Infinity, 0);
    expect(hp0 - e.hp).toBeGreaterThanOrEqual(120);
    expect(hp0 - e.hp).toBeLessThan(121);
  });

  it('밤손님에게는 0.45초 전조 원이 먼저 차고, 그 뒤에 14 가 들어간다', () => {
    const { world: w, player } = world();
    const barrel = place(w, 'gireumtong', 100, 0);
    hitProp(w, barrel, Infinity, 0);
    // 깨진 틱: 전조 원이 떴고 아직 아무도 다치지 않았다
    const warn = enemyZones(w, 'telegraph');
    expect(warn.length).toBe(1);
    expect(warn[0].x).toBe(barrel.x);
    expect(warn[0].shape).toEqual({ kind: 'circle', r: 110 });
    expect(PROP_BURST_WARN).toBe(0.45);
    runTicks(w, sec(0.4));
    expect(player.damageTaken).toBe(0);
    runTicks(w, sec(0.1));
    expect(player.damageTaken).toBeCloseTo(14 * w.threat, 5);
  });

  it('터진 자리에 불이 3초 남는다: 불 안(80)은 거듭 다치고, 그 밖은 터질 때 한 번뿐, 110 밖은 멀쩡하다', () => {
    const take = (dist: number): { blast: number; total: number; fireLeft: number; fireGone: boolean } => {
      const { world: w, player } = world();
      const barrel = place(w, 'gireumtong', dist, 0);
      hitProp(w, barrel, Infinity, 0);
      const fire = enemyZones(w, 'fire');
      expect(fire.length).toBe(1);
      expect(fire[0].shape).toEqual({ kind: 'circle', r: 80 });
      expect(fire[0].x).toBe(barrel.x);
      runTicks(w, sec(0.5));
      const blast = player.damageTaken;
      runTicks(w, sec(2.5));
      const fireLeft = enemyZones(w, 'fire').length;
      runTicks(w, sec(0.7));
      return { blast, total: player.damageTaken, fireLeft, fireGone: enemyZones(w, 'fire').length === 0 };
    };
    const near40 = take(40);
    const edge100 = take(100);
    const far160 = take(160);
    // 터짐 한 번: 14
    expect(near40.blast).toBeCloseTo(14, 5);
    expect(edge100.blast).toBeCloseTo(14, 5);
    expect(far160.blast).toBe(0);
    // 불 안에 선 밤손님은 4 씩 더 다친다. 불 밖(100)은 터짐 한 번뿐
    expect(near40.total - near40.blast).toBeGreaterThanOrEqual(8);
    expect((near40.total - near40.blast) % 4).toBeCloseTo(0, 5);
    expect(edge100.total).toBeCloseTo(14, 5);
    expect(far160.total).toBe(0);
    // 3초 뒤 불이 꺼진다
    for (const r of [near40, edge100, far160]) {
      expect(r.fireLeft).toBe(1);
      expect(r.fireGone).toBe(true);
    }
  });

  it('터짐이 닿는 옆 기름통은 따라 터지고, 곁의 장독도 깨진다. 먼 통은 남는다', () => {
    const { world: w, player } = world();
    const a = place(w, 'gireumtong', 300, 0);
    const b = place(w, 'gireumtong', 400, 0);
    const far = place(w, 'gireumtong', 640, 0);
    const jar = place(w, 'jangdok', 300, 110);
    const e = spawnTestEnemy(w, 'w1p.walker', 480, 0);
    holdStill(e);
    // 밤손님의 탄으로 첫 통을 깬다
    pebble(w, player, 0, 0, 0, 7, 500);
    pebble(w, player, 0, 0, 0, 7, 500);
    expect(a.dead).toBe(true);
    expect(b.dead).toBe(true);
    expect(jar.dead).toBe(true);
    expect(far.dead).toBe(false);
    expect(far.hp).toBe(14);
    // 둘이 터졌으니 전조 원도 불도 둘
    expect(enemyZones(w, 'telegraph').length).toBe(2);
    expect(enemyZones(w, 'fire').length).toBe(2);
    // 첫 통(300)에서는 닿지 않는 닭(480)이 따라 터진 통(400)에는 맞았다
    expect(1000 - e.hp).toBeGreaterThanOrEqual(60);
    expect(w.breakables).toBe(1);
  });

  it('터져서 쓰러진 닭은 통을 깬 밤손님이 잡은 것으로 친다', () => {
    const { world: w, player, log } = world();
    place(w, 'gireumtong', 300, 0);
    const e = spawnTestEnemy(w, 'w1p.weak', 360, 0);
    holdStill(e);
    pebble(w, player, 0, 0, 0, 7, 500);
    pebble(w, player, 0, 0, 0, 7, 500);
    runTicks(w, 2);
    expect(e.dead).toBe(true);
    const kill = log.kills.find((k) => k.defId === 'w1p.weak');
    expect(kill).toBeDefined();
    expect(kill!.source).toEqual({ kind: 'env', id: 'gireumtong' });
    expect(sim(player).kills).toBe(1);
  });

  it('닭의 탄은 막기만 하고 터뜨리지 않는다. 밤손님의 장판은 터뜨린다', () => {
    const { world: w, player } = world();
    const shooter = spawnTestEnemy(w, 'w1p.walker', 600, 500);
    holdStill(shooter);
    const barrel = place(w, 'gireumtong', 400, -200);
    const shot = enemyShot(w, shooter, 200, -200, 0);
    expect(shot.reach).toBeLessThan(barrel.x - 200);
    expect(barrel.hp).toBe(14);
    expect(enemyZones(w, 'telegraph').length).toBe(0);
    playerCtx(player).zone({ x: 400, y: -200, shape: { kind: 'circle', r: 30 }, visual: 'frost', duration: 1, tick: 0.25, damage: 8, raw: true });
    runTicks(w, sec(1.2), {}, () => barrel.dead);
    expect(barrel.dead).toBe(true);
    expect(enemyZones(w, 'fire').length).toBe(1);
  });
});

describe('진짜 콘텐츠와 함께: 족제비 · 새총 · 초경 닭', () => {
  /** 기본 시험 세상: 족제비가 새총을 들고 초경에 선다(소품은 걷혀 있고, 닭은 저절로 나오지 않는다) */
  const real = (seed: number): ReturnType<typeof makeTestWorld> => {
    const made = makeTestWorld({ seed });
    sim(made.player).iframes = 0;
    return made;
  };

  it('새총으로 기름통을 쏘면 곁의 암탉 무리가 한꺼번에 쓰러지고 장독도 깨진다. 처치는 쏜 밤손님 몫이다', () => {
    for (const seed of [5, 6]) {
      const { world: w, player, log } = real(seed);
      const barrel = place(w, 'gireumtong', 240, 0);
      const jar = place(w, 'jangdok', 300, 100);
      const flock = spawnTestFlock(
        w,
        [
          { enemy: 'amtak', count: 1 },
          { enemy: 'byeongari', count: 5 },
        ],
        330,
        0,
      );
      // 통이 터지기 직전까지 터짐 안(100)에 있던 닭을 적어 둔다
      let near: Enemy[] = [];
      const ticks = runTicks(w, sec(3), { fire: true, aim: 0 }, () => {
        if (barrel.dead) return true;
        near = flock.filter((e) => !e.dead && Math.hypot(e.x - barrel.x, e.y - barrel.y) < 100);
        return false;
      });
      expect(barrel.dead, `seed ${seed}`).toBe(true);
      expect(ticks).toBeLessThan(sec(1.5));
      expect(near.length).toBeGreaterThanOrEqual(4);
      runTicks(w, 2);
      for (const e of near) expect(e.dead, `${e.defId} seed ${seed}`).toBe(true);
      const byBarrel = log.kills.filter((k) => k.source.kind === 'env' && k.source.id === 'gireumtong');
      expect(byBarrel.length).toBeGreaterThanOrEqual(near.length);
      expect(sim(player).kills).toBeGreaterThanOrEqual(near.length);
      expect(jar.dead).toBe(true);
      // 밤손님은 터짐(110) 밖에서 쐈으니 멀쩡하다
      runTicks(w, sec(1));
      expect(player.damageTaken).toBe(0);
    }
  });

  it('포장마차 뒤에 서면 모이주머니의 모이가 닿지 않는다(가림이 없으면 맞는다)', () => {
    const duel = (cover: boolean): { taken: number; shots: number } => {
      const { world: w, player } = real(3);
      if (cover) place(w, 'pojangmacha', 140, 0);
      spawnTestEnemy(w, 'moijumeoni', 360, 0);
      const seen = new Set<number>();
      runTicks(w, sec(6), {}, () => {
        for (const p of w.projectiles) if (p.team === 1) seen.add(p.id);
        return false;
      });
      return { taken: player.damageTaken, shots: seen.size };
    };
    const open = duel(false);
    const hidden = duel(true);
    expect(open.taken).toBeGreaterThan(0);
    expect(hidden.shots).toBeGreaterThanOrEqual(6);
    expect(hidden.taken).toBe(0);
  });

  it('장닭의 돌진은 수레 · 바위 · 포장마차에 막혀 늦게 닿는다. 그래도 끝내는 돌아 나온다', () => {
    const firstHit = (id: string | null): number => {
      const { world: w, player } = real(3);
      if (id !== null) place(w, id, 160, 0);
      spawnTestEnemy(w, 'jangdak', 420, 0);
      let at = -1;
      runTicks(w, sec(12), {}, () => {
        if (player.damageTaken > 0) at = w.time;
        return at >= 0;
      });
      return at;
    };
    const open = firstHit(null);
    expect(open).toBeGreaterThan(0);
    for (const id of ['sure', 'bawi', 'pojangmacha']) {
      const t = firstHit(id);
      expect(t, id).toBeGreaterThan(open + 2);
      expect(t, id).toBeLessThan(12);
    }
  });

  it('새총으로 모이통을 부수고 걸어가면 낟알 묶음을 줍는다', () => {
    for (const seed of [1, 2]) {
      const { world: w, player, log } = real(seed);
      const trough = place(w, 'moitong', 200, 0);
      runTicks(w, sec(4), { fire: true, aim: 0 }, () => trough.dead);
      expect(trough.dead).toBe(true);
      expect(log.xp).toBe(0);
      walk(w, 1, 0, 1.5);
      expect(player.x).toBeGreaterThan(trough.x);
      expect(log.xp).toBeGreaterThanOrEqual(5);
    }
  });

  it('초경 싸움터에 깔린 소품: 30초 싸움 내내 아무도 소품 속에 들어가지 않고, 빗나간 탄이 부순다', () => {
    const inside = (p: SimProp, x: number, y: number, r: number): boolean => {
      if (p.rect) {
        const dx = Math.max(0, Math.abs(x - p.x) - p.w / 2);
        const dy = Math.max(0, Math.abs(y - p.y) - p.h / 2);
        return dx * dx + dy * dy < r * r;
      }
      return Math.hypot(x - p.x, y - p.y) < p.r + r;
    };
    let broken = 0;
    for (const seed of [1, 3]) {
      const { world: w, player, log } = makeTestWorld({ seed, props: true, idle: false });
      const props = w.props as SimProp[];
      // 초경은 장독 · 짚더미 · 울타리 기둥을 늘 깐다(설계서는 모이통 · 수레 · 그루터기 · 횃대도 깐다)
      const kinds = new Set(props.map((p) => p.defId));
      for (const id of ['jangdok', 'jipdeomi', 'ultari']) expect(kinds.has(id), id).toBe(true);
      let overlaps = 0;
      runTicks(
        w,
        sec(30),
        (t) => {
          // 가장 가까운 닭을 쏘며 천천히 원을 그리고 걷는다
          let aim = 0;
          let best = Infinity;
          for (const e of w.enemies) {
            if (e.dead || e.spawnT > 0) continue;
            const d = Math.hypot(e.x - player.x, e.y - player.y);
            if (d < best) {
              best = d;
              aim = Math.atan2(e.y - player.y, e.x - player.x);
            }
          }
          return [input({ fire: true, aim, mx: Math.cos(t * 0.01) * 0.6, my: Math.sin(t * 0.01) * 0.6 })];
        },
        () => {
          for (const p of props) {
            if (!p.solid || p.dead) continue;
            if (inside(p, player.x, player.y, sim(player).radius - 2)) overlaps++;
            for (const e of w.enemies) if (!e.dead && !e.flying && inside(p, e.x, e.y, e.radius - 2)) overlaps++;
          }
          return false;
        },
      );
      expect(overlaps, `seed ${seed}`).toBe(0);
      expect(log.kills.length).toBeGreaterThan(5);
      const dead = props.filter((p) => p.dead);
      for (const p of dead) expect(p.destructible, p.defId).toBe(true);
      expect(w.breakables).toBe(props.filter((p) => p.destructible && !p.dead).length);
      broken += dead.length;
    }
    expect(broken).toBeGreaterThan(0);
  });
});
