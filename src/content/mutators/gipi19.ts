import { defineMutator } from '@/sim/registry';

/** 깊이 19 · 빈 쉼터. 쉼터에는 단련만 남는다. 툇마루(restBoost)는 여기서 할 일을 잃는다. 알고 둔다. */
export default defineMutator({
  id: 'gipi19',
  kind: 'depth',
  depth: 19,
  name: { ko: '빈 쉼터' },
  desc: { ko: '쉼터에서는 단련만 한다.' },
  detail: [{ ko: '쉼터에서 체력을 채울 수 없다' }],
  apply(mods) {
    mods.flags.noRestHeal = true;
  },
});
