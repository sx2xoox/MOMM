/**
 * S3 그림자 · 달 재주 6 (docs/plan/skills.md §8 · §9 · §12 · §13). 재주마다 작은 싸움을 세워 설계서가 적은 동작이 실제로 나는지 본다.
 * 수가 단순한 시험용 밤손님 · 연장 · 닭을 여기서 따로 세운다(id 는 's3t.'). 연장은 아무것도 쏘지 않고, 치명타 확률은 0 이다.
 * 재주는 재사용을 0 으로 두고 한 틱 돌려 그 자리에서 내보낸다(cast).
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import type { ChickenLook } from '@/render/look';
import { P } from '@/render/palette';
import type { InputFrame } from '@/input/types';
import { Allies, defineCard, defineCharacter, defineEnemy, defineWeapon, Projectiles, Skills } from '@/sim/registry';
import type { SimEnemy, SimPlayer } from '@/sim/internal';
import {
  awakenSkill,
  enemyCtx,
  giveCard,
  giveSkill,
  holdStill,
  input,
  makeTestWorld,
  playerCtx,
  runTicks,
  spawnTestEnemy,
  spawnTestFlock,
  upgradeSkill,
} from '@/sim/testkit';
import type { Ally, Enemy, Player, SkillInstance } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';
import { topples } from '@/content/projectiles/p-biseok';

// ── 시험용 밤손님 · 연장 · 닭 ─────────────────────────────────────────────
const T = (ko: string): { ko: string } => ({ ko });
const LOOK: ChickenLook = { body: 'hen', size: 28, palette: { body: '#c8b79a' } };
const ICON = { motif: 'question' };

defineWeapon({
  id: 's3t.none',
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
  id: 's3t.char',
  name: T('시험 손님'),
  epithet: T('시험용'),
  blurb: [T('시험한다.')],
  rig: 'jokjebi',
  base: { maxHp: 100000, moveSpeed: 200, critChance: 0 },
  weapon: 's3t.none',
  passive: { name: T('없음'), desc: T('없다.') },
  active: { name: T('없음'), desc: T('없다.'), cooldown: 99, icon: ICON, cast() {} },
  dash: { dist: 120, time: 0.2, iframes: 0.3, cooldown: 99, charges: 2 },
});

const BASE = { blurb: T('시험용 닭이다.'), look: LOOK, radius: 12, xp: 1, speed: 0, touch: 0, move: { kind: 'static' as const } };
defineEnemy({ ...BASE, id: 's3t.grunt', name: T('졸개'), tier: 'grunt', hp: 100 });
defineEnemy({ ...BASE, id: 's3t.heavy', name: T('큰 닭'), tier: 'heavy', hp: 300, radius: 16 });
defineEnemy({ ...BASE, id: 's3t.elite', name: T('정예'), tier: 'elite', hp: 600, radius: 18 });
/** 밤손님(이나 눈길을 끄는 것)을 쫓아 걷는 닭. 몸은 무해하다 */
defineEnemy({ ...BASE, id: 's3t.walker', name: T('걷는 닭'), tier: 'grunt', hp: 100, speed: 90, move: { kind: 'chase' } });

