import { P, SUIT_COLOR } from '@/render/palette';
import { defineSet } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';
import { fullMoon, moonVoice } from '../cards/_lib';

const NAME = { ko: '삼팔광땡' };
/** 재주의 재사용을 통째로 끝낼 만큼 */
const ALL = 999;

/**
 * 족보가 선 것을 알린다. onAcquire 는 고르기 창이 떠 있을 때 불리므로 알림은 싸움이 다시 도는 첫 틱에 낸다
 * (길목 사이에 서도 ctx.counter 라 다음 싸움까지 남는다). 기운 색 고리가 두 겹 퍼지고 박과 징이 울고 머리 위에 족보 이름이 뜬다.
 */
function stood(ctx: PlayerCtx): void {
  const n = ctx.counter('stood');
  if (n <= 0) return;
  ctx.counter('stood', -n);
  const pl = ctx.player;
  ctx.fx('ring', pl.x, pl.y, { s: 140, c: SUIT_COLOR.moon });
  ctx.fx('ring', pl.x, pl.y, { s: 240, c: SUIT_COLOR.moon });
  ctx.fx('sfx', pl.x, pl.y, { str: 'bak' });
  ctx.fx('sfx', pl.x, pl.y, { str: 'jing_soft' });
  ctx.fx('text', pl.x, pl.y - 34, { str: NAME.ko, id: pl.slot });
}

/**
 * 삼팔광땡 (cards.md §13 · §2). 달 6장이면 선다. 보름 사건마다(길목 시간 12 · 36 · 60 …) 재주 전부와 고유 재주의 재사용이 끝난다.
 * skillId 없이 refund 하면 고유 재주도 함께 돈다. 공산명월을 쥐면 보름이 12초마다 온다.
 * 「보름.」은 달 기운 가운데 차례가 가장 앞이라 쥐고 있으면 늘 이 족보가 말한다(moonVoice).
 */
export default defineSet({
  id: 'sampalgwangttaeng',
  name: NAME,
  desc: { ko: '보름마다 재주가 전부 한꺼번에 나간다.' },
  detail: [{ ko: '보름은 24초에 한 번 온다' }, { ko: '그 순간 모든 재주의 재사용이 끝난다' }, { ko: '고유 재주도 함께 돌아온다' }],
  need: { suit: 'moon', count: 6 },
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
    },
    onTick(ctx) {
      stood(ctx);
      if (!fullMoon(ctx)) return;
      ctx.refund(ALL);
      const { x, y } = ctx.player;
      ctx.fx('flash', x, y, { c: P.moon, s: 0.25 });
      ctx.fx('ring', x, y, { s: 200, c: P.moon });
      ctx.fx('sfx', x, y, { str: 'jing_soft' });
      if (moonVoice(ctx)) ctx.say({ ko: '보름.' });
    },
  },
});
