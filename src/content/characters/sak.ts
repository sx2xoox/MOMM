import { P } from '@/render/palette';
import { defineCharacter } from '@/sim/registry';
import type { Enemy, PlayerCtx, SourceRef } from '@/sim/types';
import { ar, dashBack, lv } from '../cards/_lib';

/** 피 맛: 몸 가장자리까지 이만큼 안이면 "가까이"다 */
const NEAR = 120;
const NEAR_MUL = 1.25;
/** 가까운 피해의 이만큼을 체력으로 돌려받는다. 1초에 FEED_CAP 까지 */
const FEED = 0.04;
const FEED_CAP = 3;

/** 덮치기: 회피 끝에 앞을 할퀸다 */
const POUNCE_ARC = 2.2;
const POUNCE_R = 70;
const POUNCE_DAMAGE = 14;
/** 덮치기로 잡으면 회피가 곧 찬다. 다만 이만큼에 한 번(무적이 이어 붙지 않게) */
const POUNCE_REDASH = 2.5;

/** 피바람: 0.16초마다 여섯 번, 둘레 110 */
const GUST_CUTS = 6;
const GUST_GAP = 0.16;
const GUST_R = 110;
const GUST_DAMAGE = 9;
/** 할퀸 뒤 이만큼 안에 쓰러진 닭이 피바람의 몫이다. 하나에 2, 한 번에 12 까지 */
const GUST_FEED = 2;
const GUST_FEED_CAP = 12;
const GUST_FEED_WINDOW = 0.3;

interface Mem {
  /** 1초 창이 끝나는 때와 그 창에서 돌려받은 체력 */
  feedUntil?: number;
  fedNow?: number;
  /** 마지막 덮치기 때 */
  pounce?: number;
  /** 피바람: 남은 할퀴기, 다음 할퀴기 때, 마지막 할퀴기 때, 이번 피바람에 돌려받은 체력 */
  cuts?: number;
  next?: number;
  cutAt?: number;
  fed?: number;
}

/** 연장과 밤손님 자신의 타격만 피 맛을 본다 */
function own(src: SourceRef | undefined): boolean {
  return src !== undefined && (src.kind === 'weapon' || src.kind === 'char');
}

function near(ctx: PlayerCtx, e: Enemy): boolean {
  const pl = ctx.player;
  return Math.hypot(e.x - pl.x, e.y - pl.y) - e.radius <= NEAR;
}

/**
 * 삵. 가까이 온 닭은 운이 없고, 멀리 있는 닭에게는 제가 간다.
 * 피 맛: 거리 120 안의 닭에게 피해 +25%, 그 피해의 4%만큼 회복(1초에 3까지).
 * 회피가 가장 빠르다. 끝난 자리에서 앞을 할퀴고, 그걸로 닭을 잡으면 회피가 곧 다시 찬다(2.5초에 한 번).
 * 피바람: 둘레를 여섯 번 할퀸다. 고유 재주에는 틱이 없어 패시브의 onActive · onTick 이 이어 간다.
 *  할퀴는 타격은 훅 안이라 패를 다시 부르지 않는다. 가까운 타격이라 피 맛의 +25%는 붙는다.
 */
