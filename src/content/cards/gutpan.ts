import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/**
 * 굿판 (cards.md §10). 고유 재주를 쓰면 재주 전부의 재사용을 끝내 다음 틱에 한꺼번에 나가게 한다.
 * refund 에 재주 id 를 꼭 준다. 주지 않으면 방금 쓴 고유 재주까지 돌아와 끝없이 돈다.
 */
export default defineCard({
  id: 'gutpan',
  name: { ko: '굿판' },
  desc: { ko: '고유 재주를 쓰면 재주가 전부 바로 나간다.' },
  detail: [{ ko: '모든 재주의 재사용이 그 자리에서 끝난다' }, { ko: '2장: 4초 동안 재주 피해 +30%' }],
  suit: 'moon',
  rank: 'kkut',
  // 굿판의 부적 두 장. 타오르는 변주(2)는 불꽃이 불 기운 색(P.wisp)이라 불 패로 읽혀 쓰지 않는다
  icon: { motif: 'talisman', variant: 1, tint: P.moon },
  unlock: 'ach.gutpan',
  hooks: {
    onActive(ctx) {
      for (const s of ctx.player.skills) ctx.refund(999, s.defId);
      if (ctx.level >= 2) ctx.buff('gut', [{ stat: 'skillPower', pct: 0.3 }], 4);
      const pl = ctx.player;
      ctx.fx('ring', pl.x, pl.y, { s: 120, c: P.moon });
      ctx.fx('sfx', pl.x, pl.y, { str: 'jing_soft' });
    },
  },
});
