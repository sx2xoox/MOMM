import { P } from '@/render/palette';
import { defineSkill } from '@/sim/registry';
import type { Enemy, PlayerCtx, StatusApply } from '@/sim/types';
import { alive, ar, crowing, flockMates, soon } from './_lib';

/** 줄 하나: 줄을 건 닭(a)과 함께 끌려오는 닭들(ids, a 포함) */
interface Rope {
  a: number;
  ids: number[];
}

/** 줄다리기가 ctx.mem 에 적는 것 */
interface PullMem {
  pull?: {
    ropes: Rope[];
    /** 끌기가 끝나 넘어지는 때 · 다음 당김 */
    end: number;
    next: number;
    /** 비기(줄 둘): 두 무리를 맞당기는 한가운데 */
    mid: boolean;
    mx: number;
    my: number;
  };
}

const REACH = 460;
const PULL = 1.2;
const TUG_EVERY = 0.15;
const TUG = 220;
/** 4단계: 줄을 건 닭은 더 세게 끌어 무리 맨 앞으로 */
const TUG_HEAD = 350;
/** 밤손님 · 한가운데에서 이만큼 안에 들면 더 끌지 않는다 */
const STOP = 90;
const STOP_MID = 30;
/** 5단계: 둘째 줄은 첫 줄의 닭에서 이만큼 넘게 떨어진, 다른 무리의 닭에 건다 */
const APART = 150;
/** 끌려오는 동안 아무것도 못 한다(우는 닭의 울음도 멈춘다) */
const HOLD: StatusApply = { id: 'stun', power: 1, duration: 1.3 };
const CLASH: StatusApply[] = [{ id: 'stun', power: 1, duration: 1.2 }];

/** 줄을 걸 닭: 우는 닭, 대장닭, 아무 닭 차례로 가장 가까운 것. skip 이 true 인 닭은 뺀다 */
function head(ctx: PlayerCtx, skip?: (e: Enemy) => boolean): Enemy | null {
  const pl = ctx.player;
  const ok = (e: Enemy): boolean => skip === undefined || !skip(e);
  return (
    ctx.nearestEnemy(pl.x, pl.y, REACH, (e) => crowing(e) && ok(e)) ??
    ctx.nearestEnemy(pl.x, pl.y, REACH, (e) => e.leader && ok(e)) ??
    ctx.nearestEnemy(pl.x, pl.y, REACH, ok)
  );
}

/** 끌려올 닭: 무리에 들었으면 무리 둘레 300 의 16마리까지, 무리가 없으면 둘레 110 의 8마리까지(줄을 건 닭이 맨 앞) */
function crew(ctx: PlayerCtx, a: Enemy, taken: Set<number>): Rope {
  const flock = a.flockId >= 0;
  const cap = flock ? 16 : 8;
  const around = flock ? flockMates(ctx, a.flockId, a.x, a.y, 300) : ctx.enemiesIn(a.x, a.y, 110).slice();
  const ids = [a.id];
  taken.add(a.id);
  for (const e of around) {
    if (ids.length >= cap) break;
    if (e.dead || taken.has(e.id)) continue;
    ids.push(e.id);
    taken.add(e.id);
  }
  return { a: a.id, ids };
}

/** 넘어진다. 비기로 맞당겼으면 한가운데가 먼저 부딪치고, 그 밖의 닭은 보통으로 넘어진다 */
function fall(ctx: PlayerCtx, p: NonNullable<PullMem['pull']>): void {
  const lv = ctx.level;
  let clashed: Set<number> | null = null;
  if (p.mid) {
    const r = ar(ctx, 120);
    clashed = new Set(ctx.enemiesIn(p.mx, p.my, r).map((e) => e.id));
    ctx.hitCircle(p.mx, p.my, r, { damage: 30, element: 'moon', status: CLASH });
    ctx.fx('ring', p.mx, p.my, { s: r, c: P.moon });
    ctx.fx('dust', p.mx, p.my, { s: r / 40 });
    ctx.fx('shake', p.mx, p.my, { s: 0.5 });
  }
  let fallen = 0;
  for (const rope of p.ropes) {
    // 2단계: 끌려온 닭이 많을수록 더 다친다. 비기에 줄이 하나뿐이면 × 1.7
    let dmg = lv >= 2 ? Math.min(30, 10 + 2 * (rope.ids.length - 1)) : 10;
    if (ctx.awakened && !p.mid) dmg *= 1.7;
    for (const id of rope.ids) {
      const e = alive(ctx, id);
      if (e === null) continue;
      fallen++;
      if (clashed !== null && clashed.has(id)) continue;
      const lie = lv >= 4 && id === rope.a ? 1.3 : 0.7;
      ctx.hit(e, { damage: dmg, element: 'moon', status: [{ id: 'stun', power: 1, duration: lie }] });
      ctx.fx('dust', e.x, e.y, { s: 0.7 });
    }
  }
  ctx.fx('sfx', ctx.player.x, ctx.player.y, { str: 'buk_dung' });
  // 3단계: 넘어뜨린 닭마다 재주가 0.2초 당겨진다(한 번에 2초까지)
  if (lv >= 3 && fallen > 0) ctx.refund(Math.min(2, 0.2 * fallen));
}

