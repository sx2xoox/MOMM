/**
 * S4 바람 · 복 재주 6 (docs/plan/skills.md §10 · §11 · §12 · §13). 재주마다 작은 싸움을 세워 설계서가 적은 동작이 실제로 나는지 본다.
 * 수가 단순한 시험용 밤손님 · 연장 · 닭을 여기서 따로 세운다(id 는 's4t.'). 연장은 아무것도 쏘지 않고, 치명타 확률은 0 이다.
 * 재사용이 있는 재주는 재사용을 0 으로 두고 한 틱 돌려 그 자리에서 내보낸다(cast). 늘 켜진 재주는 걷고 구르며 본다.
 */
import '@/content';
import type { InputFrame } from '@/input/types';
import { describe, expect, it } from 'vitest';
import type { ChickenLook } from '@/render/look';
import { P } from '@/render/palette';
import type { SimPlayer } from '@/sim/internal';
import { Allies, defineCard, defineCharacter, defineEnemy, defineWeapon, Projectiles, Skills } from '@/sim/registry';
import {
  awakenSkill,
  enemyCtx,
  giveCard,
  giveSkill,
  holdStill,
  makeTestWorld,
  playerCtx,
  removeSkill,
  runTicks,
  spawnTestEnemy,
  spawnTestFlock,
  upgradeSkill,
} from '@/sim/testkit';
import { botInputs } from '../../tools/bot/bot';
import type { Ally, Enemy, Player, PlayerCtx, SkillInstance } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';

// ── 시험용 밤손님 · 연장 · 닭 ─────────────────────────────────────────────
const T = (ko: string): { ko: string } => ({ ko });
const LOOK: ChickenLook = { body: 'hen', size: 28, palette: { body: '#c8b79a' } };
const ICON = { motif: 'question' };

defineWeapon({
  id: 's4t.none',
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
  id: 's4t.char',
  name: T('시험 손님'),
  epithet: T('시험용'),
  blurb: [T('시험한다.')],
  rig: 'jokjebi',
  base: { maxHp: 100000, moveSpeed: 200, critChance: 0 },
  weapon: 's4t.none',
  passive: { name: T('없음'), desc: T('없다.') },
  active: { name: T('없음'), desc: T('없다.'), cooldown: 99, icon: ICON, cast() {} },
  dash: { dist: 120, time: 0.2, iframes: 0.3, cooldown: 1, charges: 2 },
});

const BASE = { blurb: T('시험용 닭이다.'), look: LOOK, radius: 12, xp: 1, speed: 0, touch: 0, move: { kind: 'static' as const } };
defineEnemy({ ...BASE, id: 's4t.grunt', name: T('졸개'), tier: 'grunt', hp: 100 });
defineEnemy({ ...BASE, id: 's4t.heavy', name: T('큰 닭'), tier: 'heavy', hp: 300, radius: 16, mass: 3 });
defineEnemy({ ...BASE, id: 's4t.elite', name: T('정예'), tier: 'elite', hp: 600, radius: 18, mass: 3 });
defineEnemy({
  ...BASE,
  id: 's4t.crier',
  name: T('우는 닭'),
  tier: 'grunt',
  hp: 100,
  attacks: [{ kind: 'crow', cooldown: 30, windup: 0.4, charge: 8, radius: 200, damage: 20 }],
});

/** 출처(연장 · 재주)마다 들어간 피해를 센다. 진짜 싸움 시험에서만 쥐는 패다(달 기운이라 바람 · 복 족보에 끼지 않는다) */
const dealt: Record<string, number> = {};
defineCard({
  id: 's4t.meter',
  name: T('셈판'),
  desc: T('출처마다 피해를 센다.'),
  suit: 'moon',
  rank: 'pi',
  icon: ICON,
  hooks: {
    onHit(_ctx, ev) {
      dealt[ev.source.id] = (dealt[ev.source.id] ?? 0) + ev.damage;
    },
  },
});

// ── 도우미 ──────────────────────────────────────────────────────────────────
const ticks = (s: number): number => Math.round(s / DT);
const sim = (p: Player): SimPlayer => p as SimPlayer;

function skillWorld(seed = 7): { world: World; player: Player } {
  const { world, player } = makeTestWorld({ charId: 's4t.char', seed });
  // 길목 첫 지연이 지나게 조금 돌린다
  runTicks(world, 30);
  return { world, player };
}

