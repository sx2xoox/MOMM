import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 회피가 끝난 뒤 첫 발을 기다리는 시간 */
const ARM = 1.5;
/** 첫 발로 치는 창. 딱총의 한 방, 꿰뚫는 살 한 대가 통째로 "첫 발"이 되게 한다 */
const WINDOW = 0.15;

interface Mem {
  arm?: number;
  win?: number;
}

/**
 * 등잔 밑 (cards.md §9). 회피가 끝나고 1.5초 안에 연장이 처음 맞힌 타격(과 그 뒤 0.15초)이 반드시 치명타이고 피해 +30% 씩(30 · 60 · 90%).
 * 피해 0 인 타격(연장이 거는 상태이상만)은 첫 발로 치지 않는다.
 */
export default defineCard({
  id: 'deungjanmit',
  name: { ko: '등잔 밑' },
  desc: { ko: '회피 뒤 첫 발이 반드시 치명타다.' },
  detail: [{ ko: '회피가 끝나고 1.5초 안의 첫 발' }, { ko: '그 발의 피해 +30%' }, { ko: '장마다 +30%' }],
  suit: 'shadow',
  rank: 'tti',
  icon: { motif: 'deungjan', tint: P.shade },
  hooks: {
    onDashEnd(ctx) {
      (ctx.mem as Mem).arm = ctx.time + ARM;
    },
    modifyHit(ctx, spec, target) {
      if (spec.source?.kind !== 'weapon' || !(spec.damage > 0)) return;
      const m = ctx.mem as Mem;
      const now = ctx.time;
      if ((m.arm ?? 0) > now) {
        m.arm = 0;
        m.win = now + WINDOW;
        const pl = ctx.player;
        ctx.fx('slash', target.x, target.y, { a: Math.atan2(target.y - pl.y, target.x - pl.x), c: P.shade });
      }
      if ((m.win ?? 0) > now) {
        spec.critAdd = (spec.critAdd ?? 0) + 1;
        spec.damage *= 1 + 0.3 * ctx.level;
      }
    },
  },
});
