/**
 * C2 서리 패 12장 (docs/plan/cards.md §6). 장마다 엔진 위에서 그 패가 하는 일이 실제로 일어나는지 본다.
 * 출발 재주(쥐불놀이)는 걷어 내고, 운에 맡기는 치명타는 끈다. 닭은 과녁으로 세워 둔다(울음닭만 빼고).
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { Cards } from '@/sim/registry';
import {
  countFx,
  enemyCtx,
  giveCard,
  holdStill,
  input,
  makeTestWorld,
  playerCtx,
  removeSkill,
  runTicks,
  spawnTestEnemy,
  spawnTestFlock,
  testSpec,
} from '@/sim/testkit';
import { DT } from '@/sim/types';
import type { Enemy, Player, StatusId } from '@/sim/types';
import type { World } from '@/sim/world';
import { botInputs } from '../../tools/bot/bot';

const MINE = ['seonge', 'eoreumjang', 'jinnunkkaebi', 'somibul', 'dongtae', 'seoritbal', 'doenseori', 'goppul', 'hatbaji', 'eoreumkkeul', 'seokbinggo', 'dongjitdal'];

function frostWorld(): ReturnType<typeof makeTestWorld> {
  const t = makeTestWorld();
  for (const s of [...t.player.skills]) removeSkill(t.player, s.defId);
  t.player.stats.setMods('test', [{ stat: 'critChance', mult: 0 }]);
  return t;
}

function target(world: World, id: string, x: number, y: number, hpMul = 1): Enemy {
  const e = spawnTestEnemy(world, id, x, y, { hpMul });
  holdStill(e);
  return e;
}

const has = (e: Enemy, id: StatusId): boolean => {
  const s = e.statuses[id];
  return s !== undefined && s.t > 0;
};
const chillOf = (e: Enemy): number => (has(e, 'chill') ? (e.statuses.chill?.power ?? 0) : 0);
const frostRes = (e: Enemy): number => e.def.resist?.frost ?? 1;
const physRes = (e: Enemy): number => e.def.resist?.phys ?? 1;

/** 서리 1 을 한꺼번에 얹어 얼린다 (연장의 손잡이: onHit 을 부르지 않는다) */
function freeze(player: Player, e: Enemy): void {
  playerCtx(player).applyStatus(e, { id: 'chill', power: 1, duration: 3 });
  expect(has(e, 'freeze')).toBe(true);
}

/** 무적이 풀릴 때까지 기다린다 */
function waitVulnerable(world: World, player: Player): void {
  runTicks(world, 600, {}, () => player.iframes <= 0);
  expect(player.iframes).toBeLessThanOrEqual(0);
}

const TAU = Math.PI * 2;
const shards = (world: World): number => world.projectiles.filter((p) => p.defId === 'cp.shard' && !p.dead).length;

describe('C2 서리 패: 정의', () => {
  it('12장이 서리 기운으로 등록되어 있고, 급과 잠금이 설계서대로다', () => {
    const rank: Record<string, string> = {};
    for (const id of MINE) {
      const d = Cards.get(id);
      expect(d.suit).toBe('frost');
      rank[id] = d.rank;
    }
    expect(rank).toEqual({
      seonge: 'pi',
      eoreumjang: 'pi',
      jinnunkkaebi: 'pi',
      somibul: 'pi',
      dongtae: 'pi',
      seoritbal: 'tti',
      doenseori: 'tti',
      goppul: 'tti',
      hatbaji: 'tti',
      eoreumkkeul: 'kkut',
      seokbinggo: 'kkut',
      dongjitdal: 'gwang',
    });
    const locked = MINE.filter((id) => Cards.get(id).unlock !== undefined).map((id) => [id, Cards.get(id).unlock]);
    expect(locked).toEqual([
      ['hatbaji', 'ach.heotgeoreum'],
      ['seokbinggo', 'ach.gudeunja'],
      ['dongjitdal', 'ach.baeksijin'],
    ]);
    expect(Cards.get('dongjitdal').modifyLast).toBe(true);
  });
});

