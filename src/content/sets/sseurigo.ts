import { SUIT_COLOR } from '@/render/palette';
import { defineSet } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';

const NAME = { ko: '쓰리고' };
/** 한 마리에 쏘는 속도 */
const STEP = 0.02;
/** 쌓는 한도(+40%) */
const MAX = 20;
/** 이 초 안에 다음 닭을 쓰러뜨려야 이어진다 */
const WINDOW = 3;

interface Mem {
  k?: number;
  until?: number;
}

/** 족보가 선 것을 알린다(흔들기와 같다). 6장 족보라 고리가 둘이고 징이 함께 운다 */
function stood(ctx: PlayerCtx): void {
  const n = ctx.counter('stood');
  if (n <= 0) return;
  ctx.counter('stood', -n);
  const pl = ctx.player;
  ctx.fx('ring', pl.x, pl.y, { s: 140, c: SUIT_COLOR.shock });
  ctx.fx('ring', pl.x, pl.y, { s: 240, c: SUIT_COLOR.shock });
  ctx.fx('sfx', pl.x, pl.y, { str: 'bak' });
  ctx.fx('sfx', pl.x, pl.y, { str: 'jing_soft' });
  ctx.fx('text', pl.x, pl.y - 34, { str: NAME.ko, id: pl.slot });
}

/**
 * 쓰리고 (cards.md §13). 벼락 6장. 닭을 쓰러뜨릴 때마다 연장의 쏘는 속도가 2% 씩 오른다(20마리, +40% 까지).
 * 3초 동안 아무도 못 쓰러뜨리면 처음부터다(보정은 buff 라 3초 뒤 스스로 걷히고, 길목이 바뀌어도 풀린다).
 * 5 · 10 · 20마리째에 「고.」「투고.」「쓰리고.」. 이어 온 수는 눈금(막대)으로 보인다. 끊길 것이 보여야 이어 간다.
 */
export default defineSet({
  id: 'sseurigo',
  name: NAME,
  desc: { ko: '닭을 쓰러뜨릴수록 손이 빨라진다.' },
  detail: [{ ko: '한 마리에 쏘는 속도 +2%, +40%까지' }, { ko: '3초 동안 못 쓰러뜨리면 처음부터' }],
  need: { suit: 'shock', count: 6 },
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
    },
    onNodeEnter(ctx) {
      ctx.gauge('go', null);
    },
    onTick(ctx) {
      stood(ctx);
      const m = ctx.mem as Mem;
      if ((m.k ?? 0) > 0 && ctx.time > (m.until ?? 0)) {
        m.k = 0;
        ctx.gauge('go', null);
      }
    },
    onKill(ctx) {
      const m = ctx.mem as Mem;
      const was = m.k ?? 0;
      const k = Math.min(MAX, was + 1);
      m.k = k;
      m.until = ctx.time + WINDOW;
      ctx.buff('go', [{ stat: 'fireRate', pct: STEP * k }], WINDOW);
      ctx.gauge('go', { value: k, max: MAX, style: 'bar' });
      if (k === was) return;
      if (k === 5) ctx.say({ ko: '고.' });
      else if (k === 10) ctx.say({ ko: '투고.' });
      else if (k === MAX) ctx.say({ ko: '쓰리고.' });
    },
  },
});
