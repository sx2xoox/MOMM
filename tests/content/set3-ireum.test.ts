/**
 * SET3 이름 족보 8 (docs/plan/cards.md §14). 족보마다 적힌 세 패를 한 장씩 쥐여 세우고, 설계서가 적은 동작이 엔진 위에서 실제로 나는지 본다.
 * 족보의 타격 수치는 "같은 패를 쥔 다른 세상에서 같은 거리의 과녁에 같은 타격(noProc)을 넣은 피해"와 견준다.
 * 패가 고치는 몫(솔개의 먼 거리 피해, 까마귀의 그림자 피해 따위)까지 같이 타서, 족보가 낸 몫만 정확히 잴 수 있다.
 * 이 파일에서만 쓰는 밤손님 · 연장 · 재주 · 우두머리를 둔다(id 는 'set3t.' 로 시작한다).
 * 마지막 묶음은 판(Run)과 굴(createMeta)을 거쳐 이름 족보가 업적에 실제로 닿는지, 세 패를 다 모을 수 있는지 본다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { lv } from '@/content/cards/_lib';
import { Rng } from '@/core/rng';
import type { InputFrame } from '@/input/types';
import { createMeta } from '@/meta';
import { P, SUIT_COLOR } from '@/render/palette';
import { skillSlots } from '@/sim/build';
import { spawnFlock } from '@/sim/director';
import { beginCrow, endCrow } from '@/sim/enemies';
import { createEnemyZone } from '@/sim/zones';
import { ST_CROW, ST_MOVE } from '@/sim/internal';
import type { SimEnemy, SimPlayer } from '@/sim/internal';
import { baseRunMods } from '@/sim/mods';
import { Achievements, Cards, Sets, defineBoss, defineCharacter, defineSkill, defineWeapon } from '@/sim/registry';
import { applyOption, isOpen, levelUpOptions, Run } from '@/sim/run';
import type { OfferCtx } from '@/sim/run';
import { giveCard, giveSkill, holdStill, input, killAll, makeTestWorld, playerCtx, removeCard, removeSkill, runTicks, spawnTestEnemy, spawnTestFlock } from '@/sim/testkit';
import type { TestLog, TestWorldOpts } from '@/sim/testkit';
import type { Enemy, HitSpec, KillEvent, Player, PlayerCtx, Script, StatId, UpgradeOption, WeaponLevel } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';

// ── 시험 전용 정의 ──────────────────────────────────────────────────────────

const T = (ko: string): { ko: string } => ({ ko });
const FOUR: [WeaponLevel, WeaponLevel, WeaponLevel, WeaponLevel] = [{ desc: T('하나') }, { desc: T('둘') }, { desc: T('셋') }, { desc: T('넷') }];

/** 재주마다 나간 횟수 */
const casts: Record<string, number> = {};

defineWeapon({
  id: 'set3t.w',
  name: T('시험 연장'),
  desc: T('시험에만 쓴다.'),
  element: 'phys',
  icon: { motif: 'saechong' },
  held: 'saechong',
  rate: 5,
  levels: FOUR,
  fire() {},
});

const SKILLS = ['set3t.s1', 'set3t.s2', 'set3t.s3', 'set3t.s4', 'set3t.s5', 'set3t.s6'] as const;
for (const id of SKILLS) {
  defineSkill({
    id,
    name: T('시험 재주'),
    desc: T('시험에만 쓴다.'),
    element: 'moon',
    icon: { motif: 'rabbit' },
    cooldown: 1,
    levels: FOUR,
    cast() {
      casts[id] = (casts[id] ?? 0) + 1;
    },
  });
}

defineCharacter({
  id: 'set3t.char',
  name: T('시험 손님'),
  epithet: T('시험에만'),
  blurb: [T('시험에만 쓴다.')],
  rig: 'jokjebi',
  base: { maxHp: 1000 },
  weapon: 'set3t.w',
  passive: { name: T('없음'), desc: T('시험에만 쓴다.') },
  active: { name: T('시험 고유'), desc: T('시험에만 쓴다.'), cooldown: 30, icon: { motif: 'rabbit' }, cast() {} },
  dash: { dist: 90, time: 0.15, iframes: 0.15, cooldown: 2, charges: 2 },
});

