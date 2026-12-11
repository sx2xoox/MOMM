/**
 * 함께하기: 우두머리가 쓰러지는 동안의 고요함은 방장이 정하고, 손님 기기도 똑같이 본다.
 *  손님의 휴전은 우두머리의 상태(체력 0 · 무적)로 안다. 손님 기기의 탄 · 재주도 쓰러지는 닭을 겨누지도 맞히지도 않고
 *  (미리 깎기 · 방장에 보내는 타격이 없다), 남은 닭은 방장이 보낸 "달아나는 중"으로 물러나며, 터지지 않고 걷힌다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { World } from '@/sim';
import type { NetEnemyState } from '@/sim';
import { beginBossDeath } from '@/sim/boss';
import type { SimEnemy, SimPlayer } from '@/sim/internal';
import { syncStats } from '@/sim/players';
import { enemyCtx, input, playerCtx, testSpec } from '@/sim/testkit';
import { DT } from '@/sim/types';

const sec = (s: number): number => Math.round(s / DT);
const snapshots: NetEnemyState[] = [];

function machine(isHost: boolean, mine: number): World {
  const w = new World({ seed: 21, isHost });
  w.outbox.enabled = true;
  for (let slot = 0; slot < 2; slot++) {
    const p = w.addPlayer({ slot, name: `손님${slot + 1}`, charId: 'jokjebi', local: slot === mine, metaMods: [], perks: [] }) as SimPlayer;
    // 무적 시간이 아니라 큰 최대 체력으로 버틴다
    p.stats.setMods('test', [{ stat: 'maxHp', add: 100000 }]);
    syncStats(p);
    p.hp = p.maxHp;
  }
  w.beginCombat(testSpec({ seed: 21, objective: 'boss', kind: 'boss', bossId: 'banban', act: 2 }));
  if (isHost) w.director!.done = true;
  return w;
}

/** 한 틱 치 편지 (방장 → 손님, 손님 → 방장). 손님이 받은 연출 종류를 fx 에 적는다 */
function deliver(host: World, guest: World, fx: string[]): void {
  const h = host.outbox;
  const g = guest.outbox;
  for (const n of h.enemySpawns) guest.spawnReplicaEnemy(n);
  for (const s of host.snapshotEnemies(snapshots)) guest.applyEnemyState(s);
  for (const d of h.enemyDeaths) guest.removeEnemyById(d.id, d);
  for (const n of h.enemyShots) guest.spawnRemoteProjectile(n, 1);
  for (const n of h.enemyZones) guest.spawnRemoteZone(n);
  for (const f of h.fx) fx.push(f.kind);
  guest.applyCombatState(host.combat);
  h.clear();
  host.applyRemoteHits(g.hits);
  g.clear();
}

function step(host: World, guest: World, fx: string[]): void {
  host.step([input(), null]);
  guest.step([null, input()]);
  for (const f of guest.fx) fx.push(f.kind);
  host.fx.length = 0;
  guest.fx.length = 0;
  deliver(host, guest, fx);
}

describe('손님 기기: 쓰러지는 우두머리 곁의 고요함', () => {
  it('휴전을 알고, 겨누지도 맞히지도 않으며(방장에 보내는 타격 없음), 남은 닭은 물러나 터지지 않고 걷힌다', () => {
    const host = machine(true, 0);
    const guest = machine(false, 1);
    const fx: string[] = [];
    deliver(host, guest, fx);
    const hb = host.getEnemy(host.combat.bossId)! as SimEnemy;
    for (let i = 0; i < sec(10) && (hb.boss!.introT > 0 || hb.boss!.invuln); i++) step(host, guest, fx);
    const hen = enemyCtx(host).spawn('amtak', hb.x + 260, hb.y + 160, { spawnT: 0 })! as SimEnemy;
    for (let i = 0; i < 3; i++) step(host, guest, fx);
    const gb = guest.getEnemy(hb.id)! as SimEnemy;
    const gh = guest.getEnemy(hen.id)! as SimEnemy;
    const partner = guest.enemies.find((e) => !e.dead && e !== gb && e.def.xp === 0)!;
    expect(gh).not.toBeNull();
    expect(partner).toBeDefined();
    expect(guest.truce).toBe(false);

    beginBossDeath(host, hb, 0, { kind: 'env', id: 'world' });
    for (let i = 0; i < 3; i++) step(host, guest, fx);
    expect(guest.truce).toBe(true);
    const me = guest.getPlayer(1)!;
    const ctx = playerCtx(me);
    const hp = [gb.hp, gh.hp, partner.hp];
    for (const e of [gb, gh, partner]) e.flashT = 0;
    fx.length = 0;
    for (const e of [gb, gh, partner]) ctx.hit(e, { damage: 500, raw: true });
    ctx.hitCircle(gh.x, gh.y, 2000, { damage: 500, raw: true });
    expect(guest.outbox.hits.length).toBe(0);
    expect(guest.outbox.predictedKills.length).toBe(0);
    expect(guest.nearestEnemy(me.x, me.y)).toBeNull();
    expect(guest.enemiesInCircle(gh.x, gh.y, 2000)).toEqual([]);
    expect([gb.hp, gh.hp, partner.hp]).toEqual(hp);
    for (const e of [gb, gh, partner]) expect(e.flashT).toBe(0);

    // 우두머리가 가라앉으면 남은 보통 닭은 물러난다(손님은 방장의 "달아나는 중"을 받는다)
    let fled = false;
    for (let i = 0; i < sec(10) && !hb.dead; i++) {
      step(host, guest, fx);
      if (gh.fleeT > 0) fled = true;
    }
    expect(hb.dead).toBe(true);
    for (let i = 0; i < 3; i++) step(host, guest, fx);
    expect(fled).toBe(true);
    expect(fx).not.toContain('hit');
    expect(fx).not.toContain('kill');
    expect(fx).not.toContain('killBig');
    expect(fx).toContain('spawnPoof');
    expect(guest.enemies.filter((e) => !e.dead)).toEqual([]);
  });
});
