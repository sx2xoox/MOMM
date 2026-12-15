import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 한 번 끊을 때 장마다 받는 엽전 */
const PAY = 3;

/**
 * 입막음 값 (cards.md §12). 울음을 끊으면(우는 닭을 쓰러뜨리거나 우두머리의 울음을 끊으면) 엽전 3닢, 장마다 +3.
 * addCoins 는 엽전 배율을 타지 않으니 적힌 수 그대로 든다.
 */
export default defineCard({
  id: 'immageum',
  name: { ko: '입막음 값' },
  desc: { ko: '울음을 끊으면 엽전이 생긴다.' },
  detail: [{ ko: '한 번 끊을 때마다 엽전 +3' }, { ko: '장마다 +3' }],
  suit: 'luck',
  rank: 'pi',
  icon: { motif: 'beak', variant: 0, tint: P.gardenia },
  unlock: 'ach.ipdansok',
  hooks: {
    onCrowCut(ctx, x, y) {
      ctx.addCoins(PAY * ctx.level);
      ctx.fx('spark', x, y, { n: 6, c: P.gardenia });
    },
  },
});