/** 과녁: 걷지도 치지도 않는다. hpMul 로 체력을 늘린다 */
function foe(world: World, id: string, x: number, y: number, hpMul = 10): Enemy {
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

/** 그 재주의 손잡이(재주가 쏜 탄의 onExpire 도 이것을 받는다) */
function skillCtx(player: Player, id: string): PlayerCtx {
  const b = sim(player).build;
  return b.skillCtx[b.skillDefs.findIndex((d) => d.id === id)]!;
}
const memOf = <M>(player: Player, id: string): M => skillCtx(player, id).mem as M;
const live = (world: World, proj: string) => world.projectiles.filter((p) => !p.dead && p.defId === proj);
const kites = (world: World): Ally[] => world.allies.filter((a) => !a.dead && a.defId === 'yeon');
const longKite = (world: World): Ally => kites(world).find((a) => a.data.short !== 1)!;
const stunT = (e: Enemy): number => Math.max(0, e.statuses.stun?.t ?? 0);
const has = (e: Enemy, id: 'stun' | 'curse' | 'slow'): boolean => (e.statuses[id]?.t ?? 0) > 0;
const lost = (e: Enemy): number => e.maxHp - e.hp;
const said = (world: World, str: string): number => world.fx.filter((f) => f.kind === 'text' && f.str === str).length;
const saidLike = (world: World, re: RegExp): string[] => world.fx.filter((f) => f.kind === 'text' && f.str !== undefined && re.test(f.str)).map((f) => f.str!);
const kill = (player: Player, e: Enemy): void => playerCtx(player).hit(e, { damage: 1e7, raw: true });
/** 탄이 다 떨어질 때까지 돌린다 */
const land = (world: World, proj: string, max = 1.5): number => runTicks(world, ticks(max), {}, () => live(world, proj).length === 0);
/** 오른쪽(+x)으로 걷는다 · 한 틱 굴러 한쪽으로 */
const RUN: Partial<InputFrame> = { mx: 1, my: 0 };
const dashRight = (world: World): void => {
  runTicks(world, 1, { dash: true, mx: 1, my: 0 });
};

describe('S4 정의', () => {
  it('재주 여섯이 설계서의 기운 · 피해 기운 · 재사용 · 열쇠 · 잠금으로 등록되어 있다', () => {
    const PLAN: Array<[string, string, string, number, string, string | undefined]> = [
      ['yeonnalligi', 'wind', 'wind', 0, 'yeonjul', undefined],
      ['geune', 'wind', 'wind', 0, 'sinbaram', 'ach.sijin'],
      ['jachigi', 'wind', 'wind', 6, 'saeudeung', 'ach.baramjabi'],
      ['yutnori', 'luck', 'phys', 8, 'pandon', undefined],
      ['jegichagi', 'luck', 'phys', 5, 'tikkeul', undefined],
      ['ssireum', 'luck', 'phys', 8, 'pungbibaksan', 'ach.bujeok'],
    ];
    for (const [id, suit, element, cd, key, unlock] of PLAN) {
      const d = Skills.get(id);
      expect(d.suit, id).toBe(suit);
      expect(d.element, id).toBe(element);
      expect(d.cooldown, id).toBe(cd);
      expect(d.awaken?.requires, id).toBe(key);
      expect(d.unlock, id).toBe(unlock);
      expect(d.icon.motif, id).toBe(id);
      expect(d.icon.tint, id).toBe(suit === 'wind' ? P.jade : P.gardenia);
      // 늘 켜진 재주는 cast 가 없고 update 가 돈다
      if (cd === 0) expect(d.update, id).toBeDefined();
      else expect(d.cast, id).toBeDefined();
    }
    const yeon = Allies.get('yeon');
    expect(yeon.rig).toBe('yeon');
    expect(yeon.radius).toBe(10);
    expect(yeon.life).toBe(60);
    expect(Projectiles.get('p.yeon').motion?.kind).toBe('linear');
    expect(Projectiles.get('p.yeon').look.shape).toBe('blade');
    for (const [id, air, shape] of [
      ['p.yut', 0.5, 'bone'],
      ['p.jegi', 0.4, 'feather'],
    ] as const) {
      const d = Projectiles.get(id);
      expect(d.motion, id).toEqual({ kind: 'lob', airtime: air });
      expect(d.ghost, id).toBe(true);
      expect(d.look.shape, id).toBe(shape);
      // 복 기운 재주의 탄도 찬 색이다. 치자색은 주울 것의 색이다
      expect(d.look.color, id).toBe(P.celadon);
    }
  });
});

// ── 연날리기 ────────────────────────────────────────────────────────────────
describe('연날리기', () => {
  it('1단계: 연이 줄 200 뒤에 끌려오고, 줄에 걸린 닭이 0.35초마다 2씩 베인다. 다가가면 줄이 느슨해진다', () => {
    const { world, player } = skillWorld();
    learn(player, 'yeonnalligi');
    // 얻자마자 밤손님 자리에서 뜬다
    expect(kites(world).length).toBe(1);
    const kite = longKite(world);
    expect(kite.life).toBe(Infinity);
    expect(kite.data.c).toBe(-1);
    runTicks(world, ticks(2), RUN);
    // 달리는 동안 지나온 길 뒤, 줄 길이만큼에 있다
    expect(Math.hypot(kite.x - player.x, kite.y - player.y)).toBeCloseTo(200, 0);
    expect(kite.x).toBeLessThan(player.x - 190);
    runTicks(world, ticks(0.6));
    // 줄 위의 닭 하나와 줄 옆(60)의 닭 하나
    const ang = Math.atan2(kite.y - player.y, kite.x - player.x);
    const mid = Math.hypot(kite.x - player.x, kite.y - player.y) / 2;
    const on = foe(world, 's4t.grunt', player.x + Math.cos(ang) * mid, player.y + Math.sin(ang) * mid);
    const off = foe(world, 's4t.grunt', player.x + Math.cos(ang) * mid, player.y + Math.sin(ang) * mid + 60);
    runTicks(world, ticks(1.1));
    expect(lost(on)).toBeCloseTo(6, 6);
    expect(lost(off)).toBe(0);
    // 연 쪽으로 걸어가면 줄이 느슨해지고 연은 제자리에 떠 있다
    const kx = kite.x;
    runTicks(world, ticks(0.4), { mx: -1, my: 0 });
    expect(kite.x).toBeCloseTo(kx, 6);
  });

  it('2단계: 줄에 걸린 닭은 발이 느려진다(30%, 1초)', () => {
    const { world, player } = skillWorld();
    learn(player, 'yeonnalligi', 2);
    runTicks(world, ticks(1.5), RUN);
    runTicks(world, ticks(0.5));
    const kite = longKite(world);
    const e = foe(world, 's4t.grunt', (player.x + kite.x) / 2, (player.y + kite.y) / 2);
    runTicks(world, ticks(0.35));
    expect(lost(e)).toBeGreaterThan(0);
    expect(e.statuses.slow?.power).toBeCloseTo(0.3, 6);
  });

  it('3단계: 우는 닭이 있으면 연이 그 머리 위로 가 쪼고, 사이의 닭을 줄이 벤다. 울음이 끊기면 돌아온다', () => {
    const { world, player } = skillWorld();
    learn(player, 'yeonnalligi', 3);
    const crier = spawnTestEnemy(world, 's4t.crier', 0, 300, { hpMul: 10 });
    const between = foe(world, 's4t.grunt', 0, 150);
    runTicks(world, ticks(5), undefined, () => crier.crow > 0);
    expect(crier.crow).toBeGreaterThan(0);
    const kite = longKite(world);
    runTicks(world, ticks(1.5), undefined, () => Math.hypot(kite.x - crier.x, kite.y - crier.y) < 20);
    expect(kite.data.c).toBe(crier.id);
    expect(Math.hypot(kite.x - crier.x, kite.y - crier.y)).toBeLessThan(20);
    const c0 = lost(crier);
    const b0 = lost(between);
    runTicks(world, ticks(0.71));
    // 쪼기 6 + 줄 끝 2 를 두 번
    expect(lost(crier) - c0).toBeCloseTo(16, 6);
    expect(lost(between) - b0).toBeCloseTo(4, 6);
    // 울음이 끊기면(쓰러지면) 제 줄 길이로 돌아온다
    kill(player, crier);
    runTicks(world, ticks(1));
    expect(kite.data.c).toBe(-1);
    expect(Math.hypot(kite.x - player.x, kite.y - player.y)).toBeLessThanOrEqual(200 + 1e-6);
  });

  it('4단계: 연이 둘 뜬다. 짧은 줄(130)의 연이 하나 더 벤다', () => {
    const { world, player } = skillWorld();
    learn(player, 'yeonnalligi', 4);
    // 단계가 오를 때는 훅이 없으니, 둘째 연은 재주가 0.25초마다 연을 세어 볼 때 뜬다
    runTicks(world, ticks(0.3));
    expect(kites(world).length).toBe(2);
    runTicks(world, ticks(2), RUN);
    const short = kites(world).find((a) => a.data.short === 1)!;
    expect(Math.hypot(short.x - player.x, short.y - player.y)).toBeCloseTo(130, 0);
    expect(Math.hypot(longKite(world).x - player.x, longKite(world).y - player.y)).toBeCloseTo(200, 0);
    runTicks(world, ticks(0.5));
    // 둘 다 지나온 길 뒤에 있으니, 손에서 가까운 닭은 줄 둘에 다 걸린다
    const e = foe(world, 's4t.grunt', player.x - 60, player.y);
    runTicks(world, ticks(0.36));
    // 줄 둘에 2 씩
    expect(lost(e)).toBeCloseTo(4, 6);
  });

  it('5단계: 회피하면 긴 줄 연이 곁의 닭에게 내리꽂힌다(피해 10). 3초에 한 번', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'yeonnalligi', 5);
    runTicks(world, ticks(1.5), RUN);
    runTicks(world, ticks(0.5));
    const kite = longKite(world);
    // 줄 밖, 연 둘레 120 에 닭 하나
    const e = foe(world, 's4t.grunt', kite.x, kite.y + 120);
    const ex = e.x;
    const ey = e.y;
    const rings = (): number => world.fx.filter((f) => f.kind === 'ring' && f.c === P.jade).length;
    const r0 = rings();
    dashRight(world);
    expect(kite.data.dv).toBeGreaterThan(0);
    // 0.12초 만에 닭 자리에 내리꽂힌다(그 뒤로는 줄이 다시 손 쪽으로 당긴다)
    const t0 = world.time;
    runTicks(world, ticks(0.3), {}, () => rings() > r0);
    expect(world.time - t0).toBeLessThan(0.15);
    expect(Math.hypot(kite.x - ex, kite.y - ey)).toBeLessThan(2);
    expect(lost(e)).toBeGreaterThanOrEqual(10 - 1e-6);
    expect(lost(e)).toBeLessThan(10 + 2 * 2 + 1e-6);
    expect(rings()).toBe(r0 + 1);
    // 3초 안에는 다시 내리꽂지 않는다
    runTicks(world, ticks(0.3));
    dashRight(world);
    expect(kite.data.dv ?? 0).toBe(0);
    expect(memOf<{ dive?: number }>(player, s.defId).dive).toBeGreaterThan(world.time + 2);
  });

  it('비기 「액막이연」: 열두 번 베면 줄을 끊고, 날아간 연이 닭을 꿰뚫으며 저주한다', () => {
    const { world, player } = skillWorld();
    learn(player, 'yeonnalligi', 5, true);
    runTicks(world, ticks(1.5), RUN);
    runTicks(world, ticks(0.5));
    // 손 가까이 줄 위에 닭 넷(줄 둘에 다 걸린다)
    for (let i = 0; i < 4; i++) foe(world, 's4t.grunt', player.x - 30 - 22 * i, player.y);
    // 연이 날아갈 쪽(겨눈 쪽 = 오른쪽)의 닭
    const ahead = foe(world, 's4t.grunt', player.x + 80, player.y);
    const ahead2 = foe(world, 's4t.grunt', player.x + 140, player.y);
    runTicks(world, ticks(2), {}, () => live(world, 'p.yeon').length > 0);
    const [shot] = live(world, 'p.yeon');
    expect(shot).toBeDefined();
    expect(shot!.pierce).toBeGreaterThanOrEqual(99);
    expect(said(world, '액막이.')).toBe(1);
    // 연은 밤손님 자리에서 다시 뜬다 · 센 것은 처음부터
    const kite = longKite(world);
    expect(Math.hypot(kite.x - player.x, kite.y - player.y)).toBeLessThan(1);
    expect(memOf<{ cut?: number }>(player, 'yeonnalligi').cut).toBe(0);
    runTicks(world, ticks(1.2));
    for (const e of [ahead, ahead2]) {
      expect(lost(e)).toBeGreaterThanOrEqual(20 - 1e-6);
      expect(e.statuses.curse?.power).toBeCloseTo(0.2, 6);
    }
  });
});

