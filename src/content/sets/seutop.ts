import { P, SUIT_COLOR } from '@/render/palette';
import { defineSet } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';

const NAME = { ko: '스톱' };
const RADIUS = 500;
const COOLDOWN = 12;

/** 족보가 선 것을 알린다(흔들기와 같다). 6장 족보라 고리가 둘이고 징이 함께 운다 */
function stood(ctx: PlayerCtx): void {
  const n = ctx.counter('stood');
  if (n <= 0) return;
  ctx.counter('stood', -n);
  const pl = ctx.player;
  ctx.fx('ring', pl.x, pl.y, { s: 140, c: SUIT_COLOR.frost });
  ctx.fx('ring', pl.x, pl.y, { s: 240, c: SUIT_COLOR.frost });
  ctx.fx('sfx', pl.x, pl.y, { str: 'bak' });
  ctx.fx('sfx', pl.x, pl.y, { str: 'jing_soft' });
  ctx.fx('text', pl.x, pl.y - 34, { str: NAME.ko, id: pl.slot });
}

/**
 * 스톱 (cards.md §13). 서리 6장. 맞으면(피해가 실제로 들어간 때) 둘레 500 의 닭이 전부 언다. 12초에 한 번, 길목마다 처음부터.
 * 냉기 1 을 한꺼번에 쌓아 곧바로 빙결로 넘긴다: 닭은 1.6초, 우두머리는 0.4초(엔진이 자른다). 기절 틈인 우두머리 · 정예는 버틴다.
 * 얼어붙은 닭은 동태 · 얼음끌 · 서릿발 · 석빙고의 먹이가 된다. 맞는 일이 반격의 신호가 된다.
 */
export default defineSet({
  id: 'seutop',
  name: NAME,
  desc: { ko: '맞으면 둘레의 닭이 전부 얼어붙는다.' },
  detail: [{ ko: '둘레 500의 닭이 1.6초 언다' }, { ko: '12초에 한 번' }],
  need: { suit: 'frost', count: 6 },
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
    },
    onTick(ctx) {
      stood(ctx);
    },
    onHurt(ctx) {
      const m = ctx.mem as { cd?: number };
      if ((m.cd ?? 0) > ctx.time) return;
      m.cd = ctx.time + COOLDOWN;
      const pl = ctx.player;
      // applyStatus 가 부르는 다른 패의 훅이 enemiesIn 을 다시 쓸 수 있어 먼저 베껴 둔다
      const near = ctx.enemiesIn(pl.x, pl.y, RADIUS).slice();
      for (const e of near) ctx.applyStatus(e, { id: 'chill', power: 1, duration: 2 });
      ctx.fx('ring', pl.x, pl.y, { s: RADIUS, c: P.ice });
      ctx.fx('snow', pl.x, pl.y, { n: 16, s: 3 });
      ctx.say({ ko: '스톱.' });
    },
  },
});
