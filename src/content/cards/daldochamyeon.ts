import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/**
 * 달도 차면 기운다 (cards.md §10). 대장닭을 잡으면 모든 재주의 남은 재사용이 1.5초 × 장수 준다.
 * refund 에 재주 id 를 주지 않아 고유 재주의 재사용도 함께 준다.
 */
export default defineCard({
  id: 'daldochamyeon',
  name: { ko: '달도 차면 기운다' },
  desc: { ko: '대장닭이 쓰러지면 재주가 빨리 돌아온다.' },
  detail: [{ ko: '모든 재주의 재사용 -1.5초' }, { ko: '고유 재주도 함께 준다' }, { ko: '장마다 -1.5초' }],
  suit: 'moon',
  rank: 'tti',
  icon: { motif: 'crescent', variant: 1, tint: P.moon },
  hooks: {
    onUsurp(ctx) {
      ctx.refund(1.5 * ctx.level);
      const pl = ctx.player;
      // 밤손님 머리 위에 작은 달빛 고리
      ctx.fx('ring', pl.x, pl.y - 34, { s: 30, c: P.moon });
    },
  },
});
