import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';
import { ar, lv } from './_lib';

/** 이만큼 회복할 때마다 한 번 퍼진다 */
const PER = 5;
const RANGE = 220;
/** 1초에 퍼지는 횟수의 상한 */
const PER_SEC = 4;

interface Mem {
  /** 아직 쓰지 않은 회복량 */
  acc?: number;
  /** 지금 1초 칸이 시작된 시각과 그 안에서 퍼진 횟수 */
  t0?: number;
  k?: number;
}

/**
 * 병 주고 약 주고 (cards.md §8). 체력 5를 회복할 때마다 둘레 220 의 닭에 중독 1겹(2장: 2겹), 1초에 4번까지.
 * onHeal 은 실제로 찬 만큼만 온다. 체력이 가득하면 아무 일도 없으니 다쳐야 도는 패다.
 * 방아쇠는 보약 한 첩 · 밤참 · 홍시 · 피 빨기다. 쑥뜸(regen)은 onHeal 을 부르지 않는다.
 * 상한에 걸려 남은 회복량은 버리지 않고 다음 칸(onTick)에 이어서 퍼뜨린다.
 */
function pulse(ctx: PlayerCtx): void {
  const m = ctx.mem as Mem;
  if ((m.acc ?? 0) < PER) return;
  if (m.t0 === undefined || ctx.time - m.t0 >= 1) {
    m.t0 = ctx.time;
    m.k = 0;
  }
  const pl = ctx.player;
  const r = ar(ctx, RANGE);
  while ((m.acc ?? 0) >= PER && (m.k ?? 0) < PER_SEC) {
    m.acc = (m.acc ?? 0) - PER;
    m.k = (m.k ?? 0) + 1;
    // enemiesIn 의 배열은 applyStatus 안의 훅이 다시 쓸 수 있으니 옮겨 담는다
    const near = ctx.enemiesIn(pl.x, pl.y, r).slice();
    for (const e of near) ctx.applyStatus(e, { id: 'poison', power: lv(ctx, 1.5), stacks: ctx.level, duration: 5 });
    ctx.fx('ring', pl.x, pl.y, { s: r, c: P.venom });
  }
}

export default defineCard({
  id: 'byeongjugo',
  name: { ko: '병 주고 약 주고' },
  desc: { ko: '내가 회복하면 둘레의 닭이 중독된다.' },
  detail: [{ ko: '체력 5를 회복할 때마다' }, { ko: '둘레 220의 닭에 중독 +1겹' }, { ko: '2장: +2겹' }],
  suit: 'poison',
  rank: 'kkut',
  icon: { motif: 'toad', variant: 1, tint: P.venom },
  unlock: 'ach.win.dukkeobi',
  hooks: {
    onHeal(ctx, amount) {
      const m = ctx.mem as Mem;
      m.acc = (m.acc ?? 0) + amount;
      pulse(ctx);
    },
    onTick(ctx) {
      pulse(ctx);
    },
  },
});