// ── 그네뛰기 ────────────────────────────────────────────────────────────────
describe('그네뛰기', () => {
  it('1단계: 회피한 길의 닭을 그네가 훑고(5) 0.5초 뒤 되돌아온다(5). 회피 뒤 1.5초 동안 15% 빨라진다', () => {
    const { world, player } = skillWorld();
    learn(player, 'geune');
    const path = foe(world, 's4t.grunt', 60, 0);
    const side = foe(world, 's4t.grunt', 60, 90);
    const speed = player.stats.get('moveSpeed');
    dashRight(world);
    runTicks(world, ticks(0.2), {}, () => player.dashT <= 0);
    expect(player.x).toBeGreaterThan(100);
    expect(lost(path)).toBeCloseTo(5, 6);
    // 가는 쪽으로 밀렸다
    expect(path.x).toBeGreaterThan(60);
    expect(player.stats.get('moveSpeed')).toBeCloseTo(speed * 1.15, 6);
    runTicks(world, ticks(0.45));
    expect(lost(path)).toBeCloseTo(5, 6);
    runTicks(world, ticks(0.1));
    expect(lost(path)).toBeCloseTo(10, 6);
    expect(lost(side)).toBe(0);
    runTicks(world, ticks(1.2));
    expect(player.stats.get('moveSpeed')).toBeCloseTo(speed, 6);
  });

  it('2단계: 거푸 구르면(3초 안) 그네가 높아진다: 피해 × 1.2. 쉬고 구르면 처음부터', () => {
    const { world, player } = skillWorld();
    learn(player, 'geune', 2);
    const b = foe(world, 's4t.grunt', 180, 0);
    dashRight(world);
    runTicks(world, ticks(0.25));
    expect(lost(b)).toBe(0);
    runTicks(world, ticks(0.5));
    dashRight(world);
    runTicks(world, ticks(0.2), {}, () => player.dashT <= 0);
    expect(lost(b)).toBeCloseTo(5 * 1.2, 6);
    expect(memOf<{ h?: number }>(player, 'geune').h).toBe(1);
    // 3초를 넘겨 쉬면 다시 0
    runTicks(world, ticks(3.5));
    dashRight(world);
    expect(memOf<{ h?: number }>(player, 'geune').h).toBe(0);
  });

  it('3단계: 그네가 닿는 끝(가던 쪽 30 앞)에서 방울을 찬다: 둘레 70 에 피해 6 · 기절 0.4초', () => {
    const { world, player } = skillWorld();
    learn(player, 'geune', 3);
    const e = foe(world, 's4t.grunt', 200, 0);
    const bells = (): number => world.fx.filter((f) => f.kind === 'sfx' && f.str === 'bangul').length;
    dashRight(world);
    runTicks(world, ticks(0.2), {}, () => player.dashT <= 0);
    expect(lost(e)).toBeCloseTo(6, 6);
    expect(stunT(e)).toBeCloseTo(0.4, 1);
    expect(bells()).toBe(1);
  });

  it('4단계: 되돌아오는 그네가 닭을 처음 자리 쪽으로 끌고 가며 느리게 한다', () => {
    const { world, player } = skillWorld();
    learn(player, 'geune', 4);
    // 3단계 방울(가던 쪽 끝 150 둘레 70)에 닿지 않는 자리
    const e = foe(world, 's4t.grunt', 40, 0);
    dashRight(world);
    runTicks(world, ticks(0.2), {}, () => player.dashT <= 0);
    runTicks(world, ticks(0.45));
    const x0 = e.x;
    expect(x0).toBeGreaterThan(40);
    expect(e.statuses.slow?.t ?? 0).toBe(0);
    runTicks(world, ticks(0.6));
    // 넉백 320: 무게 1 이면 40 쯤 끌려온다
    expect(x0 - e.x).toBeGreaterThan(30);
    expect(e.statuses.slow?.power).toBeCloseTo(0.3, 6);
  });

  it('5단계: 회피가 한 번 는다', () => {
    const { world, player } = skillWorld();
    const before = player.dashMax;
    learn(player, 'geune', 5);
    runTicks(world, 2);
    expect(player.dashMax).toBe(before + 1);
  });

  it('비기 「쌍그네」: 0.9초 뒤 같은 길을 한 벌 더(피해 × 0.7)', () => {
    const { world, player } = skillWorld();
    learn(player, 'geune', 5, true);
    const e = foe(world, 's4t.grunt', 60, 0);
    dashRight(world);
    runTicks(world, ticks(0.2), {}, () => player.dashT <= 0);
    // 밤손님은 회피한 뒤 다른 데로 간다
    runTicks(world, ticks(0.85), { mx: 0, my: 1 });
    expect(lost(e)).toBeCloseTo(10, 6);
    runTicks(world, ticks(0.1));
    expect(lost(e)).toBeCloseTo(10 + 3.5, 6);
    runTicks(world, ticks(0.5));
    expect(lost(e)).toBeCloseTo(10 + 7, 6);
  });
});

