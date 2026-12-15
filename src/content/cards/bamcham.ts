import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

const EVERY = 12;

/**
 * 밤참 (cards.md §5). 불타 쓰러진 닭 12마리마다 체력이 돌아온다(장마다 +2).
 * 화상 틱으로 쓰러진 닭도 센다(처치는 화상을 건 밤손님 몫으로 온다). 셈은 판 끝까지 이어진다.
 */
export default defineCard({
  id: 'bamcham',
  name: { ko: '밤참' },
  desc: { ko: '불타 쓰러진 닭이 체력을 조금 돌려준다.' },
  detail: [{ ko: '불타 쓰러진 닭 12마리마다 체력 +2' }, { ko: '장마다 +2' }],
  suit: 'fire',
  rank: 'pi',
  icon: { motif: 'drumstick', variant: 1, tint: P.wisp },
  unlock: 'ach.bamchamgeori',
  hooks: {
    onKill(ctx, ev) {
      if (!ev.statuses.includes('burn')) return;
      const c = ctx.counter('k', 1);
      if (c % EVERY === 0) ctx.heal(2 * ctx.level);
    },
  },
});
