/**
 * S2 벼락 · 독 재주 6 (docs/plan/skills.md §6 · §7 · §12 · §13). 재주마다 작은 싸움을 세워 설계서가 적은 동작이 실제로 나는지 본다.
 * 수가 단순한 시험용 밤손님 · 연장 · 닭을 여기서 따로 세운다(id 는 's2t.'). 연장은 아무것도 쏘지 않고, 치명타 확률은 0 이다.
 * 재주는 재사용을 0 으로 두고 한 틱 돌려 그 자리에서 내보낸다(cast).
 * 끝의 「실제 싸움」은 진짜 밤손님 · 연장 · 닭 무리와 봇으로, 다른 재주 · 패와 섞어 싸운다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import type { ChickenLook } from '@/render/look';
import { P } from '@/render/palette';
import type { InputFrame } from '@/input/types';
import { Allies, defineCard, defineCharacter, defineEnemy, defineWeapon, Projectiles, Skills } from '@/sim/registry';
import { giveCard, removeSkill } from '@/sim/build';
import { worldHash } from '@/sim/hash';
import type { SimPlayer } from '@/sim/internal';
import { enemyCtx, giveSkill, holdStill, makeTestWorld, playerCtx, runTicks, spawnTestEnemy, spawnTestFlock, upgradeSkill } from '@/sim/testkit';
import type { Ally, Enemy, Player, SkillInstance } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';
import { botInputs } from '../../tools/bot/bot';

// ── 시험용 밤손님 · 연장 · 닭 ─────────────────────────────────────────────
const T = (ko: string): { ko: string } => ({ ko });
const LOOK: ChickenLook = { body: 'hen', size: 28, palette: { body: '#c8b79a' } };
const ICON = { motif: 'question' };

defineWeapon({
  id: 's2t.none',
  name: T('빈손'),
  desc: T('쏘지 않는다.'),
  element: 'phys',
  icon: ICON,
  held: 'saechong',
  rate: 1,
  levels: [{ desc: T('둘') }, { desc: T('셋') }, { desc: T('넷') }, { desc: T('다섯') }],
  fire() {},
});

defineCharacter({
  id: 's2t.char',
  name: T('시험 손님'),
  epithet: T('시험용'),
  blurb: [T('시험한다.')],
  rig: 'jokjebi',
  base: { maxHp: 100000, moveSpeed: 200, critChance: 0 },
  weapon: 's2t.none',
  passive: { name: T('없음'), desc: T('없다.') },
  active: { name: T('없음'), desc: T('없다.'), cooldown: 99, icon: ICON, cast() {} },
  dash: { dist: 120, time: 0.2, iframes: 0.3, cooldown: 1, charges: 2 },
});

const BASE = { blurb: T('시험용 닭이다.'), look: LOOK, radius: 12, xp: 1, speed: 0, touch: 0, move: { kind: 'static' as const } };
defineEnemy({ ...BASE, id: 's2t.grunt', name: T('졸개'), tier: 'grunt', hp: 100 });
defineEnemy({ ...BASE, id: 's2t.heavy', name: T('큰 닭'), tier: 'heavy', hp: 300, radius: 16 });
defineEnemy({ ...BASE, id: 's2t.elite', name: T('정예'), tier: 'elite', hp: 600, radius: 18 });
defineEnemy({
  ...BASE,
  id: 's2t.crier',
  name: T('우는 닭'),
  tier: 'grunt',
  hp: 100,
  attacks: [{ kind: 'crow', cooldown: 30, windup: 0.4, charge: 8, radius: 200, damage: 20 }],
});

// ── 도우미 ──────────────────────────────────────────────────────────────────
const ticks = (s: number): number => Math.round(s / DT);
const sim = (p: Player): SimPlayer => p as SimPlayer;

function skillWorld(): { world: World; player: Player } {
  const { world, player } = makeTestWorld({ charId: 's2t.char' });
  // 길목 첫 지연이 지나게 조금 돌린다
  runTicks(world, 30);
  return { world, player };
}

/** 과녁: 걷지도 치지도 않는다. hpMul 로 체력을 늘린다 */
function foe(world: World, id: string, x: number, y: number, hpMul = 1): Enemy {
  const e = spawnTestEnemy(world, id, x, y, { hpMul });
  holdStill(e);
  return e;
}

/** 재주를 주고 단계를 올린다 */
function learn(player: Player, id: string, level = 1, awakened = false): SkillInstance {
  giveSkill(player, id);
  for (let i = 1; i < level; i++) upgradeSkill(player, id);
  const s = player.skills.find((k) => k.defId === id)!;
  s.awakened = awakened;
  return s;
}

/** 재사용을 비우고 한 틱 돌려 지금 내보낸다. 겨눌 닭 수는 닭 차례에 세므로 방금 세운 닭도 치게 미리 센다 */
function cast(world: World, s: SkillInstance): void {
  world.targets = world.enemies.filter((e) => !e.dead).length;
  s.cd = 0;
  runTicks(world, 1);
}

const memOf = <M>(player: Player, id: string): M => {
  const b = sim(player).build;
  return b.skillCtx[b.skillDefs.findIndex((d) => d.id === id)]!.mem as M;
};
const live = (world: World, proj: string) => world.projectiles.filter((p) => !p.dead && p.defId === proj);
const allies = (world: World, id: string): Ally[] => world.allies.filter((a) => !a.dead && a.defId === id);
const stunT = (e: Enemy): number => Math.max(0, e.statuses.stun?.t ?? 0);
const has = (e: Enemy, id: 'stun' | 'curse' | 'shock' | 'poison' | 'slow'): boolean => (e.statuses[id]?.t ?? 0) > 0;
const stacks = (e: Enemy): number => ((e.statuses.poison?.t ?? 0) > 0 ? e.statuses.poison!.stacks : 0);
const lost = (e: Enemy): number => e.maxHp - e.hp;
/** 탄이 다 떨어질 때까지 돌린다 */
const land = (world: World, proj: string): number => runTicks(world, ticks(1.5), {}, () => live(world, proj).length === 0);
const said = (world: World, str: string): number => world.fx.filter((f) => f.kind === 'text' && f.str === str).length;
const violet = (world: World, kind: string): number => world.fx.filter((f) => f.kind === kind && f.c === P.violet).length;
const kill = (player: Player, e: Enemy): void => playerCtx(player).hit(e, { damage: 1e7, raw: true });

describe('S2 정의', () => {
  it('재주 여섯이 설계서의 기운 · 재사용 · 열쇠 · 잠금으로 등록되어 있다', () => {
    const PLAN: Array<[string, string, number, string, string | undefined]> = [
      ['ttakjichigi', 'shock', 5, 'byeokjomok', undefined],
      ['neolttwigi', 'shock', 7, 'nalbyeorak', 'ach.mokcheong'],
      ['gulleongsoe', 'shock', 0, 'monandol', 'ach.jeongmatneun'],
      ['gonggi', 'poison', 5, 'sseogeundalgyal', undefined],
      ['tuho', 'poison', 1.6, 'ssiganjang', 'ach.jeongye'],
      ['malttukbakgi', 'poison', 4, 'boyak', 'ach.nuntteugi'],
    ];
    for (const [id, suit, cd, key, unlock] of PLAN) {
      const d = Skills.get(id);
      expect(d.suit, id).toBe(suit);
      expect(d.element, id).toBe(suit);
      expect(d.cooldown, id).toBe(cd);
      expect(d.awaken?.requires, id).toBe(key);
      expect(d.unlock, id).toBe(unlock);
      expect(d.icon.tint, id).toBe(suit === 'shock' ? P.violet : P.venom);
    }
    expect(Allies.get('gulleongsoe').rig).toBe('gulleongsoe');
    expect(Allies.get('deungdukkeobi').rig).toBe('dukkeobi_saekki');
    for (const id of ['p.ttakji', 'p.gonggi', 'p.tuhosal']) {
      const d = Projectiles.get(id);
      expect(d.motion?.kind, id).toBe('lob');
      expect(d.ghost, id).toBe(true);
    }
    expect(Projectiles.get('p.ttakji').look.shape).toBe('ttakji');
  });
});