// ── 자치기 ──────────────────────────────────────────────────────────────────
describe('자치기', () => {
  it('1단계: 곁의 닭을 띄워(기절 0.6초) 겨눈 쪽으로 쳐 보낸다. 길의 닭은 10, 떨어진 닭은 6 + 자 수', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'jachigi');
    // 130 안에 닭이 없으면 0.4초 뒤에 다시 본다
    const far = foe(world, 's4t.grunt', -400, 0);
    cast(world, s);
    expect(s.cd).toBeCloseTo(0.4, 6);
    kill(player, far);
    const t = foe(world, 's4t.grunt', 80, 0);
    const path = foe(world, 's4t.grunt', 230, 0);
    cast(world, s);
    expect(stunT(t)).toBeCloseTo(0.6, 1);
    expect(lost(t)).toBe(0);
    runTicks(world, ticks(0.3));
    expect(lost(path)).toBeCloseTo(10, 6);
    expect(lost(t)).toBeCloseTo(10, 6);
    runTicks(world, ticks(0.6), {}, () => saidLike(world, /자\.$/).length > 0);
    const [line] = saidLike(world, /자\.$/);
    const ja = Math.round((t.x - 80) / 20);
    // 무게 1 인 닭은 200 쯤 간다
    expect(t.x - 80).toBeGreaterThan(170);
    expect(line).toBe(`${ja}자.`);
    expect(lost(t)).toBeCloseTo(10 + 6 + Math.min(20, ja), 6);
  });

  it('2단계: 떨어진 자리 둘레 60 을 친다(피해 10)', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'jachigi', 2);
    const t = foe(world, 's4t.grunt', 80, 0);
    const near = foe(world, 's4t.grunt', 290, 45);
    cast(world, s);
    runTicks(world, ticks(1), {}, () => saidLike(world, /자\.$/).length > 0);
    expect(Math.hypot(near.x - t.x, near.y - t.y)).toBeLessThan(72);
    expect(lost(near)).toBeCloseTo(10, 6);
  });

  it('3단계: 공중에서 한 번 더 친다. 더 멀리 가고 자 수가 곱절이다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'jachigi', 3);
    const t = foe(world, 's4t.grunt', 80, 0);
    cast(world, s);
    runTicks(world, ticks(1), {}, () => saidLike(world, /자\.$/).length > 0);
    const [line] = saidLike(world, /자\.$/);
    const ja = Math.round((t.x - 80) / 20) * 2;
    expect(t.x - 80).toBeGreaterThan(260);
    expect(line).toBe(`${ja}자.`);
    // 길(10) + 떨어짐(6 + 자 수, 30 까지) + 2단계 둘레 60(10, 떨어진 닭도 그 안에 있다)
    expect(lost(t)).toBeCloseTo(10 + 6 + Math.min(30, ja) + 10, 6);
  });

  it('4단계: 벽에 박힌 닭은 피해 15 에 1.5초 기절한다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'jachigi', 4);
    const wall = world.arena.w / 2;
    runTicks(world, ticks(8), RUN, () => player.x >= wall - 230);
    runTicks(world, ticks(0.6));
    const t = foe(world, 's4t.grunt', player.x + 110, player.y);
    cast(world, s);
    runTicks(world, ticks(1), {}, () => saidLike(world, /자\.$/).length > 0);
    expect(t.x).toBeGreaterThan(wall - 14);
    expect(stunT(t)).toBeCloseTo(1.5, 1);
    expect(world.fx.some((f) => f.kind === 'sfx' && f.str === 'wall_hit')).toBe(true);
    // 박히지 않은 닭은 기절하지 않는다
    const { world: w2, player: p2 } = skillWorld();
    const s2 = learn(p2, 'jachigi', 4);
    const free = foe(w2, 's4t.grunt', 80, 0);
    cast(w2, s2);
    runTicks(w2, ticks(1), {}, () => saidLike(w2, /자\.$/).length > 0);
    expect(stunT(free)).toBe(0);
  });

  it('5단계: 둘을 한꺼번에 띄워 친다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'jachigi', 5);
    const a = foe(world, 's4t.grunt', 60, 40);
    const b = foe(world, 's4t.grunt', 70, -50);
    const c = foe(world, 's4t.grunt', 120, 0);
    cast(world, s);
    expect(stunT(a)).toBeGreaterThan(0.5);
    expect(stunT(b)).toBeGreaterThan(0.5);
    expect(stunT(c)).toBe(0);
  });

  it('비기 「메뚜기」: 떨어진 닭이 가까운 다른 닭 쪽으로 두 번 더 튀어 간다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'jachigi', 5, true);
    const t = foe(world, 's4t.grunt', 80, 0);
    const other = foe(world, 's4t.grunt', 420, 200);
    cast(world, s);
    runTicks(world, ticks(3));
    expect(saidLike(world, /자\.$/).length).toBe(3);
    // 튀어 간 쪽은 다른 닭 쪽이다
    expect(t.y).toBeGreaterThan(40);
    expect(lost(other)).toBeGreaterThan(0);
  });
});

// ── 윷놀이 ──────────────────────────────────────────────────────────────────
const YUT_DMG = [10, 16, 24, 36, 50, 1];
const YUT_NAME = ['도.', '개.', '걸.', '윷.', '모.', '빽도.'];

/** 윷놀이의 손잡이로 끗을 실은 가락 하나를 (x, y) 에 던진다 */
function throwFace(player: Player, face: number, x: number, y: number): void {
  const pl = player;
  skillCtx(player, 'yutnori').shoot({ proj: 'p.yut', x: pl.x, y: pl.y, angle: Math.atan2(y - pl.y, x - pl.x), speed: 0, damage: 0, tx: x, ty: y, args: [face] });
}

