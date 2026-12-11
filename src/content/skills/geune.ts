import { P } from '@/render/palette';
import { defineSkill } from '@/sim/registry';
import type { PlayerCtx, StatusApply } from '@/sim/types';
import { ar, due, later } from './_lib';

interface Mem {
  /** 회피를 시작한 자리 */
  sx?: number;
  sy?: number;
  /** 2단계: 그네 높이(0..3)와 지난 회피가 끝난 때 */
  h?: number;
  endT?: number;
  /** 5단계: 회피 칸 보정을 걸었나 */
  c5?: boolean;
}

const SWING_W = 50;
/** 거푸 구르기: 지난 회피가 끝나고 이만큼 안에 다시 구르면 그네가 높아진다 */
const HIGH_WINDOW = 3;
const HIGH_MAX = 3;
const HIGH_STEP = 0.35;
/** 이보다 짧게 구른 길(벽에 막혔다)은 그네가 훑지 않는다 */
const MIN_LEN = 8;
const BACK_DELAY = 0.5;
/** 비기: 쌍그네가 같은 길을 구르기까지 · 피해 배율 */
const TWIN_DELAY = 0.9;
const TWIN_MUL = 0.8;
const BELL: StatusApply[] = [{ id: 'stun', power: 1, duration: 0.4 }];
const DRAG: StatusApply[] = [{ id: 'slow', power: 0.3, duration: 1 }];
/** 기본 줄기의 원호(slash 연출의 기본 호 2.1 rad)가 S 와 E 를 지나게 하는 셈 */
const ARC_HALF = 1.05;

/** 그네가 지나간 길을 호로 보인다. 늘 화면 아래로 처지게 그려 오가는 그네로 읽힌다 */
function arc(ctx: PlayerCtx, x0: number, y0: number, x1: number, y1: number): void {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const R = len / (2 * Math.sin(ARC_HALF));
  const ux = (x1 - x0) / len;
  const uy = (y1 - y0) / len;
  // 처지는 쪽: 길에 수직인 두 쪽 가운데 화면 아래(+y)
  let px = -uy;
  let py = ux;
  if (py < 0 || (py === 0 && px < 0)) {
    px = -px;
    py = -py;
  }
  const off = R * Math.cos(ARC_HALF);
  const cx = (x0 + x1) / 2 - px * off;
  const cy = (y0 + y1) / 2 - py * off;
  ctx.fx('slash', cx, cy, { a: Math.atan2(py, px), s: R, c: P.jade });
}

/** 한 번 훑는다: (x0, y0) → (x1, y1) 의 길 위 닭을 가는 쪽으로 친다 */
function sweep(ctx: PlayerCtx, x0: number, y0: number, x1: number, y1: number, mul: number, h: number, back: boolean): void {
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len < MIN_LEN) return;
  const hi = 1 + HIGH_STEP * h;
  const dx = (x1 - x0) / len;
  const dy = (y1 - y0) / len;
  const pull = back && ctx.level >= 4;
  ctx.hitLine(x0, y0, Math.atan2(dy, dx), len, ar(ctx, SWING_W) * hi, {
    damage: 8 * hi * mul,
    element: 'wind',
    knockback: pull ? 320 : 150,
    dirX: dx,
    dirY: dy,
    status: pull ? DRAG : undefined,
  });
  arc(ctx, x0, y0, x1, y1);
}

/** 3단계: 그네가 닿는 끝에서 방울을 찬다(가던 쪽으로 30 앞) */
function bell(ctx: PlayerCtx, x0: number, y0: number, x1: number, y1: number, mul: number): void {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const dx = len > 1e-3 ? (x1 - x0) / len : Math.cos(ctx.player.aim);
  const dy = len > 1e-3 ? (y1 - y0) / len : Math.sin(ctx.player.aim);
  const bx = x1 + dx * 30;
  const by = y1 + dy * 30;
  const r = ar(ctx, 70);
  ctx.hitCircle(bx, by, r, { damage: 14 * mul, element: 'wind', knockback: 200, status: BELL });
  ctx.fx('ring', bx, by, { s: r, c: P.jade });
  ctx.fx('sfx', bx, by, { str: 'bangul' });
}