// ── 딱지치기 ────────────────────────────────────────────────────────────────
describe('딱지치기', () => {
  it('1단계: 닭이 가장 많은 곳을 내리친다. 졸개 1.1초 · 큰 닭 0.6초 뒤집히고, 체력 많은 정예는 버틴다. 뒤집힌 닭은 25% 더 아프다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'ttakjichigi');
    // 300 안에 닭이 없으면 0.5초 뒤에 다시 본다
    const away = foe(world, 's2t.grunt', 0, 400, 10);
    cast(world, s);
    expect(s.cd).toBeCloseTo(0.5, 6);
    expect(live(world, 'p.ttakji').length).toBe(0);
    kill(player, away);
    const lone = foe(world, 's2t.grunt', -160, 0, 10);
    const g1 = foe(world, 's2t.grunt', 200, 0, 10);
    const g2 = foe(world, 's2t.grunt', 230, 20, 10);
    const hv = foe(world, 's2t.heavy', 215, -25, 10);
    const el = foe(world, 's2t.elite', 190, 30, 10);
    cast(world, s);
    expect(live(world, 'p.ttakji').length).toBe(1);
    // 날아가는 동안은 아무도 맞지 않는다
    expect(lost(g1)).toBe(0);
    land(world, 'p.ttakji');
    for (const e of [g1, g2, hv, el]) expect(lost(e)).toBeCloseTo(6, 6);
    expect(stunT(g1)).toBeCloseTo(1.1, 1);
    expect(stunT(g2)).toBeCloseTo(1.1, 1);
    expect(stunT(hv)).toBeCloseTo(0.6, 1);
    expect(stunT(el)).toBe(0);
    expect(has(el, 'curse')).toBe(false);
    expect(g1.statuses.curse?.power).toBeCloseTo(0.25, 6);
    expect(lost(lone)).toBe(0);
    // 뒤집힌 닭은 무엇에 맞든 25% 더 아프다
    const hp = g1.hp;
    playerCtx(player).hit(g1, { damage: 10 });
    expect(hp - g1.hp).toBeCloseTo(12.5, 6);
    // 체력이 절반 아래인 정예는 0.6초 뒤집힌다
    playerCtx(player).hit(el, { damage: el.hp - el.maxHp * 0.4, raw: true });
    cast(world, s);
    land(world, 'p.ttakji');
    expect(stunT(el)).toBeCloseTo(0.6, 1);
  });

  it('2단계: 뒤집힌 채 쓰러진 닭만 딱지로 딴다. 열 장째마다 엽전, 딴 딱지만큼 피해가 는다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'ttakjichigi', 2);
    const won = (): number => sim(player).counters['skill:ttakjichigi']?.won ?? 0;
    // 뒤집히지 않은 닭은 세지 않는다
    const plain = foe(world, 's2t.grunt', -300, 0);
    kill(player, plain);
    expect(won()).toBe(0);
    const coins = player.coins;
    for (let i = 0; i < 10; i++) {
      const e = foe(world, 's2t.grunt', 150, 0, 10);
      cast(world, s);
      land(world, 'p.ttakji');
      expect(stunT(e)).toBeGreaterThan(0.5);
      kill(player, e);
      runTicks(world, 1);
    }
    expect(won()).toBe(10);
    expect(player.coins).toBe(coins + 1);
    // 딴 딱지 10장: 내리치는 피해 6 + 0.2 × 10
    const e = foe(world, 's2t.grunt', 150, 0, 10);
    cast(world, s);
    land(world, 'p.ttakji');
    expect(lost(e)).toBeCloseTo(8, 6);
    // 다 일어선 닭은 쓰러져도 세지 않는다
    runTicks(world, ticks(1.3));
    expect(stunT(e)).toBe(0);
    kill(player, e);
    expect(won()).toBe(10);
  });

  it('3단계: 둘레 78 에 졸개 1.5초 · 큰 닭 0.9초', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'ttakjichigi', 3);
    const g = foe(world, 's2t.grunt', 150, 0, 10);
    const hv = foe(world, 's2t.heavy', 150, 85, 10);
    cast(world, s);
    land(world, 'p.ttakji');
    // 큰 닭은 60 둘레 밖(85)이지만 78 둘레에는 든다
    expect(stunT(g)).toBeCloseTo(1.5, 1);
    expect(stunT(hv)).toBeCloseTo(0.9, 1);
  });

  it('4단계: 0.25초 뒤 첫 자리에서 90 넘게 떨어진 무리에 한 장 더', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'ttakjichigi', 4);
    const a = [foe(world, 's2t.grunt', 200, 0, 10), foe(world, 's2t.grunt', 220, 20, 10), foe(world, 's2t.grunt', 210, -20, 10)];
    const b = [foe(world, 's2t.grunt', -150, 100, 10), foe(world, 's2t.grunt', -170, 110, 10)];
    cast(world, s);
    expect(live(world, 'p.ttakji').length).toBe(1);
    runTicks(world, ticks(0.2));
    expect(live(world, 'p.ttakji').length).toBe(1);
    runTicks(world, ticks(0.1));
    const two = live(world, 'p.ttakji');
    expect(two.length).toBe(2);
    // 둘째 장은 다른 무리로 간다
    expect(Math.hypot(two[0]!.tx - two[1]!.tx, two[0]!.ty - two[1]!.ty)).toBeGreaterThan(90);
    land(world, 'p.ttakji');
    for (const e of [...a, ...b]) expect(stunT(e), String(e.x)).toBeGreaterThan(0.5);
    // 떨어진 무리가 없으면 같은 닭에게 친다
    const { world: w2, player: p2 } = skillWorld();
    const s2 = learn(p2, 'ttakjichigi', 4);
    const only = foe(w2, 's2t.grunt', 150, 0, 10);
    cast(w2, s2);
    land(w2, 'p.ttakji');
    runTicks(w2, ticks(0.6));
    expect(lost(only)).toBeCloseTo(6 + 6 * 1.25, 6);
  });

  it('5단계: 넷째 딱지는 왕딱지다. 둘레 × 1.5 · 피해 × 2.5, 큰 닭 1.5초, 정예도 0.9초', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'ttakjichigi', 5);
    const hv = foe(world, 's2t.heavy', 150, 0, 10);
    const el = foe(world, 's2t.elite', 150, 100, 10);
    // 셋째 장까지 친 것으로 둔다
    memOf<{ n?: number }>(player, 'ttakjichigi').n = 3;
    cast(world, s);
    const [king] = live(world, 'p.ttakji');
    expect(king!.args[0]).toBe(1);
    expect(king!.radius).toBeCloseTo(15, 6);
    runTicks(world, ticks(0.36));
    expect(lost(hv)).toBeCloseTo(15, 6);
    expect(stunT(hv)).toBeCloseTo(1.5, 1);
    // 정예는 체력과 상관없이 0.9초. 둘레 60 × 1.5 = 90 (+ 몸 18) 에 든다
    expect(stunT(el)).toBeCloseTo(0.9, 1);
    // 둘째 장(0.25초 뒤)은 보통 딱지
    runTicks(world, ticks(0.3));
    expect(memOf<{ n?: number }>(player, 'ttakjichigi').n).toBe(5);
  });

  it('비기 「넘겨먹기」: 뒤집힌 닭이 쓰러지면 그 자리 둘레 56 이 뒤집히고, 줄줄이 넘어간다', () => {
    const run = (awakened: boolean): { b: Enemy; c: Enemy; world: World; player: Player } => {
      const { world, player } = skillWorld();
      learn(player, 'ttakjichigi', 5, awakened);
      const a = foe(world, 's2t.grunt', 200, 200, 10);
      const b = foe(world, 's2t.grunt', 250, 200, 10);
      const c = foe(world, 's2t.grunt', 300, 200, 10);
      // a 만 뒤집혀 있다
      const m = memOf<{ flip?: Record<number, number> }>(player, 'ttakjichigi');
      m.flip = { [a.id]: world.time + 5 };
      kill(player, a);
      return { b, c, world, player };
    };
    const off = run(false);
    expect(stunT(off.b)).toBe(0);
    const on = run(true);
    // 5단계 졸개 1.5초 × 0.8
    expect(stunT(on.b)).toBeCloseTo(1.2, 1);
    expect(lost(on.b)).toBeCloseTo(6, 6);
    expect(stunT(on.c)).toBe(0);
    // 넘어간 b 가 쓰러지면 c 가 넘어간다
    kill(on.player, on.b);
    expect(stunT(on.c)).toBeCloseTo(1.2, 1);
    expect(on.player.coins).toBe(0);
  });
});

