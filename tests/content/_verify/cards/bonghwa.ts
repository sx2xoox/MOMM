import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { clamp, flock, lv } from '@/content/cards/_lib';

/** 봉화 (docs/plan/cards.md). 대장닭이 쓰러지면 남은 무리 전체에 불이 붙는다. 서열 패의 본보기(onUsurp + flock) */
export default defineCard({
  id: 'verify-bonghwa',
  name: { ko: '봉화' },
  desc: { ko: '대장닭이 쓰러지면 무리에 불이 붙는다.' },
  detail: [{ ko: '남은 무리 전체에 화상 3초' }, { ko: '대장닭이 클수록 불이 굵다' }, { ko: '장마다 더 굵어진다' }],
  suit: 'fire',
  rank: 'tti',
  icon: { motif: 'brazier', tint: P.wisp },
  hooks: {
    onUsurp(ctx, ev) {
      const n = ctx.level;
      // 대장닭 최대 체력의 8 · 11 · 14%. 너무 작거나 크지 않게 lv 로 키운 4 ~ 36 사이로 자른다
      const power = clamp(ev.maxHp * (0.05 + 0.03 * n), lv(ctx, 4), lv(ctx, 36));
      for (const e of flock(ctx, ev)) ctx.applyStatus(e, { id: 'burn', power, duration: 3 });
      ctx.fx('ring', ev.x, ev.y, { s: 160, c: P.wisp });
    },
  },
});
