/**
 * 우두머리가 쓰러지는 동안(휴전)과 그 끝.
 *  - 쓰러지는 우두머리 · 곁닭(몸의 일부) · 호위 · 남은 닭에는 아무것도 닿지 않는다: 피해 · 번쩍임 · 숫자가 없고,
 *    재주 · 아군 · 따라가는 탄이 겨누지 않으며, 날아가던 탄은 그냥 지나간다. 지속 피해도 멎는다.
 *  - 쓰러지는 동안 들어온 낟알은 붙잡아 두었다가, 몸이 걷히고 다 이룬 표시가 선 다음에 넘긴다(단계 올림이 그 뒤에 온다).
 *  - 남은 보통 닭은 우두머리가 가라앉을 때 물러나고, 끝에 터지지 않고 걷힌다(처치 셈은 그대로). 끝난 뒤 움직이는 닭이 없다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { beginBossDeath, XP_HOLD_AFTER } from '@/sim/boss';
import type { SimEnemy, SimPlayer, SimProjectile, SimZone } from '@/sim/internal';
import { syncStats } from '@/sim/players';
import { Enemies } from '@/sim/registry';
import { countFx, makeTestWorld, playerCtx, removeSkill, runTicks, spawnTestEnemy, spawnTestFlock } from '@/sim/testkit';
import type { TestLog } from '@/sim/testkit';
import { pilotStep, Run } from '@/sim/run';
import { DT } from '@/sim/types';
import type { InputFrame } from '@/input/types';
import type { World } from '@/sim/world';

const sec = (s: number): number => Math.round(s / DT);

/** 우두머리 싸움을 열고 등장이 끝날 때까지 돌린다. 밤손님은 무적 시간이 아니라 큰 최대 체력으로 버틴다 */
function fight(bossId: string, act: number, idle = true): { world: World; boss: SimEnemy; log: TestLog; me: SimPlayer } {
  const { world, log } = makeTestWorld({ seed: 7, players: 1, idle, spec: { objective: 'boss', kind: 'boss', bossId, act } });
  const me = world.players[0];
  for (const s of [...me.skills]) removeSkill(me, s.defId);
  me.stats.setMods('test', [{ stat: 'maxHp', add: 100000 }]);
  syncStats(me);
  me.hp = me.maxHp;
  const boss = world.getEnemy(world.combat.bossId)! as SimEnemy;
  runTicks(world, sec(10), {}, () => boss.boss!.introT <= 0 && !boss.boss!.invuln);
  return { world, boss, log, me };
}

const die = (world: World, boss: SimEnemy): void => beginBossDeath(world, boss, 0, { kind: 'env', id: 'world' });

/** 곁닭이 아닌(낟알을 주는) 보통 닭 하나의 id */
function plainHen(): string {
  return Enemies.all().find((d) => d.xp > 0 && !d.id.startsWith('guide-') && d.look.body === 'hen' && (d.attacks?.length ?? 0) > 0)!.id;
}

const live = (w: World): SimEnemy[] => w.enemies.filter((e) => !e.dead);