// ── 널뛰기 ──────────────────────────────────────────────────────────────────
describe('널뛰기', () => {
  it('1단계: 뛰는 0.4초는 맞지 않고, 0.35초 뒤 구른 자리와 널 저쪽 끝(닭 쪽 110~200)을 친다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'neolttwigi');
    const near = foe(world, 's2t.grunt', 30, 0, 10);
    const end = foe(world, 's2t.grunt', 120, 0, 10);
    const off = foe(world, 's2t.grunt', 0, 200, 10);
    cast(world, s);
    expect(player.iframes).toBeGreaterThan(0.38);
    expect(lost(near)).toBe(0);
    runTicks(world, ticks(0.35));
    // 구른 자리: 피해 8 에 밀려난다(널 끝에서 감전이 옮겨 붙은 것은 따로)
    expect(lost(near)).toBeGreaterThanOrEqual(8 - 1e-6);
    expect(lost(near)).toBeLessThan(12);
    // 널 끝: 피해 12, 기절 0.9초, 감전(0.3, 3초, 2번)
    expect(lost(end)).toBeCloseTo(12, 6);
    expect(stunT(end)).toBeCloseTo(0.9, 1);
    expect(end.statuses.shock?.power).toBeCloseTo(0.3, 6);
    // 두 번 가운데 한 번은 같은 매에 곁의 닭(90)에게 옮겨 붙었다
    expect(end.statuses.shock?.stacks).toBe(1);
    expect(lost(off)).toBe(0);
    runTicks(world, ticks(0.3));
    expect(near.x).toBeGreaterThan(40);
  });

  it('무적은 지난 무적에서 2.5초가 지났을 때만 붙는다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'neolttwigi');
    foe(world, 's2t.grunt', 120, 0, 100);
    cast(world, s);
    expect(player.iframes).toBeGreaterThan(0.38);
    runTicks(world, ticks(1));
    expect(player.iframes).toBeLessThanOrEqual(0);
    cast(world, s);
    expect(player.iframes).toBeLessThanOrEqual(0);
    runTicks(world, ticks(1.6));
    cast(world, s);
    expect(player.iframes).toBeGreaterThan(0.38);
  });

  it('2단계: 맞지 않고 거푸 뛰면 높아진다(피해 × 1 + 0.2h). 맞으면 처음부터', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'neolttwigi', 2);
    const end = foe(world, 's2t.grunt', 150, 0, 100);
    const jump = (): number => {
      const hp = end.hp;
      cast(world, s);
      runTicks(world, ticks(0.4));
      runTicks(world, ticks(1.5));
      return hp - end.hp;
    };
    expect(jump()).toBeCloseTo(12, 6);
    expect(jump()).toBeCloseTo(12 * 1.2, 6);
    expect(jump()).toBeCloseTo(12 * 1.4, 6);
    expect(jump()).toBeCloseTo(12 * 1.6, 6);
    // 3단계 한도
    expect(jump()).toBeCloseTo(12 * 1.6, 6);
    // 맞으면 그 자리에서 0
    runTicks(world, ticks(1), {}, () => player.iframes <= 0);
    enemyCtx(world).hurtPlayersIn(null, player.x, player.y, 40, 3);
    expect(memOf<{ h?: number }>(player, 'neolttwigi').h).toBe(0);
    expect(jump()).toBeCloseTo(12, 6);
  });

  it('3단계: 튀어 오른 닭이 0.8초 뒤 떨어지며 둘레 44 를 친다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'neolttwigi', 3);
    // 가장 가까운 닭(160)이 널 끝을 정한다. 튈 닭은 널 끝 둘레(56) 가장자리, 옆 닭은 널 끝 둘레 밖이고 튈 닭 둘레(44) 안
    foe(world, 's2t.grunt', 160, 0, 10);
    const tossed = foe(world, 's2t.grunt', 160, 55, 10);
    const side = foe(world, 's2t.grunt', 160, 105, 10);
    cast(world, s);
    runTicks(world, ticks(0.36));
    expect(stunT(tossed)).toBeGreaterThan(0.5);
    expect(stunT(side)).toBe(0);
    // 옆 닭은 감전이 옮겨 붙은 것밖에 맞지 않았다
    const atLand = lost(side);
    expect(atLand).toBeLessThan(4);
    const tLand = lost(tossed);
    runTicks(world, ticks(0.8));
    expect(lost(side) - atLand).toBeGreaterThanOrEqual(4 - 1e-6);
    // 떨어진 닭도 맞는다
    expect(lost(tossed) - tLand).toBeGreaterThanOrEqual(4 - 1e-6);
  });

  it('4단계: 널 양 끝이 다 튄다. 뒤쪽 닭도 솟는다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'neolttwigi', 4);
    const front = foe(world, 's2t.grunt', 120, 0, 10);
    const back = foe(world, 's2t.grunt', -125, 0, 10);
    cast(world, s);
    runTicks(world, ticks(0.36));
    expect(stunT(front)).toBeGreaterThan(0.5);
    expect(stunT(back)).toBeGreaterThan(0.5);
  });

  it('5단계: 무적 0.6초, 내려찍기는 0.5초 뒤, 다섯 번까지 높아진다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'neolttwigi', 5);
    // 널 끝(200)이 구른 자리 둘레(60 × 높이)에 들지 않게 멀리 둔다
    const end = foe(world, 's2t.grunt', 200, 0, 100);
    cast(world, s);
    expect(player.iframes).toBeGreaterThan(0.58);
    runTicks(world, ticks(0.4));
    expect(lost(end)).toBe(0);
    runTicks(world, ticks(0.15));
    expect(lost(end)).toBeCloseTo(12, 6);
    // 0.8초 뒤 떨어지며 4
    runTicks(world, ticks(1));
    expect(lost(end)).toBeCloseTo(16, 6);
    const m = memOf<{ h?: number; prev?: boolean }>(player, 'neolttwigi');
    m.h = 4;
    const hp = end.hp;
    cast(world, s);
    runTicks(world, ticks(0.55));
    expect(m.h).toBe(5);
    expect(hp - end.hp).toBeCloseTo(12 * 2, 6);
  });

  it('비기 「담 너머 구경」: 높이(h ≥ 2) 내려찍으면 560 안의 우는 닭마다 위에서 벼락, 없으면 가장 가까운 대장닭', () => {
    const { world, player } = skillWorld();
    sim(player).iframes = 1e9;
    const s = learn(player, 'neolttwigi', 2, true);
    foe(world, 's2t.grunt', 120, 0, 100);
    const crier = spawnTestEnemy(world, 's2t.crier', 0, 420, { hpMul: 10 });
    runTicks(world, ticks(5), undefined, () => crier.crow > 0);
    expect(crier.crow).toBeGreaterThan(0);
    const quiet = foe(world, 's2t.grunt', -300, -300, 10);
    const m = memOf<{ h?: number; prev?: boolean; hurt?: boolean }>(player, 'neolttwigi');
    // 낮게 뛰면 벼락이 없다
    m.h = 0;
    m.prev = true;
    let hp = crier.hp;
    cast(world, s);
    runTicks(world, ticks(0.4));
    expect(m.h).toBe(1);
    expect(crier.hp).toBe(hp);
    // 거푸 뛰어 h = 2
    const beams = violet(world, 'beam');
    hp = crier.hp;
    cast(world, s);
    runTicks(world, ticks(0.4));
    expect(m.h).toBe(2);
    expect(hp - crier.hp).toBeCloseTo(28, 6);
    expect(stunT(crier)).toBeGreaterThan(0.4);
    expect(violet(world, 'beam')).toBe(beams + 1);
    expect(lost(quiet)).toBe(0);

    // 우는 닭이 없으면 가장 가까운 대장닭 하나
    const { world: w2, player: p2 } = skillWorld();
    sim(p2).iframes = 1e9;
    const s2 = learn(p2, 'neolttwigi', 2, true);
    foe(w2, 's2t.grunt', 120, 0, 100);
    const flock = spawnTestFlock(w2, [{ enemy: 's2t.grunt', count: 3 }], 0, -450);
    for (const e of flock) holdStill(e);
    const lead = flock.find((e) => e.leader)!;
    const m2 = memOf<{ h?: number; prev?: boolean }>(p2, 'neolttwigi');
    m2.h = 1;
    m2.prev = true;
    const lh = lead.hp;
    cast(w2, s2);
    runTicks(w2, ticks(0.4));
    expect(lh - lead.hp).toBeCloseTo(28, 6);
    for (const e of flock) if (e !== lead) expect(lost(e)).toBe(0);
  });
});