describe('윷놀이', () => {
  it('1단계: 닭이 가장 많은 곳에 윷가락 넷을 던진다. 끗을 실은 한 가락이 떨어지며 그 끗만큼 터지고 끗 이름을 말한다', () => {
    for (const seed of [3, 7, 11, 19]) {
      const { world, player } = skillWorld(seed);
      const s = learn(player, 'yutnori');
      // 300 거리 · 혼자인 닭과 둘이 붙은 무리: 무리 쪽으로 던진다
      foe(world, 's4t.grunt', -200, 0);
      const a = foe(world, 's4t.grunt', 200, 100);
      foe(world, 's4t.grunt', 230, 110);
      cast(world, s);
      const sticks = live(world, 'p.yut');
      expect(sticks.length).toBe(4);
      const carriers = sticks.filter((p) => (p.args[0] ?? -1) >= 0);
      expect(carriers.length).toBe(1);
      const face = carriers[0]!.args[0]!;
      for (const p of sticks) expect(Math.hypot(p.tx - 200, p.ty - 100)).toBeLessThan(40);
      runTicks(world, ticks(0.5));
      expect(said(world, YUT_NAME[face]!)).toBe(1);
      expect(lost(a)).toBeCloseTo(YUT_DMG[face]!, 6);
      expect(skillCtx(player, 'yutnori').counter('kan')).toBe([1, 2, 3, 4, 5, -1][face]);
    }
  });

  it('윷 · 모는 곧바로 한 번 더 던진다(내리 세 번까지). 빽도는 한 걸음 물리고, 다음 윷이 일찍 오며 반드시 모다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'yutnori');
    const e = foe(world, 's4t.grunt', 150, 0);
    // 빽도 뒤에는 반드시 모: 모가 떨어지면 다음 윷이 곧바로 나간다
    memOf<{ force?: boolean }>(player, 'yutnori').force = true;
    cast(world, s);
    const carrier = live(world, 'p.yut').find((p) => (p.args[0] ?? -1) >= 0)!;
    expect(carrier.args[0]).toBe(4);
    expect(memOf<{ force?: boolean }>(player, 'yutnori').force).toBe(false);
    runTicks(world, ticks(0.5));
    expect(lost(e)).toBeCloseTo(50, 6);
    expect(said(world, '모.')).toBe(1);
    runTicks(world, 2);
    expect(live(world, 'p.yut').length).toBe(4);
    expect(memOf<{ chain?: number }>(player, 'yutnori').chain).toBe(2);

    // 내리 두 번째의 모는 한 번 더, 내리 세 번째의 모는 거기서 끝
    const { world: w2, player: p2 } = skillWorld();
    const s2 = learn(p2, 'yutnori');
    const e2 = foe(w2, 's4t.grunt', 150, 0);
    const m2 = memOf<{ chain?: number; pend?: boolean }>(p2, 'yutnori');
    m2.chain = 2;
    s2.cd = 5;
    throwFace(p2, 4, e2.x, e2.y);
    land(w2, 'p.yut');
    expect(s2.cd).toBeLessThan(0.1);
    expect(m2.pend).toBe(true);
    const { world: w3, player: p3 } = skillWorld();
    const s3 = learn(p3, 'yutnori');
    const e3 = foe(w3, 's4t.grunt', 150, 0);
    memOf<{ chain?: number }>(p3, 'yutnori').chain = 3;
    s3.cd = 5;
    throwFace(p3, 4, e3.x, e3.y);
    land(w3, 'p.yut');
    expect(s3.cd).toBeGreaterThan(4);

    // 빽도: 피해 1, 한 걸음 물러난다. 재사용의 절반(4초)을 돌려받고 다음은 모
    const { world: w4, player: p4 } = skillWorld();
    const s4 = learn(p4, 'yutnori');
    const e4 = foe(w4, 's4t.grunt', 150, 0);
    s4.cd = 8;
    const x0 = e4.x;
    throwFace(p4, 5, e4.x, e4.y);
    land(w4, 'p.yut');
    expect(lost(e4)).toBeCloseTo(1, 6);
    expect(s4.cd).toBeCloseTo(8 - 0.5 - 4, 1);
    expect(said(w4, '빽도.')).toBe(1);
    expect(memOf<{ force?: boolean }>(p4, 'yutnori').force).toBe(true);
    runTicks(w4, ticks(0.3));
    expect(Math.abs(e4.x - x0)).toBeGreaterThan(15);
  });

  it('2단계: 닭을 잡으면 다음 윷이 3초 빨리 온다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'yutnori', 2);
    const weak = foe(world, 's4t.grunt', 150, 0, 0.05);
    s.cd = 6;
    throwFace(player, 0, weak.x, weak.y);
    land(world, 'p.yut');
    expect(weak.dead).toBe(true);
    expect(s.cd).toBeCloseTo(6 - 0.5 - 3, 1);
    // 못 잡으면 그대로
    const tough = foe(world, 's4t.grunt', 150, 0);
    s.cd = 6;
    throwFace(player, 0, tough.x, tough.y);
    land(world, 'p.yut');
    expect(s.cd).toBeCloseTo(6 - 0.5, 1);
  });

  it('3단계: 스무 칸을 가면 한 동 난다(엽전 3). 넘은 동은 다시 세지 않는다', () => {
    const { world, player } = skillWorld();
    // 손으로만 던진다(재주가 제 차례에 던지지 않게)
    learn(player, 'yutnori', 3).cd = 99;
    const e = foe(world, 's4t.grunt', 150, 0);
    const ctx = skillCtx(player, 'yutnori');
    const kanGauge = (): number | undefined => Object.entries(player.gauges).find(([k]) => k.endsWith('#kan'))?.[1].value;
    // 첫 윷이 빽도면 칸이 0 아래로 간다: 막대는 비어 있다(한 동까지 스무 칸 넘게 남았다)
    throwFace(player, 5, e.x, e.y);
    land(world, 'p.yut');
    expect(ctx.counter('kan')).toBe(-1);
    expect(kanGauge()).toBe(0);
    ctx.counter('kan', 19);
    const coins = player.coins;
    throwFace(player, 2, e.x, e.y);
    land(world, 'p.yut');
    expect(ctx.counter('kan')).toBe(21);
    expect(player.coins).toBe(coins + 3);
    expect(said(world, '한 동.')).toBe(1);
    // HUD 막대: 한 동까지 남은 칸
    const gauge = Object.entries(player.gauges).find(([k]) => k.endsWith('#kan'))?.[1];
    expect(gauge?.value).toBe(1);
    expect(gauge?.max).toBe(20);
    // 빽도로 물러났다가 다시 넘어도 같은 동이다
    throwFace(player, 5, e.x, e.y);
    land(world, 'p.yut');
    throwFace(player, 0, e.x, e.y);
    land(world, 'p.yut');
    expect(ctx.counter('kan')).toBe(21);
    expect(player.coins).toBe(coins + 3);
  });

  it('4단계: 윷이나 모가 둘에 한 번꼴로 나온다', () => {
    const count = (level: number): number => {
      const { world, player } = skillWorld();
      const s = learn(player, 'yutnori', level);
      foe(world, 's4t.grunt', 150, 0);
      const def = Skills.get('yutnori');
      const ctx = skillCtx(player, 'yutnori');
      let hot = 0;
      for (let i = 0; i < 400; i++) {
        def.cast!(ctx);
        const shots = world.projectiles as unknown as Array<{ defId: string; args: number[]; dead: boolean }>;
        const carrier = shots.find((p) => p.defId === 'p.yut' && !p.dead && (p.args[0] ?? -1) >= 0)!;
        if (carrier.args[0] === 3 || carrier.args[0] === 4) hot++;
        for (const p of shots) p.dead = true;
        world.projectiles.length = 0;
      }
      expect(s.level).toBe(level);
      return hot;
    };
    const lo = count(1);
    const hi = count(4);
    // 1단계 2/16 = 12.5% · 4단계 16/30 ≈ 53%
    expect(lo / 400).toBeGreaterThan(0.07);
    expect(lo / 400).toBeLessThan(0.18);
    expect(hi / 400).toBeGreaterThan(0.45);
    expect(hi / 400).toBeLessThan(0.61);
    expect(hi).toBeGreaterThan(lo * 3);
  });

  it('5단계: 걸 위로는 맞은 닭이 넘어진다(0.8초)', () => {
    const { world, player } = skillWorld();
    learn(player, 'yutnori', 5).cd = 99;
    const e = foe(world, 's4t.grunt', 150, 0);
    throwFace(player, 1, e.x, e.y);
    land(world, 'p.yut');
    expect(stunT(e)).toBe(0);
    throwFace(player, 2, e.x, e.y);
    land(world, 'p.yut');
    expect(stunT(e)).toBeCloseTo(0.8, 1);
  });

  it('비기 「넉동내기」: 잡으면 한 번 더 던지고, 대장닭을 잡으면 다음은 모', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'yutnori', 5, true);
    const flock = spawnTestFlock(world, [{ enemy: 's4t.grunt', count: 3 }], 200, 0);
    for (const e of flock) holdStill(e);
    const lead = flock.find((e) => e.leader)!;
    expect(lead).toBeDefined();
    playerCtx(player).hit(lead, { damage: lead.hp - 4, raw: true });
    s.cd = 6;
    throwFace(player, 0, lead.x, lead.y);
    land(world, 'p.yut');
    expect(lead.dead).toBe(true);
    // 3초 당김 대신 통째로 돌려받는다
    expect(s.cd).toBeLessThan(0.1);
    expect(memOf<{ force?: boolean }>(player, 'yutnori').force).toBe(true);
  });
});

