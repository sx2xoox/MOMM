import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import type { Enemy } from '@/sim/types';
import { ar, lv } from './_lib';

/** 터질 차례를 기다리는 주머니 하나 */
interface Blast {
  x: number;
  y: number;
  d: number;
  r: number;
  at: number;
  /** 몇 번째 고리인가. 처음 쓰러진 닭이 0, 이 주머니에 쓰러진 닭의 주머니가 1 … */
  gen: number;
}

interface Mem {
  q?: Blast[];
  /** 지금 터지고 있는 주머니의 고리. 그 폭발에 쓰러진 닭의 onKill 이 이것을 읽는다 */
  cur?: number;
  /** 닭 번호 → 다시 주머니에 맞을 수 있는 때 */
  lock?: Record<number, number>;
  locks?: number;
}

const DELAY = 0.12;
const PER_TICK = 8;
const QUEUE = 64;
/** 고리마다 이만큼 약해지고, MAX_GEN 번째 고리까지만 번진다 */
const DECAY = 0.6;
const MAX_GEN = 3;
/** 한 닭은 이 동안 주머니에 한 번만 맞는다: 떼 안에서 수십 개가 한 닭에게 겹쳐 들지 않게 */
const LOCK = 0.6;
/** 잠금 표가 이만큼 차면 지난 것을 걷어 낸다 */
const LOCK_PRUNE = 256;

/**
 * 화약 주머니 (cards.md §5). 불타던 닭이 쓰러지면 0.12초 뒤 그 자리가 터진다(둘레 90, 최대 체력의 25%. 2장: 110 · 35%).
 * 화상은 걸지 않는다. 연쇄는 이미 불타는 닭끼리만 이어지고, 늦게 터져서 물결처럼 보인다. 불을 깔아 두는 패가 심지다.
 *
 * 피해가 그 닭 최대 체력의 몫이라 그대로 두면 공격력이 오를수록 한 마리가 떼 전체를 지운다. 그래서 둘을 막는다:
 *  - 한 닭은 0.6초 동안 주머니에 한 번만 맞는다(촘촘한 떼에서 폭발 수십 개가 겹쳐 들지 않게).
 *  - 주머니에 쓰러진 닭의 주머니는 한 고리 바깥이다: 고리마다 ×0.6, 세 고리 바깥까지.
 * 그래서 성한 떼는 둘레만 터지고, 미리 불에 깎인 떼일수록 멀리 번진다.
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
      const m = ctx.mem as Mem;
      const gen = m.cur === undefined ? 0 : m.cur + 1;
      if (gen > MAX_GEN) return;
      const q = (m.q ??= []);
      if (q.length >= QUEUE) return;
      const two = ctx.level >= 2;
      const d = Math.min(ev.maxHp * (two ? 0.35 : 0.25), lv(ctx, 140)) * DECAY ** gen;
      q.push({ x: ev.x, y: ev.y, d, r: ar(ctx, two ? 110 : 90), at: ctx.time + DELAY, gen });
    },
    onNodeEnter(ctx) {
      const m = ctx.mem as Mem;
      m.q = [];
      m.lock = {};
      m.locks = 0;
    },
    onTick(ctx) {
      const m = ctx.mem as Mem;
      const q = m.q;
      if (q === undefined) return;
      const now = ctx.time + 1e-9;
      const lock = (m.lock ??= {});
      // 터지며 쓰러진 닭이 넣는 주머니는 뒤에 붙고 0.12초 뒤라 이번 틱에는 터지지 않는다
      for (let n = 0; n < PER_TICK && q.length > 0 && q[0].at <= now; n++) {
        const b = q.shift()!;
        // enemiesIn 의 배열은 다음 호출 때 다시 쓰이니 골라 담아 둔다
        const near: Enemy[] = [];
        for (const e of ctx.enemiesIn(b.x, b.y, b.r)) if (!e.dead && !((lock[e.id] ?? 0) > now)) near.push(e);
        m.cur = b.gen;
        try {
          for (const e of near) {
            if (lock[e.id] === undefined) m.locks = (m.locks ?? 0) + 1;
            lock[e.id] = now + LOCK;
            ctx.hit(e, { damage: b.d, element: 'fire', knockback: 120, dirX: e.x - b.x, dirY: e.y - b.y });
          }
        } finally {
          m.cur = undefined;
        }
        ctx.fx('explode', b.x, b.y, { s: b.r, c: P.wisp, n: 0 });
      }
      if ((m.locks ?? 0) >= LOCK_PRUNE) {
        let left = 0;
        for (const k in lock) {
          if (lock[k] > now) left++;
          else delete lock[k];
        }
        m.locks = left;
      }
    },
  },
});