// ── 굴렁쇠 ──────────────────────────────────────────────────────────────────
describe('굴렁쇠', () => {
  const hoop = (world: World): Ally => allies(world, 'gulleongsoe')[0]!;

  it('1단계: 곁에 서 있다가 달리면 앞 64 로 나가 닿은 닭을 감전시키며 옆으로 민다. 멈추면 선다', () => {
    const { world, player } = skillWorld();
    learn(player, 'gulleongsoe');
    expect(allies(world, 'gulleongsoe').length).toBe(1);
    const h = hoop(world);
    runTicks(world, ticks(0.5));
    expect(h.data.mode).toBe(0);
    expect(Math.hypot(h.x - player.x, h.y - player.y)).toBeLessThan(30);
    // 쉬는 동안은 닿아도 치지 않는다
    const by = foe(world, 's2t.grunt', h.x, h.y, 10);
    runTicks(world, ticks(0.5));
    expect(lost(by)).toBe(0);
    playerCtx(player).hit(by, { damage: 1e7, raw: true });
    // 달린다
    const e = foe(world, 's2t.grunt', 320, 10, 10);
    runTicks(world, ticks(0.6), { mx: 1 });
    expect(h.data.mode).toBe(1);
    expect(h.x - player.x).toBeGreaterThan(40);
    runTicks(world, ticks(1.5), { mx: 1 }, () => lost(e) > 0);
    expect(lost(e)).toBeCloseTo(4, 6);
    expect(has(e, 'shock')).toBe(true);
    // 달리는 방향의 옆(닭이 있는 쪽, +y)으로 밀린다
    runTicks(world, ticks(0.3), { mx: 1 });
    expect(e.y).toBeGreaterThan(25);
    // 멈추면 굴렁쇠도 선다(1단계는 놓이지 않는다)
    runTicks(world, ticks(0.6));
    expect(h.data.mode).toBe(0);
  });

  it('2단계: 멈추면 굴렁쇠만 굴러가 닭을 치고(피해 9), 다 구르면 누웠다가 곁으로 돌아온다', () => {
    const { world, player } = skillWorld();
    learn(player, 'gulleongsoe', 2);
    const h = hoop(world);
    runTicks(world, ticks(1), { mx: 1 });
    const e = foe(world, 's2t.grunt', player.x + 64 + 220, 0, 10);
    runTicks(world, ticks(0.5), {}, () => h.data.mode === 2);
    expect(h.data.mode).toBe(2);
    const x0 = h.x;
    runTicks(world, ticks(1.2), {}, () => lost(e) > 0);
    expect(lost(e)).toBeCloseTo(9, 6);
    expect(h.x).toBeGreaterThan(x0 + 100);
    runTicks(world, ticks(1.5), {}, () => h.data.mode === 3);
    expect(h.data.mode).toBe(3);
    expect(h.anim).toBe('stun');
    // 누운 동안은 치지 않는다
    runTicks(world, ticks(1.3), {}, () => h.data.mode === 0);
    expect(h.data.mode).toBe(0);
    expect(lost(e)).toBeCloseTo(9, 6);
  });

  it('2단계: 놓인 굴렁쇠는 벽에 튕긴다', () => {
    const { world, player } = skillWorld();
    learn(player, 'gulleongsoe', 2);
    const h = hoop(world);
    const wall = world.arena.w / 2;
    // 벽 앞까지 달려가 선다
    runTicks(world, ticks(6), { mx: 1 }, () => player.x > wall - 160);
    runTicks(world, ticks(0.5), {}, () => h.data.mode === 2);
    expect(h.data.mode).toBe(2);
    expect(h.data.hx).toBeGreaterThan(0);
    runTicks(world, ticks(1.2), {}, () => (h.data.hx ?? 0) < 0);
    expect(h.data.hx).toBeLessThan(0);
    expect(h.x).toBeLessThan(wall);
  });

  it('3단계: 굴렁쇠가 지나온 닭과 지금 닭 사이로 벼락이 건너뛴다(둘 다 피해 2)', () => {
    const { world, player } = skillWorld();
    learn(player, 'gulleongsoe', 3);
    const a = foe(world, 's2t.grunt', 260, 12, 10);
    const b = foe(world, 's2t.grunt', 380, -12, 10);
    const h = allies(world, 'gulleongsoe')[0]!;
    const chains = violet(world, 'chain');
    // 감전이 옮겨 붙는 것(엔진의 것, 색 없음)과 달리 굴렁쇠의 벼락은 보랏빛 사슬이다
    runTicks(world, ticks(4), { mx: 1 }, () => h.x > 430);
    expect(violet(world, 'chain')).toBeGreaterThanOrEqual(chains + 1);
    // 치기 4 와 벼락 2
    expect(lost(b)).toBeGreaterThanOrEqual(6 - 1e-6);
    expect(lost(a)).toBeGreaterThanOrEqual(6 - 1e-6);
    // 2단계까지는 사슬이 없다
    const { world: w2, player: p2 } = skillWorld();
    learn(p2, 'gulleongsoe', 2);
    foe(w2, 's2t.grunt', 260, 12, 10);
    foe(w2, 's2t.grunt', 380, -12, 10);
    const h2 = allies(w2, 'gulleongsoe')[0]!;
    runTicks(w2, ticks(4), { mx: 1 }, () => h2.x > 430);
    expect(violet(w2, 'chain')).toBe(0);
  });

  it('4단계: 2.5초를 넘겨 구르면 벼락이 감긴다(피해 × 1.25, 그림은 windup)', () => {
    const { world, player } = skillWorld();
    learn(player, 'gulleongsoe', 4);
    const h = hoop(world);
    runTicks(world, ticks(2.6), { mx: -1 });
    expect(h.anim).not.toBe('windup');
    runTicks(world, ticks(0.4), { mx: -1 });
    expect(h.anim).toBe('windup');
    const e = foe(world, 's2t.grunt', h.x - 50, h.y, 10);
    runTicks(world, ticks(0.6), { mx: -1 }, () => lost(e) > 0);
    expect(lost(e)).toBeCloseTo(5, 6);
    // 감긴 채 놓으면 빠르고 오래 구른다
    runTicks(world, ticks(0.5), {}, () => h.data.mode === 2);
    expect(h.data.v).toBe(380);
    expect(h.data.w).toBe(1);
  });

  it('5단계: 굴렁쇠가 둘이다. 하나는 밤손님 뒤에서 구른다', () => {
    const { world, player } = skillWorld();
    learn(player, 'gulleongsoe', 5);
    runTicks(world, ticks(0.3));
    const both = allies(world, 'gulleongsoe');
    expect(both.length).toBe(2);
    runTicks(world, ticks(1), { mx: 1 });
    const front = both.find((a) => a.data.side === 1)!;
    const back = both.find((a) => a.data.side === -1)!;
    expect(front.x - player.x).toBeGreaterThan(40);
    expect(player.x - back.x).toBeGreaterThan(40);
  });

  it('비기 「대장 몰이」: 놓은 굴렁쇠가 420 안의 대장닭에게 꺾어 가서 맴돌며 친다', () => {
    const { world, player } = skillWorld();
    learn(player, 'gulleongsoe', 2, true);
    const h = hoop(world);
    runTicks(world, ticks(1), { mx: 1 });
    const flock = spawnTestFlock(world, [{ enemy: 's2t.grunt', count: 2 }], player.x + 260, 200);
    for (const e of flock) holdStill(e);
    const lead = flock.find((e) => e.leader)!;
    lead.hp = lead.maxHp = 1000;
    runTicks(world, ticks(0.5), {}, () => h.data.mode === 2);
    runTicks(world, ticks(2), {}, () => h.data.ot === lead.id);
    expect(h.data.ot).toBe(lead.id);
    const hp = lead.hp;
    runTicks(world, ticks(1));
    // 0.25초마다 7 + 둘레 4
    expect(hp - lead.hp).toBeGreaterThanOrEqual(4 * 11 - 1e-6);
    expect(Math.hypot(h.x - lead.x, h.y - lead.y)).toBeCloseTo(lead.radius + 20, 0);
    runTicks(world, ticks(2), {}, () => h.data.mode === 3);
    expect(h.data.mode).toBe(3);
  });
});

