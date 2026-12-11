/**
 * 콘텐츠 1·2차 뒤 엔진 다듬기. 하나하나가 실제로 고친 결함이거나 새로 연 손잡이다.
 * 진짜 콘텐츠(@/content)를 등록하고 본다. 여기서만 쓰는 콘텐츠의 id 는 'pe.' 으로 시작한다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import type { SimEnemy } from '@/sim/internal';
import { Weapons } from '@/sim/registry';
import { holdStill, input, makeTestWorld, runTicks, spawnTestEnemy, upgradeWeapon } from '@/sim/testkit';
import type { World } from '@/sim';

/** 쏘기를 누른 채 틱을 돌리다가 밤손님의 탄이 처음 나온 틱에 멈춘다. 그 틱 수를 돌려준다 */
function untilFirstShot(world: World, aim: number, max = 240): number {
  let ticks = 0;
  for (; ticks < max; ticks++) {
    const before = world.projectiles.filter((p) => p.team === 0).length;
    runTicks(world, 1, { fire: true, aim });
    const shots = world.projectiles.filter((p) => p.team === 0).length;
    if (shots > before) return ticks + 1;
  }
  throw new Error('탄이 나오지 않았다');
}

describe('1. 바싹 붙은 닭도 곧은 탄에 맞는다 (총구 안쪽)', () => {
  it('새총: 밤손님 (0,0) 에 붙은 불티(반지름 8, (0,1))가 첫 발이 나온 틱에 맞는다', () => {
    const { world, player } = makeTestWorld({ weaponId: 'saechong' });
    const e = spawnTestEnemy(world, 'bulti', player.x, player.y + 1) as SimEnemy;
    expect(e.radius).toBe(8);
    holdStill(e);
    e.maxHp = e.hp = 1e6;
    untilFirstShot(world, Math.PI / 2);
    expect(e.hp).toBeLessThan(1e6);
  });

  it('새총: 붙은 불티를 5초 쏘면 쓰러진다', () => {
    const { world, player } = makeTestWorld({ weaponId: 'saechong' });
    const e = spawnTestEnemy(world, 'bulti', player.x, player.y + 1) as SimEnemy;
    holdStill(e);
    runTicks(world, 300, { fire: true, aim: Math.PI / 2 }, () => e.dead);
    expect(e.dead).toBe(true);
  });

  it('나란히 나가는 두 알(3단계 셋째 발)이 비스듬히 붙은 닭을 둘 다 맞힌다', () => {
    const { world, player } = makeTestWorld({ weaponId: 'saechong' });
    upgradeWeapon(player);
    upgradeWeapon(player);
    player.weapon.shots = 2;
    const e = spawnTestEnemy(world, 'bulti', player.x + 7, player.y + 7) as SimEnemy;
    holdStill(e);
    e.maxHp = e.hp = 1e6;
    untilFirstShot(world, Math.PI / 4);
    const pebbles = world.projectiles.filter((p) => p.team === 0 && p.defId === 'p.pebble');
    expect(pebbles.length).toBe(2);
    for (const p of pebbles) expect(p.hitIds).toContain(e.id);
  });

  it('등 뒤의 닭은 총구 길에 맞지 않는다', () => {
    const { world, player } = makeTestWorld({ weaponId: 'saechong' });
    const e = spawnTestEnemy(world, 'bulti', player.x, player.y + 14) as SimEnemy;
    holdStill(e);
    e.maxHp = e.hp = 1e6;
    untilFirstShot(world, -Math.PI / 2);
    runTicks(world, 1, { fire: false, aim: -Math.PI / 2 });
    expect(e.hp).toBe(1e6);
  });

  it('총구에서 나가는 연장은 전부 붙은 닭을 2초 안에 맞힌다 (모아 쏘는 것은 1초 모아 놓는다)', () => {
    // 던지는 연장(떨어질 자리를 겨눈다)과 총구에서 줄을 긋는 거문고는 여기서 보지 않는다
    const LOBS = new Set(['deungjan', 'horibyeong', 'meokmul', 'tteokme', 'geomungo']);
    const missed: string[] = [];
    for (const id of Weapons.ids()) {
      if (LOBS.has(id)) continue;
      const charge = Weapons.get(id).mode === 'charge';
      const { world, player } = makeTestWorld({ weaponId: id });
      const e = spawnTestEnemy(world, 'bulti', player.x, player.y + 1) as SimEnemy;
      holdStill(e);
      e.maxHp = e.hp = 1e6;
      runTicks(world, 120, (t) => [input({ fire: !charge || t % 70 < 60, aim: Math.PI / 2 })], () => e.hp < 1e6);
      if (e.hp >= 1e6) missed.push(id);
    }
    expect(missed).toEqual([]);
  });
});
