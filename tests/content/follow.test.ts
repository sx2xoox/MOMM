import { describe, expect, it } from 'vitest';
import { upgradeWeapon } from '@/sim';
import { makeTestWorld, runTicks } from '@/sim/testkit';
import type { TestWorldOpts } from '@/sim/testkit';

import.meta.glob('./_follow/**/*.ts', { eager: true });

function followWorld(over: TestWorldOpts = {}): ReturnType<typeof makeTestWorld> {
  return makeTestWorld({ charId: 'follow-neoguri', ...over, spec: { biomeId: 'follow-dwitgol', ...over.spec } });
}

describe('probe', () => {
  it('charge', () => {
    const { world, player } = followWorld();
    for (let i = 0; i < 20; i++) {
      runTicks(world, 1, { fire: true, aim: 0 });
      console.log(i, player.weapon.charge.toFixed(3), player.weapon.cd.toFixed(3), player.weapon.shots);
    }
    runTicks(world, 60, { fire: true, aim: 0 });
    console.log('after 80', player.weapon.charge, player.weapon.shots);
    runTicks(world, 1, { fire: false, aim: 0 });
    console.log('release', player.weapon.charge, player.weapon.shots, world.projectiles.map((p) => [p.defId, p.damage, p.pierce]));
    runTicks(world, 2, { fire: true, aim: 0 });
    runTicks(world, 1, { fire: false, aim: 0 });
    console.log('tap', player.weapon.charge, player.weapon.cd, player.weapon.shots, world.projectiles.map((p) => [p.defId, p.damage, p.pierce]));
    upgradeWeapon(player);
  });
});