describe('쓰러지는 우두머리와 그 곁에는 아무것도 닿지 않는다', () => {
  it('피해 · 번쩍임 · 숫자가 없고, 찾기는 아무것도 돌려주지 않는다 (우두머리 · 곁닭 · 호위 · 남은 닭)', () => {
    const { world, boss, me } = fight('banban', 2);
    // 반반의 튀긴 쪽(곁닭, 몸의 일부)과 보통 닭, 호위 무리
    const partner = world.enemies.find((e) => !e.dead && e !== boss && e.def.xp === 0)!;
    expect(partner).toBeDefined();
    const hen = spawnTestEnemy(world, plainHen(), me.x + 140, me.y) as SimEnemy;
    const escorts = spawnTestFlock(world, [{ enemy: plainHen(), count: 2 }], me.x - 160, me.y) as SimEnemy[];
    world.director!.escorts.add(escorts[0].flock!);
    // 지속 피해는 쓰러지기 전에 걸어 둔다
    const ctx = playerCtx(me);
    ctx.applyStatus(partner, { id: 'burn', power: 4, duration: 6 });
    ctx.applyStatus(hen, { id: 'poison', power: 4, duration: 6 });
    runTicks(world, 2);

    die(world, boss);
    runTicks(world, 2);
    expect(world.truce).toBe(true);
    const all = [boss, partner, hen, ...escorts];
    for (const e of all) e.flashT = 0;
    const hp = all.map((e) => e.hp);
    const hits = countFx(world, 'hit');

    // 직접 치기 · 범위 · 탄 · 따라가는 탄
    for (const e of all) ctx.hit(e, { damage: 500, raw: true });
    ctx.hitCircle(partner.x, partner.y, 400, { damage: 500, raw: true });
    ctx.hitCone(me.x, me.y, 0, Math.PI * 2, 900, { damage: 500, raw: true });
    ctx.hitLine(me.x, me.y, Math.atan2(hen.y - me.y, hen.x - me.x), 900, 80, { damage: 500, raw: true });
    const shot = ctx.shoot({ proj: 'p.pebble', x: hen.x - 60, y: hen.y, angle: 0, speed: 600, damage: 500, range: 300, raw: true })!;
    const homer = ctx.shoot({ proj: 'p.smokecat', x: partner.x + 200, y: partner.y + 200, angle: 0, speed: 300, damage: 500, life: 3, raw: true }) as SimProjectile;
    const pierce = shot.pierce;
    // 찾기
    expect(world.nearestEnemy(me.x, me.y)).toBeNull();
    expect(world.nearestEnemy(partner.x, partner.y, 300)).toBeNull();
    expect(ctx.nearestEnemy(hen.x, hen.y)).toBeNull();
    expect(world.enemiesInCircle(partner.x, partner.y, 2000)).toEqual([]);
    runTicks(world, 20);
    // 남은 것이 쓰러지는 닭뿐이면 재주가 나가지 않는다(겨눌 것이 없다)
    expect(world.targets).toBe(0);
    expect(all.map((e) => e.hp)).toEqual(hp);
    for (const e of all) expect(e.flashT).toBe(0);
    expect(countFx(world, 'hit')).toBe(hits);
    // 탄은 맞히지 않고 지나갔다(꿰뚫기를 쓰지 않았다). 따라가는 탄은 쓰러지는 닭 쪽으로 꺾이지 않는다
    expect(shot.pierce).toBe(pierce);
    expect(shot.dead || shot.x > hen.x + 20).toBe(true);
    expect(homer.homeId).toBe(-1);
    expect(homer.angle).toBe(0);
    // 지속 피해도 멎었다
    runTicks(world, sec(1));
    expect(partner.hp).toBe(hp[1]);
    expect(hen.hp).toBe(hp[2]);
  });

  it('몸이 다 쓰러지는 우두머리(체력 0)는 휴전 밖이어도(둘째 우두머리 따위) 겨눠지지 않는다', () => {
    const { world, boss, me } = fight('ogol', 4);
    const hen = spawnTestEnemy(world, plainHen(), me.x + 300, me.y) as SimEnemy;
    die(world, boss);
    // 이 싸움의 우두머리가 아닌 것처럼 휴전을 풀어 두어도, 체력이 다한 우두머리는 빠진다
    world.truce = false;
    world.grid.rebuild(world.enemies);
    expect(world.nearestEnemy(boss.x, boss.y, 50)).toBeNull();
    expect(world.enemiesInCircle(boss.x, boss.y, 50).includes(boss)).toBe(false);
    expect(world.nearestEnemy(boss.x, boss.y)).toBe(hen);
  });
});