function* stand(): Script {
  yield 1;
}
defineBoss({
  id: 'set3t.boss',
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

const MINE = ['godori', 'hongdan', 'cheongdan', 'chodan', 'samgwang', 'meongteongguri', 'pibak', 'chongtong'] as const;
type Mine = (typeof MINE)[number];

const sim = (p: Player): SimPlayer => p as SimPlayer;
const ticks = (s: number): number => Math.round(s / DT);
const stat = (p: Player, id: StatId): number => p.stats.get(id);
const cardsOf = (id: Mine): string[] => (Sets.get(id).need as { cards: string[] }).cards;

function setWorld(opts: TestWorldOpts = {}): { world: World; player: Player; log: TestLog } {
  for (const k of Object.keys(casts)) delete casts[k];
  const t = makeTestWorld({ charId: 'set3t.char', ...opts });
  t.player.stats.setMods('test', [{ stat: 'critChance', mult: 0 }]);
  sim(t.player).iframes = 1e9;
  return t;
}

/** 족보의 세 패를 한 장씩 쥐여 세운다 */
function standUp(player: Player, id: Mine): void {
  for (const c of cardsOf(id)) giveCard(player, c);
  expect(player.sets).toContain(id);
}

/** 움직이지도 치지도 않는 과녁 */
function dummy(world: World, id: string, x: number, y: number, hpMul = 1): Enemy {
  const e = spawnTestEnemy(world, id, x, y, { hpMul });
  holdStill(e);
  return e;
}

/** 그 자리에서 울음을 모으기 시작한다(charge 초 뒤에 다 운다) */
function crowNow(world: World, e: Enemy, charge = 600, radius = 300): void {
  const s = e as SimEnemy;
  beginCrow(world, s, charge, radius, 10, 0);
  s.state = ST_CROW;
}

/** 울음을 멈추게 한다 */
function hush(e: Enemy): void {
  const s = e as SimEnemy;
  endCrow(s);
  s.state = ST_MOVE;
}

/**
 * 같은 패를 쥔 다른 세상에서, 밤손님에게서 같은 거리(x, 0)의 같은 과녁에 같은 타격을 넣은 피해.
 * 족보의 타격처럼 noProc 으로 넣는다. before 로 과녁에 먼저 무엇을 걸어 둘 수 있다(저주 따위).
 */
function refHit(cards: readonly string[], defId: string, hpMul: number, x: number, spec: (ctx: PlayerCtx) => HitSpec, before?: (ctx: PlayerCtx, e: Enemy) => void): number {
  const ref = setWorld();
  for (const id of cards) giveCard(ref.player, id);
  const e = dummy(ref.world, defId, x, 0, hpMul);
  const ctx = playerCtx(ref.player);
  before?.(ctx, e);
  const hp = e.hp;
  ctx.hit(e, { ...spec(ctx), noProc: true });
  return hp - e.hp;
}

const fxOf = (world: World, kind: string, c?: string): number => world.fx.filter((f) => f.kind === kind && (c === undefined || f.c === c)).length;
const sfx = (world: World, name: string): number => world.fx.filter((f) => f.kind === 'sfx' && f.str === name).length;
const said = (world: World, text: string): number => world.fx.filter((f) => f.kind === 'text' && f.str === text).length;
const slashes = (world: World): string[] => world.fx.filter((f) => f.kind === 'slash').map((f) => f.c ?? '');

/** 다음 새가 내려올 때까지 돌린다. 내려온 새의 색을 돌려준다(없으면 null) */
function nextBird(world: World, seconds = 2.5): string | null {
  world.fx.length = 0;
  runTicks(world, ticks(seconds), {}, () => slashes(world).length > 0);
  return slashes(world)[0] ?? null;
}

// ── 정의 · 서기 · 알림 ─────────────────────────────────────────────────────

describe('SET3 이름 족보: 정의', () => {
  it('여덟 족보가 설계서의 세 패 · 이름 · 한 줄 그대로 등록되어 있다', () => {
    const want: Record<Mine, [string, string[], string]> = {
      godori: ['고도리', ['kkachi', 'kkamagwi', 'solgae'], '새 세 마리가 번갈아 닭을 쫀다.'],
      hongdan: ['홍단', ['bonghwa', 'pungbibaksan', 'pandon'], '대장닭이 쓰러지면 다음 서열도 함께 쓰러진다.'],
      cheongdan: ['청단', ['goppul', 'nalbyeorak', 'mogitbul'], '울음을 끊으면 싸움터의 닭이 전부 멎는다.'],
      chodan: ['초단', ['gwansol', 'ssuktteum', 'galdae'], '지나간 자리에 풀이 돋아 닭의 발을 잡는다.'],
      samgwang: ['삼광', ['gongsanmyeongwol', 'bigwang', 'bulssidanji'], '거짓 새벽이 나 대신 닭을 태운다.'],
      meongteongguri: ['멍텅구리', ['gutpan', 'hwimori', 'yeotjangsu'], '재주 칸이 하나 는다.'],
      pibak: ['피박', ['jipsin', 'somibul', 'tteokgomul'], '쥔 피가 많을수록 피해가 는다.'],
      chongtong: ['총통', ['jeoseungmyeongbu', 'byeorangnom', 'dokbuljanggun'], '대장닭은 나타나자마자 한 대 맞고 시작한다.'],
    };
    for (const id of MINE) {
      const d = Sets.get(id);
      const [name, cards, desc] = want[id];
      expect(d.name.ko).toBe(name);
      expect(d.desc.ko).toBe(desc);
      expect(d.need).toEqual({ cards });
      // 세 패는 서로 다른 기운이다(기운을 가로지른다) — 피박 · 초단 · 고도리처럼 피가 섞여도 같다
      expect(new Set(cards.map((c) => Cards.get(c).suit)).size, id).toBe(3);
    }
  });

  it('세 패를 한 장씩 다 쥐어야 서고, 어느 하나를 잃으면 깨진다. 처음 설 때 set:<id> 가 한 번 오른다', () => {
    for (const id of MINE) {
      const cards = cardsOf(id);
      for (let skip = 0; skip < 3; skip++) {
        const { player } = setWorld();
        cards.forEach((c, i) => {
          if (i !== skip) giveCard(player, c);
        });
        expect(player.sets, `${id} 에서 ${cards[skip]} 빼고`).not.toContain(id);
      }
      const { player, log } = setWorld();
      standUp(player, id);
      expect(log.counters[`set:${id}`]).toBe(1);
      removeCard(player, cards[1]!);
      expect(player.sets).not.toContain(id);
      giveCard(player, cards[1]!);
      expect(player.sets).toContain(id);
      expect(log.counters[`set:${id}`]).toBe(1);
    }
  });

  it('서는 순간은 싸움이 다시 도는 첫 틱에 알린다: 세 패의 기운 색 고리 세 겹 · 박과 징 · 머리 위 족보 이름', () => {
    for (const id of MINE) {
      const { world, player } = setWorld();
      const cards = cardsOf(id);
      giveCard(player, cards[0]!);
      giveCard(player, cards[1]!);
      world.fx.length = 0;
      giveCard(player, cards[2]!);
      // 고르기 창이 떠 있는 동안(세계가 멈춘 동안)은 아직 알리지 않는다(엿장수 맘대로는 얻는 자리에서 제 한마디를 한다)
      const name = Sets.get(id).name.ko;
      expect(world.fx.filter((f) => f.kind === 'ring' || f.str === 'jing' || f.str === 'bak' || f.str === name)).toEqual([]);
      runTicks(world, 1);
      const rings = world.fx.filter((f) => f.kind === 'ring' && f.s !== undefined && f.s >= 120 && f.s <= 260 && Math.hypot(f.x - player.x, f.y - player.y) < 1);
      expect(rings.map((f) => [f.s, f.c])).toEqual(cards.map((c, i) => [120 + 70 * i, SUIT_COLOR[Cards.get(c).suit]]));
      expect(sfx(world, 'bak')).toBe(1);
      expect(sfx(world, 'jing')).toBeGreaterThanOrEqual(1);
      expect(said(world, Sets.get(id).name.ko)).toBe(1);
      world.fx.length = 0;
      runTicks(world, 30);
      expect(said(world, Sets.get(id).name.ko)).toBe(0);
    }
  });

  it('길목 사이에 서도 다음 싸움의 첫 틱에 알린다', () => {
    const { world, player } = setWorld();
    standUp(player, 'pibak');
    world.beginCombat({ ...world.spec!, seed: 11 });
    if (world.director !== null) world.director.done = true;
    world.fx.length = 0;
    runTicks(world, 1);
    expect(said(world, '피박')).toBe(1);
    expect(sfx(world, 'jing')).toBe(1);
  });
});

// ── 고도리 ──────────────────────────────────────────────────────────────────

describe('SET3 이름 족보: 고도리', () => {
  const CARDS = ['kkachi', 'kkamagwi', 'solgae'];

  it('2초마다 까치 → 까마귀 → 솔개가 번갈아 우는 닭을 먼저 쫀다. 까치는 엽전, 까마귀는 저주, 솔개는 큰 한 대와 밀치기', () => {
    const { world, player, log } = setWorld();
    const crier = dummy(world, 'ureumdak', 250, 0, 50);
    crowNow(world, crier);
    const flock = spawnTestFlock(world, [{ enemy: 'amtak', count: 2 }], -250, 0);
    for (const e of flock) {
      holdStill(e);
      e.maxHp = e.hp = 5000;
    }
    const lead = flock[0]!;
    expect(lead.leader).toBe(true);
    standUp(player, 'godori');
    runTicks(world, 1);
    expect(log.coins).toBe(0);

    // 까치: 우는 닭이 먼저다. 엽전 1닢
    let hp = crier.hp;
    const t0 = world.time;
    expect(nextBird(world)).toBe(P.gardenia);
    expect(world.time - t0).toBeGreaterThan(1.8);
    expect(world.time - t0).toBeLessThan(2.1);
    const peck = refHit(CARDS, 'ureumdak', 50, 250, (c) => ({ damage: lv(c, 25), element: 'phys' }));
    expect(peck).toBeGreaterThan(20);
    expect(hp - crier.hp).toBeCloseTo(peck, 6);
    expect(log.coins).toBe(1);
    expect(lead.hp).toBe(5000);
    expect(sfx(world, 'swish')).toBe(1);

    // 까마귀: 2초 뒤, 같은 닭에 그림자 피해와 저주
    hp = crier.hp;
    const t1 = world.time;
    expect(nextBird(world)).toBe(P.shade);
    expect(world.time - t1).toBeCloseTo(2, 1);
    expect(crier.statuses.curse?.t ?? 0).toBeGreaterThan(4.5);
    expect(crier.statuses.curse?.power).toBeCloseTo(0.25, 6);
    const shade = refHit(CARDS, 'ureumdak', 50, 250, (c) => ({ damage: lv(c, 25), element: 'shadow' }));
    expect(hp - crier.hp).toBeCloseTo(shade, 6);
    expect(log.coins).toBe(1);

    // 솔개: 채 갈 졸개가 없으면 lv(60) 바람 피해와 밀치기 300
    hp = crier.hp;
    const x0 = crier.x;
    expect(nextBird(world)).toBe(P.jade);
    const talon = refHit(
      CARDS,
      'ureumdak',
      50,
      250,
      (c) => ({ damage: lv(c, 60), element: 'wind' }),
      (c, e) => c.applyStatus(e, { id: 'curse', power: 0.25, duration: 5 }),
    );
    expect(hp - crier.hp).toBeCloseTo(talon, 4);
    runTicks(world, 6);
    expect(crier.x).toBeGreaterThan(x0 + 5);

    // 우는 닭이 없으면 대장닭
    hush(crier);
    hp = lead.hp;
    expect(nextBird(world)).toBe(P.gardenia);
    expect(lead.hp).toBeLessThan(hp);
    expect(log.coins).toBe(2);
  });

  it('솔개는 600 안의 졸개를 통째로 채 간다(체력이 많아도). 깃털이 위로 날린다', () => {
    const { world, player, log } = setWorld();
    const big = dummy(world, 'amtak', 200, 0, 50);
    standUp(player, 'godori');
    runTicks(world, 1);
    expect(nextBird(world)).toBe(P.gardenia);
    expect(nextBird(world)).toBe(P.shade);
    // 솔개 차례에 졸개(병아리, 체력 100배)가 나타난다
    const chick = dummy(world, 'byeongari', 0, 300, 100);
    expect(chick.def.tier).toBe('fodder');
    const hp = big.hp;
    world.fx.length = 0;
    runTicks(world, ticks(2.5), {}, () => slashes(world).length > 0);
    expect(slashes(world)).toEqual([P.jade]);
    expect(chick.dead).toBe(true);
    expect(log.kills.some((k) => k.enemyId === chick.id)).toBe(true);
    expect(big.hp).toBe(hp);
    const up = world.fx.filter((f) => f.kind === 'feathers' && f.a !== undefined && Math.abs(f.a + Math.PI / 2) < 1e-6);
    expect(up.length).toBe(1);
  });

  it('노릴 닭이 없으면 차례를 넘기지 않는다: 빈 싸움터 뒤에 온 닭은 다음 차례의 새를 맞는다', () => {
    const { world, player } = setWorld();
    const a = dummy(world, 'amtak', 200, 0, 50);
    standUp(player, 'godori');
    runTicks(world, 1);
    expect(nextBird(world)).toBe(P.gardenia);
    killAll(world);
    expect(a.dead).toBe(true);
    world.fx.length = 0;
    runTicks(world, ticks(5));
    expect(slashes(world)).toEqual([]);
    // 600 밖의 닭은 노리지 않는다
    const far = dummy(world, 'amtak', 800, 0, 50);
    runTicks(world, ticks(2.2));
    expect(slashes(world)).toEqual([]);
    expect(far.hp).toBe(far.maxHp);
    dummy(world, 'amtak', 0, 200, 50);
    expect(nextBird(world)).toBe(P.shade);
  });

  it('두 장만 쥐면 새가 오지 않는다', () => {
    const { world, player, log } = setWorld();
    const a = dummy(world, 'amtak', 200, 0, 50);
    giveCard(player, 'kkachi');
    giveCard(player, 'kkamagwi');
    world.fx.length = 0;
    runTicks(world, ticks(5));
    expect(slashes(world)).toEqual([]);
    expect(a.hp).toBe(a.maxHp);
    expect(log.coins).toBe(0);
  });
});

// ── 홍단 ────────────────────────────────────────────────────────────────────

describe('SET3 이름 족보: 홍단', () => {
  /** 암탉 넷 무리. 서열 0 이 대장이다. 패의 불 · 바람에 버티게 체력을 넉넉히 준다 */
  const hens = (world: World): Enemy[] => {
    const f = spawnTestFlock(world, [{ enemy: 'amtak', count: 4 }], 320, 0);
    for (const e of f) {
      holdStill(e);
      e.maxHp = e.hp = 400;
    }
    expect(f.map((e) => e.rank)).toEqual([0, 1, 2, 3]);
    expect(f[0]!.leader).toBe(true);
    return f;
  };

  it('대장닭을 잡으면 자리를 물려받을 닭이 그 자리에서 쓰러진다. 낟알 · 엽전은 그대로 떨어지고, 그다음 서열이 자리를 잇는다', () => {
    const { world, player, log } = setWorld();
    standUp(player, 'hongdan');
    const [lead, heir, third, fourth] = hens(world);
    runTicks(world, 1);
    world.fx.length = 0;
    playerCtx(player).hit(lead!, { damage: lead!.hp + 1, raw: true });
    runTicks(world, 1);
    expect(lead!.dead).toBe(true);
    expect(heir!.dead).toBe(true);
    expect(third!.dead).toBe(false);
    expect(fourth!.dead).toBe(false);
    // 후계자는 대장이 아니라 찬탈이 아니다(onUsurp 가 다시 돌지 않는다)
    const k = log.kills.find((e) => e.enemyId === heir!.id)!;
    expect(k.usurp).toBe(0);
    expect(log.kills.filter((e) => e.usurp > 0).length).toBe(1);
    // 쓰러뜨리는 획은 내 불(도깨비불)의 찬 색이다(치자색은 주울 것의 색)
    expect(fxOf(world, 'slash', P.wisp)).toBe(1);
    expect(fxOf(world, 'slash', P.gardenia)).toBe(0);
    expect(fxOf(world, 'feathers')).toBeGreaterThanOrEqual(1);
    // 1.6초 뒤 그다음 서열이 대장이 된다
    runTicks(world, ticks(2));
    expect(third!.leader).toBe(true);
    // 그 대장도 잡으면 마지막 하나가 함께 쓰러진다
    playerCtx(player).hit(third!, { damage: third!.hp + 1, raw: true });
    runTicks(world, 1);
    expect(fourth!.dead).toBe(true);
  });

  it('후계자의 낟알과 엽전이 떨어진다: 두 장만 쥔 판보다 떨어진 것이 많다', () => {
    const drops = (set: boolean): number => {
      const { world, player } = setWorld();
      if (set) standUp(player, 'hongdan');
      else {
        giveCard(player, 'bonghwa');
        giveCard(player, 'pungbibaksan');
      }
      const [lead] = hens(world);
      world.pickups.length = 0;
      playerCtx(player).hit(lead!, { damage: lead!.hp + 1, raw: true });
      runTicks(world, 2);
      return world.pickups.length;
    };
    const two = drops(false);
    const on = drops(true);
    expect(two).toBeGreaterThan(0);
    expect(on).toBeGreaterThan(two);
  });

  it('정예 후계자는 버틴다. 두 장이면 아무 일도 없다', () => {
    const { world, player } = setWorld();
    standUp(player, 'hongdan');
    const [lead, heir] = hens(world);
    heir!.elite = true;
    world.fx.length = 0;
    playerCtx(player).hit(lead!, { damage: lead!.hp + 1, raw: true });
    runTicks(world, 1);
    expect(heir!.dead).toBe(false);
    expect(fxOf(world, 'slash', P.wisp)).toBe(0);

    const bare = setWorld();
    giveCard(bare.player, 'bonghwa');
    giveCard(bare.player, 'pandon');
    const [l2, h2] = hens(bare.world);
    playerCtx(bare.player).hit(l2!, { damage: l2!.hp + 1, raw: true });
    runTicks(bare.world, 1);
    expect(h2!.dead).toBe(false);
  });
});

// ── 청단 ────────────────────────────────────────────────────────────────────

describe('SET3 이름 족보: 청단', () => {
  it('울음을 끊으면 싸움터의 닭이 전부 1.2초 멎고 6초 동안 피해 +25%. 8초 쉬는 동안의 끊기는 피해 시간만 다시 잡는다', () => {
    const { world, player } = setWorld();
    standUp(player, 'cheongdan');
    // 우는 닭에게서 멀리 떨어진 닭들(싸움터 끝까지)
    const others = [dummy(world, 'amtak', -600, -400, 50), dummy(world, 'amtak', 900, 500, 50), dummy(world, 'amtak', -950, 550, 50)];
    const crier = dummy(world, 'ureumdak', 250, 0);
    crowNow(world, crier);
    runTicks(world, 1);
    const d0 = stat(player, 'damage');
    world.fx.length = 0;
    // 우는 닭을 쓰러뜨리는 것이 울음 끊기다
    playerCtx(player).hit(crier, { damage: crier.hp + 1, raw: true });
    runTicks(world, 1);
    for (const e of others) expect(e.statuses.stun?.t ?? 0).toBeGreaterThan(1.1);
    expect(stat(player, 'damage')).toBeCloseTo(d0 * 1.25, 6);
    const ring = world.fx.find((f) => f.kind === 'ring' && f.s === 900 && f.c === P.ice)!;
    expect(Math.hypot(ring.x - 250, ring.y)).toBeLessThan(1);
    expect(fxOf(world, 'flash', P.ice)).toBe(1);
    expect(sfx(world, 'jing')).toBe(1);

    // 1.2초 뒤에는 풀린다
    runTicks(world, ticks(1.3));
    for (const e of others) expect(e.statuses.stun?.t ?? 0).toBeLessThanOrEqual(0);

    // 쉬는 동안(첫 끊기 뒤 4초): 멎게 하지 않고 피해 +25% 시간만 다시 잡는다
    runTicks(world, ticks(2.5));
    // 날벼락이 우는 닭을 치므로 이번 닭은 버티게 둔다
    const c2 = dummy(world, 'ureumdak', 250, 0, 100);
    crowNow(world, c2);
    world.fx.length = 0;
    world.reportCrowCut(0, c2.x, c2.y);
    runTicks(world, 1);
    for (const e of others) expect(e.statuses.stun?.t ?? 0).toBeLessThanOrEqual(0);
    expect(fxOf(world, 'ring', P.ice)).toBe(0);
    // 첫 피해 시간(6초)이 지난 뒤에도 다시 잡은 만큼 남는다
    runTicks(world, ticks(3));
    expect(stat(player, 'damage')).toBeCloseTo(d0 * 1.25, 6);
    runTicks(world, ticks(3.2));
    expect(stat(player, 'damage')).toBeCloseTo(d0, 6);

    // 8초가 지나면 다시 멎는다
    playerCtx(player).hit(c2, { damage: c2.hp + 1, raw: true });
    runTicks(world, 1);
    for (const e of others) expect(e.statuses.stun?.t ?? 0).toBeGreaterThan(1.1);
  });

  it('두 장이면 울음을 끊어도 다른 닭이 멎지 않는다', () => {
    const { world, player } = setWorld();
    giveCard(player, 'goppul');
    giveCard(player, 'nalbyeorak');
    const other = dummy(world, 'amtak', -600, -400, 50);
    const crier = dummy(world, 'ureumdak', 250, 0);
    crowNow(world, crier);
    const d0 = stat(player, 'damage');
    playerCtx(player).hit(crier, { damage: crier.hp + 1, raw: true });
    runTicks(world, 1);
    expect(other.statuses.stun?.t ?? 0).toBeLessThanOrEqual(0);
    expect(stat(player, 'damage')).toBe(d0);
  });
});

// ── 초단 ────────────────────────────────────────────────────────────────────

describe('SET3 이름 족보: 초단', () => {
  const grass = (world: World) => world.zones.filter((z) => !z.dead && z.team === 0 && z.visual === 'wind');

  it('움직이면 지나간 자리에 풀(둘레 44, 3초)이 돋는다. 서 있으면 더 돋지 않는다. 넓이 · 지속 스탯은 타지 않는다', () => {
    const { world, player } = setWorld();
    player.stats.setMods('wide', [
      { stat: 'area', pct: 0.5 },
      { stat: 'duration', pct: 0.5 },
    ]);
    standUp(player, 'chodan');
    runTicks(world, ticks(2));
    expect(grass(world).length).toBe(1);
    // 걸으면 0.4초마다 하나씩: 살아 있는 풀은 여덟 장쯤이다
    runTicks(world, ticks(4), { mx: 1 });
    const g = grass(world);
    expect(g.length).toBeGreaterThanOrEqual(7);
    expect(g.length).toBeLessThanOrEqual(9);
    for (const z of g) {
      expect(z.shape).toEqual({ kind: 'circle', r: 44 });
      expect(z.color).toBe(P.jade);
      expect(z.duration).toBeCloseTo(3, 6);
    }
    // 풀은 걸어온 자취를 따라 늘어선다
    const xs = g.map((z) => z.x).sort((a, b) => a - b);
    expect(xs[xs.length - 1]! - xs[0]!).toBeGreaterThan(300);
    expect(fxOf(world, 'leaf', P.jade)).toBeGreaterThan(0);
    // 멈추면 3초 뒤 다 지고 새로 돋지 않는다
    runTicks(world, ticks(3.2));
    expect(grass(world).length).toBe(0);
  });

  it('풀을 밟은 닭은 35% 느려진다. 풀 밖의 닭은 그대로다', () => {
    const { world, player } = setWorld();
    standUp(player, 'chodan');
    runTicks(world, ticks(0.5));
    const z = grass(world)[0]!;
    const on = dummy(world, 'amtak', z.x + 10, z.y, 50);
    const off = dummy(world, 'amtak', z.x + 300, z.y, 50);
    runTicks(world, ticks(0.6));
    expect(on.statuses.slow?.t ?? 0).toBeGreaterThan(0);
    expect(on.statuses.slow?.power).toBeCloseTo(0.35, 6);
    expect(on.hp).toBeLessThan(on.maxHp);
    expect(off.statuses.slow?.t ?? 0).toBeLessThanOrEqual(0);
  });

  it('걸어서 달아나면 뒤쫓는 닭이 풀을 밟아 처진다: 두 장만 쥔 판보다 덜 따라온다', () => {
    /** 오른쪽으로 4초 걷다 서는 동안 뒤쫓는 암탉 셋이 온 거리의 평균 */
    const chase = (set: boolean): number => {
      const { world, player } = setWorld();
      if (set) standUp(player, 'chodan');
      else for (const c of ['gwansol', 'ssuktteum']) giveCard(player, c);
      const hens = [-90, -130, -170].map((x, i) => spawnTestEnemy(world, 'amtak', x, (i - 1) * 30, { hpMul: 50 }));
      runTicks(world, ticks(4), { mx: 1 });
      runTicks(world, ticks(1.5));
      return hens.reduce((n, e, i) => n + (e.x - [-90, -130, -170][i]!), 0) / hens.length;
    };
    const free = chase(false);
    const held = chase(true);
    expect(free).toBeGreaterThan(200);
    expect(held).toBeLessThan(free - 30);
  });

  it('목표를 이룬 길목마다 최대 체력 +2 와 회복 2. 판 내내 쌓이고, 족보가 깨졌다 다시 서도 이어 센다', () => {
    const { world, player, log } = setWorld({ idle: false, spec: { objective: 'purge', budget: 6 } });
    standUp(player, 'chodan');
    const hp0 = stat(player, 'maxHp');
    const clear = (): void => {
      runTicks(world, ticks(120), {}, () => {
        if (world.tick % 6 === 0) killAll(world, 0);
        return log.cleared;
      });
      expect(log.cleared).toBe(true);
      runTicks(world, 2);
    };
    sim(player).hp = player.maxHp - 50;
    const before = player.hp;
    clear();
    expect(stat(player, 'maxHp')).toBe(hp0 + 2);
    expect(player.hp).toBeGreaterThanOrEqual(before + 2);
    log.cleared = false;
    world.beginCombat({ ...world.spec!, seed: 99 });
    clear();
    expect(stat(player, 'maxHp')).toBe(hp0 + 4);
    removeCard(player, 'galdae');
    expect(stat(player, 'maxHp')).toBe(hp0);
    giveCard(player, 'galdae');
    expect(stat(player, 'maxHp')).toBe(hp0 + 4);
  });
});

// ── 삼광 ────────────────────────────────────────────────────────────────────

describe('SET3 이름 족보: 삼광', () => {
  const CARDS = ['gongsanmyeongwol', 'bigwang', 'bulssidanji'];

  it('다 운 울음의 새벽 빛 고리가 나를 태우지 않고, 그 자리에서 둘레 900 의 닭에게 lv(150) 달 피해와 기절 1초를 준다', () => {
    const run = (set: boolean): { world: World; player: Player; near: Enemy; far: Enemy; hp0: number } => {
      const { world, player } = setWorld();
      sim(player).iframes = 0;
      if (set) standUp(player, 'samgwang');
      runTicks(world, 1);
      const crier = dummy(world, 'ureumdak', 150, 0, 100);
      const near = dummy(world, 'amtak', 900, 200, 50);
      const far = dummy(world, 'amtak', -950, 0, 50);
      crowNow(world, crier, 0.3, 400);
      world.fx.length = 0;
      const hp0 = player.hp;
      runTicks(world, ticks(0.6), {}, () => world.zones.some((z) => z.team === 1 && z.visual === 'dawn'));
      expect(world.zones.some((z) => !z.dead && z.team === 1 && z.visual === 'dawn')).toBe(true);
      // 고리가 밤손님을 지나갈 때까지
      runTicks(world, ticks(1.5));
      return { world, player, near, far, hp0 };
    };
    const off = run(false);
    expect(off.player.hp).toBeLessThan(off.hp0);
    expect(off.near.hp).toBe(off.near.maxHp);

    const on = run(true);
    expect(on.player.hp).toBe(on.hp0);
    const blast = refHit(CARDS, 'amtak', 50, 900, (c) => ({ damage: lv(c, 150), element: 'moon' }));
    expect(blast).toBeGreaterThan(100);
    expect(on.near.maxHp - on.near.hp).toBeCloseTo(blast, 4);
    expect(on.far.hp).toBe(on.far.maxHp);
    // 고리 하나에 한 번
    expect(fxOf(on.world, 'ring', P.moon)).toBe(1);
    expect(fxOf(on.world, 'flash', P.moon)).toBe(1);
    const ring = on.world.fx.find((f) => f.kind === 'ring' && f.c === P.moon)!;
    expect(ring.s).toBe(900);
    expect(Math.hypot(ring.x - 150, ring.y)).toBeLessThan(1);
  });

  it('맞은 닭은 1초 기절한다', () => {
    const { world, player } = setWorld();
    standUp(player, 'samgwang');
    runTicks(world, 1);
    const crier = dummy(world, 'ureumdak', 150, 0, 100);
    const near = dummy(world, 'amtak', 500, 0, 50);
    crowNow(world, crier, 0.3, 400);
    runTicks(world, ticks(0.6), {}, () => near.hp < near.maxHp);
    expect(near.hp).toBeLessThan(near.maxHp);
    expect(near.statuses.stun?.t ?? 0).toBeGreaterThan(0.8);
    expect(near.statuses.stun?.t ?? 0).toBeLessThanOrEqual(1);
  });

  it('우두머리가 공격으로 까는 새벽 빛(더운 볕살 · 볕 띠)은 울음이 아니다: 달빛이 터지지 않는다', () => {
    const { world, player } = setWorld();
    standUp(player, 'samgwang');
    runTicks(world, 1);
    const caster = dummy(world, 'amtak', 400, 0, 50);
    const near = dummy(world, 'amtak', 300, 200, 50);
    world.fx.length = 0;
    // 어미의 볕살(줄) · 첫닭의 볕 띠(네모): 닭 쪽 · visual 'dawn' · P.dawnHot
    createEnemyZone(world, caster as SimEnemy, { x: 400, y: 0, angle: 0, shape: { kind: 'line', len: 300, width: 40 }, visual: 'dawn', color: P.dawnHot, delay: 0.3, duration: 0, damage: 5 });
    createEnemyZone(world, null, { x: -400, y: 0, angle: 0, shape: { kind: 'rect', w: 200, h: 400 }, visual: 'dawn', color: P.dawnHot, delay: 0.3, duration: 1, damage: 5 });
    runTicks(world, ticks(1.5));
    expect(fxOf(world, 'ring', P.moon)).toBe(0);
    expect(near.hp).toBe(near.maxHp);
  });

  it('울음 끊기 길목의 새벽이 싸움터를 덮을 때: 나는 다치지 않고 내 둘레 900 의 닭이 맞는다', () => {
    const dawn = (set: boolean): { player: Player; hp0: number; guard: Enemy; world: World } => {
      const { world, player } = setWorld({ spec: { objective: 'silence' } });
      if (set) standUp(player, 'samgwang');
      runTicks(world, 1);
      // 우는 닭은 멀리, 지키는 닭은 내 곁에(우는 닭의 고리 900 밖)
      const crier = dummy(world, 'ureumdak', -950, 0, 100);
      const guard = dummy(world, 'amtak', 150, 300, 50);
      expect(Math.hypot(guard.x - crier.x, guard.y - crier.y)).toBeGreaterThan(900);
      // 새벽 게이지가 거의 찼다: 이 울음 하나가 다 울면 새벽이 온다
      world.combat.dawn = 0.99;
      crowNow(world, crier, 0.3, 100);
      world.fx.length = 0;
      const hp0 = player.hp;
      runTicks(world, ticks(1));
      expect(world.fx.some((f) => f.kind === 'flash' && f.c === P.dawn && (f.s ?? 0) >= 1)).toBe(true);
      return { player, hp0, guard, world };
    };
    const off = dawn(false);
    expect(off.player.hp).toBeLessThan(off.hp0 - 100);
    expect(off.guard.hp).toBe(off.guard.maxHp);
    const on = dawn(true);
    expect(on.player.hp).toBe(on.hp0);
    expect(on.guard.hp).toBeLessThan(on.guard.maxHp);
    expect(on.guard.statuses.stun?.t ?? 0).toBeGreaterThan(0);
    // 고리 둘: 우는 닭 자리(빛 고리) 하나, 내 자리(싸움터를 덮는 새벽) 하나
    const rings = on.world.fx.filter((f) => f.kind === 'ring' && f.c === P.moon && f.s === 900);
    expect(rings.length).toBe(2);
    expect(rings.some((f) => Math.hypot(f.x - on.player.x, f.y - on.player.y) < 1)).toBe(true);
  });
});

// ── 멍텅구리 ────────────────────────────────────────────────────────────────

describe('SET3 이름 족보: 멍텅구리', () => {
  it('재주 칸이 하나 늘어 다섯째 재주를 들고, 그 재주가 실제로 나간다', () => {
    const { world, player } = setWorld();
    dummy(world, 'amtak', 300, 0, 100);
    for (const id of SKILLS.slice(0, 4)) expect(giveSkill(player, id)).toBe(true);
    expect(skillSlots(player)).toBe(4);
    expect(giveSkill(player, 'set3t.s5')).toBe(false);
    standUp(player, 'meongteongguri');
    expect(skillSlots(player)).toBe(5);
    expect(giveSkill(player, 'set3t.s5')).toBe(true);
    expect(giveSkill(player, 'set3t.s6')).toBe(false);
    runTicks(world, ticks(3));
    expect(casts['set3t.s5'] ?? 0).toBeGreaterThanOrEqual(2);
  });

  it('족보가 깨져도 이미 든 다섯째 재주는 남아서 계속 나간다. 새로 다섯째를 들지는 못한다', () => {
    const { world, player } = setWorld();
    dummy(world, 'amtak', 300, 0, 100);
    standUp(player, 'meongteongguri');
    for (const id of SKILLS.slice(0, 5)) expect(giveSkill(player, id)).toBe(true);
    removeCard(player, 'hwimori');
    expect(player.sets).not.toContain('meongteongguri');
    expect(skillSlots(player)).toBe(4);
    expect(player.skills.length).toBe(5);
    casts['set3t.s5'] = 0;
    runTicks(world, ticks(3));
    expect(casts['set3t.s5']).toBeGreaterThanOrEqual(2);
    // 하나를 내려놓으면 넷이 되어 칸이 찼다: 다시 다섯째를 들 수 없다
    expect(removeSkill(player, 'set3t.s1')).toBe(true);
    expect(giveSkill(player, 'set3t.s6')).toBe(false);
    // 다시 서면 다섯째 칸이 돌아온다
    giveCard(player, 'hwimori');
    expect(giveSkill(player, 'set3t.s6')).toBe(true);
  });
});

// ── 피박 ────────────────────────────────────────────────────────────────────

describe('SET3 이름 족보: 피박', () => {
  it('쥔 피 한 장마다 피해 +1.5%, 겹친 장수까지 센다. 띠 · 열끗 · 광은 세지 않는다', () => {
    const { world, player } = setWorld();
    const d0 = stat(player, 'damage');
    standUp(player, 'pibak');
    expect(stat(player, 'damage')).toBeCloseTo(d0 * (1 + 0.015 * 3), 9);
    // 피를 더 쥔다: 짚신 넷 더(겹침) · 갈대 둘
    for (let i = 0; i < 4; i++) giveCard(player, 'jipsin');
    giveCard(player, 'galdae');
    giveCard(player, 'galdae');
    // 띠 · 열끗 · 광
    giveCard(player, 'bonghwa');
    giveCard(player, 'solgae');
    giveCard(player, 'gongsanmyeongwol');
    runTicks(world, ticks(1.1));
    expect(stat(player, 'damage')).toBeCloseTo(d0 * (1 + 0.015 * 9), 9);

    // 실제 타격이 그만큼 세다: 두 장만 쥔(족보가 없는) 같은 판과 견준다
    const a = dummy(world, 'amtak', 200, 0, 50);
    playerCtx(player).hit(a, { damage: 10, element: 'phys' });
    const bare = setWorld();
    for (const c of player.cards) if (c.defId !== 'tteokgomul') for (let i = 0; i < c.stacks; i++) giveCard(bare.player, c.defId);
    expect(bare.player.sets).not.toContain('pibak');
    const b = dummy(bare.world, 'amtak', 200, 0, 50);
    playerCtx(bare.player).hit(b, { damage: 10, element: 'phys' });
    expect((a.maxHp - a.hp) / (b.maxHp - b.hp)).toBeCloseTo((1 + 0.015 * 9) / 1, 6);
  });

  it('보정은 길목을 넘어 남고, 족보가 깨지면 걷힌다', () => {
    const { world, player } = setWorld();
    const d0 = stat(player, 'damage');
    standUp(player, 'pibak');
    giveCard(player, 'jipsin');
    runTicks(world, ticks(1.1));
    const on = d0 * (1 + 0.015 * 4);
    expect(stat(player, 'damage')).toBeCloseTo(on, 9);
    world.beginCombat({ ...world.spec!, seed: 5 });
    if (world.director !== null) world.director.done = true;
    runTicks(world, ticks(1.5));
    expect(stat(player, 'damage')).toBeCloseTo(on, 9);
    removeCard(player, 'somibul');
    expect(stat(player, 'damage')).toBeCloseTo(d0, 9);
  });
});

// ── 총통 ────────────────────────────────────────────────────────────────────

describe('SET3 이름 족보: 총통', () => {
  it('대장닭은 나타나자마자 최대 체력의 12% 를 벼락으로 맞는다. 한 번뿐이고, 졸개는 맞지 않는다', () => {
    const { world, player } = setWorld();
    standUp(player, 'chongtong');
    runTicks(world, 1);
    const f = spawnTestFlock(world, [{ enemy: 'amtak', count: 3 }], 320, 0);
    for (const e of f) holdStill(e);
    const [lead, heir, last] = f;
    world.fx.length = 0;
    runTicks(world, ticks(0.25));
    expect(lead!.hp).toBeCloseTo(lead!.maxHp * 0.88, 6);
    expect(heir!.hp).toBe(heir!.maxHp);
    expect(last!.hp).toBe(last!.maxHp);
    const beam = world.fx.find((f) => f.kind === 'beam' && f.c === P.violet)!;
    expect(beam.a).toBeCloseTo(-Math.PI / 2, 9);
    expect(beam.s).toBe(320);
    expect(beam.n).toBe(10);
    expect(Math.hypot(beam.x - lead!.x, beam.y - lead!.y)).toBeLessThan(1);
    runTicks(world, ticks(2));
    expect(lead!.hp).toBeCloseTo(lead!.maxHp * 0.88, 6);

    // 자리를 물려받아 새로 선 대장닭도 마찬가지다(물려받으며 커진 최대 체력의 12%)
    playerCtx(player).hit(lead!, { damage: lead!.hp + 1, raw: true });
    runTicks(world, ticks(1.5));
    expect(heir!.leader).toBe(false);
    expect(heir!.hp).toBe(heir!.maxHp);
    runTicks(world, ticks(0.5));
    expect(heir!.leader).toBe(true);
    expect(heir!.promotions).toBe(1);
    expect(heir!.hp).toBeCloseTo(heir!.maxHp * 0.88, 6);
    expect(last!.hp).toBe(last!.maxHp);
  });

  it('등장 연출 중인 대장은 내려앉은 뒤에 맞는다', () => {
    const { world, player } = setWorld();
    standUp(player, 'chongtong');
    runTicks(world, 1);
    const f = spawnFlock(world, [{ enemy: 'amtak', count: 2 }], 320, 0, false)!;
    const lead = f.members[0]!;
    expect(lead.leader).toBe(true);
    expect(lead.spawnT).toBeGreaterThan(0.3);
    runTicks(world, ticks(0.3));
    expect(lead.hp).toBe(lead.maxHp);
    runTicks(world, ticks(1.5), {}, () => lead.hp < lead.maxHp);
    expect(lead.spawnT).toBeLessThanOrEqual(0);
    expect(lead.hp).toBeCloseTo(lead.maxHp * 0.88, 6);
  });

  it('우두머리는 등장 연출(무적)이 끝나면 한 번 맞는다. 두 번 맞지 않는다', () => {
    const { world, player } = setWorld({ idle: false, spec: { objective: 'boss', kind: 'boss', bossId: 'set3t.boss' } });
    standUp(player, 'chongtong');
    const b = world.getEnemy(world.combat.bossId)!;
    expect(b.boss).not.toBeNull();
    runTicks(world, 2);
    expect(b.boss!.invuln || b.boss!.introT > 0).toBe(true);
    expect(b.hp).toBe(b.maxHp);
    runTicks(world, ticks(15), {}, () => b.hp < b.maxHp);
    expect(b.hp).toBeCloseTo(b.maxHp * 0.88, 4);
    runTicks(world, ticks(5));
    expect(b.hp).toBeCloseTo(b.maxHp * 0.88, 4);
  });
});

// ── 판과 굴 ─────────────────────────────────────────────────────────────────

describe('SET3 이름 족보: 판과 굴', () => {
  it('세 패는 모두 고르기에 나오는 패이고, 잠긴 패를 푸는 업적이 이름 족보 자신을 요구하지 않는다(맞출 수 있다)', () => {
    const none = new Set<string>();
    for (const id of MINE) {
      for (const c of cardsOf(id)) {
        const def = Cards.get(c);
        expect(def.special, c).not.toBe(true);
        if (isOpen(def, none)) continue;
        const ach = Achievements.get(def.unlock!);
        const goal = ach.goal as { counter?: string };
        for (const s of MINE) expect(goal.counter, `${c} → ${ach.id}`).not.toBe(`set:${s}`);
      }
    }
  });

  it('고도리: 판에서 맞추면 set:godori 가 굴에 들어가 「새 다섯 마리」가 선다. 족보 가짓수도 함께 오른다', () => {
    const meta = createMeta({ storage: null, page: null, host: () => null, now: () => 0 });
    const cfg = meta.buildRunConfig({ charId: 'jokjebi', depth: 0, whims: [], mode: 'story' });
    const run = Run.create(cfg, { seenStory: () => true });
    run.pickNode(run.choices()[0]!.id);
    const p = run.world.players[0]!;
    // 까치 · 까마귀 · 솔개는 처음부터 열려 있다
    for (const id of ['kkachi', 'kkamagwi', 'solgae']) {
      expect(isOpen(Cards.get(id), new Set(cfg.unlocked))).toBe(true);
      giveCard(p, id);
    }
    expect(p.sets).toContain('godori');
    expect(run.counter('set:godori')).toBe(1);
    run.abandon();
    const rewards = meta.applyRunResult(run.result!, { mode: 'story', depth: 0 });
    expect(Achievements.get('ach.godori').goal).toEqual({ counter: 'set:godori', gte: 1 });
    expect(rewards.achievements).toContain('ach.godori');
    expect(meta.achievementProgress('ach.jokbobaksa').value).toBeGreaterThanOrEqual(1);
  });

  it('여덟 이름 족보 모두 판에서 서면 판의 통계 set:<id> 가 오른다', () => {
    for (const id of MINE) {
      const run = Run.create(
        {
          seed: `set3-${id}`,
          mode: 'story',
          depth: 0,
          whims: [],
          players: [{ slot: 0, name: '시험', charId: 'set3t.char', local: true }],
          metaMods: [[]],
          perks: [[]],
          unlocked: [],
        },
        { seenStory: () => true },
      );
      run.pickNode(run.choices()[0]!.id);
      const p = run.world.players[0]!;
      for (const c of cardsOf(id)) giveCard(p, c);
      expect(p.sets).toContain(id);
      expect(run.counter(`set:${id}`), id).toBe(1);
    }
  });
});

// ── 실제 싸움에서 여럿이 함께 ───────────────────────────────────────────────

describe('SET3 이름 족보: 진짜 연출가 · 진짜 연장과 함께', () => {
  /** 가장 가까운 닭을 겨눠 쏘는 한 틱의 조작 */
  const shootNearest = (world: World, player: Player, fire = true): InputFrame => {
    const e = world.nearestEnemy(player.x, player.y);
    return input({ fire: fire && e !== null, aim: e === null ? 0 : Math.atan2(e.y - player.y, e.x - player.x), aimDist: 300 });
  };

  it('대장 사냥(§18): 족제비가 새총으로 연출가의 무리를 잡는다. 홍단이 후계자를 같은 틱에 쓰러뜨리고, 총통이 새 대장마다 12% 를 먼저 깎는다', () => {
    const kills: Array<{ ev: KillEvent; tick: number }> = [];
    let ref: World | null = null;
    const { world, player } = makeTestWorld({
      charId: 'jokjebi',
      idle: false,
      seed: 21,
      spec: { objective: 'purge', budget: 16 },
      hooks: { kill: (ev) => kills.push({ ev, tick: ref!.tick }) },
    });
    ref = world;
    sim(player).iframes = 1e9;
    standUp(player, 'hongdan');
    standUp(player, 'chongtong');
    /** 대장이 된 첫 틱 · 그때의 최대 체력 */
    const led = new Map<number, { tick: number; maxHp: number }>();
    /** 총통의 빛줄기(굵기 10) · 홍단의 획(도깨비불 색)이 난 틱과 자리 */
    const beams: Array<{ x: number; y: number; tick: number }> = [];
    const slashes: Array<{ x: number; y: number; tick: number }> = [];
    /** 대장마다 그 무리에서 자리를 물려받을 닭(틱 직전에 본 것) · 쓰러진 대장과 그 후계자 */
    const heirs = new Map<number, Enemy>();
    const fallen: Array<{ u: { ev: KillEvent; tick: number }; h: Enemy | undefined }> = [];
    for (let i = 0; i < ticks(90); i++) {
      heirs.clear();
      for (const e of world.enemies) {
        if (e.dead || !e.leader) continue;
        let h: Enemy | null = null;
        for (const m of world.enemies) if (!m.dead && !m.leader && m.flockId === e.flockId && m.flockId >= 0 && (h === null || m.rank < h.rank)) h = m;
        if (h !== null) heirs.set(e.id, h);
      }
      world.fx.length = 0;
      const k0 = kills.length;
      world.step([shootNearest(world, player)]);
      for (const k of kills.slice(k0)) if (k.ev.usurp > 0) fallen.push({ u: k, h: heirs.get(k.ev.enemyId) });
      for (const f of world.fx) {
        if (f.kind === 'beam' && f.c === P.violet && f.n === 10) beams.push({ x: f.x, y: f.y, tick: world.tick });
        if (f.kind === 'slash' && f.c === P.wisp) slashes.push({ x: f.x, y: f.y, tick: world.tick });
      }
      for (const e of world.enemies) if (e.leader && !e.dead && e.spawnT <= 0 && !led.has(e.id)) led.set(e.id, { tick: world.tick, maxHp: e.maxHp });
      if (world.combat.cleared) break;
    }
    expect(world.combat.cleared).toBe(true);
    expect(fallen.length).toBeGreaterThanOrEqual(2);
    let fell = 0;
    for (const { u, h } of fallen) {
      if (h === undefined || h.elite) continue;
      // 후계자는 대장과 같은 틱에 쓰러지고, 그 자리에 홍단의 획이 난다
      expect(h.dead).toBe(true);
      expect(kills.some((k) => k.ev.enemyId === h.id && k.tick === u.tick && k.ev.usurp === 0)).toBe(true);
      expect(slashes.some((s) => s.tick === u.tick && Math.hypot(s.x - h.x, s.y - h.y) < 1)).toBe(true);
      fell++;
    }
    expect(fell).toBeGreaterThanOrEqual(2);
    // 대장으로 선 닭은 모두(새로 선 대장까지) 선 지 0.25초 안에 총통의 빛줄기를 맞았다
    expect(led.size).toBeGreaterThanOrEqual(3);
    for (const [id, l] of led) {
      expect(
        beams.some((b) => b.tick >= l.tick && b.tick <= l.tick + ticks(0.25)),
        `대장 ${id}`,
      ).toBe(true);
    }
  });

  it('두 족보 없이 같은 싸움을 하면 후계자는 대장과 함께 쓰러지지 않는다(앞 시험의 대조)', () => {
    const kills: Array<{ ev: KillEvent; tick: number }> = [];
    let ref: World | null = null;
    const { world, player } = makeTestWorld({
      charId: 'jokjebi',
      idle: false,
      seed: 21,
      spec: { objective: 'purge', budget: 16 },
      hooks: { kill: (ev) => kills.push({ ev, tick: ref!.tick }) },
    });
    ref = world;
    sim(player).iframes = 1e9;
    for (const c of ['bonghwa', 'pungbibaksan', 'jeoseungmyeongbu', 'byeorangnom']) giveCard(player, c);
    let beams = 0;
    for (let i = 0; i < ticks(90) && !world.combat.cleared; i++) {
      world.fx.length = 0;
      world.step([shootNearest(world, player)]);
      beams += world.fx.filter((f) => f.kind === 'beam' && f.n === 10).length;
    }
    const usurps = kills.filter((k) => k.ev.usurp > 0);
    expect(usurps.length).toBeGreaterThanOrEqual(2);
    // 대장이 쓰러진 틱에 같은 무리에서 함께 쓰러진 닭(불 · 바람 패가 우연히 잡은 것 말고)은 거의 없다
    const together = usurps.filter((u) => kills.some((k) => k.tick === u.tick && k.ev.flockId === u.ev.flockId && k.ev.usurp === 0)).length;
    expect(together).toBeLessThan(usurps.length);
    expect(beams).toBe(0);
  });

  it('울음 장사(§18): 울음 끊기 길목에서 청단이 날벼락 · 고뿔과 함께 돈다. 끊을 때마다 싸움터가 멎어, 울음이 끝까지 울리지 못한다', () => {
    const { world, player, log } = makeTestWorld({ charId: 'jokjebi', idle: false, seed: 5, spec: { objective: 'silence', budget: 14 } });
    sim(player).iframes = 1e9;
    standUp(player, 'cheongdan');
    let sweeps = 0;
    let dawns = 0;
    for (let i = 0; i < ticks(40) && !world.combat.cleared; i++) {
      world.fx.length = 0;
      world.step([shootNearest(world, player)]);
      dawns += world.zones.filter((z) => z.team === 1 && z.visual === 'dawn' && z.age <= DT).length;
      if (world.fx.some((f) => f.kind === 'ring' && f.c === P.ice && f.s === 900)) {
        sweeps++;
        // 이 틱에 싸움터의 (정예 · 우두머리가 아닌) 닭이 전부 멎었다
        const live = world.enemies.filter((e) => !e.dead && e.spawnT <= 0 && !e.elite && e.boss === null);
        expect(live.length).toBeGreaterThan(0);
        for (const e of live) expect(e.statuses.stun?.t ?? 0, `${e.defId} ${e.id}`).toBeGreaterThan(1);
      }
    }
    expect(world.combat.cleared).toBe(true);
    expect(log.counters.crowCuts ?? 0).toBeGreaterThanOrEqual(2);
    expect(sweeps).toBeGreaterThanOrEqual(1);
    expect(dawns).toBe(0);
  });

  it('새벽 장사: 삼광과 총통만 쥐고 울음 끊기 길목에서 손을 놓는다. 다 운 울음마다 그 자리에서 달빛이 닭을 치고, 무리의 대장은 내려앉자마자 12% 를 잃는다', () => {
    // 치지 않는 시험 손님이라 닭이 잃는 체력은 두 족보가 낸 것뿐이다
    const { world, player } = makeTestWorld({ charId: 'set3t.char', idle: false, seed: 5, spec: { objective: 'silence', budget: 14 } });
    sim(player).iframes = 1e9;
    standUp(player, 'samgwang');
    standUp(player, 'chongtong');
    const dawns: Array<{ x: number; y: number; tick: number }> = [];
    const moons: Array<{ x: number; y: number; tick: number }> = [];
    const led = new Map<number, number>();
    const beams: number[] = [];
    const hp = new Map<number, number>();
    let struck = 0;
    for (let i = 0; i < ticks(30) && !world.combat.cleared; i++) {
      hp.clear();
      for (const e of world.enemies) hp.set(e.id, e.hp);
      world.fx.length = 0;
      world.step([input()]);
      for (const z of world.zones) if (z.team === 1 && z.visual === 'dawn' && z.age <= DT) dawns.push({ x: z.x, y: z.y, tick: world.tick });
      for (const f of world.fx) {
        if (f.kind === 'ring' && f.c === P.moon && f.s === 900) moons.push({ x: f.x, y: f.y, tick: world.tick });
        if (f.kind !== 'beam' || f.n !== 10) continue;
        beams.push(world.tick);
        // 빛줄기를 맞은 대장은 그 틱에 최대 체력의 12% 를 잃었다
        const e = world.enemies.find((o) => o.leader && Math.hypot(o.x - f.x, o.y - f.y) < 8)!;
        expect(e).toBeDefined();
        expect(hp.get(e.id)! - e.hp).toBeGreaterThanOrEqual(e.maxHp * 0.12 - 1e-6);
        struck++;
      }
      for (const e of world.enemies) if (e.leader && !e.dead && e.spawnT <= 0 && !led.has(e.id)) led.set(e.id, world.tick);
    }
    expect(dawns.length).toBeGreaterThanOrEqual(2);
    for (const d of dawns) expect(moons.some((m) => m.tick >= d.tick && m.tick <= d.tick + ticks(0.15) && Math.hypot(m.x - d.x, m.y - d.y) < 1)).toBe(true);
    expect(led.size).toBeGreaterThanOrEqual(2);
    expect(struck).toBe(led.size);
    for (const t of led.values()) expect(beams.some((b) => b >= t && b <= t + ticks(0.25))).toBe(true);
  });

  it('멍텅구리는 단계 올림에 다섯째 재주를 내놓는다. 골라 든 진짜 재주가 싸움에서 돈다', () => {
    const { world, player } = makeTestWorld({ charId: 'jokjebi', idle: false, seed: 9, spec: { objective: 'purge', budget: 30 } });
    sim(player).iframes = 1e9;
    for (const id of ['bulkkonnori', 'chajeon', 'biseokchigi']) expect(giveSkill(player, id)).toBe(true);
    expect(player.skills.length).toBe(4);
    const offerCtx = (s: number): OfferCtx => ({ rng: new Rng(`set3-meong/${s}`), unlocked: new Set(), banished: new Set(), act: 1, mods: baseRunMods() });
    const newSkill = (): UpgradeOption | undefined => {
      for (let s = 0; s < 200; s++) {
        const o = levelUpOptions(player, offerCtx(s), 3).find((x) => x.kind === 'skill');
        if (o) return o;
      }
      return undefined;
    };
    expect(newSkill()).toBeUndefined();
    standUp(player, 'meongteongguri');
    const opt = newSkill()!;
    expect(opt).toBeDefined();
    expect(applyOption(player, opt, world.mods)).toBe(true);
    expect(player.skills.length).toBe(5);
    const fifth = player.skills[4]!;
    expect(fifth.defId).toBe(opt.id);
    // 연출가가 내보내는 닭과 싸우는 동안 다섯째 재주가 재사용을 여러 번 돈다(나갈 때마다 재사용이 새로 잡힌다)
    let casts = 0;
    let last = fifth.cd;
    for (let i = 0; i < ticks(20) && !world.combat.cleared; i++) {
      world.step([shootNearest(world, player)]);
      if (fifth.cd > last + 1e-6) casts++;
      last = fifth.cd;
    }
    expect(casts).toBeGreaterThanOrEqual(2);
  });
});
