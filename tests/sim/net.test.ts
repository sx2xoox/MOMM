/**
 * 함께하기의 권한 나눔: 방장 월드와 손님 월드를 편지함(outbox)으로 이어 놓고 본다.
 *  - 닭의 판단·체력·떨어뜨리기는 방장만 한다. 손님은 복제본을 세울 뿐이다.
 *  - 제 밤손님의 탄·피격·줍기는 그 기기가 판정하고, 결과를 방장에 보낸다.
 * 실제 전송(순서·지연·보간)은 net 층의 몫이고, 여기서는 월드의 들머리들이 맞물리는지만 본다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import type { InputFrame } from '@/input/types';
import { World } from '@/sim';
import type { NetEnemyState, WorldHooks } from '@/sim';
import type { SimEnemy, SimPlayer } from '@/sim/internal';
import type { CombatSpec, KillEvent } from '@/sim/types';
import { spawnFlock } from '@/sim/director';
import { enemyCtx, input, playerCtx, testSpec } from '@/sim/testkit';
import { botInput } from '../../tools/bot/bot';

interface Side {
  world: World;
  xp: number;
  coins: number;
  kills: Array<{ ev: KillEvent; slot: number }>;
  cleared: boolean;
  wiped: boolean;
}

function side(isHost: boolean, seed: number): Side {
  const s: Side = { world: null as unknown as World, xp: 0, coins: 0, kills: [], cleared: false, wiped: false };
  const hooks: Partial<WorldHooks> = {
    xp: (n) => {
      s.xp += n;
    },
    coins: (_slot, n) => {
      s.coins += n;
    },
    kill: (ev, slot) => {
      s.kills.push({ ev, slot });
    },
    cleared: () => {
      s.cleared = true;
    },
    wiped: () => {
      s.wiped = true;
    },
  };
  s.world = new World({ seed, isHost, hooks });
  s.world.outbox.enabled = true;
  return s;
}

/** 방장(자리 0)과 손님(자리 1). 두 기기 모두 두 밤손님을 알고, 제 것만 움직인다 */
function pair(spec: Partial<CombatSpec> = {}, idle = true): { host: Side; guest: Side; spec: CombatSpec } {
  const full = testSpec({ seed: 21, ...spec });
  const host = side(true, 21);
  const guest = side(false, 21);
  for (const [s, mine] of [
    [host, 0],
    [guest, 1],
  ] as Array<[Side, number]>) {
    for (let slot = 0; slot < 2; slot++) {
      s.world.addPlayer({ slot, name: `손님${slot + 1}`, charId: 'jokjebi', local: slot === mine, metaMods: [], perks: [] });
    }
    s.world.beginCombat(full);
  }
  if (idle) host.world.director!.done = true;
  // 싸움을 열면서 방장이 쌓은 편지(우두머리·울음닭·사냥감의 등장)는 첫 배달에 간다
  return { host, guest, spec: full };
}

const snapshots: NetEnemyState[] = [];

/** 한 틱 치 편지를 서로에게 전한다 */
function deliver(host: World, guest: World): void {
  const h = host.outbox;
  const g = guest.outbox;
  // 방장 → 손님
  for (const n of h.enemySpawns) guest.spawnReplicaEnemy(n);
  for (const s of host.snapshotEnemies(snapshots)) guest.applyEnemyState(s);
  for (const d of h.enemyDeaths) guest.removeEnemyById(d.id, d);
  for (const n of h.enemyShots) guest.spawnRemoteProjectile(n, 1);
  for (const n of h.enemyZones) guest.spawnRemoteZone(n);
  guest.applyEnemyStrikes(h.strikes);
  for (const n of h.pickupSpawns) guest.spawnReplicaPickup(n);
  for (const n of h.pickupGone) guest.removePickupById(n.id);
  for (const ev of h.flockEvents) guest.applyFlockEvent(ev);
  for (const id of h.propBreaks) guest.breakPropById(id);
  for (const n of h.shots) guest.spawnRemoteProjectile(n, 0);
  for (const n of h.zones) guest.spawnRemoteZone(n);
  guest.applyPlayerState(host.snapshotPlayer(0)!);
  guest.applyCombatState(host.combat);
  h.clear();
  // 손님 → 방장 (여기서 방장이 새로 쌓는 편지 — 쓰러짐, 주워 감 — 는 다음 번에 간다)
  host.applyRemoteHits(g.hits);
  host.applyEatenBullets(g.eatenBullets);
  host.applyPickupTakes(1, g.pickupTakes);
  for (const n of g.shots) host.spawnRemoteProjectile(n, 0);
  for (const n of g.zones) host.spawnRemoteZone(n);
  host.applyPlayerState(guest.snapshotPlayer(1)!);
  g.clear();
}

