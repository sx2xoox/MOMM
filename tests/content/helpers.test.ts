/**
 * 콘텐츠 도우미(src/content/**\/_lib · _kit · _flock)가 설계서대로 도는지 본다.
 * 게임 콘텐츠(@/content)는 싣지 않는다. 안내서 예시(_guide)와 이 파일 안의 시험용 정의만 등록된 세상에서 돈다.
 * 도우미가 이름으로 알아보는 패(쌍륙 · 공산명월 · 옥토끼 · 송편)는 그 id 그대로 여기서 만든다.
 */
import { describe, expect, it } from 'vitest';
import * as cards from '@/content/cards/_lib';
import * as weapons from '@/content/weapons/_lib';
import * as skills from '@/content/skills/_lib';
import * as kit from '@/content/bosses/_kit';
import { flockWatch, flockmates, free, leaderOf, sinceLost } from '@/content/enemies/_flock';
import { defineBoss, defineCard, defineSkill, defineWeapon } from '@/sim/registry';
import { giveCard, giveSkill, holdStill, makeTestWorld, playerCtx, runTicks, spawnTestEnemy, spawnTestFlock } from '@/sim/testkit';
import type { TestWorldOpts } from '@/sim/testkit';
import type { BossCtx, BossPattern, CardDef, Enemy, KillEvent, PlayerCtx, Script, WorldView } from '@/sim/types';
import { DT } from '@/sim/types';

import.meta.glob('./_guide/**/*.ts', { eager: true });

function testWorld(over: TestWorldOpts = {}): ReturnType<typeof makeTestWorld> {
  return makeTestWorld({ charId: 'guide-gosumdochi', ...over, spec: { biomeId: 'guide-jangteo', ...over.spec } });
}

// ── 시험용 정의 ────────────────────────────────────────────────────────────

const plainCard = (id: string, extra: Partial<CardDef> = {}): CardDef =>
  defineCard({ id, name: { ko: '시험 패' }, desc: { ko: '시험에만 쓴다.' }, suit: 'moon', rank: 'tti', icon: { motif: 'moon' }, mods: () => [], ...extra });

plainCard('helpers-c');
plainCard('ssangnyuk');
plainCard('gongsanmyeongwol');

/** 달 기운 패: 틱마다 보름 사건과 「보름.」 차례를 적는다 */
const moonLog: Array<{ id: string; full: boolean; voice: boolean; phase: number }> = [];
for (const id of ['oktokki', 'songpyeon']) {
  plainCard(id, {
    hooks: {
      onTick(ctx) {
        const full = cards.fullMoon(ctx);
        moonLog.push({ id, full, voice: full && cards.moonVoice(ctx), phase: cards.moonPhase(ctx) });
      },
    },
  });
}

/** 틱마다 heldFor · stillFor 를 두 번씩 부르는 연장 */
const held: number[] = [];
const still: number[] = [];
defineWeapon({
  id: 'helpers-w',
  name: { ko: '시험 연장' },
  desc: { ko: '시험에만 쓴다.' },
  element: 'phys',
  icon: { motif: 'moon' },
  held: 'saechong',
  rate: 0.01,
  levels: [{ desc: { ko: '하나' } }, { desc: { ko: '둘' } }, { desc: { ko: '셋' } }, { desc: { ko: '넷' } }],
  fire() {},
  update(ctx) {
    weapons.heldFor(ctx);
    held.push(weapons.heldFor(ctx));
    weapons.stillFor(ctx);
    still.push(weapons.stillFor(ctx));
  },
});

const skillBase = {
  name: { ko: '시험 재주' },
  desc: { ko: '시험에만 쓴다.' },
  element: 'phys' as const,
  icon: { motif: 'moon' },
  levels: [{ desc: { ko: '하나' } }, { desc: { ko: '둘' } }, { desc: { ko: '셋' } }, { desc: { ko: '넷' } }] as [
    { desc: { ko: string } },
    { desc: { ko: string } },
    { desc: { ko: string } },
    { desc: { ko: string } },
  ],
};
const casts = { soon: 0, soonCd: 0, again: 0 };
defineSkill({
  ...skillBase,
  id: 'helpers-soon',
  cooldown: 6,
  cast(ctx) {
    casts.soon++;
    skills.soon(ctx, 0.5);
  },
});
defineSkill({
  ...skillBase,
  id: 'helpers-sooncd',
  cooldown: 6,
  cast(ctx) {
    casts.soonCd++;
    skills.soon(ctx, 0.5, 6);
  },
});
defineSkill({
  ...skillBase,
  id: 'helpers-again',
  cooldown: 10,
  cast(ctx) {
    casts.again++;
    if (casts.again < 3) skills.again(ctx);
  },
});

