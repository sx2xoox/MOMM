import { defineMutator } from '@/sim/registry';

/** 깊이 5 · 두 겹 물림. 첫 굵은 규칙: 대장부터 치는 버릇이 비싸진다. 물려받을 때 붙는 수식어가 1 + extraAffixes 다. */
export default defineMutator({
  id: 'gipi05',
  kind: 'depth',
  depth: 5,
  name: { ko: '두 겹 물림' },
  desc: { ko: '대장을 물려받은 닭이 수식어를 둘 단다.' },
  detail: [{ ko: '물려받을 때 붙는 수식어 1 → 2' }],
  apply(mods) {
    mods.extraAffixes += 1;
  },
});
