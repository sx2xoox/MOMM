import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { clamp, flock, lv } from './_lib';

/**
 * 봉화 (cards.md §5). 대장닭이 쓰러지면 남은 무리 전체에 화상 3초가 붙는다.
 * 세기는 대장닭 최대 체력의 8 · 11 · 14% (lv(4) ~ lv(36)). 물려받은 대장은 체력이 1.5배라 거듭 잡을수록 불이 굵어진다.
 */
export default defineCard({
  id: 'bonghwa',
  name: { ko: '봉화' },
  desc: { ko: '대장닭이 쓰러지면 무리에 불이 붙는다.' },
  detail: [{ ko: '남은 무리 전체에 화상 3초' }, { ko: '대장닭이 클수록 불이 굵다' }, { ko: '장마다 더 굵어진다' }],
  suit: 'fire',
  rank: 'tti',
  icon: { motif: 'brazier', variant: 1, tint: P.wisp },
  hooks: {
    onUsurp(ctx, ev) {
      const power = clamp(ev.maxHp * (0.05 + 0.03 * ctx.level), lv(ctx, 4), lv(ctx, 36));
      for (const e of flock(ctx, ev)) ctx.applyStatus(e, { id: 'burn', power, duration: 3 });
      ctx.fx('ring', ev.x, ev.y, { s: 160, c: P.wisp });
    },
  },
});
