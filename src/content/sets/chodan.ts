import { P } from '@/render/palette';
import { defineSet } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';
import { lv } from '../cards/_lib';
import { stood } from './_ireum';

const NAME = { ko: '초단' };
const CARDS = ['gwansol', 'ssuktteum', 'galdae'];
/** 풀을 깔지 보는 간격 · 이만큼 움직였으면 새 풀 */
const LOOK = 0.4;
const STEP = 30;
const RADIUS = 44;
const LIFE = 3;
const SLOW = 0.35;
/** 풀이 0.5초마다 주는 작은 피해 */
const NIBBLE = 2;
/** 길목마다 느는 최대 체력 */
const GROW = 2;

/** 지나온 길목 수만큼 최대 체력을 건다. 0 이면 걷는다 */
function grow(ctx: PlayerCtx, n: number): void {
  ctx.setMods('hp', n > 0 ? [{ stat: 'maxHp', add: GROW * n }] : []);
}

/**
 * 초단 (cards.md §14). 관솔 · 쑥뜸 · 갈대. 지나간 자리에 풀이 돋는다: 0.4초마다, 마지막 풀에서 30 넘게 움직였으면
 * 발밑에 둘레 44 의 풀 장판(3초, 밟은 닭 35% 느려짐, 0.5초마다 lv(2) 바람 피해)을 깐다. 넓이 · 지속 스탯은 타지 않는다.
 * 살아 있는 풀은 여덟 장쯤이라 쫓아오는 닭 떼의 앞줄이 늘 느리다.
 * 목표를 이룬 길목마다 최대 체력 +2 와 회복 2. 수는 ctx.counter 라 족보가 깨졌다 다시 서도 이어 센다(설 때 다시 건다).
 */
export default defineSet({
  id: 'chodan',
  name: NAME,
  desc: { ko: '지나간 자리에 풀이 돋아 닭의 발을 잡는다.' },
  detail: [{ ko: '풀은 3초. 밟은 닭은 35% 느려진다' }, { ko: '길목을 지날 때마다 최대 체력 +2' }],
  need: { cards: CARDS },
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
      grow(ctx, ctx.counter('n'));
    },
    onTick(ctx) {
      stood(ctx, NAME.ko, CARDS);
      if (!ctx.every('g', LOOK)) return;
      const pl = ctx.player;
      if (!pl.alive || pl.downed) return;
      const m = ctx.mem as { x?: number; y?: number };
      if (m.x !== undefined && m.y !== undefined && Math.hypot(pl.x - m.x, pl.y - m.y) <= STEP) return;
      m.x = pl.x;
      m.y = pl.y;
      ctx.zone({
        x: pl.x,
        y: pl.y,
        shape: { kind: 'circle', r: RADIUS },
        visual: 'wind',
        color: P.jade,
        duration: LIFE,
        tick: 0.5,
        damage: lv(ctx, NIBBLE),
        element: 'wind',
        slow: SLOW,
        raw: true,
      });
      ctx.fx('leaf', pl.x, pl.y, { n: 2, c: P.jade });
    },
    onNodeClear(ctx) {
      grow(ctx, ctx.counter('n', 1));
      ctx.heal(GROW);
    },
  },
});
