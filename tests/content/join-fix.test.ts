/**
 * 여러 묶음에 걸친 고치기(join-fix): 재주를 내려놓으면 그 재주의 아군도 떠난다, 작은 터짐은 그을음을 남기지 않는다 등.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { P } from '@/render/palette';
import { findSkill } from '@/sim/build';
import { defineCard } from '@/sim/registry';
import type { SimEnemy, SimPlayer, SimProjectile } from '@/sim/internal';
import { giveCard, giveSkill, holdStill, makeTestWorld, playerCtx, removeSkill, runTicks, spawnTestEnemy, spawnTestFlock, swapSkill } from '@/sim/testkit';
import type { Enemy, Player } from '@/sim/types';
import { DT } from '@/sim/types';
import type { World } from '@/sim/world';

const ticks = (s: number): number => Math.round(s / DT);
const simP = (p: Player): SimPlayer => p as SimPlayer;

/** 썰매의 찍기에 맞은 닭마다 세는 시험 패 (onHit 이 몇 번 불렸나) */
let iceHits = 0;
defineCard({
  id: 'jf.onhit',
  name: { ko: '맞음 세는 패' },
  desc: { ko: '썰매에 맞을 때마다 센다.' },
  suit: 'frost',
  rank: 'pi',
  icon: { motif: 'test' },
  hooks: {
    onHit(_ctx, ev) {
      if (ev.source.kind === 'skill' && ev.source.id === 'sseolmae') iceHits++;
    },
  },
});

/** 쏠 때마다 세는 시험 패 (onFire 가 몇 번 불렸나) */
let fired = 0;
defineCard({
  id: 'jf.onfire',
  name: { ko: '세는 패' },
  desc: { ko: '쏠 때마다 센다.' },
  suit: 'luck',
  rank: 'pi',
  icon: { motif: 'test' },
  hooks: {
    onFire() {
      fired++;
    },
  },
});

const live = (world: World, allyId: string): number => world.allies.filter((a) => !a.dead && a.defId === allyId).length;

describe('재주를 내려놓으면 그 재주가 부른 아군도 떠난다', () => {
  it('굴렁쇠 · 강강술래(춤꾼) · 연날리기(연): 끝없이 서 있던 아군이 재주와 함께 물러난다', () => {
    const { world, player } = makeTestWorld();
    for (const s of player.skills.slice()) removeSkill(player, s.defId);
    for (const id of ['gulleongsoe', 'ganggangsullae', 'yeonnalligi']) expect(giveSkill(player, id)).toBe(true);
    for (const id of ['gulleongsoe', 'ganggangsullae', 'yeonnalligi']) findSkill(player, id)!.level = 5;
    runTicks(world, 240);
    expect(live(world, 'gulleongsoe')).toBeGreaterThan(0);
    expect(live(world, 'chumkkun')).toBeGreaterThan(0);
    expect(live(world, 'yeon')).toBeGreaterThan(0);
    for (const a of world.allies) if (!a.dead) expect(a.life).toBe(Infinity);

    expect(removeSkill(player, 'gulleongsoe')).toBe(true);
    expect(live(world, 'gulleongsoe')).toBe(0);
    // 다른 재주의 아군은 그대로
    expect(live(world, 'chumkkun')).toBeGreaterThan(0);
    expect(live(world, 'yeon')).toBeGreaterThan(0);
    runTicks(world, 60);
    expect(live(world, 'gulleongsoe')).toBe(0);

    // 바꿔 들기도 내려놓기다
    expect(swapSkill(player, 'ganggangsullae', 'gulleongsoe')).toBe(true);
    expect(live(world, 'chumkkun')).toBe(0);
    runTicks(world, 60);
    expect(live(world, 'chumkkun')).toBe(0);
    expect(live(world, 'gulleongsoe')).toBeGreaterThan(0);
    expect(live(world, 'yeon')).toBeGreaterThan(0);
  });
});