/**
 * 줄다리기. 우는 닭이나 대장닭에게 줄을 걸어 그 무리를 통째로 1.2초 동안 끌어온 뒤 넘어뜨린다.
 * 끌려오는 동안은 기절해 있어 울음도 멈춘다. 우두머리는 끌려오지 않고(엔진) 넘어짐만 받는다.
 * 5단계는 다른 무리에 줄을 하나 더 걸고, 비기는 두 무리를 밤손님이 아니라 서로의 한가운데로 맞당긴다.
 */
export default defineSkill({
  id: 'juldarigi',
  name: { ko: '줄다리기' },
  desc: { ko: '줄을 걸어 닭 무리를 통째로 끌어온다.' },
  detail: [
    { ko: '우는 닭, 대장닭 차례로 줄을 건다' },
    { ko: '1.2초 끌려온 무리가 넘어진다: 피해 10' },
    { ko: '넘어진 닭은 0.7초 기절 · 재사용 10초' },
  ],
  element: 'moon',
  suit: 'moon',
  icon: { motif: 'juldarigi', tint: P.moon },
  cooldown: 10,
  unlock: 'ach.seoyeol',
  levels: [
    { desc: { ko: '끌려온 닭이 많을수록 넘어질 때 더 다친다.' } },
    { desc: { ko: '넘어뜨린 닭마다 재주가 0.2초 당겨진다.' } },
    { desc: { ko: '줄을 건 닭을 무리 맨 앞으로 끌어낸다.' } },
    { desc: { ko: '줄이 둘이다. 두 무리를 함께 당긴다.' } },
  ],
  awaken: {
    requires: 'saebyeokdal',
    name: { ko: '암줄 숫줄' },
    desc: { ko: '두 무리를 맞당겨 한가운데서 부딪친다.' },
  },
  cast(ctx) {
    const a = head(ctx);
    if (a === null) {
      soon(ctx, 0.5);
      return;
    }
    const taken = new Set<number>();
    const ropes = [crew(ctx, a, taken)];
    let b: Enemy | null = null;
    if (ctx.level >= 5) {
      b = head(ctx, (e) => taken.has(e.id) || (a.flockId >= 0 && e.flockId === a.flockId) || Math.hypot(e.x - a.x, e.y - a.y) <= APART);
      if (b !== null) ropes.push(crew(ctx, b, taken));
    }
    const mid = ctx.awakened && b !== null;
    (ctx.mem as PullMem).pull = {
      ropes,
      end: ctx.time + PULL,
      next: ctx.time,
      mid,
      mx: b !== null ? (a.x + b.x) / 2 : a.x,
      my: b !== null ? (a.y + b.y) / 2 : a.y,
    };
    for (const rope of ropes) {
      for (const id of rope.ids) {
        const e = alive(ctx, id);
        if (e !== null) ctx.applyStatus(e, HOLD);
      }
    }
    const pl = ctx.player;
    ctx.say({ ko: '영차.' });
    ctx.fx('sfx', pl.x, pl.y, { str: 'buk_tak' });
  },
  update(ctx) {
    const m = ctx.mem as PullMem;
    const p = m.pull;
    if (p === undefined) return;
    if (ctx.time >= p.end) {
      m.pull = undefined;
      fall(ctx, p);
      return;
    }
    if (ctx.time < p.next) return;
    p.next = ctx.time + TUG_EVERY;
    const pl = ctx.player;
    const gx = p.mid ? p.mx : pl.x;
    const gy = p.mid ? p.my : pl.y;
    const stop = p.mid ? STOP_MID : STOP;
    const strong = ctx.level >= 4;
    for (const rope of p.ropes) {
      for (const id of rope.ids) {
        const e = alive(ctx, id);
        if (e === null) continue;
        const dx = gx - e.x;
        const dy = gy - e.y;
        const d = Math.hypot(dx, dy);
        if (d <= stop) continue;
        ctx.knock(e, dx / d, dy / d, strong && id === rope.a ? TUG_HEAD : TUG);
      }
      // 줄: 밤손님(맞당기면 한가운데)에서 줄을 건 닭까지
      const h = alive(ctx, rope.a);
      if (h !== null) ctx.fx('beam', gx, gy, { a: Math.atan2(h.y - gy, h.x - gx), s: Math.hypot(h.x - gx, h.y - gy), c: P.moon, n: 4 });
    }
  },
});