/** 우두머리: 단계마다 첫 무늬를 강제하고, 이어 깔기 · 틈 · 흙무덤 걸음을 쓴다 */
const bossLog: string[] = [];
const laid: number[] = [];
function* opening(ctx: BossCtx): Script {
  bossLog.push(`open:${ctx.phase}`);
  yield 0.1;
}
function* routine(ctx: BossCtx): Script {
  bossLog.push(`routine:${ctx.phase}`);
  yield* kit.hold(ctx, 1.05, () => {
    kit.relay(ctx, 'mat', 0.5, () => laid.push(ctx.time));
  });
}
function* stagger(ctx: BossCtx): Script {
  bossLog.push('daze');
  yield* kit.daze(ctx, 0.5, { ko: '어이쿠.' });
}
function* dig(ctx: BossCtx): Script {
  bossLog.push('dig');
  yield* kit.hold(ctx, 0.5, () => kit.mound(ctx, ctx.boss.x + 400, ctx.boss.y, 140));
}
const pick = (c: BossCtx): ((ctx: BossCtx) => Script) | null => (kit.first(c) ? opening : null);
defineBoss({
  id: 'helpers-boss',
  name: { ko: '시험 우두머리' },
  title: { ko: '시험' },
  act: 1,
  look: { body: 'rooster', size: 120, palette: { body: '#ffffff', wing: '#cccccc', tail: '#333333', comb: '#cc3333' } },
  hp: 1000,
  speed: 70,
  radius: 40,
  touch: 0,
  bar: { paper: '#d6c59c', ink: '#e2472b', seal: '시', edge: 'ink' },
  phases: [
    {
      until: 0.5,
      patterns: kit.ahead(pick, [
        kit.reserve('opening'),
        { id: 'routine', run: routine },
      ]),
      rest: [0.05, 0.05],
      move: { kind: 'static' },
    },
    {
      until: 0,
      patterns: kit.ahead(pick, [
        kit.reserve('opening'),
        { id: 'stagger', weight: 1, cooldown: 1, run: stagger },
        { id: 'dig', weight: 1, cooldown: 1, run: dig },
      ]),
      rest: [0.05, 0.05],
      move: { kind: 'static' },
    },
  ],
  intro: [{ ko: '시험이다.' }],
  blurb: { ko: '시험에만 나온다.' },
});

/**
 * ahead 의 재사용 시험: 첫 무늬 f(cd 5)가 a 의 차례에 끼어들어도, 엔진이 곧바로 f 를 고르면 ahead 가 a 로 바꾼다.
 * 예전 ahead 는 여기서 f 를 0.1초 만에 다시 돌렸다(엔진은 a 에 재사용을 걸고 f 는 비워 두므로).
 */
const aheadLog: Array<{ id: string; t0: number; t1: number }> = [];
const logged = (id: string, cooldown: number): BossPattern => ({
  id,
  weight: 1,
  cooldown,
  *run(ctx: BossCtx): Script {
    const t0 = ctx.time;
    yield 0.5;
    aheadLog.push({ id, t0, t1: ctx.time });
  },
});
const opener = logged('f', 5);
defineBoss({
  id: 'helpers-boss2',
  name: { ko: '시험 우두머리' },
  title: { ko: '시험' },
  act: 1,
  look: { body: 'rooster', size: 120, palette: { body: '#ffffff', wing: '#cccccc', tail: '#333333', comb: '#cc3333' } },
  hp: 1000,
  speed: 70,
  radius: 40,
  touch: 0,
  bar: { paper: '#d6c59c', ink: '#e2472b', seal: '시', edge: 'ink' },
  phases: [
    {
      until: 0,
      patterns: kit.ahead((c) => (kit.first(c) ? opener : null), [opener, logged('a', 0)]),
      rest: [0.05, 0.05],
      move: { kind: 'static' },
    },
  ],
  intro: [{ ko: '시험이다.' }],
  blurb: { ko: '시험에만 나온다.' },
});

