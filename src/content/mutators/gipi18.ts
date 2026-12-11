import { defineMutator } from '@/sim/registry';

/** 깊이 18 · 이른 새벽. 울음 끊기 길목에서 다 운 울음 하나가 새벽을 1/2 씩 당긴다(평소 1/3). */
export default defineMutator({
  id: 'gipi18',
  kind: 'depth',
  depth: 18,
  name: { ko: '이른 새벽' },
  desc: { ko: '거짓 새벽이 울음 둘에 온다.' },
  detail: [{ ko: '울음 끊기 싸움에서 다 운 울음 3번 → 2번' }],
  apply(mods) {
    mods.flags.dawnQuick = true;
  },
});
