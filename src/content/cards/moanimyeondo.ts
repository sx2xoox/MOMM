import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/**
 * 모 아니면 도 (cards.md §12). 손해 패: 치명타 배율 +0.9(장마다), 모든 피해 ×0.88(장마다 한 번 더 곱한다).
 * 1장이면 치명타 확률이 16%를 넘어야 본전이다. 놋젓가락 · 끗발 · 쌍륙과 함께 쥐는 패다.
 */
export default defineCard({
  id: 'moanimyeondo',
  name: { ko: '모 아니면 도' },
  desc: { ko: '치명타는 크게, 나머지는 작게 들어간다.' },
  detail: [{ ko: '치명타 배율 +0.9' }, { ko: '모든 피해 -12%' }, { ko: '장마다 한 번씩 더' }],
  suit: 'luck',
  rank: 'tti',
  icon: { motif: 'yut', variant: 0, tint: P.gardenia },
  mods: (n) => [
    { stat: 'critMult', add: 0.9 * n },
    { stat: 'damage', mult: 0.88 ** n },
  ],
});
