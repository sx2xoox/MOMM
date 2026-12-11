import { test } from 'vitest';
import '@/content';
import { Biomes } from '@/sim/registry';
test('amb', () => {
  for (const id of ['chogyeong','igyeong','samgyeong','sagyeong','ogyeong']) {
    const b = Biomes.get(id);
    console.log(id, JSON.stringify(b.ambient));
  }
});