/** 출처(연장 · 재주)마다 들어간 피해를 센다. 진짜 싸움 시험에서만 쥐는 패다 */
const dealt: Record<string, number> = {};
defineCard({
  id: 's3t.meter',
  name: T('셈판'),
  desc: T('출처마다 피해를 센다.'),
  suit: 'luck',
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

function skillWorld(): { world: World; player: Player } {
  const { world, player } = makeTestWorld({ charId: 's3t.char' });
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

/** 무리를 세워 그 자리에 둔다(첫 닭이 대장닭) */
function flockAt(world: World, id: string, count: number, x: number, y: number, still = true): Enemy[] {
  const f = spawnTestFlock(world, [{ enemy: id, count }], x, y);
  if (still) for (const e of f) holdStill(e);
  return f;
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

/** 밤손님을 그 자리로 옮긴다(시험에서만) */
function place(player: Player, x: number, y: number): void {
  player.x = player.px = x;
  player.y = player.py = y;
}

const memOf = <M>(player: Player, id: string): M => {
  const b = sim(player).build;
  return b.skillCtx[b.skillDefs.findIndex((d) => d.id === id)]!.mem as M;
};
const live = (world: World, proj: string) => world.projectiles.filter((p) => !p.dead && p.defId === proj);
const allies = (world: World, id: string): Ally[] => world.allies.filter((a) => !a.dead && a.defId === id);
const stunT = (e: Enemy): number => Math.max(0, e.statuses.stun?.t ?? 0);
const has = (e: Enemy, id: 'stun' | 'curse' | 'slow'): boolean => (e.statuses[id]?.t ?? 0) > 0;
const curse = (e: Enemy): number => (has(e, 'curse') ? e.statuses.curse!.power : 0);
const lost = (e: Enemy): number => e.maxHp - e.hp;
const said = (world: World, str: string): number => world.fx.filter((f) => f.kind === 'text' && f.str === str).length;
const dist = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);
const kill = (player: Player, e: Enemy): void => playerCtx(player).hit(e, { damage: 1e7, raw: true });

describe('S3 정의', () => {
  it('재주 여섯이 설계서의 기운 · 재사용 · 열쇠 · 잠금으로 등록되어 있다', () => {
    const PLAN: Array<[string, string, number, string, string | undefined]> = [
      ['sumbakkokjil', 'shadow', 14, 'dokkaebigamtu', undefined],
      ['talchum', 'shadow', 8, 'sal', 'ach.gugyeong'],
      ['biseokchigi', 'shadow', 3.5, 'jeoseungmyeongbu', 'ach.cheonmari'],
      ['ganggangsullae', 'moon', 0, 'dalmaji', undefined],
      ['juldarigi', 'moon', 10, 'saebyeokdal', 'ach.seoyeol'],
      ['chajeon', 'moon', 10, 'daldochamyeon', 'ach.nedaejjae'],
    ];
    for (const [id, suit, cd, key, unlock] of PLAN) {
      const d = Skills.get(id);
      expect(d.suit, id).toBe(suit);
      expect(d.element, id).toBe(suit);
      expect(d.cooldown, id).toBe(cd);
      expect(d.awaken?.requires, id).toBe(key);
      expect(d.unlock, id).toBe(unlock);
      expect(d.icon.motif, id).toBe(id);
      expect(d.icon.tint, id).toBe(suit === 'shadow' ? P.shade : P.moon);
    }
    const RIGS: Array<[string, string, number, number]> = [
      ['sumeunbunsin', 'geurimja', 12, 4],
      ['sajatal', 'sajatal', 16, 3],
      ['chumkkun', 'chumkkun', 9, 60],
      ['dongchae', 'dongchae', 22, 5],
    ];
    for (const [id, rig, radius, life] of RIGS) {
      const a = Allies.get(id);
      expect(a.rig, id).toBe(rig);
      expect(a.radius, id).toBe(radius);
      expect(a.life, id).toBe(life);
    }
    expect(Allies.get('chumkkun').hp).toBe(24);
    const decoy = Allies.get('sumeunbunsin');
    expect(decoy.taunt).toBe(true);
    expect(decoy.tauntRange).toBe(260);
    const stone = Projectiles.get('p.biseok');
    expect(stone.look).toMatchObject({ shape: 'stone', color: P.shade, core: P.moon, trail: 'ink' });
    expect(stone.radius).toBe(9);
  });

  it('5단계에 진짜 열쇠 패를 쥐면 비기가 열린다', () => {
    const KEYS: Array<[string, string]> = [
      ['sumbakkokjil', 'dokkaebigamtu'],
      ['talchum', 'sal'],
      ['biseokchigi', 'jeoseungmyeongbu'],
      ['ganggangsullae', 'dalmaji'],
      ['juldarigi', 'saebyeokdal'],
      ['chajeon', 'daldochamyeon'],
    ];
    for (const [id, key] of KEYS) {
      const { player } = skillWorld();
      learn(player, id, 5);
      expect(awakenSkill(player, id), id).toBe(false);
      expect(giveCard(player, key), key).toBe(true);
      expect(awakenSkill(player, id), id).toBe(true);
    }
  });
});

// ── 숨바꼭질 ────────────────────────────────────────────────────────────────

describe('숨바꼭질', () => {
  it('분신을 두고 숨는다: 졸개는 분신에게 몰리고, 술래가 끝내 못 찾으면 분신이 터진다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'sumbakkokjil');
    const crit0 = player.stats.get('critChance');
    const w = spawnTestEnemy(world, 's3t.walker', 200, 0);
    cast(world, s);
    const [decoy] = allies(world, 'sumeunbunsin');
    expect(decoy).toBeDefined();
    expect(decoy!.life).toBeCloseTo(4, 1);
    expect(player.stats.get('critChance')).toBeCloseTo(crit0 + 0.2);
    // 밤손님은 비켜선다. 닭은 분신을 쫓는다
    place(player, 0, -320);
    runTicks(world, ticks(1.5));
    expect((w as SimEnemy).taunt).toBe(decoy);
    // 초당 90 으로 분신에게 걸어왔다(밤손님 쪽이 아니다)
    expect(dist(w, decoy!)).toBeLessThan(200 - 120);
    expect(dist(w, player)).toBeGreaterThan(300);
    // 4초가 다 가도록 술래(대장닭)가 오지 않았다
    runTicks(world, ticks(3));
    expect(said(world, '못 찾겠다 꾀꼬리.')).toBe(1);
    expect(said(world, '들켰다.')).toBe(0);
    expect(decoy!.dead).toBe(true);
    // 1단계 터짐은 5(5단계 14)
    expect(lost(w)).toBeCloseTo(5, 0);
    expect(curse(w)).toBeCloseTo(0.2);
    // 숨은 동안의 보정이 걷혔다
    expect(player.stats.get('critChance')).toBeCloseTo(crit0);
  });

  it('대장닭은 속지 않고 밤손님을 찾으러 온다. 들키면 분신이 사라진다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'sumbakkokjil', 2);
    const speed0 = player.stats.get('moveSpeed');
    const flock = flockAt(world, 's3t.walker', 4, 110, 0, false);
    const leader = flock[0]!;
    cast(world, s);
    const [decoy] = allies(world, 'sumeunbunsin');
    // 2단계: 숨은 동안 발이 빨라진다
    expect(player.stats.get('moveSpeed')).toBeCloseTo(speed0 * 1.2);
    place(player, -170, 0);
    runTicks(world, ticks(0.5));
    expect((leader as SimEnemy).taunt).toBeNull();
    for (const g of flock.slice(1)) expect((g as SimEnemy).taunt).toBe(decoy);
    const n = runTicks(world, ticks(4), {}, () => said(world, '들켰다.') > 0);
    expect(n).toBeLessThan(ticks(3.5));
    expect(dist(leader, player)).toBeLessThanOrEqual(player.radius + 60 + 2);
    runTicks(world, 2);
    expect(decoy!.dead).toBe(true);
    expect(said(world, '못 찾겠다 꾀꼬리.')).toBe(0);
    expect(player.stats.get('moveSpeed')).toBeCloseTo(speed0);
  });

  it('3단계: 분신에 몰려든 닭이 저주를 받는다. 4단계: 들키면 분신이 술래를 붙잡는다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'sumbakkokjil', 4);
    const flock = flockAt(world, 's3t.walker', 4, 110, 0, false);
    const leader = flock[0]!;
    cast(world, s);
    place(player, -170, 0);
    runTicks(world, ticks(1.1));
    for (const g of flock.slice(1)) expect(curse(g)).toBeCloseTo(0.2);
    runTicks(world, ticks(4), {}, () => said(world, '들켰다.') > 0);
    runTicks(world, 1);
    expect(stunT(leader)).toBeGreaterThan(1);
    expect(curse(leader)).toBeCloseTo(0.3);
    // 10, 분신 둘레에서 받은 저주(20%)가 얹힐 수 있다
    expect(lost(leader)).toBeGreaterThanOrEqual(10);
    expect(lost(leader)).toBeLessThanOrEqual(12.01);
  });

  it('5단계: 숨을 때 회피가 찬다. 비기: 끝까지 안 들키면 분신이 한 번만 더 숨는다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'sumbakkokjil', 5, true);
    const w = foe(world, 's3t.grunt', 300, 0);
    player.dashCharges = 0;
    cast(world, s);
    expect(player.dashCharges).toBe(1);
    const [first] = allies(world, 'sumeunbunsin');
    expect(first!.life).toBeCloseTo(6, 1);
    expect(first!.data.gen).toBe(0);
    runTicks(world, ticks(6));
    expect(said(world, '못 찾겠다 꾀꼬리.')).toBe(1);
    const again = allies(world, 'sumeunbunsin');
    expect(again).toHaveLength(1);
    expect(again[0]!.data.gen).toBe(1);
    // 다시 선 분신이 숨은 동안에도 보정은 남는다
    expect(player.stats.get('critChance')).toBeCloseTo(0.2);
    runTicks(world, ticks(6.2));
    expect(said(world, '못 찾겠다 꾀꼬리.')).toBe(2);
    expect(allies(world, 'sumeunbunsin')).toHaveLength(0);
    expect(player.stats.get('critChance')).toBeCloseTo(0);
    expect(w.dead).toBe(false);
  });
});

