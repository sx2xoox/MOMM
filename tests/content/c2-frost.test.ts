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
  makeTestWorld,
  playerCtx,
  removeSkill,
  runTicks,
  spawnTestEnemy,
  spawnTestFlock,
  testSpec,
} from '@/sim/testkit';
import type { Enemy, Player, StatusId } from '@/sim/types';
import type { World } from '@/sim/world';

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

    // 2장: 최대 체력의 30%
    giveCard(player, 'eoreumkkeul');
    const e2 = target(world, 'jangdak', -160, -250, 10);
    freeze(player, e2);
    ctx.hit(e2, { damage: 1 });
    expect(e2.maxHp - e2.hp).toBeCloseTo(plain + e2.maxHp * 0.3 * frostRes(e2), 3);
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