describe('연장이 발을 무를 수 있다 (fire 가 false)', () => {
  it('여우구슬: 구슬이 나가 있는 동안 누르고 있어도 소리 · 발 수 · onFire 는 한 번뿐이다', () => {
    const { world, player } = makeTestWorld({ weaponId: 'yeouguseul' });
    for (const s of player.skills.slice()) removeSkill(player, s.defId);
    expect(giveCard(player, 'jf.onfire')).toBe(true);
    fired = 0;
    const sounds = (): number => world.fx.filter((f) => f.kind === 'sfx' && f.str === 'yeouguseul').length;
    const before = sounds();
    // 구슬은 2.6초 뒤에야 알아서 돌아온다: 누르고 있는 2.2초 동안(재사용 1.43초를 넘는다) 구슬은 하나, 쏜 것도 하나
    runTicks(world, ticks(2.2), { fire: true, aim: 0 });
    expect(world.projectiles.filter((p) => !p.dead && p.defId === 'p.foxorb').length).toBe(1);
    expect(player.weapon.shots).toBe(1);
    expect(sounds() - before).toBe(1);
    expect(fired).toBe(1);
  });

  it('다른 연장은 그대로: 새총은 누르는 동안 발마다 소리 · 발 수 · onFire', () => {
    const { world, player } = makeTestWorld({ weaponId: 'saechong' });
    for (const s of player.skills.slice()) removeSkill(player, s.defId);
    expect(giveCard(player, 'jf.onfire')).toBe(true);
    fired = 0;
    runTicks(world, ticks(2), { fire: true, aim: 0 });
    expect(player.weapon.shots).toBeGreaterThanOrEqual(4);
    expect(fired).toBe(player.weapon.shots);
  });
});

describe('머리 위 글의 색', () => {
  it('제기차기: 찬 수는 밤손님의 찬 색으로 떠서 피해 숫자 · 머리 위 말(소색)과 갈린다', () => {
    const { world, player } = makeTestWorld();
    for (const s of player.skills.slice()) removeSkill(player, s.defId);
    expect(giveSkill(player, 'jegichagi')).toBe(true);
    for (const [x, y] of [
      [150, 0],
      [150, 90],
    ]) holdStill(spawnTestEnemy(world, 'amtak', x, y, { hpMul: 40 }));
    const kicks = () => world.fx.filter((f) => f.kind === 'text' && /^[0-9]+$/.test(f.str ?? ''));
    runTicks(world, ticks(4), undefined, () => kicks().length >= 2);
    expect(kicks().length).toBeGreaterThanOrEqual(2);
    for (const f of kicks()) {
      // 떠오르는 숫자의 색(src/render/numbers.ts): 피해 청자 · 치명 흰 · 회복 옥 · 다침 소색. 머리 위 말은 소색 · 밝은 소색
      expect([P.celadon, P.white, P.jade, P.paper, P.paperLit, undefined]).not.toContain(f.c);
      expect([P.wisp, P.ice, P.moon, P.violet]).toContain(f.c);
    }
  });
});

describe('거문고의 줄은 쏜 이의 자리에서 시작한다', () => {
  it('총구(18) 안쪽에 바싹 붙은 작은 닭(불티, 반지름 8)도 줄에 걸린다. 끝은 그대로 총구 + 560', () => {
    const { world, player } = makeTestWorld({ weaponId: 'geomungo' });
    for (const s of player.skills.slice()) removeSkill(player, s.defId);
    const near = spawnTestEnemy(world, 'bulti', player.x + 2, player.y + 1, { hpMul: 50 });
    const far = spawnTestEnemy(world, 'bulti', player.x + 18 + 560 - 4, player.y, { hpMul: 50 });
    const past = spawnTestEnemy(world, 'bulti', player.x + 18 + 560 + 30, player.y, { hpMul: 50 });
    for (const e of [near, far, past]) holdStill(e);
    runTicks(world, ticks(0.4), { fire: true, aim: 0 });
    expect(player.weapon.shots).toBe(1);
    expect(near.hp).toBeLessThan(near.maxHp);
    expect(far.hp).toBeLessThan(far.maxHp);
    expect(past.hp).toBe(past.maxHp);
  });
});

