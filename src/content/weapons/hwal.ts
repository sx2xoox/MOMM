import { P } from '@/render/palette';
import { defineWeapon } from '@/sim/registry';

/** 모으기가 이만큼이면 다 모은 것으로 친다(틱마다 더해 차오르니 1 에 조금 못 미칠 수 있다) */
const FULL = 0.98;
/** 4단계: 다 모인 뒤 이 안에 놓으면 제때 놓은 것이다 */
const WINDOW = 0.2;
/** 다 모았을 때의 피해 (1~5단계). 덜 모으면 1단계의 꼴(8 + 22 × 모은 정도)을 그 비율대로 줄인다 */
const FULL_DAMAGE = [30, 34, 40, 40, 50] as const;

interface BowMem {
  full?: boolean;
  fullAt?: number;
}

/**
 * 활. 모았다 놓는다. 한 바퀴는 모으기 0.8초 + 쉬기 0.4초다. 톡톡 끊어 쏘면 조금 밑지고 꿰뚫지도 못한다.
 * 2단계 넷을 꿰뚫고 · 3단계 꿰뚫을수록 세지고(p.arrow) · 4단계 제때 놓으면 ×1.3 · 5단계 끝까지 꿰뚫는다.
 * 각성(솔개): 다 모은 화살은 멀리 날수록 굵고 아파진다(p.arrow).
 * 혼자 있는 닭에게 1초에 25.0 → 28.3 → 33.3 → 43.3 → 54.2 (제때 놓았을 때).
 */
export default defineWeapon({
  id: 'hwal',
  name: { ko: '활' },
  desc: { ko: '모아서 쏜다. 꿰뚫는다.' },
  detail: [{ ko: '다 모으면 피해 30 · 닭 둘을 꿰뚫는다' }, { ko: '모으는 데 0.8초' }, { ko: '덜 모으면 약하고 가깝다' }],
  element: 'phys',
  icon: { motif: 'hwal' },
  held: 'hwal',
  mode: 'charge',
  chargeTime: 0.8,
  // 모아 쏘는 연장의 rate 는 쏜 뒤 쉬는 시간이다: 1 / 2.5 = 0.4초
  rate: 2.5,
  levels: [
    { desc: { ko: '다 모은 화살이 닭 넷을 꿰뚫는다.' } },
    { desc: { ko: '꿰뚫을 때마다 화살이 더 아파진다.' } },
    { desc: { ko: '다 모인 순간에 놓으면 훨씬 아프다.' } },
    { desc: { ko: '다 모은 화살은 끝까지 다 꿰뚫는다.' } },
  ],
  awaken: {
    requires: 'solgae',
    name: { ko: '솔개 활' },
    desc: { ko: '화살이 멀리 날수록 굵고 아파진다.' },
  },
  update(ctx) {
    // 다 모인 틱에 한 번: 번쩍이고 작게 운다(제때 놓으려면 이것을 보고 듣는다)
    const m = ctx.mem as BowMem;
    if (ctx.player.weapon.charge < FULL) {
      m.full = false;
      return;
    }
    if (m.full === true) return;
    m.full = true;
    m.fullAt = ctx.time;
    const pl = ctx.player;
    ctx.fx('spark', pl.x, pl.y - 6, { n: 6, c: P.white });
    ctx.fx('sfx', pl.x, pl.y, { str: 'buk_tak' });
  },
  fire(ctx, ev) {
    const lv = ctx.level;
    const c = ctx.player.weapon.charge;
    const full = c >= FULL;
    const m = ctx.mem as BowMem;
    let damage = (FULL_DAMAGE[lv - 1] ?? 30) * ((8 + 22 * c) / 30);
    let knockback = 60 + 140 * c;
    if (lv >= 4 && full && m.fullAt !== undefined && ctx.time - m.fullAt <= WINDOW) {
      damage *= 1.3;
      knockback *= 1.5;
      ctx.fx('flash', ev.x, ev.y, { s: 0.2, c: P.white });
      ctx.fx('sfx', ev.x, ev.y, { str: 'hit_hard' });
    }
    ctx.volley({
      proj: 'p.arrow',
      angle: ev.angle,
      speed: 520 + 480 * c,
      damage,
      range: full && lv >= 5 ? 920 : 380 + 340 * c,
      pierce: full ? (lv >= 5 ? 99 : lv >= 2 ? 4 : 2) : 0,
      knockback,
      args: [lv >= 3 ? 1 : 0, ctx.awakened && full ? 1 : 0, 0, 0],
    });
  },
});
