import { P } from '@/render/palette';
import { defineSkill } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';
import type { HoopMem } from '../allies/gulleongsoe';
import { mine, moving } from './_lib';

/** 달리는 방향이 밤손님의 속도를 따라가는 빠르기(초당) */
const STEER = 10;

/** 굴렁쇠가 모자라면 부른다: 1~4단계 하나(앞), 5단계 둘(앞 · 뒤). 내내 떠 있다 */
function ensure(ctx: PlayerCtx): void {
  const have = mine(ctx, 'gulleongsoe');
  const want = ctx.level >= 5 ? [1, -1] : [1];
  const pl = ctx.player;
  for (const side of want) {
    if (have.some((a) => (a.data.side ?? 1) === side)) continue;
    const a = ctx.summon('gulleongsoe', pl.x, pl.y, Infinity);
    if (a === null) continue;
    a.data.side = side;
    a.data.mode = 0;
    a.data.ot = -1;
  }
}

/**
 * 굴렁쇠. 늘 켜진 재주. 달리는 방향과 달리기 · 멈춤을 재서 mem 에 적고, 굴렁쇠(아군)를 세워 둔다.
 * 구르기 · 놓기 · 맴돌기는 굴렁쇠 두뇌(allies/gulleongsoe)가 한다.
 */
export default defineSkill({
  id: 'gulleongsoe',
  name: { ko: '굴렁쇠' },
  desc: { ko: '달리면 굴렁쇠가 앞서 구르며 길을 연다.' },
  detail: [
    { ko: '닿은 닭에 피해 4, 1초에 네 번' },
    { ko: '맞은 닭은 감전되고 옆으로 밀린다' },
    { ko: '멈추면 굴렁쇠도 선다' },
  ],
  element: 'shock',
  suit: 'shock',
  icon: { motif: 'gulleongsoe', tint: P.violet },
  cooldown: 0,
  unlock: 'ach.jeongmatneun',
  levels: [
    { desc: { ko: '멈추면 굴렁쇠만 굴러가 벽에 튕긴다.' } },
    { desc: { ko: '굴렁쇠가 지나간 닭 사이로 벼락이 건너뛴다.' } },
    { desc: { ko: '오래 굴릴수록 벼락이 감긴다.' } },
    { desc: { ko: '굴렁쇠가 둘이다. 하나는 뒤를 따른다.' } },
  ],
  awaken: {
    requires: 'monandol',
    name: { ko: '대장 몰이' },
    desc: { ko: '놓은 굴렁쇠가 대장닭을 찾아가 맴돈다.' },
  },
  onEnter(ctx) {
    ensure(ctx);
  },
  update(ctx) {
    const pl = ctx.player;
    const m = ctx.mem as HoopMem;
    const dt = ctx.dt;
    if (m.dx === undefined || m.dy === undefined) {
      m.dx = Math.cos(pl.aim);
      m.dy = Math.sin(pl.aim);
    }
    const sp = Math.hypot(pl.vx, pl.vy);
    if (sp > 1) {
      const f = Math.min(1, STEER * dt);
      const nx = m.dx + (pl.vx / sp - m.dx) * f;
      const ny = m.dy + (pl.vy / sp - m.dy) * f;
      const l = Math.hypot(nx, ny);
      if (l > 1e-4) {
        m.dx = nx / l;
        m.dy = ny / l;
      }
    }
    m.mv = moving(ctx) ? (m.mv ?? 0) + dt : 0;
    // 섰다: 회피 중이 아니고 이동 속도의 30% 아래
    m.st = pl.dashT <= 0 && sp < 0.3 * ctx.stat('moveSpeed') ? (m.st ?? 0) + dt : 0;
    if (ctx.every('hoop', 0.25)) ensure(ctx);
  },
});
