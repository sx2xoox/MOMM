import { defineMutator } from '@/sim/registry';

/** 깊이 8 · 끈질긴 울음. 맞은 울음닭의 울음 깎기가 1.5 → 0.75 (CROW_SHAVE_STUBBORN). 우두머리 울음의 끊는 문턱은 그대로다. */
export default defineMutator({
  id: 'gipi08',
  kind: 'depth',
  depth: 8,
  name: { ko: '끈질긴 울음' },
  desc: { ko: '때려도 울음이 덜 깎인다. 잡아야 끊긴다.' },
  detail: [{ ko: '맞은 울음닭의 울음이 깎이는 양 -50%' }],
  apply(mods) {
    mods.flags.crowStubborn = true;
  },
});
