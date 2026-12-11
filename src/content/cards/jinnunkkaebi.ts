import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { hasStatus } from './_lib';

/**
 * 진눈깨비 (cards.md §6). 서리 낀(또는 언) 닭을 맞히면 둔화를 건다.
 * onHit 은 그 타격의 상태이상이 걸린 뒤에 오므로, 그 타격이 처음 건 서리에도 바로 듣는다.
 */
export default defineCard({
  id: 'jinnunkkaebi',
  name: { ko: '진눈깨비' },
  desc: { ko: '서리 낀 닭의 걸음이 느려진다.' },
  detail: [{ ko: '서리 낀 닭을 맞히면 둔화 2초' }, { ko: '장마다 둔화 8%' }],
  suit: 'frost',
  rank: 'pi',
  icon: { motif: 'snowflake', variant: 2, tint: P.ice },
  hooks: {
    onHit(ctx, ev) {
      const e = ev.target;
      if (e.dead) return;
      const ch = e.statuses.chill;
      const chilled = ch !== undefined && ch.t > 0 && ch.power > 0;
      if (!chilled && !hasStatus(e, 'freeze')) return;
      ctx.applyStatus(e, { id: 'slow', power: 0.08 * ctx.level, duration: 2 });
    },
  },
});