// ── 패 도우미 ───────────────────────────────────────────────────────────────

describe('cards/_lib', () => {
  it('lv: 밤손님 레벨과 깊이 · 인원 몫을 따라 자란다', () => {
    const { player } = testWorld();
    const ctx = playerCtx(player);
    expect(cards.lv(ctx, 10)).toBeCloseTo(10);
    player.level = 11;
    expect(cards.lv(ctx, 10)).toBeCloseTo(18);
    // 삼경의 기본 배율(2.7)은 빼고, 그 위에 얹힌 몫(×2)만 곱한다
    const deep = testWorld({ spec: { act: 3, hpMul: 2.7 * 2 } });
    expect(cards.lv(playerCtx(deep.player), 10)).toBeCloseTo(20);
  });

  it('holds · roll: 쌍륙을 쥐면 두 번 굴린다', () => {
    const { player } = testWorld();
    const ctx = playerCtx(player);
    expect(cards.holds(player, 'helpers-c')).toBe(false);
    giveCard(player, 'helpers-c');
    expect(cards.holds(player, 'helpers-c')).toBe(true);
    expect(cards.roll(ctx, 0)).toBe(false);
    expect(cards.roll(ctx, 1)).toBe(true);
    const rate = (): number => {
      let n = 0;
      for (let i = 0; i < 6000; i++) if (cards.roll(ctx, 0.3)) n++;
      return n / 6000;
    };
    expect(rate()).toBeCloseTo(0.3, 1);
    giveCard(player, 'ssangnyuk');
    expect(rate()).toBeCloseTo(0.51, 1);
  });

  it('gate: 닭마다 따로 도는 재사용', () => {
    const { world, player } = testWorld();
    const ctx = playerCtx(player);
    expect(cards.gate(ctx, 'stun', 1, 1)).toBe(true);
    expect(cards.gate(ctx, 'stun', 1, 1)).toBe(false);
    expect(cards.gate(ctx, 'stun', 2, 1)).toBe(true);
    runTicks(world, 61);
    expect(cards.gate(ctx, 'stun', 1, 1)).toBe(true);
  });

  it('again: 이미 계산된 세기로 다시 걸어 스탯이 두 번 곱해지지 않는다', () => {
    const { world, player } = testWorld();
    const ctx = playerCtx(player);
    player.stats.setMods('test', [
      { stat: 'statusPower', mult: 2 },
      { stat: 'duration', mult: 2 },
    ]);
    const a = spawnTestEnemy(world, 'guide-bangadak', 200, 0, { hpMul: 100 });
    const b = spawnTestEnemy(world, 'guide-bangadak', -200, 0, { hpMul: 100 });
    holdStill(a);
    holdStill(b);
    ctx.applyStatus(a, { id: 'slow', power: 0.3, duration: 2 });
    cards.again(ctx, b, 'slow', 0.3, 2);
    expect(a.statuses.slow!.t).toBeCloseTo(4);
    expect(b.statuses.slow!.t).toBeCloseTo(2);
    expect(b.statuses.slow!.power).toBeCloseTo(a.statuses.slow!.power / 2);
  });

  it('flock: 대장을 잃은 무리의 산 닭 (새 배열)', () => {
    const { world, player } = testWorld();
    const members = spawnTestFlock(world, [{ enemy: 'guide-bangadak', count: 1 }, { enemy: 'guide-bangadak', count: 3 }], 300, 0);
    const fid = members[0]!.flockId;
    const ev = { flockId: fid } as KillEvent;
    expect(cards.flock(playerCtx(player), ev).length).toBe(4);
    expect(cards.flock(playerCtx(player), { flockId: -1 } as KillEvent)).toEqual([]);
  });

  it('달: 차오름 · 보름 사건 · 「보름.」은 차례에서 가장 앞의 하나만', () => {
    const { world, player } = testWorld();
    giveCard(player, 'songpyeon');
    giveCard(player, 'oktokki');
    moonLog.length = 0;
    const at = (t: number): void => {
      world.combat.time = t;
      runTicks(world, 1);
    };
    at(0);
    at(6);
    at(11.99);
    at(12.01);
    at(13);
    at(36.01);
    const ok = moonLog.filter((m) => m.id === 'oktokki');
    const sp = moonLog.filter((m) => m.id === 'songpyeon');
    expect(ok.map((m) => m.full)).toEqual([false, false, false, true, false, true]);
    expect(sp.map((m) => m.full)).toEqual([false, false, false, true, false, true]);
    expect(ok[1]!.phase).toBeCloseTo(0.5);
    // 옥토끼가 송편보다 앞이라 옥토끼만 말한다
    expect(ok.filter((m) => m.voice).length).toBe(2);
    expect(sp.filter((m) => m.voice).length).toBe(0);
    // 공산명월: 늘 보름이고 12초마다 사건
    giveCard(player, 'gongsanmyeongwol');
    moonLog.length = 0;
    at(37);
    at(47.99);
    at(48.01);
    expect(moonLog.filter((m) => m.id === 'oktokki').map((m) => [m.full, m.phase])).toEqual([
      [false, 1],
      [false, 1],
      [true, 1],
    ]);
    expect(cards.moonBright(playerCtx(player), 0)).toBe(true);
  });

  it('dashBack: 회피 칸을 채우되 seconds 에 한 번만', () => {
    const { world, player } = testWorld();
    const ctx = playerCtx(player);
    player.dashCharges = 0;
    expect(cards.dashBack(ctx, 1.5)).toBe(true);
    expect(player.dashCharges).toBe(1);
    player.dashCharges = 0;
    expect(cards.dashBack(ctx, 1.5)).toBe(false);
    runTicks(world, 91);
    player.dashCharges = 0;
    expect(cards.dashBack(ctx, 1.5)).toBe(true);
    // 가득 차 있으면 채우지 않고 시계도 쓰지 않는다
    expect(cards.dashBack(ctx, 0)).toBe(false);
  });
});