/** 그네 한 벌: 가는 그네, (3단계) 방울, 0.5초 뒤 오는 그네 */
function swing(ctx: PlayerCtx, sx: number, sy: number, ex: number, ey: number, mul: number, h: number): void {
  sweep(ctx, sx, sy, ex, ey, mul, h, false);
  if (ctx.level >= 3) bell(ctx, sx, sy, ex, ey, mul);
  later(ctx, BACK_DELAY, (c) => sweep(c, ex, ey, sx, sy, mul, h, true));
}

/**
 * 그네뛰기. 늘 켜진 재주. 회피한 길(시작 S → 끝 E)을 그네가 훑고, 0.5초 뒤 되돌아온다. 회피 뒤 1.5초 동안 빨라진다.
 * 회피를 닭 사이로 해야 듣는다: 어디로 구를지가 곧 어디를 칠지다.
 */
export default defineSkill({
  id: 'geune',
  name: { ko: '그네뛰기' },
  desc: { ko: '회피한 길을 그네가 훑고 되돌아온다.' },
  detail: [{ ko: '간 길의 닭에 피해 8, 0.5초 뒤 한 번 더' }, { ko: '회피 뒤 1.5초 동안 15% 빨라진다' }],
  element: 'wind',
  suit: 'wind',
  icon: { motif: 'geune', tint: P.jade },
  cooldown: 0,
  unlock: 'ach.sijin',
  levels: [
    { desc: { ko: '거푸 구르면 그네가 높아진다.' } },
    { desc: { ko: '그네가 닿는 끝에서 방울을 찬다.' } },
    { desc: { ko: '되돌아오는 그네가 닭을 끌고 간다.' } },
    { desc: { ko: '회피가 한 번 는다.' } },
  ],
  awaken: {
    requires: 'sinbaram',
    name: { ko: '쌍그네' },
    desc: { ko: '그네 하나가 같은 길을 한 번 더 구른다.' },
  },
  update(ctx) {
    due(ctx);
    const m = ctx.mem as Mem;
    if (ctx.level >= 5 && m.c5 !== true) {
      // 판 내내 간다(저장에 실린다). 재주를 내려놓으면 엔진이 걷는다
      m.c5 = true;
      ctx.setMods('c', [{ stat: 'dashCharges', add: 1 }]);
    }
  },
  hooks: {
    onDash(ctx) {
      const m = ctx.mem as Mem;
      const pl = ctx.player;
      m.sx = pl.x;
      m.sy = pl.y;
      const again = ctx.level >= 2 && m.endT !== undefined && ctx.time - m.endT <= HIGH_WINDOW;
      m.h = again ? Math.min(HIGH_MAX, (m.h ?? 0) + 1) : 0;
    },
    onDashEnd(ctx) {
      const m = ctx.mem as Mem;
      const pl = ctx.player;
      m.endT = ctx.time;
      if (m.sx === undefined || m.sy === undefined) return;
      const sx = m.sx;
      const sy = m.sy;
      const ex = pl.x;
      const ey = pl.y;
      const h = ctx.level >= 2 ? (m.h ?? 0) : 0;
      // 훅 안에서 낸 피해는 패의 onHit 을 부르지 않는다. 가는 그네도 오는 그네처럼 패를 타게 update 로 넘긴다(한 틱 뒤)
      later(ctx, 0, (c) => swing(c, sx, sy, ex, ey, 1, h));
      ctx.buff('m', [{ stat: 'moveSpeed', pct: 0.15 }], 1.5);
      // 쌍그네: 같은 길을 한 벌 더. 밤손님은 이미 다른 데 가 있다
      if (ctx.awakened) later(ctx, TWIN_DELAY, (c) => swing(c, sx, sy, ex, ey, TWIN_MUL, h));
    },
  },
});