// ── 공기놀이 ────────────────────────────────────────────────────────────────
describe('공기놀이', () => {
  it('한 알 · 두 알 · 세 알 · 네 알 · 꺾기 차례. 떨어진 자리에 독한 공기, 닭이 없으면 0.5초 뒤', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'gonggi');
    const away = foe(world, 's2t.grunt', 0, 400, 10);
    cast(world, s);
    expect(s.cd).toBeCloseTo(0.5, 6);
    expect(live(world, 'p.gonggi').length).toBe(0);
    kill(player, away);
    const foes = [foe(world, 's2t.grunt', 150, 0, 100), foe(world, 's2t.grunt', 190, 30, 100), foe(world, 's2t.grunt', 230, 60, 100)];
    const thrown: number[] = [];
    let sizes: number[] = [];
    for (let round = 0; round < 5; round++) {
      cast(world, s);
      runTicks(world, ticks(0.35));
      const l = live(world, 'p.gonggi');
      thrown.push(l.length);
      sizes = l.map((p) => p.radius);
      land(world, 'p.gonggi');
    }
    expect(thrown).toEqual([1, 2, 3, 4, 1]);
    // 꺾기는 크기 2
    expect(sizes).toEqual([12]);
    expect(said(world, '꺾기.')).toBe(1);
    const clouds = world.zones.filter((z) => !z.dead && z.team === 0 && z.visual === 'poison');
    expect(clouds.some((z) => z.shape.kind === 'circle' && z.shape.r === 70)).toBe(true);
    for (const e of foes) expect(stacks(e)).toBeGreaterThan(0);
    // 꺾기는 피해 12 에 독 세 겹, 돌 열 알은 하나에 3
    const total = foes.reduce((n, e) => n + lost(e), 0);
    expect(total).toBeGreaterThan(12 + 3 * 10);
  });

  it('2 · 3단계: 구름이 넓고 오래 남고, 꺾기에 걸린 닭은 넘어진다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'gonggi', 3);
    const e = foe(world, 's2t.grunt', 150, 0, 100);
    cast(world, s);
    land(world, 'p.gonggi');
    const z = world.zones.find((k) => !k.dead && k.team === 0 && k.visual === 'poison')!;
    expect(z.shape.kind === 'circle' && z.shape.r).toBe(48);
    expect(z.duration).toBeCloseTo(4.5, 6);
    // 꺾기는 독이 없는 새 닭에게
    kill(player, e);
    const f = foe(world, 's2t.grunt', -150, 0, 100);
    memOf<{ step?: number }>(player, 'gonggi').step = 5;
    const hp = f.hp;
    cast(world, s);
    land(world, 'p.gonggi');
    // 꺾기 18 + 구름의 첫 한 번(0.3)
    expect(hp - f.hp).toBeGreaterThanOrEqual(18 - 1e-6);
    expect(hp - f.hp).toBeLessThanOrEqual(18.3 + 1e-6);
    expect(stunT(f)).toBeGreaterThan(0.7);
    // 꺾기 세 겹 + 구름 한 겹
    expect(stacks(f)).toBe(4);
  });

  it('4단계: 떨어진 돌을 다시 집어 34 밖 · 180 안의 닭에게 던진다(피해 2, 구름 없음)', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'gonggi', 4);
    const a = foe(world, 's2t.grunt', 150, 0, 100);
    const b = foe(world, 's2t.grunt', 150, 120, 100);
    memOf<{ step?: number }>(player, 'gonggi').step = 1;
    // 한 알은 둘 가운데 하나에게 간다. 떨어지면 남은 하나에게 다시 던진다
    cast(world, s);
    runTicks(world, ticks(0.52));
    const again = live(world, 'p.gonggi');
    expect(again.length).toBe(1);
    expect(again[0]!.args[1]).toBe(1);
    land(world, 'p.gonggi');
    expect(lost(a) > 0 && lost(b) > 0).toBe(true);
    expect(Math.min(lost(a), lost(b))).toBeCloseTo(2, 6);
  });

  it('5단계는 두 알부터 세고, 비기 「탁한 공기」는 꺾기 때 몸에 붙는 구름(원 90)을 깐다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'gonggi', 5, true);
    for (let i = 0; i < 3; i++) foe(world, 's2t.grunt', 150 + i * 40, i * 30, 100);
    const thrown: number[] = [];
    for (let round = 0; round < 4; round++) {
      cast(world, s);
      runTicks(world, ticks(0.35));
      thrown.push(live(world, 'p.gonggi').length);
      land(world, 'p.gonggi');
    }
    expect(thrown[0]).toBeGreaterThanOrEqual(2);
    expect(thrown[3]).toBe(1);
    const follow = world.zones.find((z) => !z.dead && z.team === 0 && z.shape.kind === 'circle' && z.shape.r === 90);
    expect(follow).toBeDefined();
    // 몸에 붙어 다닌다
    runTicks(world, ticks(0.5), { mx: 1 });
    expect(follow!.x).toBeCloseTo(player.x, 0);
  });
});

