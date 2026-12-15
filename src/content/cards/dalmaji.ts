import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { fullMoon, moonBright, moonVoice } from './_lib';

/**
 * 달맞이 (cards.md §10 · §2). 보름 앞뒤 3초(2장 4.5초) 안에 나간 재주는 재사용을 끝내 다음 틱에 한 번 더 나간다.
 * 메아리의 메아리는 없다. 메아리를 기다리는 재주를 재주마다 따로 적는다: 한 칸(mem.echo 하나)에 적으면
 * 같은 틱에 나간 두 재주가 서로의 표시를 지워 밝은 동안 끝없이 번갈아 나간다.
 * 재사용이 0 인 재주(둘레를 도는 것 등)는 onSkill 이 오지 않아 해당이 없다.
 */
export default defineCard({
  id: 'dalmaji',
  name: { ko: '달맞이' },
  desc: { ko: '달이 밝을 때 재주가 두 번씩 나간다.' },
  detail: [{ ko: '보름 앞뒤 3초 동안이다' }, { ko: '달은 24초에 한 번 찬다' }, { ko: '2장: 앞뒤 4.5초' }],
  suit: 'moon',
  rank: 'kkut',
  icon: { motif: 'ganggangsullae', variant: 1, tint: P.moon },
  hooks: {
    onTick(ctx) {
      if (fullMoon(ctx) && moonVoice(ctx)) ctx.say({ ko: '보름.' });
    },
    onSkill(ctx, skillId) {
      const m = ctx.mem as { echo?: Record<string, true> };
      const echo = (m.echo ??= {});
      if (echo[skillId] === true) {
        // 방금 나간 것이 메아리다
        delete echo[skillId];
        return;
      }
      if (!moonBright(ctx, ctx.level >= 2 ? 4.5 : 3)) return;
      echo[skillId] = true;
      ctx.refund(999, skillId);
    },
  },
});
