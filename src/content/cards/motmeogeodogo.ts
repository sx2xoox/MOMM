import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';

/** 대장닭 하나에 장마다 피해 +6% */
const STEP = 0.06;
/** 쌓는 한도 */
const MAX = 5;
/** 맞으면 쌓은 번마다 잃는 엽전 */
const LOSS = 3;

interface Mem {
  go?: number;
}

/** 쌓은 번(go)으로 피해 보정과 눈금을 다시 건다. 0 이면 둘 다 걷는다 */
function apply(ctx: PlayerCtx, go: number): void {
  ctx.setMods('go', go > 0 ? [{ stat: 'damage', pct: STEP * ctx.level * go }] : []);
  ctx.gauge('go', go > 0 ? { value: go, max: MAX } : null);
}

/**
 * 못 먹어도 고 (cards.md §12). 대장닭을 잡을 때마다 「고.」 피해 +6%(장마다)씩, 5번까지 쌓는다.
 * 맞으면(피해가 실제로 들어간 때. 흘리거나 무적이면 onHurt 가 오지 않는다) 쌓은 것을 다 잃고 쌓은 번마다 엽전 3닢을 낸다.
 * 쌓은 번은 mem 에 두어 길목이 바뀌면 처음부터다. setMods 는 판 내내 남으니 onNodeEnter 에서 걷는다.
 * 쌓은 번은 눈금(gauge)으로 보인다. 잃을 것이 보여야 거는 패다.
 */
export default defineCard({
  id: 'motmeogeodogo',
  name: { ko: '못 먹어도 고' },
  desc: { ko: '대장닭을 잡을수록 세진다. 맞으면 날린다.' },
  detail: [
    { ko: '대장닭 하나에 피해 +6%, 5번까지' },
    { ko: '맞으면 전부 잃고, 쌓은 번마다 엽전 -3' },
    { ko: '길목이 끝나면 처음부터. 장마다 +6%' },
  ],
  suit: 'luck',
  rank: 'tti',
  icon: { motif: 'ttakji', variant: 1, tint: P.gardenia },
  unlock: 'ach.jongson',
  hooks: {
    onNodeEnter(ctx) {
      apply(ctx, 0);
    },
    onAcquire(ctx) {
      // 쌓아 둔 채 한 장 더 얻으면 늘어난 장수로 다시 건다
      apply(ctx, (ctx.mem as Mem).go ?? 0);
    },
    onUsurp(ctx) {
      const m = ctx.mem as Mem;
      m.go = Math.min(MAX, (m.go ?? 0) + 1);
      apply(ctx, m.go);
      ctx.say({ ko: '고.' });
    },
    onHurt(ctx) {
      const m = ctx.mem as Mem;
      const go = m.go ?? 0;
      if (go <= 0) return;
      ctx.addCoins(-LOSS * go);
      m.go = 0;
      apply(ctx, 0);
      ctx.say({ ko: '판이 깨졌다.' });
      ctx.fx('shell', ctx.player.x, ctx.player.y, { c: P.gardenia });
    },
  },
});
