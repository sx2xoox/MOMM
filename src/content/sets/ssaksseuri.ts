import { P } from '@/render/palette';
import { defineSet } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';
import { ar, lv } from '../cards/_lib';
import { stood } from './_stood';

const NAME = { ko: '싹쓸이' };
/** 몇 마리마다 돌풍이 부는가 */
const EVERY = 20;
const R = 420;
const DAMAGE = 40;
const PUSH = 600;
/** 돌풍 뒤 잠깐 넓히는 줍는 범위 */
const PULL = 2000;
const PULL_TIME = 1;

/** 다음 돌풍까지 채운 몫을 눈금(막대)으로 띄운다 */
function show(ctx: PlayerCtx): void {
  ctx.gauge('k', { value: ctx.counter('k') % EVERY, max: EVERY, style: 'bar' });
}

/**
 * 싹쓸이 (cards.md §13). 바람 6장이면 선다. 내가 쓰러뜨린 닭이 스무 마리 찰 때마다 둘레 420 에 돌풍이 분다:
 * 바람 피해 40 과 멀리 밀기, 그리고 1초 동안 줍는 범위 +2000 으로 떨어진 낟알 · 엽전이 한꺼번에 날아온다.
 * 마릿수는 판 내내 이어 센다(ctx.counter). 깨진 알은 세지 않는다. 찬 몫은 눈금으로 보인다.
 * 돌풍에 쓰러진 닭은 이 훅이 도는 동안이라 다음 스무 마리에 들지 않는다(훅은 저 자신을 다시 부르지 않는다).
 */
export default defineSet({
  id: 'ssaksseuri',
  name: NAME,
  desc: { ko: '닭 스무 마리마다 돌풍이 판을 쓴다.' },
  detail: [{ ko: '둘레 420에 바람 피해 40, 멀리 밀어낸다' }, { ko: '떨어진 것이 전부 끌려온다' }],
  need: { suit: 'wind', count: 6 },
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
      show(ctx);
    },
    onNodeEnter(ctx) {
      show(ctx);
    },
    onTick(ctx) {
      stood(ctx, NAME.ko, 'wind', true);
    },
    onKill(ctx, ev) {
      // 깨진 알은 닭이 아니다(판 통계도 kill:<id> 로 세지 않는다)
      if (ev.egg === true) return;
      const n = ctx.counter('k', 1);
      if (n % EVERY !== 0) {
        show(ctx);
        return;
      }
      const pl = ctx.player;
      const x = pl.x;
      const y = pl.y;
      const r = ar(ctx, R);
      ctx.hitCircle(x, y, r, { damage: lv(ctx, DAMAGE), element: 'wind', knockback: PUSH });
      ctx.buff('pick', [{ stat: 'pickupRadius', add: PULL }], PULL_TIME);
      ctx.fx('ring', x, y, { s: r, c: P.jade });
      ctx.fx('leaf', x, y, { n: 12, s: 2, c: P.jade });
      ctx.fx('dust', x, y, { s: 3 });
      ctx.fx('sfx', x, y, { str: 'swish' });
      show(ctx);
    },
  },
});
