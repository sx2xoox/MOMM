import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 석빙고 (cards.md §6). 얼어붙은 채 쓰러진 닭마다 보호막을 쌓는다. 쌓을 수 있는 한도가 있다. */
export default defineCard({
  id: 'seokbinggo',
  name: { ko: '석빙고' },
  desc: { ko: '얼어붙은 닭이 쓰러지면 보호막이 쌓인다.' },
  detail: [{ ko: '한 마리에 보호막 +3, 30까지' }, { ko: '2장: +4, 50까지' }],
  suit: 'frost',
  rank: 'kkut',
  // 변주 0(눈이 엿보는 굴)은 개구멍의 그림이다. 안쪽이 찬 빛으로 밝은 변주 1 이 빙고에 가깝다
  icon: { motif: 'den', variant: 1, tint: P.ice },
  unlock: 'ach.gudeunja',
  hooks: {
    onKill(ctx, ev) {
      if (!ev.statuses.includes('freeze')) return;
      const two = ctx.level >= 2;
      const add = Math.min(two ? 4 : 3, (two ? 50 : 30) - ctx.player.shield);
      if (add > 0) ctx.addShield(add);
    },
  },
});
