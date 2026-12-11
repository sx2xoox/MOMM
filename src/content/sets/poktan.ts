import { P, SUIT_COLOR } from '@/render/palette';
import { defineSet } from '@/sim/registry';
import type { Enemy, PlayerCtx } from '@/sim/types';
import { alive, ar, lv } from '../cards/_lib';

const NAME = { ko: '폭탄' };
/** 이만큼 불타면 터진다 */
const NEED = 10;
/** 정예와 우두머리는 이만큼으로 센다 */
const BIG = 5;
const COOLDOWN = 8;
/** 세는 간격 */
const LOOK = 0.25;
/** 한 번에 담는 닭 · 한 차례에 터뜨리는 닭 · 차례 사이 */
const MAX_Q = 40;
const BATCH = 6;
const GAP = 0.05;
const RADIUS = 80;
/** 터지는 닭의 최대 체력 몫. lv(CAP) 를 넘지 않는다 */
const SHARE = 0.2;
const CAP = 60;
const KNOCK = 100;

/** 터질 차례를 기다리는 닭 하나. 앞의 폭발에 먼저 쓰러져도 제 자리에서 터진다 */
interface Fuse {
  id: number;
  x: number;
  y: number;
  hp: number;
}

interface Mem {
  cd?: number;
  q?: Fuse[];
  next?: number;
  said?: boolean;
}

/** 족보가 선 것을 알린다(흔들기와 같다). 6장 족보라 고리가 둘이고 징이 함께 운다 */
function stood(ctx: PlayerCtx): void {
  const n = ctx.counter('stood');
  if (n <= 0) return;
  ctx.counter('stood', -n);
  const pl = ctx.player;
  ctx.fx('ring', pl.x, pl.y, { s: 140, c: SUIT_COLOR.fire });
  ctx.fx('ring', pl.x, pl.y, { s: 240, c: SUIT_COLOR.fire });
  ctx.fx('sfx', pl.x, pl.y, { str: 'bak' });
  ctx.fx('sfx', pl.x, pl.y, { str: 'jing_soft' });
  ctx.fx('text', pl.x, pl.y - 34, { str: NAME.ko, id: pl.slot });
}

/** 줄 선 닭을 0.05초마다 여섯씩 터뜨린다. 처음 터질 때 「폭탄.」 */
function burst(ctx: PlayerCtx, m: Mem): void {
  const q = m.q;
  if (q === undefined || q.length === 0 || ctx.time + 1e-9 < (m.next ?? 0)) return;
  m.next = ctx.time + GAP;
  const pl = ctx.player;
  if (m.said !== true) {
    m.said = true;
    ctx.say({ ko: '폭탄.' });
    ctx.fx('shake', pl.x, pl.y, { s: 0.4 });
  }
  const r = ar(ctx, RADIUS);
  const cap = lv(ctx, CAP);
  for (let i = 0; i < BATCH && q.length > 0; i++) {
    const f = q.shift()!;
    const e = alive(ctx, f.id);
    const x = e?.x ?? f.x;
    const y = e?.y ?? f.y;
    const hp = e?.maxHp ?? f.hp;
    ctx.hitCircle(x, y, r, { damage: Math.min(hp * SHARE, cap), element: 'fire', knockback: KNOCK });
    ctx.fx('explode', x, y, { s: r, c: P.wisp });
  }
}

/**
 * 폭탄 (cards.md §13). 불 6장. 내 화상이 걸린 닭이 열 마리(정예 · 우두머리는 다섯으로 센다)가 되면
 * 그 닭들이 한꺼번에 터진다: 닭마다 둘레 80 에 그 닭 최대 체력의 20%(lv(60) 까지) 불 피해. 8초에 한 번.
 * 가까운 닭부터 0.05초마다 여섯씩 터져 밤손님에게서 물결처럼 번진다. 화상은 꺼지지 않는다.
 * 모인 수는 눈금(점 10개)으로 보인다. 재사용 동안은 눈금을 내린다.
 * 화약 주머니가 있으면 이 폭발에 쓰러진 불타는 닭이 다시 터진다(그 패의 onKill).
 */
export default defineSet({
  id: 'poktan',
  name: NAME,
  desc: { ko: '불타는 닭이 열 마리가 되면 한꺼번에 터진다.' },
  detail: [{ ko: '닭마다 둘레 80에 최대 체력의 20%' }, { ko: '정예와 우두머리는 다섯 마리로 센다' }, { ko: '8초에 한 번' }],
  need: { suit: 'fire', count: 6 },
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
    },
    onNodeEnter(ctx) {
      ctx.gauge('lit', null);
    },
    onTick(ctx) {
      stood(ctx);
      const m = ctx.mem as Mem;
      if (ctx.every('p', LOOK)) {
        if ((m.cd ?? 0) > ctx.time) ctx.gauge('lit', null);
        else {
          const slot = ctx.player.slot;
          const lit: Enemy[] = [];
          let n = 0;
          for (const e of ctx.world.enemies) {
            if (e.dead) continue;
            const b = e.statuses.burn;
            if (b === undefined || b.t <= 0 || b.by !== slot) continue;
            n += e.elite || e.boss !== null ? BIG : 1;
            lit.push(e);
          }
          if (n < NEED) ctx.gauge('lit', n > 0 ? { value: n, max: NEED } : null);
          else {
            m.cd = ctx.time + COOLDOWN;
            ctx.gauge('lit', null);
            const pl = ctx.player;
            const d2 = (e: Enemy): number => (e.x - pl.x) ** 2 + (e.y - pl.y) ** 2;
            lit.sort((a, b) => d2(a) - d2(b));
            if (lit.length > MAX_Q) lit.length = MAX_Q;
            m.q = lit.map((e) => ({ id: e.id, x: e.x, y: e.y, hp: e.maxHp }));
            m.next = ctx.time;
            m.said = false;
          }
        }
      }
      burst(ctx, m);
    },
  },
});
