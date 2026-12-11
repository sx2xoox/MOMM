import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { ar, lv } from './_lib';

/** 터질 차례를 기다리는 주머니 하나 */
interface Blast {
  x: number;
  y: number;
  d: number;
  r: number;
  at: number;
}

const DELAY = 0.12;
const PER_TICK = 8;
const QUEUE = 64;

/**
 * 화약 주머니 (cards.md §5). 불타던 닭이 쓰러지면 0.12초 뒤 그 자리가 터진다(둘레 90, 최대 체력의 25%. 2장: 110 · 35%).
 * 화상은 걸지 않는다. 연쇄는 이미 불타는 닭끼리만 이어지고, 늦게 터져서 물결처럼 보인다. 불을 깔아 두는 패가 심지다.
 */
export default defineCard({
  id: 'hwayak',
  name: { ko: '화약 주머니' },
  desc: { ko: '불타는 닭이 쓰러지면 터진다.' },
  detail: [{ ko: '둘레 90에 그 닭 최대 체력의 25%' }, { ko: '불 피해로 들어간다' }, { ko: '2장: 35%, 둘레 110' }],
  suit: 'fire',
  rank: 'kkut',
  icon: { motif: 'firecracker', tint: P.wisp },
  hooks: {
    onKill(ctx, ev) {
      if (!ev.statuses.includes('burn')) return;
      const m = ctx.mem as { q?: Blast[] };
      const q = (m.q ??= []);
      if (q.length >= QUEUE) return;
      const two = ctx.level >= 2;
      q.push({ x: ev.x, y: ev.y, d: Math.min(ev.maxHp * (two ? 0.35 : 0.25), lv(ctx, 140)), r: ar(ctx, two ? 110 : 90), at: ctx.time + DELAY });
    },
    onTick(ctx) {
      const q = (ctx.mem as { q?: Blast[] }).q;
      if (q === undefined) return;
      const now = ctx.time + 1e-9;
      // 터지며 쓰러진 닭이 넣는 주머니는 뒤에 붙고 0.12초 뒤라 이번 틱에는 터지지 않는다
      for (let n = 0; n < PER_TICK && q.length > 0 && q[0].at <= now; n++) {
        const b = q.shift()!;
        ctx.hitCircle(b.x, b.y, b.r, { damage: b.d, element: 'fire', knockback: 120 });
        ctx.fx('explode', b.x, b.y, { s: b.r, c: P.wisp, n: 0 });
      }
    },
  },
});
