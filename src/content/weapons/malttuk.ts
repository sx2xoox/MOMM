import { defineWeapon } from '@/sim/registry';
import type { Enemy, PlayerCtx } from '@/sim/types';
import { skewers } from '../projectiles/p-stake';
import { alive, gate, massOf } from './_lib';

/** 꿰인 닭을 말뚝 끝에 붙여 두는 간격(초) */
const DRAG_EVERY = 0.05;
/** 밀어내기가 exp(-8·dt) 로 줄어서, 0.05초마다 v × 무게 × 0.33 을 주면 속도 v 를 얼추 따라간다 */
const DRAG_GAIN = 0.33;
/** 뒤처진 만큼 더 세게 끈다 */
const CATCH_UP = 6;
/** 4단계: 끌려가는 닭의 몸에서 이만큼 안의 닭을 옆으로 밀친다 */
const PLOW_PAD = 14;
const PLOW_DAMAGE = 10;
const PLOW_KNOCK = 300;

/**
 * 말뚝. 굵은 말뚝(p.stake)이 닭을 꿰어 밀고 가다 벽에 박는다. 벽을 등진 닭을 쏘는 연장이고,
 * 싸움터 가운데서는 닭을 떼어 내 멀리 보내는 데 쓴다. 큰 닭(정예 · 무게 2 넘는 닭 · 우두머리)은 못 끌고 거기 박힌다.
 * 끌고 가는 길이 엔진에 없어서, update 가 0.05초마다 꿰인 닭을 말뚝 쪽으로 밀어(ctx.knock) 말뚝 끝에 붙여 둔다.
 * 2단계 셋을 꿰고 꿰인 닭끼리 부딪친다 · 3단계 큰 닭의 발을 묶는다 · 4단계 끌려가는 닭이 길 위의 닭을 밀친다 · 5단계 넷을 꿰고 벽에서 터진다.
 * 각성(연줄): 꿰는 수에 끝이 없고 큰 닭도 끈다. 우두머리는 못 끌지만 말뚝이 멈추지 않고 지나간다.
 * 혼자 있는 닭에게: 벽에 박을 때 35.2 → 35.2 → 38.4 → 38.4 → 51.2, 맨땅에서 16 → 22.4, 큰 닭 · 우두머리에게 24 → 46.4.
 */
export default defineWeapon({
  id: 'malttuk',
  name: { ko: '말뚝' },
  desc: { ko: '굵은 말뚝이 닭을 꿰어 밀고 간다.' },
  detail: [{ ko: '피해 20 · 닭 둘까지 꿰어 간다' }, { ko: '벽에 박으면 피해 24와 기절 1초' }, { ko: '1.25초에 한 번 · 큰 닭은 못 끈다' }],
  element: 'phys',
  icon: { motif: 'malttuk' },
  held: 'malttuk',
  rate: 0.8,
  levels: [
    { desc: { ko: '닭 셋을 꿴다. 꿰인 닭끼리 부딪친다.' } },
    { desc: { ko: '큰 닭에 박힌 말뚝은 남아 발을 묶는다.' } },
    { desc: { ko: '끌려가는 닭이 길 위의 닭을 밀친다.' } },
    { desc: { ko: '벽에 박힌 닭들이 한꺼번에 터진다.' } },
  ],
  awaken: {
    requires: 'yeonjul',
    name: { ko: '닭꼬치' },
    desc: { ko: '꿰는 수에 끝이 없다. 큰 닭도 끌고 간다.' },
  },
  unlock: 'ach.win.dokkaebi',
  fire(ctx, ev) {
    const lv = ctx.level;
    // 꿰뚫기 스탯이 꿰는 수에 그대로 더해진다(연줄 한 장에 +1)
    const cap = ctx.awakened ? 99 : (lv >= 5 ? 4 : lv >= 2 ? 3 : 2) + Math.round(ctx.stat('pierce'));
    ctx.volley({
      proj: 'p.stake',
      angle: ev.angle,
      speed: 520,
      damage: lv >= 5 ? 28 : lv >= 3 ? 24 : 20,
      range: 520,
      pierce: 0,
      knockback: 0,
      args: [cap, lv, ctx.awakened ? 1 : 0, 0],
    });
  },
  update(ctx) {
    const sk = skewers(ctx);
    if (Object.keys(sk).length === 0 || !ctx.every('drag', DRAG_EVERY)) return;
    const plow = ctx.level >= 4;
    const held = new Set<number>();
    for (const key in sk) for (const id of sk[key]!.ids) held.add(id);
    for (const key in sk) {
      const s = sk[key]!;
      const p = s.proj;
      // 풀에서 다시 쓰인 탄이면 이 꼬치는 끝난 것이다(onExpire 가 이미 지웠어야 하지만 길목이 바뀌는 때를 막는다)
      if (p.dead || p.id !== s.pid) {
        delete sk[key];
        continue;
      }
      const c = Math.cos(p.angle);
      const sn = Math.sin(p.angle);
      for (const id of s.ids) {
        const e = alive(ctx, id);
        if (e === null) continue;
        // 말뚝 끝보다 뒤처진 거리(진행 방향으로 잰다)
        const lag = (p.x - e.x) * c + (p.y - e.y) * sn;
        const v = p.speed + CATCH_UP * Math.max(0, lag);
        ctx.knock(e, c, sn, v * massOf(e) * DRAG_GAIN);
        if (plow) shove(ctx, e, c, sn, held);
      }
    }
  },
});

/** 4단계: 끌려가는 닭이 길 위의 꿰이지 않은 닭을 말뚝이 가는 방향의 옆으로 밀친다(같은 닭은 0.5초에 한 번) */
function shove(ctx: PlayerCtx, e: Enemy, c: number, sn: number, held: Set<number>): void {
  for (const o of ctx.enemiesIn(e.x, e.y, e.radius + PLOW_PAD).slice()) {
    if (o.dead || held.has(o.id) || !gate(ctx, 'plow', o.id, 0.5)) continue;
    // 진행 방향의 왼쪽(-sn, c)과 오른쪽 가운데 o 가 있는 쪽으로
    const side = (o.x - e.x) * -sn + (o.y - e.y) * c >= 0 ? 1 : -1;
    ctx.hit(o, { damage: PLOW_DAMAGE, element: 'phys', knockback: PLOW_KNOCK, dirX: -sn * side, dirY: c * side, noProc: true });
  }
}