// ── 제기차기 ────────────────────────────────────────────────────────────────
describe('제기차기', () => {
  it('1단계: 제기가 닭 머리를 건너다니며 찰 때마다 세진다(5 · +1.5). 다섯 번 다 차면 엽전 1', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'jegichagi');
    // 300 안에 닭이 없으면 0.5초 뒤에 다시 본다
    const far = foe(world, 's4t.grunt', 0, 420);
    cast(world, s);
    expect(s.cd).toBeCloseTo(0.5, 6);
    kill(player, far);
    const a = foe(world, 's4t.grunt', 150, 0);
    const b = foe(world, 's4t.grunt', 150, 100);
    const coins = player.coins;
    cast(world, s);
    expect(live(world, 'p.jegi')[0]!.args).toEqual([1, 5]);
    runTicks(world, ticks(2.3));
    // a 는 1 · 3 · 5 번째, b 는 2 · 4 번째 발
    expect(lost(a)).toBeCloseTo(5 + 8 + 11, 6);
    expect(lost(b)).toBeCloseTo(6.5 + 9.5, 6);
    for (const k of ['1', '2', '3', '4', '5']) expect(said(world, k), k).toBe(1);
    expect(said(world, '6')).toBe(0);
    expect(player.coins).toBe(coins + 1);
    expect(live(world, 'p.jegi').length).toBe(0);
  });

  it('땅에 닿으면(못 맞으면) 끝이다. 엽전은 없다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'jegichagi');
    const a = foe(world, 's4t.grunt', 200, 0);
    foe(world, 's4t.grunt', 200, 120);
    cast(world, s);
    // 제기가 떨어지기 전에 쓰러졌다
    kill(player, a);
    const coins = player.coins;
    runTicks(world, ticks(0.45));
    expect(live(world, 'p.jegi').length).toBe(0);
    expect(said(world, '1')).toBe(0);
    expect(player.coins).toBe(coins);
  });

  it('2단계: 일곱 번까지 차고 260 까지 건너간다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'jegichagi', 2);
    const a = foe(world, 's4t.grunt', 150, -120);
    const b = foe(world, 's4t.grunt', 150, 120);
    const coins = player.coins;
    cast(world, s);
    expect(live(world, 'p.jegi')[0]!.args).toEqual([1, 7]);
    runTicks(world, ticks(3.1));
    expect(said(world, '7')).toBe(1);
    expect(player.coins).toBe(coins + 1);
    // 240 떨어진 둘 사이를 건너다녔다
    expect(lost(a)).toBeGreaterThan(0);
    expect(lost(b)).toBeGreaterThan(0);
  });

  it('3단계: 내 곁(110)에 떨어지면 받아서 320 안의 닭에게 같은 발로 다시 찬다', () => {
    const { world, player } = skillWorld();
    learn(player, 'jegichagi', 3);
    const e = foe(world, 's4t.grunt', 250, 0);
    const pl = player;
    skillCtx(player, 'jegichagi').shoot({ proj: 'p.jegi', x: pl.x, y: pl.y, angle: 0, speed: 0, damage: 0, tx: 60, ty: 0, args: [3, 7] });
    runTicks(world, ticks(0.41));
    const again = live(world, 'p.jegi');
    expect(again.length).toBe(1);
    expect(again[0]!.args[0]).toBe(3);
    runTicks(world, ticks(0.41));
    expect(lost(e)).toBeCloseTo(5 + 1.5 * 2, 6);
  });

  it('4단계: 한도째 발이 맞으면 세게 차서 둘레 64 가 터진다(18)', () => {
    const { world, player } = skillWorld();
    learn(player, 'jegichagi', 4);
    const a = foe(world, 's4t.grunt', 150, 0);
    const by = foe(world, 's4t.grunt', 200, 0);
    const pl = player;
    skillCtx(player, 'jegichagi').shoot({ proj: 'p.jegi', x: pl.x, y: pl.y, angle: 0, speed: 0, damage: 0, tx: a.x, ty: a.y, args: [7, 7] });
    runTicks(world, ticks(0.41));
    expect(lost(a)).toBeCloseTo(5 + 1.5 * 6 + 18, 6);
    expect(lost(by)).toBeCloseTo(18, 6);
  });

  it('5단계: 아홉 번까지 찬다. 다 차면 엽전이 둘', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'jegichagi', 5);
    const a = foe(world, 's4t.grunt', 150, 0);
    cast(world, s);
    expect(live(world, 'p.jegi')[0]!.args).toEqual([1, 9]);
    land(world, 'p.jegi', 6);
    const coins = player.coins;
    const pl = player;
    skillCtx(player, 'jegichagi').shoot({ proj: 'p.jegi', x: pl.x, y: pl.y, angle: 0, speed: 0, damage: 0, tx: a.x, ty: a.y, args: [9, 9] });
    runTicks(world, ticks(0.41));
    expect(player.coins).toBe(coins + 2);
  });

  it('비기 「헐랭이」: 열두 번까지 찬다. 다섯째 발마다 엽전(길목마다 8닢까지), 열두째 발이 가장 세다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'jegichagi', 5, true);
    const a = foe(world, 's4t.grunt', 150, 0, 100);
    cast(world, s);
    expect(live(world, 'p.jegi')[0]!.args).toEqual([1, 12]);
    // 이제부터는 손으로만 찬다(재주가 제 차례에 새 제기를 내지 않게)
    s.cd = 99;
    land(world, 'p.jegi', 15);
    expect(said(world, '12')).toBe(1);
    expect(said(world, '13')).toBe(0);
    const ctx = skillCtx(player, 'jegichagi');
    const kick = (k: number): void => {
      ctx.shoot({ proj: 'p.jegi', x: player.x, y: player.y, angle: 0, speed: 0, damage: 0, tx: a.x, ty: a.y, args: [k, 12] });
      runTicks(world, ticks(0.41));
      for (const p of live(world, 'p.jegi')) p.dead = true;
    };
    // 열째 발: 피해 5 + 1.5 × 9 = 18.5. 다섯째 발마다라 엽전 1
    const m = memOf<{ coins?: number }>(player, 'jegichagi');
    m.coins = 0;
    let hp = a.hp;
    let coins = player.coins;
    kick(10);
    expect(hp - a.hp).toBeCloseTo(18.5, 6);
    expect(player.coins).toBe(coins + 1);
    // 열두째 발(한도): 5 + 1.5 × 11 = 21.5 에 4단계의 터짐 18, 5단계라 다 찬 엽전 둘
    hp = a.hp;
    coins = player.coins;
    kick(12);
    expect(hp - a.hp).toBeCloseTo(21.5 + 18, 6);
    expect(player.coins).toBe(coins + 2);
    // 길목에 8닢을 채웠으면 더 주지 않는다
    m.coins = 8;
    coins = player.coins;
    kick(10);
    expect(player.coins).toBe(coins);
    // 아홉째 발마다 4단계의 터짐
    hp = a.hp;
    kick(9);
    expect(hp - a.hp).toBeCloseTo(5 + 1.5 * 8 + 18, 6);
  });
});

