import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

const EVERY = 5;

/** 모. 훅으로 타격을 고쳐 쓰고, 겹친 장수만큼 보정을 거는 패의 기본형. */
export default defineCard({
  id: 'guide-mo',
  name: { ko: '모' },
  desc: { ko: '연장의 다섯 번째 타격마다 치명타가 난다.' },
  detail: [{ ko: '길목마다 처음부터 센다' }, { ko: '겹칠 때마다 치명타 배율 +0.1' }],
  suit: 'luck',
  rank: 'tti',
  icon: { motif: 'yut', tint: P.gardenia },
  mods: (stacks) => [{ stat: 'critMult', add: 0.1 * stacks }],
  hooks: {
    modifyHit(ctx, spec) {
      if (spec.source?.kind !== 'weapon') return;
      // mem 은 이 패만의 기억이고 길목이 바뀌면 비워진다
      const m = ctx.mem as { n?: number };
      m.n = (m.n ?? 0) + 1;
      if (m.n % EVERY === 0) spec.critAdd = (spec.critAdd ?? 0) + 1;
    },
  },
});
