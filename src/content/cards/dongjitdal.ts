import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

const REACH = 400;

/**
 * 동짓달 긴 밤 (cards.md §6). 길목마다 한 번, 쓰러질 일격을 없던 일로 하고 2초 무적, 둘레 400의 닭을 얼린다.
 * modifyLast: 받는 피해를 고치는 다른 패(섶 지고 불로 · 핫바지)가 다 돈 뒤의 값을 본다.
 * 엔진은 이 훅 뒤에 방어를 뺀다(최소 1). 거짓 새벽의 벌(kind 'dawn', 때린 닭 없음)만 방어를 거치지 않는다.
 * mem 은 길목마다 비워지므로 길목마다 한 번이다. 되살아나기보다 먼저 쓰인다.
 */
export default defineCard({
  id: 'dongjitdal',
  name: { ko: '동짓달 긴 밤' },
  desc: { ko: '길목마다 한 번, 쓰러질 일격을 흘려보낸다.' },
  detail: [{ ko: '그 피해를 받지 않고 2초 동안 무적' }, { ko: '둘레 400의 닭이 얼어붙는다' }],
  suit: 'frost',
  rank: 'gwang',
  // 달 뜬 산(변주 1)은 새벽달이 달빛으로 쓴다. 얼음빛과 달빛은 거의 같은 색이라 눈 덮인 산으로 가른다
  icon: { motif: 'mountain', variant: 2, tint: P.ice },
  unlock: 'ach.baeksijin',
  modifyLast: true,
  hooks: {
    modifyHurt(ctx, damage, attackerId, kind) {
      const m = ctx.mem as { used?: boolean };
      if (m.used === true || !(damage > 0)) return damage;
      const pl = ctx.player;
      const armor = kind === 'dawn' && attackerId < 0 ? 0 : ctx.stat('armor');
      const taken = armor !== 0 ? Math.max(1, damage - armor) : damage;
      if (taken < pl.hp + pl.shield) return damage;
      m.used = true;
      ctx.addIframes(2);
      const near = [...ctx.enemiesIn(pl.x, pl.y, REACH)];
      for (const e of near) ctx.applyStatus(e, { id: 'chill', power: 1, duration: 2 });
      ctx.fx('flash', pl.x, pl.y, { c: P.ice, s: 0.5 });
      ctx.fx('ring', pl.x, pl.y, { s: REACH, c: P.ice });
      ctx.fx('snow', pl.x, pl.y, { n: 16 });
      ctx.say({ ko: '아직 밤이다.' });
      return 0;
    },
  },
});
