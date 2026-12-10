import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 복주머니. 서열 규칙(찬탈)에 거는 패의 기본형. */
export default defineCard({
  id: 'bokjumeoni',
  name: { ko: '복주머니' },
  desc: { ko: '대장닭을 잡으면 엽전이 더 나온다.' },
  detail: [{ ko: '엽전 +2, 겹칠 때마다 +2' }, { ko: '물려받은 대장이면 한 번 더 준다' }],
  suit: 'luck',
  rank: 'pi',
  icon: { motif: 'pouch', tint: P.gardenia },
  hooks: {
    onUsurp(ctx, ev) {
      const coins = 2 * ctx.level * (ev.usurp >= 2 ? 2 : 1);
      ctx.addCoins(coins);
      ctx.fx('pickupCoin', ev.x, ev.y, { n: coins });
    },
  },
});