function stepBoth(host: World, guest: World, hostIn: InputFrame | null, guestIn: InputFrame | null): void {
  host.step([hostIn, null]);
  guest.step([null, guestIn]);
  host.fx.length = 0;
  guest.fx.length = 0;
  deliver(host, guest);
}

describe('손님 기기', () => {
  it('닭을 스스로 내보내지도, 움직이지도 않는다', () => {
    const { guest } = pair({ objective: 'purge' }, false);
    for (let i = 0; i < 300; i++) guest.world.step([null, input()]);
    expect(guest.world.enemies.length).toBe(0);
    expect(enemyCtx(guest.world).spawn('byeongari', 100, 0)).toBeNull();
    // 싸움터와 소품은 같은 주문서에서 같은 모양으로 나온다
    const { host, guest: g2 } = pair({ objective: 'purge' });
    expect(g2.world.arena).toEqual(host.world.arena);
    expect(g2.world.props.map((p) => [p.id, p.x, p.y])).toEqual(host.world.props.map((p) => [p.id, p.x, p.y]));
  });

  it('방장이 내보낸 닭의 복제본을 세우고, 스냅숏대로 옮긴다', () => {
    const { host, guest } = pair();
    const e = enemyCtx(host.world).spawn('amtak', 300, 0, { spawnT: 0, affixes: ['dandanhan'] })!;
    deliver(host.world, guest.world);
    const r = guest.world.getEnemy(e.id)!;
    expect(r).not.toBeNull();
    expect(r.defId).toBe('amtak');
    expect(r.auth).toBe(false);
    expect(r.maxHp).toBe(e.maxHp);
    expect(r.affixes).toEqual(['dandanhan']);
    for (let i = 0; i < 60; i++) stepBoth(host.world, guest.world, input(), input());
    // 방장에서는 걸어왔고, 손님 쪽 복제본도 같은 자리에 있다
    expect(e.x).not.toBe(300);
    expect(r.x).toBe(e.x);
    expect(r.y).toBe(e.y);
    expect(r.anim).toBe(e.anim);
  });

  it('제 탄으로 맞힌 것은 방장에 알리고, 방장이 체력을 깎는다', () => {
    const { host, guest } = pair();
    const e = enemyCtx(host.world).spawn('amtak', 300, 0, { spawnT: 0 })! as SimEnemy;
    e.baseSpeed = 0;
    e.attacks = null;
    deliver(host.world, guest.world);
    const gp = guest.world.getPlayer(1)!;
    guest.world.grid.rebuild(guest.world.enemies);
    playerCtx(gp).hit(guest.world.getEnemy(e.id)!, { damage: 12, raw: true });
    expect(guest.world.outbox.hits.length).toBe(1);
    expect(guest.world.outbox.hits[0]).toMatchObject({ enemyId: e.id, damage: 12, slot: 1 });
    // 방장에는 아직 닿지 않았다
    expect(e.hp).toBe(e.maxHp);
    deliver(host.world, guest.world);
    expect(e.hp).toBe(e.maxHp - 12);
    expect(e.lastHitSlot).toBe(1);
  });

  it('손님이 잡으면 방장이 쓰러뜨리고, 처치는 손님의 몫이다', () => {
    const { host, guest } = pair();
    const e = enemyCtx(host.world).spawn('byeongari', 300, 0, { spawnT: 0 })!;
    deliver(host.world, guest.world);
    const gp = guest.world.getPlayer(1)!;
    guest.world.grid.rebuild(guest.world.enemies);
    playerCtx(gp).hit(guest.world.getEnemy(e.id)!, { damage: 9999, raw: true });
    // 손님 화면에서는 방장의 답이 올 때까지 1 을 남겨 둔다
    expect(guest.world.getEnemy(e.id)!.hp).toBe(1);
    deliver(host.world, guest.world);
    expect(e.dead).toBe(true);
    expect(host.kills.length).toBe(1);
    expect(host.kills[0].slot).toBe(1);
    // 방장이 알린 쓰러짐이 손님에게 닿으면 복제본이 사라지고, 손님의 처치 수가 오른다
    deliver(host.world, guest.world);
    expect(guest.world.getEnemy(e.id)).toBeNull();
    expect(gp.kills).toBe(1);
    expect(host.world.getPlayer(0)!.kills).toBe(0);
  });

  it('닭의 탄·장판·근접 판정은 제 밤손님에 대해서만 본다', () => {
    const { host, guest } = pair();
    const hp0 = host.world.getPlayer(0)! as SimPlayer;
    const gp = guest.world.getPlayer(1)! as SimPlayer;
    hp0.iframes = 0;
    gp.iframes = 0;
    const e = enemyCtx(host.world).spawn('amtak', gp.x + 200, gp.y, { spawnT: 0 })! as SimEnemy;
    e.baseSpeed = 0;
    e.attacks = null;
    // 손님을 겨눈 탄: 방장 화면에서는 남의 밤손님을 지나칠 뿐이다
    enemyCtx(host.world).shoot(e, { proj: 'eb.pellet', angle: Math.PI, speed: 300, damage: 7 });
    const startHp = gp.hp;
    for (let i = 0; i < 60; i++) stepBoth(host.world, guest.world, input(), input());
    expect(gp.hp).toBe(startHp - 7);
    expect(gp.lastAttacker).toBe('amtak');
    // 맞은 탄은 방장 쪽에서도 치워진다
    expect(host.world.projectiles.filter((p) => p.team === 1).length).toBe(0);
    // 방장이 본 손님의 체력도 따라온다
    expect(host.world.getPlayer(1)!.hp).toBe(gp.hp);

    // 근접 판정과 장판도 마찬가지
    gp.iframes = 0;
    enemyCtx(host.world).hurtPlayersIn(e, gp.x, gp.y, 40, 5);
    enemyCtx(host.world).zone(e, { x: gp.x, y: gp.y, shape: { kind: 'circle', r: 60 }, visual: 'fire', delay: 0.5, duration: 0, damage: 4 });
    deliver(host.world, guest.world);
    expect(gp.hp).toBe(startHp - 12);
    for (let i = 0; i < 60; i++) {
      gp.iframes = 0;
      stepBoth(host.world, guest.world, input(), input());
    }
    expect(gp.hp).toBe(startHp - 16);
    expect(hp0.hp).toBe(hp0.maxHp);
  });

  it('상태이상과 우두머리의 단계·무적·대사가 스냅숏으로 전해진다', () => {
    const { host, guest } = pair({ objective: 'boss', kind: 'boss', nodeIndex: 7 }, false);
    deliver(host.world, guest.world);
    const boss = host.world.getEnemy(host.world.combat.bossId)!;
    const replica = guest.world.getEnemy(boss.id)!;
    expect(guest.world.combat.bossId).toBe(boss.id);
    expect(replica.boss).not.toBeNull();
    expect(replica.boss!.thresholds).toEqual(boss.boss!.thresholds);
    expect(replica.boss!.invuln).toBe(true);
    expect(replica.boss!.introT).toBeGreaterThan(0);
    for (let i = 0; i < 260; i++) {
      (host.world.getPlayer(0)! as SimPlayer).iframes = 1;
      (guest.world.getPlayer(1)! as SimPlayer).iframes = 1;
      stepBoth(host.world, guest.world, input(), input());
    }
    expect(replica.boss!.introT).toBe(0);
    expect(replica.boss!.invuln).toBe(boss.boss!.invuln);
    // 단계 경계까지 깎으면 손님 화면의 단계도 넘어간다
    const hctx = playerCtx(host.world.getPlayer(0)!);
    for (let i = 0; i < 200 && boss.boss!.phase === 0; i++) {
      hctx.hit(boss, { damage: boss.maxHp, raw: true });
      stepBoth(host.world, guest.world, input(), input());
    }
    expect(boss.boss!.phase).toBe(1);
    stepBoth(host.world, guest.world, input(), input());
    expect(replica.boss!.phase).toBe(1);
    expect(replica.hp).toBe(boss.hp);
    expect(replica.boss!.bark).toEqual(boss.boss!.bark);

    // 상태이상: 걸리면 손님 쪽에서도 "걸려 있다"로 읽히고, 풀리면 풀린다
    const hen = enemyCtx(host.world).spawn('amtak', 300, 0, { spawnT: 0 })!;
    stepBoth(host.world, guest.world, input(), input());
    hctx.applyStatus(hen, { id: 'burn', power: 1, duration: 0.5 });
    stepBoth(host.world, guest.world, input(), input());
    const hr = guest.world.getEnemy(hen.id)!;
    expect(hr.statuses.burn!.t).toBeGreaterThan(0);
    for (let i = 0; i < 40; i++) {
      (host.world.getPlayer(0)! as SimPlayer).iframes = 1;
      (guest.world.getPlayer(1)! as SimPlayer).iframes = 1;
      stepBoth(host.world, guest.world, input(), input());
    }
    expect(hr.statuses.burn!.t).toBe(0);
  });

  it('주운 것은 방장의 장부에 오르고, 낟알은 팀의 것이다', () => {
    const { host, guest } = pair();
    const gp = guest.world.getPlayer(1)!;
    host.world.dropPickup('xp', gp.x + 10, gp.y, 5);
    host.world.dropPickup('coin', gp.x - 10, gp.y, 2);
    deliver(host.world, guest.world);
    expect(guest.world.pickups.length).toBe(2);
    for (let i = 0; i < 90; i++) stepBoth(host.world, guest.world, input(), input());
    expect(guest.world.pickups.length).toBe(0);
    expect(host.world.pickups.length).toBe(0);
    expect(host.xp).toBe(5);
    expect(guest.xp).toBe(0);
    expect(host.world.getPlayer(1)!.coins).toBe(2);
    expect(host.coins).toBe(2);
  });

  it('무리의 승계와 거짓 새벽이 손님에게 전해진다', () => {
    const { host, guest } = pair();
    const flock = spawnFlock(host.world, [{ enemy: 'amtak', count: 3 }], 400, 0, false)!;
    for (let i = 0; i < 100; i++) stepBoth(host.world, guest.world, input(), input());
    const leader = flock.members[0];
    expect(leader.leader).toBe(true);
    // 복제본도 무리·서열·대장을 안다
    expect(guest.world.enemies.map((e) => [e.id, e.flockId, e.rank, e.leader])).toEqual(host.world.enemies.map((e) => [e.id, e.flockId, e.rank, e.leader]));
    expect(guest.world.getEnemy(leader.id)!.leader).toBe(true);
    playerCtx(host.world.getPlayer(0)!).hit(leader, { damage: 99999, raw: true });
    for (let i = 0; i < 110; i++) {
      (host.world.getPlayer(0)! as SimPlayer).iframes = 1;
      (guest.world.getPlayer(1)! as SimPlayer).iframes = 1;
      stepBoth(host.world, guest.world, input(), input());
    }
    const next = host.world.enemies.find((e) => e.leader)!;
    expect(next).toBeDefined();
    const replica = guest.world.getEnemy(next.id)!;
    expect(replica.leader).toBe(true);
    expect(replica.maxHp).toBe(next.maxHp);
    expect(replica.affixes).toEqual(next.affixes);
    expect(replica.scale).toBe(next.scale);

    const gp = guest.world.getPlayer(1)!;
    const before = gp.hp;
    guest.world.applyFlockEvent({ type: 'dawn' });
    expect(gp.hp).toBe(before - gp.maxHp * 0.25);
  });

  it('둘이서 봇으로 섬멸 길목을 끝까지 간다', () => {
    const { host, guest } = pair({ objective: 'purge', budget: 14, hpMul: 1.3 }, false);
    let ticks = 0;
    while (ticks < 60 * 300 && !host.cleared && !host.wiped) {
      stepBoth(host.world, guest.world, botInput(host.world, 0), botInput(guest.world, 1));
      ticks++;
    }
    const hk = host.world.getPlayer(0)!.kills;
    const gk = guest.world.getPlayer(1)!.kills;
    console.log(`[net] 둘이서 섬멸: ${host.cleared ? '이김' : host.wiped ? '짐' : '안 끝남'} · ${(ticks / 60).toFixed(1)}초 · 처치 방장 ${hk} / 손님 ${gk}`);
    expect(host.cleared || host.wiped).toBe(true);
    expect(host.kills.length).toBeGreaterThan(0);
    // 두 밤손님 모두 제 몫을 했다
    expect(hk).toBeGreaterThan(0);
    expect(gk).toBeGreaterThan(0);
    expect(hk + gk).toBe(host.kills.length);
    // 손님 화면에 남은 닭이 없다 (방장이 치운 것은 손님에게서도 치워진다)
    expect(guest.world.enemies.filter((e) => !e.dead).length).toBe(host.world.enemies.filter((e) => !e.dead).length);
    expect(guest.world.combat.cleared).toBe(host.world.combat.cleared);
  });
});