// ── 탈춤 ────────────────────────────────────────────────────────────────────

describe('탈춤', () => {
  it('밤손님을 따라다니는 춤판이 둘레 90 의 닭에 저주를 걸고, 보호막 8 을 준다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'talchum');
    const near = foe(world, 's3t.grunt', 50, 0, 10);
    const side = foe(world, 's3t.grunt', -60, 20, 10);
    const far = foe(world, 's3t.grunt', 200, 0, 10);
    const shield0 = player.shield;
    cast(world, s);
    expect(player.shield).toBeCloseTo(shield0 + 8);
    const z = world.zones.find((q) => q.team === 0 && q.visual === 'shadow');
    expect(z?.shape).toEqual({ kind: 'circle', r: 90 });
    runTicks(world, ticks(1.2));
    expect(curse(near)).toBeCloseTo(0.25);
    expect(curse(side)).toBeCloseTo(0.25);
    expect(lost(near)).toBeGreaterThan(2);
    expect(has(far, 'curse')).toBe(false);
    expect(lost(far)).toBe(0);
    // 춤판이 밤손님을 따라온다
    place(player, 160, 0);
    runTicks(world, ticks(0.6));
    expect(has(far, 'curse')).toBe(true);
    // 3초 뒤 춤이 끝난다
    runTicks(world, ticks(1.5));
    expect(world.zones.some((q) => q.team === 0 && q.visual === 'shadow' && !q.dead)).toBe(false);
  });

  it('2단계: 춤판의 대장닭은 곱절로 탈이 나고 느려진다. 3단계: 원이 넓어지고 발이 빨라진다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'talchum', 3);
    const speed0 = player.stats.get('moveSpeed');
    const flock = flockAt(world, 's3t.grunt', 3, 60, 0);
    const leader = flock[0]!;
    const edge = foe(world, 's3t.grunt', -100, 0, 10);
    cast(world, s);
    expect(world.zones.find((q) => q.team === 0 && q.visual === 'shadow')?.shape).toEqual({ kind: 'circle', r: 110 });
    expect(player.stats.get('moveSpeed')).toBeCloseTo(speed0 * 1.2);
    runTicks(world, ticks(0.6));
    expect(curse(leader)).toBeCloseTo(0.5);
    expect(has(leader, 'slow')).toBe(true);
    expect(curse(flock[1]!)).toBeCloseTo(0.25);
    expect(curse(edge)).toBeCloseTo(0.25);
    runTicks(world, ticks(3));
    expect(player.stats.get('moveSpeed')).toBeCloseTo(speed0);
  });

  it('4단계: 춤판에서 탈 난 닭이 쓰러지면 옆 닭에게 옮는다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'talchum', 4);
    const sick = foe(world, 's3t.grunt', 60, 0, 10);
    const next = foe(world, 's3t.grunt', 260, 0, 10);
    cast(world, s);
    runTicks(world, ticks(0.6));
    // 탈 난 닭을 춤판 밖으로 옮겨 쓰러뜨려도 옮는다(2.5초 안)
    sick.x = 230;
    runTicks(world, 1);
    const before = lost(next);
    kill(player, sick);
    expect(curse(next)).toBeCloseTo(0.25);
    expect(lost(next) - before).toBeCloseTo(8 * 1.25, 0);
  });

  it('5단계: 춤이 4.5초로 길고, 끝나면 탈을 가까운 닭에게 던져 터뜨린다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'talchum', 5);
    const t = foe(world, 's3t.grunt', 220, 0, 10);
    const by = foe(world, 's3t.grunt', 250, 40, 10);
    cast(world, s);
    runTicks(world, ticks(4.3));
    expect(lost(t)).toBe(0);
    runTicks(world, ticks(0.4));
    expect(lost(t)).toBeCloseTo(12, 0);
    expect(lost(by)).toBeGreaterThan(11);
    expect(curse(t)).toBeCloseTo(0.25);
  });

  it('비기: 사자탈이 탈 난 닭에게 뛰어가 문다. 비실대는 닭은 통째로 물어 간다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'talchum', 5, true);
    const weak = foe(world, 's3t.grunt', 70, 0);
    weak.hp = 12;
    const big = foe(world, 's3t.heavy', -80, 0, 10);
    cast(world, s);
    const [lion] = allies(world, 'sajatal');
    expect(lion).toBeDefined();
    expect(lion!.life).toBeCloseTo(4.5, 1);
    runTicks(world, ticks(0.5), {}, () => weak.dead);
    expect(weak.dead).toBe(true);
    runTicks(world, ticks(1.2));
    // 큰 닭은 물어 가지 못하고 10 을 문다(저주 25% 를 받은 채로)
    expect(big.dead).toBe(false);
    expect(lost(big)).toBeGreaterThanOrEqual(10 * 1.25 - 0.01);
  });
});

// ── 비석치기 ────────────────────────────────────────────────────────────────