// ── 투호 ────────────────────────────────────────────────────────────────────
describe('투호', () => {
  it('1단계: 가장 큰 닭을 독 삼아 살을 던져 넣는다. 든 살마다 피해 5 · 독 한 겹', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'tuho');
    const small = foe(world, 's2t.grunt', 120, 40, 10);
    const pot = foe(world, 's2t.heavy', 250, 0, 10);
    for (let i = 0; i < 5; i++) {
      cast(world, s);
      land(world, 'p.tuhosal');
    }
    const m = memOf<{ pot?: number; n?: number }>(player, 'tuho');
    expect(m.pot).toBe(pot.id);
    expect(m.n).toBe(5);
    expect(stacks(pot)).toBe(5);
    expect(lost(pot)).toBeGreaterThanOrEqual(25 - 1e-6);
    expect(lost(small)).toBe(0);
    expect(world.fx.some((f) => f.kind === 'ring' && f.id === pot.id && f.c === P.venom)).toBe(true);
    // 460 밖으로 멀어지면 새로 고른다
    pot.x = 700;
    cast(world, s);
    expect(m.pot).toBe(small.id);
    expect(m.n).toBe(0);
  });

  it('2단계: 독 삼은 닭이 쓰러지면 마지막 자리에 고인 독을 쏟고, 다음 살은 새 독을 고른다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'tuho', 2);
    const small = foe(world, 's2t.grunt', 120, 40, 10);
    const pot = foe(world, 's2t.heavy', 250, 0, 10);
    for (let i = 0; i < 5; i++) {
      cast(world, s);
      land(world, 'p.tuhosal');
    }
    kill(player, pot);
    runTicks(world, 1);
    const spill = world.zones.find((z) => !z.dead && z.team === 0 && z.visual === 'poison');
    expect(spill).toBeDefined();
    expect(spill!.x).toBeCloseTo(250, 0);
    expect(spill!.shape.kind === 'circle' && spill!.shape.r).toBe(70);
    const m = memOf<{ pot?: number }>(player, 'tuho');
    expect(m.pot).toBeUndefined();
    cast(world, s);
    expect(m.pot).toBe(small.id);
  });

  it('3단계: 다섯째 살마다 굵은 살(피해 20 · 독 세 겹 · 기절 0.4초)', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'tuho', 3);
    const pot = foe(world, 's2t.heavy', 200, 0, 10);
    for (let i = 0; i < 4; i++) {
      cast(world, s);
      land(world, 'p.tuhosal');
    }
    expect(stunT(pot)).toBe(0);
    const hp = pot.hp;
    cast(world, s);
    land(world, 'p.tuhosal');
    // 굵은 살 20 (쌓인 독이 그 사이 조금 깎는다)
    expect(hp - pot.hp).toBeGreaterThanOrEqual(20 - 1e-6);
    expect(hp - pot.hp).toBeLessThan(25);
    expect(stacks(pot)).toBe(7);
    expect(stunT(pot)).toBeGreaterThan(0.3);
  });

  it('4 · 5단계: 살을 두 개씩 던지고, 든 살은 25% 둔화와 8초 독을 건다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'tuho', 5);
    const pot = foe(world, 's2t.heavy', 200, 0, 10);
    cast(world, s);
    runTicks(world, ticks(0.2));
    expect(live(world, 'p.tuhosal').length).toBe(2);
    land(world, 'p.tuhosal');
    expect(stacks(pot)).toBe(2);
    expect(pot.statuses.slow?.power).toBeCloseTo(0.25, 6);
    expect(pot.statuses.poison?.t).toBeGreaterThan(7.5);
  });

  it('비기 「넘치는 독」: 열째 살이 들면 둘레 130 의 다른 닭이 독에 젖는다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'tuho', 1, true);
    const pot = foe(world, 's2t.heavy', 200, 0, 10);
    const wet = foe(world, 's2t.grunt', 200, 100, 10);
    const dry = foe(world, 's2t.grunt', 200, -200, 10);
    for (let i = 0; i < 9; i++) {
      cast(world, s);
      land(world, 'p.tuhosal');
    }
    expect(stacks(wet)).toBe(0);
    cast(world, s);
    land(world, 'p.tuhosal');
    // 독 열 겹의 반 = 다섯 겹, 피해 10
    expect(stacks(wet)).toBe(5);
    expect(lost(wet)).toBeGreaterThanOrEqual(10 - 1e-6);
    expect(stacks(dry)).toBe(0);
  });
});

