import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/**
 * 보약 한 첩 (cards.md §8). 대장닭을 잡으면 체력이 돌아온다: 장수 × (1 + 그 무리에서 몇 번째 대장인가).
 * 1장이면 첫 대장 2 · 둘째 3 · 셋째 4. 거듭 잡을수록 다음 대장이 세지는 만큼 약값도 오른다.
 * 회복이라 onHeal 을 부른다(병 주고 약 주고의 방아쇠).
 */
export default defineCard({
  id: 'boyak',
  name: { ko: '보약 한 첩' },
  desc: { ko: '대장닭이 쓰러지면 체력이 돌아온다.' },
  detail: [{ ko: '처음 잡으면 체력 +2' }, { ko: '같은 무리에서 거듭 잡으면 +1씩 더' }, { ko: '장마다 전부 한 번 더' }],
  suit: 'poison',
  rank: 'tti',
  icon: { motif: 'gourdflask', variant: 0, tint: P.venom },
  hooks: {
    onUsurp(ctx, ev) {
      ctx.heal(ctx.level * (1 + Math.max(1, ev.usurp)));
    },
  },
});