describe('비석치기', () => {
  it('비실대는 닭을 골라 넘기고, 넘어간 닭이 뒤의 닭 하나를 친다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'biseokchigi');
    const near = foe(world, 's3t.grunt', 0, 150);
    const weak = foe(world, 's3t.grunt', 200, 0);
    weak.hp = 18;
    const back = foe(world, 's3t.grunt', 255, 0);
    const beside = foe(world, 's3t.grunt', 190, -70);
    cast(world, s);
    expect(live(world, 'p.biseok')).toHaveLength(1);
    runTicks(world, ticks(1), {}, () => weak.dead);
    expect(weak.dead).toBe(true);
    runTicks(world, 2);
    // 뒤의 닭: 10 + min(30, 0.1 × 100)
    expect(lost(back)).toBeCloseTo(20, 0);
    expect(back.dead).toBe(false);
    expect(lost(near)).toBe(0);
    expect(lost(beside)).toBe(0);
  });

  it('넘어갈 닭이 없으면 체력 비율이 가장 낮은 닭에게 던진다. 정예는 문턱이 절반이고 우두머리는 안 넘어간다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'biseokchigi');
    const elite = foe(world, 's3t.elite', 220, 0);
    elite.hp = 90; // 15%: 정예의 문턱(10%) 위
    const fine = foe(world, 's3t.grunt', 0, 120);
    fine.hp = 60;
    const ctx = sim(player).build.skillCtx[0]!;
    expect(topples(ctx, elite)).toBe(false);
    elite.hp = 59;
    expect(topples(ctx, elite)).toBe(true);
    elite.hp = 90;
    expect(topples(ctx, { ...elite, boss: {} as never, hp: 1 })).toBe(false);
    cast(world, s);
    runTicks(world, ticks(1), {}, () => live(world, 'p.biseok').length === 0);
    expect(elite.dead).toBe(false);
    expect(90 - elite.hp).toBeCloseTo(14, 0);
    expect(lost(fine)).toBe(40);
  });

  it('2단계: 쓰러진 닭이 뒤의 닭까지 줄줄이 넘긴다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'biseokchigi', 2);
    const row = [200, 260, 320, 380].map((x) => foe(world, 's3t.grunt', x, 0));
    for (const e of row) e.hp = 15;
    cast(world, s);
    runTicks(world, ticks(1), {}, () => row.every((e) => e.dead));
    expect(row.every((e) => e.dead)).toBe(true);
  });

  it('3단계: 넘길 때마다 한 단 오르고(문턱 · 피해가 는다) 못 넘기면 한 단 내린다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'biseokchigi', 3);
    const a = foe(world, 's3t.grunt', 200, 0);
    a.hp = 15;
    cast(world, s);
    runTicks(world, ticks(1.2), {}, () => live(world, 'p.biseok').length === 0);
    expect(a.dead).toBe(true);
    expect(memOf<{ stage?: number }>(player, 'biseokchigi').stage).toBe(1);
    expect(said(world, '무릎.')).toBe(1);
    // 단 1: 문턱 24%, 돌의 피해 17
    const b = foe(world, 's3t.heavy', 220, 0);
    b.hp = 150;
    cast(world, s);
    expect(live(world, 'p.biseok')[0]!.damage).toBeCloseTo(17);
    runTicks(world, ticks(1.2), {}, () => live(world, 'p.biseok').length === 0);
    expect(b.dead).toBe(false);
    expect(memOf<{ stage?: number }>(player, 'biseokchigi').stage).toBe(0);
    expect(said(world, '발등.')).toBe(1);
  });

  it('4단계: 돌이 닭 하나를 꿰뚫는다. 5단계: 멀리 가고 벽에 한 번 튕긴다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'biseokchigi', 5);
    const a = foe(world, 's3t.grunt', 150, 0, 10);
    const b = foe(world, 's3t.grunt', 300, 0, 10);
    cast(world, s);
    const [stone] = live(world, 'p.biseok');
    expect(stone!.pierce).toBe(1);
    expect(stone!.bounce).toBe(1);
    runTicks(world, ticks(1.2));
    expect(lost(a)).toBeGreaterThan(13);
    expect(lost(b)).toBeGreaterThan(13);
  });

  it('비기 떡장수: 대장닭이 넘어가면 무리가 줄줄이 넘어간다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'biseokchigi', 5, true);
    const flock = flockAt(world, 's3t.grunt', 5, 260, 0);
    const leader = flock[0]!;
    leader.hp = 15;
    // 둘은 비실대서 무리째 넘어가고, 둘은 버틴다
    flock[1]!.hp = 25;
    flock[2]!.hp = 25;
    const sturdy = flock.slice(3);
    cast(world, s);
    runTicks(world, ticks(1), {}, () => leader.dead);
    runTicks(world, 2);
    expect(leader.dead).toBe(true);
    expect(flock[1]!.dead).toBe(true);
    expect(flock[2]!.dead).toBe(true);
    // 버틴 닭도 30 + min(60, 30) 을 맞았다
    for (const e of sturdy) expect(lost(e)).toBeGreaterThanOrEqual(60 - 0.5);
  });

  it('몸이 단단한 진짜 닭(후라이드 · 호위 · 뚜껑잡이)도 넘어간다. 사자탈도 통째로 물어 간다', () => {
    // 물리 피해를 덜 타는 닭들이다. raw 로 남은 체력만큼 주면 내성에 깎여 1~2% 를 남기고 선다
    for (const id of ['huraideu', 'howi', 'ttukkeongjabi']) {
      const { world, player } = skillWorld();
      const s = learn(player, 'biseokchigi');
      const e = foe(world, id, 220, 0, 10);
      e.hp = e.maxHp * 0.18;
      cast(world, s);
      runTicks(world, ticks(1), {}, () => e.dead);
      expect(e.dead, id).toBe(true);
    }
    const { world, player } = skillWorld();
    const s = learn(player, 'talchum', 5, true);
    const e = foe(world, 'huraideu', 70, 0, 10);
    e.hp = e.maxHp * 0.12;
    cast(world, s);
    runTicks(world, ticks(0.6), {}, () => e.dead);
    expect(e.dead).toBe(true);
  });

  it('떡장수와 저승 명부(진짜 패): 명부가 끝낸 대장닭도 넘긴 것으로 쳐 무리가 줄줄이 넘어간다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'biseokchigi', 5);
    giveCard(player, 'jeoseungmyeongbu');
    expect(awakenSkill(player, 'biseokchigi')).toBe(true);
    const flock = flockAt(world, 'amtak', 5, 260, 0);
    const leader = flock[0]!;
    // 대장닭 25%: 돌(14)에 11% 가 되어 명부(15%)가 끝낸다. 무리는 50% 라 돌은 대장닭에게 간다
    leader.maxHp = 100;
    leader.hp = 25;
    for (const m of flock.slice(1)) {
      m.maxHp = 60;
      m.hp = 30;
    }
    cast(world, s);
    expect(live(world, 'p.biseok')).toHaveLength(1);
    runTicks(world, ticks(1), {}, () => leader.dead);
    expect(leader.dead).toBe(true);
    // 명부의 자국(크게 벤 자리)이 남았다
    expect(world.fx.some((f) => f.kind === 'slash' && f.s === 60)).toBe(true);
    runTicks(world, 2);
    // 무리는 22 를 맞아 13% 가 되고(넘어갈 닭) 줄줄이 넘어갔다
    for (const m of flock.slice(1)) expect(m.dead).toBe(true);
  });
});

