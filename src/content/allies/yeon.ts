import { P } from '@/render/palette';
import { defineAlly } from '@/sim/registry';
import type { Ally, Enemy, PlayerCtx, StatusApply } from '@/sim/types';
import { alive, ar, crowing } from '../skills/_lib';

/** 연날리기가 ctx.mem 에 적는 것(재주의 훅과 연의 두뇌가 같이 쓴다) */
export interface KiteMem {
  /** 비기: 줄이 벤 닭 수. 12 가 차면 줄을 끊는다 */
  cut?: number;
  /** 5단계: 다음 내리꽂기를 할 수 있는 때 */
  dive?: number;
}

/** 줄 길이: 긴 줄 200 · 짧은 줄 130 · 우는 닭을 쫓는 동안 420 */
const LONG = 200;
const SHORT = 130;
const CHASE = 420;
/** 줄이 늘어나면 손 쪽으로 당겨 오는 빠르기(초당). 회피하는 밤손님도 따라온다 */
const PULL = 900;
/** 우는 닭에게 가는 빠르기 · 쪼는 거리 */
const FLY = 420;
const PECK_REACH = 30;
const EVERY = 0.3;
/** 줄의 폭과 피해. 이보다 짧은 줄은 손에 감겨 있는 것이라 베지 않는다 */
const STRING_W = 10;
const STRING_MIN = 16;
/** 비기: 열두 번 베면 끊는다 */
export const CUT_AT = 12;
/** 5단계: 내리꽂는 시간(재주의 onDash 가 data.dv 에 넣는다) */
export const DIVE_TIME = 0.12;

const SLOW: StatusApply[] = [{ id: 'slow', power: 0.3, duration: 1 }];
const CURSE: StatusApply[] = [{ id: 'curse', power: 0.2, duration: 5 }];

/** 연의 꼴: 처음 뜰 때의 꼴을 걷고, 내리꽂은 뒤 0.2초는 곤두박질 꼴을 둔다 */
function pose(a: Ally): void {
  if (a.anim === 'attack' && a.animT < 0.2) return;
  if (a.anim !== 'idle') {
    a.anim = 'idle';
    a.animT = 0;
  }
}

/** (gx, gy) 쪽으로 초당 speed 까지 간다 */
function toward(a: Ally, gx: number, gy: number, speed: number, dt: number): void {
  const dx = gx - a.x;
  const dy = gy - a.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.5) return;
  const step = Math.min(d, speed * dt);
  a.x += (dx / d) * step;
  a.y += (dy / d) * step;
}

/** 3단계: 밤손님 둘레 420 안의 가장 가까운 우는 닭. 쫓던 닭이 아직 울고 있으면 그대로 둔다 */
function crier(a: Ally, ctx: PlayerCtx): Enemy | null {
  const pl = ctx.player;
  const cur = (a.data.c ?? -1) >= 0 ? alive(ctx, a.data.c!) : null;
  if (cur !== null && crowing(cur) && Math.hypot(cur.x - pl.x, cur.y - pl.y) <= CHASE) return cur;
  return ctx.nearestEnemy(pl.x, pl.y, CHASE, crowing);
}

/** 비기: 줄을 끊고 긴 줄의 연을 겨눈 쪽으로 날려 보낸다. 연은 손에서 다시 뜬다 */
function release(ctx: PlayerCtx, kite: Ally): void {
  const pl = ctx.player;
  ctx.shoot({
    proj: 'p.yeon',
    x: kite.x,
    y: kite.y,
    angle: pl.aim,
    speed: 360,
    range: 520,
    damage: 20,
    element: 'wind',
    pierce: 99,
    status: CURSE,
  });
  ctx.say({ ko: '액막이.' });
  ctx.fx('slash', (kite.x + pl.x) / 2, (kite.y + pl.y) / 2, { a: Math.atan2(kite.y - pl.y, kite.x - pl.x) + Math.PI / 2, s: 26, c: P.jade });
  ctx.fx('sfx', kite.x, kite.y, { str: 'swish' });
  kite.x = pl.x;
  kite.y = pl.y;
  kite.data.c = -1;
  kite.data.dv = 0;
  kite.anim = 'spawn';
  kite.animT = 0;
  ctx.fx('leaf', pl.x, pl.y, { n: 4, c: P.jade });
}

/** 줄이 밤손님에서 연까지를 벤다. 벤 닭 수를 돌려준다 */
function cut(a: Ally, ctx: PlayerCtx): number {
  const pl = ctx.player;
  const dx = a.x - pl.x;
  const dy = a.y - pl.y;
  const len = Math.hypot(dx, dy);
  if (len < STRING_MIN) return 0;
  return ctx.hitLine(pl.x, pl.y, Math.atan2(dy, dx), len, STRING_W, {
    damage: 3,
    element: 'wind',
    status: ctx.level >= 2 ? SLOW : undefined,
  });
}

