import { P, SUIT_COLOR } from '@/render/palette';
import { Cards, defineSet } from '@/sim/registry';
import type { Enemy, PlayerCtx } from '@/sim/types';
import { crowing, lv } from '../cards/_lib';

const NAME = { ko: '고도리' };
const CARDS = ['kkachi', 'kkamagwi', 'solgae'];
/** 새 한 마리가 내려오는 간격 */
const EVERY = 2;
/** 새가 노리는 거리 */
const RANGE = 600;
/** 까치 · 까마귀의 쪼기 */
const PECK = 25;
/** 솔개가 채 갈 졸개가 없을 때 */
const TALON = 60;
const KNOCK = 300;
/** 새가 내리꽂았다 채 오르는 획: 닭 위에 중심을 둔 아래로 처진 호. 새마다 조금씩 기운다 */
const SWOOP = 50;
const TILT = [-0.3, 0.3, 0] as const;
const UP = -Math.PI / 2;
const BIRD = [P.gardenia, P.shade, P.jade] as const;

/**
 * 족보가 선 것을 알린다. onAcquire 는 고르기 창이 떠 있을 때 불리므로 알림은 싸움이 다시 도는 첫 틱에 낸다
 * (길목 사이에 서도 ctx.counter 라 다음 싸움까지 남는다). 이름 족보는 세 패의 기운 색 고리가 세 겹 퍼지고 박과 징이 울고
 * 머리 위에 족보 이름이 뜬다.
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

/** 가까운 것부터: 600 안의 우는 닭 → 대장닭 → 아무 닭 */
function prey(ctx: PlayerCtx): Enemy | null {
  const pl = ctx.player;
  let cry: Enemy | null = null;
  let lead: Enemy | null = null;
  let dc = Infinity;
  let dl = Infinity;
  for (const e of ctx.enemiesIn(pl.x, pl.y, RANGE)) {
    if (e.dead) continue;
    const d = (e.x - pl.x) ** 2 + (e.y - pl.y) ** 2;
    if (crowing(e) && d < dc) {
      cry = e;
      dc = d;
    } else if (e.leader && d < dl) {
      lead = e;
      dl = d;
    }
  }
  return cry ?? lead ?? ctx.randomEnemy(RANGE);
}

/** 솔개가 채 갈 졸개: 우는 졸개를 먼저, 없으면 가장 가까운 졸개 */
function small(ctx: PlayerCtx): Enemy | null {
  const pl = ctx.player;
  let best: Enemy | null = null;
  let bd = Infinity;
  for (const e of ctx.enemiesIn(pl.x, pl.y, RANGE)) {
    if (e.dead || e.def.tier !== 'fodder' || e.boss !== null) continue;
    const d = (e.x - pl.x) ** 2 + (e.y - pl.y) ** 2 - (crowing(e) ? 1e9 : 0);
    if (d < bd) {
      best = e;
      bd = d;
    }
  }
  return best;
}

function dive(ctx: PlayerCtx, e: Enemy, i: number): void {
  ctx.fx('slash', e.x, e.y - SWOOP * 0.8, { a: Math.PI / 2 + TILT[i]!, s: SWOOP, c: BIRD[i] });
  ctx.fx('sfx', e.x, e.y, { str: 'swish' });
}

/**
 * 고도리 (cards.md §14). 까치 · 까마귀 · 솔개. 2초마다 새 한 마리가 번갈아 내려와 닭을 쫀다.
 * 노리는 닭은 600 안의 우는 닭, 없으면 대장닭, 없으면 아무 닭. 노릴 닭이 없으면 차례를 넘기지 않는다.
 *  까치: lv(25) 피해 + 엽전 1닢. 까마귀: lv(25) 그림자 피해 + 저주(0.25, 5초).
 *  솔개: 600 안의 졸개 하나를 통째로 채 간다(남은 체력 + 1, 그대로). 졸개가 없으면 lv(60) 바람 피해와 밀치기 300.
 * 새 그림은 fx 한 획(위에서 내리꽂는 slash)이다. 채 간 닭 자리에서는 깃털이 위로 날린다.
 */
export default defineSet({
  id: 'godori',
  name: NAME,
  desc: { ko: '새 세 마리가 번갈아 닭을 쫀다.' },
  detail: [{ ko: '2초마다 한 마리씩. 우는 닭을 먼저 노린다' }, { ko: '까치는 엽전을, 까마귀는 저주를 남긴다' }, { ko: '솔개는 작은 닭을 통째로 채 간다' }],
  need: { cards: CARDS },
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
    },
    onTick(ctx) {
      stood(ctx);
      if (!ctx.every('b', EVERY)) return;
      const m = ctx.mem as { i?: number };
      const i = (m.i ?? 0) % 3;
      if (i === 2) {
        const s = small(ctx);
        if (s !== null) {
          m.i = i + 1;
          dive(ctx, s, i);
          ctx.fx('feathers', s.x, s.y, { n: 6, a: UP });
          ctx.hit(s, { damage: s.hp + 1, element: 'wind', raw: true });
          return;
        }
      }
      const t = prey(ctx);
      if (t === null) return;
      m.i = i + 1;
      dive(ctx, t, i);
      if (i === 0) {
        ctx.hit(t, { damage: lv(ctx, PECK), element: 'phys' });
        ctx.addCoins(1);
      } else if (i === 1) {
        ctx.hit(t, { damage: lv(ctx, PECK), element: 'shadow', status: [{ id: 'curse', power: 0.25, duration: 5 }] });
      } else {
        ctx.hit(t, { damage: lv(ctx, TALON), element: 'wind', knockback: KNOCK });
      }
    },
  },
});
