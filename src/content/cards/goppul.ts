import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { crowing } from './_lib';

/**
 * 고뿔 (cards.md §6). 울음을 모으는 닭을 맞히면 서리를 크게 얹는다.
 * 빙결은 울음 게이지를 멈출 뿐 끊지는 않는다(엔진 규칙). 시간을 버는 패다.
 */
export default defineCard({
  id: 'goppul',
  name: { ko: '고뿔' },
  desc: { ko: '우는 닭은 맞을 때마다 서리가 크게 쌓인다.' },
  detail: [{ ko: '우는 닭에게 한 번에 서리 +20%' }, { ko: '얼어 있는 동안 울음이 멈춘다' }, { ko: '장마다 +20%' }],
  suit: 'frost',
  rank: 'tti',
  icon: { motif: 'frostbreath', variant: 0, tint: P.ice },
  hooks: {
    onHit(ctx, ev) {
      if (ev.target.dead || !crowing(ev.target)) return;
      ctx.applyStatus(ev.target, { id: 'chill', power: 0.2 * ctx.level, duration: 3 });
    },
  },
});
