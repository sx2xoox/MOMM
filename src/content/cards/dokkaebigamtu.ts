import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

interface Mem {
  /** 감투가 벗겨지는 시각. buff 는 남은 시간을 읽어 주지 않아 따로 적는다 */
  until?: number;
}

/**
 * 도깨비 감투 (cards.md §9). 회피가 끝나면 1.2초(2장 2초) 동안 흘릴 확률 +60%. 흘리기의 한도(60%)는 엔진이 지킨다.
 * 켜진 동안 0.2초마다 발밑에 먹 한 방울을 흘려 감투를 쓰고 있음을 보인다.
 */
export default defineCard({
  id: 'dokkaebigamtu',
  name: { ko: '도깨비 감투' },
  desc: { ko: '회피 뒤 잠깐 닭의 공격을 흘린다.' },
  detail: [{ ko: '회피가 끝나고 1.2초 동안' }, { ko: '흘릴 확률 +60% (60%가 한도다)' }, { ko: '2장: 2초' }],
  suit: 'shadow',
  rank: 'kkut',
  icon: { motif: 'mask', tint: P.shade },
  hooks: {
    onDashEnd(ctx) {
      const t = ctx.level >= 2 ? 2 : 1.2;
      ctx.buff('cap', [{ stat: 'evade', add: 0.6 }], t);
      (ctx.mem as Mem).until = ctx.time + t;
      const pl = ctx.player;
      ctx.fx('ink', pl.x, pl.y, { n: 5, c: P.shade });
    },
    onTick(ctx) {
      const until = (ctx.mem as Mem).until ?? 0;
      if (ctx.time < until && ctx.every('drip', 0.2)) ctx.fx('ink', ctx.player.x, ctx.player.y, { n: 1, c: P.shade });
    },
  },
});
