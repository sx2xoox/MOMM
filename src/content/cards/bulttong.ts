import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { clamp, lv } from './_lib';

/**
 * 불똥 (cards.md §5). 맞힌 닭이 가끔 불탄다. 불 기운의 심지.
 * 화상은 더 센 쪽으로 갱신되므로, 맞힌 피해의 절반을 세기로 삼아 느리고 센 연장일수록 불이 굵다.
 */
export default defineCard({
  id: 'bulttong',
  name: { ko: '불똥' },
  desc: { ko: '맞힌 닭이 가끔 불탄다.' },
  detail: [{ ko: '확률 8%. 장마다 +8%' }, { ko: '화상 3초. 센 타격일수록 불이 굵다' }],
  suit: 'fire',
  rank: 'pi',
  icon: { motif: 'comet', variant: 1, tint: P.wisp },
  hooks: {
    onHit(ctx, ev) {
      if (ev.killed) return;
      const power = clamp(ev.damage * 0.5, lv(ctx, 4), lv(ctx, 14));
      ctx.applyStatus(ev.target, { id: 'burn', power, duration: 3, chance: 0.08 * ctx.level });
    },
  },
});
