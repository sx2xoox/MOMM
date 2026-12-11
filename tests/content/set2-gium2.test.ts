/**
 * SET2 기운 족보 ㄴ 8 (docs/plan/cards.md §13 의 뒤 여덟: 그림자 · 달 · 바람 · 복).
 * 족보마다 패를 쥐여 세우고, 설계서가 적은 동작이 엔진 위에서 실제로 나는지 본다.
 * 이 파일에서만 쓰는 밤손님 · 연장 · 재주 · 우두머리를 둔다(id 는 'set2t.' 로 시작한다).
 * 시험 세상은 연출가가 쉬어 길목 시간(world.combat.time)이 흐르지 않는다. 달을 보는 시험은 moonTicks 로 시간을 함께 민다.
 * 마지막 묶음은 판(Run)과 굴(createMeta)을 거쳐 족보가 업적 · 다시 뽑기에 실제로 닿는지 본다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { createMeta } from '@/meta';
import { P } from '@/render/palette';
import type { SimPlayer } from '@/sim/internal';
import { Achievements, Cards, Sets, defineBoss, defineCharacter, defineSkill, defineWeapon } from '@/sim/registry';
import { isOpen, pilotStep, Run } from '@/sim/run';
import { giveCard, giveSkill, holdStill, killAll, makeTestWorld, playerCtx, removeCard, runTicks, spawnTestEnemy, spawnTestFlock } from '@/sim/testkit';
import type { TestLog, TestWorldOpts } from '@/sim/testkit';
import type { InputFrame } from '@/input/types';
import type { Enemy, Player, RunConfig, Script, StatId, Suit, WeaponLevel } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';

// ── 시험 전용 정의 ──────────────────────────────────────────────────────────

const T = (ko: string): { ko: string } => ({ ko });
const FOUR: [WeaponLevel, WeaponLevel, WeaponLevel, WeaponLevel] = [{ desc: T('하나') }, { desc: T('둘') }, { desc: T('셋') }, { desc: T('넷') }];

/** 연장이 쏜 횟수 · 재주가 나간 길목 시간 · 고유 재주를 쓴 횟수 */
const probe = { shots: 0, casts: [] as number[], actives: 0 };

defineWeapon({
  id: 'set2t.w',
  name: T('시험 연장'),
  desc: T('시험에만 쓴다.'),
  element: 'phys',
  icon: { motif: 'saechong' },
  held: 'saechong',
  rate: 5,
  levels: FOUR,
  fire() {
    probe.shots++;
  },
});

defineSkill({
  id: 'set2t.s',
  name: T('시험 재주'),
  desc: T('시험에만 쓴다.'),
  element: 'moon',
  suit: 'moon',
  icon: { motif: 'rabbit' },
  cooldown: 20,
  levels: FOUR,
  cast(ctx) {
    probe.casts.push(ctx.world.combat.time);
  },
});

defineCharacter({
  id: 'set2t.char',
  name: T('시험 손님'),
  epithet: T('시험에만'),
  blurb: [T('시험에만 쓴다.')],
  rig: 'jokjebi',
  base: { maxHp: 1000 },
  weapon: 'set2t.w',
  passive: { name: T('없음'), desc: T('시험에만 쓴다.') },
  active: {
    name: T('시험 고유'),
    desc: T('시험에만 쓴다.'),
    cooldown: 30,
    icon: { motif: 'rabbit' },
    cast() {
      probe.actives++;
    },
  },
  dash: { dist: 90, time: 0.15, iframes: 0.15, cooldown: 2, charges: 2 },
});

function* stand(): Script {
  yield 1;
}
defineBoss({
  id: 'set2t.boss',
  name: T('시험 우두머리'),
  title: T('시험'),
  act: 1,
  look: { body: 'rooster', size: 120, palette: { body: P.henWhite, wing: P.henGrey, tail: P.henBlack, comb: P.comb } },
  hp: 5000,
  speed: 0,
  radius: 40,
  touch: 0,
  bar: { paper: P.paperAged, ink: P.vermilion, seal: '시', edge: 'ink' },
  phases: [{ until: 0, patterns: [{ id: 'seogi', weight: 1, cooldown: 0.5, run: stand }], rest: [0.2, 0.2], move: { kind: 'static' } }],
  intro: [T('시험이다.')],
  blurb: T('시험에만 나온다.'),
});

// ── 손잡이 ──────────────────────────────────────────────────────────────────

const MINE = ['mitjangppaegi', 'nakjangburip', 'palttaeng', 'sampalgwangttaeng', 'baramjabi', 'ssaksseuri', 'kkeutbal', 'jangttaeng'] as const;

