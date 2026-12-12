import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';
import { ar, due, fullMoon, later, lv, moonVoice } from './_lib';

const R = 150;
const DROP = 0.7;
/** 자리를 고를 때 뽑아 보는 닭 수와 거리 */
const SAMPLES = 12;
const REACH = 700;

/** 닭 12마리까지 뽑아 제 둘레에 닭이 가장 많이 몰린 닭의 자리. 닭이 없으면 null */
function crowdedSpot(ctx: PlayerCtx): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null;
  let most = -1;
  const r = ar(ctx, R);
  for (let i = 0; i < SAMPLES; i++) {
    const e = ctx.randomEnemy(REACH);
    if (e === null) break;
    const n = ctx.enemiesIn(e.x, e.y, r).length;
    if (n > most) {
      most = n;
      best = { x: e.x, y: e.y };
    }
  }
  return best;
}

/**
 * 옥토끼 (cards.md §10 · §2). 보름 사건마다 닭이 가장 몰린 곳에 절굿공이가 떨어진다.
 * 달빛 원이 0.7초 먼저 보이고, 떨어질 때 달 피해와 기절을 준다. 범위 스탯은 엔진이 장판에 곱한다.
 */
export default defineCard({
  id: 'oktokki',
  name: { ko: '옥토끼' },
  desc: { ko: '보름마다 절굿공이가 닭 무리에 떨어진다.' },
  detail: [{ ko: '둘레 150에 달 피해 50과 기절 0.8초' }, { ko: '닭이 가장 몰린 곳을 고른다' }, { ko: '장마다 피해 +50' }],
  suit: 'moon',
  rank: 'tti',
  icon: { motif: 'fullmoon', variant: 0, tint: P.moon },
  hooks: {
    onTick(ctx) {
      due(ctx);
      if (!fullMoon(ctx)) return;
      if (moonVoice(ctx)) ctx.say({ ko: '보름.' });
      const at = crowdedSpot(ctx);
      if (at === null) return;
      const { x, y } = at;
      const z = ctx.zone({
        x,
        y,
        shape: { kind: 'circle', r: R },
        visual: 'moon',
        color: P.moon,
        delay: DROP,
        duration: 0,
        damage: lv(ctx, 50) * ctx.level,
        element: 'moon',
        status: [{ id: 'stun', power: 1, duration: 0.8 }],
      });
      later(ctx, z.delay, (c) => {
        c.fx('shake', x, y, { s: 0.3 });
        c.fx('dust', x, y, { s: 2.5, c: P.moon });
      });
    },
  },
});