describe('C2 서리 패: 하는 일', () => {
  it('성에: 맞힐 때마다 서리 5% × 장, 가득 차면 얼어붙는다', () => {
    const { world, player } = frostWorld();
    const ctx = playerCtx(player);
    const sp = player.stats.get('statusPower');
    const bare = target(world, 'jangdak', 160, 60, 50);
    ctx.hit(bare, { damage: 1 });
    expect(chillOf(bare)).toBe(0);

    giveCard(player, 'seonge');
    const e = target(world, 'jangdak', 160, -60, 50);
    ctx.hit(e, { damage: 1 });
    expect(chillOf(e)).toBeCloseTo(0.05 * sp, 5);
    giveCard(player, 'seonge');
    ctx.hit(e, { damage: 1 });
    expect(chillOf(e)).toBeCloseTo(0.15 * sp, 5);
    let hits = 2;
    while (!has(e, 'freeze') && hits < 40) {
      ctx.hit(e, { damage: 1 });
      hits++;
    }
    expect(has(e, 'freeze')).toBe(true);
    // 0.05 + 0.1 × 10 = 1.05: 열한 번째 타격에 언다
    if (sp === 1) expect(hits).toBe(11);
  });

  it('얼음장: 서리 피해 +10% × 장', () => {
    const { world, player } = frostWorld();
    const base = player.stats.get('dmgFrost');
    for (let i = 0; i < 3; i++) giveCard(player, 'eoreumjang');
    expect(player.stats.get('dmgFrost')).toBeCloseTo(base + 0.3 * base, 5);
    const ctx = playerCtx(player);
    const a = target(world, 'jangdak', 160, 60, 50);
    const b = target(world, 'jangdak', 160, -60, 50);
    ctx.hit(a, { damage: 10, element: 'frost' });
    ctx.hit(b, { damage: 10, element: 'phys' });
    const ratio = (a.maxHp - a.hp) / frostRes(a) / ((b.maxHp - b.hp) / physRes(b));
    expect(ratio).toBeCloseTo((1.3 * base) / player.stats.get('dmgPhys'), 3);
  });

  it('진눈깨비: 서리 낀 닭이나 언 닭을 맞히면 둔화 8% × 장, 2초', () => {
    const { world, player } = frostWorld();
    giveCard(player, 'jinnunkkaebi');
    giveCard(player, 'jinnunkkaebi');
    const ctx = playerCtx(player);
    const sp = player.stats.get('statusPower');
    const du = player.stats.get('duration');
    const e = target(world, 'jangdak', 160, 0, 50);
    ctx.hit(e, { damage: 1 });
    expect(has(e, 'slow')).toBe(false);
    ctx.applyStatus(e, { id: 'chill', power: 0.2, duration: 3 });
    expect(has(e, 'slow')).toBe(false);
    ctx.hit(e, { damage: 1 });
    expect(e.statuses.slow?.power).toBeCloseTo(0.16 * sp, 5);
    expect(e.statuses.slow?.t).toBeCloseTo(2 * du, 5);

    const f = target(world, 'jangdak', -160, 0, 50);
    freeze(player, f);
    ctx.hit(f, { damage: 1 });
    expect(f.statuses.slow?.power).toBeCloseTo(0.16 * sp, 5);
  });

  it('솜이불: 최대 체력 +10 × 장', () => {
    const { world, player } = frostWorld();
    runTicks(world, 1);
    const before = player.maxHp;
    giveCard(player, 'somibul');
    giveCard(player, 'somibul');
    runTicks(world, 1);
    expect(player.stats.get('maxHp')).toBeCloseTo(before + 20, 5);
    expect(player.maxHp).toBeCloseTo(before + 20, 5);
  });

  it('동태: 얼어붙은 닭에게 피해 +15% × 장', () => {
    const { world, player } = frostWorld();
    giveCard(player, 'dongtae');
    giveCard(player, 'dongtae');
    const ctx = playerCtx(player);
    const a = target(world, 'jangdak', 160, 60, 50);
    const b = target(world, 'jangdak', 160, -60, 50);
    freeze(player, a);
    ctx.hit(a, { damage: 10 });
    ctx.hit(b, { damage: 10 });
    const ratio = (a.maxHp - a.hp) / (b.maxHp - b.hp);
    expect(ratio).toBeCloseTo(1.3 * player.stats.get('dmgVsAfflicted'), 3);
  });

  it('서릿발: 얼어 쓰러지면 조각 4 + 2 × 장이 사방으로 튀어 둘레를 치고 서리를 얹는다', () => {
    const { world, player } = frostWorld();
    giveCard(player, 'seoritbal');
    const ctx = playerCtx(player);
    // 얼지 않은 채 쓰러지면 튀지 않는다
    const plain = target(world, 'byeongari', -300, 0);
    ctx.hit(plain, { damage: 9999 });
    expect(plain.dead).toBe(true);
    expect(shards(world)).toBe(0);

    const cx = 220;
    const center = target(world, 'byeongari', cx, 0);
    freeze(player, center);
    ctx.hit(center, { damage: 9999 });
    expect(center.dead).toBe(true);
    const out = world.projectiles.filter((p) => p.defId === 'cp.shard' && !p.dead);
    expect(out.length).toBe(6);
    // 고르게 한 바퀴(60도 간격)로 나간다
    const angs = out.map((p) => ((p.angle % TAU) + TAU) % TAU).sort((a, b) => a - b);
    for (let i = 1; i < angs.length; i++) expect(angs[i] - angs[i - 1]).toBeCloseTo(TAU / 6, 3);
    // 조각 둘이 지나갈 자리에 닭을 세운다
    const hitA = target(world, 'amtak', cx + Math.cos(out[0].angle) * 100, Math.sin(out[0].angle) * 100, 20);
    const hitB = target(world, 'amtak', cx + Math.cos(out[3].angle) * 150, Math.sin(out[3].angle) * 150, 20);
    const sp = player.stats.get('statusPower');
    runTicks(world, 30);
    for (const o of [hitA, hitB]) {
      expect(o.hp).toBeLessThan(o.maxHp);
      expect(chillOf(o)).toBeCloseTo(0.3 * sp, 5);
    }
    runTicks(world, 30);
    expect(shards(world)).toBe(0);

    // 2장이면 8개
    giveCard(player, 'seoritbal');
    const c2 = target(world, 'byeongari', -220, 200);
    freeze(player, c2);
    ctx.hit(c2, { damage: 9999 });
    expect(shards(world)).toBe(8);
  });

  it('서릿발: 조각에 얼어붙은 닭이 또 쓰러지면 다시 튄다', () => {
    const { world, player } = frostWorld();
    giveCard(player, 'seoritbal');
    const ctx = playerCtx(player);
    const cx = 220;
    const center = target(world, 'byeongari', cx, 0);
    freeze(player, center);
    ctx.hit(center, { damage: 9999 });
    const first = world.projectiles.filter((p) => p.defId === 'cp.shard' && !p.dead);
    expect(first.length).toBe(6);
    const seen = new Set(first.map((p) => p.id));
    // 조각 둘의 길에 얼려 둔 병아리를 세운다. 체력을 낮춰 조각 하나(피해 6)면 쓰러진다
    const next = [0, 2].map((i) => {
      const o = target(world, 'byeongari', cx + Math.cos(first[i].angle) * 70, Math.sin(first[i].angle) * 70, 0.4);
      expect(o.hp).toBeLessThan(6);
      freeze(player, o);
      return o;
    });
    runTicks(world, 40, {}, () => {
      for (const p of world.projectiles) if (p.defId === 'cp.shard') seen.add(p.id);
      return false;
    });
    for (const o of next) expect(o.dead).toBe(true);
    expect(seen.size).toBe(18);
  });

  it('된서리: 대장닭이 쓰러지면 남은 무리가 얼고 서리 피해 12 × 장을 받는다', () => {
    const { world, player } = frostWorld();
    giveCard(player, 'doenseori');
    const ctx = playerCtx(player);
    const members = spawnTestFlock(world, [{ enemy: 'jangdak', count: 1 }, { enemy: 'amtak', count: 4 }], 320, 0);
    for (const m of members) holdStill(m);
    const leader = members.find((m) => m.leader);
    expect(leader).toBeDefined();
    const rest = members.filter((m) => m !== leader);
    const ring0 = countFx(world, 'ring');
    ctx.hit(leader!, { damage: 99999 });
    expect(leader!.dead).toBe(true);
    const per = 12 * player.stats.get('damage') * player.stats.get('dmgFrost');
    for (const m of rest) {
      expect(has(m, 'freeze')).toBe(true);
      expect(m.maxHp - m.hp).toBeCloseTo(Math.min(m.maxHp, per * frostRes(m)), 3);
    }
    expect(countFx(world, 'ring')).toBeGreaterThan(ring0);

    // 패가 없으면 기절만 한다
    const t = frostWorld();
    const ms = spawnTestFlock(t.world, [{ enemy: 'jangdak', count: 1 }, { enemy: 'amtak', count: 4 }], 320, 0);
    for (const m of ms) holdStill(m);
    const ld = ms.find((m) => m.leader)!;
    playerCtx(t.player).hit(ld, { damage: 99999 });
    for (const m of ms.filter((x) => x !== ld)) {
      expect(has(m, 'stun')).toBe(true);
      expect(has(m, 'freeze')).toBe(false);
      expect(m.hp).toBe(m.maxHp);
    }
  });

  it('고뿔: 우는 닭을 맞히면 서리 20% × 장, 얼면 울음이 멈춘다', () => {
    const { world, player } = frostWorld();
    giveCard(player, 'goppul');
    const ctx = playerCtx(player);
    const sp = player.stats.get('statusPower');
    const quiet = target(world, 'jangdak', -200, 0, 50);
    ctx.hit(quiet, { damage: 0.5 });
    expect(chillOf(quiet)).toBe(0);

    const e = spawnTestEnemy(world, 'ureumdak', 380, 0, { hpMul: 20 });
    runTicks(world, 900, {}, () => e.crow > 0.05);
    expect(e.crow).toBeGreaterThan(0);
    ctx.hit(e, { damage: 0.5 });
    expect(chillOf(e)).toBeCloseTo(0.2 * sp, 5);
    for (let i = 0; i < 10 && !has(e, 'freeze'); i++) ctx.hit(e, { damage: 0.5 });
    expect(has(e, 'freeze')).toBe(true);
    // 얼어 있는 동안 울음 게이지가 차지 않는다
    const c0 = e.crow;
    runTicks(world, 40);
    expect(e.crow).toBeGreaterThan(0);
    expect(e.crow).toBeLessThanOrEqual(c0 + 1e-9);
  });

  it('핫바지: 받는 피해 -1.5 × 장, 이동 속도 -5% × 장', () => {
    const { world, player } = frostWorld();
    const ms = player.stats.get('moveSpeed');
    giveCard(player, 'hatbaji');
    giveCard(player, 'hatbaji');
    expect(player.stats.get('armor')).toBeCloseTo(3, 5);
    expect(player.stats.get('moveSpeed')).toBeCloseTo(ms * 0.9, 3);
    waitVulnerable(world, player);
    const hp0 = player.hp;
    enemyCtx(world).hurtPlayersIn(null, player.x, player.y, 10, 10);
    expect(hp0 - player.hp).toBeCloseTo(7, 5);
    // 최소 1은 받는다
    waitVulnerable(world, player);
    const hp1 = player.hp;
    enemyCtx(world).hurtPlayersIn(null, player.x, player.y, 10, 2);
    expect(hp1 - player.hp).toBeCloseTo(1, 5);
  });

  it('얼음끌: 언 닭을 맞히면 최대 체력 20%를 깨 내고 둘레 90에 서리 50%, 얼 때마다 한 번', () => {
    const { world, player } = frostWorld();
    giveCard(player, 'eoreumkkeul');
    const ctx = playerCtx(player);
    const sp = player.stats.get('statusPower');
    const e = target(world, 'jangdak', 160, 0, 10);
    const twin = target(world, 'jangdak', -160, 0, 10);
    const near = target(world, 'amtak', 210, 0, 10);
    const far = target(world, 'amtak', 160, 300, 10);
    // 얼지 않았으면 깨지지 않는다
    ctx.hit(twin, { damage: 1 });
    const plain = twin.maxHp - twin.hp;
    expect(plain).toBeGreaterThan(0);
    expect(plain).toBeLessThan(2);

    freeze(player, e);
    const shell0 = countFx(world, 'shell');
    ctx.hit(e, { damage: 1 });
    const chunk = e.maxHp * 0.2 * frostRes(e);
    expect(e.maxHp - e.hp).toBeCloseTo(plain + chunk, 3);
    expect(has(e, 'freeze')).toBe(true);
    expect(chillOf(near)).toBeCloseTo(0.5 * sp, 5);
    expect(chillOf(far)).toBe(0);
    expect(countFx(world, 'shell')).toBeGreaterThan(shell0);
    // 같은 빙결 안에서는 다시 깨지지 않는다
    const hp1 = e.hp;
    ctx.hit(e, { damage: 1 });
    expect(hp1 - e.hp).toBeCloseTo(plain, 3);

    // 정예는 고정 피해 60
    const el = target(world, 'ijang', -200, 250);
    expect(el.elite).toBe(true);
    freeze(player, el);
    const eh = el.hp;
    ctx.hit(el, { damage: 1 });
    const elPlain = physRes(el) * player.stats.get('damage') * player.stats.get('dmgPhys');
    expect(eh - el.hp).toBeCloseTo(elPlain + 60 * frostRes(el), 3);

    // 2장: 최대 체력의 30%, 정예는 90
    giveCard(player, 'eoreumkkeul');
    const e2 = target(world, 'jangdak', -160, -250, 10);
    freeze(player, e2);
    ctx.hit(e2, { damage: 1 });
    expect(e2.maxHp - e2.hp).toBeCloseTo(plain + e2.maxHp * 0.3 * frostRes(e2), 3);
    const el2 = target(world, 'ijang', 200, 250);
    freeze(player, el2);
    const eh2 = el2.hp;
    ctx.hit(el2, { damage: 1 });
    expect(eh2 - el2.hp).toBeCloseTo(elPlain + 90 * frostRes(el2), 3);
  });

  it('석빙고: 얼어 쓰러진 닭마다 보호막 +3, 30까지 (2장 +4, 50까지)', () => {
    const { world, player } = frostWorld();
    giveCard(player, 'seokbinggo');
    const ctx = playerCtx(player);
    const s0 = player.shield;
    const plain = target(world, 'byeongari', 200, 0);
    ctx.hit(plain, { damage: 9999 });
    expect(player.shield).toBe(s0);
    const killFrozen = (n: number): void => {
      for (let i = 0; i < n; i++) {
        const b = target(world, 'byeongari', 200, -200 + i * 30);
        freeze(player, b);
        ctx.hit(b, { damage: 9999 });
        expect(b.dead).toBe(true);
      }
    };
    killFrozen(1);
    expect(player.shield).toBeCloseTo(s0 + 3, 5);
    killFrozen(12);
    expect(player.shield).toBeCloseTo(Math.max(s0, 30), 5);
    giveCard(player, 'seokbinggo');
    killFrozen(2);
    expect(player.shield).toBeCloseTo(Math.max(s0, 38), 5);
    killFrozen(10);
    expect(player.shield).toBeCloseTo(Math.max(s0, 50), 5);
  });

  it('동짓달 긴 밤: 길목마다 한 번, 쓰러질 일격을 없던 일로 하고 2초 무적, 둘레 400을 얼린다', () => {
    const { world, player } = frostWorld();
    giveCard(player, 'dongjitdal');
    const ectx = enemyCtx(world);
    const near = [target(world, 'jangdak', 150, 0, 10), target(world, 'jangdak', -250, 100, 10), target(world, 'amtak', 0, -350, 10)];
    const far = target(world, 'jangdak', 600, 0, 10);
    waitVulnerable(world, player);
    // 쓰러지지 않는 일격에는 쓰지 않는다
    const hp0 = player.hp;
    ectx.hurtPlayersIn(null, player.x, player.y, 10, 10);
    expect(player.hp).toBeCloseTo(hp0 - 10, 5);
    waitVulnerable(world, player);

    const hp1 = player.hp;
    ectx.hurtPlayersIn(null, player.x, player.y, 10, 999);
    expect(player.hp).toBe(hp1);
    expect(player.alive && !player.downed).toBe(true);
    expect(player.iframes).toBeGreaterThan(1.9);
    for (const e of near) expect(has(e, 'freeze')).toBe(true);
    expect(has(far, 'freeze')).toBe(false);
    expect(world.fx.some((f) => f.kind === 'text' && f.str === '아직 밤이다.')).toBe(true);
    expect(world.fx.some((f) => f.kind === 'ring' && f.s === 400)).toBe(true);

    // 같은 길목에서 두 번째는 없다
    waitVulnerable(world, player);
    ectx.hurtPlayersIn(null, player.x, player.y, 10, 999);
    expect(player.hp <= 0 || player.downed || !player.alive).toBe(true);
  });

  it('동짓달 긴 밤: 길목이 바뀌면 다시 쓴다. 방어를 빼고 쓰러지는지 본다', () => {
    const { world, player } = frostWorld();
    giveCard(player, 'hatbaji');
    giveCard(player, 'dongjitdal');
    const ectx = enemyCtx(world);
    waitVulnerable(world, player);
    // 체력 + 방어 1.5 바로 밑: 방어 덕에 쓰러지지 않으니 쓰지 않는다
    const hp0 = player.hp;
    ectx.hurtPlayersIn(null, player.x, player.y, 10, hp0 + 1);
    expect(player.hp).toBeCloseTo(0.5, 5);
    expect(world.fx.some((f) => f.kind === 'text' && f.str === '아직 밤이다.')).toBe(false);
    waitVulnerable(world, player);
    ectx.hurtPlayersIn(null, player.x, player.y, 10, 50);
    expect(player.hp).toBeCloseTo(0.5, 5);
    expect(world.fx.some((f) => f.kind === 'text' && f.str === '아직 밤이다.')).toBe(true);

    world.beginCombat(testSpec({ seed: 9 }));
    world.fx.length = 0;
    waitVulnerable(world, player);
    const hp1 = player.hp;
    ectx.hurtPlayersIn(null, player.x, player.y, 10, 999);
    expect(player.hp).toBe(hp1);
    expect(world.fx.some((f) => f.kind === 'text' && f.str === '아직 밤이다.')).toBe(true);
  });
});