describe('썰매 2단계: 회피하며 찍는 얼음도 패의 onHit 을 탄다', () => {
  it('회피를 떠난 자리의 닭이 맞고, 맞을 때마다 onHit 이 불린다', () => {
    const { world, player } = makeTestWorld();
    for (const s of player.skills.slice()) removeSkill(player, s.defId);
    expect(giveSkill(player, 'sseolmae')).toBe(true);
    findSkill(player, 'sseolmae')!.level = 2;
    expect(giveCard(player, 'jf.onhit')).toBe(true);
    const x0 = player.x;
    const y0 = player.y;
    const e = spawnTestEnemy(world, 'amtak', x0 - 40, y0, { hpMul: 50 });
    holdStill(e);
    runTicks(world, 2);
    iceHits = 0;
    const hp = e.hp;
    runTicks(world, 1, { dash: true, mx: 1 });
    runTicks(world, ticks(0.3));
    expect(e.hp).toBeLessThan(hp);
    expect(iceHits).toBeGreaterThanOrEqual(1);
  });
});

describe('알(품은알 · 맏이알 · 왕란)은 조용히 깨고, 우두머리가 쓰러질 때 처치로 세지 않는다', () => {
  const EGGS = ['pumeunal', 'majial', 'wangnan'];

  /** 알할멈 싸움. 등장이 끝나면 할멈을 그 자리에 세워 둔다(무늬를 고르지 않는다) */
  function eggFight(): ReturnType<typeof makeTestWorld> & { boss: Enemy } {
    const t = makeTestWorld({ seed: 7, spec: { objective: 'boss', kind: 'boss', bossId: 'alhalmeom' } });
    for (const s of [...t.player.skills]) removeSkill(t.player, s.defId);
    t.player.iframes = 1e9;
    const boss = t.world.getEnemy(t.world.combat.bossId)!;
    runTicks(t.world, ticks(8), {}, () => !boss.boss!.invuln);
    const run = (boss as SimEnemy).bossRun as unknown as { current: number; script: unknown; scriptWait: number; scriptT: number; mode: number };
    run.current = -1;
    run.script = (function* () {
      for (;;) yield 0;
    })();
    run.scriptWait = 0;
    run.scriptT = -1e9;
    run.mode = 3; // M_PATTERN
    return { ...t, boss };
  }

  it('시간이 차서 깨면 터지지도, 둘레를 치지도 않는다', () => {
    const { world, player, log } = eggFight();
    const egg = spawnTestEnemy(world, 'pumeunal', player.x + 16, player.y);
    simP(player).iframes = 0;
    const hp = player.hp;
    runTicks(world, ticks(10), {}, () => egg.dead);
    expect(egg.dead).toBe(true);
    expect(player.hp).toBe(hp);
    expect(world.fx.filter((f) => f.kind === 'explode').length).toBe(0);
    expect(world.fx.filter((f) => f.kind === 'shell').length).toBe(1);
    runTicks(world, 2);
    expect(world.enemies.some((e) => !e.dead && e.defId === 'byeongari')).toBe(true);
    expect(log.kills.filter((k) => EGGS.includes(k.defId)).length).toBe(0);
  });

  it('우두머리가 쓰러지면 남은 알은 처치 없이 거둬진다 (껍데기는 흩는다)', () => {
    const { world, player, boss, log } = eggFight();
    spawnTestFlock(world, [{ enemy: 'majial', count: 1 }, { enemy: 'pumeunal', count: 4 }], 260, 200);
    spawnTestEnemy(world, 'wangnan', -250, 150);
    runTicks(world, ticks(0.5));
    const eggs = world.enemies.filter((e) => !e.dead && EGGS.includes(e.defId)).length;
    expect(eggs).toBe(6);
    const shells = world.fx.filter((f) => f.kind === 'shell').length;
    // 단계마다 체력이 바닥에서 멈춘다: 단계를 넘을 때까지 거듭 친다
    for (let k = 0; k < 8 && boss.hp > 0; k++) {
      playerCtx(player).hit(boss, { damage: boss.maxHp, raw: true });
      runTicks(world, ticks(4), {}, () => boss.hp <= 0 || !boss.boss!.invuln);
    }
    expect(boss.hp).toBe(0);
    runTicks(world, ticks(9), {}, () => boss.dead);
    expect(boss.dead).toBe(true);
    for (const id of EGGS) expect(world.enemies.filter((e) => !e.dead && e.defId === id).length, id).toBe(0);
    expect(world.enemies.filter((e) => !e.dead && e.defId === 'byeongari').length).toBe(0);
    expect(log.kills.filter((k) => EGGS.includes(k.defId)).length).toBe(0);
    expect(log.kills.some((k) => k.defId === 'alhalmeom')).toBe(true);
    expect(world.fx.filter((f) => f.kind === 'shell').length - shells).toBe(eggs);
  });
});