// ── 말뚝박기 ────────────────────────────────────────────────────────────────
describe('말뚝박기', () => {
  const toads = (world: World): Ally[] => allies(world, 'deungdukkeobi');

  it('1단계: 새끼 두꺼비가 큰 닭 등에 올라탄다(피해 4 · 독 두 겹 · 하나마다 15% 둔화). 셋이면 무너진다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'malttukbakgi');
    const horse = foe(world, 's2t.heavy', 200, 0, 10);
    const by = foe(world, 's2t.grunt', 240, 40, 10);
    const far = foe(world, 's2t.grunt', -200, 0, 10);
    cast(world, s);
    expect(toads(world).length).toBe(1);
    const t = toads(world)[0]!;
    expect(t.data.m).toBe(horse.id);
    runTicks(world, ticks(0.36));
    expect(t.data.s).toBe(1);
    expect(lost(horse)).toBeCloseTo(4, 6);
    expect(stacks(horse)).toBe(2);
    // 등에 붙어 다닌다
    expect(t.x).toBeCloseTo(horse.x, 6);
    expect(t.y).toBeLessThan(horse.y);
    runTicks(world, ticks(0.1));
    expect(horse.statuses.slow?.power).toBeCloseTo(0.15, 6);
    cast(world, s);
    runTicks(world, ticks(0.9));
    expect(horse.statuses.slow?.power).toBeCloseTo(0.3, 6);
    expect(toads(world).filter((a) => a.data.s === 1).length).toBe(2);
    const hp = by.hp;
    cast(world, s);
    runTicks(world, ticks(0.36));
    // 무너짐: 기절 1.2초, 둘레 70 에 피해 16
    expect(stunT(horse)).toBeCloseTo(1.2, 1);
    expect(hp - by.hp).toBeCloseTo(16, 6);
    expect(stacks(by)).toBe(2);
    expect(lost(far)).toBe(0);
    runTicks(world, 2);
    expect(toads(world).length).toBe(0);
    expect(memOf<{ mount?: number }>(player, 'malttukbakgi').mount).toBeUndefined();
  });

  it('정예는 넷, 탄 닭이 먼저 쓰러지면 1단계는 두꺼비가 내린다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'malttukbakgi');
    const el = foe(world, 's2t.elite', 200, 0, 10);
    for (let i = 0; i < 3; i++) {
      cast(world, s);
      runTicks(world, ticks(0.4));
    }
    expect(stunT(el)).toBe(0);
    expect(toads(world).filter((a) => a.data.s === 1).length).toBe(3);
    cast(world, s);
    runTicks(world, ticks(0.4));
    expect(stunT(el)).toBeGreaterThan(1);
    // 새 말에 둘 태우고 쓰러뜨린다
    const g = foe(world, 's2t.heavy', 150, 100, 10);
    const near = foe(world, 's2t.grunt', 160, 160, 10);
    el.x = 900;
    kill(player, el);
    cast(world, s);
    runTicks(world, ticks(0.4));
    expect(toads(world).length).toBe(1);
    kill(player, g);
    runTicks(world, 3);
    expect(toads(world).length).toBe(0);
    expect(lost(near)).toBe(0);
  });

  it('2단계: 탄 닭이 쓰러지면 두꺼비들이 200 안의 가장 큰 닭으로 옮겨 탄다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'malttukbakgi', 2);
    const horse = foe(world, 's2t.heavy', 200, 0, 10);
    const next = foe(world, 's2t.grunt', 200, 120, 10);
    cast(world, s);
    runTicks(world, ticks(0.4));
    cast(world, s);
    runTicks(world, ticks(0.4));
    expect(toads(world).filter((a) => a.data.s === 1).length).toBe(2);
    kill(player, horse);
    runTicks(world, ticks(0.5));
    const on = toads(world);
    expect(on.length).toBe(2);
    for (const a of on) {
      expect(a.data.m).toBe(next.id);
      expect(a.data.s).toBe(1);
    }
    // 올라탈 때의 피해와 독도 다시
    expect(lost(next)).toBeCloseTo(8, 6);
    expect(stacks(next)).toBe(4);
    expect(memOf<{ mount?: number }>(player, 'malttukbakgi').mount).toBe(next.id);
  });

  it('3단계: 무너뜨리면 가위바위보. 이기면 둘레 피해 × 2', () => {
    let wins = 0;
    let others = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const { world, player } = makeTestWorld({ charId: 's2t.char', seed });
      runTicks(world, 30);
      const s = learn(player, 'malttukbakgi', 3);
      foe(world, 's2t.heavy', 200, 0, 10);
      const by = foe(world, 's2t.grunt', 240, 40, 10);
      for (let i = 0; i < 3; i++) {
        cast(world, s);
        runTicks(world, ticks(0.4));
      }
      const won = said(world, '이겼다.');
      const other = said(world, '비겼다.') + said(world, '졌다.');
      expect(won + other).toBe(1);
      expect(lost(by)).toBeCloseTo(won === 1 ? 32 : 16, 6);
      wins += won;
      others += other;
    }
    expect(wins).toBeGreaterThan(0);
    expect(others).toBeGreaterThan(0);
  });

  it('4단계: 둘씩 올라타 두 번 부르면 무너지고, 넷째는 다음 판의 첫째가 된다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'malttukbakgi', 4);
    const horse = foe(world, 's2t.heavy', 200, 0, 10);
    cast(world, s);
    runTicks(world, ticks(0.25));
    expect(toads(world).length).toBe(2);
    runTicks(world, ticks(0.4));
    cast(world, s);
    runTicks(world, ticks(0.4));
    expect(stunT(horse)).toBeGreaterThan(1);
    runTicks(world, ticks(0.3));
    const left = toads(world);
    expect(left.length).toBe(1);
    expect(left[0]!.data.s).toBe(1);
    expect(left[0]!.data.m).toBe(horse.id);
    expect(memOf<{ mount?: number }>(player, 'malttukbakgi').mount).toBe(horse.id);
  });

  it('5단계: 무너진 닭은 2초 눕고 독이 곱으로 쌓인다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'malttukbakgi', 5);
    const horse = foe(world, 's2t.heavy', 200, 0, 10);
    cast(world, s);
    runTicks(world, ticks(0.7));
    const before = stacks(horse);
    expect(before).toBe(4);
    cast(world, s);
    runTicks(world, ticks(0.4));
    expect(stunT(horse)).toBeGreaterThan(1.5);
    // 셋째 두꺼비(2) + 둘레(2) = 8, 그 수만큼 한 번 더
    expect(stacks(horse)).toBe(16);
  });

  it('비기 「와르르」: 대장닭부터 탄다. 대장닭이 무너지면 둘레 240 의 무리도 눕는다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'malttukbakgi', 1, true);
    foe(world, 's2t.heavy', 150, -150, 10);
    const flock = spawnTestFlock(world, [{ enemy: 's2t.grunt', count: 4 }], 200, 120);
    for (const e of flock) holdStill(e);
    const lead = flock.find((e) => e.leader)!;
    lead.hp = lead.maxHp = 1000;
    for (let i = 0; i < 3; i++) {
      cast(world, s);
      expect(memOf<{ mount?: number }>(player, 'malttukbakgi').mount ?? lead.id).toBe(lead.id);
      runTicks(world, ticks(0.4));
    }
    expect(stunT(lead)).toBeGreaterThan(1);
    for (const e of flock) {
      if (e === lead) continue;
      expect(stunT(e), String(e.id)).toBeGreaterThan(1);
      expect(lost(e)).toBeGreaterThanOrEqual(8 - 1e-6);
    }
  });
});

// ── 실제 싸움: 봇이 초경 연출가가 내보내는 닭 무리와 싸운다 ───────────────────
// 밤손님 · 연장 · 닭 · 다른 재주와 패는 진짜 콘텐츠다. 재사용도 겨눌 닭도 손대지 않는다.
// 피해는 시험용 패 하나가 출처별로 적는다(onHit). 밤손님은 맞되 쓰러지지 않게 틱마다 체력만 채운다.
const ledger = new Map<string, number>();
/** 출처:닭 id → 맞힌 수 */
const struck = new Map<string, number>();
defineCard({
  id: 's2t.ledger',
  name: T('장부'),
  desc: T('피해를 출처별로 적는다.'),
  suit: 'wind',
  rank: 'pi',
  icon: ICON,
  hooks: {
    onHit(_ctx, ev) {
      ledger.set(ev.source.id, (ledger.get(ev.source.id) ?? 0) + ev.damage);
      const k = `${ev.source.id}:${ev.target.id}`;
      struck.set(k, (struck.get(k) ?? 0) + 1);
    },
  },
});
const dealt = (id: string): number => ledger.get(id) ?? 0;
/** 그 출처가 맞힌 수(on 을 주면 그 닭만) */
const hitsBy = (id: string, on?: number): number => {
  let n = 0;
  for (const [k, v] of struck) if (k.startsWith(`${id}:`) && (on === undefined || k === `${id}:${on}`)) n += v;
  return n;
};

/**
 * 조작: 봇이 겨누고 쏘고 피한다. steer 를 주면 걸음만 그것으로 바꾼다
 * (봇은 닭에게서 물러나며 싸우는데, 굴렁쇠는 닭 쪽으로 달려 들어가고 서는 사람의 재주다).
 */
type Steer = (w: World, p: Player, t: number) => { mx: number; my: number } | null;

/** 봇이 seconds 동안 버티기 싸움을 한다. watch 는 틱마다 불린다 */
function botFight(
  charId: string,
  seed: number,
  setup: (w: World, p: Player) => void,
  seconds: number,
  watch: (w: World, p: Player) => void,
  steer?: Steer,
): { world: World; player: Player; hash: number } {
  const { world, player } = makeTestWorld({ charId, seed, idle: false, spec: { objective: 'survive', budget: 14 } });
  ledger.clear();
  struck.clear();
  giveCard(player, 's2t.ledger');
  setup(world, player);
  const out: Array<InputFrame | null> = [];
  for (let i = 0; i < ticks(seconds); i++) {
    sim(player).hp = player.maxHp;
    const frames = botInputs(world, out, 1);
    const walk = steer?.(world, player, i * DT) ?? null;
    if (walk !== null && frames[player.slot]) frames[player.slot] = { ...frames[player.slot]!, ...walk };
    world.step(frames);
    watch(world, player);
  }
  return { world, player, hash: worldHash(world) };
}

/** 가까운 닭 쪽으로 3초 달려 들어갔다가 0.5초 선다 */
const charge: Steer = (w, p, t) => {
  if (t % 3.5 >= 3) return { mx: 0, my: 0 };
  const e = w.nearestEnemy(p.x, p.y, 700);
  if (e === null) return null;
  const d = Math.hypot(e.x - p.x, e.y - p.y) || 1;
  return { mx: (e.x - p.x) / d, my: (e.y - p.y) / d };
};