// ── 연장 도우미 ─────────────────────────────────────────────────────────────

describe('weapons/_lib', () => {
  it('heldFor · stillFor: 틱마다 세고, 한 틱에 두 번 불러도 한 번만 센다', () => {
    const { world, player } = testWorld({ weaponId: 'helpers-w' });
    held.length = 0;
    still.length = 0;
    runTicks(world, 30, { fire: true });
    expect(held.at(-1)).toBeCloseTo(30 * DT);
    expect(still.at(-1)).toBeCloseTo(30 * DT);
    runTicks(world, 1, { fire: false });
    expect(held.at(-1)).toBe(0);
    runTicks(world, 20, { mx: 1 });
    expect(Math.hypot(player.vx, player.vy)).toBeGreaterThan(20);
    expect(still.at(-1)).toBe(0);
  });

  it('bonus: 스탯을 다시 곱하지 않은 덤 피해, 쓰러진 닭에는 아무 일도 없다', () => {
    const { world, player } = testWorld();
    const ctx = playerCtx(player);
    player.stats.setMods('test', [
      { stat: 'damage', mult: 3 },
      { stat: 'critChance', mult: 0 },
    ]);
    const e = spawnTestEnemy(world, 'guide-bangadak', 200, 0, { hpMul: 100 });
    holdStill(e);
    const hp = e.hp;
    weapons.bonus(ctx, e, 7, 'fire');
    expect(hp - e.hp).toBeCloseTo(7);
    e.dead = true;
    const after = e.hp;
    weapons.bonus(ctx, e, 7, 'fire');
    expect(e.hp).toBe(after);
  });

  it('aimAt: 조준 거리를 min 과 max × 사거리 사이로 자른다', () => {
    const { player } = testWorld();
    const ctx = playerCtx(player);
    player.aim = 0;
    player.aimDist = 10;
    expect(weapons.aimAt(ctx, 80, 300)).toEqual({ x: player.x + 80, y: player.y, d: 80 });
    player.aimDist = 1000;
    player.stats.setMods('test', [{ stat: 'range', mult: 1.5 }]);
    expect(weapons.aimAt(ctx, 80, 300).d).toBeCloseTo(450);
  });

  it('mine: 내가 쏜 그 탄만', () => {
    const { player } = testWorld();
    const ctx = playerCtx(player);
    ctx.shoot({ proj: 'guide-p.dol', angle: 0, speed: 100, damage: 1 });
    ctx.shoot({ proj: 'guide-p.dol', angle: 1, speed: 100, damage: 1 });
    ctx.shoot({ proj: 'guide-p.sal', angle: 2, speed: 100, damage: 1 });
    expect(weapons.mine(ctx, 'guide-p.dol').length).toBe(2);
    expect(weapons.mine(ctx, 'guide-p.sal').length).toBe(1);
  });

  it('capped: 1초에 n 번까지', () => {
    const { world, player } = testWorld();
    const ctx = playerCtx(player);
    const tries = (): number => [0, 1, 2, 3, 4].filter(() => weapons.capped(ctx, 'lit', 3)).length;
    expect(tries()).toBe(3);
    runTicks(world, 30);
    expect(tries()).toBe(0);
    runTicks(world, 31);
    expect(tries()).toBe(3);
  });

  it('later · due: 때가 되면 한 번 부른다', () => {
    const { world, player } = testWorld();
    const ctx = playerCtx(player);
    let n = 0;
    weapons.later(ctx, 0.5, () => n++);
    weapons.later(ctx, 0.5, (c) => weapons.later(c, 0.1, () => (n += 10)));
    expect(weapons.due(ctx)).toBe(0);
    runTicks(world, 30);
    expect(weapons.due(ctx)).toBe(2);
    expect(n).toBe(1);
    runTicks(world, 6);
    expect(weapons.due(ctx)).toBe(1);
    expect(n).toBe(11);
    expect(weapons.due(ctx)).toBe(0);
  });

  it('mark · marks · markAt: 깐 장판의 자리 · 반지름 · 꺼지는 시각(스탯을 곱한 값)', () => {
    const { world, player } = testWorld();
    const ctx = playerCtx(player);
    const area = ctx.stat('area');
    const dur = ctx.stat('duration');
    const lay = (x: number, y: number, r: number, t: number): ReturnType<typeof weapons.mark> =>
      weapons.mark(ctx, 'pud', ctx.zone({ x, y, shape: { kind: 'circle', r }, visual: 'ink', duration: t, damage: 0 }));
    const a = lay(0, 0, 50, 1);
    expect(a.r).toBeCloseTo(50 * area, 9);
    expect(a.until).toBeCloseTo(ctx.time + 1 * dur, 9);
    lay(300, 0, 40, 3);
    expect(weapons.marks(ctx, 'pud').length).toBe(2);
    expect(weapons.markAt(ctx, 'pud', 10, 10)).toBe(a);
    expect(weapons.markAt(ctx, 'pud', 150, 0)).toBeNull();
    // pad 를 주면 가운데에서 pad 안만 본다
    expect(weapons.markAt(ctx, 'pud', 30, 0, 20)).toBeNull();
    expect(weapons.markAt(ctx, 'pud', 15, 0, 20)).toBe(a);
    runTicks(world, Math.round((1 * dur + 0.05) / DT));
    expect(weapons.marks(ctx, 'pud').map((m) => m.x)).toEqual([300]);
    expect(weapons.markAt(ctx, 'pud', 0, 0)).toBeNull();
    // 같은 이름은 cards · skills 에서도 나간다
    expect(cards.mark).toBe(weapons.mark);
    expect(skills.marks).toBe(weapons.marks);
  });

  it('extraShots · shotMul: 다발을 반올림해 덤 발 수로, 탄 없는 연장은 하나에 +15%', () => {
    const { player } = testWorld();
    const ctx = playerCtx(player);
    expect(weapons.extraShots(ctx)).toBe(Math.max(0, Math.round(ctx.stat('multishot'))));
    player.stats.setMods('helpers-ms', [{ stat: 'multishot', add: 1.6 }]);
    const n = Math.round(ctx.stat('multishot'));
    expect(weapons.extraShots(ctx)).toBe(n);
    expect(weapons.shotMul(ctx)).toBeCloseTo(1 + 0.15 * n, 9);
    player.stats.clearMods('helpers-ms');
  });
});

