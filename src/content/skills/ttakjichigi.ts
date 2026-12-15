import { P } from '@/render/palette';
import { defineSkill } from '@/sim/registry';
import type { Enemy, PlayerCtx } from '@/sim/types';
import type { TtakjiMem } from '../projectiles/p-ttakji';
import { slam } from '../projectiles/p-ttakji';
import { alive, ar, densest, due, later, lead, soon } from './_lib';

const REACH = 300;
/** 4단계의 둘째 장: 첫 자리에서 이만큼 넘게 떨어진 닭을 친다 */
const APART = 90;
/** 넘겨먹기: 0.5초에 여섯 번까지 */
const CHAIN_WINDOW = 0.5;
const CHAIN_MAX = 6;

/** 딱지 한 장을 그 닭이 0.35초 뒤에 있을 자리로 던진다. 5단계는 넷째 장마다 왕딱지 */
function toss(ctx: PlayerCtx, e: Enemy): { x: number; y: number } {
  const m = ctx.mem as TtakjiMem;
  m.n = (m.n ?? 0) + 1;
  const king = ctx.level >= 5 && m.n % 4 === 0;
  const at = lead(e, 0.35);
  const pl = ctx.player;
  ctx.shoot({
    proj: 'p.ttakji',
    x: pl.x,
    y: pl.y,
    angle: Math.atan2(at.y - pl.y, at.x - pl.x),
    speed: 0,
    damage: 0,
    tx: at.x,
    ty: at.y,
    size: king ? 1.5 : 1,
    args: [king ? 1 : 0],
  });
  return at;
}

/** 다 일어선 닭의 기록을 걷는다 (길목 하나가 길어도 쌓이지 않게) */
function prune(ctx: PlayerCtx): void {
  const flips = (ctx.mem as TtakjiMem).flip;
  if (flips === undefined) return;
  for (const k in flips) if (flips[k]! < ctx.time) delete flips[k];
}

/**
 * 딱지치기. 닭이 가장 많이 모인 곳에 딱지를 내리쳐 둘레를 뒤집는다(기절 + 받는 피해 +25%).
 * 뒤집는 일은 딱지(p.ttakji)가 떨어질 때 한다. 쓰러진 닭이 뒤집혀 있었는지는 mem.flip 으로 가린다(2단계 · 비기).
 */
export default defineSkill({
  id: 'ttakjichigi',
  name: { ko: '딱지치기' },
  desc: { ko: '딱지를 내리친다. 둘레의 닭이 뒤집힌다.' },
  detail: [
    { ko: '둘레 60에 피해 6 · 1.1초 동안 뒤집힌다' },
    { ko: '뒤집힌 닭은 피해를 25% 더 받는다' },
    { ko: '큰 닭은 덜 뒤집힌다 · 재사용 5초' },
  ],
  element: 'shock',
  suit: 'shock',
  icon: { motif: 'ttakjichigi', tint: P.violet },
  cooldown: 5,
  levels: [
    { desc: { ko: '뒤집힌 닭을 쓰러뜨리면 딱지를 딴다.' } },
    { desc: { ko: '딱지가 두껍다. 넓게 치고 오래 뒤집는다.' } },
    { desc: { ko: '딱지를 두 장 친다.' } },
    { desc: { ko: '넷째 딱지는 왕딱지다. 큰 닭도 뒤집는다.' } },
  ],
  awaken: {
    requires: 'byeokjomok',
    name: { ko: '넘겨먹기' },
    desc: { ko: '뒤집힌 닭이 쓰러지면 옆 닭도 뒤집힌다.' },
  },
  cast(ctx) {
    const lv = ctx.level;
    const r = lv >= 3 ? 78 : 60;
    const c = densest(ctx, REACH, r);
    if (c === null) {
      soon(ctx, 0.5);
      return;
    }
    prune(ctx);
    const first = toss(ctx, c);
    if (lv < 4) return;
    const id = c.id;
    later(ctx, 0.25, (k) => {
      const far = densest(k, REACH, r, (e) => Math.hypot(e.x - first.x, e.y - first.y) <= APART);
      const t = far ?? alive(k, id);
      if (t !== null) toss(k, t);
    });
  },
  update(ctx) {
    due(ctx);
  },
  hooks: {
    onKill(ctx, ev) {
      if (ctx.level < 2) return;
      const m = ctx.mem as TtakjiMem;
      const until = m.flip?.[ev.enemyId];
      if (until === undefined) return;
      delete m.flip![ev.enemyId];
      if (until < ctx.time) return;
      // 뒤집힌 채 쓰러졌다: 딱지를 딴다. 열 장째마다 엽전 한 닢
      const won = ctx.counter('won', 1);
      if (won % 10 === 0) {
        ctx.addCoins(1);
        ctx.fx('pickupCoin', ev.x, ev.y);
      }
      if (!ctx.awakened) return;
      if (ctx.time >= (m.chainT ?? 0)) {
        m.chainT = ctx.time + CHAIN_WINDOW;
        m.chainN = 0;
      }
      if ((m.chainN ?? 0) >= CHAIN_MAX) return;
      m.chainN = (m.chainN ?? 0) + 1;
      // 넘겨먹기: 쓰러진 자리에 작은 내리침. 여기서 뒤집힌 닭도 mem.flip 에 들어가 줄줄이 넘어간다
      slam(ctx, ev.x, ev.y, ar(ctx, 56), 6, 0.8, false);
    },
  },
});