describe('단계 올림은 쓰러지는 연출이 끝난 뒤에 온다', () => {
  it('쓰러지는 동안 들어온 낟알은 몸이 걷히고 다 이룬 표시가 선 다음에 넘어간다', () => {
    // 다 이룬 표시(objective)는 연출가가 낸다
    const { world, boss, log } = fight('ogol', 4, false);
    die(world, boss);
    runTicks(world, 3);
    const before = log.xp;
    // 줍기(pickups.ts)가 부르는 훅
    world.hooks.xp(40);
    runTicks(world, 30);
    expect(log.xp).toBe(before);
    let goneAt = -1;
    let objectiveAt = -1;
    let xpAt = -1;
    let clearedAt = -1;
    runTicks(world, sec(12), {}, () => {
      if (goneAt < 0 && boss.dead) goneAt = world.tick;
      if (objectiveAt < 0 && countFx(world, 'objective') > 0) objectiveAt = world.tick;
      if (xpAt < 0 && log.xp >= before + 40) xpAt = world.tick;
      if (clearedAt < 0 && log.cleared) clearedAt = world.tick;
      return xpAt >= 0 && objectiveAt >= 0 && clearedAt >= 0;
    });
    expect(goneAt).toBeGreaterThan(0);
    expect(objectiveAt).toBeGreaterThanOrEqual(goneAt);
    expect(xpAt).toBeGreaterThan(objectiveAt);
    expect(xpAt - goneAt).toBeGreaterThanOrEqual(sec(XP_HOLD_AFTER) - 1);
    // 남은 낟알이 날아오는 정리 시간 동안에도 붙잡는다: 싸움이 닫히는 그 틱에 한꺼번에 넘어간다
    expect(xpAt).toBe(clearedAt);
    // 붙잡아 둔 것은 한 알도 잃지 않는다
    expect(log.xp).toBeGreaterThanOrEqual(before + 40);
  });

  it('판: 쓰러지는 동안 단계가 차도 고르기(levelup)는 몸이 걷히고 다 이룬 표시가 선 뒤에 열리고, 보상은 그 뒤에 온다', () => {
    const run = Run.create(
      {
        seed: 'death-calm',
        mode: 'story',
        depth: 0,
        whims: [],
        players: [{ slot: 0, name: '시험', charId: 'jokjebi', local: true }],
        metaMods: [[]],
        perks: [[]],
        unlocked: [],
      },
      { seenStory: () => true },
    );
    const node = run.choices()[0];
    node.kind = 'boss';
    node.bossId = 'ogol';
    run.pickNode(node.id);
    expect(run.phase).toBe('combat');
    const world = run.world;
    const me = world.players[0];
    for (const s of [...me.skills]) removeSkill(me, s.defId);
    me.stats.setMods('test', [{ stat: 'maxHp', add: 100000 }]);
    syncStats(me);
    me.hp = me.maxHp;
    const idle: InputFrame = { mx: 0, my: 0, aim: 0, aimDist: 200, fire: false, dash: false, skill: false, interact: false };
    const boss = world.getEnemy(world.combat.bossId)! as SimEnemy;
    for (let i = 0; i < sec(10) && (boss.boss!.introT > 0 || boss.boss!.invuln); i++) run.step([idle]);
    run.xp = run.xpNext - 1;
    const level = run.level;
    die(world, boss);
    run.step([idle]);
    // 쓰러지는 동안 주운 낟알로 단계가 찬다
    world.hooks.xp(10);
    // 멀리 떨어진 큰 낟알: 싸움이 닫히는 정리 시간에야 날아와 단계를 한 번 더 채운다
    world.dropPickup('xp', me.x > 0 ? me.x - 700 : me.x + 700, me.y, run.xpNext * 4);
    let goneAt = -1;
    let objectiveAt = -1;
    let ringAt = -1;
    for (let i = 0; i < sec(14) && run.phase === 'combat'; i++) {
      run.step([idle]);
      if (goneAt < 0 && boss.dead) goneAt = world.tick;
      if (objectiveAt < 0 && countFx(world, 'objective') > 0) objectiveAt = world.tick;
      if (ringAt < 0 && countFx(world, 'levelUp') > 0) ringAt = world.tick;
    }
    expect(run.phase).toBe('levelup');
    expect(run.level).toBeGreaterThanOrEqual(level + 2);
    expect(goneAt).toBeGreaterThan(0);
    expect(objectiveAt).toBeGreaterThanOrEqual(goneAt);
    expect(ringAt).toBeGreaterThan(objectiveAt);
    expect(world.tick - goneAt).toBeGreaterThanOrEqual(sec(XP_HOLD_AFTER) - 1);
    // 다 고르면 싸움은 이미 닫혔다: 보상으로 간다
    const seen: string[] = [];
    for (let i = 0; i < sec(30) && run.phase !== 'map' && run.phase !== 'ended'; i++) {
      if (seen[seen.length - 1] !== run.phase) seen.push(run.phase);
      if (run.phase === 'combat') run.step([idle]);
      else if (!pilotStep(run)) break;
    }
    expect(seen[0]).toBe('levelup');
    expect(seen).toContain('offer');
    expect(seen.indexOf('offer')).toBeGreaterThan(0);
    // 고르기를 닫은 뒤 싸움이 잠깐 다시 돌다가 남은 낟알로 또 오르는 일이 없다: 단계 올림이 내리 이어진 뒤 보상
    expect(seen).not.toContain('combat');
  });

  it('싸움을 접으면 붙잡아 둔 낟알을 넘긴다', () => {
    const { world, boss, log } = fight('ogol', 4);
    die(world, boss);
    runTicks(world, 3);
    const before = log.xp;
    world.hooks.xp(25);
    expect(log.xp).toBe(before);
    world.endCombat();
    expect(log.xp).toBe(before + 25);
  });
});