export default defineCharacter({
  id: 'sak',
  name: { ko: '삵' },
  epithet: { ko: '발톱' },
  blurb: [{ ko: '가까이 온 닭은 운이 없다.' }, { ko: '멀리 있는 닭에게는 제가 간다.' }],
  rig: 'sak',
  base: { maxHp: 95, moveSpeed: 205 },
  weapon: 'ttakchong',
  altWeapons: ['busitdol', 'nat', 'buk'],
  titles: [{ ko: '발톱 세운 것' }, { ko: '담 넘는 발톱' }, { ko: '피 맛 아는 것' }],
  startSkill: 'ganggangsullae',
  unlock: 'ach.bamchamgeori',
  passive: {
    name: { ko: '피 맛' },
    desc: { ko: '가까이서 맞히면 더 아프고, 피를 빤다.' },
    detail: [
      { ko: '거리 120 안의 닭에게 피해 +25%' },
      { ko: '그 피해의 4%만큼 회복. 1초에 3까지' },
      { ko: '회피 끝에 할퀸다. 잡으면 2.5초에 한 번 또 뛴다' },
    ],
    hooks: {
      modifyHit(ctx, spec, target) {
        if (own(spec.source) && near(ctx, target)) spec.damage *= NEAR_MUL;
      },
      onHit(ctx, ev) {
        if (!own(ev.source) || !near(ctx, ev.target)) return;
        const m = ctx.mem as Mem;
        if (ctx.time >= (m.feedUntil ?? 0)) {
          m.feedUntil = ctx.time + 1;
          m.fedNow = 0;
        }
        const h = Math.min(ev.damage * FEED, FEED_CAP - (m.fedNow ?? 0));
        if (!(h > 0)) return;
        m.fedNow = (m.fedNow ?? 0) + h;
        ctx.heal(h);
      },
      onDashEnd(ctx) {
        const pl = ctx.player;
        const a = Math.atan2(pl.vy, pl.vx);
        // 할퀴기 전에 적는다: 이 할퀴기로 쓰러진 닭의 onKill 이 할퀴는 도중에 온다
        (ctx.mem as Mem).pounce = ctx.time;
        ctx.hitCone(pl.x, pl.y, a, POUNCE_ARC, ar(ctx, POUNCE_R), { damage: lv(ctx, POUNCE_DAMAGE), element: 'phys', knockback: 160 });
        ctx.fx('slash', pl.x, pl.y, { a, s: POUNCE_R, c: P.celadon });
      },
      onKill(ctx, ev) {
        const m = ctx.mem as Mem;
        const now = ctx.time;
        // 덮치기의 몫은 제 발톱으로 잡은 것만. 피바람 동안에는 무엇으로 잡든 쓰러질 때마다 낫는다(arsenal §4)
        if (ev.source.kind === 'char' && now - (m.pounce ?? -9) < 0.1 && dashBack(ctx, POUNCE_REDASH)) {
          const pl = ctx.player;
          ctx.fx('spark', pl.x, pl.y, { c: P.celadon });
        }
        if (now - (m.cutAt ?? -9) < GUST_FEED_WINDOW && (m.fed ?? 0) < GUST_FEED_CAP) {
          m.fed = (m.fed ?? 0) + GUST_FEED;
          ctx.heal(GUST_FEED);
        }
      },
      onActive(ctx) {
        const m = ctx.mem as Mem;
        m.cuts = GUST_CUTS;
        m.next = ctx.time;
        m.fed = 0;
      },
      onTick(ctx) {
        const m = ctx.mem as Mem;
        const pl = ctx.player;
        while ((m.cuts ?? 0) > 0 && ctx.time >= (m.next ?? 0)) {
          // 할퀴기 전에 적는다: 이 할퀴기로 쓰러진 닭의 onKill 이 할퀴는 도중에 온다
          m.cutAt = ctx.time;
          m.cuts = (m.cuts ?? 0) - 1;
          m.next = (m.next ?? ctx.time) + GUST_GAP;
          ctx.hitCircle(pl.x, pl.y, ar(ctx, GUST_R), { damage: lv(ctx, GUST_DAMAGE), element: 'phys', knockback: 60 });
          ctx.fx('slash', pl.x, pl.y, { a: ctx.rng.next() * Math.PI * 2, s: GUST_R, c: P.celadon });
        }
      },
    },
  },
  active: {
    name: { ko: '피바람' },
    desc: { ko: '둘레를 여섯 번 할퀸다. 잡은 만큼 낫는다.' },
    detail: [{ ko: '1초 동안 둘레 110에 피해 9씩 6번' }, { ko: '닭이 쓰러질 때마다 체력 +2. 12까지' }, { ko: '재사용 16초' }],
    cooldown: 16,
    icon: { motif: 'gust', variant: 2, tint: P.celadon },
    cast(ctx) {
      const pl = ctx.player;
      ctx.fx('ring', pl.x, pl.y, { s: ar(ctx, GUST_R), c: P.celadon });
      ctx.fx('sfx', pl.x, pl.y, { str: 'swish' });
    },
  },
  dash: { dist: 150, time: 0.14, iframes: 0.22, cooldown: 1.9, charges: 1 },
});
