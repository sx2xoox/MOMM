/**
 * A1 밤손님 ㄱ: 족제비 · 여우 · 부엉이 · 삵, 그리고 여우의 그림자 분신 (docs/plan/arsenal.md §4 · §7, meta.md §5.3).
 * 밤손님마다 작은 싸움을 세워 버릇 · 고유 재주 · 회피가 설계서대로 나는지 본다. 끝에 진짜 싸움(연출가 · 봇)을 한 번씩 돈다.
 * 피해는 world.fx 의 'hit' · 'crit' 연출(n = 들어간 피해, id = 맞은 닭)로 한 대씩 읽는다. 시험용 정의는 id 앞에 'a1t.' 를 붙인다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import type { ChickenLook } from '@/render/look';
import { P } from '@/render/palette';
import { hurtPlayer } from '@/sim/damage';
import type { SimPlayer } from '@/sim/internal';
import { Allies, Characters, Weapons, defineCard, defineEnemy, defineSkill } from '@/sim/registry';
import {
  chargeShot,
  countFx,
  giveCard,
  giveSkill,
  holdStill,
  makeTestWorld,
  playerCtx,
  runTicks,
  spawnTestEnemy,
  spawnTestFlock,
  swapWeapon,
  testSpec,
  upgradeWeapon,
} from '@/sim/testkit';
import type { TestLog } from '@/sim/testkit';
import type { InputFrame } from '@/input/types';
import type { Enemy, Player, Projectile } from '@/sim/types';
import { DT } from '@/sim/types';
import { World } from '@/sim/world';
import { botInputs } from '../../tools/bot/bot';

// ── 시험용 정의 ─────────────────────────────────────────────────────────────
const T = (ko: string): { ko: string } => ({ ko });
const LOOK: ChickenLook = { body: 'hen', size: 28, palette: { body: '#c8b79a' } };
const BASE = { blurb: T('시험용 닭이다.'), look: LOOK, radius: 12, xp: 1, speed: 0, touch: 0, move: { kind: 'static' as const } };
/** 밀리지 않는 과녁 */
defineEnemy({ ...BASE, id: 'a1t.post', name: T('말뚝'), tier: 'grunt', hp: 100, mass: 1000 });
/** 덩치 큰 과녁(최대 체력이 크다) */
defineEnemy({ ...BASE, id: 'a1t.big', name: T('덩치'), tier: 'heavy', hp: 400, mass: 1000 });
/** 한 대에 쓰러지는 과녁 */
defineEnemy({ ...BASE, id: 'a1t.soft', name: T('허수'), tier: 'fodder', hp: 1, mass: 1 });
/** 눈길이 가는 쪽으로 걸어가기만 하는 닭(때리지 않는다) */
defineEnemy({ ...BASE, id: 'a1t.walker', name: T('걷는 닭'), tier: 'grunt', hp: 100, mass: 1, speed: 120, move: { kind: 'chase' } });

/** 0.5초마다 나가기만 하는 재주(여우의 꼬리 시험용) */
defineSkill({
  id: 'a1t.tick',
  name: T('똑딱'),
  desc: T('나가기만 한다.'),
  element: 'phys',
  icon: { motif: 'question' },
  cooldown: 0.5,
  levels: [{ desc: T('둘') }, { desc: T('셋') }, { desc: T('넷') }, { desc: T('다섯') }],
  cast() {},
});

// ── 도우미 ────────────────────────────────────────────────────────────────
/**
 * 그 밤손님의 시험 세상. 치명타는 끄고 시작 재주는 재워 두고 그 재주가 세운 동무는 물린다(피해를 한 대씩 견주려고).
 * 먼 구석에 닻 과녁을 세워 싸움이 끝나지 않게 한다
 */
function guest(charId: string, weaponId?: string): { world: World; player: Player; log: TestLog } {
  const made = makeTestWorld({ charId, weaponId });
  made.player.stats.setMods('a1t.nocrit', [{ stat: 'critChance', add: -1 }]);
  for (const s of made.player.skills) s.cd = 1e9;
  post(made.world, -700, -480);
  runTicks(made.world, 20);
  // 늘 켜진 재주(강강술래)의 춤꾼도 물린다. 쓰러진 자리는 5초 뒤에야 다시 찬다
  for (const a of made.world.allies) a.dead = true;
  made.world.fx.length = 0;
  return made;
}

function post(world: World, x: number, y: number, hpMul = 1000, id = 'a1t.post'): Enemy {
  const e = spawnTestEnemy(world, id, x, y, { hpMul });
  holdStill(e);
  return e;
}

/** 무리 하나를 세워 그 자리에 세워 둔다. 첫 닭이 대장이다 */
function flockAt(world: World, x: number, y: number, n: number, hpMul = 1000): Enemy[] {
  const f = spawnTestFlock(world, [{ enemy: 'a1t.post', count: n }], x, y);
  f.forEach((e, i) => {
    Object.assign(e, { x: x + i * 30, y, hp: e.hp * hpMul, maxHp: e.maxHp * hpMul });
    holdStill(e);
  });
  world.grid.rebuild(world.enemies);
  return f;
}

/** 그 닭에게 바로 들어간 피해들(지속 피해 빼고), 들어간 차례대로 */
function hits(world: World, e: Enemy): number[] {
  return world.fx.filter((f) => (f.kind === 'hit' || f.kind === 'crit') && f.id === e.id && f.s === undefined).map((f) => f.n ?? 0);
}