// ── 재주 도우미 ─────────────────────────────────────────────────────────────

describe('skills/_lib', () => {
  it('lead: 기절 · 빙결이면 지금 자리, 아니면 속도로 내다본다', () => {
    const e = { x: 10, y: 20, vx: 100, vy: -50, statuses: {} } as unknown as Enemy;
    expect(skills.lead(e, 0.5)).toEqual({ x: 60, y: -5 });
    (e.statuses as Record<string, unknown>).stun = { t: 0.3, power: 1, stacks: 1, by: 0 };
    expect(skills.lead(e, 0.5)).toEqual({ x: 10, y: 20 });
  });

  it('biggest · densest · flockMates', () => {
    const { world, player } = testWorld();
    const ctx = playerCtx(player);
    const small = spawnTestEnemy(world, 'guide-bangadak', 100, 0);
    const big = spawnTestEnemy(world, 'guide-bangadak', 200, 0, { hpMul: 3 });
    const lone = spawnTestEnemy(world, 'guide-bangadak', 0, 260);
    for (const e of [small, big, lone]) holdStill(e);
    expect(skills.biggest(ctx, 0, 0, 400)).toBe(big);
    expect(skills.biggest(ctx, 0, 0, 400, (e) => e !== big)).toBe(small);
    // 두 마리가 붙어 있는 쪽이 한 마리 쪽보다 빽빽하다
    const c = skills.densest(ctx, 400, 120);
    expect(c === small || c === big).toBe(true);
    expect(skills.densest(ctx, 400, 120, (e) => e !== lone)).toBe(lone);
    const flock = spawnTestFlock(world, [{ enemy: 'guide-bangadak', count: 1 }, { enemy: 'guide-bangadak', count: 2 }], -300, 0);
    expect(skills.flockMates(ctx, flock[0]!.flockId, -300, 0, 200).length).toBe(3);
    expect(skills.flockMates(ctx, -1, 0, 0, 1000)).toEqual([]);
    // 부른 쪽이 들고 있는 enemiesIn 결과를 덮어쓰지 않는다
    const held = ctx.enemiesIn(0, 0, 150);
    const before = [...held];
    skills.biggest(ctx, 0, 0, 1000);
    skills.densest(ctx, 1000, 400);
    expect(held).toEqual(before);
  });

  it('soon: 헛나간 cast 를 seconds 뒤에 다시 부른다 (cooldown 을 주든 말든)', () => {
    for (const id of ['helpers-soon', 'helpers-sooncd'] as const) {
      const { world, player } = testWorld();
      holdStill(spawnTestEnemy(world, 'guide-bangadak', 300, 0, { hpMul: 100 }));
      giveSkill(player, id);
      const inst = player.skills.find((s) => s.defId === id)!;
      const count = (): number => (id === 'helpers-soon' ? casts.soon : casts.soonCd);
      const before = count();
      runTicks(world, 120, {}, () => count() > before);
      expect(inst.cd).toBeCloseTo(0.5);
      runTicks(world, 31);
      expect(count()).toBe(before + 2);
    }
  });

  it('again: 다음 틱에 다시 나간다', () => {
    const { world, player } = testWorld();
    holdStill(spawnTestEnemy(world, 'guide-bangadak', 300, 0, { hpMul: 100 }));
    giveSkill(player, 'helpers-again');
    casts.again = 0;
    runTicks(world, 120, {}, () => casts.again > 0);
    runTicks(world, 2);
    expect(casts.again).toBe(3);
    runTicks(world, 30);
    expect(casts.again).toBe(3);
  });

  it('moving · mine', () => {
    const { world, player } = testWorld();
    const ctx = playerCtx(player);
    expect(skills.moving(ctx)).toBe(false);
    runTicks(world, 20, { mx: 1 });
    expect(skills.moving(ctx)).toBe(true);
    ctx.summon('guide-dalttokki', player.x, player.y);
    expect(skills.mine(ctx, 'guide-dalttokki').length).toBe(1);
  });
});