// ── 강강술래 ────────────────────────────────────────────────────────────────

describe('강강술래', () => {
  it('얻자마자 춤꾼 넷이 둘레 70 을 돌며 닿는 닭을 밀어내고, 쓰러진 춤꾼은 5초 뒤 돌아온다', () => {
    const { world, player } = skillWorld();
    learn(player, 'ganggangsullae');
    const ring = allies(world, 'chumkkun');
    expect(ring).toHaveLength(4);
    expect(ring.map((a) => a.data.i).sort()).toEqual([0, 1, 2, 3]);
    for (const a of ring) expect(a.hp).toBe(24);
    runTicks(world, 2);
    for (const a of ring) expect(dist(a, player)).toBeCloseTo(70, 0);
    const a0 = Math.atan2(ring[0]!.y - player.y, ring[0]!.x - player.x);
    const e = spawnTestEnemy(world, 's3t.grunt', 72, 0, { hpMul: 10 });
    runTicks(world, ticks(3));
    const a1 = Math.atan2(ring[0]!.y - player.y, ring[0]!.x - player.x);
    expect(Math.abs(a1 - a0)).toBeGreaterThan(0.1);
    expect(lost(e)).toBeGreaterThanOrEqual(3);
    // 밀려나 원 밖으로 나갔다
    expect(dist(e, player)).toBeGreaterThan(80);
    // 하나가 쓰러진다
    const gone = ring[1]!;
    gone.hp = 0;
    runTicks(world, ticks(4.5));
    expect(allies(world, 'chumkkun')).toHaveLength(3);
    runTicks(world, ticks(0.7));
    const back = allies(world, 'chumkkun');
    expect(back).toHaveLength(4);
    expect(back.some((a) => a.data.i === gone.data.i && a !== gone)).toBe(true);
  });

  it('춤꾼은 닭의 탄을 대신 맞는다', () => {
    const { world, player } = skillWorld();
    learn(player, 'ganggangsullae');
    const gunner = foe(world, 's3t.grunt', 260, 0);
    const ectx = enemyCtx(world);
    for (let i = 0; i < 12; i++) {
      ectx.shoot(gunner, { proj: 'eb.pellet', angle: Math.PI, speed: 420, damage: 5 });
      runTicks(world, ticks(0.15));
    }
    runTicks(world, ticks(0.6));
    const hurt = allies(world, 'chumkkun').filter((a) => a.hp < 24);
    expect(hurt.length).toBeGreaterThan(0);
  });

  it('3단계: 여섯이 돌고 체력 36. 5단계: 여덟, 체력 48, 원이 온전하면 재주가 빨리 돈다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'ganggangsullae', 3);
    runTicks(world, 2);
    expect(allies(world, 'chumkkun')).toHaveLength(6);
    expect(allies(world, 'chumkkun').filter((a) => a.data.i! >= 4).every((a) => a.hp === 36)).toBe(true);
    const haste0 = player.stats.get('skillHaste');
    upgradeSkill(player, 'ganggangsullae');
    upgradeSkill(player, 'ganggangsullae');
    expect(s.level).toBe(5);
    runTicks(world, 2);
    const ring = allies(world, 'chumkkun');
    expect(ring).toHaveLength(8);
    expect(ring.filter((a) => a.data.i! >= 6).every((a) => a.hp === 48)).toBe(true);
    expect(player.stats.get('skillHaste')).toBeCloseTo(haste0 + 0.15);
    ring[0]!.hp = 0;
    runTicks(world, 2);
    expect(player.stats.get('skillHaste')).toBeCloseTo(haste0);
    // 3단계부터 빈자리는 3초 뒤에 찬다
    runTicks(world, ticks(3.1));
    expect(allies(world, 'chumkkun')).toHaveLength(8);
    expect(player.stats.get('skillHaste')).toBeCloseTo(haste0 + 0.15);
  });

  it('단계가 올라 체력이 늘면 서 있던 춤꾼도 늘어난 만큼 받는다', () => {
    const { world, player } = skillWorld();
    learn(player, 'ganggangsullae');
    runTicks(world, 2);
    const ring = allies(world, 'chumkkun');
    expect(ring).toHaveLength(4);
    ring[0]!.hp = 10;
    // 2단계는 체력이 그대로다
    upgradeSkill(player, 'ganggangsullae');
    runTicks(world, 2);
    expect(ring[0]!.hp).toBe(10);
    // 3단계: 24 → 36. 다친 춤꾼은 다친 채로 12 를 더 받는다
    upgradeSkill(player, 'ganggangsullae');
    runTicks(world, 2);
    expect(ring[0]!.hp).toBe(22);
    expect(ring.slice(1).every((a) => a.hp === 36)).toBe(true);
    expect(allies(world, 'chumkkun').every((a) => a.hp >= 22)).toBe(true);
  });

  it('4단계: 맞지 않으면 점점 빨리 돌고, 맞으면 처음 빠르기로 돌아간다', () => {
    const { world, player } = skillWorld();
    learn(player, 'ganggangsullae', 4);
    runTicks(world, ticks(5));
    const m = memOf<{ sp?: number }>(player, 'ganggangsullae');
    expect(m.sp).toBeGreaterThan(0.45);
    playerHurt(world, player);
    expect(m.sp).toBeLessThan(0.05);
  });

  it('2단계: 달이 차면 원이 넓어진다. 비기 꼬리 따기: 보름에 원이 풀려 210 까지 휘돈다', () => {
    const { world, player } = skillWorld();
    learn(player, 'ganggangsullae', 5, true);
    let far = 0;
    let at = 0;
    // 시험 세상은 길목 진행이 멈춰 있어 달이 돌지 않는다: 길목 시간을 손으로 민다
    moonTicks(world, ticks(3), () => {
      for (const a of allies(world, 'chumkkun')) far = Math.max(far, dist(a, player));
    });
    expect(far).toBeLessThan(80);
    moonTicks(world, ticks(8), () => {
      for (const a of allies(world, 'chumkkun')) far = Math.max(far, dist(a, player));
    });
    // 보름 앞: 70 + 40 × 차오름(1 에 가깝다)
    expect(far).toBeGreaterThan(100);
    expect(far).toBeLessThan(111);
    moonTicks(world, ticks(3), () => {
      for (const a of allies(world, 'chumkkun')) {
        const d = dist(a, player);
        if (d > far) {
          far = d;
          at = world.combat.time;
        }
      }
    });
    expect(far).toBeGreaterThan(200);
    expect(far).toBeLessThanOrEqual(211);
    expect(at).toBeGreaterThan(12);
    expect(at).toBeLessThan(13.6);
  });
});

