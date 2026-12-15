import { P } from '@/render/palette';
import { defineSkill } from '@/sim/registry';
import type { Enemy, PlayerCtx } from '@/sim/types';
import { stageOf, topples } from '../projectiles/p-biseok';
import { lead, soon } from './_lib';

const REACH = 420;
const SPEED = 560;

/** 겨눌 닭: 넘어갈 닭 가운데 가장 가까운 것, 없으면 체력 비율이 가장 낮은 것(같으면 가까운 쪽) */
function pick(ctx: PlayerCtx): Enemy | null {
  const pl = ctx.player;
  const fell = ctx.nearestEnemy(pl.x, pl.y, REACH, (e) => topples(ctx, e));
  if (fell !== null) return fell;
  let best: Enemy | null = null;
  let br = Infinity;
  let bd = Infinity;
  for (const e of ctx.enemiesIn(pl.x, pl.y, REACH)) {
    if (e.dead) continue;
    const r = e.hp / e.maxHp;
    const d = Math.hypot(e.x - pl.x, e.y - pl.y);
    if (r < br || (r === br && d < bd)) {
      best = e;
      br = r;
      bd = d;
    }
  }
  return best;
}

/**
 * 비석치기. 비실대는 닭에게 돌을 던져 넘긴다(남은 체력을 통째로 덜어 쓰러뜨린다). 넘어간 닭은 뒤의 닭 하나를 친다.
 * 넘기기 · 이어 넘기기 · 단 오르내림은 돌(p.biseok)이 한다. 우두머리는 넘어가지 않는다.
 */
export default defineSkill({
  id: 'biseokchigi',
  name: { ko: '비석치기' },
  desc: { ko: '돌을 던진다. 비실대는 닭은 그대로 넘어간다.' },
  detail: [
    { ko: '피해 14 · 체력 20% 아래면 넘어간다' },
    { ko: '넘어가는 닭이 뒤의 닭 하나를 친다' },
    { ko: '우두머리는 안 넘어간다' },
  ],
  element: 'shadow',
  suit: 'shadow',
  icon: { motif: 'biseokchigi', tint: P.shade },
  cooldown: 3.5,
  unlock: 'ach.cheonmari',
  levels: [
    { desc: { ko: '쓰러진 닭이 뒤의 닭까지 줄줄이 넘긴다.' } },
    { desc: { ko: '넘길 때마다 한 단 오른다. 머리까지.' } },
    { desc: { ko: '돌이 닭 하나를 꿰뚫고 간다.' } },
    { desc: { ko: '벽에 튕긴 돌이 한 번 더 노린다.' } },
  ],
  awaken: {
    requires: 'jeoseungmyeongbu',
    name: { ko: '떡장수' },
    desc: { ko: '대장닭이 넘어가면 무리가 줄줄이 넘어간다.' },
  },
  cast(ctx) {
    const e = pick(ctx);
    if (e === null) {
      soon(ctx, 0.5);
      return;
    }
    const pl = ctx.player;
    const lv = ctx.level;
    const at = lead(e, Math.hypot(e.x - pl.x, e.y - pl.y) / SPEED);
    ctx.shoot({
      proj: 'p.biseok',
      angle: Math.atan2(at.y - pl.y, at.x - pl.x),
      speed: SPEED,
      range: lv >= 5 ? 620 : 460,
      damage: 14 + 3 * stageOf(ctx),
      element: 'shadow',
      knockback: 60,
      pierce: lv >= 4 ? 1 : 0,
      bounce: lv >= 5 ? 1 : 0,
    });
  },
});