describe('휴전의 끝: 남은 닭은 조용히 물러난다', () => {
  it('보통 닭은 우두머리가 가라앉을 때 달아나고, 끝에 터지지 않고 걷힌다. 처치 셈은 그대로이고 끝난 뒤 움직이는 닭이 없다', () => {
    const { world, boss, log, me } = fight('ogol', 4);
    const id = plainHen();
    const hens = [0, 1, 2].map((i) => spawnTestEnemy(world, id, me.x + 200 + i * 60, me.y + 120) as SimEnemy);
    runTicks(world, 2);
    die(world, boss);
    runTicks(world, sec(6), {}, () => boss.anim === 'burrow');
    expect(boss.anim).toBe('burrow');
    runTicks(world, 2);
    for (const h of hens) expect(h.fleeT).toBeGreaterThan(0);
    const kills = countFx(world, 'kill');
    const bigs = countFx(world, 'killBig');
    const leaders = countFx(world, 'leaderDown');
    const counted = log.kills.length;
    const hp0 = me.hp;
    runTicks(world, sec(4), {}, () => boss.dead);
    expect(boss.dead).toBe(true);
    // 걷힐 때 처치로 센다(우두머리 하나 + 보통 닭 셋), 터지는 연출은 없다
    expect(log.kills.length - counted).toBe(1 + hens.length);
    expect(countFx(world, 'kill')).toBe(kills);
    expect(countFx(world, 'killBig')).toBe(bigs);
    expect(countFx(world, 'leaderDown')).toBe(leaders);
    expect(countFx(world, 'spawnPoof')).toBeGreaterThanOrEqual(hens.length);
    expect(live(world)).toEqual([]);
    runTicks(world, sec(1));
    expect(live(world)).toEqual([]);
    expect(me.hp).toBe(hp0);
  });

  it('휴전 동안 닭은 공격을 걸지 않고 밤손님에게 닿지 않는다', () => {
    const { world, boss, me } = fight('ogol', 4);
    const id = plainHen();
    for (let i = 0; i < 4; i++) spawnTestEnemy(world, id, me.x + (i - 1.5) * 20, me.y + 10);
    runTicks(world, 2);
    die(world, boss);
    const hp0 = me.hp;
    let acting = 0;
    runTicks(world, sec(8), {}, () => {
      for (const e of world.enemies) if (!e.dead && e !== boss && e.teleZone !== null && !e.teleZone.dead) acting++;
      return boss.dead;
    });
    expect(boss.dead).toBe(true);
    expect(acting).toBe(0);
    expect(me.hp).toBe(hp0);
    expect(live(world)).toEqual([]);
  });
});

describe('흰닭의 띠는 제 수명대로 걷히고, 쓰러진 뒤에는 힘이 없다', () => {
  it('outlive 띠: 우두머리가 쓰러진 뒤에도 남지만 피해 · 둔화가 없다', () => {
    const { world, boss, me } = fight('huindak', 3);
    const bands = (): SimZone[] => world.zones.filter((z) => !z.dead && z.team === 1 && z.duration > 0 && z.age >= z.delay && z.damage > 0);
    runTicks(world, sec(20), {}, () => bands().length > 0);
    const armed = bands();
    expect(armed.length).toBeGreaterThan(0);
    die(world, boss);
    const kept = armed.filter((z) => !z.dead);
    expect(kept.length).toBeGreaterThan(0);
    for (const z of kept) {
      expect(z.damage).toBe(0);
      expect(z.slow).toBe(0);
      expect(z.status).toBeNull();
    }
    // 띠 한가운데에 서 있어도 아프지 않다(쓰러지는 동안에도, 몸이 걷힌 뒤에도)
    const z = kept[0];
    me.x = z.x;
    me.y = z.y;
    const hp0 = me.hp;
    runTicks(world, sec(8), {}, () => boss.dead);
    expect(boss.dead).toBe(true);
    runTicks(world, sec(1));
    expect(me.hp).toBe(hp0);
  });
});

describe('쓰러지는 동안 머리 위의 말은 뜨지 않는다', () => {
  it('재주의 외침(say)과 머리 위 글자는 휴전 동안 내지 않는다. 휴전 전에는 낸다', () => {
    const { world, boss, me } = fight('ogol', 4);
    const ctx = playerCtx(me);
    const n0 = countFx(world, 'text');
    ctx.say({ ko: '모.' });
    expect(countFx(world, 'text')).toBe(n0 + 1);
    die(world, boss);
    const n1 = countFx(world, 'text');
    // 던져 둔 윷가락이 쓰러진 뒤에 떨어져도 "모."가 뜨지 않는다
    ctx.say({ ko: '모.' });
    ctx.fx('text', me.x, me.y - 34, { str: '9' });
    expect(countFx(world, 'text')).toBe(n1);
    // 다른 연출(재주가 떨어진 고리 같은 것)은 그대로 쌓인다
    const rings = countFx(world, 'ring');
    ctx.fx('ring', me.x, me.y, { s: 60 });
    expect(countFx(world, 'ring')).toBe(rings + 1);
  });
});
