import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { lv } from './_lib';

/**
 * 옻 (cards.md §8). 맞힌 닭이 10%(장마다 +10%)로 중독 한 겹, 5초.
 * 세기는 맞힌 피해와 상관없이 고정이다(센 한 방으로 세기를, 빠른 연장으로 겹을 같이 올리는 꼼수를 막는다).
 * 겹은 다시 걸 때마다 쌓이고 시간이 돌아오니, 자주 맞히는 연장이 덕을 본다.
 */
export default defineCard({
  id: 'ot',
  name: { ko: '옻' },
  desc: { ko: '맞힌 닭이 가끔 중독된다.' },
  detail: [{ ko: '확률 10%. 장마다 +10%' }, { ko: '중독 한 겹, 5초. 겹칠수록 세다' }],
  suit: 'poison',
  rank: 'pi',
  icon: { motif: 'thornvine', variant: 0, tint: P.venom },
  hooks: {
    onHit(ctx, ev) {
      if (ev.killed || ev.target.dead) return;
      ctx.applyStatus(ev.target, { id: 'poison', power: lv(ctx, 1.2), stacks: 1, duration: 5, chance: 0.1 * ctx.level });
    },
  },
});
