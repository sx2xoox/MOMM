import { P } from '@/render/palette';
import { defineSkill } from '@/sim/registry';
import { topLife } from '../allies/paengi';
import { mine } from './_lib';

const START = 40;

/**
 * 팽이치기. 팽이를 쳐서 풀어 놓는다(아군 paengi). 움직임과 갈기는 팽이의 brain 이 한다.
 * 한도(1, 4단계부터 2)보다 적으면 새로 치고, 한도만큼 있으면 가장 오래된 팽이를 다시 돌린다.
 * 2단계부터는 밤손님이 팽이 곁을 지나가면 채로 쳐서 겨눈 쪽으로 다시 보낸다: 서 있는 자리가 팽이의 길을 정한다.
 */
export default defineSkill({
  id: 'paengichigi',
  name: { ko: '팽이치기' },
  desc: { ko: '팽이가 제멋대로 돌아다니며 닭을 간다.' },
  detail: [{ ko: '닿은 닭에 피해 3, 1초에 네 번' }, { ko: '갈린 닭에 서리가 쌓인다' }, { ko: '6초 동안 돈다 · 재사용 9초' }],
  element: 'frost',
  suit: 'frost',
  icon: { motif: 'paengichigi', variant: 1, tint: P.ice },
  cooldown: 9,
  levels: [
    { desc: { ko: '곁에 가면 채로 쳐서 다시 돌린다.' } },
    { desc: { ko: '언 닭을 갈면 얼음 조각이 튄다.' } },
    { desc: { ko: '팽이가 둘 돈다.' } },
    { desc: { ko: '쇠팽이가 된다. 크고, 닿은 닭을 밀어낸다.' } },
  ],
  awaken: {
    requires: 'doenseori',
    name: { ko: '팽이 싸움' },
    desc: { ko: '팽이가 대장닭을 찾아가 들이받는다.' },
  },
  cast(ctx) {
    const lv = ctx.level;
    const limit = lv >= 4 ? 2 : 1;
    const life = topLife(lv);
    const tops = mine(ctx, 'paengi');
    const pl = ctx.player;
    if (tops.length < limit) {
      const x = pl.x + Math.cos(pl.aim) * START;
      const y = pl.y + Math.sin(pl.aim) * START;
      ctx.summon('paengi', x, y, life);
      ctx.fx('slash', x, y - 8, { a: pl.aim, s: 30, c: P.ice });
      return;
    }
    // 가장 오래된 팽이(먼저 부른 것이 앞에 있다)를 다시 돌린다
    const old = tops[0];
    old.life = life * ctx.stat('duration');
    ctx.fx('snow', old.x, old.y, { n: 4, s: 0.4 });
  },
});