// ── 우두머리 도우미 ─────────────────────────────────────────────────────────

describe('bosses/_kit', () => {
  it('step: 긴 기다림을 틱으로 쪼개 틱마다 each 를 부르고, 돌려준 값을 넘긴다', () => {
    function* inner(): Generator<number, number, void> {
      yield 0.5;
      yield 0;
      return 7;
    }
    let each = 0;
    const ts: number[] = [];
    const g = kit.step(inner(), (t) => {
      each++;
      ts.push(t);
    });
    const ys: number[] = [];
    let r = g.next();
    while (r.done !== true) {
      ys.push(r.value);
      r = g.next();
    }
    expect(r.value).toBe(7);
    expect(ys.every((v) => v === 0)).toBe(true);
    expect(ys.length).toBe(31);
    expect(each).toBe(31);
    // each 는 흐른 초를 받는다: 0, DT, 2·DT …
    expect(ts[0]).toBe(0);
    expect(ts[30]).toBeCloseTo(30 * DT, 9);
    // beat: 0 과 0.3 의 배수를 막 넘은 틱에만 참 (0.9초 전조 동안 세 번)
    expect(ts.filter((t) => kit.beat(t, 0.3)).length).toBe(2);
    const hits: number[] = [];
    for (let k = 0; k < 54; k++) if (kit.beat(k * DT, 0.3)) hits.push(k);
    expect(hits).toEqual([0, 18, 36]);
  });

  it('ahead: 끼어든 무늬도 제 cooldown 을 지킨다 (엔진이 고른 무늬가 재사용 중이면 다른 것으로)', () => {
    for (let seed = 1; seed <= 6; seed++) {
      aheadLog.length = 0;
      const { world, player } = testWorld({ seed, idle: false, spec: { objective: 'boss', kind: 'boss', bossId: 'helpers-boss2' } });
      player.iframes = 1e9;
      runTicks(world, Math.round(12 / DT));
      const f = aheadLog.filter((l) => l.id === 'f');
      expect(aheadLog[0]?.id, `seed ${seed}`).toBe('f');
      expect(f.length, `seed ${seed}`).toBeGreaterThanOrEqual(2);
      for (let i = 1; i < f.length; i++) expect(f[i]!.t0 - f[i - 1]!.t1, `seed ${seed}`).toBeGreaterThanOrEqual(5 - 1e-6);
    }
  });

  it('stuck · ray · trail · perches', () => {
    expect(kit.stuck(0, 0, { x: 300, y: 0 } as Enemy, 400)).toBe(true);
    expect(kit.stuck(0, 0, { x: 380, y: 0 } as Enemy, 400)).toBe(false);

    const world = { arena: { w: 2000, h: 1200 }, props: [] } as unknown as WorldView;
    expect(kit.ray(world, 0, 0, 0, 10, 900, [{ x: 300, y: 5, radius: 20 }])).toBeCloseTo(280);
    // 줄 밖, r0 안쪽의 가림은 보지 않는다
    expect(kit.ray(world, 0, 0, 0, 50, 900, [{ x: 300, y: 60, radius: 20 }, { x: 30, y: 0, radius: 10 }])).toBe(900);
    // 벽에서 끊긴다
    expect(kit.ray(world, 0, 0, 0, 10, 5000, [])).toBeCloseTo(1000);

    const head = { x: 0, y: 0 } as Enemy;
    for (let i = 0; i <= 50; i++) {
      head.x = i * 4;
      kit.trail(head);
    }
    const p = kit.trailAt(head, 60);
    expect(p.x).toBeCloseTo(140);
    expect(p.y).toBeCloseTo(0);
    expect(kit.trailAt(head, 1e6)).toEqual({ x: 0, y: 0 });

    const open = kit.perches(world);
    expect(open[0]).toEqual({ x: 0, y: -240 });
    expect(open[1]!.x).toBeCloseTo(-660);
    const blocked = { arena: { w: 2000, h: 1200 }, props: [{ x: 0, y: -240, r: 30, w: 0, h: 0, dead: false }] } as unknown as WorldView;
    const moved = kit.perches(blocked)[0]!;
    expect(Math.hypot(moved.x, moved.y + 240) - 30).toBeGreaterThanOrEqual(80);
  });

  it('ahead · first · hold · relay · daze · mound 가 엔진 위에서 돈다', () => {
    const { world, player } = testWorld({ idle: false, spec: { objective: 'boss', kind: 'boss', bossId: 'helpers-boss' } });
    player.iframes = 1e9;
    bossLog.length = 0;
    laid.length = 0;
    const boss = kit.bossOf(world)!;
    expect(boss.defId).toBe('helpers-boss');
    runTicks(world, 600, {}, () => bossLog.length >= 3);
    // 단계에 들어서면 첫 무늬가 먼저 나오고, 그 뒤로는 고른 무늬가 돈다
    expect(bossLog.slice(0, 3)).toEqual(['open:0', 'routine:0', 'routine:0']);
    // 이어 깔기: 처음 부르는 틱에 곧바로, 그 뒤 0.5초마다
    expect(laid.length).toBeGreaterThanOrEqual(3);
    expect(laid[1]! - laid[0]!).toBeCloseTo(0.5, 5);
    expect(laid[2]! - laid[1]!).toBeCloseTo(0.5, 5);

    playerCtx(player).hit(boss, { damage: 1e7, raw: true });
    runTicks(world, 600, {}, () => bossLog.includes('open:1'));
    runTicks(world, 600, {}, () => bossLog.includes('daze') && bossLog.includes('dig'));
    const after = bossLog.slice(bossLog.indexOf('open:1'));
    expect(after[0]).toBe('open:1');
    expect(after).toContain('daze');
    expect(after).toContain('dig');
    expect(bossLog.filter((s) => s.startsWith('open')).length).toBe(2);
  });

  it('daze 는 stun 으로 서 있다가 idle 로, mound 는 burrow 로 그쪽으로 간다', () => {
    const { world, player } = testWorld({ idle: false, spec: { objective: 'boss', kind: 'boss', bossId: 'helpers-boss' } });
    player.iframes = 1e9;
    const boss = kit.bossOf(world)!;
    runTicks(world, 600, {}, () => !boss.boss!.invuln);
    playerCtx(player).hit(boss, { damage: 1e7, raw: true });
    bossLog.length = 0;
    const anims = new Set<string>();
    let x0 = NaN;
    runTicks(world, 900, {}, () => {
      if (bossLog.at(-1) === 'daze') anims.add(boss.anim);
      if (bossLog.at(-1) === 'dig') {
        if (Number.isNaN(x0)) x0 = boss.x;
        anims.add(boss.anim);
      }
      return bossLog.includes('daze') && bossLog.includes('dig') && bossLog.at(-1) !== 'dig' && bossLog.at(-1) !== 'daze';
    });
    expect(anims.has('stun')).toBe(true);
    expect(anims.has('burrow')).toBe(true);
    expect(boss.boss!.bark).not.toBeNull();
    expect(kit.mates(world, 'helpers-boss')).toEqual([boss]);
    expect(kit.mates(world, 'guide-bangadak')).toEqual([]);
  });
});

