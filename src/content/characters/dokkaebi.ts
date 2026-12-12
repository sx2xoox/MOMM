import { angleDiff, angleTo } from '@/core/math';
import { P } from '@/render/palette';
import { defineCharacter } from '@/sim/registry';
import type { Enemy, PlayerCtx } from '@/sim/types';
import { alive, ar, lv, massOf } from '../weapons/_lib';

/** 배짱: 이 둘레의 닭 하나에 받는 피해 −6%, 다섯까지 */
const NERVE_R = 150;
const NERVE_STEP = 0.06;
const NERVE_MAX = 5;
/** 어깨로 밀기: 회피하는 동안 이 둘레에 닿은 닭이 날아간다 */
const RAM_R = 46;
/** 메치기: 잡을 수 있는 거리 · 던지는 거리 · 떨어진 둘레 */
const GRAB_R = 140;
const THROW = 150;
const SLAM_R = 110;
/** 던진 닭이 떨어지는 때(초). 떨어진 둘레도 이때 친다 */
const LAND = 0.35;
/** 대장을 메치면 굳는 무리는 이만큼까지 */
const FLOCK_CAP = 40;

interface PassiveMem {
  /** 이번 회피에 이미 민 닭 */
  ram?: Record<number, 1>;
  /** 메친 닭과 그 닭이 떨어지는 때 */
  toss?: number;
  tossAt?: number;
}

/** 메치기가 잡는 닭: 둘레 140 안에서 겨눈 쪽과 각이 가장 덜 벌어진 닭. 고유 재주와 버릇이 같은 틱에 같은 닭을 고른다 */
function grab(ctx: PlayerCtx): Enemy | null {
  const pl = ctx.player;
  let best: Enemy | null = null;
  let bd = Infinity;
  for (const e of ctx.enemiesIn(pl.x, pl.y, GRAB_R)) {
    const da = Math.abs(angleDiff(pl.aim, angleTo(pl.x, pl.y, e.x, e.y)));
    if (da < bd) {
      bd = da;
      best = e;
    }
  }
  return best;
}

