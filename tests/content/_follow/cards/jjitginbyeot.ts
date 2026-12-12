import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

const SECONDS = 6;

/** 찢긴 볏. 대장닭을 잡으면 잠깐 피해가 는다. 겹치면 더 는다. */
export default defineCard({
  id: 'follow-jjitginbyeot',
  name: { ko: '찢긴 볏' },
  desc: { ko: '대장닭을 잡으면 잠깐 피해가 는다.' },
  detail: [{ ko: '6초 동안 피해 +20%' }, { ko: '겹칠 때마다 +20%' }],
  suit: 'fire',
  rank: 'tti',
  icon: { motif: 'comb', variant: 2, tint: P.wisp },
  hooks: {
    onUsurp(ctx) {
      // 같은 key 로 다시 걸면 시간이 새로 잡힌다
      ctx.buff('usurp', [{ stat: 'damage', pct: 0.2 * ctx.level }], SECONDS);
    },
  },
});
