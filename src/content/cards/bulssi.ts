import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import type { StatusApply } from '@/sim/types';

// 겹친 장수별 화상 (확률 12% + 6% × 겹침)
const BURN: StatusApply[][] = [1, 2, 3, 4, 5].map((n) => [{ id: 'burn', power: 4, duration: 3, chance: 0.06 + 0.06 * n }]);

/** 불씨. 훅으로 타격을 고쳐 쓰는 패의 기본형. */
export default defineCard({
  id: 'bulssi',
  name: { ko: '불씨' },
  desc: { ko: '연장에 맞은 닭이 가끔 불탄다.' },
  detail: [{ ko: '확률 12%, 겹칠 때마다 +6%' }, { ko: '화상: 3초 동안 초당 4' }],
  suit: 'fire',
  rank: 'pi',
  icon: { motif: 'ember', tint: P.wisp },
  hooks: {
    modifyHit(ctx, spec) {
      if (spec.source?.kind !== 'weapon') return;
      const burn = BURN[Math.min(BURN.length, ctx.level) - 1];
      spec.status = spec.status ? [...spec.status, burn[0]] : burn;
    },
  },
});
