import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { gate, hasStatus, roll } from './_lib';

/**
 * 쥐 난 다리 (cards.md §7). 감전된 닭을 맞히면 4%(장마다 +4%)로 0.4초 기절한다.
 * 기절은 전조를 놓치게 하고 울음 게이지를 멈춘다. 같은 닭은 1.5초에 한 번, 우두머리는 4초에 한 번이다.
 * 엔진이 우두머리의 기절은 0.35초로 자르고, 우두머리 · 정예는 풀린 뒤 2초 동안 다시 받지 않는다.
 */
export default defineCard({
  id: 'jwinandari',
  name: { ko: '쥐 난 다리' },
  desc: { ko: '감전된 닭은 가끔 다리에 쥐가 난다.' },
  detail: [{ ko: '감전된 닭을 맞히면 4% 확률로 기절' }, { ko: '기절 0.4초. 장마다 확률 +4%' }],
  suit: 'shock',
  rank: 'pi',
  icon: { motif: 'footprint', tint: P.violet },
  unlock: 'ach.jeongye',
  hooks: {
    onHit(ctx, ev) {
      const e = ev.target;
      if (ev.killed || !hasStatus(e, 'shock')) return;
      // 굴림이 먼저다: 빗나간 굴림이 그 닭의 재사용을 쓰지 않게
      if (!roll(ctx, 0.04 * ctx.level)) return;
      if (!gate(ctx, 'cramp', e.id, e.boss !== null ? 4 : 1.5)) return;
      ctx.applyStatus(e, { id: 'stun', power: 1, duration: 0.4 });
    },
  },
});
