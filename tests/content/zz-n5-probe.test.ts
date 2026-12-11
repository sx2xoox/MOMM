import '@/content';
import { it } from 'vitest';
import { makeTestWorld } from '@/sim/testkit';
it('probe', () => {
  const { world, player } = makeTestWorld();
  console.log('arena', world.arena.w, world.arena.h, 'player', player.x, player.y, player.iframes, 'threat', world.threat, 'skills', player.skills.map(s=>s.defId), 'hurt', player.hurtRadius);
});