// ── 서열 도우미 ─────────────────────────────────────────────────────────────

describe('enemies/_flock', () => {
  it('leaderOf · flockWatch · sinceLost · flockmates', () => {
    const { world, player } = testWorld();
    const members = spawnTestFlock(world, [{ enemy: 'guide-bangadak', count: 1 }, { enemy: 'guide-bangadak', count: 3 }], 300, 0);
    const lead = members[0]!;
    const e = members[1]!;
    const ectx = (world as unknown as { ectx: Parameters<typeof flockWatch>[1] }).ectx;
    expect(leaderOf(e, world)).toBe(lead);
    expect(leaderOf(lead, world)).toBe(lead);
    expect(flockmates(e, world, 400).length).toBe(3);
    expect(flockWatch(e, ectx)).toBe('led');
    expect(sinceLost(e, ectx)).toBe(Infinity);

    playerCtx(player).hit(lead, { damage: 1e7, raw: true });
    runTicks(world, 13);
    expect(flockWatch(e, ectx)).toBe('lost');
    runTicks(world, 13);
    expect(flockWatch(e, ectx)).toBe('none');
    expect(sinceLost(e, ectx)).toBeCloseTo(13 * DT, 5);
    const news: string[] = [];
    runTicks(world, 240, {}, () => {
      news.push(flockWatch(e, ectx));
      return false;
    });
    expect(news).toContain('crowned');
    expect(news.at(-1)).toBe('led');
    expect(leaderOf(e, world)).not.toBe(null);
  });

  it('free: 걷거나 서 있을 때만, 날짐승은 fly · burrow 도', () => {
    const e = { spawnT: 0, anim: 'walk', flying: false, statuses: {} } as unknown as Enemy;
    expect(free(e)).toBe(true);
    e.anim = 'windup';
    expect(free(e)).toBe(false);
    e.anim = 'fly';
    expect(free(e)).toBe(false);
    e.flying = true;
    expect(free(e)).toBe(true);
    e.anim = 'burrow';
    expect(free(e)).toBe(true);
    (e.statuses as Record<string, unknown>).freeze = { t: 1, power: 1, stacks: 1, by: 0 };
    expect(free(e)).toBe(false);
  });
});

// PlayerCtx 를 쓰지 않는 도우미의 꼴을 묶어 둔다 (타입만)
export type { PlayerCtx };
