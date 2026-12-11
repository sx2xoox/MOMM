/**
 * W2 소품 ㄴ 9 (docs/plan/enemies.md §11). 소품마다 작은 싸움터에 세워 설계서가 적은 꼴이 실제로 나는지 본다:
 * 걸음을 막는가 · 탄을 막는가 · 몇 발에 부서지는가 · 장판에 부서지는가 · 무엇을 얼마나 떨어뜨리는가.
 * 게임 콘텐츠의 밤손님·닭은 다른 묶음이 고쳐 쓰는 중이라, 수가 단순한 시험용 밤손님·닭·경을 여기서 따로 세운다(id 는 'w2p.').
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import type { ChickenLook } from '@/render/look';
import type { SimPlayer, SimProp } from '@/sim/internal';
import { hitProp } from '@/sim/projectiles';
import { defineBiome, defineCharacter, defineEnemy, defineWeapon, Props } from '@/sim/registry';
import { enemyCtx, holdStill, makeTestWorld, playerCtx, removeSkill, runTicks, spawnTestEnemy } from '@/sim/testkit';
import type { Enemy, PickupKind, Player, PropDef } from '@/sim/types';
import type { World } from '@/sim/world';

// ── 시험용 밤손님 · 닭 · 경 ─────────────────────────────────────────────
const T = (ko: string): { ko: string } => ({ ko });
const ICON = { motif: 'question' };
const LOOK: ChickenLook = { body: 'hen', size: 28, palette: { body: '#c8b79a' } };

defineWeapon({
  id: 'w2p.none',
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
  id: 'w2p.char',
  name: T('시험 손님'),
  epithet: T('시험용'),
  blurb: [T('시험한다.')],
  rig: 'jokjebi',
  base: { maxHp: 100, moveSpeed: 190, critChance: 0 },
  weapon: 'w2p.none',
  passive: { name: T('없음'), desc: T('없다.') },
  active: { name: T('없음'), desc: T('없다.'), cooldown: 99, icon: ICON, cast() {} },
  dash: { dist: 120, time: 0.2, iframes: 0.3, cooldown: 1, charges: 2 },
});

defineEnemy({
  id: 'w2p.walker',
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

const MINE = ['dungji', 'aldeomi', 'seoksun', 'jajak', 'ppuri', 'hwaro', 'jangseungdol', 'sotdae', 'hwaetdae'] as const;
const HARD = ['seoksun', 'jajak', 'ppuri', 'hwaro', 'jangseungdol', 'sotdae'] as const;

defineBiome({
  id: 'w2p.gul',
  act: 3,
  name: T('시험 굴'),
  place: T('소품만 있는 굴'),
  ground: 'hatchery',
  ambient: { night: '#101018', fog: '#202030', light: '#e0c080' },
  props: MINE.map((prop) => ({ prop, density: 1.2 })),
  spawns: [{ enemy: 'w2p.walker', cost: 3, weight: 1 }],
  elites: [],
  bosses: ['saebyeokjabi'],
  arena: { w: [2600, 2600], h: [1700, 1700] },
  jangdan: 0,
});

// ── 도우미 ─────────────────────────────────────────────────────────────
const sec = (s: number): number => Math.round(s * 60);
const sim = (p: Player): SimPlayer => p as SimPlayer;

function world(seed = 7): { world: World; player: Player } {
  const { world, player } = makeTestWorld({ charId: 'w2p.char', seed });
  return { world, player };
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

/** 소품 n 개를 차례로 부숴 떨어진 것을 센다(틱을 돌리지 않으니 줍지 않는다) */
function breakMany(id: string, n: number, seed: number): { count: Record<string, number>; values: Record<string, Set<number>> } {
  const { world: w } = world(seed);
  const count: Record<string, number> = {};
  const values: Record<string, Set<number>> = {};
  for (let i = 0; i < n; i++) {
    const prop = place(w, id, 600 + (i % 5) * 4, -300 + Math.floor(i / 5) * 4);
    const before = w.pickups.length;
    hitProp(w, prop, Infinity, 0);
    expect(prop.dead).toBe(true);
    for (const pk of w.pickups.slice(before)) {
      count[pk.kind] = (count[pk.kind] ?? 0) + 1;
      (values[pk.kind] ??= new Set()).add(pk.value);
    }
  }
  return { count, values };
}