describe('실제 싸움 (봇 · 초경 닭 무리 · 진짜 밤손님과 연장)', () => {
  it('벼락: 도깨비(북)가 딱지치기 · 널뛰기 · 굴렁쇠에 쥐불놀이 · 벼락 대추나무를 들고 닭 쪽으로 달려 든다', () => {
    const flipped = new Set<number>();
    const tossed = new Set<number>();
    const modes = new Set<number>();
    let jumps = 0;
    let lastIfr = 0;
    const f = botFight(
      'dokkaebi',
      5,
      (_w, p) => {
        upgradeSkill(p, 'ttakjichigi');
        upgradeSkill(p, 'ttakjichigi');
        for (const id of ['neolttwigi', 'gulleongsoe', 'jwibulnori']) expect(giveSkill(p, id), id).toBe(true);
        upgradeSkill(p, 'neolttwigi');
        upgradeSkill(p, 'gulleongsoe');
        giveCard(p, 'byeokjomok');
      },
      40,
      (w, p) => {
        // 딱지에 뒤집힌 닭: 기절과 저주가 함께 걸려 있다
        for (const e of w.enemies) if (!e.dead && has(e, 'stun') && has(e, 'curse')) flipped.add(e.id);
        for (const q of live(w, 'p.ttakji')) tossed.add(q.id);
        // 널뛰기: 무적을 붙인 뜀(다음 무적 때가 바뀌고, 그 틱에 무적이 0.38초 넘게 붙었다)
        const ifr = memOf<{ ifr?: number }>(p, 'neolttwigi').ifr ?? 0;
        if (ifr !== lastIfr && p.iframes > 0.38) jumps++;
        lastIfr = ifr;
        for (const a of allies(w, 'gulleongsoe')) modes.add(a.data.mode ?? 0);
      },
      charge,
    );
    // 셋 다 실제로 닭을 쳤고, 곁의 진짜 콘텐츠(북 · 쥐불놀이)도 그대로 돈다
    for (const id of ['ttakjichigi', 'neolttwigi', 'gulleongsoe', 'jwibulnori', 'buk']) expect(dealt(id), id).toBeGreaterThan(0);
    // 딱지치기: 5초에 한 장꼴, 뒤집힌 닭 여럿, 뒤집힌 채 쓰러진 닭을 딴다
    expect(tossed.size).toBeGreaterThanOrEqual(6);
    expect(flipped.size).toBeGreaterThanOrEqual(5);
    expect(sim(f.player).counters['skill:ttakjichigi']?.won ?? 0).toBeGreaterThan(0);
    // 널뛰기: 무적을 붙인 뜀이 여러 번
    expect(jumps).toBeGreaterThanOrEqual(3);
    // 굴렁쇠: 달리고 서는 대로 구르고(1) 놓이고(2) 눕는다(3)
    expect([...modes].sort()).toEqual([0, 1, 2, 3]);
  });

  it('굴렁쇠는 앞서 구른다: 닭에게서 물러나기만 하면(봇의 걸음) 닿지 않고, 닭 쪽으로 달려 들면 친다', () => {
    const hoop = (steer?: Steer): number => {
      botFight(
        'dokkaebi',
        5,
        (_w, p) => {
          // 굴렁쇠만 본다: 도깨비의 시작 재주(딱지치기)는 내려놓는다
          removeSkill(p, 'ttakjichigi');
          expect(giveSkill(p, 'gulleongsoe')).toBe(true);
        },
        30,
        () => {},
        steer,
      );
      return hitsBy('gulleongsoe');
    };
    expect(hoop()).toBe(0);
    expect(hoop(charge)).toBeGreaterThanOrEqual(5);
  });

  it('독: 두꺼비(먹물)가 공기놀이 · 투호 · 말뚝박기에 썩은 달걀을 들고, 정예가 섞인 무리와 싸운다', () => {
    let kkeok = 0;
    let rps = 0;
    let stoneClouds = 0;
    let maxStacks = 0;
    let longStun = 0;
    let eliteId = -1;
    let potElite = false;
    const rode = new Set<number>();
    const run = (): { hash: number } => {
      kkeok = rps = stoneClouds = maxStacks = longStun = 0;
      potElite = false;
      rode.clear();
      // 날고 있는 공깃돌: 떨어지면 그 자리에 독한 공기가 생겨야 한다
      let stones = new Map<number, { x: number; y: number }>();
      return botFight(
        'dukkeobi',
        9,
        (w, p) => {
          for (const id of ['tuho', 'malttukbakgi']) expect(giveSkill(p, id), id).toBe(true);
          for (const id of ['gonggi', 'tuho', 'malttukbakgi']) {
            upgradeSkill(p, id);
            upgradeSkill(p, id);
          }
          giveCard(p, 'sseogeundalgyal');
          // 진짜 정예 하나(체력은 뒤쪽 경만큼). 걷고 친다
          eliteId = spawnTestEnemy(w, 'gambyeolsa', 260, 0, { hpMul: 4 }).id;
        },
        40,
        (w, p) => {
          const now = new Map<number, { x: number; y: number }>();
          for (const q of live(w, 'p.gonggi')) if (q.args[1] === 0) now.set(q.id, { x: q.tx, y: q.ty });
          for (const [id, at] of stones) {
            if (now.has(id)) continue;
            if (w.zones.some((z) => !z.dead && z.team === 0 && z.visual === 'poison' && Math.hypot(z.x - at.x, z.y - at.y) < 1)) stoneClouds++;
          }
          stones = now;
          if (memOf<{ pot?: number }>(p, 'tuho').pot === eliteId) potElite = true;
          for (const e of w.enemies) {
            if (e.dead) continue;
            maxStacks = Math.max(maxStacks, stacks(e));
            if (stunT(e) > 1.1) longStun++;
          }
          for (const a of allies(w, 'deungdukkeobi')) if (a.data.s === 1) rode.add(a.id);
          for (const fx of w.fx) {
            if (fx.kind !== 'text') continue;
            if (fx.str === '꺾기.') kkeok++;
            if (fx.str === '이겼다.' || fx.str === '비겼다.' || fx.str === '졌다.') rps++;
          }
          w.fx.length = 0;
        },
      );
    };
    const f = run();
    for (const id of ['gonggi', 'tuho', 'malttukbakgi', 'meokmul']) expect(dealt(id), id).toBeGreaterThan(0);
    // 공기놀이: 다섯째마다 꺾기, 떨어진 돌마다 독한 공기
    expect(kkeok).toBeGreaterThanOrEqual(1);
    expect(stoneClouds).toBeGreaterThanOrEqual(8);
    // 투호: 가장 큰 닭(정예)을 독 삼아 살을 거푸 넣고, 독 겹이 쌓인다
    expect(potElite).toBe(true);
    expect(hitsBy('tuho', eliteId)).toBeGreaterThanOrEqual(8);
    expect(maxStacks).toBeGreaterThanOrEqual(6);
    // 말뚝박기: 두꺼비가 올라타고, 무너지면 가위바위보를 하고 오래 눕는다
    expect(rode.size).toBeGreaterThanOrEqual(4);
    expect(rps).toBeGreaterThanOrEqual(1);
    expect(longStun).toBeGreaterThan(0);
    // 같은 씨앗이면 같은 싸움이다(재주가 난수를 Rng 로만 쓴다)
    const first = new Map(ledger);
    expect(run().hash).toBe(f.hash);
    expect([...ledger.entries()].sort()).toEqual([...first.entries()].sort());
  });
});