/** 길목 시간(달)을 한 틱씩 밀며 돌린다 */
function moonTicks(world: World, n: number, each: () => void): void {
  for (let i = 0; i < n; i++) {
    world.combat.time += DT;
    runTicks(world, 1);
    each();
  }
}

/** 닭의 탄 한 발로 밤손님을 맞힌다 (onHurt 를 부르게) */
function playerHurt(world: World, player: Player): void {
  player.iframes = 0;
  const shooter = foe(world, 's3t.grunt', player.x + 30, player.y);
  // 춤꾼이 막지 않게 바로 곁에서 쏜다
  enemyCtx(world).shoot(shooter, { proj: 'eb.pellet', x: player.x + 1, y: player.y, angle: Math.PI, speed: 60, damage: 1 });
  runTicks(world, 6, {}, () => player.damageTaken > 0);
  expect(player.damageTaken).toBeGreaterThan(0);
}

// ── 줄다리기 ────────────────────────────────────────────────────────────────

describe('줄다리기', () => {
  it('우는 닭에게 먼저 줄을 건다. 끌려온 닭은 1.2초 뒤 넘어진다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'juldarigi');
    const flock = flockAt(world, 's3t.grunt', 4, 200, 120);
    const crier = foe(world, 's3t.grunt', 380, -60);
    crier.crow = 0.3;
    const x0 = dist(crier, player);
    cast(world, s);
    expect(said(world, '영차.')).toBe(1);
    expect(stunT(crier)).toBeGreaterThan(1.2);
    expect(stunT(flock[0]!)).toBe(0);
    runTicks(world, ticks(1.1));
    expect(x0 - dist(crier, player)).toBeGreaterThan(120);
    expect(lost(crier)).toBe(0);
    runTicks(world, ticks(0.2));
    expect(lost(crier)).toBeCloseTo(10, 0);
    expect(stunT(crier)).toBeGreaterThan(0.5);
    expect(world.fx.some((f) => f.kind === 'beam' && f.c === P.moon)).toBe(true);
  });

  it('우는 닭이 없으면 대장닭의 무리를 통째로 끌어온다. 2단계: 많이 끌려올수록 더 다친다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'juldarigi', 2);
    const lone = foe(world, 's3t.grunt', 120, -60);
    const flock = flockAt(world, 's3t.grunt', 5, 380, 0);
    const d0 = flock.map((e) => dist(e, player));
    cast(world, s);
    for (const e of flock) expect(stunT(e)).toBeGreaterThan(1.2);
    expect(stunT(lone)).toBe(0);
    runTicks(world, ticks(1.25));
    flock.forEach((e, i) => expect(d0[i]! - dist(e, player)).toBeGreaterThan(100));
    // 10 + 2 × (5 − 1)
    for (const e of flock) expect(lost(e)).toBeCloseTo(18, 0);
    expect(lost(lone)).toBe(0);
  });

  it('3단계: 넘어뜨린 닭마다 재주가 0.2초 당겨진다. 4단계: 줄을 건 닭이 무리 맨 앞으로 나오고 오래 눕는다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'juldarigi', 4);
    const other = learn(player, 'talchum');
    const flock = flockAt(world, 's3t.grunt', 5, 400, 0);
    const leader = flock[0]!;
    cast(world, s);
    other.cd = 8;
    runTicks(world, ticks(1.1));
    expect(lost(leader)).toBe(0);
    const before = other.cd;
    runTicks(world, ticks(0.3), {}, () => lost(leader) > 0);
    expect(lost(leader)).toBeGreaterThan(0);
    // 다섯이 넘어졌다: 1초
    expect(before - other.cd).toBeGreaterThan(0.95);
    expect(before - other.cd).toBeLessThan(1.2);
    expect(stunT(leader)).toBeGreaterThan(1.1);
    const lead = dist(leader, player);
    for (const e of flock.slice(1)) expect(dist(e, player)).toBeGreaterThan(lead);
  });

  it('5단계: 줄이 둘이라 두 무리를 함께 당긴다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'juldarigi', 5);
    const a = flockAt(world, 's3t.grunt', 3, 360, 0);
    const b = flockAt(world, 's3t.grunt', 3, -360, 40);
    const da = dist(a[0]!, player);
    const db = dist(b[0]!, player);
    cast(world, s);
    expect(memOf<{ pull?: { ropes: unknown[] } }>(player, 'juldarigi').pull?.ropes).toHaveLength(2);
    runTicks(world, ticks(1.1));
    expect(da - dist(a[0]!, player)).toBeGreaterThan(100);
    expect(db - dist(b[0]!, player)).toBeGreaterThan(100);
  });

  it('비기 암줄 숫줄: 두 무리를 한가운데로 맞당겨 부딪친다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'juldarigi', 5, true);
    const a = flockAt(world, 's3t.grunt', 3, 300, 260);
    const b = flockAt(world, 's3t.grunt', 3, -300, 260);
    cast(world, s);
    runTicks(world, ticks(1.25));
    // 밤손님(0, 0) 쪽이 아니라 한가운데(0, 260) 쪽으로 왔다
    for (const e of [...a, ...b]) {
      expect(Math.abs(e.y - 260)).toBeLessThan(80);
      expect(Math.abs(e.x)).toBeLessThan(200);
    }
    const hit = [...a, ...b].filter((e) => dist(e, { x: 0, y: 260 }) <= 120);
    expect(hit.length).toBeGreaterThan(0);
    for (const e of hit) {
      expect(lost(e)).toBeCloseTo(30, 0);
      expect(stunT(e)).toBeGreaterThan(1);
    }
    expect(world.fx.some((f) => f.kind === 'ring' && f.c === P.moon && Math.abs(f.y - 260) < 1)).toBe(true);
  });

  it('비기: 줄이 하나뿐이면 밤손님 쪽으로 당기고 넘어지는 피해가 1.7배다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'juldarigi', 5, true);
    const flock = flockAt(world, 's3t.grunt', 4, 380, 0);
    const d0 = dist(flock[1]!, player);
    cast(world, s);
    expect(memOf<{ pull?: { ropes: unknown[]; mid: boolean } }>(player, 'juldarigi').pull?.mid).toBe(false);
    runTicks(world, ticks(1.25));
    expect(d0 - dist(flock[1]!, player)).toBeGreaterThan(100);
    // (10 + 2 × 3) × 1.7
    for (const e of flock) expect(lost(e)).toBeCloseTo(16 * 1.7, 0);
  });
});