/** 5단계: 정해 둔 자리로 곤두박질쳐 내리꽂힌다. 닿으면 둘레를 친다 */
function dive(a: Ally, ctx: PlayerCtx): void {
  const d = a.data;
  const left = d.dv ?? 0;
  const gx = d.tx ?? a.x;
  const gy = d.ty ?? a.y;
  const dist = Math.hypot(gx - a.x, gy - a.y);
  toward(a, gx, gy, dist / Math.max(ctx.dt, left), ctx.dt);
  d.dv = left - ctx.dt;
  if (d.dv > 1e-6) return;
  d.dv = 0;
  const r = ar(ctx, 50);
  ctx.hitCircle(a.x, a.y, r, { damage: 18, element: 'wind', knockback: 160 });
  ctx.fx('ring', a.x, a.y, { s: r, c: P.jade });
  ctx.fx('dust', a.x, a.y, { s: 0.8 });
  ctx.fx('sfx', a.x, a.y, { str: 'swish' });
  a.anim = 'attack';
  a.animT = 0;
}

/**
 * 연. 밤손님에게 줄로 매여 끌려다닌다: 줄이 늘어나면 손 쪽으로 당겨 오고, 느슨하면 그 자리에 떠 있다.
 * 그래서 달리면 지나온 길 뒤에 놓이고, 뒤를 쫓는 닭이 줄을 따라 늘어선다. 0.3초마다 줄이 닭을 벤다.
 * data: short(1 이면 짧은 줄) · g(베기까지) · c(쫓는 우는 닭 id, 없으면 −1) · k(우는 닭을 다시 찾기까지)
 *       dv(내리꽂기 남은 시간) · tx · ty(내리꽂을 자리). 그림(rigs/allies/yeon)이 short 와 c 를 읽어 줄을 긋는다.
 * 떠 있는 것이라 소품에 걸리지 않는다(자리를 직접 고친다. 엔진은 싸움터 밖으로만 못 나가게 한다).
 */
export default defineAlly({
  id: 'yeon',
  name: { ko: '연' },
  rig: 'yeon',
  radius: 10,
  life: 60,
  brain(ally, ctx) {
    const pl = ctx.player;
    // 연날리기를 내려놓았으면 연도 내린다
    if (ctx.source.kind === 'skill' && !pl.skills.some((s) => s.defId === ctx.source.id)) {
      ally.life = 0;
      return;
    }
    const d = ally.data;
    const dt = ctx.dt;
    const short = d.short === 1;
    const m = ctx.mem as KiteMem;
    pose(ally);
    if ((d.dv ?? 0) > 0) {
      dive(ally, ctx);
    } else {
      // 3단계: 긴 줄의 연은 우는 닭 머리 위로 간다
      let c: Enemy | null = null;
      if (!short && ctx.level >= 3) {
        d.k = (d.k ?? 0) - dt;
        if (d.k <= 0) {
          d.k = EVERY;
          d.c = crier(ally, ctx)?.id ?? -1;
        }
        c = (d.c ?? -1) >= 0 ? alive(ctx, d.c!) : null;
        if (c !== null && !crowing(c)) {
          // 울음이 끝났거나 끊겼다: 제 줄 길이로 돌아온다
          c = null;
          d.c = -1;
        }
      }
      if (c !== null) toward(ally, c.x, c.y, FLY, dt);
      const len = c !== null ? CHASE : short ? SHORT : LONG;
      const dx = ally.x - pl.x;
      const dy = ally.y - pl.y;
      const far = Math.hypot(dx, dy);
      if (far > len) {
        const step = Math.min(far - len, PULL * dt);
        ally.x -= (dx / far) * step;
        ally.y -= (dy / far) * step;
      }
    }
    d.g = (d.g ?? 0) - dt;
    if (d.g > 0) return;
    d.g = EVERY;
    const n = cut(ally, ctx);
    const c = (d.c ?? -1) >= 0 ? alive(ctx, d.c!) : null;
    if (c !== null && Math.hypot(c.x - ally.x, c.y - ally.y) <= c.radius + PECK_REACH) {
      ctx.hit(c, { damage: 6, element: 'wind' });
      ctx.fx('spark', c.x, c.y - c.radius, { n: 3, c: P.jade });
    }
    if (!ctx.awakened || n <= 0) return;
    m.cut = (m.cut ?? 0) + n;
    if (m.cut >= CUT_AT) {
      m.cut = 0;
      const long = short ? ctx.world.allies.find((a) => !a.dead && a.ownerId === pl.slot && a.defId === 'yeon' && a.data.short !== 1) : ally;
      if (long !== undefined) release(ctx, long);
    }
    ctx.gauge('cut', { value: m.cut, max: CUT_AT, style: 'bar' });
  },
});
