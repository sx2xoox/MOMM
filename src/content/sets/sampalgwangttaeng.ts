import { P } from '@/render/palette';
import { defineSet } from '@/sim/registry';
import { fullMoon, moonVoice } from '../cards/_lib';

/** 재주의 재사용을 통째로 끝낼 만큼 */
const ALL = 999;

/**
 * 삼팔광땡 (cards.md §13 · §2). 달 6장이면 선다. 보름 사건마다(길목 시간 12 · 36 · 60 …) 재주 전부와 고유 재주의 재사용이 끝난다.
 * skillId 없이 refund 하면 고유 재주도 함께 돈다. 공산명월을 쥐면 보름이 12초마다 온다.
 * 「보름.」은 달 기운 가운데 차례가 가장 앞이라 쥐고 있으면 늘 이 족보가 말한다(moonVoice).
 */
export default defineSet({
  id: 'sampalgwangttaeng',
  name: { ko: '삼팔광땡' },
  desc: { ko: '보름마다 재주가 전부 한꺼번에 나간다.' },
  detail: [{ ko: '보름은 24초에 한 번 온다' }, { ko: '그 순간 모든 재주의 재사용이 끝난다' }, { ko: '고유 재주도 함께 돌아온다' }],
  need: { suit: 'moon', count: 6 },
  hooks: {
    onAcquire(ctx) {
      const { x, y } = ctx.player;
      ctx.fx('ring', x, y, { s: 110, c: P.moon });
      ctx.fx('ring', x, y, { s: 220, c: P.moon });
      ctx.fx('spark', x, y, { n: 16, s: 1.5, c: P.moon });
      ctx.fx('sfx', x, y, { str: 'ui_stamp' });
    },
    onTick(ctx) {
      if (!fullMoon(ctx)) return;
      ctx.refund(ALL);
      const { x, y } = ctx.player;
      ctx.fx('flash', x, y, { c: P.moon, s: 0.25 });
      ctx.fx('ring', x, y, { s: 200, c: P.moon });
      ctx.fx('sfx', x, y, { str: 'jing_soft' });
      if (moonVoice(ctx)) ctx.say({ ko: '보름.' });
    },
  },
});