// ── 차전놀이 ────────────────────────────────────────────────────────────────

describe('차전놀이', () => {
  it('동채가 길을 트며 대장닭에게 달려가 들이받는다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'chajeon');
    const flock = flockAt(world, 's3t.grunt', 4, 460, 0);
    const leader = flock[0]!;
    leader.maxHp = leader.hp = 1000;
    const block = foe(world, 's3t.grunt', 220, 0, 10);
    cast(world, s);
    const [cart] = allies(world, 'dongchae');
    expect(cart).toBeDefined();
    expect(cart!.x).toBeLessThan(0);
    expect(cart!.data.t).toBe(leader.id);
    runTicks(world, ticks(3), {}, () => lost(leader) > 0);
    expect(lost(leader)).toBeCloseTo(48, 0);
    expect(stunT(leader)).toBeGreaterThan(0.8);
    expect(lost(block)).toBeCloseTo(6, 0);
    // 길을 막던 닭은 옆으로 밀려났다
    expect(Math.abs(block.y)).toBeGreaterThan(15);
    runTicks(world, ticks(0.4));
    expect(allies(world, 'dongchae')).toHaveLength(0);
  });

  it('3단계: 길을 막는 닭은 피해 9 를 받고 0.5초 넘어진다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'chajeon', 3);
    const flock = flockAt(world, 's3t.grunt', 3, 460, 0);
    flock[0]!.maxHp = flock[0]!.hp = 1000;
    const block = foe(world, 's3t.grunt', 220, 0, 10);
    cast(world, s);
    runTicks(world, ticks(2), {}, () => lost(block) > 0);
    expect(lost(block)).toBeCloseTo(9, 0);
    expect(stunT(block)).toBeGreaterThan(0.4);
  });

  it('대장닭이 없으면 가장 큰 닭에게 간다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'chajeon');
    const small = foe(world, 's3t.grunt', 120, -80, 10);
    const heavy = foe(world, 's3t.heavy', 320, 80, 10);
    cast(world, s);
    runTicks(world, ticks(3), {}, () => lost(heavy) > 0);
    expect(lost(heavy)).toBeCloseTo(48, 0);
    expect(lost(small)).toBe(0);
  });

  it('2단계: 들이받은 대장닭이 쓰러지면 재사용이 절반 돌아온다. 비기: 그 무리가 주저앉는다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'chajeon', 5, true);
    const flock = flockAt(world, 's3t.grunt', 4, 360, 0);
    const leader = flock[0]!;
    leader.hp = 30;
    for (const e of flock.slice(1)) e.maxHp = e.hp = 1000;
    cast(world, s);
    runTicks(world, ticks(3), {}, () => leader.dead);
    expect(leader.dead).toBe(true);
    const cd = s.cd;
    runTicks(world, 2);
    expect(cd - s.cd).toBeGreaterThan(4.9);
    for (const e of flock.slice(1)) {
      expect(stunT(e)).toBeGreaterThan(1.8);
      expect(lost(e)).toBeGreaterThanOrEqual(60);
    }
  });

  it('4단계: 0.5초 뒤 그 자리에 내리꽂는다. 5단계: 이기면 다음 대장닭으로 한 번 더 달린다', () => {
    const { world, player } = skillWorld();
    const s = learn(player, 'chajeon', 5);
    const one = flockAt(world, 's3t.grunt', 3, 300, 0);
    const two = flockAt(world, 's3t.grunt', 3, 420, 300);
    one[0]!.maxHp = one[0]!.hp = 1000;
    two[0]!.maxHp = two[0]!.hp = 1000;
    cast(world, s);
    runTicks(world, ticks(3), {}, () => lost(one[0]!) > 0);
    expect(lost(one[0]!)).toBeCloseTo(48, 0);
    runTicks(world, ticks(0.55));
    // 내리꽂기 16 이 더해진다
    expect(lost(one[0]!)).toBeCloseTo(48 + 16, 0);
    // 쓰러뜨려 이긴다: 그 자리에서 동채가 다음 대장닭에게 달린다
    kill(player, one[0]!);
    runTicks(world, 2);
    const next = allies(world, 'dongchae').filter((a) => a.data.w === 1);
    expect(next).toHaveLength(1);
    expect(next[0]!.data.t).toBe(two[0]!.id);
    runTicks(world, ticks(3), {}, () => lost(two[0]!) > 0);
    expect(lost(two[0]!)).toBeCloseTo(48 * 0.7, 0);
    // 다시 나온 동채가 이겨도 또 나오지는 않는다(두 번 이겨 돌아온 재사용으로 새로 내보내지 않게 막아 둔다)
    s.cd = 99;
    kill(player, two[0]!);
    runTicks(world, 3);
    expect(allies(world, 'dongchae').filter((a) => a.life > 0.31)).toHaveLength(0);
  });
});

