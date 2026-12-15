import { P } from '@/render/palette';
import { defineWeapon } from '@/sim/registry';
import type { StatusApply } from '@/sim/types';
import { ar, heldFor, mark, marks } from './_lib';

const REACH = 160;
/** 2단계: 1.5초를 쉬지 않고 뿜으면 불줄기가 80 더 나간다 */
const STRETCH = 80;
const STRETCH_TIME = 1.5;
const BURN: StatusApply[] = [{ id: 'burn', power: 3, duration: 2 }];
/** 5단계: 2.5초 뿜으면 열이 가득 찬다. 0.3 아래에서 떼면 터지지 않는다 */
const HEAT_TIME = 2.5;
const HEAT_MIN = 0.3;
const BLAST_R = 220;
const BLAST_ARC = 1.2;
const BLAST: StatusApply[] = [{ id: 'burn', power: 6, duration: 3 }];
/** 각성: 한꺼번에 서 있는 불기둥은 여덟까지 */
const PILLARS = 8;

interface Mem {
  heat?: number;
  was?: boolean;
}

/**
 * 부싯돌. 짧고 넓은 불꽃(p.spark)을 1초에 열 번 뿜는다. 불꽃은 닭을 모두 지나가며 화상을 붙인다.
 * 2단계 오래 뿜을수록 멀리 · 3단계 불줄기 끝에 불씨 · 4단계 불타는 닭에 덤 · 5단계 뗄 때 쌓인 열이 터진다.
 * 각성(들불): 불탄 채 쓰러진 닭이 불기둥으로 솟는다(여덟까지). 불기둥에 쓰러진 닭이 또 불기둥이 된다.
 * 혼자 있는 닭에게(화상 포함) 1초에 23 → 23 → 26 → 36 → 56(2.5초 뿜고 뗄 때).
 */
export default defineWeapon({
  id: 'busitdol',
  name: { ko: '부싯돌' },
  desc: { ko: '짧고 넓은 불꽃을 계속 뿜는다.' },
  detail: [{ ko: '불꽃마다 피해 2 · 1초에 10번' }, { ko: '닭을 모두 지나간다 · 화상 2초' }, { ko: '사거리 160' }],
  element: 'fire',
  icon: { motif: 'busitdol' },
  held: 'busitdol',
  rate: 10,
  levels: [
    { desc: { ko: '뿜을수록 불꽃이 멀리 간다.' } },
    { desc: { ko: '불꽃 끝에 불씨가 남아 탄다.' } },
    { desc: { ko: '불타는 닭은 불꽃에 더 아프게 맞는다.' } },
    { desc: { ko: '손을 떼면 남은 열이 한꺼번에 터진다.' } },
  ],
  awaken: {
    requires: 'deulbul',
    name: { ko: '들불 부싯돌' },
    desc: { ko: '불꽃에 쓰러진 닭이 불기둥으로 솟는다.' },
  },
  unlock: 'ach.bujeok',
  fire(ctx, ev) {
    const lv = ctx.level;
    const range = lv >= 2 ? REACH + STRETCH * Math.min(1, heldFor(ctx) / STRETCH_TIME) : REACH;
    ctx.volley({
      proj: 'p.spark',
      angle: ev.angle,
      speed: 380,
      damage: lv >= 5 ? 2.4 : 2,
      element: 'fire',
      range,
      knockback: 8,
      jitter: 0.3,
      args: [lv, ctx.awakened ? 1 : 0],
    });
    if (lv >= 3 && ctx.every('ember', 0.5)) {
      // 불꽃이 가는 거리(사거리 스탯 포함)의 끝 무렵
      const d = range * ctx.stat('range') * 0.9;
      ctx.zone({
        x: ev.x + Math.cos(ev.angle) * d,
        y: ev.y + Math.sin(ev.angle) * d,
        shape: { kind: 'circle', r: 40 },
        visual: 'fire',
        color: P.wisp,
        duration: 2,
        tick: 0.5,
        damage: 1.5,
        element: 'fire',
        status: BURN,
      });
    }
  },
  update(ctx) {
    // 쉬지 않고 뿜은 시간은 틱마다 세야 쌓인다(2단계)
    heldFor(ctx);
    if (ctx.level < 5) return;
    const m = ctx.mem as Mem;
    const pl = ctx.player;
    const firing = pl.input.fire;
    if (firing) {
      m.heat = Math.min(1, (m.heat ?? 0) + ctx.dt / HEAT_TIME);
      ctx.gauge('heat', { value: m.heat, max: 1, style: 'bar' });
    } else if (m.was === true) {
      const heat = m.heat ?? 0;
      m.heat = 0;
      ctx.gauge('heat', null);
      if (heat >= HEAT_MIN) {
        const r = ar(ctx, BLAST_R);
        ctx.hitCone(pl.x, pl.y, pl.aim, BLAST_ARC, r, { damage: 40 * heat, element: 'fire', knockback: 240, status: BLAST });
        ctx.fx('explode', pl.x + Math.cos(pl.aim) * r * 0.5, pl.y + Math.sin(pl.aim) * r * 0.5, { s: 120, c: P.wisp });
        ctx.fx('shake', pl.x, pl.y, { s: 0.25 + 0.2 * heat });
      }
    }
    m.was = firing;
  },
  hooks: {
    onKill(ctx, ev) {
      if (!ctx.awakened || !ev.statuses.includes('burn')) return;
      if (marks(ctx, 'pil').length >= PILLARS) return;
      const z = ctx.zone({
        x: ev.x,
        y: ev.y,
        shape: { kind: 'circle', r: 50 },
        visual: 'fire',
        color: P.wisp,
        duration: 1.5,
        tick: 0.3,
        damage: 5,
        element: 'fire',
        status: BURN,
      });
      mark(ctx, 'pil', z);
      ctx.fx('ember', ev.x, ev.y, { n: 10, s: 1.4 });
    },
  },
});