/** 기운마다 훅 없이 스탯만 고치는 피 두 장(채우개). 다섯 장 + 한 장이면 6장 족보가 선다 */
const FILL: Record<'shadow' | 'moon' | 'wind' | 'luck', [string, string]> = {
  shadow: ['kkamagwi', 'satgat'],
  moon: ['jeonghwasu', 'jeolgutgongi'],
  wind: ['galdae', 'baleomneunmal'],
  luck: ['tteokgomul', 'dwaejikkum'],
};

/** 그 기운의 채우개를 n 장 더 쥐여 준다: 첫 피가 다섯 장 차면 둘째 피로 */
function fill(player: Player, suit: keyof typeof FILL, n: number): void {
  const [a, b] = FILL[suit];
  for (let i = 0; i < n; i++) giveCard(player, (player.cards.find((c) => c.defId === a)?.stacks ?? 0) < 5 ? a : b);
}

const sim = (p: Player): SimPlayer => p as SimPlayer;
const ticks = (s: number): number => Math.round(s / DT);

function setWorld(opts: TestWorldOpts = {}): { world: World; player: Player; log: TestLog } {
  probe.shots = 0;
  probe.casts.length = 0;
  probe.actives = 0;
  const t = makeTestWorld({ charId: 'set2t.char', ...opts });
  t.player.stats.setMods('test', [{ stat: 'critChance', mult: 0 }]);
  sim(t.player).iframes = 1e9;
  return t;
}