/** 이항 분포의 4 표준편차 안인가 */
function near(k: number, n: number, p: number): boolean {
  const sd = Math.sqrt(n * p * (1 - p));
  return Math.abs(k - n * p) <= 4 * sd + 1;
}

// ── 시험 ───────────────────────────────────────────────────────────────

describe('W2 소품 ㄴ: 설계서의 꼴', () => {
  const PLAN: Record<(typeof MINE)[number], { name: string; solid: boolean; r?: number; rect?: [number, number]; hp?: number }> = {
    dungji: { name: '둥지', solid: false, r: 30, hp: 22 },
    aldeomi: { name: '알 더미', solid: true, r: 26, hp: 34 },
    seoksun: { name: '석순', solid: true, r: 20 },
    jajak: { name: '자작나무', solid: true, r: 14 },
    ppuri: { name: '큰 뿌리', solid: true, rect: [130, 40] },
    hwaro: { name: '화로', solid: true, r: 18 },
    jangseungdol: { name: '돌장승', solid: true, r: 22 },
    sotdae: { name: '솟대', solid: true, r: 7 },
    hwaetdae: { name: '횃대', solid: true, rect: [90, 14], hp: 26 },
  };

  it('경에 깔면 아홉 다 설계서의 크기 · 막음 · 체력으로 놓인다', () => {
    const { world: w } = makeTestWorld({ charId: 'w2p.char', props: true, spec: { biomeId: 'w2p.gul' } });
    expect(w.arena.biomeId).toBe('w2p.gul');
    const props = w.props as SimProp[];
    for (const id of MINE) {
      const plan = PLAN[id];
      const def: PropDef = Props.get(id);
      expect(def.name.ko).toBe(plan.name);
      expect(def.rig).toBe(id);
      const mine = props.filter((p) => p.defId === id);
      expect(mine.length, id).toBeGreaterThan(0);
      for (const p of mine) {
        expect(p.solid, id).toBe(plan.solid);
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
    // 부서지는 것은 둥지 · 알 더미 · 횃대 셋뿐이다
    const breakable = new Set(props.filter((p) => p.destructible).map((p) => p.defId));
    expect([...breakable].sort()).toEqual(['aldeomi', 'dungji', 'hwaetdae']);
    expect(w.breakables).toBe(props.filter((p) => p.destructible).length);
  });
});

describe('둥지 dungji: 막지 않는다', () => {
  it('밤손님이 밟고 지나간다', () => {
    const { world: w, player } = world();
    const nest = place(w, 'dungji', 120, 0);
    let crossed = false;
    runTicks(w, sec(1.6), { mx: 1 }, () => {
      if (Math.abs(player.x - nest.x) < 6 && Math.abs(player.y) < 6) crossed = true;
      return false;
    });
    expect(crossed).toBe(true);
    expect(player.x).toBeGreaterThan(nest.x + nest.r + 12);
    expect(nest.dead).toBe(false);
  });

  it('닭도 가로질러 걸어간다(알 더미라면 둘레로 돈다)', () => {
    for (const [id, expectCross] of [['dungji', true], ['aldeomi', false]] as const) {
      const { world: w, player } = world();
      // 밤손님은 (0,0), 둥지는 (200,0), 닭은 (400,0): 닭이 곧장 오면 둥지 한가운데를 지난다
      const prop = place(w, id, 200, 0);
      const e = spawnTestEnemy(w, 'w2p.walker', 400, 0);
      let closest = Infinity;
      runTicks(w, sec(4), {}, () => {
        closest = Math.min(closest, Math.hypot(e.x - prop.x, e.y - prop.y));
        return e.x < prop.x - 60;
      });
      expect(e.x, id).toBeLessThan(prop.x);
      if (expectCross) expect(closest, id).toBeLessThan(8);
      else expect(closest, id).toBeGreaterThanOrEqual(prop.r + 12 - 0.5);
      expect(player.hp).toBe(player.maxHp);
    }
  });

  it('밤손님의 탄은 한 번 긁고 지나가고, 네 발째에 부서진다', () => {
    const { world: w, player } = world();
    const nest = place(w, 'dungji', 200, 0);
    // 한 발: 지나가며 7 을 깎는다
    const one = pebble(w, player, 0, 0, 0, 7, 500);
    expect(one.alive).toBe(true);
    expect(one.reach).toBeGreaterThan(nest.x + nest.r);
    expect(nest.hp).toBe(15);
    // 셋째까지는 버틴다(21 < 22)
    pebble(w, player, 0, 0, 0, 7, 500);
    pebble(w, player, 0, 0, 0, 7, 500);
    expect(nest.hp).toBe(1);
    expect(nest.dead).toBe(false);
    const fourth = pebble(w, player, 0, 0, 0, 7, 500);
    expect(nest.dead).toBe(true);
    expect(fourth.alive).toBe(true);
  });

  it('닭의 탄은 그냥 지나간다(맞지도 막지도 않는다)', () => {
    const { world: w } = world();
    const shooter = spawnTestEnemy(w, 'w2p.walker', 600, 500);
    holdStill(shooter);
    const nest = place(w, 'dungji', 400, -200);
    const shot = enemyShot(w, shooter, 200, -200, 0);
    expect(shot.reach).toBeGreaterThan(nest.x - 200 + nest.r + 20);
    expect(nest.hp).toBe(22);
  });

  it('밤손님의 장판에 부서진다', () => {
    const { world: w, player } = world();
    const nest = place(w, 'dungji', 300, 0);
    playerCtx(player).zone({ x: 300, y: 0, shape: { kind: 'circle', r: 40 }, visual: 'fire', duration: 1, tick: 0.25, damage: 8, raw: true });
    runTicks(w, sec(1.2), {}, () => nest.dead);
    expect(nest.dead).toBe(true);
  });
});

describe('알 더미 aldeomi: 막고, 부수면 쏟아진다', () => {
  it('걸음을 막는다. 부서진 뒤에는 지나간다', () => {
    const { world: w, player } = world();
    const pile = place(w, 'aldeomi', 120, 0);
    walk(w, 1, 0, 1.2);
    expect(player.x).toBeLessThanOrEqual(pile.x - pile.r - 12 + 0.5);
    expect(Math.abs(player.y)).toBeLessThan(1);
    hitProp(w, pile, Infinity, 0);
    walk(w, 1, 0, 1.2);
    expect(player.x).toBeGreaterThan(pile.x + pile.r);
  });

  it('탄을 막고, 다섯 발째에 부서진다(34 = 7 × 5 − 1)', () => {
    const { world: w, player } = world();
    const pile = place(w, 'aldeomi', 200, 0);
    for (let i = 1; i <= 4; i++) {
      const s = pebble(w, player, 0, 0, 0, 7, 500);
      expect(s.alive).toBe(false);
      expect(s.reach).toBeLessThan(pile.x);
      expect(pile.hp).toBe(34 - 7 * i);
    }
    expect(pile.dead).toBe(false);
    pebble(w, player, 0, 0, 0, 7, 500);
    expect(pile.dead).toBe(true);
    // 부서진 자리는 탄이 지나간다
    expect(pebble(w, player, 0, 0, 0, 7, 500).alive).toBe(true);
  });

  it('닭의 탄은 막기만 한다', () => {
    const { world: w } = world();
    const shooter = spawnTestEnemy(w, 'w2p.walker', 600, 500);
    holdStill(shooter);
    const pile = place(w, 'aldeomi', 400, -200);
    const shot = enemyShot(w, shooter, 200, -200, 0);
    expect(shot.reach).toBeLessThan(pile.x - 200);
    expect(pile.hp).toBe(34);
  });
});

describe('횃대 hwaetdae: 길고 낮게 막고, 부서진다', () => {
  it('긴 쪽으로 걸음과 탄을 막고, 짧은 쪽 끝을 비껴가는 탄은 지나간다', () => {
    const { world: w, player } = world();
    // 가로 90 · 세로 14. 밤손님은 위(−y)에서 아래로 걷는다
    const perch = place(w, 'hwaetdae', 0, 100);
    walk(w, 0, 1, 1.2);
    expect(player.y).toBeLessThanOrEqual(perch.y - 7 - 12 + 0.5);
    // 횃대 끝(가로 45) 안쪽 40 을 지나는 탄은 막히고, 바깥 55 를 지나는 탄은 지나간다
    expect(pebble(w, player, 40, -100, Math.PI / 2, 7, 400).alive).toBe(false);
    expect(perch.hp).toBe(19);
    expect(pebble(w, player, 55, -100, Math.PI / 2, 7, 400).alive).toBe(true);
    expect(perch.hp).toBe(19);
  });

  it('네 발째에 부서지고, 그 뒤로는 길이 열린다', () => {
    const { world: w, player } = world();
    const perch = place(w, 'hwaetdae', 0, 100);
    for (let i = 0; i < 3; i++) pebble(w, player, 0, -50, Math.PI / 2, 7, 400);
    expect(perch.hp).toBe(5);
    expect(perch.dead).toBe(false);
    pebble(w, player, 0, -50, Math.PI / 2, 7, 400);
    expect(perch.dead).toBe(true);
    walk(w, 0, 1, 1.2);
    expect(player.y).toBeGreaterThan(perch.y + 20);
  });
});

describe('떨굼 표대로 떨어진다', () => {
  const N = 300;

  it('둥지: 낟알 3 이 40% · 깃털 1 이 8%', () => {
    const { count, values } = breakMany('dungji', N, 11);
    expect(near(count.xp ?? 0, N, 0.4)).toBe(true);
    expect(near(count.feather ?? 0, N, 0.08)).toBe(true);
    expect(count.feather ?? 0).toBeGreaterThan(0);
    expect([...values.xp]).toEqual([3]);
    expect([...values.feather]).toEqual([1]);
    expect(Object.keys(count).sort()).toEqual(['feather', 'xp']);
  });

  it('알 더미: 낟알 4 가 60% · 엽전 3 이 25% · 홍시가 5%', () => {
    const { count, values } = breakMany('aldeomi', N, 12);
    expect(near(count.xp ?? 0, N, 0.6)).toBe(true);
    expect(near(count.coin ?? 0, N, 0.25)).toBe(true);
    expect(near(count.heal ?? 0, N, 0.05)).toBe(true);
    expect(count.heal ?? 0).toBeGreaterThan(0);
    expect([...values.xp]).toEqual([4]);
    expect([...values.coin]).toEqual([3]);
    expect(Object.keys(count).sort()).toEqual(['coin', 'heal', 'xp']);
  });

  it('횃대: 낟알 2 가 40% · 깃털 1 이 10%', () => {
    const { count, values } = breakMany('hwaetdae', N, 13);
    expect(near(count.xp ?? 0, N, 0.4)).toBe(true);
    expect(near(count.feather ?? 0, N, 0.1)).toBe(true);
    expect(count.feather ?? 0).toBeGreaterThan(0);
    expect([...values.xp]).toEqual([2]);
    expect([...values.feather]).toEqual([1]);
    expect(Object.keys(count).sort()).toEqual(['feather', 'xp']);
  });

  it('주우면 그 몫이 든다(알 더미 하나를 깨고 걸어가 낟알 4 와 엽전 3 을 줍는다)', () => {
    // 낟알과 엽전이 함께 떨어질 때까지 씨앗을 바꿔 가며 깬다
    for (let seed = 1; seed < 80; seed++) {
      const { world: w, player, log } = makeTestWorld({ charId: 'w2p.char', seed });
      const pile = place(w, 'aldeomi', 160, 0);
      hitProp(w, pile, Infinity, 0);
      const dropped = w.pickups.filter((p) => !p.dead).map((p) => p.kind as PickupKind);
      if (!dropped.includes('xp') || !dropped.includes('coin')) continue;
      expect(log.xp).toBe(0);
      expect(log.coins).toBe(0);
      walk(w, 1, 0, 1.5);
      expect(sim(player).x).toBeGreaterThan(pile.x);
      expect(log.xp).toBe(4);
      expect(log.coins).toBe(3);
      expect(w.pickups.filter((p) => !p.dead && (p.kind === 'xp' || p.kind === 'coin')).length).toBe(0);
      return;
    }
    throw new Error('낟알과 엽전이 함께 떨어진 적이 없다');
  });
});

describe('부서지지 않는 여섯: 석순 · 자작나무 · 큰 뿌리 · 화로 · 돌장승 · 솟대', () => {
  it('아무리 세게 맞아도, 장판에 덮여도 그대로다', () => {
    const { world: w, player } = world();
    const props = HARD.map((id, i) => place(w, id, -500 + i * 200, -300));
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

  it('밤손님의 탄을 막는다', () => {
    for (const id of HARD) {
      const { world: w, player } = world();
      const p = place(w, id, 200, 0);
      const s = pebble(w, player, 0, 0, 0, 7, 500);
      expect(s.alive, id).toBe(false);
      expect(s.reach, id).toBeLessThan(p.x);
    }
  });

  it('걸음을 막는다(한가운데로 걸어 들어가면 겉에서 멈춘다)', () => {
    for (const id of HARD) {
      const { world: w, player } = world();
      const p = place(w, id, 150, 0);
      const edge = p.rect ? p.w / 2 : p.r;
      walk(w, 1, 0, 1.2);
      expect(player.x, id).toBeLessThanOrEqual(p.x - edge - 12 + 0.5);
      expect(player.x, id).toBeGreaterThan(p.x - edge - 12 - 2);
    }
  });

  it('솟대는 가늘어서 비껴 걸으면 거의 막지 않고, 탄도 정통으로 와야 막는다', () => {
    // 같은 자리에 석순(r 20)과 솟대(r 7)를 따로 세워 본다
    const offset = 14;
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
    const sot = pass('sotdae');
    const seok = pass('seoksun');
    expect(sot.bullet).toBe(true);
    expect(seok.bullet).toBe(false);
    // 솟대 곁은 빈 땅을 곧장 걷는 것과 거의 같은 걸음으로 지나간다(0.1초 안). 석순은 더 오래 붙든다
    expect(sot.ticks - open.ticks).toBeLessThanOrEqual(6);
    expect(sot.drift).toBeLessThan(12);
    expect(seok.ticks).toBeGreaterThan(sot.ticks);
    // 정통으로 온 탄은 솟대도 막는다
    const { world: w, player } = world();
    place(w, 'sotdae', 150, 0);
    expect(pebble(w, player, 0, 0, 0, 7, 400).alive).toBe(false);
  });

  it('큰 뿌리는 긴 네모다: 옆으로 길게 막고, 위아래로는 얇다', () => {
    const { world: w, player } = world();
    // 가로 130 · 세로 40. 반지름으로 치면 65 이지만 판정은 네모다
    const root = place(w, 'ppuri', 0, 150);
    // 가운데에서 50 비낀 자리로 내려와도 막힌다(원 20 이었다면 지나갔다)
    sim(player).x = sim(player).px = 50;
    walk(w, 0, 1, 1.2);
    expect(player.y).toBeLessThanOrEqual(root.y - 20 - 12 + 0.5);
    // 가로로 날아가는 탄이 뿌리 한가운데에서 30 위를 지나면 지나간다(원 65 였다면 막혔다)
    expect(pebble(w, player, -200, root.y - 30, 0, 7, 400).alive).toBe(true);
    expect(pebble(w, player, -200, root.y, 0, 7, 400).alive).toBe(false);
  });

  it('화로는 곁에 서 있어도 다치지 않고, 바닥에 아무것도 깔지 않는다', () => {
    const { world: w, player } = world();
    place(w, 'hwaro', 40, 0);
    walk(w, 1, 0, 0.5);
    expect(player.x).toBeLessThanOrEqual(40 - 18 - 12 + 0.5);
    runTicks(w, sec(4));
    expect(player.hp).toBe(player.maxHp);
    expect(w.zones.length).toBe(0);
  });
});

// ── 게임 콘텐츠와 함께 ─────────────────────────────────────────────────
// 족제비의 새총(p.pebble 7), 암탉, 혼불(eb.wisp), 후계란의 굴러 박기, 기름통의 터짐을 그대로 쓴다.
// 시작 재주(쥐불놀이)는 저절로 나가 소품을 치므로 뺀다.

function realWorld(seed = 7): { world: World; player: Player } {
  const { world: w, player } = makeTestWorld({ seed });
  removeSkill(player, 'jwibulnori');
  return { world: w, player };
}

describe('게임 콘텐츠와 함께: 새총 · 암탉 · 혼불 · 후계란 · 기름통', () => {
  /** 밤손님(0,0) → 소품(150,0) → 세워 둔 암탉(300,0). 새총을 4초 쏘며 암탉이 처음 맞은 틱과 소품이 부서진 틱을 잰다 */
  const duel = (id: string | null): { hit: number; broke: number; prop: SimProp | null; henDead: boolean } => {
    const { world: w } = realWorld();
    const prop = id === null ? null : place(w, id, 150, 0);
    const hen = spawnTestEnemy(w, 'amtak', 300, 0);
    holdStill(hen);
    let t = 0;
    let hit = -1;
    let broke = -1;
    runTicks(w, sec(4), { fire: true, aim: 0 }, () => {
      t++;
      if (hit < 0 && hen.hp < hen.maxHp) hit = t;
      if (prop !== null && broke < 0 && prop.dead) broke = t;
      return hen.dead;
    });
    return { hit, broke, prop, henDead: hen.dead };
  };

  it('새총으로 닭을 쏘면 둥지는 저절로 깨지고, 알 더미 · 횃대는 깨질 때까지 가리고, 석순은 끝내 가린다', () => {
    const open = duel(null);
    expect(open.hit).toBeGreaterThan(0);
    expect(open.henDead).toBe(true);

    // 둥지: 탄이 지나가므로 암탉은 빈 땅과 같은 틱에 맞는다. 쏘다 보면 둥지가 저절로 깨진다
    const nest = duel('dungji');
    expect(nest.hit).toBe(open.hit);
    expect(nest.broke).toBeGreaterThan(nest.hit);
    expect(nest.henDead).toBe(true);

    // 알 더미 · 횃대: 깨지기 전에는 한 발도 닿지 않는다
    for (const id of ['aldeomi', 'hwaetdae']) {
      const r = duel(id);
      expect(r.broke, id).toBeGreaterThan(0);
      expect(r.hit, id).toBeGreaterThan(r.broke);
    }

    // 석순: 4초 동안 한 발도 닿지 않고 그대로다
    const rock = duel('seoksun');
    expect(rock.hit).toBe(-1);
    expect(rock.prop!.dead).toBe(false);
  });

  it('석순은 혼불을 끈다(삼경의 약속)', () => {
    const wisp = (block: boolean): number => {
      const { world: w, player } = realWorld();
      if (block) place(w, 'seoksun', 150, 0);
      const shooter = spawnTestEnemy(w, 'amtak', 340, 0);
      holdStill(shooter);
      enemyCtx(w).shoot(shooter, { proj: 'eb.wisp', x: 300, y: 0, angle: Math.PI, speed: 120, damage: 8, life: 4.5 });
      runTicks(w, sec(4.5));
      expect(w.projectiles.filter((p) => !p.dead).length).toBe(0);
      return player.maxHp - player.hp;
    };
    expect(wisp(false)).toBeGreaterThan(0);
    expect(wisp(true)).toBe(0);
  });

  it('석순은 굴러오는 후계란을 멈춘다(삼경의 약속)', () => {
    const roll = (block: boolean): { hurt: number; minX: number; gap: number; telegraphs: number } => {
      const { world: w, player } = realWorld();
      if (block) place(w, 'seoksun', 150, 0);
      const egg = spawnTestEnemy(w, 'hugyeran', 320, 0);
      let minX = Infinity;
      let gap = Infinity;
      let telegraphs = 0;
      runTicks(w, sec(2.6), {}, () => {
        minX = Math.min(minX, egg.x);
        gap = Math.min(gap, Math.hypot(egg.x - 150, egg.y) - egg.radius - 20);
        telegraphs = Math.max(telegraphs, w.zones.filter((z) => z.visual === 'telegraph').length);
        return player.hp < player.maxHp;
      });
      return { hurt: player.maxHp - player.hp, minX, gap, telegraphs };
    };
    const open = roll(false);
    expect(open.telegraphs).toBeGreaterThan(0);
    expect(open.hurt).toBeGreaterThan(0);
    const blocked = roll(true);
    expect(blocked.telegraphs).toBeGreaterThan(0);
    expect(blocked.hurt).toBe(0);
    // 알은 석순에 부딪혀 겉에서 멈추고, 석순을 넘어오지 못한다
    expect(blocked.gap).toBeLessThan(2);
    expect(blocked.gap).toBeGreaterThan(-1);
    expect(blocked.minX).toBeGreaterThan(150);
    expect(open.minX).toBeLessThan(150);
  });

  it('닭의 탄은 부서지지 않는 여섯에 막힌다', () => {
    for (const id of HARD) {
      const { world: w } = realWorld();
      const shooter = spawnTestEnemy(w, 'amtak', 600, 500);
      holdStill(shooter);
      const p = place(w, id, 400, -200);
      const shot = enemyShot(w, shooter, 200, -200, 0);
      expect(shot.reach, id).toBeLessThan(p.x - 200);
    }
  });

  it('닭의 걸음: 자작나무는 조금 붙들고, 큰 뿌리는 낮은 담처럼 둘러 가게 한다', () => {
    // 암탉이 (0, 320) 에서 밤손님(0, 0)에게 온다. 그 사이 (0, 150) 에 소품 하나
    const arrive = (id: string | null): number => {
      const { world: w, player } = realWorld();
      if (id !== null) place(w, id, 0, 150);
      const hen = spawnTestEnemy(w, 'amtak', 0, 320);
      return runTicks(w, sec(12), {}, () => Math.hypot(hen.x - player.x, hen.y - player.y) < 120);
    };
    const open = arrive(null);
    const birch = arrive('jajak');
    const stone = arrive('jangseungdol');
    const root = arrive('ppuri');
    expect(root).toBeLessThan(sec(12));
    expect(birch).toBeGreaterThan(open);
    expect(birch - open).toBeLessThan(sec(0.6));
    // 같은 자리의 돌장승(지름 44)보다 갑절 넘게 붙든다: 옆으로 130 이나 되는 담이다
    expect(root - open).toBeGreaterThan(2 * (stone - open));
  });

  it('기름통이 터지면 곁의 둥지 · 알 더미 · 횃대가 함께 부서지고, 석순 · 돌장승과 먼 알 더미는 그대로다', () => {
    const { world: w } = realWorld();
    const drum = place(w, 'gireumtong', 300, 0);
    const near = [place(w, 'dungji', 300, 100), place(w, 'aldeomi', 390, 30), place(w, 'hwaetdae', 300, -90)];
    const hard = [place(w, 'seoksun', 410, -70), place(w, 'jangseungdol', 200, 95)];
    const far = place(w, 'aldeomi', 300, 300);
    const before = w.pickups.length;
    runTicks(w, sec(2), { fire: true, aim: 0 }, () => drum.dead);
    expect(drum.dead).toBe(true);
    runTicks(w, sec(3.5));
    for (const p of near) expect(p.dead, p.defId).toBe(true);
    for (const p of hard) {
      expect(p.dead, p.defId).toBe(false);
      expect(p.hp, p.defId).toBe(Infinity);
    }
    // 기름통의 불 장판(닭의 장판)은 소품을 치지 않는다
    expect(far.dead).toBe(false);
    expect(far.hp).toBe(34);
    // 셋이 깨지며 떨굼표를 굴렸다(이 씨앗에서는 무엇이든 하나는 나온다)
    expect(w.pickups.length).toBeGreaterThan(before);
  });
});