// ── 진짜 싸움 ──────────────────────────────────────────────────────────────

/** 가까운 닭에게 다가가 쏘고, 붙으면 옆으로 돈다(재주가 닿는 거리에서 싸우는 밤손님) */
function brawl(world: World, player: Player): InputFrame {
  let near: Enemy | null = null;
  let nd = Infinity;
  for (const e of world.enemies) {
    if (e.dead || e.spawnT > 0) continue;
    const d = dist(e, player);
    if (d < nd) {
      near = e;
      nd = d;
    }
  }
  if (near === null) return input();
  const a = Math.atan2(near.y - player.y, near.x - player.x);
  const go = nd > 110 ? 1 : 0;
  const side = 0.6 * (1 - go);
  return input({ mx: Math.cos(a) * go - Math.sin(a) * side, my: Math.sin(a) * go + Math.cos(a) * side, aim: a, aimDist: nd, fire: true });
}

interface FightLog {
  kills: number;
  /** 재주가 한 말과 그 수 */
  said: Map<string, number>;
  /** 싸움 동안 나온 아군 · 탄의 id, 밤손님 장판(zone:꼴) */
  seen: Set<string>;
  /** 분신에게 눈길을 빼앗긴 닭이 있던 틱 수 */
  taunted: number;
  /** 분신에게 끌려가며 저주(3단계)를 받은 닭이 있던 틱 수. 이 싸움에서 저주를 거는 것은 분신뿐이다 */
  hexed: number;
}

/**
 * 진짜 싸움: 족제비(새총 · 본보기 재주 쥐불놀이)가 초경 길목에서 연출가가 내보내는 닭 떼와 seconds 초 싸운다.
 * 밤손님은 다치지 않는다. 출처마다의 피해는 dealt 에 모인다
 */
function realFight(skills: Array<[string, number]>, seconds: number): FightLog {
  const { world, player, log } = makeTestWorld({ idle: false, seed: 5, spec: { nodeIndex: 3, budget: 30 } });
  expect(player.weapon.defId).toBe('saechong');
  expect(player.skills.map((k) => k.defId)).toEqual(['jwibulnori']);
  giveCard(player, 's3t.meter');
  for (const [id, lv] of skills) learn(player, id, lv);
  for (const k in dealt) delete dealt[k];
  const out: FightLog = { kills: 0, said: new Map(), seen: new Set(), taunted: 0, hexed: 0 };
  const heard = new WeakSet<object>();
  runTicks(world, ticks(seconds), () => {
    player.iframes = 1;
    player.hp = player.maxHp;
    for (const f of world.fx) {
      if (f.kind !== 'text' || f.str === undefined || heard.has(f)) continue;
      heard.add(f);
      out.said.set(f.str, (out.said.get(f.str) ?? 0) + 1);
    }
    for (const a of world.allies) if (!a.dead) out.seen.add(a.defId);
    for (const q of world.projectiles) if (!q.dead) out.seen.add(q.defId);
    for (const z of world.zones) if (!z.dead && z.team === 0) out.seen.add(`zone:${z.visual}`);
    const drawn = world.enemies.filter((e) => !e.dead && (e as SimEnemy).taunt?.defId === 'sumeunbunsin');
    if (drawn.length > 0) out.taunted++;
    if (drawn.some((e) => curse(e) > 0)) out.hexed++;
    return [brawl(world, player)];
  });
  out.kills = log.kills.length;
  return out;
}

describe('진짜 싸움: 본보기 연장 · 재주 곁에서', () => {
  it('숨바꼭질 · 비석치기 · 줄다리기가 진짜 닭 떼에게 저마다 제 일을 한다', () => {
    const f = realFight(
      [
        ['sumbakkokjil', 4],
        ['biseokchigi', 3],
        ['juldarigi', 3],
      ],
      30,
    );
    // 본보기 연장과 재주도 그대로 돈다
    expect(dealt.saechong ?? 0).toBeGreaterThan(0);
    expect(dealt.jwibulnori ?? 0).toBeGreaterThan(0);
    // 숨바꼭질: 분신이 졸개의 눈길을 끌어 저주를 걸고, 들키거나 끝까지 숨는다.
    // 터지거나 붙잡는 피해는 따로 보았다(위). 여기서는 다른 재주가 몰려든 닭을 먼저 눕히기 쉬워 피해를 묻지 않는다
    expect(f.seen.has('sumeunbunsin')).toBe(true);
    expect(f.taunted).toBeGreaterThan(30);
    expect(f.hexed).toBeGreaterThan(10);
    expect((f.said.get('들켰다.') ?? 0) + (f.said.get('못 찾겠다 꾀꼬리.') ?? 0)).toBeGreaterThanOrEqual(1);
    // 비석치기: 돌이 날고 닭이 넘어간다
    expect(f.seen.has('p.biseok')).toBe(true);
    expect(dealt.biseokchigi ?? 0).toBeGreaterThan(30);
    // 줄다리기: 줄을 여러 번 걸어 무리를 끌어와 눕힌다
    expect(f.said.get('영차.') ?? 0).toBeGreaterThanOrEqual(2);
    expect(dealt.juldarigi ?? 0).toBeGreaterThan(30);
    expect(f.kills).toBeGreaterThan(15);
  });

  it('탈춤 · 강강술래 · 차전놀이가 진짜 닭 떼에게 저마다 제 일을 한다', () => {
    const f = realFight(
      [
        ['talchum', 3],
        ['ganggangsullae', 3],
        ['chajeon', 3],
      ],
      30,
    );
    expect(dealt.saechong ?? 0).toBeGreaterThan(0);
    expect(dealt.jwibulnori ?? 0).toBeGreaterThan(0);
    expect(f.seen.has('zone:shadow')).toBe(true);
    expect(dealt.talchum ?? 0).toBeGreaterThan(15);
    expect(f.seen.has('chumkkun')).toBe(true);
    expect(dealt.ganggangsullae ?? 0).toBeGreaterThan(0);
    expect(f.seen.has('dongchae')).toBe(true);
    expect(dealt.chajeon ?? 0).toBeGreaterThan(30);
    expect(f.kills).toBeGreaterThan(15);
  });
});