/** 움직이지도 치지도 않는 과녁 */
function dummy(world: World, id: string, x: number, y: number, hpMul = 1): Enemy {
  const e = spawnTestEnemy(world, id, x, y, { hpMul });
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

/** 길목 시간이 t 초가 될 때까지 moonTicks */
const moonTo = (world: World, t: number, inp?: Partial<InputFrame>): void => moonTicks(world, Math.max(0, Math.round((t - world.combat.time) / DT)), inp);

const fxOf = (world: World, kind: string, c?: string): number => world.fx.filter((f) => f.kind === kind && (c === undefined || f.c === c)).length;
const sfx = (world: World, name: string): number => world.fx.filter((f) => f.kind === 'sfx' && f.str === name).length;
const said = (world: World, text: string): number => world.fx.filter((f) => f.kind === 'text' && f.str === text).length;
const stat = (p: Player, id: StatId): number => p.stats.get(id);

// ── 정의 ────────────────────────────────────────────────────────────────────

describe('SET2 족보: 정의', () => {
  it('여덟 족보가 설계서의 조건과 글 그대로 등록되어 있다', () => {
    const want: Record<(typeof MINE)[number], [string, Suit, number, string]> = {
      mitjangppaegi: ['밑장 빼기', 'shadow', 3, '회피를 한 번 더 쓸 수 있다.'],
      nakjangburip: ['낙장불입', 'shadow', 6, '숨이 넘어가는 닭은 맞으면 바로 쓰러진다.'],
      palttaeng: ['팔땡', 'moon', 3, '재주가 빨리 돌고 범위가 넓어진다.'],
      sampalgwangttaeng: ['삼팔광땡', 'moon', 6, '보름마다 재주가 전부 한꺼번에 나간다.'],
      baramjabi: ['바람잡이', 'wind', 3, '움직이는 동안 연장을 더 빨리 쏜다.'],
      ssaksseuri: ['싹쓸이', 'wind', 6, '닭 스무 마리마다 돌풍이 판을 쓴다.'],
      kkeutbal: ['끗발', 'luck', 3, '운이 좋을수록 치명타가 자주 난다.'],
      jangttaeng: ['장땡', 'luck', 6, '길목을 지날 때마다 다시 뽑기가 하나 는다.'],
    };
    for (const id of MINE) {
      const d = Sets.get(id);
      const [name, suit, count, desc] = want[id];
      expect(d.name.ko).toBe(name);
      expect(d.desc.ko).toBe(desc);
      expect(d.need).toEqual({ suit, count });
    }
  });

  it('같은 기운이 3장 · 6장 차는 순간 서고, 한 장 모자라면 서지 않는다. 6장이면 3장 족보도 함께 선다', () => {
    const pairs = [
      ['shadow', 'mitjangppaegi', 'nakjangburip'],
      ['moon', 'palttaeng', 'sampalgwangttaeng'],
      ['wind', 'baramjabi', 'ssaksseuri'],
      ['luck', 'kkeutbal', 'jangttaeng'],
    ] as const;
    for (const [suit, three, six] of pairs) {
      const { player } = setWorld();
      fill(player, suit, 2);
      expect(player.sets).not.toContain(three);
      fill(player, suit, 1);
      expect(player.sets).toContain(three);
      expect(player.sets).not.toContain(six);
      // 겹친 장수까지 센다: 같은 피 다섯 장 + 한 장
      giveCard(player, FILL[suit][0]);
      giveCard(player, FILL[suit][0]);
      expect(player.sets).not.toContain(six);
      giveCard(player, FILL[suit][1]);
      expect(player.sets).toEqual(expect.arrayContaining([three, six]));
    }
  });

  it('처음 설 때 통계 set:<id> 가 한 번 오른다. 깨졌다 다시 서도 판에 한 번이다', () => {
    for (const suit of ['shadow', 'moon', 'wind', 'luck'] as const) {
      const { player, log } = setWorld();
      const [three, six] = MINE.filter((id) => (Sets.get(id).need as { suit: Suit }).suit === suit) as [string, string];
      fill(player, suit, 3);
      expect(log.counters[`set:${three}`]).toBe(1);
      fill(player, suit, 3);
      expect(log.counters[`set:${six}`]).toBe(1);
      removeCard(player, FILL[suit][1]);
      expect(player.sets).not.toContain(six);
      fill(player, suit, 1);
      expect(player.sets).toContain(six);
      expect(log.counters[`set:${six}`]).toBe(1);
    }
  });

  it('서는 순간은 싸움이 다시 도는 첫 틱에 알린다: 기운 색 고리 · 박 · 머리 위 족보 이름. 6장 족보는 고리 두 겹과 징', () => {
    const color: Record<string, string> = { shadow: P.shade, moon: P.moon, wind: P.jade, luck: P.gardenia };
    const rings = (world: World, c: string): number[] =>
      world.fx
        .filter((f) => f.kind === 'ring' && f.c === c)
        .map((f) => f.s ?? 0)
        .sort((a, b) => a - b);
    for (const suit of ['shadow', 'moon', 'wind', 'luck'] as const) {
      const { world, player } = setWorld();
      const [three, six] = MINE.filter((id) => (Sets.get(id).need as { suit: Suit }).suit === suit) as [string, string];
      fill(player, suit, 2);
      world.fx.length = 0;
      fill(player, suit, 1);
      // 고르기 창이 떠 있는 동안(세계가 멈춘 동안)은 아직 아무것도 없다
      expect(world.fx.length).toBe(0);
      runTicks(world, 1);
      expect(rings(world, color[suit]!)).toEqual([140]);
      expect(sfx(world, 'bak')).toBe(1);
      expect(sfx(world, 'jing_soft')).toBe(0);
      expect(said(world, Sets.get(three).name.ko)).toBe(1);
      const ring = world.fx.find((f) => f.kind === 'ring')!;
      expect(Math.hypot(ring.x - player.x, ring.y - player.y)).toBeLessThan(1);
      // 한 번만
      world.fx.length = 0;
      runTicks(world, 30);
      expect(said(world, Sets.get(three).name.ko)).toBe(0);

      // 6장 족보는 길목 사이(다음 싸움 전)에 서도 다음 싸움의 첫 틱에 알린다
      fill(player, suit, 3);
      world.beginCombat({ ...world.spec!, seed: 11 });
      if (world.director !== null) world.director.done = true;
      world.fx.length = 0;
      runTicks(world, 1);
      expect(rings(world, color[suit]!)).toEqual([140, 240]);
      expect(sfx(world, 'bak')).toBe(1);
      expect(sfx(world, 'jing_soft')).toBe(1);
      expect(said(world, Sets.get(six).name.ko)).toBe(1);
      expect(said(world, Sets.get(three).name.ko)).toBe(0);
    }
  });

  it('처음부터 열린 패만으로도 여덟 족보가 다 선다 (족보 업적 · 족보 박사를 채울 수 있다)', () => {
    const none = new Set<string>();
    for (const id of MINE) {
      const need = Sets.get(id).need as { suit: Suit; count: number };
      const open = Cards.all().filter((c) => c.suit === need.suit && !c.special && isOpen(c, none));
      const room = open.reduce((n, c) => n + (c.maxStacks ?? { pi: 5, tti: 3, kkut: 2, gwang: 1 }[c.rank]), 0);
      expect(room, id).toBeGreaterThanOrEqual(need.count);
    }
  });
});

// ── 그림자 ──────────────────────────────────────────────────────────────────

describe('SET2 족보: 그림자', () => {
  /** 회피를 누른 채 seconds 초 동안 몇 번 몸을 날렸나 */
  const dashes = (world: World, seconds: number): number => {
    world.fx.length = 0;
    let n = 0;
    runTicks(world, ticks(seconds), { dash: true, mx: 1 }, () => {
      n += world.fx.filter((f) => f.kind === 'dash').length;
      world.fx.length = 0;
      return false;
    });
    return n;
  };

  it('밑장 빼기: 회피 횟수 +1. 재사용이 돌기 전에 한 번 더 몸을 날린다. 족보가 깨지면 도로 준다', () => {
    const { world, player } = setWorld();
    runTicks(world, 2);
    expect(player.dashMax).toBe(2);
    fill(player, 'shadow', 3);
    expect(stat(player, 'dashCharges')).toBe(1);
    runTicks(world, 1);
    expect(player.dashMax).toBe(3);
    // 늘어난 칸은 회피 재사용 시계로 찬다
    runTicks(world, ticks(3), {}, () => player.dashCharges === 3);
    expect(player.dashCharges).toBe(3);
    // 재사용(2초)이 한 칸도 채우기 전에 세 번
    expect(dashes(world, 1)).toBe(3);

    const bare = setWorld();
    fill(bare.player, 'shadow', 2);
    runTicks(bare.world, ticks(3));
    expect(dashes(bare.world, 1)).toBe(2);

    removeCard(player, FILL.shadow[0]);
    runTicks(world, 1);
    expect(player.sets).not.toContain('mitjangppaegi');
    expect(player.dashMax).toBe(2);
  });

  it('낙장불입: 맞힌 닭이 체력 12% 아래면 그 자리에서 쓰러진다. 그 위면 그대로다', () => {
    const { world, player } = setWorld();
    fill(player, 'shadow', 6);
    expect(player.sets).toContain('nakjangburip');
    const w = playerCtx(player);
    const e = dummy(world, 'amtak', 200, 0);
    w.hit(e, { damage: e.maxHp * 0.85, raw: true });
    expect(e.dead).toBe(false);
    expect(e.hp / e.maxHp).toBeCloseTo(0.15, 5);
    world.fx.length = 0;
    w.hit(e, { damage: e.maxHp * 0.04, raw: true });
    expect(e.dead).toBe(true);
    expect(fxOf(world, 'slash', P.shade)).toBe(1);

    // 5장이면 서지 않는다: 같은 자리에서 살아 있다
    const bare = setWorld();
    fill(bare.player, 'shadow', 5);
    const f = dummy(bare.world, 'amtak', 200, 0);
    playerCtx(bare.player).hit(f, { damage: f.maxHp * 0.89, raw: true });
    playerCtx(bare.player).hit(f, { damage: 0.1, raw: true });
    expect(f.dead).toBe(false);
  });

  it('낙장불입: 그림자를 덜 타는 오골계도 끝난다. 끝을 내는 것은 그 타격 자체다(문턱 아래로 떨어뜨린 한 대)', () => {
    const { world, player } = setWorld();
    fill(player, 'shadow', 6);
    const w = playerCtx(player);
    const g = dummy(world, 'ogolgye', 200, 0, 20);
    expect(g.def.resist?.shadow).toBe(0.5);
    // 그림자 피해 절반: 1.7 배를 주면 85% 가 깎여 15% 가 남는다
    w.hit(g, { damage: g.maxHp * 1.7, element: 'shadow', raw: true });
    expect(g.dead).toBe(false);
    expect(g.hp / g.maxHp).toBeCloseTo(0.15, 5);
    // 4% 를 깎아 11% 가 되는 그 한 대에 끝난다
    w.hit(g, { damage: g.maxHp * 0.08, element: 'shadow', raw: true });
    expect(g.dead).toBe(true);
  });

  it('낙장불입: 정예와 대장닭은 6% 아래에서만. 우두머리는 끝내지 않는다', () => {
    const { world, player } = setWorld();
    fill(player, 'shadow', 6);
    const w = playerCtx(player);

    const el = spawnTestEnemy(world, 'amtak', 200, 0, { elite: true, hpMul: 5 });
    holdStill(el);
    expect(el.elite).toBe(true);
    w.hit(el, { damage: el.maxHp * 0.9, raw: true });
    expect(el.dead).toBe(false);
    w.hit(el, { damage: el.maxHp * 0.035, raw: true });
    expect(el.dead).toBe(false);
    expect(el.hp / el.maxHp).toBeCloseTo(0.065, 5);
    w.hit(el, { damage: el.maxHp * 0.01, raw: true });
    expect(el.dead).toBe(true);

    const flock = spawnTestFlock(world, [{ enemy: 'amtak', count: 1 }, { enemy: 'amtak', count: 2 }], -200, 0);
    for (const m of flock) holdStill(m);
    const lead = flock[0]!;
    expect(lead.leader).toBe(true);
    w.hit(lead, { damage: lead.maxHp * 0.91, raw: true });
    expect(lead.dead).toBe(false);
    w.hit(lead, { damage: lead.maxHp * 0.04, raw: true });
    expect(lead.dead).toBe(true);
    // 무리의 졸개는 12% 문턱
    const hen = flock[1]!;
    expect(hen.leader).toBe(false);
    w.hit(hen, { damage: hen.maxHp * 0.89, raw: true });
    expect(hen.dead).toBe(true);

    const boss = setWorld({ idle: false, spec: { objective: 'boss', kind: 'boss', bossId: 'set2t.boss' } });
    fill(boss.player, 'shadow', 6);
    const b = boss.world.getEnemy(boss.world.combat.bossId)!;
    expect(b.boss).not.toBeNull();
    runTicks(boss.world, ticks(15), {}, () => !b.boss!.invuln);
    const bw = playerCtx(boss.player);
    bw.hit(b, { damage: b.maxHp * 0.97, raw: true });
    expect(b.hp / b.maxHp).toBeCloseTo(0.03, 5);
    bw.hit(b, { damage: 1, raw: true });
    expect(b.dead).toBe(false);
  });
});

// ── 달 ──────────────────────────────────────────────────────────────────────

describe('SET2 족보: 달', () => {
  it('팔땡: 재주 재사용 가속 +10% · 범위 +10%. 재주의 재사용이 짧아지고 깐 장판이 넓어진다', () => {
    const { world, player } = setWorld();
    giveSkill(player, 'set2t.s');
    // 재주는 겨눌 닭이 있어야 나간다
    dummy(world, 'amtak', 400, 0, 50);
    fill(player, 'moon', 2);
    const haste0 = stat(player, 'skillHaste');
    const area0 = stat(player, 'area');
    const r0 = playerCtx(player).zone({ x: 100, y: 0, shape: { kind: 'circle', r: 100 }, visual: 'moon', duration: 1, damage: 0 });
    fill(player, 'moon', 1);
    expect(player.sets).toContain('palttaeng');
    expect(stat(player, 'skillHaste')).toBeCloseTo(haste0 + 0.1, 9);
    expect(stat(player, 'area')).toBeCloseTo(area0 * 1.1, 9);
    const r1 = playerCtx(player).zone({ x: 100, y: 0, shape: { kind: 'circle', r: 100 }, visual: 'moon', duration: 1, damage: 0 });
    const rOf = (z: typeof r0): number => (z.shape.kind === 'circle' ? z.shape.r : 0);
    expect(rOf(r1) / rOf(r0)).toBeCloseTo(1.1, 6);
    // 재주가 나간 뒤 남은 재사용: 20 / 1.1
    runTicks(world, ticks(3), {}, () => probe.casts.length > 0);
    expect(probe.casts.length).toBe(1);
    const s = player.skills.find((k) => k.defId === 'set2t.s')!;
    expect(s.cd).toBeGreaterThan(20 / 1.1 - 0.1);
    expect(s.cd).toBeLessThanOrEqual(20 / 1.1 + 1e-6);
  });

  it('삼팔광땡: 보름(길목 시간 12초)에 재주와 고유 재주의 재사용이 끝나 곧바로 나간다. 「보름.」 한 번', () => {
    const { world, player } = setWorld();
    giveSkill(player, 'set2t.s');
    dummy(world, 'amtak', 400, 0, 50);
    fill(player, 'moon', 6);
    expect(player.sets).toContain('sampalgwangttaeng');
    // 길목 첫 지연 뒤 재주가 한 번 나가고 고유 재주를 쓴다: 둘 다 20 · 30초를 기다려야 한다
    moonTicks(world, ticks(2));
    moonTicks(world, 3, { skill: true });
    expect(probe.casts.length).toBe(1);
    expect(probe.actives).toBe(1);
    expect(player.activeCd).toBeGreaterThan(25);
    world.fx.length = 0;
    moonTo(world, 11.9);
    expect(probe.casts.length).toBe(1);
    expect(said(world, '보름.')).toBe(0);
    // 보름을 넘는다
    moonTicks(world, ticks(0.5));
    expect(probe.casts.length).toBe(2);
    expect(probe.casts[1]!).toBeGreaterThanOrEqual(12);
    expect(probe.casts[1]!).toBeLessThan(12.3);
    expect(player.activeCd).toBe(0);
    expect(said(world, '보름.')).toBe(1);
    expect(fxOf(world, 'flash', P.moon)).toBe(1);
    expect(fxOf(world, 'ring', P.moon)).toBe(1);
    expect(sfx(world, 'jing_soft')).toBe(1);
    // 고유 재주를 다시 쓸 수 있다
    moonTicks(world, 3, { skill: true });
    expect(probe.actives).toBe(2);

    // 5장이면 보름이 와도 재주는 제 재사용(20초)을 기다린다
    const bare = setWorld();
    giveSkill(bare.player, 'set2t.s');
    dummy(bare.world, 'amtak', 400, 0, 50);
    fill(bare.player, 'moon', 5);
    moonTicks(bare.world, ticks(15));
    expect(probe.casts.length).toBe(1);
  });
});

describe('SET2 족보: 달과 다른 달 패', () => {
  it('삼팔광땡 + 공산명월: 보름이 12초마다 와서 재주가 12 · 24초에 거푸 나간다', () => {
    const { world, player } = setWorld();
    giveSkill(player, 'set2t.s');
    dummy(world, 'amtak', 400, 0, 50);
    giveCard(player, 'gongsanmyeongwol');
    fill(player, 'moon', 5);
    expect(player.sets).toContain('sampalgwangttaeng');
    moonTo(world, 25);
    const near = (t: number): boolean => probe.casts.some((c) => c >= t && c < t + 0.3);
    expect(probe.casts.length).toBe(3);
    expect(near(12)).toBe(true);
    expect(near(24)).toBe(true);
  });

  it('삼팔광땡 + 옥토끼: 「보름.」은 족보 하나만 말한다', () => {
    const { world, player } = setWorld();
    giveCard(player, 'oktokki');
    fill(player, 'moon', 5);
    expect(player.sets).toContain('sampalgwangttaeng');
    dummy(world, 'amtak', 200, 0, 50);
    moonTo(world, 12.5);
    expect(said(world, '보름.')).toBe(1);
  });
});

// ── 바람 ────────────────────────────────────────────────────────────────────

describe('SET2 족보: 바람', () => {
  /** 쏘기를 누른 채 seconds 초 동안 쏜 횟수 */
  const shoot = (world: World, seconds: number, inp: Partial<InputFrame>): number => {
    const n0 = probe.shots;
    runTicks(world, ticks(seconds), { fire: true, ...inp });
    return probe.shots - n0;
  };

  it('바람잡이: 걷는 동안 쏘는 속도 +12%. 서면 걷힌다', () => {
    const { world, player } = setWorld();
    fill(player, 'wind', 3);
    expect(player.sets).toContain('baramjabi');
    const base = stat(player, 'fireRate');
    runTicks(world, 30);
    runTicks(world, 2, { mx: 1 });
    expect(stat(player, 'fireRate')).toBeCloseTo(base * 1.12, 9);
    runTicks(world, 2);
    expect(stat(player, 'fireRate')).toBeCloseTo(base, 9);
    // 실제로 더 쏜다: 6초에 30발 → 33.6발 안팎
    const still = shoot(world, 6, {});
    const walking = shoot(world, 3, { mx: 1 }) + shoot(world, 3, { mx: -1 });
    expect(still).toBeGreaterThanOrEqual(29);
    expect(walking / still).toBeGreaterThan(1.08);
    expect(walking / still).toBeLessThan(1.16);
  });

  it('바람잡이: 회피하는 동안도 움직이는 것이다. 2장이면 아무것도 없다', () => {
    const { world, player } = setWorld();
    fill(player, 'wind', 3);
    const base = stat(player, 'fireRate');
    runTicks(world, 30);
    runTicks(world, 2, { dash: true });
    expect(player.dashT).toBeGreaterThan(0);
    expect(stat(player, 'fireRate')).toBeCloseTo(base * 1.12, 9);
    runTicks(world, ticks(0.5));
    expect(stat(player, 'fireRate')).toBeCloseTo(base, 9);

    const bare = setWorld();
    fill(bare.player, 'wind', 2);
    const b0 = stat(bare.player, 'fireRate');
    runTicks(bare.world, 2, { mx: 1 });
    expect(stat(bare.player, 'fireRate')).toBeCloseTo(b0, 9);
  });

  /** 밤손님 둘레 r 에 병아리 n 마리를 고르게 세운다 */
  const chicks = (world: World, n: number, r: number): Enemy[] => {
    const out: Enemy[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      out.push(dummy(world, 'byeongari', Math.cos(a) * r, Math.sin(a) * r));
    }
    return out;
  };

  it('싹쓸이: 스무 마리째에 둘레 420 돌풍(바람 피해 40, 밀기). 열아홉 마리까지는 없다', () => {
    const { world, player } = setWorld();
    fill(player, 'wind', 6);
    expect(player.sets).toContain('ssaksseuri');
    const w = playerCtx(player);
    const far = dummy(world, 'amtak', 380, 0, 100);
    const out = dummy(world, 'amtak', -480, 0, 100);
    for (const c of chicks(world, 19, 600)) w.hit(c, { damage: 1e6, raw: true });
    expect(far.hp).toBe(far.maxHp);
    const gauge = (): { value: number; max: number; style: string } => player.gauges['set:ssaksseuri#k']!;
    expect(gauge()).toEqual({ value: 19, max: 20, style: 'bar' });
    world.fx.length = 0;
    const [last] = chicks(world, 1, 600);
    w.hit(last!, { damage: 1e6, raw: true });
    const r = 420 * stat(player, 'area');
    const want = 40 * stat(player, 'damage') * stat(player, 'dmgWind') * (far.def.resist?.wind ?? 1);
    expect(far.maxHp - far.hp).toBeCloseTo(want, 6);
    expect(out.hp).toBe(out.maxHp);
    expect(fxOf(world, 'ring', P.jade)).toBe(1);
    expect(world.fx.find((f) => f.kind === 'ring')!.s).toBeCloseTo(r, 6);
    expect(fxOf(world, 'leaf', P.jade)).toBe(1);
    expect(sfx(world, 'swish')).toBe(1);
    expect(gauge().value).toBe(0);
    // 멀리 밀려난다
    runTicks(world, ticks(0.4));
    expect(far.x).toBeGreaterThan(400);
    // 다음 스무 마리에 또 분다
    const near = dummy(world, 'amtak', 0, 300, 100);
    for (const c of chicks(world, 19, 600)) w.hit(c, { damage: 1e6, raw: true });
    expect(near.hp).toBe(near.maxHp);
    for (const c of chicks(world, 1, 600)) w.hit(c, { damage: 1e6, raw: true });
    expect(near.hp).toBeLessThan(near.maxHp);
  });

  it('싹쓸이: 돌풍 뒤 1초 동안 줍는 범위 +2000. 멀리 떨어진 낟알이 날아와 붙는다', () => {
    const gathered = (n: number): number => {
      const { world, player, log } = setWorld();
      fill(player, 'wind', n);
      const w = playerCtx(player);
      for (const c of chicks(world, 20, 900)) w.hit(c, { damage: 1e6, raw: true });
      const r0 = stat(player, 'pickupRadius');
      runTicks(world, ticks(1.5));
      if (n >= 6) {
        expect(r0).toBeGreaterThan(2000);
        expect(stat(player, 'pickupRadius')).toBeLessThan(200);
      }
      return log.xp;
    };
    const with6 = gathered(6);
    const with5 = gathered(5);
    expect(with5).toBe(0);
    expect(with6).toBeGreaterThan(0);
  });

  it('싹쓸이: 마릿수는 길목을 넘어 판 내내 이어 센다', () => {
    const { world, player } = setWorld();
    fill(player, 'wind', 6);
    const w = playerCtx(player);
    for (const c of chicks(world, 12, 600)) w.hit(c, { damage: 1e6, raw: true });
    // 다음 길목: 새 싸움터, mem 은 비지만 마릿수와 눈금은 남는다
    world.beginCombat(world.spec!);
    if (world.director !== null) world.director.done = true;
    expect(player.gauges['set:ssaksseuri#k']!.value).toBe(12);
    const far = dummy(world, 'amtak', 300, 0, 100);
    for (const c of chicks(world, 7, 600)) w.hit(c, { damage: 1e6, raw: true });
    expect(far.hp).toBe(far.maxHp);
    for (const c of chicks(world, 1, 600)) w.hit(c, { damage: 1e6, raw: true });
    expect(far.hp).toBeLessThan(far.maxHp);
  });
});

// ── 복 ──────────────────────────────────────────────────────────────────────

describe('SET2 족보: 복', () => {
  it('끗발: 서자마자 치명타 확률 +4%. 운이 오르면 1초 안에 운 1마다 +4% 더, 운이 모자라도 내려가지 않는다', () => {
    const { world, player } = setWorld();
    player.stats.setMods('test', []);
    const c0 = stat(player, 'critChance');
    fill(player, 'luck', 3);
    expect(player.sets).toContain('kkeutbal');
    expect(stat(player, 'critChance')).toBeCloseTo(c0 + 0.04, 9);
    player.stats.setMods('luck', [{ stat: 'luck', add: 1.5 }]);
    runTicks(world, ticks(1.1));
    expect(stat(player, 'critChance')).toBeCloseTo(c0 + 0.04 + 0.06, 9);
    player.stats.setMods('luck', [{ stat: 'luck', add: -2 }]);
    runTicks(world, ticks(1.1));
    expect(stat(player, 'critChance')).toBeCloseTo(c0 + 0.04, 9);
  });

  it('끗발: 운 1 이면 치명타가 실제로 그만큼 더 난다 (기본 5% → 13%)', () => {
    const rate = (withSet: boolean): number => {
      const { world, player } = setWorld();
      player.stats.setMods('test', []);
      fill(player, 'luck', withSet ? 3 : 2);
      player.stats.setMods('luck', [{ stat: 'luck', add: 1 }]);
      runTicks(world, ticks(1.1));
      const e = dummy(world, 'amtak', 200, 0, 1e6);
      const w = playerCtx(player);
      world.fx.length = 0;
      let crits = 0;
      const N = 4000;
      for (let i = 0; i < N; i++) {
        w.hit(e, { damage: 1 });
        crits += world.fx.filter((f) => f.kind === 'crit').length;
        world.fx.length = 0;
      }
      return crits / N;
    };
    expect(rate(false)).toBeCloseTo(0.05, 1);
    const on = rate(true);
    expect(on).toBeGreaterThan(0.105);
    expect(on).toBeLessThan(0.155);
  });

  it('장땡: 운 +0.5. 싸움 길목의 목표를 이룰 때마다 다시 뽑기 +1, 판 내내 쌓인다', () => {
    const { world, player, log } = setWorld({ idle: false, spec: { objective: 'purge', budget: 6 } });
    fill(player, 'luck', 6);
    expect(player.sets).toEqual(expect.arrayContaining(['kkeutbal', 'jangttaeng']));
    expect(stat(player, 'luck')).toBeCloseTo(0.5, 9);
    const r0 = stat(player, 'rerolls');
    const clear = (): void => {
      runTicks(world, ticks(120), {}, () => {
        if (world.tick % 6 === 0) killAll(world, 0);
        return log.cleared;
      });
      expect(log.cleared).toBe(true);
      runTicks(world, 2);
    };
    world.fx.length = 0;
    clear();
    expect(stat(player, 'rerolls')).toBe(r0 + 1);
    expect(fxOf(world, 'spark', P.gardenia)).toBeGreaterThanOrEqual(1);
    // 다음 싸움
    log.cleared = false;
    world.beginCombat({ ...world.spec!, seed: 99 });
    clear();
    expect(stat(player, 'rerolls')).toBe(r0 + 2);
    // 족보가 깨지면 걷히고, 다시 서면 센 만큼 되돌아온다
    removeCard(player, FILL.luck[1]);
    expect(stat(player, 'rerolls')).toBe(r0);
    expect(stat(player, 'luck')).toBe(0);
    giveCard(player, FILL.luck[1]);
    expect(stat(player, 'rerolls')).toBe(r0 + 2);
  });
});

// ── 판과 굴을 거쳐 ──────────────────────────────────────────────────────────

describe('SET2 족보: 판과 굴', () => {
  const config = (seed: string): RunConfig => ({
    seed,
    mode: 'story',
    depth: 0,
    whims: [],
    players: [{ slot: 0, name: '시험', charId: 'set2t.char', local: true }],
    metaMods: [[]],
    perks: [[]],
    unlocked: [],
  });

  /** 싸움 길목 하나를 다 치우고 지도로 돌아온다 */
  const clearFight = (run: Run): void => {
    expect(run.phase).toBe('map');
    const node = run.choices().find((n) => n.kind === 'fight') ?? run.choices()[0]!;
    run.pickNode(node.id);
    expect(run.phase).toBe('combat');
    for (let t = 0; t < ticks(240) && (run.phase === 'combat' || run.phase === 'levelup'); t++) {
      if (run.phase === 'levelup') {
        pilotStep(run);
        continue;
      }
      for (const p of run.world.players) sim(p).iframes = 1;
      if (t % 6 === 0) killAll(run.world, 0);
      run.step([null]);
      run.world.fx.length = 0;
    }
    for (let s = 0; s < 50 && run.phase !== 'map' && run.phase !== 'ended'; s++) pilotStep(run);
    expect(run.phase).toBe('map');
  };

  it('장땡: 싸움 길목 하나를 지나면 다음 단계 올림의 다시 뽑기가 하나 많고, 실제로 그만큼 뽑힌다', () => {
    const left = (cards: number): { n: number; run: Run } => {
      const run = Run.create(config('set2-jangttaeng'), { seenStory: () => true });
      const p = run.world.players[0]!;
      fill(p, 'luck', cards);
      clearFight(run);
      const node = run.choices().find((n) => n.kind === 'fight') ?? run.choices()[0]!;
      run.pickNode(node.id);
      run.world.hooks.xp(run.xpNext);
      run.step([null]);
      const offer = run.offer!;
      expect(offer.kind).toBe('levelup');
      return { n: offer.kind === 'levelup' ? offer.rerolls : -1, run };
    };
    const plain = left(5).n;
    const six = left(6);
    expect(six.n).toBe(plain + 1);
    for (let i = 0; i < plain + 1; i++) expect(six.run.reroll()).toBe(true);
    expect(six.run.reroll()).toBe(false);
  });

  it('바람잡이: 판에서 맞추면 set:baramjabi 가 굴에 들어가 「바람잡이 노릇」이 서고 새우 등 · 자치기가 풀린다', () => {
    const meta = createMeta({ storage: null, page: null, host: () => null, now: () => 0 });
    const cfg = meta.buildRunConfig({ charId: 'jokjebi', depth: 0, whims: [], mode: 'story' });
    const run = Run.create(cfg, { seenStory: () => true });
    run.pickNode(run.choices()[0]!.id);
    const p = run.world.players[0]!;
    // 처음부터 열린 바람 패 셋
    for (const id of ['galdae', 'jipsin', 'kijil']) {
      expect(isOpen(Cards.get(id), new Set(cfg.unlocked))).toBe(true);
      giveCard(p, id);
    }
    expect(p.sets).toContain('baramjabi');
    expect(run.counter('set:baramjabi')).toBe(1);
    run.abandon();
    const rewards = meta.applyRunResult(run.result!, { mode: 'story', depth: 0 });
    expect(Achievements.get('ach.baramjabi').goal).toEqual({ counter: 'set:baramjabi', gte: 1 });
    expect(rewards.achievements).toContain('ach.baramjabi');
    expect(rewards.unlocks).toEqual(expect.arrayContaining(['saeudeung', 'jachigi']));
  });
});
