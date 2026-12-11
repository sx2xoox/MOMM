import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { gate } from './_lib';

/**
 * 달군 인두 (cards.md §5). 불타는 닭을 맞히면 그 화상의 초당 피해 35%(2장: 60%)를 바로 한 번 더 준다.
 * 닭 하나에 1초에 4번까지. 굵은 화상(느린 연장 · 재주)을 빠른 연장으로 쪼아 터뜨리는 패다.
 */
export default defineCard({
  id: 'dalgunindu',
  name: { ko: '달군 인두' },
  desc: { ko: '불타는 닭을 맞히면 화상이 한 번 더 문다.' },
  detail: [{ ko: '화상 초당 피해의 35%를 바로 준다' }, { ko: '닭 하나에 1초에 4번까지' }, { ko: '2장: 60%' }],
  suit: 'fire',
  rank: 'kkut',
  icon: { motif: 'torch', variant: 1, tint: P.wisp },
  unlock: 'ach.heundeulgi',
  hooks: {
    onHit(ctx, ev) {
      if (ev.killed) return;
      const e = ev.target;
      const b = e.statuses.burn;
      if (b === undefined || b.t <= 0) return;
      if (!gate(ctx, 'i', e.id, 0.25)) return;
      ctx.hit(e, { damage: b.power * (ctx.level >= 2 ? 0.6 : 0.35), element: 'fire', raw: true });
      ctx.fx('ember', e.x, e.y, { n: 3, c: P.wisp });
    },
  },
});
