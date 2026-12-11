import { P } from '@/render/palette';
import { defineSkill } from '@/sim/registry';
import type { Enemy, PlayerCtx } from '@/sim/types';
import type { MountMem } from '../allies/deungdukkeobi';
import { HOP } from '../allies/deungdukkeobi';
import { alive, biggest, due, later, soon } from './_lib';

/** 탈 닭(말)을 고르는 거리 */
const PICK = 360;

/** 말을 고른다: 가장 큰 닭. 비기는 가장 가까운 대장닭이 먼저다 */
function pick(ctx: PlayerCtx): Enemy | null {
  const pl = ctx.player;
  if (ctx.awakened) {
    const lead = ctx.nearestEnemy(pl.x, pl.y, PICK, (e) => e.leader);
    if (lead !== null) return lead;
  }
  return biggest(ctx, pl.x, pl.y, PICK);
}

/** 새끼 두꺼비 하나가 그 말에게 뛴다 */
function jump(ctx: PlayerCtx, id: number): void {
  const pl = ctx.player;
  const a = ctx.summon('deungdukkeobi', pl.x, pl.y);
  if (a === null) return;
  a.data.m = id;
  a.data.s = 0;
  a.data.t = HOP;
  a.data.k = 0;
  // 무너진 뒤에 뛰어든 두꺼비는 다음 판의 첫째가 된다
  const m = ctx.mem as MountMem;
  if (alive(ctx, m.mount ?? -1) === null) m.mount = id;
}

/**
 * 말뚝박기. 큰 닭 하나를 말로 삼아 새끼 두꺼비를 하나씩 등에 올려 태운다. 셋이 타면(정예 넷 · 우두머리 다섯) 무너진다.
 * 뛰기 · 올라타기 · 무너뜨리기는 두꺼비 두뇌(allies/deungdukkeobi)가 한다.
 */
export default defineSkill({
  id: 'malttukbakgi',
  name: { ko: '말뚝박기' },
  desc: { ko: '새끼 두꺼비가 큰 닭 등에 올라탄다. 셋이면 무너진다.' },
  detail: [
    { ko: '올라탈 때마다 피해 4와 독 두 겹' },
    { ko: '셋이 타면 기절 1.2초, 둘레에 피해 16' },
    { ko: '탄 닭은 하나마다 15% 느려진다' },
  ],
  element: 'poison',
  suit: 'poison',
  icon: { motif: 'malttukbakgi', tint: P.venom },
  cooldown: 4,
  unlock: 'ach.nuntteugi',
  levels: [
    { desc: { ko: '탄 닭이 쓰러지면 옆 닭으로 옮겨 탄다.' } },
    { desc: { ko: '무너뜨리면 가위바위보를 한다. 이기면 곱절.' } },
    { desc: { ko: '새끼 두꺼비가 둘씩 올라탄다.' } },
    { desc: { ko: '무너진 닭은 독이 곱으로 쌓이고 오래 눕는다.' } },
  ],
  awaken: {
    requires: 'boyak',
    name: { ko: '와르르' },
    desc: { ko: '대장닭부터 탄다. 무너지면 무리도 무너진다.' },
  },
  cast(ctx) {
    const m = ctx.mem as MountMem;
    let mount = alive(ctx, m.mount ?? -1);
    if (mount === null) {
      mount = pick(ctx);
      if (mount === null) {
        m.mount = undefined;
        soon(ctx, 0.5);
        return;
      }
      m.mount = mount.id;
    }
    const id = mount.id;
    jump(ctx, id);
    if (ctx.level < 4) return;
    later(ctx, 0.2, (c) => {
      if (alive(c, id) !== null) jump(c, id);
    });
  },
  update(ctx) {
    due(ctx);
  },
});
