import { P, SUIT_COLOR } from '@/render/palette';
import { Cards, defineSet } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';

const NAME = { ko: '청단' };
const CARDS = ['goppul', 'nalbyeorak', 'mogitbul'];
/** 싸움터의 닭이 멎는 시간 */
const STUN = 1.2;
/** 피해 + 의 몫과 시간 */
const DAMAGE = 0.25;
const KEEN = 6;
/** 한 번 멎게 한 뒤 쉬는 시간 */
const REST = 8;
/** 고리가 덮는 넓이(싸움터) */
const SWEEP = 900;

/**
 * 족보가 선 것을 알린다(고도리와 같다). 세 패의 기운 색 고리가 세 겹 퍼지고 박과 징이 울고 머리 위에 족보 이름이 뜬다.
 */
function stood(ctx: PlayerCtx): void {
  const n = ctx.counter('stood');
  if (n <= 0) return;
  ctx.counter('stood', -n);
  const pl = ctx.player;
  CARDS.forEach((id, i) => {
    const suit = Cards.find(id)?.suit;
    if (suit !== undefined) ctx.fx('ring', pl.x, pl.y, { s: 120 + 70 * i, c: SUIT_COLOR[suit] });
  });
  ctx.fx('sfx', pl.x, pl.y, { str: 'bak' });
  ctx.fx('sfx', pl.x, pl.y, { str: 'jing' });
  ctx.fx('text', pl.x, pl.y - 34, { str: NAME.ko, id: pl.slot });
}

/**
 * 청단 (cards.md §14). 고뿔 · 날벼락 · 모깃불. 울음을 끊으면 싸움터의 닭이 전부 1.2초 멎고, 6초 동안 피해 +25%.
 * 한 번 멎게 하면 8초 쉰다: 울음 길목과 울음 장 변덕에서는 끊기가 1~2초마다 와서, 쉬지 않으면 싸움터가 내내 멎어
 * 닭의 전조가 뜻을 잃는다. 쉬는 동안의 끊기는 피해 +25% 의 시간만 다시 잡는다.
 * 우두머리 · 정예는 엔진이 기절을 짧게 자르고, 풀린 뒤 2초 동안은 받지 않는다.
 * 소리가 뚝 끊기는 한 박자: 고리 · 흰 번쩍임과 함께 징 한 번(배경음을 잠깐 줄이는 일은 소리 쪽 몫이다).
 */
export default defineSet({
  id: 'cheongdan',
  name: NAME,
  desc: { ko: '울음을 끊으면 싸움터의 닭이 전부 멎는다.' },
  detail: [{ ko: '모든 닭이 1.2초 기절한다' }, { ko: '6초 동안 피해 +25%' }, { ko: '한 번 멎게 하면 8초 쉰다' }],
  need: { cards: CARDS },
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
    },
    onTick(ctx) {
      stood(ctx);
    },
    onCrowCut(ctx, x, y) {
      ctx.buff('cd', [{ stat: 'damage', pct: DAMAGE }], KEEN);
      const m = ctx.mem as { next?: number };
      if (ctx.time < (m.next ?? 0)) return;
      m.next = ctx.time + REST;
      // applyStatus 가 부르는 다른 출처의 훅이 목록을 흔들지 않게 먼저 베껴 둔다
      const all = ctx.world.enemies.filter((e) => !e.dead && e.spawnT <= 0);
      for (const e of all) ctx.applyStatus(e, { id: 'stun', power: 1, duration: STUN });
      ctx.fx('flash', x, y, { c: P.ice, s: 0.2 });
      ctx.fx('ring', x, y, { s: SWEEP, c: P.ice });
      ctx.fx('sfx', x, y, { str: 'jing' });
    },
  },
});