function idle(world: World, seconds: number, aim = 0): void {
  runTicks(world, Math.round(seconds / DT), { fire: false, aim });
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

/** 한 틱 회피한다(mx, my 쪽으로) */
function dash(world: World, mx: number, my: number): void {
  runTicks(world, 1, { dash: true, mx, my });
}

const counter = (player: Player, charId: string, key: string): number => (player as SimPlayer).counters[`char:${charId}`]?.[key] ?? 0;
const allyOf = (world: World, id: string): Array<World['allies'][number]> => world.allies.filter((a) => !a.dead && a.defId === id);
const stunned = (e: Enemy): boolean => (e.statuses.stun?.t ?? 0) > 0;

// ── 넷이 함께 지키는 약속 ─────────────────────────────────────────────────
describe('A1 밤손님 ㄱ: 정의', () => {
  const KIT: Array<[string, string, string, string[], string | undefined]> = [
    ['jokjebi', 'saechong', 'jwibulnori', ['dadeumi', 'yeopjeon', 'ttakchong'], undefined],
    ['yeou', 'yeouguseul', 'sumbakkokjil', ['banditbul', 'bangul', 'meokmul'], 'ach.munteok'],
    ['bueongi', 'hwal', 'yeonnalligi', ['hwaseung', 'geomungo', 'saechong'], 'ach.gwibalgeun'],
    ['sak', 'ttakchong', 'ganggangsullae', ['busitdol', 'nat', 'buk'], 'ach.bamchamgeori'],
  ];

  it.each(KIT)('%s: 시작 연장 %s · 시작 재주 %s · 숙련 연장 셋 · 칭호 셋 · 잠금', (id, weapon, skill, alts, unlock) => {
    const c = Characters.get(id);
    expect(c.rig).toBe(id);
    expect(c.weapon).toBe(weapon);
    expect(c.startSkill).toBe(skill);
    expect(c.altWeapons).toEqual(alts);
    // 숙련 9 의 셋째 칸은 다른 밤손님의 시작 연장이다
    expect(alts[2]).not.toBe(weapon);
    expect(Characters.all().some((o) => o.id !== id && o.weapon === alts[2])).toBe(true);
    for (const w of alts) expect(Weapons.has(w)).toBe(true);
    expect(c.titles).toHaveLength(3);
    expect(c.unlock).toBe(unlock);
    expect(c.startCards).toBeUndefined();
    // 시작하면 그 연장과 그 재주를 쥐고 있다
    const { player } = makeTestWorld({ charId: id });
    expect(player.weapon.defId).toBe(weapon);
    expect(player.skills.map((s) => s.defId)).toEqual([skill]);
  });

  it('넷의 몸과 회피가 다르다 (체력 · 걸음 · 회피 거리 · 무적 · 횟수)', () => {
    const shape = (id: string): string => {
      const c = Characters.get(id);
      return JSON.stringify([c.base?.maxHp, c.base?.moveSpeed, c.dash]);
    };
    expect(new Set(['jokjebi', 'yeou', 'bueongi', 'sak'].map(shape)).size).toBe(4);
    expect(Characters.get('jokjebi').dash).toEqual({ dist: 132, time: 0.18, iframes: 0.26, cooldown: 1.6, charges: 2 });
    expect(Characters.get('yeou').dash).toEqual({ dist: 150, time: 0.1, iframes: 0.3, cooldown: 2.4, charges: 1 });
    expect(Characters.get('bueongi').dash).toEqual({ dist: 230, time: 0.42, iframes: 0.5, cooldown: 2.6, charges: 1 });
    expect(Characters.get('sak').dash).toEqual({ dist: 150, time: 0.14, iframes: 0.22, cooldown: 1.9, charges: 1 });
    const { player } = makeTestWorld({ charId: 'bueongi' });
    expect(player.maxHp).toBe(80);
    expect(player.stats.get('critChance')).toBeCloseTo(0.12);
  });
});

// ── 족제비 ─────────────────────────────────────────────────────────────────
describe('족제비', () => {
  it('단골 솜씨: 회피 뒤 2초 안의 첫 발만 피해 +50% · 꿰뚫기 +2. 그다음 발은 그대로다', () => {
    const { world, player } = guest('jokjebi');
    const [plain] = pull(world, player);
    dash(world, 0, 1);
    idle(world, 0.3);
    const [keen] = pull(world, player);
    const [after] = pull(world, player);
    expect(keen!.damage).toBeCloseTo(plain!.damage * 1.5);
    expect(keen!.pierce).toBe(plain!.pierce + 2);
    expect(after!.damage).toBeCloseTo(plain!.damage);
    expect(after!.pierce).toBe(plain!.pierce);
    // 2초가 지나면 덤은 없다
    dash(world, 0, -1);
    idle(world, 2.2);
    const [late] = pull(world, player);
    expect(late!.damage).toBeCloseTo(plain!.damage);
  });

  it('단골 솜씨: 탄 없이 치는 북은 그 틱의 타격이, 던지는 먹물통은 떨어져 처음 닿는 타격이 +50%', () => {
    // 북: 코앞을 친다
    const drum = guest('jokjebi', 'buk');
    const a = post(drum.world, 60, 0);
    pull(drum.world, drum.player);
    const base = hits(drum.world, a)[0]!;
    dash(drum.world, 0, 1);
    idle(drum.world, 0.25);
    Object.assign(a, { x: drum.player.x + 60, y: drum.player.y });
    drum.world.grid.rebuild(drum.world.enemies);
    drum.world.fx.length = 0;
    pull(drum.world, drum.player);
    expect(hits(drum.world, a)[0]).toBeCloseTo(base * 1.5);
    // 먹물통: 던진 통이 떨어진 자리
    const ink = guest('jokjebi', 'meokmul');
    const b = post(ink.world, 200, 0);
    pull(ink.world, ink.player, 0, 200);
    idle(ink.world, 0.6);
    const splash = hits(ink.world, b)[0]!;
    expect(splash).toBeGreaterThan(0);
    // 첫 웅덩이에 다른 닭을 세워 둔다: 회피 뒤 쏘기 전에 웅덩이가 도는 피해는 첫 발을 가져가지 않는다
    const wet = post(ink.world, 200, 0);
    ink.world.fx.length = 0;
    dash(ink.world, 0, 1);
    idle(ink.world, 0.6);
    expect(ink.world.fx.some((f) => f.kind === 'hit' && f.id === wet.id)).toBe(true);
    Object.assign(wet, { x: -700, y: 480 });
    Object.assign(b, { x: ink.player.x + 200, y: ink.player.y });
    ink.world.grid.rebuild(ink.world.enemies);
    ink.world.fx.length = 0;
    pull(ink.world, ink.player, 0, 200);
    idle(ink.world, 0.6);
    expect(hits(ink.world, b)[0]).toBeCloseTo(splash * 1.5);
    // 그다음 통은 그대로다
    Object.assign(b, { x: ink.player.x + 200, y: ink.player.y + 150 });
    ink.world.grid.rebuild(ink.world.enemies);
    ink.world.fx.length = 0;
    pull(ink.world, ink.player, Math.atan2(150, 200), 250);
    idle(ink.world, 0.6);
    expect(hits(ink.world, b)[0]).toBeCloseTo(splash);
  });

  it('단골 솜씨: 회피 뒤 첫 돌은 줄 선 닭 셋을 꿰뚫는다. 그냥 쏜 돌은 첫 닭에서 멈춘다', () => {
    const { world, player } = guest('jokjebi');
    const row = (): Enemy[] => [90, 135, 180, 225].map((x) => post(world, player.x + x, player.y));
    const struck = (es: Enemy[]): number => es.filter((e) => hits(world, e).length > 0).length;
    const plain = row();
    pull(world, player);
    idle(world, 0.6);
    expect(struck(plain)).toBe(1);
    for (const e of plain) Object.assign(e, { x: -700, y: 480 });
    dash(world, 0, 1);
    idle(world, 0.3);
    const keen = row();
    world.fx.length = 0;
    pull(world, player);
    idle(world, 0.6);
    expect(struck(keen)).toBe(3);
  });

  it('단골 솜씨: 같은 닭을 거듭 치는 여우구슬은 처음 닿는 한 대만 +50%. 구슬이 사는 내내 붙지 않는다', () => {
    const { world, player } = guest('jokjebi', 'yeouguseul');
    const e = post(world, 200, 0);
    dash(world, 0, 1);
    idle(world, 0.3);
    Object.assign(e, { x: player.x + 200, y: player.y });
    world.grid.rebuild(world.enemies);
    world.fx.length = 0;
    runTicks(world, 90, { fire: true, aim: 0, aimDist: 200 });
    const got = hits(world, e);
    expect(got.length).toBeGreaterThanOrEqual(4);
    expect(got[0]).toBeCloseTo(got[2]! * 1.5);
    for (const n of got.slice(1)) expect(n).toBeCloseTo(got[2]!);
  });

  it('구린내: 둘레 150 의 닭을 밀치고 1.2초 기절시키고, 독 구름이 1.6초 남는다. 재사용 14초', () => {
    const { world, player } = guest('jokjebi');
    const near = post(world, 90, 0, 1000, 'a1t.soft');
    near.hp = near.maxHp = 500;
    const far = post(world, 260, 0);
    const x0 = near.x;
    runTicks(world, 1, { skill: true });
    expect(stunned(near)).toBe(true);
    expect(near.statuses.stun!.t).toBeCloseTo(1.2, 1);
    expect(stunned(far)).toBe(false);
    expect(hits(world, near)[0]).toBeCloseTo(6);
    expect(player.activeCd).toBeCloseTo(14, 1);
    const cloud = world.zones.filter((z) => !z.dead && z.team === 0 && z.visual === 'poison');
    expect(cloud).toHaveLength(1);
    expect(cloud[0]!.duration).toBeCloseTo(1.6);
    expect(cloud[0]!.shape).toEqual({ kind: 'circle', r: 150 });
    runTicks(world, 10);
    expect(near.x).toBeGreaterThan(x0 + 20);
    expect(countFx(world, 'ring')).toBeGreaterThanOrEqual(1);
  });
});

// ── 여우 · 그림자 분신 ──────────────────────────────────────────────────────
describe('여우', () => {
  it('회피: 깜빡 사라진 자리에 그림자 분신이 1.5초 서서 닭의 눈길을 끈다', () => {
    const { world, player } = guest('yeou');
    const x0 = player.x;
    const y0 = player.y;
    dash(world, 1, 0);
    const [clone] = allyOf(world, 'geurimja');
    expect(clone).toBeDefined();
    expect(clone!.x).toBeCloseTo(x0, 0);
    expect(clone!.y).toBeCloseTo(y0, 0);
    expect(clone!.def.taunt).toBe(true);
    expect(clone!.hp).toBe(Infinity);
    runTicks(world, 10);
    // 0.1초에 150 을 건너뛴다
    expect(player.x - x0).toBeGreaterThan(140);
    expect(allyOf(world, 'geurimja')).toHaveLength(1);
    idle(world, 1.5);
    expect(allyOf(world, 'geurimja')).toHaveLength(0);
    expect(Allies.get('geurimja').life).toBe(1.5);
  });

  it('그림자 분신: 닭은 회피한 여우를 두고 분신 쪽으로 걷는다. 분신이 사라지면 다시 여우를 쫓는다', () => {
    const { world, player } = guest('yeou');
    const x0 = player.x;
    const y0 = player.y;
    const walker = spawnTestEnemy(world, 'a1t.walker', x0, y0 + 220);
    walker.hp = walker.maxHp = 1e6;
    dash(world, 1, 0);
    idle(world, 1.2);
    // 여우는 오른쪽으로 150 건너갔는데, 닭은 분신이 선 자리(x0)로 곧장 내려왔다
    expect(player.x - x0).toBeGreaterThan(140);
    expect(Math.abs(walker.x - x0)).toBeLessThan(20);
    expect(walker.y - y0).toBeLessThan(110);
    // 분신이 사라진 뒤에는 여우 쪽으로 꺾는다
    idle(world, 1);
    expect(allyOf(world, 'geurimja')).toHaveLength(0);
    expect(walker.x - x0).toBeGreaterThan(40);
  });

  it('아홉 꼬리: 재주가 나가면 4초에 하나씩 꼬리가 서고(재주 피해 +5%씩), 아홉에서 「아홉.」. 맞으면 셋을 잃는다', () => {
    const { world, player } = guest('yeou');
    giveSkill(player, 'a1t.tick');
    // 0.5초마다 재주가 나가도 꼬리는 4초에 하나
    idle(world, 4.5);
    expect(counter(player, 'yeou', 'tails')).toBe(1);
    expect(player.stats.get('skillPower')).toBeCloseTo(1.05);
    expect(player.gauges['char:yeou#tails']).toEqual({ value: 1, max: 9, style: 'pips' });
    idle(world, 34);
    expect(counter(player, 'yeou', 'tails')).toBe(9);
    expect(player.stats.get('skillPower')).toBeCloseTo(1.45);
    expect(world.fx.filter((f) => f.kind === 'text' && f.str === '아홉.').length).toBe(1);
    // 아홉이면 더 늘지 않는다
    idle(world, 8);
    expect(counter(player, 'yeou', 'tails')).toBe(9);
    // 맞으면 셋을 잃는다
    player.iframes = 0;
    expect(hurtPlayer(world, player as SimPlayer, 5, -1, null, player.x, player.y, null, false)).toBe(true);
    expect(counter(player, 'yeou', 'tails')).toBe(6);
    expect(player.stats.get('skillPower')).toBeCloseTo(1.3);
    expect(player.gauges['char:yeou#tails']!.value).toBe(6);
    // 꼬리는 판 내내 남는다: 길목이 바뀌어도 그대로
    world.beginCombat({ ...world.spec! });
    expect(counter(player, 'yeou', 'tails')).toBe(6);
    expect(player.gauges['char:yeou#tails']!.value).toBe(6);
  });

  it('재주넘기: 0.6초 맞지 않고, 6초 동안 재주 재사용이 3배로 흐른다. 고유 재주의 재사용은 당겨지지 않는다', () => {
    const { world, player } = guest('yeou');
    const s = player.skills[0]!;
    s.cd = 30;
    runTicks(world, 1, { skill: true });
    expect(player.iframes).toBeGreaterThan(0.55);
    expect(player.activeCd).toBeCloseTo(20, 1);
    expect(world.fx.some((f) => f.kind === 'ring' && f.c === P.shade)).toBe(true);
    const cd0 = s.cd;
    const a0 = player.activeCd;
    idle(world, 1);
    expect(cd0 - s.cd).toBeCloseTo(3, 1);
    expect(a0 - player.activeCd).toBeCloseTo(1, 1);
    // 6초가 지나면 제 흐름으로
    idle(world, 5.2);
    const cd1 = s.cd;
    idle(world, 1);
    expect(cd1 - s.cd).toBeCloseTo(1, 1);
  });
});

// ── 부엉이 ─────────────────────────────────────────────────────────────────
describe('부엉이', () => {
  /** 활을 0.8초 모아 한 발. 그 화살이 맞힌 피해 */
  function shoot(world: World, player: Player, e: Enemy): number {
    world.fx.length = 0;
    const aim = Math.atan2(e.y - player.y, e.x - player.x);
    chargeShot(world, player, 0.8, aim);
    runTicks(world, 40, { fire: false, aim });
    return hits(world, e)[0] ?? 0;
  }

  it('숨죽이기: 1.5초 쏘지 않으면 숨이 차고(빛과 소리), 다음 한 발이 +70%. 대장닭에 맞으면 +170%', () => {
    const { world, player } = guest('bueongi');
    const e = post(world, 260, 0);
    // 쏘고 곧바로 또 쏜다: 숨이 차지 않았다
    shoot(world, player, e);
    const plain = shoot(world, player, e);
    expect(plain).toBeGreaterThan(0);
    // 1.6초 참는다
    world.fx.length = 0;
    idle(world, 1.6);
    expect(world.fx.some((f) => f.kind === 'spark' && f.c === P.moon)).toBe(true);
    expect(world.fx.some((f) => f.kind === 'sfx' && f.str === 'bak')).toBe(true);
    expect(shoot(world, player, e)).toBeCloseTo(plain * 1.7);
    // 대장닭: 같은 활, 숨찬 한 발이면 2.7배
    const [lead] = flockAt(world, 0, 260, 3);
    expect(lead!.leader).toBe(true);
    const leadPlain = shoot(world, player, lead!);
    idle(world, 1.6);
    expect(shoot(world, player, lead!)).toBeCloseTo(leadPlain * 2.7);
  });

  it('숨죽이기 · 연날리기: 연줄이 닭을 베는 동안에도 숨은 찬다. 연은 연장을 쏘지 않는다', () => {
    const { world, player } = guest('bueongi');
    // 왼쪽으로 달려 연을 오른쪽 뒤에 끌어다 놓는다
    runTicks(world, 60, { mx: -1, aim: Math.PI });
    idle(world, 0.3, Math.PI);
    const [kite] = allyOf(world, 'yeon');
    expect(kite).toBeDefined();
    const cut = post(world, (player.x + kite!.x) / 2, (player.y + kite!.y) / 2);
    const b = post(world, player.x - 260, player.y);
    shoot(world, player, b);
    const plain = shoot(world, player, b);
    world.fx.length = 0;
    idle(world, 1.6, Math.PI);
    expect(hits(world, cut).length).toBeGreaterThan(0);
    expect(world.fx.some((f) => f.kind === 'spark' && f.c === P.moon)).toBe(true);
    expect(shoot(world, player, b)).toBeCloseTo(plain * 1.7);
  });

  it('숨죽이기: 대장닭을 잡으면 재주와 고유 재주의 재사용이 4초씩 준다', () => {
    const { world, player } = guest('bueongi');
    const [lead] = flockAt(world, 200, 0, 3, 1);
    player.activeCd = 10;
    player.skills[0]!.cd = 10;
    playerCtx(player).hit(lead!, { damage: 9999 });
    expect(lead!.dead).toBe(true);
    expect(player.activeCd).toBeCloseTo(6);
    expect(player.skills[0]!.cd).toBeCloseTo(6);
  });

  it('밤 사냥: 겨눈 쪽의 대장닭 하나를 멀리서 꿰뚫는다(피해 120). 대장닭이 없으면 가장 큰 닭', () => {
    const { world, player } = guest('bueongi');
    // 겨눈 쪽(오른쪽) 멀리 대장닭, 왼쪽 가까이 다른 무리의 대장닭, 그 사이를 가리는 덩치
    const [right] = flockAt(world, 800, 0, 2);
    const [left] = flockAt(world, -300, 0, 2);
    const wall = post(world, 200, 0, 1000, 'a1t.big');
    runTicks(world, 1, { skill: true, aim: 0 });
    expect(hits(world, right!)).toEqual([expect.closeTo(120, 3)]);
    expect(hits(world, left!)).toEqual([]);
    expect(hits(world, wall)).toEqual([]);
    expect(world.fx.some((f) => f.kind === 'beam' && f.s !== undefined && f.s > 700)).toBe(true);
    expect(player.activeCd).toBeCloseTo(13, 1);
    // 각 안에 없으면 가장 가까운 대장닭
    player.activeCd = 0;
    world.fx.length = 0;
    runTicks(world, 1, { skill: true, aim: Math.PI / 2 });
    expect(hits(world, left!)).toHaveLength(1);
    expect(hits(world, right!)).toEqual([]);
    // 대장닭이 없는 판: 700 안의 가장 큰 닭
    const solo = guest('bueongi');
    const small = post(solo.world, 100, 0, 1);
    const big = post(solo.world, 300, 200, 1, 'a1t.big');
    runTicks(solo.world, 1, { skill: true, aim: 0 });
    expect(hits(solo.world, big)).toHaveLength(1);
    expect(hits(solo.world, small)).toEqual([]);
    // 닭이 하나도 없으면 깃털만 날리고 재사용은 돈다
    const empty = makeTestWorld({ charId: 'bueongi' });
    runTicks(empty.world, 1, { skill: true });
    expect(countFx(empty.world, 'feathers')).toBe(1);
    expect(empty.player.activeCd).toBeGreaterThan(12);
  });

  it('회피: 0.42초 동안 230 을 미끄러지며 내내 맞지 않고, 그동안 활을 모은다', () => {
    const { world, player } = guest('bueongi');
    ready(world, player);
    const x0 = player.x;
    runTicks(world, 1, { dash: true, mx: 1, my: 0, fire: true });
    let minIframes = Infinity;
    runTicks(world, 24, { fire: true }, () => {
      if (player.dashT > 0) minIframes = Math.min(minIframes, player.iframes);
      return player.dashT <= 0;
    });
    expect(minIframes).toBeGreaterThan(0);
    expect(player.x - x0).toBeCloseTo(230, -1);
    expect(player.weapon.charge).toBeGreaterThan(0.4);
  });
});

// ── 삵 ────────────────────────────────────────────────────────────────────
describe('삵', () => {
  it('피 맛: 거리 120 안의 닭에게 피해 +25%, 그 피해의 4%를 1초에 3까지 돌려받는다', () => {
    const { world, player } = guest('sak');
    const near = post(world, 80, 0);
    const far = post(world, 300, 0);
    const ctx = playerCtx(player);
    ctx.hit(far, { damage: 20 });
    ctx.hit(near, { damage: 20 });
    expect(hits(world, far)).toEqual([20]);
    expect(hits(world, near)).toEqual([25]);
    // 회복: 25 의 4% = 1. 1초 안에 3 을 넘지 않는다
    player.hp = 40;
    for (let i = 0; i < 6; i++) ctx.hit(near, { damage: 20 });
    expect(player.hp).toBeCloseTo(40 + 3 - 1, 5);
    idle(world, 1.05);
    const hp = player.hp;
    ctx.hit(near, { damage: 40 });
    expect(player.hp).toBeCloseTo(hp + 2, 5);
    // 먼 닭은 피를 주지 않는다
    ctx.hit(far, { damage: 40 });
    expect(player.hp).toBeCloseTo(hp + 2, 5);
  });

  it('덮치기: 회피 끝에 앞을 할퀸다. 그걸로 잡으면 회피가 곧 찬다(2.5초에 한 번)', () => {
    const { world, player } = guest('sak');
    // 회피 끝자리(150) 앞에 한 대에 쓰러지는 닭
    const prey = post(world, 190, 0, 1, 'a1t.soft');
    const rock = post(world, 180, 60);
    dash(world, 1, 0);
    expect(player.dashCharges).toBe(0);
    runTicks(world, 12, {}, () => prey.dead);
    expect(prey.dead).toBe(true);
    expect(player.dashCharges).toBe(1);
    // 할퀸 닭은 가까운 것이라 피 맛의 +25%: 14 × 1.25
    expect(hits(world, rock)[0]).toBeCloseTo(14 * 1.25);
    // 곧바로 또 덮쳐 잡아도 2.5초 안이라 회피는 차지 않는다
    const prey2 = post(world, player.x + 190, player.y, 1, 'a1t.soft');
    dash(world, 1, 0);
    runTicks(world, 12, {}, () => prey2.dead);
    expect(prey2.dead).toBe(true);
    expect(player.dashCharges).toBe(0);
  });

  it('덮치기: 할퀴는 쪽은 회피한 쪽이다(왼쪽으로 뛰면 왼쪽 닭을, 지나온 등 뒤의 닭은 두고)', () => {
    const { world, player } = guest('sak');
    const x0 = player.x;
    const y0 = player.y;
    const ahead = post(world, x0 - 190, y0, 1, 'a1t.soft');
    const behind = post(world, x0 - 100, y0 + 30, 1, 'a1t.soft');
    dash(world, -1, 0);
    runTicks(world, 12, {}, () => ahead.dead);
    expect(ahead.dead).toBe(true);
    expect(behind.dead).toBe(false);
    expect(world.fx.some((f) => f.kind === 'slash' && f.a !== undefined && Math.cos(f.a) < -0.9)).toBe(true);
  });

  it('피 맛: 딱총을 코앞에서 쏘면 맞힌 피해의 4% 를 돌려받고, 5단계로 퍼부으면 1초에 3에서 막힌다', () => {
    const { world, player } = guest('sak');
    const e = post(world, player.x + 60, player.y);
    player.hp = 20;
    runTicks(world, Math.round(3 / DT), { fire: true, aim: 0, aimDist: 60 });
    const dealt = hits(world, e).reduce((a, b) => a + b, 0);
    expect(dealt).toBeGreaterThan(60);
    expect(player.hp - 20).toBeCloseTo(dealt * 0.04, 5);
    // 5단계: 한 번 당기면 두 번 터지고 알이 여덟이다. 돌려받는 체력은 한도에 닿는다
    for (let i = 1; i < 5; i++) upgradeWeapon(player);
    player.hp = 20;
    world.fx.length = 0;
    runTicks(world, Math.round(3 / DT), { fire: true, aim: 0, aimDist: 60 });
    const dealt5 = hits(world, e).reduce((a, b) => a + b, 0);
    const fed = player.hp - 20;
    expect(fed).toBeLessThan(dealt5 * 0.04 - 1.5);
    // 창은 맞힐 때 1초씩 열린다: 3초 동안 창 둘이 꽉 찬다(당기는 틈 때문에 셋째 창은 3초 뒤에 열린다)
    expect(fed).toBeGreaterThan(6 - 1e-6);
    expect(fed).toBeLessThanOrEqual(9 + 1e-9);
  });

  it('피바람: 둘레 110 을 0.16초마다 여섯 번 할퀸다(피해 9, 가까우니 +25%). 쓰러질 때마다 체력 +2, 12까지', () => {
    const { world, player } = guest('sak');
    const tough = [post(world, 60, 0), post(world, -60, 30)];
    const out = post(world, 200, 0);
    const soft = Array.from({ length: 8 }, (_, i) => post(world, Math.cos(i) * 70, Math.sin(i) * 70, 1, 'a1t.soft'));
    player.hp = 30;
    runTicks(world, 1, { skill: true });
    expect(player.activeCd).toBeCloseTo(16, 1);
    // 첫 할퀴기에 여덟이 다 쓰러진다. 피바람이 돌려주는 체력은 12까지(떨어진 것을 줍기 전에 본다)
    runTicks(world, 2, { fire: false });
    expect(soft.every((e) => e.dead)).toBe(true);
    expect(player.hp).toBeCloseTo(42, 5);
    idle(world, 1);
    for (const e of tough) {
      expect(hits(world, e)).toHaveLength(6);
      for (const n of hits(world, e)) expect(n).toBeCloseTo(9 * 1.25);
    }
    expect(hits(world, out)).toEqual([]);
    expect(world.fx.filter((f) => f.kind === 'slash' && f.c === P.celadon)).toHaveLength(6);
  });
});

describe('삵: 피바람 동안 잡은 닭', () => {
  it('피바람이 할퀴는 동안 연장으로 잡은 닭도 체력 +2 를 준다. 피바람이 끝나면 주지 않는다', () => {
    const { world, player } = guest('sak');
    const far = (): Enemy => post(world, player.x + 300, player.y, 1, 'a1t.soft');
    player.hp = 30;
    runTicks(world, 1, { skill: true });
    playerCtx(player).hit(far(), { damage: 50 });
    expect(player.hp).toBeCloseTo(32, 5);
    idle(world, 1.5);
    playerCtx(player).hit(far(), { damage: 50 });
    expect(player.hp).toBeCloseTo(32, 5);
  });
});

// ── 진짜 싸움 ─────────────────────────────────────────────────────────────
/**
 * 연출가가 내보내는 닭 떼와 30초. 조작은 봇(tools/bot)이 하고, 고유 재주는 찰 때마다 누른다.
 * 모아 쏘는 활은 0.9초 모았다 놓기를 되풀이하고, 삵은 코앞까지 다가가 쏜다.
 */
function brawl(charId: string): { world: World; player: Player; log: TestLog; actives: number } {
  const { world, player, log } = makeTestWorld({ charId, idle: false, seed: 11 });
  const charge = Weapons.get(player.weapon.defId).mode === 'charge';
  const close = charId === 'sak';
  const frames: Array<InputFrame | null> = [];
  let actives = 0;
  let last = player.activeCd;
  runTicks(
    world,
    Math.round(30 / DT),
    (i) => {
      const f = botInputs(world, frames, 1);
      const me = f[player.slot];
      if (me) {
        me.skill = true;
        if (charge) me.fire = me.fire && i % 66 < 54;
        if (close && !me.dash) {
          const t = world.nearestEnemy(player.x, player.y);
          if (t !== null) {
            const dx = t.x - player.x;
            const dy = t.y - player.y;
            const d = Math.hypot(dx, dy);
            me.aim = Math.atan2(dy, dx);
            me.aimDist = d;
            me.mx = d - t.radius > 90 ? dx / d : 0;
            me.my = d - t.radius > 90 ? dy / d : 0;
          }
        }
      }
      return f;
    },
    () => {
      if (player.activeCd > last + 1) actives++;
      last = player.activeCd;
      return log.wiped || world.combat.cleared;
    },
  );
  return { world, player, log, actives };
}

describe('A1 밤손님 ㄱ: 진짜 싸움', () => {
  it.each(['jokjebi', 'yeou', 'bueongi', 'sak'])('%s: 처음 쥔 것만으로 몰려오는 닭 떼를 잡고, 고유 재주를 쓴다', (charId) => {
    const { log, actives, player } = brawl(charId);
    expect(log.wiped).toBe(false);
    expect(log.kills.length).toBeGreaterThanOrEqual(10);
    expect(log.kills.some((k) => k.source.kind === 'weapon')).toBe(true);
    expect(actives).toBeGreaterThanOrEqual(1);
    expect(player.alive).toBe(true);
  });

  it('여우는 진짜 싸움에서 꼬리를 세우고, 삵은 피를 빨고, 부엉이는 대장닭을 노린다', () => {
    const fox = brawl('yeou');
    expect(counter(fox.player, 'yeou', 'tails')).toBeGreaterThanOrEqual(1);
    const cat = brawl('sak');
    expect(cat.world.fx.some((f) => f.kind === 'slash' && f.c === P.celadon)).toBe(true);
    const owl = brawl('bueongi');
    expect(owl.world.fx.some((f) => f.kind === 'beam' && f.c === P.white)).toBe(true);
  });
});

describe('A1 밤손님 ㄱ: 시작 재주와 함께', () => {
  it('여우 · 숨바꼭질 · 재주넘기: 넘는 동안 숨바꼭질이 세 배로 돌아 일찍 나가고, 나가면 꼬리가 선다', () => {
    const run = (flip: boolean): { tails: number; hiders: number } => {
      const { world, player } = guest('yeou');
      const s = player.skills[0]!;
      expect(s.defId).toBe('sumbakkokjil');
      s.cd = 12;
      if (flip) runTicks(world, 1, { skill: true });
      idle(world, 4.5);
      return { tails: counter(player, 'yeou', 'tails'), hiders: allyOf(world, 'sumeunbunsin').length };
    };
    expect(run(false)).toEqual({ tails: 0, hiders: 0 });
    const flipped = run(true);
    expect(flipped.tails).toBe(1);
    expect(flipped.hiders).toBe(1);
  });
});

/** 넷이 한 판: 자리마다 다른 밤손님을 세운다 */
function party(ids: readonly string[], seed: number): { world: World; kills: number[]; wiped: () => boolean } {
  const kills = ids.map(() => 0);
  let wiped = false;
  const world = new World({
    seed,
    isHost: true,
    hooks: {
      kill: (_ev, slot) => {
        kills[slot] = (kills[slot] ?? 0) + 1;
      },
      wiped: () => {
        wiped = true;
      },
    },
  });
  ids.forEach((charId, slot) => world.addPlayer({ slot, name: `손님${slot + 1}`, charId, local: true, metaMods: [], perks: [] }));
  world.beginCombat(testSpec({ seed }));
  return { world, kills, wiped: () => wiped };
}

/** 밤손님마다 닭에 들어간 피해 (넷이 함께 싸우는 시험이 센다) */
const dealt = [0, 0, 0, 0];
defineCard({
  id: 'a1.dealt',
  name: { ko: '피해 세는 패' },
  desc: { ko: '들어간 피해를 센다.' },
  suit: 'luck',
  rank: 'pi',
  icon: { motif: 'test' },
  hooks: {
    onHit(ctx, ev) {
      dealt[ctx.player.slot] = (dealt[ctx.player.slot] ?? 0) + ev.damage;
    },
  },
});

describe('A1 밤손님 ㄱ: 넷이 함께', () => {
  // 씨앗 몇 개로 돌린다: 누가 몇 마리를 잡는지는 씨앗마다 다르니, 씨앗을 타지 않는 것만 본다
  it.each([2, 5, 10])('족제비 · 여우 · 부엉이 · 삵이 한 판에서 함께 싸우면 저마다 제 버릇과 고유 재주를 낸다 (씨앗 %i)', (seed) => {
    const ids = ['jokjebi', 'yeou', 'bueongi', 'sak'] as const;
    const { world, kills, wiped } = party(ids, seed);
    dealt.fill(0);
    for (const p of world.players) giveCard(p, 'a1.dealt');
    const frames: Array<InputFrame | null> = [];
    const actives = ids.map(() => 0);
    const last = world.players.map((p) => p.activeCd);
    let clones = 0;
    let poisonCloud = false;
    runTicks(
      world,
      Math.round(40 / DT),
      (i) => {
        const f = botInputs(world, frames, 1);
        for (const p of world.players) {
          const me = f[p.slot];
          if (!me) continue;
          const t = world.nearestEnemy(p.x, p.y);
          const d = t === null ? Infinity : Math.hypot(t.x - p.x, t.y - p.y);
          me.skill = d < (p.charId === 'bueongi' ? 900 : 260);
          // 여우는 한 번 회피한다(분신이 남는다). 삵은 딱총이 닿는 데까지 붙는다(길잡이 봇은 멀찍이 돈다)
          if (p.charId === 'yeou' && i === 90) me.dash = true;
          if (p.charId === 'sak' && t !== null && d > 140) {
            me.mx = (t.x - p.x) / d;
            me.my = (t.y - p.y) / d;
          }
        }
        return f;
      },
      () => {
        world.players.forEach((p, k) => {
          if (p.activeCd > last[k]! + 1) actives[k]!++;
          last[k] = p.activeCd;
        });
        clones = Math.max(clones, allyOf(world, 'geurimja').length);
        poisonCloud ||= world.zones.some((z) => !z.dead && z.team === 0 && z.visual === 'poison');
        return wiped() || world.combat.cleared;
      },
    );
    // 넷이 함께 길목을 지켰다: 아무도 쓰러지지 않았다
    expect(wiped()).toBe(false);
    expect(world.combat.cleared).toBe(true);
    expect(world.players.every((p) => p.alive)).toBe(true);
    // 넷 다 닭을 치고 고유 재주를 썼다. 잡은 수는 멀리서 쏘는 족제비와 부엉이만 본다(씨앗을 타지 않는다)
    for (const k of ids.keys()) {
      expect(dealt[k], ids[k]).toBeGreaterThan(0);
      expect(actives[k], ids[k]).toBeGreaterThanOrEqual(1);
    }
    expect(kills[0]).toBeGreaterThan(0);
    expect(kills[2]).toBeGreaterThan(0);
    // 족제비의 독 구름, 여우의 분신과 꼬리, 부엉이의 밤 사냥, 삵의 피바람
    expect(poisonCloud).toBe(true);
    expect(clones).toBeGreaterThan(0);
    expect(counter(world.players[1]!, 'yeou', 'tails')).toBeGreaterThanOrEqual(1);
    expect(world.fx.some((f) => f.kind === 'beam' && f.c === P.white)).toBe(true);
    expect(world.fx.some((f) => f.kind === 'slash' && f.c === P.celadon)).toBe(true);
  });
});

describe('A1 밤손님 ㄱ: 다른 연장을 들어도 버릇이 돈다', () => {
  it('부엉이가 숙련 9 의 새총을 들면 숨찬 한 발이 조약돌 한 알에 실린다', () => {
    const { world, player } = guest('bueongi');
    swapWeapon(player, 'saechong');
    const e = post(world, 200, 0);
    pull(world, player);
    idle(world, 0.4);
    const plain = hits(world, e)[0]!;
    idle(world, 1.6);
    world.fx.length = 0;
    pull(world, player);
    idle(world, 0.4);
    expect(hits(world, e)[0]).toBeCloseTo(plain * 1.7);
  });
});