// ── 씨름 ────────────────────────────────────────────────────────────────────
describe('씨름', () => {
  it('1단계: 곁의 가장 큰 닭을 잡아(0.9초) 닭 떼 쪽으로 메친다. 떨어진 자리 둘레 70 에 8 + 던진 닭 체력의 10%', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'ssireum');
    // 150 안에 들 닭이 없으면 0.5초 뒤에 다시 본다
    const far = foe(world, 's4t.grunt', 0, -400);
    cast(world, s);
    expect(s.cd).toBeCloseTo(0.5, 6);
    kill(player, far);
    // 크기는 최대 체력으로 잰다: 큰 닭 300, 작은 닭 100
    const big = foe(world, 's4t.heavy', 100, 0, 1);
    const small = foe(world, 's4t.grunt', 60, -60, 1);
    const crowd = [foe(world, 's4t.grunt', 100, 220), foe(world, 's4t.grunt', 130, 230), foe(world, 's4t.grunt', 75, 235)];
    cast(world, s);
    expect(stunT(big)).toBeCloseTo(0.9, 1);
    expect(stunT(small)).toBe(0);
    runTicks(world, ticks(0.35));
    // 메쳤다: 무리 쪽으로 날아간다
    runTicks(world, ticks(0.46));
    expect(Math.hypot(big.x - 100, big.y - 220)).toBeLessThan(40);
    const dmg = 8 + 0.1 * 300;
    for (const e of crowd) expect(lost(e)).toBeCloseTo(dmg, 6);
    expect(lost(big)).toBeCloseTo(dmg, 6);
    expect(stunT(big)).toBeCloseTo(0.8, 1);
    expect(lost(small)).toBe(0);
  });

  it('정예 · 우두머리는 못 든다: 들배지기로 그 자리에 넘어뜨린다(16, 기절 0.5초)', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'ssireum');
    const el = foe(world, 's4t.elite', 100, 0);
    const x0 = el.x;
    cast(world, s);
    expect(lost(el)).toBeCloseTo(16, 6);
    expect(stunT(el)).toBeCloseTo(0.5, 1);
    runTicks(world, ticks(1));
    expect(el.x).toBeCloseTo(x0, 0);
  });

  it('2단계: 던진 닭이 날아가는 길의 닭도 친다(8)', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'ssireum', 2);
    foe(world, 's4t.heavy', 100, 0, 1);
    const mid = foe(world, 's4t.grunt', 100, 110, 1);
    foe(world, 's4t.grunt', 100, 220);
    foe(world, 's4t.grunt', 130, 230);
    cast(world, s);
    runTicks(world, ticks(0.37));
    expect(lost(mid)).toBeCloseTo(8, 6);
  });

  it('3단계: 세 판을 내리 이기면 엽전 4(황소). 지면 처음부터', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'ssireum', 3);
    const m = memOf<{ wins?: number }>(player, 'ssireum');
    foe(world, 's4t.heavy', 100, 0, 1);
    foe(world, 's4t.grunt', 100, 220, 0.2);
    foe(world, 's4t.grunt', 130, 230, 0.2);
    m.wins = 2;
    const coins = player.coins;
    cast(world, s);
    runTicks(world, ticks(0.85));
    expect(player.coins).toBe(coins + 4);
    expect(said(world, '황소.')).toBe(1);
    expect(m.wins).toBe(0);
    // 아무도 쓰러뜨리지 못한 판은 진 판이다
    const { world: w2, player: p2 } = skillWorld();
    const s2 = learn(p2, 'ssireum', 3);
    const m2 = memOf<{ wins?: number }>(p2, 'ssireum');
    foe(w2, 's4t.heavy', 100, 0, 1);
    foe(w2, 's4t.grunt', 100, 220);
    foe(w2, 's4t.grunt', 130, 230);
    m2.wins = 2;
    cast(w2, s2);
    runTicks(w2, ticks(0.85));
    expect(m2.wins).toBe(0);
    expect(said(w2, '황소.')).toBe(0);
  });

  it('4단계: 대장닭을 메치면 둘레 260 의 무리가 1초 넋을 놓는다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'ssireum', 4);
    const flock = spawnTestFlock(
      world,
      [
        { enemy: 's4t.heavy', count: 1 },
        { enemy: 's4t.grunt', count: 3 },
      ],
      100,
      0,
    );
    for (const e of flock) holdStill(e);
    const lead = flock.find((e) => e.leader)!;
    expect(lead.defId).toBe('s4t.heavy');
    const mates = flock.filter((e) => e !== lead);
    cast(world, s);
    for (const e of mates) expect(stunT(e)).toBe(0);
    runTicks(world, ticks(0.35));
    for (const e of mates) expect(stunT(e)).toBeGreaterThan(0.9);
  });

  it('5단계: 0.5초 뒤 곁의 다음으로 큰 닭을 한 번 더 메친다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'ssireum', 5);
    const big = foe(world, 's4t.heavy', 100, 0, 1);
    const next = foe(world, 's4t.grunt', -90, 40, 1);
    // 둘 다 메쳐 보낼 무리(잡을 거리 150 밖)
    for (const [x, y] of [[0, 280], [30, 290], [-30, 290]] as const) foe(world, 's4t.grunt', x, y);
    cast(world, s);
    expect(stunT(big)).toBeGreaterThan(0.8);
    expect(stunT(next)).toBe(0);
    runTicks(world, ticks(0.5));
    expect(stunT(next)).toBeCloseTo(0.9, 1);
    const x0 = next.x;
    const y0 = next.y;
    runTicks(world, ticks(0.9));
    expect(Math.hypot(next.x - x0, next.y - y0)).toBeGreaterThan(150);
    expect(Math.hypot(next.x, next.y - 285)).toBeLessThan(60);
  });

  it('비기 「되치기」: 맞으면 때린 닭을 그 자리에서 메친다(무적 0.3초). 3초에 한 번', () => {
    const { world, player } = skillWorld();
    learn(player, 'ssireum', 5, true);
    const hitter = foe(world, 's4t.grunt', 50, 0);
    const other = foe(world, 's4t.grunt', -60, 30);
    world.targets = 0;
    const s = player.skills.find((k) => k.defId === 'ssireum')!;
    s.cd = 99;
    // 길목 첫 무적이 지났다고 친다
    player.iframes = 0;
    const x0 = hitter.x;
    enemyCtx(world).hurtPlayersIn(hitter, player.x, player.y, 40, 3);
    expect(stunT(hitter)).toBeCloseTo(0.9, 1);
    expect(stunT(other)).toBe(0);
    expect(player.iframes).toBeGreaterThanOrEqual(0.3);
    runTicks(world, ticks(0.3));
    expect(Math.abs(hitter.x - x0)).toBeGreaterThan(60);
    // 3초 안에 또 맞으면 되치지 않는다
    runTicks(world, ticks(0.4));
    enemyCtx(world).hurtPlayersIn(other, player.x, player.y, 80, 3);
    expect(stunT(other)).toBe(0);
  });
});

// ── 진짜 싸움: 연출가가 내보내는 닭 떼 · 봇 · 기준 연장(새총)과 기준 재주(쥐불놀이) ─────────────
interface Brawl {
  /** 출처마다 넣은 피해 · 쓰러뜨린 수 · 재주가 준 엽전 */
  dealt: Record<string, number>;
  kills: Record<string, number>;
  coins: Record<string, number>;
  seen: Set<string>;
  says: string[];
  /** 제기가 이어 찬 가장 큰 수 */
  kick: number;
  digest: string;
}

function brawl(skills: Array<[string, string]>, seconds: number, seed = 11): Brawl {
  for (const k of Object.keys(dealt)) delete dealt[k];
  // 족제비: 새총과 쥐불놀이를 그대로 든다
  const { world, player, log } = makeTestWorld({ seed, idle: false, props: true, spec: { objective: 'survive', budget: 40, hpMul: 1.5 } });
  expect(player.skills.map((s) => s.defId)).toContain('jwibulnori');
  for (const [id, key] of skills) {
    expect(giveSkill(player, id)).toBe(true);
    for (let i = 1; i < 5; i++) upgradeSkill(player, id);
    giveCard(player, key);
    expect(awakenSkill(player, id)).toBe(true);
  }
  giveCard(player, 's4t.meter');
  const out: Brawl = { dealt, kills: {}, coins: {}, seen: new Set(), says: [], kick: 0, digest: '' };
  // 재주가 준 엽전만 센다(닭이 떨군 엽전과 패의 엽전은 빼고)
  const b = sim(player).build;
  b.skillDefs.forEach((d, i) => {
    const c = b.skillCtx[i]!;
    const pay = c.addCoins.bind(c);
    (c as { addCoins: (n: number) => void }).addCoins = (n) => {
      out.coins[d.id] = (out.coins[d.id] ?? 0) + n;
      pay(n);
    };
  });
  const frames: Array<InputFrame | null> = [];
  for (let i = 0; i < ticks(seconds); i++) {
    botInputs(world, frames, 1);
    world.step(frames);
    // 쓰러지지 않게 체력만 채운다(무적은 주지 않는다: 맞는 훅이 돌아야 한다)
    if (player.hp < player.maxHp * 0.5) player.hp = player.maxHp;
    for (const p of world.projectiles) if (!p.dead && p.team === 0) out.seen.add(p.defId);
    for (const a of world.allies) if (!a.dead) out.seen.add(`ally:${a.defId}`);
    for (const f of world.fx) {
      if (f.kind !== 'text' || f.str === undefined) continue;
      if (/^[0-9]+$/.test(f.str)) out.kick = Math.max(out.kick, Number(f.str));
      else out.says.push(f.str);
    }
    world.fx.length = 0;
    for (const e of world.enemies) expect(Number.isFinite(e.x) && Number.isFinite(e.y) && Number.isFinite(e.hp)).toBe(true);
  }
  for (const k of log.kills) {
    const id = k.source.kind === 'skill' ? k.source.id : k.source.kind;
    out.kills[id] = (out.kills[id] ?? 0) + 1;
  }
  out.digest = [world.tick, log.kills.length, Math.round(player.x), Math.round(player.y), Math.round(dealt.yeonnalligi ?? 0), Math.round(dealt.yutnori ?? 0)].join('/');
  return out;
}

