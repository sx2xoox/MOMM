import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { fullMoon, moonPhase, moonVoice } from './_lib';

/**
 * 송편 (cards.md §10 · §2). 달의 차오름만큼 피해가 는다: 보름에 +12% × 장수, 그믐에는 0.
 * 0.25초마다 차오름을 읽어 보정을 다시 걸고, 길목에 들어서면 걷는다(달은 그믐에서 다시 시작한다).
 */
export default defineCard({
  id: 'songpyeon',
  name: { ko: '송편' },
  desc: { ko: '달이 찰수록 피해가 는다.' },
  detail: [{ ko: '보름에 피해 +12%, 그믐에는 0' }, { ko: '달은 24초에 한 번 찼다 기운다' }, { ko: '장마다 +12%' }],
  suit: 'moon',
  rank: 'pi',
  icon: { motif: 'ricecake', variant: 1, tint: P.moon },
  hooks: {
    onNodeEnter(ctx) {
      ctx.setMods('m', []);
    },
    onTick(ctx) {
      if (fullMoon(ctx) && moonVoice(ctx)) ctx.say({ ko: '보름.' });
      if (!ctx.every('m', 0.25)) return;
      const m = ctx.mem as { v?: number };
      const v = 0.12 * ctx.level * moonPhase(ctx);
      // 공산명월이면 늘 같은 값이다. 바뀔 때만 다시 건다
      if (m.v === v) return;
      m.v = v;
      ctx.setMods('m', v > 0 ? [{ stat: 'damage', pct: v }] : []);
    },
  },
});
