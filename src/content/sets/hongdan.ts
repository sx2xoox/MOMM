import { P } from '@/render/palette';
import { defineSet } from '@/sim/registry';
import type { Enemy } from '@/sim/types';
import { flock } from '../cards/_lib';
import { stood } from './_ireum';

const NAME = { ko: '홍단' };
const CARDS = ['bonghwa', 'pungbibaksan', 'pandon'];

/**
 * 다음에 자리를 물려받을 닭: 무리에 남은 닭 가운데 서열이 가장 높은(rank 가 가장 낮은) 닭.
 * 엔진이 대장으로 세우지 않는 닭(이미 대장인 닭 · noLeader · 우두머리)은 건너뛴다.
 */
function heir(list: readonly Enemy[]): Enemy | null {
  let h: Enemy | null = null;
  for (const e of list) {
    if (e.dead || e.leader || e.boss !== null || e.def.noLeader === true) continue;
    if (h === null || e.rank < h.rank) h = e;
  }
  return h;
}

/**
 * 홍단 (cards.md §14). 봉화 · 풍비박산 · 판돈. 대장닭이 쓰러지면 자리를 물려받을 닭이 그 자리에서 함께 쓰러진다.
 * 정예는 버틴다(우두머리는 물려받지 않는다). 후계자는 아직 대장이 아니라서 이 처치는 onUsurp 를 다시 부르지 않고,
 * 엽전과 낟알은 보통 처치처럼 떨어진다. 1.6초 뒤에는 그다음 서열이 자리를 잇는다.
 * 훅 순서가 패 → 족보라서 세 장이 무리에 불을 붙이고, 흩고, 엽전을 낸 다음에 후계자가 쓰러진다.
 */
export default defineSet({
  id: 'hongdan',
  name: NAME,
  desc: { ko: '대장닭이 쓰러지면 다음 서열도 함께 쓰러진다.' },
  detail: [{ ko: '자리를 물려받을 닭이 그 자리에서 쓰러진다' }, { ko: '정예와 우두머리는 버틴다' }, { ko: '그 닭의 엽전과 낟알은 그대로 떨어진다' }],
  need: { cards: CARDS },
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
    },
    onTick(ctx) {
      stood(ctx, NAME.ko, CARDS);
    },
    onUsurp(ctx, ev) {
      const h = heir(flock(ctx, ev));
      if (h === null || h.elite) return;
      // 쓰러뜨리는 획은 내 불(도깨비불)의 색이다. 치자색은 주울 것의 색이라 쓰지 않는다(DESIGN §6)
      ctx.fx('slash', h.x, h.y, { a: Math.atan2(h.y - ev.y, h.x - ev.x), s: 56, c: P.wisp });
      ctx.fx('feathers', h.x, h.y, { n: 10 });
      ctx.hit(h, { damage: h.hp + 1, element: 'fire', raw: true });
    },
  },
});