describe('진짜 싸움에서', () => {
  it('바람 셋(비기)이 새총 · 쥐불놀이와 함께 닭 떼를 친다: 연줄이 베고, 연을 날려 보내고, 자치기가 쳐 보낸다', () => {
    const a = brawl(
      [
        ['yeonnalligi', 'yeonjul'],
        ['geune', 'sinbaram'],
        ['jachigi', 'saeudeung'],
      ],
      40,
    );
    for (const id of ['yeonnalligi', 'jachigi', 'jwibulnori', 'saechong']) expect(a.dealt[id] ?? 0, id).toBeGreaterThan(0);
    for (const id of ['yeonnalligi', 'jachigi']) expect(a.kills[id] ?? 0, id).toBeGreaterThan(0);
    expect(a.seen.has('ally:yeon')).toBe(true);
    expect(a.seen.has('p.yeon')).toBe(true);
    expect(a.seen.has('p.firecan')).toBe(true);
    expect(a.says).toContain('액막이.');
    expect(a.says.some((s) => /^[0-9]+자\.$/.test(s))).toBe(true);
    // 같은 씨앗이면 같은 판이다
    const again = brawl(
      [
        ['yeonnalligi', 'yeonjul'],
        ['geune', 'sinbaram'],
        ['jachigi', 'saeudeung'],
      ],
      40,
    );
    expect(again.digest).toBe(a.digest);
  });

  it('복 셋(비기)이 새총 · 쥐불놀이와 함께 닭 떼를 친다: 윷이 터지고, 제기가 건너다니고, 씨름이 메친다. 엽전이 나온다', () => {
    const a = brawl(
      [
        ['yutnori', 'pandon'],
        ['jegichagi', 'tikkeul'],
        ['ssireum', 'pungbibaksan'],
      ],
      40,
      // 씨앗 6: 4단계 윷 · 모가 둘에 하나꼴이 된 뒤(3차 저울) 씨앗 5 에서는 윷이 떼를 먼저 쓸어 제기가 잡을 닭이 남지 않았다
      6,
    );
    for (const id of ['yutnori', 'jegichagi', 'ssireum', 'saechong']) expect(a.dealt[id] ?? 0, id).toBeGreaterThan(0);
    for (const id of ['yutnori', 'jegichagi', 'ssireum']) expect(a.kills[id] ?? 0, id).toBeGreaterThan(0);
    expect(a.seen.has('p.yut') && a.seen.has('p.jegi')).toBe(true);
    expect(a.says.filter((s) => ['도.', '개.', '걸.', '윷.', '모.', '빽도.'].includes(s)).length).toBeGreaterThan(5);
    // 제기가 닭 머리를 셋 넘게 건너다녔다
    expect(a.kick).toBeGreaterThan(3);
    expect((a.coins.yutnori ?? 0) + (a.coins.jegichagi ?? 0) + (a.coins.ssireum ?? 0)).toBeGreaterThan(0);
    expect(
      brawl(
        [
          ['yutnori', 'pandon'],
          ['jegichagi', 'tikkeul'],
          ['ssireum', 'pungbibaksan'],
        ],
        40,
        6,
      ).digest,
    ).toBe(a.digest);
  });

  it('그네뛰기: 다가오는 암탉 떼 사이로 구를 때마다 가는 그네와 오는 그네가 그 길의 닭을 친다', () => {
    // 1단계: 방울 · 쌍그네 없이 그네만. 시험 밤손님은 쏘지 않으니 닭이 잃은 체력은 전부 그네의 것이다
    for (const k of Object.keys(dealt)) delete dealt[k];
    const { world, player } = skillWorld();
    learn(player, 'geune');
    giveCard(player, 's4t.meter');
    player.iframes = 1e9;
    const flock = spawnTestFlock(world, [{ enemy: 'amtak', count: 5 }], 220, 0);
    // 세 번 구르는 동안 버티게 체력을 늘린다
    for (const e of flock) e.hp = e.maxHp *= 10;
    const hurt = (): number => flock.reduce((n, e) => n + lost(e), 0);
    let both = 0;
    for (let n = 0; n < 3; n++) {
      // 떼가 곁에 오기를 기다렸다가 가장 가까운 닭 쪽으로, 그 속을 지나 구른다
      runTicks(world, ticks(4), {}, () => player.dashCharges > 0 && flock.some((e) => Math.hypot(e.x - player.x, e.y - player.y) < 70));
      const t = playerCtx(player).nearestEnemy(player.x, player.y, 120)!;
      const d = Math.hypot(t.x - player.x, t.y - player.y);
      const h0 = hurt();
      runTicks(world, 1, { dash: true, mx: (t.x - player.x) / d, my: (t.y - player.y) / d });
      runTicks(world, ticks(0.35));
      const go = hurt() - h0;
      runTicks(world, ticks(0.85));
      const back = hurt() - h0 - go;
      // 가는 그네는 맞힌 닭마다 5
      expect(go, `${n}`).toBeGreaterThanOrEqual(5 - 1e-6);
      expect(go % 5, `${n}`).toBeCloseTo(0, 6);
      if (back > 0) both++;
    }
    // 오는 그네도 (닭이 아직 길 위에 있으면) 친다
    expect(both).toBeGreaterThanOrEqual(2);
    expect(flock.filter((e) => e.hp < e.maxHp).length).toBeGreaterThan(2);
    // 가는 그네도 회피 훅 밖(다음 update)에서 쳐서 패의 onHit 을 탄다: 셈판이 그네의 피해를 다 센다
    expect(dealt.geune).toBeCloseTo(hurt(), 6);
  });

  it('씨름 「되치기」: 진짜 암탉이 쪼면 그 닭을 그 자리에서 메친다', () => {
    for (const k of Object.keys(dealt)) delete dealt[k];
    const { world, player } = makeTestWorld({ charId: 's4t.char', seed: 3 });
    runTicks(world, 30);
    const s = learn(player, 'ssireum', 5, true);
    giveCard(player, 's4t.meter');
    // 무리 없이 셋(대장닭을 메친 4단계의 넋 놓기가 끼지 않게)
    const flock = [0, 1, 2].map((i) => spawnTestEnemy(world, 'amtak', 150 + 30 * i, -40 + 40 * i));
    player.iframes = 0;
    // 재사용으로는 나가지 않게 막아 두고, 맞을 때만 본다
    let hurt = false;
    runTicks(world, ticks(8), {}, () => {
      s.cd = 99;
      hurt = player.hp < player.maxHp;
      return hurt;
    });
    expect(hurt).toBe(true);
    // 맞은 그 틱에 곁의 닭 하나를 잡았다(0.9초 기절)
    const held = flock.filter((e) => stunT(e) > 0.8);
    expect(held.length).toBe(1);
    const x0 = held[0]!.x;
    const y0 = held[0]!.y;
    runTicks(world, ticks(0.5), {}, () => {
      s.cd = 99;
      return false;
    });
    expect(Math.hypot(held[0]!.x - x0, held[0]!.y - y0)).toBeGreaterThan(80);
    expect(dealt.ssireum ?? 0).toBeGreaterThan(0);
  });

  it('연날리기 3단계: 진짜 울음닭이 울면 연이 그 머리 위로 날아가 쪼아 울음을 끊는다(연장 없이)', () => {
    for (const k of Object.keys(dealt)) delete dealt[k];
    const { world, player, log } = makeTestWorld({ charId: 's4t.char', seed: 5 });
    runTicks(world, 30);
    learn(player, 'yeonnalligi', 3);
    giveCard(player, 's4t.meter');
    player.iframes = 1e9;
    const crier = spawnTestEnemy(world, 'ureumdak', 340, 0);
    let chased = false;
    runTicks(world, ticks(15), {}, () => {
      chased ||= longKite(world).data.c === crier.id;
      return crier.dead;
    });
    expect(chased).toBe(true);
    expect(crier.dead).toBe(true);
    expect(log.counters.crowCuts ?? 0).toBe(1);
    expect(dealt.yeonnalligi).toBeGreaterThanOrEqual(crier.maxHp);
  });

  it('연날리기를 내려놓으면 연도 내린다', () => {
    const { world, player } = skillWorld();
    learn(player, 'yeonnalligi', 4);
    runTicks(world, ticks(0.3));
    expect(kites(world).length).toBe(2);
    removeSkill(player, 'yeonnalligi');
    runTicks(world, 2);
    expect(kites(world).length).toBe(0);
  });
});