/** 도깨비. 둘러싸일수록 단단해지는 씨름꾼이다. 회피는 어깨로 밀고 가고, 고유 재주는 닭을 집어 던진다. */
export default defineCharacter({
  id: 'dokkaebi',
  name: { ko: '도깨비' },
  epithet: { ko: '씨름꾼' },
  blurb: [{ ko: '맞아도 웃는다. 때리면 더 웃는다.' }, { ko: '씨름에서 진 적이 없다고 한다.' }],
  rig: 'dokkaebi',
  base: { maxHp: 150, moveSpeed: 172, armor: 1 },
  weapon: 'buk',
  altWeapons: ['tteokme', 'malttuk', 'deungjan'],
  titles: [{ ko: '모래판 터줏대감' }, { ko: '천하장사' }, { ko: '정말 진 적 없는 것' }],
  startSkill: 'ttakjichigi',
  unlock: 'ach.satba',
  passive: {
    name: { ko: '배짱' },
    desc: { ko: '닭에 둘러싸일수록 덜 아프게 맞는다.' },
    detail: [{ ko: '둘레 150 안의 닭 하나에 받는 피해 -6%' }, { ko: '다섯 마리, -30%까지' }, { ko: '회피는 어깨로 민다. 닿은 닭은 날아간다' }],
    hooks: {
      modifyHurt(ctx, damage) {
        const pl = ctx.player;
        const n = Math.min(NERVE_MAX, ctx.enemiesIn(pl.x, pl.y, NERVE_R).length);
        return damage * (1 - NERVE_STEP * n);
      },
      onDash(ctx) {
        (ctx.mem as PassiveMem).ram = {};
      },
      onActive(ctx) {
        // 던진 닭은 떨어질 때 40 을 맞는다. 잡을 때 치면 웬만한 닭은 그 자리에서 쓰러져 날아갈 것이 없다.
        // 고유 재주에는 틱이 없어 버릇이 센다
        const t = grab(ctx);
        if (t === null || t.boss !== null) return;
        const mem = ctx.mem as PassiveMem;
        mem.toss = t.id;
        mem.tossAt = ctx.time + LAND;
      },
      onTick(ctx) {
        const pl = ctx.player;
        const mem = ctx.mem as PassiveMem;
        if (mem.toss !== undefined && ctx.time >= (mem.tossAt ?? 0)) {
          const t = alive(ctx, mem.toss);
          mem.toss = undefined;
          if (t !== null) ctx.hit(t, { damage: lv(ctx, 40), element: 'phys' });
        }
        if (pl.dashT <= 0) return;
        const seen = (mem.ram ??= {});
        const a = Math.atan2(pl.vy, pl.vx);
        const fx = Math.cos(a);
        const fy = Math.sin(a);
        // 돌면서 hit 이 또 부를 수 있으니 먼저 베껴 둔다
        const near = ctx.enemiesIn(pl.x, pl.y, RAM_R).slice();
        for (const e of near) {
          if (seen[e.id] === 1 || e.dead) continue;
          seen[e.id] = 1;
          // 회피 방향과 "밤손님 → 닭"을 반씩 섞어 민다: 길 앞의 닭은 앞으로, 옆의 닭은 옆으로 튕긴다
          const ux = e.x - pl.x;
          const uy = e.y - pl.y;
          const ud = Math.hypot(ux, uy) || 1;
          const mx = fx + ux / ud;
          const my = fy + uy / ud;
          const ml = Math.hypot(mx, my) || 1;
          ctx.hit(e, { damage: lv(ctx, 10), element: 'phys', knockback: 520, dirX: mx / ml, dirY: my / ml });
          ctx.fx('dust', e.x, e.y, { s: 0.8 });
        }
      },
    },
  },
  active: {
    name: { ko: '메치기' },
    desc: { ko: '가까운 닭을 잡아 겨눈 쪽으로 메친다.' },
    detail: [{ ko: '던진 닭에 피해 40 · 떨어진 둘레에 30' }, { ko: '대장닭을 메치면 그 무리가 1초 굳는다' }, { ko: '재사용 11초' }],
    cooldown: 11,
    icon: { motif: 'ssireum', variant: 1, tint: P.celadon },
    cast(ctx) {
      const pl = ctx.player;
      const aim = pl.aim;
      const t = grab(ctx);
      if (t === null) {
        // 헛손질
        ctx.fx('dust', pl.x + Math.cos(aim) * 40, pl.y + Math.sin(aim) * 40, { s: 1 });
        ctx.fx('sfx', pl.x, pl.y, { str: 'swish' });
        return;
      }
      if (t.boss !== null) {
        // 우두머리는 들지 못한다. 샅바를 잡아채 흔들 뿐이다
        ctx.hit(t, { damage: lv(ctx, 60), element: 'phys', status: [{ id: 'stun', power: 1, duration: 0.35 }] });
        ctx.fx('shake', t.x, t.y, { s: 0.3 });
        ctx.fx('sfx', t.x, t.y, { str: 'hit_hard' });
        return;
      }
      const leader = t.leader;
      const flockId = t.flockId;
      const dx = Math.cos(aim);
      const dy = Math.sin(aim);
      const lx = t.x + dx * THROW;
      const ly = t.y + dy * THROW;
      // 던진 닭의 피해 40 은 떨어질 때 버릇이 준다(onActive)
      ctx.knock(t, dx, dy, 1200 * Math.min(4, massOf(t)));
      ctx.zone({
        x: lx,
        y: ly,
        shape: { kind: 'circle', r: SLAM_R },
        visual: 'slam',
        color: P.celadon,
        delay: LAND,
        duration: 0,
        damage: lv(ctx, 30),
        element: 'phys',
        knockback: 200,
        status: [{ id: 'stun', power: 1, duration: 0.8 }],
      });
      ctx.fx('slash', pl.x, pl.y, { a: aim, s: ar(ctx, 60), c: P.celadon });
      ctx.fx('sfx', pl.x, pl.y, { str: 'swish' });
      if (!leader || flockId < 0) return;
      // 대장이 날아가는 꼴을 본 무리는 굳는다
      let n = 0;
      for (const e of ctx.world.enemies) {
        if (e.dead || e.flockId !== flockId) continue;
        ctx.applyStatus(e, { id: 'stun', power: 1, duration: 1 });
        if (++n >= FLOCK_CAP) break;
      }
      ctx.fx('ring', t.x, t.y, { s: ar(ctx, 90), c: P.celadon });
    },
  },
  dash: { dist: 170, time: 0.3, iframes: 0.34, cooldown: 3.0, charges: 1 },
});
