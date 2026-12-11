import { P } from '@/render/palette';
import { defineSkill } from '@/sim/registry';
import { lead, soon } from './_lib';

const REACH = 300;

/** 한도: 1단계 5 · 2단계 7 · 5단계 9 · 비기 25 */
function limit(level: number, awakened: boolean): number {
  if (awakened) return 25;
  if (level >= 5) return 9;
  return level >= 2 ? 7 : 5;
}

/**
 * 제기차기. 300 안의 가장 가까운 닭에게 제기를 찬다. 제기는 닭 머리를 건너다니며 찰 때마다 세지고,
 * 한도까지 다 차면 엽전이 나온다. 땅에 닿으면(못 맞으면) 끝. 건너가기는 제기(projectiles/p-jegi)의 onExpire 가 한다.
 * 닭이 뭉쳐 있을수록, 기절이나 빙결로 서 있을수록 끝까지 간다.
 */
export default defineSkill({
  id: 'jegichagi',
  name: { ko: '제기차기' },
  desc: { ko: '제기가 닭 머리를 건너다닌다. 땅에 닿으면 끝.' },
  detail: [{ ko: '첫 발 피해 5 · 찰 때마다 +1.5' }, { ko: '다섯 번까지 찬다 · 재사용 5초' }, { ko: '다 차면 엽전 1' }],
  element: 'phys',
  suit: 'luck',
  icon: { motif: 'jegichagi', tint: P.gardenia },
  cooldown: 5,
  levels: [
    { desc: { ko: '일곱 번까지 차고 더 멀리 건너간다.' } },
    { desc: { ko: '내 곁에 떨어지면 받아서 다시 찬다.' } },
    { desc: { ko: '마지막 발은 세게 차서 터진다.' } },
    { desc: { ko: '아홉 번까지 찬다. 다 차면 엽전이 둘.' } },
  ],
  awaken: {
    requires: 'tikkeul',
    name: { ko: '헐랭이' },
    desc: { ko: '땅에 닿기 전에는 스물다섯 번까지 찬다.' },
  },
  cast(ctx) {
    const pl = ctx.player;
    const t = ctx.nearestEnemy(pl.x, pl.y, REACH);
    if (t === null) {
      soon(ctx, 0.5);
      return;
    }
    const at = lead(t, 0.4);
    ctx.shoot({
      proj: 'p.jegi',
      x: pl.x,
      y: pl.y,
      angle: Math.atan2(at.y - pl.y, at.x - pl.x),
      speed: 0,
      damage: 0,
      tx: at.x,
      ty: at.y,
      args: [1, limit(ctx.level, ctx.awakened)],
    });
  },
});