describe('던진 탄(lob)의 낙하 전조는 엔진이 탄에 묶어 깐다 (tell)', () => {
  interface Run { def: { phases: Array<{ patterns: Array<{ id: string; run: (c: unknown) => unknown }> }> }; ctx: unknown; mode: number; script: unknown; scriptWait: number; scriptT: number; current: number; cds: number[] }
  const runOf = (b: Enemy): Run => (b as SimEnemy).bossRun as unknown as Run;

  /** 우두머리 싸움에서 무늬 하나를 바로 돌린다 */
  function forced(bossId: string, pattern: string): { world: World; player: Player } {
    const { world, player } = makeTestWorld({ seed: 7, spec: { objective: 'boss', kind: 'boss', bossId } });
    for (const s of [...player.skills]) removeSkill(player, s.defId);
    player.iframes = 1e9;
    const boss = world.getEnemy(world.combat.bossId)!;
    runTicks(world, ticks(8), {}, () => !boss.boss!.invuln && runOf(boss).mode === 2);
    const r = runOf(boss);
    const ph = r.def.phases[boss.boss!.phase]!;
    const k = ph.patterns.findIndex((q) => q.id === pattern);
    expect(k, pattern).toBeGreaterThanOrEqual(0);
    r.cds.fill(999);
    r.current = k;
    r.script = ph.patterns[k]!.run(r.ctx);
    r.scriptWait = 0;
    r.scriptT = 0;
    r.mode = 3;
    return { world, player };
  }

  /** proj 탄이 날 때까지 돌리고, 나는 탄마다 묶인 전조 원이 있는지, 한 발에 전조가 둘씩 깔리지 않는지 본다 */
  function check(world: World, proj: string, r: number): void {
    runTicks(world, ticks(6), {}, () => world.projectiles.some((p) => !p.dead && p.defId === proj));
    const shots = world.projectiles.filter((p) => !p.dead && p.defId === proj) as SimProjectile[];
    expect(shots.length, proj).toBeGreaterThan(0);
    for (const p of shots) {
      const z = p.tell;
      expect(z, proj).not.toBeNull();
      expect(z!.shape.kind === 'circle' && z!.shape.r).toBe(r);
      expect(z!.delay).toBeGreaterThanOrEqual(0.45);
      const here = world.zones.filter((o) => !o.dead && o.visual === 'telegraph' && Math.hypot(o.x - p.tx, o.y - p.ty) < 1);
      const landing = shots.filter((o) => Math.hypot(o.tx - p.tx, o.ty - p.ty) < 1);
      expect(here.length, proj).toBe(landing.length);
    }
  }

  it('알할멈 알 던지기 · 반반 소스 튀기기 · 가마솥 국물 뿌리기', () => {
    check(forced('alhalmeom', 'aldeonjigi').world, 'eb.egg', 46);
    check(forced('banban', 'soseutwigigi').world, 'eb.sauce', 44);
    check(forced('gamasot', 'gungmulppurigi').world, 'eb.broth', 56);
  });

  it('양념이 던지는 양념 덩이', () => {
    const { world, player } = makeTestWorld({ seed: 3 });
    player.iframes = 1e9;
    spawnTestEnemy(world, 'yangnyeom', player.x + 300, player.y);
    check(world, 'eb.sauce', 44);
  });
});