// ── 진짜 싸움 ────────────────────────────────────────────────────────────────
// 아래는 손잡이로 타격을 꽂지 않는다. 밤손님은 새총을 쏘고, 닭은 걷고 덤비고 전조를 내고 친다.
// 같은 씨앗으로 패가 있을 때와 없을 때를 나란히 돌려, 패가 한 일만 차이로 남게 한다.

const T = (s: number): number => Math.round(s / DT);
const aimAt = (p: Player, e: Enemy): number => Math.atan2(e.y - p.y, e.x - p.x);
const nearest = (world: World, p: Player): Enemy | null => {
  let best: Enemy | null = null;
  let bd = Infinity;
  for (const e of world.enemies) {
    if (e.dead || e.spawnT > 0) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best;
};

/**
 * 새총을 pick 이 고른 닭 쪽으로 겨눠 쏘며 n 틱을 돌린다. each 가 true 면 멈춘다.
 * kite > 0 이면 그보다 가까이 온 닭에게서 비스듬히 물러나며 쏜다(붙은 닭은 맞히기 어렵다).
 */
function shootAt(world: World, player: Player, n: number, pick: () => Enemy | null, each?: () => boolean, kite = 0): number {
  return runTicks(
    world,
    n,
    () => {
      const e = pick();
      const aim = e !== null && !e.dead ? aimAt(player, e) : 0;
      const c = kite > 0 ? nearest(world, player) : null;
      let mx = 0;
      let my = 0;
      if (c !== null && Math.hypot(c.x - player.x, c.y - player.y) < kite) {
        const a = aimAt(player, c) + Math.PI * 0.75;
        mx = Math.cos(a);
        my = Math.sin(a);
      }
      return [input({ fire: true, aim, mx, my })];
    },
    each,
  );
}

/** 탄 id 를 모아 센다(사라진 탄도 센다) */
function shardLog(world: World): { seen: Set<number>; peak: number; tick: () => boolean } {
  const out = { seen: new Set<number>(), peak: 0, tick: (): boolean => false };
  out.tick = () => {
    let live = 0;
    for (const p of world.projectiles) {
      if (p.defId !== 'cp.shard' || p.dead) continue;
      out.seen.add(p.id);
      live++;
    }
    out.peak = Math.max(out.peak, live);
    return false;
  };
  return out;
}

const give = (player: Player, id: string, n: number): void => {
  for (let i = 0; i < n; i++) giveCard(player, id);
};

describe('C2 서리 패: 진짜 싸움', () => {
  it('성에: 새총에 맞는 장닭이 서리가 차 얼어붙는다 (패가 없으면 얼지 않는다)', () => {
    const run = (n: number): { frozen: number; first: number } => {
      const { world, player } = frostWorld();
      give(player, 'seonge', n);
      const e = spawnTestEnemy(world, 'jangdak', 320, 0, { hpMul: 20 });
      let frozen = 0;
      let first = -1;
      let t = 0;
      shootAt(world, player, T(4), () => e, () => {
        t++;
        if (has(e, 'freeze')) {
          frozen++;
          if (first < 0) first = t;
        }
        return false;
      });
      return { frozen, first };
    };
    expect(run(0).frozen).toBe(0);
    const one = run(1);
    const five = run(5);
    expect(five.frozen).toBeGreaterThan(T(1.2));
    // 장수가 많을수록 빨리 언다
    expect(five.first).toBeGreaterThan(0);
    expect(one.first < 0 || one.first > five.first).toBe(true);
  });

  it('얼음장: 된서리가 무리에 주는 서리 피해가 3장에 1.3배다', () => {
    const run = (n: number): number => {
      const { world, player } = frostWorld();
      giveCard(player, 'doenseori');
      give(player, 'eoreumjang', n);
      const ms = spawnTestFlock(world, [{ enemy: 'jangdak', count: 1 }, { enemy: 'amtak', count: 4 }], 300, 0);
      const leader = ms.find((m) => m.leader)!;
      const rest = ms.filter((m) => m !== leader);
      let before = 0;
      let lost = -1;
      shootAt(world, player, T(10), () => leader, () => {
        if (leader.dead) {
          lost = before - rest.reduce((a, m) => a + Math.max(0, m.hp), 0);
          return true;
        }
        before = rest.reduce((a, m) => a + Math.max(0, m.hp), 0);
        return false;
      });
      expect(leader.dead).toBe(true);
      return lost;
    };
    const off = run(0);
    const on = run(3);
    expect(off).toBeGreaterThan(0);
    expect(on / off).toBeCloseTo(1.3, 2);
  });

  it('진눈깨비: 서리 낀 암탉이 느려져 늦게 다가온다', () => {
    const run = (n: number): { ticks: number; slowed: boolean } => {
      const { world, player } = frostWorld();
      giveCard(player, 'seonge');
      give(player, 'jinnunkkaebi', n);
      const e = spawnTestEnemy(world, 'amtak', 460, 0, { hpMul: 50 });
      let slowed = false;
      const ticks = shootAt(world, player, T(25), () => e, () => {
        if (has(e, 'slow')) slowed = true;
        return Math.hypot(e.x - player.x, e.y - player.y) < 160;
      });
      return { ticks, slowed };
    };
    const off = run(0);
    const on = run(3);
    expect(off.slowed).toBe(false);
    expect(on.slowed).toBe(true);
    expect(on.ticks).toBeGreaterThan(off.ticks * 1.1);
  });

  it('솜이불: 체력이 함께 늘어, 덤비는 닭 사이에서 오래 버틴다', () => {
    const run = (n: number): number => {
      const { world, player, log } = frostWorld();
      give(player, 'somibul', n);
      runTicks(world, 1);
      expect(player.hp).toBe(player.maxHp);
      for (let i = 0; i < 5; i++) spawnTestEnemy(world, 'amtak', Math.cos(i * 1.26) * 150, Math.sin(i * 1.26) * 150);
      return runTicks(world, T(60), {}, () => log.downed.length > 0);
    };
    const off = run(0);
    const on = run(3);
    expect(off).toBeLessThan(T(60));
    expect(on).toBeGreaterThan(off * 1.15);
  });

  it('동태: 얼려 놓고 쏘면 더 아프게 들어간다', () => {
    const run = (n: number): { lost: number; perFrozen: number; perPlain: number } => {
      const { world, player } = frostWorld();
      give(player, 'seonge', 5);
      give(player, 'dongtae', n);
      const e = spawnTestEnemy(world, 'jangdak', 320, 0, { hpMul: 20 });
      let hp = e.hp;
      let perFrozen = 0;
      let perPlain = 0;
      shootAt(world, player, T(6), () => e, () => {
        const d = hp - e.hp;
        if (d > 0) {
          if (has(e, 'freeze')) perFrozen = Math.max(perFrozen, d);
          else perPlain = Math.max(perPlain, d);
        }
        hp = e.hp;
        return false;
      });
      return { lost: e.maxHp - e.hp, perFrozen, perPlain };
    };
    const off = run(0);
    const on = run(2);
    expect(off.perFrozen).toBeCloseTo(off.perPlain, 5);
    expect(on.perFrozen / on.perPlain).toBeCloseTo(1.3, 2);
    expect(on.lost).toBeGreaterThan(off.lost * 1.05);
  });

  it('서릿발: 얼어 쓰러진 닭마다 조각 6개가 튀고, 패가 없으면 튀지 않는다', () => {
    const run = (n: number): { shards: number; frozenKills: number; peak: number; kills: number } => {
      const { world, player, log } = frostWorld();
      give(player, 'seonge', 5);
      give(player, 'seoritbal', n);
      spawnTestFlock(world, [{ enemy: 'amtak', count: 7 }], 300, 0);
      const sl = shardLog(world);
      shootAt(world, player, T(10), () => nearest(world, player), sl.tick, 220);
      const frozenKills = log.kills.filter((k) => k.statuses.includes('freeze')).length;
      return { shards: sl.seen.size, frozenKills, peak: sl.peak, kills: log.kills.length };
    };
    const off = run(0);
    expect(off.shards).toBe(0);
    expect(off.frozenKills).toBeGreaterThan(0);
    const on = run(1);
    expect(on.frozenKills).toBeGreaterThan(0);
    expect(on.shards).toBe(6 * on.frozenKills);
    // 조각이 둘레를 쳐 더 많이, 더 빨리 쓰러뜨린다
    expect(on.kills).toBeGreaterThanOrEqual(off.kills);
  });

  it('된서리: 새총으로 대장을 잡으면 남은 무리가 그 자리에서 언다 (패가 없으면 기절만)', () => {
    const run = (card: boolean): Enemy[] => {
      const { world, player } = frostWorld();
      if (card) giveCard(player, 'doenseori');
      const ms = spawnTestFlock(world, [{ enemy: 'jangdak', count: 1 }, { enemy: 'amtak', count: 4 }], 300, 0);
      const leader = ms.find((m) => m.leader)!;
      shootAt(world, player, T(10), () => leader, () => leader.dead);
      expect(leader.dead).toBe(true);
      return ms.filter((m) => m !== leader && !m.dead);
    };
    const plain = run(false);
    expect(plain.length).toBeGreaterThan(0);
    for (const m of plain) {
      expect(has(m, 'stun')).toBe(true);
      expect(has(m, 'freeze')).toBe(false);
    }
    const iced = run(true);
    expect(iced.length).toBeGreaterThan(0);
    for (const m of iced) expect(has(m, 'freeze')).toBe(true);
  });

  it('고뿔: 쏘는 동안 우는 닭이 얼어, 울음이 늦게 끝난다', () => {
    const run = (n: number): { done: number; frozeWhileCrowing: boolean } => {
      const { world, player } = frostWorld();
      give(player, 'goppul', n);
      const e = spawnTestEnemy(world, 'ureumdak', 380, 0, { hpMul: 40 });
      const r0 = countFx(world, 'crowRelease');
      let frozeWhileCrowing = false;
      let t = 0;
      let start = -1;
      let done = -1;
      shootAt(world, player, T(30), () => e, () => {
        t++;
        if (start < 0 && e.crow > 0) start = t;
        if (e.crow > 0 && has(e, 'freeze')) frozeWhileCrowing = true;
        if (countFx(world, 'crowRelease') > r0) {
          done = t;
          return true;
        }
        return false;
      });
      expect(start).toBeGreaterThan(0);
      expect(done).toBeGreaterThan(0);
      return { done: done - start, frozeWhileCrowing };
    };
    const off = run(0);
    const on = run(1);
    expect(off.frozeWhileCrowing).toBe(false);
    expect(on.frozeWhileCrowing).toBe(true);
    // 빙결 1.6초 동안 게이지가 멈춘다
    expect(on.done - off.done).toBeGreaterThanOrEqual(T(1.5));
  });

  it('핫바지: 덤비는 닭에게 덜 다치고, 걸음은 굼뜨다', () => {
    const hurt = (n: number): number => {
      const { world, player } = frostWorld();
      give(player, 'hatbaji', n);
      for (let i = 0; i < 4; i++) spawnTestEnemy(world, 'amtak', Math.cos(i * 1.57) * 140, Math.sin(i * 1.57) * 140, { hpMul: 50 });
      runTicks(world, T(5));
      return player.damageTaken;
    };
    const walk = (n: number): number => {
      const { world, player } = frostWorld();
      give(player, 'hatbaji', n);
      const x0 = player.x;
      runTicks(world, T(1), { mx: 1 });
      return player.x - x0;
    };
    const off = hurt(0);
    const on = hurt(3);
    expect(off).toBeGreaterThan(20);
    expect(on).toBeLessThan(off * 0.75);
    expect(walk(3) / walk(0)).toBeCloseTo(0.85, 2);
  });

  it('얼음끌: 얼어붙은 장닭이 한 번 깨져 최대 체력의 20%를 잃는다', () => {
    const run = (n: number): { lost: number; shells: number; e: Enemy } => {
      const { world, player } = frostWorld();
      give(player, 'seonge', 5);
      give(player, 'eoreumkkeul', n);
      const e = spawnTestEnemy(world, 'jangdak', 320, 0, { hpMul: 20 });
      const s0 = countFx(world, 'shell');
      shootAt(world, player, T(6), () => e);
      return { lost: e.maxHp - e.hp, shells: countFx(world, 'shell') - s0, e };
    };
    const off = run(0);
    const on = run(1);
    expect(off.shells).toBe(0);
    expect(on.shells).toBeGreaterThan(0);
    // 깰 때마다 정확히 20%: 나머지는 같은 씨앗의 같은 싸움이다
    expect(on.lost - off.lost).toBeCloseTo(on.shells * on.e.maxHp * 0.2 * frostRes(on.e), 3);
  });

  it('석빙고: 얼어 쓰러진 암탉마다 보호막이 3씩 쌓인다', () => {
    const run = (n: number): { shield: number; frozenKills: number } => {
      const { world, player, log } = frostWorld();
      give(player, 'seonge', 5);
      give(player, 'seokbinggo', n);
      spawnTestFlock(world, [{ enemy: 'amtak', count: 6 }], 300, 0);
      // 닭이 닿아 보호막이 깎이기 전에 센다
      shootAt(world, player, T(10), () => nearest(world, player), () => log.kills.length >= 3, 220);
      return { shield: player.shield, frozenKills: log.kills.filter((k) => k.statuses.includes('freeze')).length };
    };
    const off = run(0);
    expect(off.shield).toBe(0);
    const on = run(1);
    expect(on.frozenKills).toBeGreaterThan(0);
    expect(on.shield).toBeCloseTo(3 * on.frozenKills, 5);
  });

  it('동짓달 긴 밤: 닭에게 쓰러질 일격을 흘리고 2초 무적, 둘레가 얼어 한동안 더 버틴다', () => {
    const SAY = '아직 밤이다.';
    const run = (card: boolean): { down: number; saved: number; frozen: number; farFrozen: boolean; iframes: number; hp: number } => {
      const { world, player, log } = frostWorld();
      if (card) giveCard(player, 'dongjitdal');
      waitVulnerable(world, player);
      // 시험의 손: 다음 한 대면 쓰러지게 체력을 깎아 둔다
      player.hp = 6;
      const mates = [0, 1, 2, 3].map((i) => spawnTestEnemy(world, 'amtak', Math.cos(i * 1.57) * 170, Math.sin(i * 1.57) * 170, { hpMul: 50 }));
      const far = target(world, 'jangdak', 0, 620, 10);
      let t = 0;
      let saved = -1;
      let frozen = 0;
      let farFrozen = false;
      let iframes = 0;
      let hp = 0;
      runTicks(world, T(30), {}, () => {
        t++;
        if (saved < 0 && world.fx.some((f) => f.kind === 'text' && f.str === SAY)) {
          saved = t;
          frozen = mates.filter((m) => has(m, 'freeze')).length;
          farFrozen = has(far, 'freeze');
          iframes = player.iframes;
          hp = player.hp;
        }
        return log.downed.length > 0;
      });
      return { down: log.downed.length > 0 ? t : -1, saved, frozen, farFrozen, iframes, hp };
    };
    const off = run(false);
    expect(off.down).toBeGreaterThan(0);
    expect(off.saved).toBe(-1);
    const on = run(true);
    // 패가 없을 때 쓰러뜨린 바로 그 일격을 흘렸다
    expect(on.saved).toBe(off.down);
    expect(on.hp).toBe(6);
    expect(on.iframes).toBeGreaterThan(1.9);
    expect(on.frozen).toBe(4);
    expect(on.farFrozen).toBe(false);
    // 두 번째는 막지 못한다. 무적 2초와 빙결이 지난 뒤에야 쓰러진다
    expect(on.down).toBeGreaterThan(on.saved + T(2));
  });
});

describe('C2 서리 패: 다른 콘텐츠와 함께', () => {
  const said = (world: World): boolean => world.fx.some((f) => f.kind === 'text' && f.str === '아직 밤이다.');

  it('동짓달 긴 밤 + 섶 지고 불로: 먼저 얻었어도 맨 뒤에 돌아, 섶이 키운 피해로 쓰러질 일격을 막는다', () => {
    const { world, player } = frostWorld();
    giveCard(player, 'dongjitdal');
    giveCard(player, 'seopjigo');
    waitVulnerable(world, player);
    player.hp = 10;
    const boom = countFx(world, 'explode');
    // 9 는 버틸 피해지만 섶이 ×1.15 로 키워 10.35 가 된다
    enemyCtx(world).hurtPlayersIn(null, player.x, player.y, 10, 9);
    expect(said(world)).toBe(true);
    expect(player.hp).toBe(10);
    // 없던 일이 된 일격이라 섶도 터지지 않는다
    expect(countFx(world, 'explode')).toBe(boom);
  });

  it('동짓달 긴 밤 + 되살아나기: 동짓달이 먼저 쓰이고, 되살아나기는 남아 다음 일격에 쓰인다', () => {
    const { world, player, log } = frostWorld();
    giveCard(player, 'dongjitdal');
    player.stats.setMods('revive-test', [{ stat: 'revives', add: 1 }]);
    waitVulnerable(world, player);
    const ectx = enemyCtx(world);
    ectx.hurtPlayersIn(null, player.x, player.y, 10, 999);
    expect(said(world)).toBe(true);
    expect(player.stats.get('revives')).toBe(1);
    expect(countFx(world, 'revive')).toBe(0);
    waitVulnerable(world, player);
    ectx.hurtPlayersIn(null, player.x, player.y, 10, 999);
    expect(countFx(world, 'revive')).toBe(1);
    expect(player.stats.get('revives')).toBe(0);
    expect(log.downed.length).toBe(0);
  });

  it('서리 패를 다 쥐고 기준 콘텐츠(족제비 · 새총 · 쥐불놀이)로 진짜 길목을 싸운다: 같은 씨앗이면 같은 싸움이다', () => {
    const KIT: Array<[string, number]> = [
      ['seonge', 5],
      ['eoreumjang', 2],
      ['jinnunkkaebi', 2],
      ['somibul', 1],
      ['dongtae', 2],
      ['seoritbal', 3],
      ['doenseori', 2],
      ['goppul', 1],
      ['hatbaji', 1],
      ['eoreumkkeul', 2],
      ['seokbinggo', 2],
      ['dongjitdal', 1],
    ];
    const play = (): Record<string, number | boolean> => {
      // 연출가가 무리를 내보내는 진짜 길목. 출발 재주와 밤손님 솜씨도 그대로 둔다
      const { world, player, log } = makeTestWorld({ seed: 5, idle: false });
      for (const [id, n] of KIT) give(player, id, n);
      const sl = shardLog(world);
      const frames: Array<ReturnType<typeof input> | null> = [];
      let ticks = 0;
      let shells = 0;
      let rings = 0;
      let maxShield = 0;
      let frozenTicks = 0;
      while (ticks < T(90) && !log.cleared && !log.wiped) {
        botInputs(world, frames, 1);
        world.step(frames);
        ticks++;
        sl.tick();
        maxShield = Math.max(maxShield, player.shield);
        for (const e of world.enemies) if (!e.dead && has(e, 'freeze')) frozenTicks++;
        for (const f of world.fx) {
          if (f.kind === 'shell') shells++;
          if (f.kind === 'ring') rings++;
        }
        world.fx.length = 0;
      }
      const frozenKills = log.kills.filter((k) => k.statuses.includes('freeze')).length;
      return {
        ticks,
        cleared: log.cleared,
        wiped: log.wiped,
        kills: log.kills.length,
        frozenKills,
        usurps: log.kills.filter((k) => k.leader).length,
        shards: sl.seen.size,
        peak: sl.peak,
        shells,
        rings,
        maxShield,
        frozenTicks,
        hp: player.hp,
        shield: player.shield,
      };
    };
    const a = play();
    expect(play()).toEqual(a);
    expect(a.cleared).toBe(true);
    expect(a.kills).toBeGreaterThan(10);
    expect(a.usurps).toBeGreaterThan(0);
    expect(a.frozenKills).toBeGreaterThan(0);
    // 서릿발 3장: 얼어 쓰러진 닭마다 조각 10개. 조각이 또 얼려 쓰러뜨려도 끝없이 불어나지 않는다
    expect(a.shards).toBe(10 * (a.frozenKills as number));
    expect(a.peak).toBeLessThan(150);
    expect(a.shells).toBeGreaterThan(0);
    expect(a.maxShield).toBeLessThanOrEqual(50);
  });
});
